import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  generateToken,
  hashToken,
  tokenExpiry,
  tokenState,
  type AuthTokenKind,
} from "@/lib/auth/tokens";
import { db } from "@/lib/server/db";

/**
 * Issues a fresh single-use token, invalidating any earlier unused token of the same kind.
 * `ttlMs` overrides the default lifetime (invitations use a password-reset token valid longer).
 */
export async function issueAuthToken(
  userId: string,
  kind: AuthTokenKind,
  ttlMs?: number,
): Promise<string> {
  const { token, tokenHash } = generateToken();
  const expiresAt = ttlMs === undefined ? tokenExpiry(kind) : new Date(Date.now() + ttlMs);
  await db.$transaction([
    db.authToken.deleteMany({ where: { userId, type: kind, usedAt: null } }),
    db.authToken.create({
      data: { userId, type: kind, tokenHash, expiresAt },
    }),
  ]);
  return token;
}

export type ConsumeResult =
  { ok: true; userId: string } | { ok: false; reason: "invalid" | "used" | "expired" };

/**
 * Marks a token as used inside the caller's transaction. The conditional update
 * (`usedAt IS NULL`) makes double-spending impossible even under concurrent requests.
 */
export async function consumeAuthToken(
  tx: Prisma.TransactionClient,
  rawToken: string,
  kind: AuthTokenKind,
  now: Date = new Date(),
): Promise<ConsumeResult> {
  const record = await tx.authToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  if (!record || record.type !== kind) return { ok: false, reason: "invalid" };

  const state = tokenState(record, now);
  if (state !== "valid") return { ok: false, reason: state };

  const { count } = await tx.authToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: now },
  });
  if (count !== 1) return { ok: false, reason: "used" };
  return { ok: true, userId: record.userId };
}
