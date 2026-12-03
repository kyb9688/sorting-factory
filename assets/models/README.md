# 보스 3D 모델 (GLB) · 10단계

`src/`에서 **아직 로드하지 않는** 게임용 3D 에셋입니다. `agy`가 `GLTFLoader`로 라운드에 맞는 보스를 불러와
기존 `ClippingPlane` 두 동강 절단·타격 균열 연출에 그대로 물릴 수 있도록 아래 스펙으로 뽑았습니다.
원화는 `assets/boss_concepts/`를 그대로 쓰고, Hyper3D Rodin **Image-to-3D (Gen-2.5, PBR)** 로 제작했습니다.

## 매핑표

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_01_debris.glb` | 1~9R | 잔해 덩어리 | `boss_01_rubble_debris.png` | 18,726 | 3.27 MB | 1.01 × 1.71 × 1.08 |
| `boss_02_lab_warden.glb` | 10R 시련 | 연구소 감시체 | `boss_02_lab_warden.png` (신규) | 18,608 | 2.76 MB | 1.22 × 1.61 × 0.84 |
| `boss_03_frost_shard.glb` | 11~19R | 빙결 파편체 | `boss_03_frost_shard.png` (신규) | 19,598 | 2.67 MB | 0.33 × 1.62 × 0.36 |
| `boss_04_frost_prism.glb` | 20R 시련 | 빙결 프리즘 | `boss_02_frost_prism.png` | 19,312 | 2.90 MB | 1.14 × 1.72 × 1.11 |
| `boss_05_thermal_slab.glb` | 21~29R | 고열 장갑 석주 | `boss_05_thermal_slab.png` (신규) | 19,928 | 2.28 MB | 0.40 × 1.72 × 0.77 |
| `boss_06_vault_core.glb` | 30R 시련 | 가압 금고 코어 | `boss_03_vault_core.png` | 18,766 | 2.99 MB | 1.39 × 1.69 × 1.38 |
| `boss_07_mag_pillar.glb` | 31~39R | 자기장 석주 | `boss_07_mag_pillar.png` (신규) | 19,696 | 3.05 MB | 0.67 × 1.74 × 0.77 |
| `boss_08_mag_obelisk.glb` | 40R 시련 | 자기장 오벨리스크 | `boss_04_magnetic_obelisk.png` | 19,596 | 2.56 MB | 1.10 × 1.79 × 1.08 |
| `boss_09_void_shard.glb` | 41~49R | 공허 파편체 | `boss_09_void_shard.png` (신규) | 18,892 | 2.15 MB | 1.05 × 1.82 × 0.63 |
| `boss_10_void_monolith.glb` | 50R+ 최종 | 공허 모노리스 | `boss_05_void_monolith.png` | 19,052 | 2.03 MB | 0.56 × 1.62 × 1.82 |

합계 **26.7 MB** / 191,154 삼각면. 보스는 한 번에 하나만 뜨므로 런당 2~3 MB 로딩입니다.
필요하면 1K 텍스처 재압축(약 1/4 용량)이나 Draco 압축을 추가로 적용할 수 있습니다.

## 공통 스펙

- 포맷: **GLB 2.0**, 단일 메시 · 단일 머티리얼 · 노드 1개
- 재질: **PBR** (`MeshStandardMaterial` 호환) — baseColor, ORM(metallicRoughness), normal **2K JPEG 3장**
- 삼각면: 18,608 ~ 19,928 (10K~25K 게임 예산 안)
- 정점: 15,052 ~ 24,689
- 크기: 높이 약 **1.6~1.8 유닛**, 원점(0,0,0)에 바운딩 박스 중심 정렬 (Y-up, -Z 전면)
- 애니메이션·리깅 없음 (정적 오브젝트)

## 렌더 프리뷰

- 10종 요약 시트: `downloads/sf-boss-10-glb-sheet.png` (작업 워크스페이스 기준)
- 개별 3면(정면·측면·후면): `downloads/rodin-bosses/preview/{이름}_{f,s,b}.png`

## 제작 메모

- Hyper3D 웹 스튜디오의 3D 뷰어 화면이 이 환경에서 생성 직후 넘어가지 않아, 같은 계정의 **Rodin API**
  (`POST /api/v2/rodin`)로 생성·다운로드했습니다. API 는 Creator 플랜에서 `Gen-2.5-Low / Extreme-Low`
  티어만 허용되어 **Low 티어 + `quality_override=20000`** 조합으로 뽑았습니다. 실루엣·재질은 원화를 잘 따르며
  삼각면 예산도 목표대로 나왔습니다. 더 높은 티어가 필요하면 웹 스튜디오에서 High 로 1종당 1크레딧.
- 생성 프롬프트는 비워 두고(이미지 충실도 우선) `is_symmetric=unknown`, `material=PBR`, `geometry_file_format=glb`.
- 모델은 모두 **Private** 으로 생성했습니다.
