import { RiskBadge, ConfidenceMeter } from './RiskBadge.jsx'
import { OverviewTabs } from './Insights.jsx'
import { businessImpact, testsFor, isUnconfirmed } from '../lib/insights.js'
import { componentById, model } from '../lib/engine.js'

function PathView({ item }) {
  return (
    <ol className="path" aria-label="Impact path">
      {item.path.map((id, i) => {
        const c = componentById.get(id)
        const edge = item.edges[i - 1]
        return (
          <li key={id} className="path-step" style={{ animationDelay: `${i * 110}ms` }}>
            {edge && (
              <div className={`path-edge edge-${edge.risk.toLowerCase()} ${edge.edge_id === item.weakestLink ? 'path-weakest' : ''}`}>
                <span className="path-edge-line" aria-hidden="true" />
                <span className="path-edge-text">
                  <code>{edge.edge_id}</code> {edge.contract_type} · {edge.strength ?? 'Unknown'}/{edge.evidence ?? '?'}
                  {edge.edge_id === item.weakestLink && <span className="tag">weakest link</span>}
                  {isUnconfirmed(edge) && <span className="tag tag-warn">unconfirmed</span>}
                </span>
              </div>
            )}
            <div className={`path-node ${i === 0 ? 'path-root' : ''}`}>
              <code>{id}</code> <span>{c?.name}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function BusinessCallout({ item }) {
  const b = businessImpact(item)
  return (
    <div className={`biz biz-${item.risk.toLowerCase()}`}>
      <span className="biz-label">Business impact{b.tier0 && <span className="biz-t0">Tier 0</span>}</span>
      <span className="biz-text"><strong>{b.what} {b.verb}</strong> → {b.effect}</span>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div className="panel-section">
      <h3 className="h3">{title}</h3>
      {children}
    </div>
  )
}

export function DetailPanel({ result, selectedId, onSelect }) {
  const rootId = result.root.component_id
  const item = result.affected.find((a) => a.component_id === selectedId)
  const comp = componentById.get(selectedId)

  if (!selectedId || selectedId === rootId) {
    const r = result.root
    return (
      <aside className="panel card" aria-label="Change details">
        <div className="panel-head panel-head-root">
          <span className="eyebrow panel-eyebrow"><span className="panel-pulse" aria-hidden="true" />Changed service</span>
          <h2 className="h2 panel-title"><code className="panel-id">{r.component_id}</code> {r.name}</h2>
          <ul className="meta-chips" aria-label="Service facts">
            {[['domain', r.domain], ['type', r.type], ['tier', r.criticality], ['team', r.owner], ['version', r.version]]
              .filter(([, v]) => v)
              .map(([k, v]) => <li key={k} className={`meta-chip meta-${k}`}>{v}</li>)}
          </ul>
        </div>
        <OverviewTabs result={result} onSelect={onSelect} />
        {result.affected.length > 0 && (
          <Section title="Most exposed">
            <ul className="mini-list">
              {result.affected.slice(0, 5).map((a) => (
                <li key={a.component_id}>
                  <button type="button" className="mini-row" onClick={() => onSelect(a.component_id)}>
                    <RiskBadge risk={a.risk} size="sm" />
                    <span className="mini-main">
                    <span><code>{a.component_id}</code> {a.name}</span>
                    <span className="mini-biz">{businessImpact(a).effect}</span>
                  </span>
                    <span className="muted small">{a.criticality}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <p className="disclaimer">{result.disclaimer}</p>
      </aside>
    )
  }

  if (!item) {
    const excluded = result.notAffected.find((n) => n.component_id === selectedId)
    const providers = (model.providersOf.get(selectedId) ?? []).map((e) => e.provider_id)
    return (
      <aside className="panel card" aria-label="Service details">
        <div className="panel-head">
          <RiskBadge risk={null} />
          <h2 className="h2">{selectedId} · {comp?.name}</h2>
          <p className="muted small">{comp?.domain} · {comp?.type} · {comp?.criticality} · {comp?.owner}</p>
        </div>
        <Section title="Why it is safe">
          <p>
            {excluded
              ? excluded.reason
              : `No dependency path leads from ${rootId} to ${selectedId}, so this change cannot reach it.`}
          </p>
          {providers.length > 0 && <p className="muted small">Depends on: {providers.join(', ')}</p>}
        </Section>
        <button type="button" className="btn btn-ghost" onClick={() => onSelect(null)}>Back to change overview</button>
      </aside>
    )
  }

  return (
    <aside className="panel card" aria-label="Affected service details">
      <div className="panel-head">
        <div className="panel-badges">
          <RiskBadge risk={item.risk} />
          <span className={`pill ${item.relation === 'direct' ? 'pill-direct' : ''}`}>{item.relation}</span>
          <span className="pill" title="Hop: one step along a dependency from the changed service.">{item.hops} hop{item.hops === 1 ? '' : 's'} away</span>
        </div>
        <h2 className="h2">{item.component_id} · {item.name}</h2>
        <p className="muted small">{item.domain} · {item.type} · {item.criticality} · owned by {item.owner}</p>
      </div>

      <BusinessCallout item={item} />

      <Section title="Confidence">
        <ConfidenceMeter value={item.confidence} label={item.confidenceLabel} />
        {item.telemetryNotes.length > 0 && (
          <ul className="notes">
            {item.telemetryNotes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
      </Section>

      <Section title="Why it is affected">
        <p className="reason">{item.reason}</p>
      </Section>

      <Section title="Path">
        <PathView item={item} />
      </Section>

      <Section title="Mitigation">
        <ul className="mitigations">
          {item.mitigations.map((m) => <li key={m}>{m}</li>)}
        </ul>
      </Section>

      <Section title="What to test">
        <ul className="tests">
          {testsFor(item).map((t) => <li key={t}>{t}</li>)}
        </ul>
      </Section>

      <button type="button" className="btn btn-ghost" onClick={() => onSelect(null)}>Back to change overview</button>
    </aside>
  )
}
