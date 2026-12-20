"""Company-specific news with explicit scoring provenance and first-seen times."""
from __future__ import annotations

import os
import re
import sqlite3
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from app.services.sentiment_history import record_observations
from app.services.yf_client import fetch_info
import logging
import urllib.request
import urllib.parse
import json
import xml.etree.ElementTree as ET
from functools import lru_cache
from typing import List, Tuple

import numpy as np

logger = logging.getLogger(__name__)
_inference = threading.Lock()
_news_pool = ThreadPoolExecutor(max_workers=6, thread_name_prefix="news")



# ── Lazy-load FinBERT ───────────────────────────────────────────────────────────
@lru_cache(maxsize=1)
def _get_finbert():
    from transformers import pipeline
    return pipeline(
        "text-classification",
        model="ProsusAI/finbert",
        tokenizer="ProsusAI/finbert",
        device=-1,
        top_k=None,
        truncation=True,
        max_length=512,
    )

LABEL_MAP = {"positive": 1.0, "negative": -1.0, "neutral": 0.0}

_POSITIVE_TERMS = {
    "beat", "beats", "bullish", "growth", "gains", "gain",
    "profit", "profits", "surge", "surges", "strong", "upgrade", "upgraded",
    "positive", "record", "outperform", "outperforms", "rally", "rallies",
}
_NEGATIVE_TERMS = {
    "bearish", "fall", "falls", "loss", "losses", "decline", "declines",
    "drop", "drops", "weak", "downgrade", "downgraded", "negative", "miss",
    "misses", "underperform", "crash", "cuts", "cut", "warning",
}


# ── Score a single headline → (weighted_score, label, confidence) ───────────────
def _decode(result) -> Tuple[float, str, float]:
    normalized = [
        {"label": str(item["label"]).lower(), "score": float(item["score"])}
        for item in result
        if str(item.get("label", "")).lower() in LABEL_MAP
    ]
    if not normalized:
        raise ValueError("FinBERT returned no recognized sentiment labels")
    weighted = sum(LABEL_MAP[r["label"]] * r["score"] for r in normalized)
    top      = max(normalized, key=lambda r: r["score"])
    return weighted, top["label"], round(top["score"], 4)


def _fallback_score(text: str) -> Tuple[float, str, float]:
    """Keep sentiment usable when the optional FinBERT model is unavailable."""
    words = set(re.findall(r"[a-z]+", text.lower()))
    positive = len(words & _POSITIVE_TERMS)
    negative = len(words & _NEGATIVE_TERMS)
    if positive == negative:
        return 0.0, "neutral", 0.5
    label = "positive" if positive > negative else "negative"
    confidence = min(0.55 + abs(positive - negative) * 0.08, 0.9)
    return LABEL_MAP[label] * confidence, label, round(confidence, 4)


# ── Fetchers ────────────────────────────────────────────────────────────────────
def _fetch_newsapi(ticker: str, company_name: str = "") -> List[dict]:
    api_key = os.getenv("NEWS_API_KEY", "")
    if not api_key:
        return []
    query = urllib.parse.quote(_query(ticker, company_name))
    url   = (
        f"https://newsapi.org/v2/everything"
        f"?q={query}&language=en&sortBy=publishedAt&pageSize=10"
    )
    try:
        req = urllib.request.Request(url, headers={"X-Api-Key": api_key})
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read())
            return [
                {
                    "title":        a.get("title", ""),
                    "url":          a.get("url", ""),
                    "source":       a.get("source", {}).get("name", "NewsAPI"),
                    "published_at": a.get("publishedAt", ""),
                }
                for a in data.get("articles", []) if a.get("title")
            ]
    except Exception as e:
        logger.warning("NewsAPI failed for %s: %s", ticker, e)
        return []


def _terms(ticker, company_name):
    # "Reliance" alone matches several unrelated listed companies.
    if ticker in ("RELIANCE.NS", "RELIANCE.BO"):
        return ["Reliance Industries", "RIL", "RELIANCE.NS"]

    symbol = ticker.split(".")[0]
    name = re.sub(r"(?i)(?:,? (?:limited|ltd|inc|corp|corporation)\.?)+$", "", company_name)
    terms = [name] if name else []
    if len(symbol) >= 3 or not terms:
        terms.append(symbol)
    return list(dict.fromkeys(terms))


def _query(ticker, company_name):
    return " OR ".join(f'"{term}"' for term in _terms(ticker, company_name))


def _fetch_rss(ticker, company_name="", *, regional=False):
    region = "IN" if ticker.endswith((".NS", ".BO")) else "US"
    if regional:
        params = urllib.parse.urlencode({
            "q": f"({_query(ticker, company_name)}) (stock OR shares OR earnings) when:7d",
            "hl": "en-" + region, "gl": region, "ceid": region + ":en",
        })
        url = "https://news.google.com/rss/search?" + params
    else:
        params = urllib.parse.urlencode({"s": ticker, "region": region, "lang": "en-" + region})
        url = "https://feeds.finance.yahoo.com/rss/2.0/headline?" + params
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "AlphaSignal/1.0"})
        with urllib.request.urlopen(req, timeout=5) as resp:
            items = ET.fromstring(resp.read()).findall(".//item")
        articles = []
        for item in items[:25]:
            source = item.findtext("source") or ("Google News" if regional else "Yahoo Finance")
            title = (item.findtext("title") or "").removesuffix(" - " + source)
            articles.append({"title": title, "url": item.findtext("link") or "",
                             "source": source, "published_at": item.findtext("pubDate") or ""})
        return articles
    except Exception as exc:
        logger.warning("News feed unavailable for %s: %s", ticker, exc)
        return []


