// MONOLITH BREAKER — $1 Unistroke Recognizer (한 붓 그리기 4종 패턴 전용)
//
// 패턴 4단계 (한 붓 그리기 명확 분리):
//  1. circle    (○ 원형)     — 최저 난이도 · 기본 해금
//  2. triangle  (△ 삼각형)   — 중하 난이도 · 섹터 10 시련
//  3. hourglass (⧖ 모래시계) — 중상 난이도 · 섹터 20 시련 (X 감성 한 붓 대체)
//  4. star      (★ 오각별)   — 최종 필살기 · 섹터 30 시련
//
// · 시계/반시계 방향 + 주요 시작 꼭짓점 변형 템플릿 전수 등록
// · 황금분할 각도 탐색([-45°, +45°]) + 직선 참격 오인식 차단 가드

const NUM_POINTS = 48;
const SQUARE_SIZE = 250;
const HALF_DIAGONAL = 0.5 * Math.sqrt(SQUARE_SIZE * SQUARE_SIZE * 2);
const ANGLE_RANGE = Math.PI / 4; // ±45°
const ANGLE_PRECISION = (2 * Math.PI) / 180; // 2°
const PHI = 0.5 * (-1 + Math.sqrt(5)); // 황금비
const TAU = Math.PI * 2;

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function pathLength(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]);
  return d;
}

function resample(rawPts, n = NUM_POINTS) {
  const pts = rawPts.map((p) => ({ x: p.x, y: p.y }));
  const total = pathLength(pts);
  if (total < 1e-6) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
  const interval = total / (n - 1);
  let D = 0;
  const out = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (D + d >= interval) {
      const t = (interval - D) / Math.max(1e-6, d);
      const q = {
        x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x),
        y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y),
      };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  if (out.length > n) out.length = n;
  return out;
}

function centroid(pts) {
  let x = 0, y = 0;
  for (let i = 0; i < pts.length; i++) { x += pts[i].x; y += pts[i].y; }
  return { x: x / pts.length, y: y / pts.length };
}

function boundingBox(pts) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

function rotateBy(pts, radians) {
  const c = centroid(pts);
  const cos = Math.cos(radians), sin = Math.sin(radians);
  return pts.map((p) => {
    const dx = p.x - c.x, dy = p.y - c.y;
    return { x: dx * cos - dy * sin + c.x, y: dx * sin + dy * cos + c.y };
  });
}

function scaleTo(pts, size = SQUARE_SIZE) {
  const b = boundingBox(pts);
  const w = Math.max(1, b.w);
  const h = Math.max(1, b.h);
  // 과도한 비대칭 왜곡을 완화하면서도 대충 그린 도형을 관대하게 정규화
  const scaleX = size / w;
  const scaleY = size / h;
  return pts.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
}

function translateToOrigin(pts) {
  const c = centroid(pts);
  return pts.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
}

function normalizePoints(rawPts) {
  let pts = resample(rawPts, NUM_POINTS);
  const c = centroid(pts);
  const indAngle = Math.atan2(c.y - pts[0].y, c.x - pts[0].x);
  pts = rotateBy(pts, -indAngle);
  pts = scaleTo(pts, SQUARE_SIZE);
  pts = translateToOrigin(pts);
  return pts;
}

function pathDistance(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += dist(a[i], b[i]);
  return d / a.length;
}

function distanceAtAngle(pts, tmpl, radians) {
  return pathDistance(rotateBy(pts, radians), tmpl);
}

function distanceAtBestAngle(pts, tmpl) {
  let a = -ANGLE_RANGE;
  let b = ANGLE_RANGE;
  let x1 = PHI * a + (1 - PHI) * b;
  let f1 = distanceAtAngle(pts, tmpl, x1);
  let x2 = (1 - PHI) * a + PHI * b;
  let f2 = distanceAtAngle(pts, tmpl, x2);
  while (Math.abs(b - a) > ANGLE_PRECISION) {
    if (f1 < f2) {
      b = x2; x2 = x1; f2 = f1;
      x1 = PHI * a + (1 - PHI) * b;
      f1 = distanceAtAngle(pts, tmpl, x1);
    } else {
      a = x1; x1 = x2; f1 = f2;
      x2 = (1 - PHI) * a + PHI * b;
      f2 = distanceAtAngle(pts, tmpl, x2);
    }
  }
  return Math.min(f1, f2);
}

// ───────────────────────────────────────────────────────────── 템플릿 빌더 (CW/CCW + 시작 꼭짓점 변형 전수 등록)
function makeCirclePts(startDeg = 0, dir = 1, sweepDeg = 360) {
  const steps = 36;
  const pts = [];
  const sRad = (startDeg * Math.PI) / 180;
  const swRad = (sweepDeg * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const a = sRad + dir * (i / steps) * swRad;
    pts.push({ x: Math.cos(a) * 100, y: Math.sin(a) * 100 });
  }
  return pts;
}

