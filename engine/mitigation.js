// Mitigation advice for PS-04. Rule based, so every suggestion can be traced to a cause.

const BY_CONTRACT = {
  API: 'Keep the old API version live (versioned route or adapter) until this consumer migrates; add a contract test.',
  Event: 'Dual-publish old and new event schemas, or add a translator on the topic, until this consumer is upgraded.',
  Auth: 'Run old and new token/claim formats side by side for a grace window; pre-issue credentials to this consumer.',
  Data: 'Use an expand-and-contract migration: add new fields first, backfill, and drop old fields only after readers move.',
};

const BY_CHANGE_UNAVAILABLE = 'Add a circuit breaker with a cached or degraded fallback, and schedule the outage in a low-traffic window.';

/** Suggestions for one affected component. */
export function mitigationsFor(item, change, scope) {
  const out = [];
  const firstEdge = item.edges[0];
  if (scope === null) out.push(BY_CHANGE_UNAVAILABLE);
  else if (BY_CONTRACT[scope]) out.push(BY_CONTRACT[scope]);

  if (item.relation === 'indirect') {
    const hop = item.edges[1];
    if (hop) out.push(`Contain it at ${hop.provider_id}: if ${hop.provider_id} degrades gracefully, ${item.component_id} is shielded.`);
  }
  if (item.risk === 'High' && item.criticality === 'Tier 0') {
    out.push(`Tier 0 at High risk: get sign-off from ${item.owner ?? 'the owner'} and canary the change behind a feature flag with a tested rollback.`);
  } else if (item.risk === 'High') {
    out.push(`Notify ${item.owner ?? 'the owner'} before rollout and watch error rate on ${item.edges.map((e) => e.edge_id).join(', ')}.`);
  }
  if (item.risk === 'Uncertain' || item.confidenceLabel === 'low') {
    const weak = item.edges.find((e) => e.edge_id === item.weakestLink) ?? firstEdge;
    out.push(`Verify dependency ${weak.edge_id} (${weak.provider_id}->${weak.consumer_id}) with tracing or the owning team; evidence is ${weak.evidence ?? 'missing'}, strength ${weak.strength ?? 'unknown'}.`);
  }
  if (item.telemetryNotes.some((n) => n.includes('already unstable'))) {
    out.push('Telemetry already shows timeouts/retries on this path; fix or add retries with backoff before adding more change.');
  }
  return out;
}

/** Ordered rollout plan for the whole change. */
export function mitigationPlan(result, change) {
  const { summary, affected, cycles, root } = result;
  const plan = [];
  const urgent = String(change.urgency ?? '').toLowerCase() === 'emergency';

  if (summary.affectedCount === 0) {
    plan.push(`No documented consumer of ${root.component_id} uses the ${result.contractScope} contract; safe to proceed with normal monitoring.`);
    return plan;
  }
  if (urgent) {
    plan.push('Emergency change: freeze unrelated deploys, prepare a one-step rollback, and keep owners on call during rollout.');
  } else {
    plan.push('Planned change: roll out in stages (canary, then 25%, then 100%) with automated rollback on error-rate alerts.');
  }
  const owners = Object.entries(summary.ownersToNotify)
    .map(([team, ids]) => `${team} (${ids.length}: ${ids.slice(0, 6).join(', ')}${ids.length > 6 ? ', ...' : ''})`);
  plan.push(`Notify owners: ${owners.join('; ')}.`);
  const high = affected.filter((a) => a.risk === 'High');
  if (high.length) {
    plan.push(`Protect the ${high.length} High-risk component(s) first: ${high.slice(0, 8).map((a) => a.component_id).join(', ')}${high.length > 8 ? ', ...' : ''}.`);
  }
  const direct = affected.filter((a) => a.relation === 'direct');
  if (direct.length && result.contractScope !== 'ALL') {
    plan.push(`Ship a backward-compatible ${result.contractScope} contract for the ${direct.length} direct consumer(s) before cutting over.`);
  } else if (direct.length) {
    plan.push(`Give the ${direct.length} direct consumer(s) a fallback (cache, queue buffering or read replica) while ${root.component_id} is down.`);
  }
  const uncertain = affected.filter((a) => a.risk === 'Uncertain');
  if (uncertain.length) {
    plan.push(`Resolve uncertainty on ${uncertain.length} component(s) (${uncertain.slice(0, 6).map((a) => a.component_id).join(', ')}${uncertain.length > 6 ? ', ...' : ''}): confirm the inferred or unknown links before go-live.`);
  }
  if (cycles.length) {
    plan.push(`Watch for feedback loops in ${cycles.length} dependency cycle(s) (${cycles.map((c) => c.members.join('/')).join('; ')}): failures can echo; add timeouts and break retries on these edges.`);
  }
  return plan;
}
