const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
(async () => {
  const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'].filter(Boolean).find(p => fs.existsSync(p));
  const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--mute-audio'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 1500));
  // put the game in idle & hide the overlays
  await page.evaluate(() => {
    if (window.AA) { window.AA.closeModal(); window.AA.forceLevel(40); }
    document.getElementById('hud').style.display = 'none';
    document.getElementById('modalRoot').style.display = 'none';
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    c.style.cssText = 'position:absolute;left:0;top:0;z-index:9999;background:#0a1320';
    c.id = 'sheetcv';
    document.body.appendChild(c);
    const g = c.getContext('2d');
    g.fillStyle = '#0a1018'; g.fillRect(0, 0, 1280, 720);
    const ids = ['bluegill', 'grandfather', 'pickerel', 'barracuda', 'styxeel', 'moonveil', 'ray', 'idol', 'winterwyrm', 'narwhal', 'dreamer', 'mote'];
    const D = window.GAME_DATA;
    ids.forEach((id, i) => {
      const sp = D.SPECIES_BY_ID[id];
      const col = i % 4, row = Math.floor(i / 4);
      const x = col * 320, y = row * 240;
      g.fillStyle = '#0e1a2a'; g.fillRect(x + 6, y + 6, 308, 228);
      const grd = g.createRadialGradient(x + 160, y + 115, 10, x + 160, y + 115, 150);
      grd.addColorStop(0, '#16304a'); grd.addColorStop(1, '#0a1220');
      g.fillStyle = grd; g.fillRect(x + 6, y + 6, 308, 228);
      window.Art.drawFishInto(g, sp, x + 14, y + 20, 292, 162);
      g.fillStyle = D.TIERS[sp.tier].color;
      g.font = 'bold 15px Trebuchet MS';
      g.textAlign = 'center';
      g.fillText(sp.name, x + 160, y + 212);
      g.fillStyle = '#7f93aa';
      g.font = '12px Trebuchet MS';
      g.fillText(sp.shape + ' • ' + D.TIERS[sp.tier].name, x + 160, y + 228);
    });
  });
  await page.screenshot({ path: path.join(__dirname, '..', 'shots', 'contact.png') });
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
})();
