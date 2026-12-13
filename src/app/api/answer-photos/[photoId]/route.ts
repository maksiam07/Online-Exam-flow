import { loadAnswerPhoto } from "@/features/attempts/answer-photos";
import { authorizeRequest } from "@/lib/rbac/guards";
import { authErrorStatus, jsonError } from "@/lib/server/http";

/**
 * GET — a photo of a handwritten answer, for the student who took it, the exam's teacher and
 * admins (answer-photo-access.ts). Anyone else gets 404, the same as for a missing photo.
 */
export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/answer-photos/[photoId]">,
): Promise<Response> {
  const authz = await authorizeRequest();
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);

  const { photoId } = await ctx.params;
  const photo = await loadAnswerPhoto(authz.user, photoId);
  if (!photo) return jsonError(404, "Photo not found.");

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Content-Length": String(photo.sizeBytes),
      // A photo id never changes content; private because access depends on the viewer.
      "Cache-Control": "private, max-age=86400, immutable",
      "Content-Disposition": "inline",
    },
  });
}
