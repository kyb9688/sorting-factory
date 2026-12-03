// MONOLITH BREAKER — PBR 3D 프로시저럴 조형 · 재질 생성기 (WebGL2 Three.js + QA 호환)
//
// 1) buildMesh(shape, seed, rng): 순수 수학 메시 생성 (Node QA 호환 · 시드별 바위 실루엣 변주 유지)
// 2) buildBoss3D(THREE, tier, seed, rng): 스팀 상용화급 5티어 고유 PBR 3D 모노리스 조립
//    · 1티어(rock/잔해): 거친 현무암/광석 노멀·러프니스 + 시드별 다중 옥타브 FBM 3D 변형 + 광맥 결정
//    · 2티어(vault/증기 금고): 황동·강철 메탈릭 판재, 리벳, 증기 파이프, 압력 게이지, 탈락 가능한 3D 장갑판
//    · 3티어(sphere/티타늄 융합로): 티타늄 외피 + 회전하는 3축 자이로 링 + 내부 발광 플라즈마 코어
//    · 4티어(crystal/흑요석 거신): 고광택 유리질 흑요석(Clearcoat) + 내부 마그마 균열 발광(Emission)
//    · 5티어(monolith/공허 모노리스): 좁고 높은 테이퍼드 룬 석주(4면 정중앙 평면 UV), 궤도 파편, 발치 결계

const TAU = Math.PI * 2;

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

// ─────────────────────────────────────────────── 3D 노이즈 (시드별 프로시저럴 변위)
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise3(x, y, z) {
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
export function fbm3(x, y, z, oct = 3) {
  let a = 0.5, f = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * noise3(x * f, y * f, z * f);
    n += a; a *= 0.5; f *= 2.03;
  }
  return sum / n;
}

// ─────────────────────────────────────────────── 순수 수학 메시 (QA · 충돌 참조용)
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
      const m = norm([
        (verts[a][0] + verts[b][0]) / 2,
        (verts[a][1] + verts[b][1]) / 2,
        (verts[a][2] + verts[b][2]) / 2,
      ]);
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
      const th = (i / lon) * TAU;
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

function roundedBoxData(lon = 16, lat = 12, k = 0.34) {
  const g = sphereGrid(lon, lat);
  const verts = g.verts.map((v) => {
    const m = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) || 1;
    return norm([v[0] / m, v[1] / m, v[2] / m]).map((x) => Math.sign(x) * Math.pow(Math.abs(x), k));
  });
  return { verts, faces: g.faces };
}

function crystalData(rng) {
  const sides = 9;
  const rings = [-1, -0.66, -0.12, 0.42, 0.78];
  const verts = [];
  const faces = [];
  rings.forEach((y, j) => {
    const rw = j === 0 || j === rings.length - 1 ? 0.52 : 0.96;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + j * 0.14 + (rng() - 0.5) * 0.14;
      const rr = rw * (0.82 + rng() * 0.26);
      verts.push([Math.cos(a) * rr * 0.82, y + (rng() - 0.5) * 0.07, Math.sin(a) * rr]);
    }
  });
  const top = verts.length;
  verts.push([0, 1.18, 0]);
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

function monolithData(rng) {
  const nx = 4, ny = 7;
  const verts = [];
  const uvs = [];
  const faces = [];
  const sides = [
    (u, v) => [u, v, 1],
    (u, v) => [1, v, -u],
    (u, v) => [-u, v, -1],
    (u, v) => [-1, v, u],
  ];
  const taper = (v) => 0.56 + 0.44 * Math.pow((1 - (v + 1) / 2), 0.72);
  sides.forEach((f, sIdx) => {
    const base = verts.length;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = (i / nx) * 2 - 1;
        const v = (j / ny) * 2 - 1;
        const p = f(u, v);
        const tp = taper(v);
        const jit = 0.014;
        verts.push([
          p[0] * tp * (1 + (rng() - 0.5) * jit),
          p[1] * 1.04 * (1 + (rng() - 0.5) * jit * 2),
          p[2] * tp * (1 + (rng() - 0.5) * jit),
        ]);
        // 각 면 정중앙에 룬 홈이 오도록 4분할 평면 UV 부여
        uvs.push([sIdx * 0.25 + (i / nx) * 0.25, j / ny]);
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
  });
  const top = verts.length;
  verts.push([0, 1.24, 0]);
  uvs.push([0.5, 1.0]);
  const bot = verts.length;
  verts.push([0, -1.04, 0]);
  uvs.push([0.5, 0.0]);
  for (let s = 0; s < 4; s++) {
    const base = s * (nx + 1) * (ny + 1);
    const a = base + ny * (nx + 1);
    const b = base + ny * (nx + 1) + nx;
    faces.push([top, a, b]);
    faces.push([bot, b, a]);
  }
  return { verts, uvs, faces };
}

