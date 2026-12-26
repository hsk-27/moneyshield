import { FileText, Search } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { api } from "../api";
import { TableRowsSkeleton } from "../components/Skeleton";
import { EmptyState, ErrorBanner, PageHeader } from "../components/ui";
import type { AuditEventRecord } from "../types";
import { formatDateTime } from "../utils/format";

export function AuditPage({
  refreshSignal,
  onInspectTransaction,
}: {
  refreshSignal: number;
  onInspectTransaction: (id: string) => void;
}) {
  const searchId = useId();
  const typeId = useId();
  const [events, setEvents] = useState<AuditEventRecord[]>([]);
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [selectedType, setSelectedType] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuditEvents({
        eventType: selectedType || undefined,
        search: search || undefined,
        limit: 120,
      });
      setEvents(res.events);
      setEventTypes(res.eventTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit events.");
    } finally {
      setLoading(false);
    }
  }, [selectedType, search]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Ledger"
        description="Append-only PostgreSQL log of transaction creation, scoring, alerts, holds, blocks, and analyst actions."
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <div className="ms-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search audit events
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search summary, actor, event type..."
            className="ms-input pl-9"
          />
        </div>
        <div>
          <label htmlFor={typeId} className="sr-only">
            Filter by event type
          </label>
          <select
            id={typeId}
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="ms-select w-full sm:w-auto"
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

      <div className="ms-surface overflow-hidden">
        {!loading && events.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No audit events found"
            description="Adjust the search query or event-type filter to view recorded events."
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="ms-table">
                <thead>
                  <tr>
                    <th scope="col">Event Type</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Summary</th>
                    <th scope="col">Entity</th>
                    <th scope="col">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableRowsSkeleton rows={8} cols={5} />
                  ) : (
                    events.map((ev) => (
                      <tr key={ev.id} className="ms-table-row-interactive">
                        <td className="whitespace-nowrap">
                          <span
                            className="rounded border px-2 py-0.5 font-mono text-[11px] font-medium"
                            style={{
                              backgroundColor: "var(--accent-subtle)",
                              borderColor: "var(--accent-border)",
                              color: "var(--accent)",
                            }}
                          >
                            {ev.eventType}
                          </span>
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap" style={{ color: "var(--text-secondary)" }}>
                          {ev.actor}
                        </td>
                        <td className="max-w-lg text-[13px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
                          {ev.summary}
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap">
                          {ev.transaction ? (
                            <button
                              type="button"
                              onClick={() => onInspectTransaction(ev.transaction!.id)}
                              className="font-semibold underline-offset-2 hover:underline"
                              style={{ color: "var(--accent)" }}
                            >
                              {ev.transaction.reference}
                            </button>
                          ) : ev.account ? (
                            <span style={{ color: "var(--text-secondary)" }}>{ev.account.code}</span>
                          ) : (
                            <span style={{ color: "var(--text-muted)" }}>—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-xs" style={{ color: "var(--text-muted)" }}>
                          {formatDateTime(ev.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y md:hidden" style={{ borderColor: "var(--border-hairline)" }}>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="space-y-2 p-4">
                      <div className="ms-skeleton h-4 w-36" />
                      <div className="ms-skeleton h-4 w-full" />
                    </div>
                  ))
                : events.map((ev) => (
                    <article key={ev.id} className="space-y-1.5 px-4 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="rounded border px-2 py-0.5 font-mono text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--accent-subtle)",
                            borderColor: "var(--accent-border)",
                            color: "var(--accent)",
                          }}
                        >
                          {ev.eventType}
                        </span>
                        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed" style={{ color: "var(--text-primary)" }}>
                        {ev.summary}
                      </p>
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                        <span>{ev.actor}</span>
                        {ev.transaction ? (
                          <button
                            type="button"
                            onClick={() => onInspectTransaction(ev.transaction!.id)}
                            className="font-semibold underline-offset-2 hover:underline"
                            style={{ color: "var(--accent)" }}
                          >
                            {ev.transaction.reference}
                          </button>
                        ) : ev.account ? (
                          <span>{ev.account.code}</span>
                        ) : null}
                      </div>
                    </article>
                  ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
