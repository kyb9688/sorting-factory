# 2D VFX 텍스처 — 타격 이펙트 · 약점 노출 (9종 + RGBA 3종)

2026-12-04, 타격감(**참격 궤적 · 임팩트 · 충격파 · 스파크**)과 약점 노출 연출을 위해 만든
**Three.js `AdditiveBlending` 전용 2D 텍스처 세트**입니다.
`assets/`의 기존 2D 에셋(v3, 산업용 오파츠 연구소 톤)과 같은 팔레트를 쓰고, 보스 GLB(`assets/models/`)와
텍스처가 겹치지 않도록 **순수 검정 배경 + 가장자리 완전 페이드**로 후처리했습니다.

## 0. 규격 · 보증 사항

| 항목 | 값 |
| --- | --- |
| 해상도 | **1024 × 1024** (정사각 1:1), 72dpi |
| 모드 | **RGB 24bit, 배경 = 순수 `#000000`** (알파 없음) |
| 테두리 | **가장자리·모서리 픽셀 전부 `0,0,0`** — 사각형 박스/경계선이 절대 보이지 않음 |
| 페이드 | 라디얼 비네트(r 0.44–0.47부터 감쇠) + 각 변 84–110px 선형 페이드 이중 적용 |
| 팔레트 | 네온 시안 `#22D3EE` / 인더스트리얼 오렌지 `#FF6B1A` / 스틸 하이라이트 `#C6D6E4` |
| 텍스트 | 없음 (글자·숫자·로고·워터마크 0) |
| 합계 용량 | 9종 약 3.5MB (+ `alpha/` 3종 약 2.0MB) |

- **AdditiveBlending 기준**이라 검정은 곧 투명입니다. `transparent: true` + `opacity`로 밝기를 조절하고,
  배경을 지우는 알파 작업은 필요 없습니다.
- `alpha/` 폴더에는 **약점 3종만** RGBA 컷아웃 버전을 넣었습니다. 표면 데칼을 `NormalBlending`이나
  `alphaTest`로 깔고 싶을 때 사용하세요(색은 동일, 알파 = 휘도).
- 생성 원본은 2차 가공 후 폐기했고, 이 폴더의 PNG가 최종본입니다.

## 1. 파일 목록

| # | 파일 | 쓰임 | 권장 화면 크기 | 지속시간 | 비고 |
| --- | --- | --- | --- | --- | --- |
| 1 | `vfx_slash_cyan.png` | 일반 참격 궤적 (초승달 아크, 대각 25°) | 420~620px | 120~180ms | 기본 검격. 진행 방향으로 회전시켜 사용 |
| 2 | `vfx_slash_crit_orange.png` | 치명타·약점 적중 (X자 더블 슬래시) | 520~760px | 140~220ms | 임팩트 지점 중심 고정, 1.15배에서 1.0배로 수축 |
| 3 | `vfx_slash_pierce.png` | 관통·스킬용 직선 빔 (가로 1:1 기준) | 폭 900~1400px | 120~200ms | 가로로 눌러(`scale.x`) 길이 조절 |
| 4 | `vfx_impact_flash.png` | 타격 순간 플래시 (십자 성광 + 파편) | 180~320px | 90~120ms | 0.08초 히트스탑과 함께 터뜨림 |
| 5 | `vfx_shockwave_ring.png` | 충격파 링 (전개형) | 월드 0.4 → 3.2 | 260~380ms | 스케일 확대 + 알파 페이드아웃 |
| 6 | `vfx_sparks_additive.png` | 스파크/불꽃 파티클 (방사형 1장) | 120~260px | 200~350ms | 파티클 1개 스프라이트로도, 화면 전체 버스트로도 사용 |
| 7 | `vfx_weakpoint_reticle.png` | 약점 조준 마커 (오렌지 링 + 시안 내부) | 72~120px | 약점 존속 시간 내내 | Z축 회전 애니메이션 전제. 가운데가 비어 있음 |
| 8 | `vfx_weakpoint_crack.png` | 약점 표면 균열 데칼 (오렌지 중심 → 시안 외곽) | 120~220px | 600~1200ms | 피격 누적에 따라 1~3장 겹쳐 강도 표현 |
| 9 | `vfx_weakpoint_core.png` | 약점 코어 맥동 글로우 | 60~110px | 900~1400ms 주기 | `scale`/`opacity` 사인 맥동 |

`alpha/` (선택): `vfx_weakpoint_reticle.png`, `vfx_weakpoint_crack.png`, `vfx_weakpoint_core.png` — RGBA.

## 2. 로드 (권장)

```js
import * as THREE from '../vendor/three/three.module.js';

const VFX_BASE = './assets/vfx/';
export const VFX_FILES = {
  slashCyan:   'vfx_slash_cyan.png',
  slashCrit:   'vfx_slash_crit_orange.png',
  slashPierce: 'vfx_slash_pierce.png',
  impactFlash: 'vfx_impact_flash.png',
  shockwave:   'vfx_shockwave_ring.png',
  sparks:      'vfx_sparks_additive.png',
  wpReticle:   'vfx_weakpoint_reticle.png',
  wpCrack:     'vfx_weakpoint_crack.png',
  wpCore:      'vfx_weakpoint_core.png',
};

const loader = new THREE.TextureLoader();
const cache = new Map();

export function vfxTex(key) {
  if (cache.has(key)) return cache.get(key);
  const t = loader.load(`${VFX_BASE}${VFX_FILES[key]}?v=20261204a`);
  t.colorSpace = THREE.SRGBColorSpace;      // r152+ : 반드시 지정
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  cache.set(key, t);
  return t;
}
```

