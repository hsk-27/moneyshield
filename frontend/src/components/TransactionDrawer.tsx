import { AlertTriangle, ArrowRight, CheckCircle2, Clock, GitBranch, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import type { TransactionRecord } from "../types";
import { formatCurrencyExact, formatDateTime, RISK_STYLES } from "../utils/format";
import { RiskBadge, StatusBadge } from "./RiskBadge";

interface TransactionDrawerProps {
  transactionId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function TransactionDrawer({ transactionId, onClose, onUpdated }: TransactionDrawerProps) {
  const [tx, setTx] = useState<TransactionRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewedBy, setReviewedBy] = useState("COMPLIANCE_ANALYST");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!transactionId) {
      setTx(null);
      return;
    }
    setLoading(true);
    setMessage(null);
    api
      .getTransaction(transactionId)
      .then((res) => setTx(res.transaction))
      .catch((err) => setMessage(err instanceof Error ? err.message : "Failed to load transaction"))
      .finally(() => setLoading(false));
  }, [transactionId]);

  if (!transactionId) return null;

  const submitReview = async (status: "APPROVED" | "HELD" | "UNDER_REVIEW" | "BLOCKED" | "CLEARED") => {
    if (!tx) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await api.reviewTransaction(tx.id, {
        status,
        reviewNote: reviewNote.trim() || `Manual analyst action: set status to ${status}.`,
        reviewedBy: reviewedBy.trim() || "ANALYST",
      });
      setTx(res.transaction);
      setReviewNote("");
      setMessage(`Updated transaction ${tx.reference} to ${status}.`);
      onUpdated();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Review update failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const assessment = tx?.riskAssessment;
  const factors = assessment?.factors ?? [];
  const cycles = assessment?.detectedCycles ?? [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#090f1d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-mono text-base font-semibold text-white">{tx?.reference ?? "Loading..."}</h2>
              {tx ? <StatusBadge status={tx.status} /> : null}
              {tx?.isSimulated ? (
                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-300 border border-violet-500/25">
                  SIMULATED
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">Explainable Risk Inspection & Hold Management</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {loading || !tx ? (
            <div className="flex h-40 items-center justify-center text-sm text-slate-400">
              Loading transaction analysis...
            </div>
          ) : (
            <>
              {/* Score Hero Banner */}
              <div className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-slate-400">Composite Risk Score</p>
                  <div className="flex items-baseline gap-3">
                    <span className={`font-mono text-4xl font-bold tabular-nums ${RISK_STYLES[tx.riskLevel].text}`}>
                      {tx.riskScore.toFixed(1)}
                    </span>
                    <span className="text-sm text-slate-500">/ 100</span>
                    <RiskBadge level={tx.riskLevel} />
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{tx.riskSummary}</p>
                </div>
                <div className="shrink-0 rounded-lg border border-slate-700/70 bg-slate-900/80 px-4 py-3 text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Amount</p>
                  <p className="font-mono text-xl font-semibold text-white tabular-nums">
                    {formatCurrencyExact(tx.amount, tx.currency)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">{tx.channel}</p>
                </div>
              </div>

              {/* Disclaimer + Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3.5 py-2 text-[11px] text-amber-300/90">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Demonstration estimate — not a validated real-world fraud prediction.
                </span>
                <span className="font-mono text-slate-400">
                  {assessment?.modelVersion ?? "n/a"} · {assessment?.analysisLatencyMs?.toFixed(1) ?? "0"}ms
                </span>
              </div>

              {/* Transfer Route */}
              <div className="panel-subtle grid grid-cols-1 gap-3 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Sender</p>
                  <p className="font-medium text-slate-100">{tx.fromAccount.holderName}</p>
                  <p className="font-mono text-xs text-slate-400">
                    {tx.fromAccount.code} · {tx.fromAccount.country} · IP {tx.ipAddress} ({tx.ipCountry})
                  </p>
                  {tx.isVpnOrProxy ? (
                    <span className="mt-1 inline-block rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                      VPN / Proxy / TOR Flag
                    </span>
                  ) : null}
                </div>
                <ArrowRight className="hidden h-5 w-5 text-cyan-400 sm:block" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Recipient</p>
                  <p className="font-medium text-slate-100">{tx.toAccount.holderName}</p>
                  <p className="font-mono text-xs text-slate-400">
                    {tx.toAccount.code} · {tx.destinationCountry}
                  </p>
                  {tx.toAccount.isWatchlisted ? (
                    <span className="mt-1 inline-block rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                      Watchlisted Counterparty
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Explainable Risk Factors */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Explainable Risk Factors ({factors.length})
                </h3>
                <div className="space-y-2.5">
                  {factors.map((f) => {
                    const style = RISK_STYLES[f.severity];
                    return (
                      <div key={f.id} className="panel-subtle space-y-2 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-slate-100">{f.label}</span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                                {f.category}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-400">{f.summary}</p>
                          </div>
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <span className={`text-sm font-semibold ${style.text}`}>{f.rawScore.toFixed(0)}</span>
                            <span className="text-[11px] text-slate-500">/100</span>
                            <p className="text-[10px] text-slate-400">
                              +{(f.contribution).toFixed(1)} pts ({(f.weight * 100).toFixed(0)}%)
                            </p>
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${style.bar}`}
                            style={{ width: `${Math.min(100, Math.max(2, f.rawScore))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Detected Mule Cycles */}
              {cycles.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                    <GitBranch className="h-3.5 w-3.5" /> Detected Money-Mule Cycles
                  </h3>
                  {cycles.map((c) => (
                    <div key={c.cycle_id} className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-rose-300">
                          {c.cycle_id} ({c.length}-hop cycle)
                        </span>
                        <span className="font-mono text-xs text-rose-200">
                          {formatCurrencyExact(c.total_amount)} cycled · {(c.pass_through_ratio * 100).toFixed(1)}% retention
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-xs text-slate-100">{c.nodes.join(" → ")}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Analyst Review & Hold Controls */}
              <div className="panel space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Analyst Review & Hold Status
                  </h3>
                  {tx.reviewedBy ? (
                    <span className="text-[11px] text-slate-400">
                      Last reviewed by {tx.reviewedBy}
                    </span>
                  ) : null}
                </div>

                {tx.reviewNote ? (
                  <p className="rounded-md bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
                    Current note: {tx.reviewNote}
                  </p>
                ) : null}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={reviewedBy}
                    onChange={(e) => setReviewedBy(e.target.value)}
                    placeholder="Reviewer name"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Compliance note or rationale..."
                    className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={submitting}
                    onClick={() => submitReview("CLEARED")}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    Clear & Release
                  </button>
                  <button
                    disabled={submitting}
                    onClick={() => submitReview("APPROVED")}
                    className="rounded-lg border border-sky-500/30 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    disabled={submitting}
                    onClick={() => submitReview("UNDER_REVIEW")}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    Flag Under Review
                  </button>
                  <button
                    disabled={submitting}
                    onClick={() => submitReview("HELD")}
                    className="rounded-lg border border-orange-500/30 bg-orange-500/15 px-3 py-1.5 text-xs font-medium text-orange-300 hover:bg-orange-500/25 disabled:opacity-50"
                  >
                    Place Hold
                  </button>
                  <button
                    disabled={submitting}
                    onClick={() => submitReview("BLOCKED")}
                    className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    Block Transfer
                  </button>
                </div>

                {message ? (
                  <p className="flex items-center gap-1.5 text-xs text-cyan-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {message}
                  </p>
                ) : null}
              </div>

              {/* Audit Trail */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Clock className="h-3.5 w-3.5" /> Audit Ledger Events
                </h3>
                <div className="space-y-2">
                  {(tx.auditEvents ?? []).map((ev) => (
                    <div key={ev.id} className="panel-subtle flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-mono text-[10px] font-semibold text-cyan-400">{ev.eventType}</span>
                        <p className="mt-0.5 text-slate-300">{ev.summary}</p>
                      </div>
                      <div className="shrink-0 text-right text-[10px] text-slate-500">
                        <p>{ev.actor}</p>
                        <p>{formatDateTime(ev.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
