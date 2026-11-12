import mongoose from 'mongoose';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Wallet } from '../models/Wallet.js';
import { Group } from '../models/Group.js';
import { IdempotencyRecord } from '../models/IdempotencyRecord.js';
import { ApiError } from '../utils/ApiError.js';
import { generateReference } from '../utils/reference.js';
import { isValidAmount } from '../utils/money.js';

export function withTransaction(work) {
  return mongoose.connection.transaction(work);
}

function replayIdempotent(record, operation) {
  if (record.operation !== operation) {
    throw new ApiError(
      409,
      'This idempotency key was already used for a different operation.',
      'IDEMPOTENCY_KEY_REUSED'
    );
  }
  if (!record.result) {
    throw new ApiError(409, 'This idempotency key is already being processed.', 'IDEMPOTENCY_IN_PROGRESS');
  }
  return { ...record.result, replayed: true };
}

export async function runIdempotent({ userId, key, operation, work }) {
  if (!key) return withTransaction(work);
  const existing = await IdempotencyRecord.findOne({ user: userId, key }).lean();
  if (existing) return replayIdempotent(existing, operation);
  try {
    return await withTransaction(async (session) => {
      const result = await work(session);
      await IdempotencyRecord.create([{ user: userId, key, operation, result }], { session });
      return result;
    });
  } catch (error) {
    if (error?.code === 11000) {
      const record = await IdempotencyRecord.findOne({ user: userId, key }).lean();
      if (record) return replayIdempotent(record, operation);
    }
    throw error;
  }
}

async function debitAccount(account, amount, session, groupId) {
  if (account.type === 'external') return;
  if (account.type === 'wallet') {
    const wallet = await Wallet.findOneAndUpdate(
      { _id: account.id, balance: { $gte: amount } },
      { $inc: { balance: -amount } },
      { new: true, session }
    );
    if (!wallet) throw new ApiError(409, 'Insufficient wallet balance for this transaction.', 'INSUFFICIENT_WALLET_BALANCE');
    return;
  }
  if (account.type === 'pool') {
    const group = await Group.findOneAndUpdate(
      { _id: account.id, status: 'active', poolBalance: { $gte: amount } },
      { $inc: { poolBalance: -amount } },
      { new: true, session }
    );
    if (!group) throw new ApiError(409, 'Insufficient group pool balance or the group is frozen.', 'INSUFFICIENT_POOL_BALANCE');
    return;
  }
  throw new ApiError(400, 'Unknown ledger source account.', 'INVALID_LEDGER_ACCOUNT');
}

async function creditAccount(account, amount, session) {
  if (account.type === 'external') return;
  if (account.type === 'wallet') {
    const wallet = await Wallet.findOneAndUpdate({ _id: account.id }, { $inc: { balance: amount } }, { new: true, session });
    if (!wallet) throw new ApiError(400, 'Destination wallet not found.', 'INVALID_LEDGER_ACCOUNT');
    return;
  }
  if (account.type === 'pool') {
    const group = await Group.findOneAndUpdate(
      { _id: account.id, status: 'active' },
      { $inc: { poolBalance: amount } },
      { new: true, session }
    );
    if (!group) throw new ApiError(409, 'The destination group is frozen or unavailable.', 'GROUP_FROZEN');
    return;
  }
  throw new ApiError(400, 'Unknown ledger destination account.', 'INVALID_LEDGER_ACCOUNT');
}

export async function transfer({
  type,
  amount,
  source,
  destination,
  group = null,
  user = null,
  initiatedBy,
  loan = null,
  contribution = null,
  description,
  metadata = {},
  reversalOf = null,
  session,
  reference,
  createdAt
}) {
  if (!session) throw new Error('A database session is required for ledger transfers.');
  if (!isValidAmount(amount)) throw new ApiError(400, 'Amount must be a positive whole RWF value.', 'INVALID_AMOUNT');
  if (!source || !destination) throw new ApiError(400, 'Source and destination accounts are required.', 'INVALID_LEDGER_ACCOUNT');

  await debitAccount(source, amount, session, group);
  await creditAccount(destination, amount, session);

  const payload = {
    reference: reference || generateReference(type),
    type,
    amount,
    sourceType: source.type,
    sourceId: source.id || null,
    destinationType: destination.type,
    destinationId: destination.id || null,
    group,
    user,
    initiatedBy,
    loan,
    contribution,
    reversalOf,
    description,
    status: 'completed',
    metadata
  };
  if (createdAt) {
    payload.createdAt = createdAt;
    payload.updatedAt = createdAt;
  }
  const [transaction] = await LedgerTransaction.create([payload], { session });
  return transaction;
}

