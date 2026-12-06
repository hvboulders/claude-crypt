// DnD-style skill-check UI and the d20 roll animation.
// ---------- checks UI ----------
const CK_ICON = { insight: '👁️', stealth: '🥷', haggle: '💬', intimidate: '😠' };
const CK_KEY = { haggle: 'H', intimidate: 'J' }; // shop hotkeys
const RES_TXT = { crit: ['CRITICAL SUCCESS!', '#ffd34d'], ok: ['SUCCESS', '#7dffa0'], fail: ['FAILURE', '#ff8a80'], fumble: ['CRITICAL FAILURE!', '#ff4d4d'] };
const sgn = (n) => (n < 0 ? '\u2212' : '+') + Math.abs(n);
function toggleChecks() { if (ckOpen) closeChecks(); else { closeShop(); closeShrine(); ckOpen = true; renderChecks(); } }
function closeChecks() { ckOpen = false; $('checks').style.display = 'none'; }
function rollCheck(id) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'check', id })); }
const generalChecks = () => CKS.filter((c) => !c[4]); // the C menu; the shop checks (haggling) live in the merchant menu
const shopChecks = () => CKS.filter((c) => c[4] === 'shop');
function checkLabel(id) { // '' means the button is usable
  const info = ckInfo[id]; if (!info) return '...';
  if (info.used) return 'Used';
  const cd = (ckEnd[id] - performance.now()) / 1000; if (cd > 0) return Math.ceil(cd) + 's';
  return '';
}
function updateChecks() {
  for (const [id] of generalChecks()) {
    const e = ckEls[id], info = ckInfo[id]; if (!e || !info) continue;
    const lab = checkLabel(id);
    e.btn.textContent = lab || 'Roll'; e.btn.disabled = !!lab; e.row.className = 'ck' + (lab ? ' no' : '');
  }
}
setInterval(() => { if (ckOpen) updateChecks(); if (ckNoteT > 0 && (ckNoteT -= .2) <= 0 && ckNoteEl) ckNoteEl.textContent = ''; }, 200);
function renderChecks() {
  const el = $('checks'); el.style.display = ckOpen ? 'block' : 'none'; if (!ckOpen) return;
  el.innerHTML = ''; ckEls = {};
  const hd = document.createElement('div'); hd.className = 'sh-h';
  const t = document.createElement('b'); t.textContent = 'Skill checks'; const sub = document.createElement('span'); sub.textContent = 'd20 + modifier vs difficulty';
  hd.append(t, sub); el.appendChild(hd);
  generalChecks().forEach(([id, name, ab, desc], i) => {
    const info = ckInfo[id] || { b: 0, chance: 0 };
    const row = document.createElement('div'); row.className = 'ck';
    const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = CK_ICON[id] || '•';
    const mid = document.createElement('div');
    const b = document.createElement('b'); b.textContent = name; const tag = document.createElement('span'); tag.className = 'ab'; tag.textContent = `${ab} ${sgn(info.b)}`; b.appendChild(tag);
    const sm = document.createElement('small'); sm.textContent = desc;
    const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('i'); fill.style.width = info.chance + '%'; bar.appendChild(fill);
    const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = `${info.chance}% chance of success`;
    mid.append(b, sm, bar, pct);
    const side = document.createElement('div'); const btn = document.createElement('button'); btn.onclick = () => rollCheck(id);
    const k = document.createElement('span'); k.className = 'key'; k.textContent = `[${i + 1}]`; side.append(btn, k);
    row.append(ic, mid, side); el.appendChild(row); ckEls[id] = { row, btn };
  });
  ckNoteEl = document.createElement('div'); ckNoteEl.className = 'note';
  const ft = document.createElement('div'); ft.className = 'foot'; ft.textContent = 'C / Esc to close';
  el.append(ckNoteEl, ft); updateChecks();
}
let rollTimer = 0, rollHide = 0;
function showRoll(e) { // the roller sees the die tumble, then the numbers
  const el = $('roll'); clearInterval(rollTimer); clearTimeout(rollHide);
  el.style.display = 'block'; el.className = 'rolling';
  el.innerHTML = `<div class="rt">${e.cname} check</div><div class="die">20</div><div class="rl">&nbsp;</div><div class="rr">&nbsp;</div><div class="rx"></div>`;
  const die = el.querySelector('.die'); let n = 0;
  rollTimer = setInterval(() => {
    die.textContent = 1 + Math.floor(Math.random() * 20);
    if (++n < 15) return;
    clearInterval(rollTimer); const R = RES_TXT[e.res];
    die.textContent = e.d; el.className = 'done ' + e.res;
    const rl = el.querySelector('.rl'), rr = el.querySelector('.rr'), rx = el.querySelector('.rx');
    rl.textContent = `${e.d} ${e.b < 0 ? '\u2212' : '+'} ${Math.abs(e.b)} = ${e.tot}   vs   DC ${e.dc}`; rr.textContent = R[0]; rr.style.color = R[1]; rx.textContent = e.text;
    rollHide = setTimeout(() => { el.style.display = 'none'; }, 3800);
  }, 55);
}
// Insight: mark the tiles around the roller as seen, on everyone's map (floors and rocks, plus the walls that border them)
function revealMap(circles) {
  const dirty = new Set();
  for (const [cx, cy, r] of circles) {
    for (let ty = cy - r; ty <= cy + r; ty++) for (let tx = cx - r; tx <= cx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H || Math.hypot(tx - cx, ty - cy) > r) continue;
      const i = ty * W + tx; if (seen[i]) continue;
      let show = grid[i] !== 1;
      if (!show) for (let oy = -1; oy <= 1 && !show; oy++) for (let ox = -1; ox <= 1; ox++) if (!isWall(tx + ox, ty + oy)) { show = true; break; }
      if (!show) continue;
      seen[i] = 1; dirty.add(((ty / CH) | 0) * chunkCols + ((tx / CH) | 0));
    }
  }
  for (const ci of dirty) { chunkCv[ci] = null; chunkSeen[ci] = 0; }
  fogDirty = true;
}

