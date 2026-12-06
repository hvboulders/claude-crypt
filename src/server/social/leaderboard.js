import crypto from 'crypto';

import { envNum } from '../config.js';

// ---------- all-time leaderboard: Upstash Redis through its REST API (plain fetch, no packages) ----------
// Two sorted sets: the deepest runs (party), and the best single-run kill counts (heroes). Each member is a small JSON string.
export const LB_URL = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, ''), LB_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
export const LB_ON = /^https?:\/\//.test(LB_URL) && !!LB_TOKEN;
export const LB_PREFIX = String(process.env.LB_PREFIX || 'crypt:lb'), LB_MIN_DEPTH = envNum('LB_MIN_DEPTH', 2), LB_KEEP = envNum('LB_KEEP', 100), LB_SHOW = 50, LB_CACHE_MS = 60000;
export const LB_RUNS = LB_PREFIX + ':runs', LB_HEROES = LB_PREFIX + ':heroes';
export const lb = { cache: null, cacheT: 0, inflight: null, queue: [], busy: false, lastErr: '' };
export async function lbCmd(cmds) { // one pipeline request; returns the results in order, or throws
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(LB_URL + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + LB_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds), signal: ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j)) throw new Error('HTTP ' + r.status + (j && j.error ? ' ' + String(j.error).slice(0, 120) : ''));
    const bad = j.find((x) => x && x.error); if (bad) throw new Error(String(bad.error).slice(0, 120));
    return j.map((x) => x.result);
  } finally { clearTimeout(to); }
}
export const lbNew = () => crypto.randomBytes(5).toString('hex');
export function lbBuild(sum) { // the commands that record one finished run
  const at = Date.now(), team = (sum.team || []).map((t) => [String(t[0] || '?').slice(0, 14), t[1] | 0, t[2] | 0]);
  const run = { i: sum.rid, d: sum.depth | 0, k: sum.kills | 0, s: sum.secs | 0, l: sum.lvl | 0, b: (sum.bosses || []).length, t: team.map((t) => [t[0], t[1]]), at };
  const cmds = [['ZADD', LB_RUNS, run.d * 1e6 + Math.min(run.k, 999999), JSON.stringify(run)], ['ZREMRANGEBYRANK', LB_RUNS, 0, -(LB_KEEP + 1)]];
  const heroes = team.filter((t) => t[2] > 0).map((t, n) => [t[2] * 100 + Math.min(run.d, 99), JSON.stringify({ i: sum.rid + '.' + n, n: t[0], c: t[1], k: t[2], d: run.d, at })]);
  if (heroes.length) cmds.push(['ZADD', LB_HEROES, ...heroes.flat()], ['ZREMRANGEBYRANK', LB_HEROES, 0, -(LB_KEEP + 1)]);
  return cmds;
}
export function lbSubmit(sum) { // fire and forget: a failure is retried a few times, and never bothers the game
  if (!LB_ON || !sum || (sum.depth | 0) < LB_MIN_DEPTH || !(sum.team || []).length) return;
  lb.queue.push({ cmds: lbBuild(sum), tries: 0, next: 0 }); lbFlush();
}
export async function lbFlush() {
  if (lb.busy || !lb.queue.length) return;
  lb.busy = true;
  try {
    const now = Date.now(), item = lb.queue.find((q) => q.next <= now);
    if (item) {
      try { await lbCmd(item.cmds); lb.queue.splice(lb.queue.indexOf(item), 1); lb.cache = null; lb.cacheT = 0; lb.lastErr = ''; console.log('leaderboard: run recorded'); }
      catch (e) { item.tries++; item.next = Date.now() + 5000 * item.tries; lb.lastErr = e.message; console.log(`leaderboard: could not record a run (${e.message})` + (item.tries >= 5 ? ', giving up' : ', will retry')); if (item.tries >= 5) lb.queue.splice(lb.queue.indexOf(item), 1); }
    }
  } finally { lb.busy = false; }
  if (lb.queue.some((q) => q.next <= Date.now())) lbFlush();
}
export const lbParse = (arr, shape) => (arr || []).map((m) => { try { return shape(JSON.parse(m)); } catch { return null; } }).filter(Boolean);
export const lbStr = (v, n) => String(v == null ? '' : v).slice(0, n), lbNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export async function lbRead() { // the boards, cached for a minute so a busy lobby cannot burn through the free quota
  if (lb.cache && Date.now() - lb.cacheT < LB_CACHE_MS) return lb.cache;
  if (lb.inflight) return lb.inflight;
  lb.inflight = (async () => {
    try {
      const [runs, heroes] = await lbCmd([['ZREVRANGE', LB_RUNS, 0, LB_SHOW - 1], ['ZREVRANGE', LB_HEROES, 0, LB_SHOW - 1]]);
      lb.cache = {
        runs: lbParse(runs, (r) => ({ i: lbStr(r.i, 20), d: lbNum(r.d), k: lbNum(r.k), s: lbNum(r.s), l: lbNum(r.l), b: lbNum(r.b), t: (r.t || []).slice(0, 8).map((x) => [lbStr(x[0], 14), lbNum(x[1])]), at: lbNum(r.at) })),
        heroes: lbParse(heroes, (r) => ({ i: lbStr(r.i, 24), n: lbStr(r.n, 14), c: lbNum(r.c), k: lbNum(r.k), d: lbNum(r.d), at: lbNum(r.at) })),
      };
      lb.cacheT = Date.now(); lb.lastErr = ''; return lb.cache;
    } catch (e) { lb.lastErr = e.message; console.log(`leaderboard: could not read (${e.message})`); if (lb.cache) return lb.cache; throw e; }
    finally { lb.inflight = null; }
  })();
  return lb.inflight;
}
