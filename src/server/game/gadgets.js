import { BAG_MAX, BAG_MIN, CARRY_REACH, FOLLOW_COMBAT_R, FOLLOW_GAP, FOLLOW_SPEED, FOLLOW_TELE, GATHER_ARC, GATHER_NEAR, GATHER_R, STARTER_LIFE, CLASSES, CLS_ARTIFICER, COIL_DMG, COIL_GAP, COIL_R, COIL_STUN, DT, GADGETS, GADGET_MAX, MORTAR_DMG, MORTAR_FUSE, MORTAR_GAP, MORTAR_R, MORTAR_RANGE, PYLON_R, PYLON_WARD, REPAIR_SECS, SENTRY_DMG, SENTRY_GAP, SENTRY_RANGE } from '../config.js';
import { abMax, angDiff, ev, game, los, moveCircle, pdm, players, wallAt } from '../core/state.js';
import { r1 } from '../core/util.js';
import { ETYPES, resists } from '../data/enemies.js';
import { hurtEnemy } from './combat.js';
import { hostileProxy, sameSide } from './teams.js';

// ---------- the Artificer ----------
// Kills drop scrap (Cogs, Coils, Crystals) whenever an Artificer is in the party; only the Artificer can pick it up. The satchel (p.bag = [cogs, coils, crystals]) holds
// BAG_MAX. The ability key assembles everything in it into a gadget: a lot of Cogs makes a Sentry, Coils a Stun Coil, Crystals a Ward Pylon, and a balanced mix of all
// three (two or more of each) a Mortar. More parts make a stronger, longer-lived gadget. The wrench repairs gadgets; Q dismantles one for half of its parts back.
export const bagN = (p) => p.bag[0] + p.bag[1] + p.bag[2];
export const gadgetPower = (n) => 0.5 + 0.12 * n;
export function gadgetType(bag) {
  if (bag[0] >= 2 && bag[1] >= 2 && bag[2] >= 2) return 3;
  return bag.indexOf(Math.max(...bag));
}
const note = (p, txt, col) => ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 24), txt, col: col || '#c8ccd8' });
// How many parts the next build uses: everything by default, or what you picked while holding E (left / right arrows), never below BAG_MIN or above what you carry
export function buildCount(p) { const t = bagN(p); return p.buildN == null ? t : Math.max(Math.min(BAG_MIN, t), Math.min(p.buildN, t)); }
export function buildAdjust(p, d) { // left / right while E is held (or the touch - / + buttons)
  const t = bagN(p); if (p.cls !== CLS_ARTIFICER || p.state !== 0 || t < 1) return;
  const v = Math.max(Math.min(BAG_MIN, t), Math.min(t, buildCount(p) + (d > 0 ? 1 : -1)));
  p.buildN = v >= t ? null : v;
}
// The n parts a build takes, spread over the three kinds in proportion to what the satchel holds (so a balanced satchel stays balanced). The client shows this exact pick.
export function pickParts(bag, n) {
  const t = bag[0] + bag[1] + bag[2];
  if (n >= t) return bag.slice(); if (n <= 0) return [0, 0, 0];
  const raw = bag.map((b) => (b * n) / t), out = raw.map(Math.floor); let left = n - out[0] - out[1] - out[2];
  for (const i of [0, 1, 2].sort((a, b) => (raw[b] - out[b]) - (raw[a] - out[a]) || bag[b] - bag[a] || a - b)) if (left > 0 && out[i] < bag[i]) { out[i]++; left--; }
  return out;
}
function addGadget(p, type, parts, n, life, x, y, free) {
  const mine = game.gadgets.filter((g) => g.owner === p);
  if (mine.length >= GADGET_MAX) { const old = mine[0]; if (old.carried) p.carry = 0; game.gadgets = game.gadgets.filter((g) => g !== old); ev({ k: 'ring', x: r1(old.x), y: r1(old.y), r: 18, c: '#9aa3b8' }); }
  game.gadgets.push({ id: game.nextGid = (game.nextGid || 0) + 1, type, x, y, t: life, max: life, n, parts, owner: p, cdT: 0.6, shell: null, free: !!free });
  ev({ k: 'build', x: r1(x), y: r1(y), t: type });
}
export function craftGadget(p) {
  const total = bagN(p);
  if (total < BAG_MIN) { note(p, `Need ${BAG_MIN}+ scrap (${total}/${BAG_MAX})`); return false; }
  const n = buildCount(p), parts = pickParts(p.bag, n), type = gadgetType(parts), life = 14 + 3 * n;
  let x = p.x + Math.cos(p.a) * 26, y = p.y + Math.sin(p.a) * 26;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  for (let i = 0; i < 3; i++) p.bag[i] -= parts[i];
  p.buildN = null; p.stat.built++;
  addGadget(p, type, parts, n, life, x, y, false);
  note(p, `${GADGETS[type]} built (${n} parts)`, '#ffd34d');
  return true;
}
export function giveStarter(p) { // a free Sentry at the start of every floor (and when you join one that is under way)
  if (p.cls !== CLS_ARTIFICER) return;
  game.gadgets = game.gadgets.filter((g) => !(g.owner === p && g.free));
  p.starterD = game.depth;
  addGadget(p, 0, [0, 0, 0], 3, STARTER_LIFE, p.x + 24, p.y, true);
}
// Q's cone: everything within GATHER_R of you and inside GATHER_ARC of where you aim, plus anything within GATHER_NEAR of your feet
export function inGatherCone(p, x, y) {
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
  return d <= GATHER_NEAR || (d <= GATHER_R && Math.abs(angDiff(Math.atan2(dy, dx), p.a)) <= GATHER_ARC / 2);
}
export function gather(p) { // Q: sweep up the scrap inside the cone (nearest first) into the satchel; returns how many parts were taken
  const near = game.loot.filter((l) => l.kind === 5 && inGatherCone(p, l.x, l.y) && los(p.x, p.y, l.x, l.y)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  if (!near.length) return 0;
  if (bagN(p) >= BAG_MAX) { note(p, `Satchel full (${BAG_MAX}/${BAG_MAX}): E to assemble first`); return -1; }
  let n = 0;
  for (const l of near) { if (bagN(p) >= BAG_MAX) break; p.bag[l.v]++; n++; game.loot.splice(game.loot.indexOf(l), 1); ev({ k: 'pick', x: r1(l.x), y: r1(l.y - 8), txt: `+1 ${['Cog', 'Coil', 'Crystal'][l.v]}`, col: ['#d9a441', '#6ec8ff', '#b88cff'][l.v] }); }
  note(p, `Gathered ${n} scrap (${bagN(p)}/${BAG_MAX} parts)`, '#ffd34d');
  return n;
}
export function salvage(p) { // Q with no scrap in the cone: take the nearest of your own gadgets in it apart and get half the parts back
  let best = null, bd = 1e9;
  for (const g of game.gadgets) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (g.owner === p && !g.carried && inGatherCone(p, g.x, g.y) && d < bd) { best = g; bd = d; } }
  if (!best) { note(p, 'Nothing to gather or salvage in front of you'); return false; }
  if (bagN(p) >= BAG_MAX) { note(p, `Satchel full (${BAG_MAX}/${BAG_MAX}): E to assemble first`); return false; } // don't throw a gadget away for nothing
  game.gadgets = game.gadgets.filter((g) => g !== best);
  for (let i = 0; i < 3; i++) { const add = Math.min(Math.ceil(best.parts[i] / 2), BAG_MAX - bagN(p)); p.bag[i] += add; }
  ev({ k: 'ring', x: r1(best.x), y: r1(best.y), r: 22, c: '#ffd34d' });
  note(p, `${best.free ? 'Dismantled' : 'Salvaged'} the ${GADGETS[best.type]} (${bagN(p)}/${BAG_MAX} parts)`, '#ffd34d');
  return true;
}
export function updateBuild(p) { // E: hold it to choose how many parts to use (left / right), let go to assemble; a quick tap builds with everything
  const held = !!p.input.ab, tapped = !!p.abTap;
  if (p.state !== 0 || p.drag) { p.bld = 0; return; }
  if (!p.bld && (held || tapped) && p.abcd <= 0) p.bld = 1;
  if (p.bld && !held) { p.bld = 0; p.abcd = craftGadget(p) ? abMax(p) : 0.5; }
}
// ---------- carrying ----------
const gadgetDist = (p) => { let bd = 1e9; for (const g of game.gadgets) if (g.owner === p && !g.carried) bd = Math.min(bd, Math.hypot(g.x - p.x, g.y - p.y)); return bd; };
export const gadgetInReach = (p, r = CARRY_REACH) => gadgetDist(p) <= r;
export const gadgetNearest = gadgetDist;
export function updateCarry() { // hold the drag key (V) beside one of your gadgets to pick it up; let go to put it down
  for (const p of players.values()) {
    if (p.cls !== CLS_ARTIFICER) { p.carry = 0; continue; }
    if (p.carry) {
      const g = game.gadgets.find((x) => x.id === p.carry);
      if (!g || p.state !== 0 || !p.input.dg) { if (g) g.carried = false; p.carry = 0; }
      continue;
    }
    if (!p.input.dg || p.state !== 0 || p.drag || p.qte || p.flame) continue;
    let best = null, bd = CARRY_REACH;
    for (const g of game.gadgets) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (g.owner === p && !g.carried && d < bd) { best = g; bd = d; } }
    if (best) { best.carried = true; p.carry = best.id; }
  }
}
export function tinker(p) { // a wrench swing also repairs your gadgets within reach: more time on the clock, and it fires again at once
  for (const g of game.gadgets) {
    if (g.owner !== p || Math.hypot(g.x - p.x, g.y - p.y) > 48) continue;
    g.t = Math.min(g.max, g.t + REPAIR_SECS); g.cdT = 0;
    ev({ k: 'ring', x: r1(g.x), y: r1(g.y), r: 16, c: '#ffd34d' });
  }
}
export function dropScrap(x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283, d = count > 1 ? 8 + Math.random() * 14 : 0;
    game.loot.push({ kind: 5, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, v: Math.floor(Math.random() * 3) });
  }
}
export const partyHasArtificer = () => { for (const q of players.values()) if (q.cls === CLS_ARTIFICER) return true; return false; };

