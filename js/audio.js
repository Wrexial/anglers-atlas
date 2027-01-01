/* ============================================================
   ANGLER'S ATLAS — audio.js
   Tiny WebAudio synth: all sound effects and ambient music are
   generated at runtime (no audio files needed).
   ============================================================ */
(function () {
  'use strict';

  let ctx = null, master = null, sfxGain = null, musicGain = null, noiseBuf = null, delayIn = null;
  let ambGain = null, ambStarted = false;
  let muted = false;
  let volMaster = 0.9, volMusic = 0.5, volSfx = 0.8;
  let musicTimer = null, musicBeat = 0, musicCfg = null;

  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    pent: [0, 2, 4, 7, 9],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    whole: [0, 2, 4, 6, 8, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10]
  };

  const MUSIC = {
    millpond:     { root: 57, scale: 'pent',     wave: 'triangle', beat: 0.46, bright: 900 },
    coralwake:    { root: 60, scale: 'lydian',   wave: 'sine',     beat: 0.40, bright: 1500 },
    brackwater:   { root: 53, scale: 'dorian',   wave: 'triangle', beat: 0.50, bright: 900 },
    emberfall:    { root: 45, scale: 'phrygian', wave: 'sawtooth', beat: 0.52, bright: 520 },
    mycelium:     { root: 48, scale: 'lydian',   wave: 'sine',     beat: 0.56, bright: 1300 },
    hoarfrost:    { root: 62, scale: 'dorian',   wave: 'sine',     beat: 0.50, bright: 1700 },
    whisperwood:  { root: 55, scale: 'minor',    wave: 'triangle', beat: 0.55, bright: 1100 },
    skyward:      { root: 59, scale: 'lydian',   wave: 'sine',     beat: 0.38, bright: 1800 },
    foundry:      { root: 47, scale: 'phrygian', wave: 'sawtooth', beat: 0.44, bright: 800 },
    styx:         { root: 43, scale: 'minor',    wave: 'sine',     beat: 0.62, bright: 700 },
    astral:       { root: 50, scale: 'whole',    wave: 'sine',     beat: 0.60, bright: 2000 },
    dreamlock:    { root: 52, scale: 'dorian',   wave: 'triangle', beat: 0.58, bright: 1400 }
  };

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volMaster;
    master.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = volSfx;
    sfxGain.connect(master);

    musicGain = ctx.createGain();
    musicGain.gain.value = volMusic;
    musicGain.connect(master);

    // echo/delay chain for music
    delayIn = ctx.createGain();
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.36;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    delayIn.connect(delay);
    delay.connect(fb); fb.connect(delay);
    delay.connect(lp); lp.connect(wet); wet.connect(musicGain);

    // noise buffer
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // very soft looping breeze / water-lapping bed under the music
    if (!ambStarted) {
      ambStarted = true;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 320; bp.Q.value = 0.45;
      ambGain = ctx.createGain(); ambGain.gain.value = 0.055;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.075;
      const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.028;
      lfo.connect(lfoAmt); lfoAmt.connect(ambGain.gain);
      src.connect(lp); lp.connect(bp); bp.connect(ambGain); ambGain.connect(master);
      src.start(); lfo.start();
    }
  }

  function resume() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function tone(opt) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (opt.delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.freq, t0);
    if (opt.slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.slideTo), t0 + (opt.dur || 0.2));
    const vol = opt.vol == null ? 0.25 : opt.vol;
    const atk = opt.attack == null ? 0.006 : opt.attack;
    const dur = opt.dur || 0.2;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let last = g;
    if (opt.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = opt.lowpass;
      g.connect(f); last = f;
    }
    o.connect(g);
    last.connect(opt.dest || sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noise(opt) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (opt.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opt.filter || 'lowpass';
    f.frequency.setValueAtTime(opt.freq || 900, t0);
    if (opt.freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, opt.freqTo), t0 + (opt.dur || 0.25));
    f.Q.value = opt.q || 0.8;
    const g = ctx.createGain();
    const vol = opt.vol == null ? 0.25 : opt.vol;
    const dur = opt.dur || 0.25;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opt.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function seq(notes, opt) {
    notes.forEach((n, i) => {
      if (Array.isArray(n)) tone({ freq: n[0], delay: i * (opt.gap || 0.09), type: n[1] || opt.type || 'triangle', dur: opt.dur || 0.2, vol: opt.vol || 0.18 });
      else tone({ freq: n, delay: i * (opt.gap || 0.09), type: opt.type || 'triangle', dur: opt.dur || 0.2, vol: opt.vol || 0.18 });
    });
  }

  const SFX = {
    click() { tone({ freq: 660, type: 'square', dur: 0.05, vol: 0.07 }); },
    cast() { noise({ dur: 0.28, vol: 0.16, filter: 'bandpass', freq: 400, freqTo: 2200, q: 1.4 }); },
    splash() {
      noise({ dur: 0.34, vol: 0.24, filter: 'lowpass', freq: 1800, freqTo: 320 });
      tone({ freq: 190, slideTo: 70, type: 'sine', dur: 0.25, vol: 0.2 });
    },
    plop() { tone({ freq: 420, slideTo: 180, type: 'sine', dur: 0.12, vol: 0.16 }); },
    nibble() { tone({ freq: 520, slideTo: 420, type: 'sine', dur: 0.06, vol: 0.08 }); },
    bite() {
      tone({ freq: 880, type: 'square', dur: 0.07, vol: 0.12 });
      tone({ freq: 1245, type: 'square', dur: 0.1, vol: 0.12, delay: 0.08 });
    },
    hook() {
      noise({ dur: 0.16, vol: 0.22, filter: 'lowpass', freq: 700 });
      tone({ freq: 150, slideTo: 90, type: 'triangle', dur: 0.2, vol: 0.24 });
    },
    hit() {
      tone({ freq: 880, type: 'sine', dur: 0.1, vol: 0.18 });
      tone({ freq: 1318, type: 'sine', dur: 0.14, vol: 0.12, delay: 0.03 });
    },
    miss() {
      tone({ freq: 190, slideTo: 110, type: 'sawtooth', dur: 0.2, vol: 0.14, lowpass: 700 });
    },
    snap() {
      noise({ dur: 0.2, vol: 0.3, filter: 'highpass', freq: 1400, freqTo: 500 });
      tone({ freq: 110, slideTo: 45, type: 'sawtooth', dur: 0.3, vol: 0.2, lowpass: 500 });
    },
    win() {
      seq([523, 659, 784, 1047], { gap: 0.085, type: 'triangle', dur: 0.28, vol: 0.17 });
      tone({ freq: 1568, type: 'sine', dur: 0.4, vol: 0.09, delay: 0.34 });
    },
    lose() {
      seq([392, 311, 233], { gap: 0.12, type: 'sawtooth', dur: 0.24, vol: 0.1 });
    },
    levelup() {
      seq([392, 523, 659, 784, 1047, 1319], { gap: 0.085, type: 'triangle', dur: 0.3, vol: 0.16 });
    },
    coin() {
      tone({ freq: 988, type: 'square', dur: 0.07, vol: 0.08 });
      tone({ freq: 1319, type: 'square', dur: 0.12, vol: 0.08, delay: 0.06 });
    },
    reel() { noise({ dur: 0.05, vol: 0.05, filter: 'bandpass', freq: 1800, q: 3 }); },
    leap() {
      noise({ dur: 0.16, vol: 0.055, filter: 'bandpass', freq: 650, freqTo: 1500, q: 1.1 });
      tone({ freq: 240, slideTo: 130, type: 'sine', dur: 0.14, vol: 0.045 });
    },
    rare() {
      seq([523, 784, 1047, 1568], { gap: 0.1, type: 'sine', dur: 0.5, vol: 0.14 });
      tone({ freq: 2093, type: 'sine', dur: 0.7, vol: 0.06, delay: 0.4 });
    },
    unlock() {
      seq([660, 880, 1320], { gap: 0.08, type: 'triangle', dur: 0.25, vol: 0.14 });
    },
    travel() {
      noise({ dur: 1.05, vol: 0.15, filter: 'bandpass', freq: 240, freqTo: 2600, q: 1.2 });
      seq([262, 330, 392, 523, 659, 784], { gap: 0.085, type: 'sine', dur: 0.5, vol: 0.085 });
      tone({ freq: 1046, type: 'sine', dur: 0.9, vol: 0.065, delay: 0.55 });
    },
    arrive() {
      seq([523, 784, 1047], { gap: 0.06, type: 'triangle', dur: 0.5, vol: 0.095 });
      tone({ freq: 1568, type: 'sine', dur: 0.7, vol: 0.05, delay: 0.25 });
    }
  };

  function play(name) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const fn = SFX[name];
    if (fn) { try { fn(); } catch (e) { /* ignore */ } }
  }

  /* ---------- generative ambient music ---------- */
  function beat() {
    if (!ctx || !musicCfg || muted || ctx.state !== 'running') return;
    const cfg = musicCfg;
    const sc = SCALES[cfg.scale] || SCALES.pent;
    const t = ctx.currentTime;
    const b = musicBeat++;

    if (b % 16 === 0) {
      // pad chord
      const chord = [0, sc[2] || 3, 7, 12];
      chord.forEach((iv, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const f = ctx.createBiquadFilter();
        o.type = 'sine';
        o.frequency.value = mtof(cfg.root + iv + 12) * (1 + (i - 1.5) * 0.0015);
        f.type = 'lowpass'; f.frequency.value = cfg.bright * 0.6;
        const dur = cfg.beat * 15;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.045, t + dur * 0.25);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g);
        g.connect(musicGain);
        g.connect(delayIn);
        o.start(t); o.stop(t + dur + 0.1);
      });
    }
    if (b % 4 === 0) {
      // bass
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = mtof(cfg.root - 12 + (b % 8 === 0 ? 0 : (sc[4] || 7)));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.10, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + cfg.beat * 3.2);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + cfg.beat * 3.4);
    }
    // sparse melody
    if (Math.random() < 0.62) {
      const deg = sc[Math.floor(Math.random() * sc.length)];
      const oct = Math.random() < 0.35 ? 12 : 0;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      o.type = cfg.wave;
      o.frequency.value = mtof(cfg.root + 12 + deg + oct);
      f.type = 'lowpass'; f.frequency.value = cfg.bright;
      const dur = cfg.beat * (Math.random() < 0.3 ? 2.2 : 1.1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g);
      g.connect(musicGain);
      g.connect(delayIn);
      o.start(t); o.stop(t + dur + 0.1);
    }
  }

  function startMusic(realmId) {
    init();
    const cfg = MUSIC[realmId] || MUSIC.millpond;
    if (musicCfg && musicCfg === cfg) return;
    stopMusic();
    musicCfg = cfg;
    musicBeat = 0;
    musicTimer = setInterval(beat, cfg.beat * 1000);
  }

  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    musicCfg = null;
  }

  function setMuted(m) {
    muted = !!m;
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : volMaster, ctx.currentTime, 0.03);
  }

  function setVolumes(v) {
    v = v || {};
    if (typeof v.master === 'number') volMaster = Math.max(0, Math.min(1, v.master));
    if (typeof v.music === 'number') volMusic = Math.max(0, Math.min(1, v.music));
    if (typeof v.sfx === 'number') volSfx = Math.max(0, Math.min(1, v.sfx));
    if (ctx) {
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(muted ? 0 : volMaster, t, 0.03);
      musicGain.gain.setTargetAtTime(volMusic, t, 0.03);
      sfxGain.gain.setTargetAtTime(volSfx, t, 0.03);
    }
  }

  function isMuted() { return muted; }

  window.Sound = { play, startMusic, stopMusic, setMuted, setVolumes, isMuted, resume, init };
})();
