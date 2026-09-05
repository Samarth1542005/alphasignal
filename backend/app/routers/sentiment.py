from fastapi import APIRouter, HTTPException, Request
from app.services.sentiment import get_sentiment_score
from app.limiter import limiter

router = APIRouter()

@router.get("/api/stock/{ticker}/sentiment")
@limiter.limit("5/minute")
def get_sentiment(request: Request, ticker: str):
    try:
        ticker = ticker.upper()
        result = get_sentiment_score(ticker)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Sentiment analysis failed: {str(e)}")