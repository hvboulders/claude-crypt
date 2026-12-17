import { dismissRaiders, raidCancel } from './raid.js';
import { curLob, game, parked, players } from '../core/state.js';
import { bossNpMul } from '../data/shop.js';
import { frame, sendRaw } from '../net/websocket.js';
import { LB_MIN_DEPTH, LB_ON, lbNew, lbSubmit } from '../social/leaderboard.js';
import { isBossLike } from '../world/dungeon.js';
import { startFloor } from '../world/floor.js';
import { skStart } from './skirmish.js';
import { testStart } from './testing.js';

// ---------- runs ----------
// A run lasts until the party ends it (a vote), everyone goes idle, or the party stays empty for a while. Ending one resets the dungeon, party level and
// everyone's gear, so there is no need to wait for the host to spin down to get a fresh start.
// A boss was sized for the party that was there when the floor began. When people join or leave, scale it to the new party, keeping its current health fraction.
export function rescaleBosses(newNp) {
  newNp = Math.max(1, newNp);
  for (const e of game.enemies) {
    if (!e.alive || e.summoned || !isBossLike(e.type) || e.np === newNp) continue;
    const k = bossNpMul(newNp) / bossNpMul(e.np || 1);
    e.maxhp = Math.max(1, Math.round(e.maxhp * k)); e.hp = Math.max(1, Math.round(e.hp * k)); e.np = newNp;
  }
}
export function resetRun() {
  if (curLob.opts.testing) { testStart(); return; }
  if (curLob.opts.skirmish) { skStart(curLob.opts.skirmish); return; } // an arena just starts over
  Object.assign(game, { level: 1, xp: 0, bossAt: {}, lastBoss: 0, actBiome: {}, cross: null, kills: 0, bossesSlain: [], pins: [], events: [], phase: 'play', timer: 0, trans: '', msg: '', runT0: Date.now(), emptySince: 0, dirty: false, bank: 0 });
  game.endVotes.clear(); game.endVoteT = 0; game.kick = null; game.kickCool = 0; game.fields.clear(); parked.clear();
  startFloor(1, true);
}
// Run-end awards: one fun title per stat, given to whoever leads it (ties and zeroes get nothing). Social awards come first so they are not crowded out.
export const AWARDS = [
  ['gift', '🎁', 'Generous Soul', (p) => p.stat.gifts, (v) => `${v} gift${v === 1 ? '' : 's'} to teammates`],
  ['rev', '👼', 'Guardian Angel', (p) => p.revived | 0, (v) => `${v} revive${v === 1 ? '' : 's'}`],
  ['mark', '📣', 'Shot Caller', (p) => p.stat.marks, (v) => `${v} target${v === 1 ? '' : 's'} marked`],
  ['goal', '🗝️', 'Objective Hunter', (p) => p.stat.goals, (v) => `${v} floor objective${v === 1 ? '' : 's'} completed`],
  ['puz', '🧩', 'Puzzle Master', (p) => p.stat.puzzles, (v) => `${v} puzzle${v === 1 ? '' : 's'} solved`],
  ['song', '🎵', 'Maestro', (p) => p.stat.buffed, (v) => `${v} buff${v === 1 ? '' : 's'} given to the party`],
  ['built', '🔧', 'Master Tinkerer', (p) => p.stat.built, (v) => `${v} gadget${v === 1 ? '' : 's'} built`],
  ['heal', '💚', 'Field Medic', (p) => p.stat.healed, (v) => `${v} HP healed on allies`],
  ['bank', '🏦', 'Treasurer', (p) => p.stat.banked, (v) => `${v} gold banked`],
  ['boss', '👑', 'Boss Slayer', (p) => p.stat.bosses, (v) => `${v} killing blow${v === 1 ? '' : 's'} on bosses`],
  ['dmg', '⚔️', 'Heavy Hitter', (p) => Math.round(p.dmgDone || 0), (v) => `${v} damage dealt`],
  ['kills', '💀', 'Executioner', (p) => p.kills | 0, (v) => `${v} kills`],
  ['taken', '🛡️', 'Damage Sponge', (p) => p.stat.taken, (v) => `${v} damage soaked`],
  ['bomb', '💣', 'Bomb Enthusiast', (p) => p.stat.bombs, (v) => `${v} bombs dropped`],
  ['ff', '🎯', 'Friendly-Fire Champion', (p) => p.ffHits | 0, (v) => `${v} teammate${v === 1 ? '' : 's'} hit`],
  ['downs', '🥴', 'Professional Floor Inspector', (p) => p.downs | 0, (v) => `knocked down ${v} time${v === 1 ? '' : 's'}`],
];
export function computeAwards(list) {
  const won = [], count = new Map();
  for (const [id, icon, title, get, fmt] of AWARDS) {
    let best = null, bv = 0, tie = false;
    for (const q of list) { const v = get(q); if (v > bv) { best = q; bv = v; tie = false; } else if (v === bv && v > 0) tie = true; }
    if (!best || tie) continue;
    if ((count.get(best.id) || 0) >= 2 && won.length >= 3) continue; // spread the glory around once there are a few
    count.set(best.id, (count.get(best.id) || 0) + 1);
    won.push([icon, title, best.name, best.cls, fmt(bv)]);
    if (won.length >= 6) break;
  }
  return won;
}
export function endRun(reason) {
  const list = [...players.values()];
  const sum = {
    t: 'runend', daily: curLob.opts.daily || undefined, reason, depth: game.depth, secs: Math.round((Date.now() - game.runT0) / 1000), kills: game.kills, lvl: game.level, bosses: game.bossesSlain.slice(),
    team: list.map((p) => [p.name, p.cls, p.kills, p.revived | 0, p.downs | 0]), awards: computeAwards(list),
  };
  if (curLob.opts.daily) sum.daily = curLob.opts.daily;
  sum.rid = lbNew(); sum.lb = LB_ON && sum.depth >= LB_MIN_DEPTH ? 1 : 0; lbSubmit(sum);
  const buf = frame(1, Buffer.from(JSON.stringify(sum))), clients = list.map((p) => p.client);
  for (const c of clients) { sendRaw(c, buf); c.player = null; c.ended = true; }
  raidCancel(); dismissRaiders('The run has ended.'); // (any raiders go home with the party)
  players.clear();
  console.log(`run ended (${reason}): floor ${sum.depth}, ${sum.secs}s, ${sum.kills} kills`);
  resetRun();
  setTimeout(() => { for (const c of clients) { try { c.socket.end(frame(8, Buffer.alloc(0))); } catch { /* already gone */ } } }, 500); // let the summary arrive, then let the connection go
}
export const voteNeed = () => Math.floor(players.size / 2) + 1;
export const voteMsg = () => ({ t: 'endvote', v: [...game.endVotes], need: voteNeed() });
export function checkEndVotes() { // a majority of the party must agree; leavers' votes are dropped and the bar moves with the party size
  for (const id of [...game.endVotes]) if (!players.has(id)) game.endVotes.delete(id);
  if (players.size && game.endVotes.size >= voteNeed()) { endRun('vote'); return true; }
  if (!game.endVotes.size) game.endVoteT = 0;
  return false;
}
