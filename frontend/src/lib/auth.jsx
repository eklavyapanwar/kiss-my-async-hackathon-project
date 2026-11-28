// Sign-in and roles for the app.
//
// Two modes, picked automatically:
//  - "server": the backend is reachable (GET /api/health says auth: true). Passwords are checked
//    on the server (scrypt), sessions are signed tokens, and user management and the audit log
//    live there. This is the real security boundary.
//  - "demo": no backend (for example a static deploy). Accounts live in this browser only, with
//    PBKDF2-hashed passwords. It shows the flow but is not real protection, since everything runs
//    on the visitor's machine. The UI labels this mode clearly.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export const ROLES = { admin: 'Admin', viewer: 'Viewer' }
export const DEMO_ACCOUNTS = [
  { username: 'admin', name: 'Admin', role: 'admin', password: 'Admin@2026', email: 'admin@willitbreak.dev', team: 'Platform' },
  { username: 'viewer', name: 'Viewer', role: 'viewer', password: 'Viewer@2026', email: 'viewer@willitbreak.dev', team: 'Product' },
]
// Pages each role may open. Viewers analyse; admins also batch-run, export and manage users.
const ACCESS = { admin: ['analyze', 'batch', 'benchmark', 'how', 'admin'], viewer: ['analyze', 'benchmark', 'how'] }
export const canOpen = (user, page) => Boolean(user && ACCESS[user.role]?.includes(page))
export const can = (user, action) => user?.role === 'admin' || (action === 'analyze' && Boolean(user))

const SESSION_KEY = 'bib.session'
const USERS_KEY = 'bib.demoUsers'
const AUDIT_KEY = 'bib.demoAudit'
const TTL_MS = 8 * 60 * 60 * 1000

const read = (k, fallback) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage unavailable */ } }
const remove = (k) => { try { localStorage.removeItem(k) } catch { /* storage unavailable */ } }

// ---------- demo mode helpers (browser only) ----------
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)))
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations: 120000 }, key, 256)
  return toHex(bits)
}
async function newDemoUser({ username, name, role, password, email = '', team = '' }) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  return { username, name, role, email, team, disabled: false, createdAt: new Date().toISOString(), lastLoginAt: null, loginCount: 0, tokenVersion: 0, passwordChangedAt: null, salt, hash: await pbkdf2(password, salt) }
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function profileError({ name, email, team }) {
  if (name !== undefined && String(name).trim().length > 60) return 'Name must be 60 characters or fewer.'
  if (email !== undefined && email !== '' && !EMAIL_RE.test(String(email))) return 'That email address does not look right.'
  if (team !== undefined && String(team).length > 40) return 'Team must be 40 characters or fewer.'
  return null
}
export const DEMO_POLICY = { minPasswordLength: 8, maxFailedLogins: 5, lockMinutes: 1, sessionHours: 8, hashing: 'PBKDF2-SHA256 (120k rounds, browser only)', tokens: 'none (browser session)', persistent: true }
async function demoUsers() {
  let users = read(USERS_KEY, null)
  if (!Array.isArray(users) || users.length === 0) {
    users = await Promise.all(DEMO_ACCOUNTS.map(newDemoUser))
    write(USERS_KEY, users)
  }
  return users
}
const publicUser = ({ username, name, role, email = '', team = '', disabled, createdAt, lastLoginAt, loginCount = 0, passwordChangedAt = null }) => ({ username, name, role, email, team, disabled, createdAt, lastLoginAt, loginCount, passwordChangedAt })
function demoLog(actor, action, detail = '', ok = true) {
  const log = read(AUDIT_KEY, [])
  log.unshift({ at: new Date().toISOString(), actor, action, detail: String(detail).slice(0, 200), ok })
  write(AUDIT_KEY, log.slice(0, 300))
}
const demoFails = new Map()

