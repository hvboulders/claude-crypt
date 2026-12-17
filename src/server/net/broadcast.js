import { CLS_ARTIFICER, CLS_BARD, DRAW_FULL, MORTAR_FUSE, QTE_DUR, VIS2 } from '../config.js';
import { shieldCap } from '../game/classmoves.js';
import { buildCount, pickParts } from '../game/gadgets.js';
import { draggable } from '../game/drag.js';
import { abMax, game, los, maxHp, players, raiders, xpNext } from '../core/state.js';
import { r1, r2 } from '../core/util.js';
import { ETYPES } from '../data/enemies.js';
import { XR_HOLD } from '../data/biomes.js';
import { M } from '../data/modifiers.js';
import { MARK_SECS } from '../data/teamwork.js';
import { songCdMax } from '../game/songs.js';
import { raidInfo } from '../game/raid.js';
import { skState } from '../game/skirmish.js';
import { statusBits } from '../game/raiders.js';
import { frame, sendRaw } from './websocket.js';
import { ventState } from '../world/hazards.js';
import { glMsg } from '../world/goals.js';
import { pzMsg } from '../world/puzzles.js';

// ---------- networking: broadcast ----------
// One snapshot per team: what each side can see is what its own living members can see. With no raiders around there is just the party's (which waiting raiders watch too).
const tuple = (p) => [p.id, r1(p.x), r1(p.y), r2(p.a), p.hp, maxHp(p), p.state, p.cls,
  r2(p.abcd / abMax(p)), r2(p.rev), p.bombs, p.stealth > 0 ? 1 : 0, p.qte ? r2(p.qte.t / QTE_DUR) : -1, p.elem || 0, r2(p.cd2 / (p.cd2max || 1)),
  (p.buff.dmg > 0 ? 1 : 0) | (p.buff.haste > 0 ? 2 : 0) | (p.buff.guard > 0 ? 4 : 0) | (p.ward > 0 ? 8 : 0) | (p.cls === CLS_BARD && p.input.ab ? 16 : 0) | (p.shielding ? 32 : 0), // buffs on you, and whether you are playing
  p.cls === CLS_BARD ? [p.notes.join(''), ...p.songCd.map((c, i) => r2(c / songCdMax(p, i)))] : p.cls === CLS_ARTIFICER ? [...p.bag, buildCount(p), ...pickParts(p.bag, buildCount(p)), p.bld ? 1 : 0] : p.cls === 0 ? r2((p.shHeat || 0) / shieldCap(p)) : p.cls === 3 ? (p.draw > 0 ? r2(Math.min(1, p.draw / DRAW_FULL)) : 0) : 0, // (Warrior: how full the shield meter is; Ranger: how far the bow is drawn)
  statusBits(p), ...(game.sk ? [p.sk] : [])]; // rooted, slowed, silenced, hexed, blinded, carrying the strongbox, caged, stunned, hidden in smoke
