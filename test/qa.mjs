// MONOLITH CRUSHER — QA
//
//   node test/qa.mjs
//
// 게임의 약속을 하나씩 확인한다:
//   · 라운드마다 거대한 타겟 하나, 부수면 다음 라운드로
//   · 1~5 원석 · 6~10 금고 · 11~15 반응로 · 16+ 성물
//   · 검기 → 해머 → 드릴 → 궤도 순서로 해금
//   · 단련 카드는 마나로 사고, 즉시 세진다
//   · 세이브 키는 ssmonolith.v1 하나, 연구소는 영구

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const mod = (rel) => pathToFileURL(join(REPO, rel)).href;

let pass = 0;
const fails = [];
function check(name, cond, detail) {
  if (cond) { pass++; return true; }
  fails.push(name + (detail ? ' — ' + detail : ''));
  return false;
}
function eq(name, got, want) {
  return check(name, got === want, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}
function near(name, got, want, tol) {
  return check(name, Math.abs(got - want) <= tol, `got ${got} want ${want}±${tol}`);
}
function gt(name, got, min) {
  return check(name, got > min, `got ${got} want > ${min}`);
}
function lt(name, got, max) {
  return check(name, got < max, `got ${got} want < ${max}`);
}

// ───────────────────────────────────────────────────── 모듈
const CFG = await import(mod('src/config.js'));
const { Monolith } = await import(mod('src/game.js'));
const RENDER = await import(mod('src/render.js'));

const {
  SAVE_KEY, CACHE, RUN, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, CARDS, LAB,
  tierForRound, targetMaxHp, timeBonusForRound, cardCost, labCost, labMaxTotal,
  createSave, normalizeSave, serializableSave, loadSaveFrom, saveTo,
  formatNum, formatTime, mulberry32, LAB_BY_ID,
} = CFG;

function storageStub(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

function fresh(lab, seed = 12345) {
  const g = new Monolith({ rng: mulberry32(seed), save: createSave() });
  if (lab) Object.assign(g.save.lab, lab);
  g.resetStats();
  g.layout(1600, 900);
  return g;
}

// ───────────────────────────────────────────────────── 1. 기본 상수
eq('세이브 키 분리', SAVE_KEY, 'ssmonolith.v1');
eq('캐시버스터', CACHE, '20261202monolith1');
eq('시작 시간 90초', RUN.startTime, 90);
eq('타겟 4등급', TIERS.length, 4);
eq('무기 3종 + 궤도', WEAPON_ORDER.length, 3);

eq('R1 = 원석', tierForRound(1).id, 'crystal');
eq('R5 = 원석', tierForRound(5).id, 'crystal');
eq('R6 = 금고', tierForRound(6).id, 'vault');
eq('R10 = 금고', tierForRound(10).id, 'vault');
eq('R11 = 반응로', tierForRound(11).id, 'reactor');
eq('R15 = 반응로', tierForRound(15).id, 'reactor');
eq('R16 = 성물', tierForRound(16).id, 'relic');
eq('R99 = 성물', tierForRound(99).id, 'relic');

// ───────────────────────────────────────────────────── 2. HP 스케일링
eq('R1 HP', targetMaxHp(1), Math.round(210 * TIERS[0].hpMul));
gt('R2 HP > R1', targetMaxHp(2), targetMaxHp(1));
gt('R5 HP > R4', targetMaxHp(5), targetMaxHp(4));
gt('금고 진입은 더 단단하다', targetMaxHp(6), targetMaxHp(5) * 1.3);
gt('R20 HP > R10 HP × 10', targetMaxHp(20), targetMaxHp(10) * 10);
check('HP 단조 증가', (() => {
  for (let r = 2; r <= 40; r++) if (targetMaxHp(r) <= targetMaxHp(r - 1)) return false;
  return true;
})());
eq('HP 정수', targetMaxHp(7), Math.round(targetMaxHp(7)));

// ───────────────────────────────────────────────────── 3. 시간 · 비용
gt('보너스는 라운드와 함께', timeBonusForRound(5), timeBonusForRound(1));
check('보너스 상한', timeBonusForRound(60) <= RUN.timeBonusCap + 0.001);
gt('보너스 + 추가', timeBonusForRound(5, 3), timeBonusForRound(5));
gt('카드 비용 증가', cardCost(10), cardCost(3));
const income = targetMaxHp(5) * RUN.manaPerDamage;
check('한 라운드 마나로 카드 1장 이상', income >= cardCost(5), `${income} vs ${cardCost(5)}`);
check('카드 2장은 안 된다', income < cardCost(5) * 1.6, `${income} vs ${cardCost(5)}`);

// ───────────────────────────────────────────────────── 4. 무기 해금
{
  const g = fresh();
  g.startRun();
  eq('R1 무기 = 검기', g.weapon, 'blade');
  check('R1 해머 잠김', !g.isUnlocked('hammer'));
  check('R1 드릴 잠김', !g.isUnlocked('drill'));
  check('R1 궤도 잠김', !g.isUnlocked('orbital'));
  eq('R1 해머 전환 실패', g.switchWeapon('hammer'), false);
  eq('R1 무기 그대로', g.weapon, 'blade');
  g.round = 3;
  check('R3 해머 해금', g.isUnlocked('hammer'));
  eq('R3 해머 전환', g.switchWeapon('hammer'), true);
  eq('R3 무기 = 해머', g.weapon, 'hammer');
  g.round = 6;
  check('R6 드릴 해금', g.isUnlocked('drill'));
  g.round = 9;
  check('R9 궤도 해금', g.isUnlocked('orbital'));
  g.switchWeapon('blade');
  eq('Tab 순환 1', g.cycleWeapon(1), 'hammer');
  eq('Tab 순환 2', g.cycleWeapon(1), 'drill');
  eq('Tab 순환 3 (되돌아옴)', g.cycleWeapon(1), 'blade');
  eq('Tab 역순', g.cycleWeapon(-1), 'drill');
}

// ───────────────────────────────────────────────────── 5. 피해 계산
{
  const g = fresh();
  g.startRun();
  const hp0 = g.target.hp;
  const dmg = g.addDamage(50, { weapon: 'blade', x: g.cx, y: g.cy, noCrit: true });
  eq('피해 = 50', dmg, 50);
  eq('HP 감소', g.target.hp, hp0 - 50);
  eq('점수 = 피해', Math.round(g.score), 50);
  near('마나 = 피해 × 0.135', g.mana, 50 * RUN.manaPerDamage, 0.001);
  eq('피해 정수', Number.isInteger(dmg), true);
  const ev = g.drainEvents().filter((e) => e.type === 'hit');
  eq('hit 이벤트 1개', ev.length, 1);
  check('치명타 확률은 0 이상 1 미만', g.stats.crit >= 0 && g.stats.crit < 1);
  // 치명타 배율
  const g2 = fresh();
  g2.startRun();
  g2.stats.crit = 1;
  g2.stats.critMult = 2;
  const c = g2.addDamage(100, { weapon: 'hammer', x: g2.cx, y: g2.cy });
  eq('치명타 2배', c, 200);
  eq('치명 이벤트', g2.drainEvents().some((e) => e.type === 'hit' && e.crit), true);
}

// ───────────────────────────────────────────────────── 6. 검기
{
  const g = fresh();
  g.startRun();
  const hp0 = g.target.hp;
  g.slash(g.cx - 400, g.cy, g.cx + 400, g.cy);
  const hp1 = g.target.hp;
  gt('검기 명중', hp0 - hp1, 0);
  const before = g.target.hp;
  g.slash(g.cx - 400, g.cy, g.cx + 400, g.cy);
  eq('쿨다운 중엔 피해 없음', g.target.hp, before);
  // 쿨다운이 지나면 다시
  for (let i = 0; i < 20; i++) g.update(1 / 60);
  g.slash(g.cx - 400, g.cy, g.cx + 400, g.cy);
  lt('쿨다운 뒤 피해', g.target.hp, before);
  // 빗나감
  const g2 = fresh();
  g2.startRun();
  const hpA = g2.target.hp;
  g2.slash(10, 10, 60, 10);
  eq('빗나가면 피해 없음', g2.target.hp, hpA);
  // 긴 스와이프가 더 세다
  const g3 = fresh(1);
  g3.startRun();
  const d1 = g3.slash(g3.cx - 60, g3.cy, g3.cx + 60, g3.cy);
  for (let i = 0; i < 20; i++) g3.update(1 / 60);
  const d2 = g3.slash(g3.cx - 400, g3.cy, g3.cx + 400, g3.cy);
  gt('긴 베기가 더 강하다', d2, d1);
}

// ───────────────────────────────────────────────────── 7. 해머
{
  const g = fresh();
  g.startRun();
  g.round = 3;
  g.switchWeapon('hammer');
  const hp0 = g.target.hp;
  const d = g.strike(g.cx, g.cy);
  gt('해머 명중', d, 0);
  eq('해머 피해 반영', g.target.hp, hp0 - d);
  eq('해머 쿨다운 중 무시', g.strike(g.cx, g.cy), 0);
  const g2 = fresh();
  g2.startRun();
  g2.round = 3;
  g2.switchWeapon('hammer');
  const hpX = g2.target.hp;
  eq('해머 빗나감', g2.strike(20, 20), 0);
  eq('빗나간 해머 피해 없음', g2.target.hp, hpX);
  for (let i = 0; i < 40; i++) g2.update(1 / 60);
  gt('0.5초 뒤 재타격', g2.strike(g2.cx, g2.cy), 0);
}

// ───────────────────────────────────────────────────── 8. 드릴 · 궤도
{
  const g = fresh();
  g.startRun();
  g.round = 6;
  g.spawnTarget(6);
  g.switchWeapon('drill');
  g.setPointer(g.cx, g.cy);
  g.setHolding(true);
  const hp0 = g.target.hp;
  for (let i = 0; i < 30; i++) g.update(1 / 60);
  gt('드릴 지속 피해', hp0 - g.target.hp, 0);
  const firstHalf = hp0 - g.target.hp;
  for (let i = 0; i < 60; i++) g.update(1 / 60);
  const secondHalf = hp0 - g.target.hp - firstHalf;
  gt('드릴 과열로 더 아프다', secondHalf / 2, firstHalf);
  g.setHolding(false);
  for (let i = 0; i < 20; i++) g.update(1 / 60);
  const hpAfter = g.target.hp;
  for (let i = 0; i < 30; i++) g.update(1 / 60);
  eq('손을 떼면 멈춘다', g.target.hp, hpAfter);

  const g2 = fresh();
  g2.startRun();
  g2.round = 8;
  g2.spawnTarget(8);
  eq('R8 궤도 없음', g2.orbital.length, 0);
  g2.round = 9;
  g2.spawnTarget(9);
  g2.setupOrbitals();
  eq('R9 궤도 2개', g2.orbital.length, ORBITAL.baseBlades);
  const hpA = g2.target.hp;
  for (let i = 0; i < 60; i++) g2.update(1 / 60);
  gt('궤도 자동 피해', hpA - g2.target.hp, 0);
  gt('궤도가 회전한다', Math.abs(g2.orbital[0].x - g2.cx) + Math.abs(g2.orbital[0].y - g2.cy), 10);
}

// ───────────────────────────────────────────────────── 9. 라운드 클리어 → 단련
{
  const g = fresh();
  g.startRun();
  const bonus = timeBonusForRound(1, g.stats.roundBonus);
  g.addDamage(g.target.hp, { weapon: 'blade', noCrit: true });
  eq('타겟 파괴 → break', g.mode, 'break');
  check('break 이벤트', g.drainEvents().some((e) => e.type === 'break'));
  const scoreAfterKill = g.score;
  gt('라운드 보너스 점수', scoreAfterKill, g.target.maxHp * 0.9);
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  eq('break 뒤 단련', g.mode, 'forge');
  eq('라운드 증가', g.round, 2);
  near('남은 시간 = 이전 + 보너스', g.timeLeft, RUN.startTime + bonus, 1.5);
  check('다음 타겟 등장', !!g.target && g.target.hp === targetMaxHp(2));
  eq('단련 카드 3장', g.forge.options.length, 3);
  eq('카드 중복 없음', new Set(g.forge.options.map((c) => c.id)).size, 3);
  eq('카드 비용', g.forge.cost, cardCost(1));
  const power0 = g.power;
  const mana0 = g.mana;
  check('카드 구매 가능', g.mana >= g.forge.cost);
  const opt = g.forge.options[0];
  const ok = g.pickCard(0);
  eq('카드 구매 성공', ok, true);
  eq('구매 후 런 재개', g.mode, 'run');
  near('마나 차감', g.mana, mana0 - g.forge.cost, 0.001);
  if (opt.id === 'power') gt('공명 → 위력 증가', g.power, power0);
  if (opt.id !== 'power') eq('위력 그대로', g.power, power0);
  check('카드 소유 기록', g.owned[opt.id] >= 1);
}

// ───────────────────────────────────────────────────── 10. 카드 효과
{
  for (const card of CARDS) {
    const g = fresh();
    g.startRun();
    const before = JSON.stringify(g.stats);
    card.apply(g.stats);
    check(`카드 적용: ${card.id}`, JSON.stringify(g.stats) !== before);
  }
  const g = fresh();
  g.startRun();
  const p0 = g.power;
  g.stats.powerMul *= 1.18;
  near('공명 +18%', g.power / p0, 1.18, 0.0001);
  // 위성 카드는 궤도 수를 늘린다
  const g2 = fresh();
  g2.startRun();
  g2.round = 9;
  g2.spawnTarget(9);
  g2.setupOrbitals();
  const n0 = g2.stats.orbitalBlades;
  CFG.CARD_BY_ID.satellite.apply(g2.stats);
  g2.setupOrbitals();
  eq('위성 카드 +1 칼날', g2.stats.orbitalBlades, n0 + 1);
  eq('궤도 배열 갱신', g2.orbital.length, n0 + 1);
}

// ───────────────────────────────────────────────────── 11. 단련 건너뛰기 · 마나 부족
{
  const g = fresh();
  g.startRun();
  g.addDamage(g.target.hp, { noCrit: true });
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  g.mana = 0;
  eq('마나 없으면 구매 실패', g.pickCard(0), false);
  eq('여전히 단련 화면', g.mode, 'forge');
  eq('건너뛰기 성공', g.skipForge(), true);
  eq('건너뛰면 재개', g.mode, 'run');
  eq('단련 화면 닫힘', g.forge.picked, -1);
}

// ───────────────────────────────────────────────────── 12. 타이머 종료 → 정산
{
  const st = storageStub();
  const g = new Monolith({ rng: mulberry32(9), storage: st });
  g.layout(1600, 900);
  g.startRun();
  g.addDamage(120, { noCrit: true });
  g.timeLeft = 0.05;
  for (let i = 0; i < 200; i++) g.update(1 / 60);
  eq('시간 종료 → 정산', g.mode, 'results');
  check('결과 객체', !!g.lastResult);
  gt('별가루 획득', g.lastResult.gained, 0);
  eq('별가루 저장', g.save.stardust, g.lastResult.gained);
  eq('런 카운트', g.save.runs, 1);
  eq('최고 기록 갱신', g.save.best.round, g.round);
  check('세이브 저장됨', st.getItem(SAVE_KEY) != null);
  const raw = JSON.parse(st.getItem(SAVE_KEY));
  eq('세이브 버전', raw.v, 1);
  gt('세이브 점수', raw.best.score, 0);
}

// ───────────────────────────────────────────────────── 13. 세이브 · 로드
{
  const st = storageStub();
  const save = createSave();
  save.stardust = 123;
  save.best = { round: 12, score: 4567 };
  save.lab = { edge: 3, resonance: 2 };
  save.muted = true;
  save.runs = 5;
  eq('저장 성공', saveTo(st, save), true);
  const loaded = loadSaveFrom(st);
  eq('별가루 로드', loaded.stardust, 123);
  eq('최고 라운드 로드', loaded.best.round, 12);
  eq('연구소 로드', loaded.lab.edge, 3);
  eq('음소거 로드', loaded.muted, true);

  const bad = storageStub({ [SAVE_KEY]: '{oops' });
  eq('깨진 세이브는 초기화', loadSaveFrom(bad).stardust, 0);
  const weird = storageStub({ [SAVE_KEY]: JSON.stringify({ stardust: -5, lab: { edge: 999, nope: 3 }, best: { round: 'x' } }) });
  const w = loadSaveFrom(weird);
  eq('음수 별가루 보정', w.stardust, 0);
  eq('연구소 최대치 클램프', w.lab.edge, LAB_BY_ID.edge.max);
  eq('모르는 노드 무시', w.lab.nope, undefined);
  eq('잘못된 기록 무시', w.best.round, 0);
  const legacy = storageStub({ 'sssort.v17': JSON.stringify({ stardust: 9999 }) });
  eq('옛 세이브 키는 안 읽는다', loadSaveFrom(legacy).stardust, 0);
  check('직렬화 라운드트립', normalizeSave(JSON.parse(serializableSave(save))).stardust === 123);
}

// ───────────────────────────────────────────────────── 14. 연구소
{
  const g = fresh();
  g.save.stardust = 0;
  eq('별가루 없으면 구매 실패', g.buyLab('edge'), false);
  g.save.stardust = 100;
  const p0 = g.stats.bladeMult;
  eq('구매 성공', g.buyLab('edge'), true);
  eq('레벨 1', g.labLevel('edge'), 1);
  eq('별가루 차감', g.save.stardust, 100 - labCost(LAB_BY_ID.edge, 0));
  near('검기 +12%', g.stats.bladeMult / p0, 1.12, 0.0001);
  const cost1 = g.labNextCost('edge');
  gt('다음 레벨 더 비싸다', cost1, labCost(LAB_BY_ID.edge, 0));
  // 만렙
  g.save.stardust = 1e9;
  for (let i = 0; i < 50; i++) g.buyLab('edge');
  eq('만렙 고정', g.labLevel('edge'), LAB_BY_ID.edge.max);
  eq('만렙 뒤 구매 불가', g.buyLab('edge'), false);
  // 시작 라운드
  const g2 = fresh({ headstart: 3 });
  eq('선봉 3렙 → R4 시작', g2.startRound(), 4);
  g2.startRun();
  eq('시작 라운드 적용', g2.round, 4);
  eq('시작 타겟도 R4', g2.target.round, 4);
  // 시작 시간
  const g3 = fresh({ reserve: 2 });
  g3.startRun();
  eq('비축 2렙 → 100초', g3.timeMax, 100);
  eq('남은 시간 = 100', Math.round(g3.timeLeft), 100);
  // 마나
  const g4 = fresh({ alchemy: 2 });
  near('연금 2렙 마나 +24%', g4.stats.manaMult, 1.24, 0.001);
  check('연구소 총 비용', labMaxTotal() > 1000);
  eq('연구소 진행도', fresh().labProgress().have, 0);
}

// ───────────────────────────────────────────────────── 15. 최고 기록 · 별가루
{
  const st = storageStub();
  const g = new Monolith({ rng: mulberry32(5), storage: st });
  g.layout(1600, 900);
  g.save.best = { round: 30, score: 999999 };
  g.startRun();
  g.addDamage(100, { noCrit: true });
  g.timeLeft = 0.01;
  for (let i = 0; i < 200; i++) g.update(1 / 60);
  eq('기존 최고 점수 유지', g.save.best.score, 999999);
  eq('최고 라운드 유지', g.save.best.round, 30);
  eq('갱신 아님', g.lastResult.best, false);
  const g2 = fresh();
  g2.startRun();
  g2.addDamage(500, { noCrit: true });
  const gs = g2.stardustGain();
  gt('별가루 공식', gs, 0);
  const g3 = fresh({ fortune: 5 });
  g3.startRun();
  g3.score = g2.score;
  gt('행운은 별가루를 늘린다', g3.stardustGain(), gs);
}

// ───────────────────────────────────────────────────── 16. 이벤트 · 스냅샷 · 유틸
{
  const g = fresh();
  g.startRun();
  const evs = g.drainEvents();
  check('시작 이벤트', evs.some((e) => e.type === 'start'));
  eq('이벤트 드레인 후 비었음', g.drainEvents().length, 0);
  const snap = g.snapshot();
  eq('스냅샷 라운드', snap.round, 1);
  eq('스냅샷 모드', snap.mode, 'run');
  near('스냅샷 HP 비율', snap.hpFrac, 1, 0.001);
  eq('유틸 천 단위', formatNum(12345), '12.3K');
  eq('유틸 백만', formatNum(1234567), '1.23M');
  eq('시간 90초', formatTime(90), '01:30');
  eq('시간 0', formatTime(-3), '00:00');
  eq('라운드 클램프', new Monolith({}).round, 1);
}

// ───────────────────────────────────────────────────── 17. 포기
{
  const g = fresh();
  g.startRun();
  g.addDamage(30, { noCrit: true });
  g.mana = 500;
  g.abandon();
  eq('포기 → 정산', g.mode, 'results');
  gt('포기해도 별가루', g.lastResult.gained, 0);
  gt('남은 마나는 점수로', g.lastResult.bank, 0);
}

// ───────────────────────────────────────────────────── 18. 무기-타겟 상성 (표시용)
{
  const g = fresh();
  g.startRun();
  eq('R1 등급 표시', tierForRound(g.round).tag, 'CRYSTAL');
  g.round = 6; g.spawnTarget(6);
  eq('R6 등급 표시', g.target.tier.tag, 'VAULT');
  gt('금고는 원석보다 크다', g.target.maxHp, targetMaxHp(5));
  eq('렌더러 존재', typeof RENDER.Renderer, 'function');
  check('렌더러 burst', typeof RENDER.Renderer.prototype.burst === 'function');
  check('렌더러 draw', typeof RENDER.Renderer.prototype.draw === 'function');
}

// ───────────────────────────────────────────────────── 19. 파일 상태 (배포 요건)
{
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  check('index 캐시버스터', html.includes('?v=20261202monolith1'));
  check('index 에 main.js', html.includes('src/main.js'));
  check('index 제목', html.includes('MONOLITH CRUSHER'));
  check('HUD 캡슐', html.includes('id="roundNum"') && html.includes('id="timeText"') && html.includes('id="manaText"'));
  const css = readFileSync(join(REPO, 'styles.css'), 'utf8');
  check('css 캐시버스터', css.includes('20261202monolith1'));
  for (const f of ['src/config.js', 'src/game.js', 'src/render.js', 'src/audio.js', 'src/ui.js', 'src/main.js']) {
    check('파일 존재: ' + f, existsSync(join(REPO, f)));
  }
  const gameSrc = readFileSync(join(REPO, 'src/game.js'), 'utf8');
  check('저장 키 사용', readFileSync(join(REPO, 'src/config.js'), 'utf8').includes("'ssmonolith.v1'"));
  check('정산 화면 존재', html.includes('id="results"'));
  check('연구소 화면 존재', html.includes('id="lab"'));
  check('단련 화면 존재', html.includes('id="forge"'));
  check('구버전 잔재 없음', !gameSrc.includes('sssort') && !gameSrc.includes('분류대'));
  const cfgSrc = readFileSync(join(REPO, 'src/config.js'), 'utf8');
  check('구 저장키 잔재 없음', !cfgSrc.includes('sssort.v17'));
}

// ───────────────────────────────────────────────────── 20. 장시간 무결성 (봇 1런)
{
  const g = fresh(undefined, 777);
  g.startRun();
  let t = 0;
  let guard = 0;
  while (g.mode !== 'results' && guard++ < 30000) {
    if (g.mode === 'run') {
      const hpBefore = g.target.hp;
      g.slash(g.cx - 400, g.cy - 60, g.cx + 400, g.cy + 60);
      g.strike(g.cx, g.cy);
      g.update(1 / 30);
      check('HP는 음수로 안 간다', g.target.hp >= 0);
      if (hpBefore < 0) break;
    } else {
      g.update(1 / 30);
    }
    t += 1 / 30;
    g.drainEvents();
    if (g.mode === 'forge') {
      if (!g.pickCard(0)) g.skipForge();
    }
  }
  check('봇 1런 완주', g.mode === 'results');
  gt('라운드 진행', g.round, 3);
  check('점수 유한', Number.isFinite(g.score));
  check('별가루 유한', Number.isFinite(g.save.stardust));
}
pass -= 0; // 위 루프에서 반복 검증된 항목은 pass에 이미 포함됨

// ───────────────────────────────────────────────────── 결과
console.log('');
console.log(`  ${pass} PASS · ${fails.length} FAIL`);
if (fails.length) {
  console.log('');
  for (const f of fails.slice(0, 40)) console.log('  ✗ ' + f);
  if (fails.length > 40) console.log(`  ... 외 ${fails.length - 40}건`);
  process.exit(1);
}
console.log('  MONOLITH CRUSHER QA PASS 100%');
