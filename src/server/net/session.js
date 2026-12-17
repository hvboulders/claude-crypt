import { SK_MAX, SK_NAMES, BOMB_START, CHAT_MAX, PARTY_CLASSES, SHRIEK_MSG_MAX, CLASSES, SONGS, EMOTE_COUNT, FRIENDLY_FIRE, KICK_IDLE_SECS, MAX_PLAYERS, PARK_MS, PASSWORD, PIN_MAX, PLAYER_R, TILE, VIS, VIS2, allocPinId, kickBans } from '../config.js';
import { CENSOR_ON, isBad, maskBad } from '../core/censor.js';
import { MAX_ROOMS, allocPid, circleHitsWall, cleanRoomName, curLob, enter, ev, game, lobbies, los, makeLobby, maxHp, parked, players, raiders, roomSlug } from '../core/state.js';
import { dayKey } from '../core/util.js';
import { CHECKS } from '../data/checks.js';
import { ETYPES, TELE } from '../data/enemies.js';
import { M } from '../data/modifiers.js';
import { RELICS } from '../data/relics.js';
import { POTION_MAX, SHOP_ITEMS, SHRINE_ITEMS, newSh, newUps } from '../data/shop.js';
import { MARK_BONUS, MARK_GAP, MARK_SECS, newStat } from '../data/teamwork.js';
import { qtePress } from '../game/abilities.js';
import { newRaider, raidOpen } from '../game/raid.js';
import { TST_MAX, TST_NAME, handleTest, tstInit, tstPlace } from '../game/testing.js';
import { skAutoClass, skInit, skPick, skRespawn, skStart } from '../game/skirmish.js';
import { bardNote } from '../game/songs.js';
import { buildAdjust, giveStarter } from '../game/gadgets.js';
import { angerShopkeeper, doCheck, nearShop, sendChecks } from '../game/checks.js';
import { handleGive } from '../game/give.js';
import { usePotion } from '../game/potions.js';
import { checkEndVotes, rescaleBosses, voteMsg, voteNeed } from '../game/run.js';
import { handleBuy, shopMsg } from '../game/shop.js';
import { handleShrine, shrineMsg } from '../game/shrine.js';
import { pwOk } from '../http/server.js';
import { broadcastAll, sendRoster } from './broadcast.js';
import { lanUrls } from './invite.js';
import { frame, send } from './websocket.js';
import { checkKick, handleKick, kickMsg } from '../social/kick.js';
import { floorMsg, placePlayer } from '../world/floor.js';

// ---------- message handling ----------
export function cleanName(n) {
  const s = String(n || '').replace(/[^\w \-.!?]/g, '').trim().slice(0, 14);
  return s || 'Hero';
}

