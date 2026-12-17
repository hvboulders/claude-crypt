import { BARD_R, CLS_BARD, DT, SONGS, STUMBLE } from '../config.js';
import { ev, game, players } from '../core/state.js';
import { r1 } from '../core/util.js';
import { ETYPES } from '../data/enemies.js';
import { hasRelic } from '../data/relics.js';
import { hostile, sameSide } from './teams.js';

// ---------- the Bard ----------
// Hold the ability key to play: the arrow keys (or WASD) become notes instead of movement, and you stand still while you do. Play a song's four notes in order
// and everyone within BARD_R gets its buff. Each song has its own cooldown. A wrong note makes you stumble for a moment and start over.
const BUFF_OF = { hymn: 'dmg', step: 'haste', aria: 'guard' };
export const songCdMax = (p, i) => SONGS[i].cd * Math.pow(0.88, p.up.ab) * (hasRelic(p, 'hourglass') ? 0.7 : 1);
export const isPlaying = (p) => p.cls === CLS_BARD && p.state === 0 && !!p.input.ab;
export function bardNote(p, n) {
  if (p.cls !== CLS_BARD || p.state !== 0 || game.phase !== 'play' || !(n >= 0 && n <= 3) || p.silence > 0) return;
  if (!(p.input.ab || p.abTap) || p.noteLock > 0) return;
  const buf = p.notes, next = SONGS.filter((s) => buf.every((v, i) => s.seq[i] === v) && s.seq[buf.length] === n);
  if (!next.length) { // a wrong note
    p.notes = []; p.noteLock = STUMBLE;
    ev({ k: 'sour', x: r1(p.x), y: r1(p.y - 14) });
    return;
  }
  buf.push(n);
  ev({ k: 'note', x: r1(p.x), y: r1(p.y - 14), n, i: buf.length, p: p.id });
  const done = next.find((s) => s.seq.length === buf.length);
  if (done) { p.notes = []; castSong(p, SONGS.indexOf(done)); }
}
export function castSong(p, i) {
  const S = SONGS[i];
  if (p.songCd[i] > 0) { ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: `${S.name} is not ready (${Math.ceil(p.songCd[i])}s)`, col: '#c8ccd8' }); return false; }
  p.songCd[i] = songCdMax(p, i);
  let n = 0; const key = BUFF_OF[S.id];
  if (key) {
    for (const q of players.values()) {
      if (q.state !== 0 || !sameSide(p, q) || Math.hypot(q.x - p.x, q.y - p.y) > BARD_R) continue;
      q.buff[key] = Math.max(q.buff[key], S.dur);
      if (q !== p) n++;
      ev({ k: 'ring', x: r1(q.x), y: r1(q.y), r: 20, c: S.col });
    }
  } else if (game.sk) { // Discord in a skirmish: the other teams' fighters near you are slowed
    for (const q of players.values()) {
      if (q.state !== 0 || !hostile(p, q) || Math.hypot(q.x - p.x, q.y - p.y) > BARD_R) continue;
      q.slow = Math.max(q.slow || 0, S.dur * 0.5); n++;
      ev({ k: 'ring', x: r1(q.x), y: r1(q.y), r: 16, c: S.col });
    }
  } else { // Discord: the enemies near you slow down and take more damage
    for (const e of game.enemies) {
      if (!e.alive || Math.hypot(e.x - p.x, e.y - p.y) > BARD_R + ETYPES[e.type].r) continue;
      e.slow = S.dur; e.vuln = S.dur; n++;
      ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 16, c: S.col });
    }
  }
  p.stat.buffed += key ? n : Math.min(n, 1);
  ev({ k: 'song', x: r1(p.x), y: r1(p.y), r: BARD_R, i, c: S.col });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 26), txt: S.name, col: S.col });
  return true;
}
export function tickBard(p) { // every player ticks their buffs; Bards also their songs and the stumble lock
  for (const k in p.buff) if (p.buff[k] > 0) p.buff[k] = Math.max(0, p.buff[k] - DT);
  if (p.ward > 0) p.ward -= DT;
  if (p.noteLock > 0) p.noteLock -= DT;
  for (let i = 0; i < p.songCd.length; i++) if (p.songCd[i] > 0) p.songCd[i] = Math.max(0, p.songCd[i] - DT);
  if (p.cls === CLS_BARD && !p.input.ab && p.notes.length) p.notes = []; // let go of the key: the song is abandoned
}
