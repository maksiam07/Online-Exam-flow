"use server";

import { CredentialsSignin, AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { signIn, signOut } from "@/lib/auth/auth";
import { loginErrorMessage } from "@/lib/auth/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { accountExistsEmail, passwordResetEmail, verificationEmail } from "@/lib/email/templates";
import { getEnv } from "@/lib/env";
import { safeCallbackPath } from "@/lib/rbac/access";
import { authorizeRequest, getCurrentUser } from "@/lib/rbac/guards";
import { ROLE_HOME, requiredRoleForPath, type RoleName } from "@/lib/rbac/permissions";
import {
  notifyStudentOfOpenExams,
  notifyTeacherSignedUp,
} from "@/features/notifications/notification-service";
import { notifyAfterResponse } from "@/features/notifications/queue";
import {
  failure,
  parseInput,
  rateLimitedMessage,
  success,
  type ActionResult,
} from "@/lib/server/action-result";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { sendEmail } from "@/lib/server/email";
import { rateLimit, rateLimitAll, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";
import { getRequestContext } from "@/lib/server/request-context";
import {
  changePasswordSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  type ChangePasswordInput,
  type EmailOnlyInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from "@/lib/validation/auth";
import { getSetting } from "@/features/settings/settings";
import { consumeAuthToken, issueAuthToken } from "./auth-tokens";

const REGISTER_MESSAGE =
  "Almost done! We've sent a confirmation link to your email. Open it to activate your account.";
const EMAIL_LINK_MESSAGE =
  "If an account exists for that email, we've sent a link to it. Check your inbox (and spam folder).";

const TOKEN_ERRORS: Record<"invalid" | "used" | "expired", string> = {
  invalid: "This link is invalid. Request a new one.",
  used: "This link has already been used.",
  expired: "This link has expired. Request a new one.",
};

function verificationUrl(token: string): string {
  return `${getEnv().appUrl}/verify-email?token=${encodeURIComponent(token)}`;
}

function resetUrl(token: string): string {
  return `${getEnv().appUrl}/reset-password?token=${encodeURIComponent(token)}`;
}

/** Post-login destination: the requested page if it belongs to the user's area, else their home. */
function destinationFor(role: RoleName, callbackUrl: string | undefined): string {
  const path = safeCallbackPath(callbackUrl);
  if (!path) return ROLE_HOME[role];
  const pathname = path.split("?")[0] ?? path;
  if (["/", "/login", "/register"].includes(pathname)) return ROLE_HOME[role];
  const required = requiredRoleForPath(pathname);
  return required === null || required === role ? path : ROLE_HOME[role];
}

// ─────────────────────────────── Register ───────────────────────────────

export async function registerAction(input: RegisterInput): Promise<ActionResult> {
  const { ip, userAgent } = await getRequestContext();

  if (!(await getSetting("auth.selfRegistration"))) {
    return failure("Self-registration is turned off. Ask your administrator for an account.");
  }

  const limit = await rateLimit(rateLimitKey("register:ip", ip), RATE_LIMITS.registerPerIp);
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const parsed = parseInput(registerSchema, input);
  if (!parsed.ok) return parsed.result;
  const { name, email, password, role, groupId } = parsed.data;

  // Students pick their batch from the list (when there is one).
  if (role === "STUDENT") {
    const batch = groupId
      ? await db.group.findUnique({ where: { id: groupId }, select: { id: true } })
      : null;
    if (!batch && (groupId || (await db.group.count()) > 0)) {
      return failure("Please correct the highlighted fields.", {
        groupId: ["Choose your batch"],
      });
    }
  }

  // Hash before the existence check so both branches take the same time.
  const passwordHash = await hashPassword(password);
  const existing = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, emailVerifiedAt: true },
  });

  if (existing) {
    // Same response as a fresh sign-up, so the form cannot be used to discover accounts.
    if (existing.emailVerifiedAt) {
      await sendEmail(
        email,
        accountExistsEmail({
          name: existing.name,
          loginUrl: `${getEnv().appUrl}/login`,
          resetUrl: `${getEnv().appUrl}/forgot-password`,
        }),
      );
    } else {
      const token = await issueAuthToken(existing.id, "EMAIL_VERIFICATION");
      await sendEmail(
        email,
        verificationEmail({ name: existing.name, url: verificationUrl(token) }),
      );
    }
    return success(null, REGISTER_MESSAGE);
  }

  const roleRow = await db.role.findUniqueOrThrow({ where: { name: role } });
  let userId: string;
  try {
    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash,
        roleId: roleRow.id,
        // A new teacher has no classes yet: an admin ticks them (and is told after verification).
        ...(groupId ? { groupMemberships: { create: { groupId } } } : {}),
      },
      select: { id: true },
    });
    userId = user.id;
  } catch (error) {
    // Two simultaneous sign-ups with one email: the unique index wins, answer generically.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return success(null, REGISTER_MESSAGE);
    }
    throw error;
  }

  const token = await issueAuthToken(userId, "EMAIL_VERIFICATION");
  await sendEmail(email, verificationEmail({ name, url: verificationUrl(token) }));
  await audit({
    actorId: userId,
    action: "auth.register",
    entityType: "User",
    entityId: userId,
    metadata: { role },
    ip,
    userAgent,
  });
  return success(null, REGISTER_MESSAGE);
}

