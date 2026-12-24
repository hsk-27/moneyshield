import { Download, Filter, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
import type { TransactionRecord } from "../types";
import { formatCurrencyExact, formatDateTime } from "../utils/format";

interface TransactionsPageProps {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
}

export function TransactionsPage({ refreshSignal, onInspectTransaction }: TransactionsPageProps) {
  const [items, setItems] = useState<TransactionRecord[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [channel, setChannel] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "amount" | "riskScore">("createdAt");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, [search, status, riskLevel, channel, sortBy, sortDir, page]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const exportCsv = () => {
    const header = ["Reference", "From", "To", "Amount", "Channel", "Status", "RiskScore", "RiskLevel", "IP", "DestCountry", "CreatedAt"];
    const rows = items.map((t) => [
      t.reference,
      t.fromAccount.code,
      t.toAccount.code,
      t.amount.toFixed(2),
      t.channel,
      t.status,
      t.riskScore.toFixed(1),
      t.riskLevel,
      t.ipAddress,
      t.destinationCountry,
      t.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "moneyshield-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Transaction Ledger</h2>
          <p className="mt-1 text-sm text-slate-400">
            Click any transaction row to inspect explainable risk factors, cycle paths, and hold controls
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search reference, account, IP, country..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <Filter className="hidden h-4 w-4 text-slate-500 sm:block" />

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="APPROVED">Approved</option>
          <option value="CLEARED">Cleared</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="HELD">Held</option>
          <option value="BLOCKED">Blocked</option>
        </select>

        <select
          value={riskLevel}
          onChange={(e) => {
            setPage(1);
            setRiskLevel(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="">All Risk Tiers</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          value={channel}
          onChange={(e) => {
            setPage(1);
            setChannel(e.target.value);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="">All Channels</option>
          <option value="WIRE">Wire</option>
          <option value="ACH">ACH</option>
          <option value="CARD">Card</option>
          <option value="INSTANT">Instant</option>
          <option value="CRYPTO_BRIDGE">Crypto Bridge</option>
        </select>

        <select
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => {
            const [sb, sd] = e.target.value.split(":");
            setSortBy(sb as "createdAt" | "amount" | "riskScore");
            setSortDir(sd as "asc" | "desc");
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="createdAt:desc">Newest First</option>
          <option value="riskScore:desc">Highest Risk</option>
          <option value="amount:desc">Largest Amount</option>
          <option value="amount:asc">Smallest Amount</option>
        </select>
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">From → To</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Origin IP</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Risk Score</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No transactions match current filters.
                  </td>
                </tr>
              ) : (
                items.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => onInspectTransaction(tx.id)}
                    className="cursor-pointer transition-colors hover:bg-slate-800/45"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono font-medium text-cyan-300">{tx.reference}</span>
                      {tx.isSimulated ? (
                        <span className="ml-1.5 rounded bg-violet-500/15 px-1 py-0.5 text-[9px] text-violet-300">
                          SIM
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-200">
                        <span className="font-mono text-[11px]">{tx.fromAccount.code}</span>
                        <span className="mx-1.5 text-slate-500">→</span>
                        <span className="font-mono text-[11px]">{tx.toAccount.code}</span>
                      </p>
                      <p className="max-w-[260px] truncate text-[11px] text-slate-500">
                        {tx.fromAccount.holderName} → {tx.toAccount.holderName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{tx.channel}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                      {tx.ipAddress} ({tx.ipCountry})
                      {tx.isVpnOrProxy ? (
                        <span className="ml-1 text-[10px] font-semibold text-rose-400">VPN</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-100 tabular-nums">
                      {formatCurrencyExact(tx.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-400">{formatDateTime(tx.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <span>
            Showing page <strong className="text-slate-200">{pagination.page}</strong> of{" "}
            <strong className="text-slate-200">{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-700 px-3 py-1 hover:bg-slate-800 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-700 px-3 py-1 hover:bg-slate-800 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
