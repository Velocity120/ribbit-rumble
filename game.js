/* Ribbit Rumble v1.7.0 - production bundle (22 modules). Original code and assets. */

/* ---- src/core.js ---- */
/* RIBBIT RUMBLE - core: namespace, constants, utils, storage, settings */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  RR.VERSION = '1.7.0';
  RR.W = 640; RR.H = 360;            // internal resolution (16:9)
  RR.TILE = 16; RR.COLS = 40; RR.ROWS = 22;
  RR.OY = 4;                          // vertical offset of the playfield on screen
  RR.DT = 1 / 60;

  RR.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  RR.sign = function (v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); };
  RR.lerp = function (a, b, t) { return a + (b - a) * t; };
  RR.dist = function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); };

  // deterministic RNG (mulberry32)
  RR.makeRng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // ---------- storage (localStorage with in-memory fallback) ----------
  var mem = {};
  RR.storage = {
    get: function (key, def) {
      try {
        var raw = (root.localStorage ? root.localStorage.getItem(key) : mem[key]);
        if (raw === null || raw === undefined) return def;
        return JSON.parse(raw);
      } catch (e) { return def; }
    },
    set: function (key, val) {
      var raw = JSON.stringify(val);
      mem[key] = raw;
      try { if (root.localStorage) root.localStorage.setItem(key, raw); } catch (e) { /* ignore */ }
    }
  };

  // ---------- settings ----------
  // default pad layout: A jump, X shoot/use, Y grab/throw, B croak, LB strafe, RB ragdoll, Menu pause (crouch = hold down)
  RR.DEFAULT_MAP = { jump: 0, fire: 2, grab: 3, taunt: 1, strafe: 4, ragdoll: 5, pause: 9 };
  RR.MAP_VERSION = 2;
  RR.DEFAULT_SETTINGS = {
    master: 8, music: 5, sfx: 9,        // 0..10
    shake: true, vibration: true, fullscreen: false,
    camera: true,                       // dynamic camera: zoom in on the area where the frogs are
    croakSound: 'quack',                // B button sound: 'quack' (duck) or 'ribbit' (frog)
    perfMode: false, safeArea: 0,       // safe area in percent (0..10)
    showFps: false, resolution: 'AUTO', // AUTO | 720P | 1080P
    mapVer: 2,
    map: { jump: 0, fire: 2, grab: 3, taunt: 1, strafe: 4, ragdoll: 5, pause: 9 }
  };
  var SKEY = 'ribbit-rumble-settings-v1';
  RR.settings = {};
  RR.loadSettings = function () {
    var s = RR.storage.get(SKEY, {}) || {};
    var d = RR.DEFAULT_SETTINGS, k;
    RR.settings = {};
    for (k in d) RR.settings[k] = (s[k] !== undefined && typeof s[k] === typeof d[k]) ? s[k] : d[k];
    // a mapping saved with an older layout is replaced by the current defaults
    var m = {}, old = s.mapVer !== RR.MAP_VERSION;
    for (k in RR.DEFAULT_MAP) m[k] = (!old && s.map && typeof s.map[k] === 'number') ? s.map[k] : RR.DEFAULT_MAP[k];
    RR.settings.map = m; RR.settings.mapVer = RR.MAP_VERSION;
    return RR.settings;
  };
  RR.saveSettings = function () { RR.storage.set(SKEY, RR.settings); };

  // ---------- persistent statistics ----------
  var STKEY = 'ribbit-rumble-stats-v1';
  RR.loadStats = function () { return RR.storage.get(STKEY, { matches: 0, rounds: 0, kos: 0, wins: {} }) || { matches: 0, rounds: 0, kos: 0, wins: {} }; };
  RR.saveStats = function (st) { RR.storage.set(STKEY, st); };

  // ---------- player identity data ----------
  RR.COLORS = [
    { name: 'LIME',   body: '#5fd23c', dark: '#2a7a2c', light: '#c8f79a' },
    { name: 'BERRY',  body: '#ff4f7b', dark: '#9c1f48', light: '#ffc2d0' },
    { name: 'SKY',    body: '#3fb4ff', dark: '#1c5fa8', light: '#c5ecff' },
    { name: 'SUN',    body: '#ffc830', dark: '#b06a10', light: '#fff2a8' },
    { name: 'GRAPE',  body: '#a86bff', dark: '#5630a8', light: '#e2d0ff' },
    { name: 'CORAL',  body: '#ff8a3c', dark: '#a8421a', light: '#ffd9b0' },
    { name: 'MINT',   body: '#3fe0c0', dark: '#1a7f78', light: '#c9fff2' },
    { name: 'STONE',  body: '#b9c2d0', dark: '#5a6478', light: '#f1f4f8' }
  ];
  RR.SKINS = ['TREE FROG', 'TOAD', 'DART FROG', 'BULLFROG'];
  RR.HATS = ['NONE', 'COWBOY', 'CROWN', 'SPACE HELMET', 'PIRATE', 'WIZARD', 'SHADES', 'VIKING', 'CHEF',
    'TOP HAT', 'PROPELLER', 'LILY PAD', 'FLOWER', 'HEADBAND', 'MUSHROOM', 'HALO', 'PARTY HAT'];
  RR.NAMES = ['HOPPER', 'CROAKY', 'LILY', 'TAD', 'BOGGS', 'RIBBY', 'SPLASH', 'WARTS', 'JUMPY', 'MOSS', 'PUDDLE', 'NEWT', 'FLY GUY', 'SWAMPY', 'BUBBLES', 'KERMUDGEON'];
  RR.BOT_NAMES = ['BOT BOGUS', 'BOT BLIP', 'BOT GULP', 'BOT ZAP', 'BOT MUCK', 'BOT FIZZ'];
  // bot levels. The numbers stay as they were saved (0 easy, 1 normal, 2 hard); the two new ones got 3 and 4.
  // DIFF_ORDER is the order players see them in, weakest first.
  RR.DIFFS = ['EASY', 'NORMAL', 'HARD', 'EXPERT', 'TADPOLE'];
  RR.DIFF_ORDER = [4, 0, 1, 2, 3];
  RR.DIFF_COLORS = ['#7dff4a', '#ffffff', '#ff9a4a', '#ff4060', '#9fe8ff'];
  RR.DIFF_DESC = ['SLOW TO REACT, MISSES A LOT. GOOD FOR LEARNING.', 'A FAIR FIGHT. AIMS WELL, DODGES SOMETIMES.', 'FAST, ACCURATE AND HARD TO HIT.',
    'NO MERCY: INSTANT AIM, DODGES ALMOST EVERYTHING.', 'BARELY KNOWS WHICH WAY IS UP. FOR KIDS AND FIRST GAMES.'];
  RR.diffStep = function (d, dir) { var o = RR.DIFF_ORDER, i = o.indexOf(d); if (i < 0) i = 2; i = (i + dir + o.length) % o.length; return o[i]; };
  RR.diffRank = function (d) { var i = RR.DIFF_ORDER.indexOf(d); return i < 0 ? 2 : i; };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/profiles.js ---- */
/* RIBBIT RUMBLE - player profiles, lifetime stats, hat unlocks and hand-drawn hats (headless) */
(function (root) {
  'use strict';
  var RR = root.RR;
  var PKEY = 'ribbit-rumble-profiles-v1', MAXP = 8;
  RR.HAT_PALETTE_SIZE = 12;
  RR.CUSTOM_HAT = 99;            // lobby value meaning "this profile's own drawn hat"
  RR.NAME_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-!';
  RR.NAME_MAX = 8;

  // a hand-drawn hat: grid[row][col] holds palette indexes (0 = empty); anchored like the built-in hats
  RR.HAT_PALETTE = [null, '#141a24', '#ffffff', '#ff4f7b', '#ffc830', '#5fd23c', '#3fb4ff', '#a86bff', '#ff8a3c', '#8a5a2a', '#b9c2d0', '#ff5060'];
  RR.HAT_W = 14; RR.HAT_H = 10;
  RR.customHat = function (grid) {
    var out = [], r, c, v, run;
    if (!grid) return null;
    for (r = 0; r < RR.HAT_H; r++) for (c = 0; c < RR.HAT_W; c++) {
      v = grid[r] ? grid[r][c] : 0;
      if (!v) continue;
      run = 1; while (c + run < RR.HAT_W && grid[r][c + run] === v) run++;
      out.push([c - 7, r - RR.HAT_H, run, 1, RR.HAT_PALETTE[v] || '#ffffff']); c += run - 1;
    }
    return out.length ? { rects: out, custom: true } : null;
  };

  // hats 0..8 are free; the rest are earned. stat keys come from RR.lifetime()
  RR.HAT_UNLOCKS = {
    9:  { stat: 'matches', n: 3,   text: 'PLAY 3 MATCHES' },
    10: { stat: 'kos',     n: 50,  text: 'SCORE 50 KOS' },
    11: { stat: 'rounds',  n: 25,  text: 'PLAY 25 ROUNDS' },
    12: { stat: 'croaks',  n: 100, text: 'CROAK 100 TIMES' },
    13: { stat: 'throws',  n: 50,  text: 'THROW 50 THINGS' },
    14: { stat: 'wins',    n: 5,   text: 'WIN 5 MATCHES' },
    15: { stat: 'golds',   n: 3,   text: 'EARN 3 GOLD MEDALS IN ARCADE' },
    16: { stat: 'matches', n: 20,  text: 'PLAY 20 MATCHES' }
  };

  // lifetime totals across everyone who played on this machine (drives unlocks)
  RR.lifetime = function () {
    var s = RR.loadStats(), k, wins = 0, golds = 0, m = RR.loadMedals();
    for (k in s.wins) wins += s.wins[k];
    for (k in m) if (m[k] === 3) golds++;
    return { matches: s.matches || 0, rounds: s.rounds || 0, kos: s.kos || 0, croaks: s.croaks || 0, throws: s.throws || 0, wins: wins, golds: golds };
  };
  RR.hatUnlocked = function (h, totals) {
    var u = RR.HAT_UNLOCKS[h];
    if (h === RR.CUSTOM_HAT || !u) return true;
    totals = totals || RR.lifetime();
    return (totals[u.stat] || 0) >= u.n;
  };
  RR.hatProgress = function (h, totals) {
    var u = RR.HAT_UNLOCKS[h];
    if (!u) return null;
    totals = totals || RR.lifetime();
    return { have: Math.min(u.n, totals[u.stat] || 0), need: u.n, text: u.text };
  };

  // arcade medals: { challengeId: 0 none | 1 bronze | 2 silver | 3 gold }, best times in seconds
  var MKEY = 'ribbit-rumble-medals-v1';
  RR.loadMedals = function () { return RR.storage.get(MKEY, {}) || {}; };
  RR.loadBestTimes = function () { return RR.storage.get(MKEY + '-times', {}) || {}; };
  RR.recordMedal = function (id, medal, secs) {
    var m = RR.loadMedals(), t = RR.loadBestTimes(), better = false;
    if (medal > (m[id] || 0)) { m[id] = medal; better = true; RR.storage.set(MKEY, m); }
    if (!(t[id] > 0) || secs < t[id]) { t[id] = secs; RR.storage.set(MKEY + '-times', t); }
    return better;
  };

  // ---------------------------------------------------------------- profiles
  function blankGrid() { var g = [], r, c, row; for (r = 0; r < RR.HAT_H; r++) { row = []; for (c = 0; c < RR.HAT_W; c++) row.push(0); g.push(row); } return g; }
  RR.blankHatGrid = blankGrid;
  RR.cleanName = function (s) {
    s = String(s || '').toUpperCase().replace(/[^A-Z0-9 \-!]/g, '').replace(/^\s+|\s+$/g, '').substr(0, RR.NAME_MAX);
    return s || 'FROG';
  };
  function sane(p, i) {
    var st = p && p.stats || {}, g = p && p.hatGrid, r, c, ok = true;
    if (g) {
      if (!(g.length === RR.HAT_H)) ok = false;
      else for (r = 0; r < RR.HAT_H && ok; r++) { if (!g[r] || g[r].length !== RR.HAT_W) { ok = false; break; } for (c = 0; c < RR.HAT_W; c++) if (typeof g[r][c] !== 'number' || g[r][c] < 0 || g[r][c] >= RR.HAT_PALETTE_SIZE) g[r][c] = 0; }
    }
    return { id: (p && typeof p.id === 'number') ? p.id : Date.now() + i, name: RR.cleanName(p && p.name), color: (p && p.color | 0) % RR.COLORS.length, skin: (p && p.skin | 0) % RR.SKINS.length,
      hat: p && typeof p.hat === 'number' ? p.hat : 0, hatGrid: ok && g ? g : null,
      stats: { matches: st.matches | 0, wins: st.wins | 0, rounds: st.rounds | 0, kos: st.kos | 0, deaths: st.deaths | 0, croaks: st.croaks | 0 } };
  }
  RR.loadProfiles = function () {
    var raw = RR.storage.get(PKEY, []), out = [], i;
    if (!raw || typeof raw.length !== 'number') raw = [];
    for (i = 0; i < raw.length && out.length < MAXP; i++) out.push(sane(raw[i], i));
    return out;
  };
  RR.saveProfiles = function (list) { RR.storage.set(PKEY, list.slice(0, MAXP)); };
  RR.MAX_PROFILES = MAXP;
  RR.addProfile = function (name) {
    var list = RR.loadProfiles(), p;
    if (list.length >= MAXP) return null;
    p = sane({ id: Date.now() + list.length, name: name, color: list.length % RR.COLORS.length, skin: 0, hat: 0 }, 0);
    list.push(p); RR.saveProfiles(list);
    return p;
  };
  RR.profileById = function (id, list) {
    list = list || RR.loadProfiles();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  };
  RR.updateProfile = function (id, fn) {
    var list = RR.loadProfiles(), p = RR.profileById(id, list);
    if (!p) return null;
    fn(p); RR.saveProfiles(list);
    return p;
  };
  RR.deleteProfile = function (id) { RR.saveProfiles(RR.loadProfiles().filter(function (p) { return p.id !== id; })); };
  // the drawn hat as a renderable object (or null if blank)
  RR.profileHat = function (p) { return p && p.hatGrid ? RR.customHat(p.hatGrid) : null; };

  // after a match: fold everyone's numbers into the lifetime stats and their profiles
  RR.recordMatch = function (match) {
    var s = RR.loadStats(), i, pl, st, list = RR.loadProfiles(), prof, nm;
    s.matches = (s.matches || 0) + 1; s.rounds = (s.rounds || 0) + match.totalRounds;
    for (i = 0; i < match.n; i++) {
      st = match.stats[i]; pl = match.cfg.players[i];
      s.kos = (s.kos || 0) + st.kills;
      if (!pl.bot) { s.croaks = (s.croaks || 0) + st.croaks; s.throws = (s.throws || 0) + st.throws; }
      if (pl.profile !== undefined && pl.profile !== null && (prof = RR.profileById(pl.profile, list))) {
        prof.stats.matches++; prof.stats.rounds += match.totalRounds; prof.stats.kos += st.kills; prof.stats.deaths += st.deaths; prof.stats.croaks += st.croaks;
        if (i === match.matchWinner) prof.stats.wins++;
      }
    }
    if (match.matchWinner >= 0) { nm = match.cfg.players[match.matchWinner].name; s.wins = s.wins || {}; s.wins[nm] = (s.wins[nm] || 0) + 1; }
    RR.saveStats(s); RR.saveProfiles(list);
    return s;
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/weapons.js ---- */
/* RIBBIT RUMBLE - data-driven weapon and projectile definitions */
(function (root) {
  'use strict';
  var RR = root.RR;

  // Projectile archetypes. life is set per weapon (range in ticks).
  RR.PROJ = {
    bullet:  { color: '#ffe98a', trail: '#fff6c9', size: 2 },
    pellet:  { color: '#ffd27a', trail: '#ffe9b5', size: 1, drag: 0.965 },
    sniper:  { color: '#ffffff', trail: '#9fe8ff', size: 2, pierce: true },
    rocket:  { color: '#ff7a3c', trail: '#b8b8b8', size: 3, explode: 46, accel: 1.06, maxSpeed: 9, smoke: true },
    bolt:    { color: '#e8d9a8', trail: '#a89868', size: 2, grav: 0.07, stick: true },
    bounce:  { color: '#7dffb0', trail: '#39d98a', size: 2, bounces: 5 },
    glove:   { color: '#ff4040', trail: '#ffffff', size: 5, knock: true, drag: 0.985 },
    flame:   { color: '#ffb030', trail: '#ff5a1c', size: 3, flame: true, grav: -0.03, drag: 0.94 },
    net:     { color: '#e8e8d0', trail: '#a8a890', size: 4, net: true, grav: 0.07 },
    rang:    { color: '#c88a4a', trail: '#8a5a2a', size: 4, rang: true, pierce: true }
  };

  // art: rect list [x, y, w, h, color] relative to the grip, weapon pointing right.
  var S = '#8d93a6', D = '#4a4f63', L = '#cfd5e6', WD = '#7a5230', WL = '#a8763e', K = '#23263a';
  RR.WEAPONS = {
    pistol: { name: 'PEA PISTOL', kind: 'gun', ammo: 8, cooldown: 13, proj: 'bullet', pellets: 1, speed: 9, spread: 0.02,
      recoil: 0.5, life: 60, muzzle: 10, sfx: 'pistol', shake: 1.5, weight: 10, ai: { min: 0, max: 260 },
      art: [[0, -3, 8, 3, S], [0, 0, 3, 3, WD], [7, -3, 2, 1, L]] },
    shotgun: { name: 'SCATTERGUN', kind: 'gun', ammo: 4, cooldown: 34, proj: 'pellet', pellets: 6, speed: 9.5, spread: 0.2, speedVar: 0.25,
      recoil: 2.2, life: 20, muzzle: 14, sfx: 'shotgun', shake: 4, weight: 9, ai: { min: 0, max: 110 },
      art: [[-2, -2, 5, 3, WD], [3, -3, 11, 2, S], [3, -1, 7, 2, WL], [13, -3, 1, 2, L]] },
    doublebarrel: { name: 'DOUBLE TROUBLE', kind: 'gun', ammo: 2, cooldown: 9, proj: 'pellet', pellets: 10, speed: 10, spread: 0.3, speedVar: 0.3,
      recoil: 4.6, life: 17, muzzle: 13, sfx: 'shotgun', shake: 6, weight: 6, ai: { min: 0, max: 90 },
      art: [[-3, -1, 5, 3, WD], [2, -4, 11, 2, D], [2, -2, 11, 2, S], [12, -4, 1, 4, L]] },
    machinegun: { name: 'FLY SWATTER MG', kind: 'gun', ammo: 30, cooldown: 4, auto: true, proj: 'bullet', pellets: 1, speed: 9, spread: 0.075,
      recoil: 0.22, life: 55, muzzle: 14, sfx: 'mg', shake: 1.2, weight: 8, ai: { min: 0, max: 240 },
      art: [[-3, -3, 4, 3, D], [1, -4, 9, 4, S], [10, -3, 5, 2, D], [3, 0, 2, 4, K], [6, 0, 2, 2, D]] },
    sniper: { name: 'LONG TONGUE', kind: 'gun', ammo: 3, cooldown: 55, proj: 'sniper', pellets: 1, speed: 20, spread: 0,
      recoil: 2.6, life: 60, muzzle: 18, sfx: 'sniper', shake: 5, weight: 5, ai: { min: 60, max: 620 },
      art: [[-4, -2, 6, 3, WD], [2, -3, 8, 2, D], [10, -3, 9, 1, S], [4, -6, 6, 2, K], [5, -4, 1, 1, K], [8, -4, 1, 1, K]] },
    revolver: { name: 'SIX-HOPPER', kind: 'gun', ammo: 6, cooldown: 22, proj: 'bullet', pellets: 1, speed: 13, spread: 0.008,
      recoil: 1.5, life: 60, muzzle: 11, sfx: 'revolver', shake: 2.5, weight: 8, ai: { min: 0, max: 380 },
      art: [[0, -4, 10, 2, L], [0, -2, 5, 3, S], [0, 1, 3, 3, WL], [2, -2, 3, 3, D]] },
    rocket: { name: 'BOOM TUBE', kind: 'gun', ammo: 2, cooldown: 50, proj: 'rocket', pellets: 1, casing: false, speed: 3.5, spread: 0,
      recoil: 2.4, life: 150, muzzle: 14, sfx: 'rocket', shake: 3, weight: 5, ai: { min: 70, max: 420 },
      art: [[-6, -5, 20, 5, '#4f7a4a'], [-7, -6, 2, 7, '#2f4a2d'], [13, -6, 2, 7, '#2f4a2d'], [2, 0, 2, 3, K], [4, -7, 3, 2, K]] },
    grenade: { name: 'POP POD', kind: 'grenade', ammo: 1, fuse: 95, radius: 46, weight: 8, w: 8, h: 8, bounce: 0.5, volatile: true, ai: { min: 40, max: 170 },
      art: [[-3, -4, 6, 7, '#3f7a3a'], [-2, -5, 4, 1, '#2a5227'], [-1, -7, 2, 2, L], [-2, -2, 1, 2, '#6fb866']] },
    laser: { name: 'ZAP RAY', kind: 'beam', ammo: 3, cooldown: 30, chargeT: 22, recoil: 1.2, muzzle: 14, sfx: 'laser', shake: 4, weight: 5, ai: { min: 0, max: 620 },
      art: [[-2, -3, 10, 4, '#e8ecf5'], [8, -2, 5, 2, '#ff3ca0'], [0, 1, 3, 3, D], [3, -5, 4, 2, '#3fd0ff'], [13, -3, 1, 4, '#ff9ad0']] },
    flamethrower: { name: 'DRAGONFLY BREATH', kind: 'gun', ammo: 110, cooldown: 2, auto: true, proj: 'flame', pellets: 1, speed: 4.6, spread: 0.16, speedVar: 0.3,
      recoil: 0.03, life: 19, muzzle: 13, sfx: 'flame', shake: 0.4, weight: 6, ai: { min: 0, max: 70 },
      art: [[-4, -3, 6, 5, '#c23a2a'], [2, -2, 9, 2, S], [11, -3, 2, 4, K], [3, 0, 2, 3, D], [-5, -1, 1, 4, '#ffb030']] },
    sword: { name: 'REED BLADE', kind: 'melee', ammo: -1, cooldown: 20, weight: 7, ai: { min: 0, max: 22 }, sfx: 'sword',
      art: [[-1, -1, 3, 4, WD], [-3, -2, 7, 1, '#ffd24a'], [0, -13, 2, 11, L], [0, -14, 1, 1, '#ffffff']] },
    crossbow: { name: 'TWIG BOW', kind: 'gun', ammo: 4, cooldown: 30, proj: 'bolt', pellets: 1, casing: false, speed: 10.5, spread: 0.01,
      recoil: 0.6, life: 160, muzzle: 11, sfx: 'crossbow', shake: 1.2, weight: 7, ai: { min: 0, max: 280 },
      art: [[-2, -2, 12, 2, WD], [8, -6, 2, 10, WL], [9, -7, 1, 1, WD], [9, 4, 1, 1, WD], [0, 0, 2, 3, WD], [3, -3, 5, 1, L]] },
    banana: { name: 'SLIP PEEL', kind: 'banana', ammo: 1, weight: 6, w: 9, h: 5, bounce: 0.2, ai: { min: 20, max: 120 },
      art: [[-4, -2, 2, 2, '#ffe14a'], [-2, -3, 5, 2, '#ffe14a'], [3, -2, 2, 2, '#ffe14a'], [-1, -4, 2, 1, '#8a6a1a'], [-3, 0, 1, 1, '#e0b820'], [3, 0, 1, 1, '#e0b820']] },
    mine: { name: 'LILY MINE', kind: 'mine', ammo: 1, radius: 44, weight: 6, w: 10, h: 5, bounce: 0.1, volatile: true, ai: { min: 20, max: 140 },
      art: [[-5, -2, 10, 3, '#3a8a4a'], [-3, -3, 6, 1, '#55b866'], [-1, -5, 2, 2, '#ff3030']] },
    ricochet: { name: 'PINBALL BLASTER', kind: 'gun', ammo: 6, cooldown: 16, proj: 'bounce', pellets: 1, casing: false, speed: 7.5, spread: 0.05,
      recoil: 0.5, life: 240, muzzle: 11, sfx: 'ricochet', shake: 1.5, weight: 6, ai: { min: 30, max: 300 },
      art: [[-1, -4, 8, 5, '#3ad98a'], [7, -3, 4, 3, '#1f8a58'], [0, 1, 3, 3, K], [2, -6, 3, 2, '#b8ffd8'], [11, -4, 1, 5, '#b8ffd8']] },
    glove: { name: 'KNOCK-KNOCK', kind: 'gun', ammo: 3, cooldown: 36, proj: 'glove', pellets: 1, casing: false, speed: 8, spread: 0,
      recoil: 2.0, life: 34, muzzle: 13, sfx: 'glove', shake: 2.5, weight: 6, ai: { min: 0, max: 200 },
      art: [[-3, -3, 9, 5, '#3f6fd0'], [6, -4, 2, 7, D], [8, -5, 6, 8, '#ff4040'], [9, -4, 2, 2, '#ff9a9a'], [0, 2, 2, 3, K]] },
    net: { name: 'BUG NET', kind: 'gun', ammo: 3, cooldown: 40, proj: 'net', pellets: 1, speed: 6, spread: 0.02, casing: false,
      recoil: 0.8, life: 70, muzzle: 12, sfx: 'netgun', shake: 1, weight: 5, ai: { min: 0, max: 150 },
      art: [[-2, -3, 8, 3, '#6a8a3a'], [6, -5, 7, 7, '#e8e8d0'], [7, -4, 5, 5, '#a8a890'], [8, -3, 1, 3, '#e8e8d0'], [10, -3, 1, 3, '#e8e8d0'], [0, 0, 2, 3, K]] },
    saw: { name: 'LOG SAW', kind: 'saw', ammo: 320, cooldown: 0, weight: 5, sfx: 'saw', ai: { min: 0, max: 24 },
      art: [[-3, -3, 6, 5, '#d0402a'], [3, -2, 13, 3, L], [3, -3, 13, 1, D], [3, 1, 13, 1, D], [16, -2, 1, 3, D], [-2, -5, 3, 2, K], [-1, 2, 2, 2, K]] },
    kazoo: { name: 'REED KAZOO', kind: 'horn', ammo: -1, cooldown: 12, weight: 3, ai: { min: 0, max: 0 },
      art: [[0, -2, 10, 3, '#ffd24a'], [10, -3, 3, 5, '#ffd24a'], [3, -3, 3, 1, '#c8961a'], [0, -1, 1, 1, '#fff6a8']] },
    boomerang: { name: 'BOOMER-RANG', kind: 'gun', ammo: 1, cooldown: 16, proj: 'rang', pellets: 1, speed: 7, spread: 0, casing: false,
      recoil: 0.2, life: 200, muzzle: 8, sfx: 'throw', shake: 0, weight: 5, ai: { min: 0, max: 180 },
      art: [[0, -5, 3, 7, '#c88a4a'], [0, -5, 9, 3, '#c88a4a'], [1, -4, 1, 5, '#e8b070'], [1, -4, 7, 1, '#e8b070']] },
    helmet: { name: 'SHELL HELMET', kind: 'armor', slot: 'head', ammo: -1, weight: 3, w: 10, h: 6, bounce: 0.2, ai: { min: 0, max: 0 },
      art: [[-5, -5, 10, 5, '#7a8a5a'], [-4, -6, 8, 1, '#9aaa6a'], [-6, -1, 12, 1, '#4a5a3a'], [-2, -4, 1, 2, '#b8c88a']] },
    vest: { name: 'BARK VEST', kind: 'armor', slot: 'body', ammo: -1, weight: 3, w: 10, h: 8, bounce: 0.2, ai: { min: 0, max: 0 },
      art: [[-5, -7, 10, 7, '#8a5a2a'], [-5, -7, 2, 2, '#5a3a1a'], [3, -7, 2, 2, '#5a3a1a'], [-1, -6, 2, 6, '#6a4220'], [-4, -3, 8, 1, '#a8763e']] },
    barrel: { name: 'BARREL', kind: 'barrel', pick: false, ammo: 0, radius: 52, w: 12, h: 14, bounce: 0.1, volatile: true, weight: 0,
      art: [[-6, -14, 12, 14, '#d0402a'], [-6, -11, 12, 2, '#7a1f14'], [-6, -5, 12, 2, '#7a1f14'], [-2, -9, 4, 3, '#ffd24a'], [-4, -13, 2, 12, '#f06a4a']] },
    // a hat knocked off a frog: Y puts it on (the old hat drops). hatVal holds which hat it is
    hat: { name: 'HAT', kind: 'hat', ammo: -1, weight: 0, w: 12, h: 6, bounce: 0.25, ai: { min: 0, max: 0 }, art: [] },
    target: { name: 'TARGET', kind: 'target', pick: false, float: true, ammo: 0, w: 10, h: 10, weight: 0,
      art: [[-5, -10, 10, 10, '#ffffff'], [-4, -9, 8, 8, '#ff5060'], [-3, -8, 6, 6, '#ffffff'], [-2, -7, 4, 4, '#ff5060'], [-1, -6, 2, 2, '#ffffff']] },
    goal: { name: 'GOAL', kind: 'goal', pick: false, float: true, ammo: 0, w: 12, h: 16, weight: 0,
      art: [[-1, -16, 2, 16, '#e8ecf5'], [1, -16, 9, 6, '#7dff4a'], [1, -14, 9, 1, '#3a9a2a'], [-3, -1, 6, 1, '#8088a0']] }
  };
  RR.WEAPON_IDS = Object.keys(RR.WEAPONS).filter(function (k) { return RR.WEAPONS[k].weight > 0; });
  RR.WEAPON_SETS = {
    'ALL': RR.WEAPON_IDS,
    'CLASSIC GUNS': ['pistol', 'shotgun', 'doublebarrel', 'machinegun', 'sniper', 'revolver', 'crossbow', 'helmet', 'vest'],
    'EXPLOSIVE': ['rocket', 'grenade', 'mine', 'pistol', 'shotgun'],
    'SILLY': ['banana', 'glove', 'ricochet', 'sword', 'flamethrower', 'laser', 'mine', 'net', 'kazoo', 'boomerang'],
    'BLADES ONLY': ['sword', 'saw', 'helmet', 'vest'],
    'NONE': []
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- levels/levels.js ---- */
/* RIBBIT RUMBLE - arena data.
 * Each arena is authored as its LEFT HALF (20 columns x 22 rows); the loader mirrors it
 * to 40 columns so every arena is symmetric and spawn-balanced.
 * Legend: # solid  = one-way  I ice  ^ spikes  ~ hazard liquid  < > conveyor  B crate (breakable)
 *         F falling platform  P spawn  W weapon pad  X explosive barrel  T teleporter  . empty
 * movers: moving platforms in tile units {x, y, w, dx, dy, period}; mirrorMovers duplicates them.
 */
(function (root) {
  'use strict';
  var RR = root.RR;
  var E = '....................', S = '####################';

  RR.LEVEL_DEFS = [
    { id: 'factory', name: 'GEAR GULCH', theme: 'factory', rows: [
      S,
      '#...................',
      '#...................',
      '#..............W....',
      '#............=====..',
      '#...................',
      '#.P.................',
      '#####=...====.......',
      '#...................',
      '#.........W.....X...',
      '#.......=====..#####',
      '#...................',
      '#...W.............W.',
      '#..====........=====',
      '#...................',
      '#..........BB.......',
      '#....===..=BB=......',
      '#..........BB.......',
      '#.P........BB......X',
      '####>>>>>>>##<<<<<##',
      S, S] },
    { id: 'rooftops', name: 'SKYLINE SCRAP', theme: 'rooftops', mirrorMovers: true,
      movers: [{ x: 13, y: 16, w: 3, dx: 0, dy: -6, period: 320 }], rows: [
      E, E, E, E, E,
      '...........W........',
      '..........====......',
      '....W...............',
      '...====.........W...',
      '...............=====',
      '.P..................',
      '####.....P..........',
      '####...======.......',
      '####.W.######.....W.',
      '####===######...====',
      '####...######.......',
      '####...######.......',
      '####...######.......',
      '####...######.......',
      '####...######.......',
      '####...######.......',
      '####...######.......'] },
    { id: 'sewer', name: 'SLUDGE WORKS', theme: 'sewer',
      movers: [{ x: 16, y: 17, w: 3, dx: 5, dy: 0, period: 300 }], rows: [
      S,
      '#...................',
      '#...................',
      '#.........W.........',
      '#.......=====.......',
      '#...................',
      '#.P..............W..',
      '####==.........=====',
      '#...................',
      '#.........W.........',
      '#.......=====.......',
      '#...................',
      '#..W.............W..',
      '#.====.........#####',
      '#...................',
      '#.........X.........',
      '#.......=####.......',
      '#...................',
      '#.P.................',
      '######~~~~~~####~~~~',
      '######~~~~~~####~~~~',
      S] },
    { id: 'space', name: 'ORBIT ZERO', theme: 'space', gravity: 0.62, mirrorMovers: true,
      movers: [{ x: 6, y: 18, w: 3, dx: 3, dy: 0, period: 260 }], rows: [
      E, E, E, E, E,
      '.....W.........W....',
      '....====.....=====..',
      E,
      '...........P........',
      '.........=====......',
      E,
      '....W...........W...',
      '...====.......######',
      '..............######',
      '.P.........W........',
      '#####....=====......',
      E,
      '...............X....',
      '.............#######',
      E, E, E] },
    { id: 'jungle', name: 'TEMPLE TUMBLE', theme: 'jungle', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#................W..',
      '#.....W........FFFFF',
      '#...=====...........',
      '#.........P.........',
      '#.......######......',
      '#.......######......',
      '#..W................',
      '#.====...........W..',
      '#............=======',
      '#...................',
      '#.......BB..........',
      '#....FFF##..........',
      '#...................',
      '#.P...........^^^^..',
      S, S, S] },
    { id: 'ice', name: 'FROSTBITE', theme: 'ice', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#..............W....',
      '#.P..........IIIII..',
      '#IIII=..............',
      '#.........W.........',
      '#.......IIIII.......',
      '#...................',
      '#..W.............W..',
      '#.IIII.........IIIII',
      '#...................',
      '#.........W.........',
      '#.......=====.......',
      '#...................',
      '#.P.............^^..',
      'IIIIIIIIIIIIIIIIIIII',
      S, S] },
    { id: 'train', name: 'RAIL RIOT', theme: 'train', rows: [
      E, E, E, E, E, E,
      '................W...',
      '..............======',
      '..........W.........',
      '........=====....W..',
      '...............=====',
      '....W...............',
      '..=====......P.BB..X',
      '...........#########',
      '.P.........#########',
      '########===#########',
      '########...#########',
      '########...#########',
      '########...#########',
      E, E, E] },
    { id: 'volcano', name: 'MAGMA MOSH', theme: 'volcano', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#.........W.........',
      '#......======.......',
      '#...................',
      '#.P..............W..',
      '#####..........#####',
      '#...................',
      '#.........W.........',
      '#......FFFFFFF......',
      '#...................',
      '#..W.............X..',
      '#.####.........#####',
      '#...................',
      '#.P.......W.........',
      '#####...=====...####',
      '#####...........####',
      '#####~~~~~~~~~~~####',
      '#####~~~~~~~~~~~####',
      S] },
    { id: 'castle', name: 'KEEP CALM', theme: 'castle', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#.P..........W......',
      '####.......=====....',
      '#...................',
      '#.....W..........W..',
      '#...=====......#####',
      '#..............#####',
      '#.........W.........',
      '#.......=====.......',
      '#...................',
      '#..W................',
      '#.====...........BB.',
      '#..............=====',
      '#.......X...........',
      '#.P....###....^^....',
      S, S, S] },
    { id: 'market', name: 'AISLE FIVE', theme: 'market', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#...W..........P....',
      '#.=====......=====..',
      '#...................',
      '#.........W.........',
      '#.......=====.......',
      '#...................',
      '#...W............BB.',
      '#.=====........=====',
      '#...................',
      '#.........W.........',
      '#.......>>>>>.......',
      '#...................',
      '#.................X.',
      '#.P...##.........###',
      '#########<<<<<<<####',
      S, S] },
    { id: 'lab', name: 'TEST CHAMBER', theme: 'lab', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#...................',
      '#.T..........W......',
      '####.......=====....',
      '#...................',
      '#......W.........P..',
      '#....=====.....#####',
      '#...................',
      '#..W...........W....',
      '#.====.......=====..',
      '#...................',
      '#.......W...........',
      '#.....=====.........',
      '#.................X.',
      '#.P...T..........###',
      S, S, S] },
    { id: 'desert', name: 'DUSTY GULCH', theme: 'desert', rows: [
      E, E, E, E, E, E,
      '...............W....',
      '.............=====..',
      E,
      '.....W...........P..',
      '...=====.......#####',
      '...............#####',
      '..........W.........',
      '........=====.......',
      E,
      '..W.................',
      '.=====......BB......',
      '............BB...X..',
      '.P......^^..BB..####',
      S, S, S] },
    // v1.2 arenas: glass you can shoot through, springs, doors that swing open, item boxes to bump
    { id: 'glasshouse', name: 'GLASSHOUSE', theme: 'lab', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#..W.........W......',
      '#=====......=====...',
      '#...................',
      '#.P.......G.........',
      '######....G....Q....',
      '#.........G.........',
      '#.....W...D.........',
      '#...=====.D...J.....',
      '#.....##########....',
      '#...................',
      '#..Q..........W.....',
      '#.........GGG=====..',
      '#.....===...........',
      '#........D..........',
      '#.P......D...P...X..',
      '####J###############',
      S, S] },
    { id: 'bayou', name: 'BOING BAYOU', theme: 'jungle', rows: [
      S,
      '#...................',
      '#....Q.........Q....',
      '#...................',
      '#..W..........W.....',
      '#=====......=====...',
      '#...................',
      '#.P.................',
      '#####.....=======...',
      '#...................',
      '#.......Q...........',
      '#...W...............',
      '#..====.......J.....',
      '#.............#.....',
      '#.P...........#..W..',
      '######..J#....=====.',
      '#...................',
      '#...........P.......',
      '#.......W..=====....',
      '#####J##=======.....',
      '#####~~~~~~~~~~~~~~~',
      S] },
    { id: 'tinder', name: 'TINDER TOWN', theme: 'market', rows: [
      S,
      '#...................',
      '#...................',
      '#...................',
      '#..W.......BBB......',
      '#=====.....===......',
      '#..............W....',
      '#.P....D.....=====..',
      '#####..D...BB.......',
      '#..#####...BB.P.....',
      '#..........=====....',
      '#...................',
      '#.W.....Q...........',
      '#====........BBB....',
      '#.........D..BBB....',
      '#.....X...D..===....',
      '#...#######.........',
      '#................W..',
      '#.P.BB.......=====..',
      '##########J#########',
      S, S] }
  ];

  var CH = { '#': 1, '=': 2, 'I': 3, '^': 4, '~': 5, '<': 6, '>': 7, 'B': 8, 'F': 9, 'G': 10, 'J': 11, 'Q': 12, 'D': 14 };
  RR.TILE_CHARS = CH;

  function mirrorRow(half) {
    var out = '', i, c;
    for (i = half.length - 1; i >= 0; i--) {
      c = half.charAt(i);
      out += c === '<' ? '>' : (c === '>' ? '<' : c);
    }
    return half + out;
  }

  RR.buildLevel = function (def) {
    var COLS = RR.COLS, ROWS = RR.ROWS, T = RR.TILE;
    var grid = new Array(COLS * ROWS), r, c, row, ch, i;
    var L = { id: def.id, name: def.name, theme: def.theme, gravity: def.gravity || 1, grid: grid,
      spawns: [], pads: [], barrels: [], teles: [], movers: [], targets: [], goals: [], dummies: [], problems: [] };
    var left = [], right = [];
    for (r = 0; r < ROWS; r++) {
      row = def.rows[r] || '';
      if (row.length !== 20 && row.length !== 40) L.problems.push('row ' + r + ' has length ' + row.length);
      if (row.length <= 20) { while (row.length < 20) row += '.'; row = mirrorRow(row); }
      while (row.length < COLS) row += '.';
      for (c = 0; c < COLS; c++) {
        ch = row.charAt(c);
        grid[r * COLS + c] = CH[ch] || 0;
        if (ch === 'P') (c < COLS / 2 ? left : right).push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
        else if (ch === 'W') L.pads.push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
        else if (ch === 'X') L.barrels.push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
        else if (ch === 'T') L.teles.push({ cx: c, cy: r, x: c * T + T / 2, y: r * T + T / 2 });
        else if (ch === 'O') L.targets.push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
        else if (ch === 'Z') L.goals.push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
        else if (ch === 'U') L.dummies.push({ cx: c, cy: r, x: c * T + T / 2, y: (r + 1) * T });
      }
    }
    // alternate left/right spawns so 2-player matches start on opposite sides
    right.sort(function (a, b) { return a.cy - b.cy; }); left.sort(function (a, b) { return b.cy - a.cy; });
    for (i = 0; i < Math.max(left.length, right.length); i++) {
      if (left[i]) L.spawns.push(left[i]);
      if (right[i]) L.spawns.push(right[i]);
    }
    // teleporters: cross pairing (sorted by y then x: 0<->last, 1<->last-1 ...)
    L.teles.sort(function (a, b) { return (a.cy - b.cy) || (a.cx - b.cx); });
    for (i = 0; i < L.teles.length; i++) L.teles[i].pair = L.teles.length - 1 - i;
    (def.movers || []).forEach(function (m) {
      L.movers.push({ x: m.x, y: m.y, w: m.w, dx: m.dx, dy: m.dy, period: m.period });
      if (def.mirrorMovers) L.movers.push({ x: COLS - m.x - m.w, y: m.y, w: m.w, dx: -m.dx, dy: m.dy, period: m.period });
    });
    return L;
  };

  RR.LEVELS = RR.LEVEL_DEFS.map(RR.buildLevel);
  RR.CUSTOM_LEVELS = [];   // filled from the level editor's saved slots
  RR.levelById = function (id) {
    var i;
    for (i = 0; i < RR.LEVELS.length; i++) if (RR.LEVELS[i].id === id) return RR.LEVELS[i];
    for (i = 0; i < RR.CUSTOM_LEVELS.length; i++) if (RR.CUSTOM_LEVELS[i].id === id) return RR.CUSTOM_LEVELS[i];
    return RR.LEVELS[0];
  };
  RR.allLevels = function () { return RR.LEVELS.concat(RR.CUSTOM_LEVELS); };
  RR.mirrorRow = mirrorRow;

  // ---------------------------------------------------------------- custom levels (level editor slots)
  var CKEY = 'ribbit-rumble-custom-v1', VALID = /^[.#=I^~<>BFGJQDPWXTOZU]{40}$/;
  RR.CUSTOM_SLOTS = 4;
  RR.EDITOR_THEMES = ['factory', 'rooftops', 'sewer', 'space', 'jungle', 'ice', 'train', 'volcano', 'castle', 'market', 'lab', 'desert'];
  // full 40-column rows of a built-in arena (to start a custom level from)
  RR.arenaRows = function (id) {
    var def = null, i, out = [], row;
    for (i = 0; i < RR.LEVEL_DEFS.length; i++) if (RR.LEVEL_DEFS[i].id === id) def = RR.LEVEL_DEFS[i];
    if (!def) return null;
    for (i = 0; i < RR.ROWS; i++) { row = def.rows[i] || ''; if (row.length <= 20) { while (row.length < 20) row += '.'; row = mirrorRow(row); } out.push(row); }
    return out;
  };
  RR.blankLevelRows = function () {
    var out = [], r;
    for (r = 0; r < RR.ROWS; r++) out.push(r >= 20 ? '########################################' : (r === 19 ? '..P.........W............W..........P..' + '.' : '........................................'));
    return out;
  };
  // problems that stop a level from being played; warnings are shown but allowed
  RR.checkCustomLevel = function (def) {
    var L = RR.buildLevel({ id: 'check', name: 'CHECK', theme: def.theme, rows: def.rows }), errs = [], warns = [], i, sp, t, ok, y;
    if (L.problems.length) errs.push('BAD MAP DATA');
    if (L.spawns.length < 2) errs.push('NEEDS AT LEAST 2 SPAWNS (P)');
    for (i = 0; i < L.spawns.length; i++) {
      sp = L.spawns[i]; ok = false;
      for (y = sp.cy + 1; y < Math.min(RR.ROWS, sp.cy + 8); y++) { t = L.grid[y * RR.COLS + sp.cx]; if (t === RR.TILES.SPIKE || t === RR.TILES.LAVA) break; if (RR.isSolidTile(t) || RR.isOneWayTile(t)) { ok = true; break; } }
      if (!ok) { warns.push('A SPAWN HAS NO SAFE FLOOR'); break; }
      if (RR.isSolidTile(L.grid[sp.cy * RR.COLS + sp.cx])) { errs.push('A SPAWN IS INSIDE A WALL'); break; }
    }
    if (L.spawns.length < 4) warns.push('4 SPAWNS RECOMMENDED');
    if (!L.pads.length) warns.push('NO WEAPON PADS (W)');
    if (L.teles.length % 2) warns.push('TELEPORTERS (T) WORK IN PAIRS');
    return { errors: errs, warnings: warns, level: L };
  };
  function cleanSlot(d, i) {
    var rows = [], r, ok = d && d.rows && d.rows.length === RR.ROWS;
    for (r = 0; ok && r < RR.ROWS; r++) { if (typeof d.rows[r] !== 'string' || !VALID.test(d.rows[r])) ok = false; else rows.push(d.rows[r]); }
    if (!ok) return null;
    return { name: String(d.name || ('MY ARENA ' + (i + 1))).toUpperCase().replace(/[^A-Z0-9 \-!]/g, '').substr(0, 14) || ('MY ARENA ' + (i + 1)),
      theme: RR.EDITOR_THEMES.indexOf(d.theme) >= 0 ? d.theme : 'factory', rows: rows };
  }
  RR.loadCustomSlots = function () {
    var raw = RR.storage.get(CKEY, []), out = [], i;
    if (!raw || typeof raw.length !== 'number') raw = [];
    for (i = 0; i < RR.CUSTOM_SLOTS; i++) out.push(cleanSlot(raw[i], i));
    return out;
  };
  RR.refreshCustomLevels = function () {
    var slots = RR.loadCustomSlots(), i, chk;
    RR.CUSTOM_LEVELS.length = 0;
    for (i = 0; i < slots.length; i++) {
      if (!slots[i]) continue;
      chk = RR.checkCustomLevel(slots[i]);
      if (chk.errors.length) continue;
      chk.level.id = 'custom-' + (i + 1); chk.level.name = slots[i].name; chk.level.custom = true;
      RR.CUSTOM_LEVELS.push(chk.level);
    }
    return RR.CUSTOM_LEVELS;
  };
  RR.saveCustomSlot = function (i, def) {
    var slots = RR.loadCustomSlots(), d = cleanSlot(def, i);
    if (!d) return false;
    slots[i] = d; RR.storage.set(CKEY, slots); RR.refreshCustomLevels();
    return true;
  };
  RR.deleteCustomSlot = function (i) { var slots = RR.loadCustomSlots(); slots[i] = null; RR.storage.set(CKEY, slots); RR.refreshCustomLevels(); };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/world.js ---- */
/* RIBBIT RUMBLE - world simulation (headless: no DOM / canvas / audio access in this file) */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS;
  var EMPTY = 0, SOLID = 1, ONEWAY = 2, ICE = 3, SPIKE = 4, LAVA = 5, CONVL = 6, CONVR = 7, CRATE = 8, FALLP = 9;
  var GLASS = 10, SPRING = 11, BOX = 12, BOXUSED = 13, DOOR = 14, DOOROPEN = 15;
  RR.TILES = { EMPTY: 0, SOLID: 1, ONEWAY: 2, ICE: 3, SPIKE: 4, LAVA: 5, CONVL: 6, CONVR: 7, CRATE: 8, FALLP: 9,
    GLASS: 10, SPRING: 11, BOX: 12, BOXUSED: 13, DOOR: 14, DOOROPEN: 15 };
  var GRAV = 0.36, MAXFALL = 9, JUMP = 6.3, RUN = 2.5, GLIDE = 1.25, SPRINGV = 9.6;
  RR.PHYS = { GRAV: GRAV, JUMP: JUMP, RUN: RUN, MAXFALL: MAXFALL, GLIDE: GLIDE, SPRINGV: SPRINGV };
  var STAND_H = 14, CROUCH_H = 9, RESPAWN = 420, BOX_REFILL = 720, BURN = 80;
  var clamp = RR.clamp;

  function isSolid(t) { return t === SOLID || t === ICE || t === CONVL || t === CONVR || t === CRATE || t === GLASS || t === SPRING || t === BOX || t === BOXUSED || t === DOOR; }
  function isOneWay(t) { return t === ONEWAY || t === FALLP; }
  RR.isSolidTile = isSolid; RR.isOneWayTile = isOneWay;

  RR.blankInput = function () { return { mx: 0, my: 0, jump: false, grab: false, fire: false, drop: false, crouch: false, taunt: false, strafe: false, ragdoll: false, pitch: 0 }; };
  var BLANK = RR.blankInput();

  // ------------------------------------------------------------------ World
  function World(level, opts) {
    opts = opts || {};
    var self = this;
    this.level = level;
    this.rand = RR.makeRng(opts.seed || 1337);
    this.grid = level.grid.slice();
    this.gridVersion = 0;
    this.gravity = GRAV * (level.gravity || 1);
    this.tick = 0;
    this.players = []; this.items = []; this.projs = []; this.parts = []; this.beams = []; this.decals = [];
    this.debris = []; this.flames = []; this.fires = {}; this.boxTimers = {}; this.doorTimers = {}; this.springT = {};
    this.targetsHit = 0; this.goalReached = null;
    this.events = []; this.sfxQ = []; this.rumbleQ = [];
    this.shake = 0; this.flash = 0;
    this.frozen = false; this.noDamage = false;
    this.maxParts = opts.maxParts || 360;
    this.tileTimers = {}; this.hard = {}; this.dirt = false;
    this.sdActive = false; this.sdY = ROWS * T + 12;
    this.pool = [];
    (opts.weapons || RR.WEAPON_IDS).forEach(function (id) {
      var d = RR.WEAPONS[id], n;
      if (d) for (n = 0; n < d.weight; n++) self.pool.push(id);
    });
    this.movers = level.movers.map(function (m) {
      return { x0: m.x * T, y0: m.y * T, x: m.x * T, y: m.y * T, w: m.w * T, h: 6, dx: m.dx * T, dy: m.dy * T, period: m.period, ddx: 0, ddy: 0, px: m.x * T, py: m.y * T };
    });
    this.teles = level.teles.map(function (t) { return { x: t.x, y: t.y, pair: t.pair }; });
    this.spawners = level.pads.map(function (p) { return { x: p.x, y: p.y, timer: 0, item: null }; });
    level.barrels.forEach(function (b) { self.spawnItem('barrel', b.x, b.y); });
    (level.targets || []).forEach(function (b) { self.spawnItem('target', b.x, b.y - 2); });
    (level.goals || []).forEach(function (b) { self.spawnItem('goal', b.x, b.y); });
    this.spawners.forEach(function (s) { self.fillSpawner(s); });
  }
  RR.World = World;
  var W = World.prototype;

  W.tile = function (cx, cy) {
    if (cx < 0 || cx >= COLS) return SOLID;
    if (cy < 0 || cy >= ROWS) return EMPTY;
    return this.grid[cy * COLS + cx];
  };
  W.tileAt = function (x, y) { return this.tile(Math.floor(x / T), Math.floor(y / T)); };
  W.sfx = function (name, x, pitch) { if (this.sfxQ.length < 24) this.sfxQ.push({ name: name, x: x === undefined ? 320 : x, pitch: pitch || 1 }); };
  // controller vibration (only real players feel it; the menu filters out bots). trig: 0..1 kick in the triggers' own motors
  W.rumble = function (idx, strength, dur, trig) { if (this.rumbleQ.length < 32) this.rumbleQ.push({ idx: idx, s: Math.min(1, strength), d: dur, t: trig || 0 }); };

  // ------------------------------------------------------------------ collision
  // does tile (cx, cy) stop entity e moving sideways at speed dx? Frogs push doors open; fast bodies and thrown gear smash glass.
  W.blocksX = function (e, cx, cy, dx) {
    var t = this.tile(cx, cy);
    if (!isSolid(t)) return false;
    if (t === DOOR && e.stats && !e.dead && !e.carriedBy) { this.openDoor(cx, cy, dx > 0 ? 1 : -1); return false; }
    if (t === GLASS && (Math.abs(dx) > 3.2 || (e.thrown > 0 && Math.abs(dx) > 2.5))) { this.breakGlass(cx, cy); return false; }
    return true;
  };
  W.moveX = function (e, dx) {
    if (!dx) return 0;
    e.x += dx;
    var y0 = Math.floor(e.y / T), y1 = Math.floor((e.y + e.h - 0.01) / T), cx, cy;
    if (dx > 0) {
      cx = Math.floor((e.x + e.w - 0.01) / T);
      for (cy = y0; cy <= y1; cy++) if (this.blocksX(e, cx, cy, dx)) { e.x = cx * T - e.w; return 1; }
    } else {
      cx = Math.floor(e.x / T);
      for (cy = y0; cy <= y1; cy++) if (this.blocksX(e, cx, cy, dx)) { e.x = (cx + 1) * T; return -1; }
    }
    return 0;
  };
  W.moveY = function (e, dy) {
    var prevBottom = e.y + e.h, x0, x1, cx, cy, t, i, m, hit = false, mid;
    e.y += dy;
    x0 = Math.floor(e.x / T); x1 = Math.floor((e.x + e.w - 0.01) / T);
    if (dy >= 0) {
      cy = Math.floor((e.y + e.h - 0.01) / T);
      for (cx = x0; cx <= x1; cx++) {
        t = this.tile(cx, cy);
        if (isSolid(t) || (isOneWay(t) && !(e.drop > 0) && prevBottom <= cy * T + 0.01)) { hit = true; e.gtile = t; break; }
      }
      if (hit) {
        e.y = cy * T - e.h;
        mid = this.tile(Math.floor((e.x + e.w / 2) / T), cy);
        if (isSolid(mid) || isOneWay(mid)) e.gtile = mid;
        e.gcy = cy;
        return 1;
      }
      if (!(e.drop > 0)) {
        for (i = 0; i < this.movers.length; i++) {
          m = this.movers[i];
          if (e.x + e.w > m.x && e.x < m.x + m.w && e.y + e.h >= m.y && prevBottom <= Math.max(m.y, m.py) + 0.6) {
            e.y = m.y - e.h; e.plat = m; e.gtile = ONEWAY; e.gcy = -1;
            return 1;
          }
        }
      }
    } else {
      cy = Math.floor(e.y / T);
      for (cx = x0; cx <= x1; cx++) {
        t = this.tile(cx, cy);
        if (!isSolid(t)) continue;
        // a frog bumping a tile with its head: item boxes pop out a weapon, glass shatters
        if (e.stats && !e.dead) {
          if (t === BOX) this.bumpBox(cx, cy);
          else if (t === GLASS && dy < -2.5) { this.breakGlass(cx, cy); continue; }
        }
        e.y = (cy + 1) * T; return -1;
      }
    }
    return 0;
  };
  W.boxFree = function (x, y, w, h) {
    var x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.01) / T), y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.01) / T), cx, cy;
    for (cy = y0; cy <= y1; cy++) for (cx = x0; cx <= x1; cx++) if (isSolid(this.tile(cx, cy))) return false;
    return true;
  };
  // tile line of sight between two points (solid tiles block)
  W.los = function (x1, y1, x2, y2) {
    var d = RR.dist(x1, y1, x2, y2), n = Math.ceil(d / 6), i, t;
    for (i = 1; i < n; i++) {
      t = i / n;
      if (isSolid(this.tileAt(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t))) return false;
    }
    return true;
  };
  W.breakTile = function (cx, cy) {
    if (this.tile(cx, cy) !== CRATE) return;
    this.grid[cy * COLS + cx] = EMPTY; this.gridVersion++;
    delete this.fires[cy * COLS + cx];
    this.burst(cx * T + 8, cy * T + 8, 8, { color: '#b9853f', speed: 2.2, life: 30, grav: 0.2, size: 2 });
    this.sfx('break', cx * T);
  };
  // smashable: crates and glass (used by blades, saws and explosions)
  W.smash = function (cx, cy) {
    var t = this.tile(cx, cy), k = cy * COLS + cx;
    if (t === CRATE) this.breakTile(cx, cy); else if (t === GLASS) this.breakGlass(cx, cy);
    else if (this.dirt && (t === SOLID || t === ICE) && cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS - 1 && !this.hard[k]) {
      this.grid[k] = EMPTY; this.gridVersion++;
      this.burst(cx * T + 8, cy * T + 8, 6, { color: t === ICE ? '#c8f0ff' : '#7a5a3a', speed: 2.2, life: 28, grav: 0.2, size: 2 });
    }
  };
  W.breakGlass = function (cx, cy) {
    var i;
    if (this.tile(cx, cy) !== GLASS) return;
    this.grid[cy * COLS + cx] = EMPTY; this.gridVersion++;
    for (i = 0; i < 10; i++) this.addPart(cx * T + this.rand() * 16, cy * T + this.rand() * 16, (this.rand() - 0.5) * 3, -this.rand() * 2, 40 + Math.floor(this.rand() * 20), this.rand() < 0.5 ? '#c8f0ff' : '#ffffff', 2, 0.22, 1);
    this.sfx('glass', cx * T);
  };
  W.openDoor = function (cx, cy, dir) {
    var c, k, opened = false;
    for (c = cy; c >= 0 && (this.tile(cx, c) === DOOR || this.tile(cx, c) === DOOROPEN); c--) { k = c * COLS + cx; if (this.grid[k] === DOOR) opened = true; this.grid[k] = DOOROPEN; this.doorTimers[k] = { t: 36, dir: dir }; }
    for (c = cy + 1; c < ROWS && (this.tile(cx, c) === DOOR || this.tile(cx, c) === DOOROPEN); c++) { k = c * COLS + cx; if (this.grid[k] === DOOR) opened = true; this.grid[k] = DOOROPEN; this.doorTimers[k] = { t: 36, dir: dir }; }
    if (opened) this.sfx('door', cx * T);
  };
  W.bumpBox = function (cx, cy) {
    var k = cy * COLS + cx, it, id;
    if (this.tile(cx, cy) !== BOX) return;
    this.grid[k] = BOXUSED; this.boxTimers[k] = BOX_REFILL;
    this.burst(cx * T + 8, cy * T, 8, { color: '#ffe98a', speed: 2, life: 18, grav: 0.05 });
    this.sfx('box', cx * T);
    if (!this.pool.length) return;
    id = this.pool[Math.floor(this.rand() * this.pool.length)];
    it = this.spawnItem(id, cx * T + 8, cy * T - 1);
    it.vy = -3.6; it.vx = (this.rand() - 0.5) * 1.5; it.noPick = 8;
  };
  // anything (frog, body or item) overlapping a tile?
  W.occupied = function (cx, cy) {
    var x = cx * T, y = cy * T, i, e, lists = [this.players, this.items], n;
    for (n = 0; n < 2; n++) for (i = 0; i < lists[n].length; i++) {
      e = lists[n][i];
      if (e.held || e.carriedBy) continue;
      if (e.x < x + T && e.x + e.w > x && e.y < y + T && e.y + e.h > y) return true;
    }
    return false;
  };

  // ------------------------------------------------------------------ fire
  W.igniteTile = function (cx, cy) {
    var k = cy * COLS + cx;
    if (this.tile(cx, cy) !== CRATE || this.fires[k]) return;
    this.fires[k] = { t: 170 + Math.floor(this.rand() * 40) };
    this.sfx('ignite', cx * T);
  };
  W.ignite = function (p, by) {
    if (p.burn > 0 || this.noDamage) return;
    if (this.guard && this.guard(p, by, 'ignite')) return;
    p.burn = p.dead ? 90 : BURN; p.burnBy = by || null;
    if (p.dead) this.makeStew(p);
    this.sfx('ignite', p.x); if (!p.dead) this.rumble(p.idx, 0.55, 160);
  };
  W.addFlame = function (x, y) {
    if (this.flames.length >= 28) return;
    this.flames.push({ x: x, y: y, life: 150 + Math.floor(this.rand() * 60) });
  };
  W.fireParts = function (x, y, w, h) {
    if (this.parts.length > this.maxParts - 20) return;
    this.addPart(x + this.rand() * w, y + this.rand() * h, (this.rand() - 0.5) * 0.4, -0.5 - this.rand() * 0.7, 14 + Math.floor(this.rand() * 10), this.rand() < 0.5 ? '#ffb030' : '#ff5a1c', 2, -0.02, 4);
  };
  W.updateFire = function () {
    var k, f, cx, cy, i, d, p, fl, it, keys = Object.keys(this.fires), n;
    for (n = 0; n < keys.length; n++) {
      k = +keys[n]; f = this.fires[k]; cx = k % COLS; cy = Math.floor(k / COLS);
      if (this.grid[k] !== CRATE) { delete this.fires[k]; continue; }
      if ((this.tick & 3) === 0) this.fireParts(cx * T, cy * T, T, T * 0.6);
      if (f.t % 30 === 0) for (d = 0; d < 4; d++) if (this.rand() < 0.45) this.igniteTile(cx + [1, -1, 0, 0][d], cy + [0, 0, 1, -1][d]);
      for (i = 0; i < this.players.length; i++) {
        p = this.players[i];
        if (p.x < cx * T + T + 1 && p.x + p.w > cx * T - 1 && p.y < cy * T + T + 1 && p.y + p.h > cy * T - 1) this.ignite(p, null);
      }
      if (--f.t <= 0) { delete this.fires[k]; this.breakTile(cx, cy); this.addFlame(cx * T + 8, (cy + 1) * T); }
    }
    for (i = this.flames.length - 1; i >= 0; i--) {
      fl = this.flames[i];
      if ((this.tick + i) % 3 === 0) this.fireParts(fl.x - 5, fl.y - 6, 10, 5);
      for (n = 0; n < this.players.length; n++) {
        p = this.players[n];
        if (!p.carriedBy && Math.abs(p.x + p.w / 2 - fl.x) < 8 && p.y + p.h > fl.y - 7 && p.y < fl.y) this.ignite(p, null);
      }
      for (n = 0; n < this.items.length; n++) {
        it = this.items[n];
        if (it.def.volatile && !it.held && it.fuse < 0 && Math.abs(it.x + it.w / 2 - fl.x) < 9 && Math.abs(it.y + it.h - fl.y) < 6) it.fuse = it.def.kind === 'barrel' ? 30 : 1;
      }
      if ((this.tick + i) % 20 === 0) { cx = Math.floor(fl.x / T); cy = Math.floor((fl.y - 2) / T); this.igniteTile(cx - 1, cy); this.igniteTile(cx + 1, cy); this.igniteTile(cx, cy + 1); }
      if (--fl.life <= 0 || isSolid(this.tileAt(fl.x, fl.y - 2)) || !(isSolid(this.tileAt(fl.x, fl.y + 1)) || isOneWay(this.tileAt(fl.x, fl.y + 1)))) this.flames.splice(i, 1);
    }
  };

  // ------------------------------------------------------------------ flying debris (hats, armour, shells)
  W.addDebris = function (kind, x, y, vx, vy, extra) {
    if (this.debris.length >= 40) this.debris.shift();
    this.debris.push({ kind: kind, x: x, y: y, vx: vx, vy: vy, rot: 0, vr: (this.rand() - 0.5) * 0.5, life: 420, extra: extra });
  };
  W.updateDebris = function () {
    var i, d;
    for (i = this.debris.length - 1; i >= 0; i--) {
      d = this.debris[i];
      d.vy = Math.min(MAXFALL, d.vy + 0.25); d.x += d.vx; d.rot += d.vr;
      if (isSolid(this.tileAt(d.x, d.y))) { d.x -= d.vx; d.vx = -d.vx * 0.5; }
      d.y += d.vy;
      if (d.vy > 0 && (isSolid(this.tileAt(d.x, d.y + 2)) || isOneWay(this.tileAt(d.x, d.y + 2)))) {
        d.y = Math.floor((d.y + 2) / T) * T - 2; d.vy = d.vy > 1.5 ? -d.vy * 0.35 : 0; d.vx *= 0.6; d.vr *= 0.5;
        if (!d.vy) { d.rot += (Math.round(d.rot / Math.PI) * Math.PI - d.rot) * 0.3; d.vx *= 0.8; }
      }
      if (--d.life <= 0 || d.y > ROWS * T + 30) this.debris.splice(i, 1);
    }
  };

  // ------------------------------------------------------------------ particles
  W.addPart = function (x, y, vx, vy, life, color, size, grav, kind) {
    if (this.parts.length >= this.maxParts) return;
    this.parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, color: color, size: size || 1, grav: grav || 0, kind: kind || 0 });
  };
  W.burst = function (x, y, n, o) {
    var i, a, s;
    for (i = 0; i < n; i++) {
      a = this.rand() * Math.PI * 2; s = (o.speed || 2) * (0.3 + this.rand() * 0.7);
      this.addPart(x, y, Math.cos(a) * s, Math.sin(a) * s - (o.up || 0), Math.floor((o.life || 24) * (0.6 + this.rand() * 0.6)),
        o.color, o.size || 1, o.grav === undefined ? 0.1 : o.grav, o.kind || 0);
    }
  };

  // ------------------------------------------------------------------ players
  W.addPlayer = function (cfg) {
    var p = {
      idx: this.players.length, name: cfg.name || ('P' + (this.players.length + 1)), color: cfg.color || 0, skin: cfg.skin || 0, hat: cfg.hat || 0,
      bot: !!cfg.bot, diff: cfg.diff === undefined ? 1 : cfg.diff,
      x: 0, y: 0, w: 10, h: STAND_H, vx: 0, vy: 0, face: 1, ground: false, gtile: 0, plat: null, drop: 0,
      coyote: 0, jumpBuf: 0, airJumps: 1, jumping: false, crouch: false, slide: 0, stun: 0, rag: false, ragT: 0, dead: false, deadT: 0, held: null,
      inp: RR.blankInput(), prev: RR.blankInput(), aimUp: false, croakT: 0, swingT: 0, fireT: 0, throwT: 0, landT: 0,
      fx: { squash: 0, stretch: 0, flip: 0, spawn: 24, turn: 0, hatV: 0, hatY: 0 },   // animation only (read by the renderer, never by the rules)
      rot: 0, teleCd: 0, anim: 0, tongue: null, cause: '',
      glide: false, carry: null, carriedBy: null, thrownT: 0, thrownBy: null, lastHitBy: null, lastHitT: -999,
      armor: { head: false, body: false }, armorT: 0, burn: 0, burnBy: null, netted: false, hatOff: false, dummy: !!cfg.dummy,
      stats: cfg.stats || { kills: 0, deaths: 0, selfKO: 0, shots: 0, croaks: 0, throws: 0, air: 0, wins: 0 }
    };
    this.players.push(p);
    return p;
  };
  W.placePlayer = function (p, sp) {
    p.x = sp.x - p.w / 2; p.y = sp.y - p.h; p.vx = 0; p.vy = 0;
    p.face = sp.x < COLS * T / 2 ? 1 : -1;
  };
  W.revive = function (p, sp) {
    p.dead = false; p.deadT = 0; p.h = STAND_H; p.w = 10; p.crouch = false; p.slide = 0; p.stun = 0; p.rag = false; p.ragT = 0; p.rot = 0; p.held = null;
    if (p.carriedBy) { p.carriedBy.carry = null; p.carriedBy = null; }
    if (p.carry) { p.carry.carriedBy = null; p.carry = null; }
    p.burn = 0; p.netted = false; p.hatOff = false; p.thrownT = 0; p.armor = { head: false, body: false };
    p.fx = { squash: 0, stretch: 0, flip: 0, spawn: 24, turn: 0, hatV: 0, hatY: 0 };
    p.stew = false; p.stewT = 0;
    this.placePlayer(p, sp);
  };
  W.aliveCount = function () { var n = 0, i; for (i = 0; i < this.players.length; i++) if (!this.players[i].dead) n++; return n; };

  function setHeight(p, h) { p.y += p.h - h; p.h = h; }

  // animation timers: squash on landing, stretch on take-off, the double-jump flip, a springy hat. Visual only.
  W.animFx = function (p) {
    var f = p.fx;
    if (!f) f = p.fx = { squash: 0, stretch: 0, flip: 0, spawn: 0, turn: 0, hatV: 0, hatY: 0 };
    if (f.squash > 0) f.squash = Math.max(0, f.squash - 0.12);
    if (f.stretch > 0) f.stretch = Math.max(0, f.stretch - 0.09);
    if (f.flip > 0) { f.flip = Math.max(0, f.flip - 1 / 22); if (p.ground) f.flip = 0; }
    if (f.spawn > 0) f.spawn--;
    if (f.turn > 0) f.turn--;
    // the hat is on a spring: it lags behind the head and wobbles back
    f.hatV += (-f.hatY) * 0.3 - f.hatV * 0.25 + (p.ground ? 0 : p.vy * 0.03);
    f.hatY = Math.max(-3, Math.min(4, f.hatY + f.hatV));
  };

  W.updatePlayer = function (p) {
    var raw = p.inp, inp = raw, prev = p.prev, self = this, i, o;
    p.anim++;
    this.animFx(p);
    if (p.croakT > 0) p.croakT--;
    if (p.fireT > 0) p.fireT--;
    if (p.throwT > 0) p.throwT--;
    if (p.landT > 0) p.landT--;
    if (p.teleCd > 0) p.teleCd--;
    if (p.tongue && --p.tongue.t <= 0) p.tongue = null;
    if (p.armorT > 0) p.armorT--;
    if (p.thrownT > 0) { p.thrownT--; this.bodyHit(p); }
    if (p.burn > 0) this.updateBurn(p);
    if (p.dead) {
      if (p.carriedBy && this.stillCarried(p)) { p.deadT++; this.placeCarried(p.carriedBy); }
      else this.updateBody(p);
      this.copyPrev(p); return;
    }

    // voluntary ragdoll (toggle): go limp, drop what you hold, keep your momentum; press again to get up
    var ragP = raw.ragdoll && !prev.ragdoll && !this.frozen;
    if (p.rag) { p.ragT++; if (ragP && p.ragT > 8) { p.rag = false; if (p.stun <= 0) p.rot = 0; } }
    else if (ragP && p.stun <= 0) {
      p.rag = true; p.ragT = 0; p.slide = 0; p.swingT = 0;
      if (p.held && !p.lockHeld) this.releaseHeld(p, p.vx * 0.6, -1.5);
      if (p.carry) this.dropCarried(p, p.vx * 0.6, -1.5);
      this.sfx('thud', p.x);
    }
    // caught in a net: mash jump to wriggle free faster
    if (p.netted && raw.jump && !prev.jump && p.stun > 0) { p.stun = Math.max(1, p.stun - 14); this.burst(p.x + p.w / 2, p.y + 4, 3, { color: '#e8e8d0', speed: 1.2, life: 10, grav: 0 }); }
    if (p.netted && p.stun <= 0) p.netted = false;
    var stunned = p.stun > 0 || p.rag;
    var tauntP = raw.taunt && !prev.taunt;
    if (tauntP && (!stunned || p.carriedBy)) {   // every press quacks again at once, even over the previous quack
      p.croakT = 28; p.stats.croaks++;
      this.sfx('croak', p.x, (0.8 + p.idx * 0.13) * (1 + 0.7 * RR.clamp(raw.pitch || 0, 0, 1)));
      this.rumble(p.idx, 0.12, 40);
    }
    // holding the croak button keeps the throat sac puffed up (half of the 28-tick croak is the peak)
    if (raw.taunt && p.croakT > 0 && p.croakT <= 14 && !stunned) p.croakT = 14;
    // story: frogs on the chopper's rope or ladder (or inside it) are moved by the story, not by physics
    if (p.inHeli || p.onRope || p.onLadder) { this.copyPrev(p); return; }
    // being carried: ride along until the stun wears off or you un-ragdoll, then hop free
    if (p.carriedBy) {
      if (this.stillCarried(p) && stunned) {
        if (p.stun > 0) p.stun--;
        this.placeCarried(p.carriedBy); this.copyPrev(p); return;
      }
      if (p.carriedBy) this.dropCarried(p.carriedBy, p.carriedBy.face * -1, -4.2);
    }
    if (this.frozen || stunned) inp = BLANK;
    var jumpP = inp.jump && !prev.jump, grabP = inp.grab && !prev.grab, fireP = inp.fire && !prev.fire, dropP = inp.drop && !prev.drop;
    if (this.frozen) { jumpP = grabP = fireP = dropP = false; }

    if (stunned) {
      if (p.stun > 0) p.stun--;
      if (p.rag && p.stun <= 0 && p.ground) p.rot += (Math.round(p.rot / Math.PI) * Math.PI + Math.PI / 2 - p.rot) * 0.25;
      else p.rot += p.vx * 0.14 + 0.08;
      if (p.stun === 0 && !p.rag) { p.rot = 0; p.netted = false; }
    }
    // holding strafe locks the facing direction
    if (!stunned && p.slide <= 0 && !inp.strafe && Math.abs(inp.mx) > 0.3) {
      if ((inp.mx > 0 ? 1 : -1) !== p.face && p.ground && Math.abs(p.vx) > 1.4) {
        p.fx.turn = 7; if (Math.abs(p.vx) > 2.2) this.rumble(p.idx, 0.1, 40);
        for (i = 0; i < 3; i++) this.addPart(p.x + p.w / 2 - p.face * 3, p.y + p.h - 1, p.vx * 0.15 + (this.rand() - 0.5) * 0.6, -0.2 - this.rand() * 0.4, 12, '#e8e8e8', 2, 0);
      }
      p.face = inp.mx > 0 ? 1 : -1;
    }
    p.aimUp = inp.my < -0.6 && !p.crouch;

    // crouch & slide
    var wantCrouch = (inp.crouch && p.ground) || p.rag;
    if (wantCrouch && !p.crouch) {
      p.crouch = true; setHeight(p, CROUCH_H);
      if (!p.rag && Math.abs(p.vx) > 1.7) { p.slide = 36; p.vx = clamp(p.vx * 1.4, -4.4, 4.4); this.sfx('slide', p.x); }
    } else if (!wantCrouch && p.crouch && !(p.slide > 0 && p.ground && inp.crouch)) {
      if (this.boxFree(p.x, p.y - (STAND_H - CROUCH_H), p.w, STAND_H)) { p.crouch = false; p.slide = 0; setHeight(p, STAND_H); }
    }
    if (p.slide > 0) {
      p.slide--;
      if (Math.abs(p.vx) < 0.5) p.slide = 0;
      if (p.ground && (p.anim & 3) === 0) this.addPart(p.x + p.w / 2, p.y + p.h, -p.vx * 0.2, -0.3, 12, '#e8e8e8', 2, 0);
    }

    // horizontal movement
    var ice = p.ground && p.gtile === ICE;
    var acc = p.ground ? (ice ? 0.07 : 0.5) : 0.32;
    var fr = p.ground ? (ice ? 0.985 : 0.72) : 0.94;
    var max = p.crouch ? 1.1 : RUN, target;
    if (stunned) p.vx *= p.ground ? 0.94 : 0.995;
    else if (p.slide > 0) p.vx *= ice ? 0.996 : 0.972;
    else if (Math.abs(inp.mx) > 0.15) {
      target = inp.mx * max;
      if (p.vx < target) p.vx = Math.min(target, p.vx + acc); else if (p.vx > target) p.vx = Math.max(target, p.vx - acc);
    } else { p.vx *= fr; if (Math.abs(p.vx) < 0.05) p.vx = 0; }

    // jumping (buffer + coyote + variable height) and dropping through thin platforms
    if (p.ground) { p.coyote = 6; p.airJumps = 1; } else if (p.coyote > 0) p.coyote--;
    if (jumpP) p.jumpBuf = 7; else if (p.jumpBuf > 0) p.jumpBuf--;
    var onThin = p.ground && (isOneWay(p.gtile) || p.plat);
    if (jumpP && onThin && (inp.my > 0.5 || inp.crouch)) {
      p.drop = 10; p.jumpBuf = 0; p.coyote = 0; p.ground = false;
    } else if (p.jumpBuf > 0 && p.coyote > 0 && !stunned) {
      p.vy = -JUMP; p.jumpBuf = 0; p.coyote = 0; p.jumping = true; p.ground = false; p.slide = 0; p.fx.stretch = 1; p.fx.squash = 0; p.fx.hatV = 1.2;
      this.sfx('jump', p.x);
      this.burst(p.x + p.w / 2, p.y + p.h, 3, { color: '#f0f0f0', speed: 1, life: 12, grav: 0, size: 2 });
    } else if (jumpP && !p.ground && p.airJumps > 0 && !stunned && !p.carriedBy && !this.frozen &&
        !(p.vy > 0 && !this.boxFree(p.x, p.y + p.h, p.w, 10))) {
      // double jump: one extra jump in the air (a press just above the floor stays a buffered ground jump)
      p.airJumps--; p.vy = -JUMP * 0.9; p.jumpBuf = 0; p.jumping = true; p.slide = 0; p.landT = 0; p.fx.flip = 1; p.fx.flipDir = Math.abs(p.vx) > 0.3 ? (p.vx > 0 ? 1 : -1) : p.face; p.fx.stretch = 0.7; p.fx.hatV = 1.5;
      this.rumble(p.idx, 0.15, 45);
      for (i = 0; i < 8; i++) { o = i / 8 * Math.PI * 2; this.addPart(p.x + p.w / 2 + Math.cos(o) * 4, p.y + p.h + Math.sin(o) * 2, Math.cos(o) * 1.4, Math.sin(o) * 0.5, 12, '#ffffff', 1, 0, 3); }
      this.sfx('jump2', p.x);
      this.burst(p.x + p.w / 2, p.y + p.h, 6, { color: '#ffffff', speed: 1.6, life: 14, grav: 0, size: 2 });
    }
    if (p.jumping && !inp.jump && p.vy < -2.2) { p.vy = -2.2; p.jumping = false; }
    if (p.vy >= 0) p.jumping = false;
    if (p.drop > 0) p.drop--;

    p.vy = Math.min(MAXFALL, p.vy + this.gravity);
    // flutter: holding jump while falling slows the fall to a glide (legs kicking like mad)
    p.glide = false;
    p.jumpHeld = inp.jump ? (p.jumpHeld || 0) + 1 : 0;
    if (!stunned && !p.ground && p.jumpHeld > 8 && p.vy > GLIDE * 0.6 && !this.frozen) {
      p.vy = Math.min(p.vy, GLIDE); p.glide = true;
      if ((p.anim % 9) === 0) this.addPart(p.x + p.w / 2 + (this.rand() - 0.5) * 8, p.y + p.h, (this.rand() - 0.5) * 0.6, 0.4, 14, '#e8f0ff', 1, 0);
    }
    var push = p.ground ? (p.gtile === CONVL ? -0.9 : (p.gtile === CONVR ? 0.9 : 0)) : 0;
    var hx = this.moveX(p, clamp(p.vx, -11, 11) + push);
    if (hx) p.vx = stunned ? -p.vx * 0.5 : 0;
    var wasGround = p.ground, vyBefore = p.vy;
    p.plat = null;
    var hy = this.moveY(p, clamp(p.vy, -11, MAXFALL));
    if (hy > 0) {
      p.ground = true; p.vy = 0;
      if (!wasGround && vyBefore > 1.5) { p.fx.squash = Math.min(1, vyBefore / 8); p.fx.stretch = 0; p.fx.flip = 0; p.fx.hatV = -vyBefore * 0.25; }
      if (!wasGround && vyBefore > 5.5 && !p.dead) this.rumble(p.idx, 0.18 + (vyBefore - 5.5) * 0.08, 70);
      if (!wasGround && vyBefore > 3) {
        p.landT = 7; this.sfx('land', p.x);
        this.burst(p.x + p.w / 2, p.y + p.h, 4, { color: '#f0f0f0', speed: 1.2, life: 12, grav: 0, size: 2 });
      }
      if (p.gtile === FALLP) this.touchFalling(p);
      if (this.springUnder(p) >= 0) { p.vy = -SPRINGV; p.ground = false; p.jumping = false; p.coyote = 0; p.jumpBuf = 0; p.airJumps = 1; p.fx.stretch = 1; p.fx.squash = 0; p.fx.hatV = 2; this.rumble(p.idx, 0.4, 90); }
    } else { p.ground = false; if (hy < 0) p.vy = 0; p.stats.air++; }
    if (p.carry) { if (p.carry.carriedBy !== p) p.carry = null; else this.placeCarried(p); }

    // actions
    // one button picks up and throws: empty hands grab, full hands throw (down = drop at your feet, up = high diagonal throw)
    var throwMode = inp.crouch || inp.my > 0.5 ? 'drop' : (inp.my < -0.6 ? 'up' : 'throw');
    if (p.lockHeld) { if (grabP && this.onPower) this.onPower(p); grabP = false; dropP = false; }
    if (grabP) {
      if (p.carry) this.throwCarry(p, throwMode);
      else if (p.held) { if (!this.tryArmor(p)) this.throwHeld(p, throwMode); }
      else this.tryGrab(p);
    }
    if (dropP && p.held) this.throwHeld(p, throwMode);
    if (dropP && p.carry) this.throwCarry(p, throwMode);
    if (p.held) this.useWeapon(p, p.held, inp.fire, fireP, inp);

    // melee swing
    if (p.swingT > 0) {
      p.swingT--;
      var sx = p.face > 0 ? p.x + p.w / 2 : p.x + p.w / 2 - 24, sy = p.y - 5;
      for (i = 0; i < this.players.length; i++) {
        o = this.players[i];
        if (o !== p && !o.dead && !o.carriedBy && o.x < sx + 24 && o.x + o.w > sx && o.y < sy + p.h + 8 && o.y + o.h > sy) this.hit(o, p, 'sword', o.y + o.h / 2, p.face);
      }
      if (p.swingT === 6) this.smash(Math.floor((p.x + p.w / 2 + p.face * 14) / T), Math.floor((p.y + 6) / T));
      for (i = 0; i < this.items.length; i++) {
        o = this.items[i];
        if (o.def.kind === 'target' && !o.dead && o.x < sx + 24 && o.x + o.w > sx && o.y < sy + p.h + 8 && o.y + o.h > sy) this.hitTarget(o);
      }
      for (i = 0; i < this.projs.length; i++) {
        o = this.projs[i];
        if (o.owner !== p && !o.def.flame && o.x > sx - 2 && o.x < sx + 26 && o.y > sy && o.y < sy + p.h + 8) {
          o.vx = -o.vx; o.vy = -o.vy; o.owner = p; o.age = 0; o.life = Math.max(o.life, 40);
          this.sfx('clang', p.x); this.burst(o.x, o.y, 5, { color: '#fff6c9', speed: 2, life: 10, grav: 0 });
        }
      }
    }

    // hazards
    if (!p.dead) {
      var cx0 = Math.floor((p.x + 2) / T), cx1 = Math.floor((p.x + p.w - 2) / T), cyb = Math.floor((p.y + p.h - 1) / T), cyt = Math.floor((p.y + 2) / T), cx, cy, t;
      for (cy = cyt; cy <= cyb && !p.dead; cy++) for (cx = cx0; cx <= cx1; cx++) {
        t = this.tile(cx, cy);
        if (t === LAVA && p.y + p.h > cy * T + 5) { this.kill(p, null, 'lava'); break; }
        if (t === SPIKE && p.y + p.h > cy * T + 7) { this.kill(p, null, 'spikes'); break; }
      }
      if (!p.dead && p.y > ROWS * T + 24) this.kill(p, null, 'fall');
      if (!p.dead && this.sdActive && p.y + p.h > this.sdY + 4) this.kill(p, null, 'sudden');
    }
    // challenge goal flag
    if (!p.dead && !p.bot) for (i = 0; i < this.items.length; i++) {
      o = this.items[i];
      if (o.def.kind === 'goal' && p.x < o.x + o.w && p.x + p.w > o.x && p.y < o.y + o.h && p.y + p.h > o.y) this.goalReached = p;
    }
    this.copyPrev(p);
  };

  // ------------------------------------------------------------------ springs, carrying, burning
  W.springUnder = function (e) {
    var cy = Math.floor((e.y + e.h + 1) / T), cx;
    for (cx = Math.floor((e.x + 1) / T); cx <= Math.floor((e.x + e.w - 1) / T); cx++) if (this.tile(cx, cy) === SPRING) {
      this.springT[cy * COLS + cx] = 12; this.sfx('boing', e.x);
      return cy * COLS + cx;
    }
    return -1;
  };
  W.stillCarried = function (p) {
    var c = p.carriedBy;
    if (c && !c.dead && c.carry === p) return true;
    if (c && c.carry === p) c.carry = null;
    p.carriedBy = null;
    return false;
  };
  W.placeCarried = function (c) {
    var o = c.carry;
    if (!o) return;
    o.x = c.x + c.w / 2 - o.w / 2 + c.face * 3; o.y = c.y - o.h + 3;
    if (!this.boxFree(o.x, o.y, o.w, o.h)) { o.x = c.x + c.w / 2 - o.w / 2; if (!this.boxFree(o.x, o.y, o.w, o.h)) o.y = c.y + c.h - o.h; }
    o.vx = c.vx; o.vy = c.vy; o.ground = false; o.plat = null; o.rot = c.face * Math.PI / 2;
  };
  W.grabBody = function (p, o) {
    p.carry = o; o.carriedBy = p; o.thrownT = 0; o.vx = o.vy = 0;
    if (!o.dead) { if (!o.rag) o.stun = Math.max(o.stun, 50); if (o.held) this.releaseHeld(o, 0, -2); if (o.carry) this.dropCarried(o, 0, -1); }
    p.tongue = { x: o.x + o.w / 2, y: o.y + o.h / 2, t: 7 };
    this.placeCarried(p);
    this.sfx('pickup', p.x, 0.7); this.rumble(p.idx, 0.3, 80); if (!o.dead) this.rumble(o.idx, 0.5, 120);
  };
  W.dropCarried = function (c, vx, vy) {
    var o = c.carry;
    if (!o) return null;
    c.carry = null; o.carriedBy = null;
    o.x = c.x + c.w / 2 - o.w / 2; o.y = c.y - o.h + 3;
    if (!this.boxFree(o.x, o.y, o.w, o.h)) o.y = c.y + c.h - o.h;
    o.vx = vx; o.vy = vy; o.ground = false;
    return o;
  };
  W.throwCarry = function (p, mode) {
    var o, vx, vy;
    if (mode === 'drop') { vx = p.face * 1 + p.vx * 0.5; vy = -1; }
    else if (mode === 'up') { vx = p.face * 2.6 + p.vx * 0.5; vy = -7; }
    else { vx = p.face * 5.4 + p.vx * 0.5; vy = -1.8; }
    o = this.dropCarried(p, vx, vy);
    if (!o) return;
    if (mode !== 'drop') { o.thrownT = 45; o.thrownBy = p; }
    o.lastHitBy = p; o.lastHitT = this.tick;
    if (!o.dead) o.stun = Math.max(o.stun, 34);
    p.throwT = 9; p.stats.throws++;
    this.sfx('throw', p.x); this.rumble(p.idx, mode === 'drop' ? 0.1 : 0.35, 80);
  };
  // a thrown frog or body bowls other frogs over
  W.bodyHit = function (b) {
    var i, o;
    if (Math.abs(b.vx) + Math.abs(b.vy) < 3.2 || b.carriedBy) return;
    for (i = 0; i < this.players.length; i++) {
      o = this.players[i];
      if (o === b || o.dead || o === b.thrownBy || o.carriedBy || o.stun > 0) continue;
      if (b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y) {
        this.stunPlayer(o, 42, b.vx * 0.6, -2.6, b.thrownBy);
        b.vx *= -0.3; b.vy = -2; b.thrownT = 0;
        this.sfx('bonk', o.x); this.burst(o.x + 5, o.y, 5, { color: '#ffe98a', speed: 1.5, life: 16, grav: 0 });
        return;
      }
    }
  };
  W.updateBurn = function (p) {
    if (p.burn > 0 && !p.dead && (p.burn % 20) === 0) this.rumble(p.idx, 0.3, 90);
    var i, o;
    if ((p.anim & 1) === 0) this.fireParts(p.x, p.y, p.w, p.h);
    for (i = 0; i < this.players.length; i++) {
      o = this.players[i];
      if (o !== p && !o.dead && !(o.burn > 0) && o.x < p.x + p.w && o.x + o.w > p.x && o.y < p.y + p.h && o.y + o.h > p.y) this.ignite(o, p.burnBy || p);
    }
    if (--p.burn <= 0) { p.burn = 0; if (!p.dead) this.hit(p, p.burnBy, 'fire'); }
  };
  W.copyPrev = function (p) {
    var a = p.inp, b = p.prev;
    b.jump = a.jump; b.grab = a.grab; b.fire = a.fire; b.drop = a.drop; b.taunt = a.taunt; b.crouch = a.crouch; b.ragdoll = a.ragdoll;
  };
  W.updateBody = function (p) {
    var vyb, hx, hy, t;
    p.deadT++;
    p.vy = Math.min(MAXFALL, p.vy + this.gravity);
    p.vx *= p.ground ? 0.86 : 0.995;
    hx = this.moveX(p, clamp(p.vx, -11, 11)); if (hx) p.vx = -p.vx * 0.45;
    vyb = p.vy; p.plat = null;
    hy = this.moveY(p, p.vy);
    if (hy > 0) {
      if (vyb > 2.6) { p.vy = -vyb * 0.38; p.ground = false; this.sfx('thud', p.x); } else { p.vy = 0; p.ground = true; }
      if (p.gtile === CONVL) this.moveX(p, -0.9); else if (p.gtile === CONVR) this.moveX(p, 0.9);
      if (this.springUnder(p) >= 0) { p.vy = -SPRINGV * 0.8; p.ground = false; }
    } else { p.ground = false; if (hy < 0) p.vy = 0; }
    if (p.ground) p.rot += (Math.round(p.rot / Math.PI) * Math.PI + Math.PI / 2 - p.rot) * 0.25; else p.rot += p.vx * 0.12 + 0.05;
    t = this.tileAt(p.x + p.w / 2, p.y + p.h - 1);
    if (t === LAVA) { p.vy = Math.min(p.vy, 0.25); p.vx *= 0.8; if ((p.deadT & 7) === 0) this.addPart(p.x + 5, p.y, 0, -0.6, 20, '#ffb030', 2, 0); if (!p.stew) this.makeStew(p); }
    if (p.stew) {
      p.stewT++;
      if (this.tileAt(p.x + p.w / 2, p.y + p.h - 3) === LAVA) { p.vy = Math.max(p.vy - 0.7, -0.9); p.rot = 0; }
      if ((p.stewT % 26) === 0 && !RR.settings.perfMode) this.addPart(p.x + p.w / 2 + (this.rand() - 0.5) * 8, p.y - 2, (this.rand() - 0.5) * 0.2, -0.45, 40, '#e8eef8', 3, -0.004, 4);
    }
  };
  W.touchFalling = function (p) {
    var cy = Math.floor((p.y + p.h + 1) / T), cx, idx;
    for (cx = Math.floor(p.x / T); cx <= Math.floor((p.x + p.w - 0.01) / T); cx++) {
      if (this.tile(cx, cy) === FALLP) {
        idx = cy * COLS + cx;
        if (!this.tileTimers[idx]) this.tileTimers[idx] = { t: 30, gone: false };
      }
    }
  };

  // a hit that armour can soak up (bullets, blades, nets of fire excluded). Returns true if the frog died.
  W.hit = function (o, by, cause, hy, dir) {
    var head, slot, c;
    if (o.dead || this.noDamage) return false;
    if (this.guard && this.guard(o, by, cause)) return false;
    if (o.armorT > 0) return false;
    if (cause !== 'explosion' && cause !== 'fire' && cause !== 'laser' && (o.armor.head || o.armor.body)) {
      head = hy === undefined ? false : hy < o.y + o.h * 0.45;
      slot = (head && o.armor.head) || !o.armor.body ? 'head' : 'body';
      o.armor[slot] = false; o.armorT = 14;
      this.addDebris(slot === 'head' ? 'helmet' : 'vest', o.x + o.w / 2, o.y + (slot === 'head' ? 0 : 6), (dir || 0) * 1.6 + (this.rand() - 0.5), -3.5);
      o.vx += (dir || 0) * 1.8;
      this.burst(o.x + o.w / 2, o.y + 4, 6, { color: '#ffffff', speed: 2, life: 10, grav: 0 });
      this.sfx('clang', o.x); this.rumble(o.idx, 0.5, 120);
      return false;
    }
    this.kill(o, by, cause);
    return true;
  };
  W.kill = function (p, killer, cause) {
    if (p.dead || this.noDamage) return;
    if (this.guard && this.guard(p, killer, cause)) return;
    if (!killer && p.lastHitBy && p.lastHitBy !== p && this.tick - p.lastHitT < 240) killer = p.lastHitBy;
    p.dead = true; p.deadT = 0; p.cause = cause; p.stats.deaths++;
    if (killer && killer !== p) killer.stats.kills++; else p.stats.selfKO++;
    if (p.held) this.releaseHeld(p, (this.rand() - 0.5) * 3, -3);
    if (p.carry) this.dropCarried(p, (this.rand() - 0.5) * 2, -2);
    p.crouch = false; p.slide = 0; p.stun = 0; p.rag = false; p.swingT = 0; p.netted = false;
    if (cause === 'fire') p.burn = 90;
    // what the frog wore flies off and lands as items anyone can pick up and wear (lost in lava or a pit)
    var keep = cause !== 'lava' && cause !== 'fall';
    if (p.hat && !p.hatOff) { p.hatOff = true; if (keep) this.dropWear(p, 'hat', p.hat, (this.rand() - 0.5) * 3, -4.5 - this.rand() * 1.5); }
    if (p.armor.head) { p.armor.head = false; if (keep) this.dropWear(p, 'helmet', null, (this.rand() - 0.5) * 3, -4); }
    if (p.armor.body) { p.armor.body = false; if (keep) this.dropWear(p, 'vest', null, (this.rand() - 0.5) * 3, -3); }
    setHeight(p, 8);
    if (cause !== 'lava' && cause !== 'fall') { p.vy = -4.2 - this.rand() * 1.5; p.vx += (this.rand() - 0.5) * 3; }
    var c = RR.COLORS[p.color % RR.COLORS.length];
    this.burst(p.x + 5, p.y + 4, 14, { color: c.body, speed: 3, life: 34, grav: 0.14, size: 2, kind: 1 });
    this.burst(p.x + 5, p.y + 4, 6, { color: '#ffffff', speed: 2.2, life: 18, grav: 0, size: 1 });
    if (cause === 'lava') this.burst(p.x + 5, p.y + p.h, 10, { color: '#ffb030', speed: 2.5, life: 26, grav: 0.15, up: 2, size: 2 });
    this.sfx(cause === 'lava' ? 'splash' : 'die', p.x, 0.85 + p.idx * 0.1);
    this.shake = Math.max(this.shake, 4.5);
    this.rumble(p.idx, 1, 280);
    if (killer && killer !== p && killer.idx !== undefined) this.rumble(killer.idx, 0.35, 90);
    this.events.push({ type: 'kill', victim: p.idx, killer: killer ? killer.idx : -1, cause: cause, tick: this.tick });
    if (cause === 'lava' || cause === 'fire' || p.burn > 0 || (cause === 'sudden' && this.level.theme !== 'sewer')) this.makeStew(p);
  };
  // a frog that is cooked (lava, fire, burning, a body that catches fire or drops into lava) turns into a pot of frog stew
  W.makeStew = function (p) {
    if (!p.dead || p.stew) return;
    p.stew = true; p.stewT = 0;
    this.burst(p.x + p.w / 2, p.y + p.h - 4, 10, { color: '#f0f0f0', speed: 1.6, life: 30, grav: -0.04, size: 3, kind: 4 });
    this.burst(p.x + p.w / 2, p.y + p.h - 4, 6, { color: '#ffd24a', speed: 2.2, life: 16, grav: 0.1, size: 1 });
    this.sfx('stew', p.x);
  };
  W.stunPlayer = function (p, ticks, vx, vy, by) {
    if (p.dead || p.carriedBy) return;
    if (this.guard && this.guard(p, by, 'stun')) return;
    p.stun = Math.max(p.stun, ticks); p.vx = vx; p.vy = vy; p.ground = false; p.slide = 0;
    if (by && by !== p) { p.lastHitBy = by; p.lastHitT = this.tick; }
    this.rumble(p.idx, Math.min(0.8, 0.3 + ticks / 120), 140);
    if (p.held && !p.lockHeld) this.releaseHeld(p, vx * 0.4, -2.5);
    if (p.carry) this.dropCarried(p, vx * 0.4, -2);
  };
  W.hitTarget = function (it) {
    if (it.dead) return;
    it.dead = true; this.targetsHit++;
    this.burst(it.x + it.w / 2, it.y + it.h / 2, 12, { color: '#ff5060', speed: 2.6, life: 22, grav: 0.1, size: 2 });
    this.burst(it.x + it.w / 2, it.y + it.h / 2, 6, { color: '#ffffff', speed: 2, life: 14, grav: 0 });
    this.sfx('target', it.x); this.rumble(0, 0.3, 70);
  };

  // ------------------------------------------------------------------ items / weapons
  W.spawnItem = function (id, x, yBottom) {
    var d = RR.WEAPONS[id], w = d.w || 12, h = d.h || 7;
    var it = { id: id, def: d, x: x - w / 2, y: yBottom - h, w: w, h: h, vx: 0, vy: 0, ammo: d.ammo, cd: 0, held: null, thrown: 0, thrownBy: null,
      rot: 0, ground: false, gtile: 0, plat: null, drop: 0, fuse: -1, armed: false, armT: 0, charge: 0, noPick: 0, spawner: null, dead: false, age: 0, face: 1 };
    this.items.push(it);
    return it;
  };
  W.fillSpawner = function (s) {
    if (!this.pool.length) return;
    var id = this.pool[Math.floor(this.rand() * this.pool.length)];
    s.item = this.spawnItem(id, s.x, s.y); s.item.spawner = s;
  };
  W.dropWear = function (p, id, hatVal, vx, vy) {
    var it = this.spawnItem(id, p.x + p.w / 2, p.y + (id === 'vest' ? 10 : 4));
    if (!this.boxFree(it.x, it.y, it.w, it.h)) it.y = p.y + p.h - it.h;
    it.hatVal = hatVal; it.vx = vx; it.vy = vy; it.noPick = 24; it.ground = false;
    return it;
  };
  // put on a hat lying in the world; the hat you had on drops (so hats can be swapped back and forth)
  W.wearHat = function (p, it) {
    if (p.hat && !p.hatOff) this.dropWear(p, 'hat', p.hat, -p.face * 1.4, -3).noPick = 40;
    p.hat = it.hatVal; p.hatOff = false; it.dead = true;
    this.burst(p.x + p.w / 2, p.y - 2, 6, { color: '#ffffff', speed: 1.4, life: 12, grav: 0 });
    this.sfx('equip', p.x); this.rumble(p.idx, 0.25, 70);
  };
  W.equipArmor = function (p, it) {
    p.armor[it.def.slot] = true; it.dead = true;
    if (it.spawner) { it.spawner.item = null; it.spawner.timer = RESPAWN; it.spawner = null; }
    this.burst(p.x + p.w / 2, p.y + (it.def.slot === 'head' ? 0 : 7), 6, { color: '#ffffff', speed: 1.4, life: 12, grav: 0 });
    this.sfx('equip', p.x); this.rumble(p.idx, 0.25, 70);
  };
  // grab pressed with full hands: armour within reach goes on instead of throwing
  W.tryArmor = function (p) {
    var i, it, px = p.x + p.w / 2, py = p.y + p.h / 2;
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if ((it.def.kind !== 'armor' && it.def.kind !== 'hat') || it.held || it.dead || it.noPick > 0 || (it.def.kind === 'armor' && p.armor[it.def.slot])) continue;
      if (RR.dist(px, py, it.x + it.w / 2, it.y + it.h / 2) < 18) { if (it.def.kind === 'hat') this.wearHat(p, it); else this.equipArmor(p, it); return true; }
    }
    return false;
  };
  W.tryGrab = function (p) {
    var best = null, bd = 28, i, it, d, px = p.x + p.w / 2, py = p.y + p.h / 2, o, body = null, bbd = 22;
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.held || it.dead || it.def.pick === false || it.noPick > 0 || it === p.held) continue;
      if (it.def.kind === 'armor' && p.armor[it.def.slot]) continue;
      d = RR.dist(px, py, it.x + it.w / 2, it.y + it.h / 2);
      if (d < bd) { bd = d; best = it; }
    }
    // limp, stunned or knocked-out frogs can be picked up too
    for (i = 0; i < this.players.length; i++) {
      o = this.players[i];
      if (o === p || o.carriedBy || o.carry || !(o.dead || o.stun > 0 || o.rag)) continue;
      d = RR.dist(px, py, o.x + o.w / 2, o.y + o.h / 2);
      if (d < bbd) { bbd = d; body = o; }
    }
    // gear lying next to a body wins over the body itself (a KO'd frog's hat usually lands right beside it)
    if (body && (!best || bbd < bd - (best.def.kind === 'hat' || best.def.kind === 'armor' ? 10 : 0))) { this.grabBody(p, body); return true; }
    if (!best) return false;
    if (best.def.kind === 'armor') { this.equipArmor(p, best); return true; }
    if (best.def.kind === 'hat') { this.wearHat(p, best); return true; }
    if (p.held) this.releaseHeld(p, -p.face * 1.2, -2);
    p.tongue = { x: best.x + best.w / 2, y: best.y + best.h / 2, t: 7 };
    best.held = p; p.held = best; best.thrown = 0; best.vx = best.vy = 0; best.rot = 0; best.plat = null;
    if (best.def.kind === 'banana' || best.def.kind === 'mine') { best.armed = true; best.armT = 0; }
    if (best.spawner) { best.spawner.item = null; best.spawner.timer = RESPAWN; best.spawner = null; }
    this.sfx('pickup', p.x); this.rumble(p.idx, 0.14, 45);
    return true;
  };
  W.releaseHeld = function (p, vx, vy) {
    var it = p.held;
    if (!it) return null;
    p.held = null; it.held = null;
    it.x = p.x + p.w / 2 - it.w / 2; it.y = p.y + 1;
    if (!this.boxFree(it.x, it.y, it.w, it.h)) { it.y = p.y + p.h - it.h; }
    it.vx = vx; it.vy = vy; it.noPick = 14; it.ground = false; it.charge = 0;
    return it;
  };
  W.throwHeld = function (p, mode) {
    var it = p.held, vx, vy;
    if (!it) return;
    if (mode === 'drop') { vx = p.face * 0.9 + p.vx * 0.5; vy = -1; }
    else if (mode === 'up') { vx = p.face * 3.2 + p.vx * 0.5; vy = -7.2; }
    else { vx = p.face * 6.4 + p.vx * 0.5; vy = -2.7; }
    this.releaseHeld(p, vx, vy);
    if (mode !== 'drop') { it.thrown = 50; it.thrownBy = p; }
    p.throwT = 9; p.stats.throws++;
    this.sfx('throw', p.x); this.rumble(p.idx, mode === 'drop' ? 0.08 : 0.22, 60);
  };
  W.useWeapon = function (p, it, held, pressed, inp) {
    var d = it.def;
    if (d.kind === 'gun') {
      if ((d.auto ? held : pressed) && it.cd <= 0) {
        if (it.ammo > 0) this.fireGun(p, it); else if (pressed) { this.sfx('empty', p.x); this.rumble(p.idx, 0.06, 30, 0.3); }
      }
    } else if (d.kind === 'beam') {
      if (pressed && it.cd <= 0 && it.charge <= 0) {
        if (it.ammo > 0) { it.charge = d.chargeT; this.sfx('charge', p.x); this.rumble(p.idx, 0.12, d.chargeT * 16, 0.25); } else this.sfx('empty', p.x);
      }
    } else if (d.kind === 'melee') {
      if (pressed && it.cd <= 0) { it.cd = d.cooldown; p.swingT = 10; p.vx += p.face * 1.3; p.stats.shots++; this.sfx('sword', p.x); this.rumble(p.idx, 0.25, 60); }
    } else if (d.kind === 'grenade') {
      if (pressed && it.fuse < 0) { it.fuse = d.fuse; this.sfx('pin', p.x); this.rumble(p.idx, 0.15, 40); }
    } else if (d.kind === 'mine' || d.kind === 'banana') {
      if (pressed) this.throwHeld(p, p.crouch ? 'drop' : 'throw');
    } else if (d.kind === 'saw') {
      this.runSaw(p, it, held);
    } else if (d.kind === 'horn') {
      // the kazoo: stick up = higher note, down = lower; the triggers bend it further
      if ((pressed || (held && it.cd <= 0)) && it.cd <= 0) {
        var pitch = 1 - (inp ? inp.my : 0) * 0.45 + (inp && inp.pitch ? inp.pitch * 0.5 : 0);
        it.cd = d.cooldown; p.fireT = 6;
        this.sfx('kazoo', p.x, pitch); this.rumble(p.idx, 0.08, 50);
        this.addPart(p.x + p.w / 2 + p.face * 12, p.y + 2, p.face * 0.6, -0.9 - (1 - (inp ? inp.my : 0)) * 0.3, 40, ['#ffe14a', '#7dff4a', '#ff7ad0', '#9fe8ff'][Math.floor(this.rand() * 4)], 1, -0.005, 6);
      }
    }
  };
  // chainsaw-style log saw: hold to rev, then it chews through frogs, crates and glass in front of you
  W.runSaw = function (p, it, held) {
    var i, o, x0, x1, y0, y1;
    if (held && it.ammo > 0) it.rev = Math.min(14, (it.rev || 0) + 1); else it.rev = Math.max(0, (it.rev || 0) - 2);
    if (it.rev > 0 && (this.tick % (it.rev >= 8 ? 5 : 9)) === 0) this.sfx('saw', p.x, it.rev >= 8 ? 1.25 : 0.8);
    if (it.rev < 8) return;
    it.ammo--; p.fireT = 3;
    p.vx += p.face * 0.12;
    x0 = p.face > 0 ? p.x + p.w : p.x - 17; x1 = x0 + 17; y0 = p.y + (p.crouch ? 1 : 3); y1 = y0 + 9;
    if ((this.tick & 1) === 0) this.addPart(p.face > 0 ? x1 : x0, y0 + 4, p.face * (0.5 + this.rand()), -1 - this.rand(), 10, '#ffe98a', 1, 0.15);
    if ((this.tick % 6) === 0) this.rumble(p.idx, it.rev >= 8 ? 0.35 : 0.2, 70, 0.3);
    for (i = 0; i < this.players.length; i++) {
      o = this.players[i];
      if (o !== p && !o.dead && !o.carriedBy && o.x < x1 && o.x + o.w > x0 && o.y < y1 && o.y + o.h > y0) this.hit(o, p, 'saw', y0 + 4, p.face);
    }
    for (i = 0; i < this.items.length; i++) {
      o = this.items[i];
      if (o.def.kind === 'target' && !o.dead && o.x < x1 && o.x + o.w > x0 && o.y < y1 && o.y + o.h > y0) this.hitTarget(o);
    }
    this.smash(Math.floor((p.face > 0 ? x1 : x0) / T), Math.floor((y0 + 4) / T));
  };
  W.muzzle = function (p, len) {
    var ang = p.aimUp ? -Math.PI / 2 : (p.face > 0 ? 0 : Math.PI);
    var ox = p.x + p.w / 2, oy = p.y + (p.crouch ? 4 : 6);
    var mx = ox + Math.cos(ang) * len, my = oy + Math.sin(ang) * len;
    if (isSolid(this.tileAt(mx, my))) { mx = ox; my = oy; }
    return { x: mx, y: my, ang: ang };
  };
  W.fireGun = function (p, it) {
    var d = it.def, P = RR.PROJ[d.proj], m = this.muzzle(p, d.muzzle), i, a, sp;
    for (i = 0; i < d.pellets; i++) {
      a = m.ang + (this.rand() - 0.5) * 2 * d.spread;
      sp = d.speed * (1 - this.rand() * (d.speedVar || 0));
      this.projs.push({ type: d.proj, def: P, x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, owner: p,
        life: d.life + Math.floor(this.rand() * 4), age: 0, bounces: P.bounces || 0, bounced: false, dead: false });
    }
    it.ammo--; it.cd = d.cooldown; p.stats.shots++; p.fireT = 5;
    p.vx -= Math.cos(m.ang) * d.recoil;
    if (p.aimUp) p.vy += d.recoil * 0.5;
    if (!P.flame) {
      this.addPart(m.x, m.y, 0, 0, 3, '#fff6c9', 6, 0, 2);
      // spent casings fly out of the gun and bounce on the floor (shotguns spit red shells)
      if (d.casing !== false) this.addPart(p.x + p.w / 2, p.y + 5, -p.face * (0.8 + this.rand()), -1.8 - this.rand(), 90, d.proj === 'pellet' ? '#d04030' : '#d8b24a', d.proj === 'pellet' ? 2 : 1, 0.16, 3);
    }
    this.sfx(d.sfx, p.x);
    this.shake = Math.max(this.shake, d.shake || 0);
    this.rumble(p.idx, 0.2 + Math.min(0.7, (d.shake || 0) * 0.11 + (d.recoil || 0) * 0.08), 55 + Math.min(110, (d.shake || 0) * 18), 0.4 + Math.min(0.6, (d.shake || 0) * 0.1));
  };
  W.fireBeam = function (p, it) {
    var d = it.def, m = this.muzzle(p, d.muzzle), dx = Math.cos(m.ang), dy = Math.sin(m.ang), x = m.x, y = m.y, n, i, o, t, cx, cy;
    for (n = 0; n < 180; n++) {
      x += dx * 4; y += dy * 4;
      if (x < 0 || x > COLS * T || y < -40 || y > ROWS * T + 20) break;
      cx = Math.floor(x / T); cy = Math.floor(y / T); t = this.tile(cx, cy);
      if (t === CRATE || t === GLASS) this.smash(cx, cy); else if (isSolid(t)) break;
      for (i = 0; i < this.players.length; i++) {
        o = this.players[i];
        if (o !== p && !o.dead && x > o.x - 2 && x < o.x + o.w + 2 && y > o.y - 2 && y < o.y + o.h + 2) this.hit(o, p, 'laser', y, dx);
      }
      for (i = 0; i < this.items.length; i++) {
        o = this.items[i];
        if (o.def.volatile && !o.held && o.fuse !== 1 && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) o.fuse = 1;
        if (o.def.kind === 'target' && !o.dead && x > o.x - 1 && x < o.x + o.w + 1 && y > o.y - 1 && y < o.y + o.h + 1) this.hitTarget(o);
      }
    }
    this.beams.push({ x1: m.x, y1: m.y, x2: x, y2: y, life: 12, max: 12 });
    this.burst(x, y, 8, { color: '#ff7ad0', speed: 2.5, life: 14, grav: 0 });
    it.ammo--; it.cd = d.cooldown; p.stats.shots++; p.fireT = 6;
    p.vx -= dx * d.recoil;
    this.sfx('laser', p.x); this.shake = Math.max(this.shake, d.shake); this.rumble(p.idx, 0.75, 160, 1);
  };

  W.updateItem = function (it) {
    var d = it.def, vyb, hx, hy, i, p, sp, t, h;
    it.age++;
    if (it.cd > 0) it.cd--;
    if (it.noPick > 0) it.noPick--;
    if (it.fuse > 0 && --it.fuse === 0) {
      h = it.held;
      if (h) { h.held = null; it.held = null; }
      it.dead = true;
      this.explode(it.x + it.w / 2, it.y + it.h / 2, d.radius || 44, it.thrownBy || h || null);
      if (d.kind === 'barrel') this.scatterFlames(it.x + it.w / 2, it.y + it.h);
      return;
    }
    if (it.fuse > 0 && d.kind === 'grenade' && it.fuse % 12 === 0) this.addPart(it.x + it.w / 2, it.y, 0, -0.5, 10, '#ffe98a', 1, 0);
    if (it.held) {
      p = it.held;
      if (it.charge > 0 && --it.charge === 0) this.fireBeam(p, it);
      it.x = p.x + p.w / 2 - it.w / 2 + p.face * 5; it.y = p.y + 4; it.face = p.face; it.vx = it.vy = 0;
      return;
    }
    if (d.float) return; // targets and goal flags hang in the air
    it.vy = Math.min(MAXFALL, it.vy + this.gravity);
    hx = this.moveX(it, clamp(it.vx, -11, 11)); if (hx) it.vx = -it.vx * 0.45;
    vyb = it.vy; it.plat = null;
    hy = this.moveY(it, it.vy);
    if (hy > 0) {
      if (vyb > 1.6) { it.vy = -vyb * (d.bounce === undefined ? 0.35 : d.bounce); if (vyb > 3) this.sfx('clank', it.x); } else it.vy = 0;
      it.ground = Math.abs(it.vy) < 0.5;
      it.vx *= it.gtile === ICE ? 0.99 : 0.8;
      if (it.gtile === CONVL) this.moveX(it, -0.9); else if (it.gtile === CONVR) this.moveX(it, 0.9);
      if (it.ground) it.rot = 0;
      if (this.springUnder(it) >= 0) { it.vy = -SPRINGV * 0.8; it.ground = false; }
    } else { it.ground = false; if (hy < 0) it.vy = 0; it.rot += it.vx * 0.12; }
    sp = Math.abs(it.vx) + Math.abs(it.vy);
    if (it.thrown > 0) {
      it.thrown--;
      for (i = 0; i < this.items.length; i++) {
        h = this.items[i];
        if (h.def.kind === 'target' && !h.dead && it.x < h.x + h.w && it.x + it.w > h.x && it.y < h.y + h.h && it.y + it.h > h.y) this.hitTarget(h);
      }
      if (sp > 3.2) for (i = 0; i < this.players.length; i++) {
        p = this.players[i];
        if (p.dead || p === it.thrownBy || p.stun > 0) continue;
        if (it.x < p.x + p.w && it.x + it.w > p.x && it.y < p.y + p.h && it.y + it.h > p.y) {
          this.stunPlayer(p, 42, it.vx * 0.6, -2.6, it.thrownBy);
          it.vx *= -0.3; it.vy = -2.2; it.thrown = 0;
          this.sfx('bonk', p.x); this.burst(p.x + 5, p.y, 5, { color: '#ffe98a', speed: 1.5, life: 16, grav: 0 });
          break;
        }
      }
    }
    t = this.tileAt(it.x + it.w / 2, it.y + it.h - 1);
    if (t === LAVA || (this.sdActive && it.y + it.h > this.sdY + 6)) {
      if (d.volatile && d.kind !== 'mine') { it.fuse = 1; return; }
      it.dead = true; this.burst(it.x + it.w / 2, it.y, 6, { color: '#ffb030', speed: 2, life: 20, up: 1.5, size: 2 }); this.sfx('splash', it.x);
      return;
    }
    if (it.y > ROWS * T + 40) { it.dead = true; return; }
    if (d.kind === 'mine' && it.armed && it.fuse < 0) {
      if (it.ground) it.armT++;
      if (it.armT > 45) for (i = 0; i < this.players.length; i++) {
        p = this.players[i];
        if (!p.dead && RR.dist(p.x + p.w / 2, p.y + p.h / 2, it.x + it.w / 2, it.y) < 21) { it.fuse = 13; this.sfx('beep', it.x); break; }
      }
    } else if (d.kind === 'banana' && it.armed && it.ground) {
      for (i = 0; i < this.players.length; i++) {
        p = this.players[i];
        if (p.dead || p.stun > 0 || !p.ground || Math.abs(p.vx) < 0.7) continue;
        if (Math.abs(p.x + p.w / 2 - (it.x + it.w / 2)) < 8 && Math.abs(p.y + p.h - (it.y + it.h)) < 6) {
          this.stunPlayer(p, 62, RR.sign(p.vx) * 4.6, -3.9, it.thrownBy);
          this.sfx('slip', p.x);
          it.dead = true; this.burst(it.x + 4, it.y, 6, { color: '#ffe14a', speed: 2, life: 22, up: 1 });
          break;
        }
      }
    }
  };

  W.scatterFlames = function (x, y) {
    var k, fx, c;
    for (k = -1; k <= 1; k++) {
      fx = x + k * 14 + (this.rand() - 0.5) * 6;
      for (c = Math.floor((y - 4) / T); c < Math.floor(y / T) + 4 && c < ROWS; c++) {
        if (!isSolid(this.tile(Math.floor(fx / T), c)) && (isSolid(this.tile(Math.floor(fx / T), c + 1)) || isOneWay(this.tile(Math.floor(fx / T), c + 1)))) { this.addFlame(fx, (c + 1) * T); break; }
      }
    }
  };
  // the boomerang finished its trip (caught, or lost): hand it back or leave it on the floor
  W.rangHome = function (pr) {
    var o = pr.owner, it;
    pr.dead = true;
    if (o && !o.dead && o.held && o.held.def.proj === 'rang' && o.held.ammo <= 0 && RR.dist(pr.x, pr.y, o.x + o.w / 2, o.y + o.h / 2) < 14) { o.held.ammo = 1; this.sfx('pickup', o.x); return; }
    it = this.spawnItem('boomerang', pr.x, pr.y + 4); it.vx = pr.vx * 0.3; it.vy = -1;
    if (o && o.held && o.held.def.proj === 'rang' && o.held.ammo <= 0) { o.held.dead = true; o.held = null; }
  };
  W.updateProj = function (pr) {
    var P = pr.def, sp, steps, sx, sy, s, ox, oy, cx, cy, t, i, o, hitV, dx, dy, d;
    pr.age++;
    if (--pr.life <= 0) {
      if (P.rang) { this.rangHome(pr); return; }
      pr.dead = true;
      if (P.explode) this.explode(pr.x, pr.y, P.explode, pr.owner);
      return;
    }
    if (P.grav) pr.vy += P.grav;
    if (P.drag) { pr.vx *= P.drag; pr.vy *= P.drag; }
    if (P.rang) {
      // boomerang: flies out, slows, then curves back to whoever threw it
      o = pr.owner;
      if (pr.age > 24 && o && !o.dead) {
        dx = o.x + o.w / 2 - pr.x; dy = o.y + o.h / 2 - pr.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
        pr.vx += dx / d * 0.5; pr.vy += dy / d * 0.5;
        sp = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy); if (sp > 7) { pr.vx *= 7 / sp; pr.vy *= 7 / sp; }
        if (d < 12 && pr.age > 32) { this.rangHome(pr); return; }
      } else if (pr.age <= 24) { pr.vx *= 0.97; pr.vy *= 0.97; }
      if ((pr.age % 8) === 0) this.sfx('whirr', pr.x);
    }
    sp = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy);
    if (P.accel && sp < P.maxSpeed) { pr.vx *= P.accel; pr.vy *= P.accel; }
    if (P.smoke && (pr.age & 1)) this.addPart(pr.x, pr.y, 0, 0, 16, '#b8b8b8', 3, -0.02, 4);
    steps = Math.max(1, Math.ceil(sp / 4)); sx = pr.vx / steps; sy = pr.vy / steps;
    for (s = 0; s < steps && !pr.dead; s++) {
      ox = pr.x; oy = pr.y; pr.x += sx; pr.y += sy;
      if (pr.y < -300 || pr.y > ROWS * T + 40) { if (P.rang) this.rangHome(pr); pr.dead = true; return; }
      cx = Math.floor(pr.x / T); cy = Math.floor(pr.y / T); t = this.tile(cx, cy);
      if (isSolid(t)) {
        if (t === GLASS && !P.flame) { this.breakGlass(cx, cy); continue; } // bullets punch straight through glass
        if (P.flame && t === CRATE) { this.igniteTile(cx, cy); pr.dead = true; return; }
        if (P.flame) { if (sy > 0 && this.rand() < 0.1 && !isSolid(this.tile(cx, cy - 1))) this.addFlame(pr.x, cy * T); pr.dead = true; return; }
        if (P.rang) { pr.x = ox; pr.y = oy; pr.vx = -pr.vx * 0.8; pr.vy = -pr.vy * 0.8; sx = -sx; sy = -sy; pr.age = Math.max(pr.age, 25); this.sfx('clank', pr.x); continue; }
        if (t === CRATE) { this.breakTile(cx, cy); if (P.pierce) continue; }
        else if (P.bounce !== undefined || pr.bounces > 0) {
          if (pr.bounces > 0) {
            pr.bounces--; pr.bounced = true;
            hitV = isSolid(this.tile(cx, Math.floor(oy / T)));
            if (hitV) { pr.vx = -pr.vx; sx = -sx; } else { pr.vy = -pr.vy; sy = -sy; }
            pr.x = ox; pr.y = oy;
            this.sfx('ping', pr.x); this.burst(ox, oy, 3, { color: P.color, speed: 1.5, life: 8, grav: 0 });
            continue;
          }
        }
        pr.dead = true;
        if (this.chip && !P.explode) this.chip(cx, cy, pr.owner);
        if (P.explode) this.explode(ox, oy, P.explode, pr.owner);
        else if (P.stick) this.decals.push({ x: ox, y: oy, ang: Math.atan2(pr.vy, pr.vx), life: 500 });
        else if (!P.flame) this.burst(ox, oy, 3, { color: '#fff6c9', speed: 1.6, life: 8, grav: 0.05 });
        return;
      }
      for (i = 0; i < this.items.length; i++) {
        o = this.items[i];
        if (o.dead || o.held) continue;
        if (o.def.kind === 'target' && pr.x > o.x - 1 && pr.x < o.x + o.w + 1 && pr.y > o.y - 1 && pr.y < o.y + o.h + 1) {
          if (P.explode) { this.explode(pr.x, pr.y, P.explode, pr.owner); pr.dead = true; return; }
          this.hitTarget(o); if (!P.pierce && !P.rang) { pr.dead = true; return; }
        }
        if (o.def.volatile && o.fuse !== 1 && pr.x > o.x - 1 && pr.x < o.x + o.w + 1 && pr.y > o.y - 1 && pr.y < o.y + o.h + 1) {
          if (o.def.kind === 'barrel' || o.armed || o.fuse > 0 || P.flame || P.explode) { o.fuse = 1; o.thrownBy = pr.owner; if (!P.pierce && !P.rang) { pr.dead = true; return; } }
        }
      }
      for (i = 0; i < this.players.length; i++) {
        o = this.players[i];
        if (o.carriedBy) continue;
        if (o.dead) { if (P.flame && !(o.burn > 0) && pr.x > o.x - 1 && pr.x < o.x + o.w + 1 && pr.y > o.y - 1 && pr.y < o.y + o.h + 1) this.ignite(o, pr.owner); continue; }
        if (o === pr.owner && (P.rang || (pr.age < 12 && !pr.bounced))) continue;
        if (this.allied && this.allied(pr.owner, o)) continue;
        if (pr.x > o.x - 1 && pr.x < o.x + o.w + 1 && pr.y > o.y - 1 && pr.y < o.y + o.h + 1) {
          if (P.knock) {
            this.stunPlayer(o, 55, RR.sign(pr.vx || 1) * 8, -4.6, pr.owner);
            this.sfx('bonk', o.x); this.shake = Math.max(this.shake, 3); if (pr.owner) this.rumble(pr.owner.idx, 0.3, 70);
            this.burst(pr.x, pr.y, 6, { color: '#ffffff', speed: 2, life: 12, grav: 0 });
          } else if (P.net) {
            // wrapped up in a net: helpless (and carryable) until it wears off or you wriggle out
            this.stunPlayer(o, 150, pr.vx * 0.25, -1.5, pr.owner); o.netted = true;
            this.sfx('net', o.x); this.burst(pr.x, pr.y, 6, { color: '#e8e8d0', speed: 1.6, life: 14, grav: 0.1 });
          } else if (P.flame) { this.ignite(o, pr.owner); }
          else if (P.explode) this.explode(pr.x, pr.y, P.explode, pr.owner);
          else if (P.rang) { if (o.armorT <= 0) { o.vx += pr.vx * 0.25; this.hit(o, pr.owner, 'boomerang', pr.y, RR.sign(pr.vx)); } }
          else { o.vx += pr.vx * 0.25; this.hit(o, pr.owner, pr.type, pr.y, RR.sign(pr.vx)); }
          if (!P.pierce && !P.rang) { pr.dead = true; return; }
        }
      }
    }
  };

  W.explode = function (x, y, r, owner) {
    var i, p, d, f, nx, ny, it, cx, cy;
    this.sfx('explosion', x);
    this.shake = Math.max(this.shake, 10); this.flash = 4;
    for (i = 0; i < this.players.length; i++) { p = this.players[i]; d = RR.dist(p.x + p.w / 2, p.y + p.h / 2, x, y); if (d < 320) this.rumble(i, 0.95 - d / 400, 160 + Math.max(0, 140 - d / 2)); }
    this.burst(x, y, 18, { color: '#ffb030', speed: 4, life: 22, grav: 0.02, size: 3, kind: 4 });
    this.burst(x, y, 10, { color: '#ff5a1c', speed: 2.5, life: 28, grav: 0.02, size: 4, kind: 4 });
    this.burst(x, y, 8, { color: '#6a6a72', speed: 1.6, life: 44, grav: -0.03, size: 4, kind: 4 });
    this.burst(x, y, 8, { color: '#fff6c9', speed: 5, life: 14, grav: 0.1, size: 1 });
    this.addPart(x, y, 0, 0, 6, '#ffffff', r, 0, 5);
    for (i = 0; i < this.players.length; i++) {
      p = this.players[i];
      nx = p.x + p.w / 2 - x; ny = p.y + p.h / 2 - y; d = Math.sqrt(nx * nx + ny * ny) || 1;
      if (d > r * 2.3) continue;
      f = (1 - d / (r * 2.3)) * 8; nx /= d; ny /= d;
      if (!p.dead && d < r) this.kill(p, owner, 'explosion');
      if (p.dead) { p.vx += nx * f; p.vy += ny * f - 2; p.ground = false; }
      else if (!p.carriedBy) this.stunPlayer(p, 22, p.vx + nx * f, p.vy + ny * f - 2, owner);
    }
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.dead) continue;
      nx = it.x + it.w / 2 - x; ny = it.y + it.h / 2 - y; d = Math.sqrt(nx * nx + ny * ny) || 1;
      if (d > r * 2.3) continue;
      if (it.def.volatile && d < r * 1.7 && (it.fuse < 0 || it.fuse > 14)) it.fuse = 5 + Math.floor(this.rand() * 9);
      if (!it.held) { f = (1 - d / (r * 2.3)) * 7; it.vx += nx / d * f; it.vy += ny / d * f - 1.5; it.ground = false; }
    }
    for (i = 0; i < this.items.length; i++) { it = this.items[i]; if (it.def.kind === 'target' && !it.dead && RR.dist(it.x + it.w / 2, it.y + it.h / 2, x, y) < r + 6) this.hitTarget(it); }
    for (cy = Math.floor((y - r) / T); cy <= Math.floor((y + r) / T); cy++)
      for (cx = Math.floor((x - r) / T); cx <= Math.floor((x + r) / T); cx++) {
        if (RR.dist(cx * T + 8, cy * T + 8, x, y) >= r + 6) continue;
        this.smash(cx, cy);
        if (this.tile(cx, cy) === DOOR || this.tile(cx, cy) === DOOROPEN) { this.grid[cy * COLS + cx] = EMPTY; this.gridVersion++; delete this.doorTimers[cy * COLS + cx]; this.burst(cx * T + 8, cy * T + 8, 6, { color: '#8a5a2a', speed: 2.2, life: 26, grav: 0.2, size: 2 }); }
      }
    this.events.push({ type: 'explosion', x: x, y: y, tick: this.tick });
  };

  // ------------------------------------------------------------------ main step
  W.update = function () {
    var i, m, s, k, tt, p, t, q, n, list;
    this.tick++;
    // moving platforms (and carry riders)
    for (i = 0; i < this.movers.length; i++) {
      m = this.movers[i];
      s = (this.tick % m.period) / m.period; s = s < 0.5 ? s * 2 : 2 - s * 2; s = s * s * (3 - 2 * s);
      m.px = m.x; m.py = m.y; m.x = m.x0 + m.dx * s; m.y = m.y0 + m.dy * s; m.ddx = m.x - m.px; m.ddy = m.y - m.py;
    }
    list = this.players;
    for (n = 0; n < 2; n++) {
      for (i = 0; i < list.length; i++) {
        p = list[i];
        if (p.plat && (n === 0 || !p.held)) { this.moveX(p, p.plat.ddx); p.y += p.plat.ddy; }
      }
      list = this.items;
    }
    // falling platforms
    for (k in this.tileTimers) {
      tt = this.tileTimers[k];
      if (--tt.t <= 0) {
        if (!tt.gone) {
          tt.gone = true; tt.t = 300; this.grid[k] = EMPTY; this.gridVersion++;
          this.burst((k % COLS) * T + 8, Math.floor(k / COLS) * T + 4, 5, { color: '#8a7a5a', speed: 1.2, life: 30, grav: 0.25, size: 2 });
          this.sfx('crumble', (k % COLS) * T);
        } else { this.grid[k] = FALLP; this.gridVersion++; delete this.tileTimers[k]; }
      }
    }
    // weapon pads
    for (i = 0; i < this.spawners.length; i++) {
      s = this.spawners[i];
      if (s.item) {
        if (s.item.dead || Math.abs(s.item.x + s.item.w / 2 - s.x) > 20 || Math.abs(s.item.y + s.item.h - s.y) > 20) { s.item.spawner = null; s.item = null; s.timer = RESPAWN; }
      } else if (!this.frozen && --s.timer <= 0) { this.fillSpawner(s); if (s.item) this.burst(s.x, s.y - 4, 6, { color: '#9fe8ff', speed: 1.5, life: 16, grav: 0 }); }
    }
    // teleporters
    for (i = 0; i < this.teles.length; i++) {
      t = this.teles[i]; q = this.teles[t.pair];
      if (!q || q === t) continue;
      for (n = 0; n < this.players.length; n++) {
        p = this.players[n];
        if (!p.dead && p.teleCd <= 0 && Math.abs(p.x + p.w / 2 - t.x) < 7 && Math.abs(p.y + p.h / 2 - t.y) < 10) {
          this.burst(t.x, t.y, 10, { color: '#b78cff', speed: 2.5, life: 18, grav: 0 });
          p.x = q.x - p.w / 2; p.y = q.y + T / 2 - p.h - 0.5; p.teleCd = 50;
          this.burst(q.x, q.y, 10, { color: '#b78cff', speed: 2.5, life: 18, grav: 0 });
          this.sfx('tele', q.x); this.rumble(p.idx, 0.25, 80);
        }
      }
    }
    // doors swing shut once nobody stands in them, used item boxes refill, springs relax
    for (k in this.doorTimers) {
      tt = this.doorTimers[k];
      if (--tt.t <= 0) {
        if (this.grid[k] !== DOOROPEN) { delete this.doorTimers[k]; continue; }
        if (this.occupied(k % COLS, Math.floor(k / COLS))) tt.t = 8;
        else { this.grid[k] = DOOR; delete this.doorTimers[k]; if (this.tile(k % COLS, Math.floor(k / COLS) - 1) !== DOOR) this.sfx('door', (k % COLS) * T, 0.8); }
      }
    }
    for (k in this.boxTimers) {
      if (--this.boxTimers[k] <= 0) {
        if (this.grid[k] === BOXUSED) this.grid[k] = BOX;
        delete this.boxTimers[k];
      }
    }
    for (k in this.springT) if (--this.springT[k] <= 0) delete this.springT[k];
    if (this.sdActive && this.sdY > 40) this.sdY -= 0.28;
    for (i = 0; i < this.players.length; i++) this.updatePlayer(this.players[i]);
    for (i = 0; i < this.items.length; i++) if (!this.items[i].dead) this.updateItem(this.items[i]);
    for (i = 0; i < this.projs.length; i++) if (!this.projs[i].dead) this.updateProj(this.projs[i]);
    this.items = this.items.filter(alive); this.projs = this.projs.filter(alive);
    this.updateFire(); this.updateDebris();
    // particles
    for (i = this.parts.length - 1; i >= 0; i--) {
      p = this.parts[i];
      p.vy += p.grav; p.x += p.vx; p.y += p.vy;
      if ((p.kind === 1 || p.kind === 3) && isSolid(this.tileAt(p.x, p.y))) { p.y -= p.vy; p.vy = -p.vy * 0.4; p.vx *= 0.6; }
      if (--p.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); }
    }
    for (i = this.beams.length - 1; i >= 0; i--) if (--this.beams[i].life <= 0) this.beams.splice(i, 1);
    for (i = this.decals.length - 1; i >= 0; i--) if (--this.decals[i].life <= 0) this.decals.splice(i, 1);
    if (this.decals.length > 24) this.decals.shift();
    if (this.shake > 0) this.shake *= 0.86; if (this.shake < 0.2) this.shake = 0;
    if (this.flash > 0) this.flash--;
  };
  function alive(o) { return !o.dead; }
  // custom levels are checked with the tile rules above, so they load once those exist
  if (RR.refreshCustomLevels) RR.refreshCustomLevels();
})(typeof window !== 'undefined' ? window : this);


/* ---- src/ai.js ---- */
/* RIBBIT RUMBLE - bots: tile navigation graph + utility/state driven combat brain (headless) */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS;
  var isSolid = RR.isSolidTile, isOneWay = RR.isOneWayTile, TL = RR.TILES;

  function hazard(t) { return t === TL.SPIKE || t === TL.LAVA; }

  // ------------------------------------------------------------------ navigation graph
  function Nav(world) {
    var x, y, i, dir, nx, cy, t, dx, dy, tx, ty, ok, k, maxdx, lo, hi, allNodes;
    this.world = world;
    this.node = new Array(COLS * ROWS);
    this.edges = new Array(COLS * ROWS);
    var self = this;
    function tile(cx, cy2) { return world.tile(cx, cy2); }
    // doors swing open for frogs, so the planner treats them as open air
    function open(t) { return t === TL.EMPTY || t === TL.DOOR || t === TL.DOOROPEN; }
    function pass(cx, cy2) { var tt = tile(cx, cy2); return !isSolid(tt) || tt === TL.DOOR; }
    function isNode(cx, cy2) { return cx >= 0 && cx < COLS && cy2 >= 0 && cy2 < ROWS && self.node[cy2 * COLS + cx]; }
    for (y = 0; y < ROWS - 1; y++) for (x = 0; x < COLS; x++) {
      t = tile(x, y + 1);
      this.node[y * COLS + x] = open(tile(x, y)) && (isSolid(t) || isOneWay(t)) && t !== TL.DOOR;
    }
    function fallScan(cx, from) {
      var c, tt;
      for (c = from; c < ROWS; c++) {
        tt = tile(cx, c);
        if (hazard(tt) || isSolid(tt)) return -1;
        if (isNode(cx, c)) return c * COLS + cx;
      }
      return -1;
    }
    for (y = 0; y < ROWS - 1; y++) for (x = 0; x < COLS; x++) {
      i = y * COLS + x;
      if (!this.node[i]) continue;
      var e = this.edges[i] = [];
      for (dir = -1; dir <= 1; dir += 2) {
        nx = x + dir;
        if (isNode(nx, y)) e.push(i + dir);
        else if (nx >= 0 && nx < COLS && pass(nx, y) && !hazard(tile(nx, y))) { k = fallScan(nx, y + 1); if (k >= 0) e.push(k); }
      }
      if (isOneWay(tile(x, y + 1))) { k = fallScan(x, y + 2); if (k >= 0) e.push(k); }
      for (dy = -3; dy <= 3; dy++) for (dx = -6; dx <= 6; dx++) {
        if (dx === 0 && dy >= 0) continue;
        if (dy === 0 && Math.abs(dx) < 2) continue;
        maxdx = dy === -3 ? 3 : (dy === -2 ? 4 : (dy <= 0 ? 5 : 6));
        if (Math.abs(dx) > maxdx) continue;
        tx = x + dx; ty = y + dy;
        if (!isNode(tx, ty)) continue;
        ok = true; lo = Math.min(x, tx); hi = Math.max(x, tx);
        if (dy < 0) {
          for (cy = y - 1; cy >= ty && ok; cy--) if (!pass(x, cy)) ok = false;
          for (k = lo; k <= hi && ok; k++) if (!pass(k, ty)) ok = false;
        } else {
          for (k = lo; k <= hi && ok; k++) if (!pass(k, y - 1) || (k !== tx && !pass(k, y))) ok = false;
          for (cy = y; cy <= ty && ok; cy++) if (!pass(tx, cy)) ok = false;
          if (ok && dy === 0) { allNodes = true; for (k = lo; k <= hi; k++) if (!isNode(k, y)) allNodes = false; if (allNodes) ok = false; }
        }
        if (ok) e.push(ty * COLS + tx);
      }
    }
  }
  RR.Nav = Nav;
  Nav.prototype.nodeBelow = function (x, y) {
    var cx = RR.clamp(Math.floor(x / T), 0, COLS - 1), cy = RR.clamp(Math.floor(y / T), 0, ROWS - 1), c;
    for (c = cy; c < ROWS - 1; c++) if (this.node[c * COLS + cx]) return c * COLS + cx;
    return this.nearest(x, y);
  };
  Nav.prototype.nearest = function (x, y) {
    var best = -1, bd = 1e9, i, d;
    for (i = 0; i < this.node.length; i++) if (this.node[i]) {
      d = RR.dist(x, y, (i % COLS) * T + 8, Math.floor(i / COLS) * T + 8);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  // BFS; returns the first step (node index) from start toward goal, or -1. Also sets this.lastDist.
  Nav.prototype.nextStep = function (start, goal) {
    this.lastDist = -1;
    if (start < 0 || goal < 0 || !this.node[start]) return -1;
    if (start === goal) { this.lastDist = 0; return goal; }
    var prev = this._prev || (this._prev = new Array(COLS * ROWS)), q = this._q || (this._q = []), head = 0, cur, e, i, n, steps;
    for (i = 0; i < prev.length; i++) prev[i] = -2;
    q.length = 0; q.push(start); prev[start] = -1;
    while (head < q.length) {
      cur = q[head++];
      if (cur === goal) break;
      e = this.edges[cur];
      if (!e) continue;
      for (i = 0; i < e.length; i++) { n = e[i]; if (prev[n] === -2) { prev[n] = cur; q.push(n); } }
    }
    if (prev[goal] === -2) return -1;
    cur = goal; steps = 1;
    while (prev[cur] !== start) { cur = prev[cur]; steps++; if (cur < 0) return -1; }
    this.lastDist = steps;
    return cur;
  };
  Nav.prototype.reachable = function (start, goal) { return this.nextStep(start, goal) >= 0; };

  // ------------------------------------------------------------------ bot brain
  var DIFF = [
    { react: 34, think: 26, slop: 19, dodge: 0.0, derp: 0.012, vert: false, turnLag: 14 },
    { react: 17, think: 14, slop: 11, dodge: 0.3, derp: 0.003, vert: true, turnLag: 6 },
    { react: 7, think: 8, slop: 8, dodge: 0.75, derp: 0.0, vert: true, turnLag: 2 },
    { react: 3, think: 5, slop: 4, dodge: 0.95, derp: 0.0, vert: true, turnLag: 0 },          // EXPERT
    { react: 52, think: 40, slop: 28, dodge: 0.0, derp: 0.03, vert: false, turnLag: 24 }      // TADPOLE
  ];
  RR.BOT_DIFF = DIFF;

  function weaponUsable(it) {
    if (!it) return false;
    var k = it.def.kind;
    if (k === 'melee' || k === 'grenade' || k === 'mine' || k === 'banana') return true;
    if (k === 'horn' || k === 'armor' || k === 'hat' || k === 'target' || k === 'goal') return false;
    return it.ammo > 0;
  }

  RR.botThink = function (world, p, nav) {
    var a = p.ai || (p.ai = { thinkT: 0, next: -1, aimT: 0, hold: false, pause: 0, stuckT: 0, lastX: 0, lastY: 0, unstick: 0, udir: 1, wander: -1, wanderT: 0, dodgeCd: 0, kills: 0, emptyT: 0 });
    var inp = p.inp, D = DIFF[p.diff] || DIFF[1], rnd = world.rand;
    inp.mx = 0; inp.my = 0; inp.jump = false; inp.grab = false; inp.fire = false; inp.drop = false; inp.crouch = false; inp.taunt = false; inp.strafe = false; inp.ragdoll = false; inp.pitch = 0;
    if (p.dead || world.frozen || p.dummy) return inp;
    var px = p.x + p.w / 2, py = p.y + p.h / 2, i, o, d, e = null, ed = 1e9;
    var cx = Math.floor(px / T), cy = Math.floor((p.y + p.h - 1) / T);
    for (i = 0; i < world.players.length; i++) {
      o = world.players[i];
      if (o === p || o.dead) continue;
      d = RR.dist(px, py, o.x + o.w / 2, o.y + o.h / 2);
      if (d < ed) { ed = d; e = o; }
    }
    if (p.stats.kills > a.kills) { a.kills = p.stats.kills; if (rnd() < 0.6) inp.taunt = true; }
    if (a.pause > 0) { a.pause--; return inp; }
    if (rnd() < D.derp) { a.pause = 15 + Math.floor(rnd() * 35); if (rnd() < 0.4) inp.taunt = true; return inp; }

    var it = p.held, armed = weaponUsable(it), mx = 0, wantJump = false, fullJump = true, hold = false;
    var goalX = -1, goalY = -1, wantItem = null, bd = 1e9;

    // ---- threat avoidance: live explosives nearby
    var threat = null;
    for (i = 0; i < world.items.length; i++) {
      o = world.items[i];
      if (o.fuse > 0 && o.held !== p && RR.dist(px, py, o.x, o.y) < 78) threat = o;
      if (o.def.kind === 'mine' && o.armed && !o.held && o.armT > 20 && RR.dist(px, py, o.x, o.y) < 40 && p.diff > 0 && p.diff !== 4) threat = o;
    }

    // ---- choose a goal
    if (!armed) {
      for (i = 0; i < world.items.length; i++) {
        o = world.items[i];
        if (o.held || o.dead || o.def.pick === false || o.fuse > 0 || !weaponUsable(o)) continue;
        if ((o.def.kind === 'banana' || o.def.kind === 'mine') && o.armed) continue;
        d = RR.dist(px, py, o.x + o.w / 2, o.y + o.h / 2) + (o.y > world.sdY - 30 ? 999 : 0);
        if (d < bd) { bd = d; wantItem = o; }
      }
      // armour lying close by is worth a detour
      for (i = 0; i < world.items.length; i++) {
        o = world.items[i];
        if (o.def.kind !== 'armor' || o.held || o.dead || p.armor[o.def.slot]) continue;
        d = RR.dist(px, py, o.x + o.w / 2, o.y + o.h / 2);
        if (d < 90 && d < bd) { bd = d; wantItem = o; }
      }
      if (wantItem) { goalX = wantItem.x + wantItem.w / 2; goalY = wantItem.y + wantItem.h - 2; if (bd < 22) inp.grab = !p.prev.grab; }
      if (p.carry) { // carrying a frog: lob it at the nearest enemy (or just get rid of it)
        a.carryT = (a.carryT || 0) + 1;
        if (e && RR.sign(e.x - p.x) !== p.face) mx = RR.sign(e.x - p.x);
        else if (a.carryT > 18) inp.grab = !p.prev.grab;
      } else if (it) { // holding an empty weapon: chuck it
        a.emptyT++;
        if (e && Math.abs(e.y - p.y) < 14 && ed < 110) { mx = RR.sign(e.x - p.x) * 0.4; if (RR.sign(e.x - p.x) === p.face) inp.drop = !p.prev.drop; }
        else if (a.emptyT > 25) inp.drop = !p.prev.drop;
      } else a.emptyT = 0;
    }
    if (goalX < 0) {
      if (e && armed) { goalX = e.x + e.w / 2; goalY = e.y + e.h - 2; }
      else {
        if (a.wander < 0 || --a.wanderT <= 0 || !nav.node[a.wander]) {
          a.wanderT = 100 + Math.floor(rnd() * 80);
          for (i = 0; i < 12; i++) { o = Math.floor(rnd() * COLS * ROWS); if (nav.node[o]) { a.wander = o; break; } }
        }
        if (a.wander >= 0) { goalX = (a.wander % COLS) * T + 8; goalY = Math.floor(a.wander / COLS) * T + 8; }
      }
    }
    if (world.sdActive) { // sudden death: climb!
      o = -1;
      for (i = 0; i < nav.node.length && o < 0; i++) if (nav.node[i] && Math.abs((i % COLS) * T - px) < 220) o = i;
      if (o >= 0 && (!armed || py > world.sdY - 70)) { goalX = (o % COLS) * T + 8; goalY = Math.floor(o / COLS) * T + 8; }
    }

    // ---- navigation
    var myNode = (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && nav.node[cy * COLS + cx]) ? cy * COLS + cx : -1;
    if (goalX >= 0) {
      if (p.ground && myNode >= 0 && --a.thinkT <= 0) {
        a.thinkT = D.think;
        a.next = nav.nextStep(myNode, nav.nodeBelow(goalX, goalY));
      }
      var nx = a.next, ncx, ncy, tx, dxc, dyc, floorT;
      if (nx >= 0 && nx !== myNode) {
        ncx = nx % COLS; ncy = Math.floor(nx / COLS); tx = ncx * T + 8; dxc = ncx - cx; dyc = ncy - cy;
        if (p.ground) {
          if (dyc < 0) {
            wantJump = true;
            floorT = world.tile(ncx, ncy + 1);
            mx = RR.sign(tx - px);
            if (isSolid(floorT) && Math.abs(dxc) <= 2 && dxc !== 0) mx = 0; // rise first, then steer over the ledge
          } else if (dyc === 0) {
            mx = RR.sign(tx - px);
            if (Math.abs(dxc) >= 2) wantJump = true;
          } else if (dxc === 0) {
            if (isOneWay(p.gtile) || p.plat) { inp.my = 1; inp.jump = !p.prev.jump; }
            else mx = RR.sign(tx - px) || 1;
          } else { mx = RR.sign(tx - px); if (Math.abs(dxc) >= 3) wantJump = true; }
        } else {
          mx = Math.abs(tx - px) > 3 ? RR.sign(tx - px) : 0;
          if (isSolid(world.tile(ncx, ncy + 1)) && p.y + p.h > (ncy + 1) * T + 2 && Math.abs(dxc) <= 2 && p.vy < 0) mx = 0;
          hold = true;
        }
      } else if (nx === myNode || myNode < 0) {
        // same cell or airborne without a plan: steer straight at the goal
        if (Math.abs(goalX - px) > 5) mx = RR.sign(goalX - px);
        if (!p.ground) hold = goalY < p.y;
      }
    }

    // ---- hazard check for plain walking
    if (p.ground && mx !== 0 && !wantJump && myNode >= 0) {
      var ax = cx + RR.sign(mx), safe = false, c, tt;
      if (ax >= 0 && ax < COLS && !(a.next >= 0 && a.next % COLS === ax && Math.floor(a.next / COLS) !== cy)) {
        if (nav.node[cy * COLS + ax]) safe = true;
        else for (c = cy; c < ROWS; c++) {
          tt = world.tile(ax, c);
          if (hazard(tt)) break;
          if (isSolid(tt) || (c > cy && nav.node[c * COLS + ax])) { safe = true; break; }
        }
        if (!safe && (px - cx * T - 8) * mx > 1) mx = 0;
      }
    }

    // ---- combat
    if (armed && e) {
      var k = it.def.kind, rg = it.def.ai, ex = e.x + e.w / 2, ey = e.y + e.h / 2, dx = ex - px, dy = ey - py, adx = Math.abs(dx);
      var aligned = Math.abs(dy) < D.slop, facing = RR.sign(dx) === p.face;
      if (k === 'gun' || k === 'beam') {
        if (aligned && adx < rg.max && world.los(px, py - 1, ex, ey)) {
          if (adx < rg.min) mx = -RR.sign(dx);
          else {
            if (!facing) mx = RR.sign(dx) * 0.4; else if (adx < rg.max * 0.75 && !world.sdActive) mx = 0;
            if (++a.aimT > D.react && facing) inp.fire = it.def.auto ? true : !p.prev.fire;
          }
        } else if (D.vert && adx < 8 && dy < -12 && dy > -220 && world.los(px, py, ex, ey)) {
          inp.my = -1; mx = 0; wantJump = false;
          if (++a.aimT > D.react) inp.fire = it.def.auto ? true : !p.prev.fire;
        } else a.aimT = Math.max(0, a.aimT - 2);
      } else if (k === 'melee') {
        if (adx < 27 && Math.abs(dy) < 17) { if (!facing) mx = RR.sign(dx) * 0.5; else inp.fire = !p.prev.fire; }
      } else if (k === 'saw') {
        if (adx < 40 && Math.abs(dy) < 14) { if (!facing) mx = RR.sign(dx) * 0.5; else { inp.fire = true; mx = RR.sign(dx); } }
      } else if (k === 'grenade') {
        if (it.fuse < 0) { if (ed < rg.max && ed > rg.min) inp.fire = !p.prev.fire; }
        else if (it.fuse < 62) {
          if (!facing) mx = RR.sign(dx) * 0.5;
          if (facing || it.fuse < 30) { if (dy < -34) inp.my = -1; inp.drop = !p.prev.drop; }
        }
      } else if (k === 'mine' || k === 'banana') {
        if (ed < rg.max && ed > rg.min) { if (!facing) mx = RR.sign(dx) * 0.5; else inp.fire = !p.prev.fire; }
      }
    }

    // ---- reflexes
    if (a.dodgeCd > 0) a.dodgeCd--;
    if (D.dodge > 0 && p.ground && a.dodgeCd <= 0) {
      for (i = 0; i < world.projs.length; i++) {
        o = world.projs[i];
        if (o.owner === p || Math.abs(o.y - py) > 11 || o.def.rang) continue;
        if ((o.x - px) * o.vx < 0 && Math.abs(o.x - px) < 85) {
          a.dodgeCd = 30;
          if (rnd() < D.dodge) { wantJump = true; fullJump = true; }
          break;
        }
      }
    }
    if (threat) {
      mx = RR.sign(px - (threat.x + threat.w / 2)) || p.face;
      if (p.ground && rnd() < 0.08) wantJump = true;
      var bx = cx + RR.sign(mx);
      if (isSolid(world.tile(bx, cy))) wantJump = true;
    }

    // ---- stuck recovery
    if (++a.stuckT >= 70) {
      a.stuckT = 0;
      if (RR.dist(px, py, a.lastX, a.lastY) < 7 && goalX >= 0 && RR.dist(px, py, goalX, goalY) > 30 && !inp.fire) { a.unstick = 26; a.udir = rnd() < 0.5 ? -1 : 1; a.thinkT = 0; }
      a.lastX = px; a.lastY = py;
    }
    if (a.unstick > 0) { a.unstick--; mx = a.udir; if (p.ground) wantJump = true; }

    inp.mx = mx;
    if (!inp.jump) {
      if (p.ground) { inp.jump = wantJump && !p.prev.jump; a.hold = wantJump && fullJump; }
      else inp.jump = (a.hold || hold) && p.vy < 0;
    }
    return inp;
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/match.js ---- */
/* RIBBIT RUMBLE - match / round flow (headless) */
(function (root) {
  'use strict';
  var RR = root.RR;

  RR.newStats = function () { return { kills: 0, deaths: 0, selfKO: 0, shots: 0, croaks: 0, throws: 0, air: 0, wins: 0 }; };

  // cfg: { players:[{name,color,skin,hat,bot,diff,device}], points, arenas:[ids]|null, randomArenas, roundTime (s, 0=off),
  //        weaponSet, mode:'versus'|'training', seed, maxParts }
  function Match(cfg) {
    var i, j, t, ids;
    this.cfg = cfg;
    this.rand = RR.makeRng(cfg.seed || ((Date.now() & 0x7fffffff) || 1));
    this.n = cfg.players.length;
    this.scores = []; this.stats = [];
    for (i = 0; i < this.n; i++) { this.scores.push(0); this.stats.push(RR.newStats()); }
    ids = (cfg.arenas && cfg.arenas.length) ? cfg.arenas.slice() : RR.LEVELS.map(function (l) { return l.id; });
    if (cfg.randomArenas !== false) for (i = ids.length - 1; i > 0; i--) { j = Math.floor(this.rand() * (i + 1)); t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    this.arenaOrder = ids;
    this.round = 0; this.matchWinner = -1; this.roundWinner = -1; this.state = 'countdown'; this.timer = 0; this.roundTicks = 0;
    this.banner = ''; this.bannerT = 0; this.totalRounds = 0;
    this.startRound();
  }
  RR.Match = Match;
  var M = Match.prototype;

  // ---------------------------------------------------------------- dynamic camera
  // Frames every living frog with headroom, zooms in (up to CAM_MAX) when they are close together, never shows
  // anything outside the arena, and eases smoothly. {x, y} is the view centre in 640x360 buffer pixels, z the zoom.
  var CAM_MAX = 1.8, PAD_X = 84, PAD_Y = 64;
  RR.cameraTarget = function (world, out) {
    var i, p, n = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z;
    out = out || {};
    for (i = 0; i < world.players.length; i++) {
      p = world.players[i];
      if (p.dead) continue;
      n++; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + p.w); y0 = Math.min(y0, p.y + RR.OY); y1 = Math.max(y1, p.y + p.h + RR.OY);
    }
    if (!n) { out.x = RR.W / 2; out.y = RR.H / 2; out.z = 1; return out; }
    z = Math.min(RR.W / (x1 - x0 + PAD_X * 2), RR.H / (y1 - y0 + PAD_Y * 2));
    out.z = Math.max(1, Math.min(CAM_MAX, z)); out.x = (x0 + x1) / 2; out.y = (y0 + y1) / 2 - 8;
    return RR.clampCam(out);
  };
  RR.clampCam = function (c) {
    var vw = RR.W / c.z, vh = RR.H / c.z;
    c.x = RR.clamp(c.x, vw / 2, RR.W - vw / 2); c.y = RR.clamp(c.y, vh / 2, RR.H - vh / 2);
    return c;
  };
  M.updateCamera = function (snap) {
    var c = this.cam, t = this.camT || (this.camT = {}), on = this.cfg.camera !== false && !(RR.settings && RR.settings.camera === false);
    if (!on || this.state === 'countdown') { t.x = RR.W / 2; t.y = RR.H / 2; t.z = 1; } else RR.cameraTarget(this.world, t);
    if (snap) { c.x = t.x; c.y = t.y; c.z = t.z; }
    else { c.z += (t.z - c.z) * 0.05; c.x += (t.x - c.x) * 0.09; c.y += (t.y - c.y) * 0.09; }
    RR.clampCam(c);
  };

  M.startRound = function () {
    var cfg = this.cfg, level, w, i, p, off, sp;
    level = cfg.levelObj || RR.levelById(this.arenaOrder[this.round % this.arenaOrder.length]);
    this.round++;
    w = this.world = new RR.World(level, {
      seed: Math.floor(this.rand() * 1e9) + 1, maxParts: cfg.maxParts,
      weapons: cfg.weapons || (cfg.mode === 'training' ? RR.WEAPON_IDS : (RR.WEAPON_SETS[cfg.weaponSet] || RR.WEAPON_IDS))
    });
    this.nav = new RR.Nav(w);
    off = cfg.mode === 'challenge' ? 0 : Math.floor(this.rand() * level.spawns.length);
    for (i = 0; i < this.n; i++) {
      p = w.addPlayer({ name: cfg.players[i].name, color: cfg.players[i].color, skin: cfg.players[i].skin, hat: cfg.players[i].hat,
        bot: cfg.players[i].bot, diff: cfg.players[i].diff, stats: this.stats[i] });
      sp = level.spawns[(i + off) % level.spawns.length];
      w.placePlayer(p, sp);
    }
    this.challenge = cfg.mode === 'challenge' && RR.challengeById ? RR.challengeById(cfg.challenge) : null;
    if (this.challenge) {
      if (this.challenge.setup) this.challenge.setup(w);
      if (this.challenge.start) { p = w.players[0]; var it = w.spawnItem(this.challenge.start, p.x + p.w / 2, p.y + p.h); it.held = p; p.held = it; }
      this.chTime = 0; this.medal = 0;
    }
    w.frozen = true;
    this.state = 'countdown'; this.timer = 100; this.roundTicks = 0; this.roundWinner = -1;
    this.cam = { x: RR.W / 2, y: RR.H / 2, z: 1 };
    w.sfx('count');
  };

  // getInput(i) -> input object for human player i (or null)
  M.update = function (getInput) {
    var w = this.world, i, p, src, inp, alive, sp;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      if (p.bot) RR.botThink(w, p, this.nav);
      else {
        src = getInput ? getInput(i) : null; inp = p.inp;
        if (src) { inp.mx = src.mx; inp.my = src.my; inp.jump = !!src.jump; inp.grab = !!src.grab; inp.fire = !!src.fire; inp.drop = !!src.drop; inp.crouch = !!src.crouch; inp.taunt = !!src.taunt; inp.strafe = !!src.strafe; inp.ragdoll = !!src.ragdoll; inp.pitch = src.pitch || 0; }
        else { inp.mx = 0; inp.my = 0; inp.jump = inp.grab = inp.fire = inp.drop = inp.crouch = inp.taunt = inp.strafe = inp.ragdoll = false; inp.pitch = 0; }
      }
    }
    if (this.bannerT > 0) this.bannerT--;
    if (this.state === 'countdown') {
      this.timer--;
      if (this.timer === 70 || this.timer === 40) w.sfx('count');
      if (this.timer <= 10) { this.state = 'play'; w.frozen = false; w.sfx('go'); this.banner = 'RUMBLE!'; this.bannerT = 45; for (i = 0; i < this.n; i++) w.rumble(i, 0.3, 120); }
      else if (this.timer === 70 || this.timer === 40) for (i = 0; i < this.n; i++) w.rumble(i, 0.1, 50);
    } else if (this.state === 'play') {
      this.roundTicks++;
      if (this.challenge) {
        if (this.challenge.won(w)) {
          this.chTime = Math.round(this.roundTicks / 6) / 10; this.medal = RR.medalFor(this.challenge, this.chTime);
          this.state = 'chdone'; w.noDamage = true; w.sfx('matchWin');
        } else if (w.players[0].dead) { this.state = 'chfail'; w.sfx('draw'); }
      } else if (this.cfg.mode === 'training') {
        for (i = 0; i < this.n; i++) {
          p = w.players[i];
          if (p.dead && p.deadT > 90) { sp = w.level.spawns[Math.floor(this.rand() * w.level.spawns.length)]; w.revive(p, sp); w.sfx('tele', p.x); }
        }
      } else {
        if (this.cfg.roundTime > 0 && this.roundTicks === this.cfg.roundTime * 60) {
          w.sdActive = true; w.sfx('alarm'); this.banner = 'SUDDEN DEATH!'; this.bannerT = 110; for (i = 0; i < this.n; i++) w.rumble(i, 0.5, 320);
        }
        if (w.aliveCount() <= 1) { this.state = 'ending'; this.timer = 75; }
      }
    } else if (this.state === 'ending') {
      if (--this.timer <= 0) {
        alive = -1;
        for (i = 0; i < this.n; i++) if (!w.players[i].dead) alive = i;
        this.roundWinner = alive; this.totalRounds++;
        if (alive >= 0) {
          this.scores[alive]++; this.stats[alive].wins++;
          if (this.scores[alive] >= this.cfg.points) this.matchWinner = alive;
          w.sfx(this.matchWinner >= 0 ? 'matchWin' : 'roundWin');
          w.rumble(alive, this.matchWinner >= 0 ? 0.8 : 0.5, this.matchWinner >= 0 ? 650 : 300);
        } else w.sfx('draw');
        w.noDamage = true;
        this.state = 'roundover'; this.timer = this.matchWinner >= 0 ? 210 : 140;
      }
    } else if (this.state === 'roundover') {
      if (--this.timer <= 0) {
        if (this.matchWinner >= 0) this.state = 'matchover'; else this.startRound();
      }
    }
    w.update();
    this.updateCamera();
  };

  M.timeLeft = function () {
    if (!(this.cfg.roundTime > 0)) return -1;
    return Math.max(0, Math.ceil((this.cfg.roundTime * 60 - this.roundTicks) / 60));
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/input.js ---- */
/* RIBBIT RUMBLE - input: keyboards, Gamepad API, native (UWP) pad bridge, virtual pads for tests */
(function (root) {
  'use strict';
  var RR = root.RR;
  var DEAD = 0.25, TRIG = 0.35;
  var keys = {}, devices = {}, order = [];
  var nativePads = null, nativeStamp = 0;
  var FIELDS = ['mx', 'my', 'pitch', 'jump', 'grab', 'fire', 'drop', 'crouch', 'taunt', 'strafe', 'ragdoll', 'a', 'b', 'x', 'y', 'start', 'lb', 'rb', 'lt', 'rt', 'up', 'down', 'left', 'right'];

  // keyboard layouts (keyCode based for maximum engine compatibility)
  var KB = {
    kb1: { label: 'KEYBOARD WASD', left: 65, right: 68, up: 87, down: 83, jump: [32], grab: [69], fire: [70], drop: [71], taunt: [81], crouch: [83], strafe: [16], ragdoll: [82],
      a: [32, 70], b: [71, 8], x: [69], y: [81], start: [27], lb: [49], rb: [50] },
    kb2: { label: 'KEYBOARD ARROWS', left: 37, right: 39, up: 38, down: 40, jump: [78], grab: [188], fire: [77], drop: [190], taunt: [191], crouch: [40], strafe: [76], ragdoll: [75],
      a: [13, 78], b: [190], x: [188], y: [191], start: [80], lb: [219], rb: [221] }
  };

  function blank() { var s = {}, i; for (i = 0; i < FIELDS.length; i++) s[FIELDS[i]] = (i < 3 ? 0 : false); return s; }
  function getDev(id, kind, label) {
    var d = devices[id];
    if (!d) { d = devices[id] = { id: id, kind: kind, label: label || id, connected: false, st: blank(), prev: blank(), rep: { x: 0, y: 0, tx: 0, ty: 0 }, nav: { x: 0, y: 0 }, raw: { buttons: [], axes: [] }, rawPrev: [], pad: null, padIndex: -1 }; order.push(id); }
    return d;
  }
  // a key counts as down for one poll even if it was tapped and released between two frames
  var taps = {};
  function kd(c) { return !!(keys[c] || taps[c]); }
  function anyKey(list) { for (var i = 0; i < list.length; i++) if (kd(list[i])) return true; return false; }
  function dz(v) { var a = Math.abs(v); if (a < DEAD) return 0; return (v < 0 ? -1 : 1) * Math.min(1, (a - DEAD) / (1 - DEAD)); }

  function nativeToStd(n, i) {
    var b = n.b | 0, f = function (m) { return { pressed: !!(b & m), value: (b & m) ? 1 : 0 }; };
    return { id: 'Xbox Controller (native ' + (n.i === undefined ? i : n.i) + ')', index: (n.i === undefined ? i : n.i), mapping: 'standard', connected: true, native: true,
      buttons: [f(4), f(8), f(16), f(32), f(1024), f(2048), { pressed: n.lt > TRIG, value: n.lt || 0 }, { pressed: n.rt > TRIG, value: n.rt || 0 },
        f(2), f(1), f(4096), f(8192), f(64), f(128), f(256), f(512)],
      axes: [n.lx || 0, -(n.ly || 0), n.rx || 0, -(n.ry || 0)] };
  }
  // host (UWP) pushes pad snapshots here: array (or JSON string) of {i,b,lx,ly,rx,ry,lt,rt} using Windows.Gaming.Input conventions
  root.RRNativePads = function (data) {
    try { nativePads = typeof data === 'string' ? JSON.parse(data) : data; nativeStamp = Date.now(); } catch (e) { /* ignore */ }
  };

  var I = RR.input = {
    devices: devices, order: order, virtual: [], KB: KB, typed: [],
    takeTyped: function () { var t = I.typed.slice(); I.typed.length = 0; return t; },
    nativeActive: function () { return nativePads && Date.now() - nativeStamp < 1500; },

    poll: function () {
      var id, d, k, i, pads, src = [], pad, st, b, map = RR.settings.map || RR.DEFAULT_MAP, ax, ay, f;
      for (id in devices) { d = devices[id]; for (i = 0; i < FIELDS.length; i++) d.prev[FIELDS[i]] = d.st[FIELDS[i]]; }
      // keyboards
      for (id in KB) {
        k = KB[id]; d = getDev(id, 'kb', k.label); d.connected = true; st = d.st;
        st.left = kd(k.left); st.right = kd(k.right); st.up = kd(k.up); st.down = kd(k.down);
        st.mx = (st.right ? 1 : 0) - (st.left ? 1 : 0); st.my = (st.down ? 1 : 0) - (st.up ? 1 : 0);
        st.jump = anyKey(k.jump); st.grab = anyKey(k.grab); st.fire = anyKey(k.fire); st.drop = anyKey(k.drop); st.taunt = anyKey(k.taunt); st.crouch = anyKey(k.crouch);
        st.strafe = anyKey(k.strafe); st.ragdoll = anyKey(k.ragdoll); st.pitch = 0;
        st.a = anyKey(k.a); st.b = anyKey(k.b); st.x = anyKey(k.x); st.y = anyKey(k.y); st.start = anyKey(k.start); st.lb = anyKey(k.lb); st.rb = anyKey(k.rb);
        st.lt = false; st.rt = false;
      }
      taps = {};
      // gamepads: native bridge wins over the Gamepad API to avoid double input
      if (I.nativeActive()) {
        for (i = 0; i < nativePads.length; i++) if (nativePads[i]) src.push({ id: 'xpad' + (nativePads[i].i === undefined ? i : nativePads[i].i), pad: nativeToStd(nativePads[i], i) });
      } else {
        pads = [];
        try { if (root.navigator && root.navigator.getGamepads) pads = root.navigator.getGamepads() || []; } catch (e) { pads = []; }
        for (i = 0; i < pads.length && i < 8; i++) if (pads[i] && pads[i].connected !== false) src.push({ id: 'pad' + i, pad: pads[i] });
      }
      for (i = 0; i < I.virtual.length; i++) if (I.virtual[i] && I.virtual[i].connected !== false) src.push({ id: 'vpad' + i, pad: I.virtual[i] });
      for (id in devices) if (devices[id].kind === 'pad') devices[id].seen = false;
      for (i = 0; i < src.length; i++) {
        pad = src[i].pad; d = getDev(src[i].id, 'pad', 'CONTROLLER'); d.seen = true; d.connected = true; d.pad = pad; d.padIndex = i;
        d.label = String(pad.id || 'CONTROLLER').toUpperCase().replace(/[^A-Z0-9 ()\-]/g, '').substr(0, 28) || 'CONTROLLER';
        st = d.st;
        d.rawPrev = d.raw.buttons; d.raw = { buttons: [], axes: [] };
        for (k = 0; k < pad.buttons.length; k++) { b = pad.buttons[k]; d.raw.buttons.push(typeof b === 'number' ? b : (b.pressed ? Math.max(b.value || 0, 1) : (b.value || 0))); }
        for (k = 0; k < pad.axes.length; k++) d.raw.axes.push(pad.axes[k]);
        f = (function (r) { return function (n) { return (r[n] || 0) > TRIG; }; })(d.raw.buttons);
        ax = dz(pad.axes[0] || 0); ay = dz(pad.axes[1] || 0);
        if (f(14)) ax = -1; if (f(15)) ax = 1; if (f(12)) ay = -1; if (f(13)) ay = 1;
        st.mx = ax; st.my = ay;
        st.left = ax < -0.55; st.right = ax > 0.55; st.up = ay < -0.55; st.down = ay > 0.55;
        // one button (grab) both picks up and throws; crouch is the stick / d-pad held down; the triggers bend the croak pitch
        st.jump = f(map.jump); st.grab = f(map.grab); st.fire = f(map.fire); st.drop = false; st.taunt = f(map.taunt);
        st.strafe = f(map.strafe); st.ragdoll = f(map.ragdoll); st.pitch = Math.max(d.raw.buttons[6] || 0, d.raw.buttons[7] || 0);
        st.crouch = ay > 0.6; st.start = f(map.pause) || f(9);
        st.a = f(0); st.b = f(1); st.x = f(2); st.y = f(3); st.lb = f(4); st.rb = f(5); st.lt = f(6); st.rt = f(7);
      }
      for (id in devices) {
        d = devices[id];
        if (d.kind === 'pad' && !d.seen) { if (d.connected) { d.connected = false; d.st = blank(); d.pad = null; } }
        // menu navigation pulses with auto-repeat
        nav(d, 'x', (d.st.right ? 1 : 0) - (d.st.left ? 1 : 0));
        nav(d, 'y', (d.st.down ? 1 : 0) - (d.st.up ? 1 : 0));
      }
    },
    dev: function (id) { return devices[id] || null; },
    connected: function (id) { return !!(devices[id] && devices[id].connected); },
    list: function () { return order.filter(function (id) { return devices[id].connected; }); },
    pads: function () { return order.filter(function (id) { return devices[id].connected && devices[id].kind === 'pad'; }); },
    pressed: function (id, name) { var d = devices[id]; return !!(d && d.connected && d.st[name] && !d.prev[name]); },
    held: function (id, name) { var d = devices[id]; return !!(d && d.connected && d.st[name]); },
    anyPressed: function (name) { for (var i = 0; i < order.length; i++) if (I.pressed(order[i], name)) return order[i]; return null; },
    navOf: function (id) { var d = devices[id]; return d && d.connected ? d.nav : { x: 0, y: 0 }; },
    anyNav: function () {
      var o = { x: 0, y: 0 }, i, d;
      for (i = 0; i < order.length; i++) { d = devices[order[i]]; if (d.connected) { if (d.nav.x) o.x = d.nav.x; if (d.nav.y) o.y = d.nav.y; } }
      return o;
    },
    // first raw button newly pressed on any pad (for remapping) -> index or -1
    captureButton: function () {
      var i, d, k;
      for (i = 0; i < order.length; i++) {
        d = devices[order[i]];
        if (d.kind !== 'pad' || !d.connected) continue;
        for (k = 0; k < d.raw.buttons.length && k < 12; k++) if (d.raw.buttons[k] > TRIG && !((d.rawPrev[k] || 0) > TRIG)) return k;
      }
      return -1;
    },
    // strength 0..1, ms, trig 0..1 = also kick the trigger motors (Xbox controllers). A weaker buzz never cuts off a stronger one.
    vibrate: function (id, strength, ms, trig) {
      var d = devices[id], now = Date.now(), act, cur;
      if (!RR.settings.vibration || !d || !d.pad || !(strength > 0)) return;
      try {
        if (d.pad.native && root.RRNativeRumble) { root.RRNativeRumble(d.pad.index, strength, ms, trig || 0); return; }
        act = d.pad.vibrationActuator; cur = d.buzz;
        if (!act || !act.playEffect) return;
        if (cur && cur.end > now && cur.s >= strength && cur.end >= now + ms) return;
        if (cur && cur.end > now && cur.s > strength) { ms = cur.end - now; strength = cur.s; }
        d.buzz = { s: strength, end: now + ms };
        act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
        if (trig && act.effects && act.effects.indexOf && act.effects.indexOf('trigger-rumble') >= 0) act.playEffect('trigger-rumble', { duration: Math.min(ms, 90), leftTrigger: 0, rightTrigger: trig, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
      } catch (e) { /* vibration is optional */ }
    },
    keyDown: function (code) { keys[code] = true; taps[code] = true; }, keyUp: function (code) { keys[code] = false; },
    reset: function () { var id; keys = {}; for (id in devices) delete devices[id]; order.length = 0; I.virtual.length = 0; nativePads = null; },
    makeVirtualPad: function (name) {
      var p = { id: name || 'Virtual Pad', mapping: 'standard', connected: true, buttons: [], axes: [0, 0, 0, 0] }, i;
      for (i = 0; i < 17; i++) p.buttons.push(0);
      I.virtual.push(p);
      return p;
    }
  };
  function nav(d, axis, v) {
    var r = d.rep, tk = axis === 'x' ? 'tx' : 'ty';
    d.nav[axis] = 0;
    if (v !== r[axis]) { r[axis] = v; r[tk] = 0; if (v) d.nav[axis] = v; }
    else if (v) { r[tk]++; if (r[tk] > 22 && (r[tk] - 22) % 7 === 0) d.nav[axis] = v; }
  }

  if (root.addEventListener) {
    root.addEventListener('keydown', function (e) {
      var k = e.keyCode;
      // text entry (profile names): letters, digits, space, minus, backspace
      if (I.typed.length < 16 && ((k >= 65 && k <= 90) || (k >= 48 && k <= 57) || k === 32 || k === 8 || k === 189 || k === 173)) I.typed.push(k === 8 ? '\b' : (k === 189 || k === 173 ? '-' : String.fromCharCode(k)));
      keys[e.keyCode] = true; taps[e.keyCode] = true;
      if ((e.keyCode >= 32 && e.keyCode <= 40) || e.keyCode === 8 || e.keyCode === 191) { if (e.preventDefault) e.preventDefault(); }
    });
    root.addEventListener('keyup', function (e) { keys[e.keyCode] = false; });
    root.addEventListener('blur', function () { keys = {}; });
  }
})(typeof window !== 'undefined' ? window : this);


/* ---- src/lobby.js ---- */
/* RIBBIT RUMBLE - lobby model (headless): 4 slots, one device per slot, bots, customization */
(function (root) {
  'use strict';
  var RR = root.RR;

  function Lobby() { this.slots = [null, null, null, null]; this.botDiff = 1; }
  RR.Lobby = Lobby;
  var L = Lobby.prototype;

  L.count = function () { return this.slots.filter(function (s) { return !!s; }).length; };
  L.humans = function () { return this.slots.filter(function (s) { return s && s.kind === 'human'; }).length; };
  L.deviceSlot = function (dev) { for (var i = 0; i < 4; i++) if (this.slots[i] && this.slots[i].device === dev) return i; return -1; };
  L.used = function (field, except) {
    var u = {}, i;
    for (i = 0; i < 4; i++) if (this.slots[i] && i !== except) u[this.slots[i][field]] = true;
    return u;
  };
  L.freeValue = function (field, n, start, dir, except) {
    var u = this.used(field, except), v = start, k;
    for (k = 0; k < n; k++) { v = ((v + dir) % n + n) % n; if (!u[v]) return v; }
    return start;
  };
  L.make = function (kind, dev) {
    var i, s;
    for (i = 0; i < 4; i++) if (!this.slots[i]) break;
    if (i >= 4) return -1;
    s = { kind: kind, device: dev || null, ready: kind === 'bot', row: 0, skin: 0, hat: 0, color: 0, name: 0, profile: null };
    s.color = this.freeValue('color', RR.COLORS.length, i - 1, 1, -1);
    s.name = this.freeValue('name', RR.NAMES.length, (i * 5 + 3) % RR.NAMES.length, 1, -1);
    if (kind === 'bot') { s.hat = 1 + (i * 3) % 8; s.skin = (i + 1) % RR.SKINS.length; }
    this.slots[i] = s;
    return i;
  };
  // a device may own at most one slot
  L.join = function (dev) { if (!dev || this.deviceSlot(dev) >= 0) return -1; return this.make('human', dev); };
  L.leave = function (i) { this.slots[i] = null; };
  L.addBot = function () { return this.make('bot', null); };
  L.removeBot = function () {
    for (var i = 3; i >= 0; i--) if (this.slots[i] && this.slots[i].kind === 'bot') { this.slots[i] = null; return i; }
    return -1;
  };
  // hats this slot may wear: unlocked ones, plus the profile's own drawn hat
  L.hatChoices = function (i) {
    var s = this.slots[i], out = [], h, tot = RR.lifetime ? RR.lifetime() : null, prof;
    for (h = 0; h < RR.HATS.length; h++) if (!RR.hatUnlocked || RR.hatUnlocked(h, tot)) out.push(h);
    prof = s && s.profile !== null && RR.profileById ? RR.profileById(s.profile) : null;
    if (prof && RR.profileHat(prof)) out.push(RR.CUSTOM_HAT);
    return out;
  };
  L.usedProfiles = function (except) { var u = {}, i; for (i = 0; i < 4; i++) if (i !== except && this.slots[i] && this.slots[i].profile !== null) u[this.slots[i].profile] = true; return u; };
  L.setProfile = function (i, id) {
    var s = this.slots[i], prof = id === null ? null : RR.profileById(id), ch;
    s.profile = prof ? prof.id : null;
    if (!prof) return;
    if (!this.used('color', i)[prof.color]) s.color = prof.color;
    s.skin = prof.skin;
    ch = this.hatChoices(i);
    s.hat = ch.indexOf(prof.hat) >= 0 ? prof.hat : 0;
  };
  L.cycle = function (i, field, dir) {
    var s = this.slots[i], opts, k, used, list;
    if (!s) return;
    if (field === 'profile') {
      list = RR.loadProfiles ? RR.loadProfiles() : []; used = this.usedProfiles(i);
      opts = [null].concat(list.filter(function (p) { return !used[p.id]; }).map(function (p) { return p.id; }));
      k = opts.indexOf(s.profile); if (k < 0) k = 0;
      this.setProfile(i, opts[((k + dir) % opts.length + opts.length) % opts.length]);
      return;
    }
    if (field === 'hat') {
      opts = this.hatChoices(i); k = opts.indexOf(s.hat); if (k < 0) k = 0;
      s.hat = opts[((k + dir) % opts.length + opts.length) % opts.length];
      return;
    }
    if (field === 'name' && s.profile !== null) return;
    if (field === 'color') s.color = this.freeValue('color', RR.COLORS.length, s.color, dir, i);
    else if (field === 'name') s.name = this.freeValue('name', RR.NAMES.length, s.name, dir, i);
    else if (field === 'skin') s.skin = ((s.skin + dir) % RR.SKINS.length + RR.SKINS.length) % RR.SKINS.length;
  };
  L.canStart = function () {
    var i, s;
    if (this.humans() < 1 || this.count() < 2) return false;
    for (i = 0; i < 4; i++) { s = this.slots[i]; if (s && s.kind === 'human' && !s.ready) return false; }
    return true;
  };
  L.slotName = function (s) {
    var prof = s.profile !== null && RR.profileById ? RR.profileById(s.profile) : null;
    return prof ? prof.name : RR.NAMES[s.name];
  };
  L.toPlayers = function () {
    var out = [], i, s, b = 0, prof, hat;
    for (i = 0; i < 4; i++) {
      s = this.slots[i];
      if (!s) continue;
      prof = s.profile !== null && RR.profileById ? RR.profileById(s.profile) : null;
      hat = s.hat === RR.CUSTOM_HAT ? (RR.profileHat(prof) || 0) : s.hat;
      out.push({ name: s.kind === 'bot' ? RR.BOT_NAMES[(b++) % RR.BOT_NAMES.length] : this.slotName(s), color: s.color, skin: s.skin, hat: hat,
        bot: s.kind === 'bot', diff: this.botDiff, device: s.device, slot: i, profile: prof ? prof.id : null });
    }
    return out;
  };
  // remember each profile's look for next time
  L.saveProfileLooks = function () {
    var i, s;
    for (i = 0; i < 4; i++) {
      s = this.slots[i];
      if (s && s.profile !== null && RR.updateProfile) RR.updateProfile(s.profile, (function (sl) { return function (p) { p.color = sl.color; p.skin = sl.skin; p.hat = sl.hat; }; })(s));
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/arcade.js ---- */
/* RIBBIT RUMBLE - Arcade: single-player challenges with bronze / silver / gold medal times (headless) */
(function (root) {
  'use strict';
  var RR = root.RR;
  var E = '........................................';

  function lvl(id, name, theme, rows) {
    var L = RR.buildLevel({ id: id, name: name, theme: theme, rows: rows });
    return L;
  }
  function count(world, tile) { var n = 0, i; for (i = 0; i < world.grid.length; i++) if (world.grid[i] === tile) n++; return n; }
  function bots(world) { return world.players.filter(function (p) { return p.bot; }); }
  function human(world) { return world.players[0]; }

  RR.CHALLENGES = [
    { id: 'targets', name: 'TARGET HOP', desc: 'SHOOT ALL 10 TARGETS. GRAB MORE PEA PISTOLS FROM THE PADS.', medals: [14, 24],
      start: 'pistol', weapons: ['pistol', 'revolver'],
      level: lvl('ch-targets', 'TARGET HOP', 'factory', [
        '####################',
        '#...................',
        '#..O..........O.....',
        '#...................',
        '#........W..........',
        '#......=====........',
        '#...................',
        '#.P.....O...........',
        '#####=..........J...',
        '#...................',
        '#..............O....',
        '#...W.....====......',
        '#..====.............',
        '#...................',
        '#.........O.........',
        '#...................',
        '#..........BB.......',
        '#....===..=BB=......',
        '#..........BB.......',
        '#...........W.......',
        '####################',
        '####################']),
      progress: function (w) { return 'TARGETS ' + w.targetsHit + ' / ' + w.level.targets.length; },
      won: function (w) { return w.targetsHit >= w.level.targets.length; } },

    { id: 'leap', name: 'LILY LEAP', desc: 'REACH THE FLAG. HOLD JUMP IN THE AIR TO FLUTTER ACROSS THE GAPS.', medals: [6, 10],
      level: lvl('ch-leap', 'LILY LEAP', 'jungle', [
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        E,
        '.....................................Z..',
        '.P....................====.........#####',
        '####.......====....................#####',
        '####...............................#####',
        '####..........................J....#####',
        '####.........................###...#####',
        '####....................................',
        '####....................................',
        '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
        '########################################']),
      progress: function () { return 'REACH THE FLAG'; },
      won: function (w) { return !!w.goalReached; } },

    { id: 'toss', name: 'PIT TOSS', desc: 'THREE SLEEPY FROGS. PICK THEM UP (Y) AND THROW THEM ONTO THE SPIKES.', medals: [16, 28],
      level: lvl('ch-toss', 'PIT TOSS', 'castle', [
        '########################################',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#......................................#',
        '#...........U..........................#',
        '#.........=====........................#',
        '#......................................#',
        '#..U...................................#',
        '#=====.................................#',
        '#.....................................U#',
        '#.P.................................===#',
        '#######..........................#######',
        '#######..........................#######',
        '#######^^^^^^^^^^^^^^^^^^^^^^^^^^#######',
        '########################################',
        '########################################']),
      setup: function (w) {
        w.level.dummies.forEach(function (d) {
          var p = w.addPlayer({ name: 'SNOOZY', color: 7, skin: 3, hat: 0, bot: true, dummy: true });
          w.placePlayer(p, d); p.rag = true; p.ragT = 0;
        });
      },
      progress: function (w) { var b = bots(w), n = b.filter(function (p) { return p.dead; }).length; return 'TOSSED ' + n + ' / ' + b.length; },
      won: function (w) { var b = bots(w); return b.length > 0 && b.every(function (p) { return p.dead; }); } },

    { id: 'bonfire', name: 'BONFIRE NIGHT', desc: 'BURN DOWN EVERY CRATE WITH THE DRAGONFLY BREATH. FIRE SPREADS!', medals: [18, 30],
      start: 'flamethrower', weapons: ['flamethrower'],
      level: lvl('ch-bonfire', 'BONFIRE NIGHT', 'market', [
        '####################',
        '#...................',
        '#...................',
        '#..........BBB......',
        '#..........===......',
        '#.BB................',
        '#.==........W.......',
        '#.......=======.....',
        '#.P.................',
        '#####.........BB....',
        '#.............BB....',
        '#....BBB....=====...',
        '#....===............',
        '#...................',
        '#..W.......B........',
        '#.===.....BBB.......',
        '#.........===.......',
        '#...................',
        '#.....BB.........BB.',
        '####################',
        '####################',
        '####################']),
      progress: function (w) { return 'CRATES LEFT ' + count(w, RR.TILES.CRATE); },
      won: function (w) { return count(w, RR.TILES.CRATE) === 0; } },

    { id: 'brawl', name: 'BOT BRAWL', desc: 'THREE NORMAL BOTS IN GEAR GULCH. LAST FROG STANDING.', medals: [35, 60], arena: 'factory', bots: 3, diff: 1,
      progress: function (w) { var b = bots(w); return 'BOTS LEFT ' + b.filter(function (p) { return !p.dead; }).length; },
      won: function (w) { var b = bots(w); return b.every(function (p) { return p.dead; }); } },

    { id: 'bosses', name: 'SWAMP BOSSES', desc: 'THREE HARD BOTS IN MAGMA MOSH. GOOD LUCK, TADPOLE.', medals: [45, 80], arena: 'volcano', bots: 3, diff: 2,
      progress: function (w) { var b = bots(w); return 'BOTS LEFT ' + b.filter(function (p) { return !p.dead; }).length; },
      won: function (w) { var b = bots(w); return b.every(function (p) { return p.dead; }); } }
  ];
  RR.challengeById = function (id) { for (var i = 0; i < RR.CHALLENGES.length; i++) if (RR.CHALLENGES[i].id === id) return RR.CHALLENGES[i]; return null; };
  RR.MEDALS = ['', 'BRONZE', 'SILVER', 'GOLD'];
  RR.medalFor = function (ch, secs) { return secs <= ch.medals[0] ? 3 : (secs <= ch.medals[1] ? 2 : 1); };

  // match config for a challenge: one human (plus bots for the brawls)
  RR.challengeCfg = function (ch, look, device) {
    var players = [{ name: look.name, color: look.color, skin: look.skin, hat: look.hat, device: device, profile: look.profile }], i;
    for (i = 0; i < (ch.bots || 0); i++) players.push({ name: RR.BOT_NAMES[i], color: (look.color + 1 + i) % RR.COLORS.length, skin: (i + 1) % RR.SKINS.length, hat: 1 + i * 2, bot: true, diff: ch.diff });
    return { players: players, points: 1, arenas: ch.arena ? [ch.arena] : null, levelObj: ch.level || null, randomArenas: false, roundTime: 0,
      weaponSet: 'ALL', weapons: ch.weapons || null, mode: 'challenge', challenge: ch.id, maxParts: RR.settings && RR.settings.perfMode ? 140 : 360 };
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/story.js ---- */
/* RIBBIT RUMBLE - story mode "OPERATION LILYPAD" (headless).
 * A squad of frog heroes (each with a superpower on Y) is dropped by the rescue chopper, fights through
 * toad-held zones, frees caged frogs (each rescue = +1 life and a new hero) and climbs the chopper's ladder home.
 * All story, characters, levels and art here are original to Ribbit Rumble. */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS, TL = RR.TILES;
  var SKEY = 'ribbit-rumble-story-v1';
  var clamp = RR.clamp;

  // ------------------------------------------------------------------ the squad
  RR.HEROES = [
    { id: 'croak', name: 'CAPTAIN CROAK', color: 0, skin: 0, hat: 13, gun: 'machinegun', power: 'strike', powerName: 'DRAGONFLY STRIKE', desc: 'CALLS IN A BOMBING RUN AHEAD OF HIM.' },
    { id: 'blaze', name: 'BLAZE', color: 5, skin: 2, hat: 6, gun: 'flamethrower', power: 'inferno', powerName: 'INFERNO RING', desc: 'A RING OF FIRE BURSTS OUT ALL AROUND.' },
    { id: 'zippy', name: 'ZIPPY', color: 6, skin: 0, hat: 1, gun: 'revolver', power: 'dash', powerName: 'TURBO DASH', desc: 'ZOOMS FORWARD, UNTOUCHABLE, FLATTENING TOADS.' },
    { id: 'boomer', name: 'BOOMER', color: 3, skin: 3, hat: 3, gun: 'rocket', power: 'slam', powerName: 'MEGA SLAM', desc: 'LEAPS UP AND CRASHES DOWN WITH A SHOCKWAVE.' },
    { id: 'shade', name: 'SHADE', color: 4, skin: 2, hat: 0, gun: 'sword', power: 'vanish', powerName: 'VANISH', desc: 'TURNS INVISIBLE. TOADS CANNOT SEE HER.' },
    { id: 'lily', name: 'DOC LILY', color: 1, skin: 0, hat: 11, gun: 'shotgun', power: 'shield', powerName: 'LILY SHIELD', desc: 'A BUBBLE SHIELD FOR HER AND NEARBY FROGS.' },
    { id: 'zap', name: 'PROFESSOR ZAP', color: 2, skin: 2, hat: 10, gun: 'laser', power: 'thunder', powerName: 'THUNDER CROAK', desc: 'LIGHTNING STRIKES THE NEAREST TOADS.' },
    { id: 'tank', name: 'TANK', color: 7, skin: 3, hat: 7, gun: 'doublebarrel', power: 'quake', powerName: 'BELLY QUAKE', desc: 'A GROUND-SHAKING CROAK THAT KNOCKS TOADS FLAT.' }
  ];
  var START_HEROES = 2, MAX_CHARGES = 5;
  RR.PROJ.goo = { color: '#c070ff', trail: '#e0c8ff', size: 4, grav: 0.18 };   // the general's slime mortar

  // ------------------------------------------------------------------ the Toadstool Legion
  RR.TOADS = {
    e: { kind: 'trooper', name: 'TROOPER', gun: 'pistol', skin: 1, hat: 6, range: 230, pal: { body: '#8a8f4a', dark: '#4a4e22', light: '#d8d89a' } },
    m: { kind: 'gunner', name: 'GUNNER', gun: 'machinegun', skin: 3, hat: 0, helmet: true, vest: true, range: 220, pal: { body: '#a0703a', dark: '#5a3a1a', light: '#e8c890' } },
    g: { kind: 'grenadier', name: 'GRENADIER', gun: null, skin: 1, hat: 8, range: 210, pal: { body: '#6a7a8a', dark: '#36404c', light: '#c8d4e0' } },
    s: { kind: 'sniper', name: 'SNIPER', gun: 'sniper', skin: 2, hat: 14, range: 420, pal: { body: '#4a6a4a', dark: '#223a26', light: '#a8c8a0' } },
    r: { kind: 'brute', name: 'BRUTE', gun: 'sword', skin: 3, hat: 7, range: 200, pal: { body: '#9a4a5a', dark: '#52222e', light: '#e0a0b0' } },
    k: { kind: 'boss', name: 'GENERAL GRIMWART', gun: 'machinegun', skin: 3, hat: 4, range: 600, hp: 30, pal: { body: '#7a5aa0', dark: '#3a2650', light: '#d0b8f0' } }
  };
  // enemy level (reuses the bot levels): how fast toads react, how often they shoot, how many lives the squad gets
  var SDIFF = {
    4: { react: 70, cool: 100, lives: 9, sight: 0.7, shot: 3, burst: 3 },
    0: { react: 46, cool: 72, lives: 6, sight: 0.85, shot: 3.8, burst: 4 },
    1: { react: 30, cool: 54, lives: 5, sight: 1, shot: 4.6, burst: 5 },
    2: { react: 19, cool: 40, lives: 4, sight: 1.1, shot: 5.4, burst: 5 },
    3: { react: 11, cool: 30, lives: 3, sight: 1.25, shot: 6.2, burst: 6 }
  };
  RR.storyDiff = function (d) { return SDIFF[d] || SDIFF[1]; };

  // ------------------------------------------------------------------ missions
  // Zones are 40 x 22 tiles, written as four 10-column blocks split by '|'. Arena letters as usual
  // (# dirt that explosions dig through, = one-way, I ice, ~ hazard liquid, ^ spikes, < > conveyor, B crate,
  // X barrel, J spring, D door), plus story letters: % bedrock, P squad entry / chopper drop, h extraction pad,
  // c caged frog, a power crate, e trooper, m gunner, g grenadier, s sniper, r brute, k the general.
  var S = '..........|..........|..........|..........', R = '%%%%%%%%%%|%%%%%%%%%%|%%%%%%%%%%|%%%%%%%%%%';
  function sky(n) { var a = [], i; for (i = 0; i < n; i++) a.push(S); return a; }
  RR.STORY_INTRO = ['GENERAL GRIMWART AND HIS TOADSTOOL LEGION', 'HAVE CAGED THE FROGS OF THE GREAT SWAMP.', '',
    'ONE CHOPPER. ONE SQUAD. EIGHT SUPERPOWERS.', 'OPERATION LILYPAD BEGINS NOW.'];
  RR.MISSIONS = [
    { id: 'swamp', name: 'SWAMP DROP', theme: 'jungle',
      brief: ['THE LEGION HAS A CAMP BY THE RIVER.', 'DROP IN, FREE THE CAGED FROGS', 'AND GET BACK TO THE CHOPPER.'],
      zones: [
        sky(7).concat([
          '..........|..........|.....a....|..........',
          '..........|..........|...=======|..........',
          S,
          '..........|..........|..........|.....c....',
          '..........|.....e....|..........|...######.',
          '..........|...======.|..........|...######.',
          '..........|..........|.e........|..........',
          '..........|=====.....|.#####....|.......e..',
          '..........|..........|.#####....|.....#####',
          '.P....B...|.......e.X|.#####....|.....#####',
          '######B###|##########|######...#|##########',
          '##########|##########|######~~~#|##########', R, R, R]),
        sky(8).concat([
          '..........|......e...|..........|..........',
          '..........|....=====.|..........|..........',
          '..........|..........|..c.......|..........',
          '..........|..........|=====.....|..........',
          S,
          '......e...|..........|......m...|..........',
          '....=====.|..........|....######|..........',
          '..........|.....BB...|....######|..........',
          '.P......X.|.....BB.e.|....######|....h.....',
          '##########|#~~~######|##########|##########',
          '##########|#~~~######|##########|##########', R, R, R])
      ] },
    { id: 'works', name: 'TOAD WORKS', theme: 'factory',
      brief: ['GRIMWART BUILDS HIS CAGES HERE,', 'DAY AND NIGHT. SHUT IT DOWN.', 'WATCH OUT FOR GRENADES.'],
      zones: [
        [S, S,
          '..........|##########|##########|##########',
          S, S,
          '..........|..........|....g.....|..........',
          '..........|..........|..=======.|..........',
          '..........|...e......|..........|....c.....',
          '..........|.=====....|..........|..######..',
          S,
          '..........|..........|..m.......|..........',
          '..........|.......===|=====.....|=====.e...',
          '..........|..........|..........|.....####.',
          '..........|..........|..........|.....####.',
          '......X...|..m.......|..........|..........',
          '....######|######>>>>|>>>>######|##..BB....',
          '.P..######|######....|....######|##..BB..e.',
          '######%%%%|%%%%%%....|....%%%%%%|%%########',
          '######%%%%|%%%%%%^^^^|^^^^%%%%%%|%%########', R, R, R],
        sky(6).concat([
          '..........|.....s....|..........|..........',
          '..........|...=====..|..........|..........',
          S,
          '..........|..........|.c........|..........',
          '..........|.........=|=====.....|..........',
          S,
          '.....g....|..........|.......m..|..........',
          '...######.|..........|.....#####|..........',
          '...######.|....BB....|.....#####|..X.......',
          '...######.|....BB....|.....#####|.####.....',
          '.P.######.|e...BB..e.|.....#####|.####.h...',
          '##########|##########|<<<<######|##########', R, R, R, R])
      ] },
    { id: 'frost', name: 'FROSTBITE OUTPOST', theme: 'ice',
      brief: ['THE LEGION HIDES SNIPERS IN THE SNOW.', 'STAY LOW AND KEEP MOVING.', 'THE ICE IS SLIPPERY.'],
      zones: [
        sky(6).concat([
          '..........|..........|.......s..|..........',
          '..........|..........|.....IIIII|..........',
          S,
          '..........|....c.....|..........|..........',
          '..........|..IIIIII..|..........|.....e....',
          '..........|..........|..........|...IIIIII.',
          S,
          '.......e..|..........|....m.....|..........',
          '.....IIIII|..........|..IIIIII..|..........',
          '..........|..........|..........|.....##...',
          '.P........|...e...BB.|..........|.e...##...',
          'IIIIIIIIII|IIIII#####|##..##IIII|IIIIIIIIII',
          '##########|##########|##~~######|##########', R, R, R]),
        sky(7).concat([
          '..........|........c.|..........|..........',
          '..........|......####|###.......|..........',
          S,
          '..........|..........|......s...|..........',
          '..........|..........|....######|..........',
          '....m.....|..........|....#.....|..........',
          '..IIIIII..|..........|==..#.....|..........',
          '..........|...g......|....#.....|..........',
          '..........|..IIIII...|....D.....|....X.....',
          '.P........|..........|.e..D..e..|...###.h..',
          'IIIIIIIIII|IIIIIIIIII|IIIIIIIIII|IIIIIIIIII',
          '##########|##########|##########|##########', R, R, R])
      ] },
    { id: 'sludge', name: 'SLUDGE CITY', theme: 'sewer',
      brief: ['THE SWAMP IS BEING POISONED AT THE', 'SLUDGE PLANT. BRUTES GUARD THE CANALS.', 'DO NOT TOUCH THE SLUDGE.'],
      zones: [
        sky(8).concat([
          '..........|..........|..........|....c.....',
          '..........|......a...|..........|..######..',
          '..........|...======.|...e......|..........',
          '..........|..........|.=====....|..........',
          '..........|..........|..........|......m...',
          '....e.....|....s.....|..........|....#####.',
          '...####...|...#####..|..........|....#####.',
          '...####...|...#####..|......####|....#####.',
          '.P.####...|...#####.r|....J.####|....#####.',
          '########~~|~#########|~~~#######|#~~#######',
          '########~~|~#########|~~~#######|#~~#######', R, R, R]),
        sky(8).concat([
          '..........|....g.....|..........|..........',
          '..........|..=====...|.......c..|..........',
          '..........|..........|.....#####|..........',
          S,
          '..........|..........|..r.......|..........',
          '......m...|..........|..######..|..........',
          '....######|..........|..######..|..........',
          '....######|...BBB....|..######..|...X......',
          '.P..######|e..BBB.r..|..######..|..####.h..',
          '##########|########~~|~~########|##########',
          '##########|########~~|~~########|##########', R, R, R])
      ] },
    { id: 'volcano', name: 'MOUNT GRIMWART', theme: 'volcano',
      brief: ['THE GENERAL WAITS IN HIS VOLCANO FORTRESS.', 'DEFEAT GRIMWART', 'AND THE GREAT SWAMP IS FREE.'],
      zones: [
        sky(8).concat([
          '..........|........s.|..........|..........',
          '..........|......####|..........|....c.....',
          '..........|..........|..........|...####...',
          '..........|..........|....g.....|..........',
          '..........|..........|..=====...|..........',
          '.....e....|..........|..........|......m...',
          '....####..|..........|.......a..|....#####.',
          '....####..|....m.....|......####|....#####.',
          '.P..####..|...###..r.|....e.####|....#####.',
          '#########~|~~########|~~~#######|##########',
          '#########~|~~########|~~~#######|##########', R, R, R]),
        sky(9).concat([
          '....a.....|..........|..........|.....a....',
          '..======..|..........|..........|...======.',
          S,
          '..........|....======|======....|..........',
          S, S,
          '.....=====|=.........|.........=|=====.....',
          '.P........|.........h|..........|.....k....',
          R, R, R, R, R])
      ] }
  ];
  RR.STORY_ENDING = ['GRIMWART IS BEATEN AND THE CAGES ARE OPEN.', 'THE FROGS OF THE GREAT SWAMP ARE HOME.', '', 'OPERATION LILYPAD: COMPLETE!'];

  // ------------------------------------------------------------------ saved progress
  RR.storyProgress = function () {
    var p = RR.storage.get(SKEY, null) || {};
    var done = clamp(p.done | 0, 0, RR.MISSIONS.length);
    // done = whole missions finished, part = zones already freed in the mission after those
    return { done: done, part: done < RR.MISSIONS.length ? clamp(p.part | 0, 0, RR.MISSIONS[done].zones.length - 1) : 0, heroes: clamp(p.heroes | 0 || START_HEROES, START_HEROES, RR.HEROES.length),
      best: p.best || {}, seenIntro: !!p.seenIntro };
  };
  RR.saveStoryProgress = function (p) { RR.storage.set(SKEY, p); };

  // ------------------------------------------------------------------ zone parsing
  function zoneRows(z) { return z.map(function (r) { return r.replace(/\|/g, ''); }); }
  RR.storyZoneRows = zoneRows;
  RR.buildStoryZone = function (mission, k) {
    var rows = zoneRows(mission.zones[k]), L = RR.buildLevel({ id: mission.id + '-' + (k + 1), name: mission.name, theme: mission.theme, rows: rows });
    var r, c, ch, x, y;
    L.hard = {}; L.foes = []; L.cages = []; L.crates = []; L.pad = null; L.entry = null; L.final = k === mission.zones.length - 1;
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      ch = (rows[r] || '').charAt(c); x = c * T + T / 2; y = (r + 1) * T;
      if (ch === '%') { L.grid[r * COLS + c] = TL.SOLID; L.hard[r * COLS + c] = 1; }
      else if (RR.TOADS[ch]) L.foes.push({ ch: ch, x: x, y: y });
      else if (ch === 'c') L.cages.push({ x: x, y: y });
      else if (ch === 'a') L.crates.push({ x: x, y: y });
      else if (ch === 'h') L.pad = { x: x, y: y };
      else if (ch === 'P' && !L.entry) L.entry = { x: x, y: y };
    }
    if (!L.entry) L.entry = { x: 24, y: 17 * T };
    return L;
  };

  // ------------------------------------------------------------------ the story run
  function Story(cfg) {
    var i, prog;
    this.cfg = cfg; cfg.mode = 'story';
    this.story = true;
    this.mi = cfg.mission | 0; this.mission = RR.MISSIONS[this.mi];
    this.n = cfg.players.length;
    this.rand = RR.makeRng(cfg.seed || ((Date.now() & 0x7fffffff) || 1));
    this.sd = RR.storyDiff(cfg.diff);
    this.lives = this.sd.lives + (this.n - 1) * 2;
    this.prog = prog = RR.storyProgress();
    this.heroOf = [];
    for (i = 0; i < this.n; i++) this.heroOf.push(this.pickHero(this.heroOf, -1));
    this.stats = { kills: 0, rescued: 0, deaths: 0, ticks: 0, unlocked: [] };
    this.startZone = clamp(cfg.zone | 0, 0, this.mission.zones.length - 1);
    this.cine = null; this.cineQ = [];
    this.zone = this.startZone; this.state = 'brief'; this.timer = 0; this.banner = ''; this.bannerT = 0; this.sub = ''; this.roundTicks = 999;
    this.cam = { x: RR.W / 2, y: RR.H / 2, z: 1 };
    this.fx = []; this.strikes = []; this.bolts = []; this.pops = []; this.marks = []; this.drops = [];
    this.heli = { x: -120, y: 34, vx: 0, state: 'off', job: null, tx: 0, rope: 0, len: 0, queue: [], riding: [], t: 0, tilt: 0, gunT: 0, groundY: 0 };
    this.buildZone(this.startZone);
    for (i = 0; i < this.n; i++) this.world.players[i].inHeli = true;   // the squad waits in the chopper until the drop
    this.cabin();
  }
  RR.Story = Story;
  // the full-screen NEW HERO scene (drawn by hero-cine.js): length, when the shadow is revealed, when the superpower shows, when A skips
  RR.CINE = { life: 250, reveal: 46, power: 96, skip: 40 };
  RR.CINE_SFX = { strike: 'strike', inferno: 'ignite', dash: 'dash', slam: 'dash', vanish: 'vanish', shield: 'shield', thunder: 'thunder', quake: 'quake' };
  var P = Story.prototype;

  P.pickHero = function (taken, not) {
    var n = this.prog.heroes, opts = [], i;
    for (i = 0; i < n; i++) if (i !== not && taken.indexOf(i) < 0) opts.push(i);
    if (!opts.length) for (i = 0; i < n; i++) if (i !== not) opts.push(i);
    if (!opts.length) return 0;
    return opts[Math.floor(this.rand() * opts.length)];
  };
  P.heroes = function () { return this.world.players.slice(0, this.n); };
  P.foes = function () { return this.world.players.slice(this.n); };
  P.say = function (txt, sub, t) { this.banner = txt; this.sub = sub || ''; this.bannerT = t || 120; };
  P.pop = function (x, y, txt, col) {
    var i, o, moved = true, n = 0;
    while (moved && n++ < 6) {   // stack texts that would land on top of each other
      moved = false;
      for (i = 0; i < this.pops.length; i++) { o = this.pops[i]; if (o.t < 40 && Math.abs(o.y - o.t * 0.4 - y) < 10 && Math.abs(o.x - x) < (o.txt.length + txt.length) * 3.5) { y -= 11; moved = true; } }
    }
    this.pops.push({ x: x, y: y, txt: txt, col: col || '#ffd24a', t: 0 });
  };

  P.buildZone = function (k) {
    var self = this, L = RR.buildStoryZone(this.mission, k), old = this.world, w, i, p, H, prev;
    this.zone = k; this.level = L;
    w = this.world = new RR.World(L, { seed: Math.floor(this.rand() * 1e9) + 1, weapons: ['pistol'], maxParts: this.cfg.maxParts });
    w.hard = L.hard; w.dirt = true; w.story = this;
    w.guard = function (p, by, cause) { return self.guard(p, by, cause); };
    w.allied = function (a, b) { return self.allied(a, b); };
    w.onPower = function (p) { self.power(p); };
    var chips = {};   // hero bullets chew through dirt (3 hits a tile), so nobody is ever trapped in a hole
    w.chip = function (cx, cy, by) {
      var k = cy * RR.COLS + cx;
      if (!by || !by.hero || w.hard[k] || cy >= RR.ROWS - 1) return;
      chips[k] = (chips[k] || 0) + 1;
      if (chips[k] >= 3) { chips[k] = 0; w.smash(cx, cy); }
      else w.burst(cx * 16 + 8, cy * 16 + 8, 2, { color: '#7a5a3a', speed: 1.4, life: 14, grav: 0.2, size: 2 });
    };
    this.nav = null;
    for (i = 0; i < this.n; i++) {
      H = RR.HEROES[this.heroOf[i]];
      p = w.addPlayer({ name: H.name, color: H.color, skin: H.skin, hat: H.hat });
      p.hero = true; p.team = 0; p.pi = i;
      prev = old ? old.players[i] : null;
      p.charges = prev ? prev.charges : 3; p.out = prev ? prev.out : false;
      this.setHero(p, this.heroOf[i], true);
      if (prev && !prev.out) p.charges = prev.charges;
    }
    L.foes.forEach(function (f) { self.addFoe(f.ch, f.x, f.y); });
    this.cages = L.cages.map(function (c, j) { return { x: c.x, y: c.y, open: false, t: 0, color: (j * 3 + k + self.mi) % RR.COLORS.length }; });
    this.crates = L.crates.map(function (c) { return { x: c.x, y: c.y - 10, vy: 0, taken: false, t: 0 }; });
    this.pad = L.pad; this.boss = null;
    for (i = this.n; i < w.players.length; i++) if (w.players[i].boss) this.boss = w.players[i];
    this.fx.length = 0; this.strikes.length = 0; this.bolts.length = 0; this.pops.length = 0; this.marks.length = 0; this.drops.length = 0;
    this.heli.state = 'off'; this.heli.queue.length = 0; this.heli.riding.length = 0; this.heli.x = -120;
    this.extracting = false; this.bossDownT = 0;
  };

  P.setHero = function (p, hi, quiet) {
    var H = RR.HEROES[hi], w = this.world;
    this.heroOf[p.pi] = hi;
    p.heroI = hi; p.name = H.name; p.color = H.color; p.skin = H.skin; p.hat = H.hat; p.hatOff = false;
    if (p.held) { p.held.dead = true; p.held.held = null; p.held = null; }
    this.equip(p, H.gun);
    p.shieldT = 0; p.cloakT = 0; p.dashT = 0; p.slam = 0; p.powerCd = 0;
    if (!quiet) { p.charges = 3; p.fx.spawn = 24; w.burst(p.x + p.w / 2, p.y + 6, 16, { color: '#ffffff', speed: 2.6, life: 22, grav: 0, size: 2 }); }
  };
  P.equip = function (p, gun) {
    var it = this.world.spawnItem(gun, p.x + p.w / 2, p.y + p.h);
    it.held = p; it.story = true; p.held = it; p.lockHeld = true;
    return it;
  };

  P.addFoe = function (ch, x, y) {
    var w = this.world, d = RR.TOADS[ch], e = w.addPlayer({ name: d.name, color: 7, skin: d.skin, hat: d.hat, bot: true });
    e.enemy = true; e.team = 1; e.kind = d.kind; e.pal = d.pal; e.lookHelmet = !!d.helmet; e.toad = ch;
    w.placePlayer(e, { x: x, y: y });
    e.ai = { dir: this.rand() < 0.5 ? -1 : 1, t: Math.floor(this.rand() * 90), walk: false, target: null, react: 0, alertT: 0, huhT: 0, lost: 0, cool: 20 + Math.floor(this.rand() * 40), burst: 0, aim: 0, phase: 0, phaseT: 0, called: 0 };
    e.face = e.ai.dir;
    if (d.gun) this.equip(e, d.gun);
    if (d.vest) e.armor.body = true;
    if (d.kind === 'boss') {
      e.w = 20; e.h = 28; e.x = x - e.w / 2; e.y = y - e.h; e.scale = 2; e.boss = true;
      e.hp = e.maxHp = Math.round(d.hp * (1 + 0.4 * (this.n - 1)) * (this.sd.lives >= 6 ? 0.75 : 1));
    }
    return e;
  };

  // ------------------------------------------------------------------ who can hurt whom
  P.allied = function (a, b) {
    if (b.inHeli || b.onRope || b.onLadder) return true;
    return !!(a && (a.hero || a.enemy) && a.team === b.team);
  };
  P.guard = function (p, by, cause) {
    if (p.inHeli || p.onRope || p.onLadder) return true;
    if (p.hero) {
      if (cause === 'lava' || cause === 'fall' || cause === 'sudden') return false;
      if (by && by.hero) return true;
      if (cause === 'ignite' && !by) return true;   // burning crates and floor flames do not set heroes alight
      if (p.shieldT > 0 || p.dashT > 0 || p.safeT > 0) {
        if (cause !== 'stun' && p.shieldT > 0) this.world.burst(p.x + p.w / 2, p.y + 6, 6, { color: '#9fe8ff', speed: 2, life: 12, grav: 0 });
        return true;
      }
      return false;
    }
    if (p.enemy) {
      if (by && by.enemy) return true;
      if (p.boss) {
        if (p.hp <= 0) return false;
        if (cause === 'stun' || cause === 'ignite') return true;
        if (p.hurtT > 0) return true;
        this.damageBoss(p, cause === 'explosion' ? 3 : 1);
        return p.hp > 0;
      }
    }
    return false;
  };
  P.damageBoss = function (b, n) {
    var w = this.world;
    b.hp = Math.max(0, b.hp - n); b.hurtT = 5;
    w.burst(b.x + b.w / 2, b.y + 8, 5, { color: '#ffffff', speed: 2.2, life: 10, grav: 0 });
    w.sfx('clang', b.x, 0.7);
    if (b.hp <= 0 && !b.dead) w.kill(b, null, 'shot');
  };

  // ------------------------------------------------------------------ superpowers (Y)
  P.power = function (p) {
    var w = this.world, H = RR.HEROES[p.heroI];
    if (!p.hero || p.dead || p.onRope || p.onLadder || p.inHeli || p.powerCd > 0) return;
    if (this.state !== 'play' && this.state !== 'extract' && this.state !== 'zonein') return;
    if (p.charges <= 0) { w.sfx('empty', p.x); w.rumble(p.idx, 0.08, 40); this.pop(p.x + p.w / 2, p.y - 12, 'NO POWER!', '#ff6070'); return; }
    p.charges--; p.powerCd = 30; p.powerT = 50;
    this.pop(p.x + p.w / 2, p.y - 14, H.powerName, RR.COLORS[H.color].light);
    w.rumble(p.idx, 0.6, 200, 0.6);
    POWERS[H.power].call(this, w, p);
  };
  function cxOf(p) { return p.x + p.w / 2; }
  function cyOf(p) { return p.y + p.h / 2; }
  var POWERS = {
    strike: function (w, p) {
      this.strikes.push({ x0: cxOf(p), dir: p.face, t: 0, n: 0, owner: p });
      this.fx.push({ kind: 'plane', x: p.face > 0 ? -60 : RR.W + 60, y: 22, dir: p.face, t: 0, life: 130 });
      w.sfx('strike', p.x);
    },
    inferno: function (w, p) {
      var k, a, Pd = RR.PROJ.flame, i, e, cx = cxOf(p), cy = cyOf(p), r, c;
      for (k = 0; k < 18; k++) {
        a = k / 18 * Math.PI * 2;
        w.projs.push({ type: 'flame', def: Pd, x: cx, y: cy, vx: Math.cos(a) * 4.4, vy: Math.sin(a) * 4.4, owner: p, life: 28, age: 0, bounces: 0, bounced: false, dead: false });
      }
      for (i = this.n; i < w.players.length; i++) { e = w.players[i]; if (RR.dist(cxOf(e), cyOf(e), cx, cy) < 64) w.ignite(e, p); }
      for (r = Math.floor(cy / T) - 3; r <= Math.floor(cy / T) + 3; r++) for (c = Math.floor(cx / T) - 3; c <= Math.floor(cx / T) + 3; c++) w.igniteTile(c, r);
      this.fx.push({ kind: 'ring', x: cx, y: cy, r: 70, col: '#ff8a3c', t: 0, life: 22 });
      w.sfx('ignite', p.x); w.sfx('flame', p.x);
    },
    dash: function (w, p) { p.dashT = 20; p.vy = 0; w.sfx('dash', p.x); },
    slam: function (w, p) { p.vy = -9.6; p.ground = false; p.slam = 1; w.sfx('jump2', p.x, 0.7); },
    vanish: function (w, p) {
      var i, e;
      p.cloakT = 330; w.sfx('vanish', p.x);
      w.burst(cxOf(p), cyOf(p), 14, { color: '#a86bff', speed: 1.8, life: 24, grav: -0.02, size: 2, kind: 4 });
      for (i = this.n; i < w.players.length; i++) { e = w.players[i]; if (e.ai && e.ai.target === p) { e.ai.target = null; e.ai.huhT = 60; } }
    },
    shield: function (w, p) {
      var i, h;
      for (i = 0; i < this.n; i++) { h = w.players[i]; if (!h.dead && !h.inHeli && RR.dist(cxOf(h), cyOf(h), cxOf(p), cyOf(p)) < 150) h.shieldT = 420; }
      this.fx.push({ kind: 'ring', x: cxOf(p), y: cyOf(p), r: 150, col: '#9fe8ff', t: 0, life: 24 });
      w.sfx('shield', p.x);
    },
    thunder: function (w, p) {
      var list = [], i, e, d;
      for (i = this.n; i < w.players.length; i++) { e = w.players[i]; d = RR.dist(cxOf(e), cyOf(e), cxOf(p), cyOf(p)); if (!e.dead && d < 360) list.push({ e: e, d: d }); }
      list.sort(function (a, b) { return a.d - b.d; });
      for (i = 0; i < list.length && i < 5; i++) this.bolts.push({ tgt: list[i].e, t: -i * 7, owner: p });
      if (!list.length) this.bolts.push({ tgt: null, x: cxOf(p) + p.face * 60, t: 0, owner: p });
      w.sfx('charge', p.x);
    },
    quake: function (w, p) {
      var i, e, d, dir, cx = cxOf(p), fy = p.y + p.h, r, c;
      for (i = this.n; i < w.players.length; i++) {
        e = w.players[i]; if (e.dead) continue;
        d = RR.dist(cxOf(e), cyOf(e), cx, cyOf(p)); dir = cxOf(e) < cx ? -1 : 1;
        if (d < 46) { if (e.boss) this.damageBoss(e, 3); else w.hit(e, p, 'quake', e.y + 4, dir); }
        else if (d < 240) { if (e.boss) this.damageBoss(e, 2); else w.stunPlayer(e, 110, dir * 6, -5, p); }
      }
      for (r = Math.floor(fy / T) - 2; r <= Math.floor(fy / T) + 1; r++) for (c = Math.floor(cx / T) - 4; c <= Math.floor(cx / T) + 4; c++) if (w.tile(c, r) === TL.CRATE || w.tile(c, r) === TL.GLASS) w.smash(c, r);
      this.fx.push({ kind: 'ring', x: cx, y: fy - 4, r: 240, col: '#ffd24a', t: 0, life: 26, flat: true });
      w.shake = Math.max(w.shake, 16); w.sfx('quake', p.x);
      for (i = 0; i < 18; i++) w.addPart(cx + (this.rand() - 0.5) * 200, fy - 2, (this.rand() - 0.5) * 2, -2 - this.rand() * 3, 30, '#b9a070', 2, 0.25);
    }
  };

  // timers and effects that run every tick for the heroes
  P.heroTick = function (p) {
    var w = this.world, i, e, b, k;
    if (p.powerCd > 0) p.powerCd--;
    if (p.powerT > 0) p.powerT--;
    if (p.safeT > 0) p.safeT--;
    if (p.shieldT > 0) p.shieldT--;
    if (p.cloakT > 0) p.cloakT--;
    if (p.held && p.held.story && p.held.ammo < p.held.def.ammo) p.held.ammo = p.held.def.ammo;
    if (p.dead) { p.dashT = 0; p.slam = 0; return; }
    if (p.dashT > 0) {
      p.dashT--; p.vy = 0;
      k = Math.floor((p.face > 0 ? p.x + p.w + 4 : p.x - 4) / 16);   // crates and glass in the way burst apart
      for (i = Math.floor(p.y / 16); i <= Math.floor((p.y + p.h - 1) / 16); i++) { e = w.tile(k, i); if (e === RR.TILES.CRATE || e === RR.TILES.GLASS) w.smash(k, i); }
      w.moveX(p, p.face * 6.5);
      if ((p.dashT & 1) === 0) this.fx.push({ kind: 'ghost', x: cxOf(p), y: p.y + p.h, face: p.face, color: p.color, skin: p.skin, hat: p.hat, t: 0, life: 12 });
      for (i = this.n; i < w.players.length; i++) {
        e = w.players[i];
        if (!e.dead && e.x < p.x + p.w + 6 && e.x + e.w > p.x - 6 && e.y < p.y + p.h && e.y + e.h > p.y) {
          if (e.boss) { if (!(e.hurtT > 0)) this.damageBoss(e, 2); } else w.hit(e, p, 'dash', e.y + 4, p.face);
        }
      }
      if (p.dashT === 0) p.vx = p.face * 2;
    }
    if (p.slam === 1 && p.vy > 0) p.slam = 2;
    if (p.slam === 2) {
      if (p.ground) {
        p.slam = 0;
        b = p.y + p.h - 4;
        w.explode(cxOf(p), b, 36, p);
        for (i = this.n; i < w.players.length; i++) { e = w.players[i]; if (!e.dead && Math.abs(cxOf(e) - cxOf(p)) < 120 && Math.abs(e.y + e.h - (p.y + p.h)) < 40) { if (e.boss) this.damageBoss(e, 2); else w.stunPlayer(e, 90, (cxOf(e) < cxOf(p) ? -5 : 5), -4.5, p); } }
        this.fx.push({ kind: 'ring', x: cxOf(p), y: p.y + p.h - 2, r: 120, col: '#ffd24a', t: 0, life: 20, flat: true });
        w.shake = Math.max(w.shake, 14);
      } else p.vy = Math.max(p.vy, 8.5);
    }
  };

  // ------------------------------------------------------------------ toad brains
  P.seeHero = function (e) {
    var w = this.world, best = null, bd = 1e9, i, h, dx, dy, ad, range = RR.TOADS[e.toad].range * this.sd.sight;
    for (i = 0; i < this.n; i++) {
      h = w.players[i];
      if (h.dead || h.inHeli || h.onRope || h.onLadder || h.cloakT > 0) continue;
      dx = cxOf(h) - cxOf(e); dy = (h.y + h.h) - (e.y + e.h); ad = Math.abs(dx);
      if (ad > range || Math.abs(dy) > (e.toad === 's' ? 120 : 90)) continue;
      if (ad > 56 && (dx > 0 ? 1 : -1) !== e.face && !e.boss) continue;
      if (!w.los(cxOf(e), e.y + 4, cxOf(h), h.y + 5)) continue;
      if (ad < bd) { bd = ad; best = h; }
    }
    return best;
  };
  function ahead(w, e, dir) {
    var fx = dir > 0 ? e.x + e.w + 2 : e.x - 2, feet = e.y + e.h;
    return { wall: RR.isSolidTile(w.tileAt(fx, e.y + e.h - 4)) || RR.isSolidTile(w.tileAt(fx, e.y + 2)),
      floor: (function () { var t = w.tileAt(fx, feet + 4); return RR.isSolidTile(t) || RR.isOneWayTile(t); })(),
      hazard: (function () { var t = w.tileAt(fx, feet + 4); return t === TL.LAVA || t === TL.SPIKE; })() };
  }
  P.think = function (e) {
    var w = this.world, a = e.ai, inp = e.inp, sd = this.sd, t, dx, dy, ad, see, h, g, k;
    inp.mx = 0; inp.my = 0; inp.jump = false; inp.fire = false; inp.crouch = false; inp.taunt = false; inp.grab = false; inp.drop = false; inp.strafe = false; inp.ragdoll = false;
    if (e.hurtT > 0) e.hurtT--;
    if (a.alertT > 0) a.alertT--;
    if (a.huhT > 0) a.huhT--;
    if (e.held && e.held.story && e.held.ammo < e.held.def.ammo) e.held.ammo = e.held.def.ammo;
    if (e.dead || e.stun > 0 || e.rag || w.frozen) return;
    if (e.boss) { this.thinkBoss(e); return; }
    see = this.seeHero(e);
    if (see) {
      if (!a.target) { a.react = Math.round(sd.react * (e.toad === 's' ? 1.3 : 1) * (0.8 + this.rand() * 0.4)); a.alertT = 40; w.sfx('alert', e.x); }
      a.target = see; a.lost = 0;
    } else if (a.target) {
      if (a.target.dead || a.target.cloakT > 0 || a.target.inHeli || a.target.onRope || a.target.onLadder || ++a.lost > 160) { a.target = null; a.huhT = 50; }
    }
    t = a.target;
    if (!t) {   // patrol: stroll, pause, turn at walls and ledges
      a.aim = 0;
      if (--a.t <= 0) { a.walk = !a.walk; a.t = a.walk ? 60 + Math.floor(this.rand() * 90) : 40 + Math.floor(this.rand() * 80); if (!a.walk && this.rand() < 0.5) a.dir = -a.dir; }
      if (a.walk && e.ground) { k = ahead(w, e, a.dir); if (k.wall || !k.floor || k.hazard) { a.dir = -a.dir; a.walk = false; a.t = 30; } else inp.mx = a.dir * 0.42; }
      if (!a.walk) e.face = a.dir;
      return;
    }
    dx = cxOf(t) - cxOf(e); dy = (t.y + t.h) - (e.y + e.h); ad = Math.abs(dx);
    e.face = dx > 0 ? 1 : -1; a.dir = e.face;
    if (a.react > 0) { a.react--; return; }
    k = ahead(w, e, e.face);
    if (e.toad === 'r') {   // brute: charge and swing
      if (e.ground && !k.hazard && (k.floor || ad < 30)) inp.mx = e.face * 0.95;
      if (k.wall && e.ground && dy < 8) inp.jump = true;
      if (ad < 26 && Math.abs(dy) < 18 && --a.cool <= 0) { inp.fire = true; a.cool = 16; }
      return;
    }
    if (e.toad === 'g') {   // grenadier: lob pods in an arc
      if (--a.cool <= 0) { this.lob(e, t); a.cool = Math.round(sd.cool * 1.7 + this.rand() * 30); }
      if (ad < 70 && e.ground) { h = ahead(w, e, -e.face); if (h.floor && !h.wall && !h.hazard) inp.mx = -e.face * 0.5; }
      return;
    }
    // shooters: walk closer if far, aim up at frogs right above, fire in bursts / single shots
    if (ad > (e.toad === 's' ? 330 : 170) && e.ground && k.floor && !k.wall && !k.hazard) inp.mx = e.face * 0.5;
    var up = dy < -30 && ad < 34, level = Math.abs((t.y + t.h / 2) - (e.y + 6)) < 12 || up;
    if (up) inp.my = -1;
    if (!level) { a.aim = 0; return; }
    if (e.toad === 's') {
      a.aim++;
      if (a.aim > 46 && --a.cool <= 0) { inp.fire = true; a.aim = 0; a.cool = Math.round(sd.cool * 1.5); }
      return;
    }
    if (e.toad === 'm') {
      if (a.burst > 0) { a.burst--; inp.fire = true; }
      else if (--a.cool <= 0) { a.burst = 22; a.cool = Math.round(sd.cool * 1.5 + this.rand() * 20); }
      return;
    }
    if (--a.cool <= 0) { inp.fire = true; a.cool = Math.round(sd.cool + this.rand() * 24); }
  };
  P.lob = function (e, t) {
    var w = this.world, g = w.spawnItem('grenade', cxOf(e), e.y + 4), dx = cxOf(t) - cxOf(e), dy = (t.y + t.h) - (e.y + e.h);
    g.fuse = 72; g.thrownBy = e; g.thrown = 50; g.noPick = 999;
    g.vx = clamp(dx / 34, -5.5, 5.5); g.vy = clamp(-3.2 - Math.abs(dx) / 70 + dy / 60, -7.5, -1.5);
    w.sfx('throw', e.x); e.throwT = 9;
  };
  // General Grimwart: walk and spray, volley of rockets, a stomping leap, and he calls troopers when hurt
  P.thinkBoss = function (b) {
    var w = this.world, a = b.ai, inp = b.inp, t = null, bd = 1e9, i, h, dx, d, k, sp;
    for (i = 0; i < this.n; i++) { h = w.players[i]; if (h.dead || h.inHeli || h.onRope || h.cloakT > 0) continue; d = Math.abs(cxOf(h) - cxOf(b)); if (d < bd) { bd = d; t = h; } }
    if (!a.target && t) { a.target = t; a.alertT = 60; a.react = 100; w.sfx('alarm', b.x); this.say('GENERAL GRIMWART!', 'BLAST HIM WITH EVERYTHING YOU HAVE', 150); }
    a.target = t || a.target;
    if (!t) return;
    if (a.react > 0) { a.react--; return; }
    dx = cxOf(t) - cxOf(b);
    b.face = dx > 0 ? 1 : -1;
    a.phaseT++;
    if (a.phase === 0) {          // advance, mark the frog's spot with a crosshair, then lob slime onto it (move away!)
      k = ahead(w, b, b.face);
      i = a.phaseT % 90;
      if (Math.abs(dx) > 70 && b.ground && k.floor && !k.wall && i < 30) inp.mx = b.face * 0.45;
      if (i === 20) { a.alertT = 24; a.aimX = cxOf(t); this.marks.push({ x: a.aimX, t: 0, life: 44 + this.sd.burst * 6 + 30 }); w.sfx('alert', b.x); }
      if (i >= 44 && i < 44 + this.sd.burst * 6 && (i - 44) % 6 === 0 && a.aimX !== undefined) this.bossShot(b, a.aimX + (this.rand() - 0.5) * 22);
      if (a.phaseT > 178) { a.phase = 1; a.phaseT = 0; }
    } else if (a.phase === 1) {   // air raid: three marked spots around the frog, then bombs fall from the sky
      if (a.phaseT === 15) {
        w.sfx('alarm', b.x); this.pop(cxOf(b), b.y - 40, 'AIR RAID!', '#ff6070');
        for (k = -1; k <= 1; k++) { d = clamp(cxOf(t) + k * 56, 20, RR.W - 20); this.marks.push({ x: d, t: 0, life: 70 }); this.drops.push({ x: d, t: 40 + (k + 1) * 8, owner: b }); }
      }
      if (a.phaseT > 110) { a.phase = 2; a.phaseT = 0; }
    } else if (a.phase === 2) {   // leap and stomp
      if (a.phaseT === 1 && b.ground) { b.vy = -8.8; b.vx = clamp(dx / 30, -4, 4); b.ground = false; a.leap = true; w.sfx('jump2', b.x, 0.5); }
      if (a.leap && a.phaseT > 6) { inp.mx = clamp(dx / 40, -1, 1); }
      if (a.leap && a.phaseT > 8 && b.ground) {
        a.leap = false;
        w.shake = Math.max(w.shake, 14); w.sfx('quake', b.x);
        this.fx.push({ kind: 'ring', x: cxOf(b), y: b.y + b.h - 2, r: 110, col: '#d0b8f0', t: 0, life: 20, flat: true });
        for (i = 0; i < this.n; i++) { h = w.players[i]; if (!h.dead && h.ground && Math.abs(cxOf(h) - cxOf(b)) < 110 && Math.abs(h.y + h.h - (b.y + b.h)) < 30) w.stunPlayer(h, 50, (cxOf(h) < cxOf(b) ? -5 : 5), -4, b); }
      }
      if (a.phaseT > 80 && !a.leap) { a.phase = b.hp < b.maxHp * (a.called ? 0.35 : 0.65) && a.called < 2 ? 3 : 0; a.phaseT = 0; }
    } else {                      // call reinforcements from the sky
      if (a.phaseT === 10) { a.called = (a.called || 0) + 1; w.sfx('alarm', b.x); this.say('REINFORCEMENTS!', '', 70); sp = this.addFoe(a.called === 1 ? 'e' : 'g', 160 + this.rand() * 320, 40); sp.y = -20; sp.ai.react = 60; }
      if (a.phaseT > 60) { a.phase = 0; a.phaseT = 0; }
    }
  };
  P.bossShot = function (b, x) {
    var w = this.world, g = RR.PROJ.goo.grav, mx = cxOf(b) + b.face * 16, my = b.y + 4, ty = this.groundBelow(x) - 6, dx = x - mx, dy = ty - my, tt = clamp(Math.abs(dx) / this.sd.shot, 34, 80);
    b.face = dx > 0 ? 1 : -1;
    w.projs.push({ type: 'goo', def: RR.PROJ.goo, x: mx, y: my, vx: dx / tt, vy: (dy - 0.5 * g * tt * tt) / tt, owner: b, life: 240, age: 0, bounces: 0, bounced: false, dead: false });
    w.sfx('throw', b.x); b.fireT = 5;
  };
  P.bossRocket = function (b, t) {
    var w = this.world, Pd = RR.PROJ.rocket, x = cxOf(b) + b.face * 16, y = b.y + 8, dx = cxOf(t) - x, dy = (t.y + 6) - y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    w.projs.push({ type: 'rocket', def: Pd, x: x, y: y, vx: dx / d * 3.2, vy: dy / d * 3.2, owner: b, life: 170, age: 0, bounces: 0, bounced: false, dead: false });
    w.sfx('rocket', b.x); b.fireT = 5;
  };

  // ------------------------------------------------------------------ the rescue chopper
  P.groundBelow = function (x) {
    var w = this.world, cx = Math.floor(x / T), cy, t;
    for (cy = 3; cy < ROWS; cy++) { t = w.tile(cx, cy); if ((RR.isSolidTile(t) || RR.isOneWayTile(t)) && !RR.isSolidTile(w.tile(cx, cy - 1))) return cy * T; }
    return 17 * T;
  };
  P.callHeli = function (job, tx) {
    var h = this.heli;
    h.job = job; h.tx = clamp(tx, 76, RR.W - 64); h.groundY = this.groundBelow(h.tx);
    if (h.state === 'off') { h.x = h.tx < RR.W / 2 ? -110 : RR.W + 110; h.y = 30; h.state = 'in'; h.rope = 0; }
    else if (h.state === 'out') h.state = 'in';
    h.t = 0;
  };
  P.board = function (p) {
    var w = this.world;
    if (p.dead) { w.revive(p, { x: this.heli.x, y: 20 }); this.setHero(p, this.pickHero(this.heroOf, p.heroI)); p.charges = 3; }
    p.pending = false; p.onRope = false; p.onLadder = false; p.inHeli = true;
  };
  P.deliver = function (p) { this.heli.queue.push(p); p.pending = true; if (this.heli.state === 'off' || this.heli.state === 'out') this.callHeli('drop', this.level.entry.x); };
  P.updateHeli = function () {
    var h = this.heli, w = this.world, i, p, top, dx, e, best, bd, d, Pd, was = h.state;
    h.t++;
    this.cabin();
    if (h.state === 'off') return;
    if (h.state !== 'off' && (w.tick % 7) === 0) w.sfx('rotor', h.x, h.state === 'hover' ? 1 : 0.8);
    if (h.state === 'in') {
      dx = h.tx - h.x; h.vx = clamp(dx * 0.045, -4.2, 4.2); h.x += h.vx; h.y += (34 - h.y) * 0.05;
      if (Math.abs(dx) < 1.5) { h.state = 'hover'; h.t = 0; h.vx = 0; }
    } else if (h.state === 'hover') {
      h.x += (h.tx - h.x) * 0.2; h.vx *= 0.8; h.y = 34 + Math.sin(h.t * 0.07) * 2;
      top = h.y + 14;
      h.len = Math.max(0, h.groundY - top - (h.job === 'extract' ? 26 : 0));
      if (h.rope < h.len) h.rope = Math.min(h.len, h.rope + 5);
      if (h.job === 'drop') this.ropeRiders(top);
      else this.ladderRiders(top);
      // door gunner: covers the squad while the chopper hangs around
      if (--h.gunT <= 0) {
        best = null; bd = 270;
        for (i = this.n; i < w.players.length; i++) { e = w.players[i]; d = RR.dist(cxOf(e), cyOf(e), h.x, h.y + 10); if (!e.dead && d < bd && w.los(h.x, h.y + 16, cxOf(e), cyOf(e))) { bd = d; best = e; } }
        if (best && w.players[0]) {
          Pd = RR.PROJ.bullet; dx = cxOf(best) - h.x; d = RR.dist(cxOf(best), cyOf(best), h.x, h.y + 16) || 1;
          w.projs.push({ type: 'bullet', def: Pd, x: h.x + (dx > 0 ? 14 : -14), y: h.y + 16, vx: dx / d * 8, vy: (cyOf(best) - h.y - 16) / d * 8, owner: w.players[0], life: 60, age: 0, bounces: 0, bounced: false, dead: false });
          w.sfx('pistol', h.x); h.gunT = 30; h.flash = 4;
        } else h.gunT = 10;
      }
      if (h.flash > 0) h.flash--;
    } else if (h.state === 'out' || h.state === 'leave') {
      h.vx += h.state === 'leave' ? 0.045 : 0.12; h.x += h.vx; h.y -= h.state === 'leave' ? 0.35 : 0.15;
      if (h.rope > 0) h.rope = Math.max(0, h.rope - 8);
      for (i = 0; i < h.riding.length; i++) { p = h.riding[i]; p.x = h.x - p.w / 2; p.y = h.y; }
      if (h.x > RR.W + 140) { h.state = 'off'; if (was === 'out' && h.queue.length) this.callHeli('drop', this.level.entry.x); }
    }
    h.tilt = clamp(h.vx * 0.05, -0.22, 0.22);
    this.cabin();
  };
  // frogs inside the cabin ride along, hidden and safe (kept inside the arena so physics never sees them in a wall)
  P.cabin = function () {
    var h = this.heli, w = this.world, i, p;
    for (i = 0; i < this.n; i++) { p = w.players[i]; if (p.inHeli) { p.x = clamp(h.x, 12, RR.W - 12) - p.w / 2; p.y = 8; p.vx = 0; p.vy = 0; } }
  };
  P.ropeRiders = function (top) {
    var h = this.heli, w = this.world, p, i, sliding = 0, last = null, ok;
    for (i = 0; i < this.n; i++) { p = w.players[i]; if (p.onRope) { sliding++; last = p; } }
    if (h.rope >= h.len && h.queue.length && (!last || last.y > top + 26)) {
      p = h.queue.shift();
      if (p.dead) { w.revive(p, { x: h.x, y: top + p.h + 1 }); this.setHero(p, this.pickHero(this.heroOf, p.heroI)); p.charges = 3; }
      p.inHeli = false; p.onRope = true; p.pending = false; p.x = h.x - p.w / 2; p.y = top + 2; p.vx = p.vy = 0; p.face = 1;
      w.sfx('rope', h.x);
    }
    sliding = 0;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      if (!p.onRope) continue;
      sliding++;
      p.x = h.x - p.w / 2 + Math.sin(h.t * 0.1) * 0.5; p.vx = 0; p.vy = 0; p.y += 2.8; p.ground = false;
      ok = p.y + p.h >= h.groundY - 1;
      if (ok) { p.onRope = false; p.y = h.groundY - p.h; p.safeT = 100; p.fx.squash = 1; p.fx.spawn = 0; w.burst(cxOf(p), h.groundY, 8, { color: '#e8e8e8', speed: 1.4, life: 16, grav: 0.05 }); w.rumble(p.idx, 0.3, 90); }
    }
    if (!sliding && !h.queue.length && h.rope >= h.len && h.t > 30) { h.state = 'out'; h.vx = 0.4; if (this.state === 'drop') { this.state = 'play'; this.say('HOP TO IT!', 'FREE THE FROGS, RUN RIGHT, GET OUT ALIVE', 110); } }
  };
  P.ladderRiders = function (top) {
    var h = this.heli, w = this.world, p, i, x0 = h.x - 7, x1 = h.x + 7, y1 = top + h.rope, alive = 0, aboard = 0;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      if (p.inHeli) { aboard++; alive++; continue; }
      if (p.dead) continue;
      alive++;
      if (!p.onLadder && h.rope >= h.len && p.x + p.w > x0 && p.x < x1 && p.y < y1 + 4 && p.y + p.h > top) { p.onLadder = true; w.sfx('rope', h.x); w.rumble(p.idx, 0.3, 80); }
      if (p.onLadder) {
        p.x += (h.x - p.w / 2 - p.x) * 0.4; p.vx = 0; p.vy = 0; p.y -= 1.9; p.ground = false;
        if (p.y <= top) { p.onLadder = false; p.inHeli = true; aboard++; w.sfx('pickup', h.x); this.pop(h.x, h.y - 18, 'ABOARD!', '#7dff4a'); }
      }
    }
    if (aboard > 0 && aboard === alive) {
      h.state = 'leave'; h.vx = 0.3; h.riding = [];
      this.state = 'leaving'; this.timer = 210; w.sfx('roundWin');
      this.say('WE ARE OUT OF HERE!', '', 120);
    }
  };

  // ------------------------------------------------------------------ main step
  P.update = function (getInput) {
    var w = this.world, i, p, src, inp, e, ev, k, alive, waiting, c, h = this.heli;
    if (this.cine) {   // the whole battle holds its breath while a new hero is introduced
      w.frozen = true;
      if (++this.cine.t >= RR.CINE.life) this.cine = this.cineQ.shift() || null;
      return;
    }
    if (this.bannerT > 0) this.bannerT--;
    if (this.state === 'won' || this.state === 'failed') { this.timer++; this.updateCamera(); return; }
    if (this.state === 'brief') {
      this.timer++; w.frozen = true;
      this.updateCamera(true);
      return;
    }
    if (this.state === 'zoneout') {
      if (--this.timer <= 0) this.enterZone(this.zone + 1);
      return;
    }
    this.stats.ticks++;
    // inputs
    for (i = 0; i < this.n; i++) {
      p = w.players[i]; inp = p.inp;
      src = getInput ? getInput(i) : null;
      if (src && !p.onRope && !p.onLadder && !p.inHeli) { inp.mx = src.mx; inp.my = src.my; inp.jump = !!src.jump; inp.grab = !!src.grab; inp.fire = !!src.fire; inp.drop = !!src.drop; inp.crouch = !!src.crouch; inp.taunt = !!src.taunt; inp.strafe = !!src.strafe; inp.ragdoll = !!src.ragdoll; inp.pitch = src.pitch || 0; }
      else { inp.mx = 0; inp.my = 0; inp.jump = inp.grab = inp.fire = inp.drop = inp.crouch = inp.strafe = inp.ragdoll = false; inp.taunt = !!(src && src.taunt); inp.pitch = 0; }
      if (p.slam === 2 || p.dashT > 0) inp.mx = 0;
    }
    for (i = this.n; i < w.players.length; i++) this.think(w.players[i]);
    if (this.state === 'zonein') { if (--this.timer <= 0) this.state = 'play'; }
    w.frozen = false;
    w.update();
    for (i = 0; i < this.n; i++) this.heroTick(w.players[i]);
    this.updateHeli();
    this.updateStrikes();
    this.updateBits();
    // weapons the heroes and toads carry never lie around
    for (i = 0; i < w.items.length; i++) if (w.items[i].story && !w.items[i].held) { w.items[i].dead = true; w.burst(w.items[i].x + 4, w.items[i].y + 2, 4, { color: '#ffffff', speed: 1, life: 10, grav: 0 }); }
    // what happened this tick
    for (k = 0; k < w.events.length; k++) {
      ev = w.events[k];
      if (ev.type !== 'kill') continue;
      e = w.players[ev.victim];
      if (e && e.enemy) this.foeDown(e, ev.killer >= 0 ? w.players[ev.killer] : null);
      else if (e && e.hero) { this.stats.deaths++; e.deadT = 0; this.pop(cxOf(e), e.y - 10, e.name + ' DOWN!', '#ff6070'); }
    }
    w.events.length = 0;
    // heroes: respawn by chopper while lives last
    alive = 0; waiting = 0;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      if (!p.dead || p.inHeli) { alive++; continue; }
      if (p.pending) { waiting++; continue; }
      if (p.out) continue;
      if (p.deadT > 80) {
        if (this.lives > 0) {
          this.lives--; waiting++;
          if (this.state === 'extract' || this.state === 'leaving') this.board(p);
          else this.deliver(p);
        } else p.out = true;
      } else waiting++;
    }
    if (!alive && !waiting && (this.state === 'play' || this.state === 'extract' || this.state === 'zonein')) { this.state = 'failed'; this.timer = 0; this.bannerT = 0; w.sfx('draw'); }
    if (this.state === 'play' || this.state === 'zonein') this.checkGoals();
    if (this.state === 'leaving') {
      // the toad base goes up in smoke behind the chopper
      if (--this.timer % 9 === 0 && this.timer > 40) {
        c = { x: 40 + this.rand() * (RR.W - 80) };
        w.explode(c.x, this.groundBelow(c.x) - 6, 30 + this.rand() * 14, w.players[0]);
      }
      if (this.timer <= 0) this.win();
    }
    this.updateCamera();
  };

  P.checkGoals = function () {
    var w = this.world, i, p, h = this.heli;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      if (p.dead || p.inHeli || p.onRope) continue;
      if (!this.level.final && p.x + p.w >= COLS * T - 3) { this.state = 'zoneout'; this.timer = 36; w.sfx('tele', p.x); return; }
    }
    if (!this.level.final || this.extracting || !this.pad) return;
    if (this.boss) {
      if (!this.boss.dead) return;
      if (++this.bossDownT < 100) return;
    } else {
      for (i = 0; i < this.n; i++) { p = w.players[i]; if (!p.dead && !p.inHeli && Math.abs(cxOf(p) - this.pad.x) < 110) break; }
      if (i === this.n) return;
    }
    this.extracting = true; this.state = 'extract';
    h.queue.length = 0;
    // frogs still on their way down or waiting for a ride are simply kept aboard
    for (i = 0; i < this.n; i++) { p = w.players[i]; if (p.onRope) { p.onRope = false; p.safeT = 90; } if (p.pending) this.board(p); }
    if (h.state !== 'off') { h.state = 'in'; h.job = 'extract'; h.tx = clamp(this.pad.x, 56, RR.W - 56); h.groundY = this.groundBelow(h.tx); h.rope = 0; }
    else this.callHeli('extract', this.pad.x);
    this.say('CHOPPER INBOUND!', 'GET TO THE LANDING PAD AND GRAB THE LADDER', 150);
    w.sfx('alarm', this.pad.x);
  };

  P.enterZone = function (k) {
    var w, i, p, x, prevDead = [], prevOut = [], prevCharges = [];
    for (i = 0; i < this.n; i++) { p = this.world.players[i]; prevDead.push(p.dead && !p.inHeli); prevOut.push(!!p.out); prevCharges.push(p.charges); }
    this.buildZone(k);
    if (this.mi === this.prog.done && k > this.prog.part) { this.prog.part = k; RR.saveStoryProgress(this.prog); }   // that strip of the continent is free now
    w = this.world;
    for (i = 0; i < this.n; i++) {
      p = w.players[i];
      p.charges = prevCharges[i];
      if (prevOut[i] || (prevDead[i] && this.lives <= 0)) { p.out = true; p.dead = true; p.x = -40; p.y = -40; continue; }
      if (prevDead[i]) { this.lives--; this.setHero(p, this.pickHero(this.heroOf, p.heroI)); p.charges = 3; }
      x = this.level.entry.x + i * 14;
      w.placePlayer(p, { x: x, y: this.groundBelow(x) });
      p.face = 1; p.safeT = 90; p.fx.spawn = 24;
    }
    this.state = 'zonein'; this.timer = 40;
    this.say('ZONE ' + (k + 1) + ' OF ' + this.mission.zones.length, this.level.final ? (this.boss ? 'THE GENERAL IS HERE' : 'FIND THE LANDING PAD') : 'KEEP MOVING RIGHT', 100);
    this.updateCamera(true);
  };

  P.foeDown = function (e, by) {
    var w = this.world, i, o;
    this.stats.kills++;
    if (e.boss) {
      this.say('GRIMWART IS DOWN!', 'THE CHOPPER IS ON ITS WAY', 160);
      for (i = 0; i < 6; i++) w.explode(cxOf(e) + (this.rand() - 0.5) * 60, e.y + (this.rand() - 0.5) * 30, 26, w.players[0]);
      w.sfx('matchWin');
      for (i = this.n; i < w.players.length; i++) { o = w.players[i]; if (!o.dead) w.kill(o, w.players[0], 'explosion'); }
      return;
    }
    // nearby toads hear it and turn on the frog who did it
    for (i = this.n; i < w.players.length; i++) {
      o = w.players[i];
      if (o === e || o.dead || !o.ai || o.ai.target) continue;
      if (by && by.hero && !by.dead && by.cloakT <= 0 && !by.inHeli && !by.onRope && !by.onLadder && RR.dist(cxOf(o), cyOf(o), cxOf(e), cyOf(e)) < 200) { o.ai.target = by; o.ai.react = Math.round(this.sd.react * 1.2); o.ai.alertT = 40; }
    }
    if (this.rand() < 0.14) this.crates.push({ x: cxOf(e), y: e.y, vy: -2.5, taken: false, t: 0 });
  };

  P.updateStrikes = function () {
    var w = this.world, i, s, bx, Pd = RR.PROJ.rocket, b;
    for (i = this.strikes.length - 1; i >= 0; i--) {
      s = this.strikes[i]; s.t++;
      if (s.n < 6 && s.t >= 22 + s.n * 8) {
        bx = s.x0 + s.dir * (46 + s.n * 40);
        if (bx > 4 && bx < RR.W - 4) w.projs.push({ type: 'rocket', def: Pd, x: bx, y: -6, vx: s.dir * 0.3, vy: 3, owner: s.owner, life: 200, age: 0, bounces: 0, bounced: false, dead: false });
        s.n++;
      }
      if (s.n >= 6) this.strikes.splice(i, 1);
    }
    for (i = this.drops.length - 1; i >= 0; i--) {
      b = this.drops[i];
      if (--b.t <= 0) { if (!b.owner.dead) w.projs.push({ type: 'rocket', def: Pd, x: b.x, y: -6, vx: 0, vy: 3, owner: b.owner, life: 200, age: 0, bounces: 0, bounced: false, dead: false }); this.drops.splice(i, 1); }
    }
    for (i = this.marks.length - 1; i >= 0; i--) if (++this.marks[i].t >= this.marks[i].life) this.marks.splice(i, 1);
    for (i = this.bolts.length - 1; i >= 0; i--) {
      b = this.bolts[i];
      if (++b.t < 0) continue;
      if (b.t === 1) {
        var x = b.tgt ? cxOf(b.tgt) : b.x, y = b.tgt ? cyOf(b.tgt) : this.groundBelow(b.x);
        this.fx.push({ kind: 'bolt', x: x, y: y, t: 0, life: 14, seed: Math.floor(this.rand() * 1000) });
        w.flash = Math.max(w.flash, 3); w.shake = Math.max(w.shake, 6); w.sfx('thunder', x);
        if (b.tgt && !b.tgt.dead) { if (b.tgt.boss) this.damageBoss(b.tgt, 4); else w.hit(b.tgt, b.owner, 'laser', b.tgt.y + 4, 0); }
        w.burst(x, y, 10, { color: '#e8f4ff', speed: 2.6, life: 16, grav: 0.05, size: 2 });
        this.bolts.splice(i, 1);
      }
    }
  };

  P.updateBits = function () {
    var w = this.world, i, j, c, p, f;
    for (i = 0; i < this.cages.length; i++) {
      c = this.cages[i]; c.t++;
      if (c.open) continue;
      for (j = 0; j < this.n; j++) {
        p = w.players[j];
        if (p.dead || p.inHeli || p.onRope) continue;
        if (Math.abs(cxOf(p) - c.x) < 12 && p.y < c.y && p.y + p.h > c.y - 20) { this.rescue(c, p); break; }
      }
    }
    for (i = 0; i < this.crates.length; i++) {
      c = this.crates[i];
      if (c.taken) continue;
      c.t++;
      if (w.boxFree(c.x - 5, c.y + c.vy, 10, 10)) { c.y += c.vy; c.vy = Math.min(6, c.vy + 0.3); } else c.vy = 0;
      for (j = 0; j < this.n; j++) {
        p = w.players[j];
        if (!p.dead && !p.inHeli && Math.abs(cxOf(p) - c.x) < 11 && p.y < c.y + 10 && p.y + p.h > c.y) {
          c.taken = true; p.charges = Math.min(MAX_CHARGES, p.charges + 2);
          w.sfx('pickup', p.x); w.rumble(p.idx, 0.25, 80); this.pop(c.x, c.y - 8, '+2 POWER', '#ffd24a'); break;
        }
      }
    }
    for (i = this.fx.length - 1; i >= 0; i--) { f = this.fx[i]; f.t++; if (f.kind === 'plane') f.x += f.dir * 6; if (f.t >= f.life) this.fx.splice(i, 1); }
    for (i = this.pops.length - 1; i >= 0; i--) { if (++this.pops[i].t > 70) this.pops.splice(i, 1); }
  };

  P.rescue = function (c, p) {
    var w = this.world, prog = this.prog, hi, isNew = false, H;
    c.open = true; c.t = 0;
    this.stats.rescued++; this.lives++;
    if (prog.heroes < RR.HEROES.length) { hi = prog.heroes; prog.heroes++; isNew = true; this.stats.unlocked.push(hi); RR.saveStoryProgress(prog); }
    else hi = this.pickHero(this.heroOf, p.heroI);
    this.setHero(p, hi);
    H = RR.HEROES[hi];
    w.sfx('rescue', c.x); w.rumble(p.idx, 0.6, 220);
    w.burst(c.x, c.y - 10, 18, { color: '#c8a050', speed: 2.6, life: 30, grav: 0.2, size: 2 });
    w.burst(c.x, c.y - 10, 12, { color: RR.COLORS[c.color].body, speed: 2.2, life: 26, grav: 0.1, size: 2, kind: 4 });
    if (isNew) {
      H = { hi: hi, t: 0, n: prog.heroes, pi: p.pi };
      if (this.cine) this.cineQ.push(H); else this.cine = H;
      p.safeT = Math.max(p.safeT || 0, 75);
      this.say('GO, ' + RR.HEROES[hi].name + '!', 'Y: ' + RR.HEROES[hi].powerName, 80);
    }
    else this.say('FROG RESCUED! +1 LIFE', 'YOU ARE NOW ' + H.name + ' (Y: ' + H.powerName + ')', 130);
  };

  P.win = function () {
    var prog = this.prog, b = prog.best[this.mission.id];
    this.state = 'won'; this.timer = 0;
    if (this.mi + 1 > prog.done) { prog.done = this.mi + 1; prog.part = 0; }
    if (this.startZone === 0 && (!b || this.stats.ticks < b)) prog.best[this.mission.id] = this.stats.ticks;
    RR.saveStoryProgress(prog);
  };
  P.retryCfg = function () { var c = {}, k; for (k in this.cfg) c[k] = this.cfg[k]; c.seed = 0; return c; };

  // camera: follows the squad (zoomed in a little), shows the whole zone while the chopper does its thing
  P.updateCamera = function (snap) {
    var c = this.cam, t = this.camT || (this.camT = {}), w = this.world, on = !(RR.settings && RR.settings.camera === false), i, p, n = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z;
    if (on && (this.state === 'play' || this.state === 'extract' || this.state === 'zonein')) {
      for (i = 0; i < this.n; i++) { p = w.players[i]; if (p.dead || p.inHeli) continue; n++; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + p.w); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + p.h); }
      if (this.state === 'extract' && this.heli.state !== 'off') { x0 = Math.min(x0, this.heli.x - 50); x1 = Math.max(x1, this.heli.x + 50); y0 = Math.min(y0, this.heli.y - 30); n++; }
    }
    if (!n) { t.x = RR.W / 2; t.y = RR.H / 2; t.z = 1; }
    else {
      z = Math.min(RR.W / (x1 - x0 + 300), RR.H / (y1 - y0 + 190));
      t.z = Math.max(1, Math.min(1.45, z)); t.x = (x0 + x1) / 2; t.y = (y0 + y1) / 2 + RR.OY - 10;
      RR.clampCam(t);
    }
    if (snap) { c.x = t.x; c.y = t.y; c.z = t.z; }
    else { c.z += (t.z - c.z) * 0.05; c.x += (t.x - c.x) * 0.08; c.y += (t.y - c.y) * 0.08; }
    RR.clampCam(c);
  };

  // start: briefing done -> the chopper flies the squad in
  P.go = function () {
    var i, p, w = this.world;
    if (this.state !== 'brief') return;
    this.state = 'drop'; this.timer = 0;
    for (i = 0; i < this.n; i++) { p = w.players[i]; p.inHeli = true; this.heli.queue.push(p); }
    this.callHeli('drop', this.level.entry.x);
    this.say(this.mission.name, 'ZONE ' + (this.zone + 1) + ' OF ' + this.mission.zones.length, 120);
  };
  P.timeLeft = function () { return -1; };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/globe.js ---- */
/* RIBBIT RUMBLE - the campaign globe: a spinning pixel Earth the chopper flies over. Every mission owns a continent and every
 * zone of it is a strip of that continent; freeing a strip opens the next one. Logic is headless, drawing needs a canvas. */
(function (root) {
  'use strict';
  var RR = root.RR, TW = 360, TH = 180, D2R = Math.PI / 180;
  var OCEAN = 0, LAND = 1, ICE = 2, STRIP = 10;

  // coarse [lon, lat] outlines, drawn for this game
  var SHAPES = {
    namerica: [-168, 66, -156, 71, -128, 70, -110, 73, -95, 72, -82, 70, -80, 63, -93, 60, -92, 57, -82, 55, -79, 51, -77, 58, -70, 61, -64, 59, -56, 53, -60, 47, -66, 44, -70, 42, -75, 38, -76, 35, -81, 31, -80, 26, -82, 28, -84, 30, -90, 29, -97, 27, -97, 22, -94, 18, -90, 21, -87, 21, -88, 16, -83, 14, -83, 10, -78, 8, -80, 7, -86, 11, -94, 16, -105, 20, -110, 24, -114, 30, -118, 34, -124, 40, -124, 48, -131, 55, -140, 60, -150, 60, -158, 57, -165, 61],
    samerica: [-78, 9, -72, 12, -62, 10, -52, 5, -50, 0, -44, -3, -35, -6, -37, -12, -39, -18, -42, -23, -48, -26, -54, -34, -58, -38, -63, -41, -66, -46, -69, -52, -73, -53, -75, -47, -73, -38, -71, -30, -70, -18, -76, -14, -81, -6, -80, 0, -77, 4],
    africa: [-6, 35, 10, 37, 11, 34, 20, 31, 32, 31, 35, 28, 37, 21, 43, 12, 51, 12, 48, 5, 41, -2, 39, -8, 41, -15, 35, -20, 33, -26, 28, -33, 20, -35, 17, -30, 12, -18, 13, -9, 9, -1, 9, 4, 4, 6, -4, 5, -8, 4, -13, 8, -17, 14, -16, 21, -10, 30],
    europe: [-9, 37, -9, 43, -1, 44, -4, 48, 2, 51, 8, 54, 9, 57, 13, 55, 20, 55, 24, 59, 30, 60, 24, 60, 22, 63, 25, 66, 18, 61, 17, 57, 12, 56, 6, 58, 6, 62, 14, 68, 26, 71, 40, 67, 45, 68, 60, 69, 60, 50, 50, 46, 48, 42, 40, 43, 37, 46, 31, 46, 28, 41, 23, 37, 20, 40, 13, 45, 18, 40, 16, 38, 10, 44, 3, 43, 0, 39, -5, 36],
    nasia: [60, 69, 70, 73, 90, 75, 105, 77, 130, 72, 160, 70, 179, 68, 178, 63, 163, 60, 160, 53, 156, 57, 155, 60, 140, 58, 136, 54, 141, 50, 135, 46, 120, 48, 100, 48, 80, 48, 60, 50],
    sasia: [60, 50, 80, 48, 100, 48, 120, 48, 135, 46, 130, 42, 127, 37, 122, 39, 120, 35, 121, 29, 114, 22, 108, 20, 108, 12, 103, 10, 103, 2, 99, 8, 97, 17, 90, 22, 85, 19, 80, 13, 77, 8, 73, 17, 70, 21, 62, 25, 56, 27, 50, 30, 56, 24, 59, 22, 52, 16, 44, 13, 39, 21, 35, 28, 35, 36, 27, 37, 28, 41, 41, 42, 48, 42, 50, 46],
    australia: [114, -22, 122, -18, 130, -12, 136, -12, 140, -17, 142, -11, 146, -19, 153, -26, 150, -37, 145, -39, 138, -35, 131, -31, 118, -35, 115, -33],
    greenland: [-73, 78, -60, 82, -30, 83, -20, 75, -25, 70, -42, 60, -52, 65, -55, 71],
    britain: [-6, 50, 1, 51, 0, 54, -3, 58, -6, 57], madagascar: [44, -16, 50, -15, 47, -25, 44, -24], japan: [130, 32, 137, 34, 141, 36, 145, 44, 140, 43, 138, 37],
    borneo: [109, 1, 114, 5, 118, 5, 116, -3, 110, -3], sumatra: [95, 5, 104, -2, 106, -6, 102, -5], newguinea: [131, -1, 141, -3, 150, -10, 143, -9, 138, -8], zealand: [167, -46, 173, -42, 175, -36, 178, -38, 172, -45]
  };
  // which continent each mission owns, where its strips meet, and where the chopper hovers over each strip
  var OWN = [
    { shape: 'samerica', land: 'SOUTH AMERICA', first: function (x, y) { return y > -17; }, at: [[-60, -5], [-62, -29]] },
    { shape: 'namerica', land: 'NORTH AMERICA', first: function (x) { return x > -100; }, at: [[-86, 40], [-115, 54]] },
    { shape: 'nasia', land: 'SIBERIA', first: function (x) { return x > 110; }, at: [[134, 63], [84, 60]] },
    { shape: 'europe', land: 'EUROPE', first: function (x) { return x > 27; }, at: [[44, 56], [10, 49]] },
    { shape: 'australia', land: 'AUSTRALIA', first: function (x) { return x < 133; }, at: [[123, -26], [143, -27]] }
  ];
  var THEME = { jungle: [64, 170, 72], factory: [150, 158, 178], ice: [206, 234, 255], sewer: [172, 150, 62], volcano: [226, 98, 48] };

  var STRIPS = RR.STRIPS = [];
  RR.MISSIONS.forEach(function (m, mi) {
    m.zones.forEach(function (z, zi) { STRIPS.push({ mi: mi, zi: zi, theme: m.theme, land: OWN[mi].land, lon: OWN[mi].at[zi][0], lat: OWN[mi].at[zi][1] }); });
  });
  // strips are freed in order, so one number tells everything: how many are free
  RR.stripsDone = function (prog) { for (var i = 0; i < STRIPS.length; i++) if (STRIPS[i].mi > prog.done || (STRIPS[i].mi === prog.done && STRIPS[i].zi >= prog.part)) return i; return STRIPS.length; };
  RR.stripIndex = function (mi, zi) { for (var i = 0; i < STRIPS.length; i++) if (STRIPS[i].mi === mi && STRIPS[i].zi === zi) return i; return 0; };

  // ------------------------------------------------------------------ the map texture (one cell per degree)
  var MAP = null, EDGE = null, CLOUD = null;
  function noise(x, y, s) {   // smooth value noise that wraps around in longitude
    var n = Math.round(TW / s), gx = x / s, gy = y / s, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    function h(a, b) { var v = Math.sin(((a % n) + n) % n * 127.1 + b * 311.7 + s * 7.3) * 43758.5453; return v - Math.floor(v); }
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return (h(x0, y0) * (1 - fx) + h(x0 + 1, y0) * fx) * (1 - fy) + (h(x0, y0 + 1) * (1 - fx) + h(x0 + 1, y0 + 1) * fx) * fy;
  }
  function inside(P, x, y) {
    var i, j, n = P.length, c = false;
    for (i = 0, j = n - 2; i < n; j = i, i += 2) if ((P[i + 1] > y) !== (P[j + 1] > y) && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c;
    return c;
  }
  function build() {
    var x, y, lon, lat, a, b, k, v, name, P, i, j, o, box = {}, B, yy, xx;
    MAP = new Uint8Array(TW * TH); EDGE = new Uint8Array(TW * TH); CLOUD = new Uint8Array(TW * TH);
    for (name in SHAPES) { P = SHAPES[name]; B = [999, -999, 999, -999]; for (i = 0; i < P.length; i += 2) { B[0] = Math.min(B[0], P[i]); B[1] = Math.max(B[1], P[i]); B[2] = Math.min(B[2], P[i + 1]); B[3] = Math.max(B[3], P[i + 1]); } box[name] = B; }
    for (y = 0; y < TH; y++) for (x = 0; x < TW; x++) {
      lon = x - 180 + 0.5; lat = 90 - y - 0.5; k = y * TW + x;
      a = lon + (noise(x, y, 5) - 0.5) * 4; b = lat + (noise(x + 90, y + 40, 5) - 0.5) * 3; v = OCEAN;
      for (name in SHAPES) {
        B = box[name]; if (a < B[0] || a > B[1] || b < B[2] || b > B[3] || !inside(SHAPES[name], a, b)) continue;
        v = name === 'greenland' ? ICE : LAND;
        for (i = 0; i < OWN.length; i++) if (OWN[i].shape === name) { j = OWN[i].first(a, b) ? 0 : 1; v = STRIP + RR.stripIndex(i, j); }
        if (v >= STRIP) break;
      }
      if (lat < -72 + noise(x, 3, 12) * 8 || lat > 85) v = ICE;
      MAP[k] = v;
      if (v === OCEAN && noise(x, y * 1.6, 15) * 0.65 + noise(x, y * 1.6, 5) * 0.35 > 0.66) CLOUD[k] = 1;
    }
    for (y = 1; y < TH - 1; y++) for (x = 0; x < TW; x++) {
      k = y * TW + x; v = MAP[k]; o = 0;
      for (i = 0; i < 4; i++) { xx = (x + [1, -1, 0, 0][i] + TW) % TW; yy = y + [0, 0, 1, -1][i]; if (MAP[yy * TW + xx] !== v) o = 1; }
      EDGE[k] = o;
    }
  }
  RR.globeAt = function (lon, lat) {   // what lies under a point: -2 ocean, -1 other land, else the strip number
    if (!MAP) build();
    var x = ((Math.floor(lon + 180) % TW) + TW) % TW, y = RR.clamp(Math.floor(90 - lat), 0, TH - 1), v = MAP[y * TW + x];
    return v >= STRIP ? v - STRIP : (v === OCEAN ? -2 : -1);
  };
  function wrap(d) { return ((d + 540) % 360 + 360) % 360 - 180; }
  function dist(lo1, la1, lo2, la2) {
    var c = Math.sin(la1 * D2R) * Math.sin(la2 * D2R) + Math.cos(la1 * D2R) * Math.cos(la2 * D2R) * Math.cos((lo1 - lo2) * D2R);
    return Math.acos(RR.clamp(c, -1, 1)) / D2R;
  }
  RR.globeDist = dist;

  // ------------------------------------------------------------------ flying
  RR.globeNew = function (i) { var s = STRIPS[i]; return { lon: s.lon, lat: s.lat, vx: 0, vy: 0, dir: 1, tilt: 0, sel: i, auto: -1 }; };
  // mx, my: the stick (my down = south). open = how many strips may be played. Idle choppers settle over the nearest open strip.
  RR.globeStep = function (g, mx, my, open) {
    var i, s, d, best = -1, bd = 999, dx, dy, len, v, cosl = Math.max(0.42, Math.cos(g.lat * D2R)), fly = Math.abs(mx) > 0.15 || Math.abs(my) > 0.15;
    if (fly) {
      g.auto = -1; len = Math.max(1, Math.sqrt(mx * mx + my * my));
      g.vx += (mx / len * 1.25 - g.vx) * 0.12; g.vy += (-my / len * 1.25 - g.vy) * 0.12;
    } else {
      for (i = 0; i < STRIPS.length; i++) { if (i >= open && i !== g.auto) continue; d = dist(g.lon, g.lat, STRIPS[i].lon, STRIPS[i].lat); if (d < bd) { bd = d; best = i; } }
      if (g.auto >= 0) { best = g.auto; bd = dist(g.lon, g.lat, STRIPS[best].lon, STRIPS[best].lat); }
      if (best >= 0 && (g.auto >= 0 || bd < 18)) {
        s = STRIPS[best]; dx = wrap(s.lon - g.lon) * cosl; dy = s.lat - g.lat; len = Math.sqrt(dx * dx + dy * dy) || 1;
        v = Math.min(g.auto >= 0 ? 2.1 : 0.7, len * 0.09);
        g.vx += (dx / len * v - g.vx) * 0.2; g.vy += (dy / len * v - g.vy) * 0.2;
        if (g.auto >= 0 && len < 1) g.auto = -1;
      } else { g.vx *= 0.9; g.vy *= 0.9; }
    }
    g.lon = wrap(g.lon + g.vx / cosl); g.lat = RR.clamp(g.lat + g.vy, -64, 72);
    if (Math.abs(g.vx) > 0.12) g.dir = g.vx > 0 ? 1 : -1;
    g.tilt += (RR.clamp(Math.abs(g.vx) * 0.2, 0, 0.26) * g.dir - g.tilt) * 0.15;
    // the strip below (or the closest one, when the chopper is just off the coast)
    i = RR.globeAt(g.lon, g.lat);
    if (i < 0) { bd = 12; for (d = 0; d < STRIPS.length; d++) { v = dist(g.lon, g.lat, STRIPS[d].lon, STRIPS[d].lat); if (v < bd) { bd = v; i = d; } } }
    g.sel = i < 0 ? -1 : i;
  };
  // the next strip for the X button: the one to free first, then round all the open ones
  RR.globeNext = function (g, open) {
    var from = g.auto >= 0 ? g.auto : g.sel;
    if (from < 0 || from >= open) return open - 1;
    return (from + 1) % open;
  };

  // ------------------------------------------------------------------ drawing
  var N = 152, cell = null, cv = null, cx2, img;
  function setup() {
    var x, y, u, v, r2, k, sh;
    cv = document.createElement('canvas'); cv.width = cv.height = N; cx2 = cv.getContext('2d'); img = cx2.createImageData(N, N);
    cell = new Float32Array(N * N * 4);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      u = (x + 0.5 - N / 2) / (N / 2); v = (N / 2 - y - 0.5) / (N / 2); r2 = u * u + v * v; k = (y * N + x) * 4;
      if (r2 >= 1) { cell[k + 2] = -1; continue; }
      cell[k] = u; cell[k + 1] = v; cell[k + 2] = Math.sqrt(1 - r2);
      sh = u * -0.42 + v * 0.48 + cell[k + 2] * 0.77;          // light from the upper left, in a few flat steps
      cell[k + 3] = 0.42 + Math.round(RR.clamp(sh, 0, 1) * 6) / 6 * 0.66;
    }
  }
  // screen position of a point on a globe of radius R that is turned to (g.lon, g.lat); z > 0 = on our side
  RR.globeProject = function (g, lon, lat, R) {
    var a = (lon - g.lon) * D2R, b = lat * D2R, c = Math.cos(g.lat * D2R), s = Math.sin(g.lat * D2R), x = Math.cos(b) * Math.sin(a), zz = Math.cos(b) * Math.cos(a), yy = Math.sin(b);
    return { x: x * R, y: -(yy * c - zz * s) * R, z: zz * c + yy * s };
  };
  // o: { t, done, open, lib: {from, t}, sel }
  RR.drawGlobe = function (ctx, g, cx, cy, R, o) {
    var i, k, n = N * N, px, x, y, z, yy, zz, lat, lon, tx, ty, m, v, e, sh, r, gr, b, c = Math.cos(g.lat * D2R), s = Math.sin(g.lat * D2R), T = [], st, q, pulse = 0.5 + 0.5 * Math.sin(o.t * 0.1), cl = Math.floor(o.t * 0.06), p, d, lib = o.lib;
    if (!MAP) build();
    if (!cell) setup();
    px = img.data;
    for (i = 0; i < STRIPS.length; i++) T.push(THEME[STRIPS[i].theme]);
    if (RR.settings && RR.settings.perfMode && (o.t & 1)) n = 0;   // performance mode: repaint the planet every other frame
    for (i = 0; i < n; i++) {
      k = i * 4; z = cell[k + 2];
      if (z < 0) { px[k + 3] = 0; continue; }
      x = cell[k]; y = cell[k + 1]; sh = cell[k + 3];
      yy = y * c + z * s; zz = z * c - y * s;
      lat = Math.asin(yy > 1 ? 1 : yy < -1 ? -1 : yy) / D2R; lon = g.lon + Math.atan2(x, zz) / D2R;
      tx = Math.floor(lon + 180) % TW; if (tx < 0) tx += TW; ty = Math.floor(90 - lat); if (ty < 0) ty = 0; else if (ty >= TH) ty = TH - 1;
      m = ty * TW + tx; v = MAP[m]; e = EDGE[m];
      if (v === OCEAN) {
        if (CLOUD[ty * TW + (tx + cl) % TW]) { r = 150; gr = 190; b = 222; } else if (e) { r = 60; gr = 140; b = 186; } else { r = 24; gr = 82; b = 138; }
      } else if (v === LAND) { r = 62; gr = 128; b = 74; if (e) { r = 44; gr = 98; b = 58; } }
      else if (v === ICE) { r = 214; gr = 232; b = 244; }
      else {
        st = v - STRIP; q = st < o.done;
        if (lib && st >= lib.from && st < o.done) { d = dist(lon, lat, STRIPS[st].lon, STRIPS[st].lat); q = d < (lib.t - 20) * 0.8; if (Math.abs(d - (lib.t - 20) * 0.8) < 3) { r = gr = b = 255; } else r = -1; } else r = -1;
        if (r < 0) {
          if (q) { r = 92; gr = 214; b = 76; if (((tx + ty) >> 1) % 5 === 0) { r = 72; gr = 188; b = 62; } if (e) { r = 224; gr = 255; b = 190; } }
          else if (st < o.open) { p = T[st]; d = pulse * 0.45; r = p[0] * (1 - d) + 255 * d; gr = p[1] * (1 - d) + 214 * d; b = p[2] * (1 - d) + 74 * d; if (e) { r = 255; gr = 214; b = 74; } }
          else { r = 92; gr = 44; b = 56; if ((tx + ty) % 6 < 2) { r = 58; gr = 30; b = 44; } if (e) { r = 24; gr = 14; b = 26; } }   // held by the toads: dark red hatching
          if (st === o.sel && e) { r = gr = b = 255; }
        }
      }
      px[k] = r * sh; px[k + 1] = gr * sh; px[k + 2] = b * sh; px[k + 3] = 255;
    }
    if (n) cx2.putImageData(img, 0, 0);
    // a thin blue air glow, then the planet
    ctx.globalAlpha = 0.16; RR.disc(ctx, cx, cy, Math.round(R + 7), '#6ac8ff'); ctx.globalAlpha = 0.3; RR.disc(ctx, cx, cy, Math.round(R + 3), '#8fd8ff'); ctx.globalAlpha = 1;
    i = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(cx - R), Math.round(cy - R), Math.round(R * 2), Math.round(R * 2));
    ctx.imageSmoothingEnabled = i;
    // flags on the free strips, a bouncing marker on the one to play, locks on the rest
    for (i = 0; i < STRIPS.length; i++) {
      p = RR.globeProject(g, STRIPS[i].lon, STRIPS[i].lat, R); if (p.z < 0.12) continue;
      x = Math.round(cx + p.x); y = Math.round(cy + p.y);
      if (i < o.done && !(lib && i >= lib.from && lib.t < 60)) {
        ctx.fillStyle = '#141a24'; ctx.fillRect(x - 1, y - 18, 3, 19); ctx.fillRect(x + 1, y - 19, 14, 10); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 17, 1, 17);
        ctx.fillStyle = '#7dff4a'; k = Math.floor(o.t / 10 + i) % 2; ctx.fillRect(x + 2, y - 18 + k, 12, 8 - k); ctx.fillStyle = '#2a7a2c'; ctx.fillRect(x + 6, y - 16, 4, 4);
      } else if (i < o.open) {
        k = Math.round(Math.abs(Math.sin(o.t * 0.09)) * 6); ctx.fillStyle = '#141a24'; ctx.fillRect(x - 6, y - 19 - k, 13, 9); ctx.fillRect(x - 3, y - 11 - k, 7, 6);
        ctx.fillStyle = '#ffd24a'; ctx.fillRect(x - 5, y - 18 - k, 11, 4); ctx.fillRect(x - 3, y - 14 - k, 7, 3); ctx.fillRect(x - 1, y - 11 - k, 3, 4);
      } else {
        ctx.fillStyle = '#141a24'; ctx.fillRect(x - 5, y - 5, 11, 9); ctx.fillRect(x - 4, y - 10, 9, 6); ctx.fillStyle = '#c0c8d8'; ctx.fillRect(x - 4, y - 4, 9, 7); ctx.fillRect(x - 3, y - 9, 2, 5); ctx.fillRect(x + 2, y - 9, 2, 5); ctx.fillRect(x - 2, y - 9, 5, 1);
        ctx.fillStyle = '#141a24'; ctx.fillRect(x, y - 2, 1, 3);
      }
    }
    // the next strip is round the back: an arrow on the rim shows which way to fly
    if (o.target >= 0) {
      p = RR.globeProject(g, STRIPS[o.target].lon, STRIPS[o.target].lat, 1);
      if (p.z < 0.12) {
        d = Math.sqrt(p.x * p.x + p.y * p.y) || 1; k = R + 12 + Math.sin(o.t * 0.15) * 3;
        ctx.save(); ctx.translate(cx + p.x / d * k, RR.clamp(cy + p.y / d * k, 26, 252)); ctx.rotate(Math.atan2(p.y, p.x));
        ctx.fillStyle = '#141a24'; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.fill();
        ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.fill(); ctx.restore();
      }
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/art.js ---- */
/* RIBBIT RUMBLE - original procedural pixel art: bitmap font, frogs, hats, weapons, themes */
(function (root) {
  'use strict';
  var RR = root.RR, OL = '#141a24';

  // ------------------------------------------------------------------ 5px bitmap font
  var G = {
    'A': '.###.|#...#|#####|#...#|#...#', 'B': '####.|#...#|####.|#...#|####.', 'C': '.####|#....|#....|#....|.####',
    'D': '####.|#...#|#...#|#...#|####.', 'E': '#####|#....|####.|#....|#####', 'F': '#####|#....|####.|#....|#....',
    'G': '.####|#....|#..##|#...#|.####', 'H': '#...#|#...#|#####|#...#|#...#', 'I': '###|.#.|.#.|.#.|###',
    'J': '..###|...#.|...#.|#..#.|.##..', 'K': '#..#|#.#.|##..|#.#.|#..#', 'L': '#...|#...|#...|#...|####',
    'M': '#...#|##.##|#.#.#|#...#|#...#', 'N': '#...#|##..#|#.#.#|#..##|#...#', 'O': '.###.|#...#|#...#|#...#|.###.',
    'P': '####.|#...#|####.|#....|#....', 'Q': '.###.|#...#|#.#.#|#..#.|.##.#', 'R': '####.|#...#|####.|#..#.|#...#',
    'S': '.####|#....|.###.|....#|####.', 'T': '#####|..#..|..#..|..#..|..#..', 'U': '#...#|#...#|#...#|#...#|.###.',
    'V': '#...#|#...#|#...#|.#.#.|..#..', 'W': '#...#|#...#|#.#.#|##.##|#...#', 'X': '#...#|.#.#.|..#..|.#.#.|#...#',
    'Y': '#...#|.#.#.|..#..|..#..|..#..', 'Z': '#####|...#.|..#..|.#...|#####',
    '0': '.###.|#..##|#.#.#|##..#|.###.', '1': '.#.|##.|.#.|.#.|###', '2': '####.|....#|.###.|#....|#####',
    '3': '####.|....#|.###.|....#|####.', '4': '#..#.|#..#.|#####|...#.|...#.', '5': '#####|#....|####.|....#|####.',
    '6': '.###.|#....|####.|#...#|.###.', '7': '#####|....#|...#.|..#..|..#..', '8': '.###.|#...#|.###.|#...#|.###.',
    '9': '.###.|#...#|.####|....#|.###.', ' ': '...|...|...|...|...', '.': '.|.|.|.|#', ',': '..|..|..|.#|#.',
    '!': '#|#|#|.|#', '?': '###.|...#|.##.|....|.#..', ':': '.|#|.|#|.', '-': '...|...|###|...|...', '+': '...|.#.|###|.#.|...',
    '/': '..#|..#|.#.|#..|#..', '%': '#..#|...#|.##.|#...|#..#', '\'': '#|#|.|.|.', '(': '.#|#.|#.|#.|.#', ')': '#.|.#|.#|.#|#.',
    '<': '..#|.#.|#..|.#.|..#', '>': '#..|.#.|..#|.#.|#..', '=': '...|###|...|###|...', '_': '....|....|....|....|####',
    '^': '..#..|.###.|#####|.....|.....', '*': '.#.|###|###|.#.|...', '#': '.#.#.|#####|.#.#.|#####|.#.#.', '&': '.#..|#.#.|.#..|#.#.|.#.#',
    '"': '#.#|#.#|...|...|...', ';': '.|#|.|#|#', '[': '##|#.|#.|#.|##', ']': '##|.#|.#|.#|##'
  };
  var glyphs = {}, atlasX = {}, atlasW = 0, atlases = {};
  (function () {
    var ch, rows, x = 0;
    for (ch in G) { rows = G[ch].split('|'); glyphs[ch] = { rows: rows, w: rows[0].length }; atlasX[ch] = x; x += rows[0].length + 1; }
    atlasW = x;
  })();
  function getAtlas(color, scale) {
    var key = color + '|' + scale, c = atlases[key], ctx, ch, g, r, i, run;
    if (c) return c;
    c = document.createElement('canvas'); c.width = atlasW * scale; c.height = 5 * scale;
    ctx = c.getContext('2d'); ctx.fillStyle = color;
    for (ch in glyphs) {
      g = glyphs[ch];
      for (r = 0; r < 5; r++) for (i = 0; i < g.w; i++) {
        if (g.rows[r].charAt(i) !== '#') continue;
        run = 1; while (i + run < g.w && g.rows[r].charAt(i + run) === '#') run++;
        ctx.fillRect((atlasX[ch] + i) * scale, r * scale, run * scale, scale); i += run - 1;
      }
    }
    atlases[key] = c;
    return c;
  }
  RR.textWidth = function (str, scale) {
    var w = 0, i, g; str = String(str).toUpperCase(); scale = scale || 1;
    for (i = 0; i < str.length; i++) { g = glyphs[str.charAt(i)] || glyphs['?']; w += g.w + 1; }
    return Math.max(0, w - 1) * scale;
  };
  // align: 0 left, 0.5 center, 1 right. shadow: color string or falsy
  RR.text = function (ctx, str, x, y, scale, color, align, shadow) {
    var i, g, ch, a, cx;
    str = String(str).toUpperCase(); scale = scale || 1;
    x = Math.round(x - RR.textWidth(str, scale) * (align || 0)); y = Math.round(y);
    if (shadow) RR.text(ctx, str, x + scale, y + scale, scale, shadow, 0, null);
    a = getAtlas(color || '#ffffff', scale); cx = x;
    for (i = 0; i < str.length; i++) {
      ch = str.charAt(i); g = glyphs[ch]; if (!g) { ch = '?'; g = glyphs[ch]; }
      if (ch !== ' ') ctx.drawImage(a, atlasX[ch] * scale, 0, g.w * scale, 5 * scale, cx, y, g.w * scale, 5 * scale);
      cx += (g.w + 1) * scale;
    }
  };

  // ------------------------------------------------------------------ primitives
  function rects(ctx, list, outline) {
    var i, r;
    if (outline) { ctx.fillStyle = OL; for (i = 0; i < list.length; i++) { r = list[i]; ctx.fillRect(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2); } }
    for (i = 0; i < list.length; i++) { r = list[i]; ctx.fillStyle = r[4]; ctx.fillRect(r[0], r[1], r[2], r[3]); }
  }
  RR.drawRects = rects;
  RR.disc = function (ctx, cx, cy, r, color) {
    var dy, w; ctx.fillStyle = color;
    for (dy = -r; dy <= r; dy++) { w = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5); ctx.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2, 1); }
  };

  // ------------------------------------------------------------------ hats (anchor: top-centre of the eyes)
  var HATS = [
    null,
    [[-7, -1, 14, 2, '#8a5a2a'], [-4, -5, 8, 4, '#a8703a'], [-4, -2, 8, 1, '#5a2a1a'], [-3, -5, 2, 1, '#c88a4a']],
    [[-4, -2, 8, 2, '#ffd24a'], [-4, -5, 2, 3, '#ffd24a'], [-1, -5, 2, 3, '#ffd24a'], [2, -5, 2, 3, '#ffd24a'], [-1, -2, 2, 1, '#ff4060'], [-4, -1, 8, 1, '#c8961a']],
    [[-8, 7, 16, 2, '#d0d8e8'], [-8, -5, 16, 12, 'rgba(150,215,255,0.33)'], [-8, -5, 16, 1, '#e8f4ff'], [-8, -5, 1, 12, '#e8f4ff'], [7, -5, 1, 12, '#e8f4ff'], [-6, -3, 2, 3, 'rgba(255,255,255,0.75)'], [0, -8, 1, 3, '#d0d8e8'], [-1, -9, 3, 1, '#ff4040']],
    [[-7, -1, 14, 2, '#1c1c26'], [-5, -4, 10, 3, '#1c1c26'], [-3, -6, 6, 2, '#1c1c26'], [-1, -4, 2, 2, '#f4f4f4'], [-5, -1, 10, 1, '#c8961a']],
    [[-6, -1, 12, 2, '#5a3ac8'], [-4, -4, 8, 3, '#6a48e0'], [-3, -7, 5, 3, '#6a48e0'], [-1, -10, 3, 3, '#6a48e0'], [1, -12, 2, 2, '#6a48e0'], [-2, -5, 1, 1, '#ffe14a'], [1, -8, 1, 1, '#ffe14a'], [-4, -1, 8, 1, '#ffd24a']],
    [[-4, 1, 11, 3, '#101018'], [-3, 1, 2, 1, '#6ac8ff'], [3, 1, 2, 1, '#6ac8ff'], [-6, 1, 2, 1, '#101018']],
    [[-5, -3, 10, 4, '#9aa3b5'], [-5, 0, 10, 1, '#6a7285'], [-1, -3, 2, 4, '#c8d0e0'], [-7, -5, 2, 4, '#f1ead0'], [5, -5, 2, 4, '#f1ead0'], [-8, -7, 1, 2, '#f1ead0'], [7, -7, 1, 2, '#f1ead0']],
    [[-4, -2, 8, 3, '#f4f4f4'], [-5, -7, 10, 5, '#ffffff'], [-3, -8, 6, 1, '#ffffff'], [-5, -3, 10, 1, '#d0d0dc'], [-2, -6, 1, 3, '#e4e4ec'], [2, -6, 1, 3, '#e4e4ec']],
    // unlockable hats
    [[-6, -1, 12, 2, '#1c1c26'], [-4, -9, 8, 8, '#1c1c26'], [-4, -3, 8, 1, '#c03040'], [-3, -8, 1, 4, '#3a3a4a']],
    [[-5, -3, 10, 3, '#ff4f7b'], [-4, -4, 8, 1, '#ffc830'], [0, -6, 1, 2, '#8088a0'], [-4, -7, 4, 1, '#3fb4ff'], [1, -7, 4, 1, '#5fd23c']],
    [[-7, -2, 14, 2, '#2f9a4a'], [-6, -3, 12, 1, '#5fd23c'], [-2, -5, 3, 2, '#ff8ab0'], [-1, -6, 1, 1, '#ffe14a']],
    [[1, -7, 1, 5, '#2f9a4a'], [2, -5, 2, 1, '#5fd23c'], [-2, -10, 7, 3, '#ff4f7b'], [-1, -11, 5, 1, '#ff4f7b'], [-1, -7, 5, 1, '#ff4f7b'], [0, -10, 3, 3, '#ffe14a']],
    [[-6, -1, 13, 2, '#ff3030'], [-6, -1, 13, 1, '#ff8080'], [-9, -1, 3, 1, '#ff3030'], [-10, 0, 2, 3, '#ff3030']],
    [[-7, -3, 15, 3, '#e02a2a'], [-5, -6, 11, 3, '#e02a2a'], [-3, -7, 7, 1, '#e02a2a'], [-4, -5, 2, 2, '#ffffff'], [2, -6, 2, 2, '#ffffff'], [-6, -2, 2, 1, '#ffffff'], [4, -3, 2, 2, '#ffffff']],
    [[-5, -9, 11, 1, '#ffe14a'], [-6, -8, 1, 1, '#ffe14a'], [6, -8, 1, 1, '#ffe14a'], [-5, -7, 11, 1, '#ffe14a'], [-4, -8, 9, 1, '#fff6a8']],
    [[-4, -2, 9, 2, '#a86bff'], [-3, -4, 7, 2, '#3fb4ff'], [-2, -6, 5, 2, '#a86bff'], [-1, -8, 3, 2, '#3fb4ff'], [0, -10, 1, 2, '#a86bff'], [-1, -12, 3, 2, '#ffe14a']]
  ];

  // ------------------------------------------------------------------ frog
  // o: { dir, color, skin, hat, pose:'idle|run|jump|fall|crouch|slide|dead|stun', t, croak (0..1), rot, aimUp, item, swing (0..1), fire, tongue:{dx,dy} }
  RR.drawFrog = function (ctx, cx, feetY, o) {
    var c = o.pal || RR.COLORS[o.color % RR.COLORS.length], t = o.t || 0, pose = o.pose || 'idle';
    var bw = 12, bh = 9, lift = 0, legA = 0, legB = 0, top, eyeY, blink, sac, i, ang, d, ph, look = 0, sq, st;
    sac = o.croak || 0;
    var air = pose === 'jump' || pose === 'fall' || pose === 'glide', kick = pose === 'glide' ? ((Math.floor(t / 3) % 2) ? 1 : -1) : 0;
    if (pose === 'crouch' || pose === 'slide') { bw = 14; bh = 6; }
    else if (pose === 'jump') { bw = 11; bh = 10; lift = 1; }
    else if (pose === 'fall') { bw = 12; bh = 9; lift = 1; }
    else if (pose === 'glide') { bw = 13; bh = 8; lift = 1; }
    else if (pose === 'land') { bw = 14; bh = 7; }
    else if (pose === 'run') {
      // four-frame hop-run: push off, stretch, tuck, land
      ph = Math.floor(t / 4) % 4;
      legA = [2, 1, -1, 0][ph]; legB = [-1, 0, 2, 1][ph]; lift = [0, 1, 1, 0][ph];
      if (ph === 1) { bw = 11; bh = 10; } else if (ph === 3) { bw = 13; bh = 8; }
    } else if (pose === 'idle') {
      // slow breathing, and every few seconds a glance behind
      if ((t % 90) < 45) { bw = 12; bh = 9; } else { bw = 13; bh = 8; }
      ph = Math.floor(t / 150) % 5; look = ph === 2 ? -1 : (ph === 4 ? 1 : 0);
    }
    // squash (landing) / stretch (take-off) from the frog's animation timers, in whole pixels so the art stays crisp
    sq = Math.round((o.squash || 0) * 4); st = Math.round((o.stretch || 0) * 3);
    if (sq) { bw += sq; bh = Math.max(5, bh - Math.ceil(sq * 0.75)); lift = 0; }
    else if (st) { bw = Math.max(9, bw - st); bh += st; }
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(feetY));
    if (o.pop) { ctx.translate(0, -1); ctx.scale(o.pop, o.pop); }
    if (o.rot) { ctx.translate(0, -6); ctx.rotate(o.rot); ctx.translate(0, 6); }
    // double-jump front flip, turning the way the frog travels (clockwise = forward when moving right)
    if (o.flip) { ctx.translate(0, -8); ctx.rotate((1 - o.flip) * Math.PI * 2 * (o.flipDir || (o.dir < 0 ? -1 : 1))); ctx.translate(0, 8); }
    ctx.scale(o.dir < 0 ? -1 : 1, 1);
    if (pose === 'slide') { ctx.translate(0, -1); ctx.rotate(-0.22); }
    if (o.skid) { ctx.translate(1, 0); ctx.rotate(0.16); }
    var hw = Math.floor(bw / 2);
    if (sac > 0.4) lift += 1;
    top = -2 - bh - lift; eyeY = top - 3;
    // tongue (grab animation), drawn behind the body
    if (o.tongue) { ctx.fillStyle = '#ff6a8a'; d = o.tongue; ctx.fillRect(5, top + 4, Math.max(2, Math.abs(d.dx) - 4), 2); ctx.fillRect(4 + Math.max(2, Math.abs(d.dx) - 4), top + 3, 3, 4); }
    // outline pass
    ctx.fillStyle = OL;
    ctx.fillRect(-hw, top - 1, bw, bh + 2); ctx.fillRect(-hw - 1, top, bw + 2, bh);
    ctx.fillRect(-5, eyeY - 1, 5, 6); ctx.fillRect(1, eyeY - 1, 6, 6);
    if (pose === 'glide') { ctx.fillRect(-9, -3 - lift + kick, 5, 4); ctx.fillRect(4, -3 - lift - kick, 5, 4); ctx.fillRect(-hw - 3, top + 1 - kick * 2, 4, 3); ctx.fillRect(hw - 1, top + 1 + kick * 2, 4, 3); }
    else if (air) { ctx.fillRect(-7, -3 - lift, 5, 5); ctx.fillRect(0, -3 - lift, 5, 5); }
    else { ctx.fillRect(-8 + legA, -3, 7, 4); ctx.fillRect(0 + legB, -3, 8, 4); }
    // legs / feet
    ctx.fillStyle = c.dark;
    if (pose === 'glide') { ctx.fillRect(-8, -2 - lift + kick, 3, 2); ctx.fillRect(5, -2 - lift - kick, 3, 2); ctx.fillRect(-hw - 2, top + 2 - kick * 2, 2, 1); ctx.fillRect(hw, top + 2 + kick * 2, 2, 1); }
    else if (air) { ctx.fillRect(-6, -2 - lift, 3, 3); ctx.fillRect(1, -2 - lift, 3, 3); ctx.fillStyle = c.body; ctx.fillRect(-6, 0 - lift, 3, 1); ctx.fillRect(1, 0 - lift, 3, 1); }
    else { ctx.fillRect(-7 + legA, -2, 5, 2); ctx.fillRect(1 + legB, -2, 6, 2); ctx.fillStyle = c.light; ctx.fillRect(-7 + legA, -1, 2, 1); ctx.fillRect(5 + legB, -1, 2, 1); }
    // body
    ctx.fillStyle = c.body; ctx.fillRect(-hw + 1, top, bw - 2, bh); ctx.fillRect(-hw, top + 1, bw, bh - 2);
    ctx.fillStyle = c.dark; ctx.fillRect(-hw, top + bh - 2, bw, 1); ctx.fillRect(-hw + 1, top + bh - 1, bw - 2, 1);
    ctx.fillStyle = c.light; ctx.fillRect(-1, top + 5, hw, Math.max(1, bh - 6));
    // skin patterns
    if (o.skin === 1) { ctx.fillStyle = c.dark; ctx.fillRect(-hw + 1, top + 2, 2, 2); ctx.fillRect(-hw + 4, top + 1, 1, 1); ctx.fillRect(-hw + 3, top + 4, 2, 1); ctx.fillRect(-1, top + 1, 1, 1); }
    else if (o.skin === 2) { ctx.fillStyle = OL; ctx.fillRect(-hw + 1, top + 1, 2, 2); ctx.fillRect(-hw + 4, top + 3, 2, 2); ctx.fillRect(-1, top + 1, 2, 1); ctx.fillRect(-hw + 1, top + 5, 1, 1); }
    else if (o.skin === 3) { ctx.fillStyle = c.dark; ctx.fillRect(-hw + 2, top, 1, bh - 2); ctx.fillRect(-hw + 5, top, 1, bh - 3); ctx.fillStyle = '#ffe98a'; ctx.fillRect(hw - 2, top + 3, 1, 1); }
    else { ctx.fillStyle = c.light; ctx.fillRect(-hw + 1, top + 3, 4, 1); }
    // bark vest
    if (o.vest) { ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-hw, top + 2, bw, bh - 3); ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-hw + 1, top + 3, bw - 2, bh - 5); ctx.fillStyle = '#a8763e'; ctx.fillRect(-hw + 1, top + 3, bw - 2, 1); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-1, top + 3, 1, bh - 5); }
    // croak sac
    if (sac > 0) { i = Math.round(2 + sac * 4); ctx.fillStyle = OL; ctx.fillRect(2, top + 4, i + 3, i + 2); ctx.fillStyle = c.light; ctx.fillRect(3, top + 5, i + 1, i); ctx.fillStyle = '#ffffff'; ctx.fillRect(3 + i - 1, top + 5, 1, 1); }
    // eyes
    blink = (pose !== 'dead' && pose !== 'stun' && (t % 170) < 6);
    ctx.fillStyle = c.body; ctx.fillRect(-4, eyeY, 3, 4); ctx.fillRect(2, eyeY, 4, 4);
    if (pose === 'dead' || pose === 'stun') {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, eyeY, 3, 3); ctx.fillRect(2, eyeY, 4, 3);
      ctx.fillStyle = OL; ctx.fillRect(-4, eyeY, 1, 1); ctx.fillRect(-2, eyeY + 2, 1, 1); ctx.fillRect(-3, eyeY + 1, 1, 1); ctx.fillRect(-2, eyeY, 1, 1); ctx.fillRect(-4, eyeY + 2, 1, 1);
      ctx.fillRect(2, eyeY, 1, 1); ctx.fillRect(5, eyeY + 2, 1, 1); ctx.fillRect(3, eyeY + 1, 2, 1); ctx.fillRect(5, eyeY, 1, 1); ctx.fillRect(2, eyeY + 2, 1, 1);
    } else if (blink) { ctx.fillStyle = c.dark; ctx.fillRect(-4, eyeY + 2, 3, 1); ctx.fillRect(2, eyeY + 2, 4, 1); }
    else {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, eyeY, 3, 3); ctx.fillRect(2, eyeY, 4, 3);
      ctx.fillStyle = OL; i = o.aimUp ? 0 : (pose === 'fall' ? 0 : 1);
      if (look < 0) { ctx.fillRect(-4, eyeY + i, 1, 2); ctx.fillRect(2, eyeY + i, 2, 2); } else { ctx.fillRect(-2, eyeY + i, 1, 2); ctx.fillRect(4, eyeY + i, 2, 2); }
    }
    // mouth
    ctx.fillStyle = OL;
    if (sac > 0 || pose === 'dead') { ctx.fillRect(2, top + 4, 4, 2); ctx.fillStyle = '#ff5a7a'; ctx.fillRect(3, top + 5, 2, 1); }
    else ctx.fillRect(1, top + 4, hw - 1, 1);
    if (pose === 'idle' && sac <= 0 && (t % 24) < 12) { ctx.fillStyle = c.light; ctx.fillRect(2, top + 5, 3, 1); }
    // hat (or the shell helmet, which sits on top of everything)
    i = Math.max(-1, Math.round(o.hatY || 0));
    if (o.helmet) { ctx.save(); ctx.translate(1, eyeY - Math.min(i, 1)); rects(ctx, HELMET, true); ctx.restore(); }
    else if (o.hat && hatRects(o.hat)) { ctx.save(); ctx.translate(1, eyeY - i); if (i > 1) ctx.rotate(-0.08 * (i - 1)); rects(ctx, hatRects(o.hat), hatOutline(o.hat)); ctx.restore(); }
    // arm + weapon
    if (o.item) {
      d = o.recoil || 0;
      ctx.save(); ctx.translate(5 - Math.round(d * 3), top + 5 + (pose === 'run' && ph === 1 ? -1 : 0));
      if (o.item.kind === 'melee') { ang = o.swing > 0 ? RR.lerp(-0.7, 2.0, 1 - o.swing) : 0.35 + (pose === 'idle' ? Math.sin(t * 0.07) * 0.06 : 0); ctx.rotate(ang); }
      else if (o.aimUp) ctx.rotate(-Math.PI / 2 + d * 0.3);
      else if (d > 0) ctx.rotate(-d * 0.35);
      rects(ctx, o.item.art, true);
      if (o.flash && o.item.kind !== 'melee') muzzle(ctx, o.item, o.flash);
      ctx.restore();
      ctx.fillStyle = OL; ctx.fillRect(2, top + 4, 5, 4); ctx.fillStyle = c.dark; ctx.fillRect(3, top + 5, 3, 2);
    } else if (o.carrying) { ctx.fillStyle = OL; ctx.fillRect(-5, top - 5, 4, 7); ctx.fillRect(2, top - 5, 4, 7); ctx.fillStyle = c.dark; ctx.fillRect(-4, top - 4, 2, 5); ctx.fillRect(3, top - 4, 2, 5); }
    else if (pose === 'fall') {
      // falling: both arms up, flapping
      i = (Math.floor(t / 4) % 2);
      ctx.fillStyle = OL; ctx.fillRect(-hw - 2, top - 3 + i, 4, 5); ctx.fillRect(hw - 2, top - 3 + (1 - i), 4, 5);
      ctx.fillStyle = c.dark; ctx.fillRect(-hw - 1, top - 2 + i, 2, 3); ctx.fillRect(hw - 1, top - 2 + (1 - i), 2, 3);
    }
    else if (pose === 'jump') { ctx.fillStyle = c.dark; ctx.fillRect(hw - 2, top + 2, 2, 2); }
    else if (o.throwing) { ctx.fillStyle = OL; ctx.fillRect(4, top + 2, 6, 4); ctx.fillStyle = c.dark; ctx.fillRect(5, top + 3, 4, 2); }
    // charred by fire
    if (o.charred) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#20140c'; ctx.fillRect(-hw - 1, eyeY - 1, bw + 2, -eyeY + 2); ctx.globalAlpha = 1; }
    // tangled in a bug net
    if (o.netted) {
      ctx.fillStyle = 'rgba(232,232,208,0.85)';
      for (i = -9; i <= 9; i += 3) { ctx.fillRect(i, eyeY - 3, 1, -eyeY + 3); }
      for (i = eyeY - 3; i <= 0; i += 3) { ctx.fillRect(-9, i, 19, 1); }
    }
    ctx.restore();
  };
  // muzzle flash at the tip of a held gun (f: 1 = just fired .. 0)
  function muzzle(ctx, def, f) {
    var tip = def._tip, i, r, s;
    if (!tip) {
      tip = { x: -99, y0: 99, y1: -99 };
      for (i = 0; i < def.art.length; i++) { r = def.art[i]; if (r[0] + r[2] > tip.x) tip.x = r[0] + r[2]; }
      for (i = 0; i < def.art.length; i++) { r = def.art[i]; if (r[0] + r[2] >= tip.x - 2) { tip.y0 = Math.min(tip.y0, r[1]); tip.y1 = Math.max(tip.y1, r[1] + r[3]); } }
      def._tip = tip;
    }
    s = Math.round(2 + f * 4); r = Math.round((tip.y0 + tip.y1) / 2);
    ctx.fillStyle = '#ff9a2a'; ctx.fillRect(tip.x + 1, r - Math.floor(s / 2), s + 1, s);
    ctx.fillStyle = '#fff6a0'; ctx.fillRect(tip.x + 1, r - 1, s, 2); ctx.fillRect(tip.x + 1 + Math.floor(s / 2), r - Math.floor(s / 2) - 1, 1, s + 2);
  }
  // frog stew in a little iron pot (cx = centre, by = bottom). o: { color, t (ticks), age (ticks since it became stew), tilt }
  RR.drawStew = function (ctx, cx, by, o) {
    var c = o.pal || RR.COLORS[o.color % RR.COLORS.length], t = o.t || 0, k, b, x, y;
    ctx.save(); ctx.translate(Math.round(cx), Math.round(by)); if (o.tilt) ctx.rotate(o.tilt);
    // pop in with a little bounce when the frog has just been cooked
    if (o.age < 10) { k = 0.4 + o.age * 0.075; ctx.scale(k + (o.age > 6 ? 0.1 : 0), k + (o.age > 6 ? 0.1 : 0)); }
    // pot: outline, iron body, shine, handles, feet
    ctx.fillStyle = OL; ctx.fillRect(-9, -12, 18, 3); ctx.fillRect(-8, -10, 16, 10); ctx.fillRect(-11, -9, 4, 4); ctx.fillRect(7, -9, 4, 4); ctx.fillRect(-7, -1, 3, 2); ctx.fillRect(4, -1, 3, 2);
    ctx.fillStyle = '#3a3a48'; ctx.fillRect(-7, -9, 14, 8); ctx.fillStyle = '#4c4c5c'; ctx.fillRect(-8, -11, 16, 1);
    ctx.fillStyle = '#6a6a7e'; ctx.fillRect(-5, -8, 1, 5); ctx.fillRect(-4, -8, 1, 1); ctx.fillStyle = '#26262e'; ctx.fillRect(-7, -3, 14, 2);
    ctx.fillStyle = '#4c4c5c'; ctx.fillRect(-10, -8, 2, 2); ctx.fillRect(8, -8, 2, 2);
    // the stew, in the frog's own colours, bubbling
    ctx.fillStyle = c.dark; ctx.fillRect(-7, -12, 14, 2); ctx.fillStyle = c.body; ctx.fillRect(-6, -12, 3, 1); ctx.fillRect(1, -12, 4, 1);
    ctx.fillStyle = '#ff9a2a'; ctx.fillRect(-2, -12, 2, 1); ctx.fillStyle = '#f4e8c0'; ctx.fillRect(4, -11, 1, 1);
    b = (t % 36); if (b < 24) { x = ((Math.floor(t / 36) * 5) % 10) - 5; k = Math.floor(b / 8); ctx.fillStyle = c.light; ctx.fillRect(x, -13 - k, 1 + k, 1 + k); }
    // what is left of the frog: two eyes bobbing on top and a foot sticking out
    y = -14 + (Math.floor(t / 20) % 2);
    ctx.fillStyle = OL; ctx.fillRect(-5, y - 1, 4, 4); ctx.fillRect(0, y, 4, 4);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, y, 2, 2); ctx.fillRect(1, y + 1, 2, 2);
    ctx.fillStyle = OL; ctx.fillRect(-3, y + 1, 1, 1); ctx.fillRect(1, y + 1, 1, 1);
    k = (Math.floor(t / 45) % 2);
    ctx.fillStyle = OL; ctx.fillRect(5, -17 + k, 3, 6); ctx.fillRect(5, -19 + k, 5, 3);
    ctx.fillStyle = c.body; ctx.fillRect(6, -16 + k, 1, 4); ctx.fillStyle = c.dark; ctx.fillRect(6, -18 + k, 3, 1);
    // steam
    for (k = 0; k < 3; k++) { b = ((t + k * 17) % 50) / 50; ctx.globalAlpha = (1 - b) * 0.55; ctx.fillStyle = '#e8eef8'; ctx.fillRect(Math.round(-4 + k * 4 + Math.sin(t * 0.08 + k * 2) * 2), Math.round(-16 - b * 14), 2, 2); }
    ctx.globalAlpha = 1;
    ctx.restore();
  };
  var HELMET = [[-6, -4, 13, 5, '#7a8a5a'], [-5, -6, 11, 2, '#9aaa6a'], [-7, 0, 15, 2, '#4a5a3a'], [-3, -5, 2, 2, '#c8d89a'], [2, -3, 1, 1, '#4a5a3a'], [-1, -2, 1, 1, '#4a5a3a']];
  function hatRects(h) { return typeof h === 'number' ? HATS[h] : (h && h.rects ? h.rects : null); }
  function hatOutline(h) { return typeof h === 'number' ? (h !== 3 && h !== 6 && h !== 15) : true; }
  RR.HAT_ART = HATS; RR.HELMET_ART = HELMET; RR.hatRects = hatRects;
  RR.drawHatIcon = function (ctx, x, y, hat) { var r = hatRects(hat); if (r) { ctx.save(); ctx.translate(x, y); rects(ctx, r, hatOutline(hat)); ctx.restore(); } };

  // item lying in the world / flying. it: world item
  RR.drawItem = function (ctx, it) {
    var d = it.def;
    if (d.kind === 'hat') { ctx.save(); ctx.translate(Math.round(it.x + it.w / 2), Math.round(it.y + it.h)); if (it.rot) ctx.rotate(it.rot); var r = hatRects(it.hatVal); if (r) rects(ctx, r, hatOutline(it.hatVal)); ctx.restore(); return; }
    ctx.save();
    ctx.translate(Math.round(it.x + it.w / 2), Math.round(it.y + it.h - (d.kind === 'barrel' ? 0 : (d.kind === 'melee' ? 1 : 3))));
    if (d.kind === 'melee' && it.ground) ctx.rotate(Math.PI / 2 * (it.face || 1));
    else if (it.rot) ctx.rotate(it.rot);
    if (d.kind !== 'barrel' && d.kind !== 'melee') ctx.translate(-Math.floor(it.w / 2) + 2, 0);
    rects(ctx, d.art, true);
    ctx.restore();
  };
  RR.drawWeaponIcon = function (ctx, id, x, y) { var d = RR.WEAPONS[id]; ctx.save(); ctx.translate(x, y); rects(ctx, d.art, true); ctx.restore(); };

  // ------------------------------------------------------------------ themes
  RR.THEMES = {
    factory: { sky: ['#2a2433', '#5a4038'], tile: '#6e5d54', hi: '#a08a78', lo: '#3a302c', plat: '#c8a25a', far: '#3a2f3a', brick: 0 },
    rooftops: { sky: ['#10163a', '#4a2f6a'], tile: '#4c5070', hi: '#8086b0', lo: '#2a2c44', plat: '#d0a0ff', far: '#1c2048', brick: 1 },
    sewer: { sky: ['#0f1f1a', '#1f3a2c'], tile: '#4c5c4c', hi: '#7c9274', lo: '#2a352a', plat: '#a8b060', far: '#16281f', brick: 1, liquid: ['#9dff5a', '#2f9a2a'] },
    space: { sky: ['#04050e', '#171238'], tile: '#8a93a8', hi: '#d4dcee', lo: '#4a5266', plat: '#5ad0ff', far: '#0c0c22', brick: 0 },
    jungle: { sky: ['#17382a', '#6a9a50'], tile: '#7c6c4c', hi: '#56c040', lo: '#4a3f2c', plat: '#c09a5a', far: '#245038', brick: 1 },
    ice: { sky: ['#182848', '#5a8ab8'], tile: '#7aa8c8', hi: '#e4f6ff', lo: '#4a7898', plat: '#c8f0ff', far: '#284a78', brick: 0 },
    train: { sky: ['#ff8a4a', '#ffd89a'], tile: '#8a3a2a', hi: '#d0623c', lo: '#4a1f18', plat: '#f0d090', far: '#e0a060', brick: 0 },
    volcano: { sky: ['#160606', '#6a1c0a'], tile: '#4c3c3c', hi: '#80605a', lo: '#2a1c1c', plat: '#c87850', far: '#2c0e0a', brick: 0, liquid: ['#ffc040', '#e8401a'] },
    castle: { sky: ['#24244a', '#5c5c90'], tile: '#787888', hi: '#acacbc', lo: '#484858', plat: '#b08050', far: '#34345c', brick: 1 },
    market: { sky: ['#f0e8d0', '#c0d4e0'], tile: '#b8bcc8', hi: '#f4f6fa', lo: '#787c8c', plat: '#e05a4a', far: '#d8d0b8', brick: 0 },
    lab: { sky: ['#dce6ee', '#a4bccc'], tile: '#c4ced8', hi: '#ffffff', lo: '#7c8c9c', plat: '#40c8a0', far: '#c4d2dc', brick: 0 },
    desert: { sky: ['#58c4f0', '#ffe0a0'], tile: '#d4a45c', hi: '#f4d08c', lo: '#9a6a38', plat: '#b07040', far: '#f0c070', brick: 0 }
  };

  function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177 | 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
  RR.hash2 = hash;

  // static background for an arena (sky gradient + theme decoration)
  RR.paintBackground = function (ctx, level, lite) {
    var W = RR.W, H = RR.H, th = RR.THEMES[level.theme] || RR.THEMES.lab, g, i, x, y, w, h, rnd = RR.makeRng(level.id.length * 977 + level.name.length * 31 + 7);
    g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (lite) return;
    var t = level.theme;
    if (t === 'rooftops' || t === 'space') {
      for (i = 0; i < (t === 'space' ? 140 : 70); i++) { ctx.fillStyle = rnd() < 0.2 ? '#ffe98a' : '#ffffff'; ctx.globalAlpha = 0.3 + rnd() * 0.7; ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H * 0.8), 1, 1); }
      ctx.globalAlpha = 1;
    }
    if (t === 'rooftops') {
      RR.disc(ctx, 520, 60, 26, '#fff4c8'); RR.disc(ctx, 510, 54, 5, '#e8d8a0'); RR.disc(ctx, 530, 70, 3, '#e8d8a0');
      for (x = 0; x < W;) { w = 24 + Math.floor(rnd() * 40); h = 60 + Math.floor(rnd() * 130); ctx.fillStyle = th.far; ctx.fillRect(x, H - h, w, h);
        for (y = H - h + 6; y < H - 6; y += 9) for (i = x + 4; i < x + w - 4; i += 7) if (rnd() < 0.35) { ctx.fillStyle = rnd() < 0.5 ? '#ffd870' : '#6a78c0'; ctx.fillRect(i, y, 3, 4); }
        x += w + 2; }
    } else if (t === 'space') {
      RR.disc(ctx, 110, 250, 70, '#3a2a6a'); RR.disc(ctx, 96, 236, 58, '#4a3a8a'); ctx.fillStyle = '#6a58b0'; ctx.fillRect(50, 230, 90, 3); ctx.fillRect(60, 262, 70, 2);
      RR.disc(ctx, 540, 70, 14, '#d0a070'); ctx.fillStyle = '#f0d0a0'; ctx.fillRect(516, 69, 48, 2);
      ctx.fillStyle = '#1a1a3a'; for (x = 20; x < W; x += 120) { ctx.fillRect(x, 0, 3, H); ctx.fillRect(x - 6, 120, 15, 4); }
    } else if (t === 'factory' || t === 'sewer' || t === 'lab') {
      ctx.fillStyle = th.far;
      for (i = 0; i < 9; i++) { x = Math.floor(rnd() * W); w = 6 + Math.floor(rnd() * 8); ctx.fillRect(x, 0, w, H); ctx.fillRect(x - 3, Math.floor(rnd() * H), w + 6, 5); }
      for (i = 0; i < 5; i++) { y = 30 + Math.floor(rnd() * 280); ctx.fillRect(0, y, W, 5 + Math.floor(rnd() * 5)); }
      if (t === 'factory') for (i = 0; i < 6; i++) { x = 40 + Math.floor(rnd() * 560); y = 40 + Math.floor(rnd() * 240); RR.disc(ctx, x, y, 16, '#4a3a40'); RR.disc(ctx, x, y, 6, th.sky[0]); ctx.fillStyle = '#4a3a40'; ctx.fillRect(x - 20, y - 2, 40, 4); ctx.fillRect(x - 2, y - 20, 4, 40); }
      if (t === 'factory') for (i = 0; i < 8; i++) { ctx.fillStyle = '#ffb04a'; ctx.globalAlpha = 0.25; ctx.fillRect(30 + i * 78, 20 + Math.floor(rnd() * 60), 22, 30); ctx.globalAlpha = 1; }
      if (t === 'sewer') for (i = 0; i < 30; i++) { ctx.fillStyle = '#2a4a34'; ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 2, 4 + Math.floor(rnd() * 10)); }
      if (t === 'lab') { ctx.fillStyle = '#b4c6d2'; for (x = 0; x < W; x += 32) ctx.fillRect(x, 0, 1, H); for (y = 0; y < H; y += 32) ctx.fillRect(0, y, W, 1);
        for (i = 0; i < 5; i++) { x = 60 + i * 130; ctx.fillStyle = '#8fa8b8'; ctx.fillRect(x - 2, 96, 30, 70); ctx.fillStyle = '#7dffc0'; ctx.globalAlpha = 0.55; ctx.fillRect(x + 1, 110, 24, 52); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 4, 114, 2, 20); } }
    } else if (t === 'jungle') {
      for (i = 0; i < 7; i++) { x = 30 + i * 95 + Math.floor(rnd() * 30); ctx.fillStyle = th.far; ctx.fillRect(x, 60, 26, H); ctx.fillRect(x - 5, 60, 36, 8); ctx.fillStyle = '#1c4030'; ctx.fillRect(x + 4, 80, 3, H); ctx.fillRect(x + 16, 90, 2, H); }
      for (i = 0; i < 26; i++) { x = Math.floor(rnd() * W); h = 20 + Math.floor(rnd() * 90); ctx.fillStyle = rnd() < 0.5 ? '#2c6a3a' : '#3c8a44'; ctx.fillRect(x, 0, 2, h); ctx.fillRect(x - 2, h - 4, 6, 4); ctx.fillRect(x - 1, Math.floor(h / 2), 5, 3); }
    } else if (t === 'ice') {
      for (i = 0; i < 16; i++) { x = Math.floor(rnd() * W); h = 20 + Math.floor(rnd() * 70); for (y = 0; y < h; y += 4) { w = Math.max(1, Math.floor((1 - y / h) * 14)); ctx.fillStyle = y % 8 ? '#3a6898' : '#4a7cb0'; ctx.fillRect(x - w / 2, y, w, 4); } }
      for (i = 0; i < 10; i++) { x = Math.floor(rnd() * W); h = 30 + Math.floor(rnd() * 60); for (y = 0; y < h; y += 4) { w = Math.max(1, Math.floor((1 - y / h) * 22)); ctx.fillStyle = '#2c5484'; ctx.fillRect(x - w / 2, H - y - 4, w, 4); } }
      for (i = 0; i < 60; i++) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.5; ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1); } ctx.globalAlpha = 1;
    } else if (t === 'train' || t === 'desert') {
      RR.disc(ctx, t === 'train' ? 480 : 120, t === 'train' ? 120 : 70, 30, '#fff4b0');
      for (i = 0; i < 3; i++) { ctx.fillStyle = i === 0 ? th.far : (i === 1 ? '#d89850' : '#c08040'); for (x = 0; x < W; x += 4) { h = 60 + i * 34 + Math.sin(x * 0.012 * (i + 1) + i * 2) * 22 + Math.sin(x * 0.04 + i) * 6; ctx.fillRect(x, H - 150 + h - 60, 4, 200); } }
      if (t === 'desert') for (i = 0; i < 7; i++) { x = 30 + Math.floor(rnd() * 580); y = 250 + Math.floor(rnd() * 40); ctx.fillStyle = '#3c8a44'; ctx.fillRect(x, y - 26, 6, 30); ctx.fillRect(x - 6, y - 16, 6, 4); ctx.fillRect(x - 6, y - 22, 3, 8); ctx.fillRect(x + 6, y - 12, 6, 4); ctx.fillRect(x + 9, y - 20, 3, 10); }
    } else if (t === 'volcano') {
      for (i = 0; i < 5; i++) { x = Math.floor(rnd() * W); w = 80 + Math.floor(rnd() * 100); for (y = 0; y < 160; y += 4) { ctx.fillStyle = y % 8 ? '#2c0e0a' : '#34120c'; ctx.fillRect(x - w * (y / 160) / 2, 130 + y, w * (y / 160), 4); } }
      g = ctx.createLinearGradient(0, H - 120, 0, H); g.addColorStop(0, 'rgba(255,120,30,0)'); g.addColorStop(1, 'rgba(255,120,30,0.45)'); ctx.fillStyle = g; ctx.fillRect(0, H - 120, W, 120);
    } else if (t === 'castle') {
      ctx.fillStyle = th.far; for (y = 0; y < H; y += 16) for (x = (y / 16 % 2) * 16; x < W; x += 32) ctx.fillRect(x, y, 30, 14);
      for (i = 0; i < 5; i++) { x = 50 + i * 130; ctx.fillStyle = '#12122a'; ctx.fillRect(x, 60, 22, 50); RR.disc(ctx, x + 11, 60, 11, '#12122a'); ctx.fillStyle = '#8a8ad0'; ctx.fillRect(x + 10, 54, 2, 56); ctx.fillRect(x, 82, 22, 2);
        ctx.fillStyle = i % 2 ? '#c03040' : '#3050c0'; ctx.fillRect(x + 50, 150, 16, 44); ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 56, 162, 4, 8); }
    } else if (t === 'market') {
      var cols = ['#e05a4a', '#4a8ae0', '#f0c040', '#5ac06a', '#c060d0', '#f08a40'];
      for (y = 50; y < H; y += 62) { ctx.fillStyle = '#b0a890'; ctx.fillRect(0, y + 30, W, 4); for (x = 6; x < W; x += 12) { if (rnd() < 0.12) continue; h = 12 + Math.floor(rnd() * 14); ctx.fillStyle = cols[Math.floor(rnd() * cols.length)]; ctx.globalAlpha = 0.5; ctx.fillRect(x, y + 30 - h, 9, h); ctx.globalAlpha = 1; } }
    }
  };

  // one static tile into the tile cache
  RR.paintTile = function (ctx, world, cx, cy, th) {
    var T = RR.TILE, TL = RR.TILES, t = world.tile(cx, cy), x = cx * T, y = cy * T, up = world.tile(cx, cy - 1), dn = world.tile(cx, cy + 1), lf = world.tile(cx - 1, cy), rt = world.tile(cx + 1, cy), i, h;
    var sol = RR.isSolidTile;
    if (t === TL.SOLID || t === TL.ICE || t === TL.CONVL || t === TL.CONVR) {
      var base = t === TL.ICE ? '#a8dcf8' : (t === TL.SOLID ? th.tile : '#3c3c48'), hi = t === TL.ICE ? '#ffffff' : (t === TL.SOLID ? th.hi : '#8088a0'), lo = t === TL.ICE ? '#5c98c0' : (t === TL.SOLID ? th.lo : '#1c1c26');
      ctx.fillStyle = base; ctx.fillRect(x, y, T, T);
      if (t === TL.SOLID) {
        ctx.fillStyle = lo;
        if (th.brick) { ctx.fillRect(x, y + 7, T, 1); ctx.fillRect(x, y + 15, T, 1); ctx.fillRect(x + ((cy % 2) ? 4 : 12), y, 1, 7); ctx.fillRect(x + ((cy % 2) ? 12 : 4), y + 8, 1, 7); }
        else for (i = 0; i < 3; i++) { h = hash(cx * 7 + i, cy * 13 + i); ctx.fillRect(x + Math.floor(h * 14), y + Math.floor(hash(cx + i * 3, cy) * 14), 2, 1); }
      } else if (t === TL.ICE) { ctx.fillStyle = '#d8f2ff'; ctx.fillRect(x + 3, y + 5, 1, 1); ctx.fillRect(x + 4, y + 4, 1, 1); ctx.fillRect(x + 10, y + 10, 1, 1); ctx.fillRect(x + 11, y + 9, 2, 1); }
      if (!sol(up)) { ctx.fillStyle = hi; ctx.fillRect(x, y, T, t === TL.SOLID ? 3 : 2); if (t === TL.SOLID) { ctx.fillStyle = lo; ctx.fillRect(x, y + 3, T, 1); } }
      if (!sol(dn) && cy < RR.ROWS - 1) { ctx.fillStyle = lo; ctx.fillRect(x, y + T - 2, T, 2); }
      if (!sol(lf)) { ctx.fillStyle = hi; ctx.fillRect(x, y, 1, T); }
      if (!sol(rt)) { ctx.fillStyle = lo; ctx.fillRect(x + T - 1, y, 1, T); }
    } else if (t === TL.CRATE) {
      ctx.fillStyle = '#7a5226'; ctx.fillRect(x, y, T, T); ctx.fillStyle = '#c08c46'; ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
      ctx.fillStyle = '#9a6c30'; ctx.fillRect(x + 3, y + 3, T - 6, T - 6); ctx.fillStyle = '#7a5226';
      for (i = 3; i < 13; i++) { ctx.fillRect(x + i, y + i, 1, 1); ctx.fillRect(x + 15 - i, y + i, 1, 1); }
      ctx.fillStyle = '#e0b060'; ctx.fillRect(x + 1, y + 1, T - 2, 1);
    } else if (t === TL.GLASS) {
      ctx.fillStyle = 'rgba(160,220,255,0.38)'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = 'rgba(230,248,255,0.85)'; ctx.fillRect(x, y, T, 1); ctx.fillRect(x, y, 1, T); ctx.fillRect(x + T - 1, y, 1, T); ctx.fillRect(x, y + T - 1, T, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(x + 3, y + 3, 1, 5); ctx.fillRect(x + 4, y + 2, 1, 2); ctx.fillRect(x + 10, y + 9, 1, 3);
    } else if (t === TL.ONEWAY) {
      ctx.fillStyle = OL; ctx.fillRect(x, y, T, 6); ctx.fillStyle = th.plat; ctx.fillRect(x, y + 1, T, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(x, y + 1, T, 1); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y + 4, T, 1); ctx.fillRect(x + 7, y + 1, 1, 4);
    } else if (t === TL.SPIKE) {
      for (i = 0; i < 4; i++) { ctx.fillStyle = OL; ctx.fillRect(x + i * 4, y + 8, 4, 8); ctx.fillRect(x + i * 4 + 1, y + 4, 2, 4);
        ctx.fillStyle = '#d8dce8'; ctx.fillRect(x + i * 4 + 1, y + 9, 2, 7); ctx.fillRect(x + i * 4 + 1, y + 6, 1, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + i * 4 + 1, y + 5, 1, 2); }
    }
  };
})(typeof window !== 'undefined' ? window : this);

/* dynamic tiles drawn every frame: springs, item boxes, doors, burning crates, flame patches */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, OL = '#141a24';
  RR.drawSpring = function (ctx, x, y, squash) {
    var h = squash > 0 ? 5 : 9, i;
    ctx.fillStyle = OL; ctx.fillRect(x, y + 11, T, 5); ctx.fillStyle = '#5a6478'; ctx.fillRect(x + 1, y + 12, T - 2, 3);
    for (i = 0; i < 3; i++) { ctx.fillStyle = OL; ctx.fillRect(x + 3, y + 11 - (i + 1) * h / 3, 10, 2); ctx.fillStyle = '#cfd5e6'; ctx.fillRect(x + 4, y + 11 - (i + 1) * h / 3, 8, 1); }
    ctx.fillStyle = OL; ctx.fillRect(x + 1, y + 11 - h - 3, T - 2, 4); ctx.fillStyle = '#ff5060'; ctx.fillRect(x + 2, y + 11 - h - 2, T - 4, 2); ctx.fillStyle = '#ffb0b8'; ctx.fillRect(x + 2, y + 11 - h - 2, T - 4, 1);
  };
  RR.drawBox = function (ctx, x, y, used, tick) {
    ctx.fillStyle = OL; ctx.fillRect(x, y, T, T);
    ctx.fillStyle = used ? '#5a6070' : '#2f9a5a'; ctx.fillRect(x + 1, y + 1, T - 2, T - 2);
    ctx.fillStyle = used ? '#7a8090' : '#5fd27a'; ctx.fillRect(x + 1, y + 1, T - 2, 2); ctx.fillRect(x + 1, y + 1, 2, T - 2);
    ctx.fillStyle = used ? '#40444f' : '#1c6a3a'; ctx.fillRect(x + 1, y + T - 3, T - 2, 2);
    if (!used) {
      // a lily pad with a little star: "something inside"
      RR.disc(ctx, x + 8, y + 8, 4, (tick & 32) ? '#c8f79a' : '#ffffff'); ctx.fillStyle = '#2f9a5a'; ctx.fillRect(x + 8, y + 5, 1, 3);
      ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 7, y + 7, 3, 3);
    } else { ctx.fillStyle = '#40444f'; ctx.fillRect(x + 4, y + 7, 8, 2); }
  };
  RR.drawDoor = function (ctx, x, y, open, dir, top, bottom) {
    if (open) {
      // swung open: a thin slab pressed against the frame
      var sx = dir > 0 ? x + T - 3 : x;
      ctx.fillStyle = OL; ctx.fillRect(sx, y, 3, T); ctx.fillStyle = '#a8703a'; ctx.fillRect(sx + 1, y, 1, T);
      return;
    }
    ctx.fillStyle = OL; ctx.fillRect(x + 2, y, 12, T);
    ctx.fillStyle = '#8a5a2a'; ctx.fillRect(x + 3, y + (top ? 1 : 0), 10, T - (top ? 1 : 0) - (bottom ? 0 : 0));
    ctx.fillStyle = '#a8703a'; ctx.fillRect(x + 4, y + (top ? 3 : 1), 8, 5); ctx.fillRect(x + 4, y + 9, 8, 5);
    ctx.fillStyle = '#6a4220'; ctx.fillRect(x + 4, y + (top ? 7 : 6), 8, 1);
    if (bottom) { ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 11, y + 2, 2, 2); }
  };
  RR.drawFlame = function (ctx, x, y, w, tick, seed) {
    var i, h, k;
    for (i = 0; i < w; i += 2) {
      k = Math.sin(tick * 0.4 + i * 1.7 + seed) * 0.5 + 0.5; h = 3 + Math.round(k * 6);
      ctx.fillStyle = '#e8401a'; ctx.fillRect(x + i, y - h, 2, h);
      ctx.fillStyle = '#ffb030'; ctx.fillRect(x + i, y - Math.max(1, h - 2), 2, Math.max(1, h - 3));
      if (h > 6) { ctx.fillStyle = '#fff6a0'; ctx.fillRect(x + i, y - 3, 2, 2); }
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/render.js ---- */
/* RIBBIT RUMBLE - world renderer, HUD and menu backdrop (cached static layers) */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS, TL = RR.TILES;
  var bg = null, tiles = null, cacheWorld = null, cacheVer = -1, dyn = null, menuCache = null, wbuf = null;

  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function rebuild(world) {
    var th = RR.THEMES[world.level.theme] || RR.THEMES.lab, ctx, cx, cy, t;
    if (cacheWorld !== world) {
      bg = bg || mk(RR.W, RR.H);
      RR.paintBackground(bg.getContext('2d'), world.level, RR.settings.perfMode);
      cacheWorld = world;
    }
    tiles = tiles || mk(RR.W, ROWS * T);
    ctx = tiles.getContext('2d'); ctx.clearRect(0, 0, RR.W, ROWS * T);
    dyn = { lava: [], conv: [], fall: [], spring: [], box: [], door: [] };
    for (cy = 0; cy < ROWS; cy++) for (cx = 0; cx < COLS; cx++) {
      t = world.grid[cy * COLS + cx];
      if (!t) continue;
      if (t === TL.LAVA) dyn.lava.push(cx, cy);
      else if (t === TL.FALLP) dyn.fall.push(cx, cy);
      else if (t === TL.SPRING) dyn.spring.push(cx, cy);
      else if (t === TL.BOX || t === TL.BOXUSED) dyn.box.push(cx, cy);
      else if (t === TL.DOOR || t === TL.DOOROPEN) dyn.door.push(cx, cy);
      else { RR.paintTile(ctx, world, cx, cy, th); if (t === TL.CONVL || t === TL.CONVR) dyn.conv.push(cx, cy); }
    }
    cacheVer = world.gridVersion;
  }

  function pose(p) {
    if (p.dead) return 'dead';
    if (p.stun > 0 || p.rag) return 'stun';
    if (p.slide > 0) return 'slide';
    if (p.crouch) return 'crouch';
    if (p.glide) return 'glide';
    if (!p.ground) return p.vy < 0 ? 'jump' : 'fall';
    if (p.landT > 0) return 'land';
    return Math.abs(p.vx) > 0.4 ? 'run' : 'idle';
  }

  function drawPlayer(ctx, w, p, showTag) {
    if (p.inHeli || (p.out && p.x < 0)) return;
    var c = p.pal || RR.COLORS[p.color % RR.COLORS.length], cx = p.x + p.w / 2, fy = p.y + p.h, it = p.held, f = p.fx || {}, pop = 0, k, sc = p.scale || 1, alpha = 1;
    // pop in when a round starts: grow from nothing, overshoot, settle
    if (p.dead && p.stew) {
      RR.drawStew(ctx, cx, fy, { color: p.color, pal: p.pal, t: w.tick + p.idx * 13, age: p.stewT, tilt: p.ground ? 0 : RR.clamp(p.vx * 0.06, -0.4, 0.4) });
      if (p.stewT < 70) RR.text(ctx, 'FROG STEW!', cx, p.y - 26 - Math.min(10, p.stewT / 3), 1, '#ffd24a', 0.5, '#141a24');
      return;
    }
    if (f.spawn > 0 && !p.dead) { k = 24 - f.spawn; pop = k < 8 ? Math.max(0.05, k / 8) : 1 + Math.sin((k - 8) / 16 * Math.PI * 2) * 0.14 * (f.spawn / 16); }
    // story: cloaked frogs shimmer, a hurt boss blinks, the general is twice the size
    if (p.cloakT > 0) alpha = 0.22 + 0.1 * Math.sin(w.tick * 0.3);
    if (p.hurtT > 0 && (w.tick & 2)) alpha = 0.45;
    if (sc !== 1 || alpha !== 1) { ctx.save(); ctx.globalAlpha = alpha; if (sc !== 1) { ctx.translate(cx, fy); ctx.scale(sc, sc); ctx.translate(-cx, -fy); } }
    RR.drawFrog(ctx, cx, fy, { pal: p.pal, squash: p.dead ? 0 : f.squash, stretch: p.dead ? 0 : f.stretch, flip: p.dead ? 0 : f.flip, flipDir: f.flipDir, hatY: f.hatY, pop: pop, skid: f.turn > 0 && p.ground,
      recoil: p.fireT > 0 ? p.fireT / 6 : 0, flash: p.fireT >= 3 ? (p.fireT - 2) / 4 : 0, dir: p.face, color: p.color, skin: p.skin, hat: p.hatOff ? 0 : p.hat, pose: pose(p), t: p.anim + p.idx * 37,
      croak: p.croakT > 0 ? Math.sin((p.croakT / 28) * Math.PI) : 0, rot: (p.dead || p.stun > 0 || p.rag || p.carriedBy) ? p.rot : 0, aimUp: p.aimUp,
      item: it ? it.def : null, swing: p.swingT / 10, fire: p.fireT > 2, throwing: p.throwT > 0, carrying: !!p.carry,
      helmet: (p.armor && p.armor.head) || p.lookHelmet, vest: p.armor && p.armor.body, netted: p.netted, charred: p.dead && p.cause === 'fire',
      hatOff: p.hatOff, tongue: p.tongue ? { dx: p.tongue.x - cx, dy: 0 } : null });
    if (sc !== 1 || alpha !== 1) ctx.restore();
    if (p.armorT > 8 && (p.armorT & 2)) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 6, p.w + 2, p.h + 6); }
    if (it && it.fuse > 0 && (it.fuse % 10) < 5) { ctx.fillStyle = '#ff3030'; ctx.fillRect(Math.round(cx + p.face * 6) - 1, Math.round(p.y - 2), 3, 3); }
    if (it && it.charge > 0) { RR.disc(ctx, cx + p.face * 14, p.y + 6, 2 + (22 - it.charge) / 5, '#ff7ad0'); }
    if (p.croakT > 0 && !p.dead) { k = RR.settings.croakSound === 'ribbit' ? ((p.idx % 2) ? 'CROAK!' : 'RIBBIT!') : 'QUACK!'; RR.text(ctx, k, cx + (p.croakT > 22 ? ((p.croakT & 1) ? 1 : -1) : 0), p.y - 16 - (28 - p.croakT) / 4, p.croakT > 24 ? 2 : 1, '#ffffff', 0.5, '#141a24'); }
    if (p.stun > 0 && !p.dead) { var a = p.anim * 0.3; ctx.fillStyle = '#ffe98a'; ctx.fillRect(Math.round(cx + Math.cos(a) * 7), Math.round(p.y - 5 + Math.sin(a) * 2), 2, 2); ctx.fillRect(Math.round(cx - Math.cos(a) * 7), Math.round(p.y - 5 - Math.sin(a) * 2), 2, 2); }
    if (showTag && !p.dead) {
      RR.text(ctx, p.name, cx, p.y - 19, 1, c.light, 0.5, '#141a24');
      ctx.fillStyle = '#141a24'; ctx.fillRect(Math.round(cx) - 3, Math.round(p.y) - 12, 7, 4);
      ctx.fillStyle = c.body; ctx.fillRect(Math.round(cx) - 2, Math.round(p.y) - 12, 5, 2); ctx.fillRect(Math.round(cx) - 1, Math.round(p.y) - 10, 3, 1);
    }
    if (!p.dead && p.y + p.h < -2) { ctx.fillStyle = c.body; ctx.fillRect(Math.round(cx) - 3, 2, 7, 2); ctx.fillRect(Math.round(cx) - 2, 0, 5, 2); ctx.fillRect(Math.round(cx) - 1, -2, 3, 2); }
  }

  // drifting ambient life per arena theme: snow, embers, fireflies, rain, twinkling stars, dust. Stateless (from the tick)
  var AMB = { ice: 'snow', volcano: 'ember', jungle: 'fly', sewer: 'drip', space: 'star', rooftops: 'rain', castle: 'fly', market: 'dust', desert: 'dust', factory: 'dust', lab: 'dust' };
  function ambient(ctx, theme, t) {
    var kind = AMB[theme], j, h, x, y, a, n;
    if (!kind || RR.settings.perfMode) return;
    n = kind === 'rain' ? 40 : 26;
    for (j = 0; j < n; j++) {
      h = RR.hash2(j, 911); a = RR.hash2(j, 37);
      if (kind === 'snow') { x = (h * RR.W + Math.sin(t * 0.02 + j) * 10 + t * 0.15) % RR.W; y = (a * RR.H + t * (0.35 + h * 0.4)) % RR.H; ctx.fillStyle = 'rgba(240,248,255,0.8)'; ctx.fillRect(Math.round(x), Math.round(y), a < 0.4 ? 2 : 1, a < 0.4 ? 2 : 1); }
      else if (kind === 'ember') { x = (h * RR.W + Math.sin(t * 0.03 + j * 2) * 8) % RR.W; y = RR.H - ((a * RR.H + t * (0.4 + h * 0.5)) % RR.H); ctx.fillStyle = ((t + j * 7) & 8) ? '#ffd24a' : '#ff6a1c'; ctx.globalAlpha = Math.min(1, y / RR.H + 0.2); ctx.fillRect(Math.round(x), Math.round(y), 1, 1); ctx.globalAlpha = 1; }
      else if (kind === 'fly') { x = h * RR.W + Math.sin(t * 0.013 + j * 3.1) * 26; y = 60 + a * 240 + Math.sin(t * 0.021 + j) * 14; ctx.globalAlpha = Math.max(0, Math.sin(t * 0.04 + j * 1.9)); ctx.fillStyle = '#eaff7a'; ctx.fillRect(Math.round(x), Math.round(y), 2, 2); ctx.globalAlpha = 1; }
      else if (kind === 'drip') { x = Math.round(h * RR.W); y = ((t * (1.2 + a)) + a * 900) % 420 - 60; if (y > 0) { ctx.fillStyle = 'rgba(157,255,90,0.55)'; ctx.fillRect(x, Math.round(y), 1, 3); } }
      else if (kind === 'star') { a = Math.sin(t * 0.05 + j * 2.7); if (a > 0.6) { x = Math.round(h * RR.W); y = Math.round(RR.hash2(j, 5) * 260); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } }
      else if (kind === 'rain') { x = (h * (RR.W + 120) - t * 2.2 + 2000) % (RR.W + 120) - 60; y = (a * RR.H + t * 6.5) % RR.H; ctx.fillStyle = 'rgba(170,190,255,0.35)'; ctx.fillRect(Math.round(x), Math.round(y), 1, 6); ctx.fillRect(Math.round(x) - 1, Math.round(y) + 5, 1, 3); }
      else { x = (h * RR.W + t * (0.08 + a * 0.1) + Math.sin(t * 0.01 + j) * 12) % RR.W; y = a * RR.H + Math.sin(t * 0.017 + j * 2) * 10; ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
    }
  }

  function drawProj(ctx, pr) {
    var P = pr.def, x = Math.round(pr.x), y = Math.round(pr.y), s = P.size, r;
    if (P.flame) {
      r = pr.life / 19; ctx.fillStyle = r > 0.6 ? '#fff6a0' : (r > 0.3 ? '#ffb030' : '#e8401a');
      s = Math.round(2 + (1 - r) * 4); ctx.fillRect(x - s / 2, y - s / 2, s, s); return;
    }
    if (pr.type === 'rocket') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(pr.vy, pr.vx));
      ctx.fillStyle = '#141a24'; ctx.fillRect(-6, -3, 12, 6); ctx.fillStyle = '#e8ecf5'; ctx.fillRect(-5, -2, 8, 4); ctx.fillStyle = '#e03030'; ctx.fillRect(3, -2, 2, 4);
      ctx.fillStyle = (pr.age & 2) ? '#ffe98a' : '#ff7a3c'; ctx.fillRect(-9, -1, 4, 2); ctx.restore(); return;
    }
    if (pr.type === 'bolt') { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(pr.vy, pr.vx)); ctx.fillStyle = '#141a24'; ctx.fillRect(-7, -1, 9, 3); ctx.fillStyle = P.color; ctx.fillRect(-6, 0, 7, 1); ctx.fillStyle = '#c8ccd8'; ctx.fillRect(1, -1, 2, 3); ctx.restore(); return; }
    if (P.net) {
      ctx.fillStyle = '#141a24'; ctx.fillRect(x - 4, y - 4, 9, 9); ctx.fillStyle = P.color;
      for (r = -3; r <= 3; r += 2) { ctx.fillRect(x + r, y - 3, 1, 7); ctx.fillRect(x - 3, y + r, 7, 1); } return;
    }
    if (P.rang) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(pr.age * 0.5);
      ctx.fillStyle = '#141a24'; ctx.fillRect(-5, -5, 4, 10); ctx.fillRect(-5, -5, 10, 4); ctx.fillStyle = P.color; ctx.fillRect(-4, -4, 2, 8); ctx.fillRect(-4, -4, 8, 2);
      ctx.restore(); return;
    }
    if (pr.type === 'glove') {
      ctx.fillStyle = '#c8ccd8'; ctx.fillRect(x - (pr.vx > 0 ? 12 : -4), y - 1, 8, 2);
      ctx.fillStyle = '#141a24'; ctx.fillRect(x - 5, y - 5, 10, 10); ctx.fillStyle = P.color; ctx.fillRect(x - 4, y - 4, 8, 8); ctx.fillStyle = '#ff9a9a'; ctx.fillRect(x - 3, y - 3, 3, 2); return;
    }
    ctx.fillStyle = P.trail; ctx.globalAlpha = 0.55; ctx.fillRect(Math.round(pr.x - pr.vx * 1.6) - 1, Math.round(pr.y - pr.vy * 1.6), s, s); ctx.fillRect(Math.round(pr.x - pr.vx * 0.8), Math.round(pr.y - pr.vy * 0.8), s, s);
    ctx.globalAlpha = 1; ctx.fillStyle = P.color; ctx.fillRect(x - 1, y - 1, s + 1, s);
  }

  var R = RR.render = {
    invalidate: function () { cacheWorld = null; cacheVer = -1; },

    // The arena is drawn into its own buffer; main.js shows the camera's part of it, and the HUD is drawn on top unzoomed.
    world: function (out, match) {
      var ctx = (wbuf = wbuf || mk(RR.W, RR.H)).getContext('2d');
      var w = match.world, th = RR.THEMES[w.level.theme] || RR.THEMES.lab, liq = th.liquid || ['#ffc040', '#e8401a'], i, n, cx, cy, x, y, p, it, s, tt, m, sx = 0, sy = 0, k, a, showTag;
      if (cacheWorld !== w || cacheVer !== w.gridVersion) rebuild(w);
      if (w.shake > 0 && RR.settings.shake) { sx = Math.round((Math.random() - 0.5) * w.shake * 1.6); sy = Math.round((Math.random() - 0.5) * w.shake * 1.6); }
      ctx.drawImage(bg, 0, 0);
      if (w.level.theme === 'train' && !RR.settings.perfMode) {
        for (i = 0; i < 6; i++) { x = RR.W - ((w.tick * (5 + i) + i * 173) % (RR.W + 80)); ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(120,60,30,0.4)'; ctx.fillRect(x, 300 + i * 9, 50, 2); }
        x = RR.W - ((w.tick * 7) % (RR.W + 200)); ctx.fillStyle = '#5a3020'; ctx.fillRect(x, 150, 6, 210); ctx.fillRect(x - 10, 150, 26, 4);
        ctx.fillStyle = '#3a2018'; ctx.fillRect(0, 322, RR.W, 3); ctx.fillStyle = '#20100c'; for (i = 0; i < 6; i++) { RR.disc(ctx, 40 + i * 44 + (i > 2 ? 180 : 0) + (i > 4 ? 160 : 0), 314, 7, '#20100c'); }
      }
      ambient(ctx, w.level.theme, w.tick);
      ctx.save(); ctx.translate(sx, RR.OY + sy);
      ctx.drawImage(tiles, 0, 0);
      // springs, item boxes, doors
      for (i = 0; i < dyn.spring.length; i += 2) { cx = dyn.spring[i]; cy = dyn.spring[i + 1]; RR.drawSpring(ctx, cx * T, cy * T, w.springT[cy * COLS + cx] || 0); }
      for (i = 0; i < dyn.box.length; i += 2) { cx = dyn.box[i]; cy = dyn.box[i + 1]; RR.drawBox(ctx, cx * T, cy * T, w.tile(cx, cy) === TL.BOXUSED, w.tick + cx * 7); }
      for (i = 0; i < dyn.door.length; i += 2) {
        cx = dyn.door[i]; cy = dyn.door[i + 1]; k = w.tile(cx, cy);
        if (k !== TL.DOOR && k !== TL.DOOROPEN) continue;
        tt = w.doorTimers[cy * COLS + cx];
        RR.drawDoor(ctx, cx * T, cy * T, k === TL.DOOROPEN, tt ? tt.dir : 1, w.tile(cx, cy - 1) !== k, w.tile(cx, cy + 1) !== k);
      }
      // burning crates and fire on the floor
      for (k in w.fires) { cx = k % COLS; cy = Math.floor(k / COLS); ctx.fillStyle = 'rgba(40,10,0,0.35)'; ctx.fillRect(cx * T, cy * T, T, T); RR.drawFlame(ctx, cx * T, cy * T + 4, T, w.tick, +k); }
      for (i = 0; i < w.flames.length; i++) { tt = w.flames[i]; RR.drawFlame(ctx, Math.round(tt.x) - 6, Math.round(tt.y), 12, w.tick, i * 3.1); }
      // animated tiles
      for (i = 0; i < dyn.lava.length; i += 2) {
        cx = dyn.lava[i]; cy = dyn.lava[i + 1]; x = cx * T; y = cy * T;
        if (w.tile(cx, cy - 1) !== TL.LAVA) {
          ctx.fillStyle = liq[1]; ctx.fillRect(x, y + 5, T, T - 5); ctx.fillStyle = liq[0];
          for (k = 0; k < 4; k++) ctx.fillRect(x + k * 4, y + 3 + Math.round(Math.sin((w.tick * 0.08) + (x + k * 4) * 0.2) * 1.5), 4, 3);
          // a bubble swells up and pops now and then
          k = (w.tick + cx * 29) % 48;
          if (RR.hash2(cx, Math.floor((w.tick + cx * 29) / 48)) < 0.45) {
            if (k < 30) { a = Math.floor(k / 10); ctx.fillStyle = liq[0]; ctx.fillRect(x + 6 - a, y + 2 - a, 3 + a * 2, 2 + a); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + 6 - a, y + 2 - a, 1, 1); }
            else if (k < 38) { a = k - 30; ctx.fillStyle = liq[0]; ctx.fillRect(x + 6 - a, y - a / 2, 1, 1); ctx.fillRect(x + 9 + a, y - a / 2, 1, 1); ctx.fillRect(x + 7, y - 2 - a, 1, 1); }
          }
        } else { ctx.fillStyle = liq[1]; ctx.fillRect(x, y, T, T); if (RR.hash2(cx, cy + Math.floor(w.tick / 30)) < 0.2) { ctx.fillStyle = liq[0]; ctx.fillRect(x + 6, y + 6, 3, 2); } }
      }
      for (i = 0; i < dyn.conv.length; i += 2) {
        cx = dyn.conv[i]; cy = dyn.conv[i + 1]; x = cx * T; y = cy * T; k = w.tile(cx, cy) === TL.CONVR ? 1 : -1;
        if (w.tile(cx, cy) !== TL.CONVL && w.tile(cx, cy) !== TL.CONVR) continue;
        a = ((Math.floor(w.tick * 0.45) * k) % 8 + 8) % 8; ctx.fillStyle = '#ffd24a';
        for (n = 0; n < 2; n++) { m = x + ((a + n * 8) % 16); ctx.fillRect(m, y + 1, 3, 1); ctx.fillRect(m + k, y + 2, 2, 1); }
        ctx.fillStyle = '#6a7088'; ctx.fillRect(x, y + 5, T, 1);
      }
      for (i = 0; i < dyn.fall.length; i += 2) {
        cx = dyn.fall[i]; cy = dyn.fall[i + 1];
        if (w.tile(cx, cy) !== TL.FALLP) continue;
        tt = w.tileTimers[cy * COLS + cx]; x = cx * T + (tt ? ((w.tick & 2) ? 1 : -1) : 0); y = cy * T;
        ctx.fillStyle = '#141a24'; ctx.fillRect(x, y, T, 6); ctx.fillStyle = tt ? '#e8a070' : '#c8a878'; ctx.fillRect(x, y + 1, T, 4);
        ctx.fillStyle = '#7a6040'; ctx.fillRect(x + 4, y + 1, 1, 2); ctx.fillRect(x + 5, y + 3, 1, 2); ctx.fillRect(x + 11, y + 2, 1, 3); ctx.fillStyle = '#f0dcb0'; ctx.fillRect(x, y + 1, T, 1);
      }
      // teleporters, weapon pads, moving platforms
      for (i = 0; i < w.teles.length; i++) {
        tt = w.teles[i]; a = w.tick * 0.12 + i;
        RR.disc(ctx, tt.x, tt.y + 1, 8, '#2a1a4a'); RR.disc(ctx, tt.x, tt.y + 1, 6, (i === 0 || i === w.teles.length - 1) ? '#b78cff' : '#5ad0ff');
        RR.disc(ctx, tt.x + Math.cos(a) * 3, tt.y + 1 + Math.sin(a) * 3, 2, '#ffffff');
      }
      for (i = 0; i < w.spawners.length; i++) {
        s = w.spawners[i]; ctx.fillStyle = '#141a24'; ctx.fillRect(s.x - 7, s.y - 2, 14, 2);
        ctx.fillStyle = s.item ? '#9fe8ff' : '#4a5a78'; ctx.fillRect(s.x - 6, s.y - 2, 12, 1);
        if (s.item && !RR.settings.perfMode) {
          ctx.globalAlpha = 0.25 + 0.2 * Math.sin(w.tick * 0.1 + i); ctx.fillStyle = '#9fe8ff'; ctx.fillRect(s.x - 7, s.y - 4, 14, 2); ctx.globalAlpha = 1;
          for (k = 0; k < 3; k++) { a = ((w.tick * 0.5 + k * 13 + i * 7) % 26) / 26; ctx.globalAlpha = 1 - a; ctx.fillStyle = '#c8f4ff'; ctx.fillRect(Math.round(s.x - 5 + ((k * 37 + i * 11) % 11)), Math.round(s.y - 3 - a * 14), 1, 1); }
          ctx.globalAlpha = 1;
        }
        if (!s.item && s.timer > 0) { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(s.x - 6, s.y - 2, Math.round(12 * (1 - s.timer / 420)), 1); }
      }
      for (i = 0; i < w.movers.length; i++) {
        m = w.movers[i]; x = Math.round(m.x); y = Math.round(m.y);
        ctx.fillStyle = '#141a24'; ctx.fillRect(x - 1, y, m.w + 2, 7); ctx.fillStyle = '#e8ecf5'; ctx.fillRect(x, y + 1, m.w, 2); ctx.fillStyle = '#8088a0'; ctx.fillRect(x, y + 3, m.w, 3);
        ctx.fillStyle = '#ffd24a'; for (k = 2; k < m.w - 2; k += 8) ctx.fillRect(x + k, y + 4, 4, 1);
      }
      if (match.story && RR.storyBack) RR.storyBack(ctx, match);
      for (i = 0; i < w.decals.length; i++) { tt = w.decals[i]; ctx.save(); ctx.translate(Math.round(tt.x), Math.round(tt.y)); ctx.rotate(tt.ang); ctx.fillStyle = '#e8d9a8'; ctx.fillRect(-7, 0, 8, 1); ctx.fillStyle = '#b04040'; ctx.fillRect(-8, -1, 2, 3); ctx.restore(); }
      // items
      for (i = 0; i < w.items.length; i++) {
        it = w.items[i];
        if (it.held) continue;
        if (it.def.float) { ctx.save(); ctx.translate(0, Math.round(Math.sin(w.tick * 0.06 + i) * (it.def.kind === 'target' ? 2 : 0))); RR.drawItem(ctx, it); ctx.restore(); continue; }
        if (it.spawner && it.ground) {
          // waiting on its pad: pops in, then hovers gently with a light under it
          ctx.save(); k = it.age < 12 ? it.age / 12 : 1; a = Math.round(Math.sin(w.tick * 0.07 + i * 1.3) * 1.5) - 2;
          x = it.x + it.w / 2; y = it.y + it.h;
          ctx.globalAlpha = 0.35; ctx.fillStyle = '#9fe8ff'; ctx.fillRect(Math.round(x - 5 + a / 2), Math.round(y - 1), Math.round(10 - a), 1); ctx.globalAlpha = 1;
          ctx.translate(x, y + a); if (k < 1) ctx.scale(k * (1.25 - 0.25 * k), k * (1.25 - 0.25 * k)); ctx.translate(-x, -y);
          RR.drawItem(ctx, it); ctx.restore();
          if (it.age < 14) { a = it.age / 14; for (n = 0; n < 6; n++) { m = n / 6 * Math.PI * 2; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 1 - a; ctx.fillRect(Math.round(x + Math.cos(m) * a * 14), Math.round(y - 4 + Math.sin(m) * a * 9), 2, 2); } ctx.globalAlpha = 1; }
        } else {
          // flying fast after a throw: a short speed trail
          if (!it.ground && Math.abs(it.vx) + Math.abs(it.vy) > 4) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff'; for (n = 1; n <= 3; n++) ctx.fillRect(Math.round(it.x + it.w / 2 - it.vx * n * 1.2), Math.round(it.y + it.h / 2 - it.vy * n * 1.2), 2, 2); ctx.globalAlpha = 1; }
          RR.drawItem(ctx, it);
        }
        if (it.fuse > 0 && (it.fuse % 8) < 4) { ctx.fillStyle = '#ff3030'; ctx.fillRect(Math.round(it.x + it.w / 2) - 1, Math.round(it.y) - 3, 3, 3); }
        if (it.def.kind === 'mine' && it.armed && it.armT > 45 && (w.tick % 40) < 6) { ctx.fillStyle = '#ff3030'; ctx.fillRect(Math.round(it.x + it.w / 2) - 1, Math.round(it.y) - 2, 2, 2); }
        // a twinkle that grows and shrinks on items waiting to be picked up
        if (it.spawner) { k = (w.tick + i * 23) % 70; if (k < 10) { a = k < 5 ? k : 10 - k; x = Math.round(it.x + it.w - 1 - (i % 3) * 3); y = Math.round(it.y) - 3; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - Math.floor(a / 2), y, a + 1, 1); ctx.fillRect(x, y - Math.floor(a / 2), 1, a + 1); } }
      }
      // players (bodies first, frogs being carried last so they sit on top of their carrier)
      showTag = match.state === 'countdown' || match.roundTicks < 100;
      for (i = 0; i < w.players.length; i++) if (w.players[i].dead && !w.players[i].carriedBy) drawPlayer(ctx, w, w.players[i], false);
      for (i = 0; i < w.players.length; i++) if (!w.players[i].dead && !w.players[i].carriedBy) drawPlayer(ctx, w, w.players[i], showTag);
      for (i = 0; i < w.players.length; i++) if (w.players[i].carriedBy) drawPlayer(ctx, w, w.players[i], false);
      // hats, armour and shells knocked loose
      for (i = 0; i < w.debris.length; i++) {
        tt = w.debris[i];
        if (tt.life < 40 && (tt.life & 4)) continue;
        ctx.save(); ctx.translate(Math.round(tt.x), Math.round(tt.y)); ctx.rotate(tt.rot);
        if (tt.kind === 'hat') RR.drawHatIcon(ctx, 0, 1, tt.extra);
        else if (tt.kind === 'helmet') RR.drawRects(ctx, RR.HELMET_ART, true);
        else if (tt.kind === 'vest') RR.drawRects(ctx, RR.WEAPONS.vest.art, true);
        ctx.restore();
      }
      // projectiles, beams
      for (i = 0; i < w.projs.length; i++) drawProj(ctx, w.projs[i]);
      for (i = 0; i < w.beams.length; i++) {
        tt = w.beams[i]; a = tt.life / tt.max; k = Math.max(1, Math.round(a * 5));
        ctx.fillStyle = '#ff3ca0'; ctx.globalAlpha = 0.8;
        if (Math.abs(tt.x2 - tt.x1) > Math.abs(tt.y2 - tt.y1)) { ctx.fillRect(Math.min(tt.x1, tt.x2), tt.y1 - k, Math.abs(tt.x2 - tt.x1), k * 2); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.min(tt.x1, tt.x2), tt.y1 - 1, Math.abs(tt.x2 - tt.x1), 2); }
        else { ctx.fillRect(tt.x1 - k, Math.min(tt.y1, tt.y2), k * 2, Math.abs(tt.y2 - tt.y1)); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(tt.x1 - 1, Math.min(tt.y1, tt.y2), 2, Math.abs(tt.y2 - tt.y1)); }
      }
      // particles
      for (i = 0; i < w.parts.length; i++) {
        p = w.parts[i]; a = p.life / p.max;
        if (p.kind === 5) { ctx.globalAlpha = a * 0.7; RR.disc(ctx, p.x, p.y, Math.round(p.size * (1.1 - a * 0.4)), p.color); ctx.globalAlpha = 1; }
        else if (p.kind === 4) { s = Math.max(1, Math.round(p.size * (0.4 + a))); ctx.globalAlpha = Math.min(1, a * 1.6); ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s); ctx.globalAlpha = 1; }
        else if (p.kind === 6) { ctx.globalAlpha = Math.min(1, a * 2); ctx.fillStyle = p.color; x = Math.round(p.x); y = Math.round(p.y); ctx.fillRect(x, y, 2, 2); ctx.fillRect(x + 1, y - 4, 1, 4); ctx.fillRect(x + 2, y - 4, 1, 1); ctx.globalAlpha = 1; }
        else if (p.kind === 3) { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size + 1, p.size); }
        else if (p.kind === 2) { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x) - 4, Math.round(p.y) - 1, 8, 2); ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 4, 2, 8); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4); }
        else { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); }
      }
      if (match.story && RR.storyFront) RR.storyFront(ctx, match);
      // sudden death flood
      if (w.sdActive) {
        y = Math.round(w.sdY); ctx.globalAlpha = 0.82; ctx.fillStyle = liq[1]; ctx.fillRect(-8, y + 3, RR.W + 16, RR.H);
        ctx.fillStyle = liq[0]; for (x = -8; x < RR.W + 8; x += 4) ctx.fillRect(x, y + Math.round(Math.sin(w.tick * 0.1 + x * 0.15) * 2), 4, 4);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      if (w.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (w.flash * 0.09) + ')'; ctx.fillRect(0, 0, RR.W, RR.H); }
      RR.view = { src: wbuf, cam: match.cam || { x: RR.W / 2, y: RR.H / 2, z: 1 } };
      out.clearRect(0, 0, RR.W, RR.H);
      R.hud(out, match);
    },

    hud: function (ctx, match) {
      if (match.story) { RR.storyHud(ctx, match); return; }
      var w = match.world, n = match.n, i, p, c, x, k, bw = 148, gap = (RR.W - n * bw) / (n + 1), tl, it, txt, pts = match.cfg.points, big, col;
      for (i = 0; i < n; i++) {
        p = w.players[i]; c = RR.COLORS[p.color % RR.COLORS.length]; x = Math.round(gap + i * (bw + gap));
        ctx.fillStyle = 'rgba(10,14,22,0.78)'; ctx.fillRect(x, 3, bw, 21); ctx.fillStyle = c.body; ctx.fillRect(x, 3, 3, 21); ctx.fillRect(x, 23, bw, 1);
        ctx.globalAlpha = p.dead ? 0.35 : 1;
        RR.drawFrog(ctx, x + 14, 21, { dir: 1, color: p.color, skin: p.skin, hat: p.hat, pose: p.dead ? 'dead' : 'idle', t: 20 });
        ctx.globalAlpha = 1;
        RR.text(ctx, p.name, x + 26, 6, 1, p.dead ? '#8088a0' : c.light, 0);
        if (match.challenge) RR.text(ctx, i === 0 ? 'CHALLENGER' : RR.DIFFS[p.diff] + ' BOT', x + 26, 14, 1, '#9fe8ff', 0);
        else if (match.cfg.mode !== 'training') for (k = 0; k < pts && k < 12; k++) { ctx.fillStyle = k < match.scores[i] ? '#ffd24a' : '#3a4258'; ctx.fillRect(x + 26 + k * 6, 14, 4, 5); if (k < match.scores[i]) { ctx.fillStyle = '#fff6c9'; ctx.fillRect(x + 26 + k * 6, 14, 4, 1); } }
        else RR.text(ctx, 'KO ' + p.stats.kills, x + 26, 14, 1, '#ffd24a', 0);
        it = p.held;
        if (it && !p.dead) { txt = it.ammo < 0 ? '--' : String(it.ammo); RR.text(ctx, txt, x + bw - 4, 8, 2, it.ammo === 0 ? '#ff5060' : '#ffffff', 1); }
      }
      tl = match.timeLeft();
      if (tl >= 0 && match.state !== 'matchover') {
        txt = w.sdActive ? 'SUDDEN DEATH' : String(tl);
        ctx.fillStyle = 'rgba(10,14,22,0.78)'; k = RR.textWidth(txt, 2) + 10; ctx.fillRect(RR.W / 2 - k / 2, 27, k, 16);
        RR.text(ctx, txt, RR.W / 2, 30, 2, (tl <= 10 || w.sdActive) ? ((w.tick & 16) ? '#ff5060' : '#ffd24a') : '#ffffff', 0.5);
      }
      RR.text(ctx, w.level.name, RR.W - 6, RR.H - 9, 1, 'rgba(255,255,255,0.55)', 1);
      if (match.cfg.mode === 'training') RR.text(ctx, 'TRAINING - PRESS MENU TO PAUSE / EXIT', 6, RR.H - 9, 1, 'rgba(255,255,255,0.7)', 0);
      if (match.challenge) {
        txt = (match.state === 'chdone' ? match.chTime : match.roundTicks / 60).toFixed(1) + 's   ' + match.challenge.progress(w);
        ctx.fillStyle = 'rgba(10,14,22,0.78)'; k = RR.textWidth(txt, 2) + 12; ctx.fillRect(RR.W / 2 - k / 2, 27, k, 16);
        RR.text(ctx, txt, RR.W / 2, 30, 2, '#ffffff', 0.5);
        k = match.roundTicks / 60; x = match.challenge.medals;
        RR.text(ctx, 'GOLD ' + x[0] + 's  SILVER ' + x[1] + 's', RR.W / 2, 46, 1, k <= x[0] ? '#ffd24a' : (k <= x[1] ? '#d8e0f0' : '#c07840'), 0.5, '#141a24');
      }
      // banners
      if (match.state === 'countdown') {
        k = match.timer; txt = k > 70 ? '3' : (k > 40 ? '2' : '1'); big = 9 - ((k - 10) % 30) / 12;
        RR.text(ctx, 'ROUND ' + match.round, RR.W / 2, 96, 3, '#ffffff', 0.5, '#141a24');
        RR.text(ctx, txt, RR.W / 2, 140, Math.max(6, Math.round(big)), '#ffd24a', 0.5, '#141a24');
      } else if (match.bannerT > 0 && match.state === 'play') {
        RR.text(ctx, match.banner, RR.W / 2, 140, 6, (match.bannerT & 4) ? '#ffd24a' : '#ffffff', 0.5, '#141a24');
      } else if (match.state === 'roundover') {
        ctx.fillStyle = 'rgba(10,14,22,0.6)'; ctx.fillRect(0, 118, RR.W, 84);
        if (match.roundWinner < 0) RR.text(ctx, 'DRAW! NOBODY SCORES', RR.W / 2, 148, 4, '#ffffff', 0.5, '#141a24');
        else {
          p = w.players[match.roundWinner]; col = RR.COLORS[p.color % RR.COLORS.length].body;
          RR.text(ctx, p.name, RR.W / 2, 128, 5, col, 0.5, '#141a24');
          RR.text(ctx, match.matchWinner >= 0 ? 'IS THE POND CHAMPION!' : 'WINS THE ROUND!', RR.W / 2, 164, 3, '#ffffff', 0.5, '#141a24');
          RR.text(ctx, match.scores.join('  -  '), RR.W / 2, 186, 2, '#ffd24a', 0.5, '#141a24');
        }
      }
    },

    // animated swamp backdrop for menus
    menuBg: function (ctx, t) {
      var c, g, i, x, y, rnd;
      if (!menuCache) {
        menuCache = mk(RR.W, RR.H); c = menuCache.getContext('2d'); rnd = RR.makeRng(77);
        g = c.createLinearGradient(0, 0, 0, RR.H); g.addColorStop(0, '#0b1430'); g.addColorStop(0.6, '#16404a'); g.addColorStop(1, '#0e2a2a'); c.fillStyle = g; c.fillRect(0, 0, RR.W, RR.H);
        for (i = 0; i < 90; i++) { c.fillStyle = '#ffffff'; c.globalAlpha = 0.2 + rnd() * 0.6; c.fillRect(Math.floor(rnd() * RR.W), Math.floor(rnd() * 180), 1, 1); } c.globalAlpha = 1;
        RR.disc(c, 540, 64, 30, '#f4f0c8'); RR.disc(c, 528, 56, 6, '#dcd8a8'); RR.disc(c, 552, 76, 4, '#dcd8a8');
        for (i = 0; i < 12; i++) { x = Math.floor(rnd() * RR.W); y = 120 + Math.floor(rnd() * 60); c.fillStyle = '#0c2430'; c.fillRect(x, y, 30 + rnd() * 50, 240); RR.disc(c, x + 20, y, 26, '#0c2430'); }
        c.fillStyle = '#0a2a30'; c.fillRect(0, 270, RR.W, 90); c.fillStyle = '#12404a'; for (i = 0; i < 40; i++) c.fillRect(Math.floor(rnd() * RR.W), 274 + Math.floor(rnd() * 80), 14 + rnd() * 30, 1);
        for (i = 0; i < 9; i++) { x = 30 + i * 72 + Math.floor(rnd() * 20); y = 290 + Math.floor(rnd() * 50); c.fillStyle = '#1c6a3a'; c.fillRect(x - 12, y, 24, 4); c.fillStyle = '#2c9a4a'; c.fillRect(x - 11, y, 22, 2); c.fillStyle = '#0a2a30'; c.fillRect(x, y, 3, 2); if (rnd() < 0.4) { c.fillStyle = '#ff8ab0'; c.fillRect(x - 6, y - 3, 4, 3); } }
        for (i = 0; i < 40; i++) { x = Math.floor(rnd() * RR.W); y = 230 + Math.floor(rnd() * 40); c.fillStyle = '#16503a'; c.fillRect(x, y, 2, 50); c.fillStyle = '#6a4a2a'; if (rnd() < 0.4) c.fillRect(x - 1, y - 8, 4, 9); }
      }
      ctx.drawImage(menuCache, 0, 0);
      for (i = 0; i < 14; i++) {
        x = (i * 53 + Math.sin(t * 0.011 + i * 2.1) * 30 + 640) % 640; y = 150 + ((i * 37) % 130) + Math.sin(t * 0.017 + i) * 12;
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.03 + i * 1.7)); ctx.fillStyle = '#eaff7a'; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/story-art.js ---- */
/* RIBBIT RUMBLE - story mode drawing: the rescue chopper, rope and ladder, cages, power crates, the landing pad,
 * superpower effects, toad alerts and the story HUD. Original procedural pixel art. */
(function (root) {
  'use strict';
  var RR = root.RR, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS, OL = '#141a24';

  function rr(ctx, list) { var i, r; for (i = 0; i < list.length; i++) { r = list[i]; ctx.fillStyle = r[4]; ctx.fillRect(r[0], r[1], r[2], r[3]); } }

  // ------------------------------------------------------------------ the LILY-1 rescue chopper (centre of the cabin at x, y)
  var HB = '#4f7a3a', HD = '#33522a', HL = '#77a858', HG = '#8fe0ff', HGL = '#e0fbff', HY = '#ffd24a', HM = '#8d93a6', HMD = '#4a4f63', FROG = '#5fd23c';
  var HELI = [
    // tail boom and fin
    [-60, -6, 40, 8, OL], [-59, -5, 38, 6, HB], [-59, -1, 38, 2, HD], [-50, -5, 3, 6, HY], [-42, -5, 3, 6, HY],
    [-65, -19, 10, 17, OL], [-64, -18, 8, 15, HB], [-64, -18, 2, 15, HL],
    // cabin
    [-22, -12, 44, 24, OL], [-24, -10, 48, 20, OL], [-21, -11, 42, 22, HB], [-23, -9, 46, 18, HB], [-21, -11, 42, 3, HL], [-23, 6, 46, 3, HD], [-21, 9, 42, 2, HD],
    // nose and cockpit glass
    [18, -10, 14, 18, OL], [30, -7, 5, 13, OL], [19, -9, 12, 12, HG], [30, -6, 4, 9, HG], [19, 3, 14, 4, HB], [19, 6, 13, 1, HD],
    // the pilot (a frog in a headset)
    [22, -5, 7, 6, FROG], [22, -7, 3, 3, '#ffffff'], [26, -7, 3, 3, '#ffffff'], [23, -6, 1, 1, OL], [27, -6, 1, 1, OL], [21, -7, 1, 5, HMD], [21, -8, 9, 1, HMD],
    [21, -8, 0, 0, OL], [24, -1, 3, 1, '#2a7a2c'],
    [20, -8, 5, 2, HGL], [20, -6, 2, 3, HGL],
    // open side door with the door gunner
    [-13, -8, 17, 15, '#16201a'], [-9, -4, 8, 7, FROG], [-9, -6, 3, 3, '#ffffff'], [-5, -6, 3, 3, '#ffffff'], [-8, -5, 1, 1, OL], [-4, -5, 1, 1, OL], [-10, -7, 10, 2, '#3a5a2a'],
    // lily-pad emblem
    [-21, -4, 6, 6, OL], [-20, -3, 4, 4, '#2c9a4a'], [-18, -3, 2, 2, HB],
    // rotor mast, exhaust
    [-4, -16, 8, 5, OL], [-3, -15, 6, 4, HM], [-10, -14, 6, 2, '#2a2f3a'],
    // skids
    [-13, 11, 3, 6, OL], [10, 11, 3, 6, OL], [-12, 11, 1, 6, HM], [11, 11, 1, 6, HM], [-23, 16, 48, 3, OL], [-22, 17, 46, 1, HM], [24, 13, 3, 4, OL]
  ];
  RR.drawHeli = function (ctx, x, y, o) {
    var t = o.t || 0, k, a, span, i;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (o.tilt) ctx.rotate(o.tilt); if (o.dir < 0) ctx.scale(-1, 1);
    if (o.scale) ctx.scale(o.scale, o.scale);
    // tail rotor (a spinning blade over a blur disc)
    ctx.globalAlpha = 0.25; RR.disc(ctx, -60, -9, 8, '#d8e0f0'); ctx.globalAlpha = 1;
    a = t * 0.9;
    for (i = -7; i <= 7; i++) { ctx.fillStyle = HMD; ctx.fillRect(Math.round(-60 + Math.cos(a) * i), Math.round(-9 + Math.sin(a) * i), 2, 2); }
    rr(ctx, HELI);
    if (o.gun) { ctx.fillStyle = OL; ctx.fillRect(-1, 0, 13, 4); ctx.fillStyle = HM; ctx.fillRect(0, 1, 12, 2); if (o.flash) { ctx.fillStyle = '#fff6c9'; ctx.fillRect(12, -1, 4, 6); ctx.fillStyle = HY; ctx.fillRect(15, 0, 3, 4); } }
    // blinking lights
    if ((t % 40) < 6) { ctx.fillStyle = '#ff4a4a'; ctx.fillRect(-64, -21, 3, 3); }
    if ((t % 40) >= 20 && (t % 40) < 26) { ctx.fillStyle = '#7dff4a'; ctx.fillRect(33, 4, 2, 2); }
    // main rotor: two blades seen edge-on, plus a faint blur of the whole disc
    ctx.globalAlpha = 0.22; ctx.fillStyle = '#e8ecf5'; ctx.fillRect(-60, -20, 120, 2); ctx.globalAlpha = 1;
    for (k = 0; k < 2; k++) {
      span = Math.round(58 * Math.abs(Math.cos(t * 0.55 + k * Math.PI / 2)));
      ctx.fillStyle = OL; ctx.fillRect(-span, -20, span * 2, 3); ctx.fillStyle = HMD; ctx.fillRect(-span + 1, -19, Math.max(0, span * 2 - 2), 1);
    }
    ctx.fillStyle = OL; ctx.fillRect(-4, -21, 8, 3); ctx.fillStyle = HM; ctx.fillRect(-3, -20, 6, 1);
    ctx.restore();
  };

  // dragonfly bomber for CAPTAIN CROAK's strike
  function drawBomber(ctx, x, y, dir, t) {
    var f = Math.round(Math.sin(t * 0.9) * 3), i;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (dir < 0) ctx.scale(-1, 1);
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#c8f0ff';
    ctx.fillRect(-10, -9 + f, 18, 3); ctx.fillRect(-14, -6 + f, 14, 2); ctx.fillRect(-10, 5 - f, 18, 3); ctx.fillRect(-14, 4 - f, 14, 2);
    ctx.globalAlpha = 1;
    for (i = 0; i < 7; i++) { ctx.fillStyle = OL; ctx.fillRect(-36 + i * 4, -2, 5, 4); ctx.fillStyle = i % 2 ? '#3fb4ff' : '#1c5fa8'; ctx.fillRect(-35 + i * 4, -1, 4, 2); }
    ctx.fillStyle = OL; ctx.fillRect(-8, -4, 18, 9); ctx.fillStyle = '#2a7ad0'; ctx.fillRect(-7, -3, 16, 7); ctx.fillStyle = '#6ac8ff'; ctx.fillRect(-7, -3, 16, 2);
    RR.disc(ctx, 13, 0, 5, OL); RR.disc(ctx, 13, 0, 4, '#3fb4ff'); RR.disc(ctx, 15, -2, 2, '#ffd24a'); RR.disc(ctx, 15, 2, 2, '#ffd24a');
    ctx.fillStyle = FROG; ctx.fillRect(-2, -8, 6, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -10, 2, 2); ctx.fillRect(2, -10, 2, 2);
    ctx.restore();
  }

  RR.drawBomber = drawBomber;
  function drawCage(ctx, c, tick) {
    var x = Math.round(c.x), y = Math.round(c.y), k, bob = (Math.floor((tick + c.x) / 12) % 2), help = ((tick + c.x * 3) % 150) < 60;
    if (c.open) return;
    RR.drawFrog(ctx, x, y - 3, { dir: Math.sin(tick * 0.02 + c.x) > 0 ? 1 : -1, color: c.color, skin: 0, hat: 0, pose: bob ? 'idle' : 'jump', t: tick, croak: help ? Math.abs(Math.sin(tick * 0.2)) * 0.6 : 0 });
    ctx.fillStyle = OL; ctx.fillRect(x - 11, y - 4, 22, 4); ctx.fillRect(x - 11, y - 24, 22, 4);
    ctx.fillStyle = '#c8a050'; ctx.fillRect(x - 10, y - 3, 20, 2); ctx.fillRect(x - 10, y - 23, 20, 2);
    for (k = -9; k <= 7; k += 4) { ctx.fillStyle = OL; ctx.fillRect(x + k - 1, y - 21, 3, 18); ctx.fillStyle = '#c8a050'; ctx.fillRect(x + k, y - 21, 1, 18); ctx.fillStyle = '#7a5a2a'; ctx.fillRect(x + k, y - 15, 1, 1); ctx.fillRect(x + k, y - 9, 1, 1); }
    ctx.fillStyle = OL; ctx.fillRect(x - 3, y - 13, 6, 6); ctx.fillStyle = '#ffd24a'; ctx.fillRect(x - 2, y - 12, 4, 4); ctx.fillStyle = OL; ctx.fillRect(x - 1, y - 11, 2, 2);
    if (help) RR.text(ctx, 'HELP!', x, y - 36 - bob, 1, '#ffffff', 0.5, OL);
  }
  function drawCrate(ctx, c, tick) {
    var x = Math.round(c.x) - 5, y = Math.round(c.y) + Math.round(Math.sin(tick * 0.08 + c.x) * 1);
    ctx.fillStyle = OL; ctx.fillRect(x - 1, y - 1, 12, 12); ctx.fillStyle = '#3a4258'; ctx.fillRect(x, y, 10, 10); ctx.fillStyle = '#5a6478'; ctx.fillRect(x, y, 10, 2);
    ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 5, y + 1, 2, 3); ctx.fillRect(x + 3, y + 4, 4, 2); ctx.fillRect(x + 3, y + 6, 2, 3);
    if (((tick + c.x) % 50) < 8) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 8, y - 3, 1, 3); ctx.fillRect(x + 7, y - 2, 3, 1); }
  }
  function drawPad(ctx, s, tick) {
    var x = Math.round(s.pad.x), y = Math.round(s.pad.y), k, f;
    ctx.fillStyle = OL; ctx.fillRect(x - 18, y - 4, 36, 4); ctx.fillStyle = '#5a6478'; ctx.fillRect(x - 17, y - 3, 34, 2);
    for (k = -15; k < 15; k += 6) { ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + k, y - 3, 3, 2); }
    ctx.fillStyle = OL; ctx.fillRect(x + 19, y - 28, 3, 28); ctx.fillStyle = '#c8ccd8'; ctx.fillRect(x + 20, y - 28, 1, 28);
    f = Math.round(Math.sin(tick * 0.15) * 2);
    ctx.fillStyle = '#ff8a3c'; ctx.fillRect(x + 22, y - 28, 8, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 25, y - 28 + (f > 0 ? 1 : 0), 3, 3); ctx.fillStyle = '#ff8a3c'; ctx.fillRect(x + 28, y - 27 + f, 5, 2);
    if (s.state === 'extract' || s.state === 'leaving') for (k = 0; k < 7; k++) {   // red smoke flare
      f = ((tick * 0.6 + k * 11) % 70) / 70;
      ctx.globalAlpha = (1 - f) * 0.6; RR.disc(ctx, x - 8 + Math.sin(tick * 0.05 + k) * 4 + f * 10, y - 4 - f * 70, 2 + f * 6, k % 2 ? '#ff4a4a' : '#ff8a8a'); ctx.globalAlpha = 1;
    }
    else if (!s.extracting && s.level.final && !s.boss) { RR.text(ctx, 'LANDING PAD', x, y - 46 - ((tick >> 4) & 1), 1, '#ffd24a', 0.5, OL); }
  }
  function exitY(w) {
    var r, t, b;
    for (r = ROWS - 2; r >= 0; r--) { t = w.tile(COLS - 1, r); b = w.tile(COLS - 1, r + 1); if (!RR.isSolidTile(t) && (RR.isSolidTile(b) || RR.isOneWayTile(b))) return (r + 1) * T; }
    return 17 * T;
  }

  // drawn under the frogs: rope / ladder, cages, crates, the pad, exit arrows, sniper sights
  RR.storyBack = function (ctx, s) {
    var w = s.world, h = s.heli, i, k, y, top, e, a, x1, t;
    if (s.pad) drawPad(ctx, s, w.tick);
    for (i = 0; i < s.cages.length; i++) drawCage(ctx, s.cages[i], w.tick);
    for (i = 0; i < s.crates.length; i++) if (!s.crates[i].taken) drawCrate(ctx, s.crates[i], w.tick);
    if (!s.level.final && (s.state === 'play' || s.state === 'zonein')) {
      y = exitY(w) - 12; k = (w.tick >> 3) % 3;
      for (i = 0; i < 3; i++) { ctx.globalAlpha = i === k ? 1 : 0.35; RR.text(ctx, '>', RR.W - 22 + i * 6, y, 2, '#ffd24a', 0, OL); }
      ctx.globalAlpha = 1; RR.text(ctx, 'GO!', RR.W - 6, y - 12, 1, '#ffffff', 1, OL);
    }
    if (h.state !== 'off' && h.rope > 0) {
      top = Math.round(h.y + 12); x1 = Math.round(h.x);
      if (h.job === 'extract') {
        for (k = 0; k < h.rope; k += 1) { y = top + k; a = Math.round(Math.sin(w.tick * 0.06 + k * 0.05) * k / 60); ctx.fillStyle = OL; ctx.fillRect(x1 - 6 + a, y, 3, 1); ctx.fillRect(x1 + 4 + a, y, 3, 1); ctx.fillStyle = '#c8a060'; ctx.fillRect(x1 - 5 + a, y, 1, 1); ctx.fillRect(x1 + 5 + a, y, 1, 1); if (k % 6 === 3) { ctx.fillStyle = OL; ctx.fillRect(x1 - 5 + a, y - 1, 11, 3); ctx.fillStyle = '#e0b870'; ctx.fillRect(x1 - 4 + a, y, 9, 1); } }
        if (h.rope >= h.len && (w.tick & 16)) RR.text(ctx, 'GRAB THE LADDER!', x1, top + h.rope + 8, 1, '#7dff4a', 0.5, OL);
      } else {
        ctx.fillStyle = OL; ctx.fillRect(x1 - 1, top, 3, h.rope); ctx.fillStyle = '#d8b070'; ctx.fillRect(x1, top, 1, h.rope);
        ctx.fillStyle = OL; ctx.fillRect(x1 - 2, top + h.rope - 2, 5, 4); ctx.fillStyle = HM; ctx.fillRect(x1 - 1, top + h.rope - 1, 3, 2);
      }
    }
    for (i = 0; i < s.marks.length; i++) {      // the general's crosshairs: get off the marked spot
      e = s.marks[i]; y = s.groundBelow(e.x) - 3; x1 = Math.round(e.x); a = (w.tick & 4) ? '#ff3030' : '#ffd24a'; k = 9 - Math.round(Math.min(1, e.t / 20) * 4);
      ctx.fillStyle = OL; ctx.fillRect(x1 - k - 1, y - 1, k * 2 + 3, 3); ctx.fillStyle = a; ctx.fillRect(x1 - k, y, k * 2 + 1, 1); ctx.fillRect(x1, y - k, 1, k * 2 + 1);
      ctx.globalAlpha = 0.25; ctx.fillStyle = '#ff3030'; ctx.fillRect(x1 - 14, y - 40, 29, 40); ctx.globalAlpha = 1;
    }
    for (i = s.n; i < w.players.length; i++) {   // sniper laser sight warns you before the shot
      e = w.players[i];
      if (e.dead || e.toad !== 's' || !e.ai || !e.ai.target || e.ai.aim <= 0) continue;
      t = e.ai.target; a = Math.min(1, e.ai.aim / 46);
      ctx.globalAlpha = 0.25 + a * 0.6; ctx.fillStyle = '#ff3030';
      y = Math.round(e.y + 6); x1 = Math.round(t.x + t.w / 2);
      ctx.fillRect(Math.min(e.x + e.w / 2, x1), y, Math.abs(x1 - (e.x + e.w / 2)), 1);
      if (a > 0.8 && (w.tick & 2)) { ctx.fillRect(x1 - 2, y - 2, 5, 5); }
      ctx.globalAlpha = 1;
    }
  };

  // drawn over the frogs: the chopper, power effects, shields, toad alerts, pop-up words
  RR.storyFront = function (ctx, s) {
    var w = s.world, h = s.heli, i, f, a, p, e, k, x, y, rnd, pts;
    for (i = 0; i < s.fx.length; i++) {
      f = s.fx[i]; a = 1 - f.t / f.life;
      if (f.kind === 'ghost') { ctx.globalAlpha = a * 0.45; RR.drawFrog(ctx, f.x, f.y, { dir: f.face, color: f.color, skin: f.skin, hat: f.hat, pose: 'run', t: f.t }); ctx.globalAlpha = 1; }
      else if (f.kind === 'ring') {
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = f.col; ctx.lineWidth = 2; ctx.translate(f.x, f.y); if (f.flat) ctx.scale(1, 0.22);
        ctx.beginPath(); ctx.arc(0, 0, Math.max(1, f.r * (1 - a * a)), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      } else if (f.kind === 'bolt') {
        rnd = RR.makeRng(f.seed + 1); pts = []; y = -10; x = f.x + (rnd() - 0.5) * 20;
        while (y < f.y) { pts.push(x, y); y += 12; x += (rnd() - 0.5) * 14; } pts.push(f.x, f.y);
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      } else if (f.kind === 'plane') drawBomber(ctx, f.x, f.y, f.dir, f.t);
    }
    for (i = 0; i < s.n; i++) {
      p = w.players[i];
      if (p.dead || p.inHeli) continue;
      if (p.shieldT > 0 && (p.shieldT > 60 || (w.tick & 4))) {
        ctx.save(); ctx.globalAlpha = 0.18; RR.disc(ctx, p.x + p.w / 2, p.y + p.h / 2 - 1, 14, '#9fe8ff'); ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#c8f4ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x + p.w / 2, p.y + p.h / 2 - 1, 14 + Math.sin(w.tick * 0.2) * 0.8, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      if (p.safeT > 0 && (w.tick & 4) && !(p.shieldT > 0)) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, p.w + 2, p.h + 2); ctx.globalAlpha = 1; }
      if (s.n > 1 && !p.onRope) RR.text(ctx, 'P' + (i + 1), p.x + p.w / 2, p.y - 18, 1, RR.COLORS[p.color].light, 0.5, OL);
    }
    for (i = s.n; i < w.players.length; i++) {
      e = w.players[i];
      if (e.dead || !e.ai) continue;
      y = e.y - (e.scale ? 34 : 18);
      if (e.ai.alertT > 0) RR.text(ctx, '!', e.x + e.w / 2, y - (e.ai.alertT > 32 ? 40 - e.ai.alertT : 0), 2, (w.tick & 4) ? '#ff4040' : '#ffd24a', 0.5, OL);
      else if (e.ai.huhT > 0) RR.text(ctx, '?', e.x + e.w / 2, y, 2, '#ffffff', 0.5, OL);
    }
    if (h.state !== 'off') RR.drawHeli(ctx, h.x, h.y, { t: w.tick, tilt: h.tilt, dir: 1, gun: h.state === 'hover', flash: h.flash > 0 });
    for (i = 0; i < s.pops.length; i++) { f = s.pops[i]; ctx.globalAlpha = Math.min(1, (70 - f.t) / 20); RR.text(ctx, f.txt, f.x, f.y - f.t * 0.4, 1, f.col, 0.5, OL); ctx.globalAlpha = 1; }
  };

  // ------------------------------------------------------------------ HUD
  RR.storyHud = function (ctx, s) {
    var w = s.world, n = s.n, i, p, H, c, x, k, bw = 150, gap = (RR.W - n * bw) / (n + 1), txt, b, a;
    for (i = 0; i < n; i++) {
      p = w.players[i]; H = RR.HEROES[p.heroI]; c = RR.COLORS[p.color % RR.COLORS.length]; x = Math.round(gap + i * (bw + gap));
      ctx.fillStyle = 'rgba(10,14,22,0.8)'; ctx.fillRect(x, 3, bw, 25); ctx.fillStyle = c.body; ctx.fillRect(x, 3, 3, 25); ctx.fillRect(x, 27, bw, 1);
      ctx.globalAlpha = p.dead && !p.inHeli ? 0.35 : 1;
      RR.drawFrog(ctx, x + 14, 24, { dir: 1, color: p.color, skin: p.skin, hat: p.hat, pose: 'idle', t: w.tick });
      ctx.globalAlpha = 1;
      RR.text(ctx, H.name, x + 26, 5, 1, c.light, 0);
      if (n > 1) RR.text(ctx, 'P' + (i + 1), x + bw - 4, 5, 1, '#8fa0b8', 1);
      if (p.out) RR.text(ctx, 'OUT OF LIVES', x + 26, 13, 1, '#ff6070', 0);
      else if (p.pending || (p.dead && !p.inHeli)) RR.text(ctx, 'CHOPPER INCOMING', x + 26, 13, 1, (w.tick & 16) ? '#ffd24a' : '#ffffff', 0);
      else {
        RR.text(ctx, 'Y: ' + H.powerName, x + 26, 13, 1, p.powerT > 0 ? '#ffffff' : '#9fe8ff', 0);
        for (k = 0; k < 5; k++) { ctx.fillStyle = k < p.charges ? '#ffd24a' : '#3a4258'; ctx.fillRect(x + 26 + k * 7, 21, 5, 4); if (k < p.charges) { ctx.fillStyle = '#fff6c9'; ctx.fillRect(x + 26 + k * 7, 21, 5, 1); } }
      }
    }
    // lives, mission, score
    ctx.fillStyle = 'rgba(10,14,22,0.8)'; ctx.fillRect(4, RR.H - 22, 166, 18);
    RR.drawFrog(ctx, 14, RR.H - 6, { dir: 1, color: 0, skin: 0, hat: 13, pose: 'idle', t: 0 });
    RR.text(ctx, 'X ' + s.lives, 24, RR.H - 17, 2, s.lives > 0 ? '#ffffff' : '#ff6070', 0);
    RR.text(ctx, 'TOADS ' + s.stats.kills + '  FREED ' + s.stats.rescued, 72, RR.H - 15, 1, '#c8d4e8', 0);
    txt = s.mission.name + '  ' + (s.zone + 1) + '/' + s.mission.zones.length;
    ctx.fillStyle = 'rgba(10,14,22,0.8)'; k = RR.textWidth(txt, 1) + 10; ctx.fillRect(RR.W - 4 - k, RR.H - 15, k, 11);
    RR.text(ctx, txt, RR.W - 9, RR.H - 12, 1, '#ffd24a', 1);
    // the general's health
    b = s.boss;
    if (b && !b.dead && b.ai && b.ai.target) {
      ctx.fillStyle = 'rgba(10,14,22,0.85)'; ctx.fillRect(RR.W / 2 - 122, 34, 244, 20);
      RR.text(ctx, 'GENERAL GRIMWART', RR.W / 2, 36, 1, '#d0b8f0', 0.5);
      ctx.fillStyle = '#3a2650'; ctx.fillRect(RR.W / 2 - 116, 45, 232, 6);
      ctx.fillStyle = b.hurtT > 0 ? '#ffffff' : '#ff4f7b'; ctx.fillRect(RR.W / 2 - 116, 45, Math.round(232 * b.hp / b.maxHp), 6);
    }
    // banner
    if (s.bannerT > 0 && s.state !== 'won' && s.state !== 'failed' && s.state !== 'brief') {
      a = Math.min(1, s.bannerT / 20); ctx.globalAlpha = a;
      k = Math.max(RR.textWidth(s.banner, 4), RR.textWidth(s.sub, 1)) + 30;
      ctx.fillStyle = 'rgba(10,14,22,0.6)'; ctx.fillRect(RR.W / 2 - k / 2, 92, k, s.sub ? 48 : 36);
      RR.text(ctx, s.banner, RR.W / 2, 98, 4, (s.bannerT & 8) ? '#ffd24a' : '#ffffff', 0.5, OL);
      if (s.sub) RR.text(ctx, s.sub, RR.W / 2, 128, 1, '#c8d4e8', 0.5, OL);
      ctx.globalAlpha = 1;
    }
    // zone change fade
    if (s.state === 'zoneout') { ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, (36 - s.timer) / 30) + ')'; ctx.fillRect(0, 0, RR.W, RR.H); }
    else if (s.state === 'zonein' && s.timer > 20) { ctx.fillStyle = 'rgba(0,0,0,' + ((s.timer - 20) / 20) + ')'; ctx.fillRect(0, 0, RR.W, RR.H); }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/hero-cine.js ---- */
/* RIBBIT RUMBLE - the full-screen NEW HERO scene: the frog storms in as a shadow, is revealed, and shows off its superpower */
(function (root) {
  'use strict';
  var RR = root.RR, W = RR.W, H = RR.H, OL = '#0b0f18', buf = null, bx;
  var C = RR.CINE;

  function ease(p) { p = RR.clamp(p, 0, 1); return 1 - (1 - p) * (1 - p) * (1 - p); }
  function frog(ctx, hero, x, y, s, o) {
    var k, a = { dir: 1, color: hero.color, skin: hero.skin, hat: hero.hat, pose: 'idle', t: 10, item: RR.WEAPONS[hero.gun] };
    for (k in o) a[k] = o[k];
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(s, s); RR.drawFrog(ctx, 0, 0, a); ctx.restore();
  }
  function shadowFrog(ctx, hero, x, y, s, o, col) {
    if (!buf) { buf = document.createElement('canvas'); buf.width = W; buf.height = H; bx = buf.getContext('2d'); }
    bx.globalCompositeOperation = 'source-over'; bx.clearRect(0, 0, W, H); bx.imageSmoothingEnabled = false;
    frog(bx, hero, x, y, s, o);
    bx.globalCompositeOperation = 'source-in'; bx.fillStyle = col; bx.fillRect(0, 0, W, H);
    ctx.drawImage(buf, 0, 0);
  }
  function ring(ctx, x, y, r, w, col, flat) {
    if (r <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, flat || 1); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  function boom(ctx, x, y, t) {   // a chunky explosion, t = 0..24
    if (t < 0 || t > 24) return;
    var r = 8 + t * 2.2; ctx.globalAlpha = 1 - t / 26;
    RR.disc(ctx, Math.round(x), Math.round(y), Math.round(r), '#ff7a2a'); RR.disc(ctx, Math.round(x), Math.round(y - 4), Math.round(r * 0.7), '#ffd24a'); if (t < 10) RR.disc(ctx, Math.round(x), Math.round(y - 6), Math.round(r * 0.45), '#ffffff');
    ctx.globalAlpha = 1;
  }

  // hi: hero number, t: 0..C.life, n: how many heroes are unlocked now
  RR.drawHeroCine = function (ctx, hi, t, n) {
    var hero = RR.HEROES[hi], c = RR.COLORS[hero.color], i, k, x, y, a, u = t - C.power, r = t - C.reveal, out = C.life - t, pw = hero.power;
    var fx = -170 + 360 * ease((t - 8) / 26), fy = 322, s = 11, pose = t < 34 ? 'run' : 'idle', alpha = 1, shake = 0, o = {}, front = null, size, wipe;
    if (r >= 0 && r < 12) shake = 6 - r / 2;
    // ---- the superpower moves the frog itself
    if (u >= 0) {
      if (pw === 'dash') { k = u % 46; x = fx; if (k < 14) fx += k * k * 4; else if (k < 30) fx = -190 + (x + 190) * ease((k - 14) / 16); pose = k < 30 ? 'run' : 'idle'; o.dashing = k < 30; }
      else if (pw === 'slam') { if (u < 20) { fy -= u * u * 1.0; pose = 'jump'; } else if (u < 30) { fy = -60 + (u - 20) * 38.2; pose = 'fall'; } else { pose = u < 44 ? 'land' : 'idle'; shake = Math.max(shake, 12 - (u - 30) * 0.6); } }
      else if (pw === 'vanish') { alpha = 0.12 + 0.88 * Math.abs(Math.cos(Math.min(u, 88) * Math.PI / 44)); }
      else if (pw === 'quake') { o.croak = 0.5 + 0.5 * Math.abs(Math.sin(u * 0.16)); shake = Math.max(shake, u < 90 ? 4 : 0); }
      else if (pw === 'thunder') { o.aimUp = true; o.croak = u < 60 ? 0.8 : 0; }
      else if (pw === 'strike') { shake = Math.max(shake, u > 26 && u < 80 ? 3 : 0); }
    }
    if (!(RR.settings && RR.settings.shake > 0)) shake = 0;

    ctx.save();
    // ---- wipe in / wipe out along a slanted edge
    wipe = t < 14 ? ease(t / 14) : 1;
    ctx.beginPath();
    if (out < 14) { x = (1 - out / 14) * (W + 140) - 70; ctx.moveTo(x + 70, 0); ctx.lineTo(W + 80, 0); ctx.lineTo(W + 80, H); ctx.lineTo(x - 70, H); }
    else { x = wipe * (W + 140) - 70; ctx.moveTo(-80, 0); ctx.lineTo(x + 70, 0); ctx.lineTo(x - 70, H); ctx.lineTo(-80, H); }
    ctx.closePath(); ctx.clip();
    if (shake > 0) ctx.translate(Math.round(Math.sin(t * 2.3) * shake), Math.round(Math.cos(t * 3.1) * shake));
    // ---- backdrop: slanted bands in the hero's colours, a turning sunburst, speed lines
    ctx.fillStyle = OL; ctx.fillRect(-20, -20, W + 40, H + 40);
    for (i = -3; i < 12; i++) {
      x = i * 80 + (t * 3) % 160; ctx.fillStyle = i & 1 ? c.dark : OL; ctx.globalAlpha = r >= 0 ? 0.75 : 0.35;
      if (((i % 2) + 2) % 2) { ctx.beginPath(); ctx.moveTo(x + 70, -20); ctx.lineTo(x + 150, -20); ctx.lineTo(x + 10, H + 20); ctx.lineTo(x - 70, H + 20); ctx.fill(); }
    }
    if (r >= 0) {
      ctx.globalAlpha = 0.34; ctx.fillStyle = c.body;
      for (i = 0; i < 12; i++) { a = i * Math.PI / 6 + t * 0.006; ctx.beginPath(); ctx.moveTo(190, 210); ctx.lineTo(190 + Math.cos(a) * 620, 210 + Math.sin(a) * 620); ctx.lineTo(190 + Math.cos(a + 0.24) * 620, 210 + Math.sin(a + 0.24) * 620); ctx.fill(); }
    }
    ctx.globalAlpha = 0.5; ctx.fillStyle = c.light;
    for (i = 0; i < 26; i++) { x = W - ((RR.hash2(i, 5) * W + t * (9 + RR.hash2(i, 2) * 14)) % (W + 120)); ctx.fillRect(Math.round(x), Math.round(RR.hash2(i, 8) * H), 30 + Math.round(RR.hash2(i, 4) * 70), 1 + (i % 3 === 0 ? 1 : 0)); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(8,12,20,0.55)'; ctx.fillRect(-20, 322, W + 40, 60);

    // ---- effects behind the frog
    if (u >= 0) {
      if (pw === 'inferno') for (i = 0; i < 84; i++) {
        k = (u * 2.2 + RR.hash2(i, 1) * 90) % 90; a = RR.hash2(i, 3) * Math.PI * 2; x = 190 + Math.cos(a) * Math.min(250, u * 8) * (0.45 + RR.hash2(i, 6) * 0.65); y = 322 - k * 2.6; size = Math.round((1 - k / 90) * 28);
        if (size > 1) { RR.disc(ctx, Math.round(x), Math.round(y), size, i % 3 ? '#ff6a1a' : '#e02a1a'); RR.disc(ctx, Math.round(x), Math.round(y + 3), Math.round(size * 0.6), '#ffd24a'); }
      }
      if (pw === 'shield') { k = ease(u / 16); ctx.globalAlpha = 0.2; RR.disc(ctx, 190, 210, Math.round(165 * k), '#9fe8ff'); ctx.globalAlpha = 1; }
      if (pw === 'slam' && u >= 30) for (i = 0; i < 3; i++) ring(ctx, 190, 322, (u - 30 - i * 8) * 13, 8 - i * 2, i ? c.light : '#ffffff', 0.22);
      if (pw === 'quake') for (i = 0; i < 4; i++) { k = (u * 5 + i * 80) % 320; ctx.globalAlpha = 1 - k / 320; ring(ctx, 190, 250, k, 6, i & 1 ? c.light : '#ffffff'); } ctx.globalAlpha = 1;
      if (o.dashing) for (i = 4; i > 0; i--) { ctx.globalAlpha = 0.5 - i * 0.1; shadowFrog(ctx, hero, fx - i * 44, fy, s, { pose: 'run', t: t }, c.light); } ctx.globalAlpha = 1;
    }
    // ---- the frog: a shadow with a bright rim first, then in full colour
    o.pose = pose; o.t = pose === 'run' ? t : 10 + (t % 80);
    if (r < 0) {
      k = ease((t - 8) / 24); ctx.globalAlpha = 0.35; RR.disc(ctx, 190, 220, Math.round(190 * k), c.body); ctx.globalAlpha = 0.5; RR.disc(ctx, 190, 220, Math.round(130 * k), c.light); ctx.globalAlpha = 1;
      shadowFrog(ctx, hero, fx - 5, fy - 4, s, o, '#ffffff'); shadowFrog(ctx, hero, fx, fy, s, o, OL);
    }
    else { ctx.globalAlpha = alpha; if (alpha < 0.9) { shadowFrog(ctx, hero, fx, fy, s, o, c.body); } else { shadowFrog(ctx, hero, fx - 5, fy + 2, s, o, OL); frog(ctx, hero, fx, fy, s, o); } ctx.globalAlpha = 1; }
    // ---- effects in front
    if (u >= 0) {
      if (pw === 'strike') {
        for (i = 0; i < 3; i++) { ctx.save(); ctx.translate(-120 + u * 11 - i * 130, 66 + i * 26 + Math.sin(u * 0.2 + i) * 4); ctx.scale(2, 2); RR.drawBomber(ctx, 0, 0, 1, t); ctx.restore(); }
        for (i = 0; i < 7; i++) boom(ctx, 40 + i * 94, 318 - (i % 2) * 16, u - 26 - i * 7);
      } else if (pw === 'thunder') {
        for (i = 0; i < 4; i++) {
          k = (u + i * 13) % 34; if (k > 11) continue;
          x = 60 + RR.hash2(i, Math.floor((u + i * 13) / 34)) * 520; ctx.globalAlpha = 1 - k / 12;
          ctx.beginPath(); ctx.moveTo(x, 0); for (a = 1; a <= 8; a++) ctx.lineTo(x + (RR.hash2(a, i + Math.floor(u / 34)) - 0.5) * 70, a * 40); ctx.strokeStyle = '#6ad0ff'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
        }
      } else if (pw === 'shield') { k = ease(u / 16); ring(ctx, 190, 210, 165 * k + Math.sin(t * 0.2) * 2, 5, '#c8f4ff'); ctx.fillStyle = '#ffffff'; if (u > 12) { ctx.fillRect(86, 120, 12, 26); ctx.fillRect(98, 104, 14, 12); } }
      else if (pw === 'vanish') for (i = 0; i < 14; i++) { k = (u * 1.3 + i * 11) % 70; ctx.globalAlpha = 0.45 * (1 - k / 70); RR.disc(ctx, Math.round(190 + (RR.hash2(i, 4) - 0.5) * 230), Math.round(300 - k * 2.4), Math.round(10 + k * 0.3), c.light); ctx.globalAlpha = 1; }
    }
    ctx.restore();

    // ---- letterbox and words
    k = Math.round(24 * ease(t / 14) * ease(out / 14)); ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, k); ctx.fillRect(0, H - k, W, k);
    if (r >= 0 && out > 10) {
      x = 474; size = RR.textWidth(hero.name, 5) < 310 ? 5 : (RR.textWidth(hero.name, 4) < 310 ? 4 : 3); a = 1 + 2.6 * (1 - ease(r / 9));
      ctx.fillStyle = 'rgba(8,12,20,0.72)'; ctx.fillRect(Math.round(x - 162 * ease(r / 8)), 104, Math.round(324 * ease(r / 8)), 128);
      ctx.fillStyle = c.body; ctx.fillRect(Math.round(x - 162 * ease(r / 8)), 104, Math.round(324 * ease(r / 8)), 3); ctx.fillRect(Math.round(x - 162 * ease(r / 8)), 229, Math.round(324 * ease(r / 8)), 3);
      RR.text(ctx, 'NEW HERO!', x, 78, 3, (t & 8) ? '#ffd24a' : '#ffffff', 0.5, OL);
      ctx.save(); ctx.translate(x, 132); ctx.scale(a, a); RR.text(ctx, hero.name, 0, -size * 4, size, c.light, 0.5, OL); ctx.restore();
      if (r > 16) RR.text(ctx, 'WEAPON: ' + RR.WEAPONS[hero.gun].name, x, 164, 1, '#c8d4e8', 0.5, OL);
      if (u >= -8) { RR.text(ctx, 'Y: ' + hero.powerName, x, 184, 2, '#ffd24a', 0.5, OL); RR.text(ctx, hero.desc, x, 208, 1, '#ffffff', 0.5, OL); }
      for (i = 0; i < RR.HEROES.length; i++) { ctx.fillStyle = OL; ctx.fillRect(x - 64 + i * 16, 244, 12, 12); ctx.fillStyle = i < n ? RR.COLORS[RR.HEROES[i].color].body : '#2a3244'; ctx.fillRect(x - 63 + i * 16, 245, 10, 10); if (i === hi && (t & 8)) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 63 + i * 16, 245, 10, 10); } }
      if (t > C.skip) RR.text(ctx, 'A: SKIP', W - 10, H - 16, 1, '#8fa0b8', 1);
    }
    // ---- one soft flash on entry and one on the reveal
    a = t < 8 ? (8 - t) / 10 : (r >= 0 && r < 10 ? (10 - r) / 13 : 0);
    if (a > 0) { ctx.globalAlpha = a; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/audio.js ---- */
/* RIBBIT RUMBLE - fully synthesized audio (Web Audio API): sound effects + chiptune sequencer. No audio files. */
(function (root) {
  'use strict';
  var RR = root.RR;
  var ac = null, master = null, sfxG = null, musG = null, noiseBuf = null, timer = null;
  var track = null, wantTrack = null, step = 0, nextT = 0, voices = 0;
  var _ = null;
  // the one recorded sound: a duck quack (assets/sfx/quack.wav, cut from a free sound the user supplied). Synth fallback until it loads
  var quackBuf = null;
  function loadQuack() {
    try {
      var x = new root.XMLHttpRequest();
      x.open('GET', 'assets/sfx/quack.wav', true); x.responseType = 'arraybuffer';
      x.onload = function () {
        if (!ac || !x.response || (x.status && x.status !== 200)) return;
        try { ac.decodeAudioData(x.response, function (b) { quackBuf = b; }, function () { /* keep the synth quack */ }); } catch (e) { /* keep the synth quack */ }
      };
      x.send();
    } catch (e) { /* no file access: keep the synth quack */ }
  }
  function sample(buf, rate, vol) {
    if (!ac || voices > 40) return;
    var s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol;
    s.connect(g); g.connect(sfxG); s.start(ac.currentTime);
    voices++; s.onended = function () { voices--; };
  }

  function tone(type, f0, f1, dur, vol, delay, dest) {
    if (!ac || voices > 40) return;
    var t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxG); o.start(t); o.stop(t + dur + 0.03);
    voices++; o.onended = function () { voices--; };
  }
  function noise(dur, vol, freq, ftype, delay, dest, f1) {
    if (!ac || voices > 40) return;
    var t = ac.currentTime + (delay || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = ftype || 'lowpass'; f.frequency.setValueAtTime(freq || 2000, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || sfxG); s.start(t); s.stop(t + dur + 0.03);
    voices++; s.onended = function () { voices--; };
  }

  // a buzzy, nasal voice: a sawtooth (plus a square an octave down) through two vocal-tract style band filters.
  // pts: [[time, freq], ...] pitch contour; used for the duck quack
  function voice(pts, dur, vol, formants, delay) {
    if (!ac || voices > 40) return;
    var t = ac.currentTime + (delay || 0), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), mix = ac.createGain(), i, f;
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(pts[0][1], t); o2.frequency.setValueAtTime(pts[0][1] / 2, t);
    for (i = 1; i < pts.length; i++) { o.frequency.linearRampToValueAtTime(pts[i][1], t + pts[i][0]); o2.frequency.linearRampToValueAtTime(pts[i][1] / 2, t + pts[i][0]); }
    o.connect(mix); o2.connect(mix);
    for (i = 0; i < formants.length; i++) {
      f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(formants[i][0], t); f.Q.setValueAtTime(formants[i][1], t);
      if (formants[i][2]) f.frequency.linearRampToValueAtTime(formants[i][2], t + dur);
      mix.connect(f); f.connect(g);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.setValueAtTime(vol, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(sfxG); o.start(t); o2.start(t); o.stop(t + dur + 0.03); o2.stop(t + dur + 0.03);
    voices += 2; o.onended = function () { voices -= 2; };
  }

  var SFX = {
    menuMove: function () { tone('square', 520, 520, 0.045, 0.12); },
    confirm: function () { tone('square', 660, 660, 0.06, 0.14); tone('square', 990, 990, 0.09, 0.14, 0.06); },
    back: function () { tone('square', 440, 300, 0.1, 0.13); },
    join: function (p) { tone('triangle', 400 * p, 800 * p, 0.12, 0.25); tone('square', 800 * p, 1200 * p, 0.1, 0.1, 0.1); },
    jump: function () { tone('square', 280, 620, 0.11, 0.1); },
    jump2: function () { tone('square', 480, 980, 0.09, 0.1); tone('triangle', 720, 1400, 0.08, 0.12, 0.04); },
    land: function () { noise(0.06, 0.18, 500); },
    thud: function () { noise(0.09, 0.25, 300); tone('sine', 110, 60, 0.1, 0.25); },
    slide: function () { noise(0.22, 0.12, 3000, 'highpass'); },
    // B button: a duck's QUACK (default) or the frog's RIB-BIT (Settings > B BUTTON SOUND)
    croak: function (p) { if (RR.settings.croakSound === 'ribbit') SFX.ribbit(p); else SFX.quack(p); },
    // "QUA-ACK": nasal, buzzy, pitch rises a little then falls; the formants slide like a beak opening
    quack: function (p) {
      if (quackBuf) { sample(quackBuf, RR.clamp(p, 0.6, 1.7), 0.5); return; }
      voice([[0, 520 * p], [0.035, 610 * p], [0.12, 520 * p], [0.21, 360 * p]], 0.22, 0.4, [[1050 * p, 3, 1350 * p], [2300 * p, 5, 2700 * p], [520 * p, 2]]);
      noise(0.05, 0.1, 2600 * p, 'bandpass');
    },
    // "RIB-BIT": two raspy syllables made of fast pulses in the mid range (TV speakers cannot play the deep bass of a real frog)
    ribbit: function (p) {
      var i;
      for (i = 0; i < 5; i++) { tone('sawtooth', 430 * p, 360 * p, 0.024, 0.3, i * 0.026); tone('square', 215 * p, 180 * p, 0.024, 0.12, i * 0.026); }
      for (i = 0; i < 4; i++) { tone('sawtooth', 600 * p, 470 * p, 0.022, 0.3, 0.17 + i * 0.024); tone('square', 300 * p, 235 * p, 0.022, 0.12, 0.17 + i * 0.024); }
      noise(0.12, 0.08, 1400 * p, 'bandpass'); noise(0.1, 0.08, 1900 * p, 'bandpass', 0.17);
    },
    // soup's ready: three bubbly blubs and a little bell
    // story mode: chopper rotor thump (p = loudness), superpowers, rescue, toad alert
    rotor: function (p) { p = p || 1; noise(0.08, 0.13 * p, 260, 'lowpass', 0, null, 90); tone('sine', 74, 46, 0.07, 0.16 * p); },
    rope: function () { noise(0.18, 0.12, 2400, 'bandpass', 0, null, 900); },
    strike: function () { noise(0.9, 0.22, 600, 'bandpass', 0, null, 2600); tone('sawtooth', 120, 260, 0.8, 0.06); },
    dash: function () { noise(0.22, 0.2, 1200, 'bandpass', 0, null, 5000); tone('square', 300, 1200, 0.16, 0.1); },
    vanish: function () { [1600, 1200, 900, 600].forEach(function (f, i) { tone('sine', f, f * 0.8, 0.08, 0.12, i * 0.05); }); },
    shield: function () { tone('sine', 400, 1200, 0.3, 0.16); tone('triangle', 800, 1600, 0.4, 0.08, 0.1); },
    thunder: function () { noise(0.12, 0.5, 6000, 'highpass'); noise(0.9, 0.45, 300, 'lowpass', 0.04, null, 60); },
    quake: function () { tone('sine', 80, 30, 0.7, 0.55); noise(0.6, 0.4, 400, 'lowpass', 0, null, 60); },
    rescue: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone('square', f, f, 0.1, 0.13, i * 0.07); tone('triangle', f / 2, f / 2, 0.1, 0.16, i * 0.07); }); },
    alert: function () { tone('square', 880, 880, 0.05, 0.1); tone('square', 1320, 1320, 0.07, 0.1, 0.06); },
    stew: function () { var i; for (i = 0; i < 3; i++) tone('sine', 200 + i * 70, 520 + i * 110, 0.08, 0.3, i * 0.09); noise(0.05, 0.08, 900, 'bandpass', 0.05); tone('triangle', 1320, 1320, 0.32, 0.14, 0.32); tone('triangle', 1980, 1980, 0.22, 0.06, 0.32); },
    pickup: function () { tone('triangle', 520, 880, 0.08, 0.22); tone('triangle', 880, 1320, 0.07, 0.16, 0.06); },
    throw: function () { noise(0.1, 0.16, 1800, 'bandpass', 0, null, 4000); },
    empty: function () { tone('square', 1500, 1200, 0.025, 0.12); },
    pistol: function () { noise(0.09, 0.3, 3500); tone('square', 900, 180, 0.07, 0.16); },
    revolver: function () { noise(0.14, 0.38, 2600); tone('square', 520, 110, 0.11, 0.2); },
    mg: function () { noise(0.05, 0.22, 4200); tone('square', 640, 260, 0.04, 0.1); },
    shotgun: function () { noise(0.24, 0.45, 1700, 'lowpass', 0, null, 400); tone('sine', 190, 55, 0.2, 0.3); },
    sniper: function () { noise(0.32, 0.42, 5000, 'lowpass', 0, null, 300); tone('sawtooth', 1400, 90, 0.22, 0.18); },
    rocket: function () { noise(0.45, 0.3, 500, 'lowpass', 0, null, 3000); tone('sawtooth', 90, 320, 0.4, 0.14); },
    charge: function () { tone('sine', 300, 1900, 0.36, 0.16); },
    laser: function () { tone('sawtooth', 2000, 240, 0.26, 0.2); tone('square', 1000, 120, 0.26, 0.1); noise(0.12, 0.15, 6000, 'highpass'); },
    flame: function () { noise(0.1, 0.07, 900, 'bandpass'); },
    sword: function () { noise(0.1, 0.22, 2500, 'highpass', 0, null, 7000); },
    clang: function () { tone('square', 1800, 1500, 0.12, 0.14); tone('triangle', 2700, 2300, 0.15, 0.1); },
    crossbow: function () { tone('triangle', 900, 260, 0.07, 0.25); noise(0.04, 0.12, 3000, 'highpass'); },
    ricochet: function () { tone('square', 1300, 500, 0.09, 0.14); tone('sine', 700, 1500, 0.08, 0.12, 0.03); },
    ping: function () { tone('sine', 1700, 2300, 0.06, 0.1); },
    glove: function () { tone('triangle', 160, 620, 0.14, 0.26); noise(0.06, 0.14, 1500); },
    bonk: function () { tone('sine', 340, 120, 0.14, 0.34); noise(0.05, 0.2, 900); },
    slip: function () { tone('sine', 380, 1400, 0.28, 0.2); },
    pin: function () { tone('square', 2200, 2200, 0.03, 0.12); noise(0.3, 0.05, 6000, 'highpass'); },
    beep: function () { tone('square', 1900, 1900, 0.06, 0.16); tone('square', 1900, 1900, 0.06, 0.16, 0.1); },
    explosion: function () { noise(0.7, 0.7, 900, 'lowpass', 0, null, 80); tone('sine', 130, 30, 0.55, 0.5); noise(0.12, 0.3, 4000, 'highpass'); },
    die: function (p) { tone('square', 560 * p, 90 * p, 0.32, 0.18); noise(0.14, 0.2, 1400); tone('sawtooth', 150 * p, 70 * p, 0.22, 0.14, 0.1); },
    splash: function () { noise(0.4, 0.3, 1400, 'lowpass', 0, null, 300); tone('sine', 500, 140, 0.25, 0.14); },
    break: function () { noise(0.16, 0.3, 1300, 'bandpass'); tone('square', 220, 90, 0.08, 0.1); },
    crumble: function () { noise(0.3, 0.2, 500); },
    clank: function () { tone('square', 900, 700, 0.03, 0.05); },
    tele: function () { tone('sine', 1400, 240, 0.16, 0.16); tone('sine', 240, 1400, 0.16, 0.16, 0.12); },
    glass: function () { noise(0.3, 0.3, 6000, 'highpass', 0, null, 9000); tone('sine', 2600, 1900, 0.12, 0.08); tone('sine', 3300, 2800, 0.1, 0.06, 0.04); },
    door: function (p) { tone('square', 160 * p, 120 * p, 0.08, 0.12); noise(0.06, 0.12, 700); },
    box: function () { tone('square', 520, 520, 0.05, 0.14); tone('square', 780, 780, 0.08, 0.14, 0.05); noise(0.05, 0.1, 900); },
    boing: function () { tone('sine', 180, 640, 0.18, 0.28); tone('triangle', 360, 1100, 0.14, 0.12, 0.03); },
    ignite: function () { noise(0.3, 0.22, 700, 'bandpass', 0, null, 2400); tone('sawtooth', 90, 180, 0.2, 0.06); },
    equip: function () { tone('square', 300, 300, 0.05, 0.14); tone('square', 600, 600, 0.06, 0.12, 0.05); noise(0.05, 0.1, 2500); },
    target: function () { tone('square', 990, 1480, 0.08, 0.16); tone('triangle', 1480, 1980, 0.1, 0.12, 0.05); },
    netgun: function () { noise(0.14, 0.2, 1200, 'bandpass', 0, null, 500); tone('triangle', 300, 180, 0.12, 0.14); },
    net: function () { noise(0.2, 0.2, 2500, 'bandpass', 0, null, 900); },
    saw: function (p) { tone('sawtooth', 95 * p, 110 * p, 0.09, 0.12); noise(0.08, 0.12, 2800 * p, 'bandpass'); },
    kazoo: function (p) { tone('sawtooth', 330 * p, 340 * p, 0.2, 0.16); tone('square', 660 * p, 670 * p, 0.2, 0.05); },
    whirr: function () { noise(0.07, 0.06, 1600, 'bandpass', 0, null, 900); },
    count: function () { tone('square', 440, 440, 0.12, 0.2); },
    go: function () { tone('square', 880, 880, 0.3, 0.22); tone('square', 1320, 1320, 0.3, 0.12); },
    alarm: function () { for (var i = 0; i < 4; i++) tone('sawtooth', 700, 1000, 0.18, 0.18, i * 0.22); },
    roundWin: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone('square', f, f, 0.14, 0.16, i * 0.09); tone('triangle', f / 2, f / 2, 0.14, 0.2, i * 0.09); }); },
    draw: function () { [392, 349, 311, 262].forEach(function (f, i) { tone('square', f, f, 0.16, 0.15, i * 0.12); }); },
    matchWin: function () { [523, 523, 523, 659, 784, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone('square', f, f, i > 7 ? 0.5 : 0.13, 0.16, i * 0.12); tone('triangle', f / 2, f / 2, i > 7 ? 0.5 : 0.13, 0.22, i * 0.12); }); }
  };

  // ------------------------------------------------------------------ music (16th-note step sequencer)
  // one original 2-bar theme per story hero, played once over the full-screen NEW HERO scene; 'end' is the closing chord
  function theme(bpm, root, wave, vol, lead, bass, drums, end) { return { bpm: bpm, root: root, wave: wave, vol: vol, lead: lead, bass: bass, drums: drums, end: end, once: true }; }
  var TRACKS = {
    hero_croak: theme(138, 110, 'square', 0.11, [0, _, 0, 0, 4, _, 0, _, 7, _, _, _, 4, _, 7, _, 12, _, 11, _, 9, _, 7, _, 14, _, _, 14, 16, _, 14, _],
      [0, _, _, 0, _, _, 0, _, 4, _, _, 4, _, _, 4, _, 5, _, _, 5, _, _, 5, _, 7, _, _, 7, 7, _, 7, _], 'k-s-k-s-k-s-ksssk-s-k-s-ksskssss', [0, 4, 7, 12]),
    hero_blaze: theme(150, 98, 'sawtooth', 0.08, [0, _, 3, 0, _, 5, _, 6, 5, 3, 0, _, -2, _, 0, _, 12, _, 10, 12, _, 8, _, 7, 8, 7, 5, _, 3, 5, 6, 7],
      [0, 0, _, 0, 0, _, 0, _, 0, 0, _, 0, -2, _, -2, _, -4, -4, _, -4, -4, _, -4, _, -5, -5, _, -5, -2, _, -1, _], 'k-hks-h-k-hks-hhk-hks-h-kskskssss', [0, 3, 7, 12]),
    hero_zippy: theme(176, 123.5, 'square', 0.09, [0, 4, 7, 12, 7, 4, 0, 4, 2, 5, 9, 14, 9, 5, 2, 5, 4, 7, 11, 16, 11, 7, 4, 7, 12, 14, 16, 17, 19, _, 24, _],
      [0, _, 0, _, 0, _, 0, _, 2, _, 2, _, 2, _, 2, _, 4, _, 4, _, 4, _, 4, _, 5, _, 5, _, 7, _, 7, _], 'khshkhshkhshkhshkhshkhshkskskkss', [0, 4, 7, 12, 16]),
    hero_boomer: theme(112, 82.4, 'sawtooth', 0.09, [0, _, _, _, 0, _, 3, _, 5, _, _, _, _, _, 6, 5, 3, _, _, _, 0, _, _, _, 10, _, 8, _, 7, _, 12, _],
      [0, _, 0, _, _, _, 0, _, -2, _, -2, _, _, _, -2, _, -4, _, -4, _, _, _, -4, _, -5, _, -5, _, -5, _, 0, _], 'k---s---k-k-s---k---s---k-k-kkss', [0, 7, 12]),
    hero_shade: theme(126, 103.8, 'triangle', 0.2, [0, _, _, 1, _, _, 7, _, 6, _, _, 3, _, _, 1, _, 0, _, _, 8, _, 7, _, _, 13, _, 12, _, 8, _, 7, _],
      [0, _, _, _, _, _, 0, _, 1, _, _, _, _, _, 1, _, -4, _, _, _, _, _, -4, _, -5, _, _, _, -5, _, -5, _], '--h---h---h---h-k-h---h-k-h-k-hh', [0, 1, 7, 12]),
    hero_lily: theme(132, 130.8, 'triangle', 0.22, [7, _, 12, _, 16, _, 14, 12, 9, _, 12, _, 17, _, 16, 14, 12, _, 16, _, 19, _, 17, 16, 14, _, 11, 14, 19, _, 23, _],
      [0, _, _, _, 7, _, _, _, 5, _, _, _, 12, _, _, _, 9, _, _, _, 4, _, _, _, 7, _, _, _, 7, _, 7, _], 'k-h-s-h-k-h-s-h-k-h-s-h-k-hhsshs', [0, 4, 7, 12, 16]),
    hero_zap: theme(160, 116.5, 'square', 0.09, [0, 6, 12, 6, 1, 7, 13, 7, 2, 8, 14, 8, 3, 9, 15, 9, 12, _, 18, _, 12, 15, 18, 24, _, 23, _, 18, 17, 18, 19, _],
      [0, _, _, 0, 1, _, _, 1, 2, _, _, 2, 3, _, _, 3, 0, _, 0, _, 6, _, 6, _, 5, _, 5, _, 7, _, 7, _], 'k-h-k-h-k-h-k-h-k-s-k-s-ksksssss', [0, 4, 7, 10, 12]),
    hero_tank: theme(120, 73.4, 'sawtooth', 0.1, [0, _, 0, _, 7, _, 5, _, 3, _, 5, _, 0, _, _, _, 0, _, 0, _, 10, _, 8, _, 7, _, 8, _, 12, _, _, _],
      [0, _, 0, _, 0, _, 0, _, 3, _, 3, _, 0, _, 0, _, -4, _, -4, _, -2, _, -2, _, -5, _, -5, _, 0, _, 0, _], 'k-k-s-k-k-k-s---k-k-s-k-k-k-ssss', [0, 3, 7, 12]),
    battle: { bpm: 148, root: 110,
      lead: [0, _, 12, _, 10, _, 7, _, 10, _, 7, 5, 7, _, _, _, 0, _, 12, _, 10, _, 7, _, 15, _, 12, 10, 12, _, _, _,
             3, _, 15, _, 12, _, 10, _, 12, 10, 7, _, 5, _, 7, _, 5, _, 7, _, 10, _, 12, _, 15, 12, 10, 7, 5, 3, 5, 7],
      bass: [0, _, _, 0, _, _, 0, _, 0, _, _, 0, _, 12, 0, _, 0, _, _, 0, _, _, 0, _, 0, _, _, 0, _, 12, 10, _,
             -4, _, _, -4, _, _, -4, _, -4, _, _, -4, _, 8, -4, _, -2, _, _, -2, _, _, -2, _, -2, _, 10, _, -2, 3, 5, 7],
      drums: 'k-h-s-hkk-h-s-h-k-h-s-hkk-hks-hhk-h-s-hkk-h-s-h-k-hks-hkk-hksshs' },
    // story mode march (original): snare rolls under a minor-key bugle line
    story: { bpm: 132, root: 110,
      lead: [0, _, 0, 3, 5, _, 7, _, 5, _, 3, _, 0, _, _, _, 0, _, 0, 3, 5, _, 8, _, 7, _, 5, _, 3, _, _, _,
             5, _, 5, 8, 10, _, 12, _, 10, _, 8, _, 7, _, 5, _, 3, _, 5, _, 7, _, 3, _, 0, _, -2, _, 0, _, _, _],
      bass: [0, _, _, _, 0, _, _, _, -4, _, _, _, -4, _, _, _, 0, _, _, _, 0, _, _, _, -2, _, _, _, -2, _, _, _,
             5, _, _, _, 5, _, _, _, 3, _, _, _, 3, _, _, _, -4, _, _, _, -2, _, _, _, 0, _, _, _, 0, _, 0, _],
      drums: 'k-sss-s-k-sss-shk-sss-s-k-sssssk-sss-s-k-sss-shk-s-s-sskssssssss' },
    menu: { bpm: 104, root: 98,
      lead: [0, _, _, 7, _, _, 12, _, _, 7, _, _, 16, _, 12, _, 5, _, _, 12, _, _, 17, _, _, 12, _, _, 21, _, 17, _,
             3, _, _, 10, _, _, 15, _, _, 10, _, _, 19, _, 15, _, 2, _, _, 9, _, _, 14, _, 17, _, 14, _, 9, _, 5, _],
      bass: [0, _, _, _, _, _, 0, _, _, _, _, _, 7, _, _, _, 5, _, _, _, _, _, 5, _, _, _, _, _, 12, _, _, _,
             3, _, _, _, _, _, 3, _, _, _, _, _, 10, _, _, _, 2, _, _, _, _, _, 2, _, _, _, 7, _, _, _, 2, _],
      drums: 'k---h---k-k-h---k---h---k-k-h-h-k---h---k-k-h---k---h---k-k-hhhh' }
  };
  function sched() { if (ac && track && ac.state === 'running') sched0(); }
  function sched0() {
    var tr = TRACKS[track], sd = 60 / tr.bpm / 4, n, d, dt, f;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.22) {
      dt = nextT - ac.currentTime; n = step % tr.lead.length;
      if (tr.once && step >= tr.lead.length) {
        if (step === tr.lead.length) { step++; tr.end.forEach(function (e) { var q = tr.root * 4 * Math.pow(2, e / 12); tone(tr.wave, q, q, 1.1, tr.vol, dt, musG); }); tone('triangle', tr.root, tr.root, 1.2, 0.4, dt, musG); noise(0.7, 0.2, 5000, 'highpass', dt, musG, 1500); }
        return;
      }
      if (tr.lead[n] !== null) { f = tr.root * 4 * Math.pow(2, tr.lead[n] / 12); tone(tr.wave || (track === 'menu' ? 'triangle' : 'square'), f, f, sd * 1.7, tr.vol || (track === 'menu' ? 0.2 : 0.09), dt, musG); }
      if (tr.bass[n] !== null) { f = tr.root * Math.pow(2, tr.bass[n] / 12); tone('triangle', f, f, sd * 2.2, 0.34, dt, musG); }
      d = tr.drums.charAt(n % tr.drums.length);
      if (d === 'k') { tone('sine', 150, 45, 0.11, 0.5, dt, musG); }
      else if (d === 's') { noise(0.09, 0.22, 1800, 'bandpass', dt, musG); }
      else if (d === 'h') { noise(0.025, 0.07, 7000, 'highpass', dt, musG); }
      step++; nextT += sd;
    }
  }

  var A = RR.audio = {
    ready: false,
    init: function () {
      var AC = root.AudioContext || root.webkitAudioContext, i, d;
      if (ac || !AC) return;
      try {
        ac = new AC();
        master = ac.createGain(); sfxG = ac.createGain(); musG = ac.createGain();
        sfxG.connect(master); musG.connect(master); master.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); d = noiseBuf.getChannelData(0);
        for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        A.applyVolumes();
        timer = root.setInterval(sched, 50);
        loadQuack();
        A.ready = true;
      } catch (e) { ac = null; }
    },
    // must be called from user input handlers; safe to call repeatedly
    unlock: function () {
      if (!ac) A.init();
      if (ac && ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) { /* ignore */ } }
      if (ac && wantTrack !== track) { track = wantTrack; step = 0; nextT = 0; }
    },
    running: function () { return !!(ac && ac.state === 'running'); },
    quackLoaded: function () { return !!quackBuf; },
    // dev helper: render one effect offline (silently) and hand back the AudioBuffer: RR.audio.renderSfx('quack', 1, 0.5).then(...)
    renderSfx: function (name, pitch, secs) {
      var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext, save = [ac, sfxG, noiseBuf, voices], off, i, d, out;
      if (!OAC || !SFX[name]) return null;
      off = new OAC(1, Math.round(44100 * (secs || 0.5)), 44100);
      ac = off; sfxG = off.createGain(); sfxG.connect(off.destination); voices = 0;
      noiseBuf = off.createBuffer(1, 44100, 44100); d = noiseBuf.getChannelData(0); for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      try { SFX[name](pitch || 1); } finally { out = off.startRendering(); ac = save[0]; sfxG = save[1]; noiseBuf = save[2]; voices = save[3]; }
      return out;
    },
    applyVolumes: function () {
      if (!ac) return;
      var s = RR.settings;
      master.gain.value = (s.master / 10) * 0.9; sfxG.gain.value = s.sfx / 10; musG.gain.value = (s.music / 10) * 0.55;
    },
    play: function (name, pitch) {
      if (!ac) A.init();
      if (!ac || !SFX[name] || !(RR.settings.sfx > 0)) return;
      if (ac.state === 'running') { SFX[name](pitch || 1); return; }
      // the very first press can come before audio has started: start it and play the sound right after
      if (ac.state === 'suspended' && ac.resume) {
        try { var pr = ac.resume(); if (pr && pr.then) pr.then(function () { if (ac.state === 'running') SFX[name](pitch || 1); }); } catch (e) { /* ignore */ }
      }
    },
    music: function (name) { wantTrack = name; if (ac && wantTrack !== track) { track = wantTrack; step = 0; nextT = 0; } },
    names: function () { return Object.keys(SFX); },
    // schedules every effect + a bar of each music track once (works even while the context is suspended); returns error list
    selfTest: function () {
      var errs = [], k, keep = track, i;
      A.init();
      if (!ac) return ['no AudioContext'];
      for (k in SFX) { try { voices = 0; SFX[k](1); } catch (e) { errs.push(k + ': ' + e.message); } }
      for (k in TRACKS) { try { track = k; step = 0; nextT = 0; voices = 0; for (i = 0; i < 4; i++) { nextT = 0; sched0(); } } catch (e2) { errs.push('music ' + k + ': ' + e2.message); } }
      track = keep; step = 0; nextT = 0; voices = 0;
      return errs;
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/ui.js ---- */
/* RIBBIT RUMBLE - screens: boot, main menu, lobby, match settings, game (+pause), results, settings, mapping, how-to, diagnostics, credits */
(function (root) {
  'use strict';
  var RR = root.RR, I = RR.input, W = RR.W, H = RR.H;
  var INK = '#141a24', GOLD = '#ffd24a', WHITE = '#ffffff', DIM = '#8fa0b8', GREEN = '#7dff4a';
  var BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'LS', 'RS'];
  var RKEY = 'ribbit-rumble-rules-v1';
  var TIMES = [0, 30, 45, 60, 90, 120];

  function sfx(n, p) { RR.audio.play(n, p); }
  function panel(ctx, x, y, w, h, col) {
    ctx.fillStyle = INK; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = col || 'rgba(16,26,44,0.92)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
  }
  function hint(ctx, txt) { ctx.fillStyle = 'rgba(10,14,22,0.85)'; ctx.fillRect(0, H - 17, W, 17); RR.text(ctx, txt, W / 2, H - 12, 1, '#c8d4e8', 0.5); }
  function title(ctx, txt) { RR.text(ctx, txt, W / 2, 22, 4, GOLD, 0.5, INK); }
  function bar(v) { var s = '', i; for (i = 0; i < 10; i++) s += i < v ? '#' : '-'; return s + ' ' + v; }
  function onoff(v) { return v ? 'ON' : 'OFF'; }
  function wrap(v, n) { return ((v % n) + n) % n; }

  // generic vertical list. items: {label, value(), left(), right(), act(), gap}
  function listUpdate(st, items) {
    var nav = I.anyNav(), it;
    if (nav.y) { st.cur = wrap(st.cur + nav.y, items.length); sfx('menuMove'); }
    it = items[st.cur];
    if (nav.x < 0 && it.left) { it.left(); sfx('menuMove'); }
    if (nav.x > 0 && it.right) { it.right(); sfx('menuMove'); }
    if (I.anyPressed('a')) { ui.lead = I.anyPressed('a'); if (it.act) { sfx('confirm'); it.act(); } else if (it.right) { it.right(); sfx('menuMove'); } }
  }
  function listDraw(ctx, st, items, x, y, lh, scale, w) {
    var i, it, yy, sel, v;
    for (i = 0; i < items.length; i++) {
      it = items[i]; yy = y + i * lh; sel = i === st.cur;
      if (sel) { ctx.fillStyle = 'rgba(125,255,74,0.16)'; ctx.fillRect(x - 6, yy - 4, w + 12, lh - 1); ctx.fillStyle = GREEN; ctx.fillRect(x - 6, yy - 4, 3, lh - 1); }
      RR.text(ctx, it.label, x + (sel ? 4 + Math.round(Math.sin(ui.t * 0.2)) : 0), yy, scale, sel ? WHITE : DIM, 0, sel ? INK : null);
      if (it.value) { v = it.value(); RR.text(ctx, (sel && it.left ? '< ' : '') + v + (sel && it.right ? ' >' : ''), x + w, yy, scale, sel ? GOLD : '#b0a070', 1, sel ? INK : null); }
    }
  }

  var ui = RR.ui = {
    screen: 'boot', t: 0, lead: 'kb1', lobby: new RR.Lobby(), match: null, game: null, st: { cur: 0 }, from: 'main', swallow: 0,
    rules: { points: 5, arena: -1, time: 3, weapons: 0, diff: 1 },

    init: function () {
      var r = RR.storage.get(RKEY, null), k;
      if (r) for (k in ui.rules) if (typeof r[k] === 'number') ui.rules[k] = r[k];
      ui.lobby.botDiff = ui.rules.diff;
      RR.audio.music('menu');
    },
    go: function (name) { ui.screen = name; ui.st = { cur: name === 'rules' ? 5 : 0, t: 0 }; ui.swallow = 2; if (name !== 'game') RR.audio.music('menu'); },

    matchCfg: function (players, mode) {
      var r = ui.rules, sets = Object.keys(RR.WEAPON_SETS);
      return { players: players, points: r.points, arenas: r.arena >= 0 && RR.allLevels()[r.arena] ? [RR.allLevels()[r.arena].id] : null, randomArenas: true,
        roundTime: TIMES[r.time] || 0, weaponSet: sets[r.weapons] || 'ALL', mode: mode || 'versus', maxParts: RR.settings.perfMode ? 140 : 360 };
    },
    startMatch: function (cfg, from) {
      ui.lastCfg = cfg; ui.from = from;
      ui.match = new RR.Match(cfg);
      ui.game = { paused: false, cur: 0, discon: null };
      RR.render.invalidate();
      if (from === 'lobby') ui.lobby.saveProfileLooks();
      ui.newHats = [];
      ui.go('game'); RR.audio.music('battle');
    },
    quick: function () {
      var d = ui.rules.diff, c = ui.matchCfg([
        { name: RR.NAMES[0], color: 0, skin: 0, hat: 0, device: ui.lead },
        { name: RR.BOT_NAMES[0], color: 1, skin: 1, hat: 4, bot: true, diff: d }, { name: RR.BOT_NAMES[1], color: 2, skin: 2, hat: 7, bot: true, diff: d },
        { name: RR.BOT_NAMES[2], color: 3, skin: 3, hat: 2, bot: true, diff: d }]);
      ui.startMatch(c, 'main');
    },
    training: function () {
      var c = ui.matchCfg([{ name: RR.NAMES[0], color: 0, skin: 0, hat: 0, device: ui.lead },
        { name: 'DUMMY 1', color: 7, skin: 1, hat: 8, bot: true, diff: 0 }, { name: 'DUMMY 2', color: 5, skin: 3, hat: 5, bot: true, diff: 0 }], 'training');
      c.arenas = [RR.LEVELS[Math.floor(Math.random() * RR.LEVELS.length)].id]; c.roundTime = 0;
      ui.startMatch(c, 'main');
    },

    update: function () {
      ui.t++; ui.st.t = (ui.st.t || 0) + 1;
      if (ui.swallow > 0) { ui.swallow--; return; }
      var f = SCREENS[ui.screen];
      if (f && f.update) f.update(ui.st);
    },
    draw: function (ctx) {
      var f = SCREENS[ui.screen];
      if (ui.screen !== 'game' && ui.screen !== 'storygame') RR.render.menuBg(ctx, ui.t);
      if (f && f.draw) f.draw(ctx, ui.st);
    }
  };

  function saveRules() { RR.storage.set(RKEY, ui.rules); ui.lobby.botDiff = ui.rules.diff; }
  function applySettings() { RR.saveSettings(); RR.audio.applyVolumes(); if (RR.applyDisplay) RR.applyDisplay(); }

  function logo(ctx, y) {
    var b = Math.round(Math.sin(ui.t * 0.06) * 2);
    RR.text(ctx, 'RIBBIT', W / 2 + 3, y + 3 + b, 9, INK, 0.5); RR.text(ctx, 'RIBBIT', W / 2, y + b, 9, '#7dff4a', 0.5);
    RR.text(ctx, 'RUMBLE', W / 2 + 3, y + 55 - b, 9, INK, 0.5); RR.text(ctx, 'RUMBLE', W / 2, y + 52 - b, 9, GOLD, 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(W / 2 - 150, y + b + 9, 300, 3);
  }
  function bigFrog(ctx, x, y, s, o) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); RR.drawFrog(ctx, 0, 0, o); ctx.restore(); }

  var MAIN = [
    { label: 'STORY MODE', act: function () { ui.go(RR.storyProgress().seenIntro ? 'storymap' : 'storyintro'); } },
    { label: 'PLAY', act: function () { ui.go('lobby'); } },
    { label: 'QUICK MATCH', act: function () { ui.go('botlevel'); } },
    { label: 'ARCADE', act: function () { ui.go('arcade'); } },
    { label: 'TRAINING', act: function () { ui.training(); } },
    { label: 'LEVEL EDITOR', act: function () { ui.go('editmenu'); } },
    { label: 'PROFILES', act: function () { ui.go('profiles'); } },
    { label: 'HAT RACK', act: function () { ui.go('hatrack'); } },
    { label: 'SETTINGS', act: function () { ui.go('settings'); } },
    { label: 'HOW TO PLAY', act: function () { ui.go('howto'); } },
    { label: 'CONTROLLER TEST', act: function () { ui.go('diag'); } },
    { label: 'CREDITS', act: function () { ui.go('credits'); } }
  ];
  var SETTINGS = (function () {
    var s = function () { return RR.settings; };
    function vol(k, label) { return { label: label, value: function () { return bar(s()[k]); }, left: function () { s()[k] = Math.max(0, s()[k] - 1); applySettings(); sfx('pickup'); }, right: function () { s()[k] = Math.min(10, s()[k] + 1); applySettings(); sfx('pickup'); } }; }
    function tog(k, label) { var f = function () { s()[k] = !s()[k]; applySettings(); }; return { label: label, value: function () { return onoff(s()[k]); }, left: f, right: f }; }
    function croakPick() { s().croakSound = s().croakSound === 'ribbit' ? 'quack' : 'ribbit'; applySettings(); sfx('croak'); }
    var RES = ['AUTO', '720P', '1080P'];
    function res(d) { return function () { s().resolution = RES[wrap(RES.indexOf(s().resolution) + d, 3)]; applySettings(); }; }
    return [vol('master', 'MASTER VOLUME'), vol('music', 'MUSIC VOLUME'), vol('sfx', 'SOUND EFFECTS'), tog('shake', 'SCREEN SHAKE'), tog('camera', 'DYNAMIC CAMERA'), tog('vibration', 'VIBRATION'),
      { label: 'B BUTTON SOUND', value: function () { return s().croakSound === 'ribbit' ? 'FROG RIBBIT' : 'DUCK QUACK'; }, left: croakPick, right: croakPick },
      tog('fullscreen', 'FULLSCREEN'), tog('perfMode', 'PERFORMANCE MODE'),
      { label: 'RESOLUTION', value: function () { return s().resolution; }, left: res(-1), right: res(1) },
      { label: 'TV SAFE AREA', value: function () { return s().safeArea + '%'; }, left: function () { s().safeArea = Math.max(0, s().safeArea - 1); applySettings(); }, right: function () { s().safeArea = Math.min(10, s().safeArea + 1); applySettings(); } },
      tog('showFps', 'FPS / PERF OVERLAY'),
      { label: 'CONTROLLER MAPPING', act: function () { ui.go('mapping'); } },
      { label: 'RESET TO DEFAULTS', act: function () { var k; for (k in RR.DEFAULT_SETTINGS) if (k !== 'map') RR.settings[k] = RR.DEFAULT_SETTINGS[k]; applySettings(); } },
      { label: 'BACK', act: function () { ui.go('main'); } }];
  })();
  var ACTIONS = [['jump', 'JUMP'], ['fire', 'SHOOT / USE'], ['grab', 'GRAB / THROW'], ['taunt', 'CROAK'], ['strafe', 'STRAFE'], ['ragdoll', 'RAGDOLL'], ['pause', 'PAUSE']];
  var MAPPING = ACTIONS.map(function (a) {
    return { label: a[1], value: function () { return ui.st.listen === a[0] ? 'PRESS A BUTTON...' : (BTN[RR.settings.map[a[0]]] || ('B' + RR.settings.map[a[0]])); }, act: function () { ui.st.listen = a[0]; ui.swallow = 2; } };
  }).concat([{ label: 'RESET MAPPING', act: function () { var k; for (k in RR.DEFAULT_MAP) RR.settings.map[k] = RR.DEFAULT_MAP[k]; RR.saveSettings(); } }, { label: 'BACK', act: function () { ui.go('settings'); } }]);
  var RULES = (function () {
    var r = ui.rules, sets = Object.keys(RR.WEAPON_SETS);
    function cyc(k, n, d, min) { return function () { r[k] = wrap(r[k] - (min || 0) + d, n) + (min || 0); saveRules(); }; }
    return [
      { label: 'POINTS TO WIN', value: function () { return String(r.points); }, left: cyc('points', 15, -1, 1), right: cyc('points', 15, 1, 1) },
      { label: 'ARENA', value: function () { var all = RR.allLevels(); if (r.arena >= all.length) r.arena = -1; return r.arena < 0 ? 'RANDOM ROTATION' : (all[r.arena].custom ? 'MY: ' : '') + all[r.arena].name; }, left: function () { r.arena = wrap(r.arena + 1 - 1, RR.allLevels().length + 1) - 1; saveRules(); }, right: function () { r.arena = wrap(r.arena + 1 + 1, RR.allLevels().length + 1) - 1; saveRules(); } },
      { label: 'ROUND TIME', value: function () { return TIMES[r.time] ? TIMES[r.time] + ' SEC, THEN SUDDEN DEATH' : 'UNLIMITED'; }, left: cyc('time', TIMES.length, -1), right: cyc('time', TIMES.length, 1) },
      { label: 'WEAPONS', value: function () { return sets[r.weapons]; }, left: cyc('weapons', sets.length, -1), right: cyc('weapons', sets.length, 1) },
      { label: 'BOT LEVEL', value: function () { return RR.DIFFS[r.diff] || 'NORMAL'; }, left: function () { r.diff = RR.diffStep(r.diff, -1); saveRules(); }, right: function () { r.diff = RR.diffStep(r.diff, 1); saveRules(); } },
      { label: 'START MATCH!', act: function () { ui.startMatch(ui.matchCfg(ui.lobby.toPlayers()), 'lobby'); } }];
  })();
  var PAUSE = [
    { label: 'RESUME', act: function () { ui.game.paused = false; } },
    { label: 'RESTART', act: function () { ui.startMatch(ui.lastCfg, ui.from); } },
    { label: 'QUIT', act: function () { quitMatch(); } }
  ];
  var RESULTS = [
    { label: 'PLAY AGAIN', act: function () { ui.startMatch(ui.lastCfg, ui.from); } },
    { label: 'BACK TO LOBBY', act: function () { quitMatch(); } }
  ];
  function quitMatch() { var i, s; for (i = 0; i < 4; i++) { s = ui.lobby.slots[i]; if (s && s.kind === 'human') s.ready = false; } ui.match = null; ui.go(ui.from === 'lobby' || ui.from === 'arcade' || ui.from === 'editor' ? ui.from : 'main'); }
  ui.quitMatch = quitMatch;

  var FIELDS = ['profile', 'name', 'color', 'skin', 'hat'];
  // 1..5 little frog-head pips showing how tough a bot level is
  function diffStars(ctx, cx, y, d) {
    var n = RR.diffRank(d) + 1, k, x0 = Math.round(cx - 5 * 5 + 1);
    for (k = 0; k < 5; k++) { ctx.fillStyle = INK; ctx.fillRect(x0 + k * 10 - 1, y - 1, 8, 6); ctx.fillStyle = k < n ? (RR.DIFF_COLORS[d] || WHITE) : '#3a4258'; ctx.fillRect(x0 + k * 10, y, 6, 4); if (k < n) { ctx.fillStyle = INK; ctx.fillRect(x0 + k * 10 + 1, y + 1, 1, 1); ctx.fillRect(x0 + k * 10 + 4, y + 1, 1, 1); } }
  }
  var SCREENS = {
    // QUICK MATCH: you against three bots - pick how tough they are first (remembered for next time)
    botlevel: {
      update: function (st) {
        var nav = I.anyNav(), o = RR.DIFF_ORDER, a;
        if (!st.init) { st.cur = Math.max(0, o.indexOf(ui.rules.diff)); st.init = true; }
        if (I.anyPressed('b')) { sfx('back'); ui.go('main'); return; }
        if (nav.y || nav.x) { st.cur = wrap(st.cur + (nav.y || nav.x), o.length); sfx('menuMove'); }
        a = I.anyPressed('a') || I.anyPressed('start');
        if (a) { ui.lead = a; ui.rules.diff = o[st.cur]; saveRules(); sfx('confirm'); ui.quick(); }
      },
      draw: function (ctx, st) {
        var o = RR.DIFF_ORDER, i, d, y, sel, col;
        title(ctx, 'BOT LEVEL'); panel(ctx, 60, 52, 520, 262);
        for (i = 0; i < o.length; i++) {
          d = o[i]; y = 68 + i * 34; sel = i === st.cur; col = RR.DIFF_COLORS[d];
          if (sel) { ctx.fillStyle = 'rgba(125,255,74,0.14)'; ctx.fillRect(74, y - 6, 300, 32); ctx.fillStyle = col; ctx.fillRect(74, y - 6, 3, 32); }
          RR.text(ctx, RR.DIFFS[d], 86, y, 2, sel ? col : DIM, 0);
          diffStars(ctx, 320, y + 2, d);
          if (sel) RR.text(ctx, RR.DIFF_DESC[d], 86, y + 15, 1, WHITE, 0);
        }
        // the three rivals, looking as fierce as the level
        d = o[st.cur];
        for (i = 0; i < 3; i++) bigFrog(ctx, 430 + i * 50, 250 - (i === 1 ? 14 : 0), 3, { dir: -1, color: i + 1, skin: i + 1, hat: [4, 7, 2][i], pose: RR.diffRank(d) >= 3 && ((ui.t + i * 17) % 40) < 12 ? 'jump' : 'idle', t: ui.t + i * 30,
          item: RR.diffRank(d) >= 2 ? RR.WEAPONS[['revolver', 'shotgun', 'pistol'][i]] || null : null, croak: RR.diffRank(d) === 0 && ((ui.t + i * 40) % 120) < 28 ? Math.sin(((ui.t + i * 40) % 120) / 28 * Math.PI) : 0 });
        RR.text(ctx, 'YOU VS 3 BOTS', 480, 268, 2, GOLD, 0.5, INK);
        hint(ctx, 'UP/DOWN: CHOOSE LEVEL   A: START   B: BACK        (ALSO IN RULES AND IN THE LOBBY WITH LB/RB)');
      }
    },
    boot: {
      update: function () { var d = I.anyPressed('a') || I.anyPressed('start'); if (d) { ui.lead = d; RR.audio.unlock(); sfx('confirm'); ui.go('main'); } },
      draw: function (ctx) {
        logo(ctx, 70);
        bigFrog(ctx, 70, 336, 4, { dir: 1, color: 0, skin: 0, hat: 2, pose: 'idle', t: ui.t, croak: (ui.t % 160) < 28 ? Math.sin((ui.t % 160) / 28 * Math.PI) : 0 });
        bigFrog(ctx, 570, 336, 4, { dir: -1, color: 1, skin: 2, hat: 4, pose: (ui.t % 90) < 20 ? 'jump' : 'idle', t: ui.t });
        if ((ui.t & 32) === 0) RR.text(ctx, 'PRESS A OR SPACE TO START', W / 2, 232, 3, WHITE, 0.5, INK);
        RR.text(ctx, 'A CHAOTIC COUCH BRAWLER FOR 1-4 FROGS', W / 2, 200, 2, '#9fe8ff', 0.5, INK);
        RR.text(ctx, 'V' + RR.VERSION, W - 6, H - 9, 1, DIM, 1);
      }
    },
    main: {
      // B on the title screen: the frogs croak (there is nothing to go back to)
      update: function (st) {
        if (st.croak > 0) st.croak--;
        if (I.anyPressed('b')) { st.croak = 28; st.who = (st.who || 0) ^ 1; RR.audio.unlock(); sfx('croak', 0.75 + Math.random() * 0.6); }
        listUpdate(st, MAIN);
      },
      draw: function (ctx, st) {
        var s = RR.loadStats(), cr = st.croak > 0 ? Math.sin((28 - st.croak) / 28 * Math.PI) : 0;
        logo(ctx, 14);
        panel(ctx, W / 2 - 110, 126, 220, 212);
        listDraw(ctx, st, MAIN, W / 2 - 96, 133, 17.5, 2, 192);
        bigFrog(ctx, 96, 306, 5, { dir: 1, color: 0, skin: 0, hat: 1, pose: 'idle', t: ui.t, item: RR.WEAPONS.revolver, croak: st.who ? 0 : cr });
        bigFrog(ctx, 544, 306, 5, { dir: -1, color: 4, skin: 3, hat: 5, pose: 'idle', t: ui.t + 50, item: RR.WEAPONS.banana, croak: st.who ? cr : 0 });
        hint(ctx, 'D-PAD / STICK: MOVE    A: SELECT    B: QUACK!        MATCHES PLAYED ' + s.matches + '   TOTAL KOS ' + s.kos);
      }
    },
    lobby: {
      update: function () {
        var L = ui.lobby, ids = I.list(), i, id, slot, s, nav, anyHuman = L.humans() > 0;
        for (i = 0; i < ids.length; i++) {
          id = ids[i]; slot = L.deviceSlot(id);
          if (slot < 0) {
            if (I.pressed(id, 'a')) { slot = L.join(id); if (slot >= 0) { RR.audio.unlock(); sfx('join', 0.9 + slot * 0.12); I.vibrate(id, 0.4, 130); } }
            else if (I.pressed(id, 'b') && !anyHuman) { sfx('back'); ui.go('main'); return; }
            continue;
          }
          s = L.slots[slot]; nav = I.navOf(id);
          if (!s.ready) {
            if (nav.y) { s.row = wrap(s.row + nav.y, FIELDS.length); sfx('menuMove'); }
            if (nav.x) { L.cycle(slot, FIELDS[s.row], nav.x); sfx('menuMove'); }
            if (I.pressed(id, 'a')) { s.ready = true; sfx('confirm'); }
            else if (I.pressed(id, 'b')) { L.leave(slot); sfx('back'); continue; }
          } else {
            if (I.pressed(id, 'b')) { s.ready = false; sfx('back'); }
            else if ((I.pressed(id, 'a') || I.pressed(id, 'start')) && L.canStart()) { sfx('confirm'); ui.go('rules'); return; }
          }
          if (I.pressed(id, 'x')) { if (L.addBot() >= 0) sfx('join', 0.7); }
          if (I.pressed(id, 'y')) { if (L.removeBot() >= 0) sfx('back'); }
          if (I.pressed(id, 'lb') || I.pressed(id, 'rb')) { ui.rules.diff = RR.diffStep(ui.rules.diff, I.pressed(id, 'lb') ? -1 : 1); saveRules(); sfx('menuMove'); }
        }
      },
      draw: function (ctx) {
        var L = ui.lobby, i, s, x, c, cw = 148, gap = (W - 4 * cw) / 5, r, vals, yy, sel;
        title(ctx, 'LOCAL LOBBY');
        for (i = 0; i < 4; i++) {
          s = L.slots[i]; x = Math.round(gap + i * (cw + gap));
          if (!s) {
            panel(ctx, x, 56, cw, 252, 'rgba(16,26,44,0.6)');
            RR.text(ctx, 'P' + (i + 1), x + cw / 2, 90, 6, 'rgba(255,255,255,0.18)', 0.5);
            if ((ui.t + i * 11) & 32) RR.text(ctx, 'PRESS A', x + cw / 2, 170, 3, WHITE, 0.5, INK);
            RR.text(ctx, 'TO JOIN', x + cw / 2, 194, 2, DIM, 0.5);
            RR.text(ctx, 'KEYBOARD: SPACE / ENTER', x + cw / 2, 286, 1, DIM, 0.5);
            continue;
          }
          c = RR.COLORS[s.color];
          panel(ctx, x, 56, cw, 252); ctx.fillStyle = c.body; ctx.fillRect(x, 56, cw, 4);
          RR.text(ctx, s.kind === 'bot' ? 'CPU' : 'P' + (i + 1), x + 6, 66, 2, c.light, 0);
          if (s.kind === 'human') RR.text(ctx, (I.dev(s.device) || {}).kind === 'kb' ? 'KEYBOARD' : 'GAMEPAD', x + cw - 6, 68, 1, DIM, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 14, 84, cw - 28, 92);
          bigFrog(ctx, x + cw / 2, 168, 5, { dir: 1, color: s.color, skin: s.skin, hat: s.hat === RR.CUSTOM_HAT ? RR.profileHat(RR.profileById(s.profile)) : s.hat, pose: s.ready && s.kind === 'human' && (ui.t % 50) < 14 ? 'jump' : 'idle', t: ui.t + i * 40,
            croak: s.ready && (ui.t + i * 30) % 120 < 28 ? Math.sin(((ui.t + i * 30) % 120) / 28 * Math.PI) : 0 });
          if (s.kind === 'bot') {
            RR.text(ctx, '< ' + RR.DIFFS[L.botDiff] + ' >', x + cw / 2, 190, 2, RR.DIFF_COLORS[L.botDiff] || WHITE, 0.5, INK); diffStars(ctx, x + cw / 2, 204, L.botDiff);
            RR.text(ctx, 'LB / RB: BOT LEVEL', x + cw / 2, 214, 1, DIM, 0.5); RR.text(ctx, 'Y: REMOVE BOT', x + cw / 2, 226, 1, DIM, 0.5);
            RR.text(ctx, 'READY', x + cw / 2, 282, 3, GREEN, 0.5, INK);
            continue;
          }
          vals = [s.profile === null ? 'GUEST' : L.slotName(s), L.slotName(s), c.name, RR.SKINS[s.skin], s.hat === RR.CUSTOM_HAT ? 'MY DRAWN HAT' : RR.HATS[s.hat]];
          for (r = 0; r < FIELDS.length; r++) {
            yy = 184 + r * 18; sel = !s.ready && s.row === r;
            if (sel) { ctx.fillStyle = 'rgba(125,255,74,0.16)'; ctx.fillRect(x + 4, yy - 4, cw - 8, 17); }
            RR.text(ctx, FIELDS[r], x + 8, yy - 1, 1, DIM, 0);
            RR.text(ctx, (sel ? '< ' : '') + vals[r] + (sel ? ' >' : ''), x + cw / 2, yy + 6, 1, sel ? GOLD : WHITE, 0.5);
          }
          if (s.ready) RR.text(ctx, 'READY!', x + cw / 2, 282, 3, GREEN, 0.5, INK);
          else RR.text(ctx, 'A: READY   B: LEAVE', x + cw / 2, 292, 1, (ui.t & 32) ? WHITE : DIM, 0.5);
        }
        if (L.canStart()) { ctx.fillStyle = 'rgba(10,14,22,0.85)'; ctx.fillRect(0, 316, W, 22); RR.text(ctx, 'EVERYONE IS READY - PRESS A OR MENU TO CONTINUE', W / 2, 322, 2, (ui.t & 16) ? GOLD : WHITE, 0.5, INK); }
        else if (L.count() < 2 && L.humans() > 0) RR.text(ctx, 'NEED AT LEAST 2 FROGS - JOIN ANOTHER PAD OR PRESS X TO ADD A BOT', W / 2, 324, 1, '#ffb0b0', 0.5, INK);
        hint(ctx, 'A: JOIN / READY   B: BACK   X: ADD BOT   Y: REMOVE BOT   LB/RB: BOT LEVEL (' + RR.DIFFS[L.botDiff] + ')   UP/DOWN + LEFT/RIGHT: CUSTOMIZE');
      }
    },
    rules: {
      update: function (st) { if (I.anyPressed('b')) { sfx('back'); ui.go('lobby'); return; } if (I.anyPressed('start')) { sfx('confirm'); RULES[RULES.length - 1].act(); return; } listUpdate(st, RULES); },
      draw: function (ctx, st) {
        var a = ui.rules.arena, th;
        title(ctx, 'MATCH SETTINGS');
        panel(ctx, 80, 70, 480, 170); listDraw(ctx, st, RULES, 100, 86, 25, 2, 440);
        if (a >= RR.allLevels().length) a = -1;
        th = a >= 0 ? RR.THEMES[RR.allLevels()[a].theme] : null;
        panel(ctx, 80, 252, 480, 62);
        if (th) { ctx.fillStyle = th.sky[1]; ctx.fillRect(90, 260, 90, 46); ctx.fillStyle = th.tile; ctx.fillRect(90, 292, 90, 14); ctx.fillStyle = th.hi; ctx.fillRect(90, 292, 90, 3); ctx.fillStyle = th.plat; ctx.fillRect(110, 276, 40, 4); }
        else RR.text(ctx, '?', 135, 268, 6, GOLD, 0.5, INK);
        RR.text(ctx, a >= 0 ? RR.allLevels()[a].name : 'ALL ' + RR.LEVELS.length + ' ARENAS, SHUFFLED', 194, 264, 2, WHITE, 0);
        RR.text(ctx, ui.lobby.count() + ' FROGS   FIRST TO ' + ui.rules.points + ' ROUND WINS TAKES THE POND', 194, 284, 1, DIM, 0);
        RR.text(ctx, 'LAST FROG STANDING WINS A ROUND. ONE HIT IS ALL IT TAKES.', 194, 296, 1, DIM, 0);
        hint(ctx, 'LEFT/RIGHT: CHANGE   A / MENU: START   B: BACK TO LOBBY');
      }
    },
    game: {
      update: function () {
        var m = ui.match, g = ui.game, w, i, q, p, miss = null, d;
        if (!m) { ui.go('main'); return; }
        for (i = 0; i < m.n; i++) { p = m.cfg.players[i]; if (!p.bot && !I.connected(p.device)) miss = p; }
        if (g.paused) {
          if (I.anyPressed('b') || I.anyPressed('start')) { g.paused = false; sfx('back'); return; }
          listUpdate(g, PAUSE); return;
        }
        if (miss) { g.discon = miss; if (I.anyPressed('start') || I.anyPressed('b')) { g.paused = true; g.cur = 2; } return; }
        g.discon = null;
        if (I.anyPressed('start')) { g.paused = true; g.cur = 0; sfx('confirm'); return; }
        m.update(function (k) { var dv = I.dev(m.cfg.players[k].device); return dv ? dv.st : null; });
        w = m.world;
        for (i = 0; i < w.sfxQ.length; i++) { q = w.sfxQ[i]; RR.audio.play(q.name, q.pitch); }
        w.sfxQ.length = 0;
        for (i = 0; i < w.rumbleQ.length; i++) { q = w.rumbleQ[i]; d = m.cfg.players[q.idx]; if (d && !d.bot) I.vibrate(d.device, q.s, q.d, q.t); }
        w.rumbleQ.length = 0;
        if (w.events.length > 40) w.events.splice(0, w.events.length - 40);
        if (m.state === 'matchover') {
          var before = RR.lifetime(), h;
          RR.recordMatch(m);
          var after = RR.lifetime(); ui.newHats = [];
          for (h = 0; h < RR.HATS.length; h++) if (!RR.hatUnlocked(h, before) && RR.hatUnlocked(h, after)) ui.newHats.push(h);
          ui.go('results'); RR.audio.music('menu');
        }
        if ((m.state === 'chdone' || m.state === 'chfail') && !g.chEnd) {
          g.chEnd = { t: 0, best: false };
          if (m.state === 'chdone') g.chEnd.best = RR.recordMedal(m.challenge.id, m.medal, m.chTime);
          sfx(m.state === 'chdone' ? 'roundWin' : 'back');
        }
        if (g.chEnd) {
          g.chEnd.t++;
          if (g.chEnd.t > 40 && I.anyPressed('a')) { sfx('confirm'); ui.startMatch(ui.lastCfg, ui.from); return; }
          if (g.chEnd.t > 40 && I.anyPressed('b')) { sfx('back'); quitMatch(); return; }
        }
      },
      draw: function (ctx) {
        var m = ui.match, g = ui.game;
        if (!m) return;
        RR.render.world(ctx, m);
        if (g.discon && !g.paused) {
          ctx.fillStyle = 'rgba(10,14,22,0.8)'; ctx.fillRect(0, 120, W, 100);
          RR.text(ctx, 'CONTROLLER DISCONNECTED', W / 2, 136, 4, '#ff6070', 0.5, INK);
          RR.text(ctx, g.discon.name + ': RECONNECT YOUR CONTROLLER TO CONTINUE', W / 2, 172, 2, WHITE, 0.5, INK);
          RR.text(ctx, 'OR PRESS MENU / B ON ANOTHER CONTROLLER FOR THE PAUSE MENU', W / 2, 196, 1, DIM, 0.5);
        }
        if (g.chEnd && m.challenge) {
          ctx.fillStyle = 'rgba(10,14,22,0.75)'; ctx.fillRect(0, 104, W, 132);
          if (m.state === 'chdone') {
            RR.text(ctx, 'CHALLENGE COMPLETE!', W / 2, 114, 4, GREEN, 0.5, INK);
            RR.text(ctx, m.chTime.toFixed(1) + ' SEC', W / 2, 146, 3, WHITE, 0.5, INK);
            drawMedal(ctx, W / 2 + 150, 160, m.medal, 3); drawMedal(ctx, W / 2 - 150, 160, m.medal, 3);
            RR.text(ctx, RR.MEDALS[m.medal] + ' MEDAL' + (g.chEnd.best ? ' - NEW BEST!' : ''), W / 2, 180, 2, ['', '#e0a070', '#d8e0f0', GOLD][m.medal], 0.5, INK);
          } else {
            RR.text(ctx, 'SPLAT!', W / 2, 124, 5, '#ff6070', 0.5, INK);
            RR.text(ctx, 'TRY AGAIN?', W / 2, 168, 3, WHITE, 0.5, INK);
          }
          if (g.chEnd.t > 40) RR.text(ctx, 'A: RETRY    B: BACK TO ARCADE', W / 2, 222, 2, (ui.t & 16) ? GOLD : WHITE, 0.5, INK);
        }
        if (g.paused) {
          ctx.fillStyle = 'rgba(10,14,22,0.7)'; ctx.fillRect(0, 0, W, H);
          RR.text(ctx, 'PAUSED', W / 2, 84, 6, GOLD, 0.5, INK);
          panel(ctx, W / 2 - 110, 140, 220, 92); listDraw(ctx, g, PAUSE, W / 2 - 96, 154, 25, 2, 192);
          hint(ctx, 'A: SELECT   B / MENU: RESUME');
        }
      }
    },
    results: {
      update: function (st) { if (st.t < 50) return; listUpdate(st, RESULTS); },
      draw: function (ctx, st) {
        var m = ui.match, i, p, c, x, s, col = [90, 250, 330, 400, 470, 540], heads = ['FROG', 'ROUNDS', 'KOS', 'OUTS', 'SHOTS', 'CROAKS'], aw = [], best;
        if (!m) return;
        p = m.cfg.players[m.matchWinner]; c = RR.COLORS[p.color % RR.COLORS.length];
        RR.text(ctx, p.name + ' WINS!', W / 2, 14, 5, c.body, 0.5, INK);
        bigFrog(ctx, 58, 118, 5, { dir: 1, color: p.color, skin: p.skin, hat: p.hat, pose: (ui.t % 40) < 16 ? 'jump' : 'idle', t: ui.t, croak: (ui.t % 80) < 28 ? Math.sin((ui.t % 80) / 28 * Math.PI) : 0 });
        panel(ctx, 110, 56, 500, 30 + m.n * 22);
        for (i = 0; i < heads.length; i++) RR.text(ctx, heads[i], col[i] + (i ? 30 : 34), 64, 1, DIM, i ? 1 : 0);
        for (i = 0; i < m.n; i++) {
          p = m.cfg.players[i]; s = m.stats[i]; c = RR.COLORS[p.color % RR.COLORS.length]; x = 78 + i * 22;
          if (i === m.matchWinner) { ctx.fillStyle = 'rgba(255,210,74,0.16)'; ctx.fillRect(112, x - 3, 496, 20); }
          RR.drawFrog(ctx, 126, x + 14, { dir: 1, color: p.color, skin: p.skin, hat: p.hat, pose: 'idle', t: 20 });
          RR.text(ctx, p.name, 140, x + 2, 2, c.light, 0);
          [m.scores[i], s.kills, s.deaths, s.shots, s.croaks].forEach(function (v, k) { RR.text(ctx, String(v), col[k + 1] + 30, x + 2, 2, k === 0 ? GOLD : WHITE, 1); });
        }
        function award(label, key, min) { best = -1; m.stats.forEach(function (st2, k) { if (st2[key] >= (min || 1) && (best < 0 || st2[key] > m.stats[best][key])) best = k; }); if (best >= 0) aw.push(label + ': ' + m.cfg.players[best].name + ' (' + m.stats[best][key] + ')'); }
        if (ui.newHats && ui.newHats.length) { panel(ctx, 110, 240, 500, 26, 'rgba(60,44,10,0.92)'); RR.text(ctx, 'NEW HAT UNLOCKED: ' + ui.newHats.map(function (h) { return RR.HATS[h]; }).join(', ') + '!', W / 2, 249, 1, GOLD, 0.5); }
        award('TRIGGER HAPPY', 'shots', 5); award('LOUDMOUTH', 'croaks', 2); award('OOPS! SELF-KO KING', 'selfKO', 1); award('BUTTERFINGERS', 'throws', 3); award('FROG IN FLIGHT', 'air', 300);
        panel(ctx, 110, 98 + m.n * 22, 500, 14 + Math.max(1, aw.length) * 11);
        for (i = 0; i < aw.length; i++) RR.text(ctx, aw[i].replace(/\((\d+)\)$/, function (a, b) { return aw[i].indexOf('FLIGHT') >= 0 ? '(' + Math.round(b / 60) + ' SEC AIRBORNE)' : a; }), 122, 105 + m.n * 22 + i * 11, 1, i % 2 ? '#9fe8ff' : '#ffe98a', 0);
        if (!aw.length) RR.text(ctx, 'A CLEAN, QUIET MATCH. SUSPICIOUS.', 122, 105 + m.n * 22, 1, DIM, 0);
        panel(ctx, W / 2 - 110, 276, 220, 58); if (st.t >= 50) listDraw(ctx, st, RESULTS, W / 2 - 96, 288, 23, 2, 192);
        hint(ctx, m.totalRounds + ' ROUNDS PLAYED     A: SELECT');
      }
    },
    settings: {
      update: function (st) { if (I.anyPressed('b')) { sfx('back'); ui.go('main'); return; } listUpdate(st, SETTINGS); },
      draw: function (ctx, st) { title(ctx, 'SETTINGS'); panel(ctx, 110, 48, 420, 292); listDraw(ctx, st, SETTINGS, 126, 56, 17.5, 2, 388); hint(ctx, 'LEFT/RIGHT: CHANGE   A: SELECT   B: BACK        SETTINGS ARE SAVED AUTOMATICALLY'); }
    },
    mapping: {
      update: function (st) {
        var b;
        if (st.listen) { b = I.captureButton(); if (b >= 0) { RR.settings.map[st.listen] = b; RR.saveSettings(); st.listen = null; ui.swallow = 3; sfx('confirm'); } else if (I.pressed('kb1', 'start')) st.listen = null; return; }
        if (I.anyPressed('b')) { sfx('back'); ui.go('settings'); return; }
        listUpdate(st, MAPPING);
      },
      draw: function (ctx, st) { title(ctx, 'CONTROLLER MAPPING'); panel(ctx, 110, 60, 420, 236); listDraw(ctx, st, MAPPING, 126, 74, 24, 2, 388);
        hint(ctx, st.listen ? 'PRESS THE GAMEPAD BUTTON FOR THIS ACTION (ESC CANCELS)' : 'A: REBIND   B: BACK     MENUS ALWAYS USE A = OK, B = BACK'); }
    },
    howto: {
      update: function () { if (I.anyPressed('b') || I.anyPressed('a')) { sfx('back'); ui.go('main'); } },
      draw: function (ctx) {
        var L = [['STICK/D-PAD', 'MOVE, AIM UP. HOLD DOWN = CROUCH, DOWN WHILE RUNNING = SLIDE'], ['A', 'JUMP, A AGAIN IN THE AIR = DOUBLE JUMP. HOLD = FLUTTER. DOWN+A: DROP'], ['X', 'SHOOT / USE WEAPON'],
          ['Y', 'GRAB / THROW (UP+Y HIGH, DOWN+Y DROP). PUTS ON HATS AND ARMOR'], ['B', 'QUACK! (TRIGGERS BEND THE PITCH, SETTINGS: RIBBIT)'], ['LB', 'STRAFE - HOLD TO KEEP FACING THE SAME WAY'], ['RB', 'RAGDOLL - GO LIMP, PRESS AGAIN TO GET UP'], ['MENU', 'PAUSE']], i;
        title(ctx, 'HOW TO PLAY'); panel(ctx, 40, 50, 560, 262);
        for (i = 0; i < L.length; i++) { RR.text(ctx, L[i][0], 180, 62 + i * 17, 2, GOLD, 1); RR.text(ctx, L[i][1], 194, 65 + i * 17, 1, WHITE, 0); }
        ['LAST FROG STANDING WINS THE ROUND. ONE HIT ELIMINATES - GRAB A WEAPON FROM THE GLOWING PADS FAST!',
          'FIRST TO THE TARGET SCORE WINS THE MATCH. IF A ROUND DRAGS ON, SUDDEN DEATH FLOODS THE ARENA.',
          'WATCH OUT: SPIKES, SLUDGE, LAVA, PITS, BARRELS (THEY CHAIN!), CRUMBLING PLATFORMS AND SLIP PEELS.',
          'ARMOR SOAKS ONE HIT. A KNOCKED-OUT FROG DROPS ITS HAT AND ARMOR - PRESS Y ON THEM TO WEAR THEM.',
          'FIRE SPREADS. BUMP ? BOXES FROM BELOW, BOUNCE ON SPRINGS, SMASH GLASS. Y ALSO CARRIES DIZZY FROGS.',
          'KEYBOARD 1: WASD, SPACE JUMP, E GRAB/THROW, F FIRE, Q CROAK, SHIFT STRAFE, R RAGDOLL, ESC PAUSE',
          'KEYBOARD 2: ARROWS, N JUMP, M FIRE, COMMA GRAB/THROW, SLASH CROAK, L STRAFE, K RAGDOLL, P PAUSE'].forEach(function (s, k) { RR.text(ctx, s, 52, 196 + k * 12 + (k > 4 ? 6 : 0), 1, k > 4 ? '#9fe8ff' : '#e8f0ff', 0); });
        hint(ctx, 'A / B: BACK');
      }
    },
    diag: {
      update: function (st) { st.hold = (I.anyPressed('b') || st.hold > 0) && anyHeld('b') ? (st.hold || 0) + 1 : 0; if (st.hold > 45 || I.pressed('kb1', 'start')) { sfx('back'); ui.go('main'); } },
      draw: function (ctx, st) {
        var ids = I.order, i, d, y = 52, k, api = !!(root.navigator && root.navigator.getGamepads), n = 0;
        title(ctx, 'CONTROLLER TEST');
        RR.text(ctx, 'GAMEPAD API: ' + (api ? 'AVAILABLE' : 'NOT AVAILABLE') + '    NATIVE XBOX BRIDGE: ' + (I.nativeActive() ? 'ACTIVE' : 'OFF') + '    PADS CONNECTED: ' + I.pads().length, W / 2, 44, 1, '#9fe8ff', 0.5);
        for (i = 0; i < ids.length && n < 6; i++) {
          d = I.devices[ids[i]];
          if (d.kind !== 'pad' && n > 4) continue;
          panel(ctx, 20, y + 4, 600, 38, d.connected ? null : 'rgba(60,20,24,0.85)');
          RR.text(ctx, d.id.toUpperCase(), 28, y + 9, 2, d.connected ? GREEN : '#ff6070', 0);
          RR.text(ctx, d.connected ? d.label : 'DISCONNECTED', 110, y + 12, 1, WHITE, 0);
          RR.text(ctx, 'SLOT: ' + (ui.lobby.deviceSlot(d.id) >= 0 ? 'P' + (ui.lobby.deviceSlot(d.id) + 1) : '-'), 560, y + 12, 1, DIM, 0);
          if (d.kind === 'pad') {
            for (k = 0; k < 16; k++) { ctx.fillStyle = (d.raw.buttons[k] || 0) > 0.35 ? GOLD : '#2a3650'; ctx.fillRect(28 + k * 26, y + 24, 22, 12); RR.text(ctx, BTN[k] || ['UP', 'DN', 'LF', 'RT'][k - 12] || String(k), 39 + k * 26, y + 27, 1, (d.raw.buttons[k] || 0) > 0.35 ? INK : DIM, 0.5); }
            for (k = 0; k < 4; k++) RR.text(ctx, 'AX' + k + ' ' + ((d.raw.axes[k] || 0) >= 0 ? '+' : '') + (d.raw.axes[k] || 0).toFixed(2), 452 + (k % 2) * 80, y + 24 + Math.floor(k / 2) * 8, 1, Math.abs(d.raw.axes[k] || 0) > 0.25 ? GOLD : DIM, 0);
          } else {
            ['left', 'right', 'up', 'down', 'jump', 'fire', 'grab', 'taunt', 'strafe', 'ragdoll', 'crouch', 'start'].forEach(function (f, q) { ctx.fillStyle = d.st[f] ? GOLD : '#2a3650'; ctx.fillRect(28 + q * 44, y + 24, 40, 12); RR.text(ctx, f, 48 + q * 44, y + 27, 1, d.st[f] ? INK : DIM, 0.5); });
          }
          y += 44; n++;
        }
        if (!I.pads().length) RR.text(ctx, 'NO GAMEPAD DETECTED YET - PRESS ANY BUTTON ON A CONTROLLER TO WAKE IT UP', W / 2, y + 16, 1, '#ffb0b0', 0.5);
        if (st.hold > 0) { ctx.fillStyle = GOLD; ctx.fillRect(0, H - 20, W * st.hold / 45, 3); }
        hint(ctx, 'HOLD B FOR 1 SECOND (OR PRESS ESC) TO EXIT      DEAD ZONE 0.25   TRIGGER THRESHOLD 0.35');
      }
    },
    credits: {
      update: function () { if (I.anyPressed('b') || I.anyPressed('a')) { sfx('back'); ui.go('main'); } },
      draw: function (ctx) {
        title(ctx, 'CREDITS'); panel(ctx, 100, 56, 440, 240);
        ['RIBBIT RUMBLE  V' + RR.VERSION, '', 'AN ORIGINAL COUCH PARTY BRAWLER', 'DESIGN, CODE, PIXEL ART, SOUND AND MUSIC', 'ALL GENERATED PROCEDURALLY', 'EXCEPT THE DUCK QUACK: FREESOUND_COMMUNITY (PIXABAY)',
          'ENGINE: HTML5 CANVAS 2D + WEB AUDIO + GAMEPAD API', 'FIXED 60 HZ SIMULATION, ZERO DEPENDENCIES', '', RR.LEVELS.length + ' ARENAS   ' + RR.WEAPON_IDS.length + ' WEAPONS   ' + (RR.HATS.length - 1) + ' HATS   3 BOT LEVELS', '',
          'THANKS FOR PLAYING. NOW GO QUACK AT YOUR FRIENDS.'].forEach(function (s, i) { RR.text(ctx, s, W / 2, 70 + i * 18, i === 0 ? 3 : (i > 4 ? 1 : 2), i === 0 ? GREEN : (i === 11 ? GOLD : WHITE), 0.5, i === 0 ? INK : null); });
        hint(ctx, 'A / B: BACK');
      }
    }
  };
  function drawMedal(ctx, x, y, medal, s) {
    var col = ['#3a4258', '#c07840', '#c8d0e0', '#ffd24a'][medal || 0], hi = ['#4a5268', '#e0a070', '#ffffff', '#fff6a8'][medal || 0];
    s = s || 1;
    ctx.fillStyle = '#ff5060'; ctx.fillRect(x - 3 * s, y - 9 * s, 2 * s, 6 * s); ctx.fillStyle = '#3fb4ff'; ctx.fillRect(x + s, y - 9 * s, 2 * s, 6 * s);
    RR.disc(ctx, x, y, 5 * s, INK); RR.disc(ctx, x, y, 4 * s, col); RR.disc(ctx, x - s, y - s, 2 * s, hi);
  }
  ui.drawMedal = drawMedal;
  // shared building blocks for the extra screens in ui-extra.js
  ui.kit = { panel: panel, hint: hint, title: title, listUpdate: listUpdate, listDraw: listDraw, bigFrog: bigFrog, sfx: sfx, wrap: wrap, onoff: onoff,
    INK: INK, GOLD: GOLD, WHITE: WHITE, DIM: DIM, GREEN: GREEN, anyHeld: function (n) { return anyHeld(n); } };
  ui.screens = SCREENS;
  function anyHeld(n) { var ids = I.list(), i; for (i = 0; i < ids.length; i++) if (I.held(ids[i], n)) return true; return false; }
})(typeof window !== 'undefined' ? window : this);


/* ---- src/ui-extra.js ---- */
/* RIBBIT RUMBLE - extra screens: arcade challenges, profiles, name entry, hat studio, hat rack */
(function (root) {
  'use strict';
  var RR = root.RR, ui = RR.ui, I = RR.input, K = ui.kit, S = ui.screens, W = RR.W, H = RR.H;
  var INK = K.INK, GOLD = K.GOLD, WHITE = K.WHITE, DIM = K.DIM, GREEN = K.GREEN, sfx = K.sfx, wrap = K.wrap;

  function padPressed(name) { var ids = I.pads(), i; for (i = 0; i < ids.length; i++) if (I.pressed(ids[i], name)) return ids[i]; return null; }
  function kbPressed(name) { return I.pressed('kb1', name) || I.pressed('kb2', name); }
  function backPressed() { return I.anyPressed('b'); }
  function lookOf(prof) {
    if (!prof) return { name: RR.NAMES[0], color: 0, skin: 0, hat: 0, profile: null };
    return { name: prof.name, color: prof.color, skin: prof.skin, hat: prof.hat === RR.CUSTOM_HAT ? (RR.profileHat(prof) || 0) : prof.hat, profile: prof.id };
  }
  function hatValue(prof, h) { return h === RR.CUSTOM_HAT ? RR.profileHat(prof) : h; }

  // ---------------------------------------------------------------- ARCADE
  S.arcade = {
    update: function (st) {
      var n = RR.CHALLENGES.length, nav = I.anyNav(), list = RR.loadProfiles(), d;
      if (st.prof === undefined) st.prof = ui.arcadeProf === undefined ? -1 : ui.arcadeProf;
      if (backPressed()) { sfx('back'); ui.go('main'); return; }
      if (nav.y) { st.cur = wrap(st.cur + nav.y, n); sfx('menuMove'); }
      if (I.anyPressed('lb') || I.anyPressed('rb') || nav.x) { st.prof = wrap(st.prof + 1 + (I.anyPressed('lb') || nav.x < 0 ? -1 : 1), list.length + 1) - 1; ui.arcadeProf = st.prof; sfx('menuMove'); }
      d = I.anyPressed('a') || I.anyPressed('start');
      if (d) {
        ui.lead = d; sfx('confirm');
        ui.startMatch(RR.challengeCfg(RR.CHALLENGES[st.cur], lookOf(list[st.prof] || null), d), 'arcade');
      }
    },
    draw: function (ctx, st) {
      var i, ch, y, medals = RR.loadMedals(), times = RR.loadBestTimes(), list = RR.loadProfiles(), prof = list[st.prof] || null, look = lookOf(prof), sel, golds = 0;
      K.title(ctx, 'ARCADE');
      K.panel(ctx, 30, 52, 290, 262);
      for (i = 0; i < RR.CHALLENGES.length; i++) {
        ch = RR.CHALLENGES[i]; y = 62 + i * 42; sel = i === st.cur;
        if (sel) { ctx.fillStyle = 'rgba(125,255,74,0.16)'; ctx.fillRect(34, y - 6, 282, 40); ctx.fillStyle = GREEN; ctx.fillRect(34, y - 6, 3, 40); }
        ui.drawMedal(ctx, 58, y + 14, medals[ch.id] || 0, 2);
        RR.text(ctx, ch.name, 84, y + 2, 2, sel ? WHITE : DIM, 0, sel ? INK : null);
        RR.text(ctx, medals[ch.id] ? RR.MEDALS[medals[ch.id]] + '  BEST ' + times[ch.id].toFixed(1) + 's' : 'NOT CLEARED YET', 84, y + 18, 1, medals[ch.id] ? GOLD : DIM, 0);
        if (medals[ch.id] === 3) golds++;
      }
      ch = RR.CHALLENGES[st.cur];
      K.panel(ctx, 334, 52, 276, 262);
      RR.text(ctx, ch.name, 472, 62, 3, GOLD, 0.5, INK);
      wrapText(ctx, ch.desc, 346, 92, 252, 1, WHITE);
      RR.text(ctx, 'GOLD', 360, 150, 2, GOLD, 0); RR.text(ctx, 'UNDER ' + ch.medals[0] + ' SEC', 590, 150, 2, WHITE, 1);
      RR.text(ctx, 'SILVER', 360, 170, 2, '#d8e0f0', 0); RR.text(ctx, 'UNDER ' + ch.medals[1] + ' SEC', 590, 170, 2, WHITE, 1);
      RR.text(ctx, 'BRONZE', 360, 190, 2, '#e0a070', 0); RR.text(ctx, 'JUST FINISH', 590, 190, 2, WHITE, 1);
      K.bigFrog(ctx, 400, 296, 4, { dir: 1, color: look.color, skin: look.skin, hat: look.hat, pose: 'idle', t: ui.t });
      RR.text(ctx, 'PLAYING AS', 446, 254, 1, DIM, 0);
      RR.text(ctx, '< ' + (prof ? prof.name : 'GUEST') + ' >', 446, 266, 2, WHITE, 0);
      RR.text(ctx, golds + ' / ' + RR.CHALLENGES.length + ' GOLD', 446, 288, 1, GOLD, 0);
      K.hint(ctx, 'UP/DOWN: CHALLENGE   LEFT/RIGHT OR LB/RB: PROFILE   A: GO!   B: BACK');
    }
  };
  function wrapText(ctx, txt, x, y, w, scale, col) {
    var words = txt.split(' '), line = '', i, ln = 0;
    for (i = 0; i < words.length; i++) {
      if (RR.textWidth(line + words[i], scale) > w && line) { RR.text(ctx, line, x, y + ln * 9 * scale, scale, col, 0); ln++; line = ''; }
      line += words[i] + ' ';
    }
    if (line) RR.text(ctx, line, x, y + ln * 9 * scale, scale, col, 0);
  }

  // ---------------------------------------------------------------- PROFILES
  S.profiles = {
    update: function (st) {
      var list = RR.loadProfiles(), items = profileItems(list);
      if (backPressed()) { sfx('back'); ui.go('main'); return; }
      st.cur = Math.min(st.cur, items.length - 1);
      K.listUpdate(st, items);
    },
    draw: function (ctx, st) {
      var list = RR.loadProfiles(), items = profileItems(list), p = list[st.cur], y;
      K.title(ctx, 'PROFILES');
      K.panel(ctx, 40, 56, 250, 258); K.listDraw(ctx, st, items, 56, 68, 22, 2, 218);
      K.panel(ctx, 306, 56, 294, 258);
      if (p) {
        K.bigFrog(ctx, 380, 190, 6, { dir: 1, color: p.color, skin: p.skin, hat: hatValue(p, p.hat), pose: 'idle', t: ui.t });
        RR.text(ctx, p.name, 453, 70, 3, RR.COLORS[p.color].light, 0.5, INK);
        y = 110;
        [['MATCHES', p.stats.matches], ['WINS', p.stats.wins], ['ROUNDS', p.stats.rounds], ['KOS', p.stats.kos], ['OUTS', p.stats.deaths], ['CROAKS', p.stats.croaks]].forEach(function (r, i) {
          RR.text(ctx, r[0], 456, y + i * 18, 1, DIM, 0); RR.text(ctx, String(r[1]), 590, y + i * 18 - 3, 2, WHITE, 1);
        });
        RR.text(ctx, p.hatGrid ? 'HAS A HAND-DRAWN HAT' : 'NO DRAWN HAT YET', 453, 290, 1, p.hatGrid ? GOLD : DIM, 0.5);
      } else {
        RR.text(ctx, 'PROFILES KEEP YOUR NAME,', 453, 120, 1, WHITE, 0.5);
        RR.text(ctx, 'LOOK, DRAWN HAT AND STATS.', 453, 134, 1, WHITE, 0.5);
        RR.text(ctx, 'PICK ONE IN THE LOBBY (TOP ROW).', 453, 160, 1, DIM, 0.5);
        RR.text(ctx, 'UP TO ' + RR.MAX_PROFILES + ' PROFILES.', 453, 174, 1, DIM, 0.5);
      }
      K.hint(ctx, 'A: SELECT   B: BACK');
    }
  };
  function profileItems(list) {
    var items = list.map(function (p) { return { label: p.name, act: function () { ui.go('profile'); ui.st.id = p.id; } }; });
    if (list.length < RR.MAX_PROFILES) items.push({ label: 'NEW PROFILE', act: function () { startNameEdit('', function (name) { var p = RR.addProfile(name); ui.go('profile'); ui.st.id = p.id; }, function () { ui.go('profiles'); }); } });
    items.push({ label: 'BACK', act: function () { ui.go('main'); } });
    return items;
  }

  // one profile: look, rename, draw hat, delete
  S.profile = {
    update: function (st) {
      var p = RR.profileById(st.id);
      if (!p) { ui.go('profiles'); return; }
      if (backPressed()) { sfx('back'); ui.go('profiles'); return; }
      if (st.cur !== 5) st.del = 0;
      K.listUpdate(st, profileMenu(p, st));
    },
    draw: function (ctx, st) {
      var p = RR.profileById(st.id);
      if (!p) return;
      K.title(ctx, p.name);
      K.panel(ctx, 40, 56, 330, 200); K.listDraw(ctx, st, profileMenu(p, st), 56, 68, 26, 2, 298);
      K.panel(ctx, 386, 56, 214, 200);
      K.bigFrog(ctx, 493, 216, 7, { dir: -1, color: p.color, skin: p.skin, hat: hatValue(p, p.hat), pose: 'idle', t: ui.t, croak: (ui.t % 140) < 28 ? Math.sin((ui.t % 140) / 28 * Math.PI) : 0 });
      if (st.del) RR.text(ctx, 'PRESS A AGAIN TO DELETE ' + p.name + ' FOR GOOD', W / 2, 270, 2, '#ff6070', 0.5, INK);
      K.hint(ctx, 'LEFT/RIGHT: CHANGE   A: SELECT   B: BACK');
    }
  };
  function profileMenu(p, st) {
    function upd(fn) { return function () { RR.updateProfile(p.id, fn); }; }
    function hats() { var out = [], h, tot = RR.lifetime(); for (h = 0; h < RR.HATS.length; h++) if (RR.hatUnlocked(h, tot)) out.push(h); if (p.hatGrid) out.push(RR.CUSTOM_HAT); return out; }
    function cycHat(d) { return upd(function (q) { var o = hats(), k = o.indexOf(q.hat); q.hat = o[wrap((k < 0 ? 0 : k) + d, o.length)]; }); }
    return [
      { label: 'COLOR', value: function () { return RR.COLORS[p.color].name; }, left: upd(function (q) { q.color = wrap(q.color - 1, RR.COLORS.length); }), right: upd(function (q) { q.color = wrap(q.color + 1, RR.COLORS.length); }) },
      { label: 'SKIN', value: function () { return RR.SKINS[p.skin]; }, left: upd(function (q) { q.skin = wrap(q.skin - 1, RR.SKINS.length); }), right: upd(function (q) { q.skin = wrap(q.skin + 1, RR.SKINS.length); }) },
      { label: 'HAT', value: function () { return p.hat === RR.CUSTOM_HAT ? 'MY DRAWN HAT' : RR.HATS[p.hat]; }, left: cycHat(-1), right: cycHat(1) },
      { label: 'RENAME', act: function () { startNameEdit(p.name, function (name) { RR.updateProfile(p.id, function (q) { q.name = RR.cleanName(name); }); ui.go('profile'); ui.st.id = p.id; ui.st.cur = 3; }, function () { ui.go('profile'); ui.st.id = p.id; ui.st.cur = 3; }); } },
      { label: 'DRAW A HAT', act: function () { ui.go('hatstudio'); ui.st.id = p.id; } },
      { label: 'DELETE PROFILE', act: function () { if (st.del) { RR.deleteProfile(p.id); ui.go('profiles'); } else st.del = 1; } },
      { label: 'BACK', act: function () { ui.go('profiles'); } }
    ];
  }

  // ---------------------------------------------------------------- NAME ENTRY (pad: up/down letters; keyboard: just type)
  // shared text entry: done(text) / cancel(); max letters (default the profile name length)
  function startNameEdit(name, done, cancel, max, heading) {
    var chars = [], i, src = String(name || 'FROG').toUpperCase();
    max = max || RR.NAME_MAX;
    for (i = 0; i < max; i++) chars.push(i < src.length && RR.NAME_CHARS.indexOf(src.charAt(i)) >= 0 ? src.charAt(i) : ' ');
    keyOnce(13); keyOnce(27);
    ui.go('nameedit'); ui.st.chars = chars; ui.st.pos = 0; ui.st.done = done; ui.st.cancel = cancel; ui.st.max = max; ui.st.heading = heading || 'NAME YOUR FROG'; I.takeTyped();
  }
  ui.textEntry = startNameEdit;
  S.nameedit = {
    update: function (st) {
      var nav = I.anyNav(), typed = I.takeTyped(), i, c, k, cs = RR.NAME_CHARS;
      for (i = 0; i < typed.length; i++) {
        c = typed[i];
        if (c === '\b') { st.pos = Math.max(0, st.pos - (st.chars[st.pos] === ' ' ? 1 : 0)); st.chars[st.pos] = ' '; }
        else if (cs.indexOf(c) >= 0 && st.pos < st.max) { st.chars[st.pos] = c; st.pos = Math.min(st.max - 1, st.pos + 1); }
      }
      if (typed.length) { sfx('menuMove'); return; }
      if (nav.x) { st.pos = wrap(st.pos + nav.x, st.max); sfx('menuMove'); }
      if (nav.y) { k = cs.indexOf(st.chars[st.pos]); st.chars[st.pos] = cs.charAt(wrap(k - nav.y, cs.length)); sfx('menuMove'); }
      if (padPressed('x')) { st.chars[st.pos] = ' '; sfx('back'); }
      if (padPressed('a') || padPressed('start') || keyOnce(13)) { sfx('confirm'); st.done(st.chars.join('')); return; }
      if (padPressed('b') || keyOnce(27)) { sfx('back'); st.cancel(); }
    },
    draw: function (ctx, st) {
      var i, cw = st.max > 10 ? 30 : 36, x0 = W / 2 - st.max * cw / 2, x;
      K.title(ctx, st.heading);
      K.panel(ctx, x0 - 20, 110, st.max * cw + 40, 90);
      for (i = 0; i < st.max; i++) {
        x = x0 + i * cw;
        ctx.fillStyle = i === st.pos ? 'rgba(125,255,74,0.25)' : 'rgba(255,255,255,0.06)'; ctx.fillRect(x, 124, cw - 6, 40);
        ctx.fillStyle = i === st.pos ? GREEN : DIM; ctx.fillRect(x, 164, cw - 6, 2);
        RR.text(ctx, st.chars[i] === ' ' ? '' : st.chars[i], x + (cw - 6) / 2, 132, cw > 30 ? 5 : 4, i === st.pos ? WHITE : '#c8d4e8', 0.5, INK);
        if (i === st.pos && (ui.t & 16)) { RR.text(ctx, '^', x + (cw - 6) / 2, 114, 1, GREEN, 0.5); RR.text(ctx, 'V', x + (cw - 6) / 2, 170, 1, GREEN, 0.5); }
      }
      RR.text(ctx, st.chars.join('').replace(/^\s+|\s+$/g, '') || '...', W / 2, 214, 2, GOLD, 0.5, INK);
      K.hint(ctx, 'PAD: UP/DOWN LETTER, LEFT/RIGHT MOVE, X ERASE, A DONE, B CANCEL     KEYBOARD: TYPE, ENTER DONE, ESC CANCEL');
    }
  };
  // Enter / Esc edges for the name screen (letters are typed, so the usual keyboard buttons are off here)
  var keyHits = {};
  if (root.addEventListener) root.addEventListener('keydown', function (e) { if ((e.keyCode === 13 || e.keyCode === 27) && !e.repeat) keyHits[e.keyCode] = true; });
  function keyOnce(k) { var h = keyHits[k]; keyHits[k] = false; return !!h; }

  // ---------------------------------------------------------------- HAT STUDIO (pixel editor for a profile's own hat)
  var CELL = 12;
  S.hatstudio = {
    update: function (st) {
      var p = RR.profileById(st.id), nav = I.anyNav(), g;
      if (!p) { ui.go('profiles'); return; }
      if (!st.grid) { st.grid = p.hatGrid ? JSON.parse(JSON.stringify(p.hatGrid)) : RR.blankHatGrid(); st.cx = 7; st.cy = 8; st.col = 4; st.clear = 0; }
      g = st.grid;
      if (I.anyPressed('b') || I.anyPressed('start')) { save(st, p); sfx('confirm'); ui.go('profile'); ui.st.id = p.id; ui.st.cur = 4; return; }
      if (nav.x) st.cx = wrap(st.cx + nav.x, RR.HAT_W);
      if (nav.y) st.cy = wrap(st.cy + nav.y, RR.HAT_H);
      if (I.anyPressed('lb')) { st.col = wrap(st.col - 2, RR.HAT_PALETTE.length - 1) + 1; sfx('menuMove'); }
      if (I.anyPressed('rb')) { st.col = wrap(st.col, RR.HAT_PALETTE.length - 1) + 1; sfx('menuMove'); }
      if (K.anyHeld('a')) { if (g[st.cy][st.cx] !== st.col) { g[st.cy][st.cx] = st.col; sfx('menuMove'); } }
      else if (K.anyHeld('x')) g[st.cy][st.cx] = 0;
      if (K.anyHeld('y')) { if (++st.clear > 60) { st.grid = RR.blankHatGrid(); st.clear = 0; sfx('back'); } } else st.clear = 0;
    },
    draw: function (ctx, st) {
      var p = RR.profileById(st.id), r, c, v, x0 = 60, y0 = 70, hat, i, px;
      if (!p || !st.grid) return;
      K.title(ctx, 'HAT STUDIO');
      K.panel(ctx, x0 - 10, y0 - 10, RR.HAT_W * CELL + 20, RR.HAT_H * CELL + 20);
      for (r = 0; r < RR.HAT_H; r++) for (c = 0; c < RR.HAT_W; c++) {
        v = st.grid[r][c];
        ctx.fillStyle = v ? RR.HAT_PALETTE[v] : ((r + c) & 1 ? '#202a3c' : '#1a2232'); ctx.fillRect(x0 + c * CELL, y0 + r * CELL, CELL, CELL);
      }
      // where the frog's eyes sit, for reference
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x0, y0 + RR.HAT_H * CELL, RR.HAT_W * CELL, 2);
      ctx.fillStyle = (ui.t & 8) ? WHITE : INK; ctx.fillRect(x0 + st.cx * CELL - 1, y0 + st.cy * CELL - 1, CELL + 2, 2); ctx.fillRect(x0 + st.cx * CELL - 1, y0 + st.cy * CELL + CELL - 1, CELL + 2, 2);
      ctx.fillRect(x0 + st.cx * CELL - 1, y0 + st.cy * CELL - 1, 2, CELL + 2); ctx.fillRect(x0 + st.cx * CELL + CELL - 1, y0 + st.cy * CELL - 1, 2, CELL + 2);
      // palette
      for (i = 1; i < RR.HAT_PALETTE.length; i++) {
        px = x0 + (i - 1) * 15;
        ctx.fillStyle = i === st.col ? WHITE : INK; ctx.fillRect(px - 2, 206, 15, 15);
        ctx.fillStyle = RR.HAT_PALETTE[i]; ctx.fillRect(px, 208, 11, 11);
      }
      RR.text(ctx, 'LB / RB: COLOR', x0, 228, 1, DIM, 0);
      if (st.clear > 0) { ctx.fillStyle = '#ff6070'; ctx.fillRect(x0, 240, Math.round(168 * st.clear / 60), 3); RR.text(ctx, 'CLEARING...', x0, 248, 1, '#ff6070', 0); }
      // live preview on the frog
      hat = RR.customHat(st.grid);
      K.panel(ctx, 300, 60, 300, 250);
      K.bigFrog(ctx, 400, 270, 8, { dir: 1, color: p.color, skin: p.skin, hat: hat, pose: 'idle', t: ui.t });
      K.bigFrog(ctx, 540, 270, 3, { dir: -1, color: p.color, skin: p.skin, hat: hat, pose: (ui.t % 60) < 20 ? 'jump' : 'idle', t: ui.t });
      RR.text(ctx, 'IN GAME SIZE', 540, 286, 1, DIM, 0.5);
      K.hint(ctx, 'MOVE: STICK/D-PAD   A: PAINT (HOLD + MOVE)   X: ERASE   HOLD Y: CLEAR ALL   B / MENU: SAVE AND BACK');
    }
  };
  function save(st, p) {
    var empty = !RR.customHat(st.grid);
    RR.updateProfile(p.id, function (q) { q.hatGrid = empty ? null : st.grid; if (!empty) q.hat = RR.CUSTOM_HAT; else if (q.hat === RR.CUSTOM_HAT) q.hat = 0; });
  }

  // ---------------------------------------------------------------- HAT RACK (all hats and how to unlock them)
  S.hatrack = {
    update: function (st) {
      var nav = I.anyNav(), n = RR.HATS.length - 1;
      if (backPressed() || I.anyPressed('a')) { sfx('back'); ui.go('main'); return; }
      if (nav.x) { st.cur = wrap(st.cur + nav.x, n); sfx('menuMove'); }
      if (nav.y) { st.cur = wrap(st.cur + nav.y * 8, n); sfx('menuMove'); }
    },
    draw: function (ctx, st) {
      var tot = RR.lifetime(), h, x, y, ok, pr, sel, open = 0, cur;
      K.title(ctx, 'HAT RACK');
      for (h = 1; h < RR.HATS.length; h++) {
        x = 46 + ((h - 1) % 8) * 70; y = 62 + Math.floor((h - 1) / 8) * 100; ok = RR.hatUnlocked(h, tot); sel = st.cur === h - 1;
        if (ok) open++;
        K.panel(ctx, x, y, 62, 88, sel ? 'rgba(40,70,40,0.95)' : null);
        if (ok) K.bigFrog(ctx, x + 31, y + 66, 3, { dir: 1, color: (h * 3) % RR.COLORS.length, skin: 0, hat: h, pose: 'idle', t: ui.t + h * 20 });
        else { ctx.globalAlpha = 0.35; K.bigFrog(ctx, x + 31, y + 66, 3, { dir: 1, color: 7, skin: 0, hat: 0, pose: 'idle', t: 0 }); ctx.globalAlpha = 1; RR.text(ctx, '?', x + 31, y + 14, 3, DIM, 0.5); }
        RR.text(ctx, ok ? RR.HATS[h] : 'LOCKED', x + 31, y + 76, 1, ok ? WHITE : DIM, 0.5);
      }
      cur = st.cur + 1; pr = RR.hatProgress(cur, tot);
      K.panel(ctx, 46, 270, 548, 44);
      RR.text(ctx, RR.hatUnlocked(cur, tot) ? RR.HATS[cur] : 'LOCKED HAT', 60, 280, 2, GOLD, 0);
      RR.text(ctx, pr ? pr.text + '   (' + pr.have + ' / ' + pr.need + ')' : 'AVAILABLE FROM THE START', 60, 300, 1, WHITE, 0);
      RR.text(ctx, open + ' / ' + (RR.HATS.length - 1) + ' HATS', 580, 280, 2, WHITE, 1);
      K.hint(ctx, 'MOVE: BROWSE   A / B: BACK        DRAW YOUR OWN HAT IN PROFILES');
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/ui-story.js ---- */
/* RIBBIT RUMBLE - story mode screens: intro, campaign map (the chopper flies between missions), squad roster, the mission itself, ending */
(function (root) {
  'use strict';
  var RR = root.RR, ui = RR.ui, I = RR.input, K = ui.kit, S = ui.screens, W = RR.W, H = RR.H;
  var INK = K.INK, GOLD = K.GOLD, WHITE = K.WHITE, DIM = K.DIM, GREEN = K.GREEN, sfx = K.sfx;
  var STRIPS = RR.STRIPS, GX = W / 2, GY = 142, GR = 120;   // the globe on the campaign screen

  function devLabel(id) { var d = I.dev(id); return d ? (d.label || id).toUpperCase() : id; }
  function saveRules() { RR.storage.set('ribbit-rumble-rules-v1', ui.rules); ui.lobby.botDiff = ui.rules.diff; }

  ui.storyStart = function (mi, squad, zone) {
    var c = { players: squad.map(function (d, i) { return { device: d, name: 'P' + (i + 1) }; }), mission: mi, zone: zone | 0, diff: ui.rules.diff, maxParts: RR.settings.perfMode ? 140 : 360 };
    ui.storyCfg = c; ui.storySquad = squad.slice();
    if (ui.storySeen === undefined) ui.storySeen = RR.stripsDone(RR.storyProgress());
    ui.story = new RR.Story(c); ui.sgame = { paused: false, cur: 0, t: 0 };
    RR.render.invalidate();
    ui.go('storygame'); RR.audio.music('story');
  };

  // sound, music and rumble of the NEW HERO scene; t counts up from 1
  function cineCues(hi, t, squad) {
    var h = RR.HEROES[hi], C = RR.CINE, i;
    function buzz(s, ms) { for (i = 0; i < squad.length; i++) I.vibrate(squad[i], s, ms); }
    if (t === 1) { RR.audio.music('hero_' + h.id); sfx('rope'); }
    if (t === C.reveal) { sfx('explosion'); buzz(0.9, 220); }
    if (t === C.power) { sfx(RR.CINE_SFX[h.power]); buzz(0.5, 260); }
    if (h.power === 'slam' && t === C.power + 30) { sfx('quake'); buzz(1, 320); }
    if (h.power === 'strike' && (t === C.power + 28 || t === C.power + 46 || t === C.power + 64)) { sfx('explosion'); buzz(0.7, 160); }
    if (h.power === 'thunder' && t === C.power + 40) sfx('thunder');
    if (h.power === 'quake' && t === C.power + 44) { sfx('quake'); buzz(1, 300); }
    if (h.power === 'dash' && t === C.power + 46) sfx('dash');
  }

  function squadBox(ctx, squad, x, y) {
    var i, d, txt;
    for (i = 0; i < 4; i++) {
      d = squad[i];
      ctx.fillStyle = d ? 'rgba(125,255,74,0.14)' : 'rgba(255,255,255,0.05)'; ctx.fillRect(x + i * 76, y, 72, 22);
      RR.text(ctx, 'P' + (i + 1), x + i * 76 + 4, y + 3, 1, d ? GREEN : DIM, 0);
      txt = d ? devLabel(d) : 'PRESS A';
      RR.text(ctx, txt.length > 13 ? txt.slice(0, 12) + '.' : txt, x + i * 76 + 4, y + 12, 1, d ? WHITE : DIM, 0);
    }
  }

  // ------------------------------------------------------------------ intro
  S.storyintro = {
    update: function (st) {
      if (st.t > 30 && (I.anyPressed('a') || I.anyPressed('start') || I.anyPressed('b'))) {
        var p = RR.storyProgress(); p.seenIntro = true; RR.saveStoryProgress(p); sfx('confirm'); ui.go('storymap');
      }
    },
    draw: function (ctx, st) {
      var t = st.t, i, n = Math.floor(t / 2), shown = 0, line;
      ctx.fillStyle = 'rgba(6,10,20,0.55)'; ctx.fillRect(0, 0, W, H);
      RR.drawHeli(ctx, (t * 1.6) % (W + 260) - 130, 70 + Math.sin(t * 0.05) * 4, { t: t, tilt: 0.12, dir: 1 });
      RR.text(ctx, 'OPERATION LILYPAD', W / 2, 120, 5, GOLD, 0.5, INK);
      for (i = 0; i < RR.STORY_INTRO.length; i++) {
        line = RR.STORY_INTRO[i];
        if (shown >= n) break;
        RR.text(ctx, line.slice(0, Math.max(0, n - shown)), W / 2, 176 + i * 18, 2, i >= 3 ? GREEN : WHITE, 0.5, INK);
        shown += line.length + 4;
      }
      if (t > 30) K.hint(ctx, 'A: CONTINUE');
    }
  };

  // ------------------------------------------------------------------ campaign map: fly the chopper round the globe
  function stripOpen(done) { return Math.min(done + 1, STRIPS.length); }
  S.storymap = {
    update: function (st) {
      var prog = RR.storyProgress(), done = RR.stripsDone(prog), open = stripOpen(done), d, i, mx = 0, my = 0, v, s;
      if (!st.init) {
        st.init = true; st.squad = ui.storySquad && ui.storySquad.length ? ui.storySquad.filter(function (id) { return I.connected(id); }) : [];
        if (!st.squad.length) st.squad = [ui.lead];
        if (ui.storySeen === undefined) ui.storySeen = done;
        i = ui.storyCur === undefined ? open - 1 : Math.min(ui.storyCur, open - 1);
        st.lib = done > ui.storySeen ? { from: ui.storySeen, t: 0 } : null;
        st.g = RR.globeNew(st.lib ? done - 1 : i); ui.storySeen = done;
      }
      st.done = done; st.open = open;
      if (st.launch) {   // the chopper dives at the strip
        if (++st.launch > 46) { ui.storyCur = st.g.sel; s = STRIPS[st.g.sel]; ui.storyStart(s.mi, st.squad, s.zi); }
        return;
      }
      if (st.lib) {      // a strip was just freed: it turns green, then the chopper heads for the next one
        if (++st.lib.t === 20) sfx('rescue');
        if (st.lib.t > 100) { st.lib = null; if (done < STRIPS.length) st.g.auto = done; }
      }
      for (i = 0; i < st.squad.length; i++) { d = I.dev(st.squad[i]); if (!d || !d.connected) continue; v = d.st; mx += (Math.abs(v.mx) > 0.2 ? v.mx : 0) || (v.right ? 1 : 0) - (v.left ? 1 : 0); my += (Math.abs(v.my) > 0.2 ? v.my : 0) || (v.down ? 1 : 0) - (v.up ? 1 : 0); }
      i = st.g.sel;
      RR.globeStep(st.g, RR.clamp(mx, -1, 1), RR.clamp(my, -1, 1), open);
      if (st.g.sel !== i && st.g.sel >= 0) { sfx('menuMove'); if (st.g.sel < open) ui.storyCur = st.g.sel; }
      if (I.anyPressed('x')) { st.g.auto = RR.globeNext(st.g, open); sfx('confirm'); }
      if (I.anyPressed('lb') || I.anyPressed('rb')) { ui.rules.diff = RR.diffStep(ui.rules.diff, I.anyPressed('lb') ? -1 : 1); saveRules(); sfx('menuMove'); }
      if (I.anyPressed('y')) { sfx('confirm'); ui.storySquad = st.squad.slice(); ui.go('storyheroes'); return; }
      d = I.anyPressed('b');
      if (d) { i = st.squad.indexOf(d); if (i > 0) { st.squad.splice(i, 1); sfx('back'); } else { sfx('back'); ui.storySquad = null; ui.go('main'); return; } }
      d = I.anyPressed('a') || I.anyPressed('start');
      if (d) {
        if (st.squad.indexOf(d) < 0) { if (st.squad.length < 4) { st.squad.push(d); sfx('join'); I.vibrate(d, 0.4, 130); } }
        else if (st.g.sel >= 0 && st.g.sel < open) { st.launch = 1; st.lib = null; sfx('strike'); I.vibrate(d, 0.6, 300); }
        else { sfx('empty'); st.nope = 40; }
      }
      if (st.nope > 0) st.nope--;
      if ((ui.t % 9) === 0) sfx('rotor', 0.35 + Math.min(0.4, Math.abs(st.g.vx) * 0.3));
    },
    draw: function (ctx, st) {
      var prog, m, i, best, t = ui.t, d = ui.rules.diff, sd, g = st.g, s, k, z, bob, name, col;
      if (!st.init) return;
      prog = RR.storyProgress();
      ctx.fillStyle = '#070b18'; ctx.fillRect(0, 0, W, H);
      for (i = 0; i < 90; i++) { k = (((i * 137.5) % 720 - g.lon * 2) % 720 + 720) % 720; ctx.fillStyle = (i + (t >> 4)) % 9 ? 'rgba(200,220,255,0.5)' : '#ffffff'; if (k < W) ctx.fillRect(Math.round(k), Math.round(((i * 223.7) % H + g.lat * 1.2 + H) % H), i % 7 ? 1 : 2, i % 7 ? 1 : 2); }
      k = st.launch ? st.launch / 46 : 0; z = 1 + k * k * 3.2;
      RR.drawGlobe(ctx, g, GX, GY, GR * z, { t: t, done: st.done, open: st.open, lib: st.lib, sel: g.sel, target: st.launch || st.done >= STRIPS.length ? -1 : st.done });
      // the chopper and its shadow on the ground
      bob = Math.sin(t * 0.07) * 2;
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#000000'; ctx.fillRect(GX - 16 + 5, GY + 8, 32, 4); ctx.fillRect(GX - 10 + 5, GY + 6, 20, 8); ctx.globalAlpha = 1;
      RR.drawHeli(ctx, GX, GY - 20 + bob + k * 22, { t: t, tilt: RR.clamp(g.tilt, -0.28, 0.28) * 1, dir: g.dir, scale: 0.62 * (1 + k * 1.4) });
      if (st.launch) { ctx.globalAlpha = RR.clamp((st.launch - 26) / 20, 0, 1); ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; return; }

      RR.text(ctx, 'OPERATION', 12, 10, 2, WHITE, 0, INK); RR.text(ctx, 'LILYPAD', 12, 26, 3, GOLD, 0, INK);
      RR.text(ctx, 'FREE STRIPS', W - 12, 10, 1, DIM, 1); RR.text(ctx, st.done + '/' + STRIPS.length, W - 12, 20, 3, GREEN, 1, INK);
      for (i = 0; i < STRIPS.length; i++) { ctx.fillStyle = i < st.done ? '#5cd64c' : (i < st.open ? GOLD : '#5c2c38'); ctx.fillRect(W - 12 - (STRIPS.length - i) * 9, 44, 7, 5); }
      if (st.lib && st.lib.t > 20) RR.text(ctx, STRIPS[st.done - 1].zi === RR.MISSIONS[STRIPS[st.done - 1].mi].zones.length - 1 ? STRIPS[st.done - 1].land + ' IS FREE!' : 'STRIP LIBERATED!', W / 2, 62, 3, GREEN, 0.5, INK);

      K.panel(ctx, 10, 268, 620, 72);
      s = g.sel >= 0 ? STRIPS[g.sel] : null; sd = RR.storyDiff(d);
      if (s) {
        m = RR.MISSIONS[s.mi]; best = prog.best[m.id];
        name = g.sel < st.done ? 'LIBERATED' : (g.sel < st.open ? 'READY FOR THE DROP' : 'HELD BY THE TOADS'); col = g.sel < st.done ? GREEN : (g.sel < st.open ? GOLD : '#ff6070');
        RR.text(ctx, m.name, 20, 274, 2, g.sel < st.open ? WHITE : '#a8909a', 0, INK);
        RR.text(ctx, s.land + '   STRIP ' + (s.zi + 1) + ' OF ' + m.zones.length + (best ? '   BEST ' + (best / 60).toFixed(1) + 'S' : ''), 20, 290, 1, '#c8d4e8', 0);
        RR.text(ctx, g.sel < st.open ? name : name + ' - FREE THE STRIP BEFORE IT FIRST', 20, 300, 1, st.nope && (t & 4) ? WHITE : col, 0);
      } else { RR.text(ctx, 'OPEN WATER', 20, 274, 2, DIM, 0, INK); RR.text(ctx, 'FLY OVER A STRIP OF LAND TO CHOOSE IT. X FLIES THERE FOR YOU.', 20, 292, 1, st.nope && (t & 4) ? WHITE : DIM, 0); }
      RR.text(ctx, 'TOADS: ', 400, 274, 1, DIM, 0); RR.text(ctx, '< ' + RR.DIFFS[d] + ' >', 440, 274, 1, RR.DIFF_COLORS[d], 0);
      RR.text(ctx, 'SQUAD LIVES ' + sd.lives + ' +2 PER EXTRA FROG', 400, 286, 1, DIM, 0);
      RR.text(ctx, 'HEROES ' + prog.heroes + '/' + RR.HEROES.length, 400, 298, 1, DIM, 0);
      squadBox(ctx, st.squad, 20, 312);
      if (st.squad.length < 4) RR.text(ctx, 'MORE FROGS: PRESS A', 330, 318, 1, (t & 32) ? GREEN : DIM, 0);
      K.hint(ctx, 'STICK: FLY   A: DROP IN   X: NEXT STRIP   LB/RB: TOAD LEVEL   Y: HEROES   B: BACK');
    }
  };

  // ------------------------------------------------------------------ heroes roster
  S.storyheroes = {
    update: function (st) {
      var nav = I.anyNav(), n = RR.storyProgress().heroes, i;
      if (st.cine) {   // watching a hero's entrance again
        st.cine.t++; cineCues(st.cine.hi, st.cine.t, [ui.lead]);
        if (st.cine.t >= RR.CINE.life || (st.cine.t > 12 && (I.anyPressed('a') || I.anyPressed('b')))) { st.cine = null; RR.audio.music('menu'); }
        return;
      }
      if (nav.x || nav.y) { i = st.cur + nav.x + nav.y * 2; if (i >= 0 && i < RR.HEROES.length) { st.cur = i; sfx('menuMove'); } }
      if (I.anyPressed('a')) { if (st.cur < n) st.cine = { hi: st.cur, t: 0 }; else sfx('empty'); return; }
      if (I.anyPressed('b') || I.anyPressed('y')) { sfx('back'); ui.go('storymap'); }
    },
    draw: function (ctx, st) {
      var prog = RR.storyProgress(), i, Hh, x, y, open, c;
      if (st.cine) { RR.drawHeroCine(ctx, st.cine.hi, st.cine.t, prog.heroes); return; }
      K.title(ctx, 'THE SQUAD');
      for (i = 0; i < RR.HEROES.length; i++) {
        Hh = RR.HEROES[i]; x = 18 + (i % 2) * 308; y = 48 + Math.floor(i / 2) * 70; open = i < prog.heroes; c = RR.COLORS[Hh.color];
        if (i === st.cur) { ctx.fillStyle = (ui.t & 16) ? GOLD : WHITE; ctx.fillRect(x - 2, y - 2, 300, 66); }
        K.panel(ctx, x, y, 296, 62);
        if (open) {
          K.bigFrog(ctx, x + 30, y + 54, 3, { dir: 1, color: Hh.color, skin: Hh.skin, hat: Hh.hat, pose: 'idle', t: ui.t + i * 20, item: RR.WEAPONS[Hh.gun] });
          RR.text(ctx, Hh.name, x + 64, y + 6, 2, c.light, 0, INK);
          RR.text(ctx, 'GUN: ' + RR.WEAPONS[Hh.gun].name, x + 64, y + 24, 1, DIM, 0);
          RR.text(ctx, 'Y: ' + Hh.powerName, x + 64, y + 36, 1, GOLD, 0);
          RR.text(ctx, Hh.desc, x + 64, y + 48, 1, '#c8d4e8', 0);
        } else {
          ctx.globalAlpha = 0.25; K.bigFrog(ctx, x + 30, y + 54, 3, { dir: 1, color: 7, skin: Hh.skin, hat: 0, pose: 'idle', t: 0 }); ctx.globalAlpha = 1;
          RR.text(ctx, '? ? ?', x + 64, y + 10, 2, DIM, 0);
          RR.text(ctx, 'FREE A CAGED FROG IN A MISSION', x + 64, y + 32, 1, DIM, 0);
          RR.text(ctx, 'TO UNLOCK THIS HERO', x + 64, y + 42, 1, DIM, 0);
        }
      }
      K.hint(ctx, 'FREE CAGED FROGS TO UNLOCK HEROES.   A: WATCH THE ENTRANCE   B: BACK');
    }
  };

  // ------------------------------------------------------------------ the mission
  var SPAUSE = [
    { label: 'RESUME', act: function () { ui.sgame.paused = false; } },
    { label: 'RESTART MISSION', act: function () { ui.storyStart(ui.story.mi, ui.storySquad, ui.story.startZone); } },
    { label: 'QUIT TO MAP', act: function () { ui.story = null; ui.go('storymap'); } }
  ];
  function squadPressed(name) { var sq = ui.storySquad || [], i; for (i = 0; i < sq.length; i++) if (I.pressed(sq[i], name)) return sq[i]; return null; }
  S.storygame = {
    update: function () {
      var s = ui.story, g = ui.sgame, w, i, q, d;
      if (!s) { ui.go('storymap'); return; }
      g.t++;
      if (g.paused) {
        if (I.anyPressed('b') || I.anyPressed('start')) { g.paused = false; sfx('back'); return; }
        K.listUpdate(g, SPAUSE); return;
      }
      if (s.cine) {   // NEW HERO: full screen, own music, the fight is frozen
        if (s.cine.t > RR.CINE.skip && s.cine.t < RR.CINE.life - 15 && (squadPressed('a') || squadPressed('start'))) s.cine.t = RR.CINE.life - 15;
        i = s.cine; s.update(null);
        if (s.cine === i) cineCues(i.hi, i.t, ui.storySquad); else if (!s.cine) RR.audio.music('story');
        return;
      }
      if (I.anyPressed('start') && s.state !== 'won' && s.state !== 'failed' && s.state !== 'brief') { g.paused = true; g.cur = 0; sfx('confirm'); return; }
      if (s.state === 'brief' && ((g.t > 30 && (squadPressed('a') || squadPressed('start'))) || s.timer > 900)) { sfx('confirm'); s.go(); }
      s.update(function (k) { var dv = I.dev(s.cfg.players[k].device); return dv && dv.connected ? dv.st : null; });
      w = s.world;
      for (i = 0; i < w.sfxQ.length; i++) { q = w.sfxQ[i]; RR.audio.play(q.name, q.pitch); }
      w.sfxQ.length = 0;
      for (i = 0; i < w.rumbleQ.length; i++) { q = w.rumbleQ[i]; d = s.cfg.players[q.idx]; if (d && q.idx < s.n) I.vibrate(d.device, q.s, q.d, q.t); }
      w.rumbleQ.length = 0;
      if (s.state === 'won' && s.timer > 80) {
        if (s.timer === 81) RR.audio.music('menu');
        if (I.anyPressed('a')) { sfx('confirm'); ui.storyCur = undefined; ui.story = null; ui.go(s.mi === RR.MISSIONS.length - 1 ? 'storyend' : 'storymap'); }
      }
      if (s.state === 'failed' && s.timer > 60) {
        if (I.anyPressed('a')) { sfx('confirm'); ui.storyStart(s.mi, ui.storySquad, s.zone); return; }
        if (I.anyPressed('b')) { sfx('back'); ui.story = null; ui.go('storymap'); }
      }
    },
    draw: function (ctx) {
      var s = ui.story, g = ui.sgame, i, k, y, Hh;
      if (!s) return;
      RR.render.world(ctx, s);
      if (s.cine) RR.drawHeroCine(ctx, s.cine.hi, s.cine.t, s.cine.n);
      if (s.state === 'brief') {
        ctx.fillStyle = 'rgba(6,10,20,0.72)'; ctx.fillRect(0, 0, W, H);
        RR.text(ctx, 'MISSION ' + (s.mi + 1), W / 2, 42, 2, DIM, 0.5, INK);
        RR.text(ctx, s.mission.name, W / 2, 60, 5, GOLD, 0.5, INK);
        k = Math.floor(s.timer / 2);
        for (i = 0; i < s.mission.brief.length; i++) { y = s.mission.brief[i]; RR.text(ctx, y.slice(0, Math.max(0, k)), W / 2, 112 + i * 18, 2, WHITE, 0.5, INK); k -= y.length + 3; }
        K.panel(ctx, 70, 186, 500, 112);
        RR.text(ctx, 'YOUR SQUAD', W / 2, 192, 1, DIM, 0.5);
        for (i = 0; i < s.n; i++) {
          Hh = RR.HEROES[s.heroOf[i]];
          K.bigFrog(ctx, W / 2 - (s.n - 1) * 60 + i * 120, 250, 3, { dir: 1, color: Hh.color, skin: Hh.skin, hat: Hh.hat, pose: 'idle', t: ui.t + i * 30, item: RR.WEAPONS[Hh.gun] });
          RR.text(ctx, 'P' + (i + 1) + ' ' + Hh.name, W / 2 - (s.n - 1) * 60 + i * 120, 258, 1, RR.COLORS[Hh.color].light, 0.5, INK);
          RR.text(ctx, 'Y: ' + Hh.powerName, W / 2 - (s.n - 1) * 60 + i * 120, 270, 1, GOLD, 0.5, INK);
        }
        RR.text(ctx, 'X SHOOT   A JUMP   Y SUPERPOWER   B QUACK   FREE THE CAGED FROGS!', W / 2, 284, 1, '#c8d4e8', 0.5);
        if (g.t > 30) RR.text(ctx, 'A: LET US GO!', W / 2, 312, 3, (ui.t & 16) ? GREEN : WHITE, 0.5, INK);
      } else if (s.state === 'won') {
        k = Math.min(1, s.timer / 30);
        ctx.fillStyle = 'rgba(6,10,20,' + (0.7 * k) + ')'; ctx.fillRect(0, 0, W, H);
        RR.drawHeli(ctx, W / 2 + Math.sin(ui.t * 0.02) * 30, 80, { t: ui.t, tilt: 0.05, dir: 1, scale: 1 });
        RR.text(ctx, 'MISSION COMPLETE!', W / 2, 128, 5, GREEN, 0.5, INK);
        RR.text(ctx, s.mission.name + ' IS LIBERATED', W / 2, 168, 2, WHITE, 0.5, INK);
        RR.text(ctx, 'TIME ' + (s.stats.ticks / 60).toFixed(1) + 'S    TOADS ' + s.stats.kills + '    FROGS FREED ' + s.stats.rescued + '    LIVES LEFT ' + s.lives, W / 2, 196, 1, GOLD, 0.5, INK);
        for (i = 0; i < s.stats.unlocked.length; i++) { Hh = RR.HEROES[s.stats.unlocked[i]]; RR.text(ctx, 'NEW HERO: ' + Hh.name + ' - ' + Hh.powerName, W / 2, 214 + i * 12, 1, RR.COLORS[Hh.color].light, 0.5, INK); }
        if (s.timer > 80) RR.text(ctx, 'A: ' + (s.mi === RR.MISSIONS.length - 1 ? 'THE END' : 'BACK TO THE GLOBE'), W / 2, 300, 3, (ui.t & 16) ? GOLD : WHITE, 0.5, INK);
      } else if (s.state === 'failed') {
        ctx.fillStyle = 'rgba(30,6,10,' + Math.min(0.7, s.timer / 40) + ')'; ctx.fillRect(0, 0, W, H);
        RR.text(ctx, 'MISSION FAILED', W / 2, 120, 5, '#ff6070', 0.5, INK);
        RR.text(ctx, 'THE SQUAD IS OUT OF LIVES', W / 2, 162, 2, WHITE, 0.5, INK);
        if (s.timer > 60) RR.text(ctx, 'A: TRY THIS ZONE AGAIN    B: BACK TO THE MAP', W / 2, 220, 2, (ui.t & 16) ? GOLD : WHITE, 0.5, INK);
      }
      if (g.paused) {
        ctx.fillStyle = 'rgba(10,14,22,0.7)'; ctx.fillRect(0, 0, W, H);
        RR.text(ctx, 'PAUSED', W / 2, 84, 6, GOLD, 0.5, INK);
        K.panel(ctx, W / 2 - 130, 140, 260, 92); K.listDraw(ctx, g, SPAUSE, W / 2 - 116, 154, 25, 2, 232);
        K.hint(ctx, 'A: SELECT   B / MENU: RESUME');
      }
    }
  };

  // ------------------------------------------------------------------ the end
  S.storyend = {
    update: function (st) { if (st.t > 60 && (I.anyPressed('a') || I.anyPressed('b'))) { sfx('confirm'); ui.go('storymap'); } },
    draw: function (ctx, st) {
      var t = st.t, i, Hh, x;
      ctx.fillStyle = 'rgba(6,10,20,0.45)'; ctx.fillRect(0, 0, W, H);
      RR.drawHeli(ctx, (t * 1.4) % (W + 260) - 130, 52 + Math.sin(t * 0.05) * 4, { t: t, tilt: 0.1, dir: 1 });
      RR.text(ctx, 'THE GREAT SWAMP IS FREE!', W / 2, 100, 4, GOLD, 0.5, INK);
      for (i = 0; i < RR.STORY_ENDING.length; i++) RR.text(ctx, RR.STORY_ENDING[i], W / 2, 140 + i * 16, 2, i === 3 ? GREEN : WHITE, 0.5, INK);
      for (i = 0; i < RR.HEROES.length; i++) {
        Hh = RR.HEROES[i]; x = 60 + i * 74;
        K.bigFrog(ctx, x, 318 - Math.abs(Math.sin(t * 0.12 + i)) * 10, 2, { dir: i % 2 ? -1 : 1, color: Hh.color, skin: Hh.skin, hat: Hh.hat, pose: 'idle', t: t + i * 9, croak: ((t + i * 20) % 90) < 20 ? 0.8 : 0 });
      }
      if (t > 60) K.hint(ctx, 'THANK YOU FOR PLAYING OPERATION LILYPAD!   A: BACK TO THE MAP');
    }
  };
})(typeof window !== 'undefined' ? window : this);


/* ---- src/ui-editor.js ---- */
/* RIBBIT RUMBLE - level editor: paint arenas tile by tile, test-play them, save to 4 slots */
(function (root) {
  'use strict';
  var RR = root.RR, ui = RR.ui, I = RR.input, K = ui.kit, S = ui.screens, W = RR.W, H = RR.H, T = RR.TILE, COLS = RR.COLS, ROWS = RR.ROWS, TL = RR.TILES;
  var INK = K.INK, GOLD = K.GOLD, WHITE = K.WHITE, DIM = K.DIM, GREEN = K.GREEN, sfx = K.sfx, wrap = K.wrap;
  var BRUSHES = [
    ['#', 'WALL'], ['=', 'PLATFORM'], ['I', 'ICE'], ['^', 'SPIKES'], ['~', 'LAVA / GOO'], ['<', 'CONVEYOR LEFT'], ['>', 'CONVEYOR RIGHT'],
    ['B', 'CRATE'], ['F', 'FALLING PLATFORM'], ['G', 'GLASS'], ['J', 'SPRING'], ['Q', 'ITEM BOX'], ['D', 'DOOR'],
    ['P', 'SPAWN POINT'], ['W', 'WEAPON PAD'], ['X', 'BARREL'], ['T', 'TELEPORTER']
  ];
  var MIRROR = { '<': '>', '>': '<' };

  function mk(w, h) { var c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rowsOf(ed) { return ed.map.map(function (r) { return r.join(''); }); }
  function defOf(ed) { return { name: ed.name, theme: ed.theme, rows: rowsOf(ed) }; }
  function open(slot) {
    var saved = RR.loadCustomSlots()[slot], rows = saved ? saved.rows : RR.blankLevelRows();
    ui.editor = { slot: slot, name: saved ? saved.name : 'MY ARENA ' + (slot + 1), theme: saved ? saved.theme : 'factory',
      map: rows.map(function (r) { return r.split(''); }), cx: 20, cy: 12, brush: 0, mirror: true, dirty: false, ver: 1, menu: null, msg: '', msgT: 0, tpl: 0 };
    ui.go('editor');
  }
  function say(ed, m) { ed.msg = m; ed.msgT = 150; }
  function setCell(ed, cx, cy, ch) {
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || ed.map[cy][cx] === ch) return false;
    ed.map[cy][cx] = ch; ed.ver++; ed.dirty = true;
    return true;
  }
  function paint(ed, cx, cy, ch) {
    var a = setCell(ed, cx, cy, ch);
    if (ed.mirror) a = setCell(ed, COLS - 1 - cx, cy, MIRROR[ch] || ch) || a;
    return a;
  }
  // paint from the last painted cell to the cursor, so fast mouse drags leave no gaps
  function stroke(ed, ch) {
    var l = ed.last || { cx: ed.cx, cy: ed.cy }, n = Math.max(Math.abs(ed.cx - l.cx), Math.abs(ed.cy - l.cy)), i, did = false;
    for (i = 0; i <= n; i++) did = paint(ed, Math.round(l.cx + (ed.cx - l.cx) * (n ? i / n : 1)), Math.round(l.cy + (ed.cy - l.cy) * (n ? i / n : 1)), ch) || did;
    ed.last = { cx: ed.cx, cy: ed.cy };
    return did;
  }
  function save(ed) {
    var chk = RR.checkCustomLevel(defOf(ed));
    RR.saveCustomSlot(ed.slot, defOf(ed)); ed.dirty = false;
    say(ed, chk.errors.length ? 'SAVED - BUT ' + chk.errors[0] : 'SAVED TO SLOT ' + (ed.slot + 1) + '. PICK IT UNDER RULES > ARENA');
    sfx('confirm');
  }
  function testPlay(ed) {
    var chk = RR.checkCustomLevel(defOf(ed)), c;
    if (chk.errors.length) { say(ed, chk.errors[0]); sfx('back'); return; }
    chk.level.id = 'custom-test'; chk.level.name = ed.name;
    c = ui.matchCfg([{ name: RR.NAMES[0], color: 0, skin: 0, hat: 0, device: ui.lead },
      { name: 'DUMMY 1', color: 7, skin: 1, hat: 8, bot: true, diff: 0 }, { name: 'DUMMY 2', color: 5, skin: 3, hat: 5, bot: true, diff: 0 }], 'training');
    c.levelObj = chk.level; c.roundTime = 0;
    ed.menu = null;
    ui.startMatch(c, 'editor');
  }

  // ---------------------------------------------------------------- mouse (optional: left paints, right erases, wheel picks a brush)
  var mouse = { x: -1, y: -1, btn: 0, moved: 0, wheel: 0 };
  function toBuf(e) {
    var cv = e.target, r = RR.blitRect, sx = cv.width / (cv.clientWidth || cv.width), px = (e.offsetX || 0) * sx, py = (e.offsetY || 0) * sx;
    if (!r) return;
    mouse.x = (px - r.x) / r.w * W; mouse.y = (py - r.y) / r.h * H; mouse.moved = 90;
  }
  if (root.document && root.addEventListener) {
    root.addEventListener('load', function () {
      var cv = root.document.querySelector('canvas');
      if (!cv) return;
      cv.addEventListener('mousemove', toBuf);
      cv.addEventListener('mousedown', function (e) { if (ui.screen !== 'editor') return; toBuf(e); mouse.btn = e.button === 2 ? 2 : 1; });
      root.addEventListener('mouseup', function () { mouse.btn = 0; });
      cv.addEventListener('contextmenu', function (e) { if (ui.screen === 'editor') e.preventDefault(); });
      cv.addEventListener('wheel', function (e) { if (ui.screen !== 'editor') return; mouse.wheel += e.deltaY > 0 ? 1 : -1; e.preventDefault(); });
    });
  }

  // ---------------------------------------------------------------- slot picker
  S.editmenu = {
    update: function (st) {
      var nav = I.anyNav(), slots = RR.loadCustomSlots();
      if (I.anyPressed('b')) { sfx('back'); ui.go('main'); return; }
      if (nav.y) { st.cur = wrap(st.cur + nav.y, RR.CUSTOM_SLOTS); st.del = 0; sfx('menuMove'); }
      if (I.anyPressed('a') || I.anyPressed('start')) { sfx('confirm'); open(st.cur); return; }
      if (I.anyPressed('x') && slots[st.cur]) {
        if (st.del) { RR.deleteCustomSlot(st.cur); st.del = 0; sfx('back'); } else { st.del = 1; sfx('menuMove'); }
      }
    },
    draw: function (ctx, st) {
      var slots = RR.loadCustomSlots(), i, y, sel, s, chk, mini;
      K.title(ctx, 'LEVEL EDITOR');
      K.panel(ctx, 40, 56, 250, 258);
      for (i = 0; i < RR.CUSTOM_SLOTS; i++) {
        s = slots[i]; y = 70 + i * 58; sel = i === st.cur;
        if (sel) { ctx.fillStyle = 'rgba(125,255,74,0.16)'; ctx.fillRect(46, y - 6, 238, 50); ctx.fillStyle = GREEN; ctx.fillRect(46, y - 6, 3, 50); }
        RR.text(ctx, 'SLOT ' + (i + 1), 58, y, 1, DIM, 0);
        RR.text(ctx, s ? s.name : 'EMPTY', 58, y + 12, 2, sel ? WHITE : DIM, 0, sel ? INK : null);
        if (s) { chk = RR.checkCustomLevel(s); RR.text(ctx, chk.errors.length ? 'NOT PLAYABLE YET' : 'PLAYABLE - ' + chk.level.spawns.length + ' SPAWNS', 58, y + 30, 1, chk.errors.length ? '#ff8080' : GREEN, 0); }
        else RR.text(ctx, 'A: START A NEW ARENA', 58, y + 30, 1, DIM, 0);
      }
      K.panel(ctx, 306, 56, 294, 258);
      s = slots[st.cur];
      if (s) { mini = miniMap(s); ctx.drawImage(mini, 313, 80); RR.text(ctx, RR.THEMES[s.theme] ? s.theme.toUpperCase() + ' THEME' : '', 453, 66, 1, GOLD, 0.5); }
      else { RR.text(ctx, 'PAINT YOUR OWN ARENA,', 453, 110, 1, WHITE, 0.5); RR.text(ctx, 'TEST IT WITH DUMMIES, THEN PICK IT', 453, 124, 1, WHITE, 0.5); RR.text(ctx, 'UNDER RULES > ARENA IN A MATCH.', 453, 138, 1, WHITE, 0.5); }
      if (st.del) RR.text(ctx, 'PRESS X AGAIN TO DELETE THIS ARENA', W / 2, 322, 2, '#ff6070', 0.5, INK);
      K.hint(ctx, 'UP/DOWN: SLOT   A: EDIT   X: DELETE   B: BACK');
    }
  };
  var miniCache = {};
  function miniMap(def) {
    var key = def.theme + def.rows.join(''), c, ctx, th = RR.THEMES[def.theme] || RR.THEMES.lab, r, x, ch, col;
    if (miniCache.key === key) return miniCache.c;
    c = mk(COLS * 7, ROWS * 7); ctx = c.getContext('2d');
    ctx.fillStyle = th.sky[0]; ctx.fillRect(0, 0, c.width, c.height);
    for (r = 0; r < ROWS; r++) for (x = 0; x < COLS; x++) {
      ch = def.rows[r].charAt(x);
      col = { '#': th.tile, '=': th.plat, 'I': '#a8dcf8', '^': '#d8d8e8', '~': (th.liquid || ['#ffc040'])[0], '<': '#3c3c48', '>': '#3c3c48', 'B': '#b07a3a', 'F': '#a08060', 'G': '#bfe8ff', 'J': '#ff5060', 'Q': '#ffd24a', 'D': '#8a5a2a', 'P': '#7dff4a', 'W': '#ffffff', 'X': '#e04030', 'T': '#a86bff' }[ch];
      if (!col) continue;
      ctx.fillStyle = col; ctx.fillRect(x * 7, r * 7 + (ch === '=' ? 0 : 0), 7, ch === '=' ? 3 : 7);
    }
    miniCache = { key: key, c: c };
    return c;
  }

  // ---------------------------------------------------------------- the editor
  var bgC = null, tileC = null, cacheKey = '', cacheVer = -1;
  function pseudoWorld(ed) {
    return { tile: function (cx, cy) {
      if (cx < 0 || cx >= COLS) return TL.SOLID;
      if (cy < 0 || cy >= ROWS) return TL.EMPTY;
      return RR.TILE_CHARS[ed.map[cy][cx]] || 0;
    } };
  }
  function rebuild(ed) {
    var th = RR.THEMES[ed.theme] || RR.THEMES.lab, ctx, cx, cy, w = pseudoWorld(ed);
    bgC = bgC || mk(W, H); tileC = tileC || mk(W, ROWS * T);
    if (cacheKey !== ed.theme + ed.name) { RR.paintBackground(bgC.getContext('2d'), { id: 'ed', name: ed.name, theme: ed.theme }, RR.settings.perfMode); cacheKey = ed.theme + ed.name; }
    ctx = tileC.getContext('2d'); ctx.clearRect(0, 0, W, ROWS * T);
    for (cy = 0; cy < ROWS; cy++) for (cx = 0; cx < COLS; cx++) if (w.tile(cx, cy)) RR.paintTile(ctx, w, cx, cy, th);
    cacheVer = ed.ver;
  }
  function drawMarker(ctx, ch, x, y, t, i) {
    if (ch === 'P') { RR.drawFrog(ctx, x + 8, y + 16, { dir: x < W / 2 ? 1 : -1, color: i % RR.COLORS.length, skin: 0, hat: 0, pose: 'idle', t: t + i * 9 }); }
    else if (ch === 'W') { ctx.fillStyle = '#3a4258'; ctx.fillRect(x + 1, y + 13, 14, 3); ctx.fillStyle = (t >> 4) & 1 ? '#7dff4a' : '#4ad02a'; ctx.fillRect(x + 3, y + 12, 10, 1); RR.text(ctx, 'W', x + 8, y + 3, 1, '#ffffff', 0.5, INK); }
    else if (ch === 'X') { ctx.fillStyle = '#a02a20'; ctx.fillRect(x + 3, y + 4, 10, 12); ctx.fillStyle = '#e04030'; ctx.fillRect(x + 4, y + 4, 8, 12); ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 3, y + 8, 10, 2); }
    else if (ch === 'T') { RR.disc(ctx, x + 8, y + 8, 7, '#a86bff'); RR.disc(ctx, x + 8, y + 8, 4, (t >> 3) & 1 ? '#e0c8ff' : '#2a1a4a'); }
  }
  function drawMap(ctx, ed) {
    var r, c, ch, x, y, k, t = ui.t, n = 0, liq = (RR.THEMES[ed.theme] || {}).liquid || ['#ffc040', '#e8401a'];
    if (cacheVer !== ed.ver || cacheKey !== ed.theme + ed.name || !tileC) rebuild(ed);
    ctx.drawImage(bgC, 0, 0);
    ctx.save(); ctx.translate(0, RR.OY);
    ctx.drawImage(tileC, 0, 0);
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      ch = ed.map[r][c]; x = c * T; y = r * T; k = RR.TILE_CHARS[ch];
      if (k === TL.SPRING) RR.drawSpring(ctx, x, y, 0);
      else if (k === TL.BOX) RR.drawBox(ctx, x, y, false, t + c * 7);
      else if (k === TL.DOOR) RR.drawDoor(ctx, x, y, false, 1, ed.map[r - 1] ? ed.map[r - 1][c] !== 'D' : true, ed.map[r + 1] ? ed.map[r + 1][c] !== 'D' : true);
      else if (k === TL.LAVA) { ctx.fillStyle = liq[1]; ctx.fillRect(x, y + 3, T, T - 3); ctx.fillStyle = liq[0]; ctx.fillRect(x, y + 3, T, 2); }
      else if (k === TL.FALLP) { ctx.fillStyle = '#a08060'; ctx.fillRect(x, y, T, 5); ctx.fillStyle = '#6a5040'; ctx.fillRect(x + 3, y + 5, 2, 2); ctx.fillRect(x + 11, y + 5, 2, 2); }
      else if (!k && ch !== '.') drawMarker(ctx, ch, x, y, t, n++);
    }
    ctx.restore();
  }
  function menuItems(ed) {
    var arenas = RR.LEVELS;
    return [
      { label: 'KEEP EDITING', act: function () { ed.menu = null; } },
      { label: 'TEST PLAY', act: function () { testPlay(ed); } },
      { label: 'SAVE TO SLOT ' + (ed.slot + 1), act: function () { save(ed); ed.menu = null; } },
      { label: 'NAME', value: function () { return ed.name; }, act: function () {
        ui.textEntry(ed.name, function (txt) { ed.name = txt.replace(/^\s+|\s+$/g, '') || ed.name; ed.dirty = true; ui.go('editor'); }, function () { ui.go('editor'); }, 14, 'NAME YOUR ARENA'); } },
      { label: 'THEME', value: function () { return ed.theme.toUpperCase(); },
        left: function () { ed.theme = RR.EDITOR_THEMES[wrap(RR.EDITOR_THEMES.indexOf(ed.theme) - 1, RR.EDITOR_THEMES.length)]; ed.dirty = true; },
        right: function () { ed.theme = RR.EDITOR_THEMES[wrap(RR.EDITOR_THEMES.indexOf(ed.theme) + 1, RR.EDITOR_THEMES.length)]; ed.dirty = true; } },
      { label: 'MIRROR PAINT', value: function () { return K.onoff(ed.mirror); }, act: function () { ed.mirror = !ed.mirror; }, left: function () { ed.mirror = !ed.mirror; }, right: function () { ed.mirror = !ed.mirror; } },
      { label: 'COPY ARENA', value: function () { return arenas[ed.tpl].name; }, left: function () { ed.tpl = wrap(ed.tpl - 1, arenas.length); }, right: function () { ed.tpl = wrap(ed.tpl + 1, arenas.length); },
        act: function () { ed.map = RR.arenaRows(arenas[ed.tpl].id).map(function (r) { return r.split(''); }); ed.theme = arenas[ed.tpl].theme; ed.ver++; ed.dirty = true; ed.menu = null; say(ed, 'COPIED ' + arenas[ed.tpl].name); } },
      { label: 'CLEAR MAP', act: function () { ed.map = RR.blankLevelRows().map(function (r) { return r.split(''); }); ed.ver++; ed.dirty = true; ed.menu = null; } },
      { label: ed.dirty ? 'EXIT WITHOUT SAVING' : 'EXIT', act: function () { if (ed.dirty && !ed.menu.sure) { ed.menu.sure = 1; say(ed, 'UNSAVED CHANGES - SELECT AGAIN TO EXIT'); return; } ui.editor = null; ui.go('editmenu'); } }
    ];
  }
  S.editor = {
    update: function (st) {
      var ed = ui.editor, nav, b, cx, cy, items;
      if (!ed) { ui.go('editmenu'); return; }
      if (ed.msgT > 0) ed.msgT--;
      if (ed.menu) {
        if (I.anyPressed('b') || I.anyPressed('start')) { ed.menu = null; sfx('back'); return; }
        items = menuItems(ed); ed.menu.cur = Math.min(ed.menu.cur, items.length - 1);
        if (ed.menu.cur !== items.length - 1) ed.menu.sure = 0;
        K.listUpdate(ed.menu, items);
        return;
      }
      if (I.anyPressed('start') || I.anyPressed('b')) { ed.menu = { cur: 0, t: 0 }; sfx('confirm'); return; }
      nav = I.anyNav();
      if (nav.x) ed.cx = wrap(ed.cx + nav.x, COLS);
      if (nav.y) ed.cy = wrap(ed.cy + nav.y, ROWS);
      if (I.anyPressed('lb') || mouse.wheel < 0) { ed.brush = wrap(ed.brush - 1, BRUSHES.length); sfx('menuMove'); }
      if (I.anyPressed('rb') || mouse.wheel > 0) { ed.brush = wrap(ed.brush + 1, BRUSHES.length); sfx('menuMove'); }
      mouse.wheel = 0;
      if (I.anyPressed('y')) { ed.mirror = !ed.mirror; say(ed, 'MIRROR PAINT ' + K.onoff(ed.mirror)); sfx('menuMove'); }
      if (mouse.moved > 0) {
        mouse.moved--;
        cx = Math.floor(mouse.x / T); cy = Math.floor((mouse.y - RR.OY) / T);
        if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) { ed.cx = cx; ed.cy = cy; if (mouse.btn) mouse.moved = 90; }
      }
      b = BRUSHES[ed.brush][0];
      if (K.anyHeld('a') || mouse.btn === 1) { if (stroke(ed, b)) sfx('menuMove', 1.4); }
      else if (K.anyHeld('x') || mouse.btn === 2) { if (stroke(ed, '.')) sfx('menuMove', 0.7); }
      else ed.last = null;
    },
    draw: function (ctx) {
      var ed = ui.editor, x, y, top, items, b, chk, i;
      if (!ed) return;
      drawMap(ctx, ed);
      // cursor (and its mirror)
      x = ed.cx * T; y = ed.cy * T + RR.OY;
      if (ed.mirror && ed.cx !== COLS - 1 - ed.cx) { ctx.globalAlpha = 0.45; ctx.fillStyle = WHITE; ctx.fillRect((COLS - 1 - ed.cx) * T, y, T, 1); ctx.fillRect((COLS - 1 - ed.cx) * T, y + T - 1, T, 1); ctx.fillRect((COLS - 1 - ed.cx) * T, y, 1, T); ctx.fillRect((COLS - 1 - ed.cx) * T + T - 1, y, 1, T); ctx.globalAlpha = 1; }
      ctx.fillStyle = (ui.t & 8) ? WHITE : INK;
      ctx.fillRect(x - 1, y - 1, T + 2, 2); ctx.fillRect(x - 1, y + T - 1, T + 2, 2); ctx.fillRect(x - 1, y - 1, 2, T + 2); ctx.fillRect(x + T - 1, y - 1, 2, T + 2);
      if (ed.mirror) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(W / 2, RR.OY, 1, ROWS * T); }
      // status bar (moves to the top when the cursor is near the bottom)
      top = ed.cy >= ROWS - 4;
      y = top ? 0 : H - 22;
      ctx.fillStyle = 'rgba(10,14,22,0.88)'; ctx.fillRect(0, y, W, 22);
      b = BRUSHES[ed.brush];
      ctx.fillStyle = '#202838'; ctx.fillRect(4, y + 3, 16, 16);
      drawSwatch(ctx, b[0], 4, y + 3, ed);
      RR.text(ctx, b[1], 26, y + 4, 2, GOLD, 0, INK);
      RR.text(ctx, 'LB/RB: BRUSH  A: PAINT  X: ERASE  Y: MIRROR ' + K.onoff(ed.mirror) + '  MENU/B: OPTIONS', 26, y + 14, 1, '#c8d4e8', 0);
      RR.text(ctx, ed.name + (ed.dirty ? ' *' : ''), W - 6, y + 4, 1, WHITE, 1);
      RR.text(ctx, (ed.cx + 1) + ',' + (ed.cy + 1), W - 6, y + 14, 1, DIM, 1);
      if (ed.msgT > 0) { i = RR.textWidth(ed.msg, 2) + 16; ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fillRect(W / 2 - i / 2, top ? 30 : H - 50, i, 20); RR.text(ctx, ed.msg, W / 2, (top ? 30 : H - 50) + 5, 2, WHITE, 0.5); }
      if (ed.menu) {
        ctx.fillStyle = 'rgba(10,14,22,0.7)'; ctx.fillRect(0, 0, W, H);
        items = menuItems(ed);
        K.panel(ctx, 150, 40, 340, 26 + items.length * 22);
        RR.text(ctx, 'EDITOR', W / 2, 48, 2, GOLD, 0.5, INK);
        K.listDraw(ctx, ed.menu, items, 166, 70, 22, 2, 308);
        chk = RR.checkCustomLevel(defOf(ed));
        y = 40 + 34 + items.length * 22;
        chk.errors.concat(chk.warnings).slice(0, 3).forEach(function (m, k) { RR.text(ctx, (k < chk.errors.length ? 'X ' : '! ') + m, W / 2, y + k * 11, 1, k < chk.errors.length ? '#ff8080' : '#ffd88a', 0.5, INK); });
        if (!chk.errors.length && !chk.warnings.length) RR.text(ctx, 'READY TO PLAY', W / 2, y, 1, GREEN, 0.5, INK);
      }
    }
  };
  function drawSwatch(ctx, ch, x, y, ed) {
    var k = RR.TILE_CHARS[ch], th = RR.THEMES[ed.theme] || RR.THEMES.lab, liq = th.liquid || ['#ffc040', '#e8401a'];
    if (k === TL.SPRING) RR.drawSpring(ctx, x, y, 0);
    else if (k === TL.BOX) RR.drawBox(ctx, x, y, false, ui.t);
    else if (k === TL.DOOR) RR.drawDoor(ctx, x, y, false, 1, true, true);
    else if (k === TL.LAVA) { ctx.fillStyle = liq[1]; ctx.fillRect(x, y + 3, T, T - 3); ctx.fillStyle = liq[0]; ctx.fillRect(x, y + 3, T, 2); }
    else if (k) {
      ctx.fillStyle = { 1: th.tile, 2: th.plat, 3: '#a8dcf8', 4: '#d8d8e8', 6: '#3c3c48', 7: '#3c3c48', 8: '#b07a3a', 9: '#a08060', 10: '#bfe8ff' }[k] || '#888';
      ctx.fillRect(x, y + (k === 2 || k === 9 ? 0 : 0), T, k === 2 || k === 9 ? 5 : T);
      if (k === 4) { ctx.fillStyle = '#ff5060'; ctx.fillRect(x + 2, y + 2, 2, 2); ctx.fillRect(x + 10, y + 2, 2, 2); }
      if (k === 6 || k === 7) RR.text(ctx, k === 6 ? '<' : '>', x + 8, y + 4, 1, '#ffd24a', 0.5);
    } else drawMarker(ctx, ch, x, y, ui.t, 0);
  }
  RR.EDITOR_BRUSHES = BRUSHES;
})(typeof window !== 'undefined' ? window : this);


/* ---- src/main.js ---- */
/* RIBBIT RUMBLE - bootstrap: canvas, scaling, fixed-timestep loop, perf overlay */
(function (root) {
  'use strict';
  var RR = root.RR, doc = root.document;
  var canvas, dctx, buf, bctx, acc = 0, last = 0, fps = 0, frames = 0, fpsT = 0, simMs = 0, drawMs = 0, STEP = 1000 / 60, hidden = false;
  function now() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }

  RR.applyDisplay = function () {
    var s = RR.settings, dpr = root.devicePixelRatio || 1, ww = root.innerWidth || 1280, wh = root.innerHeight || 720, cw, ch, f, cssW, cssH;
    if (s.resolution === '720P') { cw = 1280; ch = 720; } else if (s.resolution === '1080P') { cw = 1920; ch = 1080; }
    else { f = Math.min(1, 1920 / (ww * dpr), 1080 / (wh * dpr)); cw = Math.max(320, Math.round(ww * dpr * f)); ch = Math.max(180, Math.round(wh * dpr * f)); }
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    if (s.resolution === 'AUTO') { cssW = ww; cssH = wh; } else { cssW = Math.min(ww, wh * 16 / 9); cssH = cssW * 9 / 16; }
    canvas.style.width = Math.round(cssW) + 'px'; canvas.style.height = Math.round(cssH) + 'px';
    canvas.style.left = Math.round((ww - cssW) / 2) + 'px'; canvas.style.top = Math.round((wh - cssH) / 2) + 'px';
    try {
      var el = doc.documentElement, fs = doc.fullscreenElement || doc.webkitFullscreenElement;
      if (s.fullscreen && !fs) { (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); }
      else if (!s.fullscreen && fs) { (doc.exitFullscreen || doc.webkitExitFullscreen || function () {}).call(doc); }
    } catch (e) { /* fullscreen needs a user gesture on some browsers */ }
  };

  function blit() {
    var cw = canvas.width, ch = canvas.height, safe = RR.settings.safeArea / 100, sc, dw, dh, ox, oy, v = RR.view, vw, vh;
    sc = Math.min(cw * (1 - 2 * safe) / RR.W, ch * (1 - 2 * safe) / RR.H);
    if (sc >= 1 && sc - Math.floor(sc) < 0.12) sc = Math.floor(sc);   // pixel-perfect integer scale when close
    dw = Math.round(RR.W * sc); dh = Math.round(RR.H * sc); ox = Math.round((cw - dw) / 2); oy = Math.round((ch - dh) / 2);
    dctx.fillStyle = '#000000'; dctx.fillRect(0, 0, cw, ch);
    dctx.imageSmoothingEnabled = false; dctx.msImageSmoothingEnabled = false; dctx.webkitImageSmoothingEnabled = false;
    // in a match: the camera's view of the arena, scaled straight to the screen (sharper than zooming the small buffer)
    if (v) { vw = RR.W / v.cam.z; vh = RR.H / v.cam.z; dctx.drawImage(v.src, v.cam.x - vw / 2, v.cam.y - vh / 2, vw, vh, ox, oy, dw, dh); }
    dctx.drawImage(buf, ox, oy, dw, dh);
    RR.blitRect = { x: ox, y: oy, w: dw, h: dh };
  }

  function overlay() {
    var m = RR.ui.match, w = m && RR.ui.screen === 'game' ? m.world : null, txt;
    txt = 'FPS ' + fps + '  SIM ' + simMs.toFixed(2) + 'MS  DRAW ' + drawMs.toFixed(2) + 'MS  ' + canvas.width + 'X' + canvas.height;
    if (w) txt += '  PARTS ' + w.parts.length + '  PROJ ' + w.projs.length + '  ITEMS ' + w.items.length;
    bctx.fillStyle = 'rgba(0,0,0,0.7)'; bctx.fillRect(0, RR.H - 28, RR.textWidth(txt, 1) + 8, 10);
    RR.text(bctx, txt, 4, RR.H - 26, 1, '#7dff4a', 0);
  }

  function frame(t) {
    var dt, steps = 0, t0, t1;
    (root.requestAnimationFrame || function (f) { root.setTimeout(function () { f(now()); }, 16); })(frame);
    if (hidden) { last = t; return; }
    dt = Math.min(100, t - last); last = t;
    if (Math.abs(dt - STEP) < 2.5) dt = STEP;            // snap to 60 Hz displays to avoid judder
    acc += dt;
    t0 = now();
    while (acc >= STEP - 0.01 && steps < 5) { RR.input.poll(); RR.ui.update(); acc -= STEP; steps++; }
    if (steps === 5) acc = 0;
    t1 = now();
    RR.view = null;
    RR.ui.draw(bctx);
    if (RR.settings.showFps) overlay();
    blit();
    simMs = simMs * 0.9 + (steps ? (t1 - t0) / steps : 0) * 0.1; drawMs = drawMs * 0.9 + (now() - t1) * 0.1;
    frames++; if (t - fpsT >= 1000) { fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; }
  }

  RR.boot = function () {
    var unlock = function () { RR.audio.unlock(); };
    RR.loadSettings();
    canvas = doc.getElementById('game'); dctx = canvas.getContext('2d');
    buf = doc.createElement('canvas'); buf.width = RR.W; buf.height = RR.H; bctx = buf.getContext('2d');
    RR.canvas = canvas; RR.buffer = buf;
    try { if (root.navigator && 'gamepadInputEmulation' in root.navigator) root.navigator.gamepadInputEmulation = 'gamepad'; } catch (e) { /* UWP only */ }
    try { root.history.pushState({ rr: 1 }, ''); root.addEventListener('popstate', function () { try { root.history.pushState({ rr: 1 }, ''); } catch (e2) { /* ignore */ } }); } catch (e) { /* ignore */ }
    ['keydown', 'mousedown', 'touchstart', 'click', 'gamepadconnected'].forEach(function (ev) { root.addEventListener(ev, unlock); });
    root.addEventListener('resize', RR.applyDisplay);
    doc.addEventListener('visibilitychange', function () {
      hidden = doc.hidden;
      if (hidden && RR.ui.screen === 'game' && RR.ui.game && RR.ui.match && RR.ui.match.cfg.mode !== 'demo') { RR.ui.game.paused = true; RR.ui.game.cur = 0; }
      if (hidden && RR.ui.screen === 'storygame' && RR.ui.sgame && RR.ui.story && RR.ui.story.state !== 'brief') { RR.ui.sgame.paused = true; RR.ui.sgame.cur = 0; }
    });
    doc.addEventListener('fullscreenchange', function () { var fs = !!doc.fullscreenElement; if (RR.settings.fullscreen !== fs) { RR.settings.fullscreen = fs; RR.saveSettings(); } });
    RR.applyDisplay();
    RR.ui.init();
    last = now(); fpsT = last;
    frame(last);
  };
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', RR.boot); else RR.boot(); }
})(typeof window !== 'undefined' ? window : this);

