import { ev, game, hexMul, maxHp } from '../core/state.js';
import { r1 } from '../core/util.js';
import { POTION_CD, POTION_HEAL } from '../data/shop.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

// ---------- potions ----------
export function usePotion(p) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  if (p.state !== 0 || game.phase !== 'play') return;
  if (Date.now() < p.potT) return;
  if (p.potions <= 0) return note('You have no potions. The shopkeeper sells them, and so do some cracked walls.');
  const mh = maxHp(p);
  if (p.hp >= mh) return note('You are already at full health.');
  p.potT = Date.now() + POTION_CD * 1000;
  p.potions--;
  const add = Math.min(mh - p.hp, Math.round(mh * POTION_HEAL * hexMul(p)));
  p.hp += add;
  ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 18), txt: `Potion (${p.potions} left)`, col: '#ff7aa8' });
  sendRoster();
}

