/**
 * Best-effort client IP. On Vercel, `x-forwarded-for` is rewritten by the platform edge,
 * so its first entry cannot be spoofed by the client. Locally it is usually absent.
 */
export function clientIpFrom(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first.slice(0, 64);
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "unknown";
}

export function userAgentFrom(headers: Pick<Headers, "get">): string | null {
  const ua = headers.get("user-agent");
  return ua ? ua.slice(0, 256) : null;
}
