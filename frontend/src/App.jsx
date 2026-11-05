import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import LandingPage from './components/LandingPage'
import AuthPage from './components/AuthPage'
import SearchBar from './components/SearchBar'
import Dashboard from './components/Dashboard'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, LogOut, Sparkles } from 'lucide-react'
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

  if (view === 'landing') return <LandingPage onGetStarted={() => setView('auth')} />
  if (view === 'auth') return <AuthPage onAuth={(user) => { setUser(user); setView('app') }} />

  return (
    <div className="app-shell terminal-root noise min-h-screen text-white">
      <nav className="topbar px-5 md:px-10 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="brand-mark"><Sparkles size={16} /></div>
          <span className="text-lg font-extrabold tracking-tight">Alpha<span className="text-[#79f2ca]">Signal</span></span>
          <span className="eyebrow hidden sm:block border-l border-white/15 pl-3">research terminal</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-white/40 text-xs hidden md:block mono">{user?.email}</span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-2 text-white/45 hover:text-white border border-white/10 hover:border-white/25 rounded-lg text-xs transition-all"
          >
            <LogOut size={14} /> <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </nav>

      <main className="dashboard-main terminal-main">
        <div className="flex items-end justify-between gap-5 mb-8">
          <div>
            <p className="eyebrow mb-3">Workspace / Overview</p>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-[-.05em]">Market intelligence<span className="text-[#79f2ca]">.</span></h1>
          </div>
          <div className="hidden md:flex items-center gap-2 text-xs text-white/35 mono"><span className="h-2 w-2 rounded-full bg-[#79f2ca] shadow-[0_0_12px_#79f2ca]" /> LIVE DATA <ArrowUpRight size={14} /></div>
        </div>
        <SearchBar onSearch={setTicker} />
        <AnimatePresence mode="wait">
          {ticker && <MotionDiv key={ticker} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45 }}><Dashboard ticker={ticker} /></MotionDiv>}
        </AnimatePresence>
        {!ticker && (
          <div className="grid-lines surface mt-10 md:mt-16 min-h-[360px] flex flex-col items-center justify-center gap-6 text-center px-6">
            <div className="brand-mark w-14 h-14 rounded-2xl">
              <Sparkles size={24} />
            </div>
            <div>
              <p className="eyebrow mb-3">Start your research</p>
              <h2 className="text-2xl md:text-4xl font-extrabold tracking-[-.04em] mb-2">Find your next signal.</h2>
              <p className="text-white/40 max-w-md text-sm leading-6">Search a ticker to unlock AI forecasts, technical context, and a complete view of the market.</p>
            </div>
            <div className="flex gap-2 mt-2 flex-wrap justify-center">
              {['TCS.NS', 'RELIANCE.NS', 'INFY.NS', 'AAPL', 'NVDA', 'TSLA'].map(s => (
                <button
                  key={s}
                  onClick={() => setTicker(s)}
                  className="px-3 py-2 bg-white/[.04] hover:bg-[#79f2ca] hover:text-[#06120e] border border-white/10 rounded-lg text-xs text-white/60 transition-all duration-200 mono"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
