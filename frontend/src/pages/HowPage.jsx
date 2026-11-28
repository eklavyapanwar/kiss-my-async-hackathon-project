import { dataset, model } from '../lib/engine.js'

const HOW = {
  R1: 'We reverse every dependency edge, so the walk starts at the changed provider and moves to the services that consume it.',
  R2: 'The change type sets a contract scope. "Unavailable" crosses every first-hop edge; "API incompatible" crosses only API edges, and so on. "Schema incompatible" maps to Data contracts. Consumers on other contracts are listed as safe, with the reason.',
  R3: 'After the first hop there is no filter: once a consumer is broken, everything that depends on it is exposed, whatever the contract.',
  R4: 'Each edge gets a label: Hard + Confirmed/Observed = High, Soft + Confirmed/Observed = Degraded, Unknown strength or Inferred evidence = Uncertain. Blanks count as unknown.',
  R5: 'A path is as strong as its weakest edge (High > Degraded > Uncertain). We search High-only edges first, then Degraded, then Uncertain, so each service gets its strongest path. Every search keeps a visited set, so cycles stop, and Tarjan’s algorithm reports them.',
  R6: 'Every result carries a disclaimer: this is simulated exposure from documented dependencies and telemetry, not an outage prediction.',
}

const counts = (key) => model.edges.reduce((m, e) => ({ ...m, [e[key] ?? 'blank']: (m[e[key] ?? 'blank'] ?? 0) + 1 }), {})

export function HowPage() {
  const risk = counts('risk')
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1 className="h1">How it works</h1>
          <p className="muted">The six dataset rules, and exactly how the engine applies each one.</p>
        </div>
      </div>

      <section className="how-grid">
        {dataset.rules.map((r) => (
          <article key={r.rule} className="card pad rule">
            <span className="rule-id">{r.rule}</span>
            <h2 className="h3 rule-text">{r.description}</h2>
            <p className="muted">{HOW[r.rule]}</p>
          </article>
        ))}
      </section>

      <section className="how-two">
        <article className="card pad">
          <h2 className="h2">Confidence from telemetry</h2>
          <p className="muted">Telemetry never changes a risk label; it tells you how much to trust it.</p>
          <ul className="notes">
            <li>Start from evidence: Confirmed 95%, Observed 85%, Inferred 55%.</li>
            <li>Unknown strength multiplies by 0.6.</li>
            <li>Real traffic on the edge (3+ samples) adds 5 points; no telemetry multiplies by 0.75.</li>
            <li>A service&apos;s confidence is the product along its path: high from 75%, medium from 50%.</li>
            <li>Edges in the worst quarter of the fleet for failed calls are flagged as already unstable.</li>
          </ul>
        </article>
        <article className="card pad">
          <h2 className="h2">The data</h2>
          <ul className="notes">
            <li>{dataset.components.length} services in {new Set(dataset.components.map((c) => c.domain)).size} domains</li>
            <li>{dataset.dependencies.length} dependencies: {risk.High ?? 0} High, {risk.Degraded ?? 0} Degraded, {risk.Uncertain ?? 0} Uncertain edges</li>
            <li>{dataset.telemetry.length} telemetry observations over {model.telemetry.size} service pairs</li>
            <li>{dataset.changes.length} practice changes, all scored on the Benchmark page</li>
          </ul>
          <h3 className="h3 mt">Architecture</h3>
          <p className="muted">
            One pure-JavaScript engine is shared by this React app (runs in the browser, no server needed), the Node API
            (<code>/api/impact</code>, <code>/api/impact/batch</code>) and the command line tool used for unseen changes.
          </p>
        </article>
      </section>
    </main>
  )
}
