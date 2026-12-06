// MONOLITH BREAKER — 선 굵기 통일(1.75px) 브루탈리즘 SF 계측기 SVG 아이콘 라이브러리
// 시스템 이모지 사용 전면 금지 · 모든 UI/HUD/회로/설정은 이 모듈의 벡터 아이콘만 사용한다.

const PATHS = {
  blade:     '<path d="M19 5L9 15M19 5l-5 1-8 8 4 4 8-8 1-5zM6 18l-2 2M8 14l2 2"/>',
  accel:     '<path d="M5 7l5 5-5 5M12 7l5 5-5 5M19 6v12"/>',
  wave:      '<path d="M3 12h3l2-5 3 10 3-8 2 3h5"/>',
  multicut:  '<path d="M4 18L18 4M4 12L12 4M10 20L20 10"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  chain:     '<path d="M4 12h6M14 12h6M10 8l4 4-4 4M15 8l4 4-4 4"/>',
  cog:       '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  crit:      '<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z"/>',
  clock:     '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4"/>',
  credit:    '<rect x="4" y="6" width="16" height="12"/><path d="M4 10h16M8 14h3"/>',
  core:      '<polygon points="12,2 20,7 20,17 12,22 4,17 4,7"/><polygon points="12,7 16,9.5 16,14.5 12,17 8,14.5 8,9.5"/>',
  reset:     '<path d="M4 12a8 8 0 1 1 2.3 5.6"/><path d="M4 18v-5h5"/>',
  star:      '<polygon points="12,2.5 14.9,8.7 21.5,9.5 16.6,14.1 17.9,20.7 12,17.4 6.1,20.7 7.4,14.1 2.5,9.5 9.1,8.7"/>',
  triangle:  '<polygon points="12,3.5 21,19.5 3,19.5"/>',
  lightning: '<polygon points="13,2 4.5,13.5 11.5,13.5 10.5,22 19.5,10.5 12.5,10.5"/>',
  cross:     '<path d="M5 5l14 14M19 5L5 19"/>',
  circle:    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  lock:      '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  warn:      '<polygon points="12,3 22,20 2,20"/><path d="M12 9.5v4.5M12 17v.5"/>',
  shield:    '<path d="M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6l8-3z"/>',
  settings:  '<path d="M4 7h16M4 12h16M4 17h16"/><rect x="7" y="5" width="3" height="4" fill="currentColor"/><rect x="14" y="10" width="3" height="4" fill="currentColor"/><rect x="9" y="15" width="3" height="4" fill="currentColor"/>',
  terminal:  '<rect x="3" y="4" width="18" height="16"/><path d="M7 9l3 3-3 3M12 15h5"/>',
  export:    '<path d="M12 15V4M8 8l4-4 4 4M4 15v5h16v-5"/>',
  import:    '<path d="M12 4v11M8 11l4 4 4-4M4 15v5h16v-5"/>',
  trash:     '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  book:      '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 0-3 3V4z"/><path d="M8 8h6M8 12h6"/>',
  relic:     '<polygon points="12,3 21,12 12,21 3,12"/><rect x="9" y="9" width="6" height="6"/>',
  trial:     '<path d="M12 2l3 6 6 1-4.5 4.2L17.8 20 12 16.8 6.2 20l1.3-6.8L3 9l6-1z"/>',
  lab:       '<path d="M9 3h6M10 3v6l-5.5 9.5A1.5 1.5 0 0 0 5.8 21h12.4a1.5 1.5 0 0 0 1.3-2.5L14 9V3"/>',
  frost:     '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/>',
  flame:     '<path d="M12 3c3 4 6 6.5 6 11a6 6 0 1 1-12 0c0-2.5 1.2-4.6 3-6.5.2 2 1.2 3 2.5 3.5-.3-2.8.1-5.5.5-8z"/>',
  magnet:    '<path d="M6 4v8a6 6 0 0 0 12 0V4M6 8h3M15 8h3"/>',
  void:      '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16M4 12h16"/>',
  check:     '<path d="M4 12.5l5 5L20 6.5"/>',
  volumeOn:  '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a8.5 8.5 0 0 1 0 12"/>',
  volumeOff: '<polygon points="4,9 9,9 14,5 14,19 9,15 4,15"/><path d="M17 9l5 6M22 9l-5 6"/>',
  vcut:      '<polyline points="4.5,6 12,19 19.5,6"/>',
  zslash:    '<polyline points="5,5.5 19,5.5 5,18.5 19,18.5"/>',
  tristrike: '<polygon points="12,4 20.5,19 3.5,19"/>',
  timecross: '<polygon points="4.5,5.5 19.5,18.5 19.5,5.5 4.5,18.5"/>',
};

