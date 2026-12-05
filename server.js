'use strict';
// Crypt — a co-op multiplayer dungeon crawler. Zero dependencies (own WebSocket implementation).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

// ---------- config ----------
const PORT = Number(process.env.PORT) || 3000;
// Hosting settings (all optional environment variables, handy on a free Render service):
//   ROOM_PASSWORD     if set, joining the party needs this password
//   EMPTY_RESET_SECS  a party that stays empty this long loses its run and starts again at floor 1 (default 120, 0 = never)
//   AFK_MINUTES       if every player has been idle this long, the run ends and everyone is sent back to the lobby (default 8, 0 = never)
//   KICK_IDLE_SECS    a player who has done nothing for this long can be voted out by the rest of the party (default 60, 0 = vote kick off)
//   CENSOR            on = filter bad language for everyone: player names, room names and chat (default off; players can still hide it from their own chat in the lobby). Needs censor.js
//   CENSOR_WORDS      extra words to filter, comma separated;  CENSOR_ALLOW   words to leave alone, comma separated
//   MAX_ROOMS         most rooms (separate parties/worlds) open at once, including Main (default 3)
//   ROOM_IDLE_MINUTES an empty room other than Main is closed after this long (default 5)
//   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN   switch the all-time leaderboard on (a free Upstash Redis database; see LEADERBOARD.md). Unset = no leaderboard.
//   LB_MIN_DEPTH      a run must reach this floor to be recorded (default 2)
//   LB_PREFIX         key prefix in Redis (default crypt:lb); change it to start a fresh season
//   GITHUB_REPO       owner/name used to look up version tags (default: the repository in package.json)
//   VERSION_LOOKUP    off = show package.json's version and never ask GitHub for tags
//   GITHUB_TOKEN      optional: a GitHub token for the tag lookup (only helps if you hit GitHub's 60-requests-an-hour limit)
//   MAX_CONN_PER_IP   most simultaneous connections from one address (default 16)
const envNum = (k, d) => { const v = Number(process.env[k]); return process.env[k] !== undefined && process.env[k] !== '' && Number.isFinite(v) ? v : d; };
const PASSWORD = process.env.ROOM_PASSWORD || '';
const EMPTY_RESET_SECS = envNum('EMPTY_RESET_SECS', 120);
const AFK_MINUTES = envNum('AFK_MINUTES', 8);
const MAX_CONN_PER_IP = envNum('MAX_CONN_PER_IP', 16);
const CONN_TIMEOUT_MS = envNum('CONN_TIMEOUT_SECS', 30) * 1000; // a connection that has sent nothing for this long is dropped (phone asleep, wifi gone)
const END_VOTE_MS = 30000, PARK_MS = 10 * 60000;
const KICK_IDLE_SECS = envNum('KICK_IDLE_SECS', 60), KICK_VOTE_MS = 30000, KICK_BAN_MS = 5 * 60000, KICK_COOL_MS = 20000;
const kickBans = new Map(); // token -> time until which a voted-out player cannot rejoin
let VERSION = '', REPO_URL = '';
try { const pk = require('./package.json'); VERSION = pk.version || ''; REPO_URL = (pk.repository && (pk.repository.url || pk.repository)) || ''; } catch { /* running without package.json */ }
const FRIENDLY_FIRE = !/^(0|off|false|no)$/i.test(process.env.FRIENDLY_FIRE || 'off');
const DEBUG = !!process.env.DEBUG;
const MAX_PLAYERS = 8;
const FF_MULT = 0.5; // friendly-fire damage multiplier

const TILE = 32;
const TICK = 30;
const DT = 1 / TICK;
const PLAYER_R = 9;
const VIS = 8 * TILE;
const VIS2 = VIS * VIS;

const CLASSES = [
  { id: 'warrior', name: 'Warrior', hp: 140, spd: 120, dmg: 28, range: 40, arc: 1.75, cd: 0.5, kb: 130, abcd: 7, cd2: 1.8 },   // sword + whirlwind
  { id: 'rogue', name: 'Rogue', hp: 90, spd: 150, dmg: 14, range: 30, arc: 1.2, cd: 0.22, kb: 50, abcd: 6, cd2: 1.1 },        // dagger + shadowstep (dash that rolls Stealth)
  { id: 'cleric', name: 'Cleric', hp: 110, spd: 125, dmg: 18, range: 36, arc: 1.6, cd: 0.45, kb: 80, abcd: 9, cd2: 1.5 },     // mace + healing pulse
  { id: 'ranger', name: 'Ranger', hp: 95, spd: 130, dmg: 18, range: 0, arc: 0, cd: 0.45, kb: 60, abcd: 6, cd2: 1.3, ranged: true }, // bow + volley
  { id: 'lancer', name: 'Lancer', hp: 120, spd: 122, dmg: 24, range: 58, arc: 0.5, cd: 0.55, kb: 90, abcd: 6, cd2: 5.5 },        // long spear + piercing lunge
  { id: 'mage', name: 'Mage', hp: 80, spd: 125, dmg: 22, range: 0, arc: 0, cd: 0.7, kb: 40, abcd: 6, cd2: 3.0, ranged: true, bolt: true }, // arcane bolt + fire / lightning / ice cycle
];
const CLS_LANCER = 4, CLS_MAGE = 5;
// Lancer's lunge: a piercing charge that goes further for every enemy it hits
const LUNGE_BASE = 110, LUNGE_PER_HIT = 65, LUNGE_MAX = 520, LUNGE_SPD = 560;
const LUNGE_TURN = 5.2; // rad/s: how fast you can steer the Lancer's lunge with the mouse (about 300 degrees per second)
// Mage: frost nova radius (mirrored in the client), how long it freezes, and the bolt's splash
const NOVA_R = 100, NOVA_FREEZE = 2.5, BOLT_SPLASH = 38;
// Mage ability cycle: every cast uses the next element (fire, lightning, ice) and then rotates
const FIRE_SPD = 300, FIRE_LIFE = 1.15, FIRE_R = 64, BURN_TIME = 3, BURN_TICK = 0.5;
const ZAP_RANGE = 300, ZAP_CONE = 0.75, ZAP_JUMP = 150, ZAP_JUMPS = 4, ZAP_STUN = 0.6;
const ELEMENTS = ['Fireball', 'Chain Lightning', 'Frost Nova'];
// Cleric prayer (a timing minigame): a ring closes on a target; press the ability key again when it lines up. All times are fractions of QTE_DUR.
const QTE_DUR = 1.2, QTE_AT = 0.75, QTE_PERFECT = 0.09, QTE_GOOD = 0.2;
// Secondary attacks (Q / middle-click). Every class has its own cooldown (CLASSES[].cd2), longer than its primary attack. Damage factors are multiples of the class's base damage.
const BASH_RANGE = 38, BASH_ARC = 1.5, BASH_KB = 380, BASH_DMG = 0.5;            // Warrior: shield bash, big knockback and little damage
const DAGGER_SPD = 540, DAGGER_LIFE = 0.62, DAGGER_DMG = 1.5;                      // Rogue: thrown dagger, about an arrow's reach
const HOLY_SPD = 360, HOLY_LIFE = 0.85, HOLY_DMG = 1.1, HOLY_HEAL = 16, HOLY_HEAL_LVL = 2; // Cleric: holy bolt, heals hurt allies it touches, damages enemies
const SLASH_RANGE = 36, SLASH_ARC = 1.7, SLASH_DMG = 0.9, LODGE_DMG = 0.55, LODGE_MAX = 6, LODGE_TIME = 8; // Ranger: short sword, plus damage for every lodged arrow it pulls out
const FLASK_RANGE = 175, FLASK_TIME = 0.5, FLASK_DMG = 0.7, POOL_R = 52, POOL_TIME = 4.5, POOL_TICK = 0.5, POOL_DMG = 0.4, POOL_BURN = 1.4; // Lancer: molotov leaves a pool of fire (POOL_R is mirrored in the client)
const FLAME_TIME = 0.8, FLAME_RANGE = 120, FLAME_ARC = 0.64, FLAME_DMG = 0.55;     // Mage with fire: a flamethrower (damage every 0.2 s)
const BLAST_RANGE = 320, BLAST_DMG = 1.2, BLAST_STUN = 0.35;                       // Mage with lightning: a hitscan bolt through everything in a line
const ICICLES = 5, ICICLE_SPD = 520, ICICLE_LIFE = 0.45, ICICLE_DMG = 0.5, CHILL_HITS = 3; // Mage with ice: a spray of icicles; three hits freeze
const MAGE_CD2 = [3.5, 2.5, 3.0];                                                  // the Mage's secondary cooldown depends on the element
// Hidden players (Stealth) are ignored by awake monsters farther away than this (tiles); bosses see further
const STEALTH_SEE = 3, STEALTH_SEE_BOSS = 5;
// DnD-style ability modifiers per class (index matches CLASSES) and the checks each class is trained in
const CLASS_STATS = [
  { str: 3, dex: 0, con: 2, int: -1, wis: 0, cha: 1, prof: ['intimidate'] },            // warrior
  { str: 0, dex: 3, con: 0, int: 1, wis: 1, cha: 2, prof: ['stealth', 'haggle'] },        // rogue
  { str: 1, dex: 0, con: 1, int: 0, wis: 3, cha: 2, prof: ['insight', 'haggle'] },        // cleric
  { str: 0, dex: 3, con: 1, int: 1, wis: 2, cha: -1, prof: ['insight', 'stealth'] },      // ranger
  { str: 2, dex: 1, con: 2, int: 0, wis: 1, cha: 1, prof: ['intimidate', 'haggle'] },     // lancer
  { str: -1, dex: 1, con: 0, int: 3, wis: 2, cha: 1, prof: ['insight', 'intimidate'] },   // mage
];
const ARROW_SPEED = 440;
const ARROW_LIFE = 0.7; // ~9.6 tiles of range: a little past what the party can see

// bombs (BOMB_R is mirrored in the client). Tile codes in game.grid: 0 floor, 1 wall, 2 rock (solid, breakable, see-through), 3 cracked secret wall (looks like a wall until bombed)
const BOMB_FUSE = 1.6, BOMB_R = 77, BOMB_DMG = 70, BOMB_CAP = 9, BOMB_START = 3, BOMB_MAX_LIVE = 3;

// ---------- optional censoring (censor.js) ----------
// CENSOR=on filters names (a flagged name becomes Hero42), room names (refused) and chat (masked with *) for everyone.
// With it off, each player can still choose "Hide bad language in chat" in the lobby, which masks the chat they see.
let censor = null;
try { censor = require('./censor.js').makeFilter({ extra: String(process.env.CENSOR_WORDS || '').split(','), allow: String(process.env.CENSOR_ALLOW || '').split(',') }); }
catch (e) { if (/^(on|1|true|yes)$/i.test(process.env.CENSOR || '')) console.log(`CENSOR is on, but censor.js could not be loaded (${e.message}), so nothing is filtered`); }
const CENSOR_ON = /^(on|1|true|yes)$/i.test(process.env.CENSOR || '') && !!censor;
const isBad = (t) => !!censor && censor.test(String(t == null ? '' : t)), maskBad = (t) => (censor ? censor.mask(String(t)) : String(t));
const EMOTE_COUNT = 8, CHAT_MAX = 120; // the emote wheel has 8 slots (the labels live in the client)
const PIN_MAX = 3, PIN_LIFE = 120000;  // map pins: how many each player may have out at once, and how long they last (ms)
let nextPinId = 1;
const STAIR_R = 34; // everyone must stand this close to the stairs to descend (was 80, about 2.5 tiles)

// ---------- relics ----------
// Permanent, run-long passives (like Isaac's items). Each relic is unique in the party: only one copy exists at a time, whoever holds it
// can hand it to a friend with T, and the drop logic never offers one that someone already owns or that is already lying on the floor.
// ic/col are for the client.
const RELICS = [
  { id: 'jack', name: 'Jack of All Trades', ic: 'J', col: '#ffd34d', desc: '+1 to every ability modifier, improving all of your checks.' },
  { id: 'mushroom', name: 'Magic Mushroom', ic: 'M', col: '#ff6b6b', desc: 'All stats up: +15% damage, +20 max HP and +8% move speed.' },
  { id: 'wafer', name: 'The Wafer', ic: 'W', col: '#e8d8a8', desc: 'You take 25% less damage from everything.' },
  { id: 'fangs', name: 'Vampire Fangs', ic: 'V', col: '#d01c48', desc: 'Heal 3 HP every time you land a killing blow.' },
  { id: 'bag', name: 'Bomb Bag', ic: 'B', col: '#ffb15a', desc: 'Carry 4 more bombs, and get 2 right now.' },
  { id: 'midas', name: 'Midas Touch', ic: '$', col: '#ffe066', desc: 'Gold you pick up is worth 50% more.', locked: 'shop' },
  { id: 'hanger', name: 'Wire Coat Hanger', ic: 'H', col: '#b8c4d8', desc: 'Your attacks are 15% faster.' },
  { id: 'cat', name: 'Dead Cat', ic: 'C', col: '#9a8cff', desc: 'Survive one killing blow with half your health. Then the cat is gone.' },
  { id: 'dice', name: 'Loaded Dice', ic: 'D', col: '#ffffff', desc: 'A natural 1 on a check is rerolled once.' },
  { id: 'sale', name: 'Steam Sale', ic: '%', col: '#5be37d', desc: 'Everything in the shop costs 25% less for you.', locked: 'shop' },
  { id: 'thorns', name: 'Spiked Collar', ic: 'T', col: '#c9ccd8', desc: 'Enemies that hurt you in melee take 60% of that damage back.' },
  { id: 'cannon', name: 'Glass Cannon', ic: 'G', col: '#8be9ff', desc: '+45% damage, but 30 less max HP.' },
  { id: 'clover', name: 'Four-Leaf Clover', ic: 'L', col: '#6ee77a', desc: 'Every check rolls twice and keeps the better roll.' },
  { id: 'magnet', name: 'Lodestone', ic: 'U', col: '#ff7a7a', desc: 'Gold, hearts and bombs are pulled to you from three times as far.' },
  { id: 'boots', name: 'Winged Boots', ic: 'F', col: '#bfe3ff', desc: '+18% move speed.' },
  { id: 'ring', name: 'Ring of Regeneration', ic: 'R', col: '#7dffa0', desc: 'Heal 1 HP per second once you have gone 4 seconds without being hit.' },
  { id: 'fuse', name: 'Short Fuse', ic: 'S', col: '#ff9b3d', desc: 'Your bombs go off in 0.9 seconds and deal double damage.' },
  { id: 'scav', name: 'Scavenger', ic: 'K', col: '#c4a46b', desc: 'Enemies you kill drop hearts and bombs about twice as often.' },
  { id: 'frost', name: 'Frostbite', ic: 'Q', col: '#9be9ff', desc: 'Your hits have a 12% chance to freeze an enemy solid for 1.5 seconds.' },
  { id: 'adren', name: 'Adrenaline', ic: 'A', col: '#ff5d73', desc: 'Below 35% HP you deal 40% more damage and move 15% faster.' },
  { id: 'mantle', name: 'Holy Mantle', ic: 'O', col: '#fff4b0', desc: 'Blocks the first hit you take on every floor.' },
  { id: 'hourglass', name: 'Hourglass', ic: 'Z', col: '#e8c27a', desc: 'Your class ability recharges 30% faster.' },
  { id: 'compass', name: 'Compass', ic: 'N', col: '#5ac8ff', desc: 'Marks the stairs and the shop on your map at the start of every floor.' },
];
const hasRelic = (p, id) => p.relics.includes(id);
const bombCap = (p) => BOMB_CAP + (hasRelic(p, 'bag') ? 4 : 0);

