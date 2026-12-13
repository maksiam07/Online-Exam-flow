import { countUnreadNotifications } from "@/features/notifications/queries";
import { authorizeRequest } from "@/lib/rbac/guards";
import { authErrorStatus, jsonError } from "@/lib/server/http";

/** GET — the signed-in user's unread notification count, polled by the header bell. */
export async function GET(): Promise<Response> {
  const authz = await authorizeRequest();
  if (!authz.ok) return jsonError(authErrorStatus(authz.reason), authz.error);
  const unread = await countUnreadNotifications(authz.user.id);
  return Response.json({ unread }, { headers: { "Cache-Control": "no-store" } });
}
