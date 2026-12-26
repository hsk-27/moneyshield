import type { RiskLevel } from "../types";
import { RISK_TONE } from "../utils/format";

interface RiskRulerProps {
  score: number;
  level: RiskLevel;
  compact?: boolean;
  showThresholds?: boolean;
}

/**
 * Calibrated 0–100 forensic risk threshold ruler aligned to backend policy:
 * 50 ALERT · 70 HOLD · 90 BLOCK
 */
export function RiskRuler({ score, level, compact = false, showThresholds = true }: RiskRulerProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const tone = RISK_TONE[level];

  if (compact) {
    return (
      <div className="flex items-center gap-2" aria-label={`Risk score ${score.toFixed(1)} out of 100, ${level}`}>
        <div
          className="relative h-1.5 w-10 overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--bg-surface-sunken)" }}
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(4, clamped)}%`, backgroundColor: tone.bar }}
          />
          <span
            className="absolute top-0 bottom-0 w-px"
            style={{ left: "50%", backgroundColor: "var(--bg-surface)" }}
          />
          <span
            className="absolute top-0 bottom-0 w-px"
            style={{ left: "70%", backgroundColor: "var(--bg-surface)" }}
          />
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: tone.text }}>
          {score.toFixed(1)}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div
        className="relative h-3 w-full rounded-full border"
        style={{
          background:
            "linear-gradient(90deg, var(--risk-low-bg) 0%, var(--risk-low-bg) 49.5%, var(--risk-medium-bg) 50%, var(--risk-medium-bg) 69.5%, var(--risk-high-bg) 70%, var(--risk-high-bg) 89.5%, var(--risk-critical-bg) 90%, var(--risk-critical-bg) 100%)",
          borderColor: "var(--border-subtle)",
        }}
        role="meter"
        aria-valuenow={Number(clamped.toFixed(1))}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Composite risk score ${clamped.toFixed(1)} out of 100`}
      >
        {/* Active fill */}
        <div
          className="h-full rounded-l-full opacity-35"
          style={{ width: `${clamped}%`, backgroundColor: tone.bar }}
        />

        {/* Policy threshold ticks */}
        {[50, 70, 90].map((mark) => (
          <span
            key={mark}
            className="absolute top-0 bottom-0 w-px"
            style={{ left: `${mark}%`, backgroundColor: "var(--border-strong)" }}
            aria-hidden="true"
          />
        ))}

        {/* Score needle */}
        <span
          className="absolute -top-1 bottom-[-4px] w-[3px] -translate-x-1/2 rounded-full"
          style={{
            left: `${clamped}%`,
            backgroundColor: tone.bar,
            boxShadow: "0 0 0 2px var(--bg-surface)",
          }}
          aria-hidden="true"
        />
      </div>

      {showThresholds ? (
        <div className="relative h-4 font-mono text-[10px] tabular-nums whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
          <span className="absolute left-0 whitespace-nowrap">0</span>
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: "50%" }}>
            50 Alert
          </span>
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: "70%" }}>
            70 Hold
          </span>
          <span className="absolute right-0 whitespace-nowrap">90+ Block</span>
        </div>
      ) : null}
    </div>
  );
}
