// Left navigation. On wide screens it rests as a slim icon rail and slides open to the right
// over the page (so the map never re-lays out): on click, or on hover after a short pause.
// On phones it is a drawer that slides in.
import { useEffect, useMemo, useRef } from 'react'
import { model, analyzeChange, componentById, changeById, DRAMATIC, dataset } from '../lib/engine.js'
import { useAuth, canOpen, ROLES } from '../lib/auth.jsx'

export const NAV = [
  {
    id: 'analyze',
    label: 'Analyze',
    hint: 'Simulate one change',
    icon: (
      <>
        <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
        <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" />
      </>
    ),
  },
  {
    id: 'batch',
    label: 'Batch run',
    hint: 'Upload many changes',
    icon: <path d="M12 3 3 7.5l9 4.5 9-4.5L12 3ZM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5" />,
  },
  {
    id: 'benchmark',
    label: 'Benchmark',
    hint: '36/36 practice changes',
    icon: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  },
  {
    id: 'how',
    label: 'How it works',
    hint: 'Rules and method',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4" />
        <circle cx="12" cy="16.9" r=".9" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    id: 'admin',
    label: 'Admin',
    hint: 'Users, roles, audit log',
    icon: <path d="M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6l-7-3Zm-2.5 9 1.8 1.8L15 10" />,
  },
]

const Icon = ({ children }) => <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
const BOLT = <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" />
const CLOCK = <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>

// The four most dramatic what-ifs, each with how many services it reaches.
function useScenarios() {
  return useMemo(() => DRAMATIC.slice(0, 4).map((d) => {
    const r = analyzeChange(model, { component_id: d.component_id, change_type: d.change_type, urgency: 'Emergency' })
    return { ...d, name: componentById.get(d.component_id)?.name ?? d.component_id, affected: r.summary.affectedCount }
  }), [])
}

function recentLabel(e) {
  if (e.change) {
    const c = changeById.get(e.change)
    return { title: `${e.change} · ${componentById.get(c?.component_id)?.name ?? ''}`, sub: c ? `${c.change_type} · ${c.urgency}` : 'Practice change' }
  }
  return { title: `${e.c} · ${componentById.get(e.c)?.name ?? ''}`, sub: `${e.t} · ${e.u}` }
}

