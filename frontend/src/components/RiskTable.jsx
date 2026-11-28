import { useMemo, useState } from 'react'
import { RiskBadge, ConfidenceMeter } from './RiskBadge.jsx'
import { RISKS, RISK_RANK } from '../lib/engine.js'
import { riskLabel } from '../lib/copy.js'
import { FILTERS } from '../lib/filters.js'
import { businessLine } from '../lib/insights.js'

const TIER = { 'Tier 0': 0, 'Tier 1': 1, 'Tier 2': 2 }
const COLUMNS = [
  ['component_id', 'Service', (a, b) => a.component_id.localeCompare(b.component_id)],
  ['risk', 'Risk', (a, b) => RISK_RANK[b.risk] - RISK_RANK[a.risk]],
  ['relation', 'Relation', (a, b) => a.relation.localeCompare(b.relation)],
  ['criticality', 'Tier', (a, b) => (TIER[a.criticality] ?? 9) - (TIER[b.criticality] ?? 9)],
  ['hops', 'Hops', (a, b) => a.hops - b.hops],
  ['confidence', 'Confidence', (a, b) => b.confidence - a.confidence],
  ['owner', 'Owner', (a, b) => String(a.owner).localeCompare(String(b.owner))],
]

export function RiskTable({ result, selectedId, onSelect, filter: shared, onFilter }) {
  // The filter is shared with the summary cards and the map.
  const filter = shared ?? 'All'
  const setFilter = (f) => onFilter(f === 'All' ? null : f)
  const [sort, setSort] = useState(null)

  const rows = useMemo(() => {
    let r = filter === 'All' ? result.affected : result.affected.filter(FILTERS[filter].test)
    if (sort) {
      const col = COLUMNS.find((c) => c[0] === sort.key)
      r = [...r].sort((a, b) => col[2](a, b) * sort.dir)
    }
    return r
  }, [result, filter, sort])

  const toggleSort = (key) =>
    setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }))

  return (
    <section className="card table-card" aria-label="Affected services">
      <div className="table-head">
        <h2 className="h2">Affected services <span className="count">{result.affected.length}</span></h2>
        <div className="chips" role="group" aria-label="Filter by risk">
          {['All', ...RISKS].map((r) => (
            <button key={r} type="button" aria-pressed={filter === r} className={`chip ${filter === r ? 'chip-on' : ''} ${r !== 'All' ? `chip-${r.toLowerCase()}` : ''}`} onClick={() => setFilter(r)}>
              {r === 'All' ? 'All' : riskLabel(r)} {r === 'All' ? result.affected.length : result.summary.byRisk[r]}
            </button>
          ))}
          {(filter === 'Tier0' || filter === 'Direct') && (
            <button type="button" aria-pressed="true" className="chip chip-on" onClick={() => setFilter('All')}>
              {FILTERS[filter].label} {rows.length} ✕
            </button>
          )}
        </div>
      </div>
      {result.affected.length === 0 ? (
        <p className="muted pad">No service is affected by this change.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {COLUMNS.map(([key, label]) => (
                  <th key={key} aria-sort={sort?.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="th-btn" onClick={() => toggleSort(key)}>
                      {label}
                      <span className="sort-ind" aria-hidden="true">{sort?.key === key ? (sort.dir === 1 ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                ))}
                <th>Path</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.component_id}
                  className={a.component_id === selectedId ? 'row-selected' : ''}
                  onClick={() => onSelect(a.component_id)}
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(a.component_id) } }}
                >
                  <td><code>{a.component_id}</code> <span className="cell-name">{a.name}</span><div className="cell-biz">{businessLine(a)}</div></td>
                  <td><RiskBadge risk={a.risk} size="sm" /></td>
                  <td className="cap">{a.relation}</td>
                  <td>{a.criticality}</td>
                  <td className="num">{a.hops}</td>
                  <td><ConfidenceMeter value={a.confidence} label={a.confidenceLabel} /></td>
                  <td>{a.owner}</td>
                  <td className="cell-path mono">{a.path.join(' → ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(result.notAffected.length > 0 || result.cycles.length > 0) && (
        <div className="extras">
          {result.notAffected.length > 0 && (
            <div>
              <h3 className="h3">Direct consumers that stay safe</h3>
              <ul className="notes">
                {result.notAffected.map((n) => (
                  <li key={n.edge_id}>
                    <button type="button" className="link-btn" onClick={() => onSelect(n.component_id)}><code>{n.component_id}</code></button> {n.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.cycles.length > 0 && (
            <div>
              <h3 className="h3">Dependency cycles</h3>
              <ul className="notes">
                {result.cycles.map((c) => (
                  <li key={c.members.join()}>
                    <span className="mono">{(c.example ?? c.members).join(' → ')}</span>. {c.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