// Class distribution of the current party, and the Autoselect rule: the class with the fewest players wins; ties go to the first in AUTO_ORDER.
export const AUTO_ORDER = [2, 0, 4, 3, 1, 5, 6, 7]; // Cleric, Warrior, Lancer, Ranger, Rogue, Mage, Bard, Artificer
export function classCounts() { const n = CLASSES.map(() => 0); for (const p of players.values()) n[p.cls]++; return n; }
export const autoRaider = () => { const n = CLASSES.map(() => 0); for (const r of raiders.values()) n[r.cls]++; let best = PARTY_CLASSES; for (let c = PARTY_CLASSES; c < CLASSES.length; c++) if (n[c] < n[best]) best = c; return best; };
export function autoClass() {
  const n = classCounts(); let best = AUTO_ORDER[0];
  for (const c of AUTO_ORDER) if (n[c] < n[best]) best = c;
  return best;
}
function initMsg(p, lob) {
  return {
    t: 'init', id: p.id, room: lob.name, rid: lob.id, tile: TILE, ff: FRIENDLY_FIRE, kd: KICK_IDLE_SECS, vis: VIS / TILE, tm: p.team ? 1 : 0,
    et: ETYPES.map((e) => [e.n, e.r, e.reach, TELE(e), e.shot ? Math.round(e.shot.spd * e.shot.life) : e.charge ? Math.round(e.charge.spd * e.charge.time) : 0]),
    shop: SHOP_ITEMS.map((i) => [i.id, i.name, i.desc, i.max]), shr: SHRINE_ITEMS.map((i) => [i.id, i.name, i.desc, i.max, i.kind]), pmax: POTION_MAX, urls: lanUrls(), rl: RELICS.map((r) => [r.id, r.name, r.desc, r.col, r.ic]),
    ck: CHECKS.map((c) => [c.id, c.name, c.ab.map((a) => a.toUpperCase()).join('/'), c.desc, c.ctx || '', c.once ? 1 : 0]),
  };
}
function joinRaider(client, m, lob) { // sign up as a raider: you watch the party until a raid hits a floor (see game/raid.js)
  if (!raidOpen()) { send(client, { t: 'noraid', why: !lob.opts.raids ? 'off' : 'party' }); return; }
  const cls = m.cls === 'auto' ? autoRaider() : Math.max(PARTY_CLASSES, Math.min(CLASSES.length - 1, Number(m.cls) | 0));
  const r = newRaider(client, allocPid(), cleanName(m.name), cls);
  if (CENSOR_ON && isBad(r.name)) r.name = 'Raider' + (10 + (r.id % 90));
  client.cf = m.cf ? 1 : 0; client.player = r; raiders.set(r.id, r);
  send(client, initMsg(r, lob)); send(client, floorMsg());
  send(client, { t: 'chat', pid: 0, name: '', c: 0, text: `You are a ${CLASSES[cls].name} in the raiding party. You watch the heroes until a raid hits a floor (from floor 2, roughly every other floor). Then you are dropped at the start room: steal the strongbox and bring it back, and drag fallen heroes to the cage (hold V).`, sys: 1 });
  sendRoster();
}
export function onMessage(client, text) {
  if (text.length > 2000) return;
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m !== 'object') return;

  if (m.t === 'join' && !client.player) {
    if (PASSWORD && !pwOk(m.pw)) { send(client, { t: 'badpw' }); setTimeout(() => { try { client.socket.end(frame(8, Buffer.alloc(0))); } catch { /* gone */ } }, 300); return; }
    const day = m.daily ? dayKey() : '', rawRoom = day ? 'Daily ' + day : String(m.room == null ? '' : m.room).trim(), want = rawRoom ? roomSlug(rawRoom) : 'main';
    if (!day && want.startsWith('daily-')) { send(client, { t: 'noroom', why: 'name' }); return; } // those names belong to the Daily
    if (!want) { send(client, { t: 'noroom', why: 'name' }); return; }
    if (CENSOR_ON && rawRoom && isBad(rawRoom)) { send(client, { t: 'noroom', why: 'censor' }); return; }
    const banUntil = typeof m.tok === 'string' ? kickBans.get(want + '|' + m.tok) : 0;
    if (banUntil && banUntil > Date.now()) { send(client, { t: 'kicked', secs: Math.ceil((banUntil - Date.now()) / 1000), again: 1 }); setTimeout(() => { try { client.socket.end(frame(8, Buffer.alloc(0))); } catch { /* gone */ } }, 300); return; }
    let lob = lobbies.get(want);
    if (!lob) {
      if (!m.create && !day) { send(client, { t: 'noroom', why: 'gone' }); return; }
      if (lobbies.size >= MAX_ROOMS) { send(client, { t: 'noroom', why: 'max', max: MAX_ROOMS }); return; }
      lob = makeLobby(cleanRoomName(rawRoom) || want, want, { raids: want === TST_NAME || m.raids === 0 || m.raids === false ? false : true, daily: day || '', skirmish: m.sk && !day && want !== TST_NAME ? Math.max(2, Math.min(4, Number(m.skn) | 0 || 2)) : 0, testing: want === TST_NAME }); // (the room's creator sets whether raiding parties are allowed, and how many may play)
    }
    enter(lob); client.lob = lob;
    const SKM = !!game.sk; // a skirmish room: any of the twelve classes, on a team
    const TST = !!game.test; // the testing room (game/testing.js)
    if (TST && (m.sk || m.raider)) { send(client, { t: 'noroom', why: 'testing' }); return; }
    if (SKM !== !!m.sk) { send(client, { t: 'noroom', why: SKM ? 'skirmish' : 'dungeon' }); return; }
    if (players.size >= (SKM ? SK_MAX : TST ? TST_MAX : MAX_PLAYERS)) { send(client, { t: 'full' }); return; }
    if (SKM && !players.size) { skStart(game.sk.n); game.sk.round = 1; } // (an empty room starts fresh)
    if (m.raider && !SKM) { joinRaider(client, m, lob); return; }
    const tok = !SKM && !TST && typeof m.tok === 'string' && /^[\w-]{8,40}$/.test(m.tok) && ![...players.values()].some((q) => q.tok === m.tok) ? m.tok : '';
    const back = tok && parked.get(tok);
    const resume = back && Date.now() - back.t < PARK_MS && (m.cls === 'auto' || Number(m.cls) === back.cls) ? back : null;
    if (back) parked.delete(tok);
    const skTeam = SKM ? skPick(Number.isInteger(m.skteam) ? m.skteam : -1) : 0;
    const cls = SKM ? (m.cls === 'auto' ? skAutoClass(skTeam) : Math.max(0, Math.min(CLASSES.length - 1, Number(m.cls) | 0))) : resume ? resume.cls : m.cls === 'auto' ? autoClass() : Math.max(0, Math.min(PARTY_CLASSES - 1, Number(m.cls) | 0));
    const p = {
      id: allocPid(), client, name: cleanName(m.name), cls,
      x: 0, y: 0, a: 0, hp: 1, state: 0, cd: 0, abcd: 0, hurt: 0, invuln: 0, downT: 0, rev: 0,
      up: newUps(), sh: newSh(), potions: 0, potT: 0, stat: newStat(), markAt: 0, giveAt: 0, relics: [], bombs: BOMB_START, bombCd: 0, wantBomb: false, ckCd: {}, ckUsed: {}, disc: 0, stealth: 0, sneakMul: 1, elem: 0, qte: null, buff: { dmg: 0, haste: 0, guard: 0 }, ward: 0, notes: [], noteLock: 0, songCd: SONGS.map(() => 0), bag: [0, 0, 0], cd2: 0, cd2max: 1, flame: null, sTap: 0, kills: 0, gold: 0, revived: 0, downs: 0, dmgDone: 0, ffHits: 0, kbx: 0, kby: 0, dash: null,
      input: { mx: 0, my: 0, a: 0, f: 0, ab: 0, s: 0 },
    };
    let renamed = false; if (CENSOR_ON && isBad(p.name)) { p.name = 'Hero' + (10 + (p.id % 90)); renamed = true; }
    client.cf = m.cf ? 1 : 0;
    p.tok = tok; p.activeT = Date.now();
    if (resume) { // a reconnect: keep what they had earned (but no free heal)
      Object.assign(p, { up: resume.up, sh: resume.sh || newSh(), stat: resume.stat || newStat(), potions: resume.potions | 0, relics: resume.relics, bombs: resume.bombs, gold: resume.gold, kills: resume.kills, revived: resume.revived, downs: resume.downs, ffHits: resume.ffHits, ckUsed: resume.ckUsed, ckCd: resume.ckCd });
      p.hp = Math.max(Math.ceil(maxHp(p) * 0.25), Math.round(maxHp(p) * resume.hpf));
    } else p.hp = maxHp(p);
    game.dirty = true; game.emptySince = 0;
    if (SKM) { // into the arena at their team's base (no shop, shrines, relics or gear here: everyone fights at the same level)
      client.player = p; players.set(p.id, p); skInit(p, skTeam); skRespawn(p, true);
      send(client, initMsg(p, lob)); send(client, floorMsg()); send(client, pinsMsg());
      ev({ k: 'msg', text: `${p.name} (${CLASSES[cls].name}) joined the ${SK_NAMES[skTeam]} team` });
      send(client, { t: 'chat', pid: 0, name: '', c: 0, text: `You are on the ${SK_NAMES[skTeam]} team. Take down the other teams and hold the shrine in the middle alone for points. A fallen fighter can be picked up by a teammate for a few seconds, then returns at the base.`, sys: 1 });
      sendRoster(); return;
    }
    if (TST) { // the proving ground: any hero, no shop or run to keep
      client.player = p; players.set(p.id, p); tstInit(p); tstPlace(p); giveStarter(p);
      send(client, initMsg(p, lob)); send(client, floorMsg()); send(client, pinsMsg());
      ev({ k: 'msg', text: `${p.name} (${CLASSES[cls].name}) entered the testing ground` });
      send(client, { t: 'chat', pid: 0, name: '', c: 0, text: 'Welcome to the testing ground. Hit the dummies, spawn monsters, switch class and use the tools panel (P) on the left. Nothing you do here counts.', sys: 1 });
      sendRoster(); return;
    }
    // join next to a living party member if there is one
    const buddy = [...players.values()].find((q) => q.state === 0);
    placePlayer(p, !resume);
    if (!resume && !game.cross && game.phase === 'play') giveStarter(p); // joining a floor under way: the free Sentry too
    if (resume) p.hp = Math.max(Math.ceil(maxHp(p) * 0.25), Math.round(maxHp(p) * resume.hpf)); // placePlayer adds a top-up of its own; a rejoin gets none
    if (buddy) { p.x = buddy.x + 12; p.y = buddy.y; if (circleHitsWall(p.x, p.y, PLAYER_R)) { p.x = buddy.x; p.y = buddy.y; } }
    client.player = p;
    players.set(p.id, p);
    rescaleBosses(players.size);
    send(client, initMsg(p, lob));
    send(client, floorMsg());
    send(client, pinsMsg());
    send(client, shopMsg(p));
    send(client, shrineMsg(p));
    sendChecks(p);
    ev({ k: 'msg', text: resume ? `${p.name} (${CLASSES[cls].name}) rejoined the party` : `${p.name} (${CLASSES[cls].name}) joined the party` });
    if (renamed) send(client, { t: 'chat', pid: 0, name: '', c: 0, text: `That name is not allowed on this server, so you are ${p.name}.`, sys: 1 });
    if (game.endVotes.size) send(client, voteMsg());
    if (game.kick) send(client, kickMsg());
    sendRoster();
    return;
  }

  const p = client.player;
  if (!p) return;
  if (client.lob && client.lob !== curLob) enter(client.lob);
  if (m.t !== 'in') p.activeT = Date.now(); // anything but the constant stream of input packets counts as being here
  if (p.team && m.t !== 'in' && m.t !== 'chat' && m.t !== 'cf') return; // raiders only move, fight and talk (to each other)
  if (game.test && (m.t === 'endrun' || m.t === 'kick' || m.t === 'buy' || m.t === 'shrine' || m.t === 'give' || m.t === 'shopfight' || m.t === 'check')) return; // no run, shop or checks in the yard
  if (m.t === 'tst') { if (game.test) handleTest(p, m); return; }
  if (game.sk && (m.t === 'endrun' || m.t === 'kick' || m.t === 'buy' || m.t === 'shrine' || m.t === 'give' || m.t === 'potion' || m.t === 'bomb' || m.t === 'shopfight' || m.t === 'check')) return; // none of those exist in an arena
  if (m.t === 'endrun') {
    if (game.endVotes.has(p.id)) game.endVotes.delete(p.id);
    else { game.endVotes.add(p.id); if (game.endVotes.size === 1) game.endVoteT = Date.now(); }
    if (checkEndVotes()) return;
    ev({ k: 'msg', text: game.endVotes.has(p.id) ? `${p.name} votes to end the run (${game.endVotes.size}/${voteNeed()})` : `${p.name} withdraws the vote to end the run` });
    broadcastAll(voteMsg());
    return;
  }
  if (m.t === 'kick') { handleKick(p, m); return; }
  if (m.t === 'buy') { handleBuy(p, String(m.id)); return; }
  if (m.t === 'shrine') { handleShrine(p, m); return; }
  if (m.t === 'give') { handleGive(p, m); return; }
  if (m.t === 'potion') { usePotion(p); return; }
  if (m.t === 'bomb') { p.wantBomb = true; return; }
  if (m.t === 'shopfight') { // pick a fight with the shopkeeper on purpose: the only way to get his stash on demand
    const sh = game.shop;
    if (game.phase !== 'play' || p.state !== 0 || !sh || sh.state || !nearShop(p)) return;
    ev({ k: 'msg', text: `${p.name} picks a fight with the shopkeeper!` });
    angerShopkeeper(false);
    return;
  }
  if (m.t === 'check') { doCheck(p, String(m.id)); return; }
  if (m.t === 'emote') { // emote wheel: just a short cosmetic event for everyone to see (ids are defined in the client)
    const id = m.id, now = Date.now();
    if (!Number.isInteger(id) || id < 0 || id >= EMOTE_COUNT || now - (p.emoteAt || 0) < 600) return;
    p.emoteAt = now;
    ev({ k: 'emote', pid: p.id, e: id });
    return;
  }
  if (m.t === 'pin') { // map pin: an emote icon dropped at a world position, shown on everyone's map. Pinning next to your own pin removes it.
    const id = m.id, x = Number(m.x), y = Number(m.y), now = Date.now();
    if (!Number.isInteger(id) || id < 0 || id >= EMOTE_COUNT || !Number.isFinite(x) || !Number.isFinite(y) || now - (p.pinAt || 0) < 300) return;
    p.pinAt = now;
    const px = Math.max(0, Math.min(game.W * TILE, x)), py = Math.max(0, Math.min(game.H * TILE, y));
    if (tryMark(p, id, px, py, now)) return; // pinging an enemy marks it instead of dropping a map pin
    const mine = game.pins.filter((q) => q.pid === p.id), near = mine.find((q) => Math.hypot(q.x - px, q.y - py) < 28);
    if (near) game.pins = game.pins.filter((q) => q !== near);
    else {
      if (mine.length >= PIN_MAX) game.pins = game.pins.filter((q) => q !== mine[0]);
      game.pins.push({ id: allocPinId(), pid: p.id, e: id, x: px, y: py, t: now });
    }
    broadcastAll(pinsMsg());
    return;
  }
  if (m.t === 'cf') { client.cf = m.on ? 1 : 0; return; } // hide bad language in my chat (see CENSOR)
  if (m.t === 'shout') { // the line this player's Shriek will show above their head (the Bard's /shriek command); stored only, nothing is broadcast until they shriek
    p.shout = String(m.text == null ? '' : m.text).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, SHRIEK_MSG_MAX);
    return;
  }
  if (m.t === 'chat') { // typed chat, shown in everyone's notification feed and above the speaker's head
    const text = String(m.text == null ? '' : m.text).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    if (!text) return;
    const now = Date.now();
    p.chatT = (p.chatT || []).filter((t) => now - t < 8000);
    if (p.chatT.length >= 5) { send(client, { t: 'chat', pid: 0, name: '', c: 0, text: 'Slow down, you are sending messages too fast.', sys: 1 }); return; }
    p.chatT.push(now);
    const masked = maskBad(text); // everyone gets the masked text when the server enforces it, or when they asked to hide bad language
    for (const q of p.team ? raiders.values() : players.values()) send(q.client, { t: 'chat', pid: p.id, name: p.name, c: p.cls, text: CENSOR_ON || q.client.cf ? masked : text }); // (each team talks among itself)
    return;
  }
  if (m.t === 'in') {
    const axis = (x) => (Number.isFinite(x) ? Math.max(-1, Math.min(1, Math.round(x * 100) / 100)) : 0); // keys send -1/0/1, a touch stick sends any direction; the speed is the same either way (the tick normalises it)
    p.input.mx = axis(Number(m.mx));
    p.input.my = axis(Number(m.my));
    const a = Number(m.a);
    if (Number.isFinite(a)) p.input.a = a;
    p.input.f = m.f ? 1 : 0;
    if (p.input.mx || p.input.my || m.f || m.ab || m.s) p.activeT = Date.now();
    p.input.ab = m.ab ? 1 : 0;
    p.input.s = m.s ? 1 : 0;
    p.input.dg = m.dg ? 1 : 0; // the drag key (holding it counts as being here)
    if (m.dg) p.activeT = Date.now();
    if (m.s) p.sTap = 1;
    if (m.ab) p.abTap = 1; // latched until the next tick, so a quick tap is not lost between two input packets
  } else if (m.t === 'qte') qtePress(p, Number(m.q));
  else if (m.t === 'note') bardNote(p, Number(m.n) | 0);
  else if (m.t === 'bn') buildAdjust(p, Number(m.d) | 0); // the Artificer's left / right while holding E: use fewer or more parts
}

