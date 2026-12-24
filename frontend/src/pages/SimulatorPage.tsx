import { Activity, FlaskConical, Gauge, GitBranch, Globe, Play, RotateCcw, ShieldAlert, TrendingUp, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type RateLimitSnapshot } from "../api";
import { RiskBadge, StatusBadge } from "../components/RiskBadge";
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
    tone: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300",
  },
  {
    key: "zscore_spike",
    title: "Amount Z-Score Outlier",
    desc: "$32,500 wire from a consumer account with typical $200–$3,000 history.",
    icon: TrendingUp,
    tone: "border-amber-500/30 bg-amber-500/5 text-amber-300",
  },
  {
    key: "velocity_burst",
    title: "Velocity Structuring Burst",
    desc: "Fires 4 rapid sub-$2,500 instant transfers across multiple destinations.",
    icon: Zap,
    tone: "border-orange-500/30 bg-orange-500/5 text-orange-300",
  },
  {
    key: "mule_ring",
    title: "Money-Mule 3-Cycle Ring",
    desc: "Creates A → B → C → A layering loop triggering three-color DFS detection.",
    icon: GitBranch,
    tone: "border-rose-500/30 bg-rose-500/5 text-rose-300",
  },
  {
    key: "ip_anomaly",
    title: "TOR Exit & Impossible Travel",
    desc: "Cross-border jump using shared anonymizer IP 185.220.102.7 (RU).",
    icon: Globe,
    tone: "border-violet-500/30 bg-violet-500/5 text-violet-300",
  },
  {
    key: "high_risk_destination",
    title: "Watchlisted Offshore Collector",
    desc: "$16,800 wire directed to frozen/watchlisted Belize collector ACC-4001.",
    icon: ShieldAlert,
    tone: "border-rose-500/30 bg-rose-500/5 text-rose-300",
  },
];

export function SimulatorPage({ onDataChanged, onInspectTransaction }: SimulatorPageProps) {
  const [runningScenario, setRunningScenario] = useState<string | null>(null);
  const [simResults, setSimResults] = useState<TransactionRecord[]>([]);
  const [simNotice, setSimNotice] = useState<string | null>(null);

  const [rlStatus, setRlStatus] = useState<{ api: RateLimitSnapshot; transactions: RateLimitSnapshot } | null>(null);
  const [probeLog, setProbeLog] = useState<Array<{ i: number; status: number; ok: boolean; remaining: string | null; retryAfter: string | null }>>([]);
  const [probing, setProbing] = useState(false);

  const loadRateLimit = useCallback(async () => {
    const res = await api.rateLimitStatus();
    setRlStatus(res);
  }, []);

  useEffect(() => {
    void loadRateLimit();
  }, [loadRateLimit]);

  const runScenario = async (key: string) => {
    setRunningScenario(key);
    setSimNotice(null);
    try {
      const res = await api.runSimulation(key);
      setSimResults(res.transactions);
      setSimNotice(
        `Simulated '${key}': created ${res.count} transaction(s) and generated ${res.alertsGenerated} alert(s).`
      );
      onDataChanged();
    } catch (err) {
      setSimNotice(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setRunningScenario(null);
    }
  };

  const runBurstTest = async (count: number) => {
    setProbing(true);
    const logs: typeof probeLog = [];
    for (let i = 1; i <= count; i++) {
      const r = await api.rateLimitProbe();
      logs.push({ i, status: r.status, ok: r.ok, remaining: r.remaining, retryAfter: r.retryAfter });
      setProbeLog([...logs]);
    }
    await loadRateLimit();
    setProbing(false);
  };

  const resetBuckets = async () => {
    const res = await api.rateLimitReset();
    setRlStatus({ api: res.api, transactions: res.transactions });
    setProbeLog([]);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-white">Scenario Simulator & Rate-Limit Tester</h2>
        <p className="mt-1 text-sm text-slate-400">
          Inject realistic fraud patterns through the full Node.js → FastAPI → PostgreSQL pipeline and exercise the Token-Bucket rate limiter
        </p>
      </div>

      {/* Scenario Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SCENARIOS.map((s) => {
          const Icon = s.icon;
          const busy = runningScenario === s.key;
          return (
            <div key={s.key} className="panel flex flex-col justify-between p-5">
              <div>
                <div className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${s.tone}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-white">{s.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{s.desc}</p>
              </div>
              <button
                disabled={runningScenario !== null}
                onClick={() => void runScenario(s.key)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-500/40 hover:bg-slate-800 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 text-cyan-400" />
                {busy ? "Running pipeline..." : "Run Simulation"}
              </button>
            </div>
          );
        })}
      </div>

      {simNotice ? (
        <div className="panel space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-cyan-300">
            <FlaskConical className="h-4 w-4" />
            {simNotice}
          </div>
          {simResults.length > 0 ? (
            <div className="space-y-2">
              {simResults.map((tx) => (
                <button
                  key={tx.id}
                  onClick={() => onInspectTransaction(tx.id)}
                  className="panel-subtle flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:border-slate-600"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-cyan-300">{tx.reference}</span>
                    <span className="text-slate-300">{tx.description}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-white">{formatCurrencyExact(tx.amount)}</span>
                    <RiskBadge level={tx.riskLevel} score={tx.riskScore} />
                    <StatusBadge status={tx.status} />
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Token-Bucket Rate Limiter Tester */}
      <div className="panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Gauge className="h-4 w-4 text-cyan-400" /> Token-Bucket Rate Limiter Live Console
            </h3>
            <p className="text-xs text-slate-400">
              Burst probes hit <code className="font-mono text-cyan-300">POST /api/simulate/rate-limit/probe</code> protected by the same transaction-write bucket
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={probing}
              onClick={() => void runBurstTest(10)}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              Send 10 Burst Probes
            </button>
            <button
              disabled={probing}
              onClick={() => void runBurstTest(20)}
              className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
            >
              Send 20 Burst Probes
            </button>
            <button
              onClick={() => void resetBuckets()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>

        {rlStatus ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[rlStatus.api, rlStatus.transactions].map((b) => (
              <div key={b.name} className="panel-subtle space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-cyan-300">{b.name}</span>
                  <span className="text-slate-400">
                    cap {b.capacity} · +{b.refillPerSec}/s refill
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
                  <div>
                    <span className="text-[10px] text-slate-500">ALLOWED</span>
                    <p className="text-base font-semibold text-emerald-400">{b.totalAllowed}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500">REJECTED (429)</span>
                    <p className="text-base font-semibold text-rose-400">{b.totalRejected}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500">ACTIVE BUCKETS</span>
                    <p className="text-base font-semibold text-slate-200">{b.activeBuckets}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {probeLog.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {probeLog.map((p) => (
              <span
                key={p.i}
                className={`rounded border px-2 py-1 font-mono text-[10px] ${
                  p.ok
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                }`}
              >
                #{p.i}: {p.status} {p.ok ? `(rem ${p.remaining})` : `(retry ${p.retryAfter}s)`}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
