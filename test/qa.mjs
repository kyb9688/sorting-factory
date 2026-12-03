// MONOLITH BREAKER — QA (v5 · 이슈 #1 전면 개편)
//
//   node test/qa.mjs
//
// 실제 게임 코어를 그대로 검사한다. PASS 100% / FAIL 0 이 배포 조건.

import {
  BASE, HP, WALLS, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL,
  STARS, STAR_TIERS, STAR_BY_ID, starCost, starUnlocked, starReqText,
  TRIPODS, TRIPOD_TIERS, tripodTierUnlocked,
  RELICS, RELIC_BY_ID, relicDrawCost, relicSlotExpandCost,
  LINKS, LINK_BY_ID, CONTRACTS, CONTRACT_BY_ID, TABS, tabState,
  SAVE_KEY, CACHE, VERSION,
  targetMaxHp, bossValue, coreGain, runTimeMax, rebirthCores, isWallRound, wallStep,
  tierForRound, tierIndex, weaponDps, totalDps, relicSlots, gridBoost,
  createSave, normalizeSave, serializableSave, loadSaveFrom, saveTo,
  fmt, fmtTime, clamp, mulberry32, CONTRACTS_UNLOCK_ROUND,
  MILESTONES, freshMilestones, bossSilhouette, popupScale, contractsUnlocked,
} from '../src/config.js?v=20261203v5';
import { buildMesh } from '../src/solid.js?v=20261203v5';
import { MonolithBreaker, chordInfo } from '../src/game.js?v=20261203v5';

let pass = 0;
const fails = [];
function ok(cond, name, extra = '') {
  if (cond) { pass++; return true; }
  fails.push(name + (extra ? ` :: ${extra}` : ''));
  return false;
}
function eq(a, b, name) { return ok(a === b, name, `${a} !== ${b}`); }
function near(a, b, eps, name) { return ok(Math.abs(a - b) <= eps, name, `${a} vs ${b}`); }

const NO_CRIT = () => 0.999;
function mk(opts = {}) {
  return new MonolithBreaker({ rng: opts.rng || mulberry32(12345), storage: opts.storage || null, save: opts.save });
}
function advance(g, sec) {
  const steps = Math.ceil(sec * 60);
  for (let i = 0; i < steps; i++) { g.update(1 / 60); g.drainEvents(); }
}
// 보스를 한 번에 베는 일섬
function iai(g) {
  const s = g.shape;
  return g.slash(g.cx - s.rx * 2, g.cy, g.cx + s.rx * 2, g.cy);
}

// ══════════════════════════════════ 1. 세이브 스키마
{
  const s = createSave();
  eq(s.v, 2, 'save: 새 세이브 버전 2');
  eq(s.cores, 0, 'save: 코어 0에서 시작');
  eq(s.gold, 0, 'save: 골드 0에서 시작');
  eq(s.rebirths, 0, 'save: 환생 0');
  eq(s.best.round, 0, 'save: 최고 기록 0');
  eq(s.muted, false, 'save: 기본 음소거 해제(muted=false)');
  eq(s.hoverAttack, true, 'save: 기본 무클릭 마우스 스와이프(hoverAttack=true)');
  eq(SAVE_KEY, 'ssmonolith.steam.v2', 'save: 저장 키 ssmonolith.steam.v2');
  eq(CACHE, '20261203v5', 'save: 캐시버스터 20261203v5');

  const n = normalizeSave(null);
  eq(n.cores, 0, 'save: null 정규화');
  const n2 = normalizeSave({ cores: -5, rebirths: '3', best: { round: '12' } });
  eq(n2.cores, 0, 'save: 음수 코어 차단');
  eq(n2.best.round, 12, 'save: 문자열 라운드 숫자화');
  eq(n2.rebirths, 0, 'save: 문자열 환생은 숫자가 아님 → 0');
  const n3 = normalizeSave({ links: ['blade-hammer', 'bogus', 'blade-hammer'], relics: ['heart', 'heart', 'bogus'], equipped: ['heart', 'eye'] });
  eq(n3.links.length, 2, 'save: 중복 배선 유지');
  eq(n3.relics.length, 1, 'save: 유물 중복 제거');
  eq(n3.equipped.length, 1, 'save: 미보유 유물 장착 제거');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const g = mk({ storage: mem });
  g.save.cores = 42;
  g.saveGame();
  eq(loadSaveFrom(mem).cores, 42, 'save: localStorage 왕복');
  mem.d[SAVE_KEY] = '{broken';
  eq(loadSaveFrom(mem).cores, 0, 'save: 깨진 JSON은 새 세이브');
  ok(serializableSave(createSave()).includes('"v":2'), 'save: 직렬화 버전 표기');
}

