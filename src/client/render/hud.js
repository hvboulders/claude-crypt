// Party panel, health/ability bars, floor/modifier banner and other HUD text.
const _E = {};
const _el = (id) => _E[id] || (_E[id] = document.getElementById(id));
const setText = (id, v) => { const e = _el(id); if (e._t !== v) { e._t = v; e.textContent = v; } };
const setCss = (id, prop, v) => { const e = _el(id), k = '_' + prop; if (e[k] !== v) { e[k] = v; e.style[prop] = v; } };
let partySig = '';
function updateHud(me, dt) {
  flash = Math.max(0, flash - dt * 2.5); setCss('flash', 'opacity', flash > .01 ? flash.toFixed(2) : '0');
  setText('floor', tstMode ? 'Testing ground' : skS ? `Arena · Round ${skS.rn}` : xroads ? 'The Crossroads' : `Floor ${depth}${biome ? ' · ' + biome[1] : ''}`); setText('lv', level); setCss('xpfill', 'width', Math.min(100, 100 * xp / xpn).toFixed(1) + '%');
  if (me) {
    setCss('hpbar', 'width', (100 * me.hp / me.mh).toFixed(1) + '%'); setCss('hpbar', 'background', hpCol(me.hp / me.mh));
    setText('hptxt', `${me.hp} / ${me.mh}`);
    const bardCd = me.cls === CLS_BARD && Array.isArray(me.ex) ? Math.min(me.ex[1], me.ex[2], me.ex[3], me.ex[4]) : 0; // the Bard's bar: how soon any song is ready
    const ready = me.cls === CLS_BARD ? 1 - bardCd : 1 - me.abf;
    setCss('abbar', 'width', (100 * ready).toFixed(1) + '%'); setCss('abbar', 'background', ready >= 1 ? '#ffd34d' : '#6b6240');
    const MEL = [['Fireball', '#ff9a4a'], ['Chain Lightning', '#bcd0ff'], ['Frost Nova', '#9be9ff']], el = MEL[me.elem | 0] || MEL[0];
    const abn = me.cls === 5 ? el[0] : ['Whirlwind', 'Shadowstep', 'Prayer', 'Volley', 'Lunge', '', 'Songs', 'Assemble', 'Smoke Bomb', 'Grapple Chain', 'Snare', 'Hex'][me.cls];
    if (me.cls === 5 && ready >= 1) setCss('abbar', 'background', el[1]);
    const bagN = me.cls === CLS_ARTIFICER && Array.isArray(me.ex) ? me.ex[0] + me.ex[1] + me.ex[2] : 0;
    if (me.cls === CLS_BARD) setText('abtxt', me.bf & 16 ? 'Playing — tap the arrow keys for a song' : TOUCH ? 'Songs: use the ♪ button' : 'Songs: hold E / right-click, tap ↑ → ↓ ←');
    else if (me.cls === CLS_ARTIFICER) setText('abtxt', ready < 1 ? 'Assemble recharging' : bagN >= 3 ? (TOUCH ? `Assemble — ${me.ex[3]} of ${bagN} parts (− / + to change)` : `Assemble — E taps all ${bagN}; hold E, ◀ ▶ to pick (${me.ex[3]}/${bagN})`) : `Assemble: need 3+ scrap — gather it with Q (${bagN}/8)`);
    else if (me.qT0 != null) setText('abtxt', 'Praying — press E / right-click when the ring meets the gold!');
    else setText('abtxt', ready >= 1 ? (me.cls === 5 ? `${abn} ready · next: ${MEL[((me.elem | 0) + 1) % 3][0]}` : `${abn} ready — E / right-click`) : `${abn} recharging`);
    const SEC = [['Bash / Shield'], ['Dagger Toss'], ['Holy Bolt'], ['Short Sword'], ['Molotov'], ['Flamethrower', 'Lightning Blast', 'Icicle Spray'], ['Shriek'], ['Gather scrap · Salvage'], ['Snatch'], ['Net'], ['Jam'], ['Wail']];
    const sn = SEC[me.cls][me.cls === 5 ? me.elem | 0 : 0], sr = 1 - (me.s2 || 0);
    setCss('sbbar', 'width', (100 * sr).toFixed(1) + '%'); setCss('sbbar', 'background', sr >= 1 ? '#8fd0ff' : '#4a5a70');
    setText('sbtxt', sr >= 1 ? `Q / middle-click: ${sn}` : `${sn} recharging`);
    if (tstMode) setText('bombtxt', 'Testing ground · nothing here counts'); else if (skS) setText('bombtxt', myTeamSk >= 0 ? `Team ${SK_NAMES[myTeamSk]}  ·  hold the shrine, revive your downed` : ''); else if (myTeam) setText('bombtxt', raidHint(me)); else setText('bombtxt', TOUCH ? `💣 ${me.bombs == null ? 0 : me.bombs}  ·  🧪 ${myPots}/${POT_MAX}` + (me.st ? '  ·  🥷 hidden' : '') : `💣 ${me.bombs == null ? 0 : me.bombs}  ·  B: bomb  ·  🧪 ${myPots}/${POT_MAX}  ·  R: potion  ·  C: checks  ·  T: give` + (me.st ? '  ·  🥷 hidden' : ''));
    if (TOUCH) touchHud(me, abn, sn, ready, sr, me.qT0 != null);
  }
  let msg = '';
  if (skS) msg = skCenter(me);
  else if (phase && phaseMsg) msg = phaseMsg;
  else if (performance.now() < bannerUntil) msg = bannerText;
  else if (myTeam && me && me.state === 4) msg = '';
  else if (me && me.state === 1 && myTeam) msg = 'You are down — a fellow raider can pick you up. If nobody does you are out of this raid.';
  else if (me && me.state === 1) msg = me.sfx & 64 ? 'You are a hostage in the raiders\' cage — a teammate can free you, or you are released in a minute' : 'You are down — wait for a teammate to revive you!';
  else if (me && me.state === 2) msg = 'You bled out — you will return on the next floor';
  setText('center', msg);

  updateSkHud(me); document.body.classList.toggle('skirmish', !!skFlo); document.body.classList.toggle('testing', tstMode); tstUpdate(me);
  partyT -= dt;
  if (partyT <= 0) {
    partyT = 0.15;
    let sig = '';
    for (const [id, p] of players) if (skS ? p.sk === myTeamSk : isRaider(p.cls) === !!myTeam) sig += id + ':' + p.hp + '/' + p.mh + ':' + p.state + ':' + p.cls + '|';
    for (const r of roster) sig += r[0] + r[1] + ':' + r[3] + ':' + r[4] + '|';
    if (sig === partySig) return; // nothing visible changed: leave the panel alone
    partySig = sig;
    const el = $('party'); el.innerHTML = '';
    const info = new Map(roster.map((r) => [r[0], r]));
    for (const [id, p] of [...players].sort((a, b) => a[0] - b[0])) {
      if ((skS ? p.sk !== myTeamSk : isRaider(p.cls) !== !!myTeam) || p.state === 4) continue;
      const r = info.get(id), c = CLS[p.cls];
      const row = document.createElement('div'); row.className = 'row' + (id === myId ? ' me' : ' pick');
      if (id !== myId && !myTeam && !skS) { row.title = 'Click for options: vote to remove this player'; row.onclick = () => openPartyMenu(id, row); }
      const nm = document.createElement('div'); nm.className = 'nm';
      const a = document.createElement('span'); a.textContent = (r ? r[1] : '?') + ' · ' + c.n; a.style.color = c.col;
      const b = document.createElement('span'); b.className = 'st';
      if (p.state === 1) { b.className = 'tag'; b.textContent = 'DOWN'; }
      else if (p.state === 2) { b.className = 'tag'; b.textContent = myTeam ? 'OUT' : 'DEAD'; }
      else b.textContent = r ? `⚔${r[3]}  💰${r[4]}` : '';
      nm.append(a, b);
      const bar = document.createElement('div'); bar.className = 'bar';
      const i = document.createElement('i'); i.style.width = (100 * p.hp / p.mh) + '%'; i.style.background = p.state ? '#ff3b30' : hpCol(p.hp / p.mh);
      bar.appendChild(i); row.append(nm, bar); el.appendChild(row);
    }
    const bd = document.createElement('div'); bd.id = 'ffbadge';
    if (skS) { bd.textContent = `Team ${SK_NAMES[myTeamSk] || ''}`; bd.style.color = SK_COLS[myTeamSk] || '#fff'; }
    else if (myTeam) { bd.textContent = 'Raiding party'; bd.style.color = '#d6704a'; }
    else { bd.textContent = FF ? '⚠ FRIENDLY FIRE: ON' : 'Friendly fire: off'; bd.style.color = FF ? '#ff9f43' : '#8a90a8'; }
    el.appendChild(bd);
  }
}

