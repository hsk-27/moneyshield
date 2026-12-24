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

export const RISK_STYLES: Record<RiskLevel, { bg: string; text: string; border: string; bar: string; hex: string }> = {
  LOW: {
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/25",
    bar: "bg-emerald-500",
    hex: "#10b981",
  },
  MEDIUM: {
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/25",
    bar: "bg-amber-500",
    hex: "#f59e0b",
  },
  HIGH: {
    bg: "bg-orange-500/10",
    text: "text-orange-400",
    border: "border-orange-500/25",
    bar: "bg-orange-500",
    hex: "#f97316",
  },
  CRITICAL: {
    bg: "bg-rose-500/15",
    text: "text-rose-400",
    border: "border-rose-500/35",
    bar: "bg-rose-500",
    hex: "#f43f5e",
  },
};

export const TX_STATUS_STYLES: Record<TransactionStatus, string> = {
  APPROVED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  CLEARED: "bg-sky-500/10 text-sky-400 border-sky-500/25",
  PENDING: "bg-slate-500/10 text-slate-300 border-slate-500/25",
  UNDER_REVIEW: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  HELD: "bg-orange-500/15 text-orange-400 border-orange-500/35",
  BLOCKED: "bg-rose-500/15 text-rose-400 border-rose-500/35",
};

export const ALERT_STATUS_STYLES: Record<AlertStatus, string> = {
  OPEN: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  ACKNOWLEDGED: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  ESCALATED: "bg-orange-500/15 text-orange-400 border-orange-500/35",
  RESOLVED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  DISMISSED: "bg-slate-500/10 text-slate-400 border-slate-500/25",
};

export const ACCOUNT_STATUS_STYLES: Record<AccountStatus, string> = {
  ACTIVE: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  UNDER_REVIEW: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  FROZEN: "bg-rose-500/15 text-rose-400 border-rose-500/35",
};
