/**
 * One mulberry32 step. Takes the current 32-bit state and returns the next state and a float in [0, 1).
 * Battles store the state (a plain number) so BattleState stays JSON-serializable.
 */
export function mulberry32Step(state: number): { readonly value: number; readonly state: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: next };
}

/** mulberry32 PRNG: returns a function producing floats in [0, 1). Same seed, same sequence. */
export function mulberry32(seed: number): () => number {
  let state = normalizeSeed(seed);
  return () => {
    const r = mulberry32Step(state);
    state = r.state;
    return r.value;
  };
}

/** Coerce any finite number to an unsigned 32-bit seed. */
export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) throw new RangeError(`seed must be a finite number, got ${String(seed)}`);
  return Math.trunc(seed) >>> 0;
}
