// 쓱싹 분류대 — top-down granular physics.
// Zero gravity: grains lie flat on the table, collide in 2D, stop from friction.
// The tool (chopsticks, a blade or an intake ring) sweeps the surface; grains are
// pushed by the shaft normal and dragged by the tool's tangential motion.

import { MATERIALS, DEFECT_WEIGHT, PRECISE_BONUS, SIEVE_BONUS, BLOWER, SKILL, CLUMP, RIM, CHAIN, MUTATE } from './config.js?v=20261202v12b';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

let nextId = 1;

export class World {
  constructor() {
    this.grains = [];
    this.bounds = { x: 0, y: 0, w: 1000, h: 700 };
    this.scale = 1;
    this.zones = [];
    this.devices = [];
    this.time = 0;
    this.cell = 44;
    this.grid = new Map();
    this.maxR = 10;
    this.pinchActive = false;
    this.held = [];
    this.pulseFX = [];
    this.stats = { zones: [], ok: 0, bad: 0, sorted: 0, total: 0 };
    this.contactNoise = 0;
    this.robotState = [];
    this.attractPoint = null;
    this.damaged = 0;
    this.counter = 0;
    this.bin = null;
    this.cleaned = [];
    this.preciseDrops = [];
    this.goldGrabs = [];
    this.zoneTicks = [];
    this.fxQueue = [];      // hand-feel events: grab / drop / land / sieve / sweep contact
    this.clickMiss = 0;     // v10.5 등급: 헛집기(빈 땅 클릭) 횟수 — 배치마다 초기화
    this.wrongEntries = 0;  // v10.5 등급: 반대 칸에 한 번이라도 들어간 횟수
    this.landCount = 0;     // v10.5 낙하 안착 알갱이 수 (연출용)
    this.lastGrabKind = null;
    // ─── stage gimmicks (v6) + gear effects (v7)
    this.grainScale = 1;        // early batches pour big, chunky grains
    this.barriers = [];         // static rail segments (slots, dividers)
    this.rails = [];            // sloped grooves the beads roll down
    this.sieve = null;          // stage 3 sieve
    this.staticCharge = null;   // stage 6 electrostatics
    this.magnetSweep = 0;       // stage 8: the tool is magnetised
    this.railNoise = 0;
    this.sieveFx = [];
    this.vacuumNoise = 0;       // gear tier 5 intake
    this.splitNoise = 0;        // gear tier 6 sonic fan
    this.blowerStream = null;   // last blower cone, for the renderer
    // v10.6: 강화가 물리에 닿는 지점 — applyTool의 setMods가 갱신한다.
    //   wax      미끄러짐 강화(마찰 배율, 낮을수록 잘 미끄러짐)
    //   edgePull 트레이 흡입 강화(베이 가장자리 당김 거리 px)
    //   light    가벼운 알갱이 강화(쓸기·회오리 배율)
    //   smartBin 불량 흡입 강화(폐기 존 흡입 반경 px)
    //   autoSort 자동 분류 강화(틀린 알갱이 밀어내기 레벨)
    //   railGuide 가이드 레일 강화(0/1)
    //   chain    연쇄 정화 강화(0/1)
    //   acoustic 공명 파동 강화(톡에 제 베이로 쏠림 레벨)
    //   gemSafe  무중력 집기(보석 파손 방지)
    //   gemBonus 무중력 집기(보석 가치 배율)
    this.mods = { wax: 1, edgePull: 0, light: 1, smartBin: 0, autoSort: 0, railGuide: 0, chain: 0, acoustic: 0, gemSafe: 0, gemBonus: 1, perks: {} };
    // ─── v11 자동화 계측 · 스킬 · 덩어리
    this.autoPlaced = 0;     // 이번 배치에서 장치가 넣어 준 알갱이 수 (자동화 비율)
    this.playerPlaced = 0;   // 이번 배치에서 손으로 옮긴 알갱이 수
    this.clumpBroken = 0;    // 깬 덩어리 수
    this.skillFx = [];       // 정렬 파동 링(연출 전용)
    this.skillPulse = 0;     // 시전 직후 진동 세기(오디오/연출)
    this.clumpCount = 0;     // 테이블 위에 남은 덩어리 수
    // v12: 쓸기 힘의 3번째 효용 — 빠른 쓸기의 충격파/테두리 턱/공명 연쇄
    this.shockCount = 0;     // 이번 프레임에 터진 충격파 수 (game이 오디오·이펙트로 받는다)
    this.rimHits = 0;        // 이번 프레임에 접시 테두리가 막은 횟수
    this.railBoost = 0;      // 진동 레일 과충전 배율 (1 = 평소)
  }

  // ─── v6 gimmick plumbing ──────────────────────────────────────────────
  setBarriers(list) { this.barriers = list || []; }
  setRails(list) { this.rails = list || []; }
  setSieve(s) { this.sieve = s || null; }
  setStaticCharge(s) { this.staticCharge = s || null; }
  setMagnetSweep(on) { this.magnetSweep = on ? 1 : 0; }

  // Shake the sieve: small grains fall through to the outlet, big ones hop.
  sieveShake() {
    const s = this.sieve;
    if (!s) return { drop: 0, big: 0 };
    s.shake = 1;
    let drop = 0, big = 0;
    for (const p of this.grains) {
      if (p.leaving || p.held) continue;
      if (Math.hypot(p.x - s.cx, p.y - s.cy) > s.r * 0.94) continue;
      if (p.mat.defect) continue;
      if (p.r > s.passR) {
        p.vx += (Math.random() - 0.5) * 120;
        p.vy += (Math.random() - 0.5) * 120;
        p.sleep = 0;
        big++;
        continue;
      }
      p.leaving = { t: 0, dur: 0.3, fx: p.x, fy: p.y, tx: s.outX, ty: s.outY, respawn: true };
      p.held = false;
      p.sievePass = true;   // 체를 통과한 알갱이: 정산 가산점
      this.sieveFx.push({ x: p.x, y: p.y });
      drop++;
    }
    if (this.sieveFx.length > 60) this.sieveFx.splice(0, this.sieveFx.length - 60);
    return { drop: drop, big: big };
  }

  takeSieveFx() {
    if (!this.sieveFx.length) return null;
    const out = this.sieveFx.slice();
    this.sieveFx.length = 0;
    return out;
  }

  // The defect bin: a small tray in the free middle-bottom of the table.
  setBin(rect) { this.bin = rect; }

  setBounds(rect, scale) {
    const old = this.bounds;
    const sx = rect.w / Math.max(1, old.w);
    const sy = rect.h / Math.max(1, old.h);
    if (this.grains.length && (Math.abs(sx - 1) > 0.001 || Math.abs(sy - 1) > 0.001)) {
      for (const p of this.grains) {
        p.x = rect.x + (p.x - old.x) * sx;
        p.y = rect.y + (p.y - old.y) * sy;
        p.r = p.r0 * scale;
      }
    }
    this.bounds = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    this.scale = scale;
    this.cell = Math.max(30, this.maxRadius() * 2.1);
  }

  maxRadius() {
    let m = 4;
    for (const k in MATERIALS) if (MATERIALS[k].r > m) m = MATERIALS[k].r;
    return m * this.scale * 1.25;
  }

  setZones(zones) { this.zones = zones; }

  setMods(mods) {
    this.mods = Object.assign({
      wax: 1, edgePull: 0, light: 1, smartBin: 0, autoSort: 0,
      railGuide: 0, chain: 0, acoustic: 0, gemSafe: 0, gemBonus: 1, perks: {}
    }, mods || {});
  }

  clear() {
    this.grains.length = 0;
    this.held.length = 0;
    this.pulseFX.length = 0;
    this.cleaned.length = 0;
    this.preciseDrops.length = 0;
    this.goldGrabs.length = 0;
    this.zoneTicks.length = 0;
    this.fxQueue.length = 0;
    this.clickMiss = 0;
    this.wrongEntries = 0;
    this.landCount = 0;
    this.autoPlaced = 0;
    this.playerPlaced = 0;
    this.clumpBroken = 0;
    this.clumpCount = 0;
    this.skillFx.length = 0;
    // devices is the game's own array by reference: detach instead of emptying
    // it, or a stage change would wipe the player's placed devices.
    this.devices = [];
    this.robotState = [];
    this.blowerStream = null;
  }

  addGrain(matId, x, y, opts) {
    const mat = MATERIALS[matId];
    if (!mat) return null;
    const o = opts || {};
    const gs = this.grainScale || 1;
    const r = mat.r * this.scale * (o.scale || 1) * gs;
    const p = {
      id: nextId++,
      mat: mat, matId: matId,
      x: x, y: y, vx: o.vx || 0, vy: o.vy || 0,
      r: r, r0: mat.r * (o.scale || 1) * gs,
      mass: mat.mass * (o.scale || 1) * (o.scale || 1),
      ang: Math.random() * TAU, spin: 0,
      gold: !!o.gold, held: false, dead: false,
      appear: o.appear == null ? 1 : o.appear,
      sleep: 0, zone: -1, leaving: null, slick: 0,
      fall: o.fall || null,
      cracks: 0, tilt: (Math.random() * 2 - 1) * 0.22,
      seed: Math.random(),
      // v11: 덩어리·로봇 팔·자동 분류 계측
      clump: o.clump || null,   // { n, matId } — 깨질 때까지 한 덩어리
      arm: null,                // 로봇 팔이 들고 있으면 그 장치
      autoish: false,           // 장치가 건드린 알갱이 = 자동 처리 후보
      // v12 변이/물리 상태
      resonant: !!o.resonant,   // 공명 알갱이 — 제 접시에 담으면 연쇄
      sweepT: 0,                // 쓸기에 닿은 직후 남은 시간 (접시 테두리가 막는다)
      rush: !!o.rush            // 황금 타임에 쏟아진 알갱이 (연출용)
    };
    this.grains.push(p);
    return p;
  }

  // ─── v11: 뭉친 덩어리 — 손으로 집으면 무겁게 붙어 있고, 파동/빠른 쓸기로 깨진다.
  addClump(matId, x, y, n, opts) {
    const mat = MATERIALS[matId];
    if (!mat) return null;
    const gs = this.grainScale || 1;
    const grow = (opts && opts.grow) || 1;
    const p = this.addGrain(matId, x, y, { appear: 0.001 });
    if (!p) return null;
    p.clump = { n: Math.max(2, n | 0), matId: matId };
    p.r0 = p.r0 * 1.55 * grow;
    p.r = mat.r * this.scale * 1.55 * gs * grow;   // 덩어리는 눈에 띄게 크고 무겁다
    p.mass = mat.mass * 3.2 * grow;
    p.sleep = 0;
    p.fall = { t: 0, delay: Math.random() * 0.22, dur: 0.42 + Math.random() * 0.16, h: 150 + Math.random() * 90 };
    this.clumpCount = (this.clumpCount || 0) + 1;
    return p;
  }

