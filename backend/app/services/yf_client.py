"""Bounded, shared Yahoo requests for the dashboard and ML endpoints."""
import logging
import random
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import yfinance as yf
from yfinance.exceptions import YFRateLimitError

logger = logging.getLogger(__name__)
# Otherwise yfinance can turn upstream errors into indistinguishable empty frames.
yf.config.debug.hide_exceptions = False

HISTORY_TTL = 300
INFO_TTL = 300  # includes the quote, not just company metadata
_cache = OrderedDict()
_pending = {}
_lock = threading.Lock()
_pool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="market-data")


class MarketDataUnavailable(Exception):
    """A lookup failed without confirming that the symbol is missing."""


class TickerNotFound(Exception):
    """Yahoo explicitly reported that there is no such quote."""


def _shared_request(key, load, ttl, timeout):
    """Share one in-flight request per key. Only cache successful responses."""
    def run():
        try:
            value = load()
            with _lock:
                _cache[key] = (time.monotonic() + ttl, value)
                if len(_cache) > 256:
                    _cache.popitem(last=False)
            return value
        finally:
            with _lock:
                _pending.pop(key, None)

    with _lock:
        cached = _cache.get(key)
        if cached and cached[0] > time.monotonic():
            _cache.move_to_end(key)
            return cached[1]
        future = _pending.get(key)
        if future is None:
            if len(_pending) >= 32:
                raise MarketDataUnavailable("Too many pending market requests")
            future = _pending[key] = _pool.submit(run)

    # A slow call can finish and populate the cache without blocking the caller.
    try:
        return future.result(timeout=timeout)
    except TimeoutError as exc:
        raise MarketDataUnavailable("Market request timed out") from exc


def _missing_symbol(exc):
    # A missing timezone, an empty trading period or a generic 404 is inconclusive.
    response = getattr(exc, "response", None)
    if getattr(response, "status_code", None) != 404:
        return False
    try:
        body = response.json()
        for section in ("quoteSummary", "chart", "finance"):
            error = body.get(section, {}).get("error") or {}
            description = error.get("description", "").lower()
            if error.get("code") == "Not Found" and description.startswith("quote not found for symbol"):
                return True
    except (ValueError, AttributeError):
        pass
    return False


def fetch_info(ticker: str, timeout: float = 2.5, *, confirm_missing=False) -> dict:
    """Company fields are optional when a recent close is available."""
    def load():
        info = yf.Ticker(ticker).info
        if not isinstance(info, dict) or not info:
            raise MarketDataUnavailable("Empty company details")
        return info

    try:
        return _shared_request(("info", ticker), load, INFO_TTL, timeout)
    except Exception as exc:
        if confirm_missing and _missing_symbol(exc):
            raise TickerNotFound(ticker) from exc
        logger.warning("Company details unavailable for %s: %s", ticker, exc)
        return {}


def fetch_history(ticker: str, period: str = "1y", interval: str = "1d", timeout: float = 18):
    def load():
        for attempt in range(2):
            try:
                frame = yf.Ticker(ticker).history(
                    period=period, interval=interval, auto_adjust=True, timeout=min(8, timeout)
                )
                if frame is not None and not frame.empty:
                    frame = frame.loc[np.isfinite(frame["Close"]) & (frame["Close"] > 0)]
                    if not frame.empty:
                        return frame
                raise MarketDataUnavailable("No usable prices")
            except Exception as exc:
                if _missing_symbol(exc):
                    raise TickerNotFound(ticker) from exc
                if attempt:
                    logger.warning("Price history unavailable for %s: %s", ticker, exc)
                    raise MarketDataUnavailable(ticker) from exc
                delay = 2 if isinstance(exc, YFRateLimitError) else 0.5
                time.sleep(delay + random.uniform(0, 0.4))

    return _shared_request(("history", ticker, period, interval), load, HISTORY_TTL, timeout)
