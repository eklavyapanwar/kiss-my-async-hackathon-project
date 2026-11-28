import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/server.js';
import { createAuth } from '../src/auth.js';

let server;
let base;
let token;
before(async () => {
  const data = JSON.parse(readFileSync(new URL('../../data/ps04.json', import.meta.url)));
  server = http.createServer(createApp(data, { auth: createAuth({ secret: 'test-secret' }) }));
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'Admin@2026' }) });
  token = (await res.json()).token;
});
after(() => server.close());

const authed = (init = {}) => ({ ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
const get = (p) => fetch(base + p, authed());
const post = (p, body) => fetch(base + p, authed({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));

test('GET /api/impact/:changeId analyses a practice change', async () => {
  const res = await get('/api/impact/CH009');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.change.component_id, 'S006');
  assert.ok(body.affected.length > 0);
  assert.ok(body.mitigationPlan.length > 0);
});

test('POST /api/impact handles an unseen change', async () => {
  const res = await post('/api/impact', { component_id: 'S002', change_type: 'Unavailable', urgency: 'Emergency' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).contractScope, 'ALL');
});

test('POST /api/impact/batch keeps order and reports bad rows', async () => {
  const res = await post('/api/impact/batch', { changes: [
    { component_id: 'S006', change_type: 'Event incompatible' },
    { component_id: 'NOPE', change_type: 'Unavailable' },
  ] });
  const body = await res.json();
  assert.equal(body.length, 2);
  assert.equal(body[0].change.component_id, 'S006');
  assert.match(body[1].error, /Unknown component/);
});

test('bad input returns 4xx, not a crash', async () => {
  assert.equal((await get('/api/impact/CH999')).status, 404);
  assert.equal((await post('/api/impact', { component_id: 'S001' })).status, 400);
  assert.equal((await post('/api/impact', { component_id: 'S001', change_type: 'Gibberish' })).status, 400);
});

test('GET /api/benchmark reports the pass rate', async () => {
  const body = await (await get('/api/benchmark')).json();
  assert.equal(body.changes, 36);
  assert.equal(body.passed, 36);
});