function rockData(rng, subdiv = 1) {
  const g = icosphere(subdiv);
  const ox = rng() * 61.7, oy = rng() * 53.3, oz = rng() * 47.9;
  const sx = 0.98 + rng() * 0.12, sy = 0.82 + rng() * 0.12, sz = 0.92 + rng() * 0.14;
  const verts = g.verts.map((v) => {
    const n1 = fbm3(v[0] * 2.1 + ox, v[1] * 2.1 + oy, v[2] * 2.1 + oz, 3) - 0.5;
    const n2 = fbm3(v[0] * 5.4 + ox * 3.1, v[1] * 5.4 + oy * 1.7, v[2] * 5.4 + oz * 2.3, 2) - 0.5;
    const ridge = Math.abs(fbm3(v[0] * 3.2 + oy, v[1] * 3.2 + oz, v[2] * 3.2 + ox, 2) - 0.5);
    const r = 0.85 + n1 * 0.42 + n2 * 0.14 - ridge * 0.12;
    return [v[0] * r * 1.04 * sx, v[1] * r * 0.86 * sy, v[2] * r * sz];
  });
  return { verts, faces: g.faces };
}

export function buildMesh(shape, seed, rng) {
  const r = rng || (() => 0.5);
  let m;
  if (shape === 'vault') m = roundedBoxData(16, 12, 0.32);
  else if (shape === 'sphere') m = sphereGrid(18, 11);
  else if (shape === 'crystal') m = crystalData(r);
  else if (shape === 'monolith') m = monolithData(r);
  else m = rockData(r, 1);

  const faces = m.faces.map((idx) => {
    const p = idx.map((i) => m.verts[i]);
    let n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    const c = [0, 0, 0];
    for (const v of p) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; }
    c[0] /= p.length; c[1] /= p.length; c[2] /= p.length;
    if (dot(n, c) < 0) { idx = [...idx].reverse(); n = [-n[0], -n[1], -n[2]]; }
    const key = fbm3(n[0] * 3.3 + c[0] * 1.6 + 5.1, n[1] * 3.3 + c[1] * 1.6 + 9.4, n[2] * 3.3 + c[2] * 1.6 + 1.7, 2);
    return { i: idx, n, c, tone: key, jitter: r() };
  });
  return { verts: m.verts, faces, shape, id: seed, proj: m.verts.map(() => ({ x: 0, y: 0, z: 0 })) };
}

