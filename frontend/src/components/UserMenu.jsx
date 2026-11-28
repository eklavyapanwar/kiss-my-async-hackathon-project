// Signed-in user chip (top right) with a small menu: role, session end, admin link, sign out.
import { useEffect, useRef, useState } from 'react'
import { useAuth, ROLES } from '../lib/auth.jsx'

export function UserMenu() {
  const { user, logout, mode, expiresAt } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc) }
  }, [open])
  if (!user) return null
  const initials = (user.name || user.username).slice(0, 2).toUpperCase()

  return (
    <div ref={ref} className="user-menu">
      <button type="button" className={`user-chip user-${user.role}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar">{initials}</span>
        <span className="user-chip-text"><b>{user.name}</b><span>{ROLES[user.role]}</span></span>
      </button>
      {open && (
        <div className="user-pop" role="menu">
          <div className="user-pop-head">
            <span className="avatar avatar-lg">{initials}</span>
            <div><b>{user.name}</b><span>@{user.username} · {ROLES[user.role]}</span></div>
          </div>
          <div className="user-pop-meta">
            <span>{mode === 'server' ? 'Signed in with the API' : 'Demo mode (this browser only)'}</span>
            {expiresAt && <span>Session ends at {new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
          {user.role === 'admin' && <a role="menuitem" className="user-pop-item" href="#/admin" onClick={() => setOpen(false)}>Admin dashboard</a>}
          <button type="button" role="menuitem" className="user-pop-item user-pop-out" onClick={logout}>Sign out</button>
        </div>
      )}
    </div>
  )
}