// ══════════════════════════════════ 2. 곡선 · 경제
{
  let mono = true;
  for (let r = 2; r <= 60; r++) if (targetMaxHp(r) <= targetMaxHp(r - 1)) mono = false;
  ok(mono, 'curve: R1~60 HP 단조 증가');
  ok(targetMaxHp(10) > targetMaxHp(9) * 1.4, 'curve: R10 벽이 실제로 두껍다');
  ok(targetMaxHp(20) > targetMaxHp(19) * 1.5, 'curve: R20 벽');
  ok(targetMaxHp(50) > targetMaxHp(49) * 1.6, 'curve: R50 벽');
  eq(isWallRound(10), true, 'curve: R10 벽 라운드');
  eq(isWallRound(11), false, 'curve: R11 벽 아님');
  eq(wallStep(11), 1, 'curve: 벽은 누적되지 않는다');
  ok(targetMaxHp(65) > targetMaxHp(51) * 2, 'curve: R65가 R51보다 훨씬 두껍다');

  eq(bossValue(1), 100, 'econ: R1 보스 가치 100골드');
  ok(bossValue(10) > bossValue(9), 'econ: 라운드가 깊으면 값이 크다');
  ok(bossValue(30) > bossValue(20) * 1.4, 'econ: 가치 성장');
  eq(coreGain(1), 1, 'econ: R1 코어 1');
  ok(coreGain(30) > coreGain(10), 'econ: 깊을수록 코어가 많다');
  eq(coreGain(5, 2), coreGain(5) * 2, 'econ: 계약 코어 배율');

  eq(runTimeMax({}, {}), 12, 'time: 기본 12초');
  eq(runTimeMax({ timeLv: 8, timeRelic: 2 }, { rebirths: 40 }), 36, 'time: 전부 모아도 36초 (40초 하드캡 이내)');
  ok(runTimeMax({ timeLv: 8 }, {}) < 40, 'time: 기본 강화만으로는 40초 미만');
  eq(runTimeMax({ timeLv: 0 }, { rebirths: 20 }), 22, 'time: 환생 20회 +10초');

  eq(tierForRound(1).id, 'rubble', 'tier: R1 잔해');
  eq(tierForRound(11).id, 'vault', 'tier: R11 금고');
  eq(tierForRound(36).id, 'obsidian', 'tier: R36 거신');
  eq(tierForRound(51).id, 'void', 'tier: R51 공허');
  eq(tierIndex(TIERS[3]), 3, 'tier: 인덱스');
}

// ══════════════════════════════════ 3. 검류 무기 4종 · DPS
{
  eq(WEAPONS.blade.kr, '발도 참격', 'weapon: 1번 발도 참격');
  eq(WEAPONS.hammer.kr, '연속 찌르기', 'weapon: 2번 연속 찌르기');
  eq(WEAPONS.drill.kr, '차원 관통검', 'weapon: 3번 차원 관통검');
  eq(ORBITAL.kr, '비검 위성', 'weapon: 4번 비검 위성');

  const st = mk().stats;
  const p = 10 * st.powerMul;
  const b = weaponDps('blade', p, st);
  const h = weaponDps('hammer', p, st);
  const d = weaponDps('drill', p, st);
  ok(b > 0 && h > 0 && d > 0, 'weapon: 세 검류 DPS 양수');
  ok(Math.abs(b - h) / b < 0.45, 'weapon: 발도/찌르기 DPS 균형(45% 이내)');
  ok(Math.abs(b - d) / b < 0.5, 'weapon: 발도/관통 DPS 균형(50% 이내)');
  ok(totalDps(p, st) >= Math.max(b, h, d), 'weapon: 표시 DPS는 최고 무기 기준');
  const g = mk();
  g.startRun();
  eq(g.isUnlocked('blade'), true, 'weapon: 발도 참격 R1 해금');
  eq(g.isUnlocked('hammer'), false, 'weapon: 연속 찌르기 R1 잠김');
  g.round = 4;
  eq(g.isUnlocked('hammer'), true, 'weapon: 연속 찌르기 R4 해금');
  g.round = 8;
  eq(g.isUnlocked('drill'), true, 'weapon: 차원 관통검 R8 해금');
  eq(g.switchWeapon('blade'), true, 'weapon: 전환 성공');
  g.round = 1;
  eq(g.switchWeapon('hammer'), false, 'weapon: 잠긴 무기 전환 거부');
  g.round = 12;
  g.stats.orbitalBlades = 2;
  g.syncOrbitals();
  eq(g.orbital.length, 2, 'orbital: R12 비검 위성 2기');
  eq(g.isUnlocked('orbital'), true, 'orbital: R12 해금');
}

// ══════════════════════════════════ 4. 참격 판정 — 일섬 vs 비비기
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.target.hp = g.target.maxHp;
  const s = g.shape;
  const hp0 = g.target.hp;

  g.slash(g.cx - 20, g.cy, g.cx + 20, g.cy);
  eq(g.target.hp, hp0, 'slash: 최소 길이 미만은 타격 없음');

  g.cd.blade = 0;
  g.stroke = null;
  g.slash(g.cx - s.rx * 0.4, g.cy, g.cx + s.rx * 0.4, g.cy);
  eq(g.target.hp, hp0, 'slash: 몸통 안 획은 그 자리에서 베지 않는다');
  const scratch = g.endStroke();
  ok(scratch > 0 && scratch < g.power * 0.9, 'slash: 안에서 긋는 비비기는 미미한 피해', `dmg=${scratch}`);

  g.cd.blade = 0;
  g.stroke = null;
  const iaiDmg = iai(g);
  ok(iaiDmg > g.power * 2, 'slash: 관통 일섬은 큰 피해', `dmg=${iaiDmg}`);
  ok(g.crits >= 1, 'slash: 일섬은 확정 치명타');
  ok(iaiDmg > scratch * 5, 'slash: 관통이 비비기보다 최소 5배', `${iaiDmg} vs ${scratch}`);

  g.cd.blade = 0;
  iai(g);
  const before = g.target.hp;
  g.stroke = null;
  iai(g);
  eq(g.target.hp, before, 'slash: 연속 호출은 쿨다운에 막힌다');

  const c1 = chordInfo(0, 0, 100, 100, -300, 0, 300, 0);
  ok(c1.hit && c1.through, 'chord: 관통 판정');
  const c2 = chordInfo(0, 0, 100, 100, -40, 0, 40, 0);
  ok(c2.hit && c2.inside1 && c2.inside2, 'chord: 내부 판정');
  const c3 = chordInfo(0, 0, 100, 100, 300, 300, 400, 400);
  eq(c3.hit, false, 'chord: 바깥은 불발');
}

