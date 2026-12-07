// Procedural terrain textures, biome palettes, terrain and fog layers.
// ---------- art: procedural textures, lighting, sprites ----------
const PALS = [
  { fl: [38, 42, 62], wl: [70, 76, 110], moss: [60, 110, 80] },   // slate
  { fl: [38, 52, 46], wl: [64, 90, 78], moss: [80, 140, 70] },    // overgrown
  { fl: [60, 40, 44], wl: [108, 66, 70], moss: [110, 80, 60] },   // blood stone
  { fl: [48, 40, 68], wl: [84, 68, 118], moss: [80, 90, 130] },   // amethyst
  { fl: [64, 58, 50], wl: [112, 102, 86], moss: [96, 104, 62] },  // bone
];
const TS = 64; // atlas resolution (2x a world tile)
let atlas = null, atlasDepth = -1, torches = [];
function srand(seed) { let s = (seed >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const rgb = (c, m = 1, a = 1) => `rgba(${Math.min(255, c[0] * m | 0)},${Math.min(255, c[1] * m | 0)},${Math.min(255, c[2] * m | 0)},${a})`;
const mk = () => { const c = document.createElement('canvas'); c.width = c.height = TS; return c; };
const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixCache = new Map();
const mixc = (h, f) => { // memoised: this used to allocate several strings per sprite per frame
  const q = Math.round(f * 20), key = h + q; let v = mixCache.get(key);
  if (v === undefined) { const c = hexRGB(h), ff = q / 20; v = `rgb(${c.map((x) => x + (255 - x) * ff | 0).join(',')})`; mixCache.set(key, v); }
  return v;
};

// ---- per-biome textures: the Crypt keeps its slate flagstones; the Mire gets mud and fungus, the Forge riveted iron plate, the Ossuary bone tile ----
const tuft = (g, R, col, x, y) => { g.strokeStyle = rgb(col, .8 + R() * .5, .85); g.lineWidth = 1.4; g.lineCap = 'round'; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 1.6, y); g.lineTo(x + k * 3.2 + (R() - .5) * 2, y - 5 - R() * 5); g.stroke(); } };
const shroom = (g, x, y, sc, cap, stem) => { g.fillStyle = stem; g.fillRect(x - 1.6 * sc, y - 4 * sc, 3.2 * sc, 4 * sc); g.fillStyle = cap; g.beginPath(); g.ellipse(x, y - 4.5 * sc, 5.5 * sc, 3.6 * sc, 0, Math.PI, 0); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - 1.8 * sc, y - 6 * sc, .9 * sc, 0, 6.283); g.arc(x + 2 * sc, y - 5.4 * sc, .7 * sc, 0, 6.283); g.fill(); };
function floorMire(P, vi) {
  const c = mk(), g = c.getContext('2d'), R = srand(1000 + vi * 77 + depth * 13);
  const mud = [54 + R() * 8, 58 + R() * 6, 40 + R() * 6];
  g.fillStyle = rgb(mud, 1); g.fillRect(0, 0, TS, TS);
  for (let i = 0; i < 16; i++) { g.fillStyle = R() < .5 ? rgb(mud, 1.25, .35) : rgb(mud, .6, .4); g.beginPath(); g.ellipse(R() * TS, R() * TS, 5 + R() * 11, 3 + R() * 7, R() * 3, 0, 6.283); g.fill(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = R() < .5 ? rgb(mud, 1.7, .2) : rgb(mud, .4, .3); g.fillRect(R() * TS | 0, R() * TS | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0)); }
  if (vi === 2 || vi === 4) for (let i = 0; i < 3; i++) tuft(g, R, P.moss, 6 + R() * 52, 14 + R() * 44);
  if (vi === 5) { g.fillStyle = rgb(mud, .45, .7); g.beginPath(); g.ellipse(TS / 2 + (R() - .5) * 10, TS / 2, 24, 16, R(), 0, 6.283); g.fill(); }
  if (vi === 6) for (let i = 0; i < 9; i++) { g.fillStyle = rgb(P.moss, .75 + R() * .5, .5); g.beginPath(); g.arc(R() * TS, R() * TS, 3 + R() * 7, 0, 6.283); g.fill(); }
  if (vi === 7) for (let i = 0; i < 3; i++) shroom(g, 12 + R() * 40, 24 + R() * 30, .8 + R() * .6, ['#b8704a', '#a8627a', '#c8a050'][i % 3], '#d8d0b8');
  if (vi === 8) { // muddy (brown) water: the poison puddles are green, so the two are never confused
    g.fillStyle = 'rgba(72,54,30,.9)'; g.beginPath(); g.ellipse(TS / 2, TS / 2, 21, 13, .25, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(214,190,140,.35)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(TS / 2 - 2, TS / 2 - 2, 14, 7, .25, 3.4, 5.2); g.stroke();
  }
  if (vi === 9) for (let i = 0; i < 5; i++) { const x = 8 + R() * 48, y = 28 + R() * 28; g.strokeStyle = rgb(P.moss, .6 + R() * .4, .9); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 4, y - 14 - R() * 8); g.stroke(); g.fillStyle = '#6a4a2a'; g.fillRect(x - 1.2 + (R() - .5) * 2, y - 20 - R() * 4, 2.6, 6); }
  return c;
}
function floorForge(P, vi) {
  const c = mk(), g = c.getContext('2d'), R = srand(1000 + vi * 77 + depth * 13);
  const fe = [56, 47, 49], sh = .9 + R() * .2;
  g.fillStyle = rgb(fe, sh); g.fillRect(0, 0, TS, TS);
  g.fillStyle = rgb(fe, sh * 1.5, .45); g.fillRect(1, 1, TS - 2, 2); g.fillRect(1, 1, 2, TS - 2);
  g.fillStyle = rgb(fe, .35, .9); g.fillRect(0, TS - 3, TS, 3); g.fillRect(TS - 3, 0, 3, TS);
  g.strokeStyle = rgb(fe, .55, .8); g.lineWidth = 1.5; g.strokeRect(8, 8, TS - 16, TS - 16);
  for (const [x, y] of [[13, 13], [TS - 13, 13], [13, TS - 13], [TS - 13, TS - 13]]) { g.fillStyle = rgb(fe, .4); g.beginPath(); g.arc(x + .8, y + 1, 2.6, 0, 6.283); g.fill(); g.fillStyle = rgb(fe, 1.7); g.beginPath(); g.arc(x, y, 2.3, 0, 6.283); g.fill(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = R() < .5 ? rgb(fe, 1.7, .2) : rgb(fe, .35, .3); g.fillRect(R() * TS | 0, R() * TS | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0)); }
  if (vi % 2 === 0) { g.strokeStyle = rgb(fe, .45, .7); g.lineWidth = 1; g.beginPath(); const y = 20 + R() * 24; g.moveTo(10, y); g.lineTo(TS - 10, y + (R() - .5) * 6); g.stroke(); }
  if (vi === 5) { // a glowing crack
    let x = 12 + R() * 40, y = 6; const pts = [[x, y]]; for (let i = 0; i < 6; i++) { x += (R() - .5) * 18; y += 7 + R() * 6; pts.push([x, y]); }
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,90,20,.28)'; g.lineWidth = 6; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
    g.strokeStyle = 'rgba(255,190,80,.9)'; g.lineWidth = 1.6; g.stroke();
  }
  if (vi === 6) { // a floor grate with the furnace glowing underneath
    g.fillStyle = '#120a08'; g.fillRect(12, 12, TS - 24, TS - 24);
    const gr = g.createLinearGradient(0, 12, 0, TS - 12); gr.addColorStop(0, 'rgba(255,150,50,.85)'); gr.addColorStop(1, 'rgba(255,70,20,.7)'); g.fillStyle = gr; g.fillRect(12, 12, TS - 24, TS - 24);
    g.fillStyle = rgb(fe, .8); for (let i = 0; i < 6; i++) g.fillRect(12, 15 + i * 6.4, TS - 24, 3.6);
    g.strokeStyle = rgb(fe, 1.4); g.lineWidth = 2; g.strokeRect(12, 12, TS - 24, TS - 24);
  }
  if (vi === 7) for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${20 + R() * 20 | 0},${18 + R() * 16 | 0},${20 + R() * 16 | 0},.55)`; g.beginPath(); g.ellipse(R() * TS, R() * TS, 2 + R() * 6, 1.5 + R() * 4, R() * 3, 0, 6.283); g.fill(); if (i % 4 === 0) { g.fillStyle = 'rgba(255,130,40,.8)'; g.fillRect(R() * TS | 0, R() * TS | 0, 2, 2); } }
  if (vi === 8) { g.fillStyle = 'rgba(8,6,8,.45)'; g.beginPath(); g.ellipse(TS / 2 + (R() - .5) * 12, TS / 2 + (R() - .5) * 12, 17 + R() * 8, 10 + R() * 6, R() * 3, 0, 6.283); g.fill(); }
  if (vi === 9) { // a cog left lying about
    g.save(); g.translate(TS * (.35 + R() * .3), TS * (.35 + R() * .3)); g.rotate(R() * 6); g.fillStyle = rgb(fe, .6); g.strokeStyle = rgb(fe, .3); g.lineWidth = 1.4;
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * .3927, rr = i % 2 ? 11 : 15; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke();
    g.fillStyle = rgb(fe, 1.25); g.beginPath(); g.arc(0, 0, 5.5, 0, 6.283); g.fill(); g.fillStyle = '#0c0808'; g.beginPath(); g.arc(0, 0, 2.6, 0, 6.283); g.fill(); g.restore();
  }
  return c;
}
function floorOssuary(P, vi) { // 0/2 dark tile, 1/3 light tile (laid as a chequerboard), 4 dark with bones, 5 light cracked, 6 a skull set in the floor, 7 loose bones, 8 a rune circle, 9 rubble
  const c = mk(), g = c.getContext('2d'), R = srand(1000 + vi * 77 + depth * 13);
  const light = vi === 1 || vi === 3 || vi === 5 || vi === 7, bone = [96, 90, 78], sh = (light ? 1.18 : .84) * (.96 + R() * .08);
  g.fillStyle = rgb(bone, sh); g.fillRect(0, 0, TS, TS);
  g.fillStyle = rgb(bone, sh * 1.35, .4); g.fillRect(1, 1, TS - 2, 2); g.fillRect(1, 1, 2, TS - 2);
  g.fillStyle = rgb(bone, .38, .85); g.fillRect(0, TS - 3, TS, 3); g.fillRect(TS - 3, 0, 3, TS);
  for (let i = 0; i < 46; i++) { g.fillStyle = R() < .5 ? rgb(bone, 1.6, .2) : rgb(bone, .35, .3); g.fillRect(R() * TS | 0, R() * TS | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0)); }
  if (vi === 2 || vi === 3) { g.strokeStyle = rgb(bone, .4, .55); g.lineWidth = 1; g.beginPath(); g.moveTo(5, 18 + R() * 28); g.lineTo(TS - 5, 18 + R() * 28); g.stroke(); }
  const boneAt = (x, y, a, len) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = '#d8d2bd'; g.fillStyle = '#d8d2bd'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len, 0); g.stroke(); for (const sx of [-len, len]) { g.beginPath(); g.arc(sx, -1.7, 2.3, 0, 6.283); g.arc(sx, 1.7, 2.3, 0, 6.283); g.fill(); } g.restore(); };
  if (vi === 4) { boneAt(14 + R() * 12, 16 + R() * 12, R() * 3, 8); boneAt(34 + R() * 14, 38 + R() * 12, R() * 3, 6); }
  if (vi === 5) { g.strokeStyle = rgb(bone, .3, .9); g.lineWidth = 1.4; g.beginPath(); let x = 12 + R() * 40, y = 0; g.moveTo(x, y); for (let i = 0; i < 5; i++) { x += (R() - .5) * 16; y += 7 + R() * 8; g.lineTo(x, y); } g.stroke(); }
  if (vi === 6) { // a skull set into the paving
    const cx = TS / 2, cy = TS / 2; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx + 1.5, cy + 3, 14, 12, 0, 0, 6.283); g.fill();
    g.fillStyle = '#d9d3bc'; g.beginPath(); g.arc(cx, cy - 2, 12, 0, 6.283); g.fill(); g.fillRect(cx - 7, cy + 5, 14, 8);
    g.fillStyle = '#14110e'; g.beginPath(); g.arc(cx - 4.5, cy - 2, 3.4, 0, 6.283); g.arc(cx + 4.5, cy - 2, 3.4, 0, 6.283); g.fill(); g.beginPath(); g.moveTo(cx, cy + 2); g.lineTo(cx - 2, cy + 6); g.lineTo(cx + 2, cy + 6); g.fill();
    g.strokeStyle = '#14110e'; g.lineWidth = 1; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * 2.6, cy + 8); g.lineTo(cx + i * 2.6, cy + 13); g.stroke(); }
  }
  if (vi === 7) { boneAt(TS * .4, TS * .45, .6, 13); boneAt(TS * .55, TS * .55, -.5, 12); }
  if (vi === 8) { g.strokeStyle = 'rgba(190,170,235,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(TS / 2, TS / 2, 17, 0, 6.283); g.stroke(); g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -1.5708 + i * 2.513; g.lineTo(TS / 2 + Math.cos(a) * 17, TS / 2 + Math.sin(a) * 17); } g.closePath(); g.stroke(); }
  if (vi === 9) for (let i = 0; i < 6; i++) { const x = 8 + R() * 48, y = 8 + R() * 48, r = 2 + R() * 4; g.fillStyle = rgb(bone, .35, .9); g.beginPath(); g.ellipse(x + 1, y + 2, r + 1, r * .6, 0, 0, 6.283); g.fill(); g.fillStyle = rgb(bone, 1.5 + R() * .4); g.beginPath(); g.moveTo(x - r, y + 1); g.lineTo(x - r * .3, y - r); g.lineTo(x + r, y - r * .2); g.lineTo(x + r * .6, y + r * .8); g.closePath(); g.fill(); }
  return c;
}
function wallBiome(P, vi, ex, bs) { // top surface 40 px + front face 24 px (ex), or the plain top of an inner wall
  const c = mk(), g = c.getContext('2d'), R = srand(5000 + vi * 31 + (ex ? 7 : 0) + depth * 17);
  const topH = ex ? 40 : TS, shade = ex ? 1 : .78;
  const tc = bs === 'mire' ? [64, 54, 40] : bs === 'forge' ? [50, 46, 54] : [156, 148, 124];
  g.fillStyle = rgb(tc, shade * (.95 + R() * .12)); g.fillRect(0, 0, TS, topH);
  if (bs === 'mire') for (let i = 0; i < 12; i++) { g.fillStyle = R() < .6 ? rgb(tc, shade * (R() < .5 ? 1.3 : .65), .4) : rgb(P.moss, shade * (.6 + R() * .4), .45); g.beginPath(); g.ellipse(R() * TS, R() * topH, 4 + R() * 9, 3 + R() * 6, R() * 3, 0, 6.283); g.fill(); }
  if (bs === 'forge') { g.strokeStyle = rgb(tc, shade * .5, .8); g.lineWidth = 1.5; g.strokeRect(2, 2, TS - 4, topH - 4); g.lineCap = 'round'; for (let k = 0; k < 2; k++) { g.strokeStyle = `rgba(255,${100 + R() * 50 | 0},30,${ex ? .55 : .35})`; g.lineWidth = 1.5; g.beginPath(); let x = R() * TS, y = R() * topH; g.moveTo(x, y); for (let i = 0; i < 3; i++) { x += (R() - .5) * 26; y += (R() - .5) * 18; g.lineTo(Math.max(1, Math.min(TS - 1, x)), Math.max(1, Math.min(topH - 1, y))); } g.stroke(); } }
  if (bs === 'ossuary') { for (let i = 0; i < 5; i++) { g.fillStyle = rgb(tc, shade * 1.25, .55); g.beginPath(); g.ellipse(R() * TS, R() * topH, 5 + R() * 7, 1.8, R() * 3, 0, 6.283); g.fill(); } g.fillStyle = rgb(tc, shade * .55, .8); g.fillRect(0, 12 + (R() * 20 | 0), TS, 1.5); g.fillRect(14 + (R() * 36 | 0), 0, 1.5, topH); }
  for (let i = 0; i < 34; i++) { g.fillStyle = R() < .5 ? rgb(tc, shade * 1.5, .2) : rgb(tc, shade * .4, .3); g.fillRect(R() * TS | 0, R() * topH | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0)); }
  if (ex) {
    g.fillStyle = rgb(tc, 1.5, .55); g.fillRect(0, topH - 3, TS, 2);
    const fh = TS - topH;
    if (bs === 'mire') { // packed earth with roots and dripping moss
      g.fillStyle = rgb([40, 33, 25], 1); g.fillRect(0, topH, TS, fh);
      for (let i = 0; i < 30; i++) { g.fillStyle = R() < .5 ? 'rgba(140,110,70,.25)' : 'rgba(0,0,0,.3)'; g.fillRect(R() * TS | 0, topH + R() * fh | 0, 2 + (R() * 3 | 0), 1 + (R() * 2 | 0)); }
      g.lineCap = 'round'; for (let k = 0; k < 3; k++) { g.strokeStyle = k % 2 ? '#5a4128' : '#6e5232'; g.lineWidth = 2 + R(); g.beginPath(); let x = 6 + k * 22 + R() * 10, y = topH; g.moveTo(x, y); g.bezierCurveTo(x + (R() - .5) * 14, y + 8, x + (R() - .5) * 14, y + 14, x + (R() - .5) * 18, TS); g.stroke(); }
      for (let i = 0; i < 6; i++) { g.fillStyle = rgb(P.moss, .7 + R() * .5, .8); const x = R() * TS, hh = 3 + R() * 8; g.fillRect(x, topH, 3 + R() * 3, hh); g.beginPath(); g.arc(x + 2, topH + hh, 2.6, 0, 6.283); g.fill(); }
    } else if (bs === 'forge') { // riveted iron plates, with the furnace glow seeping out along the foot
      g.fillStyle = rgb([24, 22, 28], 1); g.fillRect(0, topH, TS, fh);
      for (let x = 0; x < TS; x += 32) { const m = .85 + R() * .2; g.fillStyle = rgb([64, 58, 66], m); g.fillRect(x + 1, topH + 1, 30, fh - 2); g.fillStyle = rgb([64, 58, 66], m * 1.4, .5); g.fillRect(x + 1, topH + 1, 30, 1.5);
        for (const [rx, ry] of [[x + 5, topH + 5], [x + 27, topH + 5], [x + 5, TS - 10], [x + 27, TS - 10]]) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(rx + .7, ry + .8, 1.9, 0, 6.283); g.fill(); g.fillStyle = 'rgba(210,205,220,.8)'; g.beginPath(); g.arc(rx, ry, 1.7, 0, 6.283); g.fill(); } }
      const gl = g.createLinearGradient(0, TS - 12, 0, TS); gl.addColorStop(0, 'rgba(255,110,30,0)'); gl.addColorStop(1, 'rgba(255,150,50,.85)'); g.fillStyle = gl; g.fillRect(0, TS - 12, TS, 12);
    } else { // a wall of stacked skulls and long bones
      g.fillStyle = rgb([34, 30, 26], 1); g.fillRect(0, topH, TS, fh);
      g.strokeStyle = '#b9b39e'; g.lineWidth = 2.6; g.lineCap = 'round'; for (const y of [topH + 11.5]) for (let x = 0; x < TS; x += 22) { g.beginPath(); g.moveTo(x + 1, y + (R() - .5) * 2); g.lineTo(x + 21, y + (R() - .5) * 2); g.stroke(); }
      for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
        const x = (row ? 16 : 8) + i * 16 + (R() - .5) * 2, y = topH + (row ? 17 : 6.5) + (R() - .5) * 1.5, m = .82 + R() * .22;
        g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(x + .8, y + 1, 5.9, 0, 6.283); g.fill();
        g.fillStyle = `rgb(${222 * m | 0},${214 * m | 0},${190 * m | 0})`; g.beginPath(); g.arc(x, y, 5.6, 0, 6.283); g.fill();
        g.fillStyle = '#16120e'; g.beginPath(); g.arc(x - 2.2, y - .6, 1.6, 0, 6.283); g.arc(x + 2.2, y - .6, 1.6, 0, 6.283); g.fill(); g.fillRect(x - .6, y + 1.4, 1.2, 1.6);
      }
    }
    const gr = g.createLinearGradient(0, topH, 0, TS); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, bs === 'forge' ? 'rgba(0,0,0,.25)' : 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(0, topH, TS, fh);
  }
  return c;
}
function rockBiome(P, vi, bs) { // the breakable obstacle, drawn on top of a floor tile: fungus clump / slag pillar / stone coffin
  const c = mk(), g = c.getContext('2d'), R = srand(9100 + vi * 53 + depth * 11);
  g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.ellipse(32, 52, 24, 7, 0, 0, 6.283); g.fill();
  if (bs === 'mire') {
    const caps = [['#b8604a', '#d8cdb0'], ['#8f6aa8', '#d8d2c0'], ['#c8a050', '#d8cdb0']][vi % 3];
    for (const [x, y, sc] of [[20, 52, 1.9], [44, 52, 2.2], [32, 56, 2.9]]) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 2, y, 5 * sc, 1.6 * sc, 0, 0, 6.283); g.fill(); shroom(g, x, y, sc, caps[0], caps[1]); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y - 4.5 * sc, 5.5 * sc, 3.6 * sc, 0, Math.PI, 0); g.stroke(); }
    return c;
  }
  if (bs === 'forge') { // a slag pillar: a squat iron-bound column with a hot seam
    const gr = g.createLinearGradient(14, 0, 50, 0); gr.addColorStop(0, '#6a626e'); gr.addColorStop(.45, '#46414c'); gr.addColorStop(1, '#25222a');
    g.fillStyle = gr; g.beginPath(); g.roundRect(14, 14, 36, 40, 7); g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(8,6,10,.8)'; g.stroke();
    g.fillStyle = '#8a8294'; g.beginPath(); g.ellipse(32, 14, 18, 7, 0, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(8,6,10,.8)'; g.stroke();
    g.fillStyle = '#2a262e'; g.beginPath(); g.ellipse(32, 14, 11, 4, 0, 0, 6.283); g.fill();
    if (vi === 1) { g.fillStyle = 'rgba(255,120,40,.9)'; g.beginPath(); g.ellipse(32, 14, 8, 2.8, 0, 0, 6.283); g.fill(); } // a hot cap
    for (const y of [26, 42]) { g.fillStyle = '#5a5460'; g.fillRect(14, y, 36, 4); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(14, y, 36, 1.2); }
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,90,20,.3)'; g.lineWidth = 5; g.beginPath(); g.moveTo(24, 31); g.lineTo(27, 38); g.lineTo(23, 47); g.stroke(); g.strokeStyle = 'rgba(255,190,80,.95)'; g.lineWidth = 1.5; g.stroke();
    return c;
  }
  // ossuary: a stone coffin seen from above, with a carved lid
  const gr = g.createLinearGradient(0, 8, 0, 56); gr.addColorStop(0, '#b4ad98'); gr.addColorStop(1, '#6c6656');
  g.fillStyle = gr; g.beginPath(); g.moveTo(21, 8); g.lineTo(43, 8); g.lineTo(52, 20); g.lineTo(46, 55); g.lineTo(18, 55); g.lineTo(12, 20); g.closePath(); g.fill();
  g.lineJoin = 'round'; g.lineWidth = 2.5; g.strokeStyle = 'rgba(10,8,6,.75)'; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(24, 14); g.lineTo(40, 14); g.lineTo(46, 22); g.lineTo(41, 50); g.lineTo(23, 50); g.lineTo(18, 22); g.closePath(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(21, 8); g.lineTo(32, 8); g.lineTo(24, 30); g.lineTo(13, 22); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(30,26,20,.8)'; g.lineWidth = 2.4; g.lineCap = 'round';
  if (vi === 0) { g.beginPath(); g.moveTo(32, 20); g.lineTo(32, 42); g.moveTo(24, 27); g.lineTo(40, 27); g.stroke(); }
  else if (vi === 1) { g.fillStyle = 'rgba(30,26,20,.8)'; g.beginPath(); g.arc(32, 28, 6.5, 0, 6.283); g.fill(); g.fillStyle = '#c4bda6'; g.beginPath(); g.arc(30, 28, 1.6, 0, 6.283); g.arc(34, 28, 1.6, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(30,26,20,.8)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(26, 40); g.lineTo(38, 40); g.moveTo(26, 45); g.lineTo(38, 45); g.stroke(); }
  else { g.lineWidth = 1.4; g.beginPath(); g.moveTo(26, 12); g.lineTo(30, 26); g.lineTo(27, 36); g.lineTo(33, 52); g.stroke(); g.fillStyle = '#d6d0ba'; g.beginPath(); g.arc(46, 52, 2.6, 0, 6.283); g.arc(49, 49, 2.2, 0, 6.283); g.fill(); g.strokeStyle = '#d6d0ba'; g.lineWidth = 3; g.beginPath(); g.moveTo(46, 52); g.lineTo(56, 44); g.stroke(); }
  return c;
}

function buildFloor(P, vi) {
  const bs = biome && biome[0]; if (bs === 'mire') return floorMire(P, vi); if (bs === 'forge') return floorForge(P, vi); if (bs === 'ossuary') return floorOssuary(P, vi);
  const c = mk(), g = c.getContext('2d'), R = srand(1000 + vi * 77 + depth * 13);
  const sh = .9 + R() * .25;
  g.fillStyle = rgb(P.fl, sh); g.fillRect(0, 0, TS, TS);
  g.fillStyle = rgb(P.fl, sh * 1.4, .5); g.fillRect(1, 1, TS - 2, 2); g.fillRect(1, 1, 2, TS - 2);
  g.fillStyle = rgb(P.fl, .4, .85); g.fillRect(0, TS - 3, TS, 3); g.fillRect(TS - 3, 0, 3, TS);
  if (vi % 2 === 0) { g.fillStyle = rgb(P.fl, .5, .55); g.fillRect(3, TS / 2 + (R() * 10 - 5 | 0), TS - 6, 1.5); }
  for (let i = 0; i < 50; i++) {
    g.fillStyle = R() < .5 ? rgb(P.fl, 1.6, .22) : rgb(P.fl, .35, .3);
    g.fillRect(R() * TS | 0, R() * TS | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0));
  }
  if (vi === 5) {
    g.strokeStyle = rgb(P.fl, .28, .9); g.lineWidth = 1.3; g.beginPath();
    let x = 10 + R() * 44, y = R() * 14; g.moveTo(x, y);
    for (let i = 0; i < 5; i++) { x += (R() - .5) * 18; y += 6 + R() * 8; g.lineTo(x, y); }
    g.stroke();
  }
  if (vi === 6) for (let i = 0; i < 8; i++) {
    g.fillStyle = rgb(P.moss, .85 + R() * .5, .5);
    g.beginPath(); g.arc(R() < .5 ? R() * 16 : TS - R() * 16, R() * TS, 4 + R() * 8, 0, 6.283); g.fill();
  }
  if (vi === 7) {
    g.save(); g.translate(TS * (.35 + R() * .3), TS * (.4 + R() * .2)); g.rotate(R() * 3);
    g.strokeStyle = '#cfcab8'; g.lineWidth = 3; g.lineCap = 'round'; g.fillStyle = '#cfcab8';
    for (const a of [0, .9]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke(); g.beginPath(); g.arc(-12, 0, 3, 0, 6.283); g.arc(12, 0, 3, 0, 6.283); g.fill(); g.restore(); }
    g.fillStyle = '#ddd8c6'; g.beginPath(); g.arc(9, -11, 6, 0, 6.283); g.fill();
    g.fillStyle = '#1a1a24'; g.beginPath(); g.arc(7, -12, 1.5, 0, 6.283); g.arc(11, -12, 1.5, 0, 6.283); g.fill();
    g.restore();
  }
  if (vi === 8) {
    g.fillStyle = 'rgba(18,34,70,.62)'; g.beginPath(); g.ellipse(TS / 2, TS / 2, 20, 12, .3, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(150,190,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(TS / 2 - 2, TS / 2 - 2, 14, 7, .3, 3.4, 5.2); g.stroke();
  }
  if (vi === 9) for (let i = 0; i < 5; i++) {
    const x = 8 + R() * 48, y = 8 + R() * 48, r = 2 + R() * 4;
    g.fillStyle = rgb(P.fl, .35, .9); g.beginPath(); g.ellipse(x + 1, y + 2, r + 1, r * .6, 0, 0, 6.283); g.fill();
    g.fillStyle = rgb(P.fl, 1.5 + R() * .4); g.beginPath(); g.moveTo(x - r, y + 1); g.lineTo(x - r * .3, y - r); g.lineTo(x + r, y - r * .2); g.lineTo(x + r * .6, y + r * .8); g.closePath(); g.fill();
  }
  return c;
}

function buildWall(P, vi, ex) {
  const bs = biome && biome[0]; if (bs === 'mire' || bs === 'forge' || bs === 'ossuary') return wallBiome(P, vi, ex, bs);
  const c = mk(), g = c.getContext('2d'), R = srand(5000 + vi * 31 + (ex ? 7 : 0) + depth * 17);
  const topH = ex ? 40 : TS, shade = ex ? 1 : .78;
  g.fillStyle = rgb(P.wl, shade * (.95 + R() * .12)); g.fillRect(0, 0, TS, topH);
  g.fillStyle = rgb(P.wl, shade * .55, .8);
  g.fillRect(0, 10 + (R() * 20 | 0), TS, 1.5); g.fillRect(12 + (R() * 40 | 0), 0, 1.5, topH);
  for (let i = 0; i < 34; i++) {
    g.fillStyle = R() < .5 ? rgb(P.wl, shade * 1.5, .2) : rgb(P.wl, shade * .4, .3);
    g.fillRect(R() * TS | 0, R() * topH | 0, 1 + (R() * 2 | 0), 1 + (R() * 2 | 0));
  }
  if (ex) {
    g.fillStyle = rgb(P.wl, 1.5, .6); g.fillRect(0, topH - 3, TS, 2);
    const fh = TS - topH, bh = fh / 2;
    g.fillStyle = rgb(P.wl, .3); g.fillRect(0, topH, TS, fh);
    for (let r = 0; r < 2; r++) for (let x = r % 2 ? -16 : 0; x < TS; x += 32) {
      const m = .5 + R() * .18;
      g.fillStyle = rgb(P.wl, m); g.fillRect(x + 1, topH + r * bh + 1, 30, bh - 2);
      g.fillStyle = rgb(P.wl, m * 1.35, .5); g.fillRect(x + 1, topH + r * bh + 1, 30, 1.5);
    }
    const gr = g.createLinearGradient(0, topH, 0, TS); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = gr; g.fillRect(0, topH, TS, fh);
  }
  return c;
}

function buildRock(P, vi) { // a breakable boulder, drawn on top of a floor tile
  { const bs = biome && biome[0]; if (bs === 'mire' || bs === 'forge' || bs === 'ossuary') return rockBiome(P, vi, bs); }
  const c = mk(), g = c.getContext('2d'), R = srand(9100 + vi * 53 + depth * 11);
  const base = [(P.wl[0] + 125) / 2, (P.wl[1] + 108) / 2, (P.wl[2] + 96) / 2];
  g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.ellipse(32, 50, 25, 8, 0, 0, 6.283); g.fill();
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + R() * .3, rad = 21 + R() * 7; pts.push([32 + Math.cos(a) * rad * 1.05, 35 + Math.sin(a) * rad * .8]); }
  const path = () => { g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); };
  const gr = g.createLinearGradient(14, 12, 48, 58); gr.addColorStop(0, rgb(base, 1.5)); gr.addColorStop(.55, rgb(base, 1)); gr.addColorStop(1, rgb(base, .55));
  path(); g.fillStyle = gr; g.fill(); g.lineJoin = 'round'; g.lineWidth = 2.5; g.strokeStyle = 'rgba(8,8,14,.7)'; g.stroke();
  g.save(); path(); g.clip();
  g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(12, 30); g.lineTo(30, 8); g.lineTo(52, 22); g.lineTo(34, 30); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(20, 60); g.lineTo(34, 38); g.lineTo(60, 44); g.lineTo(60, 60); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.4; g.beginPath();
  for (let k = 0; k < 3; k++) { let x = 14 + R() * 36, y = 14 + R() * 12; g.moveTo(x, y); for (let j = 0; j < 3; j++) { x += (R() - .5) * 14; y += 6 + R() * 6; g.lineTo(x, y); } }
  g.stroke();
  if (vi === 1) { g.fillStyle = rgb(P.moss, .9, .6); for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(18 + R() * 30, 16 + R() * 10, 5 + R() * 5, 2.5 + R() * 2, 0, 0, 6.283); g.fill(); } }
  g.restore();
  return c;
}
function buildShrine() { // an unbreakable stone shrine filling its niche: a carved block with a glowing basin and a rune
  const c = mk(), g = c.getContext('2d');
  const stone = (x, y, w, h, r, a, b) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  stone(6, 44, 52, 14, 3, '#6a7388', '#454b5c');      // plinth
  stone(11, 14, 42, 34, 5, '#8c96ac', '#59607a');     // body
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(11, 14, 42, 34, 5); g.stroke();
  stone(8, 8, 48, 10, 4, '#a6b0c6', '#6d758c');       // cap
  g.fillStyle = '#0c2430'; g.beginPath(); g.ellipse(32, 30, 13, 7, 0, 0, 6.283); g.fill(); // basin
  g.strokeStyle = '#7fd8ee'; g.lineWidth = 1.6; g.stroke();
  g.fillStyle = 'rgba(120,225,255,.5)'; g.beginPath(); g.ellipse(32, 30, 9, 4.5, 0, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(150,235,255,.85)'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); // a carved rune
  g.moveTo(32, 36); g.lineTo(32, 45); g.moveTo(27, 40); g.lineTo(32, 36); g.lineTo(37, 40); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(14, 16, 3, 28);
  return c;
}
function buildGate() { // an iron portcullis over the doorway: [bars running up-down, bars running left-right]; the floor shows through
  const v = mk(), g = v.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, TS, TS);
  const bar = (x) => { const gr = g.createLinearGradient(x, 0, x + 6, 0); gr.addColorStop(0, '#9aa0b4'); gr.addColorStop(.5, '#6a7088'); gr.addColorStop(1, '#3a3f52'); g.fillStyle = gr; g.fillRect(x, 3, 6, TS - 6); g.fillStyle = '#c4c9dc'; g.beginPath(); g.moveTo(x, 3); g.lineTo(x + 3, 0); g.lineTo(x + 6, 3); g.fill(); };
  for (const x of [8, 20, 32, 44, 54]) bar(x - 3);
  g.fillStyle = '#4a4f66'; g.fillRect(2, 12, TS - 4, 5); g.fillRect(2, TS - 20, TS - 4, 5);
  g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(2, 12, TS - 4, 1.5); g.fillRect(2, TS - 20, TS - 4, 1.5);
  g.fillStyle = '#d8b24a'; g.beginPath(); g.roundRect(TS / 2 - 6, TS / 2 - 7, 12, 14, 3); g.fill(); g.strokeStyle = '#6a4f10'; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = '#2a1e06'; g.beginPath(); g.arc(TS / 2, TS / 2 - 1, 2, 0, 6.283); g.fill(); g.fillRect(TS / 2 - 1, TS / 2, 2, 4);
  const h = mk(), hg = h.getContext('2d'); hg.translate(TS / 2, TS / 2); hg.rotate(Math.PI / 2); hg.drawImage(v, -TS / 2, -TS / 2);
  return [v, h];
}
function buildCrack(vi) { // a hairline crack drawn over a wall tile: the only hint that a wall can be bombed (some are decoys)
  const c = mk(), g = c.getContext('2d'), R = srand(333 + vi * 29), path = new Path2D();
  let x = 18 + R() * 28, y = 3; path.moveTo(x, y);
  while (y < TS - 5) {
    y += 5 + R() * 8; x = Math.max(8, Math.min(TS - 8, x + (R() - .5) * 16)); path.lineTo(x, y);
    if (R() < .3) { path.lineTo(x + (R() - .5) * 20, y + 6 + R() * 8); path.moveTo(x, y); }
  }
  g.lineCap = g.lineJoin = 'round';
  g.save(); g.translate(1.5, 1); g.strokeStyle = 'rgba(210,215,255,.2)'; g.lineWidth = 3; g.stroke(path); g.restore();
  g.strokeStyle = 'rgba(6,6,12,.72)'; g.lineWidth = 1.7; g.stroke(path);
  return c;
}

function ensureAtlas() {
  const key = depth * 10 + (biome ? biome[2] : 9);
  if (atlasDepth === key) return;
  atlasDepth = key;
  const P = PALS[biome ? biome[2] : (depth - 1) % PALS.length];
  atlas = { f: [], wx: [], wi: [], rock: [], crack: [], shrine: null, gate: null };
  for (let i = 0; i < 10; i++) atlas.f.push(buildFloor(P, i));
  for (let i = 0; i < 4; i++) { atlas.wx.push(buildWall(P, i, true)); atlas.wi.push(buildWall(P, i, false)); }
  for (let i = 0; i < 3; i++) atlas.rock.push(buildRock(P, i));
  for (let i = 0; i < 2; i++) atlas.crack.push(buildCrack(i));
  atlas.shrine = buildShrine(); atlas.gate = buildGate();
}

function buildTorches() {
  torches = [];
  for (let ty = 0; ty < H - 1; ty++) for (let tx = 0; tx < W; tx++) {
    if (grid[ty * W + tx] !== 1 || grid[(ty + 1) * W + tx] !== 0 || hash(tx, ty) % 6 !== 0 || crack.has(ty * W + tx)) continue;
    if (torches.some((t) => Math.abs(t.tx - tx) + Math.abs(t.ty - ty) < 6)) continue;
    torches.push({ tx, ty, ph: (hash(ty, tx) % 628) / 100 });
  }
}

function drawTorch(t, now, v) {
  const fl = Math.sin(now / 90 + t.ph) * .6 + Math.sin(now / 37 + t.ph * 2) * .4;
  ctx.save(); ctx.translate(t.tx * TILE + 16, t.ty * TILE + 17); ctx.globalAlpha = v ? 1 : .6;
  ctx.fillStyle = '#2a2018'; ctx.fillRect(-1.5, 3, 3, 8);
  ctx.fillStyle = '#5a4630'; ctx.fillRect(-4, 2, 8, 2.5);
  const h = 7 + fl * 1.5;
  const flame = (w, hh, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-w, 2); ctx.quadraticCurveTo(-w * 1.4, -hh * .4, fl * .8, -hh); ctx.quadraticCurveTo(w * 1.4, -hh * .4, w, 2); ctx.closePath(); ctx.fill(); };
  flame(3.4, h + 1, '#ff7a1a'); flame(2.3, h - 1.5, '#ffc94d'); flame(1.2, h - 4, '#fff3b0');
  ctx.restore();
}

// ---- cached rendering: terrain chunks (seen tiles only), baked lights, minimap terrain ----
const CH = 8; // terrain chunk = 8x8 tiles, kept at the atlas' native 64px/tile
let chunkCols = 0, chunkCv = [], chunkSeen = null, chunkUsed = null, chunkBox = null, frameNo = 0;
let mmT = null, mmTc = null, mmState = null, mmLast = 0, mmSize = '', mmBig = false;
function resetRender() {
  fogCache.clear(); fogDirty = true; newSeen.length = 0;
  mmT = document.createElement('canvas'); mmT.width = W * 3; mmT.height = H * 3; mmTc = mmT.getContext('2d'); mmState = new Uint8Array(W * H); mmSec = new Uint8Array(W * H);
  chunkCols = Math.ceil(W / CH); const n = chunkCols * Math.ceil(H / CH);
  chunkCv = new Array(n).fill(null); chunkSeen = new Uint8Array(n); chunkUsed = new Uint32Array(n);
  chunkBox = new Int16Array(n * 4); for (let i = 0; i < n; i++) resetBox(i);
  mmLast = 0; mmSize = '';
}
function resetBox(ci) { const b = ci * 4; chunkBox[b] = chunkBox[b + 1] = 32767; chunkBox[b + 2] = chunkBox[b + 3] = -1; }
function growBox(ci, tx, ty) {
  const b = ci * 4;
  if (tx < chunkBox[b]) chunkBox[b] = tx; if (ty < chunkBox[b + 1]) chunkBox[b + 1] = ty;
  if (tx > chunkBox[b + 2]) chunkBox[b + 2] = tx; if (ty > chunkBox[b + 3]) chunkBox[b + 3] = ty;
}

function paintTile(g, tx, ty, ox, oy) { // one tile into a chunk canvas (ox/oy = chunk origin in tiles)
  const i = ty * W + tx, h = hash(tx, ty), X = (tx - ox) * TS, Y = (ty - oy) * TS;
  if (grid[i] === 1) { g.drawImage((!isWall(tx, ty + 1) ? atlas.wx : atlas.wi)[h % 4], X, Y); if (crack.has(i)) g.drawImage(atlas.crack[h % 2], X, Y); return; }
  let m = h % 40, fi = m < 33 ? (m % 8 === 7 ? 5 : m % 5) : m < 35 ? 6 : m === 35 ? 7 : m === 36 ? 8 : m === 37 ? 9 : m % 5;
  if (biome && biome[0] === 'ossuary') { const par = (tx + ty) & 1; fi = m < 30 ? par + 2 * (m & 1) : m < 33 ? 4 + par : m < 37 ? (par ? 7 : 6) : m < 39 ? (par ? 1 : 8) : 9; }
  g.drawImage(atlas.f[fi], X, Y);
  if (isWall(tx, ty - 1)) {
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(X, Y, TS, 8);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(X, Y + 8, TS, 8);
    g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(X, Y + 16, TS, 10);
  }
  if (isWall(tx - 1, ty)) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(X, Y, 8, TS); }
  if (isWall(tx + 1, ty)) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(X + TS - 8, Y, 8, TS); }
  if (grid[i] === 2) g.drawImage(atlas.rock[h % 3], X, Y);
  if (grid[i] === 4) g.drawImage(atlas.shrine, X, Y);
  if (grid[i] === 5) g.drawImage(atlas.gate[isWall(tx - 1, ty) && isWall(tx + 1, ty) ? 0 : 1], X, Y);
}
function buildChunk(rx, ry, ci) { // paints only the tiles the party has seen (unseen tiles stay transparent = black)
  ensureAtlas();
  const c = document.createElement('canvas'); c.width = c.height = CH * TS; const g = c.getContext('2d');
  resetBox(ci);
  for (let ty = ry * CH; ty < Math.min(H, (ry + 1) * CH); ty++) for (let tx = rx * CH; tx < Math.min(W, (rx + 1) * CH); tx++) {
    if (!seen[ty * W + tx]) continue;
    paintTile(g, tx, ty, rx * CH, ry * CH); growBox(ci, tx, ty);
  }
  return c;
}
function paintNewlySeen() { // tiles that just came into view are added to their (already built) chunk
  ensureAtlas();
  for (const i of newSeen) {
    const tx = i % W, ty = (i / W) | 0, rx = (tx / CH) | 0, ry = (ty / CH) | 0, ci = ry * chunkCols + rx;
    chunkSeen[ci] = 1;
    const c = chunkCv[ci];
    if (c) { paintTile(c.getContext('2d'), tx, ty, rx * CH, ry * CH); growBox(ci, tx, ty); }
  }
  newSeen.length = 0;
}

function drawTerrain(cx0, cy0, hx, hy) {
  frameNo++;
  const rx0 = Math.max(0, Math.floor((cx0 - hx) / CH)), rx1 = Math.min(chunkCols - 1, Math.floor((cx0 + hx) / CH));
  const ry0 = Math.max(0, Math.floor((cy0 - hy) / CH)), ry1 = Math.min(Math.ceil(H / CH) - 1, Math.floor((cy0 + hy) / CH));
  for (let ry = ry0; ry <= ry1; ry++) {
    for (let rx = rx0; rx <= rx1; rx++) {
      const ci = ry * chunkCols + rx;
      if (!chunkSeen[ci]) { // a chunk is only built once the party has seen part of it; scan tiles seen before this floor's cache existed
        let any = false;
        for (let ty = ry * CH; ty < Math.min(H, (ry + 1) * CH) && !any; ty++) for (let tx = rx * CH; tx < Math.min(W, (rx + 1) * CH); tx++) if (seen[ty * W + tx]) { any = true; break; }
        if (!any) continue;
        chunkSeen[ci] = 1;
      }
      const c = chunkCv[ci] || (chunkCv[ci] = buildChunk(rx, ry, ci));
      chunkUsed[ci] = frameNo;
      const b = ci * 4, x0 = chunkBox[b], y0 = chunkBox[b + 1], x1 = chunkBox[b + 2], y1 = chunkBox[b + 3];
      if (x1 < 0) continue;
      const w = x1 - x0 + 1, h = y1 - y0 + 1; // only the part of the chunk that has painted tiles
      ctx.drawImage(c, (x0 - rx * CH) * TS, (y0 - ry * CH) * TS, w * TS, h * TS, x0 * TILE, y0 * TILE, w * TILE + .8, h * TILE + .8);
    }
  }
  if (frameNo % 120 === 0) for (let i = 0; i < chunkCv.length; i++) if (chunkCv[i] && frameNo - chunkUsed[i] > 600) chunkCv[i] = null; // free far-away chunks (rebuilt on demand)
}

// Fog, drawn after the lights: never-seen tiles are covered in black (so no glow can leak onto them) and remembered-but-not-visible
// tiles are dimmed. Both are drawn as one rect per horizontal run (the old code drew one rect per tile).
function drawFog(cx0, cy0, hx, hy) {
  const xa = Math.max(0, cx0 - hx), xb = Math.min(W - 1, cx0 + hx);
  for (let ty = Math.max(0, cy0 - hy); ty <= Math.min(H - 1, cy0 + hy); ty++) {
    let run = -1, kind = -1; const row = ty * W;
    for (let tx = xa; tx <= xb + 1; tx++) {
      const k = tx > xb ? -1 : seen[row + tx] === 0 ? 0 : vis[row + tx] === 0 ? 1 : -1; // 0 = unseen, 1 = remembered, -1 = visible
      if (k === kind) continue;
      if (run >= 0) { ctx.fillStyle = kind === 0 ? '#000' : 'rgba(4,5,12,.6)'; ctx.fillRect(run * TILE, ty * TILE, (tx - run) * TILE + .6, TILE + .6); }
      run = k >= 0 ? tx : -1; kind = k;
    }
  }
}

// ---- lights: pre-rendered sprites drawn additively (no per-frame clip paths or gradients) ----
const lightSprites = new Map();
function lightSprite(rad, col) {
  const key = rad + '|' + col; let c = lightSprites.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = rad * 2; const g = c.getContext('2d');
    const gr = g.createRadialGradient(rad, rad, 2, rad, rad, rad); gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, rad * 2, rad * 2); lightSprites.set(key, c);
  }
  return c;
}
// A torch never moves, so its walls-masked glow is baked once into its own sprite, cropped to the tiles it can reach.
const TORCH_RAD = 125, TORCH_PEAK = .46;
const LOOT_GLOW = ['255,210,80', '255,80,110', '255,160,70', '200,130,255', '255,110,170'];
