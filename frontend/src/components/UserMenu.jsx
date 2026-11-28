// Signed-in user chip (top right) with a menu: profile, session, admin portal shortcuts,
// change password and sign out.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth, ROLES } from '../lib/auth.jsx'
import { Avatar, Ico } from './admin/shared.jsx'

export function UserMenu() {
  const { user, logout, mode, expiresAt } = useAuth()
  const [open, setOpen] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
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
  const isAdmin = user.role === 'admin'
  const item = (href, icon, label, sub) => (
    <a role="menuitem" className="user-pop-item" href={href} onClick={() => setOpen(false)}>
      <Ico name={icon} size={16} /><span><b>{label}</b>{sub && <small>{sub}</small>}</span>
    </a>
  )

  return (
    <div ref={ref} className="user-menu">
      <button type="button" className={`user-chip user-${user.role}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <Avatar user={user} />
        <span className="user-chip-text"><b>{user.name}</b><span>{ROLES[user.role]}</span></span>
      </button>
      {open && (
        <div className="user-pop" role="menu">
          <div className="user-pop-head">
            <Avatar user={user} size="lg" />
            <div><b>{user.name}</b><span>{user.email || `@${user.username}`}</span><span>{ROLES[user.role]}{user.team ? ` · ${user.team}` : ''}</span></div>
          </div>
          <div className="user-pop-meta">
            <span>{mode === 'server' ? 'Signed in with the API' : 'Demo mode (this browser only)'}</span>
            {expiresAt && <span>Session ends at {new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
          {isAdmin && (
            <>
              <div className="user-pop-label">Admin portal</div>
              {item('#/admin', 'grid', 'Overview', 'Stats and recent activity')}
              {item('#/admin?tab=users', 'users', 'Users', 'Roles, status, passwords')}
              {item('#/admin?tab=activity', 'activity', 'Activity log', 'Who did what, CSV export')}
              <div className="user-pop-sep" />
            </>
          )}
          <button type="button" role="menuitem" className="user-pop-item" onClick={() => { setOpen(false); setPwOpen(true) }}>
            <Ico name="key" size={16} /><span><b>Change password</b></span>
          </button>
          <button type="button" role="menuitem" className="user-pop-item user-pop-out" onClick={logout}>
            <Ico name="logout" size={16} /><span><b>Sign out</b></span>
          </button>
        </div>
      )}
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  )
}

function ChangePassword({ onClose }) {
  const { changePassword } = useAuth()
  const [f, setF] = useState({ current: '', next: '', again: '' })
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (f.next !== f.again) return setErr('The two new passwords do not match.')
    setBusy(true)
    try { await changePassword(f.current, f.next); setDone(true) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return createPortal(
    <div className="modal-scrim" onClick={onClose}>
      <form className="modal modal-sm" role="dialog" aria-modal="true" aria-label="Change password" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className="modal-head"><h2>Change password</h2><button type="button" className="icon-ghost" onClick={onClose} aria-label="Close"><Ico name="x" /></button></header>
        {done ? (
          <>
            <p className="sec-ok"><Ico name="check" /> Password changed. Your other sessions were signed out.</p>
            <footer className="modal-foot"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></footer>
          </>
        ) : (
          <>
            {err && <div className="drawer-err" role="alert">{err}</div>}
            <div className="drawer-form drawer-form-1">
              <label><span>Current password</span><input type="password" autoFocus value={f.current} onChange={set('current')} autoComplete="current-password" /></label>
              <label><span>New password (8+ characters)</span><input type="password" value={f.next} onChange={set('next')} autoComplete="new-password" /></label>
              <label><span>New password again</span><input type="password" value={f.again} onChange={set('again')} autoComplete="new-password" /></label>
            </div>
            <footer className="modal-foot">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy || !f.current || !f.next}>{busy ? 'Saving…' : 'Change password'}</button>
            </footer>
          </>
        )}
      </form>
    </div>,
    document.body,
  )
}
