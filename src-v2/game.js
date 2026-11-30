// 쓱싹 분류공장 — game state, economy, devices, loop

import { World } from './physics.js?v=20261130f';
import {
  MATERIALS, STAGES, TOOLS, DEVICES, UPGRADES, PRESTIGE, GOLD_VARIANT,
  gradeFor, fmtMoney, t
} from './config.js?v=20261130f';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const SAVE_KEY = 'calmsort.save.v2';

function rnd(a, b) { return a + Math.random() * (b - a); }
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}

const BIN_LAYOUTS = {
  2: [[0, 0.34], [0.66, 1]],
  3: [[0, 0.27], [0.375, 0.625], [0.73, 1]],
  4: [[0, 0.205], [0.285, 0.45], [0.55, 0.715], [0.795, 1]]
};

export class Game {
  constructor(audio) {
    this.audio = audio;
    this.world = new World();
    this.state = this.loadState();
    this.lang = this.state.settings.lang || 'kr';
    this.stage = STAGES[clamp(this.state.stage - 1, 0, STAGES.length - 1)];
    this.time = 0;
    this.shake = 0;
    this.fx = [];
    this.bins = [];
    this.devices = [];
    this.tool = null;
    this.hopper = null;
    this.running = false;
    this.started = false;
    this.layoutData = null;
    this.pointer = { x: 0, y: 0, down: false, lastX: 0, lastY: 0, downX: 0, downY: 0, downT: 0, button: 0 };
    this.dragging = null;
    this.autoSaveT = 0;
    this.lastCash = 0;
    this.waveCd = 0;
    this.hintT = 0;
    this.onEvent = null;
    this.buildDevices();
    this.buildTool();
    this.layoutData = null;
  }

  // ---------------------------------------------------------------- state
  freshState() {
    return {
      v: 2,
      money: 0,
      stage: 1,
      maxStage: 1,
      tool: 'wood',
      tools: { wood: true },
      devices: {
        blower: { level: 0, on: true, dir: 1, xf: 0.26 },
        sieve: { level: 0, on: true, dir: -1, xf: 0.66 },
        magnet: { level: 0, on: true, dir: 1, xf: 0.7 },
        ramp: { level: 0, on: true, dir: 1, xf: 0.5 }
      },
      upgrades: { trayCap: 0, batch: 0, wave: 0, gold: 0, seal: 0 },
      settings: { muted: false, lang: 'kr', autoPour: true, autoCash: false },
      stats: { best: '-', earned: 0, cashes: 0, stage5: 0, sorted: 0 },
      prestige: 0,
      batches: 0
    };
  }

  loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return this.freshState();
      const s = JSON.parse(raw);
      const base = this.freshState();
      return {
        ...base, ...s,
        devices: { ...base.devices, ...(s.devices || {}) },
        upgrades: { ...base.upgrades, ...(s.upgrades || {}) },
        settings: { ...base.settings, ...(s.settings || {}) },
        stats: { ...base.stats, ...(s.stats || {}) },
        tools: { ...base.tools, ...(s.tools || {}) }
      };
    } catch (e) { return this.freshState(); }
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch (e) { /* private mode */ }
  }

  hasSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      return s && (s.stats?.cashes > 0 || s.money > 0 || s.maxStage > 1);
    } catch (e) { return false; }
  }

  reset() {
    this.state = this.freshState();
    this.lang = this.state.settings.lang;
    this.stage = STAGES[0];
    this.buildDevices();
    this.buildTool();
    this.setStage(1, true);
    this.save();
  }

  get hasSeal() { return this.state.upgrades.seal > 0; }

  tr(key, vars) { return t(this.lang, key, vars); }

  // ---------------------------------------------------------------- layout
  layout(w, h, ui) {
    const top = ui.top;
    const bottom = h - ui.bottom;
    const panelW = ui.panelW;
    const margin = w > 760 ? Math.min(90, Math.max(26, w * 0.035)) : 8;
    let fx0 = margin;
    let fx1 = Math.max(margin + 240, w - margin - panelW);
    const avail = fx1 - fx0;
    const maxW = 1320;
    if (avail > maxW) { const pad = (avail - maxW) / 2; fx0 += pad; fx1 = fx0 + maxW; }
    const field = { x0: fx0, x1: fx1, y0: top + 4, y1: bottom - 6 };
    const fieldW = field.x1 - field.x0;
    const fieldH = field.y1 - field.y0;
    const binBand = clamp(fieldH * 0.245, 86, 158);
    const floorY = field.y1 - binBand;
    const tableBackY = field.y0 + Math.max(88, (floorY - field.y0) * 0.34);
    const scale = clamp(Math.min(fieldW / 1120, fieldH / 700), 0.8, 1.3);
    this.scale = scale;
    const L = {
      w, h, top, bottom, panelW, field, floorY, binBand, fieldW, fieldH, tableBackY, scale,
      prevField: this.layoutData ? this.layoutData.field : null,
      prevFloor: this.layoutData ? this.layoutData.floorY : null
    };
    this.layoutData = L;
    this.rebuildStageGeometry(true);
  }

  rebuildStageGeometry(rescale) {
    if (!this.toolDef) this.buildTool();
    const L = this.layoutData;
    if (!L) return;
    const stage = this.stage;
    const field = L.field;
    const n = stage.trays.length;
    const slots = BIN_LAYOUTS[n] || BIN_LAYOUTS[2];
    const fw = field.x1 - field.x0;
    const old = this.bins;
    const bins = [];
    const capLv = this.state.upgrades.trayCap;
    const capMult = UPGRADES[0].values[capLv] || 1;

    for (let i = 0; i < n; i++) {
      const [a, b] = slots[i];
      const x0 = field.x0 + fw * a;
      const plateH = clamp(L.binBand * 0.24, 24, 34);
      const y1 = field.y1 - 2;
      const bx1 = field.x0 + fw * b;
      const matR = (MATERIALS[stage.trays[i].mat].r) * (L.scale || 1);
      const cavity = clamp(L.binBand * 0.24, 24, 34);
      const area = (bx1 - x0) * ((field.y1 - 2) - cavity - L.floorY);
      const capBase = (area * 0.8) / (Math.PI * matR * matR);
      const cap = Math.round(clamp(capBase * capMult, 18, 240));
      bins.push({
        i,
        x0, x1: bx1,
        y0: L.floorY,
        y1,
        plateH,
        floor: y1 - plateH,
        mat: stage.trays[i].mat,
        def: stage.trays[i],
        cap,
        count: 0, correct: 0, wrong: 0, purity: 0,
        flash: 0, full: false, cashPulse: 0
      });
    }
    this.bins = bins;

    // world bounds + containers + floors
    const keepParticles = rescale && this.world.particles.length ? this.world.particles.slice() : null;
    this.world.setBounds(0, 4, L.w, L.field.y1 + 60);
    this.world.clear();
    if (keepParticles) this.world.particles = keepParticles;
    this.world.containers.length = 0;
    this.rampSeg = null;
    if (this.tool) {
      const def = this.toolDef;
      this.world.capsules = [
        { x1: 0, y1: 0, x2: 0, y2: 0, r: def.thick, vx: 0, vy: 0, active: false, power: def.push },
        { x1: 0, y1: 0, x2: 0, y2: 0, r: def.thick, vx: 0, vy: 0, active: false, power: def.push }
      ];
    }
    for (const b of bins) {
      this.world.containers.push({ x0: b.x0 + 1, y0: b.y0 + 2, x1: b.x1 - 1, y1: b.floor });
    }
    // each tray is physically sealed: side walls + bottom + a lid that closes when full
    for (const b of bins) {
      this.world.addSegment(b.x0 + 2, b.y0, b.x1 - 2, b.y0, 2.5, { rest: 0.15, fric: 0.3 });
      b.lidSeg = this.world.segments[this.world.segments.length - 1];
      b.lidSeg.disabled = true;
      b.lidSeg.isLid = true;
      this.world.addSegment(b.x0 + 1, b.y0 - 1, b.x0 + 1, b.floor + 2, 1.5, { rest: 0.05, fric: 0.4 });
      this.world.addSegment(b.x1 - 1, b.y0 - 1, b.x1 - 1, b.floor + 2, 1.5, { rest: 0.05, fric: 0.4 });
      this.world.addSegment(b.x0, b.floor, b.x1, b.floor, 1.5, { rest: 0.05, fric: 0.75 });
    }
    // floor: complement of the bin mouths
    let cursor = field.x0;
    for (let i = 0; i < bins.length; i++) {
      const b = bins[i];
      if (b.x0 > cursor + 1) {
        // overlap into the tray mouths so grains cannot slip around an exposed segment end
        this.world.addSegment(cursor - 12, L.floorY, b.x0 + 12, L.floorY, 4, { rest: 0.06, fric: 0.7 });
      }
      cursor = Math.max(cursor, b.x1);
    }
    if (cursor < field.x1 - 1) this.world.addSegment(cursor - 12, L.floorY, field.x1, L.floorY, 4, { rest: 0.06, fric: 0.7 });
    // table side walls (invisible)
    this.world.addSegment(field.x0 - 2, field.y0 - 40, field.x0 - 2, L.floorY, 0, { rest: 0.2, fric: 0.2 });
    this.world.addSegment(field.x1 + 2, field.y0 - 40, field.x1 + 2, L.floorY, 0, { rest: 0.2, fric: 0.2 });
    // ramp plank lives in the world as a static surface
    this.rampSegments = [];

    // hopper position: widest floor gap
    let bestGap = 0, bestX = field.x0 + fw * 0.5;
    let c = field.x0;
    for (const b of bins) {
      if (b.x0 - c > bestGap) { bestGap = b.x0 - c; bestX = c + (b.x0 - c) / 2; }
      c = Math.max(c, b.x1);
    }
    if (field.x1 - c > bestGap) { bestGap = field.x1 - c; bestX = c + (field.x1 - c) / 2; }
    this.pourX = bestX;

    // rescale live particles when the window changes size
    if (rescale && old.length && old.length === bins.length) {
      const map = this.world.particles;
      for (const p of map) {
        const ob = old.find(o => p.x >= o.x0 - 2 && p.x <= o.x1 + 2 && p.y > o.y0 - 2);
        if (ob) {
          const nb = bins[ob.i];
          const tr = (p.x - ob.x0) / Math.max(1, ob.x1 - ob.x0);
          p.x = nb.x0 + tr * (nb.x1 - nb.x0);
          p.y = nb.floor - p.r - 1;
        }
      }
    }

    // hopper object
    if (!this.hopper) this.hopper = {};
    Object.assign(this.hopper, {
      x: this.pourX,
      mouthY: L.tableBackY - 16,
      remaining: this.hopper.remaining || 0,
      total: this.hopper.total || 0
    });
    this.placeDevices();
    this.classifyBins();
  }

  setStage(id, silent) {
    this.stage = STAGES[clamp(id - 1, 0, STAGES.length - 1)];
    this.state.stage = id;
    this.world.clear();
    this.hopper = { x: 0, mouthY: 0, remaining: 0, total: 0 };
    this.rebuildStageGeometry(false);
    this.startBatch();
    if (!silent) this.save();
  }

  // ---------------------------------------------------------------- devices
  buildDevices() {
    this.devices = [];
    for (const id in DEVICES) {
      const def = DEVICES[id];
      const st = this.state.devices[id] || { level: 0, on: true, dir: 1, xf: 0.5 };
      this.devices.push({
        id, def,
        level: st.level || 0,
        owned: (st.level || 0) > 0,
        on: st.on !== false,
        dir: st.dir || 1,
        xf: st.xf ?? 0.5,
        x: 0, y: 0,
        width: 220, railLen: 200, length: 260, angle: -0.22,
        phase: 0,
        pulse: 0
      });
    }
  }

  placeDevices() {
    const L = this.layoutData;
    if (!L) return;
    const f = L.field;
    const fw = f.x1 - f.x0;
    for (const d of this.devices) {
      const lvl = Math.max(0, d.level);
      const S = this.scale || 1;
      if (d.id === 'blower') {
        d.x = f.x0 + fw * clamp(d.xf, 0.06, 0.94);
        d.y = L.floorY - 22 * S;
      } else if (d.id === 'sieve') {
        d.width = (210 + lvl * 26) * S;
        d.x = f.x0 + fw * clamp(d.xf, 0.12, 0.88);
        d.y = L.floorY - 200 * S + lvl * 2;
      } else if (d.id === 'magnet') {
        d.railLen = (170 + lvl * 22) * S;
        d.x = f.x0 + fw * clamp(d.xf, 0.12, 0.88);
        d.y = L.floorY - 138 * S;
        d.x = clamp(d.x, f.x0 + 40, f.x1 - 40);
      } else if (d.id === 'ramp') {
        d.length = (250 + lvl * 30) * S;
        d.x = f.x0 + fw * clamp(d.xf, 0.15, 0.85);
        d.y = L.floorY - 120 * S;
        d.angle = -0.20;
      }
    }
  }

  deviceActive(id) {
    const d = this.devices.find(x => x.id === id);
    return d && d.level > 0 && d.on;
  }

  // ---------------------------------------------------------------- tool
  buildTool() {
    const def = TOOLS.find(t => t.id === this.state.tool) || TOOLS[0];
    this.toolDef = def;
    this.tool = {
      id: def.id, x: -400, y: -400, px: -400, py: -400, vx: 0, vy: 0,
      angle: -1.06, baseAngle: -1.06, len: def.len, gap: def.gap, thick: def.thick,
      pinch: false, held: null, active: false, visible: false, grab: null,
      heldSince: 0, toggle: false, reach: def.reach
    };
    const t = this.tool;
    this.world.capsules = [
      { x1: 0, y1: 0, x2: 0, y2: 0, r: def.thick, vx: 0, vy: 0, active: false, power: def.push },
      { x1: 0, y1: 0, x2: 0, y2: 0, r: def.thick, vx: 0, vy: 0, active: false, power: def.push }
    ];
  }

  setTool(id) {
    if (!this.state.tools[id]) return false;
    this.state.tool = id;
    const grab = this.tool && this.tool.grab;
    this.buildTool();
    if (grab) grab.held = false;
    this.save();
    return true;
  }

  buyTool(id) {
    const def = TOOLS.find(t => t.id === id);
    if (!def || this.state.tools[id]) return false;
    if (this.state.money < def.cost) { this.audio.deny(); return false; }
    this.state.money -= def.cost;
    this.state.tools[id] = true;
    this.setTool(id);
    this.audio.buy();
    this.event('bought', { name: def.name[this.lang] });
    this.save();
    return true;
  }

  // ---------------------------------------------------------------- batch
  startBatch() {
    const stage = this.stage;
    const mult = UPGRADES[1].values[this.state.upgrades.batch] || 1;
    const queue = [];
    for (const [mat, n] of stage.batch) {
      const k = Math.round(n * mult);
      for (let i = 0; i < k; i++) queue.push(mat);
    }
    shuffle(queue);
    this.hopper.queue = queue;
    this.hopper.remaining = queue.length;
    this.hopper.total = queue.length;
    this.hopper.acc = 0;
    this.hopper.dumping = 0;
    this.hopper.active = true;
    this.state.batches = (this.state.batches || 0) + 1;
    this.batchId = (this.batchId || 0) + 1;
    this.world.wakeAll = true;
  }

  pourRate() {
    return this.stage.pourRate * (1 + this.state.upgrades.batch * 0.08) * (this.hopper.dumping > 0 ? 5.5 : 1);
  }

  spawnParticle(mat, x, y) {
    if (this.world.particles.length >= this.world.cap - 4) return;
    const M = MATERIALS[mat];
    const goldChance = this.stage.goldChance * (UPGRADES[3].values[this.state.upgrades.gold] || 1);
    const gold = Math.random() < goldChance;
    const p = {
      mat, type: mat,
      x, y,
      vx: rnd(-26, 26), vy: rnd(40, 120),
      r: M.r * (this.scale || 1), m: M.mass * Math.pow(this.scale || 1, 1.6) * (gold ? 1.15 : 1),
      restitution: M.restitution, friction: M.friction, roll: M.roll,
      fragile: !!M.fragile, magnetic: !!M.magnetic,
      gold, glow: gold || M.gem ? 0.55 : 0,
      value: M.value * (gold ? GOLD_VARIANT.valueMult : 1),
      angle: Math.random() * TAU, spin: rnd(-4, 4),
      scale: gold ? 1.06 : 1
    };
    this.world.addParticle(p);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    dt = Math.min(dt, 0.05);
    this.shake = Math.max(0, this.shake - dt * 3.2);
    this.waveCd = Math.max(0, this.waveCd - dt);

    if (this.running) {
      this.updatePour(dt);
    }
    this.updateTool(dt);
    this.applyDevices(dt);
    this.world.step(dt);
    this.classifyBins();
    this.afterPhysics(dt);
    this.updateFX(dt);

    if (this.running && this.state.settings.autoCash) this.autoCash(dt);

    this.autoSaveT += dt;
    if (this.autoSaveT > 6 && this.running) { this.autoSaveT = 0; this.save(); }
  }

  updatePour(dt) {
    const hp = this.hopper;
    if (!hp || !hp.active) return;
    hp.dumping = Math.max(0, (hp.dumping || 0) - dt);
    if (hp.remaining <= 0) { hp.active = false; return; }
    hp.acc += this.pourRate() * dt;
    let guard = 0;
    while (hp.acc >= 1 && hp.remaining > 0 && guard++ < 40) {
      hp.acc -= 1;
      const mat = hp.queue[hp.queue.length - hp.remaining];
      hp.remaining--;
      const x = hp.x + rnd(-12, 12) * (this.scale || 1);
      this.spawnParticle(mat, x, hp.mouthY + rnd(0, 14));
    }
  }

  updateTool(dt) {
    const t = this.tool;
    const p = this.pointer;
    if (!t) return;
    const tx = p.x, ty = p.y;
    const k = Math.min(1, dt * 19);
    t.px = t.x; t.py = t.y;
    if (!t.visible) { t.x = tx; t.y = ty; t.px = tx; t.py = ty; t.visible = true; }
    t.x += (tx - t.x) * k;
    t.y += (ty - t.y) * k;
    t.vx = (t.x - t.px) / Math.max(dt, 0.0001);
    t.vy = (t.y - t.py) / Math.max(dt, 0.0001);
    const sp = Math.hypot(t.vx, t.vy);
    t.angle = t.baseAngle + clamp(t.vx * 0.00055, -0.3, 0.3);

    const pinchTarget = p.down || t.toggle ? 1 : 0;
    t.pinchAmt = (t.pinchAmt || 0) + (pinchTarget - (t.pinchAmt || 0)) * Math.min(1, dt * 18);
    t.pinch = t.pinchAmt > 0.5;

    // stick geometry
    const S = this.scale || 1;
    const gap = (t.pinch ? 3.2 : t.gap) * S;
    const cs = Math.cos(t.angle), sn = Math.sin(t.angle);
    const px = Math.cos(t.angle + Math.PI / 2), py = Math.sin(t.angle + Math.PI / 2);
    const tipX = t.x, tipY = t.y;
    const caps = this.world.capsules;
    const len = t.len * 0.94 * S;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      const ox = px * s * gap * 0.5, oy = py * s * gap * 0.5;
      const tipx = tipX + ox, tipy = tipY + oy;
      const gripX = tipx + cs * len, gripY = tipy + sn * len;
      const c = caps[i];
      c.x1 = tipx; c.y1 = tipy; c.x2 = gripX; c.y2 = gripY;
      c.r = t.thick * S;
      c.vx = t.vx; c.vy = t.vy;
      c.active = this.running || this.started;
      c.power = t.pinch ? (this.toolDef.push * 1.15) : this.toolDef.push * 0.85;
    }

    // held grain follows the pinch point
    if (t.grab) {
      const gp = t.grab;
      if (!gp.held || gp.bin >= 0 && false) { t.grab = null; }
      else {
        const gx = tipX, gy = tipY + 2;
        const nx = gx + (gp.x - gx) * Math.min(1, dt * 26);
        const ny = gy + (gp.y - gy) * Math.min(1, dt * 26);
        gp.vx = (nx - gp.x) / Math.max(dt, 0.0001);
        gp.vy = (ny - gp.y) / Math.max(dt, 0.0001);
        gp.x = nx; gp.y = ny;
        gp.angle += dt * 2.4;
        gp.sleep = false; gp.sleepT = 0;
        gp.bin = -1;
      }
    }

    // scrape sound
    if (sp > 260 && this.running) this.audio.scrape(sp);
  }

  grabAt(x, y) {
    let best = null, bd = 1e9;
    const ps = this.world.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const dx = p.x - x, dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = p; }
    }
    const maxR = ((this.toolDef.grabR || 13) + 4) * (this.scale || 1);
    if (best && bd < maxR * maxR) {
      best.held = true;
      best.sleep = false;
      best.bin = -1;
      // wake the neighbourhood so nothing floats when a grain is pulled out
      this.wakeAround(best.x, best.y, 42);
      return best;
    }
    return null;
  }

  wakeAround(x, y, r) {
    const r2 = r * r;
    for (const p of this.world.particles) {
      const dx = p.x - x, dy = p.y - y;
      if (dx * dx + dy * dy < r2) { p.sleep = false; p.sleepT = 0; }
    }
  }

  releaseGrab() {
    const t = this.tool;
    if (!t.grab) return;
    const p = t.grab;
    p.held = false;
    p.vx = t.vx * 0.55 + (p.x - t.x) * 2;
    p.vy = t.vy * 0.55 + (p.y - t.y) * 2;
    p.sleep = false;
    t.grab = null;
    this.audio.plink(2, 0.03);
  }

  shockwave() {
    if (this.waveCd > 0) return;
    const lvl = this.state.upgrades.wave;
    const radius = 118 * (this.scale || 1) * (UPGRADES[2].values[lvl] || 1) * (this.toolDef.wave || 1);
    const strength = 980 * (1 + lvl * 0.22) * (this.toolDef.wave || 1);
    this.waveCd = Math.max(0.55, 1.35 - lvl * 0.14);
    const x = this.tool.x, y = this.tool.y;
    const hit = this.world.applyRadialImpulse(x, y, radius, strength, {
      crackThreshold: 700,
      onCrack: (p) => {
        this.audio.crack();
        this.spark(p.x, p.y, 8, '#9fe8ff');
        this.float(p.x, p.y - 14, this.tr('diamondCrack'), '#ffb3a0', 11);
      }
    });
    this.fx.push({ type: 'ring', x, y, t: 0, life: 0.5, r0: 18, r1: radius });
    this.fx.push({ type: 'ring', x, y, t: 0, life: 0.34, r0: 8, r1: radius * 0.55 });
    this.audio.wave();
    this.shake = Math.min(1, this.shake + 0.5);
    this.spark(x, y, 6, '#ffe6b0');
  }

  spark(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = 40 + Math.random() * 140;
      this.fx.push({
        type: 'spark', x, y, t: 0, life: 0.3 + Math.random() * 0.3,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        s: 2 + Math.random() * 5
      });
    }
  }

  float(x, y, text, color, size, rise) {
    this.fx.push({ type: 'float', x, y, t: 0, life: 1.5, text, color, size: size || 14, rise: rise || 46 });
  }

  // ---------------------------------------------------------------- devices
  applyDevices(dt) {
    const L = this.layoutData;
    if (!L) return;
    const F = this.world.particles;
    for (const d of this.devices) {
      if (!d.owned || !d.on || d.level <= 0) continue;
      if (d.id === 'blower') this.applyBlower(d, dt);
      else if (d.id === 'sieve') this.applySieve(d, dt);
      else if (d.id === 'magnet') this.applyMagnet(d, dt);
      else if (d.id === 'ramp') this.applyRamp(d, dt);
    }
  }

  applyBlower(d, dt) {
    const x0 = d.dir > 0 ? d.x + 20 : d.x - 260;
    const x1 = x0 + 240;
    const y0 = d.y - 76, y1 = d.y + 8;
    const power = 900 + d.level * 340;
    const ps = this.world.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const falloff = 1 - Math.abs(p.y - (y0 + (y1 - y0) * 0.5)) / ((y1 - y0) * 0.5);
      const light = 1 / Math.pow(Math.max(0.22, p.m), 0.72);
      p.vx += d.dir * power * light * Math.max(0.15, falloff) * dt;
      p.vy -= 40 * light * dt;
      p.sleep = false; p.sleepT = 0;
      if (Math.abs(p.vx) > 1500) p.vx = 1500 * Math.sign(p.vx);
    }
    d.phase += dt * (d.dir > 0 ? 1 : -1);
  }

  applySieve(d, dt) {
    const gap = 5.2 + d.level * 0.85;
    const half = d.width / 2;
    const y = d.y + Math.sin(this.time * 34) * 2.6;
    const ps = this.world.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (Math.abs(p.y - y) > p.r + 9) continue;
      if (p.x < d.x - half || p.x > d.x + half) continue;
      if (p.held) continue;
      if (p.r <= gap) {
        // falls through, nudged toward the lower chute
        if (p.vy > -140) {
          p.vy += 1100 * dt;
          p.vx += d.dir * 26 * dt;
          p.sleep = false; p.sleepT = 0;
        }
      } else {
        // rides the mesh: push up and convey sideways
        p.sleep = false; p.sleepT = 0;
        if (p.y > y - p.r) {
          p.y = y - p.r;
          if (p.vy > 0) p.vy *= -0.15;
          if (Math.abs(p.vy) < 40) p.vy = 0;
        }
        p.vx += d.dir * (150 + d.level * 40) * dt;
        if (Math.abs(p.vx) > 620) p.vx = 620 * Math.sign(p.vx);
      }
    }
    // particles that end up off the mesh edge drop naturally
  }

  applyMagnet(d, dt) {
    const R = 130 + d.level * 26;
    const strength = 900 + d.level * 320;
    const y = d.y;
    const ps = this.world.particles;
    const railEnd = d.x + d.dir * d.railLen;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p.magnetic) continue;
      const dx = p.x - d.x, dy = p.y - y;
      if (Math.abs(dx) > R + 60 || Math.abs(dy) > R * 0.8) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > R) continue;
      const fall = 1 - dist / R;
      p.sleep = false; p.sleepT = 0;
      // pull toward the rail line and along it
      p.vy += (y - p.y) * 9 * dt * (0.4 + fall);
      p.vx += d.dir * strength * dt * (0.35 + fall);
      p.vx += (d.x - p.x) * 1.5 * dt * fall;
      if (Math.abs(p.vx) > 1100) p.vx = 1100 * Math.sign(p.vx);
      if (Math.abs(p.vy) > 900) p.vy = 900 * Math.sign(p.vy);
      if (Math.abs(p.x - railEnd) < 24 && Math.abs(p.y - y) < 26) {
        // released at the end of the rail
        p.vy += 260 * dt;
      }
    }
    d.pulse = Math.max(0, d.pulse - dt * 2);
  }

  applyRampForce(d, dt) {
    // per-type rolling friction while touching the plank
    const L = this.layoutData;
    if (!L) return;
    const ang = d.angle;
    const cx = Math.cos(ang), cy = Math.sin(ang);
    const hx = cx * d.length / 2, hy = cy * d.length / 2;
    const ax = d.x - hx, ay = d.y - hy, bx = d.x + hx, by = d.y + hy;
    const ps = this.world.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const minx = Math.min(ax, bx) - 14, maxx = Math.max(ax, bx) + 14;
      const miny = Math.min(ay, by) - 14, maxy = Math.max(ay, by) + 14;
      if (p.x < minx || p.x > maxx || p.y < miny || p.y > maxy) continue;
      // distance to the plank line
      const ex = bx - ax, ey = by - ay;
      const t = clamp(((p.x - ax) * ex + (p.y - ay) * ey) / (ex * ex + ey * ey), 0, 1);
      const qx = ax + ex * t, qy = ay + ey * t;
      const dd = Math.hypot(p.x - qx, p.y - qy);
      if (dd > p.r + 8) continue;
      const mu = p.roll > 0.85 ? 0.05 : p.roll > 0.5 ? 0.16 : 0.62;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 4) {
        const dec = mu * 1750 * dt;
        const ns = Math.max(!isFinite(sp) ? 0 : 0, sp - dec);
        p.vx = (p.vx / sp) * ns;
        p.vy = (p.vy / sp) * ns;
      }
      if (p.roll < 0.3 && sp < 30) { p.vx *= 0.6; p.vy *= 0.6; }
    }
  }

  applyRamp(d, dt) {
    this.applyRampForce(d, dt);
    // rebuild the plank collider each frame (device can be dragged)
    const ang = d.angle;
    const cx = Math.cos(ang), cy = Math.sin(ang);
    const hx = cx * d.length / 2, hy = cy * d.length / 2;
    const seg = this.rampSeg;
    if (!seg) {
      this.world.addSegment(d.x - hx, d.y - hy, d.x + hx, d.y + hy, 5, { rest: 0.02, fric: 0.0 });
      this.rampSeg = this.world.segments[this.world.segments.length - 1];
      this.rampSeg.passive = true;
    } else {
      seg.x1 = d.x - hx; seg.y1 = d.y - hy; seg.x2 = d.x + hx; seg.y2 = d.y + hy;
    }
  }

  // ---------------------------------------------------------------- bins
  classifyBins(dt) {
    const L = this.layoutData;
    if (!L) return;
    const bins = this.bins;
    for (const b of bins) { b.count = 0; b.correct = 0; b.wrong = 0; b.valueCorrect = 0; b.valueWrong = 0; }
    const ps = this.world.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const mouthTop = L.floorY - 12;
      if (p.y <= mouthTop || p.y > L.field.y1) { p.bin = -1; continue; }
      let found = -1;
      for (let k = 0; k < bins.length; k++) {
        if (p.x >= bins[k].x0 && p.x <= bins[k].x1) { found = k; break; }
      }
      p.bin = found;
      if (found >= 0) {
        const b = bins[found];
        b.count++;
        if (p.mat === b.mat) { b.correct++; b.valueCorrect += p.value; }
        else { b.wrong++; b.valueWrong += p.value; }
      }
    }
    for (const b of bins) {
      b.purity = b.count ? b.correct / b.count : 1;
      const wasFull = b.full;
      b.full = b.count >= b.cap;
      if (b.lidSeg) b.lidSeg.disabled = !b.full;
      if (b.count && !wasFull && b.full) this.event('full', { name: b.def.label[this.lang] });
    }
  }

  afterPhysics(dt) {
    // audio: rolling rustle from collisions
    const imp = this.world.impact;
    if (imp > 6 && this.running) {
      this.audio.rustle(Math.min(1, imp / 900), imp);
    }
    // tray entry plinks
    const ps = this.world.particles;
    let plinked = 0;
    const L = this.layoutData;
    for (let i = 0; i < ps.length && plinked < 3; i++) {
      const p = ps[i];
      if (p.bin >= 0 && !p._inBin) {
        p._inBin = true;
        if (Math.abs(p.vy) > 90 && this.running) {
          this.audio.plink((p.x / 24) | 0, 0.028);
          const b = this.bins[p.bin];
          this.fx.push({
            type: 'plink', x: p.x, y: p.y, t: 0, life: 0.4,
            color: p.mat === b.mat ? 'rgba(240,210,150,ALPHA)' : 'rgba(210,120,100,ALPHA)'
          });
          plinked++;
        }
      } else if (p.bin < 0) p._inBin = false;
    }
    for (const b of this.bins) {
      if (b.lidSeg) b.lidSeg.disabled = !(b.count >= b.cap);
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 1.6);
      if (b.cashPulse > 0) b.cashPulse = Math.max(0, b.cashPulse - dt * 1.8);
    }
  }

  autoCash(dt) {
    for (const b of this.bins) {
      if (b.full && b.count > 0) {
        b.autoT = (b.autoT || 0) + dt;
        if (b.autoT > 0.65) { this.cashBin(b.i); b.autoT = 0; }
      } else b.autoT = 0;
    }
  }

  binPayout(b) {
    let sum = 0;
    // value of correct grains at full price, wrong ones at scrap value
    const ratio = b.count ? b.correct / b.count : 0;
    let correctValue = 0, wrongValue = 0;
    // approximate with averages to keep it O(1): track sums instead
    correctValue = b.valueCorrect || b.valueSumCorrect || 0;
    wrongValue = b.valueWrong || b.valueSumWrong || 0;
    const grade = gradeFor(b.purity, this.hasSeal);
    sum = (correctValue * grade.mult + wrongValue * 0.12);
    sum *= this.payoutMult();
    return { sum, grade };
  }

  payoutMult() {
    return 1 + (this.state.prestige || 0) * PRESTIGE.bonusPerToken;
  }

  cashBin(i) {
    const b = this.bins[i];
    if (!b || b.count === 0) return 0;
    // exact sums
    let cv = 0, wv = 0, n = 0;
    const keep = [];
    const ps = this.world.particles;
    for (let k = ps.length - 1; k >= 0; k--) {
      const p = ps[k];
      if (p.bin !== i) continue;
      if (p.mat === b.mat) cv += p.value; else wv += p.value;
      n++;
    }
    b.valueSumCorrect = cv; b.valueSumWrong = wv;
    const { sum, grade } = this.binPayout(b);
    this.state.money += sum;
    this.state.stats.earned += sum;
    this.state.stats.cashes++;
    if (this.stage.id === 5) this.state.stats.stage5 += sum;
    this.state.stats.sorted += b.correct;
    if (grade.key !== 'B' || this.state.stats.best === '-') {
      const order = ['-', 'B', 'A', 'S', 'SS', 'SSS'];
      if (order.indexOf(grade.key) > order.indexOf(this.state.stats.best)) this.state.stats.best = grade.key;
    }

    // remove the grains with a little burst
    for (let k = ps.length - 1; k >= 0; k--) {
      const p = ps[k];
      if (p.bin === i) {
        if (Math.random() < 0.35) this.spark(p.x, p.y, 1, '#ffe0a8');
        this.world.removeParticle(p);
      }
    }
    b.flash = 1;
    b.cashPulse = 1;
    b.count = 0; b.correct = 0; b.wrong = 0; b.purity = 1;
    this.audio.cash(grade.key);
    const cx = (b.x0 + b.x1) / 2;
    this.float(cx, b.y0 + 12, '+' + fmtMoney(sum).replace('₩ ', '₩'), grade.key === 'B' ? '#e8dcc2' : grade.color, 17);
    this.fx.push({ type: 'stamp', x: cx, y: b.y0 - 26, t: 0, life: 1.1, text: grade.key, color: grade.color, size: 34 });
    if (grade.key === 'SS' || grade.key === 'SSS') {
      this.spark(cx, b.y0 + 20, 26, '#ffe9b0');
      this.shake = Math.min(0.7, this.shake + 0.22);
    }
    this.lastCash = this.time;
    if (this.onCash) this.onCash(i, sum, grade);
    return sum;
  }

  cashAll() {
    let total = 0, any = false;
    for (const b of this.bins) {
      if (b.count > 0) { total += this.cashBin(b.i); any = true; }
    }
    if (any) {
      this.save();
      const allEmpty = this.bins.every(b => b.count === 0);
      if (allEmpty && this.hopper && this.hopper.remaining <= 0) {
        this.maybeNextBatch(0.9);
      }
    }
    return total;
  }

  maybeNextBatch(delay) {
    if (!this.state.settings.autoPour) return;
    this.pendingBatch = delay;
  }

  // action button behaviour
  primaryAction() {
    const anyBin = this.bins.some(b => b.count > 0);
    if (anyBin) { this.cashAll(); return 'cash'; }
    if (this.hopper && this.hopper.remaining > 0) { this.hopper.dumping = 2.2; return 'dump'; }
    this.startBatch();
    return 'next';
  }

  // ---------------------------------------------------------------- shop
  buyDevice(id) {
    const d = this.devices.find(x => x.id === id);
    if (!d) return false;
    if (this.stage.id < d.def.unlockStage) return false;
    const cost = d.def.levels[0];
    if (this.state.money < cost) { this.audio.deny(); this.event('deny'); return false; }
    this.state.money -= cost;
    d.level = 1; d.owned = true; d.on = true;
    this.state.devices[id].level = 1;
    this.state.devices[id].on = true;
    this.audio.buy();
    this.event('bought', { name: d.def.name[this.lang] });
    if (id === 'ramp') { d.y = this.layoutData.floorY - 120; }
    this.save();
    return true;
  }

  upgradeDevice(id) {
    const d = this.devices.find(x => x.id === id);
    if (!d || !d.owned) return false;
    if (d.level >= d.def.maxLevel) return false;
    const cost = d.def.levels[d.level];
    if (this.state.money < cost) { this.audio.deny(); this.event('deny'); return false; }
    this.state.money -= cost;
    d.level++;
    this.state.devices[id].level = d.level;
    this.audio.buy();
    this.placeDevices();
    this.event('upgraded', { name: d.def.name[this.lang], lv: d.level });
    this.save();
    return true;
  }

  toggleDevice(id) {
    const d = this.devices.find(x => x.id === id);
    if (!d || !d.owned) return;
    d.on = !d.on;
    this.state.devices[id].on = d.on;
    if (id === 'blower') this.audio.setBlower(d.on, d.level);
    if (id === 'magnet') this.audio.setMagnet(d.on, d.level);
    this.event(d.on ? 'deviceOn' : 'deviceOff', { name: d.def.name[this.lang] });
    this.save();
  }

  flipDevice(id) {
    const d = this.devices.find(x => x.id === id);
    if (!d) return;
    d.dir *= -1;
    this.state.devices[id].dir = d.dir;
    this.audio.click();
    this.save();
  }

  buyUpgrade(id) {
    const up = UPGRADES.find(u => u.id === id);
    if (!up) return false;
    const lv = this.state.upgrades[id] || 0;
    if (lv >= up.max) return false;
    const cost = up.costs[lv];
    if (this.state.money < cost) { this.audio.deny(); this.event('deny'); return false; }
    this.state.money -= cost;
    this.state.upgrades[id] = lv + 1;
    this.audio.buy();
    if (id === 'trayCap') {
      this.state.upgrades.trayCap = lv + 1;
      const capMult = UPGRADES[0].values[lv + 1] || 1;
      for (const b of this.bins) {
        const matR = MATERIALS[b.mat].r * (this.layoutData.scale || 1);
        const area = (b.x1 - b.x0) * (b.floor - b.y0);
        b.cap = Math.round(clamp(((area * 0.8) / (Math.PI * matR * matR)) * capMult, 18, 260));
      }
    }
    this.event('upgraded', { name: up.name[this.lang], lv: lv + 1 });
    this.save();
    return true;
  }

  unlockStage(id) {
    const st = STAGES[id - 1];
    if (!st) return false;
    if (id <= (this.state.maxStage || 1)) { this.setStage(id); return true; }
    const cost = st.unlockCost;
    if (this.state.money < cost) { this.audio.deny(); return false; }
    this.state.money -= cost;
    this.state.maxStage = Math.max(this.state.maxStage, id);
    this.audio.buy();
    this.event('stageUnlocked', { name: st.name[this.lang] });
    this.setStage(id);
    return true;
  }

  prestigeReady() {
    return this.stage.id === 5 && (this.state.stats.stage5 || 0) >= this.prestigeReq();
  }

  prestigeReq() {
    return PRESTIGE.baseReq * (1 + (this.state.prestige || 0) * 1.6);
  }

  doPrestige() {
    if (!this.prestigeReady()) return false;
    const keepPrestige = (this.state.prestige || 0) + PRESTIGE.gainPer;
    const settings = this.state.settings;
    this.state = this.freshState();
    this.state.prestige = keepPrestige;
    this.state.settings = settings;
    this.state.stats.best = '-';
    this.buildDevices();
    this.buildTool();
    this.setStage(1, true);
    this.save();
    this.audio.cash('SSS');
    this.shake = 1;
    return true;
  }

  event(kind, data) {
    if (this.onEvent) this.onEvent(kind, data);
  }

  // ---------------------------------------------------------------- input
  toWorld(clientX, clientY) {
    const r = this.canvasRect || { left: 0, top: 0 };
    return { x: clientX - r.left, y: clientY - r.top };
  }

  hitDevice(x, y) {
    for (const d of this.devices) {
      if (!d.owned) continue;
      const L = this.layoutData;
      let hx = 30, hy = 22;
      if (d.id === 'blower') { hx = 30; hy = 24; }
      if (d.id === 'sieve') { hx = d.width / 2 + 8; hy = 16; }
      if (d.id === 'magnet') { hx = 26; hy = 22; }
      if (d.id === 'ramp') {
        // rotated rect hit
        const ang = d.angle, cx = Math.cos(ang), cy = Math.sin(ang);
        const dx = x - d.x, dy = y - d.y;
        const lx = dx * cx + dy * cy, ly = -dx * cy + dy * cx;
        if (Math.abs(lx) < d.length / 2 + 8 && Math.abs(ly) < 16) return d;
        continue;
      }
      const cy = d.id === 'blower' ? d.y - 12 : d.y;
      if (Math.abs(x - d.x) < hx && Math.abs(y - cy) < hy) return d;
    }
    return null;
  }

  setDeviceXf(d, x) {
    const L = this.layoutData;
    const f = L.field;
    const xf = (x - f.x0) / (f.x1 - f.x0);
    d.xf = clamp(xf, 0.06, 0.94);
    this.state.devices[d.id].xf = d.xf;
    this.placeDevices();
  }

  pointerDown(x, y, button) {
    this.audio.resume();
    const p = this.pointer;
    p.down = true; p.x = x; p.y = y; p.downX = x; p.downY = y; p.downT = performance.now(); p.button = button;
    if (button === 2) { this.shockwave(); return; }
    if (this.tool.toggle && this.tool.grab) {
      this.releaseGrab();
      this.tool.toggle = false;
      return;
    }
    const dev = this.hitDevice(x, y);
    if (dev) {
      this.dragging = dev;
      this.dragOff = x - dev.x;
      return;
    }
    const g = this.grabAt(x, y);
    if (g) {
      this.tool.grab = g;
      this.tool.grabT = performance.now();
      this.tool.toggle = false;
      this.audio.plink(5, 0.05);
    } else {
      this.tool.toggle = false;
    }
  }

  pointerMove(x, y) {
    const p = this.pointer;
    p.x = x; p.y = y;
    if (this.dragging) {
      const d = this.dragging;
      this.setDeviceXf(d, x - this.dragOff);
    }
  }

  pointerUp(x, y) {
    const p = this.pointer;
    const dt = performance.now() - p.downT;
    const moved = Math.hypot(x - p.downX, y - p.downY);
    p.down = false;
    if (this.dragging) { this.dragging = null; this.save(); return; }
    if (this.tool.grab) {
      // quick tap = keep holding (toggle); drag = drop
      if (dt < 260 && moved < 8) {
        this.tool.toggle = true;
      } else {
        this.tool.toggle = false;
        this.releaseGrab();
      }
    }
  }

  pointerTap(x, y) {
    // toggle-release when already holding
    if (this.tool.grab && this.tool.toggle) {
      this.releaseGrab();
      this.tool.toggle = false;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- fx
  updateFX(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      if (f.t >= f.life) this.fx.splice(i, 1);
    }
    if (this.pendingBatch != null) {
      this.pendingBatch -= dt;
      if (this.pendingBatch <= 0) {
        this.pendingBatch = null;
        const empty = this.bins.every(b => b.count === 0);
        if (empty && this.hopper.remaining <= 0) this.startBatch();
      }
    }
  }
}
