import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { gzipSync } from 'zlib';
import { fileURLToPath } from 'url';

import { TST_MAX } from '../game/testing.js';
import { AFK_MINUTES, ALLOWED_ORIGINS, CLASSES, CONN_TIMEOUT_MS, PARTY_CLASSES, EMPTY_RESET_SECS, MAX_CONN_PER_IP, MAX_PLAYERS, PASSWORD, SK_MAX } from '../config.js';
import { CENSOR_ON, censor, isBad } from '../core/censor.js';
import { MAX_ROOMS, enter, lobbies, players, roomSlug } from '../core/state.js';
import { dayKey } from '../core/util.js';
import { raidSlots } from '../game/raid.js';
import { classCounts, onClose, onMessage } from '../net/session.js';
import { GUID, frame } from '../net/websocket.js';
import { LB_MIN_DEPTH, LB_ON, lb, lbRead } from '../social/leaderboard.js';
import { VERSION, VERSION_ERR, VERSION_SRC } from '../social/version.js';

// ---------- HTTP + upgrade ----------
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const CLIENT_ROOT = path.join(ROOT, 'src', 'client');
const ALLOWED_ORIGIN_SET = new Set(ALLOWED_ORIGINS.map((origin) => {
  try { return new URL(origin).origin; } catch { return ''; }
}).filter(Boolean));

// Same-origin requests are always allowed. A separately hosted client (for
// example Cloudflare Pages) must be listed in ALLOWED_ORIGINS.
function originAllowed(origin, host) {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    if (host && u.host === host) return true;
    return ALLOWED_ORIGIN_SET.has(u.origin);
  } catch {
    return false;
  }
}
function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !originAllowed(origin, req.headers.host)) return {};
  return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
}

export const pwOk = (given) => {
  const h = (x) => crypto.createHash('sha256').update(String(x == null ? '' : x)).digest();
  return crypto.timingSafeEqual(h(given), h(PASSWORD));
};

let page = null; // index.html, read once and gzipped (it is large); re-read if the file changes
function getPage() {
  const file = path.join(ROOT, 'index.html'), st = fs.statSync(file);
  if (!page || page.mtime !== st.mtimeMs) { const raw = fs.readFileSync(file); page = { mtime: st.mtimeMs, raw, gz: gzipSync(raw, { level: 9 }) }; }
  return page;
}

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
function serveStatic(url, req, res) {
  let rel;
  try { rel = decodeURIComponent(url.slice('/src/client/'.length)); } catch { res.writeHead(400); res.end('Bad request'); return; }
  const file = path.normalize(path.join(CLIENT_ROOT, rel));
  if (!file.startsWith(CLIENT_ROOT + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) throw new Error('not a file');
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(file));
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

export const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const cors = corsHeaders(req);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...cors,
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }
  if (url === '/' || url === '/index.html') {
    let pg; try { pg = getPage(); } catch { res.writeHead(500); res.end('index.html missing'); return; }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : gz ? pg.gz : pg.raw);
  } else if (url.startsWith('/src/client/')) {
    serveStatic(url, req, res);
  } else if (url === '/healthz') { // for the host's health check
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, v: VERSION, vs: VERSION_SRC, ve: VERSION_ERR, up: Math.round(process.uptime()), players: [...lobbies.values()].reduce((a, l) => a + l.players.size, 0), rooms: lobbies.size, floor: lobbies.get('main').game.depth, lb: LB_ON ? (lb.lastErr ? 'error' : 'ok') : 'off' }));
  } else if (url === '/leaderboard') {
    const h = { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    if (!LB_ON) { res.writeHead(200, h); res.end('{"enabled":false}'); return; }
    lbRead().then((d) => { res.writeHead(200, h); res.end(JSON.stringify({ enabled: true, min: LB_MIN_DEPTH, runs: d.runs, speed: d.speed, heroes: d.heroes, raid: d.raid || [], daily: d.daily || [], day: d.day || dayKey() })); },
      () => { res.writeHead(502, h); res.end('{"enabled":true,"error":"The leaderboard is not reachable right now."}'); });
  } else if (url === '/party') { // the lobby shows who is already playing as what
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    let asked = ''; try { asked = new URL(req.url, 'http://x').searchParams.get('room') || ''; } catch { /* odd url */ }
    const lob = lobbies.get(asked ? roomSlug(asked) : 'main'); if (lob) enter(lob);
    res.end(JSON.stringify({ n: (lob ? classCounts() : CLASSES.map(() => 0)).slice(0, PARTY_CLASSES), total: lob ? players.size : 0, gone: lob ? 0 : 1, room: lob ? lob.id : '', rooms: [...lobbies.values()].map((l) => [l.id, l.name, l.players.size, l.game.depth, l.perm ? 1 : 0, l.opts.raids ? 1 : 0, MAX_PLAYERS, l.raiders.size, l.opts.daily ? 1 : 0, l.opts.skirmish || 0, l.opts.skirmish ? SK_MAX : l.opts.testing ? TST_MAX : MAX_PLAYERS, l.opts.skirmish ? Array.from({ length: l.opts.skirmish }, (_, t) => [...l.players.values()].filter((q) => q.sk === t).length) : null, l.opts.testing ? 1 : 0]), rs: lob ? raidSlots() : null, dy: dayKey(), mr: MAX_ROOMS, cn: CENSOR_ON ? 1 : 0, cfa: censor ? 1 : 0, bad: CENSOR_ON && asked && isBad(asked) ? 1 : 0, max: MAX_PLAYERS, v: VERSION, pw: PASSWORD ? 1 : 0, reset: EMPTY_RESET_SECS, afk: AFK_MINUTES, lb: LB_ON ? 1 : 0 }));
  } else { res.writeHead(404); res.end('Not found'); }
});

