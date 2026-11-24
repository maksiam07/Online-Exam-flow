/**
 * Marks are stored as DECIMAL(…, 2). All arithmetic on them happens in integer hundredths
 * ("cents") so sums like 0.1 + 0.2 are exact. Conversion goes through the decimal *string*,
 * never through floating-point multiplication.
 */
export function marksToCents(value: number | string | { toString(): string }): number {
  const text = (typeof value === "number" ? String(value) : value.toString()).trim();
  const match = /^([-+])?(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) throw new Error(`Invalid marks value: "${text}"`);
  const [, sign, whole = "0", fraction = ""] = match;
  const firstTwo = Number((fraction + "00").slice(0, 2));
  const roundUp = (fraction[2] ?? "0") >= "5" ? 1 : 0;
  const cents = Number(whole) * 100 + firstTwo + roundUp;
  return sign === "-" ? -cents : cents;
}

/** 1250 → "12.5", 1200 → "12", 5 → "0.05", -75 → "-0.75". */
export function centsToMarks(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error(`Cents must be an integer, got ${cents}`);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  if (fraction === 0) return `${sign}${whole}`;
  return `${sign}${whole}.${String(fraction).padStart(2, "0").replace(/0$/, "")}`;
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

/** Percentage with two decimals, e.g. 2/3 → 66.67. Returns 0 when the maximum is 0. */
export function percentOf(cents: number, maxCents: number): number {
  if (maxCents <= 0) return 0;
  return Math.round((cents / maxCents) * 10000) / 100;
}
