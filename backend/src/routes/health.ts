import { Router } from "express";
import { prisma } from "../db";
import { checkRiskServiceHealth } from "../services/riskClient";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  let dbOk = false;
  let dbError: string | undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database unreachable";
  }

  const risk = await checkRiskServiceHealth();
  const overallOk = dbOk;

  res.status(overallOk ? 200 : 503).json({
    status: overallOk ? (risk.ok ? "ok" : "degraded") : "error",
    service: "moneyshield-backend",
    timestamp: new Date().toISOString(),
    components: {
      postgres: { ok: dbOk, error: dbError },
      riskService: risk,
    },
    disclaimer: "Risk scores are demonstration estimates, not validated real-world fraud predictions.",
  });
});
