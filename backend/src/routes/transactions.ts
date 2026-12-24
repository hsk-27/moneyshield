import { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db";
import { AppError } from "../middleware/errorHandler";
import type { TokenBucketLimiter } from "../middleware/rateLimiter";
import { createTransaction, reviewTransaction } from "../services/transactionService";
import {
  CreateTransactionSchema,
  ReviewTransactionSchema,
  TransactionFilterSchema,
} from "../validation/schemas";

export function createTransactionsRouter(txnRateLimiter: TokenBucketLimiter) {
  const router = Router();

  router.get("/", async (req, res, next) => {
    try {
      const filters = TransactionFilterSchema.parse(req.query);
      const where: Prisma.TransactionWhereInput = {};

      if (filters.status) where.status = filters.status;
      if (filters.riskLevel) where.riskLevel = filters.riskLevel;
      if (filters.channel) where.channel = filters.channel;
      if (filters.isSimulated === "true") where.isSimulated = true;
      if (filters.isSimulated === "false") where.isSimulated = false;

      if (filters.accountId) {
        where.OR = [
          { fromAccountId: filters.accountId },
          { toAccountId: filters.accountId },
          { fromAccount: { code: filters.accountId } },
          { toAccount: { code: filters.accountId } },
        ];
      }

      if (filters.minAmount !== undefined || filters.maxAmount !== undefined) {
        where.amount = {
          ...(filters.minAmount !== undefined ? { gte: filters.minAmount } : {}),
          ...(filters.maxAmount !== undefined ? { lte: filters.maxAmount } : {}),
        };
      }

      if (filters.minRisk !== undefined) {
        where.riskScore = { gte: filters.minRisk };
      }

      if (filters.dateFrom || filters.dateTo) {
        where.createdAt = {
          ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
          ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
        };
      }

      if (filters.search) {
        const s = filters.search;
        const searchConditions: Prisma.TransactionWhereInput[] = [
          { reference: { contains: s, mode: "insensitive" } },
          { description: { contains: s, mode: "insensitive" } },
          { ipAddress: { contains: s, mode: "insensitive" } },
          { destinationCountry: { contains: s, mode: "insensitive" } },
          { fromAccount: { holderName: { contains: s, mode: "insensitive" } } },
          { fromAccount: { code: { contains: s, mode: "insensitive" } } },
          { toAccount: { holderName: { contains: s, mode: "insensitive" } } },
          { toAccount: { code: { contains: s, mode: "insensitive" } } },
        ];
        if (where.OR) {
          where.AND = [{ OR: where.OR }, { OR: searchConditions }];
          delete where.OR;
        } else {
          where.OR = searchConditions;
        }
      }

      const skip = (filters.page - 1) * filters.pageSize;
      const orderBy: Prisma.TransactionOrderByWithRelationInput = {
        [filters.sortBy]: filters.sortDir,
      };

      const [items, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          orderBy,
          skip,
          take: filters.pageSize,
          include: {
            fromAccount: {
              select: { id: true, code: true, holderName: true, country: true, accountType: true },
            },
            toAccount: {
              select: {
                id: true,
                code: true,
                holderName: true,
                country: true,
                accountType: true,
                isWatchlisted: true,
              },
            },
            _count: { select: { alerts: true } },
          },
        }),
        prisma.transaction.count({ where }),
      ]);

      res.json({
        items: items.map((t) => ({
          ...t,
          amount: Number(t.amount),
          alertCount: t._count.alerts,
        })),
        pagination: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const tx = await prisma.transaction.findFirst({
        where: { OR: [{ id: req.params.id }, { reference: req.params.id }] },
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

      if (!tx) {
        throw new AppError(404, "TRANSACTION_NOT_FOUND", `Transaction '${req.params.id}' not found.`);
      }

      res.json({
        transaction: {
          ...tx,
          amount: Number(tx.amount),
          fromAccount: {
            ...tx.fromAccount,
            balance: Number(tx.fromAccount.balance),
            heldBalance: Number(tx.fromAccount.heldBalance),
          },
          toAccount: {
            ...tx.toAccount,
            balance: Number(tx.toAccount.balance),
            heldBalance: Number(tx.toAccount.heldBalance),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/", txnRateLimiter.middleware(1), async (req, res, next) => {
    try {
      const payload = CreateTransactionSchema.parse(req.body);
      const created = await createTransaction(payload);

      res.status(201).json({
        transaction: {
          ...created.record,
          amount: Number(created.record.amount),
          fromAccount: {
            ...created.record.fromAccount,
            balance: Number(created.record.fromAccount.balance),
            heldBalance: Number(created.record.fromAccount.heldBalance),
          },
          toAccount: {
            ...created.record.toAccount,
            balance: Number(created.record.toAccount.balance),
            heldBalance: Number(created.record.toAccount.heldBalance),
          },
        },
        alert: created.alert,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id/review", async (req, res, next) => {
    try {
      const payload = ReviewTransactionSchema.parse(req.body);
      const updated = await reviewTransaction(
        req.params.id,
        payload.status,
        payload.reviewNote,
        payload.reviewedBy
      );

      res.json({
        transaction: {
          ...updated,
          amount: Number(updated.amount),
          fromAccount: {
            ...updated.fromAccount,
            balance: Number(updated.fromAccount.balance),
            heldBalance: Number(updated.fromAccount.heldBalance),
          },
          toAccount: {
            ...updated.toAccount,
            balance: Number(updated.toAccount.balance),
            heldBalance: Number(updated.toAccount.heldBalance),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
