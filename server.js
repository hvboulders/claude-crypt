// Crypt server entry point.
//
// The implementation is split across src/server:
//   config.js + data/   static tuning values and data tables
//   core/               shared mutable state and maths helpers
//   world/              dungeon generation, secrets, puzzles, floors
//   game/               combat, abilities, enemies, loot, shops, runs
//   net/                WebSocket framing, snapshots, sessions
//   social/             leaderboard, vote kick, housekeeping
//   http/               HTTP routes and the upgrade handshake
import { start } from './src/server/main.js';

start();
