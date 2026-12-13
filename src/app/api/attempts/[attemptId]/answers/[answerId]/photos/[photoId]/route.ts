import { removeAnswerPhoto } from "@/features/attempts/answer-photos";
import { NO_STORE, authorizeStudentRequest, photoError } from "@/features/attempts/route-helpers";
import { db } from "@/lib/server/db";

/** DELETE — a student removes one of their answer photos while the attempt is running. */
export async function DELETE(
  request: Request,
  ctx: RouteContext<"/api/attempts/[attemptId]/answers/[answerId]/photos/[photoId]">,
): Promise<Response> {
  const auth = await authorizeStudentRequest(request, { write: true });
  if (!auth.ok) return auth.response;
  const { attemptId, answerId, photoId } = await ctx.params;

  const outcome = await removeAnswerPhoto(db, {
    attemptId,
    answerId,
    photoId,
    studentId: auth.user.id,
    now: new Date(),
  });
  if (outcome.status !== "OK") return photoError(outcome);
  return Response.json({ ok: true }, { headers: NO_STORE });
}
