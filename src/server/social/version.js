import { readFileSync } from 'fs';

// ---------- version: the newest semantic-version tag on GitHub, matched to the commit the host deployed ----------
// Render sets RENDER_GIT_COMMIT. If that commit carries a tag, that tag is the version; if it is newer than the latest tag it shows "0.4.2+".
// With no network or no tags, package.json's version is used. Public repos need no token (GitHub allows 60 anonymous requests an hour; this makes about one an hour).
let pkg = {};
try { pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')); } catch { /* running without package.json */ }
export let VERSION = pkg.version || '';
const REPO_URL = (pkg.repository && (pkg.repository.url || pkg.repository)) || '';

export const GH_REPO = String(process.env.GITHUB_REPO || '').trim() || ((/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(REPO_URL) || [])[1] || '');
export const GH_API = String(process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
export const VERSION_LOOKUP = !/^(off|0|false|no)$/i.test(process.env.VERSION_LOOKUP || '') && !!GH_REPO;
export let VERSION_SRC = VERSION_LOOKUP ? 'pending' : 'package.json', VERSION_ERR = ''; // shown on /healthz so a failed tag lookup can be diagnosed without the host logs
export const semverOf = (t) => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(t)); return m ? [+m[1], +m[2], +m[3]] : null; };
export const semverCmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export function pickVersion(tags, commit) { // tags: [{name, commit:{sha}}]; returns a version string or ''
  const ok = (tags || []).map((t) => ({ n: String(t && t.name || ''), sha: String(t && t.commit && t.commit.sha || ''), v: semverOf(t && t.name) })).filter((t) => t.v).sort((a, b) => semverCmp(b.v, a.v));
  if (!ok.length) return '';
  const hit = commit && ok.find((t) => t.sha === commit);
  if (hit) return hit.v.join('.');
  return ok[0].v.join('.') + (commit ? '+' : '');
}
export const r403 = (e) => /HTTP 403|HTTP 429/.test(String(e && e.message));
export async function refreshVersion() {
  let again = 600000; // retry in ten minutes after a failure or an untagged commit
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 6000);
  try {
    const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'crypt-game' }; if (process.env.GITHUB_TOKEN) h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    const r = await fetch(`${GH_API}/repos/${GH_REPO}/tags?per_page=100`, { headers: h, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const v = pickVersion(await r.json(), String(process.env.RENDER_GIT_COMMIT || '').trim());
    if (v) { if (v !== VERSION) console.log(`version: ${v} (from the ${GH_REPO} tags)`); VERSION = v; VERSION_SRC = 'tags'; VERSION_ERR = ''; if (!v.endsWith('+')) again = 3600000; }
    else { VERSION_SRC = 'package.json'; VERSION_ERR = 'no tags like v1.2.3 found in ' + GH_REPO; console.log('version: ' + VERSION_ERR + `; showing ${VERSION}`); }
  } catch (e) { VERSION_SRC = 'package.json'; VERSION_ERR = (e.name === 'AbortError' ? 'timed out' : e.message) + (r403(e) ? ' (GitHub rate limit? set GITHUB_TOKEN)' : ''); console.log(`version: could not read the GitHub tags (${VERSION_ERR}); showing ${VERSION}`); }
  finally { clearTimeout(to); }
  setTimeout(refreshVersion, again).unref();
}
export function startVersionLookup() { if (VERSION_LOOKUP) refreshVersion(); }
