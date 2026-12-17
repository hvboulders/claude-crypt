import { BOX_BASE, BOX_GOLD, BOX_R, CAGE_R, CAMP_R, CLASSES, DRAG_BREAK, DRAG_GAP, DRAG_SPEED, DT, HOSTAGE_RANSOM, HOSTAGE_REACH, HOSTAGE_TIME, PARTY_CLASSES, PLAYER_R, PVP, RAID_DELAY, RAID_MIN_DEPTH, RAID_MIN_PARTY, RAID_MIN_RAIDERS, RAID_ODDS, RAID_TIME, STAIR_R, TILE } from '../config.js';
import { circleHitsWall, curLob, ev, game, maxHp, moveCircle, players, raiders } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { PXT } from '../data/enemies.js';
import { newSh, newUps } from '../data/shop.js';
import { newStat } from '../data/teamwork.js';
import { lbRaidSubmit } from '../social/leaderboard.js';
import { frame, sendRaw } from '../net/websocket.js';
import { damagePlayer } from './combat.js';
import { dropRelic } from './relics.js';
import { updateRaidThings } from './raiders.js';

// ---------- raids ----------
// A raid is a second team (the raiders, see raiders.js) that comes into a floor after the party has been there a while. The party's job is to guard the strongbox that appears with them and
// to take it down the stairs; the raiders try to carry it back to their camp (the start room), and to drag fallen heroes into the camp's cage. It is a setback, never the end of a run:
// a hostage is freed after a minute, the most the party can lose is a share of its gold, and a wipe during a raid just retries the floor like any other.
export const raidOpen = () => { // can another player sign up as a raider in this room right now?
  const o = curLob.opts;
  return !!(o.raids && players.size >= RAID_MIN_PARTY); // any room with a hero in it, and no limit on how many raiders
};
export const raidSlots = () => { const o = curLob.opts, rc = CLASSES.map(() => 0); for (const r of raiders.values()) rc[r.cls]++; return { on: o.raids ? 1 : 0, party: players.size, raiders: raiders.size, open: raidOpen() ? 1 : 0, rc: rc.slice(PARTY_CLASSES) }; };
export function newRaider(client, id, name, cls) {
  return {
    id, client, name, cls, team: 1, wait: 1, out: 0, state: 4, x: 0, y: 0, a: 0, hp: 1, cd: 0, abcd: 0, cd2: 0, cd2max: 1, hurt: 0, invuln: 0, downT: 0, rev: 0,
    up: newUps(), sh: newSh(), potions: 0, relics: [], bombs: 0, bombCd: 0, buff: { dmg: 0, haste: 0, guard: 0 }, ward: 0, notes: [], songCd: [], bag: [0, 0, 0], stat: newStat(), kills: 0, gold: 0, revived: 0, downs: 0, dmgDone: 0, ffHits: 0, kbx: 0, kby: 0,
    abTap: 0, sTap: 0, input: { mx: 0, my: 0, a: 0, f: 0, ab: 0, s: 0, dg: 0 }, activeT: Date.now(), ckCd: {}, ckUsed: {}, stealth: 0, elem: 0, purse: 0, rs: { stolen: 0, hostages: 0, downs: 0, dmg: 0, share: 0, score: 0 },
  };
}
const spectate = (r) => { r.wait = 1; r.out = 0; r.state = 4; r.hp = 0; r.hostage = null; r.boxed = 0; r.root = r.slow = r.silence = r.hex = r.blind = r.stun = r.cloak = 0; r.purse = 0; };
const send = (r, obj) => { try { sendRaw(r.client, frame(1, Buffer.from(JSON.stringify(obj)))); } catch { /* gone */ } };
export const sendRaiders = (obj) => { if (!raiders.size) return; const buf = frame(1, Buffer.from(JSON.stringify(obj))); for (const r of raiders.values()) sendRaw(r.client, buf); };
export function dismissRaiders(msg) { // the party is gone: so is the raid
  if (!raiders.size) return;
  const buf = frame(1, Buffer.from(JSON.stringify({ t: 'raidgone', msg }))), end = frame(8, Buffer.alloc(0));
  for (const r of raiders.values()) { sendRaw(r.client, buf); r.client.player = null; r.client.ended = true; setTimeout(() => { try { r.client.socket.end(end); } catch { /* gone */ } }, 400); }
  raiders.clear(); game.raid = null; game.smoke = []; game.snares = []; game.rshots = [];
}

