// The Bard and the Artificer: their weapons, song buffs, the songbook and satchel HUD, and the Artificer's gadgets and scrap.
const SONGS_UI = [ // mirrors SONGS on the server: the notes (0 up, 1 right, 2 down, 3 left), colour and what it does
  { name: 'Battle Hymn', seq: [0, 0, 1, 2], col: '#ff7a5a', d: '+30% damage' },
  { name: 'Quickstep', seq: [1, 3, 1, 0], col: '#7dffa0', d: 'faster moves and attacks' },
  { name: 'Aegis Aria', seq: [2, 2, 3, 1], col: '#8fd0ff', d: '30% less damage taken' },
  { name: 'Discord', seq: [3, 2, 0, 0], col: '#c77dff', d: 'foes slowed, take +25%' },
];
const NOTE_GLYPH = ['↑', '→', '↓', '←'], NOTE_COL = ['#7dffa0', '#6ec8ff', '#ffe27a', '#ff8fd0'];
const GADGET_UI = [{ n: 'Sentry', col: '#ffd34d' }, { n: 'Stun Coil', col: '#6ec8ff' }, { n: 'Ward Pylon', col: '#b88cff' }, { n: 'Mortar', col: '#ff9a4a' }];
const GADGET_GUIDE = [ // what the guide cards say: how to make each gadget and what it does
  { make: 'mostly Cogs', does: 'Shoots · twin barrel at 6+', short: 'Shoots' },
  { make: 'mostly Coils', does: 'Zaps and stuns up close', short: 'Zaps, stuns' },
  { make: 'mostly Crystals', does: 'Ward + blocks shots', short: 'Ward, shields' },
  { make: '2+ of each', does: 'Lobs shells at foes', short: 'Lobs shells' }];
const SCRAP_UI = [{ n: 'Cog', col: '#d9a441' }, { n: 'Coil', col: '#6ec8ff' }, { n: 'Crystal', col: '#b88cff' }];
const GATHER_REACH = 90, GATHER_ARC = 1.5, GATHER_NEAR = 24, CARRY_REACH = 48, BARD_RANGE = 170, COIL_RANGE = 85, PYLON_RANGE = 100, MORTAR_RADIUS = 52;
const gadgetKind = (bag) => (bag[0] >= 2 && bag[1] >= 2 && bag[2] >= 2) ? 3 : bag.indexOf(Math.max(...bag)); // mirrors gadgetType on the server

function drawScrap(x, y, v, now) { // loot kind 5: one scrap part
  const bob = Math.sin(now / 250 + x) * 1.5, col = SCRAP_UI[v] ? SCRAP_UI[v].col : '#d9a441';
  ctx.save(); ctx.translate(x, y + bob);
  ctx.globalAlpha = .25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.2;
  if (v === 1) { // a coil: a zig-zag spring
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, 4); for (let i = 0; i < 5; i++) ctx.lineTo(-4 + i * 2.2 + (i % 2 ? 2 : 0), 3 - i * 1.7); ctx.stroke();
    ctx.fillStyle = '#e8e8f2'; ctx.fillRect(-6, 4, 12, 2);
  } else if (v === 2) { // a crystal
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, -1); ctx.lineTo(0, 7); ctx.lineTo(-5, -1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.moveTo(-1, -5); ctx.lineTo(2, -1); ctx.lineTo(-2, -1); ctx.closePath(); ctx.fill();
  } else { // a cog
    ctx.rotate(now / 900); ctx.fillStyle = col;
    for (let i = 0; i < 6; i++) { ctx.rotate(1.0472); ctx.fillRect(-1.6, -7, 3.2, 4); }
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2a2b36'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function drawLute(p, a, now, playing) { // the Bard's weapon: a lute held out in front, strummed while playing
  const sw = playing ? Math.sin(now / 55) * .12 : 0, b = a + sw, bx = p.x + Math.cos(b) * 15, by = p.y + Math.sin(b) * 15;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(b);
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(17, 0); ctx.stroke(); // the neck
  ctx.fillStyle = '#5a3a1c'; ctx.fillRect(15, -2.6, 5, 5.2); // the peg head
  ctx.fillStyle = '#d19a5a'; ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(-1, 0, 6.5, 5, 0, 0, 6.283); ctx.fill(); ctx.stroke(); // the body
  ctx.fillStyle = '#3a2410'; ctx.beginPath(); ctx.arc(-1, 0, 1.8, 0, 6.283); ctx.fill(); // the sound hole
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = .6; ctx.beginPath(); ctx.moveTo(-4, -.6); ctx.lineTo(16, -.6); ctx.moveTo(-4, .6); ctx.lineTo(16, .6); ctx.stroke(); // strings
  ctx.restore();
}

