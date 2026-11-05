# AlphaSignal — Interview Prep Guide

> **One-line pitch:** AlphaSignal is a full-stack AI-powered stock analysis platform that combines deep learning price prediction, NLP-based news sentiment, and technical analysis to give users a BUY/SELL/HOLD recommendation for any stock.

---

## Overall Architecture (The Big Picture)

```
┌─────────────────────┐          ┌──────────────────────────────────┐
│   React Frontend    │  axios   │        FastAPI Backend            │
│   (Vercel)          │ ───────► │        (Render)                   │
│                     │  JSON    │                                   │
│  • SearchBar        │ ◄─────── │  ┌──────────┐  ┌──────────────┐  │
│  • Dashboard        │          │  │  Routers  │  │  Services    │  │
│  • Charts (Recharts)│          │  │ (stock,   │→ │ (indicators, │  │
│  • Auth (Supabase)  │          │  │  predict, │  │  sentiment,  │  │
│                     │          │  │  sentiment│  │  decision)   │  │
└────────┬────────────┘          │  └──────────┘  └──────┬───────┘  │
         │                       │                       │          │
         │                       │  ┌────────────────────▼───────┐  │
    Supabase                     │  │      ML Pipeline           │  │
    (Auth + DB)                  │  │  (train.py → predict.py)   │  │
                                 │  │  TensorFlow/Keras LSTM     │  │
                                 │  └────────────────────────────┘  │
                                 │                                  │
                                 │  External APIs:                  │
                                 │  • yfinance (stock data)         │
                                 │  • NewsAPI (headlines)            │
                                 │  • HuggingFace (FinBERT model)   │
                                 └──────────────────────────────────┘
```

### How to explain this:

> "The user opens the React frontend, types a ticker like TCS.NS, and the frontend makes API calls to my FastAPI backend. The backend fetches live stock data from Yahoo Finance, calculates technical indicators, runs an LSTM model for price prediction, analyzes news sentiment using FinBERT, and sends all of this back to the frontend as JSON. The frontend renders it into interactive charts and panels."

---

## Feature 1: LSTM Price Prediction

### What is it?
The model predicts the **next 7 trading days' closing prices** for any stock.

### What is LSTM?
- **LSTM** = **Long Short-Term Memory**. It's a type of neural network designed for **sequential data** (data where order matters — like stock prices over time).
- Normal neural networks process each input independently. LSTM remembers **patterns from the past** — if a stock has been falling for 10 days, the LSTM "remembers" that context when making its prediction.
- Think of it like this: if you're reading a sentence, you understand each word **in context** of the previous words. LSTM does the same with stock prices.

### How does your model work? (step by step)

```
Step 1: Download 3 years of daily stock data (Open, High, Low, Close, Volume)
            ↓
Step 2: Engineer 8 features from the raw data:
        Close, Volume, RSI, MACD, MACD_Signal, BB_PCT, VOLATILITY, VOL_RATIO
            ↓
Step 3: Normalize all features to 0–1 range (MinMaxScaler)
        Why? Because Close might be ₹3000 and Volume might be 10,000,000.
        Without scaling, the model would only focus on the bigger number.
            ↓
Step 4: Create sliding windows of 120 days
        Window 1: Day 1–120 → predict Day 121
        Window 2: Day 2–121 → predict Day 122
        ... and so on
            ↓
Step 5: Train the LSTM model on 80% of this data, validate on 20%
            ↓
Step 6: Save the trained model + scalers to disk (cache)
            ↓
Step 7: To predict, feed the last 120 days → get Day 1 prediction
        Append that prediction → feed days 2–121 → get Day 2 prediction
        Repeat 7 times → 7-day forecast
```

### Model Architecture

| Layer | Details | Why? |
|---|---|---|
| **LSTM Layer 1** | 128 units, return_sequences=True | Learns basic patterns from the 120-day sequence |
| **BatchNormalization** | Normalizes layer outputs | Stabilizes training, prevents very large/small values |
| **Dropout (20%)** | Randomly turns off 20% of neurons during training | Prevents overfitting (memorizing the training data) |
| **LSTM Layer 2** | 64 units | Learns higher-level patterns from Layer 1's output |
| **BatchNormalization + Dropout** | Same as above | Same reasons |
| **Dense (32, ReLU)** | Fully connected layer | Combines all learned patterns into a decision |
| **Dense (1)** | Single output neuron | Outputs one number: the predicted price |