// ══════════════════════════════════ 5. 피해 · 골드
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  const maxHp = g.target.maxHp;
  const value = g.target.value;
  const dealt = g.addDamage(maxHp * 0.1, { weapon: 'blade', x: g.cx, y: g.cy });
  eq(g.target.hp, maxHp - dealt, 'damage: HP 감소');
  near(g.gold, value * 0.1, value * 0.02, 'gold: 체력 10%를 깎으면 보스 가치의 10%');
  eq(g.hits, 1, 'damage: 타격 수');

  g.gold = 0;
  g.save.gold = 0;
  g.stats.goldMul = 2;
  g.addDamage(maxHp * 0.1, { weapon: 'blade' });
  near(g.gold, value * 0.2, value * 0.03, 'gold: 골드 배율 적용');
  g.stats.goldMul = 1;

  const g2 = mk({ rng: NO_CRIT });
  g2.startRun();
  g2.addDamage(g2.target.maxHp * 2, { weapon: 'blade' });
  near(g2.goldBank, g2.target.value, 2, 'gold: 한 보스를 다 부수면 가치 전액');
  ok(g2.save.cores >= 1, 'core: 보스를 부수면 코어');
  eq(g2.mode, 'break', 'run: 파괴 연출 진입');
}

// ══════════════════════════════════ 6. 런 시계 — 한 판 하나
{
  const g = mk();
  g.startRun();
  eq(g.timeMax, 12, 'clock: 첫 판 12초');
  eq(g.timeLeft, 12, 'clock: 가득 찬 채로 시작');
  advance(g, 3);
  ok(g.timeLeft < 9.2 && g.timeLeft > 8.5, 'clock: 3초 지나면 9초 근처', `${g.timeLeft}`);
  ok(g.mode === 'run' || g.mode === 'break', 'clock: 진행 중 모드 유지');

  const g2 = mk();
  g2.startRun();
  g2.target.hp = 1;
  g2.addDamage(10, { weapon: 'blade' });
  const tAtBreak = g2.timeLeft;
  eq(g2.mode, 'break', 'clock: 파괴 연출');
  advance(g2, 0.3);
  eq(g2.mode, 'break', 'clock: 파괴 연출 중');
  near(g2.timeLeft, tAtBreak, 0.03, 'clock: 파괴 연출 동안 시계는 멈춘다');
  advance(g2, 0.3);
  eq(g2.mode, 'run', 'clock: 창 없이 다음 보스');
  eq(g2.round, 2, 'clock: 라운드 +1');
  ok(g2.timeLeft < 12, 'clock: 시간을 새로 주지 않는다');

  const g3 = mk();
  g3.startRun();
  g3.timeLeft = 0.01;
  g3.update(0.04);
  eq(g3.mode, 'ending', 'clock: 시간 종료 → 결산 준비');
  advance(g3, 1.2);
  eq(g3.mode, 'results', 'clock: 결산 화면');
  eq(g3.save.runs, 1, 'clock: 런 카운트');
  ok(g3.lastResult && g3.lastResult.round >= 1, 'clock: 결과에 라운드');
}

// ══════════════════════════════════ 7. 기본 강화 트리 (전 모드 구매 · 선행 조건 · 런 간 영속 유지)
{
  // 타이틀(런 외부)에서도 골드가 있으면 즉시 구매 가능!
  const gOut = mk();
  eq(gOut.mode, 'title', 'star: 초기 모드 title');
  gOut.gold = 500;
  gOut.save.gold = 500;
  eq(gOut.buyStar('power'), true, 'star: 타이틀(런 외부)에서도 골드로 즉시 구매 가능');
  eq(gOut.starLevel('power'), 1, 'star: 타이틀 구매 레벨 반영');

  const g = mk();
  g.startRun();
  g.gold = 0; g.save.gold = 0;
  eq(g.canBuyStar('power'), false, 'star: 골드 0이면 구매 불가');
  const cost = g.starNextCost('power');
  g.gold = cost; g.save.gold = cost;
  eq(g.canBuyStar('power'), true, 'star: 골드가 있으면 구매 가능');
  const before = g.stats.powerMul;
  eq(g.buyStar('power'), true, 'star: 구매 성공');
  eq(g.starLevel('power'), 1, 'star: 레벨 1');
  near(g.gold, 0, 0.001, 'star: 골드 차감');
  ok(g.stats.powerMul > before, 'star: 스탯 즉시 반영');
  ok(g.starNextCost('power') > cost, 'star: 다음 레벨이 더 비싸다');

  // 선행 조건 잠금 검증 (weight는 power Lv.2 필요)
  g.gold = 99999; g.save.gold = 99999;
  eq(g.starUnlocked('weight'), false, 'star: 선행 미달 시 2단계 노드 잠김');
  eq(g.buyStar('weight'), false, 'star: 잠긴 노드 구매 차단');
  ok(starReqText(STAR_BY_ID.weight).includes('검기 증폭 I'), 'star: 잠금 툴팁 선행 조건 텍스트 존재');
  g.buyStar('power'); // now Lv.2
  eq(g.starUnlocked('weight'), true, 'star: 선행 달성 시 즉시 해금');
  eq(g.buyStar('weight'), true, 'star: 해금 직후 구매 성공');

  // 시간 노드
  const t0 = g.timeMax;
  g.buyStar('time');
  ok(g.timeMax > t0, 'star: 전투 지속 노드가 제한시간을 늘린다', `${t0} → ${g.timeMax}`);
  ok(g.timeMax <= 40, 'star: 40초를 넘지 않는다');

  // 이슈 #1 핵심: 일반 도전이 끝나도 골드와 기본 강화는 리셋되지 않고 유지된다!
  const lvBeforeEnd = g.starLevel('power');
  const goldBeforeEnd = g.gold;
  g.abandon();
  advance(g, 1.2);
  eq(g.mode, 'results', 'star: 결산 진입');
  eq(g.buyStar('edge'), true, 'star: 결산 화면에서도 남은 골드로 즉시 구매 가능');
  g.startRun();
  eq(g.starLevel('power'), lvBeforeEnd, 'star: 새 판에서도 기본 강화 레벨 영속 유지');
  ok(g.gold > 0 && g.gold <= goldBeforeEnd, 'star: 새 판에서도 골드 영속 유지');

  const maxed = mk();
  maxed.gold = 1e9; maxed.save.gold = 1e9;
  for (let i = 0; i < 40; i++) maxed.buyStar('power');
  eq(maxed.starLevel('power'), STAR_BY_ID.power.max, 'star: 최대 레벨에서 멈춘다');
  eq(maxed.buyStar('power'), false, 'star: 최대치 구매 거부');
}

