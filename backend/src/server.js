// PS-04 impact API. Zero runtime dependencies: Node's built-in http module.
// Start: cd backend && npm start   (PORT defaults to 4000, DATA_PATH to ../data/ps04.json)
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildModel, analyzeChange, runBenchmark } from '../../engine/index.js';
import { createAuth } from './auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = process.env.DATA_PATH ?? path.resolve(here, '../../data/ps04.json');
const PORT = Number(process.env.PORT ?? 4000);

// Every /api route needs a signed-in user, except health and login. Batch runs and user
// management are admin only; viewers can read the graph and analyse single changes.
export function createApp(dataset, { auth = createAuth() } = {}) {
  const model = buildModel(dataset);
  const changesById = new Map(dataset.changes.map((c) => [c.change_id, c]));

  const graph = {
    components: dataset.components,
    edges: model.edges,
    rules: dataset.rules,
  };

  const PUBLIC = 'public';
  const USER = 'user';
  const ADMIN = 'admin';
  const AUDIT_ACTIONS = new Set(['analysis.view', 'batch.run', 'export', 'logout']);

  const routes = [
    ['GET', /^\/api\/health$/, PUBLIC, () => [200, { ok: true, auth: true, components: model.components.size, edges: model.edges.length }]],
    ['POST', /^\/api\/auth\/login$/, PUBLIC, (_req, _m, body) => {
      const r = auth.login(body?.username, body?.password);
      return r.error ? [r.status, { error: r.error }] : [200, r.body];
    }],
    ['GET', /^\/api\/auth\/me$/, USER, (_req, _m, _b, user) => [200, auth.publicUser(user)]],
    // The app reports a few actions (viewed an analysis, ran a batch, exported, signed out) for the audit log.
    ['POST', /^\/api\/audit$/, USER, (_req, _m, body, user) => {
      if (!AUDIT_ACTIONS.has(body?.action)) return [400, { error: `action must be one of: ${[...AUDIT_ACTIONS].join(', ')}` }];
      auth.log(user.username, body.action, body.detail ?? '');
      return [204, null];
    }],
    ['GET', /^\/api\/admin\/users$/, ADMIN, () => [200, auth.listUsers()]],
    ['POST', /^\/api\/admin\/users$/, ADMIN, (_req, _m, body, user) => {
      const r = auth.createUser(user, body ?? {});
      return r.error ? [r.status, { error: r.error }] : [r.status, r.body];
    }],
    ['PATCH', /^\/api\/admin\/users\/([a-z0-9._-]+)$/, ADMIN, (_req, [name], body, user) => {
      const r = auth.updateUser(user, name, body ?? {});
      return r.error ? [r.status, { error: r.error }] : [r.status, r.body];
    }],
    ['DELETE', /^\/api\/admin\/users\/([a-z0-9._-]+)$/, ADMIN, (_req, [name], _b, user) => {
      const r = auth.deleteUser(user, name);
      return r.error ? [r.status, { error: r.error }] : [204, null];
    }],
    ['POST', /^\/api\/auth\/password$/, USER, (_req, _m, body, user) => {
      const r = auth.changeOwnPassword(user, body ?? {});
      return r.error ? [r.status, { error: r.error }] : [200, r.body];
    }],
    ['GET', /^\/api\/admin\/audit$/, ADMIN, () => [200, auth.auditLog(500)]],
    ['GET', /^\/api\/admin\/system$/, ADMIN, () => [200, {
      policy: auth.policy,
      ephemeralSecret: auth.ephemeralSecret,
      uptimeSeconds: Math.round(process.uptime()),
      node: process.version,
      dataset: { components: model.components.size, edges: model.edges.length, changes: dataset.changes.length, telemetry: dataset.telemetry?.length ?? 0 },
    }]],
    ['GET', /^\/api\/graph$/, USER, () => [200, graph]],
    ['GET', /^\/api\/changes$/, USER, () => [200, dataset.changes]],
    ['GET', /^\/api\/impact\/([A-Za-z0-9_-]+)$/, USER, (_req, [id]) => {
      const change = changesById.get(id);
      if (!change) return [404, { error: `Unknown change_id "${id}"` }];
      return [200, analyzeChange(model, change)];
    }],
    // Ad-hoc or unseen change: { component_id, change_type, urgency?, change_id?, description? }
    ['POST', /^\/api\/impact$/, USER, (_req, _m, body) => {
      if (!body?.component_id || !body?.change_type) {
        return [400, { error: 'Body needs component_id and change_type' }];
      }
      return [200, analyzeChange(model, body)];
    }],
    // Batch: { changes: [ ... ] } -> results in the same order, for judges' unseen sets.
    ['POST', /^\/api\/impact\/batch$/, ADMIN, (_req, _m, body, user) => {
      if (!Array.isArray(body?.changes)) return [400, { error: 'Body needs a changes array' }];
      auth.log(user.username, 'batch.run', `${body.changes.length} change(s) via API`);
      return [200, body.changes.map((c) => {
        try { return analyzeChange(model, c); } catch (err) { return { change: c, error: err.message }; }
      })];
    }],
    ['GET', /^\/api\/benchmark$/, USER, () => [200, runBenchmark(model, dataset.changes)]],
  ];

  return async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }

    const url = new URL(req.url, 'http://localhost');
    const send = (status, payload) => {
      if (payload === null) { res.writeHead(status).end(); return; }
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(payload));
    };
    try {
      for (const [method, pattern, access, fn] of routes) {
        const m = url.pathname.match(pattern);
        if (!m || method !== req.method) continue;
        let user = null;
        if (access !== PUBLIC) {
          const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
          user = auth.verifyToken(token);
          if (!user) return send(401, { error: 'Sign in first (missing or expired token).' });
          if (access === ADMIN && user.role !== 'admin') {
            auth.log(user.username, 'access.denied', `${req.method} ${url.pathname}`, false);
            return send(403, { error: 'Admins only.' });
          }
        }
        let body = null;
        if (req.method === 'POST' || req.method === 'PATCH') {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk;
            if (raw.length > 1e6) return send(413, { error: 'Body too large' });
          }
          try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: 'Invalid JSON' }); }
        }
        const [status, payload] = fn(req, m.slice(1), body, user);
        return send(status, payload);
      }
      send(404, { error: `No route for ${req.method} ${url.pathname}` });
    } catch (err) {
      send(400, { error: err.message });
    }
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dataset = JSON.parse(readFileSync(DATA_PATH, 'utf8'));
  const auth = createAuth();
  if (auth.ephemeralSecret) console.warn('AUTH_SECRET not set: using a random signing key, so sessions end when the server restarts.');
  http.createServer(createApp(dataset, { auth })).listen(PORT, () => {
    console.log(`Impact API on http://localhost:${PORT}  (data: ${path.relative(process.cwd(), DATA_PATH)})`);
  });
}
