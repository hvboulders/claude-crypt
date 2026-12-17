import { CLASSES, CLS_ARTIFICER, CLS_BARD, DISCORD_VULN, FF_MULT, FRIENDLY_FIRE, NOTE_LIFE, NOTE_PIERCE, NOTE_SPD, PLAYER_R, PYLON_WARD, SCRAP_RATE, SHIELD_KB, SHIELD_MELEE, SONG_GUARD, TILE } from '../config.js';
import { shieldFacing, shieldTake } from './classmoves.js';
import { angDiff, circleHitsWall, ev, game, hasteMul, maxHp, pdm, players, xpNext } from '../core/state.js';
import { r1, r2, rr } from '../core/util.js';
import { ETYPES, SHIELD_ARC, SHIELD_LEAK, SHOPKEEPER, isFloorBoss, resists } from '../data/enemies.js';
import { M } from '../data/modifiers.js';
import { hasRelic } from '../data/relics.js';
import { MARK_BONUS, SKIN_PER } from '../data/teamwork.js';
import { fireArrow, shot } from './abilities.js';
import { sendChecks, takeSneak } from './checks.js';
import { dropScrap, partyHasArtificer, tinker } from './gadgets.js';
import { makeEnemy, say } from './enemies.js';
import { dropLockedRelic, dropRelic } from './relics.js';
import { shrineMsg } from './shrine.js';
import { hurtRaider } from './raid.js';
import { sendRoster } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

// ---------- combat ----------
export function damagePlayer(p, amount, srcX, srcY, isFF, noKb) {
  if (p.state !== 0 || p.hurt > 0 || p.invuln > 0) return;
  if (hasRelic(p, 'mantle') && p.mantle) { // Holy Mantle: the first hit on each floor is blocked
    p.mantle = false; p.hurt = 0.6; p.calm = 0;
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Holy Mantle blocked it!', col: '#fff4b0' });
    return;
  }
  let braced = false;
  if (p.shielding && shieldFacing(p, srcX, srcY)) { braced = true; const raw = amount; amount *= SHIELD_MELEE; shieldTake(p, raw, false); } // the Warrior's raised shield
  if (hasRelic(p, 'wafer')) amount *= 0.75;
  if (p.buff && p.buff.guard > 0) amount *= SONG_GUARD; // the Bard's Aegis Aria
  if (p.ward > 0) amount *= PYLON_WARD; // standing in a Ward Pylon
  if (p.sh.skin) amount *= Math.pow(SKIN_PER, p.sh.skin);
  amount = Math.max(1, Math.round(amount));
  p.stat.taken += Math.min(amount, Math.max(0, p.hp)); // what actually came off their health
  p.hp -= amount; p.calm = 0; p.stealth = 0; // being hit gives you away
  p.hurt = isFF ? 0.2 : 0.35;
  const a = Math.atan2(p.y - srcY, p.x - srcX);
  if (!noKb) { const kb = braced ? 160 * SHIELD_KB : 160; p.kbx += Math.cos(a) * kb; p.kby += Math.sin(a) * kb; }
  ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: amount, t: 1 });
  if (p.hp <= 0 && hasRelic(p, 'cat')) { // Dead Cat: one life saved
    p.relics = p.relics.filter((r) => r !== 'cat');
    p.hp = Math.max(1, Math.round(maxHp(p) * 0.5)); p.invuln = 2;
    ev({ k: 'banner', text: `${p.name}'s Dead Cat saved them!` });
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Dead Cat: 1 life used', col: '#9a8cff' });
    sendRoster();
    return;
  }
  if (p.hp <= 0 && p.sh.phoenix > 0) { // Phoenix Feather: one more chance
    p.sh.phoenix = 0; p.hp = Math.max(1, Math.round(maxHp(p) * 0.4)); p.invuln = 2;
    ev({ k: 'banner', text: `${p.name} rose from the ashes!` });
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Phoenix Feather used', col: '#ff9f43' });
    send(p.client, shrineMsg(p));
    return;
  }
  if (p.hp <= 0) {
    p.hp = 0; p.state = 1; p.downT = 25; p.rev = 0; p.downs++;
    ev({ k: 'msg', text: `${p.name} is down! Stand next to them to revive.` });
  }
}

