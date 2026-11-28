import { Fragment, useState } from 'react'
import { OverallBadge } from '../components/RiskBadge.jsx'
import { CountUp } from '../components/CountUp.jsx'
import { model, dataset, runBenchmark, componentById } from '../lib/engine.js'

function run() {
  const t0 = performance.now()
  const report = runBenchmark(model, dataset.changes)
  return { ...report, totalMs: performance.now() - t0, at: new Date() }
}

export function BenchmarkPage({ navigate }) {
  const [report, setReport] = useState(run)
  const [open, setOpen] = useState(null)
  const failed = report.rows.filter((r) => !r.pass)
  const checkNames = report.rows[0]?.checks.map((c) => c.name) ?? []

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1 className="h1">Benchmark</h1>
          <p className="muted">All 36 practice changes, run live in your browser and scored against the dataset rules.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setReport(run())}>Run again</button>
      </div>

      <section className="bench-hero">
        <div key={report.at.getTime()} className={`card bench-score ${failed.length ? 'bench-fail' : 'bench-pass'}`}>
          <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="50" className="ring-track" />
            <circle cx="60" cy="60" r="50" className="ring-fill" style={{ strokeDashoffset: 314 * (1 - report.passRate / 100) }} />
          </svg>
          <div className="bench-score-text">
            <span className="stat-label">Changes passing</span>
            <span className="bench-big"><CountUp value={report.passed} /><span className="bench-of">/{report.changes}</span></span>
            <span className="bench-rate"><CountUp value={report.passRate} suffix="%" /> rule-conformant</span>
          </div>
        </div>
        <div className="card stat">
          <span className="stat-label">Rule checks</span>
          <span className="stat-value">{report.checks.passed}/{report.checks.total}</span>
          <span className="stat-foot">{checkNames.length} checks per change</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Speed</span>
          <span className="stat-value">{report.avgMs} ms</span>
          <span className="stat-foot">average per change · whole run {report.totalMs.toFixed(0)} ms</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Last run</span>
          <span className="stat-value small-value">{report.at.toLocaleTimeString()}</span>
          <span className="stat-foot">in this browser, no server</span>
        </div>
      </section>

      <section className="card pad how-scored">
        <h2 className="h2">How it is scored</h2>
        <p className="muted">
          The dataset ships no answer key, so every change is compared with an independent brute-force oracle that walks every
          simple path from the changed service and applies the rules literally. On top of that, each result must pass these checks:
        </p>
        <ol className="checks-list">
          {checkNames.map((n) => <li key={n}>{n}</li>)}
        </ol>
      </section>

      <section className="card table-card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Change</th><th>Service</th><th>Type</th><th>Overall</th>
                <th className="num">Affected</th><th className="num">High</th><th className="num" title="Degraded">Slows down</th><th className="num" title="Uncertain">Not sure</th>
                <th className="num">Cycles</th><th className="num">ms</th><th>Result</th><th />
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => (
                <Fragment key={r.change_id}>
                  <tr onClick={() => setOpen(open === r.change_id ? null : r.change_id)} className={open === r.change_id ? 'row-selected' : ''} aria-expanded={open === r.change_id}>
                    <td><code>{r.change_id}</code></td>
                    <td><code>{r.component_id}</code> <span className="cell-name">{componentById.get(r.component_id)?.name}</span></td>
                    <td>{r.change_type}</td>
                    <td><OverallBadge value={r.overallRisk} size="sm" /></td>
                    <td className="num">{r.affected}</td>
                    <td className="num text-high">{r.byRisk.High}</td>
                    <td className="num text-degraded">{r.byRisk.Degraded}</td>
                    <td className="num text-uncertain">{r.byRisk.Uncertain}</td>
                    <td className="num">{r.cycles}</td>
                    <td className="num">{r.ms}</td>
                    <td><span className={`result ${r.pass ? 'result-pass' : 'result-fail'}`}>{r.pass ? '✓ Pass' : '✗ Fail'}</span></td>
                    <td>
                      <button type="button" className="btn btn-sm" onClick={(e) => { e.stopPropagation(); navigate('analyze', { change: r.change_id }) }}>Open</button>
                    </td>
                  </tr>
                  {open === r.change_id && (
                    <tr className="row-detail">
                      <td colSpan={12}>
                        <ul className="check-grid">
                          {r.checks.map((c) => (
                            <li key={c.name} className={c.ok ? 'ok' : 'bad'}>
                              <span aria-hidden="true">{c.ok ? '✓' : '✗'}</span> {c.name}{c.detail && <span className="muted"> ({c.detail})</span>}
                            </li>
                          ))}
                        </ul>
                        <p className="muted small">Oracle explored {r.oraclePaths} path(s).</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
