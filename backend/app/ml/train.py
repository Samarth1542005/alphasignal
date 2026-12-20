"""Direct, regularized forecasts from completed daily stock bars."""
from dataclasses import dataclass
from datetime import time

import numpy as np
import pandas as pd

from app.services.yf_client import fetch_history

HORIZONS = range(1, 8)
LOOKBACK = 756
MIN_TRAIN = 120
RIDGE = 2000.0


@dataclass(frozen=True)
class MarketSeries:
    dates: pd.DatetimeIndex
    close: np.ndarray
    features: np.ndarray
    volatility: np.ndarray


def prepare_series(bars: pd.DataFrame) -> MarketSeries:
    """All features at row t use only bars through the close of t."""
    if bars.empty or not isinstance(bars.index, pd.DatetimeIndex):
        raise ValueError("Daily history with exchange dates is required.")
    bars = bars.sort_index()
    bars = bars.loc[~bars.index.duplicated(keep="last")]
    close = bars["Close"].astype(float)
    if not (np.isfinite(close) & (close > 0)).all():
        raise ValueError("Invalid daily closing prices.")

    vol = np.log(close).diff().rolling(20).std().clip(lower=0.002)
    opening = bars["Open"].where(bars["Open"] > 0, close.shift())
    span = bars["High"] - bars["Low"]
    position = ((2 * close - bars["High"] - bars["Low"]) / span.where(span > 0)).fillna(0)
    volume = bars["Volume"]
    typical = volume.rolling(20).mean()
    features = pd.DataFrame({
        "constant": 1.0,
        "intraday": np.log(close / opening) / vol,
        "overnight": np.log(opening / close.shift()) / vol,
        "close_position": position,
        "relative_volume": volume / typical.where(typical > 0) - 1,
        "mean_position": 2 * position.rolling(5).mean(),
    }).clip(-3, 3).fillna(0)

    # Discard warm-up once, preserving the exact session spacing of targets.
    return MarketSeries(close.index[20:], close.to_numpy()[20:],
                        features.to_numpy()[20:], vol.to_numpy()[20:])


def load_series(ticker: str) -> MarketSeries:
    bars = fetch_history(ticker, period="5y")
    # Yahoo can include a still-changing daily bar. Use local exchange time.
    tz = bars.index.tz
    if tz is not None and not bars.empty:
        now = pd.Timestamp.now(tz=tz)
        cutoff = time(15, 30) if ticker.endswith((".NS", ".BO")) else time(16)
        if bars.index[-1].date() == now.date() and now.time() < cutoff:
            bars = bars.iloc[:-1]
    series = prepare_series(bars)
    if len(series.close) < MIN_TRAIN + max(HORIZONS):
        raise ValueError("At least 147 daily prices are needed for a seven-session forecast.")
    if round(float(series.close[-1]), 2) <= 0:
        raise ValueError("Closing price is below the supported precision.")
    return series


def forecast_at(series: MarketSeries, origin: int, horizon: int) -> float:
    """Fit only labels observed by origin. Every horizon has its own target."""
    if horizon not in HORIZONS or not 0 <= origin < len(series.close):
        raise ValueError("Invalid forecast origin or horizon.")
    end = origin + 1 - horizon
    if end < MIN_TRAIN:
        raise ValueError("Not enough completed returns for this horizon.")
    start = max(0, end - LOOKBACK)
    x = series.features[start:end]
    prices = series.close
    returns = np.log(prices[start + horizon:origin + 1] / prices[start:end])

    # Fit expected direction with strong shrinkage toward no change. Using signs
    # keeps single outsized returns from dominating the regression.
    gram = x.T @ x + RIDGE * np.eye(x.shape[1])
    weights = np.linalg.solve(gram, x.T @ np.sign(returns))
    signal = np.clip(series.features[origin] @ weights, -1, 1)

    # Restore price units using the typical size of an h-session move, scaled
    # to volatility at the origin. Never feed predictions back as observations.
    magnitude = np.median(np.abs(returns) / series.volatility[start:end])
    move = signal * magnitude * series.volatility[origin]
    return round(float(prices[origin] * np.exp(move)), 2)
