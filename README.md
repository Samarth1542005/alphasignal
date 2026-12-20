# AlphaSignal — AI Stock Predictor & Decision Support System

> A full-stack AI/ML web application that combines statistical price forecasts, NLP-based news sentiment analysis, and technical analysis into a unified stock research dashboard.

**Built by Samarth Raut — 3rd Year AI & Data Science, PICT Pune**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-black?style=flat-square)](https://alphasignal.vercel.app)
[![Backend](https://img.shields.io/badge/Backend-Render-purple?style=flat-square)](https://alphasignal-api.onrender.com)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=flat-square)](https://github.com/Samarth1542005/alphasignal)

---

## What is AlphaSignal?

AlphaSignal is a placement-ready, production-grade stock analysis platform that lets users search any NSE or NYSE listed stock and instantly get:

- A **BUY / SELL / HOLD** recommendation powered by a weighted technical scoring engine
- A **seven-session forecast** and walk-forward backtest
- **News sentiment analysis** using ProsusAI's FinBERT model
- **Technical indicators** — RSI, MACD, Bollinger Bands, SMA 20/50
- A **personal portfolio tracker** with live P&L — backed by Supabase PostgreSQL

---

## Features

### Price forecasts
- Estimate each of the next seven sessions independently from the latest completed close.
- Compare each price forecast against the actual close and a flat-price baseline.
- Inspect historical price errors and directional hit rates for each horizon.

### AI Decision Engine (BUY / SELL / HOLD)
- Weighted scoring system combining 5 technical indicators
- Shows the signed indicator score from −7 to +7, separate from forecast accuracy
- Includes plain-English reasoning (e.g. "RSI is oversold at 28, MACD shows bullish crossover")
- Risk classification — LOW / MEDIUM / HIGH based on volatility

### News Sentiment Analysis
- Fetches latest financial headlines via NewsAPI
- Each headline is scored using ProsusAI's FinBERT — a BERT model fine-tuned on financial text
- Returns per-headline sentiment (positive / negative / neutral) with confidence score
- Overall sentiment breakdown shown as a percentage bar

### Technical Indicators Panel
- RSI (14) — Relative Strength Index with overbought/oversold detection
- MACD — Moving Average Convergence Divergence with signal line and histogram
- Bollinger Bands — Upper, middle, lower bands with position interpretation
- SMA 20 & SMA 50 — Short and medium term trend detection
- Each indicator shown with value, interpretation tag, and plain-English description

### Portfolio Tracker
- Per-user portfolio system backed by Supabase PostgreSQL
- Row Level Security (RLS) — each user can only access their own data
- Add holdings with ticker, quantity, and buy price
- Live P&L calculation using real-time yfinance prices
- Total invested, current value, and profit/loss shown at a glance

### Authentication
- Email + password authentication via Supabase Auth
- bcrypt password hashing and JWT session management
- Email confirmation flow
- Persistent sessions across page refreshes

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js + Vite + Tailwind CSS v3 |
| Charts | Recharts |
| Backend | FastAPI (Python) |
| ML — Price Prediction | Regularized regression with NumPy |
| ML — Sentiment | HuggingFace Transformers + ProsusAI/FinBERT |
| Stock Data | yfinance |
| News Data | NewsAPI |
| Database | PostgreSQL via Supabase |
| Auth | Supabase Auth |
| Frontend Deployment | Vercel |
| Backend Deployment | Render + HuggingFace Spaces |

---

## Architecture
```
User (Browser)
      ↓
React Frontend (Vercel)
      ↓                        ↓
FastAPI Backend (Render)    ML Service (HuggingFace Spaces)
      ↓                        ↓
  yfinance                  Ridge regression + FinBERT
  NewsAPI                   
      ↓
Supabase PostgreSQL
```

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/stock/{ticker}/info` | Company info, price, market cap |
| GET | `/api/stock/{ticker}/history` | OHLCV price history |
| GET | `/api/stock/{ticker}/indicators` | RSI, MACD, Bollinger Bands, SMA |
| GET | `/api/stock/{ticker}/decision` | BUY/SELL/HOLD with indicator score |
| GET | `/api/stock/{ticker}/summary` | All of the above in one call |
| GET | `/api/stock/{ticker}/predict` | Seven direct price forecasts |
| GET | `/api/stock/{ticker}/backtest` | Walk-forward errors and last-close comparison per horizon |
| GET | `/api/stock/{ticker}/sentiment` | FinBERT news sentiment analysis |
| GET | `/api/stock/{ticker}/price` | Current live price |

---

## Project Structure
```
alphasignal/
├── frontend/                  # React + Vite + Tailwind
│   ├── src/
│   │   ├── components/
│   │   │   ├── LandingPage.jsx
│   │   │   ├── AuthPage.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── StockInfo.jsx
│   │   │   ├── PriceChart.jsx
│   │   │   ├── DecisionPanel.jsx
│   │   │   ├── IndicatorsPanel.jsx
│   │   │   ├── PredictionPanel.jsx
│   │   │   ├── SentimentPanel.jsx
│   │   │   └── PortfolioPage.jsx
│   │   ├── api/
│   │   │   └── stockApi.js
│   │   └── lib/
│   │       └── supabase.js
│
├── backend/                   # FastAPI
│   ├── app/
│   │   ├── routers/
│   │   │   ├── stock.py
│   │   │   ├── prediction.py
│   │   │   └── sentiment.py
│   │   ├── services/
│   │   │   └── sentiment.py
│   │   ├── ml/
│   │   │   ├── train.py
│   │   │   └── predict.py
│   │   └── main.py
│
└── README.md
```

---

## Run Locally

> For a complete step-by-step guide, see **[SETUP.md](./SETUP.md)**.
> For an implementation-level architecture, feature, tradeoff, and interview walkthrough, see **[PROJECT_DEEP_DIVE.md](./PROJECT_DEEP_DIVE.md)**.

### Prerequisites
- Python **3.11**
- Node.js 18+

### Backend
```bash
cd alphasignal/backend
python3.11 -m venv venv
source venv/bin/activate       # macOS/Linux
# .\venv\Scripts\activate      # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Runs on `http://localhost:8000` · Docs at `http://localhost:8000/docs`

### Frontend
```bash
cd alphasignal/frontend
npm install
npm run dev
```

Runs on `http://localhost:5173`

### Environment Variables

Create `backend/.env`:
```env
APP_NAME=AlphaSignal
DEBUG=False
NEWS_API_KEY=your_newsapi_key
FINNHUB_KEY=your_finnhub_key     # optional
```

Create `frontend/.env.local`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_URL=http://localhost:8000/api
```

---

## ML Model Details

### Price model and validation

The backend requests five years of adjusted daily bars. For each forecast horizon from one through seven sessions, it fits ridge regression to the sign of up to 756 completed returns. Inputs include the overnight gap, intraday move, position in the daily range, relative volume and five-session mean position. Rolling volatility and the historical median absolute move translate the direction score into a small price change from the starting close. The score is not a probability.

The backtest refits at every historical close, using only outcomes known then. It covers up to 90 next-session forecasts and 84 seven-session forecasts. Both the prediction and the actual price are compared with the same starting close. Flat moves receive no directional credit. MAPE is the mean absolute price error divided by each actual price, expressed as a percentage. The baseline holds the starting close constant. Adjacent multi-session windows overlap.

See [the forecast evaluation](FORECAST_EVALUATION.md) for results, limitations and the benchmark command. The legacy API field `confidence` is a rule-based indicator score for older clients. The UI displays the underlying signed score.

### FinBERT
- Model: `ProsusAI/finbert`
- Task: Financial sentiment classification
- Labels: positive / negative / neutral
- Input: News headline (max 512 tokens)

---

## Database Schema
```sql
holdings (
  id          uuid primary key,
  user_id     uuid references auth.users(id),
  ticker      text,
  company_name text,
  quantity    numeric,
  buy_price   numeric,
  created_at  timestamp with time zone
)
```

Row Level Security enabled — users can only access their own holdings.

---

## Author

**Samarth Raut**
4th Year — AI & Data Science Engineering
PICT Pune (Pune Institute of Computer Technology)

[![GitHub](https://img.shields.io/badge/GitHub-Samarth1542005-181717?style=flat-square)](https://github.com/Samarth1542005/alphasignal)