// ══════════════════════════════════ 8. 유물 (3택 드래프트 · 점진적 비용 · 슬롯 확장 · 특수 효과)
{
  const g = mk();
  g.save.cores = 0;
  eq(g.startRelicDraft().ok, false, 'relic: 코어 없으면 3택 뽑기 불가');
  const cost0 = relicDrawCost(g.save);
  eq(cost0, BASE.relicDraw, 'relic: 첫 뽑기 비용 기본값');
  g.save.cores = cost0 * 20;

  // 3택 드래프트 시작 및 선택
  const d1 = g.startRelicDraft();
  eq(d1.ok, true, 'relic: 3택 드래프트 시작 성공');
  eq(d1.choices.length, 3, 'relic: 3개 선택지 제시');
  eq(g.save.relicDraft.length, 3, 'relic: 세이브에 드래프트 보관');
  const chosenId = d1.choices[1].id;
  const p1 = g.pickRelicDraft(chosenId);
  eq(p1.ok, true, 'relic: 3택 중 원하는 유물 선택 성공');
  eq(p1.relic.id, chosenId, 'relic: 선택한 유물 지급');
  eq(g.save.relicDraft, null, 'relic: 선택 후 드래프트 종료');
  ok(g.save.equipped.includes(chosenId), 'relic: 첫 유물 자동 장착');

  // 점진적 가격 상승 검증
  const cost1 = relicDrawCost(g.save);
  ok(cost1 > cost0, 'relic: 보유 유물 수에 따라 뽑기 비용 점진 상승', `${cost0} → ${cost1}`);

  // 슬롯 확장 검증
  eq(relicSlots(g.save), 3, 'relic: 기본 3칸');
  const slotCost0 = relicSlotExpandCost(g.save);
  g.save.cores = slotCost0 + 500;
  const exp = g.expandRelicSlot();
  eq(exp.ok, true, 'relic: 코어로 슬롯 확장 성공');
  eq(relicSlots(g.save), 4, 'relic: 슬롯 3칸 → 4칸 확장');
  ok(relicSlotExpandCost(g.save) > slotCost0, 'relic: 다음 슬롯 확장 비용 상승');

  // 편의 drawRelic + 다중 보유 + 해제
  g.save.cores = 1e6;
  g.drawRelic();
  g.drawRelic();
  ok(g.save.relics.length >= 3, 'relic: 여러 개 보유');
  ok(g.save.equipped.length <= relicSlots(g.save), 'relic: 장착 칸 초과 없음');
  ok(g.toggleRelic(g.save.equipped[0]), 'relic: 해제 성공');

  // 플레이 스타일 변경 특수 효과 검증
  const st = mk().stats;
  RELIC_BY_ID.heart.apply(st);
  eq(st.relicFlags.burst5, true, 'relic: 5타 검기 폭발 플래그 적용');
  RELIC_BY_ID.hourglass.apply(st);
  eq(st.relicFlags.last3s, true, 'relic: 최후 3초 각성 플래그 적용');
  RELIC_BY_ID.smith.apply(st);
  eq(st.relicFlags.firstStrike3x, true, 'relic: 처치 후 첫 타격 3배 플래그 적용');

  g.save.perma.vault = 2;
  eq(relicSlots(g.save), 6, 'relic: 성물함 + 슬롯 확장 합산');
  g.save.relics = RELICS.map((x) => x.id);
  g.save.cores = 999999;
  eq(g.startRelicDraft().ok, false, 'relic: 모두 모으면 뽑기 불가');
}

// ══════════════════════════════════ 9. 배선
{
  const g = mk();
  eq(g.socketLink('blade-hammer'), false, 'grid: 칩 없이 장착 불가');
  g.save.chips.push('blade-hammer');
  eq(g.socketLink('blade-hammer'), true, 'grid: 칩으로 장착');
  eq(g.socketLink('blade-hammer'), false, 'grid: 중복 장착 불가');
  const s = g.stats;
  ok(s.bladeMul > 1.2 && s.hammerMul > 1.2, 'grid: 연결된 두 검류 강화');
  near(s.drillMul, 1, 0.0001, 'grid: 무관한 검류는 그대로');
  g.unsocketLink('blade-hammer');
  eq(g.save.links.length, 0, 'grid: 분리');
  for (const id of Object.keys(LINK_BY_ID)) { g.save.chips.push(id); g.socketLink(id); }
  ok(g.save.links.length <= 6, 'grid: 최대 6개');
  const boost = gridBoost({ links: ['blade-drill'] });
  ok(boost.blade > 1 && boost.drill > 1 && boost.hammer === 1, 'grid: boost 계산');
}

