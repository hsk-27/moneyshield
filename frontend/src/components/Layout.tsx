import {
  Activity,
  BarChart3,
  Bell,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useDialogA11y } from "../hooks/useDialogA11y";
import type { NavKey } from "../hooks/useHashRoute";
import type { HealthStatus } from "../types";
import { useTheme } from "../utils/theme";

interface LayoutProps {
  activePage: NavKey;
  onNavigate: (page: NavKey) => void;
  onNewTransaction: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  health: HealthStatus | null;
  openAlertCount: number;
  children: ReactNode;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    heading: "Operations",
    items: [
      { key: "overview", label: "Overview", icon: LayoutDashboard },
      { key: "transactions", label: "Transactions", icon: Activity },
      { key: "alerts", label: "Alerts", icon: Bell },
      { key: "accounts", label: "Accounts", icon: Users },
    ],
  },
  {
    heading: "Forensics",
    items: [
      { key: "analytics", label: "SQL Analytics", icon: BarChart3 },
      { key: "mules", label: "Mule Detection", icon: GitBranch },
      { key: "audit", label: "Audit Ledger", icon: FileText },
    ],
  },
  {
    heading: "Diagnostics",
    items: [{ key: "simulator", label: "Simulator & Limits", icon: FlaskConical }],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
        style={{
          backgroundColor: "var(--accent)",
          borderColor: "var(--accent)",
          color: "var(--accent-ink)",
        }}
        aria-hidden="true"
      >
        <Shield className="h-4.5 w-4.5" strokeWidth={2.2} />
      </div>
      <div className="min-w-0 leading-tight">
        <span className="block text-[14px] font-bold tracking-[-0.015em]" style={{ color: "var(--text-primary)" }}>
          MoneyShield
        </span>
        <span className="block text-[11px]" style={{ color: "var(--text-muted)" }}>
          Risk Clearing Desk
        </span>
      </div>
    </div>
  );
}

function SidebarContent({
  activePage,
  onSelect,
  health,
  openAlertCount,
}: {
  activePage: NavKey;
  onSelect: (page: NavKey) => void;
  health: HealthStatus | null;
  openAlertCount: number;
}) {
  const pgOk = health?.components.postgres.ok;
  const pyOk = health?.components.riskService.ok;

  return (
    <>
      <nav aria-label="Primary" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <p
              className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.04em] uppercase"
              style={{ color: "var(--text-muted)" }}
            >
              {group.heading}
            </p>
            <ul className="space-y-0.5">
              {group.items.map(({ key, label, icon: Icon }) => {
                const active = activePage === key;
                return (
                  <li key={key}>
                    <a
                      href={`#/${key}`}
                      aria-current={active ? "page" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        onSelect(key);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-md border px-2.5 text-[13px] transition-colors"
                      style={{
                        backgroundColor: active ? "var(--accent-subtle)" : "transparent",
                        borderColor: active ? "var(--accent-border)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.2 : 1.85} aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </span>
                      {key === "alerts" && openAlertCount > 0 ? (
                        <span
                          className="ml-2 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                          style={{
                            backgroundColor: "var(--risk-critical-bg)",
                            color: "var(--risk-critical)",
                            border: "1px solid var(--risk-critical-border)",
                          }}
                        >
                          {openAlertCount}
                        </span>
                      ) : null}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-3 border-t p-3.5" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="ms-surface-sunken space-y-2 p-3 text-xs">
          <p className="text-[10px] font-semibold tracking-[0.05em] uppercase" style={{ color: "var(--text-muted)" }}>
            System Status
          </p>
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--text-secondary)" }}>PostgreSQL</span>
            <span
              className="inline-flex items-center gap-1.5 font-medium"
              style={{ color: pgOk ? "var(--risk-low)" : health ? "var(--risk-critical)" : "var(--text-muted)" }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: pgOk ? "var(--risk-low-bar)" : health ? "var(--risk-critical-bar)" : "var(--text-muted)" }}
                aria-hidden="true"
              />
              {pgOk ? "Connected" : health ? "Offline" : "Checking"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--text-secondary)" }}>FastAPI Risk</span>
            <span
              className="inline-flex items-center gap-1.5 font-medium"
              style={{ color: pyOk ? "var(--risk-low)" : health ? "var(--risk-medium)" : "var(--text-muted)" }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: pyOk ? "var(--risk-low-bar)" : health ? "var(--risk-medium-bar)" : "var(--text-muted)" }}
                aria-hidden="true"
              />
              {pyOk ? "Online" : health ? "Degraded" : "Checking"}
            </span>
          </div>
        </div>
        <p className="px-0.5 text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
          Demonstration risk estimates only; not validated real-world fraud predictions.
        </p>
      </div>
    </>
  );
}

export function Layout({
  activePage,
  onNavigate,
  onNewTransaction,
  onRefresh,
  refreshing,
  health,
  openAlertCount,
  children,
}: LayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDrawerRef = useDialogA11y<HTMLDivElement>(mobileOpen, () => setMobileOpen(false));

  const currentLabel = ALL_ITEMS.find((i) => i.key === activePage)?.label ?? "Overview";

  const handleSelect = (page: NavKey) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <div className="flex min-h-screen w-full" style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r lg:flex"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex h-16 shrink-0 items-center border-b px-4" style={{ borderColor: "var(--border-subtle)" }}>
          <BrandMark />
        </div>
        <SidebarContent
          activePage={activePage}
          onSelect={handleSelect}
          health={health}
          openAlertCount={openAlertCount}
        />
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileOpen ? (
        <div
          className="ms-backdrop-anim fixed inset-0 z-50 flex lg:hidden"
          style={{ backgroundColor: "var(--bg-backdrop)" }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="ms-drawer-anim flex h-full w-72 max-w-[85vw] flex-col border-r"
            style={{
              backgroundColor: "var(--bg-sidebar)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-lg)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex h-16 shrink-0 items-center justify-between border-b px-4"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <BrandMark />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent
              activePage={activePage}
              onSelect={handleSelect}
              health={health}
              openAlertCount={openAlertCount}
            />
          </div>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4 backdrop-blur-md sm:px-6"
          style={{
            backgroundColor: "var(--bg-header)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition-colors hover:bg-[var(--bg-hover)] lg:hidden"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="hidden font-medium lg:inline" style={{ color: "var(--text-muted)" }}>
                MoneyShield
              </span>
              <span className="hidden lg:inline" style={{ color: "var(--border-strong)" }} aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                {currentLabel}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className="hidden rounded border px-2 py-1 text-[11px] font-medium md:inline-flex"
              style={{
                backgroundColor: "var(--risk-medium-bg)",
                borderColor: "var(--risk-medium-border)",
                color: "var(--risk-medium)",
              }}
            >
              Demo Estimates
            </span>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh workspace data"
              title="Refresh data"
              className="ms-btn ms-btn-secondary h-10 w-10 px-0"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              className="ms-btn ms-btn-secondary h-10 w-10 px-0"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onNewTransaction}
              className="ms-btn ms-btn-primary h-10 px-3 sm:px-3.5"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">New Transaction</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
