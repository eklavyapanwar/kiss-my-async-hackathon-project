import { useCallback, useEffect, useRef, useState } from 'react'
import { TopBar } from './components/TopBar.jsx'
import { SideNav } from './components/SideNav.jsx'
import { Backdrop } from './components/Backdrop.jsx'
import { readRecent, pushRecent } from './lib/recent.js'
import { AnalyzePage } from './pages/AnalyzePage.jsx'
import { BatchPage } from './pages/BatchPage.jsx'
import { BenchmarkPage } from './pages/BenchmarkPage.jsx'
import { HowPage } from './pages/HowPage.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { AdminPage } from './pages/AdminPage.jsx'
import { Footer } from './components/Footer.jsx'
import { useAuth, canOpen } from './lib/auth.jsx'
import { useHashRoute } from './lib/useHashRoute.js'
import './App.css'

function initialTheme() {
  try {
    const saved = localStorage.getItem('bib-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function App() {
  const [route, navigate] = useHashRoute()
  const [theme, setTheme] = useState(initialTheme)
  // false, 'click' (stays until closed) or 'hover' (closes when the pointer leaves).
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const [recent, setRecent] = useState(readRecent)
  const { user, mode, record } = useAuth()
  const recordRef = useRef(record)
  recordRef.current = record

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('bib-theme', theme)
    } catch {
      /* storage unavailable */
    }
  }, [theme])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.page])

  const page = ['analyze', 'batch', 'benchmark', 'how', 'admin'].includes(route.page) ? route.page : 'analyze'
  const paramKey = page === 'analyze' ? JSON.stringify(route.params) : ''
  useEffect(() => {
    if (!user || !paramKey || paramKey === '{}') return
    const params = JSON.parse(paramKey)
    setRecent(pushRecent(params))
    recordRef.current('analysis.view', params.change ?? `${params.c} · ${params.t} · ${params.u}`)
  }, [paramKey, user])

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  const startTour = () => {
    if (page !== 'analyze') navigate('analyze')
    setTimeout(() => window.dispatchEvent(new Event('bib:tour')), page === 'analyze' ? 0 : 400)
  }
  // Search results: a service is shown on the current map when the change reaches it, otherwise
  // it opens a what-if for that service; a practice change or page opens directly.
  const onSearch = (item) => {
    if (item.kind === 'page') return navigate(item.id)
    if (item.kind === 'action') return navigate(...item.to)
    if (item.kind === 'change') return navigate('analyze', { change: item.id })
    const detail = { id: item.id, handled: false }
    if (page === 'analyze') window.dispatchEvent(new CustomEvent('bib:find', { detail }))
    if (!detail.handled) navigate('analyze', { c: item.id, t: 'Unavailable', u: 'Planned' })
  }

  // Nobody sees the app until they sign in.
  if (!user) {
    return (
      <div className="app app-login">
        <Backdrop />
        {mode === null && !user ? <div className="login-splash" aria-busy="true" /> : <LoginPage />}
      </div>
    )
  }
  const allowed = canOpen(user, page)

  return (
    <div className={`app ${menuOpen ? 'menu-open' : ''}`}>
      <Backdrop />
      <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => (o === 'click' ? false : 'click'))} theme={theme} onToggleTheme={toggleTheme} onSearch={onSearch} page={page} />
      <SideNav
        page={page}
        params={route.params}
        open={menuOpen}
        recent={recent}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpen={setMenuOpen}
        onClose={closeMenu}
        onNavigate={(p, params) => navigate(p, params)}
        onTour={startTour}
      />
      {!allowed && (
        <main className="page">
          <section className="card no-access">
            <div className="no-access-icon" aria-hidden="true">🔒</div>
            <h1 className="h1">Admins only</h1>
            <p className="muted">Your role ({user.role}) can analyse changes but not open this page. Ask an admin for access.</p>
            <button type="button" className="btn btn-primary" onClick={() => navigate('analyze')}>Back to Analyze</button>
          </section>
        </main>
      )}
      {allowed && page === 'analyze' && <AnalyzePage params={route.params} navigate={navigate} />}
      {allowed && page === 'batch' && <BatchPage navigate={navigate} />}
      {allowed && page === 'benchmark' && <BenchmarkPage navigate={navigate} />}
      {allowed && page === 'how' && <HowPage />}
      {allowed && page === 'admin' && <AdminPage params={route.params} navigate={navigate} />}
      <Footer navigate={navigate} onTour={startTour} />
    </div>
  )
}

export default App
