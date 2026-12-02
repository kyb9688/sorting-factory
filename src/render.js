// MONOLITH BREAKER — 캔버스 렌더러 (v2 · 입체)
//
// 화면의 95%는 이 캔버스다. 진짜 3D 정점으로 만든 다면체에 면별 조명을 얹고,
// 때린 자리에서 표면이 녹아 갈라지고, 껍질 조각이 중력에 튕겨 흩어진다.
// 히트스톱 · 화면 흔들림 · 충격파 링 · 스파크 · 데미지 숫자로 보는 맛을 만든다.

import { TIERS, tierForRound, clamp, lerp, mulberry32, fmt, popupScale, BASE } from './config.js?v=20261203v4';
import { buildMesh, drawMesh, clipToMesh } from './solid.js?v=20261203v4';

const TAU = Math.PI * 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const s = 1.5;
  return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
};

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
    this.cracks = [];
    this.seams = [];
    this.chips = [];
    this.flash = 0;
    this.shake = 0;
    this.beamOn = false;
    this.dust = [];
    this.stars = [];
    this.mesh = null;
    this.meshKey = '';
    this.pointer = { x: 0, y: 0 };
    this.feverFx = 0;
    this.lightning = [];
    this.goldT = 0;
    this.goldSum = 0;
    this.spots = [];
    this.splits = [];
    this.holes = [];
    this.debris = [];
    this.floorScars = [];
    this.comboPop = 0;
    this.zoom = 0;
    this.quality = 1;
    this.frameAvg = 16;
    this.offGuard = 0;
  }

  setSize(w, h, dpr = 1) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    const r = mulberry32(9973);
    this.dust = [];
    for (let i = 0; i < 80; i++) {
      this.dust.push({ x: r() * w, y: r() * h, z: 0.2 + r() * 0.8, s: 0.6 + r() * 2.2, vx: (r() - 0.5) * 5, vy: -2 - r() * 8, ph: r() * TAU });
    }
    this.stars = [];
    for (let i = 0; i < 110; i++) {
      this.stars.push({ x: r() * w, y: r() * h, s: 0.4 + r() * 1.8, a: 0.15 + r() * 0.5, ph: r() * TAU });
    }
  }

  layout(game) {
    this.cx = game.cx;
    this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
  }

  prepare(game) {
    const t = game.target;
    if (!t) return;
    const key = `${t.seed}:${Math.round(this.baseR)}`;
    if (key === this.meshKey) return;
    const wasEmpty = !this.meshKey;
    this.meshKey = key;
    const rng = mulberry32(t.seed);
    this.mesh = buildMesh(t.tier.shape, t.seed, rng);
    this.cracks = [];
    this.seams = [];
    this.chips = [];
    this.parts = [];
    this.slashes = [];
    this.rings = [];
    this.popups = [];
    this.spots = [];
    this.splits = [];
    this.holes = [];
    this.floorScars = [];
    this.buildDebris(t);
    this.buildHoles(t);
    if (!wasEmpty) {
      // 새 보스 — 회전 초기화
      this.yawPhase = rng() * 6;
    }
    this.yawPhase = this.yawPhase == null ? rng() * 6 : this.yawPhase;
  }

  // 등급마다 보스 주위를 도는 잔해 — 실루엣에 움직임을 준다
  buildDebris(t) {
    const rng = mulberry32(t.seed ^ 0x51ab);
    const n = t.tier.shape === 'monolith' ? 7 : t.tier.shape === 'crystal' ? 5 : t.tier.shape === 'rock' ? 4 : 3;
    this.debris = [];
    for (let i = 0; i < n; i++) {
      this.debris.push({
        a: rng() * TAU, r: 1.16 + rng() * 0.36, sp: (0.18 + rng() * 0.3) * (rng() < 0.5 ? -1 : 1),
        s: 0.05 + rng() * 0.055, ph: rng() * TAU, tilt: (rng() - 0.5) * 1.1, y: (rng() - 0.5) * 0.7,
      });
    }
  }

  // 체력 단계별로 실제로 떨어져 나간 면(구멍). 같은 보스는 항상 같은 자리가 부서진다.
  buildHoles(t) {
    const rng = mulberry32(t.seed ^ 0x77e1);
    this.holes = [];
    // 구멍은 작고 드물게 — 큰 사각형이 뚫린 '문'처럼 보이지 않게
    const count = [0, 1, 1, 2, 3][Math.min(4, t.stage | 0)] || 0;
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU * 1.7, e = (rng() - 0.5) * 1.0;
      const x = Math.cos(a) * Math.cos(e), y = Math.sin(e), z = Math.sin(a) * Math.cos(e);
      this.holes.push({ u: x * 0.72, v: y * 0.7, w: z * 0.55, r: 0.11 + rng() * 0.1, hot: rng() > 0.5 });
    }
  }

  // ────────────────────────────────────── 이벤트 → 이펙트
  burst(events, game) {
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': this.addSlash(ev); break;
        case 'cut': this.addCut(ev, game); break;
        case 'slam': this.addSlam(ev, game); break;
        case 'hit': this.addHit(ev, game); break;
        case 'stage': this.addStage(ev, game); break;
        case 'break': this.addBreak(ev, game); break;
        case 'core': this.addCore(ev); break;
        case 'seal': break;
        case 'phase': this.addPhase(ev, game); break;
        case 'sealHit': this.addSealHit(ev); break;
        case 'sealMiss': this.addSealMiss(ev); break;
        case 'fever': this.addFever(ev, game); break;
        case 'chain': this.addChain(game); break;
        case 'proc': this.addProc(ev); break;
        case 'starBuy': this.spots.push({ x: this.cx, y: this.cy - this.baseR, life: 0.6, max: 0.6, color: '#ffd98a' }); break;
        case 'beamOn': this.beamOn = true; break;
        case 'beamOff': this.beamOn = false; break;
        default: break;
      }
    }
  }

  addSlash(ev) {
    // 실제 궤적의 옅은 잔상
    const len = Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1);
    if (len < 2) return;
    this.slashes.push({
      x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2,
      life: 0.13, max: 0.13, w: 1.5 + Math.min(6, len / 34), faint: true,
    });
    if (this.slashes.length > 26) this.slashes.shift();
  }

  addCut(ev, game) {
    const iai = ev.kind === 'iai';
    if (ev.combo >= 5) this.comboPop = 1;
    // 쩍 갈라지는 단면 — 베인 자리에 하얀 절단선이 남는다
    this.seams.push({
      x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2,
      life: iai ? 0.55 : 0.34, max: iai ? 0.55 : 0.34, w: iai ? 3.2 : 2,
    });
    if (this.seams.length > 8) this.seams.shift();
    const arc = iai ? 0.34 : 0.24;
    this.slashes.push({
      x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2,
      life: arc, max: arc, w: iai ? 15 : 10, faint: false, iai,
    });
    if (this.slashes.length > 26) this.slashes.shift();
    // 참격 호 — 칼이 지나간 자리에 휘어진 빛
    const ang = Math.atan2(ev.y2 - ev.y1, ev.x2 - ev.x1);
    const len = Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1);
    this.rings.push({
      x: ev.mx, y: ev.my, r: len * 0.12, max: len * 0.34,
      life: iai ? 0.42 : 0.26, maxLife: iai ? 0.42 : 0.26,
      w: iai ? 9 : 5, arc: true, angle: ang, spread: iai ? 1.5 : 1.1, blade: true,
    });
    if (iai) {
      this.shake = Math.min(2.2, this.shake + 0.55);
      this.flash = Math.min(0.5, this.flash + 0.12);
      this.hitstopPulse = 0.1;
      this.zoom = Math.min(0.06, this.zoom + 0.035);
      // 몸통이 실제로 두 동강 나 갈라진다 — 찰나지만 확실히 보인다
      const len = Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1) || 1;
      this.splits.push({
        x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2,
        nx: -(ev.y2 - ev.y1) / len, ny: (ev.x2 - ev.x1) / len,
        life: 0.42, max: 0.42, gap: Math.min(46, 14 + len * 0.04), tier: this.mesh ? this.mesh.shape : 'rock',
      });
      if (this.splits.length > 2) this.splits.shift();
    }
  }

  addSlam(ev, game) {
    this.rings.push({ x: ev.x, y: ev.y, r: 8, max: 260, life: 0.5, maxLife: 0.5, w: 8, hot: true });
    this.shake = Math.min(2, this.shake + (ev.hit ? 1.1 : 0.3));
    if (ev.hit) {
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * TAU, sp = 140 + Math.random() * 460;
        this.addParticle({ type: 'spark', x: ev.x, y: ev.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 760, life: 0.32 + Math.random() * 0.3, size: 1 + Math.random() * 2.2, color: '#ffd28a' });
      }
    }
  }

  addHit(ev, game) {
    const t = game.target;
    if (!t) return;
    const tier = t.tier;
    const off = this.bodyOffset(game);
    const x = ev.x || (this.cx + off.x);
    const y = ev.y || (this.cy + off.y);

    // 표면이 녹아 갈라진다
    if (ev.weapon !== 'drill' || Math.random() < 0.4) this.addCrack(x, y, game, ev);

    const heavy = ev.heavy || ev.crit;
    const count = ev.proc ? 4 : ev.weapon === 'hammer' ? 22 : ev.weapon === 'drill' ? 5 : ev.weapon === 'orbital' ? 6 : 12;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 70 + Math.random() * (heavy ? 620 : 380);
      this.addParticle({
        type: 'spark', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        g: 980, life: 0.25 + Math.random() * 0.4,
        size: 1.1 + Math.random() * 2.4,
        color: Math.random() > 0.55 ? tier.ember : tier.accent,
      });
    }
    // 껍질 조각 — 타격 지점에서 실제로 떨어져 나가 바닥에 튕긴다
    if (ev.weapon === 'blade' || ev.weapon === 'hammer' || ev.crit) {
      const n = heavy ? 6 : 3;
      for (let i = 0; i < n; i++) this.addShell(x, y, game, tier, heavy ? 1.35 : 1);
    }
    // 충격파 링
    this.rings.push({
      x, y, r: heavy ? 10 : 6, max: heavy ? 170 : 86,
      life: heavy ? 0.42 : 0.26, maxLife: heavy ? 0.42 : 0.26,
      w: heavy ? 7 : 3, hot: true, impact: true,
    });

    // 데미지 숫자 — 보스 최대 체력의 1% 미만은 띄우지 않는다 (화면이 숫자로 덮이지 않게)
    const maxHp = game.target ? game.target.maxHp : 1000;
    const minPop = maxHp * BASE.popupMinFrac;
    if (this.popups.length < 20 && (ev.dmg >= minPop || ev.crit || ev.heavy)) {
      // 피해 크기를 보스 체력 대비로 정규화 — 잔피해가 화면을 덮지 않는다
      const scale = popupScale(ev.dmg, maxHp);
      this.popups.push({
        x: x + (Math.random() - 0.5) * 30, y: y - 10,
        vx: (Math.random() - 0.5) * 170, vy: -330 - Math.random() * 130,
        g: 980, life: 0.85, max: 0.85,
        text: (ev.crit ? '치명 ' : '') + fmt(ev.dmg) + (ev.crit ? '!' : ''),
        crit: !!ev.crit && scale > 1.02, big: !!ev.heavy && scale > 1.02, seal: !!ev.seal,
        scale: scale * (ev.crit ? 1.06 : 1),
      });
    }
    if (ev.gold > 0.6) {
      this.goldSum += ev.gold;
      this.goldT -= 0.001;
      if (this.goldT <= 0) {
        this.popups.push({
          x: x + (Math.random() - 0.5) * 60, y: y + 26,
          vx: (Math.random() - 0.5) * 60, vy: -140,
          g: 520, life: 0.6, max: 0.6,
          text: '+' + fmt(this.goldSum), gold: true, scale: 0.72,
        });
        this.goldSum = 0;
        this.goldT = 0.22;
      }
    }
    this.flash = Math.min(0.45, this.flash + (ev.crit ? 0.16 : 0.05));
    if (ev.crit) this.shake = Math.min(1.6, this.shake + 0.22);
    // 타격 지점이 중심에서 벗어난 만큼 화면이 그쪽으로 밀린다
    this.shakeDirX = clamp((x - this.cx) / Math.max(1, this.shape.rx), -1, 1);
    this.shakeDirY = clamp((y - this.cy) / Math.max(1, this.shape.ry), -1, 1);
  }

  addCrack(x, y, game, ev) {
    if (this.cracks.length > 12) this.cracks.shift();
    const u = (x - this.cx) / this.shape.rx;
    const v = (y - this.cy) / this.shape.ry;
    if (u * u + v * v > 1.05) return;
    const ang = Math.atan2(v, u) + (Math.random() - 0.5) * 1.2;
    const branches = [];
    const main = [[u, v]];
    let a = ang;
    let cu = u, cv = v;
    const steps = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < steps; i++) {
      a += (Math.random() - 0.5) * 0.6;
      cu += Math.cos(a) * (0.06 + Math.random() * 0.07);
      cv += Math.sin(a) * (0.06 + Math.random() * 0.07);
      if (cu * cu + cv * cv > 0.96) break;
      main.push([cu, cv]);
    }
    branches.push(main);
    for (let b = 0; b < 2; b++) {
      const br = [[u, v]];
      let ba = ang + (b ? 1 : -1) * (0.7 + Math.random() * 0.6);
      let bu = u, bv = v;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
        ba += (Math.random() - 0.5) * 0.7;
        bu += Math.cos(ba) * (0.05 + Math.random() * 0.06);
        bv += Math.sin(ba) * (0.05 + Math.random() * 0.06);
        if (bu * bu + bv * bv > 0.96) break;
        br.push([bu, bv]);
      }
      branches.push(br);
    }
    this.cracks.push({ branches, u, v, heat: 1, life: 999, heavy: !!ev.crit || !!ev.heavy, t: 0, r: 0.06 + Math.random() * 0.05 });
    if (ev.crit || ev.heavy) {
      // 뜨거운 파편이 표면에서 떨어져 나간다
      for (let i = 0; i < 3; i++) this.addShell(x, y, game, game.target.tier, 1);
    }
  }

  addShell(x, y, game, tier, power = 1) {
    if (this.chips.length > 150) this.chips.shift();
    const size = (4 + Math.random() * 9) * power;
    const n = 3 + Math.floor(Math.random() * 3);
    const poly = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.6;
      const r = size * (0.5 + Math.random() * 0.7);
      poly.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const floor = this.cy + this.shape.ry * 0.92;
    this.chips.push({
      x, y, vx: (Math.random() - 0.5) * (240 + 380 * power),
      vy: -160 - Math.random() * 300 * power,
      rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14,
      poly, floor, life: 1.2 + Math.random() * 0.6, maxLife: 1.8,
      color: tier.body, edge: tier.accent, hot: 1,
    });
  }

  // 벽 보스가 장갑을 벗겨내는 순간 — 몸에서 파편이 떨어지고 고리가 끊긴다
  addPhase(ev, game) {
    const t = game.target;
    const tier = t ? t.tier : tierForRound(game.round);
    this.shake = Math.min(3.2, this.shake + 1.6);
    this.flash = Math.min(0.8, this.flash + 0.32);
    this.zoom = Math.min(0.07, this.zoom + 0.03);
    this.rings.push({ x: this.cx, y: this.cy, r: this.baseR * 0.5, max: this.baseR * 2.4, life: 0.7, maxLife: 0.7, w: 12, hot: true });
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = 200 + Math.random() * 640;
      this.addParticle({
        type: 'chunk', x: this.cx + Math.cos(a) * this.baseR * 0.7, y: this.cy + Math.sin(a) * this.baseR * 0.5,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 900,
        life: 0.7 + Math.random() * 0.8, size: 2 + Math.random() * 5,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14,
        color: tier.body, edge: '#ff8a5c',
      });
    }
    for (let i = 0; i < 8; i++) this.addShell(this.cx + (Math.random() - 0.5) * this.baseR * 1.4, this.cy + (Math.random() - 0.5) * this.baseR, game, tier, 1.4);
  }

  addStage(ev, game) {
    const t = game.target;
    if (t) this.buildHoles(t);
    this.rings.push({ x: this.cx, y: this.cy, r: 20, max: this.baseR * 1.7, life: 0.55, maxLife: 0.55, w: 9, hot: true });
    this.shake = Math.min(2.2, this.shake + 1.0);
    this.flash = Math.min(0.7, this.flash + 0.25);
    const tier = t ? t.tier : tierForRound(game.round);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, sp = 160 + Math.random() * 520;
      const p = {
        type: 'chunk', x: this.cx + Math.cos(a) * this.baseR * 0.5, y: this.cy + Math.sin(a) * this.baseR * 0.5,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, g: 900,
        life: 0.8 + Math.random() * 0.7, size: 2 + Math.random() * 5,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, color: tier.body,
        edge: tier.accent,
      };
      this.addParticle(p);
    }
    for (let i = 0; i < 6; i++) this.addShell(this.cx + (Math.random() - 0.5) * this.baseR, this.cy + (Math.random() - 0.5) * this.baseR, game, tier, 1.6);
  }

  addBreak(ev, game) {
    const tier = ev.tier || tierForRound(game.round);
    this.flash = 1;
    this.shake = 2.6;
    this.rings.push({ x: ev.x, y: ev.y, r: 30, max: this.baseR * 3.6, life: 1.0, maxLife: 1.0, w: 14, hot: true });
    this.rings.push({ x: ev.x, y: ev.y, r: 10, max: this.baseR * 2.1, life: 0.62, maxLife: 0.62, w: 4, blade: true });
    for (let i = 0; i < 130; i++) {
      const a = Math.random() * TAU, sp = 120 + Math.random() * 980;
      this.addParticle({
        x: ev.x + Math.cos(a) * this.baseR * 0.3, y: ev.y + Math.sin(a) * this.baseR * 0.3,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 180, g: 720,
        life: 1.1 + Math.random() * 1.2, maxLife: 2.3, size: 2 + Math.random() * 7,
        type: Math.random() > 0.5 ? 'chunk' : 'spark', color: tier.body, edge: tier.accent,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16,
      });
    }
    for (let i = 0; i < 26; i++) this.addShell(ev.x + (Math.random() - 0.5) * this.baseR, ev.y + (Math.random() - 0.5) * this.baseR, game, tier, 1.8);
    for (let i = 0; i < 24; i++) {
      this.addParticle({
        x: ev.x + (Math.random() - 0.5) * this.baseR * 2, y: ev.y + this.baseR * 0.7 + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 320, vy: -20 - Math.random() * 90, g: -20,
        life: 0.9 + Math.random() * 0.9, size: 14 + Math.random() * 34, type: 'smoke',
        color: tier.accent, maxLife: 1.8,
      });
    }
  }

  addCore(ev) {
    this.popups.push({
      x: this.cx, y: this.cy - this.baseR * 0.3,
      vx: 0, vy: -420, g: 700, life: 1.15, max: 1.15,
      text: `+${ev.amount} 코어`, core: true, scale: 1.6,
    });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, sp = 90 + Math.random() * 420;
      this.addParticle({
        type: 'rune', x: this.cx, y: this.cy - this.baseR * 0.2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 240, g: 520,
        life: 0.7 + Math.random() * 0.5, size: 3 + Math.random() * 4,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9, color: '#c8b4ff',
      });
    }
  }

  addSealHit(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 4, max: 130, life: 0.45, maxLife: 0.45, w: 4, seal: true });
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * TAU, sp = 90 + Math.random() * 320;
      this.addParticle({ type: 'rune', x: ev.x, y: ev.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, g: 560, life: 0.5 + Math.random() * 0.4, size: 3 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, color: '#ffe7b0' });
    }
    this.flash = Math.min(0.5, this.flash + 0.12);
  }

  addSealMiss(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 30, max: 6, life: 0.4, maxLife: 0.4, w: 2, miss: true });
  }

  addFever(ev, game) {
    if (ev.on) {
      this.feverFx = 1;
      this.flash = Math.min(0.85, this.flash + 0.42);
      this.shake = Math.min(2, this.shake + 0.8);
      const tier = game.target ? game.target.tier : tierForRound(game.round);
      this.rings.push({ x: this.cx, y: this.cy, r: 10, max: this.baseR * 4, life: 1.0, maxLife: 1.0, w: 16, seal: true });
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * TAU, sp = 220 + Math.random() * 640;
        this.addParticle({ type: 'spark', x: this.cx, y: this.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 220, life: 0.5 + Math.random() * 0.5, size: 1.5 + Math.random() * 2.6, color: tier.accent });
      }
    } else {
      this.feverFx = 0;
    }
  }

  addChain(game) {
    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const pts = [];
    let x = this.cx + (Math.random() - 0.5) * this.baseR * 1.2;
    let y = this.cy - this.baseR * 1.2;
    for (let i = 0; i < 6; i++) {
      pts.push([x, y]);
      x += (Math.random() - 0.5) * this.baseR * 0.7;
      y += this.baseR * 0.45;
    }
    this.lightning.push({ pts, life: 0.22, max: 0.22, color: tier.accent });
  }

  addParticle(p) {
    const cap = this.quality < 0.75 ? 380 : 620;
    if (this.parts.length > cap) this.parts.shift();
    if (p.maxLife == null) p.maxLife = p.life;
    this.parts.push(p);
  }

  bodyOffset(game) {
    const t = game.target;
    const bob = Math.sin(this.t * 0.8) * this.baseR * 0.008;
    const rec = t ? t.recoil : 0;
    return {
      x: (Math.random() - 0.5) * rec * 11,
      y: bob + (Math.random() - 0.5) * rec * 9,
      scale: (t ? easeOutBack(clamp(t.spawnT, 0, 1)) : 1) * 1,
      flash: t ? t.flash : 0,
    };
  }

  // ────────────────────────────────────── 프레임
  draw(game, dt) {
    const c = this.c;
    if (dt > 0.001) {
      this.frameAvg = this.frameAvg * 0.94 + dt * 1000 * 0.06;
      const target = this.frameAvg > 26 ? 0.58 : this.frameAvg > 21 ? 0.8 : 1;
      this.quality += (target - this.quality) * 0.06;
    }
    this.t += dt;
    this.cx = game.cx; this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
    this.pointer = game.pointer || this.pointer;
    this.prepare(game);

    const tier = game.target ? game.target.tier : tierForRound(game.round);
    // 멈춰 있어도 '보스가 나타나는' 연출은 끝까지 재생된다 (멈춤 화면에 빈 자리가 남지 않게)
    if ((game.paused || game.mode === 'title') && game.target && game.target.spawnT < 1) {
      game.target.spawnT = Math.min(1, game.target.spawnT + dt * (game.mode === 'title' ? 1.4 : 3.2));
    }
    // 멈춤 상태에서는 이펙트도 멈춘다 (연출이 그대로 남는다)
    this.updateFx(game.paused ? 0 : dt, game);

    const calm = game.save && game.save.reduced ? 0.32 : 1;
    const shake = this.shake * calm;
    this.shake = Math.max(0, this.shake - dt * 3.4);
    // 맞은 방향으로 화면이 밀린다 — 무작위 흔들림보다 타격 위치가 몸으로 느껴진다
    const dirX = this.shakeDirX || 0, dirY = this.shakeDirY || 0;
    const sx = (Math.random() - 0.5) * shake * 17 + dirX * shake * 8;
    const sy = (Math.random() - 0.5) * shake * 14 + dirY * shake * 6;

    c.save();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.translate(sx, sy);
    if (this.zoom > 0.0005) {
      const z = 1 + this.zoom;
      c.translate(this.cx, this.cy);
      c.scale(z, z);
      c.translate(-this.cx, -this.cy);
    }

    this.drawBackground(game, tier);
    this.drawPlatform(game, tier);

    if (game.target && !game.target.broken) {
      this.drawTarget(game, tier);
      if (game.mode === 'run' || game.mode === 'break') this.drawIntegrity(game, tier);
    } else if (game.target) {
      this.drawGhost(game, tier);
    }
    this.drawCombo(game);
    this.drawCracks(game);
    this.drawSeams();
    this.drawSeals(game, tier);
    this.drawHints(game);
    this.drawOrbitals(game, tier);
    if (game.weapon === 'drill' && game.holding && game.mode === 'run') this.drawBeam(game, tier);
    this.drawSlashes();
    this.drawParticles();
    this.drawChips();
    this.drawRings();
    this.drawLightning();
    this.drawPopups();
    if (game.mode === 'run') this.drawCursor(game, tier);

    c.restore();
    // 일섬의 순간 화면이 살짝 당겨진다
    if (this.zoom > 0.001) this.zoom = Math.max(0, this.zoom - dt * 0.42);

    if (this.feverFx > 0 || game.feverOn) this.drawFeverTint(game, tier);
    if (this.flash > 0.001) {
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.fillStyle = `rgba(255,240,214,${this.flash * 0.26 * calm})`;
      c.fillRect(0, 0, this.w, this.h);
      this.flash = Math.max(0, this.flash - dt * 2.6);
    }
    this.drawVignette();
  }

  updateFx(dt, game) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy += (p.g || 0) * dt;
      p.vx *= 1 - 1.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot != null) p.rot += (p.vr || 0) * dt;
      if (p.type === 'smoke') p.size += dt * 52;
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      r.r = lerp(r.r, r.max, 1 - Math.pow(0.004, dt));
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.vy += (p.g || 0) * dt;
      p.x += (p.vx || 0) * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const p = this.chips[i];
      p.life -= dt;
      p.vy += 1250 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.hot = Math.max(0, p.hot - dt * 2.2);
      if (p.y > p.floor && p.vy > 0) {
        p.y = p.floor;
        p.vy *= -0.42;
        p.vx *= 0.72;
        p.vr *= 0.6;
        if (Math.abs(p.vy) < 40) { p.vy = 0; p.vx *= 0.8; }
      }
      if (p.life <= 0) this.chips.splice(i, 1);
    }
    for (let i = this.seams.length - 1; i >= 0; i--) {
      this.seams[i].life -= dt;
      if (this.seams[i].life <= 0) this.seams.splice(i, 1);
    }
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const cr = this.cracks[i];
      cr.t += dt;
      cr.heat = Math.max(0.18, cr.heat - dt * 0.55);
    }
    for (let i = this.lightning.length - 1; i >= 0; i--) {
      this.lightning[i].life -= dt;
      if (this.lightning[i].life <= 0) this.lightning.splice(i, 1);
    }
    for (let i = this.splits.length - 1; i >= 0; i--) {
      this.splits[i].life -= dt;
      if (this.splits[i].life <= 0) this.splits.splice(i, 1);
    }
    this.comboPop = Math.max(0, this.comboPop - dt * 3.2);
    for (let i = this.spots.length - 1; i >= 0; i--) {
      this.spots[i].life -= dt;
      if (this.spots[i].life <= 0) this.spots.splice(i, 1);
    }
  }

  drawBackground(game, tier) {
    const c = this.c;
    const w = this.w, h = this.h;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0d13');
    g.addColorStop(0.5, '#06080c');
    g.addColorStop(1, '#020304');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    const t = this.t;
    const pulse = 0.78 + Math.sin(t * 0.55) * 0.22;
    // 그라디언트는 보스가 바뀔 때만 새로 만든다 (매 프레임 생성은 비싸다)
    const ambKey = tier.id + ':' + Math.round(this.cx) + ':' + Math.round(this.cy) + ':' + Math.round(this.baseR);
    if (!this._ambGrad || this._ambKey !== ambKey) {
      this._ambKey = ambKey;
      const rg = c.createRadialGradient(this.cx, this.cy + this.baseR * 0.1, 0, this.cx, this.cy, this.baseR * 3.4);
      rg.addColorStop(0, tier.ambient || 'rgba(120,150,190,0.10)');
      rg.addColorStop(0.55, 'rgba(0,0,0,0)');
      this._ambGrad = rg;
    }
    c.globalAlpha = pulse;
    c.fillStyle = this._ambGrad;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;

    // 심연의 별
    c.save();
    for (const s of this.stars) {
      const tw = 0.35 + Math.sin(t * (0.8 + s.s * 0.6) + s.ph) * 0.65;
      c.globalAlpha = s.a * tw * (tier.shape === 'monolith' ? 1 : 0.5);
      c.fillStyle = tier.ember;
      c.beginPath();
      c.arc(s.x, s.y, s.s, 0, TAU);
      c.fill();
    }
    c.restore();

    // 위에서 내리쬐는 스포트라이트 — 원뿔 + 바닥 광원
    c.save();
    c.globalCompositeOperation = 'lighter';
    const coneTop = -40;
    const coneY = this.cy + this.baseR * 1.0;
    const beam = c.createLinearGradient(0, coneTop, 0, coneY);
    beam.addColorStop(0, 'rgba(210,230,255,0.16)');
    beam.addColorStop(0.45, 'rgba(180,210,255,0.07)');
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(this.cx - this.baseR * 0.36, coneTop);
    c.lineTo(this.cx + this.baseR * 0.36, coneTop);
    c.lineTo(this.cx + this.baseR * 1.32, coneY);
    c.lineTo(this.cx - this.baseR * 1.32, coneY);
    c.closePath();
    c.fill();
    // 광원 자체
    const lamp = c.createRadialGradient(this.cx, coneTop + 30, 0, this.cx, coneTop + 30, this.baseR * 1.1);
    lamp.addColorStop(0, 'rgba(235,244,255,0.5)');
    lamp.addColorStop(0.3, 'rgba(190,220,255,0.12)');
    lamp.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = lamp;
    c.beginPath();
    c.arc(this.cx, coneTop + 30, this.baseR * 1.1, 0, TAU);
    c.fill();
    c.restore();

    this.drawEnvironment(c, game, tier, w, h, t);

    for (const d of this.dust) {
      d.x += (d.vx + Math.sin(t * 0.5 + d.ph) * 4) * 0.016;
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

  // 등급마다 다른 '장소' — 같은 보스도 어디서 싸우는지가 달라 보이게
  drawEnvironment(c, game, tier, w, h, t) {
    const kind = tier.shape;
    const R = this.baseR;
    c.save();
    if (kind === 'vault') {
      // 증기 금고 — 낡은 배관과 새어 나오는 김
      c.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) {
        const y = h * (0.1 + i * 0.055);
        c.fillStyle = 'rgba(26,18,10,0.9)';
        c.fillRect(0, y, w, 10 - i * 2);
        c.fillStyle = 'rgba(255,170,80,0.05)';
        c.fillRect(0, y + 10, w, 2);
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 7; i++) {
        const ph = (t * 0.06 + i * 0.141) % 1;
        const x = w * (0.06 + ((i * 0.83) % 1) * 0.9);
        const y = h * (0.62 - ph * 0.5);
        const rr = 22 + ph * 70;
        const g = c.createRadialGradient(x, y, 0, x, y, rr);
        g.addColorStop(0, `rgba(255,180,110,${0.05 * (1 - ph)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(x, y, rr, 0, TAU); c.fill();
      }
    } else if (kind === 'sphere') {
      // 융합로 — 바닥 육각 격자와 스캔라인
      const gy = this.cy + R * 0.95;
      c.globalAlpha = 0.055;
      c.strokeStyle = tier.accent;
      c.lineWidth = 1;
      const step = Math.max(52, R * 0.34);
      for (let i = -10; i <= 10; i++) {
        const x = this.cx + i * step;
        c.beginPath();
        c.moveTo(this.cx + i * step * 1.9, gy);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let j = 1; j < 7; j++) {
        const y = gy + Math.pow(j / 7, 1.7) * (h - gy);
        c.globalAlpha = 0.04 + (j / 7) * 0.05;
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      }
      c.globalAlpha = 0.035;
      for (let i = 0; i < 3; i++) {
        const y = ((t * 40 + i * 260) % (h + 200)) - 100;
        c.fillStyle = tier.accent;
        c.fillRect(0, y, w, 2);
      }
    } else if (kind === 'crystal') {
      // 흑요석 — 떨어지는 불티와 붉은 열기
      for (let i = 0; i < 26; i++) {
        const seed = i * 37.7;
        const x = ((seed * 91) % w + Math.sin(t * 0.3 + i) * 20 + w) % w;
        const y = ((seed * 53 + t * (18 + (i % 5) * 9)) % (h + 60)) - 30;
        const a = 0.12 + ((i * 7) % 10) / 40;
        c.fillStyle = `rgba(255,${120 + (i % 4) * 20},70,${a})`;
        c.fillRect(x, y, 2, 2 + (i % 3));
      }
      const g = c.createLinearGradient(0, h * 0.35, 0, h);
      g.addColorStop(0, 'rgba(255,80,30,0)');
      g.addColorStop(1, 'rgba(255,80,30,0.1)');
      c.fillStyle = g;
      c.fillRect(0, h * 0.35, w, h * 0.65);
    } else if (kind === 'monolith') {
      // 공허 — 흐르는 성운과 멀리서 내려오는 빛기둥
      const g = c.createRadialGradient(this.cx + R * 0.4, this.cy - R * 0.5, 0, this.cx, this.cy, R * 3.2);
      g.addColorStop(0, `rgba(120,100,255,${0.1 + Math.sin(t * 0.4) * 0.03})`);
      g.addColorStop(0.5, 'rgba(70,40,140,0.05)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'lighter';
      const bg = c.createLinearGradient(this.cx - R * 0.5, 0, this.cx + R * 0.5, 0);
      bg.addColorStop(0, 'rgba(150,130,255,0)');
      bg.addColorStop(0.5, `rgba(170,150,255,${0.05 + Math.sin(t * 0.8) * 0.02})`);
      bg.addColorStop(1, 'rgba(150,130,255,0)');
      c.fillStyle = bg;
      c.fillRect(this.cx - R * 0.6, 0, R * 1.2, h);
      c.globalCompositeOperation = 'source-over';
    } else {
      // 잔해 — 무너진 동굴 벽
      c.globalAlpha = 0.85;
      c.fillStyle = 'rgba(10,12,16,0.95)';
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        c.beginPath();
        c.moveTo(side < 0 ? 0 : w, 0);
        for (let j = 0; j <= 6; j++) {
          const yy = (j / 6) * h;
          const xx = (side < 0 ? 0 : w) + side * -(40 + Math.sin(j * 2.1 + 3) * 30 + R * 0.18);
          c.lineTo(xx, yy);
        }
        c.lineTo(side < 0 ? 0 : w, h);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = 1;
      // 바닥에 쌓인 자갈 그림자 (선형 — 원 경계가 보이지 않게)
      const g = c.createLinearGradient(0, this.cy, 0, h);
      g.addColorStop(0, 'rgba(0,0,0,0.42)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, this.cy, w, h - this.cy);
    }
    c.restore();
  }

  drawPlatform(game, tier) {
    const c = this.c;
    const R = this.baseR;
    const y = this.cy + R * 0.92;
    c.save();
    c.translate(this.cx, y);
    // 접지 그림자
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.7);
    g.addColorStop(0, 'rgba(0,0,0,0.7)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, R * 1.7, R * 0.46, 0, 0, TAU);
    c.fill();
    // 바닥 반사광 풀
    const g2 = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.15);
    g2.addColorStop(0, tier.ambient || 'rgba(140,170,210,0.12)');
    g2.addColorStop(0.6, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.8;
    c.fillStyle = g2;
    c.beginPath();
    c.ellipse(0, 0, R * 1.15, R * 0.32, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
    // 눈금
    c.strokeStyle = 'rgba(255,255,255,0.05)';
    c.lineWidth = 1;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      const r0 = R * 1.05, r1 = R * (i % 8 === 0 ? 1.14 : 1.09);
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.3);
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.3);
      c.stroke();
    }
    // 벽 보스의 '결계' — 바닥에 박힌 고리. 몸통이 그려지며 앞쪽을 가려 원근이 산다.
    const wt = game.target;
    if (wt && wt.wall) {
      const segs = 8;
      const gone = Math.max(0, Math.min(segs, wt.stage | 0));
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < segs; i++) {
        if (i < gone) continue;
        const a0 = (i / segs) * TAU + this.t * 0.05;
        const a1 = a0 + (TAU / segs) * 0.58;
        const ph = (wt.phase || 0) * 0.14;
        c.strokeStyle = `rgba(255,${112 + (i % 3) * 26},74,${0.3 + ph})`;
        c.lineWidth = 6 + ph * 6;
        c.beginPath();
        c.ellipse(0, 0, R * 1.32, R * 0.34, 0, a0, a1);
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  }

  drawTarget(game, tier) {
    const c = this.c;
    const t = game.target;
    const off = this.bodyOffset(game);
    const effR = this.baseR * off.scale;
    const yaw = Math.sin(this.t * 0.24 + this.yawPhase) * 0.42 + (t.rot * 0.06);
    const pitch = -0.1 + Math.sin(this.t * 0.31) * 0.04;
    const cx = this.cx + off.x;
    const cy = this.cy + off.y;
    const R = this.baseR;
    const floorY = this.cy + this.shape.ry * 0.92;
    // 타이틀 — 로고를 가리지 않게 보스를 줄여 아래쪽에 세우고, 어둡게 가라앉힌다
    const title = game.mode === 'title';
    c.save();
    if (title) {
      c.translate(cx, cy + R * 0.5);
      c.scale(0.66, 0.66);
      c.translate(-cx, -cy);
    }

    const frac = clamp(t.hp / t.maxHp, 0, 1);
    // 뒤 후광 — 체력이 줄수록 기운이 빠지고, 대신 틈에서 새는 빛이 강해진다
    const glowK = 0.55 + frac * 0.45;
    const glow = c.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.85);
    glow.addColorStop(0, tier.ambient || 'rgba(160,190,230,0.12)');
    glow.addColorStop(0.55, 'rgba(0,0,0,0)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = glowK;
    c.fillStyle = glow;
    // 원형 대신 사각 채움 — 어두운 화면에서 그라디언트 끝 원이 띠로 보이지 않게
    c.fillRect(cx - R * 1.85, cy - R * 1.85, R * 3.7, R * 3.7);
    c.globalAlpha = 1;

    // 바닥 반사 — 같은 메시를 뒤집어 비춘다 (성능이 떨어지면 생략)
    if (this.quality > 0.62) {
    c.save();
    c.beginPath();
    c.rect(0, floorY, this.w, this.h - floorY);
    c.clip();
    c.translate(0, floorY);
    c.scale(1, -0.52);
    c.translate(0, -floorY);
    drawMesh(c, this.mesh, {
      cx, cy, rx: this.shape.rx * off.scale, ry: this.shape.ry * off.scale,
      yaw, pitch, tier, alpha: 0.2, dim: 0.7, flash: 0,
    });
    c.restore();
    }
    // 반사 위를 덮으며 사라지는 안개 — 사각 경계가 보이지 않게 타원으로 퍼진다
    c.save();
    c.translate(cx, floorY + R * 0.12);
    c.scale(1, 0.42);
    const fade = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 3.2);
    fade.addColorStop(0, 'rgba(4,5,8,0.88)');
    fade.addColorStop(0.55, 'rgba(4,5,8,0.6)');
    fade.addColorStop(1, 'rgba(4,5,8,0)');
    c.fillStyle = fade;
    // 거대한 원 대신 사각 채움 — 그라디언트가 0으로 떨어지므로 경계가 보이지 않는다
    c.fillRect(-R * 3.2, -R * 3.2, R * 6.4, R * 6.4);
    c.restore();

    // 본체 — 방금 일섬으로 갈라졌다면 두 동강으로 나눠 그린다
    const split = this.splits.length ? this.splits[this.splits.length - 1] : null;
    if (split) {
      this.drawSlicedBody(c, {
        cx, cy, yaw, pitch, tier, off, split,
        holes: this.holes, alpha: 1,
      });
    } else {
      drawMesh(c, this.mesh, {
        cx, cy, rx: this.shape.rx * off.scale, ry: this.shape.ry * off.scale,
        yaw, pitch, tier, alpha: title ? 0.88 : 1, flash: off.flash, holes: this.holes,
        buildClip: true, exposure: game.mode === 'title' ? 1.15 : 1,
        dim: title ? 0.28 : 0, rim: game.mode === 'title' ? 1.2 : (tier.shape === 'monolith' ? 0.5 : 0.85),
        edgeA: tier.shape === 'vault' ? 0.3 : 0.13,
        edgeW: tier.shape === 'vault' ? 1.1 : 0.8,
      });
    }
    if (!title) this.drawTierDeco(c, game, tier, cx, cy, effR, t);

    // 표면 하이라이트 — 회전에 따라 스페큘러가 미끄러진다 (고정된 얼룩이 아니라 광택으로 보이게)
    c.save();
    c.globalCompositeOperation = 'lighter';
    clipToMesh(c, this.mesh);
    const spx = cx + Math.cos(yaw * 1.4 + 0.7) * this.shape.rx * 0.42;
    const spy = cy - this.shape.ry * 0.46 + Math.sin(this.t * 0.5) * this.shape.ry * 0.05;
    const sg = c.createRadialGradient(spx, spy, 0, spx, spy, this.shape.rx * 0.8);
    const specK = tier.shape === 'monolith' ? 0.55 : 1;
    sg.addColorStop(0, `rgba(255,250,240,${(0.13 + Math.sin(this.t * 1.7) * 0.03) * specK})`);
    sg.addColorStop(0.5, 'rgba(255,245,230,0.04)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.beginPath();
    c.ellipse(spx, spy, this.shape.rx * 0.58, this.shape.ry * 0.4, -0.3 + yaw * 0.4, 0, TAU);
    c.fill();
    c.restore();

    // 파괴 임계 — 틈에서 새는 빛
    if (frac < 0.55) {
      const leak = (0.55 - frac) / 0.55;
      c.save();
      c.globalCompositeOperation = 'lighter';
      clipToMesh(c, this.mesh);
      const lk = c.createRadialGradient(cx, cy, 0, cx, cy, this.shape.rx * 1.1);
      lk.addColorStop(0, `rgba(255,150,70,${leak * 0.16})`);
      lk.addColorStop(0.6, `rgba(255,90,40,${leak * 0.1})`);
      lk.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = lk;
      c.fillRect(cx - this.shape.rx * 1.1, cy - this.shape.ry * 1.1, this.shape.rx * 2.2, this.shape.ry * 2.2);
      c.restore();
    }
    c.restore();
  }

  // 갈라진 몸통 — 베인 선을 기준으로 양쪽 반쪽을 반대 방향으로 밀어 그린다
  drawSlicedBody(c, o) {
    const { split, tier } = o;
    const k = clamp(split.life / split.max, 0, 1);
    const open = Math.sin(Math.min(1, (1 - k) * 3.2) * Math.PI) * split.gap;
    const dx = o.cx - split.x1, dy = o.cy - split.y1;
    const along = dx * (split.x2 - split.x1) + dy * (split.y2 - split.y1);
    const sideOfCenter = along >= 0 ? 1 : -1;
    const far = 4000;
    for (const sgn of [1, -1]) {
      c.save();
      c.beginPath();
      // 절단선을 지나는 반평면
      const ax = split.x1 - (split.x2 - split.x1) * 4 - split.nx * far * sgn;
      const ay = split.y1 - (split.y2 - split.y1) * 4 - split.ny * far * sgn;
      const bx = split.x2 + (split.x2 - split.x1) * 4 - split.nx * far * sgn;
      const by = split.y2 + (split.y2 - split.y1) * 4 - split.ny * far * sgn;
      const cx2 = split.x2 + (split.x2 - split.x1) * 4 + split.nx * far * sgn;
      const cy2 = split.y2 + (split.y2 - split.y1) * 4 + split.ny * far * sgn;
      const dx2 = split.x1 - (split.x2 - split.x1) * 4 + split.nx * far * sgn;
      const dy2 = split.y1 - (split.y2 - split.y1) * 4 + split.ny * far * sgn;
      c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx2, cy2); c.lineTo(dx2, dy2);
      c.closePath();
      c.clip();
      const push = open * sgn * sideOfCenter;
      drawMesh(c, this.mesh, {
        cx: o.cx + split.nx * push, cy: o.cy + split.ny * push,
        rx: this.shape.rx * o.off.scale, ry: this.shape.ry * o.off.scale,
        yaw: o.yaw, pitch: o.pitch, tier, alpha: 1, flash: o.off.flash, holes: o.holes,
      });
      c.restore();
    }
    // 벌어진 틈 — 절단면의 속살(밝은 재질)이 드러난다
    const gap = open;
    const slen = Math.hypot(split.x2 - split.x1, split.y2 - split.y1) || 1;
    const ux = (split.x2 - split.x1) / slen, uy = (split.y2 - split.y1) / slen;
    if (gap > 0.6) {
      c.save();
      c.beginPath();
      c.moveTo(split.x1 - ux * slen * 0.12 + split.nx * gap, split.y1 - uy * slen * 0.12 + split.ny * gap);
      c.lineTo(split.x2 + ux * slen * 0.12 + split.nx * gap, split.y2 + uy * slen * 0.12 + split.ny * gap);
      c.lineTo(split.x2 + ux * slen * 0.12 - split.nx * gap, split.y2 + uy * slen * 0.12 - split.ny * gap);
      c.lineTo(split.x1 - ux * slen * 0.12 - split.nx * gap, split.y1 - uy * slen * 0.12 - split.ny * gap);
      c.closePath();
      const cg = c.createLinearGradient(split.x1, split.y1, split.x2, split.y2);
      cg.addColorStop(0, `rgba(255,236,205,${0.35 * k})`);
      cg.addColorStop(0.45, `rgba(255,178,96,${0.85 * k})`);
      cg.addColorStop(1, `rgba(255,120,50,${0.35 * k})`);
      c.fillStyle = cg;
      c.fill();
      // 절단면의 두께 — 안쪽 모서리
      c.strokeStyle = `rgba(30,14,8,${0.5 * k})`;
      c.lineWidth = 1.4;
      c.stroke();
      c.restore();
    }
    // 벌어진 틈에서 새는 빛
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.55 * k;
    c.strokeStyle = 'rgba(255,214,150,0.9)';
    c.lineWidth = 2 + open * 0.12;
    c.beginPath();
    c.moveTo(split.x1, split.y1);
    c.lineTo(split.x2, split.y2);
    c.stroke();
    c.restore();
  }

  // 등급별 표면 디테일 — 같은 실루엣이라도 재질과 장치가 다르게 읽히게
  drawTierDeco(c, game, tier, cx, cy, R, t) {
    const st = t ? t.stage : 0;
    const frac = t ? clamp(t.hp / t.maxHp, 0, 1) : 1;
    const kind = tier.shape;
    if (kind === 'vault') {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const dw = R * 0.3;
      const glow = 0.42 + Math.sin(this.t * 1.6) * 0.1 + (1 - frac) * 0.28;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, dw * 1.3);
      g.addColorStop(0, `rgba(255,206,120,${0.22 * glow})`);
      g.addColorStop(0.55, `rgba(255,140,50,${0.08 * glow})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(cx - dw * 1.3, cy - dw * 1.3, dw * 2.6, dw * 2.6);
      c.strokeStyle = `rgba(255,220,160,${0.32 + glow * 0.25})`;
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(cx, cy, dw * 0.86, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,190,110,0.26)';
      c.lineWidth = 1.1;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + this.t * 0.06;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * dw * 0.9, cy + Math.sin(a) * dw * 0.9);
        c.lineTo(cx + Math.cos(a) * dw * 1.02, cy + Math.sin(a) * dw * 1.02);
        c.stroke();
      }
      c.restore();
    } else if (kind === 'sphere') {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const rr = R * 1.06;
      c.strokeStyle = 'rgba(120,235,255,0.55)';
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(cx, cy, rr, rr * 0.26, 0, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(150,140,255,0.4)';
      c.lineWidth = 2;
      c.beginPath(); c.ellipse(cx, cy, rr * 0.99, rr * 0.46, 0.6, 0, TAU); c.stroke();
      const pulse = 0.5 + Math.sin(this.t * 3.4) * 0.2 + (1 - frac) * 0.3;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.66);
      g.addColorStop(0, `rgba(210,250,255,${0.26 * pulse})`);
      g.addColorStop(0.6, `rgba(90,200,255,${0.09 * pulse})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, R * 0.66, 0, TAU); c.fill();
      c.restore();
    } else if (kind === 'crystal') {
      c.save();
      // 표면 균열이 몸통 밖으로 나가지 않게 실루엣으로 자른다
      if (!clipToMesh(c, this.mesh)) {
        c.beginPath();
        c.ellipse(cx, cy, this.shape.rx * 0.99, this.shape.ry * 0.99, 0, 0, TAU);
        c.clip();
      }
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(255,120,50,${0.22 + (1 - frac) * 0.34})`;
      c.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * TAU + 0.6 + Math.sin(this.t * 0.4 + i) * 0.1;
        c.beginPath();
        c.moveTo(cx + Math.cos(a0) * R * 0.16, cy + R * 0.94);
        for (let k = 1; k <= 4; k++) {
          const px = cx + Math.cos(a0 + k * 0.42) * R * (0.18 + k * 0.14);
          const py = cy + R * (0.94 - k * 0.22);
          c.lineTo(px, py);
        }
        c.stroke();
      }
      c.restore();
    } else if (kind === 'monolith') {
      c.save();
      if (!clipToMesh(c, this.mesh)) {
        c.beginPath();
        c.ellipse(cx, cy, this.shape.rx * 0.99, this.shape.ry * 0.99, 0, 0, TAU);
        c.clip();
      }
      c.globalCompositeOperation = 'lighter';
      // 중앙의 룬 홈 — 밋밋한 판이 아니라 '새긴 비석'으로 읽힌다
      const top = cy - this.shape.ry * 0.9, bot = cy + this.shape.ry * 0.86;
      const wig = Math.sin(this.t * 0.5) * 3;
      c.strokeStyle = `rgba(196,176,255,${0.34 + Math.sin(this.t * 1.2) * 0.08})`;
      c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(cx + wig * 0.3, top); c.lineTo(cx - wig * 0.3, bot); c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(232,224,255,0.3)';
      // 새긴 룬 — 자(ruler)처럼 규칙적이지 않게 폭과 간격을 흔든다
      const RY = [0.12, 0.24, 0.34, 0.46, 0.58, 0.7, 0.82];
      const RW = [0.34, 0.2, 0.42, 0.26, 0.38, 0.22, 0.3];
      const RO = [-0.1, 0.08, -0.04, 0.12, -0.08, 0.04, -0.02];
      for (let i = 0; i < RY.length; i++) {
        const y = top + (bot - top) * RY[i];
        const w = this.shape.rx * RW[i];
        const ox = this.shape.rx * RO[i];
        c.beginPath(); c.moveTo(cx - w + ox, y); c.lineTo(cx + w + ox, y); c.stroke();
      }
      c.restore();
      // 발치의 고리 — 비석이 바닥에 박혀 있음을 알린다
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(180,160,255,${0.2 + Math.sin(this.t * 1.2) * 0.06})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(cx, cy + this.shape.ry * 0.86, this.shape.rx * 1.26, this.shape.ry * 0.18, 0, 0, TAU);
      c.stroke();
      c.restore();
    }

    // 보스 주위를 도는 잔해 — 타이틀에서는 숨긴다
    if (false && this.debris.length && game.mode !== 'title') {
      const R2 = this.baseR;
      for (const d of this.debris) {
        const a = d.a + this.t * d.sp;
        const x = cx + Math.cos(a) * R2 * d.r;
        const y = cy + Math.sin(a) * R2 * d.r * 0.42 + d.y * R2 * 0.5;
        const s = R2 * d.s * (0.7 + Math.sin(this.t * 1.6 + d.ph) * 0.3);
        if (!Number.isFinite(s) || s <= 0.5 || s > 60) continue;
        c.save();
        c.globalAlpha = 0.8;
        c.translate(x, y);
        c.rotate(a + d.tilt);
        c.fillStyle = 'rgba(30,36,46,0.92)';
        c.fillRect(-s * 0.8, -s * 0.55, s * 1.6, s * 1.1);
        c.strokeStyle = tier.accent;
        c.globalAlpha = 0.35;
        c.lineWidth = 1;
        c.strokeRect(-s * 0.8, -s * 0.55, s * 1.6, s * 1.1);
        c.restore();
      }
    }
  }

  // 파괴된 뒤 — 빈 자리에 남는 잔광
  drawGhost(game, tier) {
    const c = this.c;
    const a = 1 - clamp(this.t - (game.time - 0.35), 0, 1);
    if (a <= 0) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.25 * (game.target ? clamp(game.target.spawnT, 0, 1) : 0);
    const g = c.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, this.baseR * 1.4);
    g.addColorStop(0, tier.accent);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(this.cx, this.cy, this.baseR * 1.4, 0, TAU);
    c.fill();
    c.restore();
  }

  drawCracks(game) {
    if (!this.cracks.length) return;
    const c = this.c;
    const off = this.bodyOffset(game);
    const cx = this.cx + off.x;
    const cy = this.cy + off.y;
    const rx = this.shape.rx * off.scale;
    const ry = this.shape.ry * off.scale;
    c.save();
    // 균열은 보스 표면 위에만 붙는다 — 실루엣 밖으로 삐져나오지 않게 자른다
    clipToMesh(c, this.mesh);
    for (const cr of this.cracks) {
      const heat = cr.heat;
      const grow = Math.min(1, cr.t * 6);
      // 녹아 내린 상처 자리 — 식어 가며 검게 남는다
      if (heat > 0.03 && this.quality > 0.7) {
        c.globalCompositeOperation = 'lighter';
        const hr = (cr.heavy ? 22 : 14) * (0.6 + heat * 0.9);
        const g = c.createRadialGradient(cx + cr.u * rx, cy + cr.v * ry, 0, cx + cr.u * rx, cy + cr.v * ry, hr);
        g.addColorStop(0, `rgba(255,250,232,${0.58 * heat})`);
        g.addColorStop(0.25, `rgba(255,168,70,${0.44 * heat})`);
        g.addColorStop(0.7, `rgba(200,60,20,${0.18 * heat})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx + cr.u * rx, cy + cr.v * ry, hr, 0, TAU);
        c.fill();
        c.globalCompositeOperation = 'source-over';
      }
      for (const br of cr.branches) {
        const n = Math.max(1, Math.min(br.length, Math.floor(br.length * grow)));
        const path = () => {
          c.beginPath();
          c.moveTo(cx + br[0][0] * rx, cy + br[0][1] * ry);
          for (let i = 1; i < n; i++) c.lineTo(cx + br[i][0] * rx, cy + br[i][1] * ry);
        };
        // 벌어진 틈 (검정)
        path();
        c.strokeStyle = `rgba(4,4,7,${0.55 + heat * 0.4})`;
        c.lineWidth = (cr.heavy ? 8 : 5.2) * (0.7 + heat * 0.8);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke();
        // 틈 안쪽의 열
        c.globalCompositeOperation = 'lighter';
        path();
        c.strokeStyle = `rgba(255,110,35,${0.2 + heat * 0.42})`;
        c.lineWidth = (cr.heavy ? 13 : 8) * (0.55 + heat * 0.8);
        c.stroke();
        path();
        c.strokeStyle = `rgba(255,238,200,${0.25 + heat * 0.65})`;
        c.lineWidth = Math.max(0.9, (cr.heavy ? 2.6 : 1.7) * heat);
        c.stroke();
        c.globalCompositeOperation = 'source-over';
      }
    }
    c.restore();
  }

  drawSeams() {
    if (!this.seams.length) return;
    const c = this.c;
    c.save();
    for (const s of this.seams) {
      const a = clamp(s.life / s.max, 0, 1);
      c.globalCompositeOperation = 'lighter';
      c.beginPath();
      c.moveTo(s.x1, s.y1);
      c.lineTo(s.x2, s.y2);
      c.strokeStyle = `rgba(255,180,90,${0.25 * a})`;
      c.lineWidth = s.w * 6 * a + 2;
      c.stroke();
      c.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
      c.lineWidth = Math.max(0.8, s.w * a);
      c.stroke();
      // 갈라진 두 단면의 어긋남
      c.globalCompositeOperation = 'source-over';
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const off = (1 - a) * 10;
      c.strokeStyle = `rgba(0,0,0,${0.35 * a})`;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(s.x1 + nx * off, s.y1 + ny * off);
      c.lineTo(s.x2 + nx * off, s.y2 + ny * off);
      c.moveTo(s.x1 - nx * off, s.y1 - ny * off);
      c.lineTo(s.x2 - nx * off, s.y2 - ny * off);
      c.stroke();
    }
    c.restore();
  }

  drawIntegrity(game, tier) {
    const c = this.c;
    const R = this.baseR;
    const frac = clamp(game.hpFrac, 0, 1);
    // 보스 체력은 화면 위쪽 띠에 — 보스 아래는 연출과 안내가 쓸 자리로 비워 둔다
    const w = Math.min(this.w * 0.52, 820);
    const y = 132;
    c.save();
    c.translate(this.cx, y);
    // 바탕
    c.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(c, -w / 2, -5, w, 10, 5);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 1;
    roundRect(c, -w / 2, -5, w, 10, 5);
    c.stroke();
    // 남은 체력
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, tier.accent);
    g.addColorStop(1, tier.accent2);
    c.fillStyle = g;
    c.globalAlpha = 0.9;
    roundRect(c, -w / 2, -5, Math.max(3, w * frac), 10, 5);
    c.fill();
    c.globalAlpha = 1;
    // 위험 구간 표시
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.lineWidth = 1.4;
    for (let i = 1; i < 5; i++) {
      const x = -w / 2 + (w * i) / 5;
      c.beginPath(); c.moveTo(x, -5); c.lineTo(x, 5); c.stroke();
    }
    // 수치
    c.font = '800 17px "IBM Plex Sans KR", sans-serif';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(232,240,250,0.92)';
    c.fillText(`${Math.round(frac * 100)}%  ·  ${fmt(game.target.hp)}`, 0, -12);
    c.restore();
  }

  drawSeals(game, tier) {
    if (!game.seals || !game.seals.length) return;
    const c = this.c;
    c.save();
    // 인장도 표면 위에만 그린다
    clipToMesh(c, this.mesh);
    for (const s of game.seals) {
      if (s.hit || s.dead) continue;
      const p = game.sealWorld(s);
      const life = 1 - s.t / s.life;
      const pulse = 1 + Math.sin(this.t * 9 + s.id) * 0.12;
      const r = 24 * pulse;
      c.save();
      c.translate(p.x, p.y);
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.6);
      g.addColorStop(0, `rgba(255,240,200,${0.7 * life})`);
      g.addColorStop(0.35, `rgba(255,190,90,${0.4 * life})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, r * 2.6, 0, TAU); c.fill();
      c.strokeStyle = `rgba(255,246,220,${0.9 * life})`;
      c.lineWidth = 2.4;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + this.t * 1.2;
        c.moveTo(Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22);
        c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
      }
      c.stroke();
      // 남은 시간은 별의 밝기로만 알린다 (테두리 링은 그리지 않는다)
      c.restore();
    }
    c.restore();
  }

  drawHints(game) {
    if (game.mode !== 'run') return;
    if (game.round > 1 || game.hits > 3) return;
    const c = this.c;
    const R = this.baseR;
    const p = (this.t % 2.6) / 2.6;
    const x1 = this.cx - R * 1.3, x2 = this.cx + R * 1.3;
    const y1 = this.cy + R * 0.34, y2 = this.cy - R * 0.3;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.setLineDash([8, 12]);
    c.strokeStyle = `rgba(200,235,255,${0.22 * (1 - p)})`;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.setLineDash([]);
    const hx = lerp(x1, x2, p), hy = lerp(y1, y2, p);
    const gr = c.createRadialGradient(hx, hy, 0, hx, hy, 30);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.4, 'rgba(190,230,255,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(hx, hy, 30, 0, TAU); c.fill();
    c.font = '600 20px "IBM Plex Sans KR", sans-serif';
    c.fillStyle = 'rgba(220,238,255,0.8)';
    c.textAlign = 'center';
    c.fillText('보스를 가로질러 길게 긋는다', this.cx, this.cy + R * 0.72);
    c.restore();
  }

  drawOrbitals(game, tier) {
    if (!game.orbital || !game.orbital.length) return;
    const c = this.c;
    for (const o of game.orbital) {
      const hot = 0.7 + Math.sin(this.t * 6 + o.i) * 0.2;
      c.save();
      c.translate(o.x, o.y);
      c.rotate(o.angle + Math.PI / 2);
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        c.globalAlpha = 0.12 - k * 0.03;
        c.beginPath();
        c.ellipse(0, k * 12, 14, 5, 0, 0, TAU);
        c.fillStyle = tier.accent;
        c.fill();
      }
      c.globalAlpha = 1;
      c.beginPath();
      c.moveTo(0, -16); c.lineTo(7, 4); c.lineTo(0, 11); c.lineTo(-7, 4);
      c.closePath();
      c.fillStyle = `rgba(255,250,235,${0.85 * hot})`;
      c.fill();
      c.strokeStyle = tier.accent;
      c.lineWidth = 1.2;
      c.stroke();
      c.globalCompositeOperation = 'source-over';
      c.restore();
    }
  }

  drawBeam(game, tier) {
    const c = this.c;
    const p = game.pointer;
    const ox = this.cx + (p.x - this.cx) * 0.1, oy = this.h * 1.02;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const heat = clamp(game.heat / 2, 0, 1);
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      c.moveTo(ox, oy);
      const segs = 10;
      const dx = p.x - ox, dy = p.y - oy;
      const len = Math.hypot(dx, dy) || 1;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const jitter = (Math.random() - 0.5) * (pass ? 5 : 12);
        c.lineTo(lerp(ox, p.x, t) + (-dy / len) * jitter, lerp(oy, p.y, t) + (dx / len) * jitter);
      }
      c.strokeStyle = pass ? `rgba(255,255,245,${0.55 + heat * 0.35})` : `rgba(255,120,50,${0.15 + heat * 0.2})`;
      c.lineWidth = pass ? 2.4 + heat * 2.4 : 14 + heat * 12;
      c.stroke();
    }
    const rg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 60 + heat * 46);
    rg.addColorStop(0, `rgba(255,245,215,${0.75 + heat * 0.25})`);
    rg.addColorStop(0.4, 'rgba(255,140,60,0.35)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.beginPath(); c.arc(p.x, p.y, 60 + heat * 46, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.restore();

    if (Math.random() < 0.85) {
      this.addParticle({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 440, vy: -90 - Math.random() * 400, g: 950, life: 0.3 + Math.random() * 0.4, size: 1 + Math.random() * 2.6, type: 'spark', color: '#ffcf9a' });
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
      const w = s.w * (s.faint ? 0.5 : 1) * (0.4 + a * 0.6);
      const g = c.createLinearGradient(s.x1, s.y1, s.x2, s.y2);
      g.addColorStop(0, 'rgba(180,230,255,0)');
      g.addColorStop(0.5, `rgba(220,245,255,${0.3 * a})`);
      g.addColorStop(1, `rgba(255,255,255,${0.8 * a})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(s.x1 + nx * w, s.y1 + ny * w);
      c.lineTo(s.x2 + nx * w * 0.08, s.y2 + ny * w * 0.08);
      c.lineTo(s.x2 - nx * w * 0.08, s.y2 - ny * w * 0.08);
      c.lineTo(s.x1 - nx * w, s.y1 - ny * w);
      c.closePath();
      c.fill();
      if (!s.faint) {
        c.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
        c.lineWidth = Math.max(0.8, 3 * a);
        c.beginPath();
        c.moveTo(s.x1, s.y1);
        c.lineTo(s.x2, s.y2);
        c.stroke();
      }
    }
    c.restore();
  }

  drawParticles() {
    const c = this.c;
    c.save();
    for (const p of this.parts) {
      const a = clamp(p.life / Math.max(0.01, p.maxLife), 0, 1);
      c.globalAlpha = a;
      if (p.type === 'chunk') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        const s = p.size;
        c.beginPath();
        c.moveTo(0, -s);
        c.lineTo(s * 0.8, s * 0.15);
        c.lineTo(0, s);
        c.lineTo(-s * 0.7, s * 0.2);
        c.closePath();
        c.fillStyle = p.color || '#9aa6b4';
        c.fill();
        c.strokeStyle = p.edge || 'rgba(220,235,255,0.5)';
        c.lineWidth = 0.9;
        c.stroke();
        c.restore();
      } else if (p.type === 'spark') {
        c.strokeStyle = p.color;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.014, p.y - p.vy * 0.014);
        c.stroke();
      } else if (p.type === 'rune') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.strokeStyle = p.color;
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-p.size, -p.size); c.lineTo(p.size, 0); c.lineTo(-p.size, p.size);
        c.stroke();
        c.restore();
      } else if (p.type === 'smoke') {
        if (this.quality < 0.7) continue;
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(2, p.size));
        g.addColorStop(0, p.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.globalAlpha = a * 0.3;
        c.beginPath(); c.arc(p.x, p.y, Math.max(2, p.size), 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawChips() {
    if (!this.chips.length) return;
    const c = this.c;
    for (const p of this.chips) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.globalAlpha = Math.min(1, a * 1.6);
      c.beginPath();
      c.moveTo(p.poly[0][0], p.poly[0][1]);
      for (let i = 1; i < p.poly.length; i++) c.lineTo(p.poly[i][0], p.poly[i][1]);
      c.closePath();
      const g = c.createLinearGradient(-12, -12, 12, 12);
      g.addColorStop(0, p.edge);
      g.addColorStop(0.5, p.color);
      g.addColorStop(1, '#08090c');
      c.fillStyle = g;
      c.fill();
      if (p.hot > 0.02) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(1, a) * p.hot * 0.7;
        c.fillStyle = 'rgba(255,170,90,0.9)';
        c.fill();
        c.globalCompositeOperation = 'source-over';
      }
      c.strokeStyle = 'rgba(0,0,0,0.6)';
      c.lineWidth = 0.8;
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
  }

  drawRings() {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      // 끝에서 확 사라지게 — 큰 원이 흐릿한 선으로 남지 않게
      c.globalAlpha = a * a * 0.85;
      c.strokeStyle = r.miss ? `rgba(120,140,170,${a})`
        : r.seal ? `rgba(255,230,170,${a})`
          : r.blade ? `rgba(190,236,255,${a})`
            : r.hot ? `rgba(255,214,150,${a})` : `rgba(160,230,255,${a})`;
      c.lineWidth = Math.max(0.6, r.w * a);
      if (r.arc) {
        const spread = r.spread || 1;
        c.beginPath();
        c.arc(r.x, r.y, Math.max(1, r.r * 0.4), r.angle - spread, r.angle + spread);
        c.stroke();
      } else {
        c.beginPath();
        c.arc(r.x, r.y, Math.max(1, r.r), 0, TAU);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawLightning() {
    if (!this.lightning.length) return;
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const l of this.lightning) {
      const a = l.life / l.max;
      c.strokeStyle = `rgba(230,245,255,${a})`;
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(l.pts[0][0], l.pts[0][1]);
      for (let i = 1; i < l.pts.length; i++) c.lineTo(l.pts[i][0], l.pts[i][1]);
      c.stroke();
      c.strokeStyle = `rgba(255,220,140,${a * 0.6})`;
      c.lineWidth = 7;
      c.stroke();
    }
    c.restore();
  }

  drawPopups() {
    const c = this.c;
    c.save();
    c.textAlign = 'center';
    for (const p of this.popups) {
      const a = clamp(p.life / p.max, 0, 1);
      const punch = 1 + Math.max(0, (a - 0.82)) * 1.8;
      const size = (p.core ? 30 : p.crit ? 30 : p.big ? 26 : p.gold ? 18 : 21) * (p.scale || 1) * punch;
      c.globalAlpha = Math.min(1, a * 1.7);
      c.font = `900 ${size.toFixed(1)}px "IBM Plex Sans KR", "Cinzel", sans-serif`;
      const col = p.core ? '#c8b4ff' : p.gold ? '#ffd98a' : p.crit ? '#ffffff' : p.seal ? '#fff2cf' : '#ffe6bd';
      c.lineJoin = 'round';
      c.shadowColor = p.crit ? 'rgba(255,140,40,0.75)' : 'rgba(0,0,0,0.9)';
      c.shadowBlur = p.crit ? 16 : 0;
      c.lineWidth = Math.max(4, size * 0.26);
      c.strokeStyle = 'rgba(3,3,5,0.96)';
      c.strokeText(p.text, p.x, p.y);
      c.shadowBlur = 0;
      c.fillStyle = col;
      c.fillText(p.text, p.x, p.y);
      if (p.crit) {
        c.globalAlpha = Math.min(1, a) * 0.5;
        c.fillStyle = 'rgba(255,220,150,0.5)';
        c.fillText(p.text, p.x + 1, p.y + 1);
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawCursor(game, tier) {
    const c = this.c;
    const p = game.pointer || { x: 0, y: 0 };
    if (!p.x && !p.y) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (game.weapon === 'hammer') {
      // 내리치는 망치 — 조준 원 + 무게추
      c.strokeStyle = 'rgba(255,200,130,0.85)';
      c.lineWidth = 2;
      c.beginPath(); c.arc(p.x, p.y, 16, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,235,200,0.55)';
      c.lineWidth = 1;
      c.beginPath(); c.arc(p.x, p.y, 24, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,225,180,0.8)';
      c.fillRect(p.x - 5, p.y - 5, 10, 10);
    } else if (game.weapon === 'drill') {
      // 열선 — 열이 오를수록 조여드는 조준선
      const heat = clamp(game.heat / 2, 0, 1);
      c.strokeStyle = `rgba(255,${150 - heat * 60},90,0.95)`;
      c.lineWidth = 2;
      c.beginPath(); c.arc(p.x, p.y, 6 + (1 - heat) * 10, 0, TAU); c.stroke();
      c.strokeStyle = `rgba(255,240,200,${0.5 + heat * 0.4})`;
      c.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + this.t * 2;
        c.beginPath();
        c.moveTo(p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14);
        c.lineTo(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22);
        c.stroke();
      }
    } else {
      // 참격 — 칼끝 방향을 가리키는 얇은 십자와 작은 궤적
      c.strokeStyle = 'rgba(205,240,255,0.9)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(p.x - 13, p.y); c.lineTo(p.x + 13, p.y);
      c.moveTo(p.x, p.y - 13); c.lineTo(p.x, p.y + 13);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath(); c.arc(p.x, p.y, 2.4, 0, TAU); c.fill();
      if (game.stroke && game.stroke.len > 20) {
        c.strokeStyle = 'rgba(160,225,255,0.35)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(game.stroke.x1, game.stroke.y1);
        c.lineTo(game.stroke.x2, game.stroke.y2);
        c.stroke();
      }
    }
    c.restore();
  }

  // 콤보 — 화면을 어지럽히지 않게 보스 왼쪽에 작게, 5연격부터
  drawCombo(game) {
    if (game.combo < 5) return;
    const c = this.c;
    const x = this.cx - this.baseR * 1.62;
    const y = this.cy - this.baseR * 0.5;
    const pop = clamp(this.comboPop, 0, 1);
    c.save();
    c.textAlign = 'center';
    c.globalAlpha = 0.55 + pop * 0.45;
    c.font = `900 ${(30 + pop * 10).toFixed(1)}px "IBM Plex Sans KR", sans-serif`;
    c.fillStyle = '#ffd98a';
    c.fillText(`${game.combo}`, x, y);
    c.font = '700 14px "IBM Plex Sans KR", sans-serif';
    c.fillStyle = 'rgba(255,217,138,0.7)';
    c.fillText('연격', x, y + 20);
    c.restore();
  }

  drawFeverTint(game, tier) {
    const c = this.c;
    const w = this.w, h = this.h;
    const pulse = 0.55 + Math.sin(this.t * 12) * 0.15;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72);
    g.addColorStop(0, 'rgba(255,190,90,0)');
    g.addColorStop(0.65, `rgba(255,120,40,${0.12 * pulse})`);
    g.addColorStop(1, `rgba(255,60,20,${0.26 * pulse})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  drawVignette() {
    const c = this.c;
    const w = this.w, h = this.h;
    if (!this._vigGrad) {
      const g = c.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.45, Math.max(w, h) * 0.78);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.7)');
      this._vigGrad = g;
    }
    c.fillStyle = this._vigGrad;
    c.fillRect(0, 0, w, h);
  }
}
