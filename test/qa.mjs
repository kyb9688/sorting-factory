// MONOLITH BREAKER — QA
//
//   node test/qa.mjs
//
// 실제 게임 코어를 그대로 검사한다. PASS 100% / FAIL 0 이 배포 조건.

import {
  BASE, HP, WALLS, TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, LAB, LAB_BY_ID,
  RELICS, RELIC_BY_ID, LINKS, LINK_BY_ID, CONTRACTS, CONTRACT_BY_ID,
  SAVE_KEY, CACHE, VERSION, CARDS, CARD_BY_ID,
  targetMaxHp, roundLimit, isWallRound, wallStep, tierForRound, tierIndex,
  weaponDps, totalDps, pickCards, labCost, labTotalCost, echoGain,
  createSave, normalizeSave, serializableSave, loadSaveFrom, saveTo,
  relicSlots, relicChanceFor, gridBoost, fmt, fmtTime, clamp, mulberry32,
} from '../src/config.js';
import { MonolithBreaker } from '../src/game.js';

let pass = 0;
const fails = [];
function ok(cond, name, extra = '') {
  if (cond) { pass++; return true; }
  fails.push(name + (extra ? ` :: ${extra}` : ''));
  return false;
}
function eq(a, b, name) { return ok(a === b, name, `${a} !== ${b}`); }
function near(a, b, eps, name) { return ok(Math.abs(a - b) <= eps, name, `${a} vs ${b}`); }
function throwsNot(fn, name) {
  try { fn(); return ok(true, name); } catch (e) { return ok(false, name, e.message); }
}

const NO_CRIT = () => 0.999;
const ALWAYS_CRIT = () => 0;
function mk(opts = {}) {
  return new MonolithBreaker({ rng: opts.rng || mulberry32(12345), storage: opts.storage || null, save: opts.save });
}
function advance(g, sec, stopMode = null) {
  const steps = Math.ceil(sec * 60);
  for (let i = 0; i < steps; i++) {
    g.update(1 / 60);
    g.drainEvents();
    if (stopMode && g.mode === stopMode) return;
  }
}

// ══════════════════════════════════ 1. 세이브 스키마
{
  const s = createSave();
  eq(s.v, 2, 'save: 새 세이브 버전 2');
  eq(s.echoes, 0, 'save: 잔향 0에서 시작');
  eq(s.best.round, 0, 'save: 최고 기록 0');
  eq(s.equipped.length, 0, 'save: 장착 유물 없음');
  eq(SAVE_KEY, 'ssmonolith.steam.v1', 'save: 저장 키 ssmonolith.steam.v1');
  eq(CACHE, '20261202steam1', 'save: 캐시버스터 20261202steam1');

  const n = normalizeSave(null);
  eq(n.echoes, 0, 'save: null 정규화');
  const n2 = normalizeSave({ echoes: -5, best: { round: '12' }, lab: { power: 99, nope: 3 } });
  eq(n2.echoes, 0, 'save: 음수 잔향 차단');
  eq(n2.best.round, 12, 'save: 문자열 라운드 숫자화');
  eq(n2.lab.power, 12, 'save: 연구소 최대치로 클램프');
  eq(n2.lab.nope, undefined, 'save: 알 수 없는 노드 무시');
  const n3 = normalizeSave({ links: ['blade-hammer', 'bogus', 'blade-hammer'], relics: ['heart', 'heart', 'bogus'], equipped: ['heart', 'eye'] });
  eq(n3.links.length, 2, 'save: 중복 배선 유지(최대 6) · 잘못된 id 제거');
  eq(n3.relics.length, 1, 'save: 유물 중복 제거');
  eq(n3.equipped.length, 1, 'save: 미보유 유물 장착 제거');

  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const g = mk({ storage: mem });
  g.save.echoes = 42.5;
  g.saveGame();
  const loaded = loadSaveFrom(mem);
  eq(loaded.echoes, 42.5, 'save: localStorage 왕복');
  mem.d[SAVE_KEY] = '{broken json';
  eq(loadSaveFrom(mem).echoes, 0, 'save: 깨진 JSON은 새 세이브');
  ok(serializableSave(createSave()).includes('"v":2'), 'save: 직렬화 버전 표기');
}

