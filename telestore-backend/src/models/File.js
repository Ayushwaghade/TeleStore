import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema({
  chunkIndex: { type: Number, required: true },
  telegramMessageId: { type: String, required: true },
  iv: { type: String, required: true }
}, { _id: false });

const fileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  originalName: { type: String, required: true },
  mimeType: { type: String },
  sizeBytes: { type: Number },
  sha256Hash: { type: String, index: true, default: null },
  folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
  isChunked: { type: Boolean, default: false },
  chunks: [chunkSchema],
  isDeleted: { type: Boolean, default: false },
  isDuplicate: { type: Boolean, default: false },
  thumbnailBase64: { type: String, default: null },
  tags: [String],
  revokedShareTokens: [{
    token: { type: String, required: true },
    revokedAt: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now }
});

// Compound index: { userId: 1, folderId: 1, isDeleted: 1 }
fileSchema.index({ userId: 1, folderId: 1, isDeleted: 1 });

// Text index on originalName
fileSchema.index({ originalName: 'text' });

export default mongoose.model('File', fileSchema);
