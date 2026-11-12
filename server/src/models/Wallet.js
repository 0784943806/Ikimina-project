import mongoose from 'mongoose';

const walletSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    currency: { type: String, default: 'RWF', enum: ['RWF'] },
    balance: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger }
  },
  { timestamps: true }
);

export const Wallet = mongoose.model('Wallet', walletSchema);
