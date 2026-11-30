// Headless physics benchmark — node dev/bench.mjs [count] [pourPerFrame]
import { World } from '../src-v2/physics.js';

const W = 1280, H = 720, floorY = H - 150;
const w = new World();
w.setBounds(0, 0, W, H);
const binA = { x0: 0, y0: floorY, x1: W * 0.34, y1: H - 8 };
const binB = { x0: W * 0.66, y0: floorY, x1: W, y1: H - 8 };
w.containers.push(binA, binB);
w.addSegment(binA.x1, floorY, binB.x0, floorY, 2, { rest: 0.05, fric: 0.7 });
w.addSegment(2, 0, 2, H, 0, { rest: 0.1, fric: 0.4 });
w.addSegment(W - 2, 0, W - 2, H, 0, { rest: 0.1, fric: 0.4 });

const n = Number(process.argv[2] || 2500);
const perFrame = Number(process.argv[3] || 8);
let spawned = 0;
const dt = 1 / 60;
let total = 0, worst = 0, frames = 0;
const maxFrames = 3000;
while ((spawned < n || w.particles.length) && frames < maxFrames) {
  const batch = Math.min(perFrame, n - spawned);
  for (let i = 0; i < batch; i++) {
    const t = spawned % 5;
    const cfg = t === 0 ? [6.2, 1.0] : t === 1 ? [4.4, 0.42] : t === 2 ? [7.4, 1.15] : t === 3 ? [3.1, 0.2] : [7.2, 2.6];
    w.addParticle({
      x: W * 0.5 + (Math.random() - 0.5) * 60,
      y: 90 + Math.random() * 30,
      vx: (Math.random() - 0.5) * 20,
      vy: 40,
      r: cfg[0], m: cfg[1], restitution: 0.15, friction: 0.45, roll: 0.7,
      type: 'x'
    });
    spawned++;
  }
  const t0 = performance.now();
  w.step(dt);
  const el = performance.now() - t0;
  total += el; if (el > worst) worst = el;
  frames++;
  if (frames > 240 && w.particles.every(p => p.sleep)) break;
}

let maxSpeed = 0, outside = 0, sleeping = 0, inBins = 0;
for (const p of w.particles) {
  const s = Math.hypot(p.vx, p.vy);
  if (s > maxSpeed) maxSpeed = s;
  if (p.x < -2 || p.x > W + 2 || p.y > H + 2 || p.y < -2) outside++;
  if (p.sleep) sleeping++;
  if (p.y > floorY) inBins++;
}
console.log(JSON.stringify({
  spawned, frames,
  avgStepMs: +(total / frames).toFixed(2),
  worstStepMs: +worst.toFixed(2),
  maxSpeed: +maxSpeed.toFixed(1),
  outside, sleeping, inBins,
  settledAtFrame: w.particles.every(p => p.sleep) ? frames : null,
  heapMB: +(process.memoryUsage().heapUsed / 1048576).toFixed(1)
}, null, 2));
