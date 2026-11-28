// Users tab: searchable, filterable list; a side drawer with the full profile; and an add-user dialog.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ROLES } from '../../lib/auth.jsx'
import { ACTION_LABEL, Avatar, Ico, RolePill, StatusPill, ago, fullTime, tempPassword } from './shared.jsx'

const EMPTY = { username: '', name: '', email: '', team: '', role: 'viewer', password: '' }

export function UsersTab({ users, audit, me, admin, onChanged, selected, onSelect, autoAdd, onAddDone }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('recent')
  const [adding, setAdding] = useState(false)
  const [menu, setMenu] = useState(null)

  useEffect(() => { if (autoAdd) { setAdding(true); onAddDone?.() } }, [autoAdd, onAddDone])

  const views = useMemo(() => {
    const counts = new Map()
    for (const e of audit) if (e.action === 'analysis.view') counts.set(e.actor, (counts.get(e.actor) ?? 0) + 1)
    return counts
  }, [audit])

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase()
    const list = users.filter((u) =>
      (role === 'all' || u.role === role) &&
      (status === 'all' || (status === 'active' ? !u.disabled : u.disabled)) &&
      (!query || `${u.username} ${u.name} ${u.email} ${u.team}`.toLowerCase().includes(query)))
    const by = {
      recent: (a, b) => (Date.parse(b.lastLoginAt ?? 0) || 0) - (Date.parse(a.lastLoginAt ?? 0) || 0),
      name: (a, b) => a.name.localeCompare(b.name),
      logins: (a, b) => (b.loginCount ?? 0) - (a.loginCount ?? 0),
    }[sort]
    return [...list].sort(by)
  }, [users, q, role, status, sort])

  const run = async (fn) => { try { await fn(); await onChanged() } catch (err) { onChanged(err.message, 'error') } }
  const selectedUser = users.find((u) => u.username === selected)

  return (
    <section className="portal-users">
      <div className="portal-toolbar card">
        <label className="portal-search">
          <Ico name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, username, email or team" aria-label="Search users" />
        </label>
        <div className="seg seg-sm" role="group" aria-label="Role">
          {[['all', 'All roles'], ['admin', 'Admins'], ['viewer', 'Viewers']].map(([k, v]) => (
            <button key={k} type="button" className={`seg-btn ${role === k ? 'seg-on' : ''}`} onClick={() => setRole(k)}>{v}</button>
          ))}
        </div>
        <div className="seg seg-sm" role="group" aria-label="Status">
          {[['all', 'Any status'], ['active', 'Active'], ['disabled', 'Disabled']].map(([k, v]) => (
            <button key={k} type="button" className={`seg-btn ${status === k ? 'seg-on' : ''}`} onClick={() => setStatus(k)}>{v}</button>
          ))}
        </div>
        <select className="portal-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="recent">Recently active</option>
          <option value="name">Name A to Z</option>
          <option value="logins">Most sign-ins</option>
        </select>
        <button type="button" className="btn btn-primary portal-add" onClick={() => setAdding(true)}><Ico name="plus" size={16} /> Add user</button>
      </div>

      <div className="card portal-table-wrap">
        <table className="table portal-table">
          <thead>
            <tr><th>User</th><th>Role</th><th>Team</th><th>Status</th><th>Last sign-in</th><th className="num">Sign-ins</th><th className="num">Analyses</th><th aria-label="Actions" /></tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.username} className={`portal-row ${u.username === selected ? 'portal-row-on' : ''} ${u.disabled ? 'portal-row-off' : ''}`} onClick={() => onSelect(u.username)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onSelect(u.username) }}>
                <td>
                  <div className="admin-user">
                    <Avatar user={u} />
                    <span className="admin-who"><b>{u.name}{u.username === me.username && <em className="you">you</em>}</b><span>{u.email || `@${u.username}`}</span></span>
                  </div>
                </td>
                <td><RolePill role={u.role} /></td>
                <td className="muted">{u.team || '—'}</td>
                <td><StatusPill disabled={u.disabled} /></td>
                <td className="muted" title={fullTime(u.lastLoginAt)}>{ago(u.lastLoginAt)}</td>
                <td className="num">{u.loginCount ?? 0}</td>
                <td className="num">{views.get(u.username) ?? 0}</td>
                <td className="portal-actions" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="icon-ghost" aria-label={`Actions for ${u.username}`} onClick={() => setMenu(menu === u.username ? null : u.username)}><Ico name="more" /></button>
                  {menu === u.username && (
                    <RowMenu onClose={() => setMenu(null)} items={[
                      ['View profile', () => onSelect(u.username)],
                      [u.disabled ? 'Enable account' : 'Disable account', () => run(() => admin.update(u.username, { disabled: !u.disabled }))],
                      ['Sign out everywhere', () => run(() => admin.update(u.username, { revokeSessions: true }))],
                      [u.role === 'admin' ? 'Make viewer' : 'Make admin', () => run(() => admin.update(u.username, { role: u.role === 'admin' ? 'viewer' : 'admin' }))],
                    ]} />
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={8} className="portal-empty">No users match these filters.</td></tr>}
          </tbody>
        </table>
      </div>

      {selectedUser && (
        <UserDrawer key={selectedUser.username} user={selectedUser} audit={audit} me={me} admin={admin} onChanged={onChanged} onClose={() => onSelect(null)} />
      )}
      {adding && <AddUserDialog admin={admin} onClose={() => setAdding(false)} onDone={async (u) => { setAdding(false); await onChanged(`Added ${u.username}.`); onSelect(u.username) }} />}
    </section>
  )
}

