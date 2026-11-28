import { useMemo, useState } from 'react'
import { ChangePicker } from '../components/ChangePicker.jsx'
import { SummaryStrip } from '../components/SummaryStrip.jsx'
import { ImpactGraph } from '../components/ImpactGraph.jsx'
import { DetailPanel } from '../components/DetailPanel.jsx'
import { RiskTable } from '../components/RiskTable.jsx'
import { ExportMenu } from '../components/ExportMenu.jsx'
import { model, analyzeChange, changeById, dataset } from '../lib/engine.js'

function changeFromParams(params) {
  if (params.c) {
    return {
      mode: 'whatif',
      change: {
        change_id: null,
        component_id: model.components.has(params.c) ? params.c : dataset.components[0].component_id,
        change_type: params.t || 'Unavailable',
        urgency: params.u || 'Planned',
      },
    }
  }
  const c = changeById.get(params.change) ?? dataset.changes[0]
  return { mode: 'practice', change: c }
}

function AnalysisView({ result }) {
  // Default selection: the change itself (overview + rollout plan).
  const [selectedId, setSelectedId] = useState(null)
  const [view, setView] = useState('impact')
  const select = (id) => setSelectedId((cur) => (id === cur ? null : id))

  return (
    <>
      <SummaryStrip result={result} />
      <div className="workspace">
        <ImpactGraph result={result} view={view} onView={setView} selectedId={selectedId} onSelect={select} />
        <DetailPanel result={result} selectedId={selectedId} onSelect={setSelectedId} />
      </div>
      <RiskTable result={result} selectedId={selectedId} onSelect={select} />
    </>
  )
}

export function AnalyzePage({ params, navigate }) {
  const { mode, change } = changeFromParams(params)

  const key = `${change.change_id}|${change.component_id}|${change.change_type}|${change.urgency}`
  // Recompute only when the change itself changes (params create a new object every render).
  const outcome = useMemo(() => {
    try {
      return { result: analyzeChange(model, change) }
    } catch (err) {
      return { error: err.message }
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const goPractice = (id) => navigate('analyze', { change: id }, { replace: true })
  const goWhatIf = (c) => navigate('analyze', { c: c.component_id, t: c.change_type, u: c.urgency }, { replace: true })
  const setMode = (m) => {
    if (m === mode) return
    if (m === 'whatif') goWhatIf({ component_id: change.component_id, change_type: change.change_type, urgency: change.urgency ?? 'Planned' })
    else goPractice(dataset.changes[0].change_id)
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1 className="h1">Analyze a change</h1>
          <p className="muted">Pick a proposed change to see which services break, how badly, why, and what to do first.</p>
        </div>
        {outcome.result && <ExportMenu result={outcome.result} />}
      </div>
      <ChangePicker mode={mode} change={change} onPractice={goPractice} onWhatIf={goWhatIf} onMode={setMode} />
      {outcome.error ? (
        <div className="card pad error" role="alert">Could not analyse this change: {outcome.error}</div>
      ) : (
        <AnalysisView key={key} result={outcome.result} />
      )}
    </main>
  )
}