const ETYPES = [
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
const BOSS = 4, SHOPKEEPER = 5, SUMMON_CAP = 4;
const BOSS_TYPES = [4, 12, 13, 14, 15, 16, 17]; // Warden, Slime King, Gorehorn, Lich, Bog Hag, Forgemaster, Bone Colossus
// Each biome has its own pool of floor bosses as [type, weight]: its own bosses lead, with the odd guest from elsewhere. (With biomes off, any boss can appear.)
const BOSS_POOLS = {
  crypt: [[4, 3], [13, 2], [14, 1]],
  mire: [[12, 3], [15, 3], [4, 1]],
  forge: [[16, 3], [13, 3], [4, 1]],
  ossuary: [[17, 3], [14, 3], [13, 1]],
};
const isFloorBoss = (e) => !!ETYPES[e.type].boss;
const resists = (e) => !!(ETYPES[e.type].boss || ETYPES[e.type].tough); // bosses and the shopkeeper shrug off most stuns, freezes and knockback
const TELE = (T) => (T.tele != null ? T.tele : T.shot ? 1 : T.charge ? 2 : T.summon ? 3 : 0); // how the client draws the wind-up: ring / aim line / charge lane / summoning circle

// ---------- checks ----------
// d20 + ability modifier (+ proficiency bonus if your class is trained) against a difficulty class. A natural 20 always
// succeeds spectacularly and a natural 1 always goes wrong, whatever the numbers say.
const CHECKS = [
  { id: 'insight', name: 'Insight', ab: ['wis'], dc: 12, cd: 40, desc: 'Study the dungeon around you. Reveals nearby map and may point out a secret room. A natural 20 reveals far more.' },
  { id: 'stealth', name: 'Stealth', ab: ['dex'], dc: 13, cd: 45, desc: 'Slip out of sight: sleeping monsters do not notice you and awake ones lose track unless you get close. Your first attack from the shadows hits much harder. (The Rogue does this with every Shadowstep.)' },
  { id: 'haggle', name: 'Persuasion', ab: ['cha'], dc: 12, once: true, ctx: 'shop', desc: 'Haggle with the shopkeeper, once per floor. A good roll gets you a deal. A disaster makes him attack.' },
  { id: 'intimidate', name: 'Intimidation', ab: ['str', 'cha'], dc: 15, once: true, ctx: 'shop', desc: 'Shake the shopkeeper down for gold, once per floor. If he is not scared, he fights you.' },
];
const profBonus = () => 2 + Math.floor((game.level - 1) / 3);
const checkBonus = (p, c) => { const S = CLASS_STATS[p.cls]; return Math.max(...c.ab.map((a) => S[a])) + (hasRelic(p, 'jack') ? 1 : 0) + (S.prof.includes(c.id) ? profBonus() : 0); };
const checkDC = (c) => c.dc + Math.min(3, Math.floor((game.depth - 1) / 2));
const checkChance = (bonus, dc) => Math.round(((21 - Math.max(2, Math.min(20, dc - bonus))) / 20) * 100);
let rollD20 = () => 1 + rnd(20);

function sendChecks(p) {
  const adv = hasRelic(p, 'clover'); // advantage: the chance of at least one of two rolls succeeding
  send(p.client, { t: 'ck', disc: p.disc || 0, l: CHECKS.map((c) => { const b = checkBonus(p, c), ch = checkChance(b, checkDC(c)); return [c.id, b, adv ? Math.round((1 - Math.pow(1 - ch / 100, 2)) * 100) : ch, r1(Math.max(0, p.ckCd[c.id] || 0)), p.ckUsed[c.id] ? 1 : 0]; }) });
}
const note = (p, text) => send(p.client, { t: 'cknote', text });
const nearShop = (p) => game.shop && Math.hypot(p.x - game.shop.x, p.y - game.shop.y) <= SHOP_RANGE;
function wakeNear(p, tiles) { for (const e of game.enemies) if (e.alive && !e.awake && Math.hypot(e.x - p.x, e.y - p.y) < tiles * TILE) wake(e); }
function takeSneak(p) { // the first attack out of stealth is a sneak attack
  if (!(p.stealth > 0)) return 1;
  const m = p.sneakMul || 2; p.stealth = 0; p.sneakMul = 1;
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Sneak attack!', col: '#ffd34d' });
  return m;
}
function angerShopkeeper(enraged) {
  const sh = game.shop; if (!sh || sh.state) return;
  sh.state = 1;
  const e = makeEnemy(SHOPKEEPER, sh.x, sh.y + 22, Math.max(1, players.size));
  if (enraged) { e.hp = e.maxhp = Math.round(e.hp * 1.25); e.dmg = Math.round(e.dmg * 1.25); }
  e.awake = true; game.enemies.push(e);
  ev({ k: 'banner', text: 'The shopkeeper attacks!' });
}
const shopPre = (p) => (game.shop && game.shop.state ? 'The shopkeeper is in no mood to talk.' : !nearShop(p) ? 'You need to stand next to the shopkeeper.' : null);

// pre() returns an error (and the roll is not spent) or null; run() applies the outcome and returns the text shown to the party
const CHECK_RUN = {
  insight: {
    run(p, res) {
      if (res === 'fail') return 'You study the stonework but notice nothing unusual.';
      if (res === 'fumble') { wakeNear(p, 8); return 'Your focus slips and you stumble in the dark. Something heard that!'; }
      const crit = res === 'crit', circles = [[Math.floor(p.x / TILE), Math.floor(p.y / TILE), crit ? 15 : 9]];
      let doors = game.secrets.filter((q) => !q.open);
      if (!crit) doors = doors.filter((q) => Math.hypot((q.door[0] + 0.5) * TILE - p.x, (q.door[1] + 0.5) * TILE - p.y) <= 14 * TILE)
        .sort((a, b) => Math.hypot(a.door[0] * TILE - p.x, a.door[1] * TILE - p.y) - Math.hypot(b.door[0] * TILE - p.x, b.door[1] * TILE - p.y)).slice(0, 1);
      for (const q of doors) circles.push([q.door[0], q.door[1], 3]);
      broadcastAll({ t: 'reveal', c: circles });
      if (doors.length) {
        for (const q of doors) if (!game.pings.some((d) => d[0] === q.door[0] && d[1] === q.door[1])) game.pings.push(q.door.slice());
        broadcastAll({ t: 'ping', d: doors.map((q) => q.door) });
      }
      if (crit) return doors.length ? 'Everything clicks into place. You can feel where the dungeon hides its secrets!' : 'Everything clicks into place. You see the layout around you clearly.';
      return doors.length ? 'You notice a suspicious crack in the stonework nearby...' : 'You get a feel for the layout, but find nothing hidden close by.';
    },
  },
  stealth: {
    run(p, res) {
      if (res === 'fail') return 'You are not sure anyone could miss you.';
      if (res === 'fumble') { wakeNear(p, 8); return 'You kick a loose stone. It echoes!'; }
      p.stealth = res === 'crit' ? 40 : 25; p.sneakMul = (res === 'crit' ? 3 : 2) + (p.cls === 1 ? 1 : 0); // a Rogue's backstab hits one multiple harder
      return res === 'crit' ? 'You melt into the shadows. Your next attack will be devastating.' : 'You slip into the shadows. Monsters will lose track of you unless you get close.';
    },
  },
  haggle: {
    pre: shopPre,
    run(p, res) {
      if (res === 'fumble') { angerShopkeeper(false); return 'You say something unforgivable about his mother. He reaches for a cleaver!'; }
      if (res === 'fail') { p.disc = -0.2; return 'He sniffs and raises his prices for you. 20% extra.'; }
      if (res === 'ok') { p.disc = 0.25; return 'He grumbles, but gives you 25% off.'; }
      p.disc = 0.4;
      if (p.potions < POTION_MAX) { p.potions++; sendRoster(); return 'You charm him completely: 40% off and a free potion on the house!'; }
      const add = Math.round(maxHp(p) * 0.5); p.hp = Math.min(maxHp(p), p.hp + add); // belt full: he pours it down your throat instead
      return 'You charm him completely: 40% off and a free potion on the house! (Your belt is full, so you drink it.)';
    },
  },
  intimidate: {
    pre: shopPre,
    run(p, res) {
      const d = game.depth;
      if (res === 'fumble') { angerShopkeeper(true); return 'He is not scared. He is furious!'; }
      if (res === 'fail') { angerShopkeeper(false); return 'He is not scared at all. He grabs his cleaver!'; }
      if (res === 'ok') { const g = 20 * d + rr(0, 10 * d); p.gold += g; return `He trembles and hands over a purse: ${g} gold.`; }
      const g = 45 * d; p.gold += g; p.disc = 0.25;
      return `He cowers, hands over ${g} gold and offers you 25% off. Pleasure doing business!`;
    },
  },
};

function doCheck(p, id) {
  const c = CHECKS.find((x) => x.id === id), h = CHECK_RUN[id];
  if (!c || !h || p.state !== 0 || game.phase !== 'play') return;
  if ((p.ckCd[id] || 0) > 0) return;
  if (c.once && p.ckUsed[id]) return note(p, 'You have already tried that on this floor.');
  const err = h.pre && h.pre(p);
  if (err) return note(p, err);
  if (c.cd) p.ckCd[id] = c.cd;
  if (c.once) p.ckUsed[id] = true;
  rollCheck(p, c, h, false);
  sendChecks(p);
  send(p.client, shopMsg(p));
}
// The roll itself. quiet = made by a class ability (the Rogue's Shadowstep): no big dice box, and no cooldown or once-per-floor use is spent.
function rollCheck(p, c, h, quiet) {
  let d = rollD20();
  if (hasRelic(p, 'clover')) d = Math.max(d, rollD20()); // Four-Leaf Clover: advantage
  if (d === 1 && hasRelic(p, 'dice')) d = rollD20(); // Loaded Dice: reroll a natural 1 once
  const bonus = checkBonus(p, c), dc = checkDC(c), total = d + bonus;
  const res = d === 20 ? 'crit' : d === 1 ? 'fumble' : total >= dc ? 'ok' : 'fail';
  const text = h.run(p, res);
  ev({ k: 'roll', pid: p.id, name: p.name, id: c.id, cname: c.name, d, b: bonus, tot: total, dc, res, text, q: quiet ? 1 : 0, x: r1(p.x), y: r1(p.y) });
  return res;
}

// ---------- shop ----------
// Personal upgrades bought with the gold each player picks up. The shopkeeper sets up in a different room on every floor.
const POTION_MAX = 2, POTION_HEAL = 0.5, POTION_CD = 0.8; // potions are stocked, not drunk on the spot: up to POTION_MAX per person, used with R
const SHOP_ITEMS = [
  { id: 'potion', name: 'Health Potion', desc: 'Stocks a potion (up to 2). Press R to drink: restores half of your max HP.', max: POTION_MAX },
  { id: 'dmg', name: 'Whetstone', desc: '+10% damage per level.', base: 40, max: 5 },
  { id: 'hp', name: 'Iron Heart', desc: '+20 max HP per level.', base: 50, max: 5 },
  { id: 'spd', name: 'Swift Boots', desc: '+6% move speed per level.', base: 40, max: 4 },
  { id: 'atk', name: 'Quick Grip', desc: '8% faster attacks per level.', base: 60, max: 4 },
  { id: 'ab', name: 'Focus Charm', desc: '12% faster ability recharge per level.', base: 50, max: 4 },
  { id: 'bombs', name: 'Bomb Bundle', desc: '+3 bombs. Break rocks and cracked walls (B).', max: 0 },
];
const SHOP_RANGE = 72;
const newUps = () => ({ dmg: 0, hp: 0, spd: 0, atk: 0, ab: 0 });

// Bosses (and the shopkeeper when he turns on you) are tougher than ordinary monsters and scale much harder with party size: one player's damage
// is worth a lot more than 18% of a boss's health, and a bigger party should not melt him.
const BOSS_HP_MULT = 1.5, BOSS_NP_SCALE = 0.5;
const bossNpMul = (np) => 1 + BOSS_NP_SCALE * (Math.max(1, np) - 1);

// The Stone Shrine: found behind some cracked walls, it cannot be broken. It holds the party's shared bank and sells things the shopkeeper does not.
// kind 'lvl': levels you keep (max); 'held': one you carry until it is used up; 'floor': a party-wide boon, once per floor, paid from the bank first.
const SHRINE_ITEMS = [
  { id: 'skin', name: 'Stoneskin', desc: 'Take 8% less damage per level.', kind: 'lvl', max: 4 },
  { id: 'luck', name: "Gambler's Coin", desc: '+15% gold from pickups per level.', kind: 'lvl', max: 3 },
  { id: 'phoenix', name: 'Phoenix Feather', desc: 'When a blow would knock you down, you rise at 40% health instead. One use; buy another to restock.', kind: 'held', max: 1 },
  { id: 'rubbing', name: "Cartographer's Rubbing", desc: 'Reveals the whole floor for the party. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
  { id: 'bless', name: "Shrine's Blessing", desc: 'The whole party deals +25% damage until the next floor. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
  { id: 'spring', name: 'Mending Spring', desc: 'Heals every living party member to full. Paid from the group bank first. Once per floor.', kind: 'floor', max: 1 },
];
const newSh = () => ({ skin: 0, luck: 0, phoenix: 0 });

// ---- teamwork ----
const MARK_SECS = 8, MARK_BONUS = 1.25, MARK_GAP = 1000;     // focus marks: ping an enemy and everyone deals 25% more to it for a while
const GIVE_RANGE = 96, GIVE_GAP = 300;                       // gifting to a teammate who is standing close
const PLATE_R = 20, TWIN_HOLD = 1.2, GATE_GRACE = 0.3;        // co-op puzzles: pressure plates and the vault gate
const RITE_NEED = 14, RITE_MIN = 2, RITE_WAVES = 3;           // ritual circle: seconds with two people inside, waves that come while it runs
const newStat = () => ({ taken: 0, bombs: 0, gifts: 0, marks: 0, banked: 0, bosses: 0, puzzles: 0, healed: 0 }); // what the end-of-run awards are made from
const SHRINE_BOON = 1.25, SKIN_PER = 0.92;

const rnd = (n) => Math.floor(Math.random() * n);
const rr = (a, b) => a + rnd(b - a + 1);
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- state ----------
let players = new Map();
let nextPid = 1;
const newGame = () => ({
  grid: null, W: 0, H: 0, depth: 0, rooms: [], stairs: null,
  enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], bossAt: {}, lastBoss: 0, secrets: [], hints: [], pings: [], pins: [], nextEid: 1, fields: new Map(),
  phase: 'play', timer: 0, trans: '', msg: '',
  level: 1, xp: 0, events: [], tickN: 0,
  runT0: Date.now(), kills: 0, bossesSlain: [], endVotes: new Set(), endVoteT: 0, kick: null, kickCool: 0, idleSent: false, emptySince: 0, dirty: false, bank: 0, shrines: [], used: {}, bless: 0, puzzles: [],
});
let game = newGame();
let parked = new Map(); // progress of players who dropped, kept for a few minutes so a reconnect picks up where they were (keyed by the browser's token)

// ---------- rooms: several separate parties on one server ----------
// Each room has its own world (`game`), players and parked progress. All the game code works on the shared names game / players / parked,
// and enter(room) points those names at one room. Everything is synchronous, so a room is entered before its tick, message or disconnect is handled.
const MAX_ROOMS = Math.max(1, Math.min(8, envNum('MAX_ROOMS', 3))), ROOM_IDLE_MS = Math.max(0.5, envNum('ROOM_IDLE_MINUTES', 5)) * 60000;
const lobbies = new Map(); // id -> { id, name, perm, game, players, parked, busyT }
let curLob = { id: 'main', name: 'Main', perm: true, game, players, parked, busyT: Date.now() };
lobbies.set('main', curLob);
function enter(lob) { curLob = lob; game = lob.game; players = lob.players; parked = lob.parked; }
const roomSlug = (n) => String(n == null ? '' : n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
const cleanRoomName = (n) => String(n == null ? '' : n).replace(/[^\w \-.!?]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
function makeLobby(name, id) {
  const lob = { id, name, perm: false, game: newGame(), players: new Map(), parked: new Map(), busyT: Date.now() };
  lobbies.set(id, lob); enter(lob); startFloor(1, true);
  console.log(`room opened: ${name} (${lobbies.size}/${MAX_ROOMS})`);
  return lob;
}
function tickLobbies() {
  for (const lob of [...lobbies.values()]) {
    enter(lob);
    try {
      if (!players.size && game.phase === 'play') { game.tickN++; if (game.tickN % TICK === 0) housekeeping(); } // nobody here: no simulation, just the once-a-second chores
      else tick();
    } catch (err) { console.error('tick error:', err); }
    if (players.size) lob.busyT = Date.now();
    else if (!lob.perm && Date.now() - lob.busyT > ROOM_IDLE_MS) { lobbies.delete(lob.id); console.log(`room closed: ${lob.name} (empty)`); }
  }
}

const maxHp = (p) => Math.max(30, CLASSES[p.cls].hp + 12 * (game.level - 1) + 20 * p.up.hp + (hasRelic(p, 'mushroom') ? 20 : 0) - (hasRelic(p, 'cannon') ? 30 : 0));
const dmgMult = () => 1 + 0.1 * (game.level - 1);
const adrenaline = (p) => hasRelic(p, 'adren') && p.state === 0 && p.hp < maxHp(p) * 0.35; // Adrenaline is live while you are nearly dead
const pdm = (p) => dmgMult() * (1 + 0.1 * p.up.dmg) * (hasRelic(p, 'mushroom') ? 1.15 : 1) * (hasRelic(p, 'cannon') ? 1.45 : 1) * (adrenaline(p) ? 1.4 : 1) * (game.bless && game.bless === game.depth ? SHRINE_BOON : 1);
const abMax = (p) => CLASSES[p.cls].abcd * Math.pow(0.88, p.up.ab) * (hasRelic(p, 'hourglass') ? 0.7 : 1);
const xpNext = () => Math.round(30 * Math.pow(game.level, 1.4) + 20);

function isWallTile(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= game.W || ty >= game.H) return true;
  return game.grid[ty * game.W + tx] !== 0; // walls, rocks and cracked walls all block movement and arrows
}
function wallAt(x, y) { return isWallTile(Math.floor(x / TILE), Math.floor(y / TILE)); }
function isOpaque(tx, ty) { // blocks sight: walls and cracked walls, but not rocks
  if (tx < 0 || ty < 0 || tx >= game.W || ty >= game.H) return true;
  const v = game.grid[ty * game.W + tx];
  return v === 1 || v === 3;
}
function circleHitsWall(x, y, r) {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isWallTile(tx, ty)) continue;
      const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
      const cy = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}
function moveCircle(o, dx, dy, r) {
  if (!circleHitsWall(o.x + dx, o.y, r)) o.x += dx;
  if (!circleHitsWall(o.x, o.y + dy, r)) o.y += dy;
}
function los(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const n = Math.ceil(Math.hypot(dx, dy) / 6);
  for (let i = 1; i < n; i++) if (isOpaque(Math.floor((x0 + (dx * i) / n) / TILE), Math.floor((y0 + (dy * i) / n) / TILE))) return false;
  return true;
}
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const ev = (e) => game.events.push(e);

// ---------- dungeon generation ----------
function corridor(g, W, a, b) {
  let x = a.cx, y = a.cy;
  const sx = Math.sign(b.cx - x);
  while (x !== b.cx) { g[y * W + x] = 0; g[(y + 1) * W + x] = 0; x += sx; }
  const sy = Math.sign(b.cy - y);
  while (y !== b.cy) { g[y * W + x] = 0; g[y * W + x + 1] = 0; y += sy; }
  g[y * W + x] = 0; g[(y + 1) * W + x] = 0; g[y * W + x + 1] = 0; g[(y + 1) * W + x + 1] = 0;
}

function genDungeon(depth) {
  const W = Math.min(80, 56 + depth * 3), H = W;
  for (;;) {
    const g = new Uint8Array(W * H).fill(1);
    const rooms = [];
    const target = 9 + Math.min(depth, 5);
    for (let i = 0; i < 400 && rooms.length < target; i++) {
      const w = 6 + rnd(8), h = 6 + rnd(6);
      const x = 2 + rnd(W - w - 4), y = 2 + rnd(H - h - 4);
      if (rooms.some((r) => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y)) continue;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy * W + xx] = 0;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    if (rooms.length < 6) continue;
    for (let i = 1; i < rooms.length; i++) corridor(g, W, rooms[i - 1], rooms[i]);
    for (let i = 0; i < 3; i++) {
      const a = rooms[rnd(rooms.length)], b = rooms[rnd(rooms.length)];
      if (a !== b) corridor(g, W, a, b);
    }
    return { g, W, H, rooms };
  }
}

function bfsDist(sx, sy) {
  const { W, H, grid } = game;
  const dist = new Int32Array(W * H).fill(-1);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  dist[sy * W + sx] = 0; q[qt++] = sy * W + sx;
  while (qh < qt) {
    const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (grid[j] !== 0 || dist[j] !== -1) continue;
      dist[j] = dist[i] + 1; q[qt++] = j;
    }
  }
  return dist;
}

const isBossLike = (type) => !!ETYPES[type].boss || type === SHOPKEEPER;
// ---------- floor modifiers ----------
// From floor 2 a floor may roll a modifier (two from floor 5): a twist with a cost and a reward that applies to everyone on that floor.
// MODIFIERS=off turns them all off. fx numbers multiply when two modifiers stack. hp is for ordinary monsters only (bosses keep their own scaling).
const MODIFIERS_ON = !/^(off|0|false|no)$/i.test(process.env.MODIFIERS || 'on');
const MODS = [
  { id: 'swarm', n: 'Swarm', col: '#ff9f43', group: 'foe', d: 'Far more monsters, but each is weaker. +25% gold.', fx: { count: 1.6, hp: 0.7, gold: 1.25 } },
  { id: 'fury', n: 'Fury', col: '#ff5a5a', group: 'foe', d: 'Monsters hit 30% harder. +40% gold.', fx: { dmg: 1.3, gold: 1.4 } },
  { id: 'bulwark', n: 'Bulwark', col: '#9aa7c7', group: 'foe', excl: ['famine'], d: 'Monsters have 50% more health, but drop health, bombs and gold more often.', fx: { hp: 1.5, gold: 1.3, pick: 2 } },
  { id: 'gloom', n: 'Gloom', col: '#7a6cff', d: 'You can only see about half as far. +50% gold.', fx: { vis: 0.6, gold: 1.5 } },
  { id: 'famine', n: 'Famine', col: '#c9a26a', excl: ['bulwark'], d: 'Monsters and ordinary rooms drop no health or bombs (hidden stashes still pay), but the shop is 30% cheaper.', fx: { pick: 0, shop: 0.7 } },
  { id: 'restless', n: 'Restless', col: '#d36bff', d: 'Every monster is already awake and hunting. +30% gold.', fx: { awake: 1, gold: 1.3 } },
  { id: 'hallowed', n: 'Hallowed', col: '#7dffa0', d: 'Everyone slowly regains health, but monsters have 20% more health.', fx: { regen: 1, hp: 1.2 } },
  { id: 'hoard', n: 'Hoard', col: '#ffd34d', d: 'A guarded vault holds a relic on this floor, with extra monsters around it.', fx: { vault: 1 } },
];
const MOD_NEUTRAL = { count: 1, hp: 1, dmg: 1, gold: 1, vis: 1, shop: 1, pick: 1, awake: 0, regen: 0, vault: 0 };
const modFx = (ids) => { const f = Object.assign({}, MOD_NEUTRAL); for (const id of ids || []) { const m = MODS.find((x) => x.id === id); if (!m) continue; for (const k in m.fx) f[k] = k === 'awake' || k === 'regen' || k === 'vault' ? 1 : f[k] * m.fx[k]; } return f; };
const M = () => game.mod || MOD_NEUTRAL; // the active modifier numbers for this room's floor
function rollMods(depth) {
  if (!MODIFIERS_ON || depth < 2) return [];
  let n = Math.random() < 0.35 ? 0 : 1; if (depth >= 5 && Math.random() < 0.3) n++;
  const out = [];
  while (out.length < n) {
    const groups = new Set(out.map((id) => MODS.find((m) => m.id === id).group).filter(Boolean));
    const c = MODS.filter((m) => !out.includes(m.id) && !(m.group && groups.has(m.group)) && !(m.excl || []).some((x) => out.includes(x)) && !(m.id === 'hoard' && !relicPool().length));
    if (!c.length) break;
    out.push(c[rnd(c.length)].id);
  }
  return out;
}
const modNote = () => (game.mods || []).map((id) => MODS.find((m) => m.id === id)).filter(Boolean);

// ---------- biomes ----------
// Every BIOME_LEN floors the dungeon changes: its own look, its own monster mix and, in two of them, a floor hazard. They repeat in order
// (floors 1-3 crypt, 4-6 mire, 7-9 forge, 10-12 ossuary, then the crypt again, deeper and harder). BIOMES=off keeps every floor plain.
// mix: weight multipliers for the monster pool [slime, skeleton, bat, orc, -, -, archer, cultist, boar, imp, blob, necromancer].
// pal: which palette the client paints it with. hz: the hazard it spawns in ordinary rooms.
const BIOMES_ON = !/^(off|0|false|no)$/i.test(process.env.BIOMES || 'on');
const BIOME_LEN = 3;
const BIOMES = [
  { id: 'crypt', n: 'The Crypt', pal: 0, tag: 'Cold stone and quiet halls.', mix: null, hz: null },
  { id: 'mire', n: 'The Mire', pal: 1, tag: 'Poison puddles slow you and sting. Slimes and blobs thrive here.', mix: [2, 0.4, 1.3, 0.8, 0, 0, 1, 0.6, 1, 0.5, 2.5, 0.6], hz: 'mire' },
  { id: 'forge', n: 'The Forge', pal: 2, tag: 'Fire vents erupt on a rhythm: watch the glow. Imps, boars and orcs.', mix: [0.3, 0.6, 0.7, 1.5, 0, 0, 1, 1.5, 2, 3, 0.3, 1], hz: 'vent' },
  { id: 'ossuary', n: 'The Ossuary', pal: 4, tag: 'Bones rattle in the dark. Skeletons, archers and necromancers.', mix: [0.3, 2, 0.5, 1, 0, 0, 2, 1, 0.7, 0.7, 0.3, 2.5], hz: null },
];
const biomeFor = (depth) => (BIOMES_ON ? BIOMES[Math.floor((depth - 1) / BIOME_LEN) % BIOMES.length] : null);
// Hazards. mire: a poison puddle (slows you to 62% and stings once a second). vent: a fire vent that cycles idle -> warning glow -> burst.
const HZ = { mire: { r: 44, slow: 0.62, tick: 1 }, vent: { r: 46, cycle: 5, warn: 1.1, burst: 0.7 } };
const mireDmg = () => 3 + Math.floor(game.depth / 2), ventDmg = () => Math.round(10 + game.depth * 2.5);
function ventState(h) { // [0 idle | 1 warning | 2 burst, progress through that stage 0..1]
  const c = HZ.vent.cycle, t = (game.tickN * DT + h.ph) % c, w0 = c - HZ.vent.warn - HZ.vent.burst, b0 = c - HZ.vent.burst;
  return t < w0 ? [0, t / w0] : t < b0 ? [1, (t - w0) / HZ.vent.warn] : [2, (t - b0) / HZ.vent.burst];
}
function placeHazards(spawnRoom, bossRoom, shopRoom) { // only in ordinary rooms: never the start room, the Warden's, the shop or a puzzle room
  game.hazards = [];
  const kind = game.biome && game.biome.hz; if (!kind) return;
  const r = HZ[kind].r;
  for (const room of game.rooms) {
    if (room === spawnRoom || room === bossRoom || room === shopRoom || puzRoom(room)) continue;
    const n = kind === 'mire' ? 1 + rnd(3) : rnd(3);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 14; tries++) {
        const p = roomPoint(room);
        if (circleHitsWall(p.x, p.y, r + 6)) continue;
        if (game.hazards.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < r * 2 + 10)) continue;
        if (game.loot.some((l) => l.kind === 3 && Math.hypot(l.x - p.x, l.y - p.y) < r + 40)) continue; // keep the vault pedestal clear
        game.hazards.push({ k: kind, x: p.x, y: p.y, r, ph: Math.random() * HZ.vent.cycle, hit: new Set(), st: 0 });
        break;
      }
    }
  }
}
function updateHazards() {
  const hz = game.hazards || [];
  if (!hz.length) { for (const p of players.values()) { p.inMire = false; p.mireT = 0; } return; }
  for (const p of players.values()) {
    p.inMire = false;
    if (p.state === 0) for (const h of hz) if (h.k === 'mire' && Math.hypot(p.x - h.x, p.y - h.y) <= h.r) { p.inMire = true; break; }
    if (p.inMire) { p.mireT = (p.mireT || 0) + DT; if (p.mireT >= HZ.mire.tick) { p.mireT -= HZ.mire.tick; damagePlayer(p, mireDmg(), p.x, p.y, false, true); } }
    else p.mireT = Math.max(0, (p.mireT || 0) - DT);
  }
  for (const h of hz) {
    if (h.k !== 'vent') continue;
    const [st] = ventState(h);
    if (st === 2 && h.st !== 2) { h.hit = new Set(); ev({ k: 'ring', x: r1(h.x), y: r1(h.y), r: h.r, c: '#ff8a2a' }); }
    h.st = st;
    if (st !== 2) continue;
    for (const p of players.values()) if (p.state === 0 && !h.hit.has(p.id) && Math.hypot(p.x - h.x, p.y - h.y) <= h.r) { h.hit.add(p.id); damagePlayer(p, ventDmg(), h.x, h.y, false); }
  }
}

function makeEnemy(type, x, y, np) {
  const T = ETYPES[type], big = isBossLike(type);
  const hp = Math.round(T.hp * (1 + 0.3 * (game.depth - 1)) * (big ? BOSS_HP_MULT * bossNpMul(np) : (1 + 0.18 * (np - 1)) * M().hp));
  return {
    id: game.nextEid++, type, x, y, hp, maxhp: hp, np, dmg: Math.round(T.dmg * (1 + 0.12 * (game.depth - 1)) * M().dmg),
    alive: true, awake: false, wind: 0, cd: Math.random(), kbx: 0, kby: 0, a: 0,
  };
}
function pickType(depth) {
  // slime, skeleton, bat, orc, (warden and shopkeeper never come from the pool), then the specials which unlock a floor at a time
  const w = [50, 30 + depth * 3, 20, depth >= 2 ? 10 + depth * 5 : 0, 0, 0,
    depth >= 2 ? 14 + depth * 2 : 0,  // archer
    depth >= 3 ? 8 + depth * 2 : 0,   // cultist
    depth >= 2 ? 10 + depth * 2 : 0,  // boar
    depth >= 2 ? 12 + depth * 2 : 0,  // fuse imp
    depth >= 2 ? 10 + depth * 2 : 0,  // blob
    depth >= 4 ? 2 + depth : 0];  // necromancer (rarer: each one fields up to four skeletons)
  const mx = game.biome && game.biome.mix; if (mx) for (let i = 0; i < w.length; i++) w[i] *= mx[i]; // the biome's monster mix
  let t = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { if ((t -= w[i]) < 0) return i; }
  return 0;
}
const roomPoint = (room) => {
  let x = 0, y = 0;
  for (let i = 0; i < 30; i++) {
    x = (room.x + 1 + rnd(room.w - 2) + 0.5) * TILE; y = (room.y + 1 + rnd(room.h - 2) + 0.5) * TILE;
    if (!isWallTile(Math.floor(x / TILE), Math.floor(y / TILE))) break; // not inside a rock
  }
  return { x, y };
};

// ---------- rocks, secret rooms ----------
// Secret rooms are small closed rooms carved into solid rock right next to an ordinary room. One wall tile (code 3) separates them.
// Clients are told the secret interior and the door are plain wall until a bomb opens it; the only clue is a hairline crack drawn on
// the door tile, mixed in with a few decoy cracks on ordinary walls.
function carveSecrets(depth, spawnRoom, bossRoom, shopRoom) {
  const { W, H, grid, rooms } = game, out = [];
  const want = 1 + (depth >= 3 && Math.random() < 0.5 ? 1 : 0);
  const cand = rooms.filter((r) => r !== spawnRoom && r !== bossRoom && r !== shopRoom);
  for (let tries = 0; tries < 500 && out.length < want && cand.length; tries++) {
    const R = cand[rnd(cand.length)], side = rnd(4), iw = 3 + rnd(3), ih = 3 + rnd(2);
    let door, ix, iy;
    if (side === 0) { door = [R.x + R.w, R.y + 1 + rnd(R.h - 2)]; ix = door[0] + 1; iy = door[1] - rnd(ih); }
    else if (side === 1) { door = [R.x - 1, R.y + 1 + rnd(R.h - 2)]; ix = door[0] - iw; iy = door[1] - rnd(ih); }
    else if (side === 2) { door = [R.x + 1 + rnd(R.w - 2), R.y + R.h]; ix = door[0] - rnd(iw); iy = door[1] + 1; }
    else { door = [R.x + 1 + rnd(R.w - 2), R.y - 1]; ix = door[0] - rnd(iw); iy = door[1] - ih; }
    let ok = ix - 1 >= 1 && iy - 1 >= 1 && ix + iw <= W - 2 && iy + ih <= H - 2;
    for (let y = iy - 1; ok && y <= iy + ih; y++) for (let x = ix - 1; x <= ix + iw; x++) if (grid[y * W + x] !== 1) { ok = false; break; }
    if (!ok) continue; // the new room and its 1-tile wall ring must sit entirely inside solid rock
    for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) grid[y * W + x] = 0;
    grid[door[1] * W + door[0]] = 3;
    const sec = { door, x: ix, y: iy, w: iw, h: ih, open: false };
    stockSecret(sec);
    out.push(sec);
  }
  return out;
}

function stockSecret(sec) {
  const tiles = [];
  for (let y = sec.y; y < sec.y + sec.h; y++) for (let x = sec.x; x < sec.x + sec.w; x++) tiles.push([x, y]);
  for (let i = tiles.length - 1; i > 0; i--) { const j = rnd(i + 1); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  const put = (kind, v) => { const t = tiles.pop(); if (t) game.loot.push({ kind, x: (t[0] + 0.5) * TILE, y: (t[1] + 0.5) * TILE, v }); };
  for (let i = 3 + rnd(3); i > 0; i--) put(0, rr(6, 12) * game.depth); // gold
  put(1, 60);                                                          // a big heart
  put(2, 1 + rnd(2));                                                  // bombs
  if (Math.random() < 0.85) { const t = tiles.pop(); if (t) dropRelic((t[0] + 0.5) * TILE, (t[1] + 0.5) * TILE); } // a relic pedestal
}

// Every crack is bombable. The real doors lead to secret rooms; the others are "stash" walls (tile 3 as well) that crumble into a small
// reward (see crackReward). The wall behind a stash must be solid rock so it only ever opens a one-tile niche, never a shortcut.
function pickHints(spawnRoom, shopRoom) {
  const { W, rooms, grid } = game, hints = game.secrets.map((x) => x.door.slice());
  const decoys = 3 + rnd(3), OUT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let tries = 0, got = 0; tries < 400 && got < decoys; tries++) {
    const R = rooms[rnd(rooms.length)]; if (R === spawnRoom || R === shopRoom || puzRoom(R)) continue;
    const side = rnd(4);
    const x = side === 0 ? R.x + R.w : side === 1 ? R.x - 1 : R.x + 1 + rnd(R.w - 2);
    const y = side === 2 ? R.y + R.h : side === 3 ? R.y - 1 : R.y + 1 + rnd(R.h - 2);
    if (game.puzzles.some((z) => z.ch && x >= z.ch.x - 1 && x <= z.ch.x + z.ch.w && y >= z.ch.y - 1 && y <= z.ch.y + z.ch.h)) continue; // a stash niche next to a vault chamber would be a way in
    if (grid[y * W + x] !== 1 || grid[(y + OUT[side][1]) * W + x + OUT[side][0]] !== 1 || hints.some((h) => Math.abs(h[0] - x) + Math.abs(h[1] - y) < 4)) continue;
    grid[y * W + x] = 3; hints.push([x, y]); got++;
  }
  return hints;
}

