import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { Group } from '../models/Group.js';
import { Membership } from '../models/Membership.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { ContributionPeriod } from '../models/ContributionPeriod.js';
import { Contribution } from '../models/Contribution.js';
import { Loan } from '../models/Loan.js';
import { LoanApproval } from '../models/LoanApproval.js';
import { MonthlyReport } from '../models/MonthlyReport.js';
import { ProblemReport } from '../models/ProblemReport.js';
import { AuditLog } from '../models/AuditLog.js';
import { transfer, withTransaction } from '../services/ledgerService.js';
import { calculateMonthlyMetrics } from '../services/reportMetricsService.js';
import { kigaliParts, monthBounds, addDays } from '../utils/dates.js';
import { calculateFlatInterest } from '../utils/money.js';

const DEMO_GROUP_NAME = 'Umoja Savings Group';
const DEMO_EMAILS = [
  'demo.alice@example.com',
  'demo.bob@example.com',
  'demo.claudia@example.com',
  'demo.david@example.com',
  'demo.platform@example.com'
];

function monthMoment(offset, day, hourUtc = 9) {
  const { year, month } = kigaliParts();
  const date = new Date(Date.UTC(year, month - 1 - offset, day, hourUtc - 2, 0, 0));
  return date;
}

async function cleanupDemo() {
  const users = await User.find({ email: { $in: DEMO_EMAILS } });
  const userIds = users.map((u) => u._id);
  const groups = await Group.find({ name: DEMO_GROUP_NAME });
  const groupIds = groups.map((g) => g._id);
  const loans = await Loan.find({ $or: [{ member: { $in: userIds } }, { group: { $in: groupIds } }] });
  const loanIds = loans.map((l) => l._id);
  const contributions = await Contribution.find({ $or: [{ member: { $in: userIds } }, { group: { $in: groupIds } }] });
  await LedgerTransaction.deleteMany(
    { $or: [{ user: { $in: userIds } }, { group: { $in: groupIds } }] },
    { allowLedgerMutation: true }
  );
  await LoanApproval.deleteMany({ loan: { $in: loanIds } });
  await Loan.deleteMany({ _id: { $in: loanIds } });
  await Contribution.deleteMany({ _id: { $in: contributions.map((c) => c._id) } });
  await ContributionPeriod.deleteMany({ group: { $in: groupIds } });
  await MonthlyReport.deleteMany({ group: { $in: groupIds } });
  await ProblemReport.deleteMany({ $or: [{ reporter: { $in: userIds } }, { group: { $in: groupIds } }] });
  await AuditLog.deleteMany({ actor: { $in: userIds } });
  await Membership.deleteMany({ $or: [{ user: { $in: userIds } }, { group: { $in: groupIds } }] });
  await Wallet.deleteMany({ user: { $in: userIds } });
  await User.deleteMany({ _id: { $in: userIds } });
  await Group.deleteMany({ _id: { $in: groupIds } });
  if (users.length || groups.length) console.log('Removed previous demo data.');
}

async function topUp(wallet, userId, amount, at) {
  return withTransaction(async (session) => {
    await transfer({
      type: 'wallet_topup',
      amount,
      source: { type: 'external' },
      destination: { type: 'wallet', id: wallet._id },
      user: userId,
      initiatedBy: userId,
      description: 'Simulated demo wallet top-up',
      metadata: { simulated: true, seeded: true },
      createdAt: at,
      session
    });
  });
}

async function payContribution({ group, user, periodMap, at, periodKey }) {
  const wallet = await Wallet.findOne({ user: user._id });
  return withTransaction(async (session) => {
    const period = periodMap.get(periodKey);
    const transaction = await transfer({
      type: 'contribution',
      amount: group.contributionAmount,
      source: { type: 'wallet', id: wallet._id },
      destination: { type: 'pool', id: group._id },
      group: group._id,
      user: user._id,
      initiatedBy: user._id,
      description: `Contribution for ${periodKey}`,
      metadata: { periodKey, seeded: true },
      createdAt: at,
      session
    });
    await Contribution.create(
      [
        {
          group: group._id,
          member: user._id,
          period: period._id,
          periodKey,
          amount: group.contributionAmount,
          transaction: transaction._id,
          paidAt: at
        }
      ],
      { session }
    );
  });
}

async function seedPeriods(group) {
  const map = new Map();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const { year, month } = kigaliParts(monthMoment(offset, 10));
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const { start, end } = monthBounds(year, month);
    const doc = await ContributionPeriod.findOneAndUpdate(
      { group: group._id, periodKey: key },
      { $setOnInsert: { group: group._id, periodKey: key, startDate: start, endDate: end, dueDate: new Date(end.getTime() - 1), amount: group.contributionAmount } },
      { upsert: true, new: true }
    );
    map.set(key, doc);
  }
  return map;
}

