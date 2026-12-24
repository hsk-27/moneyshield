import { Router } from "express";
import { prisma } from "../db";

export const auditRouter = Router();

auditRouter.get("/", async (req, res, next) => {
  try {
    const eventType = typeof req.query.eventType === "string" ? req.query.eventType.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));

    const events = await prisma.auditEvent.findMany({
      where: {
        ...(eventType ? { eventType } : {}),
        ...(search
          ? {
              OR: [
                { summary: { contains: search, mode: "insensitive" } },
                { actor: { contains: search, mode: "insensitive" } },
                { eventType: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        transaction: { select: { id: true, reference: true, status: true, riskScore: true } },
        account: { select: { id: true, code: true, holderName: true } },
      },
    });

    const distinctTypes = await prisma.auditEvent.findMany({
      distinct: ["eventType"],
      select: { eventType: true },
      orderBy: { eventType: "asc" },
    });

    res.json({
      events,
      eventTypes: distinctTypes.map((e) => e.eventType),
      total: events.length,
    });
  } catch (err) {
    next(err);
  }
});
