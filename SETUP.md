# AlphaSignal — Local Development Setup Guide

This guide walks you through running the entire AlphaSignal stack on your local machine from scratch.

---

## Prerequisites

| Tool | Required Version | Install Link |
|---|---|---|
| **Python** | 3.11 (recommended — TensorFlow 2.x requires ≤ 3.12) | [python.org](https://python.org) |
| **Node.js** | 18+ (20 LTS recommended) | [nodejs.org](https://nodejs.org) |
| **npm** | Bundled with Node.js | — |
| **Git** | Any recent version | [git-scm.com](https://git-scm.com) |

> **Important:** Use **Python 3.11** specifically. TensorFlow 2.21 does **not** support Python 3.12+ and will fail to install.

---

## Project Structure

```
alphasignal/
├── backend/           ← FastAPI server (Python)
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── limiter.py
│   │   ├── routers/   ← API route handlers
│   │   ├── services/  ← Business logic (data, indicators, sentiment)
│   │   └── ml/        ← LSTM training, prediction, backtesting
│   └── requirements.txt
├── frontend/          ← React + Vite + Tailwind CSS
│   ├── src/
│   │   ├── components/
│   │   ├── api/
│   │   └── lib/
│   └── package.json
├── README.md
└── SETUP.md           ← You are here
```

---

## Step 1 — Clone the Repository

```bash
git clone https://github.com/Samarth1542005/alphasignal.git
cd alphasignal
```

---

## Step 2 — Configure Environment Variables

You need two `.env` files — one for the backend, one for the frontend.

### 2a. Backend — `backend/.env`

Create the file:

```bash
touch backend/.env
```

Paste in the following (fill in your own keys):

```env
APP_NAME=AlphaSignal
DEBUG=False

# Get a free key at https://newsapi.org
NEWS_API_KEY=your_newsapi_key_here

# Optional — Finnhub is a Tier 3 fallback for less-covered stocks
# Get a free key at https://finnhub.io
FINNHUB_KEY=your_finnhub_key_here

# Optional — needed only if you push models to HuggingFace Spaces
HF_TOKEN=your_hf_token_here
```

> **Note:** The app will run fine **without** `FINNHUB_KEY` and `HF_TOKEN`. Finnhub is only used as a fallback when NewsAPI + Yahoo RSS find fewer than 5 articles.

### 2b. Frontend — `frontend/.env.local`

Create the file:

```bash
touch frontend/.env.local
```

Paste in:

```env
# Your Supabase project URL and anon key
# Create a free project at https://supabase.com
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# Backend API URL — point this at your local backend
VITE_API_URL=http://localhost:8000/api
```

> **Tip:** If you don't have a Supabase project, create a free one at [supabase.com](https://supabase.com). You'll need it for user authentication and the portfolio tracker feature.

---

## Step 3 — Set Up the Backend

> **Apple Silicon (M1/M2/M3) Mac?** TensorFlow 2.21 has **no standard pip wheel** for
> Python 3.12+ on Apple Silicon. You **must** use Python 3.11 and create a **fresh, clean** venv.
> If your system `python3.11 -m venv` creates a venv that shows `python3.14` in the bin folder,
> it means an old stale venv existed — delete it first (`rm -rf venv`) then recreate.

### 3a. Create a Clean Python 3.11 Virtual Environment

```bash
cd backend

# Remove any old/stale venv first
rm -rf venv

# Create a fresh Python 3.11 venv (must be exactly 3.11)
python3.11 -m venv venv

# Activate it
source venv/bin/activate          # macOS / Linux
# .\venv\Scripts\activate         # Windows (PowerShell)
```

Verify the venv is using Python 3.11:

```bash
python --version
# Must print: Python 3.11.x
# If it says 3.12, 3.13, or 3.14 — stop, delete the venv, and recreate
```

### 3b. Install Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

> **Note:** The first install takes several minutes — it downloads TensorFlow (~500 MB), PyTorch (~800 MB),
> and the HuggingFace Transformers stack (FinBERT). This is normal.

If you see `ERROR: No matching distribution found for tensorflow==2.21.0`, your venv is **not** Python 3.11.
Run `python --version` to confirm, then follow 3a again.

### 3c. Start the Backend Server

From inside the `backend/` directory (with the venv active):

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

You should see:

```
INFO:     Uvicorn running on http://0.0.0.0:8000
INFO:     Application startup complete.
```

✅ **Backend is running at:** `http://localhost:8000`

Open `http://localhost:8000/docs` to verify — this opens the Swagger API documentation.

---

## Step 4 — Set Up the Frontend

Open a **new terminal** (keep the backend running in the first one).

### 4a. Install Node Dependencies

```bash
cd frontend
npm install
```

### 4b. Start the Development Server

```bash
npm run dev
```

You should see:

```
  VITE v8.x.x  ready in ~500ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.x.x:5173/
```

✅ **Frontend is running at:** `http://localhost:5173`

---

## Step 5 — Set Up Supabase (for Auth + Portfolio)

1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Navigate to **SQL Editor** and run the following to create the portfolio table:

```sql
create table if not exists holdings (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  ticker       text not null,
  company_name text,
  quantity     numeric not null,
  buy_price    numeric not null,
  created_at   timestamptz default now()
);

-- Enable Row Level Security
alter table holdings enable row level security;

-- Policy: users can only see/modify their own holdings
create policy "Users access own holdings" on holdings
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

3. Go to **Project Settings → API** and copy your:
   - **Project URL** → paste as `VITE_SUPABASE_URL`
   - **anon/public key** → paste as `VITE_SUPABASE_ANON_KEY`
4. Paste these into your `frontend/.env.local` file and restart `npm run dev`.

---

## How the ML Model Works (First Request)

When you search a ticker for the first time, the backend:

1. Downloads **3 years of daily OHLCV data** from Yahoo Finance
2. Engineers 8 features: `Close, Volume, RSI, MACD, MACD_Signal, BB_PCT, VOLATILITY, VOL_RATIO`
3. Trains a **two-layer LSTM** model (120-day sequence window) on 80% of the data
4. Saves the trained model and scalers to `backend/app/cache/models/`

**This takes 1–3 minutes on the first request** depending on your machine. Subsequent requests for the same ticker are instant (served from cache). Models auto-retrain once per day.

To pre-warm popular tickers before a demo, hit the predict endpoint manually:

```bash
curl http://localhost:8000/api/stock/AAPL/predict
curl http://localhost:8000/api/stock/TCS.NS/predict
```

---

## Available API Endpoints

All endpoints are accessible at `http://localhost:8000` once the backend is running.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stock/{ticker}/summary` | Company info + decision + indicators (main call) |
| `GET` | `/api/stock/{ticker}/info` | Company info, price, market cap |
| `GET` | `/api/stock/{ticker}/history?period=1y` | OHLCV price history |
| `GET` | `/api/stock/{ticker}/indicators` | RSI, MACD, Bollinger Bands, SMA 20/50 |
| `GET` | `/api/stock/{ticker}/decision` | BUY/SELL/HOLD with confidence score |
| `GET` | `/api/stock/{ticker}/predict` | 7-day LSTM price prediction |
| `GET` | `/api/stock/{ticker}/sentiment` | FinBERT news sentiment analysis |
| `GET` | `/api/stock/{ticker}/backtest` | Model backtest metrics (RMSE, MAPE, etc.) |

**Valid `period` values:** `1d`, `5d`, `1mo`, `3mo`, `6mo`, `1y`, `2y`, `5y`

Interactive docs: **`http://localhost:8000/docs`**

---

## Troubleshooting

### `ModuleNotFoundError: No module named 'app'`
Run uvicorn from **inside** the `backend/` directory, not from the project root:
```bash
cd backend
uvicorn app.main:app --reload
```

### TensorFlow installation fails on Python 3.12+
TensorFlow 2.21 requires Python ≤ 3.12. Use Python 3.11 explicitly:
```bash
python3.11 -m venv venv
```

### `VITE_SUPABASE_URL` not found — warning in browser console
Make sure you created `frontend/.env.local` (not `frontend/.env`). Vite uses `.env.local` for local overrides. Always restart `npm run dev` after editing env files.

### First prediction times out
The first request trains the LSTM — this takes 1–3 minutes. The frontend timeout is set to 90 seconds. If on a slow machine, wait for the backend logs to show training completion before retrying.

### `yfinance` returning empty / no data
Indian NSE stocks require the `.NS` suffix — e.g., `TCS.NS`, `RELIANCE.NS`, `INFY.NS`. US stocks use plain symbols: `AAPL`, `NVDA`, `TSLA`.

### Rate limit error (429)
The API limits requests to 20/minute per endpoint. If you're hitting this in development, wait 60 seconds or increase the limit in `backend/app/routers/*.py`.

---

## Quick Reference — Running Both Services

```bash
# Terminal 1 — Backend
cd alphasignal/backend
source venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend
cd alphasignal/frontend
npm run dev
```

Open **`http://localhost:5173`** in your browser.