// ══════════════════════════════════ 10. 수동 전략 환생 (Prestige)
{
  const g = mk();
  g.startRun();
  eq(g.canRebirth(), false, 'rebirth: 1라운드에서는 불가');
  g.round = 10;
  g.gold = 2500; g.save.gold = 2500;
  g.buyStar('power');
  g.buyStar('edge');
  eq(g.canRebirth(), true, 'rebirth: 10라운드부터 가능');

  // 일반 종료는 자동 환생하지 않음!
  g.endRun();
  advance(g, 1.2);
  eq(g.save.rebirths, 0, 'rebirth: 일반 종료 시 자동 환생 없음');
  ok(g.starLevel('power') >= 1, 'rebirth: 일반 종료 시 기본 강화 유지');

  // 수동 환생 버튼 클릭 시 골드·기본강화·라운드 1R 초기화 + 대량 코어 + 영구 배율
  const bonus = g.rebirthBonus();
  ok(bonus >= 100, 'rebirth: 대량 보너스 코어 계산', `bonus=${bonus}`);
  const before = g.save.cores;
  const res = g.rebirth();
  ok(!!res, 'rebirth: 수동 환생 실행');
  eq(g.save.cores, before + bonus, 'rebirth: 대량 코어 즉시 지급');
  eq(g.save.rebirths, 1, 'rebirth: 환생 횟수 증가');
  eq(g.starLevel('power'), 0, 'rebirth: 환생 시 기본 강화 초기화');
  eq(g.round, 1, 'rebirth: 환생 시 라운드 1R 초기화');
  eq(g.gold, 0, 'rebirth: 환생 시 골드 초기화 (영구 시작 골드 0일 때)');
  g.startRun();
  ok(Math.abs(g.stats.dmgMul - (1 + BASE.rebirthMul)) < 1e-9, 'rebirth: 영구 피해 배율 +15% 반영');
  ok(rebirthCores(30) > rebirthCores(10) * 3, 'rebirth: 깊을수록 환생 코어가 기하급수적으로 크다');
}

// ══════════════════════════════════ 11. 탭 해금 ([스킬] 포함 6탭)
{
  const s = createSave();
  eq(TABS.length, 6, 'tab: 6개 탭(기본 강화·스킬·유물·배선도·환생·시련)');
  eq(tabState('stars', s, 1).open, true, 'tab: 기본 강화는 처음부터');
  eq(tabState('skills', s, 1).open, true, 'tab: 스킬(트라이포트) 탭 처음부터 해금');
  eq(tabState('relics', s, 2).open, false, 'tab: 유물은 3라운드 전 잠김');
  eq(tabState('relics', s, 3).open, true, 'tab: 유물은 3라운드에 열린다');
  s.cores = 1;
  eq(tabState('relics', s, 1).open, true, 'tab: 첫 코어가 있으면 유물 열림');
  s.cores = 0;
  eq(tabState('grid', s, 20).open, false, 'tab: 배선도는 칩셋 전 잠김');
  s.chips = ['blade-hammer'];
  eq(tabState('grid', s, 1).open, true, 'tab: 첫 칩셋이면 배선도 열림');
  eq(tabState('rebirth', s, 9).open, false, 'tab: 환생은 10라운드 전 잠김');
  eq(tabState('rebirth', s, 10).open, true, 'tab: 환생은 10라운드에 열린다');
  eq(tabState('contracts', s, 39).open, false, 'tab: 시련은 39라운드에서 잠김');
  eq(tabState('contracts', s, 40).open, true, 'tab: 시련은 40라운드에 열린다');

  const g = mk();
  g.startRun();
  g.round = 2;
  g.drainEvents();
  g.round = 3;
  g.refreshTabs();
  const ev = g.drainEvents().filter((e) => e.type === 'tabUnlock');
  ok(ev.length === 1 && ev[0].id === 'relics', 'tab: 3라운드에서 유물 탭 해금 알림');
}

// ══════════════════════════════════ 12. 벽 보스 칩셋 · 시련
{
  const g = mk();
  g.startRun();
  g.round = 10;
  g.spawnTarget(10);
  g.target.hp = 1;
  g.addDamage(10, { weapon: 'blade' });
  advance(g, 0.6);
  ok(g.save.chips.length >= 1, 'wall: 벽 보스가 칩셋을 준다');
  eq(g.round, 11, 'wall: 벽 통과');

  const g2 = mk();
  eq(g2.toggleContract('hurry'), false, 'contract: 40 라운드 전 잠김');
  g2.save.best.round = CONTRACTS_UNLOCK_ROUND;
  eq(g2.toggleContract('hurry'), true, 'contract: 40 라운드에 해금');
  ok(g2.stats.timeLv >= 0, 'contract: 적용 후에도 스탯 유효');
  eq(g2.toggleContract('titan'), true, 'contract: 거신 활성');
  ok(g2.stats.hpMul > 1.5, 'contract: HP +70%');
  eq(g2.toggleContract('blind'), true, 'contract: 무표식 활성');
  eq(g2.toggleContract('regen'), false, 'contract: 최대 3개');
}

