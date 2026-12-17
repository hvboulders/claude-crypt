import { CLS_ARTIFICER, CLS_BARD, HOLY_REVIVE_HP, PIN_ICD, PIN_LODGE, PIN_TIME, SHADOW_CHAIN, GATHER_ARC, GATHER_R, SHRIEK_ARC, SHRIEK_DMG, SHRIEK_KB, SHRIEK_RANGE, SHRIEK_STUN, ARROW_LIFE, ARROW_SPEED, BASH_ARC, BASH_DMG, BASH_KB, BASH_RANGE, BLAST_DMG, BLAST_RANGE, BLAST_STUN, BOLT_SPLASH, BURN_TICK, BURN_TIME, CHILL_HITS, CLASSES, CLS_LANCER, CLS_MAGE, DAGGER_DMG, DAGGER_LIFE, DAGGER_SPD, DT, FF_MULT, FIRE_LIFE, FIRE_R, FIRE_SPD, FLAME_ARC, FLAME_DMG, FLAME_RANGE, FLAME_TIME, FLASK_DMG, FLASK_RANGE, FLASK_TIME, FRIENDLY_FIRE, HOLY_DMG, HOLY_HEAL, HOLY_HEAL_LVL, HOLY_LIFE, HOLY_SPD, ICICLE_DMG, ICICLE_LIFE, ICICLE_SPD, LODGE_DMG, LODGE_MAX, LODGE_TIME, LUNGE_BASE, MAGE_CD2, NOVA_FREEZE, NOVA_R, PLAYER_R, POOL_BURN, POOL_DMG, POOL_R, POOL_TICK, POOL_TIME, QTE_AT, QTE_DUR, QTE_GOOD, QTE_PERFECT, SLASH_ARC, SLASH_DMG, SLASH_RANGE, ZAP_CONE, ZAP_JUMP, ZAP_JUMPS, ZAP_RANGE, ZAP_STUN } from '../config.js';
import { abMax, angDiff, ev, game, hasteMul, hexMul, los, maxHp, pdm, players, wallAt } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { CENSOR_ON, maskBad } from '../core/censor.js';
import { send } from '../net/websocket.js';
import { ETYPES, resists } from '../data/enemies.js';
import { hasRelic } from '../data/relics.js';
import { takeSneak } from './checks.js';
import { gather, salvage } from './gadgets.js';
import { damagePlayer, hurtEnemy, meleeHit } from './combat.js';
import { raiseDowned, spawnSanct } from './classmoves.js';
import { hostileProxy, sameSide } from './teams.js';

