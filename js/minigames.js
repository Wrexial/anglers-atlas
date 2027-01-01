/* ============================================================
   ANGLER'S ATLAS — minigames.js
   Seven minigame styles, all rendered with PixiJS.
   Inner play area is 512 x 188. Every minigame exposes:
     view (PIXI.Container), update(dt), pointer(type,x,y),
     key(code, down), progress (0..1), finished, won
   ============================================================ */
(function () {
  'use strict';

  const PIXI_NS = PIXI;
  const Container = PIXI_NS.Container, Graphics = PIXI_NS.Graphics, Text = PIXI_NS.Text, Sprite = PIXI_NS.Sprite;
  const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
  const IW = 512, IH = 188;

  const COL = {
    gold: 0xffd166, cyan: 0x7fe8ff, green: 0x5fe08a, red: 0xff5a6e, violet: 0xb69cff,
    white: 0xffffff, dim: 0x8fa3b8, panel: 0x101a2a, track: 0x081220, trackLine: 0x2a425e
  };
  function hex(n) { return '#' + ('000000' + (n >>> 0).toString(16)).slice(-6); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mkText(str, size, colorNum, weight, x, y) {
    const t = new Text({
      text: str,
      style: { fontFamily: FONT, fontSize: size, fill: hex(colorNum), fontWeight: weight || 'bold', letterSpacing: 1, align: 'center' }
    });
    t.anchor.set(0.5);
    if (x != null) t.position.set(x, y);
    return t;
  }
  function drawBar(g, x, y, w, h, pct, col, bgCol) {
    g.roundRect(x, y, w, h, h / 2).fill({ color: bgCol == null ? COL.panel : bgCol, alpha: 0.92 });
    const p = clamp(pct, 0, 1);
    if (p > 0.004) g.roundRect(x, y, Math.max(h, w * p), h, h / 2).fill({ color: col, alpha: 0.95 });
    g.roundRect(x, y, w, h, h / 2).stroke({ width: 1.5, color: col, alpha: 0.55 });
  }
  function finish(self, win) {
    if (self.finished) return;
    self.finished = true;
    self.won = !!win;
  }

  /* ==========================================================
     1. SNAP STRIKE (tap)
     ========================================================== */
  function TapMini(cfg) {
    this.d = cfg.d;
    this.need = cfg.tier >= 2 ? 4 : 3;
    this.maxMiss = 3;
    this.hits = 0; this.misses = 0;
    this.targetR = 34; this.ringR = 84;
    this.travel = clamp(1.15 / this.d, 0.55, 1.35);
    this.speed = 50 / this.travel;
    this.win = Math.max(5.5, 10 - 3.5 * Math.max(0, this.d - 0.7));
    this.progress = 0; this.finished = false; this.won = false;
    this.flash = 0; this.flashCol = COL.gold;
    this.msgStr = ''; this.msgT = 0;
    this.cx = 256; this.cy = 86;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.prompt = mkText('TAP / CLICK / SPACE when the ring meets the circle', 12, COL.dim, 'normal', 256, 176);
    this.view.addChild(this.prompt);
    this.feedback = mkText('', 16, COL.gold, 'bold', 256, 142);
    this.view.addChild(this.feedback);
  }
  TapMini.prototype.update = function (dt) {
    if (this.finished) { return; }
    this.flash = Math.max(0, this.flash - dt * 4);
    this.msgT = Math.max(0, this.msgT - dt);
    this.ringR -= this.speed * dt;
    if (this.ringR < this.targetR - this.win) {
      this.misses++;
      this.flash = 1; this.flashCol = COL.red; this.msg('Too late!');
      Sound.play('miss');
      if (this.misses >= this.maxMiss) { this.progress = this.hits / this.need; finish(this, false); }
      else this.ringR = 84;
    }
    this.progress = clamp(this.hits / this.need, 0, 1);
    this.draw();
  };
  TapMini.prototype.strike = function () {
    if (this.finished) return;
    if (Math.abs(this.ringR - this.targetR) <= this.win) {
      this.hits++; this.speed *= 1.06; this.flash = 1; this.flashCol = COL.green;
      this.msg('Perfect!'); Sound.play('hit');
      this.progress = clamp(this.hits / this.need, 0, 1);
      if (this.hits >= this.need) { finish(this, true); this.draw(); return; }
      this.ringR = 84;
    } else {
      this.misses++; this.flash = 1; this.flashCol = COL.red;
      this.msg(this.ringR > this.targetR ? 'Too early!' : 'Too late!');
      Sound.play('miss');
      if (this.misses >= this.maxMiss) { finish(this, false); this.draw(); return; }
      this.ringR = 84;
    }
    this.progress = clamp(this.hits / this.need, 0, 1);
    this.draw();
  };
  TapMini.prototype.msg = function (m) { this.msgStr = m; this.msgT = 0.85; };
  TapMini.prototype.pointer = function (type) { if (type === 'down') this.strike(); };
  TapMini.prototype.key = function (code, down) { if (down && (code === 'Space' || code === 'Enter')) this.strike(); };
  TapMini.prototype.draw = function () {
    const g = this.g; g.clear();
    const cx = this.cx, cy = this.cy;
    g.circle(cx, cy, this.targetR + 18).fill({ color: COL.cyan, alpha: 0.07 });
    g.circle(cx, cy, this.targetR).stroke({ width: 3, color: COL.cyan, alpha: 0.95 });
    g.circle(cx, cy, this.targetR + 7).stroke({ width: 1.5, color: COL.cyan, alpha: 0.25 });
    g.circle(cx, cy, 6).fill({ color: COL.cyan, alpha: 0.9 });
    if (this.ringR > 2) {
      g.circle(cx, cy, this.ringR).stroke({ width: 5, color: COL.gold, alpha: 0.95 });
      g.circle(cx, cy, this.ringR).stroke({ width: 10, color: COL.gold, alpha: 0.16 });
    }
    for (let i = 0; i < this.need; i++) {
      const px = cx - (this.need - 1) * 11 + i * 22;
      g.circle(px, 16, 5).fill({ color: i < this.hits ? COL.green : 0x26374d });
    }
    for (let i = 0; i < this.maxMiss; i++) {
      g.circle(40 + i * 16, 16, 4).fill({ color: i < this.misses ? COL.red : 0x26374d });
    }
    if (this.flash > 0) g.circle(cx, cy, this.targetR + 16).stroke({ width: 6, color: this.flashCol, alpha: this.flash * 0.55 });
    this.feedback.text = this.msgT > 0 ? this.msgStr : '';
    this.feedback.style.fill = hex(this.flashCol);
  };

  /* ==========================================================
     2. THE HAUL (mash)
     ========================================================== */
  function MashMini(cfg) {
    this.d = cfg.d;
    this.haul = 0; this.snap = 0; this.time = 0; this.limit = 26;
    this.phase = 'calm'; this.phaseT = this.calmDur();
    this.pressGain = 0.056 * (1.12 - 0.1 * Math.min(this.d, 1.8));
    this.pulse = 0;
    this.progress = 0; this.finished = false; this.won = false;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.label = mkText('MASH  —  TAP / CLICK / SPACE', 15, COL.green, 'bold', 256, 18);
    this.view.addChild(this.label);
    this.haulLabel = mkText('HAUL', 9, COL.dim, 'bold', 58, 42);
    this.haulLabel.anchor.set(0, 0.5); this.view.addChild(this.haulLabel);
    this.strainLabel = mkText('LINE STRAIN — FULL = SNAP', 9, COL.dim, 'bold', 58, 95);
    this.strainLabel.anchor.set(0, 0.5); this.view.addChild(this.strainLabel);
    this.hint = mkText('Haul it in — but HOLD STILL while it thrashes', 12, COL.dim, 'normal', 256, 150);
    this.view.addChild(this.hint);
    this.timer = mkText('', 11, COL.dim, 'normal', 256, 170);
    this.view.addChild(this.timer);
  }
  MashMini.prototype.calmDur = function () {
    return (0.95 + Math.random() * 0.6) * (1.2 - 0.32 * Math.min(this.d, 1.8));
  };
  MashMini.prototype.thrashDur = function () {
    return (0.55 + Math.random() * 0.3) * (0.82 + 0.22 * Math.min(this.d, 1.8));
  };
  MashMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.time += dt;
    this.pulse = Math.max(0, this.pulse - dt * 4);
    this.phaseT -= dt;
    if (this.phaseT <= 0) {
      if (this.phase === 'calm') { this.phase = 'warn'; this.phaseT = 0.38; }
      else if (this.phase === 'warn') { this.phase = 'thrash'; this.phaseT = this.thrashDur(); }
      else { this.phase = 'calm'; this.phaseT = this.calmDur(); }
    }
    if (this.phase === 'thrash') this.haul = Math.max(0, this.haul - dt * 0.10);
    else this.haul = Math.max(0, this.haul - dt * 0.035);
    // Check thresholds BEFORE decaying the snap meter, otherwise a full red bar
    // ticks back to 0.998 and never breaks the line.
    if (this.haul >= 0.999) { this.haul = 1; finish(this, true); }
    else if (this.snap >= 0.999) { this.snap = 1; Sound.play('snap'); finish(this, false); }
    else if (this.time >= this.limit) finish(this, false);
    if (!this.finished) this.snap = Math.max(0, this.snap - dt * 0.10);
    this.progress = clamp(this.haul, 0, 1);
    this.draw();
  };
  MashMini.prototype.press = function () {
    if (this.finished) return;
    if (this.phase === 'thrash') {
      this.snap = Math.min(1, this.snap + 0.24); this.pulse = 1;
      if (this.snap >= 0.999) {
        this.snap = 1; this.progress = clamp(this.haul, 0, 1);
        Sound.play('snap'); finish(this, false); this.draw();
      } else {
        Sound.play('miss');
      }
    } else {
      this.haul = Math.min(1, this.haul + this.pressGain); this.pulse = 1; Sound.play('reel');
      if (this.haul >= 0.999) { this.haul = 1; this.progress = 1; finish(this, true); this.draw(); }
    }
  };
  MashMini.prototype.pointer = function (type) { if (type === 'down') this.press(); };
  MashMini.prototype.key = function (code, down) { if (down && (code === 'Space' || code === 'Enter')) this.press(); };
  MashMini.prototype.draw = function () {
    const g = this.g; g.clear();
    const x = 56, w = 400;
    let label = 'MASH  —  TAP / CLICK / SPACE', col = COL.green;
    if (this.finished && !this.won && this.snap >= 0.999) { label = 'SNAP! THE LINE BROKE'; col = COL.red; }
    else if (this.phase === 'warn') { label = 'IT IS ABOUT TO THRASH...'; col = COL.gold; }
    else if (this.phase === 'thrash') { label = 'THRASHING — HOLD STILL!'; col = COL.red; }
    this.label.text = label;
    this.label.style.fill = hex(col);

    drawBar(g, x, 52, w, 28, this.haul, COL.gold, COL.panel);
    // little fish marker riding the haul bar
    const mx = x + w * clamp(this.haul, 0, 1);
    g.circle(mx, 66, 8).fill({ color: COL.gold, alpha: 0.9 });
    g.circle(mx, 66, 12).stroke({ width: 2, color: COL.gold, alpha: 0.4 + this.pulse * 0.5 });

    // line-strain (snap) meter
    drawBar(g, x, 104, w, 12, this.snap, COL.red, COL.panel);
    if (this.phase === 'thrash') {
      g.roundRect(0, 46, 512, 40, 12).stroke({ width: 2, color: COL.red, alpha: 0.4 + Math.sin(this.time * 22) * 0.25 });
      g.roundRect(x - 4, 98, w + 8, 24, 12).stroke({ width: 1.5, color: COL.red, alpha: 0.5 + Math.sin(this.time * 22) * 0.3 });
    }
    this.timer.text = 'Bite window ' + Math.max(0, this.limit - this.time).toFixed(0) + 's';
  };

  /* ==========================================================
     3. STARWEAVE BAR (keep in zone)
     ========================================================== */
  function BarMini(cfg) {
    this.d = cfg.d; this.sp = cfg.sp;
    this.zw = clamp(0.20 / this.d + 0.05, 0.075, 0.30);
    this.fx = 0.5; this.target = 0.5; this.zx = 0.5;
    this.progress = 0.4; this.nextT = 0.25; this.time = 0;
    this.v = 0.42 + 0.28 * Math.min(this.d, 1.9);
    this.track = { x: 30, y: 70, w: 452, h: 72 };
    this.finished = false; this.won = false;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.fish = new Sprite(Art.getFishTexture(cfg.sp));
    this.fish.anchor.set(0.5);
    this.fish.scale.set(0.21);
    this.view.addChild(this.fish);
    this.hint = mkText('MOVE / DRAG to keep the fish inside the glowing zone', 12, COL.dim, 'normal', 256, 166);
    this.view.addChild(this.hint);
  }
  BarMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.time += dt;
    this.nextT -= dt;
    if (this.nextT <= 0) {
      this.nextT = (0.55 + Math.random() * 0.55) * (1.25 - 0.32 * Math.min(this.d, 1.8));
      this.target = 0.08 + Math.random() * 0.84;
    }
    const diff = this.target - this.fx;
    const step = this.v * dt;
    if (Math.abs(diff) <= step) this.fx = this.target;
    else this.fx += Math.sign(diff) * step;
    this.fx = clamp(this.fx, 0, 1);
    const inside = Math.abs(this.fx - this.zx) <= this.zw / 2;
    if (inside) this.progress += dt * 0.36; else this.progress -= dt * 0.19;
    if (this.progress >= 1) { this.progress = 1; finish(this, true); }
    else if (this.progress <= 0) { this.progress = 0; finish(this, false); }
    this.draw();
  };
  BarMini.prototype.pointer = function (type, x) {
    if (type === 'move' || type === 'down') {
      this.zx = clamp((x - this.track.x) / this.track.w, 0, 1);
    }
  };
  BarMini.prototype.key = function () { };
  BarMini.prototype.draw = function () {
    const g = this.g; g.clear();
    const T = this.track;
    drawBar(g, 30, 16, 452, 12, this.progress, COL.cyan, COL.panel);
    g.roundRect(T.x, T.y, T.w, T.h, 16).fill({ color: COL.track, alpha: 0.94 });
    g.roundRect(T.x, T.y, T.w, T.h, 16).stroke({ width: 2, color: COL.trackLine, alpha: 1 });
    for (let i = 1; i < 8; i++) {
      const lx = T.x + T.w * i / 8;
      g.moveTo(lx, T.y + 10).lineTo(lx, T.y + T.h - 10).stroke({ width: 1, color: 0x1e3350, alpha: 0.9 });
    }
    const zx = clamp(T.x + (this.zx - this.zw / 2) * T.w, T.x, T.x + T.w - this.zw * T.w);
    const zww = this.zw * T.w;
    g.roundRect(zx, T.y + 3, zww, T.h - 6, 13).fill({ color: COL.green, alpha: 0.2 });
    g.roundRect(zx, T.y + 3, zww, T.h - 6, 13).stroke({ width: 2.5, color: COL.green, alpha: 0.95 });
    this.fish.position.set(T.x + this.fx * T.w, T.y + T.h / 2 + 1);
    const inside = Math.abs(this.fx - this.zx) <= this.zw / 2;
    this.fish.tint = inside ? 0xffffff : 0xff9aa6;
  };

  /* ==========================================================
     4. LINE TENSION (hold / release)
     ========================================================== */
  function TensionMini(cfg) {
    this.d = cfg.d; this.tier = cfg.tier;
    this.t = 0.25; this.progress = 0.12; this.time = 0; this.limit = 30;
    this.holdPtr = false; this.holdKey = false;
    this.surge = 0; this.surgeDur = 0; this.surgeT = 1.2 + Math.random() * 0.8;
    this.seed = Math.random() * 6.28;
    this.bw = clamp(0.36 / this.d, 0.15, 0.38);
    this.lo = 0.44; this.hi = 0.44 + this.bw; this.inBand = false;
    this.finished = false; this.won = false;
    this.gx = 46; this.gw = 420; this.gy = 58; this.gh = 34;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.label = mkText('HOLD to reel — stay in the green, release before it snaps', 12, COL.dim, 'normal', 256, 16);
    this.view.addChild(this.label);
    this.status = mkText('', 14, COL.gold, 'bold', 256, 116);
    this.view.addChild(this.status);
    this.hint = mkText('HOLD MOUSE / TOUCH (or SPACE)   •   red zone = SNAP', 11, COL.dim, 'normal', 256, 172);
    this.view.addChild(this.hint);
  }
  TensionMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.time += dt;
    const hold = this.holdPtr || this.holdKey;
    if (this.surge > 0) {
      this.surgeDur -= dt;
      if (this.surgeDur <= 0) this.surge = 0;
    } else {
      this.surgeT -= dt;
      if (this.surgeT <= 0) {
        this.surge = 1;
        this.surgeDur = 0.5 + Math.random() * 0.4;
        this.surgeT = (1.5 + Math.random() * 1.2) * (1.15 - 0.2 * Math.min(this.d, 1.8));
        Sound.play('nibble');
      }
    }
    const rise = (0.58 + 0.5 * this.surge) * (0.9 + 0.14 * this.d);
    this.t += hold ? dt * rise : -dt * 0.8;
    this.t = clamp(this.t, 0, 1.06);
    const lo = 0.44 + 0.1 * Math.sin(this.time * 0.85 + this.seed);
    this.lo = lo; this.hi = lo + this.bw;
    this.inBand = this.t >= this.lo && this.t <= this.hi;
    if (hold && this.inBand) this.progress += dt * 0.34;
    if (this.t >= 1.0) { Sound.play('snap'); finish(this, false); }
    else if (this.progress >= 1) { this.progress = 1; finish(this, true); }
    else if (this.time >= this.limit) finish(this, false);
    this.progress = clamp(this.progress, 0, 1);
    this.draw();
  };
  TensionMini.prototype.pointer = function (type) {
    if (type === 'down') this.holdPtr = true;
    else if (type === 'up') this.holdPtr = false;
  };
  TensionMini.prototype.key = function (code, down) {
    if (code === 'Space' || code === 'Enter') this.holdKey = !!down;
  };
  TensionMini.prototype.draw = function () {
    const g = this.g; g.clear();
    const gx = this.gx, gw = this.gw, gy = this.gy, gh = this.gh;
    const maxT = 1.06;
    g.roundRect(gx, gy, gw, gh, 14).fill({ color: COL.track, alpha: 0.94 });
    g.roundRect(gx, gy, gw, gh, 14).stroke({ width: 2, color: COL.trackLine, alpha: 1 });
    // red danger zone
    const rx = gx + (0.88 / maxT) * gw;
    g.rect(rx, gy + 2, gx + gw - rx - 2, gh - 4).fill({ color: COL.red, alpha: 0.3 });
    // safe band
    const bx = gx + (this.lo / maxT) * gw, bw = (this.hi - this.lo) / maxT * gw;
    g.roundRect(bx, gy + 3, bw, gh - 6, 8).fill({ color: COL.green, alpha: 0.32 });
    g.roundRect(bx, gy + 3, bw, gh - 6, 8).stroke({ width: 2, color: COL.green, alpha: 0.9 });
    // ticks
    for (const tv of [0.25, 0.5, 0.75, 1.0]) {
      const tx = gx + (tv / maxT) * gw;
      g.moveTo(tx, gy + gh - 6).lineTo(tx, gy + gh).stroke({ width: 1.5, color: 0x44607f, alpha: 0.9 });
    }
    // needle
    const nx = gx + clamp(this.t, 0, maxT) / maxT * gw;
    const nCol = this.t >= 0.88 ? COL.red : (this.inBand ? COL.green : COL.gold);
    g.rect(nx - 2, gy - 8, 4, gh + 16).fill({ color: nCol, alpha: 0.95 });
    g.poly([nx - 7, gy - 10, nx + 7, gy - 10, nx, gy + 2]).fill({ color: nCol });
    g.circle(nx, gy + gh / 2, 5).fill({ color: COL.white, alpha: 0.9 });

    if (this.surge > 0) {
      const a = 0.55 + Math.sin(this.time * 24) * 0.35;
      g.roundRect(gx - 6, gy - 12, gw + 12, gh + 24, 18).stroke({ width: 2.5, color: COL.red, alpha: a });
    }
    drawBar(g, gx, 140, gw, 12, this.progress, COL.cyan, COL.panel);

    // Keep the status line in one consistent style (sentence case) in every state.
    let s = 'Hold to reel', col = COL.gold;
    if (this.surge > 0) { s = 'Surge! Ease off!'; col = COL.red; }
    else if (this.inBand && (this.holdPtr || this.holdKey)) { s = 'In the band — landing it'; col = COL.green; }
    else if (this.inBand) { s = 'In the band — hold to reel'; col = COL.green; }
    else if (this.t > this.hi) { s = 'Too tight — release!'; col = COL.red; }
    else { s = 'Slack — hold to build tension'; col = COL.gold; }
    this.status.text = s;
    this.status.style.fill = hex(col);
  };

  /* ==========================================================
     5. SONG OF THE CATCH (rhythm)
     ========================================================== */
  const RHYTHM_X = [120, 256, 392], RHYTHM_Y = 157, RHYTHM_W = 120, RHYTHM_H = 42;
  const RHYTHM_KEYS = ['ArrowLeft', 'ArrowRight', 'Space'];
  const RHYTHM_LANE_COL = [COL.cyan, COL.gold, COL.white];
  const RHYTHM_KEY_LABELS = ['\u2190 / A', '\u2192 / D', 'SPACE'];

  function RhythmMini(cfg) {
    this.d = cfg.d; this.tier = cfg.tier;
    this.N = 6 + (cfg.tier >= 2 ? 2 : 0) + (cfg.tier >= 4 ? 2 : 0);
    // Same pacing and hit feel as Snap Strike: the ring travels to the target ring in
    // TT seconds and the allowed timing error is the same fraction of travel as TapMini's
    // pixel window (so the visible "rings touch" moment matches the judged window).
    this.TT = clamp(1.15 / this.d, 0.55, 1.35);
    this.winFrac = Math.max(5.5, 10 - 3.5 * Math.max(0, this.d - 0.7)) / 50;
    this.tol = this.winFrac * this.TT;
    this.ringStart = 56; this.targetR = 28;
    this.beats = [];
    for (let i = 0; i < this.N; i++) {
      let k = Math.floor(Math.random() * 3);
      if (i >= 2 && k === this.beats[i - 1] && k === this.beats[i - 2]) k = (k + 1) % 3;
      this.beats.push(k);
    }
    this.idx = 0; this.hits = 0; this.misses = 0; this.maxMiss = 3;
    this.results = [];
    this.t = 0; this.gap = 0.45;
    this.flash = 0; this.flashCol = COL.gold;
    this.progress = 0; this.finished = false; this.won = false;
    this.cx = 256; this.cy = 76;
    this.glyphs = ['\u25C0', '\u25B6', '\u25CF'];

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.glyph = mkText('\u25CF', 30, COL.gold, 'bold', this.cx, this.cy);
    this.view.addChild(this.glyph);
    // top strip: beat pips (centre), misses (left), beat counter (right)
    this.counter = mkText('', 11, COL.dim, 'bold', 492, 11);
    this.counter.anchor.set(1, 0.5);
    this.view.addChild(this.counter);
    // on-screen buttons so touch / mouse-only players can play too
    this.btnFlash = [0, 0, 0];
    this.btnGlyphs = [];
    this.btnLabels = [];
    for (let i = 0; i < 3; i++) {
      const gl = mkText(this.glyphs[i], 19, RHYTHM_LANE_COL[i], 'bold', RHYTHM_X[i], RHYTHM_Y - 7);
      this.view.addChild(gl); this.btnGlyphs.push(gl);
      const lb = mkText(RHYTHM_KEY_LABELS[i], 9, COL.dim, 'bold', RHYTHM_X[i], RHYTHM_Y + 12);
      this.view.addChild(lb); this.btnLabels.push(lb);
    }
  }
  RhythmMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.flash = Math.max(0, this.flash - dt * 4);
    for (let i = 0; i < 3; i++) this.btnFlash[i] = Math.max(0, this.btnFlash[i] - dt * 5);
    if (this.gap > 0) { this.gap -= dt; this.draw(); return; }
    this.t += dt;
    if (this.t > this.TT + this.tol) {
      Sound.play('miss');
      this.flash = 1; this.flashCol = COL.red;
      this.resolve('miss');
    }
    this.draw();
  };
  RhythmMini.prototype.resolve = function (res) {
    this.results.push(res);
    if (res === 'hit') this.hits++; else this.misses++;
    this.progress = clamp(this.hits / this.N, 0, 1);
    if (this.misses >= this.maxMiss || this.results.length >= this.N) {
      finish(this, this.misses < this.maxMiss && this.hits >= Math.ceil(this.N * 0.5));
      return;
    }
    this.idx++;
    this.t = 0;
    this.gap = 0.2;
  };
  RhythmMini.prototype.pressKey = function (code) {
    if (this.finished || this.gap > 0) return false;
    const map = { ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1, Space: 2, Enter: 2 };
    if (!(code in map)) return false;
    const lane = map[code];
    this.btnFlash[lane] = 1;
    if (this.idx >= this.beats.length) return false;
    if (lane === this.beats[this.idx] && Math.abs(this.t - this.TT) <= this.tol) {
      Sound.play('hit'); this.flash = 1; this.flashCol = COL.green;
      this.resolve('hit');
    } else {
      Sound.play('miss'); this.flash = 1; this.flashCol = COL.red;
      this.resolve('miss');
    }
    this.draw();
    return true;
  };
  RhythmMini.prototype.pointer = function (type, x, y) {
    if (type !== 'down' || this.finished || this.gap > 0) return;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(x - RHYTHM_X[i]) <= RHYTHM_W / 2 + 12 && Math.abs(y - RHYTHM_Y) <= RHYTHM_H / 2 + 12) {
        this.pressKey(RHYTHM_KEYS[i]);
        return;
      }
    }
  };
  RhythmMini.prototype.key = function (code, down) { if (down) this.pressKey(code); };
  RhythmMini.prototype.buttonCenter = function (i) { return { x: RHYTHM_X[i], y: RHYTHM_Y }; };
  RhythmMini.prototype.draw = function () {
    const g = this.g; g.clear();
    const cx = this.cx, cy = this.cy;
    // top strip: beat pips (centre), misses (left), beat counter (right)
    for (let i = 0; i < this.N; i++) {
      const px = cx - (this.N - 1) * 8.5 + i * 17;
      let col = 0x26374d;
      if (i < this.results.length) col = this.results[i] === 'hit' ? COL.green : COL.red;
      else if (i === this.idx) col = COL.gold;
      const pending = i >= this.results.length && i !== this.idx;
      g.circle(px, 11, i === this.idx ? 4.5 : 3.5).fill({ color: col, alpha: pending ? 0.75 : 1 });
    }
    for (let i = 0; i < this.maxMiss; i++) {
      g.circle(22 + i * 12, 11, 3.5).fill({ color: i < this.misses ? COL.red : 0x26374d });
    }
    // core: target circle + shrinking ring (outer radius 56, clear of the top strip and buttons)
    g.circle(cx, cy, 64).fill({ color: COL.cyan, alpha: 0.035 });
    g.circle(cx, cy, this.targetR).stroke({ width: 3, color: COL.cyan, alpha: 0.95 });
    g.circle(cx, cy, this.targetR + 7).stroke({ width: 1.5, color: COL.cyan, alpha: 0.22 });
    if (this.idx < this.beats.length) {
      const r = Math.max(8, this.ringStart + (this.targetR - this.ringStart) * (this.t / this.TT));
      g.circle(cx, cy, r).stroke({ width: 4.5, color: COL.gold, alpha: 0.95 });
      g.circle(cx, cy, r).stroke({ width: 9, color: COL.gold, alpha: 0.15 });
      const k = this.beats[this.idx];
      this.glyph.text = this.glyphs[k];
      this.glyph.style.fill = hex(k === 0 ? COL.cyan : k === 1 ? COL.gold : COL.white);
      this.glyph.alpha = this.gap > 0 ? 0.3 : 1;
    } else {
      this.glyph.text = '';
    }
    // on-screen buttons: ◀ ▶ ● (mouse or touch), with keyboard hints
    for (let i = 0; i < 3; i++) {
      const lane = RHYTHM_LANE_COL[i];
      const bx = RHYTHM_X[i] - RHYTHM_W / 2, by = RHYTHM_Y - RHYTHM_H / 2;
      const expected = this.idx < this.beats.length && this.beats[this.idx] === i && this.gap <= 0;
      const fl = this.btnFlash[i];
      g.roundRect(bx, by, RHYTHM_W, RHYTHM_H, 12).fill({ color: fl > 0 ? lane : 0x101a2a, alpha: fl > 0 ? 0.22 + fl * 0.35 : 0.92 });
      g.roundRect(bx, by, RHYTHM_W, RHYTHM_H, 12).stroke({ width: expected ? 3 : 1.8, color: lane, alpha: expected ? 0.95 : 0.35 + fl * 0.6 });
      if (fl > 0) g.roundRect(bx - 3, by - 3, RHYTHM_W + 6, RHYTHM_H + 6, 14).stroke({ width: 3, color: lane, alpha: fl * 0.55 });
      this.btnGlyphs[i].alpha = (expected || fl > 0) ? 1 : 0.72;
      this.btnLabels[i].alpha = expected ? 0.95 : 0.7;
      this.btnLabels[i].style.fill = hex(expected ? lane : COL.dim);
    }
    if (this.flash > 0) {
      g.circle(cx, cy, this.targetR + 10 * (1 - this.flash)).stroke({ width: 5, color: this.flashCol, alpha: this.flash * 0.6 });
    }
    this.counter.text = 'BEAT ' + Math.min(this.idx + 1, this.N) + ' / ' + this.N;
  };

  /* ==========================================================
     6. CURRENT TRACE (follow the bead)
     ========================================================== */
  function TraceMini(cfg) {
    this.d = cfg.d;
    this.w = 0.82 + 0.32 * Math.min(this.d, 1.9);
    this.ph0 = Math.random() * 6.28;
    this.R = clamp(40 - 9 * this.d, 22, 37);
    this.t = 0; this.progress = 0.3;
    // Current pattern varies every fight: 4 path shapes x 2 bead motions.
    this.patterns = ['serpentine', 'zigzag', 'whirlpool', 'undertow'];
    this.pat = this.patterns[Math.floor(Math.random() * this.patterns.length)];
    this.motion = (this.pat === 'whirlpool' || Math.random() < 0.5) ? 'sweep' : 'full';
    this.bead = this.beadAt(0);
    this.orb = { x: this.bead.x, y: this.bead.y };
    this.onPath = true;
    this.finished = false; this.won = false;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.hint = mkText('MOVE / DRAG to ride the glowing bead along the current', 12, COL.dim, 'normal', 256, 174);
    this.view.addChild(this.hint);
  }
  TraceMini.prototype.path = function (s, time) {
    const ph = time * this.w + this.ph0;
    switch (this.pat) {
      case 'zigzag': {
        // rapids: sharp alternating current (triangle wave)
        const tri = Math.asin(Math.sin(s * Math.PI * 2 * 3.5 + ph)) / (Math.PI / 2);
        return { x: 22 + s * 468, y: 96 + 40 * tri };
      }
      case 'whirlpool': {
        // whirlpool: a looping Lissajous curl the orb has to circle
        const th = s * Math.PI * 2 * 0.85 + ph * 0.3;
        return { x: 256 + 132 * Math.cos(th), y: 94 + 44 * Math.sin(2 * th) };
      }
      case 'undertow': {
        // undertow: folding ribbon that doubles back on itself
        return {
          x: 52 + s * 408 + 34 * Math.sin(s * 6.5 + ph),
          y: 96 + 38 * Math.cos(s * 5 + ph * 0.9)
        };
      }
      case 'serpentine':
      default:
        return {
          x: 22 + s * 468,
          y: 96 + 38 * Math.sin(s * 5.6 + ph) + 18 * Math.sin(s * 9.3 - ph * 1.7)
        };
    }
  };
  TraceMini.prototype.beadAt = function (time) {
    // 'sweep' rides the middle of the current; 'full' runs nearly end to end
    const s = this.motion === 'full'
      ? 0.5 + 0.44 * Math.sin(time * this.w * 0.8)
      : 0.5 + 0.30 * Math.sin(time * this.w);
    const p = this.path(s, time);
    p.s = s;
    return p;
  };
  TraceMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.t += dt;
    this.bead = this.beadAt(this.t);
    const dist = Math.hypot(this.orb.x - this.bead.x, this.orb.y - this.bead.y);
    this.onPath = dist <= this.R;
    if (this.onPath) this.progress += dt * 0.30;
    else this.progress -= dt * 0.16;
    if (this.progress >= 1) { this.progress = 1; finish(this, true); }
    else if (this.progress <= 0) { this.progress = 0; finish(this, false); }
    else if (this.t > 32) finish(this, false);
    this.progress = clamp(this.progress, 0, 1);
    this.draw();
  };
  TraceMini.prototype.pointer = function (type, x, y) {
    if (type === 'move' || type === 'down') {
      this.orb.x = clamp(x, 6, 506);
      this.orb.y = clamp(y, 30, 182);
    }
  };
  TraceMini.prototype.key = function () { };
  TraceMini.prototype.draw = function () {
    const g = this.g; g.clear();
    drawBar(g, 30, 14, 452, 10, this.progress, COL.cyan, COL.panel);
    // current (sampled along s so every pattern — including loops and folds — draws correctly)
    const pts = [];
    const segs = 76;
    for (let i = 0; i <= segs; i++) pts.push(this.path(i / segs, this.t));
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke({ width: 12, color: COL.cyan, alpha: 0.09, cap: 'round', join: 'round' });
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.stroke({ width: 3, color: COL.cyan, alpha: 0.55, cap: 'round', join: 'round' });

    // bead target zone
    g.circle(this.bead.x, this.bead.y, this.R).fill({ color: COL.green, alpha: 0.12 });
    g.circle(this.bead.x, this.bead.y, this.R).stroke({ width: 2, color: COL.green, alpha: 0.8 });
    g.circle(this.bead.x, this.bead.y, 14).fill({ color: COL.gold, alpha: 0.25 });
    g.circle(this.bead.x, this.bead.y, 7).fill({ color: COL.gold, alpha: 1 });

    // player orb
    const col = this.onPath ? COL.green : COL.red;
    g.moveTo(this.orb.x, this.orb.y).lineTo(this.bead.x, this.bead.y).stroke({ width: 1.5, color: col, alpha: 0.35 });
    g.circle(this.orb.x, this.orb.y, 11).stroke({ width: 3, color: col, alpha: 0.95 });
    g.circle(this.orb.x, this.orb.y, 4).fill({ color: COL.white, alpha: 0.9 });
  };

  /* ==========================================================
     8. HARPOON MARK (aim & strike the darting fish)
     ========================================================== */
  function AimMini(cfg) {
    this.d = cfg.d; this.tier = cfg.tier; this.sp = cfg.sp;
    this.need = cfg.tier >= 2 ? 4 : 3;
    this.maxMiss = 3;
    this.hits = 0; this.misses = 0;
    this.time = 0; this.limit = 24;
    this.lockT = 0; this.flash = 0; this.flashCol = COL.gold;
    this.area = { x0: 90, x1: 422, y0: 54, y1: 136 };
    this.fishX = 256; this.fishY = 95;
    this.tx = 256; this.ty = 95;
    this.nextT = 0.5;
    this.px = 256; this.py = 95;
    this.hitR = clamp(66 - 14 * this.d, 38, 58);
    this.speed = 150 + 95 * Math.min(this.d, 1.8);
    this.finished = false; this.won = false;
    this.progress = 0;

    this.view = new Container();
    this.fish = new Sprite(Art.getFishTexture(cfg.sp));
    this.fish.anchor.set(0.5);
    this.fish.scale.set(0.27);
    this.view.addChild(this.fish);
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.prompt = mkText('AIM & CLICK / TAP the fish — ' + this.need + ' clean strikes, 3 misses fail', 12, COL.dim, 'normal', 256, 174);
    this.view.addChild(this.prompt);
    this._pickTarget(true);
    this.fishX = this.tx; this.fishY = this.ty;
  }
  AimMini.prototype._pickTarget = function (initial) {
    const A = this.area;
    for (let i = 0; i < 18; i++) {
      const x = A.x0 + Math.random() * (A.x1 - A.x0);
      const y = A.y0 + Math.random() * (A.y1 - A.y0);
      if (initial || Math.hypot(x - this.fishX, y - this.fishY) > 110) { this.tx = x; this.ty = y; return; }
    }
  };
  AimMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.time += dt;
    this.lockT = Math.max(0, this.lockT - dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.nextT -= dt;
    if (this.nextT <= 0) {
      this.nextT = (0.55 + Math.random() * 0.55) * (1.25 - 0.3 * Math.min(this.d, 1.8));
      this._pickTarget(false);
    }
    const dx = this.tx - this.fishX, dy = this.ty - this.fishY;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;
    if (dist <= step) { this.fishX = this.tx; this.fishY = this.ty; }
    else { this.fishX += dx / dist * step; this.fishY += dy / dist * step; }
    if (this.time >= this.limit) finish(this, false);
    this.progress = clamp(this.hits / this.need, 0, 1);
    this.draw();
  };
  AimMini.prototype.strike = function () {
    if (this.finished || this.lockT > 0) return;
    if (Math.hypot(this.px - this.fishX, this.py - this.fishY) <= this.hitR) {
      this.hits++; this.flash = 1; this.flashCol = COL.green;
      Sound.play('hit');
      if (this.hits >= this.need) { this.progress = 1; finish(this, true); this.draw(); return; }
      this._pickTarget(false); this.nextT = 0.5; this.lockT = 0.12;
    } else {
      this.misses++; this.flash = 1; this.flashCol = COL.red;
      Sound.play('miss');
      this._pickTarget(false);
      if (this.misses >= this.maxMiss) { finish(this, false); this.draw(); return; }
      this.lockT = 0.28;
    }
    this.progress = clamp(this.hits / this.need, 0, 1);
    this.draw();
  };
  AimMini.prototype.pointer = function (type, x, y) {
    if (type === 'move' || type === 'down') {
      this.px = clamp(x, 8, 504); this.py = clamp(y, 8, 180);
    }
    if (type === 'down') this.strike();
  };
  AimMini.prototype.key = function () { };
  AimMini.prototype.draw = function () {
    const g = this.g; g.clear();
    for (let i = 0; i < this.need; i++) {
      const px = 256 - (this.need - 1) * 11 + i * 22;
      g.circle(px, 11, 4.5).fill({ color: i < this.hits ? COL.green : 0x26374d });
    }
    for (let i = 0; i < this.maxMiss; i++) {
      g.circle(22 + i * 12, 11, 3.5).fill({ color: i < this.misses ? COL.red : 0x26374d });
    }
    g.roundRect(62, 32, 388, 120, 16).stroke({ width: 1.5, color: COL.trackLine, alpha: 0.9 });
    // fish
    const fx = this.fishX, fy = this.fishY;
    this.fish.position.set(fx, fy);
    this.fish.rotation = Math.sin(this.time * 5 + fx * 0.01) * 0.08;
    this.fish.scale.x = (this.tx >= this.fishX ? 1 : -1) * 0.27;
    // reticle
    const rx = this.px, ry = this.py;
    const near = Math.hypot(rx - fx, ry - fy) <= this.hitR;
    const rc = this.lockT > 0 ? COL.dim : (near ? COL.green : COL.cyan);
    g.circle(rx, ry, 15).stroke({ width: 2, color: rc, alpha: 0.9 });
    g.circle(rx, ry, 25).stroke({ width: 1.2, color: rc, alpha: 0.35 });
    g.moveTo(rx - 21, ry).lineTo(rx - 9, ry); g.moveTo(rx + 9, ry).lineTo(rx + 21, ry);
    g.moveTo(rx, ry - 21).lineTo(rx, ry - 9); g.moveTo(rx, ry + 9).lineTo(rx, ry + 21);
    g.stroke({ width: 2, color: rc, alpha: 0.9 });
    if (this.flash > 0) {
      g.circle(fx, fy, 26 + 22 * (1 - this.flash)).stroke({ width: 4, color: this.flashCol, alpha: this.flash * 0.7 });
    }
  };

  /* ==========================================================
     9. LINE TUG (push left/right to keep the fish centred)
     ========================================================== */
  function TugMini(cfg) {
    this.d = cfg.d; this.tier = cfg.tier; this.sp = cfg.sp;
    this.pos = 0; this.push = 0; this.fishPull = 0;
    this.progress = 0.15; this.time = 0; this.limit = 28;
    this.seed = Math.random() * 6.28;
    this.seed2 = Math.random() * 6.28;
    this.fs = 0.7 + 0.35 * Math.min(this.d, 1.8);
    this.ps = 1.25;
    this.flash = 0; this.flashCol = COL.gold;
    this.finished = false; this.won = false;
    this.half = 196;

    this.view = new Container();
    this.g = new Graphics();
    this.view.addChild(this.g);
    this.fish = new Sprite(Art.getFishTexture(cfg.sp));
    this.fish.anchor.set(0.5);
    this.fish.scale.set(0.17);
    this.view.addChild(this.fish);
    this.arrowL = mkText('\u25C0', 15, COL.red, 'bold', 38, 92);
    this.arrowR = mkText('\u25B6', 15, COL.red, 'bold', 474, 92);
    this.view.addChild(this.arrowL); this.view.addChild(this.arrowR);
    this.prompt = mkText('MOVE POINTER LEFT / RIGHT to keep the fish in the centre zone', 12, COL.dim, 'normal', 256, 172);
    this.view.addChild(this.prompt);
  }
  TugMini.prototype.update = function (dt) {
    if (this.finished) return;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    const w = 0.95 + 0.3 * Math.min(this.d, 1.8);
    this.fishPull = clamp(Math.sin(this.time * w + this.seed) + 0.55 * Math.sin(this.time * 1.9 + this.seed2), -1, 1);
    this.pos += (this.fishPull * this.fs - this.push * this.ps) * dt;
    if (this.pos > 1) this.pos = 1; else if (this.pos < -1) this.pos = -1;
    const centered = Math.abs(this.pos) <= 0.45;
    if (centered) this.progress += dt * 0.30; else this.progress -= dt * 0.14;
    if (Math.abs(this.pos) >= 0.995) { this.flash = 1; this.flashCol = COL.red; Sound.play('snap'); finish(this, false); }
    else if (this.progress >= 1) { this.progress = 1; finish(this, true); }
    else if (this.progress <= 0) { this.progress = 0; finish(this, false); }
    else if (this.time >= this.limit) finish(this, false);
    this.progress = clamp(this.progress, 0, 1);
    this.draw();
  };
  TugMini.prototype.pointer = function (type, x) {
    if (type === 'move' || type === 'down' || type === 'up') {
      this.push = clamp((x - 256) / 140, -1, 1);
    }
  };
  TugMini.prototype.key = function () { };
  TugMini.prototype.draw = function () {
    const g = this.g; g.clear();
    drawBar(g, 30, 12, 452, 10, this.progress, COL.cyan, COL.panel);
    const x0 = 60, x1 = 452, cx = 256, half = this.half;
    g.roundRect(x0, 58, x1 - x0, 66, 16).fill({ color: COL.track, alpha: 0.94 });
    g.roundRect(x0, 58, x1 - x0, 66, 16).stroke({ width: 2, color: COL.trackLine, alpha: 1 });
    // safe centre zone (|pos| <= 0.45)
    const sw = 0.45 * half;
    g.roundRect(cx - sw, 63, sw * 2, 56, 12).fill({ color: COL.green, alpha: 0.16 });
    g.roundRect(cx - sw, 63, sw * 2, 56, 12).stroke({ width: 2, color: COL.green, alpha: 0.8 });
    g.moveTo(cx, 66).lineTo(cx, 116).stroke({ width: 1.5, color: COL.dim, alpha: 0.3 });
    const mx = cx + this.pos * half;
    g.moveTo(cx, 91).lineTo(mx, 91).stroke({ width: 3, color: this.pos > 0 ? COL.red : COL.cyan, alpha: 0.55 });
    g.circle(mx, 91, 22).stroke({ width: 2.5, color: Math.abs(this.pos) > 0.75 ? COL.red : COL.gold, alpha: 0.9 });
    this.fish.position.set(mx, 91);
    this.fish.scale.x = (this.fishPull >= 0 ? 1 : -1) * 0.17;
    // player's push indicator below the track
    const px = cx + this.push * half;
    g.poly([px - 8, 140, px + 8, 140, px, 130]).fill({ color: COL.cyan, alpha: 0.9 });
    g.moveTo(px, 140).lineTo(px, 146).stroke({ width: 3, color: COL.cyan, alpha: 0.8 });
    this.arrowL.alpha = this.fishPull < -0.2 ? 0.9 : 0.22;
    this.arrowR.alpha = this.fishPull > 0.2 ? 0.9 : 0.22;
    if (this.flash > 0) g.roundRect(60, 58, 392, 66, 16).stroke({ width: 4, color: this.flashCol, alpha: this.flash * 0.6 });
  };

  /* ==========================================================
     7. LEGENDARY DUEL (multi-phase)
     ========================================================== */
  function DuelMini(cfg) {
    this.cfg = cfg; this.tier = cfg.tier;
    const count = cfg.tier >= 4 ? 3 : 2;
    const pool = ['tap', 'mash', 'bar', 'tension', 'rhythm', 'trace', 'aim', 'tug'];
    const R = Art.mulberry32(Art.hashStr(cfg.sp.id + '-duel'));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    this.styles = pool.slice(0, count);
    this.idx = 0; this.transT = 0; this.showBanner = false;
    this.finished = false; this.won = false;
    this.subCfg = { d: clamp(cfg.d * 0.92, 0.58, 1.7), tier: cfg.tier, sp: cfg.sp };
    this.view = new Container();
    this.sub = createMini(this.styles[0], this.subCfg);
    this.view.addChild(this.sub.view);
    this.overlay = new Graphics();
    this.view.addChild(this.overlay);
    this.banner = mkText('', 26, COL.gold, 'bold', 256, 82);
    this.banner.alpha = 0;
    this.view.addChild(this.banner);
    this.subBanner = mkText('', 14, COL.dim, 'bold', 256, 116);
    this.subBanner.alpha = 0;
    this.view.addChild(this.subBanner);
    this.progress = 0;
  }
  DuelMini.prototype.update = function (dt) {
    if (this.finished) { this.drawOverlay(); return; }
    if (this.transT > 0) {
      this.transT -= dt;
      if (this.transT <= 0) this.swap();
      this.drawOverlay();
      return;
    }
    this.sub.update(dt);
    if (this.sub.finished) {
      if (!this.sub.won) {
        this.progress = (this.idx + clamp(this.sub.progress, 0, 1)) / this.styles.length;
        finish(this, false);
        this.drawOverlay();
        return;
      }
      this.idx++;
      if (this.idx >= this.styles.length) {
        this.progress = 1;
        finish(this, true);
        this.drawOverlay();
        return;
      }
      this.progress = this.idx / this.styles.length;
      this.transT = 0.95;
      this.showBanner = true;
      Sound.play('unlock');
      this.banner.text = 'PHASE ' + (this.idx + 1) + ' / ' + this.styles.length;
      const nextStyle = GAME_DATA.STYLES[this.styles[this.idx]];
      this.subBanner.text = nextStyle ? nextStyle.name.toUpperCase() + '  —  ' + nextStyle.blurb : '';
      this.banner.alpha = 1; this.subBanner.alpha = 1;
      this.drawOverlay();
      return;
    }
    this.progress = clamp((this.idx + clamp(this.sub.progress, 0, 1)) / this.styles.length, 0, 1);
    this.drawOverlay();
  };
  DuelMini.prototype.swap = function () {
    if (this.sub && this.sub.view) this.view.removeChild(this.sub.view);
    this.sub = createMini(this.styles[this.idx], this.subCfg);
    this.view.addChildAt(this.sub.view, 0);
    this.banner.alpha = 0; this.subBanner.alpha = 0;
    this.showBanner = false;
  };
  DuelMini.prototype.drawOverlay = function () {
    const g = this.overlay; g.clear();
    if (this.transT > 0 || this.finished) {
      g.rect(0, 0, IW, IH).fill({ color: 0x060c16, alpha: this.finished ? 0.35 : 0.7 });
    }
    // phase pips bottom-right
    const n = this.styles.length;
    for (let i = 0; i < n; i++) {
      const px = 500 - (n - 1 - i) * 16, py = 176;
      const done = i < this.idx || (this.finished && this.won);
      const cur = i === this.idx && !this.finished;
      g.circle(px, py, 5).fill({ color: done ? COL.green : cur ? COL.gold : 0x33485f });
      if (cur) g.circle(px, py, 8).stroke({ width: 1.5, color: COL.gold, alpha: 0.7 });
    }
  };
  DuelMini.prototype.pointer = function (type, x, y) {
    if (this.transT > 0 || !this.sub) return;
    this.sub.pointer(type, x, y);
  };
  DuelMini.prototype.key = function (code, down) {
    if (this.transT > 0 || !this.sub) return;
    this.sub.key(code, down);
  };

  /* ==========================================================
     factory
     ========================================================== */
  function createMini(style, cfg) {
    cfg = cfg || {};
    cfg.d = clamp(cfg.d || 1, 0.55, 1.75);
    cfg.tier = cfg.tier || 0;
    switch (style) {
      case 'mash': return new MashMini(cfg);
      case 'aim': return new AimMini(cfg);
      case 'tug': return new TugMini(cfg);
      case 'bar': return new BarMini(cfg);
      case 'tension': return new TensionMini(cfg);
      case 'rhythm': return new RhythmMini(cfg);
      case 'trace': return new TraceMini(cfg);
      case 'duel': return new DuelMini(cfg);
      case 'tap':
      default: return new TapMini(cfg);
    }
  }

  window.Minigames = { create: createMini, IW: IW, IH: IH, COL: COL };
})();
