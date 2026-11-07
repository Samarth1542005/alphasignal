# AlphaSignal — Project Reverse Engineering and Interview Guide

This guide explains the implementation that is in the repository, why its main design choices make sense for a project of this size, what alternatives exist, and what limitations an interviewer may probe. It is written from the code, not from aspirational feature descriptions. Treat the implementation notes here as authoritative if they differ from the README or setup guide.

## Contents

1. [Project summary and honest scope](#1-project-summary-and-honest-scope)
2. [Architecture and request lifecycle](#2-architecture-and-request-lifecycle)
3. [Stock data access and resilience](#3-stock-data-access-and-resilience)
4. [Technical indicators](#4-technical-indicators)
5. [BUY/SELL/HOLD decision engine](#5-buysellhold-decision-engine)
6. [LSTM training and price forecast](#6-lstm-training-and-price-forecast)
7. [Backtesting and evaluation](#7-backtesting-and-evaluation)
8. [News sentiment analysis](#8-news-sentiment-analysis)
9. [Frontend state and presentation](#9-frontend-state-and-presentation)
10. [Authentication, data storage, and security](#10-authentication-data-storage-and-security)
11. [API reference](#11-api-reference)
12. [Deployment and configuration](#12-deployment-and-configuration)
13. [Limitations and next engineering steps](#13-limitations-and-next-engineering-steps)
14. [Interview preparation](#14-interview-preparation)

---

## 1. Project summary and honest scope

AlphaSignal is a stock-research dashboard. A user selects a ticker and sees company information, historical prices, technical indicators, a deterministic BUY/SELL/HOLD score, an experimental seven-business-day LSTM forecast, headline sentiment, and a backtest panel.

The system is split into a React/Vite browser client and a Python/FastAPI backend. The backend retrieves market data through `yfinance`; pandas and NumPy calculate indicators and metrics; TensorFlow/Keras trains and serves the LSTM; Hugging Face Transformers loads ProsusAI FinBERT for financial-text sentiment. The frontend uses Axios for HTTP and Recharts for charts. Supabase is used by the frontend for authentication.

### Implemented versus described

The README describes a portfolio tracker backed by a Supabase holdings table. The current frontend contains login/signup and a Supabase client, but repository code does not contain holdings CRUD, portfolio P&L, or a portfolio page. The README and SETUP guide include a suggested SQL schema; that schema alone does not make the feature implemented. In an interview, describe authentication as implemented and portfolio tracking as planned/documented unless you have a separate implementation to demonstrate.

The product presents forecasts and recommendations, but the code does not demonstrate that either is profitable or calibrated. The decision confidence is a heuristic derived from the score. LSTM output is an experimental point forecast. Neither should be described as investment advice or a proven trading strategy.

### One-line project pitch

> “I built a full-stack stock-research dashboard that brings market data, transparent technical rules, an experimental time-series forecast, and finance-specific headline sentiment into one interface.”

---

## 2. Architecture and request lifecycle

```text
Browser
  React App / Dashboard / panels
        │ Axios, JSON over HTTP
        ▼
  FastAPI application
    ├── routers: validate requests and shape responses
    ├── services: market data, indicators, sentiment, decisions
    └── ml: model training, inference, backtesting
        │
        ├── yfinance / Yahoo Finance market data
        ├── NewsAPI, Yahoo Finance RSS, Finnhub headlines
        └── local model cache + Hugging Face FinBERT weights

  Supabase Auth ◄──── browser-side auth/session management
```

### Backend layers

* `backend/app/main.py` constructs the FastAPI app, configures CORS and rate-limit error handling, and registers the routers.
* `backend/app/routers/` owns HTTP paths, status codes, parameter constraints, and API-level error conversion.
* `backend/app/services/` contains data fetching, feature calculation, sentiment aggregation, and decision logic.
* `backend/app/ml/` contains the LSTM training/cache pipeline, forecast generation, and backtest calculations.
* `backend/app/services/yf_client.py` is the shared wrapper around `yfinance`, with process-local caching, retries, and timeout handling.

This separation means the HTTP layer does not need to implement RSI or model training itself. A route can call a service and translate a missing result or an exception into an HTTP response. A larger system might split these modules into independently deployed services, but that would add operational cost and network boundaries that are not necessary at this project’s scale.

### Main dashboard request flow

1. `App.jsx` handles the landing/auth/app view and stores the chosen ticker in React state.
2. `SearchBar.jsx` calls its parent callback with the selected ticker.
3. `Dashboard.jsx` calls `getStockSummary(ticker)` in an effect. It shows a loading message, clears prior state, handles errors, then renders company information, the decision, the chart, and indicators.
4. `GET /api/stock/{ticker}/summary` in `routers/stock.py` calls the decision service (which calls the indicator service), fetches company info, and combines the pieces into one response.
5. Prediction, sentiment, and backtest panels each make their own endpoint request and manage their own loading/error/result state.

The summary endpoint reduces the number of top-level requests needed for the primary dashboard data. More advanced options include a frontend query/cache library (TanStack Query, SWR), a backend-for-frontend aggregation layer, or a single endpoint that also waits for predictions/sentiment. Those approaches improve caching or reduce round trips, but waiting for model training and third-party news calls before rendering core prices could make the initial screen feel slower. The current design keeps slower panels independent.

### Why React + FastAPI

React’s component model maps naturally to independent dashboard panels. Vite provides a lightweight development/build workflow. FastAPI is a convenient Python HTTP framework because the ML/data ecosystem is already Python-based, request parameters can be typed, and OpenAPI documentation is generated automatically. A Node backend would make frontend language sharing possible but would require calling Python for the ML functionality or moving those libraries elsewhere.

---

## 3. Stock data access and resilience

### Data path

`services/data_fetcher.py` converts yfinance data into response-ready records. `services/yf_client.py` centralizes the external calls:

* Company `info` and `fast_info` results are cached for 30 minutes.
* Historical prices are cached for five minutes, keyed by ticker, period, and interval.
* Calls are retried up to four times for timeout and rate-limit-like failures. Retry delays grow exponentially and add random jitter.
* Company information and history functions return an empty/failure result instead of surfacing every provider exception directly to the UI.

The short history cache reduces repeated requests for chart/indicator data. The longer info cache fits company metadata, which changes less often. A process-local in-memory cache is simple and fast; Redis or a persistent cache would be preferable when several workers must share cached values or survive process restarts.

### Interval choice and response shaping

`get_stock_history` chooses a finer interval for short chart periods: `1d` uses five-minute data, `5d` and `1mo` use hourly data, and longer periods use daily data. It resets the dataframe index, normalizes the date/datetime column, removes timezone information for display, rounds values, and returns OHLCV records.

`get_stock_info` prefers yfinance `fast_info` for price, currency, market cap, and 52-week range, with values from `info` as a fallback. This accommodates yfinance versions with different property names and reduces dependence on one response shape.

### Resilience tradeoffs and current risks

The adapter makes the rest of the app simpler and shields users from many transient errors. It is not a complete reliability layer:

* The cache exists only within one process and is lost at restart.
* No stale-while-revalidate behavior is present; after TTL expiry a request must fetch again.
* The retry classifier only retries recognized rate-limit messages and timeouts. Other exceptions fail fast.
* `_with_timeout` uses a `ThreadPoolExecutor` context manager. Python waits for worker shutdown on context exit, so a timed-out underlying call may continue to hold the request open. A timeout around `Future.result()` does not necessarily make the overall operation a hard timeout in this implementation.
* Yahoo Finance/yfinance is an unofficial upstream dependency and can change behavior or throttle clients.

Alternatives include a market-data vendor with a documented SLA, a shared Redis cache, background refresh jobs, circuit breakers, and provider failover. Each adds cost or infrastructure, so the current wrapper is a reasonable lightweight starting point but not an SLA-grade ingestion system.

---

## 4. Technical indicators

`services/indicators.py` fetches history and calculates RSI, MACD, Bollinger Bands, SMA-20, and SMA-50 using pandas vector operations. It returns complete chart series plus a `latest` object used by the decision engine.

### RSI (Relative Strength Index)

The implementation computes close-to-close changes, separates positive gains and losses, applies an exponentially weighted average with a 14-period setting, and maps the relative strength to a 0–100 scale:

```text
RS = average_gain / average_loss
RSI = 100 - 100 / (1 + RS)
```

Conventionally, RSI below 30 is called oversold and above 70 overbought. These are heuristics, not guarantees that a reversal will follow. In strong trends, an asset can remain in an “overbought” or “oversold” region for a while.

### MACD

The code uses 12-day and 26-day exponential moving averages:

```text
MACD line   = EMA(12) - EMA(26)
Signal line = EMA(9) of MACD line
Histogram   = MACD line - Signal line
```

The decision logic checks both the histogram and whether the MACD line is above/below its signal line. The histogram is mathematically their difference, so these checks are related rather than independent evidence.

### Bollinger Bands

For a 20-period rolling mean and standard deviation:

```text
Middle = SMA(20)
Upper  = Middle + 2 × standard_deviation
Lower  = Middle - 2 × standard_deviation
```

The implementation returns the three price series. The decision engine computes normalized price position between the bands and uses band width relative to the middle band as a rough volatility/risk proxy.

### Simple moving averages

SMA-20 and SMA-50 are rolling means of closing prices. They are used as short/medium trend context. They are lagging indicators because they summarize past prices; they do not predict a turn by themselves.

### Data cleanup

Rolling calculations produce missing values at the beginning of a series. The indicator API keeps these as `None` in JSON-friendly arrays and safely extracts the latest available values. The cleanup helper handles Python floats that are NaN or infinite; pandas/numpy scalar corner cases should be checked if serialization errors appear.

### Why pandas calculations

Pandas provides concise, vectorized operations on time-indexed data and makes rolling windows and exponential averages easy to inspect. Handwritten loops would add code and usually be slower. A technical-analysis library could reduce implementation effort, but it would introduce a dependency and make the exact definitions less visible. Here, defining the formulas directly makes the feature behavior easier to explain and customize.

---

## 5. BUY/SELL/HOLD decision engine

`services/decision_engine.py` applies a deterministic weighted score to the latest technical indicators. It does not use a trained classifier.

### Scoring rules in the code

| Evidence | Condition | Score change |
|---|---|---:|
| RSI | Below 30 | +2 |
| RSI | Above 70 | -2 |
| MACD | Histogram positive and MACD line above signal | +2 |
| MACD | Histogram negative and MACD line below signal | -2 |
| Trend | Close above both SMA-20 and SMA-50 | +2 |
| Trend | Close below both SMA-20 and SMA-50 | -2 |
| Bollinger position | Price in bottom 20% of band range | +1 |
| Bollinger position | Price in top 20% of band range | -1 |

Neutral/mixed conditions add zero. The resulting score is converted to a label:

```text
score >= 4  → BUY
score <= -4 → SELL
otherwise   → HOLD
```

The response includes the ticker, label, score, confidence, risk level, explanatory reason strings, and the latest indicator values. The reason strings are assembled at the same time as each rule, so the UI can show why individual rules contributed or did not contribute.

### Confidence is a score mapping, not probability

For BUY/SELL the code uses `min(50 + 8 × abs(score), 95)`; for HOLD it uses `min(50 + 5 × abs(score), 95)`. This is a presentation heuristic. It is not calibrated against historical outcomes and should not be called “78% probability of profit.” If asked, say it represents the strength of this hand-built score under its rules, not statistical certainty.

### Risk heuristic

Risk is derived from Bollinger band width:

```text
width % = (upper - lower) / middle × 100
> 10%   → HIGH
> 5%    → MEDIUM
else    → LOW
```

If band data is unavailable, risk defaults to MEDIUM. This only approximates recent price variability. It does not account for liquidity, gaps, portfolio concentration, leverage, or an investor’s time horizon.

### Why rule-based rather than ML classification

The rules are deterministic, fast, easy to unit-test, and explainable to a user. For a decision-support dashboard, traceable contributions can be more valuable than an opaque label. A supervised classifier would require a precise target (for example, return over the next five trading days exceeds transaction costs), a careful time-based validation scheme, and monitoring for market-regime drift. It could also create false confidence if trained on noisy labels.

### Limits and possible improvements

Indicator signals are correlated: MACD, moving averages, and RSI all derive from price history. Adding their scores as if they were independent evidence can overstate conviction. Thresholds and weights are hand-selected rather than empirically calibrated. Repeated threshold tuning against the same history risks overfitting. Improvements could include walk-forward validation, baselines, transaction-cost-aware labels, calibration, and user-visible language that calls the output a “technical score” rather than a probability.

---

## 6. LSTM training and price forecast

The model pipeline is in `backend/app/ml/train.py`; rolling inference is in `backend/app/ml/predict.py`.

### Training data and feature engineering

The model downloads three years of daily auto-adjusted data from yfinance. It uses eight columns:

1. `Close`
2. `Volume`
3. `RSI`
4. `MACD`
5. `MACD_Signal`
6. `BB_PCT` — close position within the Bollinger range, clipped to [0, 1]
7. `VOLATILITY` — rolling standard deviation of daily percentage returns over 14 days
8. `VOL_RATIO` — current volume divided by its 20-day rolling mean, clipped to [0, 5]

Feature rows with missing values are dropped after rolling features are created. The code refuses to train if fewer than `SEQ_LEN + 50` rows remain.

### Supervised sequence construction

With `SEQ_LEN = 120`, each sample is 120 days of eight features, and the target is the next day’s closing price. If there are `N` engineered rows, the approximate number of samples is `N - 120`.

```text
X[i] = feature rows i-120 through i-1
y[i] = scaled close at row i
```

The shape of `X` is `(samples, 120, 8)` and `y` has one target per sample. The sequence order is preserved when splitting: the first 80% is training data and the last 20% is supplied as validation data. This is better than randomly shuffling time-series windows because randomization can put later dates into training before earlier dates are evaluated.

### Scaling

Separate MinMaxScalers are fitted for the eight input features and the close target. Keeping a target scaler separate makes inverse-transforming predicted closes straightforward.

There is a validation leakage issue: both scalers are fitted on all engineered rows before the temporal sequence split. The minimum and maximum of later-period data therefore influence the training transformation. A stricter procedure would split raw chronology first, fit scalers only on the training dates, transform training and validation with those scalers, then create sequences with careful boundary handling.

### Model architecture

```text
Input: (120 days, 8 features)
  → LSTM(128, return_sequences=True)
  → BatchNormalization
  → Dropout(0.2)
  → LSTM(64)
  → BatchNormalization
  → Dropout(0.2)
  → Dense(32, ReLU)
  → Dense(1, linear scaled-close output)
```

The first LSTM emits a representation for each timestep so the next recurrent layer can process the sequence. The second condenses it to a vector. Batch normalization and dropout are regularization/stability choices; dropout is active during training, not ordinary inference. A dense layer maps learned temporal features to one scalar.

The model uses Adam at a 0.001 learning rate and Huber loss. Training allows up to 50 epochs with batch size 64. Early stopping monitors validation loss with patience 8 and restores the best weights. ReduceLROnPlateau halves the learning rate after four stalled epochs, down to 0.00001.

### Why LSTM, and alternatives

LSTM is a familiar recurrent architecture for ordered sequences and can model temporal context. It is a reasonable educational choice where Keras makes the implementation accessible. It is not inherently superior for financial forecasting.

* **Naive persistence baseline:** predict the next close as the latest close. Extremely cheap and often competitive; should be included before claiming model value.
* **Moving average/exponential smoothing:** interpretable and lightweight; useful for smooth trends, less flexible with multiple features.
* **ARIMA/SARIMA:** classical time-series tools with explicit assumptions; often more interpretable, but require stationarity/parameter work.
* **Gradient boosting (LightGBM/XGBoost):** strong tabular baselines on lag and indicator features; easier/faster than recurrent neural nets, but temporal structure must be engineered.
* **Temporal CNN/Transformer:** can model sequences in parallel or at longer context, but add complexity and usually need more data/tuning.
* **Direct multi-horizon model:** emit seven future closes from one input window. Avoids feeding predictions recursively, but changes target design and loss.

Best interview justification: the architecture was selected as a practical time-series experiment, while acknowledging that it must be measured against simpler baselines using time-aware validation.

### Model cache and concurrency

Cache filenames encode the ticker (dots become underscores), current date, and feature-count version. The disk cache stores the `.keras` model, close scaler, and feature scaler. Each ticker has a threading lock protected by a global lock, preventing two threads in one process from simultaneously training/caching the same ticker. If artifacts exist, they are loaded and fresh history/features are downloaded for inference.

This avoids repeat training on the same ticker during that day. Tradeoffs:

* Model artifacts are process-local filesystem state. Ephemeral deployments can lose them after restart; multiple workers may each train their own model.
* A daily key refreshes models once per date, but does not encode the data version, library version, feature formula version (only the feature count), or training parameters beyond `v8`.
* Cache lookup happens under the ticker lock, but lock entries are never removed. This is usually acceptable for a finite ticker set, but can grow over a long-lived process exposed to arbitrary symbols.
* When a new model is trained, older same-ticker artifacts are deleted first. A failed training run can therefore remove a prior usable cache.

Alternatives include an external artifact store, a model registry, background scheduled training, a job queue for expensive first requests, and versioned metadata manifests. Those are appropriate as traffic and reliability requirements grow.

### Inference and seven-day recursion

Inference transforms the newest feature rows with the saved scaler and takes the latest 120-day window. It predicts one scaled close, appends that prediction as the next close, then predicts again until it has seven values. Close predictions are inverse-scaled, assigned seven business-day dates, rounded, and returned to the frontend.

There is a significant approximation: after each step, the code appends the same last observed values for the seven non-close features (volume, RSI, MACD, MACD signal, Bollinger position, volatility, and volume ratio). Those features are not recomputed from the predicted path. The later forecasts therefore condition on stale indicators and volumes. Recursive forecasting can also compound errors because each predicted value becomes input to the next step.

The prediction function accepts an optional `sentiment_score` and can apply a small decaying adjustment. The current prediction route calls `get_predictions(ticker)` with no sentiment argument, so the endpoint currently uses the default zero and the sentiment adjustment is inactive.

The output is point-valued; there is no prediction interval or uncertainty estimate. It predicts a close level, not a return distribution or a buy/sell probability.

---

## 7. Backtesting and evaluation

`backend/app/ml/backtest.py` loads or trains the same cached model, downloads engineered history, and makes one-step predictions for up to the last 90 available rows. For each evaluation date it feeds the preceding 120 actual feature rows into the model, inverse-scales one predicted close, and compares it with that date’s actual close.

### Reported metrics

* **RMSE:** square root of mean squared price error; in the ticker’s currency, penalizes larger errors more heavily.
* **MAE:** mean absolute price error; same unit, less sensitive than RMSE to large misses.
* **MAPE:** mean absolute percentage error relative to actual close.
* **Directional accuracy:** compares the sign of consecutive actual price changes with the sign of consecutive predicted-price changes.
* **Within 2%:** share of evaluated points whose absolute percentage error is below 2%.
* **Verdict:** hard-coded thresholds map these metrics to “good,” “moderate,” or “poor.”

The frontend plots actual and predicted values and displays RMSE, MAPE, within-2%, and directional accuracy. Although MAE is returned by the API, it is not one of the shown tiles.

### What this backtest does and does not show

This is a rolling one-day-ahead evaluation where each prediction window contains actual historical features. It is not a simulation of holding the model’s recursively generated seven-day path for 90 days. It does not simulate trades, transaction costs, slippage, position sizing, dividends, or a benchmark strategy.

The last 90 targets are generally later than the 80% training portion, but the scaler was fitted on the full history, which leaks future distribution bounds into preprocessing. The model is also trained once and evaluated over a single recent period, which is not enough to establish robust out-of-sample performance. The “good/moderate/poor” thresholds are product labels, not statistically justified significance tests.

### Stronger evaluation design

1. Establish naive and market benchmarks (persistence, buy-and-hold, moving average).
2. Split chronology before fitting preprocessing; fit scalers only on each training fold.
3. Use walk-forward/rolling-origin validation across multiple periods and tickers.
4. Evaluate returns and direction in addition to price-level errors.
5. Include transaction costs and risk-adjusted portfolio metrics for strategy claims.
6. Report uncertainty and sample size; avoid a single “accuracy” claim that hides market regime and ticker dependence.

If asked whether the model is good, the honest answer is that the backtest is a useful prototype feature, but the current methodology and displayed verdict do not prove tradable edge.

---

## 8. News sentiment analysis

`services/sentiment.py` first gathers news articles, scores headlines, aggregates the scores, and returns a structure consumed by `SentimentPanel.jsx`.

### News source waterfall

The service attempts NewsAPI when `NEWS_API_KEY` exists and always tries Yahoo Finance RSS. If the combined result has fewer than five articles, it tries Finnhub when `FINNHUB_KEY` exists. It then deduplicates articles by lowercased, trimmed title. The service requires at least three unique articles; otherwise it returns a neutral response with a “no relevant news” message.

The fallback sources reduce dependence on a single news provider. They do not guarantee equivalent coverage or relevance. The Yahoo RSS URL is ticker-based, and the NewsAPI query uses ticker/company name when available. The current sentiment endpoint calls the service with only the ticker, so company-name disambiguation is not supplied by the router.

### FinBERT scoring

The transformer pipeline is loaded lazily with `@lru_cache(maxsize=1)`, so model initialization happens only when needed and is reused within the process. It loads `ProsusAI/finbert` for text classification on CPU, with truncation at 512 tokens. FinBERT is domain-fine-tuned for financial text, which can handle finance-specific tone better than generic sentiment lexicons.

For each headline, the service receives positive/negative/neutral probabilities. It computes a signed weighted score (`positive probability - negative probability`, with neutral contributing zero), and records the highest-probability class and that class’s score. If FinBERT errors, a small positive/negative keyword lexicon is used as a fallback. That fallback is not equivalent to FinBERT and should be treated as lower-quality sentiment.

### Aggregate score

The endpoint reports counts as positive/neutral/negative percentages. Its compound score is the mean of each headline’s signed label times the stored top-class confidence. Overall label thresholds are:

```text
score >=  0.15 → positive
score <= -0.15 → negative
otherwise      → neutral
```

The API also returns article source, link, published time, individual sentiment label, and confidence-like score. The UI labels the latter as “Conf.”

### Design choices and alternatives

FinBERT avoids training a large language model from scratch and has financial-domain training. VADER or a keyword lexicon would be much lighter/faster but less context-aware. A general-purpose LLM could provide richer explanations but increases cost, latency, operational dependency, and output variability. A fine-tuned in-house classifier gives more control but needs labeled financial headlines and ongoing evaluation.

The current arithmetic average gives each headline equal weight regardless of recency, source quality, company relevance, or duplicated syndication beyond exact-title dedupe. A next version could weight by recency/source, cluster near-duplicate stories, and measure sentiment accuracy on a manually labeled set. Sentiment is contextual information, not a direct forecast of price.

---

## 9. Frontend state and presentation

### App-level flow

`App.jsx` uses a small `view` state (`landing`, `auth`, or app), a `user`, and a selected `ticker`. On mount it asks Supabase for the existing session and subscribes to auth-state changes. A session selects the app view; signing out clears the selected ticker and returns to the landing page. The subscription is cleaned up when the component unmounts.

This is a lightweight single-page flow. React Router is installed but the shown app does not use route-based navigation. A router would be useful if deep links, browser back/forward behavior, or per-page URLs were required.

### Dashboard and panels

`Dashboard.jsx` loads the summary when the ticker changes. It deliberately clears old summary data while loading so the user does not mistake stale data for the new symbol’s result. It maps timeouts, 404s, incomplete responses, and generic failures into user-facing messages. The price chart and slower prediction, sentiment, and backtest panels fetch their data independently.

Components such as `PriceChart`, `PredictionPanel`, `SentimentPanel`, and `BacktestPanel` use local state for data/loading/error and Recharts for display. This keeps feature UI modular and allows one panel to fail without necessarily preventing the main summary from rendering.

An alternative is shared query state with caching, request deduplication, retries, and background refresh. That would prevent different components or repeated ticker searches from refetching the same data. The current local `useEffect` pattern is smaller and easy to understand, but more manual and may duplicate requests.

### API client

`api/stockApi.js` creates one Axios instance with a base URL from `VITE_API_URL` or a hard-coded hosted API fallback and a 90-second request timeout. The longer timeout reflects backend cold starts and slow first-time model training. A future design could distinguish normal data calls from model-job calls, return job IDs for long training jobs, and poll job status rather than holding an HTTP request open.

---

## 10. Authentication, data storage, and security

### Authentication actually implemented

`AuthPage.jsx` calls Supabase Auth for email/password signup and login. `App.jsx` restores the session on page load, subscribes to auth changes, and calls sign-out. The Supabase project URL and anon key are read from Vite environment variables in `lib/supabase.js`.

The frontend login flow gates access to the dashboard UI, but the FastAPI routes do not validate Supabase JWTs. Therefore this is not backend authorization: someone who knows the API URL can call public stock-data endpoints directly. Since the app has no implemented holdings data path, there is no portfolio database authorization flow to explain from current code. If protected user-specific backend data is added, the backend must verify JWTs and enforce authorization itself.

The Supabase anon/public key is designed for client use; it is not a secret equivalent to a service-role key. Do not expose a service-role key in Vite/browser code.

### CORS and validation

`main.py` allows browser requests from `http://localhost:5173` and `https://alphasignal.vercel.app`, with credentials disabled. CORS limits which browser origins can read cross-origin responses; it does not authenticate callers and does not stop direct scripts/curl requests.

The stock router validates ticker format against uppercase letters, digits, dot, and hyphen with a maximum length of 20. It restricts history/indicator/summary periods to a `Literal` allowlist. These checks reject malformed requests before querying the provider. Prediction, sentiment, and backtest routers uppercase the ticker but do not reuse the ticker regex validator, so validation is inconsistent across route groups.

`slowapi` rate limits are attached to endpoints: stock routes use 20 requests per minute; prediction, sentiment, and backtest use 5 per minute. The limiter keys by remote address. This is a basic abuse guard, not per-user quotas or a distributed rate limit; multiple backend instances may not share counters.

### Operational/security caveats

* No API authentication, authorization, or per-user quota middleware is present in FastAPI.
* CORS is not an access-control substitute.
* Error handlers for prediction/sentiment/backtest include exception text in the response. Detailed provider errors may reveal implementation information; production responses should return a generic message and log details server-side.
* Some services use `print` rather than structured logging.
* The backend has `/health`, but a health response only says the app process responds; it does not prove Yahoo, FinBERT, or model cache operations are healthy.

---

## 11. API reference

All endpoints are GET routes. Interactive OpenAPI docs are available at `/docs` when the backend is running.

| Endpoint | Purpose | Main response |
|---|---|---|
| `GET /` | Basic app metadata/status | app, status, version |
| `GET /health` | Process health probe | status |
| `GET /api/stock/{ticker}/info` | Company metadata and current price | name, sector, price, currency, market cap, P/E, 52-week range |
| `GET /api/stock/{ticker}/history?period=1y` | OHLCV history | ticker, period, count, records |
| `GET /api/stock/{ticker}/indicators?period=1y` | Full indicator series and latest values | dates, closes, RSI, MACD, bands, SMA, latest |
| `GET /api/stock/{ticker}/decision` | Technical score | decision, confidence heuristic, risk, reasons, latest |
| `GET /api/stock/{ticker}/summary?period=1y` | Main dashboard aggregation | info, decision, score, risk, reasons, latest indicators |
| `GET /api/stock/{ticker}/predict` | Seven-business-day LSTM forecast | dates and predicted prices |
| `GET /api/stock/{ticker}/sentiment` | Headline sentiment | aggregate label/score/percentages and headlines |
| `GET /api/stock/{ticker}/backtest` | Recent one-step model evaluation | error metrics, verdict, data points |

The allowed history periods are `1d`, `5d`, `1mo`, `3mo`, `6mo`, `1y`, `2y`, and `5y`. The prediction model independently uses three years of data. The root README’s API table omits the backtest endpoint even though it exists in code.

---

## 12. Deployment and configuration

### Configuration

Backend `config.py` reads `APP_NAME` and `DEBUG` from environment after loading dotenv. Sentiment optionally reads `NEWS_API_KEY` and `FINNHUB_KEY`. The frontend reads `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.

Frontend Vite variables are public in the browser bundle. Only public client values belong there. Backend-only provider secrets must remain server-side.

### Deployment shape

The docs describe a Vercel frontend and hosted FastAPI backend, with Supabase Auth. The frontend also has a hard-coded fallback API URL pointing to a Hugging Face Space host; README references Render elsewhere. Confirm the currently active production URL before making a deployment claim. Model weights can be downloaded from Hugging Face when FinBERT first loads; locally trained LSTM artifacts are written to backend disk. If hosting uses ephemeral filesystem or multiple instances, cache persistence and consistency are not guaranteed.

### Local development

The repository setup guide recommends Python 3.11, a backend virtual environment, installing `backend/requirements.txt`, and running Uvicorn from the backend directory. The frontend is a Vite project under `frontend/` and runs with `npm install` then `npm run dev`. Local auth requires Supabase credentials; news providers are optional, with RSS available as one source. The README/setup should be reconciled with actual hosted endpoints and implemented features before presenting them as current behavior.

---

## 13. Limitations and next engineering steps

### Highest-impact technical improvements

1. **Make evaluation rigorous:** fit scalers within each temporal training fold and run walk-forward backtests across tickers/periods. Compare against naive baselines.
2. **Improve the forecast formulation:** recalculate/reconstruct future auxiliary features or predict multiple horizons directly; report uncertainty; avoid implying that seven recursive point predictions are reliable.
3. **Calibrate the decision output:** treat the current output as a score; validate weights and thresholds against explicit targets and transaction costs before assigning a probability-like confidence.
4. **Unify validation and error handling:** share ticker validation across every route; return stable error schemas; log detailed errors without exposing them to clients.
5. **Move long-running training off the request path:** background job/queue and status endpoint, with durable versioned artifacts.
6. **Use shared caching where needed:** Redis or object storage if multiple workers/instances are expected; include data/model/feature versions in artifact metadata.
7. **Verify the timeout implementation:** use a truly cancellable provider timeout or a client with built-in timeouts; thread timeouts do not necessarily stop blocking work.
8. **Update product docs:** clarify that the portfolio tracker is not in the current code, correct architecture/deployment references, and add the backtest route.

### Product and reliability questions worth preparing for

* What happens if Yahoo returns an empty dataframe or changes its schema?
* Does the ticker exist on the exchange, or did the provider simply fail?
* How does the UI distinguish no news from a failed news provider?
* Can an inference request wait longer than the frontend’s timeout?
* What happens when two app workers miss the model cache simultaneously?
* How are model versions, training data ranges, and results compared over time?
* What is the baseline model and what evidence shows the LSTM adds value?

---

## 14. Interview preparation

### 60-second overview

> “AlphaSignal is a full-stack stock-research dashboard. The React frontend lets users search tickers and renders price history, indicators, a technical scoring decision, an experimental LSTM forecast, news sentiment, and a backtest. The FastAPI backend separates HTTP routing from data and model logic. I chose Python because pandas, TensorFlow, and Hugging Face fit the analytics workload, and React components keep the dashboard panels independent. I focused on explainability in the rule-based score and on making slower work reusable with caching. I’m careful to frame forecasts as experimental: the current backtest needs stronger walk-forward validation, and I can describe the specific limitations and next improvements.”

### “Why did you choose this stack?”

> “The UI is React because it is a natural fit for reusable dashboard panels; Vite gives a quick development/build loop. I used FastAPI because the analytics and ML stack is Python, and it gives typed request handling and generated API docs. Pandas and NumPy make time-series calculations concise, TensorFlow/Keras made the LSTM prototype accessible, and Transformers let me use a financial-domain model without training a language model from scratch.”

### “Why use a rule engine and an LSTM together?”

> “They solve different product needs. The rule engine combines a small set of technical signals and can explain its output directly. The LSTM is an exploratory sequential forecast that can learn nonlinear patterns but is less interpretable. Keeping them as separate panels makes it clear that the forecast is one input to research rather than the reason for the recommendation.”

### “How do you prevent overfitting?”

> “The current training code uses dropout, early stopping on a later validation segment, and a reduced learning rate when validation loss stalls. Those are useful regularization controls, but they don’t guarantee generalization. I’d strengthen validation by fitting preprocessing only on training dates, running walk-forward splits across multiple regimes and tickers, and comparing to naive baselines.”

### “How do you handle simultaneous requests to train the same ticker?”

> “There is a per-ticker lock in the training module. In a single Python process, one request trains while another waits and then reads the saved artifacts. That lock is not distributed, so multiple worker processes can still train independently. For multi-instance deployment I’d move training to a queue and store versioned artifacts in shared storage.”

### “How reliable is the prediction?”

> “I would not claim it predicts market prices reliably or proves a trading edge. It is a prototype that learns from three years of daily inputs and produces recursive point forecasts. The backtest measures recent one-step errors, but the preprocessing currently sees full-history scaling bounds, and it needs walk-forward validation and benchmark comparisons. The recursive forecast also holds future non-price features constant, which is a known approximation I would fix.”

### “What was a hard engineering problem?”

> “The external market-data dependency can fail or throttle. I centralized yfinance access, added short-lived caches, retries with backoff and jitter, and used process-level locks to avoid duplicate model training for one ticker. I’d also call out that the thread-pool timeout needs hardening because timing out the future does not necessarily stop the underlying blocking call.”

### “How is user data protected?”

> “Supabase Auth handles email/password sessions in the frontend. The market data API is public; the FastAPI endpoints do not currently verify Supabase JWTs. So I would not claim backend authorization or a secure portfolio data path is implemented. If adding user-specific data, I’d verify the JWT server-side and enforce ownership in database policies as well.”

### “What would you improve first?”

> “First, I’d make model evaluation credible: train-only preprocessing, walk-forward testing, and naive baselines. Second, I’d make forecast features consistent across future steps and expose uncertainty. Third, I’d move model training out of a long synchronous HTTP request and persist versioned artifacts. In parallel, I’d unify API validation/error handling and bring the documentation in line with shipped functionality.”

### Terms to explain clearly

* **OHLCV:** Open, High, Low, Close, Volume.
* **Feature:** an input value supplied to a model, such as close price or RSI.
* **Target:** the value the model is trained to predict; here, next-day scaled close.
* **Sequence window:** a fixed run of past timesteps supplied together; here, 120 days.
* **Data leakage:** information from an evaluation period influencing training/preprocessing.
* **Inference:** using a trained model to produce predictions.
* **TTL cache:** a cached value that expires after a configured time-to-live.
* **Walk-forward validation:** repeatedly train on earlier dates and evaluate on later dates, moving the cutoff forward.
* **Calibration:** checking whether stated confidence values correspond to observed frequencies. The decision engine’s confidence is not calibrated.

---

## Source map

| Concern | Main files |
|---|---|
| App and CORS | `backend/app/main.py`, `backend/app/config.py` |
| Rate limiting | `backend/app/limiter.py`, `backend/app/routers/*.py` |
| HTTP routes | `backend/app/routers/stock.py`, `prediction.py`, `sentiment.py`, `backtest.py` |
| Market data | `backend/app/services/yf_client.py`, `data_fetcher.py` |
| Indicators and decisions | `backend/app/services/indicators.py`, `decision_engine.py` |
| News sentiment | `backend/app/services/sentiment.py` |
| LSTM training and inference | `backend/app/ml/train.py`, `predict.py` |
| Backtest | `backend/app/ml/backtest.py` |
| Frontend auth and application state | `frontend/src/App.jsx`, `components/AuthPage.jsx`, `lib/supabase.js` |
| Dashboard and API client | `frontend/src/components/Dashboard.jsx`, `frontend/src/api/stockApi.js` |
| Feature panels | `frontend/src/components/PriceChart.jsx`, `PredictionPanel.jsx`, `SentimentPanel.jsx`, `BacktestPanel.jsx`, `DecisionPanel.jsx`, `IndicatorsPanel.jsx` |
