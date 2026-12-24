import { config } from "../config";

export interface RiskFactorResult {
  key: string;
  label: string;
  category: string;
  raw_score: number;
  weight: number;
  contribution: number;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  summary: string;
  evidence: Record<string, unknown>;
}

export interface DetectedCycleResult {
  cycle_id: string;
  nodes: string[];
  edge_ids: string[];
  edges: Array<{
    id: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    timestamp: string;
  }>;
  length: number;
  total_amount: number;
  min_amount: number;
  max_amount: number;
  avg_amount: number;
  pass_through_ratio: number;
  involves_candidate: boolean;
  risk_score: number;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}

export interface AnalyzeTransactionPayload {
  transaction: {
    id?: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    currency: string;
    channel: string;
    ip_address: string;
    ip_country: string;
    is_vpn_or_proxy: boolean;
    destination_country: string;
    timestamp: string;
  };
  account_stats: {
    account_id: string;
    historical_amounts: number[];
    recent_tx_timestamps_from: string[];
    recent_tx_amounts_from: number[];
    recent_unique_recipients_24h: number;
    known_ips: string[];
    last_ip: string | null;
    last_ip_country: string | null;
    last_ip_timestamp: string | null;
    shared_ip_accounts_count: number;
    is_new_destination: boolean;
  };
  destination_profile: {
    account_id: string;
    country: string;
    is_high_risk_jurisdiction: boolean;
    is_watchlisted: boolean;
    prior_inbound_count: number;
    unique_senders_24h: number;
    account_age_days: number;
    baseline_risk: number;
  };
  graph_edges: Array<{
    id: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    timestamp: string;
    ip_address?: string;
    ip_country?: string;
    destination_country?: string;
  }>;
  global_amounts: number[];
}

export interface AnalyzeTransactionResult {
  overall_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  recommended_action: "ALLOW" | "REVIEW" | "HOLD" | "BLOCK";
  is_demo_estimate: boolean;
  disclaimer: string;
  summary: string;
  factors: RiskFactorResult[];
  detected_cycles: DetectedCycleResult[];
  metrics: Record<string, unknown>;
  analysis_latency_ms: number;
  model_version: string;
}

export interface CycleScanResult {
  cycles: DetectedCycleResult[];
  stats: Record<string, unknown>;
  analysis_latency_ms: number;
  algorithm: string;
}

async function fetchWithTimeout<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.RISK_SERVICE_TIMEOUT_MS);
  try {
    const res = await fetch(`${config.RISK_SERVICE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Risk service HTTP ${res.status}: ${body}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkRiskServiceHealth(): Promise<{
  ok: boolean;
  details?: Record<string, unknown>;
  error?: string;
}> {
  try {
    const data = await fetchWithTimeout<Record<string, unknown>>("/health");
    return { ok: true, details: data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Risk service unreachable",
    };
  }
}

export async function getRiskModelInfo(): Promise<Record<string, unknown>> {
  return fetchWithTimeout<Record<string, unknown>>("/model/info");
}

export async function analyzeTransactionRisk(
  payload: AnalyzeTransactionPayload
): Promise<{ result: AnalyzeTransactionResult; serviceStatus: "OK" | "FALLBACK" }> {
  try {
    const result = await fetchWithTimeout<AnalyzeTransactionResult>("/analyze/transaction", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { result, serviceStatus: "OK" };
  } catch (err) {
    console.warn("[riskClient] FastAPI unavailable, returning explicit degraded fallback:", err);
    // Honest degraded fallback when Python service is down — clearly marked as FALLBACK
    const isHighDest =
      payload.destination_profile.is_watchlisted || payload.destination_profile.is_high_risk_jurisdiction;
    const rawScore = isHighDest ? 62 : payload.transaction.is_vpn_or_proxy ? 48 : 20;
    const level = rawScore >= 70 ? "HIGH" : rawScore >= 45 ? "MEDIUM" : "LOW";
    return {
      serviceStatus: "FALLBACK",
      result: {
        overall_score: rawScore,
        risk_level: level,
        recommended_action: rawScore >= 50 ? "REVIEW" : "ALLOW",
        is_demo_estimate: true,
        disclaimer: "Degraded fallback estimate — Python FastAPI risk service was unreachable.",
        summary: `Risk service unreachable; minimal fallback policy score ${rawScore}/100 applied for manual review safety.`,
        factors: [
          {
            key: "fallback_policy",
            label: "Fallback Policy Check",
            category: "System",
            raw_score: rawScore,
            weight: 1,
            contribution: rawScore,
            severity: level,
            summary: "Python FastAPI risk engine could not be reached; applied basic destination/VPN check.",
            evidence: { error: err instanceof Error ? err.message : "Unreachable" },
          },
        ],
        detected_cycles: [],
        metrics: { fallback: true },
        analysis_latency_ms: 0,
        model_version: "fallback-unavailable",
      },
    };
  }
}

export async function scanGraphCycles(
  edges: AnalyzeTransactionPayload["graph_edges"],
  maxCycleLength = 6,
  maxCycles = 25
): Promise<CycleScanResult> {
  return fetchWithTimeout<CycleScanResult>("/analyze/cycles", {
    method: "POST",
    body: JSON.stringify({
      edges,
      max_cycle_length: maxCycleLength,
      max_cycles: maxCycles,
    }),
  });
}
