import { BURN_TICK, DISCORD_SLOW, DT, PLAYER_R, STEALTH_SEE, STEALTH_SEE_BOSS, TILE } from '../config.js';
import { angDiff, circleHitsWall, ev, game, isWallTile, los, moveCircle, players, raiders, wallAt } from '../core/state.js';
import { r1, rnd } from '../core/util.js';
import { ETYPES, HOP_AIR, SENT_TURN, SHOPKEEPER, SUMMON_CAP, resists } from '../data/enemies.js';
import { M } from '../data/modifiers.js';
import { hasRelic } from '../data/relics.js';
import { BOSS_HP_MULT, bossNpMul } from '../data/shop.js';
import { damagePlayer, hurtEnemy, wake } from './combat.js';
import { shieldFacing, shieldTake } from './classmoves.js';
import { isBossLike } from '../world/dungeon.js';

export function makeEnemy(type, x, y, np) {
  const T = ETYPES[type], big = isBossLike(type);
  const hp = Math.round(T.hp * (1 + 0.3 * (game.depth - 1)) * (big ? BOSS_HP_MULT * bossNpMul(np) : (1 + 0.18 * (np - 1)) * M().hp));
  return {
    id: game.nextEid++, type, x, y, hp, maxhp: hp, np, dmg: Math.round(T.dmg * (1 + 0.12 * (game.depth - 1)) * M().dmg),
    alive: true, awake: false, wind: 0, cd: Math.random(), kbx: 0, kby: 0, a: T.shield ? Math.random() * 6.283 - 3.1416 : 0,
  };
}
export function pickType(depth) {
  // slime, skeleton, bat, orc, (warden and shopkeeper never come from the pool), then the specials which unlock a floor at a time
  const w = [50, 30 + depth * 3, 20, depth >= 2 ? 10 + depth * 5 : 0, 0, 0,
    depth >= 2 ? 14 + depth * 2 : 0,  // archer
    depth >= 3 ? 8 + depth * 2 : 0,   // cultist
    depth >= 2 ? 10 + depth * 2 : 0,  // boar
    depth >= 2 ? 12 + depth * 2 : 0,  // fuse imp
    depth >= 2 ? 10 + depth * 2 : 0,  // blob
    depth >= 4 ? 2 + depth : 0];  // necromancer (rarer: each one fields up to four skeletons)
  const mx = game.biome && game.biome.mix; if (mx) for (let i = 0; i < w.length; i++) w[i] *= mx[i]; // the biome's monster mix
  while (w.length < ETYPES.length) w.push(0);
  for (let i = 18; i < ETYPES.length; i++) { const N = ETYPES[i]; if (game.biome && N.home === game.biome.id && !(N.cap && game.enemies.filter((o) => o.type === i).length >= N.cap)) w[i] = N.wt(depth); } // the biome's own natives (a few kinds are capped per floor)
  let t = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { if ((t -= w[i]) < 0) return i; }
  return 0;
}
export const roomPoint = (room) => {
  let x = 0, y = 0;
  for (let i = 0; i < 30; i++) {
    x = (room.x + 1 + rnd(room.w - 2) + 0.5) * TILE; y = (room.y + 1 + rnd(room.h - 2) + 0.5) * TILE;
    if (!isWallTile(Math.floor(x / TILE), Math.floor(y / TILE))) break; // not inside a rock
  }
  return { x, y };
};


