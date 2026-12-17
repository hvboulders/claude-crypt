import { BOMB_CAP, CLASSES, DT, PARTY_CLASSES, PLAYER_R, TICK, TILE } from '../config.js';
import { circleHitsWall, ev, game, maxHp, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { ETYPES, SHOPKEEPER } from '../data/enemies.js';
import { MOD_NEUTRAL } from '../data/modifiers.js';
import { POTION_MAX } from '../data/shop.js';
import { send } from '../net/websocket.js';
import { broadcastState } from '../net/broadcast.js';
import { computeField } from '../world/dungeon.js';
import { updateArrows, updateFlasks } from './abilities.js';
import { updateBombs } from './bombs.js';
import { updateSanct } from './classmoves.js';
import { updateDrag } from './drag.js';
import { makeEnemy, updateEShots, updateEnemies, updateTele } from './enemies.js';
import { giveStarter, updateCarry, updateGadgets } from './gadgets.js';
import { updatePlayers } from './players.js';

// ---------- the testing room: a proving ground at the lobby name /testing ----------
// One flat yard with training dummies, no floors, loot, shop or stairs. Every hero class can be swapped to on the spot, any monster can be spawned (as a dummy that stands still, or live),
// and the tools panel can make you immune, remove cooldowns, refill bombs and potions, and set the party level, the monster depth and your upgrades. A DPS meter reads your damage.
export const TST_NAME = 'testing', TST_W = 54, TST_H = 30, TST_MAX = 8, TST_ENEMY_CAP = 40, TST_DUMMY_BACK = 3, TST_DUMMY_RESPAWN = 2, TST_DOWN = 2;
const PILLARS = [[17, 8, 2, 2], [17, 20, 2, 2], [30, 13, 2, 4], [44, 7, 2, 2], [44, 21, 2, 2]];
const ROCKS = [[36, 6], [37, 6], [36, 7], [37, 8], [38, 7], [36, 22], [37, 22], [37, 23], [38, 23], [24, 14], [24, 15]];
const START = [5, 15]; // tiles
const DUMMIES = [[0, 22, 6], [1, 22, 10], [3, 22, 14], [8, 22, 18], [10, 22, 22]]; // type, x, y (tiles): a slime, skeleton, orc, boar and blob to hit

export function buildYard() {
  const W = TST_W, H = TST_H, g = new Uint8Array(W * H).fill(1);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) g[y * W + x] = 0;
  for (const [x, y, w, h] of PILLARS) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[(y + j) * W + x + i] = 1;
  for (const [x, y] of ROCKS) g[y * W + x] = 2;
  return g;
}
export function testStart() { // (re)build the yard: dummies in a row, everyone back at the start, the dials back to their defaults
  const g = buildYard();
  Object.assign(game, { grid: g, W: TST_W, H: TST_H, rooms: [{ x: 2, y: 2, w: TST_W - 4, h: TST_H - 4, cx: START[0], cy: START[1] }], depth: 1, level: 5, xp: 0, stairs: null, shop: null, shopRoom: null, enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], gadgets: [], sanct: [], smoke: [], snares: [], rshots: [], raid: null, secrets: [], hints: [], pings: [], pins: [], events: [], mods: [], mod: Object.assign({}, MOD_NEUTRAL, { vis: 1.9 }), biome: null, hazards: [], cross: null, puzzles: [], goals: [], shrines: [], phase: 'play', timer: 0, msg: '', kills: 0, runT0: Date.now(), emptySince: 0, dirty: false });
  game.fields.clear();
  game.test = { kills: 0, dum: [] };
  for (const [type, x, y] of DUMMIES) addDummy(type, (x + 0.5) * TILE, (y + 0.5) * TILE);
  for (const p of players.values()) tstPlace(p);
}
export const tstReset = () => { if (game.test) testStart(); };
function addDummy(type, x, y) {
  const e = makeEnemy(type, x, y, 1); e.dummy = 1; e.awake = true; e.hx = x; e.hy = y; e.idle = 0; e.hp0 = e.hp;
  game.enemies.push(e); game.test.dum.push({ e, type, x, y, dead: 0 }); return e;
}
export function tstInit(p) { // the few fields the room itself keeps on a player
  Object.assign(p, { god: false, nocd: false, tw: [], tLast: p.dmgDone || 0, tPeak: 0, tTot: 0, tDown: 0, gold: 0, tstat: 0 });
}
export function tstPlace(p) {
  p.x = (START[0] + 0.5) * TILE + (Math.random() - 0.5) * 30; p.y = (START[1] + 0.5) * TILE + (Math.random() - 0.5) * 60;
  p.state = 0; p.hp = maxHp(p); p.invuln = 1; p.dash = null; p.lunge = null; p.kbx = p.kby = 0; p.rev = 0; p.qte = null; p.flame = null; p.cd = 0; p.cd2 = 0; p.abcd = 0; p.tDown = 0;
  if (circleHitsWall(p.x, p.y, PLAYER_R)) { p.x = (START[0] + 0.5) * TILE; p.y = (START[1] + 0.5) * TILE; }
}

