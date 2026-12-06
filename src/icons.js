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

/** 해체 기술 연구 개방 — 우측 인스펙터 청사진(와이어프레임) 프리뷰 */
export function blueprintSvg(name = 'core', tone = '#7fe9ff') {
  const body = PATHS[name] || PATHS.crosshair;
  return `<svg class="bp-svg" viewBox="0 0 240 168" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs>
      <pattern id="bpGrid" width="12" height="12" patternUnits="userSpaceOnUse">
        <path d="M12 0H0V12" fill="none" stroke="rgba(120,220,255,0.10)" stroke-width="0.6"/>
      </pattern>
    </defs>
    <rect x="0" y="0" width="240" height="168" fill="url(#bpGrid)"/>
    <line x1="10" y1="84" x2="230" y2="84" stroke="rgba(120,220,255,0.26)" stroke-width="0.8" stroke-dasharray="7 5"/>
    <line x1="120" y1="8" x2="120" y2="162" stroke="rgba(120,220,255,0.18)" stroke-width="0.8" stroke-dasharray="7 5"/>
    <path d="M52 20H188" stroke="rgba(120,220,255,0.34)" stroke-width="0.8"/>
    <path d="M52 16v8M188 16v8" stroke="rgba(120,220,255,0.5)" stroke-width="0.9"/>
    <path d="M56 24l-5-7 5 7-5 7" fill="none" stroke="rgba(120,220,255,0.34)" stroke-width="0.8"/>
    <path d="M184 24l5-7-5 7 5 7" fill="none" stroke="rgba(120,220,255,0.34)" stroke-width="0.8"/>
    <g transform="translate(120 86) scale(5.4) translate(-12 -12)" fill="none" stroke="${tone}" stroke-width="1.05" stroke-linecap="square" stroke-linejoin="miter" opacity="0.96">${body}</g>
    <g fill="none" stroke="rgba(120,220,255,0.55)" stroke-width="0.9">
      <path d="M14 14h12M14 14v12M226 14h-12M226 14v12M14 154h12M14 154v-12M226 154h-12M226 154v-12"/>
    </g>
    <g fill="rgba(160,240,255,0.62)" font-family="Chakra Petch, monospace" font-size="5.4" letter-spacing="0.5">
      <text x="16" y="30">SCALE 1:1</text>
      <text x="16" y="146">UNIT // CUT-${String(name).toUpperCase().slice(0, 8)}</text>
      <text x="224" y="146" text-anchor="end">TOL ±0.02</text>
    </g>
    <circle cx="120" cy="86" r="3" fill="none" stroke="rgba(120,220,255,0.5)" stroke-width="0.8"/>
  </svg>`;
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
    return `<img class="${cls}" src="${relic.icon}?v=20261207v3" alt="${relic.kr}" draggable="false" />`;
  }
  const g = (relic && relic.glyph) || 'relic';
  const body = PATHS[g] || PATHS.relic;
  return `<div class="${cls} relic-svg-art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter">${body}</svg></div>`;
}
