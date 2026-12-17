// The testing room (/testing): a tools panel on the left with the class you are playing (how its controls work and what to try on the dummies), a DPS meter,
// a monster spawner, immortality / no-cooldown switches and dials for the party level, monster depth and upgrades. Everything is sent as { t: 'tst', a: ... }.
const TST_HELP = [
  { keys: [['Click / Space', 'sword sweep'], ['E / right-click', 'Whirlwind: a big spin around you'], ['Q (tap)', 'Shield Bash: little damage, huge shove'], ['Q (hold)', 'raise the shield: slow, no attacking']],
    try: ['Whirlwind the whole row of dummies at once and read the meter.', 'Spawn live Orcs (stand-still off), hold Q and take their blows: 70% less from the front, until the shield breaks.', 'Bash a dummy: it slides back and returns. Bash a live one into a pillar.'] },
  { keys: [['Click / Space', 'fast dagger stabs (crits)'], ['E / right-click', 'Shadowstep: a dodging dash that may leave you hidden'], ['Q', 'Dagger Toss: a thrown dagger with long reach']],
    try: ['Shadowstep, then stab: a hidden Rogue hits for triple damage.', 'Spawn a Bat dummy and kill it within 2 s of a Shadowstep: the ability is ready again.', 'Compare a Toss from out of stealth with one from stealth.'] },
  { keys: [['Click / Space', 'heavy mace'], ['E / right-click', 'Prayer: a ring closes on you, press E again as it meets the gold ring'], ['Q', 'Holy Bolt: heals a hurt ally it touches, raises a downed one, hurts enemies']],
    try: ['Turn Immortal off, let a live Orc hit you, then pray: a perfect timing heals more and leaves mending ground.', 'Invite a friend to /testing, hurt them (or let monsters) and bolt them.', 'Holy Bolt a dummy to see its damage.'] },
  { keys: [['Click / Space', 'shoot an arrow'], ['Hold click', 'draw the bow, let go for a heavy piercing arrow'], ['E / right-click', 'Volley: a fan of seven arrows'], ['Q', 'Short Sword: pulls lodged arrows out for bonus damage']],
    try: ['Shoot a dummy three times: its arrows lodge and pin it in place. Then Q to pull them.', 'Tap versus full draw: reset the meter and compare.', 'Volley a row of dummies from range.'] },
  { keys: [['Click / Space', 'long spear thrust'], ['E / right-click', 'Lunge: charge through enemies, steer with the mouse'], ['Q', 'Molotov: a pool of fire ahead of you']],
    try: ['Lunge through the dummy row: every enemy hit extends the charge.', 'The first enemy is skewered and carried: drive it into a pillar for a crit, a stun and cooldowns cut by two thirds.', 'Molotov a group of live Slimes and watch them burn.'] },
  { keys: [['Click / Space', 'arcane bolt with splash'], ['E / right-click', 'Elements: Fireball, then Chain Lightning, then Frost Nova (the HUD shows the next)'], ['Q', 'blast of the staff\'s current element: Flamethrower, Lightning Blast or Icicle Spray']],
    try: ['Spawn 5 live Slimes (stand-still off) and Frost Nova them, or chain the lightning between them.', 'Fireball a dummy: it burns, and the meter counts the burn.', 'Switch Instant cooldowns on to cycle through all three elements quickly.'] },
  { keys: [['Hold E / right-click', 'play: then tap the arrow keys (or WASD) for each note'], ['↑ → ↑ →', 'Battle Hymn: +30% damage'], ['→ ↓ → ↓', 'Quickstep: faster moving and attacking'], ['↓ ← ↓ ←', 'Aegis Aria: 30% less damage taken'], ['← ↑ ← ↑', 'Discord: enemies slowed, +25% damage taken'], ['Q', 'Shriek: a short stunning cone']],
    try: ['Hit a dummy for 5 s, play Battle Hymn, hit it again: the meter shows the +30%.', 'Discord, then hit a dummy: 25% more damage.', 'Type /shriek and a line in chat to have your Shriek show it above your head.'] },
  { keys: [['Click / Space', 'wrench swing'], ['Q', 'gather scrap (aim at it): parts refill here by themselves'], ['E (tap)', 'assemble everything you carry into a gadget'], ['Hold E, ◀ ▶', 'choose how many parts, let go to build'], ['Hold V', 'carry a gadget beside you']],
    try: ['You start with a free Sentry. Build more: mostly Cogs = Sentry, Coils = Stun Coil, Crystals = Ward Pylon, a mix = Mortar.', 'Spawn live monsters and see what each gadget does to them (three gadgets at a time).', 'Switch to another class and back to clear all your gadgets.'] },
];
const TST_BASIC = 'WASD move · mouse aims · B drops a bomb (rocks and pillars on the east side) · R drinks a potion · M big map · Enter chats. Bombs and potions refill by themselves here.';
let tstBuilt = false, tstOpen = true;
const tstSend = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(Object.assign({ t: 'tst' }, o))); };
function tstEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function tstBuild() {
  if (tstBuilt) return; tstBuilt = true;
  const box = $('tstp'); box.textContent = '';
  const head = tstEl('div', 'th'); head.append(tstEl('b', '', 'Testing ground'), tstEl('small', '', 'P to hide'));
  const x = tstEl('button', 'tx', '–'); x.type = 'button'; x.title = 'Hide the panel (P)'; x.onclick = () => tstShow(false); head.appendChild(x); box.appendChild(head);
  // class
  const sec = (t) => { const h = tstEl('h4', '', t); box.appendChild(h); return h; };
  sec('Class');
  const cr = tstEl('div', 'tcls'); cr.id = 'tstCls';
  for (let i = 0; i < PARTY_N; i++) { const b = tstEl('button', '', CLS[i].n); b.type = 'button'; b.style.setProperty('--c', CLS[i].col); b.onclick = () => tstSend({ a: 'cls', v: i }); b.dataset.c = i; cr.appendChild(b); }
  box.appendChild(cr);
  const how = tstEl('div', 'thow'); how.id = 'tstHow'; box.appendChild(how);
  // meter
  sec('Damage meter');
  const mt = tstEl('div', 'tmeter'); mt.innerHTML = '<div><b id="tDps">0</b><small>DPS (5 s)</small></div><div><b id="tPeak">0</b><small>peak</small></div><div><b id="tTot">0</b><small>total</small></div>';
  const mr = tstEl('button', 'tsm', 'Reset'); mr.type = 'button'; mr.onclick = () => tstSend({ a: 'meter' }); mt.appendChild(mr); box.appendChild(mt);
  // spawn
  sec('Monsters');
  const sr = tstEl('div', 'trow'); const sel = tstEl('select'); sel.id = 'tstType';
  ET.forEach((e, i) => { if (i === 5) return; const o = document.createElement('option'); o.value = i; o.textContent = e[0]; sel.appendChild(o); }); sr.appendChild(sel);
  const cnt = tstEl('select'); cnt.id = 'tstN'; [1, 3, 5, 10].forEach((n) => { const o = document.createElement('option'); o.value = n; o.textContent = '× ' + n; cnt.appendChild(o); }); sr.appendChild(cnt); box.appendChild(sr);
  const dl = tstEl('label', 'tchk'); dl.innerHTML = '<input type="checkbox" id="tstDum" checked> Stand still (a dummy that never fights back)'; box.appendChild(dl);
  const br = tstEl('div', 'trow');
  const bs = tstEl('button', 'tgo', 'Spawn'); bs.type = 'button'; bs.onclick = () => tstSend({ a: 'spawn', type: Number($('tstType').value), n: Number($('tstN').value), dum: $('tstDum').checked ? 1 : 0 });
  const bc = tstEl('button', 'tsm', 'Clear all'); bc.type = 'button'; bc.onclick = () => tstSend({ a: 'clear' });
  const by = tstEl('button', 'tsm', 'Reset yard'); by.type = 'button'; by.title = 'Bring back the five practice dummies'; by.onclick = () => tstSend({ a: 'yard' });
  br.append(bs, bc, by); box.appendChild(br);
  // switches
  sec('You');
  const sw = (id, txt, a) => { const l = tstEl('label', 'tchk'); l.innerHTML = `<input type="checkbox" id="${id}"> ${txt}`; l.firstChild.onchange = (e) => tstSend({ a, on: e.target.checked ? 1 : 0 }); box.appendChild(l); };
  sw('tstGod', 'Immortal', 'god'); sw('tstNocd', 'Instant cooldowns', 'nocd');
  const hr = tstEl('div', 'trow'); const bh = tstEl('button', 'tsm', 'Heal + reset cooldowns'); bh.type = 'button'; bh.onclick = () => tstSend({ a: 'heal' });
  const bt = tstEl('button', 'tsm', 'Back to start'); bt.type = 'button'; bt.onclick = () => tstSend({ a: 'start' }); hr.append(bh, bt); box.appendChild(hr);
  const dial = (id, txt, lo, hi, a) => { const r = tstEl('label', 'tdial'); r.append(tstEl('span', '', txt)); const i = document.createElement('input'); i.type = 'number'; i.id = id; i.min = lo; i.max = hi; i.value = lo; i.onchange = () => tstSend({ a, v: Number(i.value) }); r.appendChild(i); box.appendChild(r); };
  dial('tstLv', 'Party level (1–20)', 1, 20, 'level'); dial('tstDp', 'Monster depth (1–12)', 1, 12, 'depth'); dial('tstUp', 'Your upgrades (0–6)', 0, 6, 'ups');
  const ft = tstEl('p', 'tfoot', TST_BASIC); box.appendChild(ft);
  const lv = tstEl('button', 'tsm tleave', 'Leave the testing ground'); lv.type = 'button'; lv.onclick = () => { if (confirm('Leave the testing ground?')) location.reload(); }; box.appendChild(lv);
}
let tstHowCls = -2;
function tstHowFor(c) { // the instructions for the class you are playing
  if (c === tstHowCls) return; tstHowCls = c;
  const how = $('tstHow'), h = TST_HELP[c]; how.textContent = ''; if (!h) return;
  how.style.setProperty('--c', CLS[c].col);
  const t = tstEl('div', 'hn'); t.append(tstEl('b', '', 'Playing ' + CLS[c].n), tstEl('span', '', ' — ' + (CLS_ROLE[c] || ''))); how.appendChild(t);
  const dl = document.createElement('dl'); for (const [k, v] of h.keys) { dl.append(tstEl('dt', '', k), tstEl('dd', '', v)); } how.appendChild(dl);
  const tr = tstEl('div', 'ht', 'Try this'); how.appendChild(tr);
  const ul = document.createElement('ul'); for (const s of h.try) ul.appendChild(tstEl('li', '', s)); how.appendChild(ul);
  const g = tstEl('button', 'tsm', '📖 Full class guide'); g.type = 'button'; g.onclick = () => openGuide(c); how.appendChild(g);
  document.querySelectorAll('#tstCls button').forEach((b) => b.classList.toggle('on', Number(b.dataset.c) === c));
}
function tstShow(on) { tstOpen = on; $('tstp').style.display = on && tstMode ? 'block' : 'none'; $('tstopen').style.display = !on && tstMode ? 'block' : 'none'; }
function tstEnter() { // called when the floor message says this is the testing room
  tstBuilt = false; tstHowCls = -2; tstBuild(); tstShow(true);
}
function tstLeave() { tstMode = false; $('tstp').style.display = 'none'; $('tstopen').style.display = 'none'; }
function tstUpdate(me) { // each frame: the instructions follow your class
  if (!tstMode) return;
  if (me && me.cls != null && me.cls < PARTY_N) tstHowFor(me.cls);
}
function tstStat(m) {
  tstS = m;
  if (!tstBuilt) return;
  $('tDps').textContent = m.dps; $('tPeak').textContent = m.peak; $('tTot').textContent = m.tot;
  const set = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = v; };
  set('tstLv', m.lv); set('tstDp', m.dp); set('tstUp', m.up);
  $('tstGod').checked = !!m.god; $('tstNocd').checked = !!m.nocd;
}
$('tstopen').addEventListener('click', () => tstShow(true));
addEventListener('keydown', (e) => {
  if (!tstMode || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.repeat || e.code !== 'KeyP') return;
  e.preventDefault(); tstShow(!tstOpen);
});
