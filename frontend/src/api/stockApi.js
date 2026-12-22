import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://samarth1542005--alphasignal-api.us-east.modal.run/api',
  timeout: 90000, // Allow for a cold start on the hosted API.
})

// Share concurrent requests, including React StrictMode's second effect.
// Reuse successful, expensive panel results briefly when revisiting a ticker.
const pending = new Map()
const recent = new Map()

function getStockData(ticker, endpoint, reuse = false) {
  const url = `/stock/${encodeURIComponent(ticker)}/${endpoint}`
  const cached = recent.get(url)
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.data)
  if (pending.has(url)) return pending.get(url)

  const request = api.get(url).then(({ data }) => {
    if (reuse) {
      recent.set(url, { data, expires: Date.now() + 60000 })
      if (recent.size > 30) recent.delete(recent.keys().next().value)
    }
    return data
  }).finally(() => pending.delete(url))

  pending.set(url, request)
  return request
}

export const getStockSummary = ticker => getStockData(ticker, 'summary')
export const getStockHistory = (ticker, period = '1y') =>
  getStockData(ticker, `history?period=${encodeURIComponent(period)}`)
export const getStockIndicators = ticker => getStockData(ticker, 'indicators')
export const getPrediction = ticker => getStockData(ticker, 'predict', true)
export const getSentiment = ticker => getStockData(ticker, 'sentiment', true)
export const getBacktest = ticker => getStockData(ticker, 'backtest', true)
