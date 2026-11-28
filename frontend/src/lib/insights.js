// Rule-based insights built on top of the engine result. Nothing here is invented data: every line
// comes from a component's domain/type/tier, a dependency's strength/evidence, or the impact result.
import { model, componentById, RISK_RANK } from './engine.js'

/* ---------- Business impact translator ---------- */

const DOMAIN = {
  Identity: { area: 'Sign-in', down: "users can't sign in or stay signed in", slow: 'sign-in gets slow or flaky' },
  Commerce: { area: 'Shopping', down: "customers can't browse or check out", slow: 'browsing and checkout get slow' },
  Fulfillment: { area: 'Order delivery', down: "orders don't ship on time", slow: 'order processing falls behind' },
  Billing: { area: 'Payments', down: "customers can't pay and invoices stall", slow: 'payments take longer to go through' },
  Analytics: { area: 'Reporting', down: 'dashboards and reports go stale', slow: 'dashboards lag behind' },
  Platform: { area: 'Shared platform', down: 'internal tools and other teams are disrupted', slow: 'internal tools get slower' },
}
const TYPE = {
  Gateway: 'entry point', API: 'API', Worker: 'background jobs', Database: 'data store', Cache: 'cache',
  Queue: 'message queue', Adapter: 'partner integration', Scheduler: 'scheduled jobs', Reporting: 'reports', Policy: 'rules and permissions',
}

/** One plain-language consequence line, e.g. "Payments entry point fails → customers can't pay". */
export function businessImpact(a) {
  const d = DOMAIN[a.domain] ?? { area: a.domain ?? 'Service', down: 'its users are affected', slow: 'its users notice slowdowns' }
  const what = `${d.area} ${TYPE[a.type] ?? (a.type ?? '').toLowerCase()}`
  if (a.risk === 'High') return { what, verb: 'fails', effect: d.down, tier0: a.criticality === 'Tier 0' }
  if (a.risk === 'Degraded') return { what, verb: 'slows down', effect: d.slow, tier0: a.criticality === 'Tier 0' }
  return { what, verb: 'may be hit', effect: `if so, ${d.down}`, tier0: a.criticality === 'Tier 0' }
}
export const businessLine = (a) => {
  const b = businessImpact(a)
  return `${b.what} ${b.verb} → ${b.effect}`
}

/* ---------- Unknown dependency detector ---------- */

const why = (e) => {
  const parts = []
  if (!e.strength || e.strength === 'Unknown') parts.push('strength unknown')
  if (!e.evidence || e.evidence === 'Inferred') parts.push('inferred, never confirmed')
  return parts.join(' · ')
}
export const isUnconfirmed = (e) => !e.strength || e.strength === 'Unknown' || !e.evidence || e.evidence === 'Inferred'

/** Unconfirmed links on this change's impact paths, with how many affected services lean on each. */
export function hiddenRisks(result) {
  const byEdge = new Map()
  for (const a of result.affected) {
    for (const e of a.edges) {
      if (!isUnconfirmed(e)) continue
      const cur = byEdge.get(e.edge_id) ?? { ...e, why: why(e), dependents: [] }
      cur.dependents.push(a.component_id)
      byEdge.set(e.edge_id, cur)
    }
  }
  const links = [...byEdge.values()].sort((x, y) => y.dependents.length - x.dependents.length)
  const exposed = new Set(links.flatMap((l) => l.dependents))
  return { links, exposed: exposed.size }
}

/** All unconfirmed links in the whole dataset, for context. */
export const unconfirmedTotal = model.edges.filter(isUnconfirmed).length

/* ---------- Test impact recommender ---------- */

const TYPE_TEST = {
  Gateway: 'end-to-end request through the gateway',
  API: 'API contract test',
  Worker: 'job retry and idempotency test',
  Database: 'read/write and data-integrity check',
  Cache: 'cache-miss fallback test',
  Queue: 'consumer lag and backlog test',
  Adapter: 'partner integration test',
  Scheduler: 'scheduled-run and retry test',
  Reporting: 'report freshness check',
  Policy: 'permission decision test',
}

