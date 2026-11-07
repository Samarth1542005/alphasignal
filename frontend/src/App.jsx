import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import LandingPage from './components/LandingPage'
import AuthPage from './components/AuthPage'
import SearchBar from './components/SearchBar'
import Dashboard from './components/Dashboard'
import { AnimatePresence, motion } from 'framer-motion'
import { LogOut, Sparkles } from 'lucide-react'
import './App.css'
const MotionDiv = motion.div

export default function App() {
  const [view, setView] = useState('landing')
  const [user, setUser] = useState(null)
  const [ticker, setTicker] = useState(null)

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
    setTicker(null)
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
      <AuthPage
        initialMode={view === 'auth-signup' ? 'signup' : 'login'}
        onBack={() => setView('landing')}
        onAuth={(user) => { setUser(user); setView('app') }}
      />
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
            <p className="text-sm text-zinc-400 mt-2 max-w-xl">Search an NSE or NYSE ticker for a recommendation, a 7-day forecast, news sentiment, and technical indicators.</p>
          </div>
        </div>
        <SearchBar onSearch={setTicker} />
        <AnimatePresence mode="wait">
          {ticker && <MotionDiv key={ticker} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45 }}><Dashboard ticker={ticker} /></MotionDiv>}
        </AnimatePresence>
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
                  onClick={() => setTicker(s)}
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