  // 덩어리를 깨면 안에 있던 알갱이가 한꺼번에 풀린다.
  breakClump(p, cause) {
    if (!p || !p.clump) return null;
    const n = p.clump.n;
    const matId = p.clump.matId;
    const gem = !!p.clump.gem;
    p.clump = null;
    p.dead = true;
    p.leaving = { t: 0, dur: 0.001, fx: p.x, fy: p.y, tx: p.x, ty: p.y };
    this.clumpCount = Math.max(0, (this.clumpCount || 0) - 1);
    this.clumpBroken = (this.clumpBroken || 0) + 1;
    const made = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.6;
      const d = p.r * (0.35 + Math.random() * 0.75);
      const q = this.addGrain(matId, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, {
        vx: Math.cos(a) * (120 + Math.random() * 130),
        vy: Math.sin(a) * (120 + Math.random() * 130),
        gold: Math.random() < 0.05
      });
      if (q) {
        q.autoish = !!cause && cause.auto;
        if (gem) { q.gold = Math.random() < 0.35; q.spark = 1; }
        made.push(q);
      }
    }
    // v12: 원석 덩어리는 '금 간 자리에서 값나가는 알갱이가 우르르' — 보너스가 두 배
    this.fxQueue.push({
      type: gem ? 'gem' : 'clump', x: p.x, y: p.y, n: n, matId: matId,
      auto: !!(cause && cause.auto), shock: !!(cause && cause.shock)
    });
    return made;
  }

  // Dense mixed 2D carpet poured in the middle-top of the table.
  pourBatch(spec, opts) {
    const o = opts || {};
    // v10.5 등급: 실수·오입 카운터는 배치마다 새로 센다
    this.clickMiss = 0;
    this.wrongEntries = 0;
    this.landCount = 0;
    this.autoPlaced = 0;
    this.playerPlaced = 0;
    this.clumpBroken = 0;
    const b = this.bounds;
    const cx = b.x + b.w * (o.cx == null ? 0.5 : o.cx);
    const cy = b.y + b.h * (o.cy == null ? 0.44 : o.cy);
    let total = 0;
    for (const it of spec) total += it[1];
    if (!total) return 0;
    // 적은 물량일수록 퍼진 범위를 동적으로 좁혀 꽉 찬 더미 느낌 유지.
    // 알갱이가 클 때(초반)는 같은 알 수라도 더 넓게 퍼져야 한 알씩 집을 수 있다.
    const gs = this.grainScale || 1;
    const fillRatio = clamp(Math.sqrt(total / (340 / (gs * gs))), 0.18, 1.0);
    const rx = (o.rx || b.w * 0.21) * fillRatio;
    const ry = (o.ry || b.h * 0.24) * fillRatio;
    const goldBase = o.goldChance == null ? 0.012 : o.goldChance;
    let made = 0;
    for (const it of spec) {
      const matId = it[0], n = it[1];
      for (let i = 0; i < n; i++) {
        // rejection sample inside an ellipse for an organic pile shape
        let x = 0, y = 0;
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * TAU;
          const rr = Math.sqrt(Math.random());
          x = cx + Math.cos(a) * rx * rr;
          y = cy + Math.sin(a) * ry * rr * 0.82;
          const dx = (x - cx) / rx, dy = (y - cy) / (ry * 0.82);
          if (dx * dx + dy * dy <= 1) break;
        }
        const p = this.addGrain(matId, x, y, {
          gold: Math.random() < goldBase * (o.goldMult || 1),
          appear: 0.001,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60
        });
        if (p) {
          p.appear = 0;
          // v11 「차르르륵」 낙하: 화면 위쪽 밖에서 공중 높이(z)를 크게 잡고, 묵직하게
          // 가속하며 시차를 두고 떨어진다. z는 그림만 바 꾼다(물리 좌표 불변).
          // 물량이 많을수록 더 오래, 더 넓게 쏟아지되 전체는 1.6초를 넘지 않는다.
          const spread = clamp(total / 55, 0.42, 0.95);
          const hMax = 300 + Math.random() * 260 + p.r * 3.2;
          p.fall = {
            t: 0,
            delay: Math.random() * spread,
            dur: 0.46 + Math.random() * 0.22,
            h: hMax,
            // 착지할 때 살짝 튀어 퍼지는 방향/세기 (물리 임펄스로 들어간다)
            bx: (Math.random() - 0.5) * 150,
            by: (Math.random() - 0.5) * 150
          };
          made++;
        }
      }
    }
    return made;
  }

  grainCountInZones() {
    let n = 0;
    for (const p of this.grains) if (p.zone >= 0 && !p.leaving) n++;
    return n;
  }

  // ------------------------------------------------------------- collisions
  buildGrid() {
    const cell = this.cell;
    const g = this.grid;
    g.clear();
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving) continue;
      const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
      const key = cx * 8192 + cy;
      let arr = g.get(key);
      if (!arr) { arr = []; g.set(key, arr); }
      arr.push(p);
    }
  }

  resolvePairs() {
    const cell = this.cell;
    const grains = this.grains;
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      if (p.leaving || p.held) continue;
      const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const arr = this.grid.get(gx * 8192 + gy);
          if (!arr) continue;
          for (let k = 0; k < arr.length; k++) {
            const q = arr[k];
            if (q.id <= p.id || q.leaving || q.held) continue;
            let dx = q.x - p.x, dy = q.y - p.y;
            const rr = p.r + q.r;
            let d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr || d2 < 1e-7) continue;
            const d = Math.sqrt(d2);
            const nx = dx / d, ny = dy / d;
            const pen = rr - d;
            const im1 = 1 / p.mass, im2 = 1 / q.mass;
            const ims = im1 + im2;
            const corr = pen * 0.62;
            p.x -= nx * corr * (im1 / ims);
            p.y -= ny * corr * (im1 / ims);
            q.x += nx * corr * (im2 / ims);
            q.y += ny * corr * (im2 / ims);
            const rvx = q.vx - p.vx, rvy = q.vy - p.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const e = (p.mat.restitution + q.mat.restitution) * 0.5;
              const j = -(1 + e) * vn / ims;
              p.vx -= nx * j * im1; p.vy -= ny * j * im1;
              q.vx += nx * j * im2; q.vy += ny * j * im2;
              // tangential drag between grains
              const tx = -ny, ty = nx;
              const vt = rvx * tx + rvy * ty;
              const jt = -vt * 0.30 / ims;
              p.vx -= tx * jt * im1; p.vy -= ty * jt * im1;
              q.vx += tx * jt * im2; q.vy += ty * jt * im2;
              q.spin += vt * 0.0016;
              p.spin -= vt * 0.0016;
              if (vn < -240 && Math.random() < 0.05) this.counter++;
            }
            p.sleep = 0; q.sleep = 0;
          }
        }
      }
    }
  }

  // 가벼운 알갱이 강화 — 질량이 작을수록 쓸기·회오리에 더 세게 반응한다.
  lightK(mat) {
    const lv = (this.mods && this.mods.light) || 1;
    if (lv <= 1) return 1;
    const lum = clamp(1 - (mat ? mat.mass : 1) / 1.6, 0, 1);
    return 1 + (lv - 1) * lum;
  }

  // ---------------------------------------------------------------- the tool
  applyTool(tool) {
    if (!tool || !tool.active || (!tool.sweeping && !tool.wide)) {
      this._prevToolX = tool ? tool.x : null;
      this._prevToolY = tool ? tool.y : null;
      return;
    }
    // v12 쓸기 힘: 장비 고유 힘(push) × 강화·벌림(sweepWidthMult)을 나눠 두고,
    // 알갱이 질량에 따라 '무거운 것일수록 강화 효과가 크게' 들어가게 한다.
    // (예전에는 가벼운 알갱이만 강화 혜택을 봐서, 쓸기 힘을 올려도 쇠구슬·원석은
    //  그대로여서 '아예 쓸모없는 강화'로 느껴졌다)
    const gearPush = tool.push || 1;
    const sweepK = tool.sweepWidthMult || 1;
    const push = gearPush * sweepK;
    const tvx = tool.vx || 0, tvy = tool.vy || 0;
    const speed = Math.hypot(tvx, tvy);
    const grains = this.grains;

    // v11: 조작은 집기/쓸기 둘뿐이다. 예전의 V자·회오리·튕기기 분기는 걷어냈고,
    // 같은 '쓸기'를 장비(fx)와 장치가 각자 다르게 확장한다.
    let hits = 0;

    // swept collision: sample the tool along the path it travelled since the
    // last frame so a fast stroke cannot slip between grains
    if (this._prevToolX == null) { this._prevToolX = tool.x; this._prevToolY = tool.y; }
    const mdx = tool.x - this._prevToolX, mdy = tool.y - this._prevToolY;
    const moved = Math.hypot(mdx, mdy);
    const samples = Math.min(6, Math.max(1, Math.ceil(moved / 7)));
    const baseSegs = toolSegments(tool);
    this._prevToolX = tool.x; this._prevToolY = tool.y;

    for (let si = 0; si < samples; si++) {
    const t = samples === 1 ? 1 : si / (samples - 1);
    const ox = -mdx * (1 - t), oy = -mdy * (1 - t);
    const segs = baseSegs;
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      if (p.leaving || p.held) continue;
      if (p.mat.defect && this.mods && this.mods.perks && this.mods.perks.autoZapDefect) {
        const dZap = Math.hypot(p.x - tool.x, p.y - tool.y);
        if (dZap < p.r + 22) {
          p.leaving = { t: 0, dur: 0.22, fx: p.x, fy: p.y, tx: p.x, ty: p.y - 18 };
          p.held = false;
          this.cleaned.push({ matId: p.matId, x: p.x, y: p.y });
          continue;
        }
      }
      for (let s = 0; s < segs.length; s++) {
        const seg = segs[s];
        const cp = closestOnSeg(p.x, p.y, seg.ax + ox, seg.ay + oy, seg.bx + ox, seg.by + oy);
        let dx = p.x - cp.x, dy = p.y - cp.y;
        const reach = p.r + seg.r;
        let d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        let d = Math.sqrt(d2);
        if (d < 0.001) { dx = 1; dy = 0; d = 0.001; }
        const nx = dx / d, ny = dy / d;
        const pen = reach - d;
        p.x += nx * pen * 0.92;
        p.y += ny * pen * 0.92;
        const vn = tvx * nx + tvy * ny;
        if (vn > 4) {
          // bring the grain up to the speed the shaft is moving at along the
          // contact normal (rather than adding every frame, which would rocket
          // a grain that stays in contact for several frames)
          // 무거운 알갱이일수록 쓸기 힘 강화를 더 크게 받는다
          const massK = 1 + (sweepK - 1) * (0.30 + 0.70 * clamp((p.mat.mass || 1) / 1.2, 0.3, 1.9));
          const target = Math.min(vn * 1.0 * gearPush * sweepK * massK * this.lightK(p.mat), 1600);
          const cur = p.vx * nx + p.vy * ny;
          if (target > cur) {
            const add = target - cur;
            p.vx += nx * add;
            p.vy += ny * add;
          }
          // the shaft glides the grain along the stone for a moment after the
          // hit, so a committed stroke carries it instead of nudging it 20px
          p.slick = Math.max(p.slick || 0, (0.16 + Math.min(0.18, speed / 6000)) * (tool.glide || 1) + (tool.heavy || 0));
          // shaft friction drags grains along the sweep direction
          p.vx += tvx * 0.06; p.vy += tvy * 0.06;
          p.spin += (tvx * ny - tvy * nx) * 0.0009;
          // v12: 손으로 쓸어 온 알갱이는 접시 테두리를 넘지 못한다 (버그 2번)
          p.sweepT = RIM.sweepT;
          // 쓸기 힘이 세면 불량을 탄성으로 튕겨낸다 — 폐기 존을 향해 날아간다
          if (p.mat.defect && sweepK >= 1.18 && speed > 300) {
            const fling = 520 * (sweepK - 1) * Math.min(2.2, speed / 700);
            p.vx += nx * fling + tvx * 0.10;
            p.vy += ny * fling + tvy * 0.10;
            p.slick = Math.max(p.slick || 0, 0.22);
            if (this.fxQueue.length < 110) this.fxQueue.push({ type: 'fling', x: p.x, y: p.y, matId: p.matId });
          }
        } else if (vn > -30) {
          p.vx += nx * 10; p.vy += ny * 10;
        }
        p.sleep = 0;
        if (seg.tip) {
          hits++;
          if (speed > 260 && Math.random() < 0.02) this.counter += 2;
        }
        // v12: 빠른 쓸기는 뭉친 덩어리를 깨뜨린다 — 쓸기 힘이 세면 더 느린
        // 손놀림으로도 깨지고, 원석 덩어리는 더 센 쓸기 힘을 요구한다.
        if (p.clump) {
          const need = p.clump.gem ? MUTATE.gemBreakSpeed : CLUMP.breakSpeed;
          if (speed * sweepK > need) {
            this.breakClump(p, { auto: false, shock: false });
            continue;
          }
        }
      }
    }
    }
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      if (p.leaving || p.held) continue;
      // electrostatic brush: light grains drift toward the tips
      if (tool.attract) {
        const gdx = tool.x - p.x, gdy = tool.y - p.y;
        const gd2 = gdx * gdx + gdy * gdy;
        const R = tool.attract * this.scale;
        if (gd2 < R * R && gd2 > 4) {
          const gd = Math.sqrt(gd2);
          const f = (1 - gd / R) * 140 / Math.max(0.2, p.mat.mass);
          p.vx += (gdx / gd) * f * 0.06;
          p.vy += (gdy / gd) * f * 0.06;
          p.sleep = 0;
        }
      }
    }
    if (hits) this.contactNoise = Math.min(1, this.contactNoise + hits * 0.02);
  }

  // ------------------------------------------- v7: gear-specific physics
  // The evolved gear each adds a real verb on top of push/pinch:
  //   vacuum — the nozzle drags nearby matching grains to the cursor and,
  //            while the pinch is closed, gathers them into the carry
  //   split  — the prism ring fans every kind toward its own bay, so one
  //            pass over a mixed heap leaves two lanes instead of a smear
  applyGear(dt, tool) {
    if (!tool || !tool.active) return;
    const fx = tool.gearFx;
    if (!fx) return;
    const grains = this.grains;
    const s = this.scale || 1;
    const wide = tool.sweepWidthMult || 1;

    if (fx.vacuum && (tool.pinching || tool.sweeping || tool.wide)) {
      const R = fx.vacuum * s * wide;
      // the nozzle keeps one kind in its stream: whatever is being carried,
      // otherwise the kind closest to the mouth
      let kind = this.held.length ? this.held[0].matId : null;
      if (!kind) {
        let bd = 1e9;
        for (let i = 0; i < grains.length; i++) {
          const p = grains[i];
          if (p.leaving || p.held || p.mat.defect) continue;
          if (p.zone >= 0 && p.zone === this.zoneIndexFor(p.matId)) continue;  // already home
          const d = Math.hypot(p.x - tool.x, p.y - tool.y);
          if (d < bd) { bd = d; kind = p.matId; }
        }
      }
      if (!kind) { this.vacuumNoise = 0; return; }
      const cap = tool.vacuumCap || (tool.pickupCap || 2) + 4;
      let n = 0;
      for (let i = 0; i < grains.length; i++) {
        const p = grains[i];
        if (p.leaving || p.held || p.mat.defect || p.matId !== kind) continue;
        if (p.zone >= 0 && p.zone === this.zoneIndexFor(p.matId)) continue;
        const dx = tool.x - p.x, dy = tool.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > R * R || d2 < 4) continue;
        const d = Math.sqrt(d2);
        const pull = (1 - d / R) * 1500 * (tool.push || 1);
        p.vx += (dx / d) * pull * dt;
        p.vy += (dy / d) * pull * dt;
        p.slick = Math.max(p.slick || 0, 0.08);
        p.sleep = 0;
        n++;
        if (tool.pinching && d < 16 + p.r && this.held.length < cap) {
          p.held = true;
          p.slot = this.held.length;
          p.lift = 1;
          this.held.push(p);
        }
      }
      this.vacuumNoise = n;
    }

    // v11 gather (스크래퍼·진공): 쓸면 블레이드 앞쪽으로 무리가 한데 모인다 —
    // "휙 밀어 모으고, 모인 무리를 네 알씩 담는다"는 상위 호환 손맛.
    if (fx.gather && (tool.sweeping || tool.wide)) {
      const R = fx.gather * s * wide;
      const d0 = tool.dir || { x: 0, y: 1 };
      const gx = tool.x + d0.x * R * 0.22, gy = tool.y + d0.y * R * 0.22;
      for (let i = 0; i < grains.length; i++) {
        const p = grains[i];
        if (p.leaving || p.held || p.arm) continue;
        const dx = gx - p.x, dy = gy - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > R * R || d2 < 9) continue;
        const d = Math.sqrt(d2);
        const k = (1 - d / R);
        const f = 900 * k * (tool.push || 1);
        p.vx += (dx / d) * f * dt;
        p.vy += (dy / d) * f * dt;
        p.slick = Math.max(p.slick || 0, 0.12);
        p.sleep = 0;
      }
      this.gatherNoise = grains.length ? 1 : 0;
    }

    if (fx.split && (tool.sweeping || tool.wide)) {
      const R = fx.split * s * wide;
      const power = fx.splitPush || 420;
      let n = 0;
      for (let i = 0; i < grains.length; i++) {
        const p = grains[i];
        if (p.leaving || p.held) continue;
        const home0 = this.zoneIndexFor(p.matId);
        if (p.zone >= 0 && p.zone === home0) continue;   // stay in its own bay
        const dx = p.x - tool.x, dy = p.y - tool.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > R * R || d2 < 9) continue;
        const d = Math.sqrt(d2);
        const k = 1 - d / R;
        const zi = this.zoneIndexFor(p.matId);
        const z = zi >= 0 ? this.zones[zi] : null;
        if (z) {
          const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
          const zl = Math.max(1, Math.hypot(zx - p.x, zy - p.y));
          // v11: 음파 분리는 '확실히 갈라 놓는' 힘이다 — 쓸기 힘에 눌리지 않게
          // 같은 방향으로 3.5배 세게 민다.
          p.vx += ((zx - p.x) / zl) * power * k * dt * 3.5;
          p.vy += ((zy - p.y) / zl) * power * k * dt * 3.5;
        } else {
          p.vx += (dx >= 0 ? 1 : -1) * power * 0.3 * k * dt;
        }
        p.slick = Math.max(p.slick || 0, 0.06);
        p.sleep = 0;
        n++;
      }
      this.splitNoise = n;
    }
  }

  // Static slot walls and dividers.
  resolveBarriers() {
    if (!this.barriers.length) return;
    const bs = this.barriers;
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving || p.held) continue;
      for (let b = 0; b < bs.length; b++) {
        const bar = bs[b];
        const cp = closestOnSeg(p.x, p.y, bar.ax, bar.ay, bar.bx, bar.by);
        let dx = p.x - cp.x, dy = p.y - cp.y;
        const reach = p.r + bar.r;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        let d = Math.sqrt(d2);
        if (d < 0.001) { dx = 0; dy = -1; d = 0.001; }
        const nx = dx / d, ny = dy / d;
        p.x += nx * (reach - d);
        p.y += ny * (reach - d);
        const vn = p.vx * nx + p.vy * ny;
        if (vn < 0) {
          p.vx -= nx * vn * 1.3;
          p.vy -= ny * vn * 1.3;
          if (-vn > 240) this.counter++;
        }
        p.vx *= 0.955; p.vy *= 0.955;
        p.sleep = 0;
      }
    }
  }

  // Angled grooves: a bead that lands in one rolls downhill toward its bay.
  applyRails(dt) {
    if (!this.rails.length) return;
    let hot = 0;
    const rails = this.rails;
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving || p.held) continue;
      for (let r = 0; r < rails.length; r++) {
        const rail = rails[r];
        const dx = rail.bx - rail.ax, dy = rail.by - rail.ay;
        const len2 = dx * dx + dy * dy;
        if (len2 < 4) continue;
        const ax = p.x - rail.ax, ay = p.y - rail.ay;
        const t = (ax * dx + ay * dy) / len2;
        if (t < 0 || t > 1) continue;
        const cx = rail.ax + dx * t, cy = rail.ay + dy * t;
        const offx = p.x - cx, offy = p.y - cy;
        const off = Math.hypot(offx, offy);
        const half = rail.w * 0.5;
        if (off > half) continue;
        const len = Math.sqrt(len2);
        const ux = dx / len, uy = dy / len;
        // 제 색 홈만 실어 간다 (다른 색은 홈 위를 그냥 지나간다)
        if (rail.mats && rail.mats.indexOf(p.matId) < 0) continue;
        const inK = 1 - Math.pow(off / half, 2);
        // v12: 쓸기 충격파가 레일 위에서 터지면 레일이 과충전되어 훨씬 빨리 싣는다
        const boost = this.railBoost || 1;
        p.vx += ux * rail.g * boost * inK * dt;
        p.vy += uy * rail.g * boost * inK * dt;
        // stay in the groove
        const lat = offx * -uy + offy * ux;
        p.vx += -lat * 7 * dt * -uy;
        p.vy += -lat * 7 * dt * ux;
        p.slick = Math.max(p.slick || 0, 0.05);
        p.sleep = 0;
        const sp = Math.hypot(p.vx, p.vy);
        const cap = 720 * (this.railBoost || 1);
        if (sp > cap) { p.vx = (p.vx / sp) * cap; p.vy = (p.vy / sp) * cap; }
        if (sp > 110) hot++;
        break;
      }
    }
    this.railNoise = hot;
  }

  // Stage 6: a charged plate drags the genuinely light grains toward it.
  applyStatic(dt) {
    const s = this.staticCharge;
    if (!s) return;
    if (s.t > 0) s.t = Math.max(0, s.t - dt);
    if (s.t <= 0) return;
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving || p.held) continue;
      if (p.mat.mass > 0.5) continue;
      const dx = s.x - p.x, dy = s.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > s.R * s.R || d2 < 16) continue;
      const d = Math.sqrt(d2);
      const f = (1 - d / s.R) * 760 / Math.max(0.2, p.mat.mass);
      p.vx += (dx / d) * f * dt;
      p.vy += (dy / d) * f * dt;
      p.sleep = 0;
    }
  }

  // Stage 8: sweeping with magnetised chopsticks drags metal along.
  applyMagnetSweep(dt, tool) {
    if (!this.magnetSweep || !tool || !tool.active || (!tool.sweeping && !tool.wide)) return;
    const R = 104 * this.scale;
    let n = 0;
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving || p.held || !p.mat.magnetic) continue;
      const dx = tool.x - p.x, dy = tool.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > R * R || d2 < 9) continue;
      const d = Math.sqrt(d2);
      const f = (1 - d / R) * 2800 + 500;
      p.vx += (dx / d) * f * dt;
      p.vy += (dy / d) * f * dt;
      p.slick = Math.max(p.slick || 0, 0.05);
      // and once it is close it keeps the stick's speed
      if (d < R * 0.45) {
        p.vx += (tool.vx || 0) * 0.5 * dt * 6;
        p.vy += (tool.vy || 0) * 0.5 * dt * 6;
      }
      p.sleep = 0;
      n++;
    }
    this.magnetNoise = n;
  }

  // Pinch: hold the tips closed and carry a few grains.
  updatePinch(dt, tool) {
    if (typeof dt === 'object' && dt !== null) { tool = dt; dt = 0.016; }
    dt = clamp(dt || 0.016, 0.001, 0.05);
    if (!tool || !tool.active) { this.releaseAll(); return; }
    if (tool.pinching && !this.pinchActive) {
      this.pinchActive = true;
      this.grab(tool);
    } else if (!tool.pinching && this.pinchActive) {
      this.releaseAll();
    }
    if (!this.pinchActive) return;
    const holdX = tool.x, holdY = tool.y;
    // v12: 공명 알갱이를 집고 있으면 주변 같은 종류가 손끝으로 딸려 온다
    // (담는 순간의 연쇄를 '미리 보여 주는' 손맛 — 강화 없이도 2알까지).
    let reson = null;
    for (let i = 0; i < this.held.length; i++) if (this.held[i].resonant) { reson = this.held[i]; break; }
    if (reson) {
      const R = 96 * this.scale;
      let pulled = 0;
      for (let i = 0; i < this.grains.length && pulled < 4; i++) {
        const q = this.grains[i];
        if (q === reson || q.leaving || q.held || q.arm || q.matId !== reson.matId) continue;
        const dx = tool.x - q.x, dy = tool.y - q.y;
        const d = Math.hypot(dx, dy);
        if (d > R || d < 2) continue;
        const f = (1 - d / R) * 620;
        q.vx += (dx / d) * f * dt;
        q.vy += (dy / d) * f * dt;
        q.slick = Math.max(q.slick || 0, 0.12);
        q.sleep = 0;
        pulled++;
      }
      this.resonNoise = pulled;
    }
    const alpha = 1 - Math.exp(-28 * dt);
    let n = 0;
    for (let i = 0; i < this.held.length; i++) {
      const p = this.held[i];
      const slot = p.slot || 0;
      const tx = holdX + Math.cos(slot * 2.4) * p.r * 0.9;
      const ty = holdY + Math.sin(slot * 2.4) * p.r * 0.9;
      p.vx = (tx - p.x) * 26;
      p.vy = (ty - p.y) * 26;
      p.x += (tx - p.x) * alpha;
      p.y += (ty - p.y) * alpha;
      p.sleep = 0;
      n++;
      if (n > 12) break;
    }
  }

  grab(tool) {
    // ─── v12 집기 판정 (버그 1번 재수정) ──────────────────────────────────
    // v11은 커서와 가까운 알갱이를 1순위로 집었지만, 남는 자리는 '같은 종류'로만
    // 채웠다. 그래서 집기 개수를 올리면(나무 젓가락 2~3알) 섞인 무더기에서 늘
    // 같은 색만 담기고 다른 색은 집히지 않았다 — 사용자가 다시 지적한 그 버그.
    // v12 원칙:
    //   ① 기본은 종류와 무관하게 '커서에서 가까운 알갱이부터' 담는다.
    //   ② 동색만 골라 담는 것은 '동색 선별 집기' 강화(colorPick)를 산 뒤의 선택이다.
    //   ③ 핀셋(precision)은 조준 스냅이 넓고, 집은 불량은 그 자리에서 분쇄한다.
    const gearFx = tool.gearFx || {};
    const sameKind = !!tool.sameKindPick;
    const precision = !!gearFx.precision;
    const magnetPull = gearFx.magnet || 1;
    const cap = Math.max(1, Math.min(22, tool.pickupCap || tool.grabCap || 1));
    const g = toolGeometry(tool);
    const ax = g.tips[0].x, ay = g.tips[0].y, bx = g.tips[1].x, by = g.tips[1].y;
    const reachK = tool.reachK || 1;
    const margin = Math.max(3.0, (tool.grab || 16) * this.scale * 0.62 * reachK);
    const autoR = (tool.grab || 16) * this.scale * 2.0 * reachK * magnetPull;
    const aimX = tool.x, aimY = tool.y;
    // v11 R1: 조준 원 여유 — 화면의 집게 원(반지름 30px) 안에 알갱이가 보이면
    // 집힌다. 예전에는 팁과의 거리만 봐서, 원이 알갱이에 걸쳐 있어도 '클릭
    // 실수'가 쌓였다. 접시 안은 오입된 알갱이를 꺼내는 자리라 여유를 더 준다.
    const aimZone = this.zoneAt(aimX, aimY);
    // 핀셋의 초정밀 조준: 조준 원 스냅이 1.55배 넓어 한 알도 놓치지 않는다
    const snapR = Math.max(7, (tool.grab || 16) * this.scale * 0.9 * reachK * (precision ? 1.55 : 1));
    const snapLimit = aimZone >= 0 ? snapR * 1.75 : snapR;
    const cand = [];
    for (const p of this.grains) {
      if (p.leaving || p.dead) continue;
      // v11: 예전 프레임에서 꼬인 held 플래그를 스스로 복구한다 (집히지 않는 알갱이 방지)
      if (p.held && this.held.indexOf(p) < 0 && !p.arm) p.held = false;
      if (p.held || p.arm) continue;
      const cp = closestOnSeg(p.x, p.y, ax, ay, bx, by);
      const dTip = Math.hypot(p.x - cp.x, p.y - cp.y);
      const dAim = Math.hypot(p.x - aimX, p.y - aimY);
      const tipOk = dTip <= p.r + margin;
      const farOk = magnetPull > 1.15 && dAim <= autoR + p.r;
      if (!tipOk && !farOk) continue;
      // 조준점에서 가까운 '중심'이 이긴다 — 큰 알갱이의 반경이 작은 알갱이의
      // 조준을 가로채지 못한다 (예전에는 '집게 조각까지의 거리'로 골라서
      // 큰 알갱이가 늘 이겼다). 반경 보정을 넣지 않아 조준이 곧 선택이다.
      const score = dAim + (tipOk ? 0 : 60);
      cand.push({ p: p, score: score, dAim: dAim });
    }
    if (!cand.length) {
      // 스냅: 커서 바로 밑(조준 원 안)의 가장 가까운 알갱이 하나를 집는다
      let near = null, nearD = 1e9;
      for (const p of this.grains) {
        if (p.leaving || p.dead || p.held || p.arm) continue;
        const dAim = Math.hypot(p.x - aimX, p.y - aimY);
        if (dAim <= p.r + snapLimit && dAim < nearD) { nearD = dAim; near = p; }
      }
      if (near) cand.push({ p: near, score: nearD, dAim: nearD });
    }
    if (!cand.length) {
      // 접시 안을 찍은 것은 '헛집기'가 아니다 — 오입된 알갱이를 꺼내려는 시도다
      if (aimZone >= 0) {
        for (const p of this.grains) {
          if (p.zone === aimZone && !p.leaving && !p.dead) return;
        }
      }
      this.clickMiss++;
      if (this.fxQueue.length < 90) this.fxQueue.push({ type: 'miss', x: tool.x, y: tool.y });
      return;
    }
    cand.sort((a, b) => a.score - b.score);
    const aim = cand[0].p;
    const targetMat = aim.matId;
    // 핀셋: 집은 불량은 담지 않고 그 자리에서 분쇄한다 (폐기 보너스 + 순도 보호).
    // 불량을 '집어서 버리는' 손 두 번을 한 번으로 줄이는 것이 이 장비의 정체성.
    if (precision && aim.mat.defect && !aim.clump) {
      aim.leaving = { t: 0, dur: 0.26, fx: aim.x, fy: aim.y, tx: aim.x, ty: aim.y - 18 };
      aim.held = false;
      this.cleaned.push({ matId: aim.matId, x: aim.x, y: aim.y });
      this.fxQueue.push({ type: 'zap', x: aim.x, y: aim.y, matId: aim.matId });
      this.holdFx = 0.35;
      return;
    }
    const attach = (p) => {
      p.held = true;
      p.sweepT = 0;                   // 손에 든 알갱이는 더 이상 '쓸려 온' 것이 아니다
      p.autoish = false;              // 손으로 집었으니 자동 처리로 세지 않는다
      p.slot = this.held.length;
      const d = Math.max(1, Math.hypot(tool.x - p.x, tool.y - p.y));
      p.vx = (tool.x - p.x) / d * 460;
      p.vy = (tool.y - p.y) / d * 460;
      p.lift = 1;
      if (p.gold) this.goldGrabs.push({ x: p.x, y: p.y });
      this.held.push(p);
      this.fxQueue.push({ type: 'grab', x: p.x, y: p.y, matId: p.matId, gold: !!p.gold });
    };
    // ① 조준한 알갱이는 종류와 무관하게 반드시 집힌다
    attach(aim);
    // ② 남는 자리는 '가까운 순서대로' 채운다 — 기본은 종류 무관,
    //    '동색 선별 집기'를 샀을 때만 첫 알갱이의 종류로 거른다.
    for (let i = 1; i < cand.length && this.held.length < cap; i++) {
      const p = cand[i].p;
      if (p.held) continue;
      if (sameKind && p.matId !== targetMat) continue;
      attach(p);
    }
    this.holdFx = 0.35;
    this.lastGrabKind = targetMat;
  }

  // ─── v12: 공명 연쇄 — 제 접시에 담긴 공명 알갱이가 주변 같은 종류를 끌어온다.
  // 한 알을 담았는데 세 알이 따라 들어오는 순간이 이 게임의 '연쇄 자동화' 맛이다.
  resonanceBurst(p, zi) {
    const z = this.zones[zi];
    if (!z || !p.resonant) return null;
    p.resonant = false;
    const lv = (this.mods && this.mods.resonance) || 0;
    const R = (MUTATE.resonantR + 45 * lv) * this.scale;
    const want = MUTATE.resonantPull + lv;
    const cx = z.bx != null ? z.bx : z.x + z.w * 0.5;
    const cy = z.by != null ? z.by : z.y + z.h * 0.6;
    const cand = [];
    for (const q of this.grains) {
      if (q === p || q.leaving || q.held || q.arm || q.matId !== p.matId) continue;
      if (q.zone === zi) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > R) continue;
      cand.push({ q: q, d: d });
    }
    cand.sort((a, b) => a.d - b.d);
    const links = [];
    for (let i = 0; i < cand.length && i < want; i++) {
      const q = cand[i].q;
      const dx = cx - q.x, dy = cy - q.y;
      const dl = Math.max(1, Math.hypot(dx, dy));
      const sp = MUTATE.resonantSpeed * (0.55 + 0.45 * (1 - cand[i].d / R));
      q.vx += (dx / dl) * sp;
      q.vy += (dy / dl) * sp;
      q.slick = Math.max(q.slick || 0, 0.3);
      q.sleep = 0;
      q.autoish = true;
      links.push({ x: q.x, y: q.y });
    }
    this.fxQueue.push({ type: 'resonance', x: p.x, y: p.y, n: links.length, links: links, matId: p.matId, zi: zi });
    return links.length;
  }

  // ─── v12: 쓸기 충격파 — 쓸기 힘 2단계부터, 빠른 쓸기가 앞쪽에 한 번에 터뜨린다.
  sweepShock(x, y, dirx, diry, R, power) {
    const grains = this.grains;
    let broken = 0, pushed = 0, defects = 0;
    const len = Math.max(1, Math.hypot(dirx, diry));
    const ux = dirx / len, uy = diry / len;
    for (let i = 0; i < grains.length; i++) {
      const p = grains[i];
      if (p.leaving || p.held || p.arm) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      // 진행 방향 앞쪽 절반만 (뒤로 밀려나는 느낌 방지)
      const dot = (dx * ux + dy * uy) / Math.max(1, d);
      if (dot < -0.28) continue;
      const k = 1 - d / R;
      if (p.clump) {
        const need = p.clump.gem ? MUTATE.gemBreakSpeed : CLUMP.breakSpeed;
        // 충격파는 쓸기 힘과 무관하게 덩어리를 깬다 (원석은 위력이 더 필요)
        if (power >= (p.clump.gem ? need * 0.85 : 120)) { this.breakClump(p, { auto: false, shock: true }); broken++; }
        continue;
      }
      const f = power * (0.45 + 0.55 * k);
      p.vx += ux * f + (dx / Math.max(1, d)) * f * 0.35;
      p.vy += uy * f + (dy / Math.max(1, d)) * f * 0.35;
      if (p.mat.defect) { p.vx *= 1.25; p.vy *= 1.25; defects++; }
      p.slick = Math.max(p.slick || 0, 0.2);
      p.sleep = 0;
      p.sweepT = 0;   // 충격파로 날아간 알갱이는 '쓸어 온' 것이 아니다 — 담겨도 된다
      pushed++;
    }
    this.shockCount = (this.shockCount || 0) + 1;
    if (this.fxQueue.length < 120) this.fxQueue.push({ type: 'shock', x: x, y: y, R: R, broken: broken, pushed: pushed, defects: defects });
    return { broken: broken, pushed: pushed, defects: defects };
  }

  releaseAll() {
    const tvx = this.lastToolVX || 0, tvy = this.lastToolVY || 0;
    for (const p of this.held) {
      p.held = false;
      p.lift = 0;
      p.sweepT = 0;                   // 집어서 내려놓은 알갱이는 접시 턱을 넘을 수 있다
      const zi = this.zoneAt(p.x, p.y);
      const z = this.zones[zi];
      const damp = z ? 0.18 : 0.38;
      const maxSpd = z ? 240 : 520;
      let rvx = tvx * damp, rvy = tvy * damp;
      const rsp = Math.hypot(rvx, rvy);
      if (rsp > maxSpd) { rvx = (rvx / rsp) * maxSpd; rvy = (rvy / rsp) * maxSpd; }
      p.vx = rvx;
      p.vy = rvy;
      p.sleep = 0;
      // a grain set down by hand straight into its own bay counts as a
      // deliberate placement — worth a little extra at cash-in
      p.zone = zi;
      if (z) {
        // v12: 손으로 담은 '제 접시' 알갱이를 실제 분류 수로 센다 — 체인 콤보와
        // 자동화 비율이 이 카운터를 읽는다 (예전엔 장치가 옮긴 것만 세어,
        // 손으로 담아도 자동화 100%로 보이는 구멍이 있었다).
        if (z.mats.indexOf(p.matId) >= 0 && !p.mat.defect && !p.counted) {
          p.counted = true;
          this.playerPlaced++;
        }
        this.fxQueue.push({
          type: 'drop', x: p.x, y: p.y, matId: p.matId,
          home: z.mats.indexOf(p.matId) >= 0
        });
        // 오입됐던 알갱이를 꺼내 제 접시에 다시 넣으면 정상 분류로 센다
        // (처음부터 제 접시에 놓은 알갱이의 집계는 기존 규칙 그대로 둔다)
        if (z.mats.indexOf(p.matId) >= 0 && !p.counted && p.misplaced) {
          p.counted = true;
          this.playerPlaced++;
        }
        // v12: 손으로 담아도 공명은 터진다 (제 접시에 놓았을 때)
        if (p.resonant && z.mats.indexOf(p.matId) >= 0) this.resonanceBurst(p, zi);
      }
      if (z && z.mats.indexOf(p.matId) >= 0 && !p.precise) {
        p.precise = true;
        this.preciseDrops.push({ x: p.x, y: p.y, gold: !!p.gold });
      }
    }
    this.held.length = 0;
    this.pinchActive = false;
  }

  // 드레인: 게임이 한 프레임에 한 번 손맛 이벤트를 가져간다.
  takeFx() {
    if (!this.fxQueue.length) return null;
    const out = this.fxQueue.slice();
    this.fxQueue.length = 0;
    return out;
  }

  takePreciseDrops() {
    if (!this.preciseDrops.length) return null;
    const out = this.preciseDrops.slice();
    this.preciseDrops.length = 0;
    return out;
  }

  // -------------------------------------------------------------- table tap
  pulse(x, y, radius, power) {
    this.pulseFX.push({ x: x, y: y, r: 0, R: radius, t: 0, life: 0.55 });
    const maxR = this.maxRadius() / Math.max(0.2, this.scale);
    for (const p of this.grains) {
      if (p.leaving) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.5) continue;
      const f = Math.pow(1 - d / radius, 1.4) * power;
      // Brazil-nut effect: a table tap shakes the pile upward and sideways,
      // and the biggest grains climb furthest, so clumps loosen and separate.
      const bn = clamp(p.r / (maxR * this.scale), 0, 1);
      const sizeK = 0.35 + bn * 1.25;
      const dens = 1 / (0.75 + p.mat.mass);
      const rad = f * 0.62 * sizeK * dens;
      p.vx += (dx / d) * rad * 0.8 + (Math.random() - 0.5) * f * 0.34 * sizeK * dens;
      p.vy += (dy / d) * rad * 0.8 - f * 0.30 * sizeK * dens + (Math.random() - 0.5) * f * 0.22 * sizeK * dens;
      if (this.mods && this.mods.perks && this.mods.perks.shockCohesion) {
        const zi = this.zoneIndexFor(p.matId);
        const z = zi >= 0 ? this.zones[zi] : null;
        if (z) {
          const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
          const zd = Math.max(1, Math.hypot(zx - p.x, zy - p.y));
          p.vx += ((zx - p.x) / zd) * f * 0.85;
          p.vy += ((zy - p.y) / zd) * f * 0.85;
        }
      }
      p.spin += (Math.random() - 0.5) * 0.5;
      p.sleep = 0;
      // 공명 파동 강화: 같은 재질이 제 베이 쪽으로 자연스럽게 쏠린다
      const acoustic = (this.mods && this.mods.acoustic) || 0;
      if (acoustic > 0) {
        const zi = this.zoneIndexFor(p.matId);
        const z2 = zi >= 0 ? this.zones[zi] : null;
        if (z2 && p.zone !== zi) {
          const zx = z2.x + z2.w * 0.5, zy = z2.y + z2.h * 0.5;
          const zl = Math.max(1, Math.hypot(zx - p.x, zy - p.y));
          const k2 = f * 0.95 * acoustic;
          p.vx += ((zx - p.x) / zl) * k2;
          p.vy += ((zy - p.y) / zl) * k2;
          p.slick = Math.max(p.slick || 0, 0.3);
        }
      }
      // 무중력 집기: 보석은 톡에도 깨지지 않는다
      if (p.mat.fragile && !(this.mods && this.mods.gemSafe)) {
        const hit = f * p.mat.mass * sizeK;
        if (hit > 330) { this.crackGrain(p); }
        else if (hit > 200) { p.cracks = Math.min(2, p.cracks + 1); }
      }
    }
    // pinch release on tap
    this.releaseAll();
  }

  // ─── v11 액티브 스킬: 진공 정렬 파동 ─────────────────────────────────
  // 커서를 중심으로 테이블을 한 번 크게 훑는다. 알갱이는 각자의 접시 쪽으로,
  // 불량은 폐기 존 쪽으로 밀려가고, 덩어리는 그 자리에서 깨진다.
  sortWave(x, y, radius, opts) {
    const o = opts || {};
    const mult = o.power || 1;
    const impulse = SKILL.impulse * mult;
    const swirl = SKILL.swirl * mult;
    const R = Math.max(80, radius);
    this.skillFx.push({ x: x, y: y, t: 0, life: 0.75, R: R });
    if (this.skillFx.length > 6) this.skillFx.splice(0, this.skillFx.length - 6);
    let moved = 0, broken = 0;
    for (const p of this.grains) {
      if (p.leaving || p.held || p.arm) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      if (p.clump) { this.breakClump(p, { auto: false }); broken++; continue; }
      const fall = Math.pow(1 - Math.min(1, d / R), 1.2);
      const zi = this.zoneIndexFor(p.matId);
      const z = zi >= 0 ? this.zones[zi] : null;
      const inHome = z && p.zone === zi;
      let tx, ty, k = fall;
      if (p.mat.defect && this.bin) { tx = this.bin.bx; ty = this.bin.by; }
      else if (z) { tx = z.x + z.w * 0.5; ty = z.y + z.h * 0.5; }
      else { tx = x; ty = y; }
      if (inHome) k *= 0.22;                 // 제 접시에 있는 알갱이는 건드리지 않는다
      const l = Math.max(1, Math.hypot(tx - p.x, ty - p.y));
      const nd = Math.max(1, d);
      p.vx += ((tx - p.x) / l * impulse * SKILL.homePull + (-dy / nd) * swirl) * k;
      p.vy += ((ty - p.y) / l * impulse * SKILL.homePull + (dx / nd) * swirl) * k;
      p.slick = Math.max(p.slick || 0, 0.38);
      p.autoish = false;                     // 손으로 쓴 스킬이므로 자동 처리로 세지 않는다
      p.sleep = 0;
      moved++;
    }
    this.skillPulse = 1;
    return { moved: moved, broken: broken };
  }

  crackGrain(p) {
    p.cracks = 3;
    p.cracked = true;
    this.damaged++;
    p.vx += (Math.random() - 0.5) * 220;
    p.vy += (Math.random() - 0.5) * 220;
  }

  // ---------------------------------------------------------------- devices
  applyDevices(dt, t) {
    this.blowerStream = null;
    if (!this.devices.length) return;
    for (const d of this.devices) {
      if (!d.on) {
        // 꺼진 로봇이 들고 있던 알갱이는 놓아 준다 — 팔이 멈춘 채 알갱이가
        // 공중에 붙어 집히지도 않게 되는 일을 막는다
        if (d.type === 'robot') this.releaseRobotArms(d);
        continue;
      }
      if (d.type === 'blower') this.deviceBlower(d, dt, t);
      else if (d.type === 'magnet') this.deviceMagnet(d, dt);
      else if (d.type === 'vibrator') this.deviceVibrator(d, dt, t);
      else if (d.type === 'robot') this.deviceRobot(d, dt);
    }
  }

  // ─── v11 장치 4종 ────────────────────────────────────────────────────
  // 송풍 노즐: 가벼운 알갱이·불량을 조준한 방향으로 확실히 밀어낸다.
  // 질량 게이트는 레벨/강화로 열리고, 불량은 같은 질량이라도 더 세게 날아간다.
  deviceBlower(d, dt, t) {
    const tune = d.tune || { power: 1, len: 1, width: 1 };
    const lvl = Math.max(0, (d.level || 1) - 1);
    const eff = d.eff || 1;
    const power = BLOWER.basePower * (1 + BLOWER.levelPower * lvl) * (tune.power || 1) * eff;
    const gate = BLOWER.massGate + BLOWER.gatePerLevel * lvl + 0.05 * Math.max(0, (tune.power || 1) - 1);
    const ang = d.angle == null ? Math.PI : d.angle;
    const dirx = Math.cos(ang);
    const diry = Math.sin(ang);
    const ox = d.x + dirx * (d.w * 0.5 + 4);
    const oy = d.y + diry * (d.h * 0.5 + 4);
    const len = Math.hypot(this.bounds.w, this.bounds.h) * BLOWER.lengthBase
      * (1 + BLOWER.levelLength * lvl) * (tune.len || 1);
    const width0 = (BLOWER.widthBase * (1 + BLOWER.levelWidth * lvl) * (tune.width || 1)) * this.scale;
    const wob = Math.sin(t * 3.1) * BLOWER.wobble * width0;
    this.blowerStream = { ox: ox, oy: oy, dirx: dirx, diry: diry, len: len, width: width0, wob: wob, on: !!d.on, ang: ang, gate: gate };
    if (!d.on) return;
    let moved = 0;
    for (const p of this.grains) {
      if (p.leaving || p.held || p.arm) continue;
      const m = p.mat.mass;
      const defect = !!p.mat.defect;
      if (m >= gate && !defect) continue;                // 무거운 알갱이: 바람에 끄떡없다
      const ratio = clamp((gate - m) / Math.max(0.05, gate), 0.08, 1);
      const dx = p.x - ox, dy = p.y - oy;
      const along = dx * dirx + dy * diry;
      if (along < -6 || along > len) continue;
      const side = Math.abs(dx * -diry + dy * dirx);
      const spread = width0 + Math.max(0, along) * BLOWER.widthSlope + wob;
      if (side > spread) continue;
      const fat = Math.pow(1 - Math.max(0, along) / len, 0.7) * (1 - side / spread * 0.9);
      const defectK = defect ? BLOWER.defectBoost : 1;
      const acc = power * Math.pow(ratio, 1.05) * fat * defectK / Math.pow(Math.max(0.12, m), 0.6);
      const cap = BLOWER.maxSpeed * (0.55 + 0.45 * ratio) * (1 + 0.10 * lvl);
      const cur = p.vx * dirx + p.vy * diry;
      if (cur < cap) {
        const add = Math.min(acc * dt, cap - cur);
        p.vx += dirx * add;
        p.vy += diry * add;
      }
      // 노즐 중심 쪽으로 살짝 모아 부채꼴 밖으로 흩어지지 않게
      const perp = (dx * -diry + dy * dirx) / Math.max(1, spread);
      p.vx += -perp * -diry * 60 * dt;
      p.vy += -perp * dirx * 60 * dt;
      p.vy += Math.sin(t * 7 + p.seed * 6) * acc * dt * BLOWER.wobble;
      p.spin += acc * dt * 0.00025;
      p.autoish = true;
      p.blownT = 1.6;    // v12 AGY 공장 시너지: 송풍기 기류 태그 (진동 레일 가속 연결)
      p.sleep = 0;
      moved++;
    }
    this.blowerNoise = moved;
  }

  // 정전기 선별기: 한 종류를 골라 그 알갱이만 '제 접시'로 끌어당긴다.
  // 쇠붙이(magnetic)는 고른 종류와 무관하게 약하게 따라온다.
  deviceMagnet(d, dt) {
    const eff = d.eff || 1;
    const lvl = d.level || 1;
    // 0.6초마다 대상 종류를 다시 고른다 (UI에서 고른 종류가 있으면 그대로)
    d._pickT = (d._pickT || 0) - dt;
    const available = {};
    for (const z of this.zones) for (const m of z.mats) available[m] = true;
    if (!d.pick || !available[d.pick]) d.pick = null;
    if (d._pickT <= 0) {
      d._pickT = 0.6;
      if (!d.pick) {
        // 제자리를 벗어난 알갱이가 가장 많은 종류를 고른다
        const counts = {};
        for (const p of this.grains) {
          if (p.leaving || p.held || p.arm || p.mat.defect) continue;
          const home = this.zoneIndexFor(p.matId);
          if (home < 0 || p.zone === home) continue;
          counts[p.matId] = (counts[p.matId] || 0) + 1;
        }
        let bestK = null, bestN = 0;
        for (const k in counts) if (counts[k] > bestN) { bestN = counts[k]; bestK = k; }
        d._auto = bestK;
      }
    }
    const kind = d.pick || d._auto || null;
    d._kind = kind;
    if (!kind && !this.grains.length) return;
    const R = 190 + lvl * 80;
    const str = (1500 + lvl * 1300) * eff;
    let n = 0;
    for (const p of this.grains) {
      if (p.leaving || p.held || p.arm) continue;
      const home = this.zoneIndexFor(p.matId);
      if (home < 0) continue;
      if (p.zone === home) continue;                    // 이미 제 접시
      const isKind = kind && p.matId === kind;
      const isMetal = !!p.mat.magnetic && !p.mat.defect;
      if (!isKind && !isMetal) continue;
      const dDev = Math.hypot(p.x - d.x, p.y - d.y);
      if (dDev > R) continue;
      const z = this.zones[home];
      if (!z) continue;
      const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
      const zl = Math.max(1, Math.hypot(zx - p.x, zy - p.y));
      const near = 1 - dDev / R;
      const f = (isKind ? str : str * 0.55) * (0.25 + 0.75 * near);
      // 제 접시 방향이 주(主), 장치 쪽으로 살짝 당겨 '끌려가는' 느낌을 준다
      p.vx += (((zx - p.x) / zl) * 0.78 + ((d.x - p.x) / Math.max(1, dDev)) * 0.22) * f * dt;
      p.vy += (((zy - p.y) / zl) * 0.78 + ((d.y - p.y) / Math.max(1, dDev)) * 0.22) * f * dt;
      p.slick = Math.max(p.slick || 0, 0.06);
      p.autoish = true;
      p.sleep = 0;
      n++;
    }
    this.magnetNoise = n;
  }

  // 진동 선별 레일: 테이블을 가로지르는 컨베이어. 올라온 무리의 뭉침을 풀고,
  // 작은 알갱이일수록 빠르게 제 접시 쪽으로 실어 보낸다.
  deviceVibrator(d, dt, t) {
    const lvl = d.level || 1;
    const eff = d.eff || 1;
    const railY = d.y;
    const halfW = (d.w || this.bounds.w) * 0.5;
    const band = (d.h || 20) * 0.5 + 12;
    const carry = (1.0 + 0.42 * (lvl - 1)) * eff;
    const gateR = (4.4 + 0.85 * lvl) * this.scale * (this.grainScale || 1);
    d._wave = Math.sin(t * 42) * 0.5 + 0.5;
    let hot = 0;
    for (let i = 0; i < this.grains.length; i++) {
      const p = this.grains[i];
      if (p.leaving || p.held || p.arm) continue;
      const dx = p.x - d.x;
      if (Math.abs(dx) > halfW + p.r) continue;
      const dy = p.y - railY;
      const reach = band + p.r;
      if (Math.abs(dy) > reach) continue;
      const fall = 1 - clamp(Math.abs(dy) / reach, 0, 1);
      // ① 뭉침 풀기 — 레일 위에서 잘게 떨린다
      const jitter = (70 + lvl * 26) * fall;
      p.vx += Math.sin(t * 47 + p.seed * 11) * jitter * dt;
      p.vy += Math.cos(t * 41 + p.seed * 7) * jitter * 0.6 * dt;
      // ② 제 접시로 이송 — 작은 알갱이는 빠르게, 큰 알갱이는 느리게
      const zi = this.zoneIndexFor(p.matId);
      const z = zi >= 0 ? this.zones[zi] : null;
      if (z) {
        const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
        const zl = Math.max(1, Math.hypot(zx - p.x, zy - p.y));
        const sizeK = clamp(gateR / Math.max(1.2, p.r), 0.28, 1.5);
        // v12 AGY 공장 시너지 ①: 송풍기 바람을 타고 레일에 올라오면 기류 가속 ×1.65
        let windBoost = 1;
        if (p.blownT > 0) {
          windBoost = 1.65;
          p.blownT = 0;
          this.synergyCount = (this.synergyCount || 0) + 1;
          if (this.fxQueue.length < 90) this.fxQueue.push({ type: 'synergy', kind: 'windRail', x: p.x, y: p.y });
        }
        const acc = 560 * carry * sizeK * fall * windBoost;
        p.vx += ((zx - p.x) / zl) * acc * dt;
        p.vy += (((zy - p.y) / zl) * acc * 0.6 + (railY - p.y) * 1.4) * dt;
        if (Math.abs(dy) < band) {
          p.autoish = true;
          p.railedT = 2.0; // v12 AGY 공장 시너지: 레일 이송 태그 (로봇 팔 오버클럭 연결)
        }
      }
      p.slick = Math.max(p.slick || 0, 0.05);
      p.sleep = 0;
      hot++;
    }
    this.railNoise = hot;
  }

  // 자동 로봇 팔: 알갱이를 실제로 집어 제 접시에 옮겨 담는다.
  // v11 R1: 레벨만큼 팔이 '실제로' 늘어난다 — 팔마다 따로 조준·집기·운반·내려놓기.
  //   d.armsList[0] 이 대표 팔이고 d.rs 는 그 별칭이다 (기존 렌더·QA 호환).
  //   d.x / d.y 는 대표 팔의 위치(장치 몸통 판정),
  //   d.movingArms 는 지금 움직이는 팔 수 — 서보 소리는 이 값만 본다.
  robotArm(i, count, restX, restY) {
    // 팔마다 설 자리를 조금씩 나눈다 — 2·3번 팔이 같은 픽셀에 겹쳐 서지 않게
    const off = count <= 1 ? 0 : (i - (count - 1) * 0.5) * 30;
    const ry = restY + (count > 1 ? Math.abs(off) * 0.12 : 0);
    return {
      x: restX + off, y: ry,
      restX: restX + off, restY: ry,
      t: 0, phase: 'seek', target: null, carry: [], wait: 0.07 * i,
      moving: false, movingT: 0, i: i
    };
  }

  deviceRobot(d, dt) {
    const lvl = d.level || 1;
    const eff = d.eff || 1;
    const count = Math.min(3, Math.max(1, lvl));
    const speed = (170 + lvl * 70) * eff;
    // R1: 팔이 늘어난 만큼 한 팔이 드는 알은 줄인다 — Lv1 1알, Lv2 2알(팔2),
    // Lv3 3알(팔3), Lv4 6알(팔3×2). 단계마다 자연스럽게 1.5~2배씩만 강해진다.
    const cap = lvl >= 4 ? 2 : 1;
    const restX = d.restX != null ? d.restX : (d.px != null ? d.px : d.x);
    const restY = d.restY != null ? d.restY : (d.py != null ? d.py : d.y);
    if (!Array.isArray(d.armsList)) d.armsList = [];
    // 레벨이 올라 팔이 늘면 새 팔을 만들고, 줄면 남는 팔이 든 알갱이를 내려놓는다
    while (d.armsList.length < count) d.armsList.push(this.robotArm(d.armsList.length, count, restX, restY));
    if (d.armsList.length > count) {
      for (let i = count; i < d.armsList.length; i++) {
        const a = d.armsList[i];
        for (const p of a.carry) { p.held = false; p.arm = null; p.vy = 60; p.sleep = 0; }
        a.carry.length = 0; a.target = null;
      }
      d.armsList.length = count;
    }
    for (let i = 0; i < d.armsList.length; i++) {
      const a = d.armsList[i];
      if (a.i !== i) a.i = i;
      if (a.x == null || !Number.isFinite(a.x)) { a.x = restX; a.y = restY; }
    }
    d.rs = d.armsList[0];          // 기존 단일 팔(d.rs) 호환 별칭
    d.arms = count;
    // 이전 프레임에서 남은 팔 표시 정리 — 어떤 팔도 들고 있지 않은데 arm 이 남아 있으면 푼다
    for (const p of this.grains) {
      if (p.arm !== d) continue;
      let carried = false;
      for (const a of d.armsList) { if (a.carry.indexOf(p) >= 0) { carried = true; break; } }
      if (!carried) { p.held = false; p.arm = null; p.sleep = 0; }
    }
    // 같은 알갱이를 두 팔이 동시에 노리지 않게 예약표를 만든다 (팔 → 알갱이)
    const claimed = new Map();
    for (const a of d.armsList) {
      if (a.target) claimed.set(a.target, a);
      for (const p of a.carry) claimed.set(p, a);
    }
    const ctx = { speed: speed, cap: cap, claimed: claimed, restX: restX, restY: restY };
    let movingArms = 0;
    for (const a of d.armsList) {
      this.robotArmStep(d, a, dt, ctx);
      if (a.moving) movingArms++;
    }
    d.movingArms = movingArms;
    d.x = d.rs.x; d.y = d.rs.y;
    d.armReach = 30 + lvl * 5;
  }

  // 로봇 팔이 들고 있던 알갱이를 모두 놓는다 (장치 OFF·이동·레벨 축소)
  releaseRobotArms(d) {
    const list = d && d.armsList;
    if (Array.isArray(list)) {
      for (const a of list) {
        for (const p of a.carry) {
          p.held = false;
          p.arm = null;
          p.vx = (Math.random() - 0.5) * 30;
          p.vy = 50 + Math.random() * 40;
          p.sleep = 0;
        }
        a.carry.length = 0;
        a.target = null;
        a.moving = false;
      }
    }
    if (d) d.movingArms = 0;
  }

  // 팔 하나의 한 프레임: seek(찾기) → carry(옮기기) → 내려놓기.
  robotArmStep(d, a, dt, ctx) {
    const claimed = ctx.claimed;
    const claim = (p) => { if (p) claimed.set(p, a); };
    const unclaim = (p) => { if (p && claimed.get(p) === a) claimed.delete(p); };
    // 들고 있는 알갱이는 팔 끝을 따라온다
    for (const p of a.carry) {
      if (p.dead || p.leaving) continue;
      p.x = a.x + (Math.random() - 0.5) * 2;
      p.y = a.y + (Math.random() - 0.5) * 2;
      p.held = true;
      p.arm = d;
      p.sleep = 0;
      claim(p);
    }
    if (a.overclock > 0) a.overclock = Math.max(0, a.overclock - dt);
    const armSpeed = ctx.speed * (a.overclock > 0 ? 1.45 : 1);
    const goTo = (tx, ty) => {
      const dx = tx - a.x, dy = ty - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        const step = Math.min(dist, armSpeed * dt);
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
        a.moving = true;
        a.movingT = 0.2;
      } else a.moving = false;
      return dist;
    };

    if (a.phase === 'carry') {
      const first = a.carry[0];
      if (!first || first.dead || first.leaving) { a.carry.length = 0; a.phase = 'seek'; return; }
      const zi = this.zoneIndexFor(first.matId);
      const z = zi >= 0 ? this.zones[zi] : null;
      if (!z) { a.phase = 'seek'; return; }
      const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.42;
      const dist = goTo(zx, zy);
      if (dist < 16) {
        // 내려놓기 — 제 접시 안이므로 자동 분류로 센다
        for (const p of a.carry) {
          p.held = false;
          p.arm = null;
          p.vx = (Math.random() - 0.5) * 40;
          p.vy = 40 + Math.random() * 40;
          p.sleep = 0;
          p.zone = this.zoneAt(p.x, p.y);
          const home = this.zoneIndexFor(p.matId);
          if (p.zone === home) {
            if (!p.counted) { p.counted = true; this.autoPlaced++; }
          }
          unclaim(p);
        }
        this.fxQueue.push({ type: 'drop', x: a.x, y: a.y, matId: first.matId, home: true, auto: true });
        a.carry.length = 0;
        a.phase = 'seek';
        a.wait = 0.10 + Math.random() * 0.10 + a.i * 0.03;
        a.moving = false;
      }
      return;
    }

    // seek
    if (a.wait > 0) { a.wait -= dt; a.moving = false; return; }
    if (a.target) {
      const t = a.target;
      const owner = claimed.get(t);
      if (t.dead || t.leaving || t.held || t.arm || t.clump || (owner && owner !== a)) {
        unclaim(t);
        a.target = null;
      }
    }
    if (!a.target) {
      let best = null, bestS = 1e9;
      for (const p of this.grains) {
        if (p.leaving || p.held || p.arm || p.clump || p.mat.defect) continue;
        if (claimed.has(p)) continue;
        const zi = this.zoneIndexFor(p.matId);
        if (zi < 0 || p.zone === zi) continue;
        const z = this.zones[zi];
        if (!z) continue;
        const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
        // 가까우면서 제 접시에서 먼 알갱이부터
        const s = Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - zx, p.y - zy) * 0.25;
        if (s < bestS) { bestS = s; best = p; }
      }
      a.target = best;
      claim(best);
    }
    if (!a.target) { goTo(a.restX != null ? a.restX : ctx.restX, a.restY != null ? a.restY : ctx.restY); return; }
    const tgt = a.target;
    const dist = goTo(tgt.x, tgt.y);
    if (dist < 14 + tgt.r) {
      // 집기
      tgt.held = true;
      tgt.arm = d;
      tgt.sleep = 0;
      // v12 AGY 공장 시너지 ②: 진동 레일에서 나온 알갱이를 로봇이 집으면 팔 오버클럭(1.45배) + 체인 유지
      if (tgt.railedT > 0) {
        tgt.railedT = 0;
        a.overclock = 1.6;
        this.synergyCount = (this.synergyCount || 0) + 1;
        if (this.fxQueue.length < 90) this.fxQueue.push({ type: 'synergy', kind: 'railRobot', x: tgt.x, y: tgt.y });
      }
      a.carry.push(tgt);
      claim(tgt);
      a.target = null;
      // 로봇 팔이 집는 순간의 짧은 기계 클릭 — game.js가 servoTick()으로 받는다
      if (this.fxQueue.length < 90) this.fxQueue.push({ type: 'robotPick', x: tgt.x, y: tgt.y, matId: tgt.matId });
      // 여러 알을 드는 레벨이면 곧바로 다음 알을 찾는다
      if (a.carry.length < ctx.cap) {
        let best = null, bestS = 1e9;
        for (const p of this.grains) {
          if (p.leaving || p.held || p.arm || p.clump || p.mat.defect) continue;
          if (p.matId !== tgt.matId) continue;
          if (claimed.has(p)) continue;
          const zi = this.zoneIndexFor(p.matId);
          if (zi < 0 || p.zone === zi) continue;
          const s = Math.hypot(p.x - a.x, p.y - a.y);
          if (s < 260 && s < bestS) { bestS = s; best = p; }
        }
        if (best) { a.target = best; claim(best); goTo(best.x, best.y); return; }
      }
      a.phase = 'carry';
      return;
    }
  }

  // ------------------------------------------------------------------- step
  step(dt, tool) {
    dt = Math.min(dt, 1 / 30);
    this.time += dt;
    if (tool) { this.lastToolVX = tool.vx; this.lastToolVY = tool.vy; }
    this.buildGrid();
    this.applyTool(tool);
    this.applyGear(dt, tool);
    this.applyMagnetSweep(dt, tool);
    this.updatePinch(dt, tool);
    this.applyRails(dt);
    this.applyStatic(dt);
    this.applyDevices(dt, this.time);
    this.applyZoneMods(dt);

    const b = this.bounds;
    const grains = this.grains;
    for (let i = grains.length - 1; i >= 0; i--) {
      const p = grains[i];
      if (p.leaving) { this.stepLeave(p, dt); if (p.dead) grains.splice(i, 1); continue; }
      if (p.held) continue;
      if (p.appear < 1) {
        p.appear = Math.min(1, p.appear + dt * 6.5);
        const s = 0.55 + 0.45 * p.appear;
        p.r = p.r0 * this.scale * s;
      }
      // v11: 낙하 타이머 — 물리에 영향을 주지 않고 '언제 바닥에 닿는가'만 센다
      if (p.fall && !p.fall.landed) {
        p.fall.t += dt;
        if (p.fall.t >= p.fall.delay + p.fall.dur) {
          p.fall.landed = true;
          this.landCount++;
          // 착지 반동: 살짝 튀어 옆으로 퍼진다 (높이 높을수록 더 크게)
          p.vx += (p.fall.bx || 0) * 0.55;
          p.vy += (p.fall.by || 0) * 0.55;
          p.sleep = 0;
          if (this.fxQueue.length < 90) {
            this.fxQueue.push({ type: 'land', x: p.x, y: p.y, r: p.r, matId: p.matId, gold: !!p.gold, h: p.fall.h || 0 });
          }
        }
      }
      if (p.slick > 0) p.slick = Math.max(0, p.slick - dt);
      if (p.sweepT > 0) p.sweepT = Math.max(0, p.sweepT - dt);
      if (p.blownT > 0) p.blownT = Math.max(0, p.blownT - dt);
      if (p.railedT > 0) p.railedT = Math.max(0, p.railedT - dt);
      const speed = Math.hypot(p.vx, p.vy);
      if (speed < 3.2) {
        p.sleep += dt;
        if (p.sleep > 0.25) { p.vx = 0; p.vy = 0; p.spin *= 0.7; }
      } else {
        p.sleep = 0;
        // table friction with a hard stop — 미끄러짐 강화(wax)가 마찰을 줄인다
        const slick = p.slick > 0 ? 0.16 : 1;
        const wax = (this.mods && this.mods.wax) || 1;
        const decel = (320 + p.mat.friction * 2700 + speed * 2.0) * slick * wax;
        const k = Math.max(0, 1 - (decel / Math.max(1, speed)) * dt);
        p.vx *= k; p.vy *= k;
      }
      const px0 = p.x, py0 = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.ang += p.spin * dt * 6;
      p.spin *= Math.max(0, 1 - 5 * dt);
      // table walls
      const r = p.r;
      if (p.x < b.x + r) { p.x = b.x + r; p.vx = Math.abs(p.vx) * 0.25; }
      else if (p.x > b.x + b.w - r) { p.x = b.x + b.w - r; p.vx = -Math.abs(p.vx) * 0.25; }
      if (p.y < b.y + r) { p.y = b.y + r; p.vy = Math.abs(p.vy) * 0.25; }
      else if (p.y > b.y + b.h - r) { p.y = b.y + b.h - r; p.vy = -Math.abs(p.vy) * 0.25; }
      const zPrev = p.zone;
      const zNew = this.zoneAt(p.x, p.y);
      // ─── v12 접시 테두리 (버그 2번) ─────────────────────────────────
      // 손으로 쓸어 온 알갱이는 접시 턱에 막혀 튕겨 나온다. 집어서 내려놓은
      // 알갱이(집게·로봇 팔)와 장치·파동이 보낸 알갱이는 그대로 담긴다.
      // → '한쪽만 손으로 채우고 나머지는 밀어 넣기'로 극초반 A를 받는 치즈 차단.
      if (zNew >= 0 && zNew !== zPrev && (p.sweepT || 0) > 0 && !p.held && !p.arm) {
        const z = this.zones[zNew];
        if (z) {
          let bx = p.x, by = p.y;
          if (py0 <= z.y || py0 >= z.y + z.h) {
            by = py0 <= z.y ? z.y - p.r - RIM.lift : z.y + z.h + p.r + RIM.lift;
            p.vy = -p.vy * RIM.restitution;
          } else {
            bx = px0 <= z.x ? z.x - p.r - RIM.lift : z.x + z.w + p.r + RIM.lift;
            p.vx = -p.vx * RIM.restitution;
          }
          p.x = bx; p.y = by;
          p.sleep = 0;
          p.zone = this.zoneAt(p.x, p.y);
          this.rimHits = (this.rimHits || 0) + 1;
          if (this.fxQueue.length < 110) {
            this.fxQueue.push({ type: 'rim', x: px0, y: py0, matId: p.matId, wrong: z.mats.indexOf(p.matId) < 0 });
          }
          continue;
        }
      }
      p.zone = zNew;
      if (p.zone !== zPrev && p.zone >= 0) {
        const zz = this.zones[p.zone];
        const good = zz && zz.mats.indexOf(p.matId) >= 0;
        // v12: 공명 알갱이가 제 접시에 닿으면 주변 같은 종류를 줄줄이 끌어온다
        if (good && p.resonant) this.resonanceBurst(p, p.zone);
        // v10.5 등급: 반대 칸에 '한 번이라도' 들어갔으면 센다 (넣었다 빼도 유지)
        // v11: 장치가 밀어 넣은 알갱이는 '오입'으로 세지 않는다 —
        // 플레이어가 한 번도 건드리지 않은 일로 등급을 깎지 않는다.
        // v11 R1: 들고 지나가기만 한 알갱이(손·로봇 팔)도 세지 않는다. 실제로
        // 내려놓아 접시에 들어간 것만 오입이다 — 쓸어 담다 스치는 억울함 제거.
        if (!good && !p.mat.defect && !p.autoish && !p.held && !p.arm) { this.wrongEntries++; p.misplaced = true; }
        if (this.zoneTicks.length < 12) this.zoneTicks.push({ x: p.x, y: p.y, wrong: !good });
        // v11 자동화 계측: 장치가 보낸 알갱이(autoish) / 손으로 옮긴 알갱이
        if (good && !p.mat.defect && !p.counted) {
          p.counted = true;
          if (p.autoish) this.autoPlaced++;
          else this.playerPlaced++;
        }
      }
    }
    this.resolvePairs();
    this.resolveBarriers();
    this.sweepDefects(dt);
    // keep a hard cap on speed after everything
    for (const p of grains) {
      if (p.leaving) continue;
      const s = Math.hypot(p.vx, p.vy);
      if (s > 1700) { p.vx = (p.vx / s) * 1700; p.vy = (p.vy / s) * 1700; }
    }
    // pulse visuals
    for (let i = this.pulseFX.length - 1; i >= 0; i--) {
      const f = this.pulseFX[i];
      f.t += dt;
      if (f.t > f.life) this.pulseFX.splice(i, 1);
    }
    for (let i = this.skillFx.length - 1; i >= 0; i--) {
      const f = this.skillFx[i];
      f.t += dt;
      if (f.t > f.life) this.skillFx.splice(i, 1);
    }
    if (this.skillPulse > 0) this.skillPulse = Math.max(0, this.skillPulse - dt * 2.2);
    this.contactNoise *= Math.max(0, 1 - dt * 5);
  }

  // Defect grains dropped into the bin are whisked off the table and counted.
  // v10.6: 불량 흡입 강화(smartBin)가 폐기 존 근처의 불량을 스스로 빨아들이고,
  //        연쇄 정화 강화(chain)가 버린 불량 주변 80px의 불량을 함께 소각한다.
  sweepDefects(dt) {
    const b = this.bin;
    if (!b || !this.grains.length) return;
    dt = Math.min(0.05, dt || 0.016);
    const m = this.mods || {};
    const smart = m.smartBin || 0;
    const bcx = b.x + b.w * 0.5, bcy = b.y + b.h * 0.5;
    const justBinned = [];
    for (const p of this.grains) {
      if (p.leaving || !p.mat.defect) continue;
      // 스마트 빈: 폐기 존 주변의 불량을 부드럽게 끌어당긴다
      if (smart > 0) {
        const R = 70 + 46 * smart;
        const dx = bcx - p.x, dy = bcy - p.y;
        const d = Math.hypot(dx, dy);
        if (d < R && d > 2) {
          const f = (1 - d / R) * (520 + 260 * smart);
          const cur = p.vx * (dx / d) + p.vy * (dy / d);
          if (cur < 320) {
            p.vx += (dx / d) * f * dt;
            p.vy += (dy / d) * f * dt;
          }
          p.slick = Math.max(p.slick || 0, 0.25);
          p.sleep = 0;
        }
      }
      if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
      p.leaving = { t: 0, dur: 0.3, fx: p.x, fy: p.y, tx: bcx, ty: b.y + b.h * 0.62 };
      p.held = false;
      this.cleaned.push({ matId: p.matId, x: p.x, y: p.y });
      justBinned.push(p);
    }
    // 연쇄 정화: 방금 버린 불량 주변 80px의 불량도 50% 확률로 함께 소각
    if (m.chain && justBinned.length) {
      for (const src of justBinned) {
        for (const p of this.grains) {
          if (p.leaving || !p.mat.defect) continue;
          if (Math.hypot(p.x - src.x, p.y - src.y) > 80) continue;
          if (Math.random() > 0.5) continue;
          p.leaving = { t: 0, dur: 0.26, fx: p.x, fy: p.y, tx: p.x, ty: p.y - 16 };
          p.held = false;
          this.cleaned.push({ matId: p.matId, x: p.x, y: p.y });
          this.fxQueue.push({ type: 'zap', x: p.x, y: p.y, matId: p.matId });
        }
      }
    }
    if (this.cleaned.length > 40) this.cleaned.splice(0, this.cleaned.length - 40);
  }

  // ─── v10.6: 베이 관련 강화 — 트레이 흡입 · 가이드 레일 · 자동 분류
  applyZoneMods(dt) {
    const m = this.mods || {};
    const pull = m.edgePull || 0;
    const guide = m.railGuide ? 120 : 0;
    const auto = m.autoSort || 0;
    if (!pull && !guide && !auto) return;
    const zs = this.zones;
    if (!zs.length) return;
    for (const p of this.grains) {
      if (p.leaving || p.held) continue;
      const home = this.zoneIndexFor(p.matId);
      const z = p.zone >= 0 ? zs[p.zone] : null;
      if (z) {
        const good = z.mats.indexOf(p.matId) >= 0;
        if (good) {
          // 베이 가장자리에 닿은 알갱이를 안쪽으로 부드럽게 당긴다
          if (pull > 0) {
            const edge = Math.min(p.x - z.x, z.x + z.w - p.x, p.y - z.y, z.y + z.h - p.y);
            if (edge < pull) {
              const k = 1 - Math.max(0, edge) / pull;
              const cx = z.bx != null ? z.bx : z.x + z.w * 0.5;
              const cy = z.by != null ? z.by : z.y + z.h * 0.5;
              const dx = cx - p.x, dy = cy - p.y;
              const d = Math.hypot(dx, dy) || 1;
              const f = 1500 * k;
              const cur = p.vx * (dx / d) + p.vy * (dy / d);
              if (cur < 260) {
                p.vx += (dx / d) * f * dt;
                p.vy += (dy / d) * f * dt;
                p.slick = Math.max(p.slick || 0, 0.22);
                p.sleep = 0;
              }
            }
          }
        } else if (!p.mat.defect && auto > 0) {
          // 틀린 베이에 들어온 알갱이를 중앙(테이블 가운데) 쪽으로 밀어낸다
          const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
          let dx = p.x - cx, dy = p.y - cy;
          let d = Math.hypot(dx, dy);
          if (d < 1) { dx = 1; dy = 0; d = 1; }
          const f = 2400 * auto;
          p.vx += (dx / d) * f * dt;
          p.vy += (dy / d) * f * dt;
          p.slick = Math.max(p.slick || 0, 0.3);
          p.sleep = 0;
        }
        continue;
      }
      if (guide > 0 && home >= 0) {
        // 베이 입구 120px 안의 맞는 알갱이를 안쪽으로 안내
        const g = zs[home];
        const dx = Math.max(g.x - p.x, 0, p.x - (g.x + g.w));
        const dy = Math.max(g.y - p.y, 0, p.y - (g.y + g.h));
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < guide) {
          const cx = g.x + g.w * 0.5, cy = g.y + g.h * 0.5;
          const vx = cx - p.x, vy = cy - p.y;
          const vl = Math.hypot(vx, vy) || 1;
          const f = 1800 * (1 - dist / guide);
          const cur = p.vx * (vx / vl) + p.vy * (vy / vl);
          if (cur < 300) {
            p.vx += (vx / vl) * f * dt;
            p.vy += (vy / vl) * f * dt;
            p.slick = Math.max(p.slick || 0, 0.22);
            p.sleep = 0;
          }
        }
      }
    }
  }

  takeCleaned() {
    if (!this.cleaned.length) return null;
    const out = this.cleaned.slice();
    this.cleaned.length = 0;
    return out;
  }

  takeZoneTicks() {
    if (!this.zoneTicks.length) return null;
    const out = this.zoneTicks.slice();
    this.zoneTicks.length = 0;
    return out;
  }

  takeGoldGrabs() {
    if (!this.goldGrabs.length) return null;
    const out = this.goldGrabs.slice();
    this.goldGrabs.length = 0;
    return out;
  }

  defectCount() {
    let n = 0;
    for (const p of this.grains) if (!p.leaving && p.mat.defect) n++;
    return n;
  }

  stepLeave(p, dt) {
    const L = p.leaving;
    L.t += dt;
    const k = Math.min(1, L.t / L.dur);
    const e = k * k * (3 - 2 * k);
    p.x = L.fx + (L.tx - L.fx) * e;
    p.y = L.fy + (L.ty - L.fy) * e - Math.sin(e * Math.PI) * (L.respawn ? 10 : 26);
    p.r = p.r0 * this.scale * (1 - e * 0.75);
    p.ang += dt * 3;
    if (k >= 1) {
      if (L.respawn) {
        // through the sieve and straight into its tray: the same grain, new spot
        p.x = L.tx;
        p.y = L.ty;
        p.leaving = null;
        p.appear = 0.2;
        p.r = p.r0 * this.scale * 0.8;
        p.vx = (Math.random() - 0.5) * 60;
        p.vy = (Math.random() - 0.5) * 60;
        p.zone = this.zoneAt(p.x, p.y);
      } else {
        p.dead = true;
      }
    }
  }

  zoneAt(x, y) {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return i;
    }
    return -1;
  }

  zoneIndexFor(matId) {
    for (let i = 0; i < this.zones.length; i++) {
      if (this.zones[i].mats.indexOf(matId) >= 0) return i;
    }
    return -1;
  }

  // Recount purity for the HUD. Cheap enough to run a few times per second.
  // A defect grain counts DEFECT_WEIGHT times heavier against purity.
  recount() {
    const zs = this.zones.map(() => ({ ok: 0, bad: 0, defect: 0 }));
    let ok = 0, bad = 0, badW = 0, total = 0;
    for (const p of this.grains) {
      if (p.leaving) continue;
      total++;
      const z = p.zone;
      if (z < 0 || !this.zones[z]) continue;
      if (this.zones[z].mats.indexOf(p.matId) >= 0) { zs[z].ok++; ok++; }
      else {
        zs[z].bad++; bad++;
        const w = p.mat.defect ? DEFECT_WEIGHT : 1;
        zs[z].defect += p.mat.defect ? 1 : 0;
        badW += w;
      }
    }
    this.stats = { zones: zs, ok: ok, bad: bad, badW: badW, sorted: ok + bad, total: total };
    return this.stats;
  }

  // Whisk everything inside the zones off the table into the bowls.
  collectZones() {
    const perZone = this.zones.map(() => ({ ok: 0, bad: 0, value: 0, gold: 0, precise: 0, sieve: 0 }));
    let taken = 0, precise = 0, sieve = 0;
    for (const p of this.grains) {
      if (p.leaving) continue;
      const z = p.zone;
      if (z < 0) continue;
      const zone = this.zones[z];
      const good = zone.mats.indexOf(p.matId) >= 0;
      perZone[z][good ? 'ok' : 'bad']++;
      if (good) {
        let v = p.mat.value * (p.gold ? 6 : 1);
        if (p.cracks) v *= 0.5;
        // 무중력 집기: 보석 가치 +30%
        if (p.mat.gem && this.mods && this.mods.gemBonus > 1) v *= this.mods.gemBonus;
        if (p.precise) { v *= PRECISE_BONUS; perZone[z].precise++; precise++; }
        // v10: 체를 통과해 이미 걸러진 알갱이는 분류 속도 보너스를 받는다
        if (p.sievePass) { v *= SIEVE_BONUS; perZone[z].sieve++; sieve++; }
        perZone[z].value += v;
        if (p.gold) perZone[z].gold++;
      }
      p.leaving = {
        t: 0, dur: 0.42 + Math.random() * 0.2,
        fx: p.x, fy: p.y,
        tx: zone.bx + (Math.random() - 0.5) * zone.w * 0.28,
        ty: zone.by + (Math.random() - 0.5) * 12
      };
      p.held = false;
      taken++;
    }
    this.held.length = 0;
    this.pinchActive = false;
    return { perZone: perZone, taken: taken, precise: precise, sieve: sieve };
  }

  // Sweep the leftover unsorted grains away without value (used by "clear" tools).
  flushOutsideZones() {
    for (const p of this.grains) {
      if (p.leaving || p.zone >= 0) continue;
      p.leaving = { t: 0, dur: 0.3 + Math.random() * 0.2, fx: p.x, fy: p.y, tx: this.bounds.x + this.bounds.w * 0.5, ty: this.bounds.y + this.bounds.h + 40 };
    }
  }
}

