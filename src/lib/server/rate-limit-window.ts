/** Pure helpers for fixed-window rate limiting (tested in isolation). */

export type RateLimitRule = {
  /** Max requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
};

export function windowStartFor(now: Date, windowSeconds: number): Date {
  const windowMs = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  /** Seconds until the current window resets (0 when allowed). */
  retryAfterSeconds: number;
};

export function evaluateRateLimit(
  count: number,
  rule: RateLimitRule,
  windowStart: Date,
  now: Date,
): RateLimitResult {
  const ok = count <= rule.limit;
  const resetAt = windowStart.getTime() + rule.windowSeconds * 1000;
  return {
    ok,
    remaining: Math.max(0, rule.limit - count),
    retryAfterSeconds: ok ? 0 : Math.max(1, Math.ceil((resetAt - now.getTime()) / 1000)),
  };
}

/** Central catalogue so limits are reviewable in one place. */
export const RATE_LIMITS = {
  loginPerIp: { limit: 20, windowSeconds: 15 * 60 },
  loginPerEmail: { limit: 5, windowSeconds: 15 * 60 },
  registerPerIp: { limit: 5, windowSeconds: 60 * 60 },
  emailLinkPerIp: { limit: 5, windowSeconds: 15 * 60 },
  emailLinkPerEmail: { limit: 3, windowSeconds: 15 * 60 },
  tokenConsumePerIp: { limit: 20, windowSeconds: 15 * 60 },
  changePasswordPerUser: { limit: 5, windowSeconds: 15 * 60 },
  // Autosave is debounced (~1 request per answer change); this only stops runaway clients.
  answersPerAttempt: { limit: 900, windowSeconds: 10 * 60 },
  eventsPerAttempt: { limit: 200, windowSeconds: 10 * 60 },
  startPerUser: { limit: 30, windowSeconds: 10 * 60 },
  // Admin invitations and password-reset emails sent on someone's behalf.
  adminEmailsPerAdmin: { limit: 60, windowSeconds: 60 * 60 },
  // PDF and spreadsheet generation are the most CPU-heavy requests a user can make.
  downloadsPerUser: { limit: 60, windowSeconds: 10 * 60 },
  // Question pictures are decoded and re-encoded on upload (CPU) and stored in the database.
  imageUploadsPerUser: { limit: 60, windowSeconds: 60 * 60 },
  // Photos of handwritten answers: a few pages per written question, plus retakes of blurry ones.
  answerPhotosPerAttempt: { limit: 120, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitRule>;
