// Procedural enemy and boss sprites and per-enemy draw functions.
function drawSlime(e, r, now, f) {
  const ca = Math.cos(e.a), sa = Math.sin(e.a), sq = Math.sin(now / 220 + e.x * .1);
  const w = r * (1.15 + sq * .08), h = r * (.95 - sq * .08);
  const g = ctx.createLinearGradient(0, -h, 0, h); g.addColorStop(0, mixc('#9af59a', f)); g.addColorStop(1, mixc('#36953f', f));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 1, w, h, 0, 0, 6.283); ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(10,60,20,.75)'; ctx.stroke();
  ctx.fillStyle = 'rgba(20,100,40,.5)';
  ctx.beginPath(); ctx.arc(-w * .35, h * .25, 2.3, 0, 6.283); ctx.arc(w * .4, h * .35, 1.6, 0, 6.283); ctx.arc(w * .1, h * .6, 1.2, 0, 6.283); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-w * .38, -h * .45, w * .26, h * .15, -.45, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3 + ca, -1.5 + sa, 2.4, 0, 6.283); ctx.arc(3 + ca, -1.5 + sa, 2.4, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.aw ? '#c01818' : '#1a2a1a'; ctx.beginPath(); ctx.arc(-3 + ca * 1.8, -1.5 + sa * 1.4, 1.2, 0, 6.283); ctx.arc(3 + ca * 1.8, -1.5 + sa * 1.4, 1.2, 0, 6.283); ctx.fill();
}

function drawSkeleton(e, r, now, f) {
  const k = r / 9, ca = Math.cos(e.a), sa = Math.sin(e.a), sw = Math.sin(now / 140 + e.x * .3);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const sword = () => {
    ctx.save(); ctx.rotate(e.a);
    ctx.strokeStyle = '#8a7b62'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(5, 2); ctx.lineTo(17, 2); ctx.stroke();
    ctx.strokeStyle = '#cfc8b4'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(9, 1.2); ctx.lineTo(17, 1.2); ctx.stroke();
    ctx.fillStyle = '#5a4a35'; ctx.fillRect(4, -1.5, 2, 7); ctx.restore();
  };
  if (sa < 0) sword();
  ctx.strokeStyle = mixc('#b9b9c4', f); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-2.5, 7); ctx.lineTo(-3 + sw * 1.5, 11); ctx.moveTo(2.5, 7); ctx.lineTo(3 - sw * 1.5, 11); ctx.stroke();
  ctx.fillStyle = mixc('#d8d8e2', f); ctx.beginPath(); ctx.ellipse(0, 2.5, 5.5, 6, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#4d4d62'; ctx.lineWidth = 1; ctx.beginPath();
  for (const y of [0, 2.5, 5]) { ctx.moveTo(-4, y); ctx.lineTo(4, y); }
  ctx.moveTo(0, -2); ctx.lineTo(0, 7.5); ctx.stroke();
  ctx.strokeStyle = mixc('#c4c4d0', f); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5.5, -1); ctx.lineTo(-8 - sw, 5); ctx.moveTo(5.5, -1); ctx.lineTo(8 + sw, 5); ctx.stroke();
  ctx.fillStyle = mixc('#f0f0f4', f); ctx.beginPath(); ctx.arc(0, -6.5, 6, 0, 6.283); ctx.fill(); ctx.fillRect(-3.5, -3.5, 7, 4);
  ctx.strokeStyle = 'rgba(60,60,80,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, -6.5, 6, 0, 6.283); ctx.stroke();
  ctx.fillStyle = '#0d0d14'; ctx.beginPath(); ctx.ellipse(-2.4 + ca * .8, -6.8 + sa * .6, 1.9, 2.3, 0, 0, 6.283); ctx.ellipse(2.4 + ca * .8, -6.8 + sa * .6, 1.9, 2.3, 0, 0, 6.283); ctx.fill();
  if (e.aw) { ctx.fillStyle = '#ff3a3a'; ctx.beginPath(); ctx.arc(-2.4 + ca * 1.1, -6.8 + sa * .8, 1, 0, 6.283); ctx.arc(2.4 + ca * 1.1, -6.8 + sa * .8, 1, 0, 6.283); ctx.fill(); }
  ctx.strokeStyle = 'rgba(40,40,60,.8)'; ctx.beginPath(); for (let x = -2.6; x <= 2.7; x += 1.3) { ctx.moveTo(x, -3.6); ctx.lineTo(x, -1.8); } ctx.stroke();
  if (sa >= 0) sword();
}

function drawBat(e, r, now, f) {
  const k = r / 7, fl = Math.sin(now / 55 + e.x);
  ctx.translate(0, -5 + Math.sin(now / 180 + e.y) * 1.2); ctx.scale(k, k);
  for (const s of [-1, 1]) {
    const tx = s * 17, ty = -7 + fl * 6;
    ctx.fillStyle = mixc('#5b3a94', f); ctx.beginPath(); ctx.moveTo(s * 2, -2);
    ctx.quadraticCurveTo(s * 10, -8 + fl * 5, tx, ty);
    ctx.quadraticCurveTo(s * 14, fl * 2, s * 12.5, 3 + fl * 1.5);
    ctx.quadraticCurveTo(s * 10, .5, s * 8, 5 + fl);
    ctx.quadraticCurveTo(s * 6, 2, s * 3, 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c1a4f'; ctx.lineWidth = .9; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 3, -1); ctx.lineTo(tx, ty); ctx.moveTo(s * 3, -1); ctx.lineTo(s * 12.5, 3 + fl * 1.5); ctx.moveTo(s * 3, -1); ctx.lineTo(s * 8, 5 + fl); ctx.stroke();
  }
  ctx.fillStyle = mixc('#3a2566', f); ctx.beginPath(); ctx.ellipse(0, 1, 4.2, 5.2, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#6a4aa0', f); ctx.beginPath(); ctx.ellipse(0, 2.2, 2.4, 3.2, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#3a2566', f); ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(-3.5, -8); ctx.lineTo(-1, -4.5); ctx.moveTo(4, -3); ctx.lineTo(3.5, -8); ctx.lineTo(1, -4.5); ctx.fill();
  ctx.fillStyle = e.aw ? '#ff4040' : '#3a1a24'; ctx.beginPath(); ctx.arc(-1.8, -1.5, 1.1, 0, 6.283); ctx.arc(1.8, -1.5, 1.1, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-1.6, 2.4); ctx.lineTo(-.6, 2.4); ctx.lineTo(-1.1, 4); ctx.moveTo(1.6, 2.4); ctx.lineTo(.6, 2.4); ctx.lineTo(1.1, 4); ctx.fill();
}

function drawShopStall(now) {
  ctx.save(); ctx.translate(shopPos[0], shopPos[1]);
  const bob = Math.sin(now / 600) * .8;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 14, 24, 6, 0, 0, 6.283); ctx.fill();
  if (!shopState) { // the keeper himself (he is off fighting you, or dead, otherwise)
    ctx.fillStyle = '#4b2f6b'; ctx.beginPath(); ctx.ellipse(0, 1, 9, 11, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a1a3d'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#3a2354'; ctx.beginPath(); ctx.arc(0, -9 + bob, 7, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0c0814'; ctx.beginPath(); ctx.ellipse(0, -8.5 + bob, 4.4, 4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(-1.8, -8.8 + bob, 1, 0, 6.283); ctx.arc(1.8, -8.8 + bob, 1, 0, 6.283); ctx.fill();
  }
  ctx.fillStyle = '#5a3b22'; ctx.fillRect(-22, 6, 44, 11); ctx.fillStyle = '#7d5532'; ctx.fillRect(-22, 6, 44, 3); ctx.fillStyle = '#3a2412'; ctx.fillRect(-22, 15, 44, 2);
  const potion = (x, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, 3.5, 3.4, 0, 6.283); ctx.fill(); ctx.fillStyle = '#c9c9d8'; ctx.fillRect(x - 1, -1, 2, 3); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x - 2, 2, 1.2, 1.6); };
  potion(-14, '#e0334a'); potion(-6, '#4aa3ff');
  ctx.fillStyle = '#ffd34d'; ctx.fillRect(4, 3, 6, 2.2); ctx.fillRect(5, .8, 6, 2.2); ctx.strokeStyle = '#a07a10'; ctx.lineWidth = .8; ctx.strokeRect(4, 3, 6, 2.2);
  ctx.strokeStyle = '#cfd3e6'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(13, 5); ctx.lineTo(20, 2); ctx.stroke();
  ctx.fillStyle = '#3a2412'; ctx.fillRect(-24, -22, 2.5, 30); ctx.fillRect(21.5, -22, 2.5, 30);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#ecdfc0' : '#b83a3a'; ctx.fillRect(-24 + i * 6, -31, 6, 9);
    ctx.beginPath(); ctx.arc(-21 + i * 6, -22, 3, 0, 3.1416); ctx.fill();
  }
  ctx.restore();
}