## 3. 재질 — Additive 평면

```js
function vfxMaterial(key, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    map: vfxTex(key),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,        // 필수: 뒤의 보스/배경을 가리지 않음
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,        // 시네마틱 패스의 톤매핑에 색이 죽지 않게
  });
}
// 평면은 1×1 PlaneGeometry 하나를 공유하고 scale로 크기를 준다.
const PLANE = new THREE.PlaneGeometry(1, 1);
const mesh = new THREE.Mesh(PLANE, vfxMaterial('slashCyan'));
mesh.renderOrder = 20;        // 파티클(10) < 참격(20) < UI(30)
scene.add(mesh);              // 기존 this.vfxGroup에 넣으면 clearVfxMeshes()가 같이 정리
```

- **색 틴트**: `material.color.set('#7ff7ff')`처럼 곱하면 팔레트 안에서 밝은/어두운 변형을 만들 수 있습니다.
- **새로 만든 mesh의 geometry는 공유 PLANE을 쓰므로 `dispose()` 하지 마세요.** 재질만 dispose.
- 기존 코드의 `spawnSlashRibbon3D` / `spawnRing3D`는 지오메트리(리본·토러스)를 매번 만들고 있어
  60fps에서 GC를 유발합니다. 텍스처 평면은 **풀(pool) 8~12장을 돌려쓰는 방식**을 권장합니다.

## 4. 연출 타이밍 (타격 1회 기준)

| 시각 | 동작 |
| --- | --- |
| 0ms | 히트스탑 0.08s(`game.freezeT`), 카메라 셰이크, `vfx_impact_flash` 180→320px / 100ms |
| 0ms | `vfx_slash_cyan`(또는 crit/pierce) 진행 방향 회전, 길이 0.72→1.0, 알파 1→0 (150ms) |
| 0ms | `vfx_shockwave_ring` 0.4→3.2 확대, 알파 1→0 (320ms) |
| 30ms | 스파크 12~24개: `vfx_sparks_additive` 스프라이트, 방사 각도 ±35°, 0.25s |
| 약점 적중 | 위 + `vfx_slash_crit_orange`(0.5배 추가) + 코어 1.6배 번쩍 + 크리티컬 숫자 2~3배 |

## 5. 약점 연출과의 접점

- 마커는 **보스 표면 노멀에 붙는 빌보드**가 아니라 **표면 정렬 평면**이 자연스럽습니다.
  `src/render.js`의 `updateSeals3D()`가 이미 레이캐스트로 표면 위치·노멀을 뽑고
  `quaternion.setFromUnitVectors(Z, normal)`을 하고 있으니 그 자리에 그대로 얹으면 됩니다.
- `vfx_weakpoint_reticle`은 Z축 회전(시계 방향 0.15 rev/s), `vfx_weakpoint_core`는 0.9~1.4s 사인 맥동.
- `vfx_weakpoint_crack`은 약점 피격마다 `opacity`를 0.35씩 올려 최대 1.0, 수명 종료 시 0.6s 페이드.
- 세 평면 모두 `depthWrite:false` + `polygonOffset: true, polygonOffsetFactor: -2`로 표면과의 z-파이팅을 피하세요.

## 5-1. 밝은 배경 주의 (실측)

`assets/bg/bg_01_bright_lab.png`(1챕터, 평균 휘도 0.45) 위에 Additive로 합성해 본 결과,
**약점 3종이 가장 먼저 씻겨 보입니다.** 화이트 코어가 있는 참격·임팩트·링은 밝은 배경에서도 읽히지만,
가느다란 선으로 된 리티클은 대비가 급격히 떨어집니다. 1~2챕터처럼 밝은 화면에서는
- `alpha/` RGBA + `NormalBlending`(알파 컷아웃), 또는
- `material.color`를 팔레트 원색(`#FF6B1A` / `#22D3EE`)보다 진하게(예: `#C74A00` / `#0A8FA8`) 지정

해서 대비를 확보하세요. 3챕터 이후(어두운 배경)는 기본 Additive 그대로가 가장 예쁩니다.

## 6. 규칙

- 파일명·경로·해상도를 바꾸면 `src/` 쪽 로더도 같이 고쳐야 합니다. **이 폴더의 9종 이름은 고정**입니다.
- 원본을 다시 만들 때도 **검정 배경 + 가장자리 픽셀 0** 규칙을 지켜 주세요. 밝은 회색 테두리가 생기면
  Additive에서 사각형이 그대로 보입니다.
- 1024²를 그대로 쓰는 게 가장 선명합니다. 메모리가 아쉬우면 로더에서 `512`로 줄여도 되지만,
  참격 3종은 1024 유지를 권장합니다(화면에서 600px 이상으로 커짐).
