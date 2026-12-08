import { BAG_MAX, CLS_ARTIFICER, DT } from '../config.js';
import { ev, game, maxHp, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { bombCap, hasRelic } from '../data/relics.js';
import { POTION_MAX } from '../data/shop.js';
import { bagN } from './gadgets.js';
import { grantRelic } from './relics.js';
import { sendRoster } from '../net/broadcast.js';

export function updateLoot() {
  game.loot = game.loot.filter((l) => {
    for (const p of players.values()) {
      if (p.state !== 0) continue;
      let d = Math.hypot(p.x - l.x, p.y - l.y);
      if (d > 18 && d <= 54 && l.kind !== 3 && (l.kind !== 5 || (p.cls === CLS_ARTIFICER && bagN(p) < BAG_MAX)) && hasRelic(p, 'magnet') && (l.kind !== 2 || p.bombs < bombCap(p)) && (l.kind !== 1 || p.hp < maxHp(p)) && (l.kind !== 4 || p.potions < POTION_MAX)) { // Lodestone: pull useful pickups in
        const s = Math.min(d, 230 * DT); l.x += ((p.x - l.x) / d) * s; l.y += ((p.y - l.y) / d) * s; d = Math.hypot(p.x - l.x, p.y - l.y);
      }
      if (d > 18) continue;
      if (l.kind === 5) { // scrap: only an Artificer with room in the satchel can take it
        if (p.cls !== CLS_ARTIFICER || bagN(p) >= BAG_MAX) continue;
        p.bag[l.v]++; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+1 ${['Cog', 'Coil', 'Crystal'][l.v]} (${bagN(p)}/${BAG_MAX})`, col: ['#d9a441', '#6ec8ff', '#b88cff'][l.v] }); return false;
      }
      if (l.kind === 0) { p.gold += Math.round(l.v * (hasRelic(p, 'midas') ? 1.5 : 1) * (1 + 0.15 * p.sh.luck)); return false; }
      if (l.kind === 4) {
        if (p.potions >= POTION_MAX) continue; // belt full: leave it for someone else
        p.potions++; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+1 potion (${p.potions}/${POTION_MAX})`, col: '#ff7aa8' }); sendRoster(); return false;
      }
      if (l.kind === 2) {
        if (p.bombs >= bombCap(p)) continue;
        p.bombs = Math.min(bombCap(p), p.bombs + (l.v || 1));
        ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+${l.v || 1} bomb`, col: '#ffb15a' });
        return false;
      }
      if (l.kind === 3) { grantRelic(p, l.v); return false; }
      if (p.hp < maxHp(p)) {
        const add = Math.min(maxHp(p) - p.hp, l.v);
        p.hp += add;
        ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
        return false;
      }
    }
    return true;
  });
}

