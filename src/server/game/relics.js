import { abMax, circleHitsWall, ev, game, maxHp, players } from '../core/state.js';
import { r1, rnd } from '../core/util.js';
import { RELICS, bombCap, hasRelic } from '../data/relics.js';
import { SHOP_ITEMS } from '../data/shop.js';
import { sendChecks } from './checks.js';
import { shopMsg } from './shop.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';
import { compassReveal } from '../world/floor.js';

// ---------- relic drops and pickup ----------
// A relic pedestal is loot of kind 3 whose v is an index into RELICS (or -1: nothing new is left, so it gives a free shop upgrade).
export function relicPool(withLocked) { // locked relics (the shopkeeper's stash) never come from ordinary drops
  const taken = new Set();
  for (const q of players.values()) for (const r of q.relics) taken.add(r);
  for (const l of game.loot) if (l.kind === 3 && RELICS[l.v]) taken.add(RELICS[l.v].id);
  return RELICS.map((r, i) => (taken.has(r.id) || (r.locked && !withLocked) ? -1 : i)).filter((i) => i >= 0);
}
export function placeRelic(x, y, v) {
  let px = x, py = y;
  if (circleHitsWall(px, py, 8)) { // never leave one inside a wall or rock
    outer: for (const rad of [14, 26, 40]) for (let k = 0; k < 8; k++) {
      const tx = x + Math.cos(k * 0.785) * rad, ty = y + Math.sin(k * 0.785) * rad;
      if (!circleHitsWall(tx, ty, 8)) { px = tx; py = ty; break outer; }
    }
  }
  game.loot.push({ kind: 3, x: px, y: py, v });
}
export function dropRelic(x, y) { // returns true if a real relic was placed
  const pool = relicPool();
  placeRelic(x, y, pool.length ? pool[rnd(pool.length)] : -1);
  return pool.length > 0;
}
export function dropLockedRelic(x, y, id) { // a specific relic, if nobody has it yet; returns its name or null
  const i = RELICS.findIndex((r) => r.id === id);
  if (i < 0 || !relicPool(true).includes(i)) return null;
  placeRelic(x, y, i);
  return RELICS[i].name;
}
export const lockedLeft = () => RELICS.filter((r) => r.locked && relicPool(true).includes(RELICS.indexOf(r))).map((r) => r.id); // still up for grabs from the shopkeeper
export function grantUpgrade(p) { // fallback when every relic is already owned
  const opts = SHOP_ITEMS.filter((i) => i.max && p.up[i.id] < i.max);
  if (!opts.length) { const g = 40 * game.depth; p.gold += g; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+${g} gold`, col: '#ffd34d' }); return; }
  const it = opts[rnd(opts.length)];
  p.up[it.id]++;
  if (it.id === 'hp') p.hp = Math.min(maxHp(p), p.hp + 20);
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `${it.name} +1`, col: '#d9a8ff' });
  ev({ k: 'msg', text: `${p.name} found an upgrade: ${it.name} +1!` });
  send(p.client, shopMsg(p));
}
export function grantRelic(p, idx) {
  const R = RELICS[idx];
  if (!R || hasRelic(p, R.id)) return grantUpgrade(p);
  p.relics.push(R.id);
  if (R.id === 'mushroom') p.hp = Math.min(maxHp(p), p.hp + 20);
  if (R.id === 'bag') p.bombs = Math.min(bombCap(p), p.bombs + 2);
  if (R.id === 'cannon') p.hp = Math.min(p.hp, maxHp(p));
  if (R.id === 'hourglass') p.abcd = Math.min(p.abcd, abMax(p));
  if (R.id === 'mantle') p.mantle = true;
  if (R.id === 'compass') compassReveal(p);
  ev({ k: 'relic', pid: p.id, name: p.name, rid: R.id, rn: R.name, rd: R.desc, col: R.col });
  ev({ k: 'msg', text: `${p.name} found ${R.name}: ${R.desc}` });
  sendChecks(p);
  sendRoster();
}

