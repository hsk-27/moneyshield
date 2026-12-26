import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MinusCircle,
  PauseCircle,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import type { AccountStatus, AlertStatus, RiskLevel, TransactionStatus } from "../types";
import { ACCOUNT_STATUS_TONE, ALERT_STATUS_TONE, formatLabel, RISK_TONE, TX_STATUS_TONE } from "../utils/format";

const RISK_ICON: Record<RiskLevel, typeof ShieldCheck> = {
  LOW: ShieldCheck,
  MEDIUM: AlertTriangle,
  HIGH: AlertOctagon,
  CRITICAL: ShieldX,
};

const TX_ICON: Record<TransactionStatus, typeof CheckCircle2> = {
  APPROVED: CheckCircle2,
  CLEARED: ShieldCheck,
  PENDING: Clock,
  UNDER_REVIEW: AlertTriangle,
  HELD: PauseCircle,
  BLOCKED: ShieldX,
};

const ALERT_ICON: Record<AlertStatus, typeof CheckCircle2> = {
  OPEN: AlertOctagon,
  ACKNOWLEDGED: Clock,
  ESCALATED: AlertTriangle,
  RESOLVED: CheckCircle2,
  DISMISSED: MinusCircle,
};

const ACCOUNT_ICON: Record<AccountStatus, typeof CheckCircle2> = {
  ACTIVE: CheckCircle2,
  UNDER_REVIEW: AlertTriangle,
  FROZEN: Lock,
};

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const tone = RISK_TONE[level];
  const Icon = RISK_ICON[level];
  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold tracking-[0.02em] whitespace-nowrap"
      style={{
        backgroundColor: tone.bg,
        color: tone.text,
        borderColor: tone.border,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {score !== undefined ? <span className="font-mono tabular-nums">{score.toFixed(1)}</span> : null}
      <span>{level}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: TransactionStatus }) {
  const tone = TX_STATUS_TONE[status];
  const Icon = TX_ICON[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
      style={{
        backgroundColor: tone.bg,
        color: tone.text,
        borderColor: tone.border,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {formatLabel(status)}
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  const tone = ALERT_STATUS_TONE[status];
  const Icon = ALERT_ICON[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
      style={{
        backgroundColor: tone.bg,
        color: tone.text,
        borderColor: tone.border,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {formatLabel(status)}
    </span>
  );
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const tone = ACCOUNT_STATUS_TONE[status];
  const Icon = ACCOUNT_ICON[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
      style={{
        backgroundColor: tone.bg,
        color: tone.text,
        borderColor: tone.border,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {formatLabel(status)}
    </span>
  );
}
