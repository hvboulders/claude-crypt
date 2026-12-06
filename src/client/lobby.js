// Lobby, party polling, leaderboard, connection lifecycle and reconnects.
// ---------- lobby ----------
const clsBox = $('classes');
// Autoselect: the class with the fewest players in the party; ties go to the first of Cleric, Warrior, Lancer, Ranger, Rogue, Mage (the server decides on joining; this is the preview)
const AUTO_ORDER = [2, 0, 4, 3, 1, 5];
let partyCnt = CLS.map(() => 0), partyN = 0, partyMax = 8;
function autoPick(cnt) { let best = AUTO_ORDER[0]; for (const k of AUTO_ORDER) if (cnt[k] < cnt[best]) best = k; return best; }
const clsCards = [], pipEls = [];
let autoCard, autoPickEl;
function selectCls(i) { selCls = i; renderLobby(); }
{
  autoCard = document.createElement('div'); autoCard.className = 'cls auto';
  const b = document.createElement('b'); b.textContent = 'Autoselect';
  const s = document.createElement('small'); s.textContent = 'Picks the class your party needs most: the one with the fewest players, then by priority Cleric, Warrior, Lancer, Ranger, Rogue, Mage.';
  autoPickEl = document.createElement('small'); autoPickEl.className = 'pick';
  autoCard.append(b, s, autoPickEl); autoCard.onclick = () => selectCls(-1); clsBox.appendChild(autoCard);
}
CLS.forEach((c, i) => {
  const d = document.createElement('div'); d.className = 'cls'; d.style.setProperty('--c', c.col);
  const b = document.createElement('b'); b.textContent = c.n;
  const s = document.createElement('small'); s.textContent = c.d;
  const pips = document.createElement('div'); pips.className = 'pips';
  d.append(b, s, pips); d.onclick = () => selectCls(i);
  clsBox.appendChild(d); clsCards.push(d); pipEls.push(pips);
});
function renderLobby() {
  const pick = autoPick(partyCnt);
  autoCard.classList.toggle('sel', selCls < 0);
  autoPickEl.textContent = 'Right now this would pick: ' + CLS[pick].n;
  autoPickEl.style.color = CLS[pick].col;
  clsCards.forEach((d, i) => {
    d.classList.toggle('sel', i === selCls);
    const n = partyCnt[i], p = pipEls[i]; p.textContent = '';
    const lab = document.createElement('span'); lab.textContent = n ? 'In party:' : 'In party: none'; p.appendChild(lab);
    for (let k = 0; k < n; k++) p.appendChild(document.createElement('i'));
    p.style.opacity = n ? 1 : .55;
  });
  $('partyline').textContent = partyN ? `Party now: ${partyN} / ${partyMax} player${partyN === 1 ? '' : 's'}` : 'No one is in the party yet';
}
const fmtMins = (secs) => secs >= 90 ? `${Math.round(secs / 60)} min` : `${Math.round(secs)} s`;
let lbOn = false, lbTab = 0, lbData = null, lbMe = '';
async function lbLoad() { // the server caches the boards for a minute, so asking is cheap
  const r = await fetch(serverApi('/leaderboard'), { cache: 'no-store' });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.enabled) throw new Error(j && j.error ? j.error : 'The leaderboard is not reachable right now.');
  return (lbData = j);
}
const lbDate = (at) => at ? new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
function lbRender(msg) {
  const body = $('lbBody'); body.textContent = '';
  $('lbT0').classList.toggle('on', lbTab === 0); $('lbT1').classList.toggle('on', lbTab === 1);
  const say = (t) => { const d = document.createElement('div'); d.className = 'empty'; d.textContent = t; body.appendChild(d); };
  if (msg) return say(msg);
  if (!lbData) return say('Loading…');
  const rows = lbTab === 0 ? lbData.runs : lbData.heroes;
  if (!rows.length) return say(`Nothing here yet. Reach floor ${lbData.min || 2} to get on the board.`);
  const tb = document.createElement('table');
  const hr = document.createElement('tr');
  (lbTab === 0 ? [['#', 'l'], ['Party', 'l'], ['Floor', ''], ['Kills', ''], ['Time', ''], ['Date', '']] : [['#', 'l'], ['Hero', 'l'], ['Kills', ''], ['Floor', ''], ['Date', '']]).forEach(([h, c]) => { const th = document.createElement('th'); th.textContent = h; if (c) th.className = c; hr.appendChild(th); });
  tb.appendChild(hr);
  rows.forEach((r, n) => {
    const tr = document.createElement('tr');
    if (lbMe && (lbTab === 0 ? r.i === lbMe : String(r.i).startsWith(lbMe + '.'))) tr.className = 'me';
    const cell = (v, c) => { const td = document.createElement('td'); if (c) td.className = c; if (v instanceof Node) td.appendChild(v); else td.textContent = v; tr.appendChild(td); return td; };
    cell(n + 1, 'rk');
    if (lbTab === 0) {
      const box = document.createElement('span');
      (r.t || []).forEach(([nm, c], k) => { if (k) box.appendChild(document.createTextNode(', ')); const sp = document.createElement('span'); sp.textContent = nm; sp.style.color = (CLS[c] || CLS[0]).col; box.appendChild(sp); });
      cell(box, 'l'); cell(r.d); cell(r.k); cell(fmtDur(r.s)); cell(lbDate(r.at));
    } else {
      const c = CLS[r.c] || CLS[0], box = document.createElement('span'); box.textContent = r.n; box.style.color = c.col;
      const sm = document.createElement('small'); sm.textContent = ' ' + c.n; sm.style.opacity = '.6'; box.appendChild(sm);
      cell(box, 'l'); cell(r.k); cell(r.d); cell(lbDate(r.at));
    }
    tb.appendChild(tr);
  });
  body.appendChild(tb);
  const nt = document.createElement('div'); nt.className = 'note'; nt.textContent = lbTab === 0 ? 'Ranked by floor reached, then kills. Runs are recorded when a run ends or the party leaves.' : 'Ranked by kills in a single run.'; body.appendChild(nt);
}
async function lbOpen(me) {
  if (typeof me === 'string') lbMe = me;
  $('lb').style.display = 'flex'; $('lb').scrollTop = 0;
  lbRender(lbData ? '' : 'Loading…');
  try { await lbLoad(); lbRender(); } catch (e) { if (!lbData) lbRender(e.message); }
}
function lbClose() { $('lb').style.display = 'none'; }
$('lbBtn').addEventListener('click', () => lbOpen());
$('reLb').addEventListener('click', () => { lbTab = 0; lbOpen(); });
$('lbClose').addEventListener('click', lbClose);
$('lbT0').addEventListener('click', () => { lbTab = 0; lbRender(); });
$('lbT1').addEventListener('click', () => { lbTab = 1; lbRender(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('lb').style.display === 'flex') { lbClose(); e.preventDefault(); } });
async function lbRank(rid, tries) { // after a run ends the server writes to Redis in the background: look a few times for it
  const out = $('reRank');
  for (let n = 0; n < tries; n++) {
    await new Promise((r) => setTimeout(r, [1500, 3000, 5000][n] || 5000));
    if (!runEnded || lbMe !== rid) return;
    try {
      const j = await lbLoad(), i = j.runs.findIndex((r) => r.i === rid);
      if (i >= 0) { out.textContent = `🏆 Your run is #${i + 1} on the all-time leaderboard`; return; }
    } catch { /* try again */ }
  }
  if (runEnded && lbMe === rid) out.textContent = 'Your run is not in the top 50 (yet).';
}
async function pollParty() { // while you are in the lobby, keep the class distribution fresh
  if (joined) return;
  try {
    const j = await (await fetch(serverApi('/party'), { cache: 'no-store' })).json();
    if (Array.isArray(j.n) && j.n.length === CLS.length) { partyCnt = j.n; partyN = j.total | 0; partyMax = j.max | 0 || 8; renderLobby(); }
    srvPw = !!j.pw; $('pw').style.display = srvPw ? '' : 'none';
    lbOn = !!j.lb; $('lbWrap').style.display = lbOn ? '' : 'none';
    const bits = [];
    if (j.v) bits.push('v' + j.v);
    if (j.reset > 0) bits.push(`an empty party resets after ${fmtMins(j.reset)}`);
    if (j.afk > 0) bits.push(`a party idle for ${fmtMins(j.afk * 60)} is sent back here`);
    $('srvnote').textContent = bits.join(' · ');
  } catch { /* server not reachable yet */ }
}
// The lobby only polls while someone is actually looking at it: a forgotten tab must not keep a free host awake.
let lastAct = Date.now();
for (const evn of ['pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(evn, () => { lastAct = Date.now(); }, { passive: true });
setInterval(() => { if (!joined && !runEnded && !document.hidden && Date.now() - lastAct < 120000) pollParty(); }, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastAct = Date.now(); pollParty(); } });
$('name').value = localStorage.getItem('crypt_name') || '';
{ const sv = localStorage.getItem('crypt_cls'); selCls = sv === 'auto' ? -1 : Number(sv || 0) % CLS.length; }
$('pw').value = store.get('crypt_pw');
renderLobby(); pollParty();

