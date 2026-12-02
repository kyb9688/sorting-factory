// MONOLITH BREAKER — 캔버스 렌더러
//
// 화면의 95%는 이 캔버스다. 티어마다 다른 거대한 하나, 실시간 균열,
// 장갑 탈락, 약점 인장, 피버 색변화, 최후의 산산조각을 그린다.

import { TIERS, tierForRound, clamp, lerp, mulberry32, fmt } from './config.js?v=20261202steam1b';

const TAU = Math.PI * 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const s = 1.4;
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
    this.marks = [];
    this.plates = [];
    this.chains = [];
    this.flash = 0;
    this.shake = 0;
    this.beamOn = false;
    this.dust = [];
    this.stars = [];
    this.deco = null;
    this.preparedKey = '';
    this.cam = { x: 0, y: 0 };
    this.sealFx = [];
    this.feverFx = 0;
    this.lightning = [];
    this.pointer = { x: 0, y: 0 };
    this.shards = [];
    this.absorb = 0;
  }

  setSize(w, h, dpr = 1) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    const r = mulberry32(9973);
    this.dust = [];
    for (let i = 0; i < 70; i++) {
      this.dust.push({ x: r() * w, y: r() * h, z: 0.2 + r() * 0.8, s: 0.6 + r() * 2, vx: (r() - 0.5) * 5, vy: -2 - r() * 7, ph: r() * TAU });
    }
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: r() * w, y: r() * h, s: 0.4 + r() * 1.6, a: 0.15 + r() * 0.5, ph: r() * TAU });
    }
  }

  layout(game) {
    this.cx = game.cx;
    this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
  }

  // ────────────────────────────────────── 타겟 장식(시드 고정)
  prepare(game) {
    const t = game.target;
    if (!t) return;
    const key = `${t.seed}:${t.round}:${Math.round(this.baseR)}`;
    if (key === this.preparedKey) return;
    this.preparedKey = key;
    this.marks = []; this.parts = []; this.plates = []; this.slashes = [];
    this.rings = []; this.popups = []; this.sealFx = []; this.shards = [];
    const rng = mulberry32(t.seed);
    const R = this.baseR;
    const id = t.tier.id;

    if (id === 'rubble') {
      const n = 13;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - Math.PI / 2 + (rng() - 0.5) * 0.18;
        const rad = R * (0.8 + rng() * 0.34);
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad * 0.94]);
      }
      // 움푹 파인 모서리 3곳 — 볼록 다각형이 아니라 깨진 덩어리로 보이게
      for (const i of [2, 6, 10]) {
        pts[i] = [pts[i][0] * 0.66, pts[i][1] * 0.66];
      }
      // 윗면(깨진 단면) — 왼쪽 위 능선
      const top = [
        [pts[12][0] * 0.9, pts[12][1] * 0.9],
        [pts[0][0] * 0.62, pts[0][1] * 0.62],
        [pts[1][0] * 0.82, pts[1][1] * 0.82],
        [pts[2][0] * 0.5, pts[2][1] * 0.5],
      ];
      const stones = [];
      for (let i = 0; i < 6; i++) {
        const a = rng() * TAU, rr = Math.sqrt(rng()) * R * 0.5;
        const sides = 5 + Math.floor(rng() * 2);
        const shape = [];
        for (let k = 0; k < sides; k++) {
          const aa = (k / sides) * TAU + rng() * 0.3;
          const rr2 = 0.7 + rng() * 0.55;
          shape.push([Math.cos(aa) * rr2, Math.sin(aa) * rr2]);
        }
        stones.push({
          x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.86,
          w: R * (0.18 + rng() * 0.3), h: R * (0.14 + rng() * 0.24),
          rot: (rng() - 0.5) * 0.8, shape, tone: rng(),
        });
      }
      const speck = [];
      for (let i = 0; i < 120; i++) {
        const a = rng() * TAU, rr = Math.sqrt(rng()) * R * 0.95;
        speck.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.92, r: 0.6 + rng() * 2.6, a: 0.03 + rng() * 0.12 });
      }
      const stains = [];
      for (let i = 0; i < 7; i++) {
        const a = rng() * TAU, rr = Math.sqrt(rng()) * R * 0.7;
        stains.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.9, r: R * (0.1 + rng() * 0.22) });
      }
      const cracks = [];
      for (let k = 0; k < 8; k++) {
        const seg = [];
        let a = rng() * TAU;
        let x = (rng() - 0.5) * R * 0.4, y = (rng() - 0.5) * R * 0.4;
        seg.push([x, y]);
        const steps = 6 + Math.floor(rng() * 5);
        for (let i = 0; i < steps; i++) {
          a += (rng() - 0.5) * 1.3;
          x += Math.cos(a) * R * (0.05 + rng() * 0.07);
          y += Math.sin(a) * R * (0.05 + rng() * 0.07);
          seg.push([x, y]);
        }
        cracks.push({ seg, start: 0.1 + k * 0.09 + rng() * 0.06, tone: rng() });
      }
      const rebar = [];
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI * 0.85 + rng() * Math.PI * 0.55;
        rebar.push({ a, len: R * (0.16 + rng() * 0.3), bend: (rng() - 0.5) * 0.7, w: 2 + rng() * 1.8 });
      }
      const chips = [];
      for (let i = 0; i < 9; i++) {
        const a = rng() * TAU;
        chips.push({ a, w: 0.06 + rng() * 0.13, d: 0.08 + rng() * 0.2 });
      }
      const debris = [];
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.1 + rng() * 0.8);
        debris.push({ x: Math.cos(a) * R * (0.85 + rng() * 0.4), y: R * 0.72 + rng() * R * 0.12, r: R * (0.04 + rng() * 0.09) });
      }
      this.deco = { id, pts, top, stones, speck, stains, cracks, rebar, chips, debris };
    } else if (id === 'vault') {
      const w = R * 2.42, h = R * 2.0;
      const rivets = [];
      for (let i = 0; i < 22; i++) rivets.push({ x: (rng() - 0.5) * w * 0.88, y: (rng() - 0.5) * h * 0.88, s: R * 0.02 });
      const cracks = [];
      for (let k = 0; k < 8; k++) {
        const seg = [];
        let a = rng() * TAU;
        let x = Math.cos(a) * w * 0.46, y = Math.sin(a) * h * 0.44;
        seg.push([x, y]);
        const steps = 5 + Math.floor(rng() * 5);
        for (let i = 0; i < steps; i++) {
          a += (rng() - 0.5) * 1.2;
          x -= Math.cos(a + Math.PI) * (10 + rng() * 26);
          y -= Math.sin(a + Math.PI) * (10 + rng() * 26);
          seg.push([x, y]);
        }
        cracks.push({ seg, start: 0.12 + k * 0.09 + rng() * 0.07 });
      }
      const gears = [];
      for (let i = 0; i < 3; i++) gears.push({ x: (rng() - 0.5) * w * 0.6, y: (rng() - 0.5) * h * 0.5, r: R * (0.1 + rng() * 0.12), sp: (rng() > 0.5 ? 1 : -1) * (0.2 + rng() * 0.4) });
      this.deco = { id, w, h, rivets, cracks, gears, dial: rng() * TAU };
    } else if (id === 'fusor') {
      const plates = [];
      for (let i = 0; i < 4; i++) plates.push({ a0: (i / 4) * TAU + 0.12, span: (TAU / 4) * 0.74, gone: false });
      const melts = [];
      for (let i = 0; i < 10; i++) melts.push({ a: rng() * TAU, len: 0.5 + rng() * 1.8, start: 0.12 + rng() * 0.55, w: 1 + rng() * 2.2 });
      const rings = [];
      for (let i = 0; i < 3; i++) rings.push({ r: R * (1.12 + i * 0.14), tilt: -0.5 + i * 0.4, speed: 0.5 - i * 0.1, ph: rng() * TAU });
      const hex = [];
      for (let i = 0; i < 10; i++) hex.push({ a: (i / 10) * TAU, r: R * 1.2, s: R * 0.05, ph: 0 });
      this.deco = { id, plates, melts, rings, hex };
    } else if (id === 'obsidian') {
      const w = R * 1.62, h = R * 2.34;
      const seams = [];
      for (let k = 0; k < 6; k++) {
        const seg = [];
        let a = -Math.PI * 0.5 + (k / 6) * TAU + (rng() - 0.5) * 0.3;
        let x = (rng() - 0.5) * w * 0.12, y = h * 0.06 + (rng() - 0.5) * h * 0.1;
        seg.push([x, y]);
        for (let i = 0; i < 5; i++) {
          a += (rng() - 0.5) * 0.7;
          x += Math.cos(a) * w * 0.12;
          y += Math.sin(a) * h * 0.1;
          seg.push([x, y]);
        }
        seams.push({ seg, start: 0.18 + k * 0.08 + rng() * 0.06, w: 1.4 + rng() * 1.4 });
      }
      const runes = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        runes.push({ x: Math.cos(a) * w * 0.26, y: h * 0.05 + Math.sin(a) * h * 0.2, s: R * (0.045 + rng() * 0.03), ph: rng() * TAU });
      }
      const facets = [];
      for (let i = 0; i < 5; i++) {
        facets.push({ x: (rng() - 0.5) * w * 0.7, y: (rng() - 0.5) * h * 0.7, w: w * (0.2 + rng() * 0.3), h: h * (0.1 + rng() * 0.2), rot: (rng() - 0.5) * 0.5, tone: rng() });
      }
      this.deco = { id, w, h, seams, runes, facets, chainA: -0.08, chainB: 0.1 };
    } else {
      const w = R * 1.24, h = R * 2.7;
      const runes = [];
      for (let i = 0; i < 14; i++) {
        runes.push({ x: (rng() - 0.5) * w * 0.7, y: (rng() - 0.5) * h * 0.86, s: R * (0.035 + rng() * 0.05), ph: rng() * TAU });
      }
      const shards = [];
      for (let i = 0; i < 22; i++) shards.push({ x: (rng() - 0.5) * w * 1.6, y: (rng() - 0.5) * h * 1.1, r: R * (0.02 + rng() * 0.05), rot: rng() * TAU, sp: (rng() - 0.5) * 0.6 });
      this.deco = { id, w, h, runes, shards };
    }
  }

  // ────────────────────────────────────── 이벤트 → 이펙트
  burst(events, game) {
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': if (ev.hit) this.addSlash(ev, game); else this.addWhiff(ev); break;
        case 'slam': this.addSlam(ev, game); break;
        case 'hit': this.addHit(ev, game); break;
        case 'stage': this.addStage(ev, game); break;
        case 'break': this.addBreak(ev, game); break;
        case 'seal': this.addSeal(ev); break;
        case 'sealHit': this.addSealHit(ev); break;
        case 'sealMiss': this.addSealMiss(ev); break;
        case 'fever': this.addFever(ev, game); break;
        case 'chain': this.addChain(game); break;
        case 'proc': this.addProc(ev); break;
        case 'beamOn': this.beamOn = true; break;
        case 'beamOff': this.beamOn = false; break;
        default: break;
      }
    }
  }

  addSlash(ev, game) {
    this.slashes.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, life: 0.22, max: 0.22, w: 2 + Math.min(9, Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1) / 26) });
    if (this.slashes.length > 16) this.slashes.shift();
    if (this.marks.length < 60 && Math.random() < 0.5) {
      const a = Math.atan2(ev.y2 - ev.y1, ev.x2 - ev.x1) + (Math.random() - 0.5) * 0.4;
      this.marks.push({ x: ev.x2, y: ev.y2, a, len: 16 + Math.random() * 30, cut: true, life: 999 });
    }
  }

  addWhiff(ev) {
    this.slashes.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, life: 0.14, max: 0.14, w: 1.4, faint: true });
  }

  addSlam(ev, game) {
    this.rings.push({ x: ev.x, y: ev.y, r: 8, max: 240, life: 0.5, maxLife: 0.5, w: 7, hot: true });
    this.shake = Math.min(1.5, this.shake + (ev.hit ? 0.9 : 0.3));
    if (ev.hit) {
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * TAU, sp = 120 + Math.random() * 420;
        this.addParticle({ type: 'spark', x: ev.x, y: ev.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 700, life: 0.35 + Math.random() * 0.3, size: 1 + Math.random() * 2, color: '#ffd28a' });
      }
      if (this.marks.length < 60) {
        for (let i = 0; i < 3; i++) {
          this.marks.push({ x: ev.x, y: ev.y, a: Math.random() * TAU, len: 26 + Math.random() * 40, crack: true, life: 999 });
        }
      }
    }
  }

  addHit(ev, game) {
    const t = game.target;
    if (!t) return;
    const tier = t.tier.id;
    const x = ev.x || this.cx;
    const y = ev.y || this.cy;
    if (ev.seal) {
      this.rings.push({ x, y, r: 6, max: 90, life: 0.32, maxLife: 0.32, w: 3, seal: true });
    }
    const n = ev.proc ? 3 : ev.weapon === 'hammer' ? 16 : ev.weapon === 'drill' ? 4 : ev.weapon === 'orbital' ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = 60 + Math.random() * (ev.weapon === 'hammer' ? 520 : 320);
      const p = { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 900, life: 0.35 + Math.random() * 0.45, size: 1.4 + Math.random() * 3.2, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12 };
      if (tier === 'rubble') { p.type = 'chunk'; p.color = Math.random() > 0.5 ? '#aab4c0' : '#dfe6ee'; }
      else if (tier === 'vault') { p.type = Math.random() > 0.5 ? 'coin' : 'spark'; p.color = '#ffc85c'; }
      else if (tier === 'fusor') { p.type = Math.random() > 0.45 ? 'ember' : 'spark'; p.color = Math.random() > 0.5 ? '#7fe6ff' : '#ffd9b0'; }
      else if (tier === 'obsidian') { p.type = Math.random() > 0.4 ? 'shard' : 'ember'; p.color = Math.random() > 0.5 ? '#ff9a55' : '#ffd0a0'; }
      else { p.type = 'shard'; p.color = '#ddd6ff'; }
      this.addParticle(p);
    }
    if ((ev.crit || ev.heavy || ev.seal) && this.popups.length < 26) {
      this.popups.push({ x: x + (Math.random() - 0.5) * 40, y: y - 26, text: fmt(ev.dmg), life: 0.75, max: 0.75, crit: !!ev.crit, seal: !!ev.seal });
    }
    this.flash = Math.min(0.45, this.flash + (ev.crit ? 0.14 : 0.04));
  }

  addProc(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 4, max: 130, life: 0.3, maxLife: 0.3, w: 4, seal: true });
  }

  addStage(ev, game) {
    const t = game.target;
    this.rings.push({ x: this.cx, y: this.cy, r: 20, max: this.baseR * 2.1, life: 0.7, maxLife: 0.7, w: 4, hot: true });
    this.shake = Math.min(1.7, this.shake + 0.8);
    this.flash = Math.min(0.6, this.flash + 0.2);
    const tier = t ? t.tier : tierForRound(game.round);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = 120 + Math.random() * 470;
      this.addParticle({
        type: tier.id === 'vault' ? 'coin' : tier.id === 'obsidian' ? 'shard' : 'chunk',
        x: this.cx + Math.cos(a) * this.baseR * 0.4, y: this.cy + Math.sin(a) * this.baseR * 0.4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 130, g: 840,
        life: 0.7 + Math.random() * 0.6, size: 2 + Math.random() * 4.5,
        rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14, color: tier.shard,
      });
    }
    // 장갑 탈락
    if (this.deco && this.deco.plates) {
      const alive = 4 - Math.min(4, ev.stage);
      this.deco.plates.forEach((p, i) => {
        if (i >= alive && !p.gone) {
          p.gone = true;
          this.plates.push({ a: p.a0, span: p.span, x: 0, y: 0, vx: (Math.random() - 0.5) * 260, vy: -90 - Math.random() * 140, rot: 0, vr: (Math.random() - 0.5) * 9, life: 1.5 });
        }
      });
    }
    if (this.deco && this.deco.chains && ev.stage >= 2) {
      this.chains.push({ life: 1.2, y: (Math.random() - 0.5) * this.baseR, side: Math.random() > 0.5 ? 1 : -1 });
    }
  }

  addBreak(ev, game) {
    const tier = ev.tier || tierForRound(game.round);
    this.flash = 1;
    this.shake = 2;
    this.absorb = 1;
    this.rings.push({ x: ev.x, y: ev.y, r: 30, max: this.baseR * 3.4, life: 0.95, maxLife: 0.95, w: 12, hot: true });
    this.rings.push({ x: ev.x, y: ev.y, r: 10, max: this.baseR * 1.9, life: 0.6, maxLife: 0.6, w: 3, seal: true });
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * TAU, sp = 100 + Math.random() * 900;
      const type = tier.id === 'vault' ? (Math.random() > 0.6 ? 'gear' : 'coin')
        : tier.id === 'fusor' ? (Math.random() > 0.5 ? 'ember' : 'chunk')
          : (Math.random() > 0.4 ? 'shard' : 'chunk');
      const p = {
        x: ev.x + Math.cos(a) * this.baseR * 0.3, y: ev.y + Math.sin(a) * this.baseR * 0.3,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, g: 620,
        life: 1.2 + Math.random() * 1.2, maxLife: 2.4, size: 2 + Math.random() * 7,
        type, color: tier.shard, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16,
        absorb: Math.random() < 0.75 ? 0.5 + Math.random() * 0.5 : 0,
      };
      this.addParticle(p);
    }
    for (let i = 0; i < 26; i++) {
      this.addParticle({
        x: ev.x + (Math.random() - 0.5) * this.baseR * 2, y: ev.y + this.baseR * 0.7 + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 300, vy: -20 - Math.random() * 80, g: -20,
        life: 0.9 + Math.random() * 0.8, size: 12 + Math.random() * 30, type: 'smoke', color: tier.ambient, maxLife: 1.7,
      });
    }
  }

  addSeal(ev) {
    this.sealFx.push({ t: 0, life: 0.5 });
  }

  addSealHit(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 4, max: 120, life: 0.45, maxLife: 0.45, w: 4, seal: true });
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * TAU, sp = 90 + Math.random() * 300;
      this.addParticle({ type: 'rune', x: ev.x, y: ev.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, g: 500, life: 0.5 + Math.random() * 0.4, size: 3 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, color: '#ffe7b0' });
    }
    this.flash = Math.min(0.5, this.flash + 0.12);
  }

  addSealMiss(ev) {
    this.rings.push({ x: ev.x, y: ev.y, r: 30, max: 6, life: 0.4, maxLife: 0.4, w: 2, miss: true });
  }

  addFever(ev, game) {
    if (ev.on) {
      this.feverFx = 1;
      this.flash = Math.min(0.8, this.flash + 0.4);
      this.shake = Math.min(1.6, this.shake + 0.7);
      const tier = game.target ? game.target.tier : tierForRound(game.round);
      this.rings.push({ x: this.cx, y: this.cy, r: 10, max: this.baseR * 4, life: 1.0, maxLife: 1.0, w: 14, seal: true });
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * TAU, sp = 200 + Math.random() * 600;
        this.addParticle({ type: 'spark', x: this.cx, y: this.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 200, life: 0.5 + Math.random() * 0.5, size: 1.5 + Math.random() * 2.5, color: tier.accent });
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
    if (this.parts.length > 560) this.parts.shift();
    if (p.maxLife == null) p.maxLife = p.life;
    this.parts.push(p);
  }

  // ────────────────────────────────────── 프레임
  draw(game, dt) {
    const c = this.c;
    this.t += dt;
    this.cx = game.cx; this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
    this.pointer = game.pointer || this.pointer;
    this.prepare(game);

    const tier = game.target ? game.target.tier : tierForRound(game.round);
    this.updateFx(dt, game);

    const shake = this.shake;
    this.shake = Math.max(0, this.shake - dt * 3.2);
    const sx = (Math.random() - 0.5) * shake * 15;
    const sy = (Math.random() - 0.5) * shake * 13;

    c.save();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.translate(sx, sy);

    this.drawBackground(game, tier);
    this.drawPlatform(game, tier);

    if (game.target && !game.target.broken) {
      this.drawTarget(game, tier);
      if (game.mode === 'run' || game.mode === 'break' || game.mode === 'forge') this.drawIntegrity(game, tier);
    }
    this.drawMarks(game, tier);
    this.drawSeals(game, tier);
    this.drawHints(game, tier);
    this.drawOrbitals(game, tier);
    if (game.weapon === 'drill' && game.holding && game.mode === 'run') this.drawBeam(game, tier);
    this.drawSlashes();
    this.drawParticles();
    this.drawPlates();
    this.drawRings();
    this.drawLightning();
    this.drawPopups();
    if (game.mode === 'run') this.drawCursor(game, tier);

    c.restore();

    if (this.feverFx > 0 || game.feverOn) this.drawFeverTint(game, tier);
    if (this.flash > 0.001) {
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.fillStyle = `rgba(255,238,208,${this.flash * 0.45})`;
      c.fillRect(0, 0, this.w, this.h);
      this.flash = Math.max(0, this.flash - dt * 2.4);
    }
    this.drawVignette();
  }

  updateFx(dt, game) {
    const arr = this.parts;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.life -= dt;
      if (p.life <= 0) { arr.splice(i, 1); continue; }
      if (p.absorb && game.mode === 'break') {
        // 파편이 마우스로 빨려 들어간다
        const dx = this.pointer.x - p.x, dy = this.pointer.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const pull = (1 - Math.min(1, p.life / p.maxLife)) * 2600 * p.absorb;
        p.vx += (dx / d) * pull * dt;
        p.vy += (dy / d) * pull * dt;
        if (d < 24) { p.life = Math.min(p.life, 0.05); }
      }
      p.vy += (p.g || 0) * dt;
      p.vx *= 1 - 1.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot != null) p.rot += (p.vr || 0) * dt;
      if (p.type === 'smoke') p.size += dt * 46;
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      r.r = lerp(r.r, r.max, 1 - Math.pow(0.002, dt));
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y -= dt * 50;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.plates.length - 1; i >= 0; i--) {
      const p = this.plates[i];
      p.life -= dt;
      p.vy += 560 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.life <= 0) this.plates.splice(i, 1);
    }
    for (let i = this.sealFx.length - 1; i >= 0; i--) {
      this.sealFx[i].t += dt;
      if (this.sealFx[i].t > this.sealFx[i].life) this.sealFx.splice(i, 1);
    }
    for (let i = this.lightning.length - 1; i >= 0; i--) {
      this.lightning[i].life -= dt;
      if (this.lightning[i].life <= 0) this.lightning.splice(i, 1);
    }
    for (let i = this.chains.length - 1; i >= 0; i--) {
      this.chains[i].life -= dt;
      if (this.chains[i].life <= 0) this.chains.splice(i, 1);
    }
  }

  drawBackground(game, tier) {
    const c = this.c;
    const w = this.w, h = this.h;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#090a0e');
    g.addColorStop(0.55, '#06070a');
    g.addColorStop(1, '#020304');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    const t = this.t;
    const pulse = 0.8 + Math.sin(t * 0.55) * 0.2;
    const rg = c.createRadialGradient(this.cx, this.cy + this.baseR * 0.1, 0, this.cx, this.cy, this.baseR * 3.2);
    rg.addColorStop(0, tier.ambient);
    rg.addColorStop(0.5, 'rgba(0,0,0,0)');
    c.globalAlpha = pulse;
    c.fillStyle = rg;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;

    // 심연 별
    if (tier.id === 'void') {
      c.save();
      for (const s of this.stars) {
        const tw = 0.4 + Math.sin(t * 1.1 + s.ph) * 0.6;
        c.globalAlpha = s.a * tw;
        c.fillStyle = '#e9e3ff';
        c.beginPath();
        c.arc(s.x, s.y, s.s, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    // 위에서 내리쬐는 빛
    c.save();
    c.globalCompositeOperation = 'lighter';
    const beam = c.createLinearGradient(0, -20, 0, this.cy + this.baseR);
    beam.addColorStop(0, tier.ambient);
    beam.addColorStop(0.6, tier.ambient);
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.42;
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(this.cx - this.baseR * 0.28, -30);
    c.lineTo(this.cx + this.baseR * 0.28, -30);
    c.lineTo(this.cx + this.baseR * 1.1, this.cy + this.baseR);
    c.lineTo(this.cx - this.baseR * 1.1, this.cy + this.baseR);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    c.restore();

    for (const d of this.dust) {
      d.x += (d.vx + Math.sin(t * 0.5 + d.ph) * 4) * 0.016;
      d.y += d.vy * 0.016;
      if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
      if (d.x < -10) d.x = w + 10; else if (d.x > w + 10) d.x = -10;
      c.globalAlpha = 0.04 + d.z * 0.13;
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
    const y = this.cy + R * 0.98;
    c.save();
    c.translate(this.cx, y);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.6);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, R * 1.6, R * 0.45, 0, 0, TAU);
    c.fill();
    const g2 = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.95);
    g2.addColorStop(0, tier.ambient);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.5;
    c.fillStyle = g2;
    c.beginPath();
    c.ellipse(0, 0, R * 0.95, R * 0.27, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.045)';
    c.lineWidth = 1;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      const r0 = R * 1.04, r1 = R * (i % 7 === 0 ? 1.13 : 1.08);
      c.beginPath();
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.3);
      c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.3);
      c.stroke();
    }
    c.restore();
  }

  targetOffset(game) {
    const t = game.target;
    const bob = Math.sin(this.t * 0.75) * this.baseR * 0.01;
    const rec = t ? t.recoil : 0;
    return {
      x: (Math.random() - 0.5) * rec * 9,
      y: bob + (Math.random() - 0.5) * rec * 7,
      scale: (t ? easeOutBack(clamp(t.spawnT, 0, 1)) : 1) * (0.94 + 0.06 * (game.hpFrac || 1)) + (t ? t.flash * 0.01 : 0),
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

    const glow = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.75);
    glow.addColorStop(0, tier.ambient);
    glow.addColorStop(0.6, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, R * 1.75, 0, TAU);
    c.fill();

    if (tier.id === 'rubble') this.drawRubble(t, frac, R, tier);
    else if (tier.id === 'vault') this.drawVault(t, frac, R, tier);
    else if (tier.id === 'fusor') this.drawFusor(t, frac, R, tier);
    else if (tier.id === 'obsidian') this.drawObsidian(t, frac, R, tier);
    else this.drawVoid(t, frac, R, tier);

    if (t.flash > 0.01) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = t.flash * 0.14;
      c.fillStyle = '#fff4d8';
      c.beginPath();
      c.arc(0, 0, R * 1.05, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  }

  // ── R1-10 잔해 (투박한 콘크리트 덩어리 · 철근)
  drawRubble(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const dmg = 1 - frac;
    const pts = d.pts;
    const n = pts.length;
    const path = () => {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.closePath();
    };

    // 바닥 잔해
    for (const db of d.debris) {
      c.save();
      c.translate(db.x, db.y);
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + db.x * 0.01;
        c.lineTo(Math.cos(a) * db.r, Math.sin(a) * db.r * 0.5);
      }
      c.closePath();
      c.fillStyle = '#10151a';
      c.fill();
      c.strokeStyle = 'rgba(150,176,200,0.16)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }

    // 뒤 그림자
    c.save();
    c.translate(8, 16);
    path();
    c.fillStyle = 'rgba(0,0,0,0.85)';
    c.fill();
    c.restore();

    // 본체 — 어두운 콘크리트
    path();
    const bd = c.createLinearGradient(-R * 0.4, -R * 0.7, R * 0.6, R * 0.85);
    bd.addColorStop(0, '#59636e');
    bd.addColorStop(0.35, '#3f4852');
    bd.addColorStop(0.7, '#232a31');
    bd.addColorStop(1, '#0d1116');
    c.fillStyle = bd;
    c.fill();

    c.save();
    path();
    c.clip();

    // 윗면 (깨진 슬래브)
    c.beginPath();
    c.moveTo(pts[12][0] * 0.98, pts[12][1] * 0.98);
    c.lineTo(pts[0][0] * 0.98, pts[0][1] * 0.98);
    c.lineTo(pts[1][0] * 0.94, pts[1][1] * 0.94);
    c.lineTo(pts[2][0] * 0.9, pts[2][1] * 0.9);
    c.lineTo(pts[3][0] * 0.5, pts[3][1] * 0.42);
    c.lineTo(pts[12][0] * 0.55, pts[12][1] * 0.5);
    c.closePath();
    const tg = c.createLinearGradient(0, -R * 0.9, 0, -R * 0.1);
    tg.addColorStop(0, '#7c8794');
    tg.addColorStop(0.55, '#5c6672');
    tg.addColorStop(1, '#3a434d');
    c.fillStyle = tg;
    c.fill();
    c.strokeStyle = 'rgba(8,11,15,0.8)';
    c.lineWidth = 2;
    c.stroke();
    // 윗면 균열
    c.beginPath();
    c.moveTo(-R * 0.5, -R * 0.62);
    c.lineTo(-R * 0.22, -R * 0.55);
    c.lineTo(0, -R * 0.68);
    c.lineTo(R * 0.24, -R * 0.58);
    c.strokeStyle = 'rgba(8,11,15,0.55)';
    c.lineWidth = 1.6;
    c.stroke();

    // 왼쪽 면 하이라이트
    c.beginPath();
    c.moveTo(pts[11][0], pts[11][1]);
    c.lineTo(pts[12][0], pts[12][1]);
    c.lineTo(pts[12][0] * 0.55, pts[12][1] * 0.5);
    c.lineTo(pts[11][0] * 0.5, pts[11][1] * 0.5);
    c.closePath();
    c.fillStyle = 'rgba(190,206,222,0.10)';
    c.fill();

    // 오른쪽 아래 그늘
    const shade = c.createLinearGradient(-R * 0.1, 0, R * 0.8, R * 0.9);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0.20)');
    shade.addColorStop(1, 'rgba(0,0,0,0.62)');
    c.fillStyle = shade;
    c.fillRect(-R * 1.4, -R * 1.4, R * 2.8, R * 2.8);

    // 콘크리트 반점
    for (const sp of d.speck) {
      c.globalAlpha = sp.a;
      c.fillStyle = sp.r > 2 ? '#e6edf5' : '#aab6c2';
      c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;

    // 균열
    for (const cr of d.cracks) {
      if (frac > cr.start) continue;
      const prog = clamp((cr.start - frac) / 0.55 + 0.16, 0, 1);
      const nn = Math.max(2, Math.floor(cr.seg.length * (0.45 + prog * 0.55)));
      c.beginPath();
      c.moveTo(cr.seg[0][0], cr.seg[0][1]);
      for (let i = 1; i < nn; i++) c.lineTo(cr.seg[i][0], cr.seg[i][1]);
      c.strokeStyle = `rgba(2,3,5,${0.6 + prog * 0.3})`;
      c.lineWidth = 2.6 + prog * 4;
      c.stroke();
      if (prog > 0.22) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.beginPath();
        c.moveTo(cr.seg[0][0], cr.seg[0][1]);
        for (let i = 1; i < nn; i++) c.lineTo(cr.seg[i][0], cr.seg[i][1]);
        c.strokeStyle = `rgba(255,150,58,${0.1 + prog * 0.2})`;
        c.lineWidth = 8;
        c.stroke();
        c.strokeStyle = `rgba(255,228,180,${0.22 + prog * 0.55})`;
        c.lineWidth = 1.1;
        c.stroke();
        c.restore();
      }
    }

    // 깨진 모서리
    for (const ch of d.chips) {
      if (frac > 0.78) continue;
      const a = ch.a;
      c.beginPath();
      c.moveTo(Math.cos(a) * R * 1.05, Math.sin(a) * R * 0.98);
      c.lineTo(Math.cos(a + ch.w) * R * (0.88 - ch.d), Math.sin(a + ch.w) * R * 0.84);
      c.lineTo(Math.cos(a - ch.w * 0.7) * R * (0.92 - ch.d * 0.7), Math.sin(a - ch.w * 0.7) * R * 0.88);
      c.closePath();
      c.fillStyle = 'rgba(2,3,5,0.92)';
      c.fill();
    }

    // 철근
    for (const rb of d.rebar) {
      c.save();
      c.rotate(rb.a);
      c.strokeStyle = 'rgba(58,40,26,1)';
      c.lineWidth = rb.w + 2.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(R * 0.5, 0);
      c.quadraticCurveTo(R * 0.5 + rb.len * 0.6, rb.bend * R * 0.4, R * 0.5 + rb.len, rb.bend * R * 0.8);
      c.stroke();
      c.strokeStyle = 'rgba(188,142,96,0.45)';
      c.lineWidth = Math.max(1, rb.w * 0.45);
      c.stroke();
      c.restore();
    }
    c.restore();

    // 실루엣 — 어두운 테두리 + 왼쪽 위 빛
    path();
    c.strokeStyle = 'rgba(2,3,5,0.9)';
    c.lineWidth = 3.4;
    c.stroke();
    c.save();
    c.beginPath();
    c.rect(-R * 1.4, -R * 1.4, R * 2.2, R * 2.0);
    c.clip();
    path();
    c.strokeStyle = 'rgba(220,234,248,0.55)';
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();
    path();
    c.strokeStyle = 'rgba(160,186,212,0.12)';
    c.lineWidth = 1.2;
    c.stroke();
  }

  // ── R11-20 증기 금고
  drawVault(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const w = d.w, h = d.h;
    const dmg = 1 - frac;
    c.save();
    c.rotate(Math.sin(this.t * 0.35) * 0.005);

    // 그림자
    c.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(c, -w / 2 + 10, -h / 2 + 18, w, h, R * 0.16);
    c.fill();

    roundRect(c, -w / 2, -h / 2, w, h, R * 0.16);
    const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#7a5624');
    g.addColorStop(0.25, '#4f3616');
    g.addColorStop(0.6, '#2c1e0c');
    g.addColorStop(1, '#150e05');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(255,196,110,0.45)';
    c.lineWidth = 2.6;
    c.stroke();

    roundRect(c, -w / 2 + R * 0.13, -h / 2 + R * 0.13, w - R * 0.26, h - R * 0.26, R * 0.1);
    c.strokeStyle = 'rgba(255,224,170,0.16)';
    c.lineWidth = 1.4;
    c.stroke();

    // 밴드
    for (const band of [-0.3, 0.32]) {
      const by = h * band;
      const bg = c.createLinearGradient(-w / 2, by, w / 2, by);
      bg.addColorStop(0, 'rgba(255,198,110,0.08)');
      bg.addColorStop(0.5, 'rgba(255,214,140,0.3)');
      bg.addColorStop(1, 'rgba(255,198,110,0.08)');
      c.fillStyle = bg;
      c.fillRect(-w / 2 + 4, by - h * 0.05, w - 8, h * 0.1);
      c.strokeStyle = 'rgba(255,226,174,0.3)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-w / 2 + 4, by - h * 0.05); c.lineTo(w / 2 - 4, by - h * 0.05);
      c.moveTo(-w / 2 + 4, by + h * 0.05); c.lineTo(w / 2 - 4, by + h * 0.05);
      c.stroke();
    }

    // 톱니바퀴
    for (const gr of d.gears) {
      c.save();
      c.translate(gr.x, gr.y);
      c.rotate(this.t * gr.sp);
      const teeth = 9;
      c.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * TAU;
        const rr = i % 2 ? gr.r * 1.28 : gr.r;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fillStyle = 'rgba(190,140,70,0.35)';
      c.fill();
      c.strokeStyle = 'rgba(255,214,150,0.45)';
      c.lineWidth = 1.2;
      c.stroke();
      c.fillStyle = 'rgba(10,7,3,0.9)';
      c.beginPath(); c.arc(0, 0, gr.r * 0.38, 0, TAU); c.fill();
      c.restore();
    }

    // 리벳
    for (const rv of d.rivets) {
      const rg = c.createRadialGradient(rv.x - rv.s * 0.4, rv.y - rv.s * 0.4, 0, rv.x, rv.y, rv.s * 1.7);
      rg.addColorStop(0, '#ffe8b4');
      rg.addColorStop(1, 'rgba(110,74,28,0.35)');
      c.fillStyle = rg;
      c.beginPath(); c.arc(rv.x, rv.y, rv.s, 0, TAU); c.fill();
    }

    // 다이얼
    const dr = R * 0.34;
    c.save();
    c.rotate(this.t * 0.16 + d.dial);
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(0, 0, dr * (1 - i * 0.16), 0, TAU);
      c.strokeStyle = i === 0 ? 'rgba(255,214,150,0.62)' : 'rgba(255,190,100,0.28)';
      c.lineWidth = i === 0 ? 2.6 : 1.6;
      c.stroke();
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a) * dr * 0.32, Math.sin(a) * dr * 0.32);
      c.lineTo(Math.cos(a) * dr * 0.88, Math.sin(a) * dr * 0.88);
      c.strokeStyle = 'rgba(255,224,166,0.26)';
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
    c.fillStyle = 'rgba(255,230,176,0.55)';
    c.beginPath(); c.arc(0, 0, dr * 0.2, 0, TAU); c.fill();

    // 균열
    c.save();
    roundRect(c, -w / 2, -h / 2, w, h, R * 0.16);
    c.clip();
    c.globalCompositeOperation = 'lighter';
    for (const cr of d.cracks) {
      if (frac > cr.start) continue;
      const prog = clamp((cr.start - frac) / 0.5 + 0.18, 0, 1);
      const nn = Math.max(2, Math.floor(cr.seg.length * prog));
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath();
        c.moveTo(cr.seg[0][0], cr.seg[0][1]);
        for (let i = 1; i < nn; i++) c.lineTo(cr.seg[i][0], cr.seg[i][1]);
        c.strokeStyle = pass ? `rgba(255,242,205,${0.65 * prog})` : `rgba(255,150,40,${0.3 * prog})`;
        c.lineWidth = pass ? 1.2 : 5 + dmg * 4;
        c.stroke();
      }
    }
    // 틈에서 새는 빛
    if (frac < 0.65) {
      const leak = (0.65 - frac) / 0.65;
      const gr2 = c.createRadialGradient(0, h * 0.3, 0, 0, h * 0.3, R * 0.95);
      gr2.addColorStop(0, `rgba(255,196,90,${leak * 0.32})`);
      gr2.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr2;
      c.beginPath(); c.arc(0, h * 0.3, R * 0.95, 0, TAU); c.fill();
    }
    c.restore();

    // 증기
    if (Math.random() < 0.25) {
      this.addParticle({ x: (Math.random() - 0.5) * w * 0.8, y: -h * 0.42, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 40, g: -10, life: 1.1, size: 8 + Math.random() * 14, type: 'smoke', color: 'rgba(255,220,170,0.5)' });
    }
    c.restore();
  }

  // ── R21-35 티타늄 융합로
  drawFusor(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const dmg = 1 - frac;
    const spin = t.rot;

    // 전자기 쉴드 링
    for (const ring of d.rings) {
      c.save();
      c.rotate(ring.ph + this.t * ring.speed * 0.6);
      const ry = Math.max(0.12, Math.abs(Math.cos(ring.tilt)));
      c.beginPath();
      c.ellipse(0, 0, ring.r, ring.r * ry, ring.tilt, 0, TAU);
      c.strokeStyle = `rgba(120,230,255,${0.16 + dmg * 0.12})`;
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, ring.r * 0.98, ring.r * ry * 0.98, ring.tilt, 0.4, 2.6);
      c.strokeStyle = 'rgba(180,245,255,0.34)';
      c.lineWidth = 3;
      c.stroke();
      c.restore();
    }
    // 육각 쉴드 파편
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < d.hex.length; k++) {
      const hx = d.hex[k];
      const a = hx.a + this.t * 0.18;
      const tw = 0.5 + Math.sin(this.t * 2.2 + k) * 0.3;
      c.save();
      c.translate(Math.cos(a) * hx.r, Math.sin(a) * hx.r * 0.94);
      c.rotate(a);
      c.globalAlpha = Math.max(0, tw) * (0.3 + dmg * 0.35);
      c.strokeStyle = '#8fe9ff';
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const aa = (i / 6) * TAU;
        const px = Math.cos(aa) * hx.s, py = Math.sin(aa) * hx.s;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
    c.globalAlpha = 1;
    c.restore();

    // 코어
    const coreR = R * 0.62;
    const cg = c.createRadialGradient(-coreR * 0.25, -coreR * 0.25, 0, 0, 0, coreR);
    cg.addColorStop(0, '#f2ffff');
    cg.addColorStop(0.16, '#9feaff');
    cg.addColorStop(0.42, '#2f9fd0');
    cg.addColorStop(0.78, '#0d3550');
    cg.addColorStop(1, '#04121d');
    c.fillStyle = cg;
    c.beginPath(); c.arc(0, 0, coreR, 0, TAU); c.fill();

    c.save();
    c.rotate(spin);
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.arc(0, 0, coreR * (0.24 + i * 0.11), i * 1.1, i * 1.1 + 1.5);
      c.strokeStyle = `rgba(220,252,255,${0.08 + i * 0.03})`;
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();

    // 장갑판 4겹
    for (const p of d.plates) {
      if (p.gone) continue;
      const r0 = coreR * 1.06, r1 = coreR * 1.5;
      const a0 = p.a0 + spin * 0.15, a1 = a0 + p.span;
      c.beginPath();
      c.arc(0, 0, r1, a0, a1);
      c.arc(0, 0, r0, a1, a0, true);
      c.closePath();
      const pg = c.createLinearGradient(-r1, -r1, r1, r1);
      pg.addColorStop(0, '#5b6672');
      pg.addColorStop(0.4, '#39424c');
      pg.addColorStop(1, '#141a20');
      c.fillStyle = pg;
      c.fill();
      c.strokeStyle = 'rgba(150,225,255,0.3)';
      c.lineWidth = 1.5;
      c.stroke();
      // 판 이음 리벳
      for (let k = 1; k < 5; k++) {
        const a = lerp(a0, a1, k / 5);
        c.beginPath();
        c.arc(Math.cos(a) * (r0 + 9), Math.sin(a) * (r0 + 9), 2.4, 0, TAU);
        c.fillStyle = 'rgba(190,240,255,0.45)';
        c.fill();
      }
    }

    // 융해선
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const m of d.melts) {
      if (frac > m.start) continue;
      const prog = clamp((m.start - frac) / 0.4, 0, 1);
      const a0 = m.a + spin * 0.15;
      c.beginPath();
      c.arc(0, 0, coreR * (1.06 + m.len * 0.08), a0, a0 + m.len * prog);
      c.strokeStyle = `rgba(255,140,60,${0.35 * prog})`;
      c.lineWidth = m.w * 3;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, coreR * (1.06 + m.len * 0.08), a0, a0 + m.len * prog);
      c.strokeStyle = `rgba(230,250,255,${0.75 * prog})`;
      c.lineWidth = Math.max(0.8, m.w * 0.5);
      c.stroke();
    }
    // 코어 불꽃
    const fl = 0.55 + Math.sin(this.t * 7) * 0.12 + Math.sin(this.t * 13) * 0.06;
    const fg = c.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 1.6);
    fg.addColorStop(0, `rgba(150,240,255,${0.16 * fl})`);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fg;
    c.beginPath(); c.arc(0, 0, coreR * 1.6, 0, TAU); c.fill();
    c.restore();
  }

  // ── R36-50 흑요석 거신 (봉인된 심장)
  drawObsidian(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const w = d.w, h = d.h;
    const dmg = 1 - frac;
    const breathe = 1 + Math.sin(this.t * 0.9) * 0.006;
    const body = (o = 0) => {
      c.beginPath();
      c.moveTo(0, -h * 0.5 + o);
      c.lineTo(w * 0.34, -h * 0.42);
      c.lineTo(w * 0.5, -h * 0.1);
      c.lineTo(w * 0.42, h * 0.36);
      c.lineTo(w * 0.2, h * 0.5);
      c.lineTo(-w * 0.2, h * 0.5);
      c.lineTo(-w * 0.42, h * 0.36);
      c.lineTo(-w * 0.5, -h * 0.1);
      c.lineTo(-w * 0.34, -h * 0.42);
      c.closePath();
    };

    c.save();
    c.scale(breathe, breathe);

    // 받침
    c.beginPath();
    c.moveTo(-w * 0.46, h * 0.5);
    c.lineTo(w * 0.46, h * 0.5);
    c.lineTo(w * 0.38, h * 0.56);
    c.lineTo(-w * 0.38, h * 0.56);
    c.closePath();
    c.fillStyle = '#080608';
    c.fill();
    c.strokeStyle = 'rgba(255,120,70,0.16)';
    c.lineWidth = 1.2;
    c.stroke();

    // 뒤 후광
    const halo = c.createRadialGradient(0, h * 0.1, 0, 0, h * 0.1, w * 0.62);
    halo.addColorStop(0, `rgba(255,80,36,${0.09 + dmg * 0.1})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = halo;
    c.beginPath(); c.arc(0, h * 0.06, w * 0.9, 0, TAU); c.fill();

    // 본체
    body();
    const g = c.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    g.addColorStop(0, '#1b1315');
    g.addColorStop(0.28, '#0f0a0c');
    g.addColorStop(0.62, '#070405');
    g.addColorStop(1, '#020101');
    c.fillStyle = g;
    c.fill();

    c.save();
    body();
    c.clip();

    // 결정면 (아주 어둡게)
    for (const f of d.facets) {
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rot);
      c.beginPath();
      c.moveTo(-f.w, -f.h * 0.2);
      c.lineTo(0, -f.h);
      c.lineTo(f.w, -f.h * 0.1);
      c.lineTo(f.w * 0.4, f.h);
      c.lineTo(-f.w * 0.5, f.h * 0.8);
      c.closePath();
      c.fillStyle = `rgba(${18 + f.tone * 18},${12 + f.tone * 9},${14 + f.tone * 11},0.6)`;
      c.fill();
      c.strokeStyle = 'rgba(255,140,90,0.055)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }

    // 심장의 열
    const hx = 0, hy = h * 0.05;
    const heat = c.createRadialGradient(hx, hy, 0, hx, hy, w * 0.46);
    heat.addColorStop(0, `rgba(255,196,130,${0.45 + dmg * 0.3})`);
    heat.addColorStop(0.12, `rgba(255,104,44,${0.34 + dmg * 0.18})`);
    heat.addColorStop(0.4, `rgba(150,32,16,${0.12 + dmg * 0.1})`);
    heat.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = heat;
    c.fillRect(-w, -h, w * 2, h * 2);
    // 심장 박동
    const beat = 0.85 + Math.sin(this.t * 2.2) * 0.15;
    const core = c.createRadialGradient(hx, hy, 0, hx, hy, R * 0.3 * beat);
    core.addColorStop(0, 'rgba(255,246,220,0.95)');
    core.addColorStop(0.3, 'rgba(255,150,70,0.75)');
    core.addColorStop(0.65, 'rgba(200,50,20,0.35)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = core;
    c.beginPath(); c.arc(hx, hy, R * 0.3 * beat, 0, TAU); c.fill();

    // 봉인 균열(마그마)
    for (const se of d.seams) {
      if (frac > se.start) continue;
      const prog = clamp((se.start - frac) / 0.5 + 0.2, 0, 1);
      const nn = Math.max(2, Math.floor(se.seg.length * (0.4 + prog * 0.6)));
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.beginPath();
      c.moveTo(se.seg[0][0], se.seg[0][1]);
      for (let i = 1; i < nn; i++) c.lineTo(se.seg[i][0], se.seg[i][1]);
      c.strokeStyle = `rgba(255,90,30,${0.28 + prog * 0.3})`;
      c.lineWidth = 9 + se.w * 3;
      c.stroke();
      c.strokeStyle = `rgba(255,214,150,${0.5 + prog * 0.45})`;
      c.lineWidth = 1.6 + se.w * 0.5;
      c.stroke();
      c.restore();
    }

    // 룬
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const rn of d.runes) {
      const alive = 0.35 + Math.sin(this.t * 1.6 + rn.ph) * 0.18 + dmg * 0.35;
      c.save();
      c.translate(rn.x, rn.y);
      c.strokeStyle = `rgba(255,${Math.round(180 - dmg * 40)},${Math.round(110 - dmg * 50)},${clamp(alive, 0, 1)})`;
      c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(-rn.s, -rn.s * 0.8);
      c.lineTo(rn.s * 0.7, -rn.s * 0.4);
      c.lineTo(-rn.s * 0.3, 0);
      c.lineTo(rn.s * 0.8, rn.s * 0.9);
      c.stroke();
      c.restore();
    }
    c.restore();
    c.restore();

    // 쇠사슬 — 얇은 검은 띠 + 작은 고리
    c.save();
    body();
    c.clip();
    for (const [cy, tilt] of [[-h * 0.2, -0.12], [h * 0.24, 0.1]]) {
      c.save();
      c.translate(0, cy);
      c.rotate(tilt);
      for (let i = 0; i < 26; i++) {
        const x = -w * 0.55 + (i / 25) * w * 1.1;
        c.save();
        c.translate(x, 0);
        c.rotate(i % 2 ? 0.9 : -0.9);
        c.beginPath();
        c.ellipse(0, 0, 6.2, 3.4, 0, 0, TAU);
        c.strokeStyle = 'rgba(120,110,112,0.6)';
        c.lineWidth = 1.8;
        c.stroke();
        c.strokeStyle = 'rgba(220,210,210,0.18)';
        c.lineWidth = 0.8;
        c.stroke();
        c.restore();
      }
      c.restore();
    }
    c.restore();

    // 눈 — 가느다란 균열
    for (const side of [-1, 1]) {
      const ex = side * w * 0.13, ey = -h * 0.28;
      c.save();
      c.translate(ex, ey);
      c.rotate(side * 0.16);
      c.beginPath();
      c.ellipse(0, 0, R * 0.075, R * 0.014, 0, 0, TAU);
      c.fillStyle = `rgba(255,235,190,${0.75 + dmg * 0.25})`;
      c.fill();
      c.restore();
    }

    // 테두리 광
    body();
    c.strokeStyle = 'rgba(6,4,5,0.9)';
    c.lineWidth = 3;
    c.stroke();
    c.save();
    c.beginPath();
    c.rect(-w, -h, w * 1.6, h * 2);
    c.clip();
    body();
    c.strokeStyle = 'rgba(255,150,100,0.35)';
    c.lineWidth = 1.4;
    c.stroke();
    c.restore();
    c.restore();
  }

  // ── R51+ 공허 모노리스
  drawVoid(t, frac, R, tier) {
    const c = this.c;
    const d = this.deco;
    const w = d.w, h = d.h;
    const dmg = 1 - frac;

    // 중력 렌즈 링
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const rr = R * (1.2 + i * 0.2);
      c.beginPath();
      c.ellipse(0, 0, rr, rr * 0.26, Math.sin(this.t * 0.2 + i) * 0.3, 0, TAU);
      c.strokeStyle = `rgba(200,190,255,${0.16 - i * 0.04})`;
      c.lineWidth = 1.4;
      c.stroke();
    }
    c.restore();

    // 부유 파편
    for (const s of d.shards) {
      c.save();
      c.translate(s.x + Math.sin(this.t * 0.6 + s.rot) * 12, s.y + Math.cos(this.t * 0.5 + s.rot) * 10);
      c.rotate(s.rot + this.t * s.sp);
      c.beginPath();
      c.moveTo(0, -s.r * 1.8); c.lineTo(s.r * 0.8, 0); c.lineTo(0, s.r * 1.6); c.lineTo(-s.r * 0.7, 0);
      c.closePath();
      c.fillStyle = 'rgba(120,105,170,0.35)';
      c.fill();
      c.strokeStyle = 'rgba(220,210,255,0.25)';
      c.lineWidth = 0.8;
      c.stroke();
      c.restore();
    }

    // 모노리스 몸체
    c.beginPath();
    c.moveTo(0, -h * 0.5);
    c.lineTo(w * 0.42, -h * 0.44);
    c.lineTo(w * 0.5, h * 0.44);
    c.lineTo(w * 0.16, h * 0.5);
    c.lineTo(-w * 0.16, h * 0.5);
    c.lineTo(-w * 0.5, h * 0.44);
    c.lineTo(-w * 0.42, -h * 0.44);
    c.closePath();
    const g = c.createLinearGradient(-w * 0.5, -h * 0.5, w * 0.5, h * 0.5);
    g.addColorStop(0, '#1b1730');
    g.addColorStop(0.35, '#0d0a18');
    g.addColorStop(0.7, '#05030a');
    g.addColorStop(1, '#010004');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(200,190,255,0.4)';
    c.lineWidth = 1.6;
    c.stroke();

    c.save();
    c.clip();
    // 내부 은하
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU + this.t * 0.05;
      const rr = (i % 9) / 9 * Math.max(w, h) * 0.5;
      c.globalAlpha = 0.08 + (i % 5) * 0.03;
      c.fillStyle = i % 3 ? '#8f7bff' : '#ffffff';
      c.beginPath();
      c.arc(Math.cos(a) * rr * 0.8, Math.sin(a) * rr, 1 + (i % 4), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
    // 중심 특이점
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
    sg.addColorStop(0, 'rgba(0,0,0,0.95)');
    sg.addColorStop(0.45, 'rgba(20,10,40,0.8)');
    sg.addColorStop(0.75, 'rgba(120,90,220,0.14)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.fillRect(-w, -h, w * 2, h * 2);
    // 룬
    c.globalCompositeOperation = 'lighter';
    for (const rn of d.runes) {
      const alive = 0.4 + Math.sin(this.t * 1.8 + rn.ph) * 0.25;
      c.save();
      c.translate(rn.x, rn.y);
      c.strokeStyle = `rgba(230,225,255,${alive})`;
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(-rn.s, -rn.s); c.lineTo(rn.s, 0); c.lineTo(-rn.s, rn.s);
      c.moveTo(-rn.s * 0.4, 0); c.lineTo(rn.s * 0.8, 0);
      c.stroke();
      c.restore();
    }
    c.globalCompositeOperation = 'source-over';
    c.restore();

    // 테두리 빛
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    c.moveTo(0, -h * 0.5);
    c.lineTo(w * 0.42, -h * 0.44);
    c.lineTo(w * 0.5, h * 0.44);
    c.lineTo(w * 0.16, h * 0.5);
    c.lineTo(-w * 0.16, h * 0.5);
    c.lineTo(-w * 0.5, h * 0.44);
    c.lineTo(-w * 0.42, -h * 0.44);
    c.closePath();
    c.strokeStyle = `rgba(240,238,255,${0.32 + dmg * 0.3})`;
    c.lineWidth = 2.4;
    c.stroke();
    c.restore();

    // 균열
    if (dmg > 0.01) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 7; k++) {
        const a0 = (k / 7) * TAU;
        c.beginPath();
        let x = 0, y = 0;
        c.moveTo(x, y);
        for (let s2 = 0; s2 < 6; s2++) {
          const aa = a0 + (s2 % 2 ? 0.4 : -0.3);
          x += Math.cos(aa) * w * 0.1 * (0.4 + dmg);
          y += Math.sin(aa) * h * 0.08 * (0.4 + dmg);
          c.lineTo(x, y);
        }
        c.strokeStyle = `rgba(200,180,255,${0.2 + dmg * 0.4})`;
        c.lineWidth = 3;
        c.stroke();
        c.strokeStyle = `rgba(255,255,255,${0.3 + dmg * 0.5})`;
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
    }
  }

  drawIntegrity(game, tier) {
    const c = this.c;
    const R = this.baseR;
    const frac = clamp(game.hpFrac, 0, 1);
    const w = R * 1.5;
    const y = this.cy + this.shape.ry + Math.max(24, R * 0.12);
    c.save();
    c.translate(this.cx, y);
    c.fillStyle = 'rgba(255,255,255,0.055)';
    roundRect(c, -w / 2, -2, w, 3, 1.5);
    c.fill();
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, tier.accent);
    g.addColorStop(1, tier.accent2);
    c.fillStyle = g;
    c.globalAlpha = 0.8;
    roundRect(c, -w / 2, -2, Math.max(2, w * frac), 3, 1.5);
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,0.09)';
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
      c.save();
      c.translate(m.x, m.y);
      c.rotate(m.a);
      const g = c.createLinearGradient(0, 0, m.len, 0);
      g.addColorStop(0, 'rgba(255,240,210,0)');
      g.addColorStop(0.5, m.crack ? 'rgba(255,160,80,0.35)' : 'rgba(200,240,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, -1, m.len, 2);
      c.restore();
    }
    c.restore();
  }

  drawSeals(game, tier) {
    if (!game.seals || !game.seals.length) return;
    const c = this.c;
    for (const s of game.seals) {
      if (s.hit || s.dead) continue;
      const p = game.sealWorld(s);
      const life = 1 - s.t / s.life;
      const pulse = 1 + Math.sin(this.t * 9 + s.id) * 0.12;
      const r = 20 * pulse;
      c.save();
      c.translate(p.x, p.y);
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.4);
      g.addColorStop(0, `rgba(255,240,200,${0.6 * life})`);
      g.addColorStop(0.35, `rgba(255,190,90,${0.34 * life})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0, r * 2.4, 0, TAU); c.fill();
      // 인장 문양
      c.strokeStyle = `rgba(255,246,220,${0.85 * life})`;
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + this.t * 1.2;
        const r0 = r * 0.2, r1 = r * 0.9;
        c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      }
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r * 1.05, -Math.PI / 2, -Math.PI / 2 + TAU * (s.t / s.life));
      c.strokeStyle = `rgba(255,210,130,${0.9 * life})`;
      c.lineWidth = 3;
      c.stroke();
      c.restore();
    }
  }

  // 첫 라운드: 문장 없이 궤적만 보여준다
  drawHints(game, tier) {
    if (game.mode !== 'run' || game.round > 2 || game.hits > 5) return;
    const c = this.c;
    const R = this.baseR;
    const p = (this.t % 3) / 3;
    const x1 = this.cx - R * 1.15, x2 = this.cx + R * 1.15;
    const y1 = this.cy + R * 0.28, y2 = this.cy - R * 0.18;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.setLineDash([6, 10]);
    c.strokeStyle = `rgba(200,235,255,${0.18 * (1 - p)})`;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.setLineDash([]);
    const hx = lerp(x1, x2, p), hy = lerp(y1, y2, p);
    const gr = c.createRadialGradient(hx, hy, 0, hx, hy, 26);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.4, 'rgba(190,230,255,0.35)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(hx, hy, 26, 0, TAU); c.fill();
    c.restore();
  }

  drawOrbitals(game, tier) {
    if (!game.orbital || !game.orbital.length) return;
    const c = this.c;
    for (const o of game.orbital) {
      const hot = 0.65 + Math.sin(this.t * 6 + o.i) * 0.2;
      c.save();
      c.translate(o.x, o.y);
      c.rotate(o.angle + Math.PI / 2);
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        c.globalAlpha = 0.1 - k * 0.03;
        c.beginPath();
        c.ellipse(0, k * 10, 12, 4, 0, 0, TAU);
        c.fillStyle = tier.accent;
        c.fill();
      }
      c.globalAlpha = 1;
      c.beginPath();
      if (tier.id === 'rubble') {
        c.moveTo(0, -12); c.lineTo(5, 2); c.lineTo(0, 8); c.lineTo(-5, 2);
      } else {
        c.moveTo(0, -15); c.lineTo(6, 4); c.lineTo(0, 10); c.lineTo(-6, 4);
      }
      c.closePath();
      c.fillStyle = `rgba(255,250,235,${0.82 * hot})`;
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
      c.strokeStyle = pass ? `rgba(255,255,245,${0.5 + heat * 0.35})` : `rgba(255,120,50,${0.13 + heat * 0.18})`;
      c.lineWidth = pass ? 2 + heat * 2 : 12 + heat * 10;
      c.stroke();
    }
    const rg = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 55 + heat * 40);
    rg.addColorStop(0, `rgba(255,245,215,${0.7 + heat * 0.25})`);
    rg.addColorStop(0.4, `rgba(255,140,60,${0.33})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.beginPath(); c.arc(p.x, p.y, 55 + heat * 40, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.restore();

    if (Math.random() < 0.8) {
      this.addParticle({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 420, vy: -80 - Math.random() * 380, g: 900, life: 0.3 + Math.random() * 0.4, size: 1 + Math.random() * 2.6, type: 'spark', color: '#ffcf9a' });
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
      g.addColorStop(0, 'rgba(180,230,255,0)');
      g.addColorStop(0.55, `rgba(220,245,255,${0.28 * a})`);
      g.addColorStop(1, `rgba(255,255,255,${0.7 * a})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(s.x1 + nx * w, s.y1 + ny * w);
      c.lineTo(s.x2 + nx * w * 0.1, s.y2 + ny * w * 0.1);
      c.lineTo(s.x2 - nx * w * 0.1, s.y2 - ny * w * 0.1);
      c.lineTo(s.x1 - nx * w, s.y1 - ny * w);
      c.closePath();
      c.fill();
      if (!s.faint) {
        c.strokeStyle = `rgba(255,255,255,${0.75 * a})`;
        c.lineWidth = Math.max(0.6, 2.2 * a);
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
      if (p.type === 'shard' || p.type === 'chunk') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot || 0);
        c.fillStyle = p.color;
        c.beginPath();
        c.moveTo(0, -p.size);
        c.lineTo(p.size * 0.7, p.size * 0.2);
        c.lineTo(0, p.size);
        c.lineTo(-p.size * 0.6, p.size * 0.1);
        c.closePath();
        c.fill();
        c.restore();
      } else if (p.type === 'spark' || p.type === 'ember') {
        c.strokeStyle = p.color;
        c.lineWidth = p.type === 'ember' ? 2.2 : 1.3;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * 0.012, p.y - p.vy * 0.012);
        c.stroke();
        if (p.type === 'ember') {
          c.fillStyle = p.color;
          c.beginPath(); c.arc(p.x, p.y, p.size * 0.6, 0, TAU); c.fill();
        }
      } else if (p.type === 'coin') {
        c.save();
        c.translate(p.x, p.y);
        c.scale(Math.abs(Math.cos(p.rot || 0)) + 0.2, 1);
        c.fillStyle = p.color;
        c.beginPath(); c.arc(0, 0, p.size, 0, TAU); c.fill();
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
        for (let i = 0; i < 16; i++) {
          const a0 = (i / 16) * TAU;
          const rr = i % 2 ? p.size * 1.45 : p.size;
          c.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
        }
        c.closePath();
        c.fill();
        c.globalCompositeOperation = 'destination-out';
        c.beginPath(); c.arc(0, 0, p.size * 0.45, 0, TAU); c.fill();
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
        c.globalAlpha = a * 0.22;
        c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  drawPlates() {
    if (!this.plates.length) return;
    const c = this.c;
    for (const p of this.plates) {
      c.save();
      c.translate(this.cx + p.x, this.cy + p.y);
      c.rotate(p.rot);
      c.globalAlpha = clamp(p.life, 0, 1);
      c.beginPath();
      c.arc(0, 0, this.baseR * 0.3, p.a, p.a + p.span);
      c.arc(0, 0, this.baseR * 0.22, p.a + p.span, p.a, true);
      c.closePath();
      c.fillStyle = '#3a444e';
      c.fill();
      c.strokeStyle = 'rgba(150,225,255,0.4)';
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
      c.globalAlpha = a * 0.75;
      c.strokeStyle = r.miss ? `rgba(120,140,170,${a})`
        : r.seal ? `rgba(255,230,170,${a})`
          : r.hot ? `rgba(255,214,150,${a})` : `rgba(160,230,255,${a})`;
      c.lineWidth = r.w * a;
      c.beginPath();
      c.arc(r.x, r.y, Math.max(1, r.r), 0, TAU);
      c.stroke();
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
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(l.pts[0][0], l.pts[0][1]);
      for (let i = 1; i < l.pts.length; i++) c.lineTo(l.pts[i][0], l.pts[i][1]);
      c.stroke();
      c.strokeStyle = `rgba(255,220,140,${a * 0.6})`;
      c.lineWidth = 6;
      c.stroke();
    }
    c.restore();
  }

  drawPopups() {
    const c = this.c;
    c.save();
    for (const p of this.popups) {
      const a = clamp(p.life / p.max, 0, 1);
      const rise = (1 - a) * 18;
      c.globalAlpha = a;
      c.font = `800 ${p.seal ? 27 : p.crit ? 25 : 18}px "Cinzel", "IBM Plex Sans KR", serif`;
      c.textAlign = 'center';
      c.fillStyle = p.seal ? '#fff0c2' : p.crit ? '#fff3cf' : '#ffe1a6';
      c.shadowColor = 'rgba(0,0,0,0.85)';
      c.shadowBlur = 9;
      c.fillText(p.text + (p.seal ? ' ✦' : p.crit ? '!' : ''), p.x, p.y - rise);
      c.shadowBlur = 0;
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
    let color = 'rgba(200,240,255,0.7)';
    let size = 8;
    if (game.weapon === 'hammer') { color = 'rgba(255,200,130,0.85)'; size = 12; }
    if (game.weapon === 'drill') { color = 'rgba(255,150,90,0.9)'; size = 6; }
    c.strokeStyle = color;
    c.lineWidth = 1.4;
    c.beginPath(); c.arc(p.x, p.y, size, 0, TAU); c.stroke();
    c.beginPath();
    c.moveTo(p.x - size * 1.7, p.y); c.lineTo(p.x - size * 0.55, p.y);
    c.moveTo(p.x + size * 0.55, p.y); c.lineTo(p.x + size * 1.7, p.y);
    c.moveTo(p.x, p.y - size * 1.7); c.lineTo(p.x, p.y - size * 0.55);
    c.moveTo(p.x, p.y + size * 0.55); c.lineTo(p.x, p.y + size * 1.7);
    c.stroke();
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
    g.addColorStop(0.65, `rgba(255,120,40,${0.1 * pulse})`);
    g.addColorStop(1, `rgba(255,60,20,${0.24 * pulse})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  drawVignette() {
    const c = this.c;
    const w = this.w, h = this.h;
    const g = c.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.28, w / 2, h * 0.46, Math.max(w, h) * 0.76);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.66)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
}
