// ---------- config ----------
export const PORT = Number(process.env.PORT) || 3000;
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
export const envNum = (k, d) => { const v = Number(process.env[k]); return process.env[k] !== undefined && process.env[k] !== '' && Number.isFinite(v) ? v : d; };
export const PASSWORD = process.env.ROOM_PASSWORD || '';
// When the client is hosted elsewhere (for example Cloudflare Pages), list the
// public site origin(s) here so its API fetches and WebSocket upgrade are allowed.
// Comma-separated, e.g. ALLOWED_ORIGINS=https://crypt.pages.dev,https://crypt.example.com
export const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
export const EMPTY_RESET_SECS = envNum('EMPTY_RESET_SECS', 120);
export const AFK_MINUTES = envNum('AFK_MINUTES', 8);
export const MAX_CONN_PER_IP = envNum('MAX_CONN_PER_IP', 16);
export const CONN_TIMEOUT_MS = envNum('CONN_TIMEOUT_SECS', 30) * 1000; // a connection that has sent nothing for this long is dropped (phone asleep, wifi gone)
export const END_VOTE_MS = 30000, PARK_MS = 10 * 60000;
export const KICK_IDLE_SECS = envNum('KICK_IDLE_SECS', 60), KICK_VOTE_MS = 30000, KICK_BAN_MS = 5 * 60000, KICK_COOL_MS = 20000;
export const kickBans = new Map(); // token -> time until which a voted-out player cannot rejoin
export const FRIENDLY_FIRE = !/^(0|off|false|no)$/i.test(process.env.FRIENDLY_FIRE || 'off');
export const DEBUG = !!process.env.DEBUG;
export const MAX_PLAYERS = 8;
export const FF_MULT = 0.5; // friendly-fire damage multiplier

export const TILE = 32;
export const TICK = 30;
export const DT = 1 / TICK;
export const PLAYER_R = 9;
export const VIS = 8 * TILE;
export const VIS2 = VIS * VIS;

