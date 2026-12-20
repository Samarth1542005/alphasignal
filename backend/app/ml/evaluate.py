"""Run from backend with python -m app.ml.evaluate [--data-dir directory]."""
import argparse
from pathlib import Path

import pandas as pd

from .backtest import score_points, walk_forward
from .train import HORIZONS, load_series, prepare_series

EXAMPLES = ("TCS.NS", "INFY.NS", "RELIANCE.NS", "AAPL", "NVDA", "TSLA")
HOLDOUT = ("HDFCBANK.NS", "ITC.NS", "LT.NS", "SUNPHARMA.NS", "BHARTIARTL.NS",
           "MARUTI.NS", "MSFT", "AMZN", "JPM", "XOM", "KO", "JNJ")


def evaluate(tickers, directory=None):
    combined = {h: [] for h in HORIZONS}
    for ticker in tickers:
        if directory:
            bars = pd.read_csv(directory / f"{ticker}.daily.csv", index_col="Date", parse_dates=True)
            series = prepare_series(bars)
        else:
            series = load_series(ticker)
        results = walk_forward(series)
        if results[0]["count"] != 90:
            raise ValueError(f"{ticker} has fewer than 90 eligible forecasts.")
        print(ticker, series.dates[-1].date(), "next-session and 7-session MAPE (%)",
              results[0]["mape"], results[-1]["mape"])
        for item in results:
            combined[item["session"]].extend(item["data_points"])
    metrics = pd.DataFrame([{"horizon": h, **score_points(rows)} for h, rows in combined.items()])
    print(metrics.drop(columns=["rmse", "mae"]).to_string(index=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, help="Local adjusted OHLCV files named TICKER.daily.csv")
    options = parser.parse_args()
    for group in (EXAMPLES, HOLDOUT):
        evaluate(group, options.data_dir)
