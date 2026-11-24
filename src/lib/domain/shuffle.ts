/**
 * Deterministic randomness for exam attempts. Every attempt stores one 31-bit seed; the
 * question selection and order are recomputed from it, so a student sees exactly the same
 * exam after a refresh while two students (different seeds) see different orders.
 */

export type Rng = () => number;

/** mulberry32: tiny, fast, good-quality 32-bit PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Derives an independent seed for one purpose (e.g. "order" or "opts:<id>") with FNV-1a,
 * so shuffling one question's options never depends on how many other questions exist.
 */
export function deriveSeed(seed: number, label: string): number {
  // Hash only the text: also mixing the seed into the start value can cancel out with its
  // digits (seed 5 and 6 produced identical hashes in a test).
  let hash = 0x811c9dc5;
  const text = `${seed >>> 0}:${label}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Fisher–Yates on a copy (the input is never mutated). Unbiased for a uniform rng. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** k distinct items chosen uniformly at random (k ≤ items.length). */
export function sample<T>(items: readonly T[], k: number, rng: Rng): T[] {
  if (k > items.length) throw new Error(`Cannot sample ${k} items from ${items.length}`);
  return shuffled(items, rng).slice(0, k);
}
