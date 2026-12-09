import { loadQuestionImage } from "@/features/questions/image-service";
import { authorizeRequest } from "@/lib/rbac/guards";
import { authErrorStatus, jsonError } from "@/lib/server/http";

/**
 * GET — a question picture, for people allowed to see it (image-access.ts): admins, teachers
 * whose banks or exams use it, and students only after they have started an exam containing
 * it. Anyone else gets 404, the same as for a picture that does not exist.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/question-images/[imageId]">,
): Promise<Response> {
  const authz = await authorizeRequest();
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);

  const { imageId } = await ctx.params;
  const image = await loadQuestionImage(authz.user, imageId);
  if (!image) return jsonError(404, "Picture not found.");

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Length": String(image.sizeBytes),
      // A picture id never changes content; private because access depends on the viewer.
      "Cache-Control": "private, max-age=86400, immutable",
      "Content-Disposition": "inline",
    },
  });
}
