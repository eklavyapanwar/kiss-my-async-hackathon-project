// Sign-in screen. Shows which mode is active: real server auth, or the browser-only demo.
import { useState } from 'react'
import { useAuth, DEMO_ACCOUNTS, ROLES } from '../lib/auth.jsx'

export function LoginPage() {
  const { login, mode } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)

  const submit = async (e) => {
    e.preventDefault()
    if (!username || !password) { setError('Enter your username and password.'); setShake((n) => n + 1); return }
    setBusy(true); setError('')
    try {
      await login(username, password)
    } catch (err) {
      setError(err.message || 'Could not sign in.')
      setShake((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  const fill = (a) => { setUsername(a.username); setPassword(a.password); setError('') }

  return (
    <main className="login">
      <form key={shake} className={`login-card ${shake ? 'login-shake' : ''}`} onSubmit={submit} noValidate>
        <div className="login-brand">
          <strong className="brand-name login-logo">
            <span className="brand-will">Will</span><span className="brand-it">It</span><span className="brand-break">Break</span>
            <span className="brand-q" aria-hidden="true">?</span>
          </strong>
          <p>Sign in to simulate changes across 60 services.</p>
        </div>

        <label className="login-field">
          <span>Username</span>
          <input autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin" spellCheck="false" />
        </label>
        <label className="login-field">
          <span>Password</span>
          <span className="login-pw">
            <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <button type="button" className="login-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? 'Hide' : 'Show'}
            </button>
          </span>
        </label>

        {error && <div className="login-error" role="alert">{error}</div>}

        <button type="submit" className="login-submit" disabled={busy || !mode}>
          {busy ? <span className="login-spin" aria-hidden="true" /> : null}
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <div className="login-demo">
          <div className="login-demo-head">Demo accounts <span>click to fill</span></div>
          <div className="login-demo-row">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.username} type="button" className="login-acct" onClick={() => fill(a)}>
                <b>{ROLES[a.role]}</b>
                <span>{a.username} · {a.password}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`login-mode login-mode-${mode ?? 'checking'}`}>
          <span className="login-dot" />
          {mode === 'server' && 'Server sign-in: passwords checked by the API (scrypt), signed 8-hour sessions.'}
          {mode === 'demo' && 'Demo mode: no API found, so accounts live in this browser only. Run the backend for real protection.'}
          {!mode && 'Checking for the API…'}
        </div>
      </form>
    </main>
  )
}