### Key terms to know:

- **Overfitting**: When the model memorizes the training data instead of learning general patterns. Like a student memorizing answers vs. understanding the concept. Dropout + early stopping prevent this.
- **MinMaxScaler**: Squishes all values to be between 0 and 1. Formula: `(value - min) / (max - min)`.
- **Huber Loss**: The loss function used (instead of MSE). It's less sensitive to outliers — one bad day won't ruin the model's training.
- **Early Stopping**: Stops training automatically when the model stops improving. Patience=8 means "try 8 more epochs before giving up."
- **Caching**: The trained model is saved as a `.keras` file. If someone asks for the same stock again today, we load the cached model instead of retraining (takes 0 seconds vs. 2 minutes).

### If asked "Why LSTM and not some other model?"

> "LSTMs are specifically designed for time-series data. Unlike standard neural networks, they have memory gates that allow them to learn long-term dependencies in sequential data. Stock prices are inherently sequential — today's price depends on the pattern from the last few weeks/months. LSTMs capture that temporal context."

---

## Feature 2: AI Decision Engine (BUY / SELL / HOLD)

### What is it?
A **rule-based weighted scoring system** that looks at 4 technical indicators and outputs a BUY, SELL, or HOLD recommendation with a confidence percentage.

### How does it work?

```
Start with score = 0

Check RSI:
  < 30 (oversold)    → score += 2    "Stock has fallen too much, might bounce back"
  > 70 (overbought)  → score -= 2    "Stock has risen too much, might fall"

Check MACD:
  Bullish crossover  → score += 2    "Upward momentum is building"
  Bearish crossover  → score -= 2    "Downward momentum is building"

Check SMA (20 & 50):
  Price above both   → score += 2    "Stock is in an uptrend"
  Price below both   → score -= 2    "Stock is in a downtrend"

Check Bollinger Bands:
  Near lower band    → score += 1    "Price is at support, might bounce"
  Near upper band    → score -= 1    "Price is at resistance, might fall"

Final decision:
  score >= 4  → BUY   (confidence = 50 + score × 8, max 95%)
  score <= -4 → SELL  (confidence = 50 + |score| × 8, max 95%)
  otherwise   → HOLD  (confidence = 50 + |score| × 5, max 95%)
```

### Risk Assessment:
The engine also calculates risk based on **Bollinger Band width** (how volatile the stock is):
- Band width > 10% → **HIGH risk**
- Band width 5–10% → **MEDIUM risk**
- Band width < 5% → **LOW risk**

### If asked "Why not use ML for the decision?"

> "A rule-based system is **transparent and explainable**. The user can see exactly why the system recommended BUY — for example, 'RSI is 25 (oversold), MACD shows bullish crossover, price is above both SMAs.' With a black-box ML model, you'd just get 'BUY' with no explanation. For financial decisions, explainability is crucial."

---

## Feature 3: News Sentiment Analysis (FinBERT)

### What is it?
Fetches the latest news headlines for a stock and classifies each as **positive, negative, or neutral** using a finance-specific AI model.

### What is FinBERT?

- **BERT** = Bidirectional Encoder Representations from Transformers. It's a pre-trained language model by Google that understands English text deeply.
- **FinBERT** = BERT fine-tuned specifically on **financial text** (earnings reports, news, SEC filings). Made by ProsusAI.
- Why FinBERT over regular BERT? Because "Apple fell 5%" in general text sounds negative, but FinBERT understands it's about stock prices. Similarly, "Bull market continues" — FinBERT knows "bull" is positive in finance.

### How does it work?

```
Step 1: Fetch headlines from 3 sources (tiered fallback):
        Tier 1 → NewsAPI (fast, broad — needs API key)
        Tier 2 → Yahoo Finance RSS (free, no key needed)
        Tier 3 → Finnhub (fallback — only used if we have < 5 articles)

Step 2: Deduplicate headlines (remove exact duplicates)

Step 3: Run each headline through FinBERT:
        Input:  "TCS reports record quarterly profit"
        Output: { positive: 0.92, neutral: 0.06, negative: 0.02 }
        → Label = "positive", Confidence = 92%

Step 4: Aggregate results:
        - Count positive/neutral/negative percentages
        - Calculate overall weighted score (-1 to +1)
        - If score >= 0.15 → "positive"  (Bullish Sentiment)
        - If score <= -0.15 → "negative" (Bearish Sentiment)
        - Otherwise → "neutral"
```

