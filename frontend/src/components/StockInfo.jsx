export default function StockInfo({ info }) {
  const formatMarketCap = (cap) => {
    if (cap >= 1e12) return `${(cap / 1e12).toFixed(2)}T`
    if (cap >= 1e9) return `${(cap / 1e9).toFixed(2)}B`
    if (cap >= 1e6) return `${(cap / 1e6).toFixed(2)}M`
    return cap
  }

  const symbol = new Intl.NumberFormat('en-IN', { style: 'currency', currency: info.currency || 'USD' }).formatToParts(0).find(part => part.type === 'currency')?.value || '$'

  return (
    <div className="surface p-5 md:p-7 mb-0">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <p className="eyebrow mb-3">Asset overview</p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">{info.name}</h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-violet-300 text-xs mono">{info.ticker}</span>
            <span className="w-1 h-1 bg-white/20 rounded-full"></span>
            <span className="text-xs bg-white/5 border border-white/10 text-white/50 px-2 py-0.5 rounded-md">{info.sector}</span>
            <span className="text-xs bg-white/5 border border-white/10 text-white/50 px-2 py-0.5 rounded-md">{info.currency}</span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-4xl md:text-5xl font-extrabold text-white tracking-tight">{symbol}{info.current_price?.toLocaleString()}</p>
          <p className="eyebrow mt-2">{info.price_source === 'close' ? 'Latest available close' : 'Current price'}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
        {[
          { label: 'Market Cap', value: info.market_cap == null ? 'N/A' : `${symbol}${formatMarketCap(info.market_cap)}`, color: 'text-white' },
          { label: 'P/E Ratio', value: info.pe_ratio?.toFixed(2) || 'N/A', color: 'text-white' },
          { label: '52W High', value: info['52_week_high'] == null ? 'N/A' : `${symbol}${info['52_week_high'].toLocaleString()}`, color: 'text-emerald-400' },
          { label: '52W Low', value: info['52_week_low'] == null ? 'N/A' : `${symbol}${info['52_week_low'].toLocaleString()}`, color: 'text-red-400' },
        ].map((item, i) => (
          <div key={i} className="surface surface-hover p-4">
            <p className="text-white/30 text-xs mb-1 uppercase tracking-wider">{item.label}</p>
            <p className={`text-lg font-semibold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}