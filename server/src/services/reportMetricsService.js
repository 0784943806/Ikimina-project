import { Membership } from '../models/Membership.js';
import { Loan } from '../models/Loan.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { monthBounds, monthLabel, parseReportingMonth, periodsCoveringMonth } from '../utils/dates.js';
import { ledgerAmountExpression, ledgerCountExpression } from './ledgerService.js';

async function repaidAsOf(loanId, asOf) {
  const result = await LedgerTransaction.aggregate([
    { $match: { loan: loanId, createdAt: { $lt: asOf }, type: { $in: ['loan_repayment', 'reversal'] } } },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'loan_repayment'] },
              '$amount',
              { $cond: [{ $eq: ['$metadata.originalType', 'loan_repayment'] }, { $multiply: ['$amount', -1] }, 0] }
            ]
          }
        }
      }
    }
  ]);
  return Math.max(0, result[0]?.total || 0);
}

export async function calculateMonthlyMetrics({ groupId, reportingMonth, language = 'en' }) {
  const parsed = parseReportingMonth(reportingMonth);
  if (!parsed) throw ApiError.badRequest('Reporting month must use the YYYY-MM format.', 'INVALID_REPORTING_MONTH');
  const group = await Group.findById(groupId);
  if (!group) throw ApiError.notFound('Group not found.');
  const { start, end, year, month } = parsed;
  const expectedPeriods = periodsCoveringMonth(group, year, month);
  const expectedKeys = expectedPeriods.map((p) => p.periodKey);

  const [contributionsAgg, contributionMembers, memberships, payoutsAgg, repaymentsAgg, loans, payoutReversals] = await Promise.all([
    LedgerTransaction.aggregate([
      { $match: { group: group._id, type: { $in: ['contribution', 'reversal'] }, createdAt: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: null,
          total: { $sum: ledgerAmountExpression(['contribution']) },
          count: { $sum: ledgerCountExpression(['contribution']) }
        }
      }
    ]),
    LedgerTransaction.aggregate([
      {
        $match: {
          group: group._id,
          type: { $in: ['contribution', 'reversal'] },
          user: { $ne: null },
          createdAt: { $gte: start, $lt: end }
        }
      },
      { $group: { _id: '$user', total: { $sum: ledgerAmountExpression(['contribution']) } } },
      { $match: { total: { $gt: 0 } } }
    ]),
    Membership.find({ group: group._id, status: 'active' }).populate('user', 'name'),
    LedgerTransaction.aggregate([
      { $match: { group: group._id, type: { $in: ['loan_payout', 'reversal'] }, createdAt: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: null,
          total: { $sum: ledgerAmountExpression(['loan_payout']) },
          count: { $sum: ledgerCountExpression(['loan_payout']) }
        }
      }
    ]),
    LedgerTransaction.aggregate([
      { $match: { group: group._id, type: { $in: ['loan_repayment', 'reversal'] }, createdAt: { $gte: start, $lt: end } } },
      {
        $group: {
          _id: null,
          total: { $sum: ledgerAmountExpression(['loan_repayment']) },
          count: { $sum: ledgerCountExpression(['loan_repayment']) }
        }
      }
    ]),
    Loan.find({ group: group._id, paidOutAt: { $lt: end } }),
    LedgerTransaction.find({
      group: group._id,
      type: 'reversal',
      'metadata.originalType': 'loan_payout',
      loan: { $ne: null },
      createdAt: { $lt: end }
    }).select('loan').lean()
  ]);

  const memberIds = memberships.map((m) => m.user?._id).filter(Boolean);
  const paidPeriodRecords = await LedgerTransaction.aggregate([
    {
      $match: {
        group: group._id,
        type: { $in: ['contribution', 'reversal'] },
        'metadata.periodKey': { $in: expectedKeys },
        user: { $in: memberIds }
      }
    },
    {
      $group: {
        _id: { member: '$user', periodKey: '$metadata.periodKey' },
        total: { $sum: ledgerAmountExpression(['contribution']) }
      }
    },
    { $match: { total: { $gt: 0 } } }
  ]);

  const paidSet = new Set(paidPeriodRecords.map((c) => `${c._id.member}:${c._id.periodKey}`));
  const behindMembers = memberships.filter((m) => {
    if (!m.user?._id) return false;
    if (expectedKeys.length === 0) return false;
    return expectedKeys.some((key) => !paidSet.has(`${m.user._id}:${key}`));
  });

  const reversedPayoutLoans = new Set(payoutReversals.map((entry) => String(entry.loan)));
  let overdueLoansCount = 0;
  let totalOutstanding = 0;
  for (const loan of loans) {
    if (reversedPayoutLoans.has(String(loan._id))) continue;
    const repaid = await repaidAsOf(loan._id, end);
    const outstanding = Math.max(0, loan.totalOwed - repaid);
    totalOutstanding += outstanding;
    if (outstanding > 0 && loan.dueDate && new Date(loan.dueDate) < end) overdueLoansCount += 1;
  }

  const contributionTotal = Math.max(0, contributionsAgg[0]?.total || 0);
  const contributionCount = Math.max(0, contributionsAgg[0]?.count || 0);
  const repaymentTotal = Math.max(0, repaymentsAgg[0]?.total || 0);
  const repaymentCount = Math.max(0, repaymentsAgg[0]?.count || 0);
  const newLoansCount = Math.max(0, payoutsAgg[0]?.count || 0);
  const newLoansTotal = Math.max(0, payoutsAgg[0]?.total || 0);

  return {
    groupId: String(group._id),
    groupName: group.name,
    reportingMonth,
    monthLabel: monthLabel(year, month, language),
    periodStart: start.toISOString(),
    periodEndExclusive: end.toISOString(),
    timezone: 'Africa/Kigali',
    currency: 'RWF',
    totalContributions: contributionTotal,
    contributionCount,
    currentPoolBalance: group.poolBalance,
    membersWhoPaid: contributionMembers.length,
    totalMembers: memberships.length,
    membersBehind: behindMembers.length,
    newLoansCount,
    newLoansTotal,
    repaymentsCount: repaymentCount,
    repaymentsTotal: repaymentTotal,
    overdueLoansCount,
    totalOutstandingLoanBalance: totalOutstanding,
    includeMemberNames: group.includeMemberNamesInReports,
    membersBehindNames: group.includeMemberNamesInReports ? behindMembers.map((m) => m.user?.name).filter(Boolean) : []
  };
}

