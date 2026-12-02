// 쓱싹 분류대 v15 — 캔버스 렌더러
//
// 그리는 것: 원목/보석/연금/성운/은하 테이블, 공급 슈트, 색깔 그릇, 알갱이,
// 장비별 커서(젓가락·핀셋·주걱·집게·스위퍼·프리즘), 기믹 콩알, 포물선 궤적,
// 파티클, 플로팅 숫자, 충격파, 배너. 규칙은 game.js가 정한다.

import { COLORS, STAGES } from './config.js?v=20261202v17g';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  return null;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas || null;
    this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    this.w = 1280;
    this.h = 720;
    this.dpr = 1;
    this.time = 0;
    this.lang = 'kr';

    this.texts = [];
    this.pops = [];
    this.rings = [];
    this.bolts = [];
    this.confetti = [];
    this.banners = [];
    this.hint = null;
    this.shakeT = 0;
    this.shakeAmp = 0;
    this.flashT = 0;
    this.flashColor = '255,255,255';
    this.motes = [];
    for (let i = 0; i < 46; i++) this.motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.01 + Math.random() * 0.03, p: Math.random() * 6 });
    this.sprites = new Map();
    this.bg = null;
    this.bgKey = '';
    this.stats = { grains: 0, flights: 0, texts: 0, rings: 0, pops: 0 };
  }

  setSize(w, h, dpr) {
    this.w = Math.max(2, Math.round(w));
    this.h = Math.max(2, Math.round(h));
    this.dpr = dpr || 1;
    if (this.canvas) {
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.canvas.style.width = this.w + 'px';
      this.canvas.style.height = this.h + 'px';
    }
    this.bgKey = '';
  }

  get scale() { return Math.min(this.w / 1280, this.h / 720); }

  layout(game) {
    this.game = game;
    this.bgKey = '';
    this.buildBackground(game);
  }

  clearFX() {
    this.texts = [];
    this.pops = [];
    this.rings = [];
    this.bolts = [];
    this.confetti = [];
    this.banners = [];
    this.hint = null;
    this.flashT = 0;
  }

  // 잭팟·보스 파쇄 같은 '화면이 뒤집히는' 순간의 섬광
  flash(amount, color) {
    this.flashT = Math.max(this.flashT, amount || 0.2);
    this.flashColor = color || '255,255,255';
  }

  // 그릇이 넘쳐 알갱이가 fountain처럼 솟는 연출
  fountain(x, y, color, n) {
    const count = Math.min(48, n || 20);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const sp = 220 + Math.random() * 430;
      this.pops.push({
        x: x + (Math.random() - 0.5) * 40,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 3.4,
        color: Math.random() < 0.3 ? '#fff3c4' : color,
        t: 0,
        life: 0.7 + Math.random() * 0.6,
        spin: Math.random() * 6
      });
    }
    if (this.pops.length > 460) this.pops.splice(0, this.pops.length - 460);
  }

  shake(amp) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = 0.24;
  }

  // v15.1 첫 판 온보딩 — 테이블 위에 얇게 떠 있는 안내 띠
  setHint(text, life) {
    this.hint = { text, t: 0, life: life || 2.5 };
  }

  banner(text, sub, color) {
    // 새 배너가 오면 이전 배너는 빠르게 흐려져 겹침이 남지 않게 한다.
    for (const b of this.banners) {
      if (b.life - b.t > 0.22) b.t = b.life - 0.22;
    }
    this.banners.push({ text, sub: sub || '', color: color || '#ffd75e', t: 0, life: 1.5 });
    if (this.banners.length > 3) this.banners.shift();
  }

  addText(x, y, text, opts = {}) {
    // 같은 자리에 이미 떠 있는 숫자와 겹치면 위로 쌓는다(최대 4단)
    for (let hop = 0; hop < 4; hop++) {
      const clash = this.texts.some((t) => t.t < 0.4 && Math.abs(t.x - x) < 52 && Math.abs(t.y - y) < 24);
      if (!clash) break;
      y -= 26;
    }
    this.texts.push({
      x, y, text,
      color: opts.color || '#fff',
      size: opts.size || 15,
      crit: !!opts.crit,
      gold: !!opts.gold,
      tier: !!opts.tier,
      t: 0,
      life: opts.crit ? 1.15 : 0.85,
      vy: opts.crit ? -74 : -52,
      vx: opts.vx || 0
    });
    if (this.texts.length > 48) this.texts.shift();
  }

  addPop(x, y, color, n, speed) {
    const count = Math.min(34, n || 4);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = (speed || 120) * (0.35 + Math.random() * 0.85);
      this.pops.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        r: 1.3 + Math.random() * 2.4,
        color,
        t: 0,
        life: 0.4 + Math.random() * 0.45
      });
    }
    if (this.pops.length > 240) this.pops.splice(0, this.pops.length - 240);
  }

  addRing(x, y, color, opts = {}) {
    this.rings.push({
      x, y, color,
      r0: opts.r0 == null ? 4 : opts.r0,
      r1: opts.r1 == null ? 40 : opts.r1,
      width: opts.width || 2,
      t: 0,
      life: opts.life || 0.5
    });
    if (this.rings.length > 28) this.rings.shift();
  }

  addBolt(x0, y0, x1, y1, color) {
    this.bolts.push({ x0, y0, x1, y1, color: color || '#fff2b0', t: 0, life: 0.16 });
    if (this.bolts.length > 18) this.bolts.shift();
  }

  addConfetti(n) {
    const count = n || 14;
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: this.w * (0.2 + Math.random() * 0.6),
        y: this.h * 0.32 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 190,
        vy: -80 - Math.random() * 190,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 8,
        w: 4 + Math.random() * 6,
        h: 2 + Math.random() * 4,
        color: ['#e8c078', '#d9985f', '#a9c3cc', '#b3a1c6', '#96c0a4'][i % 5],
        t: 0,
        life: 1.1 + Math.random() * 0.6
      });
    }
  }

  // ─────────────────────────────────────────────────────────── 스프라이트
  spriteKey(color, kind) { return color.id + ':' + kind; }

  grainSprite(color, kind) {
    const key = this.spriteKey(color, kind);
    if (this.sprites.has(key)) return this.sprites.get(key);
    const S = 96;
    const c = makeCanvas(S, S);
    if (!c) { this.sprites.set(key, null); return null; }
    const g = c.getContext('2d');
    const cx = S / 2, cy = S / 2;
    const r = S * 0.34;
    g.translate(cx, cy);
    if (kind === 'giant') {
      drawCrystal(g, r * 1.5, color, 6);
    } else if (kind === 'resonance') {
      drawCrystal(g, r * 0.95, { ...color, fill: '#f0dcb4', light: '#fffaf0', dark: '#9a7a44' }, 5);
      g.globalAlpha = 0.55;
      g.strokeStyle = '#eafcff';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(0, 0, r * 1.35, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    } else if (kind === 'shard') {
      drawCrystal(g, r * 0.55, color, 4);
    } else if (kind === 'gold') {
      // 어두운 후광 위에 금빛 알갱이 + 반짝임
      g.beginPath();
      g.arc(0, 0, r * 1.18, 0, TAU);
      g.fillStyle = 'rgba(120,72,10,.55)';
      g.fill();
      drawGrainShape(g, r, { ...color, fill: '#ffd45e', light: '#fffbe0', dark: '#8f5c0e' });
      g.strokeStyle = 'rgba(255,248,205,.98)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-r * 1.75, 0); g.lineTo(r * 1.75, 0);
      g.moveTo(0, -r * 1.75); g.lineTo(0, r * 1.75);
      g.moveTo(-r * 1.05, -r * 1.05); g.lineTo(r * 1.05, r * 1.05);
      g.moveTo(r * 1.05, -r * 1.05); g.lineTo(-r * 1.05, r * 1.05);
      g.stroke();
    } else if (kind === 'hourglass') {
      drawGimmickOrb(g, r, '#b48bff', '#efe4ff');
      drawHourglass(g, r * 0.78, '#3b2a63', '#e6d7ff');
    } else if (kind === 'magnet') {
      drawGimmickOrb(g, r, '#a9c3cc', '#eef4f2');
      drawMagnet(g, r * 0.8, '#2b6b86', '#d8f7ff');
    } else if (kind === 'bomb') {
      drawGimmickOrb(g, r, '#ff8a5c', '#fff0e2');
      drawBomb(g, r * 0.82);
    } else if (kind === 'split') {
      drawGimmickOrb(g, r, '#ffd75e', '#fff8dc');
      drawSplitBean(g, r * 0.82);
    } else if (kind === 'stone') {
      drawStone(g, r * 1.1);
    } else {
      drawGrainShape(g, r, color);
    }
    this.sprites.set(key, c);
    return c;
  }

  buildBackground(game) {
    const key = game.stage().id + ':' + this.w + 'x' + this.h + ':' + this.dpr;
    if (this.bg && this.bgKey === key) return;
    const c = makeCanvas(this.w * this.dpr, this.h * this.dpr);
    if (!c) { this.bg = null; this.bgKey = key; return; }
    const g = c.getContext('2d');
    g.scale(this.dpr, this.dpr);
    this.paintTable(g, game);
    this.bg = c;
    this.bgKey = key;
  }

  paintTable(g, game) {
    const st = game.stage();
    const pal = st.palette;
    const s = this.scale;
    const w = this.w, h = this.h;

    // 바깥 공기
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, pal.sky);
    sky.addColorStop(1, shade(pal.sky, -0.22));
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const t = game.frame || game.table;
    const rad = 26 * s;
    g.save();
    g.shadowColor = 'rgba(20,12,6,.35)';
    g.shadowBlur = 34 * s;
    g.shadowOffsetY = 14 * s;
    roundRect(g, t.x - 10 * s, t.y - 8 * s, t.w + 20 * s, t.h + 22 * s, rad);
    g.fillStyle = pal.rim;
    g.fill();
    g.restore();

    // 테이블 면
    g.save();
    roundRect(g, t.x, t.y, t.w, t.h, rad - 4);
    g.clip();
    const base = g.createLinearGradient(t.x, t.y, t.x + t.w * 0.35, t.y + t.h);
    base.addColorStop(0, pal.table);
    base.addColorStop(0.55, shade(pal.table, -0.07));
    base.addColorStop(1, pal.table2);
    g.fillStyle = base;
    g.fillRect(t.x, t.y, t.w, t.h);

    // 나뭇결 / 결정 결 — 결이 보여야 '작업대'로 읽힌다
    const lines = st.id === 'wood' ? 34 : 24;
    g.globalAlpha = 0.5;
    for (let i = 0; i < lines; i++) {
      const y = t.y + (i + Math.random() * 0.6) * (t.h / lines);
      g.beginPath();
      g.strokeStyle = i % 3 === 0 ? pal.grain1 : pal.grain2;
      g.globalAlpha = 0.16 + (i % 5) * 0.03;
      g.lineWidth = (1 + (i % 3) * 1.2) * s;
      g.moveTo(t.x, y);
      for (let x = 0; x <= t.w; x += 46 * s) {
        g.lineTo(t.x + x, y + Math.sin((x / (120 * s)) + i) * 6 * s);
      }
      g.stroke();
    }
    // 옹이 — 나무판의 표식 두 곳
    for (let k = 0; k < 3; k++) {
      const kx = t.x + t.w * (0.18 + k * 0.31) + Math.random() * 40 * s;
      const ky = t.y + t.h * (0.30 + (k % 2) * 0.38);
      for (let r = 1; r <= 4; r++) {
        g.beginPath();
        g.strokeStyle = pal.grain2;
        g.globalAlpha = 0.10 + r * 0.02;
        g.lineWidth = 1.1 * s;
        g.ellipse(kx, ky, (7 + r * 6) * s, (4 + r * 4) * s, 0.3, 0, TAU);
        g.stroke();
      }
    }
    // 안쪽 그늘 — 테이블 깊이
    g.globalAlpha = 1;
    const inner = g.createRadialGradient(t.x + t.w / 2, t.y + t.h * 0.45, Math.min(t.w, t.h) * 0.22, t.x + t.w / 2, t.y + t.h * 0.5, Math.max(t.w, t.h) * 0.62);
    inner.addColorStop(0, 'rgba(0,0,0,0)');
    inner.addColorStop(1, 'rgba(0,0,0,.30)');
    g.fillStyle = inner;
    g.fillRect(t.x, t.y, t.w, t.h);
    // 은은한 빛 웅덩이 — 따뜻한 작업등
    const glow = g.createRadialGradient(t.x + t.w * 0.42, t.y + t.h * 0.28, 10, t.x + t.w * 0.42, t.y + t.h * 0.28, t.w * 0.72);
    glow.addColorStop(0, 'rgba(255,214,150,.10)');
    glow.addColorStop(0.55, 'rgba(255,200,130,.03)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 1;
    g.fillStyle = glow;
    g.fillRect(t.x, t.y, t.w, t.h);
    // 가장자리 어두움
    const vig = g.createRadialGradient(t.x + t.w / 2, t.y + t.h / 2, Math.min(t.w, t.h) * 0.30, t.x + t.w / 2, t.y + t.h / 2, Math.max(t.w, t.h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,.42)');
    g.fillStyle = vig;
    g.fillRect(t.x, t.y, t.w, t.h);
    // 안쪽 황동 인레이 한 줄 — 공방 테이블의 상감
    g.strokeStyle = 'rgba(217,180,121,.10)';
    g.lineWidth = 1;
    roundRect(g, t.x + 11 * s, t.y + 11 * s, t.w - 22 * s, t.h - 22 * s, rad - 12);
    g.stroke();
    g.restore();

    // 테이블 테두리 하이라이트 — 황동 헤어라인
    g.save();
    roundRect(g, t.x + 1.5, t.y + 1.5, t.w - 3, t.h - 3, rad - 4);
    g.strokeStyle = 'rgba(217,180,121,.34)';
    g.lineWidth = 1.4;
    g.stroke();
    g.restore();

    // v17 — 벽 그릇이 앉는 좌·우 벽면을 살짝 들어가게 음영 처리
    g.save();
    roundRect(g, t.x, t.y, t.w, t.h, rad - 4);
    g.clip();
    const wallW = 96 * s;
    for (const side of [0, 1]) {
      const wx = side ? t.x + t.w - wallW : t.x;
      const wg = g.createLinearGradient(side ? t.x + t.w : t.x, 0, side ? t.x + t.w - wallW : t.x + wallW, 0);
      wg.addColorStop(0, 'rgba(0,0,0,.34)');
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = wg;
      g.fillRect(wx, t.y, wallW, t.h);
    }
    g.restore();
  }

  // ───────────────────────────────────────────────────────────── 메인 프레임
  draw(game, dt) {
    const ctx = this.ctx;
    if (!ctx) return;
    const d = clamp(dt || 0.016, 0.001, 0.05);
    this.time += d;
    const s = this.scale;
    this.buildBackground(game);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.w, this.h);
    else this.paintTable(ctx, game);

    // 화면 흔들림
    if (this.shakeT > 0) {
      this.shakeT -= d;
      const k = Math.max(0, this.shakeT / 0.24);
      const a = this.shakeAmp * k;
      ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    this.drawChutes(ctx, game, s);
    this.drawHoppers(ctx, game, s);
    this.drawBeacons(ctx, game, s);
    this.drawGrains(ctx, game, s);
    this.drawTarget(ctx, game, s);
    this.drawBoss(ctx, game, s);
    this.drawBumpers(ctx, game, s);
    this.drawGates(ctx, game, s);
    this.drawOrbitAndCursor(ctx, game, s);
    this.drawFlights(ctx, game, s);
    this.drawSpirits(ctx, game, s);
    this.drawEchoes(ctx, game, s);
    this.drawBolts(ctx, d);
    this.drawRings(ctx, d);
    this.drawPops(ctx, d);
    this.drawTexts(ctx, d, s);
    this.drawConfetti(ctx, d);
    this.drawBanners(ctx, d, s);
    this.drawHint(ctx, game, s);
    this.drawOverlays(ctx, game, s);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - d * 1.9);

    this.stats.grains = game.grains.length;
    this.stats.flights = game.flying.length;
    this.stats.texts = this.texts.length;
    this.stats.rings = this.rings.length;
    this.stats.pops = this.pops.length;
    ctx.restore();
  }

  // ───────────────────────────── v17 벽 그릇 — 좌/우(위) 벽에 매달린 통
  // 바닥에 나란히 붙어 있던 그릇을 벽으로 옮겼다. 색을 알려주는 글자 없이
  // 콩알 색과 통 색만으로 읽힌다. 입구는 테이블 안쪽을 향한다.
  drawHoppers(ctx, game, s) {
    for (const h of game.hoppers) {
      const col = h.color;
      const pulse = h.pulse || 0;
      const ripple = h.ripple || 0;
      const vert = h.side !== 'top';
      const w = h.w;
      const hh = h.h;
      const goal = h.goal || 0;
      const prog = goal ? Math.min(1, (h.count || 0) / goal) : 0;
      const fill = goal ? Math.min(0.92, (h.count || 0) / goal) : 0;

      ctx.save();
      // 통 몸통 — 안쪽 면이 열린 황동 테두리 도기
      const bx = vert ? h.x - w / 2 : h.x - w / 2;
      const by = vert ? h.y - hh / 2 : h.y - hh / 2;
      const grad = ctx.createLinearGradient(bx, by, bx + (vert ? w : 0) + (vert ? 0 : w), by + (vert ? hh : 0));
      grad.addColorStop(0, mixHex(col.fill, '#2a1d13', 0.72));
      grad.addColorStop(0.55, mixHex(col.fill, '#1a120c', 0.80));
      grad.addColorStop(1, mixHex(col.fill, '#0d0906', 0.88));
      ctx.beginPath();
      roundRect(ctx, bx, by, w, hh, Math.min(w, hh) * 0.34);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,200,148,.30)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();

      // 담긴 양 — 통 바닥부터 차오르는 색
      if (fill > 0.01) {
        ctx.save();
        ctx.beginPath();
        roundRect(ctx, bx, by, w, hh, Math.min(w, hh) * 0.34);
        ctx.clip();
        const fh = hh * fill;
        const fg = ctx.createLinearGradient(0, by + hh - fh, 0, by + hh);
        fg.addColorStop(0, col.light);
        fg.addColorStop(1, col.fill);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = fg;
        if (vert) ctx.fillRect(bx, by + hh - fh, w, fh);
        else ctx.fillRect(bx, by + hh - fh, w, fh);
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // 입구 — 테이블을 향한 빛나는 틈
      const mx = h.mouthX;
      const my = h.mouthY;
      const magenta = col.glow || col.fill;
      ctx.save();
      ctx.shadowColor = magenta;
      ctx.shadowBlur = (10 + pulse * 16 + ripple * 12) * s;
      ctx.beginPath();
      if (vert) ctx.ellipse(mx, my, w * 0.13, hh * 0.30, 0, 0, TAU);
      else ctx.ellipse(mx, my, w * 0.30, hh * 0.13, 0, 0, TAU);
      const mg = ctx.createRadialGradient(mx, my, 1, mx, my, Math.max(w, hh) * 0.3);
      mg.addColorStop(0, 'rgba(255,252,240,.92)');
      mg.addColorStop(0.45, col.light);
      mg.addColorStop(1, col.fill);
      ctx.fillStyle = mg;
      ctx.globalAlpha = 0.55 + pulse * 0.35 + ripple * 0.25;
      ctx.fill();
      ctx.restore();

      // 목표 진행 — 입구를 따라 흐르는 빛의 길이
      if (prog > 0.001) {
        ctx.save();
        ctx.strokeStyle = prog > 0.82 ? '#fff3c4' : col.light;
        ctx.lineWidth = (2.4 + (h.jackpotPulse || 0) * 3) * s;
        ctx.shadowColor = magenta;
        ctx.shadowBlur = prog > 0.82 ? 14 : 6;
        ctx.beginPath();
        if (vert) ctx.ellipse(mx, my, w * 0.18, hh * 0.33, 0, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
        else ctx.ellipse(mx, my, w * 0.33, hh * 0.18, 0, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
        ctx.stroke();
        ctx.restore();
      }

      // 조준 중인 통 — 살짝 밝아진다(글자 없이)
      const aim = game.swipeAim;
      if (aim && aim.index === h.i && aim.ok) {
        const beat = 0.5 + 0.5 * Math.sin(this.time * 10);
        ctx.beginPath();
        roundRect(ctx, bx - 2 * s, by - 2 * s, w + 4 * s, hh + 4 * s, Math.min(w, hh) * 0.34);
        ctx.strokeStyle = col.light;
        ctx.globalAlpha = 0.25 + beat * 0.35;
        ctx.lineWidth = (2 + beat * 2) * s;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 담긴 수 — 숫자만
      const lum = luminance(col.fill);
      const ink = lum > 0.62 ? 'rgba(28,20,12,.85)' : 'rgba(255,250,238,.92)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${12 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
      ctx.fillStyle = ink;
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 4;
      const tx = vert ? h.x : h.x;
      const ty = vert ? by + hh - 14 * s : by + hh - 15 * s;
      ctx.fillText(String(h.count || 0), tx, ty);
      ctx.shadowBlur = 0;
      if (h.level) {
        ctx.font = `700 ${9 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
        ctx.fillStyle = col.light;
        ctx.fillText('+' + h.level, tx, ty - 15 * s);
      }
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }

  // ───────────────────── v17 타겟팅 — 커서 아래 첫 콩알 링 + 목표 통 화살표
  drawTarget(ctx, game, s) {
    const t = game.target;
    if (!t || !t.g || !t.g.alive) return;
    const g = t.g;
    const hop = t.hop;
    if (!hop) return;
    const col = COLORS[g.color] || COLORS[0];
    const beat = 0.5 + 0.5 * Math.sin(this.time * 9);
    const R = Math.max(9 * s, g.r * 1.62 + beat * 2);
    ctx.save();
    // 대상 콩알 자체를 밝힌다 — 링 안의 어느 알인지 헷갈리지 않게
    const halo = ctx.createRadialGradient(g.x, g.y, 1, g.x, g.y, R * 1.5);
    halo.addColorStop(0, 'rgba(255,250,232,.30)');
    halo.addColorStop(1, 'rgba(255,250,232,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(g.x, g.y, R * 1.5, 0, TAU);
    ctx.fill();
    // 링 하이라이트
    ctx.strokeStyle = 'rgba(255,248,224,.92)';
    ctx.lineWidth = 2 * s;
    ctx.shadowColor = col.light || '#fff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(g.x, g.y, R, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // 네 귀퉁이 틱
    ctx.strokeStyle = col.light || '#fff';
    ctx.lineWidth = 2.2 * s;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(g.x + Math.cos(a) * (R + 2 * s), g.y + Math.sin(a) * (R + 2 * s));
      ctx.lineTo(g.x + Math.cos(a) * (R + 7 * s), g.y + Math.sin(a) * (R + 7 * s));
      ctx.stroke();
    }
    // 목표 통 방향 미니 화살표 — 콩알에서 통 입구를 향해
    const dx = hop.mouthX - g.x;
    const dy = hop.mouthY - g.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const start = R + 10 * s;
    const len = Math.min(d * 0.55, 78 * s);
    const x0 = g.x + ux * start;
    const y0 = g.y + uy * start;
    const x1 = g.x + ux * (start + len);
    const y1 = g.y + uy * (start + len);
    ctx.strokeStyle = col.glow || col.fill;
    ctx.globalAlpha = 0.5 + beat * 0.35;
    ctx.lineWidth = 2.4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // 화살촉
    const a = Math.atan2(uy, ux);
    const ah = 8 * s;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a - 0.5) * ah, y1 - Math.sin(a - 0.5) * ah);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a + 0.5) * ah, y1 - Math.sin(a + 0.5) * ah);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawGrains(ctx, game, s) {
    // 알갱이가 화면을 넘치면 회전·그림자 없이 스프라이트만 찍어 프레임을 지킨다.
    const busy = game.grains.length > 240;
    for (const g of game.grains) {
      if (!g.alive) continue;
      const col = COLORS[g.color];
      const sprite = this.grainSprite(col, g.kind);
      const size = g.r * 2.9;
      if (busy && sprite && g.kind !== 'giant' && g.kind !== 'stone' && g.r < 9.6) {
        ctx.drawImage(sprite, g.x - size / 2, g.y - size / 2, size, size);
        continue;
      }
      ctx.save();
      ctx.translate(g.x, g.y);
      // 그림자
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = '#1a1108';
      ctx.beginPath();
      ctx.ellipse(g.r * 0.24, g.r * 0.38, g.r * 0.98, g.r * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.rotate(g.angle);
      if (sprite) {
        ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      } else {
        ctx.fillStyle = g.kind === 'gold' ? '#ffd45e' : col.fill;
        ctx.beginPath(); ctx.arc(0, 0, g.r, 0, TAU); ctx.fill();
      }
      if (g.kind === 'giant') {
        const charge = clamp((g.charge || 0) / 1.5, 0, 1);
        if (charge > 0.02) {
          ctx.globalAlpha = 0.35 + charge * 0.5;
          ctx.strokeStyle = col.light;
          ctx.lineWidth = 2 + charge * 3;
          ctx.beginPath(); ctx.arc(0, 0, g.r * (1.25 - charge * 0.15), 0, TAU); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      if (g.kind === 'gold') {
        const tw = 0.5 + 0.5 * Math.sin(this.time * 6 + g.seed * 9);
        ctx.globalAlpha = 0.35 + tw * 0.4;
        ctx.strokeStyle = '#fff2b0';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(0, 0, g.r * (1.5 + tw * 0.3), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (g.kind === 'hourglass' || g.kind === 'magnet' || g.kind === 'bomb' || g.kind === 'split') {
        const tw = 0.5 + 0.5 * Math.sin(this.time * 4.2 + g.seed * 7);
        const ink = g.kind === 'hourglass' ? '#c4b0d2' : g.kind === 'magnet' ? '#b9cfd2' : g.kind === 'bomb' ? '#e0a07c' : '#f0d8ac';
        ctx.globalAlpha = 0.28 + tw * 0.34;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, g.r * (1.55 + tw * 0.35), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (g.kind === 'stone') {
        const crack = clamp((g.charge || 0) / 1.1, 0, 1);
        if (crack > 0.03) {
          ctx.globalAlpha = 0.4 + crack * 0.5;
          ctx.strokeStyle = '#ffe9a8';
          ctx.lineWidth = 1.2 + crack * 2.2;
          ctx.beginPath();
          ctx.moveTo(-g.r * 0.5, -g.r * 0.2);
          ctx.lineTo(0, 0);
          ctx.lineTo(g.r * 0.32, -g.r * 0.5);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }
  }

  // ───────────────────────────────────────── v15 지속 공급 슈트
  drawChutes(ctx, game, s) {
    if (!game.chutes || !game.chutes.length) return;
    for (const ch of game.chutes) {
      const col = COLORS[ch.color] || COLORS[0];
      const kick = ch.kick || 0;
      const x = ch.x;
      const mouth = ch.mouthY;
      const w = ch.w * (1 + kick * 0.08);
      ctx.save();
      // 슈트 몸통 — 테이블 위에 매달린 황동 깔때기
      const top = game.table.y + 2 * s;
      const grad = ctx.createLinearGradient(0, top, 0, mouth);
      grad.addColorStop(0, '#6d5535');
      grad.addColorStop(0.62, '#453322');
      grad.addColorStop(1, '#2a1f15');
      ctx.beginPath();
      ctx.moveTo(x - w * 0.78, top);
      ctx.lineTo(x + w * 0.78, top);
      ctx.lineTo(x + w * 0.34, mouth - 4 * s);
      ctx.lineTo(x - w * 0.34, mouth - 4 * s);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(217,180,121,.34)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      // 세로 골 황동 리브
      ctx.strokeStyle = 'rgba(240,216,172,.12)';
      ctx.lineWidth = 1 * s;
      for (const u of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(x + w * 0.78 * u, top);
        ctx.lineTo(x + w * 0.34 * u, mouth - 4 * s);
        ctx.stroke();
      }
      // 입구 테 — 어떤 색이 나오는지 얇은 색 띠로만 알린다
      ctx.beginPath();
      ctx.ellipse(x, mouth - 3 * s, w * 0.34, 5 * s, 0, 0, TAU);
      ctx.fillStyle = 'rgba(10,8,6,.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(217,180,121,.55)';
      ctx.globalAlpha = 0.7 + kick * 0.3;
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, mouth - 3 * s, w * 0.34, 5 * s, 0, 0, TAU);
      ctx.strokeStyle = col.light;
      ctx.globalAlpha = 0.35 + kick * 0.55;
      ctx.lineWidth = (1.6 + kick * 2.2) * s;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // 흘러내리는 콩알 결
      const n = 3;
      for (let i = 0; i < n; i++) {
        const u = ((this.time * (0.55 + i * 0.18) + ch.phase + i * 0.33) % 1);
        const yy = top + (mouth - top) * u;
        const xx = x + Math.sin(u * 6 + i) * w * 0.22;
        ctx.globalAlpha = 0.18 + (1 - u) * 0.4;
        ctx.fillStyle = col.light;
        ctx.beginPath();
        ctx.arc(xx, yy, (1.6 + kick * 1.4) * s, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 이름표
      ctx.font = `600 ${8.5 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(217,180,121,.75)';
      ctx.fillText('SUPPLY', x, top + 12 * s);
      ctx.restore();
    }
  }

  // ─────────────────────────────────── v16.1 물리 핀볼 범퍼 — 황동 기계식 링
  drawBumpers(ctx, game, s) {
    const list = game.bumpers || [];
    if (!list.length) return;
    const t = this.time;
    for (const b of list) {
      const hit = b.hit || 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + b.phase);
      const r = b.r * (1 + hit * 0.14);
      ctx.save();

      // 테이블에 떨어진 그림자
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#0c0805';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + r * 0.24, r * 1.02, r * 0.9, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 바깥 회전 눈금 — 범퍼가 살아 움직이는 느낌만 준다
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(t * 0.55 * (b.spin || 1));
      ctx.strokeStyle = `rgba(217,180,121,${0.26 + pulse * 0.14 + hit * 0.35})`;
      ctx.lineWidth = 1.1 * s;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 1.26, Math.sin(a) * r * 1.26);
        ctx.lineTo(Math.cos(a) * r * (1.34 + hit * 0.08), Math.sin(a) * r * (1.34 + hit * 0.08));
        ctx.stroke();
      }
      ctx.restore();

      // 외곽 황동 링
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 1.07, 0, TAU);
      ctx.strokeStyle = `rgba(240,216,172,${0.5 + pulse * 0.12 + hit * 0.4})`;
      ctx.lineWidth = (1.5 + hit * 1.6) * s;
      ctx.stroke();

      // 본체 — 어두운 청동 원판
      const body = ctx.createRadialGradient(b.x - r * 0.34, b.y - r * 0.4, r * 0.08, b.x, b.y, r);
      body.addColorStop(0, '#7d6344');
      body.addColorStop(0.55, '#4b3826');
      body.addColorStop(1, '#241a12');
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TAU);
      ctx.fillStyle = body;
      ctx.fill();
      ctx.strokeStyle = `rgba(217,180,121,${0.35 + hit * 0.4})`;
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();

      // 코어 캡 — 크림 원판 + 앰버 심
      const core = ctx.createRadialGradient(b.x - r * 0.14, b.y - r * 0.18, 1, b.x, b.y, r * 0.46);
      core.addColorStop(0, '#fffaf0');
      core.addColorStop(0.62, '#f0d8a8');
      core.addColorStop(1, '#b8894c');
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.46, 0, TAU);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.strokeStyle = 'rgba(74,52,26,.55)';
      ctx.lineWidth = 1 * s;
      ctx.stroke();
      // 작은 황동 캡 + 하이라이트 — 눈동자가 아니라 '기계식 램프'
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.13, 0, TAU);
      ctx.fillStyle = '#8a6a3f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.3, Math.PI * 1.1, Math.PI * 1.62);
      ctx.strokeStyle = 'rgba(255,252,240,.55)';
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();

      // 타격 시 따뜻한 앰버 파동
      if (hit > 0.02) {
        ctx.globalAlpha = hit * 0.22;
        ctx.fillStyle = '#ffb45c';
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 1.4, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = hit * 0.8;
        ctx.strokeStyle = '#ffcf8a';
        ctx.lineWidth = 2.2 * s;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * (1.12 + (1 - hit) * 1.5), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // v17 — 분열 범퍼:배율 명판 없이 '쪼개지는 톡니'만 보여준다.
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(t * 0.5 * (b.spin || 1));
      ctx.strokeStyle = `rgba(255,236,190,${0.30 + hit * 0.5})`;
      ctx.lineWidth = 2 * s;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
        ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }
  }

  // ───────────────────────────── v16.1 배율 게이트(×2/×3/×5) — 황동 기둥 + 빛 커튼
  drawGates(ctx, game, s) {
    const list = game.gates || [];
    if (!list.length) return;
    const t = this.time;
    for (const g of list) {
      const flash = g.flash || 0;
      const w = g.w * (1 + flash * 0.1);
      const h = 34 * s;
      const x = g.x;
      const y = g.y;
      ctx.save();

      // 커튼 — 가운데는 은은한 에메랄드, 가장자리는 골드로 흐르는 빛
      const curtain = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      curtain.addColorStop(0, 'rgba(217,180,121,0)');
      curtain.addColorStop(0.18, `rgba(228,192,134,${0.4 + flash * 0.3})`);
      curtain.addColorStop(0.5, `rgba(166,208,182,${0.46 + flash * 0.32})`);
      curtain.addColorStop(0.82, `rgba(228,192,134,${0.4 + flash * 0.3})`);
      curtain.addColorStop(1, 'rgba(217,180,121,0)');
      ctx.fillStyle = curtain;
      ctx.fillRect(x - w / 2, y - h * 0.55, w, h * 1.15);
      // 커튼 안쪽 빛 — 아래로 갈수록 번지는 온기
      const breath = 0.5 + 0.5 * Math.sin(t * 1.8 + (g.phase || 0));
      const innerLight = ctx.createLinearGradient(0, y - h * 0.5, 0, y + h * 0.6);
      innerLight.addColorStop(0, `rgba(255,236,196,${0.05 + flash * 0.2})`);
      innerLight.addColorStop(0.65, `rgba(206,232,212,${(0.1 + breath * 0.06) + flash * 0.24})`);
      innerLight.addColorStop(1, 'rgba(255,236,196,0)');
      ctx.fillStyle = innerLight;
      ctx.fillRect(x - w / 2, y - h * 0.5, w, h * 1.1);

      // 흔들리는 커튼 실
      ctx.strokeStyle = `rgba(240,216,172,${0.1 + flash * 0.22})`;
      ctx.lineWidth = 1 * s;
      for (let i = 0; i <= 5; i++) {
        const px = x - w / 2 + (i / 5) * w;
        const sw = Math.sin(t * 2 + i * 0.7 + (g.phase || 0)) * 2 * s;
        ctx.beginPath();
        ctx.moveTo(px, y - h * 0.5);
        ctx.lineTo(px + sw, y + h * 0.55);
        ctx.stroke();
      }

      // 좌우 황동 기둥
      for (const side of [-1, 1]) {
        const px = x + side * w / 2;
        const post = ctx.createLinearGradient(px - 2 * s, 0, px + 2 * s, 0);
        post.addColorStop(0, '#7b5b34');
        post.addColorStop(0.45, '#f0d8ac');
        post.addColorStop(1, '#6d4f2c');
        ctx.fillStyle = post;
        ctx.fillRect(px - 2 * s, y - h, 4 * s, h * 1.62);
        ctx.beginPath();
        ctx.arc(px, y - h, 3.6 * s, 0, TAU);
        ctx.fillStyle = '#f0d8ac';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, y + h * 0.62, 2.8 * s, 0, TAU);
        ctx.fillStyle = '#c9a06a';
        ctx.fill();
      }

      // 위/아래 황동 레일
      ctx.strokeStyle = `rgba(217,180,121,${0.5 + flash * 0.4})`;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath(); ctx.moveTo(x - w / 2, y - h); ctx.lineTo(x + w / 2, y - h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - w / 2, y + h * 0.62); ctx.lineTo(x + w / 2, y + h * 0.62); ctx.stroke();

      // 배율 배지 — 레일 위의 작은 황동 명판
      const label = '×' + g.mult;
      ctx.font = `800 ${13.5 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const by = y - h - 7 * s;
      // 명판을 레일에 붙이는 짧은 황동 걸쇠
      ctx.strokeStyle = 'rgba(217,180,121,.55)';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(x, by + 5 * s);
      ctx.lineTo(x, y - h);
      ctx.stroke();
      ctx.fillStyle = 'rgba(18,13,9,.94)';
      roundRect(ctx, x - tw / 2 - 9 * s, by - 13 * s, tw + 18 * s, 18 * s, 6 * s);
      ctx.fill();
      ctx.strokeStyle = flash > 0.1 ? '#ffe1a8' : 'rgba(217,180,121,.72)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      ctx.textAlign = 'center';
      if (flash > 0.1) { ctx.shadowColor = 'rgba(255,205,130,.9)'; ctx.shadowBlur = 14; }
      ctx.fillStyle = flash > 0.1 ? '#fff8e6' : '#f0d8ac';
      ctx.fillText(label, x, by + 1.5 * s);
      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }

  // ───────────────────────────────────── v14 대왕 결정체
  drawBoss(ctx, game, s) {
    const b = game.boss;
    if (!b || !b.alive) return;
    const t = this.time;
    const pct = Math.max(0, b.hp / b.maxHp);
    const hit = b.hit || 0;
    const remain = Math.max(0, 1 - b.t / b.life);
    ctx.save();
    ctx.translate(b.x, b.y);

    // 흡입 오라
    const aura = ctx.createRadialGradient(0, 0, b.r * 0.2, 0, 0, b.r * 2.3);
    aura.addColorStop(0, 'rgba(255,200,120,.26)');
    aura.addColorStop(0.6, 'rgba(220,160,90,.09)');
    aura.addColorStop(1, 'rgba(220,160,90,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 2.3, 0, TAU); ctx.fill();

    // 흡수되는 알갱이 방향 표시 — 회전하는 나선
    ctx.save();
    ctx.rotate(t * 0.9);
    for (let a = 0; a < 3; a++) {
      ctx.beginPath();
      for (let k = 0; k <= 18; k++) {
        const u = k / 18;
        const rad = b.r * (1.1 + u * 1.1);
        const ang = (a / 3) * TAU + u * 2.1;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,214,150,.3)';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();
    }
    ctx.restore();

    // 본체 — 거대한 결정
    ctx.save();
    ctx.rotate(b.angle);
    const scale = 1 + hit * 0.06 + Math.sin(t * 3) * 0.012;
    ctx.scale(scale, scale);
    const grad = ctx.createLinearGradient(-b.r, -b.r, b.r, b.r);
    grad.addColorStop(0, '#fff8ea');
    grad.addColorStop(0.4, '#e8c078');
    grad.addColorStop(1, '#7a4f24');
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i / 7) * TAU;
      const ra = b.r * (i % 2 === 0 ? 1 : 0.72);
      const x = Math.cos(a) * ra;
      const y = Math.sin(a) * ra;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
    // 내부 코어
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r * 0.6);
    core.addColorStop(0, `rgba(255,255,255,${0.55 + 0.25 * Math.sin(t * 5)})`);
    core.addColorStop(0.5, 'rgba(255,190,110,.32)');
    core.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 0.6, 0, TAU); ctx.fill();
    // 금이 간 모양 — HP가 줄수록 많아진다
    const cracks = Math.min(6, Math.round((1 - pct) * 7));
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1.4 * s;
    for (let i = 0; i < cracks; i++) {
      const a = (i / 6) * TAU + b.seed;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * b.r * 0.15, Math.sin(a) * b.r * 0.15);
      ctx.lineTo(Math.cos(a + 0.25) * b.r * 0.55, Math.sin(a + 0.25) * b.r * 0.55);
      ctx.lineTo(Math.cos(a - 0.1) * b.r * 0.95, Math.sin(a - 0.1) * b.r * 0.95);
      ctx.stroke();
    }
    ctx.restore();

    // HP 바 + 이름
    const w = Math.max(120 * s, b.r * 3.2);
    const y0 = -b.r - 34 * s;
    ctx.fillStyle = 'rgba(6,14,24,.72)';
    roundRect(ctx, -w / 2, y0, w, 13 * s, 6 * s);
    ctx.fill();
    const hpGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    hpGrad.addColorStop(0, '#e8c078');
    hpGrad.addColorStop(1, '#b9a6ff');
    ctx.fillStyle = hpGrad;
    roundRect(ctx, -w / 2 + 1.5 * s, y0 + 1.5 * s, Math.max(0, (w - 3 * s) * pct), 10 * s, 5 * s);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `700 ${11 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(232,248,255,.95)';
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 4;
    ctx.fillText(String(Math.max(0, Math.ceil(b.hp))), 0, y0 - 6 * s);
    // 남은 시간 얇은 바
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(-w / 2, y0 + 15 * s, w, 2 * s);
    ctx.fillStyle = remain < 0.3 ? 'rgba(255,110,90,.9)' : 'rgba(255,240,180,.55)';
    ctx.fillRect(-w / 2, y0 + 15 * s, w * remain, 2 * s);
    ctx.restore();
  }

  drawOrbitAndCursor(ctx, game, s) {
    // 정산/타이틀에서는 도구 커서를 그리지 않는다(화면을 깨끗하게).
    if (game.mode !== 'run') return;
    const c = game.cursor;
    const R = game.toolRadius ? game.toolRadius() : game.vortexRadius();
    const fever = game.feverTime > 0;
    const t = this.time;
    const tool = game.tool ? game.tool() : null;
    const mode = tool ? tool.mode : 'vortex';

    // 방향 스치기 조준 — 어느 그릇 쪽으로 치는지 커서 주변에 바로 보여준다.
    this.drawSwipeAim(ctx, game, s);

    // 장비별 커서 — v15의 손맛은 여기서 갈린다.
    if (mode === 'flick') {
      this.drawFlickCursor(ctx, game, s, R, tool);
      this.drawSwings(ctx, game, s, tool);
      return;
    }
    if (mode === 'sweep') {
      this.drawSweepCursor(ctx, game, s, R, tool);
      this.drawSwings(ctx, game, s, tool);
      return;
    }

    // 쓸고 지나간 자리 — 마지막 몇 초의 궤적이 옅게 남는다
    if (!this._trail) this._trail = [];
    const tr = this._trail;
    const last = tr[tr.length - 1];
    if (!last || Math.hypot(last.x - c.x, last.y - c.y) > 3) tr.push({ x: c.x, y: c.y, t: 0 });
    for (const p of tr) p.t += 0.016;
    while (tr.length && tr[0].t > 0.4) tr.shift();
    if (tr.length > 3) {
      // 지나간 자리의 빛가루 — 리본 대신 잔잔한 점으로
      for (let i = 2; i < tr.length; i += 2) {
        const k = 1 - tr[i].t / 0.4;
        if (k <= 0) continue;
        const rad = Math.max(1.1, R * 0.032 * k);
        ctx.globalAlpha = 0.22 * k;
        ctx.fillStyle = fever ? '#ffe6b0' : '#ffe9c8';
        ctx.beginPath();
        ctx.arc(tr[i].x + ((i % 3) - 1) * 5, tr[i].y + ((i % 5) - 2) * 3, rad, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 소용돌이 그림자 웅덩이 (테이블에서 살짝 떠 보이게)
    const shadow = ctx.createRadialGradient(c.x, c.y + R * 0.12, R * 0.1, c.x, c.y + R * 0.12, R * 1.05);
    shadow.addColorStop(0, 'rgba(20,10,4,.20)');
    shadow.addColorStop(0.7, 'rgba(20,10,4,.08)');
    shadow.addColorStop(1, 'rgba(20,10,4,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + R * 0.12, R * 1.05, R * 0.92, 0, 0, TAU);
    ctx.fill();

    const grad = ctx.createRadialGradient(c.x, c.y, R * 0.08, c.x, c.y, R);
    grad.addColorStop(0, fever ? 'rgba(255,224,150,.55)' : 'rgba(255,236,205,.4)');
    grad.addColorStop(0.5, fever ? 'rgba(255,170,80,.20)' : 'rgba(255,205,140,.14)');
    grad.addColorStop(1, 'rgba(255,205,140,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R, 0, TAU);
    ctx.fill();

    // 회전하는 나선 팔
    const arms = fever ? 6 : 5;
    const spin = t * (fever ? 4.6 : 3.2);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    for (let a = 0; a < arms; a++) {
      const base = spin + (a / arms) * TAU;
      ctx.beginPath();
      for (let k = 0; k <= 26; k++) {
        const u = k / 26;
        const rad = R * (0.1 + u * 0.92);
        const ang = base + u * 3.1;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad * 0.94;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = fever ? `rgba(255,214,120,${0.72 - a * 0.07})` : `rgba(255,232,196,${0.55 - a * 0.06})`;
      ctx.lineWidth = (2.6 - a * 0.2) * s;
      ctx.stroke();
    }
    // 중심
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.26);
    core.addColorStop(0, fever ? 'rgba(255,245,205,.82)' : 'rgba(255,246,228,.7)');
    core.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.3, 0, TAU);
    ctx.fill();
    // 소용돌이에 휘감긴 빛 티끌
    for (let i = 0; i < 14; i++) {
      const a = spin * 1.6 + (i / 14) * TAU;
      const rad = R * (0.24 + (i % 7) * 0.1);
      const tw = 0.35 + 0.65 * Math.sin(t * 5 + i);
      ctx.globalAlpha = 0.18 + tw * 0.4;
      ctx.fillStyle = fever ? '#ffe6a8' : '#ffe6c2';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad * 0.92, 1.3 + tw * 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 궤도에 붙잡힌 알갱이
    for (const o of game.orbiting) {
      const g = o.grain;
      const col = COLORS[g.color];
      const sprite = this.grainSprite(col, g.kind);
      const size = g.r * 2.6;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      if (sprite) ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    // 커서 링
    ctx.beginPath();
    ctx.arc(c.x, c.y, R * 0.96, 0, TAU);
    ctx.strokeStyle = fever ? 'rgba(255,225,150,.65)' : 'rgba(240,216,172,.35)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();

    if (fever) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, R * (1.05 + Math.sin(t * 8) * 0.03), 0, TAU);
      ctx.strokeStyle = 'rgba(255,225,150,.45)';
      ctx.lineWidth = 3 * s;
      ctx.stroke();
    }

    // 프리즘 — 회전하는 삼각 결정과 음파 테
    if (mode === 'sonic') {
      this.drawPrism(ctx, c.x, c.y, R, s, t);
    }
    this.drawSwings(ctx, game, s, tool);
  }

  // v15.1 방향 스치기 조준 — 얇은 진행 방향 호 + 화살촉 + 대상 그릇 방향 점선
  drawSwipeAim(ctx, game, s) {
    const aim = game.swipeAim;
    const c = game.cursor;
    if (!aim || !c.active || game.mode !== 'run') return;
    const R = Math.max(48, game.toolRadius ? game.toolRadius() : 80);
    const r = R * 0.94;
    const t = this.time;
    const ok = !!aim.ok;
    const col = ok ? (aim.glow || 'rgba(255,240,200,.85)') : 'rgba(188,196,210,.7)';

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(aim.angle);
    const spread = ok ? 0.6 : 0.38;
    // 얇은 잔상 호 — 두 겹으로 겹쳐 세련되게
    ctx.beginPath();
    ctx.arc(0, 0, r, -spread, spread);
    ctx.strokeStyle = col;
    ctx.globalAlpha = ok ? 0.5 : 0.24;
    ctx.lineWidth = 2.2 * s;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, -spread * 0.72, spread * 0.72);
    ctx.globalAlpha = ok ? 0.24 : 0.12;
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
    // 진행 방향 화살촉
    ctx.globalAlpha = ok ? 0.85 - 0.15 * Math.sin(t * 9) : 0.4;
    ctx.beginPath();
    ctx.moveTo(r + 9 * s, 0);
    ctx.lineTo(r - 3 * s, -6.5 * s);
    ctx.lineTo(r - 3 * s, 6.5 * s);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    // 대상 그릇 방향은 타겟 화살표(drawTarget)가 이미 보여준다 — 여기서는 방향만.
  }

  // 첫 판 얇은 안내 띠 — 테이블 위쪽 중앙
  drawHint(ctx, game, s) {
    const h = this.hint;
    if (!h) return;
    const k = h.t / h.life;
    const inK = Math.min(1, h.t / 0.22);
    const outK = k > 0.78 ? (1 - k) / 0.22 : 1;
    const a = Math.max(0, Math.min(inK, outK));
    if (a <= 0.001) return;
    const w = Math.min(this.w * 0.7, 620 * s);
    const x = (this.w - w) / 2;
    const y = game.table.y + 18 * s;
    const hh = 30 * s;
    ctx.save();
    ctx.globalAlpha = a;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, 'rgba(10,14,22,0)');
    grad.addColorStop(0.12, 'rgba(10,14,22,.62)');
    grad.addColorStop(0.88, 'rgba(10,14,22,.62)');
    grad.addColorStop(1, 'rgba(10,14,22,0)');
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, w, hh, hh / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,.28)';
    ctx.lineWidth = 1 * s;
    roundRect(ctx, x + 0.5 * s, y + 0.5 * s, w - 1 * s, hh - 1 * s, hh / 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${13 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
    ctx.fillStyle = '#fff6dc';
    ctx.shadowColor = 'rgba(255,220,150,.5)';
    ctx.shadowBlur = 8 * s;
    ctx.fillText(h.text, this.w / 2, y + hh / 2 + 0.5 * s);
    ctx.restore();
  }

  // 젓가락 / 핀셋 — 손끝에 두 자루가 모인다.
  drawFlickCursor(ctx, game, s, R, tool) {
    const c = game.cursor;
    const t = this.time;
    const tweezers = tool && tool.lvl >= 2;
    const ink = tool ? tool.color : '#e8c48a';
    const held = game.flickHeld;
    const pulse = held ? 0.5 + 0.5 * Math.sin(t * 18) : 0.5 + 0.5 * Math.sin(t * 3);
    ctx.save();
    ctx.translate(c.x, c.y);
    // 타격 범위
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = held ? 'rgba(255,240,200,.34)' : 'rgba(255,240,200,.11)';
    ctx.lineWidth = (0.8 + pulse * 0.6) * s;
    ctx.setLineDash([3 * s, 9 * s]);
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(c.vy, c.vx) || -Math.PI / 2;
    ctx.rotate(ang + Math.PI / 2);
    // 두 자루
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 5 * s, 0);
      ctx.rotate(side * (tweezers ? 0.03 : 0.09));
      const g = ctx.createLinearGradient(0, -R * 1.15, 0, 8 * s);
      g.addColorStop(0, shade(ink, 0.25));
      g.addColorStop(0.55, ink);
      g.addColorStop(1, shade(ink, -0.35));
      ctx.strokeStyle = g;
      ctx.lineCap = 'round';
      ctx.lineWidth = (tweezers ? 2.6 : 3.4) * s;
      ctx.beginPath();
      ctx.moveTo(side * 3 * s, -R * (tweezers ? 1.05 : 0.78));
      ctx.lineTo(side * 1.2 * s, 6 * s);
      ctx.stroke();
      // 손잡이 끝 장식
      ctx.beginPath();
      ctx.arc(side * 3 * s, -R * (tweezers ? 1.05 : 0.78), (tweezers ? 2.2 : 3) * s, 0, TAU);
      ctx.fillStyle = tweezers ? '#eafcff' : '#ffdfa8';
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // 집히는 순간의 빛
    if (pulse > 0.75) {
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.32, 0, TAU);
      ctx.strokeStyle = 'rgba(255,245,215,.55)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 자석 주걱 — 커서 앞쪽에 부채꼴 자석 판.
  drawSweepCursor(ctx, game, s, R, tool) {
    const c = game.cursor;
    const t = this.time;
    const ink = tool ? tool.color : '#d9b479';
    const ang = Math.atan2(c.vy, c.vx);
    const dir = Number.isFinite(ang) && c.speed > 20 ? ang : Math.sin(t * 0.7) * Math.PI;
    ctx.save();
    ctx.translate(c.x, c.y);
    // 자석 부채꼴
    const spread = Math.PI * 0.46;
    const grad = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    grad.addColorStop(0, 'rgba(143,227,255,.34)');
    grad.addColorStop(0.7, 'rgba(120,200,255,.10)');
    grad.addColorStop(1, 'rgba(220,170,110,0)');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, dir - spread, dir + spread);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,235,255,.4)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
    // 자력선
    ctx.save();
    ctx.rotate(dir);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.32 + i * 0.17), -spread * 0.8, spread * 0.8);
      ctx.strokeStyle = `rgba(255,232,196,${0.2 - i * 0.03})`;
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
    }
    ctx.restore();
    // 주걱 손잡이
    ctx.rotate(dir);
    const g = ctx.createLinearGradient(-6 * s, 0, 6 * s, 0);
    g.addColorStop(0, shade(ink, 0.3));
    g.addColorStop(1, shade(ink, -0.4));
    ctx.fillStyle = g;
    roundRect(ctx, R * 0.42, -7 * s, R * 0.52, 14 * s, 6 * s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = 1 * s;
    ctx.stroke();
    ctx.fillStyle = '#dff9ff';
    ctx.beginPath();
    ctx.arc(R * 0.46, 0, 3 * s, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 프리즘 — 회전하는 삼각 결정 + 색 분광
  drawPrism(ctx, x, y, R, s, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const a = t * 0.7 + (i / 3) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.22, Math.sin(a) * R * 0.22);
      const a2 = a + Math.PI * 0.42;
      ctx.lineTo(Math.cos(a2) * R * 1.02, Math.sin(a2) * R * 1.02);
      const a3 = a - Math.PI * 0.42;
      ctx.lineTo(Math.cos(a3) * R * 1.02, Math.sin(a3) * R * 1.02);
      ctx.closePath();
      ctx.fillStyle = ['rgba(255,120,190,.14)', 'rgba(120,200,255,.14)', 'rgba(255,220,120,.12)'][i];
      ctx.fill();
      ctx.strokeStyle = ['rgba(255,157,219,.5)', 'rgba(143,227,255,.5)', 'rgba(255,215,94,.5)'][i];
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i / 3) * TAU + t * 0.9;
      const px = Math.cos(a) * 12 * s;
      const py = Math.sin(a) * 12 * s;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,245,255,.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,240,.9)';
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();
    ctx.restore();
  }

  // 튕긴 손맛의 잔상 — 커서가 지나간 방향으로 부채꼴 섬광
  drawSwings(ctx, game, s, tool) {
    if (!game.swings || !game.swings.length) return;
    const ink = tool ? tool.color : '#ffe9b8';
    for (const sw of game.swings) {
      const k = clamp(sw.t / sw.life, 0, 1);
      const a = sw.angle || -Math.PI / 2;
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.rotate(a);
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + k * 46 * s, -0.9, 0.9);
      ctx.strokeStyle = ink;
      ctx.lineWidth = (4 - k * 3) * s;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + k * 30 * s, -0.7, 0.7);
      ctx.strokeStyle = '#fffbe8';
      ctx.lineWidth = 2 * s;
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawFlights(ctx, game, s) {
    const lightTable = game.stage().idx === 1;
    // 폭주 순간에는 궤적/티끌/스프라이트를 포기하고 가벼운 점으로 그린다.
    const swarm = game.flying.length > 200;
    if (swarm) {
      for (const f of game.flying) {
        const u = clamp(f.t / f.dur, 0, 1);
        const p = game.flightPoint(f, u);
        const col = COLORS[f.color];
        ctx.fillStyle = lightTable ? col.dark : col.light;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.1 * s, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }
    for (const f of game.flying) {
      const u = clamp(f.t / f.dur, 0, 1);
      const col = COLORS[f.color];
      const trailInk = lightTable ? col.dark : col.light;
      // 꼬리 — 베지어 위 지나온 구간을 밝기 그라데이션으로
      // 비행체가 많으면 꼬리를 줄여 프레임을 지킨다(연출보다 부드러움이 우선).
      const busy = game.flying.length;
      const steps = busy > 220 ? 3 : busy > 110 ? 5 : 8;
      const back = busy > 220 ? 0.28 : 0.45;
      for (let i = 0; i < steps; i++) {
        const u0 = clamp(u - back * (1 - i / steps), 0, 1);
        const u1 = clamp(u - back * (1 - (i + 1) / steps), 0, 1);
        if (u1 <= 0) continue;
        const p0 = game.flightPoint(f, u0);
        const p1 = game.flightPoint(f, u1);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = f.kind === 'gold'
          ? `rgba(255,226,140,${0.1 + (i / steps) * 0.7})`
          : `rgba(${hexRgb(trailInk)},${0.1 + (i / steps) * 0.62})`;
        ctx.lineWidth = (1.4 + (i / steps) * 3.4) * s;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      const p = game.flightPoint(f, u);
      // 꼬리 위 반짝이는 티끌 (분주할 때는 생략)
      for (let i = 1; i <= (busy > 90 ? 0 : 2); i++) {
        const q = game.flightPoint(f, Math.max(0, u - 0.06 * i));
        ctx.globalAlpha = 0.55 - i * 0.12;
        ctx.fillStyle = lightTable ? col.dark : col.light;
        ctx.beginPath();
        ctx.arc(q.x + (i % 2 ? 3 : -3), q.y - i * 2, 1.6, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const sprite = this.grainSprite(col, f.kind);
      const size = (f.grain ? f.grain.r : 6) * 2.9 * (1 + 0.15 * Math.sin(u * Math.PI));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(u * 9);
      if (sprite) ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = f.kind === 'gold' ? '#ffe9a8' : col.light;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.3, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  drawSpirits(ctx, game, s) {
    for (const sp of game.spirits) {
      const t = this.time;
      ctx.save();
      ctx.translate(sp.x, sp.y + Math.sin(sp.phase) * 3 * s);
      // 작은 소용돌이
      ctx.rotate(t * 1.6 + sp.phase);
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        for (let k = 0; k <= 12; k++) {
          const u = k / 12;
          const rad = 8 + u * 26 * s;
          const ang = (a / 3) * TAU + u * 1.9;
          const x = Math.cos(ang) * rad;
          const y = Math.sin(ang) * rad * 0.8;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(150,240,190,${0.5 - a * 0.1})`;
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();
      }
      ctx.rotate(-(t * 1.6 + sp.phase));
      // 몸
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 14 * s);
      grad.addColorStop(0, 'rgba(240,255,244,.95)');
      grad.addColorStop(0.5, 'rgba(140,235,180,.85)');
      grad.addColorStop(1, 'rgba(90,200,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, 14 * s, 0, TAU); ctx.fill();
      // 눈
      ctx.fillStyle = 'rgba(30,70,50,.85)';
      ctx.beginPath(); ctx.arc(-3 * s, -2 * s, 1.5 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(3 * s, -2 * s, 1.5 * s, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  drawEchoes(ctx, game, s) {
    for (const e of game.echoes) {
      const k = clamp(e.life / e.maxLife, 0, 1);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.globalAlpha = 0.16 + k * 0.36;
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        const base = -this.time * 2.4 + (a / 3) * TAU;
        for (let i = 0; i <= 16; i++) {
          const u = i / 16;
          const rad = e.radius * (0.15 + u * 0.85);
          const ang = base + u * 2.4;
          const x = Math.cos(ang) * rad;
          const y = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(190,230,255,.8)';
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.96, 0, TAU);
      ctx.strokeStyle = 'rgba(190,230,255,.35)';
      ctx.lineWidth = 1 * s;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBeacons(ctx, game, s) {
    for (const b of game.beacons) {
      const k = clamp(b.t / b.dur, 0, 1);
      ctx.save();
      ctx.translate(b.x, b.y);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, b.radius * (0.4 + 0.6 * k));
      grad.addColorStop(0, 'rgba(255,214,158,.42)');
      grad.addColorStop(0.7, 'rgba(220,170,110,.12)');
      grad.addColorStop(1, 'rgba(220,170,110,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, b.radius, 0, TAU); ctx.fill();
      // 기둥
      const beam = ctx.createLinearGradient(0, -b.radius, 0, b.radius);
      beam.addColorStop(0, 'rgba(255,220,170,0)');
      beam.addColorStop(0.5, 'rgba(255,232,196,.3)');
      beam.addColorStop(1, 'rgba(255,220,170,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(-10 * s, -b.radius, 20 * s, b.radius * 2);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius * (0.3 + 0.7 * k), 0, TAU);
      ctx.strokeStyle = 'rgba(255,224,180,.6)';
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBolts(ctx, d) {
    this.bolts = this.bolts.filter((b) => (b.t += d) < b.life);
    for (const b of this.bolts) {
      const k = 1 - b.t / b.life;
      const mx = (b.x0 + b.x1) / 2 + (Math.random() - 0.5) * 26;
      const my = (b.y0 + b.y1) / 2 + (Math.random() - 0.5) * 26;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.quadraticCurveTo(mx, my, b.x1, b.y1);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = k;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  drawRings(ctx, d) {
    this.rings = this.rings.filter((r) => (r.t += d) < r.life);
    for (const r of this.rings) {
      const k = clamp(r.t / r.life, 0, 1);
      const rad = r.r0 + (r.r1 - r.r0) * easeOut(k);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.5, rad), 0, TAU);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.lineWidth = Math.max(0.6, r.width * (1 - k));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 게임이 만든 충격파
    const game = this.game;
    if (game && game.shocks) {
      for (const s0 of game.shocks) {
        const k = clamp(s0.t / s0.dur, 0, 1);
        ctx.beginPath();
        ctx.arc(s0.x, s0.y, s0.radius * easeOut(k), 0, TAU);
        ctx.strokeStyle = `rgba(255,238,205,${(1 - k) * 0.8})`;
        ctx.lineWidth = 10 * (1 - k) + 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(s0.x, s0.y, s0.radius * easeOut(k) * 0.72, 0, TAU);
        ctx.strokeStyle = `rgba(255,190,110,${(1 - k) * 0.5})`;
        ctx.lineWidth = 22 * (1 - k) + 1;
        ctx.stroke();
      }
    }
  }

  drawPops(ctx, d) {
    this.pops = this.pops.filter((p) => (p.t += d) < p.life);
    for (const p of this.pops) {
      p.vy += 420 * d;
      p.vx *= 0.97;
      p.x += p.vx * d;
      p.y += p.vy * d;
      const k = 1 - p.t / p.life;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.6 + k * 0.7), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx, d, s) {
    this.texts = this.texts.filter((t) => (t.t += d) < t.life);
    for (const t of this.texts) {
      const k = t.t / t.life;
      const pop = t.t < 0.12 ? 1 + (1 - t.t / 0.12) * 0.55 : 1;
      t.y += t.vy * d * (1 - k * 0.55);
      t.x += (t.vx || 0) * d * (1 - k * 0.7);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.globalAlpha = k > 0.65 ? (1 - k) / 0.35 : 1;
      ctx.textAlign = 'center';
      ctx.font = `700 ${t.size * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
      ctx.lineWidth = 3.2 * s;
      ctx.strokeStyle = 'rgba(24,16,8,.55)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      if (t.crit || t.gold) {
        ctx.shadowColor = t.color;
        ctx.shadowBlur = 14;
      }
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawConfetti(ctx, d) {
    this.confetti = this.confetti.filter((c) => (c.t += d) < c.life);
    for (const c of this.confetti) {
      c.vy += 320 * d;
      c.x += c.vx * d;
      c.y += c.vy * d;
      c.rot += c.vr * d;
      const k = 1 - c.t / c.life;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawBanners(ctx, d, s) {
    this.banners = this.banners.filter((b) => (b.t += d) < b.life);
    if (this.hint) {
      this.hint.t += d;
      if (this.hint.t >= this.hint.life) this.hint = null;
    }
    const n = this.banners.length;
    // 동시에 뜬 배너는 겹치지 않게 위아래로 나눠 그린다.
    for (let bi = 0; bi < n; bi++) {
      const b = this.banners[bi];
      const k = b.t / b.life;
      const inK = Math.min(1, b.t / 0.18);
      const outK = k > 0.78 ? (1 - k) / 0.22 : 1;
      const alpha = Math.min(inK, outK) * (n > 2 && bi < n - 2 ? 0.35 : 1);
      // v17 — 위쪽 벽 그릇을 가리지 않도록 배너를 테이블 가운데 위로 내렸다
      const cy = this.h * 0.385 - k * 16 * s + (bi - (n - 1)) * 58 * s;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      const fs = n > 1 ? 27 : 34;
      ctx.font = `700 ${fs * s}px "Gowun Batang", "IBM Plex Sans KR", serif`;
      ctx.lineWidth = 6 * s;
      ctx.strokeStyle = 'rgba(20,12,6,.35)';
      ctx.strokeText(b.text, this.w / 2, cy);
      const grad = ctx.createLinearGradient(0, cy - 30 * s, 0, cy + 6 * s);
      grad.addColorStop(0, '#fffbe8');
      grad.addColorStop(1, b.color);
      ctx.fillStyle = grad;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 22;
      ctx.fillText(b.text, this.w / 2, cy);
      if (b.sub) {
        ctx.shadowBlur = 0;
        ctx.font = `600 ${12 * s}px "IBM Plex Sans KR", system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(255,252,240,.92)';
        ctx.fillText(b.sub, this.w / 2, cy + 24 * s);
      }
      ctx.restore();
    }
  }

  drawOverlays(ctx, game, s) {
    // 떠다니는 먼지 — 테이블에 공기와 깊이를 준다
    for (const m of this.motes) {
      const x = ((m.x + this.time * m.s * 0.35) % 1) * this.w;
      const y = ((m.y + Math.sin(this.time * 0.25 + m.p) * 0.01) % 1) * this.h;
      ctx.globalAlpha = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(this.time * 0.8 + m.p));
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 잭팟·보스 파쇄 섬광
    if (this.flashT > 0) {
      ctx.fillStyle = `rgba(${this.flashColor},${Math.min(0.34, this.flashT * 0.85)})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // 마지막 5초 붉은 맥동
    if (game.mode === 'run' && game.time <= 5 && game.feverTime <= 0) {
      const p = 0.5 + 0.5 * Math.sin(this.time * 9);
      const grad = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.3, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.72);
      grad.addColorStop(0, 'rgba(255,60,40,0)');
      grad.addColorStop(1, `rgba(255,60,40,${0.10 + p * 0.14})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    // 피버 황금 틴트
    if (game.feverTime > 0) {
      const p = 0.5 + 0.5 * Math.sin(this.time * 6);
      const grad = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.2, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      grad.addColorStop(0, 'rgba(255,200,90,0)');
      grad.addColorStop(1, `rgba(255,180,60,${0.12 + p * 0.10})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    // 공명 물결
    if (game.resonanceTime > 0) {
      const p = 0.5 + 0.5 * Math.sin(this.time * 5);
      ctx.strokeStyle = `rgba(255,214,150,${0.14 + p * 0.1})`;
      ctx.lineWidth = 2 * s;
      for (let i = 1; i <= 3; i++) {
        const rad = ((this.time * 60 + i * 120) % 380) * s;
        ctx.beginPath();
        ctx.arc(this.w / 2, this.h / 2, rad, 0, TAU);
        ctx.stroke();
      }
    }
  }
}

// ──────────────────────────────────────────────────────────────── helpers
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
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

function drawGimmickOrb(g, r, fill, light) {
  const grad = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.2);
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, fill);
  grad.addColorStop(1, 'rgba(20,14,30,.7)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, r * 1.12, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.lineWidth = r * 0.12;
  g.stroke();
}

function drawHourglass(g, r, ink, light) {
  g.save();
  g.strokeStyle = light;
  g.fillStyle = ink;
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.moveTo(-r * 0.6, -r * 0.7); g.lineTo(r * 0.6, -r * 0.7);
  g.lineTo(-r * 0.6, r * 0.7); g.lineTo(r * 0.6, r * 0.7);
  g.closePath();
  g.stroke();
  g.beginPath();
  g.moveTo(-r * 0.42, -r * 0.55); g.lineTo(r * 0.42, -r * 0.55); g.lineTo(0, 0);
  g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(r * 0.42, r * 0.55); g.lineTo(-r * 0.42, r * 0.55);
  g.closePath(); g.fill();
  g.restore();
}

function drawMagnet(g, r, ink, light) {
  g.save();
  g.strokeStyle = light;
  g.lineWidth = r * 0.36;
  g.lineCap = 'butt';
  g.beginPath();
  g.arc(0, 0, r * 0.6, Math.PI * 0.08, Math.PI * 0.92, false);
  g.stroke();
  g.strokeStyle = ink;
  g.lineWidth = r * 0.36;
  g.beginPath();
  g.moveTo(-r * 0.6, 0); g.lineTo(-r * 0.6, r * 0.42);
  g.moveTo(r * 0.6, 0); g.lineTo(r * 0.6, r * 0.42);
  g.stroke();
  g.restore();
}

function drawBomb(g, r) {
  g.save();
  g.fillStyle = '#3a1c18';
  g.beginPath(); g.arc(0, r * 0.12, r * 0.72, 0, TAU); g.fill();
  g.strokeStyle = '#ffd0a0';
  g.lineWidth = r * 0.12;
  g.stroke();
  g.strokeStyle = '#ffe2b0';
  g.lineWidth = r * 0.12;
  g.beginPath(); g.moveTo(r * 0.2, -r * 0.5); g.quadraticCurveTo(r * 0.6, -r * 0.9, r * 0.4, -r * 1.2); g.stroke();
  g.fillStyle = '#fff2b0';
  g.beginPath(); g.arc(r * 0.4, -r * 1.24, r * 0.16, 0, TAU); g.fill();
  g.restore();
}

function drawSplitBean(g, r) {
  g.save();
  g.fillStyle = '#8a6314';
  g.beginPath(); g.ellipse(0, 0, r * 0.8, r * 0.68, 0, 0, TAU); g.fill();
  g.strokeStyle = '#fff3c4';
  g.lineWidth = r * 0.12;
  for (const a of [-0.6, 0.5]) {
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    g.lineTo(0, 0);
    g.lineTo(Math.cos(a + 1.1) * r * 0.7, Math.sin(a + 1.1) * r * 0.7);
    g.stroke();
  }
  g.restore();
}

function drawStone(g, r) {
  g.save();
  const grad = g.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#c9d0da');
  grad.addColorStop(0.55, '#8d97a5');
  grad.addColorStop(1, '#5b6472');
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * TAU;
    const rad = r * (i % 2 === 0 ? 0.95 : 0.72);
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)';
  g.lineWidth = r * 0.1;
  g.stroke();
  g.globalAlpha = 0.55;
  g.fillStyle = '#e6ecf4';
  g.beginPath(); g.ellipse(-r * 0.25, -r * 0.3, r * 0.24, r * 0.16, -0.5, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.restore();
}

function drawGrainShape(g, r, col) {
  const shape = col.shape || 'lentil';
  g.save();
  const grad = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.25);
  grad.addColorStop(0, col.light || '#fff');
  grad.addColorStop(0.55, col.fill);
  grad.addColorStop(1, col.dark);
  g.fillStyle = grad;
  g.beginPath();
  if (shape === 'lentil') {
    g.ellipse(0, 0, r * 1.05, r * 0.72, 0, 0, TAU);
  } else if (shape === 'rice') {
    g.moveTo(0, -r);
    g.bezierCurveTo(r * 0.62, -r * 0.55, r * 0.62, r * 0.55, 0, r);
    g.bezierCurveTo(-r * 0.62, r * 0.55, -r * 0.62, -r * 0.55, 0, -r);
  } else if (shape === 'barley') {
    g.ellipse(0, 0, r * 0.72, r * 1.12, 0, 0, TAU);
  } else if (shape === 'wheat') {
    g.ellipse(0, 0, r * 0.66, r * 1.15, 0, 0, TAU);
  } else {
    // star
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 1.1 : r * 0.48;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.16)';
  g.lineWidth = r * 0.14;
  g.stroke();
  // 하이라이트
  g.globalAlpha = 0.55;
  g.fillStyle = col.light || '#fff';
  g.beginPath();
  g.ellipse(-r * 0.28, -r * 0.34, r * 0.3, r * 0.18, -0.5, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  // 홈
  if (shape === 'barley' || shape === 'wheat') {
    g.strokeStyle = 'rgba(0,0,0,.18)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(0, r * 0.8); g.stroke();
  }
  g.restore();
}

function drawCrystal(g, r, col, sides) {
  g.save();
  const grad = g.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, col.light || '#fff');
  grad.addColorStop(0.5, col.fill);
  grad.addColorStop(1, col.dark);
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = -Math.PI / 2 + (i / sides) * TAU;
    const rad = i % 2 === 0 ? r : r * 0.72;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 1.4;
  g.stroke();
  // 면
  g.globalAlpha = 0.35;
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.34, 0);
  g.lineTo(0, r * 0.9);
  g.lineTo(-r * 0.12, 0);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
  g.restore();
}

function rgbParts(hex) {
  const h = String(hex).replace('#', '');
  const n = h.length === 3 ? h.split('').map(function (c) { return c + c; }).join('') : h;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}
// 두 색을 섞는다 — 그릇·기물을 '같은 재질'로 보이게 하는 데 쓴다.
function mixHex(hex, target, t) {
  const a = rgbParts(hex), b = rgbParts(target);
  const k = Math.max(0, Math.min(1, t));
  const out = [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * k); });
  return '#' + out.map(function (v) { return clamp(v, 0, 255).toString(16).padStart(2, '0'); }).join('');
}

function shade(hex, amt) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  let r = parseInt(n.slice(0, 2), 16);
  let g = parseInt(n.slice(2, 4), 16);
  let b = parseInt(n.slice(4, 6), 16);
  if (amt >= 0) {
    r = Math.round(r + (255 - r) * amt);
    g = Math.round(g + (255 - g) * amt);
    b = Math.round(b + (255 - b) * amt);
  } else {
    r = Math.round(r * (1 + amt));
    g = Math.round(g * (1 + amt));
    b = Math.round(b * (1 + amt));
  }
  return '#' + [r, g, b].map((v) => clamp(v, 0, 255).toString(16).padStart(2, '0')).join('');
}

function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function easeOut(k) { return 1 - Math.pow(1 - k, 3); }

function luminance(hex) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export { shade, hexRgb };
