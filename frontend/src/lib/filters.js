import { riskLabel } from './copy.js'

// Ways to narrow the map and table to a group of affected services (driven by the summary cards).
export const FILTERS = {
  High: { label: riskLabel('High'), test: (a) => a.risk === 'High' },
  Degraded: { label: riskLabel('Degraded'), test: (a) => a.risk === 'Degraded' },
  Uncertain: { label: riskLabel('Uncertain'), test: (a) => a.risk === 'Uncertain' },
  Tier0: { label: 'Tier 0', test: (a) => a.criticality === 'Tier 0' },
  Direct: { label: 'Direct', test: (a) => a.relation === 'direct' },
}

export function filterIds(result, filter) {
  const f = FILTERS[filter]
  if (!f) return null
  return new Set(result.affected.filter(f.test).map((a) => a.component_id))
}