// ---------- secondary attacks ----------
export function shot(p, a, o) { // a projectile leaving the player (the same list the Ranger's arrows live in)
  let x = p.x + Math.cos(a) * 12, y = p.y + Math.sin(a) * 12;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  const b = { x, y, a, owner: p, ...o }; game.arrows.push(b); return b;
}
export function lodge(e, p, n = 1) {
  if (!e.lodged) e.lodged = {}; e.lodged[p.id] = Math.min(LODGE_MAX, (e.lodged[p.id] || 0) + n); e.lodgedT = LODGE_TIME;
  if (e.lodged[p.id] >= PIN_LODGE && !(e.pinCd > 0) && !resists(e)) { e.pin = PIN_TIME; e.pinCd = PIN_ICD; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 18, c: '#cfd6e6' }); } // three arrows of yours in it: it is pinned where it stands
}
export const lodgedOf = (e, p) => (e.lodged && e.lodged[p.id]) || 0;
export function secondaryAttack(p) {
  const c = CLASSES[p.cls], cs = Math.cos(p.a), sn = Math.sin(p.a), el = p.elem || 0;
  p.cd2max = (p.cls === CLS_MAGE ? MAGE_CD2[el] : c.cd2) * Math.pow(0.92, p.up.atk) * (hasRelic(p, 'hanger') ? 0.85 : 1) * hasteMul(p);
  p.cd2 = p.cd2max; p.cd = Math.max(p.cd, 0.3); // a short recovery for the primary attack too
  if (p.cls === CLS_ARTIFICER) { // gather the scrap around you; with none in reach, salvage a gadget. Short cooldown if nothing happened (or after a gather)
    ev({ k: 'gcone', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: GATHER_R, arc: GATHER_ARC });
    const got = gather(p);
    if (got > 0) { p.cd2 = 0.35; p.cd2max = 0.35; } else if (got < 0 || !salvage(p)) { p.cd2 = 0.5; p.cd2max = 0.5; }
    return;
  }
  let sm = 1; if (p.cls === 2) { p.stealth = 0; p.sneakMul = 1; } else sm = takeSneak(p); // the holy bolt is loud but is not a sneak attack
  const dm = pdm(p) * sm, X = r1(p.x), Y = r1(p.y);
  if (p.cls === 0) { // shield bash
    meleeHit(p, BASH_RANGE, BASH_ARC, c.dmg * BASH_DMG * dm, BASH_KB, false, false);
    ev({ k: 'bash', x: X, y: Y, a: r2(p.a), r: BASH_RANGE });
  } else if (p.cls === 1) { // dagger toss
    const crit = Math.random() < 0.2;
    shot(p, p.a, { dmg: c.dmg * DAGGER_DMG * dm * (crit ? 2 : 1), crit, life: DAGGER_LIFE, spd: DAGGER_SPD, kind: 3 });
  } else if (p.cls === 2) { // holy bolt
    shot(p, p.a, { dmg: c.dmg * HOLY_DMG * dm, life: HOLY_LIFE, spd: HOLY_SPD, holy: true, kind: 4, heal: Math.round(HOLY_HEAL + HOLY_HEAL_LVL * game.level) });
  } else if (p.cls === 3) { // short sword: pulls every one of your arrows out of what it hits, for extra damage each
    meleeHit(p, SLASH_RANGE, SLASH_ARC, c.dmg * SLASH_DMG * dm, 90, false, false, (e) => {
      const n = lodgedOf(e, p); if (!n) return 0;
      e.lodged[p.id] = 0; ev({ k: 'dislodge', x: r1(e.x), y: r1(e.y), n });
      return n * c.dmg * LODGE_DMG * dm;
    });
    ev({ k: 'swing', x: X, y: Y, a: r2(p.a), r: SLASH_RANGE, arc: SLASH_ARC, c: 3 });
  } else if (p.cls === CLS_BARD) { // shriek: a short cone that shoves enemies back and interrupts whatever they were winding up
    meleeHit(p, SHRIEK_RANGE, SHRIEK_ARC, c.dmg * SHRIEK_DMG * dm, SHRIEK_KB, false, false);
    for (const e of game.enemies) {
      if (!e.alive || resists(e)) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > SHRIEK_RANGE + ETYPES[e.type].r || (d > ETYPES[e.type].r + 6 && Math.abs(angDiff(Math.atan2(dy, dx), p.a)) > SHRIEK_ARC / 2)) continue;
      e.stun = Math.max(e.stun || 0, SHRIEK_STUN); e.wind = 0; e.charge = null;
    }
    ev({ k: 'shriek', x: X, y: Y, a: r2(p.a), r: SHRIEK_RANGE, arc: SHRIEK_ARC });
    if (p.shout) { // the chosen line, played back above the Bard's head; each viewer gets it masked if they asked for (or the server enforces) the word filter
      const masked = maskBad(p.shout);
      for (const q of players.values()) send(q.client, { t: 'shout', pid: p.id, text: CENSOR_ON || q.client.cf ? masked : p.shout });
    }
  } else if (p.cls === CLS_LANCER) { // molotov: lobbed ahead, shatters into a pool of fire
    let tx = p.x, ty = p.y;
    for (let d = 6; d <= FLASK_RANGE; d += 6) { const nx = p.x + cs * d, ny = p.y + sn * d; if (wallAt(nx, ny)) break; tx = nx; ty = ny; }
    game.flasks.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0, owner: p, dmg: c.dmg * dm });
  } else if (el === 0) { // flamethrower: a short channel (see updatePlayers / flameTick)
    p.flame = { t: FLAME_TIME, tk: 0, n: 0, dm };
  } else if (el === 1) { // lightning blast: hits everything along a line instantly
    lightningBlast(p, c.dmg * BLAST_DMG * dm);
  } else { // icicle spray
    for (let i = -2; i <= 2; i++) shot(p, p.a + i * 0.14, { dmg: c.dmg * ICICLE_DMG * dm, life: ICICLE_LIFE, spd: ICICLE_SPD, ice: true, kind: 5 });
  }
}
export function flameTick(p) {
  const c = CLASSES[p.cls], F = p.flame;
  ev({ k: 'flame', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: FLAME_RANGE });
  if (F.n++ % 2) return; // the flames are drawn every 0.1 s but burn every 0.2 s
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), T = ETYPES[e.type];
    if (d > FLAME_RANGE + T.r) continue;
    const ang = Math.atan2(dy, dx);
    if (d > T.r + 8 && Math.abs(angDiff(ang, p.a)) > FLAME_ARC / 2) continue;
    if (!los(p.x, p.y, e.x, e.y)) continue;
    hurtEnemy(e, c.dmg * FLAME_DMG * F.dm, p, 30, ang, false);
    ignite(e, c.dmg * 0.3 * F.dm, BURN_TIME, p);
  }
}
export function lightningBlast(p, dmg) {
  const cs = Math.cos(p.a), sn = Math.sin(p.a); let len = 0;
  for (let d = 6; d <= BLAST_RANGE; d += 6) { if (wallAt(p.x + cs * d, p.y + sn * d)) break; len = d; } // walls stop the bolt
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const T = ETYPES[e.type], rx = e.x - p.x, ry = e.y - p.y, t = rx * cs + ry * sn;
    if (t < -T.r || t > len + T.r || Math.abs(rx * sn - ry * cs) > T.r + 6) continue;
    hurtEnemy(e, dmg, p, 40, p.a, false);
    if (e.alive && !resists(e)) { e.stun = Math.max(e.stun || 0, BLAST_STUN); e.wind = 0; e.charge = null; }
  }
  ev({ k: 'zap', pts: [[r1(p.x + cs * 8), r1(p.y + sn * 8)], [r1(p.x + cs * len), r1(p.y + sn * len)]] });
}
// Lancer's molotov in flight, and the pools of fire it leaves
export function updateFlasks() {
  if (!game.flasks.length && !game.pools.length) return;
  const keep = [];
  for (const f of game.flasks) {
    f.t += DT; const u = Math.min(1, f.t / FLASK_TIME); f.x = f.sx + (f.tx - f.sx) * u; f.y = f.sy + (f.ty - f.sy) * u; f.u = u;
    if (u < 1) { keep.push(f); continue; }
    ev({ k: 'shatter', x: r1(f.tx), y: r1(f.ty), r: POOL_R });
    for (const e of game.enemies) {
      const d = Math.hypot(e.x - f.tx, e.y - f.ty);
      if (!e.alive || d > POOL_R + ETYPES[e.type].r || !los(f.tx, f.ty, e.x, e.y) || !hostileProxy(e, f.owner)) continue;
      hurtEnemy(e, f.dmg * FLASK_DMG, f.owner, 70, Math.atan2(e.y - f.ty, e.x - f.tx), false);
      ignite(e, f.dmg * POOL_DMG, POOL_BURN, f.owner);
    }
    game.pools.push({ x: f.tx, y: f.ty, r: POOL_R, t: POOL_TIME, max: POOL_TIME, tk: 0, owner: f.owner, dmg: f.dmg * POOL_DMG });
  }
  game.flasks = keep;
  const live = [];
  for (const q of game.pools) {
    q.t -= DT; q.tk -= DT;
    if (q.t <= 0) continue;
    if (q.tk <= 0) { // everything standing in the fire keeps burning
      q.tk += POOL_TICK;
      for (const e of game.enemies) if (e.alive && hostileProxy(e, q.owner) && Math.hypot(e.x - q.x, e.y - q.y) <= q.r + ETYPES[e.type].r) ignite(e, q.dmg, POOL_BURN, q.owner);
    }
    live.push(q);
  }
  game.pools = live;
}

