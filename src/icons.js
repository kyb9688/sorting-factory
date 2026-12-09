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
  lockSolid: '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M7.5 10V8a4.5 4.5 0 0 1 9 0v2h1A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2.2 0h4.6V8a2.3 2.3 0 0 0-4.6 0zM12 13.2a1.6 1.6 0 0 0-.8 3v2.1h1.6v-2.1a1.6 1.6 0 0 0-.8-3z"/>',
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

export const ART_V = '20261210v47';

/* ── 해체 회로 아이콘 24종 ─────────────────────────────────────────────
   64×64, 중심(32,32) 대칭. 트리 노드와 오른쪽 설계도가 같은 그림을 쓴다.
   class f = 옅은 면, class s = 꽉 찬 면, class t = 가는 선 */
const NODE_ART = {
  // 중앙 절단 코어: 육각 하우징 + 조리개 날
  power: '<path class="f" d="M32 6 54.5 19v26L32 58 9.5 45V19z"/><path d="M32 6 54.5 19v26L32 58 9.5 45V19z"/><path class="t" d="M32 6v13M54.5 19 43.2 25.5M54.5 45 43.2 38.5M32 58V45M9.5 45l11.3-6.5M9.5 19l11.3 6.5"/><path d="M32 19 43.2 25.5v13L32 45l-11.2-6.5v-13z"/><circle class="s" cx="32" cy="32" r="5"/>',
  // 고출력 칼날: 전투 단검
  n_power1: '<g transform="rotate(45 32 32)"><path class="f" d="M32 2c5 5 7 11 7 18v18H25V20c0-7 2-13 7-18z"/><path d="M32 2c5 5 7 11 7 18v18H25V20c0-7 2-13 7-18z"/><path class="t" d="M32 10v28M35.5 22v12"/><path d="M19 38h26v5H19z"/><path d="M28 43h8v13h-8z"/><path class="t" d="M28 47.500h8M28 51.500h8"/><path d="M26.5 56h11v5h-11z"/></g>',
  // 초월 출력: 번개가 감긴 대검
  n_power2: '<path class="f" d="M32 3l6 8v31H26V11z"/><path d="M32 3l6 8v31H26V11z"/><path class="t" d="M32 12v30"/><path d="M18 42h28M32 42v17M27 59h10"/><path class="s" d="M14 8 6 24h6l-4 12 12-17h-7l6-11zM50 8l8 16h-6l4 12-12-17h7l-6-11z"/>',
  // 연속 참격: 세 줄기 초승달
  n_haste: '<path class="s" d="M5 34C14 18 32 8 54 7 37 14 24 23 5 34z"/><path class="s" d="M8 47C19 30 37 20 59 18 42 26 28 35 8 47z"/><path class="s" d="M15 57c10-14 25-22 43-26-14 8-25 16-43 26z"/>',
  // 중심 일섬: 과녁 한가운데를 지나는 한 획
  n_iai: '<circle class="f" cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="22"/><circle cx="32" cy="32" r="11"/><path class="t" d="M32 4v9M32 51v9M4 32h9M51 32h9"/><path class="s" d="M4 60 29.5 30.5 60 4 34.5 33.500z"/>',
  // 판정 확장: 가운데 획에서 양옆으로 넓어지는 범위
  n_iai_width: '<path class="f" d="M20 8h24v48H20z"/><path class="t" stroke-dasharray="4 4" d="M20 6v52M44 6v52"/><path class="s" d="M32 3l3.5 29L32 61l-3.5-29z"/><path d="M15 32H4M9.5 25 3 32l6.5 7M49 32h11M54.5 25l6.5 7-6.5 7"/>',
  // 다중 절단: 나란한 칼날 셋
  n_multicut: '<g transform="rotate(38 32 32)"><path class="f" d="M32 1l5 9v30H27V10z"/><path d="M32 1l5 9v30H27V10zM25 40h14M32 40v14"/><path d="M15 12l4 8v22h-8V20zM9.5 42h11M15 42v11M49 12l4 8v22h-8V20zM43.5 42h11M49 42v11"/></g>',
  // 약점 탐지: 레이더에 잡힌 표적
  e_weak_unlock: '<circle cx="32" cy="32" r="26"/><circle class="t" cx="32" cy="32" r="16"/><path class="f" d="M32 32 32 6a26 26 0 0 1 22.5 13z"/><path d="M32 32 54.5 19"/><path class="t" d="M32 6v52M6 32h52"/><path class="s" d="M42 34l7 7-7 7-7-7z"/>',
  // 급소 조준: 저격 조준경
  e_crit_chance: '<circle class="f" cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="20"/><path d="M32 3v18M32 43v18M3 32h18M43 32h18"/><path class="t" d="M27 15h10M27 49h10M15 27v10M49 27v10"/><circle class="s" cx="32" cy="32" r="4.5"/>',
  // 약점 증폭: 송곳에 깨진 방패
  e_weak_mult: '<path class="f" d="M32 5l22 8v17c0 14-9 23-22 29C19 53 10 44 10 30V13z"/><path d="M32 5l22 8v17c0 14-9 23-22 29C19 53 10 44 10 30V13z"/><path class="s" d="M32 12l6 17-6 9-6-9z"/><path d="M32 38l-5 6 6 5-3 8M26 29l-9-3-3 4M38 29l9-4 4 4"/>',
  // 치명 증폭: 칼날 별
  e_crit_mult: '<path class="f" d="M32 2l7 18 18-13-9 20 15 5-15 5 9 20-18-13-7 18-7-18L7 57l9-20-15-5 15-5L7 7l18 13z"/><path d="M32 2l7 18 18-13-9 20 15 5-15 5 9 20-18-13-7 18-7-18L7 57l9-20-15-5 15-5L7 7l18 13z"/><path stroke-width="4" d="M26.5 26.500l11 11M37.5 26.500l-11 11"/>',
  // 치명 파동: 폭심과 퍼지는 충격파
  e_crit_burst: '<path class="s" d="M32 17l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/><path d="M18.5 18.500a19 19 0 0 1 27 0M18.5 45.500a19 19 0 0 0 27 0"/><path d="M10 10a31 31 0 0 1 44 0M10 54a31 31 0 0 0 44 0"/><path class="t" d="M12 24a22 22 0 0 0 0 16M52 24a22 22 0 0 1 0 16"/>',
  // 약점 공명: 이어진 표적
  e_weak_chain: '<path class="f" d="M17 33l14 14-14 14L3 47zM47 3l14 14-14 14-14-14z"/><path d="M17 33l14 14-14 14L3 47zM47 3l14 14-14 14-14-14z"/><circle class="s" cx="17" cy="47" r="4"/><circle class="s" cx="47" cy="17" r="4"/><path d="M27.5 36.500l9-9"/><path d="M8 24C9 14 15 8 25 7M20 2l6 5-5 6M56 40c-1 10-7 16-17 17M44 62l-6-5 5-6"/>',
  // 초과 피해 전이: 블록을 뚫고 다음 블록으로
  w_overkill_ratio: '<path class="t" d="M5 12h18v12l-5 8 5 8v12H5z"/><path class="f" d="M41 12h18v40H41z"/><path d="M41 22V12h18v40H41V42"/><path class="s" d="M8 28h27v-9l15 13-15 13v-9H8z"/>',
  // 스킬 시너지: 번개 충전지
  w_synergy: '<path class="f" d="M14 13h36v44H14z"/><path d="M14 13h36v44H14zM25 13V6h14v7"/><path class="s" d="M36 18 22 37h8l-3 15 15-20h-8z"/>',
  // 연쇄 감쇠: 작아지지 않고 이어지는 고리
  w_overkill_decay: '<rect class="f" x="3" y="22" width="24" height="20" rx="10"/><rect x="3" y="22" width="24" height="20" rx="10"/><rect x="20" y="22" width="24" height="20" rx="10"/><rect x="37" y="22" width="24" height="20" rx="10"/><path class="t" d="M5 11h52M5 53h52"/><path d="M52 6l7 5-7 5M52 48l7 5-7 5"/>',
  // 패턴 공명: 문양에서 퍼지는 파동
  w_rune_amp: '<circle class="f" cx="32" cy="32" r="18"/><circle cx="32" cy="32" r="18"/><path stroke-width="4" d="M23.5 25 32 41l8.5-16"/><path d="M9 14a29 29 0 0 0 0 36M55 14a29 29 0 0 1 0 36"/><path class="t" d="M22 5a29 29 0 0 1 20 0M22 59a29 29 0 0 0 20 0"/>',
  // 리듬 가속: 쌓이는 판
  w_stack_amp: '<path class="s" d="M32 3l10 11h-6v9h-8v-9h-6z"/><path class="f" d="M32 23l26 11-26 11L6 34z"/><path d="M22 27.2 6 34l26 11 26-11-16-6.8"/><path d="M6 42.5 32 53.500l26-11"/><path d="M6 50.5 32 61.500l26-11"/>',
  // 궤도 드론: 톱날과 궤도
  w_auto_cutter: '<path class="f" d="M32 15l5 5 7-1 1 7 5 6-5 6-1 7-7-1-5 5-5-5-7 1-1-7-5-6 5-6 1-7 7 1z"/><path d="M32 15l5 5 7-1 1 7 5 6-5 6-1 7-7-1-5 5-5-5-7 1-1-7-5-6 5-6 1-7 7 1z"/><circle class="s" cx="32" cy="32" r="5"/><path class="t" d="M7 43A27 27 0 0 1 43 7M57 21a27 27 0 0 1-36 36"/><circle class="s" cx="50" cy="11" r="4.5"/><circle class="s" cx="14" cy="53" r="4.5"/>',
  // 자금 회수: 동전 더미
  s_greed: '<ellipse class="f" cx="24" cy="18" rx="18" ry="7"/><ellipse cx="24" cy="18" rx="18" ry="7"/><path d="M6 18v10c0 4 8 7 18 7 3 0 6 0 8.5-1M6 28v10c0 4 8 7 18 7M6 38v10c0 4 8 7 18 7 2 0 3 0 5-.3M42 18v6"/><circle class="f" cx="45" cy="42" r="15"/><circle cx="45" cy="42" r="15"/><path stroke-width="3.4" d="M50 37.500a7 7 0 1 0 0 9"/>',
  // 시간 연장: 초시계 +
  s_time: '<circle class="f" cx="32" cy="36" r="23"/><circle cx="32" cy="36" r="23"/><path d="M26 4h12M32 4v9M49 15l4 4"/><path stroke-width="4" d="M32 26v20M22 36h20"/><path class="t" d="M32 16v3M32 53v3M12 36h3M49 36h3"/>',
  // 선제 일격: 먼저 꽂히는 창끝
  s_first_strike: '<path class="f" d="M2 25h26V14l19 18-19 18V39H2z"/><path d="M2 25h26V14l19 18-19 18V39H2z"/><path d="M51 32h11M48 20l8-8M48 44l8 8"/><path stroke-width="4" d="M17 28.500v7"/>',
  // 시간 환원: 되감기는 시계
  s_kill_time: '<path class="f" d="M32 8a24 24 0 1 1-24 24h24z"/><path d="M14 16a24 24 0 1 1-6 16"/><path d="M14 4v13h13"/><path stroke-width="3.6" d="M32 19v14l9 6"/>',
  // 현상금 회수: 격벽과 동전
  s_boss_bounty: '<path class="f" d="M22 3l14 8v45H8V11z"/><path d="M36 25V11L22 3 8 11v45h20"/><path class="t" d="M22 12v34M15 22h14M15 34h9"/><circle class="f" cx="44" cy="44" r="16"/><circle cx="44" cy="44" r="16"/><path class="s" d="M44 33l3.3 7.2 7.7.9-5.7 5.3 1.5 7.6-6.8-3.8-6.8 3.8 1.5-7.6-5.7-5.3 7.7-.9z"/>',
};