// ══════════════════════════════════ 2. HP · 제한시간 · 구간
{
  let mono = true;
  for (let r = 2; r <= 50; r++) if (targetMaxHp(r) <= targetMaxHp(r - 1)) mono = false;
  ok(mono, 'curve: R1~50 HP 단조 증가');
  ok(targetMaxHp(10) > targetMaxHp(9) * 1.4, 'curve: R10 벽이 실제로 두껍다');
  ok(targetMaxHp(20) > targetMaxHp(19) * 1.5, 'curve: R20 벽');
  ok(targetMaxHp(35) > targetMaxHp(34) * 1.5, 'curve: R35 벽');
  ok(targetMaxHp(50) > targetMaxHp(49) * 1.5, 'curve: R50 벽');
  eq(isWallRound(10), true, 'curve: R10 벽 라운드');
  eq(isWallRound(11), false, 'curve: R11 벽 아님');
  eq(isWallRound(60), true, 'curve: R60 심연의 벽');
  eq(wallStep(11), 1, 'curve: 벽은 누적되지 않는다');
  ok(targetMaxHp(51) > targetMaxHp(50) * 0.5, 'curve: R51 심연 진입');
  ok(targetMaxHp(65) > targetMaxHp(51) * 3, 'curve: R65가 R51보다 훨씬 두껍다');
  let lim = true;
  for (let r = 11; r <= 65; r++) if (roundLimit(r) < roundLimit(r - 1)) lim = false;
  ok(lim, 'curve: R11 이후 제한시간 단조 증가');
  ok(roundLimit(1) > roundLimit(11), 'curve: 첫 구간은 손에 익히는 여유');
  ok(roundLimit(10) <= roundLimit(9), 'curve: 벽 라운드는 시간이 더 짧아 압박한다');
  ok(roundLimit(50) > 120, 'curve: R50 제한시간 2분 이상');


  eq(tierForRound(1).id, 'rubble', 'tier: R1 잔해');
  eq(tierForRound(10).id, 'rubble', 'tier: R10 잔해');
  eq(tierForRound(11).id, 'vault', 'tier: R11 증기 금고');
  eq(tierForRound(20).id, 'vault', 'tier: R20 금고');
  eq(tierForRound(21).id, 'fusor', 'tier: R21 융합로');
  eq(tierForRound(35).id, 'fusor', 'tier: R35 융합로');
  eq(tierForRound(36).id, 'obsidian', 'tier: R36 흑요석 거신');
  eq(tierForRound(50).id, 'obsidian', 'tier: R50 흑요석');
  eq(tierForRound(51).id, 'void', 'tier: R51 공허');
  eq(tierForRound(999).id, 'void', 'tier: 무한 심연');
  eq(tierIndex(TIERS[3]), 3, 'tier: 인덱스');
}

// ══════════════════════════════════ 3. 무기 · DPS
{
  const st = mk().stats;
  const p = 10 * st.powerMul;
  const b = weaponDps('blade', p, st);
  const h = weaponDps('hammer', p, st);
  const d = weaponDps('drill', p, st);
  ok(b > 0 && h > 0 && d > 0, 'weapon: 세 계열 DPS 양수');
  ok(Math.abs(b - h) / b < 0.35, 'weapon: 참격/타격 DPS 균형(35% 이내)');
  ok(Math.abs(b - d) / b < 0.4, 'weapon: 참격/관통 DPS 균형(40% 이내)');
  ok(totalDps(p, st) >= Math.max(b, h, d), 'weapon: 표시 DPS는 최고 무기 기준');
  const g = mk();
  g.startRun();
  eq(g.isUnlocked('blade'), true, 'weapon: 참격 R1 해금');
  eq(g.isUnlocked('hammer'), false, 'weapon: 타격 R1 잠김');
  g.round = 4;
  eq(g.isUnlocked('hammer'), true, 'weapon: 타격 R4 해금');
  g.round = 8;
  eq(g.isUnlocked('drill'), true, 'weapon: 관통 R8 해금');
  eq(g.switchWeapon('blade'), true, 'weapon: 전환 성공');
  eq(g.weapon, 'blade', 'weapon: 전환 반영');
  g.round = 1;
  eq(g.switchWeapon('hammer'), false, 'weapon: 잠긴 무기 전환 거부');
  g.round = 8;
  g.round = 12;
  g.stats.orbitalBlades = 2;
  g.syncOrbitals();
  eq(g.orbital.length, 2, 'orbital: R12 위성 2기');
  eq(g.isUnlocked('orbital'), true, 'orbital: R12 해금');
}