// ---------- co-op puzzle rooms ----------
// twin: two pressure plates far apart; hold both at once and a vault gate opens for good.
// gate: one plate holds a vault gate open while someone else slips in; once they are inside it stays open.
// rite: a ritual circle that only fills while two or more people stand in it, and calls waves of monsters while it does.
const puzRoom = (R) => game.puzzles.some((z) => z.room === R);
function carveChamber(R, iw, ih) { // a small sealed chamber off one side of a room, closed by an iron gate (tile 5); returns null if there is no room in the rock
  const { W, H, grid } = game;
  for (let tries = 0; tries < 80; tries++) {
    const side = rnd(4);
    let door, ix, iy;
    if (side === 0) { door = [R.x + R.w, R.y + 1 + rnd(R.h - 2)]; ix = door[0] + 1; iy = door[1] - rnd(ih); }
    else if (side === 1) { door = [R.x - 1, R.y + 1 + rnd(R.h - 2)]; ix = door[0] - iw; iy = door[1] - rnd(ih); }
    else if (side === 2) { door = [R.x + 1 + rnd(R.w - 2), R.y + R.h]; ix = door[0] - rnd(iw); iy = door[1] + 1; }
    else { door = [R.x + 1 + rnd(R.w - 2), R.y - 1]; ix = door[0] - rnd(iw); iy = door[1] - ih; }
    let ok = ix - 1 >= 1 && iy - 1 >= 1 && ix + iw <= W - 2 && iy + ih <= H - 2;
    for (let y = iy - 1; ok && y <= iy + ih; y++) for (let x = ix - 1; x <= ix + iw; x++) if (grid[y * W + x] !== 1) { ok = false; break; }
    if (!ok) continue;
    for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) grid[y * W + x] = 0;
    grid[door[1] * W + door[0]] = 5;
    return { door, x: ix, y: iy, w: iw, h: ih };
  }
  return null;
}
const tc = (t) => (t + 0.5) * TILE;
function stockChamber(ch) { // the prize sits behind the bars where everyone can see it
  const tiles = [];
  for (let y = ch.y; y < ch.y + ch.h; y++) for (let x = ch.x; x < ch.x + ch.w; x++) tiles.push([x, y]);
  for (let i = tiles.length - 1; i > 0; i--) { const j = rnd(i + 1); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  const at = () => { const t = tiles.pop(); return t ? [tc(t[0]), tc(t[1])] : [tc(ch.x), tc(ch.y)]; };
  let q = at(); dropRelic(q[0], q[1]);
  for (let i = 0; i < 3; i++) { q = at(); game.loot.push({ kind: 0, x: q[0], y: q[1], v: rr(8, 14) * game.depth }); }
  q = at(); game.loot.push({ kind: 4, x: q[0], y: q[1], v: 1 });
}
function buildPuzzle(kind, R) {
  const z = { id: game.puzzles.length + 1, kind, room: R, done: false };
  if (kind === 'rite') {
    z.circle = { x: (R.cx + 1) * TILE, y: (R.cy + 1) * TILE, r: 72 }; z.prog = 0; z.wave = 0; z.n = 0; z.started = false;
    return z;
  }
  const ch = carveChamber(R, 3, 2);
  if (!ch) return null;
  z.ch = ch; z.gate = { tx: ch.door[0], ty: ch.door[1] }; z.open = false; z.grace = 0; z.hold = 0;
  const corners = [[R.x + 1, R.y + 1], [R.x + R.w - 2, R.y + 1], [R.x + 1, R.y + R.h - 2], [R.x + R.w - 2, R.y + R.h - 2]];
  if (kind === 'twin') {
    const diag = Math.random() < 0.5 ? [0, 3] : [1, 2];
    z.plates = diag.map((i) => ({ x: tc(corners[i][0]), y: tc(corners[i][1]), on: 0 }));
  } else {
    corners.sort((a, b) => Math.hypot(b[0] - ch.door[0], b[1] - ch.door[1]) - Math.hypot(a[0] - ch.door[0], a[1] - ch.door[1])); // as far from the gate as the room allows
    z.plates = [{ x: tc(corners[0][0]), y: tc(corners[0][1]), on: 0 }];
  }
  stockChamber(ch);
  return z;
}
function carvePuzzles(spawnRoom, bossRoom, shopRoom) {
  const depth = game.depth, kinds = ['twin', 'gate', 'rite'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = rnd(i + 1); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  let want = Math.random() < (depth <= 1 ? 0.35 : 0.5) ? 1 : 0; // every puzzle pays a relic, so they are kept fairly rare
  if (depth >= 4 && Math.random() < 0.3) want++;
  for (let n = 0; n < want; n++) {
    const pool = game.rooms.filter((r) => r !== spawnRoom && r !== bossRoom && r !== shopRoom && !puzRoom(r) && r.w >= 6 && r.h >= 6);
    for (let i = pool.length - 1; i > 0; i--) { const j = rnd(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const R of pool) { const z = buildPuzzle(kinds[n % kinds.length], R); if (z) { game.puzzles.push(z); break; } }
  }
}
const standing = (x, y, r) => { const o = []; for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - x, q.y - y) <= r) o.push(q); return o; };
function setGate(z, open) {
  z.open = open; game.grid[z.gate.ty * game.W + z.gate.tx] = open ? 0 : 5;
  broadcastAll({ t: 'tiles', c: [[z.gate.tx, z.gate.ty, open ? 0 : 5]] });
}
function solvePuzzle(z, who) {
  z.done = true;
  const uniq = [...new Set(who)];
  for (const q of uniq) q.stat.puzzles++;
  if (z.kind !== 'rite') { if (!z.open) setGate(z, true); ev({ k: 'banner', text: z.kind === 'twin' ? 'The vault gate opens!' : 'You are in: the gate stays open' }); }
  else {
    for (const e of game.enemies) if (e.rite === z.id && e.alive) { e.alive = false; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 22, c: '#b070ff' }); } // the rite's summoned foes vanish
    dropRelic(z.circle.x, z.circle.y - 6);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; game.loot.push({ kind: 0, x: z.circle.x + Math.cos(a) * 26, y: z.circle.y + Math.sin(a) * 26, v: rr(8, 14) * game.depth }); }
    game.loot.push({ kind: 4, x: z.circle.x, y: z.circle.y + 24, v: 1 });
    ev({ k: 'banner', text: 'The ritual is complete!' });
  }
  ev({ k: 'msg', text: `Puzzle solved: ${uniq.map((q) => q.name).join(', ')}` });
  sendRoster();
}
function spawnWave(z) {
  const np = Math.max(1, players.size), n = 2 + (game.depth >> 1) + (np >> 1);
  for (let i = 0; i < n; i++) {
    let p = roomPoint(z.room);
    for (let k = 0; k < 6 && Math.hypot(p.x - z.circle.x, p.y - z.circle.y) < z.circle.r + 40; k++) p = roomPoint(z.room);
    const e = makeEnemy(pickType(game.depth), p.x, p.y, np); e.awake = true; e.rite = z.id; game.enemies.push(e);
    ev({ k: 'ring', x: r1(p.x), y: r1(p.y), r: 18, c: '#b070ff' });
  }
  z.wave++;
  ev({ k: 'banner', text: `The ritual calls: wave ${z.wave} of ${RITE_WAVES}` });
}
function updatePuzzles() {
  for (const z of game.puzzles) {
    if (z.kind === 'twin') {
      const on = z.plates.map((pl) => standing(pl.x, pl.y, PLATE_R));
      z.plates.forEach((pl, i) => { pl.on = on[i].length ? 1 : 0; });
      if (z.done) continue;
      if (on[0].length && on[1].length) { z.hold += DT; if (z.hold >= TWIN_HOLD) solvePuzzle(z, [...on[0], ...on[1]]); }
      else z.hold = Math.max(0, z.hold - DT * 1.5);
    } else if (z.kind === 'gate') {
      const pl = z.plates[0], holders = standing(pl.x, pl.y, PLATE_R);
      pl.on = holders.length ? 1 : 0;
      if (z.done) continue;
      z.grace = pl.on ? GATE_GRACE : Math.max(0, z.grace - DT);
      const gx = tc(z.gate.tx), gy = tc(z.gate.ty);
      let blocked = false; // never close the gate on someone standing in it
      for (const q of players.values()) if (q.state < 2 && Math.hypot(q.x - gx, q.y - gy) < 38) blocked = true; // (this only keeps an already-open gate open)
      for (const e of game.enemies) if (e.alive && Math.hypot(e.x - gx, e.y - gy) < 38) blocked = true;
      const want = !!(pl.on || z.grace > 0 || (z.open && blocked));
      if (want !== z.open) setGate(z, want);
      if (z.open && pl.on) {
        const ch = z.ch, inside = [...players.values()].filter((q) => q.state === 0 && q.x >= ch.x * TILE && q.x < (ch.x + ch.w) * TILE && q.y >= ch.y * TILE && q.y < (ch.y + ch.h) * TILE);
        if (inside.length) solvePuzzle(z, [...holders, ...inside]);
      }
    } else {
      const inside = standing(z.circle.x, z.circle.y, z.circle.r);
      z.n = inside.length;
      if (z.done) continue;
      if (inside.length >= RITE_MIN) { z.started = true; z.prog += (DT / RITE_NEED) * (1 + 0.5 * (inside.length - RITE_MIN)); }
      else if (z.started) z.prog = Math.max(0, z.prog - (DT / RITE_NEED) * 0.5);
      while (z.started && z.wave < RITE_WAVES && z.prog >= z.wave / RITE_WAVES) spawnWave(z);
      if (z.prog >= 1) { z.prog = 1; solvePuzzle(z, inside); }
    }
  }
}
const r2p = (v) => Math.round(v * 100) / 100;
function pzMsg() { // dynamic state, sent with every snapshot: [id, state 0 idle / 1 active / 2 solved, progress 0..1, plates pressed bitmask or people inside]
  return game.puzzles.map((z) => z.kind === 'twin' ? [z.id, z.done ? 2 : z.plates.some((q) => q.on) ? 1 : 0, r2p(Math.min(1, z.hold / TWIN_HOLD)), (z.plates[0].on ? 1 : 0) | (z.plates[1].on ? 2 : 0)]
    : z.kind === 'gate' ? [z.id, z.done ? 2 : z.open ? 1 : 0, z.open ? 1 : r2p(z.grace / GATE_GRACE), z.plates[0].on]
    : [z.id, z.done ? 2 : z.started ? 1 : 0, r2p(z.prog), z.n]);
}
function puzzleDefs() { // static layout, sent with the floor
  return game.puzzles.map((z) => ({ i: z.id, k: z.kind, p: z.plates ? z.plates.map((q) => [Math.round(q.x), Math.round(q.y)]) : null, g: z.gate ? [z.gate.tx, z.gate.ty] : null, c: z.circle ? [z.circle.x, z.circle.y, z.circle.r] : null }));
}

function placeRocks(spawnRoom, bossRoom, shopRoom) {
  const { W, grid, rooms } = game;
  for (const R of rooms) {
    if (R === spawnRoom || R === bossRoom || R === shopRoom || puzRoom(R) || Math.random() < 0.12) continue;
    const placed = [], clusters = 2 + rnd(2) + (R.w * R.h > 80 ? 1 : 0);
    for (let c = 0; c < clusters; c++) {
      let x = R.x + 1 + rnd(R.w - 2), y = R.y + 1 + rnd(R.h - 2);
      for (let n = 2 + rnd(4); n > 0; n--) {
        // keep the outer ring and the tiles on the room's centre lines (where corridors run) free so rocks never seal a doorway
        const inner = x >= R.x + 1 && x <= R.x + R.w - 2 && y >= R.y + 1 && y <= R.y + R.h - 2;
        const band = x === R.cx || x === R.cx + 1 || y === R.cy || y === R.cy + 1;
        if (inner && !band && grid[y * W + x] === 0) { grid[y * W + x] = 2; placed.push(y * W + x); }
        const d = N4[rnd(4)]; x += d[0]; y += d[1];
      }
    }
    const dist = bfsDist(spawnRoom.cx, spawnRoom.cy); // safety net: every room must still be reachable, else this room's rocks are undone
    if (rooms.some((r) => dist[r.cy * W + r.cx] < 0)) for (const i of placed) grid[i] = 0;
  }
}

// Floor 1 is always the Warden. After that each floor gets a random boss that is not the one you just beat; retrying a floor keeps its boss.
function pickBossType(depth) {
  if (game.bossAt[depth] != null) return game.bossAt[depth];
  const wp = ((game.biome && BOSS_POOLS[game.biome.id]) || BOSS_TYPES.map((b) => [b, 1])).filter(([b]) => b !== game.lastBoss); // never the same boss twice running
  let pick = Math.random() * wp.reduce((a, [, w]) => a + w, 0), t = wp[wp.length - 1][0];
  for (const [b, w] of wp) { if ((pick -= w) < 0) { t = b; break; } }
  if (depth <= 1) t = BOSS;
  game.bossAt[depth] = t; game.lastBoss = t;
  return t;
}
function startFloor(depth, fullHeal, forceMods, forceBiome) {
  const d = genDungeon(depth);
  Object.assign(game, { grid: d.g, W: d.W, H: d.H, rooms: d.rooms, depth, enemies: [], loot: [], arrows: [], eshots: [], bombs: [], flasks: [], pools: [], tele: [], secrets: [], hints: [], pings: [], pins: [], events: [], phase: 'play', timer: 0, msg: '' });
  game.mods = Array.isArray(forceMods) ? forceMods.filter((id) => MODS.some((m) => m.id === id)) : rollMods(depth); game.mod = modFx(game.mods); // this floor's twists
  game.biome = forceBiome === undefined ? biomeFor(depth) : BIOMES.find((b) => b.id === forceBiome) || null; game.hazards = []; // (forceBiome is for tests)
  game.fields.clear(); game.shrines = []; game.used = {}; game.bless = 0; // the bank carries over; shrines, once-per-floor boons and blessings do not
  const np = Math.max(1, players.size);
  const spawnRoom = d.rooms[0];
  const dist = bfsDist(spawnRoom.cx, spawnRoom.cy);
  let sr = d.rooms[1], best = -1;
  for (const r of d.rooms.slice(1)) {
    const v = dist[r.cy * d.W + r.cx];
    if (v > best) { best = v; sr = r; }
  }
  game.stairs = { x: (sr.cx + 0.5) * TILE, y: (sr.y + 1.5) * TILE, open: false };
  // The shop sits in a random room each floor (never the start room or the Warden's). That room is kept calm: no monsters, rocks,
  // vault or secret door, so you can shop in peace once you find it. It is marked on the minimap when you see it.
  const shopCands = d.rooms.filter((r) => r !== spawnRoom && r !== sr);
  const shopRoom = shopCands.length ? shopCands[rnd(shopCands.length)] : spawnRoom;
  game.shopRoom = shopRoom;
  game.shop = { x: (shopRoom.x + 1.5) * TILE, y: (shopRoom.y + 1.5) * TILE, state: 0 }; // state: 0 open, 1 hostile, 2 ransacked
  game.secrets = carveSecrets(depth, spawnRoom, sr, shopRoom);
  game.puzzles = []; carvePuzzles(spawnRoom, sr, shopRoom);
  placeRocks(spawnRoom, sr, shopRoom);
  game.hints = pickHints(spawnRoom, shopRoom);
  for (const room of d.rooms) {
    if (room === spawnRoom || room === shopRoom || puzRoom(room)) continue; // puzzle rooms are calm until the puzzle itself calls monsters
    if (room === sr) {
      const c = { x: (sr.cx + 0.5) * TILE, y: (sr.cy + 1.5) * TILE };
      game.enemies.push(makeEnemy(pickBossType(depth), c.x, c.y, np));
      const minions = 2 + (np >> 1);
      for (let i = 0; i < minions; i++) { const p = roomPoint(room); game.enemies.push(makeEnemy(Math.random() < 0.5 ? 1 : 2, p.x, p.y, np)); }
      continue;
    }
    const n = Math.round((2 + rnd(3) + (depth >> 1) + ((np - 1) >> 1)) * M().count);
    for (let i = 0; i < n; i++) { const p = roomPoint(room); game.enemies.push(makeEnemy(pickType(depth), p.x, p.y, np)); }
    if (Math.random() < 0.4 * M().pick) { const p = roomPoint(room); game.loot.push({ kind: 1, x: p.x, y: p.y, v: 35 }); }
    if (Math.random() < 0.22 * M().pick) { const p = roomPoint(room); game.loot.push({ kind: 2, x: p.x, y: p.y, v: 1 }); }
  }
  // Vault: from floor 2 a normal room may hold a relic on a pedestal, guarded by extra monsters
  if (depth >= 2 && (M().vault || Math.random() < 0.5)) {
    const cands = d.rooms.filter((r) => r !== spawnRoom && r !== sr && r !== shopRoom && !puzRoom(r));
    const vr = cands[rnd(cands.length)];
    if (vr && dropRelic((vr.cx + 1) * TILE, (vr.cy + 1) * TILE)) { // (cx+1, cy+1) is the corner shared by the four tiles of the rock-free centre cross
      for (let i = 0; i < 3 + (np >> 1) + (M().vault ? 2 + (np >> 1) : 0); i++) { const p = roomPoint(vr); game.enemies.push(makeEnemy(pickType(depth), p.x, p.y, np)); }    }
  }
  placeHazards(spawnRoom, sr, shopRoom);
  if (M().awake) for (const e of game.enemies) if (!isBossLike(e.type)) e.awake = true; // Restless
  for (const p of players.values()) {
    p.bombs = Math.max(p.bombs, 2); placePlayer(p, fullHeal, spawnRoom);
    p.ckCd = {}; p.ckUsed = {}; p.disc = 0; p.stealth = 0; p.sneakMul = 1; // every floor is a fresh set of checks
    p.mantle = true; // Holy Mantle recharges every floor
  }
  if (DEBUG) console.log(`floor ${depth}: ${d.W}x${d.H}, ${d.rooms.length} rooms, ${game.enemies.length} enemies`);
  broadcastAll(floorMsg());
  broadcastAll(pinsMsg());
  for (const p of players.values()) { send(p.client, shopMsg(p)); send(p.client, shrineMsg(p)); sendChecks(p); compassReveal(p); }
  sendRoster();
}
function compassReveal(p) { // Compass: the stairs and the shop show up on the map
  if (!hasRelic(p, 'compass') || !game.stairs) return;
  const c = [[Math.floor(game.stairs.x / TILE), Math.floor(game.stairs.y / TILE), 4]];
  if (game.shop) c.push([Math.floor(game.shop.x / TILE), Math.floor(game.shop.y / TILE), 3]);
  send(p.client, { t: 'reveal', c });
}

function placePlayer(p, fullHeal, spawnRoom) {
  const room = spawnRoom || game.rooms[0];
  const a = Math.random() * 6.283, d = 6 + Math.random() * 28;
  p.x = (room.cx + 0.5) * TILE + Math.cos(a) * d;
  p.y = (room.cy + 0.5) * TILE + Math.sin(a) * d;
  const mh = maxHp(p);
  if (fullHeal) p.hp = mh;
  else if (p.state !== 0) p.hp = Math.round(mh * 0.5);
  else p.hp = Math.min(mh, p.hp + Math.round(mh * 0.35));
  p.state = 0; p.dash = null; p.lunge = null; p.kbx = p.kby = 0; p.invuln = 2; p.cd = 0; p.cd2 = 0; p.rev = 0; p.qte = null; p.flame = null;
}

function floorMsg() {
  const g = Uint8Array.from(game.grid), { W } = game;
  for (let i = 0; i < g.length; i++) if (g[i] === 3) g[i] = 1;
  for (const s of game.secrets) if (!s.open) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) g[y * W + x] = 1; // hidden from clients until bombed
  return { t: 'floor', w: game.W, h: game.H, g: Array.from(g).join(''), d: game.depth, cr: game.hints, pg: game.pings.filter((d) => game.grid[d[1] * game.W + d[0]] === 3), pz: puzzleDefs(), md: modNote().map((m) => [m.id, m.n, m.d, m.col]), vs: M().vis,
    bm: game.biome ? [game.biome.id, game.biome.n, game.biome.pal, game.biome.tag] : null, hz: (game.hazards || []).map((h) => [h.k === 'mire' ? 0 : 1, Math.round(h.x), Math.round(h.y), h.r]),
    sh: game.shop ? [Math.round(game.shop.x), Math.round(game.shop.y)] : null };
}

// ---------- path fields ----------
function computeField(p) {
  const { W, H, grid } = game;
  let f = game.fields.get(p.id);
  if (!f || f.length !== W * H) { f = new Int16Array(W * H); game.fields.set(p.id, f); }
  f.fill(-1);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  const si = Math.floor(p.y / TILE) * W + Math.floor(p.x / TILE);
  f[si] = 0; q[qt++] = si;
  while (qh < qt) {
    const i = q[qh++];
    if (f[i] >= 26) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (grid[j] !== 0 || f[j] !== -1) continue;
      f[j] = f[i] + 1; q[qt++] = j;
    }
  }
}

// ---------- combat ----------
function damagePlayer(p, amount, srcX, srcY, isFF, noKb) {
  if (p.state !== 0 || p.hurt > 0 || p.invuln > 0) return;
  if (hasRelic(p, 'mantle') && p.mantle) { // Holy Mantle: the first hit on each floor is blocked
    p.mantle = false; p.hurt = 0.6; p.calm = 0;
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Holy Mantle blocked it!', col: '#fff4b0' });
    return;
  }
  if (hasRelic(p, 'wafer')) amount *= 0.75;
  if (p.sh.skin) amount *= Math.pow(SKIN_PER, p.sh.skin);
  amount = Math.max(1, Math.round(amount));
  p.stat.taken += Math.min(amount, Math.max(0, p.hp)); // what actually came off their health
  p.hp -= amount; p.calm = 0; p.stealth = 0; // being hit gives you away
  p.hurt = isFF ? 0.2 : 0.35;
  const a = Math.atan2(p.y - srcY, p.x - srcX);
  if (!noKb) { p.kbx += Math.cos(a) * 160; p.kby += Math.sin(a) * 160; }
  ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: amount, t: 1 });
  if (p.hp <= 0 && hasRelic(p, 'cat')) { // Dead Cat: one life saved
    p.relics = p.relics.filter((r) => r !== 'cat');
    p.hp = Math.max(1, Math.round(maxHp(p) * 0.5)); p.invuln = 2;
    ev({ k: 'banner', text: `${p.name}'s Dead Cat saved them!` });
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Dead Cat: 1 life used', col: '#9a8cff' });
    sendRoster();
    return;
  }
  if (p.hp <= 0 && p.sh.phoenix > 0) { // Phoenix Feather: one more chance
    p.sh.phoenix = 0; p.hp = Math.max(1, Math.round(maxHp(p) * 0.4)); p.invuln = 2;
    ev({ k: 'banner', text: `${p.name} rose from the ashes!` });
    ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 14), txt: 'Phoenix Feather used', col: '#ff9f43' });
    send(p.client, shrineMsg(p));
    return;
  }
  if (p.hp <= 0) {
    p.hp = 0; p.state = 1; p.downT = 25; p.rev = 0; p.downs++;
    ev({ k: 'msg', text: `${p.name} is down! Stand next to them to revive.` });
  }
}

function hurtEnemy(e, amt, p, kb, ang, crit) {
  if (!e.alive) return;
  if (e.mark) amt *= MARK_BONUS; // a focus mark: the whole party hits it harder
  amt = Math.max(1, Math.round(amt));
  e.hp -= amt;
  const k = resists(e) ? kb * 0.25 : kb;
  e.kbx += Math.cos(ang) * k; e.kby += Math.sin(ang) * k;
  wake(e);
  p.dmgDone += amt;
  ev({ k: 'dmg', x: r1(e.x), y: r1(e.y - 10), v: amt, t: 0, c: crit ? 1 : 0 });
  if (e.hp > 0 && hasRelic(p, 'frost') && !resists(e) && Math.random() < 0.12) e.frozen = 1.5; // Frostbite
  if (e.hp <= 0) killEnemy(e, p);
}

