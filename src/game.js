// 쓱싹 분류대 — PC / Steam edition.
// Game state, economy, batch loop, stage flow, settings, achievements and records.

import {
  MATERIALS, STAGES, TOOLS, DEVICES, UPGRADES, GRADES, PRESTIGE, PRESTIGE_PERKS, ORDERS,
  GOLD_VARIANT, ACHIEVEMENTS, PURITY, DEFECT_WEIGHT, DEFECT_BONUS, FEVER, SEAL_BONUS, PRECISE_BONUS,
  MECH_MODES, TALENT_CARDS, gradeFor, gradeRank, t, fmt
} from './config.js?v=20261201r5b';
import { World } from './physics.js?v=20261201r5b';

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
      blade: 0, attract: 0, dir: { x: 0.46, y: 0.888 }, spreadT: 0, spreadHint: 0,
      baseGap: 17
    };
    this.tap = { t: 0, max: 0.24, moved: false, x: 0, y: 0 };
    this.cashFx = null;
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
      mechMode: 'brush',
      talents: [],
      up: {
        batch: 0, pulse: 0, pinchCap: 0, sweepWidth: 0, tableWax: 0, zoneMagnet: 0,
        gold: 0, reach: 0, airDensity: 0, feverCharge: 0, comboKeep: 0, defectBounty: 0,
        trayCapacity: 0, seal: 0, colorMagnetMode: 0, vortexMode: 0, smartBin: 0,
        autoSortEdge: 0, chainCleanse: 0, doubleDrop: 0, acousticWave: 0, goldenHour: 0,
        qualityInspector: 0, railGuide: 0, timeSlowPinch: 0, masteryCore: 0
      },
      perks: {},
      order: null,
      devices: [],
      auto: false, muted: false, lang: 'kr',
      started: false,
      streak: 0, bestStreak: 0, feverCharge: 0, feverT: 0, fevers: 0, hintT: 0,
      flags: { hintDone: false },
      settings: Object.assign({}, SETTINGS_DEFAULT),
      ach: {},
      meta: { playMs: 0, sortedTotal: 0, goldTotal: 0, perfects: 0, zenMs: 0, defects: 0, stages: {} }
    };
  }

  // -------------------------------------------------------------- lifecycle
  mergeState(s) {
    const d = this.defaultState();
    const out = Object.assign(d, s || {});
    out.v = 4;
    out.up = Object.assign(this.blankUpgrades(), (s && s.up) || {});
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
    if (typeof out.feverCharge !== 'number') out.feverCharge = 0;
    if (typeof out.feverT !== 'number') out.feverT = 0;
    if (typeof out.fevers !== 'number') out.fevers = 0;
    if (!out.meta.stages || typeof out.meta.stages !== 'object') out.meta.stages = {};
    out.ach = Object.assign({}, (s && s.ach) || {});
    out.devices = Array.isArray(s && s.devices) ? s.devices : [];
    out.tools = Array.isArray(s && s.tools) && s.tools.length ? s.tools : ['wood'];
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
    // a table hop right after cash-in cancels the pending re-pour, otherwise the
    // old animation drops a second batch on top of the new table
    this.cashFx = null;
    this.autoTimer = 0;
    this.layout();
    this.world.clear();
    this.renderer.clearFX();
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
    this.renderer.setTable(rect, scale, this.stage.theme);
    this.world.setBounds(rect, scale);
    this.world.setZones(this.buildZones(rect));
    this.binRect = this.buildBin(rect);
    this.world.setBin(this.binRect);
    // keep the tool inside the table
    if (!this.tool.active) {
      this.tool.x = rect.x + rect.w * 0.5;
      this.tool.y = rect.y + rect.h * 0.62;
    } else {
      this.tool.x = clamp(this.tool.x, rect.x + 8, rect.x + rect.w - 8);
      this.tool.y = clamp(this.tool.y, rect.y + 8, rect.y + rect.h - 8);
    }
    this.layoutDevices();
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
    for (const d of this.state.devices) {
      const def = DEVICES[d.type];
      if (!def) continue;
      d.w = def.w * k;
      d.h = def.h * k;
      d.gapW = 31 * clamp(k, 0.75, 1.25);
      d.px = rect.x + rect.w * d.nx;
      d.py = rect.y + rect.h * d.ny;
      if (d.type === 'robot') { d.restX = d.px; d.restY = d.py; d.x = d.px; d.y = d.py; if (!d.rs) d.rs = null; }
      else { d.x = d.px; d.y = d.py; }
    }
    this.world.devices = this.state.devices;
    this.applyDeviceAudio();
  }

  restoreDevices() {
    this.state.devices = this.state.devices.filter((d) => DEVICES[d.type]);
    for (const d of this.state.devices) if (d.type === 'robot') d.rs = null;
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
  applyTool() {
    const def = TOOLS.find((x) => x.id === this.state.tool) || TOOLS[0];
    const reach = UPGRADES.find((u) => u.id === 'reach').values[this.state.up.reach || 0] || 1;
    const tool = this.tool;
    const rect = this.tableRect || { w: 1200, h: 700 };
    const k = clamp(Math.min(rect.w, rect.h) / 860, 0.78, 1.5);
    tool.len = def.len * k * reach;
    tool.thick = def.thick * clamp(k, 0.82, 1.2);
    const pinchCap = UPGRADES.find((u) => u.id === 'pinchCap').values[this.state.up.pinchCap || 0];
    const wax = UPGRADES.find((u) => u.id === 'tableWax').values[this.state.up.tableWax || 0];
    const edgePull = UPGRADES.find((u) => u.id === 'zoneMagnet').values[this.state.up.zoneMagnet || 0];
    tool.baseGap = def.gap * clamp(k, 0.8, 1.18);
    tool.push = def.push;
    tool.grab = def.grab;
    tool.grabCap = Math.max(def.grabCap || 2, pinchCap || 2);
    // Magnet Grip (colorMagnetMode) widens the pinch instead of unlocking it
    const grip = this.state.up.colorMagnetMode || 0;
    tool.gripBoost = grip > 0 ? 1.5 : 1;
    tool.gripExtra = grip > 0 ? 4 : 0;
    tool.blade = def.blade;
    tool.attract = def.attract || 0;
    tool.targetGap = tool.baseGap;
    tool.gap = tool.baseGap;
    this.world.setMods({ wax: wax, edgePull: edgePull, perks: this.state.perks || {} });
  }

  setTool(id, quiet) {
    if (this.state.tools.indexOf(id) < 0) return false;
    if (this.state.tool === id) return true;
    this.state.tool = id;
    this.applyTool();
    this.save();
    this.ui.syncAll();
    this.audio.buy();
    if (!quiet) {
      const def = TOOLS.find((x) => x.id === id);
      if (def) this.ui.toast(t(this.lang, 'toolSwitched', { name: def.name[this.lang] }));
    }
    return true;
  }

  toolAt(index) {
    const def = TOOLS[index];
    if (!def) return;
    if (this.state.tools.indexOf(def.id) >= 0) {
      this.setTool(def.id);
      return;
    }
    this.audio.deny();
    this.ui.toast(t(this.lang, 'toolLockedPrice', { name: def.name[this.lang], n: '₩ ' + fmt(def.cost) }));
  }

  // ------------------------------------------------------------------ batch
  batchSpec() {
    const st = this.stage;
    const mult = UPGRADES.find((u) => u.id === 'batch').values[this.state.up.batch || 0];
    const area = this.tableRect.w * this.tableRect.h;
    const density = clamp(area / 950000, 0.6, 1.9) * st.cap;
    const maxTotal = Math.round(clamp(area / 620, 600, 1800));
    const spec = st.batch.map((it) => [it[0], it[1]]);
    const total = spec.reduce((a, b) => a + b[1], 0);
    let factor = mult * density;
    if (total * factor > maxTotal) factor = maxTotal / total;
    return spec.map((it) => [it[0], Math.max(6, Math.round(it[1] * factor))]);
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
    // A full fever meter ignites on the next pour.
    if (this.state.feverCharge >= 1 && this.state.feverT <= 0) {
      this.state.feverT = FEVER.duration;
      this.state.feverCharge = 0;
      this.state.fevers = (this.state.fevers || 0) + 1;
      this.ui.toast(t(this.lang, 'feverOn', { s: FEVER.duration }));
      this.audio.fever();
    }
    const spec = this.batchSpec();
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
    const goldBase = GOLD_VARIANT.chance * UPGRADES.find((u) => u.id === 'gold').values[this.state.up.gold || 0]
      * (feverOn ? FEVER.goldBoost : 1);
    const pa = this.pourArea();
    const n = this.world.pourBatch(spec, {
      goldChance: goldBase, goldMult: 1,
      cx: (pa.cx - this.tableRect.x) / this.tableRect.w,
      cy: (pa.cy - this.tableRect.y) / this.tableRect.h,
      rx: pa.rx, ry: pa.ry
    });
    if (this.state.perks && this.state.perks.alchemyGold && (this.state.batches % 2 === 1)) {
      const m0 = spec[0] ? spec[0][0] : 'lentil';
      for (let g = 0; g < 3; g++) {
        this.world.addGrain(m0, pa.cx + (Math.random() - 0.5) * pa.rx * 0.7, pa.cy + (Math.random() - 0.5) * pa.ry * 0.7, { gold: true });
      }
    }
    const oPick = ORDERS[Math.floor(Math.random() * ORDERS.length)];
    this.state.order = { id: oPick.id, text: oPick.text, tipMult: oPick.tipMult, bonus: oPick.bonus };
    this.batch = { total: n, poured: n, cleanBonus: 0, defects: dCount, preciseN: 0 };
    this.sinceCash = 0;
    this.autoTimer = 0;
    // the one-time control hint rides on the first stage-1 table
    if (this.state.current === 1 && (!this.state.flags.hintDone || (this.state.batches || 0) < 3) && this.state.batches < 3) this.state.hintT = 15;
    if (!first) this.audio.pour();
    this.renderer.addSparkle(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.42, 14, 'rgba(255,240,210,');
    this.ui.syncAll();
  }

  remaining() {
    return this.sortableLeft();
  }

  // Grains that still need the player: defect litter is not "unsorted work",
  // otherwise the batch meter can never reach the end.
  sortableLeft() {
    let n = 0;
    for (const p of this.world.grains) {
      if (p.leaving || p.held || p.mat.defect) continue;
      const zi = this.world.zoneIndexFor(p.matId);
      if (zi < 0) continue;
      if (p.zone === zi) continue;
      n++;
    }
    return n;
  }

  // ---------------------------------------------------------------- cash in
  gradeInfo() {
    const st = this.world.stats;
    const ok = st.ok, bad = st.bad;
    const badW = st.badW == null ? bad : st.badW;
    const denom = ok + badW;
    const purity = denom ? ok / denom : 0;
    const g = gradeFor(purity);
    return { purity: purity, grade: g, ok: ok, bad: bad, total: ok + bad, badW: badW };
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
    const st = this.world.stats;
    if (st.ok + st.bad <= 0) {
      this.audio.deny();
      this.ui.toast(this.lang === 'kr' ? '아직 분류한 알갱이가 없습니다' : 'Nothing sorted yet');
      return;
    }
    const gi = this.gradeInfo();
    const collected = this.world.collectZones();
    // completion bonus rewards finishing the batch
    const done = st.ok + st.bad;
    const complete = this.batch.total ? done / this.batch.total : 0;
    let value = 0, goldN = 0;
    for (const z of collected.perZone) { value += z.value; goldN += z.gold || 0; }
    // streak / fever bookkeeping first: this cash counts toward the chain it
    // is completing, so an A-or-better result gets the multiplier it earned
    const aPlus = gi.grade.rank >= 4;
    // a two-grain "perfect" tray must not keep a ×2 streak and the fever meter
    // alive - the streak belongs to real batches
    const tinyTray = done < 12 || complete < 0.2;
    const prevStreak = this.state.streak || 0;
    if (aPlus && !tinyTray) {
      this.state.streak = prevStreak + 1;
      this.state.bestStreak = Math.max(this.state.bestStreak || 0, this.state.streak);
      const before = this.state.feverCharge;
      this.state.feverCharge = Math.min(1, before + FEVER.chargePerCash);
      if (this.state.feverCharge >= 1 && before < 1 && this.state.feverT <= 0) {
        this.ui.toast(t(this.lang, 'feverCharged'));
      }
    } else if (aPlus && tinyTray) {
      if (done >= 3) this.ui.toast(t(this.lang, 'tinyTray'));
    } else {
      this.state.streak = 0;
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
      this.renderer.addText(cx, cy, t(this.lang, 'cashContaminated', { p: Math.round(gi.purity * 100) }), '#e08a72', 26);
      this.renderer.addText(cx, this.tableRect.y + this.tableRect.h * 0.36, gi.grade.key + '  ' + Math.round(gi.purity * 100) + '%', gi.grade.color, 40);
    } else {
      this.renderer.addText(cx, cy, '+' + '₩ ' + fmt(total), '#ffe9b0', 28);
      const label = gi.grade.key + (pm.bonus ? '  +' + Math.round(pm.bonus * 100) + '%' : '') + (streakNow > 1 ? '  ×' + streakNow : '');
      this.renderer.addText(cx, this.tableRect.y + this.tableRect.h * 0.36, label, gi.grade.color, 38);
      this.renderer.addSparkle(cx, this.tableRect.y + this.tableRect.h * 0.45, 24, 'rgba(255,232,180,');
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
      this.renderer.addText(cx, cy + 44, t(this.lang, 'preciseDrop') + ' · ' + collected.precise, '#cbe8b8', 16);
    }

    // sweep the leftovers off the table, then pour a fresh batch
    this.world.flushOutsideZones();
    this.batch.total = 0;
    this.cashFx = { t: 0, delay: 0.55 };
    this.save();
    this.ui.syncAll();
    this.checkUnlocks();
    this.checkAchievements();
  }

  afterCashDelay() {
    this.batch.total = 0;
    this.pourBatch(false);
  }

  checkUnlocks() {
    const next = STAGES[this.state.stageMax];
    if (!next) return;
    if (this.state.total >= next.unlockCost) {
      this.state.stageMax = next.id;
      this.ui.syncAll();
      this.ui.toast(t(this.lang, 'unlockStage') + ' · STAGE ' + String(next.id).padStart(2, '0'));
      this.checkAchievements();
    }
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

  toggleDevice(type) {
    const d = this.deviceOf(type);
    if (!d) return;
    d.on = !d.on;
    this.applyDeviceAudio();
    this.save();
    this.ui.syncAll();
  }

  applyDeviceAudio() {
    const b = this.deviceOf('blower');
    const m = this.deviceOf('magnet');
    this.audio.setBlower(!!(b && b.on), b ? (b.level || 0) / 4 : 0);
    this.audio.setMagnet(!!(m && m.on), m ? (m.level || 0) / 4 : 0);
  }

  // --------------------------------------------------------------- upgrades
  upgradeCost(id) {
    const u = UPGRADES.find((x) => x.id === id);
    const lv = this.state.up[id] || 0;
    if (lv >= u.max) return null;
    return u.costs[lv];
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
    if (id === 'reach' || id === 'pinchCap' || id === 'tableWax' || id === 'zoneMagnet') this.applyTool();
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  setMechMode(id) {
    const def = MECH_MODES.find((m) => m.id === id);
    if (!def) return;
    if (def.need && !(this.state.up[def.need] > 0)) {
      this.audio.deny();
      this.ui.toast(t(this.lang, 'mechLocked', { name: def.name[this.lang] }));
      return;
    }
    this.state.mechMode = id;
    this.tool.mechMode = id;
    const m = MECH_MODES.find((x) => x.id === id);
    this.audio.plink(4, 0.04);
    this.ui.toast((this.lang === 'kr' ? '분류 방식: ' : 'Mode: ') + m.name[this.lang]);
    this.save();
    this.ui.syncMechs();
  }

  cycleMechMode() {
    const cur = this.state.mechMode || 'brush';
    const idx = MECH_MODES.findIndex((m) => m.id === cur);
    const next = MECH_MODES[(idx + 1) % MECH_MODES.length];
    this.setMechMode(next.id);
  }

  buyTool(id) {
    const def = TOOLS.find((x) => x.id === id);
    if (!def) return;
    if (this.state.tools.indexOf(id) >= 0) { this.setTool(id); return; }
    if (this.state.money < def.cost) { this.audio.deny(); this.ui.toast(t(this.lang, 'notEnough')); return; }
    this.state.money -= def.cost;
    this.state.tools.push(id);
    this.state.tool = id;
    this.applyTool();
    this.audio.buy();
    this.ui.toast(t(this.lang, 'bought', { name: def.name[this.lang] }));
    this.save();
    this.ui.syncAll();
  }

  // each seal costs more than the last, and only earnings made *since* the last
  // seal count - otherwise standing on a big lifetime total mints free seals
  prestigeNeed() { return Math.round(PRESTIGE.baseReq * Math.pow(1.55, this.state.prestige || 0)); }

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
    this.state.tools = ['wood'];
    this.state.tool = 'wood';
    this.state.devices = [];
    this.state.stageMax = keepStage;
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
    const goldMult = 1 + this.state.prestige * PRESTIGE.bonusPerToken + (this.state.up.seal || 0) * 0.18;
    const trayMult = 1 + (this.state.up.trayCapacity || 0) * 0.12;
    const inspMult = (gi.grade.rank >= 5 && (this.state.up.qualityInspector || 0) > 0) ? (1 + this.state.up.qualityInspector * 0.25) : 1;
    const feverMult = this.state.feverT > 0 ? (1.15 * (this.state.up.goldenHour ? 1.5 : 1)) : 1;
    const comboAmp = 1 + (this.state.up.comboKeep || 0) * 0.25;
    const ord = this.state.order;
    let orderTipMult = 1, orderFlatBonus = 0;
    if (ord && orderHit) { orderTipMult += ord.tipMult; orderFlatBonus = ord.bonus || 0; }
    const cleanSweepMult = (this.state.perks && this.state.perks.cleanSweep && complete >= 0.95) ? 1.25 : 1;
    const bonus = complete >= 0.85 ? 0.25 : complete >= 0.6 ? 0.1 : 0;
    return {
      mult: gi.grade.mult * (1 + bonus) * (streak * comboAmp) * feverMult * goldMult * trayMult * inspMult * orderTipMult * cleanSweepMult,
      bonus: bonus, streak: streak, flat: orderFlatBonus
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
      v += p.mat.value * (p.gold ? 6 : 1) * (p.cracks ? 0.5 : 1) * (p.precise ? PRECISE_BONUS : 1);
      if (p.gold) goldN++;
      n++;
    }
    const gi = this.gradeInfo();
    const done = gi.ok + gi.bad;
    const complete = this.batch && this.batch.total ? done / this.batch.total : 0;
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
    const p = UPGRADES.find((u) => u.id === 'pulse').values[this.state.up.pulse || 0];
    const R = this.tableRect.w * 0.15 * p;
    const power = 230 * p;
    this.world.pulse(x, y, R, power);
    this.audio.tapWave();
    this.renderer.addSparkle(x, y, 6, 'rgba(255,244,214,');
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
  update(dt) {
    const tool = this.tool;
    if (!this.state.started) {
      // title screen: keep painting the table, but nothing moves
      this.renderer.frame(this.world, this.state, tool, dt);
      return;
    }
    if (this.paused) {
      this.renderer.frame(this.world, this.state, tool, 0);
      return;
    }
    tool.active = true;
    if (tool.spreadHint > 0) tool.spreadHint = Math.max(0, tool.spreadHint - dt * 0.8);
    // smooth the spread
    if (tool.wide) tool.targetGap = tool.baseGap * 2.7;
    else if (tool.pinching) tool.targetGap = Math.max(2.4, tool.baseGap * 0.12);
    else tool.targetGap = tool.baseGap * (1 + tool.spread * 0.5);
    const k = Math.min(1, dt * 16);
    tool.gap += (tool.targetGap - tool.gap) * k;
    tool.spreadT = (tool.gap / tool.baseGap) - 1;

    const speed = Math.hypot(tool.vx, tool.vy);
    tool.mechMode = this.state.mechMode || 'brush';
    tool.sweepWidthMult = 1 + (this.state.up.sweepWidth || 0) * 0.18;
    tool.colorMagnetUnlocked = (this.state.up.colorMagnetMode || 0) > 0;
    // 자유 각도 브러시: 마우스 이동 방향에 맞춰 도구 방향이 자연스럽게 회전
    if (tool.mechMode === 'brush' && speed > 28 && !tool.pinching) {
      const tx = -tool.vx / speed;
      const ty = -tool.vy / speed;
      const turn = Math.min(1, dt * 14);
      const nx = tool.dir.x + (tx - tool.dir.x) * turn;
      const ny = tool.dir.y + (ty - tool.dir.y) * turn;
      const nl = Math.hypot(nx, ny) || 1;
      tool.dir.x = nx / nl;
      tool.dir.y = ny / nl;
    }
    this.world.step(dt, tool);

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
    if (this.state.hintT > 0) {
      this.state.hintT = Math.max(0, this.state.hintT - dt);
      if (tool.pinching) this.state.hintT = Math.min(this.state.hintT, 4);
      if (this.state.hintT === 0 && this.state.flags) this.state.flags.hintDone = true;
    }

    // defect grains flicked into the bin pay a small clean-up bonus right away
    const cleaned = this.world.takeCleaned();
    if (cleaned && cleaned.length) {      let sum = 0;
      for (const c of cleaned) {
        sum += DEFECT_BONUS;
        this.renderer.addSparkle(c.x, c.y, 5, 'rgba(255,196,150,');
      }
      this.state.money += sum;
      this.state.total += sum;
      this.state.meta.defects = (this.state.meta.defects || 0) + cleaned.length;
      if (this.binRect) this.renderer.addText(this.binRect.bx, this.binRect.by - 4, '+' + '₩ ' + fmt(sum), '#ffd9a8', 17);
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
      if (wrong) this.renderer.addText(tx, ty - 14, t(this.lang, 'wrongBay'), '#e0a08a', 12);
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
      this.renderer.addText(lx, ly - 14, t(this.lang, 'preciseDrop'), '#cbe8b8', 13);
      this.audio.plink(5, 0.02);
    }

    // sniping a golden grain with the pinch gets its own sparkle
    const goldGrabs = this.world.takeGoldGrabs();
    if (goldGrabs) {
      const g0 = goldGrabs[goldGrabs.length - 1];
      this.renderer.addText(g0.x, g0.y - 20, t(this.lang, 'goldFound'), '#ffe9b0', 15);
      this.renderer.addSparkle(g0.x, g0.y, 10, 'rgba(255,226,150,');
      this.audio.plink(9, 0.045);
    }

    // audio feedback
    if (this.world.contactNoise > 0.05) this.audio.rustle(this.world.contactNoise, this.stage && this.stage.theme);
    // a slow, careful ASMR stroke still drags wood over stone: keep it audible
    if (speed > 60 && (this.tool.sweeping || this.tool.wide)) this.audio.scrape(speed);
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

    // auto cash
    if (this.state.auto && this.batch.total) {
      const st = this.world.stats;
      const gi = this.gradeInfo();
      const sortedRatio = this.batch.total ? (st.ok + st.bad) / this.batch.total : 0;
      if (gi.purity >= 0.97 && sortedRatio >= 0.72 && st.ok + st.bad > 30) {
        this.autoTimer += dt;
        if (this.autoTimer > 0.55) { this.autoTimer = 0; this.cashIn(true); }
      } else this.autoTimer = 0;
    }

    // robot device needs its own draw state refreshed through layout
    this.world.devices = this.state.devices;
    const showGrip = !!(this.ui && this.ui.panelOpen);
    for (let i = 0; i < this.state.devices.length; i++) this.state.devices[i].showGrip = showGrip;
    this.renderer.frame(this.world, this.state, tool, dt);
  }

  isBusy() { return !!this.cashFx; }
}

function compareGrade(a, b) {
  const ia = gradeRank(a), ib = gradeRank(b);
  if (ia < 0) return b;
  if (ib < 0) return a;
  return ia >= ib ? a : b;
}
