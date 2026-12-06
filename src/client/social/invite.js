// Copy/share the invite link.
// ---------- invite link ----------
function copyText(txt) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt);
  return new Promise((res, rej) => { // plain-http fallback: the Clipboard API is unavailable off localhost
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); ok ? res() : rej();
  });
}
function copyInvite() {
  const d = document.createElement('div');
  copyText(INVITE).then(() => { d.textContent = 'Invite link copied — send it to your friends: ' + INVITE; })
    .catch(() => { d.textContent = 'Share this link with your friends: ' + INVITE; });
  setTimeout(() => addFeed(d), 60);
}
$('invite').onclick = copyInvite;

