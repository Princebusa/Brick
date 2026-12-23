import type { Request, Response, NextFunction } from "express";

type Bucket = { count: number; resetAt: number };

export class FixedWindowLimiter {
  private buckets = new Map<string, Bucket>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  hit(key: string, now = Date.now()) {
    let bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }

    bucket.count++;

    if (this.buckets.size > 10_000) {
      this.sweep(now);
    }

    return {
      allowed: bucket.count <= this.limit,
      remaining: Math.max(0, this.limit - bucket.count),
      retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }

  private sweep(now: number) {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }
}

export function rateLimit(
  limiter: FixedWindowLimiter,
  keyFn: (req: Request) => string,
  message = "Too many requests. Please try again later."
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = limiter.hit(keyFn(req));

    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSec));
      res.status(429).json({ error: message });
      return;
    }

    next();
  };
}