// ---------- the stand-ins ----------
// While a tick's attacks run, each fighting raider has a stand-in in game.enemies. Every attack that goes looking for enemies (arrows, swings, bombs, gadgets, pools...) finds it and calls hurtEnemy,
// which hands the blow to hurtRaider. The stand-ins are taken out again before the monsters' turn, so monsters never see them (they hunt the real raiders instead).
const proxyOwners = () => (game.sk ? players.values() : raiders.values()); // (in a skirmish every fighter, hero or raider class, gets a stand-in)
export function addProxies() {
  for (const r of proxyOwners()) {
    if (r.wait || r.state !== 0) continue;
    const e = r.px || (r.px = { id: -r.id, type: PXT, hp: 1, maxhp: 1, np: 1, dmg: 0, alive: true, awake: true, wind: 0, cd: 0, kbx: 0, kby: 0, a: 0, px: r });
    e.x = r.x; e.y = r.y; e.a = r.a; e.hp = r.hp; e.maxhp = maxHp(r); e.alive = true; game.enemies.push(e);
  }
}
export function dropProxies() {
  if (!raiders.size && !game.sk) return;
  game.enemies = game.enemies.filter((e) => !e.px);
  for (const r of proxyOwners()) { // what the heroes' tricks did to the stand-in carries over: pinned and frozen raiders cannot move, stunned ones cannot act
    const e = r.px; if (!e) continue;
    if (e.pin > 0) { r.root = Math.max(r.root || 0, e.pin); e.pin = 0; }
    if (e.frozen > 0) { r.root = Math.max(r.root || 0, e.frozen); r.slow = Math.max(r.slow || 0, e.frozen + 1); e.frozen = 0; }
    if (e.stun > 0) { r.stun = Math.max(r.stun || 0, e.stun * 0.5); e.stun = 0; }
    if (e.burn && game.sk) r.burn = { t: Math.max(e.burn.t, r.burn ? r.burn.t : 0), dmg: Math.max(e.burn.dmg, r.burn ? r.burn.dmg : 0), tk: r.burn ? r.burn.tk : 0.5, owner: e.burn.owner }; // set alight: it burns the fighter itself (see game/skirmish.js)
    e.burn = null; e.skew = null;
  }
}
export function hurtRaider(e, amt, src, kb, ang) {
  const r = e.px; if (!src || r.state !== 0) return;
  if (game.sk ? src.sk === r.sk : src.team) return; // (a raid: only the party can hurt a raider. A skirmish: only the other teams can)
  const was = r.hp; damagePlayer(r, Math.max(1, amt * PVP), src.x, src.y, true, true);
  if (r.hp < was) {
    src.dmgDone += was - r.hp; r.lastHitBy = src; r.kbx += Math.cos(ang) * kb * 0.6; r.kby += Math.sin(ang) * kb * 0.6;
    if (r.state === 1) { if (game.sk) ev({ k: 'msg', text: `${src.name} (${CLASSES[src.cls].name}) took down ${r.name}!` }); else { src.stat.raiderDowns = (src.stat.raiderDowns | 0) + 1; ev({ k: 'msg', text: `${src.name} took down the raider ${r.name}!` }); } }
  }
}

