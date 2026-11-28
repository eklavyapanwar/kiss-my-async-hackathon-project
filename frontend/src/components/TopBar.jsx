const TABS = [
  ['analyze', 'Analyze'],
  ['batch', 'Batch run'],
  ['benchmark', 'Benchmark'],
  ['how', 'How it works'],
]

export function TopBar({ page, onNavigate, theme, onToggleTheme }) {
  return (
    <header className="topbar">
      <a className="brand" href="#/analyze" aria-label="WillItBreak? home">
        <span className="brand-text">
          <strong className="brand-name">
            WillItBreak
            {/* The question mark is tipping over, its foot resting on the end of the k. */}
            <span className="brand-q" aria-hidden="true">?</span>
          </strong>
          <span className="brand-sub">Change impact for 60 services</span>
        </span>
      </a>
      <nav className="tabs" aria-label="Main">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`tab ${page === id ? 'tab-active' : ''}`}
            aria-current={page === id ? 'page' : undefined}
            onClick={() => onNavigate(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      <button type="button" className="icon-btn" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><g stroke="currentColor" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${a} 12 12)`} />)}</g></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor" /></svg>
        )}
      </button>
    </header>
  )
}
