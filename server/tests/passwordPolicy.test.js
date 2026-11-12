import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { startTestDb, stopTestDb, resetTestDb, makeApp, auth } from './helpers.js';
import { User } from '../src/models/User.js';

let app;
let sequence = 0;
const uniqueEmail = (prefix = 'password') => `${prefix}.${Date.now()}.${sequence++}@test.com`;

function register(app, password, overrides = {}) {
  return request(app)
    .post('/api/v1/auth/register')
    .send({
      name: 'Password Policy User',
      email: uniqueEmail(),
      password,
      ...overrides
    });
}

describe('strong password policy', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
    await resetTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it.each([
    ['numbers only', '12345678'],
    ['letters only', 'abcdefgh'],
    ['missing a special character', 'Remy2026'],
    ['shorter than eight characters', 'Ab1!']
  ])('rejects a registration password with %s', async (_label, password) => {
    const res = await register(app, password).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'password' }));
  });

  it('accepts a password with letters, a number, and a special character', async () => {
    const res = await register(app, 'Remy@2026').expect(201);
    expect(res.body.data.user.email).toBeTruthy();
  });

  it('rejects a weak replacement password while changing a password', async () => {
    const email = uniqueEmail('change-weak');
    const registration = await register(app, 'Password123!', { email }).expect(201);
    const res = await request(app)
      .post('/api/v1/auth/password')
      .set(auth(registration.body.data.token))
      .send({ currentPassword: 'Password123!', newPassword: 'abcdefgh' })
      .expect(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ path: 'newPassword' }));

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(200);
    expect(login.body.data.token).toBeTruthy();
  });

  it('accepts a strong replacement password while changing a password', async () => {
    const email = uniqueEmail('change-strong');
    const registration = await register(app, 'Password123!', { email }).expect(201);
    await request(app)
      .post('/api/v1/auth/password')
      .set(auth(registration.body.data.token))
      .send({ currentPassword: 'Password123!', newPassword: 'NewPass@2026' })
      .expect(200);

    await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password123!' })
      .expect(401);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewPass@2026' })
      .expect(200);
    expect(login.body.data.token).toBeTruthy();
  });

  it('keeps login working for an existing account with a legacy weak password hash', async () => {
    const email = uniqueEmail('legacy');
    await User.create({
      name: 'Legacy User',
      email,
      passwordHash: await bcrypt.hash('12345678', 10)
    });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: '12345678' })
      .expect(200);
    expect(login.body.data.token).toBeTruthy();
  });
});