// Ping an enemy to call it out: it takes MARK_BONUS more damage from everyone for MARK_SECS. One mark per player (a new one moves it).
export const partySees = (x, y) => { const vis2 = VIS2 * M().vis * M().vis; for (const v of players.values()) if (v.state < 2 && (v.x - x) ** 2 + (v.y - y) ** 2 <= vis2 && los(v.x, v.y, x, y)) return true; return false; };
export function tryMark(p, emote, x, y, now) {
  if (game.phase !== 'play' || p.state !== 0 || now - p.markAt < MARK_GAP) return false;
  let best = null, bd = 1e9;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d <= ETYPES[e.type].r + 16 && d < bd && partySees(e.x, e.y)) { best = e; bd = d; }
  }
  if (!best) return false;
  p.markAt = now;
  const fresh = !(best.mark && best.mark.by === p.id);
  for (const e of game.enemies) if (e !== best && e.mark && e.mark.by === p.id) e.mark = null;
  best.mark = { by: p.id, t: MARK_SECS, emote };
  if (fresh) { p.stat.marks++; ev({ k: 'msg', text: `${p.name} marked the ${ETYPES[best.type].n}: +${Math.round((MARK_BONUS - 1) * 100)}% damage on it` }); }
  return true;
}
export function pinsMsg() { return { t: 'pins', l: game.pins.map((q) => [q.id, q.pid, q.e, Math.round(q.x), Math.round(q.y)]) }; }

