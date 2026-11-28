// Change impact analysis for PS-04 "Before It Breaks".
// Implements the dataset Rules sheet:
//   R1 impact flows provider -> consumer (we walk the reversed dependency graph)
//   R2 Unavailable breaks every first-hop contract; "<X> incompatible" breaks only contract X
//   R3 after the first hop every contract type is exposed
//   R4 edge risk: Hard+Confirmed/Observed = High, Unknown or Inferred = Uncertain, Soft+Confirmed/Observed = Degraded
//   R5 path risk = weakest link; a component takes its strongest path; the changed root is High;
//      cycles must terminate (every search below keeps a visited set)
//   R6 results are simulated risk exposure, not outage predictions
import { RISK_RANK, RISK_BY_RANK, contractForChange } from './model.js';
import { mitigationsFor, mitigationPlan } from './mitigation.js';

const LEVELS = [3, 2, 1]; // High, Degraded, Uncertain
const TIER_WEIGHT = { 'Tier 0': 3, 'Tier 1': 2, 'Tier 2': 1 };

export function confidenceLabel(c) {
  if (c >= 0.75) return 'high';
  if (c >= 0.5) return 'medium';
  return 'low';
}

/** Edges leaving `fromId` that the change can travel along (R2 on the first hop, R3 after). */
function traversable(model, fromId, rootId, scope) {
  const out = model.consumersOf.get(fromId) ?? [];
  if (fromId !== rootId || scope === null) return out;
  return out.filter((e) => e.contract_type === scope);
}

/** Plain BFS with a visited set: reachable set and minimum hop count. Terminates on cycles. */
function bfs(model, rootId, scope) {
  const hops = new Map([[rootId, 0]]);
  const queue = [rootId];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    for (const e of traversable(model, n, rootId, scope)) {
      if (hops.has(e.consumer_id)) continue; // visited: cycle or already reached
      hops.set(e.consumer_id, hops.get(n) + 1);
      queue.push(e.consumer_id);
    }
  }
  return hops;
}

/**
 * Best path to every node using only edges with rank >= minRank.
 * "Best" = highest product of edge confidences, then fewest hops (Dijkstra on -log confidence).
 * Running it for High, then Degraded, then Uncertain gives R5 exactly: the first level that
 * reaches a node is its strongest weakest-link risk, and the path found is the most credible
 * path at that risk level.
 */
function bestPaths(model, rootId, scope, minRank) {
  const best = new Map([[rootId, { conf: 1, hops: 0, edges: [] }]]);
  const done = new Set();
  for (;;) {
    let pick = null;
    for (const [id, lab] of best) {
      if (done.has(id)) continue;
      if (!pick || lab.conf > pick[1].conf || (lab.conf === pick[1].conf && lab.hops < pick[1].hops)) pick = [id, lab];
    }
    if (!pick) break;
    const [n, lab] = pick;
    done.add(n);
    for (const e of traversable(model, n, rootId, scope)) {
      if (e.rank < minRank || done.has(e.consumer_id) || e.consumer_id === rootId) continue;
      const cand = { conf: lab.conf * e.confidence, hops: lab.hops + 1, edges: [...lab.edges, e] };
      const cur = best.get(e.consumer_id);
      if (!cur || cand.conf > cur.conf || (cand.conf === cur.conf && cand.hops < cur.hops)) {
        best.set(e.consumer_id, cand);
      }
    }
  }
  best.delete(rootId);
  return best;
}