export function thorns(p, e) { // Spiked Collar: whoever hurt you in melee takes some of it back
  if (e.alive && hasRelic(p, 'thorns')) hurtEnemy(e, e.dmg * 0.6, p, 60, Math.atan2(e.y - p.y, e.x - p.x), false);
}
export function enemyStrike(e) {
  const T = ETYPES[e.type];
  ev({ k: 'estrike', x: r1(e.x), y: r1(e.y), r: T.reach });
  for (const p of everyone()) {
    if (p.state !== 0) continue;
    if (Math.hypot(p.x - e.x, p.y - e.y) <= T.reach + 4) { const before = p.hp; damagePlayer(p, e.dmg, e.x, e.y, false); if (p.hp < before) thorns(p, e); }
  }
}
// What an enemy does when its wind-up ends (melee types just strike)
export function enemyAct(e) {
  const T = ETYPES[e.type], cs = Math.cos(e.a), sn = Math.sin(e.a);
  if (T.shot) {
    let x = e.x + cs * 12, y = e.y + sn * 12; if (wallAt(x, y)) { x = e.x; y = e.y; }
    game.eshots.push({ x, y, a: e.a, spd: T.shot.spd, dmg: e.dmg, life: T.shot.life, r: T.shot.r, kind: T.shot.kind });
  } else if (T.charge) {
    e.charge = { dx: cs, dy: sn, t: T.charge.time, spd: T.charge.spd * (e.rage ? 1.15 : 1), sw: T.charge.sw };
  } else if (T.summon) {
    const alive = game.enemies.filter((o) => o.alive && o.owner === e.id).length;
    for (let i = 0, made = 0; i < 12 && made < T.summon && alive + made < SUMMON_CAP; i++) {
      const a = Math.random() * 6.283, sx = e.x + Math.cos(a) * 26, sy = e.y + Math.sin(a) * 26;
      if (circleHitsWall(sx, sy, 10)) continue;
      const m = makeEnemy(1, sx, sy, Math.max(1, players.size)); m.summoned = true; m.owner = e.id; m.awake = true; m.hp = m.maxhp = Math.round(m.hp * 0.55);
      game.enemies.push(m); made++;
      ev({ k: 'ring', x: r1(sx), y: r1(sy), r: 16, c: '#b070ff' });
    }
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 34, c: '#b070ff' });
  } else if (T.pod) {
    ringShots(e, game.depth >= 8 ? 8 : 6, Math.random() * 6.283, 100, 2.4, 5, e.dmg, 3);
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 20, c: '#8be36a' });
  } else if (T.hop && e.hopTo) {
    const [x1, y1] = e.hopTo; e.hopTo = null;
    e.hop = { x0: e.x, y0: e.y, x1, y1, t: HOP_AIR, tot: HOP_AIR };
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 16, c: '#8be36a' });
  } else if (T.boom) {
    enemyStrike(e);
    ev({ k: 'blast', x: r1(e.x), y: r1(e.y), r: T.reach });
    if (e.alive) { e.alive = false; e.hp = 0; } // spent (no kill credit, no drops)
  } else {
    enemyStrike(e);
    if (e.type === SHOPKEEPER) { e.combo = ((e.combo || 0) + 1) % 2; if (e.combo) e.cdOv = 0.18; } // two quick cleaver swings, then a breather
  }
}

// ---------- enemy projectiles (archer arrows, cultist orbs) ----------
export function updateEShots() {
  if (!game.eshots.length) return;
  const keep = [];
  for (const s of game.eshots) {
    s.life -= DT;
    if (s.life <= 0) continue;
    let dead = false;
    const steps = 3, sl = (s.spd * DT) / steps, cs = Math.cos(s.a), sn = Math.sin(s.a);
    for (let i = 0; i < steps && !dead; i++) {
      s.x += cs * sl; s.y += sn * sl;
      if (wallAt(s.x, s.y)) { dead = true; break; }
      for (const p of everyone()) {
        if (p.state !== 0 || Math.hypot(p.x - s.x, p.y - s.y) > PLAYER_R + s.r) continue;
        if (shieldFacing(p, s.x - cs * 10, s.y - sn * 10)) { shieldTake(p, s.dmg, true); dead = true; break; } // soaked by a raised shield
        damagePlayer(p, s.dmg, s.x - cs * 10, s.y - sn * 10, false); dead = true; break;
      }
    }
    if (!dead) keep.push(s);
  }
  game.eshots = keep;
}