export function nodeArtHtml(nodeId) {
  const body = NODE_ART[nodeId];
  return body ? `<svg class="node-art" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>` : '';
}

/** 오른쪽 설계도: 트리와 같은 그림을 크게 올리고 지시선으로 분류·효과를 단다 */
export function blueprintPlateHtml(nodeId, kindLabel, valueLabel, enLabel = '') {
  const code = String(nodeId).toUpperCase().replace(/_/g, '-');
  return `<svg class="bp-plate" viewBox="0 0 400 190" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="2" opacity=".75">
        <path d="M6 22V6h16M378 6h16v16M394 168v16h-16M22 184H6v-16"/>
      </g>
      <g class="bp-tiny" fill="currentColor" opacity=".55">
        <text x="16" y="24">SCHEMATIC · ${code}</text><text x="16" y="34">${enLabel.toUpperCase()}</text>
        <text x="16" y="44">REV 9.2 · CUT-PATH VERIFIED</text><text x="16" y="54">CLASS ${kindLabel}</text>
        <text x="384" y="160" text-anchor="end">LAB-07 · DISMANTLING DIV.</text><text x="384" y="170" text-anchor="end">SERIAL ${code}-0${String(valueLabel).length}</text>
      </g>
      <g fill="none" stroke="currentColor" stroke-width="1.3" opacity=".8">
        <path d="M262 64l22-22h70M138 132l-22 22H52"/>
      </g>
      <g fill="currentColor"><circle cx="262" cy="64" r="2.6"/><circle cx="138" cy="132" r="2.6"/></g>
      <g class="bp-lbl" fill="currentColor"><text x="354" y="37" text-anchor="end">${kindLabel}</text><text x="52" y="168">${valueLabel}</text></g>
      <svg class="node-art" x="128" y="23" width="144" height="144" viewBox="0 0 64 64">${NODE_ART[nodeId] || NODE_ART.power}</svg>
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
    return `<img class="${cls}" src="${relic.icon}?v=20261210v47" alt="${relic.kr}" draggable="false" />`;
  }
  const g = (relic && relic.glyph) || 'relic';
  const body = PATHS[g] || PATHS.relic;
  return `<div class="${cls} relic-svg-art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter">${body}</svg></div>`;
}
