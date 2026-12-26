import {
  AlertStatus,
  Prisma,
  RecommendedAction,
  RiskLevel,
  TransactionChannel,
  TransactionStatus,
} from "@prisma/client";
import { config } from "../config";
import { prisma } from "../db";
import { AppError } from "../middleware/errorHandler";
import { analyzeTransactionRisk, type AnalyzeTransactionPayload } from "./riskClient";

export interface CreateTransactionInput {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  currency?: string;
  channel: TransactionChannel;
  description?: string;
  ipAddress: string;
  ipCountry: string;
  isVpnOrProxy: boolean;
  destinationCountry?: string;
  isSimulated?: boolean;
}

function resolveAccount(ref: string) {
  return prisma.account.findFirst({
    where: { OR: [{ id: ref }, { code: ref }] },
  });
}

function toNumber(val: Prisma.Decimal | number): number {
  return typeof val === "number" ? val : Number(val.toString());
}

function generateReference(): string {
  const suffix = Math.floor(100000 + Math.random() * 899999);
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  return `TXN-${ts}${suffix}`;
}

export async function createTransaction(input: CreateTransactionInput) {
  const [fromAccount, toAccount] = await Promise.all([
    resolveAccount(input.fromAccountId),
    resolveAccount(input.toAccountId),
  ]);

  if (!fromAccount) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", `Source account '${input.fromAccountId}' not found.`);
  }
  if (!toAccount) {
    throw new AppError(404, "ACCOUNT_NOT_FOUND", `Destination account '${input.toAccountId}' not found.`);
  }
  if (fromAccount.id === toAccount.id) {
    throw new AppError(400, "INVALID_TRANSFER", "Source and destination accounts cannot be identical.");
  }
  if (fromAccount.status === "FROZEN" && !input.isSimulated) {
    throw new AppError(409, "ACCOUNT_FROZEN", `Source account ${fromAccount.code} is currently frozen.`);
  }

  const available = toNumber(fromAccount.balance) - toNumber(fromAccount.heldBalance);
  if (!input.isSimulated && available < input.amount) {
    throw new AppError(
      400,
      "INSUFFICIENT_FUNDS",
      `Insufficient available balance on ${fromAccount.code}. Available: $${available.toFixed(2)}.`
    );
  }

  const now = new Date();
  const window24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const window14d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  // Gather read-only historical context from PostgreSQL for FastAPI risk scoring
  const [senderHistory, recentInboundDest, sharedIpSenders, graphTxns, globalTxns] = await Promise.all([
    prisma.transaction.findMany({
      where: { fromAccountId: fromAccount.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        toAccountId: true,
        amount: true,
        status: true,
        ipAddress: true,
        ipCountry: true,
        createdAt: true,
      },
    }),
    prisma.transaction.findMany({
      where: { toAccountId: toAccount.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        fromAccountId: true,
        createdAt: true,
      },
    }),
    prisma.transaction.findMany({
      where: { ipAddress: input.ipAddress },
      distinct: ["fromAccountId"],
      select: { fromAccountId: true },
    }),
    prisma.transaction.findMany({
      where: { createdAt: { gte: window14d } },
      orderBy: { createdAt: "desc" },
      take: 300,
      include: {
        fromAccount: { select: { code: true } },
        toAccount: { select: { code: true } },
      },
    }),
    prisma.transaction.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
      select: { amount: true },
    }),
  ]);

  const recentFrom24h = senderHistory.filter((t) => t.createdAt >= window24h);
  const uniqueRecipients24h = new Set(recentFrom24h.map((t) => t.toAccountId)).size;
  const isNewDestination = !senderHistory.some((t) => t.toAccountId === toAccount.id);
  const lastSenderTx = senderHistory[0] ?? null;

  const uniqueSendersDest24h = new Set(
    recentInboundDest.filter((t) => t.createdAt >= window24h).map((t) => t.fromAccountId)
  ).size;

  const sharedIpAccountsSet = new Set(sharedIpSenders.map((s) => s.fromAccountId));
  sharedIpAccountsSet.add(fromAccount.id);

  const accountAgeDays = Math.max(
    1,
    Math.floor((now.getTime() - toAccount.createdAt.getTime()) / (24 * 60 * 60 * 1000))
  );

  const destCountry = (input.destinationCountry ?? toAccount.country).toUpperCase();

  const payload: AnalyzeTransactionPayload = {
    transaction: {
      id: "CANDIDATE",
      from_account_id: fromAccount.code,
      to_account_id: toAccount.code,
      amount: input.amount,
      currency: input.currency ?? "USD",
      channel: input.channel,
      ip_address: input.ipAddress,
      ip_country: input.ipCountry.toUpperCase(),
      is_vpn_or_proxy: input.isVpnOrProxy,
      destination_country: destCountry,
      timestamp: now.toISOString(),
    },
    account_stats: {
      account_id: fromAccount.code,
      // Exclude BLOCKED transactions from normal baseline so prior fraud spikes don't mask future anomalies
      historical_amounts: senderHistory
        .filter((t) => t.status !== TransactionStatus.BLOCKED)
        .map((t) => toNumber(t.amount)),
      recent_tx_timestamps_from: recentFrom24h.map((t) => t.createdAt.toISOString()),
      recent_tx_amounts_from: recentFrom24h.map((t) => toNumber(t.amount)),
      recent_unique_recipients_24h: uniqueRecipients24h,
      known_ips: fromAccount.knownIps,
      last_ip: lastSenderTx?.ipAddress ?? null,
      last_ip_country: lastSenderTx?.ipCountry ?? null,
      last_ip_timestamp: lastSenderTx?.createdAt.toISOString() ?? null,
      shared_ip_accounts_count: sharedIpAccountsSet.size,
      is_new_destination: isNewDestination,
    },
    destination_profile: {
      account_id: toAccount.code,
      country: toAccount.country,
      is_high_risk_jurisdiction: toAccount.isHighRiskJurisdiction,
      is_watchlisted: toAccount.isWatchlisted,
      prior_inbound_count: recentInboundDest.length,
      unique_senders_24h: uniqueSendersDest24h,
      account_age_days: accountAgeDays,
      baseline_risk: toAccount.baselineRisk,
    },
    graph_edges: graphTxns.map((g) => ({
      id: g.reference,
      from_account_id: g.fromAccount.code,
      to_account_id: g.toAccount.code,
      amount: toNumber(g.amount),
      timestamp: g.createdAt.toISOString(),
      ip_address: g.ipAddress,
      ip_country: g.ipCountry,
      destination_country: g.destinationCountry,
    })),
    global_amounts: globalTxns.map((g) => toNumber(g.amount)),
  };

  // Call stateless Python FastAPI risk analysis service
  const { result: risk, serviceStatus } = await analyzeTransactionRisk(payload);

  // Determine transaction status based on policy thresholds
  let status: TransactionStatus = TransactionStatus.APPROVED;
  if (risk.overall_score >= config.RISK_BLOCK_THRESHOLD) {
    status = TransactionStatus.BLOCKED;
  } else if (risk.overall_score >= config.RISK_HOLD_THRESHOLD) {
    status = TransactionStatus.HELD;
  } else if (risk.overall_score >= config.RISK_ALERT_THRESHOLD) {
    status = TransactionStatus.UNDER_REVIEW;
  }

  const reference = generateReference();

  // Node.js owns ALL database writes atomically inside a Prisma transaction
  const created = await prisma.$transaction(async (tx) => {
    const record = await tx.transaction.create({
      data: {
        reference,
        fromAccountId: fromAccount.id,
        toAccountId: toAccount.id,
        amount: input.amount,
        currency: input.currency ?? "USD",
        channel: input.channel,
        status,
        description: input.description ?? "",
        ipAddress: input.ipAddress,
        ipCountry: input.ipCountry.toUpperCase(),
        isVpnOrProxy: input.isVpnOrProxy,
        destinationCountry: destCountry,
        riskScore: risk.overall_score,
        riskLevel: risk.risk_level as RiskLevel,
        recommendedAction: risk.recommended_action as RecommendedAction,
        riskSummary: risk.summary,
        riskServiceStatus: serviceStatus,
        isSimulated: Boolean(input.isSimulated),
        riskAssessment: {
          create: {
            overallScore: risk.overall_score,
            riskLevel: risk.risk_level as RiskLevel,
            recommendedAction: risk.recommended_action as RecommendedAction,
            modelVersion: risk.model_version,
            analysisLatencyMs: risk.analysis_latency_ms,
            summary: risk.summary,
            detectedCycles: risk.detected_cycles as unknown as Prisma.InputJsonValue,
            metrics: risk.metrics as unknown as Prisma.InputJsonValue,
            isDemoEstimate: risk.is_demo_estimate,
            factors: {
              create: risk.factors.map((f) => ({
                key: f.key,
                label: f.label,
                category: f.category,
                rawScore: f.raw_score,
                weight: f.weight,
                contribution: f.contribution,
                severity: f.severity as RiskLevel,
                summary: f.summary,
                evidence: f.evidence as unknown as Prisma.InputJsonValue,
              })),
            },
          },
        },
      },
      include: {
        fromAccount: true,
        toAccount: true,
        riskAssessment: { include: { factors: true } },
      },
    });

    // Update account balances according to hold/block/approve semantics
    if (status === TransactionStatus.APPROVED) {
      await tx.account.update({
        where: { id: fromAccount.id },
        data: { balance: { decrement: input.amount } },
      });
      await tx.account.update({
        where: { id: toAccount.id },
        data: { balance: { increment: input.amount } },
      });
    } else if (status === TransactionStatus.HELD || status === TransactionStatus.UNDER_REVIEW) {
      await tx.account.update({
        where: { id: fromAccount.id },
        data: { heldBalance: { increment: input.amount } },
      });
    }

    // Track IP in knownIps only if low risk and approved
    if (status === TransactionStatus.APPROVED && !fromAccount.knownIps.includes(input.ipAddress)) {
      await tx.account.update({
        where: { id: fromAccount.id },
        data: { knownIps: { push: input.ipAddress } },
      });
    }

    // Audit event: Transaction created
    await tx.auditEvent.create({
      data: {
        transactionId: record.id,
        accountId: fromAccount.id,
        eventType: input.isSimulated ? "SIMULATED_TRANSACTION_CREATED" : "TRANSACTION_CREATED",
        actor: input.isSimulated ? "SIMULATOR" : "API_USER",
        summary: `Transaction ${reference} ($${input.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) ${fromAccount.code} → ${toAccount.code} scored ${risk.overall_score.toFixed(1)} (${risk.risk_level}) → ${status}.`,
        metadata: {
          channel: input.channel,
          riskScore: risk.overall_score,
          riskLevel: risk.risk_level,
          recommendedAction: risk.recommended_action,
          riskServiceStatus: serviceStatus,
          modelVersion: risk.model_version,
        },
      },
    });

    // Auto-generate alert for MEDIUM+ risk above threshold
    let alertRecord = null;
    if (risk.overall_score >= config.RISK_ALERT_THRESHOLD) {
      const topFactor = [...risk.factors].sort((a, b) => b.raw_score - a.raw_score)[0];
      const title =
        risk.detected_cycles.some((c) => c.involves_candidate)
          ? "Money-Mule Cycle Detected"
          : topFactor
            ? `${topFactor.label} Alert`
            : "Suspicious Transaction Alert";

      alertRecord = await tx.alert.create({
        data: {
          transactionId: record.id,
          accountId: fromAccount.id,
          severity: risk.risk_level as RiskLevel,
          status: AlertStatus.OPEN,
          title,
          reason: risk.summary,
          riskScore: risk.overall_score,
        },
      });

      await tx.auditEvent.create({
        data: {
          transactionId: record.id,
          accountId: fromAccount.id,
          eventType: "ALERT_GENERATED",
          actor: "RISK_ENGINE",
          summary: `Alert created for ${reference}: ${title} (score ${risk.overall_score.toFixed(1)}).`,
          metadata: { alertId: alertRecord.id, severity: risk.risk_level },
        },
      });
    }

    if (status === TransactionStatus.HELD || status === TransactionStatus.BLOCKED) {
      await tx.auditEvent.create({
        data: {
          transactionId: record.id,
          accountId: fromAccount.id,
          eventType: status === TransactionStatus.BLOCKED ? "TRANSACTION_BLOCKED" : "TRANSACTION_HELD",
          actor: "RISK_ENGINE",
          summary: `Auto-${status.toLowerCase()} policy applied to ${reference} (score ${risk.overall_score.toFixed(1)}).`,
          metadata: { threshold: status === TransactionStatus.BLOCKED ? config.RISK_BLOCK_THRESHOLD : config.RISK_HOLD_THRESHOLD },
        },
      });
    }

    return { record, alert: alertRecord };
  });

  return created;
}

