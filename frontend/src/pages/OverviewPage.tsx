import {
  Activity,
  AlertOctagon,
  Bell,
  DollarSign,
  PauseCircle,
  ShieldAlert,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
import { StatCard } from "../components/StatCard";
import type { AlertRecord, OverviewAnalytics, TransactionRecord } from "../types";
import { formatCurrency, formatDateTime, formatShortDate, RISK_STYLES } from "../utils/format";

interface OverviewPageProps {
  analytics: OverviewAnalytics | null;
  recentHighRisk: TransactionRecord[];
  openAlerts: AlertRecord[];
  onInspectTransaction: (id: string) => void;
  onNavigate: (page: "transactions" | "alerts" | "analytics" | "mules") => void;
}

export function OverviewPage({
  analytics,
  recentHighRisk,
  openAlerts,
  onInspectTransaction,
  onNavigate,
}: OverviewPageProps) {
  if (!analytics) {
    return <div className="flex h-64 items-center justify-center text-sm text-slate-400">Loading monitoring dashboard...</div>;
  }

  const { kpis, dailyTrends, riskDistribution, channelBreakdown, topRiskyAccounts } = analytics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Transaction Monitoring Dashboard</h2>
          <p className="mt-1 text-sm text-slate-400">
            Real-time oversight across PostgreSQL transaction ledger and FastAPI risk scoring
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate("mules")}
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            Run Mule Cycle Scan
          </button>
          <button
            onClick={() => onNavigate("analytics")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Deep SQL Analytics
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Transactions"
          value={kpis.totalTransactions.toLocaleString()}
          sublabel={`${kpis.last24hCount} in last 24h`}
          icon={Activity}
          tone="cyan"
        />
        <StatCard
          label="Total Volume"
          value={formatCurrency(kpis.totalVolume)}
          sublabel={`Avg ${formatCurrency(kpis.avgAmount)}`}
          icon={DollarSign}
          tone="default"
        />
        <StatCard
          label="Avg Risk Score"
          value={kpis.avgRiskScore.toFixed(1)}
          sublabel={`${kpis.highRiskCount} high/critical txns`}
          icon={ShieldAlert}
          tone={kpis.avgRiskScore >= 45 ? "amber" : "emerald"}
        />
        <StatCard
          label="Open Alerts"
          value={String(kpis.openAlerts)}
          sublabel={`${kpis.criticalAlerts} critical`}
          icon={Bell}
          tone={kpis.openAlerts > 0 ? "rose" : "emerald"}
        />
        <StatCard
          label="Held / Review"
          value={String(kpis.heldCount)}
          sublabel={`${kpis.blockedCount} blocked`}
          icon={PauseCircle}
          tone="orange"
        />
        <StatCard
          label="Risk Exposure"
          value={formatCurrency(kpis.highRiskVolume)}
          sublabel={`${kpis.frozenAccounts} frozen accts`}
          icon={AlertOctagon}
          tone="rose"
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="panel p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Daily Volume & 3-Day Rolling Average</h3>
              <p className="text-xs text-slate-400">PostgreSQL CTE + AVG() OVER (ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)</p>
            </div>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailyTrends}>
                <defs>
                  <linearGradient id="volGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                  formatter={(value: number, name: string) => [
                    name === "suspiciousCount" ? value : formatCurrency(value),
                    name === "volume" ? "Daily Volume" : name === "rolling3dAvgVolume" ? "3d Rolling Avg" : "Suspicious",
                  ]}
                  labelFormatter={(l) => formatShortDate(String(l))}
                />
                <Area type="monotone" dataKey="volume" stroke="#06b6d4" strokeWidth={2} fill="url(#volGrad)" isAnimationActive={false} />
                <Line type="monotone" dataKey="rolling3dAvgVolume" stroke="#f59e0b" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-white">Risk Distribution</h3>
            <p className="text-xs text-slate-400">Share of transactions by risk tier</p>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={riskDistribution}
                  dataKey="count"
                  nameKey="level"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={82}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {riskDistribution.map((entry) => (
                    <Cell key={entry.level} fill={RISK_STYLES[entry.level].hex} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {riskDistribution.map((d) => (
              <div key={d.level} className="panel-subtle flex items-center justify-between px-3 py-1.5 text-xs">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: RISK_STYLES[d.level].hex }} />
                  {d.level}
                </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {d.count} ({d.sharePct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* High-Risk Transactions & Open Alerts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="panel overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">Flagged & High-Risk Transactions</h3>
            <button
              onClick={() => onNavigate("transactions")}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View full ledger →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Risk</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {recentHighRisk.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => onInspectTransaction(tx.id)}
                    className="cursor-pointer transition-colors hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-cyan-300">{tx.reference}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-slate-200">{tx.fromAccount.code}</span>
                      <span className="mx-1.5 text-slate-500">→</span>
                      <span className="font-mono text-slate-200">{tx.toAccount.code}</span>
                      <span className="ml-1.5 text-[10px] text-slate-500">({tx.destinationCountry})</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-100 tabular-nums">
                      {formatCurrency(tx.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-400">{formatDateTime(tx.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">Active Alerts Queue</h3>
            <button
              onClick={() => onNavigate("alerts")}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Manage →
            </button>
          </div>
          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {openAlerts.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No active alerts right now.</p>
            ) : (
              openAlerts.slice(0, 5).map((alert) => (
                <button
                  key={alert.id}
                  onClick={() => onInspectTransaction(alert.transactionId)}
                  className="panel-subtle w-full p-3 text-left transition-colors hover:border-slate-600"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-100">{alert.title}</span>
                    <RiskBadge level={alert.severity} score={alert.riskScore} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{alert.reason}</p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Channel Breakdown & Top Risky Accounts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="panel p-5">
          <h3 className="text-sm font-semibold text-white">Volume & Avg Risk by Channel</h3>
          <p className="mb-4 text-xs text-slate-400">SQL RANK() OVER (ORDER BY volume DESC) breakdown</p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="channel" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }}
                  formatter={(v: number) => formatCurrency(v)}
                />
                <Bar dataKey="volume" fill="#0ea5e9" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">Highest-Risk Sender Accounts</h3>
            <p className="text-xs text-slate-400">Ranked with SQL RANK() &amp; PERCENT_RANK()</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Rank</th>
                  <th className="px-4 py-2">Account</th>
                  <th className="px-4 py-2 text-right">Outflow</th>
                  <th className="px-4 py-2 text-right">Avg Risk</th>
                  <th className="px-4 py-2 text-right">Flagged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {topRiskyAccounts.slice(0, 6).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-mono text-slate-400">#{a.riskRank}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-200">{a.holderName}</p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {a.code} · {a.country} · P{a.outflowPercentile}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-200 tabular-nums">
                      {formatCurrency(a.totalOutflow)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-300 tabular-nums">
                      {a.avgRisk.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-rose-300 tabular-nums">
                      {a.highRiskTxns}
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
