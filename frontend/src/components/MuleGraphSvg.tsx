import type { CycleScanPayload } from "../types";

interface MuleGraphSvgProps {
  graph: CycleScanPayload["graph"];
  selectedCycleNodes?: Set<string>;
}

export function MuleGraphSvg({ graph, selectedCycleNodes }: MuleGraphSvgProps) {
  const width = 760;
  const height = 430;
  const cx = width / 2;
  const cy = height / 2;

  const nodes = graph.nodes;
  const radius = Math.min(width, height) * 0.37;

  // Arrange cycle nodes near inner/outer ring cleanly for crisp readability
  const positions = new Map<string, { x: number; y: number }>();
  const ordered = [...nodes].sort((a, b) => Number(b.inCycle) - Number(a.inCycle));
  ordered.forEach((n, idx) => {
    const angle = (idx / Math.max(1, ordered.length)) * Math.PI * 2 - Math.PI / 2;
    const r = n.inCycle ? radius * 0.86 : radius * 1.06;
    positions.set(n.code, {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  });

  // Deduplicate directed pairs for cleaner SVG curves
  const edgeMap = new Map<string, (typeof graph.edges)[number]>();
  for (const e of graph.edges) {
    const key = `${e.from_account_id}->${e.to_account_id}`;
    const existing = edgeMap.get(key);
    if (!existing || e.inCycle) edgeMap.set(key, e);
  }
  const edges = Array.from(edgeMap.values());

  return (
    <div className="panel overflow-hidden bg-[#060a14] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[420px] w-full">
        <defs>
          <marker id="arrow-muted" markerWidth="8" markerHeight="8" refX="20" refY="3" orient="auto">
            <path d="M0,0 L0,6 L7,3 z" fill="#334155" />
          </marker>
          <marker id="arrow-cycle" markerWidth="9" markerHeight="9" refX="20" refY="3.5" orient="auto">
            <path d="M0,0 L0,7 L8,3.5 z" fill="#fb7185" />
          </marker>
          <marker id="arrow-selected" markerWidth="10" markerHeight="10" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L0,7 L8,3.5 z" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Subtle grid circles */}
        <circle cx={cx} cy={cy} r={radius * 0.86} fill="none" stroke="#1e293b" strokeDasharray="3 6" />
        <circle cx={cx} cy={cy} r={radius * 1.06} fill="none" stroke="#111827" strokeDasharray="2 6" />

        {/* Edges */}
        {edges.map((e) => {
          const from = positions.get(e.from_account_id);
          const to = positions.get(e.to_account_id);
          if (!from || !to) return null;
          const isSelected =
            selectedCycleNodes &&
            selectedCycleNodes.has(e.from_account_id) &&
            selectedCycleNodes.has(e.to_account_id) &&
            e.inCycle;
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
              stroke={isSelected ? "#38bdf8" : e.inCycle ? "#f43f5e" : "#1e293b"}
              strokeWidth={isSelected ? 2.8 : e.inCycle ? 2.1 : 1.1}
              strokeOpacity={isSelected ? 1 : e.inCycle ? 0.85 : 0.65}
              markerEnd={
                isSelected ? "url(#arrow-selected)" : e.inCycle ? "url(#arrow-cycle)" : "url(#arrow-muted)"
              }
            />
          );
        })}

        {/* Nodes */}
        {ordered.map((n) => {
          const pos = positions.get(n.code);
          if (!pos) return null;
          const isSelected = selectedCycleNodes?.has(n.code);
          const fill = isSelected
            ? "#0ea5e9"
            : n.inCycle
              ? "#f43f5e"
              : n.isWatchlisted
                ? "#f59e0b"
                : "#334155";
          const stroke = isSelected
            ? "#bae6fd"
            : n.inCycle
              ? "#fda4af"
              : n.isWatchlisted
                ? "#fcd34d"
                : "#64748b";

          return (
            <g key={n.code} transform={`translate(${pos.x}, ${pos.y})`}>
              {n.inCycle ? <circle r="22" fill={isSelected ? "#0ea5e9" : "#f43f5e"} opacity="0.16" /> : null}
              <circle r="14" fill="#0b1120" stroke={stroke} strokeWidth={isSelected ? 2.5 : 1.8} />
              <circle r="6" fill={fill} />
              <text
                y="27"
                textAnchor="middle"
                className="fill-slate-200 font-mono text-[10px] font-medium"
              >
                {n.code}
              </text>
              <text y="38" textAnchor="middle" className="fill-slate-500 text-[9px]">
                {n.country}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
