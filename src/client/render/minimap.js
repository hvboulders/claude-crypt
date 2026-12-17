// Minimap terrain cache and minimap drawing.
function updateMinimapTerrain() { // only the tiles whose state changed are repainted into the cached terrain layer
  const n = W * H;
  for (let i = 0; i < n; i++) {
    const st = vis[i] ? 2 : seen[i] ? 1 : 0;
    if (st === mmState[i]) continue;
    mmState[i] = st;
    const x = (i % W) * 3, y = ((i / W) | 0) * 3;
    if (!st) mmTc.clearRect(x, y, 3, 3);
    else {
      mmTc.fillStyle = mmSec[i] ? (st === 2 ? '#e0b838' : '#8a7424') : grid[i] === 5 ? (st === 2 ? '#c9a84a' : '#8a7434') : grid[i] === 1 ? '#171a2b' : grid[i] === 2 ? (st === 2 ? '#7a6350' : '#4e4035') : st === 2 ? '#4a507a' : '#2a2e48';
      mmTc.fillRect(x, y, 3, 3);
    }
  }
}
// Click the minimap (or press M) to blow it up to a big, crisp map in the middle of the screen. The 3px-per-tile cache is just scaled up.
function sizeMinimap() {
  const k = mmBig ? Math.max(4, Math.floor(Math.min(innerWidth * .8 / W, innerHeight * .8 / H))) : 3;
  mm.width = W * k; mm.height = H * k; mmSize = ''; mmLast = 0;
}
function setMap(on) {
  if (!W || on === mmBig) return;
  mmBig = on; placeWheel(); mm.classList.toggle('big', on); $('mmveil').style.display = on ? 'block' : 'none'; $('mmcap').style.display = on ? 'block' : 'none';
  sizeMinimap();
}
const toggleMap = () => setMap(!mmBig);
mm.addEventListener('click', (e) => {
  if (TOUCH && T.pin && W) { const r = mm.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; if (fx >= 0 && fy >= 0 && fx <= 1 && fy <= 1) { wheelSel = -1; sendPin(fx * W * TILE, fy * H * TILE); setPin(false); } return; }
  toggleMap();
}); $('mmveil').addEventListener('click', () => setMap(false));
addEventListener('resize', () => { if (mmBig && W) sizeMinimap(); if (mmBig) placeWheel(); });
function drawMinimap(now) {
  if (now - mmLast < 66) return; // ~15 Hz is plenty for a minimap
  mmLast = now;
  const s = mm.width / W, big = mmBig;
  mctx.clearRect(0, 0, mm.width, mm.height);
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(mmT, 0, 0, W * 3, H * 3, 0, 0, mm.width, mm.height);
  const nm = big ? new Map(roster.map((r) => [r[0], r[1]])) : null;
  if (stairs && stairsSeen) { const q = big ? s * .55 : 3; mctx.fillStyle = stairs.open ? '#ffd34d' : '#ff6b6b'; mctx.fillRect((stairs.x / TILE) * s - q, (stairs.y / TILE) * s - q, q * 2, q * 2); if (big) { mctx.fillStyle = '#fff'; mctx.font = '700 12px system-ui'; mctx.fillText('Stairs', (stairs.x / TILE) * s + q + 3, (stairs.y / TILE) * s + 4); } }
  if (skFlo) drawSkMini(s, big);
  if (xroads) for (const [, nm2, pal, , px, py] of xroads) { const q = big ? s * .6 : 3.5; mctx.fillStyle = rgb(PALS[pal].wl, 2.4); mctx.fillRect((px / TILE) * s - q, (py / TILE) * s - q, q * 2, q * 2); if (big) { mctx.fillStyle = '#fff'; mctx.font = '700 12px system-ui'; mctx.fillText(nm2, (px / TILE) * s + q + 3, (py / TILE) * s + 4); } }
  if (shopPos) { // the shop: a "$" badge once its tile has been seen (gold = open, red = hostile, grey = ransacked)
    const si = Math.floor(shopPos[1] / TILE) * W + Math.floor(shopPos[0] / TILE);
    if (seen[si]) {
      const sx = (shopPos[0] / TILE) * s, sy = (shopPos[1] / TILE) * s, q = big ? s * .8 : 6;
      mctx.fillStyle = shopState === 2 ? '#7a7f95' : shopState ? '#ff6b6b' : '#ffd34d'; mctx.strokeStyle = '#12131f'; mctx.lineWidth = 1;
      mctx.beginPath(); mctx.arc(sx, sy, q, 0, 6.283); mctx.fill(); mctx.stroke();
      mctx.fillStyle = '#12131f'; mctx.font = `800 ${Math.round(q * 1.6)}px system-ui`; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('$', sx, sy + .5);
      mctx.textAlign = 'start'; mctx.textBaseline = 'alphabetic';
    }
  }
  for (const [sx0, sy0] of shrines) { // shrines: a teal diamond once the niche has been seen
    if (!seen[Math.floor(sy0 / TILE) * W + Math.floor(sx0 / TILE)]) continue;
    const sx = (sx0 / TILE) * s, sy = (sy0 / TILE) * s, q = big ? s * .85 : 5;
    mctx.fillStyle = '#7fe0ff'; mctx.strokeStyle = '#12131f'; mctx.lineWidth = 1;
    mctx.beginPath(); mctx.moveTo(sx, sy - q); mctx.lineTo(sx + q, sy); mctx.lineTo(sx, sy + q); mctx.lineTo(sx - q, sy); mctx.closePath(); mctx.fill(); mctx.stroke();
  }
  for (const z of puzDefs) { // puzzles: a violet diamond once seen (faded when solved)
    const [px0, py0] = pzAnchor(z); if (!pzSeen(px0, py0)) continue;
    const st = pzSt.get(z.i), px = (px0 / TILE) * s, py = (py0 / TILE) * s, q = big ? s * .85 : 5;
    mctx.globalAlpha = st && st[0] === 2 ? .35 : 1; mctx.fillStyle = PZ_COL[z.k] || '#c69bff'; mctx.strokeStyle = '#12131f'; mctx.lineWidth = 1;
    mctx.beginPath(); mctx.moveTo(px, py - q); mctx.lineTo(px + q, py); mctx.lineTo(px, py + q); mctx.lineTo(px - q, py); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.globalAlpha = 1;
  }
  for (const g of goalDefs) { // room goals: a diamond in the goal's colour once seen (faded when done); shards show where they lie
    const st = glSt.get(g.i), done = st && st[0] === 2, pts = g.k === 'shards' ? (g.s || []).filter((_, i) => !(st && (st[3] & (1 << i)))) : g.k === 'bounty' ? [] : [[g.x, g.y]];
    for (const [gx, gy] of pts) {
      if (!pzSeen(gx, gy)) continue;
      const px = (gx / TILE) * s, py = (gy / TILE) * s, q = big ? s * .85 : 5;
      mctx.globalAlpha = done ? .35 : 1; mctx.fillStyle = GOAL_COL[g.k]; mctx.strokeStyle = '#12131f'; mctx.lineWidth = 1;
      mctx.beginPath(); mctx.moveTo(px, py - q); mctx.lineTo(px + q, py); mctx.lineTo(px, py + q); mctx.lineTo(px - q, py); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.globalAlpha = 1;
    }
  }
  if (pings.size && Math.sin(now / 260) > -.3) { const q = big ? s * .8 : 5; mctx.fillStyle = '#ffd34d'; for (const i of pings) mctx.fillRect((i % W) * s + s / 2 - q / 2, ((i / W) | 0) * s + s / 2 - q / 2, q, q); }
  mctx.fillStyle = '#ff4d4d';
  const eq = big ? Math.max(4, s * .45) : 3;
  for (const e of enemies.values()) mctx.fillRect((e.x / TILE) * s - eq / 2, (e.y / TILE) * s - eq / 2, eq, eq);
  for (const e of enemies.values()) if (e.mk > 0) { const em = EMOTES[e.mke] || EMOTES[1]; mctx.strokeStyle = em[2]; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc((e.x / TILE) * s, (e.y / TILE) * s, eq + 2, 0, 6.283); mctx.stroke(); }
  for (const [uid, pid, e, x, y] of pins) { // map pins: the emote's icon, with its name and owner on the big map
    const em = EMOTES[e]; if (!em) continue;
    const pr = big ? s * .95 : 5.5, bx = (x / TILE) * s, by = (y / TILE) * s, age = (now - (pinBorn.get(uid) || 0)) / 1000;
    if (age < 2.4) { mctx.strokeStyle = em[2]; mctx.lineWidth = 2; mctx.globalAlpha = 1 - age / 2.4; mctx.beginPath(); mctx.arc(bx, by, pr + age * (big ? s * 2 : 8), 0, 6.283); mctx.stroke(); mctx.globalAlpha = 1; }
    drawPinBadge(mctx, bx, by, pr, em, Math.round(pr * (em[1].length > 1 ? 1.0 : 1.3)));
    if (big) { mctx.font = '700 12px system-ui'; mctx.textAlign = 'start'; mctx.lineWidth = 3; mctx.strokeStyle = 'rgba(0,0,0,.85)'; const t = `${em[0]} (${nm.get(pid) || ''})`; mctx.strokeText(t, bx + pr + 4, by + 4); mctx.fillStyle = '#fff'; mctx.fillText(t, bx + pr + 4, by + 4); }
  }
  mctx.fillStyle = '#ff4d4d';
  for (const [id, p] of players) {
    if (p.state === 2 || p.state === 4) continue;
    const r = big ? s * (id === myId ? .5 : .42) : (id === myId ? 3 : 2.2);
    mctx.fillStyle = CLS[p.cls].col; mctx.beginPath(); mctx.arc((p.x / TILE) * s, (p.y / TILE) * s, r, 0, 6.283); mctx.fill();
    if (id === myId) { mctx.strokeStyle = '#fff'; mctx.lineWidth = big ? 2 : 1; mctx.stroke(); }
    if (big) { mctx.font = '700 12px system-ui'; mctx.lineWidth = 3; mctx.strokeStyle = 'rgba(0,0,0,.85)'; const t = nm.get(id) || '', tx = (p.x / TILE) * s + r + 3, ty = (p.y / TILE) * s + 4; mctx.strokeText(t, tx, ty); mctx.fillStyle = '#fff'; mctx.fillText(t, tx, ty); }
  }
  const px = mmBig ? mm.width : Math.min(W * (TOUCH ? 2 : 3), TOUCH ? 104 : 190), sz = px + 'x' + (px * H / W);
  if (sz !== mmSize) { mmSize = sz; mm.style.width = px + 'px'; mm.style.height = (px * H / W) + 'px'; }
}

// DOM writes are skipped unless the value changed: this used to dirty ~12 elements (and re-layout) every frame
