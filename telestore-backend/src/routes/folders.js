import express from 'express';
import Folder from '../models/Folder.js';
import File from '../models/File.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

/**
 * POST /api/folders
 * Body: { name, parentId? }
 */
router.post('/', async (req, res, next) => {
  try {
    const { name, parentId } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Folder name is required' });
    }

    let path = `/${name}`;
    if (parentId) {
      const parentFolder = await Folder.findOne({ _id: parentId, userId: req.userId });
      if (!parentFolder) {
        return res.status(400).json({ error: 'Parent folder not found or unauthorized' });
      }
      path = `${parentFolder.path}/${name}`;
    }

    const folder = new Folder({
      userId: req.userId,
      name,
      parentId: parentId || null,
      path
    });

    await folder.save();
    return res.status(201).json(folder);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/folders
 * Returns all folders for the authenticated user as a flat list
 */
router.get('/', async (req, res, next) => {
  try {
    const folders = await Folder.find({ userId: req.userId });
    return res.json(folders);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/folders/:folderId
 * Body: { name }
 */
router.put('/:folderId', async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Folder name is required' });
    }

    const folder = await Folder.findOne({ _id: req.params.folderId, userId: req.userId });
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found or unauthorized' });
    }

    folder.name = name;

    // Recalculate path
    let newPath = `/${name}`;
    if (folder.parentId) {
      const parentFolder = await Folder.findOne({ _id: folder.parentId, userId: req.userId });
      if (parentFolder) {
        newPath = `${parentFolder.path}/${name}`;
      }
    }
    const oldPath = folder.path;
    folder.path = newPath;
    await folder.save();

    // Also update paths of subfolders if any exist
    if (oldPath !== newPath) {
      const subfolders = await Folder.find({ userId: req.userId, path: new RegExp(`^${oldPath}/`) });
      for (const sub of subfolders) {
        sub.path = sub.path.replace(oldPath, newPath);
        await sub.save();
      }
    }

    return res.json(folder);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/folders/:folderId
 * Moves all files inside the folder to root (folderId = null) and deletes the folder document.
 */
router.delete('/:folderId', async (req, res, next) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.folderId, userId: req.userId });
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found or unauthorized' });
    }

    // Move direct child files to root (folderId = null)
    await File.updateMany(
      { userId: req.userId, folderId: folder._id },
      { folderId: null }
    );

    // If subfolders exist, update their parentId to the deleted folder's parentId,
    // or null if they should move up to root.
    await Folder.updateMany(
      { userId: req.userId, parentId: folder._id },
      { parentId: folder.parentId || null }
    );

    await Folder.findByIdAndDelete(folder._id);
    return res.json({ message: 'Folder deleted and files moved to root' });
  } catch (error) {
    next(error);
  }
});

export default router;