// ---------- boss brains ----------
// Floor bosses and the shopkeeper run a small state machine on top of the normal enemy AI. A brain's think() may start a "special" (e.sp: which one and
// how long its wind-up is). While one is running the boss stands its ground; end() fires it. Ground attacks are telegraphed with game.tele circles that
// hurt whoever is inside when they land. When think() returns false the boss simply does its usual thing (walks up, swings, shoots).
export const rageNow = (e) => e.hp < e.maxhp * 0.5;
export function addTele(x, y, r, t, dmg, col, o) { game.tele.push(Object.assign({ x, y, r, t, max: t, dmg, col: col || 0 }, o || {})); }
export function updateTele() {
  if (!game.tele.length) return;
  const keep = [];
  for (const q of game.tele) {
    q.t -= DT;
    if (q.own && (!q.own.alive || (q.t > HOP_AIR + 0.05 && !(q.own.wind > 0)))) continue; // its toad died, or was stopped before it jumped
    if (q.t > 0) { keep.push(q); continue; }
    if (q.line) continue; // a lane marker only: the attack itself does the damage
    ev({ k: 'blast', x: r1(q.x), y: r1(q.y), r: q.r });
    for (const p of everyone()) {
      if (p.state !== 0 || Math.hypot(p.x - q.x, p.y - q.y) > q.r + PLAYER_R * 0.5) continue;
      damagePlayer(p, q.dmg, q.x, q.y, false);
    }
    if (q.cb) q.cb(q);
  }
  game.tele = keep;
}
export function startSp(e, k, t, o) { e.sp = Object.assign({ k, t, tot: t }, o || {}); }
export const say = (e, txt, col) => ev({ k: 'pick', x: r1(e.x), y: r1(e.y - ETYPES[e.type].r - 18), txt, col: col || '#ff9f43' });
export const minionsOf = (e) => game.enemies.filter((o) => o.alive && o.owner === e.id).length;
export function spawnMinions(e, type, n, hpMul, col) { // raised helpers: they crumble with their master and give no kills, gold, xp or drops
  const np = Math.max(1, players.size);
  for (let i = 0, made = 0; i < 16 && made < n; i++) {
    const a = Math.random() * 6.283, d = ETYPES[e.type].r + 14 + Math.random() * 14, sx = e.x + Math.cos(a) * d, sy = e.y + Math.sin(a) * d;
    if (circleHitsWall(sx, sy, 10)) continue;
    const m = makeEnemy(type, sx, sy, np); m.summoned = true; m.owner = e.id; m.awake = true; m.hp = m.maxhp = Math.max(1, Math.round(m.hp * hpMul));
    game.enemies.push(m); made++;
    ev({ k: 'ring', x: r1(sx), y: r1(sy), r: 16, c: col || '#b070ff' });
  }
}
export function shoot(e, a, spd, life, r, dmg, kind) {
  let x = e.x + Math.cos(a) * 12, y = e.y + Math.sin(a) * 12; if (wallAt(x, y)) { x = e.x; y = e.y; }
  game.eshots.push({ x, y, a, spd, dmg, life, r, kind });
}
export function fanShots(e, n, spread, spd, life, r, dmg, kind) { // n shots fanned across +/- spread radians around where the boss is facing
  for (let i = 0; i < n; i++) shoot(e, e.a + (n > 1 ? (i / (n - 1) - 0.5) * 2 * spread : 0), spd, life, r, dmg, kind);
}
export function ringShots(e, n, off, spd, life, r, dmg, kind) { for (let i = 0; i < n; i++) shoot(e, off + (i / n) * 6.283, spd, life, r, dmg, kind); }
export const everyone = () => (raiders.size ? [...players.values(), ...raiders.values()] : [...players.values()]); // everyone a monster may hunt: the party, and any raiders on the floor
export const alivePl = () => everyone().filter((p) => p.state === 0);

