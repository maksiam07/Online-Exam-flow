import { describe, expect, it } from "vitest";
import { RATE_LIMITS, evaluateRateLimit, windowStartFor } from "./rate-limit-window";

describe("windowStartFor", () => {
  it("aligns to fixed windows", () => {
    const now = new Date("2026-11-24T10:07:42.123Z");
    expect(windowStartFor(now, 15 * 60).toISOString()).toBe("2026-11-24T10:00:00.000Z");
    expect(windowStartFor(now, 60).toISOString()).toBe("2026-11-24T10:07:00.000Z");
  });

  it("gives every request in the same window the same bucket", () => {
    const a = windowStartFor(new Date("2026-11-24T10:00:00.000Z"), 900);
    const b = windowStartFor(new Date("2026-11-24T10:14:59.999Z"), 900);
    const c = windowStartFor(new Date("2026-11-24T10:15:00.000Z"), 900);
    expect(a.getTime()).toBe(b.getTime());
    expect(c.getTime()).not.toBe(a.getTime());
  });
});

describe("evaluateRateLimit", () => {
  const rule = { limit: 5, windowSeconds: 900 };
  const windowStart = new Date("2026-11-24T10:00:00Z");
  const now = new Date("2026-11-24T10:05:00Z");

  it("allows up to the limit", () => {
    expect(evaluateRateLimit(1, rule, windowStart, now)).toEqual({
      ok: true,
      remaining: 4,
      retryAfterSeconds: 0,
    });
    expect(evaluateRateLimit(5, rule, windowStart, now)).toEqual({
      ok: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });
  });

  it("blocks the request after the limit and says when to retry", () => {
    expect(evaluateRateLimit(6, rule, windowStart, now)).toEqual({
      ok: false,
      remaining: 0,
      retryAfterSeconds: 600,
    });
  });

  it("always asks to wait at least one second", () => {
    const end = new Date("2026-11-24T10:14:59.999Z");
    expect(evaluateRateLimit(9, rule, windowStart, end).retryAfterSeconds).toBe(1);
  });
});

describe("RATE_LIMITS catalogue", () => {
  it("is stricter per account than per IP for logins (shared campus IPs)", () => {
    expect(RATE_LIMITS.loginPerEmail.limit).toBeLessThan(RATE_LIMITS.loginPerIp.limit);
  });
});
