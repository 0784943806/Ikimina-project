import mongoose from 'mongoose';

const accountType = { type: String, enum: ['external', 'wallet', 'pool'], required: true };

const ledgerSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['wallet_topup', 'wallet_withdrawal', 'contribution', 'loan_payout', 'loan_repayment', 'reversal']
    },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    currency: { type: String, default: 'RWF', enum: ['RWF'] },
    sourceType: accountType,
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    destinationType: accountType,
    destinationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    loan: { type: mongoose.Schema.Types.ObjectId, ref: 'Loan', default: null, index: true },
    contribution: { type: mongoose.Schema.Types.ObjectId, ref: 'Contribution', default: null },
    reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerTransaction', default: null },
    status: { type: String, enum: ['completed'], default: 'completed' },
    description: { type: String, required: true, maxlength: 500 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ledgerSchema.index({ group: 1, createdAt: -1 });
ledgerSchema.index({ user: 1, createdAt: -1 });
ledgerSchema.index({ type: 1, createdAt: -1 });
ledgerSchema.index({ loan: 1, type: 1 });
ledgerSchema.index(
  { reversalOf: 1 },
  { unique: true, partialFilterExpression: { reversalOf: { $type: 'objectId' } } }
);

function rejectMutation() {
  if (this.getOptions && this.getOptions().allowLedgerMutation) return;
  throw new Error('Ledger transactions are immutable. Use a reversing entry to correct a transaction.');
}

for (const operation of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
  ledgerSchema.pre(operation, { document: false, query: true }, rejectMutation);
}
ledgerSchema.pre('deleteOne', { document: true, query: false }, function rejectDocumentDelete() {
  throw new Error('Ledger transactions are immutable. Use a reversing entry to correct a transaction.');
});

export const LedgerTransaction = mongoose.model('LedgerTransaction', ledgerSchema);
