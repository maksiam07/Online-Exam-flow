import { createHash, randomBytes } from "node:crypto";

export type AuthTokenKind = "EMAIL_VERIFICATION" | "PASSWORD_RESET";

/** How long an emailed link stays valid. */
export const TOKEN_TTL_MS: Record<AuthTokenKind, number> = {
  EMAIL_VERIFICATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 60 * 60 * 1000,
};

/** SHA-256 hex digest. Only this digest is stored, so a database leak exposes no usable links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 256 bits of randomness, URL-safe. */
export function generateToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function tokenExpiry(kind: AuthTokenKind, now: Date = new Date()): Date {
  return new Date(now.getTime() + TOKEN_TTL_MS[kind]);
}

export type TokenState = "valid" | "used" | "expired";

export function tokenState(
  token: { expiresAt: Date; usedAt: Date | null },
  now: Date = new Date(),
): TokenState {
  if (token.usedAt) return "used";
  if (token.expiresAt.getTime() <= now.getTime()) return "expired";
  return "valid";
}