function makeClosedPolyVariants(vertices, includeOpen = false) {
  const out = [];
  const n = vertices.length;
  for (let start = 0; start < n; start++) {
    // CW
    const cw = [];
    for (let i = 0; i <= n; i++) cw.push(vertices[(start + i) % n]);
    out.push(cw);
    // CCW
    const ccw = [];
    for (let i = 0; i <= n; i++) ccw.push(vertices[(start - i + n * 2) % n]);
    out.push(ccw);
    if (includeOpen && n >= 4) {
      out.push(cw.slice(0, n));
      out.push(ccw.slice(0, n));
    }
  }
  return out;
}

function buildTemplates() {
  const list = [];
  const add = (id, rawPts) => {
    list.push({ id, pts: normalizePoints(rawPts) });
  };

  // 1) circle (○): CW / CCW · 약간 덜 닫힌 원(310°) · 약간 겹친 원(405°)
  for (const dir of [1, -1]) {
    add('circle', makeCirclePts(0, dir, 360));
    add('circle', makeCirclePts(0, dir, 315));
    add('circle', makeCirclePts(0, dir, 405));
  }

  // 2) triangle (△ / ▽): 3 꼭짓점 × CW/CCW (정삼각 + 넓적한 삼각)
  const triUp = [
    { x: 0, y: -100 },
    { x: 96, y: 78 },
    { x: -96, y: 78 },
  ];
  const triDown = [
    { x: -96, y: -78 },
    { x: 96, y: -78 },
    { x: 0, y: 100 },
  ];
  for (const poly of makeClosedPolyVariants(triUp, false)) add('triangle', poly);
  for (const poly of makeClosedPolyVariants(triDown, false)) add('triangle', poly);

  // 3) hourglass (⧖ / ⋈ / 1획 X 감성): 상변→대각→하변→대각(닫힘/열림) + 가로 리본형
  const hgVert = [
    { x: -85, y: -100 },
    { x: 85, y: -100 },
    { x: -85, y: 100 },
    { x: 85, y: 100 },
  ];
  const hgHoriz = [
    { x: -100, y: -85 },
    { x: -100, y: 85 },
    { x: 100, y: -85 },
    { x: 100, y: 85 },
  ];
  for (const poly of makeClosedPolyVariants(hgVert, true)) add('hourglass', poly);
  for (const poly of makeClosedPolyVariants(hgHoriz, true)) add('hourglass', poly);

  // 4) star (★): 한 붓 오각별 5개 시작 꼭짓점 × CW/CCW (닫힘 + 끝부분 살짝 열림)
  const starVerts = [0, 2, 4, 1, 3].map((idx) => {
    const a = -Math.PI / 2 + (idx / 5) * TAU;
    return { x: Math.cos(a) * 100, y: Math.sin(a) * 100 };
  });
  for (const poly of makeClosedPolyVariants(starVerts, true)) add('star', poly);

  return list;
}

const TEMPLATES = buildTemplates();

// ───────────────────────────────────────────────────────────── 경량 기하 특징 (직선 거부 & 동점 타이브레이크)
function extractGeometryFeatures(pts) {
  const b = boundingBox(pts);
  const diag = Math.hypot(b.w, b.h);
  const totalLen = pathLength(pts);
  const p0 = pts[0], pN = pts[pts.length - 1];
  const endDist = dist(p0, pN);

  // 시작점-끝점 직선에서의 최대 수직 이탈 거리 (직선 참격 판별용)
  const dx = pN.x - p0.x, dy = pN.y - p0.y;
  const chordLen = Math.hypot(dx, dy);
  let maxDev = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const dev = chordLen > 1e-4
      ? Math.abs((pts[i].x - p0.x) * dy - (pts[i].y - p0.y) * dx) / chordLen
      : dist(p0, pts[i]);
    if (dev > maxDev) maxDev = dev;
  }

  // 단순화 폴리라인 기준 교차 수 · 급격한 방향 전환 수
  const simp = [pts[0]];
  const minStep = Math.max(12, diag * 0.11);
  for (let i = 1; i < pts.length; i++) {
    if (dist(pts[i], simp[simp.length - 1]) >= minStep) simp.push(pts[i]);
  }
  if (dist(pts[pts.length - 1], simp[simp.length - 1]) > 4) simp.push(pts[pts.length - 1]);

  let sharpTurns = 0;
  for (let i = 1; i < simp.length - 1; i++) {
    const v1x = simp[i].x - simp[i - 1].x, v1y = simp[i].y - simp[i - 1].y;
    const v2x = simp[i + 1].x - simp[i].x, v2y = simp[i + 1].y - simp[i].y;
    const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
    if (l1 < 6 || l2 < 6) continue;
    const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
    const ang = Math.acos(dot);
    if (ang > 0.95) sharpTurns++;
  }

  let intersections = 0;
  const segInter = (a, b2, c, d) => {
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return ccw(a, c, d) !== ccw(b2, c, d) && ccw(a, b2, c) !== ccw(a, b2, d);
  };
  for (let i = 0; i < simp.length - 3; i++) {
    for (let j = i + 2; j < simp.length - 1; j++) {
      // 닫힌 도형의 첫-끝 변 만남은 교차에서 제외
      if (i === 0 && j === simp.length - 2) continue;
      if (segInter(simp[i], simp[i + 1], simp[j], simp[j + 1])) intersections++;
    }
  }

  return {
    diag,
    totalLen,
    endDist,
    closedRatio: endDist / Math.max(1, diag),
    maxDevRatio: maxDev / Math.max(1, diag),
    straightness: endDist / Math.max(1, totalLen),
    sharpTurns,
    intersections,
  };
}

