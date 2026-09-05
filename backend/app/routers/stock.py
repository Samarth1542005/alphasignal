from fastapi import APIRouter, HTTPException, Request
from app.services.data_fetcher import get_stock_history, get_stock_info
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
    if not re.match(r'^[A-Z0-9.\-]{1,20}$', ticker):
        raise HTTPException(status_code=400, detail="Invalid ticker format.")

@router.get("/{ticker}/history")
@limiter.limit("20/minute")
def stock_history(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    validate_ticker(ticker.upper())
    data = get_stock_history(ticker.upper(), period)
    if data is None:
        raise HTTPException(status_code=404, detail=f"Stock '{ticker}' not found or no data available")
    return {
        "ticker": ticker.upper(),
        "period": period,
        "count": len(data),
        "data": data
    }


@router.get("/{ticker}/info")
@limiter.limit("20/minute")
def stock_info(request: Request, ticker: str):
    validate_ticker(ticker.upper())
    data = get_stock_info(ticker.upper())
    if data is None:
        raise HTTPException(status_code=404, detail=f"Stock '{ticker}' not found")
    return data


@router.get("/{ticker}/indicators")
@limiter.limit("20/minute")
def stock_indicators(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    validate_ticker(ticker.upper())
    data = get_all_indicators(ticker.upper(), period)
    if data is None:
        raise HTTPException(status_code=404, detail=f"Could not calculate indicators for '{ticker}'")
    return data


@router.get("/{ticker}/decision")
@limiter.limit("20/minute")
def stock_decision(request: Request, ticker: str):
    validate_ticker(ticker.upper())
    data = get_decision(ticker.upper())
    if data is None:
        raise HTTPException(status_code=404, detail=f"Could not generate decision for '{ticker}'")
    return data


@router.get("/{ticker}/summary")
@limiter.limit("20/minute")
def stock_summary(request: Request, ticker: str, period: VALID_PERIODS = "1y"):
    validate_ticker(ticker.upper())
    ticker = ticker.upper()
    decision_data = get_decision(ticker, period)
    if decision_data is None:
        raise HTTPException(status_code=404, detail=f"Could not generate summary for '{ticker}'")
    info_data = get_stock_info(ticker)
    if info_data is None:
        raise HTTPException(status_code=404, detail=f"Could not fetch info for '{ticker}'. The ticker may be invalid.")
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
