import type { AccountStatus, AlertStatus, RiskLevel, TransactionStatus } from "../types";
import { ACCOUNT_STATUS_STYLES, ALERT_STATUS_STYLES, RISK_STYLES, TX_STATUS_STYLES } from "../utils/format";

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const s = RISK_STYLES[level];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${s.bg} ${s.text} ${s.border}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.bar}`} />
      {score !== undefined ? <span className="font-mono tabular-nums">{score.toFixed(1)}</span> : null}
      <span>{level}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: TransactionStatus }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${TX_STATUS_STYLES[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${ALERT_STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${ACCOUNT_STATUS_STYLES[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}
