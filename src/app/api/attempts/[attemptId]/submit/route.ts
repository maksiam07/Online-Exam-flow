import { finalizeAttempt } from "@/features/attempts/attempt-service";
import { NO_STORE, authorizeStudentRequest } from "@/features/attempts/route-helpers";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";

/**
 * Submits an attempt. Idempotent: submitting twice (or after the timer already closed it)
 * simply reports the final state. Past the deadline the attempt is closed as TIMEOUT — answers
 * saved before the deadline count, nothing later does.
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/submit">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: true });
  if (!auth.ok) return auth.response;
  const { attemptId } = await ctx.params;

  const attempt = await db.attempt.findFirst({
    where: { id: attemptId, studentId: auth.user.id },
    select: { examId: true, deadlineAt: true },
  });
  if (!attempt) return jsonError(404, "Attempt not found.");

  const now = new Date();
  const reason = now.getTime() > attempt.deadlineAt.getTime() ? "TIMEOUT" : "STUDENT";
  const outcome = await finalizeAttempt(db, attemptId, reason, now);
  if (!outcome) return jsonError(404, "Attempt not found.");

  if (!outcome.alreadyFinal) {
    await audit({
      actorId: auth.user.id,
      action: "attempt.submit",
      entityType: "Attempt",
      entityId: attemptId,
      metadata: { reason },
      ip: clientIpFrom(request.headers),
      userAgent: userAgentFrom(request.headers),
    });
  }
  return Response.json(
    {
      status: outcome.status,
      alreadyFinal: outcome.alreadyFinal,
      redirectTo: `/student/exams/${attempt.examId}?submitted=${attemptId}`,
    },
    { headers: NO_STORE },
  );
}
