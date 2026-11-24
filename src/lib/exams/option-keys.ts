import type { StoredResponse } from "./responses";

/**
 * Students never see real option ids. Ids are time-ordered (or, for seeded data, numbered),
 * so sorting them would reveal the author's original option order and undo the shuffle.
 * Instead each option is identified by its position in *this attempt's* display order:
 * "k0", "k1", … The server translates keys back to ids using the stored optionOrder.
 */

export function displayOrder(
  optionOrder: readonly string[],
  snapshotOptionIds: readonly string[],
): readonly string[] {
  return optionOrder.length > 0 ? optionOrder : snapshotOptionIds;
}

export const keyFor = (index: number) => `k${index}`;

/** Real ids → display keys (for sending a saved answer back to the browser). */
export function responseToKeys(
  response: StoredResponse | null,
  order: readonly string[],
): StoredResponse | null {
  if (!response || response.kind !== "choice") return response;
  const keys = response.optionIds
    .map((id) => order.indexOf(id))
    .filter((i) => i >= 0)
    .map(keyFor);
  return { kind: "choice", optionIds: keys };
}

/**
 * Display keys → real ids (for a save coming from the browser). Unknown keys map to an
 * impossible id so that validation rejects the whole answer rather than silently dropping it.
 */
export function responseFromKeys(raw: unknown, order: readonly string[]): unknown {
  if (!raw || typeof raw !== "object" || (raw as { kind?: unknown }).kind !== "choice") return raw;
  const ids = (raw as { optionIds?: unknown }).optionIds;
  if (!Array.isArray(ids)) return raw;
  return {
    kind: "choice",
    optionIds: ids.map((key) => {
      const match = typeof key === "string" ? /^k(\d{1,2})$/.exec(key) : null;
      const index = match ? Number(match[1]) : -1;
      return order[index] ?? "__invalid__";
    }),
  };
}
