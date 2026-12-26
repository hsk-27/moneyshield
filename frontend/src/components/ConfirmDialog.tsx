import { AlertTriangle, X } from "lucide-react";
import { useId } from "react";
import { useDialogA11y } from "../hooks/useDialogA11y";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "warning" | "primary";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const ref = useDialogA11y<HTMLDivElement>(open, onCancel);

  if (!open) return null;

  const btnClass =
    tone === "danger" ? "ms-btn-danger" : tone === "warning" ? "ms-btn-warning" : "ms-btn-primary";

  return (
    <div
      className="ms-backdrop-anim fixed inset-0 z-[70] flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--bg-backdrop)" }}
      onClick={onCancel}
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="ms-surface ms-modal-anim w-full max-w-md p-5"
        style={{ boxShadow: "var(--shadow-lg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: tone === "danger" ? "var(--risk-critical-bg)" : "var(--risk-medium-bg)",
                borderColor: tone === "danger" ? "var(--risk-critical-border)" : "var(--risk-medium-border)",
                color: tone === "danger" ? "var(--risk-critical)" : "var(--risk-medium)",
              }}
              aria-hidden="true"
            >
              <AlertTriangle className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 id={titleId} className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                {title}
              </h2>
              <p id={descId} className="mt-1.5 text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
          <button type="button" onClick={onCancel} disabled={busy} className="ms-btn ms-btn-secondary min-h-[40px]">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className={`ms-btn ${btnClass} min-h-[40px]`}>
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
