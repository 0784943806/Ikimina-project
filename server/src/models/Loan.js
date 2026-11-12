import mongoose from 'mongoose';

const loanSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    principal: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'rejected', 'active', 'partially_repaid', 'repaid', 'overdue'],
      default: 'pending_approval',
      index: true
    },
    interestRatePct: { type: Number, required: true, min: 0 },
    totalOwed: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    dueDate: { type: Date, default: null, index: true },
    requestedAt: { type: Date, default: Date.now },
    approvedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' },
    payoutTransaction: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerTransaction', default: null },
    paidOutAt: { type: Date, default: null }
  },
  { timestamps: true }
);

loanSchema.index({ group: 1, status: 1, requestedAt: -1 });
loanSchema.index({ member: 1, status: 1 });
loanSchema.index(
  { member: 1, group: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['pending_approval', 'approved', 'active', 'partially_repaid', 'overdue'] }
    },
    name: 'one_open_loan_per_member_group'
  }
);
loanSchema.index(
  { payoutTransaction: 1 },
  { unique: true, partialFilterExpression: { payoutTransaction: { $type: 'objectId' } } }
);

export const Loan = mongoose.model('Loan', loanSchema);
