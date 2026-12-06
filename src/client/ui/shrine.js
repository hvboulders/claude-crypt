// Stone Shrine UI: the shared bank and shrine stock.
// ---------- stone shrine UI: the group bank and the shrine's own stock ----------
function shrDist() {
  const me = players.get(myId);
  if (!shrines.length || !me || me.state !== 0) return Infinity;
  let d = Infinity; for (const [x, y] of shrines) d = Math.min(d, Math.hypot(me.x - x, me.y - y));
  return d;
}
function closeShrine() { shrOpen = false; $('shrine').style.display = 'none'; }
const shrSend = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function renderShrine() {
  const el = $('shrine'); el.style.display = shrOpen ? 'block' : 'none';
  if (!shrOpen) return;
  el.textContent = '';
  const mkEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const hd = mkEl('div', 'sh-h'); hd.append(mkEl('b', '', 'Stone Shrine'), mkEl('span', '', '💰 ' + myGold)); el.appendChild(hd);
  const bank = mkEl('div', 'bank'); bank.append(mkEl('div', 'lbl', 'Group bank: shared by the whole party'), mkEl('div', 'bal', '🏦 ' + shrBank));
  for (const [lab, act, have] of [['Deposit', 'dep', myGold], ['Withdraw', 'wd', shrBank]]) {
    const row = mkEl('div', 'row'); row.appendChild(mkEl('span', '', lab));
    for (const n of [10, 50, 'all']) {
      const amt = n === 'all' ? have : Math.min(n, have), b = mkEl('button', '', n === 'all' ? 'All' : String(n));
      b.disabled = have <= 0 || (n !== 'all' && have < n); b.title = amt > 0 ? `${lab} ${amt}` : ''; b.onclick = () => shrSend({ t: 'shrine', a: act, n });
      row.appendChild(b);
    }
    bank.appendChild(row);
  }
  el.appendChild(bank);
  SHR_CAT.forEach(([id, name, desc, max, kind]) => {
    const row = shrRows.find((x) => x[0] === id) || [id, 0, 0], lvl = row[1], price = row[2];
    const maxed = kind === 'floor' ? lvl >= 1 : lvl >= max, can = !maxed && (kind === 'floor' ? myGold + shrBank >= price : myGold >= price);
    const d = mkEl('div', 'si' + (can ? '' : ' no')), info = document.createElement('div'), side = document.createElement('div');
    const b = mkEl('b', '', name); info.appendChild(b);
    if (kind === 'lvl') info.appendChild(mkEl('span', 'pips', '●'.repeat(lvl) + '○'.repeat(max - lvl)));
    if (kind === 'held' && lvl) info.appendChild(mkEl('span', 'pips', 'CARRYING'));
    info.appendChild(mkEl('small', '', desc));
    const btn = mkEl('button', '', maxed ? (kind === 'floor' ? 'USED' : kind === 'held' ? 'HELD' : 'MAX') : '💰 ' + price); btn.disabled = !can; btn.onclick = () => shrSend({ t: 'shrine', a: 'buy', id });
    side.appendChild(btn); d.append(mkEl('div', 'ic', SHR_ICON[id] || '•'), info, side); el.appendChild(d);
  });
  const note = mkEl('div', 'note', shrNote); note.style.color = shrNoteOk ? '#7dffa0' : '#ff8a80';
  el.append(note, mkEl('div', 'foot', 'F / Esc to close'));
}