export function hurtEnemy(e, amt, p, kb, ang, crit) {
  if (!e.alive) return;
  if (e.px) { hurtRaider(e, amt, p, kb, ang); return; } // a raider's stand-in: the blow goes to the raider (see game/raid.js)
  if (p.team && (ETYPES[e.type].boss || e.type === SHOPKEEPER)) return; // raiders leave the floor's boss to the heroes
  if (e.mark) amt *= MARK_BONUS; // a focus mark: the whole party hits it harder
  if (e.vuln > 0) amt *= DISCORD_VULN; // the Bard's Discord
  if (ETYPES[e.type].shield && kb > 0 && !(e.stun > 0) && !(e.frozen > 0) && Math.abs(angDiff(ang, e.a + Math.PI)) < SHIELD_ARC) { // a blow into the shield
    amt *= SHIELD_LEAK;
    if (!(e.blkT > 0)) { e.blkT = 0.25; ev({ k: 'ring', x: r1(e.x + Math.cos(e.a) * 14), y: r1(e.y + Math.sin(e.a) * 14), r: 12, c: '#cfd6e6' }); }
  }
  amt = Math.max(1, Math.round(amt));
  e.hp -= amt;
  const k = resists(e) ? kb * 0.25 : kb;
  e.kbx += Math.cos(ang) * k; e.kby += Math.sin(ang) * k;
  wake(e);
  p.dmgDone += amt; if (e.dummy) e.idle = 0;
  ev({ k: 'dmg', x: r1(e.x), y: r1(e.y - 10), v: amt, t: 0, c: crit ? 1 : 0 });
  if (e.hp > 0 && hasRelic(p, 'frost') && !resists(e) && Math.random() < 0.12) e.frozen = 1.5; // Frostbite
  if (e.hp <= 0) killEnemy(e, p);
}

export function killEnemy(e, p) {
  const T = ETYPES[e.type];
  if (T.rise && !e.rose && !e.summoned) { // a Revenant falls apart rather than dying: hit the bones and it is finished, leave them and it gets up
    e.rose = true; e.down = T.rise; e.hp = 1; e.wind = 0; e.charge = null; e.stun = 0; e.burn = null; e.mark = null; e.cd = 0.6;
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 22, c: '#e8e4d0' });
    return;
  }
  e.alive = false;
  if (T.summon || T.brain) for (const o of game.enemies) if (o.alive && o.owner === e.id) { o.alive = false; ev({ k: 'ring', x: r1(o.x), y: r1(o.y), r: 22, c: '#b070ff' }); } // its skeletons crumble with it
  if (e.summoned) { ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 14, c: '#b070ff' }); return; } // raised minions give no kills, gold, xp or drops
  if (p.team) { ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 14, c: '#ff8a7a' }); return; } // a raider's kill leaves nothing behind for anyone
  p.kills++; game.kills++;
  if (p.cls === 1 && p.chainT > 0) { p.chainT = 0; p.abcd = 0; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: 'Shadowstep ready!', col: '#7ddc6f' }); ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 20, c: '#7ddc6f' }); } // a kill soon after a Shadowstep readies it again
  if (hasRelic(p, 'fangs') && p.state === 0 && p.hp < maxHp(p)) {
    const add = Math.min(3, maxHp(p) - p.hp); p.hp += add;
    ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
  }
  if (game.test) { game.test.kills++; return; } // the testing room: nothing drops and nothing levels the floor
  game.loot.push({ kind: 0, x: e.x, y: e.y, v: Math.round(rr(T.gold[0], T.gold[1]) * game.depth * M().gold) });
  if (partyHasArtificer()) { if (isFloorBoss(e)) dropScrap(e.x, e.y, 3); else if (Math.random() < SCRAP_RATE * M().pick) dropScrap(e.x, e.y, 1); } // scrap, but only when someone can use it
  if (e.type === 3 && Math.random() < 0.05 && dropRelic(e.x, e.y - 12)) ev({ k: 'msg', text: 'The orc was carrying a relic!' });
  const sc = hasRelic(p, 'scav');
  if (Math.random() < (isFloorBoss(e) ? 1 : (sc ? 0.32 : 0.15) * M().pick)) game.loot.push({ kind: 1, x: e.x + 8, y: e.y + 4, v: 35 });
  if (Math.random() < (isFloorBoss(e) ? 1 : (sc ? 0.2 : 0.08) * M().pick)) game.loot.push({ kind: 2, x: e.x - 8, y: e.y + 4, v: 1 });
  if (T.split) { // a Blob bursts into slimes
    for (let i = 0; i < T.split; i++) {
      const a = (i / T.split) * 6.283 + Math.random(), sx = e.x + Math.cos(a) * 11, sy = e.y + Math.sin(a) * 11, ok = !circleHitsWall(sx, sy, 9);
      const s = makeEnemy(0, ok ? sx : e.x, ok ? sy : e.y, Math.max(1, players.size)); s.awake = true; s.hp = s.maxhp = Math.round(s.hp * 0.7); game.enemies.push(s);
    }
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 26, c: '#8be36a' });
  }
  if (e.type === SHOPKEEPER) {
    game.shop.state = 2; game.bossesSlain.push('Shopkeeper'); p.stat.bosses++;
    game.loot.push({ kind: 0, x: e.x + 10, y: e.y, v: 60 * game.depth }, { kind: 2, x: e.x, y: e.y + 10, v: 2 }, { kind: 1, x: e.x, y: e.y - 10, v: 60 });
    // His stash holds the two relics nothing else drops. If both are already taken he leaves an ordinary relic instead.
    const got = [dropLockedRelic(e.x - 16, e.y - 8, 'sale'), dropLockedRelic(e.x + 16, e.y - 8, 'midas')].filter(Boolean);
    if (!got.length) dropRelic(e.x - 12, e.y);
    ev({ k: 'banner', text: 'The shopkeeper is dead!' });
    ev({ k: 'msg', text: got.length ? `The stall is ransacked. His stash held: ${got.join(' and ')}!` : 'The stall is ransacked: grab the loot he was hiding.' });
  }
  if (T.boss) {
    p.stat.bosses++;
    game.bossesSlain.push(T.n);
    for (let i = 0; i < 2; i++) game.loot.push({ kind: 1, x: e.x + rr(-24, 24), y: e.y + rr(-24, 24), v: 35 });
    game.stairs.open = true;
    if (dropRelic(e.x, e.y - 26)) ev({ k: 'msg', text: `The ${T.n} dropped a relic! Grab it before you descend.` });
    ev({ k: 'msg', text: `The ${T.n} falls! The stairs are open: gather your party.` });
    ev({ k: 'banner', text: `The ${T.n} is defeated: find the stairs!` });
  }
  game.xp += T.xp;
  let leveled = false;
  while (game.xp >= xpNext()) {
    leveled = true;
    game.xp -= xpNext();
    game.level++;
    for (const q of players.values()) {
      if (q.state === 0) q.hp = Math.min(maxHp(q), q.hp + Math.round(maxHp(q) * 0.3));
    }
    ev({ k: 'banner', text: `Party level ${game.level}!` });
  }
  if (leveled) for (const q of players.values()) sendChecks(q);
}