// ─────────────────────────────────────────────── Three.js BufferGeometry 변환기
function dataToGeometry(THREE, data, flat = true) {
  const positions = [];
  const uvs = [];
  const hasExplicitUV = Array.isArray(data.uvs);
  const pushTri = (a, b, c) => {
    const p0 = data.verts[a], p1 = data.verts[b], p2 = data.verts[c];
    const n = cross(sub(p1, p0), sub(p2, p0));
    const mid = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
    const flip = dot(n, mid) < 0;
    const idxs = flip ? [a, c, b] : [a, b, c];
    for (const idx of idxs) {
      const p = data.verts[idx];
      positions.push(p[0], p[1], p[2]);
      if (hasExplicitUV) {
        const uv = data.uvs[idx];
        uvs.push(uv[0], uv[1]);
      } else {
        const u = 0.5 + Math.atan2(p[2], p[0]) / TAU;
        const v = 0.5 + p[1] * 0.46;
        uvs.push(u, v);
      }
    }
  };
  for (const f of data.faces) {
    if (f.length === 3) {
      pushTri(f[0], f[1], f[2]);
    } else if (f.length === 4) {
      pushTri(f[0], f[1], f[2]);
      pushTri(f[0], f[2], f[3]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  if (!flat) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const l = Math.hypot(px, py, pz) || 1;
      const nx = nor.getX(i) * 0.55 + (px / l) * 0.45;
      const ny = nor.getY(i) * 0.55 + (py / l) * 0.45;
      const nz = nor.getZ(i) * 0.55 + (pz / l) * 0.45;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(i, nx / nl, ny / nl, nz / nl);
    }
    nor.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  return geo;
}

// ─────────────────────────────────────────────── 프로시저럴 PBR 텍스처 캐시
const texCache = new Map();

function makeCanvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  return c;
}

function heightToNormal(THREE, heightCanvas, strength = 2.4) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const dst = img.data;
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      dst[idx] = ((-dx / l) * 0.5 + 0.5) * 255;
      dst[idx + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      dst[idx + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function wrapTex(THREE, canvas, srgb = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function getTierTextures(THREE, shape) {
  if (texCache.has(shape)) return texCache.get(shape);
  const S = shape === 'rock' ? 256 : 512;
  const alb = makeCanvas(S), actx = alb.getContext('2d');
  const hgt = makeCanvas(S), hctx = hgt.getContext('2d');
  const rgh = makeCanvas(S), rctx = rgh.getContext('2d');
  const emi = makeCanvas(S), ectx = emi.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, S, S);

  if (shape === 'rock') {
    // 1티어: 어두운 초자연 현무암 + 틈새에서 새어 나오는 시안/골드 오파츠 에너지 균열
    const aImg = actx.createImageData(S, S);
    const hImg = hctx.createImageData(S, S);
    const rImg = rctx.createImageData(S, S);
    const eImg = ectx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const nx = Math.cos(u * TAU) * 2.6, ny = Math.sin(u * TAU) * 2.6;
        const nz = Math.cos(v * TAU) * 2.6, nw = Math.sin(v * TAU) * 2.6;
        const n1 = fbm3(nx + 4.1, ny + 7.2, nz + nw * 0.7 + 1.3, 4);
        const n2 = fbm3(nx * 3.2 + 11.4, ny * 3.2 + 2.7, nz * 3.2 + 5.9, 3);
        const cr = Math.abs(fbm3(nx * 2.2 + 2.1, nz * 2.2 + 8.3, ny * 2.2, 3) - 0.5);
        const fissure = cr < 0.032 ? Math.pow(1 - cr / 0.032, 1.8) : 0;
        const goldSpark = cr < 0.012 ? (1 - cr / 0.012) : 0;
        const hVal = Math.max(0, Math.min(1, n1 * 0.65 + n2 * 0.35 - fissure * 0.45));
        const idx = (y * S + x) * 4;
        const base = 18 + hVal * 34;
        aImg.data[idx] = Math.min(255, base * 0.85);
        aImg.data[idx + 1] = Math.min(255, base * 1.02);
        aImg.data[idx + 2] = Math.min(255, base * 1.24);
        aImg.data[idx + 3] = 255;

        const hv = (hVal * 255) | 0;
        hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hv;
        hImg.data[idx + 3] = 255;

        const rv = ((0.92 - n2 * 0.22 - fissure * 0.45) * 255) | 0;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = Math.max(45, Math.min(255, rv));
        rImg.data[idx + 3] = 255;

        // 틈새 내부 발광: 시안(#22f3ff) 코어 + 미세 골드(#ffd166)
        eImg.data[idx] = Math.min(255, (fissure * 34 + goldSpark * 220) | 0);
        eImg.data[idx + 1] = Math.min(255, (fissure * 238 + goldSpark * 190) | 0);
        eImg.data[idx + 2] = Math.min(255, (fissure * 255 + goldSpark * 60) | 0);
        eImg.data[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);
    ectx.putImageData(eImg, 0, 0);
  } else if (shape === 'vault') {
    // 2티어: 황동·강철 메탈릭 판재 + 리벳 + 용접 이음매
    actx.fillStyle = '#4e3518';
    actx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#5a5a5a';
    rctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 900; i++) {
      const y = Math.random() * S;
      const a = 0.035 + Math.random() * 0.06;
      actx.fillStyle = Math.random() > 0.5 ? `rgba(255,205,120,${a})` : `rgba(14,8,4,${a})`;
      actx.fillRect(0, y, S, 1 + Math.random() * 2);
      rctx.fillStyle = `rgba(${70 + (Math.random() * 55) | 0},${70 + (Math.random() * 55) | 0},${70 + (Math.random() * 55) | 0},0.25)`;
      rctx.fillRect(0, y, S, 2);
    }

    const cells = 4;
    const step = S / cells;
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const px = gx * step, py = gy * step;
        const steel = (gx + gy) % 2 === 1;
        actx.fillStyle = steel ? 'rgba(42,48,58,0.58)' : 'rgba(136,92,36,0.42)';
        actx.fillRect(px + 4, py + 4, step - 8, step - 8);
        actx.strokeStyle = '#120a04';
        actx.lineWidth = 6;
        actx.strokeRect(px + 1, py + 1, step - 2, step - 2);
        hctx.strokeStyle = '#0c0c0c';
        hctx.lineWidth = 7;
        hctx.strokeRect(px + 1, py + 1, step - 2, step - 2);
        rctx.strokeStyle = '#d4d4d4';
        rctx.lineWidth = 7;
        rctx.strokeRect(px + 1, py + 1, step - 2, step - 2);

        const inset = 16;
        const rivets = [
          [px + inset, py + inset], [px + step - inset, py + inset],
          [px + inset, py + step - inset], [px + step - inset, py + step - inset],
          [px + step * 0.5, py + inset], [px + step * 0.5, py + step - inset],
          [px + inset, py + step * 0.5], [px + step - inset, py + step * 0.5],
        ];
        for (const [rx, ry] of rivets) {
          const g = hctx.createRadialGradient(rx, ry, 0, rx, ry, 6.5);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.65, '#c8c8c8');
          g.addColorStop(1, '#505050');
          hctx.fillStyle = g;
          hctx.beginPath(); hctx.arc(rx, ry, 6.5, 0, TAU); hctx.fill();

          actx.fillStyle = '#cf9e4e';
          actx.beginPath(); actx.arc(rx, ry, 5, 0, TAU); actx.fill();
          actx.strokeStyle = '#1e1206';
          actx.lineWidth = 1.6;
          actx.stroke();

          rctx.fillStyle = '#2e2e2e';
          rctx.beginPath(); rctx.arc(rx, ry, 5, 0, TAU); rctx.fill();
        }
      }
    }
    ectx.strokeStyle = 'rgba(255,130,36,0.38)';
    ectx.lineWidth = 2;
    for (let g = 0; g <= cells; g++) {
      ectx.beginPath(); ectx.moveTo(0, g * step); ectx.lineTo(S, g * step); ectx.stroke();
      ectx.beginPath(); ectx.moveTo(g * step, 0); ectx.lineTo(g * step, S); ectx.stroke();
    }
  } else if (shape === 'sphere') {
    // 3티어: 티타늄 합금 외피 + 시안 플라즈마 슬릿
    actx.fillStyle = '#2d465a';
    actx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#404040';
    rctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 700; i++) {
      const y = Math.random() * S;
      actx.fillStyle = Math.random() > 0.5 ? 'rgba(175,220,255,0.05)' : 'rgba(8,16,24,0.08)';
      actx.fillRect(0, y, S, 1.5);
    }
    const rows = 4, cols = 6;
    for (let r = 0; r < rows; r++) {
      const y = (r / rows) * S;
      actx.fillStyle = '#0e1a24';
      actx.fillRect(0, y - 3, S, 6);
      hctx.fillStyle = '#181818';
      hctx.fillRect(0, y - 4, S, 8);
      if (r === 2) {
        ectx.fillStyle = '#5ee2ff';
        ectx.fillRect(0, y - 4, S, 8);
      }
    }
    for (let c = 0; c < cols; c++) {
      const x = (c / cols) * S;
      actx.fillStyle = '#12222e';
      actx.fillRect(x - 2, 0, 4, S);
      hctx.fillStyle = '#222222';
      hctx.fillRect(x - 3, 0, 6, S);
      ectx.fillStyle = 'rgba(100,228,255,0.48)';
      ectx.fillRect(x - 1.5, S * 0.25, 3, S * 0.5);
    }
  } else if (shape === 'crystal') {
    // 4티어: 짙은 유리질 흑요석 + 내부 마그마 균열 발광
    actx.fillStyle = '#170a10';
    actx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#222222';
    rctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 65; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const rad = 18 + Math.random() * 64;
      actx.strokeStyle = 'rgba(115,52,72,0.2)';
      actx.lineWidth = 1.5;
      actx.beginPath(); actx.arc(x, y, rad, Math.random() * TAU, Math.random() * TAU); actx.stroke();
      hctx.strokeStyle = 'rgba(195,195,195,0.22)';
      hctx.lineWidth = 2;
      hctx.beginPath(); hctx.arc(x, y, rad, 0, Math.PI * 0.8); hctx.stroke();
    }

    for (let v = 0; v < 14; v++) {
      let x = (v / 14) * S + (Math.random() - 0.5) * 30;
      let y = 0;
      ectx.beginPath();
      hctx.beginPath();
      rctx.beginPath();
      ectx.moveTo(x, y);
      hctx.moveTo(x, y);
      rctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        x += (Math.random() - 0.5) * 44;
        y += S / 12;
        ectx.lineTo(x, y);
        hctx.lineTo(x, y);
        rctx.lineTo(x, y);
      }
      ectx.strokeStyle = 'rgba(255,60,22,0.58)';
      ectx.lineWidth = 10;
      ectx.stroke();
      ectx.strokeStyle = '#ffbe64';
      ectx.lineWidth = 3.0;
      ectx.stroke();

      hctx.strokeStyle = '#141414';
      hctx.lineWidth = 6;
      hctx.stroke();

      rctx.strokeStyle = '#b0b0b0';
      rctx.lineWidth = 6;
      rctx.stroke();
    }
  } else {
    // 5티어(monolith): 다크 슬레이트 오파츠 석주 + 4면 정중앙 시안/골드 에너지 균열 룬
    actx.fillStyle = '#0f1828';
    actx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, S, S);
    rctx.fillStyle = '#444444';
    rctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 480; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const w = 14 + Math.random() * 54, h = 2 + Math.random() * 6;
      actx.fillStyle = Math.random() > 0.5 ? 'rgba(34,243,255,0.06)' : 'rgba(4,8,16,0.22)';
      actx.fillRect(x, y, w, h);
    }

    const RY = [0.14, 0.25, 0.35, 0.47, 0.59, 0.71, 0.83];
    const RW = [0.36, 0.22, 0.44, 0.28, 0.40, 0.24, 0.32];
    const RO = [-0.08, 0.06, -0.03, 0.09, -0.06, 0.04, -0.02];
    for (let face = 0; face < 4; face++) {
      const fw = S / 4;
      const fx = face * fw;
      const cx = fx + fw * 0.5;

      actx.strokeStyle = 'rgba(4,8,16,0.85)';
      actx.lineWidth = 5;
      actx.strokeRect(fx + 2, 2, fw - 4, S - 4);

      hctx.strokeStyle = '#101010';
      hctx.lineWidth = 7;
      hctx.beginPath(); hctx.moveTo(cx, S * 0.07); hctx.lineTo(cx, S * 0.93); hctx.stroke();

      // 중심 에너지 균열 (시안 외곽 + 골드-화이트 코어)
      ectx.strokeStyle = 'rgba(34,243,255,0.62)';
      ectx.lineWidth = 9;
      ectx.beginPath(); ectx.moveTo(cx, S * 0.07); ectx.lineTo(cx, S * 0.93); ectx.stroke();
      ectx.strokeStyle = '#ffe9a8';
      ectx.lineWidth = 2.4;
      ectx.stroke();

      for (let i = 0; i < RY.length; i++) {
        const y = S * RY[i];
        const hw = fw * RW[i] * 0.54;
        const ox = fw * RO[i];
        hctx.lineWidth = 4;
        hctx.beginPath(); hctx.moveTo(cx - hw + ox, y); hctx.lineTo(cx + hw + ox, y); hctx.stroke();

        ectx.strokeStyle = 'rgba(34,243,255,0.68)';
        ectx.lineWidth = 4.2;
        ectx.beginPath(); ectx.moveTo(cx - hw + ox, y); ectx.lineTo(cx + hw + ox, y); ectx.stroke();
        ectx.strokeStyle = '#e8fcff';
        ectx.lineWidth = 1.4;
        ectx.stroke();
      }
    }
  }

  const maps = {
    map: wrapTex(THREE, alb, true),
    normalMap: heightToNormal(THREE, hgt, shape === 'rock' ? 3.4 : 2.3),
    roughnessMap: wrapTex(THREE, rgh, false),
    emissiveMap: wrapTex(THREE, emi, true),
  };
  texCache.set(shape, maps);
  return maps;
}

