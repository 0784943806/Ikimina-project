import mongoose from 'mongoose';

const contributionPeriodSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    periodKey: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger }
  },
  { timestamps: true }
);

contributionPeriodSchema.index({ group: 1, periodKey: 1 }, { unique: true });
contributionPeriodSchema.index({ group: 1, startDate: -1 });

export const ContributionPeriod = mongoose.model('ContributionPeriod', contributionPeriodSchema);
