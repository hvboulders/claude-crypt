import { gadgetNearest } from './gadgets.js';
import { sameSide } from './teams.js';
import { CLS_ARTIFICER, DT, DRAG_BREAK, DRAG_GAP, DRAG_IDLE_SECS, DRAG_REACH, DRAG_SPEED, PLAYER_R } from '../config.js';
import { ev, game, moveCircle, players } from '../core/state.js';

// ---------- dragging: pull a downed, dead or idle teammate out of danger, or into the stairs, instead of voting them out ----------
const idleFor = (q, now) => (now - (q.activeT || now)) / 1000;
export const draggable = (q, now = Date.now()) => q.state !== 0 || idleFor(q, now) >= DRAG_IDLE_SECS;

function release(p, text) {
  const q = players.get(p.drag);
  if (q && q.draggedBy === p.id) q.draggedBy = 0;
  p.drag = 0;
  if (text) ev({ k: 'msg', text });
}
export function clearDrags() { for (const p of players.values()) { p.drag = 0; p.draggedBy = 0; p.carry = 0; } } // a new floor or hub: everyone starts free

export function updateDrag() {
  const now = Date.now();
  for (const q of players.values()) if (q.draggedBy && !players.has(q.draggedBy)) q.draggedBy = 0;
  for (const p of players.values()) {
    if (p.drag) { // already holding someone: keep the hold, or let go
      const q = players.get(p.drag);
      if (!q || q.draggedBy !== p.id) { p.drag = 0; continue; }
      if (p.state !== 0 || !p.input.dg) { release(p); continue; }
      if (q.state === 0 && idleFor(q, now) < 2) { release(p, `${q.name} is back on their feet`); continue; } // they woke up
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
      if (d > DRAG_BREAK) { release(p, `${p.name} lost their grip on ${q.name}`); continue; } // stuck behind a corner, or too far
      if (d > DRAG_GAP) { const step = Math.min(d - DRAG_GAP, DRAG_SPEED * DT); moveCircle(q, (dx / d) * step, (dy / d) * step, PLAYER_R); }
      continue;
    }
    if (!p.input.dg || p.state !== 0 || p.qte || p.flame || p.carry) continue; // (an Artificer carrying a gadget has its hands full)
    let best = null, bd = DRAG_REACH;
    for (const q of players.values()) {
      if (q === p || q.draggedBy || !sameSide(p, q) || !draggable(q, now)) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { best = q; bd = d; }
    }
    if (best && p.cls === CLS_ARTIFICER && gadgetNearest(p) <= bd) best = null; // one of your own gadgets is closer: the carry key picks that up instead (updateCarry)
    if (best) { p.drag = best.id; best.draggedBy = p.id; ev({ k: 'msg', text: `${p.name} takes hold of ${best.name}` }); }
  }
}
