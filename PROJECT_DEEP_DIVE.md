# 🧠 AlphaSignal: The Deep Dive Technical Guide

This document is the **complete, in-depth technical wiki** for the AlphaSignal project. It goes beyond interview prep and explains exactly *how the code works under the hood*, the mathematics behind the features, and how the different services interact.

---

## 📂 1. Codebase Architecture & Structure

The project is split into a decoupled frontend (React) and backend (FastAPI).

### Backend (`/backend/app/`)
* **`main.py`**: The entry point. Initializes FastAPI, sets up CORS (Cross-Origin Resource Sharing) to only allow the frontend, and mounts the routers.
* **`routers/stock.py`**: The API endpoints (e.g., `/api/predict/{ticker}`). It handles input validation (making sure the ticker is valid) and coordinates the services.
* **`services/indicators.py`**: Uses the `pandas` library to calculate technical indicators on historical stock data.
* **`services/sentiment.py`**: Handles the tiered news fetching and runs the FinBERT NLP model.
* **`services/decision_engine.py`**: Contains the hard-coded mathematical rules that weigh the indicators and output BUY/SELL/HOLD.
* **`ml/train.py` & `ml/predict.py`**: The core Machine Learning pipeline. Handles downloading data, building the LSTM, training it, caching it to disk, and running inferences.

### Frontend (`/frontend/src/`)
* **`components/Dashboard.jsx`**: The orchestrator component. It manages the loading states and makes the Axios call to the backend, then passes the resulting JSON data down to child components.
* **`components/*Panel.jsx`**: Modular UI components (e.g., `IndicatorsPanel`, `SentimentPanel`) that take specific slices of the backend JSON and render them into cards and Recharts graphs.

---

## 🤖 2. Deep Dive: The Machine Learning Pipeline (LSTM)

Located in `backend/app/ml/train.py` and `predict.py`.

### A. Data Preparation
1. **Fetching:** We use `yfinance` to download 3 years of maximum daily data for a ticker.
2. **Feature Engineering:** The raw data only has Open, High, Low, Close, Volume. We calculate and append `RSI`, `MACD`, `MACD_Signal`, `BB_PCT` (Bollinger Band Percentage), `VOLATILITY`, and `VOL_RATIO`. This gives the model 8 distinct "features" to learn from rather than just price.
3. **MinMax Scaling:** Neural networks struggle with unscaled data (e.g., Volume = 10,000,000 vs. Price = 150). We use `sklearn.preprocessing.MinMaxScaler` to compress every column into a range between `0.0` and `1.0`.

### B. The 120-Day Windowing Concept
LSTMs require 3D input arrays: `(samples, time_steps, features)`.
We slice the 3 years of data into sliding windows of `120 days`. 
* **Input (X):** Day 1 to Day 120 (8 features per day).
* **Target (Y):** The Closing Price of Day 121.
This sliding window creates thousands of training samples from a single timeline.

### C. The Neural Network Architecture
The Keras model is constructed as follows:
* **LSTM Layer (128 units, return_sequences=True):** Extracts short-term temporal patterns.
* **BatchNormalization:** Normalizes the activations from the previous layer, preventing gradients from exploding and speeding up training.
* **Dropout (0.2):** Randomly zeroes out 20% of the neurons during each training step. This forces the network to not rely on any single neuron, preventing **overfitting** (memorizing the data).
* **LSTM Layer (64 units):** Condenses the sequential data into a final pattern vector.
* **Dense Layer (32 units, ReLU activation):** A standard fully-connected layer that interprets the LSTM output.
* **Dense Layer (1 unit, Linear activation):** The output layer that predicts the single scaled price value.

### D. Training & Thread-Safe Caching
* **Loss Function:** We use `Huber` loss instead of Mean Squared Error (MSE). Huber loss is robust against outliers (like sudden stock market crashes), preventing massive gradients from breaking the model.
* **Early Stopping:** Monitors the `val_loss`. If the model doesn't improve for 8 consecutive epochs, training halts.
* **Threading Locks:** In `predict.py`, we use Python's `threading.Lock()`. If two users request "AAPL" at the exact same time, User 1 acquires the lock and trains the model. User 2 waits until User 1 finishes, then instantly loads the cached `.keras` model from disk.

---

## 📰 3. Deep Dive: NLP Sentiment Engine

Located in `backend/app/services/sentiment.py`.

