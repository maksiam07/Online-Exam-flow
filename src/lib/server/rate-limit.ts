import "server-only";
import { createHash } from "node:crypto";
import { db } from "./db";
import {
  evaluateRateLimit,
  windowStartFor,
  type RateLimitResult,
  type RateLimitRule,
  RATE_LIMITS,
} from "./rate-limit-window";

/**
 * Builds a bucket key. The identifying value (email, IP, user id) is hashed so the
 * rate-limit table never stores personal data in clear text.
 */
export function rateLimitKey(scope: string, value: string): string {
  const digest = createHash("sha256").update(value.toLowerCase()).digest("hex").slice(0, 32);
  return `${scope}:${digest}`;
}

/**
 * Fixed-window counter stored in Postgres. A single atomic upsert both increments and
 * reads the counter, so concurrent serverless instances cannot race past the limit.
 */
export async function rateLimit(
  key: string,
  rule: RateLimitRule,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const windowStart = windowStartFor(now, rule.windowSeconds);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitBucket" ("key", "windowStart", "count")
    VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart")
    DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 1);
  return evaluateRateLimit(count, rule, windowStart, now);
}

/** Checks several buckets; fails if any of them is exhausted. */
export async function rateLimitAll(
  checks: ReadonlyArray<{ key: string; rule: RateLimitRule }>,
): Promise<RateLimitResult> {
  const results = await Promise.all(checks.map((c) => rateLimit(c.key, c.rule)));
  const blocked = results.filter((r) => !r.ok);
  if (blocked.length === 0) {
    return {
      ok: true,
      remaining: Math.min(...results.map((r) => r.remaining)),
      retryAfterSeconds: 0,
    };
  }
  return {
    ok: false,
    remaining: 0,
    retryAfterSeconds: Math.max(...blocked.map((r) => r.retryAfterSeconds)),
  };
}

/**
 * Per-user limit for generated downloads (PDFs, CSV/Excel exports). Returns a 429 response to
 * send back, or null when the request may go ahead.
 */
export async function limitDownloads(userId: string): Promise<Response | null> {
  const result = await rateLimit(
    rateLimitKey("download:user", userId),
    RATE_LIMITS.downloadsPerUser,
  );
  if (result.ok) return null;
  return Response.json(
    { ok: false, error: "Too many downloads. Please wait a few minutes and try again." },
    {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": String(result.retryAfterSeconds) },
    },
  );
}

/** Deletes buckets whose window ended more than a day ago (called by the daily cron). */
export async function pruneRateLimitBuckets(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const { count } = await db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: cutoff } } });
  return count;
}
