// Admin dashboard: who can sign in, what they did, and the state of the system.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, ROLES } from '../lib/auth.jsx'
import { dataset, model } from '../lib/engine.js'

const ACTION_LABEL = {
  login: 'Signed in',
  logout: 'Signed out',
  'login.failed': 'Failed sign-in',
  'login.locked': 'Locked out',
  'access.denied': 'Access denied',
  'user.create': 'Created user',
  'user.update': 'Changed user',
  'analysis.view': 'Viewed analysis',
  'batch.run': 'Ran batch',
  export: 'Exported',
}
const ago = (iso) => {
  if (!iso) return 'never'
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return new Date(iso).toLocaleDateString()
}
const initials = (u) => (u.name || u.username).split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

export function AdminPage() {
  const { admin, mode, user: me, expiresAt } = useAuth()
  const [users, setUsers] = useState([])
  const [audit, setAudit] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ username: '', name: '', role: 'viewer', password: '' })
  const [logFilter, setLogFilter] = useState('all')

  const refresh = useCallback(async () => {
    try {
      const [u, a] = await Promise.all([admin.users(), admin.audit()])
      setUsers(u); setAudit(a); setError('')
    } catch (err) { setError(err.message) }
  }, [admin])
  useEffect(() => { refresh() }, [refresh])

  const act = async (fn, ok) => {
    setError(''); setNotice('')
    try { await fn(); setNotice(ok); await refresh() } catch (err) { setError(err.message) }
  }
  const create = (e) => {
    e.preventDefault()
    act(async () => { await admin.create(form); setForm({ username: '', name: '', role: 'viewer', password: '' }) }, `Added ${form.username.trim().toLowerCase()}.`)
  }

  const today = new Date().toISOString().slice(0, 10)
  const stats = useMemo(() => ({
    users: users.length,
    active: users.filter((u) => !u.disabled).length,
    admins: users.filter((u) => u.role === 'admin' && !u.disabled).length,
    views: audit.filter((e) => e.action === 'analysis.view' && e.at.startsWith(today)).length,
    failed: audit.filter((e) => !e.ok && e.at.startsWith(today)).length,
  }), [users, audit, today])
  const shown = audit.filter((e) => logFilter === 'all' || (logFilter === 'security' ? /login|access|user/.test(e.action) : !/login|access|user/.test(e.action))).slice(0, 60)

  return (
    <main className="page admin">
      <div className="page-head">
        <div>
          <h1 className="h1">Admin dashboard</h1>
          <p className="muted">Who can sign in, what they did, and how access is enforced.</p>
        </div>
        <span className={`mode-badge mode-${mode}`}>{mode === 'server' ? 'Server auth' : 'Demo mode'}</span>
      </div>

      {error && <div className="card pad error" role="alert">{error}</div>}
      {notice && !error && <div className="admin-notice" role="status">{notice}</div>}

      <section className="admin-stats">
        <div className="card admin-stat"><span>Users</span><b>{stats.users}</b><small>{stats.active} active</small></div>
        <div className="card admin-stat"><span>Admins</span><b>{stats.admins}</b><small>can manage users</small></div>
        <div className="card admin-stat"><span>Analyses today</span><b>{stats.views}</b><small>across all users</small></div>
        <div className="card admin-stat"><span>Failed sign-ins today</span><b className={stats.failed ? 'admin-warn' : ''}>{stats.failed}</b><small>5 in a row locks for 1 min</small></div>
      </section>

      <div className="admin-grid">
        <section className="card admin-users">
          <div className="admin-head"><h2>Users and roles</h2><span className="muted">{users.length} accounts</span></div>
          <table className="table admin-table">
            <thead><tr><th>User</th><th>Role</th><th>Last sign-in</th><th>Status</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.username} className={u.disabled ? 'admin-off' : ''}>
                  <td>
                    <div className="admin-user">
                      <span className="avatar">{initials(u)}</span>
                      <span className="admin-who"><b>{u.name}</b><span>{u.username}{u.username === me.username ? ' · you' : ''}</span></span>
                    </div>
                  </td>
                  <td>
                    <select value={u.role} onChange={(e) => act(() => admin.update(u.username, { role: e.target.value }), `${u.username} is now ${ROLES[e.target.value]}.`)} aria-label={`Role for ${u.username}`}>
                      {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="muted">{ago(u.lastLoginAt)}</td>
                  <td>
                    <button type="button" className={`toggle ${u.disabled ? '' : 'toggle-on'}`} role="switch" aria-checked={!u.disabled} aria-label={`${u.disabled ? 'Enable' : 'Disable'} ${u.username}`}
                      onClick={() => act(() => admin.update(u.username, { disabled: !u.disabled }), `${u.username} ${u.disabled ? 'enabled' : 'disabled'}.`)}>
                      <span />
                    </button>
                    <span className="toggle-label">{u.disabled ? 'Disabled' : 'Active'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <form className="admin-add" onSubmit={create}>
            <h3>Add a user</h3>
            <div className="admin-add-row">
              <input placeholder="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" />
              <input placeholder="Display name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="off" />
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} aria-label="Role">
                {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="password" placeholder="Temporary password (8+)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
              <button type="submit" className="btn btn-primary">Add user</button>
            </div>
          </form>
        </section>

        <section className="card admin-access">
          <div className="admin-head"><h2>What each role can do</h2></div>
          <table className="table admin-matrix">
            <thead><tr><th /><th>Admin</th><th>Viewer</th></tr></thead>
            <tbody>
              {[
                ['Analyze a change', true, true],
                ['Benchmark and How it works', true, true],
                ['Batch run unseen changes', true, false],
                ['Export reports (Markdown, JSON, CSV)', true, false],
                ['Manage users and roles', true, false],
                ['Read the audit log', true, false],
              ].map(([what, a, v]) => (
                <tr key={what}><td>{what}</td><td>{a ? '✓' : '—'}</td><td>{v ? '✓' : '—'}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="admin-sys">
            <div><span>Auth mode</span><b>{mode === 'server' ? 'Server (scrypt + signed tokens)' : 'Demo (this browser only)'}</b></div>
            <div><span>Your session ends</span><b>{expiresAt ? new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</b></div>
            <div><span>Dataset</span><b>{dataset.components.length} services · {model.edges.length} links · {dataset.changes.length} practice changes</b></div>
          </div>
        </section>
      </div>

      <section className="card admin-log">
        <div className="admin-head">
          <h2>Audit log</h2>
          <div className="seg" role="tablist" aria-label="Filter log">
            {[['all', 'All'], ['security', 'Security'], ['activity', 'Activity']].map(([k, v]) => (
              <button key={k} type="button" role="tab" aria-selected={logFilter === k} className={`seg-btn ${logFilter === k ? 'seg-on' : ''}`} onClick={() => setLogFilter(k)}>{v}</button>
            ))}
          </div>
          <button type="button" className="btn" onClick={refresh}>Refresh</button>
        </div>
        {shown.length === 0 ? <p className="muted pad">Nothing yet.</p> : (
          <ul className="log-list">
            {shown.map((e, i) => (
              <li key={`${e.at}-${i}`} className={e.ok ? '' : 'log-bad'}>
                <span className="log-dot" />
                <span className="log-when" title={new Date(e.at).toLocaleString()}>{ago(e.at)}</span>
                <b className="log-who">{e.actor}</b>
                <span className="log-what">{ACTION_LABEL[e.action] ?? e.action}</span>
                <span className="log-detail">{e.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
