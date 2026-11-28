// Remembers the last few analyses in this browser, for the sidebar's "Recent" list.
const KEY = 'bib.recent'
const MAX = 4

export function readRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.slice(0, MAX) : []
  } catch {
    return []
  }
}

// params are the Analyze page's URL params: { change } or { c, t, u }.
export function pushRecent(params) {
  const entry = params.change ? { change: params.change } : params.c ? { c: params.c, t: params.t || 'Unavailable', u: params.u || 'Planned' } : null
  if (!entry) return readRecent()
  const same = (e) => JSON.stringify(e) === JSON.stringify(entry)
  const next = [entry, ...readRecent().filter((e) => !same(e))].slice(0, MAX)
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
  return next
}
