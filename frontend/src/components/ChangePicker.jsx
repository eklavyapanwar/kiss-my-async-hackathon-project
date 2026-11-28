import { CHANGE_TYPES, URGENCIES, DOMAINS, components, dataset, componentById } from '../lib/engine.js'

/**
 * Two ways to pick a change: one of the 36 practice changes, or a what-if
 * (any service, any change type) for unseen changes during judging.
 */
export function ChangePicker({ mode, change, onPractice, onWhatIf, onMode }) {
  return (
    <section className="picker card" aria-label="Choose a change">
      <div className="seg" role="tablist" aria-label="Change source">
        <button type="button" role="tab" aria-selected={mode === 'practice'} className={`seg-btn ${mode === 'practice' ? 'seg-on' : ''}`} onClick={() => onMode('practice')}>
          Practice change
        </button>
        <button type="button" role="tab" aria-selected={mode === 'whatif'} className={`seg-btn ${mode === 'whatif' ? 'seg-on' : ''}`} onClick={() => onMode('whatif')}>
          What-if
        </button>
      </div>

      {mode === 'practice' ? (
        <label className="field field-grow">
          <span className="field-label">Change</span>
          <select value={change.change_id ?? ''} onChange={(e) => onPractice(e.target.value)}>
            {dataset.changes.map((c) => (
              <option key={c.change_id} value={c.change_id}>
                {c.change_id} · {c.component_id} {componentById.get(c.component_id)?.name} · {c.change_type} · {c.urgency}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="field field-grow">
            <span className="field-label">Service</span>
            <select value={change.component_id} onChange={(e) => onWhatIf({ ...change, component_id: e.target.value })}>
              {DOMAINS.map((d) => (
                <optgroup key={d} label={d}>
                  {components.filter((c) => c.domain === d).map((c) => (
                    <option key={c.component_id} value={c.component_id}>
                      {c.component_id} · {c.name} ({c.criticality})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Change type</span>
            <select value={change.change_type} onChange={(e) => onWhatIf({ ...change, change_type: e.target.value })}>
              {CHANGE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <div className="field">
            <span className="field-label">Urgency</span>
            <div className="seg seg-sm">
              {URGENCIES.map((u) => (
                <button key={u} type="button" aria-pressed={change.urgency === u} className={`seg-btn ${change.urgency === u ? 'seg-on' : ''}`} onClick={() => onWhatIf({ ...change, urgency: u })}>
                  {u}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
