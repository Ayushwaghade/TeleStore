import express from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import File from '../models/File.js';
import User from '../models/User.js';
import Folder from '../models/Folder.js';
import { uploadSessions } from '../services/fileService.js';
import { encrypt, decrypt } from '../services/encryptionService.js';
import { uploadBuffer, downloadBuffer, deleteMessages, getRecentDocuments } from '../services/telegramService.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

// Per-user sync debounce: only poll Telegram once every 30 seconds per user
const syncDebounceMap = new Map(); // userId -> lastSyncTimestamp

/**
 * POST /api/files/upload/initiate
 * Body: { fileName, mimeType, totalSizeBytes, sha256Hash }
 */
router.post('/upload/initiate', async (req, res, next) => {
  try {
    const { fileName, mimeType, totalSizeBytes, sha256Hash, thumbnailBase64 } = req.body;
    
    if (!fileName || totalSizeBytes === undefined || !sha256Hash) {
      return res.status(400).json({ error: 'Missing required parameters: fileName, totalSizeBytes, sha256Hash' });
    }

    // 1. Check for deduplication (only for files with a real content hash, scoped to the current user)
    const duplicate = sha256Hash
      ? await File.findOne({ userId: req.userId, sha256Hash, isDeleted: false })
      : null;
    if (duplicate) {
      // Create new File document pointing to same chunks array
      const newFile = new File({
        userId: req.userId,
        originalName: fileName,
        mimeType,
        sizeBytes: totalSizeBytes,
        sha256Hash,
        isChunked: duplicate.isChunked,
        chunks: duplicate.chunks.map(chunk => ({
          chunkIndex: chunk.chunkIndex,
          telegramMessageId: chunk.telegramMessageId,
          iv: chunk.iv
        })),
        isDuplicate: true,
        thumbnailBase64: duplicate.thumbnailBase64 || thumbnailBase64 || null
      });
      await newFile.save();

      // Increment user storageLogicalBytes but NOT storageUsedBytes
      const user = await User.findById(req.userId);
      user.storageLogicalBytes += totalSizeBytes;
      await user.save();

      return res.json({ status: 'duplicate', fileId: newFile._id });
    }

    // 2. If no duplicate: initialize upload session
    const CHUNK_SIZE = 50 * 1024 * 1024; // 50 MB
    const totalChunks = Math.ceil(totalSizeBytes / CHUNK_SIZE) || 1;
    const uploadId = crypto.randomUUID();

    uploadSessions.set(uploadId, {
      userId: req.userId,
      fileName,
      mimeType,
      totalSizeBytes,
      sha256Hash,
      totalChunks,
      thumbnailBase64: thumbnailBase64 || null,
      chunks: new Map(), // Key: chunkIndex (Number), Value: Buffer
      createdAt: Date.now()
    });

    return res.json({
      uploadId,
      totalChunks,
      chunkSizeBytes: CHUNK_SIZE
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/files/upload/:uploadId/chunk/:chunkIndex
 * Reads raw request body as Buffer. Capped at 55mb.
 */
router.put(
  '/upload/:uploadId/chunk/:chunkIndex',
  express.raw({ type: 'application/octet-stream', limit: '55mb' }),
  async (req, res, next) => {
    try {
      const { uploadId, chunkIndex } = req.params;
      const idx = parseInt(chunkIndex);

      const session = uploadSessions.get(uploadId);
      if (!session) {
        return res.status(404).json({ error: 'Upload session not found or expired' });
      }

      if (session.userId !== req.userId) {
        return res.status(403).json({ error: 'Unauthorized session access' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Empty or invalid binary body. Must use application/octet-stream.' });
      }

      session.chunks.set(idx, req.body);
      return res.json({ received: true, chunkIndex: idx });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/files/upload/:uploadId/complete
 */
router.post('/upload/:uploadId/complete', async (req, res, next) => {
  try {
    const { uploadId } = req.params;
    
    const session = uploadSessions.get(uploadId);
    if (!session) {
      return res.status(404).json({ error: 'Upload session not found or expired' });
    }

    if (session.userId !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized session access' });
    }

    // Verify all chunks are received
    if (session.chunks.size !== session.totalChunks) {
      return res.status(400).json({
        error: `Incomplete upload. Received ${session.chunks.size} of ${session.totalChunks} chunks.`
      });
    }

    const user = await User.findById(req.userId);
    if (!user || !user.telegramChannelId || !user.telegramAccessHash) {
      return res.status(500).json({ error: 'User Telegram storage is not initialized properly.' });
    }

    const chunkManifest = [];

    // Process and upload each chunk sequentially to Telegram
    for (let i = 0; i < session.totalChunks; i++) {
      const chunkBuffer = session.chunks.get(i);
      if (!chunkBuffer) {
        return res.status(400).json({ error: `Missing chunk at index ${i}` });
      }

      // Encrypt chunk
      const { encrypted, iv } = encrypt(chunkBuffer);

      // Upload to Telegram channel
      const telegramFileName = session.totalChunks === 1
        ? session.fileName
        : `${session.fileName}_chunk_${i}`;
      let messageId;
      try {
        messageId = await uploadBuffer(
          user.telegramChannelId,
          user.telegramAccessHash,
          encrypted,
          telegramFileName
        );
      } catch (tgError) {
        console.error(`Telegram upload error on chunk ${i}:`, tgError);
        return res.status(502).json({ error: `Failed to upload chunk ${i} to Telegram storage` });
      }

      chunkManifest.push({
        chunkIndex: i,
        telegramMessageId: messageId,
        iv
      });
    }

    // Create File record in MongoDB
    const newFile = new File({
      userId: req.userId,
      originalName: session.fileName,
      mimeType: session.mimeType,
      sizeBytes: session.totalSizeBytes,
      sha256Hash: session.sha256Hash,
      isChunked: session.totalChunks > 1,
      chunks: chunkManifest,
      isDeleted: false,
      isDuplicate: false,
      thumbnailBase64: session.thumbnailBase64
    });
    await newFile.save();

    // Update user's storage records
    user.storageUsedBytes += session.totalSizeBytes;
    user.storageLogicalBytes += session.totalSizeBytes;
    await user.save();

    // Remove from in-memory map
    uploadSessions.delete(uploadId);

    return res.json({
      fileId: newFile._id,
      fileName: newFile.originalName
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/files
 * Query Params: folderId, page, size, sortBy, order
 */
router.get('/', async (req, res, next) => {
  try {
    const { folderId, page = 0, size = 50, sortBy = 'createdAt', order = 'desc' } = req.query;
    
    const parsedPage = parseInt(page);
    const parsedSize = parseInt(size);
    const sortOrder = order === 'asc' ? 1 : -1;

    // 2-way channel sync from Telegram (debounced per user — max once per 30s)
    try {
      const now = Date.now();
      const lastSync = syncDebounceMap.get(req.userId) || 0;
      if (now - lastSync > 30000) {
        syncDebounceMap.set(req.userId, now);
        const user = await User.findById(req.userId);
        if (user && user.telegramChannelId && user.telegramAccessHash) {
          const recentMessages = await getRecentDocuments(user.telegramChannelId, user.telegramAccessHash, 50);
          if (recentMessages && recentMessages.length > 0) {
            let statsChanged = false;
            for (const message of recentMessages) {
              if (message.media && message.media.document) {
                const telegramMessageId = message.id.toString();
                
                // Check if we already track this document message ID
                const existing = await File.findOne({
                  userId: req.userId,
                  'chunks.telegramMessageId': telegramMessageId
                });
                
                if (!existing) {
                  const doc = message.media.document;
                  let originalName = 'Telegram_File_' + telegramMessageId;
                  if (doc.attributes) {
                    for (const attr of doc.attributes) {
                      if (attr.fileName || attr.filename) {
                        originalName = attr.fileName || attr.filename;
                        break;
                      }
                    }
                  }
                  const sizeBytes = doc.size ? parseInt(doc.size.toString()) : 0;
                  const mimeType = doc.mimeType || 'application/octet-stream';
                  const createdAt = message.date ? new Date(message.date * 1000) : new Date();

                  const newFile = new File({
                    userId: req.userId,
                    originalName,
                    mimeType,
                    sizeBytes,
                    sha256Hash: null, // externally-uploaded files have no client-computed hash
                    isChunked: false,
                    chunks: [{
                      chunkIndex: 0,
                      telegramMessageId: telegramMessageId,
                      iv: 'none'
                    }],
                    isDeleted: false,
                    isDuplicate: false,
                    thumbnailBase64: null,
                    createdAt
                  });
                  await newFile.save();

                  user.storageUsedBytes += sizeBytes;
                  user.storageLogicalBytes += sizeBytes;
                  statsChanged = true;
                }
              }
            }
            if (statsChanged) {
              await user.save();
            }
          }
        }
      }
    } catch (syncErr) {
      console.error('2-way sync error (non-fatal):', syncErr);
    }

    // Build query (folderId can be null representing root)
    const query = {
      userId: req.userId,
      isDeleted: false,
      folderId: folderId || null
    };

    const total = await File.countDocuments(query);
    const files = await File.find(query)
      .sort({ [sortBy]: sortOrder })
      .skip(parsedPage * parsedSize)
      .limit(parsedSize);

    return res.json({
      files,
      total,
      page: parsedPage,
      size: parsedSize
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/files/:fileId
 * Metadata view
 */
router.get('/:fileId', async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, userId: req.userId });
    if (!file) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }
    return res.json(file);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/files/:fileId/download
 * Streams chunk by chunk from Telegram to client. Decrypts in memory on the fly.
 */
router.get('/:fileId/download', async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, userId: req.userId });
    if (!file) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }

    const user = await User.findById(req.userId);
    if (!user || !user.telegramChannelId || !user.telegramAccessHash) {
      return res.status(500).json({ error: 'User Telegram storage is not configured properly.' });
    }

    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);

    // Download, decrypt, and stream each chunk sequentially
    for (const chunk of file.chunks) {
      let encryptedBuffer;
      try {
        encryptedBuffer = await downloadBuffer(
          user.telegramChannelId,
          user.telegramAccessHash,
          chunk.telegramMessageId
        );
      } catch (tgError) {
        console.error(`Telegram download error for chunk ${chunk.chunkIndex}:`, tgError);
        // If download fails halfway, we can't send a normal 500 error because headers are already sent.
        // We write a close/error stream or destroy the socket.
        res.destroy();
        return;
      }

      const decrypted = decrypt(encryptedBuffer, chunk.iv);
      res.write(decrypted);
    }

    res.end();
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/files/:fileId
 * Body: { originalName?, folderId? }
 */
router.put('/:fileId', async (req, res, next) => {
  try {
    const { originalName, folderId } = req.body;
    
    const file = await File.findOne({ _id: req.params.fileId, userId: req.userId });
    if (!file) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }

    if (originalName) {
      file.originalName = originalName;
    }

    if (folderId !== undefined) {
      if (folderId === null) {
        file.folderId = null;
      } else {
        const folder = await Folder.findOne({ _id: folderId, userId: req.userId });
        if (!folder) {
          return res.status(400).json({ error: 'Target folder not found or unauthorized' });
        }
        file.folderId = folder._id;
      }
    }

    await file.save();
    return res.json(file);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/files/:fileId
 * Soft delete.
 */
router.delete('/:fileId', async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, userId: req.userId });
    if (!file) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }

    if (!file.isDeleted) {
      file.isDeleted = true;
      await file.save();

      // Subtract from user's storageLogicalBytes
      const user = await User.findById(req.userId);
      user.storageLogicalBytes = Math.max(0, user.storageLogicalBytes - file.sizeBytes);
      await user.save();
    }

    return res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/files/:fileId/permanent
 * Deletes from Telegram and MongoDB.
 */
router.delete('/:fileId/permanent', async (req, res, next) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, userId: req.userId });
    if (!file) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // 1. If not a duplicate, delete actual messages from Telegram
    if (!file.isDuplicate) {
      const messageIds = file.chunks.map(chunk => chunk.telegramMessageId);
      if (messageIds.length > 0 && user.telegramChannelId && user.telegramAccessHash) {
        try {
          await deleteMessages(user.telegramChannelId, user.telegramAccessHash, messageIds);
        } catch (tgError) {
          console.error('Failed to delete messages from Telegram:', tgError);
          // Proceed with MongoDB deletion anyway to avoid blocking the user, or return 502.
          // Let's proceed to maintain local consistency, but log it.
        }
      }
    }

    // 2. Delete file document from MongoDB
    await File.findByIdAndDelete(file._id);

    // 3. Subtract from storageUsedBytes and storageLogicalBytes
    // Note: if file was soft-deleted earlier, storageLogicalBytes has already been subtracted.
    if (!file.isDeleted) {
      user.storageLogicalBytes = Math.max(0, user.storageLogicalBytes - file.sizeBytes);
    }
    // Only subtract storageUsedBytes if this is the original (non-duplicate) copy of the bytes.
    if (!file.isDuplicate) {
      user.storageUsedBytes = Math.max(0, user.storageUsedBytes - file.sizeBytes);
    }
    await user.save();

    return res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/files/:fileId/share
 * Generates a public JWT token for streaming access.
 */
router.post('/:fileId/share', async (req, res, next) => {
  try {
    const file = await File.findOne({
      _id: req.params.fileId,
      userId: req.userId,
      isDeleted: false
    });

    if (!file) return res.status(404).json({ error: 'File not found' });

    // Parse expiry from request body, default to 24 hours
    const { expiresIn = '24h' } = req.body;

    // Validate expiry option
    const allowed = ['1h', '24h', '7d', '30d', 'never'];
    if (!allowed.includes(expiresIn)) {
      return res.status(400).json({ error: 'Invalid expiry option' });
    }

    const payload = {
      fileId: file._id.toString(),
      ownerId: req.userId,
      originalName: file.originalName,
      mimeType: file.mimeType,
    };

    const token = expiresIn === 'never'
      ? jwt.sign(payload, process.env.SHARE_TOKEN_SECRET)
      : jwt.sign(payload, process.env.SHARE_TOKEN_SECRET, { expiresIn });

    const shareUrl = `${process.env.FRONTEND_URL}/share/${token}`;

    res.json({
      shareUrl,
      token,
      expiresIn,
      fileName: file.originalName,
      fileSize: file.sizeBytes,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/files/:fileId/share
 * Revokes a share link by adding its token to a revocation blocklist.
 */
router.delete('/:fileId/share', async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ error: 'Token is required for revocation' });
    }

    const result = await File.updateOne(
      { _id: req.params.fileId, userId: req.userId },
      { $push: { revokedShareTokens: { token, revokedAt: new Date() } } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'File not found or unauthorized' });
    }

    res.json({ revoked: true });
  } catch (error) {
    next(error);
  }
});

export default router;