export function svgIcon(name, size = 16, cls = '') {
  const body = PATHS[name] || PATHS.crosshair;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${body}</svg>`;
}

/** 해체 기술 연구 개방 — 우측 인스펙터 청사진(정밀 횡단면 설계도) */
let bpUid = 0;
export function blueprintSvg(name = 'core', tone = '#7fe9ff') {
  const body = PATHS[name] || PATHS.crosshair;
  const uid = 'bp' + (++bpUid);
  const dim = (o) => `stroke="${tone}" stroke-opacity="${o}"`;
  const glyph = (s, dx, dy, op, w) =>
    `<g transform="translate(${260 + dx} ${172 + dy}) scale(${s}) translate(-12 -12)" fill="none" stroke="${tone}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="square" stroke-linejoin="miter">${body}</g>`;
  return `<svg class="bp-svg" viewBox="0 0 520 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <pattern id="${uid}g1" width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M10 0H0V10" fill="none" stroke="rgba(120,220,255,0.075)" stroke-width="0.5"/>
      </pattern>
      <pattern id="${uid}g2" width="50" height="50" patternUnits="userSpaceOnUse">
        <path d="M50 0H0V50" fill="none" stroke="rgba(120,220,255,0.13)" stroke-width="0.7"/>
      </pattern>
      <pattern id="${uid}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="${tone}" stroke-opacity="0.3" stroke-width="0.9"/>
      </pattern>
      <radialGradient id="${uid}r" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${tone}" stop-opacity="0.2"/>
        <stop offset="55%" stop-color="${tone}" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="${tone}" stop-opacity="0"/>
      </radialGradient>
      <filter id="${uid}f" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="2.6" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>

    <rect x="0" y="0" width="520" height="360" fill="url(#${uid}g1)"/>
    <rect x="0" y="0" width="520" height="360" fill="url(#${uid}g2)"/>
    <ellipse cx="260" cy="172" rx="215" ry="150" fill="url(#${uid}r)"/>

    <!-- 기준선 -->
    <g stroke="${tone}" stroke-opacity="0.18" stroke-width="0.8" stroke-dasharray="16 8 2 8">
      <line x1="24" y1="172" x2="496" y2="172"/>
      <line x1="260" y1="28" x2="260" y2="304"/>
    </g>

    <!-- 상단 눈금자 -->
    <g stroke="${tone}" stroke-opacity="0.3" stroke-width="0.8">
      <line x1="62" y1="34" x2="458" y2="34"/>
      <path d="M62 30v8M112 32v4M162 30v8M212 32v4M262 30v8M312 32v4M362 30v8M412 32v4M458 30v8"/>
    </g>

    <!-- 좌·우 결합 레일 횡단면 -->
    <g fill="none" stroke-linecap="square" stroke-linejoin="miter">
      <path d="M172 160H134v-20H78V118H62v108h16v-22h56v-20h38z" fill="url(#${uid}h)" ${dim('0.5')} stroke-width="1.2"/>
      <path d="M348 160H386v-20h56V118h16v108h-16v-22h-56v-20h-38z" fill="url(#${uid}h)" ${dim('0.5')} stroke-width="1.2"/>
      <path d="M172 160H134v-20H78V118H62M172 184H134v20H78v22H62" ${dim('0.28')} stroke-width="0.9"/>
      <path d="M348 160H386v-20h56V118h16M348 184H386v20h56v22h16" ${dim('0.28')} stroke-width="0.9"/>
      <g ${dim('0.45')} stroke-width="0.9">
        <circle cx="134" cy="150" r="2"/><circle cx="134" cy="194" r="2"/>
        <circle cx="78" cy="128" r="2"/><circle cx="78" cy="216" r="2"/>
        <circle cx="386" cy="150" r="2"/><circle cx="386" cy="194" r="2"/>
        <circle cx="442" cy="128" r="2"/><circle cx="442" cy="216" r="2"/>
      </g>
      <path d="M62 128v88M458 128v88" ${dim('0.3')} stroke-width="0.9" stroke-dasharray="4 3"/>
    </g>

    <!-- 코어 하우징: 동심 헥사곤 · 단면 해칭 · 볼트 -->
    <g fill="none" stroke-linejoin="miter">
      <polygon points="348,172 304,96 216,96 172,172 216,248 304,248" ${dim('0.5')} stroke-width="1.7"/>
      <polygon points="336,172 298,107 222,107 184,172 222,237 298,237" ${dim('0.9')} stroke-width="1.3"/>
      <polygon points="320,172 290,120 230,120 200,172 230,224 290,224" ${dim('0.5')} stroke-width="1"/>
      <polygon points="300,172 278,134 242,134 220,172 242,210 278,210" ${dim('0.32')} stroke-width="0.8" stroke-dasharray="5 4"/>
      <polygon points="260,172 336,172 298,237" fill="url(#${uid}h)" stroke="none"/>
      <polygon points="260,172 184,172 222,107" fill="url(#${uid}h)" stroke="none"/>
      <g fill="none" ${dim('0.5')} stroke-width="1">
        <circle cx="348" cy="172" r="3.2"/><circle cx="304" cy="96" r="3.2"/><circle cx="216" cy="96" r="3.2"/>
        <circle cx="172" cy="172" r="3.2"/><circle cx="216" cy="248" r="3.2"/><circle cx="304" cy="248" r="3.2"/>
      </g>
      <g ${dim('0.22')} stroke-width="0.7">
        <path d="M260 96v-14M260 248v14M172 172h-12M348 172h12"/>
      </g>
    </g>

    <!-- 아이콘 다층 와이어프레임 -->
    ${glyph(3.9, -7, 6, 0.15, 0.9)}
    ${glyph(2.9, 8, -6, 0.2, 0.9)}
    <g filter="url(#${uid}f)">${glyph(3.5, 0, 0, 0.98, 0.95)}</g>
    <g fill="none" ${dim('0.12')} stroke-width="0.8" stroke-dasharray="2 6">
      <circle cx="260" cy="172" r="116"/>
      <circle cx="260" cy="172" r="58"/>
    </g>

    <!-- 치수선 -->
    <g ${dim('0.4')} stroke-width="0.8" fill="none">
      <path d="M172 248v54M348 248v54M172 302h176"/>
      <path d="M172 298l7 4-7 4M348 298l-7 4 7 4" ${dim('0.8')}/>
    </g>
    <g fill="${tone}" fill-opacity="0.7" font-family="Chakra Petch, monospace" font-size="7" letter-spacing="0.6">
      <text x="260" y="292" text-anchor="middle">Ø 176.00</text>
    </g>

    <!-- 지시선 · 단면 표식 -->
    <g ${dim('0.5')} stroke-width="0.9" fill="none">
      <path d="M304 96l24-26h40"/>
      <circle cx="304" cy="96" r="2.2" fill="${tone}" fill-opacity="0.85" stroke="none"/>
      <path d="M216 248l-18 24h-42"/>
      <circle cx="216" cy="248" r="2.2" fill="${tone}" fill-opacity="0.85" stroke="none"/>
    </g>
    <g fill="${tone}" fill-opacity="0.7" font-family="Chakra Petch, monospace" font-size="6.4" letter-spacing="0.8">
      <text x="372" y="73">SEC A-01</text>
      <text x="152" y="275" text-anchor="end">CORE // MAIN</text>
    </g>
    <g ${dim('0.55')} stroke-width="0.9" fill="none">
      <path d="M246 40h-8M246 40v8M274 304h8M274 304v-8"/>
    </g>
  </svg>`;
}

