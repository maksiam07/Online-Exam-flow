/**
 * CSRF defence for Route Handlers that change state. (Server Actions already get this check
 * from Next.js; plain route handlers do not.) The browser-controlled Origin and Sec-Fetch-Site
 * headers cannot be forged by a cross-site page, so requiring them to match our own host
 * blocks cross-site form posts and fetches — on top of the SameSite=Lax session cookie.
 */
export function isSameOriginRequest(headers: Pick<Headers, "get">): boolean {
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = headers.get("origin");
  const host = (headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0]?.trim();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