export const CLASSES = [
  { id: 'warrior', name: 'Warrior', hp: 140, spd: 120, dmg: 28, range: 40, arc: 1.75, cd: 0.5, kb: 130, abcd: 7, cd2: 1.8 },   // sword + whirlwind
  { id: 'rogue', name: 'Rogue', hp: 90, spd: 150, dmg: 14, range: 30, arc: 1.2, cd: 0.22, kb: 50, abcd: 6, cd2: 1.1 },        // dagger + shadowstep (dash that rolls Stealth)
  { id: 'cleric', name: 'Cleric', hp: 110, spd: 125, dmg: 18, range: 36, arc: 1.6, cd: 0.45, kb: 80, abcd: 9, cd2: 1.5 },     // mace + healing pulse
  { id: 'ranger', name: 'Ranger', hp: 95, spd: 130, dmg: 18, range: 0, arc: 0, cd: 0.45, kb: 60, abcd: 6, cd2: 1.3, ranged: true }, // bow + volley
  { id: 'lancer', name: 'Lancer', hp: 120, spd: 122, dmg: 24, range: 58, arc: 0.5, cd: 0.55, kb: 90, abcd: 6, cd2: 5.5 },        // long spear + piercing lunge
  { id: 'mage', name: 'Mage', hp: 80, spd: 125, dmg: 22, range: 0, arc: 0, cd: 0.7, kb: 40, abcd: 6, cd2: 3.0, ranged: true, bolt: true }, // arcane bolt + fire / lightning / ice cycle
  { id: 'bard', name: 'Bard', hp: 95, spd: 128, dmg: 15, range: 0, arc: 0, cd: 0.4, kb: 40, abcd: 0.8, cd2: 4.5, ranged: true, note: true }, // piercing notes + songs (hold the ability key and play a sequence of arrows) + shriek
  { id: 'artificer', name: 'Artificer', hp: 105, spd: 124, dmg: 21, range: 32, arc: 1.5, cd: 0.45, kb: 90, abcd: 2.5, cd2: 2.5 },       // wrench + gadgets built from scrap + salvage
];
// ---- Raiders: a second team of four classes of their own (see game/raid.js). Lower health and damage than the heroes, with a sabotage tool each. ----
CLASSES.push(
  { id: 'cutpurse', name: 'Cutpurse', hp: 70, spd: 150, dmg: 11, range: 28, arc: 1.3, cd: 0.26, kb: 40, abcd: 8, cd2: 7, raider: true },      // dagger + smoke bomb + snatch (steals gold)
  { id: 'brigand', name: 'Brigand', hp: 108, spd: 116, dmg: 18, range: 34, arc: 1.6, cd: 0.5, kb: 90, abcd: 8, cd2: 9, raider: true },        // club + grapple chain (drags the fallen away) + net
  { id: 'saboteur', name: 'Saboteur', hp: 80, spd: 130, dmg: 11, range: 0, arc: 0, cd: 0.5, kb: 30, abcd: 6, cd2: 10, ranged: true, raider: true }, // throwing knives + snares + jamming gadgets
  { id: 'hexer', name: 'Hexer', hp: 68, spd: 126, dmg: 12, range: 0, arc: 0, cd: 0.55, kb: 30, abcd: 9, cd2: 11, ranged: true, raider: true },  // hex bolts + Hex (halves healing) + Wail (breaks casts), and a Warhorn aura
);
export const CLS_BARD = 6, CLS_ARTIFICER = 7, PARTY_CLASSES = 8, CLS_CUTPURSE = 8, CLS_BRIGAND = 9, CLS_SABOTEUR = 10, CLS_HEXER = 11;
export const RAID_ODDS = 1 / 2, RAID_MIN_DEPTH = 2, RAID_MIN_PARTY = 1, RAID_MIN_RAIDERS = 1, RAID_DELAY = [40, 70], RAID_TIME = 300; // a raid: chance per floor, floors it can start on, the smallest party and raiding party, delay after the floor starts (s), time limit (s)
export const PVP = 0.6; // damage between the two teams
export const BOX_GOLD = 0.25, BOX_BASE = 15, BOX_R = 18, BOX_SLOW = 0.75, BOX_SLOW_THIEF = 0.9, CAMP_R = 46; // strongbox: share of the party's gold (plus a little per floor), pick-up reach, carrier's speed, the Cutpurse's speed, how close to the camp counts as home
export const HOSTAGE_TIME = 60, HOSTAGE_RANSOM = 0.15, CAGE_R = 34, HOSTAGE_REACH = 38; // a caged hostage is freed after this long, at this share of their gold
export const HORN_R = 150, HORN_SPD = 1.12; // the Hexer's Warhorn: allied raiders nearby move faster
export const SMOKE_R = 64, SMOKE_T = 5, SNARE_MAX = 3, SNARE_R = 15, SNARE_ROOT = 1.3, SNARE_SLOW = 3, JAM_R = 110, JAM_T = 6, NET_R = 50, NET_ROOT = 1.5, HEX_T = 6, WAIL_R = 112, WAIL_SILENCE = 2.5, ROOT_SLOW = 0.6;
export const SHRIEK_MSG_MAX = 28; // the line a Bard's Shriek shows above their head (visual only)
// Bard: a song is a sequence of four arrow keys played while the ability key is held (0 up, 1 right, 2 down, 3 left). You cannot move while you play. A wrong key makes you stumble.
// Each song buffs (or, for Discord, debuffs) everyone within BARD_R of the Bard for a while and has its own cooldown. The buff factors are mirrored in the client's songbook text.
export const BARD_R = 170, NOTE_SPD = 330, NOTE_LIFE = 0.55, NOTE_PIERCE = 1, STUMBLE = 0.35;
export const SONGS = [
  { id: 'hymn', name: 'Battle Hymn', seq: [0, 0, 1, 2], cd: 12, dur: 10, col: '#ff7a5a', desc: '+30% damage' },
  { id: 'step', name: 'Quickstep', seq: [1, 3, 1, 0], cd: 12, dur: 10, col: '#7dffa0', desc: '+25% move and attack speed' },
  { id: 'aria', name: 'Aegis Aria', seq: [2, 2, 3, 1], cd: 14, dur: 8, col: '#8fd0ff', desc: '30% less damage taken' },
  { id: 'discord', name: 'Discord', seq: [3, 2, 0, 0], cd: 12, dur: 6, col: '#c77dff', desc: 'enemies slowed 40% and take 25% more damage' },
];
export const SONG_DMG = 1.3, SONG_HASTE = 1.25, SONG_GUARD = 0.7, DISCORD_SLOW = 0.6, DISCORD_VULN = 1.25;
export const SHRIEK_RANGE = 92, SHRIEK_ARC = 1.7, SHRIEK_DMG = 0.5, SHRIEK_KB = 220, SHRIEK_STUN = 0.5;
// Artificer: kills drop scrap (only while an Artificer is in the party): Cogs, Coils and Crystals. Up to BAG_MAX are kept in the satchel, and E assembles everything in it
// into a gadget; what it becomes depends on the mix. Its wrench repairs gadgets, and Q dismantles one for half the parts back.
// Dragging: hold the drag key next to a downed or dead teammate, or one who has been idle for DRAG_IDLE_SECS, to pull them along
export const DRAG_REACH = 40, DRAG_GAP = 34, DRAG_BREAK = 72, DRAG_IDLE_SECS = 15, DRAG_SLOW = 0.65, DRAG_SPEED = 190;
export const GATHER_R = 90, GATHER_ARC = 1.5, GATHER_NEAR = 24; // Q gathers scrap (and salvages a gadget) in a cone in front of you, plus anything right at your feet
export const STARTER_LIFE = 45; // every Artificer starts each floor with a free Sentry (3 parts' worth) that lasts this long
// Gadgets follow their builder when nothing is awake nearby, and can be carried (hold the drag key next to one): they keep working, but the wrench stays down
export const FOLLOW_SPEED = 150, FOLLOW_GAP = 40, FOLLOW_COMBAT_R = 240, FOLLOW_TELE = 420, CARRY_REACH = 48;
export const BAG_MAX = 8, BAG_MIN = 3, SCRAP_RATE = 0.25, GADGET_MAX = 3, REPAIR_SECS = 3;
export const GADGETS = ['Sentry', 'Stun Coil', 'Ward Pylon', 'Mortar']; // by dominant part (Cog, Coil, Crystal); a balanced mix of all three makes a Mortar
export const SENTRY_RANGE = 230, SENTRY_GAP = 0.75, SENTRY_DMG = 0.45, COIL_R = 85, COIL_GAP = 1.1, COIL_DMG = 0.4, COIL_STUN = 0.35, PYLON_R = 100, PYLON_WARD = 0.75, MORTAR_RANGE = 300, MORTAR_GAP = 2.4, MORTAR_FUSE = 0.7, MORTAR_R = 52, MORTAR_DMG = 1.1;
export const CLS_LANCER = 4, CLS_MAGE = 5;
// Lancer's lunge: a piercing charge that goes further for every enemy it hits
export const LUNGE_BASE = 110, LUNGE_PER_HIT = 65, LUNGE_MAX = 520, LUNGE_SPD = 560;
// Skewer: the first enemy the lunge hits is carried on the spear; slamming it into a wall is a critical hit and cuts the Lancer's cooldowns
export const SKEWER_CRASH = 2.4, SKEWER_CD_LEFT = 0.35, SKEWER_STUN = 1.2, SKEWER_RELEASE_STUN = 0.7;
export const LUNGE_TURN = 5.2; // rad/s: how fast you can steer the Lancer's lunge with the mouse (about 300 degrees per second)
// Mage: frost nova radius (mirrored in the client), how long it freezes, and the bolt's splash
export const NOVA_R = 100, NOVA_FREEZE = 2.5, BOLT_SPLASH = 38;
// Mage ability cycle: every cast uses the next element (fire, lightning, ice) and then rotates
export const FIRE_SPD = 300, FIRE_LIFE = 1.15, FIRE_R = 64, BURN_TIME = 3, BURN_TICK = 0.5;
export const ZAP_RANGE = 300, ZAP_CONE = 0.75, ZAP_JUMP = 150, ZAP_JUMPS = 4, ZAP_STUN = 0.6;
export const ELEMENTS = ['Fireball', 'Chain Lightning', 'Frost Nova'];
// Cleric prayer (a timing minigame): a ring closes on a target; press the ability key again when it lines up. All times are fractions of QTE_DUR.
export const QTE_DUR = 1.2, QTE_AT = 0.75, QTE_PERFECT = 0.09, QTE_GOOD = 0.2;
// Secondary attacks (Q / middle-click). Every class has its own cooldown (CLASSES[].cd2), longer than its primary attack. Damage factors are multiples of the class's base damage.
export const BASH_RANGE = 38, BASH_ARC = 1.5, BASH_KB = 380, BASH_DMG = 0.5;            // Warrior: shield bash, big knockback and little damage
export const DAGGER_SPD = 540, DAGGER_LIFE = 0.62, DAGGER_DMG = 1.5;                      // Rogue: thrown dagger, about an arrow's reach
export const HOLY_SPD = 360, HOLY_LIFE = 0.85, HOLY_DMG = 1.1, HOLY_HEAL = 16, HOLY_HEAL_LVL = 2; // Cleric: holy bolt, heals hurt allies it touches, damages enemies
export const SLASH_RANGE = 36, SLASH_ARC = 1.7, SLASH_DMG = 0.9, LODGE_DMG = 0.55, LODGE_MAX = 6, LODGE_TIME = 8; // Ranger: short sword, plus damage for every lodged arrow it pulls out
export const FLASK_RANGE = 175, FLASK_TIME = 0.5, FLASK_DMG = 0.7, POOL_R = 52, POOL_TIME = 4.5, POOL_TICK = 0.5, POOL_DMG = 0.4, POOL_BURN = 1.4; // Lancer: molotov leaves a pool of fire (POOL_R is mirrored in the client)
export const FLAME_TIME = 0.8, FLAME_RANGE = 120, FLAME_ARC = 0.64, FLAME_DMG = 0.55;     // Mage with fire: a flamethrower (damage every 0.2 s)
export const BLAST_RANGE = 320, BLAST_DMG = 1.2, BLAST_STUN = 0.35;                       // Mage with lightning: a hitscan bolt through everything in a line
export const ICICLES = 5, ICICLE_SPD = 520, ICICLE_LIFE = 0.45, ICICLE_DMG = 0.5, CHILL_HITS = 3; // Mage with ice: a spray of icicles; three hits freeze
export const MAGE_CD2 = [3.5, 2.5, 3.0];                                                  // the Mage's secondary cooldown depends on the element
// Hidden players (Stealth) are ignored by awake monsters farther away than this (tiles); bosses see further
export const STEALTH_SEE = 3, STEALTH_SEE_BOSS = 5;
// DnD-style ability modifiers per class (index matches CLASSES) and the checks each class is trained in
export const CLASS_STATS = [
  { str: 3, dex: 0, con: 2, int: -1, wis: 0, cha: 1, prof: ['intimidate'] },            // warrior
  { str: 0, dex: 3, con: 0, int: 1, wis: 1, cha: 2, prof: ['stealth', 'haggle'] },        // rogue
  { str: 1, dex: 0, con: 1, int: 0, wis: 3, cha: 2, prof: ['insight', 'haggle'] },        // cleric
  { str: 0, dex: 3, con: 1, int: 1, wis: 2, cha: -1, prof: ['insight', 'stealth'] },      // ranger
  { str: 2, dex: 1, con: 2, int: 0, wis: 1, cha: 1, prof: ['intimidate', 'haggle'] },     // lancer
  { str: -1, dex: 1, con: 0, int: 3, wis: 2, cha: 1, prof: ['insight', 'intimidate'] },   // mage
  { str: -1, dex: 1, con: 0, int: 1, wis: 1, cha: 3, prof: ['haggle', 'insight'] },        // bard
  { str: 1, dex: 1, con: 1, int: 3, wis: 0, cha: -1, prof: ['insight', 'stealth'] },       // artificer
];
export const ARROW_SPEED = 440;
export const ARROW_LIFE = 0.7; // ~9.6 tiles of range: a little past what the party can see

