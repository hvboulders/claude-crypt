import { BAG_MAX, BURN_TICK, CLASSES, CLS_ARTIFICER, DT, PARTY_CLASSES, PLAYER_R, PVP, SK_CP_R, SK_CP_RATE, SK_COUNTDOWN, SK_DOWN, SK_LEVEL, SK_LIMIT, SK_NAMES, SK_OVER, SK_PART_EVERY, SK_REGEN, SK_REGEN_AFTER, SK_RESPAWN, SK_SAFE, SK_TIME, TILE } from '../config.js';
import { circleHitsWall, ev, game, maxHp, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { MOD_NEUTRAL } from '../data/modifiers.js';
import { newStat } from '../data/teamwork.js';
import { frame, sendRaw } from '../net/websocket.js';
import { damagePlayer } from './combat.js';
import { giveStarter } from './gadgets.js';
import { dropProxies, addProxies } from './raid.js';
import { updateRaidThings } from './raiders.js';
import { updateArrows, updateFlasks } from './abilities.js';
import { updateBombs } from './bombs.js';
import { updateCarry, updateGadgets } from './gadgets.js';
import { updateSanct } from './classmoves.js';
import { updateDrag } from './drag.js';
import { updatePlayers } from './players.js';

// ---------- skirmish: team against team in an arena ----------
// A skirmish room has no monsters, shops or floors. Two to four teams spawn at the edges of a symmetric arena and fight, any of the twelve classes (hero or raider) on any team.
// Everyone lives in `players` with p.sk = their team; blows between teams travel through the stand-ins that raids already use (game/raid.js), and heals, songs and wards only reach a fighter's own team (game/teams.js).
// Points: a takedown is 1, and a team that holds the shrine in the middle alone earns 1 every SK_CP_RATE seconds. First to the limit wins, or the most points when the clock runs out.
export const ARENA_W = 44, ARENA_H = 44;
const WALLS = [[9, 9, 2, 2], [15, 6, 1, 3], [6, 15, 3, 1], [14, 14, 2, 2], [19, 19, 1, 1]]; // one quarter of the cover: it is mirrored into all four, so every team meets the same arena
const ROCKS = [[11, 12], [12, 11], [17, 11], [11, 17], [18, 15], [15, 18], [20, 10], [10, 20], [6, 9], [9, 6], [5, 5]];
const SPAWNS = [[4.5, 22], [ARENA_W - 4.5, 22], [22, 4.5], [22, ARENA_H - 4.5]]; // (tiles) left, right, top, bottom
export const spawnBase = (team) => [SPAWNS[team][0] * TILE, SPAWNS[team][1] * TILE];
export const cpPos = () => [(ARENA_W / 2) * TILE, (ARENA_H / 2) * TILE];

export function buildArena() {
  const W = ARENA_W, H = ARENA_H, g = new Uint8Array(W * H).fill(1);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) g[y * W + x] = 0;
  const put = (x, y, v) => { for (const [mx, my] of [[x, y], [W - 1 - x, y], [x, H - 1 - y], [W - 1 - x, H - 1 - y]]) g[my * W + mx] = v; };
  for (const [x, y, w, h] of WALLS) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, 1);
  for (const [x, y] of ROCKS) put(x, y, 2);
  const clear = (px, py, r) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y * W + x] && y > 1 && x > 1 && y < H - 2 && x < W - 2 && Math.hypot(x + 0.5 - px, y + 0.5 - py) < r) g[y * W + x] = 0; };
  for (const [sx, sy] of SPAWNS) clear(sx, sy, 3.6);
  clear(W / 2, H / 2, 2.4);
  return g;
}

const pts = (sk) => [...players.values()].filter((p) => p.sk === sk);
const counts = () => { const n = []; for (let t = 0; t < game.sk.n; t++) n.push(pts(t).length); return n; };
export const teamsActive = () => counts().filter((c) => c > 0).length;

