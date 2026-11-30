// 쓱싹 분류대 — PC / Steam edition.
// Game state, economy, batch loop, stage flow, settings, achievements and records.

import {
  MATERIALS, STAGES, TOOLS, DEVICES, UPGRADES, GRADES, PRESTIGE,
  GOLD_VARIANT, ACHIEVEMENTS, gradeFor, gradeRank, t, fmt
} from './config.js?v=20261130pc6';
import { World } from './physics.js?v=20261130pc6';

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
  }

  defaultState() {
    return {
      v: 4,
      money: 0, total: 0, best: '—', batches: 0, prestige: 0,
      stageMax: 1, current: 1,
      tool: 'wood', tools: ['wood'],
      up: { batch: 0, pulse: 0, gold: 0, reach: 0, seal: 0 },
      devices: [],
      auto: false, muted: false, lang: 'kr',
      started: false,
      settings: Object.assign({}, SETTINGS_DEFAULT),
      ach: {},
      meta: { playMs: 0, sortedTotal: 0, goldTotal: 0, perfects: 0, zenMs: 0, stages: {} }
    };
  }

  // -------------------------------------------------------------- lifecycle
  mergeState(s) {
    const d = this.defaultState();
    const out = Object.assign(d, s || {});
    out.v = 4;
    out.up = Object.assign({ batch: 0, pulse: 0, gold: 0, reach: 0, seal: 0 }, (s && s.up) || {});
    out.settings = Object.assign({}, SETTINGS_DEFAULT, (s && s.settings) || {});
    out.meta = Object.assign(
      { playMs: 0, sortedTotal: 0, goldTotal: 0, perfects: 0, zenMs: 0, stages: {} },
      (s && s.meta) || {}
    );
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

  layoutDevices() {
    const rect = this.tableRect;
    if (!rect) return;
    const k = clamp(Math.min(rect.w, rect.h) / 900, 0.7, 1.3);
    for (const d of this.state.devices) {
      const def = DEVICES[d.type];
      if (!def) continue;
      d.w = def.w * k;
      d.h = def.h * k;
      d.gapW = 26 * clamp(k, 0.75, 1.25);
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
    tool.baseGap = def.gap * clamp(k, 0.8, 1.18);
    tool.push = def.push;
    tool.grab = def.grab;
    tool.blade = def.blade;
    tool.attract = def.attract || 0;
    tool.targetGap = tool.baseGap;
    tool.gap = tool.baseGap;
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
    this.ui.toast(t(this.lang, 'toolLocked', { name: def.name[this.lang] }));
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
    const spec = this.batchSpec();
    const goldBase = GOLD_VARIANT.chance * UPGRADES.find((u) => u.id === 'gold').values[this.state.up.gold || 0];
    const pa = this.pourArea();
    const n = this.world.pourBatch(spec, {
      goldChance: goldBase, goldMult: 1,
      cx: (pa.cx - this.tableRect.x) / this.tableRect.w,
      cy: (pa.cy - this.tableRect.y) / this.tableRect.h,
      rx: pa.rx, ry: pa.ry
    });
    this.batch = { total: n, poured: n };
    this.sinceCash = 0;
    this.autoTimer = 0;
    if (!first) this.audio.pour();
    this.renderer.addSparkle(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.42, 14, 'rgba(255,240,210,');
    this.ui.syncAll();
  }

  remaining() {
    const st = this.world.stats;
    return Math.max(0, this.batch.total - st.sorted);
  }

  // ---------------------------------------------------------------- cash in
  gradeInfo() {
    const st = this.world.stats;
    const tot = st.ok + st.bad;
    const purity = tot ? st.ok / tot : 0;
    const g = gradeFor(purity, this.state.up.seal > 0);
    return { purity: purity, grade: g, ok: st.ok, bad: st.bad, total: tot };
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
    const bonus = complete >= 0.85 ? 0.25 : complete >= 0.6 ? 0.1 : 0;
    let value = 0, goldN = 0;
    for (const z of collected.perZone) { value += z.value; goldN += z.gold || 0; }
    const goldMult = 1 + this.state.prestige * PRESTIGE.bonusPerToken;
    const total = value * gi.grade.mult * (1 + bonus) * goldMult;
    this.state.money += total;
    this.state.total += total;
    this.state.batches += 1;
    this.state.best = compareGrade(this.state.best, gi.grade.key);
    this.bonus = bonus;

    // records & per-stage collection stats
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
    this.renderer.addText(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.5,
      '+' + '₩ ' + fmt(total), '#ffe9b0', 28);
    const label = gi.grade.key + (bonus ? '  +' + Math.round(bonus * 100) + '%' : '');
    this.renderer.addText(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.36, label, gi.grade.color, 38);
    this.renderer.addSparkle(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.45, 24, 'rgba(255,232,180,');
    this.audio.cash(gi.grade.key);
    if (bonus && gi.grade.mult >= 2.25) this.ui.toast(t(this.lang, 'perfect') + (auto ? ' · AUTO' : ''));
    else this.ui.toast(t(this.lang, 'cashToast', { grade: gi.grade.key, n: fmt(done) }) + (bonus ? ' · +' + Math.round(bonus * 100) + '%' : ''));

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
    if (id > this.state.stageMax) { this.audio.deny(); return; }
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
    if (id === 'reach') this.applyTool();
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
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

  prestigeReady() { return this.state.total >= PRESTIGE.baseReq; }

  doPrestige() {
    if (!this.prestigeReady()) return;
    this.state.prestige += 1;
    const keepStage = this.state.stageMax;
    this.state.money = 0;
    this.state.up = { batch: 0, pulse: 0, gold: 0, reach: 0, seal: 0 };
    this.state.tools = ['wood'];
    this.state.tool = 'wood';
    this.state.devices = [];
    this.state.stageMax = keepStage;
    this.beginStage(this.state.current, true);
    this.pourBatch(false);
    this.ui.closeModal();
    this.ui.toast(t(this.lang, 'prestigeDo') + ' · ×' + this.state.prestige);
    this.save();
    this.ui.syncAll();
    this.checkAchievements();
  }

  // ---------------------------------------------------------------- preview
  previewCash() {
    let v = 0, n = 0;
    for (const p of this.world.grains) {
      if (p.leaving || p.zone < 0) continue;
      const z = this.world.zones[p.zone];
      if (!z || z.mats.indexOf(p.matId) < 0) continue;
      v += p.mat.value * (p.gold ? 6 : 1) * (p.cracks ? 0.5 : 1);
      n++;
    }
    const gi = this.gradeInfo();
    const mult = gi.grade.mult * (1 + this.state.prestige * PRESTIGE.bonusPerToken);
    return { amount: v * mult, n: n, purity: gi.purity, grade: gi.grade };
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
      prestige: this.state.prestige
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
    this.world.step(dt, tool);

    // play time & zen timer
    this.state.meta.playMs = (this.state.meta.playMs || 0) + dt * 1000;
    if (this.zen) {
      this.state.meta.zenMs = (this.state.meta.zenMs || 0) + dt * 1000;
      this.zenClock += dt;
    }

    // audio feedback
    if (this.world.contactNoise > 0.05) this.audio.rustle(this.world.contactNoise);
    if (speed > 220) this.audio.scrape(speed);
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
  const order = GRADES.map((g) => g.key);
  const ia = order.indexOf(a), ib = order.indexOf(b);
  if (ia < 0) return b;
  if (ib < 0) return a;
  return ia <= ib ? a : b;
}
