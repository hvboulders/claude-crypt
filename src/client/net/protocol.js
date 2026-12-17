// Server message handling: snapshots, rooms, events, roster, relics and the feed.
// ---------- messages ----------
function onMsg(m) {
  if (m.t === 'full') {
    if (reconnecting) { try { ws.close(); } catch { /* ignore */ } return; } // a place may free up: keep trying
    $('err').textContent = 'That room is full. Pick another room or open a new one.'; try { ws.close(); } catch { /* ignore */ } return;
  }
  if (m.t === 'noraid') {
    if (reconnecting) { try { ws.close(); } catch { /* ignore */ } return; } // the party may grow back: keep trying
    $('err').textContent = m.why === 'off' ? 'Raiders are switched off in this room.' : m.why === 'party' ? 'Raiders need at least one hero in the room first.' : 'Raiders cannot join this room right now.';
    try { ws.close(); } catch { /* ignore */ } pollParty(); return;
  }
  if (m.t === 'tstat') { tstStat(m); return; }
  if (m.t === 'skend') { showSkRes(m); return; }
  if (m.t === 'raidend') { showRaidRes(m); return; }
  if (m.t === 'raidgone') { showRaidGone(m); return; }
  if (m.t === 'noroom') {
    if (reconnecting) { try { ws.close(); } catch { /* ignore */ } return; } // the room cap may free up: keep trying
    $('err').textContent = m.why === 'testing' ? 'The testing ground is for heroes only: pick a hero class and leave Skirmish and raiding off.' : m.why === 'dungeon' ? 'That name is a dungeon room: switch to Dungeon co-op, or pick another name.' : m.why === 'skirmish' ? 'That name is a Skirmish arena: switch to Skirmish, or pick another name.' : m.why === 'max' ? `All ${m.max || roomMax} rooms are in use. Join one of the open rooms instead.` : m.why === 'name' ? 'Room names need at least one letter or digit.' : m.why === 'censor' ? 'That room name is not allowed on this server.' : 'That room has closed.';
    try { ws.close(); } catch { /* ignore */ } pollParty(); return;
  }
  if (m.t === 'badpw') {
    reconnecting = false; $('reconn').style.display = 'none';
    $('err').textContent = PW ? 'Wrong password.' : 'This server needs a password.'; store.set('crypt_pw', ''); $('pw').style.display = ''; $('pw').focus(); return;
  }
  if (m.t === 'idle') { idleL = m.l || []; renderKick(); return; }
  if (m.t === 'kickvote') {
    const had = kickV; kickV = m.to ? { to: m.to, name: m.name, v: m.v || [], need: m.need | 0, idle: !!m.idle } : null;
    if (kickV && kickV.to === myId && (!had || had.to !== myId)) { bannerText = kickV.idle ? 'Your party is voting to remove you for being idle. Move to stay!' : 'Your party has started a vote to remove you.'; bannerUntil = performance.now() + 6000; }
    renderKick(); return;
  }
  if (m.t === 'kicked') { showKicked(m); return; }
  if (m.t === 'endvote') { voteV = m.v || []; voteNeed = m.need | 0; renderEndRun(); return; }
  if (m.t === 'afkwarn') { bannerText = `Still there? The run ends in ${m.secs}s if nobody does anything.`; bannerUntil = performance.now() + 6000; return; }
  if (m.t === 'shutdown') { bannerText = 'The server is restarting — you will be reconnected automatically.'; bannerUntil = performance.now() + 8000; return; }
  if (m.t === 'runend') { showRunEnd(m); return; }
  if (m.t === 'init') {
    if (reconnecting) { reconnecting = false; if (reconnTimer) { clearTimeout(reconnTimer); reconnTimer = 0; } $('reconn').style.display = 'none'; bannerText = 'Reconnected'; bannerUntil = performance.now() + 2500; }
    players.clear(); enemies.clear(); voteV = []; voteNeed = 0; myTeam = m.tm | 0; raid = null; raidWait = 0; smokes = []; snares = []; raidNote = null; hideRaidRes(); skS = null; skFlo = null; skRes = null; myTeamSk = -1; hideSkRes(); tstLeave(); document.body.classList.toggle('raider', !!myTeam);
    myId = m.id; if (shriekMsg) sendShout(); if (m.room) { joinRoom = m.room; myRid = m.rid || 'main'; $('roomName').value = m.room; document.title = 'Crypt — ' + m.room; try { history.replaceState(null, '', myRid === 'main' ? location.pathname : '?room=' + encodeURIComponent(myRid)); } catch { /* ignore */ } }
    kickD = m.kd | 0; idleL = []; kickV = null; FF = m.ff; if (TOUCH) touchFirstRun(); { const w = document.getElementById('ffwarn'); if (w) w.style.display = FF ? '' : 'none'; } ET = m.et; CAT = m.shop || []; SHR_CAT = m.shr || []; POT_MAX = m.pmax || 2; shrRows = []; shrBank = 0; myPots = 0; closeShrine(); CKS = m.ck || []; RELIC_DEF = {}; RELIC_ORDER = []; for (const [id, n, d, c, ic] of m.rl || []) { RELIC_DEF[id] = { n, d, c, ic }; RELIC_ORDER.push(id); }
    // if the host opened the game via localhost, friends need the network address instead
    INVITE = (/^(localhost|127\.|\[?::1)/.test(location.hostname) ? ((m.urls && m.urls[0]) || location.origin) : location.origin) + (myRid === 'main' ? '' : '/?room=' + encodeURIComponent(myRid));
    $('invite').textContent = '🔗 Copy invite link' + (myRid === 'main' ? '' : ' · ' + joinRoom);
    $('invite').style.display = myTeam ? 'none' : 'block'; joined = true; $('lobby').style.display = 'none'; renderEndRun();
    $('ctlBtn').style.display = '';
  } else if (m.t === 'floor') {
    W = m.w; H = m.h; depth = m.d; grid = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) grid[i] = m.g.charCodeAt(i) - 48;
    seen = new Uint8Array(W * H); vis = new Uint8Array(W * H);
    sizeMinimap();
    crack = new Set(); for (const [cx, cy] of m.cr || []) crack.add(cy * W + cx);
    VIS_T = 8 * (m.vs || 1); modList = m.md || []; biome = m.bm || null; xroads = m.xr || null; xvotes = [0, 0, 0]; if (xroads) seen.fill(1); if (m.ts) { tstMode = true; seen.fill(1); tstEnter(); } skFlo = m.ks || null; if (skFlo) { seen.fill(1); skRes = null; hideSkRes(); } hazards = m.hz || []; hzState = new Map();
    buildTorches(); resetRender(); renderMods();
    shopPos = m.sh; closeShop(); closeShrine(); closeChecks(); shopState = 0;
    shrines = []; for (let i = 0; i < W * H; i++) if (grid[i] === 4) shrines.push([((i % W) + .5) * TILE, (((i / W) | 0) + .5) * TILE]);
    pings = new Set(); for (const [px, py] of m.pg || []) pings.add(py * W + px);
    goalDefs = m.go || []; glSt = new Map(); puzDefs = m.pz || []; pzSt = new Map(); pzHint = new Set(); closeGive();
    enemies.clear(); loot = []; arrows = []; eshots = []; tele = []; bombs = []; stairsSeen = false; fx = []; floaters = [];
    pins = []; pinBorn.clear(); pinsSynced = false;
    bannerText = `Floor ${depth}${biome ? ' · ' + biome[1] : ''}${modList.length ? ' · ' + modList.map((q) => q[1]).join(' + ') : ''}`; bannerUntil = performance.now() + (modList.length || (biome && (depth - 1) % 3 === 0) ? 4000 : 2500); if (m.ts) bannerText = 'Testing ground'; else if (m.ks) bannerText = 'Skirmish arena';
    if (biome && (depth - 1) % 3 === 0 && biome[3]) { const d = document.createElement('div'); d.className = 'fm'; d.style.borderLeft = '3px solid ' + rgb(PALS[biome[2]].wl, 1.6); d.textContent = `${biome[1]}: ${biome[3]}`; addFeed(d, 9000); } // the first floor of each biome explains it
    if (xroads) { bannerText = 'The Crossroads · choose your path'; bannerUntil = performance.now() + 5000; const d = document.createElement('div'); d.className = 'fm'; d.style.borderLeft = '3px solid ' + rgb(PALS[3].wl, 1.8); d.textContent = biome[3]; addFeed(d, 12000); }
    for (const q of modList) { const d = document.createElement('div'); d.className = 'fm'; d.style.borderLeft = '3px solid ' + q[3]; d.textContent = `${q[1]}: ${q[2]}`; addFeed(d, 9000); }
  } else if (m.t === 'chat') {
    showChat(m);
  } else if (m.t === 'shout') {
    shouts.set(m.pid, { text: String(m.text || '').slice(0, 28), t0: performance.now(), until: performance.now() + 2600 });
  } else if (m.t === 'pins') {
    const now = performance.now(), had = new Set(pins.map((q) => q[0]));
    pins = m.l; const live = new Set(pins.map((q) => q[0]));
    for (const q of pins) if (!had.has(q[0])) { pinBorn.set(q[0], now); if (pinsSynced) feedEmote(q[1], q[2], 'pinned'); }
    for (const id of [...pinBorn.keys()]) if (!live.has(id)) pinBorn.delete(id);
    pinsSynced = true; mmLast = 0;
  } else if (m.t === 'tiles') {
    applyTiles(m);
  } else if (m.t === 'ck') {
    for (const [id, b, chance, cd, used] of m.l) { ckInfo[id] = { b, chance, used }; ckEnd[id] = performance.now() + cd * 1000; }
    myDisc = m.disc || 0; if (ckOpen) renderChecks(); if (shopOpen) renderShop();
  } else if (m.t === 'cknote') {
    if (ckNoteEl) { ckNoteEl.textContent = m.text; ckNoteT = 4; }
    if (shopOpen) { shopNote = m.text; shopNoteOk = false; shopNoteT = 3; renderShop(); }
    const d = document.createElement('div'); d.textContent = m.text; d.style.color = '#ffcf8a'; addFeed(d);
  } else if (m.t === 'reveal') {
    revealMap(m.c);
  } else if (m.t === 'ping') {
    for (const [px, py] of m.d) pings.add(py * W + px);
  } else if (m.t === 'ro') {
    roster = m.l; renderRelics(); renderEndRun(); renderKick();
    const mine = roster.find((x) => x[0] === myId); myGold = mine ? mine[4] : 0; myPots = mine ? mine[9] | 0 : 0; $('gold').textContent = myGold;
    if (shopOpen) renderShop();
    if (shrOpen) renderShrine();
    if (giveOpen) renderGive();
  } else if (m.t === 'shrine') {
    shrRows = m.items; shrBank = m.bank | 0;
    if (m.res) { shrNote = m.res.text; shrNoteOk = m.res.ok; shrNoteT = 3; }
    if (shrOpen) renderShrine();
  } else if (m.t === 'shop') {
    shopItems = m.items; shopStash = m.lk || [];
    if (m.res) { shopNote = m.res.text; shopNoteOk = m.res.ok; shopNoteT = 3; }
    if (shopOpen) renderShop();
  } else if (m.t === 's') {
    const ids = new Set();
    for (const [id, x, y, a, hp, mh, state, cls, abf, rev, nb, stl, qv, el, s2, bf, ex, sfx, skt] of m.p) {
      ids.add(id);
      let p = players.get(id);
      if (!p) { p = { x, y, a }; players.set(id, p); }
      Object.assign(p, { tx: x, ty: y, ta: a, hp, mh, state, cls, abf, rev, bombs: nb, st: stl, elem: el | 0, s2: s2 || 0, bf: bf | 0, ex: ex || 0, sfx: sfx | 0, sk: skt == null ? -1 : skt }); // bf: song buffs (1 dmg, 2 haste, 4 guard), pylon ward (8), Bard playing (16); ex: the Bard's [notes so far, song cooldown fractions...] or the Artificer's satchel [cogs, coils, crystals]
      const nowT = performance.now();
      if (qv >= 0) { // praying: keep a local clock for the timing ring, set once and nudged by later snapshots
        const implied = nowT - qv * QTE_MS;
        if (p.qT0 == null) { if (!(p.qHold > nowT)) p.qT0 = implied; } else p.qT0 += (implied - p.qT0) * .15;
      } else p.qT0 = null;
    }
    for (const id of [...players.keys()]) if (!ids.has(id)) players.delete(id);
    const eids = new Set();
    sanct = m.sz || []; smokes = m.sm || []; snares = m.sn || []; raid = m.rd || null; raidWait = myTeam && players.get(myId) && players.get(myId).state === 4 ? 1 : 0;
    for (const [id, type, x, y, hp, mh, a, wf, aw, fz, sx, bn, ld, spf, mk, mke, pn] of m.e) {
      eids.add(id);
      let e = enemies.get(id);
      if (!e) { e = { x, y, a }; enemies.set(id, e); }
      if (e.hp != null && hp < e.hp) e.hit = .14;
      Object.assign(e, { tx: x, ty: y, ta: a, type, hp, mh, wf, aw, fz, sx: sx || 0, bn: bn || 0, ld: ld || 0, spf: spf || 0, mk: mk || 0, mke: mke | 0, pn: pn | 0, id }); // sx: 1 stunned, 2 charging
    }
    eshots = m.eb || []; eshotsT = performance.now(); tele = m.tg || []; // tele: boss ground attacks [x, y, r, progress, colour] and rush lanes [x, y, 0, progress, colour, angle, length, width]
    for (const id of [...enemies.keys()]) if (!eids.has(id)) enemies.delete(id);
    pzSt = new Map(); for (const [id, st, pr, mk2] of m.pz || []) pzSt.set(id, [st, pr, mk2]);
    glSt = new Map(); for (const [id, st, pr, a, b] of m.gl || []) glSt.set(id, [st, pr, 0, a, b]);
    loot = m.l; arrows = m.ar || []; arrowsT = performance.now(); bombs = m.bm || []; bombsT = arrowsT; flasks = m.fk || []; pools = m.pl || []; hzState = new Map(); for (const [i, st, pr] of m.hs || []) hzState.set(i, [st, pr]);
    stairs = m.st ? { x: m.st[0], y: m.st[1], open: !!m.st[2] } : null; xvotes = m.xv || [0, 0, 0];
    shopState = m.sk || 0; drags = m.dr || []; draggable = new Set(m.dd || []); gadgets = m.gd || []; gadgetsT = performance.now(); { const seenG = new Set(); for (const g of gadgets) { seenG.add(g[0]); let v = gview.get(g[0]); if (!v) { v = { x: g[2], y: g[3] }; gview.set(g[0], v); } v.tx = g[2]; v.ty = g[3]; if (Math.hypot(v.tx - v.x, v.ty - v.y) > 160) { v.x = v.tx; v.y = v.ty; } } for (const id of [...gview.keys()]) if (!seenG.has(id)) gview.delete(id); } // gadgets: [id, type, x, y, life fraction, parts, owner, shell x, shell y, shell progress, aim]
    level = m.lv; xp = m.xp; xpn = m.xn; phase = m.ph; phaseMsg = m.pm; skS = m.ks || null;
    for (const e of m.ev) onEvent(e);
    const me = players.get(myId);
    if (me) {
      myCls = me.cls; if (me.sk >= 0) myTeamSk = me.sk;
      if (lastHp !== null && me.hp < lastHp) flash = 1;
      lastHp = me.hp;
    }
  }
}

