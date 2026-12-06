// Fog of war, visibility and newly revealed map tiles.
// ---------- fog of war ----------
const isWall = (tx, ty) => tx < 0 || ty < 0 || tx >= W || ty >= H || grid[ty * W + tx] === 1;
function tileVisibleFrom(vx, vy, tx, ty) {
  const cx = (tx + .5) * TILE, cy = (ty + .5) * TILE;
  const dx = cx - vx, dy = cy - vy, dist = Math.hypot(dx, dy);
  if (dist > VIS_T * TILE + TILE * .75) return false;
  const n = Math.ceil(dist / 6);
  for (let i = 1; i < n; i++) {
    const stx = Math.floor((vx + dx * i / n) / TILE), sty = Math.floor((vy + dy * i / n) / TILE);
    if (stx === tx && sty === ty) return true;
    if (isWall(stx, sty)) return false;
  }
  return true;
}
// Vision is cached per player and only recomputed when that player has moved ~1/4 tile.
const FOG_Q = 8;
const fogCache = new Map(); // player id -> { key, tiles[] }
let fogDirty = true, fogFrame = 0;
const newSeen = [];
function visibleTilesFrom(px, py) {
  const out = [], t0x = Math.floor(px / TILE), t0y = Math.floor(py / TILE), R = Math.ceil(VIS_T) + 1; // (VIS_T can be fractional on a Gloom floor)
  for (let ty = t0y - R; ty <= t0y + R; ty++) {
    for (let tx = t0x - R; tx <= t0x + R; tx++) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
      if (tileVisibleFrom(px, py, tx, ty)) out.push(ty * W + tx);
    }
  }
  return out;
}
function updateFog() {
  let changed = fogDirty; fogDirty = false; fogFrame++;
  for (const [id, p] of players) {
    if (p.state === 2) continue;
    const key = Math.floor(p.x / FOG_Q) * 65536 + Math.floor(p.y / FOG_Q);
    let c = fogCache.get(id);
    if (!c) { c = { key: -1, tiles: null, f: 0 }; fogCache.set(id, c); }
    if (c.key !== key) { c.key = key; c.tiles = visibleTilesFrom(p.x, p.y); changed = true; }
    c.f = fogFrame;
  }
  for (const [id, c] of fogCache) if (c.f !== fogFrame) { fogCache.delete(id); changed = true; } // left or bled out
  if (!changed) return;
  vis.fill(0); newSeen.length = 0;
  for (const c of fogCache.values()) for (const i of c.tiles) { vis[i] = 1; if (!seen[i]) { seen[i] = 1; newSeen.push(i); } }
  if (newSeen.length) paintNewlySeen();
  updateMinimapTerrain();
}
// A bomb broke rocks and/or a cracked wall: update the grid, repaint the affected chunks and recompute vision.
function applyTiles(m) {
  const dirty = new Set(), secret = !!(m.sr && m.sr.length);
  for (const [x, y, v] of m.c) {
    const i = y * W + x, old = grid[i]; grid[i] = v;
    if (v === 4 && old !== 4) shrines.push([(x + .5) * TILE, (y + .5) * TILE]);
    mmState[i] = 255; if (old === 1 && secret) mmSec[i] = 1;
    if (old !== v && (old === 1 || old === 2 || old === 5)) {
      const cols = old === 5 ? ['#aab0c4', '#6e748c', '#d8dcec'] : old === 2 ? ['#8a7766', '#6c5d4e', '#a69582'] : ['#6b6f90', '#4d5070'];
      for (let k = 0; k < (old === 2 ? 9 : 5); k++) {
        const a = Math.random() * 6.283, sp = 30 + Math.random() * 90;
        particles.push({ x: (x + .5) * TILE, y: (y + .5) * TILE, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .6, max: .6, col: cols[k % cols.length] });
      }
    }
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const tx = x + ox, ty = y + oy;
      if (tx >= 0 && ty >= 0 && tx < W && ty < H) dirty.add(((ty / CH) | 0) * chunkCols + ((tx / CH) | 0));
    }
  }
  for (const [rx, ry, rw, rh] of m.sr || []) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) mmSec[y * W + x] = 1;
  for (const ci of dirty) { chunkCv[ci] = null; chunkSeen[ci] = 0; } // rebuilt lazily from the seen[] map
  for (const i of [...pings]) if (grid[i] !== 1) pings.delete(i);
  torches = torches.filter((t) => grid[t.ty * W + t.tx] === 1);
  for (const t of torches) t.light = null; // glow was baked against the old walls
  fogCache.clear(); fogDirty = true;
}
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
const hpCol = (f) => f > .5 ? '#4cd964' : f > .25 ? '#ffcc00' : '#ff3b30';

