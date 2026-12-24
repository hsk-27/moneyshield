import { GitBranch, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { MuleGraphSvg } from "../components/MuleGraphSvg";
import { RiskBadge } from "../components/RiskBadge";
import type { CycleScanPayload } from "../types";
import { formatCurrencyExact } from "../utils/format";

export function MuleDetectionPage({ refreshSignal }: { refreshSignal: number }) {
  const [payload, setPayload] = useState<CycleScanPayload | null>(null);
  const [maxLen, setMaxLen] = useState(6);
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runScan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.scanCycles(maxLen);
      setPayload(res);
      if (res.cycles.length > 0 && !selectedCycleId) {
        setSelectedCycleId(res.cycles[0].cycle_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run three-color DFS cycle scan.");
    } finally {
      setLoading(false);
    }
  }, [maxLen, selectedCycleId]);

  useEffect(() => {
    void runScan();
  }, [refreshSignal, maxLen]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCycle = payload?.cycles.find((c) => c.cycle_id === selectedCycleId) ?? null;
  const selectedNodes = selectedCycle ? new Set(selectedCycle.nodes) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Money-Mule Cycle Detection</h2>
          <p className="mt-1 text-sm text-slate-400">
            Directed graph traversal executed by FastAPI using explicit three-color DFS (WHITE / GRAY / BLACK)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={maxLen}
            onChange={(e) => setMaxLen(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <option value={3}>Max cycle: 3 hops</option>
            <option value={4}>Max cycle: 4 hops</option>
            <option value={6}>Max cycle: 6 hops</option>
            <option value={8}>Max cycle: 8 hops</option>
          </select>
          <button
            onClick={() => void runScan()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-Scan Graph
          </button>
        </div>
      </div>

      {error ? (
        <div className="panel border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">{error}</div>
      ) : null}

      {payload ? (
        <>
          {/* Algorithm Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Cycles Found", value: payload.stats.cycles_detected },
              { label: "Back-Edges", value: payload.stats.back_edges_found },
              { label: "Nodes (BLACK)", value: payload.stats.final_black_nodes },
              { label: "Directed Edges", value: payload.stats.unique_directed_edges },
              { label: "DFS Steps", value: payload.stats.traversal_steps },
              { label: "Latency", value: `${payload.analysis_latency_ms}ms` },
            ].map((stat) => (
              <div key={stat.label} className="panel p-3.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">{stat.label}</p>
                <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">{String(stat.value)}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* SVG Graph */}
            <div className="space-y-3 xl:col-span-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Interactive Directed Transaction Graph</span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-sky-400" /> Selected Ring
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-400" /> Cycle Node
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-400" /> Watchlisted
                  </span>
                </div>
              </div>
              <MuleGraphSvg graph={payload.graph} selectedCycleNodes={selectedNodes} />
            </div>

            {/* Detected Cycle Cards */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <GitBranch className="h-3.5 w-3.5 text-rose-400" />
                Detected Rings ({payload.cycles.length})
              </h3>
              {payload.cycles.length === 0 ? (
                <div className="panel p-6 text-center text-xs text-slate-500">
                  No directed money-mule cycles found under max length {maxLen}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {payload.cycles.map((c) => {
                    const active = selectedCycleId === c.cycle_id;
                    return (
                      <button
                        key={c.cycle_id}
                        onClick={() => setSelectedCycleId(c.cycle_id)}
                        className={`w-full rounded-xl border p-4 text-left transition-all ${
                          active
                            ? "border-sky-500/60 bg-sky-500/10"
                            : "border-slate-700/60 bg-slate-900/70 hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-white">{c.cycle_id}</span>
                          <RiskBadge level={c.severity} score={c.risk_score} />
                        </div>
                        <p className="mt-2 font-mono text-[11px] leading-relaxed text-cyan-200">
                          {c.nodes.join(" → ")}
                        </p>
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2.5 text-[10px]">
                          <div>
                            <span className="text-slate-500">Hops</span>
                            <p className="font-mono font-semibold text-slate-200">{c.length}</p>
                          </div>
                          <div>
                            <span className="text-slate-500">Cycled</span>
                            <p className="font-mono font-semibold text-slate-200">{formatCurrencyExact(c.total_amount)}</p>
                          </div>
                          <div>
                            <span className="text-slate-500">Retention</span>
                            <p className="font-mono font-semibold text-emerald-300">
                              {(c.pass_through_ratio * 100).toFixed(1)}%
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
