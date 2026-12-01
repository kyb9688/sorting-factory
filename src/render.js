// 쓱싹 분류대 — top-down tabletop renderer.
// Everything is drawn from a camera looking straight down at the table.

import { toolGeometry } from './physics.js?v=20261202v12b';
import { PURITY, DEFECT_WEIGHT, COMBO, CHAIN, MATERIALS, t } from './config.js?v=20261202v12b';
import { image, deviceImage, grainImage, GRAIN_SRC, TABLE_SRC } from './assets.js?v=20261202v12b';
import { plateStyle, drawPlate, drawPlateTint, platePath, plateHalfWidth } from './plates.js?v=20261202v12b';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const THEMES = {
  // v8: 밝은 원목·리넨·스톤 — A Little to the Left / Unpacking 쪽의 산뜻한 톤.
  // `ink` 계열은 슬래브 위에 얹히는 글자·테두리용 어두운 잉크색이다.
  slate: {
    base: '#dcbf9c', base2: '#c9a983', rim: '#bb9268', rimDark: '#98714a',
    zone: '255,250,238', glow: 'rgba(255,214,150,0.16)',
    speck: '#c39d74', speck2: '#f6e8d2', label: 'rgba(72,50,30,0.82)',
    ink: 'rgba(70,48,28,0.88)', inkSoft: 'rgba(70,48,28,0.52)'
  },
  walnut: {
    base: '#bd9268', base2: '#a97f57', rim: '#9a7349', rimDark: '#775537',
    zone: '255,250,238', glow: 'rgba(255,196,120,0.16)',
    speck: '#a87b52', speck2: '#f0dfc4', label: 'rgba(68,44,24,0.84)',
    ink: 'rgba(60,38,20,0.90)', inkSoft: 'rgba(66,42,22,0.52)'
  },
  steel: {
    base: '#b8bbb4', base2: '#a6a9a2', rim: '#989b93', rimDark: '#767a72',
    zone: '250,253,255', glow: 'rgba(180,214,240,0.18)',
    speck: '#9b9e96', speck2: '#eeeee8', label: 'rgba(56,62,68,0.86)',
    ink: 'rgba(48,54,60,0.90)', inkSoft: 'rgba(54,60,66,0.52)'
  },
  velvet: {
    base: '#dcbaa4', base2: '#cba791', rim: '#bd9885', rimDark: '#977460',
    zone: '255,250,244', glow: 'rgba(255,190,170,0.18)',
    speck: '#c39c89', speck2: '#f8eae0', label: 'rgba(84,50,38,0.86)',
    ink: 'rgba(78,46,32,0.90)', inkSoft: 'rgba(84,50,36,0.52)'
  },
  craft: {
    base: '#dcccab', base2: '#cbbb98', rim: '#b9a583', rimDark: '#94825f',
    zone: '255,253,246', glow: 'rgba(210,230,190,0.18)',
    speck: '#bfad8a', speck2: '#f8f2e2', label: 'rgba(66,56,36,0.86)',
    ink: 'rgba(60,50,32,0.90)', inkSoft: 'rgba(66,56,36,0.52)'
  },
  bamboo_tea: {
    base: '#dbd4b0', base2: '#c8c09a', rim: '#aeA67c', rimDark: '#8a8058',
    zone: '253,255,244', glow: 'rgba(190,224,150,0.20)',
    speck: '#b5ab82', speck2: '#f4f2dc', label: 'rgba(60,62,34,0.86)',
    ink: 'rgba(54,56,30,0.90)', inkSoft: 'rgba(60,62,34,0.52)'
  },
  velvet_jewel: {
    base: '#cbc0dc', base2: '#b7abca', rim: '#a294b8', rimDark: '#80749a',
    zone: '253,251,255', glow: 'rgba(196,186,255,0.20)',
    speck: '#a89bc0', speck2: '#f0ecfa', label: 'rgba(54,46,74,0.86)',
    ink: 'rgba(50,42,70,0.90)', inkSoft: 'rgba(54,46,74,0.52)'
  },
  cleanroom: {
    base: '#d3e3e9', base2: '#c0d2da', rim: '#a9c0ca', rimDark: '#829daa',
    zone: '250,255,255', glow: 'rgba(150,220,240,0.20)',
    speck: '#aec5cc', speck2: '#f4fcff', label: 'rgba(44,62,70,0.86)',
    ink: 'rgba(40,58,66,0.90)', inkSoft: 'rgba(42,60,68,0.52)'
  }
};
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 0; this.h = 0;
    this.table = { x: 0, y: 0, w: 100, h: 100, r: 26 };
    this.scale = 1;
    this.themeKey = 'slate';
    this.theme = THEMES.slate;
    this.tex = null;
    this.spriteCache = new Map();
    this.texts = [];
    this.sparkles = [];
    this.rings = [];
    this.pops = [];
    this.debris = [];
    this.confetti = [];
    this.scratches = [];
    this.time = 0;
    this.bowlPulse = {};
    this.flows = [];
    this.links = [];
    this.fx = null;
    this.q = { particles: 1, shadows: 2 };
    this.lang = 'kr';
  }

  setQuality(q) {
    if (!q) return;
    const p = Math.max(0, Math.min(3, q.particles == null ? 2 : q.particles));
    this.q.particles = p === 0 ? 0 : p === 1 ? 0.45 : p === 2 ? 1 : 1.6;
    this.q.shadows = Math.max(0, Math.min(2, q.shadows == null ? 2 : q.shadows));
  }

  setSize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  setTable(rect, scale, themeKey) {
    this.table = rect;
    this.scale = scale;
    if (themeKey && themeKey !== this.themeKey) {
      this.themeKey = themeKey;
      this.theme = THEMES[themeKey] || THEMES.slate;
      this.spriteCache.clear();
    }
    this.buildTexture();
  }

  // ------------------------------------------------------------- table top
  buildTexture() {
    const t = this.table;
    const W = Math.max(8, Math.round(t.w)), H = Math.max(8, Math.round(t.h));
    const key = this.themeKey + '|' + W + '|' + H;
    if (this.tex && this.tex.key === key) return;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const th = this.theme;
    g.fillStyle = th.base;
    g.fillRect(0, 0, W, H);

    // large soft mottling
    const blobs = Math.round((W * H) / 120000) + 4;
    for (let i = 0; i < blobs; i++) {
      const x = Math.random() * W, y = Math.random() * H;
      const r = 40 + Math.random() * Math.min(W, H) * 0.35;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = Math.random() < 0.55;
      gr.addColorStop(0, dark ? 'rgba(126,92,56,0.055)' : 'rgba(255,255,250,0.12)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }

    if (this.themeKey === 'walnut') {
      // wood grain
      g.lineWidth = 1;
      for (let i = 0; i < 130; i++) {
        const y0 = (i / 130) * H + Math.random() * 6;
        g.strokeStyle = i % 3 === 0 ? 'rgba(126,88,52,0.20)' : 'rgba(255,246,228,0.30)';
        g.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const yy = y0 + Math.sin(x * 0.006 + i * 1.7) * 7 + Math.sin(x * 0.021 + i) * 2.2;
          if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
        }
        g.stroke();
      }
    } else if (this.themeKey === 'steel') {
      for (let i = 0; i < 520; i++) {
        const y = Math.random() * H;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.10)';
        g.lineWidth = 0.6 + Math.random() * 1.4;
        g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (Math.random() - 0.5) * 2); g.stroke();
      }
      const sg = g.createLinearGradient(0, 0, W, H);
      sg.addColorStop(0, 'rgba(255,255,255,0.06)');
      sg.addColorStop(0.45, 'rgba(255,255,255,0.0)');
      sg.addColorStop(0.62, 'rgba(190,220,255,0.05)');
      sg.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = sg; g.fillRect(0, 0, W, H);
    } else if (this.themeKey === 'velvet') {
      for (let i = 0; i < 2200; i++) {
        const x = Math.random() * W, y = Math.random() * H;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,200,230,0.03)' : 'rgba(0,0,0,0.09)';
        g.fillRect(x, y, 1.4, 3.2);
      }
      const vg = g.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.1, W / 2, H * 0.5, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(255,220,240,0.06)');
      vg.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    } else if (this.themeKey === 'craft') {
      g.fillStyle = 'rgba(255,255,255,0.045)';
      const step = 26;
      for (let y = step; y < H; y += step) {
        for (let x = step; x < W; x += step) {
          g.beginPath(); g.arc(x, y, 1.15, 0, TAU); g.fill();
        }
      }
    }

    // fine speckle
    const n = Math.round((W * H) / 900);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * W, y = Math.random() * H;
      g.fillStyle = Math.random() < 0.62 ? th.speck : th.speck2;
      g.globalAlpha = 0.10 + Math.random() * 0.3;
      const s = Math.random() < 0.85 ? 1.1 : 1.9;
      g.fillRect(x, y, s, s);
    }
    g.globalAlpha = 1;

    // top light wash (a single soft window light from upper-left)
    const lg = g.createLinearGradient(0, 0, W * 0.4, H);
    lg.addColorStop(0, 'rgba(255,255,250,0.34)');
    lg.addColorStop(0.42, 'rgba(255,250,240,0.10)');
    lg.addColorStop(1, 'rgba(146,110,70,0.12)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);

    // edge vignette inside the slab
    const vg2 = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg2.addColorStop(0, 'rgba(0,0,0,0)');
    vg2.addColorStop(1, 'rgba(126,92,56,0.16)');
    g.fillStyle = vg2; g.fillRect(0, 0, W, H);

    this.tex = { canvas: c, key: key };
  }

  // ---------------------------------------------------------------- sprites
  spriteFor(mat, r, rotIdx, gold, cracked) {
    const rx = Math.max(2, Math.round(r));
    const key = mat.id + '|' + rx + '|' + rotIdx + '|' + (gold ? 1 : 0) + '|' + (cracked ? 1 : 0);
    let sp = this.spriteCache.get(key);
    if (sp) return sp;
    const pad = Math.ceil(rx * 2.3);
    const size = pad * 2;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const cx = pad, cy = pad;
    // contact shadow (baked, light from top-left)
    g.save();
    g.translate(cx + rx * 0.26, cy + rx * 0.34);
    const sh = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx * 1.34);
    sh.addColorStop(0, 'rgba(92,64,38,0.34)');
    sh.addColorStop(0.62, 'rgba(92,64,38,0.16)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath(); g.arc(0, 0, rx * 1.34, 0, TAU); g.fill();
    g.restore();

    g.save();
    g.translate(cx, cy);
    const ang = (rotIdx / 8) * TAU;
    drawGrainShape(g, mat, rx, ang, gold, cracked);
    g.restore();
    sp = c;
    this.spriteCache.set(key, sp);
    return sp;
  }

  // 알갱이 바닥 접촉 그림자 — 부드러운 방사형 그라데이션 한 장을 캐시하고
  // 알갱이마다 늘려서 찍는다. 프레임마다 그라데이션을 만드는 것보다 훨씬 싸다.
  softShadowSprite() {
    if (this._softShadow) return this._softShadow;
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(74,52,32,0.40)');
    gr.addColorStop(0.42, 'rgba(74,52,32,0.24)');
    gr.addColorStop(0.72, 'rgba(74,52,32,0.07)');
    gr.addColorStop(1, 'rgba(74,52,32,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    this._softShadow = c;
    return c;
  }

  // cached radial glow (gold halves, fever sparkle) — building a gradient per
  // grain per frame is what actually costs frames in a full bay
  glowSprite(rgb) {
    const key = 'glow:' + rgb;
    let sp = this.spriteCache.get(key);
    if (sp) return sp;
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(' + rgb + ',0.95)');
    gr.addColorStop(0.45, 'rgba(' + rgb + ',0.35)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    this.spriteCache.set(key, c);
    return c;
  }

  // ------------------------------------------------------------------ frame
  frame(world, state, tool, dt, fx) {
    this.time += dt;
    this.fx = fx || null;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    this.drawBackdrop(ctx);
    this.drawTable(ctx);
    this.drawZones(ctx, world, state, this.fx);
    this.drawBin(ctx, world, state);
    this.drawGimmick(ctx, world, state);
    this.drawDevices(ctx, world);
    this.drawGrains(ctx, world);
    this.drawLinks(ctx, dt);
    this.drawZoneLabels(ctx, world, state);
    this.drawPulse(ctx, world);
    this.drawSkillFx(ctx, world);
    if (!state || state.started) this.drawTool(ctx, tool, world);
    this.drawJuice(ctx, dt);
    this.drawTexts(ctx, dt);
    this.drawSparkles(ctx, dt);
    this.drawFlows(ctx, dt);
    if (state && state.started && !state.zen && this.q.particles > 0) this.drawFeverRim(ctx, state);
    if (state && state.started) this.drawStatus(ctx, state);
    if (state && state.started && !state.zen) this.drawRushBanner(ctx, state);
    if (state && state.started && state.hintT > 0 && state.current === 1) this.drawHintStrip(ctx, state);
    if (state && state.pouring) this.drawPourHint(ctx, world);
    if (this.fx && this.fx.stamp) this.drawCashStamp(ctx, this.fx.stamp);
  }

  // Purity band of a bay: coloured so the player feels why clean sorting pays.
  zoneTint(purity, tot) {
    if (tot > 0 && purity < PURITY.contaminated) return { key: 'cont', rgb: '198,86,52', a: 0.56 };
    if (purity >= PURITY.pure) return { key: 'pure', rgb: '70,148,102', a: 0.62 };
    if (purity >= PURITY.clean) return { key: 'clean', rgb: '192,138,52', a: 0.58 };
    if (tot > 0) return { key: 'ok', rgb: '110,86,56', a: 0.46 };
    return { key: 'empty', rgb: '110,86,56', a: 0.40 };
  }

  drawBackdrop(ctx) {
    // the vignette behind the slab never changes: bake it once per size
    const W = Math.max(2, Math.round(this.w * this.dpr));
    const H = Math.max(2, Math.round(this.h * this.dpr));
    if (!this.bg || this.bg.width !== W || this.bg.height !== H) {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g2 = c.getContext('2d');
      const sg = g2.createRadialGradient(W * 0.42, H * 0.3, 40, W * 0.5, H * 0.55, Math.max(W, H) * 0.8);
      sg.addColorStop(0, '#faf4e7');
      sg.addColorStop(0.55, '#f2e9d8');
      sg.addColorStop(1, '#e6d9c1');
      g2.fillStyle = sg;
      g2.fillRect(0, 0, W, H);
      this.bg = c;
    }
    ctx.drawImage(this.bg, 0, 0, this.w, this.h);
  }

  // The slab (rim, shadow, texture, etched border) never animates: bake it once
  // per size/theme and blit it. Re-painting the blurred shadow every frame was
  // the single most expensive thing in the renderer.
  paintTable(g) {
    const t = this.table;
    const th = this.theme;
    g.save();
    // drop shadow under the slab
    g.shadowColor = 'rgba(118,86,52,0.30)';
    g.shadowBlur = 30;
    g.shadowOffsetY = 16;
    g.fillStyle = th.rimDark;
    roundRect(g, t.x - 9, t.y - 9, t.w + 18, t.h + 18, t.r + 9);
    g.fill();
    g.restore();

    // bevel rim
    g.save();
    roundRect(g, t.x - 9, t.y - 9, t.w + 18, t.h + 18, t.r + 9);
    const rg = g.createLinearGradient(t.x, t.y, t.x + t.w * 0.6, t.y + t.h);
    rg.addColorStop(0, th.rim);
    rg.addColorStop(0.55, mixHex(th.base, '#000000', 0.16));
    rg.addColorStop(1, th.rimDark);
    g.fillStyle = rg;
    g.fill();
    g.restore();

    // texture face
    g.save();
    roundRect(g, t.x, t.y, t.w, t.h, t.r);
    g.clip();
    if (this.tex) g.drawImage(this.tex.canvas, t.x, t.y, t.w, t.h);
    // v9: AI로 만든 원목 결을 아주 옅게 겹쳐 표면을 따뜻하게
    const wood = image(TABLE_SRC);
    if (wood) {
      g.save();
      g.globalAlpha = 0.22;
      g.drawImage(wood, t.x, t.y, t.w, t.h);
      g.restore();
    }
    // soft inner top light
    const il = g.createLinearGradient(t.x, t.y, t.x + t.w * 0.25, t.y + t.h);
    il.addColorStop(0, 'rgba(255,255,252,0.22)');
    il.addColorStop(0.35, 'rgba(255,255,252,0.02)');
    il.addColorStop(1, 'rgba(128,94,58,0.10)');
    g.fillStyle = il;
    g.fillRect(t.x, t.y, t.w, t.h);
    g.restore();

    // rim highlight: a thin lit edge on the upper left of the slab
    g.save();
    roundRect(g, t.x - 2.5, t.y - 2.5, t.w + 5, t.h + 5, t.r + 3);
    const hg = g.createLinearGradient(t.x, t.y, t.x + t.w * 0.5, t.y + t.h);
    hg.addColorStop(0, 'rgba(255,255,252,0.90)');
    hg.addColorStop(0.4, 'rgba(255,255,252,0.28)');
    hg.addColorStop(1, 'rgba(255,255,252,0.0)');
    g.strokeStyle = hg;
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();

    // etched inner border line
    g.save();
    roundRect(g, t.x + 10.5, t.y + 10.5, t.w - 21, t.h - 21, Math.max(6, t.r - 8));
    g.strokeStyle = 'rgba(255,255,252,0.40)';
    g.lineWidth = 1.4;
    g.stroke();
    g.restore();
  }

  drawTable(ctx) {
    const t = this.table;
    const PAD = 44;
    const key = this.themeKey + '|' + Math.round(t.x) + ',' + Math.round(t.y) + ',' + Math.round(t.w) + ',' + Math.round(t.h) + '|' + this.dpr + '|' + (this.tex ? this.tex.key : '');
    if (!this.tableCache || this.tableCache.key !== key) {
      const cw = Math.ceil(t.w + PAD * 2), ch = Math.ceil(t.h + PAD * 2);
      const c = document.createElement('canvas');
      c.width = Math.round(cw * this.dpr);
      c.height = Math.round(ch * this.dpr);
      const g = c.getContext('2d');
      g.scale(this.dpr, this.dpr);
      g.translate(-(t.x - PAD), -(t.y - PAD));
      this.paintTable(g);
      this.tableCache = { key: key, canvas: c, w: cw, h: ch };
    }
    const tc = this.tableCache;
    ctx.drawImage(tc.canvas, t.x - PAD, t.y - PAD, tc.w, tc.h);
  }

  // ── 접시: 스테이지 테마마다 다른 그릇/접시로 베이를 그린다 (v10.5)
  // 접시 그림(그림자·림·바닥·질감·광택)은 정적이라 한 번만 베이크해 blit하고,
  // 매 프레임 달라지는 순도 색 테만 위에 덧그린다.
  plateFor(index, z, state) {
    const stageKey = 's' + clamp((state && state.current) || 1, 1, 8);
    const style = plateStyle(stageKey);
    const pad = Math.max(18, Math.min(z.w, z.h) * 0.16 + 12);
    const key = stageKey + '|' + index + '|' + Math.round(z.x) + ',' + Math.round(z.y) + ',' + Math.round(z.w) + ',' + Math.round(z.h) + '|' + this.dpr;
    if (!this._plateCache) this._plateCache = new Map();
    let spr = this._plateCache.get(key);
    if (spr) return spr;
    const cw = Math.ceil(z.w + pad * 2), ch = Math.ceil(z.h + pad * 2);
    const c = document.createElement('canvas');
    c.width = Math.round(cw * this.dpr);
    c.height = Math.round(ch * this.dpr);
    const g = c.getContext('2d');
    g.scale(this.dpr, this.dpr);
    g.translate(-(z.x - pad), -(z.y - pad));
    drawPlate(g, z, style, {});
    spr = { canvas: c, x: z.x - pad, y: z.y - pad, w: cw, h: ch, style: style };
    this._plateCache.set(key, spr);
    if (this._plateCache.size > 24) {
      const first = this._plateCache.keys().next().value;
      this._plateCache.delete(first);
    }
    return spr;
  }

  drawZones(ctx, world, state, fx) {
    const zones = world.zones;
    const serve = fx && fx.serve;
    const setIn = fx && fx.set;
    const prog = serve ? Math.min(1, serve.t / serve.dur) : 0;
    const ease = prog * prog;
    // 새 접시가 세팅되는 0.26초 — 살짝 작게 시작해 톡 내려앉는다
    let setK = 0;
    if (setIn) setK = 1 - Math.min(1, setIn.t / setIn.dur);
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const st = world.stats.zones[i] || { ok: 0, bad: 0 };
      const tot = st.ok + st.bad;
      const purity = tot ? st.ok / (st.ok + (st.defect || 0) * (DEFECT_WEIGHT - 1) + st.bad) : 0;
      const tint = this.zoneTint(purity, tot);
      const d = serve && serve.dirs[i] ? serve.dirs[i] : null;
      const offx = d ? d.x * d.dist * ease : 0;
      const offy = d ? d.y * d.dist * ease : 0;
      const spr = this.plateFor(i, z, state);
      ctx.save();
      ctx.globalAlpha = serve ? Math.max(0, 1 - prog * 0.9) : (setIn ? 1 - setK * 0.7 : 1);
      if (setIn) {
        const cxz = z.x + z.w * 0.5, cyz = z.y + z.h * 0.5;
        const scz = 0.90 + 0.10 * (1 - setK);
        ctx.translate(cxz, cyz);
        ctx.scale(scz, scz);
        ctx.translate(-cxz, -cyz);
      }
      ctx.translate(offx, offy);
      // 접시 본체 (캐시)
      ctx.drawImage(spr.canvas, spr.x, spr.y, spr.w, spr.h);
      // 순도 테 — A등급이면 금빛, 오염이면 붉은 김
      if (!serve) drawPlateTint(ctx, z, spr.style, tint, purity, this.time);
      // v12: 접시 턱(lip) — 이 선을 넘어 '쓸어서' 들어갈 수는 없다는 물리적 표시.
      // 집어서 내려놓은 알갱이만 이 턱을 넘는다. 얇은 양각/음각 두 줄로 표현한다.
      if (!serve) this.drawZoneLip(ctx, z);
      ctx.restore();
    }
    // v10.5 서빙: 접시 위에 남아 있던 알갱이(유령)를 접시와 함께 밀어내며 지운다
    if (serve && serve.ghosts.length) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog * 2.8);
      for (const gh of serve.ghosts) {
        const d = serve.dirs[gh.zi] || { x: 1, y: 0, dist: 0 };
        const gx = gh.x + d.x * d.dist * ease;
        const gy = gh.y + d.y * d.dist * ease - ease * 26;
        const mat = MATERIALS[gh.matId];
        if (!mat) continue;
        const baseR = mat.r * world.scale;
        const rot = ((Math.round((Math.random() * 0)) % 8) + 8) % 8;
        const sp = this.spriteFor(mat, baseR, rot, gh.gold, false);
        const sc = (gh.r / baseR) * (1 - ease * 0.35);
        const sz = sp.width * sc;
        ctx.drawImage(sp, gx - sz / 2, gy - sz / 2, sz, sz);
      }
      ctx.restore();
    }
  }

  // v12: 접시의 물리적 턱 — 접시 안쪽 테두리 위에 얇은 하이라이트/그림자 두 줄.
  drawZoneLip(ctx, z) {
    const r = Math.min(14, Math.min(z.w, z.h) * 0.16);
    ctx.save();
    roundRect(ctx, z.x + 1.2, z.y + 1.2, z.w - 2.4, z.h - 2.4, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.52)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    roundRect(ctx, z.x + 4.2, z.y + 4.2, z.w - 8.4, z.h - 8.4, Math.max(6, r - 2));
    ctx.strokeStyle = 'rgba(64,42,20,0.26)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 안쪽으로 살짝 떨어지는 그늘 — '접시 턱'이 도드라져 보이게
    ctx.globalAlpha = 0.5;
    roundRect(ctx, z.x + 6.4, z.y + 6.4, z.w - 12.8, z.h - 12.8, Math.max(5, r - 3));
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // ── 정산 도장: 화면 중앙에 등급이 쾅 찍힌다 (0.66초)
  drawCashStamp(ctx, st) {
    const t = st.t;
    const k = t / st.dur;
    if (k >= 1) return;
    // 찍히는 순간(0~0.16)은 크게 시작해 빠르게 내려앉고, 뒤에는 살짝 흔들린다
    const impact = 0.16;
    let sc, alpha;
    if (k < impact) {
      const u = k / impact;
      sc = lerp(2.7, 0.94, 1 - Math.pow(1 - u, 3));
      alpha = Math.min(1, 0.25 + u * 0.9);
    } else if (k < 0.62) {
      const u = (k - impact) / (0.62 - impact);
      sc = 0.94 + 0.06 * Math.pow(u, 0.5) + Math.sin(u * 26) * 0.012 * (1 - u);
      alpha = 1;
    } else {
      const u = (k - 0.62) / 0.38;
      sc = 1 - u * 0.06;
      alpha = 1 - u;
    }
    const rot = -0.085 + Math.sin(t * 22) * 0.004 * (k < 0.62 ? 1 : 0);
    const big = Math.min(this.w, this.h);
    const size = big * 0.155;
    ctx.save();
    ctx.translate(st.cx, st.cy);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    ctx.globalAlpha = alpha;
    // 잉크 번짐 그림자
    ctx.save();
    ctx.globalAlpha = alpha * 0.14;
    ctx.fillStyle = '#000';
    ctx.filter = 'none';
    ctx.beginPath();
    ctx.ellipse(3, size * 0.60, size * 1.75, size * 0.16, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 테두리 두 줄 — 종이 카드 위에 잉크가 찍힌 느낌
    const w = size * 2.55, h = size * 1.55;
    ctx.globalAlpha = alpha * 0.90;
    roundRect(ctx, -w / 2, -h / 2, w, h, size * 0.22);
    const paper = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    paper.addColorStop(0, 'rgba(255,253,246,0.97)');
    paper.addColorStop(1, 'rgba(246,238,222,0.95)');
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = Math.max(3, size * 0.075);
    ctx.globalAlpha = alpha * 0.92;
    roundRect(ctx, -w / 2, -h / 2, w, h, size * 0.22);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.2, size * 0.022);
    ctx.globalAlpha = alpha * 0.6;
    roundRect(ctx, -w / 2 + size * 0.10, -h / 2 + size * 0.10, w - size * 0.20, h - size * 0.20, size * 0.16);
    ctx.stroke();
    // 등급 글자
    ctx.globalAlpha = alpha * 0.95;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(size * 1.02) + 'px "Gowun Batang", "IBM Plex Sans KR", serif';
    ctx.fillStyle = st.color;
    ctx.fillText(st.key, 0, size * 0.04);
    // 잉크 하이라이트
    ctx.globalAlpha = alpha * 0.22;
    ctx.fillStyle = '#fffdf4';
    ctx.font = '700 ' + Math.round(size * 1.02) + 'px "Gowun Batang", "IBM Plex Sans KR", serif';
    ctx.fillText(st.key, -size * 0.02, -size * 0.02);
    ctx.restore();
  }

  // 자금으로 빨려 올라가는 반짝이 흐름
  addFlow(x1, y1, x2, y2, n, color) {
    this.flows.push({ x1, y1, x2, y2, n: n || 18, t: 0, dur: 0.6, color: color || '#8a5a17' });
  }

  drawFlows(ctx, dt) {
    for (let i = this.flows.length - 1; i >= 0; i--) {
      const f = this.flows[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) { this.flows.splice(i, 1); continue; }
      ctx.save();
      for (let j = 0; j < f.n; j++) {
        const d = (j / f.n) * 0.55;
        const u = Math.max(0, Math.min(1, (k - d) / (1 - 0.55)));
        if (u <= 0) continue;
        const e = u * u * (3 - 2 * u);
        const mx = (f.x1 + f.x2) * 0.5 + (f.x2 - f.x1) * 0.1;
        const my = Math.min(f.y1, f.y2) - 40;
        const px = (1 - e) * (1 - e) * f.x1 + 2 * (1 - e) * e * mx + e * e * f.x2;
        const py = (1 - e) * (1 - e) * f.y1 + 2 * (1 - e) * e * my + e * e * f.y2;
        const a = Math.sin(u * Math.PI) * 0.9;
        ctx.globalAlpha = a;
        ctx.fillStyle = j % 3 === 0 ? 'rgba(255,214,120,1)' : 'rgba(255,246,214,1)';
        ctx.beginPath();
        ctx.arc(px, py, 1.4 + (j % 3) * 0.7, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 접시 위 이름표 — 접시 테마에 맞는 잉크/스크림을 써서 밝은 접시(백자)와
  // 어두운 접시(슬레이트·크리스탈) 모두에서 읽히게 한다.
  drawZoneLabels(ctx, world, state) {
    if (this.fx && this.fx.serve) return;   // 서빙 중에는 이름표도 접시와 함께 나간다
    const zones = world.zones;
    const stageKey = 's' + clamp((state && state.current) || 1, 1, 8);
    const style = plateStyle(stageKey);
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const st = world.stats.zones[i] || { ok: 0, bad: 0 };
      const tot = st.ok + st.bad;
      const purity = tot ? st.ok / (st.ok + st.bad + (st.defect || 0) * (DEFECT_WEIGHT - 1)) : 0;
      const tint = this.zoneTint(purity, tot);
      const warm = tint.key === 'clean' || tint.key === 'pure';
      const cont = tint.key === 'cont';

      // 접시 림 안쪽에 얹히는 이름표 판 — 위쪽이 접시 바닥과 부드럽게 이어진다
      const compact = z.h < 260;
      const bandH = compact ? 44 : 52;
      const grow = style.grow;
      // 접시 위에 놓인 작은 도자기 이름패 — 접시가 그 폭만큼 넓어지는 높이를 찾아 앉힌다
      const PW = z.w + grow * 2, PH = z.h + grow * 2;
      const wantHalf = Math.min(z.w * 0.32, 78);
      let dyTop = 0;
      for (let k = 0; k < 44; k++) {
        if (plateHalfWidth(style, PW, PH, dyTop) >= wantHalf) break;
        dyTop += PH * 0.005;
      }
      dyTop = Math.min(dyTop, z.h * 0.19);
      const tagY = z.y - grow + Math.max(3, dyTop);
      const half = plateHalfWidth(style, PW, PH, (tagY - (z.y - grow)) + bandH * 0.5);
      const tagW = Math.min(z.w * 0.68, Math.max(60, (half - 10) * 2));
      const tagX = z.x + z.w * 0.5 - tagW * 0.5;
      ctx.save();
      ctx.shadowColor = 'rgba(40,28,14,0.22)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 1.5;
      roundRect(ctx, tagX, tagY, tagW, bandH, 9);
      const scrim = ctx.createLinearGradient(0, tagY, 0, tagY + bandH);
      scrim.addColorStop(0, style.tagBg);
      scrim.addColorStop(0.8, style.tagBg);
      scrim.addColorStop(1, style.tagBg.replace(/[0-9.]+\)$/, '0)'));
      ctx.fillStyle = scrim;
      ctx.fill();
      ctx.shadowColor = 'rgba(0,0,0,0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = style.tagTrack;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // 이름
      const labelY = tagY + (compact ? 14 : 17);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 ' + Math.round((compact ? 12.5 : 14) * clamp(this.scale, 0.85, 1.25)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
      ctx.fillStyle = style.tagInk;
      ctx.shadowColor = style.tagHalo;
      ctx.shadowBlur = 5;
      ctx.fillText(z.label, z.x + z.w * 0.5, labelY);
      ctx.shadowBlur = 0;

      // 순도 바
      const bx = tagX + 8, bw = tagW - 16;
      const by = labelY + (compact ? 12 : 15);
      if (bw > 22) {
        ctx.fillStyle = style.tagTrack;
        roundRect(ctx, bx, by, bw, 3.2, 1.6);
        ctx.fill();
        if (tot) {
          ctx.fillStyle = cont ? 'rgba(214,84,48,0.98)' : warm ? 'rgba(226,176,72,0.98)' : style.tagInkSoft;
          roundRect(ctx, bx, by, Math.max(1.6, bw * purity), 3.2, 1.6);
          ctx.fill();
        }
      }
      // 퍼센트 · 개수
      ctx.font = '500 ' + Math.round((compact ? 10.5 : 11.5) * clamp(this.scale, 0.85, 1.2)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
      ctx.fillStyle = cont ? 'rgba(226,96,60,0.98)' : tot ? style.tagInk : style.tagInkSoft;
      const ptxt = tot ? Math.round(purity * 100) + '% · ' + st.ok : '—';
      ctx.shadowColor = style.tagHalo;
      ctx.shadowBlur = 4;
      ctx.fillText(ptxt, z.x + z.w * 0.5, by + (compact ? 13 : 15));
      ctx.shadowBlur = 0;
      if (cont) {
        ctx.font = '600 ' + Math.round(10 * clamp(this.scale, 0.85, 1.2)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(226,96,60,0.98)';
        ctx.fillText('오염 · 정산 불가', z.x + z.w * 0.5, by + (compact ? 26 : 29));
      } else if ((st.defect || 0) > 0) {
        ctx.font = '600 ' + Math.round(10 * clamp(this.scale, 0.85, 1.2)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(226,96,60,0.98)';
        ctx.fillText('✕ 불량 ' + st.defect, z.x + z.w * 0.5, by + (compact ? 26 : 29));
      }
      ctx.restore();
    }
  }

  // The defect bin: a shallow tray where burnt grains and pebbles are binned.
  drawBin(ctx, world, state) {
    const b = world.bin;
    if (!b) return;
    const t = this.time;
    // how close is the nearest defect? light the bin up when one is being carried
    let near = 0;
    for (let i = 0; i < world.grains.length; i++) {
      const p = world.grains[i];
      if (p.leaving || !p.mat.defect) continue;
      const d = Math.hypot(p.x - b.bx, p.y - b.by);
      const k = Math.max(0, 1 - d / 260);
      if (k > near) near = k;
    }
    ctx.save();
    roundRect(ctx, b.x, b.y, b.w, b.h, 16);
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    g.addColorStop(0, 'rgba(255,247,233,0.86)');
    g.addColorStop(1, 'rgba(250,235,212,0.94)');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -(t * 12) % 13;
    ctx.strokeStyle = 'rgba(226,120,86,' + (0.5 + near * 0.45) + ')';
    ctx.lineWidth = 1.4 + near * 1.6;
    ctx.shadowColor = 'rgba(255,120,80,' + (near * 0.55) + ')';
    ctx.shadowBlur = 18 * near;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);

    // hatch marks so it reads as a waste slot, not a sorting bay
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = 'rgba(196,104,70,0.9)';
    ctx.lineWidth = 1;
    for (let x = b.x + 12; x < b.x + b.w - 8; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, b.y + b.h - 10);
      ctx.lineTo(x + 10, b.y + b.h - 22);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(12.5 * clamp(this.scale, 0.85, 1.15)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(176,74,44,0.95)';
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 5;
    ctx.fillText('불량 폐기', b.x + b.w * 0.5, b.y + 16);
    ctx.font = '500 ' + Math.round(10 * clamp(this.scale, 0.85, 1.15)) + 'px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(150,96,64,0.80)';
    ctx.fillText('탄 알갱이 · 돌멩이 → 보너스', b.x + b.w * 0.5, b.y + 32);
    ctx.restore();
  }

  // v12: 체인 · 피버 · 연속 · 황금 타임을 한 줄로 — '지금 무엇이 걸려 있는가'.
  // 우선순위: 황금 타임 > 골든 피버 > 배치 체인 > 연속 정산 > 피버 충전.
  drawStatus(ctx, state) {
    const t = this.table;
    const cx = t.x + t.w * 0.5;
    const y = t.y + t.h * 0.052;
    const streak = state.streak || 0;
    const chain = state.chain || 0;
    const charge = Math.max(0, Math.min(1, state.feverCharge || 0));
    const feverT = state.feverT || 0;
    const comboT = state.comboT || 0;
    const rushT = state.goldRushT || 0;
    const chainT = state.chainT || 0;
    const showStreak = streak >= 2;
    const showChain = chain >= 2;
    const active = feverT > 0 || rushT > 0 || showChain || showStreak || charge > 0.02;
    if (!active) return;

    const w = 250, h = (showStreak || showChain) ? 44 : 30;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    roundRect(ctx, cx - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = rushT > 0 ? 'rgba(255,248,226,0.95)' : feverT > 0 ? 'rgba(255,246,226,0.94)' : 'rgba(255,252,244,0.86)';
    ctx.fill();
    ctx.strokeStyle = (rushT > 0 || feverT > 0) ? 'rgba(198,146,54,0.85)' : showChain ? 'rgba(120,180,140,0.70)' : 'rgba(198,170,130,0.60)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    let label;
    let barK = charge;
    let barColor = 'rgba(84,142,92,0.90)';
    if (rushT > 0 && feverT <= 0) {
      label = '황금 타임 ' + Math.ceil(rushT) + '초 · ×6 금';
      barK = Math.min(1, rushT / 9);
      barColor = 'rgba(214,160,44,0.98)';
    } else if (feverT > 0) {
      label = '골든 피버 ' + Math.ceil(feverT) + '초';
      barK = Math.max(0, feverT / 15);
      barColor = 'rgba(206,150,44,0.98)';
    } else if (showChain) {
      const cUp = (state.up && state.up.comboKeep) || 0;
      const cMult = Math.min(CHAIN.maxMult + 0.2 * cUp, 1 + chain * CHAIN.multPer * (1 + 0.15 * cUp));
      label = '체인 ' + chain + ' · 정산 ×' + cMult.toFixed(2);
      barK = Math.min(1, chainT / 2.6);
      barColor = chain >= 20 ? 'rgba(192,132,36,0.95)' : 'rgba(70,142,96,0.92)';
    } else if (showStreak) {
      label = '연속 ×' + (streak >= 6 ? '2.0' : streak >= 4 ? '1.5' : '1.2') + '  ·  ' + streak + '  ·  ' + Math.ceil(comboT) + '초';
      barK = comboT > 0 ? Math.min(1, comboT / COMBO.hold) : charge;
      barColor = comboT > 0 && comboT <= 8 ? 'rgba(198,84,58,0.85)' : 'rgba(84,142,92,0.90)';
    } else {
      label = '피버 충전';
    }
    ctx.font = '600 11.5px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = (rushT > 0 || feverT > 0) ? 'rgba(150,104,16,0.98)' : 'rgba(70,50,30,0.88)';
    ctx.fillText(label, cx, (showStreak || showChain || rushT > 0) ? y - 7 : y);

    if (showStreak || showChain || rushT > 0) {
      const bw = w - 44;
      const by = y + 8;
      ctx.fillStyle = 'rgba(124,96,62,0.22)';
      roundRect(ctx, cx - bw / 2, by, bw, 3.4, 1.7);
      ctx.fill();
      ctx.fillStyle = barColor;
      roundRect(ctx, cx - bw / 2, by, Math.max(2, bw * Math.max(0, Math.min(1, barK))), 3.4, 1.7);
      ctx.fill();
      // 체인은 다음 한 알까지의 여유를 점으로 보여 준다
      if (showChain && rushT <= 0) {
        const dots = Math.min(8, Math.floor(chain / 5));
        for (let i = 0; i < dots; i++) {
          ctx.beginPath();
          ctx.arc(cx - bw / 2 + 6 + i * 9, by + 9.5, 1.7, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(70,142,96,0.75)';
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // v12: 황금 타임 동안 테이블 위쪽에 반짝이는 띠 (이벤트가 '지금'이라는 신호)
  drawRushBanner(ctx, state) {
    const rt = state.goldRushT || 0;
    if (rt <= 0) return;
    const t = this.table;
    const cx = t.x + t.w * 0.5;
    const y = t.y + t.h * 0.115;
    const tw = 0.5 + 0.5 * Math.sin(this.time * 5);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const txt = 'GOLD RUSH · ' + Math.ceil(rt) + 's';
    ctx.font = '700 13px "IBM Plex Sans KR", system-ui, sans-serif';
    const twd = ctx.measureText(txt).width;
    roundRect(ctx, cx - twd / 2 - 20, y - 14, twd + 40, 28, 14);
    ctx.fillStyle = 'rgba(255,244,214,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,160,44,' + (0.5 + tw * 0.4) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(146,100,14,0.98)';
    ctx.fillText(txt, cx, y);
    ctx.restore();
  }

  // One-time control hint strip, shown on the very first stage-1 table.
  drawHintStrip(ctx, state) {
    const tb = this.table;
    const cx = tb.x + tb.w * 0.5;
    const y = tb.y + tb.h * 0.105;
    const a = Math.min(1, state.hintT / 1.6);
    ctx.save();
    ctx.globalAlpha = 0.92 * a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 12.5px "IBM Plex Sans KR", system-ui, sans-serif';
    const txt = t(this.lang || 'kr', 'hintStrip');
    const tw = ctx.measureText(txt).width;
    roundRect(ctx, cx - tw / 2 - 18, y - 15, tw + 36, 30, 15);
    ctx.fillStyle = 'rgba(255,252,244,0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(198,170,130,0.70)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(62,44,26,0.92)';
    ctx.fillText(txt, cx, y);
    ctx.restore();
  }

  // Golden fever: the slab rim warms up and breathes.
  drawFeverRim(ctx, state) {
    const ft = state.feverT || 0;
    if (ft <= 0) return;
    const t = this.table;
    const pulse = 0.45 + 0.55 * Math.sin(this.time * 3.4);
    const a = Math.min(1, ft / 1.2) * (0.3 + pulse * 0.4);
    ctx.save();
    roundRect(ctx, t.x - 6, t.y - 6, t.w + 12, t.h + 12, t.r + 6);
    ctx.strokeStyle = 'rgba(255,196,96,' + (0.32 * a + 0.16) + ')';
    ctx.lineWidth = 3.4;
    ctx.shadowColor = 'rgba(255,186,80,' + (0.55 * a) + ')';
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.restore();
  }

  drawBowl(ctx, x, y, r, z) {
    ctx.save();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(30,32,36,0.55)');
    g.addColorStop(0.7, 'rgba(12,13,15,0.62)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,236,206,0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // v10.5 낙하 연출: 알갱이가 공중에 있는 '높이'를 px로 돌려준다.
  // 물리 좌표는 그대로 두고 화면에서만 위로 띄운다 (탑다운에서 높이 = 위쪽 오프셋).
  fallLift(p) {
    const f = p.fall;
    if (!f) return 0;
    const k = f.t - f.delay;
    if (k < 0) return f.h;
    if (k < f.dur) { const u = k / f.dur; return f.h * (1 - u * u); }
    const b = (k - f.dur) / 0.15;
    if (b >= 1) return 0;
    return f.h * 0.085 * Math.sin(Math.PI * b);
  }

  drawGrains(ctx, world) {
    const grains = world.grains;
    // 그림자/필터가 알갱이 본체에 번지지 않도록 프레임 상태를 먼저 되돌린다.
    ctx.filter = 'none';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // v10.3: 대비는 '선'이 아니라 바닥 접촉 그림자로만 만든다. 예전에는 알갱이마다
    // 얇은 검은 윤곽선을 덧그려 테이블 위에 선이 둥둥 뜬 것처럼 보였다.
    if (this.q.shadows > 0 && grains.length) {
      const sh = this.softShadowSprite();
      ctx.save();
      ctx.globalAlpha = this.q.shadows === 2 ? 1 : 0.6;
      for (let i = 0; i < grains.length; i++) {
        const p = grains[i];
        if (p.leaving) continue;
        const shp = p.mat.shape;
        // 그림자는 알갱이가 실제로 바닥에 닿는 면적을 따라간다 (빛은 왼쪽 위)
        let sx = p.r * 2.6, sy = p.r * 2.3;
        if (shp === 'rice') { sx = p.r * 4.8; sy = p.r * 2.5; }
        else if (shp === 'bean') { sx = p.r * 3.1; sy = p.r * 2.5; }
        else if (shp === 'chunk') { sx = p.r * 2.7; sy = p.r * 2.5; }
        const lift = this.fallLift(p);
        let shx = p.x + p.r * 0.14, shy = p.y + p.r * 0.24;
        let sl = 1, sa = 1;
        if (lift > 0.5) {
          // 공중: 그림자가 아래로 더 떨어지고 넓게 번진다
          shx += lift * 0.16;
          shy += lift * 0.52;
          sl = 1 + Math.min(0.55, lift * 0.0038);
          sa = Math.max(0.30, 0.95 - lift * 0.0045);
        }
        ctx.save();
        ctx.globalAlpha = ctx.globalAlpha * sa;
        ctx.translate(shx, shy);
        if (shp === 'rice' || shp === 'bean') ctx.rotate(p.ang || 0);
        ctx.drawImage(sh, -sx * sl / 2, -sy * sl / 2, sx * sl, sy * sl);
        ctx.restore();
      }
      ctx.restore();
    }
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      let rot = 0;
      const shp = p.mat.shape;
      if (shp === 'rice' || shp === 'bean' || shp === 'chunk' || shp === 'gem' || shp === 'nugget') {
        rot = ((Math.round((p.ang / TAU) * 8) % 8) + 8) % 8;
      }
      const baseR = p.mat.r * world.scale;
      const art = GRAIN_SRC[p.matId] ? grainImage(p.matId) : null;
      // v10.3: 생성 스프라이트(128px)는 '줄여서' 그릴 때만 쓴다. 화면 배율(dpr)까지
      // 계산해 원본 픽셀보다 크게 늘려 그리면 그게 바로 흐릿함의 원인 — 그럴 땐
      // 해상도에 독립적인 벡터 드로잉이 훨씬 또렷하다.
      const artSc = (p.r / baseR) * (p.held ? 1.16 : 1);
      const artSize = (baseR * 4.1) * artSc;
      const artNative = art ? Math.min(art.naturalWidth || art.width || 0, art.naturalHeight || art.height || 0) : 0;
      if (art && baseR >= 9 && artSize * this.dpr <= artNative) {
        const sc = artSc;
        const size = artSize;
        if (p.held) {
          ctx.save();
          const sg = ctx.createRadialGradient(p.x + 4, p.y + 8, 1, p.x + 4, p.y + 8, p.r * 2.0);
          sg.addColorStop(0, 'rgba(0,0,0,0.5)');
          sg.addColorStop(0.65, 'rgba(0,0,0,0.18)');
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.ellipse(p.x + 4, p.y + 8, p.r * 1.9, p.r * 1.6, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        const fza = this.fallLift(p);
        const sizeA = size * (1 + Math.min(0.30, fza * 0.0022));
        ctx.save();
        ctx.translate(p.x, p.y - (p.held ? 3.5 : 0) - fza);
        if (p.gold || p.mat.shape === 'rice' || p.mat.shape === 'bean' || p.mat.shape === 'chunk') ctx.rotate(p.ang || 0);
        ctx.globalAlpha = p.appear < 1 ? 0.35 + 0.65 * p.appear : 1;
        ctx.drawImage(art, -sizeA / 2, -sizeA / 2, sizeA, sizeA);
        ctx.restore();
        if (p.mat.defect && p.zone >= 0) {
          const pulse = 0.5 + 0.5 * Math.sin(this.time * 5 + p.seed * 8);
          ctx.save();
          ctx.strokeStyle = 'rgba(255,116,84,' + (0.32 + pulse * 0.38) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r + 4 + pulse * 2.4, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
        continue;
      }
      if (p.clump) { this.drawClump(ctx, p, world); continue; }
      const sp = this.spriteFor(p.mat, baseR, rot, p.gold, p.cracks > 0);
      const fz = this.fallLift(p);
      const lift = (p.held ? 1.22 : 1) * (1 + Math.min(0.30, fz * 0.0022));
      const sc = (p.r / baseR) * lift * (p.appear < 1 ? 0.55 + 0.45 * p.appear : 1);
      const sz = sp.width * sc;
      const drawY = p.y - (p.held ? 3.5 : 0) - fz;
      if (p.held) {
        // pinched grains sit above the table: a deeper, wider contact shadow
        ctx.save();
        const sg = ctx.createRadialGradient(p.x + 4, p.y + 8, 1, p.x + 4, p.y + 8, p.r * 2.0);
        sg.addColorStop(0, 'rgba(0,0,0,0.52)');
        sg.addColorStop(0.65, 'rgba(0,0,0,0.2)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(p.x + 4, p.y + 8, p.r * 1.9, p.r * 1.6, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(sp, p.x - (sz / 2), drawY - (sz / 2) + (1 - sc) * p.r, sz, sz);
      if (p.gold) {
        const tw = 0.5 + 0.5 * Math.sin(this.time * 3 + p.seed * 10);
        const gs = this.glowSprite('255,224,150');
        const gr = p.r * 3.4;
        ctx.save();
        ctx.globalAlpha = 0.16 + tw * 0.22;
        ctx.drawImage(gs, p.x - gr, p.y - gr, gr * 2, gr * 2);
        ctx.restore();
      }
      if (p.cracked) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x - p.r * 0.5, p.y - p.r * 0.5);
        ctx.lineTo(p.x + p.r * 0.15, p.y);
        ctx.lineTo(p.x - p.r * 0.2, p.y + p.r * 0.6);
        ctx.stroke();
        ctx.restore();
      }
      if (p.mat.defect && p.zone >= 0) {
        // a defect sitting in a bay is poison: mark it so it can be picked out
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 5 + p.seed * 8);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,116,84,' + (0.32 + pulse * 0.38) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 4 + pulse * 2.4, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
    // v12: 공명 알갱이 — 은은하게 숨 쉬는 청록 후광 (한 알이 여러 알이 된다는 신호)
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      if (!p.resonant || p.leaving) continue;
      const tw = 0.5 + 0.5 * Math.sin(this.time * 2.6 + p.seed * 7);
      const rr = p.r * (2.0 + tw * 0.28);
      ctx.save();
      const g2 = ctx.createRadialGradient(p.x, p.y, p.r * 0.6, p.x, p.y, rr);
      g2.addColorStop(0, 'rgba(150,236,218,' + (0.30 + tw * 0.16) + ')');
      g2.addColorStop(1, 'rgba(150,236,218,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(96,206,188,' + (0.35 + tw * 0.3) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 3.5 + tw * 1.6, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // held grains get a soft highlight ring
    if (world.held.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(176,114,30,0.80)';
      ctx.lineWidth = 1.4;
      for (const p of world.held) {
        ctx.beginPath();
        ctx.arc(p.x, p.y - 3.5, p.r + 4, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // v11: Space 정렬 파동의 물결 — 시원하게 테이블을 훑고 나가는 두 겹 링
  drawSkillFx(ctx, world) {
    const list = world.skillFx || [];
    if (!list.length) return;
    // 테이블 밖(HUD·배경)으로 파동이 넘치지 않게 테이블에 잘라 그린다
    const t = this.table;
    ctx.save();
    if (t) { roundRect(ctx, t.x, t.y, t.w, t.h, t.r); ctx.clip(); }
    for (const f of list) {
      const k = Math.min(1, f.t / f.life);
      const e = 1 - Math.pow(1 - k, 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const kk = Math.max(0, e - i * 0.14);
        if (kk <= 0) continue;
        const R = f.R * kk;
        ctx.globalAlpha = (1 - k) * (i ? 0.16 : 0.34);
        ctx.strokeStyle = i ? 'rgba(180,232,255,1)' : 'rgba(120,196,255,1)';
        ctx.lineWidth = (i ? 2 : 7) * (1 - kk * 0.4);
        ctx.beginPath();
        ctx.arc(f.x, f.y, R, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = (1 - k) * 0.10;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.max(1, f.R * e));
      g.addColorStop(0, 'rgba(198,238,255,0.55)');
      g.addColorStop(0.7, 'rgba(150,210,255,0.18)');
      g.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, Math.max(1, f.R * e), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // v11: 뭉친 덩어리 — 여러 알갱이가 굳어 붙은 덩이. 깨면 안에서 알갱이가 쏟아진다.
  drawClump(ctx, p, world) {
    const mat = p.mat;
    const pal = mat.pal;
    const n = p.clump ? p.clump.n : 3;
    const r = p.r;
    const wob = 1 + Math.sin(this.time * 2 + p.seed * 9) * 0.02;
    ctx.save();
    // 바닥 그림자
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.translate(p.x + r * 0.2, p.y + r * 0.3);
    ctx.fillStyle = 'rgba(40,26,12,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.92, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 본체 — 둥글게 붙은 알갱이 덩이
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + p.seed * 3;
      const rr = r * (0.58 + (i % 2) * 0.12);
      const cx = p.x + Math.cos(a) * r * 0.34;
      const cy = p.y + Math.sin(a) * r * 0.30;
      const g = ctx.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.15, cx, cy, rr);
      g.addColorStop(0, pal.hi);
      g.addColorStop(0.55, pal.mid);
      g.addColorStop(0.85, pal.lo);
      g.addColorStop(1, pal.rim);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rr * wob, 0, TAU);
      ctx.fill();
    }
    // 굳은 틈 — 어두운 실금
    ctx.strokeStyle = 'rgba(30,16,6,0.42)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + p.seed * 3 + 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * r * 0.8, p.y + Math.sin(a) * r * 0.8);
      ctx.stroke();
    }
    // 끈적한 광택
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = pal.shine || '#fff';
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.28, p.y - r * 0.34, r * 0.3, r * 0.19, -0.5, 0, TAU);
    ctx.fill();
    // v12: 원석 덩어리 — 금 간 면이 반짝이고 황금 테가 감돈다 (더 센 쓸기 힘 필요)
    if (p.clump && p.clump.gem) {
      const tw = 0.5 + 0.5 * Math.sin(this.time * 3.4 + p.seed * 8);
      ctx.globalAlpha = 0.55 + tw * 0.35;
      ctx.strokeStyle = 'rgba(235,196,104,0.95)';
      ctx.lineWidth = Math.max(1.4, r * 0.07);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.02, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = 'rgba(255,250,226,0.9)';
      for (let i = 0; i < 3; i++) {
        const a = p.seed * 6 + i * 2.1 + this.time * 0.6;
        const d = r * 0.52;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d - r * 0.1);
        ctx.lineTo(p.x + Math.cos(a) * d + r * 0.14, p.y + Math.sin(a) * d + r * 0.1);
        ctx.lineTo(p.x + Math.cos(a) * d - r * 0.1, p.y + Math.sin(a) * d + r * 0.16);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawPulse(ctx, world) {
    for (const f of world.pulseFX) {
      const k = f.t / f.life;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.5;
      ctx.strokeStyle = 'rgba(188,120,48,0.55)';
      ctx.lineWidth = 2 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.R * k * 0.98, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.07;
      ctx.fillStyle = 'rgba(206,148,66,0.55)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.R * k * 0.9, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- devices
  drawDevices(ctx, world) {
    for (const d of world.devices) {
      ctx.save();
      const art = deviceImage(d.type);
      // R1: 로봇 팔은 몸통보다 먼저 그린다 — 팔 뿌리가 몸통 뒤로 들어가 기계처럼 보인다
      if (d.type === 'robot' && art) this.drawRobotArms(ctx, d, world);
      const painted = art ? this.drawDeviceArt(ctx, d, art) : false;
      if (!painted) {
        if (d.type === 'blower') this.drawBlower(ctx, d, world);
        else if (d.type === 'vibrator') this.drawVibrator(ctx, d, world);
        else if (d.type === 'magnet') this.drawMagnet(ctx, d, world);
        else if (d.type === 'robot') this.drawRobot(ctx, d, world);
      }
      ctx.restore();
      const gp = gripPos(d);
      this.gripHandle(ctx, d, gp.x, gp.y);
    }
    this.drawBlowerStream(ctx, world);
    this.drawDeviceHotkeys(ctx, world);
  }

  // 생성 이미지 스프라이트로 장치를 그린다. 없으면 캔버스 드로잉으로 폴백.
  drawDeviceArt(ctx, d, art) {
    // v11: 진동 선별 레일과 정전기 선별기는 모양이 완전히 새로워져서 캔버스로 그린다
    if (d.type === 'vibrator' || d.type === 'magnet') return false;
    const rs = d.type === 'robot' ? (d.rs || d) : d;
    let w = 0, h = 0;
    if (d.type === 'blower') { w = d.w * 2.05; h = w * (art.height / art.width); }
    else if (d.type === 'vibrator') { w = d.w * 1.16; h = w * (art.height / art.width); }
    else if (d.type === 'magnet') { h = d.h * 1.08; w = h * (art.width / art.height); }
    else if (d.type === 'robot') { w = d.w * 1.28; h = w * (art.height / art.width); }
    else return false;
    const cy = rs.y + (d.type === 'vibrator' ? (d._off || 0) : 0);
    ctx.save();
    // soft contact shadow under the real object
    this.shadowEllipse(ctx, rs.x, cy, w * 0.36, h * 0.3, 0.34);
    ctx.translate(rs.x, cy);
    if (d.type === 'blower') ctx.rotate(d.angle == null ? 0 : d.angle);
    if (!d.on && d.type !== 'robot') ctx.globalAlpha = 0.82;
    ctx.drawImage(art, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (!d.on) {
      // 꺼진 장치는 살짝 잿빛으로 — 상태가 한눈에 보이게
      ctx.save();
      ctx.globalAlpha = 0.10;
      ctx.fillStyle = '#5b6270';
      ctx.beginPath(); ctx.ellipse(rs.x, cy, w * 0.34, h * 0.3, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    return true;
  }

  // 바람 부채는 물리와 같은 기하로 그린다: 보이는 만큼만 밀린다.
  // 부드러운 안개처럼 — 진한 빛줄기가 아니라 옅은 김.
  drawBlowerStream(ctx, world) {
    const s = world.blowerStream;
    if (!s || !s.on) return;
    const px = -s.diry, py = s.dirx;
    const tipW = s.width + s.len * 0.055;
    const L = s.len * 0.92;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(7px)';
    const grd = ctx.createLinearGradient(s.ox, s.oy, s.ox + s.dirx * L, s.oy + s.diry * L);
    grd.addColorStop(0, 'rgba(210,232,255,0.20)');
    grd.addColorStop(0.4, 'rgba(208,228,255,0.09)');
    grd.addColorStop(0.78, 'rgba(204,224,255,0.03)');
    grd.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(s.ox + px * s.width * 0.8, s.oy + py * s.width * 0.8);
    ctx.quadraticCurveTo(
      s.ox + s.dirx * L * 0.55 + px * tipW * 0.75, s.oy + s.diry * L * 0.55 + py * tipW * 0.75,
      s.ox + s.dirx * L + px * tipW, s.oy + s.diry * L + py * tipW);
    ctx.lineTo(s.ox + s.dirx * L - px * tipW, s.oy + s.diry * L - py * tipW);
    ctx.quadraticCurveTo(
      s.ox + s.dirx * L * 0.55 - px * tipW * 0.75, s.oy + s.diry * L * 0.55 - py * tipW * 0.75,
      s.ox - px * s.width * 0.8, s.oy - py * s.width * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.filter = 'none';
    // 흐르는 김 — 아주 옅은 결 몇 줄
    ctx.strokeStyle = 'rgba(216,236,255,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const k = ((this.time * 0.22 + i * 0.26) % 1);
      const along = k * L;
      const half = (s.width + along * 0.055) * 0.85;
      const wob = Math.sin(this.time * 1.6 + i * 1.9) * half * 0.4 + s.wob * 0.5;
      const x0 = s.ox + s.dirx * along + px * wob;
      const y0 = s.oy + s.diry * along + py * wob;
      const x1 = s.ox + s.dirx * (along + L * 0.1) + px * wob * 1.1;
      const y1 = s.oy + s.diry * (along + L * 0.1) + py * wob * 1.1;
      ctx.globalAlpha = 0.5 * (1 - k) * Math.min(1, k * 6);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
  }

  // 장치 위에 마우스를 올리면 그 장치의 단축키를 테이블 위에 바로 보여준다.
  drawDeviceHotkeys(ctx, world) {
    for (const d of world.devices) {
      if (!d.showGrip || !d.hotkey) continue;
      const gp = gripPos(d);
      const label = d.hotkey + (d.on ? '' : ' · OFF');
      ctx.save();
      ctx.font = '700 10px "IBM Plex Sans KR", system-ui, sans-serif';
      const w = ctx.measureText(label).width + 14;
      const x = gp.x - w / 2;
      const y = gp.y - 24;
      roundRect(ctx, x, y, w, 16, 8);
      ctx.fillStyle = 'rgba(255,252,244,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(198,170,130,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(62,44,26,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, gp.x, y + 8.5);
      ctx.restore();
      if (d._dragging && d.type === 'blower') {
        // 각도 가이드
        const ang = d.angle == null ? 0 : d.angle;
        ctx.save();
        ctx.strokeStyle = 'rgba(196,132,52,0.55)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(d.x, d.y, 46, ang - 0.42, ang + 0.42);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + Math.cos(ang) * 58, d.y + Math.sin(ang) * 58);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  shadowEllipse(ctx, x, y, rx, ry, a) {
    ctx.save();
    ctx.translate(x + rx * 0.25, y + ry * 0.4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
    g.addColorStop(0.7, 'rgba(0,0,0,' + a * 0.5 + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.25, ry * 1.25, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawBlower(ctx, d, world) {
    const ang = d.angle == null ? Math.PI : d.angle;
    ctx.translate(d.x, d.y);
    ctx.rotate(ang);
    this.shadowEllipse(ctx, 0, 0, d.w * 0.6, d.h * 0.6, 0.5);
    // body
    const g = ctx.createLinearGradient(0, -d.h / 2, 0, d.h / 2);
    g.addColorStop(0, '#8e9aa4');
    g.addColorStop(0.4, '#5d6873');
    g.addColorStop(1, '#2b3238');
    ctx.fillStyle = g;
    roundRect(ctx, -d.w / 2, -d.h / 2, d.w, d.h, d.h * 0.42);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // vents
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-d.w * 0.24, i * 4.4);
      ctx.lineTo(d.w * 0.16, i * 4.4);
      ctx.stroke();
    }
    // nozzle mouth
    ctx.fillStyle = 'rgba(20,24,28,0.9)';
    roundRect(ctx, d.w * 0.28, -d.h * 0.32, d.w * 0.2, d.h * 0.64, 3);
    ctx.fill();
    // (바람 부채는 drawBlowerStream이 물리 기하대로 그린다)
  }

  // v11 진동 선별 레일: 테이블에 박힌 한 줄짜리 금속 레일.
  //   · 양 끝은 테이블 프레임에 붙어 '일체형'으로 읽힌다
  //   · 켜지면 레일 위 골이 미세하게 떨리고, 작은 화살표가 제 접시 방향을 가리킨다
  drawVibrator(ctx, d, world) {
    const half = (d.w || 200) * 0.5;
    const h = d.h || 20;
    const on = !!d.on;
    const t = this.time;
    ctx.save();
    ctx.translate(d.x, d.y);
    // 레일 아래 그림자 (테이블에 새겨진 홈)
    const sh = ctx.createLinearGradient(0, -h, 0, h * 1.6);
    sh.addColorStop(0, 'rgba(60,40,22,0.10)');
    sh.addColorStop(0.55, 'rgba(52,34,18,0.30)');
    sh.addColorStop(1, 'rgba(48,30,14,0.02)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    roundRect(ctx, -half, -h * 0.5, half * 2, h * 1.25, h * 0.5);
    ctx.fill();
    // 레일 몸통: 황동 + 어두운 홈
    const body = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
    body.addColorStop(0, on ? '#e6d3a6' : '#c9bfa9');
    body.addColorStop(0.45, on ? '#b99a5e' : '#9a907c');
    body.addColorStop(1, on ? '#6d5327' : '#5d574b');
    ctx.fillStyle = body;
    ctx.beginPath();
    roundRect(ctx, -half, -h * 0.5, half * 2, h, h * 0.45);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,40,18,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 안쪽 홈(진동이 지나가는 선)
    ctx.strokeStyle = on ? 'rgba(38,26,12,0.55)' : 'rgba(60,52,40,0.42)';
    ctx.lineWidth = h * 0.34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half + h * 0.5, 0);
    ctx.lineTo(half - h * 0.5, 0);
    ctx.stroke();
    // 레일 골: 켜지면 좌우로 살짝 떨린다
    const shake = on ? Math.sin(t * 46) * 0.9 : 0;
    ctx.strokeStyle = on ? 'rgba(255,236,190,0.55)' : 'rgba(255,248,230,0.18)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      const x = i * (half / 3) + shake;
      ctx.beginPath();
      ctx.moveTo(x, -h * 0.28);
      ctx.lineTo(x, h * 0.28);
      ctx.stroke();
    }
    if (on) {
      // 진동 파형 — 레일 위로 옅게 퍼진다
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const amp = h * (0.9 + 0.4 * Math.sin(t * 22));
      const grd = ctx.createLinearGradient(0, -amp, 0, amp);
      grd.addColorStop(0, 'rgba(255,214,140,0)');
      grd.addColorStop(0.5, 'rgba(255,224,164,0.20)');
      grd.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(-half, -amp, half * 2, amp * 2);
      ctx.restore();
      // 양 끝 모터 캡
      for (const sgn of [-1, 1]) {
        ctx.fillStyle = 'rgba(226,196,132,0.92)';
        ctx.beginPath();
        ctx.arc(sgn * (half - h * 0.4), 0, h * 0.42, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(80,58,26,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // v11 정전기 선별기: 코일이 감긴 세로 기둥 + 고른 종류 색의 빔.
  //   가운데 발광창 색 = 지금 끌어당기는 알갱이 종류.
  drawMagnet(ctx, d, world) {
    const w = d.w || 30, h = d.h || 130;
    const on = !!d.on;
    const t = this.time;
    const kindCol = (matId) => {
      const m = (typeof MATERIALS !== 'undefined' && MATERIALS[matId]) || null;
      return m ? m.pal.mid : '#7fd0ff';
    };
    const col = kindCol(d._kind);
    ctx.save();
    ctx.translate(d.x, d.y);
    // 그림자
    this.shadowEllipse(ctx, 0, 0, w * 0.9, h * 0.5, 0.42);
    // 코일 기둥
    const body = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
    body.addColorStop(0, '#4d5666');
    body.addColorStop(0.35, '#9aa7b8');
    body.addColorStop(0.62, '#6c7787');
    body.addColorStop(1, '#333a45');
    ctx.fillStyle = body;
    roundRect(ctx, -w * 0.5, -h * 0.5, w, h, w * 0.36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,30,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 감긴 코일 홈
    ctx.strokeStyle = 'rgba(24,28,34,0.35)';
    ctx.lineWidth = 1;
    for (let y = -h * 0.42; y < h * 0.42; y += 7) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.42, y);
      ctx.lineTo(w * 0.42, y + 1.5);
      ctx.stroke();
    }
    // 발광창 — 지금 끌어당기는 종류의 색
    const glow = on ? 0.55 + 0.3 * Math.sin(t * 4.4) : 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = col;
    ctx.globalAlpha = glow;
    roundRect(ctx, -w * 0.24, -h * 0.2, w * 0.48, h * 0.40, w * 0.2);
    ctx.fill();
    ctx.restore();
    // 위아래 극
    ctx.fillStyle = 'rgba(255,246,224,0.9)';
    roundRect(ctx, -w * 0.24, -h * 0.5 + 5, w * 0.48, 7, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(122,168,255,0.95)';
    roundRect(ctx, -w * 0.24, h * 0.5 - 12, w * 0.48, 7, 3);
    ctx.fill();
    // 끌어당기는 알갱이로 향하는 빔 (같은 종류만)
    if (on && world && d._kind) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      let drawn = 0;
      for (const p of world.grains) {
        if (p.leaving || p.held || p.arm || p.matId !== d._kind) continue;
        const dist = Math.hypot(p.x - d.x, p.y - d.y);
        if (dist > 320) continue;
        const a = Math.max(0.05, 0.30 * (1 - dist / 320)) * (0.7 + 0.3 * Math.sin(t * 6 + p.seed * 9));
        ctx.strokeStyle = col.replace(')', ')');
        ctx.globalAlpha = a;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.quadraticCurveTo((d.x + p.x) * 0.5 + 12, (d.y + p.y) * 0.5 - 12, p.x, p.y);
        ctx.stroke();
        if (++drawn > 26) break;
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // v11 자동 로봇 팔: 받침 원판 + 관절 기둥 + 뻗는 팔. 들고 있는 알갱이가
  // 팔 끝에 매달려 접시로 옮겨진다 (실제로 집어 나르는 일꾼).
  // R1: 팔이 2~3개면 armsList 의 팔마다 따로 그린다 (스프라이트가 없는 경우의 폴백).
  drawRobot(ctx, d, world) {
    const list = (Array.isArray(d.armsList) && d.armsList.length) ? d.armsList : [d.rs || { x: d.x, y: d.y }];
    for (let i = 0; i < list.length; i++) this.drawRobotUnit(ctx, d, list[i], i === 0 ? 1 : 0.74);
  }

  drawRobotUnit(ctx, d, rs, scale) {
    const on = !!d.on;
    const t = this.time;
    const k = scale == null ? 1 : scale;
    ctx.save();
    ctx.translate(rs.x, rs.y);
    this.shadowEllipse(ctx, 0, 0, 34 * k, 28 * k, 0.48);
    // 받침 원판
    const base = ctx.createRadialGradient(-6, -8, 3, 0, 0, 30 * k);
    base.addColorStop(0, '#aab8c4');
    base.addColorStop(0.55, '#616e7a');
    base.addColorStop(1, '#252c33');
    ctx.fillStyle = base;
    ctx.beginPath(); ctx.arc(0, 0, 26 * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 받침 홈
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 18 * k, 0, TAU); ctx.stroke();
    // 중앙 기둥 + 상태등
    const eye = on ? 0.5 + 0.5 * Math.sin(t * 4.2) : 0.2;
    ctx.fillStyle = 'rgba(150,255,220,' + (0.25 + eye * 0.6) + ')';
    ctx.beginPath(); ctx.arc(0, 0, 7 * k, 0, TAU); ctx.fill();
    // 팔 하나 (유닛마다 자기 목표를 향한다)
    const tgt = rs.target || (rs.carry && rs.carry[0]);
    let ang = -Math.PI / 2;
    if (tgt && !tgt.dead) ang = Math.atan2(tgt.y - rs.y, tgt.x - rs.x);
    const reach = (30 + (d.level || 1) * 5) * k;
    const ex = Math.cos(ang) * reach, ey = Math.sin(ang) * reach;
    const mx = Math.cos(ang) * reach * 0.55 - Math.sin(ang) * 10;
    const my = Math.sin(ang) * reach * 0.55 + Math.cos(ang) * 10;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(18,20,24,0.5)';
    ctx.lineWidth = 6.4 * k;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    ctx.strokeStyle = '#d9c49a';
    ctx.lineWidth = 4.2 * k;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    // 관절
    ctx.fillStyle = '#8b9aa6';
    ctx.beginPath(); ctx.arc(mx, my, 2.6 * k, 0, TAU); ctx.fill();
    // 집게 손
    ctx.strokeStyle = on ? 'rgba(180,240,255,0.9)' : 'rgba(180,200,210,0.5)';
    ctx.lineWidth = 1.8;
    const gx = Math.cos(ang) * 4, gy = Math.sin(ang) * 4;
    ctx.beginPath();
    ctx.moveTo(ex - gy, ey + gx);
    ctx.lineTo(ex + Math.cos(ang) * 5, ey + Math.sin(ang) * 5);
    ctx.lineTo(ex + gy, ey - gx);
    ctx.stroke();
    ctx.restore();
  }

  // R1: 스프라이트 몸통에서 뻗는 2·3번 팔 — 몸통은 하나, 팔은 레벨만큼.
  drawRobotArms(ctx, d, world) {
    const list = Array.isArray(d.armsList) ? d.armsList : null;
    if (!list || list.length < 2) return;
    const hub = d.rs || { x: d.x, y: d.y };
    for (let i = 1; i < list.length; i++) this.drawRobotArmLink(ctx, d, hub, list[i]);
  }

  drawRobotArmLink(ctx, d, hub, a) {
    const on = !!d.on;
    const dx = a.x - hub.x, dy = a.y - hub.y;
    const dist = Math.hypot(dx, dy);
    const ang = dist > 0.5 ? Math.atan2(dy, dx) : -Math.PI / 2;
    const nx = dist > 0.5 ? dx / dist : 0, ny = dist > 0.5 ? dy / dist : -1;
    const mx = hub.x + dx * 0.52 - ny * 11;
    const my = hub.y + dy * 0.52 + nx * 11;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(18,20,24,0.42)';
    ctx.lineWidth = 6.0;
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.quadraticCurveTo(mx, my, a.x, a.y); ctx.stroke();
    ctx.strokeStyle = '#bfa87e';
    ctx.lineWidth = 4.0;
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.quadraticCurveTo(mx, my, a.x, a.y); ctx.stroke();
    // 관절
    ctx.fillStyle = '#8b9aa6';
    ctx.beginPath(); ctx.arc(mx, my, 2.6, 0, TAU); ctx.fill();
    // 집게 손 — 목표 쪽을 향해 살짝 벌어진 두 갈래
    ctx.strokeStyle = on ? 'rgba(180,240,255,0.9)' : 'rgba(180,200,210,0.5)';
    ctx.lineWidth = 1.7;
    const gx = Math.cos(ang + Math.PI / 2) * 4, gy = Math.sin(ang + Math.PI / 2) * 4;
    ctx.beginPath();
    ctx.moveTo(a.x - gx, a.y - gy);
    ctx.lineTo(a.x + Math.cos(ang) * 5.5, a.y + Math.sin(ang) * 5.5);
    ctx.lineTo(a.x + gx, a.y + gy);
    ctx.stroke();
    ctx.restore();
  }

  gripHandle(ctx, d, x, y) {
    ctx.save();
    ctx.globalAlpha = d.showGrip ? 0.85 : 0.32;
    ctx.fillStyle = 'rgba(74,52,32,0.60)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(x, y + i * 4, 1.3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ─── v6 stage gimmicks ─────────────────────────────────────────────────
  drawGimmick(ctx, world, state) {
    if (world.rails && world.rails.length) this.drawRails(ctx, world);
    if (world.barriers && world.barriers.length) this.drawBarriers(ctx, world);
    if (world.sieve) this.drawSieve(ctx, world);
    if (world.staticCharge) this.drawStaticPlate(ctx, world);
  }

  // v11: 경사 홈은 '나무에 새긴 홈'으로 그린다 — 회색 판이 아니라,
  // 가장자리는 배경에 녹고 가운데만 깊게 파인 좁은 골.
  // 홈에 맞는 색의 알갱이만 이 골을 타고 내려간다.
  drawRails(ctx, world) {
    const t0 = this.time;
    for (const r of world.rails) {
      const dx = r.bx - r.ax, dy = r.by - r.ay;
      const l = Math.hypot(dx, dy) || 1;
      const px = -dy / l, py = dx / l;
      const hw = r.w * 0.5;
      const ux = dx / l, uy = dy / l;
      ctx.save();
      // ① 골의 깊이 — 가장자리에서 0, 가운데에서 가장 어둡게 (부드러운 그라디언트)
      const g = ctx.createLinearGradient(r.ax + px * hw, r.ay + py * hw, r.ax - px * hw, r.ay - py * hw);
      g.addColorStop(0, 'rgba(60,38,16,0)');
      g.addColorStop(0.22, 'rgba(52,32,12,0.10)');
      g.addColorStop(0.5, 'rgba(40,24,8,0.30)');
      g.addColorStop(0.78, 'rgba(52,32,12,0.10)');
      g.addColorStop(1, 'rgba(60,38,16,0)');
      ctx.beginPath();
      ctx.moveTo(r.ax + px * hw, r.ay + py * hw);
      ctx.lineTo(r.bx + px * hw, r.by + py * hw);
      ctx.lineTo(r.bx - px * hw, r.by - py * hw);
      ctx.lineTo(r.ax - px * hw, r.ay - py * hw);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      // ② 아래쪽(빛 반대) 모서리의 밝은 선 — 파인 홈의 턱
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255,246,224,0.20)';
      ctx.beginPath();
      ctx.moveTo(r.ax - px * hw * 0.92, r.ay - py * hw * 0.92);
      ctx.lineTo(r.bx - px * hw * 0.92, r.by - py * hw * 0.92);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(38,22,8,0.20)';
      ctx.beginPath();
      ctx.moveTo(r.ax + px * hw * 0.92, r.ay + py * hw * 0.92);
      ctx.lineTo(r.bx + px * hw * 0.92, r.by + py * hw * 0.92);
      ctx.stroke();
      // ③ 홈을 따라 흐르는 잔 결
      ctx.strokeStyle = 'rgba(255,238,200,0.055)';
      ctx.lineWidth = 0.9;
      for (let k = -2; k <= 2; k++) {
        const o = k * hw * 0.3;
        ctx.beginPath();
        ctx.moveTo(r.ax + px * o, r.ay + py * o);
        ctx.lineTo(r.bx + px * o, r.by + py * o);
        ctx.stroke();
      }
      // ④ 내려가는 방향의 작은 갈매기 — 아주 옅게 흐른다
      const ph = (t0 * 0.3) % 1;
      ctx.strokeStyle = 'rgba(255,236,196,0.18)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const k = (i + ph) / 4;
        const cx = r.ax + dx * k, cy = r.ay + dy * k;
        const sz = Math.min(hw * 0.4, 6);
        ctx.beginPath();
        ctx.moveTo(cx - ux * sz + px * sz, cy - uy * sz + py * sz);
        ctx.lineTo(cx + ux * sz, cy + uy * sz);
        ctx.lineTo(cx - ux * sz - px * sz, cy - uy * sz - py * sz);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBarriers(ctx, world) {
    for (const b of world.barriers) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = b.r * 2.4;
      ctx.beginPath(); ctx.moveTo(b.ax + 2, b.ay + 3); ctx.lineTo(b.bx + 2, b.by + 3); ctx.stroke();
      const g = ctx.createLinearGradient(b.ax, b.ay, b.bx, b.by);
      g.addColorStop(0, '#cbb387');
      g.addColorStop(0.5, '#8b7551');
      g.addColorStop(1, '#bda57a');
      ctx.strokeStyle = g;
      ctx.lineWidth = b.r * 2;
      ctx.beginPath(); ctx.moveTo(b.ax, b.ay); ctx.lineTo(b.bx, b.by); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,222,0.32)';
      ctx.lineWidth = Math.max(0.8, b.r * 0.5);
      ctx.beginPath(); ctx.moveTo(b.ax, b.ay - 1); ctx.lineTo(b.bx, b.by - 1); ctx.stroke();
      ctx.restore();
    }
  }

  drawSieve(ctx, world) {
    const s = world.sieve;
    const sh = s.shake || 0;
    const cx = s.cx + Math.sin(this.time * 42) * sh * 3.4;
    const cy = s.cy + Math.cos(this.time * 38) * sh * 2.4;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx + 3, cy + 6, s.r, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fill();
    const g = ctx.createRadialGradient(cx - s.r * 0.3, cy - s.r * 0.35, s.r * 0.15, cx, cy, s.r);
    g.addColorStop(0, 'rgba(74,80,88,0.96)');
    g.addColorStop(1, 'rgba(24,27,31,0.98)');
    ctx.beginPath(); ctx.arc(cx, cy, s.r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    const step = Math.max(7, s.r * 0.2);
    ctx.fillStyle = 'rgba(5,7,9,0.88)';
    let row = 0;
    for (let yy = -s.r + step * 0.6; yy < s.r; yy += step, row++) {
      for (let xx = -s.r + step * 0.6; xx < s.r; xx += step) {
        if (xx * xx + yy * yy > (s.r - step * 0.45) * (s.r - step * 0.45)) continue;
        ctx.beginPath();
        ctx.arc(cx + xx + (row % 2) * step * 0.5, cy + yy, Math.max(1.5, step * 0.24), 0, TAU);
        ctx.fill();
      }
    }
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = 'rgba(198,182,152,' + (0.8 + sh * 0.2) + ')';
    ctx.beginPath(); ctx.arc(cx, cy, s.r, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255,246,222,0.3)';
    ctx.beginPath(); ctx.arc(cx, cy, s.r - 3, 0, TAU); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 12px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,214,0.52)';
    ctx.fillText(t(this.lang, 'sieveName') + ' · Space', s.cx, s.cy + s.r + 16);
    ctx.restore();
  }

  drawStaticPlate(ctx, world) {
    const s = world.staticCharge;
    const on = s.t > 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (on ? 9 : 2));
    ctx.save();
    if (on) {
      const R = s.R * 0.78;
      const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, R);
      g.addColorStop(0, 'rgba(150,215,255,' + (0.10 + pulse * 0.10) + ')');
      g.addColorStop(0.55, 'rgba(120,190,255,0.05)');
      g.addColorStop(1, 'rgba(120,190,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(190,235,255,' + (0.22 + pulse * 0.4) + ')';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 5; i++) {
        const a = this.time * 3 + i * 1.26;
        const r0 = 20, r1 = 62 + (i % 3) * 24;
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(a) * r0, s.y + Math.sin(a) * r0);
        ctx.lineTo(s.x + Math.cos(a + 0.18) * (r0 + 12), s.y + Math.sin(a + 0.18) * (r0 + 12));
        ctx.lineTo(s.x + Math.cos(a) * r1, s.y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    roundRect(ctx, s.x - 44, s.y - 30, 88, 60, 12);
    const pg = ctx.createLinearGradient(s.x, s.y - 30, s.x, s.y + 30);
    pg.addColorStop(0, on ? 'rgba(70,120,165,0.95)' : 'rgba(48,56,66,0.92)');
    pg.addColorStop(1, 'rgba(16,20,26,0.96)');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = on ? 'rgba(180,230,255,0.85)' : 'rgba(255,240,214,0.18)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 11px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = on ? 'rgba(220,245,255,0.95)' : 'rgba(220,240,255,0.45)';
    ctx.fillText(t(this.lang, 'staticName'), s.x, s.y - 2);
    ctx.font = '500 10px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(200,235,255,' + (on ? 0.8 : 0.35) + ')';
    ctx.fillText(on ? Math.ceil(s.t) + 's' : 'Space', s.x, s.y + 14);
    ctx.restore();
  }

  // ─── v7: gear silhouettes ──────────────────────────────────────────
  // The evolved gear is not a reskin: a nozzle looks like a nozzle, a prism
  // ring glows, tweezers are two steel needles. drawTool dispatches here.
  drawVacuum(ctx, tool, g) {
    const working = !!(tool.sweeping || tool.pinching || tool.wide);
    ctx.save();
    ctx.lineCap = 'round';
    // rubber hose out to the table edge
    ctx.strokeStyle = '#1b1f24';
    ctx.lineWidth = tool.thick * 2.3;
    ctx.beginPath(); ctx.moveTo(tool.x, tool.y); ctx.lineTo(g.base.x, g.base.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,205,235,0.30)';
    ctx.lineWidth = tool.thick * 0.8;
    ctx.beginPath(); ctx.moveTo(tool.x, tool.y); ctx.lineTo(g.base.x, g.base.y); ctx.stroke();
    // steel intake ring
    const R = 16 + (working ? 3 : 0);
    const grad = ctx.createRadialGradient(tool.x, tool.y, R * 0.35, tool.x, tool.y, R + 4);
    grad.addColorStop(0, 'rgba(120,190,230,0.06)');
    grad.addColorStop(0.7, 'rgba(160,210,240,0.22)');
    grad.addColorStop(1, 'rgba(226,240,250,0.86)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R + 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#d5e2ec';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,175,225,0.8)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -(this.time * 26) % 22;
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R + 8, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (working) {
      // inward arrows: the mouth is breathing grains in
      ctx.strokeStyle = 'rgba(170,225,255,0.75)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const a = this.time * 2.2 + i * (TAU / 6);
        const r0 = R + 12, r1 = R + 4;
        ctx.beginPath();
        ctx.moveTo(tool.x + Math.cos(a) * r0, tool.y + Math.sin(a) * r0);
        ctx.lineTo(tool.x + Math.cos(a) * r1, tool.y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawPrism(ctx, tool, g) {
    const working = !!(tool.sweeping || tool.wide);
    ctx.save();
    // glass shaft
    ctx.lineCap = 'round';
    const shaft = ctx.createLinearGradient(tool.x, tool.y, g.base.x, g.base.y);
    shaft.addColorStop(0, 'rgba(236,246,255,0.85)');
    shaft.addColorStop(0.5, 'rgba(180,205,230,0.5)');
    shaft.addColorStop(1, 'rgba(120,140,170,0.25)');
    ctx.strokeStyle = shaft;
    ctx.lineWidth = tool.thick * 1.5;
    ctx.beginPath(); ctx.moveTo(tool.x, tool.y); ctx.lineTo(g.base.x, g.base.y); ctx.stroke();
    // prism head: a small glass triangle with a spectral body
    const r = 15;
    ctx.beginPath();
    ctx.moveTo(tool.x, tool.y - r);
    ctx.lineTo(tool.x + r * 0.92, tool.y + r * 0.62);
    ctx.lineTo(tool.x - r * 0.92, tool.y + r * 0.62);
    ctx.closePath();
    const pg = ctx.createLinearGradient(tool.x - r, tool.y + r, tool.x + r, tool.y - r);
    pg.addColorStop(0, 'rgba(255,140,180,0.55)');
    pg.addColorStop(0.35, 'rgba(255,224,140,0.55)');
    pg.addColorStop(0.62, 'rgba(140,245,205,0.55)');
    pg.addColorStop(1, 'rgba(150,190,255,0.6)');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,252,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // sonic rings
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
    for (let i = 0; i < 2; i++) {
      const rr = r + 7 + i * 9 + pulse * 2;
      ctx.strokeStyle = 'hsla(' + ((this.time * 80 + i * 90) % 360) + ', 85%, 72%, ' + (0.42 - i * 0.14) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(tool.x, tool.y, rr, working ? 0 : 0.6, working ? TAU : TAU - 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------- chopsticks
  // 집히는 범위 링 — 커서 주변에 항상 옅게 떠 있고, 집는 동안에는 또렷하게
  // 커진다. v10.3: 타원 대신 정원(동그란 원) 하나로 그려서 범위가 한눈에 읽힌다.
  drawPickupRing(ctx, tool, world) {
    if (!tool || !tool.active) return;
    const s = (world && world.scale) || 1;
    const grabbing = !!tool.pinching;
    const gapHalf = tool.gap * 0.5;
    // 집게가 벌어진 폭 + 집게 끝이 닿는 여유 = 실제로 집히는 반경
    // (v10.6: 집기 개수 강화가 집게 반경도 넓힌다 — physics.grab과 같은 식)
    const margin = Math.max(3.0, (tool.grab || 16) * s * (tool.blade ? 0.72 : 0.62)) * (tool.reachK || 1);
    const R = Math.max(7, gapHalf + margin);
    ctx.save();

    // ── 집는 중: 금색 실선이 맥동 — 평상시 점선 링과 한눈에 구분된다 ────────
    if (grabbing) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 14);
      ctx.globalAlpha = 0.95 * (0.74 + pulse * 0.26);
      ctx.fillStyle = 'rgba(255,226,150,0.14)';
      ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(72,44,12,0.44)';
      ctx.lineWidth = 5.0;
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,120,0.98)';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,240,196,0.98)';
      ctx.beginPath(); ctx.arc(tool.x, tool.y, 3.0, 0, TAU); ctx.fill();
      ctx.restore();
      return R;
    }

    // ── 평상시(idle): 어떤 밝기/색의 테이블 위에서도 또렷한 고대비 2중 링 ────
    //   바깥 얇은 크림 헤일로 + 진한 브라운 외곽 점선 + 그 위의 선명한 크림 점선
    const a = tool.sweeping ? 1 : 0.92;
    const dash = [7, 6];
    // 옅은 내부 틴트: 원이 배경에 묻히지 않고 '면적'으로 떠 보이게
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(255,244,206,0.10)';
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.fill();
    // 1) 바깥 헤일로: 크림빛이 부드럽게 번지는 테두리 (어두운 테이블에서 경계를 만든다)
    ctx.globalAlpha = 0.30 * a;
    ctx.strokeStyle = 'rgba(255,252,236,1)';
    ctx.lineWidth = 9;
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R + 1.5, 0, TAU); ctx.stroke();
    // 2) 바깥쪽 얇은 크림 링: 원의 끝을 또렷하게 잡아 준다
    ctx.globalAlpha = 0.75 * a;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R + 4.2, 0, TAU); ctx.stroke();
    // 3) 진한 브라운 점선 외곽: 밝은 나무/리넨 위에서도 대비가 살아 있다
    ctx.globalAlpha = 0.90 * a;
    ctx.strokeStyle = 'rgba(56,32,10,1)';
    ctx.lineWidth = 4.4;
    ctx.setLineDash(dash);
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.stroke();
    // 4) 그 위의 선명한 크림 점선: 어두운 테이블에서도 밝게 읽힌다
    ctx.globalAlpha = 0.98 * a;
    ctx.strokeStyle = 'rgba(255,250,226,1)';
    ctx.lineWidth = 2.1;
    ctx.setLineDash(dash);
    ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // 접점의 작은 점: 집게가 닿는 중심
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(255,250,228,1)';
    ctx.beginPath(); ctx.arc(tool.x, tool.y, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
    return R;
  }

  drawTool(ctx, tool, world) {
    if (!tool || !tool.active) return;
    const g = toolGeometry(tool);
    const t = this.table;

    // v11: 분류 방식(모드)은 없어졌다 — 커서 오라는 '작업 중' 상태만 보여 준다.
    if (world && world.magnetSweep && tool.sweeping) {
      ctx.save();
      const R = 104 * (world.scale || 1);
      const gg = ctx.createRadialGradient(tool.x, tool.y, 4, tool.x, tool.y, R);
      gg.addColorStop(0, 'rgba(150,196,255,0.16)');
      gg.addColorStop(0.6, 'rgba(120,170,255,0.06)');
      gg.addColorStop(1, 'rgba(120,170,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(tool.x, tool.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    const touching = !!(tool.sweeping || tool.pinching || tool.wide);
    const hoverLift = touching ? 0 : 8;
    this.drawPickupRing(ctx, tool, world);
    // contact shadow, clipped to the slab so it never paints on the frame
    if (this.q.shadows > 0 && !tool.grounded) {
    ctx.save();
    roundRect(ctx, t.x, t.y, t.w, t.h, t.r);
    ctx.clip();
    ctx.save();
    ctx.globalAlpha = (this.q.shadows === 2 ? 0.62 : 0.34) * (touching ? 1 : 0.62);
    ctx.translate((this.q.shadows === 2 ? 7 : 4) + hoverLift, (this.q.shadows === 2 ? 9 : 5) + hoverLift);
    ctx.fillStyle = 'rgba(92,64,38,0.36)';
    if (this.q.shadows === 2) ctx.filter = 'blur(4px)';
    if (tool.blade) {
      const d = g.d;
      ctx.beginPath();
      ctx.moveTo(g.tips[0].x - d.x * 7, g.tips[0].y - d.y * 7);
      ctx.lineTo(g.tips[1].x - d.x * 7, g.tips[1].y - d.y * 7);
      ctx.lineTo(g.tips[1].x + d.x * 14, g.tips[1].y + d.y * 14);
      ctx.lineTo(g.tips[0].x + d.x * 14, g.tips[0].y + d.y * 14);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.lineCap = 'round';
      ctx.lineWidth = tool.thick * 1.6;
      for (const tip of g.tips) {
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(g.base.x, g.base.y);
        ctx.stroke();
      }
    }
    ctx.filter = 'none';
    ctx.restore();
    ctx.restore();
    }

    // ─── v10: 접지(쓸어 밀기) — 그림자 대신 테이블에 딱 붙은 접촉면을 그린다
    if (tool.grounded) {
      ctx.save();
      const gg = ctx.createLinearGradient(g.tips[0].x, g.tips[0].y, g.tips[1].x, g.tips[1].y);
      gg.addColorStop(0, 'rgba(96,68,40,0.26)');
      gg.addColorStop(0.5, 'rgba(96,68,40,0.34)');
      gg.addColorStop(1, 'rgba(96,68,40,0.26)');
      ctx.strokeStyle = gg;
      ctx.lineWidth = tool.thick * (tool.blade ? 4.4 : 3.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(g.tips[0].x, g.tips[0].y + 1.5);
      ctx.lineTo(g.tips[1].x, g.tips[1].y + 1.5);
      ctx.stroke();
      // 접지 이펙트: 작업면 앞쪽에 밀려나는 미세한 먼지 띠
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = 'rgba(255,250,232,0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(g.tips[0].x - g.d.x * 2, g.tips[0].y - g.d.y * 2);
      ctx.lineTo(g.tips[1].x - g.d.x * 2, g.tips[1].y - g.d.y * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ─── v7: the silhouette follows the equipped tier
    const look = tool.look || 'wood';
    if (tool.blade) {
      const d = g.d;
      const hw = look === 'silicone' ? 15 : 13;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(g.tips[0].x - d.x * hw, g.tips[0].y - d.y * hw);
      ctx.lineTo(g.tips[1].x - d.x * hw, g.tips[1].y - d.y * hw);
      ctx.lineTo(g.tips[1].x + d.x * hw, g.tips[1].y + d.y * hw);
      ctx.lineTo(g.tips[0].x + d.x * hw, g.tips[0].y + d.y * hw);
      ctx.closePath();
      const grd = ctx.createLinearGradient(g.tips[0].x - d.x * hw, g.tips[0].y - d.y * hw, g.tips[0].x + d.x * hw, g.tips[0].y + d.y * hw);
      if (look === 'silicone') {
        grd.addColorStop(0, '#39424b');
        grd.addColorStop(0.42, '#8b98a4');
        grd.addColorStop(1, '#2b323a');
      } else {
        grd.addColorStop(0, '#2c2f33');
        grd.addColorStop(0.4, '#6e747c');
        grd.addColorStop(1, '#22262a');
      }
      ctx.fillStyle = grd;
      ctx.fill();
      // a darker rim keeps the blade from melting into a pale table
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(38,46,54,0.55)';
      ctx.stroke();
      // soft silicone lip along the working edge
      ctx.lineWidth = look === 'silicone' ? 6.5 : 5;
      ctx.strokeStyle = look === 'silicone' ? '#cdd8e0' : '#d9cfc0';
      ctx.beginPath();
      ctx.moveTo(g.tips[0].x, g.tips[0].y);
      ctx.lineTo(g.tips[1].x, g.tips[1].y);
      ctx.stroke();
      if (look === 'silicone') {
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(120,190,230,0.55)';
        ctx.beginPath();
        ctx.moveTo(g.tips[0].x, g.tips[0].y + 4);
        ctx.lineTo(g.tips[1].x, g.tips[1].y + 4);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (look === 'vacuum') {
      this.drawVacuum(ctx, tool, g);
    } else if (look === 'prism') {
      this.drawPrism(ctx, tool, g);
    } else {
      // wood / lacquered bamboo / titanium needles
      const pal = look === 'bamboo'
        ? ['#8a5a2e', '#4e2f18', '#241207', '#140a04']
        : look === 'titanium'
          ? ['#f2f7fb', '#b7c4d1', '#6f7d8a', '#3b4550']
          : ['#e9cf9c', '#bd8c52', '#8a5f33', '#4b3218'];
      for (let i = 0; i < 2; i++) {
        const tip = g.tips[i];
        const halo = 1 + (tool.spreadT || 0) * 0.04;
        ctx.save();
        ctx.lineCap = 'round';
        const grad = ctx.createLinearGradient(tip.x, tip.y, g.base.x, g.base.y);
        grad.addColorStop(0, pal[0]);
        grad.addColorStop(0.16, pal[1]);
        grad.addColorStop(0.55, pal[2]);
        grad.addColorStop(1, pal[3]);
        // a soft dark edge first so a pale wooden pair still reads on oak
        ctx.strokeStyle = 'rgba(74,52,32,0.30)';
        ctx.lineWidth = tool.thick * 2.55 * halo * (look === 'titanium' ? 0.78 : 1) + 2.2;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(g.base.x, g.base.y);
        ctx.stroke();
        ctx.strokeStyle = grad;
        ctx.lineWidth = tool.thick * 2.55 * halo * (look === 'titanium' ? 0.78 : 1);
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(g.base.x, g.base.y);
        ctx.stroke();
        // highlight
        ctx.strokeStyle = look === 'titanium' ? 'rgba(255,255,255,0.85)' : look === 'bamboo' ? 'rgba(255,214,150,0.42)' : 'rgba(255,248,228,0.72)';
        ctx.lineWidth = Math.max(0.9, tool.thick * 0.42);
        ctx.beginPath();
        ctx.moveTo(tip.x + 1.2, tip.y + 0.8);
        ctx.lineTo(g.base.x + 1.2, g.base.y + 0.8);
        ctx.stroke();
        // dark side
        ctx.strokeStyle = 'rgba(18,10,4,0.42)';
        ctx.lineWidth = tool.thick * 0.34;
        ctx.beginPath();
        ctx.moveTo(tip.x - 1.4, tip.y + 1.2);
        ctx.lineTo(g.base.x - 1.4, g.base.y + 1.2);
        ctx.stroke();
        if (look === 'bamboo') {
          // grip grooves: two brass rings down each shaft
          ctx.strokeStyle = 'rgba(236,190,110,0.85)';
          ctx.lineWidth = 1.6;
          for (const f of [0.22, 0.4]) {
            const gx = tip.x + (g.base.x - tip.x) * f;
            const gy = tip.y + (g.base.y - tip.y) * f;
            const nx = -(g.base.y - tip.y), ny = (g.base.x - tip.x);
            const nl = Math.hypot(nx, ny) || 1;
            const rr = tool.thick * 1.5;
            ctx.beginPath();
            ctx.moveTo(gx - (nx / nl) * rr, gy - (ny / nl) * rr);
            ctx.lineTo(gx + (nx / nl) * rr, gy + (ny / nl) * rr);
            ctx.stroke();
          }
        }
        if (look === 'titanium') {
          // sharp needle point + a cool glint
          ctx.fillStyle = '#f7fbff';
          ctx.beginPath();
          ctx.moveTo(tip.x + 0.6, tip.y - 6);
          ctx.lineTo(tip.x + 5.2, tip.y + 1.2);
          ctx.lineTo(tip.x + 0.6, tip.y + 3.4);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(190,225,255,0.9)';
          ctx.beginPath();
          ctx.arc(tip.x + 1, tip.y, 1.7, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = look === 'bamboo' ? '#e7c08a' : '#e8d2a2';
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, tool.thick * 1.05, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // pinch glow + closed-tip bracket so "holding" never reads as "one stick"
    if (tool.pinching) {
      ctx.save();
      const tw = 0.5 + 0.5 * Math.sin(this.time * 12);
      const gg = ctx.createRadialGradient(tool.x, tool.y, 0, tool.x, tool.y, 30);
      gg.addColorStop(0, 'rgba(255,236,190,' + (0.24 + tw * 0.16) + ')');
      gg.addColorStop(0.6, 'rgba(255,220,150,0.10)');
      gg.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(tool.x, tool.y, 30, 0, TAU); ctx.fill();

      // two short brackets closing around the pinched grains
      const pp = g.perp;
      const rr = 6 + (world && world.held.length ? 10 + world.held.length * 2.2 : 0);
      ctx.strokeStyle = 'rgba(255,238,196,' + (0.5 + tw * 0.35) + ')';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(tool.x, tool.y, rr, s > 0 ? -0.5 : Math.PI - 0.5, s > 0 ? 0.5 : Math.PI + 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tool.x + pp.x * 2.5 * s, tool.y + pp.y * 2.5 * s);
        ctx.lineTo(tool.x + pp.x * (rr + 5) * s, tool.y + pp.y * (rr + 5) * s);
        ctx.stroke();
      }
      ctx.restore();
    }

    // on-cursor spread indicator: a subtle ruler between the tips while adjusting
    if (tool.spreadHint > 0 && !tool.blade) {
      const a = Math.min(1, tool.spreadHint);
      const p0 = g.tips[0], p1 = g.tips[1];
      ctx.save();
      ctx.globalAlpha = 0.6 * a;
      ctx.strokeStyle = 'rgba(255,232,180,0.9)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(255,238,200,0.95)';
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * 5, ny = (dx / L) * 5;
      const ends = [p0, p1];
      for (let i = 0; i < ends.length; i++) {
        ctx.beginPath();
        ctx.moveTo(ends[i].x + nx, ends[i].y + ny);
        ctx.lineTo(ends[i].x - nx, ends[i].y - ny);
        ctx.stroke();
      }
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
      const pct = Math.round((tool.spreadPct == null ? clamp((tool.spread + 0.35) / 1.75, 0, 1) : tool.spreadPct) * 100);
      const txt = '벌림 ' + pct + '%' + (Math.abs(tool.angle || 0) > 0.02 ? ' · 각도 ' + Math.round((tool.angle || 0) * 180 / Math.PI) + '°' : '');
      ctx.globalAlpha = 0.9 * a;
      ctx.font = '600 11px "IBM Plex Sans KR", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(255,252,244,0.94)';
      roundRect(ctx, mx - tw / 2 - 7, my - 17, tw + 14, 17, 8.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(198,170,130,0.70)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(62,44,26,0.94)';
      ctx.fillText(txt, mx, my - 8.5);
      ctx.restore();
    }
  }

  drawPourHint(ctx, world) {
    const b = world.bounds;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.textAlign = 'center';
    ctx.font = '500 13px "IBM Plex Sans KR", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,215,0.5)';
    ctx.restore();
  }

  // ------------------------------------------------------------------ texts
  addText(x, y, text, color, size) {
    this.texts.push({ x: x, y: y, text: text, color: color || '#8a5a17', size: size || 20, t: 0, life: 1.5 });
  }

  addSparkle(x, y, n, color) {
    if (!this.q.particles) return;
    const count = Math.max(1, Math.round(n * this.q.particles));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const s = 30 + Math.random() * 90;
      this.sparkles.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        t: 0, life: 0.5 + Math.random() * 0.5, color: color || 'rgba(214,156,66,'
      });
    }
  }

  // ─── v10 손맛(Juice) 이펙트 ────────────────────────────────────────
  // 집을 때: 짧고 또롯한 스냅 + 팝 / 내려놓을 때: 착지 링 + 바운스
  addPop(x, y, color) {
    if (!this.q.particles) return;
    this.pops.push({ x: x, y: y, t: 0, life: 0.24, color: color || 'rgba(255,238,196,' });
  }

  addRing(x, y, color, R) {
    this.rings.push({ x: x, y: y, t: 0, life: 0.46, R: R || 34, color: color || 'rgba(255,226,168,' });
  }

  // v12: 공명 연쇄 — 담긴 알갱이에서 끌려오는 알갱이들로 빛줄기가 뻗는다
  addResonance(x, y, links, matId) {
    this.links.push({ x: x, y: y, links: (links || []).slice(0, 6), matId: matId, t: 0, life: 0.6 });
    if (this.links.length > 12) this.links.shift();
  }

  drawLinks(ctx, dt) {
    if (!this.links.length) return;
    for (let i = this.links.length - 1; i >= 0; i--) {
      const L = this.links[i];
      L.t += dt;
      if (L.t > L.life) { this.links.splice(i, 1); continue; }
      const k = L.t / L.life;
      const a = Math.sin(Math.PI * Math.min(1, k)) * 0.85;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(120,226,208,' + (a * 0.85) + ')';
      ctx.lineWidth = 2.2 * (1 - k * 0.5);
      ctx.shadowColor = 'rgba(120,226,208,' + a + ')';
      ctx.shadowBlur = 10;
      for (const q of L.links) {
        ctx.beginPath();
        ctx.moveTo(L.x, L.y);
        const mx = (L.x + q.x) * 0.5 + (Math.random() - 0.5) * 6;
        const my = (L.y + q.y) * 0.5 + (Math.random() - 0.5) * 6;
        ctx.quadraticCurveTo(mx, my, q.x, q.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  addDebris(x, y, n, dirx, diry, tint) {
    if (!this.q.particles) return;
    const count = Math.max(1, Math.round(n * this.q.particles));
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.5;
      const sp = 40 + Math.random() * 120;
      this.debris.push({
        x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6,
        vx: (dirx * 0.5 + spread) * sp, vy: (diry * 0.5 + spread * 0.6) * sp - 20,
        r: 0.8 + Math.random() * 1.7, t: 0, life: 0.3 + Math.random() * 0.35,
        tint: tint || 'rgba(150,120,86,'
      });
    }
  }

  addScratch(x, y, ang) {
    this.scratches.push({ x: x, y: y, ang: ang, t: 0, life: 0.5 });
    if (this.scratches.length > 40) this.scratches.shift();
  }

  addConfetti(x, y, n) {
    if (!this.q.particles) return;
    const cols = ['#e9b949', '#d9734a', '#79a86b', '#6a9ac9', '#c07fb0', '#f2e2b8'];
    const count = Math.max(2, Math.round(n * this.q.particles));
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 160 + Math.random() * 320;
      this.confetti.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 3.2, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9,
        t: 0, life: 1.1 + Math.random() * 0.9,
        col: cols[(Math.random() * cols.length) | 0]
      });
    }
  }

  clearJuice() {
    this.rings.length = 0;
    this.pops.length = 0;
    this.debris.length = 0;
    this.confetti.length = 0;
    this.scratches.length = 0;
  }

  drawJuice(ctx, dt) {
    ctx.save();
    // 짧은 스크래치 궤적 — 쓸기 자국
    for (let i = this.scratches.length - 1; i >= 0; i--) {
      const s = this.scratches[i];
      s.t += dt;
      if (s.t > s.life) { this.scratches.splice(i, 1); continue; }
      const k = 1 - s.t / s.life;
      ctx.globalAlpha = 0.20 * k;
      ctx.strokeStyle = 'rgba(126,98,66,1)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      const L = 9 + (1 - k) * 7;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.ang) * L, s.y - Math.sin(s.ang) * L);
      ctx.lineTo(s.x + Math.cos(s.ang) * L, s.y + Math.sin(s.ang) * L);
      ctx.stroke();
    }
    // 먼지·부스러기
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.t += dt;
      if (d.t > d.life) { this.debris.splice(i, 1); continue; }
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= 0.90; d.vy *= 0.90; d.vy += 120 * dt;
      const k = 1 - d.t / d.life;
      ctx.globalAlpha = 0.55 * k;
      ctx.fillStyle = d.tint + (0.8 * k) + ')';
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.5 + k * 0.7), 0, TAU); ctx.fill();
    }
    // 집기 스냅 팝
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      if (p.t > p.life) { this.pops.splice(i, 1); continue; }
      const k = p.t / p.life;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = p.color + '1)';
      ctx.lineWidth = 2.2 * (1 - k) + 0.6;
      ctx.lineCap = 'round';
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * TAU + k * 0.5;
        const r0 = 5 + k * 13, r1 = r0 + 6 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(ang) * r0, p.y + Math.sin(ang) * r0);
        ctx.lineTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1);
        ctx.stroke();
      }
    }
    // 착지 링
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t > r.life) { this.rings.splice(i, 1); continue; }
      const k = r.t / r.life;
      const e = 1 - Math.pow(1 - k, 2);
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.strokeStyle = r.color + '1)';
      ctx.lineWidth = 2.6 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y + 1, r.R * e, r.R * e * 0.62, 0, 0, TAU);
      ctx.stroke();
    }
    // 정산 축하 색종이
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.t += dt;
      if (c.t > c.life) { this.confetti.splice(i, 1); continue; }
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.vx *= 0.985; c.vy = c.vy * 0.985 + 260 * dt;
      c.rot += c.vr * dt;
      const k = 1 - c.t / c.life;
      ctx.globalAlpha = Math.min(1, k * 1.8) * 0.92;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.col;
      ctx.fillRect(-c.r * 0.5, -c.r * 0.28, c.r, c.r * 0.56);
      ctx.restore();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx, dt) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i];
      tx.t += dt;
      if (tx.t > tx.life) { this.texts.splice(i, 1); continue; }
      const k = tx.t / tx.life;
      const a = k < 0.15 ? k / 0.15 : 1 - Math.pow((k - 0.15) / 0.85, 1.6);
      const y = tx.y - k * 46;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 ' + tx.size + 'px "IBM Plex Sans KR", system-ui, sans-serif';
      // big stamps get a dark plate so they stay readable over the pile
      if (tx.size >= 22) {
        const w = ctx.measureText(tx.text).width;
        roundRect(ctx, tx.x - w / 2 - 16, y - tx.size * 0.78, w + 32, tx.size * 1.56, 12);
        ctx.fillStyle = 'rgba(255,252,244,0.86)';
        ctx.fill();
      }
      ctx.fillStyle = tx.color;
      ctx.shadowColor = 'rgba(255,255,255,0.92)';
      ctx.shadowBlur = 9;
      ctx.fillText(tx.text, tx.x, y);
      ctx.restore();
    }
  }

  drawSparkles(ctx, dt) {
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.t += dt;
      if (s.t > s.life) { this.sparkles.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 0.94; s.vy *= 0.94;
      const k = 1 - s.t / s.life;
      ctx.save();
      ctx.globalAlpha = k * 0.8;
      ctx.fillStyle = s.color + (k * 0.9) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.3 + k * 1.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  clearFX() {
    this.links.length = 0;
    this.texts.length = 0;
    this.sparkles.length = 0;
    this.flows.length = 0;
    this.clearJuice();
  }
}

// ------------------------------------------------------------------ shapes
function drawGrainShape(g, mat, r, ang, gold, cracked) {
  const pal = mat.pal;
  const shape = mat.shape;
  if (shape === 'rice') {
    g.rotate(ang);
    const rx = r * 1.85, ry = r * 0.72;
    const grd = g.createLinearGradient(-rx * 0.4, -ry, rx * 0.4, ry);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.5, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    g.fill();
    // 백미는 크림색 테이블 위에서도 또렷하게: 검은 선 대신 얇은 살색 경계
    g.strokeStyle = 'rgba(124,96,66,0.38)';
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath();
    g.ellipse(-rx * 0.25, -ry * 0.32, rx * 0.42, ry * 0.28, -0.1, 0, TAU);
    g.fill();
    return;
  }
  if (shape === 'bean') {
    g.rotate(ang);
    const rx = r * 1.12, ry = r * 0.9;
    const grd = g.createRadialGradient(-rx * 0.3, -ry * 0.35, rx * 0.1, 0, 0, rx * 1.1);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.55, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    g.fill();
    // crease
    g.strokeStyle = 'rgba(20,8,2,0.65)';
    g.lineWidth = r * 0.22;
    g.beginPath();
    g.ellipse(0, 0, rx * 0.82, ry * 0.24, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = 'rgba(255,220,180,0.28)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.ellipse(0, -1, rx * 0.9, ry * 0.9, 0, Math.PI * 0.9, Math.PI * 1.7);
    g.stroke();
    return;
  }
  if (shape === 'gem') {
    g.rotate(ang);
    const R = r * 1.12;
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const rr = R * (i % 2 ? 0.72 : 1);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.9]);
    }
    const grd = g.createLinearGradient(-R, -R, R, R);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.45, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 0.9;
    g.stroke();
    // facets
    g.strokeStyle = 'rgba(255,255,255,0.42)';
    g.lineWidth = 0.7;
    for (let i = 0; i < 6; i += 2) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.moveTo(-R * 0.3, -R * 0.45);
    g.lineTo(R * 0.1, -R * 0.5);
    g.lineTo(-R * 0.05, -R * 0.1);
    g.closePath();
    g.fill();
    return;
  }
  if (shape === 'nugget') {
    g.rotate(ang);
    const R = r * 1.05;
    g.beginPath();
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = R * (0.72 + ((i * 37) % 11) / 30);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.94;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    const grd = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.2);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.5, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.fill();
    g.strokeStyle = 'rgba(120,80,10,0.42)';
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    g.ellipse(-R * 0.28, -R * 0.34, R * 0.28, R * 0.16, -0.4, 0, TAU);
    g.fill();
    return;
  }
  if (shape === 'chunk') {
    g.rotate(ang);
    const R = r * 1.06;
    g.beginPath();
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU + 0.4;
      const rr = R * (0.78 + ((i * 53) % 13) / 26);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    const grd = g.createLinearGradient(-R, -R, R, R);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.5, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.fill();
    g.strokeStyle = 'rgba(56,40,24,0.22)';
    g.lineWidth = 0.8;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.20)';
    g.beginPath();
    g.moveTo(-R * 0.5, -R * 0.2);
    g.lineTo(R * 0.1, -R * 0.55);
    g.lineTo(R * 0.35, -R * 0.1);
    g.closePath();
    g.fill();
    return;
  }
  if (shape === 'bead') {
    const grd = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r * 1.12);
    grd.addColorStop(0, pal.hi);
    grd.addColorStop(0.5, pal.mid);
    grd.addColorStop(1, pal.lo);
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    // hole
    g.fillStyle = 'rgba(8,10,14,0.75)';
    g.beginPath(); g.arc(0, 0, r * 0.24, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.30)';
    g.lineWidth = 0.8;
    g.beginPath(); g.arc(0, 0, r * 0.24, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.ellipse(-r * 0.35, -r * 0.4, r * 0.22, r * 0.13, -0.6, 0, TAU);
    g.fill();
    // rim dark edge
    g.strokeStyle = pal.rim;
    g.lineWidth = 0.9;
    g.beginPath(); g.arc(0, 0, r - 0.4, 0, TAU); g.stroke();
    return;
  }
  if (shape === 'ball') {
    const grd = g.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.05, 0, 0, r * 1.15);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.28, pal.mid);
    grd.addColorStop(0.82, pal.lo);
    grd.addColorStop(1, pal.rim);
    g.fillStyle = grd;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(48,40,32,0.24)';
    g.lineWidth = 0.7;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.ellipse(-r * 0.34, -r * 0.4, r * 0.2, r * 0.12, -0.7, 0, TAU);
    g.fill();
    return;
  }
  // disc / dot (lentil, millet, black sand dot)
  const squash = shape === 'dot' ? 1 : 0.94;
  const grd = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.06, 0, 0, r * 1.08);
  grd.addColorStop(0, pal.hi);
  grd.addColorStop(0.45, pal.mid);
  grd.addColorStop(0.88, pal.lo);
  grd.addColorStop(1, pal.rim);
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(0, 0, r, r * squash, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(110,84,56,0.30)';
  g.lineWidth = 0.9;
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.ellipse(-r * 0.3, -r * 0.35, r * 0.26, r * 0.15, -0.6, 0, TAU);
  g.fill();
  if (gold) {
    g.strokeStyle = 'rgba(255,240,180,0.9)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(0, 0, r * 0.96, 0, TAU);
    g.stroke();
  }
}

function gripPos(d) {
  if (d.type === 'vibrator') return { x: d.x + d.w * 0.5 + 4, y: d.y - d.h * 0.5 - 4 };
  if (d.type === 'magnet') return { x: d.x + d.w * 0.5 + 4, y: d.y - d.h * 0.5 - 4 };
  if (d.type === 'blower') return { x: d.x, y: d.y - d.h * 0.5 - 7 };
  return { x: d.x, y: d.y - 30 };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function mixHex(a, b, t) {
  const pa = hexNum(a), pb = hexNum(b);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

function hexNum(s) {
  if (s[0] === '#') s = s.slice(1);
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  return parseInt(s, 16);
}

// #rrggbb 또는 #rgb → 0..1 밝기 (대비 판단용)
function hexLum(s) {
  if (typeof s !== 'string') return 0.5;
  const n = hexNum(s);
  const r = ((n >> 16) & 255) / 255;
  const g2 = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g2 + 0.0722 * b;
}
