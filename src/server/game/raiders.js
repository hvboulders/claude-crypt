import { CLASSES, CLS_BRIGAND, CLS_CUTPURSE, CLS_HEXER, CLS_SABOTEUR, DT, HEX_T, HORN_R, HORN_SPD, JAM_R, JAM_T, NET_R, NET_ROOT, BOX_SLOW, BOX_SLOW_THIEF, PLAYER_R, PVP, ROOT_SLOW, SMOKE_R, SMOKE_T, SNARE_MAX, SNARE_R, SNARE_ROOT, SNARE_SLOW, WAIL_R, WAIL_SILENCE, DRAG_SLOW } from '../config.js';
import { angDiff, circleHitsWall, ev, game, maxHp, moveCircle, pdm, players, raiders, wallAt } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { ETYPES, SHOPKEEPER } from '../data/enemies.js';
import { finishPrayer } from './abilities.js';
import { shieldFacing, shieldTake } from './classmoves.js';
import { damagePlayer, hurtEnemy } from './combat.js';
import { sameSide } from './teams.js';

// ---------- the raiding party: their moves ----------
// Raiders are a second team. They move, fight and go down like heroes (and are revived by each other), but live in `raiders`, not `players`, so none of the party's rules touch them.
// Monsters hunt them too. The heroes' attacks reach them through stand-ins (see game/raid.js); everything here is what raiders do to the heroes.
export const STATUS = ['root', 'slow', 'silence', 'hex', 'blind', 'stun'];
export function tickStatus(p) { for (const k of STATUS) if (p[k] > 0) p[k] = Math.max(0, p[k] - DT); if (p.cloak > 0) p.cloak = Math.max(0, p.cloak - DT); }
export const statusBits = (p) => (p.root > 0 ? 1 : 0) | (p.slow > 0 ? 2 : 0) | (p.silence > 0 ? 4 : 0) | (p.hex > 0 ? 8 : 0) | (p.blind > 0 ? 16 : 0) | (p.boxed ? 32 : 0) | (p.cap ? 64 : 0) | (p.stun > 0 ? 128 : 0) | (p.cloak > 0 ? 256 : 0);
const bossish = (e) => !!ETYPES[e.type].boss || e.type === SHOPKEEPER; // raiders leave the floor's boss to the heroes (killing it would leave the stairs shut)
const foesOf = (r) => [...players.values()].filter((q) => q.state === 0 && (!game.sk || q.sk !== r.sk)); // (a skirmish: everyone on another team)
const lookAt = (r, x, y, arc) => Math.abs(angDiff(Math.atan2(y - r.y, x - r.x), r.a)) <= arc / 2;
const slowBy = (r) => (r.slow > 0 ? ROOT_SLOW : 1) * (r.boxed ? (r.cls === CLS_CUTPURSE ? BOX_SLOW_THIEF : BOX_SLOW) : 1) * (r.hostage ? DRAG_SLOW : 1);

function follow(r) { // a raider who is waiting (or who has fallen) watches: the camera sits on a hero, or on a raider still standing
  let t = null;
  if (r.out) t = [...raiders.values()].find((q) => !q.wait && q.state === 0);
  if (!t) t = [...players.values()].find((q) => q.state === 0) || [...players.values()][0];
  if (t) { r.x = t.x; r.y = t.y; r.a = t.a; }
}

// What a raider's blow does to the heroes: damage at PVP strength, and credit when someone goes down
export function hitHero(r, q, dmg) {
  if (q.state !== 0) return false;
  const was = q.hp; damagePlayer(q, Math.max(1, dmg * PVP), r.x, r.y, true);
  if (q.hp < was) { r.rs.dmg += was - q.hp; r.dmgDone += was - q.hp; q.lastHitBy = r; if (q.state === 1) { r.rs.downs++; ev({ k: 'msg', text: `${r.name} (${CLASSES[r.cls].name}) took down ${q.name}!` }); } }
  return q.hp < was;
}
function melee(r, c) {
  const dmg = c.dmg * pdm(r), range = c.range, arc = c.arc;
  ev({ k: 'swing', x: r1(r.x), y: r1(r.y), a: r2(r.a), r: range, arc, c: r.cls });
  for (const e of game.enemies) {
    if (!e.alive || e.px || bossish(e)) continue;
    const d = Math.hypot(e.x - r.x, e.y - r.y); if (d > range + ETYPES[e.type].r || !lookAt(r, e.x, e.y, arc + 0.3)) continue;
    hurtEnemy(e, dmg, r, c.kb, Math.atan2(e.y - r.y, e.x - r.x), false);
  }
  for (const q of foesOf(r)) {
    const d = Math.hypot(q.x - r.x, q.y - r.y); if (d > range + PLAYER_R || !lookAt(r, q.x, q.y, arc + 0.3)) continue;
    if (hitHero(r, q, dmg) && r.cls === CLS_CUTPURSE) { const n = Math.min(q.gold, 2); if (n > 0) { q.gold -= n; r.purse += n; r.rs.stolen += n; } } // quick fingers
  }
}
function shoot(r, c, kind) {
  const cs = Math.cos(r.a), sn = Math.sin(r.a);
  game.rshots.push({ x: r.x + cs * 10, y: r.y + sn * 10, a: r.a, spd: kind === 1 ? 250 : 320, life: kind === 1 ? 0.9 : 0.7, dmg: c.dmg * pdm(r), r: 4, kind, owner: r });
}

