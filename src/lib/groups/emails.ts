import { z } from "zod";

const email = z.email();

/**
 * Parses a pasted list of emails (one per line, or separated by commas, semicolons or
 * spaces — e.g. a column copied from a spreadsheet). Lowercases and de-duplicates.
 */
export function parseEmailList(
  text: string,
  max = 300,
): { emails: string[]; invalid: string[]; truncated: boolean } {
  const tokens = text
    .split(/[\s,;]+/)
    .map((t) => t.trim().replace(/^<|>$/g, ""))
    .filter(Boolean);
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (!email.safeParse(lower).success) {
      if (!invalid.includes(token)) invalid.push(token);
    } else if (!emails.includes(lower)) {
      emails.push(lower);
    }
  }
  return { emails: emails.slice(0, max), invalid, truncated: emails.length > max };
}
