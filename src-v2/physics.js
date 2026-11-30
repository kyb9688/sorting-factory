// 쓱싹 분류공장 — custom 2D particle physics
// Spatial-hash broad phase, impulse solver with positional correction, sleeping piles.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class World {
  constructor() {
    this.particles = [];
    this.containers = [];    // hard rects (bins) that cannot be tunnelled: {x0,y0,x1,y1}
    this.segments = [];      // static capsules {x1,y1,x2,y2,r,rest,fric,vx,vy,type}
    this.capsules = [];      // dynamic tool capsules {x1,y1,x2,y2,r,vx,vy,active,power}
    this.bounds = { x0: 0, y0: 0, x1: 1200, y1: 800 };
    this.gravity = 1750;
    this.cell = 26;
    this.cols = 1; this.rows = 1;
    this.head = new Int32Array(1);
    this.next = new Int32Array(1);
    this.impact = 0;        // accumulated collision energy this step (audio)
    this.plink = 0;         // tray entry plinks this step
    this.time = 0;
    this.sleepBudget = 0;
    this.wakeAll = false;
    this.onImpact = null;
    this.applyForces = null;
    this.cap = 4096;
  }

  setBounds(x0, y0, x1, y1) {
    this.bounds = { x0, y0, x1, y1 };
    this.cols = Math.max(1, Math.ceil((x1 - x0) / this.cell));
    this.rows = Math.max(1, Math.ceil((y1 - y0) / this.cell));
    const cells = this.cols * this.rows;
    if (this.head.length < cells) this.head = new Int32Array(cells);
    this.head.fill(-1, 0, cells);
  }

  clear() {
    this.particles.length = 0;
    this.segments.length = 0;
    this.capsules.length = 0;
  }

  addSegment(x1, y1, x2, y2, r, opts = {}) {
    this.segments.push({
      x1, y1, x2, y2, r,
      rest: opts.rest ?? 0.1,
      fric: opts.fric ?? 0.35,
      vx: 0, vy: 0,
      tag: opts.tag || '',
      conveyor: opts.conveyor || 0
    });
  }

  addParticle(p) {
    if (this.particles.length >= this.cap) return null;
    p.invM = p.m > 0 ? 1 / p.m : 0;
    p.sleep = false;
    p.sleepT = 0;
    p.bin = -1;
    p.held = false;
    p.angle = p.angle || 0;
    p.spin = p.spin || 0;
    p.px = p.x; p.py = p.y;
    p.age = 0;
    p.cracked = false;
    this.particles.push(p);
    return p;
  }

  removeParticle(p) {
    const i = this.particles.indexOf(p);
    if (i >= 0) {
      const last = this.particles.pop();
      if (i < this.particles.length) this.particles[i] = last;
    }
  }

  count() { return this.particles.length; }

  _buildGrid() {
    const ps = this.particles, n = ps.length;
    const cols = this.cols, cell = this.cell;
    const { x0, y0 } = this.bounds;
    if (this.next.length < n) this.next = new Int32Array(this.cap + 16);
    const head = this.head, next = this.next;
    const cells = cols * this.rows;
    head.fill(-1, 0, cells);
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      let cx = ((p.x - x0) / cell) | 0;
      let cy = ((p.y - y0) / cell) | 0;
      if (cx < 0) cx = 0; else if (cx >= cols) cx = cols - 1;
      if (cy < 0) cy = 0; else if (cy >= this.rows) cy = this.rows - 1;
      const idx = cy * cols + cx;
      next[i] = head[idx];
      head[idx] = i;
    }
  }

  wake(p) {
    if (p.sleep) { p.sleep = false; p.sleepT = 0; }
    p.sleepT = 0;
  }

  step(dt) {
    const ps = this.particles, n = ps.length;
    this.impact = 0;
    this.plink = 0;
    this.time += dt;
    const b = this.bounds;
    const g = this.gravity;
    const forceFn = this.applyForces;

    // ---- integrate
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      p.age += dt;
      p.px = p.x; p.py = p.y;
      p.pen = 0;
      if (p.sleep) { continue; }
      if (!p.held) {
        p.vy += g * dt;
        if (forceFn) forceFn(p, dt);
      }
      p.px = p.x; p.py = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.spin *= 0.982;
      // soft drag so grains settle instead of sliding forever
      const damp = p.held ? 0.86 : 0.999;
      p.vx *= damp; p.vy *= damp;
      // safety clamp
      if (p.x < b.x0 - 200) { p.x = b.x0 - 200; p.vx = Math.abs(p.vx) * 0.3; }
      if (p.x > b.x1 + 200) { p.x = b.x1 + 200; p.vx = -Math.abs(p.vx) * 0.3; }
      if (p.y > b.y1 + 260) { p.y = b.y1 + 260; p.vy = -Math.abs(p.vy) * 0.2; }
      const sp2 = p.vx * p.vx + p.vy * p.vy;
      if (sp2 > 2600 * 2600) { const s = 2600 / Math.sqrt(sp2); p.vx *= s; p.vy *= s; }
    }

    // ---- broad phase
    this._buildGrid();

    // ---- solve
    const iters = n > 1200 ? 2 : (n > 400 ? 3 : 4);
    for (let it = 0; it < iters; it++) {
      this._solvePairs(it === 0, 1 / (it + 1));
      this._solveSegments(it === 0);
      if (this.capsules.length) this._solveCapsules(it === 0);
    }

    // ---- hard containment (bins never leak, whatever the pressure)
    const conts = this.containers;
    if (conts.length) {
      for (let c = 0; c < conts.length; c++) {
        const ct = conts[c];
        for (let i = 0; i < n; i++) {
          const p = ps[i];
          if (p.x < ct.x0 - p.r || p.x > ct.x1 + p.r) continue;
          if (p.y < ct.y0) continue;
          if (p.y > ct.y1 + 120) continue;
          const pad = p.r;
          if (p.y > ct.y1 - pad) {
            p.y = ct.y1 - pad;
            if (p.vy > 0) p.vy *= -0.12;
            if (Math.abs(p.vy) < 24) p.vy = 0;
          }
          if (p.x < ct.x0 + pad) { p.x = ct.x0 + pad; if (p.vx < 0) p.vx *= -0.2; if (Math.abs(p.vx) < 24) p.vx = 0; }
          else if (p.x > ct.x1 - pad) { p.x = ct.x1 - pad; if (p.vx > 0) p.vx *= -0.2; if (Math.abs(p.vx) < 24) p.vx = 0; }
        }
      }
    }

    // ---- sleep bookkeeping
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      if (p.held) continue;
      const sp2 = p.vx * p.vx + p.vy * p.vy;
      // never fall asleep while still crushed inside a pile
      if (sp2 < 64 && p.pen < 0.55) {
        p.sleepT += dt;
        if (p.sleepT > 0.42 && !p.sleep) { p.sleep = true; p.vx = 0; p.vy = 0; p.spin = 0; }
      } else {
        p.sleepT = 0;
        if (p.sleep && sp2 > 400) p.sleep = false;
      }
    }

    if (this.wakeAll) {
      for (let i = 0; i < n; i++) this.wake(ps[i]);
      this.wakeAll = false;
    }

    // ---- final safety: nothing ever leaves the playfield
    const bx0 = b.x0 + 1, bx1 = b.x1 - 1, by1 = b.y1 - 1;
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      if (p.x < bx0 + p.r) { p.x = bx0 + p.r; if (p.vx < 0) p.vx *= -0.25; }
      else if (p.x > bx1 - p.r) { p.x = bx1 - p.r; if (p.vx > 0) p.vx *= -0.25; }
      if (p.y > by1 - p.r) { p.y = by1 - p.r; if (p.vy > 0) p.vy *= -0.15; if (Math.abs(p.vy) < 24) p.vy = 0; }
    }
  }

  _solvePairs(applyImpulse, relax) {
    const ps = this.particles, n = ps.length;
    const cols = this.cols, rows = this.rows, cell = this.cell;
    const { x0, y0 } = this.bounds;
    const head = this.head, next = this.next;
    const wakeAll = this.wakeThreshold || 170;
    for (let i = 0; i < n; i++) {
      const a = ps[i];
      let cx = ((a.x - x0) / cell) | 0;
      let cy = ((a.y - y0) / cell) | 0;
      if (cx < 0) cx = 0; else if (cx >= cols) cx = cols - 1;
      if (cy < 0) cy = 0; else if (cy >= rows) cy = rows - 1;
      const ar = a.r;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy;
        if (yy < 0 || yy >= rows) continue;
        const rowBase = yy * cols;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          if (xx < 0 || xx >= cols) continue;
          let j = head[rowBase + xx];
          while (j !== -1) {
            if (j > i) {
              const b = ps[j];
              const dx = b.x - a.x, dy = b.y - a.y;
              const rs = ar + b.r;
              const d2 = dx * dx + dy * dy;
              if (d2 < rs * rs) {
                let d = Math.sqrt(d2);
                let nx, ny;
                if (d < 0.0001) {
                  // exact overlap: separate along a stable pseudo-random axis
                  const ang = ((i * 7919 + j * 104729) % 628) / 100;
                  nx = Math.cos(ang); ny = Math.sin(ang); d = 0.0001;
                } else { nx = dx / d; ny = dy / d; }
                const overlap = rs - d;
                if (overlap > a.pen) a.pen = overlap;
                if (overlap > b.pen) b.pen = overlap;
                if (overlap > 2.2) { if (a.sleep) this.wake(a); if (b.sleep) this.wake(b); }
                // wake sleeping neighbours when a fast particle ploughs in
                if (b.sleep && ((overlap > 1.1 && Math.abs(a.vx) + Math.abs(a.vy) > 90) || Math.abs(a.vx) + Math.abs(a.vy) > wakeAll)) this.wake(b);
                if (a.sleep && ((overlap > 1.1 && Math.abs(b.vx) + Math.abs(b.vy) > 90) || Math.abs(b.vx) + Math.abs(b.vy) > wakeAll)) this.wake(a);
                const inv = a.invM + b.invM;
                if (inv <= 0) continue;
                const corr = (overlap / inv) * 0.8 * relax;
                a.x -= nx * corr * a.invM;
                a.y -= ny * corr * a.invM;
                b.x += nx * corr * b.invM;
                b.y += ny * corr * b.invM;
                if (applyImpulse) {
                  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
                  const vn = rvx * nx + rvy * ny;
                  if (vn < 0) {
                    const e = Math.abs(vn) < 55 ? 0 : (a.restitution + b.restitution) * 0.5;
                    const jm = (-(1 + e) * vn) / inv;
                    a.vx -= nx * jm * a.invM; a.vy -= ny * jm * a.invM;
                    b.vx += nx * jm * b.invM; b.vy += ny * jm * b.invM;
                    // tangential friction
                    const tx = -ny, ty = nx;
                    const vt = rvx * tx + rvy * ty;
                    let jt = -vt / inv;
                    const mu = (a.friction + b.friction) * 0.5;
                    const lim = jm * mu;
                    if (jt > lim) jt = lim; else if (jt < -lim) jt = -lim;
                    a.vx -= tx * jt * a.invM; a.vy -= ty * jt * a.invM;
                    b.vx += tx * jt * b.invM; b.vy += ty * jt * b.invM;
                    this.impact += Math.abs(vn) * (a.m < b.m ? a.m : b.m);
                    // resting contacts must bleed energy, not boil
                    if (Math.abs(vn) < 60) {
                      if (Math.abs(a.vx) < 26) a.vx *= 0.72;
                      if (Math.abs(a.vy) < 26) a.vy *= 0.72;
                      if (Math.abs(b.vx) < 26) b.vx *= 0.72;
                      if (Math.abs(b.vy) < 26) b.vy *= 0.72;
                    }
                    // rolling couples for elongated / round grains
                    if (a.roll > 0.6 && b.roll > 0.6 && Math.abs(vt) > 20) {
                      a.spin += (vt / (a.r * 40)) * 0.5;
                      b.spin -= (vt / (b.r * 40)) * 0.5;
                    }
                  }
                }
              }
            }
            j = next[j];
          }
        }
      }
    }
  }

  _solveSegments(applyImpulse) {
    const segs = this.segments;
    if (!segs.length) return;
    const ps = this.particles, n = ps.length;
    for (let s = 0; s < segs.length; s++) {
      const sg = segs[s];
      if (sg.disabled) continue;
      const ax = sg.x1, ay = sg.y1, bx = sg.x2, by = sg.y2;
      const ex = bx - ax, ey = by - ay;
      const len2 = ex * ex + ey * ey || 1;
      const horizontal = Math.abs(ey) < 0.6;
      const vertical = Math.abs(ex) < 0.6;
      const loX = Math.min(ax, bx), hiX = Math.max(ax, bx);
      const minx = loX - sg.r - 40, maxx = hiX + sg.r + 40;
      const miny = Math.min(ay, by) - sg.r - 40, maxy = Math.max(ay, by) + sg.r + 40;
      for (let i = 0; i < n; i++) {
        const p = ps[i];
        if (p.x < minx || p.x > maxx || p.y < miny || p.y > maxy) continue;
        const rs = p.r + sg.r;
        // --- swept test: stop fast grains from tunnelling through thin floors/walls
        if (horizontal) {
          const s0 = p.py - ay, s1 = p.y - ay;
          if (s0 * s1 < 0) {
            const t = s0 / (s0 - s1);
            const hx = p.px + (p.x - p.px) * t;
            if (hx >= loX - p.r && hx <= hiX + p.r) {
              const dir = s0 > 0 ? 1 : -1;
              p.y = ay + dir * rs;
              if (dir < 0) { if (p.vy > 0) p.vy *= -0.05; if (Math.abs(p.vy) < 50) p.vy = 0; }
              else { if (p.vy < 0) p.vy *= -0.1; if (Math.abs(p.vy) < 30) p.vy = 0; }
              if (Math.abs(p.vx) < 40) p.vx *= 0.7;
              this.impact += Math.abs(p.vy) * p.m * 0.2;
            }
          }
        } else if (vertical) {
          const s0 = p.px - ax, s1 = p.x - ax;
          if (s0 * s1 < 0) {
            const t = s0 / (s0 - s1);
            const hy = p.py + (p.y - p.py) * t;
            if (hy >= Math.min(ay, by) - p.r && hy <= Math.max(ay, by) + p.r) {
              const dir = s0 > 0 ? 1 : -1;
              p.x = ax + dir * rs;
              if (p.vx * dir < 0) p.vx *= -0.15;
            }
          }
        }
        let t = ((p.x - ax) * ex + (p.y - ay) * ey) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + ex * t, cy = ay + ey * t;
        let dx = p.x - cx, dy = p.y - cy;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= rs) continue;
        let nx, ny;
        if (d < 0.0001) { nx = 0; ny = -1; d = 0.0001; }
        else { nx = dx / d; ny = dy / d; }
        const pen = rs - d;
        if (p.sleep && pen > 0.6) this.wake(p);
        p.x += nx * pen;
        p.y += ny * pen;
        if (applyImpulse) {
          const relvx = p.vx - sg.vx, relvy = p.vy - sg.vy;
          const vn = relvx * nx + relvy * ny;
          if (vn < 0) {
            const e = Math.abs(vn) < 70 ? 0 : sg.rest;
            const j = -(1 + e) * vn;
            p.vx += nx * j;
            p.vy += ny * j;
            const tx = -ny, ty = nx;
            const vt = relvx * tx + relvy * ty;
            let jt = -vt;
            const lim = j * sg.fric;
            if (jt > lim) jt = lim; else if (jt < -lim) jt = -lim;
            p.vx += tx * jt; p.vy += ty * jt;
            if (Math.abs(vn) > 30) this.impact += Math.abs(vn) * p.m * 0.35;
            // settle: kill micro-bounce so grains come to rest and can sleep
            if (Math.abs(vn) < 90 && Math.abs(ny) > 0.6) {
              if (Math.abs(p.vy) < 45) p.vy = 0;
              if (Math.abs(p.vx) < 30) p.vx *= 0.5;
            }
          }
          // friction keeps a grain from sliding on a static floor while at rest
          if (Math.abs(sg.vx) > 1 && Math.abs(p.vx) < 40) p.vx += sg.vx * 0.25;
        }
      }
    }
  }

  _solveCapsules(applyImpulse) {
    const caps = this.capsules;
    const ps = this.particles, n = ps.length;
    for (let s = 0; s < caps.length; s++) {
      const c = caps[s];
      if (!c.active) continue;
      const ax = c.x1, ay = c.y1, bx = c.x2, by = c.y2;
      const ex = bx - ax, ey = by - ay;
      const len2 = ex * ex + ey * ey || 1;
      const pad = c.r + 22;
      const minx = Math.min(ax, bx) - pad, maxx = Math.max(ax, bx) + pad;
      const miny = Math.min(ay, by) - pad, maxy = Math.max(ay, by) + pad;
      const power = c.power ?? 1;
      for (let i = 0; i < n; i++) {
        const p = ps[i];
        if (p.held) continue;
        if (p.x < minx || p.x > maxx || p.y < miny || p.y > maxy) continue;
        let t = ((p.x - ax) * ex + (p.y - ay) * ey) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + ex * t, cy = ay + ey * t;
        let dx = p.x - cx, dy = p.y - cy;
        let d = Math.sqrt(dx * dx + dy * dy);
        const rs = p.r + c.r;
        if (d >= rs) continue;
        let nx, ny;
        if (d < 0.0001) { nx = 0; ny = -1; d = 0.0001; }
        else { nx = dx / d; ny = dy / d; }
        this.wake(p);
        p.sleepT = 0;
        const pen = rs - d;
        p.x += nx * pen * 0.9;
        p.y += ny * pen * 0.9;
        const rvx = p.vx - c.vx, rvy = p.vy - c.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const j = -vn * 1.35 * power;
          p.vx += nx * j;
          p.vy += ny * j;
          const tx = -ny, ty = nx;
          const vt = rvx * tx + rvy * ty;
          p.vx += tx * vt * 0.18;
          p.vy += ty * vt * 0.18;
          if (Math.abs(vn) > 60) {
            p.spin += (vt / (p.r * 30)) * 0.4;
            this.impact += Math.abs(vn) * p.m * 0.02;
          }
        }
      }
    }
  }

  applyRadialImpulse(x, y, radius, strength, opts = {}) {
    const ps = this.particles;
    const r2 = radius * radius;
    let hit = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.held) continue;
      const dx = p.x - x, dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2) || 0.001;
      const fall = 1 - d / radius;
      const nx = dx / d, ny = dy / d;
      const imp = strength * fall * fall * (opts.invMass ? 1 / Math.max(0.3, p.m) : 1);
      this.wake(p);
      p.vx += nx * imp;
      p.vy += ny * imp - imp * 0.15;
      p.spin += (Math.random() - 0.5) * 8 * fall;
      hit++;
      if (p.fragile && !p.cracked && imp > (opts.crackThreshold ?? 900)) {
        p.cracked = true;
        if (opts.onCrack) opts.onCrack(p);
      }
    }
    return hit;
  }

  forEachInRect(x0, y0, x1, y1, fn) {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) fn(p, i);
    }
  }

  nearest(x, y, maxDist) {
    const ps = this.particles;
    let best = null, bd = maxDist * maxDist;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const dx = p.x - x, dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = p; }
    }
    return best;
  }
}

export { clamp };
