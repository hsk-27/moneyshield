import { Activity, FlaskConical, Gauge, GitBranch, Globe, Play, RotateCcw, ShieldAlert, TrendingUp, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type RateLimitSnapshot } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
import { useToast } from "../components/Toast";
import { ErrorBanner, PageHeader } from "../components/ui";
import type { TransactionRecord } from "../types";
import { formatCurrencyExact } from "../utils/format";

interface SimulatorPageProps {
  onDataChanged: () => void;
  onInspectTransaction: (id: string) => void;
}

const SCENARIOS = [
  {
    key: "normal",
    title: "Normal Baseline Transfer",
    desc: "Routine low-risk business ACH between established US accounts.",
    icon: Activity,
    tone: { color: "var(--risk-low)", bg: "var(--risk-low-bg)", border: "var(--risk-low-border)" },
  },
  {
    key: "zscore_spike",
    title: "Amount Z-Score Outlier",
    desc: "$32,500 wire from a consumer account with typical $200–$3,000 history.",
    icon: TrendingUp,
    tone: { color: "var(--risk-medium)", bg: "var(--risk-medium-bg)", border: "var(--risk-medium-border)" },
  },
  {
    key: "velocity_burst",
    title: "Velocity Structuring Burst",
    desc: "Sends 4 rapid sub-$2,500 instant transfers across multiple destinations.",
    icon: Zap,
    tone: { color: "var(--risk-high)", bg: "var(--risk-high-bg)", border: "var(--risk-high-border)" },
  },
  {
    key: "mule_ring",
    title: "Money-Mule 3-Cycle Ring",
    desc: "Creates an A → B → C → A layering loop triggering three-color DFS detection.",
    icon: GitBranch,
    tone: { color: "var(--risk-critical)", bg: "var(--risk-critical-bg)", border: "var(--risk-critical-border)" },
  },
  {
    key: "ip_anomaly",
    title: "TOR Exit & Impossible Travel",
    desc: "Cross-border jump using shared anonymizer IP 185.220.102.7 (RU).",
    icon: Globe,
    tone: { color: "var(--info)", bg: "var(--info-bg)", border: "var(--info-border)" },
  },
  {
    key: "high_risk_destination",
    title: "Watchlisted Offshore Collector",
    desc: "$16,800 wire directed to frozen, watchlisted Belize collector ACC-4001.",
    icon: ShieldAlert,
    tone: { color: "var(--risk-critical)", bg: "var(--risk-critical-bg)", border: "var(--risk-critical-border)" },
  },
];

