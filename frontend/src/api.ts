import type {
  Account,
  AlertRecord,
  AlertStatus,
  AuditEventRecord,
  CycleScanPayload,
  DeepAnalytics,
  HealthStatus,
  OverviewAnalytics,
  TransactionChannel,
  TransactionRecord,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { message?: string; error?: string };
      message = err.message || err.error || message;
    } catch {
      // ignore json parse failure
    }
    const error = new Error(message) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  return (await res.json()) as T;
}

export const api = {
  health: () => request<HealthStatus>("/health"),

  analyticsOverview: () => request<OverviewAnalytics>("/analytics/overview"),
  analyticsDeep: () => request<DeepAnalytics>("/analytics/deep"),

  getAccounts: (params?: { search?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.status) q.set("status", params.status);
    const qs = q.toString();
    return request<{ accounts: Account[]; total: number }>(`/accounts${qs ? `?${qs}` : ""}`);
  },
  getAccount: (id: string) => request<{ account: Account & { outgoingTransactions: TransactionRecord[]; incomingTransactions: TransactionRecord[]; alerts: AlertRecord[]; auditEvents: AuditEventRecord[] } }>(`/accounts/${id}`),
  createAccount: (body: {
    holderName: string;
    email: string;
    accountType: string;
    country: string;
    balance: number;
    isWatchlisted?: boolean;
    isHighRiskJurisdiction?: boolean;
    baselineRisk?: number;
  }) => request<{ account: Account }>("/accounts", { method: "POST", body: JSON.stringify(body) }),
  updateAccount: (id: string, body: Record<string, unknown>) =>
    request<{ account: Account }>(`/accounts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),

  getTransactions: (params: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") q.set(k, String(v));
    });
    return request<{
      items: TransactionRecord[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>(`/transactions?${q.toString()}`);
  },
  getTransaction: (id: string) => request<{ transaction: TransactionRecord }>(`/transactions/${id}`),
  createTransaction: (body: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    channel: TransactionChannel;
    description: string;
    ipAddress: string;
    ipCountry: string;
    isVpnOrProxy: boolean;
    destinationCountry?: string;
    isSimulated?: boolean;
  }) =>
    request<{ transaction: TransactionRecord; alert: AlertRecord | null }>("/transactions", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  reviewTransaction: (id: string, body: { status: string; reviewNote: string; reviewedBy: string }) =>
    request<{ transaction: TransactionRecord }>(`/transactions/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  getAlerts: (params?: { status?: string; severity?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.severity) q.set("severity", params.severity);
    const qs = q.toString();
    return request<{ alerts: AlertRecord[]; total: number }>(`/alerts${qs ? `?${qs}` : ""}`);
  },
  updateAlert: (id: string, body: { status: AlertStatus; resolvedBy: string; resolutionNote?: string }) =>
    request<{ alert: AlertRecord }>(`/alerts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),

  getAuditEvents: (params?: { eventType?: string; search?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.eventType) q.set("eventType", params.eventType);
    if (params?.search) q.set("search", params.search);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request<{ events: AuditEventRecord[]; eventTypes: string[]; total: number }>(`/audit${qs ? `?${qs}` : ""}`);
  },

  scanCycles: (maxCycleLength = 6) =>
    request<CycleScanPayload>(`/risk/cycles?maxCycleLength=${maxCycleLength}`),

  runSimulation: (scenario: string) =>
    request<{
      scenario: string;
      count: number;
      alertsGenerated: number;
      transactions: TransactionRecord[];
    }>("/simulate/scenario", { method: "POST", body: JSON.stringify({ scenario }) }),

  rateLimitStatus: () =>
    request<{
      api: RateLimitSnapshot;
      transactions: RateLimitSnapshot;
    }>("/simulate/rate-limit/status"),

  rateLimitProbe: async (): Promise<{ status: number; ok: boolean; remaining: string | null; retryAfter: string | null; body: Record<string, unknown> }> => {
    const res = await fetch(`${API_BASE}/simulate/rate-limit/probe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const body = (await res.json()) as Record<string, unknown>;
    return {
      status: res.status,
      ok: res.ok,
      remaining: res.headers.get("X-RateLimit-Remaining"),
      retryAfter: res.headers.get("Retry-After"),
      body,
    };
  },

  rateLimitReset: () =>
    request<{ reset: boolean; api: RateLimitSnapshot; transactions: RateLimitSnapshot }>("/simulate/rate-limit/reset", {
      method: "POST",
    }),
};

export interface RateLimitSnapshot {
  name: string;
  capacity: number;
  refillPerSec: number;
  activeBuckets: number;
  totalAllowed: number;
  totalRejected: number;
  buckets: Array<{
    key: string;
    tokens: number;
    capacity: number;
    utilizationPct: number;
    totalAllowed: number;
    totalRejected: number;
  }>;
}