// ---------- abilities ----------
function aimPoint(r, d) { return [r.x + Math.cos(r.a) * d, r.y + Math.sin(r.a) * d]; } // abilities land a fixed reach ahead, in the direction you face
function clearPoint(x, y, fromX, fromY) { let px = x, py = y; for (let i = 0; i < 8 && circleHitsWall(px, py, 6); i++) { px = fromX + (px - fromX) * 0.8; py = fromY + (py - fromY) * 0.8; } return [px, py]; }
function ability(r, c) { // E
  const cs = Math.cos(r.a), sn = Math.sin(r.a);
  if (r.cls === CLS_CUTPURSE) { // Smoke Bomb: a cloud that blinds heroes inside it and hides raiders
    r.abcd = c.abcd; const [x, y] = clearPoint(...aimPoint(r, 150), r.x, r.y);
    game.smoke.push({ x, y, r: SMOKE_R, t: SMOKE_T, max: SMOKE_T, sk: r.sk }); ev({ k: 'smoke', x: r1(x), y: r1(y), r: SMOKE_R });
  } else if (r.cls === CLS_BRIGAND) { // Grapple Chain: hooks the first hero along the line and reels them in; a fallen one is grabbed and dragged
    let hit = null, hx = r.x, hy = r.y;
    for (let d = 10; d <= 180 && !hit; d += 6) {
      hx = r.x + cs * d; hy = r.y + sn * d; if (wallAt(hx, hy)) break;
      for (const q of players.values()) if (q.state <= (game.sk ? 0 : 1) && Math.hypot(q.x - hx, q.y - hy) <= PLAYER_R + 5 && !q.cap && (!game.sk || q.sk !== r.sk)) { hit = q; break; }
    }
    r.abcd = hit ? c.abcd : 2.5; ev({ k: 'chain', x: r1(r.x), y: r1(r.y), tx: r1(hx), ty: r1(hy) });
    if (hit) {
      if (hit.state === 1) { if (!hit.draggedBy && !hit.captor) { r.hostage = hit; hit.captor = r; ev({ k: 'msg', text: `${r.name} hooks ${hit.name} and drags them off!` }); } }
      else { const d = Math.hypot(r.x - hit.x, r.y - hit.y) || 1; hit.kbx += ((r.x - hit.x) / d) * 460; hit.kby += ((r.y - hit.y) / d) * 460; hit.root = Math.max(hit.root || 0, 0.8); hitHero(r, hit, c.dmg * pdm(r) * 0.6); }
    }
  } else if (r.cls === CLS_SABOTEUR) { // Snare: a hidden trap on the floor
    r.abcd = c.abcd; const [x, y] = clearPoint(r.x + cs * 40, r.y + sn * 40, r.x, r.y);
    const mine = game.snares.filter((s) => s.owner === r); if (mine.length >= SNARE_MAX) game.snares.splice(game.snares.indexOf(mine[0]), 1);
    game.snares.push({ x, y, r: SNARE_R, owner: r, t: 60, arm: 0.8 }); ev({ k: 'ring', x: r1(x), y: r1(y), r: 14, c: '#9aa4b8' });
  } else if (r.cls === CLS_HEXER) { // Hex: the nearest hero in front of you is cursed, and heals half as well for a while
    let best = null, bd = 230;
    for (const q of foesOf(r)) { const d = Math.hypot(q.x - r.x, q.y - r.y); if (d < bd && lookAt(r, q.x, q.y, 0.9)) { best = q; bd = d; } }
    r.abcd = best ? c.abcd : 1.5;
    if (best) { best.hex = HEX_T; ev({ k: 'hex', x: r1(best.x), y: r1(best.y), fx: r1(r.x), fy: r1(r.y) }); ev({ k: 'pick', x: r1(best.x), y: r1(best.y - 22), txt: 'Hexed!', col: '#c58bff' }); }
  }
}
function secondary(r, c) { // Q
  const cs = Math.cos(r.a), sn = Math.sin(r.a);
  r.cd2max = c.cd2; r.cd2 = c.cd2; r.cd = Math.max(r.cd, 0.25);
  if (r.cls === CLS_CUTPURSE) { // Snatch: lunge forward, and empty the pockets of the first hero you touch
    let hit = null, moved = 0;
    for (let i = 0; i < 12 && !hit; i++) {
      const bx = r.x, by = r.y; moveCircle(r, cs * 7, sn * 7, PLAYER_R); moved += Math.hypot(r.x - bx, r.y - by);
      for (const q of foesOf(r)) if (Math.hypot(q.x - r.x, q.y - r.y) < PLAYER_R * 2 + 2) { hit = q; break; }
      if (Math.hypot(r.x - bx, r.y - by) < 3) break;
    }
    ev({ k: 'trail', x: r1(r.x), y: r1(r.y), a: r2(r.a) });
    if (hit) {
      const n = Math.min(hit.gold, Math.max(8, Math.round(hit.gold * 0.15))); hit.gold -= n; r.purse += n; r.rs.stolen += n; hitHero(r, hit, c.dmg * pdm(r) * 0.7);
      ev({ k: 'pick', x: r1(hit.x), y: r1(hit.y - 22), txt: n ? `-${n} gold!` : 'Empty pockets', col: '#ffd34d' });
    } else r.cd2 = 1.2;
  } else if (r.cls === CLS_BRIGAND) { // Net: roots every hero in the area
    const [x, y] = clearPoint(...aimPoint(r, 150), r.x, r.y); let n = 0;
    for (const q of foesOf(r)) if (Math.hypot(q.x - x, q.y - y) <= NET_R + PLAYER_R) { q.root = Math.max(q.root || 0, NET_ROOT); q.slow = Math.max(q.slow || 0, NET_ROOT + 1.5); n++; }
    ev({ k: 'net', x: r1(x), y: r1(y), r: NET_R }); if (!n) r.cd2 = 2.5;
  } else if (r.cls === CLS_SABOTEUR) { // Jam: gadgets near the point go dead for a while
    const [x, y] = clearPoint(...aimPoint(r, 150), r.x, r.y); let n = 0;
    for (const g of game.gadgets) if (Math.hypot(g.x - x, g.y - y) <= JAM_R && (!game.sk || g.owner.sk !== r.sk)) { g.jam = JAM_T; n++; }
    ev({ k: 'jam', x: r1(x), y: r1(y), r: JAM_R, n }); if (!n) r.cd2 = 2;
  } else if (r.cls === CLS_HEXER) { // Wail: breaks prayers, flames, drawn bows and songs, and silences abilities for a moment
    let n = 0;
    for (const q of foesOf(r)) {
      if (Math.hypot(q.x - r.x, q.y - r.y) > WAIL_R) continue;
      if (q.qte) finishPrayer(q, 'fizzle'); q.flame = null; q.draw = 0; q.fHold = 0; q.silence = Math.max(q.silence || 0, WAIL_SILENCE); n++;
    }
    ev({ k: 'wail', x: r1(r.x), y: r1(r.y), r: WAIL_R }); if (!n) r.cd2 = 2;
  }
}

