# 보스 3D 모델 (GLB) · 20종

`src/`에서 **아직 로드하지 않는** 게임용 3D 에셋입니다. `agy`가 `GLTFLoader`로 라운드에 맞는 보스를 불러와
기존 `ClippingPlane` 두 동강 절단·타격 균열 연출에 그대로 물릴 수 있도록 아래 스펙으로 뽑았습니다.
원화는 `assets/boss_concepts/`를 그대로 쓰고, Hyper3D Rodin **Image-to-3D (Gen-2.5, PBR)** 로 제작했습니다.

**20종 = 5챕터 × 3외형 + 시련 보스 5종 + 최종 1종.** 일반 구간(9R)을 3등분해 **매 5라운드마다 외형이 바뀝니다.**

## 매핑표 (20종)

### 1챕터 · 잔해 (1~10R)

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_01_debris.glb` | 1~2R | 잔해 덩어리 | `boss_01_rubble_debris.png` | 18,726 | 3.27 MB | 1.01 × 1.71 × 1.08 |
| `boss_01b_scrap_cluster.glb` | 3~5R | 폐철 덩어리 | `boss_01b_scrap_cluster.png` (신규) | 19,066 | 2.56 MB | 1.49 × 1.79 × 1.76 |
| `boss_02b_lab_sentinel.glb` | 6~9R | 연구소 파수 포탑 | `boss_02b_lab_sentinel.png` (신규) | 19,090 | 3.13 MB | 1.81 × 1.86 × 1.82 |
| `boss_02_lab_warden.glb` | 10R 시련 | 연구소 감시체 | `boss_02_lab_warden.png` (신규) | 18,608 | 2.76 MB | 1.22 × 1.61 × 0.84 |

### 2챕터 · 빙결 (11~20R)

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_03_frost_shard.glb` | 11R | 빙결 파편체 | `boss_03_frost_shard.png` (신규) | 19,598 | 2.67 MB | 0.33 × 1.62 × 0.36 |
| `boss_03b_glacier_spike.glb` | 12~15R | 빙결 쌍둥이 첨탑 | `boss_03b_glacier_spike.png` (신규) | 19,874 | 2.68 MB | 0.85 × 1.71 × 0.83 |
| `boss_04b_cryo_core.glb` | 16~19R | 냉동 코어 | `boss_04b_cryo_core.png` (신규) | 19,346 | 3.98 MB | 1.52 × 1.72 × 1.68 |
| `boss_04_frost_prism.glb` | 20R 시련 | 빙결 프리즘 | `boss_02_frost_prism.png` | 19,312 | 2.90 MB | 1.14 × 1.72 × 1.11 |

### 3챕터 · 고열 (21~30R)

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_05_thermal_slab.glb` | 21R | 고열 장갑 석주 | `boss_05_thermal_slab.png` (신규) | 19,928 | 2.28 MB | 0.40 × 1.72 × 0.77 |
| `boss_05b_slag_monolith.glb` | 22~25R | 용암 현무암주 | `boss_05b_slag_monolith.png` (신규) | 18,924 | 2.41 MB | 0.94 × 1.78 × 0.61 |
| `boss_06b_furnace_ring.glb` | 26~29R | 용광로 링 코어 | `boss_06b_furnace_ring.png` (신규) | 19,454 | 2.65 MB | 1.55 × 1.84 × 1.56 |
| `boss_06_vault_core.glb` | 30R 시련 | 가압 금고 코어 | `boss_03_vault_core.png` | 18,766 | 2.99 MB | 1.39 × 1.69 × 1.38 |

### 4챕터 · 자기장 (31~40R)

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_07_mag_pillar.glb` | 31R | 자기장 석주 | `boss_07_mag_pillar.png` (신규) | 19,696 | 3.05 MB | 0.67 × 1.74 × 0.77 |
| `boss_07b_coil_totem.glb` | 32~35R | 전자기 코일 토템 | `boss_07b_coil_totem.png` (신규) | 19,576 | 2.98 MB | 0.61 × 1.79 × 0.53 |
| `boss_08b_arc_prisma.glb` | 36~39R | 아크 프리즘 | `boss_08b_arc_prisma.png` (신규) | 19,112 | 3.19 MB | 1.21 × 1.85 × 1.09 |
| `boss_08_mag_obelisk.glb` | 40R 시련 | 자기장 오벨리스크 | `boss_04_magnetic_obelisk.png` | 19,596 | 2.56 MB | 1.10 × 1.79 × 1.08 |

