import { useMemo, useRef, useState } from 'react'
import { OverallBadge } from '../components/RiskBadge.jsx'
import { model, analyzeChange, componentById } from '../lib/engine.js'
import { parseText, parseFile, toCsv } from '../lib/batch.js'
import { download, toMarkdown } from '../lib/report.js'
import { Collisions } from '../components/Collisions.jsx'
import { useAuth } from '../lib/auth.jsx'

const SAMPLE = `change_id,component_id,change_type,urgency
U001,S006,Event incompatible,Planned
U002,S034,Unavailable,Emergency
U003,S024,Auth incompatible,Emergency
U004,S060,API incompatible,Planned`

export function BatchPage({ navigate }) {
  const { record } = useAuth()
  const [text, setText] = useState(SAMPLE)
  const [changes, setChanges] = useState(() => parseText(SAMPLE))
  const [error, setError] = useState(null)
  const [fileName, setFileName] = useState(null)
  const fileRef = useRef(null)

  const runText = () => {
    try {
      const parsed = parseText(text)
      setChanges(parsed)
      setFileName(null)
      record('batch.run', `${parsed.length} pasted change(s)`)
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const parsed = await parseFile(file)
      setChanges(parsed)
      setFileName(file.name)
      record('batch.run', `${parsed.length} change(s) from ${file.name}`)
      setError(null)
    } catch (err) {
      setError(`Could not read ${file.name}: ${err.message}`)
    }
    e.target.value = ''
  }

  const results = useMemo(() => {
    const t0 = performance.now()
    const rows = changes.map((c, i) => {
      try {
        return { input: c, result: analyzeChange(model, c) }
      } catch (err) {
        return { input: c, error: err.message, index: i }
      }
    })
    return { rows, ms: performance.now() - t0 }
  }, [changes])

  const ok = results.rows.filter((r) => r.result)
  const summaryRows = results.rows.map((r, i) => ({
    change_id: r.input.change_id ?? `row${i + 1}`,
    component_id: r.input.component_id,
    change_type: r.input.change_type,
    urgency: r.input.urgency,
    overall_risk: r.result?.summary.overallRisk ?? 'ERROR',
    affected: r.result?.summary.affectedCount ?? '',
    high: r.result?.summary.byRisk.High ?? '',
    degraded: r.result?.summary.byRisk.Degraded ?? '',
    uncertain: r.result?.summary.byRisk.Uncertain ?? '',
    direct: r.result?.summary.direct ?? '',
    indirect: r.result?.summary.indirect ?? '',
    affected_ids: r.result?.affected.map((a) => `${a.component_id}:${a.risk}`).join(' ') ?? r.error,
  }))

  const open = (c) => navigate('analyze', { c: c.component_id, t: c.change_type, u: c.urgency || 'Planned' })

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1 className="h1">Batch run</h1>
          <p className="muted">Paste or upload unseen changes and analyse them all at once. Accepts CSV, JSON, or an .xlsx with a Changes sheet.</p>
        </div>
        {ok.length > 0 && (
          <div className="export">
            <button type="button" className="btn" onClick={() => { record('export', 'batch-summary.csv'); download('batch-summary.csv', toCsv(summaryRows), 'text/csv') }}>Summary (.csv)</button>
            <button type="button" className="btn" onClick={() => { record('export', 'batch-results.json'); download('batch-results.json', JSON.stringify(results.rows.map((r) => r.result ?? { input: r.input, error: r.error }), null, 2), 'application/json') }}>Full (.json)</button>
            <button type="button" className="btn" onClick={() => { record('export', 'batch-report.md'); download('batch-report.md', ok.map((r) => toMarkdown(r.result)).join('\n---\n\n'), 'text/markdown') }}>Report (.md)</button>
          </div>
        )}
      </div>

      <section className="card pad batch-input">
        <label className="field">
          <span className="field-label">Changes (one per line: change_id, component_id, change_type, urgency)</span>
          <textarea className="mono" rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </label>
        <div className="batch-actions">
          <button type="button" className="btn btn-primary" onClick={runText}>Analyse pasted changes</button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Upload file…</button>
          <input ref={fileRef} type="file" accept=".csv,.json,.xlsx,.txt,.tsv" hidden onChange={onFile} />
          {fileName && <span className="muted small">Loaded {fileName}</span>}
          <span className="muted small push">{results.rows.length} change(s) analysed in {results.ms.toFixed(1)} ms</span>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {ok.length > 1 && <Collisions rows={results.rows} />}

      <section className="card table-card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Change</th><th>Service</th><th>Type</th><th>Urgency</th><th>Overall</th>
                <th className="num">Affected</th><th className="num">High</th><th className="num" title="Degraded">Slows down</th><th className="num" title="Uncertain">Not sure</th>
                <th>Most exposed</th><th />
              </tr>
            </thead>
            <tbody>
              {results.rows.map((r, i) => (
                <tr key={`${r.input.change_id}-${i}`}>
                  <td><code>{r.input.change_id ?? `#${i + 1}`}</code></td>
                  <td><code>{r.input.component_id}</code> <span className="cell-name">{componentById.get(r.input.component_id)?.name}</span></td>
                  <td>{r.input.change_type}</td>
                  <td>{r.input.urgency ?? '-'}</td>
                  {r.error ? (
                    <td colSpan={6} className="error">{r.error}</td>
                  ) : (
                    <>
                      <td><OverallBadge value={r.result.summary.overallRisk} size="sm" /></td>
                      <td className="num">{r.result.summary.affectedCount}</td>
                      <td className="num text-high">{r.result.summary.byRisk.High}</td>
                      <td className="num text-degraded">{r.result.summary.byRisk.Degraded}</td>
                      <td className="num text-uncertain">{r.result.summary.byRisk.Uncertain}</td>
                      <td className="cell-path mono">{r.result.affected.slice(0, 4).map((a) => a.component_id).join(', ')}{r.result.affected.length > 4 ? ', …' : ''}</td>
                    </>
                  )}
                  <td>{!r.error && <button type="button" className="btn btn-sm" onClick={() => open(r.input)}>Open</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
