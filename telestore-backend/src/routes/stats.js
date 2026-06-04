import express from 'express';
import User from '../models/User.js';
import File from '../models/File.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

/**
 * GET /api/stats
 * Aggregate storage usage, saved space through deduplication, and active file count.
 */
router.get('/', async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const fileCount = await File.countDocuments({
      userId: req.userId,
      isDeleted: false
    });

    const savedBytes = Math.max(0, user.storageLogicalBytes - user.storageUsedBytes);

    return res.json({
      storageUsedBytes: user.storageUsedBytes,
      storageLogicalBytes: user.storageLogicalBytes,
      savedBytes,
      fileCount
    });
  } catch (error) {
    next(error);
  }
});

export default router;
