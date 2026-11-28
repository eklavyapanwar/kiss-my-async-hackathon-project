import { riskLabel, GLOSSARY } from '../lib/copy.js'

export function RiskBadge({ risk, size = 'md' }) {
  if (!risk) return <span className={`badge badge-safe badge-${size}`}>Not affected</span>
  return (
    <span className={`badge badge-${risk.toLowerCase()} badge-${size}`} title={GLOSSARY[risk]}>
      <span className="badge-dot" aria-hidden="true" />
      {riskLabel(risk)}
    </span>
  )
}

export function OverallBadge({ value, size = 'lg' }) {
  const cls = { Critical: 'high', High: 'high', Medium: 'degraded', 'Low (uncertain)': 'uncertain', None: 'safe' }[value] ?? 'safe'
  return <span className={`badge badge-${cls} badge-${size}`}>{value}</span>
}

export function ConfidenceMeter({ value, label }) {
  const pct = Math.round(value * 100)
  return (
    <div className="conf" title={`Confidence ${pct}%`}>
      <div className="conf-track">
        <div className={`conf-fill conf-${label}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="conf-text">
        {pct}% <span className="muted">{label}</span>
      </span>
    </div>
  )
}