// ---------- shots, smoke and snares ----------
export function updateRaidThings() {
  const keep = [];
  for (const s of game.rshots) { // knives and hex bolts
    s.life -= DT; if (s.life <= 0) continue;
    let dead = false; const cs = Math.cos(s.a), sn = Math.sin(s.a), sl = (s.spd * DT) / 3;
    for (let i = 0; i < 3 && !dead; i++) {
      s.x += cs * sl; s.y += sn * sl;
      if (wallAt(s.x, s.y)) { dead = true; break; }
      for (const q of players.values()) {
        if (q.state !== 0 || (game.sk && q.sk === s.owner.sk) || Math.hypot(q.x - s.x, q.y - s.y) > PLAYER_R + s.r) continue;
        dead = true;
        if (shieldFacing(q, s.x - cs * 10, s.y - sn * 10)) { shieldTake(q, s.dmg * PVP, true); break; }
        if (hitHero(s.owner, q, s.dmg) && s.kind === 0) q.slow = Math.max(q.slow || 0, 1.2); // a thrown knife slows
        break;
      }
      if (dead) break;
      for (const e of game.enemies) {
        if (!e.alive || e.px || bossish(e) || Math.hypot(e.x - s.x, e.y - s.y) > ETYPES[e.type].r + s.r) continue;
        hurtEnemy(e, s.dmg, s.owner, 40, s.a, false); dead = true; break;
      }
    }
    if (!dead) keep.push(s);
  }
  game.rshots = keep;
  game.smoke = game.smoke.filter((z) => (z.t -= DT) > 0);
  for (const z of game.smoke) {
    if (game.sk) { // a skirmish: the cloud blinds the other teams and hides its own
      for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - z.x, q.y - z.y) <= z.r) { if (q.sk === z.sk) q.cloak = 0.4; else q.blind = Math.max(q.blind || 0, 0.4); }
      continue;
    }
    for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - z.x, q.y - z.y) <= z.r) q.blind = Math.max(q.blind || 0, 0.4);
    for (const r of raiders.values()) if (!r.wait && Math.hypot(r.x - z.x, r.y - z.y) <= z.r) r.cloak = 0.4;
  }
  game.snares = game.snares.filter((s) => {
    s.t -= DT; if (s.t <= 0 || !s.owner || s.owner.wait) return false;
    if (s.arm > 0) { s.arm -= DT; return true; }
    for (const q of players.values()) {
      if (q.state !== 0 || (game.sk && q.sk === s.owner.sk) || Math.hypot(q.x - s.x, q.y - s.y) > s.r + PLAYER_R * 0.6) continue;
      q.root = Math.max(q.root || 0, SNARE_ROOT); q.slow = Math.max(q.slow || 0, SNARE_SLOW);
      ev({ k: 'snare', x: r1(s.x), y: r1(s.y) }); ev({ k: 'pick', x: r1(q.x), y: r1(q.y - 22), txt: 'Snared!', col: '#9aa4b8' });
      hitHero(s.owner, q, 10);
      return false;
    }
    return true;
  });
}

