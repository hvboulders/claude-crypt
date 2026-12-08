// Torch lights, hazards, puzzle drawings and light sprites.
function bakeTorchLight(t) {
  const lx = t.tx * TILE + 16, ly = t.ty * TILE + TILE + 3, n = Math.ceil(TORCH_RAD / TILE);
  const t0x = Math.floor(lx / TILE), t0y = Math.floor(ly / TILE), lit = [];
  let mnx = 1e9, mny = 1e9, mxx = -1, mxy = -1;
  for (let ty = t0y - n; ty <= t0y + n; ty++) for (let tx = t0x - n; tx <= t0x + n; tx++) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H || !tileVisibleFrom(lx, ly, tx, ty)) continue;
    lit.push(tx, ty); if (tx < mnx) mnx = tx; if (tx > mxx) mxx = tx; if (ty < mny) mny = ty; if (ty > mxy) mxy = ty;
  }
  if (!lit.length) return { any: false };
  const ox = mnx * TILE, oy = mny * TILE, w = (mxx - mnx + 1) * TILE, h = (mxy - mny + 1) * TILE;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.beginPath(); for (let k = 0; k < lit.length; k += 2) g.rect(lit[k] * TILE - ox, lit[k + 1] * TILE - oy, TILE, TILE);
  g.clip(); const gr = g.createRadialGradient(lx - ox, ly - oy, 2, lx - ox, ly - oy, TORCH_RAD);
  gr.addColorStop(0, `rgba(255,150,60,${TORCH_PEAK})`); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  return { c, ox, oy, w, h, any: true };
}
const PZ_COL = { twin: '#8fd0ff', gate: '#ffc45a', rite: '#c69bff' };
const PZ_HINT = {
  twin: 'A barred vault with two pressure plates: stand on both at once, one of you on each, and hold.',
  gate: 'A barred vault and a plate: stand on the plate to lift the gate while a partner slips inside.',
  rite: 'A rune circle: two or more of you must stand in it together. Something will answer the rite.',
};
function pzAnchor(z) { // the point a puzzle is "at" (for seen-ness, captions and the minimap)
  if (z.k === 'rite' && z.c) return [z.c[0], z.c[1]];
  if (z.p && z.p.length > 1) return [(z.p[0][0] + z.p[1][0]) / 2, (z.p[0][1] + z.p[1][1]) / 2];
  if (z.p) return [z.p[0][0], z.p[0][1]];
  return z.g ? [(z.g[0] + .5) * TILE, (z.g[1] + .5) * TILE] : [0, 0];
}
const pzSeen = (x, y) => !!seen[Math.floor(y / TILE) * W + Math.floor(x / TILE)];
const pzLit = (x, y) => !!vis[Math.floor(y / TILE) * W + Math.floor(x / TILE)];
function drawPlate(x, y, on, col, prog, done, now) {
  const w = 30;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.roundRect(-w / 2 - 2, -w / 2 - 1, w + 4, w + 4, 6); ctx.fill();
  const dep = on ? 2 : 0, gr = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
  gr.addColorStop(0, done ? '#5d6376' : on ? '#9aa4c4' : '#7d86a2'); gr.addColorStop(1, done ? '#3a3e4e' : on ? '#59627f' : '#4c5470');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(-w / 2, -w / 2 + dep, w, w, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.lineCap = 'round'; ctx.lineWidth = 2;
  if (done) { ctx.strokeStyle = 'rgba(170,180,200,.7)'; ctx.beginPath(); ctx.moveTo(-6, dep); ctx.lineTo(-1.5, dep + 5); ctx.lineTo(7, dep - 5); ctx.stroke(); }
  else {
    ctx.globalAlpha = on ? 1 : .5 + .25 * Math.sin(now / 420 + x); ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(0, dep, 7, 0, 6.283); ctx.moveTo(0, dep - 11); ctx.lineTo(0, dep - 7); ctx.moveTo(0, dep + 7); ctx.lineTo(0, dep + 11); ctx.moveTo(-11, dep); ctx.lineTo(-7, dep); ctx.moveTo(7, dep); ctx.lineTo(11, dep); ctx.stroke();
    ctx.globalAlpha = 1;
    if (on) { ctx.fillStyle = col; ctx.globalAlpha = .75; ctx.beginPath(); ctx.arc(0, dep, 3, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
  }
  if (prog > 0 && !done) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 22, -1.5708, -1.5708 + 6.283 * Math.min(1, prog)); ctx.stroke(); }
  ctx.restore();
}
function pzCaption(text, x, y, col) {
  ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(text, x, y); ctx.fillStyle = col; ctx.fillText(text, x, y);
}
function drawPuzzles(now) {
  if (!puzDefs.length) return;
  const me = players.get(myId);
  ctx.save();
  for (const z of puzDefs) {
    const [ax, ay] = pzAnchor(z);
    if (!pzSeen(ax, ay)) continue;
    if (!pzHint.has(z.i)) { pzHint.add(z.i); const d = document.createElement('div'); d.textContent = PZ_HINT[z.k] || ''; d.style.color = PZ_COL[z.k]; addFeed(d, 9000); }
    const st = pzSt.get(z.i) || [0, 0, 0], done = st[0] === 2, col = PZ_COL[z.k], lit = pzLit(ax, ay);
    ctx.globalAlpha = lit ? 1 : .6;
    if (z.k === 'twin' && z.p) {
      const [p0, p1] = z.p, m = st[2] | 0;
      if (!done && m) { // a beam that thickens as both plates are held
        ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -now / 40; ctx.lineWidth = 1.5 + 3 * st[1]; ctx.globalAlpha = (lit ? 1 : .6) * (.25 + .6 * st[1] + (m === 3 ? .2 : 0));
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = lit ? 1 : .6;
      }
      drawPlate(p0[0], p0[1], !!(m & 1), col, st[1], done, now); drawPlate(p1[0], p1[1], !!(m & 2), col, st[1], done, now);
    } else if (z.k === 'gate' && z.p) {
      const [p0] = z.p, gx = (z.g[0] + .5) * TILE, gy = (z.g[1] + .5) * TILE, open = st[0] === 1;
      if (!done) { ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.setLineDash([3, 9]); ctx.lineDashOffset = -now / 60; ctx.lineWidth = 2; ctx.globalAlpha = (lit ? 1 : .6) * (open ? .8 : .22);
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = lit ? 1 : .6; }
      drawPlate(p0[0], p0[1], !!st[2], col, open && !done ? 1 : st[1], done, now);
    } else if (z.k === 'rite' && z.c) {
      const [cx, cy, R] = z.c, act = st[0] === 1, n = st[2] | 0;
      ctx.save(); ctx.translate(cx, cy); if (done) ctx.globalAlpha *= .35;
      ctx.fillStyle = `rgba(170,110,255,${.05 + (act ? .07 : 0) + (n >= RITE_MIN ? .05 : 0)})`; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill();
      if (!done && st[1] > 0) { ctx.fillStyle = 'rgba(190,140,255,.2)'; ctx.beginPath(); ctx.arc(0, 0, R * st[1], 0, 6.283); ctx.fill(); }
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -now / 70; ctx.globalAlpha *= .55 + .3 * Math.sin(now / 500) * (act ? 1 : .4);
      ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = done ? .35 : 1;
      ctx.lineWidth = 1.6; ctx.globalAlpha *= .5; ctx.beginPath(); ctx.arc(0, 0, R * .55, 0, 6.283); ctx.stroke(); ctx.globalAlpha = done ? .35 : 1;
      for (let k = 0; k < 8; k++) { // little carved runes between the two rings
        const a = k * .7854 + now / 5000, rr = R * .78; ctx.save(); ctx.rotate(a); ctx.translate(rr, 0); ctx.rotate(1.5708); ctx.globalAlpha *= .6;
        ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.moveTo(-3.5, -1); ctx.lineTo(0, -5); ctx.lineTo(3.5, -1); ctx.stroke(); ctx.restore();
      }
      if (!done && st[1] > 0) { ctx.strokeStyle = '#e6d0ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, R + 5, -1.5708, -1.5708 + 6.283 * st[1]); ctx.stroke(); }
      if (!done) {
        ctx.font = '800 15px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
        const t = n >= RITE_MIN ? n + ' ✦' : n + '/' + RITE_MIN; ctx.strokeText(t, 0, 0); ctx.fillStyle = n >= RITE_MIN ? '#f0e0ff' : '#b79adf'; ctx.fillText(t, 0, 0); ctx.textBaseline = 'alphabetic';
      }
      ctx.restore();
      if (act && !done) for (let k = 0; k < 6; k++) { // sparks rising off the circle while the rite is running
        const u = ((now / 1500) + k / 6 + cx * .01) % 1, an = k * 1.05 + cy; ctx.globalAlpha = (1 - u) * .8; ctx.fillStyle = '#e6d0ff';
        ctx.beginPath(); ctx.arc(cx + Math.cos(an) * R * .8, cy + Math.sin(an) * R * .8 - u * 26, 1.8, 0, 6.283); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (!done && me && me.state === 0 && Math.hypot(me.x - ax, me.y - ay) < (z.k === 'rite' ? z.c[2] + 120 : 190)) { // a short caption while you are near
      let t = '', cy2 = ay - 30;
      if (z.k === 'twin') t = `Hold both plates together (${((st[2] & 1) ? 1 : 0) + ((st[2] & 2) ? 1 : 0)}/2)`;
      else if (z.k === 'gate') t = st[0] === 1 ? 'Keep holding the plate: a partner must step inside' : 'Hold the plate to lift the gate, then a partner slips in';
      else { t = n2(st) >= RITE_MIN ? 'The rite is under way: hold the circle!' : st[0] === 1 ? 'The rite is stalling: get back in the circle together' : `Stand together in the circle (${n2(st)}/${RITE_MIN}+)`; cy2 = ay - z.c[2] - 12; }
      pzCaption(t, ax, cy2, col);
    }
  }
  ctx.restore();
}
const n2 = (st) => st[2] | 0;
// hazards: the lasting look of a puddle or a vent (drawn under the fog and the lights) and the glow of a vent that is about to go off
function hzSeen(h) { const i = Math.floor(h[2] / TILE) * W + Math.floor(h[1] / TILE); return seen && seen[i]; }
function drawHazardsFloor(now) {
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i]; if (!hzSeen(h)) continue; const [k, x, y, r] = h;
    ctx.save(); ctx.translate(x, y);
    if (k === 0) { // poison puddle: a murky green pool with bubbles
      const g = ctx.createRadialGradient(0, 0, r * .15, 0, 0, r); g.addColorStop(0, 'rgba(96,190,70,.62)'); g.addColorStop(.7, 'rgba(60,130,46,.55)'); g.addColorStop(1, 'rgba(40,90,34,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = '#a8e88a';
      for (let j = 0; j < 6; j++) { const ph = (now / 1500 + j * .19 + x * .013) % 1, a = j * 2.1 + x, rd = r * .65 * ((j * .43) % 1); ctx.globalAlpha = (1 - ph) * .75; ctx.beginPath(); ctx.arc(Math.cos(a) * rd, Math.sin(a) * rd, 1.5 + ph * 4.5, 0, 6.283); ctx.stroke(); }
    } else { // fire vent: an iron grate set in the floor, its slits glowing hotter as the burst nears
      const [st, pr] = hzState.get(i) || [0, 0], heat = st === 0 ? .15 : st === 1 ? .3 + .7 * pr : 1;
      ctx.fillStyle = '#17120f'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = `rgba(255,${90 + 110 * heat | 0},30,${.35 + .65 * heat})`; ctx.lineWidth = 2.5;
      for (let j = -1; j <= 1; j++) { ctx.beginPath(); ctx.moveTo(-9, j * 6); ctx.lineTo(9, j * 6); ctx.stroke(); }
      if (st === 1) { ctx.globalAlpha = .35 + .35 * Math.sin(now / 70); ctx.strokeStyle = '#ff6a3a'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke(); }
    }
    ctx.restore();
  }
}
function drawHazardsGlow(now) { // after the fog, additive: only for vents the party can currently see
  if (!hzState.size) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [i, [st, pr]] of hzState) {
    const h = hazards[i]; if (!h) continue; const [, x, y, r] = h;
    if (st === 1) { ctx.globalAlpha = (.25 + .45 * pr) * (.8 + .2 * Math.sin(now / 60)); ctx.drawImage(lightSprite(46, '255,80,30'), x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2); }
    else if (st === 2) {
      ctx.globalAlpha = .9 * (1 - pr * .5); ctx.drawImage(lightSprite(46, '255,110,30'), x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5);
      ctx.globalAlpha = .8 * (1 - pr * .4); ctx.drawImage(lightSprite(46, '255,225,140'), x - r * .6, y - r * .6, r * 1.2, r * 1.2);
      ctx.globalAlpha = (1 - pr) * .9; ctx.fillStyle = '#ffb347';
      for (let j = 0; j < 9; j++) { const a = j * .7 + i, rd = r * (.2 + .7 * ((j * .37 + pr) % 1)), h2 = 8 + 18 * ((j * .53) % 1) * (1 - pr * .5); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * rd - 3, y + Math.sin(a) * rd * .85); ctx.quadraticCurveTo(x + Math.cos(a) * rd, y + Math.sin(a) * rd * .85 - h2 * .6, x + Math.cos(a) * rd + Math.sin(now / 60 + j) * 2, y + Math.sin(a) * rd * .85 - h2); ctx.quadraticCurveTo(x + Math.cos(a) * rd + 3, y + Math.sin(a) * rd * .85, x + Math.cos(a) * rd - 3, y + Math.sin(a) * rd * .85); ctx.fill(); }
    }
  }
  ctx.restore();
}
function drawLights(now, nearT, x0, y0, x1, y1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const t of nearT) {
    const L = t.light || (t.light = bakeTorchLight(t));
    if (!L.any || L.ox > x1 || L.oy > y1 || L.ox + L.w < x0 || L.oy + L.h < y0) continue;
    ctx.globalAlpha = (.36 + .06 * Math.sin(now / 110 + t.ph) + .04 * Math.sin(now / 43 + t.ph * 3)) / TORCH_PEAK;
    ctx.drawImage(L.c, L.ox, L.oy);
  }
  const glow = (x, y, rad, col, a) => {
    if (x + rad < x0 || x - rad > x1 || y + rad < y0 || y - rad > y1) return;
    ctx.globalAlpha = a; ctx.drawImage(lightSprite(rad, col), x - rad, y - rad);
  };
  for (const p of players.values()) if (p.state !== 2) glow(p.x, p.y, 78, '255,226,170', .17);
  if (shopPos && shopState !== 2) glow(shopPos[0], shopPos[1] - 4, 70, shopState ? '255,110,90' : '255,196,110', .26 + .03 * Math.sin(now / 200));
  if (xroads) for (const [, , pal, , px, py] of xroads) { const c = PALS[pal].wl; glow(px, py, 96, `${Math.min(255, c[0] * 2.3 | 0)},${Math.min(255, c[1] * 2.3 | 0)},${Math.min(255, c[2] * 2.3 | 0)}`, .5 + .06 * Math.sin(now / 350)); }
  if (stairs && stairsSeen && stairs.open) glow(stairs.x, stairs.y, 56, '255,205,90', .38 + .08 * Math.sin(now / 300));
  for (const [sx, sy] of shrines) if (seen[Math.floor(sy / TILE) * W + Math.floor(sx / TILE)]) glow(sx, sy, 62, '120,220,255', .3 + .06 * Math.sin(now / 420 + sx));
  for (const z of puzDefs) { // puzzles glow while they are waiting for you, and brighter while someone is working them
    const st = pzSt.get(z.i) || [0, 0, 0]; if (st[0] === 2) continue;
    const rgb = z.k === 'twin' ? '140,200,255' : z.k === 'gate' ? '255,196,90' : '190,130,255', a = .2 + (st[0] === 1 ? .16 : 0) + .04 * Math.sin(now / 380 + z.i);
    if (z.k === 'rite' && z.c) { if (pzSeen(z.c[0], z.c[1])) glow(z.c[0], z.c[1], z.c[2] * 1.5, rgb, a); }
    else for (const q of z.p || []) if (pzSeen(q[0], q[1])) glow(q[0], q[1], 46, rgb, a);
  }
  for (const [kind, x, y, rv] of loot) {
    const RD = kind === 3 ? RELIC_DEF[RELIC_ORDER[rv]] : null;
    glow(x, y, kind === 3 ? 38 : 20, kind === 3 ? hexRgb(RD ? RD.c : '#5be3b0') : (LOOT_GLOW[kind] || LOOT_GLOW[0]), kind === 3 ? .5 + .12 * Math.sin(now / 250) : .28);
  }
  for (const [x, y, r, u] of pools) glow(x, y, r * 2, '255,120,40', (.42 + .1 * Math.sin(now / 80 + x)) * Math.min(1, u * 4));
  for (const f of fx) { // explosions light the room, masked by the fog like every other light
    if (f.type !== 'boom') continue;
    const t = f.life / f.max, u = 1 - t, r1 = BOMB_R * (.5 + .7 * u), r2 = BOMB_R * .5 * (.5 + u);
    ctx.globalAlpha = Math.min(1, t * 1.5) * .9; ctx.drawImage(lightSprite(80, '255,140,45'), f.x - r1, f.y - r1, r1 * 2, r1 * 2);
    ctx.globalAlpha = t * t; ctx.drawImage(lightSprite(80, '255,236,170'), f.x - r2, f.y - r2, r2 * 2, r2 * 2);
  }
  ctx.restore();
}

// ---- enemy sprites (origin = enemy centre, facing = e.a) ----
