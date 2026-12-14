// Room goals on the client: the cursed hoard's chest, the captive's cage, the shards and the bounty's champion, plus the objective list.
const GOAL_NAME = { hoard: 'Cursed hoard', captive: 'Captive', shards: 'Shard hunt', bounty: 'Bounty' };
const GOAL_COL = { hoard: '#ffb15a', captive: '#ff8a8a', shards: '#7fe0ff', bounty: '#ffd34d' };
const GOAL_TIP = {
  hoard: 'Stand beside the chest to open it. The hoard fights back for 40 seconds: survive for a relic, and keep everyone on their feet for a second.',
  captive: 'Hold beside the cage to free the prisoner. Their guards come back, but they show you the stairs and the shop and pay a reward.',
  shards: 'Three shards lie in three different rooms. Touch them all for a relic.',
  bounty: 'A marked champion: much tougher than the others. Slay it for a relic.',
};
const glState = (g) => glSt.get(g.i) || [0, 0, 0, 0];
const gAnchor = (g) => [g.x, g.y];
function gCap(text, x, y, col) { ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(text, x, y); ctx.fillStyle = col; ctx.fillText(text, x, y); }
function ring(x, y, r, f, col, w) { ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = w + 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, -1.5708, -1.5708 + 6.283 * Math.max(0, Math.min(1, f))); ctx.stroke(); }
function drawChest(g, st, now) {
  const [state, prog] = st, x = g.x, y = g.y, open = state >= 1, done = state === 2;
  ctx.save(); ctx.translate(x, y);
  if (!done) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (open ? .55 : .35) + .1 * Math.sin(now / 260); ctx.drawImage(lightSprite(48, open ? '255,190,70' : '255,140,60'), -48, -48, 96, 96); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha = done ? .55 : 1;
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 13, 17, 5, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#5a3414'; ctx.fillRect(-15, -4, 30, 17);
  ctx.fillStyle = open ? '#2a1808' : '#7a4a1e'; ctx.fillRect(-15, open ? -14 : -12, 30, open ? 10 : 9); // the lid
  if (open) { ctx.fillStyle = done ? '#3a2a14' : '#ffd34d'; ctx.globalAlpha *= .9; ctx.fillRect(-12, -6, 24, 3); ctx.globalAlpha = done ? .55 : 1; }
  ctx.fillStyle = '#d9a441'; ctx.fillRect(-15, 2, 30, 3); ctx.fillRect(-3, -12, 6, 25); ctx.fillStyle = '#fff2b0'; if (!open) ctx.fillRect(-2, 1, 4, 4);
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.4; ctx.strokeRect(-15, -12, 30, 25);
  ctx.globalAlpha = 1; ctx.restore();
  if (state === 0 && prog > 0) ring(x, y, 28, prog, '#ffb15a', 3);
  if (state === 1) { ring(x, y, 30, prog, '#ff7a5a', 4); gCap(`SURVIVE ${Math.ceil(prog * 40)}s${st[3] ? '' : ' · not flawless'}`, x, y - 36, st[3] ? '#ffd34d' : '#ff9f43'); }
  else if (state === 0) gCap('CURSED HOARD', x, y - 26, '#ffb15a');
}
function drawCage(g, st, now) {
  const [state, prog] = st, x = g.x, y = g.y, free = state === 2;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 12, 17, 5, 0, 0, 6.283); ctx.fill();
  const bob = free ? Math.min(12, (now / 40) % 40) : Math.sin(now / 500) * 1.2; // (a freed captive is just a flicker; they are gone next to nothing)
  ctx.globalAlpha = free ? .3 : 1;
  ctx.fillStyle = '#cfd3e0'; ctx.beginPath(); ctx.arc(0, -2 + bob * (free ? -.3 : 1), 8, 0, 6.283); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#222'; ctx.fillRect(-3.5, -4, 2, 2); ctx.fillRect(1.5, -4, 2, 2); ctx.fillRect(-3, 1, 6, 1.4);
  if (!free) { ctx.strokeStyle = '#8a8fa8'; ctx.lineWidth = 2.4; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7, -16); ctx.lineTo(i * 7, 12); ctx.stroke(); } ctx.strokeStyle = '#4a4e66'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(16, -16); ctx.moveTo(-16, 12); ctx.lineTo(16, 12); ctx.stroke(); }
  ctx.restore();
  if (!free) { if (prog > 0) ring(x, y, 27, prog, '#ff8a8a', 3); gCap('CAPTIVE', x, y - 26, '#ff8a8a'); }
}
function drawShards(g, st, now) {
  const mask = st[3] | 0;
  (g.s || []).forEach(([sx, sy], i) => {
    if (mask & (1 << i)) return; // already taken
    ctx.save(); ctx.translate(sx, sy + Math.sin(now / 380 + i) * 3);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .5 + .12 * Math.sin(now / 260 + i); ctx.drawImage(lightSprite(36, '110,210,255'), -36, -36, 72, 72); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.rotate(Math.sin(now / 900 + i) * .2); ctx.fillStyle = '#7fe0ff'; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(3, -1); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  });
}
function drawGoals(now) {
  if (!goalDefs.length) return;
  ctx.save();
  for (const g of goalDefs) {
    const st = glState(g);
    if (g.k === 'shards') { if (g.s && g.s.some(([sx, sy], i) => !(st[3] & (1 << i)) && pzSeen(sx, sy))) drawShards(g, st, now); continue; }
    if (g.k === 'bounty') {
      const e = enemies.get(st[3]); if (!e || !st[3]) continue;
      ctx.save(); ctx.translate(e.x, e.y); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .4 + .12 * Math.sin(now / 220); ctx.drawImage(lightSprite(46, '255,210,70'), -46, -46, 92, 92); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 70; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(-8, -26); ctx.lineTo(-8, -34); ctx.lineTo(-4, -30); ctx.lineTo(0, -37); ctx.lineTo(4, -30); ctx.lineTo(8, -34); ctx.lineTo(8, -26); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore(); gCap('CHAMPION', e.x, e.y - 42, '#ffd34d');
      continue;
    }
    if (!pzSeen(g.x, g.y)) continue;
    if (g.k === 'hoard') drawChest(g, st, now); else drawCage(g, st, now);
  }
  ctx.restore();
}
// the objective list (what this floor asks, and how far along)
function updateGoalBar() {
  const el = $('goalbar'); if (!el) return;
  if (!goalDefs.length || myTeam) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
  let sig = ''; for (const g of goalDefs) { const st = glState(g); sig += g.k + st[0] + ':' + st[1] + ':' + st[3] + ';'; }
  { const r = $('party').getBoundingClientRect(), t = Math.round(r.bottom + 8) + 'px', l = Math.round(r.left) + 'px'; if (el.style.top !== t) el.style.top = t; if (el.style.left !== l) el.style.left = l; } // under the party panel
  if (sig === el.dataset.sig) return; el.dataset.sig = sig; el.style.display = 'block'; el.textContent = '';
  const h = document.createElement('div'); h.className = 'gh'; h.textContent = 'FLOOR OBJECTIVES'; el.appendChild(h);
  for (const g of goalDefs) {
    const st = glState(g), row = document.createElement('div'); row.className = 'gr' + (st[0] === 2 ? ' done' : ''); row.title = GOAL_TIP[g.k];
    const dot = document.createElement('i'); dot.style.background = GOAL_COL[g.k]; row.appendChild(dot);
    const t = document.createElement('span'); t.textContent = GOAL_NAME[g.k] + (g.k === 'shards' && st[0] !== 2 ? ` ${st[1] ? Math.round(st[1] * 3) : 0}/3` : g.k === 'hoard' && st[0] === 1 ? ' — survive!' : ''); row.appendChild(t);
    if (st[0] === 2) { const c = document.createElement('b'); c.textContent = '✔'; row.appendChild(c); }
    el.appendChild(row);
  }
}
