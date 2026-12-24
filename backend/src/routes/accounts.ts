import { Router } from "express";
import { prisma } from "../db";
import { AppError } from "../middleware/errorHandler";
import { CreateAccountSchema, UpdateAccountSchema } from "../validation/schemas";

export const accountsRouter = Router();

accountsRouter.get("/", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status : undefined;

    const accounts = await prisma.account.findMany({
      where: {
        ...(status && ["ACTIVE", "FROZEN", "UNDER_REVIEW"].includes(status)
          ? { status: status as "ACTIVE" | "FROZEN" | "UNDER_REVIEW" }
          : {}),
        ...(search
          ? {
              OR: [
                { holderName: { contains: search, mode: "insensitive" } },
                { code: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
                { country: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { code: "asc" },
      include: {
        _count: {
          select: {
            outgoingTransactions: true,
            incomingTransactions: true,
            alerts: true,
          },
        },
      },
    });

    const formatted = accounts.map((a) => ({
      ...a,
      balance: Number(a.balance),
      heldBalance: Number(a.heldBalance),
      availableBalance: Number(a.balance) - Number(a.heldBalance),
      txCount: a._count.outgoingTransactions + a._count.incomingTransactions,
      outgoingCount: a._count.outgoingTransactions,
      incomingCount: a._count.incomingTransactions,
      alertCount: a._count.alerts,
    }));

    res.json({ accounts: formatted, total: formatted.length });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post("/", async (req, res, next) => {
  try {
    const data = CreateAccountSchema.parse(req.body);
    const code = `ACC-${Math.floor(5000 + Math.random() * 4999)}`;

    const account = await prisma.$transaction(async (tx) => {
      const created = await tx.account.create({
        data: {
          code,
          holderName: data.holderName,
          email: data.email,
          accountType: data.accountType,
          country: data.country,
          balance: data.balance,
          currency: data.currency,
          isWatchlisted: data.isWatchlisted,
          isHighRiskJurisdiction: data.isHighRiskJurisdiction,
          baselineRisk: data.baselineRisk,
          knownIps: data.knownIps ?? ["203.0.113.100"],
        },
      });

      await tx.auditEvent.create({
        data: {
          accountId: created.id,
          eventType: "ACCOUNT_CREATED",
          actor: "API_USER",
          summary: `Account ${created.code} (${created.holderName}) created in ${created.country} with $${data.balance.toFixed(2)}.`,
          metadata: { accountType: data.accountType, isWatchlisted: data.isWatchlisted },
        },
      });

      return created;
    });

    res.status(201).json({
      account: {
        ...account,
        balance: Number(account.balance),
        heldBalance: Number(account.heldBalance),
        availableBalance: Number(account.balance) - Number(account.heldBalance),
      },
    });
  } catch (err) {
    next(err);
  }
});

accountsRouter.get("/:id", async (req, res, next) => {
  try {
    const account = await prisma.account.findFirst({
      where: { OR: [{ id: req.params.id }, { code: req.params.id }] },
      include: {
        outgoingTransactions: {
          orderBy: { createdAt: "desc" },
          take: 25,
          include: { toAccount: { select: { id: true, code: true, holderName: true, country: true } } },
        },
        incomingTransactions: {
          orderBy: { createdAt: "desc" },
          take: 25,
          include: { fromAccount: { select: { id: true, code: true, holderName: true, country: true } } },
        },
        alerts: { orderBy: { createdAt: "desc" }, take: 15 },
        auditEvents: { orderBy: { createdAt: "desc" }, take: 20 },
      },
    });

    if (!account) {
      throw new AppError(404, "ACCOUNT_NOT_FOUND", `Account '${req.params.id}' not found.`);
    }

    res.json({
      account: {
        ...account,
        balance: Number(account.balance),
        heldBalance: Number(account.heldBalance),
        availableBalance: Number(account.balance) - Number(account.heldBalance),
        outgoingTransactions: account.outgoingTransactions.map((t) => ({ ...t, amount: Number(t.amount) })),
        incomingTransactions: account.incomingTransactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      },
    });
  } catch (err) {
    next(err);
  }
});

accountsRouter.patch("/:id", async (req, res, next) => {
  try {
    const data = UpdateAccountSchema.parse(req.body);
    const existing = await prisma.account.findFirst({
      where: { OR: [{ id: req.params.id }, { code: req.params.id }] },
    });
    if (!existing) {
      throw new AppError(404, "ACCOUNT_NOT_FOUND", `Account '${req.params.id}' not found.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextBalance = data.balanceDelta
        ? Number(existing.balance) + data.balanceDelta
        : undefined;
      if (nextBalance !== undefined && nextBalance < 0) {
        throw new AppError(400, "INVALID_BALANCE", "Account balance cannot be negative.");
      }

      const acc = await tx.account.update({
        where: { id: existing.id },
        data: {
          ...(data.status ? { status: data.status } : {}),
          ...(data.isWatchlisted !== undefined ? { isWatchlisted: data.isWatchlisted } : {}),
          ...(data.isHighRiskJurisdiction !== undefined
            ? { isHighRiskJurisdiction: data.isHighRiskJurisdiction }
            : {}),
          ...(data.baselineRisk !== undefined ? { baselineRisk: data.baselineRisk } : {}),
          ...(nextBalance !== undefined ? { balance: nextBalance } : {}),
        },
      });

      await tx.auditEvent.create({
        data: {
          accountId: existing.id,
          eventType: data.status === "FROZEN" ? "ACCOUNT_FROZEN" : "ACCOUNT_UPDATED",
          actor: "ANALYST",
          summary: `Account ${existing.code} updated. ${data.reason ?? ""}`.trim(),
          metadata: data as never,
        },
      });

      return acc;
    });

    res.json({
      account: {
        ...updated,
        balance: Number(updated.balance),
        heldBalance: Number(updated.heldBalance),
        availableBalance: Number(updated.balance) - Number(updated.heldBalance),
      },
    });
  } catch (err) {
    next(err);
  }
});