export function wake(e) {
  if (e.awake) return;
  e.awake = true;
  if (ETYPES[e.type].mimic) say(e, 'Mimic!', '#ffd34d');
  for (const o of game.enemies) {
    if (o.alive && !o.awake && Math.hypot(o.x - e.x, o.y - e.y) < TILE * 5) { o.awake = true; if (ETYPES[o.type].mimic) say(o, 'Mimic!', '#ffd34d'); }
  }
}

// melee sweep. full = 360 degrees. Hits enemies, and (friendly fire) teammates.
export function meleeHit(p, range, arc, dmg, kb, full, crit, bonus) { // bonus(e): extra damage against one enemy
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    const T = ETYPES[e.type];
    if (d > range + T.r) continue;
    const ang = Math.atan2(dy, dx);
    if (!full && d > T.r + 6 && Math.abs(angDiff(ang, p.a)) > arc / 2) continue;
    hurtEnemy(e, dmg + (bonus ? bonus(e) : 0), p, kb, ang, crit);
  }
  if (FRIENDLY_FIRE) {
    for (const q of players.values()) {
      if (q === p || q.state !== 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d > range + PLAYER_R) continue;
      const ang = Math.atan2(dy, dx);
      if (!full && d > PLAYER_R + 6 && Math.abs(angDiff(ang, p.a)) > arc / 2) continue;
      const before = q.hp;
      damagePlayer(q, dmg * FF_MULT, p.x, p.y, true);
      if (q.hp < before) { q.kbx += Math.cos(ang) * kb * 0.6; q.kby += Math.sin(ang) * kb * 0.6; p.ffHits++; }
    }
  }
}

export function basicAttack(p) {
  const c = CLASSES[p.cls];
  p.cd = c.cd * Math.pow(0.92, p.up.atk) * (hasRelic(p, 'hanger') ? 0.85 : 1) * hasteMul(p);
  const sm = takeSneak(p);
  if (p.cls === CLS_BARD) { shot(p, p.a, { dmg: c.dmg * pdm(p) * sm, life: NOTE_LIFE, spd: NOTE_SPD, kind: 6, pierce: NOTE_PIERCE }); return; } // a note: short-ranged, passes through one enemy
  if (p.cls === CLS_ARTIFICER) tinker(p); // the wrench also repairs your gadgets
  if (c.ranged) { fireArrow(p, p.a, c.dmg * pdm(p) * sm, !!c.bolt); return; }
  const crit = p.cls === 1 && Math.random() < 0.2;
  meleeHit(p, c.range, c.arc, c.dmg * pdm(p) * (crit ? 2 : 1) * sm, c.kb, false, crit);
  ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: c.range, arc: c.arc, c: p.cls });
}