// ──────────────────────────────── Login ────────────────────────────────

export async function loginAction(input: LoginInput): Promise<ActionResult> {
  const parsed = parseInput(loginSchema, input);
  if (!parsed.ok) return parsed.result;
  const { email, password, callbackUrl } = parsed.data;

  try {
    // Rate limiting, password check and auditing happen inside authorizeCredentials.
    await signIn("credentials", { email, password, redirect: false });
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      return { ok: false, error: loginErrorMessage(error.code), code: error.code };
    }
    if (error instanceof AuthError) {
      console.error("[auth] sign-in failed", error);
      return failure("Something went wrong while signing in. Please try again.");
    }
    throw error;
  }

  const user = await db.user.findUnique({
    where: { email },
    select: { role: { select: { name: true } } },
  });
  redirect(destinationFor(user?.role.name ?? "STUDENT", callbackUrl));
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    const { ip, userAgent } = await getRequestContext();
    await audit({
      actorId: user.id,
      action: "auth.logout",
      entityType: "User",
      entityId: user.id,
      ip,
      userAgent,
    });
  }
  await signOut({ redirectTo: "/login" });
}

// ─────────────────────────── Email verification ───────────────────────────

export async function verifyEmailAction(rawToken: string): Promise<ActionResult> {
  const { ip, userAgent } = await getRequestContext();
  const limit = await rateLimit(rateLimitKey("token:ip", ip), RATE_LIMITS.tokenConsumePerIp);
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const token = tokenSchema.safeParse(rawToken);
  if (!token.success) return failure(TOKEN_ERRORS.invalid);

  const result = await db.$transaction(async (tx) => {
    const consumed = await consumeAuthToken(tx, token.data, "EMAIL_VERIFICATION");
    if (consumed.ok) {
      await tx.user.update({
        where: { id: consumed.userId },
        data: { emailVerifiedAt: new Date() },
      });
    }
    return consumed;
  });

  if (!result.ok) {
    return failure(
      result.reason === "used"
        ? "This link has already been used. If your email is confirmed, just sign in."
        : TOKEN_ERRORS[result.reason],
    );
  }
  await audit({
    actorId: result.userId,
    action: "auth.email_verified",
    entityType: "User",
    entityId: result.userId,
    ip,
    userAgent,
  });
  // A self-registered teacher waits for classes: tell the admins (no-op for anyone else).
  notifyAfterResponse("teacher signed up", () => notifyTeacherSignedUp(db, result.userId));
  // A student whose batch was invited before they confirmed gets those exams now.
  notifyAfterResponse("open exams for a new student", (now) =>
    notifyStudentOfOpenExams(db, result.userId, now),
  );
  return success(null, "Your email is confirmed. You can sign in now.");
}

export async function resendVerificationAction(input: EmailOnlyInput): Promise<ActionResult> {
  const { ip } = await getRequestContext();
  const parsed = parseInput(emailOnlySchema, input);
  if (!parsed.ok) return parsed.result;
  const { email } = parsed.data;

  const limit = await rateLimitAll([
    { key: rateLimitKey("email-link:ip", ip), rule: RATE_LIMITS.emailLinkPerIp },
    { key: rateLimitKey("email-link:email", email), rule: RATE_LIMITS.emailLinkPerEmail },
  ]);
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, emailVerifiedAt: true, status: true },
  });
  if (user && !user.emailVerifiedAt && user.status === "ACTIVE") {
    const token = await issueAuthToken(user.id, "EMAIL_VERIFICATION");
    await sendEmail(email, verificationEmail({ name: user.name, url: verificationUrl(token) }));
  }
  return success(null, EMAIL_LINK_MESSAGE);
}

