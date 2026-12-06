import { game } from '../core/state.js';

// ---------- biomes ----------
// Every BIOME_LEN floors the dungeon changes: its own look, its own monster mix and, in two of them, a floor hazard. They repeat in order
// (floors 1-3 crypt, 4-6 mire, 7-9 forge, 10-12 ossuary, then the crypt again, deeper and harder). BIOMES=off keeps every floor plain.
// mix: weight multipliers for the monster pool [slime, skeleton, bat, orc, -, -, archer, cultist, boar, imp, blob, necromancer].
// pal: which palette the client paints it with. hz: the hazard it spawns in ordinary rooms.
export const BIOMES_ON = !/^(off|0|false|no)$/i.test(process.env.BIOMES || 'on');
export const BIOME_LEN = 3;
export const BIOMES = [
  { id: 'crypt', n: 'The Crypt', pal: 0, tag: 'Cold stone and quiet halls.', mix: null, hz: null },
  { id: 'mire', n: 'The Mire', pal: 1, tag: 'Poison puddles slow you and sting. Slimes and blobs thrive here.', mix: [2, 0.4, 1.3, 0.8, 0, 0, 1, 0.6, 1, 0.5, 2.5, 0.6], hz: 'mire' },
  { id: 'forge', n: 'The Forge', pal: 2, tag: 'Fire vents erupt on a rhythm: watch the glow. Imps, boars and orcs.', mix: [0.3, 0.6, 0.7, 1.5, 0, 0, 1, 1.5, 2, 3, 0.3, 1], hz: 'vent' },
  { id: 'ossuary', n: 'The Ossuary', pal: 4, tag: 'Bones rattle in the dark. Skeletons, archers and necromancers.', mix: [0.3, 2, 0.5, 1, 0, 0, 2, 1, 0.7, 0.7, 0.3, 2.5], hz: null },
];
export const biomeFor = (depth) => (BIOMES_ON ? BIOMES[Math.floor((depth - 1) / BIOME_LEN) % BIOMES.length] : null);
// Hazards. mire: a poison puddle (slows you to 62% and stings once a second). vent: a fire vent that cycles idle -> warning glow -> burst.
export const HZ = { mire: { r: 44, slow: 0.62, tick: 1 }, vent: { r: 46, cycle: 5, warn: 1.1, burst: 0.7 } };
export const mireDmg = () => 3 + Math.floor(game.depth / 2), ventDmg = () => Math.round(10 + game.depth * 2.5);
