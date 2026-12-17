// The newer tricks of the older classes: the Warrior's raised shield, the Ranger's drawn bow, the Cleric's consecrated ground, the Rogue's Shadowstep chain.
import { CLASSES, DRAW_DELAY, DRAW_DMG, DRAW_FULL, DRAW_MIN, DRAW_PIERCE, DRAW_SPD, DT, HOLY_REVIVE_HP, SANCT_HEAL, SANCT_HEAL_LVL, SANCT_R, SANCT_TIME, SHIELD_CAP, SHIELD_HALF, SHIELD_HOLD, SHIELD_LOCK, SHIELD_PROJ, SHIELD_REGEN, ARROW_LIFE, ARROW_SPEED } from '../config.js';
import { angDiff, ev, game, hexMul, maxHp, pdm, players, wallAt } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { takeSneak } from './checks.js';
import { basicAttack } from './combat.js';
import { secondaryAttack } from './abilities.js';
import { sameSide } from './teams.js';

// ---------- Warrior: the raised shield ----------
export const shieldCap = (p) => maxHp(p) * SHIELD_CAP;
export const shieldFacing = (p, x, y) => !!p.shielding && Math.abs(angDiff(Math.atan2(y - p.y, x - p.x), p.a)) <= SHIELD_HALF; // is that point in front of the raised shield?
export function shieldTake(p, raw, proj) { // the shield soaks `raw` damage (half as much of a projectile); a full meter breaks it
  p.shHeat = Math.min(shieldCap(p), (p.shHeat || 0) + raw * (proj ? SHIELD_PROJ : 1));
  ev({ k: 'shblock', x: r1(p.x + Math.cos(p.a) * 20), y: r1(p.y + Math.sin(p.a) * 20), a: r2(p.a) });
  if (p.shHeat >= shieldCap(p) - 0.01) {
    p.shielding = 0; p.shLock = SHIELD_LOCK; p.cd = Math.max(p.cd, 0.8);
    ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 30, c: '#ff6b5a' });
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: 'Shield broken!', col: '#ff6b5a' });
  }
}
export function updateShield(p) { // Q: a tap bashes (when it is let go), a hold raises the shield for as long as it is held
  p.shHeat = p.shHeat || 0; p.shLock = Math.max(0, (p.shLock || 0) - DT);
  const held = !!p.input.s, tapped = !!p.sTap, busy = !!(p.qte || p.flame || p.drag);
  p.sTap = 0;
  if (busy) p.shielding = 0;
  if (!p.shPress && (held || tapped) && !busy) { p.shPress = 1; p.shT = 0; }
  if (p.shPress) {
    if (held) {
      p.shT += DT;
      if (!p.shielding && p.shT >= SHIELD_HOLD && p.shLock <= 0 && !busy) { p.shielding = 1; ev({ k: 'ring', x: r1(p.x + Math.cos(p.a) * 18), y: r1(p.y + Math.sin(p.a) * 18), r: 14, c: '#cfd6e6' }); }
    } else {
      const was = p.shielding || p.shT >= SHIELD_HOLD; p.shPress = 0; p.shielding = 0;
      if (!was && p.cd2 <= 0 && !busy) secondaryAttack(p); // a quick tap is still the bash
    }
  }
  if (!p.shielding) p.shHeat = Math.max(0, p.shHeat - shieldCap(p) * SHIELD_REGEN * DT);
}

// ---------- Ranger: drawing the bow ----------
export function updateDraw(p) { // the attack button: the press shoots as always; keep holding and the bow is drawn, let go to loose a heavier arrow
  const held = !!p.input.f;
  if (!held) {
    if (p.draw > 0 && p.draw >= DRAW_MIN && p.state === 0) fireDrawn(p);
    p.draw = 0; p.fHold = 0; return;
  }
  const rising = !p.fHold; p.fHold = (p.fHold || 0) + DT;
  if (rising && p.cd <= 0) basicAttack(p);
  if (p.fHold >= DRAW_DELAY) p.draw = (p.draw || 0) + DT;
}
function fireDrawn(p) {
  const c = CLASSES[p.cls], frac = Math.min(1, p.draw / DRAW_FULL), full = frac >= 0.99, sm = takeSneak(p);
  let x = p.x + Math.cos(p.a) * 12, y = p.y + Math.sin(p.a) * 12; if (wallAt(x, y)) { x = p.x; y = p.y; }
  game.arrows.push({ x, y, a: p.a, owner: p, dmg: c.dmg * pdm(p) * sm * (1 + DRAW_DMG * frac), life: ARROW_LIFE * 1.35, spd: ARROW_SPEED * DRAW_SPD, kind: 8, pierce: Math.round(frac * DRAW_PIERCE), lodgeN: full ? 2 : 1, crit: full });
  p.cd = c.cd * 1.3;
  ev({ k: 'ring', x: r1(p.x + Math.cos(p.a) * 16), y: r1(p.y + Math.sin(p.a) * 16), r: full ? 22 : 14, c: full ? '#9be9ff' : '#cfd6e6' });
}

// ---------- Cleric: consecrated ground ----------
export function spawnSanct(p) { // a perfect Prayer leaves it where the Cleric stood (one at a time per Cleric)
  game.sanct = game.sanct.filter((z) => z.owner !== p);
  game.sanct.push({ x: p.x, y: p.y, r: SANCT_R, t: SANCT_TIME, max: SANCT_TIME, owner: p, tk: 0.5 });
}
export const inSanct = (q) => game.sanct.some((z) => Math.hypot(q.x - z.x, q.y - z.y) <= z.r);
export function updateSanct() {
  if (!game.sanct.length) return;
  const keep = [];
  for (const z of game.sanct) {
    z.t -= DT; if (z.t <= 0 || !players.has(z.owner.id)) continue;
    z.tk -= DT;
    if (z.tk <= 0) {
      z.tk += 0.5;
      const heal = Math.max(1, Math.round((SANCT_HEAL + SANCT_HEAL_LVL * game.level) * 0.5));
      for (const q of players.values()) {
        if (q.state !== 0 || q.hp >= maxHp(q) || !sameSide(z.owner, q) || Math.hypot(q.x - z.x, q.y - z.y) > z.r) continue;
        const add = Math.min(maxHp(q) - q.hp, Math.round(heal * hexMul(q))); q.hp += add; if (q !== z.owner) z.owner.stat.healed += add;
        ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: add, t: 2 });
      }
    }
    keep.push(z);
  }
  game.sanct = keep;
}
export function raiseDowned(by, q) { // the holy bolt reaches a downed ally: they get up (partly healed)
  q.state = 0; q.hp = Math.max(1, Math.round(maxHp(q) * HOLY_REVIVE_HP)); q.invuln = 1.5; q.rev = 0; q.revived++;
  ev({ k: 'msg', text: `${q.name} was raised by ${by.name}'s holy light!` });
  ev({ k: 'ring', x: r1(q.x), y: r1(q.y), r: 26, c: '#ffe27a' });
}
