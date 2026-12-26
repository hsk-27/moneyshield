import { ArrowRight, Bell, GitBranch } from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NavKey } from "../hooks/useHashRoute";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
import { RiskRuler } from "../components/RiskRuler";
import { OverviewSkeleton } from "../components/Skeleton";
import { EmptyState, ErrorBanner, PageHeader } from "../components/ui";
import type { AlertRecord, OverviewAnalytics, TransactionRecord } from "../types";
import { formatCurrency, formatDateTime, formatLabel, formatShortDate, RISK_TONE } from "../utils/format";
import { useChartPalette } from "../utils/theme";

interface OverviewPageProps {
  analytics: OverviewAnalytics | null;
  recentHighRisk: TransactionRecord[];
  openAlerts: AlertRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onInspectTransaction: (id: string) => void;
  onNavigate: (page: NavKey) => void;
}

export function OverviewPage({
  analytics,
  recentHighRisk,
  openAlerts,
  loading,
  error,
  onRetry,
  onInspectTransaction,
  onNavigate,
}: OverviewPageProps) {
  const palette = useChartPalette();

  if (error && !analytics) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Monitoring Overview"
          description="Live posture across the PostgreSQL transaction ledger and FastAPI risk engine."
        />
        <ErrorBanner message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (loading || !analytics) {
    return <OverviewSkeleton />;
  }

  const { kpis, dailyTrends, riskDistribution, channelBreakdown, topRiskyAccounts } = analytics;
  const totalRiskCount = riskDistribution.reduce((sum, item) => sum + item.count, 0) || 1;

  const summaryCells = [
    {
      label: "Transactions",
      value: kpis.totalTransactions.toLocaleString(),
      detail: `${kpis.last24hCount} in last 24h`,
      accent: "var(--text-primary)",
    },
    {
      label: "Total Volume",
      value: formatCurrency(kpis.totalVolume),
      detail: `Avg ${formatCurrency(kpis.avgAmount)}`,
      accent: "var(--text-primary)",
    },
    {
      label: "Avg Risk Score",
      value: kpis.avgRiskScore.toFixed(1),
      detail: `${kpis.highRiskCount} high / critical`,
      accent: kpis.avgRiskScore >= 50 ? "var(--risk-medium)" : "var(--text-primary)",
    },
    {
      label: "Open Alerts",
      value: String(kpis.openAlerts),
      detail: `${kpis.criticalAlerts} critical`,
      accent: kpis.openAlerts > 0 ? "var(--risk-critical)" : "var(--risk-low)",
    },
    {
      label: "Held / Review",
      value: String(kpis.heldCount),
      detail: `${kpis.blockedCount} blocked`,
      accent: kpis.heldCount > 0 ? "var(--risk-high)" : "var(--text-primary)",
    },
    {
      label: "Risk Exposure",
      value: formatCurrency(kpis.highRiskVolume),
      detail: `${kpis.frozenAccounts} frozen accts`,
      accent: "var(--risk-critical)",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Overview"
        description="Live posture across the PostgreSQL transaction ledger and FastAPI risk engine."
        actions={
          <>
            <button type="button" onClick={() => onNavigate("mules")} className="ms-btn ms-btn-secondary min-h-[40px]">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              Mule Cycle Scan
            </button>
            <button type="button" onClick={() => onNavigate("analytics")} className="ms-btn ms-btn-secondary min-h-[40px]">
              SQL Analytics
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={onRetry} /> : null}

      {/* Editorial Ledger Summary Register — single divided strip */}
      <section aria-label="Key monitoring metrics" className="ms-surface overflow-hidden">
        <dl className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
          {summaryCells.map((cell, idx) => (
            <div
              key={cell.label}
              className="flex flex-col justify-between p-4"
              style={{
                borderRight: idx < summaryCells.length - 1 ? "1px solid var(--border-hairline)" : undefined,
                borderBottom: "1px solid var(--border-hairline)",
                marginBottom: "-1px",
              }}
            >
              <dt className="text-[11px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                {cell.label}
              </dt>
              <dd
                className="mt-2 font-mono text-[22px] font-semibold leading-none tracking-tight tabular-nums"
                style={{ color: cell.accent }}
              >
                {cell.value}
              </dd>
              <p className="mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
                {cell.detail}
              </p>
            </div>
          ))}
        </dl>
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section className="ms-surface p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                Daily Volume &amp; 3-Day Rolling Average
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
                PostgreSQL CTE with AVG() OVER (ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: palette.volume }} aria-hidden="true" />
                Daily Volume
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5" style={{ backgroundColor: palette.rolling }} aria-hidden="true" />
                3d Rolling Avg
              </span>
            </div>
          </div>
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailyTrends} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  minTickGap={24}
                  stroke={palette.axis}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: palette.grid }}
                />
                <YAxis
                  stroke={palette.axis}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    name === "suspiciousCount" ? value : formatCurrency(value),
                    name === "volume" ? "Daily Volume" : name === "rolling3dAvgVolume" ? "3d Rolling Avg" : "Suspicious",
                  ]}
                  labelFormatter={(l) => formatShortDate(String(l))}
                />
                <Area
                  type="monotone"
                  dataKey="volume"
                  stroke={palette.volume}
                  strokeWidth={2}
                  fill={palette.volumeFill}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="rolling3dAvgVolume"
                  stroke={palette.rolling}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Risk Tier Proportional Stacked Bar (clearer than a donut for exact shares) */}
        <section className="ms-surface flex flex-col justify-between p-5">
          <div>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Risk Tier Distribution
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              Share of {totalRiskCount.toLocaleString()} scored transactions by tier
            </p>

            <div
              className="mt-6 flex h-5 w-full overflow-hidden rounded border"
              style={{ borderColor: "var(--border-subtle)" }}
              role="img"
              aria-label={riskDistribution.map((d) => `${d.level}: ${d.count} (${d.sharePct}%)`).join(", ")}
            >
              {riskDistribution.map((d) => {
                if (d.count === 0) return null;
                return (
                  <div
                    key={d.level}
                    title={`${d.level}: ${d.count} (${d.sharePct}%)`}
                    style={{
                      width: `${(d.count / totalRiskCount) * 100}%`,
                      backgroundColor: RISK_TONE[d.level].bar,
                    }}
                  />
                );
              })}
            </div>

            <div className="mt-5 divide-y" style={{ borderColor: "var(--border-hairline)" }}>
              {riskDistribution.map((d) => (
                <div key={d.level} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: RISK_TONE[d.level].bar }}
                      aria-hidden="true"
                    />
                    <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {formatLabel(d.level)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span style={{ color: "var(--text-muted)" }}>{formatCurrency(d.volume)}</span>
                    <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {d.count}
                    </span>
                    <span className="w-12 text-right" style={{ color: "var(--text-secondary)" }}>
                      {d.sharePct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 border-t pt-3.5" style={{ borderColor: "var(--border-hairline)" }}>
            <p className="mb-2 text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              Portfolio average risk against policy thresholds
            </p>
            <RiskRuler
              score={kpis.avgRiskScore}
              level={
                kpis.avgRiskScore >= 85
                  ? "CRITICAL"
                  : kpis.avgRiskScore >= 70
                    ? "HIGH"
                    : kpis.avgRiskScore >= 45
                      ? "MEDIUM"
                      : "LOW"
              }
            />
          </div>
        </section>
      </div>

      {/* Priority Transactions & Active Alerts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section className="ms-surface overflow-hidden xl:col-span-2">
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div>
              <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                Priority Review Queue
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Recent transactions scoring 50 or above
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("transactions")}
              className="ms-btn ms-btn-ghost min-h-[34px] px-2.5 text-xs"
              style={{ color: "var(--accent)" }}
            >
              Full ledger
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentHighRisk.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No elevated-risk transactions"
              description="Transactions scoring 50 or higher appear here for rapid inspection."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="ms-table">
                  <thead>
                    <tr>
                      <th scope="col">Reference</th>
                      <th scope="col">Route</th>
                      <th scope="col" className="text-right">Amount</th>
                      <th scope="col">Score</th>
                      <th scope="col">Status</th>
                      <th scope="col">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentHighRisk.map((tx) => (
                      <tr key={tx.id} className="ms-table-row-interactive">
                        <td>
                          <button
                            type="button"
                            onClick={() => onInspectTransaction(tx.id)}
                            className="font-mono text-xs font-semibold underline-offset-2 hover:underline"
                            style={{ color: "var(--accent)" }}
                          >
                            {tx.reference}
                          </button>
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap">
                          <span style={{ color: "var(--text-primary)" }}>{tx.fromAccount.code}</span>
                          <span className="mx-1" style={{ color: "var(--text-muted)" }}>→</span>
                          <span style={{ color: "var(--text-primary)" }}>{tx.toAccount.code}</span>
                          <span className="ml-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
                            ({tx.destinationCountry})
                          </span>
                        </td>
                        <td className="text-right font-mono font-medium tabular-nums" style={{ color: "var(--text-primary)" }}>
                          {formatCurrency(tx.amount)}
                        </td>
                        <td>
                          <RiskRuler score={tx.riskScore} level={tx.riskLevel} compact />
                        </td>
                        <td>
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="whitespace-nowrap text-xs" style={{ color: "var(--text-muted)" }}>
                          {formatDateTime(tx.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y md:hidden" style={{ borderColor: "var(--border-hairline)" }}>
                {recentHighRisk.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onInspectTransaction(tx.id)}
                    className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold" style={{ color: "var(--accent)" }}>
                        {tx.reference}
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                        {formatCurrency(tx.amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono" style={{ color: "var(--text-secondary)" }}>
                        {tx.fromAccount.code} → {tx.toAccount.code} ({tx.destinationCountry})
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>{formatDateTime(tx.createdAt)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                      <StatusBadge status={tx.status} />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="ms-surface flex flex-col">
          <div
            className="flex items-center justify-between border-b px-5 py-3.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Open Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("alerts")}
              className="ms-btn ms-btn-ghost min-h-[34px] px-2.5 text-xs"
              style={{ color: "var(--accent)" }}
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {openAlerts.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Queue is clear"
              description="No unreviewed alerts are currently open."
            />
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--border-hairline)" }}>
              {openAlerts.slice(0, 5).map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onInspectTransaction(alert.transactionId)}
                  className="flex w-full flex-col gap-1.5 px-5 py-3.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[13px] font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
                      {alert.title}
                    </span>
                    <RiskBadge level={alert.severity} score={alert.riskScore} />
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {alert.reason}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="ms-surface p-5">
          <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
            Volume by Payment Channel
          </h2>
          <p className="mb-4 mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
            SQL RANK() OVER (ORDER BY volume DESC)
          </p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelBreakdown} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="channel"
                  tickFormatter={(v) => formatLabel(String(v))}
                  stroke={palette.axis}
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: palette.grid }}
                />
                <YAxis
                  stroke={palette.axis}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip formatter={(v: number) => [formatCurrency(v), "Volume"]} />
                <Bar dataKey="volume" fill={palette.bar} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ms-surface overflow-hidden">
          <div className="border-b px-5 py-3.5" style={{ borderColor: "var(--border-subtle)" }}>
            <h2 className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Highest-Risk Sender Accounts
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Ranked with SQL RANK() &amp; PERCENT_RANK()
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="ms-table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Account</th>
                  <th scope="col" className="text-right">Outflow</th>
                  <th scope="col" className="text-right">Avg Risk</th>
                  <th scope="col" className="text-right">Flagged</th>
                </tr>
              </thead>
              <tbody>
                {topRiskyAccounts.slice(0, 6).map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                      #{a.riskRank}
                    </td>
                    <td>
                      <p className="text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
                        {a.holderName}
                      </p>
                      <p className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {a.code} · {a.country} · P{a.outflowPercentile}
                      </p>
                    </td>
                    <td className="text-right font-mono tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatCurrency(a.totalOutflow)}
                    </td>
                    <td
                      className="text-right font-mono font-semibold tabular-nums"
                      style={{ color: a.avgRisk >= 70 ? "var(--risk-critical)" : a.avgRisk >= 45 ? "var(--risk-medium)" : "var(--text-secondary)" }}
                    >
                      {a.avgRisk.toFixed(1)}
                    </td>
                    <td
                      className="text-right font-mono tabular-nums"
                      style={{ color: a.highRiskTxns > 0 ? "var(--risk-critical)" : "var(--text-muted)" }}
                    >
                      {a.highRiskTxns}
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
