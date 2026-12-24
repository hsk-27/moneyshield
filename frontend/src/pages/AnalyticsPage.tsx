import { Database } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { RiskBadge } from "../components/RiskBadge";
import type { DeepAnalytics } from "../types";
import { formatCurrency } from "../utils/format";

export function AnalyticsPage({ refreshSignal }: { refreshSignal: number }) {
  const [data, setData] = useState<DeepAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .analyticsDeep()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load SQL analytics."));
  }, [refreshSignal]);

  if (error) {
    return <div className="panel p-6 text-sm text-rose-400">{error}</div>;
  }
  if (!data) {
    return <div className="flex h-64 items-center justify-center text-sm text-slate-400">Running PostgreSQL CTE & window analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-white">SQL Analytics (CTEs & Window Functions)</h2>
        <p className="mt-1 text-sm text-slate-400">
          Executed directly in PostgreSQL using Common Table Expressions, rolling windows, LAG, RANK, DENSE_RANK, and NTILE
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.sqlTechniques.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 font-mono text-[10px] text-cyan-300"
            >
              <Database className="h-3 w-3" /> {t}
            </span>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="panel p-5">
          <h3 className="text-sm font-semibold text-white">Risk Score Histogram (10-pt Bins)</h3>
          <p className="mb-4 text-xs text-slate-400">CTE FLOOR(risk_score / 10) * 10 distribution</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.scoreHistogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="range" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {data.scoreHistogram.map((b) => (
                    <Cell
                      key={b.range}
                      fill={
                        b.bucketStart >= 80
                          ? "#f43f5e"
                          : b.bucketStart >= 70
                            ? "#f97316"
                            : b.bucketStart >= 40
                              ? "#f59e0b"
                              : "#10b981"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel p-5">
          <h3 className="text-sm font-semibold text-white">Hourly Transaction Risk Profile</h3>
          <p className="mb-4 text-xs text-slate-400">Average risk score by UTC hour of day</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.hourlyPattern}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                />
                <Line type="monotone" dataKey="avgRisk" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Z-Score Outliers Table */}
      <div className="panel overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">Statistical Amount Z-Score Outliers (SQL CTE + NTILE(4))</h3>
          <p className="text-xs text-slate-400">Computed against global sample mean & standard deviation inside PostgreSQL</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Z-Score</th>
                <th className="px-4 py-2.5">Quartile</th>
                <th className="px-4 py-2.5">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {data.zscoreOutliers.map((row) => (
                <tr key={row.reference} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-mono text-cyan-300">{row.reference}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {row.fromCode} → {row.toCode} ({row.destinationCountry})
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-white tabular-nums">
                    {formatCurrency(row.amount)}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${row.zScore >= 3 ? "text-rose-400" : row.zScore >= 2 ? "text-amber-400" : "text-slate-300"}`}>
                    {row.zScore > 0 ? `+${row.zScore.toFixed(2)}σ` : `${row.zScore.toFixed(2)}σ`}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-400">Q{row.amountQuartile}</td>
                  <td className="px-4 py-2.5">
                    <RiskBadge level={row.riskLevel} score={row.riskScore} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Velocity Bursts & Destination Leaderboard */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="panel overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">1-Hour Velocity Bursts</h3>
            <p className="text-xs text-slate-400">SQL RANGE BETWEEN INTERVAL &apos;1 hour&apos; PRECEDING + LAG()</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Ref / Account</th>
                  <th className="px-4 py-2 text-right">Txns/1h</th>
                  <th className="px-4 py-2 text-right">Vol/1h</th>
                  <th className="px-4 py-2 text-right">Gap (min)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.velocityBursts.map((b) => (
                  <tr key={b.reference} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-cyan-300">{b.reference}</p>
                      <p className="text-[10px] text-slate-500">
                        {b.fromCode} · {b.fromHolder}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-orange-300">{b.txnsInPrev1h}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200">{formatCurrency(b.amountInPrev1h)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-400">{b.minutesSincePrev.toFixed(1)}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">Destination Corridor Risk Leaderboard</h3>
            <p className="text-xs text-slate-400">SQL DENSE_RANK() OVER (ORDER BY avg_risk DESC)</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Rank</th>
                  <th className="px-4 py-2">Country</th>
                  <th className="px-4 py-2 text-right">Volume</th>
                  <th className="px-4 py-2 text-right">Avg Risk</th>
                  <th className="px-4 py-2 text-right">Flagged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.destinationLeaderboard.map((d) => (
                  <tr key={d.country} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-mono text-slate-400">#{d.riskRank}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-white">{d.country}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200">{formatCurrency(d.totalVolume)}</td>
                    <td className={`px-4 py-2.5 text-right font-mono font-semibold ${d.avgRisk >= 60 ? "text-rose-400" : d.avgRisk >= 40 ? "text-amber-400" : "text-emerald-400"}`}>
                      {d.avgRisk.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300">
                      {d.flaggedCount}/{d.txCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
