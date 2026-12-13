import { addAnswerPhoto } from "@/features/attempts/answer-photos";
import { NO_STORE, authorizeStudentRequest, photoError } from "@/features/attempts/route-helpers";
import { ANSWER_PHOTO_LIMITS, processAnswerPhoto } from "@/lib/images/question-image";
import { db } from "@/lib/server/db";
import { jsonError } from "@/lib/server/http";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";

export const maxDuration = 30;

const TOO_LARGE = "The photo is larger than 4 MB.";

/**
 * POST multipart/form-data { file } — a student adds a photo of their handwritten answer to a
 * written question of their running attempt. The photo is re-encoded (WebP, at most 2000 px,
 * no metadata) before it is stored. Answers { photo: { id, src, width, height } }.
 */
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/answers/[answerId]/photos">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: true });
  if (!auth.ok) return auth.response;
  const { attemptId, answerId } = await ctx.params;

  const limit = await rateLimit(
    rateLimitKey("answer-photos:attempt", attemptId),
    RATE_LIMITS.answerPhotosPerAttempt,
  );
  if (!limit.ok) return jsonError(429, "Too many uploads. Please wait a moment.");

  const declaredSize = Number(request.headers.get("content-length") ?? 0);
  if (declaredSize > ANSWER_PHOTO_LIMITS.maxUploadBytes + 64 * 1024) {
    return jsonError(413, TOO_LARGE);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected a photo upload.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "Choose a photo.");
  if (file.size > ANSWER_PHOTO_LIMITS.maxUploadBytes) return jsonError(413, TOO_LARGE);

  // Decode and re-encode before taking the attempt lock: it is the slow part.
  const processed = await processAnswerPhoto(new Uint8Array(await file.arrayBuffer()));
  if (!processed.ok) return jsonError(422, processed.error);

  const outcome = await addAnswerPhoto(db, {
    attemptId,
    answerId,
    studentId: auth.user.id,
    now: new Date(),
    image: processed.image,
  });
  if (outcome.status !== "OK") return photoError(outcome);
  return Response.json({ photo: outcome.photo }, { status: 201, headers: NO_STORE });
}
