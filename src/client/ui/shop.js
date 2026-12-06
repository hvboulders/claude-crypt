// Shop UI: stock, prices and the shopkeeper fight prompt.
// ---------- shop UI ----------
const SHOP_ICON = { potion: '🧪', dmg: '🗡️', hp: '❤️', spd: '👢', atk: '⚡', ab: '🔮', bombs: '💣' };
function shopDist() {
  const me = players.get(myId);
  if (!shopPos || !me || me.state !== 0) return Infinity;
  return Math.hypot(me.x - shopPos[0], me.y - shopPos[1]);
}
function toggleShop() { // F: the shopkeeper's stall or a Stone Shrine, whichever you are standing at
  if (shopOpen) closeShop();
  else if (shrOpen) closeShrine();
  else if (shopDist() < SHOP_OPEN && !phase && !shopState) { closeChecks(); closeShrine(); shopOpen = true; shopNote = ''; renderShop(); }
  else if (shrDist() < SHOP_OPEN && !phase) { closeChecks(); closeShop(); shrOpen = true; shrNote = ''; renderShrine(); }
}

function closeShop() { shopOpen = false; $('shop').style.display = 'none'; }
function buy(id) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'buy', id })); }
function renderShop() {
  const el = $('shop'); el.style.display = shopOpen ? 'block' : 'none';
  if (!shopOpen) return;
  el.innerHTML = '';
  const hd = document.createElement('div'); hd.className = 'sh-h';
  const t = document.createElement('b'); t.textContent = 'Shopkeeper' + (myDisc > 0 ? ` \u00b7 ${Math.round(myDisc * 100)}% off` : myDisc < 0 ? ` \u00b7 +${Math.round(-myDisc * 100)}% prices` : '');
  const g = document.createElement('span'); g.textContent = '💰 ' + myGold;
  hd.append(t, g); el.appendChild(hd);
  CAT.forEach(([id, name, desc, max], i) => {
    const row = shopItems.find((x) => x[0] === id) || [id, 0, 0];
    const lvl = id === 'potion' ? myPots : row[1], price = row[2], maxed = max > 0 && lvl >= max, can = !maxed && myGold >= price; // the potion count comes from the roster so it is never stale
    const d = document.createElement('div'); d.className = 'si' + (can ? '' : ' no');
    const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = SHOP_ICON[id] || '•';
    const info = document.createElement('div');
    const b = document.createElement('b'); b.textContent = name; info.appendChild(b);
    if (max) { const pp = document.createElement('span'); pp.className = 'pips'; pp.textContent = '●'.repeat(lvl) + '○'.repeat(max - lvl); info.appendChild(pp); }
    const sm = document.createElement('small'); sm.textContent = desc; info.appendChild(sm);
    const side = document.createElement('div');
    const btn = document.createElement('button'); btn.textContent = maxed ? (id === 'potion' ? 'FULL' : 'MAX') : '💰 ' + price; btn.disabled = !can; btn.onclick = () => buy(id);
    const k = document.createElement('span'); k.className = 'key'; k.textContent = `[${i + 1}]`;
    side.append(btn, k); d.append(ic, info, side); el.appendChild(d);
  });
  const sc = shopChecks();
  if (sc.length) { // Persuasion / Intimidation: roll a d20 against the shopkeeper
    const h2 = document.createElement('div'); h2.className = 'sh-h'; h2.style.marginTop = '8px';
    const t2 = document.createElement('b'); t2.textContent = 'Talk to the shopkeeper'; const s2 = document.createElement('span'); s2.textContent = 'd20 + modifier · once per floor';
    h2.append(t2, s2); el.appendChild(h2);
    for (const [id, name, ab, desc] of sc) {
      const ci = ckInfo[id] || { b: 0, chance: 0 }, lab = checkLabel(id);
      const d = document.createElement('div'); d.className = 'si' + (lab ? ' no' : '');
      const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = CK_ICON[id] || '•';
      const info = document.createElement('div');
      const b = document.createElement('b'); b.textContent = name; info.appendChild(b);
      const pp = document.createElement('span'); pp.className = 'pips'; pp.textContent = `${ab} ${sgn(ci.b)} · ${ci.chance}%`; info.appendChild(pp);
      const sm = document.createElement('small'); sm.textContent = desc; info.appendChild(sm);
      const side = document.createElement('div');
      const btn = document.createElement('button'); btn.textContent = lab || 'Roll'; btn.disabled = !!lab; btn.onclick = () => rollCheck(id);
      const k = document.createElement('span'); k.className = 'key'; k.textContent = `[${CK_KEY[id] || ''}]`;
      side.append(btn, k); d.append(ic, info, side); el.appendChild(d);
    }
  }
  { // pick a fight: the only way to get the shopkeeper's stash on purpose
    const h3 = document.createElement('div'); h3.className = 'sh-h'; h3.style.marginTop = '8px';
    const t3 = document.createElement('b'); t3.textContent = 'His stash'; const s3 = document.createElement('span'); s3.textContent = shopStash.length ? 'only he has these' : 'already claimed'; h3.append(t3, s3); el.appendChild(h3);
    const d = document.createElement('div'); d.className = 'si';
    const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = '⚔️';
    const info = document.createElement('div'); const b = document.createElement('b'); b.textContent = 'Pick a fight'; info.appendChild(b);
    const sm = document.createElement('small');
    sm.textContent = shopStash.length ? `He guards ${shopStash.map((id) => (RELIC_DEF[id] || { n: id }).n).join(' and ')}: no one else drops them. He hits hard and has backup, so bring the whole party.` : 'Both of his rare relics are already taken. Fighting him now only gets you his loot.';
    info.appendChild(sm);
    const side = document.createElement('div'); const btn = document.createElement('button'); const armed = performance.now() < shopFightArm;
    btn.textContent = armed ? 'Sure?' : 'Fight'; btn.style.background = armed ? '#b03030' : '';
    btn.onclick = () => { if (performance.now() < shopFightArm) { shopFightArm = 0; if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'shopfight' })); closeShop(); } else { shopFightArm = performance.now() + 3000; renderShop(); setTimeout(() => { if (shopOpen) renderShop(); }, 3100); } };
    side.append(btn); d.append(ic, info, side); el.appendChild(d);
  }
  const note = document.createElement('div'); note.className = 'note'; note.textContent = shopNote; note.style.color = shopNoteOk ? '#7dffa0' : '#ff8a80';
  const ft = document.createElement('div'); ft.className = 'foot'; ft.textContent = 'F / Esc to close';
  el.append(note, ft);
}
