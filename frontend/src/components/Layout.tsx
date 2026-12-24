import {
  Activity,
  BarChart3,
  Bell,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Plus,
  ShieldAlert,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { HealthStatus } from "../types";

export type NavKey =
  | "overview"
  | "transactions"
  | "alerts"
  | "accounts"
  | "analytics"
  | "mules"
  | "simulator"
  | "audit";

interface LayoutProps {
  activePage: NavKey;
  onNavigate: (page: NavKey) => void;
  onNewTransaction: () => void;
  health: HealthStatus | null;
  openAlertCount: number;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "transactions", label: "Transactions", icon: Activity },
  { key: "alerts", label: "Alerts", icon: Bell },
  { key: "accounts", label: "Accounts", icon: Users },
  { key: "analytics", label: "SQL Analytics", icon: BarChart3 },
  { key: "mules", label: "Mule Detection", icon: GitBranch },
  { key: "simulator", label: "Simulator & Limits", icon: FlaskConical },
  { key: "audit", label: "Audit Ledger", icon: FileText },
];

export function Layout({
  activePage,
  onNavigate,
  onNewTransaction,
  health,
  openAlertCount,
  children,
}: LayoutProps) {
  const pgOk = health?.components.postgres.ok;
  const pyOk = health?.components.riskService.ok;

  return (
    <div className="flex min-h-screen bg-[#070b14] text-slate-100">
      {/* Sidebar */}
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#090f1d]">
        <div className="flex items-center gap-3 border-b border-slate-800/70 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/20">
            <ShieldAlert className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">MoneyShield</h1>
            <p className="text-[11px] text-slate-400">Fraud Risk Command</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activePage === key;
            return (
              <button
                key={key}
                onClick={() => onNavigate(key)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-cyan-500/12 text-cyan-300 border border-cyan-500/25"
                    : "text-slate-400 border border-transparent hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                {key === "alerts" && openAlertCount > 0 ? (
                  <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
                    {openAlertCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-800/70 p-4">
          <div className="panel-subtle space-y-2 p-3 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">PostgreSQL</span>
              <span className={`inline-flex items-center gap-1.5 font-medium ${pgOk ? "text-emerald-400" : "text-rose-400"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${pgOk ? "bg-emerald-400" : "bg-rose-400"}`} />
                {pgOk ? "Connected" : "Offline"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">FastAPI Risk</span>
              <span className={`inline-flex items-center gap-1.5 font-medium ${pyOk ? "text-emerald-400" : "text-amber-400"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${pyOk ? "bg-emerald-400" : "bg-amber-400"}`} />
                {pyOk ? "Online" : "Degraded"}
              </span>
            </div>
          </div>

          <p className="text-[10px] leading-relaxed text-slate-500">
            Risk scores are demonstration estimates, not validated real-world fraud predictions.
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/70 bg-[#070b14]/85 px-6 py-3.5 backdrop-blur-md">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {NAV_ITEMS.find((i) => i.key === activePage)?.label}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-slate-700/70 bg-slate-900/70 px-3 py-1 text-[11px] text-slate-400 md:inline-flex">
              Demo Estimates Only
            </span>
            <button
              onClick={onNewTransaction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              <Plus className="h-3.5 w-3.5" />
              New Transaction
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
