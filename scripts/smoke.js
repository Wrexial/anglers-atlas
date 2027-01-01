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
  const CURATED = new Set(['01-idle.png', '02-atlas.png', '03-compendium.png', '04-shop.png', '05-help.png', '06-fight-tap.png', '11-fight-rhythm.png', '13-fight-duel.png', '14-fight-mythic.png', '15-result.png', '18-tank.png', '19-journal.png', '20-endgame.png', 'mobile-portrait.png', 'travel.png']);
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

  // close intro modal
  await page.evaluate(() => { if (window.AA) window.AA.closeModal(); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: shot('01-idle.png') });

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
    postcardBtn: !!document.getElementById('resultPostcard'), tank: window.AA.tank
  }));
  console.log('FLOW:', JSON.stringify({ afterCast: m1, afterSkip: m2, bite: m3, fight: m4, res }));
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
  await new Promise(r => setTimeout(r, 300));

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

  // --- modals (screenshots + errors) ---
  await page.evaluate(() => window.AA.addCoins(5000));
  for (const [id, file, wait] of [['atlas', '02-atlas.png', 900], ['compendium', '03-compendium.png', 700], ['shop', '04-shop.png', 500], ['tank', '18-tank.png', 600], ['journal', '19-journal.png', 600], ['help', '05-help.png', 500]]) {
    await page.evaluate(id => window.AA.openModal(id), id);
    await new Promise(r => setTimeout(r, wait));
    const len = await page.evaluate(() => ({ sheet: document.getElementById('sheet').innerHTML.length, modal: document.getElementById('modalRoot').className }));
    console.log('MODAL', id, JSON.stringify(len));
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
  await page.evaluate(() => window.AA.debugFight('dace'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultContinue'), 3000);
  const coinsBeforeSellBtn = await page.evaluate(() => window.AA.state.coins);
  await page.click('#resultContinue');
  await new Promise(r => setTimeout(r, 220));
  const sellInfo = await page.evaluate(() => ({ sold: window.AA.state.stats.sold || 0, coins: window.AA.state.coins }));

  // rod upgrade + bait crafting from a kept fish
  await page.evaluate(() => window.AA.debugFight('minnow'));
  await new Promise(r => setTimeout(r, 160));
  await page.evaluate(() => window.AA.winFight());
  await until(() => !!document.getElementById('resultKeep'), 3000);
  await page.click('#resultKeep');
  await new Promise(r => setTimeout(r, 180));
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
  for (const spId of ['minnow', 'bluegill', 'dace', 'carp', 'pickerel', 'grandfather', 'moonveil']) {
    const exists = await page.evaluate(id => !!window.GAME_DATA.SPECIES_BY_ID[id], spId);
    if (!exists) continue;
    await page.evaluate(id => window.AA.debugFight(id), spId);
    await new Promise(r => setTimeout(r, 120));
    await page.evaluate(() => window.AA.winFight());
    await until(() => window.AA.mode === 'result', 2500);
    await page.evaluate(() => window.AA.closeModal());
    await new Promise(r => setTimeout(r, 100));
  }
  const milestoneInfo = await page.evaluate(() => ({ millpond: !!window.AA.state.milestones.millpond, comp: Object.keys(window.AA.state.comp).length, ach: Object.keys(window.AA.state.ach).length }));
  console.log('SYSTEMS:', JSON.stringify({ questCount, envNight, envRest, albumCount, keptN, coinsBeforeSell, afterSell, releaseInfo, coinsBeforeSellBtn, sellInfo, upgradeInfo, decorId, favId, settingsInfo, snagCast, tangleMode, hotspotSpawn, milestoneInfo }));

  // --- atlas lore selection + zone travel animation ---
  await page.evaluate(() => { window.AA.forceLevel(40); window.AA.openModal('atlas'); });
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
  await page.evaluate(() => { window.AA.forceRealm('millpond'); });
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
    window.AA.forceLevel(40);
    for (const sp of D.SPECIES) {
      if (sp.id === 'waking') continue;
      const e = st.comp[sp.id] || (st.comp[sp.id] = { count: 0, maxSize: 0, maxWeight: 0, bestQuality: -1, variants: {} });
      if (!e.count) e.count = 1;
    }
    st.completed = false;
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

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
  if (errors.length) process.exitCode = 1;
})();
