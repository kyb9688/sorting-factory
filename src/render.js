// MONOLITH CRUSHER — 캔버스 렌더러
// 화면의 95%는 이 캔버스다. 배경 · 거대 타겟 · 파쇄 이펙트 · 궤도 칼날.

import { TIERS, tierForRound, clamp, lerp, mulberry32, hashSeed } from './config.js?v=20261202monolith1b';

const TAU = Math.PI * 2;

function roundRect(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rr);
  c.lineTo(x + w, y + h - rr);
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  c.lineTo(x + rr, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rr);
  c.lineTo(x, y + rr);
  c.quadraticCurveTo(x, y, x + rr, y);
  c.closePath();
}

function polyPath(c, pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const s = 1.70158;
  return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.w = 800; this.h = 600; this.dpr = 1;
    this.t = 0;
    this.parts = [];
    this.slashes = [];
    this.rings = [];
    this.popups = [];
    this.marks = [];      // 타격 자국(균열/절단선)
    this.plates = [];     // 반응로 장갑판 탈락
    this.flash = 0;
    this.shake = 0;
    this.beamOn = false;
    this.dust = [];
    this.deco = null;
    this.preparedKey = '';
    this.cam = { x: 0, y: 0 };
    this.lastHitSound = 0;
  }

  setSize(w, h, dpr = 1) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    const r = mulberry32(9973);
    this.dust = [];
    for (let i = 0; i < 60; i++) {
      this.dust.push({
        x: r() * w, y: r() * h, z: 0.25 + r() * 0.75,
        s: 0.6 + r() * 1.9, vx: (r() - 0.5) * 6, vy: -3 - r() * 8, ph: r() * TAU,
      });
    }
  }

  layout(game) {
    this.cx = game.cx;
    this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
  }

  // ───────────────────────────────────────────────── 타겟별 장식 준비
  prepare(game) {
    const t = game.target;
    if (!t) return;
    const key = `${t.seed}:${t.round}:${Math.round(this.baseR)}`;
    if (key === this.preparedKey) return;
    this.preparedKey = key;
    this.marks = [];
    this.parts = [];
    this.plates = [];
    this.slashes = [];
    this.rings = [];
    this.popups = [];
    const rng = mulberry32(t.seed);
    const R = this.baseR;
    const id = t.tier.id;

    if (id === 'crystal') {
      const n = 9 + Math.floor(rng() * 2);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - Math.PI / 2 + (rng() - 0.5) * 0.14;
        const rad = R * (0.9 + rng() * 0.22);
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad * 1.06]);
      }
      const facets = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        const mid = [((p[0] + q[0]) / 2) * 0.5, ((p[1] + q[1]) / 2) * 0.5 - R * 0.05];
        facets.push({ p, q, mid, tint: rng(), bright: rng() });
      }
      const inner = [];
      for (let i = 0; i < 7; i++) {
        const a = rng() * TAU, rad = R * (0.15 + rng() * 0.5);
        inner.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.95, s: R * (0.05 + rng() * 0.12), ph: rng() * TAU });
      }
      this.deco = { id, pts, facets, inner, edge: pts.map(() => 0.9 + rng() * 0.18) };
    } else if (id === 'vault') {
      const w = R * 2.36, h = R * 1.96;
      const cracks = [];
      for (let k = 0; k < 7; k++) {
        const seg = [];
        let a = rng() * TAU;
        let x = Math.cos(a) * w * 0.48;
        let y = Math.sin(a) * h * 0.48;
        seg.push([x, y]);
        const steps = 5 + Math.floor(rng() * 5);
        for (let i = 0; i < steps; i++) {
          a += (rng() - 0.5) * 1.1;
          x -= Math.cos(a + Math.PI) * (10 + rng() * 26);
          y -= Math.sin(a + Math.PI) * (10 + rng() * 26);
          seg.push([x, y]);
        }
        cracks.push({ seg, start: 0.15 + k * 0.1 + rng() * 0.08, branch: rng() });
      }
      const rivets = [];
      for (let i = 0; i < 14; i++) {
        rivets.push({ x: (rng() - 0.5) * w * 0.86, y: (rng() - 0.5) * h * 0.86, s: R * 0.022 });
      }
      this.deco = { id, w, h, cracks, rivets, dial: rng() * TAU, seal: rng() };
    } else if (id === 'reactor') {
      const plates = [];
      const n = 8;
      for (let i = 0; i < n; i++) plates.push({ a0: (i / n) * TAU, span: (TAU / n) * 0.72, gone: false, hp: 0.86 - i * 0.09 });
      const melts = [];
      for (let i = 0; i < 9; i++) {
        melts.push({ a: rng() * TAU, len: 0.6 + rng() * 1.8, start: 0.1 + rng() * 0.6, w: 1 + rng() * 2.4 });
      }
      const rings = [];
      for (let i = 0; i < 3; i++) rings.push({ r: R * (1.12 + i * 0.13), tilt: -0.4 + i * 0.32, speed: 0.4 - i * 0.09, ph: rng() * TAU });
      this.deco = { id, plates, melts, rings, spin: rng() * TAU };
    } else {
      // relic — 룬이 새겨진 석조 코어
      const w = R * 1.66, h = R * 2.26;
      const runes = [];
      const cols = 3, rows = 5;
      for (let cx = 0; cx < cols; cx++) {
        for (let ry = 0; ry < rows; ry++) {
          const g = [];
          const strokes = 2 + Math.floor(rng() * 3);
          for (let s = 0; s < strokes; s++) {
            const a = [rng() - 0.5, rng() - 0.5], b = [rng() - 0.5, rng() - 0.5];
            g.push([a, b]);
          }
          runes.push({
            x: (cx - (cols - 1) / 2) * w * 0.26,
            y: (ry - (rows - 1) / 2) * h * 0.17,
            s: R * 0.055, g, ph: rng() * TAU,
          });
        }
      }
      const speck = [];
      for (let i = 0; i < 40; i++) speck.push({ x: (rng() - 0.5) * w * 0.9, y: (rng() - 0.5) * h * 0.92, r: 0.6 + rng() * 2.2, a: 0.05 + rng() * 0.1 });
      const chips = [];
      for (let i = 0; i < 6; i++) chips.push({ y: (rng() - 0.5) * h * 0.8, w: 6 + rng() * 16, side: rng() > 0.5 ? 1 : -1 });
      this.deco = { id, w, h, runes, speck, chips };
    }
  }

  // ───────────────────────────────────────────────── 이벤트 → 이펙트
  burst(events, game) {
    for (const ev of events) {
      if (ev.type === 'slash' && ev.hit) this.addSlash(ev, game);
      else if (ev.type === 'slam') this.addSlam(ev, game);
      else if (ev.type === 'hit') this.addHit(ev, game);
      else if (ev.type === 'stage') this.addStage(ev, game);
      else if (ev.type === 'break') this.addBreak(ev, game);
      else if (ev.type === 'beamOn') this.beamOn = true;
      else if (ev.type === 'beamOff') this.beamOn = false;
    }
  }

  addSlash(ev, game) {
    this.slashes.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, life: 0.24, max: 0.24, w: 3 + Math.min(10, Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1) / 22) });
    if (this.slashes.length > 22) this.slashes.shift();
    if (ev.hit && game.weapon === 'blade' && this.marks.length < 90) {
      const a = Math.atan2(ev.y2 - ev.y1, ev.x2 - ev.x1) + (Math.random() - 0.5) * 0.5;
      this.marks.push({ x: ev.x2, y: ev.y2, a, len: 18 + Math.random() * 34, life: 999, cut: true });
    }
  }

  addSlam(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 10, max: 240, life: 0.5, maxLife: 0.5, w: 7, hot: true });
    this.shake = Math.min(1.4, this.shake + (ev.hit ? 0.9 : 0.35));
    if (ev.hit) {
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * TAU, sp = 120 + Math.random() * 420;
        this.addParticle({ type: 'spark', x: ev.x, y: ev.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 700, life: 0.4 + Math.random() * 0.3, size: 1 + Math.random() * 2, color: '#ffd28a' });
      }
      if (this.marks.length < 90) this.marks.push({ x: ev.x, y: ev.y, a: Math.random() * TAU, len: 30 + Math.random() * 40, life: 999, cut: false, crack: true });
    }
  }

  addHit(ev, game) {
    const t = game.target;
    if (!t) return;
    const tier = t.tier.id;
    const n = ev.weapon === 'hammer' ? 18 : ev.weapon === 'drill' ? 4 : ev.weapon === 'orbital' ? 5 : 9;
    const x = ev.x || this.cx;
    const y = ev.y || this.cy;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = 60 + Math.random() * (ev.weapon === 'hammer' ? 560 : 340);
      const p = { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, g: 900, life: 0.4 + Math.random() * 0.5, size: 1.5 + Math.random() * 3.5, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12 };
      if (tier === 'crystal') {
        p.type = 'shard'; p.color = Math.random() > 0.5 ? '#cdeeff' : '#ffe6a8';
      } else if (tier === 'vault') {
        p.type = Math.random() > 0.55 ? 'coin' : 'spark'; p.color = '#ffc85c';
      } else if (tier === 'reactor') {
        p.type = Math.random() > 0.4 ? 'ember' : 'spark'; p.color = Math.random() > 0.5 ? '#ff9a55' : '#ffd9b0';
      } else {
        p.type = Math.random() > 0.5 ? 'shard' : 'rune'; p.color = '#9ff0d8';
      }
      this.addParticle(p);
    }
    if (ev.crit || ev.heavy) {
      this.popups.push({ x: x + (Math.random() - 0.5) * 40, y: y - 30, text: fmtDmg(ev.dmg), life: 0.85, max: 0.85, crit: !!ev.crit });
    }
    this.flash = Math.min(0.5, this.flash + (ev.crit ? 0.16 : 0.05));
  }

  addStage(ev, game) {
    this.rings.push({ x: this.cx, y: this.cy, r: 20, max: this.baseR * 1.7, life: 0.65, maxLife: 0.65, w: 3, hot: true });
    this.shake = Math.min(1.6, this.shake + 0.7);
    this.flash = Math.min(0.7, this.flash + 0.25);
    const tier = game.target.tier;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, sp = 120 + Math.random() * 480;
      this.addParticle({
        type: tier.id === 'vault' ? 'coin' : 'shard',
        x: this.cx + Math.cos(a) * this.baseR * 0.4,
        y: this.cy + Math.sin(a) * this.baseR * 0.4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 820,
        life: 0.7 + Math.random() * 0.6, size: 2 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14,
        color: tier.shard,
      });
    }
    if (this.deco && this.deco.plates) {
      const gone = Math.floor((ev.stage / 2) * 3);
      for (let i = 0; i < this.deco.plates.length; i++) {
        const p = this.deco.plates[i];
        if (!p.gone && i % 3 === gone % 3) {
          p.gone = true;
          this.plates.push({ a: p.a0, span: p.span, x: 0, y: 0, vx: (Math.random() - 0.5) * 220, vy: -80 - Math.random() * 120, rot: 0, vr: (Math.random() - 0.5) * 8, life: 1.4 });
        }
      }
    }
  }

  addBreak(ev, game) {
    const tier = ev.tier;
    this.flash = 1;
    this.shake = 1.8;
    this.rings.push({ x: ev.x, y: ev.y, r: 30, max: this.baseR * 3.2, life: 0.9, maxLife: 0.9, w: 10, hot: true });
    this.rings.push({ x: ev.x, y: ev.y, r: 10, max: this.baseR * 1.8, life: 0.6, maxLife: 0.6, w: 3, hot: false });
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU;
      const sp = 120 + Math.random() * 900;
      const type = tier.id === 'vault' ? (Math.random() > 0.6 ? 'gear' : 'coin')
        : tier.id === 'reactor' ? (Math.random() > 0.5 ? 'ember' : 'shard')
          : tier.id === 'relic' ? (Math.random() > 0.4 ? 'rune' : 'shard')
            : 'shard';
      this.addParticle({
        x: ev.x + Math.cos(a) * this.baseR * 0.3,
        y: ev.y + Math.sin(a) * this.baseR * 0.3,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, g: 700,
        life: 1.1 + Math.random() * 1.1, size: 2 + Math.random() * 7,
        type, color: tier.shard, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16,
      });
    }
    // 바닥 먼지 파도
    for (let i = 0; i < 30; i++) {
      this.addParticle({
        x: ev.x + (Math.random() - 0.5) * this.baseR * 2,
        y: ev.y + this.baseR * 0.7 + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 320, vy: -30 - Math.random() * 90, g: -30,
        life: 0.9 + Math.random() * 0.8, size: 10 + Math.random() * 26, type: 'smoke', color: tier.ambient,
      });
    }
  }

  addParticle(p) {
    if (this.parts.length > 520) this.parts.shift();
    p.maxLife = p.life;
    this.parts.push(p);
  }

  // ───────────────────────────────────────────────── 프레임
  draw(game, dt) {
    const c = this.c;
    this.t += dt;
    if (game.baseR !== this.baseR) { this.baseR = game.baseR; this.cx = game.cx; this.cy = game.cy; }
    this.cx = game.cx; this.cy = game.cy;
    this.shape = game.shape;
    this.prepare(game);

    const tier = game.target ? game.target.tier : tierForRound(game.round);
    this.updateFx(dt, game);

    const shake = this.shake;
    this.shake = Math.max(0, this.shake - dt * 3.4);
    const sx = (Math.random() - 0.5) * shake * 16;
    const sy = (Math.random() - 0.5) * shake * 14;

    c.save();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.translate(sx, sy);

    this.drawBackground(game, tier);
    this.drawPlatform(game, tier);

    if (game.target && !game.target.broken) this.drawTarget(game, tier);
    if (game.target && !game.target.broken) this.drawIntegrity(game, tier);

    this.drawMarks(game, tier);
    this.drawOrbitals(game, tier);
    if (game.weapon === 'drill' && game.holding) this.drawBeam(game, tier);
    this.drawSlashes();
    this.drawParticles();
    this.drawRings();
    this.drawPopups();
    this.drawCursor(game, tier);

    c.restore();

    // 플래시 · 비네트는 화면 좌표
    if (this.flash > 0.001) {
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.fillStyle = `rgba(255,236,205,${this.flash * 0.5})`;
      c.fillRect(0, 0, this.w, this.h);
      this.flash = Math.max(0, this.flash - dt * 2.6);
    }
    this.drawVignette();
  }

  updateFx(dt, game) {
    const arr = this.parts;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.life -= dt;
      if (p.life <= 0) { arr.splice(i, 1); continue; }
      p.vy += (p.g || 0) * dt;
      p.vx *= 1 - 1.1 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot != null) p.rot += (p.vr || 0) * dt;
      if (p.type === 'smoke') p.size += dt * 40;
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      r.r = lerp(r.r, r.max, 1 - Math.pow(0.001, dt));
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y -= dt * 46;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.plates.length - 1; i >= 0; i--) {
      const p = this.plates[i];
      p.life -= dt;
      p.vy += 520 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.life <= 0) this.plates.splice(i, 1);
    }
    // 마우스 커서 궤적용 미세 파티클 (베기 중)
    if (game.mode === 'run' && game.weapon === 'blade' && game.holding) {
      // (입력 측에서 slash 이벤트로 처리되므로 여기선 생략)
    }
  }

  drawBackground(game, tier) {
    const c = this.c;
    const w = this.w, h = this.h;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0c11');
    g.addColorStop(0.55, '#07080c');
    g.addColorStop(1, '#030406');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // 등급 색 앰비언트
    const t = this.t;
    const pulse = 0.82 + Math.sin(t * 0.6) * 0.18;
    const rg = c.createRadialGradient(this.cx, this.cy + this.baseR * 0.1, 0, this.cx, this.cy, this.baseR * 3.1);
    rg.addColorStop(0, tier.ambient);
    rg.addColorStop(0.45, 'rgba(0,0,0,0)');
    c.globalAlpha = pulse;
    c.fillStyle = rg;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;

    // 위에서 내리쬐는 빛
    c.save();
    c.globalCompositeOperation = 'lighter';
    const beam = c.createLinearGradient(0, -20, 0, this.cy + this.baseR * 0.9);
    beam.addColorStop(0, tier.ambient);
    beam.addColorStop(0.55, tier.ambient);
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.5;
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(this.cx - this.baseR * 0.3, -30);
    c.lineTo(this.cx + this.baseR * 0.3, -30);
    c.lineTo(this.cx + this.baseR * 1.15, this.cy + this.baseR * 0.9);
    c.lineTo(this.cx - this.baseR * 1.15, this.cy + this.baseR * 0.9);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    c.restore();

    // 아주 옅은 원형 아레나 링
    c.save();
    c.translate(this.cx, this.cy + this.baseR * 0.55);
    c.strokeStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(0, 0, this.baseR * (0.9 + i * 0.5), this.baseR * (0.28 + i * 0.14), 0, 0, TAU);
      c.lineWidth = 1;
      c.stroke();
    }
    c.restore();

    // 떠다니는 먼지
    for (const d of this.dust) {
      d.x += (d.vx + Math.sin(t * 0.5 + d.ph) * 4) * 0.016 * 60 * 0.016;
      d.y += d.vy * 0.016;
      if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
      if (d.x < -10) d.x = w + 10; else if (d.x > w + 10) d.x = -10;
      c.globalAlpha = 0.05 + d.z * 0.16;
      c.fillStyle = tier.ember;
      c.beginPath();
      c.arc(d.x, d.y, d.s * d.z, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  drawPlatform(game, tier) {
    const c = this.c;
    const R = this.baseR;
    const y = this.cy + R * 0.92;
    c.save();
    c.translate(this.cx, y);
    // 그림자
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.5);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, R * 1.5, R * 0.42, 0, 0, TAU);
    c.fill();
    // 반사광
    const g2 = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
    g2.addColorStop(0, tier.ambient);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.55;
    c.fillStyle = g2;
    c.beginPath();
    c.ellipse(0, 0, R * 0.9, R * 0.26, 0, 0, TAU);
    c.fill();
    // 바닥 눈금
    c.strokeStyle = 'rgba(255,255,255,0.05)';
    c.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const r0 = R * 1.05, r1 = R * (i % 6 === 0 ? 1.14 : 1.09);
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.3);
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.3);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  targetOffset(game) {
    const t = game.target;
    const bob = Math.sin(this.t * 0.8) * this.baseR * 0.012;
    const rec = t ? t.recoil : 0;
    return {
      x: (Math.random() - 0.5) * rec * 10,
      y: bob + (Math.random() - 0.5) * rec * 8,
      scale: (t ? easeOutBack(clamp(t.spawnT, 0, 1)) : 1) * (0.9 + 0.1 * (game.hpFrac || 1)) + (t ? t.flash * 0.012 : 0),
    };
  }

  drawTarget(game, tier) {
    const c = this.c;
    const t = game.target;
    const off = this.targetOffset(game);
    const R = this.baseR;
    const frac = clamp(t.hp / t.maxHp, 0, 1);
    c.save();
    c.translate(this.cx + off.x, this.cy + off.y);
    c.scale(off.scale, off.scale);

    // 뒤 광휘
    const glow = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.7);
    glow.addColorStop(0, tier.ambient);
    glow.addColorStop(0.55, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, R * 1.7, 0, TAU);
    c.fill();

    if (tier.id === 'crystal') this.drawCrystal(t, frac, R, tier);
    else if (tier.id === 'vault') this.drawVault(t, frac, R, tier);
    else if (tier.id === 'reactor') this.drawReactor(t, frac, R, tier);
    else this.drawRelic(t, frac, R, tier);

    // 피격 백색 플래시
    if (t.flash > 0.01) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = t.flash * 0.16;
      c.fillStyle = '#fff4d8';
      c.beginPath();
      c.arc(0, 0, R * 1.02, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  }

  // ─────────────────────────────── 크리스탈
  drawCrystal(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const dmg = 1 - frac;
    const pts = d.pts.map(([x, y], i) => {
      const notch = (i % 3 === 0 ? dmg : 0) * 0.15;
      return [x * (1 - notch), y * (1 - dmg * 0.015)];
    });
    const lx = -0.55, ly = -0.85;
    const n = pts.length;

    // 뒤 후광
    c.save();
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(0, -R * 0.08, R * 0.15, 0, 0, R * 1.5);
    halo.addColorStop(0, 'rgba(120,200,255,0.20)');
    halo.addColorStop(0.5, 'rgba(80,150,255,0.07)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(0, 0, R * 1.5, 0, TAU);
    c.fill();
    c.restore();

    // 몸체
    polyPath(c, pts);
    const g = c.createLinearGradient(lx * R, ly * R, R * 0.85, R * 0.9);
    g.addColorStop(0, '#b9e6ff');
    g.addColorStop(0.16, '#69acd6');
    g.addColorStop(0.42, '#2f5a80');
    g.addColorStop(0.7, '#16293d');
    g.addColorStop(1, '#080f19');
    c.fillStyle = g;
    c.fill();

    c.save();
    polyPath(c, pts);
    c.clip();

    // 결정면 — 빛 방향에 따라 밝기가 갈린다
    const lightAngle = Math.atan2(ly, lx);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const midX = (p[0] + q[0]) * 0.5, midY = (p[1] + q[1]) * 0.5;
      const lit = Math.cos(Math.atan2(midY, midX) - lightAngle) * 0.5 + 0.5;
      c.beginPath();
      c.moveTo(0, -R * 0.06);
      c.lineTo(p[0], p[1]);
      c.lineTo(q[0], q[1]);
      c.closePath();
      const fg = c.createLinearGradient(0, 0, midX, midY);
      fg.addColorStop(0, `rgba(190,235,255,${0.03 + lit * 0.13})`);
      fg.addColorStop(0.7, `rgba(120,190,240,${0.015 + lit * 0.05})`);
      fg.addColorStop(1, 'rgba(10,20,35,0.05)');
      c.fillStyle = fg;
      c.fill();
      c.strokeStyle = `rgba(210,244,255,${0.04 + lit * 0.16})`;
      c.lineWidth = 1;
      c.stroke();
    }

    // 내부 호박빛 코어
    const core = c.createRadialGradient(0, R * 0.22, 0, 0, R * 0.18, R * 0.95);
    core.addColorStop(0, 'rgba(255,214,150,0.36)');
    core.addColorStop(0.38, 'rgba(255,175,90,0.11)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = core;
    c.fillRect(-R, -R, R * 2, R * 2);

    // 굴절 하이라이트
    c.globalCompositeOperation = 'lighter';
    for (const p of d.inner) {
      const tw = 0.3 + Math.sin(this.t * 1.7 + p.ph) * 0.22;
      c.globalAlpha = tw * 0.45;
      c.strokeStyle = '#eaf8ff';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + p.s * 1.4, p.y - p.s * 3.0);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';

    // 하단 어둠 (무게감)
    const dk = c.createLinearGradient(0, R * 0.1, 0, R * 1.05);
    dk.addColorStop(0, 'rgba(0,0,0,0)');
    dk.addColorStop(1, 'rgba(2,6,10,0.7)');
    c.fillStyle = dk;
    c.fillRect(-R, -R, R * 2, R * 2);

    // 균열 — 데미지가 쌓이면 금빛으로 갈라진다
    if (dmg > 0.02) {
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 6; k++) {
        const a0 = (k / 6) * TAU + 0.5;
        const prog = Math.min(1, dmg * 1.4);
        c.beginPath();
        let x = Math.cos(a0) * R * 0.08, y = Math.sin(a0) * R * 0.08;
        c.moveTo(x, y);
        for (let s2 = 0; s2 < 5; s2++) {
          const aa = a0 + (s2 % 2 ? 0.55 : -0.42) + (k % 3) * 0.1;
          x += Math.cos(aa) * R * 0.16 * (0.35 + dmg);
          y += Math.sin(aa) * R * 0.16 * (0.35 + dmg);
          c.lineTo(x, y);
        }
        c.strokeStyle = `rgba(255,150,50,${0.1 + prog * 0.22})`;
        c.lineWidth = 6;
        c.stroke();
        c.strokeStyle = `rgba(255,236,190,${0.25 + prog * 0.5})`;
        c.lineWidth = 1.3;
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();

    // 림 라이트
    c.lineJoin = 'round';
    c.globalCompositeOperation = 'lighter';
    polyPath(c, pts);
    c.strokeStyle = 'rgba(130,205,255,0.14)';
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = 'rgba(185,232,255,0.32)';
    c.lineWidth = 3.4;
    c.stroke();
    c.globalCompositeOperation = 'source-over';
    polyPath(c, pts);
    c.strokeStyle = 'rgba(226,246,255,0.92)';
    c.lineWidth = 1.5;
    c.stroke();

    // 빛 받는 윗변
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const p = pts[i];
      if (i === 0) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]);
    }
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 2.2;
    c.stroke();

    // 반짝임
    for (const p of d.inner) {
      const tw = Math.max(0, Math.sin(this.t * 2.3 + p.ph));
      if (tw < 0.35) continue;
      const s2 = R * 0.03 * tw;
      c.save();
      c.translate(p.x, p.y);
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(255,250,235,${tw * 0.8})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-s2, 0); c.lineTo(s2, 0);
      c.moveTo(0, -s2); c.lineTo(0, s2);
      c.stroke();
      c.restore();
    }
  }

  // ─────────────────────────────── 금고
  drawVault(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const w = d.w, h = d.h;
    const dmg = 1 - frac;
    c.save();
    c.rotate(Math.sin(this.t * 0.4) * 0.006);

    // 본체
    roundRect(c, -w / 2, -h / 2, w, h, R * 0.16);
    const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#6b4a20');
    g.addColorStop(0.3, '#4a3216');
    g.addColorStop(0.62, '#2b1d0d');
    g.addColorStop(1, '#160f06');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(255,196,110,0.42)';
    c.lineWidth = 2.4;
    c.stroke();

    // 안쪽 패널
    roundRect(c, -w / 2 + R * 0.12, -h / 2 + R * 0.12, w - R * 0.24, h - R * 0.24, R * 0.1);
    c.strokeStyle = 'rgba(255,220,160,0.14)';
    c.lineWidth = 1.4;
    c.stroke();

    // 황동 밴드 2줄
    for (const band of [-0.28, 0.3]) {
      const by = h * band;
      const bg = c.createLinearGradient(-w / 2, by, w / 2, by);
      bg.addColorStop(0, 'rgba(255,198,110,0.10)');
      bg.addColorStop(0.5, 'rgba(255,214,140,0.28)');
      bg.addColorStop(1, 'rgba(255,198,110,0.10)');
      c.fillStyle = bg;
      c.fillRect(-w / 2 + 4, by - h * 0.055, w - 8, h * 0.11);
      c.strokeStyle = 'rgba(255,222,168,0.28)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-w / 2 + 4, by - h * 0.055);
      c.lineTo(w / 2 - 4, by - h * 0.055);
      c.moveTo(-w / 2 + 4, by + h * 0.055);
      c.lineTo(w / 2 - 4, by + h * 0.055);
      c.stroke();
    }

    // 리벳
    for (const rv of d.rivets) {
      c.beginPath();
      c.arc(rv.x, rv.y, rv.s, 0, TAU);
      const rg = c.createRadialGradient(rv.x - rv.s * 0.4, rv.y - rv.s * 0.4, 0, rv.x, rv.y, rv.s * 1.6);
      rg.addColorStop(0, '#ffe3a8');
      rg.addColorStop(1, 'rgba(120,80,30,0.4)');
      c.fillStyle = rg;
      c.fill();
    }

    // 중앙 다이얼
    const dr = R * 0.33;
    c.save();
    c.rotate(this.t * 0.18 + d.dial);
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(0, 0, dr * (1 - i * 0.16), 0, TAU);
      c.strokeStyle = i === 0 ? 'rgba(255,214,150,0.6)' : 'rgba(255,190,100,0.3)';
      c.lineWidth = i === 0 ? 2.6 : 1.6;
      c.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a) * dr * 0.3, Math.sin(a) * dr * 0.3);
      c.lineTo(Math.cos(a) * dr * 0.86, Math.sin(a) * dr * 0.86);
      c.strokeStyle = 'rgba(255,220,160,0.28)';
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
    c.beginPath();
    c.arc(0, 0, dr * 0.2, 0, TAU);
    c.fillStyle = 'rgba(255,226,168,0.5)';
    c.fill();

    // 균열 — 데미지가 쌓이면 황금빛으로 쩍쩍
    c.save();
    roundRect(c, -w / 2, -h / 2, w, h, R * 0.16);
    c.clip();
    c.globalCompositeOperation = 'lighter';
    for (const cr of d.cracks) {
      if (frac > cr.start) continue;
      const prog = clamp((cr.start - frac) / 0.5 + 0.2, 0, 1);
      const n = Math.max(2, Math.floor(cr.seg.length * prog));
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath();
        c.moveTo(cr.seg[0][0], cr.seg[0][1]);
        for (let i = 1; i < n; i++) c.lineTo(cr.seg[i][0], cr.seg[i][1]);
        c.strokeStyle = pass ? `rgba(255,240,200,${0.7 * prog})` : `rgba(255,150,40,${0.34 * prog})`;
        c.lineWidth = pass ? 1.2 : 5 + dmg * 4;
        c.stroke();
      }
    }
    c.restore();

    // 금고 틈에서 새는 빛
    if (frac < 0.6) {
      const leak = (0.6 - frac) / 0.6;
      const gr = c.createRadialGradient(0, h * 0.32, 0, 0, h * 0.32, R * 0.9);
      gr.addColorStop(0, `rgba(255,196,90,${leak * 0.35})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(0, h * 0.32, R * 0.9, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  // ─────────────────────────────── 반응로
  drawReactor(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const dmg = 1 - frac;
    const spin = t.rot * 0.9;

    // 외곽 링
    for (const ring of d.rings) {
      c.save();
      c.rotate(ring.ph + this.t * ring.speed * 0.5);
      c.beginPath();
      c.ellipse(0, 0, ring.r, ring.r * Math.abs(Math.cos(ring.tilt)), ring.tilt, 0, TAU);
      c.strokeStyle = `rgba(255,150,90,${0.16 + dmg * 0.16})`;
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, ring.r * 0.97, ring.r * Math.abs(Math.cos(ring.tilt)) * 0.97, ring.tilt, 0.3, 2.4);
      c.strokeStyle = 'rgba(255,210,160,0.22)';
      c.lineWidth = 3;
      c.stroke();
      c.restore();
    }

    // 코어
    const coreR = R * 0.6;
    const cg = c.createRadialGradient(-coreR * 0.2, -coreR * 0.2, 0, 0, 0, coreR);
    cg.addColorStop(0, '#fff6e2');
    cg.addColorStop(0.18, '#ffd08a');
    cg.addColorStop(0.45, '#ff7b32');
    cg.addColorStop(0.8, '#8e2a0c');
    cg.addColorStop(1, '#1d0a06');
    c.fillStyle = cg;
    c.beginPath();
    c.arc(0, 0, coreR, 0, TAU);
    c.fill();

    // 코어 회전 라인
    c.save();
    c.rotate(spin);
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.arc(0, 0, coreR * (0.3 + i * 0.13), i * 1.2, i * 1.2 + 1.6);
      c.strokeStyle = `rgba(255,240,210,${0.1 + i * 0.03})`;
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();

    // 장갑판
    for (const p of d.plates) {
      if (p.gone) continue;
      const r0 = coreR * 1.02, r1 = coreR * 1.36;
      const a0 = p.a0 + spin * 0.2, a1 = a0 + p.span;
      c.beginPath();
      c.arc(0, 0, r1, a0, a1);
      c.arc(0, 0, r0, a1, a0, true);
      c.closePath();
      const pg = c.createLinearGradient(-r1, -r1, r1, r1);
      pg.addColorStop(0, '#4a3b38');
      pg.addColorStop(0.5, '#2a1d1b');
      pg.addColorStop(1, '#160e0c');
      c.fillStyle = pg;
      c.fill();
      c.strokeStyle = 'rgba(255,150,90,0.24)';
      c.lineWidth = 1.4;
      c.stroke();
      // 판 경계 리벳
      for (let k = 1; k < 4; k++) {
        const a = lerp(a0, a1, k / 4);
        c.beginPath();
        c.arc(Math.cos(a) * (r0 + 6), Math.sin(a) * (r0 + 6), 2.2, 0, TAU);
        c.fillStyle = 'rgba(255,190,130,0.35)';
        c.fill();
      }
    }

    // 장갑판 탈락 애니메이션
    for (const p of this.plates) {
      c.save();
      c.translate(this.cx + p.x, this.cy + p.y);
      c.rotate(p.rot);
      c.globalAlpha = clamp(p.life, 0, 1);
      c.beginPath();
      c.arc(0, 0, R * 0.26, p.a, p.a + p.span);
      c.arc(0, 0, R * 0.2, p.a + p.span, p.a, true);
      c.closePath();
      c.fillStyle = '#33241f';
      c.fill();
      c.strokeStyle = 'rgba(255,150,90,0.4)';
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;

    // 융해선
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const m of d.melts) {
      if (frac > m.start) continue;
      const prog = clamp((m.start - frac) / 0.4, 0, 1);
      const a0 = m.a + spin * 0.2;
      c.beginPath();
      c.arc(0, 0, coreR * (1.04 + m.len * 0.1), a0, a0 + m.len * prog);
      c.strokeStyle = `rgba(255,140,60,${0.4 * prog})`;
      c.lineWidth = m.w * 3;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, coreR * (1.04 + m.len * 0.1), a0, a0 + m.len * prog);
      c.strokeStyle = `rgba(255,240,210,${0.8 * prog})`;
      c.lineWidth = Math.max(0.8, m.w * 0.5);
      c.stroke();
    }
    c.restore();

    // 코어 불꽃
    c.globalCompositeOperation = 'lighter';
    const fl = 0.5 + Math.sin(this.t * 7) * 0.12 + Math.sin(this.t * 13) * 0.06;
    const fg = c.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 1.5);
    fg.addColorStop(0, `rgba(255,180,110,${0.2 * fl})`);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fg;
    c.beginPath();
    c.arc(0, 0, coreR * 1.5, 0, TAU);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }

  // ─────────────────────────────── 성물
  drawRelic(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const w = d.w, h = d.h;
    const dmg = 1 - frac;

    // 기단
    c.save();
    c.beginPath();
    c.moveTo(-w * 0.72, h / 2);
    c.lineTo(w * 0.72, h / 2);
    c.lineTo(w * 0.62, h / 2 + R * 0.18);
    c.lineTo(-w * 0.62, h / 2 + R * 0.18);
    c.closePath();
    c.fillStyle = '#131a18';
    c.fill();
    c.strokeStyle = 'rgba(142,240,208,0.2)';
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();

    // 몸체(비스듬한 석비)
    c.beginPath();
    c.moveTo(-w * 0.5, -h * 0.42);
    c.lineTo(w * 0.5, -h * 0.42);
    c.lineTo(w * 0.53, h * 0.5);
    c.lineTo(-w * 0.53, h * 0.5);
    c.closePath();
    const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#3a4a44');
    g.addColorStop(0.35, '#26332f');
    g.addColorStop(0.72, '#161f1c');
    g.addColorStop(1, '#0b1110');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(160,240,215,0.28)';
    c.lineWidth = 2;
    c.stroke();

    // 윗면(깨진 단면)
    c.beginPath();
    c.moveTo(-w * 0.5, -h * 0.42);
    c.lineTo(-w * 0.28, -h * 0.47);
    c.lineTo(-w * 0.05, -h * 0.4);
    c.lineTo(w * 0.2, -h * 0.46);
    c.lineTo(w * 0.5, -h * 0.42);
    c.lineTo(w * 0.42, -h * 0.36);
    c.lineTo(-w * 0.42, -h * 0.36);
    c.closePath();
    c.fillStyle = '#4b5c55';
    c.globalAlpha = 0.75;
    c.fill();
    c.globalAlpha = 1;

    // 석재 반점
    for (const s of d.speck) {
      c.globalAlpha = s.a;
      c.fillStyle = '#cfe8df';
      c.beginPath();
      c.arc(s.x, s.y, s.r, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;

    // 룬
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const rn of d.runes) {
      const alive = 0.4 + Math.sin(this.t * 1.6 + rn.ph) * 0.16;
      const hot = (1 - frac) * 0.6;
      c.save();
      c.translate(rn.x, rn.y);
      c.strokeStyle = `rgba(${Math.round(160 + hot * 80)},255,${Math.round(220 - hot * 40)},${alive + hot * 0.3})`;
      c.lineWidth = 1.6;
      c.beginPath();
      for (const [a, b] of rn.g) {
        c.moveTo(a[0] * rn.s, a[1] * rn.s);
        c.lineTo(b[0] * rn.s, b[1] * rn.s);
      }
      c.stroke();
      c.restore();
    }
    c.restore();

    // 깨진 가장자리
    c.save();
    c.beginPath();
    c.moveTo(-w * 0.5, -h * 0.42);
    c.lineTo(w * 0.5, -h * 0.42);
    c.lineTo(w * 0.53, h * 0.5);
    c.lineTo(-w * 0.53, h * 0.5);
    c.closePath();
    c.clip();
    for (const ch of d.chips) {
      if (frac > 0.75) continue;
      c.beginPath();
      const side = ch.side;
      c.moveTo(side * w * 0.53, ch.y);
      c.lineTo(side * w * (0.53 - ch.w / w * 2), ch.y + ch.w * 0.6);
      c.lineTo(side * w * 0.53, ch.y + ch.w * 1.1);
      c.closePath();
      c.fillStyle = 'rgba(3,6,6,0.85)';
      c.fill();
    }
    c.restore();

    // 정상에서 내려오는 빛
    const lg = c.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
    lg.addColorStop(0, `rgba(160,255,225,${0.12 + dmg * 0.1})`);
    lg.addColorStop(0.7, 'rgba(0,0,0,0)');
    c.fillStyle = lg;
    c.fillRect(-w * 0.1, -h * 0.5, w * 0.2, h);
  }

  // 타겟 아래 얇은 무결도 선
  drawIntegrity(game, tier) {
    const c = this.c;
    const R = this.baseR;
    const frac = clamp(game.hpFrac, 0, 1);
    const w = R * 1.25;
    const y = this.cy + this.shape.ry + Math.max(26, R * 0.14);
    c.save();
    c.translate(this.cx, y);
    c.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(c, -w / 2, -2, w, 3, 1.5);
    c.fill();
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, tier.accent);
    g.addColorStop(1, tier.accent2);
    c.fillStyle = g;
    c.globalAlpha = 0.75;
    roundRect(c, -w / 2, -2, Math.max(2, w * frac), 3, 1.5);
    c.fill();
    c.globalAlpha = 1;
    // 눈금
    c.strokeStyle = 'rgba(255,255,255,0.1)';
    c.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const x = -w / 2 + (w * i) / 4;
      c.beginPath(); c.moveTo(x, -5); c.lineTo(x, 5); c.stroke();
    }
    c.restore();
  }

  drawMarks(game, tier) {
    if (!this.marks.length) return;
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const m of this.marks) {
      c.translate(m.x, m.y);
      c.rotate(m.a);
      const g = c.createLinearGradient(0, 0, m.len, 0);
      g.addColorStop(0, 'rgba(255,240,210,0)');
      g.addColorStop(0.5, m.crack ? 'rgba(255,160,80,0.4)' : 'rgba(200,240,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, -1, m.len, 2);
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    c.restore();
  }

  drawOrbitals(game, tier) {
    if (!game.orbitalActive() || !game.orbital.length) return;
    const c = this.c;
    for (const o of game.orbital) {
      const hot = 0.6 + Math.sin(this.t * 6 + o.i) * 0.2;
      c.save();
      c.translate(o.x, o.y);
      c.rotate(o.angle + Math.PI / 2);
      c.globalCompositeOperation = 'lighter';
      // 잔상
      for (let k = 0; k < 3; k++) {
        c.globalAlpha = 0.1 - k * 0.03;
        c.beginPath();
        c.ellipse(0, k * 10, 12, 4, 0, 0, TAU);
        c.fillStyle = tier.accent;
        c.fill();
      }
      c.globalAlpha = 1;
      // 칼날
      c.beginPath();
      c.moveTo(0, -16);
      c.lineTo(6, 4);
      c.lineTo(0, 10);
      c.lineTo(-6, 4);
      c.closePath();
      c.fillStyle = `rgba(255,250,235,${0.8 * hot})`;
      c.fill();
      c.strokeStyle = tier.accent;
      c.lineWidth = 1;
      c.stroke();
      c.globalCompositeOperation = 'source-over';
      c.restore();
    }
  }

  drawBeam(game, tier) {
    const c = this.c;
    const p = game.pointer;
    const ox = this.w * 0.12, oy = this.h * 1.02;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const heat = clamp(game.heat / 2, 0, 1);
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      c.moveTo(ox, oy);
      const segs = 9;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const jitter = (Math.random() - 0.5) * (pass ? 6 : 14);
        const nx = lerp(ox, p.x, t);
        const ny = lerp(oy, p.y, t);
        const dx = p.x - ox, dy = p.y - oy;
        const len = Math.hypot(dx, dy) || 1;
        c.lineTo(nx + (-dy / len) * jitter, ny + (dx / len) * jitter);
      }
      c.strokeStyle = pass ? `rgba(255,255,240,${0.55 + heat * 0.3})` : `rgba(255,120,50,${0.14 + heat * 0.2})`;
      c.lineWidth = pass ? 2 + heat * 2 : 12 + heat * 10;
      c.stroke();
    }
    // 착점
    const rg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 60 + heat * 40);
    rg.addColorStop(0, `rgba(255,240,210,${0.75 + heat * 0.2})`);
    rg.addColorStop(0.4, `rgba(255,140,60,${0.35})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.beginPath();
    c.arc(p.x, p.y, 60 + heat * 40, 0, TAU);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    c.restore();

    // 파편 불꽃
    if (Math.random() < 0.7) {
      this.addParticle({
        x: p.x, y: p.y,
        vx: (Math.random() - 0.5) * 420, vy: -80 - Math.random() * 380, g: 900,
        life: 0.3 + Math.random() * 0.4, size: 1 + Math.random() * 2.5, type: 'spark', color: '#ffcf9a',
      });
    }
  }

  drawSlashes() {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const s of this.slashes) {
      const a = clamp(s.life / s.max, 0, 1);
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const w = s.w * a;
      const g = c.createLinearGradient(s.x1, s.y1, s.x2, s.y2);
      g.addColorStop(0, `rgba(180,230,255,0)`);
      g.addColorStop(0.55, `rgba(220,245,255,${0.32 * a})`);
      g.addColorStop(1, `rgba(255,255,255,${0.75 * a})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(s.x1 + nx * w, s.y1 + ny * w);
      c.lineTo(s.x2 + nx * w * 0.1, s.y2 + ny * w * 0.1);
      c.lineTo(s.x2 - nx * w * 0.1, s.y2 - ny * w * 0.1);
      c.lineTo(s.x1 - nx * w, s.y1 - ny * w);
      c.closePath();
      c.fill();
      // 코어
      c.strokeStyle = `rgba(255,255,255,${0.8 * a})`;
      c.lineWidth = Math.max(0.6, 2.4 * a);
      c.beginPath();
      c.moveTo(s.x1, s.y1);
      c.lineTo(s.x2, s.y2);
      c.stroke();
    }
    c.restore();
  }

  drawParticles() {
    const c = this.c;
    c.save();
    for (const p of this.parts) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      c.globalAlpha = a;
      if (p.type === 'shard') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.fillStyle = p.color;
        c.beginPath();
        c.moveTo(0, -p.size);
        c.lineTo(p.size * 0.6, 0);
        c.lineTo(0, p.size);
        c.lineTo(-p.size * 0.5, 0);
        c.closePath();
        c.fill();
        c.restore();
      } else if (p.type === 'spark' || p.type === 'ember') {
        c.strokeStyle = p.color;
        c.lineWidth = p.type === 'ember' ? 2.2 : 1.4;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.012, p.y - p.vy * 0.012);
        c.stroke();
        if (p.type === 'ember') {
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, p.size * 0.7, 0, TAU);
          c.fill();
        }
      } else if (p.type === 'coin') {
        c.save();
        c.translate(p.x, p.y);
        c.scale(Math.cos(p.rot || 0), 1);
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(0, 0, p.size, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(255,255,220,0.7)';
        c.lineWidth = 0.8;
        c.stroke();
        c.restore();
      } else if (p.type === 'gear') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.fillStyle = '#8a6a3a';
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * TAU;
          const r0 = p.size, r1 = p.size * 1.45;
          c.lineTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
          c.lineTo(Math.cos(a0 + 0.18) * r1, Math.sin(a0 + 0.18) * r1);
        }
        c.closePath();
        c.fill();
        c.globalCompositeOperation = 'destination-out';
        c.beginPath();
        c.arc(0, 0, p.size * 0.45, 0, TAU);
        c.fill();
        c.globalCompositeOperation = 'source-over';
        c.restore();
      } else if (p.type === 'rune') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.strokeStyle = p.color;
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(-p.size, -p.size); c.lineTo(p.size, 0); c.lineTo(-p.size, p.size);
        c.stroke();
        c.restore();
      } else if (p.type === 'smoke') {
        c.fillStyle = p.color;
        c.globalAlpha = a * 0.25;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, TAU);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawRings() {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      c.globalAlpha = a * 0.7;
      c.strokeStyle = r.hot ? `rgba(255,214,150,${a})` : `rgba(160,230,255,${a})`;
      c.lineWidth = r.w * a;
      c.beginPath();
      c.arc(r.x, r.y, r.r, 0, TAU);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawPopups() {
    const c = this.c;
    c.save();
    for (const p of this.popups) {
      const a = clamp(p.life / p.max, 0, 1);
      const rise = (1 - a) * 20;
      c.globalAlpha = a;
      c.font = `800 ${p.crit ? 26 : 19}px "Cinzel", "IBM Plex Sans KR", serif`;
      c.textAlign = 'center';
      c.fillStyle = p.crit ? '#fff3cf' : '#ffe1a6';
      c.shadowColor = 'rgba(0,0,0,0.8)';
      c.shadowBlur = 8;
      c.fillText(p.text + (p.crit ? '!' : ''), p.x, p.y - rise);
      c.shadowBlur = 0;
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawCursor(game, tier) {
    if (game.mode !== 'run') return;
    const c = this.c;
    const p = game.pointer || { x: 0, y: 0 };
    if (!p.x && !p.y) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    let color = 'rgba(200,240,255,0.7)';
    let size = 9;
    if (game.weapon === 'hammer') { color = 'rgba(255,200,130,0.85)'; size = 13; }
    if (game.weapon === 'drill') { color = 'rgba(255,150,90,0.9)'; size = 7; }
    c.strokeStyle = color;
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(p.x, p.y, size, 0, TAU);
    c.stroke();
    c.beginPath();
    c.moveTo(p.x - size * 1.8, p.y);
    c.lineTo(p.x - size * 0.6, p.y);
    c.moveTo(p.x + size * 0.6, p.y);
    c.lineTo(p.x + size * 1.8, p.y);
    c.moveTo(p.x, p.y - size * 1.8);
    c.lineTo(p.x, p.y - size * 0.6);
    c.moveTo(p.x, p.y + size * 0.6);
    c.lineTo(p.x, p.y + size * 1.8);
    c.stroke();
    c.restore();
  }

  drawVignette() {
    const c = this.c;
    const w = this.w, h = this.h;
    const g = c.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.3, w / 2, h * 0.48, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.62)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
}

function fmtDmg(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(Math.round(n));
}
