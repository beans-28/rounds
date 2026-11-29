import { useEffect } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting } from './db'
import Home from './pages/Home'
import Library from './pages/Library'
import ModuleView from './pages/ModuleView'
import Review from './pages/Review'
import Flashcards from './pages/Flashcards'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'

const NAV = [
  { to: '/', label: 'Home', icon: '🏠' },
  { to: '/library', label: 'Library', icon: '📚' },
  { to: '/review', label: 'Review', icon: '🩺' },
  { to: '/flashcards', label: 'Cards', icon: '🗂️' },
  { to: '/dashboard', label: 'Progress', icon: '📈' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
]

export type Theme = 'system' | 'light' | 'dark'

export default function App() {
  const theme = useLiveQuery(() => getSetting<Theme>('theme', 'system'), [], 'system')

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
  }, [theme])

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <img src="./favicon.svg" alt="" width={24} height={24} /> Rounds
        </span>
      </header>

      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/library/:id" element={<ModuleView />} />
          <Route path="/review" element={<Review />} />
          <Route path="/flashcards" element={<Flashcards />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>

      <nav className="nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="nav-item">
            <span className="nav-icon" aria-hidden>{n.icon}</span>
            <span className="nav-label">{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