export function useAbility(p) {
  const c = CLASSES[p.cls];
  if (p.cls === CLS_BARD) return; // the Bard plays songs instead (see songs.js)
  if (p.cls === CLS_ARTIFICER) return; // the Artificer builds on release (see updateBuild in gadgets.js)
  p.abcd = abMax(p);
  const stl0 = p.stealth, mul0 = p.sneakMul;
  const sm = p.cls === 1 || p.cls === 2 ? 1 : takeSneak(p); // only the damaging abilities break stealth
  const dm = pdm(p) * sm, cs = Math.cos(p.a), sn = Math.sin(p.a);
  if (p.cls === 0) { // whirlwind
    meleeHit(p, 54, 0, c.dmg * 1.3 * dm, 200, true, false);
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: 0, r: 54, arc: 6.3, c: 0 });
  } else if (p.cls === 1) { // shadowstep: a dash with a moment of invulnerability. When it ends you roll Stealth (see updatePlayers)
    p.dash = { dx: cs, dy: sn, t: 0.16, spd: 520, vanish: true }; p.invuln = 0.3; p.chainT = SHADOW_CHAIN;
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: 40, arc: 0.4, c: 1 });
  } else if (p.cls === 2) { // prayer: a timing minigame. The pulse itself happens in finishPrayer
    p.qte = { t: 0 };
    ev({ k: 'pulse', x: r1(p.x), y: r1(p.y), r: 30 });
  } else if (p.cls === CLS_LANCER) { // lunge: charge forward through enemies, going further for each one pierced. Steerable with the mouse (see updatePlayers)
    p.lunge = { a: p.a, dx: cs, dy: sn, left: LUNGE_BASE, dist: 0, hit: new Set(), dmg: c.dmg * 1.5 * dm };
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: 50, arc: 0.35, c: CLS_LANCER });
  } else if (p.cls === CLS_MAGE) { // every cast uses the next element: fire, lightning, ice
    const el = p.elem || 0;
    if (el === 0) { // fireball: flies until it hits something, then explodes and sets everything in the blast alight
      let x = p.x + cs * 12, y = p.y + sn * 12; if (wallAt(x, y)) { x = p.x; y = p.y; }
      game.arrows.push({ x, y, a: p.a, owner: p, dmg: c.dmg * 2.2 * dm, life: FIRE_LIFE, spd: FIRE_SPD, fire: true, burn: c.dmg * 0.3 * dm });
    } else if (el === 1) { // chain lightning: strikes the nearest enemy in front of you and jumps on to others
      if (!chainLightning(p, c.dmg * 1.7 * dm)) { p.abcd = 0.4; p.stealth = stl0; p.sneakMul = mul0; return; } // nothing to zap: no cooldown spent, the element stays
    } else { // frost nova: damages and freezes everything around you
      meleeHit(p, NOVA_R, 0, c.dmg * 0.9 * dm, 70, true, false);
      for (const e of game.enemies) {
        if (!e.alive || Math.hypot(e.x - p.x, e.y - p.y) > NOVA_R + ETYPES[e.type].r) continue;
        e.frozen = resists(e) ? 1 : NOVA_FREEZE; e.burn = null; // ice puts out fire
      }
      game.pools = game.pools.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > NOVA_R); // and it puts out fire pools
      ev({ k: 'nova', x: r1(p.x), y: r1(p.y), r: NOVA_R });
    }
    p.elem = (el + 1) % 3;
  } else { // volley: a fan of seven arrows
    for (let i = -3; i <= 3; i++) fireArrow(p, p.a + i * 0.13, c.dmg * 0.75 * dm);
  }
}

