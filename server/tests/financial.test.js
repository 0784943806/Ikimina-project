import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import {
  startTestDb,
  stopTestDb,
  resetTestDb,
  makeApp,
  register,
  auth,
  createGroup,
  joinGroup,
  topUp,
  createPlatformAdmin
} from './helpers.js';
import { LedgerTransaction } from '../src/models/LedgerTransaction.js';
import { Wallet } from '../src/models/Wallet.js';
import { Group } from '../src/models/Group.js';
import { Loan } from '../src/models/Loan.js';
import { LoanApproval } from '../src/models/LoanApproval.js';
import { Contribution } from '../src/models/Contribution.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { User } from '../src/models/User.js';
import { Membership } from '../src/models/Membership.js';
import { calculateMonthlyMetrics } from '../src/services/reportMetricsService.js';
import { kigaliParts } from '../src/utils/dates.js';

let app;
let counter = 0;
const email = (name) => `${name}.${Date.now()}.${counter++}@test.com`;

async function setupGroupWithAdmins() {
  const alice = await register(app, { name: 'Alice Admin', email: email('alice') });
  const group = await createGroup(app, alice.token, { name: `Group ${counter++}-${Date.now()}` });
  const bob = await register(app, { name: 'Bob Admin', email: email('bob') });
  await joinGroup(app, bob.token, group.invitationCode);
  await request(app)
    .patch(`/api/v1/groups/${group.id}/members/${bob.user.id}/role`)
    .set(auth(alice.token))
    .send({ role: 'admin' })
    .expect(200);
  const carol = await register(app, { name: 'Carol Member', email: email('carol') });
  await joinGroup(app, carol.token, group.invitationCode);
  const dave = await register(app, { name: 'Dave Member', email: email('dave') });
  await joinGroup(app, dave.token, group.invitationCode);
  for (const user of [alice, bob, carol, dave]) {
    await topUp(app, user.token, 100000).expect(201);
  }
  return { alice, bob, carol, dave, group };
}

function payContribution(user, group) {
  return request(app).post(`/api/v1/groups/${group.id}/contributions/pay`).set(auth(user.token)).send({});
}

