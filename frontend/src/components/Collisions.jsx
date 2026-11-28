import { useState } from 'react'
import { componentById } from '../lib/engine.js'
import { collisions } from '../lib/insights.js'
import { riskLabel } from '../lib/copy.js'

const label = (c, i) => c.change_id ?? `#${i}`

/** Flags pairs of changes in a batch that reach the same services, so they are not shipped together. */
export function Collisions({ rows }) {
  const list = collisions(rows)
  const [all, setAll] = useState(false)
  const shown = all ? list : list.slice(0, 4)
  return (
    <section className="card pad collisions" aria-label="Change collisions">
      <div className="collisions-head">
        <h2 className="h2">Change collisions <span className="count">{list.length}</span></h2>
        <p className="muted small">Pairs of changes that reach the same services. Ship them on different days, or test them together.</p>
      </div>
      {list.length === 0 ? (
        <p className="hidden-ok"><span aria-hidden="true">✓</span> No two changes in this batch touch the same service. They can ship independently.</p>
      ) : (
        <ul className="collision-list">
          {shown.map((c) => (
            <li key={`${c.a.change_id}-${c.b.change_id}`} className={`collision sev-${c.severity}`}>
              <div className="collision-title">
                <span className="collision-pair">
                  <code>{label(c.a)}</code> <span className="muted">+</span> <code>{label(c.b)}</code>
                </span>
                <span>
                  both reach <strong>{c.shared.length} service{c.shared.length === 1 ? '' : 's'}</strong>
                  {c.high > 0 && <>, {c.high} at High risk</>}
                  {c.tier0 > 0 && <>, {c.tier0} Tier 0</>}
                </span>
              </div>
              <div className="step-ids collision-ids">
                {c.shared.slice(0, 6).map((s) => (
                  <span key={s.id} className={`id-chip chip-risk-${s.risk.toLowerCase()}`} title={`${componentById.get(s.id)?.name}: worst case ${riskLabel(s.risk)}`}>
                    {s.id} {componentById.get(s.id)?.name}
                  </span>
                ))}
                {c.shared.length > 6 && <span className="muted small">+{c.shared.length - 6} more</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.length > 4 && (
        <button type="button" className="link-btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length} pairs`}</button>
      )}
    </section>
  )
}
