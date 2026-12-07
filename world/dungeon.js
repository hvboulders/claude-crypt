import { TILE } from '../config.js';
import { game } from '../core/state.js';
import { N4, rnd } from '../core/util.js';
import { ETYPES, SHOPKEEPER } from '../data/enemies.js';

// ---------- floor layouts: every biome builds its floor differently ----------
// crypt: rectangular rooms joined by square corridors (the classic).  mire: caves, with ragged rooms and winding passages.
// forge: a few big halls lined up on a grid, joined by wide straight corridors.  ossuary: many small chambers knitted together by lots of side passages.
// gap: wall left between rooms. w/h: room size ranges. extra: rooms more (or fewer) than usual. cw: corridor width. loops: extra links beyond the minimum.
// dens: monsters per room (small rooms hold fewer). wind/bulge: cave shapes. mst: link each room to its nearest neighbours instead of in a chain. grid: halls on a lattice.
export const LAYOUTS = {
  crypt: { gap: 3, w: [6, 13], h: [6, 11], extra: 0, cw: 2, loops: 3, dens: 1 },
  mire: { gap: 5, w: [7, 13], h: [6, 11], extra: 0, cw: 2, loops: 4, dens: 1, wind: true, bulge: true },
  forge: { grid: true, w: [9, 14], h: [8, 12], extra: -2, cw: 3, loops: 2, dens: 1.1, mst: true },
  ossuary: { gap: 3, w: [6, 9], h: [6, 8], extra: 7, cw: 2, loops: 6, dens: 0.72, mst: true },
};
export const GRID_W = 17, GRID_H = 15; // forge: one hall per cell of this size, centred in it, so every hall centre sits on a lattice and neighbours join in straight lines
export function corridor(g, W, a, b) {
  let x = a.cx, y = a.cy;
  const sx = Math.sign(b.cx - x);
  while (x !== b.cx) { g[y * W + x] = 0; g[(y + 1) * W + x] = 0; x += sx; }
  const sy = Math.sign(b.cy - y);
  while (y !== b.cy) { g[y * W + x] = 0; g[y * W + x + 1] = 0; y += sy; }
  g[y * W + x] = 0; g[(y + 1) * W + x] = 0; g[y * W + x + 1] = 0; g[(y + 1) * W + x + 1] = 0;
}
function carveLine(g, W, a, b, cw) { // an L-shaped corridor cw tiles wide
  const put = (px, py) => { for (let j = 0; j < cw; j++) for (let i = 0; i < cw; i++) g[(py + j) * W + px + i] = 0; };
  let x = a.cx, y = a.cy;
  const sx = Math.sign(b.cx - x), sy = Math.sign(b.cy - y);
  while (x !== b.cx) { put(x, y); x += sx; }
  while (y !== b.cy) { put(x, y); y += sy; }
  put(x, y);
}
function windLine(g, W, H, a, b, cw) { // a meandering passage: it heads for the far room but wanders off to one side now and then
  const put = (px, py) => { for (let j = 0; j < cw; j++) for (let i = 0; i < cw; i++) g[(py + j) * W + px + i] = 0; };
  const lim = (v, hi) => Math.max(3, Math.min(hi - cw - 3, v));
  let x = a.cx, y = a.cy, side = 0, left = 0;
  for (let guard = 0; (x !== b.cx || y !== b.cy) && guard < 3000; guard++) {
    put(x, y);
    const dx = b.cx - x, dy = b.cy - y;
    let mx = 0, my = 0;
    if (left <= 0 && Math.random() < 0.16) { side = Math.random() < 0.5 ? -1 : 1; left = 2 + rnd(4); }
    if (left > 0) { left--; if (Math.abs(dx) >= Math.abs(dy)) my = side; else mx = side; }
    else if (Math.abs(dx) >= Math.abs(dy) && dx) mx = Math.sign(dx);
    else if (dy) my = Math.sign(dy);
    else mx = Math.sign(dx);
    x = lim(x + mx, W); y = lim(y + my, H);
  }
  put(b.cx, b.cy);
  if (x !== b.cx || y !== b.cy) carveLine(g, W, { cx: x, cy: y }, b, cw); // (only if the wander was cut short)
}
function linkRooms(rooms, loops) { // a minimum spanning tree over the room centres (nearest neighbours first) plus a few extra links, as [i, j] pairs
  const E = [];
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) E.push([Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy), i, j]);
  E.sort((a, b) => a[0] - b[0]);
  const uf = rooms.map((_, i) => i), find = (i) => (uf[i] === i ? i : (uf[i] = find(uf[i])));
  const out = [], rest = [];
  for (const e of E) { const a = find(e[1]), b = find(e[2]); if (a !== b) { uf[a] = b; out.push([e[1], e[2]]); } else rest.push(e); }
  const pool = rest.filter((e) => e[0] < 28).slice(0, Math.max(0, loops) * 3);
  for (let i = pool.length - 1; i > 0; i--) { const j = rnd(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  for (const e of pool.slice(0, loops)) out.push([e[1], e[2]]);
  return out;
}
function bulgeRoom(g, W, H, R) { // ragged cave walls: a few round lumps bitten out of the rock around a room
  for (let k = 2 + rnd(3); k > 0; k--) {
    const side = rnd(4), r = 1.3 + Math.random() * 1.4;
    const x = side === 0 ? R.x + R.w : side === 1 ? R.x - 1 : R.x + 1 + rnd(R.w - 2), y = side === 2 ? R.y + R.h : side === 3 ? R.y - 1 : R.y + 1 + rnd(R.h - 2);
    for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) {
      if (xx < 3 || yy < 3 || xx > W - 4 || yy > H - 4 || (xx - x) * (xx - x) + (yy - y) * (yy - y) > r * r) continue;
      g[yy * W + xx] = 0;
    }
  }
}

