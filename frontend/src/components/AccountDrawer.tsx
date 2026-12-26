import { ArrowDownLeft, ArrowUpRight, Lock, Unlock, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { api } from "../api";
import { useDialogA11y } from "../hooks/useDialogA11y";
import type { Account, AlertRecord, AuditEventRecord, TransactionRecord } from "../types";
import { formatCurrencyExact, formatDateTime, formatLabel } from "../utils/format";
import { AccountStatusBadge, RiskBadge, StatusBadge } from "./RiskBadge";
import { SkeletonLine } from "./Skeleton";
import { ErrorBanner } from "./ui";

type AccountDetail = Account & {
  outgoingTransactions: TransactionRecord[];
  incomingTransactions: TransactionRecord[];
  alerts: AlertRecord[];
  auditEvents: AuditEventRecord[];
};

interface AccountDrawerProps {
  accountId: string | null;
  onClose: () => void;
  onInspectTransaction: (id: string) => void;
  onRequestFreeze: (account: Account) => void;
  onToggleWatchlist: (account: Account) => void;
  refreshSignal: number;
}

export function AccountDrawer({
  accountId,
  onClose,
  onInspectTransaction,
  onRequestFreeze,
  onToggleWatchlist,
  refreshSignal,
}: AccountDrawerProps) {
  const titleId = useId();
  const drawerRef = useDialogA11y<HTMLDivElement>(Boolean(accountId), onClose);
  const [account, setAccount] = useState<AccountDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAccount(id);
      setAccount(res.account);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load account ledger.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!accountId) {
      setAccount(null);
      setError(null);
      return;
    }
    void load(accountId);
  }, [accountId, refreshSignal]);

  if (!accountId) return null;

  const combinedLedger = account
    ? [
        ...account.outgoingTransactions.map((t) => ({ ...t, dir: "OUT" as const })),
        ...account.incomingTransactions.map((t) => ({ ...t, dir: "IN" as const })),
      ]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 15)
    : [];

  return (
    <div
      className="ms-backdrop-anim fixed inset-0 z-50 flex justify-end"
      style={{ backgroundColor: "var(--bg-backdrop)" }}
      onClick={onClose}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ms-drawer-anim flex h-full w-full max-w-xl flex-col border-l"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold" style={{ color: "var(--accent)" }}>
              {account?.code ?? "Account"}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="truncate text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                {account?.holderName ?? "Loading account..."}
              </h2>
              {account ? <AccountStatusBadge status={account.status} /> : null}
            </div>
            {account ? (
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                {account.email} · {formatLabel(account.accountType)} · {account.country}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account drawer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error ? (
            <ErrorBanner message={error} onRetry={() => void load(accountId)} />
          ) : loading || !account ? (
            <div className="space-y-4">
              <SkeletonLine className="h-24 w-full" />
              <SkeletonLine className="h-40 w-full" />
            </div>
          ) : (
            <>
              <div className="ms-surface grid grid-cols-3 divide-x" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="p-3.5">
                  <p className="text-[10px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                    Balance
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums sm:text-base" style={{ color: "var(--text-primary)" }}>
                    {formatCurrencyExact(account.balance)}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[10px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                    Held
                  </p>
                  <p
                    className="mt-1 font-mono text-sm font-semibold tabular-nums sm:text-base"
                    style={{ color: account.heldBalance > 0 ? "var(--risk-high)" : "var(--text-secondary)" }}
                  >
                    {formatCurrencyExact(account.heldBalance)}
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="text-[10px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                    Available
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums sm:text-base" style={{ color: "var(--text-primary)" }}>
                    {formatCurrencyExact(account.availableBalance)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(account)}
                  className="ms-btn ms-btn-secondary min-h-[38px]"
                >
                  {account.isWatchlisted ? "Remove from Watchlist" : "Add to Watchlist"}
                </button>
                <button
                  type="button"
                  onClick={() => onRequestFreeze(account)}
                  className={`ms-btn min-h-[38px] ${account.status === "FROZEN" ? "ms-btn-success" : "ms-btn-danger"}`}
                >
                  {account.status === "FROZEN" ? (
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {account.status === "FROZEN" ? "Unfreeze Account" : "Freeze Account"}
                </button>
              </div>

              <div className="ms-surface-sunken flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <span style={{ color: "var(--text-secondary)" }}>
                  Baseline risk score: <strong className="font-mono" style={{ color: "var(--text-primary)" }}>{account.baselineRisk}</strong>
                </span>
                <span className="font-mono" style={{ color: "var(--text-muted)" }}>
                  Known IPs: {account.knownIps.length > 0 ? account.knownIps.join(", ") : "None"}
                </span>
              </div>

              <section className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-secondary)" }}>
                  Recent Activity ({combinedLedger.length})
                </h3>
                <div className="ms-surface divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                  {combinedLedger.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                      No transactions recorded for this account.
                    </p>
                  ) : (
                    combinedLedger.map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onInspectTransaction(tx.id);
                        }}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
                            style={{
                              backgroundColor: tx.dir === "OUT" ? "var(--bg-surface-sunken)" : "var(--risk-low-bg)",
                              borderColor: tx.dir === "OUT" ? "var(--border-subtle)" : "var(--risk-low-border)",
                              color: tx.dir === "OUT" ? "var(--text-secondary)" : "var(--risk-low)",
                            }}
                            aria-hidden="true"
                          >
                            {tx.dir === "OUT" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownLeft className="h-3.5 w-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                              {tx.reference} · {tx.dir === "OUT" ? `To ${tx.toAccount.code}` : `From ${tx.fromAccount.code}`}
                            </p>
                            <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                              {formatDateTime(tx.createdAt)} · {formatLabel(tx.channel)}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-xs font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                            {tx.dir === "OUT" ? "−" : "+"}
                            {formatCurrencyExact(tx.amount)}
                          </p>
                          <div className="mt-1 flex items-center justify-end gap-1">
                            <RiskBadge level={tx.riskLevel} />
                            <StatusBadge status={tx.status} />
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
