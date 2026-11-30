// 쓱싹 분류대 — game state, economy, batch loop and stage flow.

import {
  MATERIALS, STAGES, TOOLS, DEVICES, UPGRADES, GRADES, PRESTIGE,
  GOLD_VARIANT, gradeFor, t, fmt
} from './config.js?v=20261130ti';
import { World } from './physics.js?v=20261130ti';

const SAVE_KEY = 'sssort.tabletop.v3';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const DEVICE_DEFAULTS = {
  blower: { nx: 0.055, ny: 0.5, angle: 0 },
  vibrator: { nx: 0.5, ny: 0.63, angle: 0 },
  magnet: { nx: 0.655, ny: 0.5, angle: Math.PI / 2 },
  robot: { nx: 0.42, ny: 0.72, angle: 0 }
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
    this.tool = {
      x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0,
      gap: 17, targetGap: 17, spread: 0, active: false,
      pinching: false, wide: false, len: 168, thick: 2.9, push: 1, grab: 15,
      blade: 0, attract: 0, dir: { x: 0.46, y: 0.888 }, spreadT: 0
    };
    this.tap = { t: 0, max: 0.24, moved: false, x: 0, y: 0 };
    this.cashFx = null;
    this.stageFlash = 0;
    this.bonus = 0;
    this.msgTimer = 0;
  }

  defaultState() {
    return {
      v: 3,
      money: 0, total: 0, best: '—', batches: 0, prestige: 0,
      stageMax: 1, current: 1,
      tool: 'wood', tools: ['wood'],
      up: { batch: 0, pulse: 0, gold: 0, reach: 0, seal: 0 },
      devices: [],
      auto: false, muted: false, lang: 'kr',
      started: false
    };
  }

  // -------------------------------------------------------------- lifecycle
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || s.v !== 3) return false;
      this.state = Object.assign(this.defaultState(), s);
      this.state.up = Object.assign({ batch: 0, pulse: 0, gold: 0, reach: 0, seal: 0 }, s.up || {});
      this.lang = this.state.lang || 'kr';
      return true;
    } catch (e) { return false; }
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch (e) { /* private mode */ }
  }

  reset() {
    const muted = this.state.muted, lang = this.state.lang;
    this.state = this.defaultState();
    this.state.muted = muted; this.state.lang = lang; this.state.started = true;
    this.world.clear();
    this.save();
    this.beginStage(1, true);
    this.pourBatch(false);
  }

  get stage() { return STAGES[clamp(this.state.current, 1, STAGES.length) - 1]; }

  start() {
    const loaded = this.load();
    this.state.started = true;
    if (this.state.muted) this.audio.setMuted(true);
    this.beginStage(this.state.current, true);
    if (!this.batch || !this.batch.total) this.pourBatch(true);
    return loaded;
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
  layout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mx = Math.max(8, Math.min(vw * 0.022, 26));
    const my = Math.max(8, Math.min(vh * 0.022, 26));
    const rect = { x: mx, y: my, w: vw - mx * 2, h: vh - my * 2, r: Math.min(34, Math.min(vw, vh) * 0.04) };
    const scale = clamp(Math.min(rect.w, rect.h) / 620, 0.62, 1.55);
    this.tableRect = rect;
    this.renderer.setTable(rect, scale, this.stage.theme);
    this.world.setBounds(rect, scale);
    this.world.setZones(this.buildZones(rect));
    // keep the tool inside the table
    if (!this.tool.active) {
      this.tool.x = rect.x + rect.w * 0.5;
      this.tool.y = rect.y + rect.h * 0.62;
    }
    this.layoutDevices();
  }

  buildZones(rect) {
    const spec = this.stage.zones;
    const w = rect.w, h = rect.h;
    const R = (fx, fy, fw, fh) => ({
      x: rect.x + w * fx, y: rect.y + h * fy, w: w * fw, h: h * fh
    });
    const map = {
      left: R(0.042, 0.15, 0.225, 0.66),
      right: R(0.733, 0.15, 0.225, 0.66),
      rt: R(0.733, 0.115, 0.225, 0.32),
      rb: R(0.733, 0.565, 0.225, 0.32),
      tl: R(0.05, 0.07, 0.205, 0.245),
      tr: R(0.745, 0.07, 0.205, 0.245),
      bl: R(0.05, 0.655, 0.205, 0.245),
      br: R(0.745, 0.655, 0.205, 0.245)
    };
    // stage 4: the left gravel bay is taller since the right side is split twice
    if (this.stage.id === 4) map.left = R(0.042, 0.115, 0.225, 0.75);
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
    for (const d of this.state.devices) {
      const def = DEVICES[d.type];
      if (!def) continue;
      d.w = def.w * clamp(Math.min(rect.w, rect.h) / 900, 0.65, 1.3);
      d.h = def.h * clamp(Math.min(rect.w, rect.h) / 900, 0.65, 1.3);
      d.gapW = 26 * clamp(Math.min(rect.w, rect.h) / 900, 0.7, 1.3);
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
      if (Math.hypot(g.x - x, g.y - y) < 18) return d;
    }
    return null;
  }

  // ------------------------------------------------------------------- tool
  applyTool() {
    const def = TOOLS.find((x) => x.id === this.state.tool) || TOOLS[0];
    const reach = UPGRADES.find((u) => u.id === 'reach').values[this.state.up.reach || 0] || 1;
    const tool = this.tool;
    tool.len = def.len * clamp(Math.min(this.tableRect.w, this.tableRect.h) / 760, 0.8, 1.5) * reach;
    tool.thick = def.thick * clamp(Math.min(this.tableRect.w, this.tableRect.h) / 900, 0.8, 1.2);
    tool.baseGap = def.gap * clamp(Math.min(this.tableRect.w, this.tableRect.h) / 900, 0.75, 1.2);
    tool.push = def.push;
    tool.grab = def.grab;
    tool.blade = def.blade;
    tool.attract = def.attract || 0;
    tool.targetGap = tool.baseGap;
    tool.gap = tool.baseGap;
  }

  setTool(id) {
    if (this.state.tools.indexOf(id) < 0) return;
    this.state.tool = id;
    this.applyTool();
    this.save();
    this.ui.syncAll();
    this.audio.buy();
  }

  // ------------------------------------------------------------------ batch
  batchSpec() {
    const st = this.stage;
    const mult = UPGRADES.find((u) => u.id === 'batch').values[this.state.up.batch || 0];
    const area = this.tableRect.w * this.tableRect.h;
    const density = clamp(area / 900000, 0.62, 1.0) * st.cap;
    const maxTotal = window.innerWidth < 700 ? 660 : 1050;
    let spec = st.batch.map((it) => [it[0], it[1]]);
    let total = spec.reduce((a, b) => a + b[1], 0);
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
    const rx = clamp(Math.min(cx - left, right - cx) * 0.9, r.w * 0.12, r.w * 0.235);
    const ry = clamp(Math.min(cy - top, bot - cy) * 0.92, r.h * 0.12, r.h * 0.255);
    const py = clamp(cy - r.h * 0.02, top + ry, bot - ry);
    return { cx: cx, cy: py, rx: rx, ry: ry };
  }

  pourBatch(first) {
    const spec = this.batchSpec();
    const goldBase = GOLD_VARIANT.chance * UPGRADES.find((u) => u.id === 'gold').values[this.state.up.gold || 0];
    const pa = this.pourArea();
    const n = this.world.pourBatch(spec, { goldChance: goldBase, goldMult: 1, cx: (pa.cx - this.tableRect.x) / this.tableRect.w, cy: (pa.cy - this.tableRect.y) / this.tableRect.h, rx: pa.rx, ry: pa.ry });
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
    this.world.recount();
    const st = this.world.stats;
    if (st.ok + st.bad <= 0) {
      this.audio.deny();
      this.ui.toast(this.lang === 'kr' ? '아직 분류한 알갱이가 없습니다' : 'Nothing sorted yet');
      return;
    }
    const gi = this.gradeInfo();
    const collected = this.world.collectZones();
    // free capacity: boost batch upgrade keeps the same, but completion bonus rewards finishing
    const done = st.ok + st.bad;
    const complete = this.batch.total ? done / this.batch.total : 0;
    const bonus = complete >= 0.85 ? 0.25 : complete >= 0.6 ? 0.1 : 0;
    let value = 0;
    for (const z of collected.perZone) value += z.value;
    const goldMult = 1 + this.state.prestige * PRESTIGE.bonusPerToken;
    const total = value * gi.grade.mult * (1 + bonus) * goldMult;
    this.state.money += total;
    this.state.total += total;
    this.state.batches += 1;
    this.state.best = compareGrade(this.state.best, gi.grade.key);
    this.bonus = bonus;

    // visual: money float + grade stamp above the table
    this.renderer.addText(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.5,
      '+' + '₩ ' + fmt(total), '#ffe9b0', 26);
    const label = gi.grade.key + (bonus ? '  +' + Math.round(bonus * 100) + '%' : '');
    this.renderer.addText(this.tableRect.x + this.tableRect.w * 0.5, this.tableRect.y + this.tableRect.h * 0.36, label, gi.grade.color, 34);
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
    }
  }

 toStage(id) {
    if (id > this.state.stageMax) { this.audio.deny(); return; }
    if (id === this.state.current) return;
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
    const p = UPGRADES.find((u) => u.id === 'pulse').values[this.state.up.pulse || 0];
    const R = this.tableRect.w * 0.15 * p;
    const power = 230 * p;
    this.world.pulse(x, y, R, power);
    this.audio.tapWave();
    this.renderer.addSparkle(x, y, 6, 'rgba(255,244,214,');
  }

  // ------------------------------------------------------------------- step
  update(dt) {
    const tool = this.tool;
    if (!this.state.started) {
      // title screen: keep painting the table, but nothing moves
      this.renderer.frame(this.world, this.state, tool, dt);
      return;
    }
    tool.active = true;
    // smooth the spread
    if (tool.wide) tool.targetGap = tool.baseGap * 2.7;
    else if (tool.pinching) tool.targetGap = Math.max(2.4, tool.baseGap * 0.12);
    else tool.targetGap = tool.baseGap * (1 + tool.spread * 0.5);
    const k = Math.min(1, dt * 16);
    tool.gap += (tool.targetGap - tool.gap) * k;
    tool.spreadT = (tool.gap / tool.baseGap) - 1;

    const speed = Math.hypot(tool.vx, tool.vy);
    this.world.step(dt, tool);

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
