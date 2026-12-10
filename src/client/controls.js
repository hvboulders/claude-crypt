// The controls menu: the key list used to sit in the corner of the screen; now it lives behind a button (or K).
function setControls(on) {
  if (on) { // fill in the part for your own class
    const c = myCls == null ? null : CLS[myCls];
    $('ctlCls').textContent = c ? 'Your class: ' + c.n : 'Your class'; $('ctlClsTxt').textContent = c ? (CLS_ROLE[myCls] || '') + '. The class guide has the full description of what you can do.' : 'Pick a class in the lobby to see how it plays.';
  }
  $('controls').style.display = on ? 'block' : 'none';
}
const controlsOpen = () => $('controls').style.display === 'block';
$('ctlBtn').addEventListener('click', () => setControls(!controlsOpen()));
$('ctlClose').addEventListener('click', () => setControls(false));
$('ctlGuide').addEventListener('click', () => openGuide(myCls));
$('controls').addEventListener('click', (e) => { if (e.target === $('controls')) setControls(false); });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.repeat) return;
  if (e.code === 'KeyK' && $('lobby').style.display === 'none') { e.preventDefault(); setControls(!controlsOpen()); }
  else if (e.code === 'Escape' && controlsOpen()) { e.preventDefault(); setControls(false); }
});
