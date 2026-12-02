// 쓱싹 분류대 v15 — 융합 시뮬레이션
//
// 이 파일은 화면(DOM/캔버스)을 전혀 모른다. renderer/audio/ui를 주입받아
// 연출만 시키고, 스스로는 '장비 · 콩알 · 공급 · 기믹 · 런 · 별자리'의 규칙만 굴린다.
// 그래서 test/qa.mjs가 Node에서 그대로 import해 수천 프레임을 돌려 볼 수 있다.
//
// v15의 네 축:
//   1) 장비 진화 — flick(젓가락/핀셋) → sweep(자석 주걱) → vortex(집게/스위퍼) → sonic(프리즘)
//   2) 지속 공급 — 상단 슈트가 제한 시간 동안 계속 콩알을 토한다
//   3) 기믹 콩알 — 모래시계/자석/폭탄/분열/황금/반동석
//   4) v14 계승 — 타임어택 · 잭팟 · 대왕 결정체 · 증강 카드

import {
  VERSION, RUN, VORTEX, FLICK, SWIPE, SUPPLY, COMBO, FEVER, SHOCK, SPARK, ECHO, SPIRIT, BEACON,
  SPECIAL, BOWL, BOSS, GIMMICKS, EQUIPMENT, gearFor, GEAR_MAX,
  AUGMENTS, AUGMENT_BY_ID, applyAugment,
  COLORS, STAGES, STAGE_BY_ID, NODE_BY_ID, GRADE_RANKS,
  RELICS, RELIC_BY_ID, RELIC_SLOTS_BASE, RELIC_SLOTS_MAX, RELIC_OFFER_BASE, relicEffects,
  RELIC_UNLOCK_RUNS, PINBALL, GATE, ROULETTE, HYBRID, SAVE_KEY, SAVE_VERSION, TABLE, BOWL_SLOTS,
  computeEffects, canBuy, isUnlocked, comboTier, waveGoal, stageMix, gradeFor, fmt, fmtCompact, nodeCost
} from './config.js?v=20261202v17';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 점과 선분 사이 거리 — 빠르게 지나간 커서가 콩알을 '스쳤는지' 판정한다.
const segDist = (px, py, x0, y0, x1, y1) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  if (l2 <= 1e-6) return Math.hypot(px - x0, py - y0);
  const u = clamp(((px - x0) * dx + (py - y0) * dy) / l2, 0, 1);
  return Math.hypot(px - (x0 + u * dx), py - (y0 + u * dy));
};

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
    this.chutes = [];
    this.cursor = { x: 640, y: 320, px: 640, py: 320, vx: 0, vy: 0, speed: 0, active: false };
    // pointer는 실제 마우스 위치 — 스치기 판정은 부드러운 커서가 아니라 이쪽 속도를 쓴다
    // (144Hz에서도 커서 보간에 속도가 깎이지 않게).
    this.pointer = { x: 640, y: 320, vx: 0, vy: 0, speed: 0 };
    this.prevPointer = { x: 640, y: 320 };
    this.pointerStep = 0;
    // v15.1 방향 스치기
    this.swipeCd = 0;
    this.swipeTravel = 0;
    this.swipeAim = null;
    this.swipeAimLog = null;
    this.swipes = 0;
    this.misses = 0;

    this.t = 0;
    this.mode = 'title';            // title | run | settle | tree
    this.lastSummary = null;
    this.nextId = 1;

    this.state = {
      v: SAVE_VERSION,
      mana: 0,
      owned: ['core_seed'],
      stage: 'wood',
      runs: 0,
      relics: [],
      relicSeen: [],
      rouletteSpins: 0,
      rouletteWins: 0,
      totalScore: 0,
      totalCollected: 0,
      best: {},
      augment: null,
      augmentsEver: [],
      jackpots: 0,
      bossKills: 0,
      gimmicks: 0,
      bumps: 0,
      gateHits: 0,
      muted: false,
      settings: { fps: false, shake: true }
    };
    this.fx = computeEffects(this.state.owned);
    this.gear = gearFor(this.fx.gearLevel);
    this.augmentOffer = null;
    this.relicOffer = null;
    this.rx = relicEffects(this.state.relics);
    this.resetRunState();
    this.layout(1280, 720);
    this.syncSpirits();
    this.applyStageGrainMix();
  }

  // ─────────────────────────────────────────────────────── v16 유물 수치
  syncRelics() {
    this.rx = relicEffects(this.state.relics);
    return this.rx;
  }

  relicSlots() {
    return Math.max(RELIC_SLOTS_BASE, Math.min(RELIC_SLOTS_MAX, this.fx.relicSlots || RELIC_SLOTS_BASE));
  }

  relicList() {
    return (this.state.relics || []).map((id) => RELIC_BY_ID[id]).filter(Boolean);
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

  // 현재 장비(진화 단계)
  tool() { return gearFor(this.fx ? this.fx.gearLevel : 1); }

  // ───────────────────────────────────────────────────────────────── 레이아웃
  // v17 — 화면의 92% 이상이 그대로 플레이 영역이다. 테두리 UI 띠가 없으므로
  // 캔버스 전체가 테이블이고, 그릇은 좌·우(5색이면 위) 벽에 매달린다.
  layout(w, h) {
    this.viewW = Math.max(360, w);
    this.viewH = Math.max(320, h);
    const s = clamp(Math.min(this.viewW / 1280, this.viewH / 720), 0.66, 1.5);
    this.scale = s;
    const pad = TABLE.pad * s;
    this.frame = { x: pad, y: pad, w: this.viewW - pad * 2, h: this.viewH - pad * 2 };
    this.layoutHoppers();
    this.layoutField();
    this.layoutChutes();
    this.layoutPinball();
    this.layoutGates();
    this.layoutCursorBounds();
    if (this.renderer && this.renderer.layout) this.renderer.layout(this);
  }

  // 벽 그릇을 뺀 실제 플레이 영역 — 콩알·커서는 이 안에서만 움직인다.
  layoutField() {
    const f = this.frame;
    const s = this.scale;
    const bw = TABLE.bowlW * s;
    const hasTop = (this.hoppers || []).some((h) => h.side === 'top');
    const left = f.x + bw * 1.02;
    const right = f.x + f.w - bw * 1.02;
    const top = f.y + (hasTop ? TABLE.bowlH * s * 1.06 : 10 * s);
    const bottom = f.y + f.h - 10 * s;
    this.table = { x: left, y: top, w: Math.max(120, right - left), h: Math.max(120, bottom - top) };
  }

  // ────────────────────────────── v16 물리 핀볼 범퍼 — 테이블 중하단 경로
  layoutPinball() {
    const t = this.table;
    const s = this.scale;
    const n = Math.max(0, Math.min(PINBALL.maxCount, Math.round(this.fx ? this.fx.pinballCount : PINBALL.baseCount)));
    const prev = this.bumpers || [];
    this.bumpers = [];
    if (!n) return;
    const y0 = t.y + t.h * PINBALL.rowY;
    for (let i = 0; i < n; i++) {
      this.bumpers.push({
        i,
        x: t.x + t.w * ((i + 0.5) / n),
        y: y0 + (n > 1 ? (i % 2 ? 34 : -26) * s : 0),
        r: PINBALL.radius * s,
        split: (this.fx ? this.fx.pinballSplit : PINBALL.splitBase) + (this.rx ? this.rx.splitAdd : 0),
        hit: prev[i] ? prev[i].hit || 0 : 0,
        phase: prev[i] ? prev[i].phase : this.rng() * TAU,
        spin: prev[i] ? prev[i].spin : (this.rng() < 0.5 ? -1 : 1)
      });
    }
  }

  // ─────────────────────── v16 배율 게이트(×2/×3/×5) — 그릇 줄 위를 왕복
  layoutGates() {
    const t = this.table;
    const s = this.scale;
    const n = Math.max(0, Math.min(GATE.maxCount, Math.round(this.fx ? this.fx.gateCount : 0)));
    const prev = this.gates || [];
    this.gates = [];
    if (!n) return;
    const y = t.y + 54 * s;
    for (let i = 0; i < n; i++) {
      const span = t.w * (0.30 - i * 0.045);
      this.gates.push({
        i,
        y: y + i * 26 * s,
        mult: (GATE.mults[i] || 2) + (this.fx ? this.fx.gateMultAdd || 0 : 0) + (this.rx ? this.rx.gateAdd : 0),
        w: GATE.width * s,
        center: t.x + t.w / 2,
        span,
        phase: prev[i] ? prev[i].phase : (i * 2.1 + this.rng() * 0.6),
        x: prev[i] ? prev[i].x : t.x + t.w / 2,
        speed: GATE.speed * (1 + i * 0.18) * (i % 2 ? -1 : 1),
        flash: 0
      });
    }
  }

  layoutCursorBounds() {
    const t = this.table;
    this.cursor.x = clamp(this.cursor.x, t.x, t.x + t.w);
    this.cursor.y = clamp(this.cursor.y, t.y, t.y + t.h);
  }

  layoutHoppers() {
    const colors = this.stageColors();
    const f = this.frame || this.table;
    const s = this.scale;
    const slots = BOWL_SLOTS[colors.length] || BOWL_SLOTS[2];
    const bw = TABLE.bowlW * s;
    const bh = TABLE.bowlH * s;
    const prevAll = this.hoppers || [];
    this.hoppers = colors.map((c, i) => {
      const prev = prevAll[i];
      const slot = slots[Math.min(i, slots.length - 1)];
      let x, y, mouthX, mouthY;
      if (slot.side === 'left') {
        x = f.x + bw * 0.50;
        y = f.y + f.h * slot.at;
        mouthX = x + bw * 0.44;
        mouthY = y;
      } else if (slot.side === 'right') {
        x = f.x + f.w - bw * 0.50;
        y = f.y + f.h * slot.at;
        mouthX = x - bw * 0.44;
        mouthY = y;
      } else {
        x = f.x + f.w * 0.5;
        y = f.y + bh * 0.52;
        mouthX = x;
        mouthY = y + bh * 0.40;
      }
      return {
        i, color: c, side: slot.side,
        x, y,
        w: slot.side === 'top' ? bw * 1.45 : bw,
        h: bh,
        mouthX, mouthY,
        count: prev ? prev.count : 0,
        total: prev ? prev.total || 0 : 0,
        level: prev ? prev.level : 0,
        goal: this.bowlGoal ? this.bowlGoal() : BOWL.baseGoal,
        pulse: 0,
        jackpotPulse: 0,
        ripple: prev ? prev.ripple || 0 : 0,
        fill: 0
      };
    });
  }

  // 상단 자동 슈트 — 후반 별자리에서만 열린다(기본 0개).
  layoutChutes() {
    const t = this.table;
    const s = this.scale;
    const n = Math.max(0, Math.min(4, Math.round(this.fx ? this.fx.supplyChutes : 0)));
    const colors = Math.max(1, this.stageColors().length);
    const prev = this.chutes || [];
    this.chutes = [];
    for (let i = 0; i < n; i++) {
      const x = t.x + t.w * ((i + 1) / (n + 1));
      this.chutes.push({
        i,
        x,
        mouthY: t.y + 26 * s,
        w: 62 * s,
        color: i % colors,
        acc: 0,
        phase: prev[i] ? prev[i].phase : this.rng() * TAU,
        pour: prev[i] ? prev[i].pour : 0,
        kick: 0
      });
    }
  }

  // 그릇 하나를 채우는 데 필요한 양
  bowlGoal() {
    const fx = this.fx || {};
    const wave = this.wave || 1;
    const base = BOWL.baseGoal + BOWL.goalPerWave * (wave - 1);
    return Math.max(6, Math.min(BOWL.maxGoal, Math.round(base * (fx.bowlGoalMul || 1))));
  }

  jackpotInfo() {
    return { mult: this.jackpotMult || 1, count: this.jackpotCount || 0 };
  }

  applyStageGrainMix() {
    this.layoutHoppers();
    this.layoutChutes();
  }

  // ───────────────────────────────────────────────────────────────── 커서/입력
  setPointer(x, y) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.cursor.active = true;
  }

  // 장비 반경(px). flick은 타격 반경, 나머지는 흡입 반경.
  toolRadius() {
    const tool = this.tool();
    const grow = tool.mode === 'vortex' || tool.mode === 'sonic' || tool.mode === 'sweep'
      ? 1 + VORTEX.radiusGrow * clamp(this.cursor.speed / VORTEX.radiusSpeedRef, 0, 1)
      : 1;
    const idle = this.cursor.speed < 40 ? (tool.mode === 'flick' ? 1 : VORTEX.idleRadius) : 1;
    const fever = this.feverTime > 0 ? FEVER.radiusMul : 1;
    return tool.radius * this.scale * (this.fx.gearRadiusMul || 1) * grow * idle * fever;
  }

  // v14 호환 이름
  vortexRadius() { return this.toolRadius(); }

  toolRate() {
    const tool = this.tool();
    return Math.max(0.5, tool.rate + (this.fx.gearRateAdd || 0));
  }

  launchRate() {
    const fever = this.feverTime > 0 ? FEVER.rateMul : 1;
    return Math.max(0.5, this.toolRate() * fever);
  }

  flickRate() { return this.launchRate() * FLICK.holdRateMul; }

  // ────────────────────────────────────────────────────────────────── 런 시작
  startRun(stageId) {
    const stage = STAGE_BY_ID[stageId || this.state.stage];
    if (!stage) return { ok: false, reason: 'unknown-stage' };
    if (stage.idx > this.fx.stageMax) return { ok: false, reason: 'locked', stage };
    this.state.stage = stage.id;
    this.fx = computeEffects(this.state.owned);
    if (this.state.augment) applyAugment(this.fx, this.state.augment);
    this.gear = gearFor(this.fx.gearLevel);
    this.resetRunState();
    this.layout(this.viewW, this.viewH);
    this.applyStageGrainMix();
    this.syncSpirits();
    this.mode = 'run';
    this.timeMax = this.fx.time + (stage.timeAdd || 0);
    this.time = this.timeMax;
    this.wave = 1;
    this.waveGoalValue = waveGoal(1, stage, this.supplyRateNow());
    this.hoppers.forEach((h) => { h.goal = this.bowlGoal(); h.count = 0; h.level = 0; });
    this.sonicTimer = this.fx.sonicCd;
    // 런 시작 직후 포인터가 순간이동한 것으로 오인하지 않게
    this.prevPointer = { x: this.pointer.x, y: this.pointer.y };
    this.pointerStep = 0;
    this.swipeTravel = 0;
    this.swipeCd = 0;
    // v17 — 위 슈트 대신 테이블 전체에 콩알 무더기를 흩뿌린다.
    this.pourRun();
    this.batchTimer = SUPPLY.batchDelay;
    this.supplyAcc = 0;
    this.supplyBurstTimer = SUPPLY.burstEvery * 0.5;
    this.audio && this.audio.start && this.audio.start();
    this.audio && this.audio.gear && this.audio.gear(this.gear.lvl);
    this.renderer && this.renderer.clearFX && this.renderer.clearFX();
    this.save();
    return { ok: true, stage, gear: this.gear };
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
    this.swings = [];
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
    // ── v14: 잭팟 · 보스
    this.boss = null;
    this.bossKills = 0;
    this.jackpotMult = 1;
    this.jackpotCount = 0;
    this.bossRain = [];
    this.lastBossWave = 0;
    this.bossSpawned = 0;
    // ── v15: 장비 손맛 · 지속 공급 · 기믹
    this.flickCd = 0;
    this.flickHeld = false;
    this.flickCountRun = 0;
    this.swipeCd = 0;
    this.swipeTravel = 0;
    this.swipeAim = null;
    this.swipeAimLog = null;
    this.swipes = 0;
    this.misses = 0;
    this.swipeHitRun = 0;
    this.onboardTimer = 0;
    this.supplyAcc = 0;
    this.supplyBurstTimer = SUPPLY.burstEvery;
    this.supplySpawned = 0;
    this.sonicTimer = this.fx ? this.fx.sonicCd : 4.6;
    this.hourglassTotal = 0;
    this.gimmickCount = { hourglass: 0, magnet: 0, bomb: 0, split: 0, stone: 0, gold: 0 };
    this.timeFrozen = 0;
    // ── v16: 유물 · 핀볼 · 게이트 · 룰렛
    this.relicPulses = [];
    this.bumpHits = 0;
    this.gateHits = 0;
    this.gateMultSum = 0;
    this.bossRelics = [];
    this.rouletteUsed = false;
    this.rouletteResult = null;
    this.settled = false;
    this.masterBonus = 1;
    this.relicStreak = {};
    this.singleSwipeHits = 0;
    // ── v17: 히트스톱 · 타겟팅 · 무더기 공급 · 분열 범퍼
    this.hitstop = 0;
    this.target = null;
    this.batchTimer = SUPPLY.batchDelay;
    this.splitEvents = 0;
    this.ripples = [];
    this.syncRelics();
  }

  // 지금 이 순간의 실효 공급(알/초) — 스테이지 보정 + '홍수' 유물 포함.
  supplyRateNow() {
    const stage = this.stage();
    let r = (this.fx.supplyRate || SUPPLY.baseRate) * (1 + (stage.idx - 1) * SUPPLY.ratePerStage);
    if (this.rx && this.rx.floodMul > 1 && this.grains.length >= this.rx.tableAt) r *= this.rx.floodMul;
    return r;
  }

  syncSpirits() {
    const want = this.fx ? this.fx.spirits : 0;
    while (this.spirits.length < want) this.spirits.push(this.makeSpirit(this.spirits.length));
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

  // ─────────────────────────────────────────────────────── v17 붓기(무더기)
  // 테이블 전체에 무더기를 고르게 흐트러뜨린다 — 한구석에 몰리지 않는다.
  pour(n, opts = {}) {
    const t = this.table;
    const s = this.scale;
    const margin = 44 * s;
    const left = n || 0;
    if (left <= 0) return 0;
    const piles = Math.max(2, Math.min(7, Math.round(left / 6)));
    const order = [];
    for (let i = 0; i < piles; i++) order.push(i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const swap = order[i]; order[i] = order[j]; order[j] = swap;
    }
    let poured = 0;
    for (let p = 0; p < piles && poured < left; p++) {
      const slot = order[p];
      const fxp = (slot + 0.5 + (this.rng() - 0.5) * 0.55) / piles;
      const cx = t.x + margin + clamp(fxp, 0.02, 0.98) * Math.max(20, t.w - margin * 2);
      const cy = t.y + margin + (0.12 + this.rng() * 0.74) * Math.max(20, t.h - margin * 2);
      const pileN = Math.min(left - poured, Math.max(2, Math.round(left / piles) + Math.floor(this.rng() * 4) - 1));
      const spread = (16 + this.rng() * 26) * s;
      for (let k = 0; k < pileN; k++) {
        if (this.grains.length >= RUN.maxGrains) break;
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

  // v17 — 위 슈트 대신 테이블 전체에 콩알 무더기를 흩뿌린다.
  pourRun() {
    const stage = this.stage();
    const n = Math.max(8, Math.round(stage.drop * 0.9));
    this.pour(n, { fresh: false });
    this.scatterFlash = 1;
    if (this.renderer && this.renderer.shake) this.renderer.shake(3);
    return n;
  }

  // 다음 무더기 크기 — 별자리 공급 노드가 키운다.
  batchSize() {
    const st = this.stage();
    const mul = (this.fx.supplyMul || 1) * (1 + (st.idx - 1) * SUPPLY.ratePerStage);
    return Math.max(5, Math.round(st.drop * SUPPLY.batchRatio * mul));
  }

  // 기믹 확률표 — 앞에서부터 누적해서 뽑는다. 모두 0이면 일반 콩알.
  pickKind() {
    const st = this.stage();
    const fx = this.fx;
    // v15.2 — '기믹 공명·기믹 코어'의 gimmickMul이 실제 등장률에도 적용된다.
    const gm = fx.gimmickMul || 1;
    const table = [
      ['stone', fx.stoneChance * gm],
      ['bomb', fx.bombChance * gm],
      ['magnet', fx.magnetChance * gm],
      ['split', fx.splitChance * gm],
      ['hourglass', fx.hourglassChance * gm],
      ['gold', fx.goldChance * gm + (st.special.gold || 0)],
      ['giant', st.idx >= 2 ? fx.giantChance + (st.special.giant || 0) : 0],
      ['resonance', fx.resonance && st.idx >= 3 ? (st.special.resonance || 0) + SPECIAL.resonanceChance : 0]
    ];
    const r = this.rng();
    let acc = 0;
    for (const [kind, p] of table) {
      if (!(p > 0)) continue;
      acc += p;
      if (r < acc) return kind;
    }
    return 'grain';
  }

  spawnGrain(x, y, opts = {}) {
    const st = this.stage();
    const t = this.table;
    const s = this.scale;
    const color = opts.color != null ? opts.color : stageMix(st, this.rng);
    const kind = opts.kind || (opts.kindless ? 'grain' : this.pickKind());
    const col = COLORS[color] || COLORS[0];
    let r = col.radius * s * (1.05 + this.rng() * 0.24);   // v17 — 한 알이 또렷하게 보이도록 살짝 키웠다
    if (kind === 'giant') r = SPECIAL.giantRadius * s;
    if (kind === 'resonance') r = 9.2 * s;
    if (kind === 'gold') r *= 0.92;
    if (kind === 'stone') r = GIMMICKS.stone.radius * s;
    if (kind === 'hourglass' || kind === 'magnet' || kind === 'bomb' || kind === 'split') r = 9.4 * s;
    const g = {
      id: this.nextId++,
      x: clamp(x, t.x + r, t.x + t.w - r),
      y: clamp(y, t.y + r, t.y + t.h - r),
      vx: opts.vx != null ? opts.vx : (this.rng() - 0.5) * 30,
      vy: opts.vy != null ? opts.vy : (this.rng() - 0.5) * 30,
      color,
      kind,
      r,
      angle: this.rng() * TAU,
      spin: (this.rng() - 0.5) * 5,
      charge: 0,
      alive: true,
      born: this.t,
      fresh: !!opts.fresh,
      seed: this.rng()
    };
    this.grains.push(g);
    return g;
  }

  // 슈트에서 한 알 — 화면 위쪽 구멍에서 떨어진다.
  spawnFromChute(chute) {
    if (!this.chutes.length) return null;
    const ch = chute || this.chutes[(this.rng() * this.chutes.length) | 0];
    const s = this.scale;
    const stage = this.stage();
    const color = ch.color != null ? ch.color % Math.max(1, this.stageColors().length) : stageMix(stage, this.rng);
    const g = this.spawnGrain(
      ch.x + (this.rng() - 0.5) * SUPPLY.spawnSpread * s,
      ch.mouthY + 6 * s,
      { color, kind: this.pickKind(), vy: SUPPLY.dropSpeed * s, vx: (this.rng() - 0.5) * 40 * s, fresh: true }
    );
    ch.pour = 1;
    ch.kick = 1;
    this.supplySpawned++;
    this.dropped++;
    return g;
  }

  spawnFragments(x, y, color, n) {
    const count = Math.max(1, n | 0);
    for (let i = 0; i < count; i++) {
      const a = this.rng() * TAU;
      const sp = (140 + this.rng() * 320) * this.scale;
      const t = this.table;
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
      g.x = clamp(g.x, t.x + g.r, t.x + t.w - g.r);
      g.y = clamp(g.y, t.y + g.r, t.y + t.h - g.r);
      this.grains.push(g);
    }
  }

  // ────────────────────────────────────────────────────────────────── 업데이트
  update(dt) {
    const real = clamp(dt || 0.016, 0.001, 0.05);
    let d = real;
    // v17 — 착지·발사 순간의 미세 히트스톱. 움직임만 잠깐 늦추고 시계는 정확히 간다.
    if (this.hitstop > 0) {
      const used = Math.min(this.hitstop, real);
      this.hitstop -= used;
      d = Math.max(0.0012, real - used * 0.82);
    }
    this.realDt = real;
    this.t += real;
    this.updateCursor(d);
    if (this.mode === 'run') this.updateRun(d);
    else this.updateIdle(d);
    this.updateFlight(d);
    this.updateEffects(d);
  }

  updateCursor(dt) {
    const c = this.cursor;
    const p = this.pointer;
    const pdx = p.x - this.prevPointer.x;
    const pdy = p.y - this.prevPointer.y;
    p.vx = pdx / dt;
    p.vy = pdy / dt;
    p.speed = Math.hypot(p.vx, p.vy);
    this.pointerStep = Math.hypot(pdx, pdy);
    this.prevPointer = { x: p.x, y: p.y };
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
    for (const g of this.grains) {
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= Math.exp(-3 * dt);
      g.vy *= Math.exp(-3 * dt);
      g.angle += g.spin * dt * 0.4;
    }
  }

  updateRun(dt) {
    const tdt = this.realDt || dt;
    this.runTime += tdt;
    const fx = this.fx;
    const tool = this.gear || this.tool();
    if (this.runTime > RUN.maxRunTime && !this.ended) { this.ended = true; this.finishRun(); return; }

    // ── 시간
    if (this.feverTime > 0) {
      this.feverTime = Math.max(0, this.feverTime - tdt);
      if (this.feverTime === 0) this.endFever();
    } else if (!this.ended) {
      this.time -= tdt;
      if (!this.warned && this.time <= RUN.warnTime) {
        this.warned = true;
        this.renderer && this.renderer.banner && this.renderer.banner('5', '', '#ff6b57');
        this.audio && this.audio.warn && this.audio.warn();
      }
      if (this.time <= 0) {
        this.time = 0;
        if (this.ending === 0) this.ending = RUN.overspillGrace;
      }
    }

    if (this.ending > 0 && !this.ended) {
      this.ending -= tdt;
      if (this.flying.length === 0 || this.ending <= 0) {
        this.ended = true;
        this.finishRun();
        return;
      }
    }

    // ── 지속 공급 — 시간이 남아 있는 한 슈트는 멈추지 않는다.
    if (!this.ended) this.updateSupply(dt);

    // ── v15.1 방향 스치기 — 모든 장비가 공통으로 쓰는 분류 입력
    this.flickCd = Math.max(0, this.flickCd - dt);
    this.updateSwipe(dt);

    // ── 장비별 보너스 손맛
    if (tool.mode === 'sweep') {
      // 자석 주걱: 발사 없이 알갱이를 커서 쪽으로 끌어당긴다.
      this.updateSweep(dt, tool);
    } else if (tool.mode === 'vortex' || tool.mode === 'sonic') {
      const R = this.toolRadius();
      this.applyVortex(this.cursor, dt, {
        radius: R,
        strength: fx.suctionMul,
        mode: 'orbit',
        spin: VORTEX.spin * fx.spinMul
      });
      if (fx.magnet > 0) this.applyMagnet(R * fx.magnet, dt);
      this.updateOrbit(dt);
      this.launchAcc += dt * this.launchRate();
      let guard = 0;
      while (this.launchAcc >= 1 && this.orbiting.length > 0 && guard++ < 80) {
        const o = this.orbiting.shift();
        this.launchFrom(o.grain, { x: o.grain.x, y: o.grain.y });
        this.launchAcc -= 1;
      }
      if (this.launchAcc > 2) this.launchAcc = 2;
    }

    // ── 프리즘 음파 — 한 색을 통째로 정렬한다.
    if (tool.mode === 'sonic' && !this.ended) {
      this.sonicTimer -= dt;
      if (this.sonicTimer <= 0) {
        this.sonicTimer = Math.max(1.2, fx.sonicCd);
        this.sonicPulse();
      }
    }

    this.updateEchoes(dt);
    this.updateSpirits(dt);
    this.updateBeacons(dt);
    this.updateBoss(dt);

    if (this.bossRain.length) {
      for (const r of this.bossRain) r.t -= dt;
      const ready = this.bossRain.filter((r) => r.t <= 0);
      if (ready.length) {
        this.bossRain = this.bossRain.filter((r) => r.t > 0);
        for (const r of ready) {
          if (this.grains.length < RUN.maxGrains) this.launchFrom(r.grain, { x: r.grain.x, y: r.grain.y });
        }
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.breakCombo();
    } else if (fx.feverUnlock && this.feverTime <= 0) {
      this.feverGauge = Math.max(0, this.feverGauge - FEVER.drain * dt);
    }

    if (this.resonanceTime > 0) this.resonanceTime = Math.max(0, this.resonanceTime - dt);

    this.updatePinball(dt);
    this.updateGates(dt);
    if (this.relicPulses && this.relicPulses.length) {
      for (const p of this.relicPulses) p.t += dt;
      this.relicPulses = this.relicPulses.filter((p) => p.t < p.life);
    }
    this.shockCd = Math.max(0, this.shockCd - dt);
    for (const h of this.hoppers) {
      h.pulse = Math.max(0, h.pulse - dt * 3.2);
      h.ripple = Math.max(0, (h.ripple || 0) - dt * 4.2);
      h.jackpotPulse = Math.max(0, (h.jackpotPulse || 0) - dt * 1.6);
      h.fill = h.goal ? Math.min(1, h.count / h.goal) : 0;
    }
    for (const ch of this.chutes) {
      ch.pour = Math.max(0, (ch.pour || 0) - dt * 2.4);
      ch.kick = Math.max(0, (ch.kick || 0) - dt * 1.8);
    }

    this.maxOnTableSeen = Math.max(this.maxOnTableSeen, this.grains.length + this.orbiting.length + this.flying.length);
    this.flushTexts(dt);
    this.stepGrains(dt);

    if (this.grains.length > 0 && this.grains.some((g) => !g.alive)) {
      this.grains = this.grains.filter((g) => g.alive);
    }
    if (this.swings.length) {
      for (const sw of this.swings) sw.t += dt;
      this.swings = this.swings.filter((sw) => sw.t < sw.life);
    }
  }

  // ───────────────────────────────────────────────────── 지속 공급 시스템
  tableFloor() {
    const stage = this.stage();
    return Math.max(RUN.minTable, Math.round(stage.drop * SUPPLY.floorRatio * (1 + (this.fx.supplyFloor || 0))));
  }

  // v17 무더기 공급 — 테이블이 비면 '준비된 무더기'를 뿌린다.
  // 무더기는 공급 속도만큼 저금되었다가 한 번에 깔리기 때문에,
  // 빨리 치우는 만큼 테이블이 마르고, 느리면 테이블이 쌓인다.
  // (자동 슈트는 후반 별자리 해금 시 위에서 보조로만 흐른다.)
  updateSupply(dt) {
    if (this.chutes && this.chutes.length) {
      let rate = this.supplyRateNow() * 0.32;
      if (this.grains.length > SUPPLY.maxTable) rate = 0;
      this.supplyAcc += dt * rate;
      let guard = 0;
      while (this.supplyAcc >= 1 && guard++ < 12) {
        this.supplyAcc -= 1;
        this.spawnFromChute();
      }
    }
    const size = this.batchSize();
    this.refillAcc = Math.min(size, (this.refillAcc || 0) + dt * this.refillRate());
    const live = this.grains.length;
    if (live > this.tableFloor()) return;
    if (this.refillAcc < size) return;
    if (live + size > RUN.maxGrains) return;
    this.refillAcc -= size;
    this.pour(size, { fresh: true });
    for (const ch of this.chutes) ch.kick = 1;
  }

  // 초당 몇 알이 '저금'되는가 — 스테이지·별자리·유물이 키운다.
  refillRate() {
    const st = this.stage();
    const fx = this.fx || {};
    const base = (fx.supplyRate || SUPPLY.baseRate) / SUPPLY.baseRate;
    return Math.max(1.5, SUPPLY.baseRate * base * (0.62 + (st.idx - 1) * 0.22));
  }

  // ────────────────────────────────────── v15.1 방향 스치기(스와이프) 분류
  // Lv.1~3은 스친 방향의 그릇으로 보내고, 틀린 그릇이면 튕겨 돌아온다.
  // Lv.4부터는 자동 선별 — 방향과 무관하게 각자 자기 색 그릇으로 날아간다.
  autoSelect() {
    const tool = this.gear || this.tool();
    return !!((tool && tool.auto) || (this.fx && this.fx.gearLevel >= SWIPE.autoLevel));
  }

  swipeCount() {
    const tool = this.gear || this.tool();
    const base = tool && tool.swipeCount ? tool.swipeCount : 1;
    const bonus = Math.max(0, (this.fx && this.fx.flickCount ? this.fx.flickCount : 1) - 1);
    const relic = (this.rx && this.rx.swipeAdd) || 0;
    return Math.max(1, Math.min(SWIPE.maxPerSwipe, Math.round(base + bonus + relic)));
  }

  // 스치기 방향(각도)을 그릇의 입구까지 연장해 '어느 벽 그릇으로 보내는가'를 본다.
  // v17 — 그릇이 좌·우·위 벽에 떨어져 있으므로 아래로만 긋는 제한이 없다.
  aimBowl(x, y, vx, vy) {
    if (!this.hoppers || !this.hoppers.length) return null;
    const sp = Math.hypot(vx || 0, vy || 0);
    if (sp < 0.001) return null;
    const ang = Math.atan2(vy, vx);
    let best = null;
    for (const h of this.hoppers) {
      const dx = h.mouthX - x;
      const dy = h.mouthY - y;
      const dist = Math.hypot(dx, dy) || 1;
      const diff = Math.abs(((Math.atan2(dy, dx) - ang + Math.PI * 3) % TAU) - Math.PI);
      if (!best || diff < best.off) {
        best = { hop: h, index: h.i, px: x + Math.cos(ang) * dist, py: y + Math.sin(ang) * dist, off: diff, dist };
      }
    }
    return best;
  }

  // 특정 그릇이 스치기 방향과 얼마나 어긋나는가(라디안)
  bowlAim(x, y, vx, vy, hop) {
    if (!hop) return Math.PI;
    const ang = Math.atan2(vy || 0, vx || 0);
    const dx = hop.mouthX - x;
    const dy = hop.mouthY - y;
    return Math.abs(((Math.atan2(dy, dx) - ang + Math.PI * 3) % TAU) - Math.PI);
  }

  // 조준이 유효한가 — 그릇 하나를 똑바로 향한 손놀림
  swipeValid(aim) {
    return !!aim && aim.off <= (SWIPE.maxOffAxis * Math.PI) / 180;
  }

  // 커서 아래에서 가장 먼저 잡힐 콩알 → 화면의 링 + 목표 그릇 화살표
  updateTarget() {
    this.target = null;
    if (this.mode !== 'run' || this.ended) return;
    const c = this.cursor;
    const R = this.toolRadius() * 1.02;
    let best = null;
    let bd = Infinity;
    for (const g of this.grains) {
      if (!g.alive || (g.cool || 0) > 0 || g.kind === 'stone') continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d <= R && d < bd) { bd = d; best = g; }
    }
    if (!best) return;
    const hop = this.hoppers[Math.min(best.color, this.hoppers.length - 1)];
    this.target = { g: best, hop, d: bd, r: R, color: best.color };
  }

  updateSwipe(dt) {
    const p = this.pointer;
    const s = this.scale;
    this.swipeCd = Math.max(0, this.swipeCd - dt);

    // 조준 표시 — 움직이는 동안 '지금 내가 어느 벽 그릇을 향해 긋는지'를 상시 보여준다.
    if (this.mode === 'run' && !this.ended && p.speed > SWIPE.showSpeed * s) {
      const aim = this.aimBowl(p.x, p.y, p.vx, p.vy);
      this.swipeAim = aim ? {
        index: aim.index,
        angle: Math.atan2(p.vy, p.vx),
        px: aim.px,
        py: aim.py,
        off: aim.off,
        ok: this.swipeValid(aim),
        color: aim.hop.color.id,
        glow: aim.hop.color.glow || aim.hop.color.fill,
        auto: this.autoSelect(),
        t: this.t
      } : null;
    } else {
      this.swipeAim = null;
    }
    this.updateTarget();

    if (this.mode !== 'run' || this.ended) { this.swipeTravel = 0; return; }
    this.swipeTravel += this.pointerStep || 0;
    // 창 이동·화면 밖 복귀처럼 순간이동한 프레임은 판정하지 않는다.
    if ((this.pointerStep || 0) > 160 * s) { this.swipeTravel = 0; return; }
    if (this.swipeCd > 0) return;
    if (p.speed < SWIPE.minSpeed * s) return;
    if (this.swipeTravel < SWIPE.minTravel * s) return;
    // 한 번의 손놀림은 한 번만 판정한다.
    this.swipeTravel = 0;
    const fromX = p.x - p.vx * dt;
    const fromY = p.y - p.vy * dt;
    this.swipeAt(p.x, p.y, p.vx, p.vy, { fromX, fromY });
  }

  // 방향 스치기 한 번 — 실제 분류 판정/발사
  swipeAt(x, y, vx, vy, opts = {}) {
    if (this.mode !== 'run' || this.ended) return 0;
    const s = this.scale;
    const speed = Math.hypot(vx || 0, vy || 0);
    if (speed < SWIPE.minSpeed * s) return 0;
    if (this.swipeCd > 0 && !opts.force) return 0;
    const aim = this.aimBowl(x, y, vx, vy);
    if (!aim) return 0;
    const dir = Math.atan2(vy, vx);
    // 위로 긋거나 너무 누운 손놀림은 '보내기'가 아니다 — 조준 표시도 회색으로 남는다.
    if (!this.swipeValid(aim)) return 0;

    const R = this.toolRadius() * (1 + Math.min(0.5, speed / (SWIPE.minSpeed * 5)));
    const x0 = opts.fromX == null ? this.cursor.px : opts.fromX;
    const y0 = opts.fromY == null ? this.cursor.py : opts.fromY;
    const hits = [];
    for (const g of this.grains) {
      if (!g.alive || (g.cool || 0) > 0) continue;
      const d = segDist(g.x, g.y, x0, y0, x, y);
      if (d <= R) hits.push({ g, d });
    }
    hits.sort((a, b) => a.d - b.d);

    const quota = this.swipeCount();
    const auto = this.autoSelect();
    const launchedFlights = [];
    // 수동 분류: 커서 끝에 닿은 첫 콩알이 이번 손놀림의 '대상 색'이다.
    // 같은 손놀림에 걸린 다른 색은 옆으로 밀려나기만 하고, 분류로 세지 않는다.
    const lead = hits.find((h) => h.g.kind !== 'stone' && h.g.kind !== 'giant');
    const leadColor = lead ? lead.g.color : -1;
    let correct = 0, wrong = 0, stones = 0, used = 0;
    for (const { g } of hits) {
      if (used >= quota) break;
      if (!auto && leadColor >= 0 && g.kind !== 'stone' && g.kind !== 'giant' && g.color !== leadColor) {
        // 스친 다른 색은 살짝 밀려나기만 한다.
        const dx = g.x - x;
        const dy = g.y - y;
        const d = Math.hypot(dx, dy) || 1;
        g.vx += (dx / d) * 150 * s;
        g.vy += (dy / d) * 150 * s;
        continue;
      }
      used++;
      if (g.kind === 'stone') {
        // 반동석은 어느 방향으로든 쳐내면 갈라져 황금 콩이 된다.
        this.shatterStone(g);
        stones++;
        continue;
      }
      if (g.kind === 'giant') {
        // 대왕 결정체는 세 번 정도 스쳐야 갈라진다.
        g.charge = (g.charge || 0) + 0.52;
        if (g.charge >= SPECIAL.giantCharge) this.shatterGiant(g, 'swipe');
        continue;
      }
      const own = this.hoppers[Math.min(g.color, this.hoppers.length - 1)];
      let bad = false;
      if (!auto && own && aim.hop !== own) {
        // 정타 방향과 그릇 방향이 비슷하면 플레이어 편으로 정분류(손이 미끄러진 것).
        const ownOff = this.bowlAim(x, y, vx, vy, own);
        bad = (ownOff - aim.off) >= (SWIPE.ambiguousDeg * Math.PI) / 180;
      }
      // 장비 레벨이 오를수록 발사 속도도 빨라진다.
      const speedMul = 1 + ((this.gear ? this.gear.lvl : 1) - 1) * 0.14;
      if (bad) {
        const fl = this.launchFrom(g, { x: g.x, y: g.y }, { hop: aim.hop, wrong: true, swipe: true, flick: true, speedMul });
        if (fl) launchedFlights.push(fl);
        wrong++;
      } else {
        const fl = this.launchFrom(g, { x: g.x, y: g.y }, { hop: own, swipe: true, flick: true, speedMul });
        if (fl) launchedFlights.push(fl);
        correct++;
      }
    }

    // v16 '고요한 작업대' — 이번 손놀림에 딱 한 알만 보냈다면 그 알을 크게 만든다.
    if (launchedFlights.length === 1) {
      launchedFlights[0].single = true;
      this.singleSwipeHits = (this.singleSwipeHits || 0) + 1;
    }

    this.swipes++;
    this.swipeHitRun += correct + wrong + stones;
    this.swipeCd = clamp(SWIPE.cooldownMul / Math.max(0.5, this.toolRate()), SWIPE.cooldownMin, SWIPE.cooldownMax) * ((this.rx && this.rx.cdMul) || 1);
    this.swings.push({ x, y, angle: dir, t: 0, life: FLICK.swipeLife, power: 1, aim: aim.index, correct, wrong });
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(x, y, wrong ? 'rgba(255,150,110,.7)' : (aim.hop.color.glow || 'rgba(255,240,200,.8)'), { r0: R * 0.18, r1: R * 0.92, life: 0.22, width: 2 });
      if (correct + wrong + stones > 0) this.renderer.addPop && this.renderer.addPop(x, y, aim.hop.color.fill, Math.min(10, 3 + correct), 90);
    }
    this.audio && this.audio.swipe && this.audio.swipe(correct + wrong + stones, wrong > 0);
    // v17 — 발사 순간 미세 히트스톱 + 화면 흔들림(많이 보낼수록 강하게)
    if (correct > 0) {
      if (correct >= 3 && this.hitstop <= 0 && this.t - (this.lastSwipeHit || 0) > 0.14) {
        this.lastSwipeHit = this.t;
        this.hitstop = Math.max(this.hitstop, RUN.hitstop);
      }
      if (this.renderer && this.renderer.shake) this.renderer.shake(Math.min(4, 0.8 + correct * 0.6));
    }
    this.swipeAimLog = { index: aim.index, correct, wrong, stones, at: this.t };
    return correct + wrong + stones;
  }

  // 오분류 — 그릇 테두리에 튕겨 테이블로 돌아온다. 분류되지 않으므로 점수도 없다.
  bounceOff(f) {
    const s = this.scale;
    const t = this.table;
    const g = f.grain;
    const hop = f.hop;
    if (g) {
      g.alive = true;
      g.orbit = false;
      g.charge = 0;
      g.x = clamp((hop ? hop.mouthX : f.x1) + (this.rng() - 0.5) * 34 * s, t.x + g.r, t.x + t.w - g.r);
      g.y = t.y + t.h - 16 * s;
      g.vx = (this.rng() - 0.5) * 2 * SWIPE.bounce.side * s;
      g.vy = -SWIPE.bounce.up * s * (0.85 + this.rng() * 0.3);
      g.cool = SWIPE.beanCool;
      this.grains.push(g);
      this.renderer && this.renderer.addPop && this.renderer.addPop(g.x, g.y, COLORS[g.color] ? COLORS[g.color].fill : '#ffb08a', 10, 180);
    }
    this.misses++;
    const hadCombo = this.combo > 0;
    this.combo = 0;
    this.comboTierIdx = 0;
    this.comboTimer = 0;
    this.flickCountRun += 1;
    if (this.renderer) {
      this.renderer.addText && this.renderer.addText(f.x1, f.y1 - 14 * s, 'MISS', { color: '#ff9a7c', size: 15, crit: true });
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1, 'rgba(255,130,100,.85)', { r0: 6, r1: 34, life: 0.34, width: 3 });
    }
    this.audio && this.audio.miss && this.audio.miss(hadCombo);
  }

  // ─────────────────────────────────────────────────────── 자석 주걱(끌어당김)
  // 스치기 판정은 공통 입력이 맡고, 주걱은 그 주변을 자석처럼 당기는 보너스만 준다.
  updateSweep(dt, tool) {
    void tool;
    const R = this.toolRadius();
    const c = this.cursor;
    const move = Math.min(1, c.speed / (SWIPE.minSpeed * this.scale));
    if (move < 0.06) return;
    const sp = Math.max(1, c.speed);
    const ux = c.speed > 20 ? c.vx / sp : Math.cos(this.t * 1.4);
    const uy = c.speed > 20 ? c.vy / sp : Math.sin(this.t * 1.4);
    const src = { x: c.x + ux * R * 0.22, y: c.y + uy * R * 0.22 };
    this.applyVortex(src, dt, {
      radius: R,
      strength: (this.fx.suctionMul || 1) * 1.6 * move,
      mode: 'none',
      spin: VORTEX.spin * 0.55,
      coreRatio: 0.62,
      maxCapture: 0
    });
  }

  // ───────────────────────────────────────────────────── 프리즘 음파 정렬
  sonicPulse() {
    const counts = new Array(this.hoppers.length).fill(0);
    for (const g of this.grains) {
      if (!g.alive || g.kind === 'stone' || g.kind === 'giant') continue;
      if (g.color < counts.length) counts[g.color]++;
    }
    let best = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
    const R = this.toolRadius() * 2.6;
    const c = this.cursor;
    const targets = [];
    for (const g of this.grains) {
      if (!g.alive) continue;
      if (g.kind === 'giant') {
        if (Math.hypot(g.x - c.x, g.y - c.y) <= R) this.shatterGiant(g, 'sonic');
        continue;
      }
      if (g.kind === 'stone') {
        if (Math.hypot(g.x - c.x, g.y - c.y) <= R) this.shatterStone(g);
        continue;
      }
      if (g.color !== best) continue;
      targets.push({ g, d: Math.hypot(g.x - c.x, g.y - c.y) });
    }
    targets.sort((a, b) => a.d - b.d);
    const n = Math.min(targets.length, this.fx.sonicPower || 24);
    for (let i = 0; i < n; i++) this.launchFrom(targets[i].g, { x: targets[i].g.x, y: targets[i].g.y });
    const col = this.hoppers[best] ? this.hoppers[best].color : COLORS[0];
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(c.x, c.y, col.glow || col.fill, { r0: 20, r1: R, life: 0.55, width: 6 });
      this.renderer.addRing && this.renderer.addRing(c.x, c.y, 'rgba(255,240,215,.7)', { r0: 10, r1: R * 0.72, life: 0.4, width: 2 });
      this.renderer.addText && this.renderer.addText(c.x, c.y - 46 * this.scale, '음파 정렬 · ' + col.name + ' ' + n + '알', { color: '#ffd7f4', size: 15 });
    }
    this.audio && this.audio.sonic && this.audio.sonic();
    return n;
  }

  // 알갱이 적분
  stepGrains(dt) {
    const t = this.table;
    const drag = Math.exp(-VORTEX.drag * dt);
    for (const g of this.grains) {
      if (!g.alive) continue;
      if (g.cool > 0) g.cool = Math.max(0, g.cool - dt);
      if (g.kind !== 'giant' && g.kind !== 'stone') {
        g.vx *= drag;
        g.vy *= drag;
      } else {
        g.vx *= Math.exp(-4.6 * dt);
        g.vy *= Math.exp(-4.6 * dt);
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.angle += g.spin * dt;
      if (g.x < t.x + g.r) { g.x = t.x + g.r; g.vx = Math.abs(g.vx) * 0.35; }
      if (g.x > t.x + t.w - g.r) { g.x = t.x + t.w - g.r; g.vx = -Math.abs(g.vx) * 0.35; }
      if (g.y < t.y + g.r) { g.y = t.y + g.r; g.vy = Math.abs(g.vy) * 0.35; }
      if (g.y > t.y + t.h - g.r) { g.y = t.y + t.h - g.r; g.vy = -Math.abs(g.vy) * 0.35; }
    }
  }

  applyVortex(src, dt, opts = {}) {
    const radius = opts.radius || 80;
    const core = radius * (opts.coreRatio == null ? VORTEX.coreRatio : opts.coreRatio);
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
        g.charge += dt * (1 + (1 - d / radius) * 0.9);
        if (g.charge >= SPECIAL.giantCharge) this.shatterGiant(g, 'suction');
        continue;
      }
      if (g.kind === 'stone') {
        // 반동석은 빨려 들어가지 않고, 회오리/주걱에 갈린다.
        g.charge += dt * (1.1 + (1 - d / radius) * 1.1);
        if (g.charge >= 1.1) this.shatterStone(g);
        continue;
      }
      const falloff = Math.pow(1 - d / radius, 0.75);
      const acc = VORTEX.suction * strength * falloff;
      g.vx += nx * acc * dt;
      g.vy += ny * acc * dt;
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
      if (!g.alive || g.kind === 'giant' || g.kind === 'stone') continue;
      const dx = c.x - g.x;
      const dy = c.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d <= 0 || d > radius || d < this.toolRadius() * 0.5) continue;
      const k = 110 * (1 - d / radius);
      g.vx += (dx / d) * k * dt;
      g.vy += (dy / d) * k * dt;
    }
  }

  // 클릭만 하고 움직이지 않으면 아무 일도 일어나지 않는다 — 스치기가 유일한 분류 입력.
  // (예전 flickAt은 v15.1에서 방향 스치기(swipeAt)로 대체되었다.)
  swipeHint() {
    return this.autoSelect() ? '스치기만 하면 자동 선별' : '맞는 색 그릇 방향으로 쓱 스치세요';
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
          radius: this.toolRadius() * ECHO.radiusRatio,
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
    const R = this.toolRadius();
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
    const hop = opts.hop || this.hoppers[Math.min(g.color, this.hoppers.length - 1)] || this.hoppers[0];
    const s = this.scale;
    const x0 = from ? from.x : g.x;
    const y0 = from ? from.y : g.y;
    const spread = hop.side === 'top' ? hop.w * 0.4 : hop.h * 0.5;
    const x1 = hop.mouthX + (hop.side === 'top' ? (this.rng() - 0.5) * spread : (this.rng() - 0.5) * hop.h * 0.22);
    const y1 = hop.mouthY + (hop.side === 'top' ? (this.rng() - 0.5) * hop.h * 0.16 : (this.rng() - 0.5) * spread);
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const speedMul = opts.speedMul || 1;
    let dur = clamp(dist / ((opts.flick ? 900 : 1050) * s * speedMul), 0.14, 0.46);
    const crowd = this.flying.length;
    if (crowd > 240) dur *= Math.max(0.32, 1 - (crowd - 240) / 560);
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const arc = ((opts.flick ? 62 : 46) + dist * (opts.flick ? FLICK.arcHeight : 0.28)) * s;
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
      sparkDepth: opts.sparkDepth || 0,
      chain: !!opts.chain,
      flick: !!opts.flick,
      swipe: !!opts.swipe,
      wrong: !!opts.wrong,
      // v16 — 핀볼 범퍼/배율 게이트
      hits: [],
      bumpMult: 1,
      gateMult: 1,
      single: false
    });
    this.launched++;
    this.audio && this.audio.launch && this.audio.launch();
    return this.flying[this.flying.length - 1];
  }

  updateFlight(dt) {
    if (this.flying.length === 0) return;
    const done = [];
    for (const f of this.flying) {
      if (f.dead) { done.push(f); continue; }
      f.t += dt;
      // v17 — 날아가는 콩알이 분열 범퍼에 부딫히면 두 갈래로 쪼개진다.
      this.checkBumpers(f);
      if (f.t >= f.dur) done.push(f);
    }
    if (done.length === 0) return;
    this.flying = this.flying.filter((f) => !f.dead && f.t < f.dur);
    for (const f of done) {
      if (f.dead) continue;
      if (f.wrong) this.bounceOff(f);
      else this.land(f);
    }
  }

  // 분열 범퍼 — 배율 대신 콩알을 진짜로 쪼갠다.
  checkBumpers(f) {
    const list = this.bumpers;
    if (!list || !list.length || f.noBump) return 0;
    if (!f.hits) f.hits = [];
    const p = this.flightPoint(f, clamp(f.t / f.dur, 0, 1));
    for (const b of list) {
      if (f.hits.indexOf(b.i) >= 0) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) > b.r + PINBALL.hitRadius * this.scale) continue;
      f.hits.push(b.i);
      b.hit = 1;
      this.bumpHits++;
      this.state.bumps = (this.state.bumps || 0) + 1;
      this.splitOnBumper(f, b, p);
      return 1;
    }
    return 0;
  }

  splitOnBumper(f, b, p) {
    if (f.dead) return 0;
    f.dead = true;
    this.splitEvents = (this.splitEvents || 0) + 1;
    const hop = f.hop;
    const n = Math.max(2, Math.round((this.fx.pinballSplit || PINBALL.splitBase) + (this.rx.splitAdd || 0)));
    const s = this.scale;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + this.rng() * 0.9;
      const x0 = b.x + Math.cos(ang) * b.r * 0.6;
      const y0 = b.y + Math.sin(ang) * b.r * 0.6;
      const dist = Math.hypot(hop.mouthX - x0, hop.mouthY - y0) || 1;
      this.flying.push({
        grain: f.grain,
        color: f.color,
        kind: f.kind,
        x0, y0,
        cx: (x0 + hop.mouthX) / 2 + (this.rng() - 0.5) * 60 * s,
        cy: Math.min(y0, hop.mouthY) - 40 * s,
        x1: hop.mouthX + (this.rng() - 0.5) * hop.h * 0.2,
        y1: hop.mouthY + (this.rng() - 0.5) * hop.h * 0.5,
        t: 0,
        dur: clamp(dist / (1250 * s), 0.12, 0.34),
        origin: { x: x0, y: y0 },
        hop,
        hits: [],
        gateMult: 1,
        valueMul: (f.valueMul || 1) * PINBALL.splitValue,
        noBump: true,
        split: true,
        sparkDepth: (f.sparkDepth || 0) + 1
      });
    }
    // 주변 콩까지 튕겨낸다(분열 범퍼의 두 번째 맛).
    for (const g of this.grains) {
      if (!g.alive || g.kind === 'giant' || g.kind === 'stone') continue;
      const d = Math.hypot(g.x - b.x, g.y - b.y);
      if (d > PINBALL.shockRadius * s || d < 1) continue;
      const k = 1 - d / (PINBALL.shockRadius * s);
      g.vx += ((g.x - b.x) / d) * PINBALL.shockPush * k;
      g.vy += ((g.y - b.y) / d) * PINBALL.shockPush * k;
    }
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(b.x, b.y, 'rgba(255,214,150,.9)', { r0: b.r * 0.5, r1: b.r * 4.2, life: PINBALL.ringLife, width: 3 });
      this.renderer.addPop && this.renderer.addPop(b.x, b.y, COLORS[f.color] ? COLORS[f.color].light : '#ffe9b0', 10, 210);
      this.renderer.shake && this.renderer.shake(4);
    }
    this.hitstop = Math.max(this.hitstop, RUN.hitstop * 0.8);
    this.audio && this.audio.bumper && this.audio.bumper(b.i);
    return n;
  }

  updatePinball(dt) {
    if (!this.bumpers) return;
    for (const b of this.bumpers) {
      b.hit = Math.max(0, (b.hit || 0) - dt * 3.4);
      b.phase += dt * (1.4 + b.i * 0.17);
    }
  }

  // 배율 게이트 — 그릇 줄 위를 좌우로 왕복
  updateGates(dt) {
    if (!this.gates || !this.gates.length) return;
    for (const g of this.gates) {
      g.phase += dt * g.speed;
      g.x = g.center + Math.sin(g.phase) * g.span;
      g.flash = Math.max(0, (g.flash || 0) - dt * 2.6);
    }
  }

  // 착지 직전 통과 판정 — 게이트 폭 안으로 꽂히면 배율이 곱해진다.
  gatePass(f) {
    if (!this.gates || !this.gates.length) return 1;
    let mult = 1;
    for (const g of this.gates) {
      if (Math.abs(f.x1 - g.x) > g.w * 0.5) continue;
      mult *= g.mult;
      g.flash = 1;
      this.gateHits++;
      this.state.gateHits = (this.state.gateHits || 0) + 1;
      this.pulseRelic('gate', '×' + g.mult);
      if (this.renderer) {
        this.renderer.addRing && this.renderer.addRing(g.x, g.y, 'rgba(255,215,120,.95)', { r0: 12, r1: g.w * 0.9, life: 0.34, width: 4 });
        this.renderer.addText && this.renderer.addText(f.x1, g.y - 16 * this.scale, '×' + g.mult + '!', { color: '#ffe59a', size: 16, crit: true });
      }
      this.audio && this.audio.gate && this.audio.gate(g.i);
    }
    if (mult > 1) {
      // '행운의 문' — 25% 확률로 통과가 한 번 더 터진다.
      const luck = this.rx ? this.rx.doubleChance : 0;
      if (luck > 0 && this.rng() < luck) {
        mult *= 1 + (this.rx.gateMul || 1) * 0.5;
        this.pulseRelic('gate', '한 번 더');
      }
      if (this.rx && this.rx.gateMul > 1) mult *= this.rx.gateMul;
    }
    return mult;
  }

  // 유물 카드가 번쩍이며 배율 텍스트를 띄우는 연출
  pulseRelic(kind, text) {
    const list = this.state.relics || [];
    for (const id of list) {
      const r = RELIC_BY_ID[id];
      if (!r) continue;
      if (r.kind !== kind && !(kind === 'combo' && r.fx.comboStep)) continue;
      this.relicPulses.push({ id, text: text || '', t: 0, life: 1.0 });
    }
    if (this.relicPulses.length > 24) this.relicPulses.splice(0, this.relicPulses.length - 24);
    if (this.ui && this.ui.pulseRelicCard) this.ui.pulseRelicCard(kind, text);
  }

  flightPoint(f, t) {
    const u = clamp(t, 0, 1);
    const v = 1 - u;
    let x = v * v * f.x0 + 2 * v * u * f.cx + u * u * f.x1;
    let y = v * v * f.y0 + 2 * v * u * f.cy + u * u * f.y1;
    // v16 — 범퍼에 튕긴 알은 궤적이 지그재그로 흔들린다(핀볼 손맛).
    const nh = f.hits ? f.hits.length : 0;
    if (nh > 0) {
      const wob = Math.sin(u * Math.PI * (3 + nh * 2)) * (7 + nh * 4) * this.scale * Math.sin(u * Math.PI);
      const dx = f.x1 - f.x0;
      const dy = f.y1 - f.y0;
      const d = Math.hypot(dx, dy) || 1;
      x += (-dy / d) * wob;
      y += (dx / d) * wob;
    }
    return { x, y };
  }

  land(f) {
    const stage = this.stage();
    const col = COLORS[f.color];
    const rx = this.rx || {};
    const before = comboTier(this.combo, this.fx.comboCap);
    let mult = before.mult * (this.jackpotMult || 1);
    if (this.feverTime > 0) mult *= this.feverMultNow();
    // ── v16 유물 배율(모두 곱연산)
    // 무결점 리듬 — MISS 0인 동안 콤보가 쌓일수록 배율이 붙는다.
    if (rx.comboPer > 0 && this.misses === 0) {
      const add = Math.min(rx.comboCap || 1.6, Math.floor(this.combo / 10) * rx.comboPer);
      if (add > 0) { mult *= 1 + add; if (this.combo % 10 === 0) this.pulseRelic('combo', '+' + add.toFixed(2) + '×'); }
    }
    // 달인의 경지 — 런 시간 60초마다 누적.
    if (rx.masterStep > 1) {
      const stacks = Math.min(12, Math.floor(this.runTime / 60));
      const m = Math.min(rx.masterCap || 2, Math.pow(rx.masterStep, stacks));
      if (m > 1) mult *= m;
      this.masterBonus = m;
    }
    // 홍수 — 테이블에 알이 넘처날 때.
    if (rx.floodMul > 1 && this.grains.length >= rx.tableAt) {
      mult *= rx.floodMul;
      this.pulseRelic('table', '×' + rx.floodMul);
    }
    // 왼쪽 그릇 선도 — 왼쪽 그릇 비중이 높으면 그 색만 ×1.8.
    if (rx.leftMul > 1 && f.color === 0 && this.hoppers.length > 1) {
      const total = this.hoppers.reduce((s, h) => s + (h.total || 0), 0) || 1;
      const share = (this.hoppers[0].total || 0) / total;
      if (share >= (rx.leftShare || 0.4)) { mult *= rx.leftMul; this.pulseRelic('bowl', '×' + rx.leftMul); }
    }
    // 고요한 작업대 — 한 번에 한 알만 보냈을 때.
    if (f.single && rx.singleMul > 1) { mult *= rx.singleMul; this.pulseRelic('single', '×' + rx.singleMul); }
    // 배율 게이트 — 판정은 그대로, 배율만 더해진다.
    const gateM = this.gatePass(f);
    if (gateM > 1) f.gateMult = gateM;
    mult *= f.gateMult || 1;

    let base = col.value * stage.valueMul * this.fx.valueMul;
    if (f.kind === 'gold') base *= this.fx.goldMult;
    if (f.kind === 'shard') base *= SPECIAL.shardValueMul;
    if (f.valueMul) base *= f.valueMul;
    if (f.kind === 'hourglass') base *= GIMMICKS.hourglass.valueMul;
    if (f.kind === 'magnet') base *= GIMMICKS.magnet.valueMul;
    if (f.kind === 'bomb') base *= GIMMICKS.bomb.valueMul;
    if (f.kind === 'split') base *= GIMMICKS.split.valueMul;
    if (this.resonanceTime > 0) base *= SPECIAL.resonanceMult;
    const critChance = this.fx.critChance + (this.fx.gearCrit || 0) + (rx.critChance || 0);
    const critMult = Math.max(this.fx.critMult, this.fx.gearCritMult || 0, rx.critMult || 0);
    const crit = f.kind !== 'resonance' && f.kind !== 'giant' && f.kind !== 'stone' && this.rng() < critChance;
    if (crit) { base *= critMult; this.pulseRelic('crit', '×' + critMult); }
    const value = Math.max(1, Math.round(base * mult));

    this.score += value;
    this.collected++;
    this.landed++;
    this.waveCollected++;
    if (crit) this.crits++;
    if (f.kind === 'gold') this.goldCollected++;

    const hop = f.hop || this.hoppers[Math.min(f.color, this.hoppers.length - 1)];
    if (hop) {
      hop.total = (hop.total || 0) + 1;
      hop.pulse = 1;
      hop.ripple = 1;
      if (!f.chain) {
        hop.count++;
        hop.fill = hop.goal ? Math.min(1, hop.count / hop.goal) : 0;
        if (hop.goal && hop.count >= hop.goal) this.overflowBowl(hop);
      }
    }

    if (this.boss && this.boss.alive) this.damageBoss(1, 'grain');

    this.combo += 1 + (crit ? COMBO.critCombo : 0) + (f.kind === 'gold' ? COMBO.goldCombo : 0);
    this.comboMax = Math.max(this.comboMax, this.combo);
    this.comboTimer = this.fx.comboWindow;

    if (this.fx.feverUnlock && this.feverTime <= 0 && this.feverCount < FEVER.maxPerRun) {
      const need = this.feverNeed();
      this.feverGauge = Math.min(need, this.feverGauge + FEVER.gain + (crit ? FEVER.critGain : 0) + (f.kind === 'gold' ? FEVER.goldGain : 0));
      if (this.feverGauge >= need) this.startFever();
    }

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
    // v17 — 그릇에 꽂히는 순간의 찰진 손맛: 출렁임 + 빛 파동 + 미세 히트스톱
    if (hop && crit && this.hitstop <= 0) {
      this.lastLandHit = this.t;
      this.hitstop = Math.max(this.hitstop, RUN.hitstop * 0.7);
      if (this.renderer) {
        this.renderer.addRing && this.renderer.addRing(hop.mouthX, hop.mouthY, col.glow || col.fill, { r0: hop.h * 0.12, r1: hop.h * (crit ? 0.75 : 0.5), life: 0.26, width: crit ? 4 : 2.4 });
        if (crit) this.renderer.shake && this.renderer.shake(4);
      }
    }

    // ── 기믹 콩알의 능력 ─────────────────────────────────────────
    if (!f.chain) {
      if (f.kind === 'hourglass') this.hourglassBonus(f);
      else if (f.kind === 'magnet') this.magnetBean(f);
      else if (f.kind === 'bomb') this.bombBean(f);
      else if (f.kind === 'split') this.splitBean(f, hop);
    } else if (f.kind === 'gold') {
      this.gimmickCount.gold++;
    }
    // 유물: 황금 분열 — 황금 콩이 3알로 쪼개져 줄줄이 꽂힌다.
    if (f.kind === 'gold' && (this.rx.goldSplit || 0) > 1 && !f.splitGold) {
      this.splitGold(f);
      this.pulseRelic('gold', '분열 ×' + this.rx.goldSplit);
    }
    // 유물: 콤보 금고 — 콤보 100마다 그릇 잭팟 게이지가 찬다.
    if ((this.rx.comboStep || 0) > 0 && this.combo > 0 && this.combo % this.rx.comboStep === 0 && hop) {
      const add = Math.max(1, Math.round((hop.goal || BOWL.baseGoal) * (this.rx.jackpotFill || 0.08)));
      hop.count += add;
      hop.fill = hop.goal ? Math.min(1, hop.count / hop.goal) : 0;
      if (hop.count >= hop.goal) this.overflowBowl(hop);
      this.pulseRelic('combo', '금고 +' + add);
    }
    if (f.kind === 'resonance') this.triggerResonance();
    if (this.fx.sparkChance > 0 && (f.sparkDepth || 0) === 0 && this.rng() < this.fx.sparkChance) {
      this.spawnSpark(f.origin || { x: f.x1, y: f.y1 }, f.color, this.fx.sparkChain, 0);
    }

    if (this.waveCollected >= this.waveGoalValue) this.completeWave();
  }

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
      // 알갱이가 화면을 넘칠 때는 숫자도 절반만 띄워 가독성을 지킨다.
      const overload = this.flying.length > 220 || this.grains.length > 700;
      if (overload && this.rng() < 0.45) { delete this.textAcc[key]; continue; }
      if (this.renderer && this.renderer.addText) {
        const size = Math.min(19, 12 + Math.min(9, Math.log2(1 + a.sum / 12) * 2.4) + Math.min(4, a.n * 0.5) - (a.sum > 1e6 ? 2 : 0));
        // 결정타 글씨가 폭주해 화면을 덮지 않게 절반만 'CRIT'으로 강조한다.
        const shoutCrit = a.crit && this.rng() < 0.4;
        this.renderer.addText(
          a.x + (this.rng() - 0.5) * 250 * this.scale,
          a.y - (shoutCrit ? 62 : 34) * this.scale - this.rng() * 60 * this.scale,
          (shoutCrit ? 'CRIT ' : '+') + fmtCompact(a.sum),
          {
            color: shoutCrit ? '#ffe27a' : (a.gold ? '#ffd75e' : ink),
            size: shoutCrit ? Math.min(24, size * 1.2) : size,
            crit: shoutCrit,
            gold: a.gold,
            vx: (this.rng() - 0.5) * 90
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

  feverNeed() { return 1 + 0.25 * this.feverCount; }

  startFever() {
    if (this.feverCount >= FEVER.maxPerRun) return;
    this.feverTime = (this.fx.feverDur || 3.4) + (this.rx.feverTime || 0);
    this.feverGauge = 0;
    this.feverCount++;
    this.pulseRelic('fever', '피버');
    if (this.renderer) {
      this.renderer.banner && this.renderer.banner('FEVER OVERDRIVE', '시간 정지 · 전 범위 흡입 · ×' + this.feverMultNow().toFixed(1), '#ffd05e');
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(255,208,94,.9)', { r0: 20, r1: 340, life: 0.85, width: 8 });
    }
    this.audio && this.audio.fever && this.audio.fever();
  }

  feverMultNow() {
    return (this.fx.feverMult || FEVER.mult) + (this.rx.feverMul || 0);
  }

  endFever() {
    this.feverTime = 0;
    this.audio && this.audio.feverEnd && this.audio.feverEnd();
  }

  triggerResonance() {
    this.resonanceTime = SPECIAL.resonanceTime;
    if (this.renderer) {
      this.renderer.banner && this.renderer.banner('공명', '모든 가치 ×' + SPECIAL.resonanceMult + ' · 6초', '#e6c896');
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(240,205,150,.9)', { r0: 12, r1: 300, life: 0.9, width: 6 });
    }
    this.audio && this.audio.resonance && this.audio.resonance();
  }

  completeWave() {
    this.wave++;
    this.waveCollected = 0;
    this.waveGoalValue = waveGoal(this.wave, this.stage(), this.supplyRateNow());
    for (const h of this.hoppers) h.goal = Math.max(h.goal || 0, this.bowlGoal());
    if (this.waveBonuses < RUN.waveBonusMax) {
      this.waveBonuses++;
      this.time = Math.min(this.time + RUN.waveBonus, this.timeMax + 20);
      if (this.renderer) {
        this.renderer.banner && this.renderer.banner('WAVE ' + (this.wave - 1) + ' CLEAR', '+' + RUN.waveBonus + '초 · 공급이 더 쏟아진다', '#ffd75e');
        this.renderer.addConfetti && this.renderer.addConfetti(18);
      }
      this.audio && this.audio.wave && this.audio.wave();
    } else if (this.renderer) {
      this.renderer.banner && this.renderer.banner('WAVE ' + (this.wave - 1) + ' CLEAR', '보너스 시간은 여기까지', '#ffd75e');
      this.audio && this.audio.wave && this.audio.wave();
    }
    // v16 — 웨이브 보너스는 '시간'이지 '물량'이 아니다. 초반 답답함을 지키려고 소량만 더 뿌린다.
    this.pour(Math.round(3 + this.wave * 2), { wave: this.wave });
    if (this.wave % BOSS.everyWaves === 0 && this.wave !== this.lastBossWave && this.bossSpawned < BOSS.maxPerRun) {
      this.lastBossWave = this.wave;
      this.spawnBoss();
    }
  }

  // ─────────────────────────────────────────────────────────── v15 기믹 콩알
  hourglassBonus() {
    const add = Math.max(0.6, this.fx.hourglassTime);
    // 한 런에서 모래시계로 늘릴 수 있는 시간은 14초까지 — 시간이 무한히 늘어나지 않게.
    const left = Math.max(0, 14 - (this.hourglassTotal || 0));
    const gain = Math.min(add, left);
    if (gain > 0) {
      this.time = Math.min(this.time + gain, this.timeMax + 20);
      this.hourglassTotal = (this.hourglassTotal || 0) + gain;
    }
    this.gimmickCount.hourglass++;
    this.state.gimmicks = (this.state.gimmicks || 0) + 1;
    if (this.renderer) {
      if (gain > 0) this.renderer.addText && this.renderer.addText(this.cursor.x, this.cursor.y - 66 * this.scale, '+' + gain.toFixed(1) + '초', { color: '#f0d8ac', size: 17, crit: true });
      this.renderer.addRing && this.renderer.addRing(this.cursor.x, this.cursor.y, 'rgba(196,176,210,.85)', { r0: 8, r1: 96, life: 0.5, width: 4 });
    }
    this.audio && this.audio.hourglass && this.audio.hourglass();
  }

  magnetBean(f) {
    const radius = this.fx.magnetRadius * this.scale;
    const near = [];
    for (const g of this.grains) {
      if (!g.alive || g.kind === 'stone' || g.kind === 'giant') continue;
      if (g.color !== f.color) continue;
      const d = Math.hypot(g.x - f.x1, g.y - f.y1);
      if (d <= radius) near.push({ g, d });
    }
    near.sort((a, b) => a.d - b.d);
    const cap = Math.min(near.length, this.fx.magnetCap || 28);
    for (let i = 0; i < cap; i++) this.launchFrom(near[i].g, { x: near[i].g.x, y: near[i].g.y }, { chain: true });
    this.gimmickCount.magnet++;
    this.state.gimmicks = (this.state.gimmicks || 0) + 1;
    if (this.renderer) {
      const col = COLORS[f.color];
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1, col.glow, { r0: 10, r1: radius, life: 0.55, width: 5 });
      if (cap > 0) this.renderer.addText && this.renderer.addText(f.x1, f.y1 - 52, '자석 ' + cap + '알', { color: col.light, size: 15 });
    }
    this.audio && this.audio.magnetBean && this.audio.magnetBean();
    return cap;
  }

  bombBean(f) {
    const radius = this.fx.bombRadius * this.scale;
    let n = 0;
    for (const g of [...this.grains]) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - f.x1, g.y - f.y1);
      if (d > radius) continue;
      if (g.kind === 'giant') { this.shatterGiant(g, 'bomb'); continue; }
      if (g.kind === 'stone') { this.shatterStone(g); continue; }
      if (n >= 34) continue;
      this.launchFrom(g, { x: g.x, y: g.y }, { chain: true });
      n++;
    }
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      if (Math.hypot(b.x - f.x1, b.y - f.y1) <= radius + b.r) this.damageBoss(6 + (this.fx.bombBoss || 0), 'bomb');
    }
    this.gimmickCount.bomb++;
    this.state.gimmicks = (this.state.gimmicks || 0) + 1;
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1, 'rgba(255,160,90,.95)', { r0: 8, r1: radius, life: 0.5, width: 7 });
      this.renderer.addPop && this.renderer.addPop(f.x1, f.y1, '#ffd0a0', 20, 300);
      if (n > 0) this.renderer.addText && this.renderer.addText(f.x1, f.y1 - 54, '폭발 ' + n + '알', { color: '#ffb08a', size: 16 });
      this.renderer.shake && this.renderer.shake(7);
    }
    this.audio && this.audio.bomb && this.audio.bomb();
    return n;
  }

  splitGold(f) {
    const n = Math.max(2, Math.round(this.rx.goldSplit || 3));
    for (let i = 0; i < n - 1; i++) {
      const color = (f.color + i + 1) % Math.max(1, this.hoppers.length);
      const hop = this.hoppers[color] || this.hoppers[0];
      this.flying.push({
        grain: { r: 6 * this.scale, color },
        color,
        kind: 'gold',
        x0: f.x1 + (this.rng() - 0.5) * 30,
        y0: f.y1,
        cx: f.x1 + (this.rng() - 0.5) * 140,
        cy: f.y1 - 110 * this.scale,
        x1: hop.mouthX + (this.rng() - 0.5) * hop.h * 0.2,
        y1: hop.mouthY + (this.rng() - 0.5) * hop.h * 0.4,
        t: 0,
        dur: 0.3 + i * 0.04,
        origin: { x: f.x1, y: f.y1 },
        hop,
        sparkDepth: 1,
        chain: false,
        hits: [],
        bumpMult: 1,
        gateMult: 1,
        splitGold: true,
        valueMul: this.rx.goldSplitValue || 0.6
      });
    }
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1, 'rgba(255,226,140,.9)', { r0: 6, r1: 70, life: 0.4, width: 3 });
    }
    this.audio && this.audio.split && this.audio.split();
    return n;
  }

  splitBean(f, hop) {
    const n = Math.max(2, Math.round(this.fx.splitCount || 3));
    this.gimmickCount.split++;
    this.state.gimmicks = (this.state.gimmicks || 0) + 1;
    // 잭팟 게이지를 한꺼번에 채운다.
    if (hop) {
      const add = Math.round((hop.goal || BOWL.baseGoal) * (this.fx.jackpotFill || 0.1));
      hop.count += add;
      hop.fill = hop.goal ? Math.min(1, hop.count / hop.goal) : 0;
      if (hop.count >= hop.goal) this.overflowBowl(hop);
    }
    for (let i = 0; i < n; i++) {
      const color = (f.color + i + 1) % Math.max(1, this.hoppers.length);
      const g = {
        id: this.nextId++,
        x: f.x1,
        y: f.y1,
        r: 5 * this.scale,
        color,
        kind: 'shard',
        angle: this.rng() * TAU,
        alive: true
      };
      this.flying.push({
        grain: g,
        color,
        kind: 'shard',
        x0: f.x1 + (this.rng() - 0.5) * 24,
        y0: f.y1 + (this.rng() - 0.5) * 20,
        cx: f.x1 + (this.rng() - 0.5) * 120,
        cy: f.y1 - 90 * this.scale,
        x1: this.hoppers[color] ? this.hoppers[color].mouthX : f.x1,
        y1: this.hoppers[color] ? this.hoppers[color].mouthY : f.y1,
        t: 0,
        dur: 0.34 + i * 0.03,
        origin: { x: f.x1, y: f.y1 },
        hop: this.hoppers[color],
        sparkDepth: 1,
        chain: false,
        split: true
      });
    }
    if (this.renderer) {
      this.renderer.addRing && this.renderer.addRing(f.x1, f.y1, 'rgba(255,225,150,.9)', { r0: 6, r1: 74, life: 0.45, width: 4 });
      this.renderer.addText && this.renderer.addText(f.x1, f.y1 - 50, '분열 ×' + n, { color: '#ffe9a8', size: 15 });
    }
    this.audio && this.audio.split && this.audio.split();
    return n;
  }

  // 반동석 — 훼방꾼이 황금 콩으로 갈라진다.
  shatterStone(g) {
    if (!g || !g.alive) return 0;
    g.alive = false;
    const n = Math.max(1, Math.round((this.fx.stoneYield || 2) + (this.rx.stoneAdd || 0)));
    for (let i = 0; i < n; i++) {
      const gold = this.spawnGrain(g.x + (this.rng() - 0.5) * 26, g.y + (this.rng() - 0.5) * 26, { color: i % Math.max(1, this.hoppers.length), kind: 'gold' });
      this.bossRain.push({ grain: gold, t: 0.12 + i * 0.06 });
    }
    this.gimmickCount.stone++;
    this.state.gimmicks = (this.state.gimmicks || 0) + 1;
    if (this.renderer) {
      this.renderer.addPop && this.renderer.addPop(g.x, g.y, '#d8cbb4', 18, 260);
      this.renderer.addRing && this.renderer.addRing(g.x, g.y, 'rgba(255,215,94,.9)', { r0: 6, r1: 62, life: 0.4, width: 3 });
      this.renderer.addText && this.renderer.addText(g.x, g.y - 26, '반동석 → 황금 ×' + n, { color: '#ffe9a8', size: 14 });
    }
    this.audio && this.audio.shatter && this.audio.shatter();
    this.grains = this.grains.filter((x) => x !== g);
    return n;
  }

  // ─────────────────────────────────────────────────────────── v14 잭팟
  overflowBowl(hop) {
    if (!hop || this.ended) return;
    const color = hop.color;
    hop.count = 0;
    hop.level = (hop.level || 0) + 1;
    hop.goal = Math.max(6, Math.round(this.bowlGoal() + hop.level * BOWL.goalPerLevel));
    hop.jackpotPulse = 1;
    hop.pulse = 1;
    this.jackpotCount++;
    this.state.jackpots = (this.state.jackpots || 0) + 1;
    const cap = this.fx.jackpotMax || BOWL.jackpotMax;
    this.jackpotMult = Math.min(cap, Math.round((this.jackpotMult + BOWL.jackpotMult + (this.fx.jackpotMultAdd || 0) + (this.rx.jackpotAdd || 0)) * 100) / 100);
    this.pulseRelic('jackpot', '×' + this.jackpotMult.toFixed(2));

    const near = [];
    const reach = BOWL.chainRadius * this.scale;
    for (const g of this.grains) {
      if (!g.alive || g.kind === 'giant' || g.kind === 'resonance' || g.kind === 'stone' || g.color !== hop.i) continue;
      const d = Math.hypot(g.x - hop.mouthX, g.y - hop.mouthY);
      if (d <= reach) near.push({ g, d });
    }
    near.sort((a, b) => a.d - b.d);
    const chain = near.slice(0, BOWL.chainCap + (this.fx.jackpotChain || 0) + (this.rx.chainAdd || 0));
    for (const o of chain) this.launchFrom(o.g, { x: o.g.x, y: o.g.y }, { chain: true });

    if (this.renderer) {
      this.renderer.fountain && this.renderer.fountain(hop.mouthX, hop.mouthY, color.fill, BOWL.burst);
      this.renderer.flash && this.renderer.flash(0.08);
      // 잭팟이 연달아 터질 때 배너/숫자가 화면을 덮지 않게 0.9초에 한 번만 외친다.
      const shout = (this.t - (this.lastJackpotShout || -99)) > 0.9;
      if (shout) {
        this.lastJackpotShout = this.t;
        this.renderer.banner && this.renderer.banner('JACKPOT', '×' + this.jackpotMult.toFixed(1), color.light || '#ffd75e');
        this.renderer.addText && this.renderer.addText(hop.mouthX, hop.mouthY - 46, '×' + this.jackpotMult.toFixed(1), { color: '#fff3c4', size: 22, crit: true });
      }
      this.renderer.addRing && this.renderer.addRing(hop.mouthX, hop.mouthY, color.glow || color.fill, { r0: 10, r1: 260, life: 0.6, width: 7 });
      this.renderer.shake && this.renderer.shake(8);
    }
    this.audio && this.audio.jackpot && this.audio.jackpot();
    if (this.boss && this.boss.alive) this.damageBoss(BOSS.jackpotDamage, 'jackpot');
  }

  // ─────────────────────────────────────────────────────── v14 대왕 결정체
  spawnBoss() {
    if (this.boss && this.boss.alive) return;
    if ((this.bossSpawned || 0) >= BOSS.maxPerRun) return;
    this.bossSpawned = (this.bossSpawned || 0) + 1;
    const t = this.table;
    const s = this.scale;
    const hp = Math.max(24, Math.round((BOSS.hpBase + BOSS.hpPerWave * this.wave) * (this.fx.bossHpMul || 1)));
    this.boss = {
      x: t.x + t.w * (0.3 + this.rng() * 0.4),
      y: t.y + t.h * (0.46 + this.rng() * 0.24),
      r: BOSS.radius * s,
      hp,
      maxHp: hp,
      t: 0,
      life: BOSS.life,
      alive: true,
      hit: 0,
      absorb: 0,
      seed: this.rng() * 6,
      angle: this.rng() * TAU
    };
    if (this.renderer) {
      this.renderer.banner && this.renderer.banner('대왕 결정체 강림', BOSS.life + '초 안에 부숴라!', '#f2c98a');
      this.renderer.flash && this.renderer.flash(0.14);
      this.renderer.shake && this.renderer.shake(7);
    }
    this.audio && this.audio.bossSpawn && this.audio.bossSpawn();
  }

  updateBoss(dt) {
    const b = this.boss;
    if (!b || !b.alive) return;
    b.t += dt;
    b.angle += dt * 0.35;
    b.hit = Math.max(0, b.hit - dt * 4);
    b.absorb += dt * BOSS.absorbRate;
    while (b.absorb >= 1) {
      b.absorb -= 1;
      let target = null;
      let bd = b.r * 5.5;
      for (const g of this.grains) {
        if (!g.alive || g.kind === 'giant' || g.kind === 'stone') continue;
        const d = Math.hypot(g.x - b.x, g.y - b.y);
        if (d < bd) { bd = d; target = g; }
      }
      if (target) target.alive = false;
    }
    if (b.t >= b.life) {
      b.alive = false;
      if (this.renderer) {
        this.renderer.banner && this.renderer.banner('대왕 결정체 도망', '다음 웨이브에 다시 온다', '#b9c0cc');
        this.renderer.addText && this.renderer.addText(b.x, b.y - 30, '놓쳤다…', { color: '#c8ced8', size: 16 });
      }
      this.audio && this.audio.deny && this.audio.deny();
    }
  }

  damageBoss(amount) {
    const b = this.boss;
    if (!b || !b.alive) return;
    b.hp -= amount;
    b.hit = 1;
    if (this.renderer && amount >= 4) {
      this.renderer.addPop && this.renderer.addPop(b.x, b.y, '#cfefff', 8, 160);
    }
    if (b.hp <= 0) this.killBoss();
  }

  killBoss() {
    const b = this.boss;
    if (!b || !b.alive) return;
    b.alive = false;
    this.bossKills++;
    this.state.bossKills = (this.state.bossKills || 0) + 1;
    const stage = this.stage();
    const bonus = Math.round(BOSS.bonus * this.wave * stage.valueMul * (this.fx.valueMul || 1) * (this.jackpotMult || 1));
    this.score += bonus;
    this.bossBonus = (this.bossBonus || 0) + bonus;

    for (let i = 0; i < BOSS.shards; i++) {
      const a = (i / BOSS.shards) * TAU * 3;
      const g = this.spawnGrain(b.x + Math.cos(a) * b.r * (0.4 + (i % 3) * 0.3), b.y + Math.sin(a) * b.r * (0.4 + (i % 2) * 0.3), { color: i % Math.max(1, this.hoppers.length), kind: 'shard' });
      g.kind = 'shard';
      g.r = SPECIAL.shardRadius * this.scale * 1.15;
      this.bossRain.push({ grain: g, t: 0.14 + 0.03 * i });
    }
    for (let i = 0; i < BOSS.golds; i++) {
      const g = this.spawnGrain(b.x + (this.rng() - 0.5) * b.r * 1.4, b.y + (this.rng() - 0.5) * b.r * 1.4, { color: i % Math.max(1, this.hoppers.length), kind: 'gold' });
      this.bossRain.push({ grain: g, t: 0.5 + 0.05 * i });
    }
    this.time = Math.min(this.time + BOSS.timeAdd, this.timeMax + 20);
    if (this.renderer) {
      this.renderer.flash && this.renderer.flash(0.24);
      this.renderer.banner && this.renderer.banner('대왕 결정체 파쇄!', '+' + BOSS.timeAdd + '초 · 결정 파편 폭우 · +' + fmt(bonus), '#ffe27a');
      this.renderer.addRing && this.renderer.addRing(b.x, b.y, 'rgba(255,240,210,.95)', { r0: 20, r1: 420, life: 0.9, width: 10 });
      this.renderer.addPop && this.renderer.addPop(b.x, b.y, '#dff8ff', 34, 420);
      this.renderer.shake && this.renderer.shake(16);
      this.renderer.addText && this.renderer.addText(b.x, b.y - 54, 'BOSS BREAK +' + fmt(bonus), { color: '#ffe27a', size: 22, crit: true });
    }
    this.audio && this.audio.bossKill && this.audio.bossKill();
    this.audio && this.audio.shatter && this.audio.shatter();
    // v16 — 보스 웨이브를 돌파하면 유물 한 장을 즉시 얻는다(슬롯이 빈 만큼).
    this.grantBossRelic();
  }

  grantBossRelic() {
    const list = this.state.relics || (this.state.relics = []);
    if (list.length >= this.relicSlots()) return null;
    const owned = new Set(list);
    const pool = RELICS.filter((r) => !owned.has(r.id));
    if (!pool.length) return null;
    const r = pool[Math.floor(this.rng() * pool.length)];
    list.push(r.id);
    (this.bossRelics = this.bossRelics || []).push(r.id);
    if ((this.state.relicSeen || []).indexOf(r.id) < 0) (this.state.relicSeen = this.state.relicSeen || []).push(r.id);
    this.syncRelics();
    this.layoutPinball();
    this.layoutGates();
    if (this.renderer) this.renderer.banner && this.renderer.banner('유물 획득 · ' + r.name, r.desc, r.tone);
    this.audio && this.audio.relic && this.audio.relic();
    return r;
  }

  // ───────────────────────────────────────────────────────────── 특수 오브젝트
  shatterGiant(g, cause) {
    if (!g || !g.alive) return;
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
      .filter((g) => g.alive && g.kind !== 'giant' && g.kind !== 'resonance' && g.kind !== 'stone' && g.color === color)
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
    for (const s of this.shocks) s.t += dt;
    this.shocks = this.shocks.filter((s) => s.t < s.dur);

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
      sp.phase += dt * SPIRIT.bob * 2.2;
      sp.vx += Math.cos(sp.phase * 0.7) * 26 * dt;
      sp.vy += Math.sin(sp.phase) * 26 * dt;
      const v = Math.hypot(sp.vx, sp.vy);
      const lim = spd * 1.25;
      if (v > lim) { sp.vx = (sp.vx / v) * lim; sp.vy = (sp.vy / v) * lim; }
      sp.x = clamp(sp.x + sp.vx * dt, t.x + 10, t.x + t.w - 10);
      sp.y = clamp(sp.y + sp.vy * dt, t.y + 10, t.y + t.h - 10);
      sp.len = v;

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
      if (!g || !g.alive || g.kind === 'giant' || g.kind === 'stone') continue;
      const d = Math.hypot(g.x - sp.x, g.y - sp.y);
      const score = 1 / (1 + d / 160);
      if (score > bestScore) { bestScore = score; best = g; }
    }
    return best;
  }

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
        let n = 0;
        for (const g of this.grains) {
          if (n >= BEACON.burst) break;
          if (!g.alive || g.kind === 'giant' || g.kind === 'stone') continue;
          if (Math.hypot(g.x - b.x, g.y - b.y) <= b.radius) {
            this.launchFrom(g, { x: g.x, y: g.y });
            n++;
          }
        }
        if (this.renderer) {
          this.renderer.addRing && this.renderer.addRing(b.x, b.y, 'rgba(255,205,130,.9)', { r0: 20, r1: b.radius, life: 0.6, width: 5 });
          this.renderer.addPop && this.renderer.addPop(b.x, b.y, '#f0d8ac', 20, 220);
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
    let fired = 0;
    for (const g of [...this.grains]) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d > radius) continue;
      if (g.kind === 'giant') { this.shatterGiant(g, 'shock'); continue; }
      if (g.kind === 'stone') { this.shatterStone(g); continue; }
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
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      if (Math.hypot(b.x - c.x, b.y - c.y) <= radius + b.r) this.damageBoss(BOSS.shockDamage, 'shock');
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
    for (const h of this.hoppers) {
      const row = byColor[h.i];
      if (row) row.count = h.total != null ? h.total : h.count;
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
      supplied: this.supplySpawned,
      crits: this.crits,
      gold: this.goldCollected,
      giants: this.giantsShattered,
      jackpots: this.jackpotCount,
      jackpotMult: this.jackpotMult,
      bossKills: this.bossKills,
      bossBonus: this.bossBonus || 0,
      augment: this.fx.augment ? this.fx.augment.id : null,
      maxCombo: this.comboMax,
      misses: this.misses || 0,
      swipes: this.swipes || 0,
      accuracy: this.swipes ? Math.round((this.collected / Math.max(1, this.collected + this.misses)) * 100) : 100,
      waves: this.wave,
      waveBonuses: this.waveBonuses,
      bonusTime: this.waveBonuses * RUN.waveBonus,
      runTime: this.timeMax,
      feverCount: this.feverCount,
      gear: this.gear ? this.gear.id : 'chopsticks',
      gearName: this.gear ? this.gear.name : '나무 젓가락',
      gearLvl: this.gear ? this.gear.lvl : 1,
      gimmicks: this.gimmickCount,
      gimmickSum: Object.values(this.gimmickCount || {}).reduce((a, b) => a + b, 0),
      rank: grade.rank,
      rankLabel: grade.label,
      rankColor: grade.color,
      ratio: grade.ratio,
      par: grade.par,
      byColor,
      best: false,
      at: Date.now ? Date.now() : 0,
      // ── v16 하이브리드
      relics: [...(this.state.relics || [])],
      relicSlots: this.relicSlots(),
      bumps: this.bumpHits || 0,
      gateHits: this.gateHits || 0,
      bossRelics: [...(this.bossRelics || [])],
      roulette: null,
      settled: false,
      confirmScore: 0,
      confirmMana: 0
    };
    const prevBest = this.state.best[stage.id] || 0;
    summary.prevBest = prevBest;
    summary.confirmScore = summary.score;
    summary.confirmMana = summary.mana;
    if (this.score > prevBest) {
      this.state.best[stage.id] = this.score;
      summary.best = true;
    }
    this.state.mana += summary.mana;
    this.state.runs++;
    this.state.totalScore += this.score;
    this.state.totalCollected += this.collected;
    this.lastSummary = summary;
    this.state.augment = null;
    // v16 — 증강 카드 대신 '유물 3장 중 1장'을 제시한다(덱빌딩).
    this.augmentOffer = [];
    this.relicOffer = this.relicUnlocked() ? this.rollRelics(this.relicOfferSize()) : [];
    this.fx = computeEffects(this.state.owned);
    this.syncRelics();
    this.flushTexts(1);
    this.audio && this.audio.settle && this.audio.settle(summary.rank);
    this.save();
    if (this.ui && this.ui.showSettlement) this.ui.showSettlement(summary);
    return summary;
  }

  relicOfferSize() {
    return RELIC_OFFER_BASE + (this.fx.relicDraw || 0);
  }

  // 아직 안 가진 유물 중에서 뽑는다. 다 모았으면 아무거나(중복 불가 슬롯) 다시 뽑는다.
  rollRelics(n) {
    const owned = new Set(this.state.relics || []);
    let pool = RELICS.filter((r) => !owned.has(r.id)).map((r) => r.id);
    const want = Math.min(n || RELIC_OFFER_BASE, RELICS.length);
    const out = [];
    if (pool.length === 0) pool = RELICS.map((r) => r.id);
    while (out.length < want && pool.length) {
      const i = Math.floor(this.rng() * pool.length);
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }

  // 유물 장착/교체 — 슬롯이 꽉 찼으면 지정한 칸(없으면 가장 오래된 칸)과 바꾼다.
  chooseRelic(id, replaceIdx) {
    const relic = RELIC_BY_ID[id];
    if (!relic) return { ok: false, reason: 'unknown' };
    if (this.mode === 'run') return { ok: false, reason: 'in-run' };
    const slots = this.relicSlots();
    const list = this.state.relics || (this.state.relics = []);
    let replaced = null;
    const at = list.indexOf(id);
    if (at >= 0) return { ok: false, reason: 'owned' };
    if (list.length < slots) {
      list.push(id);
    } else {
      const idx = replaceIdx == null ? 0 : Math.max(0, Math.min(list.length - 1, replaceIdx));
      replaced = RELIC_BY_ID[list[idx]] || null;
      list[idx] = id;
    }
    if ((this.state.relicSeen || []).indexOf(id) < 0) (this.state.relicSeen = this.state.relicSeen || []).push(id);
    this.syncRelics();
    this.layoutPinball();
    this.layoutGates();
    this.save();
    this.audio && this.audio.relic && this.audio.relic();
    return { ok: true, relic, replaced, slots, equipped: [...list] };
  }

  relicUnlocked() {
    return (this.state.runs || 0) >= RELIC_UNLOCK_RUNS || this.hasNode('relic_slot1');
  }

  // ────────────────────────────────────────── v16 정산 더블 룰렛
  rouletteTable() {
    const luck = !!this.fx.rouletteLuck;
    return ROULETTE.outcomes.map((o) => ({ ...o, p: luck ? o.luckP : o.p }));
  }

  rouletteAvailable() {
    return this.mode === 'settle' && !!this.lastSummary && !this.rouletteUsed && !(this.lastSummary && this.lastSummary.roulette);
  }

  // 룰렛 한 번 — 결과를 뽑고 점수/마력을 실제로 다시 정산한다.
  rollRoulette() {
    if (this.mode !== 'settle' || !this.lastSummary) return { ok: false, reason: 'not-settle' };
    if (this.rouletteUsed) return { ok: false, reason: 'used' };
    const table = this.rouletteTable();
    const r = this.rng();
    let acc = 0;
    let picked = table[table.length - 1];
    for (const o of table) {
      acc += o.p;
      if (r <= acc) { picked = o; break; }
    }
    const idx = table.findIndex((o) => o.id === picked.id);
    return { ok: true, outcome: picked, index: idx, table };
  }

  // 뽑힌 결과를 실제로 반영한다(UI는 바늘 연출이 끝난 뒤 이걸 부른다).
  applyRoulette(outcome) {
    if (this.mode !== 'settle' || !this.lastSummary) return { ok: false, reason: 'not-settle' };
    if (!outcome) return { ok: false, reason: 'no-outcome' };
    if (this.rouletteUsed) return { ok: false, reason: 'used' };
    const picked = outcome;
    const s = this.lastSummary;
    const oldScore = s.score;
    const oldMana = s.mana;
    const newScore = Math.max(1, Math.round(oldScore * picked.mult));
    const newMana = Math.max(0, Math.round(newScore / RUN.manaDivisor));
    const deltaMana = newMana - oldMana;
    const deltaScore = newScore - oldScore;
    this.state.mana = Math.max(0, this.state.mana + deltaMana);
    this.state.totalScore = Math.max(0, this.state.totalScore + deltaScore);
    s.score = newScore;
    s.mana = newMana;
    s.roulette = { id: picked.id, label: picked.label, mult: picked.mult, color: picked.color, prevScore: oldScore };
    s.deltaScore = deltaScore;
    // 최고 기록도 실제 정산값으로 다시 본다.
    const prevBest = s.prevBest || 0;
    if (newScore > prevBest) {
      this.state.best[s.stage] = newScore;
      s.best = true;
    } else if (oldScore > prevBest) {
      this.state.best[s.stage] = Math.max(prevBest, newScore);
      s.best = false;
    }
    this.rouletteUsed = true;
    this.rouletteResult = picked;
    this.state.rouletteSpins = (this.state.rouletteSpins || 0) + 1;
    if (picked.mult > 1) this.state.rouletteWins = (this.state.rouletteWins || 0) + 1;
    this.save();
    this.audio && this.audio.roulette && this.audio.roulette(picked.mult);
    return { ok: true, outcome: picked, score: newScore, mana: newMana, delta: deltaScore };
  }

  // 한 번에 뽑고 반영까지(테스트 · 시뮬레이터용)
  spinRoulette() {
    const roll = this.rollRoulette();
    if (!roll.ok) return roll;
    const res = this.applyRoulette(roll.outcome);
    return { ...res, table: roll.table, index: roll.index };
  }

  settleConfirm() {
    if (this.lastSummary) this.lastSummary.settled = true;
    this.settled = true;
    this.save();
    return this.lastSummary;
  }

  rollAugments(n) {
    const used = this.state.augment;
    const pool = AUGMENTS.filter((a) => a.id !== used).map((a) => a.id);
    const out = [];
    const want = Math.min(n || 3, pool.length);
    while (out.length < want && pool.length) {
      const i = Math.floor(this.rng() * pool.length);
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }

  chooseAugment(id) {
    if (!AUGMENT_BY_ID[id]) return { ok: false, reason: 'unknown' };
    if (this.mode === 'run') return { ok: false, reason: 'in-run' };
    this.state.augment = id;
    if (this.state.augmentsEver.indexOf(id) < 0) this.state.augmentsEver.push(id);
    this.save();
    this.audio && this.audio.augment && this.audio.augment();
    return { ok: true, augment: AUGMENT_BY_ID[id] };
  }

  // ─────────────────────────────────────────────────────────────── 구매/저장
  purchase(nodeId) {
    const node = NODE_BY_ID[nodeId];
    const price = nodeCost(node);
    const check = canBuy(node, this.state.owned, this.state.mana);
    if (!check.ok) {
      this.audio && this.audio.deny && this.audio.deny();
      return { ok: false, reason: check.reason, node };
    }
    const beforeGear = this.fx.gearLevel;
    this.state.mana -= price;
    this.state.owned.push(node.id);
    this.fx = computeEffects(this.state.owned);
    this.gear = gearFor(this.fx.gearLevel);
    this.syncSpirits();
    this.audio && this.audio.buy && this.audio.buy(node);
    if (this.fx.gearLevel > beforeGear && this.audio && this.audio.gearEvolve) this.audio.gearEvolve(this.gear.lvl);
    if (this.mode !== 'run') this.layout(this.viewW, this.viewH);
    this.save();
    return { ok: true, node, effects: this.fx, gear: this.gear, evolved: this.fx.gearLevel > beforeGear };
  }

  resetProgress() {
    this.state.mana = 0;
    this.state.owned = ['core_seed'];
    this.state.runs = 0;
    this.state.relics = [];
    this.state.relicSeen = [];
    this.state.rouletteSpins = 0;
    this.state.rouletteWins = 0;
    this.state.bumps = 0;
    this.state.gateHits = 0;
    this.state.totalScore = 0;
    this.state.totalCollected = 0;
    this.state.best = {};
    this.state.stage = 'wood';
    this.state.augment = null;
    this.state.augmentsEver = [];
    this.state.jackpots = 0;
    this.state.bossKills = 0;
    this.state.gimmicks = 0;
    this.augmentOffer = null;
    this.relicOffer = null;
    this.fx = computeEffects(this.state.owned);
    this.gear = gearFor(this.fx.gearLevel);
    this.syncRelics();
    this.mode = 'title';
    this.resetRunState();
    this.layout(this.viewW, this.viewH);
    this.save();
    return this.state;
  }

  save() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify({
        v: SAVE_VERSION,
        mana: this.state.mana,
        owned: this.state.owned,
        stage: this.state.stage,
        runs: this.state.runs,
        relics: this.state.relics,
        relicSeen: this.state.relicSeen,
        rouletteSpins: this.state.rouletteSpins,
        rouletteWins: this.state.rouletteWins,
        bumps: this.state.bumps,
        gateHits: this.state.gateHits,
        totalScore: this.state.totalScore,
        totalCollected: this.state.totalCollected,
        best: this.state.best,
        augment: this.state.augment,
        augmentsEver: this.state.augmentsEver,
        jackpots: this.state.jackpots,
        bossKills: this.state.bossKills,
        gimmicks: this.state.gimmicks,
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
      // v16 — 저장 키를 sssort.v16으로 분리해 새 밸런스로 깨끗하게 시작한다.
      // 예전 키(sssort.v152 등)는 건드리지 않고 남겨 둔다.
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== SAVE_VERSION) return false;
      this.state.mana = Math.max(0, Number(data.mana) || 0);
      const owned = Array.isArray(data.owned) ? data.owned.filter((id) => NODE_BY_ID[id]) : [];
      if (owned.indexOf('core_seed') < 0) owned.unshift('core_seed');
      this.state.owned = [...new Set(owned)];
      this.state.stage = STAGE_BY_ID[data.stage] ? data.stage : 'wood';
      this.state.runs = Math.max(0, Number(data.runs) || 0);
      this.state.relics = Array.isArray(data.relics) ? data.relics.filter((id) => RELIC_BY_ID[id]).slice(0, RELIC_SLOTS_MAX) : [];
      this.state.relicSeen = Array.isArray(data.relicSeen) ? data.relicSeen.filter((id) => RELIC_BY_ID[id]) : [];
      this.state.rouletteSpins = Math.max(0, Number(data.rouletteSpins) || 0);
      this.state.rouletteWins = Math.max(0, Number(data.rouletteWins) || 0);
      this.state.bumps = Math.max(0, Number(data.bumps) || 0);
      this.state.gateHits = Math.max(0, Number(data.gateHits) || 0);
      this.state.totalScore = Math.max(0, Number(data.totalScore) || 0);
      this.state.totalCollected = Math.max(0, Number(data.totalCollected) || 0);
      this.state.best = data.best && typeof data.best === 'object' ? data.best : {};
      this.state.augment = AUGMENT_BY_ID[data.augment] ? data.augment : null;
      this.state.augmentsEver = Array.isArray(data.augmentsEver) ? data.augmentsEver.filter((id) => AUGMENT_BY_ID[id]) : [];
      this.state.jackpots = Math.max(0, Number(data.jackpots) || 0);
      this.state.bossKills = Math.max(0, Number(data.bossKills) || 0);
      this.state.gimmicks = Math.max(0, Number(data.gimmicks) || 0);
      this.state.muted = !!data.muted;
      this.state.settings = { fps: false, shake: true, ...(data.settings || {}) };
      this.fx = computeEffects(this.state.owned);
      this.gear = gearFor(this.fx.gearLevel);
      this.syncRelics();
      this.state.stage = this.safeStageId(this.state.stage);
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
    return this.hoppers.map((h) => ({
      i: h.i, x: h.x, y: h.y, w: h.w, count: h.count, goal: h.goal, level: h.level || 0,
      color: h.color.id, fill: h.color.fill
    }));
  }

  bossInfo() {
    const b = this.boss;
    if (!b || !b.alive) return null;
    return { x: b.x, y: b.y, r: b.r, hp: Math.max(0, b.hp), maxHp: b.maxHp, t: b.t, life: b.life, pct: Math.max(0, b.hp / b.maxHp) };
  }

  augmentInfo() {
    return this.state.augment ? AUGMENT_BY_ID[this.state.augment] || null : null;
  }

  stageUnlocked(stageId) {
    const st = STAGE_BY_ID[stageId];
    return !!st && st.idx <= this.fx.stageMax;
  }

  // 저장된 스테이지가 잠겨 있으면(트리 변경·초기화 등) 열린 첫 테이블로 되돌린다.
  // 이걸 안 하면 타이틀의 '런 시작'이 "잠긴 테이블입니다"로 막혀 아예 플레이할 수 없다.
  safeStageId(stageId) {
    const id = stageId || this.state.stage;
    const st = STAGE_BY_ID[id];
    if (st && st.idx <= this.fx.stageMax) return st.id;
    const first = STAGES.find((s) => s.idx <= this.fx.stageMax);
    return first ? first.id : STAGES[0].id;
  }

  unlockedStages() {
    return STAGES.filter((s) => s.idx <= this.fx.stageMax);
  }

  gearInfo() {
    const t = this.tool();
    return {
      lvl: t.lvl, name: t.name, en: t.en, icon: t.icon, mode: t.mode,
      color: t.color, tagline: t.tagline, desc: t.desc, tip: t.tip,
      auto: this.autoSelect(), swipeCount: this.swipeCount(),
      radius: this.toolRadius(), rate: this.toolRate()
    };
  }

  supplyInfo() {
    const rate = this.supplyRateNow();
    return {
      rate,
      burst: SUPPLY.burst + (this.fx.supplyBurst || 0),
      chutes: this.chutes.length,
      acc: this.supplyAcc || 0,
      floor: this.tableFloor(),
      table: this.grains.length,
      spawned: this.supplySpawned || 0
    };
  }

  // v16 UI 보조
  relicInfo() {
    return {
      slots: this.relicSlots(),
      equipped: this.relicList().map((r) => ({ id: r.id, name: r.name, icon: r.icon, tone: r.tone, kind: r.kind })),
      offer: (this.relicOffer || []).map((id) => RELIC_BY_ID[id]).filter(Boolean),
      offerSize: this.relicOfferSize()
    };
  }

  pinballInfo() {
    return { count: this.bumpers ? this.bumpers.length : 0, split: this.fx.pinballSplit || PINBALL.splitBase, hits: this.bumpHits || 0 };
  }

  gateInfo() {
    return { count: this.gates ? this.gates.length : 0, hits: this.gateHits || 0, mults: (this.gates || []).map((g) => g.mult) };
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

export { isUnlocked, gradeFor, fmt, GRADE_RANKS, RUN, COLORS, STAGES, BOWL, BOSS, AUGMENTS, EQUIPMENT, GIMMICKS, RELICS, RELIC_BY_ID, relicEffects, PINBALL, GATE, ROULETTE };
