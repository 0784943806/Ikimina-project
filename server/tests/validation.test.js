import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { startTestDb, stopTestDb, resetTestDb, makeApp, auth, topUp, createGroup, createPlatformAdmin } from './helpers.js';
import { User } from '../src/models/User.js';

let app;
let sequence = 0;
const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${sequence++}@test.com`;

function registerWith(app, overrides = {}) {
  return request(app)
    .post('/api/v1/auth/register')
    .send({
      name: 'Valid User',
      email: uniqueEmail(),
      password: 'Password123!',
      ...overrides
    });
}

describe('input validation', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
    await resetTestDb();
  });
  afterAll(async () => {
    await stopTestDb();
  });

  it('accepts and normalizes a local Rwandan phone number', async () => {
    const email = uniqueEmail('local');
    const res = await registerWith(app, { phone: '0781234567', email }).expect(201);
    expect(res.body.data.user.phone).toBe('+250781234567');
    expect((await User.findOne({ email })).phone).toBe('+250781234567');
  });

  it('accepts and normalizes an international Rwandan phone number', async () => {
    const res = await registerWith(app, { phone: '+250 788 123 456' }).expect(201);
    expect(res.body.data.user.phone).toBe('+250788123456');
  });

  it('accepts and normalizes a phone number containing spaces and hyphens', async () => {
    const res = await registerWith(app, { phone: '072-123-4567' }).expect(201);
    expect(res.body.data.user.phone).toBe('+250721234567');
  });

  it('normalizes a phone number without a leading zero', async () => {
    const res = await registerWith(app, { phone: '789123456' }).expect(201);
    expect(res.body.data.user.phone).toBe('+250789123456');
  });

  it('rejects an email address entered as a phone number', async () => {
    const res = await registerWith(app, { phone: 'person@example.com' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'phone' }));
  });

  it('rejects a phone number containing letters', async () => {
    const res = await registerWith(app, { phone: '078ABC4567' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'phone' }));
  });

  it('rejects a phone number that is too short', async () => {
    const res = await registerWith(app, { phone: '078123' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'phone' }));
  });

  it('rejects a phone number with an unsupported mobile prefix', async () => {
    const res = await registerWith(app, { phone: '0711234567' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'phone' }));
  });

  it('accepts registration without an optional phone number', async () => {
    const res = await registerWith(app).expect(201);
    expect(res.body.data.user.phone).toBe('');
  });

  it('rejects a name containing digits', async () => {
    const res = await registerWith(app, { name: 'Alice 123' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'name' }));
  });

  it('rejects an invalid email address', async () => {
    const res = await registerWith(app, { email: 'not-an-email' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'email' }));
  });

  it('rejects a password shorter than eight characters', async () => {
    const res = await registerWith(app, { password: 'short' }).expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'password' }));
  });

  it('rejects a duplicate email regardless of letter case', async () => {
    const email = uniqueEmail('duplicate');
    await registerWith(app, { email }).expect(201);
    const res = await registerWith(app, { email: email.toUpperCase() }).expect(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('rejects non-whole, unsafe, and non-positive wallet amounts', async () => {
    const user = await registerWith(app).expect(201);
    for (const amount of ['5000', 0, -100, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const res = await request(app)
        .post('/api/v1/wallet/topup')
        .set(auth(user.body.data.token))
        .send({ amount })
        .expect(400);
      expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'amount' }));
    }
  });

  it('requires a sufficiently detailed loan reason', async () => {
    const user = await registerWith(app).expect(201);
    const group = await createGroup(app, user.body.data.token);
    await topUp(app, user.body.data.token, 10000);
    const res = await request(app)
      .post(`/api/v1/groups/${group.id}/loans`)
      .set(auth(user.body.data.token))
      .send({ amount: 1000, reason: 'food' })
      .expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'reason' }));
  });

  it('requires a sufficiently detailed problem report', async () => {
    const user = await registerWith(app).expect(201);
    const group = await createGroup(app, user.body.data.token);
    const res = await request(app)
      .post('/api/v1/problem-reports')
      .set(auth(user.body.data.token))
      .send({ groupId: group.id, category: 'loans', description: 'bad' })
      .expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'description' }));
  });

  it('rejects invalid pagination and transaction filters', async () => {
    const user = await registerWith(app).expect(201);
    const page = await request(app).get('/api/v1/transactions/me?page=0').set(auth(user.body.data.token)).expect(400);
    expect(page.body.error.details).toContainEqual(expect.objectContaining({ path: 'page' }));
    const type = await request(app).get('/api/v1/transactions/me?type=unknown').set(auth(user.body.data.token)).expect(400);
    expect(type.body.error.details).toContainEqual(expect.objectContaining({ path: 'type' }));
  });

  it('rejects invalid platform-admin problem report status filters', async () => {
    const { token } = await createPlatformAdmin(app);
    const res = await request(app)
      .get('/api/v1/admin/problem-reports?status=unknown')
      .set(auth(token))
      .expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'status' }));
  });
});
