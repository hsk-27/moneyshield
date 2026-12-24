import { FileText, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type { AuditEventRecord } from "../types";
import { formatDateTime } from "../utils/format";

export function AuditPage({
  refreshSignal,
  onInspectTransaction,
}: {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
}) {
  const [events, setEvents] = useState<AuditEventRecord[]>([]);
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [selectedType, setSelectedType] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const res = await api.getAuditEvents({
      eventType: selectedType || undefined,
      search: search || undefined,
      limit: 120,
    });
    setEvents(res.events);
    setEventTypes(res.eventTypes);
  }, [selectedType, search]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white">Audit Ledger</h2>
          <p className="mt-1 text-sm text-slate-400">
            Append-only PostgreSQL record of transaction creation, scoring, alerts, holds, blocks, and analyst actions
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search audit events..."
              className="rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500"
            />
          </div>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <option value="">All Event Types</option>
            {eventTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Event Type</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    <FileText className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    No audit events found.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-800/35">
                    <td className="px-4 py-3">
                      <span className="rounded border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-300">
                        {ev.eventType}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{ev.actor}</td>
                    <td className="max-w-lg px-4 py-3 text-slate-200">{ev.summary}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {ev.transaction ? (
                        <button
                          onClick={() => onInspectTransaction(ev.transaction!.id)}
                          className="text-cyan-400 hover:underline"
                        >
                          {ev.transaction.reference}
                        </button>
                      ) : ev.account ? (
                        <span className="text-slate-300">{ev.account.code}</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">{formatDateTime(ev.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
