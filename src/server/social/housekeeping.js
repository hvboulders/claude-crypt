import { AFK_MINUTES, EMPTY_RESET_SECS, END_VOTE_MS, PARK_MS } from '../config.js';
import { curLob, ev, game, parked, players, raiders } from '../core/state.js';
import { dismissRaiders } from '../game/raid.js';
import { endRun, resetRun, voteMsg } from '../game/run.js';
import { broadcastAll } from '../net/broadcast.js';
import { kickHousekeeping } from './kick.js';
import { lb, lbFlush, lbNew, lbSubmit } from './leaderboard.js';

export function housekeeping() { // once a second
  const now = Date.now();
  kickHousekeeping(now);
  if (lb.queue.length) lbFlush();
  for (const [k, v] of parked) if (now - v.t > PARK_MS) parked.delete(k);
  if (!players.size && raiders.size) dismissRaiders('The party has left, so the raid is over.');
  if (raiders.size && AFK_MINUTES > 0) for (const r of [...raiders.values()]) if (now - (r.activeT || now) > AFK_MINUTES * 60000) { try { r.client.socket.destroy(); } catch { /* gone */ } } // an idle raider is dropped like an idle hero
  if (!players.size) {
    if (EMPTY_RESET_SECS > 0 && game.dirty && game.emptySince && now - game.emptySince > EMPTY_RESET_SECS * 1000) { console.log('run reset: the party stayed empty'); lbSubmit({ daily: curLob.opts.daily || '', rid: lbNew(), depth: game.depth, secs: Math.round((now - game.runT0) / 1000), kills: game.kills, lvl: game.level, bosses: game.bossesSlain, team: [...parked.values()].filter((v) => v.name).map((v) => [v.name, v.cls, v.kills | 0]) }); resetRun(); }
    return;
  }
  if (game.endVotes.size && now - game.endVoteT > END_VOTE_MS) { game.endVotes.clear(); game.endVoteT = 0; ev({ k: 'msg', text: 'The vote to end the run expired.' }); broadcastAll(voteMsg()); }
  if (AFK_MINUTES > 0) {
    const limit = AFK_MINUTES * 60000, idle = now - Math.max(...[...players.values()].map((p) => p.activeT || 0));
    if (idle > limit) endRun('idle');
    else if (idle > limit - 60000 && now - (game.afkWarnT || 0) >= 9500) { game.afkWarnT = now; broadcastAll({ t: 'afkwarn', secs: Math.ceil((limit - idle) / 1000) }); }
  }
}

