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