// ---------- Cleric prayer (timing minigame) ----------
// The ability key starts a prayer: a ring closes on a target for QTE_DUR seconds. Press the key again as it lines up.
// Perfect: bigger, stronger heal and a faster recharge. Good: the normal heal. Mistimed or too late: a weak one.
export function qteResult(f) { const off = Math.abs(f - QTE_AT); return off <= QTE_PERFECT ? 'perfect' : off <= QTE_GOOD ? 'good' : 'poor'; }
export function finishPrayer(p, res) {
  p.qte = null;
  const mult = { perfect: 1.6, good: 1, poor: 0.5, fizzle: 0.35 }[res], r = res === 'perfect' ? 130 : 110;
  const heal = (40 + 4 * game.level) * mult;
  for (const q of players.values()) {
    if (q.state !== 0 || !sameSide(p, q) || Math.hypot(q.x - p.x, q.y - p.y) > r) continue;
    const add = Math.min(maxHp(q) - q.hp, Math.round(heal * hexMul(q)));
    q.hp += add; if (q !== p) p.stat.healed += add;
    ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: Math.round(add), t: 2 });
  }
  p.abcd = abMax(p) * (res === 'perfect' ? 0.6 : 1);
  if (res === 'perfect') spawnSanct(p); // a perfect prayer hallows the ground
  ev({ k: 'pulse', x: r1(p.x), y: r1(p.y), r, q: res === 'perfect' ? 2 : res === 'good' ? 1 : 0 });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: { perfect: 'Perfect prayer!', good: 'Blessed', poor: 'Mistimed...', fizzle: 'The prayer fizzles' }[res], col: { perfect: '#ffe27a', good: '#7dffa0', poor: '#c8ccd8', fizzle: '#c8ccd8' }[res] });
}
export function qtePress(p, q) { // the client reports the ring's progress when the key was pressed; the server only allows it to differ a little from its own clock (network delay)
  if (!p.qte || p.state !== 0) return;
  const server = p.qte.t / QTE_DUR;
  if (server < 0.08) return; // ignore the key still being held from the cast itself
  const f = Number.isFinite(q) ? Math.max(server - 0.35, Math.min(server + 0.04, q)) : server;
  finishPrayer(p, qteResult(f));
}

