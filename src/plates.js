// 쓱싹 분류대 — 접시·그릇 렌더러 (v10.5)
// 좌·우 분류 베이(bay)를 스테이지 테마에 맞는 접시/그릇으로 그린다.
// 이 모듈은 '그림'만 담당한다 — 판정 좌표(bay.x/y/w/h)와 물리에는 손대지 않는다.
//
//   plates.js   : 접시 모양(패스) + 질감 + 광택 + 재질별 마감
//   render.js   : drawZones()에서 접시 캐시를 blit하고 순도 링만 매 프레임 덧그린다
//   ui.js       : 인트로 데모의 좌우 트레이를 같은 접시로 그린다
//
// 모든 접시는 box(베이 사각형)를 감싸도록 그려져, 알갱이가 접시 안에 담긴 것처럼 보인다.

const TAU = Math.PI * 2;

// ─────────────────────────────────────────────────────────── 재질별 스타일
// 스테이지 1~8 각 테마(원목·월넛·스틸·벨벳·공예·다도·보석·클린룸)의 색과
// 알갱이 팔레트 대비를 함께 계산해 고른 바닥색이다. (work/sfplate/contrast.py)
export const PLATE_STYLES = {
  // 1 · 렌틸콩/백미 — 크림 도자기 깊은 접시, 푸른 회청 유약 바닥
  s1: {
    kind: 'porcelain', shape: 'pill', round: 0.5, grow: 5, ears: true,
    rim: ['#fffdf6', '#f1e6d1', '#cfbb9a'], edge: 'rgba(122,92,58,0.42)',
    floor: ['#d3dcdc', '#b7c3c8', '#8fa2a8'], accent: 'rgba(74,116,140,0.50)',
    gloss: 0.55, speck: 'rgba(255,255,255,0.30)',
    tagBg: 'rgba(255,253,248,0.90)', tagInk: 'rgba(42,60,70,0.94)', tagInkSoft: 'rgba(42,60,70,0.62)', tagHalo: 'rgba(255,255,255,0.85)', tagTrack: 'rgba(42,60,70,0.42)',
  },
  // 2 · 원두/좁쌀 — 자작나무 림의 오벌 우드 트레이, 진한 월넛 바닥
  s2: {
    kind: 'wood', shape: 'oval', round: 0.5, grow: 5,
    rim: ['#f6e4c4', '#e3c79c', '#b98f5d'], edge: 'rgba(96,64,32,0.46)',
    floor: ['#b98a58', '#a97c50', '#7d5834'], accent: 'rgba(255,232,190,0.40)',
    gloss: 0.30, speck: 'rgba(86,54,24,0.16)',
    tagBg: 'rgba(255,248,234,0.90)', tagInk: 'rgba(56,36,16,0.95)', tagInkSoft: 'rgba(56,36,16,0.64)', tagHalo: 'rgba(255,248,232,0.85)', tagTrack: 'rgba(56,36,16,0.44)',
  },
  // 3 · 흑사/쇠구슬 — 육각 브러시드 스틸 접시, 건메탈 바닥
  s3: {
    kind: 'steel', shape: 'hex', round: 0.16, grow: 5,
    rim: ['#f4f9fc', '#c9d3da', '#8d9aa4'], edge: 'rgba(52,64,74,0.48)',
    floor: ['#9aa6af', '#7f8b95', '#5f6a74'], accent: 'rgba(226,242,255,0.34)',
    gloss: 0.62, speck: 'rgba(255,255,255,0.16)',
    tagBg: 'rgba(244,250,255,0.88)', tagInk: 'rgba(24,34,44,0.95)', tagInkSoft: 'rgba(24,34,44,0.62)', tagHalo: 'rgba(240,248,255,0.80)', tagTrack: 'rgba(24,34,44,0.46)',
  },
  // 4 · 자갈/원석/금 — 팔각 다크 슬레이트 접시 + 황동 테
  s4: {
    kind: 'slate', shape: 'oct', round: 0.2, grow: 5,
    rim: ['#f0d49a', '#c79c52', '#8a6427'], edge: 'rgba(48,34,20,0.55)',
    floor: ['#5b484c', '#4a3a3f', '#33282c'], accent: 'rgba(240,206,140,0.50)',
    gloss: 0.34, speck: 'rgba(255,236,200,0.10)',
    tagBg: 'rgba(250,246,238,0.90)', tagInk: 'rgba(48,32,22,0.96)', tagInkSoft: 'rgba(48,32,22,0.66)', tagHalo: 'rgba(255,255,255,0.85)', tagTrack: 'rgba(48,32,22,0.40)',
  },
  // 5 · 4색 공예 비즈 — 물결 림의 크림 에나멜 접시
  s5: {
    kind: 'enamel', shape: 'scallop', round: 0.5, grow: 5, lobes: 16,
    rim: ['#fffdf6', '#f6efdf', '#d8cbb2'], edge: 'rgba(120,104,74,0.40)',
    floor: ['#fbf6ea', '#f3ede0', '#ddd3c0'], accent: 'rgba(120,168,196,0.42)',
    gloss: 0.66, speck: 'rgba(150,140,110,0.10)',
    tagBg: 'rgba(255,255,251,0.90)', tagInk: 'rgba(64,54,36,0.95)', tagInkSoft: 'rgba(64,54,36,0.64)', tagHalo: 'rgba(255,255,255,0.85)', tagTrack: 'rgba(64,54,36,0.42)',
  },
  // 6 · 꽃잎/말차 — 꽃잎 림의 청자 다기 접시
  s6: {
    kind: 'celadon', shape: 'petal', round: 0.5, grow: 5, lobes: 8,
    rim: ['#e8f4ea', '#bcd8c2', '#7fa38a'], edge: 'rgba(56,86,68,0.44)',
    floor: ['#e0efe0', '#cfe0d0', '#a9c4ad'], accent: 'rgba(70,120,92,0.42)',
    gloss: 0.50, speck: 'rgba(255,255,255,0.18)',
    tagBg: 'rgba(249,255,250,0.90)', tagInk: 'rgba(28,54,40,0.95)', tagInkSoft: 'rgba(28,54,40,0.64)', tagHalo: 'rgba(255,255,255,0.85)', tagTrack: 'rgba(28,54,40,0.42)',
  },
  // 7 · 로열 보석 — 금테 두른 크리스탈 스퀘어 트레이
  s7: {
    kind: 'crystal', shape: 'squircle', round: 0.42, grow: 5,
    rim: ['#fdf2cf', '#e0be72', '#a67f34'], edge: 'rgba(58,44,24,0.50)',
    floor: ['#5d5480', '#4a4266', '#322c4a'], accent: 'rgba(246,224,160,0.55)',
    gloss: 0.72, speck: 'rgba(255,255,255,0.20)',
    tagBg: 'rgba(250,247,241,0.90)', tagInk: 'rgba(38,30,54,0.96)', tagInkSoft: 'rgba(38,30,54,0.66)', tagHalo: 'rgba(255,255,255,0.85)', tagTrack: 'rgba(38,30,54,0.40)',
  },
  // 8 · 나노칩 클린룸 — 크롬 링의 백자 웨이퍼 접시
  s8: {
    kind: 'frosted', shape: 'circle', round: 0.5, grow: 5, notches: true,
    rim: ['#ffffff', '#dfeaf2', '#a7bccb'], edge: 'rgba(58,80,96,0.42)',
    floor: ['#f4fbff', '#dfeaf3', '#b3cadb'], accent: 'rgba(56,158,196,0.42)',
    gloss: 0.68, speck: 'rgba(120,170,200,0.10)',
    tagBg: 'rgba(250,255,255,0.90)', tagInk: 'rgba(22,44,58,0.95)', tagInkSoft: 'rgba(22,44,58,0.62)', tagHalo: 'rgba(255,255,255,0.90)', tagTrack: 'rgba(22,44,58,0.42)'
  }
};

