import { TILE } from '../config.js';
import { game } from '../core/state.js';
import { N4, rnd } from '../core/util.js';
import { ETYPES, SHOPKEEPER } from '../data/enemies.js';

// ---------- dungeon generation ----------
export function corridor(g, W, a, b) {
  let x = a.cx, y = a.cy;
  const sx = Math.sign(b.cx - x);
  while (x !== b.cx) { g[y * W + x] = 0; g[(y + 1) * W + x] = 0; x += sx; }
  const sy = Math.sign(b.cy - y);
  while (y !== b.cy) { g[y * W + x] = 0; g[y * W + x + 1] = 0; y += sy; }
  g[y * W + x] = 0; g[(y + 1) * W + x] = 0; g[y * W + x + 1] = 0; g[(y + 1) * W + x + 1] = 0;
}

export function genDungeon(depth) {
  const W = Math.min(80, 56 + depth * 3), H = W;
  for (;;) {
    const g = new Uint8Array(W * H).fill(1);
    const rooms = [];
    const target = 9 + Math.min(depth, 5);
    for (let i = 0; i < 400 && rooms.length < target; i++) {
      const w = 6 + rnd(8), h = 6 + rnd(6);
      const x = 2 + rnd(W - w - 4), y = 2 + rnd(H - h - 4);
      if (rooms.some((r) => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y)) continue;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy * W + xx] = 0;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    if (rooms.length < 6) continue;
    for (let i = 1; i < rooms.length; i++) corridor(g, W, rooms[i - 1], rooms[i]);
    for (let i = 0; i < 3; i++) {
      const a = rooms[rnd(rooms.length)], b = rooms[rnd(rooms.length)];
      if (a !== b) corridor(g, W, a, b);
    }
    return { g, W, H, rooms };
  }
}

export function bfsDist(sx, sy) {
  const { W, H, grid } = game;
  const dist = new Int32Array(W * H).fill(-1);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  dist[sy * W + sx] = 0; q[qt++] = sy * W + sx;
  while (qh < qt) {
    const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (grid[j] !== 0 || dist[j] !== -1) continue;
      dist[j] = dist[i] + 1; q[qt++] = j;
    }
  }
  return dist;
}

export const isBossLike = (type) => !!ETYPES[type].boss || type === SHOPKEEPER;

export function computeField(p) {
  const { W, H, grid } = game;
  let f = game.fields.get(p.id);
  if (!f || f.length !== W * H) { f = new Int16Array(W * H); game.fields.set(p.id, f); }
  f.fill(-1);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  const si = Math.floor(p.y / TILE) * W + Math.floor(p.x / TILE);
  f[si] = 0; q[qt++] = si;
  while (qh < qt) {
    const i = q[qh++];
    if (f[i] >= 26) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (grid[j] !== 0 || f[j] !== -1) continue;
      f[j] = f[i] + 1; q[qt++] = j;
    }
  }
}