/* ── 해체 기술 연구 개방: 실제 PNG 아트 에셋 매핑 (시트 → PIL 분할) ─────────────────
   노드 24종 → 아이콘 16종 중 의미가 맞는 것. qual(특성) 노드는 오렌지 글로우 아이콘,
   stat(수치) 노드는 시안 글로우 아이콘을 쓴다. */
const NODE_ART = {
  power: 3,             // 육각 코어
  n_power1: 1,          // 전술 단검
  n_power2: 6,          // 초월 번개 코어
  n_haste: 8,           // 시계/가속 기어
  n_iai: 4,             // 정밀 조준경
  n_iai_width: 13,      // 에너지 파형 (오렌지)
  n_multicut: 16,       // 폭발 탄두 (오렌지)
  e_weak_unlock: 15,    // 표적 크리티컬 (오렌지)
  e_crit_chance: 12,    // 정밀 그리드
  e_weak_mult: 9,       // 방패
  e_crit_mult: 10,      // 회로 칩
  e_crit_burst: 16,     // 폭발 탄두 (오렌지)
  e_weak_chain: 13,     // 에너지 파형 (오렌지)
  w_overkill_ratio: 2,  // 쌍검
  w_synergy: 13,        // 에너지 파형 (오렌지)
  w_overkill_decay: 11, // 자물쇠 문서
  w_rune_amp: 5,        // 충격파 파동
  w_stack_amp: 8,       // 시계/가속 기어
  w_auto_cutter: 14,    // 궤도 드론 (오렌지)
  s_greed: 7,           // 자금 코인/금고
  s_time: 8,            // 시계/가속 기어
  s_first_strike: 15,   // 표적 크리티컬 (오렌지)
  s_kill_time: 14,      // 궤도 드론 (오렌지)
  s_boss_bounty: 7,     // 자금 코인/금고
};

