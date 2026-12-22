from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import APP_NAME, DEBUG
from app.routers import stock, prediction, sentiment, backtest
from app.limiter import limiter
from app.services.yf_client import MarketDataUnavailable, TickerNotFound

app = FastAPI(
    title=APP_NAME,
    description="AI-powered Stock Prediction & Decision Support System",
    version="1.0.0",
    debug=DEBUG
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.exception_handler(TickerNotFound)
async def ticker_not_found(request: Request, exc: TickerNotFound):
    return JSONResponse(status_code=404, content={
        "code": "ticker_not_found", "detail": f"No quote found for '{exc}'."
    })


@app.exception_handler(MarketDataUnavailable)
async def market_unavailable(request: Request, exc: MarketDataUnavailable):
    return JSONResponse(status_code=503, headers={"Retry-After": "5"}, content={
        "code": "market_unavailable", "detail": "Market data is temporarily unavailable. Please retry."
    })


# Allow React frontend to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://alphasignal-tau.vercel.app",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(stock.router)
app.include_router(prediction.router)
app.include_router(sentiment.router)
app.include_router(backtest.router)

@app.get("/")
def root(request: Request):
    return {
        "app": APP_NAME,
        "status": "AlphaSignal is running 🚀",
        "version": "1.0.0"
    }

@app.get("/health")
def health(request: Request):
    return {"status": "healthy"}
