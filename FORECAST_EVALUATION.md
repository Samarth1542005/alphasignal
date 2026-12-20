# Price forecast evaluation

The revised model reduced price errors substantially compared with the previous LSTM. Its accuracy was close to carrying the last price forward. It showed no consistent advantage for predicting whether prices would rise or fall.

## Results through 18 December 2026

| Symbols | Model | Horizon | Forecasts | Direction correct | Price MAPE | Last-close MAPE |
|---|---|---:|---:|---:|---:|---:|
| Six examples | Prior LSTM | 1 | 540 | 50.56% | 25.82% | 1.73% |
| Six examples | Direct ridge | 1 | 540 | 49.07% | 1.73% | 1.73% |
| Six examples | Prior LSTM | 7 | 504 | 50.79% | 27.02% | 4.71% |
| Six examples | Direct ridge | 7 | 504 | 48.81% | 4.72% | 4.71% |
| Twelve additional stocks | Direct ridge | 1 | 1,080 | 48.89% | 1.16% | 1.16% |
| Twelve additional stocks | Direct ridge | 7 | 1,008 | 47.22% | 2.98% | 2.97% |

The first group contains TCS.NS, INFY.NS, RELIANCE.NS, AAPL, NVDA and TSLA. The second contains HDFCBANK.NS, ITC.NS, LT.NS, SUNPHARMA.NS, BHARTIARTL.NS, MARUTI.NS, MSFT, AMZN, JPM, XOM, KO and JNJ. On the first group, 70.56% of next-session forecasts landed within 2% of the actual price, up from 7.04% for the previous model.

## Method and limitations

- The previous benchmark trained the LSTM once per stock with seed 42, using a three-year history and a separate validation split before the final 90 sessions. The model stayed fixed during the test. The new pipeline uses a five-year data request, a rolling training window and daily refits. This comparison measures the complete pipeline change.
- Development compared return and direction regressions, simple rules and extra trees on earlier dates through July 2026. The original six stocks had already been evaluated in the prior benchmark. The twelve additional stocks were excluded from initial model selection. Later diagnostic checks on their earlier data did not change the selected model.
- Each ticker is fitted separately. The last 90 sessions are replayed in time order. Outcomes become eligible for training only once their target date is reached. Prices are rounded to cents or paise. Direction is measured against the last known close and flat moves earn no credit.
- Data comes from Yahoo Finance via yfinance. Adjusted history can be revised. These are simulated forecasts, not a log of trades or of predictions served at the time. Stocks can move together and longer forecast windows overlap. Market holidays can shift estimated weekday labels. The live daily-bar filter assumes standard exchange closing times.
- The technical BUY, SELL and HOLD rules are separate. These figures do not measure their success.

## Repeat the benchmark

Run the following commands from `backend` with the project environment active.

```sh
python -m unittest discover -s tests
python -m app.ml.evaluate
```

The second command requests public market history for 18 stocks. Results change as time advances. For a fixed snapshot, run `python -m app.ml.evaluate --data-dir /path/to/snapshot` with one ascending daily CSV per ticker named `TICKER.daily.csv`. Include the columns `Date,Open,High,Low,Close,Volume` and use adjusted completed bars. This command evaluates the current model only.

## Candidate comparison on 30 stocks

The comparison uses the same dates and rounded prices for all models. Ridge refits at each origin. Challengers refit at the beginning of each 30-origin block, then use updated inputs as each new close becomes available. XGBoost, LightGBM and the 12-unit PyTorch LSTM estimate volatility-normalized log returns. The LSTM sees 20 sessions. Logistic regression estimates direction, scaled by the typical absolute move. The ensemble equally averages the five estimated prices. The last-close forecast is the benchmark.

The 12 new tickers were SBIN.NS, AXISBANK.NS, WIPRO.NS, TITAN.NS, HINDUNILVR.NS, TATASTEEL.NS, GOOGL, META, V, PEP, CAT and WMT. Results through 18 December 2026 include 1,080 next-session and 1,008 seven-session cases per model on those tickers.

| Method | Next-session MAPE | Direction | Seven-session MAPE | Direction |
|---|---:|---:|---:|---:|
| Last close | 1.3456% | — | 3.8264% | — |
| Ridge | 1.3459% | 44.54% | 3.8373% | 47.52% |
| XGBoost | 1.3670% | 49.35% | 3.9949% | 47.72% |
| LightGBM | 1.3694% | 47.22% | 3.9979% | 47.02% |
| Return LSTM | 1.3625% | 48.06% | 4.0583% | 48.31% |
| Logistic | 1.3492% | 48.61% | 3.8813% | 47.62% |
| Ensemble | 1.3557% | 48.52% | 3.9187% | 47.12% |

No candidate beat the baseline on both horizons. Ridge remains the live model. The scores measure this specific sample and training schedule, and the time periods overlap across groups. These figures do not establish a trading advantage.

For the optional research run, install `requirements-benchmark.txt` from the backend directory. The two tree packages require a compatible OpenMP runtime. Run `python -m app.ml.compare --output app/cache/forecast-audit.csv` after creating `app/cache` if needed. Supply `--data-dir` for a frozen snapshot as above. The output includes the forecast origin, target date, starting price, estimate and actual close. The new LSTM is a research candidate only.

## News observations

News is fetched on demand and scored in batches. FinBERT scores use the positive probability minus the negative probability. The aggregate gives newer headlines more weight with a three-day half-life. The dashboard identifies keyword fallback, missing coverage and mixed sources of scores. Headline matching can still yield false positives.

First sightings are stored locally in `backend/app/cache/sentiment.sqlite3` with hashed identifiers, publication time, observation time, scorer and sentiment. An article published before a forecast but collected after it must be excluded from replay. Filter on both timestamps and keep keyword scores separate. There is no reconstructed sentiment history in the price benchmark. Collection occurs on requests only.
