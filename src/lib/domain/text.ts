/**
 * Canonical form of free-text answers, shared by question validation (duplicate detection)
 * and the grading engine. Order matters:
 *  1. Unicode NFKC folds compatibility characters (full-width digits, ligatures, "ﬁ" → "fi").
 *  2. Whitespace runs (incl. non-breaking spaces, tabs, newlines) collapse to one space.
 *  3. Leading/trailing whitespace is removed.
 *  4. Case is folded unless the question is case-sensitive.
 */
export function normalizeAnswerText(value: string, caseSensitive = false): string {
  const collapsed = value.normalize("NFKC").replace(/\s+/gu, " ").trim();
  return caseSensitive ? collapsed : collapsed.toLocaleLowerCase("en-US");
}

/** Comparison key for detecting near-identical question stems. */
export function stemKey(stem: string): string {
  return normalizeAnswerText(stem)
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/ {2,}/g, " ")
    .trim();
}