export function metricsTable(metrics) {
  return [
    { label: 'Reporting month', value: metrics.reportingMonth, kind: 'text' },
    { label: 'Total contributions for the month (RWF)', value: metrics.totalContributions, kind: 'money' },
    { label: 'Number of contribution payments', value: metrics.contributionCount, kind: 'count' },
    { label: 'Current group pool balance (RWF)', value: metrics.currentPoolBalance, kind: 'money' },
    { label: 'Members who paid during the month', value: metrics.membersWhoPaid, kind: 'count' },
    { label: 'Total active members', value: metrics.totalMembers, kind: 'count' },
    { label: 'Members behind on contributions', value: metrics.membersBehind, kind: 'count' },
    { label: 'New loans paid out', value: metrics.newLoansCount, kind: 'count' },
    { label: 'Total value of new loans (RWF)', value: metrics.newLoansTotal, kind: 'money' },
    { label: 'Repayments received', value: metrics.repaymentsCount, kind: 'count' },
    { label: 'Total value of repayments (RWF)', value: metrics.repaymentsTotal, kind: 'money' },
    { label: 'Overdue loans', value: metrics.overdueLoansCount, kind: 'count' },
    { label: 'Total outstanding loan balance (RWF)', value: metrics.totalOutstandingLoanBalance, kind: 'money' }
  ];
}

export function collectAllowedNumbers(metrics) {
  const values = new Set();
  const add = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) values.add(value);
  };
  [
    metrics.totalContributions,
    metrics.contributionCount,
    metrics.currentPoolBalance,
    metrics.membersWhoPaid,
    metrics.totalMembers,
    metrics.membersBehind,
    metrics.newLoansCount,
    metrics.newLoansTotal,
    metrics.repaymentsCount,
    metrics.repaymentsTotal,
    metrics.overdueLoansCount,
    metrics.totalOutstandingLoanBalance
  ].forEach(add);
  return values;
}

export function reportingPeriodInfo(metrics) {
  const parsed = parseReportingMonth(metrics?.reportingMonth);
  if (!parsed) {
    return { serial: null, year: null, month: null, monthKey: '', monthLabel: '' };
  }
  const monthKey = `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
  return {
    serial: Number(`${parsed.year}${String(parsed.month).padStart(2, '0')}`),
    year: parsed.year,
    month: parsed.month,
    monthKey,
    monthLabel: typeof metrics?.monthLabel === 'string' ? metrics.monthLabel : ''
  };
}
