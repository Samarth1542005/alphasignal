import { lazy, Suspense, useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import LandingPage from './components/LandingPage'
import SearchBar from './components/SearchBar'
import { LogOut, Sparkles } from 'lucide-react'
import './App.css'
const AuthPage = lazy(() => import('./components/AuthPage'))
const Dashboard = lazy(() => import('./components/Dashboard'))

export default function App() {
  const [view, setView] = useState('landing')
  const [user, setUser] = useState(null)
  const [search, setSearch] = useState(null)
  const ticker = search?.ticker
  const analyze = symbol => setSearch(previous => ({
    ticker: symbol,
    id: (previous?.id ?? 0) + 1,
  }))

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user)
        setView('app')
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(session.user)
        setView('app')
      } else {
        setUser(null)
        setView('landing')
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut()
    } catch {
      // Ignore 403s from expired tokens — local session is cleared regardless
    }
    setSearch(null)
    setView('landing')
  }

  if (view === 'landing') {
    return (
      <LandingPage
        onLogin={() => setView('auth-login')}
        onRegister={() => setView('auth-signup')}
      />
    )
  }
  if (view === 'auth' || view === 'auth-login' || view === 'auth-signup') {
    return (
      <Suspense fallback={<div className="violet-page" role="status">Loading…</div>}>
        <AuthPage
          initialMode={view === 'auth-signup' ? 'signup' : 'login'}
          onBack={() => setView('landing')}
          onAuth={(user) => { setUser(user); setView('app') }}
        />
      </Suspense>
    )
  }

  return (
    <div className="violet-page">
    <div className="site-canvas app-shell terminal-root min-h-screen text-white">
      <nav className="topbar sticky top-0 z-50">
        <div className="flex items-center gap-2.5">
          <div className="brand-mark"><Sparkles size={14} /></div>
          <span className="font-semibold tracking-tight">AlphaSignal</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white/40 text-xs hidden md:block mono">{user?.email}</span>
          <button
            onClick={handleLogout}
            className="ghost-button flex items-center gap-2 px-3 py-2 text-white/70 text-xs"
          >
            <LogOut size={14} /> <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </nav>

      <main className="dashboard-main terminal-main relative z-10">
        <div className="flex items-end justify-between gap-5 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Research a stock</h1>
            <p className="text-sm text-zinc-400 mt-2 max-w-xl">Search an NSE or NYSE ticker for a recommendation, a 7-session forecast, news sentiment, and technical indicators.</p>
          </div>
        </div>
        <SearchBar onSearch={analyze} />
        {ticker && (
          <Suspense key={search.id} fallback={<p role="status">Loading dashboard…</p>}>
            <Dashboard ticker={ticker} onRetry={() => analyze(ticker)} />
          </Suspense>
        )}
        {!ticker && (
          <div className="surface mt-8 flex flex-col items-center justify-center gap-5 text-center px-6 py-16">
            <div>
              <h2 className="text-xl font-semibold tracking-tight mb-2">Nothing selected yet</h2>
              <p className="text-zinc-400 max-w-md text-sm leading-6">Pick a ticker below, or type one above. You will get a recommendation, a forecast, sentiment, and the indicators behind them.</p>
            </div>
            <div className="flex gap-2 mt-2 flex-wrap justify-center">
              {['TCS.NS', 'RELIANCE.NS', 'INFY.NS', 'AAPL', 'NVDA', 'TSLA'].map(s => (
                <button
                  key={s}
                  onClick={() => analyze(s)}
                  className="ticker-chip px-3.5 py-2 text-xs mono"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
    </div>
  )
}
