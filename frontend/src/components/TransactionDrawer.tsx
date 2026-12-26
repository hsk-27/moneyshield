import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  GitBranch,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { api } from "../api";
import { useDialogA11y } from "../hooks/useDialogA11y";
import type { TransactionRecord } from "../types";
import { formatCurrencyExact, formatDateTime, formatLabel, RISK_TONE } from "../utils/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { RiskBadge, StatusBadge } from "./RiskBadge";
import { RiskRuler } from "./RiskRuler";
import { SkeletonLine } from "./Skeleton";
import { useToast } from "./Toast";
import { ErrorBanner } from "./ui";

interface TransactionDrawerProps {
  transactionId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}

type ReviewAction = "APPROVED" | "HELD" | "UNDER_REVIEW" | "BLOCKED" | "CLEARED";

export function TransactionDrawer({ transactionId, onClose, onUpdated }: TransactionDrawerProps) {
  const titleId = useId();
  const reviewerId = useId();
  const noteId = useId();
  const drawerRef = useDialogA11y<HTMLDivElement>(Boolean(transactionId), onClose);
  const { notify } = useToast();

  const [tx, setTx] = useState<TransactionRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewedBy, setReviewedBy] = useState("COMPLIANCE_ANALYST");
  const [submitting, setSubmitting] = useState<ReviewAction | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadTransaction = async (id: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getTransaction(id);
      setTx(res.transaction);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load transaction details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!transactionId) {
      setTx(null);
      setLoadError(null);
      setConfirmBlock(false);
      return;
    }
    void loadTransaction(transactionId);
  }, [transactionId]);

  if (!transactionId) return null;

  const submitReview = async (status: ReviewAction) => {
    if (!tx) return;
    setSubmitting(status);
    try {
      const res = await api.reviewTransaction(tx.id, {
        status,
        reviewNote: reviewNote.trim() || `Manual analyst action: set status to ${status}.`,
        reviewedBy: reviewedBy.trim() || "COMPLIANCE_ANALYST",
      });
      setTx(res.transaction);
      setReviewNote("");
      setConfirmBlock(false);
      notify("success", `Transaction ${tx.reference} updated`, `Status changed to ${formatLabel(status)}.`);
      onUpdated();
    } catch (err) {
      notify("error", "Review update failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setSubmitting(null);
    }
  };

  const copyReference = async () => {
    if (!tx) return;
    try {
      await navigator.clipboard.writeText(tx.reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify("error", "Could not copy reference");
    }
  };

  const assessment = tx?.riskAssessment;
  const factors = assessment?.factors ?? [];
  const cycles = assessment?.detectedCycles ?? [];

  return (
    <>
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
          className="ms-drawer-anim flex h-full w-full max-w-2xl flex-col border-l"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
            boxShadow: "var(--shadow-lg)",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Header */}
          <div
            className="flex shrink-0 items-start justify-between gap-3 border-b px-5 py-4 sm:px-6"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={titleId} className="font-mono text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                  {tx?.reference ?? "Transaction Detail"}
                </h2>
                {tx ? (
                  <button
                    type="button"
                    onClick={() => void copyReference()}
                    aria-label="Copy transaction reference"
                    className="flex h-7 w-7 items-center justify-center rounded border transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                  >
                    {copied ? <Check className="h-3.5 w-3.5" style={{ color: "var(--risk-low)" }} /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                ) : null}
                {tx ? <StatusBadge status={tx.status} /> : null}
                {tx?.isSimulated ? (
                  <span
                    className="rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide"
                    style={{
                      backgroundColor: "var(--info-bg)",
                      borderColor: "var(--info-border)",
                      color: "var(--info)",
                    }}
                  >
                    SIMULATED
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                Explainable risk decomposition, policy thresholds, and hold controls
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transaction drawer"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
            {loadError ? (
              <ErrorBanner message={loadError} onRetry={() => void loadTransaction(transactionId)} />
            ) : loading || !tx ? (
              <div className="space-y-4" aria-busy="true">
                <SkeletonLine className="h-36 w-full" />
                <SkeletonLine className="h-24 w-full" />
                <SkeletonLine className="h-48 w-full" />
              </div>
            ) : (
              <>
                {/* Signature Composite Score & Threshold Ruler */}
                <div className="ms-surface space-y-4 p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                        Composite Risk Score
                      </p>
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span
                          className="font-mono text-4xl font-bold tracking-tight tabular-nums"
                          style={{ color: RISK_TONE[tx.riskLevel].text }}
                        >
                          {tx.riskScore.toFixed(1)}
                        </span>
                        <span className="font-mono text-sm" style={{ color: "var(--text-muted)" }}>
                          / 100
                        </span>
                        <RiskBadge level={tx.riskLevel} />
                      </div>
                    </div>
                    <div
                      className="ms-surface-sunken shrink-0 px-4 py-2.5 sm:text-right"
                    >
                      <p className="text-[10px] font-semibold tracking-[0.05em] uppercase" style={{ color: "var(--text-muted)" }}>
                        Transfer Amount
                      </p>
                      <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                        {formatCurrencyExact(tx.amount, tx.currency)}
                      </p>
                      <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {formatLabel(tx.channel)} · Recommended: {tx.recommendedAction}
                      </p>
                    </div>
                  </div>

                  <RiskRuler score={tx.riskScore} level={tx.riskLevel} />

                  <p className="text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {tx.riskSummary}
                  </p>
                </div>

                {/* Provenance Disclaimer */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-[11px]"
                  style={{
                    backgroundColor: "var(--risk-medium-bg)",
                    borderColor: "var(--risk-medium-border)",
                    color: "var(--risk-medium)",
                  }}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Demonstration estimate — not a validated real-world fraud prediction.
                  </span>
                  <span className="font-mono" style={{ color: "var(--text-secondary)" }}>
                    {assessment?.modelVersion ?? "n/a"} · {assessment?.analysisLatencyMs?.toFixed(1) ?? "0"} ms
                  </span>
                </div>

                {/* Counterparty Route */}
                <div className="ms-surface grid grid-cols-1 gap-4 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.05em] uppercase" style={{ color: "var(--text-muted)" }}>
                      Originating Account
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                      {tx.fromAccount.holderName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                      {tx.fromAccount.code} · {tx.fromAccount.country}
                    </p>
                    <p className="mt-0.5 font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                      IP {tx.ipAddress} ({tx.ipCountry})
                    </p>
                    {tx.isVpnOrProxy ? (
                      <span
                        className="mt-1.5 inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--risk-critical-bg)",
                          borderColor: "var(--risk-critical-border)",
                          color: "var(--risk-critical)",
                        }}
                      >
                        VPN / Proxy / TOR Flag
                      </span>
                    ) : null}
                  </div>
                  <ArrowRight className="hidden h-4 w-4 sm:block" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.05em] uppercase" style={{ color: "var(--text-muted)" }}>
                      Beneficiary Account
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                      {tx.toAccount.holderName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                      {tx.toAccount.code} · {tx.destinationCountry}
                    </p>
                    {tx.description ? (
                      <p className="mt-0.5 truncate text-xs" style={{ color: "var(--text-muted)" }}>
                        {tx.description}
                      </p>
                    ) : null}
                    {tx.toAccount.isWatchlisted ? (
                      <span
                        className="mt-1.5 inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--risk-critical-bg)",
                          borderColor: "var(--risk-critical-border)",
                          color: "var(--risk-critical)",
                        }}
                      >
                        Watchlisted Counterparty
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Explainable Risk Factors */}
                <section aria-label="Explainable risk factors" className="space-y-2.5">
                  <h3 className="text-xs font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-secondary)" }}>
                    Explainable Risk Factors ({factors.length})
                  </h3>
                  <div className="ms-surface divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                    {factors.map((f) => {
                      const tone = RISK_TONE[f.severity];
                      return (
                        <div key={f.id} className="space-y-2 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>
                                  {f.label}
                                </span>
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                  style={{
                                    backgroundColor: "var(--bg-surface-sunken)",
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  {f.category}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                                {f.summary}
                              </p>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              <span className="text-sm font-semibold" style={{ color: tone.text }}>
                                {f.rawScore.toFixed(0)}
                              </span>
                              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                                /100
                              </span>
                              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                                +{f.contribution.toFixed(1)} pts ({(f.weight * 100).toFixed(0)}%)
                              </p>
                            </div>
                          </div>
                          <div
                            className="h-1.5 w-full overflow-hidden rounded-full"
                            style={{ backgroundColor: "var(--bg-surface-sunken)" }}
                            aria-hidden="true"
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(2, f.rawScore))}%`,
                                backgroundColor: tone.bar,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Detected Mule Cycles */}
                {cycles.length > 0 ? (
                  <section aria-label="Detected money-mule cycles" className="space-y-2.5">
                    <h3
                      className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.04em] uppercase"
                      style={{ color: "var(--risk-critical)" }}
                    >
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                      Detected Money-Mule Cycles
                    </h3>
                    {cycles.map((c) => (
                      <div
                        key={c.cycle_id}
                        className="rounded-lg border p-4"
                        style={{
                          backgroundColor: "var(--risk-critical-bg)",
                          borderColor: "var(--risk-critical-border)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold" style={{ color: "var(--risk-critical)" }}>
                            {c.cycle_id} ({c.length}-hop cycle)
                          </span>
                          <span className="font-mono text-xs" style={{ color: "var(--text-primary)" }}>
                            {formatCurrencyExact(c.total_amount)} cycled · {(c.pass_through_ratio * 100).toFixed(1)}% retention
                          </span>
                        </div>
                        <p className="mt-2 break-words font-mono text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                          {c.nodes.join(" → ")}
                        </p>
                      </div>
                    ))}
                  </section>
                ) : null}

                {/* Analyst Review & Hold Status */}
                <section aria-label="Analyst review controls" className="ms-surface space-y-3.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.04em] uppercase"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <ShieldCheck className="h-4 w-4" style={{ color: "var(--accent)" }} aria-hidden="true" />
                      Analyst Review &amp; Hold Decision
                    </h3>
                    {tx.reviewedBy ? (
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        Last reviewed by <span className="font-mono font-medium">{tx.reviewedBy}</span>
                      </span>
                    ) : null}
                  </div>

                  {tx.reviewNote ? (
                    <p
                      className="ms-surface-sunken px-3 py-2 text-xs leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Current note: {tx.reviewNote}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label htmlFor={reviewerId} className="block text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                        Reviewer
                      </label>
                      <input
                        id={reviewerId}
                        type="text"
                        value={reviewedBy}
                        onChange={(e) => setReviewedBy(e.target.value)}
                        className="ms-input text-xs"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label htmlFor={noteId} className="block text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                        Compliance Note
                      </label>
                      <input
                        id={noteId}
                        type="text"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Decision rationale or verification details..."
                        className="ms-input text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => void submitReview("CLEARED")}
                      className="ms-btn ms-btn-success min-h-[38px]"
                    >
                      {submitting === "CLEARED" ? "Clearing..." : "Clear & Release"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => void submitReview("APPROVED")}
                      className="ms-btn ms-btn-info min-h-[38px]"
                    >
                      {submitting === "APPROVED" ? "Approving..." : "Approve"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => void submitReview("UNDER_REVIEW")}
                      className="ms-btn ms-btn-caution min-h-[38px]"
                    >
                      {submitting === "UNDER_REVIEW" ? "Flagging..." : "Under Review"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => void submitReview("HELD")}
                      className="ms-btn ms-btn-warning min-h-[38px]"
                    >
                      {submitting === "HELD" ? "Holding..." : "Place Hold"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => setConfirmBlock(true)}
                      className="ms-btn ms-btn-danger min-h-[38px]"
                    >
                      Block Transfer
                    </button>
                  </div>
                </section>

                {/* Audit Trail */}
                <section aria-label="Audit ledger events" className="space-y-2.5">
                  <h3
                    className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.04em] uppercase"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Audit Ledger Events ({tx.auditEvents?.length ?? 0})
                  </h3>
                  <div className="ms-surface divide-y" style={{ borderColor: "var(--border-hairline)" }}>
                    {(tx.auditEvents ?? []).length === 0 ? (
                      <p className="px-4 py-5 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                        No audit events recorded for this transaction.
                      </p>
                    ) : (
                      (tx.auditEvents ?? []).map((ev) => (
                        <div key={ev.id} className="flex flex-col gap-1 px-4 py-3 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                          <div className="min-w-0">
                            <span
                              className="font-mono text-[11px] font-semibold"
                              style={{ color: "var(--accent)" }}
                            >
                              {ev.eventType}
                            </span>
                            <p className="mt-0.5 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                              {ev.summary}
                            </p>
                          </div>
                          <div className="shrink-0 font-mono text-[11px] sm:text-right" style={{ color: "var(--text-muted)" }}>
                            <p>{ev.actor}</p>
                            <p>{formatDateTime(ev.createdAt)}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmBlock}
        title={`Block ${tx?.reference ?? "transaction"}?`}
        description="Blocking marks this transfer as blocked, releases any held funds back from hold without settling to the beneficiary, resolves open alerts, and records an immutable audit event."
        confirmLabel="Confirm Block"
        tone="danger"
        busy={submitting === "BLOCKED"}
        onConfirm={() => void submitReview("BLOCKED")}
        onCancel={() => setConfirmBlock(false)}
      />
    </>
  );
}
