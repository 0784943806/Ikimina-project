import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { startTestDb, stopTestDb, makeApp } from './helpers.js';
import request from 'supertest';

describe('smoke', () => {
  let app;
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
  });
  afterAll(async () => {
    await stopTestDb();
  });
  it('connects to the replica set and responds to health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
    expect(mongoose.connection.readyState).toBe(1);
  });
});
