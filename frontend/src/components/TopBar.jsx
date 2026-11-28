const TABS = [
  ['analyze', 'Analyze'],
  ['batch', 'Batch run'],
  ['benchmark', 'Benchmark'],
  ['how', 'How it works'],
]

export function TopBar({ page, onNavigate, theme, onToggleTheme }) {
  return (
    <header className="topbar">
      <a className="brand" href="#/analyze" aria-label="Before It Breaks home">
        <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect x="1" y="1" width="30" height="30" rx="8" fill="var(--text)" />
          <path d="M9 22 L14 14 L18 18 L23 9" stroke="var(--bg)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="23" cy="9" r="2.6" fill="var(--high)" />
        </svg>
        <span className="brand-text">
          <strong>Before It Breaks</strong>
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
