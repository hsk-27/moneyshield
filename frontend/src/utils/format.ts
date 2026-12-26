import type { AccountStatus, AlertStatus, RiskLevel, TransactionStatus } from "../types";

export function formatCurrency(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: amount >= 1000 ? 0 : 2,
  }).format(amount);
}

export function formatCurrencyExact(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Mitigate CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface SemanticTone {
  text: string;
  bg: string;
  border: string;
  bar: string;
}

export const RISK_TONE: Record<RiskLevel, SemanticTone> = {
  LOW: {
    text: "var(--risk-low)",
    bg: "var(--risk-low-bg)",
    border: "var(--risk-low-border)",
    bar: "var(--risk-low-bar)",
  },
  MEDIUM: {
    text: "var(--risk-medium)",
    bg: "var(--risk-medium-bg)",
    border: "var(--risk-medium-border)",
    bar: "var(--risk-medium-bar)",
  },
  HIGH: {
    text: "var(--risk-high)",
    bg: "var(--risk-high-bg)",
    border: "var(--risk-high-border)",
    bar: "var(--risk-high-bar)",
  },
  CRITICAL: {
    text: "var(--risk-critical)",
    bg: "var(--risk-critical-bg)",
    border: "var(--risk-critical-border)",
    bar: "var(--risk-critical-bar)",
  },
};

export const TX_STATUS_TONE: Record<TransactionStatus, SemanticTone> = {
  APPROVED: RISK_TONE.LOW,
  CLEARED: {
    text: "var(--info)",
    bg: "var(--info-bg)",
    border: "var(--info-border)",
    bar: "var(--info-bar)",
  },
  PENDING: {
    text: "var(--text-secondary)",
    bg: "var(--bg-surface-sunken)",
    border: "var(--border-strong)",
    bar: "var(--text-muted)",
  },
  UNDER_REVIEW: RISK_TONE.MEDIUM,
  HELD: RISK_TONE.HIGH,
  BLOCKED: RISK_TONE.CRITICAL,
};

export const ALERT_STATUS_TONE: Record<AlertStatus, SemanticTone> = {
  OPEN: RISK_TONE.CRITICAL,
  ACKNOWLEDGED: RISK_TONE.MEDIUM,
  ESCALATED: RISK_TONE.HIGH,
  RESOLVED: RISK_TONE.LOW,
  DISMISSED: {
    text: "var(--text-secondary)",
    bg: "var(--bg-surface-sunken)",
    border: "var(--border-strong)",
    bar: "var(--text-muted)",
  },
};

export const ACCOUNT_STATUS_TONE: Record<AccountStatus, SemanticTone> = {
  ACTIVE: RISK_TONE.LOW,
  UNDER_REVIEW: RISK_TONE.MEDIUM,
  FROZEN: RISK_TONE.CRITICAL,
};

export function formatLabel(value: string): string {
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
