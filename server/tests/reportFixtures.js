import bcrypt from 'bcryptjs';
import request from 'supertest';
import { User } from '../src/models/User.js';
import { Wallet } from '../src/models/Wallet.js';
import { Group } from '../src/models/Group.js';
import { Membership } from '../src/models/Membership.js';
import { ContributionPeriod } from '../src/models/ContributionPeriod.js';
import { Contribution } from '../src/models/Contribution.js';
import { Loan } from '../src/models/Loan.js';
import { LoanApproval } from '../src/models/LoanApproval.js';
import { transfer, withTransaction } from '../src/services/ledgerService.js';
import { calculateFlatInterest } from '../src/utils/money.js';
import { kigaliParts, monthBounds, addDays } from '../src/utils/dates.js';

export const EXPECTED_MONTHS = {
  m5: { totalContributions: 40000, membersWhoPaid: 4, membersBehind: 0, newLoansCount: 0, newLoansTotal: 0, repaymentsCount: 0, repaymentsTotal: 0, overdueLoansCount: 0, totalOutstandingLoanBalance: 0 },
  m4: { totalContributions: 40000, membersWhoPaid: 4, membersBehind: 0, newLoansCount: 1, newLoansTotal: 30000, repaymentsCount: 1, repaymentsTotal: 33000, overdueLoansCount: 0, totalOutstandingLoanBalance: 0 },
  m3: { totalContributions: 40000, membersWhoPaid: 4, membersBehind: 0, newLoansCount: 1, newLoansTotal: 50000, repaymentsCount: 0, repaymentsTotal: 0, overdueLoansCount: 1, totalOutstandingLoanBalance: 55000 },
  m2: { totalContributions: 0, membersWhoPaid: 0, membersBehind: 4, newLoansCount: 0, newLoansTotal: 0, repaymentsCount: 0, repaymentsTotal: 0, overdueLoansCount: 1, totalOutstandingLoanBalance: 55000 },
  m1: { totalContributions: 20000, membersWhoPaid: 2, membersBehind: 2, newLoansCount: 1, newLoansTotal: 40000, repaymentsCount: 2, repaymentsTotal: 15000, overdueLoansCount: 1, totalOutstandingLoanBalance: 84000 }
};

function monthMoment(offset, day, hourUtc = 9) {
  const { year, month } = kigaliParts();
  return new Date(Date.UTC(year, month - 1 - offset, day, hourUtc - 2, 0, 0));
}

function keyFor(offset) {
  const { year, month } = kigaliParts(monthMoment(offset, 10));
  return `${year}-${String(month).padStart(2, '0')}`;
}

async function seedContribution({ group, user, period, at }) {
  const wallet = await Wallet.findOne({ user: user._id });
  await withTransaction(async (session) => {
    const transaction = await transfer({
      type: 'contribution',
      amount: group.contributionAmount,
      source: { type: 'wallet', id: wallet._id },
      destination: { type: 'pool', id: group._id },
      group: group._id,
      user: user._id,
      initiatedBy: user._id,
      description: `Contribution for ${period.periodKey}`,
      metadata: { periodKey: period.periodKey, seeded: true },
      createdAt: at,
      session
    });
    await Contribution.create(
      [{ group: group._id, member: user._id, period: period._id, periodKey: period.periodKey, amount: group.contributionAmount, transaction: transaction._id, paidAt: at }],
      { session }
    );
  });
}

async function seedLoan({ group, borrower, principal, payoutAt, dueAt, durationDays, repayments, approvers, status }) {
  const { total } = calculateFlatInterest(principal, group.interestRatePct);
  const loan = await Loan.create({
    group: group._id,
    member: borrower._id,
    principal,
    reason: 'Seeded loan for reporting tests',
    status: 'pending_approval',
    interestRatePct: group.interestRatePct,
    totalOwed: total,
    requestedAt: new Date(payoutAt.getTime() - 86400000)
  });
  for (const admin of approvers) {
    await LoanApproval.create({ loan: loan._id, admin: admin._id, decision: 'approved', decidedAt: new Date(payoutAt.getTime() - 3600000) });
  }
  const wallet = await Wallet.findOne({ user: borrower._id });
  await withTransaction(async (session) => {
    const payout = await transfer({
      type: 'loan_payout',
      amount: principal,
      source: { type: 'pool', id: group._id },
      destination: { type: 'wallet', id: wallet._id },
      group: group._id,
      user: borrower._id,
      initiatedBy: approvers[0]._id,
      loan: loan._id,
      description: `Loan payout for loan ${loan._id}`,
      createdAt: payoutAt,
      session
    });
    loan.status = 'active';
    loan.payoutTransaction = payout._id;
    loan.approvedAt = payoutAt;
    loan.paidOutAt = payoutAt;
    loan.dueDate = dueAt || addDays(payoutAt, durationDays);
    await loan.save({ session });
  });
  for (const repayment of repayments) {
    await withTransaction(async (session) => {
      await transfer({
        type: 'loan_repayment',
        amount: repayment.amount,
        source: { type: 'wallet', id: wallet._id },
        destination: { type: 'pool', id: group._id },
        group: group._id,
        user: borrower._id,
        initiatedBy: borrower._id,
        loan: loan._id,
        description: `Loan repayment for loan ${loan._id}`,
        createdAt: repayment.at,
        session
      });
    });
  }
  const repaid = repayments.reduce((sum, r) => sum + r.amount, 0);
  loan.status = status || (repaid >= total ? 'repaid' : repaid > 0 ? 'partially_repaid' : 'active');
  await loan.save();
  return loan;
}