// ---------- server mode helpers ----------
async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(data?.error ?? `Request failed (${res.status})`), { status: res.status })
  return data
}
async function detectServer() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 1500)
    const res = await fetch('/api/health', { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) return false
    return (await res.json())?.auth === true
  } catch {
    return false
  }
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [mode, setMode] = useState(null) // null while checking, then 'server' | 'demo'
  const [session, setSession] = useState(() => {
    const s = read(SESSION_KEY, null)
    return s && Date.parse(s.expiresAt) > Date.now() ? s : null
  })

  useEffect(() => {
    let alive = true
    detectServer().then(async (server) => {
      if (!alive) return
      const m = server ? 'server' : 'demo'
      setMode(m)
      // A saved session from the other mode, or one the server no longer accepts, is dropped.
      const s = read(SESSION_KEY, null)
      if (!s) return
      if (s.mode !== m) { remove(SESSION_KEY); setSession(null); return }
      if (m === 'server') {
        try { const me = await api('/api/auth/me', { token: s.token }); setSession({ ...s, user: me }) } catch { remove(SESSION_KEY); setSession(null) }
      } else {
        const u = (await demoUsers()).find((x) => x.username === s.user.username)
        if (!u || u.disabled || u.role !== s.user.role || (u.tokenVersion ?? 0) !== (s.ver ?? 0)) { remove(SESSION_KEY); setSession(null) }
        else setSession({ ...s, user: publicUser(u) })
      }
    })
    return () => { alive = false }
  }, [])

  const login = useCallback(async (username, password) => {
    const name = String(username).trim().toLowerCase()
    if (mode === 'server') {
      const r = await api('/api/auth/login', { method: 'POST', body: { username: name, password } })
      const s = { mode, token: r.token, user: r.user, expiresAt: r.expiresAt }
      write(SESSION_KEY, s); setSession(s)
      return s.user
    }
    const f = demoFails.get(name)
    if (f && f.until > Date.now()) throw new Error('Too many failed attempts. Try again in a minute.')
    const users = await demoUsers()
    const u = users.find((x) => x.username === name)
    const ok = u && !u.disabled && (await pbkdf2(password, u.salt)) === u.hash
    if (!ok) {
      const count = (f && !(f.until && f.until <= Date.now()) ? f.count : 0) + 1
      demoFails.set(name, { count, until: count >= 5 ? Date.now() + 60000 : 0 })
      demoLog(name || 'anonymous', 'login.failed', u?.disabled ? 'Account disabled' : 'Wrong username or password', false)
      throw new Error('Wrong username or password.')
    }
    demoFails.delete(name)
    u.lastLoginAt = new Date().toISOString()
    u.loginCount = (u.loginCount ?? 0) + 1
    write(USERS_KEY, users)
    demoLog(u.username, 'login', `Signed in as ${u.role}`)
    const s = { mode, token: null, ver: u.tokenVersion ?? 0, user: publicUser(u), expiresAt: new Date(Date.now() + TTL_MS).toISOString() }
    write(SESSION_KEY, s); setSession(s)
    return s.user
  }, [mode])

  const record = useCallback((action, detail = '') => {
    if (!session) return
    if (session.mode === 'server') api('/api/audit', { method: 'POST', token: session.token, body: { action, detail } }).catch(() => {})
    else demoLog(session.user.username, action, detail)
  }, [session])

  const logout = useCallback(() => {
    record('logout', '')
    remove(SESSION_KEY)
    setSession(null)
  }, [record])

  // Any signed-in user can change their own password. Other sessions are signed out.
  const changePassword = useCallback(async (current, next) => {
    if (!session) throw new Error('Sign in first.')
    if (session.mode === 'server') {
      const r = await api('/api/auth/password', { method: 'POST', token: session.token, body: { current, next } })
      const s = { ...session, token: r.token, user: r.user, expiresAt: r.expiresAt }
      write(SESSION_KEY, s); setSession(s)
      return
    }
    const users = await demoUsers()
    const u = users.find((x) => x.username === session.user.username)
    if (!u || (await pbkdf2(current, u.salt)) !== u.hash) { demoLog(session.user.username, 'password.change_failed', 'Current password was wrong', false); throw new Error('Your current password is not right.') }
    if (String(next ?? '').length < 8) throw new Error('New password must be at least 8 characters.')
    u.salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
    u.hash = await pbkdf2(next, u.salt)
    u.passwordChangedAt = new Date().toISOString()
    u.tokenVersion = (u.tokenVersion ?? 0) + 1
    write(USERS_KEY, users)
    demoLog(u.username, 'password.change', 'Changed own password')
    const s = { ...session, ver: u.tokenVersion, user: publicUser(u) }
    write(SESSION_KEY, s); setSession(s)
  }, [session])

  // Admin operations, same shape in both modes.
  const admin = useMemo(() => ({
    async users() {
      if (session?.mode === 'server') return api('/api/admin/users', { token: session.token })
      return (await demoUsers()).map(publicUser)
    },
    async audit() {
      if (session?.mode === 'server') return api('/api/admin/audit', { token: session.token })
      return read(AUDIT_KEY, [])
    },
    async create(input) {
      if (session?.mode === 'server') return api('/api/admin/users', { method: 'POST', token: session.token, body: input })
      const username = String(input.username ?? '').trim().toLowerCase()
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error('Username must be 3-32 characters: a-z, 0-9, dot, dash or underscore.')
      if (String(input.password ?? '').length < 8) throw new Error('Password must be at least 8 characters.')
      const bad = profileError(input)
      if (bad) throw new Error(bad)
      const users = await demoUsers()
      if (users.some((u) => u.username === username)) throw new Error(`User "${username}" already exists.`)
      const u = await newDemoUser({ ...input, username, name: String(input.name || username).trim(), email: String(input.email ?? '').trim(), team: String(input.team ?? '').trim() })
      write(USERS_KEY, [...users, u])
      demoLog(session.user.username, 'user.create', `${username} (${input.role})`)
      return publicUser(u)
    },
    // patch: { role?, disabled?, name?, email?, team?, password?, revokeSessions? }
    async update(username, patch) {
      if (session?.mode === 'server') return api(`/api/admin/users/${encodeURIComponent(username)}`, { method: 'PATCH', token: session.token, body: patch })
      const users = await demoUsers()
      const u = users.find((x) => x.username === username)
      if (!u) throw new Error(`No user "${username}".`)
      const activeAdmins = users.filter((x) => x.role === 'admin' && !x.disabled)
      const losesAdmin = (patch.role !== undefined && patch.role !== 'admin') || patch.disabled === true
      if (u.role === 'admin' && !u.disabled && losesAdmin && activeAdmins.length <= 1) throw new Error('Keep at least one active admin.')
      if (patch.password !== undefined && String(patch.password).length < 8) throw new Error('Password must be at least 8 characters.')
      const bad = profileError(patch)
      if (bad) throw new Error(bad)
      const changes = []
      for (const k of ['name', 'email', 'team']) if (patch[k] !== undefined) { u[k] = String(patch[k]).trim() || (k === 'name' ? u.username : ''); changes.push(k) }
      if (patch.role !== undefined && patch.role !== u.role) { u.role = patch.role; changes.push(`role ${patch.role}`) }
      if (patch.disabled !== undefined) { u.disabled = Boolean(patch.disabled); changes.push(patch.disabled ? 'disabled' : 'enabled') }
      if (patch.password !== undefined) {
        u.salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
        u.hash = await pbkdf2(patch.password, u.salt)
        u.passwordChangedAt = new Date().toISOString()
        u.tokenVersion = (u.tokenVersion ?? 0) + 1
        demoLog(session.user.username, 'user.password_reset', username)
      }
      if (patch.revokeSessions) { u.tokenVersion = (u.tokenVersion ?? 0) + 1; demoLog(session.user.username, 'user.signout_all', username) }
      write(USERS_KEY, users)
      if (changes.length) demoLog(session.user.username, 'user.update', `${username}: ${changes.join(', ')}`)
      return publicUser(u)
    },
    async remove(username) {
      if (session?.mode === 'server') return api(`/api/admin/users/${encodeURIComponent(username)}`, { method: 'DELETE', token: session.token })
      const users = await demoUsers()
      const u = users.find((x) => x.username === username)
      if (!u) throw new Error(`No user "${username}".`)
      if (username === session.user.username) throw new Error('You cannot delete your own account.')
      if (u.role === 'admin' && !u.disabled && users.filter((x) => x.role === 'admin' && !x.disabled).length <= 1) throw new Error('Keep at least one active admin.')
      write(USERS_KEY, users.filter((x) => x.username !== username))
      demoLog(session.user.username, 'user.delete', username)
      return null
    },
    async system() {
      if (session?.mode === 'server') return api('/api/admin/system', { token: session.token })
      return { policy: DEMO_POLICY, ephemeralSecret: false, uptimeSeconds: null, node: null }
    },
  }), [session])

  const value = useMemo(() => ({ mode, user: session?.user ?? null, expiresAt: session?.expiresAt, login, logout, record, admin, changePassword }), [mode, session, login, logout, record, admin, changePassword])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