export function plateStyle(stageKey) {
  return PLATE_STYLES[stageKey] || PLATE_STYLES.s1;
}

// ─────────────────────────────────────────────────────────────── 기본 패스
export function roundRectPath(g, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) * 0.5));
  g.beginPath();
  g.moveTo(x + rr, y);
  g.lineTo(x + w - rr, y);
  g.arcTo(x + w, y, x + w, y + rr, rr);
  g.lineTo(x + w, y + h - rr);
  g.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  g.lineTo(x + rr, y + h);
  g.arcTo(x, y + h, x, y + h - rr, rr);
  g.lineTo(x, y + rr);
  g.arcTo(x, y, x + rr, y, rr);
  g.closePath();
}

function ellipsePath(g, x, y, w, h) {
  g.beginPath();
  g.ellipse(x + w * 0.5, y + h * 0.5, w * 0.5, h * 0.5, 0, 0, TAU);
  g.closePath();
}

// 꼭짓점 목록을 부드러운 곡선으로 잇는다 (모서리 둥글림 = f)
function roundedPoly(g, pts, f) {
  const n = pts.length;
  if (n < 3) return;
  const k = Math.max(0.02, Math.min(0.48, f == null ? 0.2 : f));
  const at = (a, b) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  g.beginPath();
  const first = at(pts[0], pts[1]);
  g.moveTo(first[0], first[1]);
  for (let i = 1; i <= n; i++) {
    const corner = pts[i % n];
    const nxt = pts[(i + 1) % n];
    const end = at(corner, nxt);
    g.quadraticCurveTo(corner[0], corner[1], end[0], end[1]);
  }
  g.closePath();
}

