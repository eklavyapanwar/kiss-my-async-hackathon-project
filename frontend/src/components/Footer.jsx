// Site footer: brand, product and resource links, event info, and a bottom bar.
import { useAuth, canOpen } from '../lib/auth.jsx'
import { dataset } from '../lib/engine.js'

const REPO = 'https://github.com/revanshheda/kiss-my-async-hackathon-project'

export function Footer({ navigate, onTour }) {
  const { user, mode } = useAuth()
  const product = [
    ['analyze', 'Analyze a change'],
    ['batch', 'Batch run'],
    ['benchmark', 'Benchmark'],
    ['how', 'How it works'],
    ['admin', 'Admin portal'],
  ].filter(([id]) => canOpen(user, id))
  const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  return (
    <footer className="site-footer">
      <div className="site-footer-glow" aria-hidden="true" />
      <div className="site-footer-grid">
        <section className="sf-brand">
          <a className="brand sf-logo" href="#/analyze" aria-label="WillItBreak? home">
            <strong className="brand-name">
              <span className="brand-will">Will</span><span className="brand-it">It</span><span className="brand-break">Break</span><span className="brand-q" aria-hidden="true">?</span>
            </strong>
          </a>
          <p>See what a change will break before you ship it. Pick a service and a change, and get every downstream service at risk, the path it takes, and why.</p>
          <div className="sf-stats">
            <span><b>{dataset.components.length}</b> services</span>
            <span><b>{dataset.dependencies.length}</b> links</span>
            <span><b>{dataset.changes.length}/{dataset.changes.length}</b> benchmark</span>
          </div>
        </section>

        <nav className="sf-col" aria-label="Product">
          <h3>Product</h3>
          <ul>
            {product.map(([id, label]) => <li key={id}><button type="button" onClick={() => navigate(id)}>{label}</button></li>)}
            <li><button type="button" onClick={onTour}>Take the demo tour</button></li>
          </ul>
        </nav>

        <nav className="sf-col" aria-label="Resources">
          <h3>Resources</h3>
          <ul>
            <li><a href={REPO} target="_blank" rel="noreferrer">Source on GitHub ↗</a></li>
            <li><a href={`${REPO}#readme`} target="_blank" rel="noreferrer">README and API docs ↗</a></li>
            <li><button type="button" onClick={() => navigate('how')}>Scoring rules</button></li>
            <li><button type="button" onClick={() => navigate('benchmark')}>36 practice changes</button></li>
          </ul>
        </nav>

        <section className="sf-col sf-event">
          <h3>Built for</h3>
          <p className="sf-event-name">INNOVEDAM 2026</p>
          <p>PS-04 · Before It Breaks</p>
          <p className="muted">28 and 29 November 2026 · 24-hour hackathon</p>
          <span className={`sf-mode sf-mode-${mode}`}><i />{mode === 'server' ? 'Connected to the API' : 'Demo mode, runs in your browser'}</span>
        </section>
      </div>

      <div className="site-footer-bar">
        <span>© 2026 WillItBreak?</span>
        <span className="sf-disclaimer">Simulated risk exposure on fictional data, not a real outage prediction.</span>
        <button type="button" className="sf-top" onClick={toTop} aria-label="Back to top">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          Back to top
        </button>
      </div>
    </footer>
  )
}