// bombs (BOMB_R is mirrored in the client). Tile codes in game.grid: 0 floor, 1 wall, 2 rock (solid, breakable, see-through), 3 cracked secret wall (looks like a wall until bombed)
export const BOMB_FUSE = 1.6, BOMB_R = 77, BOMB_DMG = 70, BOMB_CAP = 9, BOMB_START = 3, BOMB_MAX_LIVE = 3;


export const EMOTE_COUNT = 8, CHAT_MAX = 120; // the emote wheel has 8 slots (the labels live in the client)
export const PIN_MAX = 3, PIN_LIFE = 120000;  // map pins: how many each player may have out at once, and how long they last (ms)
let nextPinId = 1;
export const allocPinId = () => nextPinId++;
export const STAIR_R = 34; // everyone must stand this close to the stairs to descend (was 80, about 2.5 tiles)

// Cleric: a perfect Prayer leaves consecrated ground that mends allies standing in it (and holds off bleeding out); the holy bolt raises a downed ally from a distance
export const SANCT_R = 78, SANCT_TIME = 7, SANCT_HEAL = 7, SANCT_HEAL_LVL = 0.7, HOLY_REVIVE_HP = 0.3;
// Ranger: tap to shoot as before; hold the attack and the bow is drawn (after DRAW_DELAY), release for a heavier, piercing arrow. Three lodged arrows pin an enemy in place
export const DRAW_DELAY = 0.28, DRAW_MIN = 0.35, DRAW_FULL = 1.0, DRAW_SLOW = 0.7, DRAW_DMG = 2.4, DRAW_SPD = 1.5, DRAW_PIERCE = 3;
export const PIN_LODGE = 3, PIN_TIME = 1.6, PIN_ICD = 5;
// Rogue: a kill within SHADOW_CHAIN seconds of a Shadowstep readies it again
export const SHADOW_CHAIN = 2.5;
// Warrior: tap Q to bash as before; hold it for SHIELD_HOLD and the shield comes up. It soaks projectiles and cuts blows from the front (SHIELD_HALF either side of where you aim);
// what it soaks fills a meter (SHIELD_CAP of your max health) and when that is full the shield breaks for SHIELD_LOCK seconds
export const SHIELD_HOLD = 0.2, SHIELD_HALF = 1.05, SHIELD_MELEE = 0.3, SHIELD_PROJ = 0.5, SHIELD_SLOW = 0.6, SHIELD_KB = 0.3, SHIELD_CAP = 0.8, SHIELD_REGEN = 0.25, SHIELD_LOCK = 2;

