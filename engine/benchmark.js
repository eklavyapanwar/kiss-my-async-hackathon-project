// Rule-conformance benchmark for the impact engine.
// The dataset ships no expected answers, so we score the engine against an independent
// brute-force oracle that enumerates every simple path (no shortcuts, no shared code with
// the engine's search) plus invariant checks taken straight from the Rules sheet.
import { RISK_RANK, contractForChange } from './model.js';
import { analyzeChange } from './impact.js';

const PATH_LIMIT = 200000; // safety valve for the brute-force oracle

/** Brute force: walk every simple path from the root, applying R2/R3/R4/R5 literally. */
export function oracle(model, change) {
  const rootId = change.component_id;
  const scope = contractForChange(change.change_type);
  const bestRank = new Map();
  const direct = new Set();
  let paths = 0;

  const onPath = new Set([rootId]);
  const walk = (node, minRank, depth) => {
    for (const e of model.consumersOf.get(node) ?? []) {
      if (depth === 0 && scope !== null && e.contract_type !== scope) continue; // R2
      const next = e.consumer_id;
      if (onPath.has(next)) continue; // R5: cycles terminate
      if (++paths > PATH_LIMIT) throw new Error('oracle path limit reached');
      const rank = Math.min(minRank, RISK_RANK[e.risk]); // weakest link
      if (depth === 0) direct.add(next);
      if (rank > (bestRank.get(next) ?? 0)) bestRank.set(next, rank); // strongest path wins
      onPath.add(next);
      walk(next, rank, depth + 1); // R3: any contract after the first hop
      onPath.delete(next);
    }
  };
  walk(rootId, RISK_RANK.High, 0);
  return { bestRank, direct, paths };
}

function check(name, ok, detail = '') {
  return { name, ok: Boolean(ok), detail: ok ? '' : detail };
}

/** Score one change. Returns the engine result, checks, and pass/fail. */
export function benchmarkChange(model, change, { timeBudgetMs = 50 } = {}) {
  const t0 = (globalThis.performance ?? Date).now();
  const result = analyzeChange(model, change);
  const ms = (globalThis.performance ?? Date).now() - t0;
  const truth = oracle(model, change);
  const scope = contractForChange(change.change_type);
  const edgeById = new Map(model.edges.map((e) => [e.edge_id, e]));

  const got = new Map(result.affected.map((a) => [a.component_id, a]));
  const missing = [...truth.bestRank.keys()].filter((id) => !got.has(id));
  const extra = [...got.keys()].filter((id) => !truth.bestRank.has(id));
  const wrongRisk = result.affected
    .filter((a) => truth.bestRank.has(a.component_id) && RISK_RANK[a.risk] !== truth.bestRank.get(a.component_id))
    .map((a) => `${a.component_id}: got ${a.risk}`);
  const wrongRelation = result.affected
    .filter((a) => (a.relation === 'direct') !== truth.direct.has(a.component_id))
    .map((a) => `${a.component_id}: got ${a.relation}`);

  const badPaths = [];
  for (const a of result.affected) {
    const nodes = a.path;
    const unique = new Set(nodes).size === nodes.length;
    const chainOk = a.edges.every((e, i) => {
      const real = edgeById.get(e.edge_id);
      return real && real.provider_id === nodes[i] && real.consumer_id === nodes[i + 1];
    });
    const firstOk = scope === null || a.edges[0]?.contract_type === scope;
    const pathRank = Math.min(...a.edges.map((e) => RISK_RANK[edgeById.get(e.edge_id).risk]));
    if (!unique || !chainOk || !firstOk || pathRank !== RISK_RANK[a.risk] || nodes[0] !== change.component_id) {
      badPaths.push(a.component_id);
    }
  }

  const explained = result.affected.every((a) => a.reason && a.mitigations.length > 0);
  const uncertainFlagged = result.affected
    .filter((a) => a.risk === 'Uncertain')
    .every((a) => /incomplete|unknown|inferred/i.test(a.reason));
  const notAffectedOk = result.notAffected.every((n) => !truth.bestRank.has(n.component_id));

  const checks = [
    check('affected set matches oracle', !missing.length && !extra.length, `missing [${missing}] extra [${extra}]`),
    check('risk labels match oracle (R4/R5)', !wrongRisk.length, wrongRisk.join(', ')),
    check('direct vs indirect correct', !wrongRelation.length, wrongRelation.join(', ')),
    check('root is High and not listed as affected (R5)', result.root.risk === 'High' && !got.has(change.component_id)),
    check('every path is real, simple, and its weakest link equals its label', !badPaths.length, `bad: ${badPaths}`),
    check('first hop honours contract scope (R2)', result.affected.every((a) => scope === null || a.relation !== 'direct' || (model.consumersOf.get(change.component_id) ?? []).some((e) => e.consumer_id === a.component_id && e.contract_type === scope))),
    check('every affected component has a reason and mitigation', explained),
    check('uncertain results say why', uncertainFlagged),
    check('excluded consumers are truly unaffected', notAffectedOk),
    check(`finishes within ${timeBudgetMs} ms (cycles terminate)`, ms < timeBudgetMs, `${ms.toFixed(2)} ms`),
  ];

  return {
    change_id: change.change_id,
    component_id: change.component_id,
    change_type: change.change_type,
    pass: checks.every((c) => c.ok),
    checks,
    affected: result.affected.length,
    byRisk: result.summary.byRisk,
    direct: result.summary.direct,
    indirect: result.summary.indirect,
    cycles: result.cycles.length,
    overallRisk: result.summary.overallRisk,
    oraclePaths: truth.paths,
    ms: Math.round(ms * 100) / 100,
  };
}

/** Run every change and summarise. */
export function runBenchmark(model, changes, opts) {
  const rows = changes.map((c) => benchmarkChange(model, c, opts));
  const passed = rows.filter((r) => r.pass).length;
  const totalChecks = rows.reduce((s, r) => s + r.checks.length, 0);
  const passedChecks = rows.reduce((s, r) => s + r.checks.filter((c) => c.ok).length, 0);
  return {
    changes: rows.length,
    passed,
    passRate: rows.length ? Math.round((passed / rows.length) * 1000) / 10 : 0,
    checks: { total: totalChecks, passed: passedChecks },
    avgMs: Math.round((rows.reduce((s, r) => s + r.ms, 0) / Math.max(1, rows.length)) * 100) / 100,
    maxMs: Math.max(0, ...rows.map((r) => r.ms)),
    rows,
  };
}
