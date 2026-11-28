import { MenuButton } from './SideNav.jsx'
import { Search } from './Search.jsx'
import { UserMenu } from './UserMenu.jsx'

export function TopBar({ menuOpen, onToggleMenu, theme, onToggleTheme, onSearch }) {
  return (
    <header className="topbar">
      <MenuButton open={menuOpen} onClick={onToggleMenu} />
      <a className="brand" href="#/analyze" aria-label="WillItBreak? home">
        <span className="brand-text">
          <strong className="brand-name">
            <span className="brand-will">Will</span>
            <span className="brand-it">It</span>
            <span className="brand-break">Break</span>
            {/* The question mark is tipping over, its foot resting on the end of the k. */}
            <span className="brand-q" aria-hidden="true">?</span>
          </strong>
          <span className="brand-sub">Change impact for 60 services</span>
        </span>
      </a>
      <Search onPick={onSearch} />
      <button type="button" className="icon-btn" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><g stroke="currentColor" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${a} 12 12)`} />)}</g></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor" /></svg>
        )}
      </button>
      <UserMenu />
    </header>
  )
}
