import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    invitationCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    status: { type: String, enum: ['active', 'frozen'], default: 'active', index: true },
    frozenReason: { type: String, default: '' },
    frozenAt: { type: Date, default: null },
    poolBalance: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
    contributionAmount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    contributionFrequency: { type: String, enum: ['weekly', 'monthly'], default: 'monthly' },
    interestRatePct: { type: Number, required: true, min: 0, max: 100 },
    maxLoanMultiplier: { type: Number, required: true, min: 0.1, max: 10 },
    loanTermDays: { type: Number, required: true, min: 1, max: 365 },
    includeMemberNamesInReports: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true }
);

export const Group = mongoose.model('Group', groupSchema);
