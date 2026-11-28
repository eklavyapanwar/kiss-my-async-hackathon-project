import { MenuButton } from './SideNav.jsx'
import { Search } from './Search.jsx'
import { UserMenu } from './UserMenu.jsx'
import { useAuth } from '../lib/auth.jsx'

export function TopBar({ menuOpen, onToggleMenu, theme, onToggleTheme, onSearch, page }) {
  const { user } = useAuth()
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
      {user?.role === 'admin' && (
        <a className={`icon-btn admin-btn ${page === 'admin' ? 'admin-btn-on' : ''}`} href="#/admin" aria-label="Admin portal" title="Admin portal">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6l-7-3Zm-2.5 9 1.8 1.8L15 10" /></svg>
          <span className="admin-btn-label">Admin</span>
        </a>
      )}
      <UserMenu />
    </header>
  )
}
