import { Wallet } from '../models/Wallet.js';
import { Contribution } from '../models/Contribution.js';
import { ContributionPeriod } from '../models/ContributionPeriod.js';
import { Membership } from '../models/Membership.js';
import { Loan } from '../models/Loan.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Group } from '../models/Group.js';
import { kigaliParts } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';
import { getCurrentContributionStatus, ensureContributionPeriod } from './contributionService.js';
import { getLoanRepaid } from './loanService.js';
import { ledgerAmountExpression, netLedgerTotals } from './ledgerService.js';

function lastMonthKeys(count) {
  const { year, month } = kigaliParts();
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - i, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

async function trendFor(scopeMatch, types, count = 6) {
  const keys = lastMonthKeys(count);
  const rows = await LedgerTransaction.aggregate([
    {
      $match: {
        ...scopeMatch,
        $or: [{ type: { $in: types } }, { type: 'reversal', 'metadata.originalType': { $in: types } }]
      }
    },
    {
      $group: {
        _id: {
          month: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'Africa/Kigali' } },
          type: { $cond: [{ $eq: ['$type', 'reversal'] }, '$metadata.originalType', '$type'] }
        },
        total: { $sum: ledgerAmountExpression(types) }
      }
    }
  ]);
  return keys.map((key) => {
    const entry = { month: key };
    for (const type of types) {
      const row = rows.find((r) => r._id.month === key && r._id.type === type);
      entry[type] = row?.total || 0;
    }
    return entry;
  });
}

export async function memberDashboard(user, groupId = null) {
  const membership = groupId
    ? await Membership.findOne({ user: user._id, group: groupId, status: 'active' }).populate('group')
    : await Membership.findOne({ user: user._id, status: 'active' }).populate('group').sort({ joinedAt: 1, createdAt: 1 });
  if (groupId && !membership) {
    throw ApiError.forbidden('You are not an active member of this group.', 'NOT_GROUP_MEMBER');
  }
  const scope = groupId ? { user: user._id, group: membership.group?._id || membership.group } : { user: user._id };
  const [wallet, totalContributedAgg, loans, recent] = await Promise.all([
    Wallet.findOne({ user: user._id }),
    netLedgerTotals(scope, ['contribution']),
    Loan.find({
      member: user._id,
      ...(groupId ? { group: groupId } : {}),
      status: { $in: ['active', 'partially_repaid', 'overdue', 'repaid'] }
    }),
    LedgerTransaction.find(scope).sort({ createdAt: -1 }).limit(8)
  ]);
  let outstanding = 0;
  let openLoanCount = 0;
  for (const loan of loans) {
    const remaining = Math.max(0, loan.totalOwed - (await getLoanRepaid(loan._id)));
    if (remaining > 0) {
      outstanding += remaining;
      openLoanCount += 1;
    }
  }
  let contributionStatus = null;
  if (membership?.group) contributionStatus = await getCurrentContributionStatus(user, membership.group);
  const trend = await trendFor(scope, ['contribution', 'loan_repayment']);
  return {
    walletBalance: wallet?.balance || 0,
    totalContributed: totalContributedAgg.total,
    contributionCount: totalContributedAgg.count,
    activeLoanBalance: outstanding,
    activeLoanCount: openLoanCount,
    group: membership?.group
      ? { id: membership.group._id, name: membership.group.name, status: membership.group.status, role: membership.role, poolBalance: membership.group.poolBalance }
      : null,
    contributionStatus,
    recentTransactions: recent.map((t) => ({
      id: t._id,
      reference: t.reference,
      type: t.type,
      amount: t.amount,
      description: t.description,
      createdAt: t.createdAt,
      sourceType: t.sourceType,
      destinationType: t.destinationType
    })),
    contributionTrend: trend.map((row) => ({ month: row.month, contributions: row.contribution, repayments: row.loan_repayment }))
  };
}

export async function groupDashboard(group, membership) {
  const [memberships, period, payments, loans, recent, contributionTrend, repaymentTrend] = await Promise.all([
    Membership.find({ group: group._id, status: 'active' }).populate('user', 'name'),
    ensureContributionPeriod(group),
    Contribution.find({ group: group._id }).sort({ paidAt: -1 }).limit(10).populate('member', 'name'),
    Loan.find({ group: group._id, status: { $in: ['pending_approval', 'approved', 'active', 'partially_repaid', 'overdue', 'repaid'] } }),
    LedgerTransaction.find({ group: group._id }).sort({ createdAt: -1 }).limit(10),
    trendFor({ group: group._id }, ['contribution']),
    trendFor({ group: group._id }, ['loan_repayment'])
  ]);
  const currentPayments = await LedgerTransaction.aggregate([
    {
      $match: {
        group: group._id,
        type: { $in: ['contribution', 'reversal'] },
        'metadata.periodKey': period.periodKey
      }
    },
    { $group: { _id: '$user', total: { $sum: ledgerAmountExpression(['contribution']) } } },
    { $match: { total: { $gt: 0 } } }
  ]);
  const paidIds = new Set(currentPayments.map((p) => String(p._id)));
  const behind = memberships.filter((m) => !paidIds.has(String(m.user?._id)));
  let outstanding = 0;
  let pendingLoans = 0;
  let activeLoans = 0;
  for (const loan of loans) {
    if (loan.status === 'pending_approval') {
      pendingLoans += 1;
      continue;
    }
    if (!loan.paidOutAt) continue;
    const remaining = Math.max(0, loan.totalOwed - (await getLoanRepaid(loan._id)));
    if (remaining > 0) {
      activeLoans += 1;
      outstanding += remaining;
    }
  }
  const isAdmin = membership.role === 'admin';
  return {
    group: {
      id: group._id,
      name: group.name,
      description: group.description,
      status: group.status,
      poolBalance: group.poolBalance,
      contributionAmount: group.contributionAmount,
      contributionFrequency: group.contributionFrequency,
      interestRatePct: group.interestRatePct,
      maxLoanMultiplier: group.maxLoanMultiplier,
      loanTermDays: group.loanTermDays,
      invitationCode: isAdmin ? group.invitationCode : undefined
    },
    role: membership.role,
    contribution: {
      periodKey: period.periodKey,
      amount: period.amount,
      dueDate: period.dueDate,
      paidCount: currentPayments.length,
      behindCount: behind.length,
      totalMembers: memberships.length,
      members: isAdmin
        ? memberships.map((m) => ({
            user: m.user,
            role: m.role,
            paid: paidIds.has(String(m.user?._id))
          }))
        : undefined
    },
    loans: { pending: pendingLoans, active: activeLoans, outstanding },
    recentTransactions: recent,
    recentContributions: payments,
    contributionTrend: contributionTrend.map((row) => row.contribution),
    repaymentTrend: repaymentTrend.map((row) => row.loan_repayment),
    trendMonths: lastMonthKeys(6)
  };
}

export async function platformGroupLedger(groupId) {
  return LedgerTransaction.find({ group: groupId }).sort({ createdAt: -1 }).limit(200);
}

export async function groupPoolHistory(groupId) {
  const [group, transactions, periods] = await Promise.all([
    Group.findById(groupId),
    LedgerTransaction.find({ group: groupId }).sort({ createdAt: -1 }).limit(100),
    ContributionPeriod.find({ group: groupId }).sort({ startDate: -1 }).limit(12)
  ]);
  return { poolBalance: group?.poolBalance || 0, transactions, periods };
}