// (re)start a skirmish room: the arena, the scores, everyone back at their base
export function skStart(n) {
  const sk = game.sk && game.sk.n === n ? game.sk : null;
  const g = buildArena();
  Object.assign(game, { grid: g, W: ARENA_W, H: ARENA_H, rooms: [{ x: 2, y: 2, w: ARENA_W - 4, h: ARENA_H - 4, cx: ARENA_W / 2 - 1, cy: ARENA_H / 2 - 1 }], depth: 1, level: SK_LEVEL, xp: 0, stairs: null, shop: null, shopRoom: null, enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], gadgets: [], sanct: [], smoke: [], snares: [], rshots: [], raid: null, secrets: [], hints: [], pings: [], pins: [], events: [], mods: [], mod: Object.assign({}, MOD_NEUTRAL, { vis: 1.25 }), biome: null, hazards: [], cross: null, puzzles: [], goals: [], shrines: [], phase: 'play', timer: 0, msg: '', kills: 0, runT0: Date.now(), emptySince: 0, dirty: false });
  game.fields.clear();
  game.sk = { n, ph: 'wait', t: 0, sc: new Array(n).fill(0), lim: SK_LIMIT[n], cpAcc: new Array(n).fill(0), cp: -1, cpC: 0, round: sk ? sk.round : 1, win: -2, res: null };
  for (const p of players.values()) skRespawn(p, true);
}
export const skReset = () => { if (game.sk) skStart(game.sk.n); };

// which team a joiner gets: the one they asked for if it is among the smallest, otherwise one of the smallest
export function skPick(want) {
  const c = counts(), min = Math.min(...c), small = c.map((v, i) => (v === min ? i : -1)).filter((i) => i >= 0);
  if (Number.isInteger(want) && want >= 0 && want < game.sk.n && c[want] === min) return want;
  return small[Math.floor(Math.random() * small.length)];
}
// the least-used class on a team (ties at random): what Autoselect picks in a skirmish
export function skAutoClass(team) {
  const n = CLASSES.map(() => 0); for (const q of pts(team)) n[q.cls]++;
  const lo = Math.min(...n), c = n.map((v, i) => (v === lo ? i : -1)).filter((i) => i >= 0);
  return c[Math.floor(Math.random() * c.length)];
}
export function skInit(p, team) { // the fields a raider class needs that a hero's setup does not give it, and a skirmish's own
  Object.assign(p, { sk: team, gold: 0, potions: 0, bombs: 0, purse: 0, cd2max: p.cd2max || 1, dmgDone: p.dmgDone || 0, kills: 0, revived: 0, downs: 0, root: 0, slow: 0, silence: 0, hex: 0, blind: 0, stun: 0, cloak: 0, skDown: 0, respT: 0, skK: 0, skD: 0, rg: 0, partT: 0, burn: null, lastHitBy: null, stat: newStat(), rs: { stolen: 0, hostages: 0, downs: 0, dmg: 0, share: 0, score: 0 } });
}
const spot = (team, id) => {
  const [bx, by] = spawnBase(team);
  for (let i = 0; i < 24; i++) { const a = id * 2.4 + i * 0.9, d = 8 + (i % 6) * 9 + Math.floor(i / 6) * 4, x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d; if (!circleHitsWall(x, y, PLAYER_R + 2)) return [x, y]; }
  return [bx, by];
};
export function skRespawn(p, round) {
  const [x, y] = spot(p.sk, p.id);
  Object.assign(p, { x, y, state: 0, hp: 1, invuln: SK_SAFE, hurt: 0, kbx: 0, kby: 0, rev: 0, downT: 0, skDown: 0, respT: 0, dash: null, lunge: null, qte: null, flame: null, bld: 0, draw: 0, fHold: 0, shielding: 0, shPress: 0, lastHitBy: null, burn: null, root: 0, slow: 0, silence: 0, hex: 0, blind: 0, stun: 0, cloak: 0, drag: 0, draggedBy: 0, carry: 0, calm: 0, wait: 0, out: 0, chainT: 0, ward: 0, abTap: 0, sTap: 0 });
  p.hp = maxHp(p); p.cd = 0; p.cd2 = 0; if (round) { p.abcd = 0; p.songCd = (p.songCd || []).map(() => 0); }
  if (p.buff) p.buff = { dmg: 0, haste: 0, guard: 0 };
  if (p.cls === CLS_ARTIFICER) { game.gadgets = game.gadgets.filter((g) => g.owner !== p); p.bag = [1, 1, 1]; giveStarter(p); }
  ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 22, c: '#ffffff' });
}