def _fetch_finnhub(ticker: str) -> List[dict]:
    api_key = os.getenv("FINNHUB_KEY", "")
    if not api_key:
        return []
    from datetime import date
    today = date.today().strftime("%Y-%m-%d")
    week  = (date.today() - timedelta(days=7)).strftime("%Y-%m-%d")
    url   = (
        f"https://finnhub.io/api/v1/company-news"
        f"?symbol={urllib.parse.quote(ticker)}&from={week}&to={today}"
    )
    try:
        req = urllib.request.Request(url, headers={"X-Finnhub-Token": api_key})
        with urllib.request.urlopen(req, timeout=5) as resp:
            return [
                {
                    "title":        a.get("headline", ""),
                    "url":          a.get("url", ""),
                    "source":       a.get("source", "Finnhub"),
                    "published_at": str(a.get("datetime", "")),
                }
                for a in json.loads(resp.read())[:15] if a.get("headline")
            ]
    except Exception as e:
        logger.warning("Finnhub failed for %s: %s", ticker, e)
        return []


def _publication(value):
    try:
        if str(value).isdigit():
            return datetime.fromtimestamp(int(value), timezone.utc)
        try:
            stamp = datetime.fromisoformat(value)
        except ValueError:
            stamp = parsedate_to_datetime(value)
        if stamp.tzinfo:
            return stamp.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError, OSError):
        pass
    return None


def _select(articles, ticker, company_name, now):
    terms = _terms(ticker, company_name)
    match = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, terms)) + r")(?!\w)", re.I)
    eligible = {}
    for item in articles:
        title = (item.get("title") or "").strip()
        if re.search(r"\b(deals?|coupon|promo code|flash sale|off today)\b", title, re.I):
            continue
        if re.search(r"share price(?:$| - live)", title, re.I):
            continue
        if not match.search(title):
            continue
        published = _publication(item.get("published_at"))
        if not published or not now - timedelta(days=7) <= published <= now:
            continue
        key = re.sub(r"\W+", " ", title.casefold()).strip()
        if key and key not in eligible:
            url = item.get("url") or ""
            eligible[key] = dict(item, title=title, published_at=published.isoformat(),
                                 url=url if url.startswith(("https://", "http://")) else "")
    return sorted(eligible.values(), key=lambda item: item["published_at"], reverse=True)[:15]


def _score_articles(articles):
    # One model load and one batched call. Never retry a broken import per headline.
    try:
        with _inference:
            batch = _get_finbert()([a["title"] for a in articles], batch_size=8)
        if len(batch) != len(articles):
            raise ValueError("Incomplete response")
    except Exception as exc:
        logger.warning("FinBERT unavailable, using keyword scoring: %s", exc)
        batch = [None] * len(articles)

    scored = []
    for article, raw in zip(articles, batch):
        try:
            weighted, label, confidence = _decode(raw or [])
            engine = "finbert"
        except (ValueError, TypeError, AttributeError, KeyError):
            weighted, label, _ = _fallback_score(article["title"])
            engine, confidence = "keyword", None
        scored.append(dict(article, scorer=engine, sentiment=label,
                           weighted_score=round(weighted, 4), score=confidence))
    return scored


def get_sentiment_score(ticker: str, company_name: str = "") -> dict:
    if not company_name:
        info = fetch_info(ticker)
        company_name = info.get("longName") or info.get("shortName") or ""
    news = _news_pool.submit(_fetch_newsapi, ticker, company_name)
    yahoo = _news_pool.submit(_fetch_rss, ticker)
    articles = news.result() + yahoo.result()
    selected = _select(articles, ticker, company_name, datetime.now(timezone.utc))
    if len(selected) < 5:
        regional = _news_pool.submit(_fetch_rss, ticker, company_name, regional=True)
        if not ticker.endswith((".NS", ".BO")):
            articles.extend(_fetch_finnhub(ticker))
        articles.extend(regional.result())
        selected = _select(articles, ticker, company_name, datetime.now(timezone.utc))
    if not selected:
        return {"ticker": ticker, "headline_count": 0, "overall_sentiment": None,
                "positive_pct": 0, "negative_pct": 0, "neutral_pct": 0, "score": None,
                "scorer": "none", "source": "none", "headlines": [],
                "message": "No recent matching headlines available. Sentiment is unknown."}

    scored = _score_articles(selected)
    observed = datetime.now(timezone.utc)
    try:
        record_observations(ticker, scored, observed.isoformat())
    except (sqlite3.Error, OSError) as exc:
        logger.warning("Could not store sentiment observations: %s", exc)

    engines = {a["scorer"] for a in scored}
    # Three-day half-life. Percentages below remain raw counts.
    ages = [(observed - datetime.fromisoformat(a["published_at"])).total_seconds() for a in scored]
    score = float(np.average([a["weighted_score"] for a in scored],
                             weights=np.exp2(-np.array(ages) / (3 * 86400))))
    label = "positive" if score >= 0.15 else "negative" if score <= -0.15 else "neutral"
    return {
        "ticker": ticker, "headline_count": len(scored), "observed_at": observed.isoformat(),
        "overall_sentiment": label, "score": round(score, 4),
        "scorer": next(iter(engines)) if len(engines) == 1 else "mixed",
        "source": "+".join(sorted({a["source"] for a in scored})),
        "headlines": scored,
        **{f"{name}_pct": round(100 * sum(a["sentiment"] == name for a in scored) / len(scored))
           for name in LABEL_MAP},
    }