// ---------- the tools (messages from the panel: { t: 'tst', a: action, ... }) ----------
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
export function spawnFoes(p, type, n, dummy) { // a few paces in front of the player, fanned out
  const T = ETYPES[type]; if (!T || type === SHOPKEEPER) return 0;
  let made = 0;
  for (let i = 0; i < n && game.enemies.filter((e) => e.alive).length < TST_ENEMY_CAP; i++) {
    let x = 0, y = 0, ok = false;
    for (let k = 0; k < 40 && !ok; k++) {
      const a = p.a + (Math.random() - 0.5) * (0.5 + n * 0.12) + (k > 20 ? (Math.random() - 0.5) * 6 : 0), d = 90 + Math.random() * 60 + k * 4;
      x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d; ok = !circleHitsWall(x, y, T.r + 3);
    }
    if (!ok) { x = p.x; y = p.y; }
    const e = dummy ? addDummy(type, x, y) : makeEnemy(type, x, y, Math.max(1, players.size));
    if (!dummy) { e.awake = true; game.enemies.push(e); }
    made++;
  }
  return made;
}
function setClass(p, cls) {
  p.cls = cls;
  Object.assign(p, { cd: 0, cd2: 0, abcd: 0, hurt: 0, invuln: 1, state: 0, qte: null, flame: null, dash: null, lunge: null, stealth: 0, sneakMul: 1, elem: 0, chainT: 0, shielding: false, notes: [], noteLock: 0, buff: { dmg: 0, haste: 0, guard: 0 }, ward: 0, bld: null, bag: [2, 2, 2], mantle: true });
  game.gadgets = game.gadgets.filter((g) => g.owner !== p); game.sanct = game.sanct.filter((s) => s.owner !== p);
  p.hp = maxHp(p); giveStarter(p);
  ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 26, c: CLASSES[cls].col || '#ffffff' });
}
export function handleTest(p, m) {
  const T = game.test; if (!T) return;
  switch (m.a) {
    case 'cls': { const c = num(m.v, 0, PARTY_CLASSES - 1, p.cls); if (c !== p.cls) { setClass(p, c); ev({ k: 'msg', text: `${p.name} switched to ${CLASSES[c].name}` }); } break; }
    case 'spawn': spawnFoes(p, num(m.type, 0, ETYPES.length - 1, 0), num(m.n, 1, 10, 1), !!m.dum); break;
    case 'clear': for (const e of game.enemies) e.alive = false; T.dum = []; game.eshots = []; game.tele = []; break; // (everything, dummies too; "Reset yard" brings the row back)
    case 'yard': { const keep = [...players.values()].map((q) => [q, q.x, q.y]); testStart(); for (const [q, x, y] of keep) { q.x = x; q.y = y; } break; } // fresh dummies and a clean slate, but you stay where you are
    case 'heal': for (const q of players.values()) { q.hp = maxHp(q); q.state = 0; q.cd = q.cd2 = q.abcd = 0; q.bombCd = 0; if (q.songCd) q.songCd = q.songCd.map(() => 0); } break;
    case 'god': p.god = !!m.on; if (!p.god) p.invuln = 0; break;
    case 'nocd': p.nocd = !!m.on; break;
    case 'level': game.level = num(m.v, 1, 20, game.level); for (const q of players.values()) q.hp = maxHp(q); break;
    case 'depth': game.depth = num(m.v, 1, 12, game.depth); break; // monsters scale with the depth: this changes the ones you spawn from now on
    case 'ups': { const v = num(m.v, 0, 6, 0); p.up = { dmg: v, hp: v, spd: Math.min(v, 3), atk: v, ab: v }; p.hp = Math.min(maxHp(p), p.hp + 1); break; }
    case 'meter': p.tw = []; p.tPeak = 0; p.tTot = 0; p.tLast = p.dmgDone; break;
    case 'tp': { const x = Number(m.x), y = Number(m.y); if (Number.isFinite(x) && Number.isFinite(y) && !circleHitsWall(x, y, PLAYER_R)) { p.x = Math.max(0, Math.min(game.W * TILE, x)); p.y = Math.max(0, Math.min(game.H * TILE, y)); } break; }
    case 'start': tstPlace(p); break;
  }
}

