import { DT, PIN_LIFE, STAIR_R, TICK } from '../config.js';
import { game, players, raiders } from '../core/state.js';
import { updateArrows, updateFlasks } from './abilities.js';
import { updateBombs } from './bombs.js';
import { updateCarry, updateGadgets } from './gadgets.js';
import { updateSanct } from './classmoves.js';
import { updateEShots, updateEnemies, updateTele } from './enemies.js';
import { updateLoot } from './loot.js';
import { updateDrag } from './drag.js';
import { updatePlayers } from './players.js';
import { addProxies, dropProxies, raidCancel, raidOnDescend, updateRaid } from './raid.js';
import { updateRaiders } from './raiders.js';
import { skTick } from './skirmish.js';
import { tstTick } from './testing.js';
import { broadcastAll, broadcastState } from '../net/broadcast.js';
import { pinsMsg } from '../net/session.js';
import { housekeeping } from '../social/housekeeping.js';
import { crossroadsDue } from '../data/biomes.js';
import { startCrossroads, updateCrossroads } from '../world/crossroads.js';
import { computeField } from '../world/dungeon.js';
import { startFloor } from '../world/floor.js';
import { updateHazards } from '../world/hazards.js';
import { updateGoals } from '../world/goals.js';
import { updatePuzzles } from '../world/puzzles.js';

export function tick() {
  game.tickN++;
  if (game.tickN % TICK === 0) housekeeping();
  if (game.tickN % 30 === 0 && game.pins.length) { // pins fade out after PIN_LIFE
    const now = Date.now(), keep = game.pins.filter((q) => now - q.t < PIN_LIFE);
    if (keep.length !== game.pins.length) { game.pins = keep; broadcastAll(pinsMsg()); }
  }
  if (game.sk) { if (players.size) skTick(); broadcastState(); return; } // a skirmish room: no floors, monsters or loot (game/skirmish.js)
  if (game.test) { if (players.size) tstTick(); broadcastState(); return; } // the testing room: one flat yard, no floors (game/testing.js)
  if (game.phase === 'trans') {
    game.timer -= DT;
    if (game.timer <= 0) {
      if (game.trans === 'next') { if (!game.cross && crossroadsDue(game.depth)) startCrossroads(game.depth); else startFloor(game.depth + 1, false); }
      else startFloor(game.depth, true);
    }
  } else if (players.size) {
    if (game.tickN % 6 === 0 || !game.fields.size) {
      for (const p of players.values()) if (p.state === 0) computeField(p);
      for (const r of raiders.values()) if (!r.wait && r.state === 0) computeField(r); // monsters hunt raiders too
    }
    updateHazards();
    updateRaiders(); addProxies(); // raiders act first, then stand in game.enemies for the heroes' attacks
    updatePlayers();
    updateDrag();
    updateCarry();
    updateArrows();
    updateEShots();
    updateBombs();
    updateFlasks();
    updateGadgets(); updateSanct();
    dropProxies();
    updateEnemies();
    for (const e of game.enemies) if (e.mark && (e.mark.t -= DT) <= 0) e.mark = null;
    updateTele();
    updateLoot();
    updatePuzzles(); updateGoals();
    updateCrossroads();
    updateRaid();
    const alive = [...players.values()].filter((p) => p.state === 0);
    const st = game.stairs;
    if (alive.length === 0) {
      raidCancel(); game.phase = 'trans'; game.trans = 'retry'; game.timer = 3.5; game.msg = 'The party has fallen... trying the floor again';
    } else if (st && st.open && alive.every((p) => Math.hypot(p.x - st.x, p.y - st.y) < STAIR_R)) {
      raidOnDescend(); game.phase = 'trans'; game.trans = 'next'; game.timer = 2; game.msg = crossroadsDue(game.depth) ? 'Descending to the Crossroads...' : `Descending to floor ${game.depth + 1}...`;
    }
  }
  broadcastState();
}