function resize() {
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
}
addEventListener('resize', resize); resize();

function join() {
  if (joined || runEnded) return;
  joinName = $('name').value.trim() || 'Hero'; joinCls = selCls < 0 ? 'auto' : selCls; PW = $('pw').value; store.set('crypt_pw', PW);
  localStorage.setItem('crypt_name', joinName); localStorage.setItem('crypt_cls', joinCls);
  $('err').textContent = '';
  openSocket(false);
}
// One socket at a time; every handler checks it still belongs to the current attempt, so a stale socket cannot undo a newer one.
function openSocket(rejoin) {
  const my = ++sockGen;
  if (ws) { try { ws.close(); } catch { /* already closed */ } }
  const s = new WebSocket(serverSocketUrl()); ws = s;
  // a rejoin keeps your class (the server hands your progress back for the same token); a first join sends what you picked
  s.onopen = () => { if (my === sockGen) s.send(JSON.stringify({ t: 'join', name: joinName, cls: rejoin && myCls != null ? myCls : joinCls, tok: TOK, pw: PW })); };
  s.onerror = () => { if (my === sockGen && !joined && !reconnecting) $('err').textContent = 'Could not connect to the server.'; };
  s.onclose = () => { if (my === sockGen) onSockClose(); };
  s.onmessage = (e) => { if (my === sockGen) onMsg(JSON.parse(e.data)); };
}
function onSockClose() {
  if (runEnded) return;
  if (joined || reconnecting) startReconnect();
}
function reconnText() {
  const left = Math.max(0, Math.ceil((RECONN_MAX_MS - (Date.now() - reconnSince)) / 1000));
  $('reconn').textContent = ''; const a = document.createElement('div'); a.textContent = 'Connection lost — reconnecting…';
  const b = document.createElement('small'); b.textContent = `Your progress is kept for a few minutes. A sleeping server can take a minute to wake up. Giving up in ${left}s.`; $('reconn').append(a, b);
}
function startReconnect() {
  if (!reconnecting) { reconnecting = true; reconnSince = Date.now(); }
  $('reconn').style.display = 'block'; reconnText();
  if (reconnTimer) return;
  reconnTimer = setTimeout(() => {
    reconnTimer = 0;
    if (!reconnecting || runEnded) return;
    if (Date.now() - reconnSince > RECONN_MAX_MS) { giveUpReconnect(); return; }
    openSocket(true); // if this fails too, its onclose schedules the next try
  }, reconnSince === 0 || Date.now() - reconnSince < 1500 ? 600 : 2000);
}
setInterval(() => { if (reconnecting && !runEnded) { if (Date.now() - reconnSince > RECONN_MAX_MS && !reconnTimer) giveUpReconnect(); else reconnText(); } }, 1000);
function giveUpReconnect() {
  reconnecting = false; if (reconnTimer) { clearTimeout(reconnTimer); reconnTimer = 0; }
  $('reconn').textContent = ''; const a = document.createElement('div'); a.textContent = 'Could not get back in.';
  const b = document.createElement('small'); b.textContent = 'The server may have restarted or gone to sleep. Go back to the lobby to join again.';
  const btn = document.createElement('button'); btn.textContent = 'Back to the lobby'; btn.onclick = () => location.reload();
  $('reconn').append(a, b, btn);
}
$('go').onclick = join;
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