// ---------- the tick ----------
export function tstTick() {
  const T = game.test;
  if (game.tickN % 6 === 0 || !game.fields.size) for (const p of players.values()) if (p.state === 0) computeField(p);
  updatePlayers(); updateDrag(); updateCarry(); updateArrows(); updateEShots(); updateBombs(); updateFlasks(); updateGadgets(); updateSanct();
  updateEnemies();
  for (const e of game.enemies) if (e.mark && (e.mark.t -= DT) <= 0) e.mark = null;
  updateTele();
  game.loot.length = 0; // (nothing to pick up in here)
  // dummies: heal up when left alone, and come back a moment after they fall
  for (const d of T.dum) {
    if (d.e.alive) { d.e.idle += DT; if (d.e.hp < d.e.maxhp && d.e.idle > TST_DUMMY_BACK) { d.e.hp = d.e.maxhp; ev({ k: 'ring', x: r1(d.e.x), y: r1(d.e.y), r: 14, c: '#8be36a' }); } continue; }
    d.dead += DT; if (d.dead >= TST_DUMMY_RESPAWN) { const e = makeEnemy(d.type, d.x, d.y, 1); e.dummy = 1; e.awake = true; e.hx = d.x; e.hy = d.y; e.idle = 0; game.enemies.push(e); d.e = e; d.dead = 0; ev({ k: 'ring', x: r1(d.x), y: r1(d.y), r: 18, c: '#cfd3e0' }); }
  }
  const sec = game.tickN % TICK === 0, now = game.tickN;
  for (const p of players.values()) {
    if (p.state !== 0) { // down: back on your feet at the start after a moment
      p.tDown += DT; if (p.tDown >= TST_DOWN) tstPlace(p);
    }
    if (p.god) { p.invuln = Math.max(p.invuln, 2); if (p.state === 0 && p.hp < maxHp(p)) p.hp = maxHp(p); }
    if (p.nocd) { p.cd = 0; p.cd2 = 0; p.abcd = 0; p.bombCd = 0; if (p.songCd) for (let i = 0; i < p.songCd.length; i++) p.songCd[i] = 0; }
    if (sec) { p.bombs = Math.max(p.bombs, BOMB_CAP); p.potions = Math.max(p.potions, POTION_MAX); if (p.bag) for (let i = 0; i < 3; i++) p.bag[i] = Math.max(p.bag[i], 2); }
    // the DPS meter: damage dealt over the last five seconds
    const dd = (p.dmgDone || 0) - p.tLast; p.tLast = p.dmgDone || 0;
    if (dd > 0) { p.tw.push([now, dd]); p.tTot += dd; }
    while (p.tw.length && now - p.tw[0][0] > TICK * 5) p.tw.shift();
    if (now % 10 === 0) {
      const first = p.tw.length ? p.tw[0][0] : now, span = Math.max(1, Math.min(5, (now - first) / TICK)), sum = p.tw.reduce((a, w) => a + w[1], 0), dps = p.tw.length ? sum / span : 0;
      if (dps > p.tPeak) p.tPeak = dps;
      send(p.client, { t: 'tstat', dps: Math.round(dps), peak: Math.round(p.tPeak), tot: Math.round(p.tTot), god: p.god ? 1 : 0, nocd: p.nocd ? 1 : 0, lv: game.level, dp: game.depth, up: p.up.dmg | 0, n: game.enemies.filter((e) => e.alive).length });
    }
  }
}