export function genDungeon(depth, lid) {
  const L = LAYOUTS[lid] || LAYOUTS.crypt;
  const W = Math.min(80, 56 + depth * 3), H = W;
  for (;;) {
    const g = new Uint8Array(W * H).fill(1);
    const rooms = [];
    const target = Math.max(6, 9 + Math.min(depth, 5) + L.extra);
    const room = (x, y, w, h) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy * W + xx] = 0; rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) }); };
    const size = () => [L.w[0] + rnd(L.w[1] - L.w[0] + 1), L.h[0] + rnd(L.h[1] - L.h[0] + 1)];
    if (L.grid) {
      const cols = Math.floor((W - 2) / GRID_W), rows = Math.floor((H - 2) / GRID_H), cells = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
      for (let i = cells.length - 1; i > 0; i--) { const j = rnd(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      for (const [c, r] of cells.slice(0, target)) { const [w, h] = size(); room(1 + c * GRID_W + ((GRID_W - w) >> 1), 1 + r * GRID_H + ((GRID_H - h) >> 1), w, h); }
    } else {
      for (let i = 0; i < 400 && rooms.length < target; i++) {
        const [w, h] = size();
        const x = 2 + rnd(W - w - 4), y = 2 + rnd(H - h - 4);
        if (rooms.some((r) => x < r.x + r.w + L.gap && x + w + L.gap > r.x && y < r.y + r.h + L.gap && y + h + L.gap > r.y)) continue;
        room(x, y, w, h);
      }
    }
    if (rooms.length < 6) continue;
    if (L.mst) for (const [i, j] of linkRooms(rooms, L.loops)) carveLine(g, W, rooms[i], rooms[j], L.cw);
    else {
      const link = (a, b) => (L.wind ? windLine(g, W, H, a, b, L.cw) : corridor(g, W, a, b));
      for (let i = 1; i < rooms.length; i++) link(rooms[i - 1], rooms[i]);
      for (let i = 0; i < L.loops; i++) {
        const a = rooms[rnd(rooms.length)], b = rooms[rnd(rooms.length)];
        if (a !== b) link(a, b);
      }
    }
    if (L.bulge) for (const R of rooms) bulgeRoom(g, W, H, R);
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