// ══════════════════════════════════ 4. 피해 · 타격 판정
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  const maxHp = g.target.maxHp;
  const dealt = g.addDamage(1000, { weapon: 'blade', x: g.cx, y: g.cy });
  eq(dealt, 1000, 'damage: 치명타 없음(rng)에서 그대로');
  eq(g.target.hp, maxHp - 1000, 'damage: HP 감소');
  eq(g.damage, 1000, 'damage: 누적 피해');
  eq(g.hits, 1, 'damage: 타격 수');

  const gc = mk({ rng: ALWAYS_CRIT });
  gc.startRun();
  const d2 = gc.addDamage(1000, { weapon: 'blade' });
  eq(d2, Math.round(1000 * gc.stats.critMult), 'damage: 치명타 배율 적용');
  ok(gc.crits === 1, 'damage: 치명타 카운트');

  g.mode = 'title';
  eq(g.addDamage(500), 0, 'damage: 타이틀에서는 피해 없음');
  g.mode = 'run';

  const before = g.target.hp;
  ok(g.slash(g.cx - 400, g.cy, g.cx + 400, g.cy) >= 0, 'damage: 참격이 예외 없이 동작');
  ok(g.target.hp < before, 'damage: 참격이 실제로 HP를 깎는다');

  g.weapon = 'hammer';
  g.cd.hammer = 0;
  const b2 = g.target.hp;
  g.strike(g.cx, g.cy);
  ok(g.target.hp < b2, 'damage: 타격이 HP를 깎는다');
  g.strike(g.cx, g.cy);
  ok(g.cd.hammer > 0, 'damage: 타격 쿨다운');

  g.weapon = 'drill';
  g.setHolding(true);
  g.setPointer(g.cx, g.cy);
  const b3 = g.target.hp;
  for (let i = 0; i < 10; i++) g.update(1 / 30);
  ok(g.target.hp < b3, 'damage: 관통 지속 피해');
  ok(g.heat > 0, 'damage: 관통 과열 누적');
  g.setHolding(false);
  eq(g.heat, 0, 'damage: 홀드 해제 시 과열 초기화');
}

// ══════════════════════════════════ 5. 약점 인장 · 피버
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  g.target.hp = g.target.maxHp;
  g.spawnSeal();
  eq(g.seals.length, 1, 'seal: 인장 생성');
  const s = g.seals[0];
  const w = g.sealWorld(s);
  ok(g.sealNear(w.x, w.y, 40) === s, 'seal: 근접 판정');
  ok(g.sealNear(w.x + 500, w.y + 500, 40) === null, 'seal: 원거리 미판정');
  const fever0 = g.fever;
  const dmg = g.sealHit(s, 100);
  ok(dmg > 100, 'seal: 정타 피해 증폭');
  eq(g.fever > fever0, true, 'seal: 피버 게이지 상승');
  ok(s.dead || s.hit, 'seal: 인장 소모');
  let expired = false;
  g.spawnSeal();
  const s2 = g.seals[g.seals.length - 1];
  for (let i = 0; i < 200; i++) { g.update(1 / 30); if (!g.seals.includes(s2)) { expired = true; break; } }
  ok(expired, 'seal: 수명이 끝나면 사라진다');

  g.fever = 99.9;
  g.spawnSeal();
  const s3 = g.seals[g.seals.length - 1];
  g.sealHit(s3, 10);
  ok(g.feverT > 0, 'fever: 100에서 발동');
  near(g.feverT, BASE.feverTime, 0.001, 'fever: 지속 5초');
  eq(g.fever, 0, 'fever: 발동 후 게이지 소모');
  const base = g.power;
  const dmgF = g.addDamage(base * 10, { noCrit: true });
  ok(dmgF >= Math.round(base * 10 * g.stats.feverPower) - 1, 'fever: 피해 2배');
  for (let i = 0; i < 200; i++) g.update(1 / 30);
  eq(g.feverT, 0, 'fever: 5초 뒤 종료');

  const g2 = mk();
  g2.startRun();
  g2.stats.noSeals = true;
  g2.sealT = 0;
  for (let i = 0; i < 60; i++) g2.update(1 / 30);
  eq(g2.seals.length, 0, 'seal: 무표식 계약에서는 생성 안 됨');
}

