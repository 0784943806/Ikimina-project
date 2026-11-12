import mongoose from 'mongoose';

const idempotencyRecordSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    operation: { type: String, required: true },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now, expires: 86400 }
  },
  { timestamps: false }
);

idempotencyRecordSchema.index({ user: 1, key: 1 }, { unique: true });

export const IdempotencyRecord = mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