// 물결/꽃잎 림 — 반경을 각도에 따라 출렁이게 한 닫힌 곡선
function wavyPath(g, x, y, w, h, lobes, amp, sharp) {
  const cx = x + w * 0.5, cy = y + h * 0.5;
  const rx = w * 0.5, ry = h * 0.5;
  const steps = Math.max(96, lobes * 16);
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    let m = Math.cos(lobes * a) * amp;
    if (sharp) m = Math.sign(m) * Math.pow(Math.abs(m), 0.72);
    const px = cx + Math.cos(a) * rx * (1 + m);
    const py = cy + Math.sin(a) * ry * (1 + m);
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
}

// 접시 모양 패스. box 를 넘으면 그 사각형을 감싸는 형태가 된다.
export function platePath(g, style, x, y, w, h) {
  const min = Math.min(w, h);
  switch (style.shape) {
    case 'circle': return ellipsePath(g, x, y, w, h);
    case 'oval':
    case 'pill': {
      const r = style.shape === 'pill' ? min * 0.5 : min * 0.5;
      return roundRectPath(g, x, y, w, h, r);
    }
    case 'squircle': return roundRectPath(g, x, y, w, h, min * style.round);
    case 'hex': {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * TAU;
        pts.push([x + w * 0.5 + Math.cos(a) * w * 0.5, y + h * 0.5 + Math.sin(a) * h * 0.5]);
      }
      return roundedPoly(g, pts, style.round);
    }
    case 'oct': {
      const pts = [];
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + Math.PI / 8 + (i / 8) * TAU;
        pts.push([x + w * 0.5 + Math.cos(a) * w * 0.5, y + h * 0.5 + Math.sin(a) * h * 0.5]);
      }
      return roundedPoly(g, pts, style.round);
    }
    case 'scallop': return wavyPath(g, x, y, w, h, style.lobes || 16, 0.034, false);
    case 'petal': return wavyPath(g, x, y, w, h, style.lobes || 8, 0.105, false);
    default: return ellipsePath(g, x, y, w, h);
  }
}

// 접시 모양의 '위에서 dy 만큼 내려온 지점'의 반폭(px).
// 이름표(plate tag)가 접시 실루엣 밖으로 삐져나오지 않도록 폭을 맞추는 데 쓴다.
export function plateHalfWidth(style, w, h, dy) {
  const rx = w * 0.5, ry = h * 0.5;
  const cy = dy - ry;               // 중심 기준 y (위가 음수)
  const k = Math.abs(cy) / ry;
  const ellipse = () => rx * Math.sqrt(Math.max(0, 1 - k * k));
  const roundRectHW = (r) => {
    const r0 = Math.min(r, rx, ry);
    const dx = Math.abs(cy) - (ry - r0);
    if (dx <= 0) return rx;
    if (dx >= r0) return rx - r0;
    return rx - r0 + Math.sqrt(Math.max(0, r0 * r0 - dx * dx));
  };
  const polyHW = (n, offset) => {
    // 정다각형(타원에 내접) 꼭짓점 사이를 선형 보간
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + offset + (i / n) * TAU;
      pts.push([Math.cos(a) * rx, Math.sin(a) * ry]);
    }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
      if (cy >= lo && cy <= hi) {
        const t = hi === lo ? 0 : (cy - lo) / (hi - lo);
        const x = a[0] + (b[0] - a[0]) * t;
        return Math.abs(x);
      }
    }
    return 0;
  };
  switch (style.shape) {
    case 'circle':
    case 'oval': return ellipse();
    case 'pill': return roundRectHW(Math.min(rx, ry));
    case 'squircle': return roundRectHW(Math.min(rx, ry) * style.round);
    case 'hex': return polyHW(6, 0);
    case 'oct': return polyHW(8, Math.PI / 8);
    case 'scallop': return ellipse() * 0.94;
    case 'petal': return ellipse() * 0.86;
    default: return ellipse();
  }
}