### 5챕터 · 공허 (41~50R+)

| GLB | 라운드 | 보스 | 원화 | 삼각면 | 용량 | 바운딩 박스 (W×H×L) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `boss_09_void_shard.glb` | 41R | 공허 파편체 | `boss_09_void_shard.png` (신규) | 18,892 | 2.15 MB | 1.05 × 1.82 × 0.63 |
| `boss_09b_rift_crown.glb` | 42~45R | 균열 왕관체 | `boss_09b_rift_crown.png` (신규) | 19,682 | 2.34 MB | 1.10 × 1.83 × 0.82 |
| `boss_10b_singularity.glb` | 46~49R | 특이점 모노리스 | `boss_10b_singularity.png` (신규) | 19,484 | 3.90 MB | 1.74 × 1.76 × 1.71 |
| `boss_10_void_monolith.glb` | 50R+ 최종 | 공허 모노리스 | `boss_05_void_monolith.png` | 19,052 | 2.03 MB | 0.56 × 1.62 × 1.82 |

합계 **20종 56.5 MB** / 385,782 삼각면. 보스는 한 번에 하나만 뜨므로 런당 2.0~4.0 MB 로딩입니다.
용량을 줄이려면 1K 텍스처 재압축(약 1/4) 또는 Draco 압축을 적용할 수 있습니다.

> 라운드 구간은 **일반 9R을 3등분**(앞 1~2R / 가운데 3~5R / 뒤 6~9R)한 것입니다. 시련(10·20·30·40R)과
> 최종(50R+)은 그대로 전용 모델입니다. `TIERS` 테마·기믹·HP 곡선은 건드리지 않고 메시만 바꾸면 됩니다.

## 공통 스펙

- 포맷: **GLB 2.0**, 단일 메시 · 단일 머티리얼 · 노드 1개
- 재질: **PBR** (`MeshStandardMaterial` 호환) — baseColor, ORM(metallicRoughness), normal **2K JPEG 3장**
- 삼각면: 18,608 ~ 19,928 (20종 전부 10K~25K 게임 예산 안)
- 정점: 15,052 ~ 24,689
- 크기: 높이 약 **1.6~1.9 유닛**, 원점(0,0,0)에 바운딩 박스 중심 정렬 (Y-up, -Z 전면)
- 애니메이션·리깅 없음 (정적 오브젝트)

## 렌더 프리뷰

- **20종 전체 요약 시트**: `downloads/sf-boss-20-glb-sheet.png` (1차 10종) · `downloads/sf-boss-extra10-glb-sheet.png` (추가 10종)
- 개별 3면(정면·측면·후면): `downloads/rodin-bosses/preview/{이름}_{f,s,b}.png`

## 제작 메모

- Hyper3D 웹 스튜디오의 3D 뷰어 화면이 이 환경에서 생성 직후 넘어가지 않아, 같은 계정의 **Rodin API**
  (`POST /api/v2/rodin`)로 생성·다운로드했습니다. API 는 Creator 플랜에서 `Gen-2.5-Low / Extreme-Low`
  티어만 허용되어 **Low 티어 + `quality_override=20000`** 조합으로 뽑았습니다. 실루엣·재질은 원화를 잘 따르며
  삼각면 예산도 목표대로 나왔습니다. 더 높은 티어가 필요하면 웹 스튜디오에서 High 로 1종당 1크레딧.
- 생성 프롬프트는 비워 두고(이미지 충실도 우선) `is_symmetric=unknown`, `material=PBR`, `geometry_file_format=glb`.
- 모델은 모두 **Private** 으로 생성했습니다.
- 추가 10종(`*b`)은 원화부터 새로 생성했습니다(어두운 단색 배경, 바닥·페데스탈 없음, 시안/오렌지 균열).
