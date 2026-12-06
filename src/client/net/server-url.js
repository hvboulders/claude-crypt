// Resolve API and WebSocket URLs. With no configured server the client talks to
// the same origin; a static Cloudflare Pages build points these at the game server.
const SERVER_BASE = String((window.CRYPT_CONFIG && window.CRYPT_CONFIG.serverUrl) || '').replace(/\/+$/, '');

function serverApi(path) {
  return SERVER_BASE ? SERVER_BASE + path : path;
}

function serverSocketUrl() {
  if (!SERVER_BASE) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  const u = new URL(SERVER_BASE);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  return u.origin;
}
