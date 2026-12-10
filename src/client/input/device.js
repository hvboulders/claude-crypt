// Keyboard, mouse and per-frame input packets.
// ---------- touch detection ----------
const TOUCH = (() => {
  const q = new URLSearchParams(location.search).get('touch'); if (q === '1') return true; if (q === '0') return false;
  let v = ''; try { v = localStorage.getItem('crypt_touch') || ''; } catch { /* private mode */ }
  if (v === '1') return true; if (v === '0') return false;
  return matchMedia('(pointer: coarse)').matches;
})();
const VIEW_DIV = TOUCH ? 440 : 480; // a phone screen is small: zoom in a touch
document.body.classList.toggle('touch', TOUCH);
{ let l = ''; try { l = localStorage.getItem('crypt_lefty'); } catch { /* */ } document.body.classList.toggle('lefty', TOUCH && l === '1'); }

// ---------- input ----------
let abLatch = false, sLatch = false; const keys = {}; const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, right: false, mid: false };
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (joined && !e.repeat && bardPlaying() && NOTE_KEY[e.code] !== undefined) { e.preventDefault(); sendNote(NOTE_KEY[e.code]); } // a Bard holding the ability key: the arrow/WASD keys are notes
  if (joined && !e.repeat && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && artBuilding()) { e.preventDefault(); sendBuildAdj(e.code === 'ArrowRight' ? 1 : -1); } // an Artificer holding E: left / right = use fewer / more parts
  if (joined && e.code === 'KeyQ' && !e.repeat) sLatch = true; // secondary attack
  if (joined && e.code === 'KeyE' && !e.repeat) { abLatch = true; sendQte(); } // the latch makes sure even a very quick tap reaches the next input packet
  if (joined && wheelOpen && /^(Digit|Numpad)[1-8]$/.test(e.code)) { wheelSel = +e.code.slice(-1) - 1; closeWheel(true); return; }
  if (joined) {
    if (e.code === 'Enter' && !e.repeat) { e.preventDefault(); openChat(); }
    else if (e.code === 'KeyG' && !e.repeat) openWheel();
    else if (e.code === 'KeyM' && !e.repeat) toggleMap();
    else if (e.code === 'KeyF' && !e.repeat) toggleShop();
    else if (e.code === 'Escape') { closeShop(); closeShrine(); closeChecks(); closeGive(); closeWheel(); setMap(false); }
    else if (e.code === 'KeyR' && !e.repeat) shrSend({ t: 'potion' });
    else if (e.code === 'KeyC' && !e.repeat) toggleChecks();
    else if (e.code === 'KeyT' && !e.repeat) toggleGive();
    else if (ckOpen && /^(Digit|Numpad)[1-9]$/.test(e.code)) { const c = generalChecks()[+e.code.slice(-1) - 1]; if (c) rollCheck(c[0]); }
    else if (shopOpen && !e.repeat && (e.code === 'KeyH' || e.code === 'KeyJ')) { const c = shopChecks().find((x) => CK_KEY[x[0]] === e.code.slice(-1)); if (c) rollCheck(c[0]); }
    else if (e.code === 'KeyI' && !e.repeat) copyInvite();
    else if (e.code === 'KeyB' && !e.repeat) { if (ws && ws.readyState === 1) ws.send('{"t":"bomb"}'); }
    else if (shopOpen && /^(Digit|Numpad)[1-9]$/.test(e.code)) { const c = CAT[+e.code.slice(-1) - 1]; if (c) buy(c[0]); }
  }
  if (joined && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyG') closeWheel(true); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = mouse.right = mouse.mid = false; closeWheel(); });
cv.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('mousedown', (e) => {
  if (TOUCH && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; // the echo of a tap, not a mouse click
  if (wheelOpen) { // G held: left-click sends the hovered emote, right-click pins the clicked spot
    if (e.button === 2) { const sc = Math.min(innerWidth, innerHeight) / VIEW_DIV; sendPin(cam.x + (e.clientX - innerWidth / 2) / sc, cam.y + (e.clientY - innerHeight / 2) / sc); }
    else if (e.button === 0) closeWheel(true);
    return;
  } if (e.button === 0) mouse.down = true; if (e.button === 1) { e.preventDefault(); mouse.mid = true; sLatch = true; } if (e.button === 2) { mouse.right = true; abLatch = true; sendQte(); } });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; if (e.button === 1) mouse.mid = false; if (e.button === 2) mouse.right = false; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
// The Bard: hold the ability key (E or right-click) and tap a direction for each note of a song: up 0, right 1, down 2, left 3 (arrows or WASD)
const NOTE_KEY = { KeyW: 0, ArrowUp: 0, KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3 };
function bardPlaying() { const me = players.get(myId); return !!me && me.cls === CLS_BARD && me.state === 0 && !wheelOpen && (keys.KeyE || mouse.right || bardHold > performance.now()); }
// The Artificer: hold the ability key (E or right-click) and tap left / right to choose how many parts the next gadget uses; let go to build
function artBuilding() { const me = players.get(myId); return !!me && me.cls === CLS_ARTIFICER && me.state === 0 && !wheelOpen && !!(keys.KeyE || mouse.right); }
function sendBuildAdj(d) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'bn', d })); }
function sendNote(n) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'note', n })); }
const QTE_MS = 1200, QTE_AT = .75; // the Cleric's prayer ring (mirrors the server)
const qteNow = (p) => p && p.qT0 != null ? Math.max(0, Math.min(1.05, (performance.now() - p.qT0) / QTE_MS)) : -1;
function sendQte() { // pressing the ability key again while praying: report how far the ring had closed
  const me = players.get(myId), q = qteNow(me);
  if (q < 0 || !ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify({ t: 'qte', q: +q.toFixed(3) }));
  me.qT0 = null; me.qHold = performance.now() + 300; // hide the ring right away; the server's answer follows
}
const aimAngle = () => wheelOpen ? lastAim : TOUCH ? (lastAim = touchAim()) : (lastAim = Math.atan2(mouse.y - innerHeight / 2, mouse.x - innerWidth / 2)); // frozen while the emote wheel is open

function sendInput() {
  if (!joined || !ws || ws.readyState !== 1) return;
  const playing = bardPlaying(), picking = artBuilding(), mx = playing ? 0 : TOUCH ? T.mx : (keys.KeyD || (!picking && keys.ArrowRight) ? 1 : 0) - (keys.KeyA || (!picking && keys.ArrowLeft) ? 1 : 0); // (while choosing a build amount the arrows are not movement)
  const my = playing ? 0 : TOUCH ? T.my : (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  ws.send(JSON.stringify({ t: 'in', mx: +mx.toFixed(2), my: +my.toFixed(2), a: +aimAngle().toFixed(3), f: !wheelOpen && (mouse.down || keys.Space || T.atk) ? 1 : 0, ab: !wheelOpen && (mouse.right || keys.KeyE || abLatch || bardPlaying()) ? 1 : 0, dg: (keys.KeyV || touchDrag) && !wheelOpen ? 1 : 0, s: !wheelOpen && (mouse.mid || keys.KeyQ || sLatch || T.sec) ? 1 : 0 })); abLatch = sLatch = false;
}


