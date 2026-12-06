import { CLASS_STATS, TILE } from '../config.js';
import { ev, game, maxHp, players } from '../core/state.js';
import { r1, rnd, rr } from '../core/util.js';
import { CHECKS } from '../data/checks.js';
import { SHOPKEEPER } from '../data/enemies.js';
import { hasRelic } from '../data/relics.js';
import { POTION_MAX, SHOP_RANGE } from '../data/shop.js';
import { wake } from './combat.js';
import { makeEnemy } from './enemies.js';
import { shopMsg } from './shop.js';
import { broadcastAll, sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

export const profBonus = () => 2 + Math.floor((game.level - 1) / 3);
export const checkBonus = (p, c) => { const S = CLASS_STATS[p.cls]; return Math.max(...c.ab.map((a) => S[a])) + (hasRelic(p, 'jack') ? 1 : 0) + (S.prof.includes(c.id) ? profBonus() : 0); };
export const checkDC = (c) => c.dc + Math.min(3, Math.floor((game.depth - 1) / 2));
export const checkChance = (bonus, dc) => Math.round(((21 - Math.max(2, Math.min(20, dc - bonus))) / 20) * 100);
export let rollD20 = () => 1 + rnd(20);

export function sendChecks(p) {
  const adv = hasRelic(p, 'clover'); // advantage: the chance of at least one of two rolls succeeding
  send(p.client, { t: 'ck', disc: p.disc || 0, l: CHECKS.map((c) => { const b = checkBonus(p, c), ch = checkChance(b, checkDC(c)); return [c.id, b, adv ? Math.round((1 - Math.pow(1 - ch / 100, 2)) * 100) : ch, r1(Math.max(0, p.ckCd[c.id] || 0)), p.ckUsed[c.id] ? 1 : 0]; }) });
}
export const note = (p, text) => send(p.client, { t: 'cknote', text });
export const nearShop = (p) => game.shop && Math.hypot(p.x - game.shop.x, p.y - game.shop.y) <= SHOP_RANGE;
export function wakeNear(p, tiles) { for (const e of game.enemies) if (e.alive && !e.awake && Math.hypot(e.x - p.x, e.y - p.y) < tiles * TILE) wake(e); }
export function takeSneak(p) { // the first attack out of stealth is a sneak attack
  if (!(p.stealth > 0)) return 1;
  const m = p.sneakMul || 2; p.stealth = 0; p.sneakMul = 1;
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Sneak attack!', col: '#ffd34d' });
  return m;
}
export function angerShopkeeper(enraged) {
  const sh = game.shop; if (!sh || sh.state) return;
  sh.state = 1;
  const e = makeEnemy(SHOPKEEPER, sh.x, sh.y + 22, Math.max(1, players.size));
  if (enraged) { e.hp = e.maxhp = Math.round(e.hp * 1.25); e.dmg = Math.round(e.dmg * 1.25); }
  e.awake = true; game.enemies.push(e);
  ev({ k: 'banner', text: 'The shopkeeper attacks!' });
}
export const shopPre = (p) => (game.shop && game.shop.state ? 'The shopkeeper is in no mood to talk.' : !nearShop(p) ? 'You need to stand next to the shopkeeper.' : null);

// pre() returns an error (and the roll is not spent) or null; run() applies the outcome and returns the text shown to the party
export const CHECK_RUN = {
  insight: {
    run(p, res) {
      if (res === 'fail') return 'You study the stonework but notice nothing unusual.';
      if (res === 'fumble') { wakeNear(p, 8); return 'Your focus slips and you stumble in the dark. Something heard that!'; }
      const crit = res === 'crit', circles = [[Math.floor(p.x / TILE), Math.floor(p.y / TILE), crit ? 15 : 9]];
      let doors = game.secrets.filter((q) => !q.open);
      if (!crit) doors = doors.filter((q) => Math.hypot((q.door[0] + 0.5) * TILE - p.x, (q.door[1] + 0.5) * TILE - p.y) <= 14 * TILE)
        .sort((a, b) => Math.hypot(a.door[0] * TILE - p.x, a.door[1] * TILE - p.y) - Math.hypot(b.door[0] * TILE - p.x, b.door[1] * TILE - p.y)).slice(0, 1);
      for (const q of doors) circles.push([q.door[0], q.door[1], 3]);
      broadcastAll({ t: 'reveal', c: circles });
      if (doors.length) {
        for (const q of doors) if (!game.pings.some((d) => d[0] === q.door[0] && d[1] === q.door[1])) game.pings.push(q.door.slice());
        broadcastAll({ t: 'ping', d: doors.map((q) => q.door) });
      }
      if (crit) return doors.length ? 'Everything clicks into place. You can feel where the dungeon hides its secrets!' : 'Everything clicks into place. You see the layout around you clearly.';
      return doors.length ? 'You notice a suspicious crack in the stonework nearby...' : 'You get a feel for the layout, but find nothing hidden close by.';
    },
  },
  stealth: {
    run(p, res) {
      if (res === 'fail') return 'You are not sure anyone could miss you.';
      if (res === 'fumble') { wakeNear(p, 8); return 'You kick a loose stone. It echoes!'; }
      p.stealth = res === 'crit' ? 40 : 25; p.sneakMul = (res === 'crit' ? 3 : 2) + (p.cls === 1 ? 1 : 0); // a Rogue's backstab hits one multiple harder
      return res === 'crit' ? 'You melt into the shadows. Your next attack will be devastating.' : 'You slip into the shadows. Monsters will lose track of you unless you get close.';
    },
  },
  haggle: {
    pre: shopPre,
    run(p, res) {
      if (res === 'fumble') { angerShopkeeper(false); return 'You say something unforgivable about his mother. He reaches for a cleaver!'; }
      if (res === 'fail') { p.disc = -0.2; return 'He sniffs and raises his prices for you. 20% extra.'; }
      if (res === 'ok') { p.disc = 0.25; return 'He grumbles, but gives you 25% off.'; }
      p.disc = 0.4;
      if (p.potions < POTION_MAX) { p.potions++; sendRoster(); return 'You charm him completely: 40% off and a free potion on the house!'; }
      const add = Math.round(maxHp(p) * 0.5); p.hp = Math.min(maxHp(p), p.hp + add); // belt full: he pours it down your throat instead
      return 'You charm him completely: 40% off and a free potion on the house! (Your belt is full, so you drink it.)';
    },
  },
  intimidate: {
    pre: shopPre,
    run(p, res) {
      const d = game.depth;
      if (res === 'fumble') { angerShopkeeper(true); return 'He is not scared. He is furious!'; }
      if (res === 'fail') { angerShopkeeper(false); return 'He is not scared at all. He grabs his cleaver!'; }
      if (res === 'ok') { const g = 20 * d + rr(0, 10 * d); p.gold += g; return `He trembles and hands over a purse: ${g} gold.`; }
      const g = 45 * d; p.gold += g; p.disc = 0.25;
      return `He cowers, hands over ${g} gold and offers you 25% off. Pleasure doing business!`;
    },
  },
};

export function doCheck(p, id) {
  const c = CHECKS.find((x) => x.id === id), h = CHECK_RUN[id];
  if (!c || !h || p.state !== 0 || game.phase !== 'play') return;
  if ((p.ckCd[id] || 0) > 0) return;
  if (c.once && p.ckUsed[id]) return note(p, 'You have already tried that on this floor.');
  const err = h.pre && h.pre(p);
  if (err) return note(p, err);
  if (c.cd) p.ckCd[id] = c.cd;
  if (c.once) p.ckUsed[id] = true;
  rollCheck(p, c, h, false);
  sendChecks(p);
  send(p.client, shopMsg(p));
}
// The roll itself. quiet = made by a class ability (the Rogue's Shadowstep): no big dice box, and no cooldown or once-per-floor use is spent.
export function rollCheck(p, c, h, quiet) {
  let d = rollD20();
  if (hasRelic(p, 'clover')) d = Math.max(d, rollD20()); // Four-Leaf Clover: advantage
  if (d === 1 && hasRelic(p, 'dice')) d = rollD20(); // Loaded Dice: reroll a natural 1 once
  const bonus = checkBonus(p, c), dc = checkDC(c), total = d + bonus;
  const res = d === 20 ? 'crit' : d === 1 ? 'fumble' : total >= dc ? 'ok' : 'fail';
  const text = h.run(p, res);
  ev({ k: 'roll', pid: p.id, name: p.name, id: c.id, cname: c.name, d, b: bonus, tot: total, dc, res, text, q: quiet ? 1 : 0, x: r1(p.x), y: r1(p.y) });
  return res;
}

