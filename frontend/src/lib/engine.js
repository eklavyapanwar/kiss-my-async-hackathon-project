// Runs the shared impact engine in the browser, so the UI works without the API.
import dataset from '@data/ps04.json'
import { buildModel, analyzeChange, runBenchmark, RISK_RANK } from '@engine/index.js'

export { dataset, analyzeChange, runBenchmark, RISK_RANK }

export const model = buildModel(dataset)

const TYPE_ORDER = ['Unavailable', 'API incompatible', 'Event incompatible', 'Auth incompatible', 'Schema incompatible']
export const CHANGE_TYPES = [
  ...TYPE_ORDER,
  ...[...new Set(dataset.changes.map((c) => c.change_type))].filter((t) => !TYPE_ORDER.includes(t)),
]
export const URGENCIES = ['Planned', 'Emergency']

export const components = dataset.components
export const componentById = model.components
export const changeById = new Map(dataset.changes.map((c) => [c.change_id, c]))

export const DOMAINS = [...new Set(components.map((c) => c.domain))]

export const RISKS = ['High', 'Degraded', 'Uncertain']
export const RISK_COPY = {
  High: 'Hard dependency with confirmed or observed evidence on every link.',
  Degraded: 'Reached only through at least one soft dependency.',
  Uncertain: 'Reached through an inferred link or one of unknown strength.',
}

export const tierShort = (t) => (t ? t.replace('Tier ', 'T') : '?')

// The most dramatic what-if scenarios, for the one-click "simulate a breaking change" demo.
export const DRAMATIC = (() => {
  const all = []
  for (const c of components) {
    for (const t of TYPE_ORDER) {
      const r = analyzeChange(model, { component_id: c.component_id, change_type: t, urgency: 'Emergency' })
      if (r.summary.affectedCount >= 4) all.push({ component_id: c.component_id, change_type: t, score: r.summary.exposureScore })
    }
  }
  all.sort((a, b) => b.score - a.score)
  const seen = new Set()
  return all.filter((s) => !seen.has(s.component_id) && seen.add(s.component_id)).slice(0, 10)
})()
