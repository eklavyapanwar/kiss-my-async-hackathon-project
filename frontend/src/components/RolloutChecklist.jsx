import { useState } from 'react'
import { componentById } from '../lib/engine.js'

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Turns the engine's rollout plan into a few short, tickable steps. Long lists stay behind "show all". */
export function planSteps(result) {
  const { summary, affected, cycles, contractScope, root, change } = result
  if (!affected.length) {
    return [{ key: 'ship', icon: '✅', title: 'Ship it with normal monitoring', note: result.mitigationPlan[0] }]
  }
  const ids = (list) => list.map((a) => a.component_id)
  const steps = []
  steps.push(change.urgency === 'Emergency'
    ? { key: 'freeze', icon: '🧊', title: 'Freeze other deploys and have a one-step rollback ready' }
    : { key: 'stage', icon: '🚦', title: 'Roll out in stages: canary, 25%, then 100%' })
  const teams = Object.entries(summary.ownersToNotify)
  steps.push({ key: 'notify', icon: '📣', title: `Tell ${plural(teams.length, 'team')} what is coming`, teams })
  const high = affected.filter((a) => a.risk === 'High')
  if (high.length) steps.push({ key: 'high', icon: '🛡', title: `Protect ${plural(high.length, 'high-risk service')} first`, ids: ids(high) })
  const direct = affected.filter((a) => a.relation === 'direct')
  if (direct.length) {
    steps.push(contractScope !== 'ALL'
      ? { key: 'compat', icon: '🔁', title: `Keep the old ${contractScope} contract working for ${plural(direct.length, 'direct consumer')}`, ids: ids(direct) }
      : { key: 'fallback', icon: '🔁', title: `Give ${plural(direct.length, 'direct consumer')} a fallback while ${root.component_id} is down`, ids: ids(direct) })
  }
  const unsure = affected.filter((a) => a.risk === 'Uncertain')
  if (unsure.length) steps.push({ key: 'unsure', icon: '❓', title: `Double-check ${plural(unsure.length, 'unsure link')} before go-live`, ids: ids(unsure) })
  if (cycles.length) steps.push({ key: 'cycles', icon: '🔄', title: `Add timeouts on ${plural(cycles.length, 'dependency loop')}`, loops: cycles.map((c) => c.members.join(' ⇄ ')) })
  return steps
}

function IdList({ ids, onSelect }) {
  const [all, setAll] = useState(false)
  const shown = all ? ids : ids.slice(0, 4)
  return (
    <div className="step-ids">
      {shown.map((id) => (
        <button key={id} type="button" className="id-chip" onClick={() => onSelect(id)} title={componentById.get(id)?.name}>
          {id}
        </button>
      ))}
      {ids.length > 4 && (
        <button type="button" className="link-btn small" onClick={() => setAll(!all)}>
          {all ? 'show less' : `show all ${ids.length}`}
        </button>
      )}
    </div>
  )
}

function Step({ step, done, onToggle, onSelect }) {
  const [open, setOpen] = useState(false)
  return (
    <li className={`step step-tone step-${step.key} ${done ? 'step-done' : ''}`}>
      <label className="step-main">
        <input type="checkbox" className="step-check" checked={done} onChange={onToggle} />
        <span className="step-icon" aria-hidden="true">{step.icon}</span>
        <span className="step-title">{step.title}</span>
      </label>
      {step.ids && <IdList ids={step.ids} onSelect={onSelect} />}
      {step.teams && (
        <div className="step-ids">
          <button type="button" className="link-btn small" onClick={() => setOpen(!open)}>{open ? 'hide teams' : 'show teams'}</button>
          {open && (
            <ul className="step-teams">
              {step.teams.map(([team, ids]) => <li key={team}><strong>{team}</strong> <span className="muted">{ids.join(', ')}</span></li>)}
            </ul>
          )}
        </div>
      )}
      {step.loops && <div className="step-ids muted small">{step.loops.join(' · ')}</div>}
      {step.note && <p className="muted small step-note">{step.note}</p>}
    </li>
  )
}

export function RolloutChecklist({ result, onSelect }) {
  const steps = planSteps(result)
  const [done, setDone] = useState(() => new Set())
  const [more, setMore] = useState(false)
  const shown = more ? steps : steps.slice(0, 4)
  const toggle = (k) => setDone((d) => {
    const n = new Set(d)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    return n
  })
  return (
    <div className="checklist">
      <div className="checklist-progress">
        <div className={`checklist-bar ${done.size === steps.length ? 'checklist-bar-full' : ''}`}><span style={{ width: `${(done.size / steps.length) * 100}%` }} /></div>
        <span className="muted small checklist-count"><b>{done.size}</b> of {steps.length} done</span>
      </div>
      <ol className="steps">
        {shown.map((s) => <Step key={s.key} step={s} done={done.has(s.key)} onToggle={() => toggle(s.key)} onSelect={onSelect} />)}
      </ol>
      {steps.length > 4 && (
        <button type="button" className="link-btn small checklist-more" onClick={() => setMore(!more)}>
          {more ? 'Show fewer steps' : `Show ${steps.length - 4} more step${steps.length - 4 === 1 ? '' : 's'}`}
        </button>
      )}
    </div>
  )
}
