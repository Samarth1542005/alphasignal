import sqlite3
import tempfile
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from app.services import sentiment as news, sentiment_history as history


def headline(title, days=0):
    stamp = datetime.now(timezone.utc) - timedelta(days=days, minutes=5)
    return dict(title=title, published_at=stamp.isoformat(), url="https://example.com", source="test")


class SentimentTests(TestCase):
    def setUp(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(history, "ARCHIVE", Path(folder) / "test.sqlite"))
        self.api = self.enterContext(patch.object(news, "_fetch_newsapi", return_value=[]))
        self.enterContext(patch.object(news, "_fetch_rss", return_value=[]))
        self.enterContext(patch.object(news, "_fetch_finnhub", return_value=[]))
        self.model = self.enterContext(patch.object(news, "_get_finbert"))

    def test_no_coverage_is_distinct_from_neutral(self):
        result = news.get_sentiment_score("ITC.NS", "ITC")
        self.assertEqual(result["scorer"], "none")
        self.assertIsNone(result["overall_sentiment"])
        self.model.assert_not_called()

    def test_keyword_fallback_keeps_one_headline_without_fabricated_confidence(self):
        self.api.return_value = [headline("Tata Consultancy Services reports strong growth")]
        self.model.side_effect = ImportError("No torch")
        result = news.get_sentiment_score("TCS.NS", "Tata Consultancy Services Limited")
        self.assertEqual(result["scorer"], "keyword")
        self.assertEqual(result["overall_sentiment"], "positive")
        self.assertIsNone(result["headlines"][0]["score"])

    def test_relevance_freshness_and_first_seen(self):
        good = headline("Reliance Industries announces quarterly results")
        self.api.return_value = [good, good, headline("Reliance Infrastructure results"),
                                 headline("RIL loses lawsuit", 8), headline("RIL earnings", -1)]
        self.model.return_value.return_value = [[{"label": "positive", "score": 0.8},
                                                 {"label": "negative", "score": 0.2}]]
        first = news.get_sentiment_score("RELIANCE.NS", "Reliance Industries Limited")
        news.get_sentiment_score("RELIANCE.NS", "Reliance Industries Limited")
        self.assertEqual(first["headline_count"], 1)
        self.assertEqual(first["scorer"], "finbert")
        self.assertEqual(first["score"], 0.6)
        db = sqlite3.connect(history.ARCHIVE)
        self.addCleanup(db.close)
        self.assertEqual(db.execute("SELECT observed_at, published_at FROM observations").fetchall(),
                         [(first["observed_at"], good["published_at"])])

    def test_mixed_scoring_and_freshness_weighting(self):
        self.api.return_value = [headline("AAPL sales fall", 6), headline("Apple profits up")]
        self.model.return_value.return_value = [[{"label": "positive", "score": 0.7}], []]
        result = news.get_sentiment_score("AAPL", "Apple Inc.")
        self.assertEqual(result["scorer"], "mixed")
        self.assertEqual(result["positive_pct"], 50)
        self.assertEqual(result["overall_sentiment"], "positive")
        self.assertEqual(result["headlines"][1]["scorer"], "keyword")
        self.assertEqual(news._publication("1720000000").tzinfo, timezone.utc)