// ───────────────────────────── Password reset ─────────────────────────────

export async function requestPasswordResetAction(input: EmailOnlyInput): Promise<ActionResult> {
  const { ip, userAgent } = await getRequestContext();
  const parsed = parseInput(emailOnlySchema, input);
  if (!parsed.ok) return parsed.result;
  const { email } = parsed.data;

  const limit = await rateLimitAll([
    { key: rateLimitKey("email-link:ip", ip), rule: RATE_LIMITS.emailLinkPerIp },
    { key: rateLimitKey("email-link:email", email), rule: RATE_LIMITS.emailLinkPerEmail },
  ]);
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, status: true },
  });
  if (user && user.status === "ACTIVE") {
    const token = await issueAuthToken(user.id, "PASSWORD_RESET");
    await sendEmail(email, passwordResetEmail({ name: user.name, url: resetUrl(token) }));
    await audit({
      actorId: user.id,
      action: "auth.password_reset_requested",
      entityType: "User",
      entityId: user.id,
      ip,
      userAgent,
    });
  }
  return success(null, EMAIL_LINK_MESSAGE);
}

export async function resetPasswordAction(input: ResetPasswordInput): Promise<ActionResult> {
  const { ip, userAgent } = await getRequestContext();
  const limit = await rateLimit(rateLimitKey("token:ip", ip), RATE_LIMITS.tokenConsumePerIp);
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const parsed = parseInput(resetPasswordSchema, input);
  if (!parsed.ok) return parsed.result;
  const passwordHash = await hashPassword(parsed.data.password);

  const result = await db.$transaction(async (tx) => {
    const consumed = await consumeAuthToken(tx, parsed.data.token, "PASSWORD_RESET");
    if (!consumed.ok) return consumed;
    const user = await tx.user.findUnique({
      where: { id: consumed.userId },
      select: { emailVerifiedAt: true },
    });
    await tx.user.update({
      where: { id: consumed.userId },
      data: {
        passwordHash,
        // Signs the user out on every device.
        sessionVersion: { increment: 1 },
        // Receiving the reset email proves ownership of the inbox.
        emailVerifiedAt: user?.emailVerifiedAt ?? new Date(),
      },
    });
    // Any other outstanding reset links are now pointless.
    await tx.authToken.deleteMany({
      where: { userId: consumed.userId, type: "PASSWORD_RESET", usedAt: null },
    });
    return consumed;
  });

  if (!result.ok) return failure(TOKEN_ERRORS[result.reason]);
  await audit({
    actorId: result.userId,
    action: "auth.password_reset",
    entityType: "User",
    entityId: result.userId,
    ip,
    userAgent,
  });
  return success(null, "Your password has been changed. Sign in with your new password.");
}

// ──────────────────────────── Change password ────────────────────────────

export async function changePasswordAction(input: ChangePasswordInput): Promise<ActionResult> {
  const authz = await authorizeRequest({ permission: "profile:manage" });
  if (!authz.ok) return failure(authz.error);
  const { user } = authz;
  const { ip, userAgent } = await getRequestContext();

  const limit = await rateLimit(
    rateLimitKey("change-password:user", user.id),
    RATE_LIMITS.changePasswordPerUser,
  );
  if (!limit.ok) return failure(rateLimitedMessage(limit.retryAfterSeconds));

  const parsed = parseInput(changePasswordSchema, input);
  if (!parsed.ok) return parsed.result;

  const record = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!(await verifyPassword(record.passwordHash, parsed.data.currentPassword))) {
    return failure("Please correct the highlighted fields.", {
      currentPassword: ["Your current password is incorrect"],
    });
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(parsed.data.newPassword),
      sessionVersion: { increment: 1 },
    },
  });
  await audit({
    actorId: user.id,
    action: "auth.password_changed",
    entityType: "User",
    entityId: user.id,
    ip,
    userAgent,
  });

  await signOut({ redirect: false });
  redirect("/login?reason=password_changed");
}
