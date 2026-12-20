import { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { getPrediction } from "../api/stockApi";
import { BrainCircuit, Sparkles } from "lucide-react";

const CustomTooltip = ({ active, payload, label, currency }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#13131a] border border-[#2a2a3a] rounded-lg px-3 py-2">
        <p className="text-gray-400 text-xs mb-1">{label}</p>
        <p className="text-emerald-400 font-semibold text-sm">
          {new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2 }).format(payload[0].value)}
        </p>
      </div>
    );
  }
  return null;
};

const PredictionPanel = ({ ticker, currency = "USD", horizons }) => {
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!ticker) return;
    const fetchPredictions = async () => {
      setLoading(true);
      setError(null);
      setPredictions([]);
      try {
        const data = await getPrediction(ticker);
        setPredictions(data.predictions);
      } catch (err) {
        setError(err.response?.status === 400 ? err.response.data.detail : "Failed to load predictions. Please try again.");
      } finally {
        setLoading(false);
      }
    };
    fetchPredictions();
  }, [ticker]);

  const formatDate = (dateStr) => {
    const date = new Date(dateStr + "T00:00:00");
    return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  };

  const start = predictions[0];
  const chartData = predictions.map(p => ({
    date: formatDate(p.date),
    price: p.predicted_price,
  }));
  if (start?.as_of) chartData.unshift({ date: formatDate(start.as_of), price: start.reference_price });
  const prices = chartData.map(p => p.price);
  const minPrice = prices.length ? Math.min(...prices) * 0.99 : 0;
  const maxPrice = prices.length ? Math.max(...prices) * 1.01 : 0;

  return (
    <div className="panel-shell p-5 md:p-6">
      <div className="panel-heading">
        <div>
          <p className="eyebrow flex items-center gap-2 mb-2"><BrainCircuit size={13} /> Forward view</p>
          <h2 className="panel-title">7-session price forecast</h2>
          <p className="panel-subtitle">Each forecast starts from the same closing price. Dates are estimates and may shift for holidays.</p>
        </div>
        <span className="status-pill text-violet-200 border-violet-400/30"><Sparkles size={12} /> Direct forecasts
        </span>
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Estimating prices for {ticker}...</p>

        </div>
      )}

      {error && (
        <div className="flex items-center justify-center py-16">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {!loading && !error && predictions.length > 0 && (
        <>
          {start.as_of && <p className="text-white/65 text-sm mb-4">
            Starting close on {start.as_of} · {new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(start.reference_price)}
          </p>}
          <div className="h-48 mb-6">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="predGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#6b7280", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[minPrice, maxPrice]}
                  tick={{ fill: "#6b7280", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(v)}
                  width={80}
                />
                <Tooltip content={<CustomTooltip currency={currency} />} />
                <Area
                  type="linear"
                  dataKey="price"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#predGradient)"
                  dot={{ fill: "#10b981", strokeWidth: 0, r: 4 }}
                  activeDot={{ r: 6, fill: "#10b981" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="border border-white/10 rounded-xl overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left text-white/35 font-medium px-4 py-3 text-[10px] uppercase tracking-wider">Est. date</th>
                  <th className="text-right text-white/35 font-medium px-4 py-3 text-[10px] uppercase tracking-wider">Predicted price</th>
                  <th className="text-right text-white/35 font-medium px-4 py-3 text-[10px] uppercase tracking-wider">From close</th>
                  <th className="text-right text-white/50 font-medium px-4 py-3 text-[10px] uppercase tracking-wider">Avg. past error</th>
                </tr>
              </thead>
              <tbody>
                {predictions.map(p => {
                  const pastError = horizons?.find(row => row.session === p.session)?.mape;
                  const change = p.predicted_price - p.reference_price;
                  const changePct = (change / p.reference_price * 100).toFixed(2);
                  const isPositive = change > 0;
                  return (
                    <tr
                      key={p.date}
                      className="last:border-0"
                    >
                      <td className="px-4 py-3 text-gray-300">
                        {new Date(p.date + "T00:00:00").toLocaleDateString("en-IN", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3 text-right text-white font-medium">
                        {new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2 }).format(p.predicted_price)}
                      </td>
                      <td className={`px-4 py-3 text-right font-medium ${!change ? "text-white/60" : isPositive ? "text-emerald-400" : "text-red-400"}`}>
                        {!p.reference_price ? "—" : `${isPositive ? "+" : ""}${changePct}%`}
                      </td>
                      <td className="px-4 py-3 text-right text-white/70">
                        {pastError == null ? "—" : `${pastError.toFixed(2)}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {horizons && (
            <p className="mt-3 text-xs text-white/55">
              Past error is the average absolute percentage error for that many sessions ahead.
              Small forecast changes can be much smaller than the typical error.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default PredictionPanel;