/** Tarjan SCC over the impacted subgraph; returns cycles that the traversal had to cut. */
function findCycles(model, nodes, rootId, scope) {
  const index = new Map();
  const low = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];
  let counter = 0;
  const next = (n) => traversable(model, n, rootId, scope).map((e) => e.consumer_id).filter((c) => nodes.has(c));

  // Iterative Tarjan so deep graphs cannot overflow the call stack.
  for (const start of nodes) {
    if (index.has(start)) continue;
    const work = [[start, 0]];
    index.set(start, counter); low.set(start, counter); counter++;
    stack.push(start); onStack.add(start);
    while (work.length) {
      const frame = work[work.length - 1];
      const [v] = frame;
      const succ = next(v);
      if (frame[1] < succ.length) {
        const w = succ[frame[1]++];
        if (!index.has(w)) {
          index.set(w, counter); low.set(w, counter); counter++;
          stack.push(w); onStack.add(w);
          work.push([w, 0]);
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), index.get(w)));
        }
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1][0];
        low.set(parent, Math.min(low.get(parent), low.get(v)));
      }
      if (low.get(v) === index.get(v)) {
        const comp = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
        const selfLoop = comp.length === 1 && next(v).includes(v);
        if (comp.length > 1 || selfLoop) sccs.push(comp.sort());
      }
    }
  }

  // One concrete loop per strongly connected group, for the explanation.
  return sccs.map((members) => {
    const inScc = new Set(members);
    const startNode = members[0];
    const seen = new Map([[startNode, null]]);
    const queue = [startNode];
    let loop = null;
    for (let i = 0; i < queue.length && !loop; i++) {
      for (const c of next(queue[i])) {
        if (!inScc.has(c)) continue;
        if (c === startNode) {
          const path = [];
          for (let x = queue[i]; x !== null; x = seen.get(x)) path.unshift(x);
          loop = [...path, startNode];
          break;
        }
        if (!seen.has(c)) { seen.set(c, queue[i]); queue.push(c); }
      }
    }
    return { members, example: loop, note: `Cycle of ${members.length} component(s); traversal visits each once and stops.` };
  });
}

function describeEdge(e) {
  return `${e.edge_id} ${e.provider_id}->${e.consumer_id} (${e.contract_type}, ${e.strength ?? 'Unknown'}/${e.evidence ?? 'unknown evidence'} = ${e.risk})`;
}

function buildReason({ id, risk, relation, edges, directEdges, scope, rootId, model }) {
  const parts = [];
  const weakest = edges.reduce((a, b) => (b.rank < a.rank ? b : a));
  if (relation === 'direct') {
    const via = directEdges.map((e) => `${e.contract_type} contract ${e.edge_id} (${e.strength ?? 'Unknown'}/${e.evidence ?? '?'})`).join(', ');
    parts.push(`Directly consumes ${rootId} via ${via}.`);
    if (edges.length > 1) parts.push(`A stronger indirect path also reaches it: ${pathText(edges)}.`);
  } else {
    parts.push(`Indirectly exposed through ${edges.length - 1} intermediate component(s): ${pathText(edges)}.`);
    const skipped = (model.consumersOf.get(rootId) ?? []).filter((e) => e.consumer_id === id && scope && e.contract_type !== scope);
    if (skipped.length) parts.push(`Its direct ${skipped.map((e) => e.contract_type).join('/')} link to ${rootId} is not broken by this change (R2), but R3 exposes it downstream.`);
  }
  parts.push(`Weakest link is ${describeEdge(weakest)}, so risk is ${risk} (R5).`);
  if (risk === 'Uncertain') parts.push('Evidence is incomplete (unknown strength or inferred link); confirm with the owning team before relying on this.');
  return parts.join(' ');
}

function pathText(edges) {
  return [edges[0].provider_id, ...edges.map((e) => e.consumer_id)].join(' -> ');
}

/**
 * Analyse one change.
 * change = { component_id, change_type, change_id?, urgency?, description? }
 */
