import os from 'os';

import { FRIENDLY_FIRE, MAX_PLAYERS, PORT, TICK } from './config.js';
import { MAX_ROOMS, enter, lobbies, tickLobbies } from './core/state.js';
import { allClients, server } from './http/server.js';
import { send } from './net/websocket.js';
import { startVersionLookup, VERSION } from './social/version.js';
import { startFloor } from './world/floor.js';

function shutdown() { // the host sends SIGTERM before it stops or redeploys the service
  try { for (const c of allClients) send(c, { t: 'shutdown' }); } catch { /* nothing to tell */ }
  setTimeout(() => process.exit(0), 400);
}

export function start() {
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('uncaughtException', (err) => console.error('uncaught:', err));

  startVersionLookup();
  startFloor(1, true);
  enter(lobbies.get('main'));
  setInterval(tickLobbies, 1000 / TICK);

  server.listen(PORT, () => {
    console.log(`\nCrypt ${VERSION} running — friendly fire: ${FRIENDLY_FIRE ? 'ON' : 'OFF'}, up to ${MAX_PLAYERS} players per room, up to ${MAX_ROOMS} rooms`);
    console.log(`  This machine:  http://localhost:${PORT}`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const i of list || []) if (i.family === 'IPv4' && !i.internal) console.log(`  Same network:  http://${i.address}:${PORT}`);
    }
    console.log('');
  });
}
