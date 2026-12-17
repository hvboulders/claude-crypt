import { CLASSES, SONG_DMG, SONG_HASTE, TICK, TILE, envNum } from '../config.js';
import { hasRelic } from '../data/relics.js';
import { SHRINE_BOON } from '../data/teamwork.js';
import { tick } from '../game/tick.js';
import { housekeeping } from '../social/housekeeping.js';
import { startFloor } from '../world/floor.js';
import { skStart } from '../game/skirmish.js';
import { testStart } from '../game/testing.js';

// ---------- state ----------
export let players = new Map();
export let raiders = new Map(); // the raiding party of this room (see game/raid.js): a second team, kept apart from `players` so every party rule (wipe, stairs, shops, buffs) stays the party's own
let nextPid = 1;
export const allocPid = () => nextPid++;
export const newGame = () => ({
  test: null, grid: null, W: 0, H: 0, depth: 0, rooms: [], stairs: null,
  enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], bossAt: {}, lastBoss: 0, actBiome: {}, cross: null, gadgets: [], sanct: [], smoke: [], snares: [], rshots: [], raid: null, raidFloor: 0, goals: [], sk: null, secrets: [], hints: [], pings: [], pins: [], nextEid: 1, fields: new Map(),
  phase: 'play', timer: 0, trans: '', msg: '',
  level: 1, xp: 0, events: [], tickN: 0,
  runT0: Date.now(), kills: 0, bossesSlain: [], endVotes: new Set(), endVoteT: 0, kick: null, kickCool: 0, idleSent: false, emptySince: 0, dirty: false, bank: 0, shrines: [], used: {}, bless: 0, puzzles: [],
});
export let game = newGame();
export let parked = new Map(); // progress of players who dropped, kept for a few minutes so a reconnect picks up where they were (keyed by the browser's token)

// ---------- rooms: several separate parties on one server ----------
// Each room has its own world (`game`), players and parked progress. All the game code works on the shared names game / players / parked,
// and enter(room) points those names at one room. Everything is synchronous, so a room is entered before its tick, message or disconnect is handled.
export const MAX_ROOMS = Math.max(1, Math.min(8, envNum('MAX_ROOMS', 3))), ROOM_IDLE_MS = Math.max(0.5, envNum('ROOM_IDLE_MINUTES', 5)) * 60000;
export const lobbies = new Map(); // id -> { id, name, perm, game, players, raiders, parked, busyT, opts: { raids } }
export const defaultOpts = () => ({ raids: true, daily: '', skirmish: 0, testing: false });
export let curLob = { id: 'main', name: 'Main', perm: true, game, players, raiders, parked, busyT: Date.now(), opts: defaultOpts() };
lobbies.set('main', curLob);
export function enter(lob) { curLob = lob; game = lob.game; players = lob.players; raiders = lob.raiders; parked = lob.parked; }
export const roomSlug = (n) => String(n == null ? '' : n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
export const cleanRoomName = (n) => String(n == null ? '' : n).replace(/[^\w \-.!?]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
export function makeLobby(name, id, opts) {
  const lob = { id, name, perm: false, game: newGame(), players: new Map(), raiders: new Map(), parked: new Map(), busyT: Date.now(), opts: Object.assign(defaultOpts(), opts || {}) };
  lobbies.set(id, lob); enter(lob);
  if (lob.opts.testing) testStart(); else if (lob.opts.skirmish) skStart(lob.opts.skirmish); else startFloor(1, true); // (a skirmish room is an arena, not a dungeon)
  console.log(`room opened: ${name} (${lobbies.size}/${MAX_ROOMS})`);
  return lob;
}
export function tickLobbies() {
  for (const lob of [...lobbies.values()]) {
    enter(lob);
    try {
      if (!players.size && game.phase === 'play') { game.tickN++; if (game.tickN % TICK === 0) housekeeping(); } // nobody here: no simulation, just the once-a-second chores
      else tick();
    } catch (err) { console.error('tick error:', err); }
    if (players.size) lob.busyT = Date.now();
    else if (!lob.perm && Date.now() - lob.busyT > ROOM_IDLE_MS) { lobbies.delete(lob.id); console.log(`room closed: ${lob.name} (empty)`); }
  }
}

export const maxHp = (p) => Math.max(30, CLASSES[p.cls].hp + 12 * (game.level - 1) + 20 * p.up.hp + (hasRelic(p, 'mushroom') ? 20 : 0) - (hasRelic(p, 'cannon') ? 30 : 0));
export const dmgMult = () => 1 + 0.1 * (game.level - 1);
export const adrenaline = (p) => hasRelic(p, 'adren') && p.state === 0 && p.hp < maxHp(p) * 0.35; // Adrenaline is live while you are nearly dead
export const pdm = (p) => (p.buff && p.buff.dmg > 0 ? SONG_DMG : 1) * dmgMult() * (1 + 0.1 * p.up.dmg) * (hasRelic(p, 'mushroom') ? 1.15 : 1) * (hasRelic(p, 'cannon') ? 1.45 : 1) * (adrenaline(p) ? 1.4 : 1) * (game.bless && game.bless === game.depth ? SHRINE_BOON : 1);
export const hexMul = (p) => (p.hex > 0 ? 0.5 : 1); // a Hexer's Hex halves the healing you receive
export const hasteMul = (p) => (p.buff && p.buff.haste > 0 ? 1 / SONG_HASTE : 1); // the Bard's Quickstep: attacks come faster
export const abMax = (p) => CLASSES[p.cls].abcd * Math.pow(0.88, p.up.ab) * (hasRelic(p, 'hourglass') ? 0.7 : 1);
export const xpNext = () => Math.round(30 * Math.pow(game.level, 1.4) + 20);

export function isWallTile(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= game.W || ty >= game.H) return true;
  return game.grid[ty * game.W + tx] !== 0; // walls, rocks and cracked walls all block movement and arrows
}
export function wallAt(x, y) { return isWallTile(Math.floor(x / TILE), Math.floor(y / TILE)); }
export function isOpaque(tx, ty) { // blocks sight: walls and cracked walls, but not rocks
  if (tx < 0 || ty < 0 || tx >= game.W || ty >= game.H) return true;
  const v = game.grid[ty * game.W + tx];
  return v === 1 || v === 3;
}
export function circleHitsWall(x, y, r) {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isWallTile(tx, ty)) continue;
      const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
      const cy = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}
export function moveCircle(o, dx, dy, r) {
  if (!circleHitsWall(o.x + dx, o.y, r)) o.x += dx;
  if (!circleHitsWall(o.x, o.y + dy, r)) o.y += dy;
}
export function los(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const n = Math.ceil(Math.hypot(dx, dy) / 6);
  for (let i = 1; i < n; i++) if (isOpaque(Math.floor((x0 + (dx * i) / n) / TILE), Math.floor((y0 + (dy * i) / n) / TILE))) return false;
  return true;
}
export const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
export const ev = (e) => game.events.push(e);
