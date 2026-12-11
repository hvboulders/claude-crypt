// The class guide: every class with its character, its role and the full description. It lives behind a button in the lobby (and in the controls menu),
// so the class picker itself stays short. Also home of drawClassIcon, which draws a class's hero the way the game does, on a small canvas.
const CLS_ROLE = ['Tough front-liner', 'Fast and fragile', 'Healer and lifeline', 'Ranged damage', 'Reach and charge', 'Glass cannon', 'Support', 'Builder and tinkerer', 'Pickpocket and thief', 'Bruiser and jailer', 'Trapper and saboteur', 'Curse-caster'];
function drawClassIcon(cvs, i, size) { // the hero as drawn in the dungeon: a coloured body and its weapon, aimed up and to the right
  const c = CLS[i], dpr = Math.min(2, devicePixelRatio || 1), S = size || 56;
  cvs.width = cvs.height = Math.round(S * dpr); cvs.style.width = cvs.style.height = S + 'px';
  const g = cvs.getContext('2d'); g.setTransform(dpr * S / 64, 0, 0, dpr * S / 64, 0, 0); g.clearRect(0, 0, 64, 64); g.lineCap = 'round';
  const a = -0.62, ca = Math.cos(a), sa = Math.sin(a), px = 20, py = 43, k = 0.92;
  g.save(); g.translate(px, py); g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 9, 11, 4.5, 0, 0, 6.283); g.fill();
  const P = (d, off) => [ca * d - sa * (off || 0), sa * d + ca * (off || 0)]; // a point d along the weapon, off to its side
  if (i === CLS_BARD) { // lute
    g.save(); g.translate(...P(15)); g.rotate(a);
    g.strokeStyle = '#6b4423'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(2, 0); g.lineTo(17, 0); g.stroke(); g.fillStyle = '#5a3a1c'; g.fillRect(15, -2.6, 5, 5.2);
    g.fillStyle = '#d19a5a'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(-1, 0, 6.5, 5, 0, 0, 6.283); g.fill(); g.stroke(); g.fillStyle = '#3a2410'; g.beginPath(); g.arc(-1, 0, 1.8, 0, 6.283); g.fill(); g.restore();
  } else if (i === CLS_ARTIFICER) { // wrench
    const [tx, ty] = P(8 + c.w[0]), [sx, sy] = P(8);
    g.strokeStyle = '#8b6b3a'; g.lineWidth = 6; g.beginPath(); g.moveTo(sx, sy); g.lineTo(tx, ty); g.stroke(); g.strokeStyle = '#d9c6a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx, sy); g.lineTo(tx, ty); g.stroke();
    g.strokeStyle = '#c9ccd8'; g.lineWidth = 3.4;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + ca * 7 + Math.cos(a + 1.57) * 5 * s, ty + sa * 7 + Math.sin(a + 1.57) * 5 * s); g.stroke(); }
    g.save(); g.translate(-ca * 11, -sa * 11); g.fillStyle = '#d9a441'; for (let n = 0; n < 6; n++) { g.rotate(1.0472); g.fillRect(-1.2, -5.5, 2.4, 3); } g.beginPath(); g.arc(0, 0, 3.6, 0, 6.283); g.fill(); g.fillStyle = '#2a2b36'; g.beginPath(); g.arc(0, 0, 1.3, 0, 6.283); g.fill(); g.restore();
  } else if (i === 3) { // bow
    const bx = ca * 11, by = sa * 11;
    g.strokeStyle = '#8b5a2b'; g.lineWidth = 3; g.beginPath(); g.arc(bx, by, 11, a - 1.15, a + 1.15); g.stroke();
    g.strokeStyle = '#e8e8f0'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx + Math.cos(a - 1.15) * 11, by + Math.sin(a - 1.15) * 11); g.lineTo(bx + Math.cos(a + 1.15) * 11, by + Math.sin(a + 1.15) * 11); g.stroke();
    g.strokeStyle = '#d8c39a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx - ca * 12, by - sa * 12); g.lineTo(bx + ca * 12, by + sa * 12); g.stroke(); // a nocked arrow
  } else {
    g.strokeStyle = c.w[2]; g.lineWidth = c.w[1]; g.beginPath(); g.moveTo(...P(8)); g.lineTo(...P(8 + c.w[0])); g.stroke();
    if (i === 2) { g.fillStyle = '#d9b86a'; g.beginPath(); g.arc(...P(28), 5, 0, 6.283); g.fill(); } // mace head
    if (i === 4) { const [tx, ty] = P(8 + c.w[0]); g.fillStyle = '#f2f6ff'; g.beginPath(); g.moveTo(tx + ca * 8, ty + sa * 8); g.lineTo(tx + Math.cos(a + 2.2) * 5, ty + Math.sin(a + 2.2) * 5); g.lineTo(tx + Math.cos(a - 2.2) * 5, ty + Math.sin(a - 2.2) * 5); g.closePath(); g.fill(); } // spear head
    if (i === 5) { const [tx, ty] = P(8 + c.w[0] + 3); g.fillStyle = '#c9a6ff'; g.beginPath(); g.arc(tx, ty, 4.5, 0, 6.283); g.fill(); g.save(); g.globalAlpha = .28; g.beginPath(); g.arc(tx, ty, 9, 0, 6.283); g.fill(); g.restore(); } // staff orb
  }
  g.fillStyle = c.col; g.beginPath(); g.arc(0, 0, 9, 0, 6.283); g.fill(); g.lineWidth = 1.8; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke();
  g.restore();
}
function classHead(i, size) { // the hero's icon with its name (and its role) beside it
  const wrap = document.createElement('div'); wrap.className = 'chead'; wrap.style.setProperty('--c', CLS[i].col);
  const cv2 = document.createElement('canvas'); cv2.className = 'cicon'; drawClassIcon(cv2, i, size);
  const t = document.createElement('div'), b = document.createElement('b'), r = document.createElement('span'); b.textContent = CLS[i].n; r.textContent = CLS_ROLE[i] || ''; t.append(b, r);
  wrap.append(cv2, t); return wrap;
}
let guideBuilt = false;
function buildGuide() {
  if (guideBuilt) return; guideBuilt = true;
  const box = $('guideBody');
  CLS.forEach((c, i) => {
    if (i === 0 || i === PARTY_N) { const h = document.createElement('div'); h.className = 'gsec'; h.textContent = i ? 'RAIDERS — a separate team that signs up in the lobby once a room has three heroes. Lower stats, more sabotage; they hit and are hit at 60%.' : 'HEROES'; box.appendChild(h); }
    const d = document.createElement('div'); d.className = 'gcls'; d.id = 'gcls' + i; d.style.setProperty('--c', c.col);
    const p = document.createElement('p'); p.textContent = c.d;
    d.append(classHead(i, 64), p); box.appendChild(d);
  });
}
function openGuide(i) {
  buildGuide(); $('guide').style.display = 'flex';
  document.querySelectorAll('#guide .gcls').forEach((d, k) => d.classList.toggle('me', k === i));
  const el = i != null && i >= 0 ? $('gcls' + i) : null; if (el) el.scrollIntoView({ block: 'center' }); else $('guide').scrollTop = 0;
}
function closeGuide() { $('guide').style.display = 'none'; }
$('guideClose').addEventListener('click', closeGuide);
$('guide').addEventListener('click', (e) => { if (e.target === $('guide')) closeGuide(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('guide').style.display === 'flex') { closeGuide(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
