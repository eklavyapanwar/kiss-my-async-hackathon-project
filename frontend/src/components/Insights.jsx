import { useState } from 'react'
import { model } from '../lib/engine.js'
import { hiddenRisks, unconfirmedTotal, testPlan } from '../lib/insights.js'
import { RolloutChecklist } from './RolloutChecklist.jsx'

function Ids({ ids, onSelect, max = 4 }) {
  const [all, setAll] = useState(false)
  if (!ids?.length) return null
  const shown = all ? ids : ids.slice(0, max)
  return (
    <div className="step-ids">
      {shown.map((id) => <button key={id} type="button" className="id-chip" onClick={() => onSelect(id)}>{id}</button>)}
      {ids.length > max && (
        <button type="button" className="link-btn small" onClick={() => setAll(!all)}>{all ? 'show less' : `show all ${ids.length}`}</button>
      )}
    </div>
  )
}

export function HiddenRisks({ result, onSelect }) {
  const { links, exposed } = hiddenRisks(result)
  const [all, setAll] = useState(false)
  if (!links.length) {
    return (
      <div className="hidden-ok">
        <span aria-hidden="true">✓</span> Every link on these impact paths is confirmed or observed. Nothing hidden to verify.
        <p className="muted small">The dataset has {unconfirmedTotal} unconfirmed links out of {model.edges.length}; none of them are on this change's paths.</p>
      </div>
    )
  }
  const shown = all ? links : links.slice(0, 3)
  return (
    <div className="hidden-risks">
      <p className="hidden-lead">
        <strong>{links.length} link{links.length === 1 ? '' : 's'}</strong> on these paths {links.length === 1 ? "isn't" : "aren't"} confirmed, and{' '}
        <strong>{exposed} service{exposed === 1 ? '' : 's'}</strong> depend on {links.length === 1 ? 'it' : 'them'}. Verify before deploying.
      </p>
      <ul className="steps">
        {shown.map((l) => (
          <li key={l.edge_id} className="step step-tone step-hidden">
            <div className="hidden-link">
              <code>{l.edge_id}</code>
              <span className="mono small">{l.provider_id} → {l.consumer_id}</span>
              <span className="pill">{l.contract_type}</span>
            </div>
            <div className="muted small hidden-why">{l.why} · {l.dependents.length === 1 ? '1 service relies' : `${l.dependents.length} services rely`} on it</div>
            <Ids ids={l.dependents} onSelect={onSelect} />
          </li>
        ))}
      </ul>
      {links.length > 3 && (
        <button type="button" className="link-btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${links.length} links`}</button>
      )}
      <p className="muted small">Rule-based: links with unknown strength or only inferred evidence ({unconfirmedTotal} of {model.edges.length} in the dataset).</p>
    </div>
  )
}

export function TestPlan({ result, onSelect }) {
  const tests = testPlan(result)
  return (
    <div>
      <ol className="steps">
        {tests.map((t) => (
          <li key={t.key} className={`step step-tone step-${t.key}`}>
            <div className="step-main">
              <span className="step-icon" aria-hidden="true">{t.icon}</span>
              <span className="step-title">{t.title}</span>
            </div>
            <Ids ids={t.ids} onSelect={onSelect} />
          </li>
        ))}
      </ol>
      <p className="muted small tests-note">Rule-based from the dependency graph: contract type, tier and risk of each service.</p>
    </div>
  )
}

/** The changed-service overview: checklist, tests and hidden risks as compact tabs. */
export function OverviewTabs({ result, onSelect }) {
  const [tab, setTab] = useState('plan')
  const hidden = hiddenRisks(result).links.length
  const tabs = [
    ['plan', 'Checklist'],
    ['tests', 'What to test'],
    ['hidden', <>Hidden risks{hidden ? <span className="tab-count">{hidden}</span> : null}</>],
  ]
  return (
    <div className="panel-section">
      <div className="seg seg-sm panel-tabs" role="tablist" aria-label="Plan">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`seg-btn ${tab === k ? 'seg-on' : ''} ${k === 'hidden' && hidden ? 'tab-warn' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="panel-tab-body" role="tabpanel">
        {tab === 'plan' && <RolloutChecklist result={result} onSelect={onSelect} />}
        {tab === 'tests' && <TestPlan result={result} onSelect={onSelect} />}
        {tab === 'hidden' && <HiddenRisks result={result} onSelect={onSelect} />}
      </div>
    </div>
  )
}