function drawWrench(p, a, now) { // the Artificer's weapon: a long wrench with an open jaw, and a little brass gear on the back
  const c = CLS[CLS_ARTIFICER], len = 8 + c.w[0], tx = p.x + Math.cos(a) * len, ty = p.y + Math.sin(a) * len;
  ctx.strokeStyle = '#8b6b3a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.strokeStyle = '#d9c6a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.strokeStyle = '#c9ccd8'; ctx.lineWidth = 3.4; // the jaw: two prongs
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a) * 7 + Math.cos(a + 1.57) * 5 * s, ty + Math.sin(a) * 7 + Math.sin(a + 1.57) * 5 * s); ctx.stroke(); }
  const gx = p.x - Math.cos(a) * 11, gy = p.y - Math.sin(a) * 11;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(now / 1200); ctx.fillStyle = '#d9a441';
  for (let i = 0; i < 6; i++) { ctx.rotate(1.0472); ctx.fillRect(-1.2, -5.5, 2.4, 3); }
  ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, 6.283); ctx.fill(); ctx.fillStyle = '#2a2b36'; ctx.beginPath(); ctx.arc(0, 0, 1.3, 0, 6.283); ctx.fill(); ctx.restore();
}

function drawBuffAuras(p, now) { // song buffs and pylon wards as rings around a player: damage red, haste green, guard blue, ward cyan
  const bf = p.bf | 0; if (!(bf & 15)) return;
  const defs = [[1, '#ff7a5a', 14, [4, 3]], [2, '#7dffa0', 16.5, [2, 4]], [4, '#8fd0ff', 19, []], [8, '#9be9ff', 21.5, [1, 5]]];
  ctx.save(); ctx.lineWidth = 2; ctx.lineCap = 'butt';
  for (const [bit, col, r, dash] of defs) {
    if (!(bf & bit)) continue;
    ctx.strokeStyle = col; ctx.globalAlpha = .55 + .25 * Math.sin(now / 200 + r); ctx.setLineDash(dash); ctx.lineDashOffset = -now / 60 * (bit === 2 ? 2 : 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.283); ctx.stroke();
  }
  ctx.restore();
}

function drawBardExtras(p, now) { // while playing: the song's reach and the notes so far above the Bard's head
  if (!(p.bf & 16)) return;
  ctx.save(); ctx.strokeStyle = 'rgba(255,143,208,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -now / 40;
  ctx.beginPath(); ctx.arc(p.x, p.y, BARD_RANGE, 0, 6.283); ctx.stroke(); ctx.restore();
  const s = (p.ex && p.ex[0]) || '';
  ctx.save(); ctx.font = '800 13px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
  for (let i = 0; i < 4; i++) {
    const x = p.x + (i - 1.5) * 12, y = p.y - 30, n = i < s.length ? +s[i] : -1;
    ctx.fillStyle = n >= 0 ? NOTE_COL[n] : 'rgba(255,255,255,.25)'; const g = n >= 0 ? NOTE_GLYPH[n] : '·';
    ctx.strokeText(g, x, y); ctx.fillText(g, x, y);
  }
  ctx.restore();
}