function killEnemy(e, p) {
  e.alive = false;
  const T = ETYPES[e.type];
  if (T.summon || T.brain) for (const o of game.enemies) if (o.alive && o.owner === e.id) { o.alive = false; ev({ k: 'ring', x: r1(o.x), y: r1(o.y), r: 22, c: '#b070ff' }); } // its skeletons crumble with it
  if (e.summoned) { ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 14, c: '#b070ff' }); return; } // raised minions give no kills, gold, xp or drops
  p.kills++; game.kills++;
  if (hasRelic(p, 'fangs') && p.state === 0 && p.hp < maxHp(p)) {
    const add = Math.min(3, maxHp(p) - p.hp); p.hp += add;
    ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
  }
  game.loot.push({ kind: 0, x: e.x, y: e.y, v: Math.round(rr(T.gold[0], T.gold[1]) * game.depth * M().gold) });
  if (e.type === 3 && Math.random() < 0.05 && dropRelic(e.x, e.y - 12)) ev({ k: 'msg', text: 'The orc was carrying a relic!' });
  const sc = hasRelic(p, 'scav');
  if (Math.random() < (isFloorBoss(e) ? 1 : (sc ? 0.32 : 0.15) * M().pick)) game.loot.push({ kind: 1, x: e.x + 8, y: e.y + 4, v: 35 });
  if (Math.random() < (isFloorBoss(e) ? 1 : (sc ? 0.2 : 0.08) * M().pick)) game.loot.push({ kind: 2, x: e.x - 8, y: e.y + 4, v: 1 });
  if (T.split) { // a Blob bursts into slimes
    for (let i = 0; i < T.split; i++) {
      const a = (i / T.split) * 6.283 + Math.random(), sx = e.x + Math.cos(a) * 11, sy = e.y + Math.sin(a) * 11, ok = !circleHitsWall(sx, sy, 9);
      const s = makeEnemy(0, ok ? sx : e.x, ok ? sy : e.y, Math.max(1, players.size)); s.awake = true; s.hp = s.maxhp = Math.round(s.hp * 0.7); game.enemies.push(s);
    }
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 26, c: '#8be36a' });
  }
  if (e.type === SHOPKEEPER) {
    game.shop.state = 2; game.bossesSlain.push('Shopkeeper'); p.stat.bosses++;
    game.loot.push({ kind: 0, x: e.x + 10, y: e.y, v: 60 * game.depth }, { kind: 2, x: e.x, y: e.y + 10, v: 2 }, { kind: 1, x: e.x, y: e.y - 10, v: 60 });
    // His stash holds the two relics nothing else drops. If both are already taken he leaves an ordinary relic instead.
    const got = [dropLockedRelic(e.x - 16, e.y - 8, 'sale'), dropLockedRelic(e.x + 16, e.y - 8, 'midas')].filter(Boolean);
    if (!got.length) dropRelic(e.x - 12, e.y);
    ev({ k: 'banner', text: 'The shopkeeper is dead!' });
    ev({ k: 'msg', text: got.length ? `The stall is ransacked. His stash held: ${got.join(' and ')}!` : 'The stall is ransacked: grab the loot he was hiding.' });
  }
  if (T.boss) {
    p.stat.bosses++;
    game.bossesSlain.push(T.n);
    for (let i = 0; i < 2; i++) game.loot.push({ kind: 1, x: e.x + rr(-24, 24), y: e.y + rr(-24, 24), v: 35 });
    game.stairs.open = true;
    if (dropRelic(e.x, e.y - 26)) ev({ k: 'msg', text: `The ${T.n} dropped a relic! Grab it before you descend.` });
    ev({ k: 'msg', text: `The ${T.n} falls! The stairs are open: gather your party.` });
    ev({ k: 'banner', text: `The ${T.n} is defeated: find the stairs!` });
  }
  game.xp += T.xp;
  let leveled = false;
  while (game.xp >= xpNext()) {
    leveled = true;
    game.xp -= xpNext();
    game.level++;
    for (const q of players.values()) {
      if (q.state === 0) q.hp = Math.min(maxHp(q), q.hp + Math.round(maxHp(q) * 0.3));
    }
    ev({ k: 'banner', text: `Party level ${game.level}!` });
  }
  if (leveled) for (const q of players.values()) sendChecks(q);
}

function wake(e) {
  if (e.awake) return;
  e.awake = true;
  for (const o of game.enemies) {
    if (o.alive && !o.awake && Math.hypot(o.x - e.x, o.y - e.y) < TILE * 5) o.awake = true;
  }
}

// melee sweep. full = 360 degrees. Hits enemies, and (friendly fire) teammates.
function meleeHit(p, range, arc, dmg, kb, full, crit, bonus) { // bonus(e): extra damage against one enemy
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    const T = ETYPES[e.type];
    if (d > range + T.r) continue;
    const ang = Math.atan2(dy, dx);
    if (!full && d > T.r + 6 && Math.abs(angDiff(ang, p.a)) > arc / 2) continue;
    hurtEnemy(e, dmg + (bonus ? bonus(e) : 0), p, kb, ang, crit);
  }
  if (FRIENDLY_FIRE) {
    for (const q of players.values()) {
      if (q === p || q.state !== 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d > range + PLAYER_R) continue;
      const ang = Math.atan2(dy, dx);
      if (!full && d > PLAYER_R + 6 && Math.abs(angDiff(ang, p.a)) > arc / 2) continue;
      const before = q.hp;
      damagePlayer(q, dmg * FF_MULT, p.x, p.y, true);
      if (q.hp < before) { q.kbx += Math.cos(ang) * kb * 0.6; q.kby += Math.sin(ang) * kb * 0.6; p.ffHits++; }
    }
  }
}

function basicAttack(p) {
  const c = CLASSES[p.cls];
  p.cd = c.cd * Math.pow(0.92, p.up.atk) * (hasRelic(p, 'hanger') ? 0.85 : 1);
  const sm = takeSneak(p);
  if (c.ranged) { fireArrow(p, p.a, c.dmg * pdm(p) * sm, !!c.bolt); return; }
  const crit = p.cls === 1 && Math.random() < 0.2;
  meleeHit(p, c.range, c.arc, c.dmg * pdm(p) * (crit ? 2 : 1) * sm, c.kb, false, crit);
  ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: c.range, arc: c.arc, c: p.cls });
}

// ---------- secondary attacks ----------
function shot(p, a, o) { // a projectile leaving the player (the same list the Ranger's arrows live in)
  let x = p.x + Math.cos(a) * 12, y = p.y + Math.sin(a) * 12;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  const b = { x, y, a, owner: p, ...o }; game.arrows.push(b); return b;
}
function lodge(e, p) { if (!e.lodged) e.lodged = {}; e.lodged[p.id] = Math.min(LODGE_MAX, (e.lodged[p.id] || 0) + 1); e.lodgedT = LODGE_TIME; }
const lodgedOf = (e, p) => (e.lodged && e.lodged[p.id]) || 0;
function secondaryAttack(p) {
  const c = CLASSES[p.cls], cs = Math.cos(p.a), sn = Math.sin(p.a), el = p.elem || 0;
  p.cd2max = (p.cls === CLS_MAGE ? MAGE_CD2[el] : c.cd2) * Math.pow(0.92, p.up.atk) * (hasRelic(p, 'hanger') ? 0.85 : 1);
  p.cd2 = p.cd2max; p.cd = Math.max(p.cd, 0.3); // a short recovery for the primary attack too
  let sm = 1; if (p.cls === 2) { p.stealth = 0; p.sneakMul = 1; } else sm = takeSneak(p); // the holy bolt is loud but is not a sneak attack
  const dm = pdm(p) * sm, X = r1(p.x), Y = r1(p.y);
  if (p.cls === 0) { // shield bash
    meleeHit(p, BASH_RANGE, BASH_ARC, c.dmg * BASH_DMG * dm, BASH_KB, false, false);
    ev({ k: 'bash', x: X, y: Y, a: r2(p.a), r: BASH_RANGE });
  } else if (p.cls === 1) { // dagger toss
    const crit = Math.random() < 0.2;
    shot(p, p.a, { dmg: c.dmg * DAGGER_DMG * dm * (crit ? 2 : 1), crit, life: DAGGER_LIFE, spd: DAGGER_SPD, kind: 3 });
  } else if (p.cls === 2) { // holy bolt
    shot(p, p.a, { dmg: c.dmg * HOLY_DMG * dm, life: HOLY_LIFE, spd: HOLY_SPD, holy: true, kind: 4, heal: Math.round(HOLY_HEAL + HOLY_HEAL_LVL * game.level) });
  } else if (p.cls === 3) { // short sword: pulls every one of your arrows out of what it hits, for extra damage each
    meleeHit(p, SLASH_RANGE, SLASH_ARC, c.dmg * SLASH_DMG * dm, 90, false, false, (e) => {
      const n = lodgedOf(e, p); if (!n) return 0;
      e.lodged[p.id] = 0; ev({ k: 'dislodge', x: r1(e.x), y: r1(e.y), n });
      return n * c.dmg * LODGE_DMG * dm;
    });
    ev({ k: 'swing', x: X, y: Y, a: r2(p.a), r: SLASH_RANGE, arc: SLASH_ARC, c: 3 });
  } else if (p.cls === CLS_LANCER) { // molotov: lobbed ahead, shatters into a pool of fire
    let tx = p.x, ty = p.y;
    for (let d = 6; d <= FLASK_RANGE; d += 6) { const nx = p.x + cs * d, ny = p.y + sn * d; if (wallAt(nx, ny)) break; tx = nx; ty = ny; }
    game.flasks.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0, owner: p, dmg: c.dmg * dm });
  } else if (el === 0) { // flamethrower: a short channel (see updatePlayers / flameTick)
    p.flame = { t: FLAME_TIME, tk: 0, n: 0, dm };
  } else if (el === 1) { // lightning blast: hits everything along a line instantly
    lightningBlast(p, c.dmg * BLAST_DMG * dm);
  } else { // icicle spray
    for (let i = -2; i <= 2; i++) shot(p, p.a + i * 0.14, { dmg: c.dmg * ICICLE_DMG * dm, life: ICICLE_LIFE, spd: ICICLE_SPD, ice: true, kind: 5 });
  }
}
function flameTick(p) {
  const c = CLASSES[p.cls], F = p.flame;
  ev({ k: 'flame', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: FLAME_RANGE });
  if (F.n++ % 2) return; // the flames are drawn every 0.1 s but burn every 0.2 s
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), T = ETYPES[e.type];
    if (d > FLAME_RANGE + T.r) continue;
    const ang = Math.atan2(dy, dx);
    if (d > T.r + 8 && Math.abs(angDiff(ang, p.a)) > FLAME_ARC / 2) continue;
    if (!los(p.x, p.y, e.x, e.y)) continue;
    hurtEnemy(e, c.dmg * FLAME_DMG * F.dm, p, 30, ang, false);
    ignite(e, c.dmg * 0.3 * F.dm, BURN_TIME, p);
  }
}
function lightningBlast(p, dmg) {
  const cs = Math.cos(p.a), sn = Math.sin(p.a); let len = 0;
  for (let d = 6; d <= BLAST_RANGE; d += 6) { if (wallAt(p.x + cs * d, p.y + sn * d)) break; len = d; } // walls stop the bolt
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const T = ETYPES[e.type], rx = e.x - p.x, ry = e.y - p.y, t = rx * cs + ry * sn;
    if (t < -T.r || t > len + T.r || Math.abs(rx * sn - ry * cs) > T.r + 6) continue;
    hurtEnemy(e, dmg, p, 40, p.a, false);
    if (e.alive && !resists(e)) { e.stun = Math.max(e.stun || 0, BLAST_STUN); e.wind = 0; e.charge = null; }
  }
  ev({ k: 'zap', pts: [[r1(p.x + cs * 8), r1(p.y + sn * 8)], [r1(p.x + cs * len), r1(p.y + sn * len)]] });
}
// Lancer's molotov in flight, and the pools of fire it leaves
function updateFlasks() {
  if (!game.flasks.length && !game.pools.length) return;
  const keep = [];
  for (const f of game.flasks) {
    f.t += DT; const u = Math.min(1, f.t / FLASK_TIME); f.x = f.sx + (f.tx - f.sx) * u; f.y = f.sy + (f.ty - f.sy) * u; f.u = u;
    if (u < 1) { keep.push(f); continue; }
    ev({ k: 'shatter', x: r1(f.tx), y: r1(f.ty), r: POOL_R });
    for (const e of game.enemies) {
      const d = Math.hypot(e.x - f.tx, e.y - f.ty);
      if (!e.alive || d > POOL_R + ETYPES[e.type].r || !los(f.tx, f.ty, e.x, e.y)) continue;
      hurtEnemy(e, f.dmg * FLASK_DMG, f.owner, 70, Math.atan2(e.y - f.ty, e.x - f.tx), false);
      ignite(e, f.dmg * POOL_DMG, POOL_BURN, f.owner);
    }
    game.pools.push({ x: f.tx, y: f.ty, r: POOL_R, t: POOL_TIME, max: POOL_TIME, tk: 0, owner: f.owner, dmg: f.dmg * POOL_DMG });
  }
  game.flasks = keep;
  const live = [];
  for (const q of game.pools) {
    q.t -= DT; q.tk -= DT;
    if (q.t <= 0) continue;
    if (q.tk <= 0) { // everything standing in the fire keeps burning
      q.tk += POOL_TICK;
      for (const e of game.enemies) if (e.alive && Math.hypot(e.x - q.x, e.y - q.y) <= q.r + ETYPES[e.type].r) ignite(e, q.dmg, POOL_BURN, q.owner);
    }
    live.push(q);
  }
  game.pools = live;
}

function useAbility(p) {
  const c = CLASSES[p.cls];
  p.abcd = abMax(p);
  const stl0 = p.stealth, mul0 = p.sneakMul;
  const sm = p.cls === 1 || p.cls === 2 ? 1 : takeSneak(p); // only the damaging abilities break stealth
  const dm = pdm(p) * sm, cs = Math.cos(p.a), sn = Math.sin(p.a);
  if (p.cls === 0) { // whirlwind
    meleeHit(p, 54, 0, c.dmg * 1.3 * dm, 200, true, false);
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: 0, r: 54, arc: 6.3, c: 0 });
  } else if (p.cls === 1) { // shadowstep: a dash with a moment of invulnerability. When it ends you roll Stealth (see updatePlayers)
    p.dash = { dx: cs, dy: sn, t: 0.16, spd: 520, vanish: true }; p.invuln = 0.3;
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: 40, arc: 0.4, c: 1 });
  } else if (p.cls === 2) { // prayer: a timing minigame. The pulse itself happens in finishPrayer
    p.qte = { t: 0 };
    ev({ k: 'pulse', x: r1(p.x), y: r1(p.y), r: 30 });
  } else if (p.cls === CLS_LANCER) { // lunge: charge forward through enemies, going further for each one pierced. Steerable with the mouse (see updatePlayers)
    p.lunge = { a: p.a, dx: cs, dy: sn, left: LUNGE_BASE, dist: 0, hit: new Set(), dmg: c.dmg * 1.5 * dm };
    ev({ k: 'swing', x: r1(p.x), y: r1(p.y), a: r2(p.a), r: 50, arc: 0.35, c: CLS_LANCER });
  } else if (p.cls === CLS_MAGE) { // every cast uses the next element: fire, lightning, ice
    const el = p.elem || 0;
    if (el === 0) { // fireball: flies until it hits something, then explodes and sets everything in the blast alight
      let x = p.x + cs * 12, y = p.y + sn * 12; if (wallAt(x, y)) { x = p.x; y = p.y; }
      game.arrows.push({ x, y, a: p.a, owner: p, dmg: c.dmg * 2.2 * dm, life: FIRE_LIFE, spd: FIRE_SPD, fire: true, burn: c.dmg * 0.3 * dm });
    } else if (el === 1) { // chain lightning: strikes the nearest enemy in front of you and jumps on to others
      if (!chainLightning(p, c.dmg * 1.7 * dm)) { p.abcd = 0.4; p.stealth = stl0; p.sneakMul = mul0; return; } // nothing to zap: no cooldown spent, the element stays
    } else { // frost nova: damages and freezes everything around you
      meleeHit(p, NOVA_R, 0, c.dmg * 0.9 * dm, 70, true, false);
      for (const e of game.enemies) {
        if (!e.alive || Math.hypot(e.x - p.x, e.y - p.y) > NOVA_R + ETYPES[e.type].r) continue;
        e.frozen = resists(e) ? 1 : NOVA_FREEZE; e.burn = null; // ice puts out fire
      }
      game.pools = game.pools.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > NOVA_R); // and it puts out fire pools
      ev({ k: 'nova', x: r1(p.x), y: r1(p.y), r: NOVA_R });
    }
    p.elem = (el + 1) % 3;
  } else { // volley: a fan of seven arrows
    for (let i = -3; i <= 3; i++) fireArrow(p, p.a + i * 0.13, c.dmg * 0.75 * dm);
  }
}

// ---------- Cleric prayer (timing minigame) ----------
// The ability key starts a prayer: a ring closes on a target for QTE_DUR seconds. Press the key again as it lines up.
// Perfect: bigger, stronger heal and a faster recharge. Good: the normal heal. Mistimed or too late: a weak one.
function qteResult(f) { const off = Math.abs(f - QTE_AT); return off <= QTE_PERFECT ? 'perfect' : off <= QTE_GOOD ? 'good' : 'poor'; }
function finishPrayer(p, res) {
  p.qte = null;
  const mult = { perfect: 1.6, good: 1, poor: 0.5, fizzle: 0.35 }[res], r = res === 'perfect' ? 130 : 110;
  const heal = (40 + 4 * game.level) * mult;
  for (const q of players.values()) {
    if (q.state !== 0 || Math.hypot(q.x - p.x, q.y - p.y) > r) continue;
    const add = Math.min(maxHp(q) - q.hp, Math.round(heal));
    q.hp += add; if (q !== p) p.stat.healed += add;
    ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: Math.round(add), t: 2 });
  }
  p.abcd = abMax(p) * (res === 'perfect' ? 0.6 : 1);
  ev({ k: 'pulse', x: r1(p.x), y: r1(p.y), r, q: res === 'perfect' ? 2 : res === 'good' ? 1 : 0 });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 22), txt: { perfect: 'Perfect prayer!', good: 'Blessed', poor: 'Mistimed...', fizzle: 'The prayer fizzles' }[res], col: { perfect: '#ffe27a', good: '#7dffa0', poor: '#c8ccd8', fizzle: '#c8ccd8' }[res] });
}
function qtePress(p, q) { // the client reports the ring's progress when the key was pressed; the server only allows it to differ a little from its own clock (network delay)
  if (!p.qte || p.state !== 0) return;
  const server = p.qte.t / QTE_DUR;
  if (server < 0.08) return; // ignore the key still being held from the cast itself
  const f = Number.isFinite(q) ? Math.max(server - 0.35, Math.min(server + 0.04, q)) : server;
  finishPrayer(p, qteResult(f));
}

// ---------- Mage: chain lightning ----------
function chainLightning(p, dmg) {
  const inCone = (e, d) => d <= 46 || Math.abs(angDiff(Math.atan2(e.y - p.y, e.x - p.x), p.a)) <= ZAP_CONE;
  let first = null, bd = 1e9;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - ETYPES[e.type].r;
    if (d > ZAP_RANGE || d >= bd || !inCone(e, d) || !los(p.x, p.y, e.x, e.y)) continue;
    first = e; bd = d;
  }
  if (!first) for (const e of game.enemies) { // nothing in front: take the nearest in any direction, so a close enemy is never missed
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - ETYPES[e.type].r;
    if (d <= 150 && d < bd && los(p.x, p.y, e.x, e.y)) { first = e; bd = d; }
  }
  if (!first) return false;
  const pts = [[r1(p.x + Math.cos(p.a) * 8), r1(p.y + Math.sin(p.a) * 8)]], hit = new Set();
  let cur = first, amt = dmg;
  for (let j = 0; j <= ZAP_JUMPS && cur; j++) {
    hit.add(cur.id); pts.push([r1(cur.x), r1(cur.y)]);
    const from = { x: cur.x, y: cur.y };
    hurtEnemy(cur, amt, p, 40, Math.atan2(cur.y - pts[pts.length - 2][1], cur.x - pts[pts.length - 2][0]), false);
    if (cur.alive && !resists(cur)) { cur.stun = Math.max(cur.stun || 0, ZAP_STUN); cur.wind = 0; cur.charge = null; } // shocked: interrupts what it was doing
    amt *= 0.8;
    let nx = null, nd = 1e9;
    for (const e of game.enemies) {
      if (!e.alive || hit.has(e.id)) continue;
      const d = Math.hypot(e.x - from.x, e.y - from.y) - ETYPES[e.type].r;
      if (d <= ZAP_JUMP && d < nd && los(from.x, from.y, e.x, e.y)) { nx = e; nd = d; }
    }
    cur = nx;
  }
  ev({ k: 'zap', pts });
  return true;
}
// Set an enemy alight (or keep it burning: the longer time and the stronger burn win). Ice puts fires out.
function ignite(e, dmg, time, owner) {
  if (!e.alive || e.frozen > 0) return;
  if (!e.burn) e.burn = { t: time, tk: BURN_TICK, dmg, owner };
  else { e.burn.t = Math.max(e.burn.t, time); if (dmg >= e.burn.dmg) { e.burn.dmg = dmg; e.burn.owner = owner; } }
}
// A fireball bursts: damage that falls off with distance, then everything in the blast burns
function explodeFire(b, x, y) {
  ev({ k: 'blast', x: r1(x), y: r1(y), r: FIRE_R });
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y), T = ETYPES[e.type];
    if (d > FIRE_R + T.r) continue;
    const ang = Math.atan2(e.y - y, e.x - x), dm = b.dmg * (1 - 0.4 * Math.min(1, d / (FIRE_R + T.r)));
    hurtEnemy(e, dm, b.owner, 90, ang, false);
    ignite(e, b.burn, BURN_TIME, b.owner);
  }
}

function fireArrow(p, a, dmg, bolt) {
  let x = p.x + Math.cos(a) * 12, y = p.y + Math.sin(a) * 12;
  if (wallAt(x, y)) { x = p.x; y = p.y; }
  game.arrows.push({ x, y, a, owner: p, dmg, life: ARROW_LIFE, bolt: !!bolt });
}

function updateArrows() {
  const steps = 4;
  const remaining = [];
  for (const b of game.arrows) {
    const stepLen = ((b.spd || ARROW_SPEED) * DT) / steps;
    b.life -= DT;
    if (b.life <= 0) { if (b.fire) explodeFire(b, b.x, b.y); continue; } // a fireball that runs out of range still bursts
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      const px = b.x, py = b.y;
      b.x += Math.cos(b.a) * stepLen;
      b.y += Math.sin(b.a) * stepLen;
      if (wallAt(b.x, b.y)) { if (b.fire) explodeFire(b, px, py); dead = true; break; }
      for (const e of game.enemies) {
        if (!e.alive || Math.hypot(e.x - b.x, e.y - b.y) > ETYPES[e.type].r + (b.fire ? 6 : 3)) continue;
        if (b.fire) { explodeFire(b, b.x, b.y); dead = true; break; }
        hurtEnemy(e, b.dmg, b.owner, 60, b.a, !!b.crit);
        if (e.alive && b.owner.cls === 3 && !b.bolt && !b.kind) lodge(e, b.owner); // a Ranger's arrow stays stuck in what it hit
        if (e.alive && b.ice) { // icicles chill: a few hits freeze the target
          e.cold = (e.cold || 0) + 1; e.coldT = 3;
          if (e.cold >= CHILL_HITS) { e.cold = 0; e.frozen = resists(e) ? 0.6 : 1.2; e.burn = null; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 16, c: '#9be9ff' }); }
        }
        if (b.bolt) { // arcane bolts burst on impact, hurting everything close to the target
          for (const o of game.enemies) if (o !== e && o.alive && Math.hypot(o.x - e.x, o.y - e.y) <= BOLT_SPLASH + ETYPES[o.type].r) hurtEnemy(o, b.dmg * 0.55, b.owner, 40, Math.atan2(o.y - e.y, o.x - e.x), false);
          ev({ k: 'burst', x: r1(b.x), y: r1(b.y), r: BOLT_SPLASH });
        }
        dead = true;
        break;
      }
      if (!dead && b.holy) { // the holy bolt heals the first hurt ally it touches
        for (const q of players.values()) {
          if (q === b.owner || q.state !== 0 || q.hp >= maxHp(q) || Math.hypot(q.x - b.x, q.y - b.y) > PLAYER_R + 8) continue;
          const add = Math.min(maxHp(q) - q.hp, b.heal); q.hp += add; b.owner.stat.healed += add;
          ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: add, t: 2 }); ev({ k: 'ring', x: r1(q.x), y: r1(q.y), r: 18, c: '#7dffa0' });
          dead = true; break;
        }
      }
      if (dead || !FRIENDLY_FIRE || b.holy) continue;
      for (const q of players.values()) { // friendly fire (only when enabled): arrows can hit allies
        if (q === b.owner || q.state !== 0 || Math.hypot(q.x - b.x, q.y - b.y) > PLAYER_R + 3) continue;
        const before = q.hp;
        damagePlayer(q, b.dmg * FF_MULT, b.x - Math.cos(b.a) * 10, b.y - Math.sin(b.a) * 10, true);
        if (q.hp < before) b.owner.ffHits++;
        dead = true;
        break;
      }
    }
    if (!dead) remaining.push(b);
  }
  game.arrows = remaining;
}

// ---------- bombs ----------
function placeBomb(p) {
  p.bombCd = 0.4;
  if (p.bombs <= 0 || game.bombs.filter((b) => b.owner === p).length >= BOMB_MAX_LIVE) return;
  if (game.bombs.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 10)) return;
  p.bombs--; p.stealth = 0; p.stat.bombs++; // bombs are loud
  game.bombs.push({ x: p.x, y: p.y, owner: p, fuse: hasRelic(p, 'fuse') ? 0.9 : BOMB_FUSE });
}

function blastReaches(bx, by, tx, ty) { // is there a clear line from the bomb to this tile (walls stop the blast, rocks don't)
  const dx = (tx + 0.5) * TILE - bx, dy = (ty + 0.5) * TILE - by, n = Math.ceil(Math.hypot(dx, dy) / 6);
  for (let i = 1; i < n; i++) {
    const sx = Math.floor((bx + (dx * i) / n) / TILE), sy = Math.floor((by + (dy * i) / n) / TILE);
    if (sx === tx && sy === ty) return true;
    if (isOpaque(sx, sy)) return false;
  }
  return true;
}

function rockLoot(tx, ty) {
  const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, r = Math.random();
  if (r < 0.16) game.loot.push({ kind: 0, x, y, v: rr(3, 7) * game.depth });
  else if (r < 0.26) game.loot.push({ kind: 2, x, y, v: 1 });
  else if (r < 0.32) game.loot.push({ kind: 1, x, y, v: 35 });
}

function explodeBomb(b) {
  const o = b.owner, dmg = BOMB_DMG * pdm(o) * (hasRelic(o, 'fuse') ? 2 : 1);
  ev({ k: 'boom', x: r1(b.x), y: r1(b.y) });
  for (const e of game.enemies) {
    if (!e.alive || Math.hypot(e.x - b.x, e.y - b.y) > BOMB_R + ETYPES[e.type].r || !los(b.x, b.y, e.x, e.y)) continue;
    hurtEnemy(e, dmg, o, 260, Math.atan2(e.y - b.y, e.x - b.x), false);
  }
  if (FRIENDLY_FIRE) {
    for (const q of players.values()) {
      if (q.state !== 0 || Math.hypot(q.x - b.x, q.y - b.y) > BOMB_R + PLAYER_R || !los(b.x, b.y, q.x, q.y)) continue;
      const before = q.hp;
      damagePlayer(q, BOMB_DMG * FF_MULT, b.x, b.y, true);
      if (q.hp < before && q !== o) o.ffHits++;
    }
  }
  for (const other of game.bombs) if (Math.hypot(other.x - b.x, other.y - b.y) < BOMB_R) other.fuse = Math.min(other.fuse, 0.15); // chain reaction
  const changes = [], opened = [], stash = [];
  const bx = Math.floor(b.x / TILE), by = Math.floor(b.y / TILE), n = Math.ceil(BOMB_R / TILE) + 1;
  for (let ty = by - n; ty <= by + n; ty++) {
    for (let tx = bx - n; tx <= bx + n; tx++) {
      const v = game.grid[ty * game.W + tx];
      if (v !== 2 && v !== 3) continue;
      if (Math.hypot((tx + 0.5) * TILE - b.x, (ty + 0.5) * TILE - b.y) > BOMB_R + 6 || !blastReaches(b.x, b.y, tx, ty)) continue;
      breakTile(tx, ty, changes, opened, stash);
    }
  }
  finishBreak(changes, opened, o, 'blew open', stash);
}

