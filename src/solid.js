// MONOLITH BREAKER — 입체 다면체 메시 + 면별 조명
//
// 평면 다각형 대신 진짜 3D 정점을 만들어 원근 투영한다. 각 면은 자기 법선을 가지고
// 스포트라이트(램버트) · 스페큘러 하이라이트 · 림라이트를 따로 받는다.
// 캔버스 2D로 그리지만 보이는 것은 입체다.

const CAM = 3.6;
const LIGHT = norm([-0.46, -0.78, 0.62]);
const HALF = norm([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

// ─────────────────────────────────────────────── 메시 생성기
function icosphere(subdiv = 1) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(norm);
  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let s = 0; s < subdiv; s++) {
    const cache = new Map();
    const mid = (a, b) => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      let i = cache.get(key);
      if (i != null) return i;
      const m = norm([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2, (verts[a][2] + verts[b][2]) / 2]);
      verts.push(m);
      i = verts.length - 1;
      cache.set(key, i);
      return i;
    };
    const next = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return { verts, faces };
}

function sphereGrid(lon = 14, lat = 9) {
  const verts = [];
  const faces = [];
  for (let j = 0; j <= lat; j++) {
    const phi = -Math.PI / 2 + (j / lat) * Math.PI;
    for (let i = 0; i < lon; i++) {
      const th = (i / lon) * Math.PI * 2;
      verts.push([Math.cos(phi) * Math.cos(th), Math.sin(phi), Math.cos(phi) * Math.sin(th)]);
    }
  }
  for (let j = 0; j < lat; j++) {
    for (let i = 0; i < lon; i++) {
      faces.push([
        j * lon + i,
        j * lon + ((i + 1) % lon),
        (j + 1) * lon + ((i + 1) % lon),
        (j + 1) * lon + i,
      ]);
    }
  }
  return { verts, faces };
}

function roundedBox(lon = 12, lat = 8, k = 0.42) {
  const g = sphereGrid(lon, lat);
  const verts = g.verts.map((v) => {
    const m = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) || 1;
    return norm([v[0] / m, v[1] / m, v[2] / m]).map((x) => Math.sign(x) * Math.pow(Math.abs(x), k));
  });
  return { verts, faces: g.faces };
}

function crystal(rng) {
  const sides = 9;
  const rings = [-1, -0.62, -0.1, 0.45, 0.8];
  const verts = [];
  const faces = [];
  rings.forEach((y, j) => {
    const rw = j === 0 || j === rings.length - 1 ? 0.55 : 0.94;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + j * 0.12 + (rng() - 0.5) * 0.12;
      const rr = rw * (0.86 + rng() * 0.2);
      verts.push([Math.cos(a) * rr * 0.8, y + (rng() - 0.5) * 0.05, Math.sin(a) * rr]);
    }
  });
  const top = verts.length;
  verts.push([0, 1.14, 0]);
  const bot = verts.length;
  verts.push([0, -1.14, 0]);
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      faces.push([
        j * sides + i,
        j * sides + ((i + 1) % sides),
        (j + 1) * sides + ((i + 1) % sides),
        (j + 1) * sides + i,
      ]);
    }
  }
  const last = (rings.length - 1) * sides;
  for (let i = 0; i < sides; i++) {
    faces.push([top, last + i, last + ((i + 1) % sides)]);
    faces.push([bot, ((i + 1) % sides), i]);
  }
  return { verts, faces };
}

function monolith(rng) {
  const nx = 3, ny = 4;
  const verts = [];
  const faces = [];
  const sides = [
    (u, v) => [u, v, 1],
    (u, v) => [1, v, -u],
    (u, v) => [-u, v, -1],
    (u, v) => [-1, v, u],
  ];
  const taper = (v) => 0.82 + 0.18 * (1 - (v + 1) / 2);
  for (const f of sides) {
    const base = verts.length;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = (i / nx) * 2 - 1;
        const v = (j / ny) * 2 - 1;
        const p = f(u, v);
        const tp = taper(v);
        const jit = 0.015;
        verts.push([
          p[0] * tp * (1 + (rng() - 0.5) * jit),
          p[1] * (1 + (rng() - 0.5) * jit * 2),
          p[2] * tp * (1 + (rng() - 0.5) * jit),
        ]);
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        faces.push([
          base + j * (nx + 1) + i,
          base + j * (nx + 1) + i + 1,
          base + (j + 1) * (nx + 1) + i + 1,
          base + (j + 1) * (nx + 1) + i,
        ]);
      }
    }
  }
  const top = verts.length;
  verts.push([0, 1.0, 0]);
  const bot = verts.length;
  verts.push([0, -1.0, 0]);
  for (let s = 0; s < 4; s++) {
    const base = s * (nx + 1) * (ny + 1);
    const a = base + ny * (nx + 1);
    const b = base + ny * (nx + 1) + nx;
    faces.push([top, a, b]);
    faces.push([bot, b, a]);
  }
  return { verts, faces };
}

function rock(rng) {
  // 큰 면 20장 — 각지고 깨진 덩어리. 면 하나하나가 빛을 다르게 받는다.
  const g = icosphere(0);
  const verts = g.verts.map((v) => {
    const r = 0.7 + rng() * 0.62;
    return [v[0] * r * 1.06, v[1] * r * 0.86, v[2] * r];
  });
  return { verts, faces: g.faces };
}

