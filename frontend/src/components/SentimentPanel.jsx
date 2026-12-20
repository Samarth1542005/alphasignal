import { useState, useEffect } from "react";
import { getSentiment } from "../api/stockApi";
import { ExternalLink, Newspaper, Radio } from "lucide-react";

const scorerNames = {
  finbert: "FinBERT",
  keyword: "Keyword fallback",
  mixed: "FinBERT + keyword fallback",
  none: "No coverage",
};

const SentimentBadge = ({ sentiment }) => {
  const config = {
    positive: "bg-emerald-400/10 text-emerald-400 border-emerald-400/20",
    negative: "bg-red-400/10 text-red-400 border-red-400/20",
    neutral: "bg-amber-400/10 text-amber-400 border-amber-400/20",
  };
  
  return (
    <span className={`text-xs px-2 py-0.5 rounded border capitalize ${config[sentiment] || config.neutral}`}>
      {sentiment}
    </span>
  );
};

const SentimentPanel = ({ ticker }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!ticker) return;
    
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      setData(null);
      try {
        const result = await getSentiment(ticker);
        setData(result);
      } catch {
        setError("Failed to load news sentiment.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchData();
  }, [ticker]);

  const overallConfig = {
    positive: { color: "text-emerald-400", label: "Positive coverage" },
    negative: { color: "text-red-400", label: "Negative coverage" },
    neutral: { color: "text-amber-400", label: "Neutral coverage" },
  };

  return (
    <div className="panel-shell p-5 md:p-6">
      {/* Header */}
      <div className="panel-heading">
        <div>
          <p className="eyebrow flex items-center gap-2 mb-2"><Newspaper size={13} /> Market narrative</p>
          <h2 className="panel-title">News sentiment</h2>
          <p className="panel-subtitle">Headline tone over the past week. Newer stories carry more weight.</p>
        </div>
        <span className="status-pill text-blue-300 border-blue-300/20"><Radio size={12} aria-hidden="true" />
          {loading ? "Analyzing…" : scorerNames[data?.scorer] ?? "Scorer unavailable"}
        </span>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Analyzing news for {ticker}...</p>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-center py-16">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {/* Data Render */}
      {!loading && !error && data && (
        <div>
          {data.headline_count === 0 ? (
            <div className="flex items-center justify-center py-16">
              <p className="text-gray-500 text-sm">{data.message || "No relevant news found."}</p>
            </div>
          ) : (
            <div>
              {(data.scorer === "keyword" || data.scorer === "mixed") && (
                <p className="text-amber-300 text-sm mb-3" role="status">
                  FinBERT was unavailable for some or all stories. Keyword scores may miss context.
                </p>
              )}
              {/* Summary Card */}
              <div className="metric-tile p-5 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="eyebrow mb-1">Overall sentiment</p>
                    <p className={`text-2xl font-bold ${overallConfig[data.overall_sentiment]?.color}`}>
                      {overallConfig[data.overall_sentiment]?.label}
                    </p>
                    <p className="text-gray-500 text-xs mt-1">{data.headline_count} {data.headline_count === 1 ? "headline" : "headlines"}{data.headline_count < 3 ? " · Limited coverage" : ""}</p>
                  </div>
                  <SentimentBadge sentiment={data.overall_sentiment} />
                </div>
                
                {/* Progress Bar */}
                <div className="flex gap-1 mb-2 h-2 overflow-hidden rounded-full">
                  <div className="h-full bg-emerald-400" style={{ width: `${data.positive_pct}%` }} />
                  <div className="h-full bg-amber-400" style={{ width: `${data.neutral_pct}%` }} />
                  <div className="h-full bg-red-400" style={{ width: `${data.negative_pct}%` }} />
                </div>

                <div className="flex gap-6 mt-3">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-gray-400 text-xs">Pos {data.positive_pct}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="text-gray-400 text-xs">Neu {data.neutral_pct}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-red-400" />
                    <span className="text-gray-400 text-xs">Neg {data.negative_pct}%</span>
                  </div>
                </div>
              </div>

              {/* Headlines List */}
              <div className="flex flex-col gap-3">
                {data.headlines.map((h, i) => (
                  <a
                    key={h.url || i}
                    href={h.url || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="metric-tile p-4 block"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-gray-300 text-sm leading-relaxed flex-1 font-medium">{h.title}</p>
                      <SentimentBadge sentiment={h.sentiment} />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-3">
                      <span className="text-white/60 text-xs">{h.source}</span>
                      <span className="text-gray-800 text-xs">•</span>
                      <span className="text-white/60 text-xs">
                        {new Date(h.published_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                      <span className="text-gray-800 text-xs">•</span>
                      <span className="text-white/45 text-xs bg-white/5 px-1.5 py-0.5 rounded flex items-center gap-1">
                        {scorerNames[h.scorer] ?? "Unknown scorer"}
                        {h.scorer === "finbert" && h.score != null && ` · ${(h.score * 100).toFixed(0)}% label confidence`}
                        <ExternalLink size={10} />
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SentimentPanel;