import { AlertCircle, ChevronRight, Lock, Plus, Search, Unlock, Users, X } from "lucide-react";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { api } from "../api";
import { AccountDrawer } from "../components/AccountDrawer";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { AccountStatusBadge } from "../components/RiskBadge";
import { useToast } from "../components/Toast";
import { EmptyState, ErrorBanner, PageHeader } from "../components/ui";
import { useDialogA11y } from "../hooks/useDialogA11y";
import type { Account } from "../types";
import { formatCurrencyExact, formatLabel } from "../utils/format";

interface AccountsPageProps {
  refreshSignal: number;
  onAccountsChanged: () => void;
  onInspectTransaction: (id: string) => void;
}

export function AccountsPage({ refreshSignal, onAccountsChanged, onInspectTransaction }: AccountsPageProps) {
  const searchId = useId();
  const statusFilterId = useId();
  const modalTitleId = useId();
  const holderId = useId();
  const emailId = useId();
  const typeId = useId();
  const countryId = useId();
  const balanceId = useId();
  const watchId = useId();

  const { notify } = useToast();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [confirmFreeze, setConfirmFreeze] = useState<Account | null>(null);
  const [freezeBusy, setFreezeBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const createModalRef = useDialogA11y<HTMLDivElement>(showCreate, () => setShowCreate(false));
  const [holderName, setHolderName] = useState("");
  const [email, setEmail] = useState("");
  const [accountType, setAccountType] = useState("CHECKING");
  const [country, setCountry] = useState("US");
  const [balance, setBalance] = useState("35000");
  const [isWatchlisted, setIsWatchlisted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAccounts({
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setAccounts(res.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const executeFreezeToggle = async (account: Account) => {
    setFreezeBusy(true);
    const nextStatus = account.status === "FROZEN" ? "ACTIVE" : "FROZEN";
    try {
      await api.updateAccount(account.id, {
        status: nextStatus,
        reason: `Manual analyst action: ${nextStatus === "FROZEN" ? "frozen account" : "unfroze account"}.`,
      });
      notify(
        "success",
        nextStatus === "FROZEN" ? `Froze ${account.code}` : `Unfroze ${account.code}`,
        account.holderName
      );
      setConfirmFreeze(null);
      await load();
      onAccountsChanged();
    } catch (err) {
      notify("error", "Account status update failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setFreezeBusy(false);
    }
  };

  const toggleWatchlist = async (account: Account) => {
    try {
      const nextWatch = !account.isWatchlisted;
      await api.updateAccount(account.id, {
        isWatchlisted: nextWatch,
        reason: `Watchlist ${nextWatch ? "enabled" : "removed"} by analyst.`,
      });
      notify("info", `${account.code} watchlist ${nextWatch ? "enabled" : "removed"}`, account.holderName);
      await load();
      onAccountsChanged();
    } catch (err) {
      notify("error", "Watchlist update failed", err instanceof Error ? err.message : "Please try again.");
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (holderName.trim().length < 2) {
      setFormError("Enter a holder or entity name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (!/^[A-Za-z]{2}$/.test(country.trim())) {
      setFormError("Use a 2-letter ISO country code (e.g. US, GB, DE).");
      return;
    }
    const parsedBal = Number(balance);
    if (!Number.isFinite(parsedBal) || parsedBal < 0) {
      setFormError("Opening balance must be 0 or greater.");
      return;
    }

    setCreating(true);
    try {
      const res = await api.createAccount({
        holderName: holderName.trim(),
        email: email.trim(),
        accountType,
        country: country.trim().toUpperCase(),
        balance: parsedBal,
        isWatchlisted,
        isHighRiskJurisdiction: ["PA", "KY", "VG", "BZ", "SC", "CY", "IR", "KP"].includes(country.trim().toUpperCase()),
        baselineRisk: isWatchlisted ? 70 : 12,
      });
      notify("success", `Created ${res.account.code}`, res.account.holderName);
      setShowCreate(false);
      setHolderName("");
      setEmail("");
      setCountry("US");
      setBalance("35000");
      setIsWatchlisted(false);
      await load();
      onAccountsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create account.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Accounts Directory"
        description="Inspect balances, held funds, watchlist flags, and account status. Select any account to open its activity drawer."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate(true);
            }}
            className="ms-btn ms-btn-primary min-h-[40px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Account
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="ms-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search accounts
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search holder name, account code, email, country..."
            className="ms-input pl-9"
          />
        </div>
        <div>
          <label htmlFor={statusFilterId} className="sr-only">
            Filter accounts by status
          </label>
          <select
            id={statusFilterId}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ms-select w-full sm:w-auto"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="FROZEN">Frozen</option>
          </select>
        </div>
      </div>

      {loading && accounts.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="ms-surface space-y-3 p-4">
              <div className="ms-skeleton h-4 w-20" />
              <div className="ms-skeleton h-5 w-44" />
              <div className="ms-skeleton h-16 w-full" />
            </div>
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <div className="ms-surface">
          <EmptyState
            icon={Users}
            title="No accounts found"
            description="Adjust the search query or status filter to locate monitored entities."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((acc) => (
            <article key={acc.id} className="ms-surface flex flex-col justify-between p-4 transition-colors hover:border-[var(--border-strong)]">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold" style={{ color: "var(--accent)" }}>
                      {acc.code}
                    </p>
                    <h2 className="mt-0.5 truncate text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                      {acc.holderName}
                    </h2>
                    <p className="truncate text-xs" style={{ color: "var(--text-muted)" }}>
                      {acc.email}
                    </p>
                  </div>
                  <AccountStatusBadge status={acc.status} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span
                    className="rounded border px-2 py-0.5 font-medium"
                    style={{
                      backgroundColor: "var(--bg-surface-sunken)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {formatLabel(acc.accountType)}
                  </span>
                  <span
                    className="rounded border px-2 py-0.5 font-mono font-medium"
                    style={{
                      backgroundColor: "var(--bg-surface-sunken)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {acc.country}
                  </span>
                  {acc.isWatchlisted ? (
                    <span
                      className="rounded border px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor: "var(--risk-critical-bg)",
                        borderColor: "var(--risk-critical-border)",
                        color: "var(--risk-critical)",
                      }}
                    >
                      Watchlisted
                    </span>
                  ) : null}
                  {acc.isHighRiskJurisdiction ? (
                    <span
                      className="rounded border px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor: "var(--risk-medium-bg)",
                        borderColor: "var(--risk-medium-border)",
                        color: "var(--risk-medium)",
                      }}
                    >
                      High-Risk Jur.
                    </span>
                  ) : null}
                </div>

                <div className="ms-surface-sunken mt-4 grid grid-cols-2 divide-x p-3 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="pr-3">
                    <p className="text-[10px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                      Balance
                    </p>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatCurrencyExact(acc.balance)}
                    </p>
                  </div>
                  <div className="pl-3">
                    <p className="text-[10px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                      Held Funds
                    </p>
                    <p
                      className="mt-0.5 font-mono font-semibold tabular-nums"
                      style={{ color: acc.heldBalance > 0 ? "var(--risk-high)" : "var(--text-muted)" }}
                    >
                      {formatCurrencyExact(acc.heldBalance)}
                    </p>
                  </div>
                </div>
              </div>

              <div
                className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedAccountId(acc.id)}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  Ledger ({acc.txCount ?? 0})
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleWatchlist(acc)}
                    className="ms-btn ms-btn-secondary min-h-[34px] px-2.5 text-xs"
                  >
                    {acc.isWatchlisted ? "Unwatch" : "Watchlist"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmFreeze(acc)}
                    className={`ms-btn min-h-[34px] px-2.5 text-xs ${acc.status === "FROZEN" ? "ms-btn-success" : "ms-btn-danger"}`}
                  >
                    {acc.status === "FROZEN" ? (
                      <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {acc.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Account Detail Drawer */}
      <AccountDrawer
        accountId={selectedAccountId}
        onClose={() => setSelectedAccountId(null)}
        onInspectTransaction={onInspectTransaction}
        onRequestFreeze={(acc) => setConfirmFreeze(acc)}
        onToggleWatchlist={(acc) => void toggleWatchlist(acc)}
        refreshSignal={refreshSignal}
      />

      {/* Freeze/Unfreeze Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmFreeze)}
        title={confirmFreeze?.status === "FROZEN" ? `Unfreeze ${confirmFreeze.code}?` : `Freeze ${confirmFreeze?.code ?? "account"}?`}
        description={
          confirmFreeze?.status === "FROZEN"
            ? `Reactivating ${confirmFreeze.holderName} allows new outbound transfers subject to standard risk scoring.`
            : `Freezing ${confirmFreeze?.holderName ?? "this account"} blocks new non-simulated outbound transfers and records an audit event.`
        }
        confirmLabel={confirmFreeze?.status === "FROZEN" ? "Unfreeze Account" : "Freeze Account"}
        tone={confirmFreeze?.status === "FROZEN" ? "primary" : "danger"}
        busy={freezeBusy}
        onConfirm={() => {
          if (confirmFreeze) void executeFreezeToggle(confirmFreeze);
        }}
        onCancel={() => setConfirmFreeze(null)}
      />

      {/* Create Account Modal */}
      {showCreate ? (
        <div
          className="ms-backdrop-anim fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "var(--bg-backdrop)" }}
          onClick={() => setShowCreate(false)}
        >
          <div
            ref={createModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            tabIndex={-1}
            className="ms-surface ms-modal-anim w-full max-w-md overflow-hidden"
            style={{ boxShadow: "var(--shadow-lg)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <h2 id={modalTitleId} className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                Create Monitored Account
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close create account dialog"
                className="flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} noValidate className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label htmlFor={holderId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Holder / Entity Name
                </label>
                <input
                  id={holderId}
                  required
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="ms-input"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={emailId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Email
                </label>
                <input
                  id={emailId}
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="ms-input"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor={typeId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Type
                  </label>
                  <select
                    id={typeId}
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="ms-select w-full"
                  >
                    <option value="CHECKING">Checking</option>
                    <option value="SAVINGS">Savings</option>
                    <option value="BUSINESS">Business</option>
                    <option value="MERCHANT">Merchant</option>
                    <option value="SHELL">Shell</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={countryId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Country
                  </label>
                  <input
                    id={countryId}
                    required
                    maxLength={2}
                    value={country}
                    onChange={(e) => setCountry(e.target.value.toUpperCase())}
                    className="ms-input font-mono uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={balanceId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Balance ($)
                  </label>
                  <input
                    id={balanceId}
                    required
                    type="number"
                    min="0"
                    value={balance}
                    onChange={(e) => setBalance(e.target.value)}
                    className="ms-input font-mono tabular-nums"
                  />
                </div>
              </div>

              <label
                htmlFor={watchId}
                className="ms-surface-sunken flex min-h-[42px] cursor-pointer items-center gap-2.5 px-3 py-2 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <input
                  id={watchId}
                  type="checkbox"
                  checked={isWatchlisted}
                  onChange={(e) => setIsWatchlisted(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                Add immediately to watchlist
              </label>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: "var(--risk-critical-bg)",
                    borderColor: "var(--risk-critical-border)",
                    color: "var(--risk-critical)",
                  }}
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                <button type="button" onClick={() => setShowCreate(false)} className="ms-btn ms-btn-secondary min-h-[40px]">
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="ms-btn ms-btn-primary min-h-[40px]">
                  {creating ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