export const BRAINS = {
  // The Warden: a mace brute that stomps the ground around itself, and calls guards when it is half dead.
  warden: {
    cd: [6, 4.2],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Warden roars!', '#ff6b6b'); spawnMinions(e, 1, 2, 0.8, '#ff6b6b'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || d > 2.6 * TILE) return false; // only when someone is actually inside the blast
      startSp(e, 'slam', 0.9); addTele(e.x, e.y, e.rage ? 104 : 86, 0.9, e.dmg * 1.1, 0);
      return true;
    },
  },
  // The Slime King: leaps onto where you stand (and spawns slimes when he lands), spits fans of goo, and splits into slimes at two-thirds and one-third health.
  king: {
    cd: [4, 2.7],
    phase(e) {
      const f = e.hp / e.maxhp;
      if (!e.rage && f < 0.5) { e.rage = true; say(e, 'The Slime King swells!', '#8be36a'); }
      const want = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
      if ((e.splits || 0) < want) {
        e.splits = (e.splits || 0) + 1; say(e, 'It splits!', '#8be36a');
        spawnMinions(e, 0, 3, 0.6, '#8be36a'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 44, c: '#8be36a' });
      }
    },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      if (d > 2 * TILE && Math.random() < 0.55 && !circleHitsWall(tgt.x, tgt.y, ETYPES[e.type].r)) {
        const x = tgt.x, y = tgt.y; startSp(e, 'leap', 1.0, { x, y });
        addTele(x, y, e.rage ? 96 : 78, 1.0, e.dmg * 1.3, 1, { cb: () => {
          if (!e.alive) return;
          if (!circleHitsWall(x, y, ETYPES[e.type].r)) { e.x = x; e.y = y; }
          if (minionsOf(e) < 6) spawnMinions(e, 0, 2, 0.5, '#8be36a');
        } });
        return true;
      }
      if (d > 3 * TILE) { startSp(e, 'spit', 0.7); return true; }
      return false;
    },
    end(e, sp) { if (sp.k === 'spit') fanShots(e, e.rage ? 7 : 5, 0.55, 125, 3.2, 6, e.dmg * 0.55, 3); },
  },
  // Gorehorn: charges across the room (wall = stunned and open to attack), and stomps when you get too close. Enraged, it charges faster and more often.
  bull: {
    cd: [6, 4],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; e.cdm = 0.6; say(e, 'Gorehorn is enraged!', '#ff6b6b'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || d > 2.8 * TILE) return false;
      startSp(e, 'stomp', 0.8); addTele(e.x, e.y, e.rage ? 118 : 96, 0.8, e.dmg * 1.1, 0);
      return true;
    },
  },
  // The Lich: stays at range with single bolts, and mixes in rings of slow orbs, aimed volleys, raising skeletons, and blinking away when you get close.
  lich: {
    cd: [4.2, 2.6],
    phase(e) {
      e.blinkCd = Math.max(0, (e.blinkCd || 0) - DT);
      if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Lich blazes with power!', '#c05bff'); }
    },
    think(e, tgt, d) {
      if (e.blinkCd <= 0 && d < 3.2 * TILE) { startSp(e, 'blink', 0.45); e.blinkCd = 7; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 30, c: '#c05bff' }); return true; }
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['ring', 'ring', 'volley', 'volley']; if (minionsOf(e) < 2) opts.push('raise');
      const k = opts[rnd(opts.length)];
      startSp(e, k, k === 'ring' ? 0.85 : k === 'volley' ? 0.65 : 1.1, k === 'ring' ? { off: Math.random() * 6.283 } : {});
      return true;
    },
    end(e, sp, tgt) {
      if (sp.k === 'blink') {
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * 6.283, d = (5 + Math.random() * 2.5) * TILE, x = tgt.x + Math.cos(a) * d, y = tgt.y + Math.sin(a) * d;
          if (circleHitsWall(x, y, 12) || !los(x, y, tgt.x, tgt.y)) continue;
          e.x = x; e.y = y; ev({ k: 'ring', x: r1(x), y: r1(y), r: 30, c: '#c05bff' }); break;
        }
        return 0.5;
      }
      if (sp.k === 'ring') {
        const n = e.rage ? 14 : 11;
        ringShots(e, n, sp.off, 125, 3.4, 6, e.dmg * 0.75, 1);
        ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 26, c: '#c05bff' });
        if (e.rage && !sp.again) startSp(e, 'ring', 0.55, { again: true, off: sp.off + 3.1416 / n });
      } else if (sp.k === 'volley') fanShots(e, e.rage ? 5 : 3, 0.3, 250, 1.6, 4, e.dmg * 0.85, 4);
      else if (sp.k === 'raise') spawnMinions(e, 1, Math.min(2, 3 - minionsOf(e)), 0.5, '#b070ff');
    },
  },
  // The Bog Hag (the Mire): keeps her distance and rains poison on every player's feet, spits fans of goo, calls slimes, and blasts a stench ring when you get close.
  hag: {
    cd: [4.4, 2.9],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Hag cackles!', '#8be36a'); spawnMinions(e, 0, 2, 0.6, '#8be36a'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      if (d < 2.6 * TILE) { startSp(e, 'stench', 0.75); addTele(e.x, e.y, e.rage ? 96 : 80, 0.75, e.dmg * 1.2, 1); return true; }
      const opts = ['brew', 'brew', 'spit']; if (minionsOf(e) < 2) opts.push('slimes');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'brew' ? 1.0 : k === 'spit' ? 0.7 : 0.9); return true;
    },
    end(e, sp, tgt) {
      if (sp.k === 'brew') { // a bubbling pool under every player (plus a stray one when she is angry)
        const targets = alivePl().map((p) => [p.x, p.y]); if (e.rage) targets.push([tgt.x + (Math.random() - 0.5) * 140, tgt.y + (Math.random() - 0.5) * 140]);
        for (const [x, y] of targets.slice(0, 6)) if (!circleHitsWall(x, y, 6)) addTele(x, y, e.rage ? 70 : 62, 0.95, e.dmg * 1.1, 1);
      } else if (sp.k === 'spit') fanShots(e, e.rage ? 7 : 5, 0.5, 150, 2.4, 5, e.dmg * 0.55, 3);
      else if (sp.k === 'slimes') spawnMinions(e, 0, Math.min(2, 4 - minionsOf(e)), 0.6, '#8be36a');
    },
  },
  // The Forgemaster (the Forge): a hammer slam up close, a line of eruptions marching across the floor at range, and in his rage a molten rain on everyone.
  smith: {
    cd: [5, 3.4],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; e.cdm = 0.8; say(e, 'The forge roars!', '#ff9f43'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 60, c: '#ff9f43' }); } },
    think(e, tgt, d) {
      if (e.spcd > 0) return false;
      if (d < 2.7 * TILE) { startSp(e, 'hammer', 0.9); addTele(e.x, e.y, e.rage ? 118 : 98, 0.9, e.dmg * 1.15, 2); return true; }
      if (!los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['erupt', 'erupt']; if (e.rage) opts.push('rain');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'erupt' ? 0.75 : 1.0, { a: Math.atan2(tgt.y - e.y, tgt.x - e.x) }); return true;
    },
    end(e, sp) {
      if (sp.k === 'erupt') { // a row of fire pillars from his feet toward where you stood, each going off a beat after the last
        for (const off of e.rage ? [-0.32, 0.32] : [0]) for (let i = 1; i <= 6; i++) {
          const x = e.x + Math.cos(sp.a + off) * i * 56, y = e.y + Math.sin(sp.a + off) * i * 56;
          if (circleHitsWall(x, y, 8)) break; addTele(x, y, 42, 0.45 + i * 0.17, e.dmg * 0.9, 2);
        }
      } else if (sp.k === 'rain') for (const p of alivePl()) addTele(p.x, p.y, 58, 1.0, e.dmg * 1.0, 2);
    },
  },
  // The Bone Colossus (the Ossuary): a slow giant that stomps, throws rings of bone from its ribs, raises skeletons, and bursts apart at half health.
  colossus: {
    cd: [5.5, 3.8],
    phase(e) {
      if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Colossus bursts apart!', '#e8e4d0'); ringShots(e, 18, Math.random() * 6.283, 130, 3.0, 6, e.dmg * 0.5, 0); spawnMinions(e, 1, 3, 0.6, '#e8e4d0'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 70, c: '#e8e4d0' }); }
    },
    think(e, tgt, d) {
      if (e.spcd > 0) return false;
      if (d < 2.9 * TILE) { startSp(e, 'stomp', 0.95); addTele(e.x, e.y, e.rage ? 124 : 104, 0.95, e.dmg * 1.1, 0); return true; }
      if (!los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['ribs', 'ribs']; if (minionsOf(e) < 3) opts.push('raise');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'ribs' ? 0.9 : 1.1, k === 'ribs' ? { off: Math.random() * 6.283 } : {}); return true;
    },
    end(e, sp) {
      if (sp.k === 'ribs') { const n = e.rage ? 16 : 12; ringShots(e, n, sp.off, 120, 3.2, 6, e.dmg * 0.5, 0); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 32, c: '#e8e4d0' }); if (e.rage && !sp.again) startSp(e, 'ribs', 0.6, { again: true, off: sp.off + 3.1416 / n }); }
      else if (sp.k === 'raise') spawnMinions(e, 1, Math.min(3, 5 - minionsOf(e)), 0.5, '#e8e4d0');
    },
  },
  // The shopkeeper, when it comes to blows: a two-swing cleaver combo, fans of coins, price-tag bombs dropped around you, a rush, hired muscle, and a rage at half health.
  shop: {
    cd: [3.4, 2.2],
    phase(e) {
      const f = e.hp / e.maxhp;
      if (!e.rage && f < 0.5) { e.rage = true; e.cdm = 0.75; e.spdm = 1.12; say(e, 'No refunds!', '#ff6b6b'); }
      const want = f < 0.2 ? 2 : f < 0.5 ? 1 : 0;
      if ((e.guards || 0) < want && !e.sp) { e.guards = (e.guards || 0) + 1; startSp(e, 'security', 1.0); say(e, 'Security!', '#ffd34d'); }
    },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['bombs']; if (d > 2.5 * TILE) opts.push('coins', 'coins'); if (d > 3 * TILE && d < 8 * TILE) opts.push('rush');
      const k = opts[rnd(opts.length)];
      if (k === 'coins') startSp(e, 'coins', 0.6);
      else if (k === 'bombs') { startSp(e, 'bombs', 0.55); say(e, 'Clearance sale!', '#ffb15a'); }
      else {
        const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); startSp(e, 'rush', 0.65, { a }); say(e, 'Buy now!', '#ffd34d');
        addTele(e.x + Math.cos(a) * 118, e.y + Math.sin(a) * 118, 0, 0.65, 0, 2, { line: true, a, len: 236, w: 24, x0: e.x, y0: e.y });
      }
      return true;
    },
    during(e, sp) { if (sp.k === 'rush') e.a = sp.a; },
    end(e, sp) {
      if (sp.k === 'coins') fanShots(e, e.rage ? 7 : 5, 0.5, 270, 1.3, 4, e.dmg * 0.55, 2);
      else if (sp.k === 'bombs') {
        const list = alivePl(); if (!list.length) return;
        const n = e.rage ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const t = list[i % list.length]; let x = t.x + (Math.random() - 0.5) * 80, y = t.y + (Math.random() - 0.5) * 80;
          if (circleHitsWall(x, y, 10)) { x = t.x; y = t.y; }
          addTele(x, y, 52, 1.3, e.dmg * 1.2, 2);
        }
      } else if (sp.k === 'rush') e.charge = { dx: Math.cos(sp.a), dy: Math.sin(sp.a), t: 0.55, spd: 430, sw: 1.2 };
      else if (sp.k === 'security') { if (minionsOf(e) < 4) spawnMinions(e, 3, 2, 0.45, '#ffd34d'); }
    },
  },
};
export function brainTick(e, T, tgt) { // true if the boss used this tick on a special; false lets the normal AI act
  const B = BRAINS[T.brain]; if (!B) return false;
  e.spcd = Math.max(0, (e.spcd || 0) - DT);
  if (B.phase) B.phase(e);
  if (e.sp) {
    e.sp.t -= DT;
    if (B.during) B.during(e, e.sp, tgt);
    if (e.sp && e.sp.t <= 0) {
      const sp = e.sp; e.sp = null;
      const over = B.end ? B.end(e, sp, tgt) : null;
      if (!e.sp) { e.spcd = over != null ? over : B.cd[e.rage ? 1 : 0] * (0.85 + Math.random() * 0.3); e.cd = Math.max(e.cd, 0.45); }
    }
    return true;
  }
  return B.think(e, tgt, Math.hypot(tgt.x - e.x, tgt.y - e.y)) === true;
}