// ---------- Mage: chain lightning ----------
export function chainLightning(p, dmg) {
  const inCone = (e, d) => d <= 46 || Math.abs(angDiff(Math.atan2(e.y - p.y, e.x - p.x), p.a)) <= ZAP_CONE;
  let first = null, bd = 1e9;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - ETYPES[e.type].r;
    if (d > ZAP_RANGE || d >= bd || !inCone(e, d) || !los(p.x, p.y, e.x, e.y)) continue;
    first = e; bd = d;
  }
  if (!first) for (const e of game.enemies) { // nothing in front: take the nearest in any direction, so a close enemy is never missed
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - ETYPES[e.type].r;
    if (d <= 150 && d < bd && los(p.x, p.y, e.x, e.y)) { first = e; bd = d; }
  }
  if (!first) return false;
  const pts = [[r1(p.x + Math.cos(p.a) * 8), r1(p.y + Math.sin(p.a) * 8)]], hit = new Set();
  let cur = first, amt = dmg;
  for (let j = 0; j <= ZAP_JUMPS && cur; j++) {
    hit.add(cur.id); pts.push([r1(cur.x), r1(cur.y)]);
    const from = { x: cur.x, y: cur.y };
    hurtEnemy(cur, amt, p, 40, Math.atan2(cur.y - pts[pts.length - 2][1], cur.x - pts[pts.length - 2][0]), false);
    if (cur.alive && !resists(cur)) { cur.stun = Math.max(cur.stun || 0, ZAP_STUN); cur.wind = 0; cur.charge = null; } // shocked: interrupts what it was doing
    amt *= 0.8;
    let nx = null, nd = 1e9;
    for (const e of game.enemies) {
      if (!e.alive || hit.has(e.id)) continue;
      const d = Math.hypot(e.x - from.x, e.y - from.y) - ETYPES[e.type].r;
      if (d <= ZAP_JUMP && d < nd && los(from.x, from.y, e.x, e.y)) { nx = e; nd = d; }
    }
    cur = nx;
  }
  ev({ k: 'zap', pts });
  return true;
}
// Set an enemy alight (or keep it burning: the longer time and the stronger burn win). Ice puts fires out.
export function ignite(e, dmg, time, owner) {
  if (!e.alive || e.frozen > 0) return;
  if (!e.burn) e.burn = { t: time, tk: BURN_TICK, dmg, owner };
  else { e.burn.t = Math.max(e.burn.t, time); if (dmg >= e.burn.dmg) { e.burn.dmg = dmg; e.burn.owner = owner; } }
}
// A fireball bursts: damage that falls off with distance, then everything in the blast burns
export function explodeFire(b, x, y) {
  ev({ k: 'blast', x: r1(x), y: r1(y), r: FIRE_R });
  for (const e of game.enemies) {
    if (!e.alive || !hostileProxy(e, b.owner)) continue;
    const d = Math.hypot(e.x - x, e.y - y), T = ETYPES[e.type];
    if (d > FIRE_R + T.r) continue;
    const ang = Math.atan2(e.y - y, e.x - x), dm = b.dmg * (1 - 0.4 * Math.min(1, d / (FIRE_R + T.r)));
    hurtEnemy(e, dm, b.owner, 90, ang, false);
    ignite(e, b.burn, BURN_TIME, b.owner);
  }
}

