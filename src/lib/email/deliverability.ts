/**
 * Addresses on reserved domains (RFC 2606 / RFC 6761) can never receive mail. Seeded demo
 * accounts use them, so the system logs instead of sending — protecting sender reputation.
 */
const RESERVED_TLDS = [".test", ".example", ".invalid", ".localhost", ".local"];
const RESERVED_DOMAINS = ["example.com", "example.net", "example.org"];

export function isUndeliverableAddress(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at < 1) return true;
  const domain = email.slice(at + 1).toLowerCase();
  if (RESERVED_DOMAINS.includes(domain)) return true;
  if (RESERVED_DOMAINS.some((d) => domain.endsWith(`.${d}`))) return true;
  // Matches both "host.test" and the bare reserved name itself (e.g. "localhost").
  return RESERVED_TLDS.some((tld) => domain === tld.slice(1) || domain.endsWith(tld));
}
