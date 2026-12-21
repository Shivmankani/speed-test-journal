import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app, Reading } from '../app.js';
let db, server, base;
process.env.JWT_SECRET = 'test-secret';
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await Reading.init();
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); await db.stop(); });
const call = (method, path, body, t) => fetch(base + path, { method, body: body && JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', ...(t && { Authorization: `Bearer ${t}` }) } });
const register = async email => (await (await call('POST', '/auth/register', { email, password: 'password123' })).json()).token;
const good = { takenAt: '2026-12-01T10:00', down: 20, up: 5, ping: 30, isp: 'PTCL', location: 'Home', method: 'manual' };

test('normal and unauthorized operations', async () => {
  const a = await register('a@x.com'), b = await register('b@x.com');
  assert.equal((await call('GET', '/readings')).status, 401);
  const made = await call('POST', '/readings', good, a);
  assert.equal(made.status, 201);
  const { _id } = await made.json();
  assert.equal((await call('POST', '/readings', good, a)).status, 409);
  assert.equal((await call('POST', '/readings', { ...good, down: -1 }, a)).status, 400);
  assert.equal((await call('PUT', `/readings/${_id}`, { down: 1 }, b)).status, 403);
  assert.equal((await call('DELETE', `/readings/${_id}`, null, b)).status, 403);
  assert.equal((await (await call('GET', '/readings', null, b)).json()).readings.length, 0);
  assert.equal((await call('PUT', `/readings/${_id}`, { down: 25 }, a)).status, 200);
  assert.equal((await call('DELETE', `/readings/${_id}`, null, a)).status, 204);
});