// ------------------------------------------------------------------ helpers
export function closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-6) return { x: ax, y: ay };
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return { x: ax + dx * t, y: ay + dy * t };
}

// Geometry of the two chopsticks / the blade / the intake ring, in table coords.
export function toolSegments(tool) {
  const g = toolGeometry(tool);
  const segs = [];
  const t = tool.thick;
  if (tool.blade) {
    segs.push({ ax: g.tips[0].x, ay: g.tips[0].y, bx: g.tips[1].x, by: g.tips[1].y, r: t * 0.85, tip: true });
    return segs;
  }
  if (tool.look === 'vacuum' || tool.look === 'prism') {
    // one short muzzle under the ring instead of two long shafts: everything
    // the gear does happens at the mouth
    const r = tool.look === 'prism' ? t * 2.2 : t * 1.8;
    segs.push({ ax: tool.x, ay: tool.y, bx: tool.x, by: tool.y, r: r, tip: true });
    segs.push({ ax: tool.x, ay: tool.y, bx: g.base.x * 0.55 + tool.x * 0.45, by: g.base.y * 0.55 + tool.y * 0.45, r: t * 0.9, tip: false });
    return segs;
  }
  for (let i = 0; i < 2; i++) {
    const tip = g.tips[i];
    segs.push({ ax: tip.x, ay: tip.y, bx: g.base.x, by: g.base.y, r: t * 0.85, tip: false });
    segs.push({ ax: tip.x, ay: tip.y, bx: tip.x, by: tip.y, r: t * 1.35, tip: true });
  }
  return segs;
}

export function toolGeometry(tool) {
  const gap = tool.gap;
  const d = tool.dir || { x: 0, y: 1 };
  const px = -d.y, py = d.x;
  const tips = [
    { x: tool.x + px * gap * 0.5, y: tool.y + py * gap * 0.5 },
    { x: tool.x - px * gap * 0.5, y: tool.y - py * gap * 0.5 }
  ];
  const len = tool.len;
  const base = { x: tool.x + d.x * len, y: tool.y + d.y * len };
  return { tips: tips, base: base, d: d, perp: { x: px, y: py }, len: len };
}

// v7: one tool, one mouse. There is no second collider on the table.
