import express from 'express';
import jwt from 'jsonwebtoken';
import File from '../models/File.js';
import User from '../models/User.js';
import { decrypt } from '../services/encryptionService.js';
import { downloadBuffer } from '../services/telegramService.js';

const router = express.Router();

/**
 * GET /api/share/:token/info
 * Retrieves file metadata using shareable token without downloading file content.
 */
router.get('/:token/info', async (req, res, next) => {
  try {
    let payload;
    try {
      payload = jwt.verify(req.params.token, process.env.SHARE_TOKEN_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(410).json({ error: 'This link has expired.' });
      }
      return res.status(401).json({ error: 'Invalid or tampered link.' });
    }

    const file = await File.findOne({
      _id: payload.fileId,
      isDeleted: false
    });

    if (!file) {
      return res.status(404).json({ error: 'File no longer exists.' });
    }

    const isRevoked = file.revokedShareTokens?.some(r => r.token === req.params.token);
    if (isRevoked) {
      return res.status(410).json({ error: 'This link has been revoked.' });
    }

    res.json({
      fileName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      expiresAt: payload.exp ? new Date(payload.exp * 1000) : null
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/share/:token
 * Streams the decrypted file contents to anonymous clients.
 */
router.get('/:token', async (req, res, next) => {
  try {
    let payload;
    try {
      payload = jwt.verify(req.params.token, process.env.SHARE_TOKEN_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(410).json({ error: 'This link has expired.' });
      }
      return res.status(401).json({ error: 'Invalid or tampered link.' });
    }

    const file = await File.findOne({
      _id: payload.fileId,
      isDeleted: false
    });

    if (!file) {
      return res.status(404).json({ error: 'File no longer exists.' });
    }

    const isRevoked = file.revokedShareTokens?.some(r => r.token === req.params.token);
    if (isRevoked) {
      return res.status(410).json({ error: 'This link has been revoked.' });
    }

    const owner = await User.findById(file.userId)
      .select('telegramChannelId telegramAccessHash');

    if (!owner || !owner.telegramChannelId || !owner.telegramAccessHash) {
      return res.status(404).json({ error: 'File owner storage is not configured properly.' });
    }

    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);

    // Stream decrypted file - download each chunk sequentially from Telegram and decrypt on the fly
    for (const chunk of file.chunks) {
      let encryptedBuffer;
      try {
        encryptedBuffer = await downloadBuffer(
          owner.telegramChannelId,
          owner.telegramAccessHash,
          chunk.telegramMessageId
        );
      } catch (tgError) {
        console.error(`Telegram share download error for chunk ${chunk.chunkIndex}:`, tgError);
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

export default router;
