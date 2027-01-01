/* ============================================================
   ANGLER'S ATLAS — art.js
   Procedural raster painting. Every fish sprite, silhouette and
   realm background is painted to an offscreen canvas once, then
   uploaded to PixiJS as a texture (hardware accelerated).
   ============================================================ */
(function () {
  'use strict';

  const W = 1280, H = 720, HORIZON = 300;
  const TAU = Math.PI * 2;

  /* ------------------------- utils ------------------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hexToRgb(h) {
    if (h[0] !== '#') return [255, 255, 255];
    if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function rgba(hex, a) { const c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    const r = Math.round(A[0] + (B[0] - A[0]) * t), g = Math.round(A[1] + (B[1] - A[1]) * t), bl = Math.round(A[2] + (B[2] - A[2]) * t);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function sampleBezier(p0, c1, c2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push({
        x: u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0],
        y: u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]
      });
    }
    return out;
  }

  /* ==========================================================
     FISH SPRITES  (360 x 200 painted canvas)
     ========================================================== */
  function bodyPath(g, cx, cy, L, H) {
    const sn = cx + L * 0.48;
    g.beginPath();
    g.moveTo(sn, cy);
    g.bezierCurveTo(sn - L * 0.02, cy - H * 0.34, cx + L * 0.24, cy - H * 0.60, cx - L * 0.04, cy - H * 0.46);
    g.bezierCurveTo(cx - L * 0.26, cy - H * 0.36, cx - L * 0.44, cy - H * 0.16, cx - L * 0.50, cy - H * 0.08);
    g.bezierCurveTo(cx - L * 0.52, cy - H * 0.02, cx - L * 0.52, cy + H * 0.02, cx - L * 0.50, cy + H * 0.08);
    g.bezierCurveTo(cx - L * 0.44, cy + H * 0.16, cx - L * 0.26, cy + H * 0.36, cx - L * 0.04, cy + H * 0.46);
    g.bezierCurveTo(cx + L * 0.24, cy + H * 0.60, sn - L * 0.02, cy + H * 0.34, sn, cy);
    g.closePath();
  }

  function fanFin(g, pal, x, y, size, spread, rot, alpha) {
    alpha = alpha == null ? 1 : alpha;
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    g.beginPath();
    g.moveTo(size * 0.12, 0);
    g.quadraticCurveTo(-size * 0.3, -spread, -size, -spread * 0.88);
    g.quadraticCurveTo(-size * 0.5, -spread * 0.2, -size * 0.42, 0);
    g.quadraticCurveTo(-size * 0.5, spread * 0.2, -size, spread * 0.88);
    g.quadraticCurveTo(-size * 0.3, spread, size * 0.12, 0);
    g.closePath();
    const gr = g.createLinearGradient(size * 0.1, 0, -size, 0);
    gr.addColorStop(0, rgba(pal.accent, 0.95 * alpha));
    gr.addColorStop(0.55, rgba(pal.mid, 0.92 * alpha));
    gr.addColorStop(1, rgba(pal.accent, 0.7 * alpha));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.5); g.lineWidth = 2; g.stroke();
    g.strokeStyle = rgba(pal.light, 0.32); g.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(size * 0.02, i * spread * 0.06); g.lineTo(-size * 0.88, i * spread * 0.36); g.stroke();
    }
    g.restore();
  }

  function dorsalSail(g, pal, x, y, w, h) {
    g.beginPath();
    g.moveTo(x + w * 0.5, y);
    g.quadraticCurveTo(x + w * 0.15, y - h * 1.15, x - w * 0.42, y - h * 0.85);
    g.quadraticCurveTo(x - w * 0.15, y - h * 0.35, x - w * 0.5, y);
    g.closePath();
    const gr = g.createLinearGradient(0, y, 0, y - h);
    gr.addColorStop(0, rgba(pal.mid, 0.95));
    gr.addColorStop(1, rgba(pal.accent, 0.85));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.55); g.lineWidth = 2; g.stroke();
    g.strokeStyle = rgba(pal.light, 0.35); g.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const fx = x + w * 0.4 - w * 0.2 * i;
      g.beginPath(); g.moveTo(fx, y - 2); g.lineTo(fx - w * 0.12 - i * 2, y - h * (0.6 + i * 0.05)); g.stroke();
    }
  }

  function pectoralFin(g, pal, x, y, size, rot) {
    g.save(); g.translate(x, y); g.rotate(rot == null ? 0.5 : rot);
    g.beginPath();
    g.moveTo(6, 0);
    g.quadraticCurveTo(-size * 0.25, -size * 0.55, -size, -size * 0.42);
    g.quadraticCurveTo(-size * 0.62, -size * 0.05, -size * 0.9, size * 0.45);
    g.quadraticCurveTo(-size * 0.3, size * 0.28, 6, 0);
    g.closePath();
    const gr = g.createLinearGradient(6, 0, -size, 0);
    gr.addColorStop(0, rgba(pal.accent, 0.9));
    gr.addColorStop(1, rgba(pal.mid, 0.7));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.5); g.lineWidth = 2; g.stroke();
    g.strokeStyle = rgba(pal.light, 0.32); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-2, 0); g.lineTo(-size * 0.85, -size * 0.2); g.stroke();
    g.beginPath(); g.moveTo(-2, 0); g.lineTo(-size * 0.8, size * 0.2); g.stroke();
    g.restore();
  }

  function paintEye(g, x, y, r, pal) {
    g.save();
    g.beginPath(); g.arc(x, y, r, 0, TAU);
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.72, '#e4edf5'); gr.addColorStop(1, '#93a7bc');
    g.fillStyle = gr; g.fill();
    g.lineWidth = Math.max(1.4, r * 0.2); g.strokeStyle = rgba(pal.dark, 0.9); g.stroke();
    g.beginPath(); g.arc(x + r * 0.14, y + r * 0.02, r * 0.62, 0, TAU); g.fillStyle = pal.accent; g.fill();
    g.beginPath(); g.arc(x + r * 0.2, y + r * 0.05, r * 0.33, 0, TAU); g.fillStyle = '#0a0e16'; g.fill();
    g.beginPath(); g.arc(x - r * 0.22, y - r * 0.3, r * 0.22, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
    g.restore();
  }

  /* --------- pattern layers (drawn clipped inside a body) --------- */
  function paintPatterns(g, sp, R, pal, f, x0, y0, x1, y1) {
    const w = x1 - x0, h = y1 - y0;
    if (f.scales) {
      const s = Math.max(8, w / 24);
      g.lineWidth = 1.4;
      for (let row = 0; row * s * 0.8 < h + s; row++) {
        for (let col = 0; col * s * 1.1 < w + s; col++) {
          const px = x0 + col * s * 1.1 + (row % 2 ? s * 0.55 : 0) - s;
          const py = y0 + row * s * 0.85 - s * 0.4;
          g.beginPath(); g.arc(px, py, s * 0.55, 0.15 * Math.PI, 0.85 * Math.PI);
          g.strokeStyle = (row + col) % 2 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.16)';
          g.stroke();
        }
      }
    }
    if (f.stripes) {
      const n = 4 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const sx = x0 + w * (0.12 + 0.78 * i / n) + (R() - 0.5) * w * 0.04;
        const bw = w * (0.035 + R() * 0.035);
        g.fillStyle = rgba(pal.accent, 0.42);
        g.beginPath(); g.ellipse(sx, (y0 + y1) / 2, bw, h * 0.62, (R() - 0.5) * 0.15, 0, TAU); g.fill();
      }
    }
    if (f.spots) {
      const n = 12 + Math.floor(R() * 12);
      for (let i = 0; i < n; i++) {
        const px = x0 + w * R(), py = y0 + h * R(), rr = 2 + R() * 4;
        g.beginPath(); g.arc(px, py, rr, 0, TAU);
        g.fillStyle = R() < 0.5 ? rgba(pal.accent, 0.55) : rgba(pal.light, 0.5); g.fill();
      }
    }
    if (f.magma) {
      g.fillStyle = 'rgba(255,90,30,0.16)'; g.fillRect(x0, y0, w, h);
      for (let i = 0; i < 8; i++) {
        let px = x0 + w * R(), py = y0 + h * R();
        g.beginPath(); g.moveTo(px, py);
        for (let k = 0; k < 4; k++) { px += (R() - 0.5) * w * 0.14; py += (R() - 0.3) * h * 0.22; g.lineTo(px, py); }
        g.strokeStyle = i % 2 ? '#ffb347' : '#ff6a2a';
        g.lineWidth = 2.2; g.shadowColor = '#ff8a3c'; g.shadowBlur = 8; g.stroke();
      }
      g.shadowBlur = 0;
    }
    if (f.stars) {
      const n = 8 + Math.floor(R() * 7);
      const pts = [];
      for (let i = 0; i < n; i++) pts.push([x0 + w * (0.1 + R() * 0.8), y0 + h * (0.12 + R() * 0.76)]);
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.1;
      g.beginPath();
      for (let i = 1; i < pts.length; i++) { g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); }
      g.stroke();
      for (const p of pts) {
        const r = 1.4 + R() * 1.8;
        const gl = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 4);
        gl.addColorStop(0, 'rgba(255,255,255,0.95)'); gl.addColorStop(0.35, rgba(pal.accent, 0.7)); gl.addColorStop(1, rgba(pal.accent, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(p[0], p[1], r * 4, 0, TAU); g.fill();
      }
    }
    if (f.runes) {
      const n = 5 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) {
        const px = x0 + w * (0.15 + 0.7 * (i + R() * 0.4) / n), py = y0 + h * (0.32 + R() * 0.36);
        const s = 5 + R() * 4;
        g.save(); g.translate(px, py); g.rotate((R() - 0.5) * 0.7);
        g.strokeStyle = rgba(pal.accent, 0.9); g.lineWidth = 1.7; g.lineCap = 'round';
        g.shadowColor = pal.accent; g.shadowBlur = 6;
        g.beginPath();
        g.moveTo(-s, -s * 0.6); g.lineTo(0, s * 0.6); g.lineTo(s, -s * 0.6);
        if (R() < 0.5) { g.moveTo(0, -s * 0.2); g.lineTo(0, s * 0.1); } else { g.moveTo(-s * 0.5, 0); g.lineTo(s * 0.5, 0); }
        g.stroke(); g.restore();
      }
      g.shadowBlur = 0;
    }
    if (f.transparent) {
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.beginPath(); g.moveTo(x0 + w * 0.18, y0); g.lineTo(x0 + w * 0.34, y0); g.lineTo(x0 + w * 0.08, y1); g.lineTo(x0, y1); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x0 + w * 0.64, y0); g.lineTo(x0 + w * 0.72, y0); g.lineTo(x0 + w * 0.46, y1); g.lineTo(x0 + w * 0.38, y1); g.closePath(); g.fill();
    }
    if (f.ghost) {
      g.fillStyle = rgba(pal.light, 0.2); g.fillRect(x0, y0, w, h);
    }
  }

  function paintSheen(g, R, pal, f, x0, y0, x1, y1) {
    const w = x1 - x0, h = y1 - y0;
    const sh = g.createLinearGradient(0, y0, 0, y1);
    sh.addColorStop(0, 'rgba(255,255,255,0.24)');
    sh.addColorStop(0.28, 'rgba(255,255,255,0.03)');
    sh.addColorStop(0.68, 'rgba(0,0,0,0.02)');
    sh.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = sh; g.fillRect(x0, y0, w, h);
    if (f.stars) {
      for (let i = 0; i < 10; i++) {
        const sx = x0 + w * R(), sy = y0 + h * R();
        g.fillStyle = 'rgba(255,255,255,' + (0.35 + R() * 0.5) + ')';
        g.beginPath(); g.arc(sx, sy, 1 + R() * 1.4, 0, TAU); g.fill();
      }
    }
  }

  /* --------- shared extras (horns, crown, glow, moss, etc.) --------- */
  function paintExtras(g, sp, R, pal, f, A) {
    const topAt = A.topAt || function () { return A.topY; };
    const tailX = A.tailX != null ? A.tailX : A.cx - A.L * 0.46;
    const tailY = A.tailY != null ? A.tailY : A.cy;

    // trailing tentacles
    if (f.tentacles && sp.shape !== 'jelly' && sp.shape !== 'squid') {
      for (let i = 0; i < 4; i++) {
        const ty = tailY - 12 + i * 8;
        g.beginPath(); g.moveTo(tailX + 8, ty);
        g.bezierCurveTo(tailX - 26, ty - 14 + i * 8, tailX - 48, ty + 20, tailX - 76, ty - 4 + i * 6);
        g.strokeStyle = rgba(i % 2 ? pal.accent : pal.light, 0.8);
        g.lineWidth = 5 - i * 0.6; g.lineCap = 'round';
        if (f.glow) { g.shadowColor = pal.accent; g.shadowBlur = 8; }
        g.stroke(); g.shadowBlur = 0;
      }
    }

    // ghostly tail wisps
    if (f.ghost) {
      for (let i = 0; i < 3; i++) {
        const ty = tailY - 8 + i * 9;
        g.beginPath(); g.moveTo(tailX + 16, ty);
        g.bezierCurveTo(tailX - 20, ty - 10, tailX - 44, ty + 14, tailX - 74 - i * 8, ty - 2);
        g.strokeStyle = rgba(pal.light, 0.3); g.lineWidth = 7 - i; g.lineCap = 'round'; g.stroke();
      }
    }

    // floating glow orbs
    if (f.glow) {
      for (let i = 0; i < 9; i++) {
        const ang = R() * TAU, rad = 0.55 + R() * 0.5;
        const ox = A.cx + Math.cos(ang) * A.L * 0.58 * rad;
        const oy = A.cy + Math.sin(ang) * A.H * 0.85 * rad;
        const r = 3 + R() * 5;
        const gl = g.createRadialGradient(ox, oy, 0, ox, oy, r * 4.5);
        gl.addColorStop(0, 'rgba(255,255,255,0.9)');
        gl.addColorStop(0.3, rgba(pal.accent, 0.75));
        gl.addColorStop(1, rgba(pal.accent, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(ox, oy, r * 4.5, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(ox, oy, r * 0.55, 0, TAU); g.fill();
      }
    }

    // crystals on the back
    if (f.crystals) {
      for (let i = 0; i < 4; i++) {
        const bx = A.cx - A.L * 0.22 + i * A.L * 0.14 + (R() - 0.5) * 6;
        const by = topAt(bx) + 10;
        const hgt = 22 + R() * 24, wd = 7 + R() * 5;
        g.beginPath();
        g.moveTo(bx - wd, by);
        g.lineTo(bx - wd * 0.5, by - hgt * 0.72);
        g.lineTo(bx + (R() - 0.5) * 5, by - hgt);
        g.lineTo(bx + wd * 0.7, by - hgt * 0.58);
        g.lineTo(bx + wd, by);
        g.closePath();
        const gr = g.createLinearGradient(bx, by, bx, by - hgt);
        gr.addColorStop(0, rgba(pal.mid, 0.95)); gr.addColorStop(1, rgba(pal.light, 0.95));
        g.fillStyle = gr; g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.4; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(bx - wd * 0.2, by - 4); g.lineTo(bx - wd * 0.35, by - hgt * 0.66); g.stroke();
      }
    }

    // hanging moss
    if (f.moss && !A.skipMoss) {
      for (let i = 0; i < 7; i++) {
        const mx = A.cx - A.L * 0.26 + i * A.L * 0.09 + (R() - 0.5) * 6;
        const my = topAt(mx) + A.H * 0.15 + R() * 6;
        const len = 13 + R() * 20;
        g.beginPath(); g.moveTo(mx, my);
        g.quadraticCurveTo(mx - 5, my + len * 0.5, mx + 2, my + len);
        g.strokeStyle = i % 2 ? 'rgba(111,174,74,0.9)' : 'rgba(63,122,58,0.9)';
        g.lineWidth = 3 + R() * 2; g.lineCap = 'round'; g.stroke();
      }
    }

    // icicles under the belly
    if (f.icicles && !A.skipMoss) {
      for (let i = 0; i < 6; i++) {
        const ix = A.cx - A.L * 0.28 + i * A.L * 0.105 + (R() - 0.5) * 5;
        const iy = A.bottomY - 2;
        const len = 9 + R() * 15;
        g.beginPath(); g.moveTo(ix - 4, iy); g.lineTo(ix + 4, iy); g.lineTo(ix + (R() - 0.5) * 4, iy + len); g.closePath();
        g.fillStyle = 'rgba(217,251,255,0.9)'; g.fill();
        g.strokeStyle = 'rgba(127,208,232,0.7)'; g.lineWidth = 1; g.stroke();
      }
    }

    // flames licking the back
    if (f.flame) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const fx = A.cx - A.L * 0.3 + i * A.L * 0.15 + (R() - 0.5) * 8;
        const fy = topAt(fx) + 12;
        const fw = 16 + R() * 10, fh = 26 + R() * 22;
        g.beginPath(); g.moveTo(fx, fy);
        g.bezierCurveTo(fx - fw, fy - fh * 0.2, fx - fw * 0.25, fy - fh * 0.62, fx - fw * 0.12, fy - fh);
        g.bezierCurveTo(fx + fw * 0.5, fy - fh * 0.55, fx + fw * 0.92, fy - fh * 0.22, fx, fy);
        g.closePath();
        const gr = g.createLinearGradient(fx, fy, fx, fy - fh);
        gr.addColorStop(0, 'rgba(255,90,31,0.85)');
        gr.addColorStop(0.5, 'rgba(255,154,60,0.9)');
        gr.addColorStop(1, 'rgba(255,233,168,0.95)');
        g.fillStyle = gr; g.shadowColor = '#ff6a2a'; g.shadowBlur = 14; g.fill(); g.shadowBlur = 0;
        g.beginPath(); g.moveTo(fx + 1, fy - 3);
        g.quadraticCurveTo(fx - 3, fy - fh * 0.35, fx, fy - fh * 0.62);
        g.quadraticCurveTo(fx + 6, fy - fh * 0.3, fx + 1, fy - 3);
        g.fillStyle = 'rgba(255,240,180,0.7)'; g.fill();
      }
    }

    // horns
    if (f.horns) {
      for (const off of [-9, 7]) {
        const bx = A.headX + off, by = A.topY + 8;
        g.beginPath(); g.moveTo(bx - 6, by);
        g.quadraticCurveTo(bx - 5, by - 20, bx - 16 + off * 0.3, by - 34);
        g.quadraticCurveTo(bx - 1, by - 20, bx + 6, by);
        g.closePath();
        const gr = g.createLinearGradient(bx, by, bx - 14, by - 34);
        gr.addColorStop(0, pal.light); gr.addColorStop(1, '#ffffff');
        g.fillStyle = gr; g.fill();
        g.strokeStyle = rgba(pal.dark, 0.8); g.lineWidth = 2; g.stroke();
      }
    }

    // crown
    if (f.crown) {
      const cw = 34, ch = 20;
      g.save(); g.translate(A.headX - 2, A.topY + 7); g.rotate(-0.12);
      g.beginPath();
      g.moveTo(-cw / 2, 4); g.lineTo(-cw / 2, -ch * 0.45); g.lineTo(-cw / 4, -ch * 0.1);
      g.lineTo(0, -ch); g.lineTo(cw / 4, -ch * 0.1); g.lineTo(cw / 2, -ch * 0.45); g.lineTo(cw / 2, 4);
      g.closePath();
      const gr = g.createLinearGradient(0, -ch, 0, 4);
      gr.addColorStop(0, '#ffe9a8'); gr.addColorStop(0.5, '#ffd166'); gr.addColorStop(1, '#b8862a');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = '#6b4a12'; g.lineWidth = 2; g.stroke();
      for (const gx of [-cw * 0.28, 0, cw * 0.28]) {
        g.beginPath(); g.arc(gx, -2, 3, 0, TAU); g.fillStyle = pal.accent; g.fill();
      }
      g.restore();
    }

    // angler lure
    if (f.lure) {
      const bx = A.headX - 8, by = A.topY + 12;
      const tx = A.snoutX + 26, ty = A.topY - 6;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 22, ty - 24, tx, ty);
      g.strokeStyle = rgba(pal.mid, 0.95); g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke();
      g.strokeStyle = rgba(pal.light, 0.6); g.lineWidth = 1.2; g.stroke();
      const gl = g.createRadialGradient(tx, ty, 1, tx, ty, 22);
      gl.addColorStop(0, 'rgba(255,255,255,0.95)');
      gl.addColorStop(0.3, rgba(pal.accent, 0.9));
      gl.addColorStop(1, rgba(pal.accent, 0));
      g.fillStyle = gl; g.beginPath(); g.arc(tx, ty, 22, 0, TAU); g.fill();
      g.beginPath(); g.arc(tx, ty, 6.5, 0, TAU); g.fillStyle = pal.light; g.fill();
      g.strokeStyle = rgba(pal.dark, 0.4); g.lineWidth = 1.2; g.stroke();
    }

    // barbels
    if (f.barbels) {
      g.strokeStyle = rgba(pal.light, 0.92); g.lineWidth = 2.4; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(A.mouthX - 2, A.mouthY + 2);
        g.quadraticCurveTo(A.snoutX + 8, A.mouthY + 14 + i * 5, A.snoutX + 4 + i * 6, A.mouthY + 28 + i * 6);
        g.stroke();
      }
    }

    // teeth
    if (f.teeth) {
      const n = 5, tw = 7;
      for (let i = 0; i < n; i++) {
        const tx0 = A.mouthX - 38 + i * 9;
        if (tx0 > A.snoutX - 6) break;
        g.beginPath();
        g.moveTo(tx0, A.mouthY - 7); g.lineTo(tx0 + tw, A.mouthY - 7); g.lineTo(tx0 + tw / 2, A.mouthY + 3);
        g.closePath();
        g.fillStyle = 'rgba(255,255,255,0.94)'; g.fill();
        g.strokeStyle = rgba(pal.dark, 0.45); g.lineWidth = 1; g.stroke();
      }
    }
  }

  /* --------- wings behind body (for non-ray shapes) --------- */
  function drawWingsBehind(g, sp, R, pal, f) {
    const sh = sp.shape;
    if (sh === 'ray' || sh === 'jelly' || sh === 'squid' || sh === 'comet') return;
    const cx = (sh === 'serpent' || sh === 'eel') ? 215 : 188;
    const cy = sh === 'serpent' ? 82 : 96;
    const k = (sh === 'serpent' || sh === 'eel') ? 0.8 : 1;
    for (const sign of [-1, 1]) {
      g.save();
      g.globalAlpha = 0.92;
      g.beginPath();
      g.moveTo(cx + 16 * k, cy + sign * 10 * k);
      g.bezierCurveTo(cx + 6 * k, cy + sign * 62 * k, cx - 54 * k, cy + sign * 98 * k, cx - 122 * k, cy + sign * 88 * k);
      g.bezierCurveTo(cx - 92 * k, cy + sign * 58 * k, cx - 66 * k, cy + sign * 26 * k, cx - 52 * k, cy + sign * 2 * k);
      g.closePath();
      const gr = g.createLinearGradient(cx, cy, cx - 120 * k, cy + sign * 88 * k);
      gr.addColorStop(0, rgba(pal.accent, 0.85));
      gr.addColorStop(0.55, rgba(pal.light, 0.65));
      gr.addColorStop(1, rgba(pal.mid, 0.35));
      g.fillStyle = gr; g.fill();
      g.strokeStyle = rgba(pal.accent, 0.8); g.lineWidth = 2.2; g.stroke();
      g.strokeStyle = rgba(pal.light, 0.5); g.lineWidth = 1.4;
      for (let i = 1; i <= 4; i++) {
        const t = i / 5;
        g.beginPath(); g.moveTo(cx + 12 * k, cy + sign * 12 * k);
        g.quadraticCurveTo(cx - 40 * k, cy + sign * (66 + i * 4) * k, cx - (116 - i * 10) * k, cy + sign * (84 - i * 6) * k);
        g.stroke();
      }
      g.restore();
    }
  }

  /* --------- the 9 body plans --------- */
  function paintFishLike(g, sp, R, pal, f, H, L) {
    const cx = 190, cy = 100;
    const topAt = function (x) {
      return cy - H * 0.44 * (1 - Math.pow(clamp((x - cx) / (L * 0.52), -1, 1), 2) * 0.6);
    };
    fanFin(g, pal, cx - L * 0.44, cy, H * 0.66, H * 0.62, 0, 0.97);

    if (f.spinyFin || f.spikes) {
      const n = f.spikes ? 5 : 8;
      for (let i = 0; i < n; i++) {
        const px = cx - L * 0.26 + L * 0.36 * (i / (n - 1)) + (f.spikes ? L * 0.04 : 0);
        const baseY = topAt(px) + 6;
        const hgt = f.spikes ? H * 0.34 : H * 0.2;
        g.beginPath(); g.moveTo(px - 9, baseY); g.lineTo(px - 2, baseY - hgt); g.lineTo(px + 9, baseY); g.closePath();
        g.fillStyle = rgba(i % 2 ? pal.accent : pal.mid, 0.95); g.fill();
        g.strokeStyle = rgba(pal.dark, 0.55); g.lineWidth = 1.8; g.stroke();
      }
    } else {
      dorsalSail(g, pal, cx - L * 0.04, topAt(cx - L * 0.04) + 8, L * 0.24, H * 0.3);
    }
    if (f.finCrest) dorsalSail(g, pal, cx - L * 0.02, topAt(cx - L * 0.02) + 10, L * 0.34, H * 0.44);

    bodyPath(g, cx, cy, L, H);
    const bg = g.createLinearGradient(0, cy - H * 0.5, 0, cy + H * 0.5);
    bg.addColorStop(0, pal.dark);
    bg.addColorStop(0.42, pal.mid);
    bg.addColorStop(0.78, mix(pal.mid, pal.light, 0.6));
    bg.addColorStop(1, pal.light);
    g.fillStyle = bg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 2.6; g.stroke();

    g.save(); bodyPath(g, cx, cy, L, H); g.clip();
    paintPatterns(g, sp, R, pal, f, cx - L * 0.5, cy - H * 0.55, cx + L * 0.5, cy + H * 0.55);
    paintSheen(g, R, pal, f, cx - L * 0.5, cy - H * 0.55, cx + L * 0.5, cy + H * 0.55);
    g.restore();

    pectoralFin(g, pal, cx + L * 0.08, cy + H * 0.2, H * 0.36, 0.55);
    if (sp.shape === 'fish') pectoralFin(g, pal, cx - L * 0.12, cy + H * 0.34, H * 0.24, 1.15);

    const eyeR = clamp(H * 0.075, 5, 11);
    const eyeX = cx + L * 0.29, eyeY = cy - H * 0.06;
    paintEye(g, eyeX, eyeY, eyeR, pal);
    if (sp.tier >= 3 || f.teeth) {
      g.beginPath(); g.moveTo(eyeX - eyeR * 1.2, eyeY - eyeR * 1.3); g.lineTo(eyeX + eyeR * 1.05, eyeY - eyeR * 0.55);
      g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 2.4; g.lineCap = 'round'; g.stroke();
    }
    g.beginPath(); g.moveTo(cx + L * 0.30, cy + H * 0.14);
    g.quadraticCurveTo(cx + L * 0.40, cy + H * 0.22, cx + L * 0.47, cy + H * 0.06);
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.4; g.lineCap = 'round'; g.stroke();

    paintExtras(g, sp, R, pal, f, {
      headX: cx + L * 0.29, headY: eyeY, cx: cx, cy: cy,
      topY: cy - H * 0.44, bottomY: cy + H * 0.42,
      snoutX: cx + L * 0.48, mouthX: cx + L * 0.44, mouthY: cy + H * 0.08,
      L: L, H: H, shape: sp.shape, topAt: topAt, tailX: cx - L * 0.46, tailY: cy
    });
  }

  function paintWhale(g, sp, R, pal, f) {
    const cx = 186, cy = 100, L = 248, H = 126;
    const topAt = function (x) {
      return cy - H * 0.42 * (1 - Math.pow(clamp((x - cx) / (L * 0.52), -1, 1), 2) * 0.5);
    };
    fanFin(g, pal, cx - L * 0.44, cy, 82, 68, 0, 0.97);
    if (f.spinyFin || f.spikes) {
      for (let i = 0; i < 6; i++) {
        const px = cx - L * 0.22 + i * L * 0.07;
        const by = topAt(px) + 8, hgt = 18;
        g.beginPath(); g.moveTo(px - 9, by); g.lineTo(px - 2, by - hgt); g.lineTo(px + 9, by); g.closePath();
        g.fillStyle = rgba(pal.accent, 0.9); g.fill(); g.strokeStyle = rgba(pal.dark, 0.5); g.lineWidth = 1.8; g.stroke();
      }
    } else {
      dorsalSail(g, pal, cx - L * 0.14, topAt(cx - L * 0.14) + 10, L * 0.2, H * 0.2);
    }

    bodyPath(g, cx, cy, L, H);
    const bg = g.createLinearGradient(0, cy - H * 0.5, 0, cy + H * 0.5);
    bg.addColorStop(0, pal.dark);
    bg.addColorStop(0.42, pal.mid);
    bg.addColorStop(0.78, mix(pal.mid, pal.light, 0.6));
    bg.addColorStop(1, pal.light);
    g.fillStyle = bg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 2.8; g.stroke();

    g.save(); bodyPath(g, cx, cy, L, H); g.clip();
    paintPatterns(g, sp, R, pal, f, cx - L * 0.5, cy - H * 0.55, cx + L * 0.5, cy + H * 0.55);
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(cx + L * 0.42 - i * 4, cy + H * 0.08 + i * 9);
      g.quadraticCurveTo(cx + L * 0.05, cy + H * 0.26 + i * 8, cx - L * 0.24, cy + H * 0.34 + i * 4);
      g.strokeStyle = rgba(pal.dark, 0.25); g.lineWidth = 2.2; g.stroke();
    }
    paintSheen(g, R, pal, f, cx - L * 0.5, cy - H * 0.55, cx + L * 0.5, cy + H * 0.55);
    g.restore();

    pectoralFin(g, pal, cx + L * 0.06, cy + H * 0.22, H * 0.34, 0.78);

    const eyeX = cx + L * 0.29, eyeY = cy - H * 0.08;
    paintEye(g, eyeX, eyeY, 7, pal);
    g.beginPath(); g.moveTo(cx + L * 0.30, cy + H * 0.12);
    g.quadraticCurveTo(cx + L * 0.40, cy + H * 0.26, cx + L * 0.49, cy + H * 0.08);
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 3; g.lineCap = 'round'; g.stroke();

    paintExtras(g, sp, R, pal, f, {
      headX: cx + L * 0.29, headY: eyeY, cx: cx, cy: cy,
      topY: cy - H * 0.42, bottomY: cy + H * 0.4,
      snoutX: cx + L * 0.48, mouthX: cx + L * 0.44, mouthY: cy + H * 0.1,
      L: L, H: H, shape: 'whale', topAt: topAt, tailX: cx - L * 0.46, tailY: cy
    });
  }

  function paintWavy(g, sp, R, pal, f, serpent) {
    const thick = serpent ? 38 : 24;
    const segs = serpent
      ? [[[52, 150], [112, 186], [160, 44], [222, 98]], [[222, 98], [252, 128], [276, 78], [302, 82]]]
      : [[[46, 132], [104, 162], [150, 46], [214, 96]], [[214, 96], [246, 120], [268, 84], [294, 82]]];
    let pts = [];
    segs.forEach(function (s, si) {
      const sub = sampleBezier(s[0], s[1], s[2], s[3], 13);
      pts = pts.concat(si === 0 ? sub : sub.slice(1));
    });
    const N = pts.length;
    const tang = function (i) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len, nx: -dy / len, ny: dx / len };
    };
    const t0 = tang(0);
    const backAng = Math.atan2(-t0.y, -t0.x);
    fanFin(g, pal, pts[0].x + t0.x * thick * 0.2, pts[0].y + t0.y * thick * 0.2,
      thick * 1.55, thick * 0.95, backAng - Math.PI, 0.95);

    if (f.spinyFin || f.spikes || f.finCrest) {
      const nBack = serpent ? 9 : 8;
      for (let k = 0; k < nBack; k++) {
        const i = Math.round(3 + (N - 9) * k / (nBack - 1));
        const t = tang(i), p = pts[i];
        const ux = -t.nx, uy = -t.ny;
        const hgt = f.spikes ? thick * 0.42 : (f.finCrest ? thick * 0.55 : thick * 0.34);
        g.beginPath();
        g.moveTo(p.x - t.x * 8 - ux * thick * 0.3, p.y - t.y * 8 - uy * thick * 0.3);
        g.lineTo(p.x + ux * (thick * 0.5 + hgt) - t.x * 6, p.y + uy * (thick * 0.5 + hgt) - t.y * 6);
        g.lineTo(p.x + t.x * 8 - ux * thick * 0.3, p.y + t.y * 8 - uy * thick * 0.3);
        g.closePath();
        g.fillStyle = rgba(k % 2 ? pal.accent : pal.mid, 0.92); g.fill();
        g.strokeStyle = rgba(pal.dark, 0.5); g.lineWidth = 1.6; g.stroke();
      }
    }

    const drawPath = function () {
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < N; i++) g.lineTo(pts[i].x, pts[i].y);
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    drawPath(); g.strokeStyle = rgba(pal.dark, 0.92); g.lineWidth = thick + 6; g.stroke();
    const grd = g.createLinearGradient(0, 30, 0, 180);
    grd.addColorStop(0, pal.dark);
    grd.addColorStop(0.42, pal.mid);
    grd.addColorStop(0.8, mix(pal.mid, pal.light, 0.55));
    grd.addColorStop(1, pal.light);
    drawPath(); g.strokeStyle = grd; g.lineWidth = thick; g.stroke();
    g.save(); g.translate(0, -thick * 0.16);
    drawPath(); g.strokeStyle = rgba(pal.light, 0.3); g.lineWidth = thick * 0.28; g.stroke();
    g.restore();

    for (let i = 2; i < N - 3; i++) {
      const t = tang(i), p = pts[i], ux = -t.nx, uy = -t.ny;
      if (f.scales && i % 2 === 0) {
        const s = thick * 0.34;
        for (const o of [-0.24, 0.22]) {
          g.beginPath(); g.arc(p.x + ux * thick * o, p.y + uy * thick * o, s, 0, TAU);
          g.strokeStyle = i % 4 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.17)';
          g.lineWidth = 1.3; g.stroke();
        }
      }
      if (f.stripes && i % 3 === 0) {
        g.beginPath();
        g.moveTo(p.x + ux * thick * 0.42, p.y + uy * thick * 0.42);
        g.lineTo(p.x - ux * thick * 0.42, p.y - uy * thick * 0.42);
        g.strokeStyle = rgba(pal.accent, 0.4); g.lineWidth = 6; g.lineCap = 'butt'; g.stroke(); g.lineCap = 'round';
      }
      if (f.spots && R() < 0.42) {
        const o = (R() - 0.5) * thick * 0.6;
        g.beginPath(); g.arc(p.x + t.nx * o, p.y + t.ny * o, 2 + R() * 3.5, 0, TAU);
        g.fillStyle = rgba(pal.accent, 0.5); g.fill();
      }
      if (f.runes && i % 4 === 1) {
        g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(t.y, t.x) + Math.PI / 2);
        g.strokeStyle = rgba(pal.accent, 0.85); g.lineWidth = 1.8; g.lineCap = 'round';
        g.shadowColor = pal.accent; g.shadowBlur = 6;
        const sz = thick * 0.22;
        g.beginPath(); g.moveTo(-sz, -sz * 0.4); g.lineTo(0, sz * 0.5); g.lineTo(sz, -sz * 0.4);
        g.moveTo(0, -sz * 0.2); g.lineTo(0, sz * 0.2); g.stroke();
        g.restore(); g.shadowBlur = 0;
      }
      if (f.stars && i % 2 === 0) {
        const o = (R() - 0.5) * thick * 0.5;
        g.beginPath(); g.arc(p.x + t.nx * o, p.y + t.ny * o, 1.2 + R() * 1.8, 0, TAU);
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
      }
    }
    if (f.magma) {
      drawPath(); g.strokeStyle = rgba('#ff9a3c', 0.72); g.lineWidth = thick * 0.16;
      g.shadowColor = '#ff7a2a'; g.shadowBlur = 10; g.stroke(); g.shadowBlur = 0;
    }
    if (f.ghost) {
      drawPath(); g.strokeStyle = rgba(pal.light, 0.2); g.lineWidth = thick * 0.84; g.stroke();
    }
    if (f.moss) {
      for (let i = 4; i < N - 4; i += 2) {
        const t = tang(i), p = pts[i];
        const sx = p.x - t.nx * thick * 0.4, sy = p.y - t.ny * thick * 0.4;
        const len = 12 + R() * 20;
        g.beginPath(); g.moveTo(sx, sy);
        g.quadraticCurveTo(sx + (R() - 0.5) * 8, sy + len * 0.5, sx + (R() - 0.5) * 10, sy + len);
        g.strokeStyle = i % 4 === 0 ? 'rgba(111,174,74,0.9)' : 'rgba(63,122,58,0.9)';
        g.lineWidth = 3 + R() * 2; g.lineCap = 'round'; g.stroke();
      }
    }
    if (f.icicles) {
      for (let i = 5; i < N - 4; i += 3) {
        const t = tang(i), p = pts[i];
        const sx = p.x + t.nx * thick * 0.4, sy = p.y + t.ny * thick * 0.4;
        const len = 9 + R() * 16;
        g.beginPath(); g.moveTo(sx - 4, sy); g.lineTo(sx + 4, sy); g.lineTo(sx + (R() - 0.5) * 4, sy + len); g.closePath();
        g.fillStyle = 'rgba(217,251,255,0.9)'; g.fill();
        g.strokeStyle = 'rgba(127,208,232,0.7)'; g.lineWidth = 1; g.stroke();
      }
    }

    const Hd = pts[N - 1], th = tang(N - 1);
    const ang = Math.atan2(th.y, th.x);
    g.save(); g.translate(Hd.x, Hd.y); g.rotate(ang);
    g.beginPath(); g.ellipse(0, 0, thick * 0.8, thick * 0.66, 0, 0, TAU);
    const hg = g.createLinearGradient(0, -thick * 0.66, 0, thick * 0.66);
    hg.addColorStop(0, pal.dark); hg.addColorStop(0.45, pal.mid); hg.addColorStop(1, pal.light);
    g.fillStyle = hg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 2.5; g.stroke();
    g.beginPath(); g.moveTo(thick * 0.25, thick * 0.2);
    g.quadraticCurveTo(thick * 0.6, thick * 0.16, thick * 0.78, thick * 0.02);
    g.strokeStyle = rgba(pal.dark, 0.8); g.lineWidth = 2.2; g.stroke();
    g.restore();

    const ex = Hd.x - th.x * thick * 0.24 + th.y * thick * 0.16;
    const ey = Hd.y - th.y * thick * 0.24 - th.x * thick * 0.16;
    paintEye(g, ex, ey, clamp(thick * 0.2, 4.5, 9), pal);

    const A = {
      headX: Hd.x - th.x * thick * 0.15, headY: Hd.y - th.y * thick * 0.15,
      cx: Hd.x - 70, cy: Hd.y, topY: Hd.y - thick * 0.62, bottomY: Hd.y + thick * 0.62,
      snoutX: Hd.x + th.x * thick * 0.75, mouthX: Hd.x + th.x * thick * 0.35, mouthY: Hd.y + thick * 0.2,
      L: 130, H: thick * 1.3, shape: sp.shape, skipMoss: true,
      tailX: pts[0].x, tailY: pts[0].y,
      topAt: function (x) { return A.topY + Math.abs(x - A.headX) * 0.04; }
    };
    paintExtras(g, sp, R, pal, f, A);
  }

  function paintRay(g, sp, R, pal, f) {
    const cx = 178, cy = 100;
    for (const sign of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + 44, cy + sign * 8);
      g.bezierCurveTo(cx + 22, cy + sign * 58, cx - 36, cy + sign * 86, cx - 100, cy + sign * 76);
      g.bezierCurveTo(cx - 72, cy + sign * 52, cx - 58, cy + sign * 24, cx - 56, cy + sign * 2);
      g.closePath();
      const gr = g.createLinearGradient(cx + 30, cy, cx - 100, cy + sign * 80);
      gr.addColorStop(0, pal.mid); gr.addColorStop(0.6, mix(pal.mid, pal.light, 0.45)); gr.addColorStop(1, pal.accent);
      g.fillStyle = gr; g.fill();
      g.save(); g.clip();
      paintPatterns(g, sp, R, pal, f, cx - 104, cy - 88, cx + 46, cy + 88);
      paintSheen(g, R, pal, f, cx - 104, cy - 88, cx + 46, cy + 88);
      g.restore();
      g.strokeStyle = rgba(pal.dark, 0.75); g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(cx + 44, cy + sign * 8);
      g.bezierCurveTo(cx + 22, cy + sign * 58, cx - 36, cy + sign * 86, cx - 100, cy + sign * 76);
      g.bezierCurveTo(cx - 72, cy + sign * 52, cx - 58, cy + sign * 24, cx - 56, cy + sign * 2);
      g.stroke();
    }
    g.beginPath(); g.moveTo(cx - 48, cy); g.quadraticCurveTo(cx - 96, cy + 10, cx - 146, cy + 22);
    g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 6; g.lineCap = 'round'; g.stroke();
    g.strokeStyle = rgba(pal.accent, 0.95); g.lineWidth = 3.5; g.stroke();

    g.beginPath(); g.ellipse(cx + 12, cy, 68, 30, 0, 0, TAU);
    const bg = g.createLinearGradient(0, cy - 30, 0, cy + 30);
    bg.addColorStop(0, pal.dark); bg.addColorStop(0.45, pal.mid); bg.addColorStop(1, pal.light);
    g.fillStyle = bg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.4; g.stroke();
    g.save(); g.beginPath(); g.ellipse(cx + 12, cy, 68, 30, 0, 0, TAU); g.clip();
    paintSheen(g, R, pal, f, cx - 56, cy - 30, cx + 80, cy + 30);
    g.restore();

    g.beginPath(); g.ellipse(cx + 70, cy, 24, 20, 0, 0, TAU);
    const hg = g.createRadialGradient(cx + 76, cy - 6, 2, cx + 70, cy, 26);
    hg.addColorStop(0, mix(pal.mid, pal.light, 0.7)); hg.addColorStop(1, pal.mid);
    g.fillStyle = hg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.8); g.lineWidth = 2.2; g.stroke();
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(cx + 84, cy + s * 10); g.lineTo(cx + 102, cy + s * 14); g.lineTo(cx + 90, cy + s * 4); g.closePath();
      g.fillStyle = rgba(pal.mid, 0.95); g.fill(); g.strokeStyle = rgba(pal.dark, 0.6); g.lineWidth = 1.5; g.stroke();
    }
    paintEye(g, cx + 72, cy - 10, 6, pal);
    paintEye(g, cx + 72, cy + 10, 6, pal);

    paintExtras(g, sp, R, pal, f, {
      headX: cx + 62, headY: cy, cx: cx + 10, cy: cy,
      topY: cy - 30, bottomY: cy + 30,
      snoutX: cx + 92, mouthX: cx + 84, mouthY: cy + 6,
      L: 140, H: 64, shape: 'ray', skipMoss: true,
      topAt: function (x) { return cy - 28 + Math.abs(x - cx - 10) * 0.25; },
      tailX: cx - 140, tailY: cy + 20
    });
  }

  function paintJelly(g, sp, R, pal, f) {
    for (let i = 0; i < 8; i++) {
      const x0 = 124 + i * 16, y0 = 100;
      const len = 58 + R() * 30;
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 - 8, y0 + len * 0.35, x0 + 10, y0 + len * 0.65, x0 + (i - 3.5) * 3, y0 + len);
      g.strokeStyle = rgba(i % 2 ? pal.accent : pal.light, 0.8);
      g.lineWidth = 3.4 + R() * 3; g.lineCap = 'round';
      if (f.glow) { g.shadowColor = pal.accent; g.shadowBlur = 8; }
      g.stroke(); g.shadowBlur = 0;
      if (f.glow) {
        const gl = g.createRadialGradient(x0 + (i - 3.5) * 3, y0 + len, 0, x0 + (i - 3.5) * 3, y0 + len, 16);
        gl.addColorStop(0, 'rgba(255,255,255,0.9)'); gl.addColorStop(0.35, rgba(pal.accent, 0.7)); gl.addColorStop(1, rgba(pal.accent, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(x0 + (i - 3.5) * 3, y0 + len, 16, 0, TAU); g.fill();
      }
    }
    g.beginPath();
    g.moveTo(100, 105);
    g.bezierCurveTo(100, 40, 130, 26, 180, 26);
    g.bezierCurveTo(230, 26, 260, 40, 260, 105);
    g.quadraticCurveTo(240, 92, 220, 105);
    g.quadraticCurveTo(200, 92, 180, 105);
    g.quadraticCurveTo(160, 92, 140, 105);
    g.quadraticCurveTo(120, 92, 100, 105);
    g.closePath();
    const bg = g.createLinearGradient(0, 26, 0, 106);
    bg.addColorStop(0, mix(pal.mid, pal.light, 0.55));
    bg.addColorStop(0.6, pal.mid);
    bg.addColorStop(1, pal.dark);
    g.fillStyle = bg; g.fill();
    g.save(); g.clip();
    paintPatterns(g, sp, R, pal, f, 96, 22, 264, 110);
    paintSheen(g, R, pal, f, 96, 22, 264, 110);
    const ig = g.createRadialGradient(180, 62, 4, 180, 66, 54);
    ig.addColorStop(0, rgba(pal.light, 0.5)); ig.addColorStop(1, rgba(pal.light, 0));
    g.fillStyle = ig; g.beginPath(); g.ellipse(180, 66, 54, 36, 0, 0, TAU); g.fill();
    g.strokeStyle = rgba(pal.dark, 0.22); g.lineWidth = 2;
    for (const rx of [152, 180, 208]) {
      g.beginPath(); g.moveTo(180 + (rx - 180) * 0.2, 32); g.quadraticCurveTo(rx, 62, rx - (rx - 180) * 0.1, 98); g.stroke();
    }
    g.restore();
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(100, 105);
    g.bezierCurveTo(100, 40, 130, 26, 180, 26);
    g.bezierCurveTo(230, 26, 260, 40, 260, 105);
    g.stroke();
    g.strokeStyle = rgba(pal.light, 0.55); g.lineWidth = 3;
    g.beginPath(); g.moveTo(112, 98); g.bezierCurveTo(112, 46, 138, 34, 178, 33); g.stroke();

    paintEye(g, 160, 80, 9, pal);
    paintEye(g, 200, 80, 9, pal);
    g.beginPath(); g.arc(180, 96, 9, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.4; g.lineCap = 'round'; g.stroke();

    paintExtras(g, sp, R, pal, f, {
      headX: 180, headY: 80, cx: 180, cy: 70, topY: 24, bottomY: 106,
      snoutX: 232, mouthX: 206, mouthY: 98, L: 150, H: 80, shape: 'jelly', skipMoss: true,
      topAt: function (x) { return 26 + Math.abs(x - 180) * 0.35; },
      tailX: 70, tailY: 70
    });
  }

  function paintSquid(g, sp, R, pal, f) {
    const tx0 = 128;
    for (let i = 0; i < 6; i++) {
      const y0 = 84 + i * 6.4;
      const len = 74 + R() * 24;
      g.beginPath(); g.moveTo(tx0, y0);
      g.bezierCurveTo(tx0 - 26, y0 - 12 + R() * 20, tx0 - 52, y0 + 14 - R() * 22, tx0 - len, y0 - 6 + (i - 2.5) * 5);
      g.strokeStyle = rgba(i % 2 ? pal.accent : pal.light, 0.82);
      g.lineWidth = 7 - i * 0.5; g.lineCap = 'round';
      if (f.glow) { g.shadowColor = pal.accent; g.shadowBlur = 8; }
      g.stroke(); g.shadowBlur = 0;
    }
    for (const yy of [70, 132]) {
      g.beginPath(); g.moveTo(tx0, yy); g.bezierCurveTo(tx0 - 40, yy - 14, tx0 - 70, yy + 16, tx0 - 108, yy - 4);
      g.strokeStyle = rgba(pal.mid, 0.7); g.lineWidth = 3.5; g.lineCap = 'round'; g.stroke();
    }
    g.beginPath();
    g.moveTo(124, 100);
    g.bezierCurveTo(140, 58, 220, 42, 282, 80);
    g.bezierCurveTo(300, 92, 300, 108, 282, 120);
    g.bezierCurveTo(220, 158, 140, 142, 124, 100);
    g.closePath();
    const bg = g.createLinearGradient(0, 42, 0, 158);
    bg.addColorStop(0, pal.dark); bg.addColorStop(0.45, pal.mid);
    bg.addColorStop(0.8, mix(pal.mid, pal.light, 0.55)); bg.addColorStop(1, pal.light);
    g.fillStyle = bg; g.fill();
    g.save(); g.clip();
    paintPatterns(g, sp, R, pal, f, 118, 40, 310, 162);
    paintSheen(g, R, pal, f, 118, 40, 310, 162);
    g.restore();
    g.strokeStyle = rgba(pal.dark, 0.88); g.lineWidth = 2.8;
    g.beginPath();
    g.moveTo(124, 100);
    g.bezierCurveTo(140, 58, 220, 42, 282, 80);
    g.bezierCurveTo(300, 92, 300, 108, 282, 120);
    g.bezierCurveTo(220, 158, 140, 142, 124, 100);
    g.closePath(); g.stroke();

    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(276, 100 + s * 16); g.quadraticCurveTo(310, 100 + s * 44, 332, 100 + s * 52);
      g.quadraticCurveTo(310, 100 + s * 26, 296, 100 + s * 10); g.closePath();
      g.fillStyle = rgba(pal.accent, 0.85); g.fill();
      g.strokeStyle = rgba(pal.dark, 0.5); g.lineWidth = 1.8; g.stroke();
    }

    g.beginPath(); g.ellipse(140, 100, 34, 34, 0, 0, TAU);
    const hg = g.createLinearGradient(0, 66, 0, 134);
    hg.addColorStop(0, pal.dark); hg.addColorStop(0.5, pal.mid); hg.addColorStop(1, pal.light);
    g.fillStyle = hg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.88); g.lineWidth = 2.5; g.stroke();
    paintEye(g, 128, 86, 11, pal);
    paintEye(g, 128, 114, 11, pal);
    g.beginPath(); g.moveTo(114, 96); g.lineTo(104, 100); g.lineTo(114, 104); g.closePath();
    g.fillStyle = rgba(pal.dark, 0.9); g.fill();

    paintExtras(g, sp, R, pal, f, {
      headX: 140, headY: 100, cx: 200, cy: 100, topY: 64, bottomY: 136,
      snoutX: 104, mouthX: 108, mouthY: 104, L: 150, H: 70, shape: 'squid', skipMoss: true,
      topAt: function (x) { return 64 + Math.abs(x - 200) * 0.16; },
      tailX: 332, tailY: 100
    });
  }

  function paintComet(g, sp, R, pal, f) {
    const cx = 248, cy = 100, R0 = 42;
    for (let i = 0; i < 7; i++) {
      const yy = cy - 24 + i * 8;
      const len = 86 + R() * 62;
      g.beginPath();
      g.moveTo(cx - 18, yy);
      g.quadraticCurveTo(cx - 60, yy + (R() - 0.5) * 14, cx - len, yy + (i - 3) * 9 + (R() - 0.5) * 10);
      const col = i % 2 ? pal.accent : pal.light;
      g.strokeStyle = rgba(col, 0.45);
      g.lineWidth = 10 - Math.abs(i - 3) * 1.7; g.lineCap = 'round';
      g.shadowColor = pal.accent; g.shadowBlur = 14; g.stroke();
    }
    g.shadowBlur = 0;
    const halo = g.createRadialGradient(cx - 6, cy - 8, 4, cx, cy, R0 + 34);
    halo.addColorStop(0, rgba(pal.light, 0.6));
    halo.addColorStop(0.45, rgba(pal.accent, 0.35));
    halo.addColorStop(1, rgba(pal.accent, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R0 + 34, 0, TAU); g.fill();

    g.beginPath(); g.arc(cx, cy, R0, 0, TAU);
    const cg = g.createRadialGradient(cx + 10, cy - 12, 3, cx, cy, R0);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.35, pal.light); cg.addColorStop(0.75, pal.mid); cg.addColorStop(1, pal.dark);
    g.fillStyle = cg; g.fill();
    g.save(); g.clip();
    paintPatterns(g, sp, R, pal, f, cx - R0, cy - R0, cx + R0, cy + R0);
    paintSheen(g, R, pal, f, cx - R0, cy - R0, cx + R0, cy + R0);
    g.restore();
    g.strokeStyle = rgba(pal.accent, 0.85); g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, cy, R0, 0, TAU); g.stroke();

    // little face
    for (const ex of [cx + 10, cx + 24]) {
      g.beginPath(); g.arc(ex, cy - 4, 3.6, 0, TAU); g.fillStyle = '#0a0e16'; g.fill();
      g.beginPath(); g.arc(ex - 1.2, cy - 5.2, 1.2, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
    }
    g.beginPath(); g.arc(cx + 17, cy + 8, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2; g.lineCap = 'round'; g.stroke();

    paintExtras(g, sp, R, pal, f, {
      headX: cx - 2, headY: cy - 4, cx: cx - 10, cy: cy, topY: cy - R0, bottomY: cy + R0,
      snoutX: cx + R0, mouthX: cx + 22, mouthY: cy + 12, L: 100, H: 80, shape: 'comet', skipMoss: true,
      topAt: function (x) { return cy - R0 * 0.72 + Math.abs(x - cx) * 0.35; },
      tailX: cx - R0 - 4, tailY: cy
    });
  }

  function paintCrab(g, sp, R, pal, f) {
    const cx = 180, cy = 106;
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs (3 per side, mirrored around cx)
    for (const side of [-1, 1]) {
      const hips = [[-48, -8], [-56, 8], [-46, 22]];
      for (let i = 0; i < 3; i++) {
        g.save();
        g.translate(cx, cy); g.scale(side, 1); g.translate(-cx, -cy);
        const hx = cx - hips[i][0], hy = cy + hips[i][1];
        const kx = cx + 86 + i * 4, ky = cy + hips[i][1] - 22 + i * 22;
        const fx = cx + 116 - i * 8, fy = cy + hips[i][1] + 34 + i * 2;
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, fy);
        g.strokeStyle = rgba(pal.dark, 0.95); g.lineWidth = 12; g.stroke();
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, fy);
        g.strokeStyle = mix(pal.mid, pal.dark, 0.25); g.lineWidth = 7; g.stroke();
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky);
        g.strokeStyle = rgba(pal.light, 0.5); g.lineWidth = 2.2; g.stroke();
        g.restore();
      }
    }
    // claws: arms + pincers (mirrored)
    for (const side of [-1, 1]) {
      g.save();
      g.translate(cx, cy); g.scale(side, 1); g.translate(-cx, -cy);
      const sx0 = cx + 54, sy0 = cy - 22, wx = cx + 104, wy = cy - 54;
      g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(cx + 86, cy - 22, wx, wy);
      g.strokeStyle = rgba(pal.dark, 0.95); g.lineWidth = 19; g.stroke();
      g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(cx + 86, cy - 22, wx, wy);
      g.strokeStyle = mix(pal.mid, pal.light, 0.22); g.lineWidth = 12; g.stroke();
      g.beginPath(); g.moveTo(sx0, sy0); g.quadraticCurveTo(cx + 86, cy - 24, wx, wy);
      g.strokeStyle = rgba(pal.light, 0.5); g.lineWidth = 2.5; g.stroke();
      const px = cx + 124, py = cy - 66;
      // upper jaw
      g.beginPath(); g.moveTo(px - 4, py - 16);
      g.quadraticCurveTo(px + 30, py - 34, px + 52, py - 34);
      g.quadraticCurveTo(px + 30, py - 16, px + 2, py - 2);
      g.closePath();
      const jg1 = g.createLinearGradient(px, py - 34, px + 50, py);
      jg1.addColorStop(0, mix(pal.mid, pal.light, 0.6)); jg1.addColorStop(1, pal.mid);
      g.fillStyle = jg1; g.fill(); g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.4; g.stroke();
      // lower jaw
      g.beginPath(); g.moveTo(px + 2, py + 2);
      g.quadraticCurveTo(px + 34, py + 12, px + 60, py + 16);
      g.quadraticCurveTo(px + 34, py + 22, px + 6, py + 16);
      g.closePath();
      const jg2 = g.createLinearGradient(px, py, px + 60, py + 18);
      jg2.addColorStop(0, mix(pal.mid, pal.light, 0.5)); jg2.addColorStop(1, pal.mid);
      g.fillStyle = jg2; g.fill(); g.strokeStyle = rgba(pal.dark, 0.85); g.lineWidth = 2.4; g.stroke();
      // palm
      g.beginPath(); g.ellipse(px, py, 26, 22, 0.35, 0, TAU);
      const pg = g.createRadialGradient(px - 6, py - 6, 3, px, py, 28);
      pg.addColorStop(0, mix(pal.mid, pal.light, 0.6)); pg.addColorStop(1, pal.mid);
      g.fillStyle = pg; g.fill(); g.strokeStyle = rgba(pal.dark, 0.88); g.lineWidth = 2.6; g.stroke();
      g.restore();
    }
    // carapace
    g.beginPath(); g.ellipse(cx, cy, 82, 54, 0, 0, TAU);
    const bg = g.createLinearGradient(0, cy - 54, 0, cy + 54);
    bg.addColorStop(0, pal.dark); bg.addColorStop(0.42, pal.mid);
    bg.addColorStop(0.8, mix(pal.mid, pal.light, 0.55)); bg.addColorStop(1, pal.light);
    g.fillStyle = bg; g.fill();
    g.strokeStyle = rgba(pal.dark, 0.9); g.lineWidth = 2.8; g.stroke();
    const topAt = function (x) { return cy - 54 * Math.sqrt(Math.max(0, 1 - Math.pow((x - cx) / 82, 2))); };
    g.save(); g.beginPath(); g.ellipse(cx, cy, 82, 54, 0, 0, TAU); g.clip();
    paintPatterns(g, sp, R, pal, f, cx - 84, cy - 56, cx + 84, cy + 56);
    paintSheen(g, R, pal, f, cx - 84, cy - 56, cx + 84, cy + 56);
    g.restore();
    // dorsal spikes
    if (f.spikes) {
      for (let i = 0; i < 5; i++) {
        const px = cx - 48 + i * 24;
        const by = topAt(px) + 8;
        g.beginPath(); g.moveTo(px - 10, by); g.lineTo(px - 2, by - 18); g.lineTo(px + 10, by); g.closePath();
        g.fillStyle = rgba(i % 2 ? pal.accent : pal.mid, 0.95); g.fill();
        g.strokeStyle = rgba(pal.dark, 0.55); g.lineWidth = 1.8; g.stroke();
      }
    }
    // eye stalks
    for (const side of [-1, 1]) {
      const bx = cx + side * 22, by = cy - 48;
      const ex = cx + side * 32, ey = cy - 78;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(ex, ey);
      g.strokeStyle = rgba(pal.dark, 0.95); g.lineWidth = 11; g.stroke();
      g.beginPath(); g.moveTo(bx, by); g.lineTo(ex, ey);
      g.strokeStyle = mix(pal.mid, pal.light, 0.3); g.lineWidth = 6; g.stroke();
      paintEye(g, ex, ey, 10, pal);
    }
    // mouth
    g.beginPath(); g.arc(cx, cy + 22, 16, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokeStyle = rgba(pal.dark, 0.8); g.lineWidth = 2.6; g.stroke();
    paintExtras(g, sp, R, pal, f, {
      headX: cx, headY: cy - 66, cx: cx, cy: cy, topY: cy - 54, bottomY: cy + 54,
      snoutX: cx + 82, mouthX: cx + 34, mouthY: cy + 20, L: 164, H: 108, shape: 'crab',
      topAt: topAt, tailX: cx - 60, tailY: cy + 40
    });
  }

  function makeFishCanvas(sp) {
    const c = makeCanvas(360, 200);
    const g = c.getContext('2d');
    const R = mulberry32(hashStr(sp.id));
    const pal = { dark: sp.pal[0], mid: sp.pal[1], light: sp.pal[2], accent: sp.pal[3] };
    const f = {};
    sp.feats.forEach(function (k) { f[k] = true; });

    if (f.glow || f.stars || f.ghost || f.runes || sp.tier >= 3) {
      const gr = g.createRadialGradient(185, 100, 8, 185, 100, 168);
      gr.addColorStop(0, rgba(pal.accent, 0.3));
      gr.addColorStop(0.5, rgba(pal.mid, 0.14));
      gr.addColorStop(1, rgba(pal.mid, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 360, 200);
    }
    if (f.wings) drawWingsBehind(g, sp, R, pal, f);

    switch (sp.shape) {
      case 'fish': paintFishLike(g, sp, R, pal, f, 92, 200); break;
      case 'longfish': paintFishLike(g, sp, R, pal, f, 60, 250); break;
      case 'whale': paintWhale(g, sp, R, pal, f); break;
      case 'eel': paintWavy(g, sp, R, pal, f, false); break;
      case 'serpent': paintWavy(g, sp, R, pal, f, true); break;
      case 'ray': paintRay(g, sp, R, pal, f); break;
      case 'jelly': paintJelly(g, sp, R, pal, f); break;
      case 'squid': paintSquid(g, sp, R, pal, f); break;
      case 'comet': paintComet(g, sp, R, pal, f); break;
      case 'crab': paintCrab(g, sp, R, pal, f); break;
      default: paintFishLike(g, sp, R, pal, f, 92, 200);
    }

    // sparkle overlay for top tiers
    if (sp.tier >= 3) {
      for (let i = 0; i < 10; i++) {
        const sx = 30 + R() * 300, sy = 24 + R() * 152, r = 1 + R() * 2;
        g.fillStyle = 'rgba(255,255,255,' + (0.4 + R() * 0.5) + ')';
        g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
      }
    }
    return c;
  }

  /* ==========================================================
     BACKGROUNDS (1280 x 720 painted scenes, one per realm)
     ========================================================== */
  function drawCloud(g, x, y, s, col, a) {
    g.fillStyle = rgba(col, a);
    for (const o of [[-1.6, 0.2, 0.9], [-0.7, -0.25, 1.1], [0.3, -0.4, 1.3], [1.3, -0.1, 1.0], [2.1, 0.25, 0.7], [0, 0.3, 1.1]]) {
      g.beginPath(); g.ellipse(x + o[0] * s, y + o[1] * s, s * o[2] * 1.7, s * o[2] * 0.72, 0, 0, TAU); g.fill();
    }
  }

  function drawGear(g, x, y, r, teeth, col, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    g.fillStyle = col;
    g.beginPath();
    const step = Math.PI * 2 / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const ri = r * 0.82, ro = r;
      g.lineTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      g.lineTo(Math.cos(a0 + step * 0.18) * ro, Math.sin(a0 + step * 0.18) * ro);
      g.lineTo(Math.cos(a0 + step * 0.32) * ro, Math.sin(a0 + step * 0.32) * ro);
      g.lineTo(Math.cos(a0 + step * 0.5) * ri, Math.sin(a0 + step * 0.5) * ri);
    }
    g.closePath(); g.fill();
    g.strokeStyle = col; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, r * 0.58, 0, TAU); g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.2, 0, TAU); g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + 0.4;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      g.lineTo(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
      g.stroke();
    }
    g.restore();
  }

  function farSilhouette(g, realm, R, P) {
    const m = realm.motif, far = P.far;
    g.save();
    if (m === 'pond') {
      g.fillStyle = rgba(far, 0.88);
      g.beginPath(); g.moveTo(0, HORIZON);
      g.quadraticCurveTo(160, 242, 350, 290); g.quadraticCurveTo(540, 246, 720, 286);
      g.quadraticCurveTo(930, 232, 1280, 288); g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      for (const tx of [78, 1142]) {
        g.fillStyle = rgba(P.near, 0.92);
        g.beginPath(); g.ellipse(tx, 252, 66, 46, 0, 0, TAU); g.fill();
        g.fillRect(tx - 5, 250, 10, 52);
        g.strokeStyle = rgba(P.near, 0.6); g.lineWidth = 2.4;
        for (let i = -4; i <= 4; i++) {
          g.beginPath(); g.moveTo(tx + i * 12, 244); g.quadraticCurveTo(tx + i * 15, 280, tx + i * 11, 312); g.stroke();
        }
      }
    } else if (m === 'coral') {
      g.fillStyle = rgba(far, 0.85);
      g.beginPath(); g.moveTo(0, HORIZON); g.lineTo(0, 258);
      g.quadraticCurveTo(120, 236, 230, 278); g.quadraticCurveTo(300, 292, 380, 296); g.lineTo(380, HORIZON); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(1280, HORIZON); g.lineTo(1280, 262);
      g.quadraticCurveTo(1160, 252, 1060, 284); g.quadraticCurveTo(1000, 296, 940, 300); g.lineTo(940, HORIZON); g.closePath(); g.fill();
      g.strokeStyle = rgba(P.near, 0.85); g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const x = 60 + i * 42;
        g.lineWidth = 7 - i * 0.5;
        g.beginPath(); g.moveTo(x, 300); g.quadraticCurveTo(x - 8, 268, x + 4, 246); g.stroke();
      }
    } else if (m === 'volcano') {
      g.fillStyle = rgba(far, 0.92);
      g.beginPath(); g.moveTo(620, HORIZON); g.lineTo(880, 120); g.lineTo(1040, HORIZON); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(960, HORIZON); g.lineTo(1120, 214); g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,110,40,0.8)'; g.lineWidth = 4; g.shadowColor = '#ff6a2a'; g.shadowBlur = 14;
      g.beginPath(); g.moveTo(880, 124); g.quadraticCurveTo(902, 190, 868, 300); g.stroke();
      g.beginPath(); g.moveTo(884, 132); g.quadraticCurveTo(930, 200, 960, 292); g.stroke(); g.shadowBlur = 0;
      drawCloud(g, 840, 82, 34, '#3a1210', 0.85); drawCloud(g, 920, 52, 28, '#4a1814', 0.8); drawCloud(g, 760, 54, 24, '#2a0c0c', 0.85);
    } else if (m === 'ice') {
      g.fillStyle = rgba(far, 0.9);
      g.beginPath(); g.moveTo(0, HORIZON); g.lineTo(70, 210); g.lineTo(150, 262); g.lineTo(250, 150); g.lineTo(360, 262);
      g.lineTo(470, 222); g.lineTo(600, 286); g.lineTo(760, 196); g.lineTo(880, 268); g.lineTo(1000, 170);
      g.lineTo(1110, 252); g.lineTo(1200, 206); g.lineTo(1280, 262); g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      g.fillStyle = 'rgba(230,250,255,0.35)';
      for (const pk of [[70, 210, 38], [250, 150, 46], [760, 196, 36], [1000, 170, 44], [1200, 206, 30]]) {
        g.beginPath(); g.moveTo(pk[0], pk[1]); g.lineTo(pk[0] + pk[2] * 0.55, pk[1] + pk[2] * 1.1); g.lineTo(pk[0] + pk[2] * 0.1, pk[1] + pk[2] * 0.8); g.lineTo(pk[0] - pk[2] * 0.3, pk[1] + pk[2] * 1.2); g.closePath(); g.fill();
      }
    } else if (m === 'fey') {
      g.fillStyle = rgba(far, 0.9);
      g.beginPath(); g.moveTo(0, HORIZON);
      for (let x = 0; x <= 1280; x += 80) {
        g.lineTo(x, 268 + Math.sin(x * 0.021) * 20 + (R() - 0.5) * 14);
      }
      g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      for (const t of [[150, 270, 96], [1020, 276, 80], [760, 286, 54]]) {
        g.strokeStyle = rgba(P.near, 0.9); g.lineWidth = 10;
        g.beginPath(); g.moveTo(t[0], 300); g.quadraticCurveTo(t[0] - 14, 230, t[0] + 8, 180); g.stroke();
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(t[0] + 4, 214); g.quadraticCurveTo(t[0] - 40, 186, t[0] - 38, 158); g.stroke();
        g.beginPath(); g.moveTo(t[0] - 2, 232); g.quadraticCurveTo(t[0] + 40, 200, t[0] + 46, 166); g.stroke();
        g.fillStyle = rgba(P.near, 0.9); g.beginPath(); g.ellipse(t[0] + 6, 176, 34, 22, 0, 0, TAU); g.fill();
      }
      g.fillStyle = rgba(P.near, 0.88);
      for (const mm of [[430, 286, 30], [560, 280, 22]]) {
        g.fillRect(mm[0] - 3, mm[1], 6, 30);
        g.beginPath(); g.ellipse(mm[0], mm[1], mm[2], mm[2] * 0.55, 0, Math.PI, TAU); g.fill();
      }
    } else if (m === 'sky') {
      drawCloud(g, 240, 286, 40, P.far, 0.85); drawCloud(g, 690, 292, 46, P.far, 0.8); drawCloud(g, 1080, 286, 38, P.far, 0.85);
      for (const isl of [[430, 170, 96], [900, 128, 70], [1180, 210, 54]]) {
        g.fillStyle = rgba(P.far, 0.95);
        g.beginPath(); g.ellipse(isl[0], isl[1], isl[2], isl[2] * 0.2, 0, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(isl[0] - isl[2] * 0.8, isl[1]); g.quadraticCurveTo(isl[0] - isl[2] * 0.2, isl[1] + isl[2] * 0.9, isl[0] + isl[2] * 0.1, isl[1] + isl[2] * 1.25);
        g.quadraticCurveTo(isl[0] + isl[2] * 0.4, isl[1] + isl[2] * 0.5, isl[0] + isl[2] * 0.8, isl[1]); g.closePath(); g.fill();
        g.fillStyle = rgba(P.glow, 0.5); g.beginPath(); g.ellipse(isl[0], isl[1] - 2, isl[2] * 0.9, isl[2] * 0.08, 0, 0, TAU); g.fill();
      }
    } else if (m === 'underworld') {
      g.fillStyle = rgba(far, 0.95);
      for (const px of [120, 260, 1010, 1150]) {
        g.fillRect(px - 16, 140, 32, 160);
        g.fillRect(px - 24, 130, 48, 14);
        g.fillRect(px - 22, 286, 44, 16);
      }
      g.beginPath(); g.moveTo(0, HORIZON); g.lineTo(0, 272);
      g.quadraticCurveTo(400, 244, 640, 276); g.quadraticCurveTo(900, 248, 1280, 278); g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      for (const st of [[360, 30], [410, 44], [450, 24], [840, 38], [880, 26]]) {
        g.beginPath(); g.moveTo(st[0], HORIZON); g.lineTo(st[0] + st[1] / 2, HORIZON - st[1] * 1.8); g.lineTo(st[0] + st[1], HORIZON); g.closePath(); g.fill();
      }
    } else if (m === 'space') {
      for (const a of [[160, 210, 26], [340, 150, 14], [1090, 232, 34], [1200, 130, 16], [760, 250, 18]]) {
        g.beginPath();
        for (let k = 0; k < 8; k++) {
          const an = k / 8 * TAU, rr = a[2] * (0.72 + ((k * 37) % 10) / 22);
          const px = a[0] + Math.cos(an) * rr, py = a[1] + Math.sin(an) * rr * 0.8;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
        g.fillStyle = rgba(far, 0.95); g.fill();
        g.strokeStyle = rgba(P.accent, 0.25); g.lineWidth = 1.5; g.stroke();
      }
      g.strokeStyle = rgba(P.far, 0.75); g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 288); g.quadraticCurveTo(420, 268, 760, 282); g.quadraticCurveTo(1050, 260, 1280, 284); g.stroke();
    } else if (m === 'dream') {
      for (const ar of [[210, 250, 110, 150, -0.12], [950, 232, 130, 170, 0.15], [620, 282, 70, 96, 0]]) {
        g.save(); g.translate(ar[0], ar[1]); g.rotate(ar[4]);
        g.strokeStyle = rgba(far, 0.9); g.lineWidth = 14;
        g.beginPath(); g.ellipse(0, 0, ar[2], ar[3], 0, Math.PI, TAU); g.stroke();
        g.strokeStyle = rgba(P.accent, 0.3); g.lineWidth = 3;
        g.beginPath(); g.ellipse(0, 0, ar[2] + 10, ar[3] + 10, 0, Math.PI, TAU); g.stroke();
        g.restore();
      }
      g.fillStyle = rgba(far, 0.8);
      for (const fl of [[520, 150, 56], [1080, 180, 40], [120, 170, 34]]) {
        g.beginPath(); g.ellipse(fl[0], fl[1], fl[2], fl[2] * 0.3, 0.1, 0, TAU); g.fill();
        g.fillStyle = rgba(P.accent, 0.35); g.beginPath(); g.ellipse(fl[0], fl[1] - 4, fl[2] * 0.8, fl[2] * 0.12, 0.1, 0, TAU); g.fill();
        g.fillStyle = rgba(far, 0.8);
      }
    } else if (m === 'marsh') {
      g.fillStyle = rgba(far, 0.9);
      g.beginPath(); g.moveTo(0, HORIZON);
      for (let x = 0; x <= W; x += 60) g.lineTo(x, 266 + Math.sin(x * 0.013) * 16 + (R() - 0.5) * 14);
      g.lineTo(W, HORIZON); g.closePath(); g.fill();
      for (const t of [[150, 258, 64], [420, 276, 44], [760, 266, 58], [1050, 274, 48], [1220, 260, 54]]) {
        g.fillStyle = rgba(P.near, 0.9);
        g.fillRect(t[0] - 6, t[1], 12, HORIZON - t[1] + 6);
        g.beginPath(); g.ellipse(t[0], t[1], t[2], t[2] * 0.42, 0, 0, TAU); g.fill();
        g.strokeStyle = rgba(P.near, 0.55); g.lineWidth = 2.2;
        for (let i = -3; i <= 3; i++) {
          g.beginPath(); g.moveTo(t[0] + i * t[2] * 0.24, t[1] + 6);
          g.quadraticCurveTo(t[0] + i * t[2] * 0.3, t[1] + 34, t[0] + i * t[2] * 0.22, t[1] + 52);
          g.stroke();
        }
      }
    } else if (m === 'cave') {
      g.fillStyle = rgba(far, 0.95);
      g.beginPath(); g.moveTo(0, HORIZON);
      for (let x = 0; x <= 1280; x += 80) g.lineTo(x, 262 + Math.sin(x * 0.02) * 22 + (R() - 0.5) * 16);
      g.lineTo(1280, HORIZON); g.closePath(); g.fill();
      for (const c of [[140, 30, 120], [220, 22, 80], [680, 26, 100], [1130, 34, 140], [1195, 20, 74]]) {
        g.beginPath();
        g.moveTo(c[0] - c[1], HORIZON); g.lineTo(c[0] - c[1] * 0.4, HORIZON - c[2] * 0.75);
        g.lineTo(c[0], HORIZON - c[2]); g.lineTo(c[0] + c[1] * 0.5, HORIZON - c[2] * 0.55);
        g.lineTo(c[0] + c[1], HORIZON); g.closePath();
        g.fillStyle = rgba(P.far, 0.95); g.fill();
        g.strokeStyle = rgba(P.accent, 0.35); g.lineWidth = 2; g.stroke();
      }
    } else if (m === 'clockwork') {
      g.fillStyle = rgba(far, 0.95);
      for (const b of [[60, 240, 190], [470, 262, 150], [1040, 236, 240]]) g.fillRect(b[0], b[1], b[2], HORIZON - b[1] + 6);
      for (const c of [[120, 150, 26], [230, 190, 20], [1090, 140, 30], [1210, 180, 22], [540, 210, 18]]) {
        g.fillRect(c[0] - c[2] / 2, c[1], c[2], HORIZON - c[1] + 6);
        g.fillRect(c[0] - c[2] / 2 - 4, c[1], c[2] + 8, 8);
        drawCloud(g, c[0] + 22, c[1] - 20, 16, P.far, 0.35);
      }
      g.strokeStyle = rgba(far, 0.95); g.lineWidth = 8;
      g.beginPath(); g.moveTo(700, HORIZON); g.lineTo(700, 170); g.lineTo(860, 170); g.stroke();
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(790, 170); g.lineTo(790, 226); g.stroke();
      g.fillStyle = rgba(far, 0.95); g.fillRect(776, 226, 28, 22);
      g.strokeStyle = rgba(P.near, 0.9); g.lineWidth = 10;
      g.beginPath(); g.moveTo(300, 292); g.lineTo(470, 292); g.stroke();
      g.beginPath(); g.moveTo(990, 288); g.lineTo(1040, 288); g.stroke();
    }
    g.restore();
  }

  function foreProps(g, realm, R, P) {
    const m = realm.motif;
    g.save();
    if (m === 'pond') {
      // reeds & cattails
      for (const side of [0, 1]) {
        for (let i = 0; i < 9; i++) {
          const bx = side ? 1240 - i * 26 - R() * 16 : 6 + i * 26 + R() * 16;
          const hgt = 80 + R() * 90;
          g.strokeStyle = 'rgba(38,66,38,0.92)'; g.lineWidth = 3.5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(bx, 700); g.quadraticCurveTo(bx + (R() - 0.5) * 24, 700 - hgt * 0.6, bx + (R() - 0.5) * 44, 700 - hgt); g.stroke();
          if (i % 3 === 0) {
            g.fillStyle = 'rgba(92,62,36,0.95)';
            g.beginPath(); g.ellipse(bx + (R() - 0.5) * 30, 700 - hgt, 5, 15, 0.15, 0, TAU); g.fill();
          }
        }
      }
      // lily pads
      for (let i = 0; i < 7; i++) {
        const lx = 420 + R() * 700, ly = 350 + R() * 280, lr = 18 + R() * 16;
        g.fillStyle = 'rgba(46,92,62,0.75)';
        g.beginPath(); g.ellipse(lx, ly, lr, lr * 0.42, 0, 0.25, TAU - 0.25); g.lineTo(lx, ly); g.closePath(); g.fill();
        if (i % 3 === 0) {
          g.fillStyle = 'rgba(255,214,240,0.9)';
          for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(lx + Math.cos(k * 1.26) * 6, ly - 2 + Math.sin(k * 1.26) * 3, 5, 3, k * 1.26, 0, TAU); g.fill(); }
        }
      }
    } else if (m === 'coral') {
      for (const side of [0, 1]) {
        const bx = side ? 1210 : 50;
        for (let i = 0; i < 5; i++) {
          const x = bx + (side ? -1 : 1) * i * 30 + (R() - 0.5) * 16;
          const hgt = 90 + R() * 110;
          g.strokeStyle = rgba(['#ff7aa8', '#ffb07a', '#b07aff', '#ff8a8a'][i % 4], 0.82);
          g.lineWidth = 8 - i; g.lineCap = 'round'; g.shadowColor = rgba('#ff9ad1', 0.6); g.shadowBlur = 10;
          g.beginPath(); g.moveTo(x, 720); g.quadraticCurveTo(x + (R() - 0.5) * 30, 720 - hgt * 0.6, x + (R() - 0.5) * 46, 720 - hgt); g.stroke();
          for (let k = 0; k < 2; k++) {
            g.beginPath(); g.moveTo(x + (k ? 10 : -8), 720 - hgt * (0.5 + k * 0.2));
            g.quadraticCurveTo(x + (k ? 34 : -30), 720 - hgt * 0.75, x + (k ? 40 : -28), 720 - hgt * (0.78 + k * 0.08)); g.stroke();
          }
        }
        g.shadowBlur = 0;
      }
      // a few fish silhouettes far in the water are handled by ambient sprites
    } else if (m === 'volcano') {
      for (const side of [0, 1]) {
        const bx = side ? 1230 : 20;
        g.fillStyle = 'rgba(16,8,10,0.95)';
        g.beginPath();
        g.moveTo(bx, 720); g.lineTo(bx + (side ? -1 : 1) * 20, 610); g.lineTo(bx + (side ? -1 : 1) * 80, 586);
        g.lineTo(bx + (side ? -1 : 1) * 150, 650); g.lineTo(bx + (side ? -1 : 1) * 180, 720); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,130,50,0.85)'; g.lineWidth = 3; g.shadowColor = '#ff6a2a'; g.shadowBlur = 12;
        g.beginPath(); g.moveTo(bx + (side ? -1 : 1) * 60, 596); g.lineTo(bx + (side ? -1 : 1) * 90, 640); g.lineTo(bx + (side ? -1 : 1) * 70, 690); g.stroke();
        g.shadowBlur = 0;
      }
    } else if (m === 'ice') {
      for (const side of [0, 1]) {
        const bx = side ? 1235 : 15;
        for (let i = 0; i < 5; i++) {
          const hgt = 130 + R() * 130, wd = 26 + R() * 20;
          const x = bx + (side ? -1 : 1) * i * 26;
          g.beginPath(); g.moveTo(x - wd * 0.5, 720); g.lineTo(x, 720 - hgt); g.lineTo(x + wd * 0.5, 720); g.closePath();
          const gr = g.createLinearGradient(0, 720 - hgt, 0, 720);
          gr.addColorStop(0, 'rgba(220,250,255,0.88)'); gr.addColorStop(0.5, 'rgba(110,190,225,0.72)'); gr.addColorStop(1, 'rgba(40,100,140,0.85)');
          g.fillStyle = gr; g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.6; g.stroke();
        }
      }
    } else if (m === 'fey') {
      for (const side of [0, 1]) {
        const bx = side ? 1220 : 40;
        for (let i = 0; i < 4; i++) {
          const x = bx + (side ? -1 : 1) * i * 42, cap = 34 + R() * 34, hgt = 70 + R() * 80;
          g.strokeStyle = 'rgba(190,220,205,0.7)'; g.lineWidth = 10 - i; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x, 720); g.quadraticCurveTo(x - 8, 720 - hgt * 0.5, x + 4, 720 - hgt); g.stroke();
          const gr = g.createRadialGradient(x, 720 - hgt - cap * 0.4, 4, x, 720 - hgt, cap * 1.3);
          gr.addColorStop(0, 'rgba(255,214,245,0.95)'); gr.addColorStop(0.6, 'rgba(150,120,220,0.88)'); gr.addColorStop(1, 'rgba(60,50,110,0.85)');
          g.fillStyle = gr; g.beginPath(); g.ellipse(x, 720 - hgt, cap, cap * 0.55, 0, Math.PI, TAU); g.closePath(); g.fill();
          g.shadowColor = '#8effd0'; g.shadowBlur = 18;
          g.fillStyle = 'rgba(190,255,220,0.45)'; g.beginPath(); g.ellipse(x, 720 - hgt - cap * 0.24, cap * 0.6, cap * 0.16, 0, 0, TAU); g.fill(); g.shadowBlur = 0;
        }
      }
    } else if (m === 'sky') {
      drawCloud(g, 90, 700, 70, '#ffffff', 0.55); drawCloud(g, 1200, 690, 84, '#ffffff', 0.5); drawCloud(g, 620, 720, 90, '#ffffff', 0.32);
    } else if (m === 'underworld') {
      for (const side of [0, 1]) {
        const x = side ? 1235 : 30;
        g.strokeStyle = 'rgba(120,130,170,0.6)'; g.lineWidth = 8; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, 720); g.quadraticCurveTo(x + (side ? -1 : 1) * 16, 620, x - (side ? -1 : 1) * 6, 540); g.stroke();
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(x + (side ? -1 : 1) * 2, 610); g.quadraticCurveTo(x + (side ? -1 : 1) * 44, 580, x + (side ? -1 : 1) * 54, 540); g.stroke();
        g.beginPath(); g.moveTo(x - (side ? -1 : 1) * 2, 570); g.quadraticCurveTo(x - (side ? -1 : 1) * 40, 548, x - (side ? -1 : 1) * 46, 508); g.stroke();
      }
    } else if (m === 'space') {
      g.fillStyle = 'rgba(6,6,18,0.95)';
      for (const side of [0, 1]) {
        const bx = side ? 1230 : 30;
        g.beginPath();
        g.moveTo(bx, 720); g.lineTo(bx + (side ? -1 : 1) * 10, 640); g.lineTo(bx + (side ? -1 : 1) * 60, 612);
        g.lineTo(bx + (side ? -1 : 1) * 130, 668); g.lineTo(bx + (side ? -1 : 1) * 170, 720); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(180,160,255,0.35)'; g.lineWidth = 2; g.stroke();
      }
    } else if (m === 'dream') {
      for (const side of [0, 1]) {
        const bx = side ? 1225 : 40;
        for (let i = 0; i < 4; i++) {
          const x = bx + (side ? -1 : 1) * i * 36, hgt = 120 + R() * 120, wd = 20 + R() * 16;
          g.save(); g.translate(x, 720); g.rotate((side ? -1 : 1) * (0.06 + i * 0.03));
          const gr = g.createLinearGradient(0, -hgt, 0, 0);
          gr.addColorStop(0, 'rgba(255,232,255,0.8)'); gr.addColorStop(0.5, 'rgba(180,160,255,0.65)'); gr.addColorStop(1, 'rgba(70,50,140,0.85)');
          g.fillStyle = gr;
          g.beginPath(); g.moveTo(-wd, 0); g.lineTo(-wd * 0.4, -hgt * 0.82); g.lineTo(0, -hgt); g.lineTo(wd * 0.6, -hgt * 0.7); g.lineTo(wd, 0); g.closePath(); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.5; g.stroke();
          g.restore();
        }
      }
    } else if (m === 'marsh') {
      for (const side of [0, 1]) {
        for (let i = 0; i < 11; i++) {
          const bx = side ? 1246 - i * 24 - R() * 14 : 6 + i * 24 + R() * 14;
          const hgt = 70 + R() * 110;
          g.strokeStyle = i % 2 ? 'rgba(34,62,40,0.92)' : 'rgba(52,84,48,0.9)';
          g.lineWidth = 3 + R() * 1.5; g.lineCap = 'round';
          g.beginPath(); g.moveTo(bx, 700);
          g.quadraticCurveTo(bx + (R() - 0.5) * 30, 700 - hgt * 0.6, bx + (R() - 0.5) * 54, 700 - hgt);
          g.stroke();
          if (i % 3 === 0) {
            g.fillStyle = 'rgba(92,62,36,0.95)';
            g.beginPath(); g.ellipse(bx + (R() - 0.5) * 30, 700 - hgt, 5, 15, 0.15, 0, TAU); g.fill();
          }
        }
      }
      g.strokeStyle = 'rgba(28,42,34,0.95)'; g.lineWidth = 14; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const rx = 1040 + i * 52;
        g.beginPath(); g.moveTo(rx, 720); g.quadraticCurveTo(rx - 26, 640, rx + 14, 566); g.stroke();
      }
      g.lineWidth = 7;
      for (let i = 0; i < 4; i++) {
        const rx = 1040 + i * 52;
        g.beginPath(); g.moveTo(rx + 6, 700); g.quadraticCurveTo(rx + 44, 676, rx + 62, 720); g.stroke();
      }
      for (let i = 0; i < 9; i++) {
        const lx = 380 + R() * 760, ly = 340 + R() * 290, lr = 16 + R() * 18;
        g.fillStyle = 'rgba(52,96,62,0.7)';
        g.beginPath(); g.ellipse(lx, ly, lr, lr * 0.4, 0, 0.25, TAU - 0.25); g.lineTo(lx, ly); g.closePath(); g.fill();
      }
      const mg = g.createLinearGradient(0, 300, 0, 420);
      mg.addColorStop(0, 'rgba(220,235,205,0)'); mg.addColorStop(0.4, 'rgba(220,235,205,0.14)'); mg.addColorStop(1, 'rgba(220,235,205,0)');
      g.fillStyle = mg; g.fillRect(0, 300, W, 120);
    } else if (m === 'cave') {
      for (const side of [0, 1]) {
        const bx = side ? 1224 : 44;
        for (let i = 0; i < 4; i++) {
          const x = bx + (side ? -1 : 1) * i * 40, cap = 34 + R() * 34, hgt = 64 + R() * 78;
          g.strokeStyle = 'rgba(150,175,200,0.6)'; g.lineWidth = 10 - i; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x, 720); g.quadraticCurveTo(x - 8, 720 - hgt * 0.5, x + 4, 720 - hgt); g.stroke();
          const gr = g.createRadialGradient(x, 720 - hgt - cap * 0.4, 4, x, 720 - hgt, cap * 1.3);
          gr.addColorStop(0, 'rgba(200,255,235,0.95)');
          gr.addColorStop(0.55, side ? 'rgba(110,90,200,0.88)' : 'rgba(60,150,170,0.88)');
          gr.addColorStop(1, 'rgba(30,40,80,0.85)');
          g.fillStyle = gr;
          g.beginPath(); g.ellipse(x, 720 - hgt, cap, cap * 0.55, 0, Math.PI, TAU); g.closePath(); g.fill();
          g.shadowColor = side ? '#c88aff' : '#8affd0'; g.shadowBlur = 20;
          g.fillStyle = 'rgba(200,255,240,0.4)';
          g.beginPath(); g.ellipse(x, 720 - hgt - cap * 0.25, cap * 0.6, cap * 0.15, 0, 0, TAU); g.fill();
          g.shadowBlur = 0;
        }
        for (let i = 0; i < 3; i++) {
          const cx2 = (side ? 1260 : 8) + (side ? -1 : 1) * i * 22, hgt2 = 90 + R() * 90, wd = 16 + R() * 10;
          g.beginPath(); g.moveTo(cx2 - wd, 720); g.lineTo(cx2 + (R() - 0.5) * 10, 720 - hgt2); g.lineTo(cx2 + wd, 720); g.closePath();
          const cg2 = g.createLinearGradient(0, 720 - hgt2, 0, 720);
          cg2.addColorStop(0, 'rgba(200,255,245,0.85)'); cg2.addColorStop(0.5, 'rgba(120,110,220,0.7)'); cg2.addColorStop(1, 'rgba(30,30,70,0.85)');
          g.fillStyle = cg2; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.5; g.stroke();
        }
      }
    } else if (m === 'clockwork') {
      drawGear(g, 90, 700, 110, 14, 'rgba(70,50,34,0.95)', 0.2);
      drawGear(g, 1200, 690, 130, 16, 'rgba(60,44,30,0.95)', 0.5);
      drawGear(g, 250, 742, 74, 12, 'rgba(96,68,40,0.9)', -0.3);
      drawGear(g, 1040, 748, 64, 10, 'rgba(96,68,40,0.9)', 0.1);
      g.strokeStyle = 'rgba(52,40,32,0.95)'; g.lineWidth = 18; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 640); g.lineTo(150, 640); g.quadraticCurveTo(210, 640, 210, 590); g.stroke();
      g.beginPath(); g.moveTo(1280, 610); g.lineTo(1140, 610); g.quadraticCurveTo(1090, 610, 1090, 660); g.stroke();
      g.strokeStyle = 'rgba(255,170,80,0.25)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, 634); g.lineTo(150, 634); g.stroke();
      g.fillStyle = 'rgba(255,180,90,0.5)';
      for (const rv of [[60, 634], [110, 634], [1200, 604], [1250, 604]]) { g.beginPath(); g.arc(rv[0], rv[1], 4, 0, TAU); g.fill(); }
    }
    g.restore();
  }

  function drawDock(g, realm, P, dx, dy, bh) {
    dx = dx || 0; dy = dy || 0;
    const legH = Math.max(156, (bh || H) - 566 + 2);
    g.save();
    g.translate(dx, dy);
    const wood = '#3a2a1c', woodD = '#231812', woodL = '#6a4e33';
    for (const px of [58, 196, 332]) {
      g.fillStyle = woodD; g.fillRect(px - 7, 566, 14, legH);
      g.fillStyle = rgba(P.accent, 0.14); g.fillRect(px - 7, 566, 4, legH);
    }
    const dg = g.createLinearGradient(0, 552, 0, 598);
    dg.addColorStop(0, woodL); dg.addColorStop(0.28, wood); dg.addColorStop(1, woodD);
    g.fillStyle = dg;
    g.beginPath(); g.moveTo(0, 556); g.lineTo(352, 544); g.lineTo(360, 590); g.lineTo(0, 598); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
    for (let i = 1; i < 7; i++) {
      const x = i * 50 + 6;
      g.beginPath(); g.moveTo(x, 555 - i * 1.7); g.lineTo(x + 4, 596 - i * 1.1); g.stroke();
    }
    g.fillStyle = rgba(P.accent, 0.28); g.fillRect(0, 554, 352, 3);

    // angler silhouette
    const ink = '#0b131c';
    g.save();
    g.fillStyle = ink;
    g.beginPath(); g.moveTo(138, 506); g.quadraticCurveTo(160, 494, 190, 506);
    g.lineTo(186, 556); g.quadraticCurveTo(160, 566, 134, 554); g.closePath(); g.fill();
    g.lineWidth = 15; g.lineCap = 'round'; g.strokeStyle = ink;
    g.beginPath(); g.moveTo(150, 552); g.lineTo(196, 548); g.lineTo(206, 574); g.stroke();
    g.lineWidth = 10;
    g.beginPath(); g.moveTo(182, 514); g.lineTo(214, 512); g.stroke();
    g.beginPath(); g.arc(164, 484, 15, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(163, 475, 29, 6, -0.08, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(148, 474); g.quadraticCurveTo(150, 450, 166, 448);
    g.quadraticCurveTo(180, 452, 180, 474); g.closePath(); g.fill();
    g.strokeStyle = rgba(P.accent, 0.5); g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(176, 470); g.quadraticCurveTo(180, 456, 170, 450); g.stroke();
    g.beginPath(); g.moveTo(188, 508); g.lineTo(186, 550); g.stroke();
    g.restore();
    g.restore();
  }

  // Wilder fishing spots get a cooler, deeper palette and their own painted
  // shoreline details so swapping spots visibly changes the scene.
  function spotPalette(P) {
    return {
      skyA: mix(P.skyA, '#0d2036', 0.28),
      skyB: mix(P.skyB, '#6fc0b0', 0.22),
      waterA: mix(P.waterA, '#1d8a84', 0.32),
      waterB: mix(P.waterB, '#0d5866', 0.35),
      waterC: mix(P.waterC, '#031e2a', 0.35),
      accent: mix(P.accent, '#a8f0c0', 0.32),
      glow: mix(P.glow, '#b6ffe4', 0.32),
      far: mix(P.far, '#173a44', 0.25),
      near: mix(P.near, '#0b2822', 0.25)
    };
  }
  function spotRealm(realm, spot) {
    if (!spot) return realm;
    return Object.assign({}, realm, { pal: spotPalette(realm.pal) });
  }
  function paintWildDecor(g, realm, P, bh) {
    const R = mulberry32(hashStr(realm.id + '-wildspot'));
    // low mist band over the horizon
    const mg = g.createLinearGradient(0, HORIZON - 12, 0, HORIZON + 86);
    mg.addColorStop(0, rgba(P.glow, 0)); mg.addColorStop(0.45, rgba(P.glow, 0.17)); mg.addColorStop(1, rgba(P.glow, 0));
    g.fillStyle = mg; g.fillRect(0, HORIZON - 12, W, 98);
    // lily pads and floating plants scattered across the water
    const padBase = mix(P.near, '#2f6a42', 0.6);
    for (let i = 0; i < 9; i++) {
      const x = 470 + R() * 760;
      const y = HORIZON + 36 + R() * Math.max(80, Math.min(300, bh - HORIZON - 120));
      const pr = 14 + R() * 17;
      g.fillStyle = rgba(padBase, 0.82);
      g.beginPath(); g.ellipse(x, y, pr, pr * 0.36, 0, 0.2, TAU - 0.3); g.lineTo(x, y); g.closePath(); g.fill();
      g.fillStyle = rgba(mix(padBase, P.accent, 0.3), 0.4);
      g.beginPath(); g.ellipse(x - pr * 0.15, y - 2, pr * 0.55, pr * 0.18, 0, 0, TAU); g.fill();
      if (i % 3 === 0) { g.fillStyle = 'rgba(255,207,232,0.9)'; g.beginPath(); g.arc(x - 4, y - 3, 3.6, 0, TAU); g.fill(); }
    }
    // reeds and cattails along the right shoreline
    const baseY = bh - 6;
    for (let i = 0; i < 22; i++) {
      const bx = W - 8 - R() * 290;
      const hgt = 80 + R() * 180;
      const sway = (R() - 0.5) * 64;
      g.strokeStyle = rgba(i % 2 ? '#2d5e3b' : '#417a55', 0.9);
      g.lineWidth = 3 + R() * 2.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(bx, baseY + 20);
      g.quadraticCurveTo(bx + sway * 0.3, baseY + 20 - hgt * 0.55, bx + sway, baseY + 20 - hgt);
      g.stroke();
      if (i % 4 === 0) {
        g.fillStyle = 'rgba(92,62,36,0.95)';
        g.beginPath(); g.ellipse(bx + sway, baseY + 20 - hgt, 5, 16, 0.15, 0, TAU); g.fill();
      }
    }
    // grassy bank in the bottom-right corner
    g.fillStyle = rgba(mix(P.near, '#000000', 0.25), 0.7);
    g.beginPath(); g.moveTo(W, bh); g.lineTo(W, bh - 96);
    g.quadraticCurveTo(W - 128, bh - 106, W - 270, bh); g.closePath(); g.fill();
    // tiny firefly lights
    for (let i = 0; i < 34; i++) {
      const x = 420 + R() * 840;
      const y = HORIZON + 24 + R() * Math.max(90, Math.min(430, bh - HORIZON - 90));
      const r = 1 + R() * 2.2;
      g.fillStyle = rgba(P.glow, 0.32 + R() * 0.45);
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  }
  function paintWildPortraitDecor(g, realm, P, vw, vh, hz) {
    const R = mulberry32(hashStr(realm.id + '-wildportrait'));
    const mg = g.createLinearGradient(0, hz - 12, 0, hz + 78);
    mg.addColorStop(0, rgba(P.glow, 0)); mg.addColorStop(0.45, rgba(P.glow, 0.16)); mg.addColorStop(1, rgba(P.glow, 0));
    g.fillStyle = mg; g.fillRect(0, hz - 12, vw, 92);
    const padBase = mix(P.near, '#2f6a42', 0.6);
    for (let i = 0; i < 8; i++) {
      const x = vw * 0.42 + R() * vw * 0.56;
      const y = hz + 42 + R() * Math.max(80, Math.min(320, vh - hz - 100));
      const pr = 13 + R() * 17;
      g.fillStyle = rgba(padBase, 0.82);
      g.beginPath(); g.ellipse(x, y, pr, pr * 0.36, 0, 0.2, TAU - 0.3); g.lineTo(x, y); g.closePath(); g.fill();
      if (i % 3 === 0) { g.fillStyle = 'rgba(255,207,232,0.9)'; g.beginPath(); g.arc(x - 4, y - 3, 3.4, 0, TAU); g.fill(); }
    }
    for (let i = 0; i < 16; i++) {
      const bx = vw - 6 - R() * Math.min(190, vw * 0.3);
      const baseY = vh - 12;
      const hgt = 90 + R() * 200;
      const sway = (R() - 0.5) * 46;
      g.strokeStyle = rgba(i % 2 ? '#2d5e3b' : '#417a55', 0.9);
      g.lineWidth = 3 + R() * 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(bx, baseY + 18);
      g.quadraticCurveTo(bx + sway * 0.3, baseY + 18 - hgt * 0.55, bx + sway, baseY + 18 - hgt);
      g.stroke();
      if (i % 5 === 0) { g.fillStyle = 'rgba(92,62,36,0.95)'; g.beginPath(); g.ellipse(bx + sway, baseY + 18 - hgt, 4.5, 14, 0.15, 0, TAU); g.fill(); }
    }
    g.fillStyle = rgba(mix(P.near, '#000000', 0.25), 0.72);
    g.beginPath(); g.moveTo(vw, vh); g.lineTo(vw, vh - 110);
    g.quadraticCurveTo(vw - 90, vh - 118, vw - 190, vh); g.closePath(); g.fill();
    for (let i = 0; i < 22; i++) {
      const x = vw * 0.35 + R() * vw * 0.65;
      const y = hz + 26 + R() * Math.max(100, vh - hz - 150);
      g.fillStyle = rgba(P.glow, 0.32 + R() * 0.45);
      g.beginPath(); g.arc(x, y, 1 + R() * 2.1, 0, TAU); g.fill();
    }
  }

  // Paints the 1280-wide landscape scene onto g. `bh` allows extending the water
  // downward for taller-than-16:9 viewports; opts controls dock + vignette so a
  // wide viewport can mirror clean edges before the dock is stamped on top.
  function paintLandscape(g, realm, bh, opts) {
    opts = opts || {};
    const P = realm.pal, m = realm.motif;
    const R = mulberry32(hashStr(realm.id + '-bg'));

    // sky
    let gr = g.createLinearGradient(0, 0, 0, HORIZON + 30);
    gr.addColorStop(0, P.skyA); gr.addColorStop(1, P.skyB);
    g.fillStyle = gr; g.fillRect(0, 0, W, HORIZON + 30);

    // stars for dark skies
    if (m === 'underworld' || m === 'space' || m === 'dream' || m === 'ice' || m === 'fey') {
      const n = m === 'space' ? 220 : 90;
      for (let i = 0; i < n; i++) {
        const sx = R() * W, sy = R() * (HORIZON - 20), r = 0.5 + R() * (m === 'space' ? 1.7 : 1.1);
        g.fillStyle = 'rgba(255,255,255,' + (0.25 + R() * 0.65) + ')';
        g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
      }
    }

    // motif sky pieces
    if (m === 'pond') {
      const sx = 940, sy = 232;
      const sg = g.createRadialGradient(sx, sy, 10, sx, sy, 240);
      sg.addColorStop(0, 'rgba(255,232,170,0.85)'); sg.addColorStop(0.25, 'rgba(255,200,130,0.4)'); sg.addColorStop(1, 'rgba(255,180,120,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 240, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,240,200,0.95)'; g.beginPath(); g.arc(sx, sy, 54, 0, TAU); g.fill();
      drawCloud(g, 240, 150, 34, '#ffd2a0', 0.42); drawCloud(g, 620, 100, 40, '#ffc890', 0.32); drawCloud(g, 1120, 170, 30, '#ffd2a0', 0.35);
    } else if (m === 'coral') {
      const sx = 1000, sy = 96;
      const sg = g.createRadialGradient(sx, sy, 8, sx, sy, 200);
      sg.addColorStop(0, 'rgba(255,250,210,0.95)'); sg.addColorStop(0.2, 'rgba(255,240,180,0.4)'); sg.addColorStop(1, 'rgba(255,240,180,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 200, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,252,230,0.98)'; g.beginPath(); g.arc(sx, sy, 42, 0, TAU); g.fill();
      drawCloud(g, 260, 130, 44, '#ffffff', 0.4); drawCloud(g, 620, 76, 34, '#ffffff', 0.3); drawCloud(g, 1220, 190, 32, '#ffffff', 0.35);
    } else if (m === 'volcano') {
      for (let i = 0; i < 5; i++) drawCloud(g, 120 + i * 280 + R() * 60, 70 + R() * 70, 46, '#2a0c0c', 0.62);
      const hg = g.createLinearGradient(0, 190, 0, HORIZON);
      hg.addColorStop(0, 'rgba(255,120,50,0)'); hg.addColorStop(1, 'rgba(255,130,50,0.4)');
      g.fillStyle = hg; g.fillRect(0, 190, W, HORIZON - 190);
    } else if (m === 'ice') {
      for (let i = 0; i < 4; i++) {
        const y0 = 60 + i * 34;
        g.beginPath();
        for (let x = 0; x <= W; x += 40) {
          const y = y0 + Math.sin(x * 0.008 + i * 1.7) * 26 + Math.sin(x * 0.02 + i) * 10;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.strokeStyle = rgba(i % 2 ? '#8effc8' : '#b9a8ff', 0.2); g.lineWidth = 12 + i * 3;
        g.shadowColor = i % 2 ? '#8effc8' : '#b9a8ff'; g.shadowBlur = 22; g.stroke();
      }
      g.shadowBlur = 0;
      const mx = 980, my = 104;
      g.fillStyle = 'rgba(240,250,255,0.95)'; g.beginPath(); g.arc(mx, my, 44, 0, TAU); g.fill();
      g.fillStyle = P.skyA; g.beginPath(); g.arc(mx - 16, my - 10, 40, 0, TAU); g.fill();
    } else if (m === 'fey') {
      const mx = 1000, my = 112;
      const mg = g.createRadialGradient(mx, my, 20, mx, my, 200);
      mg.addColorStop(0, 'rgba(235,255,225,0.5)'); mg.addColorStop(0.3, 'rgba(200,220,255,0.18)'); mg.addColorStop(1, 'rgba(200,220,255,0)');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, 200, 0, TAU); g.fill();
      g.fillStyle = 'rgba(232,246,225,0.96)'; g.beginPath(); g.arc(mx, my, 66, 0, TAU); g.fill();
      g.fillStyle = 'rgba(190,210,200,0.5)'; g.beginPath(); g.arc(mx - 22, my - 16, 12, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx + 24, my + 14, 18, 0, TAU); g.fill();
      g.beginPath(); g.arc(mx - 6, my + 34, 8, 0, TAU); g.fill();
      drawCloud(g, 300, 120, 40, '#4a3a70', 0.4); drawCloud(g, 640, 180, 32, '#4a3a70', 0.3);
    } else if (m === 'sky') {
      const sx = 1050, sy = 150;
      const sg = g.createRadialGradient(sx, sy, 10, sx, sy, 240);
      sg.addColorStop(0, 'rgba(255,245,200,0.9)'); sg.addColorStop(0.25, 'rgba(255,220,150,0.35)'); sg.addColorStop(1, 'rgba(255,220,150,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 240, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,250,225,0.98)'; g.beginPath(); g.arc(sx, sy, 40, 0, TAU); g.fill();
      drawCloud(g, 220, 100, 46, '#ffffff', 0.5); drawCloud(g, 600, 150, 38, '#ffffff', 0.4); drawCloud(g, 900, 80, 30, '#ffffff', 0.3);
    } else if (m === 'underworld') {
      // eclipse
      const ex = 980, ey = 110;
      const eg = g.createRadialGradient(ex, ey, 30, ex, ey, 190);
      eg.addColorStop(0, 'rgba(142,240,255,0.42)'); eg.addColorStop(0.5, 'rgba(182,168,255,0.16)'); eg.addColorStop(1, 'rgba(182,168,255,0)');
      g.fillStyle = eg; g.beginPath(); g.arc(ex, ey, 190, 0, TAU); g.fill();
      g.fillStyle = 'rgba(230,245,255,0.95)'; g.beginPath(); g.arc(ex, ey, 62, 0, TAU); g.fill();
      g.fillStyle = '#07060f'; g.beginPath(); g.arc(ex - 8, ey - 6, 56, 0, TAU); g.fill();
      // stalactites from top
      g.fillStyle = rgba(P.near, 0.95);
      for (let x = 0; x < W; x += 46) {
        const len = 26 + R() * 90;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 23, 0); g.lineTo(x + 11 + (R() - 0.5) * 8, len); g.closePath(); g.fill();
      }
    } else if (m === 'space') {
      // nebula clouds
      for (let i = 0; i < 7; i++) {
        const nx = 100 + R() * 1080, ny = 40 + R() * 230, nr = 150 + R() * 190;
        const ng = g.createRadialGradient(nx, ny, 6, nx, ny, nr);
        const col = i % 3 === 0 ? '#ff5fd2' : (i % 3 === 1 ? '#5a7bff' : '#20e8c0');
        ng.addColorStop(0, rgba(col, 0.24)); ng.addColorStop(0.5, rgba(col, 0.09)); ng.addColorStop(1, rgba(col, 0));
        g.fillStyle = ng; g.beginPath(); g.arc(nx, ny, nr, 0, TAU); g.fill();
      }
      // ringed planet
      const px = 1010, py = 122, pr = 58;
      const pg = g.createRadialGradient(px - 20, py - 20, 4, px, py, pr);
      pg.addColorStop(0, '#ffe0c8'); pg.addColorStop(0.5, '#c86a9a'); pg.addColorStop(1, '#3a1a5a');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,220,170,0.65)'; g.lineWidth = 7;
      g.beginPath(); g.ellipse(px, py, pr * 1.75, pr * 0.42, -0.32, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,240,210,0.3)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(px, py, pr * 2.05, pr * 0.52, -0.32, 0, TAU); g.stroke();
      // distant bright stars
      for (let i = 0; i < 14; i++) {
        const sx = R() * W, sy = R() * (HORIZON - 30), r = 2 + R() * 2.5;
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(sx - r * 3, sy); g.lineTo(sx + r * 3, sy); g.moveTo(sx, sy - r * 3); g.lineTo(sx, sy + r * 3); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(sx, sy, r * 0.7, 0, TAU); g.fill();
      }
    } else if (m === 'dream') {
      // big surreal ringed sun + floating spheres
      const sx = 880, sy = 128;
      const dg = g.createRadialGradient(sx, sy, 20, sx, sy, 260);
      dg.addColorStop(0, 'rgba(255,232,255,0.75)'); dg.addColorStop(0.35, 'rgba(255,170,215,0.3)'); dg.addColorStop(1, 'rgba(255,170,215,0)');
      g.fillStyle = dg; g.beginPath(); g.arc(sx, sy, 260, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,236,250,0.95)'; g.beginPath(); g.arc(sx, sy, 66, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(142,255,208,0.55)'; g.lineWidth = 4;
      for (const rr of [96, 132]) { g.beginPath(); g.ellipse(sx, sy, rr, rr * 0.42, 0.28, 0, TAU); g.stroke(); }
      for (const sp of [[240, 120, 26, '#ffe8ff'], [560, 70, 16, '#8effd0'], [1180, 210, 20, '#ffd166'], [430, 210, 12, '#b9a8ff']]) {
        const sgr = g.createRadialGradient(sp[0] - sp[2] * 0.3, sp[1] - sp[2] * 0.3, 2, sp[0], sp[1], sp[2]);
        sgr.addColorStop(0, '#ffffff'); sgr.addColorStop(0.5, sp[3]); sgr.addColorStop(1, rgba(sp[3], 0.15));
        g.fillStyle = sgr; g.beginPath(); g.arc(sp[0], sp[1], sp[2], 0, TAU); g.fill();
      }
      drawCloud(g, 300, 180, 44, '#ffc8e8', 0.35); drawCloud(g, 700, 230, 36, '#c8b0ff', 0.3);
    } else if (m === 'marsh') {
      const sx = 880, sy = 196;
      const sg = g.createRadialGradient(sx, sy, 10, sx, sy, 260);
      sg.addColorStop(0, 'rgba(255,240,200,0.85)'); sg.addColorStop(0.25, 'rgba(255,220,160,0.35)'); sg.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 260, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,244,214,0.92)'; g.beginPath(); g.arc(sx, sy, 40, 0, TAU); g.fill();
      for (let i = 0; i < 4; i++) {
        const my = 190 + i * 26;
        const mg = g.createLinearGradient(0, my - 14, 0, my + 14);
        mg.addColorStop(0, 'rgba(230,240,210,0)');
        mg.addColorStop(0.5, 'rgba(230,240,210,' + (0.16 - i * 0.02) + ')');
        mg.addColorStop(1, 'rgba(230,240,210,0)');
        g.fillStyle = mg; g.fillRect(0, my - 14, W, 28);
      }
      drawCloud(g, 260, 130, 40, '#d8d8b8', 0.35); drawCloud(g, 1180, 96, 34, '#d8d8b8', 0.3);
    } else if (m === 'cave') {
      for (let i = 0; i < 26; i++) {
        const fx = R() * W, fy = 20 + R() * 240, fr = 2 + R() * 3;
        const col = i % 3 === 0 ? '#c88aff' : '#8affd0';
        const fg = g.createRadialGradient(fx, fy, 0, fx, fy, fr * 6);
        fg.addColorStop(0, 'rgba(255,255,255,0.7)'); fg.addColorStop(0.35, rgba(col, 0.6)); fg.addColorStop(1, rgba(col, 0));
        g.fillStyle = fg; g.beginPath(); g.arc(fx, fy, fr * 6, 0, TAU); g.fill();
      }
      const sx = 920, sy = 60;
      const cg = g.createRadialGradient(sx, sy, 10, sx, sy, 260);
      cg.addColorStop(0, 'rgba(160,255,230,0.55)'); cg.addColorStop(0.35, 'rgba(140,200,255,0.2)'); cg.addColorStop(1, 'rgba(140,200,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(sx, sy, 260, 0, TAU); g.fill();
      g.fillStyle = rgba(P.far, 0.95);
      for (let i = 0; i < 7; i++) {
        const bx = 780 + i * 46, len = 90 + R() * 130;
        g.beginPath(); g.moveTo(bx - 20, 0); g.lineTo(bx + 20, 0); g.lineTo(bx + (R() - 0.5) * 14, len); g.closePath(); g.fill();
      }
      g.strokeStyle = rgba('#8affd0', 0.5); g.lineWidth = 2; g.shadowColor = '#8affd0'; g.shadowBlur = 12;
      for (let i = 0; i < 6; i++) {
        const bx = 810 + i * 44;
        g.beginPath(); g.moveTo(bx, 10 + i * 6); g.lineTo(bx + 3, 60 + i * 9); g.stroke();
      }
      g.shadowBlur = 0;
    } else if (m === 'clockwork') {
      const sx = 340, sy = 286;
      const fg = g.createRadialGradient(sx, sy, 20, sx, sy, 380);
      fg.addColorStop(0, 'rgba(255,170,80,0.55)'); fg.addColorStop(0.4, 'rgba(255,130,60,0.2)'); fg.addColorStop(1, 'rgba(255,130,60,0)');
      g.fillStyle = fg; g.beginPath(); g.arc(sx, sy, 380, 0, TAU); g.fill();
      drawGear(g, 980, 120, 78, 14, rgba('#5a3a28', 0.75), 0.35);
      drawGear(g, 1120, 220, 46, 10, rgba('#6a442c', 0.75), 0.2);
      drawGear(g, 180, 130, 56, 11, rgba('#4a3024', 0.75), -0.25);
      drawGear(g, 740, 230, 30, 8, rgba('#6a4a30', 0.7), 0.5);
      drawCloud(g, 520, 70, 44, '#2a1c1c', 0.5); drawCloud(g, 840, 60, 38, '#33201c', 0.45);
      for (let i = 0; i < 5; i++) drawCloud(g, 620 + i * 58, 90 - i * 8, 30 - i * 3, '#8a5a44', 0.16);
    }

    // far silhouettes (before water)
    farSilhouette(g, realm, R, P);

    // water
    gr = g.createLinearGradient(0, HORIZON, 0, bh);
    gr.addColorStop(0, P.waterA); gr.addColorStop(0.42, P.waterB); gr.addColorStop(1, P.waterC);
    g.fillStyle = gr; g.fillRect(0, HORIZON, W, bh - HORIZON);

    // horizon glow
    gr = g.createLinearGradient(0, HORIZON - 10, 0, HORIZON + 38);
    gr.addColorStop(0, rgba(P.glow, 0)); gr.addColorStop(0.3, rgba(P.glow, 0.34)); gr.addColorStop(1, rgba(P.glow, 0));
    g.fillStyle = gr; g.fillRect(0, HORIZON - 10, W, 48);

    // wave streaks
    const waveN = Math.round(80 * Math.max(1, (bh - HORIZON) / (H - HORIZON)));
    for (let i = 0; i < waveN; i++) {
      const y = HORIZON + 8 + Math.pow(R(), 1.35) * (bh - HORIZON - 16);
      const w = 40 + R() * 230, x = R() * W;
      g.strokeStyle = rgba(P.accent, 0.03 + R() * 0.06);
      g.lineWidth = 1 + R() * 2.4;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + (R() - 0.5) * 8, x + w, y); g.stroke();
    }
    // light shafts
    for (let i = 0; i < 5; i++) {
      const x = 80 + R() * W * 0.85, w = 44 + R() * 90, len = 170 + R() * 280;
      const lg = g.createLinearGradient(0, HORIZON, 0, HORIZON + len);
      lg.addColorStop(0, rgba(P.glow, 0.14)); lg.addColorStop(1, rgba(P.glow, 0));
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(x, HORIZON); g.lineTo(x + w, HORIZON);
      g.lineTo(x + w * 0.6 + (R() - 0.5) * 90, HORIZON + len);
      g.lineTo(x - w * 0.2 + (R() - 0.5) * 90, HORIZON + len);
      g.closePath(); g.fill();
    }
    // water surface
    g.fillStyle = rgba(P.glow, 0.22); g.fillRect(0, HORIZON - 1, W, 3);
    g.fillStyle = rgba(P.near, 0.4); g.fillRect(0, HORIZON + 2, W, 4);

    // foreground
    foreProps(g, realm, R, P);
    if (opts.spot === 1) paintWildDecor(g, realm, P, bh);
    if (opts.dock !== false) drawDock(g, realm, P, opts.dockDx || 0, opts.dockDy || 0, bh);

    if (opts.vignette !== false) drawVignette(g, W, bh);
  }

  function drawVignette(g, w, h) {
    const gr = g.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.36, w / 2, h * 0.5, Math.max(w, h) * 0.6);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.44)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }

  function makeBackground(realm, opts) {
    if (!opts) {
      const c = makeCanvas(W, H), g = c.getContext('2d');
      paintLandscape(g, realm, H, { dock: true, dockDx: 0, dockDy: 0, vignette: true });
      return c;
    }
    const vw = opts.w || W, vh = opts.h || H;
    const vr = spotRealm(realm, opts.spot);
    const P = vr.pal;
    const spot = opts.spot ? 1 : 0;
    if (opts.portrait) {
      // Portrait scene: use a native-width slice of the painted landscape around
      // the horizon, extend the sky above and the water below, and place the dock
      // + angler at the bottom-left so the game can anchor the rod to the same hand.
      const c = makeCanvas(vw, vh), g = c.getContext('2d');
      const hz = opts.horizon || Math.round(vh * 0.42);
      const oy = Math.max(0, hz - HORIZON);
      // extended sky above the slice
      if (oy > 0) {
        const sg = g.createLinearGradient(0, 0, 0, oy);
        sg.addColorStop(0, mix(P.skyA, '#000000', 0.22));
        sg.addColorStop(1, P.skyA);
        g.fillStyle = sg; g.fillRect(0, 0, vw, oy);
        const m = realm.motif;
        if (m === 'underworld' || m === 'space' || m === 'dream' || m === 'ice' || m === 'fey') {
          const R = mulberry32(hashStr(realm.id + '-psky'));
          const n = m === 'space' ? Math.round(vw * oy / 9000) : Math.round(vw * oy / 22000);
          for (let i = 0; i < n; i++) {
            const sx = R() * vw, sy = R() * oy, r = 0.5 + R() * 1.2;
            g.fillStyle = 'rgba(255,255,255,' + (0.18 + R() * 0.55) + ')';
            g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill();
          }
        }
      }
      // native-width landscape slice without dock/vignette
      const base = makeCanvas(W, H), bg = base.getContext('2d');
      paintLandscape(bg, vr, H, { dock: false, vignette: false });
      // per-motif slice window that keeps the sun/moon in frame and avoids
      // cutting through big silhouettes at the edges on phone-width screens
      const sliceStarts = {
        pond: 400, coral: 420, marsh: 420, volcano: 400, cave: 420, ice: 400,
        fey: 420, sky: 470, foundry: 420, underworld: 420, space: 500, dream: 400
      };
      const baseStart = sliceStarts[realm.motif] != null ? sliceStarts[realm.motif] : 420;
      const srcW = Math.min(vw, W);
      const sliceX = clamp(Math.round(baseStart + 320 - srcW / 2), 0, W - srcW);
      const srcY = Math.max(0, -oy);
      const drawY = Math.max(0, oy);
      const drawH = Math.min(H - srcY, vh - drawY);
      g.drawImage(base, sliceX, srcY, srcW, drawH * (H / H), 0, drawY, vw, drawH);
      const yb = oy + H;
      // extended water below the slice
      if (yb < vh) {
        const eg = g.createLinearGradient(0, yb, 0, vh);
        eg.addColorStop(0, P.waterC);
        eg.addColorStop(1, mix(P.waterC, '#000000', 0.18));
        g.fillStyle = eg; g.fillRect(0, yb, vw, vh - yb);
        const R = mulberry32(hashStr(realm.id + '-pwater'));
        const extraH = vh - yb;
        const n = Math.round(34 * Math.max(0.4, extraH / 300));
        for (let i = 0; i < n; i++) {
          const y = yb + 6 + R() * Math.max(1, extraH - 12);
          const w = 30 + R() * 150, x = R() * vw;
          g.strokeStyle = rgba(P.accent, 0.03 + R() * 0.055);
          g.lineWidth = 1 + R() * 2;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y + (R() - 0.5) * 7, x + w, y); g.stroke();
        }
        // soft blend at the seam
        const blend = g.createLinearGradient(0, yb - 26, 0, yb + 26);
        blend.addColorStop(0, rgba(P.waterC, 0)); blend.addColorStop(0.5, rgba(P.waterC, 0.6)); blend.addColorStop(1, rgba(P.waterC, 0));
        g.fillStyle = blend; g.fillRect(0, yb - 26, vw, 52);
      }
      // dock + angler anchored to the bottom-left
      drawDock(g, vr, P, 0, vh - H, H);
      if (spot) paintWildPortraitDecor(g, vr, P, vw, vh, hz);
      drawVignette(g, vw, vh);
      return c;
    }
    if (vw > W) {
      // Wide landscape: paint the base scene clean, mirror its edges outward so
      // the sides fill the viewport without black bars, then stamp the dock on top.
      const ox = clamp(opts.sceneOX != null ? opts.sceneOX : Math.round((vw - W) / 2), 0, W);
      const c = makeCanvas(vw, vh), g = c.getContext('2d');
      const base = makeCanvas(W, vh), bg = base.getContext('2d');
      paintLandscape(bg, vr, vh, { dock: false, vignette: false, spot: spot });
      const leftW = Math.min(ox, W);
      if (leftW > 0) {
        g.save(); g.translate(ox, 0); g.scale(-1, 1);
        g.drawImage(base, 0, 0, leftW, vh, 0, 0, leftW, vh);
        g.restore();
      }
      g.drawImage(base, ox, 0);
      const rightW = Math.min(vw - ox - W, W);
      if (rightW > 0) {
        const seam = ox + W;
        g.save(); g.translate(seam + rightW, 0); g.scale(-1, 1);
        g.drawImage(base, W - rightW, 0, rightW, vh, 0, 0, rightW, vh);
        g.restore();
      }
      drawDock(g, vr, P, ox, 0, vh);
      drawVignette(g, vw, vh);
      return c;
    }
    const c = makeCanvas(vw, vh), g = c.getContext('2d');
    paintLandscape(g, vr, vh, { dock: true, dockDx: 0, dockDy: 0, vignette: true, spot: spot });
    return c;
  }

  /* ==========================================================
     Caches + Pixi texture bridge
     ========================================================== */
  const fishCanvasCache = {}, fishTexCache = {}, silCanvasCache = {}, silTexCache = {};
  const bgCanvasCache = {}, bgTexCache = {};
  let glowTex = null;

  function getFishCanvas(sp) {
    if (!fishCanvasCache[sp.id]) fishCanvasCache[sp.id] = makeFishCanvas(sp);
    return fishCanvasCache[sp.id];
  }
  function getSilhouetteCanvas(sp) {
    if (!silCanvasCache[sp.id]) {
      const src = getFishCanvas(sp);
      const c = makeCanvas(360, 200), g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#2b4d66';
      g.fillRect(0, 0, 360, 200);
      silCanvasCache[sp.id] = c;
    }
    return silCanvasCache[sp.id];
  }
  function toTexture(canvas) {
    if (typeof PIXI === 'undefined') return null;
    return new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas }) });
  }
  function getFishTexture(sp) {
    if (!fishTexCache[sp.id]) fishTexCache[sp.id] = toTexture(getFishCanvas(sp));
    return fishTexCache[sp.id];
  }
  function getSilhouetteTexture(sp) {
    if (!silTexCache[sp.id]) silTexCache[sp.id] = toTexture(getSilhouetteCanvas(sp));
    return silTexCache[sp.id];
  }
  function bgCacheKey(realm, opts) {
    if (!opts) return realm.id;
    const spot = opts.spot ? 1 : 0;
    if (opts.portrait) return realm.id + '|p' + opts.w + 'x' + opts.h + 'h' + opts.horizon + 's' + spot;
    return realm.id + '|l' + opts.w + 'x' + opts.h + 'o' + (opts.sceneOX || 0) + 's' + spot;
  }
  function getBackgroundCanvas(realm, opts) {
    const key = bgCacheKey(realm, opts);
    if (!bgCanvasCache[key]) bgCanvasCache[key] = makeBackground(realm, opts);
    return bgCanvasCache[key];
  }
  function getBackgroundTexture(realm, opts) {
    const key = bgCacheKey(realm, opts);
    if (!bgTexCache[key]) bgTexCache[key] = toTexture(getBackgroundCanvas(realm, opts));
    return bgTexCache[key];
  }
  function getGlowTexture() {
    if (!glowTex) {
      const c = makeCanvas(64, 64), g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.2)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      glowTex = toTexture(c);
    }
    return glowTex;
  }

  // draw a fish into a DOM canvas (for compendium / result cards)
  function drawFishInto(ctx, sp, dx, dy, dw, dh, opts) {
    opts = opts || {};
    const src = opts.silhouette ? getSilhouetteCanvas(sp) : getFishCanvas(sp);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(src, dx, dy, dw, dh);
  }
  function drawBackgroundInto(ctx, realm, dx, dy, dw, dh) {
    ctx.drawImage(getBackgroundCanvas(realm), dx, dy, dw, dh);
  }

  window.Art = {
    W: W, H: H, HORIZON: HORIZON, HAND: { x: 214, y: 512 }, ROD_LEN: 172,
    getFishCanvas, getSilhouetteCanvas, getFishTexture, getSilhouetteTexture,
    getBackgroundCanvas, getBackgroundTexture, getGlowTexture,
    drawFishInto, drawBackgroundInto, makeCanvas, rgba, mix, clamp, mulberry32, hashStr
  };
})();
