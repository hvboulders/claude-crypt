import { BOMB_DMG, BOMB_FUSE, BOMB_MAX_LIVE, BOMB_R, DT, FF_MULT, FRIENDLY_FIRE, PLAYER_R, TILE } from '../config.js';
import { ev, game, isOpaque, los, pdm, players } from '../core/state.js';
import { r1, rnd, rr } from '../core/util.js';
import { ETYPES } from '../data/enemies.js';
import { hasRelic } from '../data/relics.js';
import { damagePlayer, hurtEnemy } from './combat.js';
import { makeEnemy, pickType } from './enemies.js';
import { shrineMsg } from './shrine.js';
import { hostileProxy } from './teams.js';
import { broadcastAll } from '../net/broadcast.js';
import { send } from '../net/websocket.js';

// ---------- bombs ----------
export function placeBomb(p) {
  p.bombCd = 0.4;
  if (p.bombs <= 0 || game.bombs.filter((b) => b.owner === p).length >= BOMB_MAX_LIVE) return;
  if (game.bombs.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 10)) return;
  p.bombs--; p.stealth = 0; p.stat.bombs++; // bombs are loud
  game.bombs.push({ x: p.x, y: p.y, owner: p, fuse: hasRelic(p, 'fuse') ? 0.9 : BOMB_FUSE });
}

export function blastReaches(bx, by, tx, ty) { // is there a clear line from the bomb to this tile (walls stop the blast, rocks don't)
  const dx = (tx + 0.5) * TILE - bx, dy = (ty + 0.5) * TILE - by, n = Math.ceil(Math.hypot(dx, dy) / 6);
  for (let i = 1; i < n; i++) {
    const sx = Math.floor((bx + (dx * i) / n) / TILE), sy = Math.floor((by + (dy * i) / n) / TILE);
    if (sx === tx && sy === ty) return true;
    if (isOpaque(sx, sy)) return false;
  }
  return true;
}

export function rockLoot(tx, ty) {
  const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, r = Math.random();
  if (r < 0.16) game.loot.push({ kind: 0, x, y, v: rr(3, 7) * game.depth });
  else if (r < 0.26) game.loot.push({ kind: 2, x, y, v: 1 });
  else if (r < 0.32) game.loot.push({ kind: 1, x, y, v: 35 });
}

export function explodeBomb(b) {
  const o = b.owner, dmg = BOMB_DMG * pdm(o) * (hasRelic(o, 'fuse') ? 2 : 1);
  ev({ k: 'boom', x: r1(b.x), y: r1(b.y) });
  for (const e of game.enemies) {
    if (!e.alive || !hostileProxy(e, o) || Math.hypot(e.x - b.x, e.y - b.y) > BOMB_R + ETYPES[e.type].r || !los(b.x, b.y, e.x, e.y)) continue;
    hurtEnemy(e, dmg, o, 260, Math.atan2(e.y - b.y, e.x - b.x), false);
  }
  if (FRIENDLY_FIRE) {
    for (const q of players.values()) {
      if (q.state !== 0 || Math.hypot(q.x - b.x, q.y - b.y) > BOMB_R + PLAYER_R || !los(b.x, b.y, q.x, q.y)) continue;
      const before = q.hp;
      damagePlayer(q, BOMB_DMG * FF_MULT, b.x, b.y, true);
      if (q.hp < before && q !== o) o.ffHits++;
    }
  }
  for (const other of game.bombs) if (Math.hypot(other.x - b.x, other.y - b.y) < BOMB_R) other.fuse = Math.min(other.fuse, 0.15); // chain reaction
  const changes = [], opened = [], stash = [];
  const bx = Math.floor(b.x / TILE), by = Math.floor(b.y / TILE), n = Math.ceil(BOMB_R / TILE) + 1;
  for (let ty = by - n; ty <= by + n; ty++) {
    for (let tx = bx - n; tx <= bx + n; tx++) {
      const v = game.grid[ty * game.W + tx];
      if (v !== 2 && v !== 3) continue;
      if (Math.hypot((tx + 0.5) * TILE - b.x, (ty + 0.5) * TILE - b.y) > BOMB_R + 6 || !blastReaches(b.x, b.y, tx, ty)) continue;
      breakTile(tx, ty, changes, opened, stash);
    }
  }
  finishBreak(changes, opened, o, 'blew open', stash);
}