function onEvent(e) {
  if (e.k === 'swing') fx.push({ type: 'swing', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, col: CLS[e.c].col, life: .16, max: .16 });
  else if (e.k === 'emote') { bubbles.set(e.pid, { em: e.e, until: performance.now() + 2800 }); feedEmote(e.pid, e.e, 'says'); }
  else if (e.k === 'pulse') { // a prayer starting (no q) or finishing: perfect gold, good green, poor grey
    const col = e.q === 2 ? '#ffe27a' : e.q === 1 ? '#7dffa0' : e.q === 0 ? '#aab0c0' : '#bfe8ff';
    fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col, life: .5, max: .5 });
    if (e.q === 2) for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283, sp = 40 + Math.random() * 90; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: .6, max: .6, col: i % 2 ? '#ffe27a' : '#fff6c8' }); }
  } else if (e.k === 'zap') { // chain lightning: a jagged bolt along each hop, with a flash at every target
    const line = [];
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, ay] = e.pts[i - 1], [bx, by] = e.pts[i], dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(d / 14)), nx = -dy / d, ny = dx / d;
      if (i === 1) line.push([ax, ay]);
      for (let k = 1; k <= n; k++) { const j = k === n ? 0 : (Math.random() - .5) * 11; line.push([ax + dx * k / n + nx * j, ay + dy * k / n + ny * j]); }
    }
    fx.push({ type: 'zap', line, nodes: e.pts.slice(1), life: .3, max: .3 });
    for (const [x, y] of e.pts.slice(1)) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, sp = 40 + Math.random() * 90; particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .3, max: .3, col: i % 2 ? '#cfe0ff' : '#ffffff' }); }
  }
  else if (e.k === 'bash') fx.push({ type: 'bash', x: e.x, y: e.y, a: e.a, r: e.r, life: .26, max: .26 });
  else if (e.k === 'dislodge') for (let i = 0; i < Math.min(8, e.n * 2); i++) { const a = Math.random() * 6.283, sp = 70 + Math.random() * 110; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: .45, max: .45, col: i % 2 ? '#d8c39a' : '#ffffff' }); }
  else if (e.k === 'shatter') {
    fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#ff9a3a', life: .45, max: .45, fill: true });
    for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, sp = 30 + Math.random() * 120; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: .5, max: .5, col: i % 3 ? '#ff7a2a' : i % 2 ? '#ffd36a' : '#8fe0a0' }); }
  } else if (e.k === 'flame') for (let i = 0; i < 9; i++) { // the flamethrower: a stream of fire along the cone
    const a = e.a + (Math.random() - .5) * .6, sp = 150 + Math.random() * 120, l = .25 + Math.random() * .2;
    particles.push({ x: e.x + Math.cos(e.a) * 12, y: e.y + Math.sin(e.a) * 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: l, max: l, col: i % 3 === 0 ? '#ffe08a' : i % 3 === 1 ? '#ff9a3a' : '#ff5a1a' });
  }
  else if (e.k === 'nova') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#9be9ff', life: .6, max: .6, fill: true }); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, life: .5, max: .5, col: '#cfeeff', sz: 2 }); } }
  else if (e.k === 'burst') fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#c9a6ff', life: .22, max: .22, fill: true });
  else if (e.k === 'trail') fx.push({ type: 'swing', x: e.x - Math.cos(e.a) * 14, y: e.y - Math.sin(e.a) * 14, a: e.a, r: 30, arc: .3, col: '#ffcf9a', life: .28, max: .28 });
  else if (e.k === 'crash') { // a Lancer drove its skewered prey into a wall
    fx.push({ type: 'ring', x: e.x, y: e.y, r: 34, col: '#ffa24d', life: .35, max: .35, fill: true }); fx.push({ type: 'ring', x: e.x, y: e.y, r: 52, col: '#fff1d6', life: .3, max: .3 });
    for (let i = 0; i < 16; i++) { const a = e.a + Math.PI + (Math.random() - .5) * 2.4, sp = 80 + Math.random() * 170; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .5, max: .5, col: i % 2 ? '#ffd9a0' : '#9aa4b8' }); }
    const dd = Math.hypot(e.x - cam.x, e.y - cam.y); shake = Math.max(shake, 8 * Math.max(0, 1 - dd / 320));
  }
  else if (e.k === 'chain') { const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(d / 9)); for (let i = 0; i <= n; i++) particles.push({ x: e.x + dx * i / n, y: e.y + dy * i / n, vx: 0, vy: 0, life: .32, max: .32, col: i % 2 ? '#d6d6e6' : '#8a8aa0', sz: 2 }); fx.push({ type: 'ring', x: e.tx, y: e.ty, r: 20, col: '#d6704a', life: .25, max: .25 }); }
  else if (e.k === 'smoke') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r || 64, col: '#9a9aa8', life: .5, max: .5, fill: true }); for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283, sp = 20 + Math.random() * 70; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .7, max: .7, col: i % 2 ? '#8a8a98' : '#b8b8c4', sz: 3 }); } }
  else if (e.k === 'net') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r || 50, col: '#d6c27a', life: .6, max: .6 }); for (let i = 0; i < 10; i++) { const a = i * .628; particles.push({ x: e.x + Math.cos(a) * (e.r || 50), y: e.y + Math.sin(a) * (e.r || 50), vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 60, life: .4, max: .4, col: '#d6c27a', sz: 2 }); } }
  else if (e.k === 'jam') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r || 110, col: '#8fb86a', life: .5, max: .5 }); for (let i = 0; i < 10; i++) { const a = Math.random() * 6.283, d = Math.random() * (e.r || 110); particles.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: 0, vy: -20, life: .5, max: .5, col: '#cfeec0', sz: 2 }); } }
  else if (e.k === 'wail') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r || 112, col: '#b06ad6', life: .6, max: .6 }, { type: 'ring', x: e.x, y: e.y, r: (e.r || 112) * .6, col: '#e0b8ff', life: .45, max: .45, fill: true }); }
  else if (e.k === 'hex') { fx.push({ type: 'ring', x: e.x, y: e.y, r: 24, col: '#b06ad6', life: .6, max: .6, fill: true }); for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50 - 20, life: .6, max: .6, col: i % 2 ? '#b06ad6' : '#e0b8ff', sz: 2 }); } }
  else if (e.k === 'snare') { fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r || 22, col: '#8fb86a', life: .4, max: .4 }); for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: .3, max: .3, col: '#d8d8c0', sz: 2 }); } }
  else if (e.k === 'estrike') fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#ff4d4d', life: .2, max: .2, fill: true });
  else if (e.k === 'shblock') { fx.push({ type: 'ring', x: e.x, y: e.y, r: 14, col: '#cfe4ff', life: .16, max: .16 }); for (let i = 0; i < 5; i++) { const a = e.a + (Math.random() - .5) * 1.8, sp = 60 + Math.random() * 90; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .25, max: .25, col: '#e8f2ff' }); } } // a blow or a shot met the Warrior's shield
  else if (e.k === 'gcone') fx.push({ type: 'swing', x: e.x, y: e.y, a: e.a, r: e.r, arc: e.arc, col: '#ffd34d', life: .22, max: .22 }); // the Artificer's Q: the cone it just swept
  else if (e.k === 'ring') fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: e.c, life: .4, max: .4 }); // summons, minions crumbling, a boar hitting a wall, slimes bursting out
  else if (e.k === 'note') { // a Bard's note: a glyph floats up from the Bard, the colour and pitch following the arrow pressed
    const NC = ['#7dffa0', '#6ec8ff', '#ffe27a', '#ff8fd0']; floaters.push({ x: e.x + (e.i - 1.5) * 9, y: e.y - 6, txt: ['♪', '♫', '♩', '♬'][e.n & 3], col: NC[e.n & 3], life: .8, big: 0 });
  } else if (e.k === 'sour') { floaters.push({ x: e.x, y: e.y - 6, txt: '✗', col: '#ff6b6b', life: .7, big: 0 }); }
  else if (e.k === 'song') { // a finished song: a wide ring in the song's colour, with notes drifting up from it
    fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: e.c, life: .8, max: .8 }, { type: 'ring', x: e.x, y: e.y, r: e.r * .6, col: e.c, life: .6, max: .6, fill: true });
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, d = Math.random() * e.r * .8; particles.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: 0, vy: -30 - Math.random() * 30, life: .8, max: .8, col: e.c, sz: 2 }); }
  } else if (e.k === 'shriek') { fx.push({ type: 'bash', x: e.x, y: e.y, a: e.a, r: e.r, life: .3, max: .3 }, { type: 'ring', x: e.x + Math.cos(e.a) * e.r * .5, y: e.y + Math.sin(e.a) * e.r * .5, r: e.r * .6, col: '#ff8fd0', life: .3, max: .3 }); }
  else if (e.k === 'build') { // a gadget assembled: sparks and a puff
    fx.push({ type: 'ring', x: e.x, y: e.y, r: 26, col: '#ffd34d', life: .45, max: .45 });
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, sp = 40 + Math.random() * 90; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: .5, max: .5, col: i % 2 ? '#ffd34d' : '#e8e8f2' }); }
  } else if (e.k === 'gshot') { const g = e.a; for (let i = 0; i < 4; i++) particles.push({ x: e.x + Math.cos(g) * 12, y: e.y + Math.sin(g) * 12, vx: Math.cos(g) * 90 + (Math.random() - .5) * 40, vy: Math.sin(g) * 90 + (Math.random() - .5) * 40, life: .18, max: .18, col: '#ffe9a0' }); }
  else if (e.k === 'coil') { // a Stun Coil pulse: a blue ring and a jagged arc to each enemy it zapped
    fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#6ec8ff', life: .35, max: .35 });
    for (const [tx, ty] of e.pts) { const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(d / 12)), nx = -dy / d, ny = dx / d; for (let i = 0; i <= n; i++) { const t = i / n, j = i === 0 || i === n ? 0 : (Math.random() - .5) * 10; particles.push({ x: e.x + dx * t + nx * j, y: e.y + dy * t + ny * j, vx: 0, vy: 0, life: .2, max: .2, col: '#cfeeff', sz: 2 }); } }
  }
  else if (e.k === 'blast') { // a Fuse Imp going off
    fx.push({ type: 'ring', x: e.x, y: e.y, r: e.r, col: '#ff8a2a', life: .35, max: .35, fill: true }, { type: 'ring', x: e.x, y: e.y, r: e.r * 1.1, col: '#ffe08a', life: .3, max: .3 });
    for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283, sp = 40 + Math.random() * 130; particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .45 + Math.random() * .25, max: .7, col: i % 3 ? '#ff7a2a' : '#ffe08a' }); }
    const dd = Math.hypot(e.x - cam.x, e.y - cam.y); shake = Math.max(shake, 5 * Math.max(0, 1 - dd / 260));
  }
  else if (e.k === 'boom') {
    fx.push({ type: 'boom', x: e.x, y: e.y, life: .5, max: .5 });
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.283, sp = 50 + Math.random() * 140;
      particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: .5 + Math.random() * .3, max: .8, col: i % 3 ? '#ffb347' : '#ffe9a0' });
    }
    const dd = Math.hypot(e.x - cam.x, e.y - cam.y); shake = Math.max(shake, 9 * Math.max(0, 1 - dd / 320));
  } else if (e.k === 'pick') floaters.push({ x: e.x, y: e.y, txt: e.txt, col: e.col, life: 1.1, big: 0 });
  else if (e.k === 'dmg') {
    const col = e.t === 0 ? (e.c ? '#ffd34d' : '#fff') : e.t === 1 ? '#ff6b6b' : '#7dffa0';
    floaters.push({ x: e.x, y: e.y, txt: (e.t === 2 ? '+' : '') + e.v + (e.c ? '!' : ''), col, life: .8, big: e.c });
    if (e.t === 0) for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.283, s = 40 + Math.random() * 80;
      particles.push({ x: e.x, y: e.y + 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .3, col: '#c8ccff' });
    }
  } else if (e.k === 'roll') {
    const R = RES_TXT[e.res];
    if (e.q) { // a quiet roll (the Rogue's Shadowstep): just a floater, no dice box and no feed line
      const lab = { crit: 'Unseen!', ok: 'Hidden', fail: 'Seen', fumble: 'Clumsy!' }[e.res];
      floaters.push({ x: e.x, y: e.y - 26, txt: `${e.cname} ${e.tot} vs ${e.dc}: ${lab}`, col: R[1], life: 1.5, big: 0 });
    } else if (e.pid === myId) showRoll(e);
    else { const d = document.createElement('div'); d.textContent = `${e.name}: ${e.cname} ${e.d}${e.b < 0 ? '-' : '+'}${Math.abs(e.b)} = ${e.tot} \u2014 ${R[0]}. ${e.text}`; d.style.color = R[1]; addFeed(d); }
  } else if (e.k === 'relic') {
    showRelic(e);
  } else if (e.k === 'msg') {
    const d = document.createElement('div'); d.textContent = e.text; addFeed(d);
  } else if (e.k === 'banner') {
    bannerText = e.text; bannerUntil = performance.now() + 3500;
  }
}
let relicHide = 0, relicSig = '';
function showRelic(e) {
  const el = $('relicpop'); clearTimeout(relicHide);
  el.innerHTML = ''; el.style.color = e.col;
  for (const [cls, txt] of [['rk', e.pid === myId ? 'You found a relic' : `${e.name} found a relic`], ['rn', e.rn], ['rd', e.rd]]) {
    const d = document.createElement('div'); d.className = cls; d.textContent = txt; el.appendChild(d);
  }
  el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  relicHide = setTimeout(() => { el.style.display = 'none'; }, 4200);
  fx.push({ type: 'ring', x: (players.get(e.pid) || {}).x || 0, y: (players.get(e.pid) || {}).y || 0, r: 60, col: e.col, life: .8, max: .8 });
}
let modList = [];
function renderMods() { // the floor's modifiers, as chips under the floor title (hover for what they do)
  const el = $('mods'); el.innerHTML = ''; document.body.classList.toggle('hasmods', modList.length > 0);
  for (const [id, n, d, c] of modList) { const sp = document.createElement('span'); sp.textContent = n; sp.title = d; sp.style.setProperty('--c', c); el.appendChild(sp); }
}
function renderRelics() { // my relics, from the roster
  const mine = roster.find((x) => x[0] === myId), list = (mine && mine[8]) || [], sig = list.join(',');
  if (sig === relicSig) return; relicSig = sig;
  const el = $('relics'); el.innerHTML = '';
  for (const id of list) {
    const R = RELIC_DEF[id]; if (!R) continue;
    const row = document.createElement('div'); row.className = 'rc'; row.style.setProperty('--c', R.c);
    const i = document.createElement('i'); i.textContent = R.ic;
    const t = document.createElement('div'), tn = document.createElement('b'); tn.textContent = R.n; t.append(tn, R.d);
    row.append(i, t); el.appendChild(row);
  }
}
const hexRgb = (h) => `${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)}`;
function addFeed(d, life = 7000) {
  const f = $('feed'); f.appendChild(d); f.appendChild(document.createElement('br'));
  while (f.children.length > 16) f.removeChild(f.firstChild);
  setTimeout(() => d.remove(), life);
}

