import { game } from '../core/state.js';
import { rnd } from '../core/util.js';
import { relicPool } from '../game/relics.js';

// ---------- floor modifiers ----------
// From floor 2 a floor may roll a modifier (two from floor 5): a twist with a cost and a reward that applies to everyone on that floor.
// MODIFIERS=off turns them all off. fx numbers multiply when two modifiers stack. hp is for ordinary monsters only (bosses keep their own scaling).
export const MODIFIERS_ON = !/^(off|0|false|no)$/i.test(process.env.MODIFIERS || 'on');
export const MODS = [
  { id: 'swarm', n: 'Swarm', col: '#ff9f43', group: 'foe', d: 'Far more monsters, but each is weaker. +25% gold.', fx: { count: 1.6, hp: 0.7, gold: 1.25 } },
  { id: 'fury', n: 'Fury', col: '#ff5a5a', group: 'foe', d: 'Monsters hit 30% harder. +40% gold.', fx: { dmg: 1.3, gold: 1.4 } },
  { id: 'bulwark', n: 'Bulwark', col: '#9aa7c7', group: 'foe', excl: ['famine'], d: 'Monsters have 50% more health, but drop health, bombs and gold more often.', fx: { hp: 1.5, gold: 1.3, pick: 2 } },
  { id: 'gloom', n: 'Gloom', col: '#7a6cff', d: 'You can only see about half as far. +50% gold.', fx: { vis: 0.6, gold: 1.5 } },
  { id: 'famine', n: 'Famine', col: '#c9a26a', excl: ['bulwark'], d: 'Monsters and ordinary rooms drop no health or bombs (hidden stashes still pay), but the shop is 30% cheaper.', fx: { pick: 0, shop: 0.7 } },
  { id: 'restless', n: 'Restless', col: '#d36bff', d: 'Every monster is already awake and hunting. +30% gold.', fx: { awake: 1, gold: 1.3 } },
  { id: 'hallowed', n: 'Hallowed', col: '#7dffa0', d: 'Everyone slowly regains health, but monsters have 20% more health.', fx: { regen: 1, hp: 1.2 } },
  { id: 'hoard', n: 'Hoard', col: '#ffd34d', d: 'A guarded vault holds a relic on this floor, with extra monsters around it.', fx: { vault: 1 } },
];
export const MOD_NEUTRAL = { count: 1, hp: 1, dmg: 1, gold: 1, vis: 1, shop: 1, pick: 1, awake: 0, regen: 0, vault: 0 };
export const modFx = (ids) => { const f = Object.assign({}, MOD_NEUTRAL); for (const id of ids || []) { const m = MODS.find((x) => x.id === id); if (!m) continue; for (const k in m.fx) f[k] = k === 'awake' || k === 'regen' || k === 'vault' ? 1 : f[k] * m.fx[k]; } return f; };
export const M = () => game.mod || MOD_NEUTRAL; // the active modifier numbers for this room's floor
export function rollMods(depth) {
  if (!MODIFIERS_ON || depth < 2) return [];
  let n = Math.random() < 0.35 ? 0 : 1; if (depth >= 5 && Math.random() < 0.3) n++;
  const out = [];
  while (out.length < n) {
    const groups = new Set(out.map((id) => MODS.find((m) => m.id === id).group).filter(Boolean));
    const c = MODS.filter((m) => !out.includes(m.id) && !(m.group && groups.has(m.group)) && !(m.excl || []).some((x) => out.includes(x)) && !(m.id === 'hoard' && !relicPool().length));
    if (!c.length) break;
    out.push(c[rnd(c.length)].id);
  }
  return out;
}
export const modNote = () => (game.mods || []).map((id) => MODS.find((m) => m.id === id)).filter(Boolean);

