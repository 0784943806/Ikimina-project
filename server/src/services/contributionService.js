import { ContributionPeriod } from '../models/ContributionPeriod.js';
import { Contribution } from '../models/Contribution.js';
import { Membership } from '../models/Membership.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Wallet } from '../models/Wallet.js';
import { ApiError } from '../utils/ApiError.js';
import { contributionPeriodFor } from '../utils/dates.js';
import {
  ledgerAmountExpression,
  netLedgerTotals,
  runIdempotent,
  transfer,
  serializeTransaction
} from './ledgerService.js';

export async function ensureContributionPeriod(group, date = new Date()) {
  const period = contributionPeriodFor(group, date);
  const doc = await ContributionPeriod.findOneAndUpdate(
    { group: group._id, periodKey: period.periodKey },
    {
      $setOnInsert: {
        group: group._id,
        periodKey: period.periodKey,
        startDate: period.startDate,
        endDate: period.endDate,
        dueDate: period.dueDate,
        amount: group.contributionAmount
      }
    },
    { new: true, upsert: true }
  );
  return doc;
}

export async function getCurrentContributionStatus(user, group) {
  const period = await ensureContributionPeriod(group);
  const contribution = await Contribution.findOne({ group: group._id, member: user._id, periodKey: period.periodKey });
  const net = contribution
    ? await netLedgerTotals(
        { group: group._id, user: user._id, 'metadata.periodKey': period.periodKey },
        ['contribution']
      )
    : { total: 0 };
  return {
    period: {
      id: period._id,
      periodKey: period.periodKey,
      amount: period.amount,
      startDate: period.startDate,
      endDate: period.endDate,
      dueDate: period.dueDate
    },
    paid: Boolean(contribution) && net.total > 0,
    contribution: contribution
      ? { id: contribution._id, amount: net.total, paidAt: contribution.paidAt, transaction: contribution.transaction }
      : null,
    frequency: group.contributionFrequency,
    groupContributionAmount: group.contributionAmount
  };
}

export async function payContribution(user, group, idempotencyKey) {
  if (group.status !== 'active') {
    throw new ApiError(409, 'This group is frozen. New contributions are not allowed.', 'GROUP_FROZEN');
  }
  const period = await ensureContributionPeriod(group);
  const existing = await Contribution.findOne({ group: group._id, member: user._id, periodKey: period.periodKey });
  if (existing) {
    throw new ApiError(409, 'You have already contributed for this period.', 'DUPLICATE_CONTRIBUTION', {
      periodKey: period.periodKey
    });
  }
  const wallet = await Wallet.findOne({ user: user._id });
  if (!wallet) throw ApiError.notFound('Wallet not found.');
  if (wallet.balance < group.contributionAmount) {
    throw new ApiError(409, 'Your wallet balance is too low for this contribution. Please top up first.', 'INSUFFICIENT_WALLET_BALANCE');
  }

  return runIdempotent({
    userId: user._id,
    key: idempotencyKey,
    operation: 'contribution',
    work: async (session) => {
      const duplicate = await Contribution.findOne({
        group: group._id,
        member: user._id,
        periodKey: period.periodKey
      }).session(session);
      if (duplicate) {
        throw new ApiError(409, 'You have already contributed for this period.', 'DUPLICATE_CONTRIBUTION');
      }
      const transaction = await transfer({
        type: 'contribution',
        amount: group.contributionAmount,
        source: { type: 'wallet', id: wallet._id },
        destination: { type: 'pool', id: group._id },
        group: group._id,
        user: user._id,
        initiatedBy: user._id,
        description: `Contribution for ${period.periodKey}`,
        metadata: { periodKey: period.periodKey },
        session
      });
      const [contribution] = await Contribution.create(
        [
          {
            group: group._id,
            member: user._id,
            period: period._id,
            periodKey: period.periodKey,
            amount: group.contributionAmount,
            transaction: transaction._id,
            paidAt: transaction.createdAt || new Date()
          }
        ],
        { session }
      );
      const freshWallet = await Wallet.findById(wallet._id).session(session);
      return {
        contribution: {
          id: contribution._id,
          periodKey: contribution.periodKey,
          amount: contribution.amount,
          paidAt: contribution.paidAt
        },
        transaction: serializeTransaction(transaction),
        walletBalance: freshWallet.balance
      };
    }
  });
}

export async function contributionsForMember(userId, groupId) {
  return Contribution.find({ member: userId, group: groupId }).sort({ paidAt: -1 });
}

export async function contributionCompliance(group) {
  const period = await ensureContributionPeriod(group);
  const memberships = await Membership.find({ group: group._id, status: 'active' })
    .populate('user', 'name email')
    .sort({ joinedAt: 1 });
  const paymentRows = await LedgerTransaction.aggregate([
    {
      $match: {
        group: group._id,
        type: { $in: ['contribution', 'reversal'] },
        'metadata.periodKey': period.periodKey
      }
    },
    {
      $group: {
        _id: '$user',
        total: { $sum: ledgerAmountExpression(['contribution']) },
        paidAt: { $max: { $cond: [{ $eq: ['$type', 'contribution'] }, '$createdAt', null] } }
      }
    }
  ]);
  const paidMap = new Map(paymentRows.filter((p) => p.total > 0).map((p) => [String(p._id), p]));
  const members = memberships.map((m) => {
    const payment = paidMap.get(String(m.user?._id));
    return {
      membershipId: m._id,
      user: m.user,
      role: m.role,
      paid: Boolean(payment),
      paidAt: payment?.paidAt || null,
      amount: payment?.total || 0
    };
  });
  const paidCount = members.filter((m) => m.paid).length;
  const history = await Contribution.find({ group: group._id }).sort({ paidAt: -1 }).limit(100);
  const totalCollectedThisPeriod = paymentRows.reduce((sum, p) => sum + Math.max(0, p.total), 0);
  const lifetime = await netLedgerTotals({ group: group._id }, ['contribution']);
  return {
    period: {
      id: period._id,
      periodKey: period.periodKey,
      amount: period.amount,
      startDate: period.startDate,
      endDate: period.endDate,
      dueDate: period.dueDate
    },
    members,
    paidCount,
    behindCount: members.length - paidCount,
    totalMembers: members.length,
    totalCollectedThisPeriod,
    lifetimeContributions: lifetime.total,
    lifetimeContributionCount: lifetime.count,
    history
  };
}

export async function groupContributionHistory(groupId, { skip, limit }) {
  const query = { group: groupId };
  const [items, total] = await Promise.all([
    Contribution.find(query).populate('member', 'name email').sort({ paidAt: -1 }).skip(skip).limit(limit),
    Contribution.countDocuments(query)
  ]);
  return { items, total };
}