// ══════════════════════════════════ 13. 한 판 전체 흐름 & 6요소 결산
{
  const g = mk({ rng: mulberry32(99) });
  g.startRun();
  let guard = 0;
  while (g.mode !== 'results' && guard++ < 5000) {
    if (g.mode === 'run') {
      if (g.gold > 60) g.buyStar('power');
      iai(g);
    }
    g.update(1 / 30);
    g.drainEvents();
  }
  eq(g.mode, 'results', 'flow: 한 판이 결산까지 돈다');
  ok(g.round >= 3, 'flow: 초반에도 여러 라운드를 부순다', `round=${g.round}`);
  ok(g.lastResult.cores >= 1, 'flow: 코어를 벌었다');
  ok(typeof g.lastResult.bestRound === 'number' && g.lastResult.bestRound >= g.lastResult.round, 'flow: 결산 6요소 bestRound 포함');
  ok(typeof g.lastResult.gold === 'number' && g.lastResult.gold > 0, 'flow: 결산 6요소 이번에 번 골드 포함');
  ok(Number.isFinite(g.damage) && g.damage > 0, 'flow: 피해 유한');
  ok(g.timeLeft >= 0 && g.timeLeft <= 40, 'flow: 시계 범위');
}

// ══════════════════════════════════ 14. 수치 안정성
{
  const g = mk({ rng: mulberry32(5) });
  g.startRun();
  g.gold = 1e9; g.save.gold = 1e9;
  for (let passIdx = 0; passIdx < 3; passIdx++) {
    for (const n of STARS) for (let i = 0; i < n.max; i++) g.buyStar(n.id);
  }
  g.save.relics = RELICS.map((r) => r.id);
  g.save.equipped = RELICS.slice(0, 5).map((r) => r.id);
  g.save.links = Object.keys(LINK_BY_ID).slice(0, 6);
  g.save.rebirths = 40;
  g.resetStats();
  const st = g.stats;
  const finite = Object.entries(st).every(([k, v]) => typeof v !== 'number' || Number.isFinite(v));
  ok(finite, 'stability: 전부 켠 스탯이 유한');
  ok(g.dps > 0 && Number.isFinite(g.dps), 'stability: DPS 유한');
  ok(g.critAvg >= 1, 'stability: 치명타 기대값 1 이상');
  ok(g.timeMax <= 40, 'stability: 제한시간 40초 이하');
  eq(fmt(1234), '1,234', 'fmt: 천 단위');
  eq(fmt(15000), '1.5만', 'fmt: 만 단위');
  eq(fmt(2_500_000), '250만', 'fmt: 만 단위 큰 수');
  eq(fmt(3.2e8), '3.2억', 'fmt: 억 단위');
  eq(fmt(4.5e12), '4.5조', 'fmt: 조 단위');
  eq(fmtTime(12), '12.0초', 'fmt: 초 표기');
  eq(clamp(5, 0, 3), 3, 'util: clamp');
  const rng = mulberry32(42);
  const a = [rng(), rng(), rng()];
  const rng2 = mulberry32(42);
  ok(a.every((v, i) => v === rng2()), 'util: 시드 재현성');
  ok(starCost(STAR_BY_ID.mark, 0) > 0, 'util: 강화 비용 계산');
}

// ══════════════════════════════════ 15. 기록 · 벽 보상 · 세이브 호환
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.addDamage(g.target.maxHp * 2, { weapon: 'blade' });
  const coreBefore = g.save.cores;
  ok(coreBefore >= 1, 'v3: 보스를 부수면 코어');

  const g2 = mk({ rng: NO_CRIT });
  g2.startRun();
  g2.round = 10;
  g2.spawnTarget(10);
  const plain = coreGain(10);
  g2.target.hp = 1;
  g2.addDamage(10, { weapon: 'blade' });
  ok(g2.save.cores >= Math.round(plain * 1.5), 'v3: 벽 보스 코어 1.5배 이상', `${g2.save.cores} vs ${plain}`);

  const g4 = mk();
  g4.startRun();
  g4.addDamage(g4.target.maxHp * 0.5, { weapon: 'blade' });
  g4.endRun();
  advance(g4, 1.2);
  ok(g4.save.totalDamage > 0, 'v3: 누적 피해 기록');
  ok(g4.save.runs === 1, 'v3: 판 수 기록');

  ok(!!LINK_BY_ID['core-blade'] && !!LINK_BY_ID['core-orbital'], 'v3: 심장 배선 2종');
  const boost = gridBoost({ links: ['core-blade'] });
  ok(boost.all > 1, 'v3: 심장 배선은 전체 피해');
  ok(RELICS.length >= 15, 'v3: 유물 15종');

  const raw = JSON.parse(serializableSave(createSave()));
  ok('totalDamage' in raw && 'seenRelics' in raw && 'tripods' in raw && 'gold' in raw, 'v5: 세이브에 v5 확장 필드 존재');
  const n = normalizeSave({ ...raw, totalDamage: '12', tutorialStep: 99 });
  eq(n.totalDamage, 12, 'v3: 기록 정규화');
  eq(n.tutorialStep, 9, 'v3: 튜토리얼 단계 상한');
  const legacy = normalizeSave({ v: 2, cores: 5, best: { round: 7 }, links: ['blade-hammer'] });
  eq(legacy.cores, 5, 'v3: v2 세이브 로드');
  eq(legacy.best.round, 7, 'v3: v2 최고 기록 유지');
}

