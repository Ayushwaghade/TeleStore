import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  telegramChannelId: { type: String, default: null },
  telegramAccessHash: { type: String, default: null },
  storageUsedBytes: { type: Number, default: 0 },
  storageLogicalBytes: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('User', userSchema);