const awakeNear = (x, y) => { for (const e of game.enemies) if (e.alive && e.awake && Math.hypot(e.x - x, e.y - y) <= FOLLOW_COMBAT_R) return true; return false; };
function follow(g, o, slot) { // out of combat a gadget trails its builder; once something wakes up nearby it stays where it is and fights
  if (o.state !== 0) return;
  if (awakeNear(o.x, o.y) || awakeNear(g.x, g.y)) { g.lost = 0; return; }
  const d = Math.hypot(o.x - g.x, o.y - g.y), blocked = d > 120 && !los(o.x, o.y, g.x, g.y);
  g.lost = blocked ? (g.lost || 0) + DT : 0;
  if (d > FOLLOW_TELE || g.lost > 2) { g.x = o.x; g.y = o.y; g.lost = 0; ev({ k: 'ring', x: r1(g.x), y: r1(g.y), r: 16, c: '#ffd34d' }); return; } // left behind: it catches up in a blink
  const a = 2.4 + slot * 2.1, tx = o.x + Math.cos(a) * FOLLOW_GAP, ty = o.y + Math.sin(a) * FOLLOW_GAP, dx = tx - g.x, dy = ty - g.y, dt = Math.hypot(dx, dy);
  if (dt > (g.mv ? 4 : 16)) { const st = Math.min(dt, FOLLOW_SPEED * DT); moveCircle(g, (dx / dt) * st, (dy / dt) * st, 8); g.mv = 1; } else g.mv = 0;
}
export function updateGadgets() {
  if (!game.gadgets.length) return;
  const keep = [], slots = new Map();
  for (const g of game.gadgets) {
    const o = g.owner;
    if (!players.has(o.id)) continue; // its builder left
    g.t -= DT; g.cdT -= DT;
    if (g.jam > 0) { g.jam -= DT; g.cdT = Math.max(g.cdT, 0.2); if (g.carried) { g.x = o.x; g.y = o.y; } else follow(g, o, slots.get(o) || 0); slots.set(o, (slots.get(o) || 0) + 1); keep.push(g); continue; } // jammed by a Saboteur: it goes dead for a while (it still follows its owner)
    if (g.t <= 0) { if (g.carried) o.carry = 0; ev({ k: 'ring', x: r1(g.x), y: r1(g.y), r: 18, c: '#9aa3b8' }); continue; }
    const slot = slots.get(o) || 0; slots.set(o, slot + 1);
    if (g.carried) { g.x = o.x; g.y = o.y; g.mv = 0; } else follow(g, o, slot); // a carried gadget rides with you and keeps working
    const c = CLASSES[CLS_ARTIFICER], pw = gadgetPower(g.n), dmg = c.dmg * pdm(o) * pw;
    if (g.type === 0) { // Sentry
      if (g.cdT <= 0) {
        let tgt = null, bd = SENTRY_RANGE;
        for (const e of game.enemies) { if (!e.alive || !e.awake || !hostileProxy(e, o)) continue; const d = Math.hypot(e.x - g.x, e.y - g.y); if (d < bd && los(g.x, g.y, e.x, e.y)) { tgt = e; bd = d; } }
        if (tgt) {
          const a = Math.atan2(tgt.y - g.y, tgt.x - g.x), twin = g.n >= 6;
          for (const off of twin ? [-0.09, 0.09] : [0]) game.arrows.push({ x: g.x + Math.cos(a) * 10, y: g.y + Math.sin(a) * 10, a: a + off, owner: o, dmg: dmg * SENTRY_DMG, life: 0.55, spd: 440, kind: 7 });
          g.cdT = SENTRY_GAP; g.aim = a; ev({ k: 'gshot', x: r1(g.x), y: r1(g.y), a: Math.round(a * 100) / 100 });
        } else g.cdT = 0.15;
      }
    } else if (g.type === 1) { // Stun Coil
      if (g.cdT <= 0) {
        const pts = [];
        for (const e of game.enemies) {
          if (!e.alive || !hostileProxy(e, o) || Math.hypot(e.x - g.x, e.y - g.y) > COIL_R + ETYPES[e.type].r || !los(g.x, g.y, e.x, e.y)) continue;
          pts.push([r1(e.x), r1(e.y)]);
          hurtEnemy(e, dmg * COIL_DMG, o, 40, Math.atan2(e.y - g.y, e.x - g.x), false);
          if (e.alive && !resists(e)) { e.stun = Math.max(e.stun || 0, COIL_STUN); e.wind = 0; e.charge = null; }
        }
        if (pts.length) { g.cdT = COIL_GAP; ev({ k: 'coil', x: r1(g.x), y: r1(g.y), r: COIL_R, pts: pts.slice(0, 6) }); } else g.cdT = 0.15;
      }
    } else if (g.type === 2) { // Ward Pylon: allies inside take less damage, and enemy projectiles that fly in are shot down
      for (const q of players.values()) if (q.state === 0 && sameSide(o, q) && Math.hypot(q.x - g.x, q.y - g.y) <= PYLON_R) q.ward = Math.max(q.ward, 0.25);
      const before = game.eshots.length;
      game.eshots = game.eshots.filter((s) => { if (Math.hypot(s.x - g.x, s.y - g.y) > PYLON_R) return true; ev({ k: 'ring', x: r1(s.x), y: r1(s.y), r: 10, c: '#9be9ff' }); return false; });
      g.blocked = before - game.eshots.length;
    } else { // Mortar: a shell drops on a random awake enemy after a short warning
      if (g.shell) {
        g.shell.t -= DT;
        if (g.shell.t <= 0) {
          const s = g.shell; g.shell = null;
          ev({ k: 'blast', x: r1(s.x), y: r1(s.y), r: MORTAR_R });
          for (const e of game.enemies) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (e.alive && hostileProxy(e, o) && d <= MORTAR_R + ETYPES[e.type].r) hurtEnemy(e, dmg * MORTAR_DMG, o, 110, Math.atan2(e.y - s.y, e.x - s.x), false); }
        }
      } else if (g.cdT <= 0) {
        const cand = game.enemies.filter((e) => e.alive && e.awake && hostileProxy(e, o) && Math.hypot(e.x - g.x, e.y - g.y) <= MORTAR_RANGE);
        if (cand.length) { const e = cand[Math.floor(Math.random() * cand.length)]; g.shell = { x: e.x, y: e.y, t: MORTAR_FUSE }; g.cdT = MORTAR_GAP; } else g.cdT = 0.3;
      }
    }
    keep.push(g);
  }
  game.gadgets = keep;
}
