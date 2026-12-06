// Bomb rendering.
// ---------- bombs ----------
function drawBombs(now) {
  const age = Math.min(0.1, (now - bombsT) / 1000);
  for (const [x, y, f0] of bombs) {
    const f = Math.max(0, f0 - age), hot = f < .8 ? .5 + .5 * Math.sin(now / (25 + f * 80)) : 0;
    if (f < .9) { // blast preview in the last moments
      ctx.strokeStyle = `rgba(255,120,60,${.14 + .2 * hot})`; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(x, y, BOMB_R, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + 6, 7, 3, 0, 0, 6.283); ctx.fill();
    const sc = 1 + hot * .12;
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    ctx.fillStyle = '#1f2029'; ctx.strokeStyle = '#0a0a10'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.283); ctx.fill(); ctx.stroke();
    if (hot) { ctx.fillStyle = `rgba(255,70,40,${hot * .75})`; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.283); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-2.4, -2.4, 1.8, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#4a4e62'; ctx.fillRect(-2.5, -8.5, 5, 3);
    ctx.strokeStyle = '#caa86a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -8.5); ctx.quadraticCurveTo(3, -11, 5, -9.5); ctx.stroke();
    ctx.fillStyle = '#ffe27a'; for (let k = 0; k < 3; k++) ctx.fillRect(5 + (Math.random() - .5) * 4 - 1, -9.5 + (Math.random() - .5) * 4 - 1, 2, 2);
    ctx.restore();
  }
}

