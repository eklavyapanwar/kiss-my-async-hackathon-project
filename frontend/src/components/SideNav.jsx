// Left navigation. On wide screens it rests as a slim icon rail and slides open to the right
// over the page (so the map never re-lays out). On phones it is a drawer that slides in.
import { useEffect, useRef } from 'react'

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
    icon: (
      <>
        <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />
      </>
    ),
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
]

export function SideNav({ page, open, onClose, onNavigate }) {
  const ref = useRef(null)
  const active = Math.max(0, NAV.findIndex((n) => n.id === page))

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    ref.current?.querySelector('.nav-item-active')?.focus({ preventScroll: true })
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      <div className={`nav-scrim ${open ? 'nav-scrim-on' : ''}`} onClick={onClose} aria-hidden="true" />
      <nav ref={ref} id="sidenav" className={`sidenav ${open ? 'sidenav-open' : ''}`} aria-label="Main">
        <div className="nav-track" style={{ '--active': active }}>
          <span className="nav-indicator" aria-hidden="true" />
          <ul className="nav-list">
          {NAV.map((n, i) => (
            <li key={n.id} style={{ '--i': i }}>
              <button
                type="button"
                className={`nav-item ${page === n.id ? 'nav-item-active' : ''}`}
                aria-current={page === n.id ? 'page' : undefined}
                title={open ? undefined : n.label}
                onClick={() => { onNavigate(n.id); onClose() }}
              >
                <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg>
                <span className="nav-text">
                  <span className="nav-label">{n.label}</span>
                  <span className="nav-hint">{n.hint}</span>
                </span>
              </button>
            </li>
          ))}
          </ul>
        </div>
        <div className="nav-foot" style={{ '--i': NAV.length }}>
          <span>INNOVEDAM 2026</span>
          <span>PS-04 · 60 services</span>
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
      aria-expanded={open}
      aria-controls="sidenav"
    >
      <span /><span /><span />
    </button>
  )
}
