import "server-only";
import { headers } from "next/headers";
import { clientIpFrom, userAgentFrom } from "./client-ip";

export type RequestContext = { ip: string; userAgent: string | null };

/** IP + user agent of the current request (Server Actions / Server Components). */
export async function getRequestContext(): Promise<RequestContext> {
  const h = await headers();
  return { ip: clientIpFrom(h), userAgent: userAgentFrom(h) };
}
