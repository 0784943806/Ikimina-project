import mongoose from 'mongoose';

const problemReportSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    category: {
      type: String,
      enum: ['contributions', 'loans', 'group_admin', 'ledger', 'account', 'other'],
      required: true
    },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    status: { type: String, enum: ['open', 'in_review', 'resolved', 'rejected'], default: 'open', index: true },
    resolutionNotes: { type: String, default: '', maxlength: 3000 },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

problemReportSchema.index({ status: 1, createdAt: -1 });

export const ProblemReport = mongoose.model('ProblemReport', problemReportSchema);
