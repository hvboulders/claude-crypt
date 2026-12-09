import { BAG_MAX, BAG_MIN, GATHER_R, CLASSES, CLS_ARTIFICER, COIL_DMG, COIL_GAP, COIL_R, COIL_STUN, DT, GADGETS, GADGET_MAX, MORTAR_DMG, MORTAR_FUSE, MORTAR_GAP, MORTAR_R, MORTAR_RANGE, PYLON_R, PYLON_WARD, REPAIR_SECS, SENTRY_DMG, SENTRY_GAP, SENTRY_RANGE } from '../config.js';
import { ev, game, los, pdm, players, wallAt } from '../core/state.js';
import { r1 } from '../core/util.js';
import { ETYPES, resists } from '../data/enemies.js';
import { hurtEnemy } from './combat.js';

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
export function craftGadget(p) {
  const n = bagN(p);
  if (n < BAG_MIN) { note(p, `Need ${BAG_MIN}+ scrap (${n}/${BAG_MAX})`); return false; }
  const type = gadgetType(p.bag), parts = p.bag.slice(), life = 14 + 3 * n;
  let x = p.x + Math.cos(p.a) * 26, y = p.y + Math.sin(p.a) * 26;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  const mine = game.gadgets.filter((g) => g.owner === p);
  if (mine.length >= GADGET_MAX) { const old = mine[0]; game.gadgets = game.gadgets.filter((g) => g !== old); ev({ k: 'ring', x: r1(old.x), y: r1(old.y), r: 18, c: '#9aa3b8' }); }
  game.gadgets.push({ id: game.nextGid = (game.nextGid || 0) + 1, type, x, y, t: life, max: life, n, parts, owner: p, cdT: 0.6, shell: null });
  p.bag = [0, 0, 0]; p.stat.built++;
  ev({ k: 'build', x: r1(x), y: r1(y), t: type });
  note(p, `${GADGETS[type]} built (${n} parts)`, '#ffd34d');
  return true;
}
export function gather(p) { // Q: sweep up the scrap lying within reach (nearest first) into the satchel; returns how many parts were taken
  const near = game.loot.filter((l) => l.kind === 5 && Math.hypot(l.x - p.x, l.y - p.y) <= GATHER_R).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  if (!near.length) return 0;
  if (bagN(p) >= BAG_MAX) { note(p, `Satchel full (${BAG_MAX}/${BAG_MAX}): E to assemble first`); return -1; }
  let n = 0;
  for (const l of near) { if (bagN(p) >= BAG_MAX) break; p.bag[l.v]++; n++; game.loot.splice(game.loot.indexOf(l), 1); ev({ k: 'pick', x: r1(l.x), y: r1(l.y - 8), txt: `+1 ${['Cog', 'Coil', 'Crystal'][l.v]}`, col: ['#d9a441', '#6ec8ff', '#b88cff'][l.v] }); }
  note(p, `Gathered ${n} scrap (${bagN(p)}/${BAG_MAX} parts)`, '#ffd34d');
  return n;
}
export function salvage(p) { // Q: take the nearest of your own gadgets apart and get half the parts back
  let best = null, bd = 90;
  for (const g of game.gadgets) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (g.owner === p && d < bd) { best = g; bd = d; } }
  if (!best) { note(p, 'Nothing to gather or salvage within reach'); return false; }
  if (bagN(p) >= BAG_MAX) { note(p, `Satchel full (${BAG_MAX}/${BAG_MAX}): E to assemble first`); return false; } // don't throw a gadget away for nothing
  game.gadgets = game.gadgets.filter((g) => g !== best);
  for (let i = 0; i < 3; i++) { const add = Math.min(Math.ceil(best.parts[i] / 2), BAG_MAX - bagN(p)); p.bag[i] += add; }
  ev({ k: 'ring', x: r1(best.x), y: r1(best.y), r: 22, c: '#ffd34d' });
  note(p, `Salvaged the ${GADGETS[best.type]} (${bagN(p)}/${BAG_MAX} parts)`, '#ffd34d');
  return true;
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

export function updateGadgets() {
  if (!game.gadgets.length) return;
  const keep = [];
  for (const g of game.gadgets) {
    const o = g.owner;
    if (!players.has(o.id)) continue; // its builder left
    g.t -= DT; g.cdT -= DT;
    if (g.t <= 0) { ev({ k: 'ring', x: r1(g.x), y: r1(g.y), r: 18, c: '#9aa3b8' }); continue; }
    const c = CLASSES[CLS_ARTIFICER], pw = gadgetPower(g.n), dmg = c.dmg * pdm(o) * pw;
    if (g.type === 0) { // Sentry
      if (g.cdT <= 0) {
        let tgt = null, bd = SENTRY_RANGE;
        for (const e of game.enemies) { if (!e.alive || !e.awake) continue; const d = Math.hypot(e.x - g.x, e.y - g.y); if (d < bd && los(g.x, g.y, e.x, e.y)) { tgt = e; bd = d; } }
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
          if (!e.alive || Math.hypot(e.x - g.x, e.y - g.y) > COIL_R + ETYPES[e.type].r || !los(g.x, g.y, e.x, e.y)) continue;
          pts.push([r1(e.x), r1(e.y)]);
          hurtEnemy(e, dmg * COIL_DMG, o, 40, Math.atan2(e.y - g.y, e.x - g.x), false);
          if (e.alive && !resists(e)) { e.stun = Math.max(e.stun || 0, COIL_STUN); e.wind = 0; e.charge = null; }
        }
        if (pts.length) { g.cdT = COIL_GAP; ev({ k: 'coil', x: r1(g.x), y: r1(g.y), r: COIL_R, pts: pts.slice(0, 6) }); } else g.cdT = 0.15;
      }
    } else if (g.type === 2) { // Ward Pylon: allies inside take less damage, and enemy projectiles that fly in are shot down
      for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - g.x, q.y - g.y) <= PYLON_R) q.ward = Math.max(q.ward, 0.25);
      const before = game.eshots.length;
      game.eshots = game.eshots.filter((s) => { if (Math.hypot(s.x - g.x, s.y - g.y) > PYLON_R) return true; ev({ k: 'ring', x: r1(s.x), y: r1(s.y), r: 10, c: '#9be9ff' }); return false; });
      g.blocked = before - game.eshots.length;
    } else { // Mortar: a shell drops on a random awake enemy after a short warning
      if (g.shell) {
        g.shell.t -= DT;
        if (g.shell.t <= 0) {
          const s = g.shell; g.shell = null;
          ev({ k: 'blast', x: r1(s.x), y: r1(s.y), r: MORTAR_R });
          for (const e of game.enemies) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (e.alive && d <= MORTAR_R + ETYPES[e.type].r) hurtEnemy(e, dmg * MORTAR_DMG, o, 110, Math.atan2(e.y - s.y, e.x - s.x), false); }
        }
      } else if (g.cdT <= 0) {
        const cand = game.enemies.filter((e) => e.alive && e.awake && Math.hypot(e.x - g.x, e.y - g.y) <= MORTAR_RANGE);
        if (cand.length) { const e = cand[Math.floor(Math.random() * cand.length)]; g.shell = { x: e.x, y: e.y, t: MORTAR_FUSE }; g.cdT = MORTAR_GAP; } else g.cdT = 0.3;
      }
    }
    keep.push(g);
  }
  game.gadgets = keep;
}
