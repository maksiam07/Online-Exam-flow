/**
 * The PDF result slip uses the built-in Helvetica font, which can only draw the Windows-1252
 * character set. Text is normalised first (so e.g. full-width digits become ASCII), a few common
 * symbols are mapped to close equivalents, and anything else becomes "?" instead of garbage.
 */
const CP1252_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

const REPLACEMENTS: Record<string, string> = {
  "−": "-", // minus sign
  "≤": "<=",
  "≥": ">=",
  "≠": "!=",
  "×": "x",
  "→": "->",
  "←": "<-",
  "✓": "v",
  " ": " ", // figure space
  " ": " ", // thin space
  " ": " ", // narrow no-break space
};

function printable(ch: string): boolean {
  const code = ch.codePointAt(0)!;
  return (
    ch === "\n" ||
    (code >= 0x20 && code <= 0x7e) ||
    (code >= 0xa0 && code <= 0xff && code !== 0xad) ||
    CP1252_EXTRA.has(ch)
  );
}

export function pdfSafe(text: string): string {
  return Array.from(text.normalize("NFKC").replace(/\r\n?/g, "\n"))
    .map((ch) => REPLACEMENTS[ch] ?? (ch === "\t" ? " " : printable(ch) ? ch : "?"))
    .join("");
}

/** Cuts long text at a word boundary, adding an ellipsis. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space >= max * 0.5 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
