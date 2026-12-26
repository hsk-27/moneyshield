import { Database } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { SkeletonLine } from "../components/Skeleton";
import { ErrorBanner, PageHeader } from "../components/ui";
import type { DeepAnalytics } from "../types";
import { formatCurrency } from "../utils/format";
import { useChartPalette } from "../utils/theme";

export function AnalyticsPage({
  refreshSignal,
  onInspectTransaction,
}: {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
}) {
  const palette = useChartPalette();
  const [data, setData] = useState<DeepAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyticsDeep();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to execute SQL analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  if (error && !data) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="SQL Analytics"
          description="PostgreSQL Common Table Expressions and window-function analytics executed directly against the ledger."
        />
        <ErrorBanner message={error} onRetry={() => void load()} />
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading SQL analytics">
        <div className="space-y-2">
          <SkeletonLine className="h-7 w-52" />
          <SkeletonLine className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="ms-surface p-5"><SkeletonLine className="h-[260px] w-full" /></div>
          <div className="ms-surface p-5"><SkeletonLine className="h-[260px] w-full" /></div>
        </div>
        <div className="ms-surface p-5"><SkeletonLine className="h-[220px] w-full" /></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="SQL Analytics"
        description="Executed directly in PostgreSQL using Common Table Expressions, rolling windows, LAG, RANK, DENSE_RANK, and NTILE."
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {/* Technique Reference Strip */}
      <div className="flex flex-wrap gap-2">
        {data.sqlTechniques.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-medium"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Database className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} aria-hidden="true" />
            {t}
          </span>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="ms-surface p-5">
          <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
            Risk Score Histogram (10-pt Bins)
          </h2>
          <p className="mb-4 mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
            CTE FLOOR(risk_score / 10) * 10 distribution across all scored transfers
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.scoreHistogram} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="range"
                  interval={0}
                  stroke={palette.axis}
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: palette.grid }}
                />
                <YAxis stroke={palette.axis} fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip formatter={(value: number) => [value, "Transactions"]} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {data.scoreHistogram.map((b) => (
                    <Cell
                      key={b.range}
                      fill={
                        b.bucketStart >= 80
                          ? palette.risk.CRITICAL
                          : b.bucketStart >= 70
                            ? palette.risk.HIGH
                            : b.bucketStart >= 40
                              ? palette.risk.MEDIUM
                              : palette.risk.LOW
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ms-surface p-5">
          <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
            Hourly Transaction Risk Profile
          </h2>
          <p className="mb-4 mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
            Average composite risk score by UTC hour of day
          </p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.hourlyPattern} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={palette.axis}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: palette.grid }}
                />
                <YAxis stroke={palette.axis} fontSize={11} domain={[0, 100]} tickLine={false} axisLine={false} />
                <Tooltip formatter={(value: number) => [value.toFixed(1), "Avg Risk"]} />
                <Line
                  type="monotone"
                  dataKey="avgRisk"
                  stroke={palette.hourlyLine}
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: palette.hourlyLine }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Z-Score Outliers */}
      <section className="ms-surface overflow-hidden">
        <div className="border-b px-5 py-3.5" style={{ borderColor: "var(--border-subtle)" }}>
          <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
            Statistical Amount Z-Score Outliers
          </h2>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            SQL CTE + NTILE(4) computed against global sample mean and standard deviation
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="ms-table">
            <thead>
              <tr>
                <th scope="col">Reference</th>
                <th scope="col">Route</th>
                <th scope="col" className="text-right">Amount</th>
                <th scope="col" className="text-right">Z-Score</th>
                <th scope="col">Quartile</th>
                <th scope="col">Risk</th>
              </tr>
            </thead>
            <tbody>
              {data.zscoreOutliers.map((row) => (
                <tr key={row.reference} className="ms-table-row-interactive">
                  <td>
                    <button
                      type="button"
                      onClick={() => onInspectTransaction(row.reference)}
                      className="font-mono text-xs font-semibold underline-offset-2 hover:underline"
                      style={{ color: "var(--accent)" }}
                    >
                      {row.reference}
                    </button>
                  </td>
                  <td className="font-mono text-xs whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>
                    {row.fromCode} → {row.toCode} ({row.destinationCountry})
                  </td>
                  <td className="text-right font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {formatCurrency(row.amount)}
                  </td>
                  <td
                    className="text-right font-mono font-semibold tabular-nums"
                    style={{
                      color:
                        row.zScore >= 3
                          ? "var(--risk-critical)"
                          : row.zScore >= 2
                            ? "var(--risk-medium)"
                            : "var(--text-secondary)",
                    }}
                  >
                    {row.zScore > 0 ? `+${row.zScore.toFixed(2)}σ` : `${row.zScore.toFixed(2)}σ`}
                  </td>
                  <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                    Q{row.amountQuartile}
                  </td>
                  <td>
                    <RiskBadge level={row.riskLevel} score={row.riskScore} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Pair */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="ms-surface overflow-hidden">
          <div className="border-b px-5 py-3.5" style={{ borderColor: "var(--border-subtle)" }}>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              1-Hour Velocity Bursts
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              SQL RANGE BETWEEN INTERVAL &apos;1 hour&apos; PRECEDING + LAG()
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="ms-table">
              <thead>
                <tr>
                  <th scope="col">Reference / Account</th>
                  <th scope="col" className="text-right">Txns / 1h</th>
                  <th scope="col" className="text-right">Vol / 1h</th>
                  <th scope="col" className="text-right">Gap</th>
                </tr>
              </thead>
              <tbody>
                {data.velocityBursts.map((b) => (
                  <tr key={b.reference} className="ms-table-row-interactive">
                    <td>
                      <button
                        type="button"
                        onClick={() => onInspectTransaction(b.reference)}
                        className="font-mono text-xs font-semibold underline-offset-2 hover:underline"
                        style={{ color: "var(--accent)" }}
                      >
                        {b.reference}
                      </button>
                      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {b.fromCode} · {b.fromHolder}
                      </p>
                    </td>
                    <td className="text-right font-mono font-semibold tabular-nums" style={{ color: "var(--risk-high)" }}>
                      {b.txnsInPrev1h}
                    </td>
                    <td className="text-right font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatCurrency(b.amountInPrev1h)}
                    </td>
                    <td className="text-right font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {b.minutesSincePrev.toFixed(1)}m
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ms-surface overflow-hidden">
          <div className="border-b px-5 py-3.5" style={{ borderColor: "var(--border-subtle)" }}>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Destination Corridor Risk Leaderboard
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              SQL DENSE_RANK() OVER (ORDER BY avg_risk DESC)
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="ms-table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Country</th>
                  <th scope="col" className="text-right">Volume</th>
                  <th scope="col" className="text-right">Avg Risk</th>
                  <th scope="col" className="text-right">Flagged</th>
                </tr>
              </thead>
              <tbody>
                {data.destinationLeaderboard.map((d) => (
                  <tr key={d.country}>
                    <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                      #{d.riskRank}
                    </td>
                    <td className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                      {d.country}
                    </td>
                    <td className="text-right font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatCurrency(d.totalVolume)}
                    </td>
                    <td
                      className="text-right font-mono font-semibold tabular-nums"
                      style={{
                        color:
                          d.avgRisk >= 60
                            ? "var(--risk-critical)"
                            : d.avgRisk >= 40
                              ? "var(--risk-medium)"
                              : "var(--risk-low)",
                      }}
                    >
                      {d.avgRisk.toFixed(1)}
                    </td>
                    <td className="text-right font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
                      {d.flaggedCount}/{d.txCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