// ---------- starting and ending ----------
function resetCaptives() { for (const q of players.values()) { q.cap = null; q.captor = null; q.boxed = 0; q.root = q.slow = q.silence = q.hex = q.blind = 0; } }
export function raidReset() { // a new floor (or a wipe): any raid in progress is over, the raiders go back to watching
  game.raid = null; game.smoke = []; game.snares = []; game.rshots = []; resetCaptives();
  for (const r of raiders.values()) spectate(r);
}
export function rollRaid(force) { // at the start of a floor: will a raid hit it?
  raidReset();
  if (!curLob.opts.raids || game.depth < RAID_MIN_DEPTH || game.cross) return;
  if (players.size < RAID_MIN_PARTY || raiders.size < RAID_MIN_RAIDERS) { if (!force) return; }
  if (!force && Math.random() >= RAID_ODDS) return;
  game.raid = { phase: 'pending', t: force && force > 0 ? force : RAID_DELAY[0] + Math.random() * (RAID_DELAY[1] - RAID_DELAY[0]) };
}
function openSpot(x, y) {
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, d = i < 1 ? 0 : 50 + (i >> 3) * 24, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (!circleHitsWall(px, py, 10)) return [px, py]; }
  return [x, y];
}
const partyGold = () => [...players.values()].reduce((a, q) => a + Math.max(0, q.gold), 0);
const boxGold = () => Math.floor(partyGold() * BOX_GOLD) + BOX_BASE * game.depth;
function launch() {
  const ready = [...raiders.values()].filter((r) => r.wait && !r.out), living = [...players.values()].filter((q) => q.state === 0);
  if (ready.length < RAID_MIN_RAIDERS || players.size < RAID_MIN_PARTY || !living.length) { game.raid = null; return; } // not enough of either side any more: quietly skip it
  const room = game.rooms[0], camp = { x: (room.cx + 0.5) * TILE, y: (room.cy + 0.5) * TILE };
  let i = 0;
  for (const r of ready) {
    const a = (i++ / ready.length) * 6.283, [x, y] = openSpot(camp.x + Math.cos(a) * 26, camp.y + Math.sin(a) * 26);
    Object.assign(r, { wait: 0, out: 0, state: 0, x, y, hp: maxHp(r), invuln: 2, cd: 0, abcd: 0, cd2: 1, kbx: 0, kby: 0, hostage: null, purse: 0, rs: { stolen: 0, hostages: 0, downs: 0, dmg: 0, share: 0, score: 0 } });
  }
  const cx = living.reduce((a, q) => a + q.x, 0) / living.length, cy = living.reduce((a, q) => a + q.y, 0) / living.length;
  const host = living.slice().sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0], [bx, by] = openSpot(host.x, host.y - 40);
  game.raid = { phase: 'active', t: RAID_TIME, camp, box: { x: bx, y: by, carrier: null, relic: Math.random() < 0.5 }, ransom: 0, tot: ready.length };
  ev({ k: 'banner', text: 'RAIDERS! A raiding party has landed: guard the strongbox!' });
  ev({ k: 'msg', text: `Raiders are in the dungeon! Keep the strongbox safe and carry it down the stairs. A hero who falls can be dragged to the raiders' camp, so pick them up fast.` });
  ev({ k: 'ring', x: r1(camp.x), y: r1(camp.y), r: 60, c: '#ff5a4d' });
  for (const r of ready) send(r, { t: 'chat', pid: 0, name: '', c: 0, text: 'Raid! Steal the strongbox and carry it to your camp. Fallen heroes can be dragged to the cage (hold V near one).', sys: 1 });
}
function endRaid(outcome) {
  const R = game.raid; if (!R) return;
  const all = [...raiders.values()], took = all.filter((r) => !r.out || r.rs.dmg || r.rs.stolen);
  let pool = 0, line = '';
  const party = [...players.values()];
  if (R.phase === 'active') {
    const gold = boxGold();
    if (outcome === 'stolen') {
      const have = partyGold(), take = Math.min(have, gold);
      for (const q of party) if (have > 0) q.gold -= Math.min(q.gold, Math.round(take * (Math.max(0, q.gold) / have)));
      pool = gold + R.ransom; // (the extra the box was worth beyond the party's own gold is the raiders' bonus)
      const sharers = all.filter((r) => !r.wait && r.state <= 1), n = Math.max(1, sharers.length);
      for (const r of sharers) { pool += r.purse; }
      for (const r of sharers) { r.rs.share = Math.round(pool / n); r.rs.score += 150; }
      if (R.box.carrier) R.box.carrier.rs.score += 100;
      line = `The raiders made off with the strongbox! (${gold} gold)`;
    } else if (outcome === 'banked' || outcome === 'repelled') {
      const bounty = Math.round(gold * (outcome === 'banked' ? 1 : 0.6)) + 10 * game.depth;
      for (const q of party) q.gold += Math.round(bounty / Math.max(1, party.length));
      if (outcome === 'banked' && R.box.relic && game.stairs) dropRelic(game.stairs.x, game.stairs.y - 24);
      line = outcome === 'banked' ? `The strongbox is safe: +${bounty} gold bounty${R.box.relic ? ' and a relic' : ''}!` : `The raiders were driven off: +${bounty} gold bounty!`;
    } else line = outcome === 'withdraw' ? 'The raiders have withdrawn.' : outcome === 'left' ? 'The party left the raiders behind.' : '';
    if (line) { ev({ k: 'banner', text: line }); ev({ k: 'msg', text: line }); }
    const entries = took.map((r) => ({ n: r.name, c: r.cls, g: r.rs.share + r.rs.stolen * (outcome === 'stolen' ? 0 : 1), s: Math.round(r.rs.stolen + r.rs.hostages * 60 + r.rs.downs * 25 + r.rs.dmg / 10 + r.rs.score), d: game.depth, o: outcome, rs: r.rs }));
    for (const r of took) { const e = entries.find((x) => x.n === r.name && x.c === r.cls); r.rs.score = e ? e.s : 0; r.raidTotal = (r.raidTotal | 0) + (e ? e.s : 0); }
    lbRaidSubmit(entries);
    for (const r of took) send(r, { t: 'raidend', o: outcome, s: r.rs.score, g: r.rs.share, line });
  }
  resetCaptives();
  for (const r of all) { if (outcome === 'stolen') r.gold += r.rs.share; spectate(r); }
  game.raidFloor = game.depth; game.raid = null; game.smoke = []; game.snares = []; game.rshots = [];
}
export const raidCancel = () => { if (game.raid) endRaid('cancel'); };
export function raidOnDescend() { // the party is leaving: the strongbox is banked if one of them carries it (or it lies by the stairs)
  const R = game.raid; if (!R) return; if (R.phase === 'pending') { game.raid = null; return; }
  const b = R.box, st = game.stairs;
  endRaid((b.carrier && !b.carrier.team) || (!b.carrier && st && Math.hypot(b.x - st.x, b.y - st.y) <= STAIR_R + 40) ? 'banked' : 'left');
}