// Turn a rock (2) or cracked wall (3) into floor. A cracked wall is either a secret room's door (pushed to `opened`) or a stash wall (pushed to `stash`).
function breakTile(tx, ty, changes, opened, stash) {
  const { W, H, grid } = game;
  if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1) return false;
  const i = ty * W + tx, v = grid[i];
  if (v !== 2 && v !== 3) return false;
  grid[i] = 0; changes.push([tx, ty, 0]);
  if (v === 2) rockLoot(tx, ty);
  else { const sec = game.secrets.find((q) => q.door[0] === tx && q.door[1] === ty); if (sec) opened.push(sec); else stash.push([tx, ty]); }
  return true;
}
function finishBreak(changes, opened, who, verb, stash) {
  for (const sec of opened) {
    sec.open = true;
    for (let y = sec.y; y < sec.y + sec.h; y++) for (let x = sec.x; x < sec.x + sec.w; x++) changes.push([x, y, 0]);
    ev({ k: 'banner', text: 'A secret room!' });
    ev({ k: 'msg', text: `${who.name} ${verb} a secret room!` });
  }
  if (changes.length) broadcastAll({ t: 'tiles', c: changes, sr: opened.map((sec) => [sec.x, sec.y, sec.w, sec.h]) });
  for (const [tx, ty] of stash) crackReward(tx, ty, who);
}

// What a stash wall hides: gold, bombs, health, a free shop upgrade, or an ambush.
function crackReward(tx, ty, who) {
  const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, d = game.depth; let r = Math.random();
  const at = (kind, v) => game.loot.push({ kind, x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 16, v });
  let what;
  if (r >= 0.64 && r < 0.82 && game.shrines.length) r = Math.random() * 0.64; // one shrine a floor is plenty: this one becomes an ordinary reward
  if (r < 0.2) { for (let i = 3 + rnd(3); i > 0; i--) at(0, rr(6, 12) * d); what = 'a stash of gold'; }
  else if (r < 0.34) { for (let i = 1 + rnd(2); i > 0; i--) at(2, 1); what = 'some bombs'; }
  else if (r < 0.5) { at(4, 1); what = 'a health potion'; }
  else if (r < 0.64) { at(3, -1); what = 'a free upgrade'; }
  else if (r < 0.82) { // a stone shrine: the niche is sealed with unbreakable stone (tile 4) and becomes something you can pray at
    game.grid[ty * game.W + tx] = 4; game.shrines.push({ tx, ty, x, y });
    broadcastAll({ t: 'tiles', c: [[tx, ty, 4]] });
    ev({ k: 'banner', text: 'A Stone Shrine!' });
    ev({ k: 'msg', text: `${who.name} uncovered a Stone Shrine! It holds the party's bank and sells things the shopkeeper does not.` });
    for (const q of players.values()) send(q.client, shrineMsg(q));
    return;
  } else { // ambush: monsters were sealed in the wall, with a little gold as bait
    const spots = [[x, y]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (game.grid[(ty + dy) * game.W + tx + dx] === 0) spots.push([x + dx * TILE * 0.6, y + dy * TILE * 0.6]);
    for (let i = 2 + (Math.max(1, players.size) >> 1) + (d >= 4 ? 1 : 0); i > 0; i--) {
      const s = spots[i % spots.length], e = makeEnemy(pickType(d), s[0] + (Math.random() - 0.5) * 8, s[1] + (Math.random() - 0.5) * 8, Math.max(1, players.size));
      e.awake = true; game.enemies.push(e);
    }
    at(0, rr(8, 14) * d);
    ev({ k: 'banner', text: 'Ambush!' });
    ev({ k: 'msg', text: `${who.name} crumbled a cracked wall. Something was waiting inside!` });
    return;
  }
  ev({ k: 'msg', text: `${who.name} crumbled a cracked wall and found ${what}!` });
}

function updateBombs() {
  if (!game.bombs.length) return;
  const live = [], blown = [];
  for (const b of game.bombs) { b.fuse -= DT; (b.fuse <= 0 ? blown : live).push(b); }
  game.bombs = live;
  for (const b of blown) explodeBomb(b);
}

// ---------- relic drops and pickup ----------
// A relic pedestal is loot of kind 3 whose v is an index into RELICS (or -1: nothing new is left, so it gives a free shop upgrade).
function relicPool(withLocked) { // locked relics (the shopkeeper's stash) never come from ordinary drops
  const taken = new Set();
  for (const q of players.values()) for (const r of q.relics) taken.add(r);
  for (const l of game.loot) if (l.kind === 3 && RELICS[l.v]) taken.add(RELICS[l.v].id);
  return RELICS.map((r, i) => (taken.has(r.id) || (r.locked && !withLocked) ? -1 : i)).filter((i) => i >= 0);
}
function placeRelic(x, y, v) {
  let px = x, py = y;
  if (circleHitsWall(px, py, 8)) { // never leave one inside a wall or rock
    outer: for (const rad of [14, 26, 40]) for (let k = 0; k < 8; k++) {
      const tx = x + Math.cos(k * 0.785) * rad, ty = y + Math.sin(k * 0.785) * rad;
      if (!circleHitsWall(tx, ty, 8)) { px = tx; py = ty; break outer; }
    }
  }
  game.loot.push({ kind: 3, x: px, y: py, v });
}
function dropRelic(x, y) { // returns true if a real relic was placed
  const pool = relicPool();
  placeRelic(x, y, pool.length ? pool[rnd(pool.length)] : -1);
  return pool.length > 0;
}
function dropLockedRelic(x, y, id) { // a specific relic, if nobody has it yet; returns its name or null
  const i = RELICS.findIndex((r) => r.id === id);
  if (i < 0 || !relicPool(true).includes(i)) return null;
  placeRelic(x, y, i);
  return RELICS[i].name;
}
const lockedLeft = () => RELICS.filter((r) => r.locked && relicPool(true).includes(RELICS.indexOf(r))).map((r) => r.id); // still up for grabs from the shopkeeper
function grantUpgrade(p) { // fallback when every relic is already owned
  const opts = SHOP_ITEMS.filter((i) => i.max && p.up[i.id] < i.max);
  if (!opts.length) { const g = 40 * game.depth; p.gold += g; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+${g} gold`, col: '#ffd34d' }); return; }
  const it = opts[rnd(opts.length)];
  p.up[it.id]++;
  if (it.id === 'hp') p.hp = Math.min(maxHp(p), p.hp + 20);
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `${it.name} +1`, col: '#d9a8ff' });
  ev({ k: 'msg', text: `${p.name} found an upgrade: ${it.name} +1!` });
  send(p.client, shopMsg(p));
}
function grantRelic(p, idx) {
  const R = RELICS[idx];
  if (!R || hasRelic(p, R.id)) return grantUpgrade(p);
  p.relics.push(R.id);
  if (R.id === 'mushroom') p.hp = Math.min(maxHp(p), p.hp + 20);
  if (R.id === 'bag') p.bombs = Math.min(bombCap(p), p.bombs + 2);
  if (R.id === 'cannon') p.hp = Math.min(p.hp, maxHp(p));
  if (R.id === 'hourglass') p.abcd = Math.min(p.abcd, abMax(p));
  if (R.id === 'mantle') p.mantle = true;
  if (R.id === 'compass') compassReveal(p);
  ev({ k: 'relic', pid: p.id, name: p.name, rid: R.id, rn: R.name, rd: R.desc, col: R.col });
  ev({ k: 'msg', text: `${p.name} found ${R.name}: ${R.desc}` });
  sendChecks(p);
  sendRoster();
}

function thorns(p, e) { // Spiked Collar: whoever hurt you in melee takes some of it back
  if (e.alive && hasRelic(p, 'thorns')) hurtEnemy(e, e.dmg * 0.6, p, 60, Math.atan2(e.y - p.y, e.x - p.x), false);
}
function enemyStrike(e) {
  const T = ETYPES[e.type];
  ev({ k: 'estrike', x: r1(e.x), y: r1(e.y), r: T.reach });
  for (const p of players.values()) {
    if (p.state !== 0) continue;
    if (Math.hypot(p.x - e.x, p.y - e.y) <= T.reach + 4) { const before = p.hp; damagePlayer(p, e.dmg, e.x, e.y, false); if (p.hp < before) thorns(p, e); }
  }
}
// What an enemy does when its wind-up ends (melee types just strike)
function enemyAct(e) {
  const T = ETYPES[e.type], cs = Math.cos(e.a), sn = Math.sin(e.a);
  if (T.shot) {
    let x = e.x + cs * 12, y = e.y + sn * 12; if (wallAt(x, y)) { x = e.x; y = e.y; }
    game.eshots.push({ x, y, a: e.a, spd: T.shot.spd, dmg: e.dmg, life: T.shot.life, r: T.shot.r, kind: T.shot.kind });
  } else if (T.charge) {
    e.charge = { dx: cs, dy: sn, t: T.charge.time, spd: T.charge.spd * (e.rage ? 1.15 : 1), sw: T.charge.sw };
  } else if (T.summon) {
    const alive = game.enemies.filter((o) => o.alive && o.owner === e.id).length;
    for (let i = 0, made = 0; i < 12 && made < T.summon && alive + made < SUMMON_CAP; i++) {
      const a = Math.random() * 6.283, sx = e.x + Math.cos(a) * 26, sy = e.y + Math.sin(a) * 26;
      if (circleHitsWall(sx, sy, 10)) continue;
      const m = makeEnemy(1, sx, sy, Math.max(1, players.size)); m.summoned = true; m.owner = e.id; m.awake = true; m.hp = m.maxhp = Math.round(m.hp * 0.55);
      game.enemies.push(m); made++;
      ev({ k: 'ring', x: r1(sx), y: r1(sy), r: 16, c: '#b070ff' });
    }
    ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 34, c: '#b070ff' });
  } else if (T.boom) {
    enemyStrike(e);
    ev({ k: 'blast', x: r1(e.x), y: r1(e.y), r: T.reach });
    if (e.alive) { e.alive = false; e.hp = 0; } // spent (no kill credit, no drops)
  } else {
    enemyStrike(e);
    if (e.type === SHOPKEEPER) { e.combo = ((e.combo || 0) + 1) % 2; if (e.combo) e.cdOv = 0.18; } // two quick cleaver swings, then a breather
  }
}

// ---------- enemy projectiles (archer arrows, cultist orbs) ----------
function updateEShots() {
  if (!game.eshots.length) return;
  const keep = [];
  for (const s of game.eshots) {
    s.life -= DT;
    if (s.life <= 0) continue;
    let dead = false;
    const steps = 3, sl = (s.spd * DT) / steps, cs = Math.cos(s.a), sn = Math.sin(s.a);
    for (let i = 0; i < steps && !dead; i++) {
      s.x += cs * sl; s.y += sn * sl;
      if (wallAt(s.x, s.y)) { dead = true; break; }
      for (const p of players.values()) {
        if (p.state !== 0 || Math.hypot(p.x - s.x, p.y - s.y) > PLAYER_R + s.r) continue;
        damagePlayer(p, s.dmg, s.x - cs * 10, s.y - sn * 10, false); dead = true; break;
      }
    }
    if (!dead) keep.push(s);
  }
  game.eshots = keep;
}

// ---------- simulation ----------
function updatePlayers() {
  for (const p of players.values()) {
    p.cd = Math.max(0, p.cd - DT); p.abcd = Math.max(0, p.abcd - DT); p.cd2 = Math.max(0, (p.cd2 || 0) - DT);
    p.hurt = Math.max(0, p.hurt - DT); p.invuln = Math.max(0, p.invuln - DT); p.bombCd = Math.max(0, p.bombCd - DT);
    p.stealth = Math.max(0, p.stealth - DT);
    p.calm = (p.calm || 0) + DT;
    if (hasRelic(p, 'ring') && p.state === 0 && p.calm >= 4 && p.hp < maxHp(p)) { // Ring of Regeneration
      p.regen = (p.regen || 0) + DT;
      if (p.regen >= 1) { p.regen -= 1; p.hp = Math.min(maxHp(p), p.hp + 1); ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: 1, t: 2 }); }
    } else p.regen = 0;
    if (M().regen && p.state === 0 && p.hp < maxHp(p)) { // Hallowed
      p.hreg = (p.hreg || 0) + DT;
      if (p.hreg >= 2) { p.hreg -= 2; const add = Math.min(maxHp(p) - p.hp, Math.max(1, Math.round(maxHp(p) * 0.01))); p.hp += add; ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 }); }
    }
    for (const k in p.ckCd) if (p.ckCd[k] > 0) p.ckCd[k] -= DT;
    const wantBomb = p.wantBomb; p.wantBomb = false;
    if (p.state !== 0) { p.dash = null; p.lunge = null; p.qte = null; p.flame = null; continue; }
    const c = CLASSES[p.cls];
    if (Math.abs(p.kbx) > 1 || Math.abs(p.kby) > 1) { moveCircle(p, p.kbx * DT, p.kby * DT, PLAYER_R); p.kbx *= 0.8; p.kby *= 0.8; }
    if (p.lunge) {
      const L = p.lunge;
      const da = angDiff(p.input.a, L.a); L.a += Math.max(-LUNGE_TURN * DT, Math.min(LUNGE_TURN * DT, da)); // steer toward where you are aiming
      L.dx = Math.cos(L.a); L.dy = Math.sin(L.a);
      const step = Math.min(L.left, LUNGE_SPD * DT), bx = p.x, by = p.y;
      moveCircle(p, L.dx * step, L.dy * step, PLAYER_R);
      const moved = Math.hypot(p.x - bx, p.y - by);
      p.invuln = Math.max(p.invuln, 0.12); // the charge can't be interrupted
      for (const e of game.enemies) { // pierce: every enemy touched is hit once, and each one extends the charge
        if (!e.alive || L.hit.has(e.id) || Math.hypot(e.x - p.x, e.y - p.y) > ETYPES[e.type].r + PLAYER_R + 8) continue;
        L.hit.add(e.id);
        hurtEnemy(e, L.dmg, p, 150, Math.atan2(L.dy, L.dx), false);
        L.left = Math.min(L.left + LUNGE_PER_HIT, LUNGE_MAX - L.dist);
      }
      L.dist += moved; L.left -= moved;
      ev({ k: 'trail', x: r1(p.x), y: r1(p.y), a: r2(L.a) });
      if (L.left <= 0.5 || moved < step * 0.4) p.lunge = null; // out of reach, or stopped by a wall
    } else if (p.dash) {
      moveCircle(p, p.dash.dx * p.dash.spd * DT, p.dash.dy * p.dash.spd * DT, PLAYER_R);
      p.dash.t -= DT;
      if (p.dash.t <= 0) {
        const vanish = p.dash.vanish; p.dash = null;
        if (vanish) rollCheck(p, CHECKS.find((x) => x.id === 'stealth'), CHECK_RUN.stealth, true); // Shadowstep: slip out of sight, if the dice allow
      }
    } else {
      const { mx, my } = p.input, len = Math.hypot(mx, my);
      const sp = c.spd * (1 + 0.06 * p.up.spd) * (hasRelic(p, 'mushroom') ? 1.08 : 1) * (hasRelic(p, 'boots') ? 1.18 : 1) * (adrenaline(p) ? 1.15 : 1) * (p.qte ? 0.55 : 1) * (p.flame ? 0.6 : 1) * (p.inMire ? HZ.mire.slow : 1); // praying and flame-throwing slow you
      if (len > 0) moveCircle(p, (mx / len) * sp * DT, (my / len) * sp * DT, PLAYER_R);
    }
    p.a = p.lunge ? p.lunge.a : p.input.a;
    if (p.qte) { p.qte.t += DT; if (p.qte.t >= QTE_DUR) finishPrayer(p, 'fizzle'); } // too late
    if (p.flame) { p.flame.t -= DT; p.flame.tk -= DT; if (p.flame.tk <= 0) { p.flame.tk += 0.1; flameTick(p); } if (p.flame.t <= 0) p.flame = null; }
    if (p.input.f && p.cd <= 0 && !p.qte && !p.flame) basicAttack(p); // no swinging while you pray or breathe fire
    if ((p.input.ab || p.abTap) && p.abcd <= 0) useAbility(p);
    p.abTap = 0;
    if ((p.input.s || p.sTap) && p.cd2 <= 0 && !p.qte && !p.flame) secondaryAttack(p);
    p.sTap = 0;
    if (wantBomb && p.bombCd <= 0) placeBomb(p);
  }
  // downed players: bleed out unless someone is reviving them
  for (const d of players.values()) {
    if (d.state !== 1) continue;
    let helper = false;
    for (const q of players.values()) if (q.state === 0 && Math.hypot(q.x - d.x, q.y - d.y) < 30) { helper = true; break; }
    if (helper) {
      d.rev += DT / 3;
      if (d.rev >= 1) {
        d.state = 0; d.hp = Math.round(maxHp(d) * 0.4); d.invuln = 1.5; d.rev = 0; d.revived++;
        ev({ k: 'msg', text: `${d.name} is back on their feet!` });
      }
    } else {
      d.rev = Math.max(0, d.rev - DT / 6);
      d.downT -= DT;
      if (d.downT <= 0) { d.state = 2; d.hp = 0; ev({ k: 'msg', text: `${d.name} bled out (returns next floor)` }); }
    }
  }
}

// ---------- boss brains ----------
// Floor bosses and the shopkeeper run a small state machine on top of the normal enemy AI. A brain's think() may start a "special" (e.sp: which one and
// how long its wind-up is). While one is running the boss stands its ground; end() fires it. Ground attacks are telegraphed with game.tele circles that
// hurt whoever is inside when they land. When think() returns false the boss simply does its usual thing (walks up, swings, shoots).
const rageNow = (e) => e.hp < e.maxhp * 0.5;
function addTele(x, y, r, t, dmg, col, o) { game.tele.push(Object.assign({ x, y, r, t, max: t, dmg, col: col || 0 }, o || {})); }
function updateTele() {
  if (!game.tele.length) return;
  const keep = [];
  for (const q of game.tele) {
    q.t -= DT;
    if (q.t > 0) { keep.push(q); continue; }
    if (q.line) continue; // a lane marker only: the attack itself does the damage
    ev({ k: 'blast', x: r1(q.x), y: r1(q.y), r: q.r });
    for (const p of players.values()) {
      if (p.state !== 0 || Math.hypot(p.x - q.x, p.y - q.y) > q.r + PLAYER_R * 0.5) continue;
      damagePlayer(p, q.dmg, q.x, q.y, false);
    }
    if (q.cb) q.cb(q);
  }
  game.tele = keep;
}
function startSp(e, k, t, o) { e.sp = Object.assign({ k, t, tot: t }, o || {}); }
const say = (e, txt, col) => ev({ k: 'pick', x: r1(e.x), y: r1(e.y - ETYPES[e.type].r - 18), txt, col: col || '#ff9f43' });
const minionsOf = (e) => game.enemies.filter((o) => o.alive && o.owner === e.id).length;
function spawnMinions(e, type, n, hpMul, col) { // raised helpers: they crumble with their master and give no kills, gold, xp or drops
  const np = Math.max(1, players.size);
  for (let i = 0, made = 0; i < 16 && made < n; i++) {
    const a = Math.random() * 6.283, d = ETYPES[e.type].r + 14 + Math.random() * 14, sx = e.x + Math.cos(a) * d, sy = e.y + Math.sin(a) * d;
    if (circleHitsWall(sx, sy, 10)) continue;
    const m = makeEnemy(type, sx, sy, np); m.summoned = true; m.owner = e.id; m.awake = true; m.hp = m.maxhp = Math.max(1, Math.round(m.hp * hpMul));
    game.enemies.push(m); made++;
    ev({ k: 'ring', x: r1(sx), y: r1(sy), r: 16, c: col || '#b070ff' });
  }
}
function shoot(e, a, spd, life, r, dmg, kind) {
  let x = e.x + Math.cos(a) * 12, y = e.y + Math.sin(a) * 12; if (wallAt(x, y)) { x = e.x; y = e.y; }
  game.eshots.push({ x, y, a, spd, dmg, life, r, kind });
}
function fanShots(e, n, spread, spd, life, r, dmg, kind) { // n shots fanned across +/- spread radians around where the boss is facing
  for (let i = 0; i < n; i++) shoot(e, e.a + (n > 1 ? (i / (n - 1) - 0.5) * 2 * spread : 0), spd, life, r, dmg, kind);
}
function ringShots(e, n, off, spd, life, r, dmg, kind) { for (let i = 0; i < n; i++) shoot(e, off + (i / n) * 6.283, spd, life, r, dmg, kind); }
const alivePl = () => [...players.values()].filter((p) => p.state === 0);

const BRAINS = {
  // The Warden: a mace brute that stomps the ground around itself, and calls guards when it is half dead.
  warden: {
    cd: [6, 4.2],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Warden roars!', '#ff6b6b'); spawnMinions(e, 1, 2, 0.8, '#ff6b6b'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || d > 2.6 * TILE) return false; // only when someone is actually inside the blast
      startSp(e, 'slam', 0.9); addTele(e.x, e.y, e.rage ? 104 : 86, 0.9, e.dmg * 1.1, 0);
      return true;
    },
  },
  // The Slime King: leaps onto where you stand (and spawns slimes when he lands), spits fans of goo, and splits into slimes at two-thirds and one-third health.
  king: {
    cd: [4, 2.7],
    phase(e) {
      const f = e.hp / e.maxhp;
      if (!e.rage && f < 0.5) { e.rage = true; say(e, 'The Slime King swells!', '#8be36a'); }
      const want = f < 0.33 ? 2 : f < 0.66 ? 1 : 0;
      if ((e.splits || 0) < want) {
        e.splits = (e.splits || 0) + 1; say(e, 'It splits!', '#8be36a');
        spawnMinions(e, 0, 3, 0.6, '#8be36a'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 44, c: '#8be36a' });
      }
    },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      if (d > 2 * TILE && Math.random() < 0.55 && !circleHitsWall(tgt.x, tgt.y, ETYPES[e.type].r)) {
        const x = tgt.x, y = tgt.y; startSp(e, 'leap', 1.0, { x, y });
        addTele(x, y, e.rage ? 96 : 78, 1.0, e.dmg * 1.3, 1, { cb: () => {
          if (!e.alive) return;
          if (!circleHitsWall(x, y, ETYPES[e.type].r)) { e.x = x; e.y = y; }
          if (minionsOf(e) < 6) spawnMinions(e, 0, 2, 0.5, '#8be36a');
        } });
        return true;
      }
      if (d > 3 * TILE) { startSp(e, 'spit', 0.7); return true; }
      return false;
    },
    end(e, sp) { if (sp.k === 'spit') fanShots(e, e.rage ? 7 : 5, 0.55, 125, 3.2, 6, e.dmg * 0.55, 3); },
  },
  // Gorehorn: charges across the room (wall = stunned and open to attack), and stomps when you get too close. Enraged, it charges faster and more often.
  bull: {
    cd: [6, 4],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; e.cdm = 0.6; say(e, 'Gorehorn is enraged!', '#ff6b6b'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || d > 2.8 * TILE) return false;
      startSp(e, 'stomp', 0.8); addTele(e.x, e.y, e.rage ? 118 : 96, 0.8, e.dmg * 1.1, 0);
      return true;
    },
  },
  // The Lich: stays at range with single bolts, and mixes in rings of slow orbs, aimed volleys, raising skeletons, and blinking away when you get close.
  lich: {
    cd: [4.2, 2.6],
    phase(e) {
      e.blinkCd = Math.max(0, (e.blinkCd || 0) - DT);
      if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Lich blazes with power!', '#c05bff'); }
    },
    think(e, tgt, d) {
      if (e.blinkCd <= 0 && d < 3.2 * TILE) { startSp(e, 'blink', 0.45); e.blinkCd = 7; ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 30, c: '#c05bff' }); return true; }
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['ring', 'ring', 'volley', 'volley']; if (minionsOf(e) < 2) opts.push('raise');
      const k = opts[rnd(opts.length)];
      startSp(e, k, k === 'ring' ? 0.85 : k === 'volley' ? 0.65 : 1.1, k === 'ring' ? { off: Math.random() * 6.283 } : {});
      return true;
    },
    end(e, sp, tgt) {
      if (sp.k === 'blink') {
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * 6.283, d = (5 + Math.random() * 2.5) * TILE, x = tgt.x + Math.cos(a) * d, y = tgt.y + Math.sin(a) * d;
          if (circleHitsWall(x, y, 12) || !los(x, y, tgt.x, tgt.y)) continue;
          e.x = x; e.y = y; ev({ k: 'ring', x: r1(x), y: r1(y), r: 30, c: '#c05bff' }); break;
        }
        return 0.5;
      }
      if (sp.k === 'ring') {
        const n = e.rage ? 14 : 11;
        ringShots(e, n, sp.off, 125, 3.4, 6, e.dmg * 0.75, 1);
        ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 26, c: '#c05bff' });
        if (e.rage && !sp.again) startSp(e, 'ring', 0.55, { again: true, off: sp.off + 3.1416 / n });
      } else if (sp.k === 'volley') fanShots(e, e.rage ? 5 : 3, 0.3, 250, 1.6, 4, e.dmg * 0.85, 4);
      else if (sp.k === 'raise') spawnMinions(e, 1, Math.min(2, 3 - minionsOf(e)), 0.5, '#b070ff');
    },
  },
  // The Bog Hag (the Mire): keeps her distance and rains poison on every player's feet, spits fans of goo, calls slimes, and blasts a stench ring when you get close.
  hag: {
    cd: [4.4, 2.9],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Hag cackles!', '#8be36a'); spawnMinions(e, 0, 2, 0.6, '#8be36a'); } },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      if (d < 2.6 * TILE) { startSp(e, 'stench', 0.75); addTele(e.x, e.y, e.rage ? 96 : 80, 0.75, e.dmg * 1.2, 1); return true; }
      const opts = ['brew', 'brew', 'spit']; if (minionsOf(e) < 2) opts.push('slimes');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'brew' ? 1.0 : k === 'spit' ? 0.7 : 0.9); return true;
    },
    end(e, sp, tgt) {
      if (sp.k === 'brew') { // a bubbling pool under every player (plus a stray one when she is angry)
        const targets = alivePl().map((p) => [p.x, p.y]); if (e.rage) targets.push([tgt.x + (Math.random() - 0.5) * 140, tgt.y + (Math.random() - 0.5) * 140]);
        for (const [x, y] of targets.slice(0, 6)) if (!circleHitsWall(x, y, 6)) addTele(x, y, e.rage ? 70 : 62, 0.95, e.dmg * 1.1, 1);
      } else if (sp.k === 'spit') fanShots(e, e.rage ? 7 : 5, 0.5, 150, 2.4, 5, e.dmg * 0.55, 3);
      else if (sp.k === 'slimes') spawnMinions(e, 0, Math.min(2, 4 - minionsOf(e)), 0.6, '#8be36a');
    },
  },
  // The Forgemaster (the Forge): a hammer slam up close, a line of eruptions marching across the floor at range, and in his rage a molten rain on everyone.
  smith: {
    cd: [5, 3.4],
    phase(e) { if (!e.rage && rageNow(e)) { e.rage = true; e.cdm = 0.8; say(e, 'The forge roars!', '#ff9f43'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 60, c: '#ff9f43' }); } },
    think(e, tgt, d) {
      if (e.spcd > 0) return false;
      if (d < 2.7 * TILE) { startSp(e, 'hammer', 0.9); addTele(e.x, e.y, e.rage ? 118 : 98, 0.9, e.dmg * 1.15, 2); return true; }
      if (!los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['erupt', 'erupt']; if (e.rage) opts.push('rain');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'erupt' ? 0.75 : 1.0, { a: Math.atan2(tgt.y - e.y, tgt.x - e.x) }); return true;
    },
    end(e, sp) {
      if (sp.k === 'erupt') { // a row of fire pillars from his feet toward where you stood, each going off a beat after the last
        for (const off of e.rage ? [-0.32, 0.32] : [0]) for (let i = 1; i <= 6; i++) {
          const x = e.x + Math.cos(sp.a + off) * i * 56, y = e.y + Math.sin(sp.a + off) * i * 56;
          if (circleHitsWall(x, y, 8)) break; addTele(x, y, 42, 0.45 + i * 0.17, e.dmg * 0.9, 2);
        }
      } else if (sp.k === 'rain') for (const p of alivePl()) addTele(p.x, p.y, 58, 1.0, e.dmg * 1.0, 2);
    },
  },
  // The Bone Colossus (the Ossuary): a slow giant that stomps, throws rings of bone from its ribs, raises skeletons, and bursts apart at half health.
  colossus: {
    cd: [5.5, 3.8],
    phase(e) {
      if (!e.rage && rageNow(e)) { e.rage = true; say(e, 'The Colossus bursts apart!', '#e8e4d0'); ringShots(e, 18, Math.random() * 6.283, 130, 3.0, 6, e.dmg * 0.5, 0); spawnMinions(e, 1, 3, 0.6, '#e8e4d0'); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 70, c: '#e8e4d0' }); }
    },
    think(e, tgt, d) {
      if (e.spcd > 0) return false;
      if (d < 2.9 * TILE) { startSp(e, 'stomp', 0.95); addTele(e.x, e.y, e.rage ? 124 : 104, 0.95, e.dmg * 1.1, 0); return true; }
      if (!los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['ribs', 'ribs']; if (minionsOf(e) < 3) opts.push('raise');
      const k = opts[rnd(opts.length)]; startSp(e, k, k === 'ribs' ? 0.9 : 1.1, k === 'ribs' ? { off: Math.random() * 6.283 } : {}); return true;
    },
    end(e, sp) {
      if (sp.k === 'ribs') { const n = e.rage ? 16 : 12; ringShots(e, n, sp.off, 120, 3.2, 6, e.dmg * 0.5, 0); ev({ k: 'ring', x: r1(e.x), y: r1(e.y), r: 32, c: '#e8e4d0' }); if (e.rage && !sp.again) startSp(e, 'ribs', 0.6, { again: true, off: sp.off + 3.1416 / n }); }
      else if (sp.k === 'raise') spawnMinions(e, 1, Math.min(3, 5 - minionsOf(e)), 0.5, '#e8e4d0');
    },
  },
  // The shopkeeper, when it comes to blows: a two-swing cleaver combo, fans of coins, price-tag bombs dropped around you, a rush, hired muscle, and a rage at half health.
  shop: {
    cd: [3.4, 2.2],
    phase(e) {
      const f = e.hp / e.maxhp;
      if (!e.rage && f < 0.5) { e.rage = true; e.cdm = 0.75; e.spdm = 1.12; say(e, 'No refunds!', '#ff6b6b'); }
      const want = f < 0.2 ? 2 : f < 0.5 ? 1 : 0;
      if ((e.guards || 0) < want && !e.sp) { e.guards = (e.guards || 0) + 1; startSp(e, 'security', 1.0); say(e, 'Security!', '#ffd34d'); }
    },
    think(e, tgt, d) {
      if (e.spcd > 0 || !los(e.x, e.y, tgt.x, tgt.y)) return false;
      const opts = ['bombs']; if (d > 2.5 * TILE) opts.push('coins', 'coins'); if (d > 3 * TILE && d < 8 * TILE) opts.push('rush');
      const k = opts[rnd(opts.length)];
      if (k === 'coins') startSp(e, 'coins', 0.6);
      else if (k === 'bombs') { startSp(e, 'bombs', 0.55); say(e, 'Clearance sale!', '#ffb15a'); }
      else {
        const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); startSp(e, 'rush', 0.65, { a }); say(e, 'Buy now!', '#ffd34d');
        addTele(e.x + Math.cos(a) * 118, e.y + Math.sin(a) * 118, 0, 0.65, 0, 2, { line: true, a, len: 236, w: 24, x0: e.x, y0: e.y });
      }
      return true;
    },
    during(e, sp) { if (sp.k === 'rush') e.a = sp.a; },
    end(e, sp) {
      if (sp.k === 'coins') fanShots(e, e.rage ? 7 : 5, 0.5, 270, 1.3, 4, e.dmg * 0.55, 2);
      else if (sp.k === 'bombs') {
        const list = alivePl(); if (!list.length) return;
        const n = e.rage ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const t = list[i % list.length]; let x = t.x + (Math.random() - 0.5) * 80, y = t.y + (Math.random() - 0.5) * 80;
          if (circleHitsWall(x, y, 10)) { x = t.x; y = t.y; }
          addTele(x, y, 52, 1.3, e.dmg * 1.2, 2);
        }
      } else if (sp.k === 'rush') e.charge = { dx: Math.cos(sp.a), dy: Math.sin(sp.a), t: 0.55, spd: 430, sw: 1.2 };
      else if (sp.k === 'security') { if (minionsOf(e) < 4) spawnMinions(e, 3, 2, 0.45, '#ffd34d'); }
    },
  },
};
function brainTick(e, T, tgt) { // true if the boss used this tick on a special; false lets the normal AI act
  const B = BRAINS[T.brain]; if (!B) return false;
  e.spcd = Math.max(0, (e.spcd || 0) - DT);
  if (B.phase) B.phase(e);
  if (e.sp) {
    e.sp.t -= DT;
    if (B.during) B.during(e, e.sp, tgt);
    if (e.sp && e.sp.t <= 0) {
      const sp = e.sp; e.sp = null;
      const over = B.end ? B.end(e, sp, tgt) : null;
      if (!e.sp) { e.spcd = over != null ? over : B.cd[e.rage ? 1 : 0] * (0.85 + Math.random() * 0.3); e.cd = Math.max(e.cd, 0.45); }
    }
    return true;
  }
  return B.think(e, tgt, Math.hypot(tgt.x - e.x, tgt.y - e.y)) === true;
}

function updateEnemies() {
  const { W } = game;
  const awakeList = [];
  const alivePlayers = [...players.values()].filter((p) => p.state === 0);
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const T = ETYPES[e.type];
    if (Math.abs(e.kbx) > 1 || Math.abs(e.kby) > 1) { moveCircle(e, e.kbx * DT, e.kby * DT, T.r); e.kbx *= 0.82; e.kby *= 0.82; }
    if (e.lodgedT > 0) { e.lodgedT -= DT; if (e.lodgedT <= 0) e.lodged = null; }
    if (e.coldT > 0) { e.coldT -= DT; if (e.coldT <= 0) e.cold = 0; }
    if (e.burn) { // set alight by a Mage's fireball, a molotov or a flamethrower
      e.burn.t -= DT; e.burn.tk -= DT;
      if (e.burn.tk <= 0) { e.burn.tk += BURN_TICK; hurtEnemy(e, e.burn.dmg, e.burn.owner, 0, 0, false); }
      if (e.burn.t <= 0 || e.frozen > 0) e.burn = null;
      if (!e.alive) continue;
    }
    if (e.frozen > 0) { e.frozen -= DT; e.wind = 0; e.charge = null; e.sp = null; if (e.awake) awakeList.push(e); continue; } // frost nova: no moving, no attacking
    if (e.stun > 0) { e.stun -= DT; e.sp = null; if (e.awake) awakeList.push(e); continue; } // a Boar that hit a wall
    if (e.charge) { // mid-charge: a straight line at speed, ended by a wall (stun), a player (hit) or running out of time
      const C = e.charge, step = (C.spd || T.charge.spd) * DT, bx = e.x, by = e.y;
      moveCircle(e, C.dx * step, C.dy * step, T.r);
      C.t -= DT; e.a = Math.atan2(C.dy, C.dx);
      const moved = Math.hypot(e.x - bx, e.y - by);
      let hit = false;
      for (const p of alivePlayers) {
        if (Math.hypot(p.x - e.x, p.y - e.y) > T.r + PLAYER_R + 3) continue;
        const before = p.hp; damagePlayer(p, e.dmg, e.x - C.dx * 10, e.y - C.dy * 10, false);
        p.kbx += C.dx * 220; p.kby += C.dy * 220; hit = true;
        if (p.hp < before) thorns(p, e);
      }
      if (hit) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = 0.45; }
      else if (moved < step * 0.5) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = C.sw || 1.4; ev({ k: 'ring', x: r1(e.x + C.dx * T.r), y: r1(e.y + C.dy * T.r), r: 30, c: '#ffd34d' }); }
      else if (C.t <= 0) { e.charge = null; e.cd = T.cd * (e.cdm || 1); e.stun = 0.4; }
      if (e.alive) awakeList.push(e);
      continue;
    }
    if (!e.awake) {
      for (const p of alivePlayers) {
        if (p.stealth > 0) continue; // hidden: sleeping monsters don't notice you
        if (Math.hypot(p.x - e.x, p.y - e.y) < T.aggro * TILE && los(e.x, e.y, p.x, p.y)) { wake(e); break; }
      }
      if (!e.awake) continue;
    }
    const tx = Math.floor(e.x / TILE), ty = Math.floor(e.y / TILE);
    let tgt = null, tv = 1e9, lost = false;
    for (const p of alivePlayers) {
      if (p.stealth > 0 && Math.hypot(p.x - e.x, p.y - e.y) > (resists(e) ? STEALTH_SEE_BOSS : STEALTH_SEE) * TILE) { lost = true; continue; } // hidden: out of sight, out of mind
      const f = game.fields.get(p.id);
      const v = f ? f[ty * W + tx] : -1;
      if (v >= 0 && v < tv) { tv = v; tgt = p; }
    }
    if (!tgt && lost) { e.wind = 0; e.charge = null; awakeList.push(e); continue; } // lost track of everyone: stands about until someone shows up
    if (!tgt) { e.awake = false; e.wind = 0; continue; }
    if (!(e.wind > 0 && (T.shot || T.charge))) e.a = Math.atan2(tgt.y - e.y, tgt.x - e.x); // shooters and chargers commit to their aim when the wind-up starts
    e.cd = Math.max(0, e.cd - DT);
    if (e.wind > 0) {
      e.wind -= DT;
      if (e.wind <= 0) { e.wind = 0; enemyAct(e); e.cd = e.cdOv != null ? e.cdOv : T.cd * (e.cdm || 1); e.cdOv = null; }
      if (e.alive) awakeList.push(e);
      continue;
    }
    if (T.brain && brainTick(e, T, tgt)) { awakeList.push(e); continue; } // a boss busy with (or starting) one of its special attacks
    const dist = Math.hypot(tgt.x - e.x, tgt.y - e.y);
    const seen = (T.range || T.charge) ? los(e.x, e.y, tgt.x, tgt.y) : false;
    if (T.shot) { if (e.cd <= 0 && seen && dist <= T.range * TILE) { e.wind = T.wind; awakeList.push(e); continue; } }
    else if (T.summon) { if (e.cd <= 0 && seen && dist <= T.range * TILE && game.enemies.filter((o) => o.alive && o.owner === e.id).length < SUMMON_CAP) { e.wind = T.wind; awakeList.push(e); continue; } }
    else if (T.charge && e.cd <= 0 && seen && dist > T.reach && dist <= T.charge.from * TILE) { e.wind = T.wind; awakeList.push(e); continue; }
    else if (dist <= T.reach * 0.85 && e.cd <= 0) { e.wind = T.wind; awakeList.push(e); continue; }
    if (T.keep && seen && dist < T.keep * TILE) { // too close for comfort: back away from the nearest player
      const l = dist || 1;
      moveCircle(e, ((e.x - tgt.x) / l) * T.spd * DT, ((e.y - tgt.y) / l) * T.spd * DT, T.r);
      awakeList.push(e); continue;
    }
    if (T.range && seen && dist <= T.range * TILE * 0.95) { awakeList.push(e); continue; } // in position: hold and wait for the cooldown
    if (dist > T.reach * 0.6) {
      let dx, dy;
      if (dist < TILE * 3 && los(e.x, e.y, tgt.x, tgt.y)) { dx = tgt.x - e.x; dy = tgt.y - e.y; }
      else {
        const f = game.fields.get(tgt.id);
        let best = f[ty * W + tx], bx = tx, by = ty;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const nx = tx + ox, ny = ty + oy;
          if (isWallTile(nx, ny)) continue;
          if (ox && oy && (isWallTile(tx + ox, ty) || isWallTile(tx, ty + oy))) continue;
          const v = f[ny * W + nx];
          if (v >= 0 && v < best) { best = v; bx = nx; by = ny; }
        }
        if (bx === tx && by === ty) { dx = tgt.x - e.x; dy = tgt.y - e.y; }
        else { dx = (bx + 0.5) * TILE - e.x; dy = (by + 0.5) * TILE - e.y; }
      }
      let ang = Math.atan2(dy, dx);
      if (T.flit) ang += Math.sin(game.tickN * 0.25 + e.id) * 0.8;
      moveCircle(e, Math.cos(ang) * T.spd * (e.spdm || 1) * DT, Math.sin(ang) * T.spd * (e.spdm || 1) * DT, T.r);
    }
    awakeList.push(e);
  }
  // soft separation so enemies don't stack on one tile
  for (let i = 0; i < awakeList.length; i++) {
    for (let j = i + 1; j < awakeList.length; j++) {
      const a = awakeList[i], b = awakeList[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      const min = ETYPES[a.type].r + ETYPES[b.type].r;
      if (d < min) {
        const push = (min - d) * 0.25, nx = dx / d, ny = dy / d;
        moveCircle(a, -nx * push, -ny * push, ETYPES[a.type].r);
        moveCircle(b, nx * push, ny * push, ETYPES[b.type].r);
      }
    }
  }
  game.enemies = game.enemies.filter((e) => e.alive);
}

function updateLoot() {
  game.loot = game.loot.filter((l) => {
    for (const p of players.values()) {
      if (p.state !== 0) continue;
      let d = Math.hypot(p.x - l.x, p.y - l.y);
      if (d > 18 && d <= 54 && l.kind !== 3 && hasRelic(p, 'magnet') && (l.kind !== 2 || p.bombs < bombCap(p)) && (l.kind !== 1 || p.hp < maxHp(p)) && (l.kind !== 4 || p.potions < POTION_MAX)) { // Lodestone: pull useful pickups in
        const s = Math.min(d, 230 * DT); l.x += ((p.x - l.x) / d) * s; l.y += ((p.y - l.y) / d) * s; d = Math.hypot(p.x - l.x, p.y - l.y);
      }
      if (d > 18) continue;
      if (l.kind === 0) { p.gold += Math.round(l.v * (hasRelic(p, 'midas') ? 1.5 : 1) * (1 + 0.15 * p.sh.luck)); return false; }
      if (l.kind === 4) {
        if (p.potions >= POTION_MAX) continue; // belt full: leave it for someone else
        p.potions++; ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+1 potion (${p.potions}/${POTION_MAX})`, col: '#ff7aa8' }); sendRoster(); return false;
      }
      if (l.kind === 2) {
        if (p.bombs >= bombCap(p)) continue;
        p.bombs = Math.min(bombCap(p), p.bombs + (l.v || 1));
        ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 12), txt: `+${l.v || 1} bomb`, col: '#ffb15a' });
        return false;
      }
      if (l.kind === 3) { grantRelic(p, l.v); return false; }
      if (p.hp < maxHp(p)) {
        const add = Math.min(maxHp(p) - p.hp, l.v);
        p.hp += add;
        ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
        return false;
      }
    }
    return true;
  });
}

