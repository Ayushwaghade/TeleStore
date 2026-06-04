import express from 'express';
import File from '../models/File.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

/**
 * GET /api/search?q=<query>
 * Perform text search using MongoDB text index on file names.
 */
router.get('/', async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q) {
      return res.status(400).json({ error: 'Search query parameter "q" is required' });
    }

    const results = await File.find(
      {
        userId: req.userId,
        isDeleted: false,
        $text: { $search: q }
      },
      {
        score: { $meta: 'textScore' }
      }
    )
    .sort({ score: { $meta: 'textScore' } })
    .limit(20);

    return res.json({ results });
  } catch (error) {
    next(error);
  }
});

export default router;