// Room goals: objectives that vary what a floor asks of the party (game/goals.js)
export const GOAL_ODDS = 0.8, GOAL_MAX = 2, GOAL_MIN_DEPTH = 2;
export const HOARD_R = 44, HOARD_OPEN = 1.2, HOARD_TIME = 40, HOARD_WAVE = 7; // the cursed hoard: stand by the chest, then survive
export const CAPTIVE_R = 46, CAPTIVE_FREE = 3; // the captive: stand by the cage for this long, then the guards return
export const SHARD_N = 3, SHARD_R = 24; // the shard hunt
export const BOUNTY_HP = 3.4, BOUNTY_DMG = 1.35; // the bounty: a champion with this much more health and bite

// Skirmish: team versus team in an arena, any of the twelve classes (game/skirmish.js)
export const SK_MAX = 16, SK_LEVEL = 4, SK_TIME = 480, SK_COUNTDOWN = 5, SK_OVER = 14; // players per room, the fixed level everyone fights at, round length (s), countdown (s) and how long the result stays up (s)
export const SK_LIMIT = [0, 0, 30, 36, 42]; // points to win, by number of teams
export const SK_DOWN = 5, SK_RESPAWN = 3, SK_SAFE = 2.2; // a fallen fighter can be picked up for SK_DOWN seconds, then returns at their base after SK_RESPAWN (and is untouchable for SK_SAFE)
export const SK_CP_R = 66, SK_CP_RATE = 2, SK_REGEN_AFTER = 4, SK_REGEN = 0.025, SK_PART_EVERY = 4; // the control point: its radius and seconds per point; out-of-combat regeneration; the Artificer's scrap trickle
export const SK_COLS = ['#ff5a5a', '#4da3ff', '#5fdc7a', '#ffd34d'], SK_NAMES = ['Red', 'Blue', 'Green', 'Gold'];