export function SimulatorPage({ onDataChanged, onInspectTransaction }: SimulatorPageProps) {
  const { notify } = useToast();
  const [runningScenario, setRunningScenario] = useState<string | null>(null);
  const [simResults, setSimResults] = useState<TransactionRecord[]>([]);
  const [simNotice, setSimNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [rlStatus, setRlStatus] = useState<{ api: RateLimitSnapshot; transactions: RateLimitSnapshot } | null>(null);
  const [probeLog, setProbeLog] = useState<
    Array<{ i: number; status: number; ok: boolean; remaining: string | null; retryAfter: string | null }>
  >([]);
  const [probing, setProbing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadRateLimit = useCallback(async () => {
    try {
      const res = await api.rateLimitStatus();
      setRlStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to read rate-limiter status.");
    }
  }, []);

  useEffect(() => {
    void loadRateLimit();
  }, [loadRateLimit]);

  const runScenario = async (key: string, title: string) => {
    setRunningScenario(key);
    setSimNotice(null);
    setError(null);
    try {
      const res = await api.runSimulation(key);
      setSimResults(res.transactions);
      const summary = `Simulated "${title}": created ${res.count} transaction(s) and ${res.alertsGenerated} alert(s).`;
      setSimNotice(summary);
      notify("success", "Simulation complete", `${res.count} transaction(s) scored and stored.`);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Simulation failed.";
      setError(msg);
      notify("error", "Simulation failed", msg);
    } finally {
      setRunningScenario(null);
    }
  };

  const runBurstTest = async (count: number) => {
    setProbing(true);
    setError(null);
    const logs: typeof probeLog = [];
    try {
      for (let i = 1; i <= count; i++) {
        const r = await api.rateLimitProbe();
        logs.push({ i, status: r.status, ok: r.ok, remaining: r.remaining, retryAfter: r.retryAfter });
        setProbeLog([...logs]);
      }
      await loadRateLimit();
      const rejected = logs.filter((l) => !l.ok).length;
      notify("info", `Sent ${count} burst probes`, `${count - rejected} allowed, ${rejected} rejected (429).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Burst probe failed.";
      setError(msg);
      notify("error", "Burst probe failed", msg);
    } finally {
      setProbing(false);
    }
  };

  const resetBuckets = async () => {
    try {
      const res = await api.rateLimitReset();
      setRlStatus({ api: res.api, transactions: res.transactions });
      setProbeLog([]);
      setConfirmReset(false);
      notify("success", "Rate-limit buckets reset");
    } catch (err) {
      notify("error", "Reset failed", err instanceof Error ? err.message : "Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulator & Rate Limits"
        description="Execute synthetic fraud scenarios through the full Node.js → FastAPI → PostgreSQL pipeline and exercise the token-bucket rate limiter."
      />

      {error ? <ErrorBanner message={error} onRetry={() => void loadRateLimit()} /> : null}

      {/* Scenarios */}
      <section aria-label="Simulation scenarios" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SCENARIOS.map((s) => {
          const Icon = s.icon;
          const busy = runningScenario === s.key;
          return (
            <div key={s.key} className="ms-surface flex flex-col justify-between p-5">
              <div>
                <div
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border"
                  style={{
                    backgroundColor: s.tone.bg,
                    borderColor: s.tone.border,
                    color: s.tone.color,
                  }}
                  aria-hidden="true"
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h2 className="mt-3 text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                  {s.title}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {s.desc}
                </p>
              </div>
              <button
                type="button"
                disabled={runningScenario !== null}
                onClick={() => void runScenario(s.key, s.title)}
                className="ms-btn ms-btn-secondary mt-4 min-h-[40px] w-full"
              >
                <Play className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
                {busy ? "Running pipeline..." : "Run Simulation"}
              </button>
            </div>
          );
        })}
      </section>

      {simNotice ? (
        <section className="ms-surface space-y-3 p-5" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--accent)" }}>
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            {simNotice}
          </p>
          {simResults.length > 0 ? (
            <div className="divide-y rounded-md border" style={{ borderColor: "var(--border-subtle)" }}>
              {simResults.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onInspectTransaction(tx.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left text-xs transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
                      {tx.reference}
                    </span>
                    <span style={{ color: "var(--text-secondary)" }}>{tx.description}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {formatCurrencyExact(tx.amount)}
                    </span>
                    <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                    <StatusBadge status={tx.status} />
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Token-Bucket Console */}
      <section className="ms-surface space-y-4 p-5" aria-label="Token-bucket rate limiter console">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              <Gauge className="h-4.5 w-4.5" style={{ color: "var(--accent)" }} aria-hidden="true" />
              Token-Bucket Rate Limiter Console
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              Probes invoke <code className="font-mono" style={{ color: "var(--accent)" }}>POST /api/simulate/rate-limit/probe</code> sharing the transaction-write bucket.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={probing}
              onClick={() => void runBurstTest(10)}
              className="ms-btn ms-btn-caution min-h-[38px]"
            >
              Send 10 Probes
            </button>
            <button
              type="button"
              disabled={probing}
              onClick={() => void runBurstTest(20)}
              className="ms-btn ms-btn-danger min-h-[38px]"
            >
              Send 20 Probes
            </button>
            <button
              type="button"
              disabled={probing}
              onClick={() => setConfirmReset(true)}
              className="ms-btn ms-btn-secondary min-h-[38px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {rlStatus ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[rlStatus.api, rlStatus.transactions].map((b) => (
              <div key={b.name} className="ms-surface-sunken space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>
                    {b.name}
                  </span>
                  <span className="font-mono" style={{ color: "var(--text-muted)" }}>
                    cap {b.capacity} · +{b.refillPerSec}/s refill
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 font-mono">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                      Allowed
                    </dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: "var(--risk-low)" }}>
                      {b.totalAllowed}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                      Rejected (429)
                    </dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: "var(--risk-critical)" }}>
                      {b.totalRejected}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                      Buckets
                    </dt>
                    <dd className="mt-0.5 text-lg font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {b.activeBuckets}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        ) : null}

        {probeLog.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" aria-live="polite">
            {probeLog.map((p) => (
              <span
                key={p.i}
                className="rounded border px-2 py-1 font-mono text-[11px] tabular-nums"
                style={{
                  backgroundColor: p.ok ? "var(--risk-low-bg)" : "var(--risk-critical-bg)",
                  borderColor: p.ok ? "var(--risk-low-border)" : "var(--risk-critical-border)",
                  color: p.ok ? "var(--risk-low)" : "var(--risk-critical)",
                }}
              >
                #{p.i}: {p.status} {p.ok ? `(rem ${p.remaining})` : `(retry ${p.retryAfter}s)`}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Reset token-bucket counters?"
        description="This clears active in-memory bucket counts and restores full capacity for both general API and transaction-write rate limiters."
        confirmLabel="Reset Buckets"
        tone="warning"
        onConfirm={() => void resetBuckets()}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