export const allClients = new Set(), ipCount = new Map();
export const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const origin = req.headers.origin; // same-origin pages, or an origin listed in ALLOWED_ORIGINS
  if (!originAllowed(origin, req.headers.host)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  const ip = clientIp(req);
  if ((ipCount.get(ip) || 0) >= MAX_CONN_PER_IP) { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
  ipCount.set(ip, (ipCount.get(ip) || 0) + 1);
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);
  const client = { socket, player: null, closed: false, ip, t0: Date.now(), lastRx: Date.now() };
  allClients.add(client);
  let buf = Buffer.alloc(0);
  let frags = [];

  socket.on('data', (chunk) => {
    client.lastRx = Date.now();
    buf = Buffer.concat([buf, chunk]);
    if (buf.length > 1 << 17) { socket.destroy(); return; }
    for (;;) {
      if (buf.length < 2) break;
      const fin = !!(buf[0] & 0x80);
      const op = buf[0] & 0x0f;
      const masked = !!(buf[1] & 0x80);
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) break; len = buf.readUInt32BE(2) * 4294967296 + buf.readUInt32BE(6); off = 10; }
      if (!masked || len > 65536) { socket.destroy(); return; }
      if (buf.length < off + 4 + len) break;
      const mask = buf.subarray(off, off + 4);
      const data = Buffer.alloc(len);
      for (let i = 0; i < len; i++) data[i] = buf[off + 4 + i] ^ mask[i & 3];
      buf = buf.subarray(off + 4 + len);

      if (op === 8) { socket.end(frame(8, Buffer.alloc(0))); return; }
      if (op === 9) { socket.write(frame(10, data)); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) frags = [data]; else if (op === 0) frags.push(data);
      if (fin) {
        const text = Buffer.concat(frags).toString('utf8');
        frags = [];
        onMessage(client, text);
      }
    }
  });
  const gone = () => { if (allClients.delete(client)) { const n = (ipCount.get(ip) || 1) - 1; if (n > 0) ipCount.set(ip, n); else ipCount.delete(ip); } onClose(client); };
  socket.on('end', () => socket.end()); // http sockets are half-open by default: when the peer hangs up without a close frame, hang up too
  socket.on('close', gone);
  socket.on('error', () => { gone(); socket.destroy(); });
});

// Keep-alive: ping everyone so proxies do not close quiet connections, and drop connections that have gone silent (a sleeping phone would otherwise stay in the
// party as a ghost, and the stairs wait for every living player).
setInterval(() => {
  const now = Date.now();
  for (const c of [...allClients]) {
    if (now - c.lastRx > CONN_TIMEOUT_MS || (!c.player && !c.ended && now - c.t0 > Math.min(20000, CONN_TIMEOUT_MS))) { c.socket.destroy(); continue; }
    if (!c.socket.destroyed && c.socket.writable) c.socket.write(frame(9, Buffer.alloc(0)));
  }
}, Math.max(1000, Math.min(10000, CONN_TIMEOUT_MS / 3)));
