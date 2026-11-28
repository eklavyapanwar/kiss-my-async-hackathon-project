// PS-04 impact API. Zero runtime dependencies: Node's built-in http module.
// Start: cd backend && npm start   (PORT defaults to 4000, DATA_PATH to ../data/ps04.json)
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildModel, analyzeChange, runBenchmark } from '../../engine/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = process.env.DATA_PATH ?? path.resolve(here, '../../data/ps04.json');
const PORT = Number(process.env.PORT ?? 4000);

export function createApp(dataset) {
  const model = buildModel(dataset);
  const changesById = new Map(dataset.changes.map((c) => [c.change_id, c]));

  const graph = {
    components: dataset.components,
    edges: model.edges,
    rules: dataset.rules,
  };

  const routes = [
    ['GET', /^\/api\/health$/, () => [200, { ok: true, components: model.components.size, edges: model.edges.length }]],
    ['GET', /^\/api\/graph$/, () => [200, graph]],
    ['GET', /^\/api\/changes$/, () => [200, dataset.changes]],
    ['GET', /^\/api\/impact\/([A-Za-z0-9_-]+)$/, (_req, [id]) => {
      const change = changesById.get(id);
      if (!change) return [404, { error: `Unknown change_id "${id}"` }];
      return [200, analyzeChange(model, change)];
    }],
    // Ad-hoc or unseen change: { component_id, change_type, urgency?, change_id?, description? }
    ['POST', /^\/api\/impact$/, (_req, _m, body) => {
      if (!body?.component_id || !body?.change_type) {
        return [400, { error: 'Body needs component_id and change_type' }];
      }
      return [200, analyzeChange(model, body)];
    }],
    // Batch: { changes: [ ... ] } -> results in the same order, for judges' unseen sets.
    ['POST', /^\/api\/impact\/batch$/, (_req, _m, body) => {
      if (!Array.isArray(body?.changes)) return [400, { error: 'Body needs a changes array' }];
      return [200, body.changes.map((c) => {
        try { return analyzeChange(model, c); } catch (err) { return { change: c, error: err.message }; }
      })];
    }],
    ['GET', /^\/api\/benchmark$/, () => [200, runBenchmark(model, dataset.changes)]],
  ];

  return async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }

    const url = new URL(req.url, 'http://localhost');
    const send = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    try {
      for (const [method, pattern, fn] of routes) {
        const m = url.pathname.match(pattern);
        if (!m || method !== req.method) continue;
        let body = null;
        if (req.method === 'POST') {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk;
            if (raw.length > 1e6) return send(413, { error: 'Body too large' });
          }
          try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: 'Invalid JSON' }); }
        }
        const [status, payload] = fn(req, m.slice(1), body);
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
  http.createServer(createApp(dataset)).listen(PORT, () => {
    console.log(`Impact API on http://localhost:${PORT}  (data: ${path.relative(process.cwd(), DATA_PATH)})`);
  });
}
