import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
const MotionDiv = motion.div

export default function AuthPage({ onAuth, onBack, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const handleSubmit = async () => {
    setLoading(true); setError(null); setMessage(null)
    if (mode === 'login') {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) setError(authError.message); else onAuth(data.user)
    } else {
      const { error: authError } = await supabase.auth.signUp({ email, password })
      if (authError) setError(authError.message)
      else { setMessage('Account created. Check your email to confirm, then log in.'); setMode('login') }
    }
    setLoading(false)
  }

  return (
    <div className="violet-page">
    <main className="site-canvas terminal-auth auth-stage text-white grid lg:grid-cols-[1fr_1.05fr]">
      <section className="auth-aside hidden lg:flex p-12 flex-col justify-between">
        <div className="flex items-center gap-2.5 relative z-10"><div className="brand-mark"><Sparkles size={14} /></div><span className="font-semibold">AlphaSignal</span></div>
        <div className="relative z-10">
          <span className="pill-badge"><Sparkles size={12} /> Research workspace</span>
          <h1 className="text-4xl font-semibold tracking-tight leading-tight mt-5">Research any listed stock in one place.</h1>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300 leading-6">
            <li>BUY, SELL, or HOLD, with the reasoning written out.</li>
            <li>A 7-session price forecast and FinBERT news sentiment.</li>
            <li>A backtest of forecast errors against a last-close baseline.</li>
          </ul>
        </div>
        <p className="relative z-10 text-xs text-zinc-400 max-w-sm leading-5 flex gap-2"><ShieldCheck size={14} className="shrink-0 mt-0.5" /> For research. AlphaSignal is not a broker and does not give financial advice.</p>
        <div className="pointer-events-none absolute inset-0 opacity-80 scale-90" aria-hidden="true">
          <div className="orb-haze" />
        </div>
      </section>
      <section className="flex items-center justify-center p-6 md:p-12">
        <MotionDiv initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <button onClick={onBack} className="text-zinc-400 hover:text-white flex items-center gap-2 text-sm mb-12"><ArrowLeft size={15} /> Back</button>
          <div className="lg:hidden flex items-center gap-2.5 mb-10"><div className="brand-mark"><Sparkles size={14} /></div><span className="font-semibold">AlphaSignal</span></div>
          <h1 className="text-3xl font-semibold tracking-tight mb-2">{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
          <p className="text-sm text-zinc-400 mb-8">{mode === 'login' ? 'Continue to your research workspace.' : 'Create an account to use the research workspace.'}</p>
          <div className="flex gap-1 border-b border-white/10 mb-8">
            {['login', 'signup'].map(value => <button key={value} onClick={() => { setMode(value); setError(null); setMessage(null) }} className={`pb-3 px-1 mr-5 text-sm ${mode === value ? 'text-white border-b-2 border-violet-400' : 'text-zinc-500'}`}>{value === 'login' ? 'Sign in' : 'Create account'}</button>)}
          </div>
          <div className="space-y-5">
            <label className="block"><span className="eyebrow block mb-2">Email address</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmit()} placeholder="you@company.com" className="search-shell w-full px-4 py-3.5 text-sm bg-transparent outline-none" /></label>
            <label className="block"><span className="eyebrow block mb-2">Password</span><input type="password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmit()} placeholder="••••••••" className="search-shell w-full px-4 py-3.5 text-sm bg-transparent outline-none" /></label>
            {mode === 'signup' && password.length > 0 && password.length < 6 && <p className="text-amber-300 text-xs">Password must be at least 6 characters.</p>}
            {error && <p className="text-red-300 bg-red-400/5 border border-red-400/20 rounded-lg p-3 text-xs">{error}</p>}
            {message && <p className="text-violet-200 bg-violet-400/10 border border-violet-400/20 rounded-lg p-3 text-xs">{message}</p>}
            <button onClick={handleSubmit} disabled={loading || !email || !password} className="purple-button w-full py-4 text-sm disabled:opacity-40">{loading ? 'Connecting...' : mode === 'login' ? 'Continue' : 'Create workspace'} {!loading && <ArrowRight size={16} />}</button>
          </div>
          <p className="text-[10px] text-white/20 mt-8 leading-5">By continuing, you agree to use AlphaSignal for research purposes only. This is not financial advice.</p>
        </MotionDiv>
      </section>
    </main>
    </div>
  )
}
