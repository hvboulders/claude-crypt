import os from 'os';

import { PORT } from '../config.js';

// ---------- invite link ----------
export function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`);
  }
  const home = (u) => /\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u); // prefer normal home/office networks over VPN/docker
  return out.sort((a, b) => home(b) - home(a));
}

