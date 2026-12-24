import { Router } from "express";
import { prisma } from "../db";
import { AppError } from "../middleware/errorHandler";
import { UpdateAlertSchema } from "../validation/schemas";

export const alertsRouter = Router();

alertsRouter.get("/", async (req, res, next) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const severity = typeof req.query.severity === "string" ? req.query.severity : undefined;

    const alerts = await prisma.alert.findMany({
      where: {
        ...(status && ["OPEN", "ACKNOWLEDGED", "ESCALATED", "RESOLVED", "DISMISSED"].includes(status)
          ? { status: status as "OPEN" | "ACKNOWLEDGED" | "ESCALATED" | "RESOLVED" | "DISMISSED" }
          : {}),
        ...(severity && ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(severity)
          ? { severity: severity as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" }
          : {}),
      },
      orderBy: [{ riskScore: "desc" }, { createdAt: "desc" }],
      include: {
        transaction: {
          include: {
            fromAccount: { select: { code: true, holderName: true, country: true } },
            toAccount: { select: { code: true, holderName: true, country: true, isWatchlisted: true } },
          },
        },
        account: { select: { code: true, holderName: true, status: true } },
      },
    });

    res.json({
      alerts: alerts.map((a) => ({
        ...a,
        transaction: {
          ...a.transaction,
          amount: Number(a.transaction.amount),
        },
      })),
      total: alerts.length,
    });
  } catch (err) {
    next(err);
  }
});

alertsRouter.patch("/:id", async (req, res, next) => {
  try {
    const payload = UpdateAlertSchema.parse(req.body);
    const existing = await prisma.alert.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError(404, "ALERT_NOT_FOUND", `Alert '${req.params.id}' not found.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const alert = await tx.alert.update({
        where: { id: existing.id },
        data: {
          status: payload.status,
          resolvedBy: payload.resolvedBy,
          resolutionNote: payload.resolutionNote,
        },
      });

      await tx.auditEvent.create({
        data: {
          transactionId: existing.transactionId,
          accountId: existing.accountId,
          eventType: `ALERT_${payload.status}`,
          actor: payload.resolvedBy,
          summary: `Alert '${existing.title}' updated ${existing.status} → ${payload.status}. ${payload.resolutionNote ?? ""}`.trim(),
          metadata: { alertId: existing.id, previousStatus: existing.status, newStatus: payload.status },
        },
      });

      return alert;
    });

    res.json({ alert: updated });
  } catch (err) {
    next(err);
  }
});
