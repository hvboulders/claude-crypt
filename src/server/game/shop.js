import { ev, game, maxHp } from '../core/state.js';
import { M } from '../data/modifiers.js';
import { bombCap, hasRelic } from '../data/relics.js';
import { POTION_MAX, SHOP_ITEMS, SHOP_RANGE } from '../data/shop.js';
import { lockedLeft } from './relics.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

// ---------- shop logic ----------
export const itemPrice = (it, p) => {
  const base = it.id === 'potion' ? 20 + 8 * game.depth : it.id === 'bombs' ? 15 + 3 * game.depth : it.base * (p.up[it.id] + 1);
  return Math.max(1, Math.round(base * (1 - (p.disc || 0)) * (hasRelic(p, 'sale') ? 0.75 : 1) * M().shop)); // p.disc: +0.25 = 25% off, -0.2 = 20% surcharge
};
export function shopMsg(p, res) {
  return { t: 'shop', items: SHOP_ITEMS.map((it) => [it.id, it.id === 'potion' ? p.potions : p.up[it.id] || 0, itemPrice(it, p)]), res: res || null, lk: lockedLeft() };
}
export function handleBuy(p, id) {
  const it = SHOP_ITEMS.find((i) => i.id === id);
  if (!it) return;
  const fail = (text) => send(p.client, shopMsg(p, { ok: false, text }));
  const sh = game.shop;
  if (game.phase !== 'play' || p.state !== 0) return fail("You can't shop right now.");
  if (sh && sh.state === 1) return fail('The shopkeeper is busy trying to kill you!');
  if (sh && sh.state === 2) return fail('The stall has been ransacked.');
  if (!sh || Math.hypot(p.x - sh.x, p.y - sh.y) > SHOP_RANGE) return fail('Too far from the shopkeeper.');
  if (it.id !== 'potion' && it.max && p.up[it.id] >= it.max) return fail(`${it.name} is already maxed out.`);
  if (it.id === 'bombs' && p.bombs >= bombCap(p)) return fail('You cannot carry any more bombs.');
  if (it.id === 'potion' && p.potions >= POTION_MAX) return fail(`Your potion belt is full (${POTION_MAX}/${POTION_MAX}).`);
  const price = itemPrice(it, p);
  if (p.gold < price) return fail('Not enough gold.');
  if (it.id === 'potion') {
    p.potions++;
  } else if (it.id === 'bombs') {
    p.bombs = Math.min(bombCap(p), p.bombs + 3);
  } else {
    p.up[it.id]++;
    if (it.id === 'hp') p.hp = Math.min(maxHp(p), p.hp + 20);
  }
  p.gold -= price;
  ev({ k: 'msg', text: `${p.name} bought ${it.name}` });
  send(p.client, shopMsg(p, { ok: true, text: `Bought ${it.name}` }));
  sendRoster();
}