export function SideNav({ page, params, open, recent, theme, onToggleTheme, onOpen, onClose, onNavigate, onTour }) {
  const ref = useRef(null)
  const hoverTimer = useRef(null)
  const { user, logout, mode } = useAuth()
  const items = NAV.filter((n) => canOpen(user, n.id))
  const active = Math.max(0, items.findIndex((n) => n.id === page))
  const scenarios = useScenarios()
  const stats = useMemo(() => ({ services: dataset.components.length, deps: dataset.dependencies.length, changes: dataset.changes.length }), [])
  const canHover = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (min-width: 761px)').matches

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    if (open === 'click') ref.current?.querySelector('.nav-item-active')?.focus({ preventScroll: true })
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  useEffect(() => () => clearTimeout(hoverTimer.current), [])

  // Hover intent: open after a short pause on the rail, close soon after the pointer leaves.
  const onEnter = () => {
    if (!canHover) return
    clearTimeout(hoverTimer.current)
    if (!open) hoverTimer.current = setTimeout(() => onOpen('hover'), 220)
  }
  const onLeave = () => {
    clearTimeout(hoverTimer.current)
    if (open === 'hover') hoverTimer.current = setTimeout(onClose, 280)
  }

  const go = (fn) => () => { fn(); onClose() }
  const isCurrent = (p) => page === 'analyze' && Object.entries(p).every(([k, v]) => params[k] === v)
  let i = 0 // stagger index for the fade-in

  return (
    <>
      <div className={`nav-scrim ${open ? 'nav-scrim-on' : ''} ${open === 'hover' ? 'nav-scrim-soft' : ''}`} onClick={onClose} aria-hidden="true" />
      <nav ref={ref} id="sidenav" className={`sidenav ${open ? 'sidenav-open' : ''}`} aria-label="Main" onMouseEnter={onEnter} onMouseLeave={onLeave}>
        <div className="nav-scroll">
          <div className="nav-track" style={{ '--active': active }}>
            <span className="nav-indicator" aria-hidden="true" />
            <ul className="nav-list">
              {items.map((n) => (
                <li key={n.id} style={{ '--i': i++ }}>
                  <button
                    type="button"
                    className={`nav-item ${page === n.id ? 'nav-item-active' : ''}`}
                    aria-current={page === n.id ? 'page' : undefined}
                    title={open ? undefined : n.label}
                    onClick={go(() => onNavigate(n.id))}
                  >
                    <Icon>{n.icon}</Icon>
                    <span className="nav-text">
                      <span className="nav-label">{n.label}</span>
                      <span className="nav-hint">{n.hint}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <section className="nav-section" aria-label="Quick scenarios">
            <h3 className="nav-head" style={{ '--i': i++ }}><span>Quick scenarios</span></h3>
            <ul className="nav-list nav-mini">
              {scenarios.map((s) => {
                const p = { c: s.component_id, t: s.change_type, u: 'Emergency' }
                return (
                  <li key={s.component_id} style={{ '--i': i++ }}>
                    <button type="button" className={`nav-item nav-item-sm ${isCurrent(p) ? 'nav-item-here' : ''}`} title={open ? undefined : `${s.name} · ${s.change_type}`} onClick={go(() => onNavigate('analyze', p))}>
                      <span className="nav-glyph nav-glyph-bolt"><Icon>{BOLT}</Icon></span>
                      <span className="nav-text">
                        <span className="nav-label">{s.name}</span>
                        <span className="nav-hint">{s.change_type} · {s.affected} affected</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {recent.length > 0 && (
            <section className="nav-section" aria-label="Recent">
              <h3 className="nav-head" style={{ '--i': i++ }}><span>Recent</span></h3>
              <ul className="nav-list nav-mini">
                {recent.slice(0, 3).map((e) => {
                  const { title, sub } = recentLabel(e)
                  return (
                    <li key={JSON.stringify(e)} style={{ '--i': i++ }}>
                      <button type="button" className={`nav-item nav-item-sm ${isCurrent(e) ? 'nav-item-here' : ''}`} title={open ? undefined : title} onClick={go(() => onNavigate('analyze', e))}>
                        <span className="nav-glyph"><Icon>{CLOCK}</Icon></span>
                        <span className="nav-text">
                          <span className="nav-label">{title}</span>
                          <span className="nav-hint">{sub}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <div className="nav-stats" style={{ '--i': i++ }}>
            <div><b>{stats.services}</b><span>services</span></div>
            <div><b>{stats.deps}</b><span>links</span></div>
            <div><b className="nav-stat-ok">{stats.changes}/{stats.changes}</b><span>benchmark</span></div>
          </div>
        </div>

        <div className="nav-foot" style={{ '--i': i++ }}>
          <div className="nav-actions">
            <button type="button" className="nav-chip" onClick={go(onTour)}>
              <Icon><path d="M5 4v16M5 4h11l-2 4 2 4H5" /></Icon><span>Demo tour</span>
            </button>
            <button type="button" className="nav-chip" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              <Icon>{theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />}</Icon>
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
          <div className="nav-user">
            <span className="avatar">{(user.name || user.username).slice(0, 2).toUpperCase()}</span>
            <span className="nav-user-text"><b>{user.name}</b><span>{ROLES[user.role]}{mode === 'demo' ? ' · demo mode' : ''}</span></span>
            <button type="button" className="nav-signout" onClick={logout} title="Sign out" aria-label="Sign out">
              <Icon><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></Icon>
            </button>
          </div>
          <div className="nav-meta"><span>INNOVEDAM 2026</span><span>PS-04 · Before It Breaks</span></div>
        </div>
      </nav>
    </>
  )
}

// Three bars that fold into an arrow pointing left while the menu is open.
export function MenuButton({ open, onClick }) {
  return (
    <button
      type="button"
      className={`menu-btn ${open ? 'menu-btn-open' : ''}`}
      onClick={onClick}
      aria-label={open ? 'Close menu' : 'Open menu'}
      aria-expanded={Boolean(open)}
      aria-controls="sidenav"
    >
      <span /><span /><span />
    </button>
  )
}