// ─────────────────────────────────────────────────────────────── 질감
function paintTexture(g, style, box, rimW) {
  const { x, y, w, h } = box;
  const kind = style.kind;
  const min = Math.min(w, h);
  g.save();
  g.clip();
  if (kind === 'wood') {
    // 결: 바닥을 따라 흐르는 나이테 + 결선
    const cx = x + w * 0.5, cy = y + h * 0.52;
    g.strokeStyle = 'rgba(74,46,20,0.10)';
    for (let i = 1; i <= 7; i++) {
      g.lineWidth = i % 3 === 0 ? 1.5 : 0.9;
      g.beginPath();
      g.ellipse(cx, cy, (w * 0.5) * (i / 7.5), (h * 0.5) * (i / 7.5), 0, 0, TAU);
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,232,196,0.12)';
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const yy = y + h * (0.16 + i * 0.17);
      g.beginPath();
      g.moveTo(x - 4, yy);
      g.bezierCurveTo(x + w * 0.35, yy - 5, x + w * 0.62, yy + 6, x + w + 4, yy - 2);
      g.stroke();
    }
  } else if (kind === 'steel') {
    // 브러시드: 접시 중심을 도는 가는 선
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      g.beginPath();
      g.moveTo(x + w * 0.5 + Math.cos(a) * min * 0.08, y + h * 0.5 + Math.sin(a) * min * 0.08);
      g.lineTo(x + w * 0.5 + Math.cos(a) * w * 0.62, y + h * 0.5 + Math.sin(a) * h * 0.62);
      g.stroke();
    }
    g.strokeStyle = 'rgba(24,32,40,0.10)';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + 0.12;
      g.beginPath();
      g.moveTo(x + w * 0.5 + Math.cos(a) * min * 0.1, y + h * 0.5 + Math.sin(a) * min * 0.1);
      g.lineTo(x + w * 0.5 + Math.cos(a) * w * 0.62, y + h * 0.5 + Math.sin(a) * h * 0.62);
      g.stroke();
    }
  } else if (kind === 'celadon') {
    // 청자 빙렬(균열) — 아주 옅은 그물
    g.strokeStyle = 'rgba(84,124,102,0.16)';
    g.lineWidth = 0.8;
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 26; i++) {
      let px = x + rnd() * w, py = y + rnd() * h;
      g.beginPath();
      g.moveTo(px, py);
      for (let k = 0; k < 3; k++) {
        px += (rnd() - 0.5) * min * 0.28;
        py += (rnd() - 0.5) * min * 0.28;
        g.lineTo(px, py);
      }
      g.stroke();
    }
  } else if (kind === 'slate') {
    // 슬레이트 미세 입자
    let seed = 31;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 90; i++) {
      const px = x + rnd() * w, py = y + rnd() * h;
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,244,220,0.09)' : 'rgba(0,0,0,0.12)';
      g.fillRect(px, py, 1.2, 1.2);
    }
  } else if (kind === 'crystal') {
    // 크리스탈 면: 안쪽으로 흐르는 삼각 패싯
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1;
    const cx = x + w * 0.5, cy = y + h * 0.5;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * min * 0.12, cy + Math.sin(a) * min * 0.12);
      g.lineTo(cx + Math.cos(a + 0.42) * w * 0.62, cy + Math.sin(a + 0.42) * h * 0.62);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.beginPath();
    g.moveTo(cx - w * 0.34, y + h * 0.12);
    g.lineTo(cx + w * 0.06, y + h * 0.02);
    g.lineTo(cx - w * 0.1, cy);
    g.closePath();
    g.fill();
  } else if (kind === 'frosted') {
    // 프로스트 유리: 아주 고운 알갱이 + 위쪽 반사
    let seed = 19;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 70; i++) {
      g.fillStyle = 'rgba(120,168,198,0.10)';
      g.fillRect(x + rnd() * w, y + rnd() * h, 1.4, 1.4);
    }
  } else if (kind === 'enamel') {
    // 에나멜: 옅은 반점 + 넓은 하이라이트
    let seed = 11;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 46; i++) {
      g.fillStyle = 'rgba(178,164,134,0.12)';
      g.beginPath();
      g.arc(x + rnd() * w, y + rnd() * h, 0.8 + rnd() * 1.4, 0, TAU);
      g.fill();
    }
  } else {
    // 도자기: 은은한 얼룩 (유약 흐름)
    const blobs = 7;
    for (let i = 0; i < blobs; i++) {
      const bx = x + w * (0.12 + 0.76 * ((i * 0.37) % 1));
      const by = y + h * (0.14 + 0.72 * ((i * 0.61) % 1));
      const rr = min * (0.16 + 0.11 * ((i * 0.43) % 1));
      const gr = g.createRadialGradient(bx, by, 0, bx, by, rr);
      gr.addColorStop(0, i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(40,66,80,0.07)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(bx, by, rr, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

// ─────────────────────────────────────────────────────────────── 접시 본체
// drawPlate(g, box, style, opts)
//   box   : 베이 사각형 (판정 영역) — 접시가 이 사각형을 감싸도록 그린다
//   opts  : { grow, rim }
export function drawPlate(g, box, style, opts) {
  const o = opts || {};
  const grow = o.grow == null ? style.grow : o.grow;
  const ox = box.x - grow, oy = box.y - grow, ow = box.w + grow * 2, oh = box.h + grow * 2;
  const min = Math.min(ow, oh);
  const rimW = o.rim == null ? Math.max(6, Math.min(16, min * 0.075)) : o.rim;
  const fx = ox + rimW, fy = oy + rimW, fw = ow - rimW * 2, fh = oh - rimW * 2;

  // 1) 바닥 그림자 — 접시가 테이블 위에 살짝 떠 있는 느낌
  g.save();
  g.shadowColor = 'rgba(52,34,16,0.42)';
  g.shadowBlur = Math.max(10, min * 0.085);
  g.shadowOffsetX = 1.5;
  g.shadowOffsetY = Math.max(6, min * 0.05);
  platePath(g, style, ox, oy + 1.5, ow, oh);
  g.fillStyle = 'rgba(52,38,22,0.62)';
  g.fill();
  g.restore();

  // 1b) 손잡이(귀) — 도자기 서빙 접시의 양옆 손잡이
  if (style.ears) {
    const eh = min * 0.20, ey = oy + oh * 0.5 - eh * 0.5, ew = Math.max(9, grow + min * 0.055);
    for (const side of [0, 1]) {
      const ex = side ? ox + ow - ew * 0.55 : ox - ew * 0.45;
      g.save();
      g.shadowColor = 'rgba(52,34,16,0.35)';
      g.shadowBlur = Math.max(6, min * 0.05);
      g.shadowOffsetY = Math.max(4, min * 0.03);
      roundRectPath(g, ex, ey, ew, eh, eh * 0.5);
      const eg = g.createLinearGradient(ex, ey, ex, ey + eh);
      eg.addColorStop(0, style.rim[0]);
      eg.addColorStop(0.6, style.rim[1]);
      eg.addColorStop(1, style.rim[2]);
      g.fillStyle = eg;
      g.fill();
      g.strokeStyle = style.edge;
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
  }

  // 2) 림(테두리) — 도톰한 두께. 위쪽 어깨가 밝고 아래쪽이 어둡다.
  g.save();
  platePath(g, style, ox, oy, ow, oh);
  const rg = g.createLinearGradient(ox, oy, ox + ow * 0.55, oy + oh);
  rg.addColorStop(0, style.rim[0]);
  rg.addColorStop(0.42, style.rim[1]);
  rg.addColorStop(1, style.rim[2]);
  g.fillStyle = rg;
  g.fill();
  // 바깥 실루엣: 왼쪽 위는 빛을 받고 오른쪽 아래는 그늘 — 접시가 떠 보이지 않게
  const eg = g.createLinearGradient(ox, oy, ox + ow, oy + oh);
  eg.addColorStop(0, 'rgba(255,255,255,0.55)');
  eg.addColorStop(0.45, style.edge);
  eg.addColorStop(1, 'rgba(30,20,10,0.42)');
  g.strokeStyle = eg;
  g.lineWidth = 1.8;
  g.stroke();
  // 림 안쪽 모서리의 밝은 선 (도자기 두께의 하이라이트)
  g.save();
  platePath(g, style, ox + 1.6, oy + 1.6, ow - 3.2, oh - 3.2);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 1.1;
  g.stroke();
  g.restore();
  g.restore();

  // 3) 안쪽 벽 — 림 안쪽으로 한 겹 어두운 그늘 (그릇의 두께)
  g.save();
  platePath(g, style, fx, fy, fw, fh);
  const wg = g.createLinearGradient(fx, fy, fx + fw * 0.8, fy + fh);
  wg.addColorStop(0, 'rgba(34,22,10,0.34)');
  wg.addColorStop(0.5, 'rgba(34,22,10,0.12)');
  wg.addColorStop(1, 'rgba(255,252,240,0.20)');
  g.fillStyle = wg;
  g.fill();
  g.restore();

  // 4) 바닥(안쪽) — 중심이 밝고 가장자리가 어두운 오목한 접시
  const ix = fx + rimW * 0.30, iy = fy + rimW * 0.30, iw = fw - rimW * 0.60, ih = fh - rimW * 0.60;
  g.save();
  platePath(g, style, ix, iy, iw, ih);
  const cgx = ix + iw * 0.40, cgy = iy + ih * 0.36;
  const fg = g.createRadialGradient(cgx, cgy, Math.min(iw, ih) * 0.05, ix + iw * 0.5, iy + ih * 0.5, Math.max(iw, ih) * 0.60);
  fg.addColorStop(0, style.floor[0]);
  fg.addColorStop(0.55, style.floor[1]);
  fg.addColorStop(1, style.floor[2]);
  g.fillStyle = fg;
  g.fill();

  // 질감 (바닥 안쪽에만)
  paintTexture(g, style, { x: ix, y: iy, w: iw, h: ih }, rimW);
  g.restore();

  // 5) 오목한 그릇 음영 — 위·왼쪽 벽은 그늘, 아래·오른쪽 벽은 반사광
  g.save();
  platePath(g, style, ix, iy, iw, ih);
  g.clip();
  const sg = g.createLinearGradient(ix, iy, ix + iw, iy + ih);
  sg.addColorStop(0, 'rgba(28,18,8,0.24)');
  sg.addColorStop(0.28, 'rgba(28,18,8,0.10)');
  sg.addColorStop(0.62, 'rgba(28,18,8,0)');
  sg.addColorStop(0.86, 'rgba(255,252,242,0.10)');
  sg.addColorStop(1, 'rgba(255,252,242,0.26)');
  g.fillStyle = sg;
  g.fillRect(ix, iy, iw, ih);
  // 바닥 가장자리 안쪽 그림자 — 그릇이 파인 느낌을 만든다
  g.strokeStyle = 'rgba(30,20,10,0.20)';
  g.lineWidth = Math.max(5, rimW * 1.1);
  platePath(g, style, ix + 1, iy + 1, iw - 2, ih - 2);
  g.stroke();
  g.restore();

  // 6) 유약/금속 광택 — 왼쪽 위에서 비스듬히 들어오는 빛
  if (style.gloss > 0) {
    g.save();
    platePath(g, style, ox, oy, ow, oh);
    g.clip();
    const gl = g.createLinearGradient(ox, oy, ox + ow * 0.42, oy + oh * 0.5);
    gl.addColorStop(0, 'rgba(255,255,255,' + (0.30 * style.gloss).toFixed(3) + ')');
    gl.addColorStop(0.55, 'rgba(255,255,255,' + (0.06 * style.gloss).toFixed(3) + ')');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.fillRect(ox, oy, ow, oh);
    // 얇은 하이라이트 아치 (림 위)
    g.strokeStyle = 'rgba(255,255,255,' + (0.60 * style.gloss).toFixed(3) + ')';
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(ox + ow * 0.46, oy + oh * 0.5, ow * 0.5 - 1.6, oh * 0.5 - 1.6, 0, Math.PI * 1.04, Math.PI * 1.58);
    g.stroke();
    // 짧은 반사 점 — 유약에 맺힌 빛
    g.strokeStyle = 'rgba(255,255,255,' + (0.45 * style.gloss).toFixed(3) + ')';
    g.lineWidth = 2.2;
    g.beginPath();
    g.ellipse(ox + ow * 0.44, oy + oh * 0.52, ow * 0.5 - rimW * 1.5, oh * 0.5 - rimW * 1.5, 0, Math.PI * 1.15, Math.PI * 1.38);
    g.stroke();
    g.restore();
  }

  // 7) 장식 링 (스테이지별 포인트 색)
  g.save();
  platePath(g, style, ix + rimW * 0.55, iy + rimW * 0.55, iw - rimW * 1.1, ih - rimW * 1.1);
  g.strokeStyle = style.accent;
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();

  // 8) 클린룸 접시의 크롬 클램프 (동서남북)
  if (style.notches) {
    g.save();
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + (i / 4) * TAU;
      const nx = ox + ow * 0.5 + Math.cos(a) * ow * 0.5;
      const ny = oy + oh * 0.5 + Math.sin(a) * oh * 0.5;
      g.save();
      g.translate(nx, ny);
      g.rotate(a + Math.PI / 2);
      roundRectPath(g, -rimW * 0.55, -rimW * 0.28, rimW * 1.1, rimW * 0.56, rimW * 0.28);
      const cg = g.createLinearGradient(-rimW, 0, rimW, 0);
      cg.addColorStop(0, '#fdfeff');
      cg.addColorStop(0.5, '#c9d8e2');
      cg.addColorStop(1, '#8ba0ae');
      g.fillStyle = cg;
      g.fill();
      g.strokeStyle = 'rgba(50,70,84,0.35)';
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  return { ox, oy, ow, oh, rimW, fx, fy, fw, fh, ix, iy, iw, ih };
}

// ─────────────────────────────────────────────────────────── 순도 링(동적)
// 접시 위에 지금 상태를 색으로 얹는다: A등급이면 금빛 테, 오염이면 붉은 김.
export function drawPlateTint(g, box, style, tint, purity, time) {
  const grow = style.grow;
  const ox = box.x - grow, oy = box.y - grow, ow = box.w + grow * 2, oh = box.h + grow * 2;
  const min = Math.min(ow, oh);
  const rimW = Math.max(5, Math.min(13, min * 0.055));
  const fx = ox + rimW * 0.6, fy = oy + rimW * 0.6, fw = ow - rimW * 1.2, fh = oh - rimW * 1.2;
  if (!tint) return;
  const warm = tint.key === 'clean' || tint.key === 'pure';
  const cont = tint.key === 'cont';
  g.save();
  platePath(g, style, fx, fy, fw, fh);
  g.strokeStyle = 'rgba(' + tint.rgb + ',' + (warm || cont ? Math.min(0.95, tint.a + 0.3) : tint.a) + ')';
  g.lineWidth = warm || cont ? 3.2 : 1.6;
  g.stroke();
  g.restore();
  if (warm || cont) {
    g.save();
    platePath(g, style, fx, fy, fw, fh);
    g.clip();
    const pulse = cont ? 0.55 + 0.45 * Math.sin((time || 0) * 4.2) : 0.6;
    const gr = g.createRadialGradient(fx + fw * 0.5, fy + fh * 0.5, Math.min(fw, fh) * 0.3, fx + fw * 0.5, fy + fh * 0.5, Math.max(fw, fh) * 0.66);
    gr.addColorStop(0, 'rgba(' + tint.rgb + ',0)');
    gr.addColorStop(1, 'rgba(' + tint.rgb + ',' + (cont ? 0.26 * pulse : 0.16) + ')');
    g.fillStyle = gr;
    g.fillRect(fx, fy, fw, fh);
    g.restore();
  }
}

// ─────────────────────────────────────────── 인트로 데모용 미니 접시
// ui.js의 작은 캔버스(약 380×170)에서 쓰는 축소판. 이름표는 그리지 않는다.
export function drawMiniPlate(g, x, y, w, h, key) {
  const style = plateStyle(key);
  // 데모는 항상 좌측 베이 기준 스타일 — 접시 실루엣만 보여 주면 된다
  g.save();
  const s = Object.assign({}, style, { grow: 2 });
  drawPlate(g, { x, y, w, h }, s, { grow: 2, rim: Math.max(2.2, Math.min(w, h) * 0.075) });
  g.restore();
}
