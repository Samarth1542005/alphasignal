from fastapi import APIRouter, HTTPException, Request
from app.services.data_fetcher import get_stock_history, get_stock_info
from app.services.yf_client import MarketDataUnavailable
from app.services.indicators import get_all_indicators
from app.services.decision_engine import get_decision
from app.limiter import limiter
from typing import Literal
import re

router = APIRouter(
    prefix="/api/stock",
    tags=["Stock Data"]
)

VALID_PERIODS = Literal["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y"]

def validate_ticker(ticker: str):
    ticker = ticker.strip().upper()
    if not re.fullmatch(r'[A-Z0-9][A-Z0-9.&-]{0,19}', ticker):
        raise HTTPException(status_code=400, detail="Invalid ticker format.")
    return ticker

@router.get("/{ticker}/history")
@limiter.limit("20/minute")
def stock_history(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    ticker = validate_ticker(ticker)
    data = get_stock_history(ticker, period)
    return {
        "ticker": ticker,
        "period": period,
        "count": len(data),
        "data": data
    }


@router.get("/{ticker}/info")
@limiter.limit("20/minute")
def stock_info(request: Request, ticker: str):
    ticker = validate_ticker(ticker)
    data = get_stock_info(ticker)
    return data


@router.get("/{ticker}/indicators")
@limiter.limit("20/minute")
def stock_indicators(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    ticker = validate_ticker(ticker)
    data = get_all_indicators(ticker, period)
    return data


@router.get("/{ticker}/decision")
@limiter.limit("20/minute")
def stock_decision(request: Request, ticker: str):
    ticker = validate_ticker(ticker)
    data = get_decision(ticker)
    return data


@router.get("/{ticker}/summary")
@limiter.limit("20/minute")
def stock_summary(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    ticker = validate_ticker(ticker)
    try:
        decision_data = get_decision(ticker, period)
    except MarketDataUnavailable:
        # A quote is still useful, but don't infer a decision without prices.
        return {
            "ticker": ticker,
            "info": get_stock_info(ticker, quote_only=True),
            "analysis_unavailable": True,
            "decision": None,
            "indicators": None,
        }
    info_data = get_stock_info(ticker, latest_close=decision_data["latest"]["close"])
    return {
        "ticker": ticker,
        "info": info_data,
        "decision": decision_data["decision"],
        "confidence": decision_data["confidence"],
        "score": decision_data["score"],
        "risk": decision_data["risk"],
        "reasons": decision_data["reasons"],
        "indicators": decision_data["latest"]
    }
