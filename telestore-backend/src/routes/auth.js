import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { createChannelForUser } from '../services/telegramService.js';
import authMiddleware from '../middleware/auth.js';
import dotenv from 'dotenv';

dotenv.config();

const router = express.Router();

// Helper to generate access and refresh tokens
function generateTokens(userId) {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRY || '15m' }
  );
  
  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d' }
  );

  return { accessToken, refreshToken };
}

/**
 * POST /api/auth/register
 */
router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }
    
    // Check uniqueness
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ error: 'Email is already registered' });
    }
    
    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);
    
    // Create temporary User document to obtain _id
    const user = new User({
      email: email.toLowerCase(),
      passwordHash
    });
    await user.save();
    
    // Create Telegram channel for user
    let channelId = null;
    let accessHash = null;
    try {
      const channelInfo = await createChannelForUser(user._id.toString());
      channelId = channelInfo.channelId;
      accessHash = channelInfo.accessHash;
      
      // Update User with channel information
      user.telegramChannelId = channelId;
      user.telegramAccessHash = accessHash;
      await user.save();
    } catch (telegramError) {
      // Cleanup created user to maintain consistency if telegram channel creation fails
      await User.findByIdAndDelete(user._id);
      console.error('Failed to create Telegram channel during registration:', telegramError);
      return res.status(502).json({ error: 'Failed to initialize Telegram storage channel. Please ensure Telegram session details are correct.' });
    }
    
    const { accessToken, refreshToken } = generateTokens(user._id);
    
    return res.status(201).json({
      user: {
        id: user._id,
        email: user.email
      },
      accessToken,
      refreshToken
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    const { accessToken, refreshToken } = generateTokens(user._id);
    
    return res.json({
      user: {
        id: user._id,
        email: user.email
      },
      accessToken,
      refreshToken
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/refresh
 */
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token is required' });
    }
    
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      
      const user = await User.findById(decoded.userId);
      if (!user) {
        return res.status(401).json({ error: 'User does not exist' });
      }
      
      const accessToken = jwt.sign(
        { userId: user._id },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRY || '15m' }
      );
      
      return res.json({ accessToken });
    } catch (jwtError) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/auth/me (Protected)
 */
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    return res.json({
      id: user._id,
      email: user.email,
      storageUsedBytes: user.storageUsedBytes,
      storageLogicalBytes: user.storageLogicalBytes,
      telegramChannelId: user.telegramChannelId
    });
  } catch (error) {
    next(error);
  }
});

export default router;
