import { Activity, ShieldAlert, Sparkles } from 'lucide-react'

export default function DecisionPanel({ summary }) {
  const { decision, score, risk, reasons } = summary

  const decisionConfig = {
    BUY:  { color: 'text-emerald-400', bg: 'bg-emerald-400/8', border: 'border-emerald-400/20', dot: 'bg-emerald-400' },
    SELL: { color: 'text-red-400',     bg: 'bg-red-400/8',     border: 'border-red-400/20',     dot: 'bg-red-400' },
    HOLD: { color: 'text-amber-400',   bg: 'bg-amber-400/8',   border: 'border-amber-400/20',   dot: 'bg-amber-400' },
  }

  const riskConfig = {
    LOW:    { color: 'text-emerald-400', bg: 'bg-emerald-400/8',  border: 'border-emerald-400/20' },
    MEDIUM: { color: 'text-amber-400',   bg: 'bg-amber-400/8',    border: 'border-amber-400/20' },
    HIGH:   { color: 'text-red-400',     bg: 'bg-red-400/8',      border: 'border-red-400/20' },
  }

  const config = decisionConfig[decision]
  const rConfig = riskConfig[risk]

  return (
    <div className="panel-shell p-5 md:p-6 h-full flex flex-col gap-4">

      <div className={`${config.bg} ${config.border} border rounded-2xl p-6 text-center relative overflow-hidden`}>
        <Sparkles className="absolute right-4 top-4 opacity-30" size={16} />
        <p className="eyebrow mb-4">Technical signal</p>
        <div className="flex items-center justify-center gap-3">
          <div className={`w-2.5 h-2.5 rounded-full ${config.dot} shadow-[0_0_16px_currentColor]`}></div>
          <p className={`text-4xl font-black tracking-tight ${config.color}`}>{decision}</p>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-white/30 mb-1">
            <span className="mono">Indicator score</span>
            <span>{score > 0 ? "+" : ""}{score} (−7 to +7)</span>
          </div>
          <div className="w-full bg-black/20 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full ${config.dot}`}
              style={{ width: `${Math.abs(score ?? 0) / 7 * 100}%` }}
            ></div>
          </div>
        </div>
      </div>

      <div className={`${rConfig.bg} ${rConfig.border} border rounded-xl p-4 flex items-center justify-between`}>
        <p className="eyebrow flex items-center gap-2"><ShieldAlert size={13} /> Risk level</p>
        <p className={`text-sm font-bold ${rConfig.color}`}>{risk}</p>
      </div>

      <div className="flex-1">
        <p className="eyebrow flex items-center gap-2 mb-3"><Activity size={13} /> Signal analysis</p>
        <div className="flex flex-col gap-2">
          {reasons.map((reason, i) => (
            <div key={i} className="flex gap-3 metric-tile px-4 py-3">
              <span className="text-violet-300/80 mono text-[10px] mt-0.5 flex-shrink-0">{String(i + 1).padStart(2, '0')}</span>
              <p className="text-sm text-white/60 leading-relaxed">{reason}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}