async function seedLoan({ group, borrower, principal, reason, payoutAt, dueAt, durationDays, repaymentSchedule, approvers, status }) {
  const { total } = calculateFlatInterest(principal, group.interestRatePct);
  const loan = await Loan.create({
    group: group._id,
    member: borrower._id,
    principal,
    reason,
    status: 'pending_approval',
    interestRatePct: group.interestRatePct,
    totalOwed: total,
    requestedAt: new Date(payoutAt.getTime() - 86400000)
  });
  for (const approver of approvers) {
    await LoanApproval.create({ loan: loan._id, admin: approver._id, decision: 'approved', decidedAt: new Date(payoutAt.getTime() - 3600000) });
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
      metadata: { seeded: true },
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
  for (const repayment of repaymentSchedule) {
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
        metadata: { seeded: true },
        createdAt: repayment.at,
        session
      });
    });
  }
  const repaid = repaymentSchedule.reduce((sum, r) => sum + r.amount, 0);
  loan.status = status || (repaid >= total ? 'repaid' : repaid > 0 ? 'partially_repaid' : 'active');
  await loan.save();
  return loan;
}

function requireDemoMongoUri() {
  const demoUri = (process.env.DEMO_MONGODB_URI || '').trim();
  if (!demoUri) {
    throw new Error('DEMO_MONGODB_URI is required. Set it to an isolated database whose name is exactly "ibimina_demo".');
  }
  let databaseName = '';
  try {
    databaseName = decodeURIComponent(new URL(demoUri).pathname.replace(/^\//, '').split('/')[0]);
  } catch {
    throw new Error('DEMO_MONGODB_URI is not a valid MongoDB connection string.');
  }
  if (databaseName !== 'ibimina_demo') {
    throw new Error(`Refusing to seed database "${databaseName || '(none)'}". DEMO_MONGODB_URI must target a database named exactly "ibimina_demo".`);
  }
  if ((process.env.MONGODB_URI || '').trim() === demoUri) {
    throw new Error('Refusing to seed because DEMO_MONGODB_URI is identical to MONGODB_URI. Use a separate demo database.');
  }
  return demoUri;
}

async function main() {
  const demoUri = requireDemoMongoUri();
  await connectDB(demoUri);
  if (mongoose.connection.db.databaseName !== 'ibimina_demo') {
    throw new Error(`Connected database is "${mongoose.connection.db.databaseName}", not "ibimina_demo". Nothing was changed.`);
  }
  await Promise.all([
    User.init(),
    Wallet.init(),
    Group.init(),
    Membership.init(),
    LedgerTransaction.init(),
    Contribution.init(),
    ContributionPeriod.init(),
    Loan.init(),
    LoanApproval.init()
  ]);
  await cleanupDemo();

  const password = process.env.DEMO_PASSWORD || `Demo-${crypto.randomBytes(4).toString('hex')}`;
  const passwordHash = await bcrypt.hash(password, 10);

  const [alice, bob, claudia, david, platform] = await Promise.all(
    [
      { name: 'Alice Mukamana', email: DEMO_EMAILS[0], platformRole: 'user' },
      { name: 'Bob Nkurunziza', email: DEMO_EMAILS[1], platformRole: 'user' },
      { name: 'Claudia Uwase', email: DEMO_EMAILS[2], platformRole: 'user' },
      { name: 'David Habimana', email: DEMO_EMAILS[3], platformRole: 'user' },
      { name: 'Platform Administrator', email: DEMO_EMAILS[4], platformRole: 'platform_admin' }
    ].map((data) => User.create({ ...data, passwordHash }))
  );
  const wallets = {};
  for (const user of [alice, bob, claudia, david, platform]) {
    wallets[String(user._id)] = await Wallet.create({ user: user._id, balance: 0 });
  }

  const group = await Group.create({
    name: DEMO_GROUP_NAME,
    description: 'A friendly community savings group used for the demo. All money is simulated.',
    invitationCode: 'UMOJA1',
    contributionAmount: 10000,
    contributionFrequency: 'monthly',
    interestRatePct: 10,
    maxLoanMultiplier: 3,
    loanTermDays: 30,
    includeMemberNamesInReports: false,
    createdBy: alice._id
  });
  await Membership.create({ user: alice._id, group: group._id, role: 'admin' });
  await Membership.create({ user: bob._id, group: group._id, role: 'admin' });
  await Membership.create({ user: claudia._id, group: group._id, role: 'member' });
  await Membership.create({ user: david._id, group: group._id, role: 'member' });

  const topupAt = monthMoment(5, 1, 8);
  for (const user of [alice, bob, claudia, david]) {
    await topUp(wallets[String(user._id)], user._id, 200000, topupAt);
  }

  const periods = await seedPeriods(group);
  const keyFor = (offset) => {
    const { year, month } = kigaliParts(monthMoment(offset, 10));
    return `${year}-${String(month).padStart(2, '0')}`;
  };

  const contributionPlan = [
    { offset: 5, users: [alice, bob, claudia, david], day: 10 },
    { offset: 4, users: [alice, bob, claudia, david], day: 10 },
    { offset: 3, users: [alice, bob, claudia, david], day: 10 },
    { offset: 1, users: [alice, bob], day: 12 }
  ];
  for (const plan of contributionPlan) {
    for (const user of plan.users) {
      await payContribution({
        group,
        user,
        periodMap: periods,
        periodKey: keyFor(plan.offset),
        at: monthMoment(plan.offset, plan.day, 10)
      });
    }
  }

  await seedLoan({
    group,
    borrower: claudia,
    principal: 30000,
    reason: 'Buying materials for a small tailoring business',
    payoutAt: monthMoment(4, 15, 9),
    durationDays: 30,
    repaymentSchedule: [{ amount: 33000, at: monthMoment(4, 25, 11) }],
    approvers: [alice, bob],
    status: 'repaid'
  });

  await seedLoan({
    group,
    borrower: david,
    principal: 50000,
    reason: 'School fees for the new term',
    payoutAt: monthMoment(3, 5, 9),
    dueAt: monthMoment(3, 25, 12),
    repaymentSchedule: [{ amount: 5000, at: monthMoment(1, 12, 10) }],
    approvers: [alice, bob],
    status: 'overdue'
  });

  await seedLoan({
    group,
    borrower: claudia,
    principal: 40000,
    reason: 'Restocking inventory',
    payoutAt: monthMoment(1, 8, 9),
    durationDays: 180,
    repaymentSchedule: [{ amount: 10000, at: monthMoment(1, 20, 10) }],
    approvers: [alice, bob],
    status: 'partially_repaid'
  });

  const lastMonthKey = keyFor(1);
  const lastLabel = new Date(Date.UTC(Number(lastMonthKey.slice(0, 4)), Number(lastMonthKey.slice(5, 7)) - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const metricsEn = await calculateMonthlyMetrics({ groupId: group._id, reportingMonth: lastMonthKey, language: 'en' });
  const metricsRw = await calculateMonthlyMetrics({ groupId: group._id, reportingMonth: lastMonthKey, language: 'rw' });
  await MonthlyReport.create({
    group: group._id,
    reportingMonth: lastMonthKey,
    language: 'en',
    title: `Group report for ${lastLabel}`,
    report: `Dear members, in ${lastLabel} our group collected ${metricsEn.totalContributions} RWF in contributions from ${metricsEn.membersWhoPaid} members. ${metricsEn.membersBehind} members were still behind. The group pool currently holds ${metricsEn.currentPoolBalance} RWF. We paid out ${metricsEn.newLoansTotal} RWF in new loans and received ${metricsEn.repaymentsTotal} RWF in repayments. ${metricsEn.overdueLoansCount} loan is overdue, and ${metricsEn.totalOutstandingLoanBalance} RWF remains outstanding. Thank you for saving together.`,
    metrics: metricsEn,
    author: alice._id,
    aiProvider: 'demo-seed',
    aiModel: 'prewritten'
  });
  await MonthlyReport.create({
    group: group._id,
    reportingMonth: lastMonthKey,
    language: 'rw',
    title: `Raporo y'itsinda y'ukwezi kwa ${lastLabel}`,
    report: `Banyamuryango mwe, mu kwezi kwa ${lastLabel} itsinda ryacu ryakiriye ${metricsRw.totalContributions} RWF z'umusanzu zaturutse ku banyamuryango ${metricsRw.membersWhoPaid}. Abanyamuryango ${metricsRw.membersBehind} ntibari batanze umusanzu wabo. Ikigega k'itsinda kuri ubu gifite ${metricsRw.currentPoolBalance} RWF. Twatanze inguzanyo nshya zingana na ${metricsRw.newLoansTotal} RWF kandi twakiriye ubwishyu bwa ${metricsRw.repaymentsTotal} RWF. Inguzanyo ${metricsRw.overdueLoansCount} yarenze igihe, kandi hasigaye ${metricsRw.totalOutstandingLoanBalance} RWF yo kwishyura. Murakoze gukorera hamwe.`,
    metrics: metricsRw,
    author: alice._id,
    aiProvider: 'demo-seed',
    aiModel: 'prewritten'
  });

  await ProblemReport.create({
    reference: 'PR-DEMO-0001',
    reporter: david._id,
    group: group._id,
    category: 'loans',
    description: 'I would like more clarity on how my loan due date was calculated. This is a sample report for the demo.'
  });

  console.log('\nDemo data created.');
  console.log('----------------------------------------');
  console.log(`Group: ${group.name} (invite code: ${group.invitationCode})`);
  console.log(`Alice (Group Admin):   ${DEMO_EMAILS[0]}`);
  console.log(`Bob (Group Admin):     ${DEMO_EMAILS[1]}`);
  console.log(`Claudia (Member):      ${DEMO_EMAILS[2]}`);
  console.log(`David (Member):        ${DEMO_EMAILS[3]}`);
  console.log(`Platform Admin:        ${DEMO_EMAILS[4]}`);
  console.log(`Demo password for all: ${password}`);
  console.log('----------------------------------------');
  console.log('This password is shown only once. Set DEMO_PASSWORD to choose your own.');
}

main()
  .catch((error) => {
    console.error('Demo seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState === 1) await disconnectDB();
  });