export function analyzeChange(model, change) {
  const started = (globalThis.performance ?? Date).now();
  const rootId = change.component_id;
  const root = model.components.get(rootId);
  if (!root) throw new Error(`Unknown component_id "${rootId}"`);
  const scope = contractForChange(change.change_type);

  const hops = bfs(model, rootId, scope);

  // Strongest risk per node (R5) plus the most credible path at that risk.
  const chosen = new Map();
  for (const level of LEVELS) {
    for (const [id, lab] of bestPaths(model, rootId, scope, level)) {
      if (!chosen.has(id)) chosen.set(id, { ...lab, rank: level });
    }
  }

  const directByConsumer = new Map();
  for (const e of traversable(model, rootId, rootId, scope)) {
    if (!directByConsumer.has(e.consumer_id)) directByConsumer.set(e.consumer_id, []);
    directByConsumer.get(e.consumer_id).push(e);
  }

  const affected = [];
  for (const [id, lab] of chosen) {
    const c = model.components.get(id) ?? { component_id: id };
    const risk = RISK_BY_RANK[lab.rank];
    const directEdges = directByConsumer.get(id) ?? [];
    const relation = directEdges.length ? 'direct' : 'indirect';
    const confidence = Math.round(lab.conf * 1000) / 1000;
    const telemetryNotes = [...new Set(lab.edges.flatMap((e) => e.notes.filter((n) => !n.startsWith('traffic observed')).map((n) => `${e.edge_id}: ${n}`)))];
    const item = {
      component_id: id,
      name: c.name,
      domain: c.domain,
      type: c.type,
      criticality: c.criticality,
      owner: c.owner,
      risk,
      relation,
      hops: hops.get(id),
      pathHops: lab.edges.length,
      path: [rootId, ...lab.edges.map((e) => e.consumer_id)],
      edges: lab.edges.map((e) => ({
        edge_id: e.edge_id, provider_id: e.provider_id, consumer_id: e.consumer_id,
        contract_type: e.contract_type, strength: e.strength, evidence: e.evidence,
        risk: e.risk, confidence: e.confidence,
      })),
      weakestLink: lab.edges.reduce((a, b) => (b.rank < a.rank ? b : a)).edge_id,
      confidence,
      confidenceLabel: confidenceLabel(confidence),
      telemetryNotes,
      reason: buildReason({ id, risk, relation, edges: lab.edges, directEdges, scope, rootId, model }),
    };
    item.mitigations = mitigationsFor(item, change, scope);
    affected.push(item);
  }

  affected.sort((a, b) =>
    RISK_RANK[b.risk] - RISK_RANK[a.risk]
    || (a.relation === 'direct' ? 0 : 1) - (b.relation === 'direct' ? 0 : 1)
    || (TIER_WEIGHT[b.criticality] ?? 0) - (TIER_WEIGHT[a.criticality] ?? 0)
    || a.hops - b.hops
    || a.component_id.localeCompare(b.component_id));

  // Direct consumers on a contract this change does not break, and not reached any other way.
  const notAffected = (model.consumersOf.get(rootId) ?? [])
    .filter((e) => !chosen.has(e.consumer_id) && e.consumer_id !== rootId)
    .map((e) => ({
      component_id: e.consumer_id,
      edge_id: e.edge_id,
      contract_type: e.contract_type,
      reason: `Depends on ${rootId} only via ${e.contract_type}; this ${change.change_type} change breaks ${scope} contracts only (R2).`,
    }));

  const cycles = findCycles(model, new Set([rootId, ...chosen.keys()]), rootId, scope);

  const byRisk = { High: 0, Degraded: 0, Uncertain: 0 };
  for (const a of affected) byRisk[a.risk]++;
  const owners = {};
  for (const a of affected) (owners[a.owner ?? 'Unknown'] ??= []).push(a.component_id);
  const score = affected.reduce((s, a) => s + RISK_RANK[a.risk] * (TIER_WEIGHT[a.criticality] ?? 1) * a.confidence, 0);
  const tier0High = affected.filter((a) => a.risk === 'High' && a.criticality === 'Tier 0').length;
  const overall = tier0High > 0 || byRisk.High >= 5 ? 'Critical'
    : byRisk.High > 0 ? 'High'
    : byRisk.Degraded > 0 ? 'Medium'
    : affected.length ? 'Low (uncertain)' : 'None';

  const result = {
    change: {
      change_id: change.change_id ?? null,
      component_id: rootId,
      change_type: change.change_type,
      urgency: change.urgency ?? null,
      description: change.description ?? null,
    },
    root: { ...root, risk: 'High', note: 'Changed component is High by definition (R5).' },
    contractScope: scope ?? 'ALL',
    summary: {
      overallRisk: overall,
      affectedCount: affected.length,
      direct: affected.filter((a) => a.relation === 'direct').length,
      indirect: affected.filter((a) => a.relation === 'indirect').length,
      byRisk,
      tier0Affected: affected.filter((a) => a.criticality === 'Tier 0').length,
      tier0High,
      blastRadiusPct: Math.round((affected.length / Math.max(1, model.components.size - 1)) * 1000) / 10,
      exposureScore: Math.round(score * 10) / 10,
      maxDepth: affected.reduce((m, a) => Math.max(m, a.hops), 0),
      cyclesDetected: cycles.length,
      ownersToNotify: owners,
    },
    affected,
    notAffected,
    cycles,
    mitigationPlan: [],
    disclaimer: 'Simulated risk exposure from documented dependencies and telemetry, not a real outage prediction (R6).',
  };
  result.mitigationPlan = mitigationPlan(result, change);
  result.elapsedMs = Math.round(((globalThis.performance ?? Date).now() - started) * 100) / 100;
  return result;
}
