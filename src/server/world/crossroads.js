import { DT, TILE } from '../config.js';
import { clearDrags } from '../game/drag.js';
import { curLob, ev, game, players } from '../core/state.js';
import { hashStr, rnd, seeded } from '../core/util.js';
import { XR_HOLD, XR_R, actOf, crossroadsOptions } from '../data/biomes.js';
import { modFx } from '../data/modifiers.js';
import { sendChecks } from '../game/checks.js';
import { raidReset, sendRaiders } from '../game/raid.js';
import { shopMsg } from '../game/shop.js';
import { shrineMsg } from '../game/shrine.js';
import { broadcastAll, sendRoster } from '../net/broadcast.js';
import { pinsMsg } from '../net/session.js';
import { send } from '../net/websocket.js';
import { floorMsg, placePlayer } from './floor.js';

// ---------- the Crossroads ----------
// A small, calm hall between two biomes: no monsters, no shop. Two portals stand in alcoves at the far end, each labelled with a biome. Standing inside a
// portal's ring is a vote; once every living player is in one, a short countdown runs (it restarts if anyone moves) and the majority's biome wins (a tie is
// settled at random). The floor after it is the first of that biome. game.depth stays at the floor just cleared while the party is here.
const XW = 23, XH = 15;
export const XR_TAG = 'Step into a portal to choose the next biome. The majority decides; a tie is left to fate.';

export function startCrossroads(depth) { // (the Daily offers everyone the same two biomes)
  const day = curLob.opts.daily;
  return day ? seeded(hashStr(`${day}|x|${depth}`), () => buildCrossroads(depth)) : buildCrossroads(depth);
}
function buildCrossroads(depth) {
  const opts = crossroadsOptions(depth), g = new Uint8Array(XW * XH).fill(1);
  const carve = (x, y, w, h) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy * XW + xx] = 0; };
  carve(3, 6, 17, 7); carve(5, 3, 3, 3); carve(15, 3, 3, 3); // the hall, and one alcove for each portal
  const room = { x: 3, y: 6, w: 17, h: 7, cx: 11, cy: 9 };
  const spots = [[6.5, 4.5], [16.5, 4.5]];
  Object.assign(game, { grid: g, W: XW, H: XH, rooms: [room], depth, enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], secrets: [], hints: [], pings: [], pins: [], events: [], phase: 'play', timer: 0, msg: '' });
  game.mods = []; game.mod = modFx([]);
  game.biome = { id: 'crossroads', n: 'The Crossroads', pal: 3, tag: XR_TAG };
  game.hazards = []; game.gadgets = []; game.sanct = []; clearDrags(); game.fields.clear(); game.shrines = []; game.used = {}; game.bless = 0;
  game.stairs = null; game.shop = null; game.shopRoom = null; game.puzzles = []; game.goals = [];
  game.cross = { opts: opts.map((b, i) => ({ id: b.id, n: b.n, pal: b.pal, tag: b.tag, x: spots[i][0] * TILE, y: spots[i][1] * TILE })), votes: [0, 0], hold: 0, sig: '' };
  for (const p of players.values()) {
    placePlayer(p, false, room, true);
    p.ckCd = {}; p.ckUsed = {}; p.disc = 0; p.stealth = 0; p.sneakMul = 1; p.mantle = true; p.bombs = Math.max(p.bombs, 2);
  }
  raidReset(); broadcastAll(floorMsg()); sendRaiders(floorMsg()); // (raiders watch the Crossroads too)
  broadcastAll(pinsMsg());
  for (const p of players.values()) { send(p.client, shopMsg(p)); send(p.client, shrineMsg(p)); sendChecks(p); }
  sendRoster();
}

export function updateCrossroads() {
  const c = game.cross;
  if (!c) return;
  const alive = [...players.values()].filter((p) => p.state === 0), votes = [0, 0];
  let all = alive.length > 0;
  for (const p of alive) {
    const i = c.opts.findIndex((o) => Math.hypot(p.x - o.x, p.y - o.y) < XR_R);
    if (i < 0) all = false; else votes[i]++;
  }
  const sig = votes.join(',') + (all ? 'a' : 'n');
  if (sig !== c.sig) { c.sig = sig; c.hold = 0; } // anyone stepping in, out or across restarts the countdown
  c.votes = votes;
  if (!all) return;
  c.hold += DT;
  if (c.hold < XR_HOLD) return;
  const tie = votes[0] === votes[1], win = tie ? rnd(2) : votes[0] > votes[1] ? 0 : 1, o = c.opts[win];
  game.actBiome[actOf(game.depth + 1)] = o.id;
  if (tie && alive.length > 1) ev({ k: 'msg', text: `The party is split: fate chooses ${o.n}.` });
  ev({ k: 'banner', text: `${o.n}!` });
  game.phase = 'trans'; game.trans = 'next'; game.timer = 2; game.msg = `Entering ${o.n}...`;
}
