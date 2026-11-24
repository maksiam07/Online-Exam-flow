/**
 * CSV/formula injection (OWASP): a cell beginning with = + - @ (or tab/CR) may be executed as a
 * formula when the exported CSV is opened in Excel. Such cells are prefixed with an apostrophe,
 * which spreadsheet apps treat as "this is text". Plain numbers such as -40 are left alone.
 */
const DANGEROUS_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function neutralizeFormula(value: string): string {
  if (!DANGEROUS_START.test(value) || PLAIN_NUMBER.test(value)) return value;
  return `'${value}`;
}

/** Reverses `neutralizeFormula` on import so exported files round-trip unchanged. */
export function restoreNeutralized(value: string): string {
  return value.startsWith("'") && DANGEROUS_START.test(value.slice(1)) ? value.slice(1) : value;
}
