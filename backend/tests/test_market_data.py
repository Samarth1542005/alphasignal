import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock, patch

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient
from yfinance.exceptions import YFPricesMissingError, YFRateLimitError, YFTzMissingError

from app.main import app
from app.services import yf_client


def prices(rows=60):
    index = pd.bdate_range("2026-01-05", periods=rows, name="Date", tz="Asia/Kolkata")
    return pd.DataFrame({
        "Open": 100.0, "High": 200.0, "Low": 90.0,
        "Close": np.arange(rows) + 100.0, "Volume": 500,
    }, index=index)


class MarketDataTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.enterContext(patch.object(app.state.limiter, "enabled", False))
        self.enterContext(patch.object(yf_client.time, "sleep"))
        self.stock = self.enterContext(patch.object(yf_client.yf, "Ticker")).return_value
        self.stock.info = {"currentPrice": 200, "currency": "USD"}
        self.stock.history.return_value = prices()
        yf_client._cache.clear()
        self.addCleanup(yf_client._cache.clear)

    def test_summary_and_chart_share_history_and_keep_exchange_dates(self):
        result = self.client.get("/api/stock/%20tcs.ns%20/summary")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["ticker"], "TCS.NS")
        chart = self.client.get("/api/stock/TCS.NS/history").json()
        self.assertEqual(chart["data"][0]["Date"], "2026-01-05")
        self.stock.history.assert_called_once()

    def test_optional_metadata_and_nonfinite_values(self):
        self.stock.info = {"currentPrice": np.nan, "marketCap": np.inf}
        frame = prices()
        frame.iloc[-1, frame.columns.get_loc("Close")] = np.nan
        frame.iloc[0, frame.columns.get_loc("Open")] = np.nan
        self.stock.history.return_value = frame
        result = self.client.get("/api/stock/M%26M.NS/summary").json()
        self.assertEqual(result["info"]["currency"], "INR")
        self.assertEqual(result["info"]["current_price"], 158)
        self.assertEqual(result["info"]["price_source"], "close")
        self.assertIsNone(result["info"]["market_cap"])
        chart = self.client.get("/api/stock/M%26M.NS/history").json()
        self.assertIsNone(chart["data"][0]["Open"])
        self.assertEqual(chart["count"], 59)

    def test_empty_history_retried_and_empty_info_does_not_hide_prices(self):
        self.stock.history.side_effect = [pd.DataFrame(), prices()]
        self.stock.info = {}
        result = self.client.get("/api/stock/AAPL/summary")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["info"]["current_price"], 159)
        self.assertEqual(self.stock.history.call_count, 2)

    def test_outages_are_retryable_and_never_cached_as_unknown_symbols(self):
        self.stock.info = {}
        for error in (
            YFRateLimitError(), TimeoutError(), YFTzMissingError("AAPL"), pd.DataFrame(),
            YFPricesMissingError("AAPL", '(Yahoo error = "No data found, symbol may be delisted")'),
        ):
            with self.subTest(error=type(error)):
                self.stock.history.side_effect = [error, error]
                result = self.client.get("/api/stock/AAPL/summary")
                self.assertEqual(result.status_code, 503)
                self.assertEqual(result.json()["code"], "market_unavailable")
        self.stock.history.side_effect = None
        self.assertEqual(self.client.get("/api/stock/AAPL/summary").status_code, 200)

    def test_quote_survives_history_outage_without_a_decision(self):
        self.stock.history.side_effect = TimeoutError()
        result = self.client.get("/api/stock/AAPL/summary")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["info"]["current_price"], 200)
        self.assertIsNone(result.json()["decision"])
        self.assertTrue(result.json()["analysis_unavailable"])
        self.assertEqual(self.stock.history.call_count, 2)

    def test_only_explicit_missing_quote_is_not_found(self):
        self.stock.info = {}
        exc = Exception("404")
        exc.response = Mock(status_code=404)
        exc.response.json.return_value = {}
        self.stock.history.side_effect = exc
        self.assertEqual(self.client.get("/api/stock/ZZZ/summary").status_code, 503)
        exc.response.json.return_value = {"quoteSummary": {"error": {
            "code": "Not Found", "description": "Quote not found for symbol: ZZZ",
        }}}
        result = self.client.get("/api/stock/ZZZ/summary")
        self.assertEqual(result.status_code, 404)
        self.assertEqual(result.json()["code"], "ticker_not_found")

    def test_invalid_input_never_reaches_provider(self):
        for endpoint in ("summary", "history", "predict", "backtest", "sentiment"):
            result = self.client.get(f"/api/stock/BAD%20INPUT/{endpoint}")
            self.assertEqual(result.status_code, 400)
        self.stock.history.assert_not_called()

    def test_timed_out_request_can_complete_for_another_caller(self):
        release = threading.Event()
        def slow_history(**kwargs):
            release.wait(2)
            return prices()

        self.stock.history.side_effect = slow_history
        try:
            with self.assertRaises(yf_client.MarketDataUnavailable):
                yf_client.fetch_history("AAPL", timeout=0.01)
        finally:
            release.set()
        with ThreadPoolExecutor(max_workers=4) as workers:
            frames = list(workers.map(yf_client.fetch_history, ["AAPL"] * 4))
        self.assertTrue(all(len(frame) == 60 for frame in frames))
        self.stock.history.assert_called_once()
