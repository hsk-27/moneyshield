import { Download, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { api } from "../api";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
import { RiskRuler } from "../components/RiskRuler";
import { TableRowsSkeleton } from "../components/Skeleton";
import { useToast } from "../components/Toast";
import { EmptyState, ErrorBanner, PageHeader } from "../components/ui";
import type { TransactionRecord } from "../types";
import { csvCell, formatCurrencyExact, formatDateTime, formatLabel } from "../utils/format";

interface TransactionsPageProps {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
}

export function TransactionsPage({ refreshSignal, onInspectTransaction }: TransactionsPageProps) {
  const searchId = useId();
  const statusId = useId();
  const riskId = useId();
  const channelId = useId();
  const sortId = useId();
  const { notify } = useToast();

  const [items, setItems] = useState<TransactionRecord[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [channel, setChannel] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "amount" | "riskScore">("createdAt");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

  const hasFilters = Boolean(search || status || riskLevel || channel || sortBy !== "createdAt" || sortDir !== "desc");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTransactions({
        search: search || undefined,
        status: status || undefined,
        riskLevel: riskLevel || undefined,
        channel: channel || undefined,
        sortBy,
        sortDir,
        page,
        pageSize: 15,
      });
      setItems(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [search, status, riskLevel, channel, sortBy, sortDir, page]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const clearFilters = () => {
    setSearch("");
    setStatus("");
    setRiskLevel("");
    setChannel("");
    setSortBy("createdAt");
    setSortDir("desc");
    setPage(1);
  };

  const exportCsv = () => {
    const header = [
      "Reference",
      "From",
      "To",
      "Amount",
      "Channel",
      "Status",
      "RiskScore",
      "RiskLevel",
      "IP",
      "DestCountry",
      "CreatedAt",
    ];
    const rows = items.map((t) => [
      csvCell(t.reference),
      csvCell(t.fromAccount.code),
      csvCell(t.toAccount.code),
      csvCell(t.amount.toFixed(2)),
      csvCell(t.channel),
      csvCell(t.status),
      csvCell(t.riskScore.toFixed(1)),
      csvCell(t.riskLevel),
      csvCell(t.ipAddress),
      csvCell(t.destinationCountry),
      csvCell(t.createdAt),
    ]);
    const csv = [header.map(csvCell).join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `moneyshield-transactions-page-${pagination.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("success", "Exported CSV", `${items.length} row(s) from page ${pagination.page}.`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transaction Ledger"
        description="Search, filter, and inspect persisted PostgreSQL transfers with explainable risk scores and hold actions."
        actions={
          <button
            type="button"
            onClick={exportCsv}
            disabled={items.length === 0}
            className="ms-btn ms-btn-secondary min-h-[40px]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Page CSV
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {/* Filter Bar */}
      <div className="ms-surface flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search transactions
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search reference, account, IP, country..."
            className="ms-input pl-9"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
          <div>
            <label htmlFor={statusId} className="sr-only">
              Filter by status
            </label>
            <select
              id={statusId}
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
              className="ms-select w-full sm:w-auto"
            >
              <option value="">All Statuses</option>
              <option value="APPROVED">Approved</option>
              <option value="CLEARED">Cleared</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="HELD">Held</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </div>

          <div>
            <label htmlFor={riskId} className="sr-only">
              Filter by risk tier
            </label>
            <select
              id={riskId}
              value={riskLevel}
              onChange={(e) => {
                setPage(1);
                setRiskLevel(e.target.value);
              }}
              className="ms-select w-full sm:w-auto"
            >
              <option value="">All Risk Tiers</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div>
            <label htmlFor={channelId} className="sr-only">
              Filter by channel
            </label>
            <select
              id={channelId}
              value={channel}
              onChange={(e) => {
                setPage(1);
                setChannel(e.target.value);
              }}
              className="ms-select w-full sm:w-auto"
            >
              <option value="">All Channels</option>
              <option value="WIRE">Wire</option>
              <option value="ACH">ACH</option>
              <option value="CARD">Card</option>
              <option value="INSTANT">Instant</option>
              <option value="CRYPTO_BRIDGE">Crypto Bridge</option>
            </select>
          </div>

          <div>
            <label htmlFor={sortId} className="sr-only">
              Sort transactions
            </label>
            <select
              id={sortId}
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [sb, sd] = e.target.value.split(":");
                setSortBy(sb as "createdAt" | "amount" | "riskScore");
                setSortDir(sd as "asc" | "desc");
              }}
              className="ms-select w-full sm:w-auto"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="riskScore:desc">Highest Risk</option>
              <option value="amount:desc">Largest Amount</option>
              <option value="amount:asc">Smallest Amount</option>
            </select>
          </div>

          {hasFilters ? (
            <button type="button" onClick={clearFilters} className="ms-btn ms-btn-ghost min-h-[40px] col-span-2 sm:col-span-1">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {/* Ledger Surface */}
      <div className="ms-surface overflow-hidden">
        {!loading && items.length === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title="No matching transactions"
            description="Adjust search terms or clear active filters to view ledger records."
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="ms-btn ms-btn-secondary">
                  Clear Filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="ms-table [&>thead>tr>th]:px-2.5 [&>tbody>tr>td]:px-2.5">
                <thead>
                  <tr>
                    <th scope="col">Reference</th>
                    <th scope="col">Counterparties</th>
                    <th scope="col">Channel</th>
                    <th scope="col">Origin IP</th>
                    <th scope="col" className="text-right">Amount</th>
                    <th scope="col">Risk</th>
                    <th scope="col">Status</th>
                    <th scope="col">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableRowsSkeleton rows={8} cols={8} />
                  ) : (
                    items.map((tx) => (
                      <tr key={tx.id} className="ms-table-row-interactive">
                        <td>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onInspectTransaction(tx.id)}
                              className="font-mono text-xs font-semibold underline-offset-2 hover:underline"
                              style={{ color: "var(--accent)" }}
                            >
                              {tx.reference}
                            </button>
                            {tx.isSimulated ? (
                              <span
                                className="rounded border px-1 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: "var(--info-bg)",
                                  borderColor: "var(--info-border)",
                                  color: "var(--info)",
                                }}
                              >
                                SIM
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <p className="font-mono text-xs whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                            {tx.fromAccount.code} <span style={{ color: "var(--text-muted)" }}>→</span> {tx.toAccount.code}
                          </p>
                          <p className="max-w-[145px] truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
                            {tx.fromAccount.holderName} → {tx.toAccount.holderName}
                          </p>
                        </td>
                        <td className="text-xs">{formatLabel(tx.channel)}</td>
                        <td className="font-mono text-xs whitespace-nowrap">
                          <span>{tx.ipAddress}</span>
                          <span className="ml-1" style={{ color: "var(--text-muted)" }}>
                            ({tx.ipCountry})
                          </span>
                          {tx.isVpnOrProxy ? (
                            <span className="ml-1.5 text-[10px] font-semibold" style={{ color: "var(--risk-critical)" }}>
                              VPN
                            </span>
                          ) : null}
                        </td>
                        <td className="text-right font-mono font-semibold tabular-nums whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                          {formatCurrencyExact(tx.amount)}
                        </td>
                        <td>
                          <RiskRuler score={tx.riskScore} level={tx.riskLevel} compact />
                        </td>
                        <td>
                          <StatusBadge status={tx.status} />
                        </td>
                        <td className="text-xs whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                          {formatDateTime(tx.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y md:hidden" style={{ borderColor: "var(--border-hairline)" }}>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="space-y-2 p-4">
                      <div className="ms-skeleton h-4 w-32" />
                      <div className="ms-skeleton h-4 w-48" />
                      <div className="ms-skeleton h-6 w-40" />
                    </div>
                  ))
                : items.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onInspectTransaction(tx.id)}
                      className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold" style={{ color: "var(--accent)" }}>
                          {tx.reference}
                          {tx.isSimulated ? " · SIM" : ""}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                          {formatCurrencyExact(tx.amount)}
                        </span>
                      </div>
                      <p className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                        {tx.fromAccount.code} → {tx.toAccount.code} · {formatLabel(tx.channel)}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                          <StatusBadge status={tx.status} />
                        </div>
                        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {formatDateTime(tx.createdAt)}
                        </span>
                      </div>
                    </button>
                  ))}
            </div>
          </>
        )}

        {/* Pagination */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <span>
            Page <strong className="font-mono" style={{ color: "var(--text-primary)" }}>{pagination.page}</strong> of{" "}
            <strong className="font-mono" style={{ color: "var(--text-primary)" }}>{pagination.totalPages}</strong>{" "}
            <span style={{ color: "var(--text-muted)" }}>({pagination.total} records)</span>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="ms-btn ms-btn-secondary min-h-[38px] px-3.5"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="ms-btn ms-btn-secondary min-h-[38px] px-3.5"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
