// Lobby, room picker, party polling, leaderboard, connection lifecycle and reconnects.
// ---------- lobby ----------
const clsBox = $('classes');
// Autoselect: the class with the fewest players in the party; ties go to the first of Cleric, Warrior, Lancer, Ranger, Rogue, Mage, Bard, Artificer (the server decides on joining; this is the preview)
const AUTO_ORDER = [2, 0, 4, 3, 1, 5, 6, 7];
let partyCnt = CLS.slice(0, PARTY_N).map(() => 0), partyN = 0, partyMax = 8;
function autoPick(cnt) { let best = AUTO_ORDER[0]; for (const k of AUTO_ORDER) if (cnt[k] < cnt[best]) best = k; return best; }
const clsCards = [], pipEls = [];
let autoCard, autoPickEl;
function selectCls(i) { if (skMode) skCls = i; else selCls = i; renderLobby(); }
{
  autoCard = document.createElement('div'); autoCard.className = 'cls auto';
  const b = document.createElement('b'); b.textContent = 'Autoselect';
  const s = document.createElement('small'); s.textContent = 'Picks the class your party needs most: the one with the fewest players, then by priority Cleric, Warrior, Lancer, Ranger, Rogue, Mage, Bard, Artificer.';
  autoPickEl = document.createElement('small'); autoPickEl.className = 'pick';
  autoCard.append(b, s, autoPickEl); autoCard.onclick = () => selectCls(-1); clsBox.appendChild(autoCard);
}
CLS.slice(0, PARTY_N).forEach((c, i) => {
  const d = document.createElement('div'); d.className = 'cls'; d.style.setProperty('--c', c.col);
  const pips = document.createElement('div'); pips.className = 'pips';
  d.append(classHead(i, 52), pips); d.onclick = () => selectCls(i);
  clsBox.appendChild(d); clsCards.push(d); pipEls.push(pips);
});
const rCards = [], rPips = []; // the raiders' own four cards (they only show when you choose to raid)
CLS.forEach((c, i) => {
  if (!c.raider) return;
  const d = document.createElement('div'); d.className = 'cls'; d.style.setProperty('--c', c.col);
  const pips = document.createElement('div'); pips.className = 'pips';
  d.append(classHead(i, 52), pips); d.onclick = () => { if (skMode) skCls = i; else selRcls = i; renderLobby(); };
  $('rclasses').appendChild(d); rCards.push(d); rPips.push(pips);
});
function setTeam(r) { joinAsRaider = !!r && raidOpts.on && raidOpts.open > 0; renderLobby(); }
$('tmHero').addEventListener('click', () => setTeam(false));
$('tmRaid').addEventListener('click', () => setTeam(true));
const roomExists = () => roomList.some((r) => r[0] === roomWanted() && !!r[9] === skMode);
const roomOtherKind = () => roomList.find((r) => r[0] === roomWanted() && !!r[9] !== skMode); // same name, but the other game mode
const skRoom = () => roomList.find((r) => r[0] === roomWanted() && r[9]) || null;
function setMode(sk) {
  if (skMode === sk) return; skMode = sk;
  const cur = $('roomName').value.trim().toLowerCase();
  if (!cur || cur === 'main' || cur === 'arena') $('roomName').value = sk ? 'Arena' : 'Main';
  renderRooms(); renderLobby(); clearTimeout(roomPollT); roomPollT = setTimeout(pollParty, 100);
}
$('mdCoop').addEventListener('click', () => setMode(false));
$('mdSk').addEventListener('click', () => setMode(true));
$('optSkN').addEventListener('change', () => { skNew = Number($('optSkN').value) || 2; renderLobby(); });
function renderSkTeams() { // the team buttons: Auto plus one per team, with how many are on each
  const box = $('skTeams'); box.textContent = '';
  const rm = skRoom(), n = rm ? rm[9] : skNew, cnt = rm && Array.isArray(rm[11]) ? rm[11] : [], mx = rm ? rm[10] : 16, tot = cnt.reduce((a, b) => a + b, 0);
  const lab = document.createElement('div'); lab.className = 'lab'; lab.textContent = 'TEAM'; box.appendChild(lab);
  const small = Math.min(...Array.from({ length: n }, (_, t) => cnt[t] | 0));
  if (skTeamSel >= n || (skTeamSel >= 0 && (cnt[skTeamSel] | 0) > small)) skTeamSel = -1; // that team filled up: fall back to auto
  const mk = (t) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.team = t;
    if (t < 0) { b.textContent = 'Auto'; const sm = document.createElement('small'); sm.textContent = 'smallest team'; b.appendChild(sm); }
    else { b.style.setProperty('--c', SK_COLS[t]); b.style.color = SK_COLS[t]; b.textContent = SK_NAMES[t]; const sm = document.createElement('small'); sm.textContent = (cnt[t] | 0) + ' in team'; sm.style.color = '#e8eaf6'; b.appendChild(sm); b.disabled = (cnt[t] | 0) > small; }
    b.classList.toggle('on', skTeamSel === t); b.addEventListener('click', () => { skTeamSel = t; renderLobby(); }); box.appendChild(b);
  };
  mk(-1); for (let t = 0; t < n; t++) mk(t);
  box.title = `${tot} / ${mx} in this arena`;
}
$('guideBtn').addEventListener('click', () => openGuide(selCls));
function renderLobby() {
  const pick = autoPick(partyCnt);
  autoCard.classList.toggle('sel', selCls < 0);
  autoPickEl.textContent = 'Right now this would pick: ' + CLS[pick].n;
  autoPickEl.style.color = CLS[pick].col;
  const curCls = skMode ? skCls : selCls;
  autoCard.classList.toggle('sel', curCls < 0);
  autoCard.querySelector('small').textContent = skMode ? 'Picks the class your team has the fewest of, so every team ends up with a mix.' : 'Picks the class your party needs most: the one with the fewest players, then by priority Cleric, Warrior, Lancer, Ranger, Rogue, Mage, Bard, Artificer.';
  autoPickEl.style.display = skMode ? 'none' : '';
  clsCards.forEach((d, i) => {
    d.classList.toggle('sel', i === curCls);
    const n = partyCnt[i], p = pipEls[i]; p.textContent = '';
    const lab = document.createElement('span'); lab.textContent = n ? 'In party:' : 'In party: none'; p.appendChild(lab);
    for (let k = 0; k < n; k++) p.appendChild(document.createElement('i'));
    p.style.opacity = n ? 1 : .55; p.style.display = skMode ? 'none' : '';
  });
  if (skMode) { // Skirmish: every class on one screen, a team pick, no raid options
    joinAsRaider = false;
    $('modePick').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.id === 'mdSk') === skMode));
    $('skInfo').style.display = ''; $('teamPick').style.display = 'none'; $('raidLine').style.display = 'none'; $('skTeams').style.display = '';
    $('classes').style.display = ''; $('rclasses').style.display = '';
    rCards.forEach((d, k) => { d.classList.toggle('sel', skCls === 8 + k); rPips[k].style.display = 'none'; });
    $('optRaidsWrap').style.display = 'none'; $('optSkWrap').style.display = '';
    renderSkTeams();
    $('go').textContent = 'Enter the arena'; $('guideBtn').style.display = '';
    $('roomOpts').style.display = roomsSeen && !roomExists() ? '' : 'none';
    $('partyline').textContent = partyN ? `In this arena now: ${partyN} / ${(skRoom() || [])[10] || 16} fighters` : 'No one is in this arena yet';
    $('dailyBtn').style.display = $('dailyNote').style.display = 'none';
    return;
  }
  $('modePick').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.id === 'mdSk') === skMode));
  $('skInfo').style.display = 'none'; $('skTeams').style.display = 'none'; $('optRaidsWrap').style.display = ''; $('optSkWrap').style.display = 'none';
  rPips.forEach((p) => { p.style.display = ''; });
  { // heroes or raiders: the raider side only shows when this room allows raids and has a party of three
    const rs = raidOpts, can = rs.on && rs.open > 0 && roomExists();
    if (joinAsRaider && !can) joinAsRaider = false;
    $('teamPick').style.display = roomExists() && rs.on ? 'flex' : 'none'; $('tmRaid').disabled = !can; $('tmHero').classList.toggle('on', !joinAsRaider); $('tmRaid').classList.toggle('on', joinAsRaider);
    $('classes').style.display = joinAsRaider ? 'none' : ''; $('rclasses').style.display = joinAsRaider ? '' : 'none';
    const rl = $('raidLine'); rl.style.display = roomExists() && rs.on ? '' : 'none';
    rl.textContent = joinAsRaider ? `Raiders play against the party: they hit hard but have less health, and drop in on a floor (from floor 2, roughly every other floor) to steal the strongbox and take hostages. You watch the heroes until a raid starts. Raiders in this room: ${rs.raiders}.`
      : !rs.party ? 'Raiders can sign up once a hero is in the room.' : rs.raiders ? `${rs.raiders} raider${rs.raiders === 1 ? ' is' : 's are'} signed up in this room. Prefer to play against the party? Pick Raiders.` : 'Raids can hit this room from floor 2. Prefer to play against the party? Pick Raiders.';
    rCards.forEach((d, k) => { d.classList.toggle('sel', selRcls === 8 + k); const n = rs.rc[k] | 0, p = rPips[k]; p.textContent = ''; const lab = document.createElement('span'); lab.textContent = n ? 'Raiding:' : 'Raiding: none'; p.appendChild(lab); for (let q = 0; q < n; q++) p.appendChild(document.createElement('i')); p.style.opacity = n ? 1 : .55; });
    $('go').textContent = joinAsRaider ? 'Join the raiding party' : roomWanted() === 'testing' ? 'Enter the testing ground' : 'Enter the crypt';
    $('roomOpts').style.display = roomsSeen && !roomExists() && roomWanted() !== 'testing' ? '' : 'none';
  }
  $('partyline').textContent = partyN ? `In this room now: ${partyN} / ${partyMax} player${partyN === 1 ? '' : 's'}` : 'No one is in this room yet';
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
  $('lbT0').classList.toggle('on', lbTab === 0); $('lbT1').classList.toggle('on', lbTab === 1); $('lbT2').classList.toggle('on', lbTab === 2); $('lbT3').classList.toggle('on', lbTab === 3); $('lbT4').classList.toggle('on', lbTab === 4);
  const say = (t) => { const d = document.createElement('div'); d.className = 'empty'; d.textContent = t; body.appendChild(d); };
  if (msg) return say(msg);
  if (!lbData) return say('Loading…');
  if (lbTab === 3) { // the raiders' board: ranked by score, one row per raider per raid
    const rrows = lbData.raid || [];
    if (!rrows.length) return say('No raids on the board yet. Sign up as a raider when a room has three or more heroes.');
    const tb = document.createElement('table'), hr = document.createElement('tr');
    [['#', 'l'], ['Raider', 'l'], ['Score', ''], ['Gold', ''], ['Floor', ''], ['Result', ''], ['Date', '']].forEach(([h, c]) => { const th = document.createElement('th'); th.textContent = h; if (c) th.className = c; hr.appendChild(th); });
    tb.appendChild(hr);
    const OUT = { stolen: 'Strongbox stolen', banked: 'Beaten', repelled: 'Beaten', withdraw: 'Withdrew', left: 'Outrun', cancel: '' };
    rrows.forEach((r, n) => {
      const tr = document.createElement('tr'), cell = (v, c) => { const td = document.createElement('td'); if (c) td.className = c; if (v instanceof Node) td.appendChild(v); else td.textContent = v; tr.appendChild(td); };
      const c = CLS[r.c] || CLS[8], box = document.createElement('span'); box.textContent = r.n; box.style.color = c.col; const sm = document.createElement('small'); sm.textContent = ' ' + c.n; sm.style.opacity = '.6'; box.appendChild(sm);
      cell(n + 1, 'rk'); cell(box, 'l'); cell(r.s); cell(r.g); cell(r.d); cell(OUT[r.o] != null ? OUT[r.o] : r.o || ''); cell(lbDate(r.at)); tb.appendChild(tr);
    });
    body.appendChild(tb);
    const nt = document.createElement('div'); nt.className = 'note'; nt.textContent = 'Ranked by raid score: gold lifted, hostages taken, heroes downed and damage dealt, with a bonus for stealing the strongbox. Gold is your share of what the raiders made off with.'; body.appendChild(nt);
    return;
  }
  const rows = lbTab === 0 ? lbData.runs : lbTab === 4 ? lbData.daily || [] : lbTab === 2 ? lbData.speed || [] : lbData.heroes, party = lbTab !== 1; // tabs 0 and 2 list parties, tab 1 single heroes
  if (!rows.length && lbTab === 4) return say(`No Daily runs yet for ${lbData.day || 'today'}. Everyone gets the same dungeon: play it from the lobby and be first on the board.`);
  if (!rows.length) return say(`Nothing here yet. Reach floor ${lbData.min || 2} to get on the board.`);
  const tb = document.createElement('table');
  const hr = document.createElement('tr');
  (lbTab === 2 ? [['#', 'l'], ['Party', 'l'], ['Floor', ''], ['Time', ''], ['Kills', ''], ['Date', '']] : lbTab === 0 || lbTab === 4 ? [['#', 'l'], ['Party', 'l'], ['Floor', ''], ['Kills', ''], ['Time', ''], ['Date', '']] : [['#', 'l'], ['Hero', 'l'], ['Kills', ''], ['Floor', ''], ['Date', '']]).forEach(([h, c]) => { const th = document.createElement('th'); th.textContent = h; if (c) th.className = c; hr.appendChild(th); });
  tb.appendChild(hr);
  rows.forEach((r, n) => {
    const tr = document.createElement('tr');
    if (lbMe && (party ? r.i === lbMe : String(r.i).startsWith(lbMe + '.'))) tr.className = 'me';
    const cell = (v, c) => { const td = document.createElement('td'); if (c) td.className = c; if (v instanceof Node) td.appendChild(v); else td.textContent = v; tr.appendChild(td); return td; };
    cell(n + 1, 'rk');
    if (party) {
      const box = document.createElement('span');
      (r.t || []).forEach(([nm, c], k) => { if (k) box.appendChild(document.createTextNode(', ')); const sp = document.createElement('span'); sp.textContent = nm; sp.style.color = (CLS[c] || CLS[0]).col; box.appendChild(sp); });
      cell(box, 'l'); cell(r.d); if (lbTab === 2) { cell(fmtDur(r.s)); cell(r.k); } else { cell(r.k); cell(fmtDur(r.s)); } cell(lbDate(r.at));
    } else {
      const c = CLS[r.c] || CLS[0], box = document.createElement('span'); box.textContent = r.n; box.style.color = c.col;
      const sm = document.createElement('small'); sm.textContent = ' ' + c.n; sm.style.opacity = '.6'; box.appendChild(sm);
      cell(box, 'l'); cell(r.k); cell(r.d); cell(lbDate(r.at));
    }
    tb.appendChild(tr);
  });
  body.appendChild(tb);
  const nt = document.createElement('div'); nt.className = 'note'; nt.textContent = lbTab === 4 ? `Daily run ${lbData.day || ''}: the same dungeon for everyone, ranked by floor reached then kills. The board starts fresh each day (UTC midnight), and Daily runs do not count towards the all-time boards.` : lbTab === 0 ? 'Ranked by floor reached, then kills. Runs are recorded when a run ends or the party leaves.' : lbTab === 2 ? 'Ranked by floor reached, then the fastest time. The clock runs from the start of the run to its end, resting included.' : 'Ranked by kills in a single run.'; body.appendChild(nt);
}
async function lbOpen(me) {
  if (typeof me === 'string') lbMe = me;
  $('lb').style.display = 'flex'; $('lb').scrollTop = 0;
  lbRender(lbData ? '' : 'Loading…');
  try { await lbLoad(); lbRender(); } catch (e) { if (!lbData) lbRender(e.message); }
}
function lbClose() { $('lb').style.display = 'none'; }
$('lbBtn').addEventListener('click', () => lbOpen());
$('reLb').addEventListener('click', () => { lbTab = lastRunDaily ? 4 : 0; lbOpen(); });
$('lbClose').addEventListener('click', lbClose);
$('lbT0').addEventListener('click', () => { lbTab = 0; lbRender(); });
$('lbT1').addEventListener('click', () => { lbTab = 1; lbRender(); });
$('lbT2').addEventListener('click', () => { lbTab = 2; lbRender(); });
$('lbT3').addEventListener('click', () => { lbTab = 3; lbRender(); });
$('lbT4').addEventListener('click', () => { lbTab = 4; lbRender(); });
$('optRaids').addEventListener('change', () => { wantRaids = $('optRaids').checked; });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('lb').style.display === 'flex') { lbClose(); e.preventDefault(); } });
async function lbRank(rid, tries, daily) { // after a run ends the server writes to Redis in the background: look a few times for it
  const out = $('reRank');
  for (let n = 0; n < tries; n++) {
    await new Promise((r) => setTimeout(r, [1500, 3000, 5000][n] || 5000));
    if (!runEnded || lbMe !== rid) return;
    try {
      const j = await lbLoad(), i = (daily ? j.daily || [] : j.runs).findIndex((r) => r.i === rid);
      if (i >= 0 && daily) { out.textContent = `🏆 Your run is #${i + 1} on today's Daily board`; return; }
      if (i >= 0) { const si = (j.speed || []).findIndex((r) => r.i === rid); out.textContent = `🏆 Your run is #${i + 1} on the all-time leaderboard` + (si >= 0 ? ` and #${si + 1} on the speed board` : ''); return; }
    } catch { /* try again */ }
  }
  if (runEnded && lbMe === rid) out.textContent = daily ? 'Your run is not in the top 50 for today (yet).' : 'Your run is not in the top 50 (yet).';
}
function setCf(on, say) { // hide bad language in the chat I see (the server does the masking)
  cfOn = !!on; $('cf').checked = cfOn || cfLocked; try { localStorage.setItem('crypt_cf', cfOn ? '1' : '0'); } catch { /* private mode */ }
  if (ws && ws.readyState === 1 && joined) ws.send(JSON.stringify({ t: 'cf', on: cfOn ? 1 : 0 }));
  if (say) showChat({ sys: 1, text: cfOn ? 'Bad language is now hidden in chat.' : 'Bad language is no longer hidden in chat.' });
}
$('cf').addEventListener('change', () => { if (!cfLocked) setCf($('cf').checked); });
$('cf').checked = cfOn;
const roomSlug = (n) => String(n == null ? '' : n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
const roomWanted = () => { const raw = $('roomName').value.trim(); return raw ? roomSlug(raw) : 'main'; };
function renderDaily() { // one button for the day's shared dungeon
  const b = $('dailyBtn'), n = $('dailyNote');
  if (!dailyKey) { b.style.display = n.style.display = 'none'; return; }
  b.style.display = n.style.display = '';
  b.textContent = `📅 Daily run · ${dailyKey}` + (dailyInfo && dailyInfo[2] ? ` · ${dailyInfo[2]} playing` : '');
  const full = !dailyInfo && roomList.length >= roomMax;
  b.disabled = full; n.textContent = full ? `All ${roomMax} rooms are in use, so today's Daily cannot open yet.` : 'The same dungeon for every party today, with its own leaderboard. Resets at UTC midnight.';
}
function renderRooms() {
  const want = roomWanted(), list = $('roomList'); list.textContent = '';
  for (const [id, name, n, fl, , raidsOn, rmax, rn, rd, skn, , , tstR] of roomList) {
    if (rd || !!skn !== skMode) continue; // the Daily has its own button; each mode lists its own rooms
    const b = document.createElement('button'); b.type = 'button'; b.className = id === want ? 'sel' : '';
    b.appendChild(document.createTextNode(name));
    const sm = document.createElement('small'); sm.textContent = tstR ? `${n}/${rmax || 8} testers · sandbox` : skn ? `${n}/${rmax || 16} fighters · ${skn} teams` : `${n}/${rmax || partyMax || 8} players · floor ${fl}` + (raidsOn ? (rn ? ` · ${rn} raider${rn === 1 ? '' : 's'}` : ' · raids on') : ' · raids off'); b.appendChild(sm);
    b.addEventListener('click', () => { $('roomName').value = name; renderRooms(); pollParty(); });
    list.appendChild(b);
  }
  const note = $('roomNote'), exists = roomList.some((r) => r[0] === want && !!r[9] === skMode), other = roomOtherKind();
  note.className = ''; note.textContent = '';
  if (!roomsSeen) return;
  if (roomBad) { note.className = 'warn'; note.textContent = 'That room name is not allowed on this server.'; }
  else if (!want) { note.className = 'warn'; note.textContent = 'Room names need at least one letter or digit.'; }
  else if (want === 'testing') { note.className = skMode ? 'warn' : ''; note.textContent = skMode ? 'The testing ground is a sandbox, not a Skirmish arena: switch to Dungeon co-op above to enter it.' : 'The testing ground: training dummies, a monster spawner, every hero class and a tools panel. Nothing there counts. Heroes only.'; }
  else if (other) { note.className = 'warn'; note.textContent = other[9] ? 'That name is a Skirmish arena: switch to Skirmish above to join it, or pick another name.' : 'That name is a dungeon room: switch to Dungeon co-op above to join it, or pick another name.'; }
  else if (exists) note.textContent = roomList.length > 1 ? 'Pick another room above, or type a new name to open one.' : 'Type a new name to open your own room.';
  else if (roomList.length >= roomMax) { note.className = 'warn'; note.textContent = `All ${roomMax} rooms are in use. Join one of the open rooms, or wait for one to close (empty rooms close after a few minutes).`; }
  else note.textContent = `This opens a new ${skMode ? 'arena' : 'room'} (${roomList.length + 1} of ${roomMax}). Friends can join it by typing the same name or with the invite link.`;
}
$('roomName').addEventListener('input', () => { renderRooms(); renderLobby(); clearTimeout(roomPollT); roomPollT = setTimeout(pollParty, 350); });
let roomPollT = 0;
{ const r = new URLSearchParams(location.search).get('room'); if (r) $('roomName').value = r.slice(0, 20); }
async function pollParty() { // while you are in the lobby, keep the class distribution fresh
  if (joined) return;
  try {
    const wantNow = $('roomName').value;
    const j = await (await fetch(serverApi('/party?room=' + encodeURIComponent(wantNow.trim() ? roomSlug(wantNow) || 'main' : 'main')), { cache: 'no-store' })).json();
    cfAvail = !!j.cfa; cfLocked = !!j.cn; roomBad = !!j.bad;
    $('cfwrap').style.display = cfAvail ? '' : 'none'; $('cf').disabled = cfLocked; $('cf').checked = cfLocked || cfOn; $('cft').textContent = cfLocked ? 'Bad language is filtered on this server' : 'Hide bad language in chat';
    dailyKey = typeof j.dy === 'string' ? j.dy : '';
    if (Array.isArray(j.rooms)) { roomList = j.rooms; roomMax = j.mr | 0 || 3; roomsSeen = true; }
    if (j.rs) raidOpts = j.rs;
    if (Array.isArray(j.n) && j.n.length === PARTY_N) { partyCnt = j.n; partyN = j.total | 0; partyMax = j.max | 0 || 8; renderLobby(); }
    dailyInfo = roomList.find((r) => r[8]) || null; renderRooms(); renderLobby(); renderDaily();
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
{ const sv = localStorage.getItem('crypt_cls'); selCls = sv === 'auto' ? -1 : Number(sv || 0) % PARTY_N; }
$('pw').value = store.get('crypt_pw');
renderLobby(); pollParty();

function resize() {
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
}
addEventListener('resize', resize); resize();

function join(daily) { // daily === true: the Daily button; anything else (a click event, say) is an ordinary join
  if (joined || runEnded) return;
  joinRoom = $('roomName').value.trim() || 'Main'; joinDaily = daily === true || (/^daily-\d{4}-\d\d-\d\d$/.test(roomSlug(joinRoom)) && roomSlug(joinRoom) === 'daily-' + dailyKey);
  if (joinDaily) { joinRoom = 'Daily ' + (dailyKey || ''); joinAsRaider = false; }
  if (!roomSlug(joinRoom)) { $('err').textContent = 'Room names need at least one letter or digit.'; return; }
  if (skMode && roomWanted() === 'testing') { $('err').textContent = 'The testing ground is a sandbox, not a Skirmish arena. Switch to Dungeon co-op to enter it.'; return; }
  if (skMode && roomOtherKind()) { $('err').textContent = 'That name is a dungeon room. Pick another name for your arena.'; return; }
  if (!skMode && roomOtherKind()) { $('err').textContent = 'That name is a Skirmish arena. Switch to Skirmish, or pick another name.'; return; }
  if (skMode) joinDaily = false;
  joinName = $('name').value.trim() || 'Hero'; joinCls = selCls < 0 ? 'auto' : selCls; if (joinAsRaider) joinCls = selRcls; if (skMode) joinCls = skCls < 0 ? 'auto' : skCls; PW = $('pw').value; store.set('crypt_pw', PW);
  localStorage.setItem('crypt_name', joinName); if (!skMode) localStorage.setItem('crypt_cls', selCls < 0 ? 'auto' : selCls);
  $('err').textContent = '';
  openSocket(false);
}
// One socket at a time; every handler checks it still belongs to the current attempt, so a stale socket cannot undo a newer one.
function openSocket(rejoin) {
  const my = ++sockGen;
  if (ws) { try { ws.close(); } catch { /* already closed */ } }
  const s = new WebSocket(serverSocketUrl()); ws = s;
  // a rejoin keeps your class (the server hands your progress back for the same token); a first join sends what you picked
  s.onopen = () => { if (my === sockGen) s.send(JSON.stringify({ t: 'join', name: joinName, cls: rejoin && myCls != null ? myCls : joinCls, tok: TOK, pw: PW, room: joinRoom, create: 1, cf: cfOn ? 1 : 0, raids: wantRaids ? 1 : 0, daily: joinDaily ? 1 : 0, raider: joinAsRaider || myTeam ? 1 : 0, ...(skMode ? { sk: 1, skn: skNew, skteam: rejoin && myTeamSk >= 0 ? myTeamSk : skTeamSel } : {}) })); };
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
$('go').onclick = () => join();
$('dailyBtn').onclick = () => join(true);
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