const inGatherCone = (me, a, x, y) => { const dx = x - me.x, dy = y - me.y, d = Math.hypot(dx, dy); return d <= GATHER_NEAR || (d <= GATHER_REACH && Math.abs(((Math.atan2(dy, dx) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) <= GATHER_ARC / 2); }; // mirrors inGatherCone on the server
function drawScrapHints(now) { // scrap is never picked up by walking: Q sweeps a cone in front of you. Show the cone when scrap is close, ring what it would take
  const me = players.get(myId); if (!me || me.cls !== CLS_ARTIFICER || me.state !== 0) return;
  const a = aimAngle(), nearby = loot.filter((l) => l[0] === 5 && Math.hypot(l[1] - me.x, l[2] - me.y) <= GATHER_REACH + 70);
  if (!nearby.length) return;
  ctx.save(); ctx.translate(me.x, me.y); ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,211,77,.07)'; ctx.strokeStyle = 'rgba(255,211,77,.35)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -now / 70;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, GATHER_REACH, -GATHER_ARC / 2, GATHER_ARC / 2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  let inside = 0;
  for (const l of nearby) {
    const hit = inGatherCone(me, a, l[1], l[2]); if (hit) inside++;
    ctx.save(); ctx.strokeStyle = (SCRAP_UI[l[3]] || SCRAP_UI[0]).col; ctx.globalAlpha = hit ? .95 : .35; ctx.lineWidth = hit ? 1.8 : 1.2; ctx.setLineDash([3, 3]); ctx.lineDashOffset = -now / 60; ctx.beginPath(); ctx.arc(l[1], l[2], hit ? 12 : 10, 0, 6.283); ctx.stroke(); ctx.restore();
  }
  const t = inside ? 'Q: gather' : 'Aim at the scrap, then Q';
  ctx.save(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#ffd34d'; ctx.strokeText(t, me.x, me.y - 32); ctx.fillText(t, me.x, me.y - 32); ctx.restore();
}

function drawGadgets(now) {
  drawScrapHints(now);
  if (!gadgets.length) return;
  const age = Math.min(.1, (now - gadgetsT) / 1000), me = players.get(myId);
  for (const [id, type, sx0, sy0, life, n, owner, sx, sy, sp, aim, carried, free] of gadgets) {
    const gv = gview.get(id), ow = carried ? players.get(owner) : null; // a carried gadget rides on its builder's smoothed position, so the two never drift apart
    const x = ow ? ow.x : gv ? gv.x : sx0, gy = ow ? ow.y : gv ? gv.y : sy0;
    const mine = owner === myId, pulse = .5 + .5 * Math.sin(now / 200 + id), y = carried ? gy - 26 + Math.sin(now / 220 + id) * 1.5 : gy; // a carried gadget is held up over its builder's head
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, gy + 8, carried ? 7 : 10, carried ? 3 : 4, 0, 0, 6.283); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    if (type === 1 || type === 2) { // the reach of a Coil / Pylon, faint
      ctx.strokeStyle = type === 1 ? 'rgba(110,200,255,.22)' : 'rgba(184,140,255,.25)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 7]); ctx.lineDashOffset = -now / 80;
      ctx.beginPath(); ctx.arc(0, 0, type === 1 ? COIL_RANGE : PYLON_RANGE, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
      if (type === 2) { ctx.fillStyle = 'rgba(184,140,255,.06)'; ctx.fill(); }
    }
    ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(0,0,0,.7)';
    if (type === 0) { // Sentry: a riveted base with a swivelling barrel (two when it has the parts)
      ctx.fillStyle = '#6d6f80'; ctx.beginPath(); ctx.roundRect(-9, -3, 18, 11, 3); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(0, -3); ctx.rotate(aim);
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a3d52'; for (const off of n >= 6 ? [-3.2, 3.2] : [0]) ctx.fillRect(2, off - 1.6, 13, 3.2);
      ctx.restore();
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(-1, -3.5, 2, 2);
    } else if (type === 1) { // Stun Coil: a pylon wound in copper with a spark at the top
      ctx.fillStyle = '#4a4e66'; ctx.fillRect(-7, 3, 14, 5); ctx.strokeRect(-7, 3, 14, 5);
      ctx.fillStyle = '#b87333'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(0, 1 - i * 4, 6 - i * .8, 2.4, 0, 0, 6.283); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = `rgba(160,225,255,${.5 + .5 * pulse})`; ctx.beginPath(); ctx.arc(0, -16, 3 + pulse * 1.5, 0, 6.283); ctx.fill();
    } else if (type === 2) { // Ward Pylon: a floating crystal on a plinth
      ctx.fillStyle = '#4a4e66'; ctx.fillRect(-7, 3, 14, 5); ctx.strokeRect(-7, 3, 14, 5);
      ctx.translate(0, -8 + Math.sin(now / 300 + id) * 2); ctx.fillStyle = '#b88cff';
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.moveTo(-1, -8); ctx.lineTo(3, -1); ctx.lineTo(-3, -1); ctx.closePath(); ctx.fill();
      ctx.translate(0, 8 - Math.sin(now / 300 + id) * 2);
    } else { // Mortar: a squat tube on a plate, pointing up
      ctx.fillStyle = '#5b5e72'; ctx.beginPath(); ctx.roundRect(-9, 2, 18, 6, 2); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.rotate(-.35); ctx.fillStyle = '#d98a3a'; ctx.beginPath(); ctx.roundRect(-4.5, -12, 9, 15, 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2a2b36'; ctx.fillRect(-3, -12, 6, 2.4); ctx.restore();
    }
    // time left: a small bar that blinks when nearly spent (yours in gold)
    ctx.setLineDash([]); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-10, 11, 20, 3);
    if (life > .2 || Math.sin(now / 90) > 0) { ctx.fillStyle = mine ? '#ffd34d' : '#9aa3b8'; ctx.fillRect(-10, 11, 20 * Math.max(0, life), 3); }
    ctx.restore();
    if (type === 3 && sx) { // a mortar shell on its way: the landing zone fills in
      ctx.strokeStyle = `rgba(255,120,40,${.5 + .4 * sp})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, MORTAR_RADIUS, 0, 6.283); ctx.stroke();
      ctx.fillStyle = `rgba(255,120,40,${.1 + .3 * sp})`; ctx.beginPath(); ctx.arc(sx, sy, MORTAR_RADIUS * sp, 0, 6.283); ctx.fill();
    }
    if (free && !carried) { ctx.font = '800 8px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,211,77,.75)'; ctx.fillText('FREE', x, y - 18); }
    if (mine && me && !carried && Math.hypot(me.x - x, me.y - gy) < CARRY_REACH) { // in reach of your wrench: a hint
      ctx.font = '700 9px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd34d'; ctx.fillText('swing: repair · Q: salvage', x, y - 30);
    }
  }
}

// ---------- screen-space HUD (drawn after the vignette) ----------
function panelY(h) { // where the songbook / satchel sits: above the bars on a desktop, above the notepad on a portrait phone, under the title bar on a landscape one
  if (!TOUCH) return innerHeight - 160 - h;
  return innerHeight > innerWidth ? innerHeight - 365 - h : 74;
}
function drawClassHud(me, now) {
  if (!me || me.state !== 0 || (me.cls !== CLS_BARD && me.cls !== CLS_ARTIFICER)) return;
  const small = innerWidth < 640, ex = me.ex;
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (me.cls === CLS_BARD && Array.isArray(ex)) {
    const w = small ? 78 : 112, h = small ? 44 : 52, gap = 6, tot = 4 * w + 3 * gap, x0 = (innerWidth - tot) / 2, y0 = panelY(h);
    const buf = ex[0] || '', playing = !!(me.bf & 16);
    for (let i = 0; i < 4; i++) {
      const S = SONGS_UI[i], x = x0 + i * (w + gap), cd = ex[1 + i] || 0;
      let match = 0; while (match < buf.length && +buf[match] === S.seq[match]) match++;
      const live = !buf.length || match === buf.length; // still a possible song with the notes so far
      ctx.globalAlpha = playing && !live ? .35 : .95;
      ctx.fillStyle = 'rgba(12,13,24,.82)'; ctx.beginPath(); ctx.roundRect(x, y0, w, h, 7); ctx.fill();
      ctx.strokeStyle = playing && live && buf.length ? S.col : 'rgba(255,255,255,.18)'; ctx.lineWidth = playing && live && buf.length ? 2 : 1; ctx.stroke();
      if (cd > 0) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.roundRect(x, y0 + h * (1 - cd), w, h * cd, 7); ctx.fill(); }
      ctx.font = `800 ${small ? 14 : 17}px system-ui`;
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k < match && playing ? '#fff' : S.col; ctx.globalAlpha *= k < match && playing ? 1 : .8; ctx.fillText(NOTE_GLYPH[S.seq[k]], x + w / 2 + (k - 1.5) * (small ? 14 : 18), y0 + (small ? 18 : 21)); ctx.globalAlpha = playing && !live ? .35 : .95; }
      ctx.font = `700 ${small ? 9 : 10.5}px system-ui`; ctx.fillStyle = cd > 0 ? '#8a90a8' : '#e8e8f2'; ctx.fillText(cd > 0 ? S.name + ' · ' + Math.ceil(cd * [12, 12, 14, 12][i]) + 's' : S.name, x + w / 2, y0 + (small ? 33 : 37));
      if (!small) { ctx.font = '500 9px system-ui'; ctx.fillStyle = '#8a90a8'; ctx.fillText(S.d, x + w / 2, y0 + 48); }
    }
    ctx.globalAlpha = 1; ctx.font = '600 11px system-ui'; ctx.fillStyle = playing ? '#ff8fd0' : '#8a90a8';
    ctx.fillText(playing ? 'Playing — tap ↑ → ↓ ← (W D S A)  ·  let go of E to stop' : TOUCH ? 'Tap ♪ to open the notepad' : 'Hold E / right-click, then tap the arrow keys', innerWidth / 2, y0 - 6);
  } else if (me.cls === CLS_ARTIFICER && Array.isArray(ex)) {
    const bag = ex.slice(0, 3), n = bag[0] + bag[1] + bag[2], sel = ex[3] | 0, pick = ex.slice(4, 7), holding = !!ex[7];
    const sz = small ? 20 : 24, gap = 5, tot = 8 * sz + 7 * gap, x0 = (innerWidth - tot) / 2, y0 = panelY(sz) + 6;
    const kind = n >= 3 ? gadgetKind(pick) : -1;
    // the gadget guide: four cards, the one your next build would make lit up
    const cw = small ? 74 : 112, ch = small ? 44 : 56, cg = 6, ct = 4 * cw + 3 * cg, cx0 = (innerWidth - ct) / 2, up = !(TOUCH && innerWidth > innerHeight);
    const cy0 = up ? y0 - 14 - 8 - ch - 4 : y0 + sz + 20;
    for (let k = 0; k < 4; k++) {
      const G = GADGET_GUIDE[k], x = cx0 + k * (cw + cg), on = kind === k;
      ctx.globalAlpha = on || kind < 0 ? .95 : .6; ctx.fillStyle = 'rgba(12,13,24,.82)'; ctx.beginPath(); ctx.roundRect(x, cy0, cw, ch, 7); ctx.fill();
      ctx.strokeStyle = on ? GADGET_UI[k].col : 'rgba(255,255,255,.18)'; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
      ctx.save(); ctx.translate(x + (small ? 14 : 18), cy0 + (small ? 17 : 21)); ctx.scale(small ? .8 : 1, small ? .8 : 1); drawGadgetIcon(k, now); ctx.restore();
      ctx.textAlign = 'left'; ctx.font = `800 ${small ? 9.5 : 11}px system-ui`; ctx.fillStyle = on ? GADGET_UI[k].col : '#e8e8f2'; ctx.fillText(GADGET_UI[k].n, x + (small ? 28 : 36), cy0 + (small ? 14 : 16));
      ctx.font = `600 ${small ? 8.5 : 9.5}px system-ui`; ctx.fillStyle = '#c8ccd8'; ctx.fillText(G.make, x + (small ? 28 : 36), cy0 + (small ? 25 : 29));
      ctx.textAlign = 'center'; ctx.font = `500 ${small ? 8 : 9}px system-ui`; ctx.fillStyle = '#8a90a8'; ctx.fillText(small ? G.short : G.does, x + cw / 2, cy0 + ch - (small ? 5 : 8));
      ctx.globalAlpha = 1;
    }
    // the satchel: the parts your next build would use are outlined in gold
    ctx.fillStyle = 'rgba(12,13,24,.82)'; ctx.beginPath(); ctx.roundRect(x0 - 8, y0 - 8, tot + 16, sz + 16, 8); ctx.fill(); ctx.strokeStyle = holding ? '#ffd34d' : 'rgba(255,255,255,.18)'; ctx.lineWidth = holding ? 2 : 1; ctx.stroke();
    const slots = []; for (let t = 0; t < 3; t++) for (let k = 0; k < bag[t]; k++) slots.push({ t, used: k < pick[t] });
    for (let i = 0; i < 8; i++) {
      const x = x0 + i * (sz + gap), S = slots[i];
      ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.roundRect(x, y0, sz, sz, 5); ctx.fill();
      if (S) {
        ctx.save(); ctx.globalAlpha = S.used || sel >= n ? 1 : .35; ctx.translate(x + sz / 2, y0 + sz / 2); ctx.scale(sz / 20, sz / 20); drawScrapIcon(S.t); ctx.restore();
        if (S.used && sel < n) { ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x, y0, sz, sz, 5); ctx.stroke(); }
      }
    }
    ctx.font = '600 11px system-ui'; ctx.fillStyle = kind >= 0 ? GADGET_UI[kind].col : '#8a90a8';
    ctx.fillText(n < 3 ? `Satchel ${n}/8 — aim at scrap and press Q to gather it (3+ to build)`
      : holding ? `Using ${sel} of ${n} parts — ◀ ▶ to change · let go of E to build a ${GADGET_UI[kind].n}`
      : TOUCH ? `Using ${sel} of ${n} parts → ${GADGET_UI[kind].n} · − / + to change, then Assemble`
      : `E: build a ${GADGET_UI[kind].n} from ${sel} of ${n} parts · hold E and tap ◀ ▶ to use fewer`, innerWidth / 2, y0 - 14);
  }
  ctx.restore();
}
function drawScrapIcon(t) { // a flat version of the scrap sprite for the satchel
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1;
  if (t === 1) { ctx.strokeStyle = SCRAP_UI[1].col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-6, 6); for (let i = 0; i < 5; i++) ctx.lineTo(-5 + i * 2.6 + (i % 2 ? 2.6 : 0), 5 - i * 2.6); ctx.stroke(); }
  else if (t === 2) { ctx.fillStyle = SCRAP_UI[2].col; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, -1); ctx.lineTo(0, 8); ctx.lineTo(-6, -1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else { ctx.fillStyle = SCRAP_UI[0].col; for (let i = 0; i < 6; i++) { ctx.rotate(1.0472); ctx.fillRect(-1.8, -8.5, 3.6, 4.5); } ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#2a2b36'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 6.283); ctx.fill(); }
}

function drawGadgetIcon(type, now) { // a small version of each gadget for the guide cards (centred on 0,0)
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,.7)';
  if (type === 0) { ctx.fillStyle = '#6d6f80'; ctx.beginPath(); ctx.roundRect(-8, 0, 16, 9, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(0, -1, 6, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#3a3d52'; ctx.fillRect(2, -2.6, 11, 3.2); }
  else if (type === 1) { ctx.fillStyle = '#4a4e66'; ctx.fillRect(-6, 4, 12, 5); ctx.fillStyle = '#b87333'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 2 - i * 4, 5.5 - i * .7, 2.2, 0, 0, 6.283); ctx.fill(); ctx.stroke(); } ctx.fillStyle = 'rgba(160,225,255,.9)'; ctx.beginPath(); ctx.arc(0, -11, 2.6, 0, 6.283); ctx.fill(); }
  else if (type === 2) { ctx.fillStyle = '#4a4e66'; ctx.fillRect(-6, 5, 12, 4); ctx.fillStyle = '#b88cff'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, -1); ctx.lineTo(0, 9); ctx.lineTo(-6, -1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else { ctx.fillStyle = '#5b5e72'; ctx.beginPath(); ctx.roundRect(-8, 3, 16, 6, 2); ctx.fill(); ctx.stroke(); ctx.save(); ctx.rotate(-.35); ctx.fillStyle = '#d98a3a'; ctx.beginPath(); ctx.roundRect(-4, -10, 8, 14, 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
}

// ---------- the older classes' newer moves ----------
function drawShieldAndBow(p, now) {
  if (p.cls === 0 && p.state === 0) { // the Warrior's raised shield: a bright arc in front that reddens and cracks as it soaks; a small bar shows the meter even while it is down
    const heat = Math.min(1, +p.ex || 0), up = !!(p.bf & 32);
    if (up) {
      const half = 1.05, R = 21, col = heat > .75 ? '#ff6b5a' : heat > .4 ? '#ffb45a' : '#cfe4ff';
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.lineCap = 'round';
      ctx.strokeStyle = col; ctx.globalAlpha = .25; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(0, 0, R, -half, half); ctx.stroke();
      ctx.globalAlpha = .95; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, R, -half, half); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.globalAlpha = .65; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, R, -half * .92, half * .92); ctx.stroke();
      if (heat > .45) { ctx.globalAlpha = .9; ctx.strokeStyle = 'rgba(50,12,12,.85)'; ctx.lineWidth = 1.3; for (let i = 0; i < Math.ceil((heat - .4) * 7); i++) { const t = -half + (i + .6) * (half * 2 / 6); ctx.beginPath(); ctx.moveTo(Math.cos(t) * (R - 3), Math.sin(t) * (R - 3)); ctx.lineTo(Math.cos(t + .1) * (R + 3.5), Math.sin(t + .1) * (R + 3.5)); ctx.stroke(); } }
      ctx.restore();
    }
    if (heat > .02) {
      const w = 26, x = p.x - w / 2, y = p.y + 22, broken = !up && heat > .97;
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 1, y - 1, w + 2, 5); ctx.fillStyle = broken || heat > .75 ? '#ff6b5a' : heat > .4 ? '#ffb45a' : '#cfe4ff'; ctx.fillRect(x, y, w * heat, 3); ctx.restore();
    }
  }
  if (p.cls === 3 && p.state === 0 && +p.ex > 0) { // the Ranger's drawn bow: a ring that fills, an aim line that grows, a flash when it is fully drawn
    const f = Math.min(1, +p.ex), full = f >= .99, col = full ? '#9be9ff' : '#e8f2ff';
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(155,233,255,' + (.12 + .25 * f) + ')'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -now / 50;
    ctx.beginPath(); ctx.moveTo(p.x + Math.cos(p.a) * 18, p.y + Math.sin(p.a) * 18); ctx.lineTo(p.x + Math.cos(p.a) * (50 + 330 * f), p.y + Math.sin(p.a) * (50 + 330 * f)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, 19, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = '#9be9ff'; ctx.shadowBlur = full ? 10 + 4 * Math.sin(now / 60) : 0; ctx.beginPath(); ctx.arc(p.x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + 6.283 * f); ctx.stroke();
    ctx.restore();
  }
}
function drawSanct(now) { // consecrated ground: a warm glow on the floor with a slowly turning ring of sigils
  if (!sanct.length) return;
  ctx.save();
  for (const [x, y, r, u] of sanct) {
    const fade = Math.min(1, u * 4);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (.5 + .08 * Math.sin(now / 300)) * fade; ctx.drawImage(lightSprite(POOL_R, '255,226,122'), x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .75 * fade; ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
    ctx.setLineDash([3, 9]); ctx.lineWidth = 1.4; ctx.lineDashOffset = now / 40; ctx.beginPath(); ctx.arc(x, y, r * .72, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(now / 2400); ctx.globalAlpha = .5 * fade; ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) { ctx.rotate(1.0472); ctx.beginPath(); ctx.moveTo(r * .42, 0); ctx.lineTo(r * .56, -5); ctx.lineTo(r * .7, 0); ctx.lineTo(r * .56, 5); ctx.closePath(); ctx.stroke(); }
    ctx.restore();
    if (Math.random() < .35) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * .9; particles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: -26, life: .9, max: .9, col: '#fff3b0' }); }
  }
  ctx.restore();
}
function drawSkewered(e, r, now) { // an enemy carried on a Lancer's spear: the shaft runs through it, with a glint at the point
  const a = e.a || 0, c = Math.cos(a), sn = Math.sin(a);
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = '#8b6a45'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(e.x - c * (r + 22), e.y - sn * (r + 22)); ctx.lineTo(e.x + c * (r + 4), e.y + sn * (r + 4)); ctx.stroke();
  ctx.fillStyle = '#e8f0ff'; ctx.beginPath(); ctx.moveTo(e.x + c * (r + 14), e.y + sn * (r + 14)); ctx.lineTo(e.x + c * (r + 2) - sn * 3.5, e.y + sn * (r + 2) + c * 3.5); ctx.lineTo(e.x + c * (r + 2) + sn * 3.5, e.y + sn * (r + 2) - c * 3.5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffa24d'; ctx.globalAlpha = .55 + .3 * Math.sin(now / 70); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, r + 5, 0, 6.283); ctx.stroke();
  ctx.restore();
}
function drawPinned(e, r, now) { // an enemy pinned in place by a Ranger's arrows: a silver clamp ring at its feet
  ctx.save(); ctx.strokeStyle = '#d8deea'; ctx.lineWidth = 2; ctx.globalAlpha = .9; ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 80;
  ctx.beginPath(); ctx.ellipse(e.x, e.y + r * .55, r + 6, (r + 6) * .45, 0, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(e.x - 4, e.y + r * .55 - 3); ctx.lineTo(e.x + 4, e.y + r * .55 + 3); ctx.moveTo(e.x + 4, e.y + r * .55 - 3); ctx.lineTo(e.x - 4, e.y + r * .55 + 3); ctx.stroke(); ctx.restore();
}