### Key terms:

- **Transformer**: The architecture BERT is built on. Instead of reading text word-by-word (like RNNs), Transformers read all words at once and figure out which words are important to each other using "attention." This makes them much better at understanding context.
- **Fine-tuning**: Taking a pre-trained model (BERT, trained on billions of words) and training it further on a specific domain (financial text). Like a doctor who went to general medical school and then specialized in cardiology.
- **Confidence Score**: FinBERT outputs probabilities for all 3 classes. The highest one becomes the label, and its probability is the confidence.

---

## Feature 4: Technical Indicators

### What are they?
Mathematical calculations applied to stock price data to identify trends, momentum, and volatility. Traders use these to make decisions.

### The indicators in AlphaSignal:

| Indicator | What it measures | How it's calculated (simplified) | Signal |
|---|---|---|---|
| **RSI (14)** | Momentum — is the stock overbought or oversold? | Compares average gains vs. average losses over 14 days. Scale: 0–100. | > 70 = Overbought (SELL), < 30 = Oversold (BUY) |
| **MACD** | Trend momentum — is the trend accelerating or decelerating? | Difference between 12-day EMA and 26-day EMA. A 9-day EMA of MACD is the "signal line." | MACD crossing above signal = BUY |
| **Bollinger Bands** | Volatility — how much is the price fluctuating? | 20-day SMA ± 2× standard deviations. Creates an upper and lower "band." | Price near lower band = possible BUY |
| **SMA 20** | Short-term trend | Average of last 20 closing prices. | Price above SMA20 = short-term uptrend |
| **SMA 50** | Medium-term trend | Average of last 50 closing prices. | Price above SMA50 = medium-term uptrend |

### Key terms:

- **EMA (Exponential Moving Average)**: Like a regular average, but gives **more weight to recent days**. If a stock crashed yesterday, EMA reacts faster than SMA.
- **SMA (Simple Moving Average)**: Plain average of the last N days. All days count equally.
- **Standard Deviation**: Measures how spread out the data is. High std dev = prices are jumping around a lot (volatile).

---

## Feature 5: Backtesting

### What is it?
Tests how accurate the LSTM model **would have been** on the last 90 days of actual data. The model predicts each day's price, and we compare it to what actually happened.

### Metrics calculated:

| Metric | What it means | Simple analogy |
|---|---|---|
| **RMSE** (Root Mean Square Error) | Average error in price terms (e.g., ₹15.32) | "On average, the prediction was off by ₹15.32" |
| **MAE** (Mean Absolute Error) | Average absolute difference | Similar to RMSE but less punishing for big errors |
| **MAPE** (Mean Absolute % Error) | Average error as a percentage (e.g., 1.8%) | "The prediction was off by about 1.8% on average" |
| **Directional Accuracy** | How often the model correctly predicted whether price goes UP or DOWN | "It got the direction right 65% of the time" |
| **Within 2%** | What % of predictions were within 2% of the actual price | "72% of predictions were very close" |
| **Verdict** | good / moderate / poor | Based on directional accuracy ≥60% AND MAPE ≤2% |

### If asked "What is backtesting and why is it important?"

> "Backtesting is like a mock exam for the ML model. Instead of blindly trusting the model's future predictions, we first check how well it would have done on data it has already seen the answers to. If it got 65% of directions right and was within 2% of actual prices most of the time, we have more confidence in its future predictions."

---

## Feature 6: Authentication & Portfolio Tracker

### Auth (Supabase Auth):
- Users sign up with email + password
- Supabase handles password hashing (bcrypt), JWT tokens, and session management
- The frontend stores the session and attaches it to every database request

### Portfolio (Supabase PostgreSQL):
- Users can add holdings: ticker, quantity, buy price
- The app fetches live prices from yfinance and calculates P&L
- **Row Level Security (RLS)**: A database-level rule that says "each user can only read/write their own rows." Even if someone hacks the API, they can't see other users' data.

### What is Supabase?

> "Supabase is an open-source alternative to Firebase. It gives you a PostgreSQL database, authentication, and real-time APIs out of the box. I chose it because it provides RLS for security, handles auth so I don't have to build it from scratch, and has a generous free tier."

