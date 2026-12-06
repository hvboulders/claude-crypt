import { DT, TILE } from '../config.js';
import { ev, game, players } from '../core/state.js';
import { r1, rnd, rr } from '../core/util.js';
import { GATE_GRACE, PLATE_R, RITE_MIN, RITE_NEED, RITE_WAVES, TWIN_HOLD } from '../data/teamwork.js';
import { makeEnemy, pickType, roomPoint } from '../game/enemies.js';
import { dropRelic } from '../game/relics.js';
import { broadcastAll, sendRoster } from '../net/broadcast.js';

// ---------- co-op puzzle rooms ----------
// twin: two pressure plates far apart; hold both at once and a vault gate opens for good.
// gate: one plate holds a vault gate open while someone else slips in; once they are inside it stays open.
// rite: a ritual circle that only fills while two or more people stand in it, and calls waves of monsters while it does.
export const puzRoom = (R) => game.puzzles.some((z) => z.room === R);
export function carveChamber(R, iw, ih) { // a small sealed chamber off one side of a room, closed by an iron gate (tile 5); returns null if there is no room in the rock
  const { W, H, grid } = game;
  for (let tries = 0; tries < 80; tries++) {
    const side = rnd(4);
    let door, ix, iy;
    if (side === 0) { door = [R.x + R.w, R.y + 1 + rnd(R.h - 2)]; ix = door[0] + 1; iy = door[1] - rnd(ih); }
    else if (side === 1) { door = [R.x - 1, R.y + 1 + rnd(R.h - 2)]; ix = door[0] - iw; iy = door[1] - rnd(ih); }
    else if (side === 2) { door = [R.x + 1 + rnd(R.w - 2), R.y + R.h]; ix = door[0] - rnd(iw); iy = door[1] + 1; }
    else { door = [R.x + 1 + rnd(R.w - 2), R.y - 1]; ix = door[0] - rnd(iw); iy = door[1] - ih; }
    let ok = ix - 1 >= 1 && iy - 1 >= 1 && ix + iw <= W - 2 && iy + ih <= H - 2;
    for (let y = iy - 1; ok && y <= iy + ih; y++) for (let x = ix - 1; x <= ix + iw; x++) if (grid[y * W + x] !== 1) { ok = false; break; }
    if (!ok) continue;
    for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) grid[y * W + x] = 0;
    grid[door[1] * W + door[0]] = 5;
    return { door, x: ix, y: iy, w: iw, h: ih };
  }
  return null;
}
export const tc = (t) => (t + 0.5) * TILE;
export function stockChamber(ch) { // the prize sits behind the bars where everyone can see it
  const tiles = [];
  for (let y = ch.y; y < ch.y + ch.h; y++) for (let x = ch.x; x < ch.x + ch.w; x++) tiles.push([x, y]);
  for (let i = tiles.length - 1; i > 0; i--) { const j = rnd(i + 1); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  const at = () => { const t = tiles.pop(); return t ? [tc(t[0]), tc(t[1])] : [tc(ch.x), tc(ch.y)]; };
  let q = at(); dropRelic(q[0], q[1]);
  for (let i = 0; i < 3; i++) { q = at(); game.loot.push({ kind: 0, x: q[0], y: q[1], v: rr(8, 14) * game.depth }); }
  q = at(); game.loot.push({ kind: 4, x: q[0], y: q[1], v: 1 });
}
export function buildPuzzle(kind, R) {
  const z = { id: game.puzzles.length + 1, kind, room: R, done: false };
  if (kind === 'rite') {
    z.circle = { x: (R.cx + 1) * TILE, y: (R.cy + 1) * TILE, r: 72 }; z.prog = 0; z.wave = 0; z.n = 0; z.started = false;
    return z;
  }
  const ch = carveChamber(R, 3, 2);
  if (!ch) return null;
  z.ch = ch; z.gate = { tx: ch.door[0], ty: ch.door[1] }; z.open = false; z.grace = 0; z.hold = 0;
  const corners = [[R.x + 1, R.y + 1], [R.x + R.w - 2, R.y + 1], [R.x + 1, R.y + R.h - 2], [R.x + R.w - 2, R.y + R.h - 2]];
  if (kind === 'twin') {
    const diag = Math.random() < 0.5 ? [0, 3] : [1, 2];
    z.plates = diag.map((i) => ({ x: tc(corners[i][0]), y: tc(corners[i][1]), on: 0 }));
  } else {
    corners.sort((a, b) => Math.hypot(b[0] - ch.door[0], b[1] - ch.door[1]) - Math.hypot(a[0] - ch.door[0], a[1] - ch.door[1])); // as far from the gate as the room allows
    z.plates = [{ x: tc(corners[0][0]), y: tc(corners[0][1]), on: 0 }];
  }
  stockChamber(ch);
  return z;
}
export function carvePuzzles(spawnRoom, bossRoom, shopRoom) {
  const depth = game.depth, kinds = ['twin', 'gate', 'rite'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = rnd(i + 1); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  let want = Math.random() < (depth <= 1 ? 0.35 : 0.5) ? 1 : 0; // every puzzle pays a relic, so they are kept fairly rare
  if (depth >= 4 && Math.random() < 0.3) want++;
  for (let n = 0; n < want; n++) {
    const pool = game.rooms.filter((r) => r !== spawnRoom && r !== bossRoom && r !== shopRoom && !puzRoom(r) && r.w >= 6 && r.h >= 6);
    for (let i = pool.length - 1; i > 0; i--) { const j = rnd(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const R of pool) { const z = buildPuzzle(kinds[n % kinds.length], R); if (z) { game.puzzles.push(z); break; } }
  }
}
export const standing = (x, y, r) => { const o = []; for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - x, q.y - y) <= r) o.push(q); return o; };
export function setGate(z, open) {
  z.open = open; game.grid[z.gate.ty * game.W + z.gate.tx] = open ? 0 : 5;
  broadcastAll({ t: 'tiles', c: [[z.gate.tx, z.gate.ty, open ? 0 : 5]] });
}
export function solvePuzzle(z, who) {
  z.done = true;
  const uniq = [...new Set(who)];
  for (const q of uniq) q.stat.puzzles++;
  if (z.kind !== 'rite') { if (!z.open) setGate(z, true); ev({ k: 'banner', text: z.kind === 'twin' ? 'The vault gate opens!' : 'You are in: the gate stays open' }); }
  else {
    for (const e of game.enemies) if (e.rite === z.id && e.alive) { e.alive = false; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 22, c: '#b070ff' }); } // the rite's summoned foes vanish
    dropRelic(z.circle.x, z.circle.y - 6);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; game.loot.push({ kind: 0, x: z.circle.x + Math.cos(a) * 26, y: z.circle.y + Math.sin(a) * 26, v: rr(8, 14) * game.depth }); }
    game.loot.push({ kind: 4, x: z.circle.x, y: z.circle.y + 24, v: 1 });
    ev({ k: 'banner', text: 'The ritual is complete!' });
  }
  ev({ k: 'msg', text: `Puzzle solved: ${uniq.map((q) => q.name).join(', ')}` });
  sendRoster();
}
export function spawnWave(z) {
  const np = Math.max(1, players.size), n = 2 + (game.depth >> 1) + (np >> 1);
  for (let i = 0; i < n; i++) {
    let p = roomPoint(z.room);
    for (let k = 0; k < 6 && Math.hypot(p.x - z.circle.x, p.y - z.circle.y) < z.circle.r + 40; k++) p = roomPoint(z.room);
    const e = makeEnemy(pickType(game.depth), p.x, p.y, np); e.awake = true; e.rite = z.id; game.enemies.push(e);
    ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 18, c: '#b070ff' });
  }
  z.wave++;
  ev({ k: 'banner', text: `The ritual calls: wave ${z.wave} of ${RITE_WAVES}` });
}
export function updatePuzzles() {
  for (const z of game.puzzles) {
    if (z.kind === 'twin') {
      const on = z.plates.map((pl) => standing(pl.x, pl.y, PLATE_R));
      z.plates.forEach((pl, i) => { pl.on = on[i].length ? 1 : 0; });
      if (z.done) continue;
      if (on[0].length && on[1].length) { z.hold += DT; if (z.hold >= TWIN_HOLD) solvePuzzle(z, [...on[0], ...on[1]]); }
      else z.hold = Math.max(0, z.hold - DT * 1.5);
    } else if (z.kind === 'gate') {
      const pl = z.plates[0], holders = standing(pl.x, pl.y, PLATE_R);
      pl.on = holders.length ? 1 : 0;
      if (z.done) continue;
      z.grace = pl.on ? GATE_GRACE : Math.max(0, z.grace - DT);
      const gx = tc(z.gate.tx), gy = tc(z.gate.ty);
      let blocked = false; // never close the gate on someone standing in it
      for (const q of players.values()) if (q.state < 2 && Math.hypot(q.x - gx, q.y - gy) < 38) blocked = true; // (this only keeps an already-open gate open)
      for (const e of game.enemies) if (e.alive && Math.hypot(e.x - gx, e.y - gy) < 38) blocked = true;
      const want = !!(pl.on || z.grace > 0 || (z.open && blocked));
      if (want !== z.open) setGate(z, want);
      if (z.open && pl.on) {
        const ch = z.ch, inside = [...players.values()].filter((q) => q.state === 0 && q.x >= ch.x * TILE && q.x < (ch.x + ch.w) * TILE && q.y >= ch.y * TILE && q.y < (ch.y + ch.h) * TILE);
        if (inside.length) solvePuzzle(z, [...holders, ...inside]);
      }
    } else {
      const inside = standing(z.circle.x, z.circle.y, z.circle.r);
      z.n = inside.length;
      if (z.done) continue;
      if (inside.length >= RITE_MIN) { z.started = true; z.prog += (DT / RITE_NEED) * (1 + 0.5 * (inside.length - RITE_MIN)); }
      else if (z.started) z.prog = Math.max(0, z.prog - (DT / RITE_NEED) * 0.5);
      while (z.started && z.wave < RITE_WAVES && z.prog >= z.wave / RITE_WAVES) spawnWave(z);
      if (z.prog >= 1) { z.prog = 1; solvePuzzle(z, inside); }
    }
  }
}
export const r2p = (v) => Math.round(v * 100) / 100;
export function pzMsg() { // dynamic state, sent with every snapshot: [id, state 0 idle / 1 active / 2 solved, progress 0..1, plates pressed bitmask or people inside]
  return game.puzzles.map((z) => z.kind === 'twin' ? [z.id, z.done ? 2 : z.plates.some((q) => q.on) ? 1 : 0, r2p(Math.min(1, z.hold / TWIN_HOLD)), (z.plates[0].on ? 1 : 0) | (z.plates[1].on ? 2 : 0)]
    : z.kind === 'gate' ? [z.id, z.done ? 2 : z.open ? 1 : 0, z.open ? 1 : r2p(z.grace / GATE_GRACE), z.plates[0].on]
    : [z.id, z.done ? 2 : z.started ? 1 : 0, r2p(z.prog), z.n]);
}
export function puzzleDefs() { // static layout, sent with the floor
  return game.puzzles.map((z) => ({ i: z.id, k: z.kind, p: z.plates ? z.plates.map((q) => [Math.round(q.x), Math.round(q.y)]) : null, g: z.gate ? [z.gate.tx, z.gate.ty] : null, c: z.circle ? [z.circle.x, z.circle.y, z.circle.r] : null }));
}

