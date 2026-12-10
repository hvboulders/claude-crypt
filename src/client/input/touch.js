// Touch controls: floating stick, action buttons, menu and touch HUD.
// ---------- touch controls ----------
// Left thumb: a floating stick. Right thumb: Attack (hold; drag to aim), Secondary and Ability (tap to cast, or drag to aim and let go).
// Auto-aim picks the nearest enemy when you are not dragging. Everything else (bombs, potions, shop, chat, emotes, ...) lives in the menu.
const T = { mx: 0, my: 0, atk: false, down: 0, aim: null, aimEnd: 0, aimBy: '', auto: (() => { try { return localStorage.getItem('crypt_auto') !== '0'; } catch { return true; } })(), pin: false, moveDir: null, stick: { id: -1, ox: 0, oy: 0 } };
const AUTO_RANGE = 300;
function autoTarget() {
  const me = players.get(myId); if (!me) return null;
  let best = null, bd = AUTO_RANGE;
  for (const e of enemies.values()) { if (e.hp <= 0) continue; const d = Math.hypot(e.x - me.x, e.y - me.y); if (d < bd) { bd = d; best = e; } }
  return best;
}
function touchAim() {
  if (T.aim != null) { if (T.aimEnd && performance.now() > T.aimEnd) { T.aim = null; T.aimEnd = 0; } else return T.aim; }
  if (T.auto) {
    const me = players.get(myId), t = autoTarget();
    if (me && t) return Math.atan2(t.y - me.y, t.x - me.x);
    if (T.moveDir != null) return T.moveDir;
  }
  return lastAim;
}
function touchReset() { T.mx = T.my = 0; T.atk = false; T.down = 0; T.aim = null; T.stick.id = -1; $('tbase').classList.remove('live'); placeIdleBase(); for (const id of ['tatk', 'tab', 'tsec']) $(id).classList.remove('on'); }
function placeIdleBase() {
  const b = $('tbase'), lefty = document.body.classList.contains('lefty'), pt = innerHeight > innerWidth;
  if (T.stick.id !== -1) return;
  b.style.left = (lefty ? innerWidth - 92 : 92) + 'px'; b.style.top = (innerHeight - (pt ? 150 : 94)) + 'px'; $('tknob').style.transform = '';
}
if (TOUCH) {
  // movement stick
  const zone = $('tzone'), base = $('tbase'), knob = $('tknob'), R = 56;
  zone.addEventListener('pointerdown', (e) => {
    if (T.stick.id !== -1 || !joined) return; e.preventDefault(); zone.setPointerCapture(e.pointerId);
    T.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY }; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('live'); knob.style.transform = '';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== T.stick.id) return;
    let dx = e.clientX - T.stick.ox, dy = e.clientY - T.stick.oy, d = Math.hypot(dx, dy);
    if (d > R * 1.5) { const k = (d - R * 1.5) / d; T.stick.ox += dx * k; T.stick.oy += dy * k; dx = e.clientX - T.stick.ox; dy = e.clientY - T.stick.oy; d = Math.hypot(dx, dy); base.style.left = T.stick.ox + 'px'; base.style.top = T.stick.oy + 'px'; } // the base follows a thumb that wanders off
    const c = Math.min(d, R), ux = d ? dx / d : 0, uy = d ? dy / d : 0;
    knob.style.transform = `translate(${(ux * c).toFixed(1)}px, ${(uy * c).toFixed(1)}px)`;
    if (d < 12) { T.mx = T.my = 0; } else { T.mx = ux; T.my = uy; T.moveDir = Math.atan2(uy, ux); }
  });
  const stickEnd = (e) => { if (e.pointerId !== T.stick.id) return; T.stick.id = -1; T.mx = T.my = 0; base.classList.remove('live'); placeIdleBase(); };
  zone.addEventListener('pointerup', stickEnd); zone.addEventListener('pointercancel', stickEnd);
  // action buttons
  function bindBtn(el, kind) {
    let rec = null;
    el.addEventListener('pointerdown', (e) => {
      if (rec || !joined) return; e.preventDefault(); el.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect(); rec = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, dragged: false, used: false };
      el.classList.add('on'); T.down++; T.aim = null; T.aimEnd = 0;
      if (kind === 'atk') T.atk = true;
      else if (kind === 'sec' && (players.get(myId) || {}).cls === 0) { T.sec = true; sLatch = true; rec.used = true; } // the Warrior: a tap bashes, holding the button raises the shield (the server tells them apart)
      else if (kind === 'ab' && (players.get(myId) || {}).cls === CLS_BARD) { bardHold = bardHold > performance.now() ? 0 : performance.now() + 8000; rec.used = true; } // the Bard: the button opens and closes the notepad
      else if (kind === 'ab') { const me = players.get(myId); if (me && qteNow(me) >= 0) { abLatch = true; sendQte(); rec.used = true; } } // the Cleric's prayer: the second press is the timing press
    });
    el.addEventListener('pointermove', (e) => {
      if (!rec || e.pointerId !== rec.id) return;
      const dx = e.clientX - rec.cx, dy = e.clientY - rec.cy;
      if (Math.hypot(dx, dy) > 22) { rec.dragged = true; T.aim = Math.atan2(dy, dx); T.aimEnd = 0; T.aimBy = kind; }
    });
    const end = (e) => {
      if (!rec || e.pointerId !== rec.id) return;
      const r = rec; rec = null; el.classList.remove('on'); T.down = Math.max(0, T.down - 1);
      if (kind === 'atk') T.atk = false;
      else if (kind === 'sec' && T.sec) { T.sec = false; sendInput(); }
      else if (!r.used && e.type === 'pointerup') { if (kind === 'ab') abLatch = true; else sLatch = true; if (r.dragged) T.aimEnd = performance.now() + 120; sendInput(); } // cast on release, at the aimed angle
      if (r.dragged && kind === 'atk') T.aimEnd = performance.now() + 60;
      if (!r.dragged) T.aim = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  bindBtn($('tatk'), 'atk'); bindBtn($('tab'), 'ab'); bindBtn($('tsec'), 'sec');
  addEventListener('blur', touchReset); document.addEventListener('visibilitychange', () => { if (document.hidden) touchReset(); else keepAwake(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') e.preventDefault(); }, true);
  addEventListener('resize', placeIdleBase); addEventListener('orientationchange', () => setTimeout(placeIdleBase, 200));
  placeIdleBase();
  // keep the screen on (a sleeping phone drops the connection)
  let wl = null;
  var keepAwake = async () => { try { if (navigator.wakeLock && !document.hidden && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } } catch { /* not allowed */ } };
  addEventListener('pointerdown', () => keepAwake(), { once: true });
  // pings and marks: pick an icon in the wheel, then tap the world or the map
  const setPin = (on) => { T.pin = on; document.body.classList.toggle('pinmode', on); $('tpin').style.display = on ? 'block' : 'none'; syncClose(); };
  window.setPin = setPin;
  cv.addEventListener('pointerdown', (e) => {
    if (!T.pin || e.pointerType !== 'touch' || !joined) return;
    const sc = Math.min(innerWidth, innerHeight) / VIEW_DIV; let wx = cam.x + (e.clientX - innerWidth / 2) / sc, wy = cam.y + (e.clientY - innerHeight / 2) / sc;
    let best = null, bd = 44; for (const en of enemies.values()) { const d = Math.hypot(en.x - wx, en.y - wy); if (d < bd) { bd = d; best = en; } } // fat fingers: snap onto a nearby enemy so it gets marked
    if (best) { wx = best.x; wy = best.y; }
    wheelSel = -1; sendPin(wx, wy); setPin(false);
  });
  // closing panels
  const panelOpen = () => shopOpen || shrOpen || ckOpen || giveOpen || T.pin;
  function syncClose() { $('tclose').style.display = panelOpen() ? 'flex' : 'none'; }
  setInterval(syncClose, 250);
  $('tclose').addEventListener('click', (e) => { e.preventDefault(); closeShop(); closeShrine(); closeChecks(); closeGive(); setPin(false); syncClose(); });
  $('tveil').addEventListener('click', (e) => { e.preventDefault(); closeWheel(); });
  // the menu
  const menu = $('tmenu'), grid = $('tmgrid'), setg = $('tmset');
  const toast = (txt) => { const d = document.createElement('div'); d.textContent = txt; addFeed(d, 4500); };
  const closeMenu = () => { menu.style.display = 'none'; };
  let menuT = 0;
  const openMenu = () => { if (!joined) return; menu.style.display = 'flex'; renderMenu(); clearInterval(menuT); menuT = setInterval(() => { if (menu.style.display === 'none') clearInterval(menuT); else renderMenu(); }, 500); };
  window.openMenu = openMenu;
  const nearStall = () => (typeof shopDist === 'function' && shopDist() < SHOP_OPEN) || (typeof shrDist === 'function' && shrDist() < SHOP_OPEN);
  const MENU = [
    ['💣', 'Bomb', (me) => 'x' + (me && me.bombs != null ? me.bombs : 0), () => { if (ws && ws.readyState === 1) ws.send('{"t":"bomb"}'); closeMenu(); }],
    ['🧪', 'Potion', () => myPots + '/' + POT_MAX, () => { shrSend({ t: 'potion' }); closeMenu(); }],
    ['🛒', 'Shop / Shrine', () => (nearStall() ? 'nearby' : ''), () => { closeMenu(); const was = shopOpen || shrOpen; toggleShop(); if (!was && !shopOpen && !shrOpen) toast('Walk up to the shopkeeper or a Stone Shrine first.'); }],
    ['🎲', 'Checks', () => '', () => { closeMenu(); toggleChecks(); }],
    ['🎁', 'Give', () => '', () => { closeMenu(); toggleGive(); if (!giveOpen) toast('You can only give while you are standing.'); }],
    ['💬', 'Chat', () => '', () => { closeMenu(); openChat(); }],
    ['😀', 'Emotes', () => '', () => { closeMenu(); wheelMode = 'emote'; touchWheel('emote'); }],
    ['📍', 'Ping / mark', () => '', () => { closeMenu(); wheelMode = 'pin'; touchWheel('pin'); }],
    ['🗺️', 'Map', () => '', () => { closeMenu(); toggleMap(); }],
    ['🔗', 'Invite', () => '', () => { closeMenu(); if (navigator.share) navigator.share({ title: 'Crypt', text: 'Join my Crypt party!', url: INVITE }).catch(() => {}); else copyInvite(); }],
    ['⏹', 'End run', () => '', () => { $('endrun').onclick(); setTimeout(renderMenu, 60); }],
  ];
  const SETTINGS = [
    ['🎯', () => 'Auto-aim', () => (T.auto ? 'on' : 'off'), () => { T.auto = !T.auto; try { localStorage.setItem('crypt_auto', T.auto ? '1' : '0'); } catch { /* */ } renderMenu(); }],
    ['↔️', () => 'Swap sides', () => (document.body.classList.contains('lefty') ? 'left-handed' : 'right-handed'), () => { const on = !document.body.classList.contains('lefty'); document.body.classList.toggle('lefty', on); try { localStorage.setItem('crypt_lefty', on ? '1' : '0'); } catch { /* */ } placeIdleBase(); renderMenu(); }],
    ['⛶', () => 'Fullscreen', () => (document.fullscreenElement ? 'on' : ''), () => { const d = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (d.requestFullscreen) d.requestFullscreen().catch(() => toast('Fullscreen is not allowed here.')); else toast('This browser has no fullscreen. On iPhone, use Share > Add to Home Screen.'); closeMenu(); }],
    ['🤐', () => 'Hide bad language', () => (cfLocked ? 'always on' : cfAvail ? (cfOn ? 'on' : 'off') : 'not available'), () => { if (cfAvail && !cfLocked) setCf(!cfOn); renderMenu(); }],
    ['❔', () => 'Help', () => '', () => { closeMenu(); $('thelp').style.display = 'block'; }],
  ];
  function renderMenu() {
    const me = players.get(myId); grid.textContent = ''; setg.textContent = '';
    const mk = (parent, icon, label, sub, fn, cls) => { const b = document.createElement('div'); b.className = 'mb' + (cls ? ' ' + cls : ''); const i = document.createElement('i'); i.textContent = icon; const t = document.createElement('span'); t.textContent = label; b.append(i, t); if (sub) { const sm = document.createElement('small'); sm.textContent = sub; b.appendChild(sm); } b.addEventListener('click', fn); parent.appendChild(b); };
    for (const [ic, lb, sub, fn] of MENU) {
      let label = lb, cls = '', s2 = sub(me);
      if (lb === 'End run') { const t = $('endrun').textContent || '⏹ End run'; label = t.replace(/^[^\w✔]+\s*/, '').replace(/ — click to withdraw/, '').replace(/^Click again to .*/, 'Tap again to confirm'); cls = $('endrun').className === 'mine' ? 'mine' : $('endrun').className ? 'hot' : ''; s2 = ''; if (label.length > 26) label = label.slice(0, 24) + '…'; }
      mk(grid, ic, label, s2, fn, cls);
    }
    for (const [ic, lb, sub, fn] of SETTINGS) mk(setg, ic, lb(), sub(), fn);
  }
  $('tmenubtn').addEventListener('click', (e) => { e.preventDefault(); openMenu(); });
  menu.addEventListener('click', (e) => { if (e.target === menu || e.target.id === 'tmclose') closeMenu(); });
  // the emote wheel by touch
  var wheelMode = 'emote';
  window.touchWheel = (mode) => { wheelMode = mode; if (wheelOpen) closeWheel(); openWheel(); $('wheelhub').textContent = mode === 'pin' ? 'Pick a ping icon' : 'Send an emote'; $('tveil').style.display = 'block'; };
  window.wheelTap = (i) => { if (!wheelOpen) return; if (wheelMode === 'pin') { stickySel = i; wheelSel = -1; closeWheel(); setPin(true); } else { wheelSel = i; closeWheel(true); } };
  // first-time hints
  $('thelpok').addEventListener('click', (e) => { e.preventDefault(); $('thelp').style.display = 'none'; try { localStorage.setItem('crypt_thelp', '1'); } catch { /* */ } });
  window.touchFirstRun = () => { let seen = ''; try { seen = localStorage.getItem('crypt_thelp'); } catch { /* */ } if (!seen) $('thelp').style.display = 'block'; };
  const rot = () => { const el = $('trot'); if (innerHeight > innerWidth && joined && !el.dataset.no) el.style.display = 'block'; else el.style.display = 'none'; };
  $('trot').addEventListener('click', () => { $('trot').dataset.no = '1'; $('trot').style.display = 'none'; });
  addEventListener('resize', rot); setInterval(rot, 1500);
} else {
  window.touchWheel = () => {}; window.wheelTap = () => {}; window.setPin = () => {}; window.touchFirstRun = () => {};
}
// the lobby's switch between touch and keyboard controls
$('tmodeA').textContent = TOUCH ? '📱 Touch controls are on. Use keyboard & mouse instead' : '⌨ Keyboard & mouse. Use touch controls instead';
$('tmodeA').addEventListener('click', (e) => { e.preventDefault(); try { localStorage.setItem('crypt_touch', TOUCH ? '0' : '1'); } catch { /* */ } const u = new URL(location.href); u.searchParams.delete('touch'); location.href = u.toString(); });
if (TOUCH) { $('mmcap').textContent = 'Tap the map to close it. Gold dot: stairs · $: shop'; $('name').removeAttribute('autofocus'); $('shopHint').innerHTML = '<b>Tap here</b> to <span id="shopHintTxt">open the shop</span>'; $('shopHint').addEventListener('click', (e) => { e.preventDefault(); toggleShop(); }); }
function touchHud(me, abn, sn, ready, sr, praying) { // the three buttons: icon, name and a dark sweep while recharging
  const ICON_A = ['🌀', '🌫️', '🙏', '🏹', '⚡', ['🔥', '⚡', '❄️'][me.elem | 0] || '🔮', '🎵', '🔧'], ICON_S = ['🛡️', '🗡️', '✨', '⚔️', '🍾', ['🔥', '⚡', '❄️'][me.elem | 0] || '🔮', '📢', '♻️'];
  const a = $('tab'), s = $('tsec');
  setText('tabl', praying ? 'NOW!' : abn); setText('tsecl', sn);
  if (a._i !== ICON_A[me.cls]) { a._i = ICON_A[me.cls]; a.firstChild.textContent = ICON_A[me.cls]; }
  if (s._i !== ICON_S[me.cls]) { s._i = ICON_S[me.cls]; s.firstChild.textContent = ICON_S[me.cls]; }
  noteSyncPad(me); buildSyncPad(me);
  const ra = praying ? 1 : ready, rs = sr;
  if (a._r !== ra) { a._r = ra; a.style.setProperty('--cd', ra.toFixed(2)); a.classList.toggle('ready', ra >= 1); }
  if (s._r !== rs) { s._r = rs; s.style.setProperty('--cd', rs.toFixed(2)); s.classList.toggle('ready', rs >= 1); }
}
function drawTouchAim() { // a dashed guide while a button is held, and a ring on the enemy that auto-aim is picking
  const me = players.get(myId); if (!TOUCH || !me || me.state !== 0 || !(T.atk || T.down > 0)) return;
  const t = T.aim == null && T.auto ? autoTarget() : null;
  if (t) { ctx.strokeStyle = 'rgba(255,230,120,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, 15, 0, 6.283); ctx.stroke(); }
  ctx.save(); ctx.translate(me.x, me.y); ctx.rotate(lastAim);
  ctx.strokeStyle = T.aim != null ? 'rgba(255,230,120,.9)' : 'rgba(255,255,255,.4)'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2; ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(84, 0); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(92, 0); ctx.lineTo(82, -5); ctx.lineTo(82, 5); ctx.fill(); ctx.restore();
}



// The Bard on a touch screen: the ♪ button opens a notepad of four arrow pads for a few seconds; every tap plays a note and keeps it open
let notePad = null;
function noteSyncPad(me) {
  const on = TOUCH && me && me.cls === CLS_BARD && me.state === 0 && bardHold > performance.now();
  if (!notePad && on) {
    notePad = document.createElement('div'); notePad.id = 'tnotes';
    NOTE_GLYPH.forEach((g, n) => {
      const b = document.createElement('button'); b.textContent = g; b.style.color = NOTE_COL[n];
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); bardHold = performance.now() + 8000; sendNote(n); sendInput(); });
      notePad.appendChild(b);
    });
    document.body.appendChild(notePad);
  }
  if (notePad) notePad.style.display = on ? 'flex' : 'none';
}

// The Artificer on a touch screen: - / + beside the Assemble button choose how many parts the next gadget uses (what you picked stays until you build)
let buildPad = null;
function buildSyncPad(me) {
  const bag = me && me.cls === CLS_ARTIFICER && Array.isArray(me.ex) ? me.ex[0] + me.ex[1] + me.ex[2] : 0;
  const on = TOUCH && me && me.cls === CLS_ARTIFICER && me.state === 0 && bag >= 4;
  if (!buildPad && on) {
    buildPad = document.createElement('div'); buildPad.id = 'tbuild';
    [['−', -1], ['+', 1]].forEach(([g, d]) => {
      const b = document.createElement('button'); b.textContent = g;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sendBuildAdj(d); });
      buildPad.appendChild(b);
    });
    document.body.appendChild(buildPad);
  }
  if (buildPad) buildPad.style.display = on ? 'flex' : 'none';
}
