import mongoose from 'mongoose';

const contributionSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    period: { type: mongoose.Schema.Types.ObjectId, ref: 'ContributionPeriod', required: true },
    periodKey: { type: String, required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    transaction: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerTransaction', required: true },
    paidAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

contributionSchema.index({ group: 1, member: 1, periodKey: 1 }, { unique: true });
contributionSchema.index({ group: 1, periodKey: 1, paidAt: -1 });

export const Contribution = mongoose.model('Contribution', contributionSchema);
