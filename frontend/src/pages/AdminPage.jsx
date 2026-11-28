// Admin portal: Overview, Users, Activity, Security and System tabs, driven by #/admin?tab=…
// Everything refreshes on its own every 15 seconds, and works the same in server and demo mode.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../lib/auth.jsx'
import { dataset, model } from '../lib/engine.js'
import { UsersTab } from '../components/admin/Users.jsx'
import { ACTION_GROUP, ACTION_LABEL, Avatar, Ico, ago, fullTime } from '../components/admin/shared.jsx'

const TABS = [
  ['overview', 'Overview', 'grid'],
  ['users', 'Users', 'users'],
  ['activity', 'Activity', 'activity'],
  ['security', 'Security', 'shield'],
  ['system', 'System', 'server'],
]
const REFRESH_MS = 15000
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function AdminPage({ params = {}, navigate }) {
  const { admin, mode, user: me, expiresAt } = useAuth()
  const tab = TABS.some(([k]) => k === params.tab) ? params.tab : 'overview'
  const [users, setUsers] = useState([])
  const [audit, setAudit] = useState([])
  const [system, setSystem] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)

  const go = useCallback((next, extra = {}) => navigate('admin', { tab: next, ...extra }), [navigate])

  const refresh = useCallback(async () => {
    try {
      const [u, a, s] = await Promise.all([admin.users(), admin.audit(), admin.system().catch(() => null)])
      setUsers(u); setAudit(a); setSystem(s); setUpdatedAt(new Date().toISOString())
    } catch (err) { setToast({ kind: 'error', text: err.message }) } finally { setLoaded(true) }
  }, [admin])

  useEffect(() => {
    refresh()
    const id = setInterval(() => { if (!document.hidden) refresh() }, REFRESH_MS)
    return () => clearInterval(id)
  }, [refresh])
  useEffect(() => {
    if (!toast) return undefined
    const id = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(id)
  }, [toast])

  const onChanged = useCallback(async (text, kind = 'ok') => {
    if (text) setToast({ kind, text })
    await refresh()
  }, [refresh])

  const failedToday = useMemo(() => {
    const today = new Date().toDateString()
    return audit.filter((e) => !e.ok && new Date(e.at).toDateString() === today).length
  }, [audit])

  return (
    <main className="page portal">
      <header className="portal-head">
        <div className="portal-title">
          <span className="portal-badge"><Ico name="shield" size={22} /></span>
          <div>
            <h1 className="h1">Admin portal</h1>
            <p className="muted">People, access and activity for WillItBreak?. Signed in as <b>{me.name}</b>.</p>
          </div>
        </div>
        <div className="portal-head-side">
          <span className={`mode-badge mode-${mode}`}>{mode === 'server' ? 'Server auth' : 'Demo mode'}</span>
          <button type="button" className="btn" onClick={() => refresh().then(() => setToast({ kind: 'ok', text: 'Up to date.' }))} title={updatedAt ? `Updated ${fullTime(updatedAt)}` : undefined}>
            <Ico name="refresh" size={16} /> Refresh
          </button>
        </div>
      </header>

      <nav className="portal-tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(([k, label, icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`portal-tab ${tab === k ? 'portal-tab-on' : ''}`} onClick={() => go(k)}>
            <Ico name={icon} size={17} /><span>{label}</span>
            {k === 'users' && <em className="portal-count">{users.length}</em>}
            {k === 'security' && failedToday > 0 && <em className="portal-count portal-count-warn">{failedToday}</em>}
          </button>
        ))}
      </nav>

      {toast && createPortal(<div className={`portal-toast portal-toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}><Ico name={toast.kind === 'error' ? 'alert' : 'check'} size={16} />{toast.text}</div>, document.body)}

      {!loaded ? <div className="portal-loading card" aria-busy="true"><span /><span /><span /></div> : (
        <div className="portal-body" key={tab}>
          {tab === 'overview' && <Overview users={users} audit={audit} go={go} />}
          {tab === 'users' && (
            <UsersTab
              users={users} audit={audit} me={me} admin={admin} onChanged={onChanged}
              selected={params.user ?? null}
              onSelect={(u) => go('users', u ? { user: u } : {})}
              autoAdd={params.add === '1'}
              onAddDone={() => navigate('admin', { tab: 'users' }, { replace: true })}
            />
          )}
          {tab === 'activity' && <Activity audit={audit} users={users} go={go} />}
          {tab === 'security' && <Security audit={audit} users={users} system={system} mode={mode} go={go} />}
          {tab === 'system' && <System system={system} mode={mode} expiresAt={expiresAt} updatedAt={updatedAt} users={users} audit={audit} />}
        </div>
      )}
    </main>
  )
}

// ---------- Overview ----------
function Overview({ users, audit, go }) {
  const today = new Date().toDateString()
  const isToday = (e) => new Date(e.at).toDateString() === today
  const kpis = [
    { label: 'Users', value: users.length, sub: `${users.filter((u) => !u.disabled).length} active · ${plural(users.filter((u) => u.role === 'admin').length, 'admin')}`, icon: 'users', to: 'users' },
    { label: 'Sign-ins today', value: audit.filter((e) => e.action === 'login' && isToday(e)).length, sub: plural(new Set(audit.filter((e) => e.action === 'login' && isToday(e)).map((e) => e.actor)).size, 'person', 'people'), icon: 'key', to: 'activity' },
    { label: 'Analyses today', value: audit.filter((e) => e.action === 'analysis.view' && isToday(e)).length, sub: plural(audit.filter((e) => e.action === 'export' && isToday(e)).length, 'export'), icon: 'activity', to: 'activity' },
    { label: 'Failed sign-ins today', value: audit.filter((e) => !e.ok && isToday(e)).length, sub: '5 in a row locks for 1 min', icon: 'alert', to: 'security', warn: true },
  ]

  // Events per hour over the last 12 hours.
  const hours = useMemo(() => {
    const now = new Date(); now.setMinutes(0, 0, 0)
    const slots = Array.from({ length: 12 }, (_, i) => ({ start: now.getTime() - (11 - i) * 3600e3, ok: 0, bad: 0 }))
    for (const e of audit) {
      const t = Date.parse(e.at)
      const slot = slots.find((s) => t >= s.start && t < s.start + 3600e3)
      if (slot) slot[e.ok ? 'ok' : 'bad']++
    }
    return slots
  }, [audit])
  const peak = Math.max(1, ...hours.map((h) => h.ok + h.bad))

  const top = useMemo(() => {
    const counts = new Map()
    for (const e of audit) if (e.ok && e.actor !== 'anonymous') counts.set(e.actor, (counts.get(e.actor) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([username, n]) => ({ user: users.find((u) => u.username === username) ?? { username, name: username }, n }))
  }, [audit, users])
  const topMax = Math.max(1, ...top.map((t) => t.n))

  return (
    <div className="portal-overview">
      <section className="portal-kpis">
        {kpis.map((k) => (
          <button key={k.label} type="button" className={`card portal-kpi ${k.warn && k.value ? 'portal-kpi-warn' : ''}`} onClick={() => go(k.to)}>
            <span className="portal-kpi-icon"><Ico name={k.icon} size={18} /></span>
            <span className="portal-kpi-label">{k.label}</span>
            <b>{k.value}</b>
            <small>{k.sub}</small>
          </button>
        ))}
      </section>

      <div className="portal-grid">
        <section className="card portal-card">
          <div className="portal-card-head"><h2>Activity, last 12 hours</h2><span className="muted">{plural(hours.reduce((s, h) => s + h.ok + h.bad, 0), 'event')}</span></div>
          <div className="bars" role="img" aria-label="Events per hour over the last 12 hours">
            {hours.map((h) => (
              <div key={h.start} className="bar-col" title={`${new Date(h.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${h.ok} ok, ${h.bad} failed`}>
                <div className="bar-stack">
                  {h.bad > 0 && <span className="bar bar-bad" style={{ height: `${(h.bad / peak) * 100}%` }} />}
                  <span className="bar" style={{ height: `${(h.ok / peak) * 100}%` }} />
                </div>
                <span className="bar-x">{new Date(h.start).getHours()}</span>
              </div>
            ))}
          </div>
          <div className="bars-legend"><span><i className="lg-ok" />Successful</span><span><i className="lg-bad" />Failed or denied</span></div>
        </section>

        <section className="card portal-card">
          <div className="portal-card-head"><h2>Most active</h2></div>
          {top.length === 0 ? <p className="muted">No activity yet.</p> : (
            <ul className="top-users">
              {top.map(({ user, n }) => (
                <li key={user.username}>
                  <button type="button" onClick={() => go('users', { user: user.username })}>
                    <Avatar user={user} size="sm" />
                    <span className="top-name">{user.name}</span>
                    <span className="top-bar"><i style={{ width: `${(n / topMax) * 100}%` }} /></span>
                    <b>{n}</b>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card portal-card">
          <div className="portal-card-head"><h2>Recent activity</h2><button type="button" className="link-btn" onClick={() => go('activity')}>See all</button></div>
          <EventList events={audit.slice(0, 7)} compact />
        </section>

        <section className="card portal-card">
          <div className="portal-card-head"><h2>Quick actions</h2></div>
          <div className="quick-actions">
            <button type="button" onClick={() => go('users', { add: '1' })}><Ico name="plus" /><b>Add a user</b><span>Invite someone with a role</span></button>
            <button type="button" onClick={() => go('users')}><Ico name="users" /><b>Manage users</b><span>Roles, status, passwords</span></button>
            <button type="button" onClick={() => go('activity')}><Ico name="download" /><b>Export the audit log</b><span>CSV of every event</span></button>
            <button type="button" onClick={() => go('security')}><Ico name="shield" /><b>Review security</b><span>Failed sign-ins and policy</span></button>
          </div>
        </section>
      </div>
    </div>
  )
}

function EventList({ events, compact = false, onUser }) {
  if (events.length === 0) return <p className="muted portal-empty">Nothing to show.</p>
  return (
    <ul className={`log-list ${compact ? 'log-compact' : ''}`}>
      {events.map((e, i) => (
        <li key={`${e.at}-${i}`} className={e.ok ? '' : 'log-bad'}>
          <span className={`log-dot log-${ACTION_GROUP(e.action)}`} />
          <span className="log-when" title={fullTime(e.at)}>{ago(e.at)}</span>
          {onUser ? <button type="button" className="log-who link-btn" onClick={() => onUser(e.actor)}>{e.actor}</button> : <b className="log-who">{e.actor}</b>}
          <span className="log-what">{ACTION_LABEL[e.action] ?? e.action}</span>
          <span className="log-detail">{e.detail}</span>
        </li>
      ))}
    </ul>
  )
}

// ---------- Activity ----------
function Activity({ audit, users, go }) {
  const [group, setGroup] = useState('all')
  const [who, setWho] = useState('all')
  const [q, setQ] = useState('')
  const [onlyFailed, setOnlyFailed] = useState(false)
  const [limit, setLimit] = useState(50)

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase()
    return audit.filter((e) =>
      (group === 'all' || ACTION_GROUP(e.action) === group) &&
      (who === 'all' || e.actor === who) &&
      (!onlyFailed || !e.ok) &&
      (!query || `${e.actor} ${e.action} ${ACTION_LABEL[e.action] ?? ''} ${e.detail}`.toLowerCase().includes(query)))
  }, [audit, group, who, q, onlyFailed])

  const exportCsv = () => {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [['time', 'user', 'action', 'detail', 'ok'], ...shown.map((e) => [e.at, e.actor, e.action, e.detail, e.ok])]
    const blob = new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `willitbreak-audit-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const actors = [...new Set([...users.map((u) => u.username), ...audit.map((e) => e.actor)])].sort()

  return (
    <section className="card portal-card portal-activity">
      <div className="portal-toolbar portal-toolbar-flat">
        <label className="portal-search">
          <Ico name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events" aria-label="Search events" />
        </label>
        <div className="seg seg-sm" role="group" aria-label="Kind">
          {[['all', 'All'], ['security', 'Security'], ['admin', 'Admin'], ['activity', 'Usage']].map(([k, v]) => (
            <button key={k} type="button" className={`seg-btn ${group === k ? 'seg-on' : ''}`} onClick={() => setGroup(k)}>{v}</button>
          ))}
        </div>
        <select className="portal-select" value={who} onChange={(e) => setWho(e.target.value)} aria-label="User">
          <option value="all">Everyone</option>
          {actors.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={onlyFailed} onChange={(e) => setOnlyFailed(e.target.checked)} /> Failed only</label>
        <button type="button" className="btn" onClick={exportCsv} disabled={!shown.length}><Ico name="download" size={16} /> Export CSV</button>
      </div>
      <p className="muted portal-sub">{shown.length} of {audit.length} events{audit.length >= 500 ? ' (the log keeps the latest 500)' : ''}</p>
      <EventList events={shown.slice(0, limit)} onUser={(u) => users.some((x) => x.username === u) && go('users', { user: u })} />
      {shown.length > limit && <button type="button" className="btn portal-more" onClick={() => setLimit((l) => l + 50)}>Show 50 more</button>}
    </section>
  )
}

// ---------- Security ----------
function Security({ audit, users, system, mode, go }) {
  const policy = system?.policy
  const failed = audit.filter((e) => e.action === 'login.failed')
  const locked = audit.filter((e) => e.action === 'login.locked')
  const denied = audit.filter((e) => e.action === 'access.denied')
  const byName = new Map()
  for (const e of failed) byName.set(e.actor, (byName.get(e.actor) ?? 0) + 1)
  const suspects = [...byName].sort((a, b) => b[1] - a[1]).slice(0, 6)
  const admins = users.filter((u) => u.role === 'admin' && !u.disabled)
  const stale = users.filter((u) => !u.disabled && !u.passwordChangedAt)

  const warnings = [
    mode === 'demo' && 'Demo mode keeps accounts in this browser. Anyone with devtools could change them. Start the backend for real auth.',
    system?.ephemeralSecret && 'AUTH_SECRET is not set, so the signing key is random and every session ends when the server restarts.',
    system && policy && !policy.persistent && mode === 'server' && 'USERS_PATH is not set, so users you add are lost when the server restarts.',
    admins.length === 1 && 'Only one active admin. Add a second one so you are never locked out.',
    stale.length > 0 && `${stale.length} account${stale.length > 1 ? 's still use' : ' still uses'} the initial password.`,
  ].filter(Boolean)

  return (
    <div className="portal-grid">
      <section className="card portal-card">
        <div className="portal-card-head"><h2>Health checks</h2></div>
        {warnings.length === 0 ? <p className="sec-ok"><Ico name="check" /> No problems found.</p> : (
          <ul className="sec-warn">{warnings.map((w) => <li key={w}><Ico name="alert" size={16} />{w}</li>)}</ul>
        )}
      </section>

      <section className="card portal-card">
        <div className="portal-card-head"><h2>Sign-in policy</h2></div>
        <dl className="kv">
          <div><dt>Password length</dt><dd>{policy?.minPasswordLength ?? 8}+ characters</dd></div>
          <div><dt>Lockout</dt><dd>{policy?.maxFailedLogins ?? 5} failures, {policy?.lockMinutes ?? 1} min</dd></div>
          <div><dt>Session length</dt><dd>{policy?.sessionHours ?? 8} hours</dd></div>
          <div><dt>Password hashing</dt><dd>{policy?.hashing ?? '—'}</dd></div>
          <div><dt>Session tokens</dt><dd>{policy?.tokens ?? '—'}</dd></div>
          <div><dt>Revocation</dt><dd>Disable, role change, reset and sign-out-everywhere apply at once</dd></div>
        </dl>
      </section>

      <section className="card portal-card">
        <div className="portal-card-head"><h2>Failed sign-ins</h2><span className="muted">{failed.length} failed · {locked.length} lockouts · {denied.length} denied</span></div>
        {suspects.length === 0 ? <p className="muted">None recorded.</p> : (
          <table className="table kv-table">
            <thead><tr><th>Username tried</th><th className="num">Failures</th><th>Last</th></tr></thead>
            <tbody>
              {suspects.map(([name, n]) => (
                <tr key={name}><td>{name}{users.some((u) => u.username === name) ? '' : <span className="muted"> (no such user)</span>}</td><td className="num">{n}</td><td className="muted">{ago(failed.find((e) => e.actor === name)?.at)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card portal-card">
        <div className="portal-card-head"><h2>What each role can do</h2></div>
        <table className="table admin-matrix">
          <thead><tr><th>Permission</th><th>Admin</th><th>Viewer</th></tr></thead>
          <tbody>
            {[
              ['Analyze a change', true, true],
              ['Benchmark and How it works', true, true],
              ['Change own password', true, true],
              ['Batch run unseen changes', true, false],
              ['Export reports (Markdown, JSON, CSV)', true, false],
              ['Manage users, roles and passwords', true, false],
              ['Read the audit log', true, false],
            ].map(([what, a, v]) => (
              <tr key={what}><td>{what}</td><td className={a ? 'yes' : 'no'}>{a ? '✓' : '—'}</td><td className={v ? 'yes' : 'no'}>{v ? '✓' : '—'}</td></tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="link-btn" onClick={() => go('users')}>Change someone's role →</button>
      </section>
    </div>
  )
}

// ---------- System ----------
function System({ system, mode, expiresAt, updatedAt, users, audit }) {
  const up = system?.uptimeSeconds
  const uptime = up == null ? '—' : up < 3600 ? `${Math.round(up / 60)} min` : `${(up / 3600).toFixed(1)} h`
  const ds = system?.dataset ?? { components: dataset.components.length, edges: model.edges.length, changes: dataset.changes.length, telemetry: dataset.telemetry?.length }
  const rows = [
    ['Auth mode', mode === 'server' ? 'Server: scrypt passwords and signed tokens' : 'Demo: accounts live in this browser only'],
    ['API', mode === 'server' ? <span className="status-pill status-on"><i />Reachable</span> : <span className="status-pill status-off"><i />Not running</span>],
    ['Server uptime', uptime],
    ['Node.js', system?.node ?? '—'],
    ['Signing key', mode !== 'server' ? 'Not used' : system?.ephemeralSecret ? 'Random per start (set AUTH_SECRET)' : 'From AUTH_SECRET'],
    ['User storage', system?.policy?.persistent ? (mode === 'server' ? 'File (USERS_PATH)' : 'Browser storage') : 'Memory only (set USERS_PATH)'],
    ['Your session ends', expiresAt ? fullTime(expiresAt) : '—'],
    ['Last refresh', updatedAt ? `${fullTime(updatedAt)} (every 15 s)` : '—'],
  ]
  return (
    <div className="portal-grid">
      <section className="card portal-card">
        <div className="portal-card-head"><h2>Runtime</h2></div>
        <dl className="kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <section className="card portal-card">
        <div className="portal-card-head"><h2>Data</h2></div>
        <div className="sys-tiles">
          <div><b>{ds.components}</b><span>services</span></div>
          <div><b>{ds.edges}</b><span>dependencies</span></div>
          <div><b>{ds.changes}</b><span>practice changes</span></div>
          <div><b>{ds.telemetry ?? '—'}</b><span>telemetry rows</span></div>
          <div><b>{users.length}</b><span>accounts</span></div>
          <div><b>{audit.length}</b><span>audit events</span></div>
        </div>
        <p className="muted portal-sub">The impact engine runs in the browser and on the API with the same code, so both give the same answers.</p>
      </section>
    </div>
  )
}
