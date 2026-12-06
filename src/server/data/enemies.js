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
];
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

