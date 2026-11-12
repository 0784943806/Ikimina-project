import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { startTestDb, stopTestDb, resetTestDb, makeApp, register, auth, createGroup, joinGroup, topUp } from './helpers.js';

let app;

function unique(prefix) {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@test.com`;
}

async function payContribution(groupId, token) {
  return request(app).post(`/api/v1/groups/${groupId}/contributions/pay`).set(auth(token)).send({});
}

describe('multi-group membership', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
    await resetTestDb();
  });
  afterAll(async () => {
    await stopTestDb();
  });

  it('lets one account belong to several groups without sharing roles or access', async () => {
    const alice = await register(app, { name: 'Multi Alice', email: unique('multi-alice') });
    const bob = await register(app, { name: 'Multi Bob', email: unique('multi-bob') });
    const outsider = await register(app, { name: 'Multi Outsider', email: unique('multi-outsider') });

    const groupA = await createGroup(app, alice.token, { name: `Multi A ${Date.now()}` });
    const groupB = await createGroup(app, bob.token, { name: `Multi B ${Date.now()}`, contributionAmount: 3000 });
    const groupC = await createGroup(app, alice.token, { name: `Multi C ${Date.now()}`, contributionAmount: 2000 });

    expect(groupA.id).toBeTruthy();
    expect(groupB.id).toBeTruthy();
    expect(groupC.id).toBeTruthy();

    await joinGroup(app, bob.token, groupA.invitationCode);
    await joinGroup(app, alice.token, groupB.invitationCode);

    const aliceProfile = await request(app).get('/api/v1/auth/me').set(auth(alice.token)).expect(200);
    const aliceGroupIds = aliceProfile.body.data.memberships.map((membership) => membership.group.id);
    expect(aliceGroupIds.sort()).toEqual([groupA.id, groupB.id, groupC.id].sort());

    const bobProfile = await request(app).get('/api/v1/auth/me').set(auth(bob.token)).expect(200);
    expect(bobProfile.body.data.memberships).toHaveLength(2);

    const aliceInA = await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(alice.token)).expect(200);
    const aliceInB = await request(app).get(`/api/v1/groups/${groupB.id}`).set(auth(alice.token)).expect(200);
    expect(aliceInA.body.data.role).toBe('admin');
    expect(aliceInB.body.data.role).toBe('member');

    const bobInA = await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(bob.token)).expect(200);
    const bobInB = await request(app).get(`/api/v1/groups/${groupB.id}`).set(auth(bob.token)).expect(200);
    expect(bobInA.body.data.role).toBe('member');
    expect(bobInB.body.data.role).toBe('admin');

    await request(app).get(`/api/v1/groups/${groupA.id}/members`).set(auth(alice.token)).expect(200);
    await request(app).get(`/api/v1/groups/${groupA.id}/members`).set(auth(bob.token)).expect(403);
    await request(app).get(`/api/v1/groups/${groupB.id}/members`).set(auth(bob.token)).expect(200);
    await request(app).get(`/api/v1/groups/${groupB.id}/members`).set(auth(alice.token)).expect(403);
    await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(outsider.token)).expect(403);

    const duplicate = await request(app)
      .post('/api/v1/groups/join')
      .set(auth(bob.token))
      .send({ invitationCode: groupA.invitationCode })
      .expect(409);
    expect(duplicate.body.error.code).toBe('ALREADY_IN_GROUP');
    const afterDuplicate = await request(app).get('/api/v1/auth/me').set(auth(bob.token)).expect(200);
    expect(afterDuplicate.body.data.memberships).toHaveLength(2);
    expect(afterDuplicate.body.data.memberships.find((membership) => membership.group.id === groupA.id).role).toBe('member');
    expect(afterDuplicate.body.data.memberships.find((membership) => membership.group.id === groupB.id).role).toBe('admin');

    await request(app).delete(`/api/v1/groups/${groupA.id}/membership`).set(auth(bob.token)).expect(200);
    const afterLeave = await request(app).get('/api/v1/auth/me').set(auth(bob.token)).expect(200);
    expect(afterLeave.body.data.memberships).toHaveLength(1);
    await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(bob.token)).expect(403);
    await request(app).get(`/api/v1/groups/${groupB.id}`).set(auth(bob.token)).expect(200);

    await joinGroup(app, bob.token, groupA.invitationCode);
    const afterRejoin = await request(app).get('/api/v1/auth/me').set(auth(bob.token)).expect(200);
    expect(afterRejoin.body.data.memberships).toHaveLength(2);
    await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(bob.token)).expect(200);
    await request(app).get(`/api/v1/groups/${groupB.id}`).set(auth(bob.token)).expect(200);

    const mine = await request(app).get('/api/v1/groups/mine').set(auth(bob.token)).expect(200);
    expect(mine.body.data.memberships).toHaveLength(2);

    await request(app).delete(`/api/v1/groups/${groupA.id}/members/${bob.user.id}`).set(auth(alice.token)).expect(200);
    const afterRemoval = await request(app).get('/api/v1/auth/me').set(auth(bob.token)).expect(200);
    expect(afterRemoval.body.data.memberships.map((membership) => membership.group.id)).toEqual([groupB.id]);
    await request(app).get(`/api/v1/groups/${groupA.id}`).set(auth(bob.token)).expect(403);
    await request(app).get(`/api/v1/groups/${groupB.id}`).set(auth(bob.token)).expect(200);
  });

  it('keeps contributions, balances, transactions, and dashboard statistics per group', async () => {
    const alice = await register(app, { name: 'Finance Alice', email: unique('finance-alice') });
    const bob = await register(app, { name: 'Finance Bob', email: unique('finance-bob') });
    const outsider = await register(app, { name: 'Finance Outsider', email: unique('finance-outsider') });

    const groupA = await createGroup(app, alice.token, { name: `Finance A ${Date.now()}`, contributionAmount: 5000 });
    const groupB = await createGroup(app, bob.token, { name: `Finance B ${Date.now()}`, contributionAmount: 7000 });
    await joinGroup(app, bob.token, groupA.invitationCode);
    await joinGroup(app, alice.token, groupB.invitationCode);

    await topUp(app, alice.token, 100000);
    await topUp(app, bob.token, 100000);

    await payContribution(groupA.id, alice.token).then((response) => expect(response.status).toBe(201));
    await payContribution(groupA.id, bob.token).then((response) => expect(response.status).toBe(201));

    const dashboardA = await request(app).get(`/api/v1/dashboard/me?groupId=${groupA.id}`).set(auth(alice.token)).expect(200);
    expect(dashboardA.body.data.totalContributed).toBe(5000);
    expect(dashboardA.body.data.group.id).toBe(groupA.id);
    expect(dashboardA.body.data.contributionStatus.paid).toBe(true);

    const dashboardB = await request(app).get(`/api/v1/dashboard/me?groupId=${groupB.id}`).set(auth(alice.token)).expect(200);
    expect(dashboardB.body.data.totalContributed).toBe(0);
    expect(dashboardB.body.data.group.id).toBe(groupB.id);
    expect(dashboardB.body.data.contributionStatus.paid).toBe(false);

    await request(app).get(`/api/v1/dashboard/me?groupId=${groupA.id}`).set(auth(outsider.token)).expect(403);

    const groupADashboard = await request(app).get(`/api/v1/groups/${groupA.id}/dashboard`).set(auth(alice.token)).expect(200);
    expect(groupADashboard.body.data.contribution.paidCount).toBe(2);
    expect(groupADashboard.body.data.contribution.totalMembers).toBe(2);

    const groupBDashboard = await request(app).get(`/api/v1/groups/${groupB.id}/dashboard`).set(auth(bob.token)).expect(200);
    expect(groupBDashboard.body.data.contribution.paidCount).toBe(0);
    expect(groupBDashboard.body.data.contribution.totalMembers).toBe(2);

    const historyA = await request(app).get(`/api/v1/transactions/me?groupId=${groupA.id}`).set(auth(alice.token)).expect(200);
    expect(historyA.body.data.items.length).toBeGreaterThan(0);
    expect(historyA.body.data.items.every((item) => item.group === groupA.id)).toBe(true);

    const historyB = await request(app).get(`/api/v1/transactions/me?groupId=${groupB.id}`).set(auth(alice.token)).expect(200);
    expect(historyB.body.data.items).toHaveLength(0);
  });

  it('keeps loans and approvals scoped to the group they belong to', async () => {
    const alice = await register(app, { name: 'Loan Alice', email: unique('loan-alice') });
    const bob = await register(app, { name: 'Loan Bob', email: unique('loan-bob') });

    const groupA = await createGroup(app, alice.token, { name: `Loan A ${Date.now()}`, contributionAmount: 5000 });
    const groupB = await createGroup(app, bob.token, { name: `Loan B ${Date.now()}`, contributionAmount: 5000 });
    await joinGroup(app, bob.token, groupA.invitationCode);
    await joinGroup(app, alice.token, groupB.invitationCode);

    await topUp(app, alice.token, 50000);
    await topUp(app, bob.token, 50000);
    await payContribution(groupA.id, alice.token).then((response) => expect(response.status).toBe(201));
    await payContribution(groupA.id, bob.token).then((response) => expect(response.status).toBe(201));
    await payContribution(groupB.id, alice.token).then((response) => expect(response.status).toBe(201));
    await payContribution(groupB.id, bob.token).then((response) => expect(response.status).toBe(201));

    const loanA = await request(app)
      .post(`/api/v1/groups/${groupA.id}/loans`)
      .set(auth(bob.token))
      .send({ amount: 3000, reason: 'School fees for the term' })
      .expect(201);
    const loanB = await request(app)
      .post(`/api/v1/groups/${groupB.id}/loans`)
      .set(auth(alice.token))
      .send({ amount: 3000, reason: 'Medical expenses for family' })
      .expect(201);

    const bobLoansA = await request(app).get(`/api/v1/groups/${groupA.id}/loans/me`).set(auth(bob.token)).expect(200);
    const bobLoansB = await request(app).get(`/api/v1/groups/${groupB.id}/loans/me`).set(auth(bob.token)).expect(200);
    expect(bobLoansA.body.data).toHaveLength(1);
    expect(bobLoansA.body.data[0].id).toBe(loanA.body.data.id);
    expect(bobLoansB.body.data).toHaveLength(0);

    await request(app)
      .post(`/api/v1/groups/${groupA.id}/loans/${loanB.body.data.id}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(403);
    await request(app)
      .post(`/api/v1/groups/${groupB.id}/loans/${loanA.body.data.id}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(403);

    const approvedA = await request(app)
      .post(`/api/v1/groups/${groupA.id}/loans/${loanA.body.data.id}/decision`)
      .set(auth(alice.token))
      .send({ decision: 'approved' })
      .expect(200);
    expect(approvedA.body.data.disbursed).toBe(true);

    const approvedB = await request(app)
      .post(`/api/v1/groups/${groupB.id}/loans/${loanB.body.data.id}/decision`)
      .set(auth(bob.token))
      .send({ decision: 'approved' })
      .expect(200);
    expect(approvedB.body.data.disbursed).toBe(true);

    await request(app)
      .post(`/api/v1/loans/${loanA.body.data.id}/repayments`)
      .set(auth(alice.token))
      .send({ amount: 3300 })
      .expect(403);

    const repaid = await request(app)
      .post(`/api/v1/loans/${loanA.body.data.id}/repayments`)
      .set(auth(bob.token))
      .send({ amount: 3300 })
      .expect(201);
    expect(repaid.body.data.loan.status).toBe('repaid');

    const dashboardA = await request(app).get(`/api/v1/dashboard/me?groupId=${groupA.id}`).set(auth(bob.token)).expect(200);
    const dashboardB = await request(app).get(`/api/v1/dashboard/me?groupId=${groupB.id}`).set(auth(bob.token)).expect(200);
    expect(dashboardA.body.data.activeLoanCount).toBe(0);
    expect(dashboardA.body.data.activeLoanBalance).toBe(0);
    expect(dashboardB.body.data.activeLoanCount).toBe(0);
  });
});
