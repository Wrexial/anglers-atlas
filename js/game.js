/* ============================================================
   ANGLER'S ATLAS — game.js
   Main loop, casting, fight flow, catches, save data, HUD/menus.
   Rendering by PixiJS v8. Audio by audio.js (WebAudio synth).
   ============================================================ */
(function () {
  'use strict';

  const D = window.GAME_DATA;
  if (!D || typeof PIXI === 'undefined' || !window.Art || !window.Minigames || !window.Sound) {
    document.body.innerHTML = '<div style="color:#fff;font:16px sans-serif;padding:40px">Failed to load game modules (PixiJS / data / art / audio / minigames).<br>Make sure vendor/pixi.min.js and the js/ files are next to index.html.</div>';
    return;
  }

  const TIERS = D.TIERS, STYLES = D.STYLES, RODS = D.RODS, BAITS = D.BAITS, REALMS = D.REALMS, SPECIES = D.SPECIES;
  const QUALITIES = D.QUALITIES, VARIANTS = D.VARIANTS, REALM_BY_ID = D.REALM_BY_ID, SPECIES_BY_ID = D.SPECIES_BY_ID, SPECIES_BY_REALM = D.SPECIES_BY_REALM;
  const DEPTHS_BY_ID = {}; D.DEPTHS.forEach(d => DEPTHS_BY_ID[d.id] = d);
  const minLevelOf = D.minLevelOf, xpNeed = D.xpNeed;
  const MAX_LEVEL = D.MAX_LEVEL || 42;
  // Compendium catalogue order: realm progression, then rarity, then original order.
  const COMPENDIUM_ORDER = SPECIES.map((sp, i) => ({ sp, i })).sort((a, b) => {
    const ra = REALM_BY_ID[a.sp.realm].index, rb = REALM_BY_ID[b.sp.realm].index;
    if (ra !== rb) return ra - rb;
    if (a.sp.tier !== b.sp.tier) return a.sp.tier - b.sp.tier;
    return a.i - b.i;
  }).map(x => x.sp);

  const W = 1280, H = 720, HORIZON = 300;
  const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
  const SAVE_KEY = 'anglers-atlas-save-v1';

  /* ------------------------------------------------------------
     STATE + SAVE
     ------------------------------------------------------------ */
  const DEFAULT_STATE = {
    level: 1, xp: 0, coins: 0, rod: 0,
    baits: ['worm'], bait: 'worm', realm: 'millpond',
    comp: {}, stats: { casts: 0, catches: 0, missed: 0, lost: 0, failedCasts: 0, sold: 0, released: 0, kept: 0 },
    muted: false, introSeen: false, tank: [],
    dayT: 0.30, weatherIdx: 0, spots: {}, creel: [], buffs: { chum: 0, lure: 0, calm: 0 },
    mods: { line: 0, hook: 0, float: 0 },
    questDate: '', quests: [], ach: {}, milestones: {}, completed: false,
    favourite: null, postcards: [], log: [], tankDecor: 'plants', tutorial: 0,
    traps: [], ordersDate: '', orders: [], derby: { date: '', bestScore: 0, bestFish: 0, plays: 0 },
    tankRoe: 0, styleSkill: 'balanced', lastSeason: '', lastFestival: '',
    dayCount: 0, seasonOffset: null,
    masteryLevel: 0, masteryXp: 0, pity: { mythic: 0, shadow: 0 },
    settings: { reducedMotion: false, largeText: false, highContrast: false, volMaster: 0.9, volMusic: 0.5, volSfx: 0.8, resultChoice: 'ask', autoSellCommon: false, fastMode: false }
  };
  const CLOUD = window.Cloud || null;
  let cloud = {
    configured: !!(CLOUD && CLOUD.isConfigured && CLOUD.isConfigured()),
    session: null, user: null,
    status: (CLOUD && CLOUD.isConfigured && CLOUD.isConfigured()) ? 'signed-out' : 'disabled',
    error: null, dirty: false, lastSyncedAt: 0, conflict: null,
    busy: false, authBusy: false, notice: '', emailDraft: '',
    pushTimer: 0, applying: false, initialized: false
  };
  let state = loadState();

  function normalizeState(raw) {
    const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
    if (!raw || typeof raw !== 'object') return base;
    const s = raw;
    const merged = Object.assign(base, s);
    merged.stats = Object.assign({}, DEFAULT_STATE.stats, s.stats || {});
    merged.settings = Object.assign({}, DEFAULT_STATE.settings, s.settings || {});
    merged.buffs = Object.assign({}, DEFAULT_STATE.buffs, s.buffs || {});
    merged.mods = Object.assign({}, DEFAULT_STATE.mods, s.mods || {});
    merged.baits = Array.isArray(s.baits) && s.baits.length ? s.baits.filter(id => !!(BAITS || []).find(b => b.id === id)) : ['worm'];
    if (!merged.baits.length) merged.baits = ['worm'];
    if (typeof merged.level !== 'number' || !isFinite(merged.level) || merged.level < 1) merged.level = 1;
    if (typeof merged.xp !== 'number' || !isFinite(merged.xp) || merged.xp < 0) merged.xp = 0;
    if (typeof merged.coins !== 'number' || !isFinite(merged.coins) || merged.coins < 0) merged.coins = 0;
    if (!merged.comp || typeof merged.comp !== 'object' || Array.isArray(merged.comp)) merged.comp = {};
    if (!Array.isArray(merged.tank)) merged.tank = [];
    merged.tank = merged.tank.filter((id, i, a) => SPECIES_BY_ID[id] && a.indexOf(id) === i).slice(0, 6);
    if (!merged.spots || typeof merged.spots !== 'object' || Array.isArray(merged.spots)) merged.spots = {};
    merged.creel = Array.isArray(s.creel) ? s.creel.filter(i => i && SPECIES_BY_ID[i.spId]).slice(0, 24) : [];
    merged.quests = Array.isArray(s.quests) ? s.quests : [];
    merged.ach = (s.ach && typeof s.ach === 'object') ? s.ach : {};
    merged.milestones = (s.milestones && typeof s.milestones === 'object') ? s.milestones : {};
    merged.postcards = Array.isArray(s.postcards) ? s.postcards.filter(p => p && SPECIES_BY_ID[p.spId]).slice(0, 12) : [];
    merged.log = Array.isArray(s.log) ? s.log.filter(l => l && SPECIES_BY_ID[l.spId]).slice(0, 30) : [];
    merged.traps = Array.isArray(s.traps) ? s.traps.filter(t => t && REALM_BY_ID[t.realm]).map(t => ({
      realm: t.realm, spotName: String(t.spotName || ''), spotIdx: clamp(t.spotIdx | 0, 0, 2),
      t: Math.max(0, Number(t.t) || 0), ready: Math.max(1, Number(t.ready) || 40), notified: !!t.notified
    })).slice(0, 3) : [];
    merged.ordersDate = typeof s.ordersDate === 'string' ? s.ordersDate : '';
    merged.orders = Array.isArray(s.orders) ? s.orders.filter(o => o && SPECIES_BY_ID[o.spId]).slice(0, 4) : [];
    merged.derby = Object.assign({ date: '', bestScore: 0, bestFish: 0, plays: 0 }, (s.derby && typeof s.derby === 'object') ? s.derby : {});
    merged.derby.bestScore = Math.max(0, Number(merged.derby.bestScore) || 0);
    merged.derby.bestFish = Math.max(0, Number(merged.derby.bestFish) || 0);
    merged.derby.plays = Math.max(0, Number(merged.derby.plays) || 0);
    merged.tankRoe = clamp(Math.floor(Number(s.tankRoe) || 0), 0, 60);
    merged.masteryLevel = Math.max(0, Math.floor(Number(s.masteryLevel) || 0));
    merged.masteryXp = Math.max(0, Number(s.masteryXp) || 0);
    merged.pity = Object.assign({ mythic: 0, shadow: 0 }, (s.pity && typeof s.pity === 'object') ? s.pity : {});
    merged.pity.mythic = Math.max(0, Math.floor(Number(merged.pity.mythic) || 0));
    merged.pity.shadow = Math.max(0, Math.floor(Number(merged.pity.shadow) || 0));
    merged.styleSkill = ['balanced', 'steady', 'snap', 'drift'].includes(s.styleSkill) ? s.styleSkill : 'balanced';
    merged.lastSeason = typeof s.lastSeason === 'string' ? s.lastSeason : '';
    merged.lastFestival = typeof s.lastFestival === 'string' ? s.lastFestival : '';
    if (!merged.favourite || !SPECIES_BY_ID[merged.favourite]) merged.favourite = null;
    if (typeof merged.dayT !== 'number' || !isFinite(merged.dayT)) merged.dayT = 0.30;
    merged.dayT = ((merged.dayT % 1) + 1) % 1;
    if (typeof merged.weatherIdx !== 'number' || merged.weatherIdx < 0) merged.weatherIdx = 0;
    merged.dayCount = Math.max(0, Math.floor(Number(s.dayCount) || 0));
    if (typeof s.seasonOffset === 'number' && isFinite(s.seasonOffset)) merged.seasonOffset = ((Math.floor(s.seasonOffset) % 4) + 4) % 4;
    else { const mo = new Date().getMonth(); merged.seasonOffset = (mo === 11 || mo <= 1) ? 0 : mo <= 4 ? 1 : mo <= 7 ? 2 : 3; }
    if (['plants', 'ruins', 'lanterns'].indexOf(merged.tankDecor) < 0) merged.tankDecor = 'plants';
    if (typeof merged.tutorial !== 'number' || !isFinite(merged.tutorial) || merged.tutorial < 0) merged.tutorial = Object.keys(merged.comp || {}).length ? 99 : 0;
    if (typeof merged.rod !== 'number' || merged.rod < 0 || merged.rod >= RODS.length) merged.rod = 0;
    if (!REALM_BY_ID[merged.realm]) merged.realm = 'millpond';
    if (!REALM_BY_ID[merged.realm] || merged.level < REALM_BY_ID[merged.realm].level) merged.realm = 'millpond';
    if (merged.level > MAX_LEVEL) merged.level = MAX_LEVEL;
    // Each unlocked realm grants its primary bait free (starter sample).
    for (const r of REALMS) {
      if (r.level <= merged.level && r.level > 1) {
        const b = r.baits && r.baits[0];
        if (b && BAITS.some(x => x.id === b) && !merged.baits.includes(b)) merged.baits.push(b);
      }
    }
    if (!merged.baits.includes(merged.bait)) merged.bait = merged.baits[0];
    if (['ask', 'sell', 'keep', 'release'].indexOf(merged.settings.resultChoice) < 0) merged.settings.resultChoice = 'ask';
    merged.settings.autoSellCommon = !!merged.settings.autoSellCommon;
    merged.settings.fastMode = !!merged.settings.fastMode;
    for (const k of ['volMaster', 'volMusic', 'volSfx']) {
      const v = Number(merged.settings[k]);
      merged.settings[k] = isFinite(v) ? clamp(v, 0, 1) : DEFAULT_STATE.settings[k];
    }
    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return normalizeState(null);
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return normalizeState(null);
    }
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    cloudOnLocalChange();
  }

  function rod() { return RODS[state.rod] || RODS[0]; }
  function compHas(id) { const e = state.comp[id]; return !!(e && e.count > 0); }
  function caughtCount() { let n = 0; for (const sp of SPECIES) if (compHas(sp.id)) n++; return n; }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function fmtSize(cm) { return cm >= 100 ? (cm / 100).toFixed(2) + ' m' : cm.toFixed(1) + ' cm'; }
  function fmtWeight(kg) {
    if (kg >= 1000) return (kg / 1000).toFixed(2) + ' t';
    if (kg >= 100) return kg.toFixed(0) + ' kg';
    if (kg >= 10) return kg.toFixed(1) + ' kg';
    return kg.toFixed(2) + ' kg';
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* Progressive unlocks: one meaningful unlock per level (Lv 2–42), shared
     between systems, realms, minigame styles and rods. Alias IDs let small
     related UI pieces ride along with a parent unlock (postcards/log with the
     Creel, hotspots with Lure, etc.). `show:false` defs only gate journal tabs. */
  const UNLOCK_ALIAS = { postcards: 'creel', hotspots: 'lure' };
  const UNLOCK_DEFS = [
    { id: 'atlas', level: 2, name: 'World Atlas', desc: 'Browse all 12 realms — their fish, preferred bait, depth, weather and lore — and travel to any realm you have unlocked.', where: 'Atlas button in the top bar.' },
    { id: 'journal', level: 4, name: 'Angler\'s Journal + daily goals', desc: 'Daily goals, achievements, creel, postcards, log and settings in one place. Goals ask you to catch fish under a condition and pay coins + XP when claimed.', where: 'Journal button in the top bar — open the Goals tab to claim rewards.' },
    { id: 'achievements', level: 14, name: 'Achievements tab', show: false, desc: 'Journal tab: 21 achievements to chase — first catches, rare and mythic finds, variants, realm mastery, the derby and a complete Atlas.', where: 'Journal → Achievements.' },
    { id: 'lure', level: 5, name: 'Lure twitching, fish shadows & feeding rings', desc: 'A tap while waiting twitches your lure. Shadows show fish closing in, and glowing feeding rings mark hotspots with better rare-fish odds and faster bites.', where: 'While waiting for a bite, tap the water or press SPACE.' },
    { id: 'creel', level: 6, name: 'Creel, Keep/Release & Postcards', desc: 'Keep a catch (up to 24) to sell, cook or craft with later, release it for bonus XP, or save a postcard.', where: 'Catch result screen → Keep / Release / Postcard; Journal → Creel & Postcards.' },
    { id: 'log', level: 6, name: 'Fishing Log tab', show: false, desc: 'Journal tab: every catch is recorded with size, quality, realm, spot, time and weather, plus Mythic/Shadow drought counters.', where: 'Journal → Log.' },
    { id: 'orders', level: 10, name: 'Inn Orders', desc: 'Daily catch orders from the inn — land the requested fish, then claim coins and XP in the Journal. One order a day until Lv 20, then two.', where: 'Journal → Goals → Inn Orders.' },
    { id: 'env', level: 12, name: 'Time & weather info', desc: 'Time of day and each realm\'s weather shift what bites. Fish in their favourite time or weather are more likely and earn +12% XP.', where: 'Time & weather chip in the top bar — click it to rest until the next phase.' },
    { id: 'realmsTab', level: 12, name: 'Journal Realms tab', show: false, desc: 'Journal tab: per-realm species progress bars — catch all species in a realm for +750 coins and +500 XP.', where: 'Journal → Realms.' },
    { id: 'spots', level: 17, name: 'Fishing Spots', desc: 'Each realm has two spots: the calm dock and a wild spot with rarer, harder fish (plus an ice hole in Hoarfrost).', where: 'SPOT chip in the top bar — click to switch spots.' },
    { id: 'seasons', level: 20, name: 'Seasons & festival tides', desc: 'Seasons turn every 3 in-game days. Every fish has a favourite season (+12% XP and better odds), and festival tides add rare-fish and XP bonuses.', where: 'Time & weather chip, Compendium → Best season and Journal header.' },
    { id: 'tank', level: 21, name: 'Fish Tank', desc: 'A 6-fish aquarium: newly caught species hop in automatically, click caught species to choose which six swim, pick decor and set a favourite fish.', where: 'Tank button in the top bar.' },
    { id: 'upgrades', level: 23, name: 'Rod Upgrades', desc: 'Permanent rod mods bought with coins: Tough Line (+12% fight ease), Keen Hook (+12% bite window) and Light Float (-8% bite wait). Two tiers each.', where: 'Tackle Shop → Rod Upgrades.' },
    { id: 'techniques', level: 25, name: 'Rod Techniques', desc: 'Equip one angler stance: Balanced (no mods), Steady Reel (+12% ease, shorter bite window), Snap Hook (+15% bite window, faster bites, -6% ease) or Drift Cast (+12% rare odds, slower bites).', where: 'Tackle Shop → Technique.' },
    { id: 'craft', level: 27, name: 'Bait Crafting', desc: 'Turn a creel fish + coins into 4-cast buffs: Chum Bucket (+35% faster bites), Shimmer Paste (+40% rare+ chance) or Calm Balm (next 4 fights 12% easier).', where: 'Tackle Shop → Craft Bait.' },
    { id: 'cooking', level: 29, name: 'Cook Dishes', desc: 'Cook a creel fish + coins into 8 charges of a stronger buff: Hearty Chowder (faster bites), Glazed Skewers (+40% rare chance) or Calming Broth (easier fights).', where: 'Tackle Shop → Cook Dishes.' },
    { id: 'derby', level: 31, name: 'Daily Fishing Derby', desc: 'Three 60-second scored runs a day. Points grow with rarity, size, quality and variant; your best run posts to the shared daily leaderboard.', where: 'Journal → Goals → Start Derby (or the ⚑ chip once a run is live).' },
    { id: 'traps', level: 32, name: 'Crab Pots', desc: 'Set up to 3 crab pots (40 coins each) in the realm you are in, then collect them about 40 seconds later for a random realm fish.', where: 'Journal → Creel → Crab Pots.' },
    { id: 'nursery', level: 33, name: 'Tank nursery roe', desc: 'Tank fish produce roe each full day cycle (rarer fish produce more) — collect it from the Tank for coins and XP.', where: 'Tank → Collect roe button.' },
    { id: 'trawl', level: 35, name: 'Trawl schools on deep casts', desc: 'Deep casts in open water can hook a school of extra fish; they are auto-sold when you land the catch.', where: 'Cast far out (deep water) in any non-ice realm.' },
    { id: 'rumor', level: 37, name: 'Rumor Board', desc: 'Hints for where and when legendary and mythic fish bite: realm, depth, best time and best weather for each uncaught one.', where: 'Journal → Goals → Rumor Board.' }
  ];
  const UNLOCK_BY_ID = {};
  UNLOCK_DEFS.forEach(u => { UNLOCK_BY_ID[u.id] = u; });
  function unlocked(id) {
    const mapped = UNLOCK_ALIAS[id] || id;
    const u = UNLOCK_BY_ID[mapped];
    return !u || state.level >= u.level;
  }
  function applyUnlocks() {
    document.querySelectorAll('[data-unlock]').forEach(el => {
      const id = el.dataset.unlock;
      el.classList.toggle('unlock-hidden', !unlocked(id));
    });
  }

  /* ------------------------------------------------------------
     ENVIRONMENT, SPOTS, MODS, QUESTS, ACHIEVEMENTS DATA
     ------------------------------------------------------------ */
  const DAY_LEN = 600; // seconds for a full dawn→day→dusk→night cycle (10 minutes)
  const SEASON_DAYS = 3; // in-game days per season (30 minutes at DAY_LEN 600)
  const COND_XP_BONUS = 12; // +% XP when a catch matches a favourite time, weather or season
  const TOD_PHASES = [
    { id: 'dawn', name: 'Dawn', icon: '◒', max: 0.18, tint: '#ffb98a', tintA: 0.10, biteMod: 1.08, desc: 'Soft pink light — early risers are feeding.' },
    { id: 'day', name: 'Day', icon: '☀', max: 0.48, tint: '#ffffff', tintA: 0, biteMod: 1.0, desc: 'Clear daylight — steady, reliable fishing.' },
    { id: 'dusk', name: 'Dusk', icon: '◓', max: 0.68, tint: '#ff9a5a', tintA: 0.12, biteMod: 1.05, desc: 'Golden hour — fish come up to feed before dark.' },
    { id: 'night', name: 'Night', icon: '☾', max: 1.01, tint: '#31407a', tintA: 0.28, biteMod: 0.9, desc: 'Cool and quiet — night species stir in the dark.' }
  ];
  function todInfo() {
    const t = ((state.dayT || 0) % 1 + 1) % 1;
    for (let i = 0; i < TOD_PHASES.length; i++) {
      const ph = TOD_PHASES[i];
      let lo = i === 0 ? 0 : TOD_PHASES[i - 1].max;
      if (t < ph.max) return Object.assign({ idx: i, lo: lo }, ph);
    }
    const ph = TOD_PHASES[TOD_PHASES.length - 1];
    return Object.assign({ idx: TOD_PHASES.length - 1, lo: TOD_PHASES[2].max }, ph);
  }

  const WEATHERS_BY_MOTIF = {
    pond: [
      { id: 'clear', name: 'Clear Skies', desc: 'Calm water, steady bites.', biteMod: 1, rareMod: 1, diffMod: 0, tint: '#dff6ff', tintA: 0, rain: 0 },
      { id: 'breeze', name: 'Evening Breeze', desc: 'A light ripple gets fish moving.', biteMod: 1.1, rareMod: 1.05, diffMod: 0, tint: '#cfe8ff', tintA: 0.04, rain: 0 }
    ],
    coral: [
      { id: 'sun', name: 'Bright Sun', desc: 'Blazing light over turquoise water.', biteMod: 1, rareMod: 1, diffMod: 0, tint: '#fff2c8', tintA: 0.04, rain: 0 },
      { id: 'swell', name: 'Tidal Swell', desc: 'A rolling swell pushes rarer fish in.', biteMod: 0.95, rareMod: 1.14, diffMod: 0.03, tint: '#d6f6ff', tintA: 0.04, rain: 0 }
    ],
    marsh: [
      { id: 'mist', name: 'Low Mist', desc: 'Fog hides the bank; fish are bold.', biteMod: 1.05, rareMod: 1.05, diffMod: 0, tint: '#dfe8d0', tintA: 0.10, rain: 0 },
      { id: 'drizzle', name: 'Warm Drizzle', desc: 'Rain dimples the marsh and wakes the bite.', biteMod: 1.15, rareMod: 1.04, diffMod: 0.02, tint: '#b8d8d0', tintA: 0.08, rain: 0.45 }
    ],
    volcano: [
      { id: 'ash', name: 'Falling Ash', desc: 'Warm ash drifts down over the caldera.', biteMod: 1, rareMod: 1.06, diffMod: 0.03, tint: '#7a3a2a', tintA: 0.10, rain: 0 },
      { id: 'embers', name: 'Ember Wind', desc: 'Sparks ride the thermals; rare fish surface.', biteMod: 1.04, rareMod: 1.16, diffMod: 0.05, tint: '#ff7a3a', tintA: 0.09, rain: 0 }
    ],
    cave: [
      { id: 'spores', name: 'Spore Drift', desc: 'Glowing spores hang in the still air.', biteMod: 1, rareMod: 1.05, diffMod: 0, tint: '#8affd0', tintA: 0.04, rain: 0 },
      { id: 'damp', name: 'Dripping Dark', desc: 'Cold drips echo; something is moving.', biteMod: 1.08, rareMod: 1.08, diffMod: 0.04, tint: '#4a3a7a', tintA: 0.12, rain: 0.18 }
    ],
    ice: [
      { id: 'snow', name: 'Soft Snowfall', desc: 'Snow muffles the world and slows the bite.', biteMod: 0.92, rareMod: 1.1, diffMod: 0.03, tint: '#e6f6ff', tintA: 0.10, rain: 0.5 },
      { id: 'clear', name: 'Crystal Cold', desc: 'Still, bright air over blue ice.', biteMod: 1.02, rareMod: 1.04, diffMod: 0, tint: '#bfe8ff', tintA: 0.03, rain: 0 }
    ],
    fey: [
      { id: 'pollen', name: 'Pollen Drift', desc: 'Fairy lights drift on the fen.', biteMod: 1.05, rareMod: 1.08, diffMod: 0, tint: '#ffe8b0', tintA: 0.05, rain: 0 },
      { id: 'moonmizzle', name: 'Moonmizzle', desc: 'Silver drizzle and whispering reeds.', biteMod: 1.1, rareMod: 1.12, diffMod: 0.03, tint: '#b6ffdf', tintA: 0.07, rain: 0.3 }
    ],
    sky: [
      { id: 'gale', name: 'Rising Gale', desc: 'Wind roars across the cloud sea.', biteMod: 0.95, rareMod: 1.18, diffMod: 0.07, tint: '#dff4ff', tintA: 0.04, rain: 0.25 },
      { id: 'calm', name: 'Calm Thermals', desc: 'Soft updrafts carry scent far.', biteMod: 1.1, rareMod: 1, diffMod: 0, tint: '#fff0c8', tintA: 0.04, rain: 0 }
    ],
    clockwork: [
      { id: 'steam', name: 'Steam Haze', desc: 'Warm steam curls off the outflow.', biteMod: 1.04, rareMod: 1.05, diffMod: 0, tint: '#ffd9a8', tintA: 0.08, rain: 0 },
      { id: 'storm', name: 'Foundry Storm', desc: 'Lightning flashes; the machines churn.', biteMod: 1.05, rareMod: 1.18, diffMod: 0.06, tint: '#ffb070', tintA: 0.06, rain: 0.55 }
    ],
    underworld: [
      { id: 'eclipse', name: 'Eclipse', desc: 'The river glows pale under a black sun.', biteMod: 1, rareMod: 1.08, diffMod: 0.02, tint: '#8ef0ff', tintA: 0.06, rain: 0 },
      { id: 'soulmist', name: 'Soul Mist', desc: 'Cold mist curls around the ferry poles.', biteMod: 1.06, rareMod: 1.12, diffMod: 0.04, tint: '#b6a8ff', tintA: 0.09, rain: 0 }
    ],
    space: [
      { id: 'starfall', name: 'Starfall', desc: 'Stardust streaks across the void.', biteMod: 1.05, rareMod: 1.16, diffMod: 0.03, tint: '#ff9ae6', tintA: 0.05, rain: 0 },
      { id: 'nebula', name: 'Nebula Drift', desc: 'Coloured clouds hide enormous shapes.', biteMod: 0.98, rareMod: 1.1, diffMod: 0.04, tint: '#8a7aff', tintA: 0.07, rain: 0 }
    ],
    dream: [
      { id: 'dreamfog', name: 'Dream Fog', desc: 'The horizon melts into pink mist.', biteMod: 1.06, rareMod: 1.1, diffMod: 0.02, tint: '#ffd0f0', tintA: 0.08, rain: 0 },
      { id: 'lucid', name: 'Lucid Shimmer', desc: 'Everything feels one step from waking.', biteMod: 1.0, rareMod: 1.18, diffMod: 0.05, tint: '#b9a8ff', tintA: 0.07, rain: 0 }
    ]
  };
  function currentWeather() {
    const list = WEATHERS_BY_MOTIF[realm.motif] || WEATHERS_BY_MOTIF.pond;
    const idx = ((state.weatherIdx || 0) % list.length + list.length) % list.length;
    return Object.assign({ idx: idx }, list[idx]);
  }

  const SPOTS_BY_MOTIF = {
    pond: ['Old Dock', 'Lily Shallows'], coral: ['Sunlit Pier', 'Coral Shelf'],
    marsh: ['Reed Bank', 'Tide Pool'], volcano: ['Ash Dock', 'Caldera Rim'],
    cave: ['Lantern Pier', 'Spore Grotto'], ice: ['Frozen Jetty', 'Glacier Edge'],
    fey: ['Fen Walk', 'Moonlit Pool'], sky: ['Cloud Pier', 'Windward Shelf'],
    clockwork: ['Outflow Dock', 'Gear Well'], underworld: ['Charon\'s Landing', 'Pale Deep'],
    space: ['Void Pier', 'Starfall Trench'], dream: ['Sleeper\'s Dock', 'Deep Dream']
  };
  function realmSpots() {
    const names = SPOTS_BY_MOTIF[realm.motif] || ['Old Dock', 'Wild Shore'];
    const spots = [
      { id: 'dock', idx: 0, name: names[0], rareMod: 1, biteMod: 1, diffMod: 0, desc: 'Balanced water — a good place to learn the realm.' },
      { id: 'wild', idx: 1, name: names[1], rareMod: 1.4, biteMod: 0.9, diffMod: 0.04, desc: 'Wilder water — rarer fish bite more often, but they are shy and fight harder.' }
    ];
    if (realm.motif === 'ice') {
      spots.push({ id: 'ice', idx: 2, name: 'Cut Ice Hole', rareMod: 1.25, biteMod: 1.05, diffMod: 0.03, ice: true, desc: 'Ice fishing — bites come fast, but the hole freezes over in about 18 seconds.' });
    }
    return spots;
  }
  function currentSpot() {
    const spots = realmSpots();
    const idx = clamp(state.spots[realm.id] | 0, 0, spots.length - 1);
    return spots[idx];
  }
  function applySpotVisuals() {
    if (!viewBuilt) return;
    const spot = currentSpot();
    L.bgOpts.spot = spot.idx;
    bgSprite.texture = Art.getBackgroundTexture(realm, L.bgOpts);
    bgSprite.width = L.vw; bgSprite.height = L.vh;
    rebuildAmbient();
    spotFx = 0.7;
    for (let i = 0; i < 4; i++) {
      const x = L.sceneL + (0.24 + i * 0.17) * (L.sceneR - L.sceneL);
      spawnRipple(x, L.horizon + 52 + (i % 2) * 34, 70 + i * 10);
    }
  }
  function cycleSpot() {
    if (!unlocked('spots') || transition || modalOpen) return;
    if (mode !== 'idle' && mode !== 'after') { toast('Finish this cast before moving spots.', 'warn'); return; }
    const spots = realmSpots();
    const cur = clamp(state.spots[realm.id] | 0, 0, spots.length - 1);
    const next = (cur + 1) % spots.length;
    state.spots[realm.id] = next;
    resetToIdle();
    applySpotVisuals();
    save(); updateHud();
    Sound.play('click');
    toast(`${spots[next].name} — ${spots[next].desc}`, 'cyan');
  }

  function advanceEnvironment(dt) {
    const before = todInfo().idx;
    const beforeT = state.dayT || 0;
    state.dayT = (((state.dayT || 0) + dt / DAY_LEN) % 1 + 1) % 1;
    if (state.dayT < beforeT) {
      state.dayCount = (state.dayCount | 0) + 1;
      const fish = tankList();
      if (unlocked('nursery') && fish.length) {
        let gain = 0;
        for (const id of fish) { const sp = SPECIES_BY_ID[id]; if (sp) gain += 1 + sp.tier; }
        state.tankRoe = Math.min(60, (state.tankRoe || 0) + gain);
        save();
        if (viewBuilt) toast(`Tank nursery: +${gain} roe ready to collect`, 'cyan');
      }
    }
    const after = todInfo().idx;
    const season = seasonInfo(), fest = currentFestival();
    const seasonId = unlocked('seasons') ? season.id : '', festId = fest ? fest.id : '';
    if (state.lastSeason !== seasonId || state.lastFestival !== festId) {
      if (viewBuilt && state.lastSeason && seasonId && state.lastSeason !== seasonId) toast(`${season.name} arrives — ${season.desc}`, 'cyan');
      if (viewBuilt && state.lastFestival && state.lastFestival !== festId && fest) toast(`${fest.name}! ${fest.desc}`, 'gold');
      state.lastSeason = seasonId; state.lastFestival = festId;
      save();
      updateHud();
    }
    if (after !== before) {
      state.weatherIdx = ((state.weatherIdx || 0) + 1);
      save();
      updateHud();
      if (viewBuilt) {
        const ph = todInfo(), wx = currentWeather();
        toast(`${ph.name} settles in — ${wx.name}`, 'cyan');
      }
    } else if (lastTodIdx !== -1 && lastTodIdx !== before) {
      updateHud();
    }
    lastTodIdx = after;
  }
  function restToNextPhase() {
    const idx = todInfo().idx;
    const nextIdx = (idx + 1) % TOD_PHASES.length;
    state.dayT = nextIdx === 0 ? 0.002 : TOD_PHASES[nextIdx - 1].max + 0.002;
    state.weatherIdx = ((state.weatherIdx || 0) + 1);
    save(); updateHud();
    const ph = todInfo(), wx = currentWeather();
    toast(`You rest a while… ${ph.name} · ${wx.name}`, 'cyan');
    Sound.play('click');
  }
  function setTimePhase(id) {
    const i = Math.max(0, TOD_PHASES.findIndex(p => p.id === id));
    const lo = i === 0 ? 0 : TOD_PHASES[i - 1].max;
    state.dayT = i === 0 ? 0.01 : lo + 0.01;
    lastTodIdx = i;
    save(); updateHud();
  }

  /* In-game seasons (advance every SEASON_DAYS in-game days) + a rotating festival window (real local date). */
  const SEASONS = [
    { id: 'winter', name: 'Winter', icon: '❄', months: [11, 0, 1], desc: 'Cold, clear water. Hoarfrost fish stir and bites are crisp.' },
    { id: 'spring', name: 'Spring', icon: '✿', months: [2, 3, 4], desc: 'Thaw and blossom. Young fish feed eagerly near the surface.' },
    { id: 'summer', name: 'Summer', icon: '☀', months: [5, 6, 7], desc: 'Long warm days. Deep water stays cool and the big ones cruise.' },
    { id: 'autumn', name: 'Autumn', icon: '◒', months: [8, 9, 10], desc: 'Leaves on the water. Fish stock up before the cold.' }
  ];
  const FESTIVALS = [
    { id: 'blossom', name: 'Blossom Tide', desc: 'Petals drift on every current — rare fish rise and XP flows faster.', rareMod: 1.12, biteMod: 1.08, xpMod: 1.1, range: [320, 420] },
    { id: 'midsummer', name: 'Midsummer Tide', desc: 'The longest light of the year. Bites come quickly and legends surface.', rareMod: 1.15, biteMod: 1.12, xpMod: 1.1, range: [615, 715] },
    { id: 'harvest', name: 'Harvest Tide', desc: 'Rich water and generous catches — extra XP for every landing.', rareMod: 1.1, biteMod: 1.05, xpMod: 1.25, range: [915, 1015] },
    { id: 'longnight', name: 'Long Night', desc: 'The dark water glows. Instead of a window, this tide wraps the new year.', rareMod: 1.15, biteMod: 1.05, xpMod: 1.15, range: [1210, 105], wrap: true }
  ];
  function seasonInfo() {
    const dayCount = state.dayCount | 0;
    const idx = ((((state.seasonOffset | 0) + Math.floor(dayCount / SEASON_DAYS)) % SEASONS.length) + SEASONS.length) % SEASONS.length;
    const s = SEASONS[idx];
    return Object.assign({ idx: idx, day: (dayCount % SEASON_DAYS) + 1, daysLeft: SEASON_DAYS - (dayCount % SEASON_DAYS) }, s);
  }
  function currentFestival(now) {
    if (!unlocked('seasons')) return null;
    const d = now ? new Date(now) : new Date();
    const md = (d.getMonth() + 1) * 100 + d.getDate();
    for (const f of FESTIVALS) {
      const [a, b] = f.range;
      const hit = f.wrap ? (md >= a || md <= b) : (md >= a && md <= b);
      if (hit) return f;
    }
    return null;
  }
  function speciesSeasonPref(sp) {
    if (!sp || sp.tier === 0) return -1;
    return Math.abs(Art.hashStr(sp.id + '-season')) % SEASONS.length;
  }
  function speciesWeatherPref(sp) {
    if (!sp || sp.tier === 0) return -1;
    const r = REALM_BY_ID[sp.realm];
    const list = WEATHERS_BY_MOTIF[(r && r.motif) || 'pond'] || WEATHERS_BY_MOTIF.pond;
    return Math.abs(Art.hashStr(sp.id + '-wx')) % list.length;
  }
  function activeStyleSkill() {
    if (!unlocked('techniques')) return STYLE_SKILLS[0];
    return STYLE_SKILLS.find(s => s.id === state.styleSkill) || STYLE_SKILLS[0];
  }

  const MOD_DEFS = [
    { id: 'line', name: 'Tough Line', desc: '+12% fight ease per tier; tangles need fewer taps to free.', tiers: [{ cost: 120, level: 1 }, { cost: 480, level: 5 }] },
    { id: 'hook', name: 'Keen Hook', desc: '+12% bite window per tier — more time to set the hook.', tiers: [{ cost: 150, level: 2 }, { cost: 560, level: 6 }] },
    { id: 'float', name: 'Light Float', desc: '-8% bite wait per tier and wider feeding-ring reach.', tiers: [{ cost: 100, level: 1 }, { cost: 420, level: 4 }] }
  ];
  function modLevel(id) { return clamp((state.mods && state.mods[id]) | 0, 0, 2); }

  const CRAFT_RECIPES = [
    { id: 'chum', name: 'Chum Bucket', desc: 'Next 4 casts: bites come 35% sooner.', cost: 30, sym: '≈' },
    { id: 'lure', name: 'Shimmer Paste', desc: 'Next 4 casts: rare+ fish chance +40%.', cost: 80, sym: '✦' },
    { id: 'calm', name: 'Calm Balm', desc: 'Next 4 fights: fish are 12% easier to land.', cost: 50, sym: '◌' }
  ];
  const COOK_RECIPES = [
    { id: 'chowder', name: 'Hearty Chowder', cost: 120, minQ: 2, buff: 'chum', amount: 8, sym: '🍲', desc: 'Simmer a Fine+ fish from your Creel. Next 8 casts get Chum (+35% faster bites).' },
    { id: 'skewers', name: 'Glazed Skewers', cost: 160, minQ: 2, buff: 'lure', amount: 8, sym: '🍢', desc: 'Glaze a Fine+ fish over the coals. Next 8 casts get Shimmer Paste (+40% rare chance).' },
    { id: 'broth', name: 'Calming Broth', cost: 140, minQ: 1, buff: 'calm', amount: 8, sym: '🍜', desc: 'A slow broth from any Creel fish. Next 8 fights are 12% easier.' }
  ];
  const STYLE_SKILLS = [
    { id: 'balanced', name: 'Balanced', desc: 'No modifiers — the classic angler stance.' },
    { id: 'steady', name: 'Steady Reel', desc: '+12% fight ease, but bite windows are 10% shorter.' },
    { id: 'snap', name: 'Snap Hook', desc: '+15% bite window and bites come 10% sooner, but fight ease -6%.' },
    { id: 'drift', name: 'Drift Cast', desc: '+12% rare-fish odds, but bites take 10% longer.' }
  ];
  const TRAP_MAX = 3, TRAP_TIME = 40, DERBY_TIME = 60, DERBY_MAX_PLAYS = 3;
  const CREEL_CAP = 24;

  const TANK_DECORS = [
    { id: 'plants', name: 'Kelp Garden' },
    { id: 'ruins', name: 'Sunken Ruins' },
    { id: 'lanterns', name: 'Lantern Grove' }
  ];

  const ACHIEVEMENTS = [
    { id: 'first_catch', name: 'First Cast', sym: '★', desc: 'Land your first fish.' },
    { id: 'ten_catches', name: 'Getting the Hang of It', sym: '⚓', desc: 'Land 10 fish.' },
    { id: 'fifty_catches', name: 'Seasoned Angler', sym: '⛵', desc: 'Land 50 fish.' },
    { id: 'first_rare', name: 'Rare Find', sym: '◆', desc: 'Land a Rare or better fish.' },
    { id: 'first_legendary', name: 'Legend of the Lake', sym: '✦', desc: 'Land a Legendary fish.' },
    { id: 'first_mythic', name: 'Mythmaker', sym: '✧', desc: 'Land a Mythic fish.' },
    { id: 'night_angler', name: 'Night Angler', sym: '☾', desc: 'Catch a fish at night.' },
    { id: 'storm_chaser', name: 'Storm Chaser', sym: 'ϟ', desc: 'Catch a fish during rain, storm or snow.' },
    { id: 'flawless', name: 'Flawless', sym: '❖', desc: 'Land a Flawless quality fish.' },
    { id: 'golden', name: 'Golden Touch', sym: '✹', desc: 'Catch a Golden variant.' },
    { id: 'shadow', name: 'Shadow Walker', sym: '●', desc: 'Catch a Shadow variant.' },
    { id: 'big_one', name: 'The Big One', sym: '↔', desc: 'Catch a fish at least 1.5 m long.' },
    { id: 'realm_master', name: 'Realm Master', sym: '♛', desc: 'Complete any realm\'s compendium.' },
    { id: 'tank_full', name: 'Full House', sym: '≈', desc: 'Fill your Fish Tank with 6 species.' },
    { id: 'postcard', name: 'Postcard Perfect', sym: '✉', desc: 'Save a catch postcard.' },
    { id: 'rich', name: 'Coin Purse', sym: '◆', desc: 'Hold 10,000 coins at once.' },
    { id: 'half_atlas', name: 'Half the Atlas', sym: '◈', desc: 'Catch 48 different species.' },
    { id: 'line_legend', name: 'Line Legend', sym: '⚔', desc: 'Land 100 fish.' },
    { id: 'mythwright', name: 'Mythwright', sym: '♾', desc: 'Catch every realm\'s Mythic fish.' },
    { id: 'derby_champ', name: 'Derby Champion', sym: '⚑', desc: 'Score 500+ in a Daily Derby.' },
    { id: 'atlas_complete', name: 'Atlas Complete', sym: '✺', desc: 'Catch all 96 species.' }
  ];

  function speciesTimePref(sp) {
    if (!sp || sp.tier === 0) return -1;
    return Math.abs(Art.hashStr(sp.id + '-tod')) % TOD_PHASES.length;
  }

  /* ------------------------------------------------------------
     PIXI SETUP
     ------------------------------------------------------------ */
  const canvasEl = document.getElementById('game');
  const app = new PIXI.Application();

  const X_DIV1 = 250 + 0.34 * 850, X_DIV2 = 250 + 0.67 * 850;
  // Cast power sweet spot: releasing below CAST_MIN underthrows, above CAST_MAX overthrows.
  const CAST_MIN = 0.12, CAST_MAX = 0.90;
  // Chance of a double bite (two hook prompts) by fish tier: common → mythic.
  const DOUBLE_BITE_CHANCE = [0.05, 0.12, 0.35, 0.65, 0.85];

  // Responsive view layout (computed in computeLayout on boot + resize).
  // Landscape wider than 16:9 keeps 720 height and extends the painted scene
  // sideways (ox = scene offset). Landscape taller than 16:9 extends water
  // downward. Portrait switches to a 640-wide logical layout with a taller
  // vertical scene, a top fight card and controls anchored near the bottom.
  const L = {
    portrait: false, vw: 1280, vh: 720, scale: 1, ox: 0, oy: 0,
    sceneL: 0, sceneR: 1280, sceneT: 0, sceneB: 720, horizon: 300,
    hand: { x: 214, y: 512 },
    box: { x: 360, y: 428, w: 560, h: 250 },
    inner: { x: 384, y: 478, w: 512, h: 188 },
    castBar: { x: 440, y: 590, w: 400, h: 14 },
    hint: { x: 640, y: 628 },
    bgOpts: null
  };
  function computeLayout() {
    const de = document.documentElement;
    const cvw = (de && de.clientWidth) || window.innerWidth || 1280;
    const cvh = (de && de.clientHeight) || window.innerHeight || 720;
    const aspect = cvw / Math.max(1, cvh);
    let vw, vh, portrait = false;
    if (aspect < 0.95) {
      portrait = true;
      vw = 640; vh = 640 / aspect;
      if (vh < 1060) { vh = 1060; vw = vh * aspect; }
      vw = Math.round(vw); vh = Math.round(vh);
      L.ox = 0; L.oy = 0;
      L.horizon = Math.round(vh * 0.42);
      L.hand.x = 214; L.hand.y = 512 + (vh - 720);
      const bw = Math.min(560, vw - 24), bh = 250;
      L.box.x = Math.round((vw - bw) / 2); L.box.y = 118; L.box.w = bw; L.box.h = bh;
      L.inner.x = L.box.x + 24; L.inner.y = L.box.y + 50; L.inner.w = 512; L.inner.h = 188;
      const cbw = Math.min(420, vw - 120);
      L.castBar.x = Math.round((vw - cbw) / 2); L.castBar.y = vh - 410; L.castBar.w = cbw; L.castBar.h = 14;
      L.hint.x = Math.round(vw / 2); L.hint.y = L.castBar.y + 54;
      L.sceneL = 0; L.sceneR = vw; L.sceneT = 0; L.sceneB = vh;
    } else {
      if (aspect >= 16 / 9) {
        vh = 720;
        vw = Math.min(3840, Math.round(720 * aspect));
      } else {
        vw = 1280;
        vh = Math.min(2400, Math.round(1280 / aspect));
      }
      L.ox = Math.round((vw - 1280) / 2); L.oy = 0;
      L.horizon = HORIZON;
      L.hand.x = 214; L.hand.y = 512;
      L.box.x = 360; L.box.y = 428; L.box.w = 560; L.box.h = 250;
      L.inner.x = 384; L.inner.y = 478; L.inner.w = 512; L.inner.h = 188;
      L.castBar.x = 440; L.castBar.y = 590; L.castBar.w = 400; L.castBar.h = 14;
      L.hint.x = 640; L.hint.y = 628;
      L.sceneL = -L.ox; L.sceneR = vw - L.ox; L.sceneT = 0; L.sceneB = vh;
    }
    const changed = L.portrait !== portrait || L.vw !== vw || L.vh !== vh;
    L.portrait = portrait; L.vw = vw; L.vh = vh;
    L.scale = Math.max(cvw / vw, cvh / vh);
    L.bgOpts = { w: vw, h: vh, portrait: portrait, horizon: L.horizon, sceneOX: L.ox, spot: currentSpot().idx };
    return changed;
  }
  function castTarget(power) {
    if (L.portrait) return { x: 190 + power * (L.vw - 290), y: L.horizon + 250 - power * 170 };
    return { x: 250 + power * 850, y: 452 - power * 120 };
  }
  function castFailTarget(kind) {
    if (L.portrait) return kind === 'under' ? { x: 160, y: L.horizon + 270 } : { x: L.vw - 18, y: L.horizon + 20 };
    return kind === 'under' ? { x: 300, y: 470 } : { x: 1265, y: 300 };
  }
  function hookedAnchorY(y) {
    return L.portrait ? Math.max(L.horizon + 26, y) : Math.min(y, 372);
  }

  let time = 0;
  let realm = REALM_BY_ID[state.realm];
  let accentNum = parseInt(realm.pal.accent.slice(1), 16);
  let glowNum = parseInt(realm.pal.glow.slice(1), 16);

  let world, sceneRoot, uiRoot, bgSprite, ambLayer, partLayer, fxLayer, hudGfx, fightLayer, textLayer;
  let viewBuilt = false;
  let zoneLabels = [], hintText, hintPillW = 0, biteText, biteNote;

  // pixi scene
  let shadows = [], particles = [];
  let ripples = [], splashes = [];
  let leaps = [], leapT = 4.5; // occasional ambient fish jumping in the background
  let snags = [], hotspots = [], hotspotT = 7; // visible hazards + active feeding rings
  let spotFx = 0; // short visual wash/transition when swapping fishing spots
  let lureHeat = 0, lureShadows = [], waitHotspot = null; // lure twitching + readable shadows
  let pendingExtras = [], forceTrawl = false, iceT = 0; // deep-cast school bonus + ice-hole timer
  let derbyRun = null, derbyBoard = null, derbyBoardLoading = false, derbyBoardError = '';
  let pendingLevelPopup = null, levelPopupHold = 0;
  let tankAnim = null; // requestAnimationFrame handle for the Fish Tank modal
  let tangle = null; // { snag, t, hits, need } when a cast catches on a hazard
  let castHotspot = null;
  let pendingResult = null; // catch awaiting Sell / Keep / Release choice
  let pendingEndgame = false;
  let journalTab = 'quests';
  let lastTodIdx = -1;

  // play state
  let mode = 'idle'; // idle | charge | cast | wait | bite | fight | result | after
  let power = 0, chargeT = 0, castT = 0, castPower = 0;
  let castFrom = { x: 0, y: 0 }, castTo = { x: 0, y: 0 };
  let chargeByPointer = false, chargeByKey = false;
  let bobber = null; // {x, y, dip}
  let pending = null;
  let waitT = 0, nibbles = [], biteT = 0, biteMax = 1, afterT = 0;
  let castFail = null; // 'under' | 'over' | null (set on release, consumed at landCast)
  let pendingDouble = false, biteStage = 0, forceDoubleBite = false;
  let hooked = null, hookedSprite = null, hookedBaseW = 100;
  let mini = null, fightTime = 0, fightBubbleT = 0, panelPg = null;
  let rodAngle = -0.95, rodLenCur = 172, tipPos = { x: 310, y: 372 };
  let mouse = { x: 640, y: 400 };
  let modalOpen = null, modalLocked = false;
  let compFilter = 'all', compSelected = null;
  let lastHudEnv = '';
  let atlasSelected = null;
  let transition = null; // active zone-travel teleport animation
  let travelSparks = [];
  let audioStarted = false;

  /* ------------------------------------------------------------
     DOM refs
     ------------------------------------------------------------ */
  const stageEl = document.getElementById('stage');
  const hudEl = document.getElementById('hud');
  const modalRoot = document.getElementById('modalRoot');
  const sheet = document.getElementById('sheet');
  const toastsEl = document.getElementById('toasts');
  const baitRailEl = document.getElementById('baitRail');
  const travelOverlayEl = document.getElementById('travelOverlay');
  const travelVeilEl = document.getElementById('travelVeil');
  const travelRingsEl = document.getElementById('travelRings');
  const travelCaptionEl = document.getElementById('travelCaption');
  const travelKickerEl = document.getElementById('travelKicker');
  const travelNameEl = document.getElementById('travelName');
  const travelTagEl = document.getElementById('travelTag');
  const travelLoreEl = document.getElementById('travelLore');
  const travelSparksEl = document.getElementById('travelSparks');
  const tutorialCardEl = document.getElementById('tutorialCard');
  const tutorialStepEl = document.getElementById('tutorialStep');
  const tutorialTextEl = document.getElementById('tutorialText');
  const tutorialSkipEl = document.getElementById('tutorialSkip');

  // travel-overlay spark particles (DOM spans animated in updateTravel)
  (function initTravelSparks() {
    if (!travelSparksEl) return;
    const cols = ['#7fe8ff', '#ffd166', '#ffffff', '#b9a8ff', '#8affd0'];
    for (let i = 0; i < 24; i++) {
      const sp = document.createElement('span');
      const col = cols[i % cols.length];
      const sz = (3 + Math.random() * 5).toFixed(1) + 'px';
      sp.style.width = sz; sp.style.height = sz;
      sp.style.background = col; sp.style.boxShadow = '0 0 10px ' + col;
      travelSparksEl.appendChild(sp);
      travelSparks.push({
        el: sp, ang: Math.random() * Math.PI * 2, phase: Math.random(),
        speed: 0.7 + Math.random() * 0.9, size: 0.6 + Math.random() * 1.1
      });
    }
  })();

  /* ------------------------------------------------------------
     TOASTS
     ------------------------------------------------------------ */
  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 5) toastsEl.removeChild(toastsEl.firstChild);
    setTimeout(() => { el.classList.add('out'); }, 2500);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }

  /* ------------------------------------------------------------
     HUD
     ------------------------------------------------------------ */
  function updateHud() {
    applyUnlocks();
    const badge = document.getElementById('lvlBadge');
    const num = document.getElementById('lvlNum');
    const fill = document.getElementById('xpFill');
    const xpText = document.getElementById('xpText');
    const nextUnlockEl = document.getElementById('nextUnlock');
    const coinVal = document.getElementById('coinVal');
    const compVal = document.getElementById('compVal');
    if (badge) badge.textContent = state.level;
    if (num) num.textContent = state.level;
    if (state.level >= MAX_LEVEL) {
      const mneed = masteryNeed(state.masteryLevel);
      if (fill) fill.style.width = Math.min(100, (state.masteryXp / mneed) * 100) + '%';
      if (xpText) xpText.textContent = `Mastery ${state.masteryLevel} · ${fmt(state.masteryXp)} / ${fmt(mneed)} XP`;
      const nextMastery = `Mastery Rank ${state.masteryLevel + 1}`;
      if (nextUnlockEl) nextUnlockEl.textContent = nextMastery;
      if (badge) badge.title = `Max level — ${nextMastery} (${fmt(state.masteryXp)} / ${fmt(mneed)} XP)`;
    } else {
      const need = xpNeed(state.level);
      if (fill) fill.style.width = Math.min(100, (state.xp / need) * 100) + '%';
      if (xpText) xpText.textContent = fmt(state.xp) + ' / ' + fmt(need) + ' XP';
      const nu = nextUnlockItem();
      const nuText = nu ? `Next Lv ${nu.level}: ${nu.text}` : 'Max level reached';
      if (nextUnlockEl) nextUnlockEl.textContent = nuText;
      if (badge) badge.title = nuText;
    }
    if (coinVal) coinVal.textContent = fmt(state.coins);
    if (compVal) compVal.textContent = caughtCount() + ' / ' + SPECIES.length;
    const tod = todInfo(), weather = currentWeather();
    const envIcon = document.getElementById('envIcon'), envVal = document.getElementById('envVal'), envChip = document.getElementById('envChip');
    if (envIcon) envIcon.textContent = tod.icon;
    if (envVal) envVal.textContent = tod.name + ' · ' + weather.name;
    const season = seasonInfo(), fest = currentFestival();
    if (envChip) envChip.title = (unlocked('seasons') ? `${season.name} (day ${season.day}/${SEASON_DAYS}): ${season.desc}  ` : '') + `${tod.name}: ${tod.desc}  ${weather.name}: ${weather.desc}` + (unlocked('seasons') && fest ? `  ${fest.name}: ${fest.desc}` : '') + (unlocked('env') ? '  Click to rest until the next phase.' : '');
    lastHudEnv = tod.id + '|' + weather.id;
    const muteBtn = document.getElementById('muteBtn');
    if (muteBtn) { muteBtn.textContent = state.muted ? '✕' : '♪'; muteBtn.classList.toggle('off', !!state.muted); }

    // bait rail — early levels stay quiet: rod + bait only until systems unlock
    const r = rod(), spot = currentSpot();
    let html = '';
    if (unlocked('spots')) html += `<button class="spot-chip" id="spotChip" title="${spot.desc} Click to switch spot"><span>SPOT</span><b>${spot.name}</b><i>⇄</i></button>`;
    html += `<div class="rod-chip"><span>ROD</span><b>${r.name}</b></div>`;
    if (unlocked('creel')) html += `<button class="rod-chip creel-chip" data-open-journal="creel" title="Open your Creel to sell or keep fish"><span>CREEL</span><b>${state.creel.length}/${CREEL_CAP}</b></button>`;
    if (unlocked('craft')) {
      for (const rec of CRAFT_RECIPES) {
        const n = (state.buffs && state.buffs[rec.id]) | 0;
        if (n > 0) html += `<span class="buff-chip" title="${rec.desc}">${rec.sym} ${rec.name.split(' ')[0]} ×${n}</span>`;
      }
    }
    for (const b of BAITS) {
      if (!state.baits.includes(b.id)) continue;
      html += `<button class="bait-chip ${state.bait === b.id ? 'active' : ''}" data-bait="${b.id}" title="${b.name} — ${b.desc}"><i style="background:${b.color}"></i>${b.name}</button>`;
    }
    baitRailEl.innerHTML = html;
    baitRailEl.querySelectorAll('.bait-chip').forEach(btn => {
      btn.addEventListener('click', () => selectBait(btn.dataset.bait));
    });
    const spotChip = document.getElementById('spotChip');
    if (spotChip) spotChip.addEventListener('click', cycleSpot);
    const creelChip = baitRailEl.querySelector('.creel-chip');
    if (creelChip) creelChip.addEventListener('click', () => { if (!transition && !modalOpen) { ensureAudio(); openJournal('creel'); } });
  }

  function selectBait(id) {
    if (!state.baits.includes(id) || modalOpen) return;
    if (state.bait === id) return;
    state.bait = id; save(); updateHud(); Sound.play('click');
  }

  /* ------------------------------------------------------------
     AUDIO start (after first gesture)
     ------------------------------------------------------------ */
  function ensureAudio() {
    if (audioStarted) return;
    audioStarted = true;
    Sound.resume();
    Sound.setMuted(state.muted);
    Sound.startMusic(realm.id);
  }

  /* ------------------------------------------------------------
     AMBIENT SCENE
     ------------------------------------------------------------ */
  function rebuildAmbient() {
    ambLayer.removeChildren();
    partLayer.removeChildren();
    shadows = []; particles = [];
    leaps = []; leapT = 3 + Math.random() * 4;
    hotspots = []; hotspotT = 6 + Math.random() * 4;
    snags = [];
    const spotIdx = currentSpot().idx;
    {
      const rnd = Art.mulberry32(Art.hashStr(realm.id + '-snags-' + spotIdx));
      const types = spotIdx ? ['kelp', 'lily', 'drift', 'rock', 'lily', 'kelp'] : ['lily', 'rock', 'kelp', 'drift'];
      const wx = currentWeather();
      const count = state.level < 3 ? 0 : (spotIdx ? 6 : 4) + (wx.rain > 0.2 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        let x, y;
        if (L.portrait) {
          x = 52 + rnd() * (L.vw - 104);
          y = L.horizon + 70 + rnd() * Math.max(100, Math.min(420, L.vh - L.horizon - 300));
        } else {
          x = L.sceneL + 90 + rnd() * Math.max(80, L.sceneR - L.sceneL - 180);
          const wyMax = Math.min(500, L.sceneB - L.horizon - 140);
          y = L.horizon + 70 + rnd() * Math.max(100, wyMax);
        }
        snags.push({ x: x, y: y, type: types[i % types.length], r: 22 + rnd() * 9, ph: rnd() * 6.28, sc: 0.9 + rnd() * 0.35 });
      }
    }
    const list = SPECIES_BY_REALM[realm.id];
    const sceneW = L.sceneR - L.sceneL, sceneH = L.sceneB - L.sceneT;
    const shadowMinX = L.sceneL + 40, shadowMaxX = L.sceneR - 40;
    const shadowMinY = L.horizon + 62;
    const shadowMaxY = L.portrait ? Math.min(L.vh - 280, L.horizon + 520) : L.vh - 90;
    const srnd = Art.mulberry32(Art.hashStr(realm.id + '-shadows-' + spotIdx));
    const shadowCount = spotIdx ? 8 : 6;
    for (let i = 0; i < shadowCount; i++) {
      const idx = Math.floor(srnd() * Math.min(list.length, 4));
      const sp = list[idx];
      const spr = new PIXI.Sprite(Art.getSilhouetteTexture(sp));
      spr.anchor.set(0.5);
      const sc = (L.portrait ? 0.18 : 0.26) + srnd() * (L.portrait ? 0.22 : 0.32);
      const dir = srnd() < 0.5 ? 1 : -1;
      const sh = {
        spr, x: shadowMinX + srnd() * (shadowMaxX - shadowMinX),
        y: shadowMinY + srnd() * Math.max(40, shadowMaxY - shadowMinY),
        vx: dir * (5 + srnd() * 11), ph: srnd() * 6.28, dir,
        minX: shadowMinX, maxX: shadowMaxX
      };
      spr.scale.set(sc * dir, sc);
      spr.alpha = 0.3; spr.rotation = -0.05;
      spr.position.set(sh.x, sh.y);
      ambLayer.addChild(spr);
      shadows.push(sh);
    }
    const w = realm.weather, glow = Art.getGlowTexture();
    const areaFactor = clamp((sceneW * sceneH) / (1280 * 720), 0.8, 1.8);
    const particleCount = Math.ceil(w.count * areaFactor);
    for (let i = 0; i < particleCount; i++) {
      const spr = new PIXI.Sprite(glow);
      spr.anchor.set(0.5);
      const col = w.colors[i % w.colors.length];
      spr.tint = parseInt(col.slice(1), 16);
      const water = w.area === 'water';
      const p = {
        spr,
        x: L.sceneL + Math.random() * sceneW,
        y: water ? L.horizon + 24 + Math.random() * (L.sceneB - L.horizon - 40) : L.sceneT + Math.random() * sceneH,
        vy: w.type === 'rise' ? -(8 + Math.random() * 26) : w.type === 'fall' ? (18 + Math.random() * 36) : 0,
        vx: w.type === 'drift' ? (Math.random() - 0.5) * 10 : (Math.random() - 0.5) * 7,
        ph: Math.random() * 6.28, tw: 0.6 + Math.random() * 1.8,
        base: 0.32 + Math.random() * 0.5,
        size: realm.motif === 'sky' && w.type === 'drift' ? 1.7 + Math.random() * 1.7 : 0.22 + Math.random() * 0.58,
        water, type: w.type, driftAmp: 6 + Math.random() * 14
      };
      spr.scale.set(p.size);
      spr.blendMode = 'add';
      spr.alpha = p.base;
      spr.position.set(p.x, p.y);
      partLayer.addChild(spr);
      particles.push(p);
    }
  }

  function spawnRipple(x, y, maxR) { ripples.push({ x, y, t: 0, max: 1.1, maxR: maxR || 60 }); }

  function spawnSplash(x, y, n, col, power) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.0;
      const sp = (40 + Math.random() * 120) * (power || 1);
      splashes.push({
        x, y, vx: Math.cos(a) * sp * 0.7 + (Math.random() - 0.5) * 40,
        vy: Math.sin(a) * sp, life: 0.45 + Math.random() * 0.35, max: 0.7,
        col: col || 0xdff6ff, size: 1.6 + Math.random() * 2.8, grav: 340
      });
    }
  }

  // A little background life: a local fish arcs out of the water, leaving rings.
  function spawnAmbientLeap(force) {
    if (!ambLayer) return null;
    if (!force && (transition || modalOpen || mode === 'fight' || (state.settings && state.settings.reducedMotion))) return null;
    if (leaps.length >= 2) return null;
    const list = SPECIES_BY_REALM[realm.id] || [];
    if (!list.length) return null;
    const sp = list[Math.floor(Math.random() * Math.min(list.length, 3))];
    const spr = new PIXI.Sprite(Art.getSilhouetteTexture(sp));
    spr.anchor.set(0.5);
    const sc = 0.2 + Math.random() * 0.14;
    spr.scale.set(sc, sc);
    spr.alpha = 0;
    const xMin = L.portrait ? 120 : (L.sceneL < -20 ? L.sceneL + 90 : 420);
    const xMax = L.portrait ? L.vw - 180 : L.sceneR - 180;
    const x0 = xMin + Math.random() * Math.max(20, xMax - xMin);
    const span = Math.min(L.portrait ? L.vw - 30 - x0 : L.sceneR - 60 - x0, 70 + Math.random() * 80);
    const farY = L.portrait ? Math.min(L.vh - 320, L.horizon + 430) : L.sceneB - 80;
    const y0 = L.horizon + 90 + Math.random() * Math.max(50, farY - (L.horizon + 90));
    const dur = 1.05 + Math.random() * 0.4;
    const arc = 62 + Math.random() * 50;
    spr.position.set(x0, y0);
    ambLayer.addChild(spr);
    leaps.push({ spr, x0, span, y0, arc, t: 0, dur });
    spawnRipple(x0, y0, 34);
    spawnSplash(x0, y0, 4, 0xdff6ff, 0.5);
    Sound.play('leap');
    return true;
  }

  // Active fish behaviour: a visible feeding ring appears on the water; casting
  // near it improves rare-fish odds and shortens the wait.
  function spawnHotspot(force) {
    if (!unlocked('hotspots')) return null;
    if (!force && (transition || modalOpen || mode === 'fight' || mode === 'result')) return null;
    if (hotspots.length >= 2) return null;
    const p = 0.16 + Math.random() * 0.68;
    const t = castTarget(p);
    const hs = { x: t.x, y: t.y, t: 0, dur: 8 + Math.random() * 4, r: 40 + modLevel('float') * 10, ph: Math.random() * 6.28 };
    hotspots.push(hs);
    return hs;
  }
  function findHotspot(x, y) {
    if (!unlocked('hotspots')) return null;
    for (const hs of hotspots) {
      if (hs.t < hs.dur && Math.hypot(hs.x - x, hs.y - y) <= hs.r) return hs;
    }
    return null;
  }
  function findSnag(x, y) {
    if (state.level < 3) return null;
    for (const s of snags) {
      if (Math.hypot(s.x - x, s.y - y) <= s.r) return s;
    }
    return null;
  }

  function updateAmbient(dt) {
    if (state.settings && state.settings.reducedMotion) leapT += dt;
    else {
      leapT -= dt;
      if (leapT <= 0) { leapT = 4.5 + Math.random() * 6; spawnAmbientLeap(); }
    }
    if (!unlocked('hotspots')) {
      hotspots.length = 0;
    } else {
      hotspotT -= dt;
      if (hotspotT <= 0) {
        if (mode === 'fight' || mode === 'result' || modalOpen) hotspotT = 1.2;
        else { spawnHotspot(); hotspotT = 7 + Math.random() * 7; }
      }
      for (let i = hotspots.length - 1; i >= 0; i--) {
        const hs = hotspots[i];
        hs.t += dt;
        if (hs.t >= hs.dur) hotspots.splice(i, 1);
      }
    }
    for (let i = leaps.length - 1; i >= 0; i--) {
      const lp = leaps[i];
      lp.t += dt;
      if (lp.t >= lp.dur) {
        spawnRipple(lp.x0 + lp.span, lp.y0, 44);
        spawnSplash(lp.x0 + lp.span, lp.y0, 6, 0xdff6ff, 0.65);
        if (lp.spr.parent) lp.spr.parent.removeChild(lp.spr);
        leaps.splice(i, 1);
        continue;
      }
      const p = lp.t / lp.dur;
      const vy = -Math.cos(p * Math.PI) * Math.PI * lp.arc / lp.dur;
      lp.spr.position.set(lp.x0 + lp.span * p, lp.y0 - Math.sin(p * Math.PI) * lp.arc);
      lp.spr.rotation = Math.atan2(vy, lp.span / lp.dur) * 0.85;
      lp.spr.alpha = 0.62 * Math.min(1, p * 6) * Math.min(1, (1 - p) * 6);
    }
    for (const s of shadows) {
      s.x += s.vx * dt;
      if (s.x > s.maxX) { s.x = s.minX + 10; }
      if (s.x < s.minX) { s.x = s.maxX - 10; }
      s.spr.x = s.x;
      s.spr.y = s.y + Math.sin(time * 0.7 + s.ph) * 6;
    }
    const sceneL = L.sceneL, sceneR = L.sceneR, sceneT = L.sceneT, sceneB = L.sceneB;
    for (const p of particles) {
      if (p.type === 'rise') { p.y += p.vy * dt; p.x += Math.sin(time * 0.8 + p.ph) * 8 * dt + p.vx * 0.3 * dt; }
      else if (p.type === 'fall') { p.y += p.vy * dt; p.x += (p.vx + Math.sin(time * 0.9 + p.ph) * 16) * dt; }
      else { p.x += (p.vx + Math.cos(time * 0.3 + p.ph) * p.driftAmp * 0.4) * dt; p.y += Math.sin(time * 0.5 + p.ph) * 6 * dt; }
      if (p.type === 'rise' && p.y < (p.water ? L.horizon + 14 : sceneT - 18)) { p.y = sceneB + 14; p.x = sceneL + Math.random() * (sceneR - sceneL); }
      if (p.type === 'fall' && p.y > sceneB + 16) { p.y = sceneT - 16; p.x = sceneL + Math.random() * (sceneR - sceneL); }
      if (p.x < sceneL - 30) p.x = sceneR + 24;
      if (p.x > sceneR + 30) p.x = sceneL - 24;
      p.spr.position.set(p.x, p.y);
      const tw = p.type === 'drift' ? (0.55 + 0.45 * Math.sin(time * p.tw + p.ph)) : (0.74 + 0.26 * Math.sin(time * p.tw * 2 + p.ph));
      p.spr.alpha = p.base * tw;
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.t += dt; if (r.t >= r.max) ripples.splice(i, 1);
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]; s.life -= dt;
      if (s.life <= 0) { splashes.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.grav == null ? 340 : s.grav) * dt;
    }
  }

  /* ------------------------------------------------------------
     REALM
     ------------------------------------------------------------ */
  function setRealm() {
    realm = REALM_BY_ID[state.realm];
    accentNum = parseInt(realm.pal.accent.slice(1), 16);
    glowNum = parseInt(realm.pal.glow.slice(1), 16);
    L.bgOpts.spot = currentSpot().idx;
    bgSprite.texture = Art.getBackgroundTexture(realm, L.bgOpts);
    bgSprite.width = L.vw; bgSprite.height = L.vh;
    if (world) world.scale.set(1);
    zoneLabels.forEach(t => { t.style.fill = realm.pal.accent; });
    rebuildAmbient();
    if (audioStarted) Sound.startMusic(realm.id);
    resetToIdle();
  }

  function resetToIdle() {
    mode = 'idle'; bobber = null; pending = null; mini = null; hooked = null;
    castFail = null; pendingDouble = false; biteStage = 0; tangle = null; castHotspot = null;
    lureHeat = 0; waitHotspot = null; pendingExtras = []; iceT = 0;
    clearLureShadows();
    ripples = []; splashes = [];
    if (fightLayer) fightLayer.removeChildren();
    if (hookedSprite) { try { hookedSprite.destroy({ texture: false, textureSource: false }); } catch (e) { } hookedSprite = null; }
    hudEl.classList.remove('fighting');
  }

  function smooth01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  // Travel starts a short teleport transition: fade to dark, spin the ring,
  // swap the realm at midpoint (while fully covered), then reveal the new zone.
  function travel(realmId) {
    const r = REALM_BY_ID[realmId];
    if (!r || transition) return;
    if (state.level < r.level) { toast(`Reach Lv ${r.level} to travel to ${r.name}.`, 'warn'); return; }
    if (state.realm === realmId) return;
    resetToIdle();
    transition = { target: realmId, t: 0, total: 2.05, swapped: false };
    travelKickerEl.textContent = 'TRAVELLING TO';
    travelNameEl.textContent = r.name;
    travelTagEl.textContent = r.tag;
    travelLoreEl.textContent = r.lore || r.desc;
    travelOverlayEl.classList.remove('hidden');
    hudEl.classList.add('traveling');
    travelVeilEl.style.opacity = '0';
    travelRingsEl.style.opacity = '0';
    travelCaptionEl.style.opacity = '0';
    for (const s of travelSparks) s.el.style.opacity = '0';
    Sound.play('travel');
  }

  function updateTravel(dt) {
    if (!transition) return;
    const tr = transition;
    tr.t += dt;
    const p = clamp(tr.t / tr.total, 0, 1);
    // midpoint: swap the realm while the veil is fully opaque
    if (!tr.swapped && p >= 0.5) {
      tr.swapped = true;
      state.realm = tr.target; save();
      setRealm();
      updateHud();
      travelKickerEl.textContent = 'WELCOME TO';
      Sound.play('arrive');
    }
    const cover = p < 0.5 ? smooth01(p / 0.30) : smooth01(1 - (p - 0.5) / 0.42);
    travelVeilEl.style.opacity = cover.toFixed(3);
    // spinning gateway rings: open up towards the swap, then settle
    const rs = p < 0.5 ? 0.45 + 0.75 * smooth01(p / 0.5) : 1.2 - 0.35 * smooth01((p - 0.5) / 0.5);
    travelRingsEl.style.transform = `rotate(${(p * 260).toFixed(1)}deg) scale(${rs.toFixed(3)})`;
    travelRingsEl.style.opacity = (cover * 0.95).toFixed(3);
    // caption: slide/fade in, hold, slide/fade out
    let capA, capY;
    if (p < 0.5) {
      const k = smooth01((p - 0.08) / 0.28);
      capA = k; capY = (1 - k) * 22;
    } else {
      const k = smooth01((p - 0.56) / 0.34);
      capA = 1 - k; capY = -k * 18;
    }
    travelCaptionEl.style.opacity = capA.toFixed(3);
    travelCaptionEl.style.transform = `translate(-50%, calc(-50% + ${capY.toFixed(1)}px))`;
    // sparks radiate outward from the centre
    for (const s of travelSparks) {
      const frac = (p * 1.6 * s.speed + s.phase) % 1;
      const rad = 50 + frac * 480;
      const sx = Math.cos(s.ang) * rad, sy = Math.sin(s.ang) * rad * 0.72;
      const sc = (0.5 + frac * 1.4) * s.size;
      s.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${sc.toFixed(2)})`;
      s.el.style.opacity = (Math.sin(frac * Math.PI) * cover * 0.85).toFixed(3);
    }
    // camera push-through: zoom the WHOLE world container (background, angler,
    // rod/line, ambient fish, particles, HUD-gfx) so the rod never detaches from
    // the angler while the scene zooms.
    if (world) {
      if (state.settings && state.settings.reducedMotion) world.scale.set(1);
      else {
        const z = p < 0.5 ? 1 + 0.1 * smooth01(p / 0.5) : 0.94 + 0.06 * smooth01((p - 0.5) / 0.5);
        world.scale.set(z);
      }
    }
    if (p >= 1) {
      transition = null;
      travelOverlayEl.classList.add('hidden');
      hudEl.classList.remove('traveling');
      if (world) world.scale.set(1);
      travelVeilEl.style.opacity = '0';
      travelRingsEl.style.opacity = '0';
      travelCaptionEl.style.opacity = '0';
      for (const s of travelSparks) s.el.style.opacity = '0';
    }
  }

  /* ------------------------------------------------------------
     CASTING + FISH SELECTION
     ------------------------------------------------------------ */
  function zoneFromPower(p) { return p < 0.34 ? 'shallow' : p < 0.67 ? 'mid' : 'deep'; }
  function depthIndex(id) { return id === 'shallow' ? 0 : id === 'mid' ? 1 : 2; }

  function difficultyOf(sp) {
    const r = rod();
    const spot = currentSpot(), wx = currentWeather();
    const base = 0.80 + sp.tier * 0.24 + REALM_BY_ID[sp.realm].index * 0.02;
    const ease = 1 + state.level * 0.008 + r.ease * 0.28 + 0.12 * modLevel('line');
    let d = base / ease;
    d *= 1 + (spot.diffMod || 0) + (wx.diffMod || 0);
    if ((state.buffs && state.buffs.calm) > 0) d *= 0.88;
    const sk = activeStyleSkill().id;
    if (sk === 'steady') d *= 0.88;
    else if (sk === 'snap') d *= 1.06;
    return clamp(d, 0.5, 1.8);
  }

  function pickFish(realmId, depth, baitId, ctx) {
    ctx = ctx || {};
    const list = SPECIES_BY_REALM[realmId] || [];
    const di = depthIndex(depth);
    const cand = [];
    let total = 0;
    const r = rod();
    const spot = currentSpot(), wx = currentWeather(), tod = todInfo();
    const seasonOn = unlocked('seasons');
    const season = seasonInfo(), fest = currentFestival(), sk = activeStyleSkill().id;
    for (const sp of list) {
      if (state.level < minLevelOf(sp)) continue;
      let w = TIERS[sp.tier].weight;
      const dd = Math.abs(depthIndex(sp.depth) - di);
      w *= dd === 0 ? 1 : dd === 1 ? 0.04 : 0.006;
      w *= sp.bait === baitId ? 1 : 0.18;
      if (sp.tier >= 2) {
        let rare = 1 + r.luck * 0.75 + state.level * 0.008 + (spot.rareMod - 1) + (wx.rareMod - 1);
        if ((state.buffs && state.buffs.lure) > 0) rare += 0.4;
        if (ctx.hotspot) rare += 0.6;
        if (ctx.lure) rare += ctx.lure * 0.35;
        if (sp.tier >= 4) rare *= 1 + Math.min(2, (state.pity.mythic || 0) * 0.02);
        if (fest) rare += (fest.rareMod - 1);
        if (sk === 'drift') rare += 0.12;
        w *= Math.max(0.08, rare);
      }
      const pref = speciesTimePref(sp);
      if (pref >= 0) w *= (pref === tod.idx ? 1.35 : 0.82);
      const wxPref = speciesWeatherPref(sp);
      if (wxPref >= 0) w *= (wxPref === wx.idx ? 1.3 : 0.84);
      const sPref = speciesSeasonPref(sp);
      if (seasonOn && sPref >= 0) w *= (sPref === season.idx ? 1.28 : 0.86);
      if (spot.idx >= 1 && sp.depth === 'deep') w *= 1.2;
      if (w > 0) { cand.push({ sp, w }); total += w; }
    }
    if (!cand.length) return list[0];
    let roll = Math.random() * total;
    for (const c of cand) { roll -= c.w; if (roll <= 0) return c.sp; }
    return cand[cand.length - 1].sp;
  }

  function startCharge(source) {
    if (mode !== 'idle') return;
    mode = 'charge'; chargeT = 0; power = 0.05;
    chargeByPointer = source === 'pointer'; chargeByKey = source === 'key';
  }

  function doCast() {
    if (mode !== 'charge') return;
    chargeByPointer = false; chargeByKey = false;
    castPower = clamp(power, 0.05, 1);
    castFrom = { x: tipPos.x, y: tipPos.y };
    // underthrow / overthrow fails at the two ends of the power bar
    castFail = castPower < CAST_MIN ? 'under' : castPower > CAST_MAX ? 'over' : null;
    if (castFail) castTo = castFailTarget(castFail);
    else castTo = castTarget(castPower);
    castT = 0; mode = 'cast';
    Sound.play('cast');
  }

  function landCast() {
    if (castFail) {
      const cf = castFail; castFail = null; forceTrawl = false; pendingExtras = [];
      mode = 'after'; afterT = 0.8; bobber = null; pending = null; pendingDouble = false; biteStage = 0;
      state.stats.failedCasts = (state.stats.failedCasts || 0) + 1;
      save();
      if (cf === 'under') {
        Sound.play('plop'); toast('Underthrown! That barely left the bank — hold a little longer.', 'warn');
        const uf = castFailTarget('under');
        ripples.push({ x: uf.x, y: uf.y, t: 0, max: 0.8, maxR: 36 });
        spawnSplash(uf.x, uf.y, 5, 0xdff6ff, 0.4);
      } else {
        Sound.play('miss'); toast('Overthrown! The bait sailed off into the weeds — release sooner.', 'warn');
      }
      return;
    }
    pendingExtras = [];
    const hs = findHotspot(castTo.x, castTo.y);
    castHotspot = hs;
    const sn = findSnag(castTo.x, castTo.y);
    if (sn) {
      mode = 'tangle';
      bobber = { x: castTo.x, y: castTo.y, dip: 4 };
      tangle = { snag: sn, t: 0.95, hits: 0, need: modLevel('line') >= 2 ? 1 : 2 };
      ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.8, maxR: 38 });
      spawnSplash(bobber.x, bobber.y, 5, 0xdff6ff, 0.45);
      Sound.play('plop');
      toast('Snagged! Tap or press SPACE to free the line.', 'warn');
      return;
    }
    // Deep casts can haul up a small school when a trawl triggers.
    if (zoneFromPower(castPower) === 'deep' && !currentSpot().ice &&
      (forceTrawl || (unlocked('trawl') && Math.random() < 0.14 + modLevel('line') * 0.03))) {
      const pool = (SPECIES_BY_REALM[state.realm] || []).filter(sp => sp.tier <= 2);
      const extraN = 1 + (Math.random() < 0.35 ? 1 : 0);
      for (let i = 0; i < extraN && pool.length; i++) pendingExtras.push(pool[Math.floor(Math.random() * pool.length)]);
      if (pendingExtras.length) toast('A school is circling — this deep cast may bring up extra fish!', 'cyan');
    }
    forceTrawl = false;
    beginWait({ hotspot: hs });
  }

  function beginWait(opts) {
    opts = opts || {};
    const wx = currentWeather(), spot = currentSpot(), tod = todInfo();
    const hs = opts.hotspot || castHotspot || null;
    castHotspot = null;
    mode = 'wait';
    waitHotspot = hs;
    lureHeat = 0;
    bobber = { x: castTo.x, y: castTo.y, dip: 0 };
    pending = pickFish(state.realm, zoneFromPower(castPower), state.bait, { hotspot: !!hs });
    if (forceDoubleBite) { pendingDouble = true; forceDoubleBite = false; }
    else pendingDouble = Math.random() < DOUBLE_BITE_CHANCE[pending.tier];
    biteStage = 0;
    const lvlFactor = clamp(1 - state.level * 0.006, 0.7, 1);
    const floatMult = 1 - 0.08 * modLevel('float');
    const weatherMult = 1 / Math.max(0.5, wx.biteMod || 1);
    const spotMult = spot.biteMod || 1;
    const todMult = 1 / Math.max(0.5, tod.biteMod || 1);
    const chumMult = (state.buffs && state.buffs.chum > 0) ? 0.65 : 1;
    const hotspotMult = hs ? 0.72 : 1;
    const sk = activeStyleSkill().id;
    const skillMult = sk === 'snap' ? 0.9 : sk === 'drift' ? 1.1 : 1;
    const festMult = currentFestival() ? 0.88 : 1;
    waitT = (2.8 + Math.random() * 3.2) * lvlFactor * floatMult * weatherMult * spotMult * todMult * chumMult * hotspotMult * skillMult * festMult;
    iceT = spot.ice ? 18 : 0;
    if (spot.ice) waitT *= 0.5;
    if (state.settings.fastMode) waitT *= 0.65;
    nibbles = [];
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) nibbles.push(waitT * (0.2 + 0.6 * (i + 1) / (n + 1)));
    nibbles.sort((a, b) => a - b);
    ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.9, maxR: 50 });
    spawnSplash(bobber.x, bobber.y, 8, 0xdff6ff, 0.6);
    Sound.play('splash');
    state.stats.casts++;
    if (state.buffs) {
      if (state.buffs.chum > 0) state.buffs.chum--;
      if (state.buffs.lure > 0) state.buffs.lure--;
    }
    if (unlocked('lure')) spawnLureShadows(pending);
    if (spot.ice) toast('Ice hole cut — bites come fast, but the hole freezes over in 18s!', 'cyan');
    if (hs) { toast('Feeding ring! Something is circling here…', 'cyan'); Sound.play('nibble'); }
    save(); updateHud();
    advanceTutorial(0);
  }

  function clearLureShadows() {
    for (const sh of lureShadows) {
      try {
        if (sh.spr.parent) sh.spr.parent.removeChild(sh.spr);
        sh.spr.destroy({ texture: false, textureSource: false });
      } catch (e) { /* ignore */ }
    }
    lureShadows = [];
  }
  function spawnLureShadows(target) {
    clearLureShadows();
    if (!target || !bobber || !ambLayer) return;
    const list = SPECIES_BY_REALM[state.realm] || [];
    const picks = [target];
    const decoys = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < decoys; i++) {
      const sp = list[Math.floor(Math.random() * list.length)];
      if (sp && sp !== target && !picks.includes(sp)) picks.push(sp);
    }
    for (let i = 0; i < picks.length; i++) {
      const sp = picks[i];
      const isTarget = sp === target;
      const spr = new PIXI.Sprite(Art.getSilhouetteTexture(sp));
      spr.anchor.set(0.5);
      const baseSc = L.portrait ? 0.17 : 0.23;
      const sc = baseSc + sp.tier * 0.055 + (L.portrait ? 0.02 : 0.04);
      const dir = i % 2 ? 1 : -1;
      spr.scale.set(sc * dir, sc);
      spr.alpha = isTarget ? 0.55 : 0.3;
      const x = bobber.x + (isTarget ? -92 - Math.random() * 28 : (Math.random() - 0.5) * 170);
      const y = bobber.y + (isTarget ? -4 : (Math.random() - 0.5) * 52) + 22;
      spr.position.set(x, y);
      ambLayer.addChild(spr);
      lureShadows.push({ spr, sp, x, y, phase: Math.random() * 6.28, target: isTarget, sc, dir });
    }
  }
  function twitchLure() {
    if (!unlocked('lure') || mode !== 'wait' || !bobber) return;
    lureHeat = clamp(lureHeat + 0.24, 0, 1);
    waitT = Math.max(0.18, waitT - 0.28);
    bobber.dip = 6;
    ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.7, maxR: 32 });
    spawnSplash(bobber.x, bobber.y, 2, 0xdff6ff, 0.35);
    Sound.play('nibble');
    for (const sh of lureShadows) {
      sh.x += ((bobber.x + (sh.target ? -20 : 20)) - sh.x) * 0.16;
      sh.y += ((bobber.y + 20) - sh.y) * 0.1;
    }
  }

  function freeTangle() {
    if (mode !== 'tangle' || !tangle) return;
    tangle.hits++;
    Sound.play('reel');
    if (bobber) {
      ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.6, maxR: 30 });
      spawnSplash(bobber.x, bobber.y, 2, 0xdff6ff, 0.35);
    }
    if (tangle.hits >= tangle.need) finishTangle();
  }
  function finishTangle() {
    if (mode !== 'tangle' || !tangle) return;
    tangle = null;
    beginWait({ hotspot: castHotspot });
  }

  function startBite() {
    if (!pending) { mode = 'after'; afterT = 0.5; return; }
    // Working the lure draws in better fish: with enough twitch heat, re-roll the bite.
    if (unlocked('lure') && lureHeat >= 0.5) {
      const sp2 = pickFish(state.realm, zoneFromPower(castPower), state.bait, { hotspot: !!waitHotspot, lure: lureHeat });
      if (sp2) {
        if (sp2 !== pending) pendingDouble = Math.random() < DOUBLE_BITE_CHANCE[sp2.tier];
        pending = sp2;
      }
    }
    clearLureShadows();
    iceT = 0;
    mode = 'bite';
    biteStage = 1;
    const sk = activeStyleSkill().id;
    const skillWindow = sk === 'snap' ? 1.15 : sk === 'steady' ? 0.9 : 1;
    biteMax = clamp((1.2 - state.level * 0.022 - pending.tier * 0.055) * (1 + 0.12 * modLevel('hook')) * skillWindow, 0.55, 1.25);
    if (pendingDouble) biteMax = Math.max(biteMax, 0.72);
    biteT = biteMax;
    if (bobber) { bobber.dip = 13; ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.9, maxR: 64 }); spawnSplash(bobber.x, bobber.y, 6, 0xdff6ff, 0.5); }
    Sound.play('bite');
  }

  function hookBite() {
    if (mode !== 'bite' || !pending) return;
    // Double bite: the first strike doesn't hook the fish — it strikes again, faster.
    if (pendingDouble && biteStage === 1) {
      biteStage = 2;
      biteMax = Math.max(0.45, biteMax * 0.78);
      biteT = biteMax;
      if (bobber) {
        bobber.dip = 17;
        ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.9, maxR: 74 });
        spawnSplash(bobber.x, bobber.y, 8, 0xdff6ff, 0.65);
      }
      Sound.play('bite');
      return;
    }
    const sp = pending;
    startFight(sp);
  }

  function missBite() {
    mode = 'after'; afterT = 0.7;
    state.stats.missed++;
    clearLureShadows(); iceT = 0; waitHotspot = null; pendingExtras = [];
    Sound.play('lose');
    toast('It slipped off the hook…', 'warn');
    if (bobber) { ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.9, maxR: 44 }); }
    bobber = null; pending = null; pendingDouble = false; biteStage = 0;
  }

  /* ------------------------------------------------------------
     FIGHT
     ------------------------------------------------------------ */
  function startFight(sp) {
    mode = 'fight'; fightTime = 0; fightBubbleT = 0.1;
    clearLureShadows(); iceT = 0; waitHotspot = null;
    const d = difficultyOf(sp);
    if (state.buffs && state.buffs.calm > 0) { state.buffs.calm--; save(); updateHud(); }
    advanceTutorial(1);
    mini = Minigames.create(styleForFight(sp), { d: d, tier: sp.tier, sp: sp });
    buildFightPanel(sp);
    hooked = sp;
    // hooked fish sprite
    if (hookedSprite) { try { fxLayer.removeChild(hookedSprite); hookedSprite.destroy({ texture: false, textureSource: false }); } catch (e) { } hookedSprite = null; }
    hookedSprite = new PIXI.Sprite(Art.getFishTexture(sp));
    hookedSprite.anchor.set(0.5);
    hookedBaseW = clamp(104 + sp.tier * 30, 104, 224);
    const baseS = hookedBaseW / 360;
    hookedSprite.scale.set(-baseS, baseS);
    hookedSprite.position.set(bobber.x, hookedAnchorY(bobber.y));
    fxLayer.addChild(hookedSprite);
    hudEl.classList.add('fighting');
    Sound.play('hook');
  }
  function buildFightPanel(sp) {
    fightLayer.removeChildren();
    const c = new PIXI.Container();
    const pg = new PIXI.Graphics();
    c.addChild(pg);
    panelPg = pg;
    const played = styleForFight(sp);
    const styleName = (STYLES[played] ? STYLES[played].name : 'Snap Strike').toUpperCase() + (played !== sp.style ? ' · BASICS' : '');
    const t1 = new PIXI.Text({ text: styleName, style: { fontFamily: FONT, fontSize: 17, fill: '#7fe8ff', fontWeight: 'bold', letterSpacing: 2 } });
    t1.position.set(L.box.x + 26, L.box.y + 24); t1.anchor.set(0, 0.5);
    const tier = TIERS[sp.tier];
    const t2 = new PIXI.Text({ text: sp.name + '  •  ' + tier.name.toUpperCase(), style: { fontFamily: FONT, fontSize: 15, fill: tier.color, fontWeight: 'bold', letterSpacing: 1 } });
    t2.anchor.set(1, 0.5); t2.position.set(L.box.x + L.box.w - 26, L.box.y + 24);
    c.addChild(t1); c.addChild(t2);
    mini.view.position.set(L.inner.x, L.inner.y);
    c.addChild(mini.view);
    fightLayer.addChild(c);
  }

  function drawPanelFrame() {
    if (!panelPg || !mini) return;
    const g = panelPg; g.clear();
    const box = L.box, inner = L.inner;
    g.roundRect(box.x, box.y, box.w, box.h, 18).fill({ color: 0x0a1220, alpha: 0.9 });
    g.roundRect(box.x, box.y, box.w, box.h, 18).stroke({ width: 2, color: 0x7fe8ff, alpha: 0.45 });
    g.roundRect(inner.x - 8, inner.y - 6, inner.w + 16, inner.h + 12, 12).fill({ color: 0x060c16, alpha: 0.55 });
    // NOTE: no shared progress bar here anymore — each minigame draws its own
    // progress indicator inside INNER (showing it twice was redundant).
  }

  function cleanupFight() {
    mini = null; panelPg = null;
    fightLayer.removeChildren();
    if (hookedSprite) { try { fxLayer.removeChild(hookedSprite); hookedSprite.destroy({ texture: false, textureSource: false }); } catch (e) { } hookedSprite = null; }
    hooked = null;
    hudEl.classList.remove('fighting');
  }

  function resolveFight() {
    if (!mini || !hooked) return;
    const sp = hooked;
    const win = mini.won;
    const style = sp.style;
    if (win) {
      cleanupFight();
      bobber = null; pending = null;
      advanceTutorial(2);
      const res = computeCatch(sp);
      if (pendingExtras.length) {
        const extras = [];
        for (const ex of pendingExtras) {
          const er = computeCatch(ex);
          state.coins += er.coins;
          state.stats.sold = (state.stats.sold || 0) + 1;
          extras.push(er);
        }
        pendingExtras = [];
        res.extras = extras;
        updateHud();
      }
      const pref = state.settings.resultChoice;
      let autoAct = null;
      if (!res.isNew) {
        if (pref !== 'ask') autoAct = pref;
        else if (state.settings.autoSellCommon && res.sp.tier === 0) autoAct = 'sell';
      }
      if (autoAct) {
        awardCatch(res, autoAct);
        mode = 'after'; afterT = 0.42;
        if (!modalOpen) flushLevelPopup();
      } else {
        mode = 'result';
        showResult(res);
      }
    } else {
      cleanupFight();
      bobber = null; pending = null; pendingExtras = [];
      mode = 'after'; afterT = 0.75;
      state.stats.lost++;
      Sound.play('lose');
      toast(style === 'duel' || sp.tier >= 3 ? 'The legend broke free!' : 'It got away!', 'warn');
      save();
    }
  }

  /* ------------------------------------------------------------
     CATCH RESOLUTION
     ------------------------------------------------------------ */
  function weightedIndex(weights) {
    let total = 0; for (const w of weights) total += w;
    let roll = Math.random() * total;
    for (let i = 0; i < weights.length; i++) { roll -= weights[i]; if (roll <= 0) return i; }
    return weights.length - 1;
  }

  function computeCatch(sp) {
    const r = rod();
    const sizeSpan = sp.smax - sp.smin;
    const expo = Math.max(1.15, 1.85 - r.quality * 0.5);
    const size = sp.smin + sizeSpan * Math.pow(Math.random(), expo);
    const k = D.SHAPE_WEIGHT_K[sp.shape] || 2.2e-5;
    const weight = Math.pow(size, 3) * k * (0.85 + Math.random() * 0.3);

    const qw = [18, 34, 28, 14, 6].map((w, i) => w * Math.pow(1 + r.quality * 0.9, i));
    const qIdx = weightedIndex(qw);
    const vw = [92, 3.2 + r.quality * 2.6, 2.8 + r.quality * 1.8, 1.1 + r.quality * 1.1, (0.4 + r.quality * 0.8) * (1 + Math.min(2, (state.pity.shadow || 0) * 0.01))];
    const vIdx = weightedIndex(vw);
    if (!state.pity) state.pity = { mythic: 0, shadow: 0 };
    state.pity.shadow = vIdx === 4 ? 0 : (state.pity.shadow || 0) + 1;
    state.pity.mythic = sp.tier === 4 ? 0 : (state.pity.mythic || 0) + 1;
    const quality = QUALITIES[qIdx], variant = VARIANTS[vIdx];

    const sizeNorm = (size - sp.smin) / (sizeSpan || 1);
    const coins = Math.max(1, Math.round(sp.value * (0.6 + 0.7 * sizeNorm) * quality.mult * variant.mult * (1 + r.luck * 0.18)));
    const e = state.comp[sp.id] || (state.comp[sp.id] = { count: 0, maxSize: 0, maxWeight: 0, bestQuality: -1, variants: {}, first: false });
    const isNew = !(e.count > 0);
    const newRecord = !isNew && size > e.maxSize;
    const spot = currentSpot(), tod = todInfo(), wx = currentWeather();
    const seasonOn = unlocked('seasons');
    const seasonNow = seasonInfo(), festNow = currentFestival();
    const todPref = speciesTimePref(sp), wxPref = speciesWeatherPref(sp), sPref = speciesSeasonPref(sp);
    const cond = {
      tod: todPref >= 0 && todPref === tod.idx,
      wx: wxPref >= 0 && wxPref === wx.idx,
      season: seasonOn && sPref >= 0 && sPref === seasonNow.idx,
      fest: !!festNow
    };
    let xp = Math.round(sp.xp * (1 + qIdx * 0.12) * (1 + r.luck * 0.35));
    if (isNew) xp += 80;
    let condMult = 1;
    for (const k of ['tod', 'wx', 'season']) if (cond[k]) condMult += COND_XP_BONUS / 100;
    const condPct = Math.round((condMult - 1) * 100);
    if (condMult > 1) xp = Math.round(xp * condMult);
    if (festNow) xp = Math.round(xp * (festNow.xpMod || 1));

    // new species hop straight into the Fish Tank while there is room
    if (isNew) {
      if (!Array.isArray(state.tank)) state.tank = [];
      if (state.tank.length < 6 && !state.tank.includes(sp.id)) state.tank.push(sp.id);
    }

    e.count++;
    if (size > e.maxSize) { e.maxSize = size; e.maxWeight = weight; }
    if (qIdx > e.bestQuality) e.bestQuality = qIdx;
    e.variants[variant.id] = true;

    const baitUsed = state.bait;
    state.stats.catches++;
    addXp(xp);
    const res = {
      sp, size, weight, quality, variant, qIdx, vIdx, coins, xp, isNew, newRecord,
      bait: baitUsed, spotName: spot.name, spotIdx: spot.idx, todName: tod.name, todId: tod.id,
      weatherName: wx.name, weatherId: wx.id, weatherRain: wx.rain || 0,
      seasonName: seasonOn ? seasonNow.name : '', festName: festNow ? festNow.name : '',
      cond: cond, condPct: condPct,
      when: Date.now()
    };

    // fishing log (kept in the Journal)
    state.log.unshift({ spId: sp.id, size, weight, qIdx, vIdx, coins, realm: sp.realm, spot: spot.name, tod: tod.name, weather: wx.name, when: res.when });
    if (state.log.length > 30) state.log.length = 30;

    // realm completion milestone (auto-rewarded once)
    const realmList = SPECIES_BY_REALM[sp.realm] || [];
    if (realmList.length && realmList.every(x => compHas(x.id)) && !state.milestones[sp.realm]) {
      state.milestones[sp.realm] = true;
      state.coins += 750;
      addXp(500);
      toast(`Realm complete — ${REALM_BY_ID[sp.realm].name}! +750 coins, +500 XP`, 'gold');
      Sound.play('unlock');
    }
    // endgame celebration
    if (caughtCount() >= SPECIES.length && !state.completed) {
      state.completed = true;
      pendingEndgame = true;
    }

    trackQuestCatch(res);
    trackOrderCatch(res);
    if (derbyRun) {
      derbyRun.fish++;
      derbyRun.score += Math.max(10, Math.round(size * 1.5 + sp.tier * 120 + qIdx * 25 + vIdx * 40));
    }
    checkAchievements(res);
    save();
    updateHud();
    return res;
  }

  function masteryNeed(level) { return 500 + level * 280; }
  function nextUnlockItem() {
    const items = [];
    for (const u of UNLOCK_DEFS) if (u.show !== false) items.push({ level: u.level, text: u.name });
    for (const r of REALMS) if (r.level > 1) items.push({ level: r.level, text: r.name });
    for (const k in STYLES) if (STYLES[k].level > 1) items.push({ level: STYLES[k].level, text: STYLES[k].name + ' technique' });
    for (const r of RODS) if (r.cost > 0 && r.level > 1) items.push({ level: r.level, text: r.name });
    items.sort((a, b) => a.level - b.level);
    return items.find(it => it.level > state.level) || null;
  }
  function styleForFight(sp) {
    const st = STYLES[sp.style];
    if (st && state.level >= st.level) return sp.style;
    // Locked specialty styles fall back to the two baseline techniques, so fish
    // remain catchable in early waters without spoiling later style unlocks.
    return (sp.style === 'tap' || sp.style === 'bar' || sp.style === 'aim') ? 'tap' : 'mash';
  }

  function addXp(amount) {
    const fromLv = state.level;
    state.xp += amount;
    while (state.level < MAX_LEVEL && state.xp >= xpNeed(state.level)) {
      state.xp -= xpNeed(state.level);
      state.level++;
    }
    if (state.level > fromLv) onLevelUp(fromLv, state.level);
    if (state.level >= MAX_LEVEL && state.xp > 0) {
      state.masteryXp += state.xp;
      state.xp = 0;
      let mUp = false;
      while (state.masteryXp >= masteryNeed(state.masteryLevel)) {
        state.masteryXp -= masteryNeed(state.masteryLevel);
        state.masteryLevel++;
        mUp = true;
      }
      if (mUp) {
        Sound.play('levelup');
        toast(`Mastery Rank ${state.masteryLevel}!`, 'gold');
      }
    }
  }

  function styleWhere(k) {
    if (k === 'duel') return 'Fought by Legendary and Mythic fish — their bouts become multi-round duels.';
    const seen = [];
    for (const sp of SPECIES) {
      if (sp.style !== k) continue;
      const r = REALM_BY_ID[sp.realm];
      if (r && seen.indexOf(r) === -1) seen.push(r);
    }
    seen.sort((a, b) => a.index - b.index);
    const names = seen.map(r => r.name);
    const shown = names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
    return `Fought by fish in ${shown} — the Compendium shows which species use it.`;
  }
  function buildLevelItems(lv, dry) {
    const items = [];
    for (const u of UNLOCK_DEFS) if (u.level === lv) {
      items.push({ kind: u.show === false ? 'tab' : 'unlock', text: u.name, desc: u.desc || '', where: u.where || '' });
    }
    for (const k in STYLES) if (STYLES[k].level === lv) {
      const st = STYLES[k];
      items.push({ kind: 'style', text: `New technique: ${st.name}`, desc: st.blurb || '', where: styleWhere(k) });
    }
    for (const r of RODS) if (r.level === lv && r.cost > 0) {
      items.push({
        kind: 'rod', text: `New rod in Tackle: ${r.name}`, desc: r.desc || '',
        where: `Buy it in the Tackle Shop for ${fmt(r.cost)} coins · Fight ease +${Math.round(r.ease * 100)}% · Quality +${Math.round(r.quality * 100)}% · Luck +${Math.round(r.luck * 100)}%.`
      });
    }
    for (const r of REALMS) if (r.level === lv) {
      let baitNote = '';
      const primary = r.baits && r.baits[0];
      const bdef = BAITS.find(x => x.id === primary);
      if (bdef) {
        baitNote = bdef.name;
        if (!dry && !state.baits.includes(primary)) { state.baits.push(primary); state.bait = primary; }
      }
      const nSpecies = (SPECIES_BY_REALM[r.id] || []).length;
      items.push({
        kind: 'realm', text: `New realm: ${r.name}`, desc: r.desc || '',
        where: `${nSpecies} species to catch · Travel there from the World Atlas${baitNote ? ' · Starter bait: ' + baitNote : ''}`,
        realmId: r.id, baitName: baitNote
      });
    }
    for (const b of BAITS) {
      if (b.level !== lv) continue;
      if (REALMS.some(r => r.level === lv && r.baits && r.baits[0] === b.id)) continue;
      items.push({
        kind: 'bait', text: `New bait in Tackle: ${b.name}`, desc: b.desc || '',
        where: `Buy it in the Tackle Shop for ${fmt(b.cost)} coins — bait is kept forever once bought.`
      });
    }
    return items;
  }
  function onLevelUp(fromLv, toLv) {
    const items = [];
    let levelCoins = 0;
    for (let lv = fromLv + 1; lv <= toLv; lv++) {
      levelCoins += 25 * lv;
      items.push(...buildLevelItems(lv, false));
    }
    if (levelCoins > 0) state.coins += levelCoins;
    if (!pendingLevelPopup) pendingLevelPopup = { fromLv: fromLv, toLv: toLv, items: [], coins: 0 };
    else pendingLevelPopup.toLv = toLv;
    pendingLevelPopup.items.push(...items);
    pendingLevelPopup.coins = (pendingLevelPopup.coins || 0) + levelCoins;
    applyUnlocks();
    if (viewBuilt && fromLv < 3 && toLv >= 3) rebuildAmbient();
    if (!levelPopupHold && !modalOpen && !transition && mode !== 'fight' && mode !== 'result') flushLevelPopup();
  }
  function levelUpHtml(p) {
    const levelText = p.fromLv + 1 === p.toLv ? `Lv ${p.toLv}` : `Lv ${p.fromLv + 1}–${p.toLv}`;
    const sym = { unlock: '✦', realm: '◎', style: '⚔', rod: '♜', bait: '◈', tab: '▤' };
    const list = p.items.length
      ? p.items.map(it => {
        let extra = '';
        if (it.desc) extra += `<span class="lu-desc">${it.desc}</span>`;
        if (it.where) extra += `<span class="lu-where"><b>Where:</b> ${it.where}</span>`;
        if (it.kind === 'realm' && it.realmId && state.level >= REALM_BY_ID[it.realmId].level) {
          extra += `<button class="btn-mini accent lu-travel" data-travel-popup="${it.realmId}">Travel now</button>`;
        }
        return `<div class="lu-item lu-${it.kind}"><i>${sym[it.kind] || '✦'}</i><span class="lu-body"><b class="lu-name">${it.text}</b>${extra}</span></div>`;
      }).join('')
      : `<div class="lu-empty">The water feels a little more familiar now.</div>`;
    return `<div class="modal-head"><h2>Level Up!</h2><div class="head-note">Lv ${p.fromLv} → ${p.toLv}</div><button class="xbtn" data-close>✕</button></div>
      <div class="levelup-pop">
        <div class="lu-badge">${p.toLv}</div>
        <div class="lu-title">Angler ${levelText}</div>
        ${p.coins ? `<div class="lu-reward">Level reward: <b>+${fmt(p.coins)} coins</b></div>` : ''}
        <div class="lu-sub">You unlocked:</div>
        <div class="lu-list">${list}</div>
        <button class="primary" data-close id="levelupContinue">Continue fishing</button>
      </div>`;
  }
  function flushLevelPopup() {
    if (!pendingLevelPopup || levelPopupHold || modalOpen || transition || mode === 'fight' || mode === 'result') return;
    const p = pendingLevelPopup;
    pendingLevelPopup = null;
    Sound.play('levelup');
    openModal('levelup', levelUpHtml(p));
    sheet.querySelectorAll('[data-travel-popup]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.travelPopup;
        closeModal();
        ensureAudio();
        travel(id);
      });
    });
  }

  /* ------------------------------------------------------------
     DAILY GOALS / ACHIEVEMENTS / TUTORIAL / CATCH REWARDS
     ------------------------------------------------------------ */
  function rewardScale() { return 1 + Math.max(0, state.level - 1) * 0.05; }
  function ensureQuests(force) {
    const today = todayKey();
    const goalCount = state.level < 5 ? 2 : 3;
    if (!force && state.questDate === today && Array.isArray(state.quests) && state.quests.length >= goalCount) return;
    state.questDate = today;
    const rnd = Art.mulberry32(Art.hashStr('quests-' + today));
    const picked = [];
    const used = {};
    const add = (kind, target, extra, text, rc, rx) => {
      const key = kind + ':' + ((extra && extra.key) || '');
      if (used[key]) return;
      used[key] = true;
      const sc = rewardScale();
      picked.push(Object.assign({ id: 'q' + picked.length + '-' + kind, kind, target, progress: 0, done: false, claimed: false, rewardCoins: Math.round(rc * sc), rewardXp: Math.round(rx * sc), text }, extra || {}));
    };
    const depthIds = ['shallow', 'mid', 'deep'];
    const depthNames = { shallow: 'Shallows', mid: 'Midwater', deep: 'Deep' };
    const unlockedRealms = REALMS.filter(r => r.level <= state.level);
    const templates = [
      () => { const n = 3 + Math.floor(rnd() * 4); add('any', n, null, `Land ${n} fish`, 80 + n * 15, 60 + n * 10); },
      () => {
        const tier = [1, 2, 3][Math.floor(rnd() * 3)];
        const n = tier === 1 ? 2 : 1;
        add('tier', n, { tier: tier, key: 't' + tier }, `Catch ${n} ${TIERS[tier].name}${tier > 1 ? ' or better' : ''} fish`, 140 * tier, 90 * tier);
      },
      () => {
        const rx = unlockedRealms[Math.floor(rnd() * unlockedRealms.length)] || REALMS[0];
        add('realm', 2, { realm: rx.id, key: rx.id }, `Catch 2 fish in ${rx.name}`, 140, 90);
      },
      () => { const d = depthIds[Math.floor(rnd() * 3)]; add('depth', 2, { depth: d, key: d }, `Catch 2 fish from the ${depthNames[d]}`, 120, 80); },
      () => add('quality', 2, { minQ: 2, key: 'q2' }, 'Catch 2 Fine or better fish', 150, 90),
      () => add('new', 1, { key: 'new' }, 'Discover a brand-new species', 220, 140),
      () => { const b = state.baits[Math.floor(rnd() * state.baits.length)]; const bn = (BAITS.find(x => x.id === b) || {}).name || b; add('bait', 2, { bait: b, key: b }, `Catch 2 fish on ${bn}`, 130, 80); },
      () => { const ph = TOD_PHASES[Math.floor(rnd() * 4)]; add('tod', 2, { tod: ph.id, key: ph.id }, `Catch 2 fish during ${ph.name.toLowerCase()}`, 140, 90); },
      ...(unlocked('spots') ? [() => add('spot', 2, { spotIdx: 1, key: 'wild' }, 'Catch 2 fish at a wilder spot', 160, 100)] : []),
      () => add('variant', 1, { key: 'variant' }, 'Catch an unusual variant (Iridescent or rarer)', 200, 130)
    ];
    const order = templates.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = order[i]; order[i] = order[j]; order[j] = t;
    }
    for (const i of order) { if (picked.length >= goalCount) break; templates[i](); }
    state.quests = picked.slice(0, goalCount);
    save();
  }

  function trackQuestCatch(res) {
    ensureQuests();
    let changed = false;
    for (const q of state.quests) {
      if (q.claimed || q.done) continue;
      let ok = false;
      switch (q.kind) {
        case 'any': ok = true; break;
        case 'tier': ok = res.sp.tier >= q.tier; break;
        case 'realm': ok = res.sp.realm === q.realm; break;
        case 'depth': ok = res.sp.depth === q.depth; break;
        case 'quality': ok = res.qIdx >= q.minQ; break;
        case 'new': ok = !!res.isNew; break;
        case 'bait': ok = res.bait === q.bait; break;
        case 'tod': ok = res.todId === q.tod; break;
        case 'spot': ok = res.spotIdx === q.spotIdx; break;
        case 'variant': ok = res.vIdx >= 1; break;
      }
      if (!ok) continue;
      q.progress = Math.min(q.target, (q.progress || 0) + 1);
      changed = true;
      if (q.progress >= q.target && !q.done) {
        q.done = true;
        toast(`Goal complete: ${q.text} — claim it in the Journal.`, 'gold');
        Sound.play('unlock');
      }
    }
    if (changed) save();
  }

  function checkAchievements() {
    const newly = [];
    const unlock = (id) => {
      if (state.ach[id]) return;
      state.ach[id] = true;
      const def = ACHIEVEMENTS.find(a => a.id === id);
      if (def) newly.push(def);
    };
    if (state.stats.catches >= 1) unlock('first_catch');
    if (state.stats.catches >= 10) unlock('ten_catches');
    if (state.stats.catches >= 50) unlock('fifty_catches');
    if (SPECIES.some(sp => sp.tier >= 2 && compHas(sp.id))) unlock('first_rare');
    if (SPECIES.some(sp => sp.tier >= 3 && compHas(sp.id))) unlock('first_legendary');
    if (SPECIES.some(sp => sp.tier >= 4 && compHas(sp.id))) unlock('first_mythic');
    if (Object.keys(state.milestones).length >= 1) unlock('realm_master');
    if (tankList().length >= 6) unlock('tank_full');
    if (state.postcards.length >= 1) unlock('postcard');
    if (state.coins >= 10000) unlock('rich');
    if (state.stats.catches >= 100) unlock('line_legend');
    if (caughtCount() >= Math.ceil(SPECIES.length / 2)) unlock('half_atlas');
    if (REALMS.every(r => (SPECIES_BY_REALM[r.id] || []).some(sp => sp.tier === 4 && compHas(sp.id)))) unlock('mythwright');
    if (state.derby && state.derby.bestScore >= 500) unlock('derby_champ');
    if (caughtCount() >= SPECIES.length) unlock('atlas_complete');
    // event-based achievements check the most recent catch log entry (also covers
    // achievements unlocked after the result is closed)
    const last = state.log && state.log[0];
    if (last) {
      if (last.tod === 'Night') unlock('night_angler');
      if (/storm|rain|snow|gale|mizzle/i.test(last.weather || '')) unlock('storm_chaser');
      if (last.qIdx >= 4) unlock('flawless');
      if (last.vIdx === 2) unlock('golden');
      if (last.vIdx === 4) unlock('shadow');
      if (last.size >= 150) unlock('big_one');
    }
    if (newly.length) {
      let delay = 0;
      for (const a of newly) {
        setTimeout(() => toast(`Achievement: ${a.name} — ${a.desc}`, 'gold'), delay);
        delay += 450;
      }
      Sound.play('unlock');
      save();
    }
  }

  function awardCatch(res, action) {
    if (!res) return;
    let act = action;
    if (act === 'keep' && state.creel.length >= CREEL_CAP) {
      toast('Your Creel is full — sold automatically.', 'warn');
      act = 'sell';
    }
    if (act === 'keep') {
      state.creel.push({ spId: res.sp.id, size: res.size, weight: res.weight, qIdx: res.qIdx, vIdx: res.vIdx, coins: res.coins });
      state.stats.kept = (state.stats.kept || 0) + 1;
      Sound.play('plop');
      toast(`${res.sp.name} stored in your Creel — sell it from the Journal.`, 'cyan');
    } else if (act === 'release') {
      const bonus = Math.max(10, Math.round(res.xp * 0.35));
      addXp(bonus);
      state.stats.released = (state.stats.released || 0) + 1;
      Sound.play('plop');
      toast(`Released ${res.sp.name} back — +${fmt(bonus)} bonus XP`, 'cyan');
    } else {
      state.coins += res.coins;
      state.stats.sold = (state.stats.sold || 0) + 1;
      Sound.play('coin');
      toast(`Sold ${res.sp.name} for ${fmt(res.coins)} coins`, 'gold');
    }
    checkAchievements();
    save(); updateHud();
  }

  function finishResultChoice(act) {
    const res = pendingResult;
    pendingResult = null;
    if (res) awardCatch(res, act);
    closeModal();
  }

  const TUTORIAL_STEPS = [
    'Cast your first line — hold on the water (or SPACE), then release in the sweet spot.',
    'Wait for the bite — when the ! appears, tap / click (or SPACE) to set the hook.',
    'Win the fight to land your first fish. Sell it, keep it in your Creel, or release it for bonus XP.'
  ];
  function advanceTutorial(step) {
    if (state.tutorial !== step) return;
    state.tutorial = step + 1;
    if (state.tutorial >= TUTORIAL_STEPS.length) {
      state.tutorial = 99;
      toast('First steps complete — tight lines!', 'cyan');
      Sound.play('unlock');
    }
    updateTutorialUI();
    save();
  }
  function updateTutorialUI() {
    if (!tutorialCardEl) return;
    const show = state.tutorial < TUTORIAL_STEPS.length && !modalOpen;
    tutorialCardEl.classList.toggle('hidden', !show);
    if (show) {
      tutorialStepEl.textContent = (state.tutorial + 1) + ' / ' + TUTORIAL_STEPS.length;
      tutorialTextEl.textContent = TUTORIAL_STEPS[state.tutorial];
    }
  }
  function skipTutorial() {
    state.tutorial = 99;
    updateTutorialUI();
    save();
  }

  function showEndgame() {
    if (mode === 'fight') return;
    const fav = state.favourite ? SPECIES_BY_ID[state.favourite] : null;
    const html = `<div class="endgame">
      <div class="eg-kicker">ANGLER'S ATLAS COMPLETE</div>
      <h2>Every Fish Finds Its Way Home</h2>
      <p class="eg-lore">All ${SPECIES.length} species across ${REALMS.length} realms are painted into your compendium. The water is quiet. The lanterns are lit. You can keep fishing forever — the world is yours now.</p>
      <div class="eg-stats">
        <div><span>Casts</span><b>${fmt(state.stats.casts)}</b></div>
        <div><span>Catches</span><b>${fmt(state.stats.catches)}</b></div>
        <div><span>Species</span><b>${caughtCount()} / ${SPECIES.length}</b></div>
        <div><span>Last Realm</span><b>${realm.name}</b></div>
      </div>
      <p class="eg-foot">Favourite catch: ${fav ? fav.name : 'still deciding'}. The Fish Tank, postcards, daily goals and journals stay open any time.</p>
      <button class="primary" id="endgameContinue">Keep Fishing</button>
    </div>`;
    openModal('endgame', html);
    const b = document.getElementById('endgameContinue');
    if (b) b.onclick = () => { Sound.play('click'); closeModal(); };
    Sound.play('rare');
  }

  /* ------------------------------------------------------------
     RESULT MODAL + POSTCARDS
     ------------------------------------------------------------ */
  function wrapLines(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/);
    const lines = []; let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (!cur || ctx.measureText(test).width <= maxW) cur = test;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function buildPostcard(res) {
    const sp = res.sp, tier = TIERS[sp.tier], qual = res.quality, varnt = res.variant;
    const realmR = REALM_BY_ID[sp.realm] || realm;
    const c = Art.makeCanvas(900, 600), g = c.getContext('2d');
    Art.drawBackgroundInto(g, realmR, 0, 0, 900, 600);
    // soft dark bands so the lettering stays readable over any painted scene
    let gr = g.createLinearGradient(0, 0, 0, 80);
    gr.addColorStop(0, 'rgba(4,9,18,0.62)'); gr.addColorStop(1, 'rgba(4,9,18,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 900, 80);
    gr = g.createLinearGradient(0, 235, 0, 600);
    gr.addColorStop(0, 'rgba(4,9,18,0)'); gr.addColorStop(0.42, 'rgba(4,9,18,0.68)'); gr.addColorStop(1, 'rgba(4,9,18,0.94)');
    g.fillStyle = gr; g.fillRect(0, 235, 900, 365);
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.strokeRect(12, 12, 876, 576);
    // catch portrait
    const fw = 520, fh = fw * 200 / 360;
    g.save();
    g.shadowColor = tier.color; g.shadowBlur = 30;
    Art.drawFishInto(g, sp, (900 - fw) / 2, 64, fw, fh);
    g.restore();
    // header stamp
    g.textAlign = 'left'; g.font = '800 14px "Trebuchet MS", sans-serif'; g.fillStyle = 'rgba(234,246,255,0.9)';
    g.fillText("ANGLER'S ATLAS", 34, 46);
    g.textAlign = 'right'; g.font = '700 13px "Trebuchet MS", sans-serif'; g.fillStyle = tier.color;
    g.fillText(realmR.name.toUpperCase(), 866, 46);
    // title + stats
    g.textAlign = 'center';
    g.save(); g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 12;
    g.font = '800 42px "Trebuchet MS", sans-serif'; g.fillStyle = tier.color;
    g.fillText(sp.name, 450, 418);
    g.restore();
    g.font = '700 14.5px "Trebuchet MS", sans-serif'; g.fillStyle = '#d6e6f4';
    g.fillText(`${tier.name}  ·  ${realmR.name}${varnt.id !== 'normal' ? '  ·  ' + varnt.name : ''}`, 450, 448);
    g.font = '700 14.5px "Trebuchet MS", sans-serif'; g.fillStyle = '#ffd166';
    g.fillText(`${fmtSize(res.size)}  ·  ${fmtWeight(res.weight)}  ·  ${qual.name} quality`, 450, 474);
    g.font = 'italic 15px "Trebuchet MS", sans-serif'; g.fillStyle = '#c3d6e8';
    const loreLines = wrapLines(g, sp.desc, 760).slice(0, 2);
    loreLines.forEach((ln, i) => {
      if (i === 1 && wrapLines(g, sp.desc, 760).length > 2) ln = ln.replace(/\s+\S*$/, '…');
      g.fillText(ln, 450, 506 + i * 21);
    });
    g.font = '700 10.5px "Trebuchet MS", sans-serif'; g.fillStyle = 'rgba(159,184,207,0.75)';
    g.fillText('CAUGHT IN THE WILD  ·  ANGLER\'S ATLAS', 450, 572);
    return c;
  }

  function savePostcard(res) {
    try {
      const c = buildPostcard(res);
      const a = document.createElement('a');
      a.download = 'anglers-atlas-' + res.sp.id + '.png';
      a.href = c.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
      if (!Array.isArray(state.postcards)) state.postcards = [];
      state.postcards.unshift({ spId: res.sp.id, size: res.size, weight: res.weight, qIdx: res.qIdx, vIdx: res.vIdx, coins: res.coins, when: Date.now() });
      if (state.postcards.length > 12) state.postcards.length = 12;
      checkAchievements();
      save(); updateHud();
      toast('Postcard saved — added to your Journal album!', 'cyan');
      Sound.play('click');
    } catch (e) {
      toast('Could not save postcard.', 'warn');
    }
  }

  function showResult(res) {
    const sp = res.sp, tier = TIERS[sp.tier], qual = res.quality, varnt = res.variant;
    const showCreel = unlocked('creel'), showPostcard = unlocked('postcards');
    const badges = [];
    if (res.isNew) badges.push('<span class="badge new">NEW SPECIES</span>');
    if (res.newRecord) badges.push('<span class="badge rec">NEW RECORD</span>');
    if (varnt.id !== 'normal') badges.push(`<span class="badge var" style="color:${varnt.color};border-color:${varnt.color}66">${varnt.name.toUpperCase()}</span>`);
    const cnd = res.cond || {};
    const condChips = [];
    if (cnd.tod) condChips.push(`<span class="cond-chip">${res.todName} — best time +${COND_XP_BONUS}% XP</span>`);
    if (cnd.wx) condChips.push(`<span class="cond-chip">${res.weatherName} — best weather +${COND_XP_BONUS}% XP</span>`);
    if (cnd.season) condChips.push(`<span class="cond-chip">${res.seasonName} — best season +${COND_XP_BONUS}% XP</span>`);
    if (cnd.fest) condChips.push(`<span class="cond-chip fest">✦ ${res.festName || 'Festival tide'}</span>`);
    const condNow = `${res.todName} · ${res.weatherName}${res.seasonName ? ' · ' + res.seasonName : ''}`;
    const condHtml = `<div class="result-cond"><span class="cond-now">${condNow}</span>${condChips.length ? condChips.join('') : '<span class="cond-hint">No favourite-condition bonus on this catch</span>'}</div>`;
    const html = `<div class="result">
      <div class="badges">${badges.join('')}</div>
      <h2 style="color:${tier.color}">${sp.name}</h2>
      <div class="result-sub">${tier.name} &nbsp;•&nbsp; ${REALM_BY_ID[sp.realm].name}</div>
      <div class="result-art"><canvas id="resultCanvas" width="420" height="233"></canvas></div>
      <div class="stat-grid">
        <div><span>Length</span><b>${fmtSize(res.size)}</b></div>
        <div><span>Weight</span><b>${fmtWeight(res.weight)}</b></div>
        <div><span>Quality</span><b style="color:${qual.color}">${qual.name}</b></div>
        <div><span>Value</span><b class="gold">+${fmt(res.coins)} coins</b></div>
        <div><span>XP</span><b class="cyan">+${fmt(res.xp)} XP</b></div>
        <div><span>Technique</span><b>${STYLES[styleForFight(sp)].name}${styleForFight(sp) !== sp.style ? ' (basics)' : ''}</b></div>
      </div>
      ${condHtml}
      <p class="lore">${sp.desc}</p>
      ${res.extras && res.extras.length ? `<div class="trawl-bonus">⚓ Trawl bonus: ${res.extras.map(e => `${e.sp.name} (${fmt(e.coins)} c)`).join(' · ')}</div>` : ''}
      <div class="result-actions">
        ${showCreel ? `<button class="secondary" id="resultRelease" title="Release it back for bonus XP">Release</button>
        <button class="secondary" id="resultKeep" title="Keep it in your Creel to sell later">Keep</button>` : ''}
        <button class="primary" id="resultContinue">Sell +${fmt(res.coins)} c</button>
      </div>
      ${(showPostcard || showCreel) ? `<div class="result-subactions">
        ${showPostcard ? `<button class="link-btn" id="resultPostcard">Save Postcard</button>` : '<span></span>'}
        <label class="remember-choice"><input type="checkbox" id="rememberChoice" ${state.settings.resultChoice !== 'ask' ? 'checked' : ''}> Remember choice</label>
        ${showCreel ? `<span class="release-note">Release grants +${fmt(Math.max(10, Math.round(res.xp * 0.35)))} bonus XP</span>` : ''}
      </div>` : ''}
    </div>`;
    pendingResult = res;
    openModal('result', html, true);
    const cv = document.getElementById('resultCanvas');
    if (cv) Art.drawFishInto(cv.getContext('2d'), sp, 0, 0, cv.width, cv.height);
    const pickChoice = (act) => {
      const rem = document.getElementById('rememberChoice');
      if (rem && rem.checked) { state.settings.resultChoice = act; save(); }
      finishResultChoice(act);
    };
    const btn = document.getElementById('resultContinue');
    if (btn) btn.onclick = () => { Sound.play('click'); pickChoice('sell'); };
    const keepBtn = document.getElementById('resultKeep');
    if (keepBtn) keepBtn.onclick = () => { Sound.play('click'); pickChoice('keep'); };
    const releaseBtn = document.getElementById('resultRelease');
    if (releaseBtn) releaseBtn.onclick = () => { Sound.play('click'); pickChoice('release'); };
    const postcardBtn = document.getElementById('resultPostcard');
    if (postcardBtn) postcardBtn.onclick = () => savePostcard(res);
    if (sp.tier >= 3) Sound.play('rare');
  }

  /* ------------------------------------------------------------
     MODAL SYSTEM
     ------------------------------------------------------------ */
  function openModal(id, html, locked) {
    if (transition) return;
    if (mode === 'fight' && id !== 'result' && id !== 'help') return;
    stopTankAnim();
    modalOpen = id; modalLocked = !!locked;
    sheet.className = 'sheet sheet-' + id;
    sheet.innerHTML = html;
    sheet.scrollTop = 0;
    modalRoot.classList.remove('hidden');
    updateTutorialUI();
    Sound.play('click');
  }
  function closeModal() {
    if (!modalOpen) return;
    stopTankAnim();
    const wasResult = modalOpen === 'result';
    modalOpen = null; modalLocked = false;
    modalRoot.classList.add('hidden');
    sheet.innerHTML = '';
    if (wasResult && pendingResult) {
      const res = pendingResult;
      pendingResult = null;
      awardCatch(res, 'sell');
    }
    if (mode === 'result') { mode = 'idle'; bobber = null; pending = null; }
    updateHud();
    updateTutorialUI();
    if (pendingEndgame) { pendingEndgame = false; showEndgame(); }
    if (!modalOpen) flushLevelPopup();
  }

  /* ------------------------------------------------------------
     ATLAS
     ------------------------------------------------------------ */
  function openAtlas() {
    if (!unlocked('atlas')) { toast(`The World Atlas unlocks at Lv ${UNLOCK_BY_ID.atlas.level}.`, 'warn'); return; }
    if (!atlasSelected || !REALM_BY_ID[atlasSelected]) atlasSelected = state.realm;
    renderAtlas(true);
  }
  function refreshAtlas() { renderAtlas(false); }
  function atlasHtml() {
    const sel = REALM_BY_ID[atlasSelected] || realm;
    const cards = REALMS.map(r => {
      const totalInRealm = SPECIES_BY_REALM[r.id].length;
      const caught = SPECIES_BY_REALM[r.id].filter(sp => compHas(sp.id)).length;
      const locked = state.level < r.level;
      const here = r.id === state.realm;
      const isSel = r.id === sel.id;
      return `<div class="realm-card ${locked ? 'locked' : ''} ${here ? 'current' : ''} ${isSel ? 'sel' : ''}" data-realm="${r.id}">
        <canvas width="320" height="180" data-bg="${r.id}"></canvas>
        <div class="realm-body">
          <div class="realm-name">${r.name}${here ? ' <em>· here</em>' : ''}</div>
          <div class="realm-tag">${r.tag}</div>
          <div class="realm-meta"><span>Lv ${r.level}+</span><span>${caught}/${totalInRealm} caught</span><span class="${locked ? 'locked-txt' : 'go'}">${locked ? 'LOCKED' : (here ? 'CURRENT' : 'VIEW')}</span></div>
        </div>
      </div>`;
    }).join('');
    const selCaught = SPECIES_BY_REALM[sel.id].filter(sp => compHas(sp.id)).length;
    const selTotal = SPECIES_BY_REALM[sel.id].length;
    const selLocked = state.level < sel.level;
    const selHere = sel.id === state.realm;
    const roster = {};
    SPECIES_BY_REALM[sel.id].forEach(sp => { const tn = TIERS[sp.tier].name; roster[tn] = (roster[tn] || 0) + 1; });
    const rosterHtml = Object.keys(roster).map(k => `<span>${k} ×${roster[k]}</span>`).join('');
    const baitNames = sel.baits.map(id => (BAITS.find(b => b.id === id) || {}).name || id).join(' + ');
    let action;
    if (selLocked) action = `<div class="travel-note locked">LOCKED — reach Lv ${sel.level} to travel here</div>`;
    else if (selHere) action = `<div class="travel-note here">You are here</div>`;
    else action = `<button class="primary travel-btn" data-travel="${sel.id}">Travel to ${sel.name}</button>`;
    const detail = `<div class="realm-detail">
      <canvas class="rd-art" width="348" height="196" data-bg="${sel.id}"></canvas>
      <div class="rd-name">${sel.name}${selHere ? ' <em>· HERE</em>' : ''}</div>
      <div class="rd-tag">${sel.tag} &nbsp;•&nbsp; Lv ${sel.level}+</div>
      <div class="rd-desc">${sel.desc}</div>
      <div class="rd-lore"><b>LORE</b>${sel.lore || ''}</div>
      <div class="rd-meta"><span>${selCaught} / ${selTotal} species caught</span>${rosterHtml}<span>Baits: ${baitNames}</span></div>
      ${action}
    </div>`;
    return `<div class="modal-head"><h2>World Atlas</h2><div class="head-note">${REALMS.length} realms · ${SPECIES.length} species · ${caughtCount()} / ${SPECIES.length} discovered</div><button class="xbtn" data-close>✕</button></div>
      <div class="atlas-layout"><div class="realm-grid">${cards}</div>${detail}</div>`;
  }
  function decorateAtlas() {
    sheet.querySelectorAll('canvas[data-bg]').forEach(cv => {
      Art.drawBackgroundInto(cv.getContext('2d'), REALM_BY_ID[cv.dataset.bg], 0, 0, cv.width, cv.height);
    });
    sheet.querySelectorAll('.realm-card').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.realm;
        if (atlasSelected === id) return;
        atlasSelected = id; Sound.play('click'); refreshAtlas();
      });
    });
    const tb = sheet.querySelector('[data-travel]');
    if (tb) tb.addEventListener('click', () => {
      const id = tb.dataset.travel;
      Sound.play('click');
      closeModal();
      travel(id);
    });
  }
  function renderAtlas(first) {
    if (modalOpen === 'atlas' && !first) {
      sheet.innerHTML = atlasHtml();
      sheet.scrollTop = 0;
      decorateAtlas();
    } else {
      openModal('atlas', atlasHtml());
      decorateAtlas();
    }
    const sel = sheet.querySelector('.realm-card.sel');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }

  /* ------------------------------------------------------------
     COMPENDIUM
     ------------------------------------------------------------ */
  function compendiumHtml() {
    const total = SPECIES.length, caught = caughtCount();
    const tabs = `<div class="tabs"><button class="tab ${compFilter === 'all' ? 'active' : ''}" data-filter="all">All realms</button>` +
      REALMS.map(r => `<button class="tab ${compFilter === r.id ? 'active' : ''}" data-filter="${r.id}">${r.name}</button>`).join('') + `</div>`;
    const list = COMPENDIUM_ORDER.filter(sp => compFilter === 'all' || sp.realm === compFilter);
    const cards = list.map(sp => {
      const e = state.comp[sp.id]; const has = !!(e && e.count > 0); const tier = TIERS[sp.tier];
      return `<div class="fish-card ${has ? 'caught' : 'uncaught'} ${sp.id === compSelected ? 'sel' : ''}" data-fish-card="${sp.id}">
        <canvas width="128" height="72" data-fish="${sp.id}" data-sil="${has ? 0 : 1}"></canvas>
        <div class="fc-tier" style="background:${tier.color};box-shadow:0 0 7px ${tier.color}, 0 0 0 1.5px rgba(0,0,0,.55)"></div>
        ${state.favourite === sp.id ? '<div class="fc-fav">★</div>' : ''}
        <div class="fc-name" style="color:${has ? tier.color : '#5b6b80'}">${has ? sp.name : '???'}</div>
        ${has ? `<div class="fc-count">×${e.count}</div>` : ''}
      </div>`;
    }).join('');

    const sp = SPECIES_BY_ID[compSelected] || SPECIES[0];
    const e = state.comp[sp.id]; const has = !!(e && e.count > 0);
    const tier = TIERS[sp.tier], realmR = REALM_BY_ID[sp.realm], st = STYLES[sp.style];
    const bait = BAITS.find(b => b.id === sp.bait), depth = DEPTHS_BY_ID[sp.depth];
    const minLvl = minLevelOf(sp);
    const prefIdx = speciesTimePref(sp);
    const prefName = prefIdx >= 0 ? TOD_PHASES[prefIdx].name : 'Any time';
    const sPrefIdx = speciesSeasonPref(sp);
    const sPrefName = sPrefIdx >= 0 ? SEASONS[sPrefIdx].name : 'Any season';
    const wxPrefIdx = speciesWeatherPref(sp);
    const wxList = WEATHERS_BY_MOTIF[realmR.motif] || WEATHERS_BY_MOTIF.pond;
    const wxPrefName = wxPrefIdx >= 0 && wxList[wxPrefIdx] ? wxList[wxPrefIdx].name : 'Any weather';
    const isFav = state.favourite === sp.id;
    const variantsFound = has ? VARIANTS.filter(v => v.id !== 'normal' && e.variants[v.id]).map(v => v.name).join(', ') : '';
    const detail = `<div class="detail">
      <div class="detail-art"><canvas width="320" height="178" data-fish="${sp.id}" data-sil="${has ? 0 : 1}"></canvas></div>
      <h3 style="color:${has ? tier.color : '#93a4b8'}">${has ? sp.name : '???'}</h3>
      <div class="d-chips">
        <span class="tier-chip" style="background:${tier.color}22;color:${tier.color};border-color:${tier.color}66">${tier.name}</span>
        <span class="tier-chip" style="background:#ffffff10;color:#cfe0f0;border-color:#ffffff22">${st.name}</span>
        <button class="fav-btn ${isFav ? 'active' : ''}" data-fav="${sp.id}">${isFav ? '★ Favourite' : '☆ Set favourite'}</button>
      </div>
      <div class="d-lore">${has ? sp.desc : 'Not yet caught. Every fish in this compendium can be found — match the realm, depth and bait.'}</div>
      <div class="d-rows">
        <div><span>Realm</span><b>${realmR.name}</b></div>
        <div><span>Depth</span><b>${depth.name}</b></div>
        <div><span>Preferred bait</span><b><i class="dot" style="background:${bait.color}"></i>${bait.name}</b></div>
        <div><span>Best time</span><b>${prefName}</b></div>
        <div><span>Best weather</span><b>${wxPrefName}</b></div>
        ${unlocked('seasons') ? `<div><span>Best season</span><b>${sPrefName}</b></div>` : ''}
        <div><span>Min level</span><b>Lv ${minLvl}+</b></div>
        <div><span>Technique</span><b>${st.name}${state.level < st.level ? ` (basics until Lv ${st.level})` : ''}</b></div>
        <div><span>Size range</span><b>${sp.smin}–${sp.smax} cm</b></div>
        <div class="wide"><span>How to land it</span><b class="small">${st.blurb}</b></div>
        ${has ? `<div><span>Caught</span><b>×${e.count}</b></div>
          <div><span>Record</span><b>${fmtSize(e.maxSize)}</b></div>
          <div><span>Weight</span><b>${fmtWeight(e.maxWeight)}</b></div>
          <div><span>Best quality</span><b style="color:${QUALITIES[Math.max(0, e.bestQuality)].color}">${QUALITIES[Math.max(0, e.bestQuality)].name}</b></div>
          <div class="wide"><span>Variants found</span><b>${variantsFound || 'None yet'}</b></div>` : ''}
      </div>
    </div>`;

    return `<div class="modal-head"><h2>Fish Compendium</h2><div class="head-note">${caught} / ${total} species discovered</div><button class="xbtn" data-close>✕</button></div>
      <div class="comp-progress"><i style="width:${(caught / total * 100).toFixed(1)}%"></i></div>
      ${tabs}
      <div class="comp-layout"><div class="fish-grid">${cards}</div>${detail}</div>`;
  }

  function decorateCompendium() {
    sheet.querySelectorAll('canvas[data-fish]').forEach(cv => {
      const sp = SPECIES_BY_ID[cv.dataset.fish];
      if (!sp) return;
      Art.drawFishInto(cv.getContext('2d'), sp, 0, 0, cv.width, cv.height, { silhouette: cv.dataset.sil === '1' });
    });
    sheet.querySelectorAll('[data-filter]').forEach(b => {
      b.addEventListener('click', () => { compFilter = b.dataset.filter; Sound.play('click'); refreshCompendium(); });
    });
    sheet.querySelectorAll('[data-fish-card]').forEach(el => {
      el.addEventListener('click', () => { compSelected = el.dataset.fishCard; Sound.play('click'); refreshCompendium(); });
    });
    const favBtn = sheet.querySelector('[data-fav]');
    if (favBtn) favBtn.addEventListener('click', () => {
      const id = favBtn.dataset.fav;
      state.favourite = state.favourite === id ? null : id;
      save(); Sound.play('click'); refreshCompendium();
    });
  }
  function refreshCompendium() {
    sheet.innerHTML = compendiumHtml();
    decorateCompendium();
    const sel = sheet.querySelector('.fish-card.sel');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function openCompendium() {
    if (!compSelected) {
      for (const sp of COMPENDIUM_ORDER) { if (!compHas(sp.id)) { compSelected = sp.id; break; } }
      if (!compSelected) compSelected = COMPENDIUM_ORDER[0].id;
    }
    if (modalOpen === 'compendium') { refreshCompendium(); return; }
    openModal('compendium', compendiumHtml());
    decorateCompendium();
  }

  /* ------------------------------------------------------------
     FISH TANK (CHILL AQUARIUM)
     ------------------------------------------------------------ */
  function tankList() {
    if (!Array.isArray(state.tank)) state.tank = [];
    state.tank = state.tank.filter((id, i, a) => SPECIES_BY_ID[id] && compHas(id) && a.indexOf(id) === i).slice(0, 6);
    return state.tank;
  }

  function tankCardHtml(sp, inTank) {
    const tier = TIERS[sp.tier];
    return `<button class="tank-card ${inTank ? 'in' : ''}" data-tank-fish="${sp.id}" title="${inTank ? 'Remove from tank' : 'Add to tank'}">
      <canvas width="120" height="66" data-tank-thumb="${sp.id}"></canvas>
      <span style="color:${tier.color}">${state.favourite === sp.id ? '★ ' : ''}${sp.name}</span>
      ${inTank ? '<em>IN TANK</em>' : ''}
    </button>`;
  }

  function tankHtml() {
    const ids = tankList();
    const caught = SPECIES.filter(sp => compHas(sp.id));
    const cards = caught.map(sp => tankCardHtml(sp, ids.includes(sp.id))).join('');
    return `<div class="modal-head"><h2>The Fish Tank</h2><div class="head-note">A calm corner for your catches · <span id="tankCount">${ids.length}</span> / 6 swimming</div><button class="xbtn" data-close>✕</button></div>
      <div class="tank-layout">
        <div class="tank-main">
          <div class="tank-frame">
            <canvas id="tankCanvas" width="720" height="420"></canvas>
            <div class="tank-empty ${ids.length ? 'hidden' : ''}">Your tank is quiet… add a caught fish from the list.</div>
          </div>
          <div class="tank-caption">Tap a fish on the right to add or remove it. New species slip in automatically when there's room. Just watch them swim.</div>
          ${unlocked('nursery') ? `<div class="tank-nursery"><span>Nursery roe: <b>${state.tankRoe | 0}</b> / 60 — fish breed roe each full day cycle.</span><button class="btn-mini accent" data-collect-roe ${(state.tankRoe | 0) > 0 ? '' : 'disabled'}>Collect (+${fmt(roeCoins(state.tankRoe | 0))} c)</button></div>` : ''}
        </div>
        <div class="tank-side">
          <div class="tank-decor">${TANK_DECORS.map(d => `<button class="decor-btn ${state.tankDecor === d.id ? 'active' : ''}" data-tank-decor="${d.id}">${d.name}</button>`).join('')}</div>
          <h4>Caught fish <small id="tankSideCount">${ids.length} / 6 in tank</small></h4>
          ${caught.length ? `<div class="tank-grid">${cards}</div>` : `<div class="tank-none">No fish caught yet. Land your first catch and it will have a home here.</div>`}
        </div>
      </div>`;
  }

  function decorateTankThumbs() {
    sheet.querySelectorAll('canvas[data-tank-thumb]').forEach(cv => {
      const sp = SPECIES_BY_ID[cv.dataset.tankThumb];
      if (sp) Art.drawFishInto(cv.getContext('2d'), sp, 0, 0, cv.width, cv.height);
    });
  }
  function bindTankCards() {
    sheet.querySelectorAll('[data-tank-fish]').forEach(btn => {
      btn.addEventListener('click', () => toggleTank(btn.dataset.tankFish));
    });
  }
  function decorateTank() {
    decorateTankThumbs();
    bindTankCards();
    sheet.querySelectorAll('[data-tank-decor]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.tankDecor === btn.dataset.tankDecor) return;
        state.tankDecor = btn.dataset.tankDecor;
        save(); Sound.play('click');
        sheet.querySelectorAll('[data-tank-decor]').forEach(b => b.classList.toggle('active', b.dataset.tankDecor === state.tankDecor));
      });
    });
    const roeBtn = sheet.querySelector('[data-collect-roe]');
    if (roeBtn) roeBtn.addEventListener('click', () => { Sound.play('coin'); collectTankRoe(); });
    const cv = document.getElementById('tankCanvas');
    if (cv) startTankAnim(cv);
  }

  function updateTankSide() {
    const ids = tankList();
    const countEl = document.getElementById('tankCount');
    if (countEl) countEl.textContent = ids.length;
    const sideCount = document.getElementById('tankSideCount');
    if (sideCount) sideCount.textContent = ids.length + ' / 6 in tank';
    const grid = sheet.querySelector('.tank-grid');
    if (grid) {
      const caught = SPECIES.filter(sp => compHas(sp.id));
      grid.innerHTML = caught.map(sp => tankCardHtml(sp, ids.includes(sp.id))).join('');
      decorateTankThumbs();
      bindTankCards();
    }
    const empty = sheet.querySelector('.tank-empty');
    if (empty) empty.classList.toggle('hidden', ids.length > 0);
    if (tankAnim) syncTankFish(tankAnim);
  }

  function toggleTank(id) {
    if (!SPECIES_BY_ID[id] || !compHas(id)) return;
    const ids = tankList();
    if (ids.includes(id)) {
      state.tank = ids.filter(x => x !== id);
      Sound.play('click');
      toast(`${SPECIES_BY_ID[id].name} settles back into the compendium`, 'cyan');
    } else {
      if (ids.length >= 6) { toast('The tank is full (6 fish) — take one out first.', 'warn'); return; }
      state.tank = ids.concat([id]);
      Sound.play('plop');
      toast(`${SPECIES_BY_ID[id].name} joins the tank`, 'cyan');
    }
    checkAchievements();
    save();
    updateTankSide();
  }

  function openTank() {
    if (!unlocked('tank')) { toast(`The Fish Tank unlocks at Lv ${UNLOCK_BY_ID.tank.level}.`, 'warn'); return; }
    if (modalOpen === 'tank') { sheet.innerHTML = tankHtml(); decorateTank(); return; }
    openModal('tank', tankHtml());
    decorateTank();
  }

  function stopTankAnim() {
    if (tankAnim) { cancelAnimationFrame(tankAnim.raf); tankAnim = null; }
  }

  function tankFishDim(sp) {
    return clamp(122 + sp.tier * 24, 122, 212);
  }

  function syncTankFish(anim) {
    const ids = tankList();
    anim.fish = anim.fish.filter(f => ids.includes(f.id));
    const have = {};
    for (const f of anim.fish) have[f.id] = true;
    for (const id of ids) {
      if (have[id]) continue;
      const sp = SPECIES_BY_ID[id]; if (!sp) continue;
      const rnd = Art.mulberry32(Art.hashStr(id + '-tank'));
      const dw = tankFishDim(sp);
      const maxAmpX = Math.max(60, 360 - dw * 0.46 - 14);
      anim.fish.push({
        id, sp, src: Art.getFishCanvas(sp), dw, dh: dw * 200 / 360,
        cx: 360, cy: 200 + (rnd() - 0.5) * 36,
        ampX: Math.min(maxAmpX, 90 + rnd() * 145),
        ampY: 42 + rnd() * 54,
        sx: 0.18 + rnd() * 0.17, sy: 0.34 + rnd() * 0.28,
        phx: rnd() * 6.28, phy: rnd() * 6.28,
        dir: rnd() < 0.5 ? 1 : -1,
        tilt: 0.015 + rnd() * 0.035,
        ph: rnd() * 6.28
      });
    }
  }

  function startTankAnim(canvas) {
    stopTankAnim();
    const ctx = canvas.getContext('2d');
    const rnd = Art.mulberry32(Art.hashStr(realm.id + '-tank-bg'));
    const anim = {
      canvas, ctx, raf: 0, t: 0, fish: [],
      plants: Array.from({ length: 7 }, () => ({
        x: 30 + rnd() * 660, h: 70 + rnd() * 120, ph: rnd() * 6.28,
        col: rnd() < 0.5 ? realm.pal.accent : realm.pal.glow, blades: 2 + Math.floor(rnd() * 3)
      })),
      bubbles: Array.from({ length: 16 }, () => ({
        x: rnd() * 720, off: rnd() * 420, spd: 16 + rnd() * 32, r: 1.6 + rnd() * 3.4, ph: rnd() * 6.28
      }))
    };
    tankAnim = anim;
    syncTankFish(anim);
    let last = performance.now();
    function frame(now) {
      if (tankAnim !== anim) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      anim.t += dt;
      drawTankFrame(anim);
      anim.raf = requestAnimationFrame(frame);
    }
    anim.raf = requestAnimationFrame(frame);
  }

  function drawTankFrame(anim) {
    const ctx = anim.ctx, t = anim.t, W2 = 720, H2 = 420;
    const pal = realm.pal;
    let gr = ctx.createLinearGradient(0, 0, 0, H2);
    gr.addColorStop(0, pal.waterA); gr.addColorStop(0.55, pal.waterB); gr.addColorStop(1, pal.waterC);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W2, H2);
    // light shafts
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const rx = 40 + i * 150 + Math.sin(t * 0.22 + i * 1.7) * 22;
      const lg = ctx.createLinearGradient(rx, 0, rx + 70, H2);
      lg.addColorStop(0, Art.rgba(pal.glow, 0.14)); lg.addColorStop(1, Art.rgba(pal.glow, 0));
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(rx - 26, 0); ctx.lineTo(rx + 44, 0); ctx.lineTo(rx + 118, H2); ctx.lineTo(rx + 8, H2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // sandy bed
    ctx.fillStyle = Art.mix(pal.near, pal.accent, 0.16);
    ctx.beginPath(); ctx.moveTo(0, H2);
    for (let x = 0; x <= W2; x += 24) ctx.lineTo(x, H2 - 34 - Math.sin(x * 0.014 + 1.2) * 9 - Math.sin(x * 0.031) * 5);
    ctx.lineTo(W2, H2); ctx.closePath(); ctx.fill();
    // tank decoration (cosmetic, saved in state.tankDecor)
    if (state.tankDecor === 'ruins') {
      const cols = [{ x: 96, w: 36, h: 150 }, { x: 520, w: 44, h: 196 }, { x: 600, w: 28, h: 100 }];
      for (const c of cols) {
        const top = H2 - 28 - c.h;
        ctx.fillStyle = '#33444a'; ctx.fillRect(c.x, top, c.w, c.h);
        ctx.fillStyle = '#667a80'; ctx.fillRect(c.x, top, c.w * 0.55, c.h);
        ctx.fillStyle = '#26343a'; ctx.fillRect(c.x - 6, top - 10, c.w + 12, 12);
        ctx.fillStyle = Art.rgba(pal.accent, 0.35); ctx.fillRect(c.x + c.w * 0.55, top + 18, 5, c.h * 0.55);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, H2 - 26, c.w * 0.9, 8, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#4e6168';
      ctx.fillRect(300, H2 - 26, 150, 14);
      ctx.fillStyle = Art.rgba(pal.accent, 0.3);
      ctx.fillRect(340, H2 - 70, 16, 46); ctx.fillRect(410, H2 - 58, 14, 34);
    } else if (state.tankDecor === 'lanterns') {
      for (let i = 0; i < 6; i++) {
        const lx = 70 + i * 116, ly = 62 + Math.sin(t * 0.7 + i * 1.6) * 10 + (i % 2) * 26;
        const pulse = 0.75 + 0.25 * Math.sin(t * 1.3 + i * 1.2);
        ctx.strokeStyle = 'rgba(180,220,235,0.16)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly); ctx.stroke();
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 52 * pulse);
        lg.addColorStop(0, Art.rgba(pal.glow, 0.75)); lg.addColorStop(0.4, Art.rgba(pal.accent, 0.28)); lg.addColorStop(1, Art.rgba(pal.accent, 0));
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 52 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 5; i++) {
        const px = 80 + i * 150, py = 120 + ((i * 47) % 170);
        ctx.fillStyle = 'rgba(70,130,84,0.7)';
        ctx.beginPath(); ctx.ellipse(px + Math.sin(t * 0.6 + i) * 4, py, 24, 9, 0, 0.2, Math.PI * 2 - 0.2); ctx.lineTo(px, py); ctx.closePath(); ctx.fill();
      }
    } else {
      // swaying plants
      ctx.lineCap = 'round';
      for (const p of anim.plants) {
        for (let b = 0; b < p.blades; b++) {
          const bx = p.x + (b - (p.blades - 1) / 2) * 9;
          const sway = Math.sin(t * 0.85 + p.ph + b * 0.9) * (10 + p.h * 0.08);
          ctx.strokeStyle = Art.rgba(p.col, 0.62 - b * 0.09);
          ctx.lineWidth = 4.5 - b * 0.6;
          ctx.beginPath();
          ctx.moveTo(bx, H2 - 26);
          ctx.quadraticCurveTo(bx + sway * 0.4, H2 - 26 - p.h * 0.55, bx + sway, H2 - 26 - p.h);
          ctx.stroke();
        }
      }
    }
    // bubbles
    for (const bl of anim.bubbles) {
      const y = H2 - 26 - ((t * bl.spd + bl.off) % (H2 - 34));
      const x = bl.x + Math.sin(t * 1.1 + bl.ph) * 14;
      const a = 0.14 + 0.28 * Math.min(1, y / 360);
      ctx.strokeStyle = Art.rgba(pal.glow, a);
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(x, y, bl.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = Art.rgba('#ffffff', a * 0.35);
      ctx.beginPath(); ctx.arc(x - bl.r * 0.3, y - bl.r * 0.3, bl.r * 0.34, 0, Math.PI * 2); ctx.fill();
    }
    // fish gliding on gentle lissajous paths
    ctx.imageSmoothingEnabled = true;
    for (const f of anim.fish) {
      const x = f.cx + Math.sin(t * f.sx + f.phx) * f.ampX;
      const y = f.cy + Math.sin(t * f.sy + f.phy) * f.ampY + Math.sin(t * 1.6 + f.ph) * 4;
      const vx = Math.cos(t * f.sx + f.phx) * f.ampX * f.sx;
      if (Math.abs(vx) > 3) f.dir = vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.9 + f.ph) * f.tilt * f.dir);
      ctx.scale(f.dir, 1);
      ctx.globalAlpha = 0.97;
      ctx.drawImage(f.src, -f.dw / 2, -f.dh / 2, f.dw, f.dh);
      ctx.restore();
    }
    // surface shimmer + glass vignette
    ctx.strokeStyle = Art.rgba(pal.glow, 0.22); ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W2; x += 30) {
      const y = 12 + Math.sin(x * 0.02 + t * 0.9) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    gr = ctx.createRadialGradient(W2 / 2, H2 * 0.44, H2 * 0.32, W2 / 2, H2 * 0.5, H2 * 0.92);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W2, H2);
  }

  /* ------------------------------------------------------------
     EXTRA CONTENT SYSTEMS: INN ORDERS, RUMORS, DERBY, TRAPS, TANK ROE
     ------------------------------------------------------------ */
  function ensureOrders(force) {
    if (!unlocked('orders')) { state.orders = []; return; }
    const today = todayKey();
    const orderCount = state.level >= 20 ? 2 : 1;
    if (!force && state.ordersDate === today && Array.isArray(state.orders) && state.orders.length >= orderCount) return;
    state.ordersDate = today;
    const rnd = Art.mulberry32(Art.hashStr('orders-' + today));
    const maxRealmLv = Math.max(1, state.level + 1);
    let pool = SPECIES.filter(sp => REALM_BY_ID[sp.realm] && REALM_BY_ID[sp.realm].level <= maxRealmLv && sp.tier <= 2);
    if (!pool.length) pool = SPECIES.filter(sp => sp.tier <= 1);
    const orders = [];
    const used = {};
    for (let tries = 0; tries < 40 && orders.length < orderCount; tries++) {
      if (pool.length < 1) break;
      const sp = pool[Math.floor(rnd() * pool.length)];
      if (!sp || used[sp.id]) continue;
      used[sp.id] = true;
      const target = sp.tier >= 2 ? 1 : (rnd() < 0.5 ? 1 : 2);
      orders.push({
        id: 'o' + orders.length + '-' + sp.id, spId: sp.id, target: target, progress: 0,
        done: false, claimed: false,
        rewardCoins: Math.round((90 + sp.tier * 50 + target * 20) * rewardScale()),
        rewardXp: Math.round((70 + sp.tier * 35) * rewardScale()),
        text: `Catch ${target} ${sp.name}${target > 1 ? 's' : ''} for the inn\'s pot`
      });
    }
    state.orders = orders;
    save();
  }
  function trackOrderCatch(res) {
    if (!unlocked('orders')) return;
    ensureOrders();
    let changed = false;
    for (const o of state.orders) {
      if (o.claimed || o.done) continue;
      if (res.sp.id === o.spId) {
        o.progress = Math.min(o.target, (o.progress || 0) + 1);
        changed = true;
        if (o.progress >= o.target) {
          o.done = true;
          toast(`Inn order ready: ${o.text} — claim it in the Journal.`, 'gold');
          Sound.play('unlock');
        }
      }
    }
    if (changed) save();
  }
  function ordersHtml() {
    if (!unlocked('orders')) return '';
    ensureOrders();
    if (!state.orders.length) return `<div class="journal-note">The inn has no orders today.</div>`;
    const list = state.orders.map((o, i) => {
      const sp = SPECIES_BY_ID[o.spId];
      const tier = sp ? TIERS[sp.tier] : TIERS[0];
      const pct = Math.round(100 * (o.progress || 0) / Math.max(1, o.target));
      let act;
      if (o.claimed) act = '<span class="owned">DELIVERED ✓</span>';
      else if (o.done) act = `<button class="buy" data-claim-order="${i}">Claim +${fmt(o.rewardCoins)}c · +${fmt(o.rewardXp)} XP</button>`;
      else act = `<span class="q-count">${o.progress || 0} / ${o.target}</span>`;
      return `<div class="q-card order-card ${o.done ? 'done' : ''} ${o.claimed ? 'claimed' : ''}">
        <div class="q-top"><b style="color:${tier.color}">${sp ? sp.name : 'Fish'} ×${o.target}</b>${act}</div>
        <div class="q-progress"><i style="width:${pct}%"></i></div>
        <div class="q-reward">${o.text} · Reward: +${fmt(o.rewardCoins)} coins · +${fmt(o.rewardXp)} XP</div>
      </div>`;
    }).join('');
    return `<div class="journal-note">Inn orders — the cook pays for fresh fish. They refresh each day.</div>${list}`;
  }
  function claimAllReady() {
    let coins = 0, xp = 0, n = 0;
    for (const q of state.quests) {
      if (q.done && !q.claimed) { q.claimed = true; coins += q.rewardCoins; xp += q.rewardXp; n++; }
    }
    if (unlocked('orders')) {
      ensureOrders();
      for (const o of state.orders) {
        if (o.done && !o.claimed) { o.claimed = true; coins += o.rewardCoins; xp += o.rewardXp; n++; }
      }
    }
    if (!n) return;
    state.coins += coins;
    addXp(xp);
    Sound.play('coin');
    toast(`Claimed ${n} reward${n > 1 ? 's' : ''}: +${fmt(coins)} coins · +${fmt(xp)} XP`, 'gold');
    checkAchievements(); save(); updateHud();
  }
  function claimOrder(idx) {
    if (!unlocked('orders')) return;
    ensureOrders();
    const o = state.orders[idx];
    if (!o || !o.done || o.claimed) return;
    o.claimed = true;
    state.coins += o.rewardCoins;
    addXp(o.rewardXp);
    Sound.play('coin');
    toast(`Delivered: ${o.text}! +${fmt(o.rewardCoins)} coins`, 'gold');
    checkAchievements(); save(); updateHud();
  }
  function rumorBoardHtml() {
    if (!unlocked('rumor')) return '';
    const uncaught = SPECIES.filter(sp => sp.tier >= 3 && !compHas(sp.id));
    if (!uncaught.length) return `<div class="journal-note">The rumor board is quiet — every legend has been caught.</div>`;
    const lines = uncaught.slice(0, 3).map(sp => {
      const r = REALM_BY_ID[sp.realm];
      const p = speciesTimePref(sp);
      const tm = p >= 0 ? TOD_PHASES[p].name : 'any hour';
      const wxs = (WEATHERS_BY_MOTIF[r.motif] || []).map(w => w.name);
      const wp = speciesWeatherPref(sp);
      const wName = wp >= 0 && wxs[wp] ? wxs[wp] : wxs.join(' or ');
      const depth = sp.depth === 'deep' ? 'Deep water' : sp.depth === 'mid' ? 'Midwater' : 'Shallows';
      return `<div class="rumor-row"><b>${sp.name}</b><span>${r.name} · ${depth} · ${tm} · ${wName}</span></div>`;
    }).join('');
    return `<div class="journal-note">Rumor board — whispers for legends still uncaught (best time, water and weather).</div><div class="rumor-list">${lines}</div>`;
  }

  /* Daily Fishing Derby + shared async leaderboard */
  function derbyDoneToday() {
    return !!(state.derby && state.derby.date === todayKey() && (state.derby.plays || 0) >= DERBY_MAX_PLAYS);
  }
  function updateDerbyHud() {
    const chip = document.getElementById('derbyChip'), val = document.getElementById('derbyVal');
    if (!chip || !val) return;
    if (derbyRun) {
      chip.classList.add('active');
      val.textContent = Math.max(0, Math.ceil(derbyRun.t)) + 's · ' + fmt(derbyRun.score) + ' pts';
    } else {
      chip.classList.remove('active');
      val.textContent = '';
    }
  }
  function startDerby() {
    if (!unlocked('derby')) { toast(`The Daily Derby unlocks at Lv ${UNLOCK_BY_ID.derby.level}.`, 'warn'); return; }
    if (derbyRun) return;
    if (derbyDoneToday()) { toast('Today\'s derby is done — come back tomorrow!', 'warn'); return; }
    if (mode !== 'idle' && mode !== 'after') { toast('Reel in first before starting the derby.', 'warn'); return; }
    if (modalOpen) closeModal();
    resetToIdle();
    derbyRun = { t: DERBY_TIME, score: 0, fish: 0, realm: state.realm };
    updateDerbyHud();
    Sound.play('unlock');
    toast('Daily Derby started — 60 seconds, catch as many as you can!', 'gold');
  }
  function updateDerby(dt) {
    if (!derbyRun) return;
    if (modalOpen || transition || mode === 'fight' || mode === 'result') return;
    derbyRun.t -= dt;
    if (derbyRun.t <= 0) finishDerby();
    else updateDerbyHud();
  }
  function finishDerby() {
    if (!derbyRun) return;
    const run = derbyRun;
    derbyRun = null;
    const today = todayKey();
    const prev = (state.derby && state.derby.date === today) ? state.derby : { bestScore: 0, bestFish: 0, plays: 0 };
    const rewardCoins = Math.round((150 + run.fish * 60 + Math.round(run.score * 0.15)) * rewardScale());
    const rewardXp = Math.round((120 + run.fish * 35 + Math.round(run.score * 0.05)) * rewardScale());
    state.derby = {
      date: today,
      bestScore: Math.max(prev.bestScore || 0, run.score),
      bestFish: Math.max(prev.bestFish || 0, run.fish),
      plays: (prev.plays || 0) + 1
    };
    state.coins += rewardCoins;
    showDerbyResult({ score: run.score, fish: run.fish, rewardCoins: rewardCoins, rewardXp: rewardXp, realm: run.realm });
    Sound.play('win');
    addXp(rewardXp);
    checkAchievements();
    save(); updateHud(); updateDerbyHud();
    cloudSubmitDerby(state.derby.bestScore, state.derby.bestFish, today);
  }
  function showDerbyResult(r) {
    const rn = (REALM_BY_ID[r.realm] || realm).name;
    openModal('derby', `<div class="modal-head"><h2>Daily Derby</h2><div class="head-note">${rn}</div><button class="xbtn" data-close>✕</button></div>
      <div class="derby-result"><div class="derby-big">${fmt(r.score)} pts</div><div class="derby-sub">${r.fish} fish landed</div>
      <div class="gold">◆ +${fmt(r.rewardCoins)} coins · +${fmt(r.rewardXp)} XP</div>
      <p class="lore">Come back tomorrow for a fresh derby. Signed in? Your score went to the shared leaderboard.</p>
      <button class="primary" data-close>Nice fishing!</button></div>`);
  }
  async function cloudSubmitDerby(score, fish, day) {
    const C = CLOUD;
    if (!C || !C.submitDerbyScore || !cloud.user) return;
    try {
      const session = await C.ensureFreshSession();
      if (!session || !session.user) return;
      const name = ((cloud.user.email || '').split('@')[0] || 'Angler').slice(0, 24);
      await C.submitDerbyScore(session.user.id, session.access_token, day, name, score, fish);
    } catch (e) { /* leaderboard is optional */ }
  }
  async function refreshDerbyBoard() {
    if (!CLOUD || !CLOUD.fetchDerbyBoard) { derbyBoardError = 'Cloud sync is not configured.'; return; }
    derbyBoardLoading = true; derbyBoardError = '';
    if (modalOpen === 'journal') refreshJournal();
    try {
      const rows = await CLOUD.fetchDerbyBoard(todayKey());
      derbyBoard = Array.isArray(rows) ? rows.slice(0, 10) : [];
    } catch (e) {
      derbyBoardError = cloudFormatError(e);
      derbyBoard = null;
    }
    derbyBoardLoading = false;
    if (modalOpen === 'journal') refreshJournal();
  }
  function derbyHtml() {
    if (!unlocked('derby')) return '';
    const done = derbyDoneToday();
    const best = (state.derby && state.derby.date === todayKey() && (state.derby.plays || 0) > 0) ? state.derby : null;
    let boardHtml;
    if (derbyBoardError) boardHtml = `<div class="cloud-error">${cloudEsc(derbyBoardError)}</div>`;
    else if (derbyBoardLoading) boardHtml = `<div class="journal-note">Loading scores…</div>`;
    else if (derbyBoard && derbyBoard.length) {
      boardHtml = `<div class="derby-rows">${derbyBoard.map((row, i) => `<div class="derby-row"><span>#${i + 1}</span><b>${cloudEsc(row.name || 'Angler')}</b><em>${fmt(row.score || 0)} pts · ${row.fish || 0} fish</em></div>`).join('')}</div>`;
    } else boardHtml = `<div class="journal-note">Press Refresh to load today\'s shared scores (cloud sync required for submitting).</div>`;
    return `<div class="j-banner derby-banner">
      <div><b>⚑ Daily Fishing Derby</b><span>60 seconds in your current realm — score for tier, size, quality and variant. Up to ${DERBY_MAX_PLAYS} scored runs per day; your best counts.</span>${best ? `<em>Today: ${best.bestFish || 0} fish · ${fmt(best.bestScore || 0)} pts · ${best.plays || 0}/${DERBY_MAX_PLAYS} runs</em>` : ''}</div>
      <button class="btn-mini accent" data-start-derby ${done || derbyRun ? 'disabled' : ''}>${derbyRun ? 'Derby running…' : done ? 'Done for today' : `Start Derby (${(state.derby && state.derby.date === todayKey() ? state.derby.plays : 0) || 0}/${DERBY_MAX_PLAYS})`}</button>
    </div>
    <div class="derby-board"><div class="derby-board-head"><b>Shared Daily Leaderboard</b><button class="btn-mini" data-derby-refresh ${derbyBoardLoading ? 'disabled' : ''}>${derbyBoardLoading ? 'Loading…' : 'Refresh'}</button></div>${boardHtml}</div>`;
  }

  /* Passive crab pots */
  function setTrap() {
    if (!unlocked('traps')) { toast(`Crab pots unlock at Lv ${UNLOCK_BY_ID.traps.level}.`, 'warn'); return; }
    if (state.traps.length >= TRAP_MAX) { toast(`All ${TRAP_MAX} crab pots are already set.`, 'warn'); return; }
    if (state.coins < 40) { toast('A crab pot costs 40 coins.', 'warn'); return; }
    const spot = currentSpot();
    state.coins -= 40;
    state.traps.push({ realm: state.realm, spotName: spot.name, spotIdx: spot.idx, t: 0, ready: TRAP_TIME, notified: false });
    Sound.play('plop');
    toast(`Crab pot set at ${spot.name} — check back in ${TRAP_TIME}s.`, 'cyan');
    checkAchievements(); save(); updateHud();
    if (modalOpen === 'journal') refreshJournal();
  }
  function updateTraps(dt) {
    if (!state.traps || !state.traps.length) return;
    let changed = false, readyNow = false;
    for (const t of state.traps) {
      if (t.t < t.ready) {
        t.t = Math.min(t.ready, t.t + dt);
        if (t.t >= t.ready && !t.notified) {
          t.notified = true; changed = true; readyNow = true;
        }
      }
    }
    if (changed) {
      save();
      if (readyNow && viewBuilt) toast('A crab pot is ready to collect in the Journal!', 'cyan');
    }
    if (modalOpen === 'journal' && journalTab === 'creel' && readyNow) refreshJournal();
  }
  function collectTrap(idx) {
    const trap = state.traps[idx];
    if (!trap || trap.t < trap.ready) return;
    state.traps.splice(idx, 1);
    const list = SPECIES_BY_REALM[trap.realm] || [];
    if (!list.length) { save(); return; }
    const weights = list.map(sp => sp.tier === 0 ? 60 : sp.tier === 1 ? 32 : sp.tier === 2 ? 8 : 1);
    const sp = list[weightedIndex(weights)];
    if (modalOpen === 'journal') closeModal();
    const res = computeCatch(sp);
    mode = 'result';
    showResult(res);
    toast(`Crab pot haul: ${sp.name}!`, 'cyan');
  }
  function trapsHtml() {
    if (!unlocked('traps')) return '';
    const rows = state.traps.map((t, i) => {
      const r = REALM_BY_ID[t.realm];
      const rem = Math.max(0, Math.ceil(t.ready - t.t));
      return `<div class="trap-row"><div><b>${r ? r.name : 'Realm'} · ${t.spotName || ''}</b><span>${rem > 0 ? 'Ready in ' + rem + 's' : 'Ready to collect!'}</span></div>
        <button class="btn-mini" data-collect-trap="${i}" ${rem > 0 ? 'disabled' : ''}>Collect</button></div>`;
    }).join('');
    return `<div class="trap-box"><div class="creel-head"><span><b>Crab Pots</b> — passive catches (${state.traps.length}/${TRAP_MAX})</span><button class="btn-mini" data-set-trap>Set pot here (40 c)</button></div>
      ${rows ? `<div class="trap-list">${rows}</div>` : `<div class="journal-note">Set a pot at your current spot. It fills in ${TRAP_TIME}s and yields a bonus fish when collected.</div>`}</div>`;
  }
  function roeCoins(roe) { return Math.round(roe * (12 + state.level * 2)); }
  function roeXp(roe) { return Math.round(roe * (3 + state.level * 0.5)); }
  function collectTankRoe() {
    if (!unlocked('nursery')) { toast(`Tank nursery roe unlocks at Lv ${UNLOCK_BY_ID.nursery.level}.`, 'warn'); return; }
    const roe = state.tankRoe | 0;
    if (roe <= 0) return;
    const coins = roeCoins(roe);
    const xp = roeXp(roe);
    state.tankRoe = 0;
    state.coins += coins;
    addXp(xp);
    Sound.play('coin');
    toast(`Collected ${roe} roe — +${fmt(coins)} coins, +${fmt(xp)} XP`, 'gold');
    checkAchievements(); save(); updateHud();
    if (modalOpen === 'tank') { sheet.innerHTML = tankHtml(); decorateTank(); }
  }

  /* ------------------------------------------------------------
     CLOUD SAVE SYNC (optional, local-first — same backend as Raidbound)
     ------------------------------------------------------------ */
  function cloudEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function cloudFormatError(err) {
    return (err && err.message) ? err.message : String(err || 'Cloud sync failed.');
  }
  function cloudStatusLabel() {
    const map = {
      disabled: 'Not configured', checking: 'Checking…', 'signed-out': 'Signed out',
      syncing: 'Syncing…', synced: 'Synced', conflict: 'Needs your choice', error: 'Sync error'
    };
    return map[cloud.status] || cloud.status;
  }
  function cloudRefreshUI() {
    if (modalOpen === 'journal' && journalTab === 'cloud') refreshJournal();
  }
  function cloudOnLocalChange() {
    const C = CLOUD;
    if (!C || !cloud.configured || !cloud.user || cloud.applying) return;
    if (!cloud.initialized || cloud.status === 'conflict' || cloud.conflict) return;
    const meta = C.readSyncMeta();
    C.writeSyncMeta({
      userId: cloud.user.id,
      lastCloudUpdatedAt: meta && meta.userId === cloud.user.id ? meta.lastCloudUpdatedAt || 0 : 0,
      lastSyncedAt: meta && meta.lastSyncedAt || cloud.lastSyncedAt || 0,
      dirty: true
    });
    if (!cloud.dirty) { cloud.dirty = true; cloudRefreshUI(); }
    clearTimeout(cloud.pushTimer);
    cloud.pushTimer = setTimeout(() => {
      cloud.pushTimer = 0;
      cloudPushNow().catch(() => {});
    }, 1600);
  }
  function cloudApplyRemote(saveData) {
    cloud.applying = true;
    try {
      state = normalizeState(saveData);
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
      pendingResult = null; pendingEndgame = false; tangle = null;
      applySettings();
      ensureQuests();
      updateHud();
      if (viewBuilt) setRealm();
      if (window.Sound && Sound.setMuted) Sound.setMuted(state.muted);
      updateTutorialUI();
      if (modalOpen && modalOpen !== 'journal' && modalOpen !== 'help') closeModal();
    } finally {
      cloud.applying = false;
    }
  }
  function cloudApplyRemoteRow(row) {
    cloudApplyRemote(row && row.save_data);
    const C = CLOUD;
    const cloudAt = Date.parse(row && row.updated_at) || Date.now();
    const now = Date.now();
    C.writeSyncMeta({ userId: cloud.user.id, lastCloudUpdatedAt: cloudAt, lastSyncedAt: now, dirty: false });
    cloud.initialized = true; cloud.dirty = false; cloud.conflict = null;
    cloud.lastSyncedAt = now; cloud.status = 'synced'; cloud.error = null;
    cloudRefreshUI();
  }
  async function cloudPushNow(opts) {
    const C = CLOUD;
    if (!C || !cloud.user) return false;
    if (cloud.busy) return false;
    cloud.busy = true; cloud.status = 'syncing'; cloud.error = null; cloudRefreshUI();
    try {
      const session = await C.ensureFreshSession();
      if (!session || !session.user) throw new Error('Sign-in expired. Please sign in again.');
      cloud.session = session; cloud.user = session.user;
      const payload = JSON.parse(JSON.stringify(state));
      const row = await C.pushCloudSave(session.user.id, session.access_token, payload);
      const cloudAt = row && row.updated_at ? Date.parse(row.updated_at) : Date.now();
      const now = Date.now();
      C.writeSyncMeta({ userId: session.user.id, lastCloudUpdatedAt: Number.isFinite(cloudAt) ? cloudAt : now, lastSyncedAt: now, dirty: false });
      cloud.initialized = true; cloud.dirty = false; cloud.conflict = null;
      cloud.lastSyncedAt = now; cloud.status = 'synced'; cloud.error = null;
      if (opts && opts.toast) toast('Cloud save updated!', 'cyan');
      return true;
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.status = 'error';
      return false;
    } finally {
      cloud.busy = false; cloudRefreshUI();
    }
  }
  async function cloudReconcile() {
    const C = CLOUD;
    const session = await C.ensureFreshSession();
    if (!session || !session.user) {
      cloud.session = null; cloud.user = null; cloud.status = 'signed-out'; cloud.error = null;
      cloudRefreshUI(); return false;
    }
    cloud.session = session; cloud.user = session.user;
    const row = await C.fetchCloudSave(session.user.id, session.access_token);
    const meta = C.readSyncMeta();
    const decision = C.syncDecision({
      hasCloud: !!row,
      cloudUpdatedAt: row ? Date.parse(row.updated_at) || 0 : 0,
      meta, userId: session.user.id
    });
    if (decision === 'push') {
      cloud.busy = false;
      return await cloudPushNow();
    }
    if (decision === 'pull') {
      cloudApplyRemoteRow(row);
      return true;
    }
    if (decision === 'conflict') {
      cloud.conflict = { userId: session.user.id, cloud: row, cloudUpdatedAt: row && row.updated_at || '', localUpdatedAt: Date.now() };
      cloud.dirty = true; cloud.status = 'conflict';
      C.writeSyncMeta({ userId: session.user.id, lastCloudUpdatedAt: 0, lastSyncedAt: meta && meta.lastSyncedAt || 0, dirty: true });
      cloudRefreshUI();
      return false;
    }
    cloud.initialized = true; cloud.dirty = false; cloud.conflict = null;
    cloud.lastSyncedAt = meta && meta.lastSyncedAt || 0; cloud.status = 'synced'; cloud.error = null;
    cloudRefreshUI();
    return true;
  }
  async function cloudHandleSignedIn() {
    cloud.status = 'checking'; cloud.error = null; cloud.conflict = null; cloud.dirty = false; cloud.initialized = false;
    cloudRefreshUI();
    try {
      await cloudReconcile();
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.status = 'error'; cloudRefreshUI();
    }
  }
  async function cloudInit() {
    const C = CLOUD;
    cloud.configured = !!(C && C.isConfigured && C.isConfigured());
    if (!cloud.configured) { cloud.status = 'disabled'; return; }
    cloud.status = 'checking'; cloud.error = null; cloud.notice = '';
    cloudRefreshUI();
    try {
      const captured = C.captureAuthFromUrl();
      if (captured && captured.error) {
        cloud.error = captured.error; cloud.status = 'signed-out'; cloudRefreshUI(); return;
      }
      const session = await C.getSession();
      if (!session || !session.user) {
        cloud.session = null; cloud.user = null; cloud.status = 'signed-out'; cloudRefreshUI(); return;
      }
      cloud.session = session; cloud.user = session.user;
      await cloudHandleSignedIn();
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.status = 'error'; cloudRefreshUI();
    }
  }
  async function cloudSyncNow() {
    const C = CLOUD;
    if (!C || !cloud.user || cloud.busy || cloud.conflict) return;
    cloud.busy = true; cloud.status = 'syncing'; cloud.error = null; cloudRefreshUI();
    try {
      await cloudReconcile();
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.status = 'error';
    } finally {
      cloud.busy = false; cloudRefreshUI();
    }
  }
  async function cloudUseCloudSave() {
    const C = CLOUD;
    if (!C || !cloud.conflict || !cloud.conflict.cloud || cloud.busy) return;
    cloud.busy = true; cloud.status = 'syncing'; cloud.error = null; cloudRefreshUI();
    try {
      cloudApplyRemoteRow(cloud.conflict.cloud);
      toast('Loaded cloud save!', 'cyan');
      Sound.play('click');
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.status = 'error';
    } finally {
      cloud.busy = false; cloudRefreshUI();
    }
  }
  async function cloudUploadLocalSave() {
    if (!CLOUD || !cloud.user || cloud.busy) return;
    cloud.conflict = null; cloud.dirty = true;
    await cloudPushNow({ toast: true });
    if (cloud.error) toast(cloud.error, 'warn');
  }
  async function cloudSendMagicLink(email) {
    const C = CLOUD;
    if (!C) return;
    cloud.authBusy = true; cloud.error = null; cloud.notice = ''; cloudRefreshUI();
    try {
      await C.signInWithMagicLink(email);
      cloud.notice = 'Check your email for a magic sign-in link. It will return you here signed in.';
      Sound.play('click');
    } catch (err) {
      cloud.error = cloudFormatError(err);
    } finally {
      cloud.authBusy = false; cloudRefreshUI();
    }
  }
  async function cloudOAuth(provider) {
    const C = CLOUD;
    if (!C) return;
    cloud.authBusy = true; cloud.error = null; cloudRefreshUI();
    try {
      await C.signInWithOAuth(provider || 'discord');
    } catch (err) {
      cloud.error = cloudFormatError(err); cloud.authBusy = false; cloudRefreshUI();
    }
  }
  async function cloudSignOut() {
    const C = CLOUD;
    clearTimeout(cloud.pushTimer); cloud.pushTimer = 0;
    if (C) { try { await C.signOut(); } catch (e) { /* ignore */ } }
    cloud.session = null; cloud.user = null; cloud.dirty = false; cloud.conflict = null;
    cloud.initialized = false; cloud.lastSyncedAt = 0; cloud.error = null; cloud.notice = '';
    cloud.status = cloud.configured ? 'signed-out' : 'disabled';
    toast('Signed out of cloud sync. Local save stays on this device.', 'cyan');
    cloudRefreshUI();
  }
  function cloudBodyHtml() {
    if (!cloud.configured) {
      return `<div class="journal-empty">Cloud sync is not configured for this deployment yet. Local saves keep working offline.</div>`;
    }
    if (cloud.user) {
      const email = cloud.user.email || cloud.user.id;
      const last = cloud.lastSyncedAt ? new Date(cloud.lastSyncedAt).toLocaleString() : '—';
      const conflict = cloud.conflict ? `<div class="cloud-conflict">
        <b>Both saves have data</b>
        <p>Cloud save updated ${cloudEsc(cloud.conflict.cloudUpdatedAt ? new Date(cloud.conflict.cloudUpdatedAt).toLocaleString() : '—')}. Choose which save to keep — this cannot be undone automatically.</p>
        <div class="cloud-actions">
          <button class="btn-mini accent" data-cloud-use-cloud ${cloud.busy ? 'disabled' : ''}>Use Cloud Save (overwrite this device)</button>
          <button class="btn-mini" data-cloud-upload ${cloud.busy ? 'disabled' : ''}>Upload This Device (overwrite cloud)</button>
        </div>
      </div>` : '';
      return `<div class="cloud-panel">
        <div class="cloud-account">
          <div><span class="cloud-label">Signed in as</span><b class="cloud-email">${cloudEsc(email)}</b></div>
          <span class="cloud-status cloud-status--${cloudEsc(cloud.status)}">${cloudEsc(cloudStatusLabel())}</span>
        </div>
        <div class="cloud-meta">
          <span>Last synced: <b>${cloudEsc(last)}</b></span>
          ${cloud.dirty && cloud.status !== 'conflict' ? '<span class="cloud-dirty">Local changes queued for sync…</span>' : ''}
        </div>
        ${cloud.error ? `<p class="cloud-error" role="alert">${cloudEsc(cloud.error)}</p>` : ''}
        ${conflict}
        <div class="cloud-actions">
          <button class="btn-mini accent" data-cloud-sync ${cloud.busy || cloud.status === 'syncing' || cloud.conflict ? 'disabled' : ''}>↻ Sync Now</button>
          <button class="btn-mini" data-cloud-signout ${cloud.busy ? 'disabled' : ''}>Sign Out</button>
        </div>
        <p class="cloud-note">Local saves remain primary offline. While signed in, changes upload automatically after a short delay; Sync Now reconciles with the cloud copy.</p>
      </div>`;
    }
    return `<div class="cloud-panel">
      <div class="cloud-intro"><h3>Cloud Sync</h3><span>Same Raidbound account — back up and sync your Angler's Atlas across devices. Local save always stays on this device.</span></div>
      <form class="cloud-form" id="cloudForm">
        <label class="cloud-label" for="cloudEmail">Email me a magic sign-in link</label>
        <div class="cloud-input-row">
          <input id="cloudEmail" type="email" placeholder="you@example.com" autocomplete="email" value="${cloudEsc(cloud.emailDraft)}" ${cloud.authBusy ? 'disabled' : ''}>
          <button type="submit" class="btn-mini accent" ${cloud.authBusy ? 'disabled' : ''}>${cloud.authBusy ? 'Sending…' : 'Send Magic Link'}</button>
        </div>
      </form>
      ${cloud.notice ? `<p class="cloud-notice">${cloudEsc(cloud.notice)}</p>` : ''}
      <div class="cloud-or">Or continue with</div>
      <div class="cloud-actions"><button class="btn-mini" data-cloud-oauth ${cloud.authBusy ? 'disabled' : ''}>Continue with Discord</button></div>
      ${cloud.error ? `<p class="cloud-error" role="alert">${cloudEsc(cloud.error)}</p>` : ''}
      <p class="cloud-note">No ads, no passwords stored by Angler's Atlas — authentication is handled by Supabase and your save row is protected by row-level security. You can sign out any time.</p>
    </div>`;
  }

  /* ------------------------------------------------------------
     JOURNAL: GOALS, ACHIEVEMENTS, REALMS, CREEL, POSTCARDS, LOG, SETTINGS
     ------------------------------------------------------------ */
  function postcardRes(pc) {
    const sp = SPECIES_BY_ID[pc.spId];
    if (!sp) return null;
    return { sp, size: pc.size, weight: pc.weight, quality: QUALITIES[pc.qIdx] || QUALITIES[0], variant: VARIANTS[pc.vIdx] || VARIANTS[0], qIdx: pc.qIdx || 0, vIdx: pc.vIdx || 0, coins: pc.coins || 0 };
  }
  function applySettings() {
    const s = state.settings || {};
    document.body.classList.toggle('reduced-motion', !!s.reducedMotion);
    document.body.classList.toggle('large-text', !!s.largeText);
    document.body.classList.toggle('high-contrast', !!s.highContrast);
    if (window.Sound && Sound.setVolumes) Sound.setVolumes({ master: s.volMaster, music: s.volMusic, sfx: s.volSfx });
    if (partLayer) partLayer.visible = !s.reducedMotion;
  }
  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) document.exitFullscreen();
    } catch (e) { /* ignore */ }
  }
  function exportSave() {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'anglers-atlas-save.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Save exported!', 'cyan');
    } catch (e) { toast('Could not export save.', 'warn'); }
  }
  function importSaveFile(file) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const obj = JSON.parse(fr.result);
        if (!obj || typeof obj !== 'object' || typeof obj.level !== 'number' || !obj.comp) throw new Error('bad save');
        localStorage.setItem(SAVE_KEY, JSON.stringify(obj));
        toast('Save imported — reloading…', 'cyan');
        setTimeout(() => location.reload(), 600);
      } catch (e) { toast('That file is not a valid Angler\'s Atlas save.', 'warn'); }
    };
    fr.readAsText(file);
  }
  function resetSave() {
    if (!window.confirm('Erase ALL progress and start a new adventure?')) return;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    location.reload();
  }

  function journalTabHtml(tab) {
    if (tab === 'quests') {
      ensureQuests();
      const list = state.quests.map((q, i) => {
        const pct = Math.round(100 * (q.progress || 0) / Math.max(1, q.target));
        let act;
        if (q.claimed) act = '<span class="owned">CLAIMED ✓</span>';
        else if (q.done) act = `<button class="buy" data-claim-quest="${i}">Claim +${fmt(q.rewardCoins)}c · +${fmt(q.rewardXp)} XP</button>`;
        else act = `<span class="q-count">${q.progress || 0} / ${q.target}</span>`;
        return `<div class="q-card ${q.done ? 'done' : ''} ${q.claimed ? 'claimed' : ''}">
          <div class="q-top"><b>${q.text}</b>${act}</div>
          <div class="q-progress"><i style="width:${pct}%"></i></div>
          <div class="q-reward">Reward: +${fmt(q.rewardCoins)} coins · +${fmt(q.rewardXp)} XP</div>
        </div>`;
      }).join('');
      if (unlocked('orders')) ensureOrders();
      const readyCount = state.quests.filter(q => q.done && !q.claimed).length +
        (unlocked('orders') ? state.orders.filter(o => o.done && !o.claimed).length : 0);
      let extra = '';
      if (unlocked('orders')) extra += `<h4 class="j-sec">Inn Orders</h4>${ordersHtml()}`;
      extra += derbyHtml();
      if (unlocked('rumor')) extra += `<h4 class="j-sec">Rumor Board</h4>${rumorBoardHtml()}`;
      return `<div class="journal-note goals-head"><span>Today's goals — catch, explore and claim rewards. They refresh each day.</span><button class="btn-mini accent" data-claim-all ${readyCount ? '' : 'disabled'}>Claim all ready${readyCount ? ' (' + readyCount + ')' : ''}</button></div>${list}${extra}`;
    }
    if (tab === 'achievements') {
      const un = ACHIEVEMENTS.filter(a => state.ach[a.id]).length;
      const cards = ACHIEVEMENTS.map(a => {
        const ok = !!state.ach[a.id];
        return `<div class="ach-card ${ok ? 'unlocked' : ''}">
          <div class="ach-sym">${ok ? a.sym : '·'}</div>
          <div class="ach-body"><b>${a.name}</b><em>${a.desc}</em></div>
          ${ok ? '<span class="ach-tag">UNLOCKED</span>' : '<span class="ach-tag locked-tag">LOCKED</span>'}
        </div>`;
      }).join('');
      return `<div class="journal-note">${un} / ${ACHIEVEMENTS.length} achievements unlocked.</div><div class="ach-grid">${cards}</div>`;
    }
    if (tab === 'realms') {
      const rows = REALMS.map(r => {
        const totalInRealm = SPECIES_BY_REALM[r.id].length;
        const caught = SPECIES_BY_REALM[r.id].filter(sp => compHas(sp.id)).length;
        const done = !!state.milestones[r.id];
        const locked = state.level < r.level;
        const pct = Math.round(caught / totalInRealm * 100);
        return `<div class="realm-row ${done ? 'done' : ''} ${locked ? 'locked' : ''}">
          <div class="rr-main"><b>${r.name}</b><span>${locked ? 'Lv ' + r.level + ' required' : `${caught} / ${totalInRealm} species`}</span></div>
          <div class="rr-bar"><i style="width:${pct}%"></i></div>
          <div class="rr-status">${done ? 'COMPLETE ✓ +750c +500 XP' : (locked ? 'LOCKED' : `Catch all ${totalInRealm} for +750 coins & +500 XP`)}</div>
        </div>`;
      }).join('');
      const banner = state.completed
        ? `<div class="j-banner gold">✺ Atlas complete — every species discovered. You can replay the ending from Settings at any time.</div>`
        : `<div class="j-banner">Compendium: ${caughtCount()} / ${SPECIES.length} species discovered.</div>`;
      return banner + rows;
    }
    if (tab === 'creel') {
      const total = state.creel.reduce((s, i) => s + (i.coins || 0), 0);
      const cards = state.creel.map((it, idx) => {
        const sp = SPECIES_BY_ID[it.spId]; if (!sp) return '';
        const tier = TIERS[sp.tier], qual = QUALITIES[it.qIdx] || QUALITIES[0], v = VARIANTS[it.vIdx] || VARIANTS[0];
        return `<div class="creel-card">
          <canvas width="150" height="84" data-creel-thumb="${idx}"></canvas>
          <div class="creel-name" style="color:${tier.color}">${sp.name}${state.favourite === sp.id ? ' ★' : ''}</div>
          <div class="creel-meta">${fmtSize(it.size)} · ${fmtWeight(it.weight)} · ${qual.name}${v.id !== 'normal' ? ' · ' + v.name : ''}</div>
          <button class="btn-mini" data-sell-creel="${idx}">Sell +${fmt(it.coins)} c</button>
        </div>`;
      }).join('');
      return `${trapsHtml()}<div class="journal-note creel-head"><span>Creel: <b>${state.creel.length}</b> / ${CREEL_CAP} · total value <b class="gold">◆ ${fmt(total)}</b></span><button class="btn-mini" data-sell-all ${state.creel.length ? '' : 'disabled'}>Sell all</button></div>
        ${state.creel.length ? `<div class="creel-grid">${cards}</div>` : `<div class="journal-empty">Your Creel is empty. On a catch result, choose <b>Keep</b> to store it here — or <b>Release</b> for bonus XP and <b>Sell</b> for instant coins. Kept fish can also be used in Tackle Shop bait crafting and cooking.</div>`}`;
    }
    if (tab === 'postcards') {
      if (!state.postcards.length) return `<div class="journal-empty">No postcards yet. On any catch result, press <b>Save Postcard</b> to paint a snapshot into this album.</div>`;
      const cards = state.postcards.map((pc, i) => {
        const sp = SPECIES_BY_ID[pc.spId]; if (!sp) return '';
        return `<div class="postcard-card">
          <canvas width="300" height="200" data-postcard-thumb="${i}"></canvas>
          <div class="pc-meta"><b>${sp.name}</b><span>${fmtSize(pc.size)} · ${fmtWeight(pc.weight)}</span></div>
          <button class="btn-mini" data-dl-postcard="${i}">Download again</button>
        </div>`;
      }).join('');
      return `<div class="journal-note">Your postcard album holds up to 12 recent catches.</div><div class="postcard-grid">${cards}</div>`;
    }
    if (tab === 'log') {
      if (!state.log.length) return `<div class="journal-empty">Your fishing log is empty. Every catch records its size, quality, realm, spot, time and weather here.</div>`;
      const rows = state.log.map(l => {
        const sp = SPECIES_BY_ID[l.spId]; if (!sp) return '';
        const tier = TIERS[sp.tier], qual = QUALITIES[l.qIdx] || QUALITIES[0];
        const date = l.when ? new Date(l.when).toLocaleDateString() : '';
        return `<div class="log-row">
          <i class="dot" style="background:${tier.color}"></i>
          <div class="log-main"><b style="color:${tier.color}">${sp.name}${state.favourite === sp.id ? ' ★' : ''}</b><span>${fmtSize(l.size)} · ${fmtWeight(l.weight)} · ${qual.name} · ${fmt(l.coins)} c</span></div>
          <div class="log-where"><span>${(REALM_BY_ID[l.realm] || {}).name || ''} · ${l.spot || ''}</span><em>${l.tod || ''} · ${l.weather || ''}${date ? ' · ' + date : ''}</em></div>
        </div>`;
      }).join('');
      const pm = (state.pity && state.pity.mythic) || 0, ps = (state.pity && state.pity.shadow) || 0;
      return `<div class="journal-note">Most recent catches first. Drought counters — Mythic: <b>${pm}</b> catches · Shadow variant: <b>${ps}</b> catches (odds improve gradually).</div><div class="log-list">${rows}</div>`;
    }
    if (tab === 'cloud') return cloudBodyHtml();
    // settings
    const s = state.settings || {};
    const slider = (key, label) => `<label class="set-row"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round((s[key] != null ? s[key] : 0.5) * 100)}" data-vol="${key}"><b>${Math.round((s[key] != null ? s[key] : 0.5) * 100)}%</b></label>`;
    const rc = s.resultChoice || 'ask';
    const choiceOpts = [['ask', 'Ask each catch'], ['sell', 'Auto-sell repeated catches'], ['keep', 'Auto-keep repeated catches'], ['release', 'Auto-release repeated catches']]
      .map(([val, label]) => `<option value="${val}" ${rc === val ? 'selected' : ''}>${label}</option>`).join('');
    return `<div class="settings">
      <div class="set-group"><h4>Fishing comfort</h4>
        <label class="set-row"><span>After a repeat catch</span><select data-setting-choice>${choiceOpts}</select></label>
        <label class="set-check"><input type="checkbox" data-setting="autoSellCommon" ${s.autoSellCommon ? 'checked' : ''}><span><b>Auto-sell common catches</b><em>Repeated Common fish are sold immediately; new species still show the result card.</em></span></label>
        <label class="set-check"><input type="checkbox" data-setting="fastMode" ${s.fastMode ? 'checked' : ''}><span><b>Quick fishing</b><em>Shorter bite waits for grinding sessions.</em></span></label>
      </div>
      <div class="set-group"><h4>Audio</h4>
        ${slider('volMaster', 'Master volume')}${slider('volMusic', 'Music volume')}${slider('volSfx', 'Sound effects')}
      </div>
      <div class="set-group"><h4>Accessibility</h4>
        <label class="set-check"><input type="checkbox" data-setting="reducedMotion" ${s.reducedMotion ? 'checked' : ''}><span><b>Reduced motion</b><em>Fewer weather particles, no travel zoom or ambient leaps.</em></span></label>
        <label class="set-check"><input type="checkbox" data-setting="largeText" ${s.largeText ? 'checked' : ''}><span><b>Larger text</b><em>Increases HUD and menu text sizes.</em></span></label>
        <label class="set-check"><input type="checkbox" data-setting="highContrast" ${s.highContrast ? 'checked' : ''}><span><b>High contrast</b><em>Brighter borders and stronger contrast on UI panels.</em></span></label>
      </div>
      <div class="set-group"><h4>World</h4>
        <div class="set-row"><span>Time & weather: <b>${todInfo().name} · ${currentWeather().name}</b></span><button class="btn-mini" data-rest>Rest until next phase</button></div>
        ${state.completed ? '<div class="set-row"><span>Atlas complete</span><button class="btn-mini" data-replay-endgame>Replay ending</button></div>' : ''}
        <div class="set-row"><span>Display</span><button class="btn-mini" data-fullscreen>Toggle fullscreen</button></div>
      </div>
      <div class="set-group"><h4>Community</h4>
        <div class="set-row"><span>Playtesting, feedback and update pings — join the Alias Games Discord.</span><a class="btn-mini" href="https://discord.gg/as4nU8eVaw" target="_blank" rel="noopener noreferrer">Join Discord →</a></div>
      </div>
      <div class="set-group"><h4>Save data</h4>
        <div class="set-row"><span>Progress is stored locally in your browser.</span><span class="set-actions"><button class="btn-mini" data-export-save>Export save</button><label class="btn-mini file-btn">Import save<input type="file" id="importSave" accept=".json,application/json"></label><button class="btn-mini danger" data-reset-save>Reset save</button></span></div>
        <div class="set-row"><span>Cloud sync: <b>${cloudEsc(cloudStatusLabel())}</b>${cloud.user ? ' · ' + cloudEsc(cloud.user.email || cloud.user.id) : ''}</span><button class="btn-mini" data-open-cloud>Open Cloud Sync</button></div>
      </div>
    </div>`;
  }

  function journalHtml() {
    const allTabs = [['quests', 'Goals'], ['achievements', 'Achievements'], ['realms', 'Realms'], ['creel', 'Creel'], ['postcards', 'Postcards'], ['log', 'Log'], ['cloud', 'Cloud'], ['settings', 'Settings']];
    const tabs = allTabs.filter(([id]) => {
      if (id === 'achievements') return unlocked('achievements');
      if (id === 'realms') return unlocked('realmsTab');
      if (id === 'postcards') return unlocked('postcards');
      if (id === 'log') return unlocked('log');
      return true;
    });
    if (!tabs.some(([id]) => id === journalTab)) journalTab = 'quests';
    const tabBar = tabs.map(([id, name]) => `<button class="tab ${journalTab === id ? 'active' : ''}" data-journal-tab="${id}">${name}</button>`).join('');
    const fest = currentFestival();
    const seasonPart = unlocked('seasons') ? `${seasonInfo().name}${fest ? ' · ' + fest.name : ''} · ` : '';
    return `<div class="modal-head"><h2>Angler's Journal</h2><div class="head-note">${seasonPart}${todInfo().name} · ${currentWeather().name} · Lv ${state.level}</div><button class="xbtn" data-close>✕</button></div>
      <div class="tabs journal-tabs">${tabBar}</div>
      <div class="journal-body">${journalTabHtml(journalTab)}</div>`;
  }

  function sellCreelIndex(idx) {
    const it = state.creel[idx];
    if (!it) return;
    const sp = SPECIES_BY_ID[it.spId];
    state.creel.splice(idx, 1);
    state.coins += it.coins || 1;
    state.stats.sold = (state.stats.sold || 0) + 1;
    Sound.play('coin');
    toast(`Sold ${sp ? sp.name : 'fish'} for ${fmt(it.coins || 1)} coins`, 'gold');
    checkAchievements(); save(); updateHud();
  }

  function decorateJournal() {
    sheet.querySelectorAll('[data-journal-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (journalTab === btn.dataset.journalTab) return;
        journalTab = btn.dataset.journalTab;
        Sound.play('click');
        refreshJournal();
      });
    });
    sheet.querySelectorAll('canvas[data-creel-thumb]').forEach(cv => {
      const it = state.creel[parseInt(cv.dataset.creelThumb, 10)];
      const sp = it && SPECIES_BY_ID[it.spId];
      if (sp) Art.drawFishInto(cv.getContext('2d'), sp, 0, 0, cv.width, cv.height);
    });
    sheet.querySelectorAll('canvas[data-postcard-thumb]').forEach(cv => {
      const pc = state.postcards[parseInt(cv.dataset.postcardThumb, 10)];
      const res = pc && postcardRes(pc);
      if (!res) return;
      try {
        const full = buildPostcard(res);
        cv.getContext('2d').drawImage(full, 0, 0, cv.width, cv.height);
      } catch (e) { /* ignore */ }
    });
    sheet.querySelectorAll('[data-claim-quest]').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = state.quests[parseInt(btn.dataset.claimQuest, 10)];
        if (!q || !q.done || q.claimed) return;
        q.claimed = true;
        state.coins += q.rewardCoins;
        addXp(q.rewardXp);
        Sound.play('coin');
        toast(`Claimed: ${q.text}!`, 'gold');
        checkAchievements(); save(); updateHud(); refreshJournal();
      });
    });
    const claimAllBtn = sheet.querySelector('[data-claim-all]');
    if (claimAllBtn) claimAllBtn.addEventListener('click', () => { claimAllReady(); refreshJournal(); });
    sheet.querySelectorAll('[data-claim-order]').forEach(btn => {
      btn.addEventListener('click', () => {
        claimOrder(parseInt(btn.dataset.claimOrder, 10));
        refreshJournal();
      });
    });
    const startDerbyBtn = sheet.querySelector('[data-start-derby]');
    if (startDerbyBtn) startDerbyBtn.addEventListener('click', () => { Sound.play('click'); startDerby(); });
    const refreshBoardBtn = sheet.querySelector('[data-derby-refresh]');
    if (refreshBoardBtn) refreshBoardBtn.addEventListener('click', () => { Sound.play('click'); refreshDerbyBoard(); });
    const setTrapBtn = sheet.querySelector('[data-set-trap]');
    if (setTrapBtn) setTrapBtn.addEventListener('click', () => { Sound.play('click'); setTrap(); });
    sheet.querySelectorAll('[data-collect-trap]').forEach(btn => {
      btn.addEventListener('click', () => { Sound.play('reel'); collectTrap(parseInt(btn.dataset.collectTrap, 10)); });
    });
    sheet.querySelectorAll('[data-sell-creel]').forEach(btn => {
      btn.addEventListener('click', () => {
        sellCreelIndex(parseInt(btn.dataset.sellCreel, 10));
        refreshJournal();
      });
    });
    const sellAll = sheet.querySelector('[data-sell-all]');
    if (sellAll) sellAll.addEventListener('click', () => {
      if (!state.creel.length) return;
      let sum = 0;
      for (const it of state.creel) sum += it.coins || 1;
      const n = state.creel.length;
      state.creel = [];
      state.coins += sum;
      state.stats.sold = (state.stats.sold || 0) + n;
      Sound.play('coin');
      toast(`Sold ${n} fish for ${fmt(sum)} coins`, 'gold');
      checkAchievements(); save(); updateHud(); refreshJournal();
    });
    sheet.querySelectorAll('[data-dl-postcard]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pc = state.postcards[parseInt(btn.dataset.dlPostcard, 10)];
        const res = pc && postcardRes(pc);
        if (!res) return;
        try {
          const c = buildPostcard(res);
          const a = document.createElement('a');
          a.download = 'anglers-atlas-' + res.sp.id + '.png';
          a.href = c.toDataURL('image/png');
          document.body.appendChild(a); a.click(); a.remove();
          toast('Postcard downloaded!', 'cyan'); Sound.play('click');
        } catch (e) { toast('Could not download postcard.', 'warn'); }
      });
    });
    // settings controls
    sheet.querySelectorAll('input[data-vol]').forEach(inp => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.vol;
        const val = clamp(parseInt(inp.value, 10) || 0, 0, 100) / 100;
        state.settings[key] = val;
        const lab = inp.parentNode && inp.parentNode.querySelector('b');
        if (lab) lab.textContent = Math.round(val * 100) + '%';
        applySettings(); save();
      });
    });
    sheet.querySelectorAll('input[data-setting]').forEach(inp => {
      inp.addEventListener('change', () => {
        state.settings[inp.dataset.setting] = !!inp.checked;
        applySettings(); save(); Sound.play('click');
      });
    });
    const choiceSel = sheet.querySelector('select[data-setting-choice]');
    if (choiceSel) choiceSel.addEventListener('change', () => {
      state.settings.resultChoice = choiceSel.value;
      save(); Sound.play('click');
    });
    const restBtn = sheet.querySelector('[data-rest]');
    if (restBtn) restBtn.addEventListener('click', () => { restToNextPhase(); refreshJournal(); });
    const replayBtn = sheet.querySelector('[data-replay-endgame]');
    if (replayBtn) replayBtn.addEventListener('click', () => { closeModal(); showEndgame(); });
    const fsBtn = sheet.querySelector('[data-fullscreen]');
    if (fsBtn) fsBtn.addEventListener('click', () => { Sound.play('click'); toggleFullscreen(); });
    const expBtn = sheet.querySelector('[data-export-save]');
    if (expBtn) expBtn.addEventListener('click', () => { Sound.play('click'); exportSave(); });
    const impInp = document.getElementById('importSave');
    if (impInp) impInp.addEventListener('change', () => { importSaveFile(impInp.files && impInp.files[0]); });
    const resetBtn = sheet.querySelector('[data-reset-save]');
    if (resetBtn) resetBtn.addEventListener('click', () => { Sound.play('click'); resetSave(); });
    const openCloud = sheet.querySelector('[data-open-cloud]');
    if (openCloud) openCloud.addEventListener('click', () => { journalTab = 'cloud'; Sound.play('click'); refreshJournal(); });
    // cloud sync controls
    const cloudEmail = document.getElementById('cloudEmail');
    if (cloudEmail) {
      cloudEmail.addEventListener('input', () => { cloud.emailDraft = cloudEmail.value; });
    }
    const cloudForm = document.getElementById('cloudForm');
    if (cloudForm) cloudForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('cloudEmail');
      const email = (inp && inp.value || cloud.emailDraft || '').trim();
      cloud.emailDraft = email;
      cloudSendMagicLink(email);
    });
    const cloudOAuthBtn = sheet.querySelector('[data-cloud-oauth]');
    if (cloudOAuthBtn) cloudOAuthBtn.addEventListener('click', () => { Sound.play('click'); cloudOAuth('discord'); });
    const cloudSyncBtn = sheet.querySelector('[data-cloud-sync]');
    if (cloudSyncBtn) cloudSyncBtn.addEventListener('click', () => { Sound.play('click'); cloudSyncNow(); });
    const cloudSignOutBtn = sheet.querySelector('[data-cloud-signout]');
    if (cloudSignOutBtn) cloudSignOutBtn.addEventListener('click', () => { Sound.play('click'); cloudSignOut(); });
    const cloudUseBtn = sheet.querySelector('[data-cloud-use-cloud]');
    if (cloudUseBtn) cloudUseBtn.addEventListener('click', () => { cloudUseCloudSave(); });
    const cloudUploadBtn = sheet.querySelector('[data-cloud-upload]');
    if (cloudUploadBtn) cloudUploadBtn.addEventListener('click', () => { cloudUploadLocalSave(); });
  }

  function refreshJournal() {
    if (modalOpen !== 'journal') return;
    sheet.innerHTML = journalHtml();
    decorateJournal();
    sheet.scrollTop = 0;
  }
  function openJournal(tab) {
    if (transition) return;
    if (!unlocked('journal')) { toast(`The Journal unlocks at Lv ${UNLOCK_BY_ID.journal.level}.`, 'warn'); return; }
    if (tab) journalTab = tab;
    if (modalOpen === 'journal') { refreshJournal(); return; }
    openModal('journal', journalHtml());
    decorateJournal();
  }

  /* ------------------------------------------------------------
     TACKLE SHOP
     ------------------------------------------------------------ */
  function shopHtml() {
    const visibleRodIndices = RODS.map((_, i) => i).filter(i => i <= state.rod + 1);
    const rods = RODS.map((r, i) => {
      const owned = i <= state.rod;
      const isNext = i === state.rod + 1;
      let action;
      if (owned) action = `<span class="owned ${i === state.rod ? 'active' : ''}">${i === state.rod ? 'EQUIPPED' : 'OWNED'}</span>`;
      else if (!isNext) action = `<span class="locked">Buy the previous rod first</span>`;
      else {
        const can = state.level >= r.level && state.coins >= r.cost;
        action = `<button class="buy ${can ? '' : 'disabled'}" data-buy-rod="${i}">${fmt(r.cost)} c${state.level < r.level ? ` · Lv ${r.level}` : ''}</button>`;
      }
      return `<div class="shop-item ${owned ? 'owned' : ''}">
        <div class="si-head"><b>${r.name}</b>${action}</div>
        <div class="si-desc">${r.desc}</div>
        <div class="si-stats"><span>Fight ease +${Math.round(r.ease * 100)}%</span><span>Quality +${Math.round(r.quality * 100)}%</span><span>Luck +${Math.round(r.luck * 100)}%</span></div>
      </div>`;
    }).filter((_, i) => visibleRodIndices.includes(i)).join('');
    const moreRods = RODS.length - visibleRodIndices.length;
    const visibleBaits = BAITS.filter(b => state.baits.includes(b.id) || b.level <= state.level);
    const moreBaits = BAITS.length - visibleBaits.length;
    const baits = visibleBaits.map(b => {
      const owned = state.baits.includes(b.id);
      const active = state.bait === b.id;
      let btn;
      if (owned) btn = `<button class="${active ? 'owned active' : 'owned'}" data-select-bait="${b.id}">${active ? 'SELECTED' : 'SELECT'}</button>`;
      else {
        const can = state.level >= b.level && state.coins >= b.cost;
        btn = `<button class="buy ${can ? '' : 'disabled'}" data-buy-bait="${b.id}">${fmt(b.cost)} c${state.level < b.level ? ` · Lv ${b.level}` : ''}</button>`;
      }
      return `<div class="shop-item bait-item ${active ? 'active' : ''}">
        <div class="si-head"><b><i class="dot" style="background:${b.color}"></i>${b.name}</b>${btn}</div>
        <div class="si-desc">${b.desc}</div>
      </div>`;
    }).join('');
    const modEff = { line: l => `Fight ease +${l * 12}%`, hook: l => `Bite window +${l * 12}%`, float: l => `Bite wait -${l * 8}%` };
    const mods = MOD_DEFS.map(m => {
      const lvl = modLevel(m.id), maxed = lvl >= m.tiers.length;
      let action;
      if (maxed) action = `<span class="owned active">MAXED</span>`;
      else {
        const next = m.tiers[lvl];
        const can = state.level >= next.level && state.coins >= next.cost;
        action = `<button class="buy ${can ? '' : 'disabled'}" data-buy-mod="${m.id}">${fmt(next.cost)} c${state.level < next.level ? ` · Lv ${next.level}` : ''}</button>`;
      }
      return `<div class="shop-item mod-item ${maxed ? 'owned' : ''}">
        <div class="si-head"><b>${m.name} <small class="mod-tier">T${lvl}/${m.tiers.length}</small></b>${action}</div>
        <div class="si-desc">${m.desc}</div>
        <div class="si-stats"><span>${modEff[m.id](lvl)}</span></div>
      </div>`;
    }).join('');
    const creelFish = state.creel.length;
    const crafts = CRAFT_RECIPES.map(rec => {
      const count = (state.buffs && state.buffs[rec.id]) | 0;
      const can = creelFish >= 1 && state.coins >= rec.cost;
      return `<div class="shop-item craft-item ${count > 0 ? 'active' : ''}">
        <div class="si-head"><b>${rec.sym} ${rec.name} <small class="mod-tier">×${count}</small></b><button class="buy ${can ? '' : 'disabled'}" data-craft="${rec.id}">${rec.cost} c + 1 fish</button></div>
        <div class="si-desc">${rec.desc} Uses one fish from your Creel (${creelFish}/${CREEL_CAP}).</div>
      </div>`;
    }).join('');
    const dishes = COOK_RECIPES.map(rec => {
      const count = (state.buffs && state.buffs[rec.buff]) | 0;
      const hasFish = state.creel.some(it => ((it.qIdx || 0) >= rec.minQ));
      const can = hasFish && state.coins >= rec.cost;
      return `<div class="shop-item craft-item ${count > 0 ? 'active' : ''}">
        <div class="si-head"><b>${rec.sym} ${rec.name} <small class="mod-tier">×${count}</small></b><button class="buy ${can ? '' : 'disabled'}" data-cook="${rec.id}">${rec.cost} c + ${QUALITIES[rec.minQ].name}+ fish</button></div>
        <div class="si-desc">${rec.desc}</div>
      </div>`;
    }).join('');
    const skills = STYLE_SKILLS.map(sk => `<button class="decor-btn ${state.styleSkill === sk.id ? 'active' : ''}" data-style-skill="${sk.id}">${sk.name}</button>`).join('');
    const third = [];
    if (unlocked('upgrades')) third.push(`<h4>Rod Upgrades</h4>${mods}`);
    if (unlocked('craft')) third.push(`<h4>Craft Bait</h4>${crafts}`);
    if (unlocked('cooking')) third.push(`<h4>Cook Dishes</h4>${dishes}`);
    if (unlocked('techniques')) third.push(`<h4>Technique</h4><div class="tank-decor">${skills}</div><div class="si-desc">${activeStyleSkill().desc}</div>`);
    const creelNote = unlocked('creel') ? ` · Creel ${creelFish}/${CREEL_CAP}` : '';
    return `<div class="modal-head"><h2>Tackle Shop</h2><div class="head-note gold">◆ ${fmt(state.coins)} coins${creelNote}</div><button class="xbtn" data-close>✕</button></div>
      <div class="shop-cols">
        <div class="shop-col"><h4>Rods</h4>${rods}${moreRods > 0 ? `<div class="journal-note">${moreRods} more rod${moreRods > 1 ? 's' : ''} unlock as you level and explore.</div>` : ''}</div>
        <div class="shop-col"><h4>Bait <small>— unlock once, use forever</small></h4>${baits}${moreBaits > 0 ? `<div class="journal-note">${moreBaits} more bait${moreBaits > 1 ? 's' : ''} unlock with new realms.</div>` : ''}</div>
        ${third.length ? `<div class="shop-col">${third.join('')}</div>` : ''}
      </div>`;
  }
  function refreshShop() {
    sheet.innerHTML = shopHtml();
    sheet.scrollTop = 0;
    decorateShop();
  }
  function openShop() {
    if (modalOpen === 'shop') { refreshShop(); return; }
    openModal('shop', shopHtml());
    decorateShop();
  }
  function decorateShop() {
    sheet.querySelectorAll('[data-buy-rod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.dataset.buyRod, 10);
        const r = RODS[i];
        if (!r) return;
        if (i !== state.rod + 1) { toast('Buy rods in order.', 'warn'); return; }
        if (state.level < r.level) { toast(`Requires Lv ${r.level}.`, 'warn'); return; }
        if (state.coins < r.cost) { toast('Not enough coins.', 'warn'); return; }
        state.coins -= r.cost; state.rod = i;
        Sound.play('coin'); toast(`Equipped ${r.name}!`, 'gold');
        save(); updateHud(); refreshShop();
      });
    });
    sheet.querySelectorAll('[data-buy-bait]').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = BAITS.find(x => x.id === btn.dataset.buyBait);
        if (!b) return;
        if (state.baits.includes(b.id)) return;
        if (state.level < b.level) { toast(`Requires Lv ${b.level}.`, 'warn'); return; }
        if (state.coins < b.cost) { toast('Not enough coins.', 'warn'); return; }
        state.coins -= b.cost; state.baits.push(b.id); state.bait = b.id;
        Sound.play('coin'); toast(`Unlocked and selected: ${b.name}`, 'gold');
        save(); updateHud(); refreshShop();
      });
    });
    sheet.querySelectorAll('[data-select-bait]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.bait = btn.dataset.selectBait; save(); updateHud(); refreshShop();
        Sound.play('click');
      });
    });
    sheet.querySelectorAll('[data-buy-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = MOD_DEFS.find(x => x.id === btn.dataset.buyMod);
        if (!m) return;
        const lvl = modLevel(m.id);
        if (lvl >= m.tiers.length) return;
        const next = m.tiers[lvl];
        if (state.level < next.level) { toast(`Requires Lv ${next.level}.`, 'warn'); return; }
        if (state.coins < next.cost) { toast('Not enough coins.', 'warn'); return; }
        state.coins -= next.cost;
        state.mods[m.id] = lvl + 1;
        Sound.play('coin');
        toast(`${m.name} upgraded to tier ${lvl + 1}!`, 'gold');
        checkAchievements(); save(); updateHud(); refreshShop();
      });
    });
    sheet.querySelectorAll('[data-craft]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = CRAFT_RECIPES.find(x => x.id === btn.dataset.craft);
        if (!rec) return;
        if (state.creel.length < 1) { toast('Keep a fish in your Creel first to craft bait.', 'warn'); return; }
        if (state.coins < rec.cost) { toast('Not enough coins.', 'warn'); return; }
        state.coins -= rec.cost;
        state.creel.shift();
        state.buffs[rec.id] = ((state.buffs[rec.id] | 0) + 4);
        Sound.play('coin');
        toast(`Crafted ${rec.name}! (${state.buffs[rec.id]} casts ready)`, 'gold');
        checkAchievements(); save(); updateHud(); refreshShop();
      });
    });
    sheet.querySelectorAll('[data-cook]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = COOK_RECIPES.find(x => x.id === btn.dataset.cook);
        if (!rec) return;
        const idx = state.creel.findIndex(it => ((it.qIdx || 0) >= rec.minQ));
        if (idx < 0) { toast(`Needs a ${QUALITIES[rec.minQ].name} or better fish in your Creel.`, 'warn'); return; }
        if (state.coins < rec.cost) { toast('Not enough coins.', 'warn'); return; }
        state.coins -= rec.cost;
        state.creel.splice(idx, 1);
        state.buffs[rec.buff] = ((state.buffs[rec.buff] | 0) + rec.amount);
        Sound.play('coin');
        toast(`Cooked ${rec.name}! ${rec.amount} buff uses ready.`, 'gold');
        checkAchievements(); save(); updateHud(); refreshShop();
      });
    });
    sheet.querySelectorAll('[data-style-skill]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sk = STYLE_SKILLS.find(x => x.id === btn.dataset.styleSkill);
        if (!sk || state.styleSkill === sk.id) return;
        state.styleSkill = sk.id;
        Sound.play('click');
        toast(`Technique: ${sk.name} — ${sk.desc}`, 'cyan');
        save(); updateHud(); refreshShop();
      });
    });
  }

  /* ------------------------------------------------------------
     HELP
     ------------------------------------------------------------ */
  function helpHtml() {
    const styleRows = Object.keys(STYLES).map(k => {
      const s = STYLES[k];
      const ok = state.level >= s.level;
      return `<div class="help-style ${ok ? '' : 'locked'}"><b>${s.name}</b><span>Lv ${s.level}${ok ? ' ✓' : ''}</span><em>${s.blurb}</em></div>`;
    }).join('');
    return `<div class="modal-head"><h2>How to Fish</h2><button class="xbtn" data-close>✕</button></div>
      <div class="help">
        <p class="help-goal"><b>The goal:</b> catch all ${SPECIES.length} species across ${REALMS.length} worlds and complete the Compendium.</p>
        <ol class="help-steps">
          <li><b>Pick a bait</b> on the bottom rail. Each fish prefers a specific bait — check the Compendium for hotspots.</li>
          <li><b>Hold mouse / SPACE</b> on the water to charge a cast, then release. Release too early and the cast <b>underthrows</b>; hold too long and it <b>overthrows</b> — both fail. The red ends of the bar are the danger zones. Short casts reach the <b>Shallows</b>, medium the <b>Midwater</b>, long casts the <b>Deep</b>. Rarer fish live deeper.</li>
          <li>Wait for the bite. When <b>!</b> appears, <b>click / SPACE</b> fast to set the hook. Rarer fish sometimes <b>double-bite</b> — you will see <b>DOUBLE BITE!</b> and have to set the hook twice.</li>
          <li>Win the minigame to land the fish. Its style depends on the species, and its difficulty scales with fish tier, realm and your level + rod.</li>
          <li><b>Bait types</b> matter: each fish lists its preferred bait in the Compendium (even before you catch it). Commons and uncommons split across the realm's two baits, rares prefer the realm's secondary bait, legendaries prefer its primary bait, and <b>mythics only bite Spirit Bait</b>.</li>
          <li><b>Read the water:</b> time of day, weather, your current spot (the SPOT chip on the bait rail) and glowing feeding rings all shift what bites. Floating lily pads, rocks, kelp and driftwood can snag a cast — tap / press SPACE to free the line.</li>
          <li><b>Choose what happens to a catch:</b> <b>Sell</b> for coins, <b>Keep</b> it in your Creel to sell or use in bait crafting/cooking, or <b>Release</b> it for bonus XP. The <b>Journal</b> holds daily goals, inn orders, the Daily Derby, achievements, realm milestones, your Creel, postcard album, fishing log and settings.</li>
          <li><b>Work the water:</b> while waiting, <b>tap / SPACE to twitch the lure</b> — shadows drift closer (bigger shadows mean rarer fish) and a hot lure can re-roll a better bite. Deep casts can trigger a <b>trawl school</b> for bonus fish. In <b>Hoarfrost Reach</b>, the third spot is a <b>Cut Ice Hole</b>: bites are twice as fast, but the hole freezes over in 18s.</li>
          <li><b>Systems around the water:</b> seasons and festival tides shift fish preferences and XP; set <b>crab pots</b> in the Creel tab for passive catches; cook dishes and pick a rod <b>Technique</b> in the Tackle Shop; collect nursery roe from the Fish Tank; compete in the 60-second <b>Daily Derby</b> and its shared leaderboard.</li>
        </ol>
        <h3>Techniques</h3>
        <div class="help-styles">${styleRows}</div>
        <p class="help-foot">Everything is playable with mouse or touch alone — Song of the Catch has on-screen ◀ ▶ ● buttons, and the keyboard shortcuts (←/→ or A/D, SPACE) still work too. Coins buy rods, permanent bait unlocks, rod upgrades and crafted bait; progress saves automatically. Press ESC to close menus. Sound on/off is the ♪ button. The <b>Tank</b> is a quiet corner where your catches swim (with decorations), each result card can be saved as a postcard, and Settings has volume, accessibility, fullscreen and save import/export.</p>
        <p class="help-community">Want to test new builds early and share feedback? <a class="discord-link" href="https://discord.gg/as4nU8eVaw" target="_blank" rel="noopener noreferrer">Join the Alias Games Discord →</a></p>
      </div>`;
  }
  function openHelp(lock) {
    openModal('help', helpHtml(), lock);
  }
  function welcomeHtml() {
    return `<div class="modal-head"><h2>Welcome, Angler</h2><button class="xbtn" data-close>✕</button></div>
      <div class="welcome">
        <p>You found the old dock. Here is all you need to start:</p>
        <ol class="help-steps">
          <li><b>Hold mouse / SPACE</b> on the water, then release in the sweet spot to cast.</li>
          <li>Wait for the <b>!</b>, then <b>click / SPACE</b> to set the hook.</li>
          <li>Win the short fishing minigame to land your catch.</li>
        </ol>
        <p class="welcome-note">More tools — Creel, spots, seasons, tank, derby and more — unlock a few at a time as you level up. Press <b>?</b> anytime for the full guide.</p>
        <p class="welcome-community">Playtesting new builds? <a class="discord-link" href="https://discord.gg/as4nU8eVaw" target="_blank" rel="noopener noreferrer">Join the Alias Games Discord →</a></p>
        <button class="primary" data-close>Let's fish!</button>
      </div>`;
  }
  function openWelcome() {
    openModal('welcome', welcomeHtml(), true);
  }

  /* ------------------------------------------------------------
     UPDATE PLAY
     ------------------------------------------------------------ */
  function updatePlay(dt) {
    if (mode === 'charge') {
      chargeT += dt;
      power = clamp(chargeT / 0.85, 0.05, 1);
    } else if (mode === 'cast') {
      castT += dt;
      if (castT >= 0.55) landCast();
    } else if (mode === 'tangle') {
      if (tangle) {
        tangle.t -= dt;
        if (bobber) bobber.dip = 4 + Math.sin(time * 22) * 1.4;
        if (tangle.t <= 0) finishTangle();
      } else { mode = 'idle'; }
    } else if (mode === 'wait') {
      if (bobber) bobber.dip = Math.max(0, bobber.dip - dt * 26);
      if (lureShadows.length && bobber) {
        for (const sh of lureShadows) {
          const tx = bobber.x + (sh.target ? -24 : 26) + Math.sin(time * 1.2 + sh.phase) * 22;
          const ty = bobber.y + 18 + Math.cos(time * 0.9 + sh.phase) * 8;
          sh.x += (tx - sh.x) * Math.min(1, dt * (sh.target ? 1.2 : 0.7));
          sh.y += (ty - sh.y) * Math.min(1, dt * 1.1);
          sh.spr.x = sh.x; sh.spr.y = sh.y;
          sh.spr.alpha = (sh.target ? 0.5 : 0.27) + Math.sin(time * 2 + sh.phase) * 0.05;
          sh.spr.rotation = Math.sin(time * 1.4 + sh.phase) * 0.05;
        }
      }
      lureHeat = Math.max(0, lureHeat - dt * 0.035);
      if (iceT > 0) {
        iceT -= dt;
        if (iceT <= 0) {
          mode = 'after'; afterT = 0.7; bobber = null; pending = null; pendingExtras = [];
          pendingDouble = false; biteStage = 0; waitHotspot = null; clearLureShadows();
          Sound.play('miss');
          toast('The ice hole froze over — recast before it closes!', 'warn');
          return;
        }
      }
      waitT -= dt;
      if (nibbles.length && waitT <= nibbles[0]) {
        nibbles.shift();
        if (bobber) {
          bobber.dip = 7;
          ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.7, maxR: 32 });
          spawnSplash(bobber.x, bobber.y, 3, 0xdff6ff, 0.35);
        }
        Sound.play('nibble');
      }
      if (waitT <= 0) startBite();
    } else if (mode === 'bite') {
      biteT -= dt;
      if (bobber) bobber.dip = 13 + Math.sin(time * 26) * 1.5;
      if (biteT <= 0) missBite();
    } else if (mode === 'fight') {
      fightTime += dt;
      if (mini) {
        mini.update(dt);
        if (mini.finished) resolveFight();
      }
      if (mode === 'fight') {
        fightBubbleT -= dt;
        if (fightBubbleT <= 0 && hookedSprite) {
          fightBubbleT = 0.2;
          splashes.push({
            x: hookedSprite.x + (Math.random() - 0.5) * 70, y: hookedAnchorY(bobber ? bobber.y : 372) + Math.random() * 26,
            vx: (Math.random() - 0.5) * 20, vy: -(18 + Math.random() * 34), life: 0.8, max: 0.8,
            col: 0xa8ecff, size: 1.6 + Math.random() * 2.6, grav: -30
          });
        }
      }
    } else if (mode === 'after') {
      afterT -= dt;
      if (afterT <= 0) { mode = 'idle'; }
    }
  }

  /* ------------------------------------------------------------
     RENDER PLAY
     ------------------------------------------------------------ */
  function updateRod(dt) {
    let target = -0.95, lenTarget = Art.ROD_LEN;
    if (mode === 'charge') { target = -1.28; lenTarget = Art.ROD_LEN * (1 - 0.13 * power); }
    else if (mode === 'cast') { target = -0.45; }
    else if (mode === 'wait') { target = -1.02 + Math.sin(time * 1.2) * 0.02; }
    else if (mode === 'bite') { target = -1.08 + Math.sin(time * 30) * 0.03; }
    else if (mode === 'fight') { target = -0.78 + Math.sin(time * 3.1) * 0.05; }
    rodAngle += (target - rodAngle) * Math.min(1, dt * 12);
    rodLenCur += (lenTarget - rodLenCur) * Math.min(1, dt * 10);
    tipPos.x = L.hand.x + Math.cos(rodAngle) * rodLenCur;
    tipPos.y = L.hand.y + Math.sin(rodAngle) * rodLenCur;
  }

  function drawRod(g) {
    const hand = L.hand;
    const dx = tipPos.x - hand.x, dy = tipPos.y - hand.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bend = mode === 'fight' ? 16 + Math.sin(time * 9) * 6 : mode === 'charge' ? 8 + power * 26 : 10;
    const cx = (hand.x + tipPos.x) / 2 + nx * bend;
    const cy = (hand.y + tipPos.y) / 2 + ny * bend;
    g.moveTo(hand.x, hand.y); g.quadraticCurveTo(cx, cy, tipPos.x, tipPos.y);
    g.stroke({ width: 6, color: 0x241710, alpha: 0.96, cap: 'round' });
    g.moveTo(hand.x, hand.y); g.quadraticCurveTo(cx, cy, tipPos.x, tipPos.y);
    g.stroke({ width: 2.4, color: 0xc0925a, alpha: 0.95, cap: 'round' });
    g.circle(hand.x - 4, hand.y + 7, 7).fill({ color: 0x16100b, alpha: 1 });
    g.circle(hand.x - 4, hand.y + 7, 3.4).fill({ color: 0x93a7bc, alpha: 1 });
    g.circle(tipPos.x, tipPos.y, 3.2).fill({ color: 0xffd166, alpha: 0.95 });
  }

  function drawBobber(g, x, y) {
    g.moveTo(x, y - 22).lineTo(x, y - 7).stroke({ width: 2.4, color: 0xf2f5f8, alpha: 0.9, cap: 'round' });
    g.circle(x, y, 9).fill({ color: 0xf2f5f8, alpha: 1 });
    g.moveTo(x - 9, y); g.arc(x, y, 9, Math.PI, Math.PI * 2); g.closePath(); g.fill({ color: 0xff4757, alpha: 1 });
    g.circle(x, y, 9).stroke({ width: 1.5, color: 0x1a2430, alpha: 0.65 });
    g.circle(x - 3, y - 3.5, 2.2).fill({ color: 0xffffff, alpha: 0.85 });
  }

  function drawLine(g, x0, y0, x1, y1, sag) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag;
    g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1);
    g.stroke({ width: 1.6, color: 0xe8f4ff, alpha: 0.6, cap: 'round' });
  }

  function renderPlay(dt) {
    updateRod(dt);
    const g = hudGfx; g.clear();

    const horizon = L.horizon;
    const sceneL = L.sceneL, sceneR = L.sceneR;
    const tod = todInfo(), wx = currentWeather();
    // time-of-day + weather tint over the whole scene
    const sceneW = L.sceneR - L.sceneL, sceneH = L.sceneB - L.sceneT;
    if (tod.tintA > 0) g.rect(sceneL, L.sceneT, sceneW, sceneH).fill({ color: parseInt(tod.tint.slice(1), 16), alpha: tod.tintA });
    if (wx.tintA > 0) g.rect(sceneL, L.sceneT, sceneW, sceneH).fill({ color: parseInt(wx.tint.slice(1), 16), alpha: wx.tintA });
    if (wx.rain > 0) {
      for (let i = 0; i < 46; i++) {
        const rx = sceneL + ((i * 137.5 + time * 260) % sceneW);
        const ry = L.sceneT + ((i * 97.3 + time * 520) % sceneH);
        g.moveTo(rx, ry); g.lineTo(rx - 7, ry + 24);
      }
      g.stroke({ width: 1.3, color: 0xcfe8ff, alpha: 0.16 + wx.rain * 0.14 });
    }
    if (spotFx > 0) spotFx = Math.max(0, spotFx - dt);
    // wilder spot: animated fireflies and drifting mist over the water
    const spotNow = currentSpot();
    if (spotNow.idx === 1) {
      for (let i = 0; i < 3; i++) {
        const mx = sceneL + ((time * 9 + i * sceneW / 3) % sceneW);
        g.ellipse(mx, horizon + 28 + i * 18, 130, 13).fill({ color: glowNum, alpha: 0.045 });
      }
      const fireH = Math.max(80, Math.min(360, sceneH * 0.55));
      for (let i = 0; i < 16; i++) {
        const fx = sceneL + ((i * 173.3 + Math.sin(time * 0.35 + i * 1.4) * 70 + time * 12) % sceneW + sceneW) % sceneW;
        const fy = horizon + 44 + ((i * 97.7) % fireH) + Math.sin(time * 0.8 + i * 1.7) * 9;
        const a = 0.35 + 0.35 * Math.sin(time * 2.1 + i * 1.3);
        g.circle(fx, fy, 1.5 + (i % 3) * 0.7).fill({ color: 0xd8ffe8, alpha: Math.max(0.05, a) });
      }
    }
    if (spotNow.ice && (mode === 'wait' || mode === 'bite' || mode === 'fight')) {
      g.ellipse(sceneL + sceneW * 0.5, horizon + 120 + Math.sin(time * 0.8) * 4, sceneW * 0.42, 40).stroke({ width: 2, color: 0xd6fbff, alpha: 0.16 });
    }
    if (spotFx > 0) {
      const p = spotFx / 0.7;
      g.rect(sceneL, L.sceneT, sceneW, sceneH).fill({ color: spotNow.idx ? 0xb8ffe0 : 0xffe8b0, alpha: p * 0.12 });
    }
    // water shimmer
    const shimmerN = L.portrait ? 6 : 5;
    for (let i = 0; i < shimmerN; i++) {
      const y = horizon + 46 + i * 82 + Math.sin(time * 0.6 + i * 1.3) * 6;
      if (y > L.sceneB + 40) break;
      g.moveTo(sceneL, y);
      for (let x = sceneL; x <= sceneR; x += 160) g.lineTo(x, y + Math.sin(x * 0.006 + time * 0.7 + i) * 7);
      g.stroke({ width: 2 + (i % 2) * 1.5, color: accentNum, alpha: 0.05 });
    }

    // Depth guide lines are onboarding only: first realm (Mossbank Millpond) only.
    const firstRealm = realm.index === 0;
    const showZones = firstRealm && (mode === 'idle' || mode === 'charge' || mode === 'cast' || mode === 'wait' || mode === 'bite');
    // depth dividers
    if (showZones) {
      const divs = L.portrait ? [castTarget(0.34).x, castTarget(0.67).x] : [X_DIV1, X_DIV2];
      const gy0 = L.portrait ? horizon + 30 : HORIZON + 26;
      const gy1 = L.portrait ? horizon + 330 : 636;
      for (const dx of divs) {
        for (let y = gy0; y < gy1; y += 28) { g.moveTo(dx, y); g.lineTo(dx, y + 12); }
        g.stroke({ width: 2, color: accentNum, alpha: 0.17 });
      }
    }

    // ripples
    for (const r of ripples) {
      const p = clamp(r.t / r.max, 0, 1);
      const rx = 10 + p * r.maxR;
      g.ellipse(r.x, r.y, rx, rx * 0.36).stroke({ width: 2.2, color: 0xdff6ff, alpha: (1 - p) * 0.55 });
    }
    // splash particles
    for (const s of splashes) {
      g.circle(s.x, s.y, s.size * clamp(s.life / s.max, 0, 1)).fill({ color: s.col, alpha: clamp(s.life / s.max, 0, 1) * 0.9 });
    }

    // visible snags / environmental hazards
    for (const s of snags) {
      const sy = s.y + Math.sin(time * 1.1 + s.ph) * 2;
      if (s.type === 'lily') {
        g.ellipse(s.x, sy, s.r * 1.15, s.r * 0.4).fill({ color: 0x3f7a52, alpha: 0.85 });
        g.ellipse(s.x + 6, sy - 3, s.r * 0.7, s.r * 0.25).fill({ color: 0x559668, alpha: 0.6 });
        g.circle(s.x - 5, sy - 4, 4).fill({ color: 0xffc2e8, alpha: 0.9 });
      } else if (s.type === 'rock') {
        g.ellipse(s.x, sy + 3, s.r * 0.8, s.r * 0.52).fill({ color: 0x4d5660, alpha: 0.92 });
        g.ellipse(s.x - 4, sy - 2, s.r * 0.45, s.r * 0.22).fill({ color: 0x7b8794, alpha: 0.45 });
      } else if (s.type === 'kelp') {
        for (let k = -1; k <= 1; k++) {
          const kx = s.x + k * s.r * 0.36;
          const sway = Math.sin(time * 1.2 + s.ph + k) * 6;
          g.moveTo(kx, sy + 6); g.quadraticCurveTo(kx + sway, sy - s.r * 0.5, kx + sway * 0.5, sy - s.r);
        }
        g.stroke({ width: 4, color: 0x3f8a5a, alpha: 0.8, cap: 'round' });
      } else {
        g.moveTo(s.x - s.r * 0.9, sy + 2); g.lineTo(s.x + s.r * 0.9, sy - 4);
        g.stroke({ width: 7, color: 0x6a4a2e, alpha: 0.9, cap: 'round' });
        g.moveTo(s.x - s.r * 0.1, sy - 1); g.lineTo(s.x + s.r * 0.35, sy - s.r * 0.45);
        g.stroke({ width: 4, color: 0x6a4a2e, alpha: 0.8, cap: 'round' });
      }
    }
    // feeding rings (active fish hotspots)
    for (const hs of hotspots) {
      const fade = clamp(Math.min(hs.t / 0.6, (hs.dur - hs.t) / 0.6), 0, 1);
      for (let k = 0; k < 3; k++) {
        const rr = hs.r * (0.32 + k * 0.3) + Math.sin(time * 2.2 + hs.ph + k) * 4;
        g.ellipse(hs.x, hs.y, rr, rr * 0.36).stroke({ width: 2.2 - k * 0.4, color: k === 1 ? glowNum : accentNum, alpha: (0.55 - k * 0.13) * fade });
      }
      g.circle(hs.x, hs.y, 3 + Math.sin(time * 3 + hs.ph) * 1.2).fill({ color: 0xffffff, alpha: 0.45 * fade });
    }

    // cast / bobber visuals
    if (mode === 'cast') {
      const p = clamp(castT / 0.55, 0, 1);
      const bx = castFrom.x + (castTo.x - castFrom.x) * p;
      const by = castFrom.y + (castTo.y - castFrom.y) * p - Math.sin(p * Math.PI) * 96;
      drawLine(g, tipPos.x, tipPos.y, bx, by, 6);
      drawBobber(g, bx, by);
    } else if (bobber && (mode === 'wait' || mode === 'bite' || mode === 'fight' || mode === 'tangle')) {
      const by = bobber.y + (bobber.dip || 0) + (mode === 'wait' ? Math.sin(time * 2.2) * 1.6 : 0);
      if (mode === 'fight' && hookedSprite) {
        const sw = Math.sin(time * 2.7) * 24 + Math.sin(time * 7.1) * 5;
        const baseY = hookedAnchorY(bobber.y);
        hookedSprite.x = bobber.x + sw;
        hookedSprite.y = baseY + Math.abs(Math.sin(time * 4.2)) * -8 + 4;
        hookedSprite.rotation = Math.sin(time * 3.5) * 0.11 + Math.sin(time * 9) * 0.03;
        const baseS = hookedBaseW / 360;
        hookedSprite.scale.set(-baseS, baseS * (1 + Math.sin(time * 5.5) * 0.035));
        const mouthX = hookedSprite.x - hookedBaseW * 0.34;
        const mouthY = hookedSprite.y + 4;
        drawLine(g, tipPos.x, tipPos.y, mouthX, mouthY, 4 + Math.sin(time * 7) * 5);
        // surface splash arcs
        const sy = L.portrait ? bobber.y + 12 : Math.min(bobber.y, 392);
        const sw2 = Math.abs(Math.sin(time * 4.2));
        g.ellipse(hookedSprite.x, sy + 18, 24 + sw2 * 16, 7 + sw2 * 3).stroke({ width: 2, color: 0xdff6ff, alpha: 0.3 + sw2 * 0.3 });
      } else {
        drawLine(g, tipPos.x, tipPos.y, bobber.x, by - 20, 14 + Math.sin(time * 2) * 3);
        drawBobber(g, bobber.x, by);
      }
      // bite ring (second, orange ring on the second strike of a double bite)
      if (mode === 'bite') {
        const p = clamp(1 - biteT / biteMax, 0, 1);
        const rr = 44 - 30 * p;
        g.circle(bobber.x, bobber.y - 8, rr).stroke({ width: 3, color: 0xffd166, alpha: 0.9 });
        g.circle(bobber.x, bobber.y - 8, rr + 5).stroke({ width: 6, color: 0xffd166, alpha: 0.18 });
        if (pendingDouble && biteStage >= 2) {
          const rr2 = 38 - 26 * p;
          g.circle(bobber.x, bobber.y - 8, rr2).stroke({ width: 3, color: 0xff9a5a, alpha: 0.95 });
          g.circle(bobber.x, bobber.y - 8, rr2 + 5).stroke({ width: 6, color: 0xff9a5a, alpha: 0.2 });
        }
      }
    }

    if (currentSpot().ice && bobber && (mode === 'wait' || mode === 'bite' || mode === 'fight')) {
      g.ellipse(bobber.x, bobber.y + 2, 34, 12).stroke({ width: 2, color: 0xd6fbff, alpha: 0.4 });
    }
    if (mode === 'wait' && bobber && lureHeat > 0.02) {
      g.roundRect(bobber.x - 24, bobber.y + 22, 48 * lureHeat, 5, 2).fill({ color: glowNum, alpha: 0.85 });
    }

    drawRod(g);

    // charging power meter + landing preview
    if (mode === 'charge') {
      const failing = power < CAST_MIN || power > CAST_MAX;
      const DANGER = 0xff5a6e;
      const zCol = failing ? DANGER : (power < 0.34 ? 0x5fe08a : power < 0.67 ? 0x7fe8ff : 0xb69cff);
      const tp = castTarget(power), lx = tp.x, ly = tp.y;
      g.ellipse(lx, ly, 30 + Math.sin(time * 8) * 4, 11).stroke({ width: 2.5, color: zCol, alpha: 0.9 });
      g.ellipse(lx, ly, 8, 4).stroke({ width: 2, color: zCol, alpha: 0.8 });
      const gx = L.castBar.x, gy = L.castBar.y, gw = L.castBar.w;
      g.roundRect(gx, gy, gw, 14, 7).fill({ color: 0x0a1220, alpha: 0.82 });
      g.roundRect(gx, gy, Math.max(10, gw * clamp(power, 0.03, 1)), 14, 7).fill({ color: zCol, alpha: 0.95 });
      // underthrow / overthrow fail zones on both ends of the bar
      g.roundRect(gx, gy, gw * CAST_MIN, 14, 7).fill({ color: DANGER, alpha: 0.34 });
      g.roundRect(gx + gw * CAST_MAX, gy, gw * (1 - CAST_MAX), 14, 7).fill({ color: DANGER, alpha: 0.34 });
      g.moveTo(gx + gw * CAST_MIN, gy - 5).lineTo(gx + gw * CAST_MIN, gy + 19).stroke({ width: 2, color: DANGER, alpha: 0.8 });
      g.moveTo(gx + gw * CAST_MAX, gy - 5).lineTo(gx + gw * CAST_MAX, gy + 19).stroke({ width: 2, color: DANGER, alpha: 0.8 });
      // zone divider ticks are helpers for the first two maps only
      if (realm.index <= 1) {
        for (let i = 1; i <= 2; i++) g.moveTo(gx + gw * i / 3, gy - 4).lineTo(gx + gw * i / 3, gy + 18).stroke({ width: 2, color: 0xf2f5f8, alpha: 0.42 });
      }
      g.roundRect(gx, gy, gw, 14, 7).stroke({ width: 1.5, color: failing ? DANGER : 0x7fe8ff, alpha: 0.6 });
    }

    // labels & text
    const zAlpha = !firstRealm || transition || mode === 'fight' || mode === 'result' ? 0 : (mode === 'wait' || mode === 'bite' ? 0.28 : 0.55);
    zoneLabels.forEach(t => { t.alpha = zAlpha; });

    let hint = '';
    if (!transition) {
      const baitName = (BAITS.find(b => b.id === state.bait) || {}).name || '';
      if (mode === 'idle') hint = L.portrait
        ? `HOLD / TAP to charge  •  ${baitName}`
        : `HOLD mouse / SPACE to charge a cast  •  Bait: ${baitName}  •  Deeper casts reach rarer water`;
      else if (mode === 'charge') hint = power < CAST_MIN ? 'TOO WEAK — keep holding!' : power > CAST_MAX ? 'TOO STRONG — release sooner!' : 'RELEASE to cast!';
      else if (mode === 'tangle') hint = 'TANGLED — TAP / SPACE to free the line!';
      else if (mode === 'wait') hint = currentSpot().ice
        ? `Ice hole: ${Math.max(0, Math.ceil(iceT))}s — wait for a bite!`
        : unlocked('lure')
          ? (lureHeat > 0.75 ? 'The shadows are closing in — get ready!' : 'Twitch the lure — tap / SPACE')
          : 'Wait for a bite…';
      else if (mode === 'bite') {
        if (pendingDouble) hint = biteStage >= 2 ? 'DOUBLE BITE — TAP / CLICK AGAIN!' : 'DOUBLE BITE — get ready for the second strike!';
        else hint = 'TAP / CLICK to set the hook!';
      }
    }
    hintText.text = hint;
    hintText.alpha = hint ? 0.95 : 0;
    if (hint) {
      const tw = Math.min(L.portrait ? L.vw - 24 : 860, hintText.width + 46);
      g.roundRect(L.hint.x - tw / 2, L.hint.y - 15, tw, 30, 15).fill({ color: 0x060c16, alpha: 0.42 });
    }
    if (mode === 'bite' && bobber) {
      biteText.alpha = 1;
      biteText.position.set(bobber.x, bobber.y - 46 - 6 * Math.sin(time * 22));
      const sc = 1 + 0.16 * Math.sin(time * 24);
      biteText.scale.set(sc);
      if (pendingDouble) {
        biteNote.text = biteStage >= 2 ? 'AGAIN — HOOK IT!' : 'DOUBLE BITE!';
        biteNote.style.fill = biteStage >= 2 ? '#ff9a5a' : '#ffd166';
        biteNote.alpha = 1;
        biteNote.position.set(bobber.x, bobber.y - 92);
      } else {
        biteNote.alpha = 0;
      }
    } else {
      biteText.alpha = 0;
      biteNote.alpha = 0;
    }

    if (mode === 'fight') drawPanelFrame();
  }

  /* ------------------------------------------------------------
     INPUT
     ------------------------------------------------------------ */
  function toLogical(e) {
    const r = canvasEl.getBoundingClientRect();
    const vx = (e.clientX - r.left) / (r.width || L.vw) * L.vw;
    const vy = (e.clientY - r.top) / (r.height || L.vh) * L.vh;
    return { x: vx - L.ox, y: vy - L.oy };
  }
  function forwardPointer(type, p) {
    if (!mini) return;
    mini.pointer(type, p.x - L.inner.x, p.y - L.inner.y);
  }

  canvasEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ensureAudio();
    const p = toLogical(e); mouse = p;
    if (transition || modalOpen) return;
    if (mode === 'idle') { startCharge('pointer'); }
    else if (mode === 'wait') { twitchLure(); }
    else if (mode === 'tangle') { freeTangle(); }
    else if (mode === 'bite') { hookBite(); }
    else if (mode === 'fight') { forwardPointer('down', p); }
  });
  window.addEventListener('pointermove', (e) => {
    const p = toLogical(e); mouse = p;
    if (transition || modalOpen) return;
    if (mode === 'fight' && mini) forwardPointer('move', p);
  });
  window.addEventListener('pointerup', (e) => {
    const p = toLogical(e); mouse = p;
    if (transition || modalOpen) return;
    if (mode === 'fight' && mini) { forwardPointer('up', p); }
    else if (mode === 'charge' && chargeByPointer) { chargeByPointer = false; doCast(); }
  });
  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('pointercancel', () => {
    if (transition) return;
    if (mode === 'fight' && mini) forwardPointer('up', mouse);
    else if (mode === 'charge' && chargeByPointer) { chargeByPointer = false; doCast(); }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (modalOpen && !modalLocked) closeModal();
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    ensureAudio();
    if (transition || modalOpen) return;
    if (e.repeat) return;
    if (mode === 'fight' && mini) { mini.key(e.code, true); return; }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (mode === 'idle') startCharge('key');
      else if (mode === 'wait') twitchLure();
      else if (mode === 'tangle') freeTangle();
      else if (mode === 'bite') hookBite();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (transition || modalOpen) return;
    if (mode === 'fight' && mini) { mini.key(e.code, false); return; }
    if (mode === 'charge' && chargeByKey && (e.code === 'Space' || e.code === 'Enter')) { chargeByKey = false; doCast(); }
  });

  /* ------------------------------------------------------------
     HUD BUTTONS
     ------------------------------------------------------------ */
  function bindTopButtons() {
    document.querySelectorAll('.topbtns [data-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        ensureAudio();
        if (transition) return;
        if (mode === 'fight') { toast('Finish the fight first!', 'warn'); return; }
        if (modalOpen) { closeModal(); return; }
        Sound.play('click');
        const id = btn.dataset.modal;
        if (id === 'atlas') openAtlas();
        else if (id === 'compendium') openCompendium();
        else if (id === 'shop') openShop();
        else if (id === 'tank') openTank();
        else if (id === 'journal') openJournal();
        else if (id === 'help') openHelp(false);
      });
    });
    const muteBtn = document.getElementById('muteBtn');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        ensureAudio();
        state.muted = !state.muted;
        Sound.setMuted(state.muted);
        save(); updateHud();
        if (!state.muted) Sound.play('click');
      });
    }
    const envChip = document.getElementById('envChip');
    if (envChip) {
      envChip.addEventListener('click', () => {
        if (!unlocked('env') || transition || modalOpen) return;
        if (mode !== 'idle' && mode !== 'after') { toast('Finish this cast before resting.', 'warn'); return; }
        ensureAudio();
        restToNextPhase();
      });
    }
    modalRoot.querySelector('.backdrop').addEventListener('click', () => {
      if (modalOpen && !modalLocked) closeModal();
    });
    sheet.addEventListener('click', (e) => {
      const t = e.target.closest ? e.target.closest('[data-close]') : null;
      if (t) closeModal();
    });
  }

  /* ------------------------------------------------------------
     RESPONSIVE STAGE: fill the viewport, extend the scene, reflow portrait
     ------------------------------------------------------------ */
  let renderRes = 0;
  function applyStageStyle() {
    stageEl.style.width = L.vw + 'px';
    stageEl.style.height = L.vh + 'px';
    stageEl.style.transform = `translate(-50%, -50%) scale(${L.scale})`;
    stageEl.classList.toggle('portrait', L.portrait);
    if (canvasEl) { canvasEl.style.width = L.vw + 'px'; canvasEl.style.height = L.vh + 'px'; }
  }
  function resizeRenderer() {
    const renderer = app && app.renderer;
    if (!renderer || typeof renderer.resize !== 'function' || !renderer.gl) return;
    const res = Math.max(1, Math.min(3, L.scale * (window.devicePixelRatio || 1)));
    if (Math.abs(res - renderRes) > 0.01 || renderer.width !== Math.round(L.vw * res) || renderer.height !== Math.round(L.vh * res)) {
      renderRes = res;
      try { renderer.resize(L.vw, L.vh, res); } catch (e) { /* ignore */ }
    }
  }
  function positionOverlayText() {
    const pos = L.portrait
      ? [[castTarget(0.17).x, L.horizon + 24], [castTarget(0.5).x, L.horizon + 24], [castTarget(0.83).x, L.horizon + 24]]
      : [[(250 + X_DIV1) / 2, 342], [(X_DIV1 + X_DIV2) / 2, 342], [(X_DIV2 + 1100) / 2, 342]];
    zoneLabels.forEach((t, i) => {
      t.position.set(pos[i][0], pos[i][1]);
      if (t.style) t.style.fontSize = L.portrait ? 12 : 13;
    });
    if (hintText) hintText.position.set(L.hint.x, L.hint.y);
  }
  function applySceneLayout(rebuild) {
    if (!viewBuilt) return;
    world.pivot.set(L.vw / 2, L.vh / 2);
    world.position.set(L.vw / 2, L.vh / 2);
    world.scale.set(1);
    sceneRoot.position.set(L.ox, L.oy);
    uiRoot.position.set(L.ox, L.oy);
    bgSprite.position.set(0, 0);
    bgSprite.width = L.vw; bgSprite.height = L.vh;
    if (realm) bgSprite.texture = Art.getBackgroundTexture(realm, L.bgOpts);
    positionOverlayText();
    applyStageStyle();
    resizeRenderer();
    if (rebuild) {
      rebuildAmbient();
      if (mode === 'fight' && hooked && mini) buildFightPanel(hooked);
    }
  }
  function fitStage() {
    const dimsChanged = computeLayout();
    applyStageStyle();
    if (!viewBuilt) return;
    if (dimsChanged) applySceneLayout(true);
    else { positionOverlayText(); resizeRenderer(); }
  }
  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', () => setTimeout(fitStage, 80));
  window.addEventListener('focus', fitStage);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);

  /* ------------------------------------------------------------
     BOOT
     ------------------------------------------------------------ */
  async function boot() {
    if (!canvasEl) return;
    computeLayout();
    applyStageStyle();
    await app.init({
      canvas: canvasEl,
      width: L.vw, height: L.vh,
      background: 0x05070d,
      antialias: true,
      resolution: 1,
      autoDensity: false
    });
    const stage = app.stage;

    bgSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    bgSprite.anchor.set(0);
    bgSprite.position.set(0, 0);
    bgSprite.width = L.vw; bgSprite.height = L.vh;
    ambLayer = new PIXI.Container();
    partLayer = new PIXI.Container();
    fxLayer = new PIXI.Container();
    hudGfx = new PIXI.Graphics();
    sceneRoot = new PIXI.Container();
    sceneRoot.addChild(ambLayer, partLayer, fxLayer, hudGfx);
    fightLayer = new PIXI.Container();
    textLayer = new PIXI.Container();
    uiRoot = new PIXI.Container();
    uiRoot.addChild(fightLayer, textLayer);
    // Everything that belongs to the scene (background, angler, rod, ambient life,
    // particles, fight line/HUD-gfx) lives under `world` so the travel zoom moves
    // the whole picture together. `sceneRoot` carries the landscape scene offset.
    world = new PIXI.Container();
    world.pivot.set(L.vw / 2, L.vh / 2);
    world.position.set(L.vw / 2, L.vh / 2);
    world.addChild(bgSprite, sceneRoot);
    stage.addChild(world, uiRoot);

    // zone labels
    zoneLabels = ['SHALLOWS', 'MIDWATER', 'DEEP'].map(text => {
      const t = new PIXI.Text({ text, style: { fontFamily: FONT, fontSize: L.portrait ? 12 : 13, fill: realm.pal.accent, fontWeight: 'bold', letterSpacing: 2 } });
      t.anchor.set(0.5); t.alpha = 0.55;
      textLayer.addChild(t);
      return t;
    });
    hintText = new PIXI.Text({ text: '', style: { fontFamily: FONT, fontSize: 14, fill: '#eaf4ff', fontWeight: 'bold', letterSpacing: 1 } });
    hintText.anchor.set(0.5);
    textLayer.addChild(hintText);
    biteText = new PIXI.Text({ text: '!', style: { fontFamily: FONT, fontSize: 52, fill: '#ffd166', fontWeight: 'bold', stroke: { color: '#3a1e00', width: 6 } } });
    biteText.anchor.set(0.5); biteText.alpha = 0;
    textLayer.addChild(biteText);
    biteNote = new PIXI.Text({ text: '', style: { fontFamily: FONT, fontSize: 15, fill: '#ffd166', fontWeight: 'bold', letterSpacing: 1.5, stroke: { color: '#1a0e00', width: 4 } } });
    biteNote.anchor.set(0.5); biteNote.alpha = 0;
    textLayer.addChild(biteNote);

    viewBuilt = true;
    applySceneLayout(false);
    resizeRenderer();
    bindTopButtons();
    if (tutorialSkipEl) tutorialSkipEl.addEventListener('click', () => { Sound.play('click'); skipTutorial(); });
    ensureQuests();
    ensureOrders();
    applyUnlocks();
    applySettings();
    updateHud();
    setRealm();
    Sound.setMuted(state.muted);
    updateTutorialUI();
    cloudInit();

    // first-time intro
    if (!state.introSeen) {
      state.introSeen = true; save();
      openWelcome();
    }

    app.ticker.add((ticker) => {
      const dt = Math.min(0.05, ticker.deltaMS / 1000);
      time += dt;
      advanceEnvironment(dt);
      updateTraps(dt);
      updateDerby(dt);
      updateAmbient(dt);
      updateTravel(dt);
      if (!modalOpen && !transition) updatePlay(dt);
      renderPlay(dt);
    });
  }

  window.addEventListener('error', (e) => {
    const box = document.getElementById('errbox');
    if (box) { box.style.display = 'block'; box.textContent = 'Error: ' + (e.message || e.error); }
  });

  /* ------------------------------------------------------------
     DEBUG / AUTOMATION HOOKS (used by smoke tests)
     ------------------------------------------------------------ */
  window.AA = {
    get state() { return state; },
    get mode() { return mode; },
    get mini() { return mini; },
    get pending() { return pending; },
    get realm() { return realm; },
    get traveling() { return !!transition; },
    get pendingDouble() { return pendingDouble; },
    get biteStage() { return biteStage; },
    get castFail() { return castFail; },
    get power() { return power; },
    get leaps() { return leaps.length; },
    get tank() { return tankList().slice(); },
    get layout() { return { vw: L.vw, vh: L.vh, portrait: L.portrait, ox: L.ox, oy: L.oy, horizon: L.horizon, hand: { x: L.hand.x, y: L.hand.y }, box: { x: L.box.x, y: L.box.y, w: L.box.w, h: L.box.h } }; },
    get journalTab() { return journalTab; },
    get snags() { return snags.length; },
    get hotspots() { return hotspots.length; },
    get spot() { return currentSpot().idx; },
    get lureHeat() { return lureHeat; },
    get iceT() { return iceT; },
    get trawling() { return pendingExtras.length; },
    get derby() { return derbyRun ? { t: derbyRun.t, score: derbyRun.score, fish: derbyRun.fish } : (state.derby || null); },
    get traps() { return state.traps.length; },
    get orders() { return state.orders.length; },
    get season() { const s = seasonInfo(), f = currentFestival(); return s.id + (f ? '|' + f.id : ''); },
    get catchCond() { return pendingResult ? (pendingResult.cond || null) : null; },
    speciesPrefs(spId) {
      const sp = SPECIES_BY_ID[spId];
      if (!sp) return null;
      const tod = speciesTimePref(sp), wx = speciesWeatherPref(sp), season = speciesSeasonPref(sp);
      const r = REALM_BY_ID[sp.realm];
      const wlist = WEATHERS_BY_MOTIF[(r && r.motif) || 'pond'] || WEATHERS_BY_MOTIF.pond;
      return {
        tod: tod, weather: wx, season: season,
        todName: tod >= 0 ? TOD_PHASES[tod].name : 'Any time',
        weatherName: wx >= 0 && wlist[wx] ? wlist[wx].name : 'Any weather',
        seasonName: season >= 0 ? SEASONS[season].name : 'Any season'
      };
    },
    unlockSchedule() {
      const items = [];
      for (const u of UNLOCK_DEFS) if (u.show !== false) items.push({ level: u.level, kind: 'system', name: u.name });
      for (const r of REALMS) if (r.level > 1) items.push({ level: r.level, kind: 'realm', name: r.name });
      for (const k in STYLES) if (STYLES[k].level > 1) items.push({ level: STYLES[k].level, kind: 'style', name: STYLES[k].name });
      for (const r of RODS) if (r.cost > 0 && r.level > 1) items.push({ level: r.level, kind: 'rod', name: r.name });
      return items;
    },
    unlockCatalog() {
      const out = [];
      for (let lv = 2; lv <= MAX_LEVEL; lv++) {
        for (const it of buildLevelItems(lv, true)) out.push({ level: lv, kind: it.kind, text: it.text, desc: it.desc, where: it.where });
      }
      return out;
    },
    cycleSpot() { cycleSpot(); },
    setSpot(n) {
      const spots = realmSpots();
      state.spots[realm.id] = clamp(n | 0, 0, spots.length - 1);
      resetToIdle(); applySpotVisuals(); save(); updateHud();
    },
    forceNextTrawl() { forceTrawl = true; },
    twitchLure() { twitchLure(); },
    finishDerby() { finishDerby(); },
    debugCast(power) {
      castFail = null; castPower = clamp(power, 0.05, 1);
      castFrom = { x: L.hand.x, y: L.hand.y }; castTo = castTarget(castPower);
      castT = 0.56; mode = 'cast';
      return true;
    },
    clearSnags() { snags.length = 0; },
    get tutorialStep() { return state.tutorial; },
    get pendingResult() { return !!pendingResult; },
    get cloud() {
      return {
        configured: cloud.configured, status: cloud.status, dirty: cloud.dirty,
        error: cloud.error, notice: cloud.notice, busy: cloud.busy,
        user: cloud.user ? { id: cloud.user.id, email: cloud.user.email } : null,
        conflict: cloud.conflict ? { cloudUpdatedAt: cloud.conflict.cloudUpdatedAt } : null,
        lastSyncedAt: cloud.lastSyncedAt, initialized: cloud.initialized,
      };
    },
    cloudInit() { return cloudInit(); },
    cloudSyncNow() { return cloudSyncNow(); },
    spawnLeap() { return !!spawnAmbientLeap(true); },
    spawnHotspot() { return !!spawnHotspot(true); },
    openJournal(tab) { openJournal(tab); },
    setTimePhase(id) { setTimePhase(id); },
    restToNextPhase() { restToNextPhase(); },
    ensureQuests(force) { ensureQuests(!!force); },
    debugSnagCast() {
      if (!snags.length) return false;
      castTo = { x: snags[0].x, y: snags[0].y }; castFrom = { x: L.hand.x, y: L.hand.y };
      castFail = null; castPower = 0.5; castT = 0.56; mode = 'cast';
      return true;
    },
    forceNextDoubleBite() { forceDoubleBite = true; },
    skipWait() { if (mode === 'wait' && pending) waitT = 0.0001; },
    winFight() { if (mini && !mini.finished) { mini.won = true; mini.progress = 1; mini.finished = true; } },
    loseFight() { if (mini && !mini.finished) { mini.won = false; mini.progress = 0; mini.finished = true; } },
    openModal(id) {
      if (id === 'atlas') openAtlas();
      else if (id === 'compendium') openCompendium();
      else if (id === 'shop') openShop();
      else if (id === 'tank') openTank();
      else if (id === 'journal') openJournal();
      else if (id === 'help') openHelp(false);
    },
    closeModal,
    debugFight(spId) {
      const sp = SPECIES_BY_ID[spId];
      if (!sp) return false;
      const bp = L.portrait ? castTarget(0.55) : { x: 760, y: 380 };
      bobber = { x: bp.x, y: bp.y, dip: 0 }; pending = sp; castPower = 0.6;
      startFight(sp);
      return true;
    },
    addCoins(n) { state.coins += n; save(); updateHud(); },
    forceRealm(id) { state.realm = id; save(); setRealm(); updateHud(); },
    forceLevel(n) { state.level = n; save(); updateHud(); },
    save
  };

  boot().catch(err => {
    const box = document.getElementById('errbox');
    if (box) { box.style.display = 'block'; box.textContent = 'Failed to start: ' + (err && err.message ? err.message : err); }
    console.error(err);
  });
})();
