import { Lock, Plus, Search, Unlock, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { AccountStatusBadge } from "../components/RiskBadge";
import type { Account } from "../types";
import { formatCurrencyExact } from "../utils/format";

interface AccountsPageProps {
  refreshSignal: number;
  onAccountsChanged: () => void;
}

export function AccountsPage({ refreshSignal, onAccountsChanged }: AccountsPageProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [holderName, setHolderName] = useState("");
  const [email, setEmail] = useState("");
  const [accountType, setAccountType] = useState("CHECKING");
  const [country, setCountry] = useState("US");
  const [balance, setBalance] = useState("35000");
  const [isWatchlisted, setIsWatchlisted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api.getAccounts({ search: search || undefined });
    setAccounts(res.accounts);
  }, [search]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const toggleFreeze = async (account: Account) => {
    const nextStatus = account.status === "FROZEN" ? "ACTIVE" : "FROZEN";
    await api.updateAccount(account.id, {
      status: nextStatus,
      reason: `Manual analyst action: ${nextStatus === "FROZEN" ? "frozen account" : "unfroze account"}.`,
    });
    await load();
    onAccountsChanged();
  };

  const toggleWatchlist = async (account: Account) => {
    await api.updateAccount(account.id, {
      isWatchlisted: !account.isWatchlisted,
      reason: `Watchlist ${!account.isWatchlisted ? "enabled" : "removed"} by analyst.`,
    });
    await load();
    onAccountsChanged();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAccount({
        holderName,
        email,
        accountType,
        country: country.toUpperCase(),
        balance: Number(balance),
        isWatchlisted,
        isHighRiskJurisdiction: ["PA", "KY", "VG", "BZ", "SC", "CY", "IR", "KP"].includes(country.toUpperCase()),
        baselineRisk: isWatchlisted ? 70 : 12,
      });
      setShowCreate(false);
      setHolderName("");
      setEmail("");
      await load();
      onAccountsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Accounts Directory</h2>
          <p className="mt-1 text-sm text-slate-400">
            Manage balances, held funds, watchlist flags, and freeze status across all monitored entities
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts..."
              className="rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Plus className="h-3.5 w-3.5" /> Add Account
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((acc) => (
          <div key={acc.id} className="panel flex flex-col justify-between p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-cyan-400">{acc.code}</p>
                  <h3 className="mt-0.5 text-sm font-semibold text-white">{acc.holderName}</h3>
                  <p className="text-[11px] text-slate-400">{acc.email}</p>
                </div>
                <AccountStatusBadge status={acc.status} />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
                <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                  {acc.accountType}
                </span>
                <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-slate-300">
                  {acc.country}
                </span>
                {acc.isWatchlisted ? (
                  <span className="rounded border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 font-medium text-rose-300">
                    WATCHLISTED
                  </span>
                ) : null}
                {acc.isHighRiskJurisdiction ? (
                  <span className="rounded border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-medium text-amber-300">
                    HIGH-RISK JURIS.
                  </span>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Balance</p>
                  <p className="font-mono font-semibold text-slate-100 tabular-nums">
                    {formatCurrencyExact(acc.balance)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Held Funds</p>
                  <p className={`font-mono font-semibold tabular-nums ${acc.heldBalance > 0 ? "text-orange-400" : "text-slate-400"}`}>
                    {formatCurrencyExact(acc.heldBalance)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
              <span className="font-mono text-[11px] text-slate-400">
                {acc.txCount ?? 0} txns · base risk {acc.baselineRisk}
              </span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => void toggleWatchlist(acc)}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  {acc.isWatchlisted ? "Unwatch" : "Watchlist"}
                </button>
                <button
                  onClick={() => void toggleFreeze(acc)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                    acc.status === "FROZEN"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  }`}
                >
                  {acc.status === "FROZEN" ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                  {acc.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showCreate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="panel w-full max-w-md">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="text-sm font-semibold text-white">Create Monitored Account</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 p-5 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400">Holder / Entity Name</span>
                <input
                  required
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">Type</span>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white"
                  >
                    <option value="CHECKING">CHECKING</option>
                    <option value="SAVINGS">SAVINGS</option>
                    <option value="BUSINESS">BUSINESS</option>
                    <option value="MERCHANT">MERCHANT</option>
                    <option value="SHELL">SHELL</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Country</span>
                  <input
                    required
                    maxLength={2}
                    value={country}
                    onChange={(e) => setCountry(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 font-mono text-xs uppercase text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Opening Balance</span>
                  <input
                    required
                    type="number"
                    min="0"
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 font-mono text-xs text-white"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 pt-1 text-slate-300">
                <input
                  type="checkbox"
                  checked={isWatchlisted}
                  onChange={(e) => setIsWatchlisted(e.target.checked)}
                />
                Add immediately to watchlist
              </label>
              {error ? <p className="text-rose-400">{error}</p> : null}
              <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300"
                >
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