describe('financial rules and authorization', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
  });
  afterAll(async () => {
    await stopTestDb();
  });
  beforeEach(async () => {
    await resetTestDb();
  });

  it('records a valid simulated wallet top-up in the ledger', async () => {
    const user = await register(app, { name: 'Top Up', email: email('topup') });
    const res = await topUp(app, user.token, 5000).expect(201);
    expect(res.body.data.balance).toBe(5000);
    expect(res.body.data.transaction.type).toBe('wallet_topup');
    const txn = await LedgerTransaction.findOne({ user: user.user.id, type: 'wallet_topup' });
    expect(txn.amount).toBe(5000);
    expect(txn.sourceType).toBe('external');
    expect(txn.destinationType).toBe('wallet');
  });

  it('supports a valid withdrawal and rejects an overdrawn withdrawal without partial records', async () => {
    const user = await register(app, { name: 'Withdraw', email: email('withdraw') });
    await topUp(app, user.token, 5000).expect(201);
    const ok = await request(app).post('/api/v1/wallet/withdraw').set(auth(user.token)).send({ amount: 2000 }).expect(201);
    expect(ok.body.data.balance).toBe(3000);
    const countBefore = await LedgerTransaction.countDocuments();
    const failed = await request(app).post('/api/v1/wallet/withdraw').set(auth(user.token)).send({ amount: 4000 }).expect(409);
    expect(failed.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');
    expect(await LedgerTransaction.countDocuments()).toBe(countBefore);
    const wallet = await Wallet.findOne({ user: user.user.id });
    expect(wallet.balance).toBe(3000);
  });

  it('makes repeated financial requests idempotent', async () => {
    const user = await register(app, { name: 'Idem', email: email('idem') });
    const key = 'idem-key-12345678';
    const first = await topUp(app, user.token, 7000, key).expect(201);
    const second = await topUp(app, user.token, 7000, key).expect(201);
    expect(second.body.data.transaction.reference).toBe(first.body.data.transaction.reference);
    expect(await LedgerTransaction.countDocuments({ user: user.user.id, type: 'wallet_topup' })).toBe(1);
    const wallet = await Wallet.findOne({ user: user.user.id });
    expect(wallet.balance).toBe(7000);
  });

  it('pays a contribution once and rejects duplicates', async () => {
    const { carol, group } = await setupGroupWithAdmins();
    const res = await payContribution(carol, group).expect(201);
    expect(res.body.data.contribution.amount).toBe(10000);
    const groupDoc = await Group.findById(group.id);
    expect(groupDoc.poolBalance).toBe(10000);
    const dup = await payContribution(carol, group).expect(409);
    expect(dup.body.error.code).toBe('DUPLICATE_CONTRIBUTION');
    expect(await Contribution.countDocuments({ group: group.id })).toBe(1);
  });

  it('rejects a contribution with insufficient funds without creating a partial transfer', async () => {
    const { carol, group } = await setupGroupWithAdmins();
    const wallet = await Wallet.findOne({ user: carol.user.id });
    await Wallet.updateOne({ _id: wallet._id }, { $set: { balance: 500 } });
    const ledgerBefore = await LedgerTransaction.countDocuments({ group: group.id });
    const res = await payContribution(carol, group).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');
    expect(await LedgerTransaction.countDocuments({ group: group.id })).toBe(ledgerBefore);
    expect(await Contribution.countDocuments({ group: group.id })).toBe(0);
    const groupDoc = await Group.findById(group.id);
    expect(groupDoc.poolBalance).toBe(0);
  });

  it('prevents concurrent duplicate contributions', async () => {
    const { carol, group } = await setupGroupWithAdmins();
    const results = await Promise.all([payContribution(carol, group), payContribution(carol, group)]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await Contribution.countDocuments({ group: group.id, member: carol.user.id })).toBe(1);
    const groupDoc = await Group.findById(group.id);
    expect(groupDoc.poolBalance).toBe(10000);
  });

  it('validates loan policy and pool availability on request', async () => {
    const { carol, group } = await setupGroupWithAdmins();
    await payContribution(carol, group).expect(201);
    const overLimit = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 40000, reason: 'Too large for policy' })
      .expect(409);
    expect(overLimit.body.error.code).toBe('LOAN_LIMIT_EXCEEDED');

    await Group.updateOne({ _id: group.id }, { $set: { maxLoanMultiplier: 10 } });
    const overPool = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'More than the pool holds' })
      .expect(409);
    expect(overPool.body.error.code).toBe('POOL_INSUFFICIENT');
  });

  it('does not replay an idempotency key across different financial operations', async () => {
    const user = await register(app, { name: 'Idem Scope', email: email('idem-scope') });
    const key = 'shared-operation-key-123';
    await topUp(app, user.token, 5000, key).expect(201);

    const reused = await request(app)
      .post('/api/v1/wallet/withdraw')
      .set(auth(user.token))
      .set('Idempotency-Key', key)
      .send({ amount: 1000 })
      .expect(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const wallet = await Wallet.findOne({ user: user.user.id });
    expect(wallet.balance).toBe(5000);
    expect(await LedgerTransaction.countDocuments({ user: user.user.id, type: 'wallet_withdrawal' })).toBe(0);
  });

  it('allows only one open loan request under concurrent submissions', async () => {
    const { carol, group } = await setupGroupWithAdmins();
    await payContribution(carol, group).expect(201);

    const results = await Promise.all([
      request(app)
        .post(`/api/v1/groups/${group.id}/loans`)
        .set(auth(carol.token))
        .send({ amount: 10000, reason: 'Concurrent request one' }),
      request(app)
        .post(`/api/v1/groups/${group.id}/loans`)
        .set(auth(carol.token))
        .send({ amount: 10000, reason: 'Concurrent request two' })
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(results.find((result) => result.status === 409).body.error.code).toBe('OPEN_LOAN_EXISTS');
    expect(await Loan.countDocuments({ member: carol.user.id, group: group.id, status: 'pending_approval' })).toBe(1);
  });

  it('runs the full loan lifecycle with two distinct approvals, one payout, and repayments', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);

    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Business stock' })
      .expect(201);
    const loanId = requested.body.data.id;
    expect(requested.body.data.status).toBe('pending_approval');
    expect(requested.body.data.totalOwed).toBe(22000);

    const first = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(200);
    expect(first.body.data.disbursed).toBe(false);

    await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(409);

    const second = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(200);
    expect(second.body.data.disbursed).toBe(true);
    expect(second.body.data.loan.status).toBe('active');
    expect(second.body.data.loan.outstandingBalance).toBe(22000);

    const payoutCount = await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_payout' });
    expect(payoutCount).toBe(1);

    await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(409);

    const partial = await request(app)
      .post(`/api/v1/loans/${loanId}/repayments`)
      .set(auth(carol.token))
      .send({ amount: 5000 })
      .expect(201);
    expect(partial.body.data.outstandingBalance).toBe(17000);
    expect(partial.body.data.loan.status).toBe('partially_repaid');

    const over = await request(app)
      .post(`/api/v1/loans/${loanId}/repayments`)
      .set(auth(carol.token))
      .send({ amount: 50000 })
      .expect(409);
    expect(over.body.error.code).toBe('REPAYMENT_EXCEEDS_OUTSTANDING');

    const full = await request(app)
      .post(`/api/v1/loans/${loanId}/repayments`)
      .set(auth(carol.token))
      .send({ amount: 17000 })
      .expect(201);
    expect(full.body.data.outstandingBalance).toBe(0);
    expect(full.body.data.loan.status).toBe('repaid');

    const loan = await Loan.findById(loanId);
    expect(loan.status).toBe('repaid');
    const ledgerRepaid = await LedgerTransaction.aggregate([
      { $match: { loan: loan._id, type: 'loan_repayment' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    expect(ledgerRepaid[0].total).toBe(22000);
  });

  it('rejects a loan without payout and blocks later approvals', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    await payContribution(carol, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 10000, reason: 'Rejected request' })
      .expect(201);
    const loanId = requested.body.data.id;

    const rejected = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'rejected', reason: 'Insufficient contribution history' })
      .expect(200);
    expect(rejected.body.data.loan.status).toBe('rejected');
    expect(rejected.body.data.disbursed).toBe(false);

    const late = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(409);
    expect(late.body.error.code).toBe('LOAN_NOT_PENDING');
    expect(await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_payout' })).toBe(0);
  });

  it('blocks non-admins and admins from other groups from deciding a loan', async () => {
    const { carol, dave, group } = await setupGroupWithAdmins();
    await payContribution(carol, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 10000, reason: 'Authorization check' })
      .expect(201);

    const member = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${requested.body.data.id}/decision`)
      .set(auth(dave.token))
      .send({ decision: 'approved' })
      .expect(403);
    expect(member.body.error.code).toBe('GROUP_ADMIN_REQUIRED');

    const outsider = await register(app, { name: 'Other Admin', email: email('otheradmin') });
    await createGroup(app, outsider.token, { name: `Other ${counter++}-${Date.now()}` });
    const crossGroup = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${requested.body.data.id}/decision`)
      .set(auth(outsider.token))
      .send({ decision: 'approved' })
      .expect(403);
    expect(['NOT_GROUP_MEMBER', 'GROUP_ADMIN_REQUIRED']).toContain(crossGroup.body.error.code);
  });

  it('allows a sole admin to approve another member loan once', async () => {
    const alice = await register(app, { name: 'Sole Admin', email: email('solealice') });
    const group = await createGroup(app, alice.token, { name: `Sole ${counter++}-${Date.now()}` });
    const carol = await register(app, { name: 'Sole Borrower', email: email('solecarol') });
    await joinGroup(app, carol.token, group.invitationCode);
    await topUp(app, carol.token, 100000).expect(201);
    await payContribution(carol, group).expect(201);

    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 5000, reason: 'Sole admin approval' })
      .expect(201);
    const approved = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${requested.body.data.id}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(200);
    expect(approved.body.data.disbursed).toBe(true);
    expect(approved.body.data.loan.status).toBe('active');
    expect(await LedgerTransaction.countDocuments({ loan: requested.body.data.id, type: 'loan_payout' })).toBe(1);
  });

  it('does not pay out after the borrower is removed before final approval', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    await payContribution(carol, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 10000, reason: 'Membership check' })
      .expect(201);
    const loanId = requested.body.data.id;
    await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(200);
    await Membership.updateOne(
      { user: carol.user.id, group: group.id },
      { $set: { status: 'removed', leftAt: new Date() } }
    );

    const blocked = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(409);
    expect(blocked.body.error.code).toBe('BORROWER_NOT_ACTIVE_MEMBER');
    expect(await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_payout' })).toBe(0);
    expect(await LoanApproval.countDocuments({ loan: loanId, decision: 'approved' })).toBe(1);
    const stored = await Loan.findById(loanId);
    expect(stored.status).toBe('pending_approval');
  });

  it('rolls back the final approval when the pool can no longer fund the payout', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Pool rollback check' })
      .expect(201);
    const loanId = requested.body.data.id;
    await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(200);

    await Group.updateOne({ _id: group.id }, { $set: { poolBalance: 100 } });
    const blocked = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(409);
    expect(blocked.body.error.code).toBe('POOL_INSUFFICIENT');
    expect(await LoanApproval.countDocuments({ loan: loanId, decision: 'approved' })).toBe(1);
    expect(await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_payout' })).toBe(0);
    const stored = await Loan.findById(loanId);
    expect(stored.status).toBe('pending_approval');
  });

  it('pays out exactly once when two final approvals race', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Concurrent approval check' })
      .expect(201);
    const loanId = requested.body.data.id;

    const results = await Promise.all([
      request(app)
        .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
        .set(auth(alice.token))
        .send({ decision: 'approved' }),
      request(app)
        .post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`)
        .set(auth(bob.token))
        .send({ decision: 'approved' })
    ]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(results.filter((r) => r.body.data.disbursed).length).toBe(1);
    expect(await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_payout' })).toBe(1);
    const stored = await Loan.findById(loanId);
    expect(stored.status).toBe('active');
  });

  it('prevents self-approval and self-review of an admin loan', async () => {
    const { alice, group } = await setupGroupWithAdmins();
    await payContribution(alice, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(alice.token))
      .send({ amount: 10000, reason: 'Personal need' })
      .expect(201);
    const res = await request(app)
      .post(`/api/v1/groups/${group.id}/loans/${requested.body.data.id}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(403);
    expect(res.body.error.code).toBe('SELF_APPROVAL_FORBIDDEN');
  });

  it('rejects repayment exceeding the available wallet balance', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Need funds' })
      .expect(201);
    const loanId = requested.body.data.id;
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(alice.token)).send({ decision: 'approved' }).expect(200);
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(bob.token)).send({ decision: 'approved' }).expect(200);

    const wallet = await Wallet.findOne({ user: carol.user.id });
    await Wallet.updateOne({ _id: wallet._id }, { $set: { balance: 100 } });
    const ledgerBefore = await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_repayment' });
    const res = await request(app)
      .post(`/api/v1/loans/${loanId}/repayments`)
      .set(auth(carol.token))
      .send({ amount: 1000 })
      .expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');
    expect(await LedgerTransaction.countDocuments({ loan: loanId, type: 'loan_repayment' })).toBe(ledgerBefore);
  });

  it('detects overdue loans and keeps exact outstanding balances', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Need funds' })
      .expect(201);
    const loanId = requested.body.data.id;
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(alice.token)).send({ decision: 'approved' }).expect(200);
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(bob.token)).send({ decision: 'approved' }).expect(200);

    await Loan.updateOne({ _id: loanId }, { $set: { dueDate: new Date(Date.now() - 86400000), status: 'active' } });
    const list = await request(app).get(`/api/v1/groups/${group.id}/loans`).set(auth(alice.token)).expect(200);
    const loan = list.body.data.find((l) => l.id === loanId);
    expect(loan.status).toBe('overdue');
    expect(loan.outstandingBalance).toBe(22000);
  });

  it('keeps ledger records immutable and supports compensating reversals', async () => {
    const user = await register(app, { name: 'Immutable', email: email('immutable') });
    const top = await topUp(app, user.token, 5000).expect(201);
    const txnId = top.body.data.transaction.id;
    await expect(LedgerTransaction.updateOne({ _id: txnId }, { $set: { amount: 1 } })).rejects.toThrow(/immutable/);
    await expect(LedgerTransaction.deleteMany({ _id: txnId })).rejects.toThrow(/immutable/);

    const platform = await createPlatformAdmin(app, { email: email('platform') });
    const reverse = await request(app)
      .post(`/api/v1/admin/transactions/${txnId}/reverse`)
      .set(auth(platform.token))
      .send({ reason: 'Correcting a simulated top-up mistake' })
      .expect(201);
    expect(reverse.body.data.type).toBe('reversal');
    expect(reverse.body.data.reversalOf).toBe(txnId);
    const wallet = await Wallet.findOne({ user: user.user.id });
    expect(wallet.balance).toBe(0);
    await request(app)
      .post(`/api/v1/admin/transactions/${txnId}/reverse`)
      .set(auth(platform.token))
      .send({ reason: 'Trying again' })
      .expect(409);
    expect(await AuditLog.countDocuments({ action: 'ledger.reversed' })).toBe(1);
  });

  it('treats a reversed contribution as unpaid for compliance and reporting', async () => {
    const { alice, carol, group } = await setupGroupWithAdmins();
    const paid = await payContribution(carol, group).expect(201);
    const platform = await createPlatformAdmin(app, { email: email('platform-contribution') });
    await request(app)
      .post(`/api/v1/admin/transactions/${paid.body.data.transaction.id}/reverse`)
      .set(auth(platform.token))
      .send({ reason: 'Contribution was credited to the wrong member' })
      .expect(201);

    const status = await request(app)
      .get(`/api/v1/groups/${group.id}/contributions/me`)
      .set(auth(carol.token))
      .expect(200);
    expect(status.body.data.paid).toBe(false);

    const compliance = await request(app)
      .get(`/api/v1/groups/${group.id}/contributions/compliance`)
      .set(auth(alice.token))
      .expect(200);
    const carolRow = compliance.body.data.members.find(
      (m) => String(m.user?._id || m.user?.id || m.user) === String(carol.user.id)
    );
    expect(carolRow.paid).toBe(false);
    expect(carolRow.amount).toBe(0);
    expect(compliance.body.data.totalCollectedThisPeriod).toBe(0);
    expect(compliance.body.data.lifetimeContributions).toBe(0);

    const now = kigaliParts(new Date());
    const metrics = await calculateMonthlyMetrics({
      groupId: group.id,
      reportingMonth: `${now.year}-${String(now.month).padStart(2, '0')}`,
      language: 'en'
    });
    expect(metrics.totalContributions).toBe(0);
    expect(metrics.contributionCount).toBe(0);
    expect(metrics.membersWhoPaid).toBe(0);
  });

  it('restores loan outstanding and status after a repayment reversal', async () => {
    const { alice, bob, carol, group } = await setupGroupWithAdmins();
    for (const user of [alice, bob, carol]) await payContribution(user, group).expect(201);
    const requested = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(carol.token))
      .send({ amount: 20000, reason: 'Reversal restore check' })
      .expect(201);
    const loanId = requested.body.data.id;
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(alice.token)).send({ decision: 'approved' }).expect(200);
    await request(app).post(`/api/v1/groups/${group.id}/loans/${loanId}/decision`).set(auth(bob.token)).send({ decision: 'approved' }).expect(200);
    const repaid = await request(app)
      .post(`/api/v1/loans/${loanId}/repayments`)
      .set(auth(carol.token))
      .send({ amount: 22000 })
      .expect(201);
    expect(repaid.body.data.loan.status).toBe('repaid');

    const platform = await createPlatformAdmin(app, { email: email('platform-repayment') });
    await request(app)
      .post(`/api/v1/admin/transactions/${repaid.body.data.transaction.id}/reverse`)
      .set(auth(platform.token))
      .send({ reason: 'Repayment was recorded against the wrong loan' })
      .expect(201);

    const stored = await Loan.findById(loanId);
    expect(stored.status).toBe('active');
    const listed = await request(app)
      .get(`/api/v1/groups/${group.id}/loans`)
      .set(auth(alice.token))
      .expect(200);
    const loan = listed.body.data.find((l) => l.id === loanId);
    expect(loan.outstandingBalance).toBe(22000);
  });

  it('ignores a userId query override on the personal transaction history', async () => {
    const alice = await register(app, { name: 'Privacy Alice', email: email('privacyalice') });
    const bob = await register(app, { name: 'Privacy Bob', email: email('privacybob') });
    await topUp(app, alice.token, 1000).expect(201);
    await topUp(app, bob.token, 2000).expect(201);
    const res = await request(app)
      .get(`/api/v1/transactions/me?userId=${bob.user.id}`)
      .set(auth(alice.token))
      .expect(200);
    expect(res.body.data.items.length).toBeGreaterThan(0);
    expect(res.body.data.items.every((entry) => String(entry.user) === String(alice.user.id))).toBe(true);
  });

  it('blocks cross-group access at the API level', async () => {
    const { group, carol } = await setupGroupWithAdmins();
    const outsider = await register(app, { name: 'Outsider', email: email('outsider') });
    const otherGroup = await createGroup(app, outsider.token, { name: `Other ${counter++}-${Date.now()}` });

    await request(app).get(`/api/v1/groups/${group.id}/transactions`).set(auth(outsider.token)).expect(403);
    await request(app).get(`/api/v1/groups/${group.id}/dashboard`).set(auth(outsider.token)).expect(403);
    await request(app).get(`/api/v1/groups/${group.id}/loans`).set(auth(carol.token)).expect(403);
    await request(app).get(`/api/v1/groups/${otherGroup.id}/transactions`).set(auth(carol.token)).expect(403);
    await request(app).get(`/api/v1/transactions/me`).set(auth(outsider.token)).expect(200);
  });

  it('freezes groups and blocks new financial operations while keeping history accessible', async () => {
    const { alice, carol, group } = await setupGroupWithAdmins();
    const platform = await createPlatformAdmin(app, { email: email('platform2') });
    await request(app)
      .post(`/api/v1/admin/groups/${group.id}/freeze`)
      .set(auth(platform.token))
      .send({ frozen: true, reason: 'Investigating a member complaint' })
      .expect(200);

    const frozen = await payContribution(carol, group).expect(409);
    expect(frozen.body.error.code).toBe('GROUP_FROZEN');
    const dashboard = await request(app).get(`/api/v1/groups/${group.id}/dashboard`).set(auth(alice.token)).expect(200);
    expect(dashboard.body.data.group.status).toBe('frozen');

    await request(app)
      .post(`/api/v1/admin/groups/${group.id}/freeze`)
      .set(auth(platform.token))
      .send({ frozen: false, reason: 'Investigation complete' })
      .expect(200);
    await payContribution(carol, group).expect(201);
  });

  it('blocks accounts, rejects their tokens, and audits the action', async () => {
    const user = await register(app, { name: 'Blocked User', email: email('blocked') });
    const platform = await createPlatformAdmin(app, { email: email('platform3') });
    await request(app)
      .post(`/api/v1/admin/users/${user.user.id}/block`)
      .set(auth(platform.token))
      .send({ blocked: true, reason: 'Fraud investigation' })
      .expect(200);

    const tokenRes = await request(app).get('/api/v1/wallet').set(auth(user.token)).expect(403);
    expect(tokenRes.body.error.code).toBe('ACCOUNT_BLOCKED');
    await request(app).post('/api/v1/auth/login').send({ email: user.user.email, password: 'Password123!' }).expect(403);
    expect(await AuditLog.countDocuments({ action: 'user.blocked' })).toBe(1);

    await request(app)
      .post(`/api/v1/admin/users/${user.user.id}/block`)
      .set(auth(platform.token))
      .send({ blocked: false, reason: 'Cleared' })
      .expect(200);
    await request(app).post('/api/v1/auth/login').send({ email: user.user.email, password: 'Password123!' }).expect(200);
  });

  it('reports platform statistics and pool totals derived from the ledger', async () => {
    const { alice, carol, group } = await setupGroupWithAdmins();
    await payContribution(alice, group).expect(201);
    await payContribution(carol, group).expect(201);
    const platform = await createPlatformAdmin(app, { email: email('platform4') });
    const stats = await request(app).get('/api/v1/admin/stats').set(auth(platform.token)).expect(200);
    const groupDoc = await Group.findById(group.id);
    expect(stats.body.data.totalMoneyInPools).toBe(groupDoc.poolBalance);
    expect(stats.body.data.activeGroups).toBe(1);
    expect(stats.body.data.totalUsers).toBeGreaterThanOrEqual(5);
    expect(stats.body.data.totalMembers).toBe(4);
  });

  it('handles concurrent withdrawals without overdrawing the wallet', async () => {
    const user = await register(app, { name: 'Race', email: email('race') });
    await topUp(app, user.token, 1500).expect(201);
    const results = await Promise.all([
      request(app).post('/api/v1/wallet/withdraw').set(auth(user.token)).send({ amount: 1000 }),
      request(app).post('/api/v1/wallet/withdraw').set(auth(user.token)).send({ amount: 1000 })
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const wallet = await Wallet.findOne({ user: user.user.id });
    expect(wallet.balance).toBe(500);
  });

  it('requires platform admin for administrative endpoints', async () => {
    const user = await register(app, { name: 'Regular', email: email('regular') });
    await request(app).get('/api/v1/admin/stats').set(auth(user.token)).expect(403);
    await request(app).get('/api/v1/admin/users').expect(401);
  });
});
