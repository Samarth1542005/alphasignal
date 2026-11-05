import { createElement } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowRight, BrainCircuit, LineChart, ShieldCheck, Sparkles } from 'lucide-react'
const MotionDiv = motion.div

const signals = [
  { icon: LineChart, label: 'Price intelligence', copy: '7-day LSTM forecasts built from years of market history.' },
  { icon: BrainCircuit, label: 'Decision engine', copy: 'Technical signals translated into one clear action.' },
  { icon: ShieldCheck, label: 'Risk context', copy: 'Understand the downside before you make a move.' },
]

export default function LandingPage({ onGetStarted }) {
  return (
    <main className="noise terminal-landing min-h-screen bg-[#050706] text-white overflow-hidden">
      <nav className="topbar relative z-10 flex items-center justify-between px-6 md:px-12 py-5">
        <div className="flex items-center gap-3">
          <div className="brand-mark"><Sparkles size={16} /></div>
          <span className="text-lg font-extrabold tracking-tight">Alpha<span className="text-[#79f2ca]">Signal</span></span>
        </div>
        <div className="flex items-center gap-5">
          <span className="eyebrow hidden md:block">AI market research</span>
          <button onClick={onGetStarted} className="text-xs border border-white/15 hover:border-[#79f2ca]/60 rounded-lg px-4 py-2.5 transition-colors">Sign in</button>
        </div>
      </nav>

      <section className="relative grid-lines min-h-[calc(100vh-76px)] px-6 md:px-12 lg:px-20 pt-20 md:pt-28 pb-20">
        <div className="max-w-6xl mx-auto w-full">
          <MotionDiv initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7 }}>
            <p className="eyebrow flex items-center gap-3 mb-8"><span className="h-px w-8 bg-[#79f2ca]" /> The signal is in the noise</p>
            <h1 className="max-w-5xl text-[clamp(3.5rem,10vw,9.5rem)] leading-[.88] font-extrabold tracking-[-.08em]">
              Make your<br /><span className="text-white/35">next move</span><br />count<span className="text-[#79f2ca]">.</span>
            </h1>
            <div className="mt-10 md:mt-14 max-w-xl flex flex-col md:flex-row md:items-end gap-7">
              <p className="text-white/45 leading-7 text-sm md:text-base">AlphaSignal turns complex market data into a focused research edge. Explore, understand, and act with more conviction.</p>
              <button onClick={onGetStarted} className="teal-button shrink-0 rounded-xl px-5 py-4 font-bold text-sm flex items-center justify-center gap-3">Enter terminal <ArrowRight size={17} /></button>
            </div>
          </MotionDiv>

          <MotionDiv initial={{ opacity: 0, y: 32 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .25 }} className="mt-24 grid md:grid-cols-3 border-y border-white/10">
            {signals.map(({ icon: SignalIcon, label, copy }, index) => (
              <div key={label} className={`py-7 md:pr-8 ${index > 0 ? 'md:pl-8 border-t md:border-t-0 md:border-l border-white/10' : ''} border-white/10`}>
                {createElement(SignalIcon, { size: 20, className: 'text-[#79f2ca] mb-7', strokeWidth: 1.5 })}
                <p className="text-xs font-bold uppercase tracking-[.14em] mb-2">{label}</p>
                <p className="text-sm text-white/40 leading-6 max-w-xs">{copy}</p>
              </div>
            ))}
          </MotionDiv>

          <div className="flex items-center justify-between mt-8 text-white/25">
            <span className="eyebrow">Built for curious investors</span>
            <ArrowDownRight size={20} />
          </div>
        </div>
        <div className="absolute -right-36 top-24 w-[32rem] h-[32rem] rounded-full border border-[#79f2ca]/10 shadow-[0_0_140px_rgba(121,242,202,.07)] pointer-events-none" />
      </section>
      <footer className="px-6 md:px-12 lg:px-20 py-8 border-t border-white/10 flex justify-between text-[10px] text-white/25 uppercase tracking-[.15em]"><span>AlphaSignal / 2026</span><span>Research, not advice</span></footer>
    </main>
  )
}
