import {
  AccountStatus,
  AccountType,
  AlertStatus,
  PrismaClient,
  RecommendedAction,
  RiskLevel,
  TransactionChannel,
  TransactionStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

function daysAgo(days: number, hoursOffset = 0, minutesOffset = 0): Date {
  const now = new Date();
  return new Date(now.getTime() - (days * 24 * 60 + hoursOffset * 60 + minutesOffset) * 60 * 1000);
}

function deterministicRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface FactorSeed {
  key: string;
  label: string;
  category: string;
  rawScore: number;
  weight: number;
  summary: string;
  evidence: Record<string, unknown>;
}

function severityFor(score: number): RiskLevel {
  if (score >= 85) return RiskLevel.CRITICAL;
  if (score >= 70) return RiskLevel.HIGH;
  if (score >= 45) return RiskLevel.MEDIUM;
  return RiskLevel.LOW;
}

function actionFor(score: number): RecommendedAction {
  if (score >= 90) return RecommendedAction.BLOCK;
  if (score >= 70) return RecommendedAction.HOLD;
  if (score >= 50) return RecommendedAction.REVIEW;
  return RecommendedAction.ALLOW;
}

function buildFactors(overrides: Partial<Record<string, { raw: number; summary: string; evidence?: Record<string, unknown> }>>): FactorSeed[] {
  const defs = [
    {
      key: "mule_cycle",
      label: "Money-Mule Cycle (3-Color DFS)",
      category: "Graph Network",
      weight: 0.22,
      defaultRaw: 0,
      defaultSummary: "No directed money-mule cycles detected via three-color DFS.",
    },
    {
      key: "amount_zscore",
      label: "Amount Z-Score Anomaly",
      category: "Statistical",
      weight: 0.2,
      defaultRaw: 10,
      defaultSummary: "Transaction amount aligns with historical baseline.",
    },
    {
      key: "velocity",
      label: "Transaction Velocity",
      category: "Behavioral",
      weight: 0.18,
      defaultRaw: 8,
      defaultSummary: "Normal transaction velocity across 5m/1h/24h windows.",
    },
    {
      key: "destination_risk",
      label: "Destination Risk Profile",
      category: "Counterparty",
      weight: 0.15,
      defaultRaw: 12,
      defaultSummary: "Established low-risk counterparty jurisdiction.",
    },
    {
      key: "ip_anomaly",
      label: "IP & Geolocation Anomaly",
      category: "Network Identity",
      weight: 0.13,
      defaultRaw: 5,
      defaultSummary: "Origin IP matches sender history with no proxy flag.",
    },
    {
      key: "ml_isolation_forest",
      label: "Isolation Forest ML Signal",
      category: "Machine Learning",
      weight: 0.12,
      defaultRaw: 11,
      defaultSummary: "In-distribution feature vector under IsolationForest baseline.",
    },
  ];

  return defs.map((d) => {
    const ov = overrides[d.key];
    return {
      key: d.key,
      label: d.label,
      category: d.category,
      rawScore: ov ? ov.raw : d.defaultRaw,
      weight: d.weight,
      summary: ov ? ov.summary : d.defaultSummary,
      evidence: ov?.evidence ?? { seeded: true },
    };
  });
}

async function seed() {
  const ifEmpty = process.argv.includes("--if-empty");
  const existingCount = await prisma.account.count();
  if (ifEmpty && existingCount > 0) {
    console.log(`[seed] Database already contains ${existingCount} accounts. Skipping seed.`);
    return;
  }

  console.log("[seed] Resetting and seeding MoneyShield PostgreSQL database...");

  // Clear in dependency order
  await prisma.auditEvent.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.riskFactor.deleteMany();
  await prisma.riskAssessment.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.account.deleteMany();

  const accountsData = [
    {
      code: "ACC-1001",
      holderName: "Northstar Logistics LLC",
      email: "treasury@northstar-logistics.example",
      accountType: AccountType.BUSINESS,
      country: "US",
      balance: 284500.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 8,
      knownIps: ["203.0.113.10", "203.0.113.11"],
      createdAt: daysAgo(420),
    },
    {
      code: "ACC-1002",
      holderName: "Elena Vance",
      email: "elena.vance@example.com",
      accountType: AccountType.CHECKING,
      country: "US",
      balance: 42300.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 6,
      knownIps: ["198.51.100.12"],
      createdAt: daysAgo(380),
    },
    {
      code: "ACC-1003",
      holderName: "Marcus Sterling",
      email: "m.sterling@example.com",
      accountType: AccountType.SAVINGS,
      country: "GB",
      balance: 91200.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 9,
      knownIps: ["203.0.113.45"],
      createdAt: daysAgo(310),
    },
    {
      code: "ACC-1004",
      holderName: "Harborview Cloud Retail",
      email: "billing@harborview-retail.example",
      accountType: AccountType.MERCHANT,
      country: "US",
      balance: 165800.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 10,
      knownIps: ["203.0.113.20"],
      createdAt: daysAgo(500),
    },
    {
      code: "ACC-1005",
      holderName: "Priya Nair",
      email: "priya.nair@example.com",
      accountType: AccountType.CHECKING,
      country: "CA",
      balance: 28750.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 7,
      knownIps: ["203.0.113.71"],
      createdAt: daysAgo(290),
    },
    {
      code: "ACC-1006",
      holderName: "Solstice Health Payroll",
      email: "payroll@solstice-health.example",
      accountType: AccountType.BUSINESS,
      country: "US",
      balance: 512000.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 5,
      knownIps: ["203.0.113.30"],
      createdAt: daysAgo(620),
    },
    {
      code: "ACC-1007",
      holderName: "Daniel Brooks",
      email: "d.brooks@example.com",
      accountType: AccountType.CHECKING,
      country: "DE",
      balance: 19400.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 12,
      knownIps: ["203.0.113.88"],
      createdAt: daysAgo(215),
    },
    {
      code: "ACC-1008",
      holderName: "Apex Digital Supply",
      email: "ops@apex-supply.example",
      accountType: AccountType.MERCHANT,
      country: "US",
      balance: 118900.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 11,
      knownIps: ["203.0.113.55"],
      createdAt: daysAgo(450),
    },
    // Money-Mule Ring Alpha (3-node cycle: ACC-2001 -> ACC-2002 -> ACC-2003 -> ACC-2001)
    {
      code: "ACC-2001",
      holderName: "Redwood Trading Co",
      email: "finance@redwood-trading.example",
      accountType: AccountType.SHELL,
      country: "PA",
      balance: 64500.0,
      heldBalance: 14200.0,
      status: AccountStatus.UNDER_REVIEW,
      isWatchlisted: true,
      isHighRiskJurisdiction: true,
      baselineRisk: 62,
      knownIps: ["185.220.101.4"],
      createdAt: daysAgo(28),
    },
    {
      code: "ACC-2002",
      holderName: "Kestrel Ventures Ltd",
      email: "desk@kestrel-ventures.example",
      accountType: AccountType.SHELL,
      country: "KY",
      balance: 51200.0,
      heldBalance: 0,
      status: AccountStatus.UNDER_REVIEW,
      isWatchlisted: false,
      isHighRiskJurisdiction: true,
      baselineRisk: 58,
      knownIps: ["185.220.101.4", "45.155.205.9"],
      createdAt: daysAgo(21),
    },
    {
      code: "ACC-2003",
      holderName: "Cobalt Holdings IBC",
      email: "ops@cobalt-holdings.example",
      accountType: AccountType.SHELL,
      country: "VG",
      balance: 47800.0,
      heldBalance: 13850.0,
      status: AccountStatus.FROZEN,
      isWatchlisted: true,
      isHighRiskJurisdiction: true,
      baselineRisk: 70,
      knownIps: ["185.220.101.4"],
      createdAt: daysAgo(12),
    },
    // Money-Mule Ring Beta (4-node cycle: ACC-3001 -> ACC-3002 -> ACC-3003 -> ACC-3004 -> ACC-3001)
    {
      code: "ACC-3001",
      holderName: "Viktor Kozlov",
      email: "v.kozlov@example.com",
      accountType: AccountType.CHECKING,
      country: "CY",
      balance: 33400.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: true,
      baselineRisk: 46,
      knownIps: ["45.155.205.12"],
      createdAt: daysAgo(19),
    },
    {
      code: "ACC-3002",
      holderName: "Sienna Market Exchange",
      email: "clearing@sienna-mx.example",
      accountType: AccountType.MERCHANT,
      country: "AE",
      balance: 89600.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 38,
      knownIps: ["103.21.244.8"],
      createdAt: daysAgo(40),
    },
    {
      code: "ACC-3003",
      holderName: "Lumen Relay Corp",
      email: "pay@lumen-relay.example",
      accountType: AccountType.SHELL,
      country: "SC",
      balance: 24900.0,
      heldBalance: 0,
      status: AccountStatus.UNDER_REVIEW,
      isWatchlisted: false,
      isHighRiskJurisdiction: true,
      baselineRisk: 54,
      knownIps: ["103.21.244.8"],
      createdAt: daysAgo(10),
    },
    {
      code: "ACC-3004",
      holderName: "Atlas Bridge Escrow",
      email: "escrow@atlas-bridge.example",
      accountType: AccountType.BUSINESS,
      country: "HK",
      balance: 112500.0,
      heldBalance: 0,
      status: AccountStatus.ACTIVE,
      isWatchlisted: false,
      isHighRiskJurisdiction: false,
      baselineRisk: 34,
      knownIps: ["45.155.205.12"],
      createdAt: daysAgo(55),
    },
    // High-risk offshore collector
    {
      code: "ACC-4001",
      holderName: "Orion Offshore Clearing",
      email: "settlement@orion-offshore.example",
      accountType: AccountType.SHELL,
      country: "BZ",
      balance: 215000.0,
      heldBalance: 29400.0,
      status: AccountStatus.FROZEN,
      isWatchlisted: true,
      isHighRiskJurisdiction: true,
      baselineRisk: 88,
      knownIps: ["185.220.102.7"],
      createdAt: daysAgo(9),
    },
  ];

  const accounts: Record<string, { id: string; code: string; country: string }> = {};
  for (const data of accountsData) {
    const acc = await prisma.account.create({ data });
    accounts[acc.code] = { id: acc.id, code: acc.code, country: acc.country };
  }

  let txnCounter = 1000;
  const rand = deterministicRand(20261223);

  async function createSeededTxn(opts: {
    from: string;
    to: string;
    amount: number;
    channel: TransactionChannel;
    status: TransactionStatus;
    description: string;
    ip: string;
    ipCountry: string;
    vpn?: boolean;
    destCountry?: string;
    riskScore: number;
    summary: string;
    createdAt: Date;
    factors: FactorSeed[];
    detectedCycles?: unknown[];
    metrics?: Record<string, unknown>;
    alert?: { title: string; reason: string; status: AlertStatus };
    reviewNote?: string;
    reviewedBy?: string;
  }) {
    txnCounter += 1;
    const reference = `TXN-${txnCounter}`;
    const level = severityFor(opts.riskScore);
    const action = actionFor(opts.riskScore);
    const fromAcc = accounts[opts.from];
    const toAcc = accounts[opts.to];

    const tx = await prisma.transaction.create({
      data: {
        reference,
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
        amount: opts.amount,
        currency: "USD",
        channel: opts.channel,
        status: opts.status,
        description: opts.description,
        ipAddress: opts.ip,
        ipCountry: opts.ipCountry,
        isVpnOrProxy: opts.vpn ?? false,
        destinationCountry: opts.destCountry ?? toAcc.country,
        riskScore: opts.riskScore,
        riskLevel: level,
        recommendedAction: action,
        riskSummary: opts.summary,
        riskServiceStatus: "OK",
        isSimulated: false,
        reviewNote: opts.reviewNote,
        reviewedBy: opts.reviewedBy,
        reviewedAt: opts.reviewedBy ? new Date(opts.createdAt.getTime() + 45 * 60 * 1000) : null,
        createdAt: opts.createdAt,
        riskAssessment: {
          create: {
            overallScore: opts.riskScore,
            riskLevel: level,
            recommendedAction: action,
            modelVersion: "moneyshield-risk-v1.0",
            analysisLatencyMs: Number((4.5 + rand() * 9.5).toFixed(2)),
            summary: opts.summary,
            detectedCycles: (opts.detectedCycles ?? []) as never,
            metrics: (opts.metrics ?? { seeded: true }) as never,
            isDemoEstimate: true,
            createdAt: opts.createdAt,
            factors: {
              create: opts.factors.map((f) => ({
                key: f.key,
                label: f.label,
                category: f.category,
                rawScore: f.rawScore,
                weight: f.weight,
                contribution: Number((f.rawScore * f.weight).toFixed(2)),
                severity: severityFor(f.rawScore),
                summary: f.summary,
                evidence: f.evidence as never,
              })),
            },
          },
        },
      },
    });

    await prisma.auditEvent.create({
      data: {
        transactionId: tx.id,
        accountId: fromAcc.id,
        eventType: "TRANSACTION_CREATED",
        actor: "SYSTEM",
        summary: `Transaction ${reference} ($${opts.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) from ${opts.from} to ${opts.to} recorded with status ${opts.status}.`,
        metadata: { channel: opts.channel, riskScore: opts.riskScore, riskLevel: level, isDemoSeed: true },
        createdAt: opts.createdAt,
      },
    });

    if (opts.alert) {
      await prisma.alert.create({
        data: {
          transactionId: tx.id,
          accountId: fromAcc.id,
          severity: level,
          status: opts.alert.status,
          title: opts.alert.title,
          reason: opts.alert.reason,
          riskScore: opts.riskScore,
          createdAt: opts.createdAt,
        },
      });
      await prisma.auditEvent.create({
        data: {
          transactionId: tx.id,
          accountId: fromAcc.id,
          eventType: "ALERT_GENERATED",
          actor: "RISK_ENGINE",
          summary: `Alert triggered for ${reference}: ${opts.alert.title} (score ${opts.riskScore.toFixed(1)}).`,
          metadata: { severity: level, alertStatus: opts.alert.status },
          createdAt: new Date(opts.createdAt.getTime() + 1000),
        },
      });
    }

    if (opts.status === TransactionStatus.HELD || opts.status === TransactionStatus.BLOCKED) {
      await prisma.auditEvent.create({
        data: {
          transactionId: tx.id,
          accountId: fromAcc.id,
          eventType: opts.status === TransactionStatus.BLOCKED ? "TRANSACTION_BLOCKED" : "TRANSACTION_HELD",
          actor: opts.reviewedBy ?? "RISK_ENGINE",
          summary: `Transaction ${reference} placed in ${opts.status} state. ${opts.reviewNote ?? ""}`.trim(),
          metadata: { riskScore: opts.riskScore, reason: opts.summary },
          createdAt: new Date(opts.createdAt.getTime() + 2000),
        },
      });
    }

    return tx;
  }

  // 1) Normal baseline transactions spread across the last 21 days (42 transactions)
  const normalRoutes: Array<{
    from: string;
    to: string;
    minAmt: number;
    maxAmt: number;
    channel: TransactionChannel;
    desc: string;
    ip: string;
    country: string;
  }> = [
    { from: "ACC-1006", to: "ACC-1002", minAmt: 2800, maxAmt: 3400, channel: TransactionChannel.ACH, desc: "Bi-weekly salary deposit", ip: "203.0.113.30", country: "US" },
    { from: "ACC-1006", to: "ACC-1005", minAmt: 2400, maxAmt: 2950, channel: TransactionChannel.ACH, desc: "Contractor payroll disbursement", ip: "203.0.113.30", country: "US" },
    { from: "ACC-1002", to: "ACC-1004", minAmt: 85, maxAmt: 420, channel: TransactionChannel.CARD, desc: "Cloud retail purchase", ip: "198.51.100.12", country: "US" },
    { from: "ACC-1001", to: "ACC-1008", minAmt: 1100, maxAmt: 2800, channel: TransactionChannel.WIRE, desc: "Freight supplies invoice", ip: "203.0.113.10", country: "US" },
    { from: "ACC-1003", to: "ACC-1004", minAmt: 190, maxAmt: 680, channel: TransactionChannel.CARD, desc: "Equipment order settlement", ip: "203.0.113.45", country: "GB" },
    { from: "ACC-1005", to: "ACC-1008", minAmt: 140, maxAmt: 520, channel: TransactionChannel.INSTANT, desc: "Vendor payment", ip: "203.0.113.71", country: "CA" },
    { from: "ACC-1007", to: "ACC-1001", minAmt: 620, maxAmt: 1850, channel: TransactionChannel.WIRE, desc: "European logistics retainer", ip: "203.0.113.88", country: "DE" },
    { from: "ACC-1004", to: "ACC-1001", minAmt: 950, maxAmt: 2150, channel: TransactionChannel.ACH, desc: "Fulfillment partner fee", ip: "203.0.113.20", country: "US" },
  ];

  for (let i = 0; i < 42; i++) {
    const r = normalRoutes[i % normalRoutes.length];
    const amt = Number((r.minAmt + rand() * (r.maxAmt - r.minAmt)).toFixed(2));
    const day = Math.floor((i / 42) * 20);
    const hour = Math.floor(rand() * 18);
    const score = Number((7 + rand() * 24).toFixed(1));
    await createSeededTxn({
      from: r.from,
      to: r.to,
      amount: amt,
      channel: r.channel,
      status: score > 27 ? TransactionStatus.CLEARED : TransactionStatus.APPROVED,
      description: r.desc,
      ip: r.ip,
      ipCountry: r.country,
      riskScore: score,
      summary: `Risk score ${score}/100 (LOW) — consistent with historical baseline.`,
      createdAt: daysAgo(day, hour, Math.floor(rand() * 59)),
      factors: buildFactors({
        amount_zscore: { raw: Number((4 + rand() * 18).toFixed(1)), summary: `Amount $${amt.toFixed(2)} within expected range.` },
        velocity: { raw: Number((5 + rand() * 14).toFixed(1)), summary: "Normal cadence (1-2 txns in 24h)." },
        destination_risk: { raw: Number((6 + rand() * 14).toFixed(1)), summary: "Established low-risk counterparty." },
        ip_anomaly: { raw: Number((2 + rand() * 10).toFixed(1)), summary: `Matches known IP ${r.ip}.` },
        ml_isolation_forest: { raw: Number((8 + rand() * 18).toFixed(1)), summary: "In-distribution feature vector." },
      }),
    });
  }

  // 2) Money-Mule Ring Alpha (3-node cycle)
  const alphaCycle = [
    {
      cycle_id: "CYC-ALPHA3",
      nodes: ["ACC-2001", "ACC-2002", "ACC-2003", "ACC-2001"],
      length: 3,
      total_amount: 42150,
      pass_through_ratio: 0.962,
      risk_score: 88.4,
      severity: "CRITICAL",
    },
  ];
  await createSeededTxn({
    from: "ACC-2001",
    to: "ACC-2002",
    amount: 14200,
    channel: TransactionChannel.WIRE,
    status: TransactionStatus.UNDER_REVIEW,
    description: "Inter-entity consulting transfer #A1",
    ip: "185.220.101.4",
    ipCountry: "PA",
    vpn: true,
    riskScore: 76.5,
    summary: "High-risk shell-to-shell offshore transfer via TOR/proxy subnet.",
    createdAt: daysAgo(3, 5, 10),
    factors: buildFactors({
      mule_cycle: { raw: 68, summary: "Part of emerging layering path ACC-2001 → ACC-2002." },
      destination_risk: { raw: 82, summary: "Offshore high-risk jurisdiction (KY), newly opened shell account." },
      ip_anomaly: { raw: 84, summary: "Shared TOR exit IP 185.220.101.4 across 3 accounts." },
      amount_zscore: { raw: 66, summary: "Amount $14,200 exceeds peer median by 4.1x." },
    }),
    alert: {
      title: "High-Risk Shell-to-Shell Transfer",
      reason: "Offshore corridor (PA → KY) using shared anonymizer IP 185.220.101.4.",
      status: AlertStatus.ACKNOWLEDGED,
    },
  });
  await createSeededTxn({
    from: "ACC-2002",
    to: "ACC-2003",
    amount: 14100,
    channel: TransactionChannel.WIRE,
    status: TransactionStatus.UNDER_REVIEW,
    description: "Layering settlement hop #A2",
    ip: "185.220.101.4",
    ipCountry: "KY",
    vpn: true,
    riskScore: 81.2,
    summary: "Rapid 99.3% pass-through hop to watchlisted offshore shell account.",
    createdAt: daysAgo(3, 4, 20),
    factors: buildFactors({
      mule_cycle: { raw: 74, summary: "Sequential rapid pass-through hop from ACC-2001 → ACC-2002 → ACC-2003." },
      destination_risk: { raw: 92, summary: "Watchlisted destination ACC-2003 in high-risk jurisdiction (VG)." },
      ip_anomaly: { raw: 88, summary: "Shared anonymizer IP with upstream sender." },
      velocity: { raw: 58, summary: "Pass-through completed within 50 minutes of inbound funds." },
    }),
    alert: {
      title: "Rapid Pass-Through to Watchlisted Entity",
      reason: "99.3% pass-through transfer to watchlisted account ACC-2003.",
      status: AlertStatus.ESCALATED,
    },
  });
  await createSeededTxn({
    from: "ACC-2003",
    to: "ACC-2001",
    amount: 13850,
    channel: TransactionChannel.CRYPTO_BRIDGE,
    status: TransactionStatus.HELD,
    description: "Liquidity rebalance return #A3",
    ip: "185.220.101.4",
    ipCountry: "VG",
    vpn: true,
    riskScore: 93.8,
    summary: "CRITICAL: Closes 3-hop money-mule cycle ACC-2001 → ACC-2002 → ACC-2003 → ACC-2001 ($42,150 total).",
    createdAt: daysAgo(3, 3, 15),
    detectedCycles: alphaCycle,
    factors: buildFactors({
      mule_cycle: { raw: 96, summary: "Direct 3-node money-mule cycle confirmed by three-color DFS.", evidence: { cycle: alphaCycle[0] } },
      destination_risk: { raw: 90, summary: "Watchlisted destination ACC-2001 (PA)." },
      ip_anomaly: { raw: 91, summary: "All 3 ring accounts share TOR exit 185.220.101.4." },
      amount_zscore: { raw: 64, summary: "Tight pass-through amount ($13,850 vs $14,100 inbound)." },
      ml_isolation_forest: { raw: 86, summary: "Strong multi-feature outlier score." },
    }),
    alert: {
      title: "Money-Mule Ring Alpha Detected (3-Cycle)",
      reason: "Three-color DFS back-edge confirms cycle totaling $42,150 across PA/KY/VG shells.",
      status: AlertStatus.OPEN,
    },
    reviewNote: "Auto-held pending compliance ring investigation.",
  });

  // 3) Money-Mule Ring Beta (4-node cycle)
  const betaCycle = [
    {
      cycle_id: "CYC-BETA04",
      nodes: ["ACC-3001", "ACC-3002", "ACC-3003", "ACC-3004", "ACC-3001"],
      length: 4,
      total_amount: 34200,
      pass_through_ratio: 0.901,
      risk_score: 82.6,
      severity: "HIGH",
    },
  ];
  await createSeededTxn({
    from: "ACC-3001",
    to: "ACC-3002",
    amount: 8900,
    channel: TransactionChannel.WIRE,
    status: TransactionStatus.APPROVED,
    description: "Regional clearing advance #B1",
    ip: "45.155.205.12",
    ipCountry: "CY",
    vpn: true,
    riskScore: 54.0,
    summary: "Elevated corridor transfer using proxy IP.",
    createdAt: daysAgo(5, 8, 0),
    factors: buildFactors({
      destination_risk: { raw: 58, summary: "Elevated-risk corridor (AE), relatively new merchant." },
      ip_anomaly: { raw: 66, summary: "Datacenter proxy subnet 45.155.205.12 detected." },
    }),
    alert: {
      title: "Elevated-Risk Corridor Wire",
      reason: "Proxy IP used for transfer from CY to AE.",
      status: AlertStatus.RESOLVED,
    },
  });
  await createSeededTxn({
    from: "ACC-3002",
    to: "ACC-3003",
    amount: 8650,
    channel: TransactionChannel.INSTANT,
    status: TransactionStatus.APPROVED,
    description: "FX relay payout #B2",
    ip: "103.21.244.8",
    ipCountry: "AE",
    vpn: false,
    riskScore: 61.5,
    summary: "Transfer to newly created offshore shell entity (SC).",
    createdAt: daysAgo(5, 6, 30),
    factors: buildFactors({
      destination_risk: { raw: 72, summary: "New shell entity (10d old) in high-risk jurisdiction (SC)." },
      ip_anomaly: { raw: 55, summary: "Shared IP 103.21.244.8 across multiple accounts." },
    }),
  });
  await createSeededTxn({
    from: "ACC-3003",
    to: "ACC-3004",
    amount: 8400,
    channel: TransactionChannel.CRYPTO_BRIDGE,
    status: TransactionStatus.UNDER_REVIEW,
    description: "Escrow conversion #B3",
    ip: "103.21.244.8",
    ipCountry: "SC",
    vpn: true,
    riskScore: 69.4,
    summary: "Rapid hop through shell entity via crypto bridge.",
    createdAt: daysAgo(5, 5, 10),
    factors: buildFactors({
      destination_risk: { raw: 52, summary: "Elevated corridor (HK) escrow intermediary." },
      ip_anomaly: { raw: 78, summary: "Shared VPN IP across ACC-3002 and ACC-3003." },
      velocity: { raw: 52, summary: "Rapid relay under 2 hours." },
    }),
    alert: {
      title: "Shell Relay via Crypto Bridge",
      reason: "Multi-hop rapid relay pattern through newly opened SC shell.",
      status: AlertStatus.OPEN,
    },
  });
  await createSeededTxn({
    from: "ACC-3004",
    to: "ACC-3001",
    amount: 8250,
    channel: TransactionChannel.WIRE,
    status: TransactionStatus.HELD,
    description: "Escrow refund disbursement #B4",
    ip: "45.155.205.12",
    ipCountry: "HK",
    vpn: true,
    riskScore: 86.4,
    summary: "CRITICAL: Completes 4-hop cycle ACC-3001 → ACC-3002 → ACC-3003 → ACC-3004 → ACC-3001 ($34,200).",
    createdAt: daysAgo(5, 4, 0),
    detectedCycles: betaCycle,
    factors: buildFactors({
      mule_cycle: { raw: 89, summary: "4-node money-mule cycle detected via three-color DFS.", evidence: { cycle: betaCycle[0] } },
      destination_risk: { raw: 76, summary: "Return leg to high-risk jurisdiction (CY)." },
      ip_anomaly: { raw: 85, summary: "Origin IP matches ACC-3001 (shared proxy ring)." },
      ml_isolation_forest: { raw: 74, summary: "Anomalous routing feature profile." },
    }),
    alert: {
      title: "Money-Mule Ring Beta Detected (4-Cycle)",
      reason: "Directed 4-node cycle totaling $34,200 discovered by three-color DFS.",
      status: AlertStatus.OPEN,
    },
    reviewNote: "Held automatically by mule-cycle detection policy.",
  });

  // 4) Statistical Z-score Amount Spikes & High-Risk Offshore Collector
  await createSeededTxn({
    from: "ACC-1002",
    to: "ACC-4001",
    amount: 29400,
    channel: TransactionChannel.WIRE,
    status: TransactionStatus.BLOCKED,
    description: "Urgent overseas settlement request",
    ip: "185.220.102.7",
    ipCountry: "RU",
    vpn: true,
    destCountry: "BZ",
    riskScore: 95.6,
    summary: "CRITICAL: Extreme Z-score (+9.4σ), watchlisted Belize collector, VPN/impossible travel US → RU.",
    createdAt: daysAgo(1, 2, 15),
    factors: buildFactors({
      amount_zscore: { raw: 98, summary: "Amount $29,400 is 9.4σ above Elena Vance's typical $250-$3,000 history.", evidence: { effective_zscore: 9.4 } },
      destination_risk: { raw: 96, summary: "Watchlisted offshore collector ACC-4001 (BZ, 9d old)." },
      ip_anomaly: { raw: 94, summary: "Impossible geo jump US → RU in 1.2h via TOR exit node." },
      ml_isolation_forest: { raw: 92, summary: "Severe IsolationForest outlier (decision -0.24)." },
    }),
    alert: {
      title: "Account Takeover & Offshore Wire Spike",
      reason: "9.4σ amount anomaly + impossible travel US → RU + watchlisted destination BZ.",
      status: AlertStatus.OPEN,
    },
    reviewNote: "Blocked automatically due to composite score 95.6 >= 90 threshold.",
  });

  await createSeededTxn({
    from: "ACC-1007",
    to: "ACC-4001",
    amount: 18750,
    channel: TransactionChannel.CRYPTO_BRIDGE,
    status: TransactionStatus.HELD,
    description: "Treasury bridge sweep",
    ip: "45.155.205.99",
    ipCountry: "NL",
    vpn: true,
    destCountry: "BZ",
    riskScore: 84.2,
    summary: "HIGH: 6.2σ amount spike to watchlisted BZ collector using unseen VPN IP.",
    createdAt: daysAgo(2, 1, 45),
    factors: buildFactors({
      amount_zscore: { raw: 88, summary: "Amount $18,750 is 6.2σ above account mean.", evidence: { effective_zscore: 6.2 } },
      destination_risk: { raw: 91, summary: "Watchlisted collector ACC-4001 receiving from multiple senders." },
      ip_anomaly: { raw: 76, summary: "Unseen VPN IP from NL (previous country DE)." },
      ml_isolation_forest: { raw: 80, summary: "Outlier feature vector vs global baseline." },
    }),
    alert: {
      title: "Extreme Amount Anomaly to Watchlisted Account",
      reason: "6.2σ amount spike directed to ACC-4001 (BZ).",
      status: AlertStatus.ESCALATED,
    },
    reviewNote: "Awaiting customer callback verification.",
  });

  // 5) Velocity burst (structuring sub-$3k transfers in rapid succession)
  for (let i = 0; i < 6; i++) {
    const isLate = i >= 3;
    await createSeededTxn({
      from: "ACC-1005",
      to: i % 2 === 0 ? "ACC-3003" : "ACC-3002",
      amount: 2890 - i * 45,
      channel: TransactionChannel.INSTANT,
      status: i >= 4 ? TransactionStatus.HELD : isLate ? TransactionStatus.UNDER_REVIEW : TransactionStatus.APPROVED,
      description: `Rapid split transfer #${i + 1}/6`,
      ip: i >= 2 ? "103.21.244.8" : "203.0.113.71",
      ipCountry: i >= 2 ? "SG" : "CA",
      vpn: i >= 2,
      riskScore: 34 + i * 9.5,
      summary: isLate
        ? `Velocity structuring alert: ${i + 1} transfers in under 12 minutes totaling ~$${(i + 1) * 2800}.`
        : "Sequential rapid transfer contributing to velocity burst.",
      createdAt: daysAgo(0, 3, 40 - i * 2),
      factors: buildFactors({
        velocity: { raw: Math.min(96, 25 + i * 14), summary: `${i + 1} txns in rolling 15m window.` },
        destination_risk: { raw: 58 + i * 3, summary: "Elevated offshore recipient accounts." },
        ip_anomaly: { raw: i >= 2 ? 72 : 12, summary: i >= 2 ? "Country hop CA → SG via shared proxy IP." : "Consistent origin IP." },
        amount_zscore: { raw: 36 + i * 4, summary: "Repeated just-below-threshold structuring amounts." },
      }),
      alert: i >= 4
        ? {
            title: `Velocity Structuring Burst (${i + 1} txns/12m)`,
            reason: "Rapid sub-$3,000 transfers split across multiple offshore beneficiaries.",
            status: AlertStatus.OPEN,
          }
        : undefined,
    });
  }

  // Standalone account audit events
  await prisma.auditEvent.createMany({
    data: [
      {
        accountId: accounts["ACC-4001"].id,
        eventType: "ACCOUNT_WATCHLISTED",
        actor: "COMPLIANCE_LEAD",
        summary: "ACC-4001 (Orion Offshore Clearing) added to watchlist after multi-sender fan-in alerts.",
        metadata: { jurisdiction: "BZ", reason: "collector_pattern" },
        createdAt: daysAgo(2, 6),
      },
      {
        accountId: accounts["ACC-2003"].id,
        eventType: "ACCOUNT_FROZEN",
        actor: "RISK_ENGINE",
        summary: "ACC-2003 (Cobalt Holdings IBC) frozen pending Mule Ring Alpha review.",
        metadata: { cycleId: "CYC-ALPHA3" },
        createdAt: daysAgo(3, 3),
      },
    ],
  });

  const summary = {
    accounts: await prisma.account.count(),
    transactions: await prisma.transaction.count(),
    assessments: await prisma.riskAssessment.count(),
    factors: await prisma.riskFactor.count(),
    alerts: await prisma.alert.count(),
    auditEvents: await prisma.auditEvent.count(),
  };
  console.log("[seed] MoneyShield seed completed:", summary);
}

seed()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
