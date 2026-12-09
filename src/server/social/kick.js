import { KICK_BAN_MS, KICK_COOL_MS, KICK_IDLE_SECS, KICK_VOTE_MS, kickBans } from '../config.js';
import { curLob, ev, game, players } from '../core/state.js';
import { broadcastAll } from '../net/broadcast.js';
import { onClose } from '../net/session.js';
import { frame, send } from '../net/websocket.js';

// ---------- vote kick: any teammate can be put to a vote (with three or more players); someone idle for KICK_IDLE_SECS can be voted out in a pair too, and moving cancels that vote ----------
export const idleSecs = (p, now = Date.now()) => Math.max(0, Math.floor((now - (p.activeT || now)) / 1000));
export const kickNeed = () => Math.floor((players.size - 1) / 2) + 1; // a majority of everyone except the player in question
export function kickMsg() {
  const k = game.kick, t = k && players.get(k.to);
  if (!k || !t) return { t: 'kickvote', to: 0 };
  return { t: 'kickvote', to: k.to, name: t.name, idle: k.idle ? 1 : 0, v: [...k.v], need: kickNeed(), secs: Math.max(0, Math.ceil((KICK_VOTE_MS - (Date.now() - k.t0)) / 1000)) };
}
export function doKick(t) {
  const k0 = game.kick; game.kick = null;
  const c = t.client;
  if (t.tok) kickBans.set(curLob.id + '|' + t.tok, Date.now() + KICK_BAN_MS);
  ev({ k: 'msg', text: `${t.name} was voted out of the party${k0 && k0.idle ? ' for being idle' : ''}` });
  send(c, { t: 'kicked', secs: Math.round(KICK_BAN_MS / 1000) });
  c.kicked = true; onClose(c); c.player = null; c.ended = true;
  setTimeout(() => { try { c.socket.end(frame(8, Buffer.alloc(0))); } catch { /* already gone */ } }, 500);
  console.log(`vote kick: ${t.name} removed${k0 && k0.idle ? ' for being idle' : ''}`);
  broadcastAll(kickMsg());
}
export function checkKick() { // true when the vote is over (kicked, or the target left on their own)
  const k = game.kick; if (!k) return false;
  const t = players.get(k.to);
  if (!t) { game.kick = null; broadcastAll(kickMsg()); return true; }
  for (const id of [...k.v]) if (!players.has(id) || id === k.to) k.v.delete(id);
  if (!k.v.size) { game.kick = null; broadcastAll(kickMsg()); return true; } // everyone who wanted it has left
  if (players.size >= 2 && k.v.size >= kickNeed()) { doKick(t); return true; }
  return false;
}
export function cancelKick(text, cool) {
  game.kick = null; if (cool) game.kickCool = Date.now() + KICK_COOL_MS;
  ev({ k: 'msg', text }); broadcastAll(kickMsg());
}
export function handleKick(p, m) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  if (KICK_IDLE_SECS <= 0) return note('Vote kick is switched off on this server.');
  const t = players.get(Number(m.to) | 0), k = game.kick, now = Date.now();
  if (!t || t === p) return;
  if (k) { // a vote is already running: pressing the button for the same player adds your yes
    if (k.to !== t.id || p.id === k.to) return;
    if (!k.v.has(p.id)) { k.v.add(p.id); ev({ k: 'msg', text: `${p.name} votes to remove ${t.name} (${k.v.size}/${kickNeed()})` }); }
    if (!checkKick()) broadcastAll(kickMsg());
    return;
  }
  if (now < game.kickCool) return note('Give it a moment before calling another vote.');
  const idle = t.state === 0 && idleSecs(t, now) >= KICK_IDLE_SECS; // an idle player can be voted out by a lone teammate; anyone else needs a party of three or more, so two players cannot just boot each other
  if (!idle && players.size < 3) return note('With only two of you a vote can only remove someone who has been idle. Use End run, or drag a teammate who is down or away.');
  game.kick = { to: t.id, v: new Set([p.id]), t0: now, idle };
  ev({ k: 'msg', text: `${p.name} started a vote to remove ${t.name}${idle ? ' for being idle' : ''} (1/${kickNeed()})` });
  if (!checkKick()) broadcastAll(kickMsg());
}
export function kickHousekeeping(now) {
  for (const [tok, until] of kickBans) if (until < now) kickBans.delete(tok);
  const k = game.kick;
  if (k) {
    const t = players.get(k.to);
    if (!t) checkKick();
    else if (k.idle && t.activeT > k.t0) cancelKick(`${t.name} is back: the vote was called off`, true);
    else if (k.idle && t.state !== 0) cancelKick(`${t.name} is down: the vote was called off`, false);
    else if (now - k.t0 > KICK_VOTE_MS) cancelKick(`The vote to remove ${t.name} expired`, true);
    else checkKick();
  }
  if (KICK_IDLE_SECS <= 0) return;
  const l = [];
  if (players.size > 1) for (const p of players.values()) if (p.state === 0) { const sc = idleSecs(p, now); if (sc >= KICK_IDLE_SECS) l.push([p.id, sc]); }
  if (l.length || game.idleSent) { game.idleSent = l.length > 0; broadcastAll({ t: 'idle', l }); }
}
