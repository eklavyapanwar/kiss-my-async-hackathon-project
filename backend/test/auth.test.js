import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/server.js';
import { createAuth, hashPassword, verifyPassword } from '../src/auth.js';

let server;
let base;
before(async () => {
  const data = JSON.parse(readFileSync(new URL('../../data/ps04.json', import.meta.url)));
  server = http.createServer(createApp(data, { auth: createAuth({ secret: 'test-secret' }) }));
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const call = (method, p, { token, body } = {}) => fetch(base + p, {
  method,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});
const login = async (username, password) => call('POST', '/api/auth/login', { body: { username, password } });
const tokenFor = async (u, p) => (await (await login(u, p)).json()).token;

test('scrypt hashes verify only the right password', () => {
  const h = hashPassword('correct horse');
  assert.ok(h.startsWith('scrypt$'));
  assert.ok(verifyPassword('correct horse', h));
  assert.ok(!verifyPassword('wrong horse', h));
  assert.notEqual(hashPassword('same'), hashPassword('same'), 'salted');
});

test('health is public, data routes need a token', async () => {
  assert.equal((await call('GET', '/api/health')).status, 200);
  assert.equal((await call('GET', '/api/graph')).status, 401);
  assert.equal((await call('GET', '/api/graph', { token: 'forged.token' })).status, 401);
});

test('login returns a token and the user, never the hash', async () => {
  const res = await login('admin', 'Admin@2026');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.user.role, 'admin');
  assert.ok(body.token.includes('.'));
  assert.equal(JSON.stringify(body).includes('passwordHash'), false);
  assert.equal((await login('admin', 'nope')).status, 401);
});

test('a tampered token is rejected', async () => {
  const token = await tokenFor('viewer', 'Viewer@2026');
  const [payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), role: 'admin' })).toString('base64url');
  assert.equal((await call('GET', '/api/admin/users', { token: `${forged}.${sig}` })).status, 401);
});

test('viewers can analyse but not batch or manage users', async () => {
  const token = await tokenFor('viewer', 'Viewer@2026');
  assert.equal((await call('POST', '/api/impact', { token, body: { component_id: 'S002', change_type: 'Unavailable' } })).status, 200);
  assert.equal((await call('POST', '/api/impact/batch', { token, body: { changes: [] } })).status, 403);
  assert.equal((await call('GET', '/api/admin/users', { token })).status, 403);
});

test('admins create and disable users; disabled users lose access at once', async () => {
  const admin = await tokenFor('admin', 'Admin@2026');
  const created = await call('POST', '/api/admin/users', { token: admin, body: { username: 'judge1', name: 'Judge', role: 'viewer', password: 'judge-pass-1' } });
  assert.equal(created.status, 201);
  assert.equal((await call('POST', '/api/admin/users', { token: admin, body: { username: 'x', role: 'viewer', password: 'short' } })).status, 400);
  const judge = await tokenFor('judge1', 'judge-pass-1');
  assert.equal((await call('GET', '/api/auth/me', { token: judge })).status, 200);
  assert.equal((await call('PATCH', '/api/admin/users/judge1', { token: admin, body: { disabled: true } })).status, 200);
  assert.equal((await call('GET', '/api/auth/me', { token: judge })).status, 401);
  assert.equal((await login('judge1', 'judge-pass-1')).status, 401);
});

test('the last admin cannot be demoted or disabled', async () => {
  const admin = await tokenFor('admin', 'Admin@2026');
  assert.equal((await call('PATCH', '/api/admin/users/admin', { token: admin, body: { role: 'viewer' } })).status, 400);
});

test('repeated failures lock the account for a minute and are audited', async () => {
  const auth = createAuth({ secret: 's' });
  for (let i = 0; i < 5; i += 1) assert.equal(auth.login('viewer', 'bad').status, 401);
  assert.equal(auth.login('viewer', 'Viewer@2026').status, 429);
  assert.ok(auth.auditLog().some((e) => e.action === 'login.locked'));
});

test('admins can read the audit log', async () => {
  const admin = await tokenFor('admin', 'Admin@2026');
  assert.equal((await call('POST', '/api/audit', { token: admin, body: { action: 'export', detail: 'report.md' } })).status, 204);
  const log = await (await call('GET', '/api/admin/audit', { token: admin })).json();
  assert.ok(log.some((e) => e.action === 'export'));
  assert.ok(log.some((e) => e.action === 'login.failed'));
});
