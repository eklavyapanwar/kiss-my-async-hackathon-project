import { useEffect, useMemo, useState } from 'react'
import { ChangePicker } from '../components/ChangePicker.jsx'
import { SummaryStrip } from '../components/SummaryStrip.jsx'
import { ImpactGraph } from '../components/ImpactGraph.jsx'
import { DetailPanel } from '../components/DetailPanel.jsx'
import { RiskTable } from '../components/RiskTable.jsx'
import { ExportMenu } from '../components/ExportMenu.jsx'
import { Hero } from '../components/Hero.jsx'
import { Verdict, firstFix } from '../components/Verdict.jsx'
import { Tour } from '../components/Tour.jsx'
import { model, analyzeChange, changeById, dataset, runBenchmark, DRAMATIC } from '../lib/engine.js'

function changeFromParams(params) {
  if (!params.c && !params.change) {
    // Landing: open on a dramatic what-if so the first thing judges see is a real ripple.
    params = { c: DRAMATIC[0]?.component_id ?? 'S006', t: DRAMATIC[0]?.change_type ?? 'Unavailable', u: 'Emergency' }
  }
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
  const [view, setView] = useState('full')
  // Shared filter: the summary cards, the map and the table all narrow to the same services.
  const [filter, setFilter] = useState(null)
  const select = (id) => setSelectedId((cur) => (id === cur ? null : id))

  // The demo tour asks for the recommended first service to be selected.
  useEffect(() => {
    const onTour = () => setSelectedId(firstFix(result)?.component_id ?? null)
    // Search asks to show a service: select it here if this change reaches it.
    const onFind = (e) => {
      const id = e.detail?.id
      const hit = id === result.root.component_id || result.affected.some((a) => a.component_id === id)
      if (!hit) return
      e.detail.handled = true
      setFilter(null)
      setSelectedId(id === result.root.component_id ? null : id)
      document.querySelector('.graph')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    window.addEventListener('bib:select-first', onTour)
    window.addEventListener('bib:find', onFind)
    return () => {
      window.removeEventListener('bib:select-first', onTour)
      window.removeEventListener('bib:find', onFind)
    }
  }, [result])

  return (
    <>
      <Verdict result={result} onSelect={setSelectedId} />
      <SummaryStrip result={result} filter={filter} onFilter={setFilter} />
      <div className="workspace">
        <ImpactGraph result={result} view={view} onView={setView} selectedId={selectedId} onSelect={select} filter={filter} onFilter={setFilter} />
        <DetailPanel result={result} selectedId={selectedId} onSelect={setSelectedId} />
      </div>
      <RiskTable result={result} selectedId={selectedId} onSelect={select} filter={filter} onFilter={setFilter} />
    </>
  )
}

const HERO_KEY = 'bib.heroCompact'
const readCompact = () => {
  try { return localStorage.getItem(HERO_KEY) === '1' } catch { return false }
}
const writeCompact = (v) => {
  try { localStorage.setItem(HERO_KEY, v ? '1' : '0') } catch { /* storage unavailable */ }
}

export function AnalyzePage({ params, navigate }) {
  const { mode, change } = changeFromParams(params)
  // The big intro banner shrinks to a slim bar once someone has run a scenario.
  const [compact, setCompact] = useState(readCompact)
  const [touring, setTouring] = useState(false)
  const collapse = () => { setCompact(true); writeCompact(true) }
  useEffect(() => {
    const onTour = () => setTouring(true)
    window.addEventListener('bib:tour', onTour)
    return () => window.removeEventListener('bib:tour', onTour)
  }, [])

  const key = `${change.change_id}|${change.component_id}|${change.change_type}|${change.urgency}`
  // Recompute only when the change itself changes (params create a new object every render).
  const outcome = useMemo(() => {
    try {
      return { result: analyzeChange(model, change) }
    } catch (err) {
      return { error: err.message }
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const goPractice = (id) => { collapse(); navigate('analyze', { change: id }, { replace: true }) }
  const goWhatIf = (c) => { collapse(); navigate('analyze', { c: c.component_id, t: c.change_type, u: c.urgency }, { replace: true }) }
  const setMode = (m) => {
    if (m === mode) return
    if (m === 'whatif') goWhatIf({ component_id: change.component_id, change_type: change.change_type, urgency: change.urgency ?? 'Planned' })
    else goPractice(dataset.changes[0].change_id)
  }

  const bench = useMemo(() => {
    const r = runBenchmark(model, dataset.changes)
    return `${r.passed}/${r.changes}`
  }, [])

  const simulate = () => {
    const options = DRAMATIC.filter((d) => d.component_id !== change.component_id)
    const pick = options[Math.floor(Math.random() * options.length)] ?? DRAMATIC[0]
    goWhatIf({ component_id: pick.component_id, change_type: pick.change_type, urgency: 'Emergency' })
  }

  return (
    <main className="page">
      <Hero
        onSimulate={simulate}
        onTour={() => setTouring(true)}
        benchmark={bench}
        compact={compact}
        onExpand={() => { setCompact(false); writeCompact(false) }}
      />
      {touring && <Tour onClose={() => setTouring(false)} />}
      <div className="picker-row">
        <ChangePicker mode={mode} change={change} onPractice={goPractice} onWhatIf={goWhatIf} onMode={setMode} />
        {outcome.result && <ExportMenu result={outcome.result} />}
      </div>
      {outcome.error ? (
        <div className="card pad error" role="alert">Could not analyse this change: {outcome.error}</div>
      ) : (
        <AnalysisView key={key} result={outcome.result} />
      )}
    </main>
  )
}
