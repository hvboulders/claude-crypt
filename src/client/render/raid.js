// Raiding parties on the client: the strongbox, the raiders' camp and cage, smoke and snares, status icons, the raid banner and the end-of-raid cards.
const hideRaidRes = () => { $('raidres').style.display = 'none'; };
let raidResT = 0;
function showRaidRes(m) { // a raider's result card (the raid ended; you are back to watching)
  raidNote = m; const el = $('raidres');
  $('rrT').textContent = m.o === 'stolen' ? 'THE BOX IS YOURS' : m.o === 'banked' || m.o === 'repelled' ? 'THE RAID FAILED' : 'RAID OVER';
  $('rrD').textContent = `${m.line || ''}  Score ${m.s | 0}${m.g ? ` · your share ${m.g} gold` : ''}. You watch the heroes until the next raid.`;
  el.style.display = 'block'; clearTimeout(raidResT); raidResT = setTimeout(hideRaidRes, 14000);
}
function showRaidGone(m) { // the party ended its run: the raiding party goes with it
  runEnded = true; joined = false; reconnecting = false; if (reconnTimer) { clearTimeout(reconnTimer); reconnTimer = 0; }
  sockGen++; try { if (ws) ws.close(); } catch { /* the server closes it anyway */ } ws = null;
  players.clear(); enemies.clear(); hideRaidRes();
  for (const id of ['invite', 'endrun', 'reconn', 'ctlBtn']) $(id).style.display = 'none';
  $('rgWhy').textContent = m.msg || 'The run has ended.'; $('raidgone').style.display = 'flex';
}
$('rgNew').onclick = () => { runEnded = false; lastAct = Date.now(); myTeam = 0; document.body.classList.remove('raider'); $('raidgone').style.display = 'none'; $('lobby').style.display = ''; $('err').textContent = ''; pollParty(); };

const fmtT = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
function raidHint(me) { // the line under the bars, for a raider
  if (me.state === 4) return 'Waiting for a raid';
  const R = raid; if (!R || R.ph !== 1) return 'E: ability · Q: secondary · hold V next to a fallen hero to grab them';
  const box = R.bc && players.get(R.bc);
  return R.bt === 1 ? 'The box is on a raider: get it to the camp!' : R.bt === 0 ? 'A hero has the box: bring them down!' : 'Take the strongbox to the camp · hold V by a fallen hero to take a hostage';
}