// ---------- runs ----------
// A run lasts until the party ends it (a vote), everyone goes idle, or the party stays empty for a while. Ending one resets the dungeon, party level and
// everyone's gear, so there is no need to wait for the host to spin down to get a fresh start.
// A boss was sized for the party that was there when the floor began. When people join or leave, scale it to the new party, keeping its current health fraction.
function rescaleBosses(newNp) {
  newNp = Math.max(1, newNp);
  for (const e of game.enemies) {
    if (!e.alive || e.summoned || !isBossLike(e.type) || e.np === newNp) continue;
    const k = bossNpMul(newNp) / bossNpMul(e.np || 1);
    e.maxhp = Math.max(1, Math.round(e.maxhp * k)); e.hp = Math.max(1, Math.round(e.hp * k)); e.np = newNp;
  }
}
function resetRun() {
  Object.assign(game, { level: 1, xp: 0, bossAt: {}, lastBoss: 0, kills: 0, bossesSlain: [], pins: [], events: [], phase: 'play', timer: 0, trans: '', msg: '', runT0: Date.now(), emptySince: 0, dirty: false, bank: 0 });
  game.endVotes.clear(); game.endVoteT = 0; game.kick = null; game.kickCool = 0; game.fields.clear(); parked.clear();
  startFloor(1, true);
}
// Run-end awards: one fun title per stat, given to whoever leads it (ties and zeroes get nothing). Social awards come first so they are not crowded out.
const AWARDS = [
  ['gift', '🎁', 'Generous Soul', (p) => p.stat.gifts, (v) => `${v} gift${v === 1 ? '' : 's'} to teammates`],
  ['rev', '👼', 'Guardian Angel', (p) => p.revived | 0, (v) => `${v} revive${v === 1 ? '' : 's'}`],
  ['mark', '📣', 'Shot Caller', (p) => p.stat.marks, (v) => `${v} target${v === 1 ? '' : 's'} marked`],
  ['puz', '🧩', 'Puzzle Master', (p) => p.stat.puzzles, (v) => `${v} puzzle${v === 1 ? '' : 's'} solved`],
  ['heal', '💚', 'Field Medic', (p) => p.stat.healed, (v) => `${v} HP healed on allies`],
  ['bank', '🏦', 'Treasurer', (p) => p.stat.banked, (v) => `${v} gold banked`],
  ['boss', '👑', 'Boss Slayer', (p) => p.stat.bosses, (v) => `${v} killing blow${v === 1 ? '' : 's'} on bosses`],
  ['dmg', '⚔️', 'Heavy Hitter', (p) => Math.round(p.dmgDone || 0), (v) => `${v} damage dealt`],
  ['kills', '💀', 'Executioner', (p) => p.kills | 0, (v) => `${v} kills`],
  ['taken', '🛡️', 'Damage Sponge', (p) => p.stat.taken, (v) => `${v} damage soaked`],
  ['bomb', '💣', 'Bomb Enthusiast', (p) => p.stat.bombs, (v) => `${v} bombs dropped`],
  ['ff', '🎯', 'Friendly-Fire Champion', (p) => p.ffHits | 0, (v) => `${v} teammate${v === 1 ? '' : 's'} hit`],
  ['downs', '🥴', 'Professional Floor Inspector', (p) => p.downs | 0, (v) => `knocked down ${v} time${v === 1 ? '' : 's'}`],
];
function computeAwards(list) {
  const won = [], count = new Map();
  for (const [id, icon, title, get, fmt] of AWARDS) {
    let best = null, bv = 0, tie = false;
    for (const q of list) { const v = get(q); if (v > bv) { best = q; bv = v; tie = false; } else if (v === bv && v > 0) tie = true; }
    if (!best || tie) continue;
    if ((count.get(best.id) || 0) >= 2 && won.length >= 3) continue; // spread the glory around once there are a few
    count.set(best.id, (count.get(best.id) || 0) + 1);
    won.push([icon, title, best.name, best.cls, fmt(bv)]);
    if (won.length >= 6) break;
  }
  return won;
}
function endRun(reason) {
  const list = [...players.values()];
  const sum = {
    t: 'runend', reason, depth: game.depth, secs: Math.round((Date.now() - game.runT0) / 1000), kills: game.kills, lvl: game.level, bosses: game.bossesSlain.slice(),
    team: list.map((p) => [p.name, p.cls, p.kills, p.revived | 0, p.downs | 0]), awards: computeAwards(list),
  };
  sum.rid = lbNew(); sum.lb = LB_ON && sum.depth >= LB_MIN_DEPTH ? 1 : 0; lbSubmit(sum);
  const buf = frame(1, Buffer.from(JSON.stringify(sum))), clients = list.map((p) => p.client);
  for (const c of clients) { sendRaw(c, buf); c.player = null; c.ended = true; }
  players.clear();
  console.log(`run ended (${reason}): floor ${sum.depth}, ${sum.secs}s, ${sum.kills} kills`);
  resetRun();
  setTimeout(() => { for (const c of clients) { try { c.socket.end(frame(8, Buffer.alloc(0))); } catch { /* already gone */ } } }, 500); // let the summary arrive, then let the connection go
}
const voteNeed = () => Math.floor(players.size / 2) + 1;
const voteMsg = () => ({ t: 'endvote', v: [...game.endVotes], need: voteNeed() });
function checkEndVotes() { // a majority of the party must agree; leavers' votes are dropped and the bar moves with the party size
  for (const id of [...game.endVotes]) if (!players.has(id)) game.endVotes.delete(id);
  if (players.size && game.endVotes.size >= voteNeed()) { endRun('vote'); return true; }
  if (!game.endVotes.size) game.endVoteT = 0;
  return false;
}
// ---------- version: the newest semantic-version tag on GitHub (v0.4.2), matched to the commit Render deployed ----------
// Render sets RENDER_GIT_COMMIT. If that commit carries a tag, that tag is the version; if it is newer than the latest tag it shows "0.4.2+".
// With no network or no tags, package.json's version is used. Public repos need no token (GitHub allows 60 anonymous requests an hour; this makes about one an hour).
const GH_REPO = String(process.env.GITHUB_REPO || '').trim() || ((/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(REPO_URL) || [])[1] || ''), GH_API = String(process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
const VERSION_LOOKUP = !/^(off|0|false|no)$/i.test(process.env.VERSION_LOOKUP || '') && !!GH_REPO, VERSION_FALLBACK = VERSION;
let VERSION_SRC = VERSION_LOOKUP ? 'pending' : 'package.json', VERSION_ERR = ''; // shown on /healthz so a failed tag lookup can be diagnosed without the Render logs
const semverOf = (t) => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(t)); return m ? [+m[1], +m[2], +m[3]] : null; };
const semverCmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
function pickVersion(tags, commit) { // tags: [{name, commit:{sha}}]; returns a version string or ''
  const ok = (tags || []).map((t) => ({ n: String(t && t.name || ''), sha: String(t && t.commit && t.commit.sha || ''), v: semverOf(t && t.name) })).filter((t) => t.v).sort((a, b) => semverCmp(b.v, a.v));
  if (!ok.length) return '';
  const hit = commit && ok.find((t) => t.sha === commit);
  if (hit) return hit.v.join('.');
  return ok[0].v.join('.') + (commit ? '+' : '');
}
const r403 = (e) => /HTTP 403|HTTP 429/.test(String(e && e.message));
async function refreshVersion() {
  let again = 600000; // retry in ten minutes after a failure or an untagged commit
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 6000);
  try {
    const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'crypt-game' }; if (process.env.GITHUB_TOKEN) h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    const r = await fetch(`${GH_API}/repos/${GH_REPO}/tags?per_page=100`, { headers: h, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const v = pickVersion(await r.json(), String(process.env.RENDER_GIT_COMMIT || '').trim());
    if (v) { if (v !== VERSION) console.log(`version: ${v} (from the ${GH_REPO} tags)`); VERSION = v; VERSION_SRC = 'tags'; VERSION_ERR = ''; if (!v.endsWith('+')) again = 3600000; }
    else { VERSION_SRC = 'package.json'; VERSION_ERR = 'no tags like v1.2.3 found in ' + GH_REPO; console.log('version: ' + VERSION_ERR + `; showing ${VERSION}`); }
  } catch (e) { VERSION_SRC = 'package.json'; VERSION_ERR = (e.name === 'AbortError' ? 'timed out' : e.message) + (r403(e) ? ' (GitHub rate limit? set GITHUB_TOKEN)' : ''); console.log(`version: could not read the GitHub tags (${VERSION_ERR}); showing ${VERSION}`); }
  finally { clearTimeout(to); }
  setTimeout(refreshVersion, again).unref();
}
if (VERSION_LOOKUP) refreshVersion();
// ---------- all-time leaderboard: Upstash Redis through its REST API (plain fetch, no packages) ----------
// Three sorted sets: the deepest runs (party, floor then kills), the speed runs (party, floor then fastest time) and the best single-run kill
// counts (heroes). Each member is a small JSON string.
const LB_URL = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, ''), LB_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const LB_ON = /^https?:\/\//.test(LB_URL) && !!LB_TOKEN;
const LB_PREFIX = String(process.env.LB_PREFIX || 'crypt:lb'), LB_MIN_DEPTH = envNum('LB_MIN_DEPTH', 2), LB_KEEP = envNum('LB_KEEP', 100), LB_SHOW = 50, LB_CACHE_MS = 60000;
const LB_RUNS = LB_PREFIX + ':runs', LB_HEROES = LB_PREFIX + ':heroes', LB_SPEED = LB_PREFIX + ':speed';
const lbSpeedScore = (d, secs) => (d | 0) * 1e7 + (1e7 - 1 - Math.max(0, Math.min(secs | 0, 1e7 - 1))); // deeper wins; on the same floor the lower time wins
const lb = { cache: null, cacheT: 0, inflight: null, queue: [], busy: false, lastErr: '' };
async function lbCmd(cmds) { // one pipeline request; returns the results in order, or throws
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(LB_URL + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + LB_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds), signal: ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j)) throw new Error('HTTP ' + r.status + (j && j.error ? ' ' + String(j.error).slice(0, 120) : ''));
    const bad = j.find((x) => x && x.error); if (bad) throw new Error(String(bad.error).slice(0, 120));
    return j.map((x) => x.result);
  } finally { clearTimeout(to); }
}
const lbNew = () => crypto.randomBytes(5).toString('hex');
function lbBuild(sum) { // the commands that record one finished run
  const at = Date.now(), team = (sum.team || []).map((t) => [String(t[0] || '?').slice(0, 14), t[1] | 0, t[2] | 0]);
  const run = { i: sum.rid, d: sum.depth | 0, k: sum.kills | 0, s: sum.secs | 0, l: sum.lvl | 0, b: (sum.bosses || []).length, t: team.map((t) => [t[0], t[1]]), at };
  const cmds = [['ZADD', LB_RUNS, run.d * 1e6 + Math.min(run.k, 999999), JSON.stringify(run)], ['ZREMRANGEBYRANK', LB_RUNS, 0, -(LB_KEEP + 1)],
    ['ZADD', LB_SPEED, lbSpeedScore(run.d, run.s), JSON.stringify(run)], ['ZREMRANGEBYRANK', LB_SPEED, 0, -(LB_KEEP + 1)]];
  const heroes = team.filter((t) => t[2] > 0).map((t, n) => [t[2] * 100 + Math.min(run.d, 99), JSON.stringify({ i: sum.rid + '.' + n, n: t[0], c: t[1], k: t[2], d: run.d, at })]);
  if (heroes.length) cmds.push(['ZADD', LB_HEROES, ...heroes.flat()], ['ZREMRANGEBYRANK', LB_HEROES, 0, -(LB_KEEP + 1)]);
  return cmds;
}
function lbSubmit(sum) { // fire and forget: a failure is retried a few times, and never bothers the game
  if (!LB_ON || !sum || (sum.depth | 0) < LB_MIN_DEPTH || !(sum.team || []).length) return;
  lb.queue.push({ cmds: lbBuild(sum), tries: 0, next: 0 }); lbFlush();
}
async function lbFlush() {
  if (lb.busy || !lb.queue.length) return;
  lb.busy = true;
  try {
    const now = Date.now(), item = lb.queue.find((q) => q.next <= now);
    if (item) {
      try { await lbCmd(item.cmds); lb.queue.splice(lb.queue.indexOf(item), 1); lb.cache = null; lb.cacheT = 0; lb.lastErr = ''; console.log('leaderboard: run recorded'); }
      catch (e) { item.tries++; item.next = Date.now() + 5000 * item.tries; lb.lastErr = e.message; console.log(`leaderboard: could not record a run (${e.message})` + (item.tries >= 5 ? ', giving up' : ', will retry')); if (item.tries >= 5) lb.queue.splice(lb.queue.indexOf(item), 1); }
    }
  } finally { lb.busy = false; }
  if (lb.queue.some((q) => q.next <= Date.now())) lbFlush();
}
const lbParse = (arr, shape) => (arr || []).map((m) => { try { return shape(JSON.parse(m)); } catch { return null; } }).filter(Boolean);
const lbName = (v) => { const n = String(v == null ? '' : v).slice(0, 14); return CENSOR_ON && isBad(n) ? 'Hero' : n; };
const lbStr = (v, n) => String(v == null ? '' : v).slice(0, n), lbNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
async function lbRead() { // the boards, cached for a minute so a busy lobby cannot burn through the free quota
  if (lb.cache && Date.now() - lb.cacheT < LB_CACHE_MS) return lb.cache;
  if (lb.inflight) return lb.inflight;
  lb.inflight = (async () => {
    try {
      let [runs, heroes, speed] = await lbCmd([['ZREVRANGE', LB_RUNS, 0, LB_SHOW - 1], ['ZREVRANGE', LB_HEROES, 0, LB_SHOW - 1], ['ZREVRANGE', LB_SPEED, 0, LB_SHOW - 1]]);
      if (!lb.speedChecked && !(speed || []).length && (runs || []).length) { // a board that predates the speed board: fill it once from the runs already recorded
        const adds = []; for (const m of runs) { try { const r = JSON.parse(m); if (r && r.d > 0) adds.push([lbSpeedScore(r.d, r.s), m]); } catch { /* skip garbage */ } }
        if (adds.length) { await lbCmd([['ZADD', LB_SPEED, ...adds.flat()], ['ZREMRANGEBYRANK', LB_SPEED, 0, -(LB_KEEP + 1)]]); speed = adds.sort((a, b) => b[0] - a[0]).slice(0, LB_SHOW).map((x) => x[1]); console.log(`leaderboard: filled the speed board from ${adds.length} earlier runs`); }
      }
      lb.speedChecked = true;
      const runShape = (r) => ({ i: lbStr(r.i, 20), d: lbNum(r.d), k: lbNum(r.k), s: lbNum(r.s), l: lbNum(r.l), b: lbNum(r.b), t: (r.t || []).slice(0, 8).map((x) => [lbName(x[0]), lbNum(x[1])]), at: lbNum(r.at) });
      lb.cache = {
        runs: lbParse(runs, runShape), speed: lbParse(speed, runShape),
        heroes: lbParse(heroes, (r) => ({ i: lbStr(r.i, 24), n: lbName(r.n), c: lbNum(r.c), k: lbNum(r.k), d: lbNum(r.d), at: lbNum(r.at) })),
      };
      lb.cacheT = Date.now(); lb.lastErr = ''; return lb.cache;
    } catch (e) { lb.lastErr = e.message; console.log(`leaderboard: could not read (${e.message})`); if (lb.cache) return lb.cache; throw e; }
    finally { lb.inflight = null; }
  })();
  return lb.inflight;
}
// ---------- vote kick: only for players who have genuinely done nothing for KICK_IDLE_SECS ----------
const idleSecs = (p, now = Date.now()) => Math.max(0, Math.floor((now - (p.activeT || now)) / 1000));
const kickNeed = () => Math.floor((players.size - 1) / 2) + 1; // a majority of everyone except the player in question
function kickMsg() {
  const k = game.kick, t = k && players.get(k.to);
  if (!k || !t) return { t: 'kickvote', to: 0 };
  return { t: 'kickvote', to: k.to, name: t.name, v: [...k.v], need: kickNeed(), secs: Math.max(0, Math.ceil((KICK_VOTE_MS - (Date.now() - k.t0)) / 1000)) };
}
function doKick(t) {
  game.kick = null;
  const c = t.client;
  if (t.tok) kickBans.set(curLob.id + '|' + t.tok, Date.now() + KICK_BAN_MS);
  ev({ k: 'msg', text: `${t.name} was voted out of the party for being idle` });
  send(c, { t: 'kicked', secs: Math.round(KICK_BAN_MS / 1000) });
  c.kicked = true; onClose(c); c.player = null; c.ended = true;
  setTimeout(() => { try { c.socket.end(frame(8, Buffer.alloc(0))); } catch { /* already gone */ } }, 500);
  console.log(`vote kick: ${t.name} removed for being idle`);
  broadcastAll(kickMsg());
}
function checkKick() { // true when the vote is over (kicked, or the target left on their own)
  const k = game.kick; if (!k) return false;
  const t = players.get(k.to);
  if (!t) { game.kick = null; broadcastAll(kickMsg()); return true; }
  for (const id of [...k.v]) if (!players.has(id) || id === k.to) k.v.delete(id);
  if (!k.v.size) { game.kick = null; broadcastAll(kickMsg()); return true; } // everyone who wanted it has left
  if (players.size >= 2 && k.v.size >= kickNeed()) { doKick(t); return true; }
  return false;
}
function cancelKick(text, cool) {
  game.kick = null; if (cool) game.kickCool = Date.now() + KICK_COOL_MS;
  ev({ k: 'msg', text }); broadcastAll(kickMsg());
}
function handleKick(p, m) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  if (KICK_IDLE_SECS <= 0) return note('Vote kick is switched off on this server.');
  const t = players.get(Number(m.to) | 0), k = game.kick, now = Date.now();
  if (!t || t === p) return;
  if (k) { // a vote is already running: pressing the button for the same player adds your yes
    if (k.to !== t.id || p.id === k.to) return;
    if (!k.v.has(p.id)) { k.v.add(p.id); ev({ k: 'msg', text: `${p.name} votes to remove ${t.name} (${k.v.size}/${kickNeed()})` }); }
    if (!checkKick()) broadcastAll(kickMsg());
    return;
  }
  if (now < game.kickCool) return note('Give it a moment before calling another vote.');
  if (t.state !== 0) return note(`${t.name} is down, not away.`);
  if (idleSecs(t, now) < KICK_IDLE_SECS) return note(`${t.name} has been active in the last ${KICK_IDLE_SECS} seconds, so they cannot be voted out.`);
  game.kick = { to: t.id, v: new Set([p.id]), t0: now };
  ev({ k: 'msg', text: `${p.name} started a vote to remove ${t.name} for being idle (1/${kickNeed()})` });
  if (!checkKick()) broadcastAll(kickMsg());
}
function kickHousekeeping(now) {
  for (const [tok, until] of kickBans) if (until < now) kickBans.delete(tok);
  const k = game.kick;
  if (k) {
    const t = players.get(k.to);
    if (!t) checkKick();
    else if (t.activeT > k.t0) cancelKick(`${t.name} is back: the vote was called off`, true);
    else if (t.state !== 0) cancelKick(`${t.name} is down: the vote was called off`, false);
    else if (now - k.t0 > KICK_VOTE_MS) cancelKick(`The vote to remove ${t.name} expired`, true);
    else checkKick();
  }
  if (KICK_IDLE_SECS <= 0) return;
  const l = [];
  if (players.size > 1) for (const p of players.values()) if (p.state === 0) { const sc = idleSecs(p, now); if (sc >= KICK_IDLE_SECS) l.push([p.id, sc]); }
  if (l.length || game.idleSent) { game.idleSent = l.length > 0; broadcastAll({ t: 'idle', l }); }
}
function housekeeping() { // once a second
  const now = Date.now();
  kickHousekeeping(now);
  if (lb.queue.length) lbFlush();
  for (const [k, v] of parked) if (now - v.t > PARK_MS) parked.delete(k);
  if (!players.size) {
    if (EMPTY_RESET_SECS > 0 && game.dirty && game.emptySince && now - game.emptySince > EMPTY_RESET_SECS * 1000) { console.log('run reset: the party stayed empty'); lbSubmit({ rid: lbNew(), depth: game.depth, secs: Math.round((now - game.runT0) / 1000), kills: game.kills, lvl: game.level, bosses: game.bossesSlain, team: [...parked.values()].filter((v) => v.name).map((v) => [v.name, v.cls, v.kills | 0]) }); resetRun(); }
    return;
  }
  if (game.endVotes.size && now - game.endVoteT > END_VOTE_MS) { game.endVotes.clear(); game.endVoteT = 0; ev({ k: 'msg', text: 'The vote to end the run expired.' }); broadcastAll(voteMsg()); }
  if (AFK_MINUTES > 0) {
    const limit = AFK_MINUTES * 60000, idle = now - Math.max(...[...players.values()].map((p) => p.activeT || 0));
    if (idle > limit) endRun('idle');
    else if (idle > limit - 60000 && now - (game.afkWarnT || 0) >= 9500) { game.afkWarnT = now; broadcastAll({ t: 'afkwarn', secs: Math.ceil((limit - idle) / 1000) }); }
  }
}