export async function seedReportingScenario(app, { includeMemberNamesInReports = false } = {}) {
  const suffix = `${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
  const passwordHash = await bcrypt.hash('Password123!', 10);
  const users = {};
  for (const name of ['Alice', 'Bob', 'Claudia', 'David']) {
    const user = await User.create({
      name: `${name} Test`,
      email: `${name.toLowerCase()}.${suffix}@test.com`,
      passwordHash
    });
    await Wallet.create({ user: user._id });
    users[name.toLowerCase()] = user;
  }
  const group = await Group.create({
    name: `Reporting Group ${suffix}`,
    description: 'Five month reporting fixture',
    invitationCode: `RG${suffix.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase()}`,
    contributionAmount: 10000,
    contributionFrequency: 'monthly',
    interestRatePct: 10,
    maxLoanMultiplier: 3,
    loanTermDays: 30,
    includeMemberNamesInReports,
    createdBy: users.alice._id
  });
  await Membership.create({ user: users.alice._id, group: group._id, role: 'admin' });
  await Membership.create({ user: users.bob._id, group: group._id, role: 'admin' });
  await Membership.create({ user: users.claudia._id, group: group._id, role: 'member' });
  await Membership.create({ user: users.david._id, group: group._id, role: 'member' });

  const topupAt = monthMoment(5, 1, 8);
  for (const user of Object.values(users)) {
    const wallet = await Wallet.findOne({ user: user._id });
    await withTransaction(async (session) => {
      await transfer({
        type: 'wallet_topup',
        amount: 200000,
        source: { type: 'external' },
        destination: { type: 'wallet', id: wallet._id },
        user: user._id,
        initiatedBy: user._id,
        description: 'Seeded top-up',
        createdAt: topupAt,
        session
      });
    });
  }

  const periods = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const { year, month } = kigaliParts(monthMoment(offset, 10));
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const { start, end } = monthBounds(year, month);
    const period = await ContributionPeriod.create({
      group: group._id,
      periodKey: key,
      startDate: start,
      endDate: end,
      dueDate: new Date(end.getTime() - 1),
      amount: group.contributionAmount
    });
    periods.push(period);
  }
  const periodByKey = new Map(periods.map((p) => [p.periodKey, p]));

  const contributionPlan = [
    { offset: 5, users: [users.alice, users.bob, users.claudia, users.david], day: 10 },
    { offset: 4, users: [users.alice, users.bob, users.claudia, users.david], day: 10 },
    { offset: 3, users: [users.alice, users.bob, users.claudia, users.david], day: 10 },
    { offset: 1, users: [users.alice, users.bob], day: 12 }
  ];
  for (const plan of contributionPlan) {
    for (const user of plan.users) {
      await seedContribution({ group, user, period: periodByKey.get(keyFor(plan.offset)), at: monthMoment(plan.offset, plan.day, 10) });
    }
  }

  const loan1 = await seedLoan({
    group,
    borrower: users.claudia,
    principal: 30000,
    payoutAt: monthMoment(4, 15, 9),
    durationDays: 30,
    repayments: [{ amount: 33000, at: monthMoment(4, 25, 11) }],
    approvers: [users.alice, users.bob],
    status: 'repaid'
  });
  const loan2 = await seedLoan({
    group,
    borrower: users.david,
    principal: 50000,
    payoutAt: monthMoment(3, 5, 9),
    dueAt: monthMoment(3, 25, 12),
    repayments: [{ amount: 5000, at: monthMoment(1, 12, 10) }],
    approvers: [users.alice, users.bob],
    status: 'overdue'
  });
  const loan3 = await seedLoan({
    group,
    borrower: users.claudia,
    principal: 40000,
    payoutAt: monthMoment(1, 8, 9),
    durationDays: 180,
    repayments: [{ amount: 10000, at: monthMoment(1, 20, 10) }],
    approvers: [users.alice, users.bob],
    status: 'partially_repaid'
  });

  const login = await request(app).post('/api/v1/auth/login').send({ email: users.alice.email, password: 'Password123!' });
  const memberLogin = await request(app).post('/api/v1/auth/login').send({ email: users.claudia.email, password: 'Password123!' });
  const admin2Login = await request(app).post('/api/v1/auth/login').send({ email: users.bob.email, password: 'Password123!' });

  return {
    group,
    users,
    loans: { loan1, loan2, loan3 },
    months: { m5: keyFor(5), m4: keyFor(4), m3: keyFor(3), m2: keyFor(2), m1: keyFor(1) },
    tokens: { alice: login.body.data.token, bob: admin2Login.body.data.token, claudia: memberLogin.body.data.token }
  };
}