export function updateEnemies() {
  const { W } = game;
  const awakeList = [];
  const alivePlayers = alivePl();
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const T = ETYPES[e.type];
    if (e.down > 0) { // a collapsed Revenant: a heap of bones until the timer runs out
      e.down -= DT;
      if (e.down <= 0) { e.down = 0; e.hp = Math.max(1, Math.round(e.maxhp * 0.55)); e.awake = true; e.cd = 0.5; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 22, c: '#e8e4d0' }); }
      continue;
    }
    if (e.skew) { // skewered on a Lancer's spear: carried along (the lunge moves it), unable to act. If the lunge is gone it drops off
      if (e.skew.lunge && e.skew.lunge.sk === e && e.skew.state === 0) { e.wind = 0; e.charge = null; e.sp = null; e.kbx = e.kby = 0; if (e.awake) awakeList.push(e); continue; }
      e.skew = null; e.stun = Math.max(e.stun || 0, 0.7);
    }
    if (e.hop) { // mid-leap: slide to the landing spot (its floor marker goes off as it arrives)
      const Hp = e.hop; Hp.t -= DT;
      const k = Math.max(0, Math.min(1, 1 - Hp.t / Hp.tot));
      e.x = Hp.x0 + (Hp.x1 - Hp.x0) * k; e.y = Hp.y0 + (Hp.y1 - Hp.y0) * k;
      if (Hp.t <= 0) { e.hop = null; e.x = Hp.x1; e.y = Hp.y1; e.cd = T.cd * (e.cdm || 1); }
      continue;
    }
    if (e.blkT > 0) e.blkT -= DT;
    if (Math.abs(e.kbx) > 1 || Math.abs(e.kby) > 1) { moveCircle(e, e.kbx * DT, e.kby * DT, T.r); e.kbx *= 0.82; e.kby *= 0.82; }
    if (e.slow > 0) e.slow -= DT; if (e.vuln > 0) e.vuln -= DT; // the Bard's Discord
    if (e.pin > 0) e.pin -= DT; if (e.pinCd > 0) e.pinCd -= DT; // pinned by a Ranger's arrows: it cannot move
    if (e.lodgedT > 0) { e.lodgedT -= DT; if (e.lodgedT <= 0) e.lodged = null; }
    if (e.coldT > 0) { e.coldT -= DT; if (e.coldT <= 0) e.cold = 0; }
    if (e.burn) { // set alight by a Mage's fireball, a molotov or a flamethrower
      e.burn.t -= DT; e.burn.tk -= DT;
      if (e.burn.tk <= 0) { e.burn.tk += BURN_TICK; hurtEnemy(e, e.burn.dmg, e.burn.owner, 0, 0, false); }
      if (e.burn.t <= 0 || e.frozen > 0) e.burn = null;
      if (!e.alive) continue;
    }
    if (e.dummy) { e.wind = 0; e.charge = null; e.sp = null; e.x += (e.hx - e.x) * 0.08; e.y += (e.hy - e.y) * 0.08; continue; } // a testing-room dummy: it stands where it was put (and drifts back after a shove) and never fights
    if (e.frozen > 0) { e.frozen -= DT; e.wind = 0; e.charge = null; e.sp = null; if (e.awake) awakeList.push(e); continue; } // frost nova: no moving, no attacking
    if (e.stun > 0) { e.stun -= DT; e.sp = null; if (e.awake) awakeList.push(e); continue; } // a Boar that hit a wall
    if (e.charge) { // mid-charge: a straight line at speed, ended by a wall (stun), a player (hit) or running out of time
      const C = e.charge, step = (C.spd || T.charge.spd) * DT, bx = e.x, by = e.y;
      moveCircle(e, C.dx * step, C.dy * step, T.r);
      C.t -= DT; e.a = Math.atan2(C.dy, C.dx);
      const moved = Math.hypot(e.x - bx, e.y - by);
      let hit = false;
      for (const p of alivePlayers) {
        if (Math.hypot(p.x - e.x, p.y - e.y) > T.r + PLAYER_R + 3) continue;
        const before = p.hp; damagePlayer(p, e.dmg, e.x - C.dx * 10, e.y - C.dy * 10, false);
        p.kbx += C.dx * 220; p.kby += C.dy * 220; hit = true;
        if (p.hp < before) thorns(p, e);
      }
      if (hit) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = 0.45; }
      else if (moved < step * 0.5) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = C.sw || 1.4; ev({ k: 'ring', x: r1(e.x + C.dx * T.r), y: r1(e.y + C.dy * T.r), r: 30, c: '#ffd34d' }); }
      else if (C.t <= 0) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = 0.4; }
      if (e.alive) awakeList.push(e);
      continue;
    }
    if (!e.awake) {
      for (const p of alivePlayers) {
        if (p.stealth > 0) continue; // hidden: sleeping monsters don't notice you
        if (Math.hypot(p.x - e.x, p.y - e.y) < T.aggro * TILE && los(e.x, e.y, p.x, p.y)) { wake(e); break; }
      }
      if (!e.awake) continue;
    }
    const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE);
    let tgt = null, tv = 1e9, lost = false;
    for (const p of alivePlayers) {
      if (p.stealth > 0 && Math.hypot(p.x - e.x, p.y - e.y) > (resists(e) ? STEALTH_SEE_BOSS : STEALTH_SEE) * TILE) { lost = true; continue; } // hidden: out of sight, out of mind
      const f = game.fields.get(p.id);
      const v = T.ghost ? Math.hypot(p.x - e.x, p.y - e.y) / TILE : f ? f[ty * W + tx] : -1; // a ghost goes by the straight-line distance: it is not bound to the floor
      if (v >= 0 && v < tv) { tv = v; tgt = p; }
    }
    if (tgt && T.ghost && tv > 16) tgt = null;
    if (!tgt && lost) { e.wind = 0; e.charge = null; awakeList.push(e); continue; } // lost track of everyone: stands about until someone shows up
    if (!tgt) { e.awake = false; e.wind = 0; continue; }
    if (T.shield) { // the Sentinel turns slowly: get round the side of its shield
      const turn = SENT_TURN * DT; e.a += Math.max(-turn, Math.min(turn, angDiff(Math.atan2(tgt.y - e.y, tgt.x - e.x), e.a))); e.a = Math.atan2(Math.sin(e.a), Math.cos(e.a));
    } else if (!(e.wind > 0 && (T.shot || T.charge))) e.a = Math.atan2(tgt.y - e.y, tgt.x - e.x); // shooters and chargers commit to their aim when the wind-up starts
    e.cd = Math.max(0, e.cd - DT);
    if (T.mine) { // a Cinder Crawler leaves embers behind; they go off after two seconds (no more than four of its own at once)
      e.mineT = (e.mineT == null ? 1 : e.mineT) - DT;
      if (e.mineT <= 0) { e.mineT = T.mine; if (game.tele.filter((q) => q.src === e.id).length < 4) addTele(e.x, e.y, 30, 2.0, Math.round(e.dmg * 1.1), 2, { src: e.id }); }
    }
    if (e.wind > 0) {
      e.wind -= DT;
      if (e.wind <= 0) { e.wind = 0; enemyAct(e); e.cd = e.cdOv != null ? e.cdOv : T.cd * (e.cdm || 1); e.cdOv = null; }
      if (e.alive) awakeList.push(e);
      continue;
    }
    if (T.brain && brainTick(e, T, tgt)) { awakeList.push(e); continue; } // a boss busy with (or starting) one of its special attacks
    const dist = Math.hypot(tgt.x - e.x, tgt.y - e.y);
    const seen = (T.range || T.charge || T.hop) ? los(e.x, e.y, tgt.x, tgt.y) : false;
    if (T.shot) { if (e.cd <= 0 && seen && dist <= T.range * TILE) { e.wind = T.wind; awakeList.push(e); continue; } }
    else if (T.summon) { if (e.cd <= 0 && seen && dist <= T.range * TILE && game.enemies.filter((o) => o.alive && o.owner === e.id).length < SUMMON_CAP) { e.wind = T.wind; awakeList.push(e); continue; } }
    else if (T.charge && e.cd <= 0 && seen && dist > T.reach && dist <= T.charge.from * TILE) { e.wind = T.wind; awakeList.push(e); continue; }
    else if (T.hop && e.cd <= 0 && seen && dist > 24 && dist <= T.hop * TILE) { // crouch, and mark where it will land: where you are standing now
      if (!circleHitsWall(tgt.x, tgt.y, T.r + 2)) { e.hopTo = [tgt.x, tgt.y]; e.wind = T.wind; addTele(tgt.x, tgt.y, 40, T.wind + HOP_AIR, e.dmg, 1, { own: e }); awakeList.push(e); continue; }
    }
    else if (T.pod) { if (e.cd <= 0 && seen && dist <= T.range * TILE) { e.wind = T.wind; awakeList.push(e); continue; } }
    else if (dist <= T.reach * 0.85 && e.cd <= 0) { e.wind = T.wind; awakeList.push(e); continue; }
    if (T.keep && seen && dist < T.keep * TILE) { // too close for comfort: back away from the nearest player
      const l = dist || 1;
      if (!(e.pin > 0)) moveCircle(e, ((e.x - tgt.x) / l) * T.spd * DT, ((e.y - tgt.y) / l) * T.spd * DT, T.r);
      awakeList.push(e); continue;
    }
    if (T.range && seen && dist <= T.range * TILE * 0.95) { awakeList.push(e); continue; } // in position: hold and wait for the cooldown
    if (T.ghost) { // straight at you, wall or no wall, weaving a little
      if (dist > T.reach * 0.6) {
        const ang = Math.atan2(tgt.y - e.y, tgt.x - e.x) + Math.sin(game.tickN * 0.12 + e.id) * 0.5;
        e.x = Math.max(TILE, Math.min((W - 1) * TILE, e.x + Math.cos(ang) * T.spd * (e.pin > 0 ? 0 : e.slow > 0 ? DISCORD_SLOW : 1) * DT)); e.y = Math.max(TILE, Math.min((game.H - 1) * TILE, e.y + Math.sin(ang) * T.spd * (e.pin > 0 ? 0 : e.slow > 0 ? DISCORD_SLOW : 1) * DT));
      }
      awakeList.push(e); continue;
    }
    if (dist > T.reach * 0.6) {
      let dx, dy;
      if (dist < TILE * 3 && los(e.x, e.y, tgt.x, tgt.y)) { dx = tgt.x - e.x; dy = tgt.y - e.y; }
      else {
        const f = game.fields.get(tgt.id);
        let best = f[ty * W + tx], bx = tx, by = ty;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const nx = tx + ox, ny = ty + oy;
          if (isWallTile(nx, ny)) continue;
          if (ox && oy && (isWallTile(tx + ox, ty) || isWallTile(tx, ty + oy))) continue;
          const v = f[ny * W + nx];
          if (v >= 0 && v < best) { best = v; bx = nx; by = ny; }
        }
        if (bx === tx && by === ty) { dx = tgt.x - e.x; dy = tgt.y - e.y; }
        else { dx = (bx + 0.5) * TILE - e.x; dy = (by + 0.5) * TILE - e.y; }
      }
      let ang = Math.atan2(dy, dx);
      if (T.flit) ang += Math.sin(game.tickN * 0.25 + e.id) * 0.8;
      const sl = e.pin > 0 ? 0 : e.slow > 0 ? DISCORD_SLOW : 1; moveCircle(e, Math.cos(ang) * T.spd * (e.spdm || 1) * sl * DT, Math.sin(ang) * T.spd * (e.spdm || 1) * sl * DT, T.r);
    }
    awakeList.push(e);
  }
  // soft separation so enemies don't stack on one tile
  for (let i = 0; i < awakeList.length; i++) {
    for (let j = i + 1; j < awakeList.length; j++) {
      const a = awakeList[i], b = awakeList[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      const min = ETYPES[a.type].r + ETYPES[b.type].r;
      if (d < min) {
        const push = (min - d) * 0.25, nx = dx / d, ny = dy / d;
        moveCircle(a, -nx * push, -ny * push, ETYPES[a.type].r);
        moveCircle(b, nx * push, ny * push, ETYPES[b.type].r);
      }
    }
  }
  game.enemies = game.enemies.filter((e) => e.alive);
}