function drawCamp(now) {
  const R = raid; if (!R || R.ph !== 1) return;
  const x = R.cx, y = R.cy, cr = R.cr || 34;
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = .18; ctx.fillStyle = '#d6704a'; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.283); ctx.fill();
  ctx.globalAlpha = .85; ctx.strokeStyle = '#d6704a'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now / 60; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
  // the cage: iron bars round a small floor patch
  ctx.globalAlpha = .9; ctx.strokeStyle = '#3a3d52'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, cr * .55, 0, 6.283); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = '#8a8fa8'; for (let i = 0; i < 10; i++) { const a = i * .6283; ctx.beginPath(); ctx.moveTo(Math.cos(a) * cr * .55, Math.sin(a) * cr * .55 - 8); ctx.lineTo(Math.cos(a) * cr * .55, Math.sin(a) * cr * .55 + 3); ctx.stroke(); }
  // a banner pole
  ctx.globalAlpha = 1; ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -cr * .8); ctx.lineTo(0, -cr * .8 - 26); ctx.stroke();
  ctx.fillStyle = '#b8402a'; ctx.beginPath(); ctx.moveTo(0, -cr * .8 - 26); ctx.lineTo(16 + Math.sin(now / 200) * 2, -cr * .8 - 21); ctx.lineTo(0, -cr * .8 - 14); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawBox(now) {
  const R = raid; if (!R || R.ph !== 1) return;
  let x = R.bx, y = R.by; const c = R.bc && players.get(R.bc); if (c) { x = c.x; y = c.y - 16; }
  ctx.save(); ctx.translate(x, y + (c ? Math.sin(now / 160) * 1 : 0));
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .45 + .15 * Math.sin(now / 250); ctx.drawImage(lightSprite(30, '255,205,90'), -30, -30, 60, 60); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 9, 12, 4, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#7a4a1e'; ctx.fillRect(-11, -7, 22, 15); ctx.fillStyle = '#9b6228'; ctx.fillRect(-11, -9, 22, 6);
  ctx.fillStyle = '#d9a441'; ctx.fillRect(-11, -2, 22, 2.5); ctx.fillRect(-2.5, -9, 5, 17); ctx.fillStyle = '#fff2b0'; ctx.fillRect(-1.5, -1, 3, 3);
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.2; ctx.strokeRect(-11, -9, 22, 17);
  if (!c) { ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; const t = `STRONGBOX ${R.bg}g`; ctx.strokeText(t, 0, -17); ctx.fillStyle = '#ffd34d'; ctx.fillText(t, 0, -17); }
  ctx.restore();
}
function drawSmoke(now) {
  for (const [x, y, r, u] of smokes) {
    ctx.save(); ctx.translate(x, y); const fade = Math.min(1, u * 3);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + now / 2600 * (i % 2 ? 1 : -1), d = r * .55 * ((i * .37) % 1 + .2), rr = r * (.42 + .12 * Math.sin(now / 500 + i));
      ctx.globalAlpha = .34 * fade; ctx.fillStyle = i % 2 ? '#8a8a98' : '#a6a6b4'; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, rr, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawSnares(now) {
  for (const [x, y, r, armed] of snares) { // only raiders are sent these
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = armed ? .95 : .45;
    ctx.strokeStyle = armed ? '#b6c08c' : '#7a8060'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, r * .6, 0, 6.283); ctx.stroke();
    ctx.lineWidth = 1.6; for (let i = 0; i < 8; i++) { const a = i * .785; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * .6, Math.sin(a) * r * .6); ctx.lineTo(Math.cos(a + .2) * r * 1.05, Math.sin(a + .2) * r * 1.05); ctx.lineTo(Math.cos(a + .39) * r * .6, Math.sin(a + .39) * r * .6); ctx.stroke(); }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawRaidWorld(now) { drawSmoke(now); drawCamp(now); drawSnares(now); drawBox(now); }

// small icons over a hero for what is afflicting them
const FXI = [[1, '🕸'], [2, '🐌'], [4, '🤐'], [8, '☠'], [16, '🌫'], [128, '💫'], [64, '⛓']];
function drawStatus(p, now) {
  const f = p.sfx | 0; if (!f) return;
  let n = 0; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
  for (const [b, ic] of FXI) if (f & b) { ctx.fillText(ic, p.x - 10 + n * 12, p.y - 28 + Math.sin(now / 200 + n) * 1.2); n++; }
  if (f & 32) { ctx.fillStyle = '#ffd34d'; ctx.fillText('💰', p.x, p.y - 42); }
  ctx.font = '600 10px system-ui';
}

// the raid banner, the waiting card and the blind vignette
function updateRaidUi(me, now) {
  const bar = $('raidbar'), wt = $('raidwait'), R = raid;
  let t = '', good = false;
  if (R && R.ph === 1) {
    const left = fmtT(Math.max(0, R.t | 0));
    if (myTeam) t = R.bt === 1 ? `⚑ Your team has the strongbox — carry it to the camp (${left})` : R.bt === 0 ? `🏴 A hero holds the strongbox — stop them reaching the stairs (${left})` : `🏴 RAID — steal the strongbox and bring it to the camp (${left})`;
    else { t = R.bt === 1 ? `🏴 Raiders have the strongbox! Take it back (${left})` : R.bt === 0 ? `💰 Carry the strongbox to the stairs (${left})` : `🏴 RAIDERS! Take the strongbox down the stairs (${left})`; good = R.bt === 0; }
    t += `  ·  ${R.n} raider${R.n === 1 ? '' : 's'}`;
  } else if (R && R.ph === 0 && myTeam) t = `🏴 A raid is coming (${R.t}s) — get ready`;
  setText('raidbar', t); setCss('raidbar', 'display', t ? 'block' : 'none'); bar.classList.toggle('good', good);
  const waiting = myTeam && me && me.state === 4;
  let w = '';
  if (waiting) w = R && R.ph === 1 ? '🏴 You are out of this raid. Watch the heroes — you are back in for the next one.' : '🏴 RAIDER — waiting for a raid. From floor 2 about one floor in three is raided. You are watching the heroes.\nIf the heroes end their run, the raid ends too.';
  else if (myTeam && me && me.state === 1) w = '';
  setText('raidwait', w); setCss('raidwait', 'display', w ? 'block' : 'none'); $('raidwait').style.whiteSpace = 'pre-line';
  const blind = me && (me.sfx & 16) ? 1 : 0; setCss('blind', 'opacity', blind ? '1' : '0');
}

// arrows at the edge of the screen to the strongbox and, for raiders, the camp (screen space)
function drawRaidArrows(scale, now) {
  const R = raid; if (!R || R.ph !== 1) return;
  const me = players.get(myId); if (!me || me.state === 4) return;
  const targets = [];
  const c = R.bc && players.get(R.bc);
  if (!(c && c.id === myId)) targets.push([c ? c.x : R.bx, c ? c.y : R.by, '💰', '#ffd34d']);
  if (myTeam || (c && c.id === myId) || R.bt === 1) targets.push([R.cx, R.cy, '🏴', '#d6704a']);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [wx, wy, ic, col] of targets) {
    const sx = innerWidth / 2 + (wx - cam.x) * scale, sy = innerHeight / 2 + (wy - cam.y) * scale, m = 34;
    if (sx > m && sx < innerWidth - m && sy > m + 40 && sy < innerHeight - m) continue;
    const dx = sx - innerWidth / 2, dy = sy - innerHeight / 2, k = Math.min((innerWidth / 2 - m) / Math.abs(dx || 1), (innerHeight / 2 - m - 20) / Math.abs(dy || 1)), ex = innerWidth / 2 + dx * k, ey = innerHeight / 2 + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = col; ctx.globalAlpha = .9; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -9); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.font = '14px system-ui'; ctx.fillText(ic, ex - Math.cos(a) * 16, ey - Math.sin(a) * 16);
  }
  ctx.restore();
}
// "hold V to grab" hint over the nearest fallen hero for a raider
function drawRaidHints(now) {
  const me = players.get(myId); if (!myTeam || !me || me.state !== 0 || !raid || raid.ph !== 1) return;
  if (drags.some((d) => d[0] === myId)) { ctx.save(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#ffd34d'; const t = 'Drag them to the cage in your camp'; ctx.strokeText(t, me.x, me.y - 40); ctx.fillText(t, me.x, me.y - 40); ctx.restore(); return; }
  let best = null, bd = 60;
  for (const [id, q] of players) { if (isRaider(q.cls) || q.state !== 1 || (q.sfx & 64)) continue; const d = Math.hypot(q.x - me.x, q.y - me.y); if (d < bd) { bd = d; best = q; } }
  if (best) { ctx.save(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#ffd34d'; const t = TOUCH ? 'Hold ✋ to take hostage' : 'Hold V: take hostage'; ctx.strokeText(t, best.x, best.y - 30); ctx.fillText(t, best.x, best.y - 30); ctx.restore(); }
}
