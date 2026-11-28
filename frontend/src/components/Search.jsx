// Top-right search. A small pill that widens on hover and opens into a field (click, Cmd/Ctrl+K or "/").
// Finds services, practice changes and pages; Enter or click jumps there.
import { useEffect, useMemo, useRef, useState } from 'react'
import { components, dataset, componentById } from '../lib/engine.js'
import { NAV } from './SideNav.jsx'
import { useAuth, canOpen } from '../lib/auth.jsx'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

function buildIndex(user) {
  const services = components.map((c) => ({
    kind: 'service',
    id: c.component_id,
    title: `${c.component_id} · ${c.name}`,
    sub: `${c.domain} · ${c.type} · ${c.criticality}`,
    hay: `${c.component_id} ${c.name} ${c.domain} ${c.type} ${c.owner} ${c.criticality}`.toLowerCase(),
  }))
  const changes = dataset.changes.map((ch) => {
    const svc = componentById.get(ch.component_id)
    return {
      kind: 'change',
      id: ch.change_id,
      title: `${ch.change_id} · ${svc?.name ?? ch.component_id}`,
      sub: `${ch.change_type} · ${ch.urgency}`,
      hay: `${ch.change_id} ${ch.component_id} ${svc?.name ?? ''} ${ch.change_type} ${ch.urgency}`.toLowerCase(),
    }
  })
  const pages = NAV.filter((n) => canOpen(user, n.id)).map((n) => ({ kind: 'page', id: n.id, title: n.label, sub: n.hint, hay: `${n.label} ${n.hint}`.toLowerCase() }))
  // Admin shortcuts straight into the portal.
  const actions = user?.role === 'admin' ? [
    { id: 'users', title: 'Manage users', sub: 'Admin portal · roles, status, passwords', to: ['admin', { tab: 'users' }] },
    { id: 'add-user', title: 'Add a user', sub: 'Admin portal · invite someone', to: ['admin', { tab: 'users', add: '1' }] },
    { id: 'activity', title: 'Activity log', sub: 'Admin portal · who did what', to: ['admin', { tab: 'activity' }] },
    { id: 'security', title: 'Security', sub: 'Admin portal · failed sign-ins, policy', to: ['admin', { tab: 'security' }] },
  ].map((a) => ({ ...a, kind: 'action', hay: `${a.title} ${a.sub} admin user`.toLowerCase() })) : []
  return { services, changes, pages, actions }
}

function score(item, q) {
  const id = item.id.toLowerCase()
  if (id === q) return 0
  if (id.startsWith(q)) return 1
  if (item.title.toLowerCase().includes(q)) return 2
  return item.hay.includes(q) ? 3 : -1
}

const GROUPS = [['services', 'Services', 6], ['changes', 'Practice changes', 4], ['pages', 'Pages', 5], ['actions', 'Admin', 4]]

export function Search({ onPick }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef(null)
  const wrapRef = useRef(null)
  const { user } = useAuth()
  const index = useMemo(() => buildIndex(user), [user])

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase()
    return GROUPS.map(([key, label, max]) => {
      const items = query
        ? index[key].map((it) => [score(it, query), it]).filter(([s]) => s >= 0).sort((a, b) => a[0] - b[0]).map(([, it]) => it)
        : key === 'pages' || key === 'actions' ? index[key] : index[key].slice(0, key === 'services' ? 4 : 2)
      return { label, items: items.slice(0, max) }
    }).filter((g) => g.items.length)
  }, [q, index])
  const flat = groups.flatMap((g) => g.items)

  const close = () => { setOpen(false); setQ(''); setCursor(0); inputRef.current?.blur() }
  const pick = (item) => { onPick(item); close() }

  useEffect(() => {
    const onKey = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        setOpen(true)
        requestAnimationFrame(() => inputRef.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) close() }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [open])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(flat.length - 1, c + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)) }
    else if (e.key === 'Enter' && flat[cursor]) pick(flat[cursor])
  }

  let n = -1
  return (
    <div ref={wrapRef} className={`search ${open ? 'search-open' : ''}`}>
      <div className="search-box" onClick={() => { setOpen(true); inputRef.current?.focus() }}>
        <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <input
          ref={inputRef}
          className="search-input"
          value={q}
          placeholder={open ? 'Search services, changes, pages…' : 'Search'}
          aria-label="Search services, changes and pages"
          aria-expanded={open}
          aria-controls="search-results"
          role="combobox"
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setCursor(0) }}
          onKeyDown={onKeyDown}
        />
        <kbd className="search-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </div>
      {open && (
        <div id="search-results" className="search-pop" role="listbox">
          {groups.length === 0 && <div className="search-empty">No match for “{q}”. Try a service id like S005 or a name like cache.</div>}
          {groups.map((g) => (
            <div key={g.label} className="search-group">
              <div className="search-group-label">{g.label}</div>
              {g.items.map((it) => {
                n += 1
                const idx = n
                return (
                  <button
                    key={`${it.kind}-${it.id}`}
                    type="button"
                    role="option"
                    aria-selected={idx === cursor}
                    className={`search-item ${idx === cursor ? 'search-item-on' : ''}`}
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => pick(it)}
                  >
                    <span className={`search-tag search-tag-${it.kind}`}>{it.kind === 'service' ? 'SVC' : it.kind === 'change' ? 'CHG' : it.kind === 'action' ? 'ADM' : 'GO'}</span>
                    <span className="search-text"><b>{it.title}</b><span>{it.sub}</span></span>
                    <span className="search-go">{it.kind === 'service' ? 'Open ↵' : '↵'}</span>
                  </button>
                )
              })}
            </div>
          ))}
          <div className="search-foot">↑↓ to move · ↵ to open · Esc to close</div>
        </div>
      )}
    </div>
  )
}
