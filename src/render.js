// 쓱싹 분류공장 — canvas renderer
// Everything is drawn procedurally: sprites are baked once per material/rotation.

import { MATERIALS, STAGES, gradeFor } from './config.js';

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
  slate: { top: '#2b3136', top2: '#1b2024', edge: '#0d1114', rim: '#5d6a73', lip: '#8a979f', accent: '#c9b183', line: '#39424a', warm: '#c99a5a' },
  wood: { top: '#4b3524', top2: '#332217', edge: '#1b110b', rim: '#8a5f3b', lip: '#b98a58', accent: '#e6bd7c', line: '#5e4128', warm: '#d59a52' },
  steel: { top: '#3b4248', top2: '#272d33', edge: '#12171b', rim: '#78858f', lip: '#a9b7c1', accent: '#9fd4e8', line: '#4a545c', warm: '#8fb4c4' },
  mine: { top: '#3d372f', top2: '#292420', edge: '#141110', rim: '#6e6153', lip: '#9b8a74', accent: '#e8c47a', line: '#4e463c', warm: '#c99a5a' },
  plant: { top: '#252c31', top2: '#171d21', edge: '#0b0f11', rim: '#54707c', lip: '#7fa3b2', accent: '#7fe3d0', line: '#35444c', warm: '#5fb8b0' }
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
    const out = {};
    for (const id in MATERIALS) {
      const mat = MATERIALS[id];
      const rots = mat.shape === 'rice' ? 16 : mat.shape === 'coffee' ? 12 : (mat.shape === 'lentil' || mat.shape === 'millet') ? 1 : 10;
      const arr = [];
      for (let i = 0; i < rots; i++) arr.push(this.makeSprite(mat, (i / rots) * TAU, dpr));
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

  makeSprite(mat, angle, dpr) {
    const R = mat.r;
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

    // ---- bench slab (top face)
    const slabY = f.y0 - 6;
    const slabH = L.floorY - slabY;
    g.save();
    this.roundRect(g, f.x0 - 14, slabY, (f.x1 - f.x0) + 28, slabH + 12, 14);
    g.fillStyle = P.edge;
    g.fill();
    g.clip();

    const grd = g.createLinearGradient(0, slabY, 0, L.floorY);
    grd.addColorStop(0, P.top);
    grd.addColorStop(0.55, P.top2);
    grd.addColorStop(1, P.top2);
    g.fillStyle = grd;
    g.fillRect(f.x0 - 20, slabY, (f.x1 - f.x0) + 40, slabH + 20);

    // surface texture
    if (stage.bench === 'wood') {
      for (let i = 0; i < 26; i++) {
        const y = slabY + (i / 26) * slabH + rand() * 4;
        g.strokeStyle = `rgba(20,10,4,${0.06 + rand() * 0.1})`;
        g.lineWidth = 1 + rand() * 2.5;
        g.beginPath();
        g.moveTo(f.x0 - 20, y);
        for (let x = f.x0 - 20; x < f.x1 + 20; x += 60) {
          g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3);
        }
        g.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const y = slabY + (i / 7) * slabH;
        g.strokeStyle = 'rgba(0,0,0,0.16)';
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(f.x0 - 20, y); g.lineTo(f.x1 + 20, y); g.stroke();
      }
    } else if (stage.bench === 'steel' || stage.bench === 'plant') {
      for (let i = 0; i < 220; i++) {
        const y = slabY + rand() * slabH;
        g.strokeStyle = `rgba(255,255,255,${0.008 + rand() * 0.022})`;
        g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(f.x0 - 20 + rand() * 40, y); g.lineTo(f.x1 + 20, y + rand() * 2 - 1); g.stroke();
      }
      // rivets
      for (let i = 0; i < 10; i++) {
        const x = f.x0 + ((i + 0.5) / 10) * (f.x1 - f.x0);
        for (const yy of [slabY + 12, L.floorY - 12]) {
          g.beginPath(); g.arc(x, yy, 3, 0, TAU);
          const rg = g.createRadialGradient(x - 1, yy - 1, 0, x, yy, 3.4);
          rg.addColorStop(0, P.lip); rg.addColorStop(1, 'rgba(0,0,0,0.6)');
          g.fillStyle = rg; g.fill();
        }
      }
    } else if (stage.bench === 'mine') {
      for (let i = 0; i < 90; i++) {
        const x = f.x0 + rand() * (f.x1 - f.x0);
        const y = slabY + rand() * slabH;
        const s = 4 + rand() * 22;
        g.fillStyle = `rgba(${rand() > 0.7 ? '200,180,140' : '20,16,12'},${0.04 + rand() * 0.08})`;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos(k) * s, y + Math.sin(k * 2) * s * 0.6);
        g.closePath(); g.fill();
      }
    } else {
      // slate: chalky streaks + dust
      for (let i = 0; i < 70; i++) {
        const x = f.x0 + rand() * (f.x1 - f.x0);
        const y = slabY + rand() * slabH;
        g.strokeStyle = `rgba(255,255,255,${0.012 + rand() * 0.03})`;
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 30, y - 6, x + 70 + rand() * 60, y + rand() * 6);
        g.stroke();
      }
    }

    // light pool on the bench
    const pool = g.createRadialGradient(w * 0.5, slabY + 40, 10, w * 0.5, slabY + 40, (f.x1 - f.x0) * 0.62);
    pool.addColorStop(0, 'rgba(255,214,160,0.16)');
    pool.addColorStop(0.55, 'rgba(255,200,140,0.05)');
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool;
    g.fillRect(f.x0 - 20, slabY, (f.x1 - f.x0) + 40, slabH + 20);
    g.restore();

    // ---- front lip highlight
    g.save();
    const lip = g.createLinearGradient(0, L.floorY - 12, 0, L.floorY + 4);
    lip.addColorStop(0, 'rgba(255,235,200,0.05)');
    lip.addColorStop(0.7, P.lip);
    lip.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = lip;
    g.globalAlpha = 0.55;
    g.fillRect(f.x0 - 14, L.floorY - 6, (f.x1 - f.x0) + 28, 8);
    g.globalAlpha = 1;
    g.restore();

    // ---- bench legs / supports (visible below slab at the sides)
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.55)';
    const legW = 28;
    for (const lx of [f.x0 + 24, f.x1 - 24 - legW]) {
      g.fillRect(lx, L.floorY, legW, h - L.floorY);
      const lg = g.createLinearGradient(lx, 0, lx + legW, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0.05)');
      lg.addColorStop(0.4, 'rgba(0,0,0,0.35)');
      lg.addColorStop(1, 'rgba(0,0,0,0.6)');
      g.fillStyle = lg;
      g.fillRect(lx, L.floorY, legW, h - L.floorY);
    }
    g.restore();

    this.benchCache = cv;
    this.stageSign = stage.id;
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

  // ------------------------------------------------------------- bins
  drawBins(g) {
    const game = this.game, L = game.layoutData;
    const stage = game.stage;
    const P = BENCH[stage.bench] || BENCH.slate;
    for (const b of game.bins) {
      const x0 = b.x0, x1 = b.x1, y0 = L.floorY, y1 = b.y1;
      // cavity
      const cg = g.createLinearGradient(0, y0, 0, y1);
      cg.addColorStop(0, 'rgba(0,0,0,0.88)');
      cg.addColorStop(0.35, '#171310');
      cg.addColorStop(1, '#0e0b09');
      g.fillStyle = cg;
      this.roundRect(g, x0, y0 - 2, x1 - x0, y1 - y0 + 4, 7);
      g.fill();

      // inner walls
      g.save();
      g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.lineWidth = 6;
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = P.rim;
      g.globalAlpha = 0.35;
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x0 + 1, y0 + 2); g.lineTo(x0 + 1, y1 - 2); g.stroke();
      g.beginPath(); g.moveTo(x1 - 1, y0 + 2); g.lineTo(x1 - 1, y1 - 2); g.stroke();
      g.restore();

      // mouth lip highlight
      g.save();
      g.strokeStyle = P.lip;
      g.globalAlpha = 0.5;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0 + 1, y0); g.lineTo(x1 - 1, y0); g.stroke();
      g.globalAlpha = 0.18;
      g.lineWidth = 6;
      g.beginPath(); g.moveTo(x0 + 4, y0 + 3); g.lineTo(x1 - 4, y0 + 3); g.stroke();
      g.restore();

      // type accent at the mouth
      const mat = MATERIALS[b.mat];
      g.save();
      const acc = g.createLinearGradient(x0, 0, x1, 0);
      acc.addColorStop(0, 'rgba(0,0,0,0)');
      acc.addColorStop(0.5, mat.pal.hi);
      acc.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.32;
      g.fillStyle = acc;
      g.fillRect(x0 + 6, y0, x1 - x0 - 12, 2);
      g.restore();
    }
  }

  drawBinsContents(g) {
    const game = this.game;
    for (const b of game.bins) {
      const mat = MATERIALS[b.mat];
      const pad = 10;
      const y = b.y1 - 2;
      // front plate
      const ph = 30;
      const py = y - ph;
      const pg = g.createLinearGradient(0, py, 0, y);
      pg.addColorStop(0, 'rgba(28,24,19,0.55)');
      pg.addColorStop(0.25, 'rgba(22,18,14,0.92)');
      pg.addColorStop(1, 'rgba(12,9,7,0.97)');
      g.fillStyle = pg;
      this.roundRect(g, b.x0 + 2, py, b.x1 - b.x0 - 4, ph + 2, 4);
      g.fill();
      g.save();
      g.strokeStyle = 'rgba(255,225,180,0.10)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(b.x0 + 3, py + 0.5); g.lineTo(b.x1 - 3, py + 0.5); g.stroke();
      g.restore();

      // label
      const cw = b.x1 - b.x0;
      const fs = clamp(cw * 0.085, 9, 12.5);
      g.save();
      g.font = `600 ${fs}px "IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(240,230,208,0.86)';
      const label = game.lang === 'en' ? (b.def.label.en || mat.name.en) : (b.def.label.kr || mat.name.kr);
      const iconX = b.x0 + pad;
      const iconY = py + 11;
      // miniature sample of the material
      g.save();
      g.translate(iconX + 4, iconY);
      g.scale(0.72, 0.72);
      const spr = this.sprites[b.mat][0];
      g.drawImage(spr, -spr._pad, -spr._pad, spr._pad * 2, spr._pad * 2);
      g.restore();
      g.fillText(label, iconX + 13, iconY + 0.5);
      // count
      g.textAlign = 'right';
      g.font = `500 ${fs - 0.5}px "IBM Plex Sans KR",sans-serif`;
      g.fillStyle = b.count >= b.cap ? '#e8b06a' : 'rgba(200,186,160,0.66)';
      g.fillText(`${b.count}`, b.x1 - pad, iconY + 0.5);
      g.restore();

      // purity bar
      const bx = b.x0 + pad, bw = cw - pad * 2, by = py + 19;
      g.save();
      g.fillStyle = 'rgba(255,255,255,0.07)';
      this.roundRect(g, bx, by, bw, 4.5, 3); g.fill();
      const grade = gradeFor(b.purity, game.hasSeal);
      if (b.count > 0) {
        const grad = g.createLinearGradient(bx, 0, bx + bw, 0);
        grad.addColorStop(0, grade.color);
        grad.addColorStop(1, grade.color);
        g.fillStyle = grad;
        g.globalAlpha = 0.9;
        this.roundRect(g, bx, by, Math.max(3, bw * b.purity), 4.5, 3); g.fill();
        g.globalAlpha = 1;
      }
      // 90% tick
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(bx + bw * 0.9, by - 1, 1, 6.5);
      // grade letter
      if (b.count > 0 && b.purity >= 0.9) {
        g.font = `700 9px "IBM Plex Sans KR",sans-serif`;
        g.fillStyle = grade.color;
        g.textAlign = 'right';
        g.fillText(grade.key, b.x1 - pad + 1, by + 2);
        g.globalAlpha = 0;
        g.globalAlpha = 1;
        // shift bar to make room
      }
      g.restore();
    }
  }

  // ------------------------------------------------------------- hopper
  drawHopper(g) {
    const game = this.game, L = game.layoutData;
    const hp = game.hopper;
    if (!hp) return;
    const cx = hp.x;
    const top = L.field.y0 - 4;
    const wTop = 120, wBot = 34, hh = 74;
    const botY = top + hh;

    g.save();
    // funnel body
    const body = g.createLinearGradient(cx - wTop, top, cx + wTop, botY);
    body.addColorStop(0, 'rgba(92,64,38,0.96)');
    body.addColorStop(0.4, 'rgba(64,43,25,0.98)');
    body.addColorStop(1, 'rgba(38,25,14,0.99)');
    g.beginPath();
    g.moveTo(cx - wTop / 2, top);
    g.lineTo(cx + wTop / 2, top);
    g.lineTo(cx + wBot / 2, botY);
    g.lineTo(cx - wBot / 2, botY);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.16)';
    g.lineWidth = 1.2;
    g.stroke();

    // metal bands
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const y = top + hh * t;
      const ww = wTop + (wBot - wTop) * t;
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx - ww / 2, y); g.lineTo(cx + ww / 2, y); g.stroke();
      g.strokeStyle = 'rgba(216,169,81,0.28)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx - ww / 2, y - 1); g.lineTo(cx + ww / 2, y - 1); g.stroke();
    }
    // highlight
    g.beginPath();
    g.moveTo(cx - wTop / 2 + 6, top + 4);
    g.lineTo(cx - wTop / 2 + 12, top + 4);
    g.lineTo(cx - wBot / 2 + 3, botY - 2);
    g.lineTo(cx - wBot / 2 - 1, botY - 2);
    g.closePath();
    g.fillStyle = 'rgba(255,225,180,0.09)';
    g.fill();

    // spout
    g.fillStyle = '#2a1c10';
    this.roundRect(g, cx - wBot / 2 - 4, botY - 2, wBot + 8, 12, 3);
    g.fill();
    g.strokeStyle = 'rgba(216,169,81,0.35)';
    g.lineWidth = 1;
    g.stroke();

    // level: grain mass inside the hopper (visible through the top)
    const fill = clamp(hp.remaining / Math.max(1, hp.total), 0, 1);
    if (fill > 0.02) {
      const t = 0.15 + (1 - fill) * 0.6;
      const y = top + hh * t;
      const ww = wTop + (wBot - wTop) * t;
      g.save();
      g.beginPath();
      g.moveTo(cx - wTop / 2, top); g.lineTo(cx + wTop / 2, top); g.lineTo(cx + wBot / 2, botY); g.lineTo(cx - wBot / 2, botY); g.closePath();
      g.clip();
      const mg = g.createLinearGradient(0, y, 0, botY);
      mg.addColorStop(0, 'rgba(190,140,80,0.55)');
      mg.addColorStop(1, 'rgba(120,80,40,0.8)');
      g.fillStyle = mg;
      g.beginPath();
      g.moveTo(cx - ww / 2, y);
      for (let x = cx - ww / 2; x <= cx + ww / 2; x += 8) {
        g.lineTo(x, y + Math.sin(x * 0.3 + this.time * 2) * 2.2);
      }
      g.lineTo(cx + wBot / 2, botY);
      g.lineTo(cx - wBot / 2, botY);
      g.closePath();
      g.fill();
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
    const y = L.floorY - 24;
    const x = d.x;
    const dir = d.dir;
    const on = d.on && d.level > 0;
    const w = 44, h = 30;
    this.drawDeviceBase(g, x, y - h, w, h);
    // fan
    const fx = x + dir * 12, fy = y - h / 2;
    g.save();
    g.beginPath(); g.arc(fx, fy, 10, 0, TAU);
    g.fillStyle = '#12161a'; g.fill();
    g.strokeStyle = 'rgba(180,200,215,0.35)'; g.lineWidth = 1.2; g.stroke();
    const spin = on ? this.time * 16 : 0;
    g.translate(fx, fy); g.rotate(spin);
    for (let i = 0; i < 4; i++) {
      g.rotate(TAU / 4);
      g.beginPath();
      g.moveTo(0, 0); g.quadraticCurveTo(5, -3, 8.5, -1.5); g.quadraticCurveTo(5, 2.5, 0, 0);
      g.fillStyle = on ? 'rgba(190,215,230,0.75)' : 'rgba(120,135,145,0.5)';
      g.fill();
    }
    g.restore();
    // nozzle
    g.save();
    g.translate(x + dir * (w / 2 - 2), fy);
    g.rotate(dir > 0 ? 0 : Math.PI);
    g.beginPath();
    g.moveTo(0, -7); g.lineTo(12, -9); g.lineTo(12, 9); g.lineTo(0, 7); g.closePath();
    g.fillStyle = '#2b3238'; g.fill();
    g.strokeStyle = 'rgba(190,210,225,0.3)'; g.lineWidth = 1; g.stroke();
    g.restore();
    // wind streamlines
    if (on) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const ph = (this.time * 1.6 + i * 0.37) % 1;
        const yy = fy - 11 + i * 3.4 + Math.sin(this.time * 3 + i) * 2;
        const xx = x + dir * (18 + ph * 190);
        const alpha = Math.sin(ph * Math.PI) * 0.22;
        g.strokeStyle = `rgba(200,230,245,${alpha})`;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(xx, yy);
        g.bezierCurveTo(xx + dir * 22, yy - 5, xx + dir * 46, yy + 5, xx + dir * 70, yy);
        g.stroke();
      }
      g.restore();
    }
  }

  drawSieve(g, d) {
    const x = d.x, y = d.y;
    const w = d.width, h = 16;
    const osc = d.on ? Math.sin(this.time * 34) * 2.6 : 0;
    // frame
    this.drawDeviceBase(g, x, y - h / 2 + osc, w, h);
    g.save();
    g.beginPath();
    this.roundRect(g, x - w / 2 + 3, y - h / 2 + 3 + osc, w - 6, h - 6, 3);
    g.fillStyle = 'rgba(10,12,14,0.75)';
    g.fill();
    g.clip();
    const step = 9;
    const shift = d.on ? (this.time * 26) % step : 0;
    g.strokeStyle = 'rgba(190,210,225,0.45)';
    g.lineWidth = 1;
    for (let gx = -w / 2 + shift; gx < w / 2; gx += step) {
      g.beginPath(); g.moveTo(x + gx, y - h / 2 + osc); g.lineTo(x + gx, y + h / 2 + osc); g.stroke();
    }
    g.strokeStyle = 'rgba(160,180,195,0.25)';
    for (let gy = y - h / 2; gy < y + h / 2; gy += 5) {
      g.beginPath(); g.moveTo(x - w / 2, gy + osc); g.lineTo(x + w / 2, gy + osc); g.stroke();
    }
    g.restore();
    // side rollers
    g.save();
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.arc(x + sx * (w / 2 + 4), y + osc, 6, 0, TAU);
      g.fillStyle = '#2c343a'; g.fill();
      g.strokeStyle = 'rgba(190,210,225,0.3)'; g.stroke();
      g.beginPath();
      g.arc(x + sx * (w / 2 + 4), y + osc, 2.4, 0, TAU);
      g.fillStyle = d.on ? 'rgba(120,220,180,0.8)' : 'rgba(120,130,140,0.5)';
      g.fill();
    }
    g.restore();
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
      const gap = t.pinch ? 3.5 : t.gap;
      const rot = t.angle;
      const spread = t.pinch ? 0.02 : 0.075;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const tipX = x + side * gap * 0.5 + Math.cos(rot + Math.PI / 2) * side * gap * 0.5;
        const tipY = y + Math.sin(rot + Math.PI / 2) * side * gap * 0.5;
        const bx = tipX + Math.cos(rot) * t.len;
        const by = tipY + Math.sin(rot) * t.len;
        const ang = Math.atan2(by - tipY, bx - tipX);
        g.save();
        g.translate((tipX + bx) / 2, (tipY + by) / 2);
        g.rotate(ang);
        const L = t.len;
        const wTip = t.thick * 0.45, wGrip = t.thick;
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
      g.translate(x + Math.cos(rot) * (t.len - 14), y + Math.sin(rot) * (t.len - 14));
      g.rotate(rot);
      g.fillStyle = 'rgba(30,20,10,0.55)';
      this.roundRect(g, -9, -t.thick - 2.2, 18, t.thick * 2 + 4.4, 3);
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
    const gl = g.createRadialGradient(w * 0.5, L.field.y0 - 10, 20, w * 0.5, L.field.y0 + 120, h * 0.95);
    gl.addColorStop(0, 'rgba(255,214,160,0.07)');
    gl.addColorStop(0.5, 'rgba(255,200,140,0.02)');
    gl.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gl;
    g.fillRect(0, L.field.y0 - 40, w, h - L.field.y0 + 40);
  }

  drawDust(g) {
    const L = this.game.layoutData;
    const top = L.field.y0, bot = L.field.y1;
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
