from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import APP_NAME, DEBUG
from app.routers import stock, prediction, sentiment, backtest
from app.limiter import limiter

app = FastAPI(
    title=APP_NAME,
    description="AI-powered Stock Prediction & Decision Support System",
    version="1.0.0",
    debug=DEBUG
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Allow React frontend to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://alphasignal.vercel.app"],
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