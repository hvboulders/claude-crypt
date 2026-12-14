export const rnd = (n) => Math.floor(Math.random() * n);
export const rr = (a, b) => a + rnd(b - a + 1);
export const r1 = (n) => Math.round(n * 10) / 10;
export const r2 = (n) => Math.round(n * 100) / 100;

export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Seeded randomness for the Daily run: while a floor is being built Math.random is swapped for a small seeded generator, so everyone who plays that
// day's dungeon gets the same layout, monsters, loot and twists. (Generation is synchronous, so nothing else can see the swap.)
export const hashStr = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
export function seeded(seed, fn) {
  const orig = Math.random; let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}
export const dayKey = (t) => new Date(t == null ? Date.now() : t).toISOString().slice(0, 10); // the Daily's date (UTC)
