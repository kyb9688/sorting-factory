// MONOLITH BREAKER — 입체 다면체 메시 + 면별 조명 (v3)
//
// 평면 다각형 대신 진짜 3D 정점을 만들어 원근 투영한다. 각 면은 자기 법선을 가지고
// 스포트라이트(램버트) · 스페큘러 하이라이트 · 프레넬 림 · 면 가장자리 음영을 따로 받는다.
// 캔버스 2D로 그리지만 보이는 것은 입체다.
//
// v3에서 달라진 점
//   · 바위가 '회색 공'이 아니라 부서진 암석이 되도록 다중 옥타브 변위 + 면 색 변화를 넣었다.
//   · 금고는 판금 이음매와 리벳이 읽히도록 면을 판재 단위로 나누고 가장자리를 어둡게 조인다.
//   · 융합로는 띠(밴드) 구조, 거신은 날카로운 결정면, 공허는 룬이 새겨진 비석으로 형태를 나눴다.
//   · 스페큘러 클램프 + 프레넬 림으로 하얗게 타는 면과 까맣게 죽는 면을 없앴다.
//   · damage(holes)를 주면 그 자리 면이 사라져 실제로 떨어져 나간 구멍으로 보인다.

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
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// 값 잡음 — 정점마다 매끄럽게 이어지는 변위를 만든다
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const lerp = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
function fbm3(x, y, z, oct = 3) {
  let a = 0.5, f = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * noise3(x * f, y * f, z * f);
    norm += a; a *= 0.5; f *= 2.03;
  }
  return sum / norm;
}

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

// 둥근 모서리 상자 — 금고. 판재가 보이도록 면을 나누고 미세하게 부풀린다.
function roundedBox(lon = 16, lat = 12, k = 0.34) {
  const g = sphereGrid(lon, lat);
  const verts = g.verts.map((v) => {
    const m = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) || 1;
    return norm([v[0] / m, v[1] / m, v[2] / m]).map((x) => Math.sign(x) * Math.pow(Math.abs(x), k));
  });
  return { verts, faces: g.faces };
}