/** 아이콘 인덱스 → 청사진 인덱스 (칼날/코어/광학/코일/드론/기구) */
const BP_FOR_ART = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 3, 6: 1, 7: 6, 8: 6, 9: 2, 10: 2, 11: 6, 12: 3, 13: 4, 14: 5, 15: 3, 16: 1 };

const ART_V = '20261207v17';
const pad2 = (n) => String(n).padStart(2, '0');

/** 노드 내부 네온 아이콘 이미지 (순수 검은 배경은 CSS screen 블렌드로 소거) */
export function nodeArtHtml(nodeId) {
  const art = NODE_ART[nodeId];
  if (!art) return '';
  return `<img class="tg-img" src="./assets/ui/nodes/hi/icon_${pad2(art)}.png?v=${ART_V}" alt="" draggable="false" aria-hidden="true" />`;
}

/** 인스펙터 청사진 이미지 */
export function blueprintArtHtml(nodeId) {
  const art = NODE_ART[nodeId];
  const bp = BP_FOR_ART[art] || 2;
  return `<img class="bp-img" src="./assets/ui/blueprints/bp_${pad2(bp)}.png?v=${ART_V}" alt="" draggable="false" aria-hidden="true" />`;
}

/** 1획 직선 각진 검기 4종 전용 클린룸 엠블럼 */
export function patternEmblemSvg(id, color = '#ff5500', color2 = '#ff8a3d') {
  let shape = '';
  if (id === 'vcut' || id === 'circle') {
    shape = `
      <polyline points="22,26 50,76 78,26" stroke="${color}" stroke-width="4.2" fill="none" stroke-linejoin="miter"/>
      <circle cx="22" cy="26" r="3.4" fill="${color2}"/>
      <circle cx="50" cy="76" r="3.4" fill="${color2}"/>`;
  } else if (id === 'zslash' || id === 'triangle') {
    shape = `
      <polyline points="24,24 76,24 24,76 76,76" stroke="${color}" stroke-width="4.0" fill="none" stroke-linejoin="miter"/>
      <circle cx="24" cy="24" r="3.4" fill="${color2}"/>`;
  } else if (id === 'tristrike' || id === 'hourglass') {
    shape = `
      <polygon points="50,20 79,72 21,72" stroke="${color}" stroke-width="3.8" fill="none" stroke-linejoin="miter"/>
      <polygon points="50,33 67,65 33,65" stroke="${color2}" stroke-width="1.4" opacity="0.7" fill="none"/>
      <circle cx="50" cy="20" r="3.4" fill="${color2}"/>`;
  } else {
    shape = `
      <polygon points="24,22 76,22 24,78 76,78" stroke="${color}" stroke-width="3.6" fill="none" stroke-linejoin="miter"/>
      <circle cx="50" cy="50" r="4.2" fill="${color2}"/>
      <circle cx="24" cy="22" r="3.2" fill="${color2}"/>`;
  }
  return `<svg class="sk-emblem" viewBox="0 0 100 100" aria-hidden="true">
    <rect x="4" y="4" width="92" height="92" fill="#f7f9fc" stroke="#d0d7e2" stroke-width="2"/>
    <path d="M14 4h-10v10M86 4h10v10M14 96h-10v-10M86 96h10v-10" stroke="${color}" stroke-width="2.2" fill="none" opacity="0.9"/>
    <path d="M50 8v84M8 50h84" stroke="#dde3ec" stroke-width="1" opacity="0.8"/>
    ${shape}
  </svg>`;
}

/** 오파츠 장비 12종 공용 아트워크 렌더 (PNG 12종 전체 매핑 + SVG 폴백) */
export function relicArtHtml(relic, cls = 'ra-img') {
  if (relic && relic.icon) {
    return `<img class="${cls}" src="${relic.icon}?v=20261207v17" alt="${relic.kr}" draggable="false" />`;
  }
  const g = (relic && relic.glyph) || 'relic';
  const body = PATHS[g] || PATHS.relic;
  return `<div class="${cls} relic-svg-art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter">${body}</svg></div>`;
}
