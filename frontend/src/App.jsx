import { useEffect, useState } from 'react'
import { TopBar } from './components/TopBar.jsx'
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

  return (
    <div className="app">
      <TopBar page={page} onNavigate={(p) => navigate(p)} theme={theme} onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} />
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
