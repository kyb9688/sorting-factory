// 쓱싹 분류대 — 생성 이미지 에셋 목록 (v9).
// Google AI Studio(Gemini 이미지 모델)로 만든 정적 PNG/JPG를 코드에서 찾아 쓰는
// 얇은 로더. 이미지가 아직 안 떴거나 404면 null을 돌려주고, 부르는 쪽
// (ui.js · render.js)은 기존 캔버스/글리프 드로잉으로 자연스럽게 되돌아간다.
// 여기에는 키도, 생성 스크립트도 없다 — 결과물 파일 경로만 있다.

const BASE = 'assets/generated/';

export const ICON_SRC = {
  hand: BASE + 'icons/hand.png',
  grab: BASE + 'icons/grab.png',
  sweep: BASE + 'icons/sweep.png',
  coin: BASE + 'icons/coin.png',
  tap: BASE + 'icons/tap.png',
  wax: BASE + 'icons/wax.png',
  batch: BASE + 'icons/batch.png',
  gold: BASE + 'icons/gold.png',
  combo: BASE + 'icons/combo.png',
  tray: BASE + 'icons/tray.png',
  bin: BASE + 'icons/bin.png',
  fever: BASE + 'icons/fever.png',
  basket: BASE + 'icons/basket.png',
  air: BASE + 'icons/air.png',
  gate: BASE + 'icons/gate.png',
  spark: BASE + 'icons/spark.png',
  pour: BASE + 'icons/pour.png',
  wave: BASE + 'icons/wave.png',
  sun: BASE + 'icons/sun.png',
  loupe: BASE + 'icons/loupe.png',
  rail: BASE + 'icons/rail.png',
  gem: BASE + 'icons/gem.png',
  core: BASE + 'icons/core.png',
  seal: BASE + 'icons/seal.png',
  brush: BASE + 'icons/brush.png',
  magnet: BASE + 'icons/magnet.png',
  wedge: BASE + 'icons/wedge.png',
  vortex: BASE + 'icons/vortex.png',
  flick: BASE + 'icons/flick.png',
  breeze: BASE + 'icons/breeze.png',
  xdist: BASE + 'icons/xdist.png',
  ywidth: BASE + 'icons/ywidth.png',
  move: BASE + 'icons/move.png'
};

export const GEAR_SRC = {
  wood: BASE + 'gear/wood.png',
  bamboo: BASE + 'gear/bamboo.png',
  titanium: BASE + 'gear/titanium.png',
  scraper: BASE + 'gear/scraper.png',
  vacuum: BASE + 'gear/vacuum.png',
  prism: BASE + 'gear/prism.png'
};

// v11: 진동 선별 레일과 정전기 선별기는 모양이 완전히 새로워져 새 그림을 쓴다
// (예전 쇠구슬 막대 사진은 '뭔지 모르겠다'는 지적을 받은 그 장치다).
export const DEVICE_SRC = {
  blower: BASE + 'devices/blower.png',
  vibrator: BASE + 'devices/rail.svg',
  magnet: BASE + 'devices/sorter.svg',
  robot: BASE + 'devices/robot.png'
};

// 큰 알갱이(초반 배치)에만 쓰는 스프라이트. 아주 작게 그려지는 알갱이는
// 캔버스 드로잉이 더 또렷해서 그쪽을 그대로 쓴다.
// 아주 낱알이 큰 초반 배치에서만 쓴다(작을 때는 캔버스 드로잉이 더 또렷하다).
// 여러 알이 뭉쳐 그려진 밀·모래 스프라이트는 일부러 넣지 않았다 — 한 알로 그려야 한다.
export const GRAIN_SRC = {
  lentil: BASE + 'grains/lentil.png',
  coffee: BASE + 'grains/coffee.png',
  burnt: BASE + 'grains/burnt.png',
  stone: BASE + 'grains/stone.png',
  steel: BASE + 'grains/steel.png'
};

export const TABLE_SRC = BASE + 'table/wood.jpg';
export const PLAQUE_SRC = BASE + 'ui/plaque.png';

export const ALL_SRC = []
  .concat(Object.values(ICON_SRC), Object.values(GEAR_SRC), Object.values(DEVICE_SRC),
    Object.values(GRAIN_SRC), [TABLE_SRC, PLAQUE_SRC]);

// url -> HTMLImageElement
const CACHE = new Map();

export function loadImage(src) {
  if (!src || typeof Image === 'undefined') return null;
  let im = CACHE.get(src);
  if (im) return im;
  im = new Image();
  im.decoding = 'async';
  im.src = src;
  CACHE.set(src, im);
  return im;
}

// 동기 조회: 아직 디코드되지 않았으면 null → 캔버스 폴백.
export function image(src) {
  if (!src) return null;
  const im = CACHE.get(src) || loadImage(src);
  if (!im) return null;
  return im.complete && im.naturalWidth > 0 ? im : null;
}

export function iconImage(key) { return image(ICON_SRC[key]); }
export function gearImage(key) { return image(GEAR_SRC[key]); }
export function deviceImage(key) { return image(DEVICE_SRC[key]); }
export function grainImage(key) { return image(GRAIN_SRC[key]); }

export function preloadAll(onDone) {
  let left = ALL_SRC.length;
  if (!left) { if (onDone) onDone(); return; }
  ALL_SRC.forEach((src) => {
    const im = loadImage(src);
    if (!im) { left -= 1; return; }
    const done = () => { left -= 1; if (left === 0 && onDone) onDone(); };
    if (im.complete && im.naturalWidth) { done(); return; }
    im.addEventListener('load', done, { once: true });
    im.addEventListener('error', done, { once: true });
  });
}
