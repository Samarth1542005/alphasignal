"""Append first observations locally, without storing article text or user data."""
import hashlib
import sqlite3
from contextlib import closing
from pathlib import Path

ARCHIVE = Path(__file__).resolve().parents[1] / "cache" / "sentiment.sqlite3"


def record_observations(ticker, headlines, observed_at):
    ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(ARCHIVE, timeout=2)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS observations (
            ticker TEXT, article_id TEXT, scorer TEXT, published_at TEXT,
            observed_at TEXT, source TEXT, label TEXT, sentiment REAL, confidence REAL,
            PRIMARY KEY(ticker, article_id, scorer))""")
        for item in headlines:
            key = item["title"].casefold().strip() + "|" + item["published_at"]
            db.execute("""INSERT OR IGNORE INTO observations
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""", (
                ticker, hashlib.sha256(key.encode()).hexdigest(), item["scorer"],
                item["published_at"], observed_at, item["source"], item["sentiment"],
                item["weighted_score"], item["score"],
            ))