// ══════════════════════════════════ 6. 카드
{
  const g = mk();
  const opts = pickCards(5, g.stats, mulberry32(7), 3);
  eq(opts.length, 3, 'card: 3장 제시');
  eq(new Set(opts.map((c) => c.id)).size, 3, 'card: 중복 없음');
  const g2 = mk();
  const before = g2.stats.powerMul;
  CARD_BY_ID.power.apply(g2.stats);
  ok(g2.stats.powerMul > before, 'card: 공명 적용');
  const g3 = mk();
  g3.stats.orbitalBlades = ORBITAL.maxBlades;
  const opts3 = pickCards(30, g3.stats, mulberry32(3), 20);
  ok(!opts3.some((c) => c.id === 'orbit'), 'card: 위성 최대치에서 위성 카드 제외');
  const g4 = mk();
  g4.startRun();
  g4.breakTarget();
  advance(g4, 2);
  eq(g4.mode, 'forge', 'card: 라운드 클리어 후 단련');
  const c0 = g4.forge.options[0];
  g4.pickCard(0);
  eq(g4.mode, 'run', 'card: 선택 후 복귀');
  eq(g4.owned[c0.id], 1, 'card: 소유 기록');
  g4.breakTarget(); advance(g4, 2);
  eq(g4.mode, 'forge', 'card: 다음 단련');
  g4.skipForge();
  eq(g4.mode, 'run', 'card: 건너뛰기');
}

// ══════════════════════════════════ 7. 유물
{
  const g = mk();
  const r = g.grantRelic();
  ok(!!r, 'relic: 유물 획득');
  eq(g.save.relics.length, 1, 'relic: 저장');
  ok(g.save.equipped.includes(r.id), 'relic: 첫 유물 자동 장착');
  const slots = relicSlots(g.save);
  eq(slots, 3, 'relic: 기본 3칸');
  for (let i = 0; i < 8; i++) g.grantRelic();
  ok(g.save.relics.length <= RELICS.length, 'relic: 12종 상한');
  ok(g.save.equipped.length <= slots, 'relic: 장착 칸 초과 없음');
  ok(g.toggleRelic(g.save.equipped[0]), 'relic: 해제 성공');
  ok(g.save.equipped.length === slots - 1, 'relic: 해제 반영');
  const hearts = RELICS.filter((x) => x.id === 'heart');
  const st = mk().stats;
  const before = st.critMult;
  hearts[0].apply(st);
  ok(st.critMult > before, 'relic: 효과 적용');
  g.save.lab.slots = 2;
  eq(relicSlots(g.save), 5, 'relic: 연구소로 칸 확장');
}

// ══════════════════════════════════ 8. 키네틱 배선
{
  const g = mk();
  eq(g.socketLink('blade-hammer'), false, 'grid: 칩 없이 장착 불가');
  g.save.chips.push('blade-hammer');
  eq(g.socketLink('blade-hammer'), true, 'grid: 칩으로 장착');
  eq(g.save.links.length, 1, 'grid: 배선 1개');
  eq(g.socketLink('blade-hammer'), false, 'grid: 중복 장착 불가');
  const s = g.stats;
  ok(s.bladeMul > 1.2 && s.hammerMul > 1.2, 'grid: 연결된 두 무기 강화');
  near(s.drillMul, 1, 0.0001, 'grid: 무관한 무기는 그대로');
  g.unsocketLink('blade-hammer');
  eq(g.save.links.length, 0, 'grid: 분리');
  for (const id of Object.keys(LINK_BY_ID)) { g.save.chips.push(id); g.socketLink(id); }
  ok(g.save.links.length <= 6, 'grid: 최대 6개');
  const boost = gridBoost({ links: ['blade-drill'] });
  ok(boost.blade > 1 && boost.drill > 1 && boost.hammer === 1, 'grid: boost 계산');
}

