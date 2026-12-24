import cors from "cors";
import express from "express";
import { config } from "./config";
import { prisma } from "./db";
import { errorHandler } from "./middleware/errorHandler";
import { TokenBucketLimiter } from "./middleware/rateLimiter";
import { accountsRouter } from "./routes/accounts";
import { alertsRouter } from "./routes/alerts";
import { analyticsRouter } from "./routes/analytics";
import { auditRouter } from "./routes/audit";
import { healthRouter } from "./routes/health";
import { riskRouter } from "./routes/risk";
import { createSimulateRouter } from "./routes/simulate";
import { createTransactionsRouter } from "./routes/transactions";

const app = express();

app.set("trust proxy", true);

const allowedOrigins = config.CORS_ORIGIN.split(",").map((o) => o.trim());
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true,
    exposedHeaders: [
      "X-RateLimit-Bucket",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Refill-Per-Sec",
      "Retry-After",
    ],
  })
);
app.use(express.json({ limit: "2mb" }));

// Token-bucket rate limiters (general API + stricter transaction write bucket)
const apiRateLimiter = new TokenBucketLimiter({
  name: "api-general",
  capacity: config.RATE_LIMIT_CAPACITY,
  refillPerSec: config.RATE_LIMIT_REFILL_PER_SEC,
});

const txnRateLimiter = new TokenBucketLimiter({
  name: "transaction-writes",
  capacity: config.TXN_RATE_LIMIT_CAPACITY,
  refillPerSec: config.TXN_RATE_LIMIT_REFILL_PER_SEC,
});

app.use("/api/health", healthRouter);
app.use("/api", apiRateLimiter.middleware(1));

app.use("/api/accounts", accountsRouter);
app.use("/api/transactions", createTransactionsRouter(txnRateLimiter));
app.use("/api/alerts", alertsRouter);
app.use("/api/audit", auditRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/risk", riskRouter);
app.use("/api/simulate", createSimulateRouter(apiRateLimiter, txnRateLimiter));

app.get("/", (_req, res) => {
  res.json({
    name: "MoneyShield Backend API",
    version: "1.0.0",
    stack: "Node.js 26 + Express + TypeScript + Prisma + PostgreSQL + Zod",
    health: "/api/health",
    disclaimer: "Risk scores are demonstration estimates, not validated real-world fraud predictions.",
  });
});

app.use(errorHandler);

const server = app.listen(config.PORT, () => {
  console.log(`[moneyshield-backend] Listening on http://localhost:${config.PORT}`);
  console.log(`[moneyshield-backend] Risk service URL: ${config.RISK_SERVICE_URL}`);
});

async function shutdown(signal: string) {
  console.log(`[moneyshield-backend] Received ${signal}, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
