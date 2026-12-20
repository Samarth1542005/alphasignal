from fastapi import APIRouter, HTTPException, Request
from app.ml.predict import get_predictions
from app.services.yf_client import MarketDataUnavailable, TickerNotFound
from app.limiter import limiter
from app.routers.stock import validate_ticker

router = APIRouter()

@router.get("/api/stock/{ticker}/predict")
@limiter.limit("5/minute")
def predict_stock(request: Request, ticker: str):
    ticker = validate_ticker(ticker)
    try:
        predictions = get_predictions(ticker)
        return {
            "ticker": ticker,
            "predictions": predictions,
            "days": 7
        }
    except (MarketDataUnavailable, TickerNotFound):
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")
