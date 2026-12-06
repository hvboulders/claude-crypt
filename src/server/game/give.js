import { BOMB_CAP } from '../config.js';
import { abMax, ev, game, maxHp, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { RELICS, bombCap, hasRelic } from '../data/relics.js';
import { POTION_MAX } from '../data/shop.js';
import { GIVE_GAP, GIVE_RANGE } from '../data/teamwork.js';
import { sendChecks } from './checks.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';
import { compassReveal } from '../world/floor.js';

// ---------- gifting ----------
export function moveRelic(p, q, R) { // the relic changes hands: the one-time bonuses of finding it are not paid again, and what it has used up travels with it
  p.relics = p.relics.filter((r) => r !== R.id); q.relics.push(R.id);
  if (R.id === 'mantle') { q.mantle = !!p.mantle; p.mantle = false; }
  if (R.id === 'compass') compassReveal(q);
  for (const x of [p, q]) { x.hp = Math.min(x.hp, maxHp(x)); x.abcd = Math.min(x.abcd, abMax(x)); }
  sendChecks(p); sendChecks(q);
}
export function handleGive(p, m) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  const now = Date.now();
  if (game.phase !== 'play' || p.state !== 0 || now - p.giveAt < GIVE_GAP) return;
  p.giveAt = now;
  const q = players.get(Number(m.to));
  if (!q || q === p || q.state === 2) return note('Pick a teammate who is still in the fight.');
  if (Math.hypot(q.x - p.x, q.y - p.y) > GIVE_RANGE) return note(`${q.name} is too far away: stand next to them.`);
  const spot = (txt, col) => ev({ k: 'pick', x: r1(q.x), y: r1(q.y - 14), txt, col });
  if (m.what === 'potion') {
    if (p.potions <= 0) return note('You have no potion to give.');
    if (q.state === 1) { // a potion down the throat of a downed ally gets them up at once
      p.potions--; q.state = 0; q.hp = Math.max(1, Math.round(maxHp(q) * 0.5)); q.invuln = 1.5; q.rev = 0; q.downT = 0; p.revived++;
      ev({ k: 'msg', text: `${p.name} poured a potion down ${q.name}'s throat: back on their feet!` });
    } else {
      if (q.potions >= POTION_MAX) return note(`${q.name}'s potion belt is full.`);
      p.potions--; q.potions++; spot(`+1 potion from ${p.name}`, '#ff7aa8');
      ev({ k: 'msg', text: `${p.name} gave ${q.name} a potion` });
    }
  } else if (m.what === 'bomb') {
    if (p.bombs <= 0) return note('You have no bombs to give.');
    if (q.bombs >= bombCap(q)) return note(`${q.name} cannot carry any more bombs.`);
    p.bombs--; q.bombs++; spot(`+1 bomb from ${p.name}`, '#ffb15a');
    ev({ k: 'msg', text: `${p.name} gave ${q.name} a bomb` });
  } else if (m.what === 'relic') {
    const R = RELICS.find((x) => x.id === String(m.id || ''));
    if (!R || !hasRelic(p, R.id)) return note('You do not have that relic.');
    if (q.state !== 0) return note(`${q.name} has to be on their feet to take a relic.`);
    if (R.id === 'bag' && p.bombs > BOMB_CAP) return note('Use or give away some bombs first: you carry more than you could without the Bomb Bag.');
    moveRelic(p, q, R);
    spot(R.name, R.col);
    ev({ k: 'msg', text: `${p.name} gave ${q.name} ${R.name}` });
  } else if (m.what === 'gold') {
    let n = typeof m.n === 'number' ? Math.floor(m.n) : NaN;
    if (!(n >= 1)) return;
    n = Math.min(n, p.gold);
    if (n <= 0) return note('You have no gold to give.');
    p.gold -= n; q.gold += n; spot(`+${n} gold from ${p.name}`, '#ffd34d');
    ev({ k: 'msg', text: `${p.name} gave ${q.name} ${n} gold` });
  } else return;
  p.stat.gifts++;
  sendRoster();
}

