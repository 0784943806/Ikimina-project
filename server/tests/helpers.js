import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Wallet } from '../src/models/Wallet.js';
import { Group } from '../src/models/Group.js';
import { Membership } from '../src/models/Membership.js';
import { LedgerTransaction } from '../src/models/LedgerTransaction.js';
import { ContributionPeriod } from '../src/models/ContributionPeriod.js';
import { Contribution } from '../src/models/Contribution.js';
import { Loan } from '../src/models/Loan.js';
import { LoanApproval } from '../src/models/LoanApproval.js';
import { ProblemReport } from '../src/models/ProblemReport.js';
import { MonthlyReport } from '../src/models/MonthlyReport.js';
import { Notification } from '../src/models/Notification.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { IdempotencyRecord } from '../src/models/IdempotencyRecord.js';

let replSet;

export async function startTestDb() {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' }
  });
  await mongoose.connect(replSet.getUri(), { dbName: 'ibimina_test' });
  await Promise.all([
    User.syncIndexes(),
    Wallet.syncIndexes(),
    Group.syncIndexes(),
    Membership.syncIndexes(),
    LedgerTransaction.syncIndexes(),
    ContributionPeriod.syncIndexes(),
    Contribution.syncIndexes(),
    Loan.syncIndexes(),
    LoanApproval.syncIndexes(),
    ProblemReport.syncIndexes(),
    MonthlyReport.syncIndexes(),
    Notification.syncIndexes(),
    AuditLog.syncIndexes(),
    IdempotencyRecord.syncIndexes()
  ]);
  return mongoose.connection;
}

export async function stopTestDb() {
  if (replSet && mongoose.connection.readyState === 1) {
    await mongoose.connection.db
      .admin()
      .command({ shutdown: 1, force: true, timeoutSecs: 1 })
      .catch(() => {});
  }
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
  replSet = null;
}

export async function resetTestDb() {
  await mongoose.connection.db.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Wallet.syncIndexes(),
    Group.syncIndexes(),
    Membership.syncIndexes(),
    LedgerTransaction.syncIndexes(),
    ContributionPeriod.syncIndexes(),
    Contribution.syncIndexes(),
    Loan.syncIndexes(),
    LoanApproval.syncIndexes(),
    ProblemReport.syncIndexes(),
    MonthlyReport.syncIndexes(),
    Notification.syncIndexes(),
    AuditLog.syncIndexes(),
    IdempotencyRecord.syncIndexes()
  ]);
}

export function makeApp() {
  return createApp();
}

export async function register(app, { name, email, password = 'Password123!' }) {
  const response = await request(app).post('/api/v1/auth/register').send({ name, email, password });
  if (response.status !== 201) throw new Error(`register failed: ${JSON.stringify(response.body)}`);
  return response.body.data;
}

export function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

export async function createGroup(app, token, overrides = {}) {
  const response = await request(app)
    .post('/api/v1/groups')
    .set(auth(token))
    .send({
      name: overrides.name || `Group ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: overrides.description || 'Test group',
      contributionAmount: overrides.contributionAmount ?? 10000,
      contributionFrequency: overrides.contributionFrequency || 'monthly',
      interestRatePct: overrides.interestRatePct ?? 10,
      maxLoanMultiplier: overrides.maxLoanMultiplier ?? 3,
      loanTermDays: overrides.loanTermDays ?? 30,
      includeMemberNamesInReports: overrides.includeMemberNamesInReports ?? false
    });
  if (response.status !== 201) throw new Error(`create group failed: ${JSON.stringify(response.body)}`);
  return response.body.data.group;
}

export async function joinGroup(app, token, invitationCode) {
  const response = await request(app).post('/api/v1/groups/join').set(auth(token)).send({ invitationCode });
  if (response.status !== 201) throw new Error(`join group failed: ${JSON.stringify(response.body)}`);
  return response.body.data;
}

export function topUp(app, token, amount, key) {
  const req = request(app).post('/api/v1/wallet/topup').set(auth(token)).send({ amount, idempotencyKey: key });
  if (key) req.set('Idempotency-Key', key);
  return req;
}

export async function createPlatformAdmin(app, { name = 'Platform Admin', email = `admin${Date.now()}@test.com`, password = 'Password123!' } = {}) {
  const bcrypt = (await import('bcryptjs')).default;
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    platformRole: 'platform_admin'
  });
  await Wallet.create({ user: user._id });
  const login = await request(app).post('/api/v1/auth/login').send({ email, password });
  return { user, token: login.body.data.token };
}
