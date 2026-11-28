import { OverallBadge } from './RiskBadge.jsx'
import { RISKS } from '../lib/engine.js'
import { riskLabel } from '../lib/copy.js'
import { CountUp } from './CountUp.jsx'
import { Info } from './Info.jsx'

// Cards that narrow the map and table are buttons; clicking an active one clears the filter.
function Card({ className = '', active, onClick, children, label }) {
  if (!onClick) return <div className={`stat card ${className}`}>{children}</div>
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-label={label}
      className={`stat card stat-click ${active ? 'stat-on' : ''} ${className}`}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
    >
      {children}
    </div>
  )
}

export function SummaryStrip({ result, filter, onFilter }) {
  const s = result.summary
  const total = Math.max(1, s.affectedCount)
  const toggle = (f) => onFilter(filter === f ? null : f)

  return (
    <section className="summary" aria-label="Impact summary">
      <div className={`stat card stat-overall overall-${s.overallRisk.split(' ')[0].toLowerCase()}`}>
        <span className="stat-label">Overall risk</span>
        <OverallBadge value={s.overallRisk} />
        <span className="stat-foot">
          {result.root.component_id} {result.root.name} · {result.change.change_type}
          {result.contractScope !== 'ALL' && <> · {result.contractScope} contracts only</>}
        </span>
      </div>

      <Card active={filter === 'Direct'} onClick={s.direct ? () => toggle('Direct') : null} label="Show only direct consumers">
        <span className="stat-label">Affected services <Info term="direct" /></span>
        <span className="stat-value"><CountUp value={s.affectedCount} /></span>
        <span className="stat-foot">{s.direct} direct · {s.indirect} indirect · {s.maxDepth} hop{s.maxDepth === 1 ? '' : 's'} deep</span>
      </Card>

      <div className="stat card stat-wide">
        <span className="stat-label">By risk <span className="stat-hint">click to filter</span></span>
        <div className="riskbar" aria-hidden="true">
          {RISKS.map((r) => s.byRisk[r] > 0 && (
            <span key={r} className={`riskbar-seg bg-${r.toLowerCase()} ${filter && filter !== r ? 'riskbar-dim' : ''}`} style={{ flexGrow: s.byRisk[r] / total, animationDelay: `${RISKS.indexOf(r) * 120}ms` }} />
          ))}
          {s.affectedCount === 0 && <span className="riskbar-seg bg-safe" style={{ flexGrow: 1 }} />}
        </div>
        <div className="risk-legend" role="group" aria-label="Filter by risk">
          {RISKS.map((r) => (
            <button
              key={r}
              type="button"
              className={`legend-btn ${filter === r ? 'legend-on' : ''}`}
              aria-pressed={filter === r}
              disabled={!s.byRisk[r]}
              onClick={() => toggle(r)}
            >
              <span className={`dot bg-${r.toLowerCase()}`} />
              {riskLabel(r)} <strong><CountUp value={s.byRisk[r]} /></strong>
              <Info term={r} />
            </button>
          ))}
        </div>
      </div>

      <div className="stat card">
        <span className="stat-label">Blast radius <Info term="blastRadius" /></span>
        <span className="stat-value"><CountUp value={s.blastRadiusPct} suffix="%" /></span>
        <span className="stat-foot">of the other 59 services</span>
      </div>

      <Card active={filter === 'Tier0'} onClick={s.tier0Affected ? () => toggle('Tier0') : null} label="Show only Tier 0 services">
        <span className="stat-label">Tier 0 hit <Info term="tier0" /></span>
        <span className={`stat-value ${s.tier0High ? 'text-high' : ''}`}><CountUp value={s.tier0Affected} /></span>
        <span className="stat-foot">{s.tier0High} at High risk</span>
      </Card>

      <div className="stat card">
        <span className="stat-label">Cycles <Info term="cycles" /></span>
        <span className="stat-value"><CountUp value={s.cyclesDetected} /></span>
        <span className="stat-foot">{s.cyclesDetected ? 'loops found and handled' : 'none on the impact path'}</span>
      </div>
    </section>
  )
}
