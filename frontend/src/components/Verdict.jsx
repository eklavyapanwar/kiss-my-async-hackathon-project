// One plain sentence that says what happens and where to start, above the numbers.
const ICON = { Critical: '⛔', High: '⚠', Medium: '⚠', 'Low (uncertain)': 'ℹ', None: '✓' }
const TONE = { Critical: 'high', High: 'high', Medium: 'degraded', 'Low (uncertain)': 'uncertain', None: 'safe' }

function action(change) {
  if (change.change_type === 'Unavailable') return 'goes down'
  return `ships this ${change.change_type.replace(' incompatible', '').toLowerCase()} breaking change`
}

/** Where to start: a High-risk Tier 0 direct consumer if there is one, else the most exposed service. */
export function firstFix(result) {
  const a = result.affected
  return a.find((x) => x.risk === 'High' && x.criticality === 'Tier 0' && x.relation === 'direct')
    ?? a.find((x) => x.risk === 'High' && x.criticality === 'Tier 0')
    ?? a[0]
}

export function Verdict({ result, onSelect }) {
  const s = result.summary
  const root = result.root
  const overall = s.overallRisk
  const first = firstFix(result)
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

  return (
    <section className={`verdict verdict-${TONE[overall] ?? 'safe'}`} aria-live="polite">
      <span className="verdict-icon" aria-hidden="true">{ICON[overall] ?? 'ℹ'}</span>
      {s.affectedCount === 0 ? (
        <p>
          <strong>Safe to ship.</strong> If {root.name} {action(result.change)}, no other service is affected
          {result.contractScope !== 'ALL' && <> (no consumer uses its {result.contractScope} contract)</>}.
        </p>
      ) : (
        <p>
          <strong>{overall === 'Low (uncertain)' ? 'Probably low risk' : overall}:</strong> if {root.name} {action(result.change)},{' '}
          {plural(s.affectedCount, 'service')} {s.affectedCount === 1 ? 'is' : 'are'} affected
          {s.tier0Affected > 0 && <>, including {plural(s.tier0Affected, 'business-critical one')}</>}.{' '}
          {first && (
            <>
              Start with{' '}
              <button type="button" className="verdict-link" onClick={() => onSelect(first.component_id)}>
                {first.component_id} {first.name}
              </button>
              .
            </>
          )}
        </p>
      )}
    </section>
  )
}
