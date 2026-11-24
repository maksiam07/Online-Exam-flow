import "server-only";

/** JSON error response with no caching (route handlers). */
export function jsonError(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json(
    { ok: false, error, ...extra },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function authErrorStatus(reason: "UNAUTHENTICATED" | "FORBIDDEN"): number {
  return reason === "UNAUTHENTICATED" ? 401 : 403;
}

/** RFC 6266 attachment header with an ASCII-safe filename. */
export function attachmentHeaders(
  filename: string,
  contentType: string,
  disposition: "attachment" | "inline" = "attachment",
): HeadersInit {
  const safe = filename.replace(/[^\w.\-]+/g, "_");
  return {
    "Content-Type": contentType,
    "Content-Disposition": `${disposition}; filename="${safe}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

export function todayStamp(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
