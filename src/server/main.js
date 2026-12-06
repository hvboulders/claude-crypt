import os from 'os';

import { FRIENDLY_FIRE, MAX_PLAYERS, PORT, TICK, VERSION } from './config.js';
import { tick } from './game/tick.js';
import { server } from './http/server.js';
import { broadcastAll } from './net/broadcast.js';
import { startFloor } from './world/floor.js';

function shutdown() { // the host sends SIGTERM before it stops or redeploys the service
  try { broadcastAll({ t: 'shutdown' }); } catch { /* nothing to tell */ }
  setTimeout(() => process.exit(0), 400);
}

export function start() {
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('uncaughtException', (err) => console.error('uncaught:', err));

  startFloor(1, true);
  setInterval(() => {
    try { tick(); } catch (err) { console.error('tick error:', err); }
  }, 1000 / TICK);

  server.listen(PORT, () => {
    console.log(`\nCrypt ${VERSION} running — friendly fire: ${FRIENDLY_FIRE ? 'ON' : 'OFF'}, up to ${MAX_PLAYERS} players`);
    console.log(`  This machine:  http://localhost:${PORT}`);
    for (const list of Object.values(os.networkInterfaces())) {
      for (const i of list || []) if (i.family === 'IPv4' && !i.internal) console.log(`  Same network:  http://${i.address}:${PORT}`);
    }
    console.log('');
  });
}