export async function reviewTransaction(
  idOrRef: string,
  newStatus: "APPROVED" | "HELD" | "UNDER_REVIEW" | "BLOCKED" | "CLEARED",
  reviewNote: string,
  reviewedBy: string
) {
  const existing = await prisma.transaction.findFirst({
    where: { OR: [{ id: idOrRef }, { reference: idOrRef }] },
    include: { fromAccount: true, toAccount: true },
  });

  if (!existing) {
    throw new AppError(404, "TRANSACTION_NOT_FOUND", `Transaction '${idOrRef}' not found.`);
  }

  const prevStatus = existing.status;
  const amount = toNumber(existing.amount);

  const updated = await prisma.$transaction(async (tx) => {
    const wasSettled = prevStatus === TransactionStatus.APPROVED || prevStatus === TransactionStatus.CLEARED;
    const wasHeld = prevStatus === TransactionStatus.HELD || prevStatus === TransactionStatus.UNDER_REVIEW;
    const willSettle = newStatus === "APPROVED" || newStatus === "CLEARED";
    const willHold = newStatus === "HELD" || newStatus === "UNDER_REVIEW";

    // Adjust sender/receiver balances safely based on state transition
    if (wasHeld && willSettle) {
      await tx.account.update({
        where: { id: existing.fromAccountId },
        data: {
          heldBalance: { decrement: Math.min(amount, toNumber(existing.fromAccount.heldBalance)) },
          balance: { decrement: amount },
        },
      });
      await tx.account.update({
        where: { id: existing.toAccountId },
        data: { balance: { increment: amount } },
      });
    } else if (wasHeld && newStatus === "BLOCKED") {
      await tx.account.update({
        where: { id: existing.fromAccountId },
        data: {
          heldBalance: { decrement: Math.min(amount, toNumber(existing.fromAccount.heldBalance)) },
        },
      });
    } else if (!wasSettled && !wasHeld && willHold) {
      await tx.account.update({
        where: { id: existing.fromAccountId },
        data: { heldBalance: { increment: amount } },
      });
    } else if (wasSettled && willHold) {
      await tx.account.update({
        where: { id: existing.fromAccountId },
        data: { heldBalance: { increment: amount } },
      });
    }

    await tx.transaction.update({
      where: { id: existing.id },
      data: {
        status: newStatus,
        reviewNote,
        reviewedBy,
        reviewedAt: new Date(),
      },
    });

    // Resolve open alerts automatically when transaction is cleared/approved/blocked
    if (newStatus === "CLEARED" || newStatus === "APPROVED" || newStatus === "BLOCKED") {
      await tx.alert.updateMany({
        where: {
          transactionId: existing.id,
          status: { in: [AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.ESCALATED] },
        },
        data: {
          status: newStatus === "BLOCKED" ? AlertStatus.RESOLVED : AlertStatus.DISMISSED,
          resolvedBy: reviewedBy,
          resolutionNote: reviewNote,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        transactionId: existing.id,
        accountId: existing.fromAccountId,
        eventType: `TRANSACTION_${newStatus}`,
        actor: reviewedBy,
        summary: `Transaction ${existing.reference} transitioned ${prevStatus} → ${newStatus}. Note: ${reviewNote}`,
        metadata: { previousStatus: prevStatus, newStatus, reviewNote },
      },
    });

    return tx.transaction.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        fromAccount: true,
        toAccount: true,
        riskAssessment: {
          include: {
            factors: { orderBy: { contribution: "desc" } },
          },
        },
        alerts: { orderBy: { createdAt: "desc" } },
        auditEvents: { orderBy: { createdAt: "desc" } },
      },
    });
  });

  return updated;
}
