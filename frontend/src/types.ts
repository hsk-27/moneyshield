export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TransactionStatus = "PENDING" | "APPROVED" | "HELD" | "UNDER_REVIEW" | "BLOCKED" | "CLEARED";
export type TransactionChannel = "WIRE" | "ACH" | "CARD" | "INSTANT" | "CRYPTO_BRIDGE";
export type AccountType = "CHECKING" | "SAVINGS" | "BUSINESS" | "MERCHANT" | "SHELL";
export type AccountStatus = "ACTIVE" | "FROZEN" | "UNDER_REVIEW";
export type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "ESCALATED" | "RESOLVED" | "DISMISSED";

export interface HealthStatus {
  status: "ok" | "degraded" | "error";
  timestamp: string;
  components: {
    postgres: { ok: boolean; error?: string };
    riskService: { ok: boolean; details?: Record<string, unknown>; error?: string };
  };
  disclaimer: string;
}

export interface Account {
  id: string;
  code: string;
  holderName: string;
  email: string;
  accountType: AccountType;
  country: string;
  balance: number;
  heldBalance: number;
  availableBalance: number;
  currency: string;
  status: AccountStatus;
  isWatchlisted: boolean;
  isHighRiskJurisdiction: boolean;
  baselineRisk: number;
  knownIps: string[];
  txCount?: number;
  outgoingCount?: number;
  incomingCount?: number;
  alertCount?: number;
  createdAt: string;
}

export interface RiskFactor {
  id: string;
  key: string;
  label: string;
  category: string;
  rawScore: number;
  weight: number;
  contribution: number;
  severity: RiskLevel;
  summary: string;
  evidence: Record<string, unknown>;
}

export interface DetectedCycle {
  cycle_id: string;
  nodes: string[];
  edge_ids?: string[];
  edges?: Array<{
    id: string;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    timestamp: string;
  }>;
  length: number;
  total_amount: number;
  min_amount?: number;
  max_amount?: number;
  avg_amount?: number;
  pass_through_ratio: number;
  involves_candidate?: boolean;
  risk_score: number;
  severity: RiskLevel;
}

export interface RiskAssessment {
  id: string;
  overallScore: number;
  riskLevel: RiskLevel;
  recommendedAction: "ALLOW" | "REVIEW" | "HOLD" | "BLOCK";
  modelVersion: string;
  analysisLatencyMs: number;
  summary: string;
  detectedCycles: DetectedCycle[];
  metrics: Record<string, unknown>;
  isDemoEstimate: boolean;
  factors: RiskFactor[];
}

export interface TransactionRecord {
  id: string;
  reference: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  currency: string;
  channel: TransactionChannel;
  status: TransactionStatus;
  description: string;
  ipAddress: string;
  ipCountry: string;
  isVpnOrProxy: boolean;
  destinationCountry: string;
  riskScore: number;
  riskLevel: RiskLevel;
  recommendedAction: "ALLOW" | "REVIEW" | "HOLD" | "BLOCK";
  riskSummary: string;
  riskServiceStatus: string;
  isSimulated: boolean;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  fromAccount: Pick<Account, "id" | "code" | "holderName" | "country" | "accountType"> & Partial<Account>;
  toAccount: Pick<Account, "id" | "code" | "holderName" | "country" | "accountType"> & Partial<Account>;
  alertCount?: number;
  riskAssessment?: RiskAssessment | null;
  alerts?: AlertRecord[];
  auditEvents?: AuditEventRecord[];
}

export interface AlertRecord {
  id: string;
  transactionId: string;
  accountId: string;
  severity: RiskLevel;
  status: AlertStatus;
  title: string;
  reason: string;
  riskScore: number;
  resolvedBy?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
  transaction?: TransactionRecord;
  account?: Pick<Account, "code" | "holderName" | "status">;
}

export interface AuditEventRecord {
  id: string;
  transactionId?: string | null;
  accountId?: string | null;
  eventType: string;
  actor: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  transaction?: { id: string; reference: string; status: string; riskScore: number } | null;
  account?: { id: string; code: string; holderName: string } | null;
}

export interface OverviewAnalytics {
  kpis: {
    totalTransactions: number;
    totalVolume: number;
    avgAmount: number;
    avgRiskScore: number;
    heldCount: number;
    blockedCount: number;
    highRiskCount: number;
    highRiskVolume: number;
    last24hCount: number;
    openAlerts: number;
    criticalAlerts: number;
    totalAccounts: number;
    frozenAccounts: number;
    watchlistedAccounts: number;
  };
  dailyTrends: Array<{
    date: string;
    txCount: number;
    volume: number;
    avgRisk: number;
    suspiciousCount: number;
    rolling3dAvgVolume: number;
    cumulativeVolume: number;
    prevDayCount: number;
  }>;
  riskDistribution: Array<{
    level: RiskLevel;
    count: number;
    volume: number;
    avgScore: number;
    sharePct: number;
  }>;
  channelBreakdown: Array<{
    channel: string;
    count: number;
    volume: number;
    avgRisk: number;
    volumeRank: number;
  }>;
  topRiskyAccounts: Array<{
    id: string;
    code: string;
    holderName: string;
    country: string;
    accountType: string;
    status: string;
    isWatchlisted: boolean;
    txCount: number;
    totalOutflow: number;
    avgRisk: number;
    maxRisk: number;
    highRiskTxns: number;
    riskRank: number;
    outflowPercentile: number;
  }>;
}

export interface DeepAnalytics {
  sqlTechniques: string[];
  scoreHistogram: Array<{ range: string; bucketStart: number; count: number; volume: number }>;
  hourlyPattern: Array<{ hour: number; label: string; txCount: number; volume: number; avgRisk: number }>;
  destinationLeaderboard: Array<{
    country: string;
    txCount: number;
    uniqueSenders: number;
    totalVolume: number;
    avgRisk: number;
    flaggedCount: number;
    riskRank: number;
  }>;
  velocityBursts: Array<{
    reference: string;
    fromCode: string;
    fromHolder: string;
    amount: number;
    riskScore: number;
    createdAt: string;
    txnsInPrev1h: number;
    amountInPrev1h: number;
    minutesSincePrev: number;
  }>;
  zscoreOutliers: Array<{
    reference: string;
    fromCode: string;
    toCode: string;
    amount: number;
    riskScore: number;
    riskLevel: RiskLevel;
    destinationCountry: string;
    zScore: number;
    amountQuartile: number;
  }>;
}

export interface CycleScanPayload {
  cycles: DetectedCycle[];
  stats: Record<string, string | number>;
  analysis_latency_ms: number;
  algorithm: string;
  graph: {
    nodes: Array<{
      code: string;
      holderName: string;
      country: string;
      accountType: string;
      isWatchlisted: boolean;
      status: string;
      inCycle: boolean;
    }>;
    edges: Array<{
      id: string;
      from_account_id: string;
      to_account_id: string;
      amount: number;
      timestamp: string;
      inCycle: boolean;
    }>;
  };
}
