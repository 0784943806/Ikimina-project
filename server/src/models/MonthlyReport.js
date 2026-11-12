import mongoose from 'mongoose';

export const REPORT_DISCLAIMER_AI = "Written with AI from the group's ledger. Check the transaction history for exact figures.";
export const REPORT_DISCLAIMER_MANUAL = "Written manually by a group administrator from the group's ledger. Check the transaction history for exact figures.";
export const REPORT_DISCLAIMER = REPORT_DISCLAIMER_AI;

const monthlyReportSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    reportingMonth: { type: String, required: true },
    language: { type: String, enum: ['en', 'rw'], required: true },
    title: { type: String, required: true, maxlength: 200 },
    report: { type: String, required: true, maxlength: 8000 },
    metrics: { type: mongoose.Schema.Types.Mixed, required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['draft', 'published'], default: 'published', index: true },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },
    source: { type: String, enum: ['ai', 'manual'], default: 'manual', index: true },
    disclaimer: { type: String, default: REPORT_DISCLAIMER_MANUAL },
    aiProvider: { type: String, default: '' },
    aiModel: { type: String, default: '' }
  },
  { timestamps: true }
);

monthlyReportSchema.index({ group: 1, reportingMonth: 1, language: 1 }, { unique: true });
monthlyReportSchema.index({ group: 1, status: 1, publishedAt: -1 });
monthlyReportSchema.index({ group: 1, createdAt: -1 });

export const MonthlyReport = mongoose.model('MonthlyReport', monthlyReportSchema);