// ---------- the update ----------
// one raider's turn (a raid's raiders, or a skirmish fighter of a raider class)
export function actRaider(r, live) {
  const c = CLASSES[r.cls];
  r.cd = Math.max(0, r.cd - DT); r.abcd = Math.max(0, r.abcd - DT); r.cd2 = Math.max(0, (r.cd2 || 0) - DT); r.hurt = Math.max(0, r.hurt - DT); r.invuln = Math.max(0, r.invuln - DT);
  r.calm = (r.calm || 0) + DT; tickStatus(r);
  if (r.state !== 0) { r.abTap = 0; r.sTap = 0; return; }
  if (Math.abs(r.kbx) > 1 || Math.abs(r.kby) > 1) { moveCircle(r, r.kbx * DT, r.kby * DT, PLAYER_R); r.kbx *= 0.8; r.kby *= 0.8; }
  const held = r.root > 0 || r.stun > 0, { mx, my } = r.input, len = Math.hypot(mx, my);
  const horn = live.some((q) => q.cls === CLS_HEXER && sameSide(r, q) && Math.hypot(q.x - r.x, q.y - r.y) <= HORN_R); // the Hexer's Warhorn (covers the Hexer too)
  if (len > 0 && !held) { const sp = c.spd * (horn ? HORN_SPD : 1) * slowBy(r); moveCircle(r, (mx / len) * sp * DT, (my / len) * sp * DT, PLAYER_R); }
  r.a = r.input.a;
  const busy = r.stun > 0;
  if (r.input.f && r.cd <= 0 && !busy && !r.hostage) { r.cd = c.cd; if (c.ranged) shoot(r, c, r.cls === CLS_HEXER ? 1 : 0); else melee(r, c); }
  if ((r.input.ab || r.abTap) && r.abcd <= 0 && !(r.silence > 0) && !busy && !r.hostage) { r.abcd = c.abcd; ability(r, c); }
  r.abTap = 0;
  if ((r.input.s || r.sTap) && r.cd2 <= 0 && !(r.silence > 0) && !busy && !r.hostage) secondary(r, c);
  r.sTap = 0;
}
export function updateRaiders() {
  if (!raiders.size) return;
  const live = [...raiders.values()].filter((q) => !q.wait && q.state === 0);
  for (const r of raiders.values()) {
    if (r.wait) { follow(r); continue; }
    actRaider(r, live);
  }
  // fallen raiders: another raider standing over them revives them; otherwise they bleed out and are out for the raid
  for (const d of raiders.values()) {
    if (d.wait || d.state !== 1) continue;
    const helper = live.some((q) => q !== d && Math.hypot(q.x - d.x, q.y - d.y) < 30);
    if (helper) { d.rev += DT / 3; if (d.rev >= 1) { d.state = 0; d.hp = Math.round(maxHp(d) * 0.4); d.invuln = 1.5; d.rev = 0; d.revived++; ev({ k: 'msg', text: `${d.name} is back on their feet!` }); } }
    else { d.rev = Math.max(0, d.rev - DT / 6); d.downT -= DT; if (d.downT <= 0) { d.out = 1; d.wait = 1; d.state = 4; d.hp = 0; if (d.purse > 0) { game.loot.push({ kind: 0, x: d.x, y: d.y, v: d.purse }); d.purse = 0; } ev({ k: 'msg', text: `${d.name} (${CLASSES[d.cls].name}) is out of the raid` }); } }
  }
}
