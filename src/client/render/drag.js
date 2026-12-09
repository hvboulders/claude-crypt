// Dragging a downed, dead or idle teammate: the rope between the two, the "Hold V" hint, and the touch button.
const DRAG_HINT_R = 70;
function drawDrags(now) {
  const me = players.get(myId);
  for (const [a, b] of drags) { // a rope from the dragger's hands to the one being dragged, sagging a little
    const p = players.get(a), q = players.get(b); if (!p || !q) continue;
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + 5;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my + 1, q.x, q.y); ctx.stroke();
    ctx.strokeStyle = '#c9a46a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, q.x, q.y); ctx.stroke();
    ctx.fillStyle = '#c9a46a'; ctx.beginPath(); ctx.arc(q.x, q.y, 3.2, 0, 6.283); ctx.fill();
    ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✋', q.x, q.y - 17 + Math.sin(now / 180) * 1.5);
    ctx.restore();
  }
  if (!me) return;
  const dragging = drags.find((d) => d[0] === myId);
  let near = null;
  if (!dragging && me.state === 0) for (const id of draggable) {
    const q = players.get(id); if (!q || id === myId || drags.some((d) => d[1] === id)) continue;
    const d = Math.hypot(q.x - me.x, q.y - me.y); if (d < DRAG_HINT_R && (!near || d < near.d)) near = { q, d };
  }
  if (near || dragging) {
    ctx.save(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#ffd34d';
    const t = dragging ? 'Dragging: let go of V to drop' : (TOUCH ? 'Hold ✋ to drag' : 'Hold V: drag'), at = dragging ? me : near.q, ty = at.y - (dragging ? 46 : 28);
    ctx.strokeText(t, at.x, ty); ctx.fillText(t, at.x, ty); ctx.restore();
  }
  // the Artificer's own gadgets: hold the same key to carry one
  let carrying = false, gnear = null;
  if (me.cls === CLS_ARTIFICER && me.state === 0) {
    carrying = gadgets.some((g) => g[6] === myId && g[11]);
    if (!carrying) for (const g of gadgets) { const v = gview.get(g[0]) || { x: g[2], y: g[3] }, d = Math.hypot(v.x - me.x, v.y - me.y); if (g[6] === myId && d < 48 && (!gnear || d < gnear.d)) gnear = { g, d, x: v.x, y: v.y }; }
    if (carrying || gnear) {
      ctx.save(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#ffd34d';
      const t = carrying ? (TOUCH ? 'Carrying: let go of ✋ to put down' : 'Carrying: let go of V to put down') : (TOUCH ? 'Hold ✋ to carry' : 'Hold V: carry'), tx = carrying ? me.x : gnear.x, ty = carrying ? me.y - 56 : gnear.y - 42;
      ctx.strokeText(t, tx, ty); ctx.fillText(t, tx, ty); ctx.restore();
    }
  }
  dragTouchSync(me, !!dragging || !!near || carrying || !!gnear, carrying || (!dragging && !near && !!gnear));
}
let dragBtn = null;
function dragTouchSync(me, show, carry) { // on a touch screen: a hold-to-drag button that appears when there is someone to drag
  if (!TOUCH) return;
  if (!dragBtn) {
    dragBtn = document.createElement('button'); dragBtn.id = 'tdrag'; dragBtn.textContent = '✋ Drag';
    const on = (v) => (e) => { e.preventDefault(); touchDrag = v; };
    dragBtn.addEventListener('pointerdown', on(true)); dragBtn.addEventListener('pointerup', on(false)); dragBtn.addEventListener('pointercancel', on(false)); dragBtn.addEventListener('pointerleave', on(false));
    document.body.appendChild(dragBtn);
  }
  dragBtn.textContent = carry ? '✋ Carry' : '✋ Drag';
  const vis = show && me && me.state === 0; dragBtn.style.display = vis ? 'block' : 'none'; if (!vis) touchDrag = false;
}
