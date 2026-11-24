export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a query parameter, or undefined. */
export function firstParam(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

/** `?page=` as a positive integer (1 when missing or invalid), capped at `max`. */
export function pageParam(params: SearchParams, max = 10_000): number {
  const raw = Number(firstParam(params, "page"));
  return Number.isInteger(raw) && raw >= 1 ? Math.min(raw, max) : 1;
}