// ─────────────────────────────────────────────── 5티어 PBR 3D 보스 조립기
export function buildBoss3D(THREE, tier, seed, rng) {
  const r = rng || (() => 0.5);
  const shape = tier.shape || 'rock';
  const maps = getTierTextures(THREE, shape);

  const group = new THREE.Group();
  const disposablesGeo = [];
  const disposablesMat = [];
  const materials = [];
  const armorPlates = [];
  const gyroRings = [];
  const orbitShards = [];
  const steamNozzles = [];
  let innerCore = null;
  let footRing = null;
  let hitMesh = null;

  const trackGeo = (g) => { disposablesGeo.push(g); return g; };
  const trackMat = (m) => { disposablesMat.push(m); materials.push(m); return m; };

  if (shape === 'rock') {
    // ── 1티어: 잔해 덩어리 (어두운 현무암 오파츠 + 틈새 시안/골드 에너지 균열)
    const data = rockData(r, 2);
    const geo = trackGeo(dataToGeometry(THREE, data, true));
    const mat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4d6078'),
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: maps.roughnessMap,
      roughness: 0.86,
      metalness: 0.24,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: maps.emissiveMap,
      emissiveIntensity: 0.95,
      flatShading: true,
    }));
    hitMesh = new THREE.Mesh(geo, mat);
    hitMesh.castShadow = true;
    hitMesh.receiveShadow = true;
    group.add(hitMesh);

    // 암석 틈새에 박힌 시안 에너지 광석 결정
    const oreMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d3548'),
      roughness: 0.28,
      metalness: 0.82,
      emissive: new THREE.Color('#22f3ff'),
      emissiveIntensity: 0.72,
      flatShading: true,
    }));
    const oreGeo = trackGeo(new THREE.OctahedronGeometry(0.105, 0));
    for (let i = 0; i < 7; i++) {
      const th = r() * TAU;
      const ph = (r() - 0.5) * 1.3;
      const dir = new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph));
      const m = new THREE.Mesh(oreGeo, oreMat);
      m.position.copy(dir).multiplyScalar(0.72 + r() * 0.11);
      m.scale.set(0.55 + r() * 0.45, 0.85 + r() * 0.65, 0.55 + r() * 0.45);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      group.add(m);
    }

    // 주위를 떠도는 잔해 조각 4개
    const debGeo = trackGeo(new THREE.DodecahedronGeometry(0.075, 0));
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(debGeo, mat);
      m.scale.set(0.8 + r() * 0.6, 0.5 + r() * 0.5, 0.7 + r() * 0.5);
      group.add(m);
      orbitShards.push({
        mesh: m, a: r() * TAU, r: 1.24 + r() * 0.24, y: (r() - 0.5) * 0.65,
        sp: (0.28 + r() * 0.24) * (i % 2 ? 1 : -1), tilt: r() * TAU,
      });
    }
  } else if (shape === 'vault') {
    // ── 2티어: 증기 금고 (강철·황동 메탈릭 코어 + 탈락형 3D 장갑판 + 증기 파이프 + 압력 게이지)
    const data = roundedBoxData(18, 12, 0.32);
    const geo = trackGeo(dataToGeometry(THREE, data, false));
    const bodyMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b68646'),
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: maps.roughnessMap,
      roughness: 0.36,
      metalness: 0.84,
      emissive: new THREE.Color('#ff7a1c'),
      emissiveMap: maps.emissiveMap,
      emissiveIntensity: 0.32,
    }));
    hitMesh = new THREE.Mesh(geo, bodyMat);
    hitMesh.castShadow = true;
    hitMesh.receiveShadow = true;
    group.add(hitMesh);

    const coreGeo = trackGeo(new THREE.SphereGeometry(0.66, 18, 14));
    const coreMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff9d3b'),
      emissive: new THREE.Color('#ff6216'),
      emissiveIntensity: 1.4,
      roughness: 0.4,
    }));
    innerCore = new THREE.Mesh(coreGeo, coreMat);
    group.add(innerCore);

    const plateMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#74552e'),
      map: maps.map,
      normalMap: maps.normalMap,
      roughness: 0.34,
      metalness: 0.86,
      emissive: new THREE.Color('#240e04'),
      emissiveIntensity: 0.0,
    }));
    const plateGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.44, 0.1));
    const rivetGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 6));
    const brassMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dba858'),
      roughness: 0.26,
      metalness: 0.9,
    }));

    const plateSpecs = [
      { p: [-0.42, 0.42, 0.86], rot: [0, 0, 0] },
      { p: [0.42, 0.42, 0.86], rot: [0, 0, 0] },
      { p: [-0.42, -0.42, 0.86], rot: [0, 0, 0] },
      { p: [0.42, -0.42, 0.86], rot: [0, 0, 0] },
      { p: [-0.94, 0.32, 0.24], rot: [0, -Math.PI / 2, 0] },
      { p: [0.94, 0.32, 0.24], rot: [0, Math.PI / 2, 0] },
      { p: [-0.94, -0.32, 0.24], rot: [0, -Math.PI / 2, 0] },
      { p: [0.94, -0.32, 0.24], rot: [0, Math.PI / 2, 0] },
    ];
    for (const sp of plateSpecs) {
      const pGrp = new THREE.Group();
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.castShadow = true;
      pGrp.add(plate);
      for (const sx of [-0.21, 0.21]) {
        for (const sy of [-0.15, 0.15]) {
          const rv = new THREE.Mesh(rivetGeo, brassMat);
          rv.position.set(sx, sy, 0.055);
          pGrp.add(rv);
        }
      }
      pGrp.position.set(sp.p[0], sp.p[1], sp.p[2]);
      pGrp.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
      group.add(pGrp);
      armorPlates.push({
        mesh: pGrp,
        detached: false,
        homePos: pGrp.position.clone(),
        homeRot: pGrp.rotation.clone(),
      });
    }

    const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 1.38, 12));
    const flangeGeo = trackGeo(new THREE.CylinderGeometry(0.115, 0.115, 0.08, 12));
    for (const side of [-1, 1]) {
      const pipe = new THREE.Mesh(pipeGeo, brassMat);
      pipe.position.set(side * 0.98, 0.05, -0.18);
      group.add(pipe);
      for (const fy of [-0.45, 0.05, 0.55]) {
        const fl = new THREE.Mesh(flangeGeo, brassMat);
        fl.position.set(side * 0.98, fy, -0.18);
        group.add(fl);
      }
      steamNozzles.push(new THREE.Vector3(side * 0.98, 0.76, -0.18));
    }

    const dialGroup = new THREE.Group();
    dialGroup.position.set(0, 0, 0.95);
    const bezelGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.055, 12, 28));
    const bezel = new THREE.Mesh(bezelGeo, brassMat);
    dialGroup.add(bezel);
    const glassGeo = trackGeo(new THREE.CircleGeometry(0.28, 24));
    const glassMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffbe64'),
      emissive: new THREE.Color('#ff7a20'),
      emissiveIntensity: 0.92,
      roughness: 0.18,
      metalness: 0.15,
    }));
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.z = -0.02;
    dialGroup.add(glass);

    const wheelHub = new THREE.Group();
    const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 8));
    for (let i = 0; i < 3; i++) {
      const spk = new THREE.Mesh(spokeGeo, brassMat);
      spk.rotation.z = (i / 3) * Math.PI;
      wheelHub.add(spk);
    }
    const centerCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.09, 0.08, 12)), brassMat);
    centerCap.rotation.x = Math.PI / 2;
    wheelHub.add(centerCap);
    wheelHub.position.z = 0.03;
    dialGroup.add(wheelHub);
    group.add(dialGroup);
    gyroRings.push(wheelHub);
  } else if (shape === 'sphere') {
    // ── 3티어: 티타늄 융합로 (티타늄 외피 + 내부 발광 플라즈마 코어 + 3중 회전 자이로 링)
    const shellGeo = trackGeo(new THREE.IcosahedronGeometry(0.84, 3));
    const shellMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a809c'),
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: maps.roughnessMap,
      roughness: 0.24,
      metalness: 0.9,
      emissive: new THREE.Color('#42dcff'),
      emissiveMap: maps.emissiveMap,
      emissiveIntensity: 1.05,
    }));
    hitMesh = new THREE.Mesh(shellGeo, shellMat);
    hitMesh.castShadow = true;
    hitMesh.receiveShadow = true;
    group.add(hitMesh);

    const coreGeo = trackGeo(new THREE.SphereGeometry(0.54, 24, 18));
    const coreMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b6f2ff'),
      emissive: new THREE.Color('#4ce2ff'),
      emissiveIntensity: 1.8,
      roughness: 0.12,
    }));
    innerCore = new THREE.Mesh(coreGeo, coreMat);
    group.add(innerCore);

    const lensMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ccf6ff'),
      emissive: new THREE.Color('#4edfff'),
      emissiveIntensity: 1.45,
      roughness: 0.1,
      metalness: 0.1,
    }));
    const lensRingMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#86a6be'),
      roughness: 0.22,
      metalness: 0.94,
    }));
    const lensGeo = trackGeo(new THREE.SphereGeometry(0.25, 18, 12));
    const collarGeo = trackGeo(new THREE.TorusGeometry(0.27, 0.045, 12, 28));
    for (const sz of [0.76, -0.76]) {
      const l = new THREE.Mesh(lensGeo, lensMat);
      l.scale.set(1, 1, 0.35);
      l.position.z = sz;
      group.add(l);
      const col = new THREE.Mesh(collarGeo, lensRingMat);
      col.position.z = sz;
      group.add(col);
    }

    const ringConfigs = [
      { rad: 1.14, tube: 0.042, rot: [Math.PI * 0.42, 0.1, 0], em: '#5ce4ff' },
      { rad: 1.24, tube: 0.032, rot: [-Math.PI * 0.32, 0.5, 0.4], em: '#9d8bff' },
      { rad: 1.02, tube: 0.026, rot: [0.22, -0.4, Math.PI * 0.35], em: '#8eeeff' },
    ];
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.068, 0));
    for (const cfg of ringConfigs) {
      const rGrp = new THREE.Group();
      const ringMat = trackMat(new THREE.MeshStandardMaterial({
        color: new THREE.Color('#6f96b2'),
        roughness: 0.22,
        metalness: 0.92,
        emissive: new THREE.Color(cfg.em),
        emissiveIntensity: 0.32,
      }));
      const rMesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(cfg.rad, cfg.tube, 14, 56)), ringMat);
      rGrp.add(rMesh);

      const nodeMat = trackMat(new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        emissive: new THREE.Color(cfg.em),
        emissiveIntensity: 1.6,
      }));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU;
        const nd = new THREE.Mesh(nodeGeo, nodeMat);
        nd.position.set(Math.cos(a) * cfg.rad, Math.sin(a) * cfg.rad, 0);
        rGrp.add(nd);
      }
      rGrp.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      group.add(rGrp);
      gyroRings.push(rGrp);
    }
  } else if (shape === 'crystal') {
    // ── 4티어: 흑요석 거신 (고광택 유리질 흑요석 Clearcoat + 내부 마그마 균열 발광)
    const data = crystalData(r);
    const geo = trackGeo(dataToGeometry(THREE, data, true));
    const obsMat = trackMat(new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#240f18'),
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: maps.roughnessMap,
      roughness: 0.14,
      metalness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
      emissive: new THREE.Color('#ff551c'),
      emissiveMap: maps.emissiveMap,
      emissiveIntensity: 1.25,
      flatShading: true,
    }));
    hitMesh = new THREE.Mesh(geo, obsMat);
    hitMesh.castShadow = true;
    hitMesh.receiveShadow = true;
    group.add(hitMesh);

    const coreGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 1));
    const coreMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffaa55'),
      emissive: new THREE.Color('#ff4d18'),
      emissiveIntensity: 1.9,
    }));
    innerCore = new THREE.Mesh(coreGeo, coreMat);
    group.add(innerCore);

    const spikeGeo = trackGeo(new THREE.ConeGeometry(0.22, 0.85, 5));
    const spikes = [
      { p: [-0.52, 0.34, 0.16], r: [0.15, 0, 0.62], s: 0.9 },
      { p: [0.54, 0.26, -0.14], r: [-0.18, 0, -0.58], s: 0.95 },
      { p: [-0.36, -0.45, 0.38], r: [0.45, 0.2, 0.45], s: 0.7 },
      { p: [0.4, -0.38, -0.34], r: [-0.42, -0.2, -0.48], s: 0.72 },
    ];
    for (const sp of spikes) {
      const m = new THREE.Mesh(spikeGeo, obsMat);
      m.position.set(sp.p[0], sp.p[1], sp.p[2]);
      m.rotation.set(sp.r[0], sp.r[1], sp.r[2]);
      m.scale.setScalar(sp.s);
      m.castShadow = true;
      group.add(m);
    }

    const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(shardGeo, obsMat);
      m.scale.set(0.55, 1.45, 0.55);
      group.add(m);
      orbitShards.push({
        mesh: m, a: (i / 5) * TAU + r(), r: 1.18 + r() * 0.26, y: (r() - 0.5) * 0.9,
        sp: (0.35 + r() * 0.3) * (i % 2 ? 1 : -1), tilt: r() * TAU,
      });
    }
  } else {
    // ── 5티어: 공허 모노리스 (초자연 오파츠 석주 + 4면 정중앙 시안/골드 룬 + 궤도 파편 + 시안 결계)
    const data = monolithData(r);
    const geo = trackGeo(dataToGeometry(THREE, data, true));
    const monoMat = trackMat(new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#19253a'),
      map: maps.map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: maps.roughnessMap,
      roughness: 0.44,
      metalness: 0.38,
      clearcoat: 0.28,
      clearcoatRoughness: 0.28,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: maps.emissiveMap,
      emissiveIntensity: 0.95,
      flatShading: true,
    }));
    hitMesh = new THREE.Mesh(geo, monoMat);
    hitMesh.castShadow = true;
    hitMesh.receiveShadow = true;
    group.add(hitMesh);

    const apexGeo = trackGeo(new THREE.OctahedronGeometry(0.13, 0));
    const apexMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e6fcff'),
      emissive: new THREE.Color('#22f3ff'),
      emissiveIntensity: 1.35,
      roughness: 0.12,
    }));
    innerCore = new THREE.Mesh(apexGeo, apexMat);
    innerCore.position.set(0, 1.38, 0);
    group.add(innerCore);

    const runeShardGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.26, 0.055));
    const runeShardMat = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color('#152236'),
      roughness: 0.32,
      metalness: 0.72,
      emissive: new THREE.Color('#22f3ff'),
      emissiveIntensity: 0.65,
    }));
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(runeShardGeo, runeShardMat);
      group.add(m);
      orbitShards.push({
        mesh: m, a: (i / 7) * TAU, r: 1.32 + (i % 3) * 0.18, y: ((i / 6) - 0.5) * 1.45,
        sp: (0.42 + (i % 3) * 0.12) * (i % 2 ? 1 : -1), tilt: (r() - 0.5) * 0.7,
      });
    }

    const footGrp = new THREE.Group();
    const fMat = trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color('#22f3ff'),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    const ring1 = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.12, 1.19, 48)), fMat);
    ring1.rotation.x = -Math.PI / 2;
    footGrp.add(ring1);
    const ring2 = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.36, 1.4, 48)), fMat);
    ring2.rotation.x = -Math.PI / 2;
    footGrp.add(ring2);
    footGrp.position.y = -1.04;
    group.add(footGrp);
    footRing = footGrp;
  }

  return {
    group,
    hitMesh,
    materials,
    armorPlates,
    gyroRings,
    innerCore,
    orbitShards,
    footRing,
    steamNozzles,
    shape,
    dispose() {
      for (const g of disposablesGeo) g.dispose();
      for (const m of disposablesMat) m.dispose();
    },
  };
}