const banner = (text) => ev({ k: 'banner', text });
function startRound() {
  const sk = game.sk; sk.ph = 'fight'; sk.t = SK_TIME; sk.sc.fill(0); sk.cpAcc.fill(0); sk.res = null; sk.win = -2;
  for (const p of players.values()) { skRespawn(p, true); p.kills = 0; p.downs = 0; p.dmgDone = 0; p.skK = 0; p.skD = 0; p.revived = 0; }
  game.arrows = []; game.flasks = []; game.pools = []; game.sanct = []; game.smoke = []; game.snares = []; game.rshots = [];
  banner(`Round ${sk.round}: fight! First to ${sk.lim}`);
}
function endRound(why) {
  const sk = game.sk, top = Math.max(...sk.sc), lead = sk.sc.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
  sk.win = lead.length === 1 ? lead[0] : -1; sk.ph = 'over'; sk.t = SK_OVER;
  const rows = [...players.values()].map((p) => [p.name, p.cls, p.sk, p.skK | 0, p.skD | 0, Math.round(p.dmgDone || 0)]).sort((a, b) => b[3] - a[3] || a[4] - b[4]);
  sk.res = { t: 'skend', win: sk.win, sc: sk.sc.slice(), why, rows, round: sk.round, n: sk.n };
  const buf = frame(1, Buffer.from(JSON.stringify(sk.res)));
  for (const p of players.values()) sendRaw(p.client, buf);
  banner(sk.win < 0 ? 'Draw!' : `${SK_NAMES[sk.win]} team wins!`);
}

// who stands alone on the shrine
function controlPoint() {
  const sk = game.sk, [cx, cy] = cpPos(), here = new Set();
  for (const p of players.values()) if (p.state === 0 && Math.hypot(p.x - cx, p.y - cy) <= SK_CP_R) here.add(p.sk);
  sk.cpC = here.size > 1 ? 1 : 0; sk.cp = here.size === 1 ? [...here][0] : -1;
  if (sk.ph !== 'fight') return;
  if (sk.cp >= 0) {
    sk.cpAcc[sk.cp] += DT / SK_CP_RATE;
    if (sk.cpAcc[sk.cp] >= 1) { sk.cpAcc[sk.cp] -= 1; sk.sc[sk.cp]++; ev({ k: 'pick', x: r1(cx), y: r1(cy - 30), txt: `${SK_NAMES[sk.cp]} +1`, col: ['#ff8a8a', '#8ac0ff', '#8affa0', '#ffe27a'][sk.cp] }); }
  }
}