export function onClose(client) {
  if (client.closed) return;
  client.closed = true;
  const p = client.player;
  if (p) {
    if (client.lob) enter(client.lob);
    if (p.team) { raiders.delete(p.id); if (p.hostage && p.hostage.captor === p) p.hostage.captor = null; game.fields.delete(p.id); sendRoster(); return; } // a raider leaves: nothing to park, no one to tell
    players.delete(p.id);
    rescaleBosses(players.size);
    if (p.tok) parked.set(p.tok, { t: Date.now(), name: p.name, cls: p.cls, up: p.up, sh: p.sh, stat: p.stat, potions: p.potions, relics: p.relics, bombs: p.bombs, gold: p.gold, kills: p.kills, revived: p.revived, downs: p.downs, ffHits: p.ffHits, ckUsed: p.ckUsed, ckCd: p.ckCd, hpf: p.state === 0 ? p.hp / maxHp(p) : 0.3 });
    if (!players.size) game.emptySince = Date.now();
    if (game.pins.some((q) => q.pid === p.id)) { game.pins = game.pins.filter((q) => q.pid !== p.id); broadcastAll(pinsMsg()); }
    game.fields.delete(p.id);
    if (!client.kicked) ev({ k: 'msg', text: `${p.name} left the party` });
    sendRoster();
    if (game.kick && !client.kicked) { if (!checkKick()) broadcastAll(kickMsg()); }
    if (game.endVotes.has(p.id) || game.endVotes.size) { game.endVotes.delete(p.id); if (!checkEndVotes()) broadcastAll(voteMsg()); }
  }
}

