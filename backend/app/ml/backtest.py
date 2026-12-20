"""Walk-forward scoring with the same forecast function used in production."""
import numpy as np

from .train import HORIZONS, MIN_TRAIN, MarketSeries, forecast_at, load_series


def score_points(points):
    actual = np.array([p["actual"] for p in points])
    prior = np.array([p["reference_price"] for p in points])
    predicted = np.array([p["predicted"] for p in points])
    error = np.abs(predicted - actual)
    relative = error / actual
    correct = (actual - prior) * (predicted - prior) > 0
    return {
        "count": len(points),
        "correct_direction": int(correct.sum()),
        "directional_accuracy": round(float(correct.mean() * 100), 2),
        "rmse": round(float(np.sqrt(np.mean(error ** 2))), 2),
        "mae": round(float(error.mean()), 2),
        "mape": round(float(relative.mean() * 100), 4),
        "baseline_mape": round(float(np.mean(np.abs(prior - actual) / actual) * 100), 4),
        "within_2pct": round(float((relative < 0.02).mean() * 100), 2),
    }


def walk_forward(series: MarketSeries, sessions: int = 90):
    # Start each horizon on the same date with enough observed labels to fit all seven.
    first = max(MIN_TRAIN + max(HORIZONS) - 1, len(series.close) - sessions - 1)
    if first + max(HORIZONS) >= len(series.close):
        raise ValueError("Not enough history for a seven-session backtest.")
    dates = series.dates.strftime("%Y-%m-%d")
    prices = np.array([round(float(p), 2) for p in series.close])
    if (prices[first:] <= 0).any():
        raise ValueError("Prices are below the supported precision for scoring.")
    results = []
    for h in HORIZONS:
        points = [
            {
                "as_of": dates[i],
                "date": dates[i + h],
                "reference_price": float(prices[i]),
                "actual": float(prices[i + h]),
                "predicted": forecast_at(series, i, h),
            }
            for i in range(first, len(prices) - h)
        ]
        results.append({"session": h, **score_points(points), "data_points": points})
    return results


def run_backtest(ticker: str):
    horizons = walk_forward(load_series(ticker))
    # Keep the original next-session fields for existing API clients.
    first = horizons[0]
    verdict = "poor"
    if first["mape"] < first["baseline_mape"]:
        verdict = "good" if first["directional_accuracy"] >= 60 else "moderate"
    return {"ticker": ticker, **first, "verdict": verdict, "horizons": horizons}
