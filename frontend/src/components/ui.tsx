import { AlertCircle, RefreshCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: "var(--border-subtle)" }}>
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]" style={{ color: "var(--text-primary)" }}>
          {title}
        </h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {description}
        </p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div
        className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border"
        style={{
          backgroundColor: "var(--bg-surface-sunken)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
        {title}
      </p>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-[13px]"
      style={{
        backgroundColor: "var(--risk-critical-bg)",
        borderColor: "var(--risk-critical-border)",
        color: "var(--risk-critical)",
      }}
    >
      <span className="flex items-center gap-2 font-medium">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {message}
      </span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="ms-btn ms-btn-secondary min-h-[34px] px-3 text-xs">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
