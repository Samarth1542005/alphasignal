import { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Crosshair, Gauge } from "lucide-react";

const CustomTooltip = ({ active, payload, label, currency }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#13131a] border border-[#2a2a3a] rounded-lg px-3 py-2">
        <p className="text-gray-400 text-xs mb-1">{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }} className="text-xs font-medium">
            {p.name}: {new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2 }).format(p.value)}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const BacktestPanel = ({ ticker, currency = "USD", results, error }) => {
  const [horizon, setHorizon] = useState(1);
  const data = results?.horizons.find(row => row.session === horizon);
  const loading = !results && !error;

  const formatDate = (dateStr) => {
    const date = new Date(dateStr + "T00:00:00");
    return date.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  };

  const chartData = data?.data_points.map((p) => ({
    date: formatDate(p.date),
    Actual: p.actual,
    Forecast: p.predicted,
    Baseline: p.reference_price,
  }));

  const allPrices = data?.data_points.flatMap((p) => [p.actual, p.predicted, p.reference_price]) || [];
  const minPrice = allPrices.length ? Math.min(...allPrices) * 0.999 : 0;
  const maxPrice = allPrices.length ? Math.max(...allPrices) * 1.001 : 0;

  const delta = data && data.baseline_mape - data.mape;
  const comparison = Math.abs(delta) < 0.01
    ? "Similar to last close"
    : delta > 0 ? "Lower error than last close" : "Higher error than last close";

  return (
    <div className="panel-shell p-5 md:p-6">
      <div className="panel-heading">
        <div>
          <p className="eyebrow flex items-center gap-2 mb-2"><Crosshair size={13} /> Walk-forward validation</p>
          <h2 className="panel-title">Forecast accuracy</h2>
          <p className="panel-subtitle">Each forecast uses only data available at its starting close.</p>
        </div>
        {data && (
          <span className="status-pill text-violet-200 border-violet-400/30">
            <Gauge size={12} /> {comparison}
          </span>
        )}
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Running backtest for {ticker}...</p>
          <p className="text-gray-600 text-xs">Comparing predicted vs actual prices</p>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-center py-16">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {!loading && !error && data && (
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-4" role="group" aria-label="Forecast horizon">
            <span className="text-white/60 text-sm mr-1">Sessions ahead</span>
            {results.horizons.map(row => (
              <button key={row.session} type="button" onClick={() => setHorizon(row.session)}
                aria-pressed={horizon === row.session}
                className={`rounded-md px-3 py-1.5 text-xs ${horizon === row.session
                  ? "bg-violet-300 text-[#1a0533]" : "bg-white/5 text-white/70 hover:bg-white/10"}`}>
                {row.session}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4" aria-live="polite">
            {[
              { label: "Price error", value: `${data.mape.toFixed(2)}%`, desc: "Mean absolute percentage error", color: "text-emerald-400" },
              { label: "Baseline error", value: `${data.baseline_mape.toFixed(2)}%`, desc: "If the price stayed at its starting close", color: "text-violet-300" },
              { label: "Within 2%", value: `${data.within_2pct}%`, desc: "Forecasts within 2% of the actual close", color: "text-blue-400" },
              { label: "Direction", value: `${data.directional_accuracy}%`, desc: `${data.correct_direction} of ${data.count} forecasts correct`, color: "text-amber-400" },
            ].map((m, i) => (
              <div key={i} className="metric-tile p-4">
                <p className="eyebrow mb-1">{m.label}</p>
                <p className={`text-2xl font-bold ${m.color}`}>{m.value}</p>
                <p className="text-white/55 text-xs mt-1">{m.desc}</p>
              </div>
            ))}
          </div>

          <p className="text-white/55 text-xs mb-4 leading-5">
            {data.count} forecasts for {data.data_points[0].date} through {data.data_points.at(-1).date}.
            {" "}Direction compares both prices with the starting close. Flat moves receive no credit.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e1e2e" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#6b7280", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  interval={12}
                />
                <YAxis
                  domain={[minPrice, maxPrice]}
                  tick={{ fill: "#6b7280", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(v)}
                  width={80}
                />
                <Tooltip content={<CustomTooltip currency={currency} />} />
                <Line dataKey="Baseline" stroke="#c4b5fd" strokeDasharray="3 5" dot={false} strokeWidth={1.5} />
                <Line
                  type="monotone"
                  dataKey="Actual"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="Forecast"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 justify-center">
            <div className="flex items-center gap-2">
              <div className="w-6 h-0.5 bg-blue-400" />
              <span className="text-gray-500 text-xs">Actual Price</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-0.5 border-t-2 border-dashed border-emerald-400" />
              <span className="text-gray-500 text-xs">Forecast</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-0.5 border-t-2 border-dotted border-violet-300" />
              <span className="text-gray-500 text-xs">Starting close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BacktestPanel;