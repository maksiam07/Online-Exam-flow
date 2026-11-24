import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/server/db";
import {
  checkAccess,
  resolveSessionUser,
  type AccessRequirement,
  type CurrentUser,
  type SessionResolution,
} from "./access";
import { ROLE_HOME, ROLES, type Permission, type RoleName } from "./permissions";

const claimsSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(ROLES),
  sessionVersion: z.number().int().nonnegative(),
});

/**
 * Reads the session cookie and the user's current database row once per request
 * (React `cache`), then decides whether the session is still valid.
 */
export const getSessionResolution = cache(async (): Promise<SessionResolution> => {
  const session = await auth();
  const claims = claimsSchema.safeParse({
    userId: session?.user?.id,
    role: session?.user?.role,
    sessionVersion: session?.user?.sessionVersion,
  });
  if (!claims.success) return { ok: false, reason: "UNAUTHENTICATED" };

  const record = await db.user.findUnique({
    where: { id: claims.data.userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      sessionVersion: true,
      emailVerifiedAt: true,
      role: { select: { name: true } },
    },
  });
  return resolveSessionUser(claims.data, record);
});

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const resolution = await getSessionResolution();
  return resolution.ok ? resolution.user : null;
}

/** For pages: returns the signed-in user or redirects to the login page. */
export async function requireUser(): Promise<CurrentUser> {
  const resolution = await getSessionResolution();
  if (resolution.ok) return resolution.user;
  const reason =
    resolution.reason === "UNAUTHENTICATED" ? "" : `?reason=${resolution.reason.toLowerCase()}`;
  redirect(`/login${reason}`);
}

/** For pages: users with another role are sent to their own dashboard. */
export async function requireRole(...roles: RoleName[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}

export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!checkAccess(user, { permission }).ok) redirect(ROLE_HOME[user.role]);
  return user;
}

export type ActionAuthResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: string; reason: "UNAUTHENTICATED" | "FORBIDDEN" };

/** For Server Actions and Route Handlers: never redirects, returns a typed failure instead. */
export async function authorizeRequest(
  requirement: AccessRequirement = {},
): Promise<ActionAuthResult> {
  const user = await getCurrentUser();
  const decision = checkAccess(user, requirement);
  if (decision.ok && user) return { ok: true, user };
  if (!decision.ok && decision.reason === "FORBIDDEN") {
    return { ok: false, reason: "FORBIDDEN", error: "You do not have permission to do that." };
  }
  return {
    ok: false,
    reason: "UNAUTHENTICATED",
    error: "Your session has ended. Please sign in again.",
  };
}
