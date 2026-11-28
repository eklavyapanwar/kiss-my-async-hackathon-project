import { dataset, model } from '../lib/engine.js'

export function Hero({ onSimulate, onTour, benchmark, compact, onExpand }) {
  if (compact) {
    return (
      <section className="hero-bar" aria-label="Quick actions">
        <span className="hero-bar-title"><span aria-hidden="true">⚡</span> What breaks if we ship this?</span>
        <span className="hero-bar-stats muted small">
          {dataset.components.length} services · {model.edges.length} dependencies · <span className="text-safe">{benchmark} benchmark pass</span>
        </span>
        <span className="spacer" />
        <button type="button" className="btn btn-primary btn-sm" onClick={onSimulate}>Simulate another change</button>
        <button type="button" className="btn btn-sm" onClick={onTour}>Demo tour</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExpand} aria-label="Show the introduction">About</button>
      </section>
    )
  }
  return (
    <section className="hero" aria-label="Introduction">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-body">
        <span className="hero-eyebrow">PS-04 · Change impact simulator</span>
        <h1 className="hero-title">What breaks if we ship this?</h1>
        <p className="hero-sub">
          Pick any change to any of {dataset.components.length} services and watch the blast radius ripple through the dependency
          graph: who breaks, how badly, why, and what to do first.
        </p>
        <div className="hero-actions">
          <button type="button" className="hero-cta" onClick={onSimulate}>
            <span aria-hidden="true">⚡</span> Simulate a breaking change
          </button>
          <button type="button" className="hero-tour" onClick={onTour}>Take the 4-step tour</button>
          <a className="hero-link" href="#/benchmark">See the benchmark →</a>
        </div>
      </div>
      <ul className="hero-stats">
        <li><strong>{dataset.components.length}</strong><span>services</span></li>
        <li><strong>{model.edges.length}</strong><span>dependencies</span></li>
        <li><strong>{dataset.telemetry.length}</strong><span>telemetry signals</span></li>
        <li className="hero-stat-ok"><strong>{benchmark}</strong><span>practice changes pass</span></li>
      </ul>
    </section>
  )
}
