import { useCallback, useEffect, useState } from 'react'
import { TopBar } from './components/TopBar.jsx'
import { SideNav } from './components/SideNav.jsx'
import { Bubbles } from './components/Bubbles.jsx'
import { readRecent, pushRecent } from './lib/recent.js'
import { AnalyzePage } from './pages/AnalyzePage.jsx'
import { BatchPage } from './pages/BatchPage.jsx'
import { BenchmarkPage } from './pages/BenchmarkPage.jsx'
import { HowPage } from './pages/HowPage.jsx'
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

  const page = ['analyze', 'batch', 'benchmark', 'how'].includes(route.page) ? route.page : 'analyze'
  const paramKey = page === 'analyze' ? JSON.stringify(route.params) : ''
  useEffect(() => {
    if (paramKey && paramKey !== '{}') setRecent(pushRecent(JSON.parse(paramKey)))
  }, [paramKey])

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  const startTour = () => {
    if (page !== 'analyze') navigate('analyze')
    setTimeout(() => window.dispatchEvent(new Event('bib:tour')), page === 'analyze' ? 0 : 400)
  }
  // Search results: a service is shown on the current map when the change reaches it, otherwise
  // it opens a what-if for that service; a practice change or page opens directly.
  const onSearch = (item) => {
    if (item.kind === 'page') return navigate(item.id)
    if (item.kind === 'change') return navigate('analyze', { change: item.id })
    const detail = { id: item.id, handled: false }
    if (page === 'analyze') window.dispatchEvent(new CustomEvent('bib:find', { detail }))
    if (!detail.handled) navigate('analyze', { c: item.id, t: 'Unavailable', u: 'Planned' })
  }

  return (
    <div className={`app ${menuOpen ? 'menu-open' : ''}`}>
      <Bubbles />
      <TopBar menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => (o === 'click' ? false : 'click'))} theme={theme} onToggleTheme={toggleTheme} onSearch={onSearch} />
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
      {page === 'analyze' && <AnalyzePage params={route.params} navigate={navigate} />}
      {page === 'batch' && <BatchPage navigate={navigate} />}
      {page === 'benchmark' && <BenchmarkPage navigate={navigate} />}
      {page === 'how' && <HowPage />}
      <footer className="footer">
        INNOVEDAM 2026 · WillItBreak? (PS-04 "Before It Breaks") · Simulated risk exposure on fictional data, not a real outage prediction.
      </footer>
    </div>
  )
}

export default App
