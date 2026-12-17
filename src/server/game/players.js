import { PARTY_CLASSES, CLASSES, BOX_SLOW, ROOT_SLOW, SKEWER_CD_LEFT, SKEWER_CRASH, SKEWER_RELEASE_STUN, SKEWER_STUN, CLS_ARTIFICER, CLS_BARD, DRAG_SLOW, DRAW_SLOW, SHIELD_SLOW, DT, SONG_HASTE, LUNGE_MAX, LUNGE_PER_HIT, LUNGE_SPD, LUNGE_TURN, PLAYER_R, QTE_DUR } from '../config.js';
import { adrenaline, angDiff, circleHitsWall, ev, game, maxHp, moveCircle, players } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { HZ } from '../data/biomes.js';
import { CHECKS } from '../data/checks.js';
import { ETYPES, resists } from '../data/enemies.js';
import { M } from '../data/modifiers.js';
import { hasRelic } from '../data/relics.js';
import { updateBuild } from './gadgets.js';
import { inSanct, updateDraw, updateShield } from './classmoves.js';
import { finishPrayer, flameTick, secondaryAttack, useAbility } from './abilities.js';
import { tickBard } from './songs.js';
import { actRaider, tickStatus } from './raiders.js';
import { sameSide } from './teams.js';
import { placeBomb } from './bombs.js';
import { CHECK_RUN, rollCheck } from './checks.js';
import { basicAttack, hurtEnemy } from './combat.js';

