import { TILE } from '../config.js';
import { game } from '../core/state.js';
import { N4, rnd, rr } from '../core/util.js';
import { dropRelic } from '../game/relics.js';
import { bfsDist } from './dungeon.js';
import { goalRoom } from './goals.js';
import { puzRoom } from './puzzles.js';

// ---------- rocks, secret rooms ----------
// Secret rooms are small closed rooms carved into solid rock right next to an ordinary room. One wall tile (code 3) separates them.
// Clients are told the secret interior and the door are plain wall until a bomb opens it; the only clue is a hairline crack drawn on
// the door tile, mixed in with a few decoy cracks on ordinary walls.
export function carveSecrets(depth, spawnRoom, bossRoom, shopRoom) {
  const { W, H, grid, rooms } = game, out = [];
  const want = 1 + (depth >= 3 && Math.random() < 0.5 ? 1 : 0);
  const cand = rooms.filter((r) => r !== spawnRoom && r !== bossRoom && r !== shopRoom);
  for (let tries = 0; tries < 500 && out.length < want && cand.length; tries++) {
    const R = cand[rnd(cand.length)], side = rnd(4), iw = 3 + rnd(3), ih = 3 + rnd(2);
    let door, ix, iy;
    if (side === 0) { door = [R.x + R.w, R.y + 1 + rnd(R.h - 2)]; ix = door[0] + 1; iy = door[1] - rnd(ih); }
    else if (side === 1) { door = [R.x - 1, R.y + 1 + rnd(R.h - 2)]; ix = door[0] - iw; iy = door[1] - rnd(ih); }
    else if (side === 2) { door = [R.x + 1 + rnd(R.w - 2), R.y + R.h]; ix = door[0] - rnd(iw); iy = door[1] + 1; }
    else { door = [R.x + 1 + rnd(R.w - 2), R.y - 1]; ix = door[0] - rnd(iw); iy = door[1] - ih; }
    let ok = ix - 1 >= 1 && iy - 1 >= 1 && ix + iw <= W - 2 && iy + ih <= H - 2;
    for (let y = iy - 1; ok && y <= iy + ih; y++) for (let x = ix - 1; x <= ix + iw; x++) if (grid[y * W + x] !== 1) { ok = false; break; }
    if (!ok) continue; // the new room and its 1-tile wall ring must sit entirely inside solid rock
    for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) grid[y * W + x] = 0;
    grid[door[1] * W + door[0]] = 3;
    const sec = { door, x: ix, y: iy, w: iw, h: ih, open: false };
    stockSecret(sec);
    out.push(sec);
  }
  return out;
}

export function stockSecret(sec) {
  const tiles = [];
  for (let y = sec.y; y < sec.y + sec.h; y++) for (let x = sec.x; x < sec.x + sec.w; x++) tiles.push([x, y]);
  for (let i = tiles.length - 1; i > 0; i--) { const j = rnd(i + 1); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  const put = (kind, v) => { const t = tiles.pop(); if (t) game.loot.push({ kind, x: (t[0] + 0.5) * TILE, y: (t[1] + 0.5) * TILE, v }); };
  for (let i = 3 + rnd(3); i > 0; i--) put(0, rr(6, 12) * game.depth); // gold
  put(1, 60);                                                          // a big heart
  put(2, 1 + rnd(2));                                                  // bombs
  if (Math.random() < 0.85) { const t = tiles.pop(); if (t) dropRelic((t[0] + 0.5) * TILE, (t[1] + 0.5) * TILE); } // a relic pedestal
}

// Every crack is bombable. The real doors lead to secret rooms; the others are "stash" walls (tile 3 as well) that crumble into a small
// reward (see crackReward). The wall behind a stash must be solid rock so it only ever opens a one-tile niche, never a shortcut.
export function pickHints(spawnRoom, shopRoom) {
  const { W, rooms, grid } = game, hints = game.secrets.map((x) => x.door.slice());
  const decoys = 3 + rnd(3), OUT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let tries = 0, got = 0; tries < 400 && got < decoys; tries++) {
    const R = rooms[rnd(rooms.length)]; if (R === spawnRoom || R === shopRoom || puzRoom(R) || goalRoom(R)) continue;
    const side = rnd(4);
    const x = side === 0 ? R.x + R.w : side === 1 ? R.x - 1 : R.x + 1 + rnd(R.w - 2);
    const y = side === 2 ? R.y + R.h : side === 3 ? R.y - 1 : R.y + 1 + rnd(R.h - 2);
    if (game.puzzles.some((z) => z.ch && x >= z.ch.x - 1 && x <= z.ch.x + z.ch.w && y >= z.ch.y - 1 && y <= z.ch.y + z.ch.h)) continue; // a stash niche next to a vault chamber would be a way in
    if (grid[y * W + x] !== 1 || grid[(y + OUT[side][1]) * W + x + OUT[side][0]] !== 1 || hints.some((h) => Math.abs(h[0] - x) + Math.abs(h[1] - y) < 4)) continue;
    grid[y * W + x] = 3; hints.push([x, y]); got++;
  }
  return hints;
}


