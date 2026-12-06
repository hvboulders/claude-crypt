import { CLASSES, TILE } from '../config.js';
import { hasRelic } from '../data/relics.js';
import { SHRINE_BOON } from '../data/teamwork.js';

// ---------- state ----------
export const players = new Map();
let nextPid = 1;
export const allocPid = () => nextPid++;
export const game = {
  grid: null, W: 0, H: 0, depth: 0, rooms: [], stairs: null,
  enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], bossAt: {}, lastBoss: 0, secrets: [], hints: [], pings: [], pins: [], nextEid: 1, fields: new Map(),
  phase: 'play', timer: 0, trans: '', msg: '',
  level: 1, xp: 0, events: [], tickN: 0,
  runT0: Date.now(), kills: 0, bossesSlain: [], endVotes: new Set(), endVoteT: 0, kick: null, kickCool: 0, idleSent: false, emptySince: 0, dirty: false, bank: 0, shrines: [], used: {}, bless: 0, puzzles: [],
};
export const parked = new Map(); // progress of players who dropped, kept for a few minutes so a reconnect picks up where they were (keyed by the browser's token)

export const maxHp = (p) => Math.max(30, CLASSES[p.cls].hp + 12 * (game.level - 1) + 20 * p.up.hp + (hasRelic(p, 'mushroom') ? 20 : 0) - (hasRelic(p, 'cannon') ? 30 : 0));
export const dmgMult = () => 1 + 0.1 * (game.level - 1);
export const adrenaline = (p) => hasRelic(p, 'adren') && p.state === 0 && p.hp < maxHp(p) * 0.35; // Adrenaline is live while you are nearly dead
export const pdm = (p) => dmgMult() * (1 + 0.1 * p.up.dmg) * (hasRelic(p, 'mushroom') ? 1.15 : 1) * (hasRelic(p, 'cannon') ? 1.45 : 1) * (adrenaline(p) ? 1.4 : 1) * (game.bless && game.bless === game.depth ? SHRINE_BOON : 1);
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
