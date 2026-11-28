// Graph model for PS-04 "Before It Breaks".
// Pure JS, no dependencies: runs in Node (backend, tests) and in the browser (frontend).

/** Risk levels, strongest first. R5 "weakest link" = the lowest rank on a path. */
export const RISK_RANK = { High: 3, Degraded: 2, Uncertain: 1 };
export const RISK_BY_RANK = { 3: 'High', 2: 'Degraded', 1: 'Uncertain' };

/**
 * Contract type broken by a change (R2). null = every contract type (Unavailable).
 * "Schema incompatible" maps to the Data contract: a schema is the shape of shared data.
 */
export const CHANGE_CONTRACT = {
  Unavailable: null,
  'API incompatible': 'API',
  'Event incompatible': 'Event',
  'Auth incompatible': 'Auth',
  'Data incompatible': 'Data',
  'Schema incompatible': 'Data',
};

export function contractForChange(changeType) {
  const key = String(changeType ?? '').trim();
  if (key in CHANGE_CONTRACT) return CHANGE_CONTRACT[key];
  // Fallback for unseen wording, e.g. "API breaking": match the contract name.
  const m = key.match(/\b(API|Event|Auth|Data|Schema)\b/i);
  if (m) return { api: 'API', event: 'Event', auth: 'Auth', data: 'Data', schema: 'Data' }[m[1].toLowerCase()];
  if (/unavailable|outage|down|remove|decommission/i.test(key)) return null;
  throw new Error(`Unknown change_type "${changeType}"`);
}

/**
 * R4: Hard + Confirmed/Observed = High; Unknown strength or Inferred evidence = Uncertain;
 * Soft + Confirmed/Observed = Degraded. Blank strength/evidence is treated as unknown.
 */
export function edgeRisk(dep) {
  const strength = dep.strength ?? 'Unknown';
  const evidence = dep.evidence ?? 'Inferred';
  if (strength === 'Unknown' || evidence === 'Inferred') return 'Uncertain';
  if (strength === 'Hard') return 'High';
  if (strength === 'Soft') return 'Degraded';
  return 'Uncertain';
}

const EVIDENCE_CONFIDENCE = { Confirmed: 0.95, Observed: 0.85, Inferred: 0.55 };

/** Summarise telemetry rows for one consumer -> provider pair. */
function summariseTelemetry(rows) {
  const statusCounts = {};
  let calls = 0;
  let failedCalls = 0;
  let latencySum = 0;
  let lastSeen = null;
  for (const r of rows) {
    const c = Number(r.calls) || 0;
    calls += c;
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
    if (r.status && r.status !== 'OK') failedCalls += c;
    latencySum += (Number(r.latency_ms) || 0) * c;
    if (r.timestamp && (!lastSeen || r.timestamp > lastSeen)) lastSeen = r.timestamp;
  }
  return {
    observations: rows.length,
    calls,
    statusCounts,
    errorRate: calls ? failedCalls / calls : 0,
    avgLatencyMs: calls ? Math.round(latencySum / calls) : null,
    lastSeen,
  };
}

/**
 * Confidence that an edge really carries the impact, 0..1.
 * Starts from documented evidence, is lowered for unknown strength, and is
 * raised or lowered by whether telemetry shows real traffic on the edge.
 * Confidence never changes the R4 risk label; it qualifies it.
 */
export function edgeConfidence(dep, telemetry, unstableThreshold = 0.85) {
  const notes = [];
  let conf = EVIDENCE_CONFIDENCE[dep.evidence] ?? 0.5;
  if (!dep.evidence) notes.push('evidence missing');
  if ((dep.strength ?? 'Unknown') === 'Unknown') {
    conf *= 0.6;
    notes.push('strength unknown');
  }
  if (telemetry && telemetry.calls > 0 && telemetry.observations >= 3) {
    conf = Math.min(0.99, conf + 0.05);
    notes.push(`traffic observed (${telemetry.calls} calls in ${telemetry.observations} samples)`);
  } else if (telemetry && telemetry.calls > 0) {
    notes.push(`sparse telemetry (${telemetry.observations} sample(s))`);
  } else {
    conf *= 0.75;
    notes.push('no telemetry for this edge');
  }
  if (telemetry && telemetry.calls > 0 && telemetry.errorRate >= unstableThreshold) {
    notes.push(`edge already unstable (${Math.round(telemetry.errorRate * 100)}% failed calls, worse than most of the fleet)`);
  }
  return { confidence: Math.round(conf * 1000) / 1000, notes };
}

/**
 * Build the model once per dataset; analyzeChange() reuses it.
 * dataset = { components, dependencies, telemetry } as produced by xlsx-to-json.
 */
export function buildModel(dataset) {
  const components = new Map(dataset.components.map((c) => [c.component_id, c]));

  const telemetryRows = new Map();
  for (const t of dataset.telemetry ?? []) {
    const key = `${t.consumer_id}->${t.provider_id}`;
    if (!telemetryRows.has(key)) telemetryRows.set(key, []);
    telemetryRows.get(key).push(t);
  }
  const telemetry = new Map([...telemetryRows].map(([k, rows]) => [k, summariseTelemetry(rows)]));

  // "Unstable" is relative to the fleet: the top quarter of edges by failed-call rate.
  const rates = [...telemetry.values()].map((t) => t.errorRate).sort((a, b) => a - b);
  const unstableThreshold = rates.length ? rates[Math.floor(rates.length * 0.75)] : 1;

  const edges = dataset.dependencies.map((d) => {
    const tel = telemetry.get(`${d.consumer_id}->${d.provider_id}`) ?? null;
    const risk = edgeRisk(d);
    const { confidence, notes } = edgeConfidence(d, tel, unstableThreshold);
    return { ...d, risk, rank: RISK_RANK[risk], confidence, notes, telemetry: tel };
  });

  // R1: consumer relies on provider, so impact flows provider -> consumer.
  // consumersOf(provider) is the reversed adjacency list used for traversal.
  const consumersOf = new Map();
  const providersOf = new Map();
  for (const e of edges) {
    if (!consumersOf.has(e.provider_id)) consumersOf.set(e.provider_id, []);
    consumersOf.get(e.provider_id).push(e);
    if (!providersOf.has(e.consumer_id)) providersOf.set(e.consumer_id, []);
    providersOf.get(e.consumer_id).push(e);
  }

  // Telemetry pairs with no documented dependency: hidden coupling worth flagging.
  const documented = new Set(edges.map((e) => `${e.consumer_id}->${e.provider_id}`));
  const undocumented = [...telemetry.keys()].filter((k) => !documented.has(k));

  return { components, edges, consumersOf, providersOf, telemetry, undocumented, unstableThreshold };
}