// ══════════════════════════════════ 16. v4 계승 — 연격 · 벽 페이즈 · 탭 알림 · 이정표 · 실루엣
{
  eq(VERSION, '5.0.0', 'v5: 버전 5.0.0');

  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.target.hp = g.target.maxHp;
  for (let i = 0; i < 3; i++) { g.cd.blade = 0; g.stroke = null; iai(g); }
  ok(g.combo >= 3, 'v4: 연격이 쌓인다', `combo=${g.combo}`);
  advance(g, 0.5);
  ok(g.combo >= 3, 'v4: 짧은 틈으로는 끊기지 않는다');
  advance(g, 3.0);
  eq(g.combo, 0, 'v4: 연격 유지 시간이 지나면 0으로 돌아간다');

  const g2 = mk({ rng: NO_CRIT });
  g2.startRun();
  g2.combo = 999;
  g2.target.hp = g2.target.maxHp;
  g2.cd.blade = 0;
  g2.stroke = null;
  const dmgCapped = iai(g2);
  const g3 = mk({ rng: NO_CRIT });
  g3.startRun();
  g3.combo = BASE.comboMax;
  g3.target.hp = g3.target.maxHp;
  g3.cd.blade = 0;
  g3.stroke = null;
  const dmgMax = iai(g3);
  eq(dmgCapped, dmgMax, 'v4: 연격 보너스는 상한에서 멈춘다');

  const w = mk({ rng: NO_CRIT });
  w.startRun();
  w.round = 10;
  w.spawnTarget(10);
  w.drainEvents();
  w.target.hp = Math.round(w.target.maxHp * 0.5);
  w.addDamage(1, { weapon: 'blade' });
  const ph1 = w.drainEvents().filter((e) => e.type === 'phase');
  ok(ph1.length === 1 && ph1[0].phase === 1, 'v4: 벽 보스 60%에서 1페이즈');
  w.target.hp = Math.round(w.target.maxHp * 0.15);
  w.addDamage(1, { weapon: 'blade' });
  const ph2 = w.drainEvents().filter((e) => e.type === 'phase');
  ok(ph2.length === 1 && ph2[0].phase === 2, 'v4: 벽 보스 20%에서 2페이즈');
  const plain = mk({ rng: NO_CRIT });
  plain.startRun();
  plain.spawnTarget(12);
  plain.drainEvents();
  plain.target.hp = Math.round(plain.target.maxHp * 0.1);
  plain.addDamage(1, { weapon: 'blade' });
  eq(plain.drainEvents().filter((e) => e.type === 'phase').length, 0, 'v4: 일반 보스는 페이즈가 없다');

  const wb = mk({ rng: NO_CRIT });
  wb.startRun();
  wb.round = 10;
  wb.spawnTarget(10);
  wb.target.hp = 1;
  wb.addDamage(10, { weapon: 'blade' });
  ok(wb.breakHold > BASE.breakHold, 'v4: 벽 보스 파괴 연출이 길다', `${wb.breakHold}`);

  const t1 = mk();
  t1.save.best.round = 45;
  t1.startRun();
  t1.drainEvents();
  eq(t1.drainEvents().filter((e) => e.type === 'tabUnlock').length, 0, 'v4: 이미 열린 탭은 시작할 때 알리지 않는다');

  const t2 = mk();
  t2.save.best.round = 20;
  t2.startRun();
  t2.round = 39;
  t2.refreshTabs();
  t2.drainEvents();
  t2.round = 40;
  t2.refreshTabs();
  const unlocked = t2.drainEvents().filter((e) => e.type === 'tabUnlock');
  ok(unlocked.length === 1 && unlocked[0].id === 'contracts', 'v4: 40라운드에서 시련 탭만 알린다', JSON.stringify(unlocked.map((e) => e.id)));

  const c1 = mk();
  c1.save.best.round = 20;
  c1.round = 40;
  eq(contractsUnlocked(c1.save, c1.round), true, 'v4: 이번 판 라운드로도 시련 해금');
  eq(c1.toggleContract('hurry'), true, 'v4: 탭과 토글 기준이 같다');
  const c2 = mk();
  c2.save.best.round = 20;
  c2.round = 39;
  eq(c2.toggleContract('hurry'), false, 'v4: 39라운드에서는 여전히 잠김');

  const msave = createSave();
  msave.best.round = 11;
  const first = freshMilestones(msave);
  ok(first.some((m) => m.id === 'wall10'), 'v4: 11라운드에서 첫 벽 이정표');
  eq(freshMilestones(msave).length, 0, 'v4: 이정표는 한 번만 알린다');
  ok(MILESTONES.length >= 10, 'v4: 이정표 10종 이상');
  const rt = normalizeSave(JSON.parse(serializableSave(msave)));
  ok(rt.milestones && rt.milestones.wall10, 'v4: 이정표가 세이브에 남는다');

  const mono = TIERS.find((t) => t.shape === 'monolith');
  const sil = bossSilhouette(mono);
  ok(sil.y <= 1.1, 'v4: 비석 실루엣이 화면을 뚫지 않게 낮아졌다');
  const g4 = mk();
  g4.layout(1920, 1080);
  const tall = g4.shapeFor(mono);
  ok(g4.cy - tall.ry * 1.2 > 100, 'v4: 비석 꼭대기가 상단 HUD 아래에 온다', `${(g4.cy - tall.ry * 1.2).toFixed(0)}px`);
  const sc = mk();
  sc.layout(1280, 720);
  const tall720 = sc.shapeFor(mono);
  ok(sc.cy - tall720.ry * 1.2 > 100, 'v4: 1280x720 에서도 비석이 HUD 아래', `${(sc.cy - tall720.ry * 1.2).toFixed(0)}px`);
  ok(sc.baseR >= 130, 'v4: 작은 창에서도 보스가 너무 작아지지 않는다', `${sc.baseR.toFixed(0)}px`);
  const big = mk();
  big.layout(2560, 1440);
  ok(big.baseR <= 2560 * 0.17 + 0.01, 'v4: 큰 화면에서 보스가 과도하게 커지지 않는다');
  ok(popupScale(10, 1e6) < popupScale(1e5, 1e6), 'v4: 피해 숫자 크기는 피해 비율을 따른다');
  ok(popupScale(10, 1e6) >= 0.6, 'v4: 작은 피해도 최소 크기 유지');

  const d = mk();
  d.startRun();
  d.round = 8;
  d.spawnTarget(8);
  d.switchWeapon('drill');
  d.setHolding(true);
  d.drainEvents();
  d.switchWeapon('blade');
  const off = d.drainEvents().filter((e) => e.type === 'beamOff');
  eq(off.length, 1, 'v4: 무기 전환 시 열선이 꺼진다');
  eq(d.holding, false, 'v4: 전환 후 홀드 해제');

  ok(TIERS.every((t) => typeof t.id === 'string' && t.id.length > 0), 'v4: 등급 id 정의');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const dv = mk({ storage: mem });
  dv.save.cores = 777;
  dv.saveGame();
  const saved = loadSaveFrom(mem).cores;
  dv.devSession = true;
  dv.save.cores = 1;
  eq(dv.saveGame(), false, 'v4: dev 세션은 저장하지 않는다');
  eq(loadSaveFrom(mem).cores, saved, 'v4: dev 세션이 실제 세이브를 덮어쓰지 않는다');

  const m1 = buildMesh('rock', 111, mulberry32(11));
  const m2 = buildMesh('rock', 222, mulberry32(22));
  let diff = 0;
  for (let i = 0; i < m1.verts.length; i++) if (Math.abs(m1.verts[i][1] - m2.verts[i][1]) > 1e-6) diff++;
  ok(diff > m1.verts.length * 0.5, 'v4: 바위 실루엣이 보스마다 다르다', `${diff}/${m1.verts.length}`);
}

