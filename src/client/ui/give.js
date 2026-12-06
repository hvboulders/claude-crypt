// Gift potions, bombs, gold and relics to nearby teammates.
// ---------- gifting: T lists the friends beside you; potions, bombs and gold go straight into their pockets ----------
const GIVE_NEAR = 90; // the server allows 96
let giveOpen = false, giveSig = '', giveT = 0;
const giveSend = (to, what, n, id) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'give', to, what, n, id })); };
function toggleGive() {
  if (giveOpen) { closeGive(); return; }
  const me = players.get(myId); if (phase || !me || me.state !== 0) return;
  closeShop(); closeShrine(); closeChecks(); giveOpen = true; giveSig = ''; giveT = 0; renderGive();
}
function closeGive() { giveOpen = false; $('give').style.display = 'none'; }
function renderGive() {
  const el = $('give'); el.style.display = giveOpen ? 'block' : 'none';
  if (!giveOpen) return;
  const me = players.get(myId); if (!me) return;
  const rows = [];
  for (const [id, p] of players) {
    if (id === myId || p.state === 2) continue;
    const r = roster.find((x) => x[0] === id) || [];
    rows.push({ id, name: r[1] || '?', cls: p.cls, hp: Math.round(p.hp), mh: Math.round(p.mh), down: p.state === 1, pots: r[9] | 0, rel: r[8] || [], near: Math.hypot(p.x - me.x, p.y - me.y) <= GIVE_NEAR });
  }
  const mineR = roster.find((x) => x[0] === myId), myRel = (mineR && mineR[8]) || [];
  const sig = JSON.stringify([rows, myPots, me.bombs | 0, myGold, myRel]);
  if (sig === giveSig) return; // rebuilding every tick would eat clicks
  giveSig = sig; el.textContent = '';
  const mkEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const hd = mkEl('div', 'sh-h'); hd.append(mkEl('b', '', 'Give to a friend'), mkEl('span', '', '💰 ' + myGold)); el.appendChild(hd);
  if (!rows.length) el.appendChild(mkEl('div', 'gf', 'Nobody else is in the crypt with you right now.'));
  for (const r of rows) {
    const c = CLS[r.cls] || CLS[0], box = mkEl('div', 'gv' + (r.near ? '' : ' far')), nm = mkEl('div', 'gn');
    const b = mkEl('b', '', r.name); b.style.color = c.col;
    nm.append(b, mkEl('i', '', (r.down ? 'DOWNED' : `${r.hp}/${r.mh} HP`) + (r.near ? '' : ' · too far')));
    box.appendChild(nm);
    const bar = mkEl('div', 'gb');
    const add = (label, title, ok, fn, cls) => { const bt = mkEl('button', cls || '', label); bt.title = title; bt.disabled = !ok; bt.onclick = fn; bar.appendChild(bt); };
    add(r.down ? '🧪 Revive!' : '🧪 Potion', r.down ? 'A potion revives a downed friend at half health' : `Give a potion (${r.pots}/${POT_MAX} carried)`, r.near && myPots > 0 && (r.down || r.pots < POT_MAX), () => giveSend(r.id, 'potion', 1), r.down ? 'rv' : '');
    add('💣 Bomb', 'Give a bomb', r.near && (me.bombs | 0) > 0, () => giveSend(r.id, 'bomb', 1));
    for (const n of [25, 100]) add('💰 ' + n, `Give ${n} gold`, r.near && myGold >= n, () => giveSend(r.id, 'gold', n));
    box.appendChild(bar);
    const mine = myRel.filter((id) => RELIC_DEF[id]);
    if (mine.length) { // the relic moves to the friend: you lose it, they gain it
      const rb = mkEl('div', 'gr'); rb.appendChild(mkEl('span', '', 'Hand over a relic'));
      for (const id of mine) {
        const R = RELIC_DEF[id], has = r.rel.includes(id), bt = mkEl('button', '', R.n); bt.style.setProperty('--c', R.c);
        bt.title = has ? `${r.name} already has ${R.n}` : `Give ${R.n}: ${R.d}`; bt.disabled = !(r.near && !r.down && !has); bt.onclick = () => giveSend(r.id, 'relic', 1, id); rb.appendChild(bt);
      }
      box.appendChild(rb);
    }
    el.appendChild(box);
  }
  el.appendChild(mkEl('div', 'gf', 'Stand close to them to give. T or Esc closes this.'));
}