function RowMenu({ items, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => { if (!ref.current?.contains(e.target)) onClose() }
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc) }
  }, [onClose])
  return (
    <div ref={ref} className="row-menu" role="menu">
      {items.map(([label, fn]) => <button key={label} type="button" role="menuitem" onClick={() => { fn(); onClose() }}>{label}</button>)}
    </div>
  )
}

function UserDrawer({ user, audit, me, admin, onChanged, onClose }) {
  const [form, setForm] = useState({ name: user.name, email: user.email ?? '', team: user.team ?? '', role: user.role })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [temp, setTemp] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copied, setCopied] = useState(false)
  const isMe = user.username === me.username

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const mine = useMemo(() => audit.filter((e) => e.actor === user.username || [user.username, `${user.username}:`, `${user.username} (`].some((p) => e.detail === p || (p !== user.username && e.detail?.startsWith(p)))), [audit, user.username])
  const stat = (a) => audit.filter((e) => e.actor === user.username && e.action === a).length
  const dirty = form.name !== user.name || form.email !== (user.email ?? '') || form.team !== (user.team ?? '') || form.role !== user.role

  const act = async (fn, msg) => {
    setBusy(true); setErr('')
    try { await fn(); await onChanged(msg) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const save = () => {
    const patch = {}
    for (const k of ['name', 'email', 'team', 'role']) if (form[k] !== (user[k] ?? '')) patch[k] = form[k]
    act(() => admin.update(user.username, patch), `Saved ${user.username}.`)
  }
  const reset = () => {
    const pw = tempPassword()
    act(async () => { await admin.update(user.username, { password: pw }); setTemp(pw) }, `New password set for ${user.username}.`)
  }
  const copy = async () => { try { await navigator.clipboard.writeText(temp); setCopied(true) } catch { /* clipboard blocked */ } }

  return createPortal(
    <>
      <div className="drawer-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${user.name} profile`}>
        <header className="drawer-head">
          <Avatar user={user} size="xl" />
          <div className="drawer-title">
            <h2>{user.name}</h2>
            <span>@{user.username}{user.email ? ` · ${user.email}` : ''}</span>
            <div className="drawer-pills"><RolePill role={user.role} /><StatusPill disabled={user.disabled} />{isMe && <span className="you">you</span>}</div>
          </div>
          <button type="button" className="icon-ghost drawer-x" onClick={onClose} aria-label="Close"><Ico name="x" /></button>
        </header>

        {err && <div className="drawer-err" role="alert">{err}</div>}

        <div className="drawer-stats">
          <div><b>{user.loginCount ?? 0}</b><span>sign-ins</span></div>
          <div><b>{stat('analysis.view')}</b><span>analyses</span></div>
          <div><b>{stat('export')}</b><span>exports</span></div>
          <div><b>{stat('batch.run')}</b><span>batch runs</span></div>
        </div>

        <section className="drawer-sec">
          <h3>Profile</h3>
          <div className="drawer-form">
            <label><span>Display name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label><span>Email</span><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@company.com" /></label>
            <label><span>Team</span><input value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} placeholder="e.g. Platform" /></label>
            <label><span>Role</span>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <div className="drawer-row">
            <button type="button" className="btn btn-primary" disabled={!dirty || busy} onClick={save}>Save changes</button>
            {dirty && <button type="button" className="btn btn-ghost" onClick={() => setForm({ name: user.name, email: user.email ?? '', team: user.team ?? '', role: user.role })}>Undo</button>}
          </div>
          <dl className="drawer-meta">
            <div><dt>Created</dt><dd>{fullTime(user.createdAt)}</dd></div>
            <div><dt>Last sign-in</dt><dd>{fullTime(user.lastLoginAt)} <span className="muted">({ago(user.lastLoginAt)})</span></dd></div>
            <div><dt>Password changed</dt><dd>{user.passwordChangedAt ? fullTime(user.passwordChangedAt) : 'Never (initial password)'}</dd></div>
          </dl>
        </section>

        <section className="drawer-sec">
          <h3>Access</h3>
          <div className="drawer-access">
            <div>
              <b>Account {user.disabled ? 'disabled' : 'active'}</b>
              <span>{user.disabled ? 'This person cannot sign in.' : 'This person can sign in.'}</span>
            </div>
            <button type="button" className={`toggle ${user.disabled ? '' : 'toggle-on'}`} role="switch" aria-checked={!user.disabled} disabled={busy || isMe}
              onClick={() => act(() => admin.update(user.username, { disabled: !user.disabled }), `${user.username} ${user.disabled ? 'enabled' : 'disabled'}.`)}>
              <span />
            </button>
          </div>
          <div className="drawer-actions">
            <button type="button" className="btn" disabled={busy} onClick={reset}><Ico name="key" size={16} /> Reset password</button>
            <button type="button" className="btn" disabled={busy} onClick={() => act(() => admin.update(user.username, { revokeSessions: true }), `${user.username} was signed out everywhere.`)}><Ico name="logout" size={16} /> Sign out everywhere</button>
            {!isMe && (
              <button type="button" className={`btn btn-danger ${confirmDelete ? 'btn-danger-on' : ''}`} disabled={busy}
                onClick={() => (confirmDelete ? act(async () => { await admin.remove(user.username); onClose() }, `Deleted ${user.username}.`) : setConfirmDelete(true))}
                onBlur={() => setConfirmDelete(false)}>
                <Ico name="trash" size={16} /> {confirmDelete ? 'Click again to delete' : 'Delete user'}
              </button>
            )}
          </div>
          {temp && (
            <div className="temp-pw">
              <span>New temporary password (shown once). Share it privately; they should change it after signing in.</span>
              <div><code>{temp}</code><button type="button" className="btn" onClick={copy}><Ico name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Copied' : 'Copy'}</button></div>
            </div>
          )}
        </section>

        <section className="drawer-sec">
          <h3>Recent activity</h3>
          {mine.length === 0 ? <p className="muted">No activity recorded yet.</p> : (
            <ol className="timeline">
              {mine.slice(0, 14).map((e, i) => (
                <li key={`${e.at}-${i}`} className={e.ok ? '' : 'tl-bad'}>
                  <span className="tl-dot" />
                  <div><b>{ACTION_LABEL[e.action] ?? e.action}</b>{e.actor !== user.username && <span className="muted"> by {e.actor}</span>}<span className="tl-detail">{e.detail}</span></div>
                  <time title={fullTime(e.at)}>{ago(e.at)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </aside>
    </>,
    document.body,
  )
}

function AddUserDialog({ admin, onClose, onDone }) {
  const [form, setForm] = useState({ ...EMPTY, password: tempPassword() })
  const [show, setShow] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { onDone(await admin.create(form)) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return createPortal(
    <div className="modal-scrim" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Add a user" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className="modal-head"><h2>Add a user</h2><button type="button" className="icon-ghost" onClick={onClose} aria-label="Close"><Ico name="x" /></button></header>
        {err && <div className="drawer-err" role="alert">{err}</div>}
        <div className="drawer-form">
          <label><span>Username</span><input autoFocus value={form.username} onChange={set('username')} placeholder="e.g. priya.s" autoComplete="off" /></label>
          <label><span>Display name</span><input value={form.name} onChange={set('name')} placeholder="Priya Sharma" autoComplete="off" /></label>
          <label><span>Email</span><input type="email" value={form.email} onChange={set('email')} placeholder="priya@company.com" autoComplete="off" /></label>
          <label><span>Team</span><input value={form.team} onChange={set('team')} placeholder="Payments" autoComplete="off" /></label>
        </div>
        <div className="role-cards" role="radiogroup" aria-label="Role">
          {[['viewer', 'Viewer', 'Analyse single changes, view benchmark'], ['admin', 'Admin', 'Everything, including users and exports']].map(([k, v, d]) => (
            <button key={k} type="button" role="radio" aria-checked={form.role === k} className={`role-card ${form.role === k ? 'role-card-on' : ''}`} onClick={() => setForm({ ...form, role: k })}>
              <b>{v}</b><span>{d}</span>
            </button>
          ))}
        </div>
        <label className="drawer-form-full"><span>Temporary password</span>
          <span className="pw-row">
            <input type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete="new-password" />
            <button type="button" className="btn" onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button>
            <button type="button" className="btn" onClick={() => setForm({ ...form, password: tempPassword() })}>Generate</button>
          </span>
        </label>
        <footer className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Adding…' : 'Add user'}</button>
        </footer>
      </form>
    </div>,
    document.body,
  )
}
