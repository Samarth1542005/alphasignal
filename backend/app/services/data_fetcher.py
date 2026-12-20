import math

from app.services.yf_client import MarketDataUnavailable, fetch_info, fetch_history


def get_stock_history(ticker: str, period: str = "1y", interval: str = None):
    if interval is None:
        interval = {"1d": "5m", "5d": "1h", "1mo": "1h"}.get(period, "1d")

    df = fetch_history(ticker, period=period, interval=interval)
    # Keep exchange-local timestamps. UTC conversion shifts NSE daily bars back a day.
    date_format = {"1d": "%H:%M", "5d": "%d %b %H:%M", "1mo": "%d %b %H:%M"}
    rows = df[["Open", "High", "Low", "Close", "Volume"]].round(2)
    rows.insert(0, "Date", df.index.strftime(date_format.get(period, "%Y-%m-%d")))
    return rows.replace([float("inf"), float("-inf"), float("nan")], None).to_dict(orient="records")


def _number(value):
    if isinstance(value, (int, float)) and math.isfinite(value):
        return value
    return None


def get_stock_info(ticker: str, latest_close=None, *, quote_only=False):
    info = fetch_info(ticker, confirm_missing=quote_only)
    price = _number(info.get("currentPrice")) or _number(info.get("regularMarketPrice"))
    use_close = not price or price < 0
    if use_close:
        if quote_only:
            raise MarketDataUnavailable(ticker)
        if latest_close is None:
            latest_close = float(fetch_history(ticker)["Close"].iloc[-1])
        price = round(latest_close, 2)

    return {
        "ticker": ticker,
        "name": info.get("longName") or info.get("shortName") or ticker,
        "sector": info.get("sector") or "N/A",
        "current_price": price,
        "price_source": "close" if use_close else "quote",
        "currency": info.get("currency") or ("INR" if ticker.endswith((".NS", ".BO")) else "USD"),
        "market_cap": _number(info.get("marketCap")),
        "pe_ratio": _number(info.get("trailingPE")),
        "52_week_high": _number(info.get("fiftyTwoWeekHigh")),
        "52_week_low": _number(info.get("fiftyTwoWeekLow")),
    }
