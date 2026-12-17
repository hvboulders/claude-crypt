// Shared mutable client state. Classic scripts share one global lexical scope,
// so these bindings are visible to every file loaded after this one.
let cfOn = false, cfLocked = false, roomBad = false, cfAvail = false;
try { cfOn = localStorage.getItem('crypt_cf') === '1'; } catch { /* private mode */ }
let joinRoom = 'Main', myRid = 'main', roomList = [], roomMax = 3, roomsSeen = false;
let ws = null, joined = false, myId = null, FF = true, selCls = 0;
let runEnded = false, reconnecting = false, reconnSince = 0, reconnTimer = 0, sockGen = 0, myCls = null, joinName = '', joinCls = 0, PW = '', srvPw = false;
const RECONN_MAX_MS = 90000; // a free host can take a minute or so to wake up
let voteV = [], voteNeed = 0, endArm = 0;
let kickD = 0, idleL = [], kickV = null; // vote kick: the idle threshold (0 = off), who is idle [id, seconds], and the running vote
const store = { get(k) { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } } };
const newTok = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };
let TOK = store.get('crypt_tok'); if (!/^[\w-]{8,40}$/.test(TOK)) { TOK = newTok(); store.set('crypt_tok', TOK); }
let ET = [], RELIC_DEF = {}, RELIC_ORDER = [];
let W = 0, H = 0, grid = null, seen = null, vis = null;
const players = new Map(), enemies = new Map();
let xroads = null, xvotes = [0, 0, 0]; // the Crossroads: [id, name, palette, tagline, x, y] per portal; votes for each and the hold-still progress 0-1
let gadgets = [], gadgetsT = 0, bardFx = 0;
let sanct = []; // consecrated ground: [x, y, r, fraction left]
const gview = new Map(); // gadget id -> { x, y, tx, ty }: where it is drawn, eased toward the latest snapshot like players and enemies are
let drags = [], draggable = new Set(), touchDrag = false; // dragging: [dragger, dragged] pairs, who could be dragged, and the touch drag button state
let loot = [], stairs = null, stairsSeen = false, arrows = [], arrowsT = 0, eshots = [], eshotsT = 0;
let biome = null, hazards = [], hzState = new Map(); // biome: [id, name, palette, tagline]; hazards: [kind 0 mire / 1 vent, x, y, r]; hzState: vent index -> [stage, progress]
let flasks = [], pools = [], bombs = [], bombsT = 0, crack = new Set(), shake = 0, mmSec = null;
const BOMB_R = 77; // mirrors the server
const POOL_R = 52; // the Lancer molotov's fire pool (mirrors the server)
let CKS = [], ckInfo = {}, ckEnd = {}, ckOpen = false, ckEls = {}, ckNoteEl = null, ckNoteT = 0, shopState = 0, pings = new Set(), myDisc = 0;
let roster = [], depth = 1, level = 1, xp = 0, xpn = 1, phase = 0, phaseMsg = '';
let bannerText = '', bannerUntil = 0, lastHp = null, flash = 0;
let fx = [], floaters = [], particles = [];
let cam = { x: 0, y: 0 };
let INVITE = '';
let CAT = [], shopItems = [], shopStash = [], shopFightArm = 0, tele = [], shopPos = null, shopOpen = false, shopNote = '', shopNoteOk = true, shopNoteT = 0, myGold = 0;
const SHOP_OPEN = 64, SHOP_KEEP = 76;
let SHR_CAT = [], POT_MAX = 2, shrRows = [], shrBank = 0, shrOpen = false, shrNote = '', shrNoteOk = true, shrNoteT = 0, shrines = [], myPots = 0;
let lastRunDaily = false, joinDaily = false, dailyKey = '', dailyInfo = null; // the Daily run: the day the server is on, and how the day's room looks right now
let goalDefs = [], glSt = new Map(); // room goals: static layout (floor message) + live state [state, progress, a, b] (snapshots)
let puzDefs = [], pzSt = new Map(), pzHint = new Set(); // co-op puzzles: static layout (floor message) + live state [state, progress, mask] (snapshots)
const RITE_MIN = 2;
const SHR_ICON = { skin: '🪨', luck: '🪙', phoenix: '🔥', rubbing: '🗺️', bless: '✨', spring: '⛲' };
let myTeam = 0, raid = null, raidWait = 0, smokes = [], snares = [], raidNote = null; // my team (0 heroes, 1 raiders), the raid in progress [see rd in the snapshot], whether I am waiting for a raid, smoke clouds, snares (raiders only), the end-of-raid result
let raidOpts = { on: 1, party: 0, raiders: 0, open: 0, rc: [0, 0, 0, 0] }, wantRaids = true, joinAsRaider = false, selRcls = 8; // the lobby's raid slot info and room options

let tstMode = false, tstS = null; // the testing room: are we in it, and the latest meter message
let skMode = false, skCls = -1, skTeamSel = -1, skNew = 2, myTeamSk = -1, skS = null, skFlo = null, skRes = null; // Skirmish: the lobby's mode, my class pick (-1 auto, 0-11), preferred team (-1 auto), team count for a new room, my team, latest snapshot ks, floor ks (arena), round result
