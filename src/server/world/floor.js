import { DEBUG, TILE } from '../config.js';
import { clearDrags } from '../game/drag.js';
import { curLob, ev, game, maxHp, players } from '../core/state.js';
import { hashStr, rnd, seeded } from '../core/util.js';
import { BIOMES, biomeFor } from '../data/biomes.js';
import { BOSS, BOSS_POOLS, BOSS_TYPES } from '../data/enemies.js';
import { M, MODS, modFx, modNote, rollMods } from '../data/modifiers.js';
import { hasRelic } from '../data/relics.js';
import { sendChecks } from '../game/checks.js';
import { makeEnemy, pickType, roomPoint } from '../game/enemies.js';
import { giveStarter } from '../game/gadgets.js';
import { dropRelic } from '../game/relics.js';
import { shopMsg } from '../game/shop.js';
import { shrineMsg } from '../game/shrine.js';
import { rollRaid, sendRaiders } from '../game/raid.js';
import { broadcastAll, sendRoster } from '../net/broadcast.js';
import { pinsMsg } from '../net/session.js';
import { send } from '../net/websocket.js';
import { LAYOUTS, bfsDist, genDungeon, isBossLike } from './dungeon.js';
import { placeHazards } from './hazards.js';
import { goalCalm, goalDefs, goalLine, goalRoom, placeGoals, spawnGoalFoes } from './goals.js';
import { carvePuzzles, puzRoom, puzzleDefs } from './puzzles.js';
import { skFloor } from '../game/skirmish.js';
import { carveSecrets, pickHints, placeRocks, shapeRooms } from './secrets.js';