// ---------- the raid, tick by tick ----------
function updateHostages(R) {
  const camp = R.camp, now = Date.now();
  for (const q of players.values()) {
    if (q.cap) {
      if (q.state !== 1 || q.draggedBy) { q.cap = null; continue; } // revived, or dragged out by a teammate
      if ((q.cap.t -= DT) <= 0) { // the ransom is paid and they walk out
        const pay = Math.round(q.gold * HOSTAGE_RANSOM); q.gold -= pay; R.ransom += pay; q.cap = null;
        q.state = 0; q.hp = Math.round(maxHp(q) * 0.4); q.invuln = 1.5; q.rev = 0;
        ev({ k: 'msg', text: `${q.name} was let out of the cage${pay ? ` (ransom: ${pay} gold)` : ''}.` });
      }
    }
    if (q.captor && (q.state !== 1 || q.captor.hostage !== q)) q.captor = null;
  }
  for (const r of raiders.values()) {
    const edge = r.input.dg && !r.dgPrev; r.dgPrev = r.input.dg ? 1 : 0;
    const h = r.hostage;
    if (h) {
      const bad = r.wait || r.state !== 0 || h.state !== 1 || h.draggedBy || h.captor !== r || !players.has(h.id) || (edge && now - (r.holdT || 0) > 600);
      if (bad) { if (h.captor === r) h.captor = null; r.hostage = null; continue; }
      const dx = r.x - h.x, dy = r.y - h.y, d = Math.hypot(dx, dy);
      if (d > DRAG_BREAK * 2) { h.captor = null; r.hostage = null; ev({ k: 'msg', text: `${r.name} lost their grip on ${h.name}` }); continue; }
      if (d > DRAG_GAP) { const step = Math.min(d - DRAG_GAP, DRAG_SPEED * DT); moveCircle(h, (dx / d) * step, (dy / d) * step, PLAYER_R); }
      if (Math.hypot(h.x - camp.x, h.y - camp.y) < CAGE_R + 18) { // into the cage
        h.captor = null; h.cap = { t: HOSTAGE_TIME }; h.x = camp.x + (Math.random() - 0.5) * 24; h.y = camp.y + (Math.random() - 0.5) * 24; h.rev = 0; r.hostage = null; r.rs.hostages++;
        ev({ k: 'banner', text: `${h.name} has been taken hostage!` }); ev({ k: 'msg', text: `${h.name} is in the raiders' cage! Fight your way in and revive them, or they are freed in ${HOSTAGE_TIME} s for a ransom.` });
      }
      continue;
    }
    if (!edge || r.wait || r.state !== 0) continue;
    let best = null, bd = HOSTAGE_REACH;
    for (const q of players.values()) { if (q.state !== 1 || q.cap || q.captor || q.draggedBy) continue; const d = Math.hypot(q.x - r.x, q.y - r.y); if (d < bd) { best = q; bd = d; } }
    if (best) { r.hostage = best; best.captor = r; r.holdT = now; ev({ k: 'msg', text: `${r.name} grabs ${best.name}!` }); }
  }
}
export function updateRaid() {
  const R = game.raid;
  if (!R || game.phase !== 'play') return;
  if (R.phase === 'pending') { if ((R.t -= DT) <= 0) launch(); return; }
  updateRaidThings();
  updateHostages(R);
  const b = R.box, live = [...raiders.values()].filter((r) => !r.wait && r.state === 0);
  if (b.carrier) { const c = b.carrier; if (c.state !== 0 || c.wait || c.cap || (c.team ? !raiders.has(c.id) : !players.has(c.id))) { c.boxed = 0; b.carrier = null; ev({ k: 'pick', x: r1(b.x), y: r1(b.y - 18), txt: 'Strongbox dropped!', col: '#ffd34d' }); } else { b.x = c.x; b.y = c.y; } }
  if (!b.carrier) {
    let best = null, bd = BOX_R + PLAYER_R;
    for (const q of [...players.values(), ...live]) { if (q.state !== 0 || q.drag || q.hostage || q.captor) continue; const d = Math.hypot(q.x - b.x, q.y - b.y); if (d < bd) { best = q; bd = d; } }
    if (best) { b.carrier = best; ev({ k: 'msg', text: best.team ? `${best.name} has the strongbox! Stop them reaching the camp.` : `${best.name} picked up the strongbox.` }); }
  }
  for (const q of players.values()) q.boxed = b.carrier === q ? 1 : 0;
  for (const r of raiders.values()) r.boxed = b.carrier === r ? 1 : 0;
  b.gold = boxGold();
  if (b.carrier && b.carrier.team && Math.hypot(b.x - R.camp.x, b.y - R.camp.y) < CAMP_R) { endRaid('stolen'); return; }
  if (!live.length) { endRaid('repelled'); return; }
  if ((R.t -= DT) <= 0) endRaid('withdraw');
}
// What the clients need to draw a raid. `team` is who is asking: the party only learns of a raid once it has landed
export function raidInfo(team) {
  const R = game.raid; if (!R) return undefined;
  if (R.phase === 'pending') return team ? { ph: 0, t: Math.ceil(R.t) } : undefined;
  const b = R.box;
  return { ph: 1, t: Math.ceil(R.t), bx: r1(b.x), by: r1(b.y), bc: b.carrier ? b.carrier.id : 0, bt: b.carrier ? (b.carrier.team ? 1 : 0) : -1, bg: b.gold || 0, cx: r1(R.camp.x), cy: r1(R.camp.y), n: [...raiders.values()].filter((r) => !r.wait && r.state <= 1).length, cr: CAGE_R };
}
export { r2 };
