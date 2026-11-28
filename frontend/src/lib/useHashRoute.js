import { useCallback, useEffect, useState } from 'react'

// Tiny hash router: #/analyze?change=CH009, #/benchmark, #/how
function parse() {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [path, query = ''] = raw.split('?')
  return { page: path || 'analyze', params: Object.fromEntries(new URLSearchParams(query)) }
}

export function useHashRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const onHash = () => setRoute(parse())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const navigate = useCallback((page, params = {}, { replace = false } = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString()
    const hash = `#/${page}${q ? `?${q}` : ''}`
    if (replace) {
      window.history.replaceState(null, '', hash)
      setRoute(parse())
    } else {
      window.location.hash = hash
    }
  }, [])
  return [route, navigate]
}