function tick() {
  game.tickN++;
  if (game.tickN % TICK === 0) housekeeping();
  if (game.tickN % 30 === 0 && game.pins.length) { // pins fade out after PIN_LIFE
    const now = Date.now(), keep = game.pins.filter((q) => now - q.t < PIN_LIFE);
    if (keep.length !== game.pins.length) { game.pins = keep; broadcastAll(pinsMsg()); }
  }
  if (game.phase === 'trans') {
    game.timer -= DT;
    if (game.timer <= 0) {
      if (game.trans === 'next') startFloor(game.depth + 1, false);
      else startFloor(game.depth, true);
    }
  } else if (players.size) {
    if (game.tickN % 6 === 0 || !game.fields.size) {
      for (const p of players.values()) if (p.state === 0) computeField(p);
    }
    updateHazards();
    updatePlayers();
    updateArrows();
    updateEShots();
    updateBombs();
    updateFlasks();
    updateEnemies();
    for (const e of game.enemies) if (e.mark && (e.mark.t -= DT) <= 0) e.mark = null;
    updateTele();
    updateLoot();
    updatePuzzles();
    const alive = [...players.values()].filter((p) => p.state === 0);
    const st = game.stairs;
    if (alive.length === 0) {
      game.phase = 'trans'; game.trans = 'retry'; game.timer = 3.5; game.msg = 'The party has fallen... trying the floor again';
    } else if (st.open && alive.every((p) => Math.hypot(p.x - st.x, p.y - st.y) < STAIR_R)) {
      game.phase = 'trans'; game.trans = 'next'; game.timer = 2; game.msg = `Descending to floor ${game.depth + 1}...`;
    }
  }
  broadcastState();
}

// ---------- networking: broadcast ----------
function broadcastState() {
  const viewers = [...players.values()].filter((p) => p.state < 2), vis2 = VIS2 * M().vis * M().vis;
  const visible = (x, y) => {
    for (const v of viewers) {
      const dx = v.x - x, dy = v.y - y;
      if (dx * dx + dy * dy <= vis2 && los(v.x, v.y, x, y)) return true;
    }
    return false;
  };
  const ps = [...players.values()].map((p) => [p.id, r1(p.x), r1(p.y), r2(p.a), p.hp, maxHp(p), p.state, p.cls,
    r2(p.abcd / abMax(p)), r2(p.rev), p.bombs, p.stealth > 0 ? 1 : 0, p.qte ? r2(p.qte.t / QTE_DUR) : -1, p.elem || 0, r2(p.cd2 / (p.cd2max || 1))]);
  const es = [];
  for (const e of game.enemies) {
    if (!visible(e.x, e.y)) continue;
    const T = ETYPES[e.type];
    es.push([e.id, e.type, r1(e.x), r1(e.y), e.hp, e.maxhp, r2(e.a), r2(e.wind > 0 ? 1 - e.wind / T.wind : 0), e.awake ? 1 : 0, e.frozen > 0 ? 1 : 0, e.stun > 0 ? 1 : e.charge ? 2 : 0, e.burn ? 1 : 0, e.lodged ? Object.values(e.lodged).reduce((a, b) => a + b, 0) : 0, e.sp ? Math.max(0.02, r2(1 - e.sp.t / e.sp.tot)) : 0, e.mark ? Math.max(0.02, r2(e.mark.t / MARK_SECS)) : 0, e.mark ? e.mark.emote : 0]);
  }
  const eb = [];
  for (const s of game.eshots) if (visible(s.x, s.y)) eb.push([r1(s.x), r1(s.y), r2(s.a), s.kind]);
  const ls = [];
  for (const l of game.loot) if (visible(l.x, l.y)) ls.push(l.kind === 3 ? [3, r1(l.x), r1(l.y), l.v] : [l.kind, r1(l.x), r1(l.y)]);
  const ar = [];
  for (const b of game.arrows) if (visible(b.x, b.y)) ar.push([r1(b.x), r1(b.y), r2(b.a), b.fire ? 2 : b.bolt ? 1 : b.kind || 0]);
  const bm = [];
  for (const b of game.bombs) if (visible(b.x, b.y)) bm.push([r1(b.x), r1(b.y), r2(b.fuse)]);
  const fk = [], pl = [];
  for (const f of game.flasks) if (visible(f.x, f.y)) fk.push([r1(f.x), r1(f.y), r2(f.u || 0)]);
  for (const q of game.pools) if (visible(q.x, q.y)) pl.push([r1(q.x), r1(q.y), q.r, r2(q.t / q.max)]);
  const hs = [];
  (game.hazards || []).forEach((h, i) => { if (h.k === 'vent' && visible(h.x, h.y)) { const s = ventState(h); hs.push([i, s[0], r2(s[1])]); } });
  const tg = [];
  for (const q of game.tele) if (visible(q.x, q.y)) tg.push(q.line ? [r1(q.x0), r1(q.y0), 0, r2(1 - q.t / q.max), q.col, r2(q.a), q.len, q.w] : [r1(q.x), r1(q.y), q.r, r2(1 - q.t / q.max), q.col]);
  const st = game.stairs;
  const msg = {
    t: 's', p: ps, e: es, l: ls, ar, eb, bm, fk, pl, hs, tg, sk: game.shop ? game.shop.state : 0, st: [st.x, st.y, st.open ? 1 : 0],
    d: game.depth, lv: game.level, xp: game.xp, xn: xpNext(),
    ph: game.phase === 'trans' ? 1 : 0, pm: game.msg, ev: game.events,
    pz: game.puzzles.length ? pzMsg() : undefined,
  };
  game.events = [];
  broadcastAll(msg);
  if (game.tickN % 10 === 0) sendRoster();
}

function sendRoster() {
  const l = [...players.values()].map((p) => [p.id, p.name, p.cls, p.kills, p.gold, p.revived, p.downs, p.ffHits, p.relics, p.potions]);
  broadcastAll({ t: 'ro', l });
}

function broadcastAll(obj) {
  const buf = frame(1, Buffer.from(JSON.stringify(obj)));
  for (const p of players.values()) sendRaw(p.client, buf);
}

// ---------- minimal WebSocket (RFC 6455) ----------
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function frame(op, payload) {
  const len = payload.length;
  let h;
  if (len < 126) h = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(len, 6); }
  return Buffer.concat([h, payload]);
}
function sendRaw(client, buf) {
  const s = client && client.socket;
  if (!s || s.destroyed || !s.writable) return;
  if (s.writableLength > 1024 * 1024) return;
  s.write(buf);
}
function send(client, obj) { sendRaw(client, frame(1, Buffer.from(JSON.stringify(obj)))); }

// ---------- invite link ----------
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`);
  }
  const home = (u) => /\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u); // prefer normal home/office networks over VPN/docker
  return out.sort((a, b) => home(b) - home(a));
}

// ---------- shop logic ----------
const itemPrice = (it, p) => {
  const base = it.id === 'potion' ? 20 + 8 * game.depth : it.id === 'bombs' ? 15 + 3 * game.depth : it.base * (p.up[it.id] + 1);
  return Math.max(1, Math.round(base * (1 - (p.disc || 0)) * (hasRelic(p, 'sale') ? 0.75 : 1) * M().shop)); // p.disc: +0.25 = 25% off, -0.2 = 20% surcharge
};
function shopMsg(p, res) {
  return { t: 'shop', items: SHOP_ITEMS.map((it) => [it.id, it.id === 'potion' ? p.potions : p.up[it.id] || 0, itemPrice(it, p)]), res: res || null, lk: lockedLeft() };
}
function handleBuy(p, id) {
  const it = SHOP_ITEMS.find((i) => i.id === id);
  if (!it) return;
  const fail = (text) => send(p.client, shopMsg(p, { ok: false, text }));
  const sh = game.shop;
  if (game.phase !== 'play' || p.state !== 0) return fail("You can't shop right now.");
  if (sh && sh.state === 1) return fail('The shopkeeper is busy trying to kill you!');
  if (sh && sh.state === 2) return fail('The stall has been ransacked.');
  if (!sh || Math.hypot(p.x - sh.x, p.y - sh.y) > SHOP_RANGE) return fail('Too far from the shopkeeper.');
  if (it.id !== 'potion' && it.max && p.up[it.id] >= it.max) return fail(`${it.name} is already maxed out.`);
  if (it.id === 'bombs' && p.bombs >= bombCap(p)) return fail('You cannot carry any more bombs.');
  if (it.id === 'potion' && p.potions >= POTION_MAX) return fail(`Your potion belt is full (${POTION_MAX}/${POTION_MAX}).`);
  const price = itemPrice(it, p);
  if (p.gold < price) return fail('Not enough gold.');
  if (it.id === 'potion') {
    p.potions++;
  } else if (it.id === 'bombs') {
    p.bombs = Math.min(bombCap(p), p.bombs + 3);
  } else {
    p.up[it.id]++;
    if (it.id === 'hp') p.hp = Math.min(maxHp(p), p.hp + 20);
  }
  p.gold -= price;
  ev({ k: 'msg', text: `${p.name} bought ${it.name}` });
  send(p.client, shopMsg(p, { ok: true, text: `Bought ${it.name}` }));
  sendRoster();
}

// ---------- potions ----------
function usePotion(p) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  if (p.state !== 0 || game.phase !== 'play') return;
  if (Date.now() < p.potT) return;
  if (p.potions <= 0) return note('You have no potions. The shopkeeper sells them, and so do some cracked walls.');
  const mh = maxHp(p);
  if (p.hp >= mh) return note('You are already at full health.');
  p.potT = Date.now() + POTION_CD * 1000;
  p.potions--;
  const add = Math.min(mh - p.hp, Math.round(mh * POTION_HEAL));
  p.hp += add;
  ev({ k: 'dmg', x: r1(p.x), y: r1(p.y - 10), v: add, t: 2 });
  ev({ k: 'pick', x: r1(p.x), y: r1(p.y - 18), txt: `Potion (${p.potions} left)`, col: '#ff7aa8' });
  sendRoster();
}

// ---------- gifting ----------
function moveRelic(p, q, R) { // the relic changes hands: the one-time bonuses of finding it are not paid again, and what it has used up travels with it
  p.relics = p.relics.filter((r) => r !== R.id); q.relics.push(R.id);
  if (R.id === 'mantle') { q.mantle = !!p.mantle; p.mantle = false; }
  if (R.id === 'compass') compassReveal(q);
  for (const x of [p, q]) { x.hp = Math.min(x.hp, maxHp(x)); x.abcd = Math.min(x.abcd, abMax(x)); }
  sendChecks(p); sendChecks(q);
}
function handleGive(p, m) {
  const note = (text) => send(p.client, { t: 'cknote', text });
  const now = Date.now();
  if (game.phase !== 'play' || p.state !== 0 || now - p.giveAt < GIVE_GAP) return;
  p.giveAt = now;
  const q = players.get(Number(m.to));
  if (!q || q === p || q.state === 2) return note('Pick a teammate who is still in the fight.');
  if (Math.hypot(q.x - p.x, q.y - p.y) > GIVE_RANGE) return note(`${q.name} is too far away: stand next to them.`);
  const spot = (txt, col) => ev({ k: 'pick', x: r1(q.x), y: r1(q.y - 14), txt, col });
  if (m.what === 'potion') {
    if (p.potions <= 0) return note('You have no potion to give.');
    if (q.state === 1) { // a potion down the throat of a downed ally gets them up at once
      p.potions--; q.state = 0; q.hp = Math.max(1, Math.round(maxHp(q) * 0.5)); q.invuln = 1.5; q.rev = 0; q.downT = 0; p.revived++;
      ev({ k: 'msg', text: `${p.name} poured a potion down ${q.name}'s throat: back on their feet!` });
    } else {
      if (q.potions >= POTION_MAX) return note(`${q.name}'s potion belt is full.`);
      p.potions--; q.potions++; spot(`+1 potion from ${p.name}`, '#ff7aa8');
      ev({ k: 'msg', text: `${p.name} gave ${q.name} a potion` });
    }
  } else if (m.what === 'bomb') {
    if (p.bombs <= 0) return note('You have no bombs to give.');
    if (q.bombs >= bombCap(q)) return note(`${q.name} cannot carry any more bombs.`);
    p.bombs--; q.bombs++; spot(`+1 bomb from ${p.name}`, '#ffb15a');
    ev({ k: 'msg', text: `${p.name} gave ${q.name} a bomb` });
  } else if (m.what === 'relic') {
    const R = RELICS.find((x) => x.id === String(m.id || ''));
    if (!R || !hasRelic(p, R.id)) return note('You do not have that relic.');
    if (q.state !== 0) return note(`${q.name} has to be on their feet to take a relic.`);
    if (R.id === 'bag' && p.bombs > BOMB_CAP) return note('Use or give away some bombs first: you carry more than you could without the Bomb Bag.');
    moveRelic(p, q, R);
    spot(R.name, R.col);
    ev({ k: 'msg', text: `${p.name} gave ${q.name} ${R.name}` });
  } else if (m.what === 'gold') {
    let n = typeof m.n === 'number' ? Math.floor(m.n) : NaN;
    if (!(n >= 1)) return;
    n = Math.min(n, p.gold);
    if (n <= 0) return note('You have no gold to give.');
    p.gold -= n; q.gold += n; spot(`+${n} gold from ${p.name}`, '#ffd34d');
    ev({ k: 'msg', text: `${p.name} gave ${q.name} ${n} gold` });
  } else return;
  p.stat.gifts++;
  sendRoster();
}

