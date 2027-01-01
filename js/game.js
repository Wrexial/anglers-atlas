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

  const W = 1280, H = 720, HORIZON = 300;
  const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
  const SAVE_KEY = 'anglers-atlas-save-v1';

  /* ------------------------------------------------------------
     STATE + SAVE
     ------------------------------------------------------------ */
  const DEFAULT_STATE = {
    level: 1, xp: 0, coins: 0, rod: 0,
    baits: ['worm'], bait: 'worm', realm: 'millpond',
    comp: {}, stats: { casts: 0, catches: 0, missed: 0, lost: 0, failedCasts: 0 },
    muted: false, introSeen: false, tank: []
  };
  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
      const s = JSON.parse(raw);
      const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
      const merged = Object.assign(base, s);
      merged.stats = Object.assign(base.stats, s.stats || {});
      merged.baits = Array.isArray(s.baits) && s.baits.length ? s.baits : ['worm'];
      if (!Array.isArray(merged.tank)) merged.tank = [];
      merged.tank = merged.tank.filter((id, i, a) => SPECIES_BY_ID[id] && a.indexOf(id) === i).slice(0, 6);
      if (typeof merged.rod !== 'number' || merged.rod < 0 || merged.rod >= RODS.length) merged.rod = 0;
      if (!REALM_BY_ID[merged.realm]) merged.realm = 'millpond';
      if (!merged.baits.includes(merged.bait)) merged.bait = merged.baits[0];
      return merged;
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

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

  /* ------------------------------------------------------------
     PIXI SETUP
     ------------------------------------------------------------ */
  const canvasEl = document.getElementById('game');
  const app = new PIXI.Application();

  const BOX = { x: 360, y: 428, w: 560, h: 250 };
  const INNER = { x: BOX.x + 24, y: BOX.y + 50, w: 512, h: 188 };
  const X_DIV1 = 250 + 0.34 * 850, X_DIV2 = 250 + 0.67 * 850;
  // Cast power sweet spot: releasing below CAST_MIN underthrows, above CAST_MAX overthrows.
  const CAST_MIN = 0.12, CAST_MAX = 0.90;
  // Chance of a double bite (two hook prompts) by fish tier: common → mythic.
  const DOUBLE_BITE_CHANCE = [0.05, 0.12, 0.35, 0.65, 0.85];
  const HAND = { x: 214, y: 512 };

  let time = 0;
  let realm = REALM_BY_ID[state.realm];
  let accentNum = parseInt(realm.pal.accent.slice(1), 16);
  let glowNum = parseInt(realm.pal.glow.slice(1), 16);

  let world, bgSprite, ambLayer, partLayer, fxLayer, hudGfx, fightLayer, textLayer;
  let zoneLabels = [], hintText, hintPillW = 0, biteText, biteNote;

  // pixi scene
  let shadows = [], particles = [];
  let ripples = [], splashes = [];
  let leaps = [], leapT = 4.5; // occasional ambient fish jumping in the background
  let tankAnim = null; // requestAnimationFrame handle for the Fish Tank modal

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
    const badge = document.getElementById('lvlBadge');
    const num = document.getElementById('lvlNum');
    const fill = document.getElementById('xpFill');
    const xpText = document.getElementById('xpText');
    const coinVal = document.getElementById('coinVal');
    const compVal = document.getElementById('compVal');
    if (badge) badge.textContent = state.level;
    if (num) num.textContent = state.level;
    const need = xpNeed(state.level);
    if (fill) fill.style.width = Math.min(100, (state.xp / need) * 100) + '%';
    if (xpText) xpText.textContent = fmt(state.xp) + ' / ' + fmt(need) + ' XP';
    if (coinVal) coinVal.textContent = fmt(state.coins);
    if (compVal) compVal.textContent = caughtCount() + ' / ' + SPECIES.length;
    const muteBtn = document.getElementById('muteBtn');
    if (muteBtn) { muteBtn.textContent = state.muted ? '✕' : '♪'; muteBtn.classList.toggle('off', !!state.muted); }

    // bait rail
    const r = rod();
    let html = `<div class="rod-chip"><span>ROD</span><b>${r.name}</b></div>`;
    for (const b of BAITS) {
      if (!state.baits.includes(b.id)) continue;
      html += `<button class="bait-chip ${state.bait === b.id ? 'active' : ''}" data-bait="${b.id}" title="${b.name} — ${b.desc}"><i style="background:${b.color}"></i>${b.name}</button>`;
    }
    baitRailEl.innerHTML = html;
    baitRailEl.querySelectorAll('.bait-chip').forEach(btn => {
      btn.addEventListener('click', () => selectBait(btn.dataset.bait));
    });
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
    const list = SPECIES_BY_REALM[realm.id];
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * Math.min(list.length, 4));
      const sp = list[idx];
      const spr = new PIXI.Sprite(Art.getSilhouetteTexture(sp));
      spr.anchor.set(0.5);
      const sc = 0.26 + Math.random() * 0.32;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sh = {
        spr, x: 420 + Math.random() * 800, y: 372 + Math.random() * 250,
        vx: dir * (5 + Math.random() * 11), ph: Math.random() * 6.28, dir
      };
      spr.scale.set(sc * dir, sc);
      spr.alpha = 0.3; spr.rotation = -0.05;
      spr.position.set(sh.x, sh.y);
      ambLayer.addChild(spr);
      shadows.push(sh);
    }
    const w = realm.weather, glow = Art.getGlowTexture();
    for (let i = 0; i < w.count; i++) {
      const spr = new PIXI.Sprite(glow);
      spr.anchor.set(0.5);
      const col = w.colors[i % w.colors.length];
      spr.tint = parseInt(col.slice(1), 16);
      const water = w.area === 'water';
      const p = {
        spr,
        x: Math.random() * W,
        y: water ? HORIZON + 24 + Math.random() * (H - HORIZON - 40) : Math.random() * H,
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
    if (!force && (transition || modalOpen || mode === 'fight')) return null;
    if (leaps.length >= 2) return null;
    const list = SPECIES_BY_REALM[realm.id] || [];
    if (!list.length) return null;
    const sp = list[Math.floor(Math.random() * Math.min(list.length, 3))];
    const spr = new PIXI.Sprite(Art.getSilhouetteTexture(sp));
    spr.anchor.set(0.5);
    const sc = 0.2 + Math.random() * 0.14;
    spr.scale.set(sc, sc);
    spr.alpha = 0;
    const x0 = 430 + Math.random() * 640;
    const span = Math.min(1160 - x0, 70 + Math.random() * 80);
    const y0 = 392 + Math.random() * 190;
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

  function updateAmbient(dt) {
    leapT -= dt;
    if (leapT <= 0) { leapT = 4.5 + Math.random() * 6; spawnAmbientLeap(); }
    for (let i = leaps.length - 1; i >= 0; i--) {
      const L = leaps[i];
      L.t += dt;
      if (L.t >= L.dur) {
        spawnRipple(L.x0 + L.span, L.y0, 44);
        spawnSplash(L.x0 + L.span, L.y0, 6, 0xdff6ff, 0.65);
        if (L.spr.parent) L.spr.parent.removeChild(L.spr);
        leaps.splice(i, 1);
        continue;
      }
      const p = L.t / L.dur;
      const vy = -Math.cos(p * Math.PI) * Math.PI * L.arc / L.dur;
      L.spr.position.set(L.x0 + L.span * p, L.y0 - Math.sin(p * Math.PI) * L.arc);
      L.spr.rotation = Math.atan2(vy, L.span / L.dur) * 0.85;
      L.spr.alpha = 0.62 * Math.min(1, p * 6) * Math.min(1, (1 - p) * 6);
    }
    for (const s of shadows) {
      s.x += s.vx * dt;
      if (s.x > 1340) s.x = 350;
      if (s.x < 330) s.x = 1320;
      s.spr.x = s.x;
      s.spr.y = s.y + Math.sin(time * 0.7 + s.ph) * 6;
    }
    for (const p of particles) {
      if (p.type === 'rise') { p.y += p.vy * dt; p.x += Math.sin(time * 0.8 + p.ph) * 8 * dt + p.vx * 0.3 * dt; }
      else if (p.type === 'fall') { p.y += p.vy * dt; p.x += (p.vx + Math.sin(time * 0.9 + p.ph) * 16) * dt; }
      else { p.x += (p.vx + Math.cos(time * 0.3 + p.ph) * p.driftAmp * 0.4) * dt; p.y += Math.sin(time * 0.5 + p.ph) * 6 * dt; }
      if (p.type === 'rise' && p.y < (p.water ? HORIZON + 14 : -18)) { p.y = H + 14; p.x = Math.random() * W; }
      if (p.type === 'fall' && p.y > H + 16) { p.y = -16; p.x = Math.random() * W; }
      if (p.x < -30) p.x = W + 24;
      if (p.x > W + 30) p.x = -24;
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
    bgSprite.texture = Art.getBackgroundTexture(realm);
    bgSprite.width = W; bgSprite.height = H;
    if (world) world.scale.set(1);
    zoneLabels.forEach(t => { t.style.fill = realm.pal.accent; });
    rebuildAmbient();
    if (audioStarted) Sound.startMusic(realm.id);
    resetToIdle();
  }

  function resetToIdle() {
    mode = 'idle'; bobber = null; pending = null; mini = null; hooked = null;
    castFail = null; pendingDouble = false; biteStage = 0;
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
      const z = p < 0.5 ? 1 + 0.1 * smooth01(p / 0.5) : 0.94 + 0.06 * smooth01((p - 0.5) / 0.5);
      world.scale.set(z);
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
    const base = 0.80 + sp.tier * 0.24 + REALM_BY_ID[sp.realm].index * 0.02;
    const ease = 1 + state.level * 0.008 + r.ease * 0.28;
    return clamp(base / ease, 0.55, 1.75);
  }

  function pickFish(realmId, depth, baitId) {
    const list = SPECIES_BY_REALM[realmId] || [];
    const di = depthIndex(depth);
    const cand = [];
    let total = 0;
    const r = rod();
    for (const sp of list) {
      if (state.level < minLevelOf(sp)) continue;
      let w = TIERS[sp.tier].weight;
      const dd = Math.abs(depthIndex(sp.depth) - di);
      w *= dd === 0 ? 1 : dd === 1 ? 0.04 : 0.006;
      w *= sp.bait === baitId ? 1 : 0.18;
      if (sp.tier >= 2) w *= 1 + r.luck * 0.75 + state.level * 0.008;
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
    if (castFail === 'under') castTo = { x: 300, y: 470 };
    else if (castFail === 'over') castTo = { x: 1265, y: 300 };
    else castTo = { x: 250 + castPower * 850, y: 452 - castPower * 120 };
    castT = 0; mode = 'cast';
    Sound.play('cast');
  }

  function landCast() {
    if (castFail) {
      const cf = castFail; castFail = null;
      mode = 'after'; afterT = 0.8; bobber = null; pending = null; pendingDouble = false; biteStage = 0;
      state.stats.failedCasts = (state.stats.failedCasts || 0) + 1;
      save();
      if (cf === 'under') {
        Sound.play('plop'); toast('Underthrown! That barely left the bank — hold a little longer.', 'warn');
        ripples.push({ x: 300, y: 470, t: 0, max: 0.8, maxR: 36 });
        spawnSplash(300, 470, 5, 0xdff6ff, 0.4);
      } else {
        Sound.play('miss'); toast('Overthrown! The bait sailed off into the weeds — release sooner.', 'warn');
      }
      return;
    }
    mode = 'wait';
    bobber = { x: castTo.x, y: castTo.y, dip: 0 };
    pending = pickFish(state.realm, zoneFromPower(castPower), state.bait);
    if (forceDoubleBite) { pendingDouble = true; forceDoubleBite = false; }
    else pendingDouble = Math.random() < DOUBLE_BITE_CHANCE[pending.tier];
    biteStage = 0;
    const lvlFactor = clamp(1 - state.level * 0.006, 0.7, 1);
    waitT = (2.8 + Math.random() * 3.2) * lvlFactor;
    nibbles = [];
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) nibbles.push(waitT * (0.2 + 0.6 * (i + 1) / (n + 1)));
    nibbles.sort((a, b) => a - b);
    ripples.push({ x: bobber.x, y: bobber.y, t: 0, max: 0.9, maxR: 50 });
    spawnSplash(bobber.x, bobber.y, 8, 0xdff6ff, 0.6);
    Sound.play('splash');
    state.stats.casts++;
  }

  function startBite() {
    if (!pending) { mode = 'after'; afterT = 0.5; return; }
    mode = 'bite';
    biteStage = 1;
    biteMax = clamp(1.2 - state.level * 0.022 - pending.tier * 0.055, 0.55, 1.05);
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
    const d = difficultyOf(sp);
    mini = Minigames.create(sp.style, { d: d, tier: sp.tier, sp: sp });
    buildFightPanel(sp);
    hooked = sp;
    // hooked fish sprite
    if (hookedSprite) { try { fxLayer.removeChild(hookedSprite); hookedSprite.destroy({ texture: false, textureSource: false }); } catch (e) { } hookedSprite = null; }
    hookedSprite = new PIXI.Sprite(Art.getFishTexture(sp));
    hookedSprite.anchor.set(0.5);
    hookedBaseW = clamp(104 + sp.tier * 30, 104, 224);
    const baseS = hookedBaseW / 360;
    hookedSprite.scale.set(-baseS, baseS);
    hookedSprite.position.set(bobber.x, Math.min(bobber.y, 372));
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
    const styleName = STYLES[sp.style].name.toUpperCase();
    const t1 = new PIXI.Text({ text: styleName, style: { fontFamily: FONT, fontSize: 17, fill: '#7fe8ff', fontWeight: 'bold', letterSpacing: 2 } });
    t1.position.set(BOX.x + 26, BOX.y + 24); t1.anchor.set(0, 0.5);
    const tier = TIERS[sp.tier];
    const t2 = new PIXI.Text({ text: sp.name + '  •  ' + tier.name.toUpperCase(), style: { fontFamily: FONT, fontSize: 15, fill: tier.color, fontWeight: 'bold', letterSpacing: 1 } });
    t2.anchor.set(1, 0.5); t2.position.set(BOX.x + BOX.w - 26, BOX.y + 24);
    c.addChild(t1); c.addChild(t2);
    mini.view.position.set(INNER.x, INNER.y);
    c.addChild(mini.view);
    fightLayer.addChild(c);
  }

  function drawPanelFrame() {
    if (!panelPg || !mini) return;
    const g = panelPg; g.clear();
    g.roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 18).fill({ color: 0x0a1220, alpha: 0.9 });
    g.roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 18).stroke({ width: 2, color: 0x7fe8ff, alpha: 0.45 });
    g.roundRect(INNER.x - 8, INNER.y - 6, INNER.w + 16, INNER.h + 12, 12).fill({ color: 0x060c16, alpha: 0.55 });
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
      const res = computeCatch(sp);
      mode = 'result';
      showResult(res);
    } else {
      cleanupFight();
      bobber = null; pending = null;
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
    const vw = [92, 3.2 + r.quality * 2.6, 2.8 + r.quality * 1.8, 1.1 + r.quality * 1.1, 0.4 + r.quality * 0.8];
    const vIdx = weightedIndex(vw);
    const quality = QUALITIES[qIdx], variant = VARIANTS[vIdx];

    const sizeNorm = (size - sp.smin) / (sizeSpan || 1);
    const coins = Math.max(1, Math.round(sp.value * (0.6 + 0.7 * sizeNorm) * quality.mult * variant.mult * (1 + r.luck * 0.18)));
    const e = state.comp[sp.id] || (state.comp[sp.id] = { count: 0, maxSize: 0, maxWeight: 0, bestQuality: -1, variants: {}, first: false });
    const isNew = !(e.count > 0);
    const newRecord = !isNew && size > e.maxSize;
    let xp = Math.round(sp.xp * (1 + qIdx * 0.12) * (1 + r.luck * 0.35));
    if (isNew) xp += 150;

    // new species hop straight into the Fish Tank while there is room
    if (isNew) {
      if (!Array.isArray(state.tank)) state.tank = [];
      if (state.tank.length < 6 && !state.tank.includes(sp.id)) state.tank.push(sp.id);
    }

    e.count++;
    if (size > e.maxSize) { e.maxSize = size; e.maxWeight = weight; }
    if (qIdx > e.bestQuality) e.bestQuality = qIdx;
    e.variants[variant.id] = true;

    state.coins += coins;
    state.stats.catches++;
    addXp(xp);
    save();
    updateHud();
    return { sp, size, weight, quality, variant, qIdx, vIdx, coins, xp, isNew, newRecord };
  }

  function addXp(amount) {
    state.xp += amount;
    let leveled = false, lastLv = state.level;
    while (state.level < 40 && state.xp >= xpNeed(state.level)) {
      state.xp -= xpNeed(state.level);
      state.level++;
      leveled = true; lastLv = state.level;
    }
    if (leveled) onLevelUp(lastLv);
  }

  function onLevelUp(lv) {
    Sound.play('levelup');
    toast(`LEVEL UP — Lv ${lv}!`, 'gold');
    for (const r of REALMS) if (r.level === lv) toast(`New realm unlocked: ${r.name}`, 'cyan');
    for (const k in STYLES) if (STYLES[k].level === lv) toast(`New technique: ${STYLES[k].name}`, 'cyan');
    for (const r of RODS) if (r.level === lv && r.cost > 0) toast(`New rod available in Tackle: ${r.name}`, 'gold');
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
      toast('Postcard saved!', 'cyan');
      Sound.play('click');
    } catch (e) {
      toast('Could not save postcard.', 'warn');
    }
  }

  function showResult(res) {
    const sp = res.sp, tier = TIERS[sp.tier], qual = res.quality, varnt = res.variant;
    const badges = [];
    if (res.isNew) badges.push('<span class="badge new">NEW SPECIES</span>');
    if (res.newRecord) badges.push('<span class="badge rec">NEW RECORD</span>');
    if (varnt.id !== 'normal') badges.push(`<span class="badge var" style="color:${varnt.color};border-color:${varnt.color}66">${varnt.name.toUpperCase()}</span>`);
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
        <div><span>Technique</span><b>${STYLES[sp.style].name}</b></div>
      </div>
      <p class="lore">${sp.desc}</p>
      <div class="result-actions">
        <button class="secondary" id="resultPostcard">Save Postcard</button>
        <button class="primary" id="resultContinue">Continue</button>
      </div>
    </div>`;
    openModal('result', html, true);
    const cv = document.getElementById('resultCanvas');
    if (cv) Art.drawFishInto(cv.getContext('2d'), sp, 0, 0, cv.width, cv.height);
    const btn = document.getElementById('resultContinue');
    if (btn) btn.onclick = () => { Sound.play('click'); closeModal(); };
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
    Sound.play('click');
  }
  function closeModal() {
    if (!modalOpen) return;
    stopTankAnim();
    modalOpen = null; modalLocked = false;
    modalRoot.classList.add('hidden');
    sheet.innerHTML = '';
    if (mode === 'result') { mode = 'idle'; bobber = null; pending = null; }
    updateHud();
  }

  /* ------------------------------------------------------------
     ATLAS
     ------------------------------------------------------------ */
  function openAtlas() {
    if (!atlasSelected || !REALM_BY_ID[atlasSelected]) atlasSelected = state.realm;
    renderAtlas(true);
  }
  function refreshAtlas() { renderAtlas(false); }
  function atlasHtml() {
    const sel = REALM_BY_ID[atlasSelected] || realm;
    const cards = REALMS.map(r => {
      const caught = SPECIES_BY_REALM[r.id].filter(sp => compHas(sp.id)).length;
      const locked = state.level < r.level;
      const here = r.id === state.realm;
      const isSel = r.id === sel.id;
      return `<div class="realm-card ${locked ? 'locked' : ''} ${here ? 'current' : ''} ${isSel ? 'sel' : ''}" data-realm="${r.id}">
        <canvas width="320" height="180" data-bg="${r.id}"></canvas>
        <div class="realm-body">
          <div class="realm-name">${r.name}${here ? ' <em>· here</em>' : ''}</div>
          <div class="realm-tag">${r.tag}</div>
          <div class="realm-meta"><span>Lv ${r.level}+</span><span>${caught}/7 caught</span><span class="${locked ? 'locked-txt' : 'go'}">${locked ? 'LOCKED' : (here ? 'CURRENT' : 'VIEW')}</span></div>
        </div>
      </div>`;
    }).join('');
    const selCaught = SPECIES_BY_REALM[sel.id].filter(sp => compHas(sp.id)).length;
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
      <div class="rd-meta"><span>${selCaught} / 7 species caught</span>${rosterHtml}<span>Baits: ${baitNames}</span></div>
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
    const list = SPECIES.filter(sp => compFilter === 'all' || sp.realm === compFilter);
    const cards = list.map(sp => {
      const e = state.comp[sp.id]; const has = !!(e && e.count > 0); const tier = TIERS[sp.tier];
      return `<div class="fish-card ${has ? 'caught' : 'uncaught'} ${sp.id === compSelected ? 'sel' : ''}" data-fish-card="${sp.id}">
        <canvas width="128" height="72" data-fish="${sp.id}" data-sil="${has ? 0 : 1}"></canvas>
        <div class="fc-tier" style="background:${tier.color};box-shadow:0 0 7px ${tier.color}, 0 0 0 1.5px rgba(0,0,0,.55)"></div>
        <div class="fc-name" style="color:${has ? tier.color : '#5b6b80'}">${has ? sp.name : '???'}</div>
        ${has ? `<div class="fc-count">×${e.count}</div>` : ''}
      </div>`;
    }).join('');

    const sp = SPECIES_BY_ID[compSelected] || SPECIES[0];
    const e = state.comp[sp.id]; const has = !!(e && e.count > 0);
    const tier = TIERS[sp.tier], realmR = REALM_BY_ID[sp.realm], st = STYLES[sp.style];
    const bait = BAITS.find(b => b.id === sp.bait), depth = DEPTHS_BY_ID[sp.depth];
    const minLvl = minLevelOf(sp);
    const variantsFound = has ? VARIANTS.filter(v => v.id !== 'normal' && e.variants[v.id]).map(v => v.name).join(', ') : '';
    const detail = `<div class="detail">
      <div class="detail-art"><canvas width="320" height="178" data-fish="${sp.id}" data-sil="${has ? 0 : 1}"></canvas></div>
      <h3 style="color:${has ? tier.color : '#93a4b8'}">${has ? sp.name : '???'}</h3>
      <div class="d-chips">
        <span class="tier-chip" style="background:${tier.color}22;color:${tier.color};border-color:${tier.color}66">${tier.name}</span>
        <span class="tier-chip" style="background:#ffffff10;color:#cfe0f0;border-color:#ffffff22">${st.name}</span>
      </div>
      <div class="d-lore">${has ? sp.desc : 'Not yet caught. Every fish in this compendium can be found — match the realm, depth and bait.'}</div>
      <div class="d-rows">
        <div><span>Realm</span><b>${realmR.name}</b></div>
        <div><span>Depth</span><b>${depth.name}</b></div>
        <div><span>Preferred bait</span><b><i class="dot" style="background:${bait.color}"></i>${bait.name}</b></div>
        <div><span>Min level</span><b>Lv ${minLvl}+</b></div>
        <div><span>Technique</span><b>${st.name}${state.level < st.level ? ` (unlocks Lv ${st.level})` : ''}</b></div>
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
  }
  function refreshCompendium() {
    sheet.innerHTML = compendiumHtml();
    decorateCompendium();
    const sel = sheet.querySelector('.fish-card.sel');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function openCompendium() {
    if (!compSelected) {
      for (const sp of SPECIES) { if (!compHas(sp.id)) { compSelected = sp.id; break; } }
      if (!compSelected) compSelected = SPECIES[0].id;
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
      <span style="color:${tier.color}">${sp.name}</span>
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
        </div>
        <div class="tank-side">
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
    save();
    updateTankSide();
  }

  function openTank() {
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
     TACKLE SHOP
     ------------------------------------------------------------ */
  function shopHtml() {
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
    }).join('');
    const baits = BAITS.map(b => {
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
    return `<div class="modal-head"><h2>Tackle Shop</h2><div class="head-note gold">◆ ${fmt(state.coins)} coins</div><button class="xbtn" data-close>✕</button></div>
      <div class="shop-cols">
        <div class="shop-col"><h4>Rods</h4>${rods}</div>
        <div class="shop-col"><h4>Bait <small>— unlock once, use forever</small></h4>${baits}</div>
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
        </ol>
        <h3>Techniques</h3>
        <div class="help-styles">${styleRows}</div>
        <p class="help-foot">Everything is playable with mouse or touch alone — Song of the Catch has on-screen ◀ ▶ ● buttons, and the keyboard shortcuts (←/→ or A/D, SPACE) still work too. Coins buy rods (easier fights, better quality and luck) and permanent bait unlocks. Progress saves automatically. Press ESC to close menus. Sound on/off is the ♪ button. The <b>Tank</b> is a quiet corner where your catches swim, and each result card can be saved as a postcard.</p>
      </div>`;
  }
  function openHelp(lock) {
    openModal('help', helpHtml(), lock);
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
    } else if (mode === 'wait') {
      if (bobber) bobber.dip = Math.max(0, bobber.dip - dt * 26);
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
            x: hookedSprite.x + (Math.random() - 0.5) * 70, y: Math.min(bobber ? bobber.y : 372, 380) + Math.random() * 26,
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
    tipPos.x = HAND.x + Math.cos(rodAngle) * rodLenCur;
    tipPos.y = HAND.y + Math.sin(rodAngle) * rodLenCur;
  }

  function drawRod(g) {
    const dx = tipPos.x - HAND.x, dy = tipPos.y - HAND.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bend = mode === 'fight' ? 16 + Math.sin(time * 9) * 6 : mode === 'charge' ? 8 + power * 26 : 10;
    const cx = (HAND.x + tipPos.x) / 2 + nx * bend;
    const cy = (HAND.y + tipPos.y) / 2 + ny * bend;
    g.moveTo(HAND.x, HAND.y); g.quadraticCurveTo(cx, cy, tipPos.x, tipPos.y);
    g.stroke({ width: 6, color: 0x241710, alpha: 0.96, cap: 'round' });
    g.moveTo(HAND.x, HAND.y); g.quadraticCurveTo(cx, cy, tipPos.x, tipPos.y);
    g.stroke({ width: 2.4, color: 0xc0925a, alpha: 0.95, cap: 'round' });
    g.circle(HAND.x - 4, HAND.y + 7, 7).fill({ color: 0x16100b, alpha: 1 });
    g.circle(HAND.x - 4, HAND.y + 7, 3.4).fill({ color: 0x93a7bc, alpha: 1 });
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

    // water shimmer
    for (let i = 0; i < 5; i++) {
      const y = HORIZON + 46 + i * 82 + Math.sin(time * 0.6 + i * 1.3) * 6;
      g.moveTo(0, y);
      for (let x = 0; x <= W; x += 160) g.lineTo(x, y + Math.sin(x * 0.006 + time * 0.7 + i) * 7);
      g.stroke({ width: 2 + (i % 2) * 1.5, color: accentNum, alpha: 0.05 });
    }

    // Depth guide lines are onboarding only: first realm (Mossbank Millpond) only.
    const firstRealm = realm.index === 0;
    const showZones = firstRealm && (mode === 'idle' || mode === 'charge' || mode === 'cast' || mode === 'wait' || mode === 'bite');
    // depth dividers
    if (showZones) {
      for (const dx of [X_DIV1, X_DIV2]) {
        for (let y = HORIZON + 26; y < 636; y += 28) { g.moveTo(dx, y); g.lineTo(dx, y + 12); }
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

    // cast / bobber visuals
    if (mode === 'cast') {
      const p = clamp(castT / 0.55, 0, 1);
      const bx = castFrom.x + (castTo.x - castFrom.x) * p;
      const by = castFrom.y + (castTo.y - castFrom.y) * p - Math.sin(p * Math.PI) * 96;
      drawLine(g, tipPos.x, tipPos.y, bx, by, 6);
      drawBobber(g, bx, by);
    } else if (bobber && (mode === 'wait' || mode === 'bite' || mode === 'fight')) {
      const by = bobber.y + (bobber.dip || 0) + (mode === 'wait' ? Math.sin(time * 2.2) * 1.6 : 0);
      if (mode === 'fight' && hookedSprite) {
        const sw = Math.sin(time * 2.7) * 24 + Math.sin(time * 7.1) * 5;
        const baseY = Math.min(bobber.y, 372);
        hookedSprite.x = bobber.x + sw;
        hookedSprite.y = baseY + Math.abs(Math.sin(time * 4.2)) * -8 + 4;
        hookedSprite.rotation = Math.sin(time * 3.5) * 0.11 + Math.sin(time * 9) * 0.03;
        const baseS = hookedBaseW / 360;
        hookedSprite.scale.set(-baseS, baseS * (1 + Math.sin(time * 5.5) * 0.035));
        const mouthX = hookedSprite.x - hookedBaseW * 0.34;
        const mouthY = hookedSprite.y + 4;
        drawLine(g, tipPos.x, tipPos.y, mouthX, mouthY, 4 + Math.sin(time * 7) * 5);
        // surface splash arcs
        const sy = Math.min(bobber.y, 392);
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

    drawRod(g);

    // charging power meter + landing preview
    if (mode === 'charge') {
      const failing = power < CAST_MIN || power > CAST_MAX;
      const DANGER = 0xff5a6e;
      const zCol = failing ? DANGER : (power < 0.34 ? 0x5fe08a : power < 0.67 ? 0x7fe8ff : 0xb69cff);
      const lx = 250 + power * 850, ly = 452 - power * 120;
      g.ellipse(lx, ly, 30 + Math.sin(time * 8) * 4, 11).stroke({ width: 2.5, color: zCol, alpha: 0.9 });
      g.ellipse(lx, ly, 8, 4).stroke({ width: 2, color: zCol, alpha: 0.8 });
      const gx = 440, gy = 590, gw = 400;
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
      if (mode === 'idle') hint = `HOLD mouse / SPACE to charge a cast  •  Bait: ${(BAITS.find(b => b.id === state.bait) || {}).name || ''}  •  Deeper casts reach rarer water`;
      else if (mode === 'charge') hint = power < CAST_MIN ? 'TOO WEAK — keep holding!' : power > CAST_MAX ? 'TOO STRONG — release sooner!' : 'RELEASE to cast!';
      else if (mode === 'wait') hint = 'Wait for a bite…';
      else if (mode === 'bite') {
        if (pendingDouble) hint = biteStage >= 2 ? 'DOUBLE BITE — CLICK / SPACE AGAIN!' : 'DOUBLE BITE — get ready for the second strike!';
        else hint = 'CLICK / SPACE to set the hook!';
      }
    }
    hintText.text = hint;
    hintText.alpha = hint ? 0.95 : 0;
    if (hint) {
      const tw = Math.min(860, hintText.width + 46);
      g.roundRect(640 - tw / 2, 613, tw, 30, 15).fill({ color: 0x060c16, alpha: 0.42 });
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
    return { x: (e.clientX - r.left) / (r.width || W) * W, y: (e.clientY - r.top) / (r.height || H) * H };
  }
  function forwardPointer(type, p) {
    if (!mini) return;
    mini.pointer(type, p.x - INNER.x, p.y - INNER.y);
  }

  canvasEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    ensureAudio();
    const p = toLogical(e); mouse = p;
    if (transition || modalOpen) return;
    if (mode === 'idle') { startCharge('pointer'); }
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
    modalRoot.querySelector('.backdrop').addEventListener('click', () => {
      if (modalOpen && !modalLocked) closeModal();
    });
    sheet.addEventListener('click', (e) => {
      const t = e.target.closest ? e.target.closest('[data-close]') : null;
      if (t) closeModal();
    });
  }

  /* ------------------------------------------------------------
     SCALE THE 1280x720 STAGE TO FIT THE WINDOW
     ------------------------------------------------------------ */
  let renderRes = 0;
  function fitStage() {
    // Use the layout viewport (documentElement.clientWidth/Height) rather than
    // window.innerWidth/Height: on mobile, a fixed-size stage can make innerWidth
    // report an expanded layout viewport, which would throw off the fit.
    const de = document.documentElement;
    const vw = (de && de.clientWidth) || window.innerWidth;
    const vh = (de && de.clientHeight) || window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    stageEl.style.transform = `translate(-50%, -50%) scale(${s})`;
    // Render the Pixi canvas at the real displayed pixel density, so the bitmap
    // maps ~1:1 onto device pixels instead of being upscaled from 1280x720.
    // (CSS size stays 1280x720 via #game width/height; only the backing store changes.)
    const renderer = app && app.renderer;
    if (renderer && typeof renderer.resize === 'function' && renderer.gl) {
      const res = Math.max(1, Math.min(3, s * (window.devicePixelRatio || 1)));
      if (Math.abs(res - renderRes) > 0.01) {
        renderRes = res;
        try { renderer.resize(W, H, res); } catch (e) { /* ignore */ }
      }
    }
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
    fitStage();
    await app.init({
      canvas: canvasEl,
      width: W, height: H,
      background: 0x05070d,
      antialias: true,
      resolution: 1,
      autoDensity: false
    });
    const stage = app.stage;

    bgSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    bgSprite.anchor.set(0.5);
    bgSprite.position.set(W / 2, H / 2);
    bgSprite.width = W; bgSprite.height = H;
    ambLayer = new PIXI.Container();
    partLayer = new PIXI.Container();
    fxLayer = new PIXI.Container();
    hudGfx = new PIXI.Graphics();
    fightLayer = new PIXI.Container();
    textLayer = new PIXI.Container();
    // Everything that belongs to the scene (background, angler, rod, ambient life,
    // particles, fight line/HUD-gfx) lives in one container so the travel zoom moves
    // the whole picture together. Fight panel + text overlays stay outside it.
    world = new PIXI.Container();
    world.pivot.set(W / 2, H / 2);
    world.position.set(W / 2, H / 2);
    world.addChild(bgSprite, ambLayer, partLayer, fxLayer, hudGfx);
    stage.addChild(world, fightLayer, textLayer);

    // zone labels
    const zoneDefs = [
      { x: (250 + X_DIV1) / 2, text: 'SHALLOWS' },
      { x: (X_DIV1 + X_DIV2) / 2, text: 'MIDWATER' },
      { x: (X_DIV2 + 1100) / 2, text: 'DEEP' }
    ];
    zoneLabels = zoneDefs.map(z => {
      const t = new PIXI.Text({ text: z.text, style: { fontFamily: FONT, fontSize: 13, fill: realm.pal.accent, fontWeight: 'bold', letterSpacing: 2 } });
      t.anchor.set(0.5); t.position.set(z.x, 342); t.alpha = 0.55;
      textLayer.addChild(t);
      return t;
    });
    hintText = new PIXI.Text({ text: '', style: { fontFamily: FONT, fontSize: 14, fill: '#eaf4ff', fontWeight: 'bold', letterSpacing: 1 } });
    hintText.anchor.set(0.5); hintText.position.set(640, 628);
    textLayer.addChild(hintText);
    biteText = new PIXI.Text({ text: '!', style: { fontFamily: FONT, fontSize: 52, fill: '#ffd166', fontWeight: 'bold', stroke: { color: '#3a1e00', width: 6 } } });
    biteText.anchor.set(0.5); biteText.alpha = 0;
    textLayer.addChild(biteText);
    biteNote = new PIXI.Text({ text: '', style: { fontFamily: FONT, fontSize: 15, fill: '#ffd166', fontWeight: 'bold', letterSpacing: 1.5, stroke: { color: '#1a0e00', width: 4 } } });
    biteNote.anchor.set(0.5); biteNote.alpha = 0;
    textLayer.addChild(biteNote);

    bindTopButtons();
    fitStage();
    updateHud();
    setRealm();
    Sound.setMuted(state.muted);

    // first-time intro
    if (!state.introSeen) {
      state.introSeen = true; save();
      openHelp(true);
    }

    app.ticker.add((ticker) => {
      const dt = Math.min(0.05, ticker.deltaMS / 1000);
      time += dt;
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
    spawnLeap() { return !!spawnAmbientLeap(true); },
    forceNextDoubleBite() { forceDoubleBite = true; },
    skipWait() { if (mode === 'wait' && pending) waitT = 0.0001; },
    winFight() { if (mini && !mini.finished) { mini.won = true; mini.progress = 1; mini.finished = true; } },
    loseFight() { if (mini && !mini.finished) { mini.won = false; mini.progress = 0; mini.finished = true; } },
    openModal(id) {
      if (id === 'atlas') openAtlas();
      else if (id === 'compendium') openCompendium();
      else if (id === 'shop') openShop();
      else if (id === 'tank') openTank();
      else if (id === 'help') openHelp(false);
    },
    closeModal,
    debugFight(spId) {
      const sp = SPECIES_BY_ID[spId];
      if (!sp) return false;
      bobber = { x: 760, y: 380, dip: 0 }; pending = sp; castPower = 0.6;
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