/** Tests for the whole change, most important first. */
export function testPlan(result) {
  const { affected, cycles, change, root } = result
  const tests = []
  const direct = affected.filter((a) => a.relation === 'direct')
  const contracts = [...new Set(direct.map((a) => a.edges[0]?.contract_type).filter(Boolean))]
  if (direct.length) {
    tests.push({
      key: 'contract',
      icon: '🤝',
      title: `Contract tests: ${contracts.join(', ')} contract${contracts.length === 1 ? '' : 's'} with ${direct.length} direct consumer${direct.length === 1 ? '' : 's'}`,
      ids: direct.map((a) => a.component_id),
    })
  }
  if (change.change_type === 'Unavailable' && affected.some((a) => a.risk === 'High')) {
    tests.push({ key: 'chaos', icon: '🔌', title: `Turn ${root.component_id} off in staging and check that its consumers fall back` })
  }
  const t0 = affected.filter((a) => a.criticality === 'Tier 0')
  if (t0.length) tests.push({ key: 'smoke', icon: '🔥', title: `Smoke-test ${t0.length} Tier 0 service${t0.length === 1 ? '' : 's'} right after release`, ids: t0.map((a) => a.component_id) })
  const deepHigh = affected.filter((a) => a.risk === 'High' && a.relation === 'indirect')
  if (deepHigh.length) {
    tests.push({ key: 'e2e', icon: '🧭', title: `End-to-end tests along ${deepHigh.length} indirect high-risk path${deepHigh.length === 1 ? '' : 's'}`, ids: deepHigh.map((a) => a.component_id) })
  }
  const unsure = affected.filter((a) => a.risk === 'Uncertain')
  if (unsure.length) tests.push({ key: 'canary', icon: '🐤', title: `Canary release and watch ${unsure.length} unsure service${unsure.length === 1 ? '' : 's'}`, ids: unsure.map((a) => a.component_id) })
  if (cycles.length) tests.push({ key: 'loop', icon: '🔄', title: `Timeout and retry test on ${cycles.length} dependency loop${cycles.length === 1 ? '' : 's'}` })
  if (!affected.length) tests.push({ key: 'none', icon: '✅', title: `Regular regression tests for ${root.component_id} are enough` })
  return tests
}

/** Tests for one affected service. */
export function testsFor(a) {
  const out = []
  const first = a.edges[0]
  if (a.relation === 'direct' && first) out.push(`${first.contract_type} contract test against ${first.provider_id}`)
  const comp = componentById.get(a.component_id)
  if (comp && TYPE_TEST[comp.type]) out.push(`${comp.type}: ${TYPE_TEST[comp.type]}`)
  if (a.criticality === 'Tier 0') out.push('Tier 0: smoke test right after release')
  if (a.risk === 'Uncertain') out.push(`Confirm the unverified link with ${a.owner ?? 'the owning team'}, then watch it in a canary`)
  return out
}

/* ---------- Change collision detector (batch) ---------- */

/** Pairs of changes that reach the same services. A change's own service counts as hit. */
export function collisions(rows) {
  const ok = rows.filter((r) => r.result)
  const hits = ok.map((r) => {
    const m = new Map(r.result.affected.map((a) => [a.component_id, a.risk]))
    m.set(r.result.root.component_id, 'High')
    return m
  })
  const out = []
  for (let i = 0; i < ok.length; i++) {
    for (let j = i + 1; j < ok.length; j++) {
      const shared = [...hits[i].keys()].filter((id) => hits[j].has(id))
      if (!shared.length) continue
      const worst = shared.map((id) => {
        const r1 = hits[i].get(id)
        const r2 = hits[j].get(id)
        return { id, risk: RISK_RANK[r1] >= RISK_RANK[r2] ? r1 : r2, both: r1 === 'High' && r2 === 'High' }
      })
      const tier0 = shared.filter((id) => componentById.get(id)?.criticality === 'Tier 0').length
      const high = worst.filter((w) => w.risk === 'High').length
      out.push({
        a: ok[i].input, b: ok[j].input, shared: worst.sort((x, y) => RISK_RANK[y.risk] - RISK_RANK[x.risk]), tier0, high,
        severity: high && tier0 ? 'high' : high ? 'degraded' : 'uncertain',
      })
    }
  }
  return out.sort((x, y) => y.high - x.high || y.tier0 - x.tier0 || y.shared.length - x.shared.length)
}
