import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: LucideIcon;
  tone?: "default" | "emerald" | "amber" | "orange" | "rose" | "cyan";
}

const TONE_MAP = {
  default: "text-slate-300 bg-slate-800/70 border-slate-700/60",
  emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  orange: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
  cyan: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
};

export function StatCard({ label, value, sublabel, icon: Icon, tone = "default" }: StatCardProps) {
  return (
    <div className="panel p-4 transition-colors hover:border-slate-600/70">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-50 tabular-nums">
            {value}
          </p>
          {sublabel ? <p className="mt-1 truncate text-xs text-slate-400">{sublabel}</p> : null}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${TONE_MAP[tone]}`}>
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
    </div>
  );
}
