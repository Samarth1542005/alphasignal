"""Optional reproducible research run. No candidate training in HTTP handlers."""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from .backtest import score_points
from .evaluate import EXAMPLES, HOLDOUT
from .train import LOOKBACK, forecast_at, load_series, prepare_series

UNSEEN = ("SBIN.NS", "AXISBANK.NS", "WIPRO.NS", "TITAN.NS", "HINDUNILVR.NS",
          "TATASTEEL.NS", "GOOGL", "META", "V", "PEP", "CAT", "WMT")
WINDOW = 20
SEED = 42


def inputs(series):
    """Current bar plus trailing log returns. All windows end at their own origin."""
    p = series.close
    changes = np.zeros((len(p), 3))
    for j, lag in enumerate((1, 5, 20)):
        changes[lag:, j] = np.log(p[lag:] / p[:-lag]) / (series.volatility[lag:] * np.sqrt(lag))
    features = np.column_stack((series.features[:, 1:], changes.clip(-3, 3)))
    return np.lib.stride_tricks.sliding_window_view(features, WINDOW, axis=0).transpose(0, 2, 1)


def training_sample(series, windows, origin, h):
    # The last training target closes at the first evaluation origin, never later.
    end = origin - h + 1
    start = max(WINDOW - 1, end - LOOKBACK)
    idx = np.arange(start, end)
    scale = series.volatility[idx] * np.sqrt(h)
    returns = np.log(series.close[idx + h] / series.close[idx])
    return windows[idx - WINDOW + 1], (returns / scale).clip(-3, 3)


def small_lstm(x, y, future):
    import torch
    from torch import nn

    torch.manual_seed(SEED)
    rnn = nn.LSTM(x.shape[2], 12, batch_first=True)
    head = nn.Linear(12, 1)
    optimizer = torch.optim.Adam([*rnn.parameters(), *head.parameters()], lr=0.003)
    train = torch.tensor(x, dtype=torch.float32)
    target = torch.tensor(y, dtype=torch.float32)
    for _ in range(6):
        for batch in torch.randperm(len(x)).split(64):
            optimizer.zero_grad()
            output, _ = rnn(train[batch])
            loss = nn.functional.smooth_l1_loss(head(output[:, -1]).flatten(), target[batch])
            loss.backward()
            optimizer.step()
    with torch.no_grad():
        output, _ = rnn(torch.tensor(future, dtype=torch.float32))
        return head(output[:, -1]).flatten().numpy()


def candidates(x, y, future):
    from xgboost import XGBRegressor
    from lightgbm import LGBMRegressor
    from sklearn.linear_model import LogisticRegression

    options = dict(n_estimators=40, learning_rate=0.04, max_depth=3,
                   random_state=SEED, n_jobs=1, reg_lambda=10)
    last, test = x[:, -1], future[:, -1]
    xgb = XGBRegressor(**options, min_child_weight=30).fit(last, y)
    lgb = LGBMRegressor(**options, num_leaves=7, min_child_samples=30, verbosity=-1).fit(last, y)
    labels = np.sign(y)
    valid = labels != 0
    if np.unique(labels[valid]).size < 2:
        direction = np.full(len(test), np.sign(y.sum()))
    else:
        classifier = LogisticRegression(C=0.01, random_state=SEED).fit(last[valid], labels[valid])
        direction = 2 * classifier.predict_proba(test)[:, 1] - 1
    return {
        "XGBoost": xgb.predict(test),
        "LightGBM": lgb.booster_.predict(test, num_threads=1),
        "Return LSTM": small_lstm(x, y, future),
        "Logistic": direction * np.median(np.abs(y)),
    }


def replay(series, h, sessions=90):
    if len(series.close) < sessions + LOOKBACK + WINDOW + h:
        raise ValueError("Insufficient history for a full comparison")
    windows = inputs(series)
    first = len(series.close) - sessions - 1
    for i in range(first, len(series.close) - h, 30):
        stop = min(i + 30, len(series.close) - h)
        x, y = training_sample(series, windows, i, h)
        future = windows[i - WINDOW + 1:stop - WINDOW + 1]
        changes = candidates(x, y, future)
        for j in range(i, stop):
            price = series.close[j]
            scale = series.volatility[j] * np.sqrt(h)
            estimates = {key: price * np.exp(scale * np.clip(change[j-i], -3, 3))
                         for key, change in changes.items()}
            estimates["Ridge"] = forecast_at(series, j, h)
            estimates["Ensemble"] = np.mean(list(estimates.values()))
            for model, value in estimates.items():
                yield dict(model=model, horizon=h, origin=series.dates[j].date(),
                           target=series.dates[j+h].date(), reference_price=round(float(price), 2),
                           predicted=round(float(value), 2), actual=round(float(series.close[j+h]), 2))


def main():
    import torch
    torch.set_num_threads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path)
    parser.add_argument("--output", type=Path, help="Optional per-forecast CSV for auditing")
    args = parser.parse_args()
    records = []
    for group, tickers in (("previous", EXAMPLES + HOLDOUT), ("new", UNSEEN)):
        for ticker in tickers:
            if args.data_dir:
                frame = pd.read_csv(args.data_dir / f"{ticker}.daily.csv", index_col="Date", parse_dates=True)
                series = prepare_series(frame)
            else:
                series = load_series(ticker)
            for h in (1, 7):
                records.extend(dict(ticker=ticker, group=group, **r) for r in replay(series, h))
            print(ticker, series.dates[-1].date(), flush=True)
    table = pd.DataFrame(records)
    if args.output:
        table.to_csv(args.output, index=False)
    for key, rows in table.groupby(["group", "horizon", "model"]):
        metrics = score_points(rows.to_dict("records"))
        print(*key, metrics["count"], metrics["directional_accuracy"], metrics["mape"], metrics["baseline_mape"])


if __name__ == "__main__":
    main()
