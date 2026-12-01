// 쓱싹 분류대 — PC / Steam edition.
// Game state, economy, batch loop, stage flow, settings, achievements and records.

import {
  MATERIALS, STAGES, GEAR, DEVICES, UPGRADES, UPGRADE_TIERS, TIER_LABEL, GRADES, PRESTIGE, PRESTIGE_PERKS, ORDERS,
  GOLD_VARIANT, ACHIEVEMENTS, PURITY, DEFECT_WEIGHT, DEFECT_BONUS, FEVER, SEAL_BONUS, PRECISE_BONUS,
  TALENT_CARDS, GRADE_GATES, PAR, PACE, COMBO, SIEVE_BONUS, SKILL, CLUMP, MASTER_RANKS, CHAIN, MUTATE, RIM, gradeFor, gradeRank, t, fmt
} from './config.js?v=20261202v12b';
import { World, toolSegments, closestOnSeg } from './physics.js?v=20261202v12b';

const SAVE_KEY = 'sssort.pc.v4';
const LEGACY_KEYS = ['sssort.tabletop.v3'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const SETTINGS_DEFAULT = {
  master: 0.8, asmr: 0.85, sfx: 0.8,
  particles: 2, shadows: 2, fps: false
};

export const DEVICE_DEFAULTS = {
  blower: { nx: 0.208, ny: 0.44, angle: 0 },
  vibrator: { nx: 0.5, ny: 0.66, angle: 0 },
  magnet: { nx: 0.788, ny: 0.5, angle: Math.PI / 2 },
  robot: { nx: 0.42, ny: 0.74, angle: 0 }
};

export class Game {
  constructor(renderer, audio, ui) {
    this.renderer = renderer;
    this.audio = audio;
    this.ui = ui;
    this.world = new World();
    this.state = this.defaultState();
    this.lang = 'kr';
    this.batch = null;
    this.autoTimer = 0;
    this.recountTimer = 0;
    this.sinceCash = 0;
    this.paused = false;
    this.zen = false;
    this.zenClock = 0;
    this.achTimer = 0;
    this.viewW = 1280;
    this.viewH = 720;
    this.tool = {
      x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0,
      gap: 17, targetGap: 17, spread: 0, active: false,
      pinching: false, wide: false, len: 168, thick: 2.9, push: 1, grab: 15,
      blade: 0, attract: 0, dir: { x: 0, y: 1 }, spreadT: 0, spreadHint: 0,
      angle: 0, angleTarget: 0, angleHint: 0, grounded: false, spreadPct: 0.2,
      baseGap: 17, look: 'wood', sound: 'wood', gearFx: null,
      pinchSpeed: 16, glide: 1, heavy: 0, vacuumCap: 3,
      pickupCap: 1, reachK: 1
    };
    // v11: Space 액티브 스킬 쿨타임·연출용 상태
    this.skill = { cd: 0, max: SKILL.cooldown, casts: 0, lastBreak: 0 };
    this.tap = { t: 0, max: 0.24, moved: false, x: 0, y: 0 };
    this.gimmick = null;
    this.gimmickFx = { slotT: 0, sieveT: 0 };
    this.cashFx = null;
    this.fx = { serve: null, stamp: null, set: null };   // v10.5 정산 연출(접시 서빙·도장)
    this.stageFlash = 0;
    this.bonus = 0;
    this.msgTimer = 0;
    this.cleanBonus = 0;
  }

  blankUpgrades() {
    const up = {};
    for (const u of UPGRADES) up[u.id] = 0;
    return up;
  }

  defaultState() {
    return {
      v: 4,
      money: 0, total: 0, best: '—', batches: 0, prestige: 0, seals: 0, prestigeMark: 0,
      stageMax: 1, current: 1,
      tool: 'wood', tools: ['wood'],
      talents: [],
      up: this.blankUpgrades(),
      perks: {},
      order: null,
      devices: [],
      auto: false, muted: false, lang: 'kr',
      started: false,
      streak: 0, bestStreak: 0, comboT: 0, feverCharge: 0, feverT: 0, fevers: 0, hintT: 0,
      // v12: 한 배치 안의 '정확 분류 체인' + 황금 타임 웨이브
      chain: 0, chainBest: 0, chainT: 0, goldRushT: 0, rushes: 0,
      flags: { hintDone: false },
      settings: Object.assign({}, SETTINGS_DEFAULT),
      ach: {},
      meta: { playMs: 0, sortedTotal: 0, goldTotal: 0, perfects: 0, zenMs: 0, defects: 0, stages: {} }
    };
  }

  // v10: 예전에는 하나였던 강화를 여러 티어 노드로 나눴다. 옛 세이브의
  // up.reach / up.pinchCap / up.batch 레벨은 순서대로 새 노드에 옮겨 싣는다.
  migrateLegacyUp(up) {
    // v12: 같은 효과를 쪼개 놓았던 노드(reach1/2/3, pinchCap1/2/3)를 하나로 합쳤다.
    // 옛 세이브의 레벨은 새 노드 레벨로 그대로 더해진다 (총량 보존).
    const fold = { reach: ['reach1', 'reach2', 'reach3', 'reach'], pinchCap: ['pinchCap1', 'pinchCap2', 'pinchCap3', 'pinchCap'] };
    for (const id in fold) {
      let sum = 0;
      for (const old of fold[id]) { sum += up[old] || 0; delete up[old]; }
      const def = UPGRADES.find((u) => u.id === id);
      if (def) up[id] = Math.min(def.max, sum);
    }
    const legacyBatch = { batch: ['batch1', 'batch2', 'batch3'] };
    for (const old in legacyBatch) {
      let lv = up[old] || 0;
      if (!lv) continue;
      delete up[old];
      for (const id of legacyBatch[old]) {
        if (lv <= 0) break;
        const def = UPGRADES.find((u) => u.id === id);
        if (!def) continue;
        const room = Math.max(0, def.max - (up[id] || 0));
        const take = Math.min(room, lv);
        up[id] = (up[id] || 0) + take;
        lv -= take;
      }
    }
    return up;
  }

  // -------------------------------------------------------------- lifecycle
  mergeState(s) {
    const d = this.defaultState();
    const out = Object.assign(d, s || {});
    out.v = 4;
    delete out.mechMode;      // v11: 분류 방식은 사라졌다 — 옛 세이브의 값은 버린다
    out.up = this.migrateLegacyUp(Object.assign(this.blankUpgrades(), (s && s.up) || {}));
    out.perks = Object.assign({}, (s && s.perks) || {});
    if (typeof out.seals !== 'number') out.seals = 0;
    if (typeof out.prestigeMark !== 'number') out.prestigeMark = 0;
    out.settings = Object.assign({}, SETTINGS_DEFAULT, (s && s.settings) || {});
    out.meta = Object.assign(
      { playMs: 0, sortedTotal: 0, goldTotal: 0, perfects: 0, zenMs: 0, defects: 0, stages: {} },
      (s && s.meta) || {}
    );
    out.flags = Object.assign({ hintDone: false }, (s && s.flags) || {});
    if (typeof out.streak !== 'number') out.streak = 0;
    if (typeof out.bestStreak !== 'number') out.bestStreak = 0;
    if (typeof out.comboT !== 'number') out.comboT = 0;
    if (typeof out.feverCharge !== 'number') out.feverCharge = 0;
    if (typeof out.feverT !== 'number') out.feverT = 0;
    if (typeof out.fevers !== 'number') out.fevers = 0;
    if (typeof out.chain !== 'number') out.chain = 0;
    if (typeof out.chainBest !== 'number') out.chainBest = 0;
    if (typeof out.chainT !== 'number') out.chainT = 0;
    if (typeof out.goldRushT !== 'number') out.goldRushT = 0;
    if (typeof out.rushes !== 'number') out.rushes = 0;
    if (!out.meta.stages || typeof out.meta.stages !== 'object') out.meta.stages = {};
    out.ach = Object.assign({}, (s && s.ach) || {});
    out.devices = Array.isArray(s && s.devices) ? s.devices : [];
    // gear ids from older builds (e.g. 'brush') are dropped; wood is free and
    // always owned, so a migrated save keeps a usable tool
    const owned = Array.isArray(s && s.tools) ? s.tools.filter((id) => GEAR.some((x) => x.id === id)) : [];
    if (owned.indexOf(GEAR[0].id) < 0) owned.unshift(GEAR[0].id);
    out.tools = owned;
    if (out.tools.indexOf(out.tool) < 0) out.tool = out.tools[0];
    out.current = clamp(out.current || 1, 1, STAGES.length);
    out.stageMax = clamp(out.stageMax || 1, 1, STAGES.length);
    return out;
  }

  load() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* private mode */ }
    if (!raw) {
      for (const k of LEGACY_KEYS) {
        try { const r = localStorage.getItem(k); if (r) { raw = r; break; } } catch (e) { /* ignore */ }
      }
    }
    if (!raw) return false;
    try {
      const s = JSON.parse(raw);
      if (!s || (s.v !== 3 && s.v !== 4)) return false;
      this.state = this.mergeState(s);
      this.lang = this.state.lang || 'kr';
      this.applySettings();
      return true;
    } catch (e) { return false; }
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch (e) { /* private mode */ }
  }

  reset() {
    const muted = this.state.muted, lang = this.state.lang;
    const settings = Object.assign({}, this.state.settings);
    this.state = this.defaultState();
    this.state.muted = muted;
    this.state.lang = lang;
    this.state.settings = settings;
    this.state.started = true;
    this.world.clear();
    this.save();
    this.beginStage(1, true);
    this.pourBatch(false);
    this.ui.syncAll();
  }

  // v10: 타이틀의 '새 게임' — 세이브와 인게임 상태를 통째로 지우고 Stage 1부터.
  // 예전에는 '이어서 하기'와 같은 start()로 들어가 기존 세이브가 그대로 나왔다.
  newGame() {
    const muted = this.state.muted, lang = this.state.lang;
    const settings = Object.assign({}, this.state.settings);
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* private mode */ }
    for (const k of LEGACY_KEYS) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
    this.state = this.defaultState();
    this.state.muted = muted;
    this.state.lang = lang;
    this.state.settings = settings;
    this.state.started = true;
    this.lang = lang || 'kr';
    this.batch = null;
    this.cashFx = null;
    this.autoTimer = 0;
    this.sinceCash = 0;
    this.paused = false;
    this.tool.pinching = false;
    this.tool.sweeping = false;
    this.tool.wide = false;
    this.tool.spread = 0;
    this.tool.angle = 0;
    this.world.clear();
    if (this.renderer && this.renderer.clearFX) this.renderer.clearFX();
    this.beginStage(1, true);
    this.pourBatch(true);
    this.state.started = true;
    this.save();
    this.ui.syncAll();
    return this.state;
  }

  get stage() { return STAGES[clamp(this.state.current, 1, STAGES.length) - 1]; }

  start() {
    this.state.started = true;
    this.paused = false;
    this.applySettings();
    if (this.state.muted) this.audio.setMuted(true);
    this.beginStage(this.state.current, true);
    if (!this.batch || !this.batch.total) this.pourBatch(true);
    this.checkAchievements();
    return this.state;
  }

  beginStage(id, quiet) {
    this.state.current = clamp(id, 1, STAGES.length);
    // v12: 테이블을 옮기면 레일 과충전도 꺼진다
    this.railBoostT = 0;
    if (this.world) this.world.railBoost = 1;
    // a table hop right after cash-in cancels the pending re-pour, otherwise the
    // old animation drops a second batch on top of the new table
    this.cashFx = null;
    this.autoTimer = 0;
    // a new table resets any temporary sweep state
    this.tool.pinching = false;
    this.tool.sweeping = false;
    this.tool.wide = false;
    this.layout();
    this.world.clear();
    this.renderer.clearFX();
    if (this.fx) { this.fx.serve = null; this.fx.stamp = null; this.fx.set = null; }
    this.applyTool();
    this.restoreDevices();
    this.batch = { total: 0, poured: 0, grains: 0, cashable: false };
    if (!quiet) this.ui.toast(t(this.lang, 'stageNow') + ' · ' + this.stage.name[this.lang]);
    this.ui.syncAll();
  }

  // ------------------------------------------------------------------ layout
  layout(vw, vh) {
    if (vw) this.viewW = vw;
    if (vh) this.viewH = vh;
    const w = this.viewW, h = this.viewH;
    const mx = clamp(w * 0.011, 8, 26);
    const my = clamp(h * 0.014, 8, 24);
    const rect = {
      x: mx, y: my,
      w: Math.max(220, w - mx * 2),
      h: Math.max(170, h - my * 2),
      r: Math.min(40, Math.min(w, h) * 0.045)
    };
    const scale = clamp(Math.min(rect.w, rect.h) / 760, 0.58, 1.34);
    this.tableRect = rect;
    if (this.renderer) this.renderer.lang = this.lang;
    this.renderer.setTable(rect, scale, this.stage.theme);
    this.world.setBounds(rect, scale);
    this.world.setZones(this.buildZones(rect));
    this.binRect = this.buildBin(rect);
    this.world.setBin(this.binRect);
    // 하단 토스트가 '불량 폐기' 박스 위에 뜨도록, 박스 윗변까지의 높이를 CSS 변수로 넘긴다
    // (창 크기가 바뀌어도 겹치지 않는다 — styles.css #toasts 가 이 값을 쓴다)
    const rootStyle = (typeof document !== 'undefined' && document.documentElement && document.documentElement.style) || null;
    if (rootStyle && typeof rootStyle.setProperty === 'function') {
      const lift = Math.max(60, Math.round(h - this.binRect.y) + 12);
      rootStyle.setProperty('--toast-lift', lift + 'px');
    }
    // keep the tool inside the table
    if (!this.tool.active) {
      this.tool.x = rect.x + rect.w * 0.5;
      this.tool.y = rect.y + rect.h * 0.54;
    } else {
      this.tool.x = clamp(this.tool.x, rect.x + 8, rect.x + rect.w - 8);
      this.tool.y = clamp(this.tool.y, rect.y + 8, rect.y + rect.h - 8);
    }
    this.layoutDevices();
    this.buildGimmick(rect);
  }

  // ─── v6: one physical sorting gimmick per stage
  buildGimmick(rect) {
    const st = this.stage;
    const g = st.gimmick || null;
    const s = this.world.scale;
    this.gimmick = g ? { type: g.type } : null;
    this.world.setBarriers([]);
    this.world.setRails([]);
    this.world.setSieve(null);
    this.world.setStaticCharge(null);
    this.world.setMagnetSweep(false);
    if (!g) return;

    if (g.type === 'sieve') {
      // a round sieve over the left work area: shake it and the sand drops
      // through into its own tray while the steel balls ride on top
      const zi = this.world.zoneIndexFor('sand');
      const z = this.world.zones[zi >= 0 ? zi : 0];
      const cx = rect.x + rect.w * 0.36;
      const cy = rect.y + rect.h * 0.44;
      const r = Math.min(rect.w, rect.h) * 0.135;
      this.world.setSieve({
        cx: cx, cy: cy, r: r, passR: 4.6 * s * this.grainScale(), shake: 0,
        outX: z.x + z.w * 0.5, outY: z.y + z.h * 0.58
      });
      this.gimmick.cx = cx; this.gimmick.cy = cy; this.gimmick.r = r;
    } else if (g.type === 'slots') {
      const list = [];
      const slot = 54 * s;
      const bar = 4.5 * s;
      for (const z of this.world.zones) {
        const side = z.side || 'left';
        if (side === 'tl' || side === 'tr') {
          const y = z.y + z.h;
          const cx = z.x + z.w * 0.5;
          list.push({ ax: z.x, ay: y, bx: cx - slot * 0.5, by: y, r: bar });
          list.push({ ax: cx + slot * 0.5, ay: y, bx: z.x + z.w, by: y, r: bar });
        } else if (side === 'bl' || side === 'br') {
          const y = z.y;
          const cx = z.x + z.w * 0.5;
          list.push({ ax: z.x, ay: y, bx: cx - slot * 0.5, by: y, r: bar });
          list.push({ ax: cx + slot * 0.5, ay: y, bx: z.x + z.w, by: y, r: bar });
        } else {
          const x = side === 'left' ? z.x + z.w : z.x;
          const cy = z.y + z.h * 0.5;
          list.push({ ax: x, ay: z.y, bx: x, by: cy - slot * 0.5, r: bar });
          list.push({ ax: x, ay: cy + slot * 0.5, bx: x, by: z.y + z.h, r: bar });
        }
      }
      this.world.setBarriers(list);
      this.gimmick.slot = slot;
    } else if (g.type === 'rails') {
      const list = [];
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      for (const z of this.world.zones) {
        const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.52;
        const dx = zx - cx, dy = zy - cy;
        const l = Math.hypot(dx, dy) || 1;
        const ux = dx / l, uy = dy / l;
        // v11: 홈은 '제 색만 타는' 레일이다 — z.mats에 없는 알갱이는 홈에 올라도
        // 실려 가지 않는다. (예전에는 아무 색이나 그 모서리 접시로 끌려가
        // 반대 접시 오입이 쏟아졌다)
        list.push({
          ax: cx + ux * l * 0.26, ay: cy + uy * l * 0.26,
          bx: cx + ux * l * 0.96, by: cy + uy * l * 0.96,
          w: 30 * s, g: 520, mats: z.mats.slice()
        });
      }
      this.world.setRails(list);
    } else if (g.type === 'static') {
      const zi = this.world.zoneIndexFor('matcha');
      const cx = rect.x + rect.w * (zi >= 0 ? 0.7 : 0.5);
      const cy = rect.y + rect.h * 0.24;
      this.world.setStaticCharge({ x: cx, y: cy, R: Math.min(rect.w, rect.h) * 0.62, t: 0 });
      this.gimmick.cx = cx; this.gimmick.cy = cy;
    } else if (g.type === 'dividers') {
      const list = [];
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      const m = Math.min(rect.w, rect.h);
      const r0 = m * 0.13, r1 = m * 0.42;
      const bar = 4.5 * s;
      const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      for (const dv of dirs) {
        list.push({
          ax: cx + dv[0] * r0, ay: cy + dv[1] * r0,
          bx: cx + dv[0] * r1, by: cy + dv[1] * r1, r: bar
        });
      }
      this.world.setBarriers(list);
    } else if (g.type === 'magnet') {
      this.world.setMagnetSweep(true);
    }
  }

  buildZones(rect) {
    const spec = this.stage.zones;
    const w = rect.w, h = rect.h;
    const R = (fx, fy, fw, fh) => ({
      x: rect.x + w * fx, y: rect.y + h * fy, w: w * fw, h: h * fh
    });
    // 16:9 bays: tall columns at the far edges, wide open workbench in the middle
    const map = {
      left: R(0.026, 0.135, 0.152, 0.73),
      right: R(0.822, 0.135, 0.152, 0.73),
      rt: R(0.822, 0.105, 0.152, 0.34),
      rb: R(0.822, 0.555, 0.152, 0.34),
      tl: R(0.030, 0.055, 0.146, 0.245),
      tr: R(0.824, 0.055, 0.146, 0.245),
      bl: R(0.030, 0.700, 0.146, 0.245),
      br: R(0.824, 0.700, 0.146, 0.245)
    };
    // stage 4: the left gravel bay is taller since the right side is split twice
    if (this.stage.id === 4) map.left = R(0.026, 0.105, 0.152, 0.79);
    const zones = spec.map((zs) => {
      const g = map[zs.side] || map.left;
      const z = {
        x: g.x, y: g.y, w: g.w, h: g.h,
        mats: [zs.mat], label: zs.label[this.lang] || zs.label.kr,
        side: zs.side, matId: zs.mat
      };
      z.bx = z.x + z.w * 0.5;
      z.by = z.y + z.h - Math.min(46, z.h * 0.3);
      return z;
    });
    return zones;
  }

  // A shallow bin in the free middle-bottom of the table for defect grains.
  buildBin(rect) {
    const w = Math.min(268, rect.w * 0.142);
    const h = Math.min(124, rect.h * 0.142);
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.862;
    return { x: cx - w * 0.5, y: cy - h * 0.5, w: w, h: h, bx: cx, by: cy };
  }

  layoutDevices() {
    const rect = this.tableRect;
    if (!rect) return;
    const k = clamp(Math.min(rect.w, rect.h) / 900, 0.7, 1.3);
    const tune = this.blowerTuning();
    const eff = this.deviceEfficiency();
    for (const d of this.state.devices) {
      const def = DEVICES[d.type];
      if (!def) continue;
      // v11: 진동 선별 레일은 테이블 폭을 가로지르는 일체형 설비다
      d.w = d.type === 'vibrator' ? rect.w * 0.86 : def.w * k;
      d.h = def.h * k;
      d.gapW = 31 * clamp(k, 0.75, 1.25);
      d.px = rect.x + rect.w * d.nx;
      d.py = rect.y + rect.h * d.ny;
      d.eff = eff;
      d.hotkey = def.hotkey;
      d.hotkeyCode = def.hotkeyCode;
      if (d.type === 'blower') d.tune = tune;
      if (d.type === 'robot') {
        // 자리를 옮기면 팔도 새 자리에서 다시 뻗는다 (들고 있던 알갱이는 내려놓는다)
        this.resetRobotArms(d);
        d.restX = d.px; d.restY = d.py; d.x = d.px; d.y = d.py;
      } else { d.x = d.px; d.y = d.py; }
    }
    this.world.devices = this.state.devices;
    this.applyDeviceAudio();
  }

  // 바람 세기 · X축 거리 · Y축 폭 (강화) — 송풍기 물리가 그대로 읽는다.
  blowerTuning() {
    const up = this.state.up || {};
    const val = (id) => {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u) return 1;
      return u.values[clamp(up[id] || 0, 0, u.max)];
    };
    return { power: val('blowerPower'), len: val('blowerReach'), width: val('blowerWidth') };
  }

  // 장치 효율 강화(마지막 tier): 모든 장치 힘 +60%씩
  deviceEfficiency() {
    const master = (this.state.prestige || 0) >= 8 ? 0.25 : 0;
    return 1 + 0.6 * (this.state.up.masteryCore || 0) + master;
  }

  // 송풍기는 '위치 이동 강화'를 사야 몸통을 잡을 수 있다. 나머지 장치는 예전처럼 그립으로.
  canMoveDevice(d) {
    if (!d) return false;
    if (d.type === 'blower') return (this.state.up.blowerMove || 0) > 0;
    return true;
  }

  // 테이블 위 장치 몸통 판정. 송풍기는 각도대로 누운 타원, 나머진 상자/원.
  deviceBodyAt(x, y) {
    for (let i = this.state.devices.length - 1; i >= 0; i--) {
      const d = this.state.devices[i];
      const dx = x - d.x, dy = y - d.y;
      if (d.type === 'blower') {
        const ang = d.angle || 0;
        const c = Math.cos(-ang), s = Math.sin(-ang);
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        if (Math.abs(lx) <= d.w * 0.62 + 4 && Math.abs(ly) <= d.h * 0.78 + 3) return d;
      } else if (d.type === 'robot') {
        if (Math.hypot(dx, dy) <= d.w * 0.5 + 4) return d;
      } else {
        if (Math.abs(dx) <= d.w * 0.5 + 4 && Math.abs(dy) <= d.h * 0.5 + 5) return d;
      }
    }
    return null;
  }

  moveDeviceTo(d, x, y) {
    const r = this.tableRect;
    if (!d || !r) return;
    d.nx = clamp((x - r.x) / r.w, 0.05, 0.95);
    d.ny = clamp((y - r.y) / r.h, 0.05, 0.95);
    this.layoutDevices();
  }

  rotateDevice(d, delta) {
    if (!d) return;
    d.angle = (d.angle || 0) + delta;
    if (d.type === 'blower') {
      const deg = Math.round((((d.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 180 / Math.PI);
      this.ui.toast(t(this.lang, 'blowerTurned', { n: deg }));
    }
    this.layoutDevices();
    this.save();
  }

  restoreDevices() {
    this.state.devices = this.state.devices.filter((d) => DEVICES[d.type]);
    for (const d of this.state.devices) if (d.type === 'robot') this.resetRobotArms(d);
    this.layoutDevices();
  }

  deviceGrip(d) {
    if (d.type === 'vibrator') return { x: d.x + d.w * 0.5 + 4, y: d.y - d.h * 0.5 - 4 };
    if (d.type === 'magnet') return { x: d.x + d.w * 0.5 + 4, y: d.y - d.h * 0.5 - 4 };
    if (d.type === 'blower') return { x: d.x, y: d.y - d.h * 0.5 - 7 };
    return { x: d.x, y: d.y - 30 };
  }

  deviceAtGrip(x, y) {
    for (let i = this.state.devices.length - 1; i >= 0; i--) {
      const d = this.state.devices[i];
      const g = this.deviceGrip(d);
      if (Math.hypot(g.x - x, g.y - y) < 20) return d;
    }
    return null;
  }

  // ------------------------------------------------------------------- tool
  gearDef(id) {
    return GEAR.find((x) => x.id === id) || GEAR[0];
  }

  // Is this tier owned? Wood is always in hand.
  hasGear(id) {
    return id === GEAR[0].id || this.state.tools.indexOf(id) >= 0;
  }

  // The tier right before this one must be owned to evolve into it.
  gearPrev(def) {
    const i = GEAR.indexOf(def);
    return i > 0 ? GEAR[i - 1] : null;
  }

  gearCost(id) {
    const def = GEAR.find((x) => x.id === id);
    if (!def) return null;
    if (this.hasGear(id)) return null;
    const prev = this.gearPrev(def);
    if (prev && !this.hasGear(prev.id)) return null;   // not unlocked yet
    return def.cost;
  }

  applyTool() {
    const def = this.gearDef(this.state.tool);
    const reach = this.upMul('reach') || 1;
    const tool = this.tool;
    const rect = this.tableRect || { w: 1200, h: 700 };
    const k = clamp(Math.min(rect.w, rect.h) / 860, 0.78, 1.5);
    tool.gearId = def.id;
    tool.look = def.look;
    tool.sound = def.sound;
    tool.gearFx = def.fx || null;
    tool.len = def.len * k * reach;
    tool.thick = def.thick * clamp(k, 0.82, 1.2);
    const upVal = (id) => {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u) return 0;
      return u.values[clamp(this.state.up[id] || 0, 0, u.max)];
    };
    const wax = upVal('tableWax') || 1;
    const edgePull = upVal('zoneMagnet') || 0;
    tool.baseGap = def.gap * clamp(k, 0.8, 1.18);
    tool.push = def.push;
    // v10.6 — 줍기 반경 강화는 '도구 끝이 닿는 반경(tool.grab)'도 함께 넓힌다.
    // (예전에는 자루 길이만 늘어나서 집기 판정에 아무 영향이 없었다)
    tool.grab = def.grab * reach;
    // ─── v11 집기 개수: '한 곳에서만' 계산한다 (버그 6번 수정) ──────────────
    // 예전에는 장비 툴팁이 1+extraCap 만 보여 주고, 실제 물리는 여기에
    // 집기 개수 강화(노드별 +2/+3)와 모드 보너스까지 더해 3~4알을 집었다 —
    // "표시는 2알인데 3알이 집히는" 그 버그. 이제 화면·물리·툴팁·HUD가 모두
    // 이 하나의 값(pickupCap)만 읽는다.
    tool.pickupCap = this.pickupCap();
    tool.gearSweepW = def.sweepW || 1;   // 장비가 더해 주는 쓸기 폭
    tool.blade = def.blade;
    tool.attract = def.attract || 0;
    tool.pinchSpeed = def.pinchSpeed || 16;
    tool.glide = def.glide || 1;
    tool.heavy = def.fx && def.fx.heavy ? def.fx.heavy : 0;
    tool.vacuumCap = tool.pickupCap + 4;
    // v12: '동색 선별 집기'를 샀을 때만 같은 종류로 채운다 (기본은 종류 무관)
    tool.sameKindPick = (this.state.up.colorPick || 0) > 0;
    // 집기 개수가 늘면 '집게가 닿는 반경'도 같이 넓어진다 (화면 링도 같은 값)
    tool.reachK = 1 + 0.10 * Math.max(0, tool.pickupCap - 1);
    tool.targetGap = tool.baseGap;
    tool.gap = tool.baseGap;
    // v10.6: 강화가 물리에 닿는 모든 지점을 한 번에 넘긴다 — 여기 빠진 강화는
    // 화면에만 보이고 게임에는 아무 일도 일어나지 않는다.
    this.world.setMods({
      wax: wax,
      edgePull: edgePull,
      perks: this.state.perks || {},
      light: upVal('airDensity') || 1,
      smartBin: this.state.up.smartBin || 0,
      autoSort: this.state.up.autoSortEdge || 0,
      railGuide: this.state.up.railGuide || 0,
      chain: this.state.up.chainCleanse || 0,
      acoustic: this.state.up.acousticWave || 0,
      gemSafe: this.state.up.timeSlowPinch || 0,
      gemBonus: (this.state.up.timeSlowPinch || 0) > 0 ? 1.3 : 1,
      // v12 변이 알갱이 강화
      resonance: this.state.up.resonance || 0
    });
  }

  setTool(id, quiet) {
    if (!this.hasGear(id)) return false;
    if (this.state.tool === id) return true;
    this.state.tool = id;
    this.applyTool();
    this.save();
    this.ui.syncAll();
    if (this.audio.gearEquip) this.audio.gearEquip(this.tool.sound);
    else this.audio.buy();
    if (!quiet) {
      const def = this.gearDef(id);
      this.ui.toast(t(this.lang, 'gearEquipped', { name: def.name[this.lang] }));
    }
    return true;
  }

  toolAt(index) {
    const def = GEAR[index];
    if (!def) return;
    if (this.hasGear(def.id)) {
      this.setTool(def.id);
      return;
    }
    this.audio.deny();
    const prev = this.gearPrev(def);
    if (prev && !this.hasGear(prev.id)) {
      this.ui.toast(t(this.lang, 'gearLockedPrev', { prev: prev.name[this.lang] }));
      return;
    }
    this.ui.toast(t(this.lang, 'toolLockedPrice', { name: def.name[this.lang], n: '₩ ' + fmt(def.cost) }));
  }

  // ------------------------------------------------------------------ batch
  // v6: early batches pour fewer, chunkier grains — one at a time, ASMR first.
  grainScale() {
    const lv = this.upLevel('batch');
    return 1 + 0.85 * Math.max(0, 1 - lv / 8);
  }

  batchSpec() {
    const st = this.stage;
    const mult = this.upMul('batch');
    const area = this.tableRect.w * this.tableRect.h;
    // the count in config is the batch at upgrade Lv.0 (16–22 grains on stage 1)
    const areaK = clamp(area / 1000000, 0.85, 1.2);
    const maxTotal = Math.round(clamp(area / 620, 600, 1800));
    const spec = st.batch.map((it) => [it[0], it[1]]);
    const total = spec.reduce((a, b) => a + b[1], 0);
    const masterMult = (this.state.prestige || 0) >= 8 ? 1.25 : 1;   // 테이블의 주인: 배치 +25%
    let target = total * mult * areaK * st.cap * masterMult;
    if (target > maxTotal) target = maxTotal;
    const k = target / total;
    return spec.map((it) => [it[0], Math.max(2, Math.round(it[1] * k))]);
  }

  // The open middle of the table, away from the sorting bays.
  pourArea() {
    const r = this.tableRect;
    const cx = r.x + r.w * 0.5, cy = r.y + r.h * 0.5;
    let left = r.x, right = r.x + r.w, top = r.y, bot = r.y + r.h;
    for (const z of this.world.zones) {
      if (z.x + z.w <= cx) left = Math.max(left, z.x + z.w);
      else if (z.x >= cx) right = Math.min(right, z.x);
      if (z.y + z.h <= cy) top = Math.max(top, z.y + z.h);
      else if (z.y >= cy) bot = Math.min(bot, z.y);
    }
    const rx = clamp(Math.min(cx - left, right - cx) * 0.94, r.w * 0.13, r.w * 0.265);
    const ry = clamp(Math.min(cy - top, bot - cy) * 0.94, r.h * 0.13, r.h * 0.28);
    const py = clamp(cy - r.h * 0.02, top + ry, bot - ry);
    return { cx: cx, cy: py, rx: rx, ry: ry };
  }

  pourBatch(first) {
    // A full fever meter ignites on the next pour (v12: 즉시 발동도 가능).
    if (this.state.feverCharge >= 1) this.startFever('pour');
    const spec = this.batchSpec();
    // v10.6 보너스 물량 강화: 배치를 부을 때 15%씩 보너스 알갱이가 더 쏟아진다
    const dd = this.state.up.doubleDrop || 0;
    if (dd > 0) {
      let base0 = 0;
      for (const it of spec) base0 += it[1];
      const extra = Math.max(1, Math.round(base0 * 0.15 * dd));
      for (let i = 0; i < spec.length; i++) {
        spec[i][1] += Math.floor(extra / spec.length) + (i < extra % spec.length ? 1 : 0);
      }
    }
    // defect grains ride along as a percentage of the batch
    const defectRate = this.stage.defects || 0;
    let nBase = 0;
    for (const it of spec) nBase += it[1];
    const dCount = Math.round(nBase * defectRate);
    const nBurnt = Math.round(dCount * 0.62);
    const nStone = Math.max(0, dCount - nBurnt);
    if (nBurnt) spec.push(['burnt', nBurnt]);
    if (nStone) spec.push(['stone', nStone]);

    const feverOn = this.state.feverT > 0;
    const rushOn = (this.state.goldRushT || 0) > 0;
    const goldBoostFever = feverOn ? FEVER.goldBoost * (this.state.up.goldenHour ? 2 : 1) : 1;
    const goldDef = UPGRADES.find((u) => u.id === 'gold');
    const goldBase = GOLD_VARIANT.chance * (goldDef.values[clamp(this.state.up.gold || 0, 0, goldDef.max)] || 1)
      * goldBoostFever * (rushOn ? 6 : 1);
    const pa = this.pourArea();
    this.world.grainScale = this.grainScale();
    // v11 변주: 뭉친 덩어리 — 파동이나 빠른 쓸기로 깨야 속이 나온다
    const clumps = [];
    if (this.stage.id >= CLUMP.minStage) {
      let want = Math.random() < CLUMP.chance ? 1 : 0;
      if (this.stage.id >= 5 && Math.random() < CLUMP.chance * 0.7) want += 1;
      for (let i = 0; i < want; i++) {
        const mat = spec[i % spec.length] ? spec[i % spec.length][0] : 'lentil';
        const cnt = CLUMP.count[0] + Math.floor(Math.random() * (CLUMP.count[1] - CLUMP.count[0] + 1));
        const cx = pa.cx + (Math.random() - 0.5) * pa.rx * 1.5;
        const cy = pa.cy + (Math.random() - 0.5) * pa.ry * 1.4;
        if (this.world.addClump(mat, cx, cy, cnt)) clumps.push(cnt);
      }
    }
    // v12 「원석 덩어리」: 4단계부터 가끔 값나가는 알갱이가 뭉친 결정 덩어리가
    // 쏟아진다. 쓸기 힘(또는 Space 파동)으로 깨면 파편이 우르르 — 쓸기 힘을
    // 올릴 이유를 손맛으로 만들어 준다.
    if (this.stage.id >= MUTATE.gemStage && Math.random() < MUTATE.gemChance) {
      const gemMats = spec.filter((it) => it[0] !== 'burnt' && it[0] !== 'stone');
      const pick = gemMats.length ? gemMats[Math.floor(Math.random() * gemMats.length)][0] : 'gravel';
      const cnt = MUTATE.gemCount[0] + Math.floor(Math.random() * (MUTATE.gemCount[1] - MUTATE.gemCount[0] + 1));
      const cx = pa.cx + (Math.random() - 0.5) * pa.rx * 1.4;
      const cy = pa.cy + (Math.random() - 0.5) * pa.ry * 1.3;
      // 원석 덩어리는 눈에 띄게 크다 (작은 좁쌀 테이블에서도 '저건 다르다'가 보이게)
      const gc = this.world.addClump(pick, cx, cy, cnt, { grow: 1.7 });
      if (gc) {
        gc.clump.gem = true;
        gc.tough = true;
        clumps.push(cnt);
        this._gemClump = true;
      }
    }
    const n = this.world.pourBatch(spec, {
      goldChance: goldBase, goldMult: 1,
      cx: (pa.cx - this.tableRect.x) / this.tableRect.w,
      cy: (pa.cy - this.tableRect.y) / this.tableRect.h,
      rx: pa.rx, ry: pa.ry
    });
    // v12 「공명 알갱이」: 배치의 일부 알갱이가 은은하게 빛난다. 제 접시에 담으면
    // 주변 같은 종류를 줄줄이 끌어온다 — 한 알이 여러 알이 되는 연쇄.
    const resLv = this.state.up.resonance || 0;
    const resChance = MUTATE.resonantChance * (1 + 0.7 * resLv) * (rushOn ? 4 : 1);
    this._resonantN = 0;
    for (const p of this.world.grains) {
      if (p.mat.defect || p.clump || p.leaving) continue;
      if (Math.random() < resChance) { p.resonant = true; this._resonantN++; }
    }
    if (this.state.perks && this.state.perks.alchemyGold && (this.state.batches % 2 === 1)) {
      const m0 = spec[0] ? spec[0][0] : 'lentil';
      for (let g = 0; g < 3; g++) {
        this.world.addGrain(m0, pa.cx + (Math.random() - 0.5) * pa.rx * 0.7, pa.cy + (Math.random() - 0.5) * pa.ry * 0.7, { gold: true });
      }
    }
    const oPick = ORDERS[Math.floor(Math.random() * ORDERS.length)];
    this.state.order = { id: oPick.id, text: oPick.text, tipMult: oPick.tipMult, bonus: oPick.bonus };
    const clumpGrains = clumps.reduce((a, b) => a + b, 0);
    this.batch = {
      total: n + clumpGrains, poured: n, cleanBonus: 0, defects: dCount, defectsBinned: 0,
      preciseN: 0, sieveN: 0, elapsed: 0, par: 0, clumps: clumps.length, clumpGrains: clumpGrains
    };
    this.batch.par = this.parSeconds();
    this.sinceCash = 0;
    this.autoTimer = 0;
    // v12: 새 배치는 체인을 새로 시작한다 (배치가 넘어가면 체인도 넘어간다)
    this.state.chain = 0;
    this.state.chainT = 0;
    this._placedSeen = 0;
    this._wrongSeen = 0;
    this._missSeen = 0;
    // v12 「황금 타임」 웨이브 — 배치를 부을 때 확률로 열린다 (강화로 확률·지속↑)
    if (!first) this.maybeGoldRush();
    // the one-time control hint rides on the first stage-1 table
    if (this.state.current === 1 && (!this.state.flags.hintDone || (this.state.batches || 0) < 3) && this.state.batches < 3) this.state.hintT = 15;
    if (!first) this.audio.pour(n + clumpGrains);
    this.renderer.addSparkle(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.42, 14, 'rgba(255,240,210,');
    this.ui.syncAll();
  }

  remaining() {
    return this.sortableLeft();
  }

  // Grains that still need the player: defect litter is not "unsorted work",
  // otherwise the batch meter can never reach the end.
  // v10: the meter follows *placement*, not pickup — a grain in the tips is
  // still unsorted work until it is set down in its own tray.
  sortableLeft() {
    let n = 0;
    for (const p of this.world.grains) {
      if (p.leaving || p.mat.defect) continue;
      const zi = this.world.zoneIndexFor(p.matId);
      if (zi < 0) continue;
      if (p.held) { n++; continue; }
      if (p.zone === zi) continue;
      n++;
    }
    return n;
  }

  // ---------------------------------------------------------------- cash in
  // Everything the grade cares about in one place: how much of the batch was
  // actually sorted, wrong-bay grains, defects binned, purity, and the clock.
  batchStats() {
    const b = this.batch || { total: 0, defects: 0 };
    const total = b.total || 0;
    const defects = b.defects || 0;
    const sortableTotal = Math.max(0, total - defects);
    let ok = 0, misplaced = 0, placed = 0, defectInBay = 0, badW = 0;
    for (const p of this.world.grains) {
      if (p.leaving) continue;
      const z = p.zone;
      const inBay = z >= 0 && this.world.zones[z];
      if (p.mat.defect) {
        if (inBay) { defectInBay++; badW += DEFECT_WEIGHT; }
        continue;
      }
      if (!inBay) continue;
      placed++;
      if (this.world.zones[z].mats.indexOf(p.matId) >= 0) ok++;
      else { misplaced++; badW += 1; }
    }
    const volume = sortableTotal ? placed / sortableTotal : 0;
    const denom = ok + badW;
    const purity = denom ? ok / denom : 0;
    const defectBinned = b.defectsBinned || 0;
    const binRate = defects ? Math.min(1, defectBinned / defects) : 1;
    // v10.5: 클릭 실수 · 반대 접시 오입 — 배치마다 world가 0부터 센다
    const clickMiss = (this.world && this.world.clickMiss) || 0;
    const wrongEntries = (this.world && this.world.wrongEntries) || 0;
    return {
      total: total, defects: defects, sortableTotal: sortableTotal,
      placed: placed, ok: ok, misplaced: misplaced, defectInBay: defectInBay,
      bad: misplaced + defectInBay, badW: badW,
      volume: volume, purity: purity, binRate: binRate, defectBinned: defectBinned,
      clickMiss: clickMiss, wrongEntries: wrongEntries,
      sieveN: (this.batch && this.batch.sieveN) || 0
    };
  }

  // v10.6: 목표 시간은 '알갱이 수 ÷ 목표 처리량' — 물량이 늘면 컷도 같은 비율로 는다.
  // (예전에는 고정 여유(45초)를 더해서, 알갱이가 적은 배치가 훨씬 이득이었다)
  parSeconds() {
    const b = this.batch || { total: 0, defects: 0 };
    const total = Math.max(1, b.total || 0);
    return total / PACE.S;
  }

  rushSeconds() {
    const b = this.batch || { total: 0 };
    return Math.max(1, b.total || 0) / PACE.SS;
  }

  blitzSeconds() {
    const b = this.batch || { total: 0 };
    return Math.max(1, b.total || 0) / PACE.SSS;
  }

  // 이번 배치를 '몇 알/초'로 처리하고 있는지 (등급의 속도 컷과 같은 자로 잰다)
  processRate() {
    const elapsed = this.batch ? (this.batch.elapsed || 0) : 0;
    const st = this.batchStats();
    const done = st.placed + st.defectInBay;
    if (elapsed <= 0.001) return done > 0 ? Infinity : 0;
    return done / elapsed;
  }

  timeClause() {
    const elapsed = this.batch ? (this.batch.elapsed || 0) : 0;
    const par = this.parSeconds();
    const rush = this.rushSeconds();
    const blitz = this.blitzSeconds();
    const rate = this.processRate();
    return {
      par: par, rush: rush, blitz: blitz, elapsed: elapsed, rate: rate,
      inTime: rate >= PACE.S, inRush: rate >= PACE.SS, inBlitz: rate >= PACE.SSS,
      combo: (this.state.streak || 0) >= PAR.comboAt
    };
  }

  // v10.6 등급 — '정확도 등급'과 '속도 등급' 중 낮은 쪽.
  //   정확도: 물량·순도·오분류·불량 폐기 (+ SSS는 헛집기 0·오입 0)
  //   속도  : 초당 처리량(PACE) — 배치 알갱이 수와 무관한 같은 자
  //   → 초반 나무 젓가락(≈0.8알/초)은 정확해도 C, 집기/장비가 붙으면 A→S,
  //     중후반 장비에서 쾌속 + 무실수면 SS→SSS.
  accuracyGrade(s) {
    const G = GRADE_GATES;
    const ok = (g) =>
      s.volume >= g.volume && s.misplaced <= g.misplaced &&
      s.binRate >= g.defectBin && s.purity >= g.purity;
    if (ok(G.SSS) && s.clickMiss <= G.SSS.clickMiss && s.wrongEntries <= G.SSS.wrongBay) return 'SSS';
    if (ok(G.SS)) return 'SS';
    if (ok(G.S)) return 'S';
    if (ok(G.A)) return 'A';
    if (ok(G.B)) return 'B';
    if (ok(G.C)) return 'C';
    if (ok(G.D)) return 'D';
    return 'X';
  }

  speedGrade(rate) {
    if (rate >= PACE.SSS) return 'SSS';
    if (rate >= PACE.SS) return 'SS';
    if (rate >= PACE.S) return 'S';
    if (rate >= PACE.A) return 'A';
    if (rate >= PACE.B) return 'B';
    if (rate >= PACE.C) return 'C';
    return 'D';
  }

  compositeGrade(s) {
    const st = s || this.batchStats();
    if (!st.placed) return GRADES[GRADES.length - 1];
    const key = (k) => GRADES.find((g) => g.key === k);
    const acc = this.accuracyGrade(st);
    if (acc === 'X') return key('X');
    const spd = this.speedGrade(this.processRate());
    // 둘 중 낮은 등급이 최종 등급
    return gradeRank(acc) <= gradeRank(spd) ? key(acc) : key(spd);
  }

  gradeInfo() {
    const s = this.batchStats();
    const g = this.compositeGrade(s);
    return Object.assign({ grade: g }, s);
  }

  // 조건표 + "SSS까지 무엇이 모자란가" 한 줄.
  // v10.6: 각 줄에 '속도(알/초)' 컷을 넣어, 왜 지금 C/D인지와 S/SS/SSS까지
  // 얼마나 더 빨라야 하는지가 한눈에 보이게 한다.
  gradeConditions() {
    const s = this.batchStats();
    const tc = this.timeClause();
    const G = GRADE_GATES;
    const pct = (v) => { const n = v * 100; return String(Math.abs(n - Math.round(n)) < 0.05 ? Math.round(n) : Math.round(n * 10) / 10); };
    const spd = (k) => ({ key: 'speed', ok: tc.rate >= PACE[k], cur: tc.rate.toFixed(2), need: PACE[k].toFixed(2) + (this.lang === 'kr' ? '알/초' : '/s'), tier: k });
    const rows = [
      { tier: 'A', items: [
        { key: 'volume', ok: s.volume >= G.A.volume, cur: pct(s.volume) + '%', need: pct(G.A.volume) + '%' },
        { key: 'misplace', ok: s.misplaced <= G.A.misplaced, cur: String(s.misplaced), need: '≤' + G.A.misplaced },
        { key: 'defect', ok: s.binRate >= G.A.defectBin, cur: pct(s.binRate) + '%', need: pct(G.A.defectBin) + '%' },
        spd('A')
      ] },
      { tier: 'S', items: [
        { key: 'volume', ok: s.volume >= G.S.volume, cur: pct(s.volume) + '%', need: pct(G.S.volume) + '%' },
        { key: 'purity', ok: s.purity >= G.S.purity, cur: pct(s.purity) + '%', need: pct(G.S.purity) + '%' },
        spd('S')
      ] },
      { tier: 'SS', items: [
        { key: 'purity', ok: s.purity >= G.SS.purity, cur: pct(s.purity) + '%', need: pct(G.SS.purity) + '%' },
        { key: 'misplace', ok: s.misplaced <= G.SS.misplaced, cur: String(s.misplaced), need: '≤' + G.SS.misplaced },
        spd('SS')
      ] },
      { tier: 'SSS', items: [
        { key: 'purity', ok: s.purity >= G.SSS.purity, cur: pct(s.purity) + '%', need: pct(G.SSS.purity) + '%' },
        { key: 'miss', ok: s.clickMiss <= G.SSS.clickMiss, cur: String(s.clickMiss), need: '0' },
        { key: 'wrong', ok: s.wrongEntries <= G.SSS.wrongBay, cur: String(s.wrongEntries), need: '0' },
        spd('SSS')
      ] }
    ];
    return {
      now: s, par: tc.par, rush: tc.rush, blitz: tc.blitz, elapsed: tc.elapsed,
      rate: tc.rate, inTime: tc.inTime, inRush: tc.inRush, inBlitz: tc.inBlitz,
      combo: tc.combo, rows: rows
    };
  }

  // "SSS까지 무엇이 모자란가" — 정확도 조건과 속도(알/초) 조건을 함께 보여 준다.
  gradeGapText() {
    const c = this.gradeConditions();
    const s = c.now;
    if (!s.placed) return null;
    const fails = c.rows[3].items.filter((i) => !i.ok);
    if (!fails.length) return t(this.lang, 'cashNoGap');
    const L = this.lang;
    const parts = [];
    for (const f of fails) {
      if (f.key === 'volume') parts.push(t(L, 'condVolume') + ' ' + f.cur + '→' + f.need);
      else if (f.key === 'purity') parts.push(t(L, 'condPurity') + ' ' + f.cur + '→' + f.need);
      else if (f.key === 'miss') parts.push(t(L, 'condMiss') + ' ' + f.cur + (L === 'kr' ? '회' : '') + '→0');
      else if (f.key === 'wrong') parts.push(t(L, 'condWrong') + ' ' + f.cur + (L === 'kr' ? '회' : '') + '→0');
      else if (f.key === 'speed') parts.push(t(L, 'condSpeed') + ' ' + f.cur + '→' + f.need);
      else if (f.key === 'defect') {
        const left = Math.max(0, s.defects - s.defectBinned);
        parts.push(t(L, 'condDefect') + ' ' + left + (L === 'kr' ? '개' : ''));
      }
    }
    return t(L, 'cashGaps', { items: parts.join(' · ') });
  }

  streakMult() {
    const s = this.state.streak || 0;
    for (const step of FEVER.streakSteps) if (s >= step.at) return step.mult;
    return 1;
  }

  canCash() {
    const st = this.world.stats;
    return st.ok + st.bad > 0;
  }

  cashIn(auto) {
    if (this.paused) return;
    this.world.recount();
    const gi = this.gradeInfo();
    if (!gi.placed) {
      this.audio.deny();
      this.ui.toast(this.lang === 'kr' ? '아직 분류한 알갱이가 없습니다' : 'Nothing sorted yet');
      return;
    }
    const gi2 = gi;
    // v10.5 연출: 정산 직전 접시 위 알갱이를 '유령'으로 떠 두었다가, 접시가
    // 바깥으로 서빙되며 자금 쪽으로 빨려 올라가는 그림을 그린다.
    const ghosts = [];
    for (const p of this.world.grains) {
      if (p.leaving || p.zone < 0) continue;
      const z = this.world.zones[p.zone];
      if (!z) continue;
      ghosts.push({ x: p.x, y: p.y, r: p.r, matId: p.matId, gold: !!p.gold, zi: p.zone });
    }
    const collected = this.world.collectZones();
    this.startServeFx(ghosts, gi);
    // completion bonus rewards finishing the batch (volume of the sortable pile)
    const done = gi.placed + gi.defectInBay;
    const complete = gi.volume;
    let value = 0, goldN = 0;
    for (const z of collected.perZone) { value += z.value; goldN += z.gold || 0; }
    // streak / fever bookkeeping first: this cash counts toward the chain it
    // is completing, so an A-or-better result gets the multiplier it earned
    const aPlus = gi.grade.rank >= 4;
    // small trays must not keep a streak or the fever meter alive: the streak
    // belongs to real batches, not to three grains dropped in a corner
    const tinyTray = done < 8 || complete < 0.25;
    const prevStreak = this.state.streak || 0;
    if (aPlus && !tinyTray) {
      this.state.streak = prevStreak + 1;
      this.state.bestStreak = Math.max(this.state.bestStreak || 0, this.state.streak);
      this.state.comboT = COMBO.hold;
      const before = this.state.feverCharge;
      const chargeGain = FEVER.chargePerCash * (this.upVal('feverCharge') || 1);
      this.state.feverCharge = Math.min(1, before + chargeGain);
      if (this.state.feverCharge >= 1 && before < 1 && this.state.feverT <= 0) {
        this.ui.toast(t(this.lang, 'feverCharged'));
      }
    } else if (aPlus && tinyTray) {
      if (done >= 3) this.ui.toast(t(this.lang, 'tinyTray'));
    } else {
      this.state.streak = 0;
      this.state.comboT = 0;
      this.state.feverCharge = Math.max(0, (this.state.feverCharge || 0) - FEVER.chargeDecay);
      if (prevStreak >= 2) this.ui.toast(t(this.lang, 'streakBroken'));
    }
    const orderHit = this.orderHit(gi, complete, goldN);
    const pm = this.payoutMult(gi, complete, goldN, orderHit);
    const total = value * pm.mult + pm.flat;
    if (orderHit) this.ui.toast((this.lang === 'kr' ? '의뢰 달성! ' : 'Order complete! ') + this.state.order.text[this.lang]);
    this.state.money += total;
    this.state.total += total;
    this.state.batches += 1;
    // v12: 체인은 이번 정산의 배율로 이미 값을 했으니 새 배치에서 다시 시작한다
    if ((this.state.chain || 0) > 0) this.breakChain(null, true);
    this.state.best = compareGrade(this.state.best, gi.grade.key);
    this.bonus = pm.bonus;

    // streak / fever bookkeeping (already applied above)
    const streakNow = pm.streak;

    const m = this.state.meta;
    m.sortedTotal += done;
    m.goldTotal += goldN;
    if (complete >= 0.85) m.perfects = (m.perfects || 0) + 1;
    const sm = this.stageMeta(this.state.current);
    sm.cashes += 1;
    sm.sorted += done;
    sm.earned += total;
    sm.best = compareGrade(sm.best, gi.grade.key);
    sm.bestPurity = Math.max(sm.bestPurity || 0, gi.purity);

    // visual: money float + grade stamp above the table
    const cx = this.tableRect.x + this.tableRect.w * 0.5;
    const cy = this.tableRect.y + this.tableRect.h * 0.5;
    const contaminated = gi.grade.key === 'X';
    if (contaminated) {
      this.renderer.addText(cx, cy, t(this.lang, 'cashContaminated', { p: Math.round(gi.purity * 100) }), '#b0522f', 26);
      this.renderer.addText(cx, this.tableRect.y + this.tableRect.h * 0.72, gi.grade.key + '  ' + Math.round(gi.purity * 100) + '%', gi.grade.color, 22);
    } else {
      // v10.5: 등급은 도장이, 금액은 우측 자금 카운트업이 맡는다 — 글자를 겹치지 않는다
      this.renderer.addSparkle(cx, this.tableRect.y + this.tableRect.h * 0.45, 24, 'rgba(230,170,70,');
      // v10: 정산 축하 — 등급이 높을수록 색종이가 훑어진다
      this.renderer.addConfetti(cx, this.tableRect.y + this.tableRect.h * 0.40, gi.grade.rank >= 5 ? 34 : gi.grade.rank >= 4 ? 22 : 10);
      this.renderer.addRing(cx, this.tableRect.y + this.tableRect.h * 0.5, 'rgba(255,226,150,', this.tableRect.w * 0.22);
      if (this.audio.stageClear) this.audio.stageClear(gi.grade.key);
    }
    this.audio.cash(gi.grade.key);
    if (contaminated) {
      this.ui.toast(t(this.lang, 'cashContaminated', { p: Math.round(gi.purity * 100) }) + (auto ? ' · AUTO' : ''));
    } else if (pm.bonus && aPlus) {
      this.ui.toast(t(this.lang, 'perfect') + (auto ? ' · AUTO' : '') + (gi.bad ? ' · ' + t(this.lang, 'impurityLeft', { n: gi.bad }) : ''));
    } else {
      this.ui.toast(t(this.lang, 'cashToast', { grade: gi.grade.key, n: fmt(done) }) + (pm.bonus ? ' · +' + Math.round(pm.bonus * 100) + '%' : '') + (gi.bad ? ' · ' + t(this.lang, 'impurityLeft', { n: gi.bad }) : ''));
    }
    if (collected.precise) {
      this.renderer.addText(cx, cy + 44, t(this.lang, 'preciseDrop') + ' · ' + collected.precise, '#5b7a3f', 16);
    }
    // v10: 체를 통과해 미리 걸러진 알갱이는 정산 가산점을 받는다 (Stage 3 기믹의 보상)
    if (collected.sieve) {
      this.state.meta.sieveTotal = (this.state.meta.sieveTotal || 0) + collected.sieve;
      this.renderer.addText(cx, cy + 66, t(this.lang, 'sieveBonusText', { n: collected.sieve, p: Math.round((SIEVE_BONUS - 1) * 100) }), '#48697f', 16);
    }

    // sweep the leftovers off the table, then pour a fresh batch
    this.world.flushOutsideZones();
    this.batch.total = 0;
    // 서빙 0.34s → 도장 0.30s → 새 접시 + 낙하까지 한 호흡(0.82s)
    this.cashFx = { t: 0, delay: 0.82 };
    this.save();
    this.ui.syncAll();
    this.checkUnlocks();
    this.checkAchievements();
  }

  // 정산 연출 ① 접시 서빙 ② 등급 도장 ③ 자금으로 빨려 올라가는 반짝이.
  // 길게 늘어지지 않게 전부 0.82초 안에서 끝난다.
  startServeFx(ghosts, gi) {
    const cx = this.tableRect.x + this.tableRect.w * 0.5;
    const cy = this.tableRect.y + this.tableRect.h * 0.5;
    const dirs = this.world.zones.map((z) => {
      const dx = (z.x + z.w * 0.5) - cx;
      const dy = (z.y + z.h * 0.5) - cy;
      const l = Math.max(1, Math.hypot(dx, dy));
      return { x: dx / l, y: dy / l * 0.55, dist: Math.max(this.tableRect.w, this.tableRect.h) * 0.34 };
    });
    this.fx.serve = { t: 0, dur: 0.42, ghosts: ghosts, dirs: dirs, cx: cx, cy: cy };
    const contaminated = gi.grade.key === 'X';
    this.fx.stamp = {
      t: 0, dur: contaminated ? 0.62 : 0.66, key: gi.grade.key,
      color: gi.grade.color, rank: gi.grade.rank, cx: cx, cy: cy,
      purity: gi.purity, coins: contaminated ? 0 : 8 + gi.grade.rank * 3
    };
    // 자금 카운터(우측 상단)로 빨려 올라가는 반짝이
    const m = this.ui && this.ui.$ && this.ui.$.money;
    let mx = this.tableRect.x + this.tableRect.w * 0.82, my = this.tableRect.y + this.tableRect.h * 0.06;
    if (m && m.getBoundingClientRect) {
      const r = m.getBoundingClientRect();
      if (r && r.width) { mx = r.left + r.width * 0.5; my = r.top + r.height * 0.5; }
    }
    for (const g of ghosts) {
      if (Math.random() > 0.45) continue;
      if (this.renderer && this.renderer.addSparkle) this.renderer.addSparkle(g.x, g.y, 2, 'rgba(255,226,150,');
    }
    if (this.renderer && this.renderer.addFlow) this.renderer.addFlow(cx, cy, mx, my, 26, gi.grade.color);
    this.audio.cashServe && this.audio.cashServe(gi.grade.key);
  }

  updateCashFx(dt) {
    const f = this.fx;
    if (f.serve) {
      f.serve.t += dt;
      if (f.serve.t >= f.serve.dur) { f.serve = null; f.set = { t: 0, dur: 0.26 }; }
    }
    if (f.set) {
      f.set.t += dt;
      if (f.set.t >= f.set.dur) f.set = null;
    }
    if (f.stamp) {
      const prev = f.stamp.t;
      f.stamp.t += dt;
      // 도장이 꽂히는 순간: 동전·먼지·링
      const impact = f.stamp.dur * 0.16;
      if (prev < impact && f.stamp.t >= impact) {
        const st = f.stamp;
        if (this.renderer) {
          if (this.renderer.addRing) this.renderer.addRing(st.cx, st.cy, 'rgba(255,226,150,', this.tableRect.w * 0.16);
          if (st.coins && this.renderer.addDebris) {
            for (let i = 0; i < st.coins; i++) {
              const a = Math.random() * Math.PI * 2;
              this.renderer.addDebris(st.cx + Math.cos(a) * 26, st.cy + Math.sin(a) * 20,
                1, Math.cos(a), Math.sin(a) - 0.6, 'rgba(226,178,72,');
            }
          }
          if (st.rank >= 5 && this.renderer.addConfetti) this.renderer.addConfetti(st.cx, st.cy - 20, 12 + st.rank * 3);
        }
        this.audio.stampThud && this.audio.stampThud(st.rank);
      }
      if (f.stamp.t >= f.stamp.dur) f.stamp = null;
    }
  }

  afterCashDelay() {
    this.batch.total = 0;
    this.pourBatch(false);
  }

  // ─── v12: 스테이지 해금 알림 (버그 3번) ────────────────────────────────
  // 예전에는 해금돼도 토스트 한 줄이 전부라, 플레이어가 스테이지 창을 눌러 보기
  // 전에는 열렸는지조차 알 수 없었다. 이제 처음 조건을 채우는 순간 '해금 창'이
  // 떠서 새 테이블·목표·새 알갱이를 보여 주고, 바로 이동 버튼을 제공한다.
  checkUnlocks() {
    const opened = [];
    let guard = 0;
    while (guard++ < STAGES.length) {
      const next = STAGES[this.state.stageMax];
      if (!next) break;
      if (this.state.total < next.unlockCost) break;
      this.state.stageMax = next.id;
      opened.push(next);
    }
    if (!opened.length) return opened;
    this.ui.syncAll();
    const last = opened[opened.length - 1];
    if (this.ui.stageUnlockPopup) {
      this.ui.stageUnlockPopup(last, opened, () => this.toStage(last.id));
    } else {
      this.ui.toast(t(this.lang, 'unlockStage') + ' · STAGE ' + String(last.id).padStart(2, '0'));
    }
    this.audio.unlock && this.audio.unlock();
    this.checkAchievements();
    this.save();
    return opened;
  }

  toStage(id) {
    if (id > this.state.stageMax) {
      this.audio.deny();
      const st = STAGES[id - 1];
      if (st) this.ui.toast(t(this.lang, 'stageNeed', { n: '₩ ' + fmt(st.unlockCost) }));
      return;
    }
    if (id === this.state.current) { this.ui.closeModal(); return; }
    this.state.current = id;
    this.save();
    this.beginStage(id, true);
    this.pourBatch(false);
    this.ui.closeModal();
    this.ui.toast(this.stage.name[this.lang]);
  }

  // ---------------------------------------------------------------- devices
  deviceOf(type) {
    for (const d of this.state.devices) if (d.type === type) return d;
    return null;
  }

  deviceCost(type) {
    const def = DEVICES[type];
    const d = this.deviceOf(type);
    const lv = d ? d.level : 0;
    if (lv >= def.maxLevel) return null;
    return def.costs[lv];
  }

  buyDevice(type) {
    const def = DEVICES[type];
    if (!def) return;
    if (this.state.stageMax < def.unlockStage) { this.audio.deny(); return; }
    const cost = this.deviceCost(type);
    if (cost == null) return;
    if (this.state.money < cost) { this.audio.deny(); this.ui.toast(t(this.lang, 'notEnough')); return; }
    this.state.money -= cost;
    let d = this.deviceOf(type);
    if (!d) {
      const dd = DEVICE_DEFAULTS[type];
      d = { type: type, level: 1, nx: dd.nx, ny: dd.ny, angle: dd.angle, on: true };
      this.state.devices.push(d);
    } else {
      d.level += 1;
    }
    this.layoutDevices();
    this.audio.buy();
    this.ui.toast(def.name[this.lang] + ' Lv.' + d.level + ' — ' + (this.lang === 'kr' ? '테이블에 놓았습니다' : 'placed on the table'));
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  // v11: 정전기 선별기가 끌어당길 종류를 돌린다 (장치 탭에서 ↻)
  magnetKinds() {
    const out = [];
    for (const z of this.world.zones) {
      for (const m of z.mats) if (out.indexOf(m) < 0) out.push(m);
    }
    return out;
  }

  cycleMagnetPick() {
    const d = this.deviceOf('magnet');
    if (!d) { this.audio.deny(); return null; }
    const list = this.magnetKinds();
    if (!list.length) return null;
    const i = list.indexOf(d.pick);
    d.pick = list[(i + 1) % list.length];
    d._auto = null;
    const mat = MATERIALS[d.pick];
    this.ui.toast((this.lang === 'kr' ? '정전기 대상 · ' : 'Static target · ') + (mat ? mat.name[this.lang] : d.pick));
    this.save();
    this.ui.syncAll();
    return d.pick;
  }

  toggleDevice(type) {
    const d = this.deviceOf(type);
    if (!d) return null;
    d.on = !d.on;
    // 꺼진 로봇 팔이 알갱이를 든 채 공중에 멈춰 있지 않도록 바로 내려놓는다
    if (!d.on && type === 'robot') this.resetRobotArms(d);
    this.applyDeviceAudio();
    const def = DEVICES[type];
    if (def) this.ui.toast(t(this.lang, d.on ? 'deviceOn' : 'deviceOff', { name: def.name[this.lang] }));
    this.save();
    this.ui.syncAll();
    return d.on;
  }

  // Shift+1~4: 테이블 위 장치를 바로 켜고 끈다 (없는 장치는 안내만).
  toggleDeviceByIndex(i) {
    const key = Object.keys(DEVICES)[i];
    if (!key) return null;
    const def = DEVICES[key];
    const d = this.deviceOf(key);
    if (!d) {
      this.audio.deny();
      this.ui.toast(t(this.lang, 'deviceNotOwned', { name: def.name[this.lang] }));
      return null;
    }
    return this.toggleDevice(key);
  }

  applyDeviceAudio() {
    const b = this.deviceOf('blower');
    const m = this.deviceOf('magnet');
    const v = this.deviceOf('vibrator');
    const r = this.deviceOf('robot');
    this.audio.setBlower(!!(b && b.on), b ? (b.level || 0) / 4 : 0);
    this.audio.setMagnet(!!(m && m.on), m ? (m.level || 0) / 4 : 0);
    if (this.audio.setVibrator) this.audio.setVibrator(!!(v && v.on), v ? (v.level || 0) / 4 : 0);
    // R1 AGY 피드백: 로봇 서보는 '장치가 켜져 있다'가 아니라 '팔이 실제로 움직일 때'만
    // 울린다. 여기서는 일단 끄고, 매 프레임 updateRobotAudio()가 움직임을 보고 켠다.
    if (this.audio.setRobot) this.audio.setRobot(false, r ? (r.level || 0) / 4 : 0);
    this._robotHum = false;
    this._robotRun = 0;
  }

  // 로봇 팔이 움직이는 동안에만 서보 험을 켠다. 팔이 집기마다 잠깐 멈추므로
  // 0.24초의 꼬리를 남겨 험이 끊겼다 켜지며 덜컥거리지 않게 한다.
  updateRobotAudio(dt) {
    const r = this.deviceOf('robot');
    const lvl = r ? (r.level || 0) / 4 : 0;
    const moving = !!(r && r.on && !this.paused && (r.movingArms || 0) > 0);
    if (moving) this._robotRun = 0.24;
    else this._robotRun = Math.max(0, (this._robotRun || 0) - (dt || 0));
    const on = moving || this._robotRun > 0;
    if (on !== this._robotHum) {
      this._robotHum = on;
      if (this.audio.setRobot) this.audio.setRobot(on, lvl);
      if (on && this.audio.servoTick) this.audio.servoTick(lvl);
    }
  }

  // 로봇 팔이 들고 있던 알갱이를 놓고 팔 상태를 비운다 (장치 이동·창 크기 변경·복원)
  resetRobotArms(d) {
    if (!d) return;
    const list = d.armsList;
    if (Array.isArray(list)) {
      for (const a of list) {
        for (const p of a.carry) {
          p.held = false;
          p.arm = null;
          p.vy = 50 + Math.random() * 30;
          p.sleep = 0;
        }
        a.carry.length = 0;
        a.target = null;
        a.moving = false;
      }
    }
    d.armsList = null;
    d.rs = null;
    d.movingArms = 0;
    if (this._robotHum) { this._robotHum = false; this._robotRun = 0; if (this.audio.setRobot) this.audio.setRobot(false, (d.level || 0) / 4); }
  }

  // --------------------------------------------------------------- upgrades
  // v10: 한 강화를 여러 티어 노드(예: 줍기 반경 강화 1·2·3)로 나눠 두었기 때문에,
  // 효과는 노드 레벨의 합(=단계 수)과 노드별 배율의 곱으로 계산한다.
  upNodes(group) {
    return UPGRADES.filter((u) => u.group === group);
  }

  upLevel(group) {
    let n = 0;
    for (const u of this.upNodes(group)) n += (this.state.up[u.id] || 0);
    return n;
  }

  // 곱연산 그룹 (줍기 반경 · 배치 물량): 각 노드의 values[레벨]을 모두 곱한다.
  upMul(group) {
    let m = 1;
    for (const u of this.upNodes(group)) {
      const lv = clamp(this.state.up[u.id] || 0, 0, u.max);
      m *= (u.values[lv] == null ? 1 : u.values[lv]);
    }
    return m;
  }

  // 합연산 그룹 (집기 개수): 각 노드의 추가량을 모두 더한다.
  upAdd(group) {
    let n = 0;
    for (const u of this.upNodes(group)) {
      const lv = clamp(this.state.up[u.id] || 0, 0, u.max);
      if (u.values[lv]) n += u.values[lv];
    }
    return n;
  }

  upgradeCost(id) {
    const u = UPGRADES.find((x) => x.id === id);
    const lv = this.state.up[id] || 0;
    if (lv >= u.max) return null;
    return u.costs[lv];
  }

  // v8 progressive reveal: 앞 단계를 하나라도 사면 다음 tier가 열리고,
  // 그 너머는 티저로만 보인다. (처음에는 1단계 + 2단계 티저)
  upgradeReveal() {
    const list = UPGRADES.filter((u) => u.cat !== 'mode');
    let maxBought = 0;
    for (const u of list) {
      if ((this.state.up[u.id] || 0) > 0) maxBought = Math.max(maxBought, u.tier);
    }
    const reveal = Math.min(UPGRADE_TIERS, Math.max(2, maxBought + 2));
    return {
      list: list,
      maxBought: maxBought,
      reveal: reveal,
      done: list.filter((u) => (this.state.up[u.id] || 0) > 0).length,
      total: list.length
    };
  }

  buyUpgrade(id) {
    const u = UPGRADES.find((x) => x.id === id);
    const cost = this.upgradeCost(id);
    if (cost == null) return;
    if (this.state.money < cost) { this.audio.deny(); this.ui.toast(t(this.lang, 'notEnough')); return; }
    this.state.money -= cost;
    this.state.up[id] = (this.state.up[id] || 0) + 1;
    this.audio.buy();
    this.ui.toast(t(this.lang, 'upgraded', { name: u.name[this.lang], lv: this.state.up[id] }));
    // 어떤 강화든 산 직후 물리·도구 모드에 바로 반영한다 (setMods 포함)
    this.applyTool();
    if (u.cat === 'device' || id === 'masteryCore') this.layoutDevices();
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  // 강화 값 하나를 안전하게 읽는다 — 레벨이 max를 넘어도(옛 세이브·테스트)
  // 그 강화의 마지막 값으로 잘라서 NaN이 되지 않게 한다.
  upVal(id) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u) return 1;
    return u.values[clamp(this.state.up[id] || 0, 0, u.max)];
  }

  // ─── v11: 집기 개수의 유일한 계산식 ──────────────────────────────────
  // 장비의 기본 개수(pickup) + 집기 개수 강화 노드의 합. UI·물리·HUD가 모두
  // 이 함수를 쓴다. (표시와 실제가 어긋날 여지를 코드에서 없앤다)
  pickupCap() {
    const def = this.gearDef(this.state.tool);
    const add = Math.max(0, this.upAdd('pinchCap'));
    return Math.max(1, Math.min(22, (def.pickup || 1) + add));
  }

  // 집기 개수를 이루는 항목 (툴팁에서 '장비 2 + 강화 1 = 3' 처럼 보여 준다)
  pickupBreakdown() {
    const def = this.gearDef(this.state.tool);
    return { gear: def.pickup || 1, up: Math.max(0, this.upAdd('pinchCap')), cap: this.pickupCap() };
  }

  buyTool(id) {
    const def = this.gearDef(id);
    if (!def || def.id !== id) return;
    if (this.hasGear(id)) { this.setTool(id); return; }
    const prev = this.gearPrev(def);
    if (prev && !this.hasGear(prev.id)) {
      this.audio.deny();
      this.ui.toast(t(this.lang, 'gearLockedPrev', { prev: prev.name[this.lang] }));
      return;
    }
    if (this.state.money < def.cost) { this.audio.deny(); this.ui.toast(t(this.lang, 'notEnough')); return; }
    this.state.money -= def.cost;
    if (this.state.tools.indexOf(id) < 0) this.state.tools.push(id);
    this.state.tool = id;
    this.applyTool();
    if (this.audio.evolve) this.audio.evolve(def.sound); else this.audio.buy();
    this.ui.toast(t(this.lang, 'gearEvolved', { name: def.name[this.lang] }));
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  // each seal costs more than the last, and only earnings made *since* the last
  // seal count - otherwise standing on a big lifetime total mints free seals
  prestigeNeed() { return Math.round(PRESTIGE.baseReq * Math.pow(PRESTIGE.growth || 1.55, this.state.prestige || 0)); }

  // ─── v11 명인 등급 · 시작 자동화 ──────────────────────────────────────
  masterRank() {
    const p = this.state.prestige || 0;
    let rank = null;
    for (const r of MASTER_RANKS) if (p >= r.at) rank = r;
    return rank;
  }

  masterNext() {
    const p = this.state.prestige || 0;
    for (const r of MASTER_RANKS) if (p < r.at) return r;
    return null;
  }

  // 환생 직후의 '공방 확장' — 다음 회차가 처음보다 확실히 빠르게 시작한다.
  applyMasterStart() {
    const p = this.state.prestige || 0;
    if (p <= 0) return;
    this.state.money += Math.round(PRESTIGE.startMoney * p * (1 + 0.15 * Math.max(0, p - 1)));
    const give = (type, lvl) => {
      if (this.deviceOf(type)) return;
      const dd = DEVICE_DEFAULTS[type];
      this.state.devices.push({ type: type, level: lvl || 1, nx: dd.nx, ny: dd.ny, angle: dd.angle, on: true });
    };
    if (p >= 2) give('blower', 1);
    if (p >= 3) give('vibrator', 1);
    if (p >= 5) {
      give('robot', 1);
      if (this.state.tools.indexOf('bamboo') < 0) this.state.tools.push('bamboo');
      this.state.tool = 'bamboo';
    }
    if (p >= 8) give('magnet', 1);
    this.applyTool();
  }

  prestigeEarned() { return (this.state.total || 0) - (this.state.prestigeMark || 0); }

  prestigeReady() { return this.prestigeEarned() >= this.prestigeNeed(); }

  doPrestige() {
    if (!this.prestigeReady()) return;
    this.state.prestige += 1;
    this.state.seals = (this.state.seals || 0) + 1;
    this.state.prestigeMark = this.state.total;
    const keepStage = this.state.stageMax;
    this.state.money = 0;
    this.state.up = this.blankUpgrades();
    this.state.tools = [GEAR[0].id];
    this.state.tool = GEAR[0].id;
    this.state.devices = [];
    this.state.stageMax = keepStage;
    this.applyMasterStart();
    this.beginStage(this.state.current, true);
    this.pourBatch(false);
    this.ui.closeModal();
    this.ui.toast(t(this.lang, 'prestigeDo') + ' · ' + (this.lang === 'kr' ? '명인 인장 +1' : 'Seal +1'));
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  buyPerk(id) {
    const def = PRESTIGE_PERKS.find((p) => p.id === id);
    if (!def) return;
    if (this.state.perks && this.state.perks[id]) return;
    if ((this.state.seals || 0) < def.cost) { this.audio.deny(); return; }
    this.state.seals -= def.cost;
    if (!this.state.perks) this.state.perks = {};
    this.state.perks[id] = true;
    this.applyTool();
    this.audio.buy();
    this.ui.toast(def.name[this.lang] + (this.lang === 'kr' ? ' 해금!' : ' unlocked!'));
    this.save();
    this.ui.syncAll();
  }

  // ---------------------------------------------------------------- preview
  // Every multiplier the cash-in applies, in one place, so the HUD number and
  // the money that actually lands agree.
  payoutMult(gi, complete, goldN, orderHit) {
    const streak = this.streakMult();
    const payDef = UPGRADES.find((u) => u.id === 'payout');
    const payMult = 1 + (payDef.values[clamp(this.state.up.payout || 0, 0, payDef.max)] || 0);
    const goldMult = (1 + this.state.prestige * PRESTIGE.bonusPerToken) * Math.pow(1 + 0.18, this.state.up.seal || 0);
    const trayMult = this.upVal('trayCapacity') || 1;
    const inspMult = (gi.grade.rank >= 5 && (this.state.up.qualityInspector || 0) > 0) ? (1 + this.state.up.qualityInspector * 0.25) : 1;
    const feverMult = this.state.feverT > 0 ? (1.15 * (this.state.up.goldenHour ? 1.5 : 1)) : 1;
    const comboAmp = 1 + (this.state.up.comboKeep || 0) * 0.25;
    const ord = this.state.order;
    let orderTipMult = 1, orderFlatBonus = 0;
    if (ord && orderHit) { orderTipMult += ord.tipMult; orderFlatBonus = ord.bonus || 0; }
    const cleanSweepMult = (this.state.perks && this.state.perks.cleanSweep && complete >= 0.95) ? 1.25 : 1;
    const bonus = complete >= 0.85 ? 0.25 : complete >= 0.6 ? 0.1 : 0;
    const chain = this.chainMult();
    return {
      mult: gi.grade.mult * (1 + bonus) * (streak * comboAmp) * feverMult * goldMult * trayMult * inspMult * payMult * orderTipMult * cleanSweepMult * chain,
      bonus: bonus, streak: streak, chain: chain, flat: orderFlatBonus
    };
  }

  orderHit(gi, complete, goldN) {
    const ord = this.state.order;
    if (!ord) return false;
    if (ord.id === 'pureS') return gi.purity >= 0.96;
    if (ord.id === 'full90') return complete >= 0.90;
    if (ord.id === 'noDefect') return this.world.defectCount() === 0 && ((this.batch && this.batch.defects) || 0) > 0;
    if (ord.id === 'precise6') return ((this.batch && this.batch.preciseN) || 0) >= 6;
    if (ord.id === 'gold1') return goldN >= 1;
    return false;
  }

  previewCash() {
    let v = 0, n = 0, goldN = 0;
    for (const p of this.world.grains) {
      if (p.leaving || p.zone < 0) continue;
      const z = this.world.zones[p.zone];
      if (!z || z.mats.indexOf(p.matId) < 0) continue;
      v += p.mat.value * (p.gold ? 6 : 1) * (p.cracks ? 0.5 : 1) * (p.precise ? PRECISE_BONUS : 1) * (p.sievePass ? SIEVE_BONUS : 1);
      if (p.gold) goldN++;
      n++;
    }
    const gi = this.gradeInfo();
    const done = gi.ok + gi.bad;
    const complete = gi.volume;
    const orderHit = this.orderHit(gi, complete, goldN);
    const pm = this.payoutMult(gi, complete, goldN, orderHit);
    return {
      amount: v * pm.mult + pm.flat, n: n, purity: gi.purity, grade: gi.grade,
      bonus: pm.bonus, contaminated: gi.grade.mult <= 0 && done > 0
    };
  }

  // ------------------------------------------------------------------ pulse
  tableTap(x, y) {
    if (this.paused) return;
    const g = this.gimmick;
    const sc = this.world.staticCharge;
    if (g && g.type === 'static' && sc) {
      // stage 6: Space charges the plate instead of tapping the stone
      sc.t = 5.5;
      this.audio.staticCharge();
      this.renderer.addText(sc.x, sc.y - 22, t(this.lang, 'staticOn', { s: 5 }), '#3f6b84', 18);
      this.renderer.addSparkle(sc.x, sc.y, 16, 'rgba(176,228,255,');
      this.world.pulse(x, y, this.tableRect.w * 0.09, 150);
      this.audio.tapWave();
      return;
    }
    if (g && g.type === 'sieve' && this.world.sieve) {
      const s = this.world.sieve;
      if (Math.hypot(x - s.cx, y - s.cy) < s.r * 1.08) {
        const res = this.world.sieveShake();
        this.audio.sieveShake();
        if (this.batch) this.batch.sieveN = (this.batch.sieveN || 0) + (res.drop || 0);
        if (res.drop > 0) {
          this.renderer.addText(s.cx, s.cy - s.r * 0.45, t(this.lang, 'sieveDrop', { n: res.drop }), '#48697f', 18);
          this.renderer.addRing(s.outX || s.cx, s.outY || s.cy, 'rgba(176,208,232,', s.r * 0.7);
        } else if (res.big > 0) {
          this.renderer.addText(s.cx, s.cy - s.r * 0.45, t(this.lang, 'sieveBig'), '#7a6444', 15);
        }
        this.world.pulse(x, y, this.tableRect.w * 0.1, 120);
        return;
      }
    }
    const pulseDef = UPGRADES.find((u) => u.id === 'pulse');
    const p = pulseDef.values[clamp(this.state.up.pulse || 0, 0, pulseDef.max)] || 1;
    const R = this.tableRect.w * 0.15 * p;
    const power = 230 * p;
    this.world.pulse(x, y, R, power);
    this.audio.tapWave();
    this.renderer.addSparkle(x, y, 6, 'rgba(255,244,214,');
  }

  // ─── v11: 입력 상태를 강제로 놓는다 ───────────────────────────────────
  // main.js의 resetInputState가 모든 탈출 경로(pointerup·blur·모달·Tab·장치 드래그)에서
  // 부른다. 어느 경로로 빠져나가도 '집은 채 굳은 젓가락'이 남지 않게 하는 마지막 그물.
  resetInput() {
    const t = this.tool;
    if (!t) return;
    t.pinching = false;
    t.sweeping = false;
    t.wide = false;
    t.grounded = false;
    t.vx = 0;
    t.vy = 0;
    if (this.world && this.world.releaseAll) this.world.releaseAll();
  }

  // ─── v11 Space 액티브 스킬: 진공 정렬 파동 ────────────────────────────
  skillCooldown() {
    const u = UPGRADES.find((x) => x.id === 'pulse');
    const lv = clamp(this.state.up.pulse || 0, 0, u.max);
    return Math.max(SKILL.cooldownMin, SKILL.cooldown * (1 - 0.09 * lv));
  }

  skillPower() {
    const u = UPGRADES.find((x) => x.id === 'pulse');
    const lv = clamp(this.state.up.pulse || 0, 0, u.max);
    return u.values[lv] || 1;
  }

  skillRadius() {
    const w = this.tableRect ? this.tableRect.w : 1200;
    return w * SKILL.radius * (0.82 + 0.18 * this.skillPower());
  }

  // 몇 초마다 누르고 싶어지는 한 방 — 알갱이를 제 접시로 몰아 주고 피버를 채운다.
  useSkill() {
    if (this.paused || !this.state.started) return false;
    if (this.skill.cd > 0) {
      this.audio.deny();
      this.ui.toast(t(this.lang, 'skillNoMana'), 'cool');
      return false;
    }
    let gimmick = null;
    const g = this.gimmick;
    const sc = this.world.staticCharge;
    if (g && g.type === 'sieve' && this.world.sieve) {
      const sv = this.world.sieve;
      if (Math.hypot(this.tool.x - sv.cx, this.tool.y - sv.cy) < sv.r * 1.45) {
        const res = this.world.sieveShake();
        if (this.batch) this.batch.sieveN = (this.batch.sieveN || 0) + (res.drop || 0);
        if (res.drop > 0) this.renderer.addText(sv.cx, sv.cy - sv.r * 0.45, t(this.lang, 'sieveDrop', { n: res.drop }), '#48697f', 18);
        gimmick = 'sieve';
      }
    } else if (g && g.type === 'static' && sc) {
      sc.t = 5.5;
      gimmick = 'static';
      this.audio.staticCharge();
    }
    const R = this.skillRadius();
    const res = this.world.sortWave(this.tool.x, this.tool.y, R, { power: this.skillPower() });
    this.skill.cd = this.skillCooldown();
    this.skill.max = this.skill.cd;
    this.skill.casts += 1;
    // 피버 게이지 — 스킬을 쓸수록 피버가 가까워진다
    const boost = 1 + 0.2 * (this.state.up.acousticWave || 0);
    const before = this.state.feverCharge || 0;
    this.state.feverCharge = Math.min(1, before + SKILL.fever * boost);
    if (this.state.feverCharge >= 1 && before < 1) this.ui.toast(t(this.lang, 'feverCharged'));
    this.audio.skillCast(this.skillPower());
    this.renderer.addRing(this.tool.x, this.tool.y, 'rgba(150,214,255,', R * 0.5);
    this.renderer.addSparkle(this.tool.x, this.tool.y, 14, 'rgba(190,232,255,');
    this.ui.toast(t(this.lang, 'skillCast') + (res.broken ? ' · ' + (this.lang === 'kr' ? '덩어리 ' + res.broken + '개' : res.broken + ' clumps') : ''));
    this.ui.syncHud();
    this.save();
    return true;
  }

  // ─── v12: 배치 콤보(체인) — '정확히 담기'가 곧 보상 ────────────────────
  // 정산 사이의 연속(streak)과 별개로, 한 배치 안에서 제 접시에 정확히 담은
  // 알갱이가 이어지면 체인이 쌓인다. 체인은 정산 배율을 올리고 피버를 채우며,
  // 틀린 접시·헛집기·불량이 접시에 들어가거나 2.6초가 비면 끊긴다.
  chainMult() {
    const n = Math.max(0, this.state.chain || 0);
    const lv = this.state.up.comboKeep || 0;
    return Math.min(CHAIN.maxMult + 0.2 * lv, 1 + n * CHAIN.multPer * (1 + 0.15 * lv));
  }

  addChain(n) {
    if (!n || n < 0) return;
    const st = this.state;
    const before = st.chain || 0;
    st.chain = Math.min(999, before + n);
    st.chainBest = Math.max(st.chainBest || 0, st.chain);
    st.chainT = CHAIN.window;
    const gain = CHAIN.charge * n * (st.feverT > 0 ? 0.4 : 1) * (this.upVal('feverCharge') || 1);
    const prevCharge = st.feverCharge || 0;
    st.feverCharge = Math.min(1, prevCharge + gain);
    if (st.feverCharge >= 1 && prevCharge < 1) this.startFever('chain');
    for (const ms of CHAIN.milestone) {
      if (st.chain >= ms && before < ms) {
        const m = this.chainMult().toFixed(2);
        this.ui.toast(t(this.lang, 'chainMilestone', { n: ms, m: m }));
        this.renderer.addText(this.tool.x, this.tool.y - 34, '체인 ' + ms + ' · ×' + m, '#9a6c12', 17);
        this.renderer.addSparkle(this.tool.x, this.tool.y - 20, 8, 'rgba(255,226,150,');
        if (this.audio.plink) this.audio.plink(7, 0.03);
      }
    }
    this.ui.syncHud && this.ui.syncHud();
  }

  breakChain(whyKey, silent) {
    const had = this.state.chain || 0;
    if (had <= 0) { this.state.chainT = 0; return; }
    this.state.chain = 0;
    this.state.chainT = 0;
    if (!silent && had >= 5) {
      this.ui.toast(t(this.lang, 'chainBroken', { why: t(this.lang, whyKey || 'chainWhyTime') }));
      if (this.audio.deny) this.audio.deny();
    }
    this.ui.syncHud && this.ui.syncHud();
  }

  // 배치가 진행되는 동안 체인을 갱신한다 — world가 센 '제 접시에 담긴 수'의
  // 증가분이 체인이 되고, 실수 카운터가 늘면 즉시 끊긴다.
  updateChain(dt) {
    const w = this.world;
    const placed = (w.playerPlaced || 0) + (w.autoPlaced || 0);
    if (this._placedSeen == null) this._placedSeen = placed;
    if (placed > this._placedSeen) {
      const gained = placed - this._placedSeen;
      this._placedSeen = placed;
      this.addChain(gained);
    } else if (placed < this._placedSeen) {
      this._placedSeen = placed;    // 배치 리셋
    }
    const wrong = w.wrongEntries || 0;
    if (this._wrongSeen == null) this._wrongSeen = wrong;
    if (wrong > this._wrongSeen) { this._wrongSeen = wrong; this.breakChain('chainWhyWrong'); }
    const miss = w.clickMiss || 0;
    if (this._missSeen == null) this._missSeen = miss;
    if (miss > this._missSeen) { this._missSeen = miss; this.breakChain('chainWhyMiss'); }
    if ((this.state.chain || 0) > 0) {
      this.state.chainT = Math.max(0, (this.state.chainT || 0) - dt);
      if (this.state.chainT === 0) this.breakChain('chainWhyTime', (this.state.chain || 0) < 8);
    }
  }

  startFever(src) {
    if (this.state.feverT > 0) return false;
    this.state.feverT = FEVER.duration;
    this.state.feverCharge = 0;
    this.state.fevers = (this.state.fevers || 0) + 1;
    this.ui.toast(t(this.lang, 'feverOn', { s: FEVER.duration }));
    if (this.audio.fever) this.audio.fever();
    const cx = this.tableRect ? this.tableRect.x + this.tableRect.w * 0.5 : 0;
    const cy = this.tableRect ? this.tableRect.y + this.tableRect.h * 0.5 : 0;
    if (this.renderer.addRing) this.renderer.addRing(cx, cy, 'rgba(255,206,110,', (this.tableRect ? this.tableRect.w * 0.3 : 200));
    if (this.renderer.addConfetti) this.renderer.addConfetti(cx, cy, 18);
    this.checkAchievements();
    return true;
  }

  // ─── v12: 황금 타임 웨이브 ─────────────────────────────────────────────
  // 배치마다 확률로 9초짜리 이벤트가 열린다. 그동안 황금·공명 알갱이가
  // 화면에 계속 쏟아져 '지금 테이블을 훑어야 한다'는 목표가 생긴다.
  maybeGoldRush(force) {
    if ((this.state.goldRushT || 0) > 0) return false;
    const lv = this.state.up.goldRush || 0;
    const chance = MUTATE.goldRushChance + 0.14 * lv;
    if (!force && Math.random() > chance) return false;
    this.state.goldRushT = MUTATE.goldRushDur + 1.5 * lv;
    this.state.rushes = (this.state.rushes || 0) + 1;
    this.rushSpawnT = 0;
    this.ui.toast(t(this.lang, 'goldRushOn', { s: Math.round(this.state.goldRushT) }));
    if (this.audio.fever) this.audio.fever();
    if (this.tableRect && this.renderer.addConfetti) {
      this.renderer.addConfetti(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.4, 20);
    }
    this.ui.syncHud && this.ui.syncHud();
    return true;
  }

  updateGoldRush(dt) {
    if ((this.state.goldRushT || 0) <= 0) return;
    this.state.goldRushT = Math.max(0, this.state.goldRushT - dt);
    this.rushSpawnT = (this.rushSpawnT || 0) - dt;
    if (this.rushSpawnT <= 0) {
      this.rushSpawnT = MUTATE.goldRushSpawn;
      const pa = this.pourArea();
      const mats = [];
      for (const z of this.world.zones) for (const m of z.mats) if (MATERIALS[m] && !MATERIALS[m].defect) mats.push(m);
      if (mats.length) {
        const mat = mats[Math.floor(Math.random() * mats.length)];
        const x = pa.cx + (Math.random() - 0.5) * pa.rx * 1.7;
        const y = pa.cy + (Math.random() - 0.5) * pa.ry * 1.6;
        const p = this.world.addGrain(mat, x, y, { gold: true, appear: 0.001 });
        if (p) {
          p.rush = true;
          p.fall = { t: 0, delay: 0, dur: 0.5, h: 260 + Math.random() * 120, bx: (Math.random() - 0.5) * 120, by: (Math.random() - 0.5) * 120 };
          // 이벤트로 쏟아진 알갱이도 이번 배치의 일부다 (진행률·등급 계산이 어긋나지 않게)
          if (this.batch) { this.batch.total += 1; this.batch.poured += 1; }
        }
        if (Math.random() < MUTATE.goldRushResonant) {
          const q = this.world.addGrain(mat, x + 14, y + 8, { appear: 0.001 });
          if (q) {
            q.resonant = true;
            q.fall = { t: 0, delay: 0.1, dur: 0.5, h: 240, bx: 40, by: 20 };
            if (this.batch) { this.batch.total += 1; this.batch.poured += 1; }
          }
        }
        if (this.renderer.addSparkle) this.renderer.addSparkle(x, y - 40, 8, 'rgba(255,226,150,');
      }
    }
    if (this.state.goldRushT === 0) {
      this.ui.toast(t(this.lang, 'goldRushEnd'));
      this.ui.syncHud && this.ui.syncHud();
    }
  }

  // ─── v12: 쓸기 충격파 ─────────────────────────────────────────────────
  // 쓸기 힘 1단계(값 1.3+) 또는 '쓸기 충격파 강화'를 사면, 빠른 쓸기가 앞쪽에
  // 충격파를 터뜨린다. 덩어리를 한 번에 깨고 불량을 탄성으로 튕겨내며,
  // 진동 레일 위에서 터지면 레일이 4초간 과충전된다 (장치-장비 시너지).
  sweepShockLevel() {
    return this.state.up.shockWave || 0;
  }

  maybeSweepShock(dt, speed) {
    this._shockCd = Math.max(0, (this._shockCd || 0) - dt);
    if (this._shockCd > 0 || !this.tool.sweeping || this.paused) return null;
    const lv = this.sweepShockLevel();
    const sweepVal = this.upVal('sweepWidth') || 1;
    const unlocked = lv > 0 || sweepVal >= 1.3;
    if (!unlocked) return null;
    const need = lv > 0 ? 470 : 660;
    if (speed < need) return null;
    this._shockCd = Math.max(0.34, 0.68 - 0.14 * lv);
    const s = this.world.scale || 1;
    const R = (96 + 52 * lv + 60 * Math.max(0, sweepVal - 1)) * s;
    const power = (lv > 0 ? 680 : 560) * (0.85 + 0.2 * lv);
    const dir = this.tool.dir || { x: 0, y: 1 };
    const ox = this.tool.x + dir.x * R * 0.3;
    const oy = this.tool.y + dir.y * R * 0.3;
    const res = this.world.sweepShock(ox, oy, dir.x, dir.y, R, power);
    if (this.renderer.addRing) this.renderer.addRing(ox, oy, 'rgba(246,226,182,', R * 0.7);
    if (this.audio.tapWave) this.audio.tapWave();
    if (res.broken && this.audio.clumpBreak) this.audio.clumpBreak(res.broken * 3);
    // 장치 시너지: 레일 위에서 터지면 과충전
    const d = this.deviceOf('vibrator');
    if (d && d.on && this.world.rails && this.world.rails.length) {
      let near = false;
      for (const rail of this.world.rails) {
        const cp = closestOnSeg(ox, oy, rail.ax, rail.ay, rail.bx, rail.by);
        if (Math.hypot(ox - cp.x, oy - cp.y) < 190 * s) { near = true; break; }
      }
      if (near) {
        this.world.railBoost = 2.2;
        this.railBoostT = 4;
        this.ui.toast(t(this.lang, 'shockRail', { s: 4 }));
        if (this.audio.plink) this.audio.plink(6, 0.05);
        if (this.renderer.addSparkle) this.renderer.addSparkle(ox, oy, 12, 'rgba(190,232,255,');
      }
    }
    return res;
  }

  updateRailBoost(dt) {
    if ((this.railBoostT || 0) <= 0) return;
    this.railBoostT = Math.max(0, this.railBoostT - dt);
    if (this.railBoostT === 0 && this.world) this.world.railBoost = 1;
  }

  // -------------------------------------------------------------- settings
  applySettings() {
    const s = this.state.settings;
    this.audio.setVolumes(s);
    this.renderer.setQuality(s);
  }

  setSetting(key, value) {
    this.state.settings[key] = value;
    this.applySettings();
    this.save();
  }

  setZen(on) {
    this.zen = !!on;
    if (!this.zen) this.zenClock = 0;
  }

  setPaused(on) {
    this.paused = !!on;
    if (this.paused) {
      this._robotHum = false;
      this._robotRun = 0;
      if (this.audio.setRobot) this.audio.setRobot(false, 0);
    }
  }

  // ------------------------------------------------------------ achievements
  stageMeta(id) {
    const m = this.state.meta;
    if (!m.stages) m.stages = {};
    if (!m.stages[id]) m.stages[id] = { best: '—', bestPurity: 0, cashes: 0, earned: 0, sorted: 0 };
    return m.stages[id];
  }

  snapshot() {
    const m = this.state.meta;
    return {
      cashes: this.state.batches,
      best: this.state.best,
      gradeRank: gradeRank(this.state.best),
      total: this.state.total,
      sorted: m.sortedTotal || 0,
      gold: m.goldTotal || 0,
      blower: this.deviceOf('blower') ? 1 : 0,
      stageMax: this.state.stageMax,
      zenMin: (m.zenMs || 0) / 60000,
      perfect: m.perfects || 0,
      prestige: this.state.prestige,
      fevers: this.state.fevers || 0,
      defects: m.defects || 0,
      bestStreak: this.state.bestStreak || 0
    };
  }

  checkAchievements() {
    if (!this.ui) return;
    const s = this.snapshot();
    let gained = false;
    for (const a of ACHIEVEMENTS) {
      if (this.state.ach[a.id]) continue;
      let ok = false;
      try { ok = !!a.test(s); } catch (e) { ok = false; }
      if (!ok) continue;
      this.state.ach[a.id] = Date.now();
      gained = true;
      this.ui.achievement(a);
      this.audio.achievement();
    }
    if (gained) {
      this.save();
      this.ui.syncAchievements();
    }
  }

  achCount() {
    let n = 0;
    for (const a of ACHIEVEMENTS) if (this.state.ach[a.id]) n++;
    return n;
  }

  // ------------------------------------------------------------- save files
  exportSave() {
    return JSON.stringify({
      game: 'sssort', title: '쓱싹 분류대', v: 4,
      savedAt: new Date().toISOString(),
      state: this.state
    }, null, 2);
  }

  importSave(text) {
    let obj = null;
    try { obj = JSON.parse(text); } catch (e) { return false; }
    const s = obj && obj.state ? obj.state : obj;
    if (!s || (s.v !== 3 && s.v !== 4)) return false;
    this.state = this.mergeState(s);
    this.lang = this.state.lang || 'kr';
    this.state.started = true;
    this.applySettings();
    this.world.clear();
    this.beginStage(this.state.current, true);
    this.pourBatch(false);
    this.save();
    this.ui.syncAll();
    return true;
  }

  // ------------------------------------------------------------------- step
  // (v7: the second pair and its guard physics were removed; one mouse drives
  //  one evolving tool)

  // ------------------------------------------------------- v6: stage gimmicks
  updateGimmick(dt) {
    const g = this.gimmick;
    if (!g) return;
    if (g.type === 'sieve' && this.world.sieve) {
      const s = this.world.sieve;
      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 1.6);
      const fx = this.world.takeSieveFx();
      if (fx) {
        for (const f of fx) this.renderer.addSparkle(f.x, f.y, 2, 'rgba(206,224,240,');
      }
    }
    if (g.type === 'static' && this.world.staticCharge) {
      const st = this.world.staticCharge;
      if (st.t > 0) this.audio.staticCrackle();
    }
    if (this.world.railNoise > 0) this.audio.railRoll(Math.min(1, this.world.railNoise / 6));
    if (this.world.magnetNoise > 0) {
      this._magnetT = 0.3;
      this.audio.magnetPulse();
    }
    if (this._magnetT > 0) this._magnetT -= dt;
  }

  update(dt) {
    const tool = this.tool;
    if (!this.state.started) {
      // title screen: keep painting the table, but nothing moves
      this.updateCashFx(dt);
    this.renderer.frame(this.world, this.state, tool, dt, this.fx);
      return;
    }
    if (this.paused) {
      this.renderer.frame(this.world, this.state, tool, 0);
      return;
    }
    tool.active = true;
    if (tool.spreadHint > 0) tool.spreadHint = Math.max(0, tool.spreadHint - dt * 0.8);
    if (tool.angleHint > 0) tool.angleHint = Math.max(0, tool.angleHint - dt * 0.8);
    // 벌림 0~100% — 가운데(기본)가 50%, 좁힐수록 0%, 넓힐수록 100%.
    tool.spreadPct = clamp((tool.spread + 0.35) / 1.75, 0, 1);
    // v10: 기본은 수직(자루가 화면 아래로), 휠로 정한 각도로 부드럽게 꺾인다.
    tool.angle = tool.angle || 0;
    if (tool.angleTarget != null) tool.angle += (tool.angleTarget - tool.angle) * Math.min(1, dt * 9);
    // smooth the spread
    if (tool.wide) tool.targetGap = tool.baseGap * 2.7;
    else if (tool.pinching) tool.targetGap = Math.max(2.4, tool.baseGap * 0.12);
    else tool.targetGap = tool.baseGap * (1 + tool.spread * 0.5);
    const k = Math.min(1, dt * (tool.pinching ? (tool.pinchSpeed || 16) : 16));
    tool.gap += (tool.targetGap - tool.gap) * k;
    tool.spreadT = (tool.gap / tool.baseGap) - 1;
    // 접지: 쓸어 밀 때는 자루가 테이블에 닿은 상태 (그림자 제거 + 먼지)
    tool.grounded = !!(tool.sweeping || tool.wide);

    const speed = Math.hypot(tool.vx, tool.vy);
    tool.sweepWidthMult = (this.upVal('sweepWidth') || 1) +
      ((tool.gearSweepW || 1) - 1) + tool.spreadPct * 0.45;
    tool.colorMagnetUnlocked = !!(this.state.up.colorMagnetMode || 0);
    if (this.tableRect) {
      // 수직 기준(angle 0 → 화면 아래로 뻗은 자루)에서 휠로 정한 각도를 더한다.
      // v10.3: 기본 조작에서는 우클릭으로 쓸어도 각도가 고정된다 — 회전은 휠로만.
      // 이동 방향을 따라 자루가 도는 것은 '자유 브러시'를 해금해 고른 경우뿐이다.
      let tx = Math.sin(tool.angle);
      let ty = Math.cos(tool.angle);
      // 자유 브러시(자동 각도 추적)는 v11에서 사라졌다 — 각도는 휠로만 바뀐다.
      const tilt = (tool.blade ? 0.94 : 0.66) * (Math.abs(tool.angle) > 0.02 ? 0.45 : 1);
      void tilt;
      const tl = Math.hypot(tx, ty) || 1;
      tool.dir.x = tx / tl;
      tool.dir.y = ty / tl;
    }
    if (this.batch) this.batch.elapsed = (this.batch.elapsed || 0) + dt;
    this.world.step(dt, tool);
    // v12 재미 시스템 — 체인 · 쓸기 충격파 · 황금 타임 · 레일 과충전
    this.updateChain(dt);
    this.maybeSweepShock(dt, speed);
    this.updateGoldRush(dt);
    this.updateRailBoost(dt);

    // play time & zen timer
    this.state.meta.playMs = (this.state.meta.playMs || 0) + dt * 1000;
    if (this.zen) {
      this.state.meta.zenMs = (this.state.meta.zenMs || 0) + dt * 1000;
      this.zenClock += dt;
    }

    // fever + control-hint clocks
    if (this.state.feverT > 0) {
      this.state.feverT = Math.max(0, this.state.feverT - dt);
      if (this.state.feverT === 0) this.ui.toast(t(this.lang, 'feverEnd'));
    }
    // 연속(콤보) 게이지도 시간이 흐르면 식는다 — 입력이 없으면 정상 종료.
    if ((this.state.streak || 0) > 0) {
      const prevT = this.state.comboT || 0;
      const nextT = Math.max(0, prevT - dt);
      this.state.comboT = nextT;
      if (nextT === 0) {
        const had = this.state.streak;
        this.state.streak = 0;
        this.state.feverCharge = Math.max(0, (this.state.feverCharge || 0) - FEVER.chargeDecay);
        if (had >= 2) this.ui.toast(t(this.lang, 'comboExpired'));
        this.ui.syncHud();
      } else if (prevT > COMBO.warnAt && nextT <= COMBO.warnAt && this.state.streak >= 2) {
        this.ui.toast(t(this.lang, 'comboWarning', { s: Math.ceil(COMBO.warnAt) }));
      }
    } else if (this.state.comboT) {
      this.state.comboT = 0;
    }
    if (this.skill.cd > 0) this.skill.cd = Math.max(0, this.skill.cd - dt);
    if (this.state.hintT > 0) {
      this.state.hintT = Math.max(0, this.state.hintT - dt);
      if (tool.pinching) this.state.hintT = Math.min(this.state.hintT, 4);
      if (this.state.hintT === 0 && this.state.flags) this.state.flags.hintDone = true;
    }

    // clean-up bonus for binning defects — 불량 폐기 보너스 강화가 배율을 올린다
    const cleaned = this.world.takeCleaned();
    if (cleaned && cleaned.length) {      let sum = 0;
      if (this.batch) this.batch.defectsBinned = (this.batch.defectsBinned || 0) + cleaned.length;
      const bounty = (this.upVal('defectBounty') || 1);
      for (const c of cleaned) {
        sum += DEFECT_BONUS * bounty;
        this.renderer.addSparkle(c.x, c.y, 5, 'rgba(255,196,150,');
      }
      this.state.money += sum;
      this.state.total += sum;
      this.state.meta.defects = (this.state.meta.defects || 0) + cleaned.length;
      if (this.binRect) this.renderer.addText(this.binRect.bx, this.binRect.by - 4, '+' + '₩ ' + fmt(sum), '#96631c', 17);
      this.audio.cleanup();
      this.checkAchievements();
      this.ui.syncHud();
    }

    // every grain that lands in a bay gets a quiet tick (a dull knock if it is
    // the wrong bay) so the table answers the player without looking up
    const ticks = this.world.takeZoneTicks();
    if (ticks) {
      let wrong = false, tx = 0, ty = 0;
      for (const tk of ticks) { if (tk.wrong) wrong = true; tx = tk.x; ty = tk.y; }
      this.audio.bayTick(wrong);
      if (wrong) this.renderer.addText(tx, ty - 14, t(this.lang, 'wrongBay'), '#b0573a', 12);
    }

    // pinch-placed grains in their own bay: a quiet "precise" tick
    const drops = this.world.takePreciseDrops();
    if (drops) {
      if (this.batch) this.batch.preciseN = (this.batch.preciseN || 0) + drops.length;
      let lx = 0, ly = 0;
      for (const d of drops) {
        lx = d.x; ly = d.y;
        this.renderer.addSparkle(d.x, d.y, 2, 'rgba(190,240,180,');
      }
      this.renderer.addText(lx, ly - 14, t(this.lang, 'preciseDrop'), '#5b7a3f', 13);
      this.audio.plink(5, 0.02);
    }

    // sniping a golden grain with the pinch gets its own sparkle
    const goldGrabs = this.world.takeGoldGrabs();
    if (goldGrabs) {
      const g0 = goldGrabs[goldGrabs.length - 1];
      this.renderer.addText(g0.x, g0.y - 20, t(this.lang, 'goldFound'), '#9a6c12', 15);
      this.renderer.addSparkle(g0.x, g0.y, 10, 'rgba(255,226,150,');
      this.audio.plink(9, 0.045);
    }

    // ─── v10 손맛: 집기 스냅 / 착지 링 / 쓸기 먼지 이펙트
    const handFx = this.world.takeFx();
    if (handFx) {
      for (const e of handFx) {
        if (e.type === 'grab') {
          this.renderer.addPop(e.x, e.y);
          if (this.audio.snapGrab) this.audio.snapGrab(this.tool.sound);
        } else if (e.type === 'drop') {
          this.renderer.addRing(e.x, e.y, e.home ? 'rgba(168,232,164,' : 'rgba(255,226,168,', e.home ? 30 : 22);
          if (this.audio.dropThud) this.audio.dropThud(e.home);
        } else if (e.type === 'land') {
          // v10.5 낙하 안착: 작은 링 + 먼지. 물량이 많아도 프레임이 버티도록
          // 링은 일부만, 소리는 최대 25ms 간격으로만 울린다.
          this._landN = (this._landN || 0) + 1;
          if (this._landN % 2 === 1) this.renderer.addRing(e.x, e.y, 'rgba(255,248,226,', 8 + e.r * 1.5);
          if (this.renderer.addDebris) this.renderer.addDebris(e.x, e.y, 1, 0, -0.85, 'rgba(196,170,132,');
          const now = (this.state.meta.playMs || 0);
          if (now - (this._landSnd || -999) > 22) {
            this._landSnd = now;
            if (this.audio.grainLand) this.audio.grainLand(0.7, e.h || 0, e.matId);
          }
        } else if (e.type === 'miss') {
          this.renderer.addRing(e.x, e.y, 'rgba(214,120,86,', 14);
        } else if (e.type === 'robotPick') {
          // R1: 로봇 팔이 알갱이를 집는 순간의 짧은 기계 클릭 (ASMR의 '톡')
          if (this.audio.servoTick) this.audio.servoTick(0.7);
        } else if (e.type === 'synergy') {
          // v12 AGY: 장치↔장치 공장 연쇄 시너지 (송풍→레일 기류 가속 / 레일→로봇 오버클럭 + 체인 유지)
          if (e.kind === 'railRobot') {
            if (this.renderer.addRing) this.renderer.addRing(e.x, e.y, 'rgba(255,214,132,', 26);
            if (this.renderer.addSparkle) this.renderer.addSparkle(e.x, e.y, 4, 'rgba(255,232,164,');
            if (this.audio.synergyTick) this.audio.synergyTick('railRobot');
            if (this.addChain && this.state.feverT <= 0) this.addChain(1);
          } else {
            if (this.renderer.addRing) this.renderer.addRing(e.x, e.y, 'rgba(162,226,246,', 22);
            if (this.audio.synergyTick) this.audio.synergyTick('windRail');
          }
        } else if (e.type === 'rim') {
          // v12: 접시 턱에 막혔다 — '턱!' 소리와 작은 링 (쓸어 넣기가 안 된다는 손맛)
          this.renderer.addRing(e.x, e.y, e.wrong ? 'rgba(228,150,110,' : 'rgba(226,210,176,', 12);
          if (this.audio.plink) this.audio.plink(e.wrong ? 3 : 5, 0.02);
          if (this.audio.rimThud) this.audio.rimThud();
          if ((this._rimHintT || 0) <= 0) {
            this._rimHintT = 8;
            this.ui.toast(t(this.lang, 'rimBlocked'));
          }
        } else if (e.type === 'resonance') {
          // 공명 연쇄: 담긴 알갱이에서 주변으로 빛줄기가 뻗는다
          if (this.renderer.addResonance) this.renderer.addResonance(e.x, e.y, e.links || [], e.matId);
          if (this.renderer.addRing) this.renderer.addRing(e.x, e.y, 'rgba(150,226,214,', 34);
          if (e.n > 0) this.renderer.addText(e.x, e.y - 22, t(this.lang, 'resonanceBurst', { n: e.n }), '#2f7f76', 15);
          if (this.audio.resonance) this.audio.resonance(e.n);
          else if (this.audio.plink) this.audio.plink(8, 0.04);
        } else if (e.type === 'fling') {
          // 쓸기 힘으로 불량이 튕겨 날아갈 때: 작은 비산 먼지
          if (this.renderer.addDebris) this.renderer.addDebris(e.x, e.y, 2, 0.4, -0.5, 'rgba(150,120,94,');
        } else if (e.type === 'shock') {
          if (this.renderer.addRing) this.renderer.addRing(e.x, e.y, 'rgba(246,232,200,', e.R * 0.75);
          if (this.renderer.addSparkle) this.renderer.addSparkle(e.x, e.y, 10, 'rgba(255,244,214,');
          if (this.audio.shock) this.audio.shock(e.broken); else if (this.audio.tapWave) this.audio.tapWave();
        } else if (e.type === 'gem') {
          // 원석 덩어리: 알갱이가 우르르 + 두 배 보너스
          this.renderer.addRing(e.x, e.y, 'rgba(236,206,150,', 52);
          if (this.renderer.addConfetti) this.renderer.addConfetti(e.x, e.y, 16);
          if (this.audio.clumpBreak) this.audio.clumpBreak(e.n);
          const bonus = Math.round(MUTATE.gemBonus * e.n * (1 + (this.state.prestige || 0) * PRESTIGE.bonusPerToken));
          this.state.money += bonus;
          this.state.total += bonus;
          this.renderer.addText(e.x, e.y - 20, t(this.lang, 'gemBurst', { m: '₩ ' + fmt(bonus) }), '#8a5c1e', 18);
          this.ui.toast(t(this.lang, 'gemBurst', { m: '₩ ' + fmt(bonus) }));
          this.ui.syncHud();
          this.checkUnlocks();
        } else if (e.type === 'clump') {
          // 덩어리가 깨질 때: 알갱이가 우르르 풀리는 소리 + 보너스
          this.renderer.addRing(e.x, e.y, 'rgba(236,206,150,', 42);
          this.renderer.addConfetti(e.x, e.y, 10);
          if (this.audio.clumpBreak) this.audio.clumpBreak(e.n);
          const bonus = Math.round(CLUMP.bonus * e.n * (1 + (this.state.prestige || 0) * PRESTIGE.bonusPerToken));
          this.state.money += bonus;
          this.state.total += bonus;
          this.renderer.addText(e.x, e.y - 18, t(this.lang, 'clumpBreak', { m: '₩ ' + fmt(bonus) }), '#8a5c1e', 17);
          this.ui.syncHud();
        }
      }
    }
    // (b) 쓸기 먼지·스크래치 — 접지한 채 빠르게 밀면 자국과 부스러기가 남는다
    if (this.tool.grounded && speed > 120) {
      this._dustT = (this._dustT || 0) - dt;
      if (this._dustT <= 0) {
        this._dustT = 0.045;
        const gg = toolSegments(this.tool);
        const tip = gg[0];
        this.renderer.addDebris(tip.ax, tip.ay, 2, -this.tool.vx / Math.max(1, speed), -this.tool.vy / Math.max(1, speed), 'rgba(150,124,92,');
        if (Math.random() < 0.5) this.renderer.addScratch(this.tool.x, this.tool.y, Math.atan2(this.tool.vy, this.tool.vx));
      }
    }

    this.updateGimmick(dt);

    // audio feedback
    this.updateRobotAudio(dt);
    if (this.world.contactNoise > 0.05) this.audio.rustle(this.world.contactNoise, this.stage && this.stage.theme);
    // a slow, careful ASMR stroke still drags the tool over stone: keep it
    // audible, and let each evolved tier speak with its own voice
    if (speed > 60 && (this.tool.sweeping || this.tool.wide)) this.audio.scrape(speed, this.tool.sound, this.tool.look);
    if (this.world.vacuumNoise > 0 && this.audio.gearIntake) this.audio.gearIntake(this.world.vacuumNoise);
    if (this.world.splitNoise > 0 && this.audio.gearHum) this.audio.gearHum(this.world.splitNoise);
    if (this.world.damaged && !this._dmgNoted) {
      this._dmgNoted = true;
      this.audio.crack();
      this.ui.toast(t(this.lang, 'gems'));
      this._dmgNoted = false;
      this.world.damaged = 0;
    }

    // HUD stats a few times per second
    this.recountTimer += dt;
    if (this.recountTimer > 0.09) {
      this.recountTimer = 0;
      this.world.recount();
      this.ui.syncHud();
    }

    // achievements: zen minute can tick quietly in the background
    this.achTimer += dt;
    if (this.achTimer > 1.0) {
      this.achTimer = 0;
      this.checkAchievements();
    }

    if (this.cashFx) {
      this.cashFx.t += dt;
      if (this.cashFx.t > this.cashFx.delay) {
        this.afterCashDelay();
        this.cashFx = null;
      }
    }

    // auto cash: only when the tray is already an S-or-better stack
    if (this.state.auto && this.batch.total) {
      const gi = this.gradeInfo();
      if (gi.purity >= 0.97 && gi.volume >= 0.85 && gi.placed >= 8) {
        this.autoTimer += dt;
        if (this.autoTimer > 0.55) { this.autoTimer = 0; this.cashIn(true); }
      } else this.autoTimer = 0;
    }

    // robot device needs its own draw state refreshed through layout
    this.world.devices = this.state.devices;
    // v8/v9: 테이블 위 장치에 마우스를 올리면 그립과 단축키 배지가 보인다
    const hovered = this.deviceAtGrip(this.tool.x, this.tool.y) || this.deviceBodyAt(this.tool.x, this.tool.y);
    for (let i = 0; i < this.state.devices.length; i++) {
      this.state.devices[i].showGrip = hovered === this.state.devices[i];
    }
    this.updateCashFx(dt);
    this.renderer.frame(this.world, this.state, tool, dt, this.fx);
  }

  // 이번 배치의 자동화 비율 (0~1) — 장치가 넣은 알갱이 / 전체 담긴 알갱이
  autoShare() {
    const w = this.world;
    const auto = w.autoPlaced || 0;
    const man = w.playerPlaced || 0;
    const all = auto + man;
    return all > 0 ? auto / all : 0;
  }

  isBusy() { return !!this.cashFx; }
}

function compareGrade(a, b) {
  const ia = gradeRank(a), ib = gradeRank(b);
  if (ia < 0) return b;
  if (ib < 0) return a;
  return ia >= ib ? a : b;
}

// 96 -> "1:36"
export function fmtClock(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' + r : r);
}
