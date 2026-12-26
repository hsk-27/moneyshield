import { GitBranch, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { api } from "../api";
import { MuleGraphSvg } from "../components/MuleGraphSvg";
import { RiskBadge } from "../components/RiskBadge";
import { SkeletonLine } from "../components/Skeleton";
import { EmptyState, ErrorBanner, PageHeader } from "../components/ui";
import type { CycleScanPayload } from "../types";
import { formatCurrencyExact } from "../utils/format";

export function MuleDetectionPage({ refreshSignal }: { refreshSignal: number }) {
  const maxLenId = useId();
  const [payload, setPayload] = useState<CycleScanPayload | null>(null);
  const [maxLen, setMaxLen] = useState(6);
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runScan = useCallback(async (lengthLimit: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.scanCycles(lengthLimit);
      setPayload(res);
      setSelectedCycleId((prev) =>
        prev && res.cycles.some((c) => c.cycle_id === prev) ? prev : res.cycles[0]?.cycle_id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run three-color DFS cycle scan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runScan(maxLen);
  }, [runScan, refreshSignal, maxLen]);

  const selectedCycle = payload?.cycles.find((c) => c.cycle_id === selectedCycleId) ?? null;
  const selectedNodes = selectedCycle ? new Set(selectedCycle.nodes) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Money-Mule Cycle Detection"
        description="Directed transaction graph traversal executed by FastAPI using explicit three-color DFS (WHITE / GRAY / BLACK)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div>
              <label htmlFor={maxLenId} className="sr-only">
                Maximum cycle length
              </label>
              <select
                id={maxLenId}
                value={maxLen}
                onChange={(e) => setMaxLen(Number(e.target.value))}
                className="ms-select"
              >
                <option value={3}>Max cycle: 3 hops</option>
                <option value={4}>Max cycle: 4 hops</option>
                <option value={6}>Max cycle: 6 hops</option>
                <option value={8}>Max cycle: 8 hops</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void runScan(maxLen)}
              disabled={loading}
              className="ms-btn ms-btn-primary min-h-[40px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              {loading ? "Scanning..." : "Re-Scan Graph"}
            </button>
          </div>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={() => void runScan(maxLen)} /> : null}

      {!payload && loading ? (
        <div className="space-y-5">
          <div className="ms-surface p-5"><SkeletonLine className="h-16 w-full" /></div>
          <div className="ms-surface p-5"><SkeletonLine className="h-[380px] w-full" /></div>
        </div>
      ) : payload ? (
        <>
          {/* Algorithm Telemetry Register */}
          <section aria-label="Three-color DFS statistics" className="ms-surface overflow-hidden">
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Cycles Found", value: String(payload.stats.cycles_detected) },
                { label: "Back-Edges", value: String(payload.stats.back_edges_found) },
                { label: "Nodes (BLACK)", value: String(payload.stats.final_black_nodes) },
                { label: "Directed Edges", value: String(payload.stats.unique_directed_edges) },
                { label: "DFS Steps", value: String(payload.stats.traversal_steps) },
                { label: "Latency", value: `${payload.analysis_latency_ms} ms` },
              ].map((stat, idx) => (
                <div
                  key={stat.label}
                  className="p-4"
                  style={{
                    borderRight: idx < 5 ? "1px solid var(--border-hairline)" : undefined,
                    borderBottom: "1px solid var(--border-hairline)",
                    marginBottom: "-1px",
                  }}
                >
                  <dt className="text-[11px] font-semibold tracking-[0.04em] uppercase" style={{ color: "var(--text-muted)" }}>
                    {stat.label}
                  </dt>
                  <dd className="mt-1.5 font-mono text-xl font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* Interactive Graph */}
            <div className="space-y-3 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                <span className="font-semibold">Directed Transaction Graph</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "var(--graph-node-selected)" }} aria-hidden="true" />
                    Selected Ring
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "var(--graph-node-cycle)" }} aria-hidden="true" />
                    Cycle Node
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "var(--graph-node-watch)" }} aria-hidden="true" />
                    Watchlisted
                  </span>
                </div>
              </div>
              <MuleGraphSvg graph={payload.graph} selectedCycleNodes={selectedNodes} />
            </div>

            {/* Detected Rings */}
            <aside className="space-y-3">
              <h2
                className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.04em] uppercase"
                style={{ color: "var(--text-secondary)" }}
              >
                <GitBranch className="h-3.5 w-3.5" style={{ color: "var(--risk-critical)" }} aria-hidden="true" />
                Detected Rings ({payload.cycles.length})
              </h2>

              {payload.cycles.length === 0 ? (
                <div className="ms-surface">
                  <EmptyState
                    icon={GitBranch}
                    title="No cycles detected"
                    description={`No directed money-mule cycles found up to ${maxLen} hops.`}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {payload.cycles.map((c) => {
                    const active = selectedCycleId === c.cycle_id;
                    return (
                      <button
                        key={c.cycle_id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedCycleId(c.cycle_id)}
                        className="w-full rounded-lg border p-4 text-left transition-colors"
                        style={{
                          backgroundColor: active ? "var(--accent-subtle)" : "var(--bg-surface)",
                          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          boxShadow: "var(--shadow-sm)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                            {c.cycle_id}
                          </span>
                          <RiskBadge level={c.severity} score={c.risk_score} />
                        </div>
                        <p
                          className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-0.5 font-mono text-xs leading-relaxed font-medium"
                          style={{ color: active ? "var(--accent)" : "var(--text-secondary)" }}
                        >
                          {c.nodes.map((node, idx) => (
                            <span key={`${c.cycle_id}-${idx}`} className="whitespace-nowrap">
                              {node}
                              {idx < c.nodes.length - 1 ? <span aria-hidden="true"> →</span> : null}
                            </span>
                          ))}
                        </p>
                        <div
                          className="mt-3 grid grid-cols-3 gap-2 border-t pt-2.5 text-[11px]"
                          style={{ borderColor: "var(--border-hairline)" }}
                        >
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Hops</span>
                            <p className="font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                              {c.length}
                            </p>
                          </div>
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Cycled</span>
                            <p className="font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                              {formatCurrencyExact(c.total_amount)}
                            </p>
                          </div>
                          <div>
                            <span style={{ color: "var(--text-muted)" }}>Retention</span>
                            <p className="font-mono font-semibold tabular-nums" style={{ color: "var(--risk-low)" }}>
                              {(c.pass_through_ratio * 100).toFixed(1)}%
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
