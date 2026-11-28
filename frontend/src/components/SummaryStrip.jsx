import { OverallBadge } from './RiskBadge.jsx'
import { RISKS } from '../lib/engine.js'
import { CountUp } from './CountUp.jsx'

export function SummaryStrip({ result }) {
  const s = result.summary
  const total = Math.max(1, s.affectedCount)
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

      <div className="stat card">
        <span className="stat-label">Affected services</span>
        <span className="stat-value"><CountUp value={s.affectedCount} /></span>
        <span className="stat-foot">{s.direct} direct · {s.indirect} indirect · depth {s.maxDepth}</span>
      </div>

      <div className="stat card stat-wide">
        <span className="stat-label">By risk</span>
        <div className="riskbar" aria-hidden="true">
          {RISKS.map((r) => s.byRisk[r] > 0 && (
            <span key={r} className={`riskbar-seg bg-${r.toLowerCase()}`} style={{ flexGrow: s.byRisk[r] / total, animationDelay: `${RISKS.indexOf(r) * 120}ms` }} />
          ))}
          {s.affectedCount === 0 && <span className="riskbar-seg bg-safe" style={{ flexGrow: 1 }} />}
        </div>
        <div className="risk-legend">
          {RISKS.map((r) => (
            <span key={r} className="legend-item">
              <span className={`dot bg-${r.toLowerCase()}`} />
              {r} <strong><CountUp value={s.byRisk[r]} /></strong>
            </span>
          ))}
        </div>
      </div>

      <div className="stat card">
        <span className="stat-label">Blast radius</span>
        <span className="stat-value"><CountUp value={s.blastRadiusPct} suffix="%" /></span>
        <span className="stat-foot">of the other 59 services</span>
      </div>

      <div className="stat card">
        <span className="stat-label">Tier 0 hit</span>
        <span className={`stat-value ${s.tier0High ? 'text-high' : ''}`}><CountUp value={s.tier0Affected} /></span>
        <span className="stat-foot">{s.tier0High} at High risk</span>
      </div>

      <div className="stat card">
        <span className="stat-label">Cycles</span>
        <span className="stat-value"><CountUp value={s.cyclesDetected} /></span>
        <span className="stat-foot">{s.cyclesDetected ? 'detected and cut' : 'none on the impact path'}</span>
      </div>
    </section>
  )
}