export function buildMesh(shape, seed, rng) {
  const r = rng || (() => 0.5);
  let m;
  if (shape === 'vault') m = roundedBox(12, 8, 0.4);
  else if (shape === 'sphere') m = sphereGrid(14, 9);
  else if (shape === 'crystal') m = crystal(r);
  else if (shape === 'monolith') m = monolith(r);
  else m = rock(r);

  const faces = m.faces.map((idx) => {
    const p = idx.map((i) => m.verts[i]);
    let n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    const c = [0, 0, 0];
    for (const v of p) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; }
    c[0] /= p.length; c[1] /= p.length; c[2] /= p.length;
    if (dot(n, c) < 0) { idx = [...idx].reverse(); n = [-n[0], -n[1], -n[2]]; }
    return { i: idx, n, tone: r() };
  });
  return { verts: m.verts, faces, shape, id: seed, proj: m.verts.map(() => ({ x: 0, y: 0, z: 0 })) };
}

// ─────────────────────────────────────────────── 그리기
function rgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const colorCache = new Map();
function tierColors(tier) {
  let c = colorCache.get(tier.id);
  if (!c) {
    c = { body: rgb(tier.body), body2: rgb(tier.body2), accent: rgb(tier.accent) };
    colorCache.set(tier.id, c);
  }
  return c;
}

/**
 * 입체를 그린다. o = { cx, cy, rx, ry, yaw, pitch, tier, flash, alpha, tint, dim }
 */
export function drawMesh(ctx, mesh, o) {
  const { cx, cy, rx, ry, tier } = o;
  const yaw = o.yaw || 0;
  const pitch = o.pitch || 0;
  const alpha = o.alpha == null ? 1 : o.alpha;
  const col = tierColors(tier);
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch), sinX = Math.sin(pitch);
  const verts = mesh.verts;
  const proj = mesh.proj;

  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    const x1 = v[0] * cosY + v[2] * sinY;
    const z1 = -v[0] * sinY + v[2] * cosY;
    const y1 = v[1];
    const y2 = y1 * cosX - z1 * sinX;
    const z2 = y1 * sinX + z1 * cosX;
    const persp = CAM / (CAM - z2);
    const p = proj[i];
    p.x = cx + x1 * persp * rx;
    p.y = cy + y2 * persp * ry;
    p.z = z2;
  }

  const list = mesh._list || (mesh._list = []);
  list.length = 0;
  for (const f of mesh.faces) {
    const nx0 = f.n[0], ny0 = f.n[1], nz0 = f.n[2];
    const nx1 = nx0 * cosY + nz0 * sinY;
    const nz1 = -nx0 * sinY + nz0 * cosY;
    const ny2 = ny0 * cosX - nz1 * sinX;
    const nz2 = ny0 * sinX + nz1 * cosX;
    if (nz2 <= 0.015) continue; // 뒷면 cull
    const lam = Math.max(0, nx1 * LIGHT[0] + ny2 * LIGHT[1] + nz2 * LIGHT[2]);
    const spec = Math.pow(Math.max(0, nx1 * HALF[0] + ny2 * HALF[1] + nz2 * HALF[2]), tier.shine || 30) * (tier.spec || 0.5);
    const rim = Math.pow(1 - nz2, 3.4) * 0.9;
    let z = 0;
    for (const i of f.i) z += proj[i].z;
    list.push({ f, z: z / f.i.length, lam, spec, rim });
  }
  list.sort((a, b) => a.z - b.z);

  ctx.save();
  ctx.globalAlpha = alpha;
  for (const item of list) {
    const { f } = item;
    // 면마다 램버트 + 바닥 쪽은 어둡게 (간이 앰비언트 오클루전)
    let cy0 = 0;
    for (const k of f.i) cy0 += mesh.verts[k][1];
    cy0 /= f.i.length;
    const ao = 0.72 + 0.28 * (1 - (cy0 + 1) / 2);
    const shade = (0.12 + item.lam * 1.06) * ao;
    let c = mix(col.body2, col.body, Math.min(1, shade));
    const tv = 0.9 + f.tone * 0.2;
    const sp = Math.min(1.5, item.spec) * 255;
    const rm = item.rim;
    c = [
      Math.min(255, c[0] * tv + sp + col.accent[0] * rm * 0.24),
      Math.min(255, c[1] * tv + sp + col.accent[1] * rm * 0.24),
      Math.min(255, c[2] * tv + sp + col.accent[2] * rm * 0.24),
    ];
    if (o.tint) c = mix(c, o.tint, 0.2);
    if (o.dim) c = mix(c, [4, 4, 6], o.dim);
    ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    ctx.beginPath();
    const first = proj[f.i[0]];
    ctx.moveTo(first.x, first.y);
    for (let k = 1; k < f.i.length; k++) {
      const p = proj[f.i[k]];
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  if (o.flash > 0.01) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * Math.min(0.55, o.flash * 0.45);
    ctx.fillStyle = '#fff6e4';
    for (const item of list) {
      const f = item.f;
      const first = proj[f.i[0]];
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      for (let k = 1; k < f.i.length; k++) {
        const p = proj[f.i[k]];
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}