// ---------- the stone shrine ----------
const nearShrine = (p) => game.shrines.some((s) => Math.hypot(p.x - s.x, p.y - s.y) <= SHOP_RANGE);
function shrineLvl(it, p) { return it.kind === 'floor' ? (game.used[it.id] ? 1 : 0) : p.sh[it.id] || 0; }
function shrinePrice(it, p) {
  const d = game.depth, np = Math.max(1, players.size);
  switch (it.id) {
    case 'skin': return 90 * (p.sh.skin + 1);
    case 'luck': return 70 * (p.sh.luck + 1);
    case 'phoenix': return 120 + 30 * d;
    case 'rubbing': return 50 + 12 * d;
    case 'bless': return 80 + 20 * d + 10 * np;
    default: return 70 + 20 * d + 10 * np; // spring
  }
}
function shrineMsg(p, res) {
  return { t: 'shrine', bank: game.bank, items: SHRINE_ITEMS.map((it) => [it.id, shrineLvl(it, p), shrinePrice(it, p)]), near: nearShrine(p) ? 1 : 0, res: res || null };
}
function sendShrines() { for (const q of players.values()) send(q.client, shrineMsg(q)); }
function handleShrine(p, m) {
  const fail = (text) => send(p.client, shrineMsg(p, { ok: false, text }));
  if (game.phase !== 'play' || p.state !== 0) return fail("You can't do that right now.");
  if (!nearShrine(p)) return fail('Too far from the shrine.');
  if (m.a === 'dep' || m.a === 'wd') {
    const dep = m.a === 'dep', have = dep ? p.gold : game.bank;
    let n = m.n === 'all' ? have : typeof m.n === 'number' ? Math.floor(m.n) : NaN; // numbers only: Number([1]) or Number('0x10') would sneak through
    if (!Number.isFinite(n) || n <= 0) return fail('Choose an amount.');
    n = Math.min(n, have);
    if (n <= 0) return fail(dep ? 'You have no gold to deposit.' : 'The bank is empty.');
    if (dep) { p.gold -= n; game.bank += n; p.stat.banked += n; } else { p.gold += n; game.bank -= n; }
    ev({ k: 'msg', text: dep ? `${p.name} put ${n} gold in the group bank (${game.bank})` : `${p.name} took ${n} gold from the group bank (${game.bank} left)` });
    sendShrines(); sendRoster();
    return;
  }
  if (m.a !== 'buy') return;
  const it = SHRINE_ITEMS.find((i) => i.id === m.id);
  if (!it) return;
  if (it.kind === 'lvl' && p.sh[it.id] >= it.max) return fail(`${it.name} is already maxed out.`);
  if (it.kind === 'held' && p.sh[it.id] >= 1) return fail('You are already carrying one.');
  if (it.kind === 'floor' && game.used[it.id]) return fail('Already used on this floor.');
  const price = shrinePrice(it, p), fromBank = it.kind === 'floor' ? Math.min(game.bank, price) : 0;
  if (p.gold + fromBank < price) return fail(it.kind === 'floor' ? 'Not enough gold (the group bank counts first).' : 'Not enough gold.');
  if (it.id === 'spring' && ![...players.values()].some((q) => q.state === 0 && q.hp < maxHp(q))) return fail('Everyone is already at full health.');
  game.bank -= fromBank; p.gold -= price - fromBank;
  if (it.kind === 'floor') game.used[it.id] = 1; else p.sh[it.id] = Math.min(it.max, p.sh[it.id] + 1);
  if (it.id === 'rubbing') {
    broadcastAll({ t: 'reveal', c: [[Math.floor(game.W / 2), Math.floor(game.H / 2), Math.ceil(Math.hypot(game.W, game.H) / 2)]] });
    ev({ k: 'msg', text: `${p.name} bought a Cartographer's Rubbing: the floor is mapped.` });
  } else if (it.id === 'bless') {
    game.bless = game.depth;
    ev({ k: 'banner', text: "The Shrine's blessing: +25% damage" });
    ev({ k: 'msg', text: `${p.name} bought the Shrine's Blessing for the whole party.` });
  } else if (it.id === 'spring') {
    for (const q of players.values()) if (q.state === 0 && q.hp < maxHp(q)) { ev({ k: 'dmg', x: r1(q.x), y: r1(q.y - 10), v: maxHp(q) - q.hp, t: 2 }); q.hp = maxHp(q); }
    ev({ k: 'banner', text: 'The Mending Spring heals the party!' });
    ev({ k: 'msg', text: `${p.name} bought a Mending Spring.` });
  } else ev({ k: 'msg', text: `${p.name} bought ${it.name} at the shrine` });
  sendShrines(); sendRoster();
  send(p.client, shrineMsg(p, { ok: true, text: `Bought ${it.name}` }));
}

// ---------- message handling ----------
function cleanName(n) {
  const s = String(n || '').replace(/[^\w \-.!?]/g, '').trim().slice(0, 14);
  return s || 'Hero';
}

// Class distribution of the current party, and the Autoselect rule: the class with the fewest players wins; ties go to the first in AUTO_ORDER.
const AUTO_ORDER = [2, 0, 4, 3, 1, 5]; // Cleric, Warrior, Lancer, Ranger, Rogue, Mage
function classCounts() { const n = CLASSES.map(() => 0); for (const p of players.values()) n[p.cls]++; return n; }
function autoClass() {
  const n = classCounts(); let best = AUTO_ORDER[0];
  for (const c of AUTO_ORDER) if (n[c] < n[best]) best = c;
  return best;
}
function onMessage(client, text) {
  if (text.length > 2000) return;
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m !== 'object') return;

  if (m.t === 'join' && !client.player) {
    if (PASSWORD && !pwOk(m.pw)) { send(client, { t: 'badpw' }); setTimeout(() => { try { client.socket.end(frame(8, Buffer.alloc(0))); } catch { /* gone */ } }, 300); return; }
    const rawRoom = String(m.room == null ? '' : m.room).trim(), want = rawRoom ? roomSlug(rawRoom) : 'main';
    if (!want) { send(client, { t: 'noroom', why: 'name' }); return; }
    if (CENSOR_ON && rawRoom && isBad(rawRoom)) { send(client, { t: 'noroom', why: 'censor' }); return; }
    const banUntil = typeof m.tok === 'string' ? kickBans.get(want + '|' + m.tok) : 0;
    if (banUntil && banUntil > Date.now()) { send(client, { t: 'kicked', secs: Math.ceil((banUntil - Date.now()) / 1000), again: 1 }); setTimeout(() => { try { client.socket.end(frame(8, Buffer.alloc(0))); } catch { /* gone */ } }, 300); return; }
    let lob = lobbies.get(want);
    if (!lob) {
      if (!m.create) { send(client, { t: 'noroom', why: 'gone' }); return; }
      if (lobbies.size >= MAX_ROOMS) { send(client, { t: 'noroom', why: 'max', max: MAX_ROOMS }); return; }
      lob = makeLobby(cleanRoomName(rawRoom) || want, want);
    }
    enter(lob); client.lob = lob;
    if (players.size >= MAX_PLAYERS) { send(client, { t: 'full' }); return; }
    const tok = typeof m.tok === 'string' && /^[\w-]{8,40}$/.test(m.tok) && ![...players.values()].some((q) => q.tok === m.tok) ? m.tok : '';
    const back = tok && parked.get(tok);
    const resume = back && Date.now() - back.t < PARK_MS && (m.cls === 'auto' || Number(m.cls) === back.cls) ? back : null;
    if (back) parked.delete(tok);
    const cls = resume ? resume.cls : m.cls === 'auto' ? autoClass() : Math.max(0, Math.min(CLASSES.length - 1, Number(m.cls) | 0));
    const p = {
      id: nextPid++, client, name: cleanName(m.name), cls,
      x: 0, y: 0, a: 0, hp: 1, state: 0, cd: 0, abcd: 0, hurt: 0, invuln: 0, downT: 0, rev: 0,
      up: newUps(), sh: newSh(), potions: 0, potT: 0, stat: newStat(), markAt: 0, giveAt: 0, relics: [], bombs: BOMB_START, bombCd: 0, wantBomb: false, ckCd: {}, ckUsed: {}, disc: 0, stealth: 0, sneakMul: 1, elem: 0, qte: null, cd2: 0, cd2max: 1, flame: null, sTap: 0, kills: 0, gold: 0, revived: 0, downs: 0, dmgDone: 0, ffHits: 0, kbx: 0, kby: 0, dash: null,
      input: { mx: 0, my: 0, a: 0, f: 0, ab: 0, s: 0 },
    };
    let renamed = false; if (CENSOR_ON && isBad(p.name)) { p.name = 'Hero' + (10 + (p.id % 90)); renamed = true; }
    client.cf = m.cf ? 1 : 0;
    p.tok = tok; p.activeT = Date.now();
    if (resume) { // a reconnect: keep what they had earned (but no free heal)
      Object.assign(p, { up: resume.up, sh: resume.sh || newSh(), stat: resume.stat || newStat(), potions: resume.potions | 0, relics: resume.relics, bombs: resume.bombs, gold: resume.gold, kills: resume.kills, revived: resume.revived, downs: resume.downs, ffHits: resume.ffHits, ckUsed: resume.ckUsed, ckCd: resume.ckCd });
      p.hp = Math.max(Math.ceil(maxHp(p) * 0.25), Math.round(maxHp(p) * resume.hpf));
    } else p.hp = maxHp(p);
    game.dirty = true; game.emptySince = 0;
    // join next to a living party member if there is one
    const buddy = [...players.values()].find((q) => q.state === 0);
    placePlayer(p, !resume);
    if (resume) p.hp = Math.max(Math.ceil(maxHp(p) * 0.25), Math.round(maxHp(p) * resume.hpf)); // placePlayer adds a top-up of its own; a rejoin gets none
    if (buddy) { p.x = buddy.x + 12; p.y = buddy.y; if (circleHitsWall(p.x, p.y, PLAYER_R)) { p.x = buddy.x; p.y = buddy.y; } }
    client.player = p;
    players.set(p.id, p);
    rescaleBosses(players.size);
    send(client, {
      t: 'init', id: p.id, room: lob.name, rid: lob.id, tile: TILE, ff: FRIENDLY_FIRE, kd: KICK_IDLE_SECS, vis: VIS / TILE,
      et: ETYPES.map((e) => [e.n, e.r, e.reach, TELE(e), e.shot ? Math.round(e.shot.spd * e.shot.life) : e.charge ? Math.round(e.charge.spd * e.charge.time) : 0]),
      shop: SHOP_ITEMS.map((i) => [i.id, i.name, i.desc, i.max]), shr: SHRINE_ITEMS.map((i) => [i.id, i.name, i.desc, i.max, i.kind]), pmax: POTION_MAX, urls: lanUrls(), rl: RELICS.map((r) => [r.id, r.name, r.desc, r.col, r.ic]),
      ck: CHECKS.map((c) => [c.id, c.name, c.ab.map((a) => a.toUpperCase()).join('/'), c.desc, c.ctx || '', c.once ? 1 : 0]),
    });
    send(client, floorMsg());
    send(client, pinsMsg());
    send(client, shopMsg(p));
    send(client, shrineMsg(p));
    sendChecks(p);
    ev({ k: 'msg', text: resume ? `${p.name} (${CLASSES[cls].name}) rejoined the party` : `${p.name} (${CLASSES[cls].name}) joined the party` });
    if (renamed) send(client, { t: 'chat', pid: 0, name: '', c: 0, text: `That name is not allowed on this server, so you are ${p.name}.`, sys: 1 });
    if (game.endVotes.size) send(client, voteMsg());
    if (game.kick) send(client, kickMsg());
    sendRoster();
    return;
  }

  const p = client.player;
  if (!p) return;
  if (client.lob && client.lob !== curLob) enter(client.lob);
  if (m.t !== 'in') p.activeT = Date.now(); // anything but the constant stream of input packets counts as being here
  if (m.t === 'endrun') {
    if (game.endVotes.has(p.id)) game.endVotes.delete(p.id);
    else { game.endVotes.add(p.id); if (game.endVotes.size === 1) game.endVoteT = Date.now(); }
    if (checkEndVotes()) return;
    ev({ k: 'msg', text: game.endVotes.has(p.id) ? `${p.name} votes to end the run (${game.endVotes.size}/${voteNeed()})` : `${p.name} withdraws the vote to end the run` });
    broadcastAll(voteMsg());
    return;
  }
  if (m.t === 'kick') { handleKick(p, m); return; }
  if (m.t === 'buy') { handleBuy(p, String(m.id)); return; }
  if (m.t === 'shrine') { handleShrine(p, m); return; }
  if (m.t === 'give') { handleGive(p, m); return; }
  if (m.t === 'potion') { usePotion(p); return; }
  if (m.t === 'bomb') { p.wantBomb = true; return; }
  if (m.t === 'shopfight') { // pick a fight with the shopkeeper on purpose: the only way to get his stash on demand
    const sh = game.shop;
    if (game.phase !== 'play' || p.state !== 0 || !sh || sh.state || !nearShop(p)) return;
    ev({ k: 'msg', text: `${p.name} picks a fight with the shopkeeper!` });
    angerShopkeeper(false);
    return;
  }
  if (m.t === 'check') { doCheck(p, String(m.id)); return; }
  if (m.t === 'emote') { // emote wheel: just a short cosmetic event for everyone to see (ids are defined in the client)
    const id = m.id, now = Date.now();
    if (!Number.isInteger(id) || id < 0 || id >= EMOTE_COUNT || now - (p.emoteAt || 0) < 600) return;
    p.emoteAt = now;
    ev({ k: 'emote', pid: p.id, e: id });
    return;
  }
  if (m.t === 'pin') { // map pin: an emote icon dropped at a world position, shown on everyone's map. Pinning next to your own pin removes it.
    const id = m.id, x = Number(m.x), y = Number(m.y), now = Date.now();
    if (!Number.isInteger(id) || id < 0 || id >= EMOTE_COUNT || !Number.isFinite(x) || !Number.isFinite(y) || now - (p.pinAt || 0) < 300) return;
    p.pinAt = now;
    const px = Math.max(0, Math.min(game.W * TILE, x)), py = Math.max(0, Math.min(game.H * TILE, y));
    if (tryMark(p, id, px, py, now)) return; // pinging an enemy marks it instead of dropping a map pin
    const mine = game.pins.filter((q) => q.pid === p.id), near = mine.find((q) => Math.hypot(q.x - px, q.y - py) < 28);
    if (near) game.pins = game.pins.filter((q) => q !== near);
    else {
      if (mine.length >= PIN_MAX) game.pins = game.pins.filter((q) => q !== mine[0]);
      game.pins.push({ id: nextPinId++, pid: p.id, e: id, x: px, y: py, t: now });
    }
    broadcastAll(pinsMsg());
    return;
  }
  if (m.t === 'cf') { client.cf = m.on ? 1 : 0; return; } // hide bad language in my chat (see CENSOR)
  if (m.t === 'chat') { // typed chat, shown in everyone's notification feed and above the speaker's head
    const text = String(m.text == null ? '' : m.text).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    if (!text) return;
    const now = Date.now();
    p.chatT = (p.chatT || []).filter((t) => now - t < 8000);
    if (p.chatT.length >= 5) { send(client, { t: 'chat', pid: 0, name: '', c: 0, text: 'Slow down, you are sending messages too fast.', sys: 1 }); return; }
    p.chatT.push(now);
    const masked = maskBad(text); // everyone gets the masked text when the server enforces it, or when they asked to hide bad language
    for (const q of players.values()) send(q.client, { t: 'chat', pid: p.id, name: p.name, c: p.cls, text: CENSOR_ON || q.client.cf ? masked : text });
    return;
  }
  if (m.t === 'in') {
    const axis = (x) => (Number.isFinite(x) ? Math.max(-1, Math.min(1, Math.round(x * 100) / 100)) : 0); // keys send -1/0/1, a touch stick sends any direction; the speed is the same either way (the tick normalises it)
    p.input.mx = axis(Number(m.mx));
    p.input.my = axis(Number(m.my));
    const a = Number(m.a);
    if (Number.isFinite(a)) p.input.a = a;
    p.input.f = m.f ? 1 : 0;
    if (p.input.mx || p.input.my || m.f || m.ab || m.s) p.activeT = Date.now();
    p.input.ab = m.ab ? 1 : 0;
    p.input.s = m.s ? 1 : 0;
    if (m.s) p.sTap = 1;
    if (m.ab) p.abTap = 1; // latched until the next tick, so a quick tap is not lost between two input packets
  } else if (m.t === 'qte') qtePress(p, Number(m.q));
}

// Ping an enemy to call it out: it takes MARK_BONUS more damage from everyone for MARK_SECS. One mark per player (a new one moves it).
const partySees = (x, y) => { const vis2 = VIS2 * M().vis * M().vis; for (const v of players.values()) if (v.state < 2 && (v.x - x) ** 2 + (v.y - y) ** 2 <= vis2 && los(v.x, v.y, x, y)) return true; return false; };
function tryMark(p, emote, x, y, now) {
  if (game.phase !== 'play' || p.state !== 0 || now - p.markAt < MARK_GAP) return false;
  let best = null, bd = 1e9;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d <= ETYPES[e.type].r + 16 && d < bd && partySees(e.x, e.y)) { best = e; bd = d; }
  }
  if (!best) return false;
  p.markAt = now;
  const fresh = !(best.mark && best.mark.by === p.id);
  for (const e of game.enemies) if (e !== best && e.mark && e.mark.by === p.id) e.mark = null;
  best.mark = { by: p.id, t: MARK_SECS, emote };
  if (fresh) { p.stat.marks++; ev({ k: 'msg', text: `${p.name} marked the ${ETYPES[best.type].n}: +${Math.round((MARK_BONUS - 1) * 100)}% damage on it` }); }
  return true;
}
function pinsMsg() { return { t: 'pins', l: game.pins.map((q) => [q.id, q.pid, q.e, Math.round(q.x), Math.round(q.y)]) }; }

function onClose(client) {
  if (client.closed) return;
  client.closed = true;
  const p = client.player;
  if (p) {
    if (client.lob) enter(client.lob);
    players.delete(p.id);
    rescaleBosses(players.size);
    if (p.tok) parked.set(p.tok, { t: Date.now(), name: p.name, cls: p.cls, up: p.up, sh: p.sh, stat: p.stat, potions: p.potions, relics: p.relics, bombs: p.bombs, gold: p.gold, kills: p.kills, revived: p.revived, downs: p.downs, ffHits: p.ffHits, ckUsed: p.ckUsed, ckCd: p.ckCd, hpf: p.state === 0 ? p.hp / maxHp(p) : 0.3 });
    if (!players.size) game.emptySince = Date.now();
    if (game.pins.some((q) => q.pid === p.id)) { game.pins = game.pins.filter((q) => q.pid !== p.id); broadcastAll(pinsMsg()); }
    game.fields.delete(p.id);
    if (!client.kicked) ev({ k: 'msg', text: `${p.name} left the party` });
    sendRoster();
    if (game.kick && !client.kicked) { if (!checkKick()) broadcastAll(kickMsg()); }
    if (game.endVotes.has(p.id) || game.endVotes.size) { game.endVotes.delete(p.id); if (!checkEndVotes()) broadcastAll(voteMsg()); }
  }
}

// ---------- HTTP + upgrade ----------
const pwOk = (given) => {
  const h = (x) => crypto.createHash('sha256').update(String(x == null ? '' : x)).digest();
  return crypto.timingSafeEqual(h(given), h(PASSWORD));
};
let page = null; // index.html, read once and gzipped (it is large); re-read if the file changes
function getPage() {
  const file = path.join(__dirname, 'index.html'), st = fs.statSync(file);
  if (!page || page.mtime !== st.mtimeMs) { const raw = fs.readFileSync(file); page = { mtime: st.mtimeMs, raw, gz: require('zlib').gzipSync(raw, { level: 9 }) }; }
  return page;
}
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') {
    let pg; try { pg = getPage(); } catch { res.writeHead(500); res.end('index.html missing'); return; }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : gz ? pg.gz : pg.raw);
  } else if (url === '/healthz') { // for the host's health check
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, v: VERSION, vs: VERSION_SRC, ve: VERSION_ERR, up: Math.round(process.uptime()), players: [...lobbies.values()].reduce((a, l) => a + l.players.size, 0), rooms: lobbies.size, floor: lobbies.get('main').game.depth, lb: LB_ON ? (lb.lastErr ? 'error' : 'ok') : 'off' }));
  } else if (url === '/leaderboard') {
    const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    if (!LB_ON) { res.writeHead(200, h); res.end('{"enabled":false}'); return; }
    lbRead().then((d) => { res.writeHead(200, h); res.end(JSON.stringify({ enabled: true, min: LB_MIN_DEPTH, runs: d.runs, speed: d.speed, heroes: d.heroes })); },
      () => { res.writeHead(502, h); res.end('{"enabled":true,"error":"The leaderboard is not reachable right now."}'); });
  } else if (url === '/party') { // the lobby shows who is already playing as what
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    let asked = ''; try { asked = new URL(req.url, 'http://x').searchParams.get('room') || ''; } catch { /* odd url */ }
    const lob = lobbies.get(asked ? roomSlug(asked) : 'main'); if (lob) enter(lob);
    res.end(JSON.stringify({ n: lob ? classCounts() : CLASSES.map(() => 0), total: lob ? players.size : 0, gone: lob ? 0 : 1, room: lob ? lob.id : '', rooms: [...lobbies.values()].map((l) => [l.id, l.name, l.players.size, l.game.depth, l.perm ? 1 : 0]), mr: MAX_ROOMS, cn: CENSOR_ON ? 1 : 0, cfa: censor ? 1 : 0, bad: CENSOR_ON && asked && isBad(asked) ? 1 : 0, max: MAX_PLAYERS, v: VERSION, pw: PASSWORD ? 1 : 0, reset: EMPTY_RESET_SECS, afk: AFK_MINUTES, lb: LB_ON ? 1 : 0 }));
  } else { res.writeHead(404); res.end('Not found'); }
});

const allClients = new Set(), ipCount = new Map();
const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const origin = req.headers.origin; // only pages served from this very site may open a game connection
  if (origin && req.headers.host) { let oh = ''; try { oh = new URL(origin).host; } catch { /* malformed */ } if (oh !== req.headers.host) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; } }
  const ip = clientIp(req);
  if ((ipCount.get(ip) || 0) >= MAX_CONN_PER_IP) { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
  ipCount.set(ip, (ipCount.get(ip) || 0) + 1);
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);
  const client = { socket, player: null, closed: false, ip, t0: Date.now(), lastRx: Date.now() };
  allClients.add(client);
  let buf = Buffer.alloc(0);
  let frags = [];

  socket.on('data', (chunk) => {
    client.lastRx = Date.now();
    buf = Buffer.concat([buf, chunk]);
    if (buf.length > 1 << 17) { socket.destroy(); return; }
    for (;;) {
      if (buf.length < 2) break;
      const fin = !!(buf[0] & 0x80);
      const op = buf[0] & 0x0f;
      const masked = !!(buf[1] & 0x80);
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) break; len = buf.readUInt32BE(2) * 4294967296 + buf.readUInt32BE(6); off = 10; }
      if (!masked || len > 65536) { socket.destroy(); return; }
      if (buf.length < off + 4 + len) break;
      const mask = buf.subarray(off, off + 4);
      const data = Buffer.alloc(len);
      for (let i = 0; i < len; i++) data[i] = buf[off + 4 + i] ^ mask[i & 3];
      buf = buf.subarray(off + 4 + len);

      if (op === 8) { socket.end(frame(8, Buffer.alloc(0))); return; }
      if (op === 9) { socket.write(frame(10, data)); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) frags = [data]; else if (op === 0) frags.push(data);
      if (fin) {
        const text = Buffer.concat(frags).toString('utf8');
        frags = [];
        onMessage(client, text);
      }
    }
  });
  const gone = () => { if (allClients.delete(client)) { const n = (ipCount.get(ip) || 1) - 1; if (n > 0) ipCount.set(ip, n); else ipCount.delete(ip); } onClose(client); };
  socket.on('end', () => socket.end()); // http sockets are half-open by default: when the peer hangs up without a close frame, hang up too
  socket.on('close', gone);
  socket.on('error', () => { gone(); socket.destroy(); });
});

// Keep-alive: ping everyone so proxies do not close quiet connections, and drop connections that have gone silent (a sleeping phone would otherwise stay in the
// party as a ghost, and the stairs wait for every living player).
setInterval(() => {
  const now = Date.now();
  for (const c of [...allClients]) {
    if (now - c.lastRx > CONN_TIMEOUT_MS || (!c.player && !c.ended && now - c.t0 > Math.min(20000, CONN_TIMEOUT_MS))) { c.socket.destroy(); continue; }
    if (!c.socket.destroyed && c.socket.writable) c.socket.write(frame(9, Buffer.alloc(0)));
  }
}, Math.max(1000, Math.min(10000, CONN_TIMEOUT_MS / 3)));
function shutdown() { // the host sends SIGTERM before it stops or redeploys the service
  try { for (const c of allClients) send(c, { t: 'shutdown' }); } catch { /* nothing to tell */ }
  setTimeout(() => process.exit(0), 400);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('uncaughtException', (err) => console.error('uncaught:', err));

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