export function fireArrow(p, a, dmg, bolt) {
  let x = p.x + Math.cos(a) * 12, y = p.y + Math.sin(a) * 12;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  game.arrows.push({ x, y, a, owner: p, dmg, life: ARROW_LIFE, bolt: !!bolt });
}

export function updateArrows() {
  const steps = 4;
  const remaining = [];
  for (const b of game.arrows) {
    const stepLen = ((b.spd || ARROW_SPEED) * DT) / steps;
    b.life -= DT;
    if (b.life <= 0) { if (b.fire) explodeFire(b, b.x, b.y); continue; } // a fireball that runs out of range still bursts
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      const px = b.x, py = b.y;
      b.x += Math.cos(b.a) * stepLen;
      b.y += Math.sin(b.a) * stepLen;
      if (wallAt(b.x, b.y)) { if (b.fire) explodeFire(b, px, py); dead = true; break; }
      for (const e of game.enemies) {
        if (!e.alive || Math.hypot(e.x - b.x, e.y - b.y) > ETYPES[e.type].r + (b.fire ? 6 : 3) || (b.hit && b.hit.has(e.id)) || !hostileProxy(e, b.owner)) continue;
        if (b.fire) { explodeFire(b, b.x, b.y); dead = true; break; }
        hurtEnemy(e, b.dmg, b.owner, 60, b.a, !!b.crit);
        if (e.alive && b.owner.cls === 3 && !b.bolt && (!b.kind || b.kind === 8)) lodge(e, b.owner, b.lodgeN || 1); // a Ranger's arrow stays stuck in what it hit
        if (e.alive && b.ice) { // icicles chill: a few hits freeze the target
          e.cold = (e.cold || 0) + 1; e.coldT = 3;
          if (e.cold >= CHILL_HITS) { e.cold = 0; e.frozen = resists(e) ? 0.6 : 1.2; e.burn = null; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 16, c: '#9be9ff' }); }
        }
        if (b.bolt) { // arcane bolts burst on impact, hurting everything close to the target
          for (const o of game.enemies) if (o !== e && o.alive && hostileProxy(o, b.owner) && Math.hypot(o.x - e.x, o.y - e.y) <= BOLT_SPLASH + ETYPES[o.type].r) hurtEnemy(o, b.dmg * 0.55, b.owner, 40, Math.atan2(o.y - e.y, o.x - e.x), false);
          ev({ k: 'burst', x: r1(b.x), y: r1(b.y), r: BOLT_SPLASH });
        }
        if (b.pierce > 0) { (b.hit || (b.hit = new Set())).add(e.id); b.pierce--; continue; } // a note passes through its first target
        dead = true;
        break;
      }
      if (!dead && b.holy) { // the holy bolt heals the first hurt ally it touches
        for (const q of players.values()) {
          if (!sameSide(b.owner, q)) continue;
          if (q !== b.owner && q.state === 1 && Math.hypot(q.x - b.x, q.y - b.y) <= PLAYER_R + 8) { raiseDowned(b.owner, q); dead = true; break; } // it reaches a downed ally: up they get
          if (q === b.owner || q.state !== 0 || q.hp >= maxHp(q) || Math.hypot(q.x - b.x, q.y - b.y) > PLAYER_R + 8) continue;
          const add = Math.min(maxHp(q) - q.hp, Math.round(b.heal * hexMul(q))); q.hp += add; b.owner.stat.healed += add;
          ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: add, t: 2 }); ev({ k: 'ring', x: r1(q.x), y: r1(q.y), r: 18, c: '#7dffa0' });
          dead = true; break;
        }
      }
      if (dead || !FRIENDLY_FIRE || b.holy) continue;
      for (const q of players.values()) { // friendly fire (only when enabled): arrows can hit allies
        if (q === b.owner || q.state !== 0 || Math.hypot(q.x - b.x, q.y - b.y) > PLAYER_R + 3) continue;
        const before = q.hp;
        damagePlayer(q, b.dmg * FF_MULT, b.x - Math.cos(b.a) * 10, b.y - Math.sin(b.a) * 10, true);
        if (q.hp < before) b.owner.ffHits++;
        dead = true;
        break;
      }
    }
    if (!dead) remaining.push(b);
  }
  game.arrows = remaining;
}

