// 쓱싹 분류대 v13 — 소용돌이 스위퍼 시뮬레이션
//
// 이 파일은 화면(DOM/캔버스)을 전혀 모른다. renderer/audio/ui를 주입받아
// 연출만 시키고, 스스로는 '알갱이 · 소용돌이 · 런 · 콤보 · 별자리'의 규칙만 굴린다.
// 그래서 test/qa.mjs가 Node에서 그대로 import해 수천 프레임을 돌려 볼 수 있다.

import {
  VERSION, RUN, VORTEX, COMBO, FEVER, SHOCK, SPARK, ECHO, SPIRIT, BEACON, SPECIAL,
  COLORS, STAGES, STAGE_BY_ID, NODE_BY_ID, GRADE_RANKS,
  computeEffects, canBuy, isUnlocked, comboTier, waveGoal, stageMix, gradeFor, fmt
} from './config.js?v=20261202v13.11';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Game {
  constructor(renderer, audio, opts = {}) {
    this.renderer = renderer || null;
    this.audio = audio || null;
    this.rng = opts.rng || Math.random;
    this.storage = opts.storage === undefined
      ? (typeof localStorage !== 'undefined' ? localStorage : null)
      : opts.storage;
    this.ui = null;

    this.viewW = 1280;
    this.viewH = 720;
    this.scale = 1;
    this.table = { x: 26, y: 26, w: 1228, h: 566 };
    this.hoppers = [];
    this.cursor = { x: 640, y: 320, px: 640, py: 320, vx: 0, vy: 0, speed: 0, active: false };
    this.pointer = { x: 640, y: 320 };

    this.t = 0;
    this.mode = 'title';            // title | run | settle | tree
    this.lastSummary = null;
    this.nextId = 1;

    this.state = {
      v: 13,
      mana: 0,
      owned: ['core_seed'],
      stage: 'wood',
      runs: 0,
      totalScore: 0,
      totalCollected: 0,
      best: {},
      muted: false,
      settings: { fps: false, shake: true }
    };
    this.fx = computeEffects(this.state.owned);
    this.resetRunState();
    this.layout(1280, 720);
    this.syncSpirits();
    this.applyStageGrainMix();
  }

  // ─────────────────────────────────────────────────────────────── 기본 정보
  stage() { return STAGE_BY_ID[this.state.stage] || STAGES[0]; }

  stageColors() {
    const st = this.stage();
    const n = Math.min(COLORS.length, st.mix.length);
    return COLORS.slice(0, n);
  }

  ownSet() { return new Set(this.state.owned); }

  hasNode(id) { return this.state.owned.indexOf(id) >= 0; }

  // ───────────────────────────────────────────────────────────────── 레이아웃
  layout(w, h) {
    this.viewW = Math.max(360, w);
    this.viewH = Math.max(320, h);
    const s = clamp(Math.min(this.viewW / 1280, this.viewH / 720), 0.66, 1.5);
    this.scale = s;
    const pad = 22 * s;
    const bottom = 108 * s;
    this.table = {
      x: pad,
      y: pad,
      w: this.viewW - pad * 2,
      h: this.viewH - pad - bottom
    };
    this.layoutHoppers();
    this.layoutCursorBounds();
    if (this.renderer && this.renderer.layout) this.renderer.layout(this);
  }

  layoutCursorBounds() {
    const t = this.table;
    this.cursor.x = clamp(this.cursor.x, t.x, t.x + t.w);
    this.cursor.y = clamp(this.cursor.y, t.y, t.y + t.h);
  }

  layoutHoppers() {
    const colors = this.stageColors();
    const t = this.table;
    const s = this.scale;
    const gap = 14 * s;
    const total = t.w - 28 * s;
    const each = Math.min(168 * s, (total - gap * (colors.length - 1)) / colors.length);
    const rowW = each * colors.length + gap * (colors.length - 1);
    const x0 = t.x + (t.w - rowW) / 2;
    const y = t.y + t.h + 16 * s;
    this.hoppers = colors.map((c, i) => ({
      i, color: c,
      x: x0 + i * (each + gap) + each / 2,
      y,
      w: each,
      h: 62 * s,
      mouthY: y + 8 * s,
      count: 0,
      pulse: 0
    }));
  }

  applyStageGrainMix() {
    this.layoutHoppers();
  }

  // ───────────────────────────────────────────────────────────────── 커서/입력
  setPointer(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.cursor.active = true;
  }

  vortexRadius() {
    const grow = 1 + VORTEX.radiusGrow * clamp(this.cursor.speed / VORTEX.radiusSpeedRef, 0, 1);
    const idle = this.cursor.speed < 40 ? VORTEX.idleRadius : 1;
    const fever = this.feverTime > 0 ? FEVER.radiusMul : 1;
    return VORTEX.baseRadius * this.scale * this.fx.radiusMul * grow * idle * fever;
  }

  launchRate() {
    const fever = this.feverTime > 0 ? FEVER.rateMul : 1;
    return Math.max(2, this.fx.rate * fever);
  }

  // ────────────────────────────────────────────────────────────────── 런 시작
  startRun(stageId) {
    const stage = STAGE_BY_ID[stageId || this.state.stage];
    if (!stage) return { ok: false, reason: 'unknown-stage' };
    if (stage.idx > this.fx.stageMax) return { ok: false, reason: 'locked', stage };
    this.state.stage = stage.id;
    this.resetRunState();
    this.layout(this.viewW, this.viewH);
    this.applyStageGrainMix();
    this.syncSpirits();
    this.mode = 'run';
    this.timeMax = this.fx.time + (stage.timeAdd || 0);
    this.time = this.timeMax;
    this.wave = 1;
    this.waveGoalValue = waveGoal(1, stage);
    this.pour(stage.drop);
    this.audio && this.audio.start && this.audio.start();
    this.save();
    return { ok: true, stage };
  }

  resetRunState() {
    this.grains = [];
    this.orbiting = [];
    this.flying = [];
    this.echoes = [];
    this.beacons = [];
    this.shocks = [];
    this.sparks = [];
    this.spirits = [];
    this.time = this.fx ? this.fx.time : RUN.baseTime;
    this.timeMax = this.time;
    this.score = 0;
    this.collected = 0;
    this.launched = 0;
    this.landed = 0;
    this.combo = 0;
    this.comboMax = 0;
    this.comboTimer = 0;
    this.comboTierIdx = 0;
    this.feverGauge = 0;
    this.feverTime = 0;
    this.feverCount = 0;
    this.wave = 1;
    this.waveCollected = 0;
    this.waveGoalValue = 22;
    this.waveBonuses = 0;
    this.crits = 0;
    this.goldCollected = 0;
    this.giantsShattered = 0;
    this.resonanceTime = 0;
    this.launchAcc = 0;
    this.echoTimer = 0;
    this.beaconTimer = 0;
    this.warned = false;
    this.ending = 0;
    this.ended = false;
    this.runTime = 0;
    this.lastLandingAt = -99;
    this.maxOnTableSeen = 0;
    this.dropped = 0;
    this.shockCd = 0;
    this.textAcc = {};
    this.lastSummary = null;
    this.comboTierIdx = 0;
  }

  syncSpirits() {
    const want = this.fx ? this.fx.spirits : 0;
    while (this.spirits.length < want) {
      this.spirits.push(this.makeSpirit(this.spirits.length));
    }
    while (this.spirits.length > want) this.spirits.pop();
  }

  makeSpirit(i) {
    const t = this.table;
    return {
      i,
      x: t.x + t.w * (0.25 + 0.5 * this.rng()),
      y: t.y + t.h * (0.3 + 0.45 * this.rng()),
      vx: 0, vy: 0,
      angle: this.rng() * TAU,
      phase: this.rng() * TAU,
      target: null,
      retarget: 0,
      acc: 0,
      len: 0
    };
  }

  // ─────────────────────────────────────────────────────────────── 붓기(스폰)
  pour(n, opts = {}) {
    const stage = this.stage();
    const t = this.table;
    const s = this.scale;
    const margin = 44 * s;
    const hopperClear = 54 * s;
    const left = n || 0;
    if (left <= 0) return 0;
    // 6~16알씩 뭉쳐서 '무더기'로 붓는다 — 한 점에 쏟아진 느낌.
    let poured = 0;
    let guard = 0;
    while (poured < left && guard++ < 400) {
      const cx = t.x + margin + this.rng() * Math.max(20, t.w - margin * 2);
      const cy = t.y + margin + this.rng() * Math.max(20, t.h - margin * 2 - hopperClear);
      const pileN = Math.min(left - poured, 5 + Math.floor(this.rng() * 12));
      const spread = (18 + this.rng() * 46) * s;
      for (let k = 0; k < pileN; k++) {
        if (this.grains.length >= 1500) break;
        const a = this.rng() * TAU;
        const r = Math.sqrt(this.rng()) * spread;
        this.spawnGrain(cx + Math.cos(a) * r, cy + Math.sin(a) * r, opts);
        poured++;
      }
    }
    this.dropped += poured;
    this.audio && this.audio.pour && this.audio.pour(poured);
    return poured;
  }

  spawnGrain(x, y, opts = {}) {
    const st = this.stage();
    const t = this.table;
    const s = this.scale;
    const color = opts.color != null ? opts.color : stageMix(st, this.rng);
    let kind = 'grain';
    const roll = this.rng();
    const goldChance = this.fx.goldChance + (st.special.gold || 0);
    const giantChance = this.fx.giantChance + (st.special.giant || 0);
    const resonChance = (this.fx.resonance ? st.special.resonance || 0 : 0) + (this.fx.resonance ? SPECIAL.resonanceChance : 0);
    if (st.idx >= 2 && roll < giantChance) kind = 'giant';
    else if (this.fx.resonance && st.idx >= 3 && roll < giantChance + resonChance) kind = 'resonance';
    else if (roll < goldChance) kind = 'gold';

    const col = COLORS[color];
    let r = col.radius * s * (0.88 + this.rng() * 0.26);
    if (kind === 'giant') r = SPECIAL.giantRadius * s;
    if (kind === 'resonance') r = 9.2 * s;
    if (kind === 'gold') r *= 0.92;
    const g = {
      id: this.nextId++,
      x: clamp(x, t.x + r, t.x + t.w - r),
      y: clamp(y, t.y + r, t.y + t.h - r),
      vx: (this.rng() - 0.5) * 30,
      vy: (this.rng() - 0.5) * 30,
      color,
      kind,
      r,
      angle: this.rng() * TAU,
      spin: (this.rng() - 0.5) * 5,
      charge: 0,
      alive: true,
      born: this.t,
      seed: this.rng()
    };
    this.grains.push(g);
    return g;
  }

  spawnFragments(x, y, color, n) {
    const count = Math.max(1, n | 0);
    for (let i = 0; i < count; i++) {
      const a = this.rng() * TAU;
      const sp = (140 + this.rng() * 320) * this.scale;
      const g = {
        id: this.nextId++,
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color,
        kind: 'shard',
        r: SPECIAL.shardRadius * this.scale * (0.8 + this.rng() * 0.5),
        angle: this.rng() * TAU,
        spin: (this.rng() - 0.5) * 12,
        charge: 0,
        alive: true,
        born: this.t,
        seed: this.rng()
      };
      const t = this.table;
      g.x = clamp(g.x, t.x + g.r, t.x + t.w - g.r);
      g.y = clamp(g.y, t.y + g.r, t.y + t.h - g.r);
      this.grains.push(g);
    }
  }

  // ────────────────────────────────────────────────────────────────── 업데이트
  update(dt) {
    const d = clamp(dt || 0.016, 0.001, 0.05);
    this.t += d;
    this.updateCursor(d);
    if (this.mode === 'run') this.updateRun(d);
    else this.updateIdle(d);
    this.updateFlight(d);
    this.updateEffects(d);
  }

  updateCursor(dt) {
    const c = this.cursor;
    const k = Math.min(1, dt * 26);
    const nx = c.x + (this.pointer.x - c.x) * k;
    const ny = c.y + (this.pointer.y - c.y) * k;
    const dx = nx - c.x;
    const dy = ny - c.y;
    c.vx = dx / dt;
    c.vy = dy / dt;
    c.speed = Math.hypot(c.vx, c.vy);
    c.px = c.x; c.py = c.y;
    c.x = nx; c.y = ny;
  }

  updateIdle(dt) {
    // 제목/별자리 화면에서도 테이블은 살아 있지만 규칙은 돌지 않는다.
    for (const g of this.grains) {
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= Math.exp(-3 * dt);
      g.vy *= Math.exp(-3 * dt);
      g.angle += g.spin * dt * 0.4;
    }
  }

  updateRun(dt) {
    this.runTime += dt;
    const fx = this.fx;

    // ── 시간
    if (this.feverTime > 0) {
      this.feverTime = Math.max(0, this.feverTime - dt);
      if (this.feverTime === 0) this.endFever();
    } else if (!this.ended) {
      this.time -= dt;
      if (!this.warned && this.time <= RUN.warnTime) {
        this.warned = true;
        this.renderer && this.renderer.banner && this.renderer.banner('남은 5초!', '여기가 승부처', '#ff6b57');
        this.audio && this.audio.warn && this.audio.warn();
      }
      if (this.time <= 0) {
        this.time = 0;
        if (this.ending === 0) this.ending = RUN.overspillGrace;
      }
    }

    // ── 종료 유예(마지막 알갱이가 그릇에 꽂일 때까지)
    if (this.ending > 0 && !this.ended) {
      this.ending -= dt;
      if (this.flying.length === 0 || this.ending <= 0) {
        this.ended = true;
        this.finishRun();
        return;
      }
    }

    // ── 소용돌이
    const R = this.vortexRadius();
    this.applyVortex(this.cursor, dt, {
      radius: R,
      strength: fx.suctionMul,
      mode: 'orbit',
      spin: VORTEX.spin * fx.spinMul
    });
    if (fx.magnet > 0) this.applyMagnet(R * fx.magnet, dt);

    // ── 잔상 회오리
    this.updateEchoes(dt);

    // ── 궤도에 붙잡힌 알갱이
    this.updateOrbit(dt);

    // ── 발사
    this.launchAcc += dt * this.launchRate();
    let guard = 0;
    while (this.launchAcc >= 1 && this.orbiting.length > 0 && guard++ < 80) {
      const o = this.orbiting.shift();
      this.launchFrom(o.grain, { x: o.grain.x, y: o.grain.y });
      this.launchAcc -= 1;
    }
    if (this.launchAcc > 2) this.launchAcc = 2;

    // ── 정령
    this.updateSpirits(dt);

    // ── 중력 비콘
    this.updateBeacons(dt);

    // ── 콤보 감쇠
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.breakCombo();
    } else if (fx.feverUnlock && this.feverTime <= 0) {
      this.feverGauge = Math.max(0, this.feverGauge - FEVER.drain * dt);
    }

    // ── 공명 타이머
    if (this.resonanceTime > 0) this.resonanceTime = Math.max(0, this.resonanceTime - dt);

    // ── 액티브 쿨다운 · 호퍼 펄스
    this.shockCd = Math.max(0, this.shockCd - dt);
    for (const h of this.hoppers) h.pulse = Math.max(0, h.pulse - dt * 3.2);

    // ── 테이블 보충
    const live = this.grains.length + this.orbiting.length + this.flying.length;
    const stage = this.stage();
    const floor = Math.max(RUN.minTable, Math.round(stage.drop * RUN.pourFloor * (this.wave > 1 ? 0.7 : 1)));
    if (live < floor && !this.ended) {
      const add = Math.min(70, floor - live + 18);
      this.pour(add);
    }

    this.maxOnTableSeen = Math.max(this.maxOnTableSeen, live);

    this.flushTexts(dt);

    // ── 알갱이 적분(힘 → 속도 → 위치)
    this.stepGrains(dt);

    // ── 정리
    if (this.grains.length > 0 && this.grains.some((g) => !g.alive)) {
      this.grains = this.grains.filter((g) => g.alive);
    }
  }

  // 알갱이 적분 — 모든 힘을 받은 뒤 한 번에 위치를 옮긴다.
  stepGrains(dt) {
    const t = this.table;
    const drag = Math.exp(-VORTEX.drag * dt);
    for (const g of this.grains) {
      if (!g.alive) continue;
      if (g.kind !== 'giant') {
        g.vx *= drag;
        g.vy *= drag;
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.angle += g.spin * dt;
      // 테이블 벽 — 튕기지 않고 부드럽게 맴돈다
      if (g.x < t.x + g.r) { g.x = t.x + g.r; g.vx = Math.abs(g.vx) * 0.35; }
      if (g.x > t.x + t.w - g.r) { g.x = t.x + t.w - g.r; g.vx = -Math.abs(g.vx) * 0.35; }
      if (g.y < t.y + g.r) { g.y = t.y + g.r; g.vy = Math.abs(g.vy) * 0.35; }
      if (g.y > t.y + t.h - g.r) { g.y = t.y + t.h - g.r; g.vy = -Math.abs(g.vy) * 0.35; }
    }
  }

  // 소용돌이 하나가 주변 알갱이에 힘을 준다.
  applyVortex(src, dt, opts = {}) {
    const radius = opts.radius || 80;
    const core = radius * VORTEX.coreRatio;
    const strength = opts.strength == null ? 1 : opts.strength;
    const spin = (opts.spin == null ? VORTEX.spin : opts.spin) * strength;
    const mode = opts.mode || 'orbit';
    const maxCapture = opts.maxCapture == null ? Infinity : opts.maxCapture;
    let captured = 0;
    for (const g of this.grains) {
      if (!g.alive) continue;
      const dx = src.x - g.x;
      const dy = src.y - g.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 0.0001;
      if (d > radius) continue;
      const nx = dx / d;
      const ny = dy / d;
      if (g.kind === 'giant') {
        // 거대 원석은 빨려 들어가지 않고 '갈린다'
        g.charge += dt * (1 + (1 - d / radius) * 0.9);
        if (g.charge >= SPECIAL.giantCharge) this.shatterGiant(g, 'suction');
        continue;
      }
      const falloff = Math.pow(1 - d / radius, 0.75);
      const acc = VORTEX.suction * strength * falloff;
      g.vx += nx * acc * dt;
      g.vy += ny * acc * dt;
      // 접선 방향 회전 — 알갱이가 소용돌이를 그리며 휘감긴다
      g.vx += -ny * spin * 60 * falloff * dt;
      g.vy += nx * spin * 60 * falloff * dt;
      g.angle += (spin * 0.6 + g.spin * 0.2) * dt;
      if (d < core && captured < maxCapture) {
        if (mode === 'orbit') { this.captureToOrbit(g); captured++; }
        else if (mode === 'direct') { this.launchFrom(g, { x: g.x, y: g.y }); captured++; }
      }
    }
  }

  applyMagnet(radius, dt) {
    const c = this.cursor;
    for (const g of this.grains) {
      if (!g.alive || g.kind === 'giant') continue;
      const dx = c.x - g.x;
      const dy = c.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d <= 0 || d > radius || d < this.vortexRadius() * 0.5) continue;
      const k = 110 * (1 - d / radius);
      g.vx += (dx / d) * k * dt;
      g.vy += (dy / d) * k * dt;
    }
  }

  updateEchoes(dt) {
    const fx = this.fx;
    if (fx.echoCount > 0) {
      this.echoTimer -= dt;
      if (this.echoTimer <= 0 && this.cursor.speed >= ECHO.minSpeed && this.echoes.length < fx.echoCount) {
        this.echoTimer = ECHO.interval;
        this.echoes.push({
          x: this.cursor.x,
          y: this.cursor.y,
          life: fx.echoDur || 2,
          maxLife: fx.echoDur || 2,
          radius: this.vortexRadius() * ECHO.radiusRatio,
          phase: this.rng() * TAU
        });
      }
    }
    for (const e of this.echoes) {
      e.life -= dt;
      e.radius *= 1 + dt * 0.25;
      e.acc = (e.acc || 0) + dt * 5;
      const allow = Math.floor(e.acc);
      e.acc -= allow;
      this.applyVortex(e, dt, {
        radius: e.radius,
        strength: (fx.echoStrength || ECHO.strength) * 0.9,
        mode: 'direct',
        spin: VORTEX.spin * 0.8,
        maxCapture: allow
      });
    }
    this.echoes = this.echoes.filter((e) => e.life > 0);
  }

  updateOrbit(dt) {
    const c = this.cursor;
    const R = this.vortexRadius();
    const orbitR = Math.max(10, R * VORTEX.orbitRatio);
    for (const o of this.orbiting) {
      const g = o.grain;
      o.angle += (VORTEX.orbitSpeed + Math.min(3, o.rad / 40)) * dt;
      o.rad += (orbitR - o.rad) * Math.min(1, dt * 7);
      g.x = c.x + Math.cos(o.angle) * o.rad;
      g.y = c.y + Math.sin(o.angle) * o.rad * 0.86;
      g.angle += 9 * dt;
    }
  }

  captureToOrbit(g) {
    if (!g.alive) return;
    if (this.orbiting.length >= VORTEX.orbitCap) {
      const old = this.orbiting.shift();
      this.launchFrom(old.grain, { x: old.grain.x, y: old.grain.y });
    }
    g.alive = false;
    g.orbit = true;
    const dx = g.x - this.cursor.x;
    const dy = g.y - this.cursor.y;
    this.orbiting.push({
      grain: g,
      angle: Math.atan2(dy, dx),
      rad: Math.max(8, Math.hypot(dx, dy)),
      born: this.t
    });
    this.audio && this.audio.capture && this.audio.capture();
    this.renderer && this.renderer.addPop && this.renderer.addPop(g.x, g.y, COLORS[g.color].fill, 2, 40);
  }

  launchFrom(g, from, opts = {}) {
    if (!g) return null;
    g.alive = false;
    const hop = this.hoppers[Math.min(g.color, this.hoppers.length - 1)] || this.hoppers[0];
    const s = this.scale;
    const x0 = from ? from.x : g.x;
    const y0 = from ? from.y : g.y;
    const x1 = hop.x + (this.rng() - 0.5) * hop.w * 0.42;
    const y1 = hop.mouthY - 4 * s;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const dur = clamp(dist / (1050 * s), 0.16, 0.46);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const arc = (46 + dist * 0.28) * s;
    // 진행 방향의 수직으로 살짝 휘어 '포물선'이 된다.
    const px = -(y1 - y0) / (dist || 1);
    const py = (x1 - x0) / (dist || 1);
    const bend = (this.rng() - 0.5) * 0.5 * arc;
    this.flying.push({
      grain: g,
      color: g.color,
      kind: g.kind,
      x0, y0,
      cx: mx + px * bend,
      cy: my + py * bend - arc,
      x1, y1,
      t: 0,
      dur,
      origin: { x: x0, y: y0 },
      hop,
      sparkDepth: opts.sparkDepth || 0
    });
    this.launched++;
    this.audio && this.audio.launch && this.audio.launch();
    return this.flying[this.flying.length - 1];
  }

  updateFlight(dt) {
    if (this.flying.length === 0) return;
    const done = [];
    for (const f of this.flying) {
      f.t += dt;
      if (f.t >= f.dur) done.push(f);
    }
    if (done.length === 0) return;
    this.flying = this.flying.filter((f) => f.t < f.dur);
    for (const f of done) this.land(f);
  }

  // bezier 좌표(렌더·QA 공용)
  flightPoint(f, t) {
    const u = clamp(t, 0, 1);
    const v = 1 - u;
    return {
      x: v * v * f.x0 + 2 * v * u * f.cx + u * u * f.x1,
      y: v * v * f.y0 + 2 * v * u * f.cy + u * u * f.y1
    };
  }

  land(f) {
    const stage = this.stage();
    const col = COLORS[f.color];
    const g = f.grain || { kind: f.kind };
    const before = comboTier(this.combo, this.fx.comboCap);
    let mult = before.mult;
    if (this.feverTime > 0) mult *= this.fx.feverMult;
    let base = col.value * stage.valueMul * this.fx.valueMul;
    if (f.kind === 'gold') base *= this.fx.goldMult;
    if (f.kind === 'shard') base *= SPECIAL.shardValueMul;
    if (this.resonanceTime > 0) base *= SPECIAL.resonanceMult;
    const crit = f.kind !== 'resonance' && f.kind !== 'giant' && this.rng() < this.fx.critChance;
    if (crit) base *= this.fx.critMult;
    const value = Math.max(1, Math.round(base * mult));

    this.score += value;
    this.collected++;
    this.landed++;
    this.waveCollected++;
    if (crit) this.crits++;
    if (f.kind === 'gold') this.goldCollected++;

    const hop = f.hop || this.hoppers[Math.min(f.color, this.hoppers.length - 1)];
    if (hop) {
      hop.count++;
      hop.pulse = 1;
    }

    // 콤보
    this.combo += 1 + (crit ? COMBO.critCombo : 0) + (f.kind === 'gold' ? COMBO.goldCombo : 0);
    this.comboMax = Math.max(this.comboMax, this.combo);
    this.comboTimer = this.fx.comboWindow;

    // 피버 게이지
    if (this.fx.feverUnlock && this.feverTime <= 0 && this.feverCount < FEVER.maxPerRun) {
      const need = this.feverNeed();
      this.feverGauge = Math.min(need, this.feverGauge + FEVER.gain + (crit ? FEVER.critGain : 0) + (f.kind === 'gold' ? FEVER.goldGain : 0));
      if (this.feverGauge >= need) this.startFever();
    }

    // 숫자 · 파티클 · 소리
    const tier = comboTier(this.combo, this.fx.comboCap);
    this.accrueText(f, value, crit, stage);
    if (this.renderer) {
      this.renderer.addPop && this.renderer.addPop(f.x1, f.y1 - 4, col.fill, crit ? 18 : 8, crit ? 240 : 130);
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1 - 2, col.glow, { r0: 4, r1: crit ? 46 : 24, life: 0.4, width: crit ? 4 : 2 });
      if (tier.idx !== this.comboTierIdx) {
        this.comboTierIdx = tier.idx;
        const tierDef = COMBO.tiers[tier.idx];
        this.renderer.addText && this.renderer.addText(this.cursor.x, this.cursor.y - 52 * this.scale,
          tierDef.name + '  ×' + tierDef.mult.toFixed(1), { color: '#ffd75e', size: 17, tier: true });
        this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(255,215,94,.85)', { r0: 10, r1: 78, life: 0.5, width: 3 });
      }
    }
    this.audio && this.audio.landing && this.audio.landing(tier.idx, crit, f.kind === 'gold');

    if (f.kind === 'resonance') this.triggerResonance();
    if (this.fx.sparkChance > 0 && (f.sparkDepth || 0) === 0 && this.rng() < this.fx.sparkChance) {
      this.spawnSpark(f.origin || { x: f.x1, y: f.y1 }, f.color, this.fx.sparkChain, 0);
    }

    // 웨이브
    if (this.waveCollected >= this.waveGoalValue) this.completeWave();
    void g;
  }

  // 같은 그릇에 연달아 꽂히는 숫자를 0.16초 단위로 묶어 '따라락' 한 덩어리로 띄운다.
  accrueText(f, value, crit, stage) {
    const key = f.color;
    let a = this.textAcc[key];
    if (!a) {
      a = this.textAcc[key] = { sum: 0, n: 0, crit: false, gold: false, x: f.x1, y: f.y1, t: 0 };
    }
    a.sum += value;
    a.n++;
    a.crit = a.crit || crit;
    a.gold = a.gold || f.kind === 'gold';
    // 위치는 최근 착지 쪽으로 조금씩 이동
    a.x += (f.x1 - a.x) * 0.35;
    a.y += (f.y1 - a.y) * 0.35;
    a.t = 0;
    void stage;
  }

  flushTexts(dt) {
    const keys = Object.keys(this.textAcc);
    if (keys.length === 0) return;
    const stage = this.stage();
    for (const key of keys) {
      const a = this.textAcc[key];
      a.t += dt;
      if (a.t < 0.16 && a.n < 7) continue;
      const col = COLORS[key];
      const ink = stage.idx === 1 ? col.dark : col.light;
      if (this.renderer && this.renderer.addText) {
        const size = 13 + Math.min(17, Math.log2(1 + a.sum / 9) * 4) + Math.min(7, a.n * 0.9);
        this.renderer.addText(
          a.x + (this.rng() - 0.5) * 62 * this.scale,
          a.y - (a.crit ? 40 : 18) * this.scale - this.rng() * 14 * this.scale,
          (a.crit ? 'CRIT ' : '+') + fmt(a.sum),
          {
            color: a.crit ? '#ffe27a' : (a.gold ? '#ffd75e' : ink),
            size: a.crit ? size * 1.45 : size,
            crit: a.crit,
            gold: a.gold,
            vx: (this.rng() - 0.5) * 30
          }
        );
      }
      delete this.textAcc[key];
    }
  }

  breakCombo() {
    if (this.combo === 0) return;
    this.combo = 0;
    this.comboTierIdx = 0;
    this.comboTimer = 0;
    this.lastLandingAt = this.t;
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(200,200,210,.5)', { r0: 26, r1: 6, life: 0.5, width: 2 });
      this.renderer.addText && this.renderer.addText(this.cursor.x, this.cursor.y - 34, '콤보 끊김', { color: '#b9c0cc', size: 13 });
    }
    this.audio && this.audio.comboBreak && this.audio.comboBreak();
  }

  feverNeed() {
    return 1 + 0.25 * this.feverCount;
  }

  startFever() {
    if (this.feverCount >= FEVER.maxPerRun) return;
    this.feverTime = this.fx.feverDur || 3.4;
    this.feverGauge = 0;
    this.feverCount++;
    if (this.renderer) {
      this.renderer.banner && this.renderer.banner('FEVER OVERDRIVE', '시간 정지 · 전 범위 흡입 · ×' + this.fx.feverMult.toFixed(1), '#ffd05e');
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(255,208,94,.9)', { r0: 20, r1: 340, life: 0.85, width: 8 });
    }
    this.audio && this.audio.fever && this.audio.fever();
  }

  endFever() {
    this.feverTime = 0;
    this.audio && this.audio.feverEnd && this.audio.feverEnd();
  }

  triggerResonance() {
    this.resonanceTime = SPECIAL.resonanceTime;
    if (this.renderer) {
      this.renderer.banner && this.renderer.banner('공명', '모든 가치 ×' + SPECIAL.resonanceMult + ' · 6초', '#9fe7ff');
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(159,231,255,.9)', { r0: 12, r1: 300, life: 0.9, width: 6 });
    }
    this.audio && this.audio.resonance && this.audio.resonance();
  }

  completeWave() {
    this.wave++;
    this.waveCollected = 0;
    this.waveGoalValue = waveGoal(this.wave, this.stage());
    if (this.waveBonuses < RUN.waveBonusMax) {
      this.waveBonuses++;
      this.time += RUN.waveBonus;
      if (this.renderer) {
        this.renderer.banner && this.renderer.banner('WAVE ' + (this.wave - 1) + ' CLEAR', '+' + RUN.waveBonus + '초 · 다음 웨이브', '#ffd75e');
        this.renderer.addConfetti && this.renderer.addConfetti(18);
      }
      this.audio && this.audio.wave && this.audio.wave();
    } else if (this.renderer) {
      this.renderer.banner && this.renderer.banner('WAVE ' + (this.wave - 1) + ' CLEAR', '보너스 시간은 여기까지', '#ffd75e');
      this.audio && this.audio.wave && this.audio.wave();
    }
    // 새 웨이브 물량 — 테이블 위에 한 번 더 쏟는다.
    this.pour(Math.round(16 + this.wave * 5), { wave: this.wave });
  }

  // ───────────────────────────────────────────────────────────── 특수 오브젝트
  shatterGiant(g, cause) {
    if (!g.alive) return;
    g.alive = false;
    this.giantsShattered++;
    const bonus = 2 + this.fx.giantFragments;
    this.spawnFragments(g.x, g.y, g.color, bonus);
    if (this.renderer) {
      this.renderer.addPop && this.renderer.addPop(g.x, g.y, COLORS[g.color].light, 26, 320);
      this.renderer.addRing && this.renderer.addRing(g.x, g.y, COLORS[g.color].glow, { r0: 8, r1: 92, life: 0.5, width: 5 });
      this.renderer.addText && this.renderer.addText(g.x, g.y - 22, '원석 파쇄!', { color: COLORS[g.color].light, size: 15 });
      if (cause === 'shock') this.renderer.shake && this.renderer.shake(6);
    }
    this.audio && this.audio.shatter && this.audio.shatter();
    this.grains = this.grains.filter((x) => x !== g);
  }

  spawnSpark(from, color, chain, depth) {
    if (!chain || chain <= 0) return 0;
    const radius = SPARK.radius * this.scale;
    const near = this.grains
      .filter((g) => g.alive && g.kind !== 'giant' && g.kind !== 'resonance' && g.color === color)
      .map((g) => ({ g, d: Math.hypot(g.x - from.x, g.y - from.y) }))
      .filter((o) => o.d <= radius)
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.max(1, chain >> 0));
    for (let i = 0; i < near.length; i++) {
      const target = near[i].g;
      this.sparks.push({
        t: SPARK.chainDelay * (i + 1),
        from: { x: i === 0 ? from.x : near[i - 1].g.x, y: i === 0 ? from.y : near[i - 1].g.y },
        target,
        color,
        depth
      });
    }
    return near.length;
  }

  updateEffects(dt) {
    // 충격파
    for (const s of this.shocks) s.t += dt;
    this.shocks = this.shocks.filter((s) => s.t < s.dur);

    // 스파크
    if (this.sparks.length) {
      const firing = [];
      for (const s of this.sparks) {
        s.t -= dt;
        if (s.t <= 0) firing.push(s);
      }
      if (firing.length) {
        this.sparks = this.sparks.filter((s) => s.t > 0);
        for (const s of firing) {
          if (!s.target || !s.target.alive) continue;
          if (this.renderer) this.renderer.addBolt && this.renderer.addBolt(s.from.x, s.from.y, s.target.x, s.target.y, COLORS[s.color].light);
          this.launchFrom(s.target, { x: s.target.x, y: s.target.y }, { sparkDepth: s.depth + 1 });
          if (this.fx.sparkDepth > s.depth && s.depth + 1 < 2 && this.rng() < 0.45) {
            this.spawnSpark({ x: s.target.x, y: s.target.y }, s.color, 2, s.depth + 1);
          }
        }
      }
    }
  }

  // ───────────────────────────────────────────────────────────────── 정령
  updateSpirits(dt) {
    if (this.spirits.length === 0) return;
    const t = this.table;
    const spd = SPIRIT.speed * this.scale * this.fx.spiritSpeed;
    for (const sp of this.spirits) {
      sp.retarget -= dt;
      if (sp.retarget <= 0 || !sp.target) {
        sp.retarget = 0.7 + this.rng() * 0.5;
        sp.target = this.pickSpiritTarget(sp);
      }
      if (sp.target) {
        const dx = sp.target.x - sp.x;
        const dy = sp.target.y - sp.y;
        const d = Math.hypot(dx, dy) || 1;
        sp.vx += (dx / d) * spd * SPIRIT.turn * dt;
        sp.vy += (dy / d) * spd * SPIRIT.turn * dt;
        if (d < 26 * this.scale) sp.retarget = 0;
      }
      // 사인파 방황 — 기계가 아니라 살아 있는 느낌
      sp.phase += dt * SPIRIT.bob * 2.2;
      sp.vx += Math.cos(sp.phase * 0.7) * 26 * dt;
      sp.vy += Math.sin(sp.phase) * 26 * dt;
      const v = Math.hypot(sp.vx, sp.vy);
      const lim = spd * 1.25;
      if (v > lim) { sp.vx = (sp.vx / v) * lim; sp.vy = (sp.vy / v) * lim; }
      sp.x = clamp(sp.x + sp.vx * dt, t.x + 10, t.x + t.w - 10);
      sp.y = clamp(sp.y + sp.vy * dt, t.y + 10, t.y + t.h - 10);
      sp.len = v;

      // 정령의 작은 소용돌이 (초당 발사 예산을 지킨다)
      sp.acc = (sp.acc || 0) + dt * (SPIRIT.rate + this.fx.spiritRate) * (this.feverTime > 0 ? 1.5 : 1);
      const allow = Math.floor(sp.acc);
      sp.acc -= allow;
      this.applyVortex(sp, dt, {
        radius: SPIRIT.radius * this.scale * (1 + (this.fx.spiritSpeed - 1) * 0.2),
        strength: (SPIRIT.strength / VORTEX.suction) * 1.0,
        mode: 'direct',
        spin: VORTEX.spin * 0.7,
        maxCapture: allow
      });
    }
  }

  pickSpiritTarget(sp) {
    let best = null;
    let bestScore = -1;
    const sample = Math.min(26, this.grains.length);
    for (let i = 0; i < sample; i++) {
      const g = this.grains[(this.rng() * this.grains.length) | 0];
      if (!g || !g.alive || g.kind === 'giant') continue;
      const d = Math.hypot(g.x - sp.x, g.y - sp.y);
      const score = 1 / (1 + d / 160);
      if (score > bestScore) { bestScore = score; best = g; }
    }
    return best;
  }

  // ───────────────────────────────────────────────────────────────── 비콘
  updateBeacons(dt) {
    const fx = this.fx;
    if (fx.beaconInterval > 0) {
      this.beaconTimer -= dt;
      if (this.beaconTimer <= 0) {
        this.beaconTimer = fx.beaconInterval;
        const t = this.table;
        this.beacons.push({
          x: t.x + 90 + this.rng() * Math.max(20, t.w - 180),
          y: t.y + 90 + this.rng() * Math.max(20, t.h - 180),
          t: 0,
          dur: BEACON.duration,
          radius: BEACON.radius * this.scale * fx.beaconRadius
        });
        this.audio && this.audio.beacon && this.audio.beacon();
      }
    }
    for (const b of this.beacons) {
      b.t += dt;
      this.applyVortex(b, dt, {
        radius: b.radius * (0.55 + 0.45 * (b.t / b.dur)),
        strength: (BEACON.pull / VORTEX.suction),
        mode: 'none',
        spin: 1.2
      });
      if (b.t >= b.dur) {
        // 터지면서 반경 안 알갱이를 한꺼번에 그릇으로 보낸다
        let n = 0;
        for (const g of this.grains) {
          if (n >= BEACON.burst) break;
          if (!g.alive || g.kind === 'giant') continue;
          if (Math.hypot(g.x - b.x, g.y - b.y) <= b.radius) {
            this.launchFrom(g, { x: g.x, y: g.y });
            n++;
          }
        }
        if (this.renderer) {
          this.renderer.addRing && this.renderer.addRing(b.x, b.y, 'rgba(120,220,255,.9)', { r0: 20, r1: b.radius, life: 0.6, width: 5 });
          this.renderer.addPop && this.renderer.addPop(b.x, b.y, '#9fe7ff', 20, 220);
        }
        this.audio && this.audio.beaconBurst && this.audio.beaconBurst();
      }
    }
    this.beacons = this.beacons.filter((b) => b.t < b.dur);
  }

  // ─────────────────────────────────────────────────────────────── 액티브 스킬
  canShock() {
    return this.fx.shockUnlock && this.mode === 'run' && (this.feverTime > 0 ? FEVER.shockFree : this.shockCd <= 0);
  }

  shockwave() {
    if (!this.canShock()) {
      this.audio && this.audio.deny && this.audio.deny();
      return { ok: false, reason: this.fx.shockUnlock ? 'cooldown' : 'locked' };
    }
    const c = this.cursor;
    const radius = this.fx.shockRadius * this.scale;
    this.shockCd = this.fx.shockCd;
    this.shocks.push({ x: c.x, y: c.y, t: 0, dur: SHOCK.duration, radius });
    // 대형 원석 파쇄 + 일반 알갱이 일부 즉시 발사
    let fired = 0;
    for (const g of [...this.grains]) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d > radius) continue;
      if (g.kind === 'giant') { this.shatterGiant(g, 'shock'); continue; }
      if (this.rng() < SHOCK.collectPush && fired < 40) {
        this.launchFrom(g, { x: g.x, y: g.y });
        fired++;
      } else {
        const k = 1 - d / radius;
        g.vx += ((g.x - c.x) / (d || 1)) * SHOCK.push * k * 0.6;
        g.vy += ((g.y - c.y) / (d || 1)) * SHOCK.push * k * 0.6;
      }
    }
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(c.x, c.y, 'rgba(255,240,210,.95)', { r0: 12, r1: radius, life: SHOCK.duration, width: 8 });
      this.renderer.addRing && this.renderer.addRing(c.x, c.y, 'rgba(255,190,120,.65)', { r0: 4, r1: radius * 0.7, life: SHOCK.duration * 0.8, width: 14 });
      this.renderer.shake && this.renderer.shake(9);
    }
    this.audio && this.audio.shock && this.audio.shock();
    return { ok: true, fired, radius };
  }

  updateShockCooldown(dt) {
    this.shockCd = Math.max(0, (this.shockCd || 0) - dt);
  }

  // ──────────────────────────────────────────────────────────────── 런 종료
  finishRun() {
    const stage = this.stage();
    if (this.mode === 'settle' && this.lastSummary) return this.lastSummary;
    this.ended = true;
    this.mode = 'settle';
    const grade = gradeFor(this.score, stage);
    const byColor = this.stageColors().map((c) => ({
      id: c.id, name: c.name, color: c.fill, count: 0
    }));
    // 호퍼별 집계
    for (const h of this.hoppers) {
      const row = byColor[h.i];
      if (row) row.count = h.count;
    }
    const summary = {
      stage: stage.id,
      stageName: stage.name,
      stageIdx: stage.idx,
      score: this.score,
      mana: Math.max(0, Math.round(this.score / RUN.manaDivisor)),
      collected: this.collected,
      launched: this.launched,
      dropped: this.dropped,
      crits: this.crits,
      gold: this.goldCollected,
      giants: this.giantsShattered,
      maxCombo: this.comboMax,
      waves: this.wave,
      waveBonuses: this.waveBonuses,
      bonusTime: this.waveBonuses * RUN.waveBonus,
      runTime: this.timeMax,
      feverCount: this.feverCount,
      rank: grade.rank,
      rankLabel: grade.label,
      rankColor: grade.color,
      ratio: grade.ratio,
      par: grade.par,
      byColor,
      best: false,
      at: Date.now ? Date.now() : 0
    };
    const prevBest = this.state.best[stage.id] || 0;
    if (this.score > prevBest) {
      this.state.best[stage.id] = this.score;
      summary.best = true;
    }
    this.state.mana += summary.mana;
    this.state.runs++;
    this.state.totalScore += this.score;
    this.state.totalCollected += this.collected;
    this.lastSummary = summary;
    this.flushTexts(1);
    this.audio && this.audio.settle && this.audio.settle(summary.rank);
    this.save();
    if (this.ui && this.ui.showSettlement) this.ui.showSettlement(summary);
    return summary;
  }

  // ─────────────────────────────────────────────────────────────── 구매/저장
  purchase(nodeId) {
    const node = NODE_BY_ID[nodeId];
    const check = canBuy(node, this.state.owned, this.state.mana);
    if (!check.ok) {
      this.audio && this.audio.deny && this.audio.deny();
      return { ok: false, reason: check.reason, node };
    }
    this.state.mana -= node.cost;
    this.state.owned.push(node.id);
    this.fx = computeEffects(this.state.owned);
    this.syncSpirits();
    this.audio && this.audio.buy && this.audio.buy(node);
    this.save();
    return { ok: true, node, effects: this.fx };
  }

  resetProgress() {
    this.state.mana = 0;
    this.state.owned = ['core_seed'];
    this.state.runs = 0;
    this.state.totalScore = 0;
    this.state.totalCollected = 0;
    this.state.best = {};
    this.state.stage = 'wood';
    this.fx = computeEffects(this.state.owned);
    this.mode = 'title';
    this.resetRunState();
    this.layout(this.viewW, this.viewH);
    this.save();
    return this.state;
  }

  save() {
    if (!this.storage) return false;
    try {
      this.storage.setItem('sssort.v13', JSON.stringify({
        v: 13,
        mana: this.state.mana,
        owned: this.state.owned,
        stage: this.state.stage,
        runs: this.state.runs,
        totalScore: this.state.totalScore,
        totalCollected: this.state.totalCollected,
        best: this.state.best,
        muted: this.state.muted,
        settings: this.state.settings
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  load() {
    if (!this.storage) return false;
    try {
      const raw = this.storage.getItem('sssort.v13');
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 13) return false;
      this.state.mana = Math.max(0, Number(data.mana) || 0);
      const owned = Array.isArray(data.owned) ? data.owned.filter((id) => NODE_BY_ID[id]) : [];
      if (owned.indexOf('core_seed') < 0) owned.unshift('core_seed');
      this.state.owned = [...new Set(owned)];
      this.state.stage = STAGE_BY_ID[data.stage] ? data.stage : 'wood';
      this.state.runs = Math.max(0, Number(data.runs) || 0);
      this.state.totalScore = Math.max(0, Number(data.totalScore) || 0);
      this.state.totalCollected = Math.max(0, Number(data.totalCollected) || 0);
      this.state.best = data.best && typeof data.best === 'object' ? data.best : {};
      this.state.muted = !!data.muted;
      this.state.settings = { fps: false, shake: true, ...(data.settings || {}) };
      this.fx = computeEffects(this.state.owned);
      this.syncSpirits();
      this.layout(this.viewW, this.viewH);
      return true;
    } catch (e) {
      return false;
    }
  }

  // ───────────────────────────────────────────────────────────── UI 보조 값
  comboInfo() {
    const tier = comboTier(this.combo, this.fx.comboCap);
    return {
      combo: this.combo,
      mult: tier.mult,
      name: tier.name,
      nextAt: tier.nextAt,
      time: Math.max(0, this.comboTimer),
      window: this.fx.comboWindow
    };
  }

  waveInfo() {
    return {
      wave: this.wave,
      need: this.waveGoalValue,
      have: this.waveCollected,
      pct: this.waveGoalValue ? Math.min(1, this.waveCollected / this.waveGoalValue) : 0
    };
  }

  timeInfo() {
    return { time: this.time, max: this.timeMax, warn: this.time <= RUN.warnTime, fever: this.feverTime };
  }

  hopperSnapshot() {
    return this.hoppers.map((h) => ({ i: h.i, x: h.x, y: h.y, w: h.w, count: h.count, color: h.color.id, fill: h.color.fill }));
  }

  stageUnlocked(stageId) {
    const st = STAGE_BY_ID[stageId];
    return !!st && st.idx <= this.fx.stageMax;
  }

  unlockedStages() {
    return STAGES.filter((s) => s.idx <= this.fx.stageMax);
  }

  availableNodes() {
    return this.state.owned;
  }
}

// QA/UI 공용 순수 함수
export function runTotal(summary) {
  if (!summary) return 0;
  return summary.score;
}

export function nextTierAt(combo, cap) {
  return comboTier(combo, cap).nextAt;
}

export { isUnlocked, gradeFor, fmt, GRADE_RANKS, RUN, COLORS, STAGES };
