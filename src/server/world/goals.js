import { BOUNTY_DMG, BOUNTY_HP, CAPTIVE_FREE, CAPTIVE_R, DT, GOAL_MAX, GOAL_MIN_DEPTH, GOAL_ODDS, HOARD_OPEN, HOARD_R, HOARD_TIME, HOARD_WAVE, SHARD_N, SHARD_R, TILE } from '../config.js';
import { ev, game, hexMul, maxHp, players } from '../core/state.js';
import { r1, rnd, rr } from '../core/util.js';
import { makeEnemy, pickType, roomPoint } from '../game/enemies.js';
import { dropRelic } from '../game/relics.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';
import { puzRoom } from './puzzles.js';

// ---------- room goals ----------
// Most rooms are "clear it and move on". From floor 2 a floor may also carry one or two goals that ask something different of the party. None of them can
// end a run: failing to do one only costs the prize.
//   hoard   a chest in a calm room. Open it (stand by it) and the hoard fights back in waves for 40 s. Survive for a relic; a flawless defence pays a second one.
//   captive a prisoner in a cage, guarded. Hold beside the cage to free them: the guards return, but the captive shows you the stairs and the shop and pays a reward.
//   shards  three shards lie in three different rooms. Pick them all up for a relic.
//   bounty  a marked champion (a much tougher monster) stands in a guarded room. Slay it for a relic.
export const GOAL_NAMES = { hoard: 'Cursed hoard', captive: 'Captive', shards: 'Shard hunt', bounty: 'Bounty' };
export const goalRoom = (R) => game.goals.some((g) => g.room === R || (g.rooms && g.rooms.includes(R)));
export const goalCalm = (R) => game.goals.some((g) => g.kind === 'hoard' && g.room === R); // the hoard's room has no monsters until the chest is opened
const centre = (R) => [(R.cx + 1) * TILE, (R.cy + 1) * TILE]; // the rock-free centre of a room (the same spot the vault pedestal uses)
export function placeGoals(spawnRoom, bossRoom, shopRoom) {
  game.goals = [];
  const depth = game.depth;
  if (depth < GOAL_MIN_DEPTH) return;
  let want = Math.random() < GOAL_ODDS ? 1 : 0;
  if (depth >= 4 && Math.random() < 0.45) want++;
  want = Math.min(want, GOAL_MAX);
  const kinds = ['hoard', 'captive', 'shards', 'bounty'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = rnd(i + 1); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  for (let n = 0; n < want; n++) {
    const kind = kinds[n];
    const pool = () => { const a = game.rooms.filter((r) => r !== spawnRoom && r !== bossRoom && r !== shopRoom && !puzRoom(r) && !goalRoom(r) && r.w >= 5 && r.h >= 5); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const cands = pool();
    const g = { id: game.goals.length + 1, kind, st: 0, prog: 0, t: 0, wt: 0, wave: 0, flawless: true, n: 0 };
    if (kind === 'shards') {
      if (cands.length < SHARD_N) continue;
      g.rooms = cands.slice(0, SHARD_N); g.pts = g.rooms.map((R) => { const [x, y] = centre(R); return { x, y, got: 0 }; });
      const c = centre(g.rooms[0]); g.x = c[0]; g.y = c[1];
    } else {
      if (!cands.length) continue;
      g.room = cands[0]; [g.x, g.y] = centre(g.room);
    }
    game.goals.push(g);
  }
}
export function spawnGoalFoes() { // after the floor's ordinary monsters are in: the bounty's champion
  for (const g of game.goals) {
    if (g.kind !== 'bounty') continue;
    const np = Math.max(1, players.size), e = makeEnemy(pickType(game.depth + 1), g.x, g.y, np);
    e.hp = e.maxhp = Math.round(e.maxhp * BOUNTY_HP); e.dmg = Math.round(e.dmg * BOUNTY_DMG); e.champ = g.id; g.e = e;
    game.enemies.push(e);
  }
}
const heroesNear = (x, y, r) => { const o = []; for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - x, q.y - y) <= r) o.push(q); return o; };
function wave(g, n, at) { // monsters pour out of the room's edges, already awake and tagged so the goal can clear them away
  const np = Math.max(1, players.size);
  for (let i = 0; i < n; i++) {
    let p = roomPoint(g.room);
    for (let k = 0; k < 6 && Math.hypot(p.x - g.x, p.y - g.y) < 70; k++) p = roomPoint(g.room);
    const e = makeEnemy(pickType(game.depth), p.x, p.y, np); e.awake = true; e.goal = g.id; game.enemies.push(e);
    ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 18, c: at || '#ffb15a' });
  }
}
const pile = (x, y, n, each) => { for (let i = 0; i < n; i++) { const a = i * (6.283 / n) + 0.4; game.loot.push({ kind: 0, x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 26, v: each }); } };
function finish(g, who) {
  g.st = 2; g.prog = 1;
  for (const q of new Set(who || [])) q.stat.goals++;
  sendRoster();
}
export function updateGoals() {
  for (const g of game.goals) {
    if (g.st === 2) continue;
    if (g.kind === 'hoard') {
      if (g.st === 0) {
        const near = heroesNear(g.x, g.y, HOARD_R);
        g.prog = near.length ? Math.min(1, g.prog + DT / HOARD_OPEN) : Math.max(0, g.prog - DT);
        if (g.prog >= 1) {
          g.st = 1; g.t = HOARD_TIME; g.wt = 0; g.who = near;
          ev({ k: 'banner', text: `The hoard fights back! Survive ${HOARD_TIME} seconds` }); ev({ k: 'ring', x: r1(g.x), y: r1(g.y), r: 60, c: '#ffd34d' });
        }
      } else {
        g.t -= DT; g.wt -= DT;
        for (const q of players.values()) { if (q.state !== 0) g.flawless = false; if (Math.hypot(q.x - g.x, q.y - g.y) < 400 && q.state === 0 && !g.who.includes(q)) g.who.push(q); }
        if (g.wt <= 0 && g.t > 2) { wave(g, 2 + (game.depth >> 1) + (Math.max(1, players.size) >> 1) + (g.wave > 2 ? 1 : 0), '#ffb15a'); g.wave++; g.wt = HOARD_WAVE; }
        if (g.t <= 0) {
          for (const e of game.enemies) if (e.goal === g.id && e.alive) { e.alive = false; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 22, c: '#ffd34d' }); }
          dropRelic(g.x, g.y - 8); pile(g.x, g.y, 5, rr(9, 14) * game.depth);
          if (g.flawless) { dropRelic(g.x + 18, g.y + 18); game.loot.push({ kind: 4, x: g.x, y: g.y + 28, v: 1 }); ev({ k: 'banner', text: 'Flawless! The hoard pays out twice' }); }
          else ev({ k: 'banner', text: 'The hoard is yours!' });
          finish(g, g.who);
        }
      }
    } else if (g.kind === 'captive') {
      const near = heroesNear(g.x, g.y, CAPTIVE_R);
      g.prog = near.length ? Math.min(1, g.prog + DT / CAPTIVE_FREE) : Math.max(0, g.prog - DT * 0.6);
      if (g.prog >= 1) {
        wave(g, 3 + (game.depth >> 1) + (Math.max(1, players.size) >> 1), '#ff6b6b'); // the guards come back
        pile(g.x, g.y, 5, rr(10, 16) * game.depth);
        let k = 0;
        for (const q of players.values()) {
          if (q.state === 0) q.hp = Math.min(maxHp(q), q.hp + Math.round(maxHp(q) * 0.3 * hexMul(q)));
          game.loot.push({ kind: 4, x: g.x - 30 + (k++ % 4) * 20, y: g.y + 34, v: 1 }); // a potion each (the belt may be full: someone else can take it)
        }
        const c = []; if (game.stairs) c.push([Math.floor(game.stairs.x / TILE), Math.floor(game.stairs.y / TILE), 4]); if (game.shop) c.push([Math.floor(game.shop.x / TILE), Math.floor(game.shop.y / TILE), 3]);
        if (c.length) for (const q of players.values()) send(q.client, { t: 'reveal', c });
        ev({ k: 'banner', text: 'The captive is free, and shows you the way!' }); ev({ k: 'msg', text: 'The captive shows you where the stairs and the shop are. Their guards are coming back!' });
        finish(g, near);
      }
    } else if (g.kind === 'shards') {
      for (const s of g.pts) {
        if (s.got) continue;
        const near = heroesNear(s.x, s.y, SHARD_R);
        if (!near.length) continue;
        s.got = 1; g.n++; g.prog = g.n / SHARD_N; g.who = (g.who || []).concat(near);
        ev({ k: 'pick', x: r1(s.x), y: r1(s.y - 10), txt: `Shard ${g.n}/${SHARD_N}`, col: '#7fe0ff' }); ev({ k: 'ring', x: r1(s.x), y: r1(s.y), r: 40, c: '#7fe0ff' });
        if (g.n >= SHARD_N) { dropRelic(s.x, s.y - 8); pile(s.x, s.y, 4, rr(9, 14) * game.depth); ev({ k: 'banner', text: 'The shards are whole: a relic appears!' }); finish(g, g.who); }
        else ev({ k: 'banner', text: `Shard found: ${g.n} of ${SHARD_N}` });
      }
    } else if (g.kind === 'bounty') {
      const e = g.e;
      if (e && e.alive) { g.st = e.awake ? 1 : 0; continue; }
      const x = e ? e.x : g.x, y = e ? e.y : g.y;
      dropRelic(x, y - 6); pile(x, y, 4, rr(10, 15) * game.depth);
      ev({ k: 'banner', text: 'The champion is slain! A relic falls from the body' });
      finish(g, [...players.values()].filter((q) => q.state === 0));
    }
  }
}
// What the client needs. Static, with the floor: [id, kind, x, y, [shard points]]. Live, with every snapshot: [id, state 0 idle / 1 active / 2 done, progress 0..1, a, b]
export function goalDefs() { return game.goals.map((g) => ({ i: g.id, k: g.kind, x: Math.round(g.x), y: Math.round(g.y), s: g.pts ? g.pts.map((s) => [Math.round(s.x), Math.round(s.y)]) : null })); }
const r2 = (v) => Math.round(v * 100) / 100;
export function glMsg() {
  return game.goals.map((g) => g.kind === 'hoard' ? [g.id, g.st, g.st === 1 ? r2(Math.max(0, g.t) / HOARD_TIME) : r2(g.prog), g.flawless ? 1 : 0]
    : g.kind === 'shards' ? [g.id, g.st, r2(g.prog), g.pts.reduce((m, s, i) => m | (s.got << i), 0)]
    : g.kind === 'bounty' ? [g.id, g.st, g.st === 2 ? 1 : 0, g.e ? g.e.id : 0]
    : [g.id, g.st, r2(g.prog), 0]);
}
export const goalLine = () => game.goals.map((g) => GOAL_NAMES[g.kind]);
