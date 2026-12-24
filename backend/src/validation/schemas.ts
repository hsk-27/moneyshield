import { z } from "zod";

export const AccountTypeSchema = z.enum(["CHECKING", "SAVINGS", "BUSINESS", "MERCHANT", "SHELL"]);
export const AccountStatusSchema = z.enum(["ACTIVE", "FROZEN", "UNDER_REVIEW"]);
export const TransactionChannelSchema = z.enum(["WIRE", "ACH", "CARD", "INSTANT", "CRYPTO_BRIDGE"]);
export const TransactionStatusSchema = z.enum(["PENDING", "APPROVED", "HELD", "UNDER_REVIEW", "BLOCKED", "CLEARED"]);
export const RiskLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export const AlertStatusSchema = z.enum(["OPEN", "ACKNOWLEDGED", "ESCALATED", "RESOLVED", "DISMISSED"]);

export const CreateAccountSchema = z.object({
  holderName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  accountType: AccountTypeSchema.default("CHECKING"),
  country: z.string().trim().length(2).transform((s) => s.toUpperCase()).default("US"),
  balance: z.coerce.number().min(0).max(100_000_000).default(25000),
  currency: z.string().trim().length(3).transform((s) => s.toUpperCase()).default("USD"),
  isWatchlisted: z.boolean().default(false),
  isHighRiskJurisdiction: z.boolean().default(false),
  baselineRisk: z.coerce.number().min(0).max(100).default(10),
  knownIps: z.array(z.string().trim().min(7).max(45)).optional(),
});

export const UpdateAccountSchema = z.object({
  status: AccountStatusSchema.optional(),
  isWatchlisted: z.boolean().optional(),
  isHighRiskJurisdiction: z.boolean().optional(),
  baselineRisk: z.coerce.number().min(0).max(100).optional(),
  balanceDelta: z.coerce.number().min(-10_000_000).max(10_000_000).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const CreateTransactionSchema = z
  .object({
    fromAccountId: z.string().trim().min(1),
    toAccountId: z.string().trim().min(1),
    amount: z.coerce.number().positive().max(10_000_000),
    currency: z.string().trim().length(3).transform((s) => s.toUpperCase()).default("USD"),
    channel: TransactionChannelSchema.default("WIRE"),
    description: z.string().trim().max(300).default(""),
    ipAddress: z.string().trim().min(7).max(45).default("203.0.113.10"),
    ipCountry: z.string().trim().length(2).transform((s) => s.toUpperCase()).default("US"),
    isVpnOrProxy: z.boolean().default(false),
    destinationCountry: z.string().trim().length(2).transform((s) => s.toUpperCase()).optional(),
    isSimulated: z.boolean().default(false),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    message: "Source and destination accounts must be different.",
    path: ["toAccountId"],
  });

export const TransactionFilterSchema = z.object({
  search: z.string().trim().optional(),
  status: TransactionStatusSchema.optional(),
  riskLevel: RiskLevelSchema.optional(),
  channel: TransactionChannelSchema.optional(),
  accountId: z.string().trim().optional(),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
  minRisk: z.coerce.number().min(0).max(100).optional(),
  isSimulated: z.enum(["true", "false"]).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  sortBy: z.enum(["createdAt", "amount", "riskScore"]).default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const ReviewTransactionSchema = z.object({
  status: z.enum(["APPROVED", "HELD", "UNDER_REVIEW", "BLOCKED", "CLEARED"]),
  reviewNote: z.string().trim().min(2).max(500),
  reviewedBy: z.string().trim().min(2).max(80).default("ANALYST"),
});

export const UpdateAlertSchema = z.object({
  status: AlertStatusSchema,
  resolvedBy: z.string().trim().min(2).max(80).default("ANALYST"),
  resolutionNote: z.string().trim().max(500).optional(),
});

export const SimulateScenarioSchema = z.object({
  scenario: z.enum([
    "normal",
    "zscore_spike",
    "velocity_burst",
    "mule_ring",
    "ip_anomaly",
    "high_risk_destination",
  ]),
  fromAccountId: z.string().optional(),
  toAccountId: z.string().optional(),
});

export const CycleScanQuerySchema = z.object({
  maxCycleLength: z.coerce.number().int().min(2).max(8).default(6),
  maxCycles: z.coerce.number().int().min(1).max(50).default(25),
});
