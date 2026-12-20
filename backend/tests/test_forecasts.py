from unittest import TestCase
from unittest.mock import patch

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.ml import backtest, predict, train


def history(count=360):
    rng = np.random.default_rng(14)
    close = 100 * np.exp(np.cumsum(rng.normal(0, 0.02, count)))
    return pd.DataFrame({
        "Close": close, "Open": close * rng.uniform(0.99, 1.01, count),
        "High": close * 1.01, "Low": close * 0.99,
        "Volume": rng.integers(100, 5000, count),
    }, index=pd.bdate_range("2023-01-02", periods=count, tz="Asia/Kolkata"))


class ForecastTests(TestCase):
    def test_future_bars_cannot_change_backtest(self):
        bars = history()
        before = backtest.walk_forward(train.prepare_series(bars))
        bars.iloc[-45:, :] *= 20
        after = backtest.walk_forward(train.prepare_series(bars))
        for original, changed in zip(before, after):
            for a, b in zip(original["data_points"][:46], changed["data_points"][:46]):
                self.assertEqual(a["as_of"], b["as_of"])
                self.assertEqual(a["predicted"], b["predicted"])

    def test_backtest_matches_live_forecasts_on_truncated_history(self):
        bars = history()
        scores = backtest.walk_forward(train.prepare_series(bars))
        for step in (0, 21, 83):
            through_origin = bars.iloc[:len(bars) - 90 + step]
            with patch.object(train, "fetch_history", return_value=through_origin):
                forecast = predict.get_predictions("TCS.NS")
            for h, (row, metrics) in enumerate(zip(forecast, scores), 1):
                point = metrics["data_points"][step]
                self.assertEqual(row["session"], h)
                self.assertEqual(row["predicted_price"], point["predicted"])
                self.assertEqual(row["as_of"], point["as_of"])
                self.assertEqual(row["reference_price"], point["reference_price"])
                self.assertEqual(point["date"], bars.index[-90 + step + h - 1].strftime("%Y-%m-%d"))
                self.assertEqual(metrics["count"], 91 - h)

    def test_direction_uses_origin_and_counts_flat_as_miss(self):
        points = [
            {"actual": 105, "reference_price": 100, "predicted": 106},
            {"actual": 108, "reference_price": 105, "predicted": 104},
            {"actual": 99, "reference_price": 108, "predicted": 108},
            {"actual": 99, "reference_price": 99, "predicted": 100},
        ]
        stats = backtest.score_points(points)
        self.assertEqual(stats["directional_accuracy"], 25)
        self.assertEqual(stats["correct_direction"], 1)
        self.assertEqual(stats["baseline_mape"], round(25 * (5/105 + 3/108 + 9/99), 4))
        self.assertEqual(stats["mape"], round(25 * (1/105 + 4/108 + 9/99 + 1/99), 4))

    def test_constant_series_does_not_fabricate_trend(self):
        bars = history(200)
        bars.loc[:, ["High", "Close", "Low", "Open"]] = 70.0
        bars["Volume"] = 0
        series = train.prepare_series(bars)
        self.assertTrue(np.isfinite(series.features).all())
        for row in backtest.walk_forward(series):
            self.assertEqual(row["directional_accuracy"], 0)
            self.assertEqual(row["mape"], 0)
            self.assertEqual(row["baseline_mape"], 0)

    def test_history_is_not_mutated_and_data_is_ordered(self):
        bars = history()
        reversed_bars = bars.iloc[::-1]
        original = reversed_bars.copy(deep=True)
        series = train.prepare_series(reversed_bars)
        self.assertTrue(series.dates.is_monotonic_increasing)
        pd.testing.assert_frame_equal(original, reversed_bars)

    def test_api_output_and_short_history(self):
        with patch.object(app.state.limiter, "enabled", False), TestClient(app) as client:
            with patch.object(train, "fetch_history", return_value=history()):
                forecast = client.get("/api/stock/tcs.ns/predict").json()
                tested = client.get("/api/stock/tcs.ns/backtest").json()
            self.assertEqual(len(forecast["predictions"]), 7)
            self.assertEqual(tested["ticker"], "TCS.NS")
            self.assertEqual(tested["data_points"], tested["horizons"][0]["data_points"])
            self.assertEqual(tested["horizons"][-1]["count"], 84)
            with patch.object(train, "fetch_history", return_value=history(146)):
                for endpoint in ("predict", "backtest"):
                    response = client.get(f"/api/stock/TCS.NS/{endpoint}")
                    self.assertEqual(response.status_code, 400)
            with patch.object(train, "fetch_history", return_value=history(147)):
                self.assertEqual(client.get("/api/stock/TCS.NS/predict").status_code, 200)
                self.assertEqual(client.get("/api/stock/TCS.NS/backtest").status_code, 400)

    def test_candidate_training_cutoff(self):
        from app.ml.compare import inputs, training_sample
        bars = history()
        original = train.prepare_series(bars)
        bars.iloc[-100:, :] *= 3
        later = train.prepare_series(bars)
        for h in (1, 7):
            origin = len(original.close) - 101
            x, y = training_sample(original, inputs(original), origin, h)
            changed, targets = training_sample(later, inputs(later), origin, h)
            np.testing.assert_allclose(x, changed)
            np.testing.assert_allclose(y, targets)
            self.assertAlmostEqual(y[-1], np.clip(np.log(original.close[origin] /
                original.close[origin-h]) / (original.volatility[origin-h] * np.sqrt(h)), -3, 3))
