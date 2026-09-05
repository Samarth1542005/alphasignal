"""
yf_client.py — Centralised, rate-limit-safe yfinance wrapper.

Why this exists
---------------
Yahoo Finance aggressively rate-limits bulk or rapid requests (HTTP 429).
This module sits in front of every yfinance call and provides:

  1. In-process TTL cache   — avoids redundant fetches within the same
                               time window (default: 5 minutes for price
                               data, 30 minutes for company info).
  2. Retry with back-off    — transparently retries on 429 / network
                               errors before surfacing the failure.
  3. Jitter                 — small random delay before each retry so
                               concurrent requests don't all retry at the
                               same instant (thundering-herd protection).
"""

import time
import random
import threading
import logging
import concurrent.futures
from typing import Any, Callable, Optional

import yfinance as yf

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Simple in-process TTL cache
# ---------------------------------------------------------------------------

class _TTLCache:
    """Thread-safe dictionary with per-entry time-to-live."""

    def __init__(self):
        self._store: dict = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[Any]:
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            value, expires_at = entry
            if time.monotonic() > expires_at:
                del self._store[key]
                return None
            return value

    def set(self, key: str, value: Any, ttl: float) -> None:
        with self._lock:
            self._store[key] = (value, time.monotonic() + ttl)

    def delete(self, key: str) -> None:
        with self._lock:
            self._store.pop(key, None)


_cache = _TTLCache()

# Cache TTLs (seconds)
INFO_TTL    = 30 * 60   # company info  — changes rarely
HISTORY_TTL =  5 * 60   # OHLCV history — refresh every 5 min

# ---------------------------------------------------------------------------
# Retry helper
# ---------------------------------------------------------------------------

_RATE_LIMIT_PHRASES = (
    "too many requests",
    "rate limit",
    "rate-limit",
    "429",
)


def _is_rate_limit_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(p in msg for p in _RATE_LIMIT_PHRASES)


def _with_timeout(fn: Callable, timeout: int) -> Any:
    """Run *fn* in a thread; raise TimeoutError if it takes longer than *timeout* s."""
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as ex:
        future = ex.submit(fn)
        try:
            return future.result(timeout=timeout)
        except concurrent.futures.TimeoutError:
            raise TimeoutError(f"yfinance call timed out after {timeout}s")


def _retry(fn: Callable, *, max_attempts: int = 4, timeout: int = 20) -> Any:
    """
    Call *fn* up to *max_attempts* times.

    Back-off schedule (with +/-30% jitter):
        attempt 1 -> immediately
        attempt 2 -> wait ~2 s
        attempt 3 -> wait ~4 s
        attempt 4 -> wait ~8 s
    """
    base_delay = 2.0
    last_exc: Exception = RuntimeError("No attempts made")

    for attempt in range(1, max_attempts + 1):
        try:
            return _with_timeout(fn, timeout)
        except TimeoutError as exc:
            last_exc = exc
            logger.warning("yfinance timeout on attempt %d/%d", attempt, max_attempts)
        except Exception as exc:
            last_exc = exc
            if _is_rate_limit_error(exc):
                logger.warning(
                    "yfinance rate-limited on attempt %d/%d — will retry", attempt, max_attempts
                )
            else:
                # Non-rate-limit error: no point retrying
                raise

        if attempt < max_attempts:
            delay = base_delay * (2 ** (attempt - 1))
            jitter = delay * random.uniform(-0.3, 0.3)
            sleep_for = max(0.1, delay + jitter)
            logger.debug("Sleeping %.1f s before retry %d", sleep_for, attempt + 1)
            time.sleep(sleep_for)

    raise last_exc


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def fetch_info(ticker: str, timeout: int = 15) -> dict:
    """
    Return yfinance stock.info dict for *ticker*, with caching & retry.

    Returns an empty dict (never raises) on persistent failure, so callers
    can fall back gracefully.
    """
    cache_key = f"info:{ticker}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    stock = yf.Ticker(ticker)

    try:
        info = _retry(lambda: stock.info, timeout=timeout)
    except Exception as exc:
        logger.error("Error fetching info for %s: %s", ticker, exc)
        return {}

    if info:
        _cache.set(cache_key, info, INFO_TTL)
    return info or {}


def fetch_fast_info(ticker: str) -> Any:
    """
    Return yfinance stock.fast_info object.

    fast_info is a lightweight call that rarely rate-limits, but we still
    guard it just in case.
    """
    cache_key = f"fast_info:{ticker}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    stock = yf.Ticker(ticker)
    try:
        fi = _retry(lambda: stock.fast_info, timeout=10)
    except Exception as exc:
        logger.error("Error fetching fast_info for %s: %s", ticker, exc)
        return None

    if fi is not None:
        _cache.set(cache_key, fi, INFO_TTL)
    return fi


def fetch_history(
    ticker: str,
    period: str = "1y",
    interval: str = "1d",
    timeout: int = 20,
):
    """
    Return a pandas DataFrame of OHLCV history, with caching & retry.

    Returns None on persistent failure.
    """
    cache_key = f"history:{ticker}:{period}:{interval}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    stock = yf.Ticker(ticker)

    try:
        df = _retry(
            lambda: stock.history(period=period, interval=interval),
            timeout=timeout,
        )
    except Exception as exc:
        logger.error("Error fetching history for %s: %s", ticker, exc)
        return None

    if df is not None and not df.empty:
        _cache.set(cache_key, df, HISTORY_TTL)
        return df

    return None