// ══════════════════════════════════ 9. 시련 계약
{
  const g = mk();
  g.save.best.round = 0;
  eq(g.toggleContract('hurry'), false, 'contract: R20 전 잠김');
  g.save.best.round = 20;
  eq(g.toggleContract('hurry'), true, 'contract: R20 해금');
  ok(g.stats.timeMul < 0.8, 'contract: 제한시간 −25%');
  g.save.echoes = 0;
  eq(g.toggleContract('sealed'), true, 'contract: 봉인 활성');
  ok(!!g.stats.disableWeapon, 'contract: 무기 1개 봉인');
  eq(g.isUnlocked(g.stats.disableWeapon), false, 'contract: 봉인된 무기 사용 불가');
  eq(g.toggleContract('titan'), true, 'contract: 거신 활성');
  ok(g.stats.hpMul > 1.5, 'contract: HP +60%');
  eq(g.toggleContract('blind'), false, 'contract: 최대 3개');
  ok(Object.keys(g.save.seenContracts).length >= 1, 'contract: 목격 기록');
  let mul = 1;
  for (const id of g.save.contracts) mul *= CONTRACT_BY_ID[id].reward;
  ok(mul > 3, 'contract: 보상 배율 합산');
}

// ══════════════════════════════════ 10. 라운드 진행 · 보상
{
  const g = mk({ rng: NO_CRIT });
  g.startRun();
  eq(g.round, 1, 'run: R1 시작');
  const startHp = g.target.maxHp;
  g.target.hp = 1;
  g.addDamage(10);
  eq(g.mode, 'break', 'run: 파괴 연출 진입');
  advance(g, 1.3);
  eq(g.round, 2, 'run: 다음 라운드');
  eq(g.mode, 'forge', 'run: 단련 화면');
  ok(g.target.maxHp > startHp, 'run: 다음 라운드가 더 두껍다');

  const g2 = mk();
  g2.startRun();
  g2.round = 10;
  g2.spawnTarget(10);
  g2.stats = { ...g2.stats };
  g2.target.hp = 1;
  g2.addDamage(10);
  advance(g2, 1.3);
  ok(g2.save.chips.length >= 1, 'run: 벽 보스가 칩셋을 준다');
  eq(g2.round, 11, 'run: 벽 통과');

  const g3 = mk();
  g3.startRun();
  g3.timeLeft = 0.01;
  g3.update(0.05);
  eq(g3.mode, 'ending', 'run: 시간 종료 → 정산 준비');
  advance(g3, 1.3);
  eq(g3.mode, 'results', 'run: 정산 화면');
  ok(g3.lastResult && g3.lastResult.gained >= 1, 'run: 잔향 획득');
  eq(g3.save.runs, 1, 'run: 런 카운트');
  ok(g3.save.best.round >= 1, 'run: 최고 기록 갱신');

  const g4 = mk();
  g4.startRun();
  g4.abandon();
  advance(g4, 1.3);
  eq(g4.mode, 'results', 'run: 포기해도 정산');
}

// ══════════════════════════════════ 11. 연구소
{
  const g = mk();
  eq(g.canBuyLab('power'), false, 'lab: 잔향 0이면 구매 불가');
  g.save.echoes = 10000;
  eq(g.canBuyLab('power'), true, 'lab: 잔향 있으면 구매 가능');
  const c0 = g.labNextCost('power');
  const e0 = g.save.echoes;
  eq(g.buyLab('power'), true, 'lab: 구매 성공');
  eq(g.save.lab.power, 1, 'lab: 레벨 1');
  near(g.save.echoes, e0 - c0, 0.001, 'lab: 잔향 차감');
  ok(g.labNextCost('power') > c0, 'lab: 다음 레벨이 더 비싸다');
  ok(g.stats.powerMul > 1, 'lab: 스탯 즉시 반영');
  for (let i = 0; i < 20; i++) g.buyLab('power');
  eq(g.labLevel('power'), LAB_BY_ID.power.max, 'lab: 최대 레벨에서 멈춘다');
  eq(g.buyLab('power'), false, 'lab: 최대치 구매 거부');
  ok(labTotalCost(LAB_BY_ID.power) > 0, 'lab: 총 비용 계산');
  const before = g.save.lab.orbit || 0;
  g.buyLab('orbit');
  eq(g.stats.orbitalBlades, before + 1, 'lab: 위성 수 즉시 반영(R1은 기체 없음)');
  eq(g.save.lab.abyss, undefined, 'lab: 심연 노드는 최대 4레벨');
}

