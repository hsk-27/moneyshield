import type { NextFunction, Request, Response } from "express";

interface BucketState {
  tokens: number;
  lastRefillMs: number;
  totalAllowed: number;
  totalRejected: number;
}

export interface TokenBucketOptions {
  name: string;
  capacity: number;
  refillPerSec: number;
  keyFn?: (req: Request) => string;
}

export class TokenBucketLimiter {
  public readonly name: string;
  public readonly capacity: number;
  public readonly refillPerSec: number;
  private readonly keyFn: (req: Request) => string;
  private readonly buckets = new Map<string, BucketState>();

  constructor(options: TokenBucketOptions) {
    this.name = options.name;
    this.capacity = options.capacity;
    this.refillPerSec = options.refillPerSec;
    this.keyFn =
      options.keyFn ??
      ((req) => {
        const forwarded = req.headers["x-forwarded-for"];
        if (typeof forwarded === "string" && forwarded.length > 0) {
          return forwarded.split(",")[0].trim();
        }
        return req.ip || "local";
      });
  }

  private refill(bucket: BucketState, nowMs: number): void {
    const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
    if (elapsedSec > 0) {
      bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedSec * this.refillPerSec);
      bucket.lastRefillMs = nowMs;
    }
  }

  public consume(key: string, cost = 1): {
    allowed: boolean;
    remaining: number;
    capacity: number;
    retryAfterSec: number;
  } {
    const nowMs = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        tokens: this.capacity,
        lastRefillMs: nowMs,
        totalAllowed: 0,
        totalRejected: 0,
      };
      this.buckets.set(key, bucket);
    }

    this.refill(bucket, nowMs);

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      bucket.totalAllowed += 1;
      return {
        allowed: true,
        remaining: Number(bucket.tokens.toFixed(2)),
        capacity: this.capacity,
        retryAfterSec: 0,
      };
    }

    bucket.totalRejected += 1;
    const deficit = cost - bucket.tokens;
    const retryAfterSec = Math.max(1, Math.ceil(deficit / this.refillPerSec));
    return {
      allowed: false,
      remaining: Number(bucket.tokens.toFixed(2)),
      capacity: this.capacity,
      retryAfterSec,
    };
  }

  public middleware(cost = 1) {
    return (req: Request, res: Response, next: NextFunction): void => {
      const key = this.keyFn(req);
      const result = this.consume(key, cost);

      res.setHeader("X-RateLimit-Bucket", this.name);
      res.setHeader("X-RateLimit-Limit", String(result.capacity));
      res.setHeader("X-RateLimit-Remaining", String(Math.floor(result.remaining)));
      res.setHeader("X-RateLimit-Refill-Per-Sec", String(this.refillPerSec));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSec));
        res.status(429).json({
          error: "RATE_LIMIT_EXCEEDED",
          message: `Token-bucket rate limit exceeded for '${this.name}'. Retry in ${result.retryAfterSec}s.`,
          bucket: this.name,
          capacity: result.capacity,
          remaining: result.remaining,
          retryAfterSec: result.retryAfterSec,
        });
        return;
      }

      next();
    };
  }

  public snapshot() {
    const nowMs = Date.now();
    const entries = Array.from(this.buckets.entries()).map(([key, bucket]) => {
      this.refill(bucket, nowMs);
      return {
        key,
        tokens: Number(bucket.tokens.toFixed(2)),
        capacity: this.capacity,
        utilizationPct: Number((((this.capacity - bucket.tokens) / this.capacity) * 100).toFixed(1)),
        totalAllowed: bucket.totalAllowed,
        totalRejected: bucket.totalRejected,
      };
    });

    return {
      name: this.name,
      capacity: this.capacity,
      refillPerSec: this.refillPerSec,
      activeBuckets: entries.length,
      totalAllowed: entries.reduce((s, e) => s + e.totalAllowed, 0),
      totalRejected: entries.reduce((s, e) => s + e.totalRejected, 0),
      buckets: entries.slice(0, 20),
    };
  }

  public reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}