// What goes inside the ordinary rooms of the other biomes. Always on the inside, off the centre lines and the outer ring, so nothing ever blocks a doorway;
// anything that would cut a room off is undone. mire: cave stalagmites (they block sight). forge: pillars in tidy patterns. ossuary: rows of stone coffins.
export function shapeRooms(lid, spawnRoom, bossRoom, shopRoom) {
  if (lid === 'crypt') return;
  const { W, grid, rooms } = game;
  for (const R of rooms) {
    if (R === spawnRoom || R === bossRoom || R === shopRoom || puzRoom(R) || goalRoom(R)) continue;
    const placed = [];
    const put = (x, y, v) => {
      if (x < R.x + 1 || x > R.x + R.w - 2 || y < R.y + 1 || y > R.y + R.h - 2) return;
      if (x === R.cx || x === R.cx + 1 || y === R.cy || y === R.cy + 1 || grid[y * W + x] !== 0) return;
      grid[y * W + x] = v; placed.push(y * W + x);
    };
    if (lid === 'mire') {
      for (let c = 2 + rnd(4); c > 0; c--) {
        let x = R.x + 1 + rnd(R.w - 2), y = R.y + 1 + rnd(R.h - 2);
        for (let n = 1 + rnd(3); n > 0; n--) { put(x, y, 1); const d = N4[rnd(4)]; x += d[0]; y += d[1]; }
      }
    } else if (lid === 'forge') {
      const pat = rnd(3), A = pat === 2 ? [3, 5] : [3], B = pat === 0 ? [2] : [2, 4];
      for (const a of A) for (const b of B) {
        const xs = [R.cx - a, R.cx + 1 + a], ys = [R.cy - b, R.cy + 1 + b];
        if (xs[0] < R.x + 1 || xs[1] > R.x + R.w - 2 || ys[0] < R.y + 1 || ys[1] > R.y + R.h - 2) continue; // all four of a set, or none (odd-sized halls are not quite centred)
        for (const x of xs) for (const y of ys) put(x, y, 2);
      }
    } else if (lid === 'ossuary') {
      for (const y of [R.cy - 2, R.cy + 3]) for (let x = R.x + 2; x <= R.x + R.w - 3; x++) if ((x - R.x) % 3 !== 0) put(x, y, 2);
    }
    if (!placed.length) continue;
    const dist = bfsDist(rooms[0].cx, rooms[0].cy);
    if (rooms.some((r) => dist[r.cy * W + r.cx] < 0)) for (const i of placed) grid[i] = 0; // this room's furnishings would have sealed something off
  }
}
export function placeRocks(spawnRoom, bossRoom, shopRoom) {
  const { W, grid, rooms } = game;
  for (const R of rooms) {
    if (R === spawnRoom || R === bossRoom || R === shopRoom || puzRoom(R) || goalRoom(R) || Math.random() < 0.12) continue;
    const placed = [], clusters = 2 + rnd(2) + (R.w * R.h > 80 ? 1 : 0);
    for (let c = 0; c < clusters; c++) {
      let x = R.x + 1 + rnd(R.w - 2), y = R.y + 1 + rnd(R.h - 2);
      for (let n = 2 + rnd(4); n > 0; n--) {
        // keep the outer ring and the tiles on the room's centre lines (where corridors run) free so rocks never seal a doorway
        const inner = x >= R.x + 1 && x <= R.x + R.w - 2 && y >= R.y + 1 && y <= R.y + R.h - 2;
        const band = x === R.cx || x === R.cx + 1 || y === R.cy || y === R.cy + 1;
        if (inner && !band && grid[y * W + x] === 0) { grid[y * W + x] = 2; placed.push(y * W + x); }
        const d = N4[rnd(4)]; x += d[0]; y += d[1];
      }
    }
    const dist = bfsDist(spawnRoom.cx, spawnRoom.cy); // safety net: every room must still be reachable, else this room's rocks are undone
    if (rooms.some((r) => dist[r.cy * W + r.cx] < 0)) for (const i of placed) grid[i] = 0;
  }
}

// Floor 1 is always the Warden. After that each floor gets a random boss that is not the one you just beat; retrying a floor keeps its boss.
