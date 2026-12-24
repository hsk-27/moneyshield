import { Bell, CheckCircle2, Eye, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { AlertStatusBadge, RiskBadge } from "../components/RiskBadge";
import type { AlertRecord, AlertStatus } from "../types";
import { formatCurrencyExact, formatDateTime } from "../utils/format";

interface AlertsPageProps {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
  onAlertsChanged: () => void;
}

export function AlertsPage({ refreshSignal, onInspectTransaction, onAlertsChanged }: AlertsPageProps) {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAlerts({
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
      });
      setAlerts(res.alerts);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const updateStatus = async (alertId: string, status: AlertStatus) => {
    await api.updateAlert(alertId, {
      status,
      resolvedBy: "COMPLIANCE_ANALYST",
      resolutionNote: `Alert marked ${status} from monitoring queue.`,
    });
    await load();
    onAlertsChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Suspicious Transaction Alerts</h2>
          <p className="mt-1 text-sm text-slate-400">
            Automatically triggered by policy thresholds, Z-score spikes, velocity bursts, and mule cycles
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="ESCALATED">Escalated</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="panel flex h-40 items-center justify-center text-sm text-slate-400">Loading alerts...</div>
      ) : alerts.length === 0 ? (
        <div className="panel flex flex-col items-center justify-center gap-2 py-16 text-slate-500">
          <Bell className="h-8 w-8 opacity-40" />
          <p className="text-sm">No alerts match the current filter.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <div key={a.id} className="panel flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-white">{a.title}</h3>
                  <RiskBadge level={a.severity} score={a.riskScore} />
                  <AlertStatusBadge status={a.status} />
                </div>
                <p className="text-xs leading-relaxed text-slate-300">{a.reason}</p>
                <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-[11px] text-slate-400">
                  {a.transaction ? (
                    <>
                      <span>{a.transaction.reference}</span>
                      <span>
                        {a.transaction.fromAccount.code} → {a.transaction.toAccount.code}
                      </span>
                      <span className="text-slate-200">{formatCurrencyExact(a.transaction.amount)}</span>
                    </>
                  ) : null}
                  <span>{formatDateTime(a.createdAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => onInspectTransaction(a.transactionId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
                >
                  <Eye className="h-3.5 w-3.5" /> Inspect
                </button>
                {a.status !== "ACKNOWLEDGED" && a.status !== "RESOLVED" ? (
                  <button
                    onClick={() => void updateStatus(a.id, "ACKNOWLEDGED")}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                  >
                    Acknowledge
                  </button>
                ) : null}
                {a.status !== "ESCALATED" && a.status !== "RESOLVED" ? (
                  <button
                    onClick={() => void updateStatus(a.id, "ESCALATED")}
                    className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-xs font-medium text-orange-300 hover:bg-orange-500/20"
                  >
                    Escalate
                  </button>
                ) : null}
                {a.status !== "RESOLVED" ? (
                  <button
                    onClick={() => void updateStatus(a.id, "RESOLVED")}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
