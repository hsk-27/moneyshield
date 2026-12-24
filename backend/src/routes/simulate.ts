import { Router } from "express";
import type { TokenBucketLimiter } from "../middleware/rateLimiter";
import { runSimulationScenario } from "../services/simulationService";
import { SimulateScenarioSchema } from "../validation/schemas";

export function createSimulateRouter(
  apiRateLimiter: TokenBucketLimiter,
  txnRateLimiter: TokenBucketLimiter
) {
  const router = Router();

  router.post("/scenario", async (req, res, next) => {
    try {
      const payload = SimulateScenarioSchema.parse(req.body);
      const result = await runSimulationScenario(
        payload.scenario,
        payload.fromAccountId,
        payload.toAccountId
      );
      res.status(201).json({
        ...result,
        transactions: result.transactions.map((t) => ({
          ...t,
          amount: Number(t.amount),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/rate-limit/status", (_req, res) => {
    res.json({
      api: apiRateLimiter.snapshot(),
      transactions: txnRateLimiter.snapshot(),
    });
  });

  router.post("/rate-limit/probe", txnRateLimiter.middleware(1), (_req, res) => {
    res.json({
      allowed: true,
      message: "Token consumed from transaction write bucket.",
      bucket: txnRateLimiter.snapshot(),
    });
  });

  router.post("/rate-limit/reset", (_req, res) => {
    apiRateLimiter.reset();
    txnRateLimiter.reset();
    res.json({
      reset: true,
      api: apiRateLimiter.snapshot(),
      transactions: txnRateLimiter.snapshot(),
    });
  });

  return router;
}