const fighting = (r) => !r.wait && r.state < 2;
function buildSnap(team, skt) { // (skt: a skirmish viewer's team: their side is everyone on it, the foes everyone else, hero class or not)
  const SK = skt != null;
  const mine = SK ? [...players.values()].filter((p) => p.sk === skt) : team ? [...raiders.values()].filter(fighting) : [...players.values()], foes = SK ? [...players.values()].filter((p) => p.sk !== skt) : team ? [...players.values()] : [...raiders.values()].filter(fighting);
  const viewers = mine.filter((p) => p.state < 2), vis2 = VIS2 * M().vis * M().vis;
  const visible = (x, y) => {
    for (const v of viewers) {
      const dx = v.x - x, dy = v.y - y;
      if (dx * dx + dy * dy <= vis2 && los(v.x, v.y, x, y)) return true;
    }
    return false;
  };
  const ps = mine.map(tuple);
  for (const q of foes) if (!(q.cloak > 0) && q.state < 2 && visible(q.x, q.y)) ps.push(tuple(q)); // the other team, only where you can see them (smoke hides raiders)
  const es = [];
  for (const e of game.enemies) {
    if (!visible(e.x, e.y)) continue;
    const T = ETYPES[e.type];
    es.push([e.id, e.type, r1(e.x), r1(e.y), e.hp, e.maxhp, r2(e.a), r2(e.wind > 0 ? 1 - e.wind / T.wind : 0), e.awake ? 1 : 0, e.frozen > 0 ? 1 : 0, e.down > 0 ? 3 : e.hop ? 4 : e.stun > 0 ? 1 : e.charge ? 2 : 0, e.burn ? 1 : 0, e.lodged ? Object.values(e.lodged).reduce((a, b) => a + b, 0) : 0, e.sp ? Math.max(0.02, r2(1 - e.sp.t / e.sp.tot)) : e.hop ? Math.max(0.02, r2(1 - e.hop.t / e.hop.tot)) : e.down > 0 ? Math.max(0.02, r2(1 - e.down / ETYPES[e.type].rise)) : 0, e.mark ? Math.max(0.02, r2(e.mark.t / MARK_SECS)) : 0, e.mark ? e.mark.emote : 0, e.skew ? 2 : e.pin > 0 ? 1 : 0]);
  }
  const eb = [];
  for (const s of game.eshots) if (visible(s.x, s.y)) eb.push([r1(s.x), r1(s.y), r2(s.a), s.kind]);
  const drags = [], ddl = [], nowT = Date.now(); // who is dragging whom, and who could be dragged (downed, dead or idle teammates)
  for (const q of players.values()) { if (q.drag) drags.push([q.id, q.drag]); if (SK ? q.sk === skt && draggable(q, nowT) : !team && draggable(q, nowT)) ddl.push(q.id); }
  for (const r of raiders.values()) if (r.hostage && fighting(r)) drags.push([r.id, r.hostage.id]);
  const ls = [];
  for (const l of game.loot) if (visible(l.x, l.y)) ls.push(l.kind === 3 || l.kind === 5 ? [l.kind, r1(l.x), r1(l.y), l.v] : [l.kind, r1(l.x), r1(l.y)]);
  const ar = [];
  for (const b of game.arrows) if (visible(b.x, b.y)) ar.push([r1(b.x), r1(b.y), r2(b.a), b.fire ? 2 : b.bolt ? 1 : b.kind || 0]);
  for (const b of game.rshots) if (visible(b.x, b.y)) ar.push([r1(b.x), r1(b.y), r2(b.a), 9 + b.kind]); // raiders' knives (9) and hex bolts (10)
  const bm = [];
  for (const b of game.bombs) if (visible(b.x, b.y)) bm.push([r1(b.x), r1(b.y), r2(b.fuse)]);
  const fk = [], pl = [];
  for (const f of game.flasks) if (visible(f.x, f.y)) fk.push([r1(f.x), r1(f.y), r2(f.u || 0)]);
  for (const q of game.pools) if (visible(q.x, q.y)) pl.push([r1(q.x), r1(q.y), q.r, r2(q.t / q.max)]);
  const sz = []; for (const z of game.sanct) if (visible(z.x, z.y)) sz.push([r1(z.x), r1(z.y), z.r, r2(z.t / z.max)]);
  const sm = []; for (const z of game.smoke) if (visible(z.x, z.y)) sm.push([r1(z.x), r1(z.y), z.r, r2(z.t / z.max)]);
  const sn = SK ? game.snares.filter((z) => z.owner.sk === skt).map((z) => [r1(z.x), r1(z.y), z.r, z.arm > 0 ? 0 : 1]) : team ? game.snares.map((z) => [r1(z.x), r1(z.y), z.r, z.arm > 0 ? 0 : 1]) : []; // (a snare is a secret from the heroes until it springs)
  const hs = [];
  (game.hazards || []).forEach((h, i) => { if (h.k === 'vent' && visible(h.x, h.y)) { const s = ventState(h); hs.push([i, s[0], r2(s[1])]); } });
  const tg = [];
  for (const q of game.tele) if (visible(q.x, q.y)) tg.push(q.line ? [r1(q.x0), r1(q.y0), 0, r2(1 - q.t / q.max), q.col, r2(q.a), q.len, q.w] : [r1(q.x), r1(q.y), q.r, r2(1 - q.t / q.max), q.col]);
  const st = game.stairs, rd = raidInfo(team);
  return {
    t: 's', dr: drags.length ? drags : undefined, dd: ddl.length ? ddl : undefined, p: ps, e: es, l: ls, ar, eb, bm, fk, pl, sz: sz.length ? sz : undefined, sm: sm.length ? sm : undefined, sn: sn.length ? sn : undefined, rd, hs, tg, sk: !team && game.shop ? game.shop.state : 0, st: st && !team ? [st.x, st.y, st.open ? 1 : 0] : null,
    gd: game.gadgets.length ? game.gadgets.filter((g) => (SK ? g.owner.sk === skt : !team) || visible(g.x, g.y)).map((g) => [g.id, g.type, r1(g.x), r1(g.y), r2(g.t / g.max), g.n, g.owner.id, g.shell ? r1(g.shell.x) : 0, g.shell ? r1(g.shell.y) : 0, g.shell ? r2(1 - g.shell.t / MORTAR_FUSE) : 0, r2(g.aim || 0), g.carried ? 1 : 0, g.free ? 1 : 0, g.jam > 0 ? 1 : 0]) : undefined,
    xv: !team && game.cross ? [...game.cross.votes, r2(game.cross.hold / XR_HOLD)] : undefined,
    d: game.depth, lv: game.level, xp: game.xp, xn: xpNext(), tm: SK ? 0 : team, ks: SK ? skState(skt) : undefined,
    ph: game.phase === 'trans' ? 1 : 0, pm: game.msg, ev: game.events,
    pz: game.puzzles.length ? pzMsg() : undefined, gl: game.goals.length ? glMsg() : undefined,
  };
}
export function broadcastState() {
  if (game.sk) { // a skirmish: one view per team
    for (let t = 0; t < game.sk.n; t++) {
      const mem = [...players.values()].filter((p) => p.sk === t); if (!mem.length) continue;
      const buf = frame(1, Buffer.from(JSON.stringify(buildSnap(0, t))));
      for (const p of mem) sendRaw(p.client, buf);
    }
    game.events = [];
    if (game.tickN % 10 === 0) sendRoster();
    return;
  }
  const msg = buildSnap(0), buf = frame(1, Buffer.from(JSON.stringify(msg)));
  for (const p of players.values()) sendRaw(p.client, buf);
  if (raiders.size) {
    const raid = [...raiders.values()].some(fighting), rmsg = raid ? buildSnap(1) : null, rbuf = rmsg ? frame(1, Buffer.from(JSON.stringify(rmsg))) : null;
    for (const r of raiders.values()) {
      if (fighting(r)) { sendRaw(r.client, rbuf); continue; }
      // waiting (or fallen) raiders watch the party's view, from the hero they are following (their own entry is a spectator: state 4, so the client shows no body)
      const own = tuple(r); own[6] = 4; const v = Object.assign({}, msg, { p: msg.p.concat([own]), tm: 1, rd: raidInfo(1), st: null, sk: 0, xv: undefined, dd: undefined });
      sendRaw(r.client, frame(1, Buffer.from(JSON.stringify(v))));
    }
  }
  game.events = [];
  if (game.tickN % 10 === 0) sendRoster();
}

export function sendRoster() {
  const l = [...players.values()].map((p) => [p.id, p.name, p.cls, p.kills, p.gold, p.revived, p.downs, p.ffHits, p.relics, p.potions, p.sk]);
  broadcastAll({ t: 'ro', l });
  if (raiders.size) { // the raiders see only their own team (the party does not know who is waiting)
    const rl = [...raiders.values()].map((r) => [r.id, r.name, r.cls, r.kills, r.rs.stolen, r.revived, r.rs.downs, 0, [], 0]);
    const buf = frame(1, Buffer.from(JSON.stringify({ t: 'ro', l: rl })));
    for (const r of raiders.values()) sendRaw(r.client, buf);
  }
}

export function broadcastAll(obj) {
  const buf = frame(1, Buffer.from(JSON.stringify(obj)));
  for (const p of players.values()) sendRaw(p.client, buf);
}