### A. The Tiered News Fetcher
News APIs are notoriously unreliable or strictly rate-limited on free tiers. We built a robust waterfall fallback:
1. **NewsAPI:** High quality, but requires an API key and has strict limits.
2. **Yahoo Finance RSS (`xml.etree.ElementTree`):** If NewsAPI fails, we parse the raw XML RSS feed from Yahoo. It's free and requires no key, but has fewer articles.
3. **Finnhub:** A final fallback API.
We gather headlines, strip out duplicates using a `set()`, and pass them to the model.

### B. FinBERT Execution
* We use the `transformers` library by HuggingFace.
* The model `ProsusAI/finbert` is loaded into a pipeline. Because this model is ~400MB and takes 3-5 seconds to load into RAM, we use Python's `@lru_cache(maxsize=1)`. This forces the server to load the model exactly once and keep it in memory for all future requests.
* **Inference:** Each headline is passed to FinBERT, which returns probabilities: `{"positive": 0.8, "negative": 0.1, "neutral": 0.1}`.

### C. Score Aggregation
We calculate a total compound score:
1. Map `positive` -> `+1`, `negative` -> `-1`, `neutral` -> `0`.
2. Multiply by the model's confidence for that headline.
3. Average the scores across all articles.
4. If the final average is `> 0.15`, the overall sentiment is BULLISH. If `< -0.15`, it is BEARISH.

---

## 📊 4. Deep Dive: Technical Indicators Math

Located in `backend/app/services/indicators.py`. We use `pandas` vectorization to calculate these instantly.

* **SMA (Simple Moving Average):** `df['Close'].rolling(window=20).mean()`. Simply the average of the last 20 days.
* **EMA (Exponential Moving Average):** `df['Close'].ewm(span=12, adjust=False).mean()`. This applies a weighting multiplier so that recent days matter more than older days.
* **MACD (Moving Average Convergence Divergence):** `EMA(12) - EMA(26)`. When the short-term 12-day EMA crosses above the long-term 26-day EMA, momentum is shifting upwards (Bullish).
* **Bollinger Bands:** 
  1. Calculate the 20-day SMA.
  2. Calculate the 20-day Standard Deviation (`std()`).
  3. Upper Band = `SMA + (2 * std)`. Lower Band = `SMA - (2 * std)`.
  4. **Band Width:** `(Upper - Lower) / SMA`. If this is high (>10%), the stock is highly volatile and risky.

---

## ⚖️ 5. Deep Dive: The Decision Engine

Located in `backend/app/services/decision_engine.py`. 

This service takes the output of the indicators and applies deterministic mathematical rules to generate the final BUY/SELL/HOLD signal. 

**The Algorithm:**
1. Initialize `score = 0`.
2. **RSI Check:** If RSI < 30 (Oversold), `score += 2`. If RSI > 70 (Overbought), `score -= 2`.
3. **MACD Check:** If MACD > MACD_Signal (Bullish), `score += 2`. If MACD < MACD_Signal (Bearish), `score -= 2`.
4. **Trend Check:** If Current Price is > SMA 20 AND > SMA 50, `score += 2`. (Strong uptrend).
5. **Bollinger Check:** If Price < Lower Band (bottomed out), `score += 1`.

**Confidence Calculation:**
* We calculate the confidence percentage mathematically based on the score's strength.
* If `score >= 4` (BUY): `confidence = min(95, 50 + (score * 8))`
* If `score <= -4` (SELL): `confidence = min(95, 50 + (abs(score) * 8))`
* Else (HOLD): `confidence = min(95, 50 + (abs(score) * 5))`

---

## 🔒 6. Security and Database (Supabase)

* **Supabase** is a cloud provider wrapping a raw PostgreSQL database with PostgREST APIs.
* **Authentication:** We use `supabase-js` in the frontend. When a user logs in, Supabase issues a JWT (JSON Web Token).
* **Row Level Security (RLS):** This is a critical PostgreSQL feature. We write SQL policies that dictate: `(auth.uid() = user_id)`. 
  * This means that even if a hacker bypasses the frontend and queries the Supabase API directly for "all portfolios", the database engine itself will intercept the query, check the JWT, and *only* return rows where the `user_id` matches the token. It is mathematically impossible to read another user's data.

---

## 🏁 Summary of the "Magic"
AlphaSignal isn't just a wrapper around an API. It is a complete pipeline that:
1. Ingests raw financial data.
2. Engineers complex technical features.
3. Feeds them into a custom-trained LSTM neural network.
4. Supplements the AI with rule-based deterministic logic (Decision Engine) for explainability.
5. Supplements the math with real-world context via NLP (FinBERT).
6. Wraps it all in a highly concurrent, thread-safe FastAPI backend and a responsive React frontend.
