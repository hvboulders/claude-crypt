import { DT } from '../config.js';
import { circleHitsWall, ev, game, players } from '../core/state.js';
import { r1, rnd } from '../core/util.js';
import { HZ, mireDmg, ventDmg } from '../data/biomes.js';
import { damagePlayer } from '../game/combat.js';
import { roomPoint } from '../game/enemies.js';
import { goalRoom } from './goals.js';
import { puzRoom } from './puzzles.js';

export function ventState(h) { // [0 idle | 1 warning | 2 burst, progress through that stage 0..1]
  const c = HZ.vent.cycle, t = (game.tickN * DT + h.ph) % c, w0 = c - HZ.vent.warn - HZ.vent.burst, b0 = c - HZ.vent.burst;
  return t < w0 ? [0, t / w0] : t < b0 ? [1, (t - w0) / HZ.vent.warn] : [2, (t - b0) / HZ.vent.burst];
}
export function placeHazards(spawnRoom, bossRoom, shopRoom) { // only in ordinary rooms: never the start room, the Warden's, the shop or a puzzle room
  game.hazards = [];
  const kind = game.biome && game.biome.hz; if (!kind) return;
  const r = HZ[kind].r;
  for (const room of game.rooms) {
    if (room === spawnRoom || room === bossRoom || room === shopRoom || puzRoom(room) || goalRoom(room)) continue;
    const n = kind === 'mire' ? 1 + rnd(3) : rnd(3);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 14; tries++) {
        const p = roomPoint(room);
        if (circleHitsWall(p.x, p.y, r + 6)) continue;
        if (game.hazards.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < r * 2 + 10)) continue;
        if (game.loot.some((l) => l.kind === 3 && Math.hypot(l.x - p.x, l.y - p.y) < r + 40)) continue; // keep the vault pedestal clear
        game.hazards.push({ k: kind, x: p.x, y: p.y, r, ph: Math.random() * HZ.vent.cycle, hit: new Set(), st: 0 });
        break;
      }
    }
  }
}
export function updateHazards() {
  const hz = game.hazards || [];
  if (!hz.length) { for (const p of players.values()) { p.inMire = false; p.mireT = 0; } return; }
  for (const p of players.values()) {
    p.inMire = false;
    if (p.state === 0) for (const h of hz) if (h.k === 'mire' && Math.hypot(p.x - h.x, p.y - h.y) <= h.r) { p.inMire = true; break; }
    if (p.inMire) { p.mireT = (p.mireT || 0) + DT; if (p.mireT >= HZ.mire.tick) { p.mireT -= HZ.mire.tick; damagePlayer(p, mireDmg(), p.x, p.y, false, true); } }
    else p.mireT = Math.max(0, (p.mireT || 0) - DT);
  }
  for (const h of hz) {
    if (h.k !== 'vent') continue;
    const [st] = ventState(h);
    if (st === 2 && h.st !== 2) { h.hit = new Set(); ev({ k: 'ring', x: r1(h.x), y: r1(h.y), r: h.r, c: '#ff8a2a' }); }
    h.st = st;
    if (st !== 2) continue;
    for (const p of players.values()) if (p.state === 0 && !h.hit.has(p.id) && Math.hypot(p.x - h.x, p.y - h.y) <= h.r) { h.hit.add(p.id); damagePlayer(p, ventDmg(), h.x, h.y, false); }
  }
}

