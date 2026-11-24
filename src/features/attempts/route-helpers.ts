import "server-only";
import type { CurrentUser } from "@/lib/rbac/access";
import { authorizeRequest } from "@/lib/rbac/guards";
import { authErrorStatus, jsonError } from "@/lib/server/http";
import { isSameOriginRequest } from "@/lib/server/same-origin";

/** Shared guard for the attempt API: same-origin (for writes) + a signed-in student. */
export async function authorizeStudentRequest(
  request: Request,
  { write }: { write: boolean },
): Promise<{ ok: true; user: CurrentUser } | { ok: false; response: Response }> {
  if (write && !isSameOriginRequest(request.headers)) {
    return { ok: false, response: jsonError(403, "Cross-site request blocked.") };
  }
  const authz = await authorizeRequest({ permission: "exam:take" });
  if (!authz.ok)
    return { ok: false, response: jsonError(authErrorStatus(authz.reason), authz.error) };
  return { ok: true, user: authz.user };
}

/** Parses a JSON body with a size cap (sendBeacon sends JSON as a Blob). */
export async function readJson(request: Request, maxBytes: number): Promise<unknown | Response> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return jsonError(413, "Request too large.");
  const text = await request.text();
  if (text.length > maxBytes) return jsonError(413, "Request too large.");
  try {
    return JSON.parse(text);
  } catch {
    return jsonError(400, "Invalid JSON.");
  }
}

export const NO_STORE = { "Cache-Control": "no-store" } as const;
