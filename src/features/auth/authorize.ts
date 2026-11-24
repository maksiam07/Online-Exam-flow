import "server-only";
import type { User } from "next-auth";
import {
  AccountSuspendedError,
  EmailNotVerifiedError,
  InvalidCredentialsError,
  LoginRateLimitedError,
} from "@/lib/auth/errors";
import { verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { db } from "@/lib/server/db";
import { rateLimitAll, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";
import { loginSchema } from "@/lib/validation/auth";

/**
 * Credentials check used by Auth.js. Rate limiting lives *here* (not only in the login
 * Server Action) because Auth.js also exposes POST /api/auth/callback/credentials directly.
 */
export async function authorizeCredentials(
  raw: Partial<Record<string, unknown>>,
  request: Request,
): Promise<User | null> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) throw new InvalidCredentialsError();
  const { email, password } = parsed.data;

  const ip = clientIpFrom(request.headers);
  const userAgent = userAgentFrom(request.headers);

  const limit = await rateLimitAll([
    { key: rateLimitKey("login:ip", ip), rule: RATE_LIMITS.loginPerIp },
    { key: rateLimitKey("login:email", email), rule: RATE_LIMITS.loginPerEmail },
  ]);
  if (!limit.ok) {
    await audit({
      action: "auth.login_blocked",
      entityType: "User",
      metadata: { reason: "rate_limited" },
      ip,
      userAgent,
    });
    throw new LoginRateLimitedError();
  }

  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      status: true,
      emailVerifiedAt: true,
      sessionVersion: true,
      role: { select: { name: true } },
    },
  });

  const passwordOk = user
    ? await verifyPassword(user.passwordHash, password)
    : await verifyAgainstDummy(password);

  if (!user || !passwordOk) {
    await audit({
      actorId: user?.id ?? null,
      action: "auth.login_failed",
      entityType: "User",
      entityId: user?.id ?? null,
      metadata: { reason: "invalid_credentials" },
      ip,
      userAgent,
    });
    throw new InvalidCredentialsError();
  }

  // Only reveal account state after the password has been proven.
  if (user.status !== "ACTIVE") {
    await audit({
      actorId: user.id,
      action: "auth.login_blocked",
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "suspended" },
      ip,
      userAgent,
    });
    throw new AccountSuspendedError();
  }
  if (!user.emailVerifiedAt) throw new EmailNotVerifiedError();

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({
    actorId: user.id,
    action: "auth.login_success",
    entityType: "User",
    entityId: user.id,
    ip,
    userAgent,
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role.name,
    sessionVersion: user.sessionVersion,
  };
}
