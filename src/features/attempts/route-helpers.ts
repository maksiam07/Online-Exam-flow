import "server-only";
import { MAX_PHOTOS_PER_ANSWER } from "@/lib/images/answer-photo-view";
import type { CurrentUser } from "@/lib/rbac/access";
import { authorizeRequest } from "@/lib/rbac/guards";
import { authErrorStatus, jsonError } from "@/lib/server/http";
import { isSameOriginRequest } from "@/lib/server/same-origin";
import type { PhotoChangeOutcome } from "./answer-photos";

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

/** Maps a refused answer-photo change to the response the browser shows. */
export function photoError(outcome: Exclude<PhotoChangeOutcome, { status: "OK" }>): Response {
  switch (outcome.status) {
    case "NOT_FOUND":
      return jsonError(404, "Answer not found.");
    case "CLOSED":
      return jsonError(409, "Time is up: photos can no longer be changed.");
    case "NOT_WRITTEN":
      return jsonError(400, "Photos can only be added to written-answer questions.");
    case "TOO_MANY":
      return jsonError(
        409,
        `At most ${MAX_PHOTOS_PER_ANSWER} photos per question. Remove one first.`,
      );
  }
}
