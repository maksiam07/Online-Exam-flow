/**
 * Exact decimal numbers for grading numeric answers. A value is `units / 10^scale` with
 * `units` a BigInt, so "0.1 + 0.2" style float errors cannot decide whether an answer is
 * within tolerance.
 */
export type ExactDecimal = { units: bigint; scale: number };

const MAX_EXPONENT = 60;
const STRICT = /^([+-])?(\d+)?(?:\.(\d+))?(?:[eE]([+-]?\d{1,3}))?$/;
/** Thousands grouping: every group after the first has exactly three digits. */
const GROUPED = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/;

/** Parses a canonical decimal: optional sign, digits, optional fraction and exponent. */
export function parseDecimal(text: string): ExactDecimal | null {
  const match = STRICT.exec(text);
  if (!match) return null;
  const [, sign, whole = "", fraction = "", exponentText] = match;
  if (whole === "" && fraction === "") return null;
  const exponent = exponentText === undefined ? 0 : Number(exponentText);
  if (Math.abs(exponent) > MAX_EXPONENT) return null;

  let units = BigInt(`${whole}${fraction}` || "0");
  let scale = fraction.length - exponent;
  if (scale < 0) {
    units *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { units: sign === "-" ? -units : units, scale };
}

/**
 * Parses what a student typed, accepting common formats:
 *  - spaces are digit grouping ("1 000 000");
 *  - commas that group digits in threes are thousands separators ("1,500", "1,234,567.5");
 *  - otherwise a single comma (and no dot) is a decimal point ("3,14", "1000,5");
 *  - anything else with commas is rejected ("1,2,").
 */
export function parseNumericAnswer(raw: string): ExactDecimal | null {
  let text = raw.replace(/\s+/g, "");
  if (text === "") return null;
  const commas = (text.match(/,/g) ?? []).length;
  if (commas > 0) {
    if (GROUPED.test(text)) text = text.replace(/,/g, "");
    else if (commas === 1 && !text.includes(".")) text = text.replace(",", ".");
    else return null;
  }
  return parseDecimal(text);
}

function align(a: ExactDecimal, scale: number): bigint {
  return a.units * 10n ** BigInt(scale - a.scale);
}

/** |value − target| ≤ tolerance, exactly. */
export function isWithinTolerance(
  value: ExactDecimal,
  target: ExactDecimal,
  tolerance: ExactDecimal,
): boolean {
  const scale = Math.max(value.scale, target.scale, tolerance.scale);
  const diff = align(value, scale) - align(target, scale);
  const abs = diff < 0n ? -diff : diff;
  return abs <= align(tolerance, scale);
}