export function pickBossType(depth) {
  if (game.bossAt[depth] != null) return game.bossAt[depth];
  const wp = ((game.biome && BOSS_POOLS[game.biome.id]) || BOSS_TYPES.map((b) => [b, 1])).filter(([b]) => b !== game.lastBoss); // never the same boss twice running
  let pick = Math.random() * wp.reduce((a, [, w]) => a + w, 0), t = wp[wp.length - 1][0];
  for (const [b, w] of wp) { if ((pick -= w) < 0) { t = b; break; } }
  if (depth <= 1) t = BOSS;
  game.bossAt[depth] = t; game.lastBoss = t;
  return t;
}
export function startFloor(depth, fullHeal, forceMods, forceBiome) { // (in the Daily room the whole build runs on that day's seed, so everyone gets the same floor)
  const day = curLob.opts.daily;
  if (!day) return buildFloor(depth, fullHeal, forceMods, forceBiome);
  const b = forceBiome === undefined ? biomeFor(depth) : BIOMES.find((x) => x.id === forceBiome) || null;
  return seeded(hashStr(`${day}|${depth}|${b ? b.id : ''}`), () => buildFloor(depth, fullHeal, forceMods, forceBiome));
}
function buildFloor(depth, fullHeal, forceMods, forceBiome) {
  const biome = forceBiome === undefined ? biomeFor(depth) : BIOMES.find((b) => b.id === forceBiome) || null; // (forceBiome is for tests)
  const lid = biome ? biome.id : 'crypt', d = genDungeon(depth, lid);
  Object.assign(game, { grid: d.g, W: d.W, H: d.H, rooms: d.rooms, depth, enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], secrets: [], hints: [], pings: [], pins: [], events: [], phase: 'play', timer: 0, msg: '' });
  game.mods = Array.isArray(forceMods) ? forceMods.filter((id) => MODS.some((m) => m.id === id)) : rollMods(depth); game.mod = modFx(game.mods); // this floor's twists
  game.biome = biome; game.hazards = []; game.cross = null; game.gadgets = []; game.sanct = []; clearDrags();
  game.fields.clear(); game.shrines = []; game.used = {}; game.bless = 0; // the bank carries over; shrines, once-per-floor boons and blessings do not
  const np = Math.max(1, players.size);
  const spawnRoom = d.rooms[0];
  const dist = bfsDist(spawnRoom.cx, spawnRoom.cy);
  let sr = d.rooms[1], best = -1;
  for (const r of d.rooms.slice(1)) {
    const v = dist[r.cy * d.W + r.cx];
    if (v > best) { best = v; sr = r; }
  }
  game.stairs = { x: (sr.cx + 0.5) * TILE, y: (sr.y + 1.5) * TILE, open: false };
  // The shop sits in a random room each floor (never the start room or the Warden's). That room is kept calm: no monsters, rocks,
  // vault or secret door, so you can shop in peace once you find it. It is marked on the minimap when you see it.
  const shopCands = d.rooms.filter((r) => r !== spawnRoom && r !== sr);
  const shopRoom = shopCands.length ? shopCands[rnd(shopCands.length)] : spawnRoom;
  game.shopRoom = shopRoom;
  game.shop = { x: (shopRoom.x + 1.5) * TILE, y: (shopRoom.y + 1.5) * TILE, state: 0 }; // state: 0 open, 1 hostile, 2 ransacked
  game.secrets = carveSecrets(depth, spawnRoom, sr, shopRoom);
  game.puzzles = []; carvePuzzles(spawnRoom, sr, shopRoom);
  placeGoals(spawnRoom, sr, shopRoom); // objectives that vary the floor (world/goals.js)
  if (lid === 'crypt' || lid === 'mire') placeRocks(spawnRoom, sr, shopRoom); // boulders; the forge and the ossuary arrange theirs in patterns (shapeRooms)
  shapeRooms(lid, spawnRoom, sr, shopRoom);
  game.hints = pickHints(spawnRoom, shopRoom);
  for (const room of d.rooms) {
    if (room === spawnRoom || room === shopRoom || puzRoom(room) || goalCalm(room)) continue; // puzzle rooms are calm until the puzzle itself calls monsters
    if (room === sr) {
      const c = { x: (sr.cx + 0.5) * TILE, y: (sr.cy + 1.5) * TILE };
      game.enemies.push(makeEnemy(pickBossType(depth), c.x, c.y, np));
      const minions = 2 + (np >> 1);
      for (let i = 0; i < minions; i++) { const p = roomPoint(room); game.enemies.push(makeEnemy(Math.random() < 0.5 ? 1 : 2, p.x, p.y, np)); }
      continue;
    }
    const n = Math.max(1, Math.round((2 + rnd(3) + (depth >> 1) + ((np - 1) >> 1)) * M().count * LAYOUTS[lid].dens));
    for (let i = 0; i < n; i++) { const p = roomPoint(room); game.enemies.push(makeEnemy(pickType(depth), p.x, p.y, np)); }
    if (Math.random() < 0.4 * M().pick) { const p = roomPoint(room); game.loot.push({ kind: 1, x: p.x, y: p.y, v: 35 }); }
    if (Math.random() < 0.22 * M().pick) { const p = roomPoint(room); game.loot.push({ kind: 2, x: p.x, y: p.y, v: 1 }); }
  }
  // Vault: from floor 2 a normal room may hold a relic on a pedestal, guarded by extra monsters
  if (depth >= 2 && (M().vault || Math.random() < 0.5)) {
    const cands = d.rooms.filter((r) => r !== spawnRoom && r !== sr && r !== shopRoom && !puzRoom(r) && !goalRoom(r));
    const vr = cands[rnd(cands.length)];
    if (vr && dropRelic((vr.cx + 1) * TILE, (vr.cy + 1) * TILE)) { // (cx+1, cy+1) is the corner shared by the four tiles of the rock-free centre cross
      for (let i = 0; i < 3 + (np >> 1) + (M().vault ? 2 + (np >> 1) : 0); i++) { const p = roomPoint(vr); game.enemies.push(makeEnemy(pickType(depth), p.x, p.y, np)); }    }
  }
  spawnGoalFoes();
  placeHazards(spawnRoom, sr, shopRoom);
  if (M().awake) for (const e of game.enemies) if (!isBossLike(e.type)) e.awake = true; // Restless
  for (const p of players.values()) {
    p.bombs = Math.max(p.bombs, 2); placePlayer(p, fullHeal, spawnRoom);
    p.ckCd = {}; p.ckUsed = {}; p.disc = 0; p.stealth = 0; p.sneakMul = 1; // every floor is a fresh set of checks
    p.mantle = true; // Holy Mantle recharges every floor
    giveStarter(p); // an Artificer starts every floor with a free Sentry
  }
  if (DEBUG) console.log(`floor ${depth}: ${d.W}x${d.H}, ${d.rooms.length} rooms, ${game.enemies.length} enemies`);
  broadcastAll(floorMsg()); sendRaiders(floorMsg());
  broadcastAll(pinsMsg());
  if (game.goals.length) ev({ k: 'msg', text: `Floor objectives: ${goalLine().join(', ')}. Find them for a prize.` });
  rollRaid(); // will a raiding party hit this floor?
  for (const p of players.values()) { send(p.client, shopMsg(p)); send(p.client, shrineMsg(p)); sendChecks(p); compassReveal(p); }
  sendRoster();
}
export function compassReveal(p) { // Compass: the stairs and the shop show up on the map
  if (!hasRelic(p, 'compass') || !game.stairs) return;
  const c = [[Math.floor(game.stairs.x / TILE), Math.floor(game.stairs.y / TILE), 4]];
  if (game.shop) c.push([Math.floor(game.shop.x / TILE), Math.floor(game.shop.y / TILE), 3]);
  send(p.client, { t: 'reveal', c });
}

