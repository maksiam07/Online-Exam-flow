"use server";

import { randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { authorizeRequest } from "@/lib/rbac/guards";
import { failure, type ActionResult } from "@/lib/server/action-result";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";
import { getRequestContext } from "@/lib/server/request-context";
import { startAttempt } from "./attempt-service";

/** Starts (or resumes) the student's attempt and opens the exam. */
export async function startAttemptAction(examId: string): Promise<ActionResult> {
  const authz = await authorizeRequest({ permission: "exam:take" });
  if (!authz.ok) return failure(authz.error);
  const limit = await rateLimit(
    rateLimitKey("start:user", authz.user.id),
    RATE_LIMITS.startPerUser,
  );
  if (!limit.ok) return failure("Too many attempts to start. Please wait a moment.");

  const { ip, userAgent } = await getRequestContext();
  const outcome = await startAttempt(db, {
    examId,
    studentId: authz.user.id,
    now: new Date(),
    // Cryptographically random so students cannot predict each other's question order.
    seed: randomInt(0, 2 ** 31 - 1),
    userAgent,
  });
  if (!outcome.ok) return failure(outcome.message);
  if (!outcome.resumed) {
    await audit({
      actorId: authz.user.id,
      action: "attempt.start",
      entityType: "Attempt",
      entityId: outcome.attemptId,
      metadata: { examId },
      ip,
      userAgent,
    });
  }
  redirect(`/attempt/${outcome.attemptId}`);
}
