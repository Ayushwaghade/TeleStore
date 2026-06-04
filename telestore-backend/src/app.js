import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import fileRoutes from './routes/files.js';
import folderRoutes from './routes/folders.js';
import searchRoutes from './routes/search.js';
import statsRoutes from './routes/stats.js';
import shareRoutes from './routes/share.js';
import { initTelegram } from './services/telegramService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// CORS setup
const allowedOrigin = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
app.use(cors({ origin: allowedOrigin }));

// Global JSON middleware
app.use(express.json());

// Health check endpoint for cron pings
app.get('/run', (req, res) => {
  res.status(200).json({ status: 'running', timestamp: new Date() });
});

// Routes registration
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/folders', folderRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/share', shareRoutes);

// Global error handler
app.use((err, req, res, next) => {
  console.error('[Error Handler]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI is not defined in the environment variables');
    }
    
    await mongoose.connect(mongoUri);
    console.log('MongoDB connected successfully');
    
    // Initialize GramJS MTProto client with self-healing retry loop
    if (process.env.TELEGRAM_SESSION && process.env.TELEGRAM_API_ID && process.env.TELEGRAM_API_HASH) {
      const connectTelegram = async () => {
        try {
          await initTelegram();
          console.log('Telegram client connection established successfully!');
        } catch (tgError) {
          console.error('Failed to initialize Telegram client:', tgError.message || tgError);
          console.log('Old deployment session might still be active. Retrying Telegram connection in 15 seconds...');
          setTimeout(connectTelegram, 15000);
        }
      };
      // Start connection loop asynchronously so it doesn't block server boot
      connectTelegram();
    } else {
      console.warn('WARNING: Telegram credentials missing. Client won\'t be initialized.');
    }
    
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Fatal initialization error:', error);
    process.exit(1);
  }
}

start();
