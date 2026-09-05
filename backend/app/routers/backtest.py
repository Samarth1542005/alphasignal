from fastapi import APIRouter, HTTPException, Request
from app.ml.backtest import run_backtest
import traceback
from app.limiter import limiter

router = APIRouter()

@router.get("/api/stock/{ticker}/backtest")
@limiter.limit("5/minute")
def backtest_stock(request: Request, ticker: str):
    try:
        ticker = ticker.upper()
        result = run_backtest(ticker)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print("BACKTEST ERROR:", traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Backtest failed: {str(e)}")