/**
 * $1 Unistroke Recognizer 메인 함수
 * @param {Array<{x:number,y:number}>} pts
 * @param {string|null} targetSkillId - 가이드 지정 시 해당 패턴만 관대 판정, null이면 4종 중 최적 패턴 자동 판별
 */
export function recognizeGesture(pts, targetSkillId = null) {
  if (!Array.isArray(pts) || pts.length < 4) {
    return { matched: false, reason: 'short', score: 0 };
  }
  const f = extractGeometryFeatures(pts);
  if (f.totalLen < 105 || f.diag < 44) {
    return { matched: false, reason: 'too_small', score: 0, totalLen: f.totalLen, diag: f.diag };
  }
  // 일반 직선 참격 오인식 차단 (클릭-드래그 베기와 명확 분리)
  if (f.maxDevRatio < 0.14 && f.straightness > 0.80) {
    return { matched: false, reason: 'straight_or_short', score: 0, ...f };
  }

  const cand = normalizePoints(pts);
  const bestById = { circle: 0, triangle: 0, hourglass: 0, star: 0 };

  for (let i = 0; i < TEMPLATES.length; i++) {
    const t = TEMPLATES[i];
    if (targetSkillId && t.id !== targetSkillId) continue;
    const d = distanceAtBestAngle(cand, t.pts);
    const score = 1 - d / HALF_DIAGONAL;
    if (score > bestById[t.id]) bestById[t.id] = score;
  }

  // 경량 위상 보정: 교차점이 있는 도형(모래시계/별)과 교차 없는 도형(원/삼각)의 미세 혼동 방지
  const adjusted = { ...bestById };
  if (f.intersections >= 2) {
    adjusted.star += 0.04;
    adjusted.circle -= 0.08;
    adjusted.triangle -= 0.06;
  } else if (f.intersections === 1) {
    adjusted.hourglass += 0.04;
    adjusted.circle -= 0.05;
  } else {
    // 자기 교차 0개
    if (f.closedRatio < 0.55) {
      if (f.sharpTurns >= 2 && f.sharpTurns <= 4) adjusted.triangle += 0.025;
      else if (f.sharpTurns <= 1) adjusted.circle += 0.025;
    }
    adjusted.star -= 0.05;
  }

  if (targetSkillId) {
    const sc = adjusted[targetSkillId] || 0;
    const rawSc = bestById[targetSkillId] || 0;
    // 가이드가 켜져 있을 때는 빠르게 대충 그려도 잘 인식되도록 관대한 임계치(0.56)
    const ok = Math.max(sc, rawSc) >= 0.56;
    return {
      matched: ok,
      skillId: targetSkillId,
      score: Math.max(sc, rawSc),
      reason: ok ? 'ok' : 'mismatch',
      ...f,
    };
  }

  // 자유 그리기: 4종 중 최고 점수 선택 (관대한 임계치 0.64)
  let bestId = null;
  let bestScore = -1;
  let secondScore = -1;
  for (const id of ['circle', 'triangle', 'hourglass', 'star']) {
    const sc = adjusted[id];
    if (sc > bestScore) {
      secondScore = bestScore;
      bestScore = sc;
      bestId = id;
    } else if (sc > secondScore) {
      secondScore = sc;
    }
  }

  const rawBest = bestId ? bestById[bestId] : 0;
  const threshold = (bestScore - secondScore >= 0.05) ? 0.62 : 0.66;
  if (bestId && Math.max(bestScore, rawBest) >= threshold) {
    return {
      matched: true,
      skillId: bestId,
      score: Math.max(bestScore, rawBest),
      scores: bestById,
      ...f,
    };
  }

  return {
    matched: false,
    reason: 'straight_or_short',
    score: Math.max(0, bestScore),
    scores: bestById,
    ...f,
  };
}