function drawOrc(e, r, now, f) {
  const k = r / 12, ca = Math.cos(e.a), sa = Math.sin(e.a), sw = Math.sin(now / 200 + e.x * .2);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const axe = () => {
    ctx.save(); ctx.rotate(e.a);
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(6, 3); ctx.lineTo(24, 3); ctx.stroke();
    ctx.fillStyle = '#b9bdcc'; ctx.beginPath(); ctx.moveTo(19, 3); ctx.quadraticCurveTo(20, -7, 27, -6); ctx.quadraticCurveTo(25, 3, 27, 12); ctx.quadraticCurveTo(20, 12, 19, 3); ctx.fill();
    ctx.strokeStyle = '#4e5266'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  };
  if (sa < 0) axe();
  ctx.fillStyle = mixc('#3b2a1a', f); ctx.fillRect(-6.5, 8, 5, 5 + sw); ctx.fillRect(1.5, 8, 5, 5 - sw);
  ctx.fillStyle = mixc('#4f8f3a', f); ctx.beginPath(); ctx.ellipse(0, 1, 10.5, 10, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#6b4a2e', f); ctx.beginPath(); ctx.ellipse(0, 3, 9, 7.5, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#2e1f12'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(6, 9); ctx.stroke();
  ctx.fillStyle = '#2e1f12'; ctx.fillRect(-9, 5, 18, 2.4); ctx.fillStyle = '#d4b24a'; ctx.fillRect(-1.6, 4.9, 3.2, 3.2);
  for (const s of [-1, 1]) {
    ctx.fillStyle = mixc('#4a4f66', f); ctx.beginPath(); ctx.arc(s * 10.5, -2, 5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#2b2e40'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#b9bdcc'; ctx.beginPath(); ctx.arc(s * 10.5, -2, 1.2, 0, 6.283); ctx.fill();
  }
  ctx.fillStyle = mixc('#5eaa48', f); ctx.beginPath(); ctx.arc(0, -8, 6.6, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,15,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = '#244a1a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-5, -10.2); ctx.lineTo(-1, -8.6); ctx.moveTo(5, -10.2); ctx.lineTo(1, -8.6); ctx.stroke();
  ctx.fillStyle = e.aw ? '#ffdd33' : '#222'; ctx.beginPath(); ctx.arc(-2.8 + ca * .7, -8 + sa * .5, 1.2, 0, 6.283); ctx.arc(2.8 + ca * .7, -8 + sa * .5, 1.2, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#1c2a14'; ctx.fillRect(-3, -4.8, 6, 1.2);
  ctx.fillStyle = '#f3ecd0'; ctx.beginPath(); ctx.moveTo(-3.8, -4.3); ctx.lineTo(-2.4, -4.3); ctx.lineTo(-3.2, -7.4); ctx.moveTo(3.8, -4.3); ctx.lineTo(2.4, -4.3); ctx.lineTo(3.2, -7.4); ctx.fill();
  if (sa >= 0) axe();
}

function drawWarden(e, r, now, f) {
  const k = r / 18, sa = Math.sin(e.a), pulse = Math.sin(now / 300);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const ag = ctx.createRadialGradient(0, 0, 6, 0, 0, 36 + pulse * 2); ag.addColorStop(0, 'rgba(200,40,40,.28)'); ag.addColorStop(1, 'rgba(200,40,40,0)');
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, 38, 0, 6.283); ctx.fill();
  const mace = () => {
    ctx.save(); ctx.rotate(e.a);
    ctx.strokeStyle = '#5b5b6b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(8, 4); ctx.lineTo(34, 4); ctx.stroke();
    ctx.fillStyle = '#c8ccdc';
    for (let i = 0; i < 8; i++) { const a = i * .785; ctx.beginPath(); ctx.moveTo(37 + Math.cos(a - .2) * 7, 4 + Math.sin(a - .2) * 7); ctx.lineTo(37 + Math.cos(a) * 12.5, 4 + Math.sin(a) * 12.5); ctx.lineTo(37 + Math.cos(a + .2) * 7, 4 + Math.sin(a + .2) * 7); ctx.fill(); }
    ctx.fillStyle = '#4a4f66'; ctx.beginPath(); ctx.arc(37, 4, 8, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#14162a'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  };
  if (sa < 0) mace();
  ctx.fillStyle = mixc('#7a1f26', f); ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(14, -4); ctx.lineTo(18 + pulse, 17); ctx.lineTo(8, 14); ctx.lineTo(0, 18); ctx.lineTo(-8, 14); ctx.lineTo(-18 - pulse, 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = mixc('#2a2d3e', f); ctx.fillRect(-9, 10, 7, 8); ctx.fillRect(2, 10, 7, 8);
  ctx.fillStyle = mixc('#3d4260', f); ctx.beginPath(); ctx.ellipse(0, 2, 15, 14, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#14162a'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = '#d4a62a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 2, 12.5, 11.5, 0, .3, 2.84); ctx.stroke();
  ctx.fillStyle = mixc('#c0392b', f); ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(5, 2); ctx.lineTo(0, 9); ctx.lineTo(-5, 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#d4a62a'; ctx.lineWidth = 1; ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.fillStyle = mixc('#4c5272', f); ctx.beginPath(); ctx.arc(s * 16, -3, 8, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#14162a'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = '#d4a62a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(s * 16, -3, 6, 0, 6.283); ctx.stroke();
    ctx.fillStyle = '#c8ccdc'; ctx.beginPath(); ctx.moveTo(s * 13, -9); ctx.lineTo(s * 16, -17); ctx.lineTo(s * 19, -9); ctx.fill();
  }
  ctx.fillStyle = mixc('#4a4f6e', f); ctx.beginPath(); ctx.arc(0, -13, 9.5, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#14162a'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = e.aw ? '#ff3b30' : '#2a0d10'; ctx.fillRect(-6, -14.5, 12, 2.8);
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#ddd5b8'; ctx.beginPath(); ctx.moveTo(s * 7, -18); ctx.quadraticCurveTo(s * 15, -20, s * 14, -30); ctx.quadraticCurveTo(s * 10, -22, s * 4, -21); ctx.fill();
    ctx.strokeStyle = '#6b6350'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(-5, -27); ctx.lineTo(-2.5, -22); ctx.lineTo(0, -29); ctx.lineTo(2.5, -22); ctx.lineTo(5, -27); ctx.lineTo(6, -20); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#a07a10'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#e0334a'; ctx.beginPath(); ctx.arc(0, -22.5, 1.3, 0, 6.283); ctx.fill();
  if (sa >= 0) mace();
}
function drawShopkeeper(e, r, now, f) {
  const k = r / 11, ca = Math.cos(e.a), sa = Math.sin(e.a), sw = Math.sin(now / 130 + e.x * .2);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const cleaver = () => {
    ctx.save(); ctx.rotate(e.a);
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(5, 3); ctx.lineTo(15, 3); ctx.stroke();
    ctx.fillStyle = '#c9cddc'; ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(25, -5); ctx.lineTo(26, 10); ctx.lineTo(14, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4e5266'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
  };
  if (sa < 0) cleaver();
  ctx.fillStyle = mixc('#4b2f6b', f); ctx.beginPath(); ctx.ellipse(0, 1 + sw * .5, 9.5, 11, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a1a3d'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(-4.5, 5, 2.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#a07a10'; ctx.lineWidth = .8; ctx.stroke();
  ctx.fillStyle = mixc('#3a2354', f); ctx.beginPath(); ctx.arc(0, -9, 7, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a1a3d'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = '#0c0814'; ctx.beginPath(); ctx.ellipse(ca * .8, -8.5 + sa * .5, 4.4, 4, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(-1.8 + ca * .8, -8.8 + sa * .5, 1.1, 0, 6.283); ctx.arc(1.8 + ca * .8, -8.8 + sa * .5, 1.1, 0, 6.283); ctx.fill();
  if (sa >= 0) cleaver();
}
function drawArcher(e, r, now, f) { // hooded skeleton with a bow that draws back during the wind-up
  const k = r / 9, ca = Math.cos(e.a), sa = Math.sin(e.a), sw = Math.sin(now / 150 + e.x * .3), pull = Math.max(0, e.wf || 0);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const bow = () => {
    ctx.save(); ctx.rotate(e.a); const bx = 8, d = 2 + pull * 5;
    ctx.strokeStyle = '#7a5530'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx - 4, 0, 9, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = '#e6e0c8'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(bx - 4 + Math.cos(-1.15) * 9, Math.sin(-1.15) * 9); ctx.lineTo(bx - 4 + Math.cos(-1.15) * 9 - d, 0); ctx.lineTo(bx - 4 + Math.cos(1.15) * 9, Math.sin(1.15) * 9); ctx.stroke();
    if (pull > 0) { ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx - 4 + 3.8 - d, 0); ctx.lineTo(bx + 9, 0); ctx.stroke(); ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(bx + 11, 0); ctx.lineTo(bx + 8, -1.6); ctx.lineTo(bx + 8, 1.6); ctx.fill(); }
    ctx.restore();
  };
  if (sa < 0) bow();
  ctx.strokeStyle = mixc('#b9b9c4', f); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-2.5, 7); ctx.lineTo(-3 + sw * 1.5, 11); ctx.moveTo(2.5, 7); ctx.lineTo(3 - sw * 1.5, 11); ctx.stroke();
  ctx.fillStyle = mixc('#2f6b52', f); ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(6, -2); ctx.lineTo(7.5, 9); ctx.lineTo(-7.5, 9); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#173a2b'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-1, -2, 2, 11); ctx.fillStyle = '#c8a45a'; ctx.fillRect(-3, 3, 6, 1.4);
  ctx.fillStyle = mixc('#f0f0f4', f); ctx.beginPath(); ctx.arc(0, -6.5, 5.2, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#2f6b52', f); ctx.beginPath(); ctx.arc(0, -7.5, 6.6, 3.4, 6.03); ctx.lineTo(5.8, -4); ctx.lineTo(-5.8, -4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#173a2b'; ctx.stroke();
  ctx.fillStyle = '#0d0d14'; ctx.beginPath(); ctx.ellipse(-2.1 + ca * .8, -6 + sa * .6, 1.5, 1.9, 0, 0, 6.283); ctx.ellipse(2.1 + ca * .8, -6 + sa * .6, 1.5, 1.9, 0, 0, 6.283); ctx.fill();
  if (e.aw) { ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.arc(-2.1 + ca * 1.1, -6.2 + sa * .8, .9, 0, 6.283); ctx.arc(2.1 + ca * 1.1, -6.2 + sa * .8, .9, 0, 6.283); ctx.fill(); }
  if (sa >= 0) bow();
}
function drawCultist(e, r, now, f) { // red-robed caster; an orb gathers in front of it while it winds up
  const k = r / 10, ca = Math.cos(e.a), sa = Math.sin(e.a), fl = Math.sin(now / 240 + e.y * .2), g = Math.max(0, e.wf || 0);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const gg = ctx.createRadialGradient(0, 2, 2, 0, 2, 18); gg.addColorStop(0, `rgba(190,80,255,${.18 + g * .25})`); gg.addColorStop(1, 'rgba(190,80,255,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 2, 18, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#6e1f4f', f); ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(5, -3); ctx.lineTo(9 + fl, 11); ctx.lineTo(4, 9.5); ctx.lineTo(0, 12); ctx.lineTo(-4, 9.5); ctx.lineTo(-9 - fl, 11); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#33102a'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = '#d4a62a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, 10); ctx.moveTo(-3, 1); ctx.lineTo(3, 1); ctx.stroke();
  ctx.fillStyle = mixc('#8a2a62', f); ctx.beginPath(); ctx.arc(0, -7, 6.2, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0b0610'; ctx.beginPath(); ctx.ellipse(ca * .7, -6.5 + sa * .4, 3.6, 3.6, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.aw ? '#ff4df0' : '#5a2a58'; ctx.beginPath(); ctx.arc(-1.6 + ca * .8, -6.8 + sa * .4, 1, 0, 6.283); ctx.arc(1.6 + ca * .8, -6.8 + sa * .4, 1, 0, 6.283); ctx.fill();
  ctx.strokeStyle = mixc('#6e1f4f', f); ctx.lineWidth = 2.4; const hx = ca * (8 + g * 2), hy = sa * (8 + g * 2) - 1; ctx.beginPath(); ctx.moveTo(ca * 3, -2 + sa * 2); ctx.lineTo(hx, hy); ctx.stroke();
  const orb = 2.4 + g * 3.6; ctx.fillStyle = `rgba(190,80,255,${.4 + g * .3})`; ctx.beginPath(); ctx.arc(hx + ca * 3, hy + sa * 3, orb + 2.5, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#c05bff'; ctx.beginPath(); ctx.arc(hx + ca * 3, hy + sa * 3, orb, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff0ff'; ctx.beginPath(); ctx.arc(hx + ca * 3 - .8, hy + sa * 3 - .8, orb * .4, 0, 6.283); ctx.fill();
}
function drawBoar(e, r, now, f) { // a low brown boar, drawn side-on and turned toward its target; red eyes and a dust trail while charging
  const run = e.sx === 2, trot = Math.sin(now / (run ? 45 : 130) + e.x * .1), tw = e.wf > 0 ? Math.sin(now / 35) * .8 : 0;
  ctx.scale(r / 11, r / 11); ctx.lineCap = 'round';
  if (run) { ctx.fillStyle = 'rgba(210,190,150,.35)'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(-Math.cos(e.a) * i * 9 + (i % 2 ? 2 : -2), -Math.sin(e.a) * i * 9 + 3, 5 - i, 0, 6.283); ctx.fill(); } }
  ctx.rotate(e.a); ctx.translate(tw, 0);
  const left = Math.cos(e.a) < 0; if (left) ctx.scale(1, -1); // keep the boar upright when it faces left
  ctx.strokeStyle = '#2f1d10'; ctx.lineWidth = 2.6;
  for (const [x, ph] of [[-6, 0], [-2, Math.PI], [3, Math.PI], [7, 0]]) { ctx.beginPath(); ctx.moveTo(x, 5); ctx.lineTo(x + trot * 2.5 * (ph ? -1 : 1), 10); ctx.stroke(); }
  ctx.fillStyle = mixc('#6a4528', f); ctx.beginPath(); ctx.ellipse(0, 0, 12, 8.2, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2f1d10'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = mixc('#4a2f1a', f); ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(-4, -8.6); ctx.lineTo(2, -8.4); ctx.lineTo(-3, -5); ctx.closePath(); ctx.fill(); // mane
  ctx.fillStyle = mixc('#7d5333', f); ctx.beginPath(); ctx.ellipse(10, 1, 6, 5.4, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2f1d10'; ctx.stroke();
  ctx.fillStyle = mixc('#c99a82', f); ctx.beginPath(); ctx.ellipse(15, 2, 2.6, 2.8, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#f3ecd0'; ctx.beginPath(); ctx.moveTo(12.5, 4); ctx.quadraticCurveTo(14.5, 8.5, 18, 6.5); ctx.lineTo(15, 4.2); ctx.fill(); ctx.beginPath(); ctx.moveTo(12.5, -.4); ctx.quadraticCurveTo(14.5, -4.5, 18, -3); ctx.lineTo(15, -.4); ctx.fill();
  ctx.fillStyle = mixc('#4a2f1a', f); ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(8, -8); ctx.lineTo(10.5, -3.4); ctx.fill();
  ctx.fillStyle = e.aw ? (run || e.wf > 0 ? '#ff2a2a' : '#ffcf3a') : '#222'; ctx.beginPath(); ctx.arc(11, -1.8, 1.3, 0, 6.283); ctx.fill();
}
function drawImp(e, r, now, f) { // small red devil with a lit fuse: it swells and flashes as the fuse burns
  const w = Math.max(0, e.wf || 0), sc = 1 + w * .3, flick = w > 0 && Math.sin(now / (70 - w * 45)) > 0, ca = Math.cos(e.a), sa = Math.sin(e.a), run = Math.sin(now / 70 + e.x);
  ctx.scale(r / 8 * sc, r / 8 * sc); ctx.lineCap = 'round';
  const body = flick ? '#fff2d0' : '#c8342a';
  ctx.strokeStyle = '#6a1510'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3 + run * 1.5, 10); ctx.moveTo(3, 6); ctx.lineTo(3 - run * 1.5, 10); ctx.moveTo(-5, 3); ctx.quadraticCurveTo(-11, 6 + run, -10, 1); ctx.stroke();
  ctx.fillStyle = mixc(body, f); ctx.beginPath(); ctx.ellipse(0, 2, 6.2, 6.6, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#6a1510'; ctx.stroke();
  ctx.fillStyle = mixc(flick ? '#fff8e8' : '#e0483a', f); ctx.beginPath(); ctx.arc(0, -4, 5.4, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a0c0a'; ctx.beginPath(); ctx.moveTo(-4.4, -7); ctx.lineTo(-6.2, -12); ctx.lineTo(-2, -8.6); ctx.moveTo(4.4, -7); ctx.lineTo(6.2, -12); ctx.lineTo(2, -8.6); ctx.fill();
  ctx.fillStyle = '#ffe24a'; ctx.beginPath(); ctx.arc(-2 + ca * .6, -4.4 + sa * .4, 1.3, 0, 6.283); ctx.arc(2 + ca * .6, -4.4 + sa * .4, 1.3, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-2, -1.6); ctx.lineTo(-.8, -1.6); ctx.lineTo(-1.4, -.2); ctx.moveTo(2, -1.6); ctx.lineTo(.8, -1.6); ctx.lineTo(1.4, -.2); ctx.fill();
  ctx.fillStyle = '#3a2412'; ctx.fillRect(-1, 5, 2, 3.5); ctx.fillStyle = '#ffd34d'; ctx.fillRect(-5.5, 2, 11, 1.4); // bomb strapped on: belt
  ctx.strokeStyle = '#caa86a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(5, 1); ctx.quadraticCurveTo(8, -2, 7, -6); ctx.stroke();
  ctx.fillStyle = (w > 0 || Math.sin(now / 90) > 0) ? '#ffd34d' : '#ff7a1a'; ctx.beginPath(); ctx.arc(7, -6.4, 1.6 + w * 1.4, 0, 6.283); ctx.fill();
}
const BOSS_COL = { 4: '#ffd34d', 5: '#d9a8ff', 12: '#8be36a', 13: '#ff9a5a', 14: '#c05bff' }; // enemy types that get a name tag
function drawBlob(e, r, now, f) { // a big wobbling jelly with two small slimes visible inside
  const wob = Math.sin(now / 260 + e.x * .1), w = r * (1.1 + wob * .06), h = r * (.9 - wob * .06);
  const g = ctx.createLinearGradient(0, -h, 0, h); g.addColorStop(0, mixc('#7ae6d8', f)); g.addColorStop(1, mixc('#1f8f93', f));
  ctx.globalAlpha *= .92; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 1, w, h, 0, 0, 6.283); ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(8,60,70,.8)'; ctx.stroke();
  ctx.fillStyle = 'rgba(40,150,110,.55)'; for (const [x, y, s] of [[-.38, .15, .34], [.32, .3, .27]]) { ctx.beginPath(); ctx.ellipse(w * x, h * y, r * s, r * s * .85, 0, 0, 6.283); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.28)'; for (const [x, y, s] of [[.1, .55, 1.6], [-.55, -.2, 1.2], [.55, -.05, 1.9]]) { ctx.beginPath(); ctx.arc(w * x, h * y, s, 0, 6.283); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-w * .42, -h * .5, w * .24, h * .13, -.45, 0, 6.283); ctx.fill();
  const ca = Math.cos(e.a), sa = Math.sin(e.a);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-4.2 + ca, -3 + sa, 3.4, 0, 6.283); ctx.arc(4.2 + ca, -3 + sa, 3.4, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.aw ? '#b01818' : '#12302c'; ctx.beginPath(); ctx.arc(-4.2 + ca * 2, -3 + sa * 1.6, 1.7, 0, 6.283); ctx.arc(4.2 + ca * 2, -3 + sa * 1.6, 1.7, 0, 6.283); ctx.fill();
}
function drawNecro(e, r, now, f) { // tall hooded skeleton with a staff; its arms rise and a purple circle spins during a summon
  const k = r / 10, ca = Math.cos(e.a), sa = Math.sin(e.a), fl = Math.sin(now / 260 + e.x * .2), s = Math.max(0, e.wf || 0);
  if (s > 0) { ctx.save(); ctx.globalAlpha = .35 + s * .5; ctx.strokeStyle = '#b070ff'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.rotate(now / 400); ctx.beginPath(); ctx.arc(0, 8, 14 + s * 10, 0, 6.283); ctx.stroke(); ctx.rotate(-now / 200); ctx.beginPath(); ctx.arc(0, 8, 8 + s * 6, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); }
  ctx.scale(k, k); ctx.lineCap = 'round';
  ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(9, 12); ctx.lineTo(9, -12); ctx.stroke();
  ctx.fillStyle = `rgba(150,70,255,${.35 + .2 * fl})`; ctx.beginPath(); ctx.arc(9, -14, 5.2, 0, 6.283); ctx.fill(); ctx.fillStyle = '#b070ff'; ctx.beginPath(); ctx.arc(9, -14, 2.8, 0, 6.283); ctx.fill(); ctx.fillStyle = '#f3e0ff'; ctx.beginPath(); ctx.arc(8.2, -14.8, 1, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#2a1a44', f); ctx.beginPath(); ctx.moveTo(-5.5, -3); ctx.lineTo(5.5, -3); ctx.lineTo(9 + fl, 13); ctx.lineTo(3, 11); ctx.lineTo(0, 14); ctx.lineTo(-3, 11); ctx.lineTo(-9 - fl, 13); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#120a22'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#7a5cd0'; ctx.fillRect(-.8, -2, 1.6, 14);
  ctx.strokeStyle = mixc('#c4c4d0', f); ctx.lineWidth = 1.8; const up = s * 6; ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(-9, 3 - up); ctx.moveTo(5, -1); ctx.lineTo(8.5, 2 - up * .6); ctx.stroke();
  ctx.fillStyle = mixc('#efeff4', f); ctx.beginPath(); ctx.arc(0, -7.5, 5.4, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#2a1a44', f); ctx.beginPath(); ctx.arc(0, -8.2, 7, 3.3, 6.12); ctx.lineTo(6, -4.4); ctx.lineTo(-6, -4.4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#120a22'; ctx.stroke();
  ctx.fillStyle = '#0b0614'; ctx.beginPath(); ctx.ellipse(-2.1 + ca * .7, -6.8 + sa * .5, 1.6, 2, 0, 0, 6.283); ctx.ellipse(2.1 + ca * .7, -6.8 + sa * .5, 1.6, 2, 0, 0, 6.283); ctx.fill();
  if (e.aw) { ctx.fillStyle = e.hp < e.mh * .5 ? '#ff4d3a' : '#7dff7a'; ctx.beginPath(); ctx.arc(-2.1 + ca, -7, .95, 0, 6.283); ctx.arc(2.1 + ca, -7, .95, 0, 6.283); ctx.fill(); }
  if (e.hp < e.mh * .5) { const gl = ctx.createRadialGradient(0, 0, 3, 0, 0, 22); gl.addColorStop(0, 'rgba(255,70,50,.28)'); gl.addColorStop(1, 'rgba(255,70,50,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.283); ctx.fill(); }
  if (e.spf > 0) { // winding up a special: a raised hand with a glinting coin
    const cx = 7, cy = -14 - e.spf * 4; ctx.strokeStyle = mixc('#c4c4d0', f); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(5, -2); ctx.lineTo(cx, cy + 2); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(cx, cy, 3.6 * Math.abs(Math.cos(now / 70)) + .8, 3.6, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#a07a10'; ctx.lineWidth = .8; ctx.stroke();
  }
}
function drawKing(e, r, now, f) { // the Slime King: a huge crowned jelly that squashes before a leap
  const k = r / 22, s = e.spf || 0, wob = Math.sin(now / 300 + e.x * .1), enr = e.hp < e.mh * .5, ca = Math.cos(e.a), sa = Math.sin(e.a);
  ctx.scale(k, k);
  const w = 25 * (1 + wob * .04 + s * .12), h = 21 * (1 - wob * .04 - s * .2), y0 = 3;
  const gl = ctx.createRadialGradient(0, 0, 8, 0, 0, 40); gl.addColorStop(0, enr ? 'rgba(255,80,60,.3)' : 'rgba(120,255,110,.22)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 40, 0, 6.283); ctx.fill();
  const g = ctx.createLinearGradient(0, y0 - h, 0, y0 + h); g.addColorStop(0, mixc(enr ? '#c8f06a' : '#a4f27a', f)); g.addColorStop(1, mixc(enr ? '#4a9a2a' : '#2f9a45', f));
  ctx.globalAlpha *= .94; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, y0, w, h, 0, 0, 6.283); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(10,70,30,.85)'; ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(30,120,60,.5)'; for (const [x, y, q] of [[-.45, .25, .3], [.4, .35, .24], [.05, .55, .2]]) { ctx.beginPath(); ctx.ellipse(w * x, y0 + h * y, w * q, h * q * .9, 0, 0, 6.283); ctx.fill(); }
  ctx.strokeStyle = 'rgba(235,240,215,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-14, y0 + 8); ctx.lineTo(-6, y0 + 12); ctx.moveTo(-10, y0 + 13); ctx.lineTo(-11, y0 + 6); ctx.stroke(); // a swallowed adventurer's bones
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-w * .4, y0 - h * .55, w * .22, h * .12, -.45, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-7 + ca, y0 - 4 + sa, 5.2, 0, 6.283); ctx.arc(7 + ca, y0 - 4 + sa, 5.2, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.aw ? '#c01818' : '#173a22'; ctx.beginPath(); ctx.arc(-7 + ca * 2.6, y0 - 4 + sa * 2, 2.6, 0, 6.283); ctx.arc(7 + ca * 2.6, y0 - 4 + sa * 2, 2.6, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#143a1e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, y0 - 10); ctx.lineTo(-3, y0 - 7); ctx.moveTo(12, y0 - 10); ctx.lineTo(3, y0 - 7); ctx.stroke();
  ctx.fillStyle = '#143a1e'; ctx.beginPath(); ctx.moveTo(-8, y0 + 5); ctx.lineTo(-4, y0 + 8); ctx.lineTo(0, y0 + 5); ctx.lineTo(4, y0 + 8); ctx.lineTo(8, y0 + 5); ctx.lineTo(5, y0 + 11); ctx.lineTo(-5, y0 + 11); ctx.closePath(); ctx.fill();
  const cy = y0 - h + 3; ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(-10, cy); ctx.lineTo(-9, cy - 10); ctx.lineTo(-4.5, cy - 4); ctx.lineTo(0, cy - 12); ctx.lineTo(4.5, cy - 4); ctx.lineTo(9, cy - 10); ctx.lineTo(10, cy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#a07a10'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = '#e0334a'; ctx.beginPath(); ctx.arc(0, cy - 4, 1.8, 0, 6.283); ctx.fill();
}
function drawBull(e, r, now, f) { // Gorehorn: a hulking horned brute; fists up for a stomp, speed lines in a charge
  const k = r / 17, s = e.spf || 0, ca = Math.cos(e.a), sa = Math.sin(e.a), enr = e.hp < e.mh * .5, chg = e.sx === 2, pulse = Math.sin(now / 200);
  ctx.scale(k, k); ctx.lineCap = 'round';
  if (enr) { const gl = ctx.createRadialGradient(0, 0, 6, 0, 0, 34); gl.addColorStop(0, 'rgba(255,60,40,.3)'); gl.addColorStop(1, 'rgba(255,60,40,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.283); ctx.fill(); }
  if (chg) { ctx.strokeStyle = 'rgba(255,230,200,.5)'; ctx.lineWidth = 2; for (let i = -2; i <= 2; i++) { const ox = -ca * 22, oy = -sa * 22, px = -sa * i * 6, py = ca * i * 6; ctx.beginPath(); ctx.moveTo(ox + px, oy + py); ctx.lineTo(ox * 2 + px, oy * 2 + py); ctx.stroke(); } }
  ctx.fillStyle = mixc('#4a2a1a', f); ctx.fillRect(-10, 9, 7, 8); ctx.fillRect(3, 9, 7, 8);
  ctx.fillStyle = mixc('#7b4a2e', f); ctx.beginPath(); ctx.ellipse(0, 1, 15 + pulse * .4, 13, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a140a'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = mixc('#a8714a', f); ctx.beginPath(); ctx.ellipse(0, 3, 9, 8, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#d4a62a'; ctx.fillRect(-14, 8, 28, 3.2); ctx.fillStyle = '#7a5a10'; ctx.fillRect(-2.5, 7.4, 5, 4.4);
  for (const sd of [-1, 1]) { // arms and fists
    const ay = -2 - s * 10, ax = sd * (16 + s * 2);
    ctx.fillStyle = mixc('#6a3d24', f); ctx.beginPath(); ctx.arc(ax, ay, 7.5, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a140a'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = mixc('#8a5634', f); ctx.beginPath(); ctx.arc(ax + sd * 1, ay - 7 - s * 3, 4.8, 0, 6.283); ctx.fill(); ctx.stroke();
  }
  const hx = ca * 2.5, hy = -13 + sa * 1.5; // head
  for (const sd of [-1, 1]) { ctx.fillStyle = '#efe6c8'; ctx.beginPath(); ctx.moveTo(hx + sd * 6, hy - 4); ctx.quadraticCurveTo(hx + sd * 20, hy - 6, hx + sd * 16, hy - 20); ctx.quadraticCurveTo(hx + sd * 11, hy - 9, hx + sd * 3, hy - 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#6b6350'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.fillStyle = mixc('#6a3d24', f); ctx.beginPath(); ctx.arc(hx, hy, 9.5, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2a140a'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = mixc('#c49a74', f); ctx.beginPath(); ctx.ellipse(hx + ca * 2, hy + 4 + sa, 6.5, 4.6, 0, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1a0c06'; ctx.beginPath(); ctx.arc(hx + ca * 2 - 2.2, hy + 4.4 + sa, 1, 0, 6.283); ctx.arc(hx + ca * 2 + 2.2, hy + 4.4 + sa, 1, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#d4a62a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hx + ca * 2, hy + 7.4 + sa, 2.4, 0, 3.14); ctx.stroke(); // nose ring
  ctx.fillStyle = e.aw ? (enr ? '#ff2a1a' : '#ff6a2a') : '#2a0d06'; ctx.beginPath(); ctx.ellipse(hx - 4, hy - 2, 2.3, 1.6, .3, 0, 6.283); ctx.ellipse(hx + 4, hy - 2, 2.3, 1.6, -.3, 0, 6.283); ctx.fill();
}
function drawLich(e, r, now, f) { // the Lich: a floating, tattered robe with a glowing skull, a staff and orbiting runes
  const k = r / 12, s = e.spf || 0, bob = Math.sin(now / 320 + e.x * .1) * 2.2, ca = Math.cos(e.a), sa = Math.sin(e.a), enr = e.hp < e.mh * .5, col = enr ? '#ff5ad0' : '#8a7dff';
  ctx.scale(k, k); ctx.translate(0, bob - 3); ctx.lineCap = 'round';
  const gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 30 + s * 12); gl.addColorStop(0, enr ? 'rgba(255,90,210,.3)' : 'rgba(140,120,255,.26)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 30 + s * 12, 0, 6.283); ctx.fill();
  const staff = () => { ctx.save(); ctx.rotate(e.a); ctx.strokeStyle = '#4a3a2a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(20, 6); ctx.stroke(); ctx.fillStyle = col; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(23, 6, 4.5 + s * 3 + Math.sin(now / 90) * .6, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff'; ctx.globalAlpha = .8; ctx.beginPath(); ctx.arc(22, 5, 1.7, 0, 6.283); ctx.fill(); ctx.restore(); };
  if (sa < 0) staff();
  ctx.fillStyle = mixc('#2a1d4a', f); ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(13, 14); for (let i = 0; i < 5; i++) ctx.lineTo(13 - (i + .5) * 5.2, 14 + (i % 2 ? 2 : 7)); ctx.lineTo(-13, 14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#120a2a'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = mixc('#3a2a66', f); ctx.beginPath(); ctx.ellipse(0, -5, 10, 5, 0, 0, 6.283); ctx.fill(); // shoulders
  ctx.fillStyle = '#d4b84a'; ctx.fillRect(-7, 3, 14, 2); // sash
  ctx.fillStyle = mixc('#e8e4d0', f); ctx.beginPath(); ctx.arc(ca * 1.5, -12 + sa, 6.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#4a4630'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = e.aw ? col : '#1a1230'; ctx.beginPath(); ctx.arc(ca * 1.5 - 2.4, -12.6 + sa, 1.9, 0, 6.283); ctx.arc(ca * 1.5 + 2.4, -12.6 + sa, 1.9, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#1a1230'; ctx.fillRect(ca * 1.5 - 2.4, -8.4 + sa, 4.8, 1.2);
  ctx.fillStyle = mixc('#2a1d4a', f); ctx.beginPath(); ctx.arc(ca * 1.5, -14, 7.6, 3.2, 6.2); ctx.lineTo(ca * 1.5 + 7, -10); ctx.lineTo(ca * 1.5 - 7, -10); ctx.closePath(); ctx.fill(); ctx.stroke(); // hood
  for (const sd of [-1, 1]) { ctx.strokeStyle = '#d4b84a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(ca * 1.5 + sd * 5, -19); ctx.lineTo(ca * 1.5 + sd * 9, -26); ctx.stroke(); } // little spires
  if (sa >= 0) staff();
  const n = enr || s > 0 ? 4 : 2; ctx.fillStyle = col; for (let i = 0; i < n; i++) { const a = now / 600 + i * 6.283 / n, rx = Math.cos(a) * 20, ry = Math.sin(a) * 8 - 2; ctx.globalAlpha = .75; ctx.beginPath(); ctx.moveTo(rx, ry - 3.5); ctx.lineTo(rx + 2.4, ry); ctx.lineTo(rx, ry + 3.5); ctx.lineTo(rx - 2.4, ry); ctx.closePath(); ctx.fill(); }
}
function drawHag(e, r, now, f) { // the Bog Hag: a hunched, hooded witch with a warty nose, a ladle staff and a glowing green orb
  const k = r / 13, s = e.spf || 0, bob = Math.sin(now / 340 + e.x * .1) * 1.6, ca = Math.cos(e.a), sa = Math.sin(e.a), enr = e.hp < e.mh * .5, col = enr ? '#c8ff5a' : '#7be07a';
  ctx.scale(k, k); ctx.translate(0, bob); ctx.lineCap = 'round';
  const gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 30 + s * 10); gl.addColorStop(0, enr ? 'rgba(200,255,90,.3)' : 'rgba(110,230,110,.24)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 30 + s * 10, 0, 6.283); ctx.fill();
  const staff = () => { ctx.save(); ctx.rotate(e.a); ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(2, 7); ctx.lineTo(19, 7 - s * 5); ctx.stroke(); ctx.fillStyle = col; ctx.globalAlpha = .85 + .15 * Math.sin(now / 120); ctx.beginPath(); ctx.arc(22, 7 - s * 5, 4.4 + s * 2, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; ctx.restore(); };
  if (sa < 0) staff();
  ctx.fillStyle = mixc('#2c3a22', f); ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(8, -4); ctx.lineTo(14, 14); for (let i = 0; i < 5; i++) ctx.lineTo(14 - (i + .5) * 5.6, 14 + (i % 2 ? 1.5 : 5)); ctx.lineTo(-14, 14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#121a0c'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = mixc('#4a5a2a', f); ctx.beginPath(); ctx.ellipse(-2, -3, 10, 6, -.2, 0, 6.283); ctx.fill(); // hunched shoulders
  ctx.fillStyle = '#7a5a2a'; ctx.fillRect(-9, 4, 18, 2.4); // belt
  const hx = ca * 1.4, hy = -10 + sa;
  ctx.fillStyle = mixc('#8bbf72', f); ctx.beginPath(); ctx.arc(hx, hy, 6.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2c3f1e'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = mixc('#8bbf72', f); ctx.beginPath(); ctx.moveTo(hx + ca * 4, hy + 1); ctx.lineTo(hx + ca * 11, hy + 5); ctx.lineTo(hx + ca * 4 + 1, hy + 4.5); ctx.closePath(); ctx.fill(); ctx.stroke(); // hooked nose
  ctx.fillStyle = '#5a7a3e'; ctx.beginPath(); ctx.arc(hx + ca * 8, hy + 4, 1.2, 0, 6.283); ctx.fill(); // wart
  ctx.fillStyle = e.aw ? '#e8ff5a' : '#1a2a10'; ctx.beginPath(); ctx.arc(hx - 2.4, hy - .6, 1.6, 0, 6.283); ctx.arc(hx + 2.4, hy - .6, 1.6, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#3a2a52', f); ctx.beginPath(); ctx.moveTo(hx - 10, hy - 4.5); ctx.quadraticCurveTo(hx, hy - 8, hx + 10, hy - 4.5); ctx.lineTo(hx + 3, hy - 22 + Math.sin(now / 400) * 1.5); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#150e22'; ctx.stroke(); // pointed hat
  ctx.fillStyle = '#c8a24a'; ctx.fillRect(hx - 8, hy - 7.4, 16, 2);
  if (sa >= 0) staff();
  ctx.fillStyle = col; ctx.globalAlpha = .7; for (let i = 0; i < 3; i++) { const t = ((now / 900) + i * .33) % 1; ctx.beginPath(); ctx.arc(-10 + i * 9, 14 - t * 24, 1.6 + (1 - t) * 1.6, 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1; // rising bubbles
}
function drawSmith(e, r, now, f) { // the Forgemaster: a broad, soot-black smith in a leather apron and iron mask with a huge hammer
  const k = r / 16, s = e.spf || 0, ca = Math.cos(e.a), sa = Math.sin(e.a), enr = e.hp < e.mh * .5, pulse = Math.sin(now / 160);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const gl = ctx.createRadialGradient(0, 0, 5, 0, 0, 36 + s * 10); gl.addColorStop(0, enr ? 'rgba(255,90,40,.36)' : 'rgba(255,150,50,.24)'); gl.addColorStop(1, 'rgba(255,100,20,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 36 + s * 10, 0, 6.283); ctx.fill();
  ctx.fillStyle = mixc('#2a2420', f); ctx.fillRect(-9, 9, 7, 8); ctx.fillRect(2, 9, 7, 8); // boots
  ctx.fillStyle = mixc('#3a322c', f); ctx.beginPath(); ctx.ellipse(0, 0, 15, 13, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#0e0b09'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = mixc('#7a5230', f); ctx.beginPath(); ctx.moveTo(-9, -5); ctx.lineTo(9, -5); ctx.lineTo(11, 13); ctx.lineTo(-11, 13); ctx.closePath(); ctx.fill(); ctx.stroke(); // apron
  ctx.fillStyle = `rgba(255,${120 + 60 * pulse | 0},40,.75)`; ctx.fillRect(-3, -1, 6, 4); // a glowing furnace coal in the chest
  for (const sd of [-1, 1]) { ctx.fillStyle = mixc('#4a403a', f); ctx.beginPath(); ctx.arc(sd * 16, -1, 6.4, 0, 6.283); ctx.fill(); ctx.stroke(); }
  // the hammer: carried on the aiming side; swings overhead as the attack charges (s 0..1)
  ctx.save(); ctx.translate(ca * 12, sa * 5 - 2); ctx.rotate(e.a - s * 1.4);
  ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, 0); ctx.stroke();
  ctx.fillStyle = mixc('#5a5a66', f); ctx.fillRect(18, -8, 12, 16); ctx.strokeStyle = '#1a1a22'; ctx.lineWidth = 1.4; ctx.strokeRect(18, -8, 12, 16);
  if (s > .1) { ctx.fillStyle = `rgba(255,150,40,${.3 + s * .5})`; ctx.fillRect(18, -8, 12, 16); }
  ctx.restore();
  const hx = ca * 2, hy = -13 + sa * 1.5;
  ctx.fillStyle = mixc('#5a5a66', f); ctx.beginPath(); ctx.arc(hx, hy, 8.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1a1a22'; ctx.lineWidth = 1.5; ctx.stroke(); // iron mask
  ctx.fillStyle = e.aw ? (enr ? '#ff3a1a' : '#ffb02a') : '#2a1a0a'; ctx.fillRect(hx - 6, hy - 2.4, 12, 2.8); // the eye slit
  ctx.strokeStyle = '#1a1a22'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx, hy + 1); ctx.lineTo(hx, hy + 7); ctx.stroke();
  if (enr) { ctx.fillStyle = '#ffb347'; ctx.globalAlpha = .85; for (let i = 0; i < 4; i++) { const t = ((now / 500) + i * .25) % 1, a = i * 1.7; ctx.beginPath(); ctx.arc(Math.cos(a) * 12, -4 - t * 26, 1.6 * (1 - t) + .5, 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1; } // sparks
}
function drawColossus(e, r, now, f) { // the Bone Colossus: a towering skeleton of fused bones with a horned skull and an open ribcage that glows before it throws bone
  const k = r / 20, s = e.spf || 0, ca = Math.cos(e.a), sa = Math.sin(e.a), enr = e.hp < e.mh * .5, col = enr ? '#ff7a5a' : '#8fd0ff', br = Math.sin(now / 420);
  ctx.scale(k, k); ctx.lineCap = 'round';
  const gl = ctx.createRadialGradient(0, 0, 6, 0, 0, 40 + s * 12); gl.addColorStop(0, enr ? 'rgba(255,110,80,.3)' : 'rgba(150,210,255,.24)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 40 + s * 12, 0, 6.283); ctx.fill();
  const bone = mixc('#e8e4d0', f), dark = '#4a4630';
  ctx.fillStyle = bone; ctx.strokeStyle = dark; ctx.lineWidth = 1.6;
  ctx.fillRect(-12, 12, 8, 9); ctx.fillRect(4, 12, 8, 9); ctx.strokeRect(-12, 12, 8, 9); ctx.strokeRect(4, 12, 8, 9); // legs
  ctx.beginPath(); ctx.ellipse(0, 3, 18, 14, 0, 0, 6.283); ctx.fillStyle = '#17141c'; ctx.fill(); ctx.stroke(); // the hollow chest
  ctx.fillStyle = `rgba(${enr ? '255,110,80' : '140,210,255'},${.25 + s * .6})`; ctx.beginPath(); ctx.ellipse(0, 3, 12, 9, 0, 0, 6.283); ctx.fill(); // glow inside, hottest as it charges
  ctx.strokeStyle = bone; ctx.lineWidth = 3; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, -5 + (i + 2) * 0); ctx.quadraticCurveTo(i * 8 + (i < 0 ? -6 : 6), -1 + Math.abs(i) * 2 + br * .5, i * 6.5, 12 + Math.abs(i)); ctx.stroke(); } // ribs
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 15); ctx.stroke(); // spine
  for (const sd of [-1, 1]) { const ay = -2 - s * 8; ctx.fillStyle = bone; ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sd * 20, ay, 6.5, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(sd * 22, ay + 9 - s * 6, 5, 0, 6.283); ctx.fill(); ctx.stroke(); } // shoulders and fists
  const hx = ca * 2, hy = -14 + sa * 1.5;
  for (const sd of [-1, 1]) { ctx.fillStyle = '#d4c89a'; ctx.beginPath(); ctx.moveTo(hx + sd * 6, hy - 6); ctx.quadraticCurveTo(hx + sd * 18, hy - 8, hx + sd * 15, hy - 22); ctx.quadraticCurveTo(hx + sd * 10, hy - 10, hx + sd * 3, hy - 8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1; ctx.stroke(); } // horns
  ctx.fillStyle = bone; ctx.beginPath(); ctx.arc(hx, hy, 9.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#17141c'; ctx.beginPath(); ctx.ellipse(hx - 3.6, hy - .6, 2.8, 3.2, 0, 0, 6.283); ctx.ellipse(hx + 3.6, hy - .6, 2.8, 3.2, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = e.aw ? col : '#2a2a30'; ctx.beginPath(); ctx.arc(hx - 3.6 + ca, hy - .6 + sa, 1.4, 0, 6.283); ctx.arc(hx + 3.6 + ca, hy - .6 + sa, 1.4, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#17141c'; ctx.fillRect(hx - 4, hy + 4.5, 8, 2.4); ctx.fillStyle = bone; for (let i = -1; i <= 1; i++) ctx.fillRect(hx + i * 2.6 - .5, hy + 4.5, 1, 2.4); // teeth
}
// ---- biome natives (types 18-24) ----
function drawMimic(e, r, now, f) { // the Grave Mimic: an ordinary treasure chest, until it opens its jaws
  const k = r / 11, w = e.wf || 0; ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
  if (Math.cos(e.a) < 0 && e.aw) ctx.scale(-1, 1);
  const wood = mixc('#7a4a22', f), wood2 = mixc('#5a3414', f), iron = mixc('#8a8f9e', f);
  const box = () => { ctx.fillStyle = wood2; ctx.fillRect(-11, -1, 22, 11); ctx.fillStyle = wood; ctx.fillRect(-11, -1, 22, 4); ctx.fillStyle = iron; ctx.fillRect(-7, -1, 3, 11); ctx.fillRect(4, -1, 3, 11); ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.3; ctx.strokeRect(-11, -1, 22, 11); };
  if (!e.aw) { // dormant: a chest, no more. (The lid lifts by a hair now and then: a clue for the sharp-eyed.)
    const lift = Math.max(0, Math.sin(now / 1100 + e.x)) ** 12 * 1.4;
    box(); ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(-11, -1 - lift); ctx.lineTo(-11, -4 - lift); ctx.quadraticCurveTo(0, -12 - lift, 11, -4 - lift); ctx.lineTo(11, -1 - lift); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = iron; ctx.fillRect(-7, -9 - lift, 3, 8); ctx.fillRect(4, -9 - lift, 3, 8);
    ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.roundRect(-2.6, -3 - lift, 5.2, 6, 1.2); ctx.fill(); ctx.strokeStyle = '#6a4f10'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#2a1e06'; ctx.fillRect(-.6, -.5 - lift, 1.2, 2.2);
    return;
  }
  const chomp = Math.sin(now / 90) * .08, open = .75 + w * .55 + chomp;
  ctx.fillStyle = mixc('#4a2a10', f); ctx.fillRect(-9, 9, 5, 4); ctx.fillRect(4, 9, 5, 4); // stubby legs
  box();
  ctx.fillStyle = '#7a1e24'; ctx.fillRect(-9, -2, 18, 4); // the mouth
  ctx.fillStyle = '#e04a62'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(2, -5 - w * 3, 12 + w * 3, 2 + Math.sin(now / 120) * 2); ctx.quadraticCurveTo(2, 3, -6, 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2eedc'; for (let i = 0; i < 5; i++) { const x = -9 + i * 4.5; ctx.beginPath(); ctx.moveTo(x, -1.5); ctx.lineTo(x + 2, 2.6); ctx.lineTo(x + 4, -1.5); ctx.fill(); }
  ctx.save(); ctx.translate(-11, -1); ctx.rotate(-open); // the lid, hinged at the back
  ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -3); ctx.quadraticCurveTo(11, -11, 22, -3); ctx.lineTo(22, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#1a0e06'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = iron; ctx.fillRect(4, -8.5, 3, 8.5); ctx.fillRect(15, -8.5, 3, 8.5);
  ctx.fillStyle = '#f2eedc'; for (let i = 0; i < 5; i++) { const x = 1 + i * 4.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 2, 3.4); ctx.lineTo(x + 4, 0); ctx.fill(); }
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(8, -4.5, 1.8, 2.4, .3, 0, 6.283); ctx.ellipse(15, -4.5, 1.8, 2.4, -.3, 0, 6.283); ctx.fill();
  ctx.restore();
}
function drawLily(e, r, now, f) { // the Bog Lily: a rooted flower that swells and spits spores
  const k = r / 11, w = e.wf || 0, sway = Math.sin(now / 520 + e.x * .1) * .07; ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = mixc('#3e7a38', f); for (const sd of [-1, 1]) { ctx.save(); ctx.translate(sd * 4, 9); ctx.rotate(sd * (.9 + sway)); ctx.beginPath(); ctx.ellipse(0, -6, 3.6, 9, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#25502a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -14); ctx.stroke(); ctx.restore(); } // leaves
  ctx.strokeStyle = mixc('#4a8a40', f); ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 12); ctx.quadraticCurveTo(sway * 40, 4, sway * 30, -2); ctx.stroke();
  ctx.save(); ctx.translate(sway * 30, -3); ctx.rotate(sway);
  if (!e.aw) { // a closed bud
    ctx.fillStyle = mixc('#7a5a9a', f); ctx.beginPath(); ctx.ellipse(0, -5, 5.2, 8, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2f2046'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(0, 3); ctx.stroke();
  } else {
    const open = 1 + w * .5 + Math.sin(now / 300) * .05;
    for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate(i * 1.0472 + .2); ctx.fillStyle = mixc(i % 2 ? '#8a5aa8' : '#a468c0', f); ctx.beginPath(); ctx.ellipse(0, -10 * open, 4.4, 8.5 * open, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#2f1f46'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); }
    const pr = 4.2 + w * 4.2, gl = ctx.createRadialGradient(0, 0, 1, 0, 0, pr + 6); gl.addColorStop(0, `rgba(190,255,120,${.7 + w * .3})`); gl.addColorStop(1, 'rgba(120,220,80,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, pr + 6, 0, 6.283); ctx.fill();
    ctx.fillStyle = mixc('#a8e060', f); ctx.beginPath(); ctx.arc(0, 0, pr, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#3a5a20'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#5a8a30'; ctx.beginPath(); ctx.arc(-1.3, -1, .9, 0, 6.283); ctx.arc(1.5, .8, .8, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}
function drawToad(e, r, now, f) { // the Bog Toad: crouches, then leaps; it is drawn up in the air (its shadow stays on the ground) while it jumps
  const k = r / 11, w = e.wf || 0, air = e.sx === 4, s = e.spf || 0, lift = air ? Math.sin(Math.PI * s) * 24 : 0;
  ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round'; if (Math.cos(e.a) < 0) ctx.scale(-1, 1);
  const sq = air ? 1.12 : 1 - w * .26, wd = air ? .92 : 1 + w * .16, breath = Math.sin(now / 420 + e.x) * .5;
  ctx.translate(0, 2 - lift); ctx.scale(wd, sq);
  const body = mixc('#5a7a3a', f), dark = mixc('#3e5a2a', f);
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-8, 5, 6, 4.2 + (air ? 2 : 0), air ? .6 : -.3, 0, 6.283); ctx.fill(); // hind leg
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 11, 8 + breath * .3, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1e3014'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = mixc('#c4cf8a', f); ctx.beginPath(); ctx.ellipse(3, 3.5, 7, 3.6 + breath * .4, 0, 0, 6.283); ctx.fill(); // belly / throat
  ctx.fillStyle = dark; for (const [x, y, rr] of [[-4, -3, 1.6], [-1, -5, 1.2], [-7, 0, 1.3], [1, -2, 1]]) { ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.283); ctx.fill(); } // warts
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(7, -5, 3.8, 0, 6.283); ctx.arc(3, -6, 3.4, 0, 6.283); ctx.fill(); ctx.stroke(); // eyes bulge on top
  ctx.fillStyle = e.aw ? '#f2e050' : '#a8b070'; ctx.beginPath(); ctx.arc(7.4, -5.2, 2.2, 0, 6.283); ctx.arc(3.2, -6.2, 2, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#14100a'; ctx.fillRect(6.6, -6.6, 1.6, 3.2); ctx.fillRect(2.6, -7.6, 1.5, 3);
  ctx.strokeStyle = '#1e3014'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(4, 1.6); ctx.quadraticCurveTo(10, 3.6, 12, 0.6); ctx.stroke(); // the wide mouth
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(6, 7.5, 3.4, 2, 0, 0, 6.283); ctx.fill(); // front foot
}
function drawSentinel(e, r, now, f) { // the Iron Sentinel: a steel knight; the arc of plate on the side it faces is what turns blows aside
  const k = r / 12, w = e.wf || 0, a = e.a; ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
  const steel = mixc('#9aa2b4', f), steel2 = mixc('#6a7288', f), dark = '#12141c';
  const shield = () => { // an arc of heavy plate across the front, about 63 degrees either side of where it faces (the shielded arc, as the server counts it)
    ctx.save(); ctx.rotate(a);
    ctx.strokeStyle = dark; ctx.lineWidth = 8.4; ctx.beginPath(); ctx.arc(0, 0, 13.5, -1.1, 1.1); ctx.stroke();
    const gr = ctx.createLinearGradient(8, -12, 20, 12); gr.addColorStop(0, mixc('#b8c0d4', f)); gr.addColorStop(.5, steel); gr.addColorStop(1, steel2);
    ctx.strokeStyle = gr; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, 15.6, -1.0, 1.0); ctx.stroke();
    ctx.fillStyle = '#d8dcea'; for (const q of [-.8, -.4, 0, .4, .8]) { ctx.beginPath(); ctx.arc(Math.cos(q) * 13.5, Math.sin(q) * 13.5, 1.1, 0, 6.283); ctx.fill(); }
    ctx.fillStyle = '#e0b84a'; ctx.beginPath(); ctx.arc(13.5, 0, 2.6, 0, 6.283); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1; ctx.stroke(); // a brass boss
    ctx.restore();
  };
  const mace = () => { ctx.save(); ctx.rotate(a + 1.9 - w * 1.9); ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(19, 0); ctx.stroke(); ctx.fillStyle = steel2; ctx.beginPath(); ctx.arc(21, 0, 4.6, 0, 6.283); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.3; ctx.stroke(); ctx.fillStyle = '#d8dcea'; for (let i = 0; i < 6; i++) { const q = i * 1.047; ctx.beginPath(); ctx.arc(21 + Math.cos(q) * 4.8, Math.sin(q) * 4.8, 1, 0, 6.283); ctx.fill(); } ctx.restore(); };
  const back = Math.sin(a) < 0;
  if (back) { mace(); shield(); }
  ctx.fillStyle = steel2; ctx.fillRect(-7, 9, 5, 7); ctx.fillRect(2, 9, 5, 7); // greaves
  ctx.fillStyle = steel2; ctx.beginPath(); ctx.ellipse(0, 0, 10.5, 9.5, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = steel; ctx.beginPath(); ctx.ellipse(0, -2, 8.5, 6, 0, 0, 6.283); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-8, 1); ctx.lineTo(8, 1); ctx.moveTo(0, -7); ctx.lineTo(0, 8); ctx.stroke();
  for (const sd of [-1, 1]) { ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(sd * 11.5, -3, 4.8, 0, 6.283); ctx.fill(); ctx.stroke(); } // pauldrons
  const hx = Math.cos(a) * 1.5, hy = -10 + Math.sin(a) * 1.2;
  ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(hx, hy, 6.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.5; ctx.stroke(); // helm
  ctx.fillStyle = e.aw ? '#ff9a2a' : '#3a2a14'; ctx.fillRect(hx - 4.4 + Math.cos(a) * 1.6, hy - 1.4, 8.8, 2.2); // visor slit
  ctx.fillStyle = mixc('#a8282e', f); ctx.beginPath(); ctx.moveTo(hx - 1.5, hy - 6); ctx.quadraticCurveTo(hx - 6 - Math.cos(a) * 3, hy - 14, hx - 8 - Math.cos(a) * 4, hy - 8); ctx.quadraticCurveTo(hx - 3, hy - 9, hx + 1.5, hy - 6); ctx.fill(); // plume
  if (!back) { mace(); shield(); }
}
function drawCrawler(e, r, now, f) { // the Cinder Crawler: a soot-black beetle with a furnace glowing between its plates
  const k = r / 10, t = now / 90 + e.x * .1, pulse = .6 + .4 * Math.sin(now / 200 + e.y * .1), w = e.wf || 0;
  ctx.scale(k, k); ctx.rotate(e.a); ctx.lineCap = ctx.lineJoin = 'round';
  const gl = ctx.createRadialGradient(0, 0, 3, 0, 0, 20); gl.addColorStop(0, `rgba(255,120,30,${.3 * pulse})`); gl.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#1a1214'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) { const ph = Math.sin(t + i * 2.1 + (sd > 0 ? 0 : Math.PI)); ctx.beginPath(); ctx.moveTo(-3 + i * 5, sd * 5); ctx.lineTo(-5 + i * 5 + ph * 2.5, sd * (10 + Math.abs(ph))); ctx.lineTo(-3 + i * 5 + ph * 4, sd * 12.5); ctx.stroke(); }
  for (const [x, rx, ry] of [[-8, 6.4, 6], [0, 7.4, 7.4], [8, 5.6, 5.6]]) { ctx.fillStyle = mixc('#34292c', f); ctx.beginPath(); ctx.ellipse(x, 0, rx, ry, 0, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#120c0e'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.strokeStyle = `rgba(255,${110 + 60 * pulse | 0},30,.85)`; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x - rx * .5, -ry * .55); ctx.lineTo(x, ry * .15); ctx.lineTo(x + rx * .45, -ry * .4); ctx.stroke(); }
  ctx.fillStyle = e.aw ? `rgba(255,${150 + 80 * w | 0},50,1)` : '#4a3a20'; ctx.beginPath(); ctx.arc(11, -2.6, 1.5, 0, 6.283); ctx.arc(11, 2.6, 1.5, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#8a7a72'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, -3); ctx.lineTo(17 + w * 3, -5.5 - w * 2); ctx.moveTo(12, 3); ctx.lineTo(17 + w * 3, 5.5 + w * 2); ctx.stroke(); // mandibles
  ctx.fillStyle = '#ffb347'; ctx.globalAlpha = .8; for (let i = 0; i < 3; i++) { const q = ((now / 700) + i * .33) % 1; ctx.beginPath(); ctx.arc(-14 - q * 8, (i - 1) * 3, 1.6 * (1 - q) + .4, 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1; // a trail of sparks
}
function drawRevenant(e, r, now, f) { // the Revenant: a shrouded skeleton; when it falls it becomes a heap of bones that twitches faster until it gets up
  const k = r / 9, s = e.spf || 0, w = e.wf || 0; ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
  const bone = mixc('#d8d2bd', f), shade = mixc('#9a937c', f);
  if (e.sx === 3) { // collapsed
    const tw = Math.sin(now / (160 - s * 110)) * s * 1.6;
    ctx.save(); ctx.globalAlpha = .35 + .35 * s; const gl = ctx.createRadialGradient(0, 3, 2, 0, 3, 16 + s * 6); gl.addColorStop(0, 'rgba(150,230,255,.8)'); gl.addColorStop(1, 'rgba(150,230,255,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 3, 16 + s * 6, 0, 6.283); ctx.fill(); ctx.restore();
    ctx.fillStyle = mixc('#4a3a64', f); ctx.beginPath(); ctx.ellipse(0, 6, 11, 4, 0, 0, 6.283); ctx.fill(); // the shroud, crumpled
    ctx.strokeStyle = bone; ctx.lineWidth = 2.6; for (const [x, y, a, l] of [[-5, 4, .4, 7], [4, 7, -.5, 7], [-2, 8, 1.4, 6], [6, 3, 2.2, 5]]) { ctx.beginPath(); ctx.moveTo(x - Math.cos(a + tw * .1) * l, y - Math.sin(a + tw * .1) * l); ctx.lineTo(x + Math.cos(a + tw * .1) * l, y + Math.sin(a + tw * .1) * l); ctx.stroke(); }
    ctx.fillStyle = bone; ctx.beginPath(); ctx.arc(1 + tw * .3, 1 - Math.abs(tw) * .5, 4.6, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1a1612'; ctx.lineWidth = 1; ctx.stroke(); // the skull on top
    ctx.fillStyle = s > .6 ? '#8ff2ff' : '#1a1612'; ctx.beginPath(); ctx.arc(-.6 + tw * .3, .6, 1.1, 0, 6.283); ctx.arc(2.8 + tw * .3, .6, 1.1, 0, 6.283); ctx.fill();
    return;
  }
  const t = Math.sin(now / 140 + e.x * .1);
  ctx.strokeStyle = bone; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3.6 + t * 1.2, 14); ctx.moveTo(3, 6); ctx.lineTo(3.6 - t * 1.2, 14); ctx.stroke(); // legs
  ctx.fillStyle = mixc('#4a3a64', f); ctx.beginPath(); ctx.moveTo(-8, -5); ctx.lineTo(8, -5); ctx.lineTo(10, 12); for (let i = 0; i < 5; i++) ctx.lineTo(10 - (i + .5) * 4, 12 + (i % 2 ? 1 : 4.5)); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#1c1430'; ctx.lineWidth = 1.2; ctx.stroke(); // tattered shroud
  ctx.strokeStyle = shade; ctx.lineWidth = 1.2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-4.6, -3 + i * 3); ctx.quadraticCurveTo(0, -1.6 + i * 3, 4.6, -3 + i * 3); ctx.stroke(); } // ribs through the rags
  const blade = () => { ctx.save(); ctx.translate(Math.cos(e.a) * 7, Math.sin(e.a) * 3); ctx.rotate(e.a - w * 1.5 + .2); ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, 0); ctx.stroke(); ctx.fillStyle = '#9a9ca8'; ctx.beginPath(); ctx.moveTo(4, -1.5); ctx.lineTo(15, -.5); ctx.lineTo(16, .6); ctx.lineTo(4, 1.5); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#3a3c48'; ctx.lineWidth = .9; ctx.stroke(); ctx.restore(); };
  if (Math.sin(e.a) < 0) blade();
  const hx = Math.cos(e.a) * 1.2, hy = -10 + Math.sin(e.a);
  ctx.fillStyle = bone; ctx.beginPath(); ctx.arc(hx, hy, 5.4, 0, 6.283); ctx.fill(); ctx.strokeStyle = '#1a1612'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillRect(hx - 3, hy + 3, 6, 3);
  ctx.fillStyle = e.aw ? '#8ff2ff' : '#1a1612'; ctx.shadowColor = '#8ff2ff'; ctx.shadowBlur = e.aw ? 5 : 0; ctx.beginPath(); ctx.arc(hx - 2, hy - .4, 1.3, 0, 6.283); ctx.arc(hx + 2, hy - .4, 1.3, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
  if (Math.sin(e.a) >= 0) blade();
}
function drawWraith(e, r, now, f) { // the Wraith: a pale hooded spirit; it fades while it is inside a wall (you cannot shoot it there)
  const k = r / 9, w = e.wf || 0, inWall = isWall(Math.floor(e.x / TILE), Math.floor(e.y / TILE)), t = now / 260 + e.x * .05;
  ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round'; ctx.globalAlpha *= inWall ? .38 + .08 * Math.sin(now / 90) : .8;
  const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, 22); gl.addColorStop(0, 'rgba(160,200,255,.35)'); gl.addColorStop(1, 'rgba(160,200,255,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.283); ctx.fill();
  const body = mixc('#b8c8e8', f); ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-8, -4); ctx.quadraticCurveTo(-9, -15, 0, -15); ctx.quadraticCurveTo(9, -15, 8, -4);
  ctx.lineTo(9, 8); for (let i = 0; i < 5; i++) ctx.lineTo(9 - (i + .5) * 3.6, 10 + Math.sin(t + i * 1.3) * 3 + (i % 2 ? 3 : 0)); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(40,60,110,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = 'rgba(30,40,80,.75)'; ctx.beginPath(); ctx.ellipse(0, -9, 5.4, 6, 0, 0, 6.283); ctx.fill(); // the hood's hollow
  ctx.fillStyle = e.aw ? '#e8ffff' : '#6a7aa0'; ctx.shadowColor = '#bfe8ff'; ctx.shadowBlur = e.aw ? 6 : 0; ctx.beginPath(); ctx.ellipse(-2.2, -9.4, 1.3, 2, 0, 0, 6.283); ctx.ellipse(2.2, -9.4, 1.3, 2, 0, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = body; ctx.lineWidth = 2.4; const reach = 6 + w * 6; // arms reaching toward its prey, claws spread
  for (const sd of [-1, 1]) { const bx = Math.cos(e.a) * reach + sd * 3, by = Math.sin(e.a) * reach * .7 - 2 + sd * 1.5; ctx.beginPath(); ctx.moveTo(sd * 6, -3); ctx.quadraticCurveTo(sd * 8 + Math.cos(e.a) * 4, 0, bx, by); ctx.stroke(); ctx.lineWidth = 1.2; for (const q of [-.5, 0, .5]) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(e.a + q) * 4, by + Math.sin(e.a + q) * 4); ctx.stroke(); } ctx.lineWidth = 2.4; }
}
const ENEMY_DRAW = [drawSlime, drawSkeleton, drawBat, drawOrc, drawWarden, drawShopkeeper, drawArcher, drawCultist, drawBoar, drawImp, drawBlob, drawNecro, drawKing, drawBull, drawLich, drawHag, drawSmith, drawColossus, drawMimic, drawLily, drawToad, drawSentinel, drawCrawler, drawRevenant, drawWraith];
const ENEMY_TOP = [1.1, 1.4, 1.9, 1.25, 1.75, 1.6, 1.4, 1.5, 1.0, 1.7, 1.1, 2.0, 1.15, 1.9, 2.4, 2.1, 1.9, 2.3, 1.5, 1.9, 1.5, 1.9, 1.2, 1.9, 1.9]; // sprite height above centre, in radii (for bars/labels)


// The Crossroads portals: a swirling disc in the palette of the biome behind it, a dashed ring marking where counts as inside, its name, and one pip per
// player standing in it. The tagline appears when you are close; a gold ring fills while everyone holds still.
function drawPortals(now) {
  if (!xroads) return;
  const me = players.get(myId), t = now / 1000, hold = xvotes[2] || 0;
  ctx.save(); ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  xroads.forEach(([, name, pal, tag, x, y], i) => {
    const c = (PALS[pal] || PALS[0]).wl, n = xvotes[i] | 0;
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = rgb(c, 2, .4 + .15 * Math.sin(t * 2 + i)); ctx.lineWidth = 2; ctx.setLineDash([7, 7]); ctx.lineDashOffset = -now / 60;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 32); g.addColorStop(0, rgb(c, 3.4, .95)); g.addColorStop(.55, rgb(c, 2, .7)); g.addColorStop(1, rgb(c, 1, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 32, 0, 6.283); ctx.fill();
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) { const a = t * (1.3 + .35 * k) * (k & 1 ? -1 : 1) + k * 2.09; ctx.strokeStyle = rgb(c, 2.8, .85 - .15 * k); ctx.beginPath(); ctx.arc(0, 0, 9 + k * 7, a, a + 1.6); ctx.stroke(); }
    if (n && hold > 0) { ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 58, -1.5708, -1.5708 + 6.283 * Math.min(1, hold)); ctx.stroke(); }
    ctx.font = '800 14px system-ui'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,8,16,.9)'; ctx.fillStyle = '#fff';
    ctx.strokeText(name, 0, -44); ctx.fillText(name, 0, -44);
    for (let k = 0; k < n; k++) { ctx.fillStyle = '#ffe08a'; ctx.strokeStyle = 'rgba(8,8,16,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc((k - (n - 1) / 2) * 12, 44, 4.5, 0, 6.283); ctx.fill(); ctx.stroke(); }
    if (me && Math.hypot(me.x - x, me.y - y) < 170 && tag) {
      ctx.font = '600 11px system-ui'; const words = tag.split(' '), lines = []; let cur = '';
      for (const w of words) { if (ctx.measureText(cur + ' ' + w).width > 210 && cur) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
      if (cur) lines.push(cur);
      lines.forEach((ln, k) => { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,8,16,.9)'; ctx.fillStyle = '#d8d8ea'; ctx.strokeText(ln, 0, 66 + k * 13); ctx.fillText(ln, 0, 66 + k * 13); });
    }
    ctx.restore();
  });
  ctx.restore();
}
