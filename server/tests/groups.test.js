import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { startTestDb, stopTestDb, resetTestDb, makeApp, register, auth, topUp } from './helpers.js';
import { Membership } from '../src/models/Membership.js';

let app;

describe('group members, roles, and leaving', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
    await resetTestDb();
  });
  afterAll(async () => {
    await stopTestDb();
  });

  it('reports member contribution totals and enforces admin/leave rules', async () => {
    const alice = await register(app, { name: 'Alice Admin', email: `alice.${Date.now()}@test.com` });
    const groupRes = await request(app)
      .post('/api/v1/groups')
      .set(auth(alice.token))
      .send({
        name: `Groups Test ${Date.now()}`,
        contributionAmount: 5000,
        contributionFrequency: 'monthly',
        interestRatePct: 10,
        maxLoanMultiplier: 3,
        loanTermDays: 30
      })
      .expect(201);
    const groupId = groupRes.body.data.group.id;

    const bob = await register(app, { name: 'Bob Member', email: `bob.${Date.now()}@test.com` });
    await request(app)
      .post('/api/v1/groups/join')
      .set(auth(bob.token))
      .send({ invitationCode: groupRes.body.data.group.invitationCode })
      .expect(201);

    await topUp(app, alice.token, 10000);
    await topUp(app, bob.token, 20000);
    await request(app).post(`/api/v1/groups/${groupId}/contributions/pay`).set(auth(alice.token)).send({}).expect(201);
    await request(app).post(`/api/v1/groups/${groupId}/contributions/pay`).set(auth(bob.token)).send({}).expect(201);

    const members = await request(app).get(`/api/v1/groups/${groupId}/members`).set(auth(alice.token)).expect(200);
    expect(members.body.data).toHaveLength(2);
    for (const member of members.body.data) {
      expect(member.user.id).toBeTruthy();
      expect(member.totalContributed).toBe(5000);
      expect(member.outstandingLoanBalance).toBe(0);
    }

    await request(app).delete(`/api/v1/groups/${groupId}/membership`).set(auth(alice.token)).expect(409);

    await request(app)
      .patch(`/api/v1/groups/${groupId}/members/${bob.user.id}/role`)
      .set(auth(alice.token))
      .send({ role: 'admin' })
      .expect(200);

    await request(app).delete(`/api/v1/groups/${groupId}/membership`).set(auth(alice.token)).expect(200);
    const mine = await request(app).get('/api/v1/groups/mine').set(auth(alice.token)).expect(200);
    expect(mine.body.data).toBeNull();
    await request(app).get(`/api/v1/groups/${groupId}`).set(auth(alice.token)).expect(403);

    const remaining = await request(app).get(`/api/v1/groups/${groupId}/members`).set(auth(bob.token)).expect(200);
    expect(remaining.body.data).toHaveLength(1);
    expect(remaining.body.data[0].user.name).toBe('Bob Member');

    await request(app)
      .post('/api/v1/groups')
      .set(auth(alice.token))
      .send({
        name: `Second Group ${Date.now()}`,
        contributionAmount: 3000,
        contributionFrequency: 'weekly',
        interestRatePct: 5,
        maxLoanMultiplier: 2,
        loanTermDays: 14
      })
      .expect(201);
  });

  it('allows a member who left to rejoin the same group', async () => {
    const alice = await register(app, { name: 'Rejoin Admin', email: `rejoin-admin.${Date.now()}@test.com` });
    const groupRes = await request(app)
      .post('/api/v1/groups')
      .set(auth(alice.token))
      .send({
        name: `Rejoin Group ${Date.now()}`,
        contributionAmount: 5000,
        contributionFrequency: 'monthly',
        interestRatePct: 10,
        maxLoanMultiplier: 3,
        loanTermDays: 30
      })
      .expect(201);
    const groupId = groupRes.body.data.group.id;
    const invitationCode = groupRes.body.data.group.invitationCode;

    const bob = await register(app, { name: 'Rejoin Member', email: `rejoin-member.${Date.now()}@test.com` });
    await request(app)
      .post('/api/v1/groups/join')
      .set(auth(bob.token))
      .send({ invitationCode })
      .expect(201);
    await request(app).delete(`/api/v1/groups/${groupId}/membership`).set(auth(bob.token)).expect(200);
    expect(await Membership.countDocuments({ user: bob.user.id, group: groupId })).toBe(1);

    await request(app)
      .post('/api/v1/groups/join')
      .set(auth(bob.token))
      .send({ invitationCode })
      .expect(201);

    const memberships = await Membership.find({ user: bob.user.id, group: groupId });
    expect(memberships).toHaveLength(1);
    expect(memberships[0].status).toBe('active');
    expect(memberships[0].role).toBe('member');
    const mine = await request(app).get('/api/v1/groups/mine').set(auth(bob.token)).expect(200);
    expect(mine.body.data.group.id).toBe(groupId);
  });

  it('keeps at least one administrator when two admins demote each other concurrently', async () => {
    const alice = await register(app, { name: 'Race Admin A', email: `race-a.${Date.now()}@test.com` });
    const groupRes = await request(app)
      .post('/api/v1/groups')
      .set(auth(alice.token))
      .send({
        name: `Admin Race ${Date.now()}`,
        contributionAmount: 5000,
        contributionFrequency: 'monthly',
        interestRatePct: 10,
        maxLoanMultiplier: 3,
        loanTermDays: 30
      })
      .expect(201);
    const groupId = groupRes.body.data.group.id;

    const bob = await register(app, { name: 'Race Admin B', email: `race-b.${Date.now()}@test.com` });
    await request(app)
      .post('/api/v1/groups/join')
      .set(auth(bob.token))
      .send({ invitationCode: groupRes.body.data.group.invitationCode })
      .expect(201);
    await request(app)
      .patch(`/api/v1/groups/${groupId}/members/${bob.user.id}/role`)
      .set(auth(alice.token))
      .send({ role: 'admin' })
      .expect(200);

    const results = await Promise.all([
      request(app)
        .patch(`/api/v1/groups/${groupId}/members/${bob.user.id}/role`)
        .set(auth(alice.token))
        .send({ role: 'member' }),
      request(app)
        .patch(`/api/v1/groups/${groupId}/members/${alice.user.id}/role`)
        .set(auth(bob.token))
        .send({ role: 'member' })
    ]);

    expect(results.filter((result) => result.status === 200)).toHaveLength(1);
    expect(results.every((result) => [200, 400, 409].includes(result.status))).toBe(true);
    expect(await Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' })).toBe(1);
  });
});