// Turn a rock (2) or cracked wall (3) into floor. A cracked wall is either a secret room's door (pushed to `opened`) or a stash wall (pushed to `stash`).
export function breakTile(tx, ty, changes, opened, stash) {
  const { W, H, grid } = game;
  if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1) return false;
  const i = ty * W + tx, v = grid[i];
  if (v !== 2 && v !== 3) return false;
  grid[i] = 0; changes.push([tx, ty, 0]);
  if (v === 2) rockLoot(tx, ty);
  else { const sec = game.secrets.find((q) => q.door[0] === tx && q.door[1] === ty); if (sec) opened.push(sec); else stash.push([tx, ty]); }
  return true;
}
export function finishBreak(changes, opened, who, verb, stash) {
  for (const sec of opened) {
    sec.open = true;
    for (let y = sec.y; y < sec.y + sec.h; y++) for (let x = sec.x; x < sec.x + sec.w; x++) changes.push([x, y, 0]);
    ev({ k: 'banner', text: 'A secret room!' });
    ev({ k: 'msg', text: `${who.name} ${verb} a secret room!` });
  }
  if (changes.length) broadcastAll({ t: 'tiles', c: changes, sr: opened.map((sec) => [sec.x, sec.y, sec.w, sec.h]) });
  for (const [tx, ty] of stash) crackReward(tx, ty, who);
}

// What a stash wall hides: gold, bombs, health, a free shop upgrade, or an ambush.
export function crackReward(tx, ty, who) {
  const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, d = game.depth; let r = Math.random();
  const at = (kind, v) => game.loot.push({ kind, x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 16, v });
  let what;
  if (r >= 0.64 && r < 0.82 && game.shrines.length) r = Math.random() * 0.64; // one shrine a floor is plenty: this one becomes an ordinary reward
  if (r < 0.2) { for (let i = 3 + rnd(3); i > 0; i--) at(0, rr(6, 12) * d); what = 'a stash of gold'; }
  else if (r < 0.34) { for (let i = 1 + rnd(2); i > 0; i--) at(2, 1); what = 'some bombs'; }
  else if (r < 0.5) { at(4, 1); what = 'a health potion'; }
  else if (r < 0.64) { at(3, -1); what = 'a free upgrade'; }
  else if (r < 0.82) { // a stone shrine: the niche is sealed with unbreakable stone (tile 4) and becomes something you can pray at
    game.grid[ty * game.W + tx] = 4; game.shrines.push({ tx, ty, x, y });
    broadcastAll({ t: 'tiles', c: [[tx, ty, 4]] });
    ev({ k: 'banner', text: 'A Stone Shrine!' });
    ev({ k: 'msg', text: `${who.name} uncovered a Stone Shrine! It holds the party's bank and sells things the shopkeeper does not.` });
    for (const q of players.values()) send(q.client, shrineMsg(q));
    return;
  } else { // ambush: monsters were sealed in the wall, with a little gold as bait
    const spots = [[x, y]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (game.grid[(ty + dy) * game.W + tx + dx] === 0) spots.push([x + dx * TILE * 0.6, y + dy * TILE * 0.6]);
    for (let i = 2 + (Math.max(1, players.size) >> 1) + (d >= 4 ? 1 : 0); i > 0; i--) {
      const s = spots[i % spots.length], e = makeEnemy(pickType(d), s[0] + (Math.random() - 0.5) * 8, s[1] + (Math.random() - 0.5) * 8, Math.max(1, players.size));
      e.awake = true; game.enemies.push(e);
    }
    at(0, rr(8, 14) * d);
    ev({ k: 'banner', text: 'Ambush!' });
    ev({ k: 'msg', text: `${who.name} crumbled a cracked wall. Something was waiting inside!` });
    return;
  }
  ev({ k: 'msg', text: `${who.name} crumbled a cracked wall and found ${what}!` });
}

export function updateBombs() {
  if (!game.bombs.length) return;
  const live = [], blown = [];
  for (const b of game.bombs) { b.fuse -= DT; (b.fuse <= 0 ? blown : live).push(b); }
  game.bombs = live;
  for (const b of blown) explodeBomb(b);
}