// ══════════════════════════════════ 17. v5 — 트라이포트 스킬 · 특수 유물 실전 발동 · 3단계 트리 세분화
{
  eq(STAR_TIERS.length, 3, 'v5: 기본 강화 3단계 트리');
  ok(STARS.length >= 18, 'v5: 세분화된 기본 강화 18종 이상', `count=${STARS.length}`);

  const g = mk({ rng: NO_CRIT });
  // 1티어는 기본 해금, 2티어(5R)와 3티어(12R)는 초반 잠김
  eq(tripodTierUnlocked(0, g.save, 1), true, 'v5: 트라이포트 1티어 기본 해금');
  eq(tripodTierUnlocked(1, g.save, 1), false, 'v5: 트라이포트 2티어 1R 잠김');
  eq(g.selectTripod('blade', 1, 'bleed_cut'), false, 'v5: 잠긴 트라이포트 선택 차단');

  // 1티어 잔상 베기(afterimage) 선택 및 실전 발동 검증
  eq(g.selectTripod('blade', 0, 'afterimage'), true, 'v5: 발도 참격 1티어 잔상 베기 선택');
  g.startRun();
  g.target.hp = g.target.maxHp;
  g.drainEvents();
  iai(g);
  const procs = g.drainEvents().filter((e) => e.type === 'proc' && e.kind === 'afterimage');
  ok(procs.length >= 1, 'v5: 일섬 시 잔상 베기 트라이포트 실제 발동');

  // 2티어 해금 후 출혈 검흔(bleed_cut) 선택 및 지속 피해 검증
  g.save.best.round = 12;
  eq(g.selectTripod('blade', 1, 'bleed_cut'), true, 'v5: 2티어 출혈 검흔 선택');
  g.cd.blade = 0;
  g.stroke = null;
  g.target.hp = g.target.maxHp;
  iai(g);
  ok(g.target.bleedT > 0 && g.target.bleedDps > 0, 'v5: 출혈 트라이포트 DoT 부여');
  const hpBeforeBleed = g.target.hp;
  advance(g, 0.8);
  ok(g.target.hp < hpBeforeBleed, 'v5: 출혈 DoT 실제 HP 감소');

  // 비검 위성 추가 비검 트라이포트
  g.selectTripod('orbital', 0, 'extra_orb');
  ok(g.stats.orbitalBlades >= 1, 'v5: 비검 트라이포트 추가 비검 반영');

  // 특수 유물 실전 발동: 5타 검기 폭발(burst5)
  const gr = mk({ rng: NO_CRIT });
  gr.save.relics = ['heart', 'hourglass'];
  gr.save.equipped = ['heart', 'hourglass'];
  gr.resetStats();
  gr.startRun();
  gr.target.hp = gr.target.maxHp * 10;
  gr.drainEvents();
  for (let i = 0; i < 5; i++) {
    gr.addDamage(10, { weapon: 'blade', x: gr.cx, y: gr.cy });
  }
  const auraProcs = gr.drainEvents().filter((e) => e.type === 'proc' && e.kind === 'aura');
  ok(auraProcs.length >= 1, 'v5: 유물 5타마다 검기 폭발 실제 발동');

  // 특수 유물 실전 발동: 남은 시간 3초 이하 치명타 100% (last3s)
  gr.timeLeft = 2.5;
  gr.target.hp = gr.target.maxHp * 10;
  gr.crits = 0;
  gr.addDamage(10, { weapon: 'hammer', x: gr.cx, y: gr.cy });
  eq(gr.crits, 1, 'v5: 최후 3초의 각성 유물 100% 치명타 발동');

  // 무클릭 스와이프 토글 저장
  gr.setHoverAttack(false);
  eq(gr.save.hoverAttack, false, 'v5: 무클릭 조작 토글 저장');
  gr.setHoverAttack(true);
  eq(gr.save.hoverAttack, true, 'v5: 무클릭 조작 복원');
}

// ══════════════════════════════════ 결과
const total = pass + fails.length;
console.log('');
console.log('═══ MONOLITH BREAKER · QA (v5) ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
