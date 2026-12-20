import { useEffect, useState } from 'react'
import { getBacktest, getStockSummary } from '../api/stockApi'
import StockInfo from './StockInfo'
import DecisionPanel from './DecisionPanel'
import PriceChart from './PriceChart'
import IndicatorsPanel from './IndicatorsPanel'
import PredictionPanel from "./PredictionPanel";
import SentimentPanel from "./SentimentPanel";
import BacktestPanel from "./BacktestPanel";

function lookupError(err, ticker) {
  const status = err.response?.status
  if (status === 400 || status === 422) {
    return 'Check the ticker format. Try AAPL or TCS.NS.'
  }
  if (status === 404 && err.response.data?.code === 'ticker_not_found') {
    return `No quote found for “${ticker}”. Check the symbol and exchange suffix, such as .NS for NSE stocks.`
  }
  if (status === 429) return 'Too many searches. Wait a minute and try again.'
  if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
    return `The request for ${ticker} timed out. Please try again.`
  }
  if (err.code === 'ERR_NETWORK') return 'Could not reach the server. Check your connection and try again.'
  return `Market data for ${ticker} is temporarily unavailable. Please try again in a few seconds.`
}

export default function Dashboard({ ticker, onRetry }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    getStockSummary(ticker).then(data => {
      if (!data?.info || (!data.decision && !data.analysis_unavailable)) throw new Error('Incomplete summary')
      if (active) setSummary(data)
    }).catch(err => {
      if (active) setError(lookupError(err, ticker))
    })
    return () => { active = false }
  }, [ticker])

  const [backtest, setBacktest] = useState(null)
  const [backtestError, setBacktestError] = useState(null)
  useEffect(() => {
    if (!summary?.decision) return
    let active = true
    getBacktest(ticker).then(result => {
      if (!result?.horizons?.length) throw new Error('Missing forecast metrics')
      if (active) setBacktest(result)
    }).catch(err => {
      if (!active) return
      setBacktestError(err.response?.status === 400
        ? err.response.data.detail
        : 'Walk-forward results are unavailable.')
    })
    return () => { active = false }
  }, [summary, ticker])

  if (!summary && !error) return (
    <div className="flex flex-col items-center justify-center mt-32 gap-4">
      <div className="w-10 h-10 border-2 border-violet-400/25 border-t-violet-300 rounded-full animate-spin shadow-[0_0_24px_rgba(167,139,250,.45)]"></div>
      <p className="text-white/30 text-sm">Analyzing {ticker}...</p>
      <p className="text-white/20 text-xs max-w-xs text-center">
        First request may take up to 45 seconds while the server wakes up.
      </p>
    </div>
  )

  if (error) return (
    <div className="flex items-center justify-center mt-32">
      <div className="bg-red-400/5 border border-red-400/20 rounded-xl px-6 py-4">
        <p role="alert" className="text-red-400 text-sm">{error}</p>
        <button type="button" onClick={onRetry} className="ghost-button mt-3 px-4 py-2 text-sm">
          Retry {ticker}
        </button>
      </div>
    </div>
  )

  if (summary.analysis_unavailable) return (
    <div className="terminal-dashboard flex flex-col gap-4">
      <StockInfo info={summary.info} />
      <div className="surface p-5 text-sm" role="status">
        Price history is temporarily unavailable. We need it to calculate the indicators and recommendation.
        <button type="button" onClick={onRetry} className="ghost-button ml-3 px-4 py-2">
          Retry analysis
        </button>
      </div>
    </div>
  )

  return (
    <div className="terminal-dashboard flex flex-col gap-4">
      <StockInfo info={summary.info} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <PriceChart ticker={ticker} currency={summary.info.currency} />
        </div>
        <div>
          <DecisionPanel summary={summary} />
        </div>
      </div>
      <IndicatorsPanel indicators={summary.indicators} />
      <PredictionPanel horizons={backtest?.horizons} ticker={ticker} currency={summary.info.currency} />
      <SentimentPanel ticker={ticker} />
      <BacktestPanel results={backtest} error={backtestError} ticker={ticker} currency={summary.info.currency} />
    </div>
  )
}