function crystal(rng) {
  const sides = 9;
  const rings = [-1, -0.66, -0.12, 0.42, 0.78];
  const verts = [];
  const faces = [];
  rings.forEach((y, j) => {
    const rw = j === 0 || j === rings.length - 1 ? 0.5 : 0.96;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + j * 0.14 + (rng() - 0.5) * 0.14;
      const rr = rw * (0.82 + rng() * 0.26);
      verts.push([Math.cos(a) * rr * 0.78, y + (rng() - 0.5) * 0.07, Math.sin(a) * rr]);
    }
  });
  const top = verts.length;
  verts.push([0, 1.16, 0]);
  const bot = verts.length;
  verts.push([0, -1.16, 0]);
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
  const nx = 4, ny = 7;
  const verts = [];
  const faces = [];
  const sides = [
    (u, v) => [u, v, 1],
    (u, v) => [1, v, -u],
    (u, v) => [-u, v, -1],
    (u, v) => [-1, v, u],
  ];
  // 위로 갈수록 좁아지는 비석 — 아래는 넓게 박혀 있고 위는 뾰족하다
  const taper = (v) => 0.56 + 0.44 * Math.pow((1 - (v + 1) / 2), 0.72);
  for (const f of sides) {
    const base = verts.length;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = (i / nx) * 2 - 1;
        const v = (j / ny) * 2 - 1;
        const p = f(u, v);
        const tp = taper(v);
        const jit = 0.018;
        verts.push([
          p[0] * tp * (1 + (rng() - 0.5) * jit),
          p[1] * 1.04 * (1 + (rng() - 0.5) * jit * 2),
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
  verts.push([0, 1.2, 0]);
  const bot = verts.length;
  verts.push([0, -1.04, 0]);
  for (let s = 0; s < 4; s++) {
    const base = s * (nx + 1) * (ny + 1);
    const a = base + ny * (nx + 1);
    const b = base + ny * (nx + 1) + nx;
    faces.push([top, a, b]);
    faces.push([bot, b, a]);
  }
  return { verts, faces };
}

// 부서진 암석 — 80면. 정점을 여러 스케일로 밀어 넣어 큰 균열과 잔 자국을 함께 만든다.
// 보스마다 시드가 달라 실루엣도 달라진다 (같은 바위가 반복되지 않게).
function rock(rng) {
  const g = icosphere(1);
  const ox = rng() * 61.7, oy = rng() * 53.3, oz = rng() * 47.9;
  const sx = 1.0 + rng() * 0.26, sy = 0.78 + rng() * 0.2, sz = 0.92 + rng() * 0.2;
  const verts = g.verts.map((v) => {
    const n1 = fbm3(v[0] * 2.1 + ox, v[1] * 2.1 + oy, v[2] * 2.1 + oz, 3) - 0.5;
    const n2 = fbm3(v[0] * 5.4 + ox * 3.1, v[1] * 5.4 + oy * 1.7, v[2] * 5.4 + oz * 2.3, 2) - 0.5;
    const r = 0.86 + n1 * 0.42 + n2 * 0.13;
    return [v[0] * r * 1.06 * sx, v[1] * r * 0.84 * sy, v[2] * r * sz];
  });
  return { verts, faces: g.faces };
}

export function buildMesh(shape, seed, rng) {
  const r = rng || (() => 0.5);
  let m;
  if (shape === 'vault') m = roundedBox(16, 12, 0.32);
  else if (shape === 'sphere') m = sphereGrid(18, 11);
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
    // 같은 방향을 보는 면끼리는 같은 재질 값을 갖도록 법선 기반으로 톤을 잡는다.
    // 면의 위치도 조금 섞어, 넓은 판금/비석도 판마다 미세하게 다른 결이 보이게 한다.
    const key = fbm3(n[0] * 3.3 + c[0] * 1.6 + 5.1, n[1] * 3.3 + c[1] * 1.6 + 9.4, n[2] * 3.3 + c[2] * 1.6 + 1.7, 2);
    return { i: idx, n, c, tone: key, jitter: r() };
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
    c = {
      body: rgb(tier.body), body2: rgb(tier.body2), accent: rgb(tier.accent),
      accent2: rgb(tier.accent2 || tier.accent), ember: rgb(tier.ember || tier.accent),
    };
    colorCache.set(tier.id, c);
  }
  return c;
}

/**
 * 표면 장식(균열·구멍·인장)을 보스 실루엣 안으로 자른다.
 * drawMesh 에 buildClip: true 로 그린 프레임의 경로를 쓴다.
 * 경로가 없으면(구형 브라우저) 자르지 않고 true 를 돌려준다.
 */
export function clipToMesh(ctx, mesh) {
  if (mesh && mesh.clipPath) {
    ctx.clip(mesh.clipPath);
    return true;
  }
  return false;
}

/**
 * 입체를 그린다. o = { cx, cy, rx, ry, yaw, pitch, tier, flash, alpha, tint, dim, holes, rim, buildClip }
 * holes: [{u, v, r}] — 메시 로컬 좌표(단위 구)에서 이 원 안의 면은 그리지 않는다(떨어져 나간 자리).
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
  const holes = o.holes;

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
    if (holes && holes.length) {
      const c = f.c;
      let gone = false;
      for (let h = 0; h < holes.length; h++) {
        const ho = holes[h];
        const du = c[0] - ho.u, dv = c[1] - ho.v, dw = c[2] - ho.w;
        if (du * du + dv * dv + dw * dw < ho.r * ho.r) { gone = true; break; }
      }
      if (gone) continue;
    }
    const lam = Math.max(0, nx1 * LIGHT[0] + ny2 * LIGHT[1] + nz2 * LIGHT[2]);
    const specRaw = Math.pow(Math.max(0, nx1 * HALF[0] + ny2 * HALF[1] + nz2 * HALF[2]), tier.shine || 30) * (tier.spec || 0.5);
    const spec = Math.min(0.46, specRaw) * (0.5 + f.tone * 0.6);
    const fres = Math.pow(1 - nz2, 3.2);
    const rim = fres * (o.rim == null ? 0.85 : o.rim);
    let z = 0;
    for (const i of f.i) z += proj[i].z;
    list.push({ f, z: z / f.i.length, lam, spec, rim, fres });
  }
  list.sort((a, b) => a.z - b.z);

  // 화면상 실루엣 = 보이는 앞면들의 합집합. 표면에 붙는 균열·구멍·인장을
  // 이 경로로 잘라야 형체 밖으로 삐져나오지 않는다 (흑요석 균열 버그의 원인).
  if (o.buildClip) {
    mesh.clipPath = null;
    if (typeof Path2D !== 'undefined') {
      const path = new Path2D();
      for (const item of list) {
        const fi = item.f.i;
        const first = proj[fi[0]];
        path.moveTo(first.x, first.y);
        for (let k = 1; k < fi.length; k++) {
          const q = proj[fi[k]];
          path.lineTo(q.x, q.y);
        }
        path.closePath();
      }
      mesh.clipPath = path;
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  for (const item of list) {
    const { f } = item;
    // 면마다 램버트 + 아래쪽은 어둡게 (간이 앰비언트 오클루전)
    let cy0 = 0;
    for (const k of f.i) cy0 += mesh.verts[k][1];
    cy0 /= f.i.length;
    const ao = 0.66 + 0.34 * (1 - (cy0 + 1) / 2);
    const shade = (0.42 + item.lam * 0.86) * ao;
    let c = mix(col.body2, col.body, clamp01(shade));
    // 재질 결 — 면마다 아주 조금씩 밝기를 달리해 판금/암석의 결을 만든다
    const tv = 0.88 + f.tone * 0.22;
    const sp = item.spec * 255;
    const rm = item.rim;
    c = [
      Math.min(255, c[0] * tv + sp + col.accent[0] * rm * 0.26 + col.ember[0] * rm * 0.05),
      Math.min(255, c[1] * tv + sp + col.accent[1] * rm * 0.26 + col.ember[1] * rm * 0.05),
      Math.min(255, c[2] * tv + sp + col.accent[2] * rm * 0.26 + col.ember[2] * rm * 0.05),
    ];
    if (o.tint) c = mix(c, o.tint, 0.2);
    if (o.dim) c = mix(c, [4, 4, 6], o.dim);
    if (o.exposure && o.exposure !== 1) {
      // 타이틀 화면 같은 곳에서 보스를 조금 더 밝혀 '키 아트'로 보이게 한다
      c = [Math.min(255, c[0] * o.exposure), Math.min(255, c[1] * o.exposure), Math.min(255, c[2] * o.exposure)];
    }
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
    // 면 가장자리를 살짝 조여 판재/결정의 이음매를 남긴다 (가장자리일수록 진하게)
    const edgeA = 0.13 + item.fres * 0.2;
    ctx.strokeStyle = `rgba(0,0,0,${edgeA.toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // 구멍 가장자리 — 떨어져 나간 자리는 움푹 파인 어둠 + 안쪽에서 새는 열.
  // 실루엣 밖으로 번지지 않도록 클립한다 (표면에 붙은 구멍으로 보이게).
  if (holes && holes.length) {
    ctx.save();
    clipToMesh(ctx, mesh);
    ctx.globalCompositeOperation = 'source-over';
    for (const h of holes) {
      const px = cx + h.u * rx;
      const py = cy + h.v * ry;
      const rr = Math.max(6, h.r * rx * 1.5);
      // 파인 자리 — 삐죽삐죽한 어둠
      ctx.beginPath();
      const pts = 7;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2 + h.u * 3.1;
        const k = 0.62 + ((i * 37 + Math.abs(h.v * 100)) % 10) / 22;
        const gx = px + Math.cos(a) * rr * k;
        const gy = py + Math.sin(a) * rr * k;
        if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(3,3,5,${0.86 * alpha})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(0,0,0,${0.7 * alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      // 파인 벽의 두께 — 한쪽만 밝게 두면 깊이가 읽힌다
      ctx.beginPath();
      ctx.ellipse(px - rr * 0.16, py - rr * 0.18, rr * 0.62, rr * 0.5, h.u, Math.PI * 0.7, Math.PI * 1.9);
      ctx.strokeStyle = `rgba(210,220,235,${0.16 * alpha})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, `rgba(255,${h.hot ? 170 : 90},60,${0.42 * alpha})`);
      g.addColorStop(0.55, `rgba(255,80,30,${0.16 * alpha})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  if (o.flash > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * Math.min(0.19, o.flash * 0.2);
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