export function placePlayer(p, fullHeal, spawnRoom, noHeal) {
  const room = spawnRoom || game.rooms[0];
  const a = Math.random() * 6.283, d = 6 + Math.random() * 28;
  p.x = (room.cx + 0.5) * TILE + Math.cos(a) * d;
  p.y = (room.cy + 0.5) * TILE + Math.sin(a) * d;
  const mh = maxHp(p);
  if (fullHeal) p.hp = mh;
  else if (p.state !== 0) p.hp = Math.round(mh * 0.5);
  else if (noHeal) p.hp = Math.min(mh, p.hp); // the Crossroads is a breather, not a second top-up: the next floor heals as usual
  else p.hp = Math.min(mh, p.hp + Math.round(mh * 0.35));
  p.state = 0; p.dash = null; p.lunge = null; p.kbx = p.kby = 0; p.invuln = 2; p.cd = 0; p.cd2 = 0; p.rev = 0; p.qte = null; p.flame = null;
}

export function floorMsg() {
  const skf = game.sk ? skFloor() : undefined;
  const g = Uint8Array.from(game.grid), { W } = game;
  for (let i = 0; i < g.length; i++) if (g[i] === 3) g[i] = 1;
  for (const s of game.secrets) if (!s.open) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) g[y * W + x] = 1; // hidden from clients until bombed
  return { t: 'floor', w: game.W, h: game.H, g: Array.from(g).join(''), d: game.depth, cr: game.hints, pg: game.pings.filter((d) => game.grid[d[1] * game.W + d[0]] === 3), pz: puzzleDefs(), go: goalDefs(), ks: skf, ts: game.test ? 1 : undefined, md: modNote().map((m) => [m.id, m.n, m.d, m.col]), vs: M().vis,
    bm: game.biome ? [game.biome.id, game.biome.n, game.biome.pal, game.biome.tag] : null, hz: (game.hazards || []).map((h) => [h.k === 'mire' ? 0 : 1, Math.round(h.x), Math.round(h.y), h.r]),
    sh: game.shop ? [Math.round(game.shop.x), Math.round(game.shop.y)] : null,
    xr: game.cross ? game.cross.opts.map((o) => [o.id, o.n, o.pal, o.tag, Math.round(o.x), Math.round(o.y)]) : undefined };
}