// downs, respawns, burns, regeneration, scrap
function fighters() {
  const sk = game.sk, fight = sk.ph === 'fight';
  for (const p of players.values()) {
    if (!fight) p.invuln = Math.max(p.invuln, 0.3); // between rounds nobody can be hurt
    if (p.burn && p.state === 0) { // set alight by a Mage's fireball or a Lancer's pool
      p.burn.t -= DT; p.burn.tk -= DT;
      if (p.burn.tk <= 0) { p.burn.tk += BURN_TICK; const o = p.burn.owner; damagePlayer(p, Math.max(1, p.burn.dmg * PVP), p.x, p.y, true, true); if (o && o !== p) p.lastHitBy = o; }
      if (p.burn.t <= 0) p.burn = null;
    } else if (p.state !== 0) p.burn = null;
    if (p.state === 1 && !p.skDown) { // just went down: the takedown is the other team's
      p.skDown = 1; p.downT = SK_DOWN; p.skD++; const k = p.lastHitBy;
      if (fight && k && k !== p && k.sk !== p.sk && players.has(k.id)) { sk.sc[k.sk]++; k.kills++; k.skK++; }
      p.lastHitBy = null; p.burn = null;
    }
    if (p.state === 0) p.skDown = 0;
    if (p.state === 2) { // out: back at the base shortly
      if (!p.respT) { p.respT = SK_RESPAWN; p.skDown = 1; ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 26, c: '#ff6b6b' }); }
      p.respT -= DT; if (p.respT <= 0) skRespawn(p, false);
    }
    if (p.state === 0) {
      if (p.calm >= SK_REGEN_AFTER && p.hp < maxHp(p)) { p.rg += maxHp(p) * SK_REGEN * DT; if (p.rg >= 1) { const a = Math.min(maxHp(p) - p.hp, Math.floor(p.rg)); p.rg -= a; p.hp += a; } } else p.rg = 0;
      if (p.cls === CLS_ARTIFICER) { p.partT += DT; if (p.partT >= SK_PART_EVERY) { p.partT = 0; if (p.bag[0] + p.bag[1] + p.bag[2] < BAG_MAX) p.bag[Math.floor(Math.random() * 3)]++; } }
    }
  }
}

export function skTick() {
  const sk = game.sk, act = teamsActive();
  if (sk.ph === 'wait') { if (act >= 2) { sk.ph = 'count'; sk.t = SK_COUNTDOWN; banner('A skirmish is about to start'); } }
  else if (sk.ph === 'count') {
    if (act < 2) sk.ph = 'wait';
    else { sk.t -= DT; if (sk.t <= 0) startRound(); }
  } else if (sk.ph === 'fight') {
    if (act < 2) { sk.ph = 'wait'; banner('The other teams have left'); }
    else { sk.t -= DT; if (Math.max(...sk.sc) >= sk.lim) endRound('limit'); else if (sk.t <= 0) endRound('time'); }
  } else if (sk.ph === 'over') {
    sk.t -= DT; if (sk.t <= 0) { sk.round++; sk.ph = act >= 2 ? 'count' : 'wait'; sk.t = SK_COUNTDOWN; sk.sc.fill(0); sk.cpAcc.fill(0); sk.res = null; sk.win = -2; for (const p of players.values()) skRespawn(p, true); }
  }
  // the fight itself: everyone acts, their blows land through the stand-ins, then the stand-ins go
  addProxies();
  updatePlayers();
  updateDrag(); updateCarry();
  updateArrows(); updateRaidThings(); updateBombs(); updateFlasks();
  updateGadgets(); updateSanct();
  dropProxies();
  fighters(); controlPoint();
}

// ---------- what clients are told ----------
export const skFloor = () => ({ n: game.sk.n, cx: cpPos()[0], cy: cpPos()[1], cr: SK_CP_R, sp: SPAWNS.slice(0, game.sk.n).map(([x, y]) => [Math.round(x * TILE), Math.round(y * TILE)]) });
export function skState(sk) { // (sk: the viewer's team) the score line, the clock, the shrine, and what is happening to the viewer's own team
  const g = game.sk, dn = [];
  for (const p of players.values()) if (p.sk === sk && p.state >= 1) dn.push([p.id, p.state, p.state === 1 ? r1(Math.max(0, p.downT)) : r1(Math.max(0, p.respT || 0))]);
  return { ph: g.ph, t: r1(Math.max(0, g.t)), sc: g.sc, lim: g.lim, cp: [g.cp, g.cpC, g.cp >= 0 ? Math.round(g.cpAcc[g.cp] * 100) / 100 : 0], rn: g.round, dn, wn: g.win };
}
