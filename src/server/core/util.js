export const rnd = (n) => Math.floor(Math.random() * n);
export const rr = (a, b) => a + rnd(b - a + 1);
export const r1 = (n) => Math.round(n * 10) / 10;
export const r2 = (n) => Math.round(n * 100) / 100;

export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
