import { saveAnswers } from "@/features/attempts/attempt-service";
import { NO_STORE, authorizeStudentRequest, readJson } from "@/features/attempts/route-helpers";
import { saveBatchSchema } from "@/lib/exams/attempt-rules";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";

/**
 * Autosave. Body: { answers: [{ answerId, revision, response, flagged, timeSpentMs }] }.
 * Every response carries the server's clock so the browser can keep its timer honest.
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/answers">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: true });
  if (!auth.ok) return auth.response;
  const { attemptId } = await ctx.params;

  const limit = await rateLimit(
    rateLimitKey("answers:attempt", attemptId),
    RATE_LIMITS.answersPerAttempt,
  );
  if (!limit.ok)
    return jsonError(
      429,
      "Saving too often. Your answers are kept on this device and will be retried.",
    );

  const body = await readJson(request, 256 * 1024);
  if (body instanceof Response) return body;
  const parsed = saveBatchSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, "Malformed save request.");

  const now = new Date();
  const outcome = await saveAnswers(db, {
    attemptId,
    studentId: auth.user.id,
    batch: parsed.data,
    now,
  });
  if (outcome.status !== "OK") {
    if (outcome.status === "NOT_FOUND") return jsonError(404, "Attempt not found.");
    return Response.json(
      { status: "CLOSED", serverNow: now.toISOString() },
      { status: 409, headers: NO_STORE },
    );
  }
  return Response.json(
    {
      status: "OK",
      serverNow: now.toISOString(),
      deadlineAt: outcome.deadlineAt.toISOString(),
      saved: outcome.saved,
      rejected: outcome.rejected,
    },
    { headers: NO_STORE },
  );
}
