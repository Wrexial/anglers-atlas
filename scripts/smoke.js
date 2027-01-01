/* Headless smoke test for Angler's Atlas.
   Run: node scripts/smoke.js
   Requires Google Chrome / Edge installed (puppeteer-core, no browser download). */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium'
].filter(Boolean);

(async () => {
  const exe = CHROME_CANDIDATES.find(p => fs.existsSync(p));
  if (!exe) { console.error('No Chrome/Edge found'); process.exit(1); }
  const shotsDir = path.join(__dirname, '..', 'shots');
  const extraDir = path.join(__dirname, '..', 'smoke-out');
  fs.mkdirSync(shotsDir, { recursive: true });
  fs.mkdirSync(extraDir, { recursive: true });
  // Curated README screenshots are refreshed in shots/; everything else goes to git-ignored smoke-out/.
  const CURATED = new Set(['01-idle.png', '02-atlas.png', '03-compendium.png', '04-shop.png', '05-help.png', '06-fight-tap.png', '11-fight-rhythm.png', '13-fight-duel.png', '14-fight-mythic.png', '15-result.png', '18-tank.png', '19-journal.png', '20-endgame.png', '21-cloud.png', '22-wild-spot.png', '23-levelup.png', 'mobile-portrait.png', 'travel.png']);
  const shot = (name) => path.join(CURATED.has(name) ? shotsDir : extraDir, name);

  const errors = [];
  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,720', '--mute-audio']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  page.on('pageerror', e => { errors.push('PAGEERROR: ' + e.message); });
  page.on('console', m => {
    if (m.type() === 'error') errors.push('CONSOLE ERROR: ' + m.text());
    else if (m.type() === 'warning' && /pixi|webgl/i.test(m.text())) console.log('[warn]', m.text().slice(0, 200));
  });
  const url = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');
  await page.goto(url, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2200));

  const status = await page.evaluate(() => ({
    aa: !!window.AA,
    mode: window.AA && window.AA.mode,
    errbox: document.getElementById('errbox').textContent,
    modal: document.getElementById('modalRoot').className,
    canvas: (() => { const c = document.getElementById('game'); const r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cssW: r.width, cssH: r.height }; })()
  }));
  console.log('BOOT:', JSON.stringify(status));
  const introInfo = await page.evaluate(() => ({ sheet: document.getElementById('sheet').className, text: document.getElementById('sheet').innerText.slice(0, 80) }));
  if (!/sheet-welcome/.test(introInfo.sheet)) throw new Error('WELCOME INTRO FAILED: ' + JSON.stringify(introInfo));

  // close intro modal
  await page.evaluate(() => { if (window.AA) window.AA.closeModal(); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: shot('01-idle.png') });

  // --- early-game pacing: Lv 1 shows only the core fishing UI ---
  const pacingEarly = await page.evaluate(() => {
    const hidden = sel => { const el = document.querySelector(sel); return !el || el.classList.contains('unlock-hidden'); };
    return {
      level: window.AA.state.level,
      xpNeed1: window.GAME_DATA.xpNeed(1),
      xpNeed2: window.GAME_DATA.xpNeed(2),
      xpNeed3: window.GAME_DATA.xpNeed(3),
      xpNeed4: window.GAME_DATA.xpNeed(4),
      xpNeed5: window.GAME_DATA.xpNeed(5),
      xpNeed6: window.GAME_DATA.xpNeed(6),
      xpNeed8: window.GAME_DATA.xpNeed(8),
      nextUnlock: (document.getElementById('nextUnlock') || {}).textContent || '',
      atlasHidden: hidden('.topbtns [data-modal="atlas"]'),
      journalHidden: hidden('.topbtns [data-modal="journal"]'),
      tankHidden: hidden('.topbtns [data-modal="tank"]'),
      envHidden: hidden('#envChip'),
      spotChip: !!document.getElementById('spotChip'),
      creelChip: !!document.querySelector('.creel-chip'),
      hotspotBlocked: !window.AA.spawnHotspot(),
      hotspots: window.AA.hotspots,
      snags: window.AA.snags
    };
  });
  await page.evaluate(() => window.AA.openModal('shop'));
  await new Promise(r => setTimeout(r, 350));
  const shopEarly = await page.evaluate(() => ({
    cols: document.querySelectorAll('.shop-col').length,
    mods: document.querySelectorAll('[data-buy-mod]').length,
    craft: document.querySelectorAll('[data-craft]').length,
    cook: document.querySelectorAll('[data-cook]').length,
    skills: document.querySelectorAll('[data-style-skill]').length,
    rodItems: document.querySelectorAll('.shop-col:nth-child(1) .shop-item').length,
    baitItems: document.querySelectorAll('.shop-col:nth-child(2) .shop-item').length
  }));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 150));
  const scheduleInfo = await page.evaluate(() => {
    const items = window.AA.unlockSchedule();
    const by = {};
    items.forEach(it => { (by[it.level] = by[it.level] || []).push(it.name); });
    const bad = [];
    for (let lv = 2; lv <= 42; lv++) if (!by[lv] || by[lv].length !== 1) bad.push(lv + ':' + (by[lv] ? by[lv].length : 0));
    const catalog = window.AA.unlockCatalog();
    const missing = [];
    for (const it of catalog) if (!it.text || !it.desc || !it.where) missing.push(it.level + ':' + it.kind + ':' + it.text);
    const lv4 = catalog.filter(i => i.level === 4).map(i => i.kind + ':' + i.text);
    const lv14 = catalog.filter(i => i.level === 14).map(i => i.kind + ':' + i.text);
    const lv17 = catalog.filter(i => i.level === 17).map(i => i.kind + ':' + i.text);
    const lv23 = (catalog.find(i => i.level === 23) || {});
    const lv35 = (catalog.find(i => i.level === 35) || {});
    return { count: items.length, bad, lv2: by[2] || [], lv3: by[3] || [], lv4: by[4] || [], lv10: by[10] || [], lv12: by[12] || [], lv17: by[17] || [], catalogSize: catalog.length, missing, catLv4: lv4, catLv14: lv14, catLv17: lv17, upgradesDesc: lv23.desc || '', trawlWhere: lv35.where || '' };
  });
  if (!(pacingEarly.level === 1 && pacingEarly.xpNeed1 === 140 && pacingEarly.xpNeed2 === 160 &&
    pacingEarly.xpNeed3 === 220 && pacingEarly.xpNeed4 === 280 && pacingEarly.xpNeed5 === 320 &&
    pacingEarly.xpNeed6 === 350 && pacingEarly.xpNeed8 === 435 && /Next Lv 2: World Atlas/.test(pacingEarly.nextUnlock) &&
    pacingEarly.atlasHidden && pacingEarly.journalHidden && pacingEarly.tankHidden &&
    pacingEarly.envHidden && !pacingEarly.spotChip && !pacingEarly.creelChip &&
    pacingEarly.hotspotBlocked && pacingEarly.hotspots === 0 && pacingEarly.snags === 0 &&
    shopEarly.cols === 2 && shopEarly.mods === 0 && shopEarly.craft === 0 && shopEarly.cook === 0 && shopEarly.skills === 0 &&
    shopEarly.rodItems === 2 && shopEarly.baitItems === 2 &&
    scheduleInfo.count === 41 && scheduleInfo.bad.length === 0 &&
    scheduleInfo.lv2.length === 1 && /World Atlas/.test(scheduleInfo.lv2[0]) &&
    scheduleInfo.lv3.length === 1 && /Coralwake/.test(scheduleInfo.lv3[0]) &&
    scheduleInfo.lv4.length === 1 && /Journal/.test(scheduleInfo.lv4[0]) &&
    scheduleInfo.lv10.length === 1 && /Inn Orders/.test(scheduleInfo.lv10[0]) &&
    scheduleInfo.lv12.length === 1 && /Time & weather/.test(scheduleInfo.lv12[0]) &&
    scheduleInfo.lv17.length === 1 && /Fishing Spots/.test(scheduleInfo.lv17[0]) &&
    scheduleInfo.catalogSize > 41 && scheduleInfo.missing.length === 0 &&
    scheduleInfo.catLv4.some(t => /bait:New bait in Tackle: Glowbug/.test(t)) &&
    scheduleInfo.catLv14.some(t => /bait:New bait in Tackle: Spirit Bait/.test(t)) &&
    /Tough Line/.test(scheduleInfo.upgradesDesc) && /Keen Hook/.test(scheduleInfo.upgradesDesc) &&
    /deep water/.test(scheduleInfo.trawlWhere))) {
    throw new Error('EARLY PACING FAILED: ' + JSON.stringify({ pacingEarly, shopEarly, scheduleInfo }));
  }

  // top-bar buttons must keep identical sizes when the sound toggle changes its glyph
  const topOn = await page.evaluate(() => Array.from(document.querySelectorAll('.topbtns button')).map(b => { const r = b.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }));
  await page.click('#muteBtn');
  await new Promise(r => setTimeout(r, 180));
  const topOff = await page.evaluate(() => Array.from(document.querySelectorAll('.topbtns button')).map(b => { const r = b.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }));
  await page.click('#muteBtn');
  await new Promise(r => setTimeout(r, 180));
  console.log('TOPBAR:', JSON.stringify({ on: topOn, off: topOff, stable: JSON.stringify(topOn) === JSON.stringify(topOff) }));

  // --- art generation stress test ---
  const artRes = await page.evaluate(() => {
    try {
      const t0 = performance.now();
      const D = window.GAME_DATA;
      let n = 0;
      for (const sp of D.SPECIES) { window.Art.getFishCanvas(sp); window.Art.getFishTexture(sp); window.Art.getSilhouetteTexture(sp); n++; }
      let bg = 0;
      for (const r of D.REALMS) { window.Art.getBackgroundCanvas(r); bg++; }
      return { ok: true, fish: n, bg, ms: Math.round(performance.now() - t0) };
    } catch (e) { return { ok: false, error: e.stack || String(e) }; }
  });
  console.log('ART:', JSON.stringify(artRes));

  // --- minigame logic + winnability test ---
  const miniRes = await page.evaluate(() => {
    const out = {};
    const D = window.GAME_DATA;
    const spFor = { tap: 'minnow', mash: 'bluegill', bar: 'dace', aim: 'mudcrab', tension: 'carp', rhythm: 'pickerel', tug: 'mireking', trace: 'obsidian', duel: 'grandfather' };
    // Pointer-only bot: every minigame must be winnable with touch / mouse alone.
    function stepInput(m, style) {
      switch (style) {
        case 'tap':
          if (Math.abs(m.ringR - m.targetR) <= m.win * 0.4) m.pointer('down', 256, 86);
          break;
        case 'mash':
          if (m.phase !== 'thrash') m.pointer('down', 256, 90);
          break;
        case 'bar':
          m.pointer('move', m.track.x + m.fx * m.track.w, 0);
          break;
        case 'aim':
          if (m.lockT <= 0) m.pointer('down', m.fishX, m.fishY);
          break;
        case 'tension':
          if (m.t > m.hi - 0.03) m.pointer('up'); else if (m.t < m.lo + 0.07) m.pointer('down');
          break;
        case 'tug': {
          const push = Math.max(-1, Math.min(1, m.fishPull * m.fs / m.ps));
          m.pointer('move', 256 + push * 140, 96);
          break;
        }
        case 'rhythm':
          if (m.gap <= 0 && Math.abs(m.t - m.TT) <= m.tol * 0.5) {
            const c = m.buttonCenter(m.beats[m.idx]);
            m.pointer('down', c.x, c.y);
          }
          break;
        case 'trace':
          m.pointer('move', m.bead.x, m.bead.y);
          break;
      }
    }
    for (const style of Object.keys(spFor)) {
      try {
        const sp = D.SPECIES_BY_ID[spFor[style]];
        const m = window.Minigames.create(style, { d: 1.0, tier: sp.tier >= 3 ? 3 : 1, sp });
        let steps = 0;
        const seen = new Set();
        while (!m.finished && steps < 5000) {
          steps++;
          const active = style === 'duel' ? (m.sub || null) : m;
          if (active) {
            if (!seen.has(active)) seen.add(active);
            const subStyle = style === 'duel' ? (D.STYLES[m.styles[m.idx]] && m.styles[m.idx]) : style;
            if (style !== 'duel' || m.transT <= 0) stepInput(active, subStyle);
          }
          m.update(0.016);
        }
        out[style] = { won: m.won, finished: m.finished, steps, progress: +(+m.progress).toFixed(2), phases: style === 'duel' ? m.styles.join('+') : undefined };
      } catch (e) { out[style] = { error: e.stack || String(e) }; }
    }
    // keyboard controls still work for Song of the Catch
    try {
      const sp = D.SPECIES_BY_ID[spFor.rhythm];
      const m = window.Minigames.create('rhythm', { d: 1.0, tier: 1, sp });
      let steps = 0;
      while (!m.finished && steps < 5000) {
        steps++;
        if (m.gap <= 0 && Math.abs(m.t - m.TT) <= m.tol * 0.5) m.key(['ArrowLeft', 'ArrowRight', 'Space'][m.beats[m.idx]], true);
        m.update(0.016);
      }
      out.rhythmKeyboard = { won: m.won, finished: m.finished, steps };
    } catch (e) { out.rhythmKeyboard = { error: e.stack || String(e) }; }
    // mashing during a thrash must fill the red bar and break the line
    try {
      const sp = D.SPECIES_BY_ID[spFor.mash];
      const m = window.Minigames.create('mash', { d: 1.0, tier: 1, sp });
      let guard = 0;
      while (m.phase !== 'thrash' && guard++ < 2000) m.update(0.016);
      let presses = 0;
      while (!m.finished && presses < 12) { m.pointer('down', 256, 90); presses++; }
      out.mashSnap = { finished: m.finished, won: m.won, presses, snap: +(+m.snap).toFixed(2), progress: +(+m.progress).toFixed(2) };
    } catch (e) { out.mashSnap = { error: e.stack || String(e) }; }
    // Current Trace: all four current patterns stay in bounds and are winnable
    try {
      const sp = D.SPECIES_BY_ID[spFor.trace];
      const res = {};
      for (const pat of ['serpentine', 'zigzag', 'whirlpool', 'undertow']) {
        for (const mot of (pat === 'whirlpool' ? ['sweep'] : ['sweep', 'full'])) {
          const m = window.Minigames.create('trace', { d: 1.0, tier: 2, sp });
          m.pat = pat; m.motion = mot;
          let inb = true;
          for (let ti = 0; ti <= 8; ti++) for (let si = 0; si <= 24; si++) {
            const pt = m.path(si / 24, ti * 0.5);
            if (!(pt.x >= 6 && pt.x <= 506 && pt.y >= 24 && pt.y <= 182)) inb = false;
          }
          m.bead = m.beadAt(0); m.orb.x = m.bead.x; m.orb.y = m.bead.y;
          let steps = 0;
          while (!m.finished && steps < 5000) { steps++; stepInput(m, 'trace'); m.update(0.016); }
          res[pat + '/' + mot] = { won: m.won, inBounds: inb, steps };
        }
      }
      out.tracePatterns = res;
    } catch (e) { out.tracePatterns = { error: e.stack || String(e) }; }
    // random-input robustness: must never throw or hang
    try {
      for (const style of ['tap', 'mash', 'bar', 'aim', 'tension', 'rhythm', 'tug', 'trace', 'duel']) {
        const sp = D.SPECIES_BY_ID[spFor[style]];
        for (let trial = 0; trial < 3; trial++) {
          const m = window.Minigames.create(style, { d: 1.75, tier: 4, sp });
          for (let i = 0; i < 3000 && !m.finished; i++) {
            if (Math.random() < 0.15) m.pointer('move', Math.random() * 512, Math.random() * 188);
            if (Math.random() < 0.08) m.pointer('down', Math.random() * 512, Math.random() * 188);
            if (Math.random() < 0.08) m.pointer('up', Math.random() * 512, Math.random() * 188);
            if (Math.random() < 0.1) m.key(['Space', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Enter'][Math.floor(Math.random() * 6)], true);
            if (Math.random() < 0.1) m.key(['Space', 'ArrowLeft', 'ArrowRight'][Math.floor(Math.random() * 3)], false);
            m.update(0.016);
          }
          if (!(m.progress >= 0 && m.progress <= 1)) throw new Error('progress out of bounds in ' + style + ': ' + m.progress);
        }
      }
      out.random = 'ok';
    } catch (e) { out.random = { error: e.stack || String(e) }; }
    return out;
  });
  console.log('MINIGAMES:', JSON.stringify(miniRes, null, 1));

  async function until(fn, timeout, interval, arg) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 8000)) {
      if (await page.evaluate(fn, arg)) return true;
      await new Promise(r => setTimeout(r, interval || 60));
    }
    return false;
  }

  // Cast until the game-time power meter reaches the target (robust to slow headless FPS).
  async function castAt(targetPower) {
    await castAtXY(640, 420, targetPower);
  }
  async function castAtXY(x, y, targetPower) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await until(p => window.AA.mode === 'charge' && window.AA.power >= p, 5000, 25, targetPower);
    await page.mouse.up();
  }

  // Close a modal chain (e.g. result -> level-up popup) during regression tests.
  async function closeAllModals() {
    for (let i = 0; i < 5; i++) {
      const open = await page.evaluate(() => !document.getElementById('modalRoot').classList.contains('hidden'));
      if (!open) break;
      await page.evaluate(() => window.AA.closeModal());
      await new Promise(r => setTimeout(r, 110));
    }
  }

  // --- full cast -> bite -> fight -> catch flow ---
  await castAt(0.5);
  await new Promise(r => setTimeout(r, 250));
  const m1 = await page.evaluate(() => window.AA.mode);
  await until(() => window.AA.mode === 'wait', 6000);
  const m2 = await page.evaluate(() => { window.AA.skipWait(); return window.AA.mode; });
  await until(() => window.AA.mode === 'bite', 4000);
  const m3 = await page.evaluate(() => window.AA.mode + '|' + (window.AA.pending ? window.AA.pending.id : 'none'));
  // A hook may take one click or two (double bite), so click until the fight starts.
  for (let k = 0; k < 3; k++) {
    await page.mouse.click(640, 420);
    await new Promise(r => setTimeout(r, 320));
    if ((await page.evaluate(() => window.AA.mode)) !== 'bite') break;
  }
  const m4 = await page.evaluate(() => window.AA.mode + '|' + (window.AA.mini ? window.AA.mini.constructor.name : ''));
  await page.screenshot({ path: shot('10-fight-flow.png') });
  await page.evaluate(() => window.AA.winFight());
  await new Promise(r => setTimeout(r, 450));
  const res = await page.evaluate(() => ({
    mode: window.AA.mode,
    modal: document.getElementById('modalRoot').className,
    sheet: document.getElementById('sheet').innerText.slice(0, 120).replace(/\n/g, ' | '),
    catches: window.AA.state.stats.catches, comp: Object.keys(window.AA.state.comp).length,
    coins: window.AA.state.coins, xp: window.AA.state.xp, level: window.AA.state.level,
    postcardBtn: !!document.getElementById('resultPostcard'),
    keepBtn: !!document.getElementById('resultKeep'), releaseBtn: !!document.getElementById('resultRelease'),
    tank: window.AA.tank
  }));
  if (!(res.level === 1 && !res.postcardBtn && !res.keepBtn && !res.releaseBtn)) {
    throw new Error('FIRST CATCH PACING FAILED (Lv 1 result should stay simple): ' + JSON.stringify(res));
  }
  console.log('FLOW:', JSON.stringify({ afterCast: m1, afterSkip: m2, bite: m3, fight: m4, res }));
  await page.screenshot({ path: shot('result-lv1.png') });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 300));

  // Second catch: a new species reaches Lv 2, which unlocks exactly ONE thing (World Atlas).
  const secondId = await page.evaluate(() => {
    const st = window.AA.state;
    const sp = window.GAME_DATA.SPECIES_BY_REALM.millpond.find(s => !st.comp[s.id] && s.tier <= 2) || window.GAME_DATA.SPECIES_BY_REALM.millpond[0];
    return sp.id;
  });
  await page.evaluate(id => window.AA.debugFight(id), secondId);
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 3000);
  const res2 = await page.evaluate(() => ({
    level: window.AA.state.level,
    postcardBtn: !!document.getElementById('resultPostcard'),
    keepBtn: !!document.getElementById('resultKeep'), releaseBtn: !!document.getElementById('resultRelease'),
    atlasVisible: !document.querySelector('.topbtns [data-modal="atlas"]').classList.contains('unlock-hidden'),
    coralLocked: window.AA.state.level < window.GAME_DATA.REALM_BY_ID.coralwake.level
  }));
  if (!(res2.level === 2 && !res2.postcardBtn && !res2.keepBtn && !res2.releaseBtn && res2.atlasVisible && res2.coralLocked)) {
    throw new Error('LV2 UNLOCK PACING FAILED: ' + JSON.stringify(res2));
  }
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 350));
  const levelupInfo = await page.evaluate(() => ({
    sheet: document.getElementById('sheet').className,
    text: document.getElementById('sheet').innerText,
    items: document.querySelectorAll('.lu-item').length,
    desc: (document.querySelector('.lu-desc') || {}).textContent || '',
    where: (document.querySelector('.lu-where') || {}).textContent || '',
    open: !document.getElementById('modalRoot').classList.contains('hidden')
  }));
  if (!(levelupInfo.open && /sheet-levelup/.test(levelupInfo.sheet) && /Level Up!/.test(levelupInfo.text) &&
    /World Atlas/.test(levelupInfo.text) && levelupInfo.items === 1 &&
    /all 12 realms/.test(levelupInfo.desc) && /Atlas button/.test(levelupInfo.where))) {
    throw new Error('LEVEL-UP POPUP FAILED: ' + JSON.stringify(levelupInfo));
  }
  await page.screenshot({ path: shot('23-levelup.png') });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 200));
  console.log('LEVEL-UP POPUP:', JSON.stringify({ sheet: levelupInfo.sheet, hasLv2: /Lv 2/.test(levelupInfo.text), items: levelupInfo.items }));

  // Jump to Lv 6 for the Creel/Postcard result regression (Lv 6 unlocks Creel + Postcards).
  await page.evaluate(() => window.AA.forceLevel(6));
  const thirdId = await page.evaluate(() => {
    const st = window.AA.state;
    const sp = window.GAME_DATA.SPECIES_BY_REALM.millpond.find(s => !st.comp[s.id] && s.tier <= 2) || window.GAME_DATA.SPECIES_BY_REALM.millpond[0];
    return sp.id;
  });
  await page.evaluate(id => window.AA.debugFight(id), thirdId);
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 3000);
  const res3 = await page.evaluate(() => ({
    level: window.AA.state.level,
    postcardBtn: !!document.getElementById('resultPostcard'),
    keepBtn: !!document.getElementById('resultKeep'), releaseBtn: !!document.getElementById('resultRelease')
  }));
  if (!(res3.level >= 6 && res3.postcardBtn && res3.keepBtn && res3.releaseBtn)) {
    throw new Error('LV6 CREEL/POSTCARD UNLOCK FAILED: ' + JSON.stringify(res3));
  }
  await new Promise(r => setTimeout(r, 180));
  await page.screenshot({ path: shot('15-result.png') });
  const postcardRes = await page.evaluate(() => {
    const btn = document.getElementById('resultPostcard');
    if (!btn) return { ok: false, reason: 'missing' };
    const orig = HTMLAnchorElement.prototype.click;
    let href = '', name = '';
    HTMLAnchorElement.prototype.click = function () { href = this.href; name = this.download; };
    try { btn.click(); } catch (e) { HTMLAnchorElement.prototype.click = orig; return { ok: false, error: String(e) }; }
    HTMLAnchorElement.prototype.click = orig;
    return { ok: href.indexOf('data:image/png') === 0, name, bytes: href.length };
  });
  console.log('POSTCARD:', JSON.stringify(postcardRes));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 250));
  await closeAllModals();

  // --- defeat path ---
  await castAt(0.5);
  await until(() => window.AA.mode === 'wait', 6000);
  await page.evaluate(() => window.AA.skipWait());
  await until(() => window.AA.mode === 'bite', 4000);
  const b1 = await page.evaluate(() => window.AA.mode);
  for (let k = 0; k < 3; k++) {
    await page.mouse.click(640, 420);
    await new Promise(r => setTimeout(r, 300));
    if ((await page.evaluate(() => window.AA.mode)) !== 'bite') break;
  }
  await until(() => window.AA.mode === 'fight', 3000);
  await page.evaluate(() => window.AA.loseFight());
  await until(() => window.AA.mode === 'after' || window.AA.mode === 'idle', 3000);
  const b2 = await page.evaluate(() => ({ mode: window.AA.mode, lost: window.AA.state.stats.lost }));
  console.log('DEFEAT:', JSON.stringify({ bite: b1, after: b2 }));
  await until(() => window.AA.mode === 'idle', 4000);

  // --- underthrow / overthrow cast fails ---
  await until(() => window.AA.mode === 'idle', 4000);
  const failsBefore = await page.evaluate(() => window.AA.state.stats.failedCasts || 0);
  // instant tap = underthrow (power starts at 0.05, below CAST_MIN 0.12)
  await page.mouse.move(640, 420); await page.mouse.down(); await page.mouse.up();
  await until(n => window.AA.mode === 'idle' && (window.AA.state.stats.failedCasts || 0) > n, 5000, 100, failsBefore);
  const underFails = await page.evaluate(() => window.AA.state.stats.failedCasts || 0);
  // hold until the meter passes CAST_MAX 0.90 = overthrow
  await page.mouse.move(640, 420); await page.mouse.down();
  await until(() => window.AA.mode === 'charge' && window.AA.power > 0.93, 5000, 25);
  await page.mouse.up();
  await until(n => window.AA.mode === 'idle' && (window.AA.state.stats.failedCasts || 0) > n, 5000, 100, underFails);
  const overFails = await page.evaluate(() => window.AA.state.stats.failedCasts || 0);
  console.log('CAST-FAILS:', JSON.stringify({ before: failsBefore, afterUnderthrow: underFails, afterOverthrow: overFails, casts: await page.evaluate(() => window.AA.state.stats.casts) }));

  // --- double bite: first hook click arms a second, faster prompt ---
  await page.evaluate(() => { window.AA.forceNextDoubleBite(); });
  await castAt(0.5);
  await until(() => window.AA.mode === 'wait', 6000);
  await page.evaluate(() => window.AA.skipWait());
  await until(() => window.AA.mode === 'bite', 4000);
  const d1 = await page.evaluate(() => ({ double: window.AA.pendingDouble, stage: window.AA.biteStage, mode: window.AA.mode }));
  await page.mouse.click(640, 420);
  await new Promise(r => setTimeout(r, 140));
  const d2 = await page.evaluate(() => ({ double: window.AA.pendingDouble, stage: window.AA.biteStage, mode: window.AA.mode }));
  await page.screenshot({ path: shot('double-bite-stage2.png') });
  await page.mouse.click(640, 420);
  await until(() => window.AA.mode === 'fight', 3000, 50);
  const d3 = await page.evaluate(() => ({ mode: window.AA.mode, mini: window.AA.mini && window.AA.mini.constructor.name }));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultContinue'), 3000);
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 500));
  console.log('DOUBLE-BITE:', JSON.stringify({ atPrompt: d1, afterFirstClick: d2, afterSecondClick: d3 }));

  // Unlock the full system set for the feature regression sweep (Lv 42).
  const pacingMid = await page.evaluate(() => {
    window.AA.forceLevel(42);
    const hidden = sel => { const el = document.querySelector(sel); return !el || el.classList.contains('unlock-hidden'); };
    return {
      level: window.AA.state.level,
      atlasVisible: !hidden('.topbtns [data-modal="atlas"]'),
      journalVisible: !hidden('.topbtns [data-modal="journal"]'),
      tankVisible: !hidden('.topbtns [data-modal="tank"]'),
      envVisible: !hidden('#envChip'),
      spotChip: !!document.getElementById('spotChip'),
      creelChip: !!document.querySelector('.creel-chip')
    };
  });
  if (!(pacingMid.level === 42 && pacingMid.atlasVisible && pacingMid.journalVisible && pacingMid.tankVisible && pacingMid.envVisible && pacingMid.spotChip && pacingMid.creelChip)) {
    throw new Error('MID PACING FAILED: ' + JSON.stringify(pacingMid));
  }
  console.log('PACING:', JSON.stringify({ early: pacingEarly, shop: shopEarly, schedule: scheduleInfo, mid: pacingMid }));

  // --- modals (screenshots + errors) ---
  await page.evaluate(() => window.AA.addCoins(5000));
  let compendiumOrderInfo = null;
  for (const [id, file, wait] of [['atlas', '02-atlas.png', 900], ['compendium', '03-compendium.png', 700], ['shop', '04-shop.png', 500], ['tank', '18-tank.png', 600], ['journal', '19-journal.png', 600], ['help', '05-help.png', 500]]) {
    await page.evaluate(id => window.AA.openModal(id), id);
    await new Promise(r => setTimeout(r, wait));
    if (id === 'compendium') {
      compendiumOrderInfo = await page.evaluate(() => {
        const D = window.GAME_DATA;
        const expected = [];
        for (const r of D.REALMS) {
          D.SPECIES.map((sp, i) => ({ sp, i }))
            .filter(x => x.sp.realm === r.id)
            .sort((a, b) => (a.sp.tier - b.sp.tier) || (a.i - b.i))
            .forEach(x => expected.push(x.sp.id));
        }
        const actual = [...document.querySelectorAll('[data-fish-card]')].map(el => el.dataset.fishCard);
        return { count: actual.length, sorted: actual.length === expected.length && actual.every((id, i) => id === expected[i]), first: actual.slice(0, 10) };
      });
      await page.evaluate(() => { document.querySelector('[data-filter="coralwake"]').click(); });
      await new Promise(r => setTimeout(r, 180));
      compendiumOrderInfo.coral = await page.evaluate(() => [...document.querySelectorAll('[data-fish-card]')].map(el => el.dataset.fishCard));
      await page.evaluate(() => { document.querySelector('[data-filter="all"]').click(); });
      await new Promise(r => setTimeout(r, 180));
      if (!(compendiumOrderInfo.sorted && compendiumOrderInfo.first.join(',') === 'minnow,bluegill,dace,carp,amberfin,pickerel,grandfather,moonveil,dart,wrasse' &&
        compendiumOrderInfo.coral.join(',') === 'dart,wrasse,goby,ray,squidlet,barracuda,leviathan,idol')) {
        throw new Error('COMPENDIUM ORDER FAILED: ' + JSON.stringify(compendiumOrderInfo));
      }
    }
    const len = await page.evaluate(() => ({ sheet: document.getElementById('sheet').innerHTML.length, modal: document.getElementById('modalRoot').className }));
    if (id === 'compendium') console.log('MODAL', id, JSON.stringify(Object.assign({}, len, { order: compendiumOrderInfo })));
    else console.log('MODAL', id, JSON.stringify(len));
    await page.screenshot({ path: shot(file) });
    await page.evaluate(() => window.AA.closeModal());
    await new Promise(r => setTimeout(r, 250));
  }

  // --- fish tank: animated aquarium + adding/removing fish ---
  await page.evaluate(() => window.AA.openModal('tank'));
  await new Promise(r => setTimeout(r, 650));
  const tankBefore = await page.evaluate(() => ({
    modal: document.getElementById('modalRoot').className.replace(' hidden', ''),
    canvas: !!document.getElementById('tankCanvas'),
    cards: document.querySelectorAll('.tank-card').length,
    inTank: document.querySelectorAll('.tank-card.in').length,
    tank: window.AA.tank
  }));
  await page.screenshot({ path: shot('18-tank.png') });
  const tankCard = await page.$('.tank-card');
  if (tankCard) await tankCard.click();
  await new Promise(r => setTimeout(r, 300));
  const tankAfter = await page.evaluate(() => ({ inTank: document.querySelectorAll('.tank-card.in').length, tank: window.AA.tank }));
  console.log('TANK:', JSON.stringify({ before: tankBefore, after: tankAfter }));
  await page.screenshot({ path: shot('tank-toggled.png') });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 250));

  // --- ambient background fish leap ---
  const leapSpawn = await page.evaluate(() => ({ spawned: window.AA.spawnLeap(), count: window.AA.leaps }));
  await new Promise(r => setTimeout(r, 150));
  const leapMid = await page.evaluate(() => window.AA.leaps);
  await new Promise(r => setTimeout(r, 1700));
  const leapEnd = await page.evaluate(() => window.AA.leaps);
  console.log('LEAP:', JSON.stringify({ spawned: leapSpawn, mid: leapMid, end: leapEnd }));

  // --- new systems: environment, goals, creel, upgrades, crafting, hazards, settings ---
  const questCount = await page.evaluate(() => { window.AA.ensureQuests(true); return window.AA.state.quests.length; });
  await page.evaluate(() => window.AA.setTimePhase('night'));
  await new Promise(r => setTimeout(r, 140));
  const envNight = await page.evaluate(() => document.getElementById('envVal').textContent);
  await page.evaluate(() => window.AA.restToNextPhase());
  await new Promise(r => setTimeout(r, 140));
  const envRest = await page.evaluate(() => document.getElementById('envVal').textContent);
  await page.evaluate(() => window.AA.setTimePhase('day'));
  const albumCount = await page.evaluate(() => window.AA.state.postcards.length);

  // keep -> creel -> sell from journal
  await page.evaluate(() => window.AA.debugFight('minnow'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultKeep'), 3000);
  await page.click('#resultKeep');
  await new Promise(r => setTimeout(r, 200));
  const keptN = await page.evaluate(() => window.AA.state.creel.length);
  await closeAllModals();
  await page.evaluate(() => window.AA.openJournal('creel'));
  await new Promise(r => setTimeout(r, 300));
  const coinsBeforeSell = await page.evaluate(() => window.AA.state.coins);
  const sellBtn = await page.$('[data-sell-creel]');
  if (sellBtn) await sellBtn.click();
  await new Promise(r => setTimeout(r, 250));
  const afterSell = await page.evaluate(() => ({ creel: window.AA.state.creel.length, coins: window.AA.state.coins }));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 180));

  // release grants XP; sell awards coins
  await page.evaluate(() => window.AA.debugFight('bluegill'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultRelease'), 3000);
  await page.click('#resultRelease');
  await new Promise(r => setTimeout(r, 220));
  const releaseInfo = await page.evaluate(() => ({ released: window.AA.state.stats.released || 0, creel: window.AA.state.creel.length }));
  await closeAllModals();
  await page.evaluate(() => window.AA.debugFight('dace'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultContinue'), 3000);
  const coinsBeforeSellBtn = await page.evaluate(() => window.AA.state.coins);
  await page.click('#resultContinue');
  await new Promise(r => setTimeout(r, 220));
  const sellInfo = await page.evaluate(() => ({ sold: window.AA.state.stats.sold || 0, coins: window.AA.state.coins }));
  await closeAllModals();

  // rod upgrade + bait crafting from a kept fish
  await page.evaluate(() => window.AA.debugFight('minnow'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultKeep'), 3000);
  await page.click('#resultKeep');
  await new Promise(r => setTimeout(r, 180));
  await closeAllModals();
  await page.evaluate(() => { window.AA.addCoins(2000); window.AA.openModal('shop'); });
  await new Promise(r => setTimeout(r, 350));
  const modBtn = await page.$('[data-buy-mod="line"]');
  if (modBtn) await modBtn.click();
  await new Promise(r => setTimeout(r, 250));
  const craftBtn = await page.$('[data-craft="chum"]');
  if (craftBtn) await craftBtn.click();
  await new Promise(r => setTimeout(r, 250));
  const upgradeInfo = await page.evaluate(() => ({ line: window.AA.state.mods.line, chum: window.AA.state.buffs.chum, creel: window.AA.state.creel.length }));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 180));

  // tank decoration + favourite + settings toggles
  await page.evaluate(() => window.AA.openModal('tank'));
  await new Promise(r => setTimeout(r, 300));
  const decorBtn = await page.$('[data-tank-decor="ruins"]');
  if (decorBtn) await decorBtn.click();
  await new Promise(r => setTimeout(r, 150));
  const decorId = await page.evaluate(() => window.AA.state.tankDecor);
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => { window.AA.ensureQuests(true); window.AA.openModal('compendium'); });
  await new Promise(r => setTimeout(r, 250));
  const favBtn = await page.$('[data-fav]');
  if (favBtn) await favBtn.click();
  await new Promise(r => setTimeout(r, 150));
  const favId = await page.evaluate(() => window.AA.state.favourite);
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => window.AA.openJournal('settings'));
  await new Promise(r => setTimeout(r, 250));
  await page.evaluate(() => {
    const cb = document.querySelector('[data-setting="reducedMotion"]');
    if (cb) { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); }
    const sl = document.querySelector('input[data-vol="volMusic"]');
    if (sl) { sl.value = '35'; sl.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await new Promise(r => setTimeout(r, 160));
  const settingsInfo = await page.evaluate(() => ({ reducedMotion: window.AA.state.settings.reducedMotion, bodyClass: document.body.classList.contains('reduced-motion'), volMusic: window.AA.state.settings.volMusic }));
  await page.evaluate(() => {
    const cb = document.querySelector('[data-setting="reducedMotion"]');
    if (cb) { cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 160));

  // snag/tangle + hotspot + realm completion
  await page.evaluate(() => window.AA.forceRealm('millpond'));
  await new Promise(r => setTimeout(r, 200));
  const snagCast = await page.evaluate(() => window.AA.debugSnagCast());
  await until(() => window.AA.mode === 'tangle', 2000);
  const tangleMode = await page.evaluate(() => window.AA.mode);
  await until(() => window.AA.mode === 'wait' || window.AA.mode === 'after' || window.AA.mode === 'idle', 3000);
  await page.evaluate(() => window.AA.forceRealm('millpond'));
  await new Promise(r => setTimeout(r, 180));
  const hotspotSpawn = await page.evaluate(() => ({ spawned: window.AA.spawnHotspot(), count: window.AA.hotspots }));
  // complete every Millpond species to trigger the realm milestone
  const millpondIds = await page.evaluate(() => window.GAME_DATA.SPECIES_BY_REALM.millpond.map(sp => sp.id));
  for (const spId of millpondIds) {
    await page.evaluate(id => window.AA.debugFight(id), spId);
    await new Promise(r => setTimeout(r, 120));
    await page.evaluate(() => window.AA.winFight());
    await until(() => window.AA.mode === 'result', 2500);
    await page.evaluate(() => window.AA.closeModal());
    await new Promise(r => setTimeout(r, 100));
    await closeAllModals();
  }
  const milestoneInfo = await page.evaluate(() => ({ millpond: !!window.AA.state.milestones.millpond, comp: Object.keys(window.AA.state.comp).length, ach: Object.keys(window.AA.state.ach).length }));
  if (!milestoneInfo.millpond) throw new Error('REALM MILESTONE FAILED: ' + JSON.stringify(milestoneInfo));
  console.log('SYSTEMS:', JSON.stringify({ questCount, envNight, envRest, albumCount, keptN, coinsBeforeSell, afterSell, releaseInfo, coinsBeforeSellBtn, sellInfo, upgradeInfo, decorId, favId, settingsInfo, snagCast, tangleMode, hotspotSpawn, milestoneInfo }));
  await closeAllModals();

  // --- content pass validation: 96 species (8 per realm), valid refs, 7th rod ---
  const contentInfo = await page.evaluate(() => {
    const D = window.GAME_DATA;
    const ids = new Set(D.SPECIES.map(s => s.id));
    const realmCounts = D.REALMS.map(r => D.SPECIES_BY_REALM[r.id].length);
    const badRefs = D.SPECIES.filter(s => !D.REALM_BY_ID[s.realm] || !D.STYLES[s.style] ||
      !D.DEPTHS.find(d => d.id === s.depth) || !D.BAITS.find(b => b.id === s.bait)).map(s => s.id);
    const rod = D.RODS[D.RODS.length - 1];
    return {
      species: D.SPECIES.length, realms: D.REALMS.length, idsUnique: ids.size === D.SPECIES.length,
      allEight: realmCounts.every(n => n === 8), realmCounts, badRefs,
      rods: D.RODS.length, lastRod: rod && rod.name, lastRodLvl: rod && rod.level,
      shapes: Array.from(new Set(D.SPECIES.map(s => s.shape))).length,
      minDace: D.minLevelOf(D.SPECIES_BY_ID.dace), minWaking: D.minLevelOf(D.SPECIES_BY_ID.waking),
      newSpecies: ['amberfin', 'squidlet', 'archer', 'ashbell', 'sporewing', 'rimecrab', 'fensquid', 'skyclaw', 'boilercrab', 'wisp', 'starsquid', 'reverie'].filter(id => !!D.SPECIES_BY_ID[id]).length
    };
  });
  if (!(contentInfo.species === 96 && contentInfo.realms === 12 && contentInfo.idsUnique && contentInfo.allEight &&
    contentInfo.badRefs.length === 0 && contentInfo.rods === 7 && contentInfo.lastRod === 'Dreamweaver Rod' &&
    contentInfo.lastRodLvl === 42 && contentInfo.newSpecies === 12 &&
    contentInfo.minDace === 1 && contentInfo.minWaking === 42)) {
    throw new Error('CONTENT CHECK FAILED: ' + JSON.stringify(contentInfo));
  }
  console.log('CONTENT:', JSON.stringify(contentInfo));

  // --- fishing spot swap: scene palette, decor and ambient change ---
  const spotBackdrop = await page.evaluate(() => {
    const r = window.AA.realm;
    const opts = (s) => ({ w: 1280, h: 720, portrait: false, horizon: 300, sceneOX: 0, spot: s });
    const c0 = window.Art.getBackgroundCanvas(r, opts(0));
    const c1 = window.Art.getBackgroundCanvas(r, opts(1));
    const a = c0.getContext('2d').getImageData(0, 0, c0.width, c0.height).data;
    const b = c1.getContext('2d').getImageData(0, 0, c1.width, c1.height).data;
    let diff = 0, n = 0;
    for (let i = 0; i < a.length; i += 160) {
      n++;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) diff++;
    }
    return { distinctCanvas: c0 !== c1, diffRatio: diff / Math.max(1, n) };
  });
  await page.evaluate(() => { window.AA.forceRealm('millpond'); window.AA.closeModal(); });
  await new Promise(r => setTimeout(r, 350));
  if ((await page.evaluate(() => window.AA.spot)) !== 0) {
    await page.evaluate(() => window.AA.cycleSpot());
    await new Promise(r => setTimeout(r, 950));
  }
  const spotBefore = await page.evaluate(() => ({ spot: window.AA.spot, snags: window.AA.snags }));
  await page.screenshot({ path: shot('spot-dock.png') });
  const spotSwapped = await page.evaluate(() => {
    window.AA.cycleSpot();
    return { spot: window.AA.spot, stateSpot: window.AA.state.spots.millpond };
  });
  await new Promise(r => setTimeout(r, 950));
  const spotWild = await page.evaluate(() => ({ spot: window.AA.spot, snags: window.AA.snags, hotspots: window.AA.hotspots }));
  await page.screenshot({ path: shot('22-wild-spot.png') });
  const spotBack = await page.evaluate(() => {
    window.AA.cycleSpot();
    return { spot: window.AA.spot, stateSpot: window.AA.state.spots.millpond };
  });
  if (!(spotBackdrop.distinctCanvas && spotBackdrop.diffRatio > 0.12 && spotBefore.spot === 0 &&
    spotSwapped.spot === 1 && spotSwapped.stateSpot === 1 && spotWild.spot === 1 && spotWild.snags > spotBefore.snags &&
    spotBack.spot === 0 && spotBack.stateSpot === 0)) {
    throw new Error('SPOT SWAP FAILED: ' + JSON.stringify({ spotBackdrop, spotBefore, spotSwapped, spotWild, spotBack }));
  }
  console.log('SPOTS:', JSON.stringify({ backdrop: spotBackdrop, before: spotBefore, swapped: spotSwapped, wild: spotWild, back: spotBack }));

  // --- content systems pass: lure/trawl, ice hole, orders/rumors, derby, traps, cooking, roe, technique, season ---
  await page.evaluate(() => { window.AA.closeModal(); window.AA.forceRealm('millpond'); window.AA.setSpot(0); window.AA.clearSnags(); window.AA.forceNextTrawl(); window.AA.debugCast(0.85); });
  await until(() => window.AA.mode === 'wait', 4000);
  const lureWait = await page.evaluate(() => ({ trawling: window.AA.trawling, heat: window.AA.lureHeat }));
  await page.mouse.click(640, 420);
  await new Promise(r => setTimeout(r, 110));
  await page.mouse.click(640, 420);
  await new Promise(r => setTimeout(r, 110));
  const lureHeat = await page.evaluate(() => window.AA.lureHeat);
  await page.evaluate(() => window.AA.skipWait());
  await until(() => window.AA.mode === 'bite', 4000);
  for (let k = 0; k < 3; k++) {
    await page.mouse.click(640, 420);
    await new Promise(r => setTimeout(r, 280));
    if ((await page.evaluate(() => window.AA.mode)) !== 'bite') break;
  }
  await until(() => window.AA.mode === 'fight', 3000);
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 3000);
  const trawlInfo = await page.evaluate(() => ({ hasBonus: !!document.querySelector('.trawl-bonus'), text: /Trawl bonus/.test(document.getElementById('sheet').innerText) }));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 150));

  // Ice fishing third spot in Hoarfrost
  await page.evaluate(() => { window.AA.forceRealm('hoarfrost'); window.AA.setSpot(2); window.AA.clearSnags(); window.AA.debugCast(0.5); });
  await until(() => window.AA.mode === 'wait', 4000);
  const iceInfo = await page.evaluate(() => ({ spot: window.AA.spot, iceT: window.AA.iceT, mode: window.AA.mode }));
  await page.evaluate(() => { window.AA.forceRealm('millpond'); window.AA.setSpot(0); });
  await new Promise(r => setTimeout(r, 200));

  // Journal goals extras + inn order claim
  await page.evaluate(() => window.AA.openJournal('quests'));
  await new Promise(r => setTimeout(r, 350));
  const journalExtras = await page.evaluate(() => ({
    orders: document.querySelectorAll('.order-card').length,
    rumors: document.querySelectorAll('.rumor-row').length,
    derbyBanner: !!document.querySelector('.derby-banner')
  }));
  const order = await page.evaluate(() => {
    const o = window.AA.state.orders[0];
    return o ? { spId: o.spId, target: o.target, progress: o.progress || 0, done: o.done } : null;
  });
  await page.evaluate(() => window.AA.closeModal());
  if (order && !order.done) {
    for (let i = order.progress; i < order.target; i++) {
      await page.evaluate(id => window.AA.debugFight(id), order.spId);
      await new Promise(r => setTimeout(r, 120));
      await page.evaluate(() => window.AA.winFight());
      await until(() => window.AA.mode === 'result', 2500);
      await page.evaluate(() => window.AA.closeModal());
      await new Promise(r => setTimeout(r, 100));
      await closeAllModals();
    }
  }
  await page.evaluate(() => window.AA.openJournal('quests'));
  await new Promise(r => setTimeout(r, 300));
  const orderClaimBtn = await page.$('[data-claim-order="0"]');
  if (orderClaimBtn) await orderClaimBtn.click();
  await new Promise(r => setTimeout(r, 200));
  const orderClaimed = await page.evaluate(() => !!(window.AA.state.orders[0] && window.AA.state.orders[0].claimed));

  // Daily Derby start -> catch -> finish modal -> mocked leaderboard
  await page.evaluate(() => window.AA.openJournal('quests'));
  await new Promise(r => setTimeout(r, 250));
  await page.click('[data-start-derby]');
  await new Promise(r => setTimeout(r, 300));
  const derbyStart = await page.evaluate(() => ({ t: window.AA.derby && window.AA.derby.t, chip: document.getElementById('derbyChip').classList.contains('active') }));
  await page.evaluate(() => window.AA.debugFight('minnow'));
  await new Promise(r => setTimeout(r, 140));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 2500);
  const derbyMid = await page.evaluate(() => ({ score: window.AA.derby && window.AA.derby.score, fish: window.AA.derby && window.AA.derby.fish }));
  await page.evaluate(() => window.AA.closeModal());
  await page.evaluate(() => window.AA.finishDerby());
  await until(() => /Daily Derby/.test(document.getElementById('sheet').innerText), 2500);
  const derbyEnd = await page.evaluate(() => ({ modal: document.getElementById('sheet').className, plays: window.AA.state.derby.plays, best: window.AA.state.derby.bestScore }));
  await closeAllModals();
  await page.evaluate(() => {
    window.__origFetchDerbyBoard = window.Cloud.fetchDerbyBoard;
    window.Cloud.fetchDerbyBoard = async () => [{ name: 'TestAngler', score: 777, fish: 5 }];
    window.AA.openJournal('quests');
  });
  await new Promise(r => setTimeout(r, 250));
  await page.click('[data-derby-refresh]');
  await new Promise(r => setTimeout(r, 300));
  const boardInfo = await page.evaluate(() => ({ rows: document.querySelectorAll('.derby-row').length, text: (document.querySelector('.derby-rows') || {}).innerText || '' }));
  await page.evaluate(() => { window.Cloud.fetchDerbyBoard = window.__origFetchDerbyBoard; });
  await closeAllModals();

  // Crab pots: set, ready, collect into result modal
  await page.evaluate(() => { window.AA.forceRealm('millpond'); window.AA.setSpot(0); window.AA.addCoins(120); window.AA.openJournal('creel'); });
  await new Promise(r => setTimeout(r, 300));
  await page.click('[data-set-trap]');
  await new Promise(r => setTimeout(r, 200));
  const trapSet = await page.evaluate(() => ({ count: window.AA.traps, inList: document.querySelectorAll('.trap-row').length }));
  await page.evaluate(() => { if (window.AA.state.traps[0]) window.AA.state.traps[0].t = window.AA.state.traps[0].ready; window.AA.openJournal('creel'); });
  await new Promise(r => setTimeout(r, 300));
  const trapReady = await page.evaluate(() => !!document.querySelector('[data-collect-trap]:not([disabled])'));
  if (trapReady) await page.click('[data-collect-trap]');
  await until(() => window.AA.mode === 'result', 3000);
  const trapResult = await page.evaluate(() => ({ traps: window.AA.traps, modal: document.getElementById('sheet').className }));
  await closeAllModals();
  await new Promise(r => setTimeout(r, 150));

  // Tank nursery roe: day wrap breeds roe, collect converts to coins
  await page.evaluate(() => { window.AA.state.tank = ['minnow']; window.AA.state.tankRoe = 0; window.AA.state.dayT = 0.9999; });
  await new Promise(r => setTimeout(r, 500));
  const roeGain = await page.evaluate(() => window.AA.state.tankRoe);
  const coinsBeforeRoe = await page.evaluate(() => window.AA.state.coins);
  await page.evaluate(() => window.AA.openModal('tank'));
  await new Promise(r => setTimeout(r, 300));
  await page.click('[data-collect-roe]');
  await new Promise(r => setTimeout(r, 220));
  const roeInfo = await page.evaluate(() => ({ roe: window.AA.state.tankRoe, coins: window.AA.state.coins }));
  await closeAllModals();

  // Cooking + technique selector in shop
  await page.evaluate(() => {
    window.AA.state.creel.push({ spId: 'minnow', size: 12, weight: 0.1, qIdx: 2, vIdx: 0, coins: 25 });
    window.AA.addCoins(500);
    window.AA.openModal('shop');
  });
  await new Promise(r => setTimeout(r, 350));
  const shopExtras = await page.evaluate(() => ({ cook: document.querySelectorAll('[data-cook]').length, skills: document.querySelectorAll('[data-style-skill]').length }));
  await page.click('[data-cook="chowder"]');
  await new Promise(r => setTimeout(r, 220));
  await page.click('[data-style-skill="snap"]');
  await new Promise(r => setTimeout(r, 220));
  const cookInfo = await page.evaluate(() => ({ chum: window.AA.state.buffs.chum, style: window.AA.state.styleSkill, creel: window.AA.state.creel.length }));
  await page.evaluate(() => { window.AA.state.styleSkill = 'balanced'; });
  await closeAllModals();

  // Claim all ready goals + 3-run Daily Derby + settings comfort toggles + mastery/pity
  await page.evaluate(() => {
    for (const q of window.AA.state.quests) if (!q.claimed) q.done = true;
    window.AA.openJournal('quests');
  });
  await new Promise(r => setTimeout(r, 300));
  const claimAllReady = await page.evaluate(() => {
    const b = document.querySelector('[data-claim-all]');
    return { present: !!b, enabled: b && !b.disabled };
  });
  if (claimAllReady.enabled) await page.click('[data-claim-all]');
  await new Promise(r => setTimeout(r, 220));
  const claimAllDone = await page.evaluate(() => window.AA.state.quests.every(q => !q.done || q.claimed));
  const derbyReplay = await page.evaluate(() => {
    const b = document.querySelector('[data-start-derby]');
    return { present: !!b, disabled: !!b && b.disabled, text: b ? b.textContent : '' };
  });
  await closeAllModals();
  await page.evaluate(() => window.AA.openJournal('settings'));
  await new Promise(r => setTimeout(r, 300));
  await page.evaluate(() => {
    const sel = document.querySelector('select[data-setting-choice]');
    if (sel) { sel.value = 'sell'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    const ac = document.querySelector('input[data-setting="autoSellCommon"]');
    if (ac) { ac.checked = true; ac.dispatchEvent(new Event('change', { bubbles: true })); }
    const fm = document.querySelector('input[data-setting="fastMode"]');
    if (fm) { fm.checked = true; fm.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await new Promise(r => setTimeout(r, 180));
  const settingsExtra = await page.evaluate(() => ({
    resultChoice: window.AA.state.settings.resultChoice,
    autoSellCommon: window.AA.state.settings.autoSellCommon,
    fastMode: window.AA.state.settings.fastMode
  }));
  await closeAllModals();
  await page.evaluate(() => { window.AA.state.level = 42; window.AA.state.xp = 0; window.AA.state.masteryLevel = 0; window.AA.state.masteryXp = 0; });
  const autoCoinsBefore = await page.evaluate(() => window.AA.state.coins);
  await page.evaluate(() => window.AA.debugFight('minnow'));
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode !== 'fight', 3000);
  await new Promise(r => setTimeout(r, 200));
  const autoCatch = await page.evaluate(() => ({
    mode: window.AA.mode,
    modal: document.getElementById('modalRoot').className,
    coins: window.AA.state.coins,
    masteryXp: window.AA.state.masteryXp,
    nextUnlock: (document.getElementById('nextUnlock') || {}).textContent || '',
    pity: window.AA.state.pity
  }));
  await page.evaluate(() => {
    window.AA.state.settings.resultChoice = 'ask';
    window.AA.state.settings.autoSellCommon = false;
    window.AA.state.settings.fastMode = false;
    window.AA.save();
  });
  await closeAllModals();
  const seasonInfo = await page.evaluate(() => ({ season: window.AA.season.split('|')[0], value: window.AA.season }));

  // environment conditions: weather/time/season prefs now give odds + XP and seasons cycle in-game
  const condInfo = await page.evaluate(() => {
    const AA = window.AA, G = window.GAME_DATA;
    const list = G.SPECIES_BY_REALM[AA.state.realm] || [];
    const sp = list.find(s => s.tier >= 1 && s.tier <= 2) || list.find(s => s.tier >= 1);
    const prefs = AA.speciesPrefs(sp.id);
    const todIds = ['dawn', 'day', 'dusk', 'night'];
    const saved = { weatherIdx: AA.state.weatherIdx, seasonOffset: AA.state.seasonOffset, dayCount: AA.state.dayCount };
    AA.state.weatherIdx = prefs.weather;
    AA.state.seasonOffset = prefs.season;
    AA.state.dayCount = 0;
    AA.setTimePhase(todIds[prefs.tod]);
    return { spId: sp.id, prefs, saved };
  });
  await page.evaluate(id => window.AA.debugFight(id), condInfo.spId);
  await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 2500);
  const condCatch = await page.evaluate(() => ({
    cond: window.AA.catchCond,
    chips: Array.from(document.querySelectorAll('.cond-chip')).map(el => el.textContent),
    now: (document.querySelector('.cond-now') || {}).textContent || ''
  }));
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 150));
  await closeAllModals();
  const seasonCycle = await page.evaluate(() => {
    const AA = window.AA;
    const before = AA.season.split('|')[0];
    AA.state.dayCount = 3;
    const after = AA.season.split('|')[0];
    AA.state.dayCount = 0;
    return { before, after };
  });
  await page.evaluate(saved => {
    const st = window.AA.state;
    st.weatherIdx = saved.weatherIdx; st.seasonOffset = saved.seasonOffset; st.dayCount = saved.dayCount;
  }, condInfo.saved);

  if (!(lureWait.trawling > 0 && lureHeat > 0.3 && trawlInfo.hasBonus && trawlInfo.text &&
    iceInfo.spot === 2 && iceInfo.iceT > 0 && iceInfo.mode === 'wait' &&
    journalExtras.orders >= 1 && journalExtras.rumors >= 1 && journalExtras.derbyBanner && orderClaimed &&
    derbyStart.t > 0 && derbyStart.chip && derbyMid.score > 0 && derbyMid.fish >= 1 &&
    /sheet-derby/.test(derbyEnd.modal) && derbyEnd.plays === 1 && derbyEnd.best > 0 &&
    boardInfo.rows >= 1 && /TestAngler/.test(boardInfo.text) &&
    trapSet.count === 1 && trapSet.inList >= 1 && trapReady && trapResult.traps === 0 && /sheet-result/.test(trapResult.modal) &&
    roeGain > 0 && roeInfo.roe === 0 && roeInfo.coins > coinsBeforeRoe &&
    shopExtras.cook === 3 && shopExtras.skills === 4 && cookInfo.chum >= 8 && cookInfo.style === 'snap' &&
    claimAllReady.present && claimAllReady.enabled && claimAllDone &&
    derbyReplay.present && !derbyReplay.disabled && /\/3/.test(derbyReplay.text) &&
    settingsExtra.resultChoice === 'sell' && settingsExtra.autoSellCommon && settingsExtra.fastMode &&
    autoCatch.mode !== 'result' && !/sheet-result/.test(autoCatch.modal) && autoCatch.coins > autoCoinsBefore &&
    autoCatch.masteryXp > 0 && /Mastery/.test(autoCatch.nextUnlock) &&
    autoCatch.pity && typeof autoCatch.pity.mythic === 'number' && typeof autoCatch.pity.shadow === 'number' &&
    /^(winter|spring|summer|autumn)$/.test(seasonInfo.season) &&
    condCatch.cond && condCatch.cond.tod && condCatch.cond.wx && condCatch.cond.season &&
    condCatch.chips.length >= 3 && condCatch.chips.some(t => /best time/.test(t)) &&
    condCatch.chips.some(t => /best weather/.test(t)) && condCatch.chips.some(t => /best season/.test(t)) &&
    seasonCycle.before !== seasonCycle.after)) {
    throw new Error('EXTRAS FAILED: ' + JSON.stringify({ lureWait, lureHeat, trawlInfo, iceInfo, journalExtras, order, orderClaimed, derbyStart, derbyMid, derbyEnd, boardInfo, trapSet, trapReady, trapResult, roeGain, roeInfo, coinsBeforeRoe, shopExtras, cookInfo, claimAllReady, claimAllDone, derbyReplay, settingsExtra, autoCoinsBefore, autoCatch, seasonInfo, condCatch, seasonCycle }));
  }
  console.log('EXTRAS:', JSON.stringify({ lure: { wait: lureWait, heat: lureHeat, trawl: trawlInfo }, ice: iceInfo, journal: journalExtras, orderClaimed, derby: { start: derbyStart, mid: derbyMid, end: derbyEnd }, board: boardInfo, trap: { set: trapSet, ready: trapReady, result: trapResult }, roe: { gain: roeGain, info: roeInfo }, shop: { extras: shopExtras, cook: cookInfo }, claimAll: { ready: claimAllReady, done: claimAllDone }, derbyReplay, settings: settingsExtra, autoCatch, season: seasonInfo, cond: condCatch, seasonCycle }));
  await closeAllModals();

  // --- atlas lore selection + zone travel animation ---
  await page.evaluate(() => { window.AA.forceLevel(42); window.AA.openModal('atlas'); });
  await new Promise(r => setTimeout(r, 700));
  await page.click('.realm-card[data-realm="foundry"]');
  await new Promise(r => setTimeout(r, 450));
  const atlasInfo = await page.evaluate(() => ({
    sel: document.querySelector('.realm-card.sel') && document.querySelector('.realm-card.sel').dataset.realm,
    lorePresent: !!(document.querySelector('.rd-lore') && document.querySelector('.rd-lore').textContent.length > 80),
    btn: !!document.querySelector('[data-travel="foundry"]')
  }));
  console.log('ATLAS:', JSON.stringify(atlasInfo));
  await page.screenshot({ path: shot('atlas-detail.png') });
  const travelBtn = await page.$('[data-travel="foundry"]');
  if (travelBtn) await travelBtn.click();
  await new Promise(r => setTimeout(r, 850));
  const mid = await page.evaluate(() => ({
    traveling: window.AA.traveling,
    overlay: !document.getElementById('travelOverlay').classList.contains('hidden'),
    caption: document.getElementById('travelName').textContent,
    kicker: document.getElementById('travelKicker').textContent
  }));
  console.log('TRAVEL-MID:', JSON.stringify(mid));
  await page.screenshot({ path: shot('travel.png') });
  for (let i = 0; i < 120; i++) {
    if (!(await page.evaluate(() => window.AA.traveling))) break;
    await new Promise(r => setTimeout(r, 100));
  }
  await new Promise(r => setTimeout(r, 300));
  const arr = await page.evaluate(() => ({
    realm: window.AA.realm.id, traveling: window.AA.traveling,
    overlayHidden: document.getElementById('travelOverlay').classList.contains('hidden')
  }));
  console.log('TRAVEL-ARRIVED:', JSON.stringify(arr));
  await page.screenshot({ path: shot('travel-arrived.png') });

  // --- realm + fight screenshots ---
  const fights = [
    ['millpond', 'minnow', '06-fight-tap.png'],
    ['millpond', 'bluegill', '07-fight-mash.png'],
    ['coralwake', 'dace', '08-fight-bar.png'],
    ['coralwake', 'carp', '09-fight-tension.png'],
    ['whisperwood', 'pickerel', '11-fight-rhythm.png'],
    ['emberfall', 'obsidian', '12-fight-trace.png'],
    ['millpond', 'grandfather', '13-fight-duel.png'],
    ['dreamlock', 'waking', '14-fight-mythic.png'],
    ['brackwater', 'mudcrab', '16-fight-aim.png'],
    ['brackwater', 'mireking', '17-fight-tug.png']
  ];
  for (const [realmId, spId, file] of fights) {
    await page.evaluate((realmId, spId) => {
      window.AA.forceRealm(realmId);
      window.AA.forceLevel(30);
      window.AA.debugFight(spId);
    }, realmId, spId);
    await new Promise(r => setTimeout(r, 700));
    const st = await page.evaluate(() => ({ mode: window.AA.mode, mini: window.AA.mini && window.AA.mini.constructor.name }));
    console.log('FIGHT-SHOT', spId, JSON.stringify(st));
    await page.screenshot({ path: shot(file) });
    await page.evaluate(() => window.AA.winFight());
    await new Promise(r => setTimeout(r, 250));
    await page.screenshot({ path: shot(file.replace('.png', '-result.png')) });
    await page.evaluate(() => window.AA.closeModal());
    await new Promise(r => setTimeout(r, 250));
  }

  // --- realm screenshots ---
  const realmIds = ['millpond', 'coralwake', 'brackwater', 'emberfall', 'mycelium', 'hoarfrost', 'whisperwood', 'skyward', 'foundry', 'styx', 'astral', 'dreamlock'];
  await page.evaluate(() => { window.AA.forceLevel(40); window.AA.forceRealm('millpond'); });
  for (const r of realmIds) {
    await page.evaluate(id => window.AA.forceRealm(id), r);
    await new Promise(res => setTimeout(res, 750));
    await page.screenshot({ path: shot('realm-' + r + '.png') });
  }

  // --- responsive layout: wide venetian extension, portrait mobile rework ---
  async function stageFitInfo() {
    return page.evaluate(() => {
      const s = document.getElementById('stage').getBoundingClientRect();
      const c = document.getElementById('game').getBoundingClientRect();
      const de = document.documentElement;
      return {
        view: [de.clientWidth, de.clientHeight],
        stage: [Math.round(s.left), Math.round(s.top), Math.round(s.width), Math.round(s.height)],
        canvas: [Math.round(c.width), Math.round(c.height)],
        portrait: document.getElementById('stage').classList.contains('portrait'),
        layout: window.AA.layout
      };
    });
  }
  const fits = (info) => Math.abs(info.stage[0]) <= 1 && Math.abs(info.stage[1]) <= 1 &&
    Math.abs(info.stage[2] - info.view[0]) <= 1 && Math.abs(info.stage[3] - info.view[1]) <= 1 &&
    Math.abs(info.canvas[0] - info.view[0]) <= 1 && Math.abs(info.canvas[1] - info.view[1]) <= 1;

  // wide desktop (21:9-ish): height stays 720, scene extends sideways with ox > 0
  await page.setViewport({ width: 1920, height: 820, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 700));
  await page.evaluate(() => { window.AA.forceRealm('millpond'); });
  await new Promise(r => setTimeout(r, 500));
  const wideInfo = await stageFitInfo();
  console.log('WIDE:', JSON.stringify({ fit: fits(wideInfo), portrait: wideInfo.portrait, layout: wideInfo.layout }));
  await page.screenshot({ path: shot('wide-idle.png') });

  // phone portrait: fills the viewport, reflows scene + HUD, cast/fight still work
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await new Promise(r => setTimeout(r, 700));
  await page.evaluate(() => { window.AA.forceRealm('millpond'); window.AA.clearSnags(); });
  await new Promise(r => setTimeout(r, 500));
  const portraitInfo = await stageFitInfo();
  await page.screenshot({ path: shot('mobile-portrait.png') });
  // cast with a real pointer hold in portrait logical space
  await castAtXY(195, 430, 0.5);
  await until(() => window.AA.mode === 'wait', 6000);
  await page.evaluate(() => window.AA.skipWait());
  await until(() => window.AA.mode === 'bite', 4000);
  for (let k = 0; k < 3; k++) {
    await page.mouse.click(195, 430);
    await new Promise(r => setTimeout(r, 320));
    if ((await page.evaluate(() => window.AA.mode)) !== 'bite') break;
  }
  await until(() => window.AA.mode === 'fight', 3000);
  const portraitFight = await page.evaluate(() => ({ mode: window.AA.mode, mini: window.AA.mini && window.AA.mini.constructor.name }));
  await page.screenshot({ path: shot('portrait-fight.png') });
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultContinue'), 3000);
  await page.screenshot({ path: shot('portrait-result.png') });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 250));
  // portrait modals fit inside the stage
  await page.evaluate(() => window.AA.openModal('compendium'));
  await new Promise(r => setTimeout(r, 450));
  const portraitModal = await page.evaluate(() => {
    const sh = document.getElementById('sheet').getBoundingClientRect();
    const de = document.documentElement;
    return { w: Math.round(sh.width), h: Math.round(sh.height), fitsW: sh.left >= -1 && sh.right <= de.clientWidth + 1 };
  });
  await page.screenshot({ path: shot('portrait-compendium.png') });
  await page.evaluate(() => window.AA.closeModal());
  await new Promise(r => setTimeout(r, 200));
  console.log('PORTRAIT:', JSON.stringify({ fit: fits(portraitInfo), portrait: portraitInfo.portrait, layout: portraitInfo.layout, fight: portraitFight, modal: portraitModal }));

  // tablet portrait + short landscape mobile still fill the viewport
  await page.setViewport({ width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await new Promise(r => setTimeout(r, 500));
  const tabletInfo = await stageFitInfo();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await new Promise(r => setTimeout(r, 500));
  const landInfo = await stageFitInfo();
  console.log('TABLET-LANDSCAPE:', JSON.stringify({ tablet: { fit: fits(tabletInfo), portrait: tabletInfo.portrait, vw: tabletInfo.layout.vw, vh: tabletInfo.layout.vh }, landscape: { fit: fits(landInfo), portrait: landInfo.portrait, vw: landInfo.layout.vw, vh: landInfo.layout.vh } }));

  // --- endgame celebration: complete the compendium and catch the final fish ---
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await new Promise(r => setTimeout(r, 500));
  await page.evaluate(() => {
    const D = window.GAME_DATA, st = window.AA.state;
    window.AA.forceLevel(42);
    for (const sp of D.SPECIES) {
      if (sp.id === 'waking') continue;
      const e = st.comp[sp.id] || (st.comp[sp.id] = { count: 0, maxSize: 0, maxWeight: 0, bestQuality: -1, variants: {} });
      if (!e.count) e.count = 1;
    }
    st.completed = false;
    delete st.comp.waking;
    st.settings.resultChoice = 'ask';
    window.AA.forceRealm('dreamlock');
  });
  await new Promise(r => setTimeout(r, 350));
  await page.evaluate(() => window.AA.debugFight('waking'));
  await new Promise(r => setTimeout(r, 180));
  await page.evaluate(() => window.AA.winFight());
  await until(() => window.AA.mode === 'result', 3000);
  await page.evaluate(() => window.AA.closeModal());
  await until(() => !!document.getElementById('endgameContinue'), 3000);
  const endgameInfo = await page.evaluate(() => ({ completed: window.AA.state.completed, modal: document.getElementById('sheet').className, text: document.querySelector('.eg-kicker') && document.querySelector('.eg-kicker').textContent }));
  await new Promise(r => setTimeout(r, 450));
  await page.screenshot({ path: shot('20-endgame.png') });
  console.log('ENDGAME:', JSON.stringify(endgameInfo));
  await page.evaluate(() => window.AA.closeModal());

  // --- cloud save sync: pure helpers + mocked local-first flow ---
  const cloudPure = await page.evaluate(() => {
    const C = window.Cloud;
    const user = 'user-1';
    const clean = { userId: user, dirty: false, lastCloudUpdatedAt: 100, lastSyncedAt: 100 };
    const decisions = {
      pushNoCloud: C.syncDecision({ hasCloud: false, cloudUpdatedAt: 0, meta: null, userId: user }),
      conflictNewDevice: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 100, meta: null, userId: user }),
      conflictOtherUser: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 100, meta: { userId: 'other', dirty: false, lastCloudUpdatedAt: 100 }, userId: user }),
      none: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 100, meta: clean, userId: user }),
      pushDirty: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 100, meta: Object.assign({}, clean, { dirty: true }), userId: user }),
      pull: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 200, meta: clean, userId: user }),
      conflictBoth: C.syncDecision({ hasCloud: true, cloudUpdatedAt: 200, meta: Object.assign({}, clean, { dirty: true }), userId: user }),
    };
    C.writeSyncMeta({ userId: 'abc', lastCloudUpdatedAt: 123, lastSyncedAt: 456, dirty: true, bogus: 'x' });
    const meta = C.readSyncMeta();
    C.clearSyncMeta();
    const cleared = C.readSyncMeta();
    const parsed = C.parseAuthParams('https://anglers-atlas.netlify.app/#access_token=tok&refresh_token=ref&expires_in=3600&token_type=bearer&type=magiclink');
    const err = C.parseAuthParams('https://anglers-atlas.netlify.app/#error=access_denied&error_description=Nope');
    const oauth = C.oauthUrl('discord');
    C.writeSyncMeta({ userId: 'user-1', lastCloudUpdatedAt: 100, lastSyncedAt: 100, dirty: false });
    const metaSaved = C.readSyncMeta();
    return {
      configured: C.isConfigured(), table: C.SYNC_TABLE, derbyTable: C.DERBY_TABLE,
      derbyFns: typeof C.fetchDerbyBoard === 'function' && typeof C.submitDerbyScore === 'function',
      decisions, meta, cleared, metaSaved,
      parsedOk: !!(parsed && parsed.tokens && parsed.tokens.access_token === 'tok' && parsed.type === 'magiclink'),
      errOk: !!(err && /Nope/.test(err.error)),
      oauthOk: /\/auth\/v1\/authorize\?provider=discord&redirect_to=/.test(oauth)
    };
  });
  const cloudChecks = {
    configOk: cloudPure.configured && cloudPure.table === 'anglers_atlas_saves' &&
      cloudPure.derbyTable === 'anglers_atlas_derby' && cloudPure.derbyFns,
    decisionsOk: cloudPure.decisions.pushNoCloud === 'push' && cloudPure.decisions.conflictNewDevice === 'conflict' &&
      cloudPure.decisions.conflictOtherUser === 'conflict' && cloudPure.decisions.none === 'none' &&
      cloudPure.decisions.pushDirty === 'push' && cloudPure.decisions.pull === 'pull' && cloudPure.decisions.conflictBoth === 'conflict',
    metaOk: !!(cloudPure.meta && cloudPure.meta.userId === 'abc' && cloudPure.meta.lastCloudUpdatedAt === 123 &&
      cloudPure.meta.lastSyncedAt === 456 && cloudPure.meta.dirty === true && cloudPure.meta.bogus === undefined &&
      cloudPure.cleared === null && cloudPure.metaSaved && cloudPure.metaSaved.userId === 'user-1'),
    authParseOk: cloudPure.parsedOk && cloudPure.errOk,
    oauthOk: cloudPure.oauthOk,
  };
  for (const [k, v] of Object.entries(cloudChecks)) if (!v) throw new Error('CLOUD CHECK FAILED: ' + k);

  // cloud panel sign-in screen
  await page.evaluate(() => window.AA.openJournal('cloud'));
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: shot('21-cloud.png') });
  const cloudFormInfo = await page.evaluate(() => ({
    form: !!document.getElementById('cloudForm'), email: !!document.getElementById('cloudEmail'),
    oauth: !!document.querySelector('[data-cloud-oauth]'), status: window.AA.cloud.status, configured: window.AA.cloud.configured
  }));
  if (!(cloudFormInfo.form && cloudFormInfo.email && cloudFormInfo.oauth && cloudFormInfo.status === 'signed-out' && cloudFormInfo.configured)) {
    throw new Error('CLOUD UI FAILED: ' + JSON.stringify(cloudFormInfo));
  }
  await page.evaluate(() => {
    window.__cloudOrig = {
      magic: window.Cloud.signInWithMagicLink, oauth: window.Cloud.signInWithOAuth,
      fetch: window.Cloud.fetchCloudSave, push: window.Cloud.pushCloudSave,
      getSession: window.Cloud.getSession, ensure: window.Cloud.ensureFreshSession,
      signOut: window.Cloud.signOut
    };
    window.__cloudSent = [];
    window.Cloud.signInWithMagicLink = async (email) => { window.__cloudSent.push(email); };
  });
  await page.type('#cloudEmail', 'angler@example.com');
  await page.click('#cloudForm button[type="submit"]');
  await new Promise(r => setTimeout(r, 350));
  const magicInfo = await page.evaluate(() => ({
    sent: window.__cloudSent,
    notice: document.querySelector('.cloud-notice') && document.querySelector('.cloud-notice').textContent
  }));
  if (!(magicInfo.sent.length === 1 && magicInfo.sent[0] === 'angler@example.com' && /magic sign-in link/i.test(magicInfo.notice || ''))) {
    throw new Error('CLOUD MAGIC LINK UI FAILED: ' + JSON.stringify(magicInfo));
  }

  // signed-in flow with mocked transport: push -> auto-push -> conflict/pull -> conflict/upload -> sign out
  await page.evaluate(() => {
    localStorage.setItem('anglers-atlas-sync-auth-v1', JSON.stringify({
      access_token: 'fake-token', refresh_token: 'fake-refresh',
      expires_at: Date.now() + 3600000, token_type: 'bearer',
      user: { id: 'u-test', email: 'angler@example.com' }
    }));
    window.__pushed = [];
    window.Cloud.getSession = async () => JSON.parse(localStorage.getItem('anglers-atlas-sync-auth-v1'));
    window.Cloud.ensureFreshSession = async () => JSON.parse(localStorage.getItem('anglers-atlas-sync-auth-v1'));
    window.Cloud.fetchCloudSave = async () => null;
    window.Cloud.pushCloudSave = async (uid, token, data) => {
      window.__pushed.push({ uid, token, coins: data.coins, level: data.level, comp: Object.keys(data.comp || {}).length });
      return { updated_at: new Date().toISOString() };
    };
    window.Cloud.writeSyncMeta({ userId: 'u-test', lastCloudUpdatedAt: 0, lastSyncedAt: 0, dirty: false });
    return window.AA.cloudInit();
  });
  await until(() => window.AA.cloud.status === 'synced', 3000);
  const afterSignIn = await page.evaluate(() => ({
    status: window.AA.cloud.status, user: window.AA.cloud.user, dirty: window.AA.cloud.dirty,
    pushed: window.__pushed.slice(), meta: window.Cloud.readSyncMeta(),
    emailShown: document.querySelector('.cloud-email') && document.querySelector('.cloud-email').textContent,
    syncBtn: !!document.querySelector('[data-cloud-sync]')
  }));
  if (!(afterSignIn.status === 'synced' && afterSignIn.user && afterSignIn.user.id === 'u-test' && !afterSignIn.dirty &&
    afterSignIn.pushed.length === 1 && afterSignIn.pushed[0].uid === 'u-test' && afterSignIn.pushed[0].token === 'fake-token' &&
    afterSignIn.meta && afterSignIn.meta.userId === 'u-test' && afterSignIn.meta.dirty === false &&
    afterSignIn.emailShown === 'angler@example.com' && afterSignIn.syncBtn)) {
    throw new Error('CLOUD SIGN-IN FAILED: ' + JSON.stringify(afterSignIn));
  }

  // local save marks dirty and debounce-pushes
  await page.evaluate(() => window.AA.addCoins(7));
  const dirtyImmediate = await page.evaluate(() => ({ dirty: window.AA.cloud.dirty, metaDirty: window.Cloud.readSyncMeta().dirty, pushed: window.__pushed.length }));
  if (!(dirtyImmediate.dirty && dirtyImmediate.metaDirty && dirtyImmediate.pushed === 1)) {
    throw new Error('CLOUD DIRTY MARK FAILED: ' + JSON.stringify(dirtyImmediate));
  }
  await until(() => window.__pushed.length >= 2 && window.AA.cloud.status === 'synced', 4000);
  const afterAutoPush = await page.evaluate(() => ({
    pushed: window.__pushed.length, dirty: window.AA.cloud.dirty,
    metaDirty: window.Cloud.readSyncMeta().dirty,
    coinsPushed: window.__pushed[window.__pushed.length - 1].coins, coinsNow: window.AA.state.coins
  }));
  if (!(afterAutoPush.pushed === 2 && !afterAutoPush.dirty && !afterAutoPush.metaDirty && afterAutoPush.coinsPushed === afterAutoPush.coinsNow)) {
    throw new Error('CLOUD AUTO PUSH FAILED: ' + JSON.stringify(afterAutoPush));
  }

  // conflict -> choose cloud save
  await page.evaluate(() => {
    window.Cloud.writeSyncMeta({ userId: 'u-test', lastCloudUpdatedAt: 0, lastSyncedAt: Date.now(), dirty: true });
    window.Cloud.fetchCloudSave = async () => ({
      save_data: {
        level: 9, xp: 0, coins: 12345, realm: 'coralwake', baits: ['worm', 'grub'], bait: 'worm',
        comp: { minnow: { count: 1, maxSize: 12, maxWeight: 0.1, bestQuality: 0, variants: {} } }
      },
      updated_at: new Date(Date.now() + 1000).toISOString()
    });
    return window.AA.cloudSyncNow();
  });
  await until(() => window.AA.cloud.status === 'conflict', 2500);
  const conflictInfo = await page.evaluate(() => ({
    status: window.AA.cloud.status, conflict: !!window.AA.cloud.conflict,
    useBtn: !!document.querySelector('[data-cloud-use-cloud]'), uploadBtn: !!document.querySelector('[data-cloud-upload]')
  }));
  if (!(conflictInfo.status === 'conflict' && conflictInfo.conflict && conflictInfo.useBtn && conflictInfo.uploadBtn)) {
    throw new Error('CLOUD CONFLICT UI FAILED: ' + JSON.stringify(conflictInfo));
  }
  await page.click('[data-cloud-use-cloud]');
  await until(() => window.AA.cloud.status === 'synced', 3000);
  const pulledInfo = await page.evaluate(() => ({
    status: window.AA.cloud.status, coins: window.AA.state.coins, level: window.AA.state.level, realm: window.AA.state.realm,
    comp: Object.keys(window.AA.state.comp).length, dirty: window.AA.cloud.dirty,
    meta: window.Cloud.readSyncMeta(), journalOpen: document.getElementById('modalRoot').className
  }));
  if (!(pulledInfo.status === 'synced' && pulledInfo.coins === 12345 && pulledInfo.level === 9 && pulledInfo.realm === 'coralwake' &&
    pulledInfo.comp === 1 && !pulledInfo.dirty && pulledInfo.meta && pulledInfo.meta.dirty === false &&
    /^modalRoot$|^$/.test(pulledInfo.journalOpen))) {
    throw new Error('CLOUD USE CLOUD SAVE FAILED: ' + JSON.stringify(pulledInfo));
  }

  // conflict -> upload this device
  await page.evaluate(() => {
    window.Cloud.writeSyncMeta({ userId: 'u-test', lastCloudUpdatedAt: 0, lastSyncedAt: Date.now(), dirty: true });
    window.Cloud.fetchCloudSave = async () => ({
      save_data: { level: 9, xp: 0, coins: 99999, realm: 'coralwake', baits: ['worm'], bait: 'worm', comp: {} },
      updated_at: new Date(Date.now() + 2000).toISOString()
    });
    return window.AA.cloudSyncNow();
  });
  await until(() => window.AA.cloud.status === 'conflict', 2500);
  const beforeUpload = await page.evaluate(() => ({
    pushed: window.__pushed.length, coins: window.AA.state.coins,
    uploadBtn: !!document.querySelector('[data-cloud-upload]')
  }));
  await page.click('[data-cloud-upload]');
  await until(() => window.AA.cloud.status === 'synced', 3000);
  const afterUpload = await page.evaluate(() => ({
    pushed: window.__pushed.length, lastPushed: window.__pushed[window.__pushed.length - 1],
    coins: window.AA.state.coins, status: window.AA.cloud.status, conflict: !!window.AA.cloud.conflict,
    meta: window.Cloud.readSyncMeta()
  }));
  if (!(afterUpload.pushed === beforeUpload.pushed + 1 && afterUpload.lastPushed.coins === afterUpload.coins &&
    afterUpload.coins === beforeUpload.coins && afterUpload.status === 'synced' && !afterUpload.conflict &&
    afterUpload.meta && afterUpload.meta.dirty === false)) {
    throw new Error('CLOUD UPLOAD LOCAL FAILED: ' + JSON.stringify({ beforeUpload, afterUpload }));
  }

  // sign out keeps local save and clears sync session/meta
  await page.evaluate(() => {
    window.__signedOut = false;
    window.Cloud.signOut = async () => {
      window.__signedOut = true;
      localStorage.removeItem(window.Cloud.SESSION_KEY);
      localStorage.removeItem(window.Cloud.SYNC_META_KEY);
    };
  });
  await page.click('[data-cloud-signout]');
  await until(() => window.AA.cloud.status === 'signed-out', 2500);
  const signedOutInfo = await page.evaluate(() => ({
    signedOut: window.__signedOut, status: window.AA.cloud.status, user: window.AA.cloud.user,
    session: localStorage.getItem(window.Cloud.SESSION_KEY), meta: localStorage.getItem(window.Cloud.SYNC_META_KEY),
    coins: window.AA.state.coins, form: !!document.getElementById('cloudForm')
  }));
  if (!(signedOutInfo.signedOut && signedOutInfo.status === 'signed-out' && signedOutInfo.user === null &&
    signedOutInfo.session === null && signedOutInfo.meta === null && signedOutInfo.coins === beforeUpload.coins &&
    signedOutInfo.form)) {
    throw new Error('CLOUD SIGN OUT FAILED: ' + JSON.stringify(signedOutInfo));
  }
  await page.evaluate(() => window.AA.closeModal());
  console.log('CLOUD:', JSON.stringify({ pure: cloudChecks, form: cloudFormInfo, magic: magicInfo, signIn: { status: afterSignIn.status, pushed: afterSignIn.pushed.length }, autoPush: afterAutoPush, conflict: conflictInfo, pulled: { status: pulledInfo.status, coins: pulledInfo.coins, realm: pulledInfo.realm }, upload: { pushed: afterUpload.pushed, coins: afterUpload.coins }, signOut: { status: signedOutInfo.status, coins: signedOutInfo.coins } }));

  // --- save survives a page reload (normalizeState must not throw at boot) ---
  const beforeReload = await page.evaluate(() => {
    window.AA.state.introSeen = true;
    window.AA.save();
    return {
      level: window.AA.state.level, coins: window.AA.state.coins, realm: window.AA.state.realm,
      comp: Object.keys(window.AA.state.comp).length
    };
  });
  await page.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2400));
  const afterReload = await page.evaluate(() => ({
    level: window.AA.state.level, coins: window.AA.state.coins, realm: window.AA.state.realm,
    comp: Object.keys(window.AA.state.comp).length, introSeen: window.AA.state.introSeen,
    modalHidden: document.getElementById('modalRoot').classList.contains('hidden'),
    sheet: document.getElementById('sheet').className,
    nextUnlock: (document.getElementById('nextUnlock') || {}).textContent || '',
    errbox: document.getElementById('errbox').textContent
  }));
  if (!(afterReload.level === beforeReload.level && afterReload.coins === beforeReload.coins &&
    afterReload.realm === beforeReload.realm && afterReload.comp === beforeReload.comp &&
    afterReload.introSeen && afterReload.modalHidden && !/sheet-welcome/.test(afterReload.sheet) &&
    afterReload.nextUnlock && !afterReload.errbox)) {
    throw new Error('SAVE RELOAD FAILED: ' + JSON.stringify({ beforeReload, afterReload }));
  }
  console.log('SAVE-RELOAD:', JSON.stringify({ level: afterReload.level, coins: afterReload.coins, realm: afterReload.realm, nextUnlock: afterReload.nextUnlock }));

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  if (errors.length) process.exitCode = 1;
})();