export async function reverseTransaction({ originalId, initiatedBy, reason, session }) {
  if (!reason || !reason.trim()) throw new ApiError(400, 'A reason is required to reverse a transaction.', 'REASON_REQUIRED');
  const reverse = async (txn) => {
    const original = await LedgerTransaction.findById(originalId).session(txn);
    if (!original) throw new ApiError(404, 'Transaction not found.', 'NOT_FOUND');
    if (original.type === 'reversal') {
      throw new ApiError(409, 'A reversal entry cannot itself be reversed.', 'CANNOT_REVERSE_REVERSAL');
    }
    const already = await LedgerTransaction.findOne({ reversalOf: original._id }).session(txn);
    if (already) throw new ApiError(409, 'This transaction has already been reversed.', 'ALREADY_REVERSED');
    return transfer({
      type: 'reversal',
      amount: original.amount,
      source: { type: original.destinationType, id: original.destinationId },
      destination: { type: original.sourceType, id: original.sourceId },
      group: original.group,
      user: original.user,
      initiatedBy,
      loan: original.loan,
      description: `Reversal of ${original.reference}: ${reason.trim()}`,
      metadata: {
        ...(original.metadata || {}),
        originalReference: original.reference,
        originalType: original.type
      },
      reversalOf: original._id,
      session: txn
    });
  };

  try {
    return session ? await reverse(session) : await withTransaction(reverse);
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'This transaction has already been reversed.', 'ALREADY_REVERSED');
    }
    throw error;
  }
}

export function ledgerScopeForUser(user) {
  if (user.platformRole === 'platform_admin') return {};
  return { user: user._id };
}

export async function walletBalanceFromLedger(walletId) {
  const result = await LedgerTransaction.aggregate([
    {
      $match: {
        $or: [
          { destinationType: 'wallet', destinationId: new mongoose.Types.ObjectId(walletId) },
          { sourceType: 'wallet', sourceId: new mongoose.Types.ObjectId(walletId) }
        ]
      }
    },
    {
      $group: {
        _id: null,
        credits: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$destinationType', 'wallet'] }, { $eq: ['$destinationId', new mongoose.Types.ObjectId(walletId)] }] }, '$amount', 0]
          }
        },
        debits: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$sourceType', 'wallet'] }, { $eq: ['$sourceId', new mongoose.Types.ObjectId(walletId)] }] }, '$amount', 0]
          }
        }
      }
    }
  ]);
  const row = result[0] || { credits: 0, debits: 0 };
  return row.credits - row.debits;
}

export async function poolBalanceFromLedger(groupId) {
  const result = await LedgerTransaction.aggregate([
    { $match: { group: new mongoose.Types.ObjectId(groupId) } },
    {
      $group: {
        _id: null,
        credits: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$destinationType', 'pool'] }, { $eq: ['$destinationId', new mongoose.Types.ObjectId(groupId)] }] }, '$amount', 0]
          }
        },
        debits: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$sourceType', 'pool'] }, { $eq: ['$sourceId', new mongoose.Types.ObjectId(groupId)] }] }, '$amount', 0]
          }
        }
      }
    }
  ]);
  const row = result[0] || { credits: 0, debits: 0 };
  return row.credits - row.debits;
}

export function ledgerAmountExpression(types) {
  return {
    $cond: [
      { $in: ['$type', types] },
      '$amount',
      {
        $cond: [
          { $and: [{ $eq: ['$type', 'reversal'] }, { $in: ['$metadata.originalType', types] }] },
          { $multiply: ['$amount', -1] },
          0
        ]
      }
    ]
  };
}

export function ledgerCountExpression(types) {
  return {
    $cond: [
      { $in: ['$type', types] },
      1,
      {
        $cond: [
          { $and: [{ $eq: ['$type', 'reversal'] }, { $in: ['$metadata.originalType', types] }] },
          -1,
          0
        ]
      }
    ]
  };
}

export async function netLedgerTotals(match, types, { session = null } = {}) {
  const aggregate = LedgerTransaction.aggregate([
    { $match: { ...match, type: { $in: [...types, 'reversal'] } } },
    {
      $group: {
        _id: null,
        total: { $sum: ledgerAmountExpression(types) },
        count: { $sum: ledgerCountExpression(types) }
      }
    }
  ]);
  if (session) aggregate.session(session);
  const result = await aggregate;
  return {
    total: Math.max(0, result[0]?.total || 0),
    count: Math.max(0, result[0]?.count || 0)
  };
}

export function serializeTransaction(txn) {
  return {
    id: txn._id,
    reference: txn.reference,
    type: txn.type,
    amount: txn.amount,
    currency: txn.currency,
    sourceType: txn.sourceType,
    sourceId: txn.sourceId,
    destinationType: txn.destinationType,
    destinationId: txn.destinationId,
    group: txn.group,
    user: txn.user,
    initiatedBy: txn.initiatedBy,
    loan: txn.loan,
    contribution: txn.contribution,
    reversalOf: txn.reversalOf,
    status: txn.status,
    description: txn.description,
    metadata: txn.metadata,
    createdAt: txn.createdAt
  };
}
