export const ETYPES = [
  { n: 'Slime', hp: 30, spd: 55, dmg: 8, r: 9, reach: 26, wind: 0.5, cd: 1.1, xp: 4, gold: [1, 3], aggro: 5 },
  { n: 'Skeleton', hp: 50, spd: 85, dmg: 14, r: 9, reach: 30, wind: 0.45, cd: 1.0, xp: 8, gold: [2, 5], aggro: 6 },
  { n: 'Bat', hp: 18, spd: 135, dmg: 6, r: 7, reach: 20, wind: 0.2, cd: 0.7, xp: 5, gold: [1, 2], aggro: 8, flit: 1 },
  { n: 'Orc', hp: 120, spd: 70, dmg: 26, r: 12, reach: 38, wind: 0.6, cd: 1.5, xp: 18, gold: [5, 10], aggro: 6 },
  { n: 'Warden', hp: 600, spd: 75, dmg: 35, r: 18, reach: 64, wind: 0.7, cd: 1.6, xp: 80, gold: [40, 60], aggro: 9, boss: 1, brain: 'warden' },
  { n: 'Shopkeeper', hp: 560, spd: 98, dmg: 28, r: 11, reach: 36, wind: 0.45, cd: 1.0, xp: 90, gold: [40, 60], aggro: 99, tough: 1, brain: 'shop' }, // only appears when a haggle goes badly (or you pick the fight)
  // ---- special behaviours (indices 6+; the first six are fixed because the client and the Warden/shopkeeper logic use them) ----
  // shot: fires a projectile after its wind-up, aimed where you stood when the wind-up began. range/keep (tiles): the distance it likes to shoot from, and the distance it backs off to.
  { n: 'Skeleton Archer', hp: 38, spd: 72, dmg: 11, r: 9, reach: 0, wind: 0.65, cd: 2.0, xp: 10, gold: [3, 6], aggro: 8, shot: { spd: 250, life: 1.5, r: 3, kind: 0 }, range: 7, keep: 3.5 },
  { n: 'Cultist', hp: 55, spd: 62, dmg: 16, r: 10, reach: 0, wind: 0.85, cd: 2.8, xp: 14, gold: [4, 8], aggro: 7, shot: { spd: 115, life: 3.4, r: 6, kind: 1 }, range: 6.5, keep: 3 },
  // charge: telegraphs a straight-line rush (spd px/s for `time` s). Hitting a wall stuns it, which is your window to hit back.
  { n: 'Boar', hp: 95, spd: 72, dmg: 30, r: 11, reach: 30, wind: 0.75, cd: 2.4, xp: 16, gold: [4, 9], aggro: 7, charge: { spd: 330, from: 6.5, time: 0.7 } },
  // boom: runs up and lights a fuse; when it ends everyone within `reach` is hit and the imp is gone. Kill it or step back.
  { n: 'Fuse Imp', hp: 24, spd: 120, dmg: 38, r: 8, reach: 52, wind: 0.7, cd: 1, xp: 8, gold: [2, 4], aggro: 8, boom: true },
  { n: 'Blob', hp: 110, spd: 42, dmg: 14, r: 14, reach: 34, wind: 0.6, cd: 1.4, xp: 14, gold: [3, 7], aggro: 5, split: 2 },
  // summon: calls skeletons (up to SUMMON_CAP alive at once) and keeps its distance. They crumble when it dies and pay nothing.
  { n: 'Necromancer', hp: 80, spd: 66, dmg: 0, r: 10, reach: 0, wind: 1.0, cd: 6, xp: 26, gold: [10, 18], aggro: 8, summon: 2, range: 7, keep: 4.5 },
  // ---- floor bosses (boss: 1 opens the stairs when it falls; brain: its special attacks, see BRAINS) ----
  { n: 'Slime King', hp: 520, spd: 48, dmg: 30, r: 22, reach: 50, wind: 0.8, cd: 1.8, xp: 90, gold: [45, 65], aggro: 9, boss: 1, brain: 'king' },
  { n: 'Gorehorn', hp: 560, spd: 80, dmg: 34, r: 17, reach: 52, wind: 0.7, cd: 1.5, xp: 95, gold: [45, 65], aggro: 9, boss: 1, brain: 'bull', charge: { spd: 390, from: 8.5, time: 0.85, sw: 2.4 } },
  { n: 'Lich', hp: 430, spd: 66, dmg: 20, r: 12, reach: 0, wind: 0.6, cd: 1.4, xp: 95, gold: [50, 70], aggro: 10, boss: 1, brain: 'lich', shot: { spd: 210, life: 1.8, r: 4, kind: 1 }, range: 8, keep: 4 },
  // ---- biome bosses (15-17): the Mire's, the Forge's and the Ossuary's own ----
  { n: 'Bog Hag', hp: 470, spd: 58, dmg: 22, r: 13, reach: 0, wind: 0.6, cd: 1.4, xp: 92, gold: [48, 68], aggro: 10, boss: 1, brain: 'hag', shot: { spd: 150, life: 2.4, r: 5, kind: 3 }, range: 7, keep: 4 },
  { n: 'Forgemaster', hp: 620, spd: 66, dmg: 34, r: 16, reach: 58, wind: 0.75, cd: 1.6, xp: 96, gold: [48, 70], aggro: 9, boss: 1, brain: 'smith' },
  { n: 'Bone Colossus', hp: 700, spd: 50, dmg: 36, r: 20, reach: 62, wind: 0.9, cd: 1.9, xp: 100, gold: [50, 72], aggro: 9, boss: 1, brain: 'colossus' },
  // ---- biome natives (18+): they only turn up in their own biome (home), with weight wt(depth) in that biome's monster pool ----
  // mimic: looks like a treasure chest until someone gets close (or hits it), then lunges. At most three to a floor.
  { n: 'Grave Mimic', hp: 105, spd: 105, dmg: 26, r: 11, reach: 32, wind: 0.35, cd: 1.1, xp: 20, gold: [14, 24], aggro: 2.2, home: 'crypt', wt: (d) => (d >= 2 ? 5 + d : 0), mimic: 1, cap: 3 },
  // pod: roots in place and lobs a ring of slow spores whenever it can see you.
  { n: 'Bog Lily', hp: 62, spd: 0, dmg: 11, r: 11, reach: 0, wind: 0.8, cd: 3.2, xp: 12, gold: [3, 7], aggro: 7, home: 'mire', wt: (d) => 24 + d * 2, pod: 1, range: 6.5, tele: 4 },
  // hop: crouches, then leaps to where you were standing. The landing is marked on the floor (a green ring) and it hurts everyone inside it.
  { n: 'Bog Toad', hp: 78, spd: 60, dmg: 20, r: 11, reach: 0, wind: 0.55, cd: 2.6, xp: 14, gold: [4, 8], aggro: 6, home: 'mire', wt: (d) => 24 + d * 2, hop: 6.5, tele: 4 },
  // shield: blows from the front are mostly turned aside (it turns slowly, so go round the side; bombs and flames from behind work too).
  { n: 'Iron Sentinel', hp: 150, spd: 54, dmg: 25, r: 12, reach: 36, wind: 0.7, cd: 1.7, xp: 22, gold: [7, 12], aggro: 6, home: 'forge', wt: (d) => 22 + d * 2, shield: 1 },
  // mine: leaves smouldering embers behind as it walks (one every 1.4 s); each goes off two seconds later.
  { n: 'Cinder Crawler', hp: 88, spd: 58, dmg: 16, r: 10, reach: 28, wind: 0.5, cd: 1.5, xp: 14, gold: [4, 8], aggro: 6, home: 'forge', wt: (d) => 26 + d * 2, mine: 1.4 },
  // rise: falls apart when killed and gets up again a few seconds later, unless it is hit while it lies there.
  { n: 'Revenant', hp: 62, spd: 82, dmg: 16, r: 9, reach: 30, wind: 0.45, cd: 1.0, xp: 14, gold: [4, 8], aggro: 6, home: 'ossuary', wt: (d) => 26 + d * 2, rise: 3.4 },
  // ghost: drifts straight at you through the walls. Arrows stop at the wall, so it cannot be shot while it is inside one.
  { n: 'Wraith', hp: 46, spd: 76, dmg: 15, r: 9, reach: 28, wind: 0.5, cd: 1.4, xp: 16, gold: [5, 9], aggro: 7, home: 'ossuary', wt: (d) => 24 + d * 2, ghost: 1 },
];
// the stand-in for a raider while a tick's attacks run (see game/raid.js): every attack that hunts `game.enemies` finds raiders there. `tough` makes it resist stuns, freezes and big knockback.
export const PXT = ETYPES.push({ n: 'Raider', hp: 1, spd: 0, dmg: 0, r: 9, reach: 0, wind: 0, cd: 9, xp: 0, gold: [0, 0], aggro: 0, tough: 1 }) - 1;
export const SHIELD_ARC = 1.1, SHIELD_LEAK = 0.3, SENT_TURN = 1.6, HOP_AIR = 0.45; // Iron Sentinel: half-width of the shielded arc (radians), share of damage that gets through, turn rate; Bog Toad: leap time
export const BOSS = 4, SHOPKEEPER = 5, SUMMON_CAP = 4;
export const BOSS_TYPES = [4, 12, 13, 14, 15, 16, 17]; // Warden, Slime King, Gorehorn, Lich, Bog Hag, Forgemaster, Bone Colossus
// Each biome has its own pool of floor bosses as [type, weight]: its own bosses lead, with the odd guest from elsewhere. (With biomes off, any boss can appear.)
export const BOSS_POOLS = {
  crypt: [[4, 3], [13, 2], [14, 1]],
  mire: [[12, 3], [15, 3], [4, 1]],
  forge: [[16, 3], [13, 3], [4, 1]],
  ossuary: [[17, 3], [14, 3], [13, 1]],
};
export const isFloorBoss = (e) => !!ETYPES[e.type].boss;
export const resists = (e) => !!(ETYPES[e.type].boss || ETYPES[e.type].tough); // bosses and the shopkeeper shrug off most stuns, freezes and knockback
export const TELE = (T) => (T.tele != null ? T.tele : T.shot ? 1 : T.charge ? 2 : T.summon ? 3 : 0); // how the client draws the wind-up: ring / aim line / charge lane / summoning circle

