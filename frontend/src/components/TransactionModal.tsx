import { X, Zap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../api";
import type { Account, TransactionChannel, TransactionRecord } from "../types";

interface TransactionModalProps {
  open: boolean;
  accounts: Account[];
  onClose: () => void;
  onCreated: (tx: TransactionRecord) => void;
}

export function TransactionModal({ open, accounts, onClose, onCreated }: TransactionModalProps) {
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
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeFrom = fromAccountId || defaultFrom;
  const activeTo = toAccountId || defaultTo;

  const applyPreset = (preset: "normal" | "outlier" | "tor" | "offshore") => {
    setError(null);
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.createTransaction({
        fromAccountId: activeFrom,
        toAccountId: activeTo,
        amount: Number(amount),
        channel,
        description,
        ipAddress,
        ipCountry: ipCountry.toUpperCase(),
        destinationCountry: destinationCountry ? destinationCountry.toUpperCase() : undefined,
        isVpnOrProxy,
      });
      onCreated(res.transaction);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create transaction.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Create & Score Transaction</h2>
            <p className="text-xs text-slate-400">
              Processed by Node.js, scored by FastAPI risk engine, stored in PostgreSQL
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Zap className="h-3 w-3 text-cyan-400" /> Quick Presets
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
                  className="rounded-md border border-slate-700/80 bg-slate-900/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Source Account</span>
              <select
                value={activeFrom}
                onChange={(e) => setFromAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.code}>
                    {a.code} — {a.holderName} ({a.country})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Destination Account</span>
              <select
                value={activeTo}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.code}>
                    {a.code} — {a.holderName} ({a.country}){a.isWatchlisted ? " [WATCH]" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Amount (USD)</span>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Channel</span>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as TransactionChannel)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              >
                <option value="WIRE">WIRE</option>
                <option value="ACH">ACH</option>
                <option value="CARD">CARD</option>
                <option value="INSTANT">INSTANT</option>
                <option value="CRYPTO_BRIDGE">CRYPTO_BRIDGE</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-slate-400">Origin IP Address</span>
              <input
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-400">IP Country</span>
                <input
                  type="text"
                  maxLength={2}
                  required
                  value={ipCountry}
                  onChange={(e) => setIpCountry(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm uppercase text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-400">Dest Country</span>
                <input
                  type="text"
                  maxLength={2}
                  placeholder="Auto"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm uppercase text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-400">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={isVpnOrProxy}
              onChange={(e) => setIsVpnOrProxy(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500"
            />
            Flag origin IP as VPN / Proxy / TOR exit node
          </label>

          {error ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
            >
              {submitting ? "Scoring..." : "Submit Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
