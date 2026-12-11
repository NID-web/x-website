/**
 * `count` items drawn from `items` at random, without repeats: a partial
 * Fisher–Yates shuffle of a copy, stopped after `count` swaps. Returns
 * `min(count, items.length)` items; `items` is never changed. `random` is
 * injectable so a check can make it deterministic.
 */
export function pickRandom<T>(items: readonly T[], count: number, random: () => number = Math.random): T[] {
  const pool = [...items];
  const n = Math.max(0, Math.min(Math.floor(count), pool.length));
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, n);
}
