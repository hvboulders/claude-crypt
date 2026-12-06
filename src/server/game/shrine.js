import { ev, game, maxHp, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { SHOP_RANGE, SHRINE_ITEMS } from '../data/shop.js';
import { broadcastAll, sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

// ---------- the stone shrine ----------
export const nearShrine = (p) => game.shrines.some((s) => Math.hypot(p.x - s.x, p.y - s.y) <= SHOP_RANGE);
export function shrineLvl(it, p) { return it.kind === 'floor' ? (game.used[it.id] ? 1 : 0) : p.sh[it.id] || 0; }
export function shrinePrice(it, p) {
  const d = game.depth, np = Math.max(1, players.size);
  switch (it.id) {
    case 'skin': return 90 * (p.sh.skin + 1);
    case 'luck': return 70 * (p.sh.luck + 1);
    case 'phoenix': return 120 + 30 * d;
    case 'rubbing': return 50 + 12 * d;
    case 'bless': return 80 + 20 * d + 10 * np;
    default: return 70 + 20 * d + 10 * np; // spring
  }
}
export function shrineMsg(p, res) {
  return { t: 'shrine', bank: game.bank, items: SHRINE_ITEMS.map((it) => [it.id, shrineLvl(it, p), shrinePrice(it, p)]), near: nearShrine(p) ? 1 : 0, res: res || null };
}
export function sendShrines() { for (const q of players.values()) send(q.client, shrineMsg(q)); }
export function handleShrine(p, m) {
  const fail = (text) => send(p.client, shrineMsg(p, { ok: false, text }));
  if (game.phase !== 'play' || p.state !== 0) return fail("You can't do that right now.");
  if (!nearShrine(p)) return fail('Too far from the shrine.');
  if (m.a === 'dep' || m.a === 'wd') {
    const dep = m.a === 'dep', have = dep ? p.gold : game.bank;
    let n = m.n === 'all' ? have : typeof m.n === 'number' ? Math.floor(m.n) : NaN; // numbers only: Number([1]) or Number('0x10') would sneak through
    if (!Number.isFinite(n) || n <= 0) return fail('Choose an amount.');
    n = Math.min(n, have);
    if (n <= 0) return fail(dep ? 'You have no gold to deposit.' : 'The bank is empty.');
    if (dep) { p.gold -= n; game.bank += n; p.stat.banked += n; } else { p.gold += n; game.bank -= n; }
    ev({ k: 'msg', text: dep ? `${p.name} put ${n} gold in the group bank (${game.bank})` : `${p.name} took ${n} gold from the group bank (${game.bank} left)` });
    sendShrines(); sendRoster();
    return;
  }
  if (m.a !== 'buy') return;
  const it = SHRINE_ITEMS.find((i) => i.id === m.id);
  if (!it) return;
  if (it.kind === 'lvl' && p.sh[it.id] >= it.max) return fail(`${it.name} is already maxed out.`);
  if (it.kind === 'held' && p.sh[it.id] >= 1) return fail('You are already carrying one.');
  if (it.kind === 'floor' && game.used[it.id]) return fail('Already used on this floor.');
  const price = shrinePrice(it, p), fromBank = it.kind === 'floor' ? Math.min(game.bank, price) : 0;
  if (p.gold + fromBank < price) return fail(it.kind === 'floor' ? 'Not enough gold (the group bank counts first).' : 'Not enough gold.');
  if (it.id === 'spring' && ![...players.values()].some((q) => q.state === 0 && q.hp < maxHp(q))) return fail('Everyone is already at full health.');
  game.bank -= fromBank; p.gold -= price - fromBank;
  if (it.kind === 'floor') game.used[it.id] = 1; else p.sh[it.id] = Math.min(it.max, p.sh[it.id] + 1);
  if (it.id === 'rubbing') {
    broadcastAll({ t: 'reveal', c: [[Math.floor(game.W / 2), Math.floor(game.H / 2), Math.ceil(Math.hypot(game.W, game.H) / 2)]] });
    ev({ k: 'msg', text: `${p.name} bought a Cartographer's Rubbing: the floor is mapped.` });
  } else if (it.id === 'bless') {
    game.bless = game.depth;
    ev({ k: 'banner', text: "The Shrine's blessing: +25% damage" });
    ev({ k: 'msg', text: `${p.name} bought the Shrine's Blessing for the whole party.` });
  } else if (it.id === 'spring') {
    for (const q of players.values()) if (q.state === 0 && q.hp < maxHp(q)) { ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: maxHp(q) - q.hp, t: 2 }); q.hp = maxHp(q); }
    ev({ k: 'banner', text: 'The Mending Spring heals the party!' });
    ev({ k: 'msg', text: `${p.name} bought a Mending Spring.` });
  } else ev({ k: 'msg', text: `${p.name} bought ${it.name} at the shrine` });
  sendShrines(); sendRoster();
  send(p.client, shrineMsg(p, { ok: true, text: `Bought ${it.name}` }));
}

