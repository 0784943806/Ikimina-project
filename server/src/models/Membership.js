import mongoose from 'mongoose';

const membershipSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member', index: true },
    status: { type: String, enum: ['active', 'removed'], default: 'active', index: true },
    joinedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

membershipSchema.index({ user: 1, group: 1 }, { unique: true });
membershipSchema.index({ group: 1, status: 1, role: 1 });
membershipSchema.index({ user: 1, status: 1 });

export const Membership = mongoose.model('Membership', membershipSchema);
