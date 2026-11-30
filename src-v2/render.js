// 쓱싹 분류공장 — canvas renderer
// Everything is drawn procedurally: sprites are baked once per material/rotation.

import { MATERIALS, STAGES, gradeFor } from './config.js?v=20261130f';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BENCH = {
  slate: { top: '#262c31', top2: '#171c20', edge: '#0a0e11', rim: '#414c54', lip: '#66727b', accent: '#c9b183', line: '#333c44', warm: '#c99a5a' },
  wood: { top: '#432f20', top2: '#2c1d14', edge: '#160e09', rim: '#6d4a2d', lip: '#8f6640', accent: '#e6bd7c', line: '#523823', warm: '#d59a52' },
  steel: { top: '#333a40', top2: '#21272c', edge: '#0e1317', rim: '#5c6a74', lip: '#8b9aa4', accent: '#9fd4e8', line: '#414b53', warm: '#8fb4c4' },
  mine: { top: '#38322b', top2: '#241f1b', edge: '#100e0c', rim: '#584d42', lip: '#7d6f5e', accent: '#e8c47a', line: '#453e35', warm: '#c99a5a' },
  plant: { top: '#21282d', top2: '#141a1e', edge: '#080c0e', rim: '#3f5a66', lip: '#628795', accent: '#7fe3d0', line: '#2c3a42', warm: '#5fb8b0' }
};

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.game = game;
    this.dpr = 1;
    this.w = 1; this.h = 1;
    this.bg = null;
    this.benchCache = null;
    this.sprites = {};
    this.glow = null;
    this.dust = [];
    this.time = 0;
    this.signature = '';
    this.lastStage = -1;
    this.rand = mulberry32(12345);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.buildBackground();
    this.buildBench();
    this.buildSprites();
    this.initDust();
  }

  // ------------------------------------------------------------- sprites
  buildSprites() {
    const dpr = Math.min(2, this.dpr || 1);
    const S = (this.game.layoutData && this.game.layoutData.scale) || 1;
    this.spriteScale = S;
    const out = {};
    for (const id in MATERIALS) {
      const mat = MATERIALS[id];
      const rots = mat.shape === 'rice' ? 16 : mat.shape === 'coffee' ? 12 : (mat.shape === 'lentil' || mat.shape === 'millet') ? 1 : 10;
      const arr = [];
      for (let i = 0; i < rots; i++) arr.push(this.makeSprite(mat, (i / rots) * TAU, dpr, S));
      out[id] = arr;
    }
    this.sprites = out;
    // radial glow used for gems + sparks
    const g = document.createElement('canvas');
    const gs = 64;
    g.width = gs; g.height = gs;
    const gc = g.getContext('2d');
    const grad = gc.createRadialGradient(gs / 2, gs / 2, 0, gs / 2, gs / 2, gs / 2);
    grad.addColorStop(0, 'rgba(255,240,200,1)');
    grad.addColorStop(0.35, 'rgba(255,215,140,0.55)');
    grad.addColorStop(1, 'rgba(255,200,120,0)');
    gc.fillStyle = grad;
    gc.fillRect(0, 0, gs, gs);
    this.glow = g;
  }

  makeSprite(mat, angle, dpr, S = 1) {
    const R = mat.r * S;
    const pad = R * 2.05 + 2;
    const size = Math.ceil(pad * 2 * dpr);
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad, pad);
    g.rotate(angle);
    this.paintShape(g, mat, R);
    cv._pad = pad;
    return cv;
  }

  paintShape(g, mat, R) {
    const p = mat.pal;
    switch (mat.shape) {
      case 'lentil': {
        const grd = g.createLinearGradient(-R, -R, R * 0.7, R);
        grd.addColorStop(0, p.hi); grd.addColorStop(0.45, p.mid); grd.addColorStop(1, p.lo);
        g.beginPath(); g.ellipse(0, 0, R, R * 0.84, 0, 0, TAU);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(60,26,6,0.5)'; g.lineWidth = 0.8; g.stroke();
        g.beginPath(); g.ellipse(-R * 0.28, -R * 0.3, R * 0.36, R * 0.24, -0.5, 0, TAU);
        g.fillStyle = 'rgba(255,236,200,0.55)'; g.fill();
        break;
      }
      case 'rice': {
        const L = R * 1.35, W = R * 0.92;
        g.beginPath();
        g.moveTo(-L, 0);
        g.quadraticCurveTo(-L * 0.55, -W, 0, -W);
        g.quadraticCurveTo(L * 0.55, -W, L, 0);
        g.quadraticCurveTo(L * 0.55, W, 0, W);
        g.quadraticCurveTo(-L * 0.55, W, -L, 0);
        const grd = g.createLinearGradient(0, -W, 0, W);
        grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.45, p.mid); grd.addColorStop(1, p.lo);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(150,138,116,0.55)'; g.lineWidth = 0.6; g.stroke();
        g.beginPath(); g.moveTo(-L * 0.62, -W * 0.3); g.quadraticCurveTo(0, -W * 0.62, L * 0.6, -W * 0.18);
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = W * 0.26; g.lineCap = 'round'; g.stroke();
        break;
      }
      case 'coffee': {
        const grd = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
        grd.addColorStop(0, p.hi); grd.addColorStop(0.55, p.mid); grd.addColorStop(1, p.lo);
        g.beginPath(); g.ellipse(0, 0, R, R * 0.88, 0, 0, TAU);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(20,9,4,0.85)'; g.lineWidth = 1; g.stroke();
        // centre crease
        g.beginPath();
        g.moveTo(-R * 0.72, R * 0.06);
        g.bezierCurveTo(-R * 0.2, -R * 0.22, R * 0.2, R * 0.26, R * 0.72, -R * 0.04);
        g.strokeStyle = 'rgba(28,12,5,0.9)'; g.lineWidth = R * 0.17; g.lineCap = 'round'; g.stroke();
        g.beginPath();
        g.moveTo(-R * 0.72, R * 0.02);
        g.bezierCurveTo(-R * 0.2, -R * 0.26, R * 0.2, R * 0.22, R * 0.72, -R * 0.08);
        g.strokeStyle = 'rgba(196,140,96,0.5)'; g.lineWidth = R * 0.07; g.lineCap = 'round'; g.stroke();
        g.beginPath(); g.ellipse(-R * 0.34, -R * 0.42, R * 0.3, R * 0.16, -0.6, 0, TAU);
        g.fillStyle = 'rgba(255,220,180,0.35)'; g.fill();
        break;
      }
      case 'millet': {
        const grd = g.createRadialGradient(-R * 0.3, -R * 0.35, 0, 0, 0, R);
        grd.addColorStop(0, p.hi); grd.addColorStop(0.6, p.mid); grd.addColorStop(1, p.lo);
        g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(90,62,20,0.35)'; g.lineWidth = 0.5; g.stroke();
        break;
      }
      case 'steel': {
        const grd = g.createRadialGradient(-R * 0.42, -R * 0.45, R * 0.05, 0, 0, R * 1.05);
        grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.2, '#e7edf2'); grd.addColorStop(0.55, p.mid); grd.addColorStop(0.88, p.lo); grd.addColorStop(1, '#2c343b');
        g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = grd; g.fill();
        g.beginPath(); g.arc(0, 0, R * 0.99, 0, TAU);
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.7; g.stroke();
        g.beginPath(); g.ellipse(-R * 0.4, -R * 0.42, R * 0.18, R * 0.12, -0.7, 0, TAU);
        g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
        // reflected warm rim from the room light
        g.beginPath(); g.arc(R * 0.2, R * 0.3, R * 0.62, 0.5, 1.7);
        g.strokeStyle = 'rgba(255,196,130,0.5)'; g.lineWidth = R * 0.14; g.stroke();
        break;
      }
      case 'gravel': {
        const n = 7;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const rr = R * (0.72 + ((i * 37) % 10) / 28);
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        const grd = g.createLinearGradient(-R, -R, R, R);
        grd.addColorStop(0, p.hi); grd.addColorStop(0.5, p.mid); grd.addColorStop(1, p.lo);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(30,28,26,0.7)'; g.lineWidth = 0.8; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.5, -R * 0.1); g.lineTo(R * 0.1, -R * 0.45); g.lineTo(R * 0.45, R * 0.1);
        g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1; g.stroke();
        break;
      }
      case 'diamond': {
        const facets = [[-R * 0.9, -R * 0.2], [-R * 0.35, -R * 0.95], [R * 0.45, -R * 0.8], [R * 0.95, -R * 0.1], [R * 0.35, R * 0.85], [-R * 0.5, R * 0.8]];
        g.beginPath();
        facets.forEach((f, i) => (i ? g.lineTo(f[0], f[1]) : g.moveTo(f[0], f[1])));
        g.closePath();
        const grd = g.createLinearGradient(-R, -R, R, R);
        grd.addColorStop(0, 'rgba(235,255,255,0.95)');
        grd.addColorStop(0.45, 'rgba(160,225,235,0.85)');
        grd.addColorStop(1, 'rgba(90,150,170,0.9)');
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(240,255,255,0.9)'; g.lineWidth = 0.9; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.9, -R * 0.2); g.lineTo(R * 0.2, R * 0.05); g.lineTo(R * 0.95, -R * 0.1);
        g.moveTo(R * 0.2, R * 0.05); g.lineTo(R * 0.35, R * 0.85);
        g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 0.8; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.3, -R * 0.5); g.lineTo(R * 0.05, -R * 0.2);
        g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.4; g.stroke();
        break;
      }
      case 'gold': {
        const n = 6;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + 0.4;
          const rr = R * (0.7 + ((i * 53) % 10) / 24);
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.9;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        const grd = g.createLinearGradient(-R, -R, R * 0.8, R);
        grd.addColorStop(0, '#fff6c8'); grd.addColorStop(0.35, '#f0c85c'); grd.addColorStop(0.75, '#c48f22'); grd.addColorStop(1, '#8a5f10');
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(90,58,6,0.8)'; g.lineWidth = 0.8; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.4, -R * 0.3); g.lineTo(R * 0.2, -R * 0.5); g.lineTo(R * 0.5, 0);
        g.strokeStyle = 'rgba(255,255,230,0.8)'; g.lineWidth = 1.1; g.stroke();
        break;
      }
      case 'plastic': {
        const pts = [[-R, -R * 0.3], [-R * 0.3, -R * 0.9], [R * 0.8, -R * 0.5], [R, R * 0.55], [-R * 0.1, R * 0.9], [-R * 0.85, R * 0.35]];
        g.beginPath();
        pts.forEach((f, i) => (i ? g.lineTo(f[0], f[1]) : g.moveTo(f[0], f[1])));
        g.closePath();
        const grd = g.createLinearGradient(-R, -R, R, R);
        grd.addColorStop(0, p.hi); grd.addColorStop(0.6, p.mid); grd.addColorStop(1, p.lo);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(10,50,72,0.7)'; g.lineWidth = 0.9; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.5, -R * 0.2); g.lineTo(R * 0.3, -R * 0.55);
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2; g.stroke();
        break;
      }
      case 'can': {
        const w = R * 1.65, h = R * 0.92;
        this.roundRect(g, -w / 2, -h / 2, w, h, R * 0.28);
        const grd = g.createLinearGradient(0, -h, 0, h);
        grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.28, p.mid); grd.addColorStop(0.62, '#8e9aa3'); grd.addColorStop(1, p.lo);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(50,60,68,0.6)'; g.lineWidth = 0.8; g.stroke();
        for (let i = -1; i <= 1; i++) {
          g.beginPath(); g.moveTo(i * w * 0.22, -h * 0.42); g.lineTo(i * w * 0.22, h * 0.42);
          g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.8; g.stroke();
        }
        g.beginPath(); g.ellipse(-w * 0.2, -h * 0.18, w * 0.2, h * 0.16, 0, 0, TAU);
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
        break;
      }
      case 'glass': {
        const pts = [[-R * 0.85, R * 0.3], [-R * 0.2, -R * 0.9], [R * 0.25, R * 0.15], [R * 0.9, -R * 0.1], [R * 0.35, R * 0.85], [-R * 0.4, R * 0.7]];
        g.beginPath();
        pts.forEach((f, i) => (i ? g.lineTo(f[0], f[1]) : g.moveTo(f[0], f[1])));
        g.closePath();
        const grd = g.createLinearGradient(-R, -R, R, R);
        grd.addColorStop(0, 'rgba(225,255,240,0.95)');
        grd.addColorStop(0.5, 'rgba(125,208,168,0.86)');
        grd.addColorStop(1, 'rgba(52,120,92,0.92)');
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(220,255,240,0.85)'; g.lineWidth = 0.9; g.stroke();
        g.beginPath(); g.moveTo(-R * 0.5, R * 0.2); g.lineTo(-R * 0.05, -R * 0.55);
        g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.2; g.stroke();
        break;
      }
      default: {
        g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = p.mid; g.fill();
      }
    }
  }

  roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // ------------------------------------------------------------- background
  buildBackground() {
    const { w, h, dpr } = this;
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr / 2); cv.height = Math.round(h * dpr / 2);
    const g = cv.getContext('2d');
    g.scale(dpr / 2, dpr / 2);
    const rand = mulberry32(99);
    const stage = this.game.stage || STAGES[0];

    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#14110d');
    base.addColorStop(0.45, '#0f0c09');
    base.addColorStop(1, '#080706');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    // back wall panels
    g.save();
    const wallTop = h * 0.14;
    for (let i = 0; i < 9; i++) {
      const x = (i / 9) * w;
      g.fillStyle = i % 2 ? 'rgba(255,240,210,0.012)' : 'rgba(0,0,0,0.1)';
      g.fillRect(x, wallTop, w / 9, h);
    }
    g.strokeStyle = 'rgba(255,235,200,0.028)';
    g.lineWidth = 1;
    for (let i = 0; i <= 9; i++) {
      const x = (i / 9) * w;
      g.beginPath(); g.moveTo(x, wallTop); g.lineTo(x, h); g.stroke();
    }
    // a shelf with dusty jars, far back
    const shelfY = wallTop + 26;
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, shelfY + 16, w, 6);
    for (let i = 0; i < 14; i++) {
      const jx = rand() * w;
      const jw = 12 + rand() * 20;
      const jh = 16 + rand() * 26;
      g.fillStyle = `rgba(120,105,80,${0.05 + rand() * 0.07})`;
      this.roundRect(g, jx, shelfY - jh, jw, jh, 3);
      g.fill();
    }
    g.restore();

    // hanging lamp glow (soft, from above centre)
    const lamp = g.createRadialGradient(w * 0.5, -h * 0.12, 0, w * 0.5, h * 0.45, h * 0.95);
    lamp.addColorStop(0, 'rgba(255,206,140,0.20)');
    lamp.addColorStop(0.35, 'rgba(255,186,110,0.07)');
    lamp.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = lamp;
    g.fillRect(0, 0, w, h);

    // grain/noise
    g.globalAlpha = 0.05;
    for (let i = 0; i < 2600; i++) {
      const x = rand() * w, y = rand() * h;
      g.fillStyle = rand() > 0.5 ? '#fff' : '#000';
      g.fillRect(x, y, 1, 1);
    }
    g.globalAlpha = 1;
    this.bg = cv;
    this.bgScale = 2;
  }

  // ------------------------------------------------------------- bench
  buildBench() {
    const { w, h, dpr } = this;
    const L = this.game.layoutData;
    if (!L) return;
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const stage = this.game.stage || STAGES[0];
    const P = BENCH[stage.bench] || BENCH.slate;
    const rand = mulberry32(4242);
    const f = L.field;
    const backY = L.tableBackY;
    const fw = f.x1 - f.x0;

    // ================= back wall =================
    const wall = g.createLinearGradient(0, 0, 0, backY);
    wall.addColorStop(0, '#171310');
    wall.addColorStop(0.55, '#100d0a');
    wall.addColorStop(1, '#0b0908');
    g.fillStyle = wall;
    g.fillRect(0, 0, w, backY + 2);

    // vertical wall panels
    const panels = Math.max(5, Math.round(w / 220));
    for (let i = 0; i < panels; i++) {
      const x = (i / panels) * w;
      g.fillStyle = i % 2 ? 'rgba(255,240,210,0.012)' : 'rgba(0,0,0,0.12)';
      g.fillRect(x, 0, w / panels, backY);
      g.strokeStyle = 'rgba(255,235,200,0.028)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, backY); g.stroke();
    }

    // far shelf with dusty jars
    const shelfY = backY - 96;
    if (shelfY > 60) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, shelfY + 30, w, 7);
      g.fillStyle = 'rgba(255,235,200,0.03)';
      g.fillRect(0, shelfY + 29, w, 1);
      for (let i = 0; i < 20; i++) {
        const jx = rand() * (w - 40);
        if (Math.abs(jx - L.field.x0 - fw * 0.5) < 120) continue;
        const jw = 14 + rand() * 22;
        const jh = 18 + rand() * 30;
        g.fillStyle = `rgba(140,120,90,${0.035 + rand() * 0.05})`;
        this.roundRect(g, jx, shelfY + 30 - jh, jw, jh, 3);
        g.fill();
        g.fillStyle = `rgba(255,220,170,${0.02 + rand() * 0.03})`;
        g.fillRect(jx + 2, shelfY + 30 - jh + 2, 2, jh - 4);
      }
    }

    // hanging lamp cone (static part)
    const lampX = f.x0 + fw * 0.30;
    const cone = g.createLinearGradient(0, 40, 0, backY + 60);
    cone.addColorStop(0, 'rgba(255,206,140,0.15)');
    cone.addColorStop(0.45, 'rgba(255,196,120,0.07)');
    cone.addColorStop(1, 'rgba(255,190,110,0)');
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(16px)';
    g.beginPath();
    g.moveTo(lampX - 26, 52);
    g.lineTo(lampX + 26, 52);
    g.lineTo(lampX + fw * 0.46, backY + 80);
    g.lineTo(lampX - fw * 0.46, backY + 80);
    g.closePath();
    g.fillStyle = cone;
    g.fill();
    g.filter = 'none';
    g.restore();

    // ================= table surface =================
    const tableGrad = g.createLinearGradient(0, backY, 0, h);
    tableGrad.addColorStop(0, P.rim);
    tableGrad.addColorStop(0.035, P.top);
    tableGrad.addColorStop(0.42, P.top2);
    tableGrad.addColorStop(1, P.edge);
    g.fillStyle = tableGrad;
    g.fillRect(0, backY, w, h - backY);
    // warm bounce from the lamp
    const warm = g.createRadialGradient(w * 0.3, backY + 40, 20, w * 0.32, backY + 120, fw * 0.9);
    warm.addColorStop(0, 'rgba(255,190,120,0.085)');
    warm.addColorStop(0.5, 'rgba(255,170,100,0.028)');
    warm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = warm;
    g.fillRect(0, backY, w, h - backY);

    g.save();
    g.beginPath();
    g.rect(0, backY, w, h - backY);
    g.clip();

    // surface texture
    if (stage.bench === 'wood') {
      for (let i = 0; i < 34; i++) {
        const y = backY + rand() * (h - backY);
        g.strokeStyle = `rgba(20,10,4,${0.05 + rand() * 0.08})`;
        g.lineWidth = 1 + rand() * 3;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x < w; x += 70) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 3.5);
        g.stroke();
      }
    } else if (stage.bench === 'steel' || stage.bench === 'plant') {
      for (let i = 0; i < 420; i++) {
        const y = backY + rand() * (h - backY);
        g.strokeStyle = `rgba(255,255,255,${0.006 + rand() * 0.016})`;
        g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(rand() * w * 0.3, y); g.lineTo(w, y + (rand() - 0.5) * 2); g.stroke();
      }
      for (let i = 0; i < 22; i++) {
        const x = (i / 21) * w;
        for (const yy of [backY + 14, L.floorY - 22]) {
          g.beginPath(); g.arc(x, yy, 2.6, 0, TAU);
          const rg = g.createRadialGradient(x - 1, yy - 1, 0, x, yy, 3);
          rg.addColorStop(0, P.lip); rg.addColorStop(1, 'rgba(0,0,0,0.55)');
          g.fillStyle = rg; g.fill();
        }
      }
    } else if (stage.bench === 'mine') {
      for (let i = 0; i < 140; i++) {
        const x = rand() * w, y = backY + rand() * (h - backY);
        const s = 4 + rand() * 26;
        g.fillStyle = `rgba(${rand() > 0.68 ? '200,180,140' : '24,20,15'},${0.03 + rand() * 0.07})`;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(k * 1.7) * s, y + Math.sin(k * 2.3) * s * 0.62);
        g.closePath(); g.fill();
      }
    } else {
      for (let i = 0; i < 90; i++) {
        const x = rand() * w, y = backY + rand() * (h - backY);
        g.strokeStyle = `rgba(255,255,255,${0.008 + rand() * 0.022})`;
        g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(x, y);
        g.quadraticCurveTo(x + 40, y - 7, x + 90 + rand() * 70, y + (rand() - 0.5) * 8);
        g.stroke();
      }
    }

    // deepen the surface so grains and metal read against it
    g.fillStyle = 'rgba(4,5,7,0.42)';
    g.fillRect(0, backY, w, h - backY);

    // light pool on the table
    const pool = g.createRadialGradient(lampX, backY + 30, 20, lampX, backY + 30, fw * 0.56);
    pool.addColorStop(0, 'rgba(255,214,160,0.11)');
    pool.addColorStop(0.45, 'rgba(255,200,140,0.035)');
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool;
    g.fillRect(0, backY, w, h - backY);

    // engraved work grid on the table
    g.globalAlpha = 0.028;
    g.strokeStyle = '#ffe9c4';
    g.lineWidth = 1;
    const step = Math.max(46, fw / 22);
    for (let x = (lampX % step); x < w; x += step) {
      g.beginPath(); g.moveTo(x, backY + 12); g.lineTo(x, L.floorY - 6); g.stroke();
    }
    for (let y = backY + step; y < L.floorY - 6; y += step) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();

    // ---- back edge rail
    const railH = 14;
    const rail = g.createLinearGradient(0, backY - railH, 0, backY + 2);
    rail.addColorStop(0, 'rgba(0,0,0,0)');
    rail.addColorStop(0.55, P.edge);
    rail.addColorStop(0.86, P.rim);
    rail.addColorStop(1, P.lip);
    g.fillStyle = rail;
    g.fillRect(0, backY - railH, w, railH + 2);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, backY + 2, w, 10);
    const railShadow = g.createLinearGradient(0, backY + 2, 0, backY + 26);
    railShadow.addColorStop(0, 'rgba(0,0,0,0.4)');
    railShadow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = railShadow;
    g.fillRect(0, backY + 2, w, 26);

    // ================= front fascia (bench edge behind the trays) =================
    const fasciaG = g.createLinearGradient(0, L.floorY, 0, h);
    fasciaG.addColorStop(0, P.edge);
    fasciaG.addColorStop(0.16, '#16120e');
    fasciaG.addColorStop(0.7, '#0d0b08');
    fasciaG.addColorStop(1, '#070605');
    g.fillStyle = fasciaG;
    g.fillRect(0, L.floorY + 1, w, h - L.floorY);
    // subtle grain on the fascia
    for (let i = 0; i < 40; i++) {
      const y = L.floorY + 10 + rand() * (h - L.floorY - 20);
      g.strokeStyle = `rgba(255,225,180,${0.006 + rand() * 0.012})`;
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(rand() * w * 0.4, y); g.lineTo(w, y + (rand() - 0.5) * 4); g.stroke();
    }

    // ================= front lip =================
    const lip = g.createLinearGradient(0, L.floorY - 7, 0, L.floorY + 6);
    lip.addColorStop(0, 'rgba(0,0,0,0.35)');
    lip.addColorStop(0.35, P.lip);
    lip.addColorStop(0.55, P.rim);
    lip.addColorStop(0.8, P.edge);
    lip.addColorStop(1, 'rgba(0,0,0,0.9)');
    g.save();
    g.fillStyle = lip;
    g.fillRect(f.x0 - 16, L.floorY - 5, fw + 32, 10);
    g.globalAlpha = 0.5;
    g.fillStyle = 'rgba(255,245,225,0.5)';
    g.fillRect(f.x0 - 16, L.floorY - 5, fw + 32, 1);
    g.restore();
    // fascia shadow under the lip (between bins the fascia is visible)
    const fas = g.createLinearGradient(0, L.floorY + 4, 0, L.floorY + 30);
    fas.addColorStop(0, 'rgba(0,0,0,0.55)');
    fas.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fas;
    g.fillRect(0, L.floorY + 4, w, 26);

    // ================= background props =================
    this.drawProps(g, P, rand, f, backY);

    this.benchCache = cv;
    this.lampX = lampX;
    this.tableBackY = backY;
    this.stageSign = stage.id;
  }

  drawProps(g, P, rand, f, backY) {
    const scale = clamp((f.x1 - f.x0) / 1200, 0.7, 1.25);
    // brass balance scale, back left
    g.save();
    const bx = f.x0 + 74 * scale, by = backY + 6;
    g.globalAlpha = 0.9;
    g.strokeStyle = 'rgba(30,24,18,0.85)';
    g.lineWidth = 3 * scale;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 62 * scale); g.stroke();
    g.strokeStyle = 'rgba(190,150,92,0.55)';
    g.lineWidth = 1.6 * scale;
    g.beginPath(); g.moveTo(bx - 30 * scale, by - 60 * scale); g.lineTo(bx + 30 * scale, by - 60 * scale); g.stroke();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(bx + s * 30 * scale, by - 60 * scale);
      g.lineTo(bx + s * 30 * scale, by - 34 * scale);
      g.stroke();
      g.beginPath();
      g.ellipse(bx + s * 30 * scale, by - 33 * scale, 15 * scale, 4.5 * scale, 0, 0, TAU);
      g.fillStyle = 'rgba(150,120,76,0.35)';
      g.fill();
      g.strokeStyle = 'rgba(210,170,110,0.4)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();

    // wooden crates, back right
    g.save();
    const cx = f.x1 - 80 * scale, cy = backY + 4;
    const crate = (x, y, s, a) => {
      g.fillStyle = `rgba(58,40,26,${a})`;
      this.roundRect(g, x, y - s, s, s, 2); g.fill();
      g.strokeStyle = `rgba(150,110,70,${a * 0.6})`;
      g.lineWidth = 1;
      g.stroke();
      g.beginPath(); g.moveTo(x + 2, y - s * 0.5); g.lineTo(x + s - 2, y - s * 0.5); g.stroke();
      g.beginPath(); g.moveTo(x + s * 0.5, y - s + 2); g.lineTo(x + s * 0.5, y - 2); g.stroke();
    };
    crate(cx, cy, 46 * scale, 0.9);
    crate(cx + 20 * scale, cy, 34 * scale, 0.75);
    crate(cx + 2 * scale, cy - 46 * scale, 30 * scale, 0.8);
    g.restore();

    // chalk notes on the table
    g.save();
    g.globalAlpha = 0.14;
    g.strokeStyle = '#f0e3c6';
    g.lineWidth = 1.4;
    g.font = `600 ${12 * scale}px "IBM Plex Sans KR", sans-serif`;
    const nx = f.x0 + 30, ny = backY + 54 * scale;
    g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + 46 * scale, ny); g.stroke();
    g.beginPath(); g.moveTo(nx, ny + 6); g.lineTo(nx + 30 * scale, ny + 6); g.stroke();
    g.restore();
  }

  initDust() {
    const rand = mulberry32(7);
    this.dust = [];
    for (let i = 0; i < 46; i++) {
      this.dust.push({
        x: rand(), y: rand(), s: 0.6 + rand() * 1.9, sp: 0.08 + rand() * 0.25,
        ph: rand() * TAU, a: 0.12 + rand() * 0.35
      });
    }
  }

  // ------------------------------------------------------------- main draw
  draw(dt) {
    const g = this.ctx;
    const { w, h, dpr } = this;
    const game = this.game;
    this.time += dt;
    const L = game.layoutData;
    if (!L) return;

    if (this.stageSign !== (game.stage && game.stage.id)) {
      this.buildBench();
      this.buildBackground();
    }

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(this.bg, 0, 0, w, h);

    // camera shake
    let sx = 0, sy = 0;
    if (game.shake > 0.01) {
      const m = game.shake;
      sx = (Math.random() - 0.5) * m * 14;
      sy = (Math.random() - 0.5) * m * 14;
    }
    g.save();
    g.translate(sx, sy);

    if (this.benchCache) g.drawImage(this.benchCache, 0, 0, w, h);
    this.drawLamp(g);

    this.drawBins(g);
    this.drawHopper(g);
    this.drawDevices(g, false);       // back layer devices
    this.drawBinsContents(g);
    this.drawParticles(g);
    this.drawDevices(g, true);        // front layer (mesh / rails)
    this.drawTool(g);
    this.drawFX(g);
    g.restore();

    this.drawLight(g);
    this.drawDust(g);
  }

  drawLamp(g) {
    const L = this.game.layoutData;
    if (!this.lampX) return;
    const x = this.lampX;
    const shadeY = 34;
    const flick = 0.9 + Math.sin(this.time * 2.1) * 0.03 + Math.sin(this.time * 7.3) * 0.012;
    g.save();
    // cord
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, shadeY - 16); g.stroke();
    // shade
    const sw = 54, sh = 30;
    const sg = g.createLinearGradient(x - sw / 2, shadeY - sh, x + sw / 2, shadeY);
    sg.addColorStop(0, '#3a3f42');
    sg.addColorStop(0.35, '#22262a');
    sg.addColorStop(0.7, '#14181b');
    sg.addColorStop(1, '#0c0f11');
    g.beginPath();
    g.moveTo(x - 12, shadeY - sh);
    g.lineTo(x + 12, shadeY - sh);
    g.lineTo(x + sw / 2, shadeY);
    g.lineTo(x - sw / 2, shadeY);
    g.closePath();
    g.fillStyle = sg;
    g.fill();
    g.strokeStyle = 'rgba(220,200,160,0.22)';
    g.lineWidth = 1;
    g.stroke();
    // inner rim
    g.beginPath();
    g.ellipse(x, shadeY, sw / 2, 4, 0, 0, TAU);
    g.fillStyle = '#0a0c0d';
    g.fill();
    // bulb
    g.globalCompositeOperation = 'lighter';
    const bg = g.createRadialGradient(x, shadeY + 2, 0, x, shadeY + 2, 34);
    bg.addColorStop(0, `rgba(255,226,170,${0.55 * flick})`);
    bg.addColorStop(0.4, `rgba(255,190,110,${0.16 * flick})`);
    bg.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = bg;
    g.beginPath(); g.arc(x, shadeY + 2, 34, 0, TAU); g.fill();
    g.beginPath(); g.arc(x, shadeY + 1, 4.6, 0, TAU);
    g.fillStyle = `rgba(255,245,220,${0.95 * flick})`;
    g.fill();
    g.restore();
  }

  // ------------------------------------------------------------- bins
  drawBins(g) {
    const game = this.game, L = game.layoutData;
    const stage = game.stage;
    const P = BENCH[stage.bench] || BENCH.slate;
    for (const b of game.bins) {
      const x0 = b.x0, x1 = b.x1, y0 = L.floorY, y1 = b.y1;
      const cw = x1 - x0;
      const mat = MATERIALS[b.mat];
      const plateY = y1 - b.plateH;
      const wallT = clamp(cw * 0.05, 5, 11);

      g.save();
      // ---- outer frame (inset into the bench)
      const frame = g.createLinearGradient(0, y0 - 6, 0, y1);
      frame.addColorStop(0, '#20262b');
      frame.addColorStop(0.06, '#14181c');
      frame.addColorStop(0.5, '#0a0908');
      frame.addColorStop(1, '#050404');
      g.fillStyle = frame;
      this.roundRect(g, x0 - 1, y0 - 6, cw + 2, y1 - y0 + 6, 4);
      g.fill();
      // thin metal highlight along the rim
      g.strokeStyle = 'rgba(190,205,220,0.22)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0 + 1, y0 - 5.5);
      g.lineTo(x1 - 1, y0 - 5.5);
      g.stroke();

      // ---- cavity back wall (deeper at the top, bounce light at the bottom)
      const cg = g.createLinearGradient(0, y0, 0, plateY);
      cg.addColorStop(0, '#060505');
      cg.addColorStop(0.22, '#100d0b');
      cg.addColorStop(0.72, '#1b1612');
      cg.addColorStop(1, '#241c15');
      g.fillStyle = cg;
      g.fillRect(x0 + wallT, y0 + 2, cw - wallT * 2, plateY - y0 - 2);

      // ---- inner side walls (trapezoid, catches the light)
      for (const side of [0, 1]) {
        const xs = side ? x1 - wallT : x0;
        const xe = side ? x1 : x0 + wallT;
        const wg = g.createLinearGradient(xs, 0, xe, 0);
        if (side) {
          wg.addColorStop(0, 'rgba(90,82,70,0.22)');
          wg.addColorStop(0.4, 'rgba(40,35,29,0.4)');
          wg.addColorStop(1, 'rgba(0,0,0,0.55)');
        } else {
          wg.addColorStop(0, 'rgba(0,0,0,0.55)');
          wg.addColorStop(0.6, 'rgba(40,35,29,0.4)');
          wg.addColorStop(1, 'rgba(110,100,84,0.24)');
        }
        g.beginPath();
        g.moveTo(xs, y0 + 1);
        g.lineTo(xe, y0 + 6);
        g.lineTo(xe, plateY);
        g.lineTo(xs, plateY);
        g.closePath();
        g.fillStyle = wg;
        g.fill();
      }

      // ceiling shadow inside the mouth
      const mg = g.createLinearGradient(0, y0, 0, y0 + 34);
      mg.addColorStop(0, 'rgba(0,0,0,0.85)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = mg;
      g.fillRect(x0 + wallT, y0 + 2, cw - wallT * 2, 34);

      // glass sheen
      const gl = g.createLinearGradient(x0, y0, x0 + cw * 0.7, plateY);
      gl.addColorStop(0, 'rgba(255,255,255,0.05)');
      gl.addColorStop(0.25, 'rgba(255,255,255,0.012)');
      gl.addColorStop(0.6, 'rgba(255,255,255,0)');
      g.fillStyle = gl;
      g.fillRect(x0 + wallT, y0 + 2, cw - wallT * 2, plateY - y0 - 2);

      // material-coloured bounce at the bottom
      const bl = g.createRadialGradient((x0 + x1) / 2, plateY - 4, 2, (x0 + x1) / 2, plateY - 4, cw * 0.55);
      bl.addColorStop(0, mat.pal.mid + '2e');
      bl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = bl;
      g.fillRect(x0 + wallT, plateY - 64, cw - wallT * 2, 64);

      // ---- tray floor lip (behind the plate)
      const fl = g.createLinearGradient(0, plateY - 8, 0, plateY);
      fl.addColorStop(0, 'rgba(0,0,0,0)');
      fl.addColorStop(1, 'rgba(0,0,0,0.65)');
      g.fillStyle = fl;
      g.fillRect(x0 + wallT, plateY - 8, cw - wallT * 2, 8);

      // ---- frame edges
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      g.lineWidth = 1.4;
      this.roundRect(g, x0 + wallT, y0 + 2, cw - wallT * 2, plateY - y0 - 2, 2);
      g.stroke();
      g.strokeStyle = 'rgba(255,235,200,0.10)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x0 + wallT + 1, y0 + 2.5);
      g.lineTo(x0 + cw - wallT - 1, y0 + 2.5);
      g.stroke();

      // ---- mouth accent: the target material colour, glowing softly
      const acc = g.createLinearGradient(x0, 0, x1, 0);
      acc.addColorStop(0, 'rgba(0,0,0,0)');
      acc.addColorStop(0.5, mat.pal.hi);
      acc.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = b.flash > 0 ? 0.55 + b.flash * 0.45 : (b.full ? 0.65 : 0.34);
      g.fillStyle = acc;
      g.fillRect(x0 + wallT + 2, y0 - 1, cw - wallT * 2 - 4, 2);
      g.globalAlpha = 1;

      // ---- lid bar when the tray is full
      if (b.full) {
        g.save();
        const ly = y0 - 0.5;
        const lg = g.createLinearGradient(0, ly - 3, 0, ly + 3);
        lg.addColorStop(0, 'rgba(230,220,200,0.55)');
        lg.addColorStop(0.5, 'rgba(120,115,105,0.9)');
        lg.addColorStop(1, 'rgba(40,38,34,0.95)');
        g.fillStyle = lg;
        this.roundRect(g, x0 + 2, ly - 3, cw - 4, 6, 3);
        g.fill();
        g.strokeStyle = 'rgba(255,225,170,0.45)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x0 + 4, ly - 2.5); g.lineTo(x1 - 4, ly - 2.5); g.stroke();
        g.restore();
      }

      // ---- corner rivets on the frame
      g.fillStyle = 'rgba(210,190,150,0.18)';
      for (const rx of [x0 + 3, x1 - 3]) {
        for (const ry of [y0 + 1, y1 - 3]) {
          g.beginPath(); g.arc(rx, ry, 1.3, 0, TAU); g.fill();
        }
      }

      // ---- full / flash glow
      if (b.full) {
        g.globalCompositeOperation = 'lighter';
        const fg = g.createLinearGradient(0, y0 - 6, 0, y0 + 30);
        fg.addColorStop(0, 'rgba(255,196,110,0.22)');
        fg.addColorStop(1, 'rgba(255,196,110,0)');
        g.fillStyle = fg;
        g.fillRect(x0, y0 - 6, cw, 36);
        g.globalCompositeOperation = 'source-over';
      }
      if (b.flash > 0) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = b.flash * 0.5;
        const flg = g.createLinearGradient(0, y0, 0, plateY);
        flg.addColorStop(0, 'rgba(255,235,190,0.9)');
        flg.addColorStop(1, 'rgba(255,200,120,0)');
        g.fillStyle = flg;
        g.fillRect(x0, y0, cw, plateY - y0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
    }
  }

  drawBinsContents(g) {
    const game = this.game, L = game.layoutData;
    for (const b of game.bins) {
      const mat = MATERIALS[b.mat];
      const cw = b.x1 - b.x0;
      const y1 = b.y1;
      const ph = b.plateH;
      const py = y1 - ph;
      const narrow = cw < 130;
      const pad = narrow ? 6 : 10;

      // plate
      const pg = g.createLinearGradient(0, py, 0, y1);
      pg.addColorStop(0, '#5b4c39');
      pg.addColorStop(0.12, '#3a3025');
      pg.addColorStop(0.55, '#241e18');
      pg.addColorStop(1, '#120f0a');
      g.fillStyle = pg;
      this.roundRect(g, b.x0 + 1, py, cw - 2, ph + 1, 3);
      g.fill();
      // top highlight + brass inlay
      g.strokeStyle = 'rgba(255,235,200,0.22)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(b.x0 + 3, py + 0.5); g.lineTo(b.x1 - 3, py + 0.5); g.stroke();
      g.strokeStyle = 'rgba(216,169,81,0.32)';
      g.lineWidth = 1;
      this.roundRect(g, b.x0 + 2.5, py + 2.5, cw - 5, ph - 4, 2.5);
      g.stroke();

      const fs = clamp(cw * 0.082, 8, 12);
      const label = game.lang === 'en' ? (b.def.label.en || mat.name.en) : (b.def.label.kr || mat.name.kr);

      g.save();
      g.font = `600 ${fs}px "IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
      g.textBaseline = 'middle';
      const iconX = b.x0 + pad;
      const iconY = py + (narrow ? 9 : 10);
      g.save();
      g.translate(iconX + 3.5, iconY);
      g.scale(0.62 / Math.max(1, this.spriteScale || 1), 0.62 / Math.max(1, this.spriteScale || 1));
      const spr = this.sprites[b.mat][0];
      g.drawImage(spr, -spr._pad, -spr._pad, spr._pad * 2, spr._pad * 2);
      g.restore();
      g.fillStyle = 'rgba(246,236,214,0.96)';
      g.fillText(label, iconX + (narrow ? 10 : 12), iconY + 0.5);

      if (!narrow) {
        g.textAlign = 'right';
        g.font = `600 ${fs - 0.5}px "IBM Plex Sans KR",sans-serif`;
        g.fillStyle = b.full ? 'rgba(255,196,110,0.95)' : 'rgba(226,206,170,0.6)';
        g.fillText(b.full ? `${b.count} · ${game.lang === 'en' ? 'FULL' : '가득'}` : `${b.count}`, b.x1 - pad, iconY + 0.5);
      } else if (b.count > 0) {
        g.textAlign = 'right';
        g.font = `500 ${fs - 1}px "IBM Plex Sans KR",sans-serif`;
        g.fillStyle = 'rgba(196,182,156,0.6)';
        g.fillText(`${b.count}`, b.x1 - pad, iconY + 0.5);
      }
      g.restore();

      // purity bar
      const bx = b.x0 + pad, bw = cw - pad * 2, by = py + (narrow ? 17 : 19);
      g.save();
      g.fillStyle = 'rgba(255,255,255,0.06)';
      this.roundRect(g, bx, by, bw, 4, 2); g.fill();
      const grade = gradeFor(b.purity, game.hasSeal);
      if (b.count > 0) {
        g.fillStyle = grade.color;
        g.globalAlpha = 0.92;
        this.roundRect(g, bx, by, Math.max(3, bw * b.purity), 4, 2); g.fill();
        g.globalAlpha = 1;
      }
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(bx + bw * 0.9, by - 1, 1, 6);
      if (b.count > 0 && b.purity >= 0.9) {
        g.font = `700 ${narrow ? 8 : 9}px "IBM Plex Sans KR",sans-serif`;
        g.fillStyle = grade.color;
        g.textAlign = 'right';
        g.fillText(grade.key, b.x1 - pad, by - (narrow ? 6 : 7));
      }
      g.restore();
    }
  }

  // ------------------------------------------------------------- hopper
  drawHopper(g) {
    const game = this.game, L = game.layoutData;
    const hp = game.hopper;
    if (!hp) return;
    const S = L.scale || 1;
    const cx = hp.x;
    const top = L.field.y0 - 2;
    const spoutY = L.tableBackY - 26;
    const hh = Math.max(60 * S, spoutY - top - 26);
    const wTop = 112 * S, wBot = 22 * S;
    const botY = top + hh;

    g.save();
    // beam
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(cx - 74, top + 6, 148, 9);
    const beam = g.createLinearGradient(0, top + 6, 0, top + 15);
    beam.addColorStop(0, '#4a3a28');
    beam.addColorStop(0.5, '#2e2318');
    beam.addColorStop(1, '#1a130c');
    g.fillStyle = beam;
    g.fillRect(cx - 74, top + 6, 148, 9);
    // chains
    g.strokeStyle = 'rgba(190,170,140,0.35)';
    g.lineWidth = 1.2;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * 34, top + 15);
      g.lineTo(cx + s * 40, top + hh * 0.4);
      g.stroke();
    }

    // funnel body
    const body = g.createLinearGradient(cx - wTop / 2, top, cx + wTop / 2, botY);
    body.addColorStop(0, 'rgba(96,68,40,0.98)');
    body.addColorStop(0.35, 'rgba(68,46,27,0.99)');
    body.addColorStop(1, 'rgba(36,24,14,1)');
    g.beginPath();
    g.moveTo(cx - wTop / 2, top + 16);
    g.lineTo(cx + wTop / 2, top + 16);
    g.lineTo(cx + wBot, botY);
    g.lineTo(cx - wBot, botY);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.18)';
    g.lineWidth = 1.2;
    g.stroke();
    // top rim
    g.fillStyle = '#5a412a';
    this.roundRect(g, cx - wTop / 2 - 4, top + 10, wTop + 8, 8, 3);
    g.fill();
    g.strokeStyle = 'rgba(255,225,180,0.22)';
    g.stroke();

    // metal bands
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const y = top + 16 + (hh - 16) * t;
      const ww = wTop + (wBot * 2 - wTop) * t;
      g.strokeStyle = 'rgba(0,0,0,0.4)';
      g.lineWidth = 6;
      g.beginPath(); g.moveTo(cx - ww / 2, y); g.lineTo(cx + ww / 2, y); g.stroke();
      g.strokeStyle = 'rgba(216,169,81,0.30)';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(cx - ww / 2, y - 1); g.lineTo(cx + ww / 2, y - 1); g.stroke();
    }
    // left highlight
    g.beginPath();
    g.moveTo(cx - wTop / 2 + 7, top + 18);
    g.lineTo(cx - wTop / 2 + 14, top + 18);
    g.lineTo(cx - wBot + 3, botY - 3);
    g.lineTo(cx - wBot - 2, botY - 3);
    g.closePath();
    g.fillStyle = 'rgba(255,225,180,0.08)';
    g.fill();

    // grain mass inside
    const fill = clamp(hp.remaining / Math.max(1, hp.total), 0, 1);
    if (fill > 0.02) {
      const t = 0.2 + (1 - fill) * 0.62;
      const y = top + 16 + (hh - 16) * t;
      const ww = wTop + (wBot * 2 - wTop) * t;
      g.save();
      g.beginPath();
      g.moveTo(cx - wTop / 2, top + 16); g.lineTo(cx + wTop / 2, top + 16);
      g.lineTo(cx + wBot, botY); g.lineTo(cx - wBot, botY); g.closePath();
      g.clip();
      const mg = g.createLinearGradient(0, y, 0, botY);
      mg.addColorStop(0, 'rgba(196,146,86,0.72)');
      mg.addColorStop(1, 'rgba(112,74,36,0.9)');
      g.fillStyle = mg;
      g.beginPath();
      g.moveTo(cx - ww / 2, y);
      for (let x = cx - ww / 2; x <= cx + ww / 2; x += 7) {
        g.lineTo(x, y + Math.sin(x * 0.32 + this.time * 2.2) * 2 + Math.sin(x * 0.11) * 1.4);
      }
      g.lineTo(cx + wBot, botY);
      g.lineTo(cx - wBot, botY);
      g.closePath();
      g.fill();
      // grain speckles
      for (let i = 0; i < 26; i++) {
        const gx = cx + (Math.random() - 0.5) * ww * 0.8;
        const gy = y + Math.random() * (botY - y);
        g.fillStyle = Math.random() > 0.5 ? 'rgba(240,200,140,0.35)' : 'rgba(90,58,26,0.35)';
        g.fillRect(gx, gy, 2, 1.4);
      }
      g.restore();
    }

    // spout
    g.fillStyle = '#241809';
    this.roundRect(g, cx - wBot - 3, botY - 3, wBot * 2 + 6, 12, 2);
    g.fill();
    g.strokeStyle = 'rgba(216,169,81,0.4)';
    g.lineWidth = 1;
    g.stroke();
    // pour glow
    if (hp.active && hp.remaining > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const pgl = g.createLinearGradient(0, botY, 0, botY + 60);
      pgl.addColorStop(0, 'rgba(255,205,140,0.20)');
      pgl.addColorStop(1, 'rgba(255,205,140,0)');
      g.fillStyle = pgl;
      g.fillRect(cx - 14, botY, 28, 60);
      g.restore();
    }
    g.restore();
  }

  // ------------------------------------------------------------- particles
  drawParticles(g) {
    const game = this.game;
    const ps = game.world.particles;
    const L = game.layoutData;
    const sprites = this.sprites;
    const y0 = L.field.y0 - 60, y1 = L.field.y1 + 20;
    // glow pass for valuables
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.glow && !p.cracked) continue;
      if (p.y < y0 || p.y > y1) continue;
      const s = p.r * (p.glow ? 6.5 : 0);
      if (s > 0) {
        g.globalAlpha = p.glow * 0.5;
        g.drawImage(this.glow, p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    g.globalAlpha = 1;

    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.y < y0 || p.y > y1) continue;
      if (p.x < L.field.x0 - 40 || p.x > L.field.x1 + 40) continue;
      const set = sprites[p.mat];
      if (!set) continue;
      let idx = 0;
      if (set.length > 1) {
        const a = p.angle % TAU;
        idx = Math.round((a < 0 ? a + TAU : a) / TAU * set.length) % set.length;
      }
      const sp = set[idx];
      const size = sp._pad * 2;
      if (p.cracked) {
        g.globalAlpha = 0.55;
      }
      g.drawImage(sp, p.x - sp._pad, p.y - sp._pad, size, size);
      if (p.cracked) g.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------- devices
  drawDevices(g, front) {
    const game = this.game;
    for (const d of game.devices) {
      if (!d.owned) continue;
      if (front !== (d.id === 'sieve' || d.id === 'magnet' || d.id === 'ramp')) continue;
      switch (d.id) {
        case 'blower': this.drawBlower(g, d); break;
        case 'sieve': this.drawSieve(g, d); break;
        case 'magnet': this.drawMagnet(g, d); break;
        case 'ramp': this.drawRamp(g, d); break;
      }
    }
  }

  drawDeviceBase(g, x, y, w, h) {
    g.save();
    const bg = g.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, 'rgba(70,76,82,0.95)');
    bg.addColorStop(1, 'rgba(26,30,34,0.98)');
    g.fillStyle = bg;
    this.roundRect(g, x - w / 2, y, w, h, 5);
    g.fill();
    g.strokeStyle = 'rgba(200,220,235,0.16)';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  }

  drawBlower(g, d) {
    const L = this.game.layoutData;
    const S = L.scale || 1;
    const y = L.floorY - 6 * S;
    const x = d.x;
    const dir = d.dir;
    const on = d.on && d.level > 0;
    const w = 54 * S, h = 40 * S;
    const baseY = y;
    // base plate
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.5)';
    this.roundRect(g, x - w / 2 - 4, baseY - 5, w + 8, 7, 2);
    g.fill();
    const bg = g.createLinearGradient(0, baseY - h, 0, baseY);
    bg.addColorStop(0, 'rgba(78,86,94,0.98)');
    bg.addColorStop(0.5, 'rgba(48,55,62,0.99)');
    bg.addColorStop(1, 'rgba(24,29,33,1)');
    g.fillStyle = bg;
    this.roundRect(g, x - w / 2, baseY - h, w, h, 5 * S);
    g.fill();
    g.strokeStyle = 'rgba(200,220,235,0.18)';
    g.lineWidth = 1;
    g.stroke();
    // top vent slots
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 2 * S;
    for (let i = 0; i < 3; i++) {
      const yy = baseY - h + 7 * S + i * 5 * S;
      g.beginPath(); g.moveTo(x - w * 0.32, yy); g.lineTo(x + w * 0.32, yy); g.stroke();
    }
    // fan
    const fx = x + dir * (w * 0.18), fy = baseY - h * 0.5;
    const fr = h * 0.34;
    g.beginPath(); g.arc(fx, fy, fr, 0, TAU);
    g.fillStyle = '#0e1215'; g.fill();
    g.strokeStyle = 'rgba(180,200,215,0.35)'; g.lineWidth = 1.4; g.stroke();
    const spin = on ? this.time * 18 : 0;
    g.save();
    g.translate(fx, fy); g.rotate(spin);
    for (let i = 0; i < 4; i++) {
      g.rotate(TAU / 4);
      g.beginPath();
      g.moveTo(0, 0); g.quadraticCurveTo(fr * 0.6, -fr * 0.35, fr * 0.95, -fr * 0.15);
      g.quadraticCurveTo(fr * 0.55, fr * 0.3, 0, 0);
      g.fillStyle = on ? 'rgba(190,215,230,0.8)' : 'rgba(120,135,145,0.45)';
      g.fill();
    }
    g.restore();
    g.beginPath(); g.arc(fx, fy, fr * 0.18, 0, TAU);
    g.fillStyle = 'rgba(210,225,235,0.5)'; g.fill();
    // nozzle
    g.save();
    g.translate(x + dir * (w / 2 - 1), fy);
    g.rotate(dir > 0 ? 0 : Math.PI);
    g.beginPath();
    g.moveTo(0, -h * 0.22); g.lineTo(16 * S, -h * 0.3); g.lineTo(16 * S, h * 0.3); g.lineTo(0, h * 0.22);
    g.closePath();
    g.fillStyle = '#2b3238'; g.fill();
    g.strokeStyle = 'rgba(190,210,225,0.35)'; g.lineWidth = 1; g.stroke();
    g.beginPath();
    g.ellipse(16 * S, 0, 2.2 * S, h * 0.28, 0, 0, TAU);
    g.fillStyle = on ? 'rgba(150,210,235,0.5)' : 'rgba(80,90,98,0.6)'; g.fill();
    g.restore();
    // status LED
    g.beginPath(); g.arc(x + dir * (w / 2 - 8), baseY - h + 6, 2, 0, TAU);
    g.fillStyle = on ? '#8fe0ff' : '#3c464e'; g.fill();
    g.restore();
    // streamlines
    if (on) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const len = 210 * S;
      for (let i = 0; i < 8; i++) {
        const ph = (this.time * 1.5 + i * 0.31) % 1;
        const yy = fy - h * 0.28 + i * (h * 0.075) + Math.sin(this.time * 3 + i) * 2;
        const xx = x + dir * (w * 0.5 + 12 + ph * len);
        const alpha = Math.sin(ph * Math.PI) * 0.20;
        g.strokeStyle = `rgba(200,230,245,${alpha})`;
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(xx, yy);
        g.bezierCurveTo(xx + dir * 24, yy - 6, xx + dir * 52, yy + 6, xx + dir * 80, yy);
        g.stroke();
      }
      g.restore();
    }
  }

  drawSieve(g, d) {
    const L = this.game.layoutData;
    const S = L.scale || 1;
    const x = d.x, y = d.y;
    const w = d.width, h = 20 * S;
    const osc = d.on ? Math.sin(this.time * 34) * 2.4 : 0;
    const topY = y + osc;
    // suspension chains
    g.save();
    g.strokeStyle = 'rgba(190,175,145,0.30)';
    g.lineWidth = 1.2;
    const ceil = L.tableBackY - 10;
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + sgn * (w * 0.36), topY - h * 0.5);
      g.lineTo(x + sgn * (w * 0.30), ceil);
      g.stroke();
    }
    g.restore();
    // outer frame
    const fg = g.createLinearGradient(0, topY - h / 2, 0, topY + h / 2);
    fg.addColorStop(0, 'rgba(126,104,72,0.98)');
    fg.addColorStop(0.35, 'rgba(84,66,44,0.99)');
    fg.addColorStop(1, 'rgba(40,30,20,1)');
    g.fillStyle = fg;
    this.roundRect(g, x - w / 2, topY - h / 2, w, h, 4);
    g.fill();
    g.strokeStyle = 'rgba(255,225,180,0.18)';
    g.lineWidth = 1;
    g.stroke();
    // mesh window
    g.save();
    g.beginPath();
    this.roundRect(g, x - w / 2 + 5, topY - h / 2 + 3.5, w - 10, h - 7, 2.5);
    g.fillStyle = 'rgba(8,10,12,0.85)';
    g.fill();
    g.clip();
    const step = 8 * S;
    const shift = d.on ? (this.time * 24) % step : 0;
    g.strokeStyle = 'rgba(196,214,228,0.5)';
    g.lineWidth = 1;
    for (let gx = -w / 2 + shift; gx < w / 2; gx += step) {
      g.beginPath(); g.moveTo(x + gx, topY - h / 2); g.lineTo(x + gx, topY + h / 2); g.stroke();
    }
    g.strokeStyle = 'rgba(170,190,205,0.3)';
    for (let gy = topY - h / 2; gy < topY + h / 2; gy += 4.5) {
      g.beginPath(); g.moveTo(x - w / 2, gy); g.lineTo(x + w / 2, gy); g.stroke();
    }
    g.restore();
    // side posts + motor
    g.fillStyle = 'rgba(52,42,30,1)';
    this.roundRect(g, x - w / 2 - 9 * S, topY - h * 0.7, 9 * S, h * 1.4, 3);
    g.fill();
    g.fillStyle = 'rgba(58,64,70,1)';
    this.roundRect(g, x + w / 2, topY - h * 0.72, 13 * S, h * 1.44, 3);
    g.fill();
    g.beginPath(); g.arc(x + w / 2 + 6.5 * S, topY, 2.2, 0, TAU);
    g.fillStyle = d.on ? 'rgba(130,230,190,0.9)' : 'rgba(110,120,130,0.6)';
    g.fill();
    // vibration ticks
    if (d.on) {
      g.strokeStyle = 'rgba(255,225,180,0.18)';
      g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.moveTo(x + i * 9 * S, topY + h * 0.75);
        g.lineTo(x + i * 9 * S + 3, topY + h * 0.75 + 5);
        g.stroke();
      }
    }
  }

  drawMagnet(g, d) {
    const x = d.x, y = d.y;
    const dir = d.dir;
    const railLen = d.railLen;
    const on = d.on && d.level > 0;
    // rail
    g.save();
    const rx0 = x, rx1 = x + dir * railLen;
    const rg = g.createLinearGradient(0, y - 3, 0, y + 4);
    rg.addColorStop(0, 'rgba(190,205,220,0.55)');
    rg.addColorStop(1, 'rgba(50,60,70,0.85)');
    g.strokeStyle = rg;
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(rx0, y); g.lineTo(rx1, y); g.stroke();
    if (on) {
      g.globalCompositeOperation = 'lighter';
      const t = (this.time * 1.4) % 1;
      for (let i = 0; i < 3; i++) {
        const p = ((t + i / 3) % 1);
        const cx = x + dir * railLen * p;
        g.fillStyle = `rgba(120,200,255,${0.35 * (1 - p)})`;
        g.beginPath(); g.arc(cx, y, 2.4, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    // coil
    const cw = 40, ch = 34;
    this.drawDeviceBase(g, x, y - ch / 2, cw, ch);
    g.save();
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.ellipse(x, y - ch / 2 + 6 + i * 5.5, cw / 2 - 5, 3.6, 0, 0, TAU);
      g.strokeStyle = on ? 'rgba(226,164,84,0.85)' : 'rgba(150,120,90,0.5)';
      g.lineWidth = 2.4;
      g.stroke();
    }
    if (on) {
      g.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + Math.sin(this.time * 6) * 0.2;
      const gl = g.createRadialGradient(x, y, 0, x, y, 34);
      gl.addColorStop(0, `rgba(120,200,255,${0.4 * pulse})`);
      gl.addColorStop(1, 'rgba(120,200,255,0)');
      g.fillStyle = gl;
      g.beginPath(); g.arc(x, y, 34, 0, TAU); g.fill();
      // field arcs
      for (let i = 0; i < 3; i++) {
        const r = 46 + i * 26 + Math.sin(this.time * 3 + i) * 3;
        g.strokeStyle = `rgba(130,200,255,${0.16 - i * 0.04})`;
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(x, y, r, r * 0.42, 0, 0, TAU);
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    // status light
    g.beginPath();
    g.arc(x + cw / 2 - 6, y - ch / 2 + 5, 2, 0, TAU);
    g.fillStyle = on ? '#7fe3ff' : '#3c464e';
    g.fill();
  }

  drawRamp(g, d) {
    const x = d.x, y = d.y;
    const len = d.length;
    const ang = d.angle;
    const on = d.on && d.level > 0;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    const h = 12;
    const jitter = on ? Math.sin(this.time * 40) * 0.8 : 0;
    g.translate(0, jitter);
    const bg = g.createLinearGradient(0, -h / 2, 0, h / 2);
    bg.addColorStop(0, 'rgba(96,88,76,0.98)');
    bg.addColorStop(0.4, 'rgba(64,58,50,0.98)');
    bg.addColorStop(1, 'rgba(32,28,24,0.99)');
    this.roundRect(g, -len / 2, -h / 2, len, h, 4);
    g.fillStyle = bg;
    g.fill();
    g.strokeStyle = 'rgba(255,225,180,0.14)';
    g.lineWidth = 1;
    g.stroke();
    // rollers
    for (let i = 0; i < len / 16; i++) {
      const rx = -len / 2 + 9 + i * 16;
      g.beginPath();
      g.arc(rx, 0, 2.1, 0, TAU);
      g.fillStyle = 'rgba(210,200,180,0.35)';
      g.fill();
    }
    if (on) {
      g.strokeStyle = 'rgba(140,230,210,0.28)';
      g.lineWidth = 1;
      const t = (this.time * 60) % 16;
      for (let i = -len / 2; i < len / 2; i += 16) {
        g.beginPath(); g.moveTo(i + t, -h / 2 + 1); g.lineTo(i + t, h / 2 - 1); g.stroke();
      }
    }
    g.restore();
  }

  // ------------------------------------------------------------- tool
  drawTool(g) {
    const t = this.game.tool;
    if (!t) return;
    const S = (this.game.layoutData && this.game.layoutData.scale) || 1;
    const x = t.x, y = t.y;
    g.save();
    if (t.id === 'spatula') {
      // handle
      g.save();
      g.translate(x, y);
      g.rotate(t.angle);
      const hg = g.createLinearGradient(0, -4, 0, 4);
      hg.addColorStop(0, '#d9d3c6'); hg.addColorStop(0.5, '#8d8778'); hg.addColorStop(1, '#4c473e');
      this.roundRect(g, -t.len - 8, -4.5, t.len, 9, 4.5);
      g.fillStyle = hg; g.fill();
      // blade
      const bl = 40, bw = 30;
      g.beginPath();
      g.moveTo(-8, -4);
      g.quadraticCurveTo(bl - 26, -bw / 2 - 6, bl - 12, -bw / 2);
      g.quadraticCurveTo(bl - 2, -bw / 2 + 2, bl, -4);
      g.quadraticCurveTo(bl - 2, bw / 2 - 2, bl - 12, bw / 2);
      g.quadraticCurveTo(bl - 26, bw / 2 + 6, -8, 4);
      g.closePath();
      const bg2 = g.createLinearGradient(-8, -bw / 2, bl, bw / 2);
      bg2.addColorStop(0, '#b6c2c4');
      bg2.addColorStop(0.5, '#7d8a8c');
      bg2.addColorStop(1, '#4e5a5c');
      g.fillStyle = bg2;
      g.fill();
      g.strokeStyle = 'rgba(240,250,250,0.35)'; g.lineWidth = 1; g.stroke();
      g.restore();
    } else if (t.id === 'paddle') {
      g.save();
      g.translate(x, y);
      g.rotate(t.angle);
      const hg = g.createLinearGradient(0, -3, 0, 3);
      hg.addColorStop(0, '#2f3a40'); hg.addColorStop(1, '#141b1f');
      this.roundRect(g, -t.len, -3.5, t.len, 7, 3.5);
      g.fillStyle = hg; g.fill();
      const pr = 5 + 13;
      g.beginPath();
      g.ellipse(6, 0, 22, 15, 0, 0, TAU);
      const pg = g.createRadialGradient(0, -4, 2, 4, 0, 24);
      pg.addColorStop(0, '#6ee7d6');
      pg.addColorStop(0.6, '#2b8f88');
      pg.addColorStop(1, '#123c3c');
      g.fillStyle = pg; g.fill();
      g.strokeStyle = 'rgba(160,255,240,0.5)'; g.lineWidth = 1; g.stroke();
      g.restore();
    } else {
      // chopsticks: two tapered sticks, tips at the cursor
      const gap = (t.pinch ? 3.5 : t.gap) * S;
      const rot = t.angle;
      const spread = t.pinch ? 0.02 : 0.075;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const tipX = x + side * gap * 0.5 + Math.cos(rot + Math.PI / 2) * side * gap * 0.5;
        const tipY = y + Math.sin(rot + Math.PI / 2) * side * gap * 0.5;
        const bx = tipX + Math.cos(rot) * t.len * S;
        const by = tipY + Math.sin(rot) * t.len * S;
        const ang = Math.atan2(by - tipY, bx - tipX);
        g.save();
        g.translate((tipX + bx) / 2, (tipY + by) / 2);
        g.rotate(ang);
        const L = t.len * S;
        const wTip = t.thick * 0.45 * S, wGrip = t.thick * S;
        const woodId = t.id === 'bamboo';
        const wg = g.createLinearGradient(0, -wGrip, 0, wGrip);
        if (woodId) {
          wg.addColorStop(0, '#c9a46a'); wg.addColorStop(0.35, '#a07c46'); wg.addColorStop(1, '#5f4523');
        } else {
          wg.addColorStop(0, '#e3cda2'); wg.addColorStop(0.4, '#c3a678'); wg.addColorStop(1, '#7e6440');
        }
        g.beginPath();
        g.moveTo(-L / 2 - 4, -wGrip);
        g.lineTo(L / 2, -wTip);
        g.lineTo(L / 2, wTip);
        g.lineTo(-L / 2 - 4, wGrip);
        g.closePath();
        g.fillStyle = wg;
        g.fill();
        g.strokeStyle = 'rgba(40,26,10,0.45)'; g.lineWidth = 0.6; g.stroke();
        // tip shine
        g.beginPath();
        g.moveTo(L / 2 - 10, -wTip * 0.6);
        g.lineTo(L / 2 - 1, -wTip * 0.2);
        g.strokeStyle = 'rgba(255,245,220,0.5)'; g.lineWidth = 0.8; g.stroke();
        g.restore();
      }
      // grip band
      g.save();
      g.translate(x + Math.cos(rot) * (t.len - 14) * S, y + Math.sin(rot) * (t.len - 14) * S);
      g.rotate(rot);
      g.fillStyle = 'rgba(30,20,10,0.55)';
      this.roundRect(g, -9 * S, -(t.thick + 2.2) * S, 18 * S, (t.thick * 2 + 4.4) * S, 3);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  // ------------------------------------------------------------- fx
  drawFX(g) {
    const game = this.game;
    const fx = game.fx;
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      const t = f.t / f.life;
      if (t >= 1) { fx.splice(i, 1); continue; }
      switch (f.type) {
        case 'ring': {
          const r = f.r0 + (f.r1 - f.r0) * (1 - Math.pow(1 - t, 2));
          g.beginPath();
          g.arc(f.x, f.y, r, 0, TAU);
          g.strokeStyle = `rgba(255,226,170,${(1 - t) * 0.55})`;
          g.lineWidth = 2 + (1 - t) * 4;
          g.stroke();
          g.beginPath();
          g.arc(f.x, f.y, r * 0.82, 0, TAU);
          g.strokeStyle = `rgba(255,255,255,${(1 - t) * 0.22})`;
          g.lineWidth = 1.2;
          g.stroke();
          break;
        }
        case 'spark': {
          const px = f.x + f.vx * t * f.life;
          const py = f.y + f.vy * t * f.life + 300 * t * t * f.life;
          const a = 1 - t;
          g.globalAlpha = a;
          g.drawImage(this.glow, px - f.s, py - f.s, f.s * 2, f.s * 2);
          g.globalAlpha = 1;
          break;
        }
        case 'plink': {
          const r = 3 + t * 9;
          g.beginPath();
          g.arc(f.x, f.y, r, 0, TAU);
          g.strokeStyle = f.color.replace('ALPHA', (1 - t) * 0.8);
          g.lineWidth = 1.4;
          g.stroke();
          break;
        }
        case 'float': {
          g.save();
          g.globalAlpha = t < 0.15 ? t / 0.15 : (1 - Math.pow(t, 2.4));
          g.font = `700 ${f.size}px "IBM Plex Sans KR",sans-serif`;
          g.textAlign = 'center';
          g.fillStyle = f.color;
          g.shadowColor = 'rgba(0,0,0,0.8)';
          g.shadowBlur = 8;
          g.fillText(f.text, f.x, f.y - t * f.rise);
          g.restore();
          break;
        }
        case 'stamp': {
          const s = t < 0.25 ? 0.6 + (t / 0.25) * 0.5 : 1.1 - Math.min(0.1, (t - 0.25) * 0.4);
          g.save();
          g.globalAlpha = t > 0.8 ? (1 - t) / 0.2 : 1;
          g.translate(f.x, f.y - t * 24);
          g.scale(s, s);
          g.rotate(-0.06);
          g.font = `800 ${f.size}px "Gowun Batang","Batang",serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.strokeStyle = f.color;
          g.lineWidth = 2;
          g.strokeText(f.text, 0, 0);
          g.fillStyle = 'rgba(20,14,8,0.85)';
          g.fillText(f.text, 0, 0);
          g.restore();
          break;
        }
      }
    }
  }

  drawLight(g) {
    const { w, h } = this;
    const L = this.game.layoutData;
    // warm pool from above
    const gl = g.createRadialGradient(w * 0.5, L.tableBackY - 40, 20, w * 0.5, L.tableBackY + 120, h * 0.95);
    gl.addColorStop(0, 'rgba(255,214,160,0.035)');
    gl.addColorStop(0.5, 'rgba(255,200,140,0.012)');
    gl.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gl;
    g.fillRect(0, L.field.y0 - 40, w, h - L.field.y0 + 40);
  }

  drawDust(g) {
    const L = this.game.layoutData;
    const top = L.tableBackY, bot = L.field.y1;
    const hgt = bot - top;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const d of this.dust) {
      const yy = top + ((d.y + this.time * d.sp * 0.06) % 1) * hgt;
      const xx = d.x * this.game.layoutData.w + Math.sin(this.time * 0.4 + d.ph) * 18;
      const a = d.a * (0.5 + 0.5 * Math.sin(this.time * 0.7 + d.ph)) * 0.5;
      g.fillStyle = `rgba(255,226,180,${a})`;
      g.beginPath();
      g.arc(xx, yy, d.s, 0, TAU);
      g.fill();
    }
    g.restore();
  }
}
