// Chat, language filter, emote wheel, map pins and the bubbles drawn above players.
// ---------- chat and emotes ----------
const EMOTES = [ // [label, glyph, colour]: the wheel starts at the top and runs clockwise
  ['Help!', '!', '#ff6b6b'], ['Attack!', 'A', '#ffa24d'], ['Thanks!', '+', '#7dffa0'], ['Follow me', '>', '#5ac8ff'],
  ['Wait here', '||', '#ffe27a'], ['Over here!', '*', '#d9a8ff'], ['Haha', ':D', '#ffd34d'], ['Sorry', 'x', '#9aa0b8'],
];
const shouts = new Map(); // player id -> { text, t0, until }: a Bard's chosen Shriek line
let shriekMsg = ''; try { shriekMsg = (localStorage.getItem('crypt_shriek') || '').slice(0, 28); } catch { /* private mode */ }
function sendShout() { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'shout', text: shriekMsg })); }
const bubbles = new Map(); // player id -> { em: emote index | text, until }
let wheelOpen = false, wheelSel = -1, lastAim = 0, stickySel = 5, pinnedHold = false; // stickySel: the emote a map pin will use when you are not hovering a wheel slot
let pins = [], pinsSynced = false; const pinBorn = new Map(); // pins: [uid, owner id, emote, x, y]
const chatIn = $('chatin');
// Emotes and pins also appear in the chat feed: "Alice: (!) Help!" / "Bob pinned (*) Over here!"
function feedEmote(pid, e, verb) {
  const em = EMOTES[e], r = roster.find((x) => x[0] === pid); if (!em || !r) return;
  const d = document.createElement('div'); d.className = 'chat';
  const n = document.createElement('b'); n.textContent = r[1]; n.style.color = (CLS[r[2]] || CLS[0]).col;
  const g = document.createElement('i'); g.className = 'eg'; g.textContent = em[1]; g.style.setProperty('--c', em[2]);
  d.append(n, document.createTextNode(verb === 'says' ? ': ' : ' pinned '), g, document.createTextNode(em[0]));
  addFeed(d, 14000);
}
function showChat(m) {
  const d = document.createElement('div'); d.className = 'chat';
  if (m.sys) { d.textContent = m.text; d.style.color = '#ff9f43'; }
  else {
    const n = document.createElement('b'); n.textContent = m.name + ': '; n.style.color = (CLS[m.c] || CLS[0]).col;
    d.append(n, document.createTextNode(m.text));
    bubbles.set(m.pid, { text: m.text, until: performance.now() + 4500 });
  }
  addFeed(d, 14000);
}
function openChat() {
  closeWheel(); for (const k in keys) keys[k] = false; mouse.down = mouse.right = mouse.mid = false;
  chatIn.style.display = 'block'; chatIn.value = ''; chatIn.focus();
}
function closeChat() { chatIn.style.display = 'none'; chatIn.blur(); }
chatIn.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    const t = chatIn.value.trim();
    if (/^\/(clean|censor)$/i.test(t)) { if (cfAvail && !cfLocked) setCf(!cfOn, true); else showChat({ sys: 1, text: cfLocked ? 'Bad language is always filtered on this server.' : 'The word filter is not available on this server.' }); }
    else if (/^\/shriek(\s|$)/i.test(t)) {
      const arg = t.replace(/^\/shriek\s*/i, '').trim().slice(0, 28);
      if (/^(off|none|clear)$/i.test(arg)) shriekMsg = '';
      else if (arg) shriekMsg = arg;
      else { showChat({ sys: 1, text: shriekMsg ? `Your Shriek says "${shriekMsg}". Use /shriek off to clear it, or /shriek <text> to change it.` : 'Your Shriek has no message. Use /shriek <text> to choose one (28 characters).' }); closeChat(); return; }
      try { localStorage.setItem('crypt_shriek', shriekMsg); } catch { /* private mode */ }
      sendShout(); showChat({ sys: 1, text: shriekMsg ? `Your Shriek will now say "${shriekMsg}".` : 'Your Shriek message is cleared.' });
    }
    else if (t && ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'chat', text: t }));
    closeChat();
  }
  else if (e.key === 'Escape') closeChat();
});
chatIn.addEventListener('keyup', (e) => e.stopPropagation());
const wheelEl = $('wheel'), wheelItems = [];
EMOTES.forEach(([label, g, col], i) => {
  const a = -Math.PI / 2 + i * Math.PI / 4, d = document.createElement('div'); d.className = 'wi'; d.style.setProperty('--c', col);
  d.style.left = Math.round(Math.cos(a) * 105) + 'px'; d.style.top = Math.round(Math.sin(a) * 105) + 'px';
  const ic = document.createElement('i'); ic.textContent = g; d.append(ic, document.createTextNode(label));
  d.addEventListener('click', (e) => { if (TOUCH && wheelOpen) { e.preventDefault(); e.stopPropagation(); wheelTap(i); } });
  wheelEl.appendChild(d); wheelItems.push(d);
});
// The wheel sits in the middle of the screen, but while the big map is open it moves to the bottom-right corner so the middle of the map stays clear for pinning
function wheelCenter() { return mmBig ? { x: Math.max(150, innerWidth - 170), y: Math.max(150, innerHeight - 170) } : { x: innerWidth / 2, y: innerHeight / 2 }; }
function placeWheel() { const c = wheelCenter(); wheelEl.style.left = c.x + 'px'; wheelEl.style.top = c.y + 'px'; if (wheelOpen) updateWheel(mouse.x, mouse.y, true); }
function openWheel() { if (wheelOpen) return; wheelOpen = true; wheelSel = -1; pinnedHold = false; wheelEl.style.display = 'block'; placeWheel(); }
function closeWheel(send) {
  if (!wheelOpen) return;
  if (send && !pinnedHold && wheelSel >= 0 && ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'emote', id: wheelSel }));
  wheelOpen = false; wheelEl.style.display = 'none'; $('tveil').style.display = 'none';
}
// Hovering a slot (between the hub and the ring's edge) selects that emote; releasing G sends it. Your last hovered slot also becomes the
// icon for map pins, so you can hover a slot, move the mouse out to a spot and right-click it.
function updateWheel(x, y, force) {
  const wc = wheelCenter(), dx = x - wc.x, dy = y - wc.y, d = Math.hypot(dx, dy);
  const sel = d < 38 || d > 170 ? -1 : Math.round(((Math.atan2(dy, dx) + Math.PI / 2 + 6.283185) % 6.283185) / (Math.PI / 4)) % 8;
  if (sel >= 0) stickySel = sel;
  if (!force && sel === wheelSel) return;
  wheelSel = sel; wheelItems.forEach((el, i) => { el.classList.toggle('sel', i === sel); el.classList.toggle('stk', i === stickySel); });
  $('wheelhub').textContent = sel < 0 ? 'Right-click to pin: ' + EMOTES[stickySel][0] : EMOTES[sel][0];
}
// Pin the current emote at a world position (from the game view, or from either minimap)
function sendPin(wx, wy) {
  if (!ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: 'pin', id: wheelSel >= 0 ? wheelSel : stickySel, x: Math.round(wx), y: Math.round(wy) }));
  pinnedHold = true;
}
mm.addEventListener('contextmenu', (e) => e.preventDefault());
mm.addEventListener('mousedown', (e) => {
  if (!wheelOpen || e.button !== 2 || !W) return;
  const r = mm.getBoundingClientRect(), w = mm.clientWidth, h = mm.clientHeight;
  const fx = (e.clientX - r.left - mm.clientLeft) / w, fy = (e.clientY - r.top - mm.clientTop) / h;
  if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return;
  e.preventDefault(); sendPin(fx * W * TILE, fy * H * TILE);
});
function drawPinBadge(g, x, y, r, em, glyphPx) { // a pin: coloured disc with the emote glyph
  g.fillStyle = em[2]; g.strokeStyle = '#12131f'; g.lineWidth = Math.max(1, r * .18);
  g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.stroke();
  g.fillStyle = '#12131f'; g.font = `800 ${glyphPx}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(em[1], x, y + .5); g.textBaseline = 'alphabetic';
}
function drawPins(now, scale) { // in world space: a pin standing on the spot, with a pulse for the first couple of seconds
  const owner = new Map(roster.map((r) => [r[0], r[1]]));
  for (const [uid, pid, e, x, y] of pins) {
    const em = EMOTES[e]; if (!em) continue;
    const sx = innerWidth / 2 + (x - cam.x) * scale, sy = innerHeight / 2 + (y - cam.y) * scale;
    if (sx < -30 || sy < -50 || sx > innerWidth + 30 || sy > innerHeight + 30) continue;
    const age = (now - (pinBorn.get(uid) || now)) / 1000, bob = Math.sin(now / 260 + uid) * 1.5;
    if (age < 2.4) { ctx.globalAlpha = .6 * (1 - age / 2.4); ctx.strokeStyle = em[2]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 6 + age * 20, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 1, 5, 2.2, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = em[2]; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y - 11 + bob); ctx.lineTo(x + 5, y - 11 + bob); ctx.closePath(); ctx.fill();
    drawPinBadge(ctx, x, y - 17 + bob, 9, em, em[1].length > 1 ? 9 : 12);
    ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    const t = `${em[0]} · ${owner.get(pid) || ''}`; ctx.strokeText(t, x, y + 12); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + 12);
  }
}
function drawPinArrows(scale) { // pins outside the view get an arrow badge on the screen edge pointing at them
  const m = 34;
  for (const [uid, pid, e, x, y] of pins) {
    const em = EMOTES[e]; if (!em) continue;
    const dx = (x - cam.x) * scale, dy = (y - cam.y) * scale, sx = innerWidth / 2 + dx, sy = innerHeight / 2 + dy;
    if (sx >= m / 2 && sy >= m / 2 && sx <= innerWidth - m / 2 && sy <= innerHeight - m / 2) continue;
    const k = Math.min((innerWidth / 2 - m) / Math.abs(dx || 1e-6), (innerHeight / 2 - m) / Math.abs(dy || 1e-6)), bx = innerWidth / 2 + dx * k, by = innerHeight / 2 + dy * k, a = Math.atan2(dy, dx);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(a); ctx.fillStyle = em[2]; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(13, -6); ctx.lineTo(13, 6); ctx.closePath(); ctx.fill(); ctx.restore();
    drawPinBadge(ctx, bx, by, 11, em, em[1].length > 1 ? 10 : 13);
  }
}
addEventListener('mousemove', (e) => { if (wheelOpen) updateWheel(e.clientX, e.clientY); });
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawPrayerRings(now) { // a closing ring around every praying Cleric; only the Cleric themself gets the prompt
  for (const [id, p] of players) {
    const f = qteNow(p); if (f < 0) continue;
    const R = (q) => 26 + (QTE_AT - q) * 61, off = Math.abs(f - QTE_AT);
    ctx.save(); ctx.translate(p.x, p.y); ctx.lineWidth = 1;
    ctx.globalAlpha = .9; ctx.fillStyle = 'rgba(20,18,10,.45)'; ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(125,255,160,.28)'; ctx.lineWidth = R(.55) - R(.95); ctx.beginPath(); ctx.arc(0, 0, (R(.55) + R(.95)) / 2, 0, 6.283); ctx.stroke(); // good band
    ctx.strokeStyle = 'rgba(255,226,122,.4)'; ctx.lineWidth = R(.66) - R(.84); ctx.beginPath(); ctx.arc(0, 0, (R(.66) + R(.84)) / 2, 0, 6.283); ctx.stroke(); // perfect band
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.283); ctx.stroke(); // the target
    const col = off <= .09 ? '#ffe27a' : off <= .2 ? '#7dffa0' : '#e6ecff';
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, Math.max(3, R(f)), 0, 6.283); ctx.stroke();
    if (id === myId) { ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.fillText('PRESS E', 0, 64); }
    ctx.restore();
  }
}
function drawShouts(now) { // a Bard's Shriek line: it pops in above their head, shakes a little, then drifts up and fades
  for (const [id, s] of shouts) {
    const p = players.get(id), age = now - s.t0, left = s.until - now;
    if (!p || p.state === 2 || left <= 0) { if (left <= 0 || !p) shouts.delete(id); continue; }
    const pop = Math.min(1, age / 140), sc = 0.6 + 0.55 * pop + (age < 140 ? 0 : Math.max(0, .12 - (age - 140) / 1500)), fade = Math.min(1, left / 500);
    const sh = age < 500 ? (1 - age / 500) * 2.2 : 0, rise = Math.min(14, age / 60);
    ctx.save(); ctx.translate(p.x + Math.sin(age * .09) * sh, p.y - 46 - rise + Math.cos(age * .13) * sh * .6); ctx.scale(sc, sc); ctx.globalAlpha = fade;
    ctx.font = '900 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,6,34,.95)'; ctx.strokeText(s.text, 0, 0);
    ctx.fillStyle = '#ffb3e6'; ctx.fillText(s.text, 0, 0);
    ctx.font = '700 11px system-ui'; ctx.fillStyle = '#ff8fd0'; ctx.fillText('♪', -ctx.measureText(s.text).width / 2 - 2, -13); ctx.fillText('♫', ctx.measureText(s.text).width / 2 + 2, -13);
    ctx.restore(); ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
  }
}
function drawBubbles(now) {
  for (const [id, b] of bubbles) {
    const p = players.get(id), left = b.until - now;
    if (!p || p.state === 2 || left <= 0) { if (left <= 0 || !p) bubbles.delete(id); continue; }
    const em = b.em != null ? EMOTES[b.em] : null, txt = em ? em[0] : (b.text.length > 44 ? b.text.slice(0, 43) + '…' : b.text);
    ctx.font = '600 12px system-ui'; ctx.textAlign = 'left';
    const tw = ctx.measureText(txt).width, bw = tw + 16 + (em ? 26 : 0), bh = 22, bx = p.x - bw / 2, by = p.y - 31 - bh - (em ? 0 : 2);
    ctx.globalAlpha = Math.min(1, left / 400);
    ctx.fillStyle = 'rgba(14,16,28,.9)'; ctx.strokeStyle = em ? em[2] : 'rgba(180,190,230,.8)'; ctx.lineWidth = 1.5;
    rrect(ctx, bx, by, bw, bh, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x - 4, by + bh - 1); ctx.lineTo(p.x, by + bh + 5); ctx.lineTo(p.x + 4, by + bh - 1); ctx.fillStyle = 'rgba(14,16,28,.9)'; ctx.fill();
    let tx = bx + 8;
    if (em) {
      ctx.fillStyle = em[2]; ctx.beginPath(); ctx.arc(bx + 15, by + bh / 2, 8, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#12131f'; ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(em[1], bx + 15, by + bh / 2 + .5); ctx.textBaseline = 'alphabetic';
      tx = bx + 28; ctx.font = '600 12px system-ui'; ctx.textAlign = 'left';
    }
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(txt, tx, by + bh / 2 + .5); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    ctx.globalAlpha = 1;
  }
}

