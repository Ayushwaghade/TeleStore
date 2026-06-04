import mongoose from 'mongoose';

const folderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
  path: { type: String },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Folder', folderSchema);
