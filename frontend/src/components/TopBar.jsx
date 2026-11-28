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
          <span className="brand-name">
            <strong>WillItBreak</strong>
            {/* The question mark has tipped over and is lying on the ground. */}
            <svg className="brand-mark" viewBox="0 0 30 22" aria-hidden="true">
              <text className="brand-q" transform="translate(4 26.2) rotate(90)" x="-18.5" y="0">?</text>
              <path d="M27 14 l2.4 -1.6 M27.8 17.8 l2.8 -.3" stroke="currentColor" strokeOpacity=".4" strokeWidth="1.1" strokeLinecap="round" />
              <line x1="0" y1="21" x2="30" y2="21" stroke="currentColor" strokeOpacity=".3" strokeWidth="1.1" strokeLinecap="round" />
            </svg>
          </span>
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
