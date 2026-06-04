/**
 * fileService.js
 * 
 * WARNING: Storing raw file chunk buffers in memory ('uploadSessions' Map)
 * is a development-only approach to avoid local disk writing. 
 * In a high-traffic production environment, this will consume significant RAM 
 * and can lead to Out-Of-Memory (OOM) crashes.
 * For production, chunks should be streamed directly to Telegram part-by-part, 
 * or temporary persistent storage (e.g. cloud bucket or temp disk) should be used.
 */

export const uploadSessions = new Map();
// Key: uploadId (UUID)
// Value: { userId, fileName, mimeType, totalSizeBytes, sha256Hash,
//          totalChunks, chunks: Map<chunkIndex, Buffer>, createdAt }

// Cleanup job: runs every 10 minutes, deletes sessions older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000; // 2 hours ago
  let deletedCount = 0;
  
  for (const [id, session] of uploadSessions) {
    if (session.createdAt < cutoff) {
      uploadSessions.delete(id);
      deletedCount++;
    }
  }
  
  if (deletedCount > 0) {
    console.log(`[Cleanup] Deleted ${deletedCount} expired upload sessions.`);
  }
}, 10 * 60 * 1000);
