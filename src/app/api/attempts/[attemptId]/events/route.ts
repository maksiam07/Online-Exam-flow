import { recordProctorEvents } from "@/features/attempts/attempt-service";
import { NO_STORE, authorizeStudentRequest, readJson } from "@/features/attempts/route-helpers";
import { proctorBatchSchema } from "@/lib/exams/attempt-rules";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";

/** Focus/visibility events (works with navigator.sendBeacon). Logged only — never auto-fails. */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/events">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: true });
  if (!auth.ok) return auth.response;
  const { attemptId } = await ctx.params;

  const limit = await rateLimit(
    rateLimitKey("events:attempt", attemptId),
    RATE_LIMITS.eventsPerAttempt,
  );
  if (!limit.ok) return jsonError(429, "Too many events.");

  const body = await readJson(request, 32 * 1024);
  if (body instanceof Response) return body;
  const parsed = proctorBatchSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, "Malformed events.");

  const result = await recordProctorEvents(db, {
    attemptId,
    studentId: auth.user.id,
    batch: parsed.data,
    now: new Date(),
  });
  if (!result) return jsonError(409, "This attempt is not in progress.");
  return Response.json(result, { headers: NO_STORE });
}