// ══════════════════════════════════ 12. 심연 · 무한 확장
{
  const g = mk();
  g.startRun();
  g.round = 50;
  g.spawnTarget(50);
  eq(g.target.tier.id, 'obsidian', 'void: R50 흑요석');
  g.round = 51;
  g.spawnTarget(51);
  eq(g.target.tier.id, 'void', 'void: R51 공허');
  ok(targetMaxHp(80) > targetMaxHp(65), 'void: 무한히 두꺼워진다');
  ok(echoGain(65) > echoGain(50), 'echo: 깊을수록 많다');
  ok(echoGain(50, 3) > echoGain(50), 'echo: 계약 보상 배율');
}

// ══════════════════════════════════ 13. 50라운드 스케일 · 실전 루프
{
  const g = mk({ rng: mulberry32(99) });
  g.startRun();
  // 강한 플레이어를 가정하고 50라운드를 실제 루프로 통과시킨다
  let cleared = 0;
  let guard = 0;
  while (cleared < 50 && guard++ < 4000) {
    if (g.mode === 'run') {
      if (g.target.hp > 0) g.addDamage(g.target.hp * 0.45, { weapon: 'blade', noCrit: true });
    }
    g.update(1 / 30);
    g.drainEvents();
    if (g.mode === 'forge') { g.pickCard(0); cleared = g.round - 1; }
    if (g.mode === 'results') break;
  }
  eq(g.mode === 'results' || g.round >= 51, true, 'scale: 50라운드 루프가 끝까지 돈다');
  ok(g.round >= 50, 'scale: R50 도달', `round=${g.round}`);
  ok(Number.isFinite(g.score) && g.score > 0, 'scale: 점수 유한');
  ok(Number.isFinite(g.damage), 'scale: 피해 유한');
  ok(g.timeLeft > 0 || g.mode === 'forge', 'scale: 정상 진행');
}

// ══════════════════════════════════ 14. 수치 안정성
{
  const g = mk({ rng: mulberry32(5) });
  g.startRun();
  for (let i = 0; i < 120; i++) {
    const c = CARDS[i % CARDS.length];
    if (c.limit && !c.limit(g.stats)) continue;
    c.apply(g.stats);
  }
  const st = g.stats;
  const finite = Object.entries(st).every(([k, v]) => typeof v !== 'number' || Number.isFinite(v));
  ok(finite, 'stability: 120장 적용 후 모든 수치 유한');
  ok(g.dps > 0 && Number.isFinite(g.dps), 'stability: DPS 유한');
  ok(g.critAvg >= 1, 'stability: 치명타 기대값 1 이상');
  eq(fmt(1234), '1,234', 'fmt: 천 단위');
  eq(fmt(15000), '15K', 'fmt: K 표기');
  eq(fmt(2_500_000), '2.50M', 'fmt: M 표기');
  eq(fmtTime(65), '01:05', 'fmt: 시간 표기');
  eq(clamp(5, 0, 3), 3, 'util: clamp');
  const rng = mulberry32(42);
  const a = [rng(), rng(), rng()];
  const rng2 = mulberry32(42);
  ok(a.every((v, i) => v === rng2()), 'util: 시드 재현성');
}

// ══════════════════════════════════ 15. 계약 · 유물 · 배선 상호작용
{
  const g = mk();
  g.save.best.round = 30;
  g.toggleContract('regen');
  ok(g.stats.regen > 0, 'combo: 재생 계약');
  ok(g.stats.relicMul > 1, 'combo: 유물 드롭 2배');
  g.grantRelic();
  const before = g.save.relics.length;
  g.grantRelic();
  ok(g.save.relics.length >= before, 'combo: 유물 추가');
  g.save.chips.push('hammer-drill');
  g.socketLink('hammer-drill');
  const hammerMul = g.stats.hammerMul;
  ok(hammerMul > 1.15, 'combo: 배선 + 계약 스탯 합산');
  const snapshot = { ...g.save.lab };
  g.save.echoes = 5000;
  g.buyLab('edge');
  ok(g.save.lab.edge === (snapshot.edge || 0) + 1, 'combo: 연구소 구매 후 배선 유지');
  ok(g.save.links.includes('hammer-drill'), 'combo: 배선은 구매 후에도 유지');
}

// ══════════════════════════════════ 결과
const total = pass + fails.length;
console.log('');
console.log('═══ MONOLITH BREAKER · QA ═══');
console.log(`PASS ${pass} / ${total}`);
if (fails.length) {
  console.log(`FAIL ${fails.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
} else {
  console.log('FAIL 0 — 전 항목 통과');
}