// ---------- simulation ----------
// The skewered enemy is driven into a wall: a critical hit, a stun, and the Lancer's cooldowns drop
function skewerCrash(p, L, e) {
  const sx = e.x, sy = e.y;
  hurtEnemy(e, L.dmg * SKEWER_CRASH, p, 0, L.a, true);
  if (e.alive) { e.stun = Math.max(e.stun || 0, SKEWER_STUN); e.skew = null; }
  L.sk = null; if (e.skew === p) e.skew = null;
  p.abcd *= SKEWER_CD_LEFT; p.cd2 = (p.cd2 || 0) * SKEWER_CD_LEFT; p.cd *= SKEWER_CD_LEFT;
  ev({ k: 'crash', x: r1(sx + L.dx * 10), y: r1(sy + L.dy * 10), a: r2(L.a) });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: 'Impaled!', col: '#ffa24d' });
}
export function updatePlayers() {
  const sk = !!game.sk, all = sk ? game.enemies : null, live = sk ? [...players.values()].filter((q) => q.state === 0) : null;
  for (const p of players.values()) {
    if (sk) { // a skirmish: raider classes take their own turn, and each fighter's attacks see only the other teams' stand-ins (so a friend is never struck, stunned or rooted by them)
      if (p.cls >= PARTY_CLASSES) { actRaider(p, live); continue; }
      game.enemies = all.filter((e) => !e.px || e.px.sk !== p.sk);
    }
    p.cd = Math.max(0, p.cd - DT); p.abcd = Math.max(0, p.abcd - DT); p.cd2 = Math.max(0, (p.cd2 || 0) - DT);
    p.hurt = Math.max(0, p.hurt - DT); p.invuln = Math.max(0, p.invuln - DT); p.bombCd = Math.max(0, p.bombCd - DT);
    p.stealth = Math.max(0, p.stealth - DT); if (p.chainT > 0) p.chainT -= DT;
    tickBard(p); tickStatus(p);
    p.calm = (p.calm || 0) + DT;
    if (hasRelic(p, 'ring') && p.state === 0 && p.calm >= 4 && p.hp < maxHp(p)) { // Ring of Regeneration
      p.regen = (p.regen || 0) + DT;
      if (p.regen >= 1) { p.regen -= 1; p.hp = Math.min(maxHp(p), p.hp + 1); ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: 1, t: 2 }); }
    } else p.regen = 0;
    if (M().regen && p.state === 0 && p.hp < maxHp(p)) { // Hallowed
      p.hreg = (p.hreg || 0) + DT;
      if (p.hreg >= 2) { p.hreg -= 2; const add = Math.min(maxHp(p) - p.hp, Math.max(1, Math.round(maxHp(p) * 0.01))); p.hp += add; ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 }); }
    }
    for (const k in p.ckCd) if (p.ckCd[k] > 0) p.ckCd[k] -= DT;
    const wantBomb = p.wantBomb; p.wantBomb = false;
    if (p.state !== 0) { p.dash = null; p.lunge = null; p.qte = null; p.flame = null; p.bld = 0; p.abTap = 0; p.sTap = 0; p.shielding = 0; p.shPress = 0; p.draw = 0; p.fHold = 0; p.chainT = 0; continue; } // (a press made while downed must not fire on the revive)
    const c = CLASSES[p.cls];
    if (Math.abs(p.kbx) > 1 || Math.abs(p.kby) > 1) { moveCircle(p, p.kbx * DT, p.kby * DT, PLAYER_R); p.kbx *= 0.8; p.kby *= 0.8; }
    if (p.lunge) {
      const L = p.lunge;
      const da = angDiff(p.input.a, L.a); L.a += Math.max(-LUNGE_TURN * DT, Math.min(LUNGE_TURN * DT, da)); // steer toward where you are aiming
      L.dx = Math.cos(L.a); L.dy = Math.sin(L.a);
      const step = Math.min(L.left, LUNGE_SPD * DT), bx = p.x, by = p.y;
      moveCircle(p, L.dx * step, L.dy * step, PLAYER_R);
      const moved = Math.hypot(p.x - bx, p.y - by);
      p.invuln = Math.max(p.invuln, 0.12); // the charge can't be interrupted
      for (const e of game.enemies) { // pierce: every enemy touched is hit once, and each one extends the charge
        if (!e.alive || L.hit.has(e.id) || Math.hypot(e.x - p.x, e.y - p.y) > ETYPES[e.type].r + PLAYER_R + 8) continue;
        L.hit.add(e.id);
        hurtEnemy(e, L.dmg, p, L.sk || resists(e) ? 150 : 0, Math.atan2(L.dy, L.dx), false);
        L.left = Math.min(L.left + LUNGE_PER_HIT, LUNGE_MAX - L.dist);
        if (!L.sk && e.alive && !resists(e)) { // the first one hit is skewered: carried on the spear point (bosses are too big)
          L.sk = e; e.skew = p; e.kbx = e.kby = 0; e.wind = 0; e.charge = null; e.sp = null; e.hop = null; L.sx = e.x; L.sy = e.y;
          ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 18, c: '#ffcf9a' });
        }
      }
      let crashed = false;
      if (L.sk) {
        const e = L.sk;
        if (!e.alive || e.skew !== p) L.sk = null; // killed on the way (a gadget, a fire pool...)
        else {
          const off = PLAYER_R + ETYPES[e.type].r - 2, tx = p.x + L.dx * off, ty = p.y + L.dy * off;
          if (circleHitsWall(tx, ty, ETYPES[e.type].r * 0.8)) { crashed = true; p.x = bx; p.y = by; } // it hit the wall first: back to where the spear last was clear
          else { e.x = tx; e.y = ty; e.a = L.a; L.sx = tx; L.sy = ty; e.kbx = e.kby = 0; if (moved < step * 0.4) crashed = true; }
          if (crashed) skewerCrash(p, L, e);
        }
      }
      L.dist += moved; L.left -= moved;
      ev({ k: 'trail', x: r1(p.x), y: r1(p.y), a: r2(L.a) });
      if (crashed || L.left <= 0.5 || moved < step * 0.4) { p.lunge = null; if (L.sk && L.sk.skew === p) { L.sk.skew = null; L.sk.stun = Math.max(L.sk.stun || 0, SKEWER_RELEASE_STUN); } } // out of reach, or stopped by a wall (the skewered one drops off)
    } else if (p.dash) {
      moveCircle(p, p.dash.dx * p.dash.spd * DT, p.dash.dy * p.dash.spd * DT, PLAYER_R);
      p.dash.t -= DT;
      if (p.dash.t <= 0) {
        const vanish = p.dash.vanish; p.dash = null;
        if (vanish) rollCheck(p, CHECKS.find((x) => x.id === 'stealth'), CHECK_RUN.stealth, true); // Shadowstep: slip out of sight, if the dice allow
      }
    } else {
      const { mx, my } = p.input, len = Math.hypot(mx, my);
      const sp = c.spd * (1 + 0.06 * p.up.spd) * (hasRelic(p, 'mushroom') ? 1.08 : 1) * (hasRelic(p, 'boots') ? 1.18 : 1) * (adrenaline(p) ? 1.15 : 1) * (p.qte ? 0.55 : 1) * (p.flame ? 0.6 : 1) * (p.drag ? DRAG_SLOW : 1) * (p.shielding ? SHIELD_SLOW : 1) * (p.draw > 0 ? DRAW_SLOW : 1) * (p.inMire ? HZ.mire.slow : 1) * (p.buff.haste > 0 ? SONG_HASTE : 1) * (p.cls === CLS_BARD && p.input.ab ? 0 : 1); // praying and flame-throwing slow you
      const spx = sp * (p.slow > 0 ? ROOT_SLOW : 1) * (p.boxed ? BOX_SLOW : 1); // (a raider's net or snare slows you; the strongbox is heavy)
      if (len > 0 && !(p.root > 0)) moveCircle(p, (mx / len) * spx * DT, (my / len) * spx * DT, PLAYER_R);
    }
    p.a = p.lunge ? p.lunge.a : p.input.a;
    if (p.qte) { p.qte.t += DT; if (p.qte.t >= QTE_DUR) finishPrayer(p, 'fizzle'); } // too late
    if (p.flame) { p.flame.t -= DT; p.flame.tk -= DT; if (p.flame.tk <= 0) { p.flame.tk += 0.1; flameTick(p); } if (p.flame.t <= 0) p.flame = null; }
    const playing = (p.cls === CLS_BARD && p.input.ab) || p.drag; // a Bard who is playing a song, or anyone dragging a teammate, does not fight
    if (p.cls === CLS_ARTIFICER) updateBuild(p);
    if (p.cls === 3) { if (playing || p.qte || p.flame) { p.draw = 0; p.fHold = 0; } else updateDraw(p); } // the Ranger: tap to shoot, hold to draw (see classmoves.js)
    else if (p.input.f && p.cd <= 0 && !p.qte && !p.flame && !playing && !p.carry && !p.shielding) basicAttack(p); // (an Artificer carrying a gadget keeps the wrench down) // no swinging while you pray or breathe fire
    if ((p.input.ab || p.abTap) && p.abcd <= 0 && p.cls !== CLS_BARD && p.cls !== CLS_ARTIFICER && !p.drag && !(p.silence > 0)) useAbility(p); // (a Hexer's Wail silences abilities for a moment)
    p.abTap = 0;
    if (p.cls === 0) updateShield(p); // the Warrior: tap Q to bash, hold it to raise the shield
    else if ((p.input.s || p.sTap) && p.cd2 <= 0 && !p.qte && !p.flame && !playing && !(p.draw > 0) && !(p.silence > 0)) secondaryAttack(p);
    p.sTap = 0;
    if (wantBomb && p.bombCd <= 0) placeBomb(p);
  }
  if (sk) game.enemies = all;
  // downed players: bleed out unless someone is reviving them
  for (const d of players.values()) {
    if (d.state !== 1) continue;
    let helper = false;
    for (const q of players.values()) if (q.state === 0 && sameSide(q, d) && Math.hypot(q.x - d.x, q.y - d.y) < 30) { helper = true; break; }
    if (helper) {
      d.rev += DT / 3;
      if (d.rev >= 1) {
        d.state = 0; d.hp = Math.round(maxHp(d) * 0.4); d.invuln = 1.5; d.rev = 0; d.revived++; d.cap = null; d.captor = null; // (a hostage rescued from the cage, or from a raider's grip)
        ev({ k: 'msg', text: `${d.name} is back on their feet!` });
      }
    } else {
      d.rev = Math.max(0, d.rev - DT / 6);
      if (!inSanct(d) && !d.cap && !d.captor) d.downT -= DT; // consecrated ground holds off bleeding out, and a hostage does not bleed
      if (d.downT <= 0) { d.state = 2; d.hp = 0; if (!sk) ev({ k: 'msg', text: `${d.name} bled out (returns next floor)` }); }
    }
  }
}

