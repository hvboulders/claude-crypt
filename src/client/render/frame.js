// Main game render loop: camera, world, hazards, entities, effects and overlays.
// ---------- render ----------
let last = performance.now(), partyT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!joined || !grid) return;
  const dpr = devicePixelRatio || 1;
  const k = 1 - Math.exp(-dt * 25);
  for (const p of players.values()) {
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.a += angDiff(p.ta, p.a) * k;
  }
  for (const v of gview.values()) { v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; } // gadgets glide too (a big jump, like a blink to its builder, snaps)
  for (const e of enemies.values()) {
    e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.a += angDiff(e.ta, e.a) * k;
  }
  const me = players.get(myId);
  let follow = me && me.state < 2 ? me : null;
  if (!follow) for (const p of players.values()) if (p.state === 0) { follow = p; break; }
  if (follow) { cam.x = follow.x; cam.y = follow.y; }
  updateFog();
  if (stairs && seen[Math.floor(stairs.y / TILE) * W + Math.floor(stairs.x / TILE)]) stairsSeen = true;

  const scale = Math.min(innerWidth, innerHeight) / VIEW_DIV;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
  shake = Math.max(0, shake - dt * 22);
  const shx = shake ? (Math.random() - .5) * shake : 0, shy = shake ? (Math.random() - .5) * shake : 0;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (innerWidth / 2 - cam.x * scale + shx), dpr * (innerHeight / 2 - cam.y * scale + shy));

  ensureAtlas();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
  const hx = Math.ceil(innerWidth / scale / 2 / TILE) + 1, hy = Math.ceil(innerHeight / scale / 2 / TILE) + 1;
  const cx0 = Math.floor(cam.x / TILE), cy0 = Math.floor(cam.y / TILE);
  drawTerrain(cx0, cy0, hx, hy);
  const nearT = torches.filter((t) => Math.abs(t.tx - cx0) < hx + 6 && Math.abs(t.ty - cy0) < hy + 6);
  for (const t of nearT) { const ti = t.ty * W + t.tx; if (seen[ti]) drawTorch(t, now, 1); }

  drawPortals(now);
  // stairs
  if (stairs && stairsSeen) {
    const sx = stairs.x, sy = stairs.y, op = stairs.open;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = op ? '#6f6035' : '#4a2c2c'; ctx.fillRect(-16, -16, 32, 32);
    ctx.fillStyle = op ? '#a8924a' : '#6e4040'; ctx.fillRect(-16, -16, 32, 3); ctx.fillRect(-16, -16, 3, 32);
    const pit = ctx.createLinearGradient(0, -13, 0, 13); pit.addColorStop(0, '#1d1f33'); pit.addColorStop(1, '#030409');
    ctx.fillStyle = pit; ctx.fillRect(-13, -13, 26, 26);
    for (let i = 0; i < 5; i++) {
      const wd = 26 - i * 4, y = -13 + i * 5, a = .95 - i * .17;
      ctx.fillStyle = op ? `rgba(236,208,120,${a})` : `rgba(150,110,110,${a * .8})`; ctx.fillRect(-wd / 2, y, wd, 3);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-wd / 2, y + 3, wd, 2);
    }
    if (op) {
      ctx.strokeStyle = `rgba(255,214,90,${.5 + .3 * Math.sin(now / 300)})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 21 + Math.sin(now / 300) * 1.5, 0, 6.283); ctx.stroke();
    } else {
      ctx.strokeStyle = '#2a2a36'; ctx.lineWidth = 2;
      ctx.beginPath(); for (const x of [-8, -3, 3, 8]) { ctx.moveTo(x, -13); ctx.lineTo(x, 13); } ctx.moveTo(-13, -4); ctx.lineTo(13, -4); ctx.moveTo(-13, 5); ctx.lineTo(13, 5); ctx.stroke();
      ctx.fillStyle = '#8a8fa8'; ctx.fillRect(-4, -4, 8, 8); ctx.fillStyle = '#3a3d52'; ctx.fillRect(-1, -1.5, 2, 4);
    }
    ctx.restore();
  }

  for (const [sx, sy] of shrines) { // a slow rise of motes from the basin
    if (!seen[Math.floor(sy / TILE) * W + Math.floor(sx / TILE)]) continue;
    for (let k = 0; k < 3; k++) {
      const u = ((now / 1800) + k / 3 + sx * .013) % 1; ctx.globalAlpha = (1 - u) * .8; ctx.fillStyle = '#aef0ff';
      ctx.beginPath(); ctx.arc(sx + Math.sin(u * 9 + k * 2) * 6, sy - 4 - u * 22, 1.6, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  drawPuzzles(now);
  drawGoals(now);
  if (skFlo) drawSkWorld(now);
  drawTouchAim();
  // shopkeeper
  const nearShop = !myTeam && shopDist() < SHOP_OPEN;
  if (shopPos) {
    const sti = Math.floor(shopPos[1] / TILE) * W + Math.floor(shopPos[0] / TILE);
    if (seen[sti]) { ctx.save(); drawShopStall(now); ctx.restore(); }
  }
  const nearShr = !myTeam && shrDist() < SHOP_OPEN;
  const hintShop = nearShop && !shopOpen && !shrOpen && !phase && !shopState, hintShr = !hintShop && nearShr && !shopOpen && !shrOpen && !phase;
  setCss('shopHint', 'display', (hintShop || hintShr) ? 'block' : 'none');
  if (hintShop || hintShr) setText('shopHintTxt', hintShr ? 'pray at the Stone Shrine' : 'open the shop');
  if (shopOpen && (shopDist() > SHOP_KEEP || phase || shopState)) closeShop();
  if (shrOpen && (shrDist() > SHOP_KEEP || phase)) closeShrine();
  if (shrNoteT > 0) { shrNoteT -= dt; if (shrNoteT <= 0) { shrNote = ''; if (shrOpen) renderShrine(); } }
  if (ckOpen && (phase || !me || me.state !== 0)) closeChecks();
  if (giveOpen) { if (phase || !me || me.state !== 0 || shopOpen || shrOpen || ckOpen) closeGive(); else { giveT -= dt; if (giveT <= 0) { giveT = .25; renderGive(); } } }
  if (shopNoteT > 0) { shopNoteT -= dt; if (shopNoteT <= 0) { shopNote = ''; if (shopOpen) renderShop(); } }

  // lights (additive sprites), then the fog (black over unseen, dim over remembered); the party, enemies and loot are drawn on top of the fog
  if (hazards.length) drawHazardsFloor(now);
  { const vw = innerWidth / scale / 2 + 150, vh = innerHeight / scale / 2 + 150; drawLights(now, nearT, cam.x - vw, cam.y - vh, cam.x + vw, cam.y + vh); }
  drawFog(cx0, cy0, hx, hy);
  if (hazards.length) drawHazardsGlow(now);
  if (pings.size) { // Insight found this crack: it really hides a room
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const i of pings) {
      if (!seen[i]) continue;
      const px = ((i % W) + .5) * TILE, py = (((i / W) | 0) + .5) * TILE;
      ctx.globalAlpha = .4 + .35 * Math.sin(now / 260); ctx.drawImage(lightSprite(40, '255,205,90'), px - 40, py - 40, 80, 80);
    }
    ctx.restore();
  }

  drawSanct(now);
  // fire pools (on the floor, under everything that stands in them)
  if (pools.length) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, u] of pools) {
      const fade = Math.min(1, u * 4);
      ctx.globalAlpha = (.55 + .12 * Math.sin(now / 90 + x)) * fade; ctx.drawImage(lightSprite(POOL_R, '255,100,20'), x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1);
      ctx.globalAlpha = .5 * fade; ctx.drawImage(lightSprite(POOL_R, '255,200,90'), x - r * .5, y - r * .5, r, r);
    }
    ctx.restore();
    for (const [x, y, r, u] of pools) { // flames licking up from the pool
      const fade = Math.min(1, u * 4);
      for (let i = 0; i < 11; i++) {
        const an = i * 2.4 + x, rad = r * (.15 + .75 * ((i * .37) % 1)), ph = (now / 420 + i * .31) % 1, fx0 = x + Math.cos(an) * rad, fy0 = y + Math.sin(an) * rad * .8, h = (6 + 7 * ((i * .53) % 1)) * (1 - ph * .6) * fade;
        ctx.globalAlpha = (1 - ph) * .9 * fade; ctx.fillStyle = i % 3 ? '#ff8a2a' : '#ffd36a';
        ctx.beginPath(); ctx.moveTo(fx0 - 3, fy0); ctx.quadraticCurveTo(fx0 - 1 + Math.sin(now / 80 + i) * 2, fy0 - h * .6, fx0 + Math.sin(now / 70 + i) * 1.5, fy0 - h); ctx.quadraticCurveTo(fx0 + 1, fy0 - h * .5, fx0 + 3, fy0); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // loot
  for (const [kind, x, y, rv] of loot) {
    const bob = Math.sin(now / 250 + x) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 6, 4, 1.8, 0, 0, 6.283); ctx.fill();
    if (kind === 0) {
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x, y + bob, 4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#a07a10'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x - 2, y + bob - 2, 1.5, 2.5);
    } else if (kind === 1) { ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(x, y + bob + 1, 5, 0, 6.283); ctx.fill(); ctx.fillStyle = '#c9c9d8'; ctx.fillRect(x - 2, y + bob - 8, 4, 4); }
    else if (kind === 2) { // bomb pickup
      ctx.fillStyle = '#2a2b36'; ctx.strokeStyle = '#ffb15a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y + bob + 1, 5, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#caa86a'; ctx.beginPath(); ctx.moveTo(x + 1, y + bob - 4); ctx.quadraticCurveTo(x + 4, y + bob - 7, x + 6, y + bob - 5); ctx.stroke();
      ctx.fillStyle = Math.sin(now / 80 + x) > 0 ? '#ffd34d' : '#ff7a1a'; ctx.fillRect(x + 5, y + bob - 7, 2.5, 2.5);
    } else if (kind === 4) { // stocked potion: a stoppered pink bottle
      ctx.fillStyle = '#c96a8e'; ctx.strokeStyle = '#4a1b2e'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y + bob + 1.5, 5, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8d6a8'; ctx.fillRect(x - 1.8, y + bob - 7.5, 3.6, 4); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(x - 3, y + bob - .5, 1.6, 2.6);
    } else if (kind === 5) drawScrap(x, y, rv | 0, now); // scrap (Artificer parts)
    else { // relic: a stone pedestal with the relic's glyph floating above it in its own colour
      const RD = RELIC_DEF[RELIC_ORDER[rv]], col = RD ? RD.c : '#5be3b0'; // no relic: a free shop upgrade orb
      ctx.fillStyle = '#3a3d52'; ctx.fillRect(x - 8, y + 1, 16, 5); ctx.fillStyle = '#555972'; ctx.fillRect(x - 6, y - 3, 12, 5);
      ctx.save(); ctx.translate(x, y - 12 + Math.sin(now / 300 + x) * 2);
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-2.5, -3, 3, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#12131f'; ctx.font = '800 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(RD ? RD.ic : '+', 0, 0.5); ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }


  for (const [x, y, u] of flasks) { // a molotov in flight: it arcs over the floor, spinning, with a burning rag
    const h = Math.sin(u * Math.PI) * 34;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 5, 2.2, 0, 0, 6.283); ctx.fill();
    ctx.save(); ctx.translate(x, y - h); ctx.rotate(now / 70);
    ctx.fillStyle = '#6fa86b'; ctx.beginPath(); ctx.roundRect(-3.5, -2.5, 7, 9, 2); ctx.fill(); ctx.fillStyle = '#4c7a49'; ctx.fillRect(-1.6, -6, 3.2, 4);
    ctx.fillStyle = Math.sin(now / 50) > 0 ? '#ffd36a' : '#ff7a1a'; ctx.beginPath(); ctx.arc(0, -8, 2.6, 0, 6.283); ctx.fill(); ctx.restore();
    if (Math.random() < .6) particles.push({ x, y: y - h - 6, vx: (Math.random() - .5) * 20, vy: -15 - Math.random() * 20, life: .3, max: .3, col: '#ff9a3a' });
  }
  // arrows (positions extrapolated between 30 Hz server updates)
  const aAge = Math.min(0.08, (now - arrowsT) / 1000);
  ctx.lineCap = 'round';
  for (const [x0, y0, a, bolt] of arrows) {
    const asp = bolt === 8 ? 660 : bolt === 6 ? 330 : bolt === 2 ? 300 : bolt === 3 ? 540 : bolt === 4 ? 360 : bolt === 5 ? 520 : 440, x = x0 + Math.cos(a) * asp * aAge, y = y0 + Math.sin(a) * asp * aAge;
    if (bolt === 6) { // a Bard's note: a glowing pink quaver with a trail
      ctx.strokeStyle = 'rgba(255,143,208,.35)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 12, y - Math.sin(a) * 12); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#ff8fd0'; ctx.font = '800 15px system-ui'; ctx.textAlign = 'center'; ctx.fillText(Math.floor(now / 120 + x0) % 2 ? '♪' : '♫', x, y + 5);
      continue;
    }
    if (bolt === 8) { // a drawn arrow: a long glowing shaft with a bright head
      ctx.strokeStyle = 'rgba(155,233,255,.35)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 30, y - Math.sin(a) * 30); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 16, y - Math.sin(a) * 16); ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); ctx.lineTo(x + Math.cos(a + 2.5) * 5, y + Math.sin(a + 2.5) * 5); ctx.lineTo(x + Math.cos(a - 2.5) * 5, y + Math.sin(a - 2.5) * 5); ctx.closePath(); ctx.fill();
      continue;
    }
    if (bolt === 9) { // a Saboteur's knife
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#dfe6d4'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-3, -2.4); ctx.lineTo(-3, 2.4); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5a6a3a'; ctx.fillRect(-8, -1.3, 5, 2.6); ctx.restore();
      ctx.strokeStyle = 'rgba(207,238,192,.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); ctx.lineTo(x, y); ctx.stroke();
      continue;
    }
    if (bolt === 10) { // a Hexer's bolt
      ctx.fillStyle = 'rgba(176,106,214,.35)'; ctx.beginPath(); ctx.arc(x, y, 10, 0, 6.283); ctx.fill(); ctx.fillStyle = '#b06ad6'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.283); ctx.fill(); ctx.fillStyle = '#f0dcff'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.283); ctx.fill();
      if (Math.random() < .4) particles.push({ x, y, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, life: .3, max: .3, col: '#d6a8f5' });
      continue;
    }
    if (bolt === 7) { // a Sentry's bolt: a short bright tracer
      ctx.strokeStyle = 'rgba(255,211,77,.5)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 8, y - Math.sin(a) * 8); ctx.lineTo(x, y); ctx.stroke();
      continue;
    }
    if (bolt === 3) { // thrown dagger: a spinning blade
      ctx.save(); ctx.translate(x, y); ctx.rotate(now / 45);
      ctx.fillStyle = '#e8e8f2'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-2, -2.6); ctx.lineTo(-2, 2.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a2a'; ctx.fillRect(-7, -1.4, 5, 2.8); ctx.restore();
      ctx.strokeStyle = 'rgba(200,230,200,.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 16, y - Math.sin(a) * 16); ctx.lineTo(x, y); ctx.stroke();
      continue;
    }
    if (bolt === 4) { // holy bolt: a warm white orb with a golden halo and sparks
      const fl = 1 + .12 * Math.sin(now / 60 + x0);
      ctx.fillStyle = 'rgba(255,226,122,.3)'; ctx.beginPath(); ctx.arc(x, y, 12 * fl, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(x, y, 6 * fl, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,200,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
      if (Math.random() < .5) particles.push({ x, y, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: .3, max: .3, col: '#fff3b0' });
      continue;
    }
    if (bolt === 5) { // icicle: a thin cyan shard
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = 'rgba(155,233,255,.35)'; ctx.beginPath(); ctx.ellipse(-2, 0, 11, 4, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#cdf4ff'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -2.4); ctx.lineTo(-3, 0); ctx.lineTo(-5, 2.4); ctx.closePath(); ctx.fill(); ctx.restore();
      continue;
    }
    if (bolt === 2) { // fireball: a flickering orange core with a flame tail
      const fl = 1 + .15 * Math.sin(now / 45 + x0);
      ctx.strokeStyle = 'rgba(255,120,30,.45)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 22, y - Math.sin(a) * 22); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,30,.28)'; ctx.beginPath(); ctx.arc(x, y, 13 * fl, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(x, y, 7 * fl, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 3.4, 0, 6.283); ctx.fill();
      if (Math.random() < .6) particles.push({ x: x - Math.cos(a) * 8, y: y - Math.sin(a) * 8, vx: (Math.random() - .5) * 30, vy: -10 - Math.random() * 20, life: .3, max: .3, col: Math.random() < .5 ? '#ff7a2a' : '#ffd36a' });
      continue;
    }
    if (bolt) { // arcane bolt: a glowing violet orb with a short tail
      ctx.strokeStyle = 'rgba(183,140,255,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#b78cff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#f3e8ff'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 2.2, 0, 6.283); ctx.fill();
      continue;
    }
    ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 12, y - Math.sin(a) * 12); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#f0f0f8'; ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); ctx.lineTo(x + Math.cos(a + 2.5) * 4, y + Math.sin(a + 2.5) * 4); ctx.lineTo(x + Math.cos(a - 2.5) * 4, y + Math.sin(a - 2.5) * 4);
    ctx.closePath(); ctx.fill();
  }

  // enemy projectiles: archer arrows (kind 0) and cultist orbs (kind 1)
  const sAge = Math.min(0.08, (now - eshotsT) / 1000);
  for (const [x0, y0, a, kind] of eshots) {
    const sp = [250, 115, 270, 110, 250][kind] || 250, x = x0 + Math.cos(a) * sp * sAge, y = y0 + Math.sin(a) * sp * sAge;
    if (kind === 2) { // a thrown coin
      const sq = Math.abs(Math.cos(now / 60 + x0 * .3)) * 4.6 + 1;
      ctx.strokeStyle = 'rgba(255,211,77,.3)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 11, y - Math.sin(a) * 11); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(x, y, sq, 5.2, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#a07a10'; ctx.lineWidth = 1.2; ctx.stroke();
      continue;
    }
    if (kind === 3) { // a glob of slime
      ctx.fillStyle = 'rgba(110,230,90,.3)'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#6ee05a'; ctx.beginPath(); ctx.ellipse(x, y, 6.2, 5.2, a, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1f6a2a'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(x - 1.6, y - 1.8, 1.5, 0, 6.283); ctx.fill();
      continue;
    }
    if (kind === 4) { // the Lich's fast bolt
      ctx.strokeStyle = 'rgba(120,200,255,.4)'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 18, y - Math.sin(a) * 18); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = '#eaf6ff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 10, y - Math.sin(a) * 10); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#8fd0ff'; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 6.283); ctx.fill();
      continue;
    }
    if (kind === 1) {
      ctx.strokeStyle = 'rgba(190,80,255,.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 12, y - Math.sin(a) * 12); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = `rgba(190,80,255,${.3 + .1 * Math.sin(now / 60)})`; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#c05bff'; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff0ff'; ctx.beginPath(); ctx.arc(x - 1.2, y - 1.2, 2.2, 0, 6.283); ctx.fill();
      continue;
    }
    ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 13, y - Math.sin(a) * 13); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#ff7a4a'; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); ctx.lineTo(x + Math.cos(a + 2.5) * 4, y + Math.sin(a + 2.5) * 4); ctx.lineTo(x + Math.cos(a - 2.5) * 4, y + Math.sin(a - 2.5) * 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9c0a8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 13, y - Math.sin(a) * 13); ctx.lineTo(x - Math.cos(a - .5) * 16, y - Math.sin(a - .5) * 16); ctx.moveTo(x - Math.cos(a) * 13, y - Math.sin(a) * 13); ctx.lineTo(x - Math.cos(a + .5) * 16, y - Math.sin(a + .5) * 16); ctx.stroke();
  }

  // boss ground attacks: a red/green/orange zone that fills as it charges; rush lanes are drawn as a strip along the path
  for (const [tx, ty, tr, tf, tc, ta, tl, tw] of tele) {
    const rgb = tc === 1 ? '120,230,90' : tc === 2 ? '255,170,60' : '255,70,60';
    if (tl) {
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(ta); ctx.fillStyle = `rgba(${rgb},${.07 + .17 * tf})`; ctx.fillRect(0, -tw / 2, tl, tw); ctx.strokeStyle = `rgba(${rgb},${.3 + .6 * tf})`; ctx.lineWidth = 1.5; ctx.strokeRect(0, -tw / 2, tl, tw);
      ctx.fillStyle = `rgba(${rgb},${.25 + .5 * tf})`; for (let i = 1; i <= 3; i++) { const cx = tl * i / 4; ctx.beginPath(); ctx.moveTo(cx + 8, 0); ctx.lineTo(cx - 5, -7); ctx.lineTo(cx - 5, 7); ctx.fill(); } ctx.restore();
      continue;
    }
    ctx.fillStyle = `rgba(${rgb},${.08 + .14 * tf})`; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, 6.283); ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},${.55 + .35 * tf})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, 6.283); ctx.stroke();
    ctx.fillStyle = `rgba(${rgb},${.18 + .3 * tf})`; ctx.beginPath(); ctx.arc(tx, ty, tr * tf, 0, 6.283); ctx.fill();
  }

  // enemies (sorted so lower ones overlap higher ones)
  ctx.textAlign = 'center';
  const elist = [...enemies.values()].sort((a, b) => a.y - b.y);
  for (const e of elist) {
    const info = ET[e.type] || ['?', 9, 24], r = info[1], reach = info[2];
    if (e.wf > 0) { // wind-up warning, by attack kind: 0 melee/blast ring, 1 aim line, 2 charge lane, 3 summoning circle (drawn on the necromancer itself)
      const tele = info[3] || 0, len = info[4] || 0;
      if (tele === 0) {
        ctx.fillStyle = `rgba(255,40,40,${0.10 + 0.1 * e.wf})`; ctx.beginPath(); ctx.arc(e.x, e.y, reach, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(255,80,80,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, reach * e.wf, 0, 6.283); ctx.stroke();
      } else if (tele === 1) {
        ctx.strokeStyle = e.type === 7 ? `rgba(200,90,255,${.2 + .6 * e.wf})` : `rgba(255,210,80,${.2 + .6 * e.wf})`; ctx.lineWidth = 1.5 + e.wf * 2; ctx.setLineDash([7, 6]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.a) * Math.min(len, 300), e.y + Math.sin(e.a) * Math.min(len, 300)); ctx.stroke(); ctx.setLineDash([]);
      } else if (tele === 2) {
        ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.a);
        ctx.fillStyle = `rgba(255,70,50,${.07 + .16 * e.wf})`; ctx.fillRect(0, -r, len, r * 2);
        ctx.strokeStyle = `rgba(255,110,80,${.3 + .6 * e.wf})`; ctx.lineWidth = 1.5; ctx.strokeRect(0, -r, len, r * 2);
        ctx.fillStyle = `rgba(255,110,80,${.25 + .5 * e.wf})`; for (let i = 1; i <= 3; i++) { const cx = len * i / 4; ctx.beginPath(); ctx.moveTo(cx + 8, 0); ctx.lineTo(cx - 5, -7); ctx.lineTo(cx - 5, 7); ctx.fill(); }
        ctx.restore();
      }
    }
    e.hit = Math.max(0, (e.hit || 0) - dt);
    const f = e.hit > 0 ? Math.min(1, e.hit / .1) * .8 : 0, fly = e.type === 2 || e.type === 24;
    ctx.fillStyle = fly ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.38)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + r * (fly ? 1.5 : .8), r * (fly ? .8 : .95), r * (fly ? .3 : .42), 0, 0, 6.283); ctx.fill();
    ctx.save(); ctx.translate(e.x, e.y); ctx.globalAlpha = e.aw ? 1 : .85;
    (ENEMY_DRAW[e.type] || drawSlime)(e, r, now, f);
    if (e.fz) { // frozen by a Frost Nova: an icy shell
      ctx.globalAlpha = .55; ctx.fillStyle = '#9be9ff'; ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, 6.283); ctx.fill();
      ctx.globalAlpha = .9; ctx.strokeStyle = '#e6faff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * .5, -r * .6); ctx.lineTo(r * .1, -r * .1); ctx.lineTo(r * .5, -r * .7); ctx.stroke();
    }
    ctx.restore();
    if (e.pn === 2) drawSkewered(e, r, now); else if (e.pn) drawPinned(e, r, now);
    if (e.ld) { // the Ranger's arrows stuck in the body
      ctx.globalAlpha = 1; ctx.lineCap = 'round';
      for (let i = 0; i < e.ld; i++) {
        const an = 1.2 + i * 2.2 + (e.id || 0) * .7, c = Math.cos(an), sn = Math.sin(an);
        ctx.strokeStyle = '#9a7a4a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(e.x + c * r * .45, e.y + sn * r * .45 - r * .2); ctx.lineTo(e.x + c * (r + 9), e.y + sn * (r + 9) - r * .2); ctx.stroke();
        ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(e.x + c * (r + 6), e.y + sn * (r + 6) - r * .2); ctx.lineTo(e.x + c * (r + 10), e.y + sn * (r + 10) - r * .2); ctx.stroke();
      }
    }
    if (e.bn) { // burning: little flames licking up from the body
      for (let i = 0; i < 4; i++) {
        const ph = (now / 380 + i * .25 + e.x * .01) % 1, fx0 = e.x + (i - 1.5) * r * .5 + Math.sin(now / 90 + i) * 1.5, fy0 = e.y + r * .2 - ph * r * 1.3, fs = (1 - ph) * (3 + r * .18);
        ctx.globalAlpha = .85 * (1 - ph); ctx.fillStyle = i % 2 ? '#ffb13a' : '#ff6a2a'; ctx.beginPath(); ctx.arc(fx0, fy0, Math.max(1, fs), 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (e.sx === 1) { // stunned (a Boar that ran into a wall): little stars circling its head
      ctx.fillStyle = '#ffe27a'; for (let i = 0; i < 3; i++) { const a = now / 180 + i * 2.094, sx = e.x + Math.cos(a) * r * .8, sy = e.y - r * 1.15 + Math.sin(a) * r * .28; ctx.beginPath(); for (let k = 0; k < 5; k++) { const aa = -1.57 + k * 1.257, a2 = aa + .628; ctx.lineTo(sx + Math.cos(aa) * 3.2, sy + Math.sin(aa) * 3.2); ctx.lineTo(sx + Math.cos(a2) * 1.4, sy + Math.sin(a2) * 1.4); } ctx.fill(); }
    }
    const top = r * (ENEMY_TOP[e.type] || 1.1), by = e.y - top - 5;
    if (e.hp < e.mh && e.sx !== 3) {
      const w = Math.max(20, r * 2.2);
      ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(e.x - w / 2 - 1, by - 1, w + 2, 6);
      ctx.fillStyle = '#e04848'; ctx.fillRect(e.x - w / 2, by, w * e.hp / e.mh, 4);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(e.x - w / 2, by, w * e.hp / e.mh, 1.5);
    }
    if (BOSS_COL[e.type]) {
      const nm = (ET[e.type] || ['?'])[0].toUpperCase();
      ctx.font = '800 11px system-ui'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(nm, e.x, by - 5);
      ctx.fillStyle = BOSS_COL[e.type]; ctx.fillText(nm, e.x, by - 5);
    }
    if (e.mk > 0) { // a focus mark: a turning reticle that runs down with the timer, and the emote badge floating above
      const em = EMOTES[e.mke] || EMOTES[1], rr = r + 9, spin = now / 900;
      ctx.save(); ctx.translate(e.x, e.y); ctx.lineCap = 'round'; ctx.strokeStyle = em[2];
      ctx.globalAlpha = .35; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, rr, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = .95; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, rr, spin, spin + 6.283 * Math.min(1, e.mk)); ctx.stroke();
      ctx.lineWidth = 2; for (let k = 0; k < 4; k++) { const a = spin * -1.4 + k * 1.5708, c = Math.cos(a), sn = Math.sin(a); ctx.beginPath(); ctx.moveTo(c * (rr + 3), sn * (rr + 3)); ctx.lineTo(c * (rr + 9), sn * (rr + 9)); ctx.stroke(); }
      ctx.restore();
      drawPinBadge(ctx, e.x, by - (BOSS_COL[e.type] ? 24 : 12) + Math.sin(now / 260) * 1.5, 8, em, Math.round(8 * (em[1].length > 1 ? 1.0 : 1.3)));
    }
  }

  drawGadgets(now);
  drawDrags(now);

  drawRaidWorld(now);
  // players
  const nameOf = new Map(roster.map((r) => [r[0], r[1]]));
  ctx.font = '600 10px system-ui';
  for (const [id, p] of players) {
    const c = CLS[p.cls];
    if (p.state === 4) continue; // a raider waiting for a raid is only a spectator
    if (p.state === 2) {
      ctx.globalAlpha = .45; ctx.fillStyle = '#9a9ab0'; ctx.fillRect(p.x - 2, p.y - 9, 4, 18); ctx.fillRect(p.x - 7, p.y - 4, 14, 4); ctx.globalAlpha = 1;
      continue;
    }
    const tc = p.sk >= 0 && skFlo ? SK_COLS[p.sk] : null; // Skirmish: the team's colour
    if (tc && p.state <= 1) { ctx.save(); ctx.strokeStyle = tc; ctx.globalAlpha = .75; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, 15, 7, 0, 0, 6.283); ctx.stroke(); ctx.restore(); }
    if (p.state === 1) {
      ctx.globalAlpha = .6; ctx.fillStyle = c.col; ctx.beginPath(); ctx.ellipse(p.x, p.y + 3, 11, 6, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(255,80,80,${.5 + .4 * Math.sin(now / 150)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, 6.283); ctx.stroke();
      if (p.rev > 0) { ctx.strokeStyle = '#7dffa0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, 20, -1.57, -1.57 + 6.283 * p.rev); ctx.stroke(); }
      ctx.fillStyle = '#ff6b6b'; ctx.fillText(skFlo && skS ? 'DOWN ' + Math.ceil((skS.dn.find((q) => q[0] === id) || [0, 0, 0])[2]) + 's' : 'DOWN', p.x, p.y - 26);
      ctx.fillStyle = tc || '#fff'; ctx.fillText(nameOf.get(id) || '', p.x, p.y - 36);
      continue;
    }
    ctx.globalAlpha = p.st || (p.sfx & 256) ? .42 : 1; // hidden (Stealth, or in the Cutpurse's smoke)
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, 9, 4, 0, 0, 6.283); ctx.fill();
    const a = id === myId ? aimAngle() : p.a;
    ctx.lineCap = 'round';
    if (p.cls === CLS_BARD) drawLute(p, a, now, !!(p.bf & 16));
    else if (p.cls === 3) { // bow: a wooden arc with a taut string
      const bx = p.x + Math.cos(a) * 11, by = p.y + Math.sin(a) * 11;
      ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, 11, a - 1.15, a + 1.15); ctx.stroke();
      ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx + Math.cos(a - 1.15) * 11, by + Math.sin(a - 1.15) * 11); ctx.lineTo(bx + Math.cos(a + 1.15) * 11, by + Math.sin(a + 1.15) * 11); ctx.stroke();
    } else if (p.cls === CLS_ARTIFICER) drawWrench(p, a, now);
    else {
      ctx.strokeStyle = c.w[2]; ctx.lineWidth = c.w[1];
      ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8); ctx.lineTo(p.x + Math.cos(a) * (8 + c.w[0]), p.y + Math.sin(a) * (8 + c.w[0])); ctx.stroke();
    }
    if (p.cls === 2) { ctx.fillStyle = '#d9b86a'; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * 28, p.y + Math.sin(a) * 28, 5, 0, 6.283); ctx.fill(); }
    if (p.cls === 4) { // spear head
      const tx = p.x + Math.cos(a) * (8 + c.w[0]), ty = p.y + Math.sin(a) * (8 + c.w[0]);
      ctx.fillStyle = '#f2f6ff'; ctx.beginPath(); ctx.moveTo(tx + Math.cos(a) * 8, ty + Math.sin(a) * 8); ctx.lineTo(tx + Math.cos(a + 2.2) * 5, ty + Math.sin(a + 2.2) * 5); ctx.lineTo(tx + Math.cos(a - 2.2) * 5, ty + Math.sin(a - 2.2) * 5); ctx.closePath(); ctx.fill();
    }
    if (p.cls === CLS_HEXER) { // a curse orb on the tip of the staff
      const tx = p.x + Math.cos(a) * (8 + c.w[0] + 2), ty = p.y + Math.sin(a) * (8 + c.w[0] + 2);
      ctx.fillStyle = '#b06ad6'; ctx.beginPath(); ctx.arc(tx, ty, 4 + Math.sin(now / 160), 0, 6.283); ctx.fill();
      ctx.save(); ctx.globalAlpha *= .3; ctx.beginPath(); ctx.arc(tx, ty, 8, 0, 6.283); ctx.fill(); ctx.restore();
    }
    if (p.cls === CLS_BRIGAND) { ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * (8 + c.w[0]), p.y + Math.sin(a) * (8 + c.w[0]), 5, 0, 6.283); ctx.fill(); } // club head
    if (p.cls === 5) { // staff orb
      const tx = p.x + Math.cos(a) * (8 + c.w[0] + 3), ty = p.y + Math.sin(a) * (8 + c.w[0] + 3);
      const oc = ['#ff9a4a', '#bcd0ff', '#9be9ff'][p.elem | 0] || '#c9a6ff'; // the next element to be cast
      ctx.fillStyle = oc; ctx.beginPath(); ctx.arc(tx, ty, 4.5 + Math.sin(now / 200), 0, 6.283); ctx.fill();
      ctx.save(); ctx.globalAlpha *= .28; ctx.beginPath(); ctx.arc(tx, ty, 9, 0, 6.283); ctx.fill(); ctx.restore();
    }
    drawBuffAuras(p, now);
    ctx.fillStyle = c.col; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 6.283); ctx.fill();
    ctx.lineWidth = id === myId ? 2.5 : isRaider(p.cls) ? 2.2 : 1.5; ctx.strokeStyle = id === myId ? '#fff' : tc || (isRaider(p.cls) ? '#d6704a' : 'rgba(0,0,0,.6)'); ctx.stroke();
    drawStatus(p, now); ctx.fillStyle = '#fff';
    ctx.fillStyle = tc || '#fff'; ctx.fillText(nameOf.get(id) || (isRaider(p.cls) ? c.n : ''), p.x, p.y - 17);
    if (idleL.length && idleL.some((q) => q[0] === id)) { ctx.font = '12px system-ui'; ctx.fillText('\u{1F4A4}', p.x + 16, p.y - 24 + Math.sin(now / 500) * 2); ctx.font = '600 10px system-ui'; }
    if (p.hp < p.mh) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(p.x - 11, p.y + 12, 22, 3);
      ctx.fillStyle = hpCol(p.hp / p.mh); ctx.fillRect(p.x - 11, p.y + 12, 22 * p.hp / p.mh, 3);
    }
    drawBardExtras(p, now); drawShieldAndBow(p, now);
    ctx.globalAlpha = 1;
  }

  drawRaidHints(now);
  drawPrayerRings(now);
  drawBubbles(now);
  drawShouts(now);
  drawPins(now, scale);
  drawBombs(now); // above the players, so a bomb dropped at your feet stays visible

  // effects
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt; if (f.life <= 0) { fx.splice(i, 1); continue; }
    const t = f.life / f.max;
    if (f.type === 'swing') {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
      ctx.globalAlpha = t * .6; ctx.fillStyle = f.col;
      ctx.beginPath(); if (f.arc < 6) ctx.moveTo(0, 0); ctx.arc(0, 0, f.r, -f.arc / 2, f.arc / 2); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = t; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, f.r, -f.arc / 2, f.arc / 2); ctx.stroke();
      ctx.restore();
    } else if (f.type === 'bash') { // a shield shoved forward: a thick arc and a shockwave
      const u = 1 - t, rr = f.r * (.55 + .6 * u);
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
      ctx.globalAlpha = t; ctx.strokeStyle = '#ffb4a8'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, rr, -.75, .75); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, rr, -.75, .75); ctx.stroke();
      ctx.globalAlpha = t * .35; ctx.fillStyle = '#ffd7cf'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rr, -.75, .75); ctx.closePath(); ctx.fill(); ctx.restore();
    } else if (f.type === 'zap') {
      ctx.globalAlpha = t; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); f.line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = 'rgba(130,170,255,.55)'; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(200,220,255,.6)'; for (const [x, y] of f.nodes) { ctx.beginPath(); ctx.arc(x, y, 6 + 6 * t, 0, 6.283); ctx.fill(); }
    } else if (f.type === 'boom') { /* drawn with the lights */ } else {
      ctx.globalAlpha = t * (f.fill ? .5 : .8);
      if (f.fill) { ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
      else { ctx.strokeStyle = f.col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - t * .5), 0, 6.283); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt; if (q.life <= 0) { particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; ctx.globalAlpha = Math.min(1, q.life / (q.max || .3)); ctx.fillStyle = q.col; ctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.life -= dt; if (f.life <= 0) { floaters.splice(i, 1); continue; }
    f.y -= 28 * dt; ctx.globalAlpha = Math.min(1, f.life * 2.5);
    ctx.font = `800 ${f.big ? 16 : 12}px system-ui`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(f.txt, f.x, f.y);
    ctx.fillStyle = f.col; ctx.fillText(f.txt, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // vignette
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rad = VIS_T * TILE * scale;
  const vg = ctx.createRadialGradient(innerWidth / 2, innerHeight / 2, rad * .5, innerWidth / 2, innerHeight / 2, rad * 1.2);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, innerWidth, innerHeight);
  drawPinArrows(scale);
  drawRaidArrows(scale, now); updateRaidUi(me, now); updateGoalBar();
  drawClassHud(me, now);

  drawMinimap(now);
  updateHud(me, dt);
}
function angDiff(a, b) { return ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI; }

