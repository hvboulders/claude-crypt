// Skirmish on the client: the arena's shrine and spawn markers, the score bar, the respawn / down text and the round result card.
const skPhaseOf = () => (skS ? skS.ph : '');
function drawSkWorld(now) { // under the fighters: spawn pads (one per team) and the central shrine, coloured by who holds it
  const f = skFlo; if (!f) return;
  ctx.save();
  for (let t = 0; t < f.n; t++) {
    const [x, y] = f.sp[t] || [0, 0], col = SK_COLS[t], mine = t === myTeamSk;
    ctx.globalAlpha = .22; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.283); ctx.fill();
    ctx.globalAlpha = mine ? .9 : .55; ctx.strokeStyle = col; ctx.lineWidth = mine ? 3 : 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now / 90; ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = .9; ctx.fillStyle = col; ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText(mine ? SK_NAMES[t].toUpperCase() + ' BASE · YOU' : SK_NAMES[t].toUpperCase() + ' BASE', x, y - 40);
  }
  const cp = skS ? skS.cp : [-1, 0, 0], held = cp[0], contested = !!cp[1], col = held >= 0 && !contested ? SK_COLS[held] : contested ? '#ff9f43' : '#cfd3e0';
  ctx.globalAlpha = .13 + .05 * Math.sin(now / 400); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(f.cx, f.cy, f.cr, 0, 6.283); ctx.fill();
  ctx.globalAlpha = .85; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash(contested ? [4, 6] : []); ctx.beginPath(); ctx.arc(f.cx, f.cy, f.cr, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
  if (held >= 0 && cp[2] > 0) { ctx.lineWidth = 5; ctx.strokeStyle = SK_COLS[held]; ctx.beginPath(); ctx.arc(f.cx, f.cy, f.cr + 7, -1.5708, -1.5708 + 6.283 * cp[2]); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.fillStyle = '#2a2d44'; ctx.fillRect(f.cx - 9, f.cy - 9, 18, 18); ctx.fillStyle = col; ctx.fillRect(f.cx - 5, f.cy - 5, 10, 10);
  ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)';
  const t = contested ? 'SHRINE · CONTESTED' : held >= 0 ? `SHRINE · ${SK_NAMES[held].toUpperCase()}` : 'SHRINE · HOLD IT ALONE';
  ctx.strokeText(t, f.cx, f.cy - f.cr - 14); ctx.fillStyle = col; ctx.fillText(t, f.cx, f.cy - f.cr - 14);
  ctx.restore();
}
function drawSkMini(s, big) { // minimap: bases and shrine
  const f = skFlo; if (!f) return;
  const q = big ? s * .8 : 3.5;
  for (let t = 0; t < f.n; t++) { const [x, y] = f.sp[t] || [0, 0]; mctx.fillStyle = SK_COLS[t]; mctx.globalAlpha = .8; mctx.beginPath(); mctx.arc((x / TILE) * s, (y / TILE) * s, q, 0, 6.283); mctx.fill(); }
  const cp = skS ? skS.cp : [-1, 0, 0]; mctx.globalAlpha = 1; mctx.strokeStyle = cp[0] >= 0 && !cp[1] ? SK_COLS[cp[0]] : '#cfd3e0'; mctx.lineWidth = big ? 2 : 1.5;
  mctx.beginPath(); mctx.arc((f.cx / TILE) * s, (f.cy / TILE) * s, (f.cr / TILE) * s, 0, 6.283); mctx.stroke(); mctx.globalAlpha = 1;
}
const fmtClock = (t) => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
let skBarSig = '';
function updateSkHud(me) { // the score bar (DOM), refreshed only when it changes
  const bar = $('skbar');
  if (!skS || !skFlo) { if (bar.style.display !== 'none') bar.style.display = 'none'; skBarSig = ''; return; }
  const s = skS, sig = JSON.stringify([s.sc, s.ph, Math.ceil(s.t), s.lim, s.cp, s.rn, myTeamSk]);
  if (sig === skBarSig) return; skBarSig = sig;
  bar.style.display = 'flex'; bar.textContent = '';
  s.sc.forEach((v, t) => {
    if (t >= skFlo.n) return;
    const d = document.createElement('div'); d.className = 'tm' + (t === myTeamSk ? ' me' : ''); d.style.setProperty('--c', SK_COLS[t]);
    const n = document.createElement('b'); n.textContent = v; const l = document.createElement('small'); l.textContent = SK_NAMES[t] + (t === myTeamSk ? ' (you)' : '');
    const g = document.createElement('i'); g.style.width = Math.min(100, 100 * v / (s.lim || 1)) + '%';
    d.append(n, l, g); bar.appendChild(d);
  });
  const c = document.createElement('div'); c.className = 'clk';
  c.textContent = s.ph === 'fight' ? `${fmtClock(s.t)} · first to ${s.lim}` : s.ph === 'count' ? `Round ${s.rn}` : s.ph === 'over' ? 'Round over' : `Round ${s.rn}`;
  bar.appendChild(c);
}
function skCenter(me) { // the line in the middle of the screen
  const s = skS; if (!s) return '';
  if (s.ph === 'wait') return 'Waiting for another team to join… (a skirmish needs at least two teams with a fighter each)';
  if (s.ph === 'count') return `Round ${s.rn} starts in ${Math.ceil(s.t)}`;
  if (s.ph === 'over') return '';
  if (me) {
    const d = s.dn.find((q) => q[0] === myId);
    if (me.state === 1) return `You are down — a teammate can revive you${d ? ` (${Math.ceil(d[2])}s)` : ''}`;
    if (me.state === 2) return `Out — back at your base in ${d ? Math.ceil(d[2]) : '…'}`;
  }
  return '';
}
function hideSkRes() { const e = $('skres'); if (e) e.style.display = 'none'; }
let skResT = 0;
function showSkRes(m) { // the round result card: winner, scores and a scoreboard
  skRes = m; const el = $('skres');
  const draw = m.win < 0;
  $('skT').textContent = draw ? 'Round drawn' : `${SK_NAMES[m.win]} team wins!`; $('skT').style.color = draw ? '#cfd3e0' : SK_COLS[m.win];
  $('skD').textContent = m.sc.map((v, t) => `${SK_NAMES[t]} ${v}`).join('  ·  ') + (m.why === 'limit' ? '  ·  point limit reached' : m.why === 'time' ? '  ·  time up' : '');
  const tb = $('skTb'); tb.textContent = '';
  const hr = document.createElement('tr'); ['Fighter', 'Class', 'Takedowns', 'Downed', 'Damage'].forEach((h, i) => { const th = document.createElement('th'); th.textContent = h; if (i < 2) th.className = 'l'; hr.appendChild(th); }); tb.appendChild(hr);
  [...m.rows].sort((a, b) => b[3] - a[3] || b[5] - a[5]).forEach(([nm, cls, team, k, dn, dmg]) => {
    const tr = document.createElement('tr'), cell = (v, col, cl) => { const td = document.createElement('td'); td.textContent = v; if (col) td.style.color = col; if (cl) td.className = cl; tr.appendChild(td); };
    cell(nm, SK_COLS[team], 'l'); cell((CLS[cls] || CLS[0]).n, (CLS[cls] || CLS[0]).col, 'l'); cell(k); cell(dn); cell(dmg); tb.appendChild(tr);
  });
  $('skN').textContent = `Next round (${(m.round | 0) + 1}) starts in a few seconds. You can leave any time with the Leave arena button.`;
  el.style.display = 'block'; clearTimeout(skResT); skResT = setTimeout(hideSkRes, 13000);
}

$('skleave').addEventListener('click', () => { if (confirm('Leave the arena?')) location.reload(); });
