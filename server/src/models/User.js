import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    platformRole: { type: String, enum: ['user', 'platform_admin'], default: 'user', index: true },
    status: { type: String, enum: ['active', 'blocked'], default: 'active', index: true },
    blockedReason: { type: String, default: '' },
    blockedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    platformRole: this.platformRole,
    status: this.status,
    createdAt: this.createdAt
  };
};

export const User = mongoose.model('User', userSchema);
