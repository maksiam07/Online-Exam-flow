import { QUESTION_IMAGE_LIMITS, processQuestionImage } from "@/lib/images/question-image";
import { authorizeRequest } from "@/lib/rbac/guards";
import { audit } from "@/lib/server/audit";
import { clientIpFrom, userAgentFrom } from "@/lib/server/client-ip";
import { db } from "@/lib/server/db";
import { authErrorStatus, jsonError } from "@/lib/server/http";
import { rateLimit, rateLimitKey } from "@/lib/server/rate-limit";
import { RATE_LIMITS } from "@/lib/server/rate-limit-window";
import { isSameOriginRequest } from "@/lib/server/same-origin";

export const maxDuration = 30;

const TOO_LARGE = "The picture is larger than 4 MB.";

/**
 * POST multipart/form-data { file } — a teacher uploads a question picture. It is decoded and
 * re-encoded (WebP, at most 1600 px, no metadata) before it is stored; the original bytes are
 * discarded. Answers { id, width, height }; the question form then saves the id with the
 * question. Unattached uploads are removed by the daily job after a day.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) return jsonError(403, "Cross-site request blocked.");

  const authz = await authorizeRequest({ permission: "question:write" });
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const { user } = authz;

  const limit = await rateLimit(
    rateLimitKey("image-upload:user", user.id),
    RATE_LIMITS.imageUploadsPerUser,
  );
  if (!limit.ok) return jsonError(429, "Too many uploads. Please wait a while and try again.");

  const declaredSize = Number(request.headers.get("content-length") ?? 0);
  if (declaredSize > QUESTION_IMAGE_LIMITS.maxUploadBytes + 64 * 1024) {
    return jsonError(413, TOO_LARGE);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Expected a picture upload.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "Choose a picture.");
  if (file.size > QUESTION_IMAGE_LIMITS.maxUploadBytes) return jsonError(413, TOO_LARGE);

  const result = await processQuestionImage(new Uint8Array(await file.arrayBuffer()));
  if (!result.ok) return jsonError(422, result.error);
  const { image } = result;

  const row = await db.questionImage.create({
    data: {
      data: new Uint8Array(image.data),
      width: image.width,
      height: image.height,
      sizeBytes: image.sizeBytes,
      uploadedById: user.id,
    },
    select: { id: true, width: true, height: true },
  });
  await audit({
    actorId: user.id,
    action: "question.image_upload",
    entityType: "QuestionImage",
    entityId: row.id,
    metadata: { width: row.width, height: row.height, bytes: image.sizeBytes },
    ip: clientIpFrom(request.headers),
    userAgent: userAgentFrom(request.headers),
  });

  return Response.json(
    { ok: true, id: row.id, width: row.width, height: row.height },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
