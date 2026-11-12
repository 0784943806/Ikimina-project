import { Wallet } from '../models/Wallet.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { ApiError } from '../utils/ApiError.js';
import { runIdempotent, transfer, serializeTransaction } from './ledgerService.js';
import { isValidAmount } from '../utils/money.js';

async function getWallet(userId) {
  const wallet = await Wallet.findOne({ user: userId });
  if (!wallet) throw ApiError.notFound('Wallet not found for this account.');
  return wallet;
}

export async function getWalletSummary(userId) {
  const wallet = await getWallet(userId);
  const aggregate = await LedgerTransaction.aggregate([
    { $match: { user: wallet.user } },
    {
      $group: {
        _id: null,
        credited: { $sum: { $cond: [{ $eq: ['$destinationType', 'wallet'] }, '$amount', 0] } },
        debited: { $sum: { $cond: [{ $eq: ['$sourceType', 'wallet'] }, '$amount', 0] } },
        count: { $sum: 1 }
      }
    }
  ]);
  const row = aggregate[0] || { credited: 0, debited: 0, count: 0 };
  return {
    id: wallet._id,
    currency: wallet.currency,
    balance: wallet.balance,
    ledgerDerivedBalance: row.credited - row.debited,
    totalCredited: row.credited,
    totalDebited: row.debited,
    transactionCount: row.count
  };
}

export async function topUp(user, amount, idempotencyKey) {
  if (!isValidAmount(amount)) throw ApiError.badRequest('Top-up amount must be a positive whole RWF value.', 'INVALID_AMOUNT');
  const wallet = await getWallet(user._id);
  return runIdempotent({
    userId: user._id,
    key: idempotencyKey,
    operation: 'wallet_topup',
    work: async (session) => {
      const transaction = await transfer({
        type: 'wallet_topup',
        amount,
        source: { type: 'external' },
        destination: { type: 'wallet', id: wallet._id },
        user: user._id,
        initiatedBy: user._id,
        description: 'Simulated wallet top-up',
        metadata: { simulated: true },
        session
      });
      const fresh = await Wallet.findById(wallet._id).session(session);
      return { transaction: serializeTransaction(transaction), balance: fresh.balance };
    }
  });
}

export async function withdraw(user, amount, idempotencyKey) {
  if (!isValidAmount(amount)) throw ApiError.badRequest('Withdrawal amount must be a positive whole RWF value.', 'INVALID_AMOUNT');
  const wallet = await getWallet(user._id);
  return runIdempotent({
    userId: user._id,
    key: idempotencyKey,
    operation: 'wallet_withdrawal',
    work: async (session) => {
      const transaction = await transfer({
        type: 'wallet_withdrawal',
        amount,
        source: { type: 'wallet', id: wallet._id },
        destination: { type: 'external' },
        user: user._id,
        initiatedBy: user._id,
        description: 'Simulated wallet withdrawal',
        metadata: { simulated: true },
        session
      });
      const fresh = await Wallet.findById(wallet._id).session(session);
      return { transaction: serializeTransaction(transaction), balance: fresh.balance };
    }
  });
}

export async function walletTransactions(userId) {
  return LedgerTransaction.find({ user: userId }).sort({ createdAt: -1 });
}
