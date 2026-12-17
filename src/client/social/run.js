// Vote kick, end-of-run summary and awards.
// ---------- ending the run ----------
const fmtIdle = (s) => (s >= 60 ? `${(s / 60) | 0}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`);
function renderKick() { // a small button under the party panel: appears when a teammate has been idle, then tracks the vote
  const el = $('kick');
  if (!joined || !kickD) { el.style.display = 'none'; return; }
  let txt = '', cls = '', to = 0;
  if (kickV) {
    if (kickV.to === myId) { el.style.display = 'none'; return; }
    const mine = kickV.v.includes(myId); to = kickV.to; cls = mine ? 'mine' : 'vote';
    txt = mine ? `✔ You voted to remove ${kickV.name} (${kickV.v.length}/${kickV.need})` : `🗳 Remove ${kickV.name}${kickV.idle ? ' for being idle' : ''}? (${kickV.v.length}/${kickV.need}) Click to vote yes`;
  } else {
    const c = idleL.filter((x) => x[0] !== myId && players.has(x[0])).sort((a, b) => b[1] - a[1])[0];
    if (!c || players.size < 2) { el.style.display = 'none'; return; }
    const r = roster.find((x) => x[0] === c[0]); to = c[0];
    txt = `💤 ${r ? r[1] : 'A teammate'} has been idle for ${fmtIdle(c[1])}. Click to start a vote to remove them`;
  }
  el.style.display = 'block'; el.className = cls; el.textContent = txt; el.dataset.to = to;
}
$('kick').onclick = () => {
  const to = +$('kick').dataset.to; if (!to || !ws || ws.readyState !== 1 || (kickV && kickV.v.includes(myId))) return;
  ws.send(JSON.stringify({ t: 'kick', to }));
};
// Click a name in the party panel (top left) to put that player to a vote
let pmenu = null, pmenuFor = 0;
function closePartyMenu() { if (pmenu) pmenu.style.display = 'none'; pmenuFor = 0; }
function openPartyMenu(id, row) {
  if (pmenuFor === id && pmenu && pmenu.style.display === 'block') { closePartyMenu(); return; }
  const r = roster.find((x) => x[0] === id), name = r ? r[1] : 'this player';
  if (!pmenu) { pmenu = document.createElement('div'); pmenu.id = 'pmenu'; document.body.appendChild(pmenu); }
  pmenu.innerHTML = ''; pmenuFor = id;
  const h = document.createElement('div'); h.className = 'ph'; h.textContent = name; pmenu.appendChild(h);
  const b = document.createElement('button'), note = document.createElement('div'); note.className = 'pn';
  let off = false, txt = `🗳 Vote to remove ${name}`;
  if (!kickD) { off = true; txt = 'Vote kick is switched off here'; }
  else if (kickV && kickV.to === id) { off = kickV.v.includes(myId); txt = off ? `✔ You voted (${kickV.v.length}/${kickV.need})` : `🗳 Vote yes (${kickV.v.length}/${kickV.need})`; }
  else if (kickV) { off = true; txt = 'A vote is already running'; }
  else if (players.size < 3 && !idleL.some((x) => x[0] === id)) note.textContent = 'With two players you can only vote out someone idle. Drag them with V instead if they are down or away.';
  b.textContent = txt; b.disabled = off;
  b.onclick = () => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'kick', to: id })); closePartyMenu(); };
  pmenu.append(b, note);
  const c = document.createElement('button'); c.className = 'pc'; c.textContent = 'Cancel'; c.onclick = closePartyMenu; pmenu.appendChild(c);
  const rc = row.getBoundingClientRect(); pmenu.style.top = Math.max(8, rc.top - 4) + 'px'; pmenu.style.display = 'block';
}
addEventListener('pointerdown', (e) => { if (pmenu && pmenu.style.display === 'block' && !pmenu.contains(e.target) && !(e.target.closest && e.target.closest('#party .row'))) closePartyMenu(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape') closePartyMenu(); });
function showKicked(m) { // voted out for being idle: back to the lobby, and no automatic reconnect
  joined = false; reconnecting = false; if (reconnTimer) { clearTimeout(reconnTimer); reconnTimer = 0; }
  sockGen++; try { if (ws) ws.close(); } catch { /* the server lets go anyway */ } ws = null;
  closeShop(); closeShrine(); closeChecks(); closeGive(); closeWheel();
  players.clear(); enemies.clear(); voteV = []; voteNeed = 0; kickV = null; idleL = []; bannerUntil = 0;
  for (const id of ['invite', 'endrun', 'reconn', 'ctlBtn', 'kick']) $(id).style.display = 'none'; setControls(false); closePartyMenu();
  const mins = Math.max(1, Math.ceil((m.secs || 300) / 60));
  $('lobby').style.display = ''; lastAct = Date.now();
  $('err').textContent = `You were voted out of the party for being idle. You can rejoin in about ${mins} minute${mins > 1 ? 's' : ''}.`;
  pollParty();
}
function renderEndRun() {
  const el = $('endrun');
  if (!joined || myTeam || skFlo || tstMode) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  const n = voteV.length, mine = voteV.includes(myId);
  el.className = '';
  if (n) { el.className = mine ? 'mine' : 'vote'; el.textContent = mine ? `✔ You voted to end the run (${n}/${voteNeed}) — click to withdraw` : `⏹ Vote to end the run (${n}/${voteNeed})`; }
  else if (performance.now() < endArm) { el.className = 'arm'; el.textContent = players.size <= 1 ? 'Click again to end the run and return to the lobby' : 'Click again to start a vote to end the run'; }
  else el.textContent = '⏹ End run';
}
$('endrun').onclick = () => {
  if (!joined || !ws || ws.readyState !== 1) return;
  if (!voteV.length && performance.now() > endArm) { endArm = performance.now() + 3000; renderEndRun(); setTimeout(renderEndRun, 3100); return; } // confirm first: it affects everyone
  endArm = 0; ws.send(JSON.stringify({ t: 'endrun' }));
};
const fmtDur = (s) => { s = Math.max(0, s | 0); const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0, r = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0'); };
function showRunEnd(m) {
  runEnded = true; joined = false; reconnecting = false; if (reconnTimer) { clearTimeout(reconnTimer); reconnTimer = 0; }
  sockGen++; try { if (ws) ws.close(); } catch { /* the server closes it anyway */ } ws = null; // the server lets go after the summary: do not treat that as a dropped connection
  closeShop(); closeShrine(); closeChecks(); closeGive(); closeWheel();
  players.clear(); enemies.clear(); voteV = []; voteNeed = 0; bannerUntil = 0;
  for (const id of ['invite', 'endrun', 'reconn', 'ctlBtn']) $(id).style.display = 'none';
  lastRunDaily = !!m.daily;
  $('reWhy').textContent = m.reason === 'idle' ? 'Nobody did anything for a while, so the run was ended and the server is free to sleep.' : 'The party voted to end the run.';
  const st = $('reStats'); st.textContent = '';
  for (const [v, l] of [[m.depth, 'Floor reached'], [fmtDur(m.secs), 'Time'], [m.kills, 'Kills'], [m.lvl, 'Party level']]) {
    const d = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span'); b.textContent = v; sp.textContent = l; d.append(b, sp); st.appendChild(d);
  }
  $('reBosses').textContent = m.bosses && m.bosses.length ? 'Slain: ' + m.bosses.join(', ') : 'No bosses slain this run.';
  const aw = $('reAwards'); aw.textContent = ''; aw.style.display = m.awards && m.awards.length ? '' : 'none';
  if (m.awards && m.awards.length) {
    const h = document.createElement('div'); h.className = 'awh'; h.textContent = 'AWARDS'; aw.appendChild(h);
    const grid2 = document.createElement('div'); grid2.className = 'awards'; aw.appendChild(grid2);
    for (const [icon, title, name, cls, detail] of m.awards) {
      const card = document.createElement('div'); card.className = 'aw';
      const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = icon;
      const tx = document.createElement('div');
      const t1 = document.createElement('div'); t1.className = 'tt'; t1.textContent = title;
      const t2 = document.createElement('div'); t2.className = 'nm'; t2.textContent = name; t2.style.color = (CLS[cls] || CLS[0]).col;
      const t3 = document.createElement('div'); t3.className = 'dt'; t3.textContent = detail;
      tx.append(t1, t2, t3); card.append(ic, tx); grid2.appendChild(card);
    }
  }
  const tb = $('reTeam'); tb.textContent = '';
  const hr = document.createElement('tr'); for (const h of ['Hero', 'Class', 'Kills', 'Revives', 'Downs']) { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); } tb.appendChild(hr);
  for (const [name, cls, kills, rev, downs] of m.team || []) {
    const tr = document.createElement('tr'), c = CLS[cls] || { n: '?', col: '#fff' };
    [name, c.n, kills, rev, downs].forEach((v, i) => { const td = document.createElement('td'); td.textContent = v; if (i === 1) td.style.color = c.col; tr.appendChild(td); });
    tb.appendChild(tr);
  }
  $('reRank').textContent = ''; lbMe = '';
  $('reLb').style.display = m.lb || lbOn ? '' : 'none';
  if (m.lb && m.rid) { lbMe = String(m.rid); $('reRank').textContent = 'Recording your run on the leaderboard…'; lbRank(lbMe, 3, !!m.daily); }
  $('runend').style.display = 'flex';
}
$('reNew').onclick = () => {
  TOK = newTok(); store.set('crypt_tok', TOK); myCls = null; runEnded = false; lastAct = Date.now();
  $('runend').style.display = 'none'; $('lobby').style.display = ''; $('err').textContent = ''; lbMe = ''; lbClose(); pollParty();
};

