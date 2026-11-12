import mongoose from 'mongoose';

const loanApprovalSchema = new mongoose.Schema(
  {
    loan: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan', required: true, index: true },
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: ['approved', 'rejected'], required: true },
    reason: { type: String, default: '', maxlength: 500 },
    decidedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

loanApprovalSchema.index({ loan: 1, admin: 1 }, { unique: true });
loanApprovalSchema.index({ loan: 1, decision: 1 });

export const LoanApproval = mongoose.model('LoanApproval', loanApprovalSchema);
