// Small helpers shared by the admin portal screens.
import { ROLES } from '../../lib/auth.jsx'

export const ACTION_LABEL = {
  login: 'Signed in',
  logout: 'Signed out',
  'login.failed': 'Failed sign-in',
  'login.locked': 'Locked out',
  'access.denied': 'Access denied',
  'user.create': 'Created user',
  'user.update': 'Changed user',
  'user.delete': 'Deleted user',
  'user.password_reset': 'Reset password',
  'user.signout_all': 'Signed user out everywhere',
  'password.change': 'Changed own password',
  'password.change_failed': 'Password change failed',
  'analysis.view': 'Viewed analysis',
  'batch.run': 'Ran batch',
  export: 'Exported',
}
export const ACTION_GROUP = (a) => (/^(login|logout|access|password)/.test(a) ? 'security' : /^user\./.test(a) ? 'admin' : 'activity')

export function ago(iso) {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86400)}d ago`
}
export const fullTime = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—')
export const initials = (u) => (u?.name || u?.username || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()

export function Avatar({ user, size = 'md' }) {
  return <span className={`avatar avatar-${size} ${user?.role === 'admin' ? 'avatar-admin' : ''}`}>{initials(user)}</span>
}
export function RolePill({ role }) {
  return <span className={`role-pill role-${role}`}>{ROLES[role] ?? role}</span>
}
export function StatusPill({ disabled }) {
  return <span className={`status-pill ${disabled ? 'status-off' : 'status-on'}`}><i />{disabled ? 'Disabled' : 'Active'}</span>
}

// A readable temporary password: three short words' worth of letters plus digits and a symbol.
export function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => chars[x % chars.length]).join('')
  return `${pick(4)}-${pick(4)}-${pick(4)}!`
}

export const icons = {
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.5 3.5 5.2" /></>,
  activity: <path d="M3 12h4l2.5-7 5 14 2.5-7h4" />,
  shield: <path d="M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6l-7-3Zm-2.5 9 1.8 1.8L15 10" />,
  server: <><rect x="3.5" y="4" width="17" height="7" rx="2" /><rect x="3.5" y="13" width="17" height="7" rx="2" /><path d="M7 7.5h.01M7 16.5h.01" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 8-8M16 7l2 2M14 9l2 2" /></>,
  logout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  more: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  check: <path d="m5 12 5 5 9-10" />,
  alert: <><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17h.01" /></>,
}
export const Ico = ({ name, size = 18 }) => (
  <svg className="ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>
)
