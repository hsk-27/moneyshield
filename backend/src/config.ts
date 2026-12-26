import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({
  path: [path.resolve(process.cwd(), ".env"), path.resolve(process.cwd(), "../.env")],
});

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  RISK_SERVICE_URL: z.string().url().default("http://localhost:8000"),
  RISK_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  RATE_LIMIT_CAPACITY: z.coerce.number().positive().default(60),
  RATE_LIMIT_REFILL_PER_SEC: z.coerce.number().positive().default(2),
  TXN_RATE_LIMIT_CAPACITY: z.coerce.number().positive().default(15),
  TXN_RATE_LIMIT_REFILL_PER_SEC: z.coerce.number().positive().default(0.5),
  RISK_HOLD_THRESHOLD: z.coerce.number().min(0).max(100).default(70),
  RISK_ALERT_THRESHOLD: z.coerce.number().min(0).max(100).default(50),
  RISK_BLOCK_THRESHOLD: z.coerce.number().min(0).max(100).default(90),
});

export const config = EnvSchema.parse(process.env);
