import { AlertCircle, X, Zap } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { api } from "../api";
import { useDialogA11y } from "../hooks/useDialogA11y";
import type { Account, TransactionChannel, TransactionRecord } from "../types";
import { useToast } from "./Toast";

interface TransactionModalProps {
  open: boolean;
  accounts: Account[];
  onClose: () => void;
  onCreated: (tx: TransactionRecord) => void;
}

interface FieldErrors {
  fromAccountId?: string;
  toAccountId?: string;
  amount?: string;
  ipAddress?: string;
  ipCountry?: string;
  destinationCountry?: string;
}

export function TransactionModal({ open, accounts, onClose, onCreated }: TransactionModalProps) {
  const titleId = useId();
  const descId = useId();
  const fromId = useId();
  const toId = useId();
  const amtId = useId();
  const chanId = useId();
  const ipId = useId();
  const ipCountryId = useId();
  const destCountryId = useId();
  const descInputId = useId();
  const vpnId = useId();

  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);
  const { notify } = useToast();

  const defaultFrom = accounts[0]?.code ?? "";
  const defaultTo = accounts[1]?.code ?? "";

  const [fromAccountId, setFromAccountId] = useState(defaultFrom);
  const [toAccountId, setToAccountId] = useState(defaultTo);
  const [amount, setAmount] = useState("1250");
  const [channel, setChannel] = useState<TransactionChannel>("WIRE");
  const [description, setDescription] = useState("Vendor settlement transfer");
  const [ipAddress, setIpAddress] = useState("203.0.113.10");
  const [ipCountry, setIpCountry] = useState("US");
  const [destinationCountry, setDestinationCountry] = useState("");
  const [isVpnOrProxy, setIsVpnOrProxy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setFieldErrors({});
      if (!fromAccountId && defaultFrom) setFromAccountId(defaultFrom);
      if (!toAccountId && defaultTo) setToAccountId(defaultTo);
    }
  }, [open, fromAccountId, toAccountId, defaultFrom, defaultTo]);

  if (!open) return null;

  const activeFrom = fromAccountId || defaultFrom;
  const activeTo = toAccountId || defaultTo;

  const applyPreset = (preset: "normal" | "outlier" | "tor" | "offshore") => {
    setError(null);
    setFieldErrors({});
    if (preset === "normal") {
      setFromAccountId("ACC-1001");
      setToAccountId("ACC-1008");
      setAmount("850");
      setChannel("ACH");
      setDescription("Monthly logistics supply payment");
      setIpAddress("203.0.113.10");
      setIpCountry("US");
      setDestinationCountry("US");
      setIsVpnOrProxy(false);
    } else if (preset === "outlier") {
      setFromAccountId("ACC-1002");
      setToAccountId("ACC-1004");
      setAmount("28500");
      setChannel("WIRE");
      setDescription("Unexpected high-value wire spike");
      setIpAddress("198.51.100.12");
      setIpCountry("US");
      setDestinationCountry("US");
      setIsVpnOrProxy(false);
    } else if (preset === "tor") {
      setFromAccountId("ACC-1005");
      setToAccountId("ACC-3003");
      setAmount("7900");
      setChannel("CRYPTO_BRIDGE");
      setDescription("Urgent offshore relay via TOR");
      setIpAddress("185.220.102.7");
      setIpCountry("RU");
      setDestinationCountry("SC");
      setIsVpnOrProxy(true);
    } else {
      setFromAccountId("ACC-1001");
      setToAccountId("ACC-4001");
      setAmount("19500");
      setChannel("WIRE");
      setDescription("Transfer to watchlisted collector");
      setIpAddress("203.0.113.10");
      setIpCountry("US");
      setDestinationCountry("BZ");
      setIsVpnOrProxy(false);
    }
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!activeFrom) next.fromAccountId = "Select a source account.";
    if (!activeTo) next.toAccountId = "Select a destination account.";
    if (activeFrom && activeTo && activeFrom === activeTo) {
      next.toAccountId = "Destination must differ from source account.";
    }
    const parsedAmt = Number(amount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      next.amount = "Enter an amount greater than 0.";
    } else if (parsedAmt > 10_000_000) {
      next.amount = "Amount cannot exceed $10,000,000.";
    }
    if (ipAddress.trim().length < 7) {
      next.ipAddress = "Enter a valid IPv4 or IPv6 address.";
    }
    if (!/^[A-Za-z]{2}$/.test(ipCountry.trim())) {
      next.ipCountry = "Use 2-letter ISO code (e.g. US).";
    }
    if (destinationCountry.trim() && !/^[A-Za-z]{2}$/.test(destinationCountry.trim())) {
      next.destinationCountry = "Use 2-letter ISO code or leave blank.";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await api.createTransaction({
        fromAccountId: activeFrom,
        toAccountId: activeTo,
        amount: Number(amount),
        channel,
        description: description.trim(),
        ipAddress: ipAddress.trim(),
        ipCountry: ipCountry.trim().toUpperCase(),
        destinationCountry: destinationCountry.trim() ? destinationCountry.trim().toUpperCase() : undefined,
        isVpnOrProxy,
      });
      notify(
        "success",
        `Transaction ${res.transaction.reference} scored ${res.transaction.riskScore.toFixed(1)}`,
        `Status set to ${res.transaction.status.replace("_", " ")} (${res.transaction.riskLevel}).`
      );
      onCreated(res.transaction);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to create transaction.";
      setError(msg);
      notify("error", "Transaction submission failed", msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="ms-backdrop-anim fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-4"
      style={{ backgroundColor: "var(--bg-backdrop)" }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="ms-surface ms-modal-anim my-auto w-full max-w-xl overflow-hidden"
        style={{ boxShadow: "var(--shadow-lg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 id={titleId} className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Create &amp; Score Transaction
            </h2>
            <p id={descId} className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              Processed by Node.js, scored by FastAPI, persisted to PostgreSQL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5 sm:p-6">
          {/* Quick Presets */}
          <div className="space-y-2">
            <p
              className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase"
              style={{ color: "var(--text-muted)" }}
            >
              <Zap className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              Test Presets
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { key: "normal", label: "Normal ACH" },
                { key: "outlier", label: "Z-Score Spike" },
                { key: "tor", label: "TOR / Geo Hop" },
                { key: "offshore", label: "Watchlist Dest" },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p.key as "normal" | "outlier" | "tor" | "offshore")}
                  className="ms-btn ms-btn-secondary min-h-[38px] px-2.5 text-xs"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={fromId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Source Account
              </label>
              <select
                id={fromId}
                value={activeFrom}
                onChange={(e) => setFromAccountId(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fromAccountId)}
                className="ms-select w-full"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.code}>
                    {a.code} — {a.holderName} ({a.country})
                  </option>
                ))}
              </select>
              {fieldErrors.fromAccountId ? (
                <p className="text-xs font-medium" style={{ color: "var(--risk-critical)" }}>
                  {fieldErrors.fromAccountId}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={toId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Destination Account
              </label>
              <select
                id={toId}
                value={activeTo}
                onChange={(e) => setToAccountId(e.target.value)}
                aria-invalid={Boolean(fieldErrors.toAccountId)}
                className="ms-select w-full"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.code}>
                    {a.code} — {a.holderName} ({a.country}){a.isWatchlisted ? " [WATCH]" : ""}
                  </option>
                ))}
              </select>
              {fieldErrors.toAccountId ? (
                <p className="text-xs font-medium" style={{ color: "var(--risk-critical)" }}>
                  {fieldErrors.toAccountId}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={amtId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Amount (USD)
              </label>
              <input
                id={amtId}
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={Boolean(fieldErrors.amount)}
                className="ms-input font-mono tabular-nums"
              />
              {fieldErrors.amount ? (
                <p className="text-xs font-medium" style={{ color: "var(--risk-critical)" }}>
                  {fieldErrors.amount}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={chanId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Channel
              </label>
              <select
                id={chanId}
                value={channel}
                onChange={(e) => setChannel(e.target.value as TransactionChannel)}
                className="ms-select w-full"
              >
                <option value="WIRE">Wire Transfer</option>
                <option value="ACH">ACH</option>
                <option value="CARD">Card</option>
                <option value="INSTANT">Instant</option>
                <option value="CRYPTO_BRIDGE">Crypto Bridge</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={ipId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                Origin IP Address
              </label>
              <input
                id={ipId}
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                aria-invalid={Boolean(fieldErrors.ipAddress)}
                className="ms-input font-mono"
              />
              {fieldErrors.ipAddress ? (
                <p className="text-xs font-medium" style={{ color: "var(--risk-critical)" }}>
                  {fieldErrors.ipAddress}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor={ipCountryId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  IP Country
                </label>
                <input
                  id={ipCountryId}
                  type="text"
                  maxLength={2}
                  required
                  value={ipCountry}
                  onChange={(e) => setIpCountry(e.target.value.toUpperCase())}
                  aria-invalid={Boolean(fieldErrors.ipCountry)}
                  className="ms-input font-mono uppercase"
                />
                {fieldErrors.ipCountry ? (
                  <p className="text-[11px] font-medium" style={{ color: "var(--risk-critical)" }}>
                    {fieldErrors.ipCountry}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <label htmlFor={destCountryId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Dest Country
                </label>
                <input
                  id={destCountryId}
                  type="text"
                  maxLength={2}
                  placeholder="Auto"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value.toUpperCase())}
                  aria-invalid={Boolean(fieldErrors.destinationCountry)}
                  className="ms-input font-mono uppercase"
                />
                {fieldErrors.destinationCountry ? (
                  <p className="text-[11px] font-medium" style={{ color: "var(--risk-critical)" }}>
                    {fieldErrors.destinationCountry}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={descInputId} className="block text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              Description
            </label>
            <input
              id={descInputId}
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="ms-input"
            />
          </div>

          <label
            htmlFor={vpnId}
            className="ms-surface-sunken flex min-h-[44px] cursor-pointer items-center gap-3 px-3.5 py-2.5 text-[13px]"
            style={{ color: "var(--text-secondary)" }}
          >
            <input
              id={vpnId}
              type="checkbox"
              checked={isVpnOrProxy}
              onChange={(e) => setIsVpnOrProxy(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent)]"
            />
            <span>Flag origin IP as VPN / Proxy / TOR exit node</span>
          </label>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border px-3.5 py-2.5 text-[13px]"
              style={{
                backgroundColor: "var(--risk-critical-bg)",
                borderColor: "var(--risk-critical-border)",
                color: "var(--risk-critical)",
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-center justify-end gap-2 border-t pt-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button type="button" onClick={onClose} className="ms-btn ms-btn-secondary min-h-[40px]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="ms-btn ms-btn-primary min-h-[40px]">
              {submitting ? "Scoring..." : "Submit Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