---

## Feature 7: Security & Production Hardening

Mention these if the interviewer asks about security or production-readiness:

| What we did | Why |
|---|---|
| **Rate Limiting** (slowapi, 20 req/min per endpoint) | Prevents abuse — stops someone from spamming the API |
| **CORS Restriction** (only localhost + alphasignal.vercel.app) | Prevents random websites from calling our API |
| **Input Validation** (ticker regex + period whitelist) | Prevents injection attacks and invalid queries |
| **API Keys in Headers** (not in URLs) | URLs get logged in server access logs; headers don't |
| **DEBUG=False in production** | Prevents Python tracebacks from being sent to users |
| **Thread-safe model caching** (per-ticker locks) | Prevents two simultaneous requests from corrupting the model file |
| **Supabase RLS** | Database-level security — users can only access their own data |

---

## Tech Stack Summary (Quick Reference)

| Layer | Technology | Why I chose it |
|---|---|---|
| **Frontend** | React + Vite + Tailwind CSS | React for component architecture, Vite for fast builds, Tailwind for rapid UI |
| **Charts** | Recharts | React-native charting library, easy to use with stock data |
| **Backend** | FastAPI (Python) | Fast async Python framework, auto-generates API docs, Python needed for ML |
| **ML — Prediction** | TensorFlow/Keras | Industry standard for deep learning, easy LSTM implementation |
| **ML — Sentiment** | HuggingFace Transformers + FinBERT | Pre-trained finance-specific NLP model, no need to train from scratch |
| **Stock Data** | yfinance | Free Yahoo Finance API wrapper, works for NSE + NYSE |
| **News** | NewsAPI + Yahoo RSS + Finnhub | Tiered approach for reliability — if one fails, the next kicks in |
| **Database** | Supabase (PostgreSQL) | Free, RLS security, built-in auth, real-time capabilities |
| **Frontend Deploy** | Vercel | Zero-config React deployment, free tier |
| **Backend Deploy** | Render | Free Python hosting, auto-deploys from GitHub |

---

## Potential Interview Questions & Answers

### Q: "Why did you choose LSTM over simpler models like Linear Regression?"
> "Stock prices are sequential — today's price depends on the pattern of the last few months. Linear regression assumes each data point is independent and can't capture these temporal patterns. LSTM has memory gates that specifically learn long-term dependencies in time-series data."

### Q: "Is your model actually good at predicting stock prices?"
> "No model can reliably predict stock prices — that would mean beating the market. My model captures short-term momentum patterns and is useful as one signal among many. The backtesting module shows you exactly how accurate it is (typically 55-65% directional accuracy), and I combine it with technical indicators and sentiment rather than relying on it alone."

### Q: "Why FinBERT and not regular sentiment analysis (like VADER)?"
> "VADER is a rule-based tool that counts positive/negative words. It would classify 'Apple fell 5%' incorrectly because 'apple' and 'fell' have generic sentiments. FinBERT is trained on financial text and understands domain-specific language like 'bullish,' 'earnings beat,' 'FDA approval' — things VADER would miss."

### Q: "How do you handle the cold start problem (first request takes long)?"
> "The first request for a ticker trains the LSTM from scratch, which takes 1-3 minutes. After that, I cache the model as a `.keras` file with a date stamp. Subsequent requests load from cache instantly. The model auto-retrains daily (new cache key per day), so predictions stay fresh."

### Q: "What happens if two users request the same uncached ticker at the same time?"
> "I implemented per-ticker threading locks. A dictionary maps each ticker to a Lock object. The first request acquires the lock and trains the model. The second request waits for the lock to be released, then finds the cached model and loads it instantly."

### Q: "How did you deploy this?"
> "The React frontend is deployed on Vercel (connected to GitHub, auto-deploys on push). The FastAPI backend is on Render (also auto-deploys from GitHub). Supabase handles the database and auth in the cloud. The ML models are trained on-demand on the server and cached locally."

### Q: "What were the main challenges you faced?"
> "Three main ones: (1) TensorFlow doesn't support Python 3.12+, so I had to manage Python versions carefully. (2) yfinance API calls sometimes hang indefinitely — I solved this with ThreadPoolExecutor and timeouts. (3) The FinBERT model is ~400MB and takes time to load — I used `@lru_cache` to load it once and keep it in memory."
