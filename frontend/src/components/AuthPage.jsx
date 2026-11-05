import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'
const MotionDiv = motion.div

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState('login')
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
    <main className="noise terminal-auth min-h-screen bg-[#050706] text-white grid lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden lg:flex grid-lines border-r border-white/10 p-12 flex-col justify-between">
        <div className="flex items-center gap-3"><div className="brand-mark"><Sparkles size={16} /></div><span className="text-lg font-extrabold">Alpha<span className="text-[#79f2ca]">Signal</span></span></div>
        <div><p className="eyebrow mb-5">Your research workspace</p><h1 className="text-6xl font-extrabold tracking-[-.07em] leading-[.9]">Clarity<br /><span className="text-white/30">compounds.</span></h1></div>
        <p className="text-xs text-white/30 max-w-xs leading-5">A focused terminal for market context, forecasts, and decisions made with intention.</p>
      </section>
      <section className="flex items-center justify-center p-6 md:p-12">
        <MotionDiv initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <button onClick={() => window.history.back()} className="text-white/35 hover:text-white flex items-center gap-2 text-xs mb-14"><ArrowLeft size={15} /> Back</button>
          <div className="lg:hidden flex items-center gap-3 mb-12"><div className="brand-mark"><Sparkles size={16} /></div><span className="text-lg font-extrabold">Alpha<span className="text-[#79f2ca]">Signal</span></span></div>
          <p className="eyebrow mb-4">{mode === 'login' ? 'Welcome back' : 'Get started'}</p>
          <h1 className="text-4xl font-extrabold tracking-[-.06em] mb-3">{mode === 'login' ? 'Enter the signal.' : 'Build your edge.'}</h1>
          <p className="text-sm text-white/40 mb-9">{mode === 'login' ? 'Sign in to continue your research.' : 'Create your free research workspace.'}</p>
          <div className="flex gap-1 border-b border-white/10 mb-8">
            {['login', 'signup'].map(value => <button key={value} onClick={() => { setMode(value); setError(null); setMessage(null) }} className={`pb-3 px-1 mr-5 text-xs uppercase tracking-wider ${mode === value ? 'text-[#79f2ca] border-b border-[#79f2ca]' : 'text-white/30'}`}>{value === 'login' ? 'Sign in' : 'Create account'}</button>)}
          </div>
          <div className="space-y-5">
            <label className="block"><span className="eyebrow block mb-2">Email address</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmit()} placeholder="you@company.com" className="search-shell w-full px-4 py-3.5 text-sm bg-transparent outline-none" /></label>
            <label className="block"><span className="eyebrow block mb-2">Password</span><input type="password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmit()} placeholder="••••••••" className="search-shell w-full px-4 py-3.5 text-sm bg-transparent outline-none" /></label>
            {mode === 'signup' && password.length > 0 && password.length < 6 && <p className="text-amber-300 text-xs">Password must be at least 6 characters.</p>}
            {error && <p className="text-red-300 bg-red-400/5 border border-red-400/20 rounded-lg p-3 text-xs">{error}</p>}
            {message && <p className="text-[#79f2ca] bg-[#79f2ca]/5 border border-[#79f2ca]/20 rounded-lg p-3 text-xs">{message}</p>}
            <button onClick={handleSubmit} disabled={loading || !email || !password} className="teal-button w-full py-4 rounded-xl font-bold text-sm disabled:opacity-40 flex items-center justify-center gap-2">{loading ? 'Connecting...' : mode === 'login' ? 'Continue' : 'Create workspace'} {!loading && <ArrowRight size={16} />}</button>
          </div>
          <p className="text-[10px] text-white/20 mt-8 leading-5">By continuing, you agree to use AlphaSignal for research purposes only. This is not financial advice.</p>
        </MotionDiv>
      </section>
    </main>
  )
}
