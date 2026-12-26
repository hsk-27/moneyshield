import { useState } from "react";
import type { CycleScanPayload } from "../types";

interface MuleGraphSvgProps {
  graph: CycleScanPayload["graph"];
  selectedCycleNodes?: Set<string>;
}

export function MuleGraphSvg({ graph, selectedCycleNodes }: MuleGraphSvgProps) {
  const [focusedNode, setFocusedNode] = useState<string | null>(null);
  const width = 840;
  const height = 500;
  const cx = width / 2;
  const cy = height / 2;

  const nodes = graph.nodes;
  const radius = 178;

  const positions = new Map<string, { x: number; y: number; angle: number }>();
  const ordered = [...nodes].sort((a, b) => Number(b.inCycle) - Number(a.inCycle));
  ordered.forEach((n, idx) => {
    const angle = (idx / Math.max(1, ordered.length)) * Math.PI * 2 - Math.PI / 2;
    const r = n.inCycle ? radius * 0.86 : radius * 1.06;
    positions.set(n.code, {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
      angle,
    });
  });

  const edgeMap = new Map<string, (typeof graph.edges)[number]>();
  for (const e of graph.edges) {
    const key = `${e.from_account_id}->${e.to_account_id}`;
    const existing = edgeMap.get(key);
    if (!existing || e.inCycle) edgeMap.set(key, e);
  }
  const edges = Array.from(edgeMap.values());

  const activeNodeInfo = focusedNode ? nodes.find((n) => n.code === focusedNode) ?? null : null;

  return (
    <div className="ms-surface overflow-hidden">
      <div
        className="w-full overflow-x-auto"
        style={{ backgroundColor: "var(--graph-bg)" }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Directed transaction graph with ${nodes.length} account nodes and ${edges.length} unique directed edges.`}
          className="h-[320px] w-full min-w-[560px] sm:h-[420px]"
        >
          <defs>
            <marker id="ms-arrow-muted" markerWidth="7" markerHeight="7" refX="19" refY="3.5" orient="auto">
              <path d="M0,0.5 L0,6.5 L6.5,3.5 z" style={{ fill: "var(--graph-edge-muted)" }} />
            </marker>
            <marker id="ms-arrow-cycle" markerWidth="8" markerHeight="8" refX="18" refY="3.5" orient="auto">
              <path d="M0,0.5 L0,6.5 L7,3.5 z" style={{ fill: "var(--graph-node-cycle)" }} />
            </marker>
            <marker id="ms-arrow-selected" markerWidth="8" markerHeight="8" refX="17" refY="3.5" orient="auto">
              <path d="M0,0.5 L0,6.5 L7,3.5 z" style={{ fill: "var(--graph-node-selected)" }} />
            </marker>
          </defs>

          <circle cx={cx} cy={cy} r={radius * 0.86} fill="none" strokeDasharray="3 6" style={{ stroke: "var(--graph-ring)" }} />
          <circle cx={cx} cy={cy} r={radius * 1.06} fill="none" strokeDasharray="2 6" style={{ stroke: "var(--graph-ring)" }} opacity="0.6" />

          {edges.map((e) => {
            const from = positions.get(e.from_account_id);
            const to = positions.get(e.to_account_id);
            if (!from || !to) return null;
            const isSelected =
              selectedCycleNodes &&
              selectedCycleNodes.has(e.from_account_id) &&
              selectedCycleNodes.has(e.to_account_id) &&
              e.inCycle;
            const touchesFocus = focusedNode && (e.from_account_id === focusedNode || e.to_account_id === focusedNode);
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2;
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const norm = Math.hypot(dx, dy) || 1;
            const curve = 16;
            const qx = mx - (dy / norm) * curve;
            const qy = my + (dx / norm) * curve;

            return (
              <path
                key={`${e.from_account_id}-${e.to_account_id}`}
                d={`M ${from.x} ${from.y} Q ${qx} ${qy} ${to.x} ${to.y}`}
                fill="none"
                style={{
                  stroke: isSelected
                    ? "var(--graph-node-selected)"
                    : e.inCycle
                      ? "var(--graph-node-cycle)"
                      : touchesFocus
                        ? "var(--text-primary)"
                        : "var(--graph-edge-muted)",
                }}
                strokeWidth={isSelected ? 2.8 : e.inCycle ? 2.1 : touchesFocus ? 1.8 : 1.1}
                strokeOpacity={isSelected || touchesFocus ? 1 : e.inCycle ? 0.85 : 0.55}
                markerEnd={
                  isSelected
                    ? "url(#ms-arrow-selected)"
                    : e.inCycle
                      ? "url(#ms-arrow-cycle)"
                      : "url(#ms-arrow-muted)"
                }
              />
            );
          })}

          {ordered.map((n) => {
            const pos = positions.get(n.code);
            if (!pos) return null;
            const isSelected = selectedCycleNodes?.has(n.code);
            const isFocused = focusedNode === n.code;
            const fillColor = isSelected
              ? "var(--graph-node-selected)"
              : n.inCycle
                ? "var(--graph-node-cycle)"
                : n.isWatchlisted
                  ? "var(--graph-node-watch)"
                  : "var(--graph-node-neutral)";

            const cos = Math.cos(pos.angle);
            const sin = Math.sin(pos.angle);
            const labelX = cos * 30;
            const labelY = sin < -0.3 ? sin * 34 - 6 : sin > 0.3 ? sin * 32 + 6 : -3;
            const anchor = cos > 0.35 ? "start" : cos < -0.35 ? "end" : "middle";

            return (
              <g
                key={n.code}
                transform={`translate(${pos.x}, ${pos.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${n.code}, ${n.holderName}, ${n.country}${n.inCycle ? ", member of detected cycle" : ""}${n.isWatchlisted ? ", watchlisted" : ""}`}
                onClick={() => setFocusedNode((cur) => (cur === n.code ? null : n.code))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setFocusedNode((cur) => (cur === n.code ? null : n.code));
                  }
                }}
                onMouseEnter={() => setFocusedNode(n.code)}
                onMouseLeave={() => setFocusedNode((cur) => (cur === n.code ? null : cur))}
                style={{ cursor: "pointer", outline: "none" }}
              >
                {n.inCycle || isFocused ? (
                  <circle r="22" style={{ fill: fillColor }} opacity={isFocused ? 0.24 : 0.14} />
                ) : null}
                <circle
                  r="14"
                  style={{ fill: "var(--graph-node-fill)", stroke: fillColor }}
                  strokeWidth={isSelected || isFocused ? 2.6 : 1.8}
                />
                <circle r="5.5" style={{ fill: fillColor }} />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  className="font-mono text-[10px] font-semibold"
                  style={{ fill: "var(--text-primary)" }}
                >
                  {n.code}
                </text>
                <text
                  x={labelX}
                  y={labelY + 11}
                  textAnchor={anchor}
                  className="text-[9px] font-medium"
                  style={{ fill: "var(--text-muted)" }}
                >
                  {n.country}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Inspector Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      >
        {activeNodeInfo ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {activeNodeInfo.code}
            </span>
            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
              {activeNodeInfo.holderName}
            </span>
            <span style={{ color: "var(--text-muted)" }}>
              {activeNodeInfo.country} · {activeNodeInfo.accountType} · {activeNodeInfo.status}
              {activeNodeInfo.inCycle ? " · Cycle member" : ""}
              {activeNodeInfo.isWatchlisted ? " · Watchlisted" : ""}
            </span>
          </div>
        ) : (
          <span style={{ color: "var(--text-muted)" }}>
            Hover or focus any account node to inspect counterparty details and incident transfers.
          </span>
        )}
        <span className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
          {nodes.length} nodes · {edges.length} directed edges
        </span>
      </div>
    </div>
  );
}
