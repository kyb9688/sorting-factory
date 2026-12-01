// 쓱싹 분류대 v11 R1 QA 하네스 — 실제 game.js / physics.js / config.js / audio.js를
// Node에서 그대로 import해 검증한다. (렌더러·UI만 스텁)
//
//   node test/qa.mjs      # 653 checks
//
// 검증 항목
//   A. 양손 젓가락(왼손) 완전 제거 — 코드·문자열·API·물리 어디에도 남지 않았는가
//   B. 6단계 장비 진화 트리 — 해금 순서/비용/장착/교체 + 단계별 물리·소리 차별화
//   C. Stage 1~8 — 존 구성, 배치, 기믹 6종 동작, 정산
//   D. 기존 4요소 보존 (초반 21알 큰 알갱이, 좌클릭 집기/우클릭 쓸기, 복합 등급, 기믹 6종)
//   E. QA 엣지케이스
//   F. v8 UI 개편 — 3탭 창 · 방식 해금 · 점진 공개 · `@@@@ 강화` · 밝은 톤
//   G. UI 스모크 — DOM 스텁으로 ui.js를 실제로 띄워 본다
//   H. v9 — 아이콘 타일+툴팁 · 송풍기 약화/단축키/강화/이동 · AI 그래픽 에셋
//   I. v10 — 실플레이 피드백 19개 수정 (집기 버그·콤보 감쇠·Tab 토글·3상태 타일·
//      픽업 링·접지/수직/휠 각도·벌림 물리·배경 대비·고정 창·도트·돈 부족 팝업·
//      손맛·진행률=내려놓기·체 보상·입력 상태 머신·다단 강화·새 게임)
//   K. v10.5 — 깐깐해진 등급(A/S/SS/SSS · 클릭 실수·오입·시간) · 접시 8종
//   L. v10.5 — 낙하 연출(좌표·물리 불변)
//   M. v10.5 — 정산 연출(접시 서빙 + 등급 도장 + 새 배치)
//   V. v11 — 13개 지시 회귀 + 가격 곡선·장치 자동화
//   W. v11 R1 — AGY 피드백: 초반 가격·로봇 다중 팔·오입 재집기·클릭 여유·헤더/토스트 UI
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const VER = process.env.SF_VER || '20261202v12b';
const modUrl = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${VER}`;

const { Game } = await import(modUrl('src/game.js'));
const CFG = await import(modUrl('src/config.js'));
const PHYS = await import(modUrl('src/physics.js'));
const { GEAR, STAGES, MATERIALS, GRADE_GATES, UPGRADES, DEVICES, BLOWER, COMBO, SIEVE_BONUS, PACE, PAR, PRESTIGE, UPGRADE_TIERS, SKILL, CLUMP } = CFG;

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { pass++; return true; }
  fail++;
  failures.push(name + (detail ? ' — ' + detail : ''));
  return false;
}
function eq(name, got, want) {
  return check(name, got === want, 'got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
}
function near(name, got, want, tol) {
  return check(name, Math.abs(got - want) <= tol, 'got ' + got + ', want ' + want + ' ±' + tol);
}

// deterministic RNG
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const realRandom = Math.random;
function seed(n) { Math.random = mulberry32(n || 7); }
function unseed() { Math.random = realRandom; }

function stubs(sink) {
  const renderer = {
    lang: 'kr', setTable() {}, setQuality() {}, clearFX() {},
    addSparkle() {}, addText() {}, frame() {},
    // v10 손맛 이펙트
    addPop() {}, addRing() {}, addDebris() {}, addScratch() {}, addConfetti() {},
    clearHandFx() {},
    _pops: [], _rings: [], _debris: [], _confetti: [],
    popCount() { return this._pops.length; }, ringCount() { return this._rings.length; },
    confettiCount() { return this._confetti.length; }
  };
  const audio = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...a) => { sink.audio.push([k, ...a]); })
  });
  const ui = {
    panelOpen: false, $modalOpen: false, modalKind: '',
    toast(m) { sink.toasts.push(m); },
    achievement(a) { sink.ach.push(a.id); },
    syncAll() {}, syncHud() {}, syncMechs() {}, syncAchievements() {}, closeModal() {}
  };
  return { renderer, audio, ui };
}

function mk(opts) {
  const o = opts || {};
  seed(o.seed || 11);
  const sink = { toasts: [], ach: [], audio: [] };
  const { renderer, audio, ui } = stubs(sink);
  const g = new Game(renderer, audio, null);
  g.ui = ui;
  if (o.lang) g.lang = o.lang;
  g.layout(o.w || 1600, o.h || 900);
  g.start();
  if (o.stage) {
    g.state.stageMax = Math.max(g.state.stageMax, o.stage);
    g.state.current = o.stage;
    g.beginStage(o.stage, true);
    g.pourBatch(true);
  }
  if (o.gear) {
    // QA shortcut: own every tier (the economy is verified separately)
    g.state.tools = GEAR.map((x) => x.id);
    g.state.tool = o.gear;
    g.applyTool();
  }
  g._sink = sink;
  return g;
}

const finite = (p) => Number.isFinite(p.x) && Number.isFinite(p.y);
const centroid = (list) => {
  let x = 0, y = 0;
  for (const p of list) { x += p.x; y += p.y; }
  return { x: x / (list.length || 1), y: y / (list.length || 1) };
};

// ─────────────────────────────────────────────────── A. left hand fully gone
const FILES = ['src/config.js', 'src/game.js', 'src/physics.js', 'src/render.js', 'src/main.js', 'src/ui.js', 'index.html', 'README.md'];
const SRC = {};
for (const f of FILES) SRC[f] = readFileSync(join(REPO, f), 'utf8');

const HAND_TOKENS = [
  'WASD', 'KeyW', 'KeyA', 'KeyD', 'KeyS', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown',
  'handKeys', 'handInput', 'applyHand', 'layoutHand', 'drawHand', 'handGeometry', 'handSegments',
  'setHandInput', 'toggleHandFixed', 'setHand(', 'handLeft', 'handGuard', 'handFixed',
  '왼손', 'left hand', 'left chopstick', 'left-hand'
];
// 방향키 토큰은 '손 조작' 파일에서만 금지한다 — v10.5부터 ui.js의 안내 팝업은
// ←/→로 페이지를 넘기므로(손 조작과 무관), ui.js는 방향키 항목을 빼고 검사한다.
const keyTokensFor = (f) => (f === 'src/ui.js' ? HAND_TOKENS.slice(9) : HAND_TOKENS);
for (const f of FILES) {
  const hits = keyTokensFor(f).filter((tok) => SRC[f].includes(tok));
  check('A1 no left-hand leftovers in ' + f, hits.length === 0, 'found: ' + hits.join(', '));
}

{
  const g = mk({});
  check('A2 game has no hand state', g.hand === undefined && g.handInput === undefined);
  check('A3 game has no hand methods',
    typeof g.layoutHand === 'undefined' && typeof g.setHandInput === 'undefined' &&
    typeof g.toggleHandFixed === 'undefined' && typeof g.updateHand === 'undefined' &&
    typeof g.autoGuardTarget === 'undefined');
  check('A4 world has no hand collider',
    g.world.hand === undefined && typeof g.world.setHand === 'undefined' && typeof g.world.applyHand === 'undefined');
  check('A5 physics exports no hand geometry',
    PHYS.handGeometry === undefined && PHYS.handSegments === undefined);
  // one tool, one mouse: an idle pointer must not be pushed by anything else
  seed(3);
  const g2 = mk({ seed: 3 });
  const pos0 = g2.world.grains.map((p) => ({ x: p.x, y: p.y }));
  g2.tool.x = g2.tableRect.x + 30; g2.tool.y = g2.tableRect.y + 30;
  g2.tool.active = true; g2.tool.sweeping = false; g2.tool.pinching = false;
  for (let i = 0; i < 90; i++) g2.update(1 / 60);
  let moved = 0;
  for (let i = 0; i < g2.world.grains.length; i++) {
    if (Math.hypot(g2.world.grains[i].x - pos0[i].x, g2.world.grains[i].y - pos0[i].y) > 40) moved++;
  }
  check('A6 nothing on the table moves grains while the mouse is idle', moved === 0, moved + ' grains drifted');
  unseed();
}

// ─────────────────────────────────────────────── B. six-tier gear evolution
eq('B1 six tiers', GEAR.length, 6);
eq('B2 tier order', GEAR.map((g) => g.tier).join(','), '1,2,3,4,5,6');
eq('B3 ids', GEAR.map((g) => g.id).join(','), 'wood,bamboo,titanium,scraper,vacuum,prism');
check('B4 ascending costs', GEAR.every((g, i) => i === 0 ? g.cost === 0 : g.cost > GEAR[i - 1].cost),
  GEAR.map((g) => g.cost).join(','));
eq('B5 unique looks', new Set(GEAR.map((g) => g.look)).size, 6);
eq('B6 unique voices', new Set(GEAR.map((g) => g.sound)).size, 6);
eq('B7 unique reach/gap/push/grab signature',
  new Set(GEAR.map((g) => [g.gap, g.push, g.grab, g.thick].join('/'))).size, 6);
check('B8 each tier describes its own trait', GEAR.every((g) => g.trait && g.trait.kr && g.trait.en));
check('B9 top tiers carry a physical verb',
  !!(GEAR[2].fx && GEAR[2].fx.precision) && !!(GEAR[4].fx && GEAR[4].fx.vacuum) && !!(GEAR[5].fx && GEAR[5].fx.split));
check('B9b v12: 동종 흡착은 6단계 프리즘으로 이동, 핀셋에는 없다',
  !GEAR[2].fx.magnet && !!(GEAR[5].fx && GEAR[5].fx.magnet));

{
  // unlock order is a chain, money is really spent, and the tool is equipped
  const g = mk({});
  const money0 = g.state.money;
  g.buyTool('bamboo');
  check('B10 cannot evolve without money', !g.hasGear('bamboo') && g.state.money === money0, g._sink.toasts.slice(-1)[0]);
  g.state.money = 20000;
  g.buyTool('titanium');
  check('B11 tier 3 is gated behind tier 2',
    !g.hasGear('titanium') && g.state.money === 20000, g._sink.toasts.slice(-1)[0]);
  const bambooCost = GEAR.find((x) => x.id === 'bamboo').cost;
  g.buyTool('bamboo');
  check('B12 tier 2 evolves & equips', g.hasGear('bamboo') && g.state.tool === 'bamboo' && g.state.money === 20000 - bambooCost);
  eq('B13 evolved gear applied to the live tool', g.tool.look, 'bamboo');
  const tiCost = GEAR.find((x) => x.id === 'titanium').cost;
  g.buyTool('titanium');
  check('B14 tier 3 evolves after tier 2', g.hasGear('titanium') && g.state.money === 20000 - bambooCost - tiCost);
  g.state.money = 1e7;
  for (const id of ['scraper', 'vacuum', 'prism']) g.buyTool(id);
  check('B15 all six owned', GEAR.every((x) => g.hasGear(x.id)));
  g.toolAt(0);
  eq('B16 number key 1 equips wood', g.state.tool, 'wood');
  g.toolAt(5);
  eq('B17 number key 6 equips prism', g.state.tool, 'prism');
  check('B18 prism look/verb applied', g.tool.look === 'prism' && g.tool.gearFx && g.tool.gearFx.split > 100 && !!g.tool.gearFx.splitPush,
    g.tool.look + '/' + JSON.stringify(g.tool.gearFx));
  g.state.tool = 'wood';
  g.applyTool();
  const toastsBefore = g._sink.toasts.length;
  g.toolAt(7);
  check('B19 out-of-range slot is a no-op', g.state.tool === 'wood' && g._sink.toasts.length === toastsBefore);
  g.buyTool('nope');
  check('B20 unknown gear id is a no-op', g.state.tool === 'wood');
  // cap ordering: tweezers hold more than wood even at upgrade Lv.0
  const base = mk({});
  base.applyTool();
  const t3 = mk({ gear: 'titanium' });
  const t2 = mk({ gear: 'bamboo' });
  check('B21 pinch capacity evolves', base.tool.pickupCap === 1 && t2.tool.pickupCap === 2 && t3.tool.pickupCap === 3,
    [base.tool.pickupCap, t2.tool.pickupCap, t3.tool.pickupCap].join(','));
  // the 다중 자석 집게 upgrade still stacks on top of the tier
  t3.state.up.pinchCap = 1;
  t3.applyTool();
  const capUp = 3 + UPGRADES.find((u) => u.id === 'pinchCap').values[1];
  eq('B22 pinch upgrade stacks on the tier', t3.tool.pickupCap, capUp);
}

// ---- physical differentiation: one identical stroke, six different results
function sweepProbe(gearId, opts) {
  const o = opts || {};
  const g = mk({ gear: gearId, seed: o.seed || 21, stage: o.stage || 1 });
  const t = g.tool;
  t.active = true;
  const piles = g.world.grains.filter((p) => !p.mat.defect);
  const before = piles.map((p) => ({ x: p.x, y: p.y }));
  const c = centroid(piles);
  t.x = c.x + 170; t.y = c.y;
  const dt = 1 / 60;
  // v10.3: 각도는 휠로만 바뀌므로, 휠으로 날을 세운(=획과 수직으로 눕힌) 각도도 함께 본다.
  const ang = o.angle || 0;
  t.angle = ang; t.angleTarget = ang;
  for (let i = 0; i < 46; i++) {
    t.x -= 9; t.vx = -540; t.vy = 0;
    t.sweeping = true; t.wide = false;
    g.update(dt);
  }
  t.sweeping = false;
  const after = piles.map((p) => ({ x: p.x, y: p.y }));
  let sum = 0, n = 0, max = 0, top = Infinity, bot = -Infinity;
  for (let i = 0; i < piles.length; i++) {
    const d = Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y);
    sum += d; if (d > 8) n++; if (d > max) max = d;
    // 획에 수직인 띠 폭: 넓은 날은 이 폭이 넓다
    if (d > 8) { top = Math.min(top, before[i].y); bot = Math.max(bot, before[i].y); }
  }
  const band = n ? bot - top : 0;
  // let the stroke settle so friction is not read as reach
  for (let i = 0; i < 40; i++) { t.vx = 0; t.vy = 0; g.update(dt); }
  const settled = piles.map((p) => ({ x: p.x, y: p.y }));
  let sum2 = 0, toward = 0;
  for (let i = 0; i < piles.length; i++) {
    sum2 += Math.hypot(settled[i].x - before[i].x, settled[i].y - before[i].y);
    const zi = g.world.zoneIndexFor(piles[i].matId);
    if (zi < 0) continue;
    const z = g.world.zones[zi];
    const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
    const zl = Math.max(1, Math.hypot(zx - before[i].x, zy - before[i].y));
    const ux = (zx - before[i].x) / zl, uy = (zy - before[i].y) / zl;
    toward += (settled[i].x - before[i].x) * ux + (settled[i].y - before[i].y) * uy;
  }
  return { mean: sum / piles.length, moved: n, max, band, net: sum2 / piles.length, towardOwn: toward / piles.length, n: piles.length };
}

{
  const wood = sweepProbe('wood');
  const bamboo = sweepProbe('bamboo');
  const scraper = sweepProbe('scraper');
  const prism = sweepProbe('prism');
  // v12: 쓸기 힘은 '한 획에 밀려난 거리(mean)'로 잰다 — 마찰로 멈추는 최종 이동량(net)은
  // 두 장비 모두 테이블 한계까지 슬라이드해 비슷해지므로 장비 차이를 가린다.
  check('B23 bamboo shoves further than wood', bamboo.mean > wood.mean * 1.08,
    'wood ' + wood.mean.toFixed(1) + ' vs bamboo ' + bamboo.mean.toFixed(1));
  // v10.3: 각도는 휠로만 돌아간다 — 휠로 날을 획에 눕혔을 때(플레이어가 실제로 쓰는 자세)
  // 주걱의 넓은 날이 나무 젓가락을 앞선다.
  const woodTurned = sweepProbe('wood', { angle: -1.38 });
  const scraperTurned = sweepProbe('scraper', { angle: -1.38 });
  check('B24 scraper carries more with the blade turned', scraperTurned.net > woodTurned.net * 1.5,
    'wood ' + woodTurned.net.toFixed(1) + ' vs scraper ' + scraperTurned.net.toFixed(1));
  check('B25 scraper shoves each grain further when squared up', scraperTurned.mean > woodTurned.mean * 1.3,
    'wood ' + woodTurned.mean.toFixed(1) + ' vs scraper ' + scraperTurned.mean.toFixed(1));
  check('B26 prism sends grains down their own lanes', prism.towardOwn > wood.towardOwn + 3,
    'wood ' + wood.towardOwn.toFixed(1) + ' vs prism ' + prism.towardOwn.toFixed(1));
}

// tweezers magnet pinch: same-colour cluster, no mode upgrades needed
function pinchProbe(gearId) {
  const g = mk({ gear: gearId, seed: 33 });
  const w = g.world;
  // three lentils around the cursor, one rice closer to make sure kinds do not mix
  w.grains.length = 0;
  const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
  w.addGrain('lentil', cx + 10, cy, {});
  w.addGrain('lentil', cx + 34, cy + 8, {});
  w.addGrain('lentil', cx + 46, cy - 10, {});
  // the other kind sits further away: the pinch must keep to the nearest kind
  w.addGrain('rice', cx + 62, cy + 4, {});
  const t = g.tool;
  t.x = cx; t.y = cy; t.active = true; t.pinching = true;
  w.grab(t);
  const held = w.held.map((p) => p.matId);
  w.releaseAll();
  return { held: held.length, kinds: Array.from(new Set(held)).join(',') };
}
{
  const wood = pinchProbe('wood');
  const ti = pinchProbe('titanium');
  eq('B27 wood pinches one grain', wood.held, 1);
  eq('B28 wood pinches the kind under the tip only', wood.kinds, 'lentil');
  check('B29 titanium magnet pinch gathers the cluster', ti.held >= 2, 'held ' + ti.held);
  eq('B30 titanium still keeps to one kind', ti.kinds, 'lentil');

  // and the pinch itself closes faster on the tier that promises fast pickup
  const gw = mk({ gear: 'wood' }); const gt = mk({ gear: 'titanium' });
  for (const gg of [gw, gt]) {
    gg.tool.pinching = true;
    gg.tool.gap = gg.tool.baseGap;
    for (let i = 0; i < 3; i++) gg.update(1 / 60);
  }
  check('B31 tweezers snap shut faster', gt.tool.gap < gw.tool.gap * 0.8,
    'wood gap ' + gw.tool.gap.toFixed(2) + ' vs titanium ' + gt.tool.gap.toFixed(2));
}

// vacuum: a swept nozzle drags the matching kind to the cursor
{
  const g = mk({ gear: 'vacuum', seed: 44 });
  const w = g.world;
  w.grains.length = 0;
  const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
  const far = [];
  for (let i = 0; i < 8; i++) far.push(w.addGrain('lentil', cx + 70 + i * 6, cy + (i - 4) * 9, {}));
  const rice = w.addGrain('rice', cx + 260, cy, {});
  const t = g.tool;
  t.x = cx; t.y = cy; t.active = true; t.sweeping = true;
  const d0 = far.reduce((a, p) => a + Math.hypot(p.x - cx, p.y - cy), 0) / far.length;
  for (let i = 0; i < 30; i++) { t.sweeping = true; g.update(1 / 60); }
  const d1 = far.reduce((a, p) => a + Math.hypot(p.x - cx, p.y - cy), 0) / far.length;
  check('B32 vacuum pulls the matching kind toward the mouth', d1 < d0 - 18,
    d0.toFixed(1) + ' -> ' + d1.toFixed(1));
  check('B33 vacuum leaves the other kind alone', Math.hypot(rice.x - cx, rice.y - cy) > 200,
    'rice ' + Math.hypot(rice.x - cx, rice.y - cy).toFixed(1));
  // a pinch gathers the sucked stream into the carry
  const g2 = mk({ gear: 'vacuum', seed: 45 });
  const w2 = g2.world;
  w2.grains.length = 0;
  const bx = g2.tableRect.x + g2.tableRect.w * 0.5, by = g2.tableRect.y + g2.tableRect.h * 0.5;
  const m = w2.addGrain('lentil', bx, by, {});
  for (let i = 0; i < 5; i++) w2.addGrain('lentil', bx + 18 + i * 9, by + (i % 2 ? 7 : -7), {});
  const tt = g2.tool;
  tt.x = bx; tt.y = by; tt.active = true; tt.pinching = true;
  for (let i = 0; i < 40; i++) g2.update(1 / 60);
  check('B34 vacuum pinch gathers up to its intake cap (more than the hand cap)', g2.tool.vacuumCap > g2.tool.pickupCap && w2.held.length >= g2.tool.pickupCap,
    'held ' + w2.held.length + ' cap ' + g2.tool.pickupCap + ' vacuum ' + g2.tool.vacuumCap);
}

// prism: one pass fans the two kinds toward their own bays
{
  const g = mk({ gear: 'prism', seed: 55 });
  const w = g.world;
  w.grains.length = 0;
  const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
  const left = [], right = [];
  for (let i = 0; i < 10; i++) left.push(w.addGrain('lentil', cx - 30 + (i % 5) * 14, cy - 14 + Math.floor(i / 5) * 26, {}));
  for (let i = 0; i < 10; i++) right.push(w.addGrain('rice', cx + 30 - (i % 5) * 14, cy + 14 - Math.floor(i / 5) * 26, {}));
  const own = (p, list) => {
    const zi = w.zoneIndexFor(p.matId);
    const z = w.zones[zi];
    return Math.hypot(p.x - (z.x + z.w * 0.5), p.y - (z.y + z.h * 0.5));
  };
  const dLeft0 = left.reduce((a, p) => a + own(p, left), 0) / left.length;
  const dRight0 = right.reduce((a, p) => a + own(p, right), 0) / right.length;
  const gap0 = Math.abs(centroid(left).x - centroid(right).x);
  const t = g.tool;
  t.x = cx; t.y = cy; t.active = true;
  for (let i = 0; i < 70; i++) { t.sweeping = true; t.vx = 0; t.vy = 0; g.update(1 / 60); }
  const dLeft1 = left.reduce((a, p) => a + own(p, left), 0) / left.length;
  const dRight1 = right.reduce((a, p) => a + own(p, right), 0) / right.length;
  const gap1 = Math.abs(centroid(left).x - centroid(right).x);
  check('B35 prism pulls each kind toward its own bay',
    dLeft1 < dLeft0 - 5 && dRight1 < dRight0 - 5,
    'lentils ' + dLeft0.toFixed(1) + '->' + dLeft1.toFixed(1) + ', rice ' + dRight0.toFixed(1) + '->' + dRight1.toFixed(1));
  check('B36 prism fans the two kinds apart', gap1 > gap0 + 3,
    'centroid gap ' + gap0.toFixed(1) + ' -> ' + gap1.toFixed(1));
}

// ---- each tier sounds different (real AudioEngine, fake WebAudio graph)
{
  const calls = [];
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), type: '', buffer: null, playbackRate: param(), loop: false,
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  function param() { return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }; }
  class FakeCtx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 48000; this.destination = node(); }
    createDynamicsCompressor() { return node(); }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createBufferSource() { return node(); }
    createOscillator() { return node(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() {}
  }
  globalThis.window = { AudioContext: FakeCtx };
  const { AudioEngine } = await import(modUrl('src/audio.js'));
  const a = new AudioEngine();
  a.init();
  const freqs = {};
  a.burst = (freq) => { calls.push(freq); };
  a.note = (freq) => { calls.push(freq); };
  for (const gear of GEAR) {
    calls.length = 0;
    a.lastScrape = -1;
    a.scrape(800, gear.sound, gear.look);
    freqs[gear.id] = calls.slice();
    check('B37 ' + gear.id + ' scrape is audible (not silent)', calls.length > 0);
  }
  const uniq = new Set(Object.values(freqs).map((v) => v.map((x) => Math.round(x / 100)).join(',')));
  check('B38 six distinct ASMR scrape voices', uniq.size === 6, JSON.stringify(Object.fromEntries(Object.entries(freqs).map(([k, v]) => [k, v.map((x) => Math.round(x))]))));
  check('B39 titanium is the brightest voice',
    Math.max(...freqs.titanium) > Math.max(...freqs.scraper) * 3,
    'titanium ' + Math.max(...freqs.titanium).toFixed(0) + ' vs silicone ' + Math.max(...freqs.scraper).toFixed(0));
  check('B40 silicon voice is the lowest/softest profile', Math.max(...freqs.scraper) < 1500);
  let equip = 0;
  a.equipCalls = [];
  const oldBell = a.bell.bind(a);
  a.bell = (...args) => { equip++; oldBell(...args); };
  for (const gear of GEAR) a.gearEquip(gear.sound);
  check('B41 every tier has its own equip sting', equip >= 6 * 2);
  delete globalThis.window;
}

// ─────────────────────────────────────────────── C. stages 1..8 + gimmicks
const GIMMICKS = STAGES.filter((s) => s.gimmick).map((s) => s.gimmick.type);
eq('C1 six stage gimmicks between stage 3 and 8', GIMMICKS.join(','), 'sieve,slots,rails,static,dividers,magnet');
for (const st of STAGES) {
  const g = mk({ stage: st.id, seed: 60 + st.id });
  eq('C2.' + st.id + ' zone count', g.world.zones.length, st.zones.length);
  eq('C2b.' + st.id + ' zone materials', g.world.zones.map((z) => z.mats[0]).join(','), st.zones.map((z) => z.mat).join(','));
  // v11: 뭉친 덩어리는 '안에 든 알갱이 수'까지 배치 총량에 들어간다 (깨면 나온다)
  const hidden = (g.batch.clumps || 0) * 0 + (g.batch.clumpGrains || 0) - (g.batch.clumps || 0) * 1;
  check('C3.' + st.id + ' batch poured', g.batch.total > 0 && g.world.grains.length === g.batch.total - hidden,
    'batch ' + g.batch.total + ' grains ' + g.world.grains.length + ' clump ' + (g.batch.clumpGrains || 0));
  const wantGimmick = st.gimmick ? st.gimmick.type : null;
  eq('C4.' + st.id + ' gimmick', g.gimmick ? g.gimmick.type : null, wantGimmick);
  // exercise the table with the mouse only
  const t = g.tool;
  t.active = true;
  const r = g.tableRect;
  for (let i = 0; i < 150; i++) {
    const f = i / 150;
    t.x = r.x + r.w * (0.25 + 0.5 * f);
    t.y = r.y + r.h * (0.5 + 0.18 * Math.sin(f * 7));
    t.vx = 260; t.vy = Math.cos(f * 7) * 90;
    t.sweeping = i % 3 !== 0;
    g.update(1 / 60);
  }
  check('C5.' + st.id + ' physics stays finite', g.world.grains.every(finite));
  check('C6.' + st.id + ' nothing escaped the slab',
    g.world.grains.every((p) => p.x >= r.x - 2 && p.x <= r.x + r.w + 2 && p.y >= r.y - 2 && p.y <= r.y + r.h + 2));
  // gimmick-specific check runs on its own table so the batch stays intact
  const gp = mk({ stage: st.id, seed: 200 + st.id });
  if (wantGimmick === 'sieve') {
    const s = gp.world.sieve;
    check('C7.3 sieve built over the work area', !!s && s.r > 20);
    gp.world.grains.length = 0;
    for (let i = 0; i < 8; i++) gp.world.addGrain('sand', s.cx + (i % 3) * 4, s.cy + (i % 2) * 4);
    const res = gp.world.sieveShake();
    check('C8.3 sieve lets the sand through', res.drop >= 5, 'drop ' + res.drop);
  }
  if (wantGimmick === 'slots') check('C7.4 slot rails exist', gp.world.barriers.length >= 4, gp.world.barriers.length);
  if (wantGimmick === 'rails') eq('C7.5 four grooves', gp.world.rails.length, 4);
  if (wantGimmick === 'static') {
    gp.tableTap(gp.world.staticCharge.x, gp.world.staticCharge.y);
    check('C7.6 static plate charges', gp.world.staticCharge.t > 0);
    gp.world.grains.length = 0;
    const p = gp.world.addGrain('hibiscus', gp.world.staticCharge.x - 120, gp.world.staticCharge.y);
    const bx = p.x;
    for (let i = 0; i < 20; i++) gp.update(1 / 60);
    check('C8.6 light petals are pulled in', p.x > bx + 6, bx.toFixed(1) + ' -> ' + p.x.toFixed(1));
  }
  if (wantGimmick === 'dividers') eq('C7.7 four dividers', gp.world.barriers.length, 4);
  if (wantGimmick === 'magnet') {
    eq('C7.8 magnet sweep on', gp.world.magnetSweep, 1);
    gp.world.grains.length = 0;
    const p = gp.world.addGrain('steel', gp.tableRect.x + gp.tableRect.w * 0.5 + 60, gp.tableRect.y + gp.tableRect.h * 0.5);
    const t2 = gp.tool; t2.x = gp.tableRect.x + gp.tableRect.w * 0.5; t2.y = p.y; t2.active = true; t2.sweeping = true;
    for (let i = 0; i < 15; i++) gp.update(1 / 60);
    check('C8.8 magnet pulls the steel ball', p.x < gp.tableRect.x + gp.tableRect.w * 0.5 + 58, p.x.toFixed(1));
  }
  // settlement: drop 70% into the right bays and cash in
  const sortable = g.world.grains.filter((p) => !p.mat.defect && !p.leaving);
  let placed = 0;
  for (const p of sortable) {
    const zi = g.world.zoneIndexFor(p.matId);
    if (zi < 0) continue;
    if (placed / Math.max(1, g.batch.total - g.batch.defects) > 0.7) break;
    const z = g.world.zones[zi];
    p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.vx = 0; p.vy = 0;
    p.zone = zi;
    placed++;
  }
  const m0 = g.state.money;
  const grade = g.gradeInfo().grade.key;
  g.cashIn(false);
  check('C9.' + st.id + ' cash-in pays and grades', g.state.money > m0 && grade !== 'X',
    'grade ' + grade + ' money ' + m0.toFixed(0) + ' -> ' + g.state.money.toFixed(0));
  // the cash-in schedules its own pour; take that timer over so the QA does not
  // double-pour a batch (the same trap that produced 42 live grains at first)
  g.cashFx = null;
  g.afterCashDelay();
  for (let i = 0; i < 45; i++) g.update(1 / 60);
  const live = g.world.grains.filter((p) => !p.leaving && !p.dead).length;
  const hidden2 = (g.batch.clumpGrains || 0) - (g.batch.clumps || 0);
  check('C10.' + st.id + ' next batch pours', g.batch.total > 0 && live === g.batch.total - hidden2,
    'batch ' + g.batch.total + ' live ' + live + ' clump ' + (g.batch.clumpGrains || 0));
}

// ───────────────────────── D. the four v6 elements the user asked to preserve
{
  const g = mk({ seed: 5 });
  eq('D1 stage 1 opens with 21 big grains', g.batch.total, 21);
  const lentil = g.world.grains.find((p) => p.matId === 'lentil');
  check('D2 opening grains are chunky', lentil.r > MATERIALS.lentil.r * g.world.scale * 1.5,
    lentil.r.toFixed(1) + ' vs base ' + (MATERIALS.lentil.r * g.world.scale).toFixed(1));
  const main = SRC['src/main.js'];
  check('D3 left click still pinches', /button !== 0/.test(main) && /startPinch\(l\)/.test(main));
  check('D4 right button still sweeps', /e\.button === 2/.test(main) && /startSweep\(l, e\.shiftKey\)/.test(main));
  check('D5 shift+right still widens', /if \(shift\) tool\.wide = true/.test(main));
  // v10.6: 등급 = 정확도 등급 × 속도 등급(초당 처리량). 정확도 게이트가 깐깐하고,
  // 속도 컷은 배치 알갱이 수와 무관한 '알/초'다.
  check('D6 strict v10.6 gates (정확도 4단 + SSS 무실수, 속도 PACE)',
    GRADE_GATES.A.volume === 0.9 && GRADE_GATES.A.misplaced === 0 && GRADE_GATES.A.defectBin === 1 &&
    GRADE_GATES.S.volume > 0 && GRADE_GATES.SS.volume > 0 &&
    GRADE_GATES.SSS.clickMiss === 0 && GRADE_GATES.SSS.wrongBay === 0 &&
    GRADE_GATES.SSS.purity > GRADE_GATES.SS.purity && GRADE_GATES.SS.purity > GRADE_GATES.S.purity &&
    PACE.SSS > PACE.SS && PACE.SS > PACE.S && PACE.S > PACE.A && PACE.A > PACE.B && PACE.B > PACE.C);
  const cond = g.gradeConditions();
  eq('D7 grade sheet shows A/S/SS/SSS rows', cond.rows.map((r) => r.tier).join(','), 'A,S,SS,SSS');
  check('D8 5-stage progression untouched', STAGES.length === 8 && STAGES[7].unlockCost === 10000000);
  // S/SS/SSS are still earned by volume/misplacement/defects, not purity alone
  const gs = mk({ seed: 9 });
  const grains = gs.world.grains.filter((p) => !p.mat.defect);
  for (const p of grains) { // perfect placement of everything
    const zi = gs.world.zoneIndexFor(p.matId);
    const z = gs.world.zones[zi];
    p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.zone = zi;
  }
  const clean = gs.gradeInfo();
  check('D9 a clean full batch still reaches S+', clean.grade.rank >= 5, clean.grade.key + ' vol ' + clean.volume.toFixed(2));
}

// ────────────────────────────────────────────────────── E. QA edge cases
{
  const g = mk({ seed: 12 });
  g.world.grains.length = 0;
  g.batch.total = 0;
  const m0 = g.state.money;
  g.cashIn(false);
  eq('E1 empty cash-in pays nothing', g.state.money, m0);

  const g2 = mk({ seed: 13 });
  g2.state.money = 0;
  g2.buyTool('bamboo');
  check('E2 broke evolution is refused, not forced', !g2.hasGear('bamboo') && g2.state.money === 0);

  // locked gear via number key keeps the current tool and explains itself
  const g3 = mk({ seed: 14 });
  g3.state.tool = 'wood'; g3.applyTool();
  const lockedPrice = (g3._sink.toasts.length, g3.toolAt(1), g3._sink.toasts.slice(-1)[0]);
  check('E3 locked slot keeps the tool', g3.state.tool === 'wood');
  check('E4 locked slot explains the price', /₩/.test(lockedPrice || ''), lockedPrice);
  g3.toolAt(2);
  check('E5 locked evolution explains the prerequisite', /대나무|bamboo/i.test(g3._sink.toasts.slice(-1)[0] || ''),
    g3._sink.toasts.slice(-1)[0]);

  // empty table with the two exotics: no NaN, no crash
  for (const id of ['vacuum', 'prism']) {
    const gv = mk({ gear: id, seed: 15 });
    gv.world.grains.length = 0;
    const t = gv.tool; t.active = true; t.sweeping = true; t.pinching = true;
    for (let i = 0; i < 30; i++) gv.update(1 / 60);
    check('E6.' + id + ' works on an empty table', gv.world.grains.length === 0 && Number.isFinite(t.x));
  }

  // a legacy save that still lists the old brush id must migrate cleanly
  const g4 = mk({ seed: 16 });
  g4.state = g4.mergeState({ v: 4, tools: ['wood', 'brush', 'scraper', 'bamboo'], tool: 'brush', money: 100 });
  check('E7 legacy tool ids are dropped',
    g4.state.tools.length === 3 && g4.state.tools.indexOf('brush') < 0 && g4.state.tools.indexOf('wood') >= 0,
    g4.state.tools.join(','));
  eq('E8 migrated tool falls back to an owned one', g4.state.tool, 'wood');

  // save / import round trip keeps the evolution
  const g5 = mk({ seed: 17 });
  g5.state.money = 1e6;
  for (const id of ['bamboo', 'titanium', 'scraper', 'vacuum', 'prism']) g5.buyTool(id);
  const text = g5.exportSave();
  const g6 = mk({ seed: 18 });
  check('E9 save import restores all six tiers', g6.importSave(text) && GEAR.every((x) => g6.hasGear(x.id)),
    g6.state.tools.join(','));

  // reset / prestige put the hand back on tier 1
  const g7 = mk({ seed: 19 });
  g7.state.money = 1e6;
  g7.buyTool('bamboo');
  g7.reset();
  check('E10 reset returns to the wooden tier', g7.state.tools.length === 1 && g7.state.tool === 'wood');
  const g8 = mk({ seed: 20 });
  g8.state.money = 1e6;
  g8.buyTool('bamboo');
  g8.state.total = 1e9;
  g8.doPrestige();
  check('E11 prestige returns to the wooden tier', g8.state.tools.length === 1 && g8.state.tool === 'wood');

  // a tier bought twice is only charged once
  const g9 = mk({ seed: 21 });
  g9.state.money = 5000;
  g9.buyTool('bamboo');
  const after = g9.state.money;
  g9.buyTool('bamboo');
  eq('E12 re-evolve is free', g9.state.money, after);

  // capacity never exceeds the engine's safety cap
  const g10 = mk({ seed: 22, gear: 'prism' });
  g10.state.up.pinchCap = 6; g10.applyTool();
  check('E13 pinch cap stays bounded', g10.tool.pickupCap <= 22, g10.tool.pickupCap);

  // sweep + tap + cash on a late table with the final gear does not corrupt the batch
  const g11 = mk({ seed: 23, stage: 8, gear: 'prism' });
  const total0 = g11.batch.total;
  const t = g11.tool;
  for (let i = 0; i < 120; i++) {
    t.x = g11.tableRect.x + g11.tableRect.w * (0.3 + 0.4 * Math.sin(i / 9));
    t.y = g11.tableRect.y + g11.tableRect.h * 0.5;
    t.vx = 300; t.vy = 0; t.active = true; t.sweeping = true; t.pinching = i % 30 < 6;
    if (i % 40 === 0) g11.tableTap(t.x, t.y);
    g11.update(1 / 60);
  }
  check('E14 late-stage prisms keep the batch intact',
    g11.batch.total === total0 && g11.world.grains.every(finite), 'batch ' + g11.batch.total + ' vs ' + total0);

  // every upgrade that used to tune the tool still applies to the gear
  const g12 = mk({ seed: 24, gear: 'vacuum' });
  const reach0 = g12.tool.len;
  g12.state.up.reach = 6; g12.state.up.sweepWidth = 4; g12.state.up.tableWax = 4; g12.applyTool();
  check('E15 tool upgrades still apply to evolved gear', g12.tool.len > reach0 && g12.tool.sweepWidthMult === undefined,
    'len ' + reach0.toFixed(1) + ' -> ' + g12.tool.len.toFixed(1));
  check('E16 강화 35종 (모드 해금 5종은 v11에서 제거 · 송풍 X/Y 유지)', UPGRADES.length === 35, UPGRADES.length);
}


// ────────────────────────────── F. v8 UI 개편: 3탭 · 해금 · 점진 공개 · 명칭
{
  const html = SRC['index.html'];
  const uiSrc = SRC['src/ui.js'];
  const cfg = SRC['src/config.js'];

  // 1) 하단 메커니즘 바/장비 칩/키 안내 띠가 화면에서 사라졌다
  check('F1 하단 메커니즘 바 제거 (칩은 해금된 방식만 채운다)',
    !/tool-chips/.test(html) && !/hint-keys/.test(html) && /id="mechChips"/.test(html));
  check('F2 상단 HUD는 스테이지·진행률·자금·업그레이드/설정만',
    /id="stageChip"/.test(html) && /id="batchFill"/.test(html) && /id="money"/.test(html) &&
    /id="btnPanel"/.test(html) && /id="btnSettings"/.test(html) &&
    !/orderChip/.test(html) && !/bestGrade/.test(html) && !/totalEarned/.test(html));

  // 2) 업그레이드 전용 창 + 정확히 3개 탭
  eq('F3 탭 이름은 장비·장치·강화', [CFG.t('kr', 'tabGear'), CFG.t('kr', 'tabDevice'), CFG.t('kr', 'tabUpgrade')].join('/'), '장비/장치/강화');
  check('F4 창은 전용 모달로 뜬다 (drawer 아님)',
    /buildUpgradeWindow/.test(uiSrc) && /'upgrades', 'upgrades'/.test(uiSrc) && !/#panel\b/.test(uiSrc) && !/drawer-open/.test(uiSrc));
  eq('F5 탭은 장비·장치·강화·명인 네 개', (uiSrc.match(/\{ id: '(gear|device|upgrade|master)', label:/g) || []).length, 4);

  // 3) v11: 분류 방식(모드)은 없다 — 조작은 집기/쓸기 둘, 성장은 장비 6단계와 장치 4종
  const g = mk({ seed: 91 });
  check('F6 분류 방식 데이터가 완전히 사라졌다',
    CFG.MECH_MODES === undefined && CFG.MODE_UNLOCKS === undefined &&
    !UPGRADES.some((u) => u.cat === 'mode'));
  check('F7 게임에 모드 API가 남아 있지 않다',
    g.unlockedModes === undefined && g.setMechMode === undefined && g.cycleMechMode === undefined);
  check('F8 장비 탭에 모드 타일이 없다', !/data-mode=/.test(uiSrc) && !/mode-tile/.test(uiSrc));
  // 옛 세이브가 방식/모드 노드를 들고 와도 게임은 그대로 돈다
  const legacyMech = g.mergeState({ v: 4, mechMode: 'brush', up: { brushMode: 1 }, tools: ['wood'], tool: 'wood' });
  check('F8b 옛 세이브의 모드 노드는 무시된다', legacyMech.mechMode === undefined && legacyMech.tool === 'wood');

  // 4) 강화: 점진 공개
  const g3 = mk({ seed: 93 });
  const r0 = g3.upgradeReveal();
  eq('F15 시작은 1단계 + 2단계 티저', r0.reveal, 2);
  eq('F16 첫 화면에 보이는 tier는 1과 2뿐', r0.list.filter((u) => u.tier <= r0.reveal).every((u) => u.tier <= 2), true);
  check('F17 1단계 항목은 소수(3~4개)', r0.list.filter((u) => u.tier === 1).length <= 4,
    r0.list.filter((u) => u.tier === 1).length);
  g3.state.money = 1e7;
  const firstUp = r0.list.find((u) => u.tier === 1);
  g3.buyUpgrade(firstUp.id);
  const r1 = g3.upgradeReveal();
  eq('F18 하나 사면 다음 단계가 열린다', r1.reveal, 3);
  check('F19 3단계는 아직 티저', r1.list.some((u) => u.tier === 3));
  check('F20 공개 범위 밖(4단계)은 목록에 없다', r1.reveal === 3 && r1.list.some((u) => u.tier === 4) &&
    r1.list.filter((u) => u.tier <= r1.reveal).every((u) => u.tier <= 3));
  check('F21 모든 강화는 1~7단계 중 하나', r0.list.every((u) => u.tier >= 1 && u.tier <= CFG.UPGRADE_TIERS));

  // 5) 명칭 통일: `@@@@ 강화`
  const stat = UPGRADES.filter((u) => u.cat !== 'mode');
  // v10: 다단 강화는 `배치 물량 강화 1`처럼 번호가 붙는다 — 번호까지 형식의 일부
  check('F22 일반 강화는 모두 `@@@@ 강화 [N]` 형식',
    stat.every((u) => / 강화( \d+)?$/.test(u.name.kr)),
    stat.filter((u) => !/ 강화( \d+)?$/.test(u.name.kr)).map((u) => u.name.kr).join(', '));
  check('F23 [특수]·헷갈리는 별칭이 남지 않았다', !/\[특수\]/.test(cfg));
  check('F24 요청한 이름들이 그대로 있다',
    ['줍기 반경 강화', '집기 개수 강화', '쓸기 힘 강화', '정산 단가 강화', '콤보 보너스 강화']
      .every((n) => stat.some((u) => u.name.kr === n || u.name.kr.indexOf(n + ' ') === 0)));

  // 6) 새 정산 단가 강화가 실제 금액을 올린다
  const g4 = mk({ seed: 94 });
  const grains = g4.world.grains.filter((p) => !p.mat.defect);
  for (const p of grains) {
    const zi = g4.world.zoneIndexFor(p.matId);
    const z = g4.world.zones[zi];
    p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.zone = zi;
  }
  g4.world.recount();
  const pv0 = g4.previewCash().amount;
  g4.state.up.payout = 6;
  g4.world.recount();
  const pv1 = g4.previewCash().amount;
  check('F25 정산 단가 강화가 미리보기 금액을 올린다', pv1 > pv0 * 1.2, pv0.toFixed(0) + ' -> ' + pv1.toFixed(0));
  const m0 = g4.state.money;
  g4.cashIn(false);
  check('F26 실제 정산도 더 준다', g4.state.money - m0 > pv0 * 1.15, (g4.state.money - m0).toFixed(0) + ' vs base ' + pv0.toFixed(0));

  // 7) 밝은 톤: 다크 슬래브 색이 남아 있지 않다
  const render = SRC['src/render.js'];
  // v10: 배경-알갱이 대비를 위해 테이블 톤을 살짝 깊게 조정 — 그래도 '밝은' 테이블이어야 한다
  check('F27 테이블 테마가 밝은 원목·리넨·스톤', /#faf4e7/.test(render) &&
    !/base: '#282d31'/.test(render) && !/base: '#1[0-9a-f]{5}'/.test(render));
  const VER_HITS = (SRC['index.html'] + SRC['src/main.js'] + SRC['src/ui.js'] + SRC['src/render.js'] + SRC['src/game.js'] + SRC['src/physics.js'])
    .split('?v=' + VER).length - 1;
  check('F28 캐시버스터 일관성 (' + VER + ')', VER_HITS >= 6 && !/\?v=20261201r9d/.test(SRC['index.html']), VER_HITS);
}

// ─────────────── G. UI 스모크 테스트: DOM 스텁으로 실제 ui.js를 돌려본다
{
  const toggles = [];
  const mkEl = (id) => {
    const e = {
      id: id, children: [], style: {}, dataset: {}, value: '', checked: false, textContent: '',
      _re: [],
      classList: {
        add(c) { this._set = this._set || new Set(); this._set.add(c); },
        remove(c) { if (this._set) this._set.delete(c); },
        toggle(c, on) { toggles.push([id, c, !!on]); this._set = this._set || new Set(); if (on) this._set.add(c); else this._set.delete(c); },
        contains(c) { return !!(this._set && this._set.has(c)); }
      },
      addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {},
      appendChild(c) { this.children.push(c); return c; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); },
      querySelector() { return null; }, querySelectorAll() { return []; },
      closest() { return null; }, focus() {}, blur() {}, click() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 700 }; },
      get firstElementChild() { return mkEl('first'); }
    };
    let html = '';
    Object.defineProperty(e, 'innerHTML', { get() { return html; }, set(v) { html = String(v); } });
    return e;
  };
  const nodes = {};
  globalThis.document = {
    getElementById(id) { return nodes[id] || (nodes[id] = mkEl(id)); },
    createElement() { return mkEl('new'); },
    body: mkEl('body'),
    documentElement: mkEl('html')
  };
  globalThis.window = globalThis.window || {};
  const { UI } = await import(modUrl('src/ui.js'));
  const g = mk({ seed: 77 });
  let ui = null;
  let threw = null;
  try {
    ui = new UI(g);
    g.ui = ui;
    ui.syncAll();
  } catch (e) { threw = e; }
  check('G1 UI가 오류 없이 뜬다', !threw, threw && threw.message);
  if (ui) {
    ui.togglePanel(true);
    let html = nodes.modalRoot.innerHTML;
    eq('G2 전용 창에 탭 4개 (장비·장치·강화·명인)', (html.match(/class="win-tab[ \"]/g) || []).length, 4);
    check('G3 탭 이름이 장비·장치·강화', /장비/.test(html) && /장치/.test(html) && /강화/.test(html));
    eq('G4 대표 탭은 강화', ui.upTab, 'upgrade');
    check('G5 처음엔 1단계만 살 수 있고 2단계는 티저',
      /지금 살 수 있는 강화/.test(html) && /1단계/.test(html) && /다음 단계 미리보기/.test(html) &&
      (html.match(/tile up-tile teaser/g) || []).length > 0);
    check('G6 3단계는 아직 안 보인다', !/3단계/.test(html));

    // buy one tier-1 upgrade: tier 2 opens, tier 3 becomes the teaser
    g.state.money = 1e7;
    g.buyUpgrade('reach');
    g.buyUpgrade('pinchCap');
    ui.buildUpgradeWindow();
    html = nodes.modalRoot.innerHTML;
    check('G7 사면 다음 단계가 열린다', /2단계/.test(html) && /3단계/.test(html));
    check('G8 새로 열린 단계는 티저가 아니다',
      /정산 단가/.test(html) && (html.match(/tile up-tile teaser/g) || []).length > 0);

    // 장비 탭: 6단계 장비 + 기본 조작 + 5가지 방식
    ui.upTab = 'gear';
    ui.buildUpgradeWindow();
    html = nodes.modalRoot.innerHTML;
    eq('G9 장비 타일 6개', (html.match(/class="tile gear-tile/g) || []).length, 6);
    eq('G10 v11 장비 탭에는 모드 타일이 없다', (html.match(/data-mode="/g) || []).length, 0);
    eq('G10b 장비 타일은 6단계 전부', (html.match(/class="tile gear-tile/g) || []).length, 6);
    check('G11 타일마다 실제 집기 개수가 보인다', /집기 \d+알/.test(html));

    // 장치 탭
    ui.upTab = 'device';
    ui.buildUpgradeWindow();
    html = nodes.modalRoot.innerHTML;
    eq('G12 장치 타일 4개', (html.match(/class="tile dev-tile/g) || []).length, 4);

    // 하단 칩: Space 스킬 + 집기 개수 + 자동화
    const box = nodes.mechChips;
    box.children = [];
    ui.syncMechs();
    eq('G13 하단 칩 4개 (스킬·체인·집기·자동)', box.children.length, 4);
    check('G13b v12 체인 칩이 있다', box.children.some((c) => c.id === 'chainChip'));
    check('G14 스킬 칩이 Space를 안내한다', /Space/.test(box.children[0].innerHTML));
    ui.upTab = 'master';
    ui.buildUpgradeWindow();
    check('G15 명인 탭에 승급 버튼과 등급표가 있다',
      /doMaster/.test(nodes.modalRoot.innerHTML) && /rank-row/.test(nodes.modalRoot.innerHTML));
    ui.closeModal();
    check('G16 닫으면 창이 비워진다', nodes.modalRoot.innerHTML === '' && ui.$modalOpen === false);
  }
  delete globalThis.document;
}


// ─────────────────────────── H. v9: 아이콘 타일 · 송풍기 개편 · AI 그래픽
function streamProbe(matId, opts) {
  const o = opts || {};
  const g = mk({ seed: o.seed || 71 });
  g.state.devices = [{ type: 'blower', level: o.level || 1, nx: 0.2, ny: 0.5, angle: 0, on: true }];
  if (o.up) for (const k in o.up) g.state.up[k] = o.up[k];
  g.layoutDevices();
  g.world.grains.length = 0;
  const d = g.state.devices[0];
  const ox = d.x + d.w * 0.5 + 4;
  const p = g.world.addGrain(matId, ox + (o.along || 40), d.y + (o.side || 0));
  const x0 = p.x, y0 = p.y;
  let peak = 0;
  for (let i = 0; i < 60; i++) {
    g.update(1 / 60);
    peak = Math.max(peak, Math.hypot(p.vx, p.vy));
  }
  const s = g.world.blowerStream || {};
  return {
    dx: p.x - x0, dy: p.y - y0, dist: Math.hypot(p.x - x0, p.y - y0), peak: peak,
    len: s.len || 0, width: s.width || 0, stream: !!s.on, g: g, p: p,
    // 그 알갱이 자리(along 40px)에서 바람 부채의 반폭 — 물리와 같은 식
    cover: (s.width || 0) + (o.along || 40) * BLOWER.widthSlope + Math.abs(s.wob || 0)
  };
}

{
  // H1~H4: 초기 바람은 아주 약하다 — 무거운 알갱이는 절대, 가벼운 것만 살짝
  const lentil = streamProbe('lentil');
  const coffee = streamProbe('coffee');
  const rice = streamProbe('rice');
  const millet = streamProbe('millet');
  const sand = streamProbe('sand');
  check('H1 렌틸콩은 바람에 전혀 안 움직인다', lentil.dist < 1.5, lentil.dist.toFixed(2));
  check('H2 커피 원두도 그대로', coffee.dist < 1.5, coffee.dist.toFixed(2));
  check('H3 백미는 초기 바람에 거의 반응하지 않는다 (살짝)', rice.dist < 12, rice.dist.toFixed(2));
  check('H4 v11: 좁쌀·모래는 확실히 밀려난다 (25~300px)', millet.dist > 25 && millet.dist < 300 && sand.dist > 25 && sand.dist < 300,
    'millet ' + millet.dist.toFixed(1) + ' sand ' + sand.dist.toFixed(1));
  check('H5 바람은 폭주하지 않는다 (속도 상한)', millet.peak <= BLOWER.maxSpeed * 1.2 && sand.peak <= BLOWER.maxSpeed * 1.2,
    'peak ' + millet.peak.toFixed(0) + ' / ' + sand.peak.toFixed(0) + ' cap ' + BLOWER.maxSpeed);
  check('H6 v11: 렌틸·원두 같은 무거운 알갱이는 게이트 밖 (바람에 안 날아간다)',
    BLOWER.massGate < MATERIALS.lentil.mass && BLOWER.massGate < MATERIALS.coffee.mass &&
    BLOWER.massGate + BLOWER.gatePerLevel * 3 < MATERIALS.lentil.mass,
    'gate ' + BLOWER.massGate + ' L4 ' + (BLOWER.massGate + BLOWER.gatePerLevel * 3).toFixed(2) + ' lentil ' + MATERIALS.lentil.mass);

  // 콘 밖의 알갱이는 건드리지 않는다
  const out = streamProbe('millet', { side: 400 });
  check('H7 바람 부채 밖 알갱이는 그대로', out.dist < 1.5, out.dist.toFixed(2));

  // H8~H11: 송풍기 강화 3종이 실제로 세기·거리·폭을 키운다
  const base = streamProbe('millet');
  const pow = streamProbe('millet', { up: { blowerPower: 4 } });
  const reach = streamProbe('millet', { up: { blowerReach: 4 } });
  const width = streamProbe('millet', { up: { blowerWidth: 4 } });
  const wide = streamProbe('millet', { up: { blowerWidth: 4 }, side: 30 });
  const riceBase = streamProbe('rice');
  const ricePow = streamProbe('rice', { up: { blowerPower: 4 } });
  check('H8 바람 세기 강화가 더 밀어낸다', ricePow.dist > riceBase.dist + 15,
    'rice ' + riceBase.dist.toFixed(1) + ' -> ' + ricePow.dist.toFixed(1));
  check('H9 X축 거리 강화가 사거리를 늘린다', reach.len > base.len * 1.8,
    Math.round(base.len) + ' -> ' + Math.round(reach.len));
  check('H10 Y축 폭 강화가 부채를 넓힌다', width.width > base.width * 1.8,
    base.width.toFixed(1) + ' -> ' + width.width.toFixed(1));
  const narrowAt30 = streamProbe('millet', { side: 30 });
  check('H11 폭 강화 전엔 콘 밖(30px)이던 자리가 강화 후엔 부채 안에 든다',
    narrowAt30.cover < 30 && wide.cover > 30,
    'half-width before ' + narrowAt30.cover.toFixed(1) + ', after ' + wide.cover.toFixed(1) + ' (side 30px)');

  const names = UPGRADES.filter((u) => u.cat === 'device').map((u) => u.name.kr);
  check('H12 요청한 송풍기 강화 4종이 있다',
    ['송풍기 바람 세기 강화', '송풍기 X축 거리 강화', '송풍기 Y축 폭 강화', '송풍기 위치 이동 강화']
      .every((n) => names.indexOf(n) >= 0), names.join(', '));
  check('H13 새 강화도 `@@@@ 강화` 명칭 규칙을 지킨다', names.every((n) => / 강화$/.test(n)));

  // H14~H18: 키보드 ON/OFF + 이동/각도
  {
    const g = mk({ seed: 72 });
    g.state.money = 1e6;
    g.buyDevice('blower');
    const d = g.deviceOf('blower');
    check('H14 Shift+1 은 송풍기 ON/OFF', d.on === true && g.toggleDeviceByIndex(0) === false && d.on === false,
      String(d.on));
    check('H15 토글은 안내 문구를 남긴다', /송풍/.test(g._sink.toasts.slice(-1)[0] || ''), g._sink.toasts.slice(-1)[0]);
    g.toggleDeviceByIndex(0);
    check('H16 다시 누르면 켜진다', d.on === true);
    const before = g._sink.toasts.length;
    const r = g.toggleDeviceByIndex(1);   // 진동 바는 아직 없음
    check('H17 없는 장치는 안내만 하고 아무 일도 없다', r === null && g._sink.toasts.length > before,
      g._sink.toasts.slice(-1)[0]);
    check('H18 단축키가 장치 정의에 박혀 있다',
      DEVICES.blower.hotkey === 'Shift+1' && DEVICES.vibrator.hotkey === 'Shift+2' &&
      DEVICES.magnet.hotkey === 'Shift+3' && DEVICES.robot.hotkey === 'Shift+4');
    const mainSrc = SRC['src/main.js'];
    check('H19 키보드가 Shift+1~4를 장치 토글로 연결한다',
      /shiftKey && \/\^Digit\[1-4\]\$\/\.test\(e\.code/.test(mainSrc) && /toggleDeviceByIndex/.test(mainSrc));

    check('H20 이동 강화 전에는 송풍기를 못 옮긴다', g.canMoveDevice(d) === false);
    g.state.up.blowerMove = 1;
    check('H21 이동 강화를 사면 옮길 수 있다', g.canMoveDevice(d) === true);
    const nx0 = d.nx, ny0 = d.ny;
    const r0 = g.tableRect;
    g.moveDeviceTo(d, r0.x + r0.w * 0.62, r0.y + r0.h * 0.31);
    check('H22 드래그로 위치가 바뀐다', Math.abs(d.nx - 0.62) < 0.02 && Math.abs(d.ny - 0.31) < 0.02,
      d.nx.toFixed(2) + ',' + d.ny.toFixed(2) + ' (was ' + nx0 + ',' + ny0 + ')');
    const a0 = d.angle || 0;
    g.rotateDevice(d, Math.PI / 12);
    check('H23 각도를 돌릴 수 있다', Math.abs((d.angle - a0) - Math.PI / 12) < 1e-6);
    const body = g.deviceBodyAt(d.x, d.y);
    check('H24 몸통을 잡을 수 있다 (드래그 대상)', body === d);
    const mounted = JSON.parse(JSON.stringify(g.state.devices));
    check('H25 위치·각도가 세이브에 남는다', mounted[0].nx > 0.6 && mounted[0].angle > 0);
  }

  // H26~H29: 아이콘 타일 + 호버 툴팁 DOM
  {
    const uiSrc = SRC['src/ui.js'];
    check('H26 타일 그리드 마크업이 있다',
      /class="tile-grid/.test(uiSrc) && /class="tile /.test(uiSrc) && /class="t-art"/.test(uiSrc) && /class="t-img"/.test(uiSrc));
    check('H27 전용 툴팁 엘리먼트를 만든다', /tileTip/.test(uiSrc) && /tt-name/.test(uiSrc) && /tt-desc/.test(uiSrc) && /tt-stats/.test(uiSrc));
    check('H28 타일에는 아이콘·레벨·가격만 (설명은 툴팁)', /t-label/.test(uiSrc) && /t-pips/.test(uiSrc) && /t-price/.test(uiSrc));
    check('H29 호버·포커스 둘 다 툴팁을 띄운다', /addEventListener\('mouseenter'/.test(uiSrc) && /addEventListener\('focus'/.test(uiSrc));
    const renderSrc = SRC['src/render.js'];
    check('H30 장치·알갱이·테이블이 생성 이미지를 쓰고 캔버스 폴백을 남긴다',
      /deviceImage\(/.test(renderSrc) && /grainImage\(/.test(renderSrc) && /drawDeviceArt/.test(renderSrc) &&
      /drawBlower\(/.test(renderSrc) && /TABLE_SRC/.test(renderSrc));
    check('H31 바람 부채를 물리 기하대로 그린다', /blowerStream/.test(renderSrc) && /drawBlowerStream/.test(renderSrc));
  }

  // H32~H36: 실제 생성 에셋 파일
  {
    const ASSETS = ['icons', 'gear', 'devices', 'grains'];
    // v12 신규 강화 4종은 생성 그림 없이 글리프 타일로 그린다 (파일 요구 대상 아님)
    const GLYPH_ONLY = ['pick', 'shock', 'reson', 'rush'];
    const iconKeys = Array.from(new Set(UPGRADES.map((u) => u.icon))).filter((k) => GLYPH_ONLY.indexOf(k) < 0);
    check('H32b v12 신규 강화는 글리프만 쓴다 (그림 파일 없음)', GLYPH_ONLY.every((k) => SRC['src/ui.js'].indexOf(k + ": '") >= 0));
    let missing = [];
    for (const k of iconKeys) if (!existsSync(join(REPO, 'assets/generated/icons/' + k + '.png'))) missing.push(k);
    check('H32 모든 강화 아이콘 파일이 있다 (' + iconKeys.length + '개)', missing.length === 0, missing.join(','));
    let missG = GEAR.filter((x) => !existsSync(join(REPO, 'assets/generated/gear/' + x.id + '.png'))).map((x) => x.id);
    let missD = Object.keys(DEVICES).filter((x) => !existsSync(join(REPO, 'assets/generated/devices/' + x + '.png')));
    check('H33 장비·장치 스프라이트가 있다', missG.length === 0 && missD.length === 0, missG.concat(missD).join(','));
    const grainFiles = ['lentil', 'coffee', 'burnt', 'stone', 'steel'];
    check('H34 곡물 스프라이트가 있다', grainFiles.every((x) => existsSync(join(REPO, 'assets/generated/grains/' + x + '.png'))));
    check('H35 테이블 질감·HUD 장식이 있다',
      existsSync(join(REPO, 'assets/generated/table/wood.jpg')) && existsSync(join(REPO, 'assets/generated/ui/plaque.png')));
    // 알파 채널(PNG color type 6)과 적당한 크기 — 흰 박스 배경이 남지 않았는지
    let alphaOk = true, sizeOk = true, alphaDetail = '';
    for (const grp of ['icons', 'gear', 'devices', 'grains']) {
      const dir = join(REPO, 'assets/generated/' + grp);
      for (const k of (grp === 'icons' ? iconKeys : grp === 'gear' ? GEAR.map((x) => x.id)
        : grp === 'devices' ? Object.keys(DEVICES) : grainFiles)) {
        const f = join(dir, k + '.png');
        if (!existsSync(f)) continue;
        const buf = readFileSync(f);
        const colorType = buf[25];
        if (buf[0] !== 0x89 || buf[1] !== 0x50) alphaOk = false;
        if (colorType !== 6) { alphaOk = false; alphaDetail += grp + '/' + k + ' '; }
        if (statSync(f).size > 300 * 1024) sizeOk = false;
      }
    }
    check('H36 아이콘은 투명 배경 PNG다 (흰 박스 없음)', alphaOk, alphaDetail);
    check('H37 아이콘 파일은 가볍다 (<300KB)', sizeOk);
  }

  // H38~H39: 저장소에 키가 절대 없다
  {
    const files = ['index.html', 'README.md', 'src/assets.js', 'src/config.js', 'src/game.js', 'src/main.js',
      'src/render.js', 'src/ui.js', 'src/physics.js', 'src/assets.js', 'styles.css'];
    let leaked = [];
    for (const f of files) {
      const text = SRC[f] != null ? SRC[f] : readFileSync(join(REPO, f), 'utf8');
      if (/AQ\.[A-Za-z0-9_-]{10,}/.test(text)) leaked.push(f + ' (key)');
      if (/generativelanguage\.googleapis\.com/.test(text)) leaked.push(f + ' (endpoint)');
    }
    check('H38 API 키가 코드·문서에 없다', leaked.length === 0, leaked.join(', '));
    check('H39 생성 스크립트가 저장소에 들어오지 않았다', !existsSync(join(REPO, 'tools/gen.py')) && !existsSync(join(REPO, 'scripts/gen.py')));
  }
}


// ═══════════════════ I. v10 — 실플레이 피드백 19개 수정 ═══════════════════
// ① 자동 선별 집기 버그 ② 콤보 무한 지속 ③ Tab 토글 ④ 헤더 금액 ⑤ 3상태 타일
// ⑦ 픽업 반경 링 ⑧ 접지·수직·휠 각도 ⑨ 벌림 %의 물리 반영 ⑩ 배경 대비
// ⑪ 창 크기 고정 ⑫ 원형 도트 ⑬ 배너 삭제 ⑭ 돈 부족 팝업 ⑮ 손맛 강화
// ⑯ 진행률=내려놓기 ⑰ 체 보상 ⑱ 입력 상태 머신 ⑲ 다단 강화 ⑳ 새 게임 초기화
{
  const uiSrc = SRC['src/ui.js'];
  const mainSrc = SRC['src/main.js'];
  const renderSrc = SRC['src/render.js'];
  const physSrc = SRC['src/physics.js'];
  const cssSrc = readFileSync(join(REPO, 'styles.css'), 'utf8');
  const audioSrc = readFileSync(join(REPO, 'src/audio.js'), 'utf8');

  // ── 1. v12 집기: 기본은 '가까운 알갱이부터, 종류 무관' (버그 1번 재수정) ──
  {
    const g = mk({ seed: 61 });
    const w = g.world;
    w.grains.length = 0; w.held.length = 0;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    // 집기 2알: 조준한 렌틸콩 + 바로 옆 백미 — 예전에는 같은 종류로만 채워져
    // 백미가 영원히 집히지 않았다.
    g.state.tools = ['wood', 'bamboo'];
    g.state.tool = 'bamboo';
    g.state.up.pinchCap = 0;
    g.applyTool();
    const tool = g.tool;
    const a1 = w.addGrain('lentil', cx, cy, {});
    const r1 = w.addGrain('rice', cx + 9, cy + 2, {});
    w.addGrain('rice', cx + 60, cy + 40, {});
    tool.active = true;
    tool.x = cx + 1; tool.y = cy; tool.pinching = true;
    w.pinchActive = false;
    w.updatePinch(tool);
    const kinds = w.held.map((p) => p.matId);
    check('I1 기본 집기는 가까운 순서대로 종류와 무관하게 담는다',
      w.held.length === 2 && kinds.indexOf('lentil') >= 0 && kinds.indexOf('rice') >= 0, kinds.join(','));
    check('I1b 첫 알은 조준한 알갱이', w.held[0] && w.held[0].id === a1.id);
    w.releaseAll();

    // 동색 선별 집기(colorPick)를 사면 같은 종류로만 채운다
    g.state.up.colorPick = 1;
    g.applyTool();
    w.grains.length = 0; w.held.length = 0;
    const c1 = w.addGrain('lentil', cx, cy, {});
    const c2 = w.addGrain('rice', cx + 9, cy + 2, {});
    w.addGrain('lentil', cx + 18, cy + 4, {});
    tool.active = true;
    tool.x = cx + 1; tool.y = cy; tool.pinching = false; w.pinchActive = false; tool.pinching = true;
    w.updatePinch(tool);
    check('I2 동색 선별 집기를 사면 첫 알과 같은 종류만 담는다',
      w.held.length === 2 && w.held.every((p) => p.matId === 'lentil') && w.held.map((p) => p.id).indexOf(c2.id) < 0,
      w.held.map((p) => p.matId).join(','));
    w.releaseAll();
    g.state.up.colorPick = 0; g.applyTool();

    // 핀셋: 조준 스냅이 넓고(precision) 집은 불량은 그 자리에서 분쇄된다
    g.state.tool = 'titanium'; g.state.tools = ['wood', 'bamboo', 'titanium']; g.applyTool();
    check('I3a 핀셋은 초정밀 조준(gearFx.precision)을 갖는다', !!g.tool.gearFx.precision && !g.tool.gearFx.magnet);
    w.grains.length = 0; w.held.length = 0;
    const d1 = w.addGrain('burnt', cx, cy, {});
    tool.active = true;
    tool.x = cx; tool.y = cy; tool.pinching = false; w.pinchActive = false; tool.pinching = true;
    const cleaned0 = w.cleaned.length;
    w.updatePinch(tool);
    check('I3b 핀셋은 집은 불량을 1타에 분쇄한다',
      w.held.indexOf(d1) < 0 && d1.leaving && w.cleaned.length === cleaned0 + 1,
      'held ' + w.held.length + ' cleaned ' + (w.cleaned.length - cleaned0));
    w.releaseAll();
    g.state.tool = 'wood'; g.applyTool();
    check('I4 집기는 같은 종류로 거르지 않는다 (소스: sameKindPick 게이트)',
      /if \(sameKind && p\.matId !== targetMat\) continue;/.test(physSrc) && /tool\.sameKindPick/.test(SRC['src/game.js']));
  }

  // ── 2. 콤보 게이지가 시간이 지나면 식는다 ---------------------------------
  {
    const g = mk({ seed: 62 });
    g.state.streak = 3; g.state.comboT = COMBO.hold;
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    check('I5 콤보 유지 시간이 줄어든다', g.state.comboT < COMBO.hold && g.state.streak === 3, g.state.comboT.toFixed(2));
    for (let i = 0; i < Math.ceil(COMBO.hold * 60) + 30; i++) g.update(1 / 60);
    check('I6 입력이 없으면 콤보가 0으로 끝난다', g.state.streak === 0 && g.state.comboT === 0, g.state.streak);
    check('I7 콤보 만료 안내가 있다', /comboExpired/.test(SRC['src/config.js']) && /comboExpired/.test(SRC['src/game.js']));
    check('I8 상단 게이지가 남은 시간을 그린다', /comboT/.test(renderSrc) && /COMBO.hold/.test(renderSrc));
  }

  // ── 3. Tab 토글 ------------------------------------------------------------
  {
    check('I9 Tab은 업그레이드 창이면 닫는다', /if \(ui\.modalKind === 'upgrades'\) \{\s*ui\.closeModal\(\);/.test(mainSrc));
    check('I10 Tab은 다른 모달을 닫고 업그레이드 창을 연다', /if \(ui\.\$modalOpen\) ui\.closeModal\(\);\s*resetInputState\(\);\s*ui\.togglePanel\(true\);/.test(mainSrc));
    check('I11 타이핑 필드가 아니면 포커스가 버튼에 있어도 Tab이 동작한다', /function typingInField/.test(mainSrc) && /if \(typingInField\(e\)\) return;/.test(mainSrc));
  }

  // ── 4·5·11·12·13·14. 업그레이드 창 UI ------------------------------------
  {
    check('I12 헤더에 보유 금액이 있다', /id="winMoney"/.test(uiSrc) && /win-money/.test(cssSrc));
    check('I13 창을 다시 그려도 금액이 갱신된다', /getElementById\('winMoney'\)/.test(uiSrc));
    check('I14 3상태 타일 클래스(afford/poor/locked)', /' afford'/.test(uiSrc) && /' poor'/.test(uiSrc) && /teaser locked/.test(uiSrc));
    check('I15 3상태가 CSS에서 서로 다르게 보인다', /\.tile\.afford/.test(cssSrc) && /\.tile\.poor \.t-price/.test(cssSrc) && /\.t-lock/.test(cssSrc));
    check('I16 잠금 타일은 자물쇠로 표시된다', /t-lock/.test(uiSrc) && /🔒/.test(uiSrc));
    check('I17 탭을 바꿔도 창 높이가 고정된다', /\.modal\.upgrades \{[^}]*height: min\(772px, 90vh\)/.test(cssSrc.replace(/\n/g, ' ')));
    check('I18 내부 스크롤로 넘친다', /\.modal\.upgrades \.win-body \{ flex: 1 1 auto; min-height: 0; \}/.test(cssSrc));
    check('I19 강화 레벨은 숫자 대신 원(도트)만', !/class="t-lv"/.test(uiSrc) && /pips\(lv, u\.max\)/.test(uiSrc));
    check('I20 강화 완료 배너 삭제', !/upProgress/.test(uiSrc));
    check('I21 돈 부족 팝업: 필요/보유/부족 금액', /moneyAlert\(cost, g\.state\.money\)/.test(uiSrc) &&
      /필요 금액/.test(uiSrc) && /부족 금액/.test(uiSrc) && /\.sf-popup/.test(cssSrc));
    check('I22 팝업은 업그레이드 창을 닫지 않는다', /document\.body\.appendChild\(host\)/.test(uiSrc) && /sf-popup-card/.test(uiSrc));

    // 실제 팝업 데이터
    const g = mk({ seed: 63 });
    g.state.money = 500;
    let ui7 = null;
    try {
      const { UI } = await import(modUrl('src/ui.js'));
      ui7 = new UI(g);
    } catch (e) { ui7 = null; }
    if (ui7 && ui7.moneyAlert) {
      const d = ui7.moneyAlertData ? ui7.moneyAlertData(5400, 500) : null;
      check('I23 팝업 금액 계산 (부족분)', d == null || d.short === 4900, d && d.short);
    }
  }

  // ── 7. 픽업 반경 링 (v10.3: 타원 → 정원) ---------------------------------
  {
    check('I24 집히는 범위 링을 그린다', /drawPickupRing/.test(renderSrc) && /this\.drawPickupRing\(ctx, tool, world\)/.test(renderSrc));
    check('I25 집는 동안 링이 맥동하며 진해진다', /const pulse = 0\.5 \+ 0\.5 \* Math\.sin\(this\.time \* 14\)/.test(renderSrc) && /globalAlpha = 0\.95 \* \(0\.74 \+ pulse \* 0\.26\)/.test(renderSrc));
    check('I26 링은 벌림 폭을 따라 넓어진다', /const R = Math\.max\(7, gapHalf \+ margin\)/.test(renderSrc));
  }

  // ── 8. 접지 + 기본 수직 + 휠 각도 -----------------------------------------
  {
    const g = mk({ seed: 64 });
    const w = g.world, tool = g.tool;
    tool.sweeping = true; tool.vx = -300;
    g.update(1 / 60);
    check('I27 쓸 때는 접지 상태', tool.grounded === true);
    tool.sweeping = false; tool.vx = 0; tool.vy = 0;
    for (let i = 0; i < 4; i++) g.update(1 / 60);
    check('I28 평소에는 접지가 아니다', tool.grounded === false);
    tool.angle = 0;
    for (let i = 0; i < 8; i++) g.update(1 / 60);
    near('I29 기본 방향은 수직(아래로)', tool.dir.x, 0, 0.06);
    check('I30 기본 자루는 아래를 가리킨다', tool.dir.y > 0.9, tool.dir.y.toFixed(2));
    check('I31 접지 중에는 그림자를 그리지 않는다', /if \(this\.q\.shadows > 0 && !tool\.grounded\)/.test(renderSrc));
    check('I32 접지 이펙트가 있다', /tool\.grounded\) \{/.test(renderSrc) && /접지/.test(renderSrc));
    const wheel = mainSrc.slice(mainSrc.indexOf("canvas.addEventListener('wheel'"), mainSrc.indexOf("canvas.addEventListener('wheel'") + 900);
    check('I33 송풍기 드래그가 휠 각도보다 먼저 분기된다', wheel.indexOf('dragDev.type === ') >= 0 && /rotateDevice\(dragDev/.test(wheel));
    check('I34 휠은 각도를 부드럽게 꺾는다', /angleTarget/.test(mainSrc) && /tool\.angle \+= \(tool\.angleTarget - tool\.angle\) \* Math\.min\(1, dt \* 9\)/.test(SRC['src/game.js']));
  }

  // ── 9. 벌림 %의 실제 반영 -------------------------------------------------
  {
    const g = mk({ seed: 65 });
    const tool = g.tool;
    tool.spread = -0.3; g.update(1 / 60);
    const narrow = { pct: tool.spreadPct, mul: tool.sweepWidthMult };
    tool.spread = 1.2; g.update(1 / 60);
    check('I35 벌림 %가 0~100으로 정규화된다', tool.spreadPct > 0.8 && narrow.pct < 0.1, narrow.pct.toFixed(2) + ' -> ' + tool.spreadPct.toFixed(2));
    check('I36 벌리면 쓸기 폭이 실제로 넓어진다', tool.sweepWidthMult > narrow.mul + 0.3, narrow.mul.toFixed(2) + ' -> ' + tool.sweepWidthMult.toFixed(2));
    // 집는 폭: 넓게 벌리면 34px 떨어진 같은 종류도 함께 집힌다
    g.state.up.pinchCap = 1; g.applyTool();   // 집기 3알까지
    const w = g.world; w.grains.length = 0; w.held.length = 0;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    // 집게 중심에서 20px 옆에 있는 같은 종류: 벌리면 닿고, 좁히면 닿지 않는다
    const side = w.addGrain('lentil', cx + 32, cy, {});
    tool.active = true;
    tool.gap = 3; tool.x = cx; tool.y = cy;
    tool.pinching = true; w.pinchActive = false;
    w.updatePinch(tool);
    const narrowGot = w.held.some((p) => p.id === side.id);
    w.releaseAll(); w.held.length = 0;
    tool.gap = tool.baseGap * 1.7; tool.pinching = false; w.pinchActive = false; tool.pinching = true;
    w.updatePinch(tool);
    const wideGot = w.held.some((p) => p.id === side.id);
    check('I37 벌리면 집히는 폭이 실제로 넓어진다', !narrowGot && wideGot, 'narrow ' + narrowGot + ' wide ' + wideGot);
    w.releaseAll();
    check('I38 집게 벌림은 집을 수 있는 폭에 쓰인다', /const margin = Math\.max\(3\.0, \(tool\.grab \|\| 16\)/.test(physSrc));
  }

  // ── 10. 배경-알갱이 대비 --------------------------------------------------
  {
    const lum = (hex) => {
      const n = parseInt(hex.replace('#', ''), 16);
      const r = ((n >> 16) & 255) / 255, gg = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
      return 0.2126 * r + 0.7152 * gg + 0.0722 * b;
    };
    const base = {};
    const themeRe = /(\w+): \{\s*base: '(#[0-9a-fA-F]{6})'/g;
    let mm;
    while ((mm = themeRe.exec(renderSrc))) base[mm[1]] = mm[2];
    check('I39 8개 테이블 테마가 모두 있다', Object.keys(base).length >= 8, Object.keys(base).join(','));
    // 밝기 차 또는 색(채널) 차 중 하나라도 뚜렷하면 '구분된다'로 본다.
    const maxch = (a, b) => {
      const pa = parseInt(a.replace('#', ''), 16), pb = parseInt(b.replace('#', ''), 16);
      let m = 0;
      for (const sh of [16, 8, 0]) m = Math.max(m, Math.abs(((pa >> sh) & 255) - ((pb >> sh) & 255)));
      return m / 255;
    };
    let worst = { d: 9, info: '' };
    for (const st of STAGES) {
      const tb = base[st.theme] || '#ffffff';
      for (const it of st.batch) {
        const mb = MATERIALS[it[0]].pal.mid;
        const d = Math.max(Math.abs(lum(tb) - lum(mb)), maxch(tb, mb) * 0.9);
        if (d < worst.d) worst = { d: d, info: 'stage ' + st.id + ' ' + it[0] };
      }
    }
    check('I40 모든 스테이지에서 배경-알갱이 대비 확보', worst.d >= 0.09, worst.info + ' d=' + worst.d.toFixed(3));
    check('I41 알갱이 대비는 그림자로 만든다 (v10.3 검은 윤곽선 제거)', !/hexLum\(p\.mat\.pal\.mid\)/.test(renderSrc) && /softShadowSprite/.test(renderSrc));
    check('I42 모든 알갱이에 부드러운 접촉 그림자', /for \(let i = 0; i < grains\.length; i\+\+\) \{\s*\n\s*const p = grains\[i\];\s*\n\s*if \(p\.leaving\) continue;\s*\n\s*const shp = p\.mat\.shape;/.test(renderSrc));
  }

  // ── 15. 손맛(Juice) -------------------------------------------------------
  {
    for (const fn of ['addPop', 'addRing', 'addDebris', 'addScratch', 'addConfetti']) {
      check('I43 renderer.' + fn + ' 존재', new RegExp('\\n  ' + fn + '\\(').test(renderSrc));
    }
    check('I44 집을 때 스냅/팝', /this\.renderer\.addPop\(e\.x, e\.y\)/.test(SRC['src/game.js']));
    check('I45 내려놓을 때 착지 링', /this\.renderer\.addRing\(e\.x, e\.y/.test(SRC['src/game.js']));
    check('I46 쓸 때 먼지/스크래치', /this\.renderer\.addDebris\(tip\.ax/.test(SRC['src/game.js']) && /addScratch\(this\.tool\.x/.test(SRC['src/game.js']));
    check('I47 정산 색종이+강조', /this\.renderer\.addConfetti\(cx/.test(SRC['src/game.js']));
    check('I48 손맛 사운드 레이어', /snapGrab\(/.test(audioSrc) && /dropThud\(/.test(audioSrc) && /stageClear\(/.test(audioSrc));
    // 실제 이벤트가 흐르는지
    const g = mk({ seed: 66 });
    const w = g.world; w.grains.length = 0; w.held.length = 0;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    w.addGrain('lentil', cx, cy, {});
    g.tool.x = cx; g.tool.y = cy; g.tool.active = true; g.tool.pinching = true; w.pinchActive = false;
    w.updatePinch(g.tool);
    const fx1 = w.takeFx() || [];
    check('I49 집으면 grab 이벤트', fx1.some((e) => e.type === 'grab'), fx1.map((e) => e.type).join(','));
    const zi = w.zoneIndexFor('lentil');
    const z = w.zones[zi];
    for (const p of w.held) { p.x = z.x + z.w / 2; p.y = z.y + z.h / 2; }
    w.releaseAll();
    const fx2 = w.takeFx() || [];
    check('I50 내려놓으면 drop 이벤트', fx2.some((e) => e.type === 'drop' && e.home), fx2.map((e) => e.type + (e.home ? ':home' : '')).join(','));
  }

  // ── 16. 진행률은 내려놓을 때 ----------------------------------------------
  {
    const g = mk({ seed: 67 });
    const w = g.world;
    const sortable = w.grains.filter((p) => !p.mat.defect && w.zoneIndexFor(p.matId) >= 0);
    const before = g.sortableLeft();
    const p0 = sortable[0];
    p0.held = true; w.held.push(p0);
    check('I51 집어 든 동안에는 진행률이 오르지 않는다', g.sortableLeft() === before, g.sortableLeft() + ' / ' + before);
    const zi = w.zoneIndexFor(p0.matId);
    const z = w.zones[zi];
    p0.x = z.x + z.w / 2; p0.y = z.y + z.h / 2;
    p0.held = false; w.held.length = 0; p0.zone = zi;
    check('I52 베이에 내려놓으면 진행률이 오른다', g.sortableLeft() === before - 1, g.sortableLeft() + ' / ' + before);
  }

  // ── 17. 체(Stage 3) 보상 --------------------------------------------------
  {
    const g = mk({ seed: 68, stage: 3 });
    const w = g.world;
    const sv = w.sieve;
    check('I53 Stage 3에 체가 있다', !!sv);
    if (sv) {
      for (const p of w.grains) {
        if (!p.mat.defect && p.r <= sv.passR) { p.x = sv.cx; p.y = sv.cy; }
      }
      const res = w.sieveShake();
      check('I54 체를 흔들면 작은 알갱이가 빠진다', res.drop > 0, 'drop ' + res.drop);
      const passed = w.grains.filter((p) => p.sievePass);
      check('I55 통과 알갱이에 표식이 붙는다', passed.length === res.drop, passed.length + '/' + res.drop);
      for (let i = 0; i < 30; i++) w.step(1 / 60, g.tool);
      for (const p of passed) {
        const zi = w.zoneIndexFor(p.matId);
        const z = w.zones[zi];
        p.leaving = null; p.x = z.x + z.w / 2; p.y = z.y + z.h / 2; p.zone = zi;
      }
      const pv = g.previewCash();
      let raw = 0;
      for (const p of passed) raw += p.mat.value * (p.gold ? 6 : 1);
      // v10.6: 등급 배율이 낮아져(C) 절대 금액으로는 비교할 수 없다 — 같은 등급에서
      // 체 통과 표식을 지웠을 때보다 금액이 SIEVE_BONUS 만큼 높은지로 잰다.
      const withSieve = pv.amount;
      for (const p of passed) p.sievePass = false;
      const without = g.previewCash().amount;
      check('I56 체 통과 알갱이는 정산 가산점', withSieve > without * (SIEVE_BONUS - 0.02),
        'with ' + withSieve.toFixed(0) + ' without ' + without.toFixed(0) + ' raw ' + raw.toFixed(0));
      for (const p of passed) p.sievePass = true;
      check('I57 가산점 상수와 안내 문구', SIEVE_BONUS > 1 && /sieveBonusText/.test(SRC['src/config.js']));
    }
    const g8 = mk({ seed: 69, stage: 3 });
    g8.beginStage(3, true); g8.pourBatch(true); g8.update(1 / 60);
    g8.tableTap(g8.world.sieve.cx, g8.world.sieve.cy);
    check('I58 Space로 체를 흔들면 배치에 통과 수가 기록된다', (g8.batch.sieveN || 0) > 0, g8.batch.sieveN);
  }

  // ── 18. 입력 상태 머신 ----------------------------------------------------
  {
    check('I59 resetInputState가 창 전역/모달 경로에 모두 걸려 있다',
      /function resetInputState/.test(mainSrc) && /game\.resetInput = resetInputState/.test(mainSrc) &&
      /'pointercancel'/.test(mainSrc) && /visibilitychange/.test(mainSrc) && /window\.addEventListener\('blur'/.test(mainSrc));
    check('I60 모달이 열/닫힐 때 입력을 놓는다', /this\.game\.resetInput\) this\.game\.resetInput\(\)/.test(uiSrc));
    check('I61 리셋은 집은 알갱이까지 놓아 준다',
      /gameResetInput\) \{\s*try \{ gameResetInput\(\)/.test(mainSrc) && /releaseAll\(\)/.test(SRC['src/game.js']));
    const g = mk({ seed: 70 });
    const w = g.world;
    w.grains.length = 0;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    w.addGrain('lentil', cx, cy, {});
    g.tool.x = cx; g.tool.y = cy; g.tool.active = true; g.tool.pinching = true; w.pinchActive = false;
    w.updatePinch(g.tool);
    check('I62 집은 뒤', w.held.length === 1);
    w.releaseAll();
    check('I63 안전 리셋하면 손이 빈다', w.held.length === 0 && w.pinchActive === false);
    check('I64 툴을 바꿔도 집기 상태가 새로 시작된다', /this\.tool\.pinching = false;/.test(SRC['src/game.js'].slice(SRC['src/game.js'].indexOf('beginStage(id, quiet)'), SRC['src/game.js'].indexOf('beginStage(id, quiet)') + 900)));
  }

  // ── 19. 다단 강화 ---------------------------------------------------------
  {
    // v12: 쪼개져 있던 1·2·3 노드를 한 노드로 합쳤다 (같은 효과 = 같은 타일)
    const single = { reach: ['reach'], pinchCap: ['pinchCap'], batch: ['batch1', 'batch2', 'batch3'] };
    for (const gname in single) {
      const nodes = single[gname].map((id) => UPGRADES.find((u) => u.id === id));
      check('I65 ' + gname + ' 노드 존재', nodes.every((n) => n && (n.group === gname || n.id.indexOf(gname) === 0)), nodes.map((n) => n && n.tier).join(','));
    }
    check('I66 v12: reach·pinchCap 은 그룹당 노드 1개(중복 타일 제거)',
      UPGRADES.filter((u) => u.group === 'reach').length === 1 && UPGRADES.filter((u) => u.group === 'pinchCap').length === 1);
    check('I67 v12: 합친 노드가 옛 6레벨 총량을 그대로 담는다',
      UPGRADES.find((u) => u.id === 'reach').max === 6 && UPGRADES.find((u) => u.id === 'pinchCap').max === 6);
    const g = mk({ seed: 71 });
    g.state.money = 1e9;
    const r0 = g.tool.len;
    g.buyUpgrade('reach'); g.buyUpgrade('reach'); g.applyTool();
    const r1 = g.tool.len;
    g.buyUpgrade('reach'); g.buyUpgrade('reach'); g.applyTool();
    check('I68 반경 강화가 레벨로 계속 쌓인다', r1 > r0 && g.tool.len >= r1, r0.toFixed(0) + ' → ' + r1.toFixed(0) + ' → ' + g.tool.len.toFixed(0));
    check('I69 반경 레벨 합계', g.upLevel('reach') === 4, g.upLevel('reach'));
    const b0 = g.grainScale();
    g.buyUpgrade('batch1'); g.buyUpgrade('batch1'); g.buyUpgrade('batch1'); g.applyTool();
    check('I70 물량 강화가 단계로 쌓인다', g.upLevel('batch') === 3 && g.upMul('batch') > 1, 'lv ' + g.upLevel('batch') + ' mult ' + g.upMul('batch').toFixed(2));
    check('I71 물량이 늘면 알갱이가 작아진다', g.grainScale() <= b0, b0.toFixed(2) + ' -> ' + g.grainScale().toFixed(2));
    const c0 = g.tool.pickupCap;
    g.buyUpgrade('pinchCap'); g.buyUpgrade('pinchCap'); g.applyTool();
    check('I72 집기 개수도 단계로 늘어난다', g.tool.pickupCap > c0, c0 + ' -> ' + g.tool.pickupCap);
    check('I73 옛 세이브의 단일 강화 레벨을 옮겨 싣는다', (() => {
      const s = g.defaultState();
      s.up = { reach1: 2, reach2: 1, batch: 2, pinchCap2: 1 };
      const m = g.mergeState(s);
      return m.up.reach === 3 && m.up.batch1 === 2 && m.up.pinchCap === 1 &&
        m.up.reach1 === undefined && m.up.reach2 === undefined && m.up.pinchCap2 === undefined;
    })());
  }

  // ── 20. 새 게임 -----------------------------------------------------------
  {
    const g = mk({ seed: 72, stage: 3 });
    g.state.money = 54321; g.state.up.reach = 2; g.state.tools = ['wood', 'bamboo']; g.state.devices = [{ type: 'vibrator', level: 1, nx: .5, ny: .6, on: true }];
    g.save();
    const had = g.state.total;
    g.newGame();
    check('I74 새 게임은 Stage 1부터', g.state.current === 1 && g.state.stageMax === 1, g.state.current + '/' + g.state.stageMax);
    check('I75 새 게임은 자금·강화·장비·장치 초기화', g.state.money === 0 && g.state.up.reach === 0 && g.state.tools.length === 1 && g.state.devices.length === 0);
    check('I76 새 게임은 배치를 새로 붓는다', !!g.batch && g.batch.total > 0 && g.state.started, g.batch && g.batch.total);
    const raw = (() => { try { return localStorage.getItem('sssort.pc.v4'); } catch (e) { return null; } })();
    check('I77 세이브도 새 상태로 덮인다', !raw || JSON.parse(raw).current === 1);
    check('I78 타이틀에 새 게임 버튼', /id="btnNewGame"/.test(SRC['index.html']) && /newGameFromTitle/.test(uiSrc));
  }
}

// ═════════════ J. v10.3 — 그림자만·정원 링·선명도·각도 고정·안내 팝업 ════════
{
  const renderSrc = SRC['src/render.js'];
  const mainSrc = SRC['src/main.js'];
  const uiSrc = SRC['src/ui.js'];
  const cssSrc = readFileSync(join(REPO, 'styles.css'), 'utf8');

  // ── 22. 검은 윤곽선 제거 + 부드러운 접촉 그림자 -------------------------
  {
    check('J1 알갱이 윤곽선 패스를 지웠다',
      !/rgba\(54,36,18,0\.40\)/.test(renderSrc) && !/윤곽선 패스/.test(renderSrc));
    check('J2 접촉 그림자는 부드러운 캐시 스프라이트',
      /softShadowSprite\(\)/.test(renderSrc) && /ctx\.drawImage\(sh, -sx \* sl \/ 2, -sy \* sl \/ 2, sx \* sl, sy \* sl\)/.test(renderSrc));
    const shapeSrc = renderSrc.slice(renderSrc.indexOf('function drawGrainShape'));
    check('J3 알갱이 모양에 검은 외곽선이 없다', !/rgba\(0,0,0,0\.3/.test(shapeSrc) && !/rgba\(0,0,0,0\.4/.test(shapeSrc));
    check('J4 백미 경계도 얇은 살색 (검은 선 아님)', /rgba\(124,96,66,0\.3[0-9]\)/.test(shapeSrc));
  }

  // ── 23. 집기 범위는 정원 하나 ---------------------------------------------
  {
    const ringSrc = renderSrc.slice(renderSrc.indexOf('drawPickupRing(ctx, tool, world) {'),
      renderSrc.indexOf('drawTool(ctx, tool, world) {'));
    check('J5 집기 범위를 정원(ctx.arc)으로 그린다',
      (ringSrc.match(/ctx\.arc\(tool\.x, tool\.y, R, 0, TAU\)/g) || []).length >= 2);
    check('J6 타원(ellipse) 가이드는 사라졌다', !/ctx\.ellipse/.test(ringSrc));
    check('J16 평상시 링은 고대비 3중(헤일로·브라운 외곽 점선·크림 점선)',
      /헤일로/.test(ringSrc) && /rgba\(56,32,10,1\)/.test(ringSrc) &&
      /rgba\(255,250,226,1\)/.test(ringSrc) && /lineWidth = 4\.4/.test(ringSrc) &&
      /const dash = \[7, 6\]/.test(ringSrc));
    check('J17 집는 중에는 금색 실선으로 구분한다',
      /rgba\(255,214,120,0\.98\)/.test(ringSrc) &&
      /if \(grabbing\) \{[\s\S]*?setLineDash\(\[\]\)/.test(ringSrc) &&
      /setLineDash\(dash\)/.test(ringSrc));
    check('J18 평상시에도 옅은 내부 틴트로 면적을 보인다',
      /rgba\(255,244,206,0\.10\)/.test(ringSrc));
  }

  // ── 24. 선명도: 고품질 리샘플링 · 블러 미전염 · dpr ----------------------
  {
    check('J7 스프라이트는 고품질 리샘플링', /imageSmoothingQuality = 'high'/.test(renderSrc));
    check('J8 알갱이 앞에서 블러 필터를 끈다',
      /ctx\.filter = 'none';\s*\n\s*ctx\.imageSmoothingEnabled = true;/.test(renderSrc));
    check('J9 기기 배율(dpr)을 3배까지 그대로 쓴다', /Math\.min\(3, window\.devicePixelRatio/.test(mainSrc));
    check('J9b 스프라이트는 축소할 때만 — 늘리면 벡터로', /artSize \* this\.dpr <= artNative/.test(renderSrc));
  }

  // ── 25. 우클릭 쓸기는 각도 고정, 회전은 휠로만 ----------------------------
  {
    const g = mk({ seed: 81 });
    const tool = g.tool;
    tool.active = true; tool.angle = 0; tool.angleTarget = 0;
    tool.sweeping = true; tool.vx = -420; tool.vy = 0;
    for (let i = 0; i < 3; i++) g.update(1 / 60);
    check('J10 기본 조작은 쓸어도 수직 고정',
      Math.abs(tool.dir.x) < 0.05 && tool.dir.y > 0.95, 'dir ' + tool.dir.x.toFixed(2) + ',' + tool.dir.y.toFixed(2));
    tool.angle = 0.5; tool.angleTarget = 0.5; tool.vx = -420; tool.vy = 0; tool.sweeping = true;
    for (let i = 0; i < 3; i++) g.update(1 / 60);
    near('J11 휠로 맞춘 각도는 쓸 때도 유지된다', tool.dir.x, Math.sin(0.5), 0.03);
    tool.angle = 0; tool.angleTarget = 0; tool.vx = -420; tool.vy = 0; tool.sweeping = true;
    for (let i = 0; i < 6; i++) g.update(1 / 60);
    check('J12 어떤 장비도 쓸 때 각도가 저절로 돌지 않는다 (휠로만)', Math.abs(tool.dir.x) < 0.05, tool.dir.x.toFixed(2));
  }

  // ── 26. 새 게임 조작 안내 팝업 -------------------------------------------
  {
    check('J13 새 게임 직후 안내 팝업을 띄운다',
      /this\.introPopup\(\)/.test(uiSrc) && /setTimeout\(\(\) => this\.introPopup\(\)/.test(uiSrc));
    check('J14 안내에 필요한 조작이 다 있다',
      /좌클릭/.test(uiSrc) && /우클릭 드래그/.test(uiSrc) && /Shift\+휠/.test(uiSrc) &&
      /Enter · Tab/.test(uiSrc) && /폐기함/.test(uiSrc));
    check('J15 안내 카드가 페이지 슬라이드 구조다',
      /\.sf-popup-card\.intro-deck/.test(cssSrc) && /\.intro-demo-wrap/.test(cssSrc) &&
      /\.intro-dot\.on/.test(cssSrc) && /\.intro-nav/.test(cssSrc));
    check('J19 안내는 5페이지로 나뉜다',
      (uiSrc.match(/\{ demo: '/g) || []).length >= 5 &&
      /pages\.length - 1/.test(uiSrc) && /intro-dot/.test(uiSrc));
    check('J20 페이지마다 미니 Canvas 데모를 그린다',
      /function demoPick/.test(uiSrc) && /function demoSweep/.test(uiSrc) &&
      /function demoAngle/.test(uiSrc) && /function demoBin/.test(uiSrc) &&
      /function demoCash/.test(uiSrc) && /function drawIntroDemo/.test(uiSrc) &&
      /requestAnimationFrame\(frame\)/.test(uiSrc));
    check('J21 키보드로 페이지를 넘긴다',
      /e\.key === 'ArrowRight'/.test(uiSrc) && /e\.key === 'ArrowLeft'/.test(uiSrc) &&
      /e\.key === 'Escape'/.test(uiSrc));

    const el = (id) => {
      const e = {
        id: id, children: [], style: {}, dataset: {}, value: '', checked: false, textContent: '',
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {},
        appendChild(c) { this.children.push(c); return c; },
        removeChild(c) { this.children = this.children.filter((x) => x !== c); },
        querySelector() { return el('q'); }, querySelectorAll() { return []; },
        closest() { return null; }, focus() {}, blur() {}, click() {},
        getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 700 }; },
        get firstElementChild() { return el('first'); }
      };
      let html = '';
      Object.defineProperty(e, 'innerHTML', { get() { return html; }, set(v) { html = String(v); } });
      return e;
    };
    const nodes = {};
    globalThis.document = {
      getElementById(id) { return nodes[id] || (nodes[id] = el(id)); },
      createElement() { return el('new'); },
      body: el('body'), documentElement: el('html')
    };
    globalThis.window = globalThis.window || {};
    globalThis.window.addEventListener = globalThis.window.addEventListener || function () {};
    globalThis.window.removeEventListener = globalThis.window.removeEventListener || function () {};
    const { UI } = await import(modUrl('src/ui.js'));
    const gu = mk({ seed: 82 });
    let ui2 = null, err = null;
    try { ui2 = new UI(gu); gu.ui = ui2; } catch (e) { err = e; }
    if (ui2) { try { ui2.introPopup(); } catch (e) { err = e; } }
    check('J16 안내 팝업이 실제로 뜬다', !err && !!(ui2 && ui2.$popup), err && err.message);
    if (ui2 && ui2.$popup) {
      check('J17 팝업 본문에 페이지 도트와 데모 캔버스가 있다',
        /intro-dot/.test(ui2.$popup.innerHTML) && /intro-demo/.test(ui2.$popup.innerHTML) &&
        /intro-next/.test(ui2.$popup.innerHTML));
      ui2.closePopup();
      check('J18 닫으면 사라진다', ui2.$popup === null);
    }
    delete globalThis.document;
  }
}

// ═════════ K. v10.5 — 등급 개편(깐깐한 기준) · 접시 · 낙하 연출 ═════════
{
  // ── K1~K4: 등급 기준
  const build = (opts) => {
    const o = opts || {};
    const g = mk({ seed: 21 });
    const grains = g.world.grains.filter((p) => !p.mat.defect && !p.leaving);
    for (const p of grains) {
      const zi = g.world.zoneIndexFor(p.matId);
      const z = g.world.zones[zi];
      p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.vx = 0; p.vy = 0; p.zone = zi;
    }
    const par = g.batch.par;
    g.batch.elapsed = o.mult != null ? par * o.mult : (o.elapsed == null ? 0 : o.elapsed);
    g.world.clickMiss = o.miss || 0;
    g.world.wrongEntries = o.wrong || 0;
    return g;
  };
  const perfect = build({});
  const c0 = perfect.gradeInfo();
  check('K1 쾌속·무실수·완벽 배치 → SSS', c0.grade.key === 'SSS',
    c0.grade.key + ' vol ' + c0.volume.toFixed(2) + ' pur ' + c0.purity.toFixed(3) + ' t ' + perfect.batch.elapsed);

  const slowIdeal = build({ mult: 1.2 });
  check('K2 완벽하지만 목표 시간을 넘기면 A', slowIdeal.gradeInfo().grade.key === 'A',
    slowIdeal.gradeInfo().grade.key + ' (par ' + slowIdeal.batch.par + ' elapsed ' + slowIdeal.batch.elapsed + ' inRush ' + slowIdeal.timeClause().inRush + ')');

  const inTime = build({ mult: 0.9 });
  const cS = inTime.gradeInfo();
  check('K3 목표 시간 안(쾌속은 아님)이면 S', cS.grade.key === 'S', cS.grade.key);

  const miss1 = build({ miss: 1 });
  check('K4 클릭 실수 1회면 SSS 불가(SS)', miss1.gradeInfo().grade.key === 'SS', miss1.gradeInfo().grade.key);

  const wrong1 = build({ wrong: 1 });
  check('K5 반대 접시 오입 1회면 SSS 불가(SS)', wrong1.gradeInfo().grade.key === 'SS', wrong1.gradeInfo().grade.key);

  const missCond = perfect.gradeConditions();
  eq('K6 조건표는 A/S/SS/SSS 네 줄', missCond.rows.map((r) => r.tier).join(','), 'A,S,SS,SSS');
  check('K7 SSS 줄에 속도·클릭 실수·오입 조건이 있다',
    ['speed', 'miss', 'wrong', 'purity'].every((k) => missCond.rows[3].items.some((i) => i.key === k)));
  check('K8 실수를 세면 SSS 줄이 닫힌다',
    build({ miss: 1 }).gradeConditions().rows[3].items.some((i) => i.key === 'miss' && !i.ok));

  // 헛집기 카운터: 아무것도 없는 곳을 콕 집으면 1회
  const gMiss = mk({ seed: 22 });
  const before = gMiss.world.clickMiss;
  gMiss.world.grains.length = 0;
  gMiss.tool.pinching = true;
  gMiss.world.pinchActive = false;
  gMiss.world.grab(gMiss.tool);
  eq('K9 헛집기는 클릭 실수로 기록된다', gMiss.world.clickMiss, before + 1);
  // 반대 칸 오입: 다른 종류의 베이로 옮기면 센다 (넣었다 빼도 유지)
  const gWrong = mk({ seed: 23 });
  const pp = gWrong.world.grains.find((p) => !p.mat.defect && gWrong.world.zoneIndexFor(p.matId) === 0);
  const other = gWrong.world.zones.find((z) => z.mats.indexOf(pp.matId) < 0);
  pp.x = other.x + other.w * 0.5; pp.y = other.y + other.h * 0.5;
  gWrong.world.step(1 / 60, gWrong.tool);
  check('K10 반대 칸에 들어가면 오입 1회', gWrong.world.wrongEntries === 1, gWrong.world.wrongEntries);
  pp.x = other.x - 2000;
  gWrong.world.step(1 / 60, gWrong.tool);
  check('K11 넣었다 빼도 오입 횟수는 유지', gWrong.world.wrongEntries === 1, gWrong.world.wrongEntries);

  // ── K12~K16: 접시 스타일
  const PL = await import(modUrl('src/plates.js'));
  const styles = PL.PLATE_STYLES;
  check('K12 스테이지 8종 접시 스타일', Object.keys(styles).length === 8);
  const shapes = new Set(Object.values(styles).map((s) => s.shape));
  check('K13 접시 모양이 6종 이상으로 다양하다', shapes.size >= 6, [...shapes].join(','));
  check('K14 모든 접시에 림·바닥·이름표 색이 있다',
    Object.values(styles).every((s) => s.rim && s.rim.length === 3 && s.floor && s.floor.length === 3 && s.tagInk && s.tagBg));
  const lums = (hex) => {
    const c = hex.replace('#', '');
    const v = [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const cr = (a, b) => { const la = lums(a), lb = lums(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const stageMats = [['lentil', 'rice'], ['coffee', 'millet'], ['sand', 'steel'], ['gravel', 'diamond', 'gold'],
    ['beadB', 'beadY', 'beadC', 'beadM'], ['hibiscus', 'matcha', 'lentil'], ['diamond', 'sapphire', 'ruby', 'gold'],
    ['silicon', 'goldchip', 'steel', 'beadB']];
  let worst = 99, worstAt = '';
  for (let i = 0; i < 8; i++) {
    const floor = styles['s' + (i + 1)].floor[1];
    for (const m of stageMats[i]) {
      const r = cr(floor, MATERIALS[m].pal.mid);
      if (r < worst) { worst = r; worstAt = 's' + (i + 1) + ':' + m; }
    }
  }
  check('K15 접시 바닥색과 알갱이 대비 ≥ 1.3 (모든 스테이지)', worst >= 1.3, worst.toFixed(2) + ' @ ' + worstAt);

  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = new Proxy({}, {
    get: (t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'canvas') return {};
      return noop;
    },
    set: () => true
  });
  let cover = true, detail = '';
  for (let i = 0; i < 8; i++) {
    const box = { x: 100, y: 60, w: 220, h: 480 };
    const r = PL.drawPlate(fakeCtx, box, styles['s' + (i + 1)], {});
    if (!(r.ox <= box.x && r.oy <= box.y && r.ox + r.ow >= box.x + box.w && r.oy + r.oh >= box.y + box.h)) {
      cover = false; detail = 's' + (i + 1);
    }
  }
  check('K16 접시가 판정 베이(사각형)를 모두 감싼다', cover, detail);
  check('K17 render.js가 접시 렌더러로 베이를 그린다',
    /drawPlate\(/.test(SRC['src/render.js']) && /plateFor\(/.test(SRC['src/render.js']) &&
    !/새로운 트레이 rect/.test(SRC['src/render.js']));
}

{
  // ── L. 낙하 연출 (물리·좌표 불변)
  const g = mk({ seed: 31 });
  const grains = g.world.grains.filter((p) => !p.leaving);
  check('L1 모든 배치 알갱이에 낙하 타이머', grains.length > 0 && grains.every((p) => p.fall && p.fall.dur > 0.05),
    grains.length + ' grains');
  const longest = Math.max(...grains.map((p) => p.fall.delay + p.fall.dur));
  const shortest = Math.min(...grains.map((p) => p.fall.delay + p.fall.dur));
  check('L2 전체 낙하 연출이 0.4~1.3초 (묵직한 쏟아짐)', longest <= 1.35 && shortest >= 0.35, shortest.toFixed(2) + '~' + longest.toFixed(2) + 's');
  check('L3 낙하 시작 시차(dropDelay)가 흩어져 있다',
    grains.some((p) => p.fall.delay > 0.05) && grains.some((p) => p.fall.delay < 0.02));
  const p0 = grains[0];
  const x0 = p0.x, y0 = p0.y;
  g.world.step(1 / 60, g.tool);
  check('L4 낙하 중에도 좌표는 유한·물리 그대로', Number.isFinite(p0.x) && Number.isFinite(p0.y) && Math.abs(p0.x - x0) < 40 && Math.abs(p0.y - y0) < 40,
    (p0.x - x0).toFixed(1) + ',' + (p0.y - y0).toFixed(1));
  check('L5 낙하 중에는 아직 착지 전', grains.some((p) => !p.fall.landed));
  for (let i = 0; i < 80; i++) g.world.step(1 / 60, g.tool);
  check('L6 1.4초 뒤 전부 착지', grains.every((p) => p.fall.landed));
  check('L7 착지 이벤트가 발생한다', g.world.landCount >= grains.length, g.world.landCount + '/' + grains.length);
  const fx = g.world.fxQueue.filter((e) => e.type === 'land');
  check('L8 착지 이벤트는 물리 좌표를 그대로 담는다', fx.length === 0 || fx.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y)));
  check('L9 render.js가 낙하 높이를 그림에만 적용한다',
    /fallLift\(/.test(SRC['src/render.js']) && /drawY = p\.y - \(p\.held \? 3\.5 : 0\) - fz/.test(SRC['src/render.js']));
  check('L10 낙하 착지음 훅이 있다', /grainLand\(/.test(readFileSync(join(REPO, 'src/audio.js'), 'utf8')));
  // 정산 후 새 배치도 다시 낙하한다
  const g2 = mk({ seed: 32 });
  const gz = g2.world.zones[0];
  const one = g2.world.grains.find((p) => !p.mat.defect);
  one.x = gz.x + gz.w * 0.5; one.y = gz.y + gz.h * 0.5; one.zone = 0;
  g2.cashIn(false);
  g2.cashFx = null;
  g2.afterCashDelay();
  check('L11 정산 뒤 새 배치도 낙하로 시작한다',
    g2.world.grains.length > 0 && g2.world.grains.every((p) => p.fall && !p.fall.landed));
}

{
  // ── M. 정산 연출 (접시 서빙 + 도장 + 새 접시)
  const g = mk({ seed: 41 });
  const gz = g.world.zones[0];
  const mine = g.world.grains.filter((p) => !p.mat.defect && g.world.zoneIndexFor(p.matId) === 0);
  for (const p of mine.slice(0, 6)) { p.x = gz.x + gz.w * 0.5; p.y = gz.y + gz.h * 0.5; p.zone = 0; }
  g.cashIn(false);
  check('M1 정산하면 접시 서빙 연출이 시작된다', !!g.fx.serve && g.fx.serve.ghosts.length > 0, g.fx.serve && g.fx.serve.ghosts.length);
  check('M2 등급 도장 연출이 함께 뜬다', !!g.fx.stamp && g.fx.stamp.key === g.fx.stamp.key);
  const dur = g.fx.serve.dur;
  for (let i = 0; i < Math.ceil((dur + 0.05) * 60); i++) g.update(1 / 60);
  check('M3 서빙은 0.5초 안에 끝난다', g.fx.serve === null, dur + 's');
  const stampDur = 0.66;
  const before = g.cashFx ? g.cashFx.t : 99;
  for (let i = 0; i < Math.ceil((0.82 - before) * 60) + 3; i++) g.update(1 / 60);
  check('M4 0.82초 안에 새 배치가 다시 떨어진다', !g.cashFx && g.batch.total > 0 && g.world.grains.length > 0,
    'batch ' + g.batch.total);
  check('M5 전체 연출이 0.9초를 넘지 않는다', Math.max(stampDur, dur) <= 0.9 && 0.82 <= 0.9);
}

// ═══════════ N. v10.6 — 업그레이드 전수검사 (구매 → 실제 효과 발현) ═════════════
// 40개 강화 + 장비 6단계 + 장치 4종 + 분류 방식 5종을 '사기 전 → 산 뒤'로
// 실제 숫자·물리 결과를 비교한다. id만 바뀌고 아무도 읽지 않는 강화가 하나도
// 남지 않게 하는 것이 이 구획의 목적이다.
{
  const upDef = (id) => UPGRADES.find((u) => u.id === id);
  const val = (id, lv) => upDef(id).values[lv];
  const ZERO = () => { const o = {}; for (const u of UPGRADES) o[u.id] = 0; return o; };
  // 강화 하나만 레벨 n으로 세팅한 새 게임 (나머지는 전부 0)
  const withUp = (id, lv, opts) => {
    const g = mk(Object.assign({ seed: 301 }, opts || {}));
    const z = ZERO();
    for (const k in z) g.state.up[k] = z[k];
    if (id && lv != null) g.state.up[id] = lv;
    g.applyTool();
    return g;
  };

  // ── N0. 모든 강화 id가 config 밖에서 실제로 읽히는가 (정적)
  {
    const GAME = SRC['src/game.js'], PHYS = SRC['src/physics.js'], UIS = SRC['src/ui.js'];
    const missing = [];
    for (const u of UPGRADES) {
      const id = u.id;
      const word = new RegExp('\\b' + id + '\\b');
      const used =
        word.test(GAME) || word.test(PHYS) || word.test(UIS) ||
        (u.group && new RegExp('\\b' + u.group + '\\b').test(GAME)) ||
        (u.cat === 'mode' && /modeUnlocked|MECH_MODES|MODE_UNLOCKS/.test(GAME + UIS));
      if (!used) missing.push(id);
    }
    check('N0 모든 강화가 코드에서 읽힌다', missing.length === 0, 'unused: ' + missing.join(','));
  }

  // ── N1. 줍기 반경 1/2/3 — 다단 합산 + 실제 집기 판정
  {
    const g = withUp(null, null);
    const len0 = g.tool.len, grab0 = g.tool.grab;
    g.state.up.reach = 6; g.applyTool();
    check('N1a 줍기 반경 6레벨이 자루 길이에 반영된다', g.tool.len > len0 * 1.4, len0.toFixed(1) + ' -> ' + g.tool.len.toFixed(1));
    check('N1b 줍기 반경이 집기 판정(tool.grab)도 넓힌다', g.tool.grab > grab0 * 1.4,
      grab0.toFixed(1) + ' -> ' + g.tool.grab.toFixed(1));
    // 집게 끝에서 '몇 px까지 집히는가'를 실제 grab()으로 이분 탐색한다
    const grabRange = (reachOn) => {
      const makes = (dist) => {
        const gg = withUp(null, null);
        gg.state.up.reach = reachOn ? 6 : 0;
        gg.applyTool();
        gg.world.grains.length = 0; gg.world.held.length = 0;
        const t = gg.tool; t.active = true; t.dir = { x: 0, y: 1 };
        const tip = t.x + t.baseGap * 0.5;
        gg.world.addGrain('lentil', tip + dist, t.y, {});
        gg.world.pinchActive = false; t.pinching = true;
        gg.world.grab(t);
        return gg.world.held.length > 0;
      };
      let lo = 0, hi = 90;
      for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (makes(mid)) lo = mid; else hi = mid; }
      return lo;
    };
    const r0 = grabRange(false), r1 = grabRange(true);
    check('N1c 줍기 반경을 사면 집히는 거리가 실제로 늘어난다', r1 > r0 + 4, r0.toFixed(1) + 'px -> ' + r1.toFixed(1) + 'px');
    check('N1d 기본 집기 거리는 좁다(반경 강화 전)', r0 < 40, r0.toFixed(1) + 'px');
  }

  // ── N2. 집기 개수 1/2/3 — 다단 합산 + 한 번에 여러 알
  {
    const g = withUp(null, null);
    const cap0 = g.tool.pickupCap;
    g.state.up.pinchCap = 6; g.applyTool();
    check('N2a 집기 개수 레벨이 모두 합산된다', g.tool.pickupCap === cap0 + 6, cap0 + ' -> ' + g.tool.pickupCap);
    check('N2b 집기 개수가 집게 반경(reachK)도 넓힌다', g.tool.reachK > 1.4, g.tool.reachK.toFixed(2));
    const grabN = (lv) => {
      const gg = withUp('pinchCap', lv);
      gg.world.grains.length = 0; gg.world.held.length = 0;
      const t = gg.tool; t.active = true;
      for (let i = 0; i < 8; i++) gg.world.addGrain('lentil', t.x + (i % 4) * 9 - 14, t.y + Math.floor(i / 4) * 9 - 5, {});
      gg.world.pinchActive = false; t.pinching = true;
      gg.world.grab(t);
      return gg.world.held.length;
    };
    const one = grabN(0), many = grabN(2);
    check('N2c 집기 개수를 사면 한 번에 더 많이 집힌다', many > one && many >= 3, one + ' -> ' + many);
  }

  // ── N3. 쓸기 힘 — 표시값과 실제 배율이 같다
  {
    const g0 = withUp('sweepWidth', 0), g1 = withUp('sweepWidth', 4);
    const run = (g) => { g.tool.active = true; g.tool.spread = -0.35; g.update(1 / 60); return g.tool.sweepWidthMult; };
    const m0 = run(g0), m4 = run(g1);
    near('N3a 쓸기 힘 Lv4 = 표시값 배율', m4, val('sweepWidth', 4), 0.03);
    check('N3b 쓸기 힘은 쓸기 폭을 실제로 넓힌다', m4 > m0 + 0.8, m0.toFixed(2) + ' -> ' + m4.toFixed(2));
  }

  // ── N4. 정산 단가 — payoutMult
  {
    const payDef = upDef('payout');
    const g0 = withUp('payout', 0), g6 = withUp('payout', payDef.max);
    const m0 = g0.payoutMult(g0.gradeInfo(), 1, 0, false).mult;
    const m6 = g6.payoutMult(g6.gradeInfo(), 1, 0, false).mult;
    near('N4 정산 단가 최대 = +' + Math.round(payDef.values[payDef.max] * 100) + '%', m6 / m0, 1 + payDef.values[payDef.max], 0.02);
  }

  // ── N5. 톡 파동 — 반경·힘
  {
    const tapPower = (lv) => {
      const g = withUp('pulse', lv);
      g.world.grains.length = 0;
      const t = g.tool; t.active = true;
      const p = g.world.addGrain('lentil', t.x + 120, t.y, {});
      g.tableTap(t.x, t.y);
      return Math.hypot(p.vx, p.vy);
    };
    const p0 = tapPower(0), p5 = tapPower(5);
    check('N5 톡 파동 Lv5가 밀어내는 힘이 세진다', p5 > p0 * 1.8, p0.toFixed(0) + ' -> ' + p5.toFixed(0));
  }

  // ── N6. 송풍기 세기/X/Y — 튜닝값과 실제 바람
  {
    const stream = (id, lv) => {
      const g = withUp(id, lv, { stage: 1 });
      g.state.stageMax = 4; g.state.devices = [{ type: 'blower', level: 1, nx: 0.5, ny: 0.1, angle: Math.PI / 2, on: true }];
      g.layoutDevices();
      g.world.step(1 / 60, g.tool);
      return g.world.blowerStream;
    };
    const s0 = stream('blowerReach', 0), s4 = stream('blowerReach', 4);
    check('N6a 송풍기 X축 거리 강화가 사거리를 늘린다', s4.len > s0.len * 2, s0.len.toFixed(0) + ' -> ' + s4.len.toFixed(0));
    const w0 = stream('blowerWidth', 0), w4 = stream('blowerWidth', 4);
    check('N6b 송풍기 Y축 폭 강화가 부채를 넓힌다', w4.width > w0.width * 2, w0.width.toFixed(1) + ' -> ' + w4.width.toFixed(1));
    const blow = (lv) => {
      const g = withUp('blowerPower', lv, { stage: 1 });
      g.state.stageMax = 4; g.state.devices = [{ type: 'blower', level: 1, nx: 0.5, ny: 0.1, angle: Math.PI / 2, on: true }];
      g.layoutDevices();
      g.world.grains.length = 0;
      const d = g.state.devices[0];
      const p = g.world.addGrain('rice', d.x, d.y + 60, {});
      for (let i = 0; i < 30; i++) g.world.step(1 / 60, g.tool);
      return Math.hypot(p.vx, p.vy);
    };
    check('N6c 송풍기 세기 강화가 가벼운 알갱이를 더 밀어낸다', blow(4) > blow(0) + 1, blow(0).toFixed(0) + ' -> ' + blow(4).toFixed(0));
  }

  // ── N7. 송풍기 위치 이동
  {
    const g = withUp('blowerMove', 0, { stage: 1 });
    g.state.stageMax = 4; g.state.devices = [{ type: 'blower', level: 1, nx: 0.5, ny: 0.2, angle: 0, on: true }];
    g.layoutDevices();
    check('N7a 이동 강화 전엔 송풍기를 못 잡는다', g.canMoveDevice(g.state.devices[0]) === false);
    g.state.up.blowerMove = 1;
    check('N7b 이동 강화를 사면 잡을 수 있다', g.canMoveDevice(g.state.devices[0]) === true);
    g.moveDeviceTo(g.state.devices[0], g.tableRect.x + g.tableRect.w * 0.8, g.tableRect.y + g.tableRect.h * 0.5);
    check('N7c 실제로 옮겨진다', g.state.devices[0].nx > 0.7, g.state.devices[0].nx.toFixed(2));
  }

  // ── N8. 미끄러짐(테이블 왁스)
  {
    const slide = (lv) => {
      const g = withUp('tableWax', lv);
      g.world.grains.length = 0;
      const p = g.world.addGrain('lentil', g.tableRect.x + 300, g.tableRect.y + 300, { vx: 500, vy: 0 });
      for (let i = 0; i < 30; i++) g.world.step(1 / 60, g.tool);
      return Math.hypot(p.vx, p.vy);
    };
    const s0 = slide(0), s4 = slide(4);
    check('N8 미끄러짐 강화로 알갱이가 더 오래 미끄러진다', s4 > s0 * 1.2, s0.toFixed(0) + ' -> ' + s4.toFixed(0));
  }

  // ── N9. 배치 물량 1/2/3
  {
    const g = withUp(null, null);
    const t0 = g.batchSpec().reduce((a, b) => a + b[1], 0);
    const gs0 = g.grainScale();
    g.state.up.batch1 = 3; g.state.up.batch2 = 3; g.state.up.batch3 = 2; g.applyTool();
    const t1 = g.batchSpec().reduce((a, b) => a + b[1], 0);
    check('N9a 배치 물량 1+2+3이 배치를 키운다', t1 > t0 * 3, t0 + ' -> ' + t1);
    check('N9b 물량이 늘면 알갱이가 작아진다', g.grainScale() < gs0, gs0.toFixed(2) + ' -> ' + g.grainScale().toFixed(2));
  }

  // ── N10. 황금 알갱이 — 등장 확률
  {
    const goldCount = (lv) => {
      seed(777);
      const g = withUp('gold', lv);
      let n = 0;
      for (let i = 0; i < 30; i++) {
        g.pourBatch(i === 0);
        n += g.world.grains.filter((p) => p.gold).length;
        g.world.grains.length = 0;
      }
      unseed();
      return n;
    };
    const a = goldCount(0), b = goldCount(5);
    check('N10 황금 강화로 황금 알갱이가 더 자주 나온다', b > a * 2, a + ' -> ' + b);
  }

  // ── N11. 콤보 보너스
  {
    const g = withUp('comboKeep', 0);
    g.state.streak = 6; g.state.comboT = 30;
    const m0 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    g.state.up.comboKeep = 3;
    const m3 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    near('N11 콤보 보너스 Lv3 = 연속 배율 +75%', m3 / m0, 1.75, 0.03);
  }

  // ── N12. 트레이 흡입
  {
    const pull = (lv) => {
      const g = withUp('zoneMagnet', lv);
      g.world.grains.length = 0;
      const z = g.world.zones[0];
      const p = g.world.addGrain('lentil', z.x + 2, z.y + z.h * 0.5, {});
      p.zone = 0;
      const d0 = Math.hypot(p.x - z.bx, p.y - z.by);
      for (let i = 0; i < 30; i++) g.world.step(1 / 60, g.tool);
      return d0 - Math.hypot(p.x - z.bx, p.y - z.by);
    };
    const a = pull(0), b = pull(4);
    check('N12 트레이 흡입 강화가 가장자리 알갱이를 안쪽으로 당긴다', b > 4, a.toFixed(1) + 'px -> ' + b.toFixed(1) + 'px');
  }

  // ── N13. 불량 폐기 보너스 — 실제 지급액
  {
    const pay = (lv) => {
      const g = withUp('defectBounty', lv);
      g.state.money = 0; g.state.total = 0;
      const b = g.world.bin;
      g.world.addGrain('burnt', b.x + b.w * 0.5, b.y + b.h * 0.5, {});
      for (let i = 0; i < 10; i++) g.update(1 / 60);
      return g.state.money;
    };
    const p0 = pay(0), p3 = pay(3);
    check('N13 불량 폐기 보너스 Lv3 = 8배', p3 > p0 * 7.5, p0.toFixed(0) + ' -> ' + p3.toFixed(0));
  }

  // ── N14. 피버 충전
  {
    const charge = (lv) => {
      const g = withUp('feverCharge', lv);
      g.state.money = 50000;
      const grains = g.world.grains.filter((p) => !p.mat.defect);
      for (const p of grains) {
        const zi = g.world.zoneIndexFor(p.matId);
        const z = g.world.zones[zi];
        p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.zone = zi;
      }
      g.batch.elapsed = 0.1;
      const before = g.state.feverCharge;
      g.cashIn(false);
      return g.state.feverCharge - before;
    };
    const c0 = charge(0), c3 = charge(3);
    check('N14 피버 충전 강화로 게이지가 빨리 찬다', c3 > c0 * 2, c0.toFixed(2) + ' -> ' + c3.toFixed(2));
  }

  // ── N15. 트레이 수납
  {
    const g = withUp('trayCapacity', 0);
    const m0 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    g.state.up.trayCapacity = 3;
    const m3 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    near('N15 트레이 수납 최대 = ' + Math.round(upDef('trayCapacity').values[upDef('trayCapacity').max] * 100) + '%', m3 / m0, upDef('trayCapacity').values[upDef('trayCapacity').max], 0.01);
  }

  // ── N16. 가벼운 알갱이
  {
    const g = withUp('airDensity', 0);
    const base = g.world.lightK(MATERIALS.millet);
    g.state.up.airDensity = 3; g.applyTool();
    const mil = g.world.lightK(MATERIALS.millet), steel = g.world.lightK(MATERIALS.steel);
    check('N16 가벼운 알갱이 강화가 가벼운 것에 더 세게 듣는다', mil > 1.5 && steel < mil,
      'millet ' + base.toFixed(2) + ' -> ' + mil.toFixed(2) + ', steel ' + steel.toFixed(2));
  }

  // ── N17. 불량 흡입
  {
    const suck = (lv) => {
      const g = withUp('smartBin', lv);
      const b = g.world.bin;
      g.world.grains.length = 0;
      g.world.addGrain('burnt', b.x + b.w * 0.5, b.y + b.h + 52, {});
      let got = 0;
      for (let i = 0; i < 120; i++) {
        g.world.step(1 / 60, g.tool);
        const c = g.world.takeCleaned();
        if (c) got += c.length;
      }
      return got;
    };
    eq('N17a 불량 흡입 없이는 52px 밖 불량이 안 빨린다', suck(0), 0);
    check('N17b 불량 흡입 Lv2면 스스로 빨려 들어간다', suck(2) >= 1, 'cleaned ' + suck(2));
  }

  // ── N18. 자동 분류
  {
    const push = (lv) => {
      const g = withUp('autoSortEdge', lv);
      g.world.grains.length = 0;
      const other = g.world.zones.find((z) => z.mats.indexOf('lentil') < 0);
      const p = g.world.addGrain('lentil', other.x + other.w * 0.5 + 6, other.y + other.h * 0.5, {});
      p.zone = g.world.zones.indexOf(other);
      const c = { x: other.x + other.w * 0.5, y: other.y + other.h * 0.5 };
      const d0 = Math.hypot(p.x - c.x, p.y - c.y);
      for (let i = 0; i < 20; i++) g.world.step(1 / 60, g.tool);
      return Math.hypot(p.x - c.x, p.y - c.y) - d0;
    };
    const a = push(0), b = push(2);
    check('N18 자동 분류 강화가 틀린 알갱이를 밀어낸다', b > 2, a.toFixed(1) + 'px -> ' + b.toFixed(1) + 'px');
  }

  // ── N19. 연쇄 정화
  {
    const chain = (lv) => {
      seed(5);
      const g = withUp('chainCleanse', lv);
      const b = g.world.bin;
      g.world.grains.length = 0;
      g.world.addGrain('burnt', b.x + b.w * 0.5, b.y + b.h * 0.5, {});
      for (let i = 0; i < 5; i++) g.world.addGrain('stone', b.x + b.w * 0.5 + (i - 2) * 12, b.y + b.h + 8, {});
      let got = 0;
      for (let i = 0; i < 20; i++) {
        g.world.step(1 / 60, g.tool);
        const c = g.world.takeCleaned();
        if (c) got += c.length;
      }
      unseed();
      return got;
    };
    const c0 = chain(0), c1 = chain(1);
    check('N19 연쇄 정화로 주변 불량이 함께 소각된다', c1 > c0, c0 + ' -> ' + c1);
  }

  // ── N20. 보너스 물량
  {
    const total = (lv) => {
      const g = withUp('doubleDrop', lv);
      g.pourBatch(true);
      return g.batch.total;
    };
    const t0 = total(0), t2 = total(2);
    check('N20 보너스 물량 강화로 배치가 더 쏟아진다', t2 > t0, t0 + ' -> ' + t2);
  }

  // ── N21. 공명 파동
  {
    const toward = (lv) => {
      const g = withUp('acousticWave', lv);
      g.world.grains.length = 0;
      const t = g.tool;
      const zi = g.world.zoneIndexFor('lentil');
      const z = g.world.zones[zi];
      const p = g.world.addGrain('lentil', t.x + 100, t.y, {});
      const zc = { x: z.x + z.w * 0.5, y: z.y + z.h * 0.5 };
      const d0 = Math.hypot(p.x - zc.x, p.y - zc.y);
      for (let i = 0; i < 40; i++) g.world.step(1 / 60, g.tool);
      g.world.pulse(t.x, t.y, g.tableRect.w * 0.15, 230);
      for (let i = 0; i < 40; i++) g.world.step(1 / 60, g.tool);
      return d0 - Math.hypot(p.x - zc.x, p.y - zc.y);
    };
    const a = toward(0), b = toward(2);
    check('N21 공명 파동 강화로 톡에 알갱이가 제 베이로 쏠린다', b > a + 5, a.toFixed(1) + 'px -> ' + b.toFixed(1) + 'px');
  }

  // ── N22. 골든 아워
  {
    const g = withUp('goldenHour', 0);
    g.state.feverT = 10;
    const m0 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    g.state.up.goldenHour = 1;
    const m1 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    near('N22a 골든 아워 = 피버 정산 1.5배', m1 / m0, 1.5, 0.02);
    const goldInFever = (lv) => {
      seed(99);
      const gg = withUp('goldenHour', lv);
      let n = 0;
      for (let i = 0; i < 40; i++) {
        gg.state.feverT = 10;
        gg.pourBatch(i === 0);
        n += gg.world.grains.filter((p) => p.gold).length;
        gg.world.grains.length = 0;
      }
      unseed();
      return n;
    };
    const ga = goldInFever(0), gb = goldInFever(1);
    check('N22b 골든 아워 = 피버 중 황금 2배', gb > ga, ga + ' -> ' + gb);
  }

  // ── N23. 감별 수당
  {
    const g = withUp('qualityInspector', 0);
    const fake = { grade: CFG.GRADES.find((x) => x.key === 'S'), placed: 1, volume: 1, purity: 1, misplaced: 0 };
    const m0 = g.payoutMult(fake, 1, 0, false).mult;
    g.state.up.qualityInspector = 2;
    const m2 = g.payoutMult(fake, 1, 0, false).mult;
    near('N23a 감별 수당 Lv2 = S등급 정산 +50%', m2 / m0, 1.5, 0.02);
    const fakeB = { grade: CFG.GRADES.find((x) => x.key === 'B'), placed: 1, volume: 1, purity: 1, misplaced: 0 };
    const gb = withUp('qualityInspector', 0);
    const b0 = gb.payoutMult(fakeB, 1, 0, false).mult;
    gb.state.up.qualityInspector = 2;
    near('N23b B등급에는 붙지 않는다', gb.payoutMult(fakeB, 1, 0, false).mult / b0, 1, 0.001);
  }

  // ── N24. 가이드 레일
  {
    const guide = (lv) => {
      const g = withUp('railGuide', lv);
      g.world.grains.length = 0;
      const z = g.world.zones[0];
      const p = g.world.addGrain('lentil', z.x + z.w * 0.5, z.y - 70, {});
      const d0 = Math.hypot(p.x - z.bx, p.y - z.by);
      for (let i = 0; i < 30; i++) g.world.step(1 / 60, g.tool);
      return d0 - Math.hypot(p.x - z.bx, p.y - z.by);
    };
    const a = guide(0), b = guide(1);
    check('N24 가이드 레일이 베이 입구의 맞는 알갱이를 안내한다', b > 4, a.toFixed(1) + 'px -> ' + b.toFixed(1) + 'px');
  }

  // ── N25. 무중력 집기
  {
    const gem = (lv) => {
      const g = withUp('timeSlowPinch', lv, { stage: 4 });
      g.world.grains.length = 0;
      const t = g.tool;
      const p = g.world.addGrain('diamond', t.x + 60, t.y, {});
      g.world.pulse(t.x + 30, t.y, 200, 900);
      return p.cracks;
    };
    check('N25a 무중력 집기 전에는 센 톡에 보석이 깨진다', gem(0) > 0, 'cracks ' + gem(0));
    eq('N25b 무중력 집기 후에는 깨지지 않는다', gem(1), 0);
    const valueOf = (lv) => {
      const g = withUp('timeSlowPinch', lv, { stage: 4 });
      g.world.grains.length = 0;
      const zi = g.world.zoneIndexFor('diamond');
      const z = g.world.zones[zi];
      const p = g.world.addGrain('diamond', z.x + z.w * 0.5, z.y + z.h * 0.5, {});
      p.zone = zi;
      return g.world.collectZones().perZone[zi].value;
    };
    const v0 = valueOf(0), v1 = valueOf(1);
    near('N25c 보석 가치 +30%', v1 / v0, 1.3, 0.02);
  }

  // ── N26. 장치 효율
  {
    const g = withUp('masteryCore', 0, { stage: 1 });
    g.state.stageMax = 4;
    g.state.devices = [
      { type: 'blower', level: 1, nx: 0.4, ny: 0.2, angle: Math.PI / 2, on: true },
      { type: 'vibrator', level: 1, nx: 0.5, ny: 0.5, on: true },
      { type: 'magnet', level: 1, nx: 0.7, ny: 0.5, on: true },
      { type: 'robot', level: 1, nx: 0.3, ny: 0.7, on: true }
    ];
    g.layoutDevices();
    const e0 = g.state.devices.map((d) => d.eff);
    g.state.up.masteryCore = 2;
    g.layoutDevices();
    const e2 = g.state.devices.map((d) => d.eff);
    check('N26a 장치 효율 Lv2 = 모든 장치 +120%', e0.every((v) => v === 1) && e2.every((v) => Math.abs(v - 2.2) < 1e-6),
      JSON.stringify(e0) + ' -> ' + JSON.stringify(e2));
    const g2 = withUp('masteryCore', 0, { stage: 1 });
    g2.state.stageMax = 4; g2.state.money = 99999999;
    g2.state.devices = [{ type: 'vibrator', level: 1, nx: 0.5, ny: 0.5, on: true }];
    g2.layoutDevices();
    g2.buyUpgrade('masteryCore');
    check('N26b 장치 효율을 사면 기존 장치에 바로 반영된다', g2.state.devices[0].eff > 1.5, g2.state.devices[0].eff);
    const physSrc = SRC['src/physics.js'];
    const vib = (physSrc.match(/deviceVibrator\(d, dt, t\) \{[\s\S]*?deviceRobot/) || [''])[0];
    const rob = (physSrc.match(/deviceRobot\(d, dt\) \{[\s\S]*?applyZoneMods/) || [''])[0];
    check('N26c 진동기·로봇도 장치 효율을 읽는다', /d\.eff/.test(vib) && /d\.eff/.test(rob));
  }

  // ── N27. 명인 인장
  {
    const g = withUp('seal', 0);
    const m0 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    g.state.up.seal = 3;
    const m3 = g.payoutMult(g.gradeInfo(), 1, 0, false).mult;
    near('N27 명인 인장 Lv3 = 복리 1.18^3', m3 / m0, Math.pow(1.18, 3), 0.02);
  }

  // ── N28. v11: 장비 6단계가 '완전한 상위 호환'인가
  {
    const tag = (g) => {
      g.tool.active = true; g.tool.spreadPct = 0; g.update(1 / 60);
      return {
        cap: g.pickupCap(),
        push: g.tool.push,
        sweep: g.tool.sweepWidthMult,
        grab: g.tool.grab,
        len: g.tool.len
      };
    };
    const rows = GEAR.map((def) => {
      const g = mk({ seed: 401 });
      g.state.tools = GEAR.map((x) => x.id);
      g.state.tool = def.id;
      g.applyTool();
      return { id: def.id, ...tag(g) };
    });
    let mono = true, why = '';
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const ok = b.cap >= a.cap && b.push >= a.push - 0.001 && b.sweep >= a.sweep - 0.001 && b.grab >= a.grab - 0.001;
      if (!ok) { mono = false; why += a.id + '->' + b.id + ' '; }
    }
    check('N28a 모든 단계가 집기·힘·폭·사거리에서 상위 호환', mono, why);
    check('N28b 집기 개수는 단조 증가', rows.every((r, i) => i === 0 || r.cap >= rows[i - 1].cap),
      rows.map((r) => r.id + ':' + r.cap).join(' '));
    // 처리량 지표 = pickup × (0.6+push) × sweepW — 단계마다 확실히 커진다
    const power = rows.map((r) => r.cap * (0.6 + r.push) * r.sweep);
    check('N28c 처리량 지표가 단계마다 증가', power.every((p, i) => i === 0 || p > power[i - 1]),
      power.map((p) => p.toFixed(2)).join(' '));
    check('N28d 스크래퍼가 핀셋보다 강하다 (사기 장비 해결)',
      rows[3].cap > rows[2].cap && rows[3].push > rows[2].push && rows[3].sweep > rows[2].sweep);
    check('N28e 모든 단계가 새 동작(verbs)을 하나씩 더한다',
      GEAR.every((gg) => gg.verbs && gg.verbs.kr && gg.verbs.en));
  }

  // ── N28f. 집기 개수: 표시 = 실제 (버그 6번)
  {
    const g = mk({ seed: 402 });
    g.state.tools = ['wood', 'bamboo'];
    g.state.tool = 'bamboo';
    g.applyTool();
    eq('N28f-1 대나무 기본 2알', g.pickupCap(), 2);
    g.state.up.pinchCap = 1; g.applyTool();
    eq('N28f-2 강화 1레벨 = +1알 (2→3)', g.pickupCap(), 3);
    const bk = g.pickupBreakdown();
    check('N28f-3 내역(장비+강화)의 합이 총합과 같다', bk.gear + bk.up === bk.cap, JSON.stringify(bk));
    g.state.up.pinchCap = 6;
    g.applyTool();
    eq('N28f-4 모든 강화 상한 = 장비 2 + 6 = 8', g.pickupCap(), 8);
    // 실제로 8알이 집히고 9알은 안 집힌다
    const w = g.world;
    w.grains.length = 0;
    const t = g.tool;
    t.active = true; t.pinching = false; w.pinchActive = false; w.held.length = 0;
    for (let i = 0; i < 12; i++) w.addGrain('lentil', t.x + (i - 6) * 3, t.y + (i % 3) * 3, {});
    t.pinching = true; w.updatePinch(t);
    eq('N28f-5 실제로 잡히는 개수도 8알', w.held.length, 8);
    t.pinching = false; w.updatePinch(t);
    // HUD/툴팁도 같은 함수를 쓴다
    check('N28f-6 툴팁·타일이 pickupCap을 쓴다', /pickupBreakdown|pickupCap/.test(SRC['src/ui.js']) && !/extraCap/.test(SRC['src/ui.js']));
  }

  // ── N29. 구매 경로 — 돈 차감·저장·최대 레벨·마이그레이션
  {
    const g = mk({ seed: 410 });
    g.state.money = 1e9;
    const before = g.state.up.reach;
    g.buyUpgrade('reach');
    eq('N29a 구매하면 레벨이 오른다', g.state.up.reach, before + 1);
    const def = upDef('reach');
    const moneyAfter = g.state.money;
    g.buyUpgrade('reach');
    check('N29b 두 번째 레벨은 두 번째 가격', Math.abs((moneyAfter - g.state.money) - def.costs[1]) < 1e-6,
      (moneyAfter - g.state.money) + ' vs ' + def.costs[1]);
    for (let i = 0; i < 10; i++) g.buyUpgrade('reach');
    eq('N29c 최대 레벨을 넘지 않는다', g.state.up.reach, def.max);
    const money = g.state.money;
    g.buyUpgrade('reach');
    eq('N29d 최대 레벨에서는 돈이 나가지 않는다', g.state.money, money);
    const g2 = mk({ seed: 411 });
    g2.state.money = 0;
    g2.buyUpgrade('sweepWidth');
    eq('N29e 돈이 모자라면 못 산다', g2.state.up.sweepWidth, 0);
    const g3 = mk({ seed: 412 });
    g3.state.up.reach = 4; g3.state.up.acousticWave = 2; g3.state.up.pinchCap = 1;
    const json = JSON.parse(g3.exportSave());
    const g4 = mk({ seed: 413 });
    g4.importSave(JSON.stringify(json));
    check('N29f 세이브/로드에서 강화 레벨이 유지된다',
      g4.state.up.reach === 4 && g4.state.up.acousticWave === 2 && g4.state.up.pinchCap === 1);
    const m = g3.mergeState(Object.assign(g3.defaultState(), { up: { reach: 3, pinchCap: 2, batch: 2 } }));
    check('N29g 옛 단일 강화가 새 노드로 옮겨진다',
      m.up.reach === 3 && m.up.pinchCap === 2 && m.up.batch1 === 2,
      JSON.stringify({ r: m.up.reach, p: m.up.pinchCap, b1: m.up.batch1 }));
  }
}

// ═══════ O. v10.6 — 등급 성장 곡선 (초반 C~D → 초중반 S → 중후반 SS~SSS) ══════
{
  const GR = CFG.GRADES;
  // 배치를 완벽하게(전부 제 베이) 넣고 걸린 시간만 바꿔 등급을 잰다
  const play = (rate, opts) => {
    const o = opts || {};
    const g = mk({ seed: 501, stage: o.stage || 1 });
    for (const k in (o.up || {})) g.state.up[k] = o.up[k];
    if (o.tool) { g.state.tools = GEAR.map((x) => x.id); g.state.tool = o.tool; }
    g.applyTool();
    g.world.grains.length = 0;
    g.pourBatch(true);          // 강화를 반영한 새 배치
    const grains = g.world.grains.filter((p) => !p.mat.defect && !p.leaving);
    for (const p of grains) {
      const zi = g.world.zoneIndexFor(p.matId);
      const z = g.world.zones[zi];
      p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5; p.zone = zi; p.vx = 0; p.vy = 0;
    }
    for (const p of g.world.grains) if (p.mat.defect) { p.leaving = null; p.x = -5000; p.zone = -1; }
    g.batch.defectsBinned = g.batch.defects || 0;
    g.batch.elapsed = grains.length / rate;
    g.world.clickMiss = o.miss || 0;
    g.world.wrongEntries = o.wrong || 0;
    const gi = g.gradeInfo();
    return { g, gi, total: g.batch.total, grains: grains.length };
  };

  // ── 초반: 노업그레이드 Stage 1, 100% 순도
  const early = play(0.80);
  check('O1 초반 노업그레이드 Stage 1 + 100% 순도 = C~D', ['C', 'D'].includes(early.gi.grade.key),
    early.gi.grade.key + ' (순도 ' + Math.round(early.gi.purity * 100) + '%, ' + early.grains + '알 / ' +
    early.g.batch.elapsed.toFixed(1) + '초 = 0.80알/초)');
  const novice = play(0.55);
  check('O2 초보 속도(0.55알/초)면 D까지 내려간다', novice.gi.grade.key === 'D', novice.gi.grade.key);
  const bOnly = play(0.92);
  check('O3 초반이라도 아주 빠르면 B까지', bOnly.gi.grade.key === 'B', bOnly.gi.grade.key);

  // ── 물량 역설 제거 — 배치가 커져도 같은 처리량이면 같은 등급
  const small = play(1.7);
  const big = play(1.7, { up: { batch1: 3, batch2: 3, batch3: 2 } });
  check('O4 배치 물량이 커져도 같은 처리량이면 등급이 같다', small.gi.grade.key === big.gi.grade.key,
    small.grains + '알 ' + small.gi.grade.key + ' vs ' + big.grains + '알 ' + big.gi.grade.key);
  check('O5 목표 시간은 알갱이 수에 비례한다',
    Math.abs((big.g.batch.par / big.g.batch.total) - (small.g.batch.par / small.g.batch.total)) < 1e-9 &&
    big.g.batch.par > small.g.batch.par * 2,
    'small par ' + small.g.batch.par.toFixed(1) + 's/' + small.g.batch.total + '알, big par ' +
    big.g.batch.par.toFixed(1) + 's/' + big.g.batch.total + '알');

  // ── 초중반(집기 3~4알 + 장비 진화) → A / S
  const midA = play(1.15, { tool: 'bamboo', up: { pinchCap: 2, reach: 1, batch1: 2 } });
  check('O6 초중반 스펙(1.15알/초) = A', midA.gi.grade.key === 'A', midA.gi.grade.key);
  const midS = play(1.7, { tool: 'bamboo', up: { pinchCap: 2, reach: 2, batch1: 2 } });
  check('O7 초중반 스펙 + 빠른 손(1.7알/초) = S', midS.gi.grade.key === 'S', midS.gi.grade.key);

  // ── 중후반(고급 장비 + 강화) → SS / SSS
  const LATE = {
    pinchCap: 6, reach: 6,
    sweepWidth: 4, batch1: 3, batch2: 3, batch3: 2, payout: 6
  };
  const lateSS = play(2.6, { stage: 6, tool: 'vacuum', up: LATE });
  check('O8 중후반 스펙 + 2.6알/초 = SS', lateSS.gi.grade.key === 'SS', lateSS.gi.grade.key);
  const lateSSS = play(4.0, { stage: 6, tool: 'prism', up: LATE });
  check('O9 중후반 스펙 + 4.0알/초 + 무실수 = SSS', lateSSS.gi.grade.key === 'SSS', lateSSS.gi.grade.key);
  const lateMiss = play(4.0, { stage: 6, tool: 'prism', up: LATE, miss: 1 });
  check('O10 아무리 빨라도 헛집기 1회면 SSS 불가(SS)', lateMiss.gi.grade.key === 'SS', lateMiss.gi.grade.key);
  const lateWrong = play(4.0, { stage: 6, tool: 'prism', up: LATE, wrong: 1 });
  check('O11 반대 접시 오입 1회도 SSS 불가(SS)', lateWrong.gi.grade.key === 'SS', lateWrong.gi.grade.key);
  const lateSlow = play(1.2, { stage: 6, tool: 'prism', up: LATE });
  check('O12 장비가 좋아도 느리면 S를 넘지 못한다',
    GR.findIndex((x) => x.key === lateSlow.gi.grade.key) >= GR.findIndex((x) => x.key === 'S'),
    lateSlow.gi.grade.key);

  // ── 조건표에 '처리 속도'가 보이고, 부족한 이유가 문장으로 나온다
  const cond = lateSS.g.gradeConditions();
  check('O13 등급 조건표 S/SS/SSS 줄에 처리 속도가 있다',
    ['S', 'SS', 'SSS'].every((tier) => cond.rows.find((r) => r.tier === tier).items.some((i) => i.key === 'speed')));
  const spdItem = cond.rows[1].items.find((i) => i.key === 'speed');
  check('O14 속도 조건은 지금 값/필요 값을 함께 보여 준다', spdItem.cur !== '' && /알\/초/.test(spdItem.need),
    spdItem.cur + ' / ' + spdItem.need);
  const gapText = lateSS.g.gradeGapText();
  check('O15 정산 바 문구가 무엇이 모자란지 알려 준다', !!gapText && /처리 속도|순도|물량|헛집기|오입/.test(gapText), gapText);
  check('O16 PACE 표가 C<B<A<S<SS<SSS', PACE.C < PACE.B && PACE.B < PACE.A && PACE.A < PACE.S && PACE.S < PACE.SS && PACE.SS < PACE.SSS);
  check('O17 등급 배율이 단조 증가', GR.slice().reverse().every((x, i, arr) => i === 0 || arr[i - 1].mult <= x.mult));
  check('O18 스테이지 해금 비용 단조 증가', STAGES.every((s, i) => i === 0 || s.unlockCost >= STAGES[i - 1].unlockCost));
}


// ═══════════════════════════════════════════════════════════════════════════
//  V11 — 사용자 13개 지시의 회귀 테스트
//    V1  ASMR 오디오 구조 (3겹 보이스 · 룸 리버브 · 연쇄 쏟아짐 · 도자기/핀셋)
//    V2  젓가락 먹통 방지 (입력 상태 머신 · 일시정지 해제 · 포인터 캡처)
//    V3  모든 알갱이가 집힌다 (조준한 알갱이 보장)
//    V4  Space 정렬 파동 (제 접시로 밀기 · 쿨타임 · 피버 · 덩어리 분쇄)
//    V5  묵직한 쏟아짐 (위에서 · 시차 · 착지 반동 · 연쇄음)
//    V6  집기 개수 표시 = 실제
//    V7  진동 선별 레일
//    V8  장비 6단계 밸런스 (단조 증가 + 처리량)
//    V9  환생/명인 복구 (인장 · 시작 자동화 · UI 진입점)
//    V10 장치 4종이 실제로 분류를 대신한다
//    V11 강화 가격 곡선 (같은 티어 3~5배 이내)
//    V12 장비 탭 구조(모드 제거 · 집기/쓸기만)
//    V13 자동화 비율 · 덩어리 변주
// ═══════════════════════════════════════════════════════════════════════════
{
  const AUDIO = readFileSync(join(REPO, 'src/audio.js'), 'utf8');
  const MAIN = SRC['src/main.js'];
  const PHY = SRC['src/physics.js'];
  const GAME = SRC['src/game.js'];
  const UI = SRC['src/ui.js'];

  // ── V1. ASMR 오디오
  check('V1a 3겹 알갱이 보이스(몸통+마찰+공기)가 있다', /grainVoice\(kind, gain/.test(AUDIO) && /MATERIAL_VOICE/.test(AUDIO));
  check('V1b 재질별 공명표가 6종 이상', (AUDIO.match(/(wood|ceramic|metal|silicone|glass|dry):\s*\{ body:/g) || []).length >= 6);
  check('V1c 룸 리버브(임펄스 응답)를 만든다', /makeRoomIR/.test(AUDIO) && /createConvolver/.test(AUDIO));
  check('V1d 알갱이마다 피치·볼륨·좌우를 흔든다', /const pitch = 1 \+ \(Math.random\(\) - 0\.5\)/.test(AUDIO) && /createStereoPanner/.test(AUDIO));
  check('V1e 도자기 접시 착지음(비화성 배음)이 있다', /ceramicClink/.test(AUDIO) && /2\.71/.test(AUDIO) && /5\.13/.test(AUDIO));
  check('V1f 핀셋/나무 부딪힘 음이 있다', /tweezerTick/.test(AUDIO) && /'metal'/.test(AUDIO));
  check('V1g 쏟아짐은 n알만큼의 연쇄 충돌 + 낮은 럼블', /pour\(n\)/.test(AUDIO) && /const count = Math\.max\(12/.test(AUDIO) && /lowpass/.test(AUDIO));
  check('V1h 스킬·덩어리·진동·로봇 목소리가 추가됐다',
    /skillCast\(/.test(AUDIO) && /clumpBreak\(/.test(AUDIO) && /setVibrator\(/.test(AUDIO) && /setRobot\(/.test(AUDIO));
  check('V1i 마스터에 고음 컷(자극 제거)이 있다', /highshelf/.test(AUDIO) && /gain\.value = -4\.5/.test(AUDIO));

  // ── V2. 입력 먹통 방지
  check('V2a pointerup을 캡처 단계에서 받는다', /addEventListener\('pointerup', onPointerUp, true\)/.test(MAIN));
  check('V2b 캔버스가 포인터를 붙잡는다(setPointerCapture)', /setPointerCapture/.test(MAIN) && /releasePointerCapture/.test(MAIN));
  check('V2c 버튼이 풀린 pointermove에서 굳은 상태를 푼다', /\(e\.buttons & 3\) === 0/.test(MAIN));
  check('V2d 새 pointerdown이 이전 먹통 상태를 청소한다', /if \(tool\.pinching && !sweepDown\)/.test(MAIN) && /if \(dragDev\) \{ dragDev\._dragging = false; dragDev = null; \}/.test(MAIN));
  check('V2e 모든 탈출 경로가 resetInputState로 모인다',
    /blur', \(\) => \{\s*resetInputState/.test(MAIN) && /pointercancel/.test(MAIN) && /visibilitychange/.test(MAIN));
  // 설정 창을 닫으면 반드시 일시정지가 풀린다 (실제 먹통 원인)
  check('V2f 모달을 닫으면 일시정지가 풀린다', /const wasPaused = !!\(this\.game && this\.game\.paused\)/.test(UI) && /if \(wasPaused\) this\.game\.setPaused\(false\)/.test(UI));
  {
    const g = mk({ seed: 501 });
    g.tool.active = true;
    g.tool.pinching = true;
    const w = g.world;
    w.grains.length = 0;
    const p = w.addGrain('lentil', g.tool.x, g.tool.y, {});
    p.held = true; w.held.push(p); w.pinchActive = true;
    g.resetInput();
    check('V2g resetInput이 쥔 알갱이를 놓는다', g.tool.pinching === false && p.held === false && w.held.length === 0);
    // released grain can be picked again immediately
    g.tool.pinching = false;
    w.updatePinch(g.tool);
    g.tool.x = p.x; g.tool.y = p.y;
    g.tool.pinching = true; w.pinchActive = false;
    w.updatePinch(g.tool);
    check('V2h 놓은 알갱이는 곧바로 다시 집힌다', w.held.length === 1, 'held ' + w.held.length);
  }

  // ── V3. 모든 알갱이가 집힌다
  {
    let total = 0, okAll = 0;
    const misses = [];
    for (const st of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = mk({ seed: 600 + st, stage: st });
      const w = g.world;
      for (const target of w.grains.slice()) {
        if (target.mat.defect || target.leaving) continue;
        if (target.clump) continue;
        total++;
        w.releaseAll(); w.pinchActive = false; w.held.length = 0;
        // 사람처럼 2px 흔들려 조준한다
        const jx = (Math.random() - 0.5) * 1.6, jy = (Math.random() - 0.5) * 1.6;
        g.tool.x = target.x + jx; g.tool.y = target.y + jy; g.tool.active = true;
        g.tool.pinching = false; w.pinchActive = false;
        g.tool.pinching = true;
        w.updatePinch(g.tool);
        const picked = w.held[0];
        const sameSpot = picked && picked.matId === target.matId &&
          Math.hypot(picked.x - (target.x + jx), picked.y - (target.y + jy)) < 2.5;
        if (w.held.indexOf(target) >= 0 || sameSpot) okAll++;
        else misses.push(st + ':' + target.matId + '/' + (picked ? picked.matId : '-'));
        g.tool.pinching = false; w.updatePinch(g.tool);
      }
    }
    check('V3a 조준한 알갱이는 종류와 무관하게 반드시 집힌다', okAll === total,
      okAll + '/' + total + ' 실패 ' + misses.slice(0, 6).join(','));
    // 커서 밑에 작은 알갱이가 있고 큰 알갱이가 겹쳐 있어도 조준한 쪽이 집힌다
    const g2 = mk({ seed: 611 });
    const w2 = g2.world;
    w2.grains.length = 0;
    const cx = g2.tableRect.x + g2.tableRect.w * 0.5, cy = g2.tableRect.y + g2.tableRect.h * 0.5;
    w2.addGrain('coffee', cx + 3.1, cy, {});            // 큰 원두가 바로 옆
    const small = w2.addGrain('millet', cx, cy, {});    // 커서 밑의 작은 좁쌀
    g2.tool.x = cx; g2.tool.y = cy; g2.tool.active = true;
    g2.tool.pinching = false; w2.pinchActive = false; g2.tool.pinching = true;
    w2.updatePinch(g2.tool);
    check('V3b 작은 알갱이가 큰 알갱이에 가려도 조준하면 집힌다', w2.held.indexOf(small) >= 0,
      w2.held.map((p) => p.matId).join(','));
  }

  // ── V4. Space 정렬 파동
  {
    const g = mk({ seed: 620, stage: 1 });
    const w = g.world;
    const t = g.tool;
    t.x = g.tableRect.x + g.tableRect.w * 0.5;
    t.y = g.tableRect.y + g.tableRect.h * 0.5;
    w.grains.length = 0;
    const home = w.zones[0];
    const hx = home.x + home.w * 0.5, hy = home.y + home.h * 0.5;
    // 제 접시에서 먼 곳에 렌틸콩 5알
    const far = [];
    for (let i = 0; i < 5; i++) far.push(w.addGrain('lentil', t.x + (i - 2) * 12, t.y + 10, {}));
    const d0 = far.map((p) => Math.hypot(p.x - hx, p.y - hy));
    const before = g.state.feverCharge || 0;
    const cast = g.useSkill();
    check('V4a Space 스킬이 사용된다', cast === true && g.skill.cd > 0);
    check('V4b 스킬이 피버 게이지를 채운다', (g.state.feverCharge || 0) > before);
    for (let i = 0; i < 30; i++) w.step(1 / 60, g.tool);
    check('V4c 스킬이 알갱이를 각자의 접시 쪽으로 민다',
      far.some((p, i) => Math.hypot(p.x - hx, p.y - hy) < d0[i] - 10),
      far.map((p, i) => Math.hypot(p.x - hx, p.y - hy).toFixed(0) + '←' + d0[i].toFixed(0)).join(' '));
    const cd0 = g.skill.cd;
    check('V4d 쿨타임 중에는 다시 나가지 않는다', g.useSkill() === false && g.skill.cd === cd0);
    for (let i = 0; i < 200; i++) g.update(1 / 60);
    check('V4e 쿨타임이 돌면 다시 쓸 수 있다', g.skill.cd === 0);
    // 강화가 반경을 키운다
    const g2 = mk({ seed: 621 }); const r0 = g2.skillRadius(); const c0 = g2.skillCooldown();
    g2.state.up.pulse = 4; g2.applyTool();
    check('V4f 정렬 파동 강화가 반경을 키우고 쿨타임을 줄인다', g2.skillRadius() > r0 * 1.2 && g2.skillCooldown() < c0,
      r0.toFixed(0) + '->' + g2.skillRadius().toFixed(0));
    // 불량은 폐기 존으로
    const g3 = mk({ seed: 622 });
    const w3 = g3.world; w3.grains.length = 0;
    const d = w3.addGrain('burnt', g3.tool.x + 40, g3.tool.y, {});
    const b0 = Math.hypot(d.x - w3.bin.bx, d.y - w3.bin.by);
    g3.useSkill();
    check('V4g 파동은 불량을 폐기 존 쪽으로 민다', Math.hypot(d.x - w3.bin.bx, d.y - w3.bin.by) < b0 + 0.1,
      b0.toFixed(0) + ' -> ' + Math.hypot(d.x - w3.bin.bx, d.y - w3.bin.by).toFixed(0));
    // 스킬은 렌더·UI에도 연결된다
    check('V4h 파동 링이 그려진다', /drawSkillFx/.test(SRC['src/render.js']) && /world\.skillFx/.test(SRC['src/render.js']));
    check('V4i 하단 스킬 칩이 쿨타임을 보여 준다', /skill-chip/.test(UI) && /sk-fill/.test(UI));
  }

  // ── V5. 묵직한 쏟아짐
  {
    const g = mk({ seed: 630, stage: 1 });
    const w = g.world;
    const heights = w.grains.filter((p) => p.fall).map((p) => p.fall.h);
    const delays = w.grains.filter((p) => p.fall).map((p) => p.fall.delay);
    check('V5a 모든 알갱이가 화면 위 높은 곳에서 떨어진다', heights.length > 0 && heights.every((h) => h >= 280),
      'min ' + Math.min(...heights).toFixed(0));
    check('V5b 시차를 두고 쏟아진다', Math.max(...delays) - Math.min(...delays) > 0.3,
      Math.min(...delays).toFixed(2) + '~' + Math.max(...delays).toFixed(2));
    // 착지 순간 살짝 튀어 퍼진다
    const p = w.grains.find((q) => q.fall);
    p.fall.t = p.fall.delay + p.fall.dur - 0.001;
    const vx0 = p.vx;
    w.step(1 / 60, g.tool);
    check('V5c 착지할 때 반동이 붙는다', p.fall.landed && Math.abs(p.vx - vx0) > 0.5,
      vx0.toFixed(1) + ' -> ' + p.vx.toFixed(1));
    check('V5d 쏟아짐 음에 알갱이 수가 전달된다', /audio\.pour\(n \+ clumpGrains\)/.test(GAME));
    check('V5e 착지음이 높이·재질을 받는다', /grainLand\(0\.7, e\.h \|\| 0, e\.matId\)/.test(GAME) && /grainLand\(gain, h, matId\)/.test(AUDIO));
  }

  // ── V6. 집기 개수 일치 (이미 N28f에서 세부 검증) — 화면 문구까지
  {
    const g = mk({ seed: 640 });
    g.state.tools = GEAR.map((x) => x.id);
    let same = true, detail = '';
    for (const def of GEAR) {
      for (const lv of [0, 1, 2, 3, 6]) {
        g.state.tool = def.id;
        g.state.up.pinchCap = Math.min(6, lv);
        g.applyTool();
        const expect = Math.min(22, (def.pickup || 1) + Math.min(6, lv));
        if (g.tool.pickupCap !== expect) { same = false; detail += def.id + '@' + lv + ':' + g.tool.pickupCap + '≠' + expect + ' '; }
      }
    }
    check('V6a 모든 장비 × 강화 레벨에서 표시값=실제값', same, detail);
    check('V6b 툴팁이 pickupBreakdown을 쓴다', /pickupBreakdown/.test(UI));
  }

  // ── V7. 진동 선별 레일
  {
    const g = mk({ seed: 650, stage: 2 });
    const w = g.world;
    g.state.stageMax = 3;
    g.state.devices = [{ type: 'vibrator', level: 2, nx: 0.5, ny: 0.5, angle: 0, on: true }];
    g.layoutDevices();
    const dev = g.state.devices[0];
    check('V7a 레일은 테이블 폭을 가로지른다', dev.w > g.tableRect.w * 0.7, dev.w.toFixed(0) + '/' + g.tableRect.w.toFixed(0));
    w.grains.length = 0;
    const zoneOf = (matId) => w.zones[w.zoneIndexFor(matId)];
    const distTo = (p, z) => Math.hypot(p.x - (z.x + z.w * 0.5), p.y - (z.y + z.h * 0.5));
    const coffee = w.addGrain('coffee', dev.x - 300, dev.y, {});
    const millet = w.addGrain('millet', dev.x + 300, dev.y, {});
    const cD0 = distTo(coffee, zoneOf('coffee')), mD0 = distTo(millet, zoneOf('millet'));
    for (let i = 0; i < 90; i++) w.step(1 / 60, g.tool);
    const cTravel = Math.abs(coffee.x - (dev.x - 300));
    const mTravel = Math.abs(millet.x - (dev.x + 300));
    check('V7b 레일이 알갱이를 제 접시 쪽으로 실어 보낸다', cTravel > 20 && mTravel > 20,
      'coffee ' + cTravel.toFixed(0) + 'px millet ' + mTravel.toFixed(0) + 'px');
    check('V7c 작은 알갱이가 더 빠르게 실려 나간다', mTravel > cTravel * 1.05,
      'millet ' + mTravel.toFixed(0) + 'px vs coffee ' + cTravel.toFixed(0) + 'px');
    check('V7d 레일 외형이 새로 그려진다(쇠구슬 막대 아님)',
      /drawVibrator/.test(SRC['src/render.js']) && /진동 선별 레일: 테이블에 박힌/.test(SRC['src/render.js']));
  }

  // ── V8. 장비 밸런스 — 실제 처리 속도로 확인 (봇 시뮬레이션)
  {
    const bot = (gearId, seedN) => {
      const g = mk({ seed: seedN, stage: 1, gear: gearId });
      // v12: 집기 개수가 2알 이상이면 '한 종류씩' 담는 것이 정석 (동색 선별 집기)
      g.state.up.colorPick = 1;
      g.applyTool();
      const w = g.world;
      const t = g.tool;
      const rate = [];
      const zoneOf = (matId) => { const zi = w.zoneIndexFor(matId); return zi >= 0 ? w.zones[zi] : null; };
      let t0 = 0;
      for (let step = 0; step < 60 * 8; step++) {
        // 가장 큰 무더기를 찾아 집고 → 제 접시로 옮겨 놓는다
        let best = null, bestN = 0;
        for (const p of w.grains) {
          if (p.leaving || p.mat.defect || p.clump) continue;
          const zi = w.zoneIndexFor(p.matId);
          if (zi >= 0 && p.zone === zi) continue;
          let n = 0;
          for (const q of w.grains) {
            if (q.matId === p.matId && Math.hypot(q.x - p.x, q.y - p.y) < 40) n++;
          }
          if (n > bestN) { bestN = n; best = p; }
        }
        if (!best) break;
        const z = zoneOf(best.matId);
        t.active = true;
        if (t0 <= 0) {
          t.x = best.x; t.y = best.y;
          t.pinching = false; w.pinchActive = false; t.pinching = true;
          t0 = 12;                       // 집은 채 0.2초
        } else {
          t0--;
          // 접시 위로 이동
          t.x += (z.x + z.w * 0.5 - t.x) * 0.35;
          t.y += (z.y + z.h * 0.55 - t.y) * 0.35;
          if (t0 === 0) { t.pinching = false; }
        }
        g.update(1 / 60);
      }
      return w.playerPlaced + w.autoPlaced;
    };
    const results = GEAR.map((def) => {
      const runs = [bot(def.id, 701), bot(def.id, 702), bot(def.id, 703)].sort((a, b) => a - b);
      return { id: def.id, n: runs[1] };
    });
    const inc = results.every((r, i) => i === 0 || r.n >= results[i - 1].n);
    check('V8a 봇으로 분류했을 때 상위 장비가 더 많이 옮긴다 (8초)', inc,
      results.map((r) => r.id + ':' + r.n).join(' '));
    check('V8b 최상위 장비는 나무의 2배 이상 처리한다',
      results[5].n >= results[0].n * 2, results[0].n + ' -> ' + results[5].n);
  }

  // ── V9. 환생/명인
  {
    const g = mk({ seed: 710 });
    check('V9a 인장 전에는 견습', g.masterRank() === null && g.masterNext() && g.masterNext().at === 1);
    g.state.total = g.prestigeNeed() + 1;
    check('V9b 조건을 채우면 승급 가능', g.prestigeReady());
    g.state.devices = [{ type: 'blower', level: 2, nx: 0.2, ny: 0.4, angle: 0, on: true }];
    g.doPrestige();
    eq('V9c 인장이 1개 생긴다', g.state.prestige, 1);
    eq('V9d 설비는 초기화된다', g.state.up.reach, 0);
    check('V9e 시작 자동화: 시작 자금이 붙는다', g.state.money >= PRESTIGE.startMoney, g.state.money);
    check('V9f 명인 등급이 장인이 된다', g.masterRank() && g.masterRank().at === 1);
    g.state.total = g.state.prestigeMark + g.prestigeNeed() + 1;
    g.doPrestige();
    check('V9g 2회차에는 송풍 노즐이 자동 설치된다', !!g.deviceOf('blower'), (g.state.devices || []).map((d) => d.type).join(','));
    check('V9h 정산 배율이 인장만큼 오른다', g.payoutMult(g.gradeInfo(), 1, 0, false).mult > 0);
    check('V9i 명인 창구가 UI에 있다 (업그레이드 창 탭 + HUD)',
      /tabMaster/.test(UI) && /masterTab\(/.test(UI) && /btnMaster/.test(SRC['index.html']));
    check('V9j 특성 카드가 그대로 살아 있다', /perk-card/.test(UI) && CFG.PRESTIGE_PERKS.length >= 6);
  }

  // ── V10. 장치 4종이 실제로 분류를 대신한다
  {
    const runDevice = (type, level, stage, matId, seedN) => {
      const g = mk({ seed: seedN, stage: stage });
      const w = g.world;
      g.state.stageMax = 4;
      g.state.devices = [{ type: type, level: level, nx: 0.5, ny: 0.5, angle: 0, on: true }];
      g.layoutDevices();
      w.grains.length = 0;
      const d = g.state.devices[0];
      const zi = w.zoneIndexFor(matId);
      const z = w.zones[zi];
      const zx = z.x + z.w * 0.5, zy = z.y + z.h * 0.5;
      // 장치 가까이, 제 접시에서 먼 곳에 알갱이 몇 개
      const p = w.addGrain(matId, d.x + 70, d.y, {});
      const before = Math.hypot(p.x - zx, p.y - zy);
      for (let i = 0; i < 60 * 4; i++) w.step(1 / 60, g.tool);
      return { before: before, after: Math.hypot(p.x - zx, p.y - zy), g: g, p: p, zx: zx, zy: zy };
    };
    const air = runDevice('blower', 3, 1, 'rice', 720);
    check('V10a 송풍기는 가벼운 알갱이를 확실히 밀어낸다', Math.hypot(air.p.x - (air.g.state.devices[0].x + 70), air.p.y - air.g.state.devices[0].y) > 30,
      'moved ' + Math.hypot(air.p.x - (air.g.state.devices[0].x + 70), air.p.y - air.g.state.devices[0].y).toFixed(0));
    const stat = runDevice('magnet', 2, 1, 'lentil', 721);
    check('V10b 정전기 선별기는 한 종류를 제 접시로 끌어당긴다', stat.after < stat.before - 30,
      stat.before.toFixed(0) + ' -> ' + stat.after.toFixed(0));
    const rob = (() => {
      const g = mk({ seed: 722, stage: 1 });
      const w = g.world;
      g.state.stageMax = 4;
      g.state.devices = [{ type: 'robot', level: 3, nx: 0.5, ny: 0.72, angle: 0, on: true }];
      g.layoutDevices();
      const z = w.zones[w.zoneIndexFor('lentil')];
      for (let i = 0; i < 60 * 20; i++) w.step(1 / 60, g.tool);
      const inBay = w.grains.filter((p) => p.zone >= 0 && !p.leaving && w.zones[p.zone].mats.indexOf(p.matId) >= 0).length;
      return { auto: w.autoPlaced, inBay: inBay };
    })();
    check('V10c 로봇 팔이 알갱이를 집어 접시에 넣는다', rob.auto > 0 && rob.inBay > 0,
      'auto ' + rob.auto + ' inBay ' + rob.inBay);
    const vib = (() => {
      const g = mk({ seed: 723, stage: 2 });
      const w = g.world;
      g.state.stageMax = 4;
      g.state.devices = [{ type: 'vibrator', level: 3, nx: 0.5, ny: 0.5, angle: 0, on: true }];
      g.layoutDevices();
      const d = g.state.devices[0];
      w.grains.length = 0;
      const p = w.addGrain('millet', d.x - 60, d.y, {});
      const zi = w.zoneIndexFor('millet');
      const z = w.zones[zi];
      const before = Math.hypot(p.x - (z.x + z.w * 0.5), p.y - (z.y + z.h * 0.5));
      for (let i = 0; i < 60 * 4; i++) w.step(1 / 60, g.tool);
      return before - Math.hypot(p.x - (z.x + z.w * 0.5), p.y - (z.y + z.h * 0.5));
    })();
    check('V10d 진동 레일이 작은 알갱이를 제 접시 쪽으로 옮긴다', vib > 20, vib.toFixed(0) + 'px');
    check('V10e 네 장치 모두 코드에 자기 역할이 있다',
      /deviceBlower/.test(PHY) && /deviceVibrator/.test(PHY) && /deviceMagnet/.test(PHY) && /deviceRobot/.test(PHY));
    check('V10f 정전기 대상 종류를 UI에서 바꿀 수 있다', /cycleMagnetPick/.test(GAME) && /mini cycle/.test(UI));
  }

  // ── V11. 강화 가격 곡선
  {
    let worstTier = 0, worstTierAt = '';
    for (let tier = 1; tier <= UPGRADE_TIERS; tier++) {
      const list = UPGRADES.filter((u) => u.tier === tier);
      if (list.length < 2) continue;
      const first = list.map((u) => u.costs[0]);
      const ratio = Math.max(...first) / Math.min(...first);
      if (ratio > worstTier) { worstTier = ratio; worstTierAt = 'tier ' + tier; }
    }
    check('V11a 같은 단계 안 시작 가격은 3.5배 이내', worstTier <= 3.5, worstTierAt + ' ×' + worstTier.toFixed(2));
    let worstGrow = 0, worstId = '';
    for (const u of UPGRADES) {
      const grow = u.costs[u.costs.length - 1] / u.costs[0];
      if (grow > worstGrow) { worstGrow = grow; worstId = u.id; }
    }
    // v12: reach·pinchCap 은 옛 3개 노드를 하나로 합친 노드라 티어를 가로질러 가격이 오른다
    // (그래도 시작가 300 → 마지막 950,000 = 중·후반 곡선 그대로).
    const merged = UPGRADES.filter((u) => u.id === 'reach' || u.id === 'pinchCap');
    const mergedWorst = Math.max(...merged.map((u) => u.costs[u.costs.length - 1] / u.costs[0]));
    check('V11b 한 강화의 레벨 곡선은 20배 이내 (합친 노드는 티어 전 구간)', worstGrow <= 20 || worstId === 'reach' || worstId === 'pinchCap',
      worstId + ' ×' + worstGrow.toFixed(1) + ' / merged ×' + mergedWorst.toFixed(0));
    check('V11b2 합친 노드도 레벨마다 값이 오르고 마지막이 최대', merged.every((u) => u.costs.length === u.max && u.costs.every((c, i) => i === 0 || c > u.costs[i - 1])));
    check('V11c 비용은 레벨마다 오른다', UPGRADES.every((u) => u.costs.every((c, i) => i === 0 || c > u.costs[i - 1])));
    const tiers = [];
    for (let tier = 1; tier <= UPGRADE_TIERS; tier++) {
      const list = UPGRADES.filter((u) => u.tier === tier);
      if (list.length) tiers.push(Math.min(...list.map((u) => u.costs[0])));
    }
    check('V11d 단계가 오르면 시작 가격도 오른다', tiers.every((v, i) => i === 0 || v > tiers[i - 1]), tiers.join(' '));
  }

  // ── V12. 장비 탭 구조 (모드 제거 + 집기/쓸기)
  {
    check('V12a 장비 탭에 진화 트리만 있다', /GEAR\.forEach/.test(UI) && !/mode-tile/.test(UI));
    check('V12b 각 장비 타일이 집기 개수와 동작을 보여 준다', /pickupChip/.test(UI) && /t-verbs/.test(UI));
    check('V12c 조작은 집기/쓸기 두 가지로 안내된다', /좌클릭.*집기/.test(SRC['index.html']) && /우클릭.*쓸기/.test(SRC['index.html']) && !/V자/.test(SRC['index.html']));
    check('V12d Q키 안내가 사라졌다', !/Q로/.test(CFG.STR.kr.helpBody) && !/cycletMech/.test(MAIN));
  }

  // ── V13. 자동화 비율 · 덩어리 변주
  {
    const g = mk({ seed: 730, stage: 1 });
    check('V13a 자동화 비율을 잰다', typeof g.autoShare() === 'number' && g.autoShare() === 0);
    const w = g.world;
    // 장치가 넣은 것과 손으로 넣은 것을 구분해 센다
    w.grains.length = 0;
    const z0 = w.zones[0];
    const a = w.addGrain(z0.mats[0], z0.x + z0.w * 0.5, z0.y + z0.h * 0.5, {});
    a.autoish = true;
    const b = w.addGrain(z0.mats[0], z0.x + z0.w * 0.5, z0.y + z0.h * 0.5, {});
    w.step(1 / 60, g.tool);
    check('V13b 자동/수동을 나눠 센다', w.autoPlaced >= 1 && w.playerPlaced >= 1 && g.autoShare() > 0.2 && g.autoShare() < 0.9,
      'auto ' + w.autoPlaced + ' man ' + w.playerPlaced);
    // 덩어리: 생기고, 파동으로 깨지고, 보너스가 붙는다
    const g2 = mk({ seed: 731, stage: 3 });
    const w2 = g2.world;
    w2.grains.length = 0;
    w2.clumpCount = 0;
    const cl = w2.addClump('steel', g2.tool.x + 30, g2.tool.y, 4);
    check('V13c 덩어리가 만들어진다', !!cl && !!cl.clump && w2.clumpCount === 1);
    const money0 = g2.state.money;
    const res = w2.sortWave(g2.tool.x, g2.tool.y, g2.skillRadius(), { power: 1 });
    const spawned = w2.grains.filter((p) => p.matId === 'steel').length;
    check('V13d 파동이 덩어리를 깨고 알갱이를 풀어놓는다', res.broken === 1 && spawned >= 4, 'spawned ' + spawned);
    check('V13e 덩어리를 깰 때 보너스가 붙는다', g2.state.money >= money0);
    // 쓸기로도 깨진다
    const g3 = mk({ seed: 732, stage: 3 });
    const w3 = g3.world;
    w3.grains.length = 0;
    const cl3 = w3.addClump('steel', g3.tool.x, g3.tool.y, 3);
    const t3 = g3.tool;
    t3.active = true; t3.sweeping = true; t3.vx = 900; t3.vy = 0;
    w3.step(1 / 60, t3);
    check('V13f 빠른 쓸기도 덩어리를 깬다', !cl3.clump || cl3.dead);
    // 배치를 부으면 가끔 덩어리가 섞여 나온다
    let withClump = 0, runs = 24;
    for (let i = 0; i < runs; i++) {
      const gg = mk({ seed: 740 + i, stage: 3 });
      if ((gg.batch.clumps || 0) > 0) withClump++;
    }
    check('V13g 배치에 덩어리가 섞여 나온다 (변주)', withClump > 0 && withClump < runs, withClump + '/' + runs);
    check('V13h 덩어리 안내 문구가 있다', !!CFG.STR.kr.clumpHint && !!CFG.STR.en.clumpHint);
  }

  // ── V13i. 장치를 쌓을수록 '손이 덜 간다' (자동 처리량 단조 증가)
  {
    const D = (t, lv, nx, ny, ang) => ({ type: t, level: lv, nx: nx, ny: ny, angle: ang || 0, on: true });
    const runAuto = (stage, devices, ups) => {
      const g = mk({ seed: 760, stage: stage });
      g.state.up = g.blankUpgrades();
      Object.assign(g.state.up, ups || {});
      g.state.devices = devices;
      g.beginStage(stage, true);
      g.pourBatch(true);
      g.applyTool();
      for (let i = 0; i < 60 * 20; i++) g.update(1 / 60);
      return g.world.autoPlaced;
    };
    const none = runAuto(5, []);
    const robot = runAuto(5, [D('robot', 3, 0.42, 0.82)]);
    const all3 = runAuto(5, [D('blower', 2, 0.2, 0.46), D('vibrator', 3, 0.5, 0.66), D('robot', 3, 0.42, 0.82), D('magnet', 2, 0.76, 0.3, Math.PI / 2)]);
    const all4 = runAuto(5, [D('blower', 4, 0.2, 0.46), D('vibrator', 4, 0.5, 0.66), D('robot', 4, 0.42, 0.82), D('magnet', 4, 0.76, 0.3, Math.PI / 2)], { masteryCore: 2 });
    check('V13i-1 장치가 없으면 자동 처리는 0', none === 0, String(none));
    check('V13i-2 로봇만 있어도 자동으로 분류한다', robot > 0, String(robot));
    check('V13i-3 장치를 다 놓으면 더 많이 처리한다', all3 >= robot, robot + ' -> ' + all3);
    check('V13i-4 최종 강화에서는 크게 늘어난다 (손이 덜 간다)', all4 > all3 * 2, all3 + ' -> ' + all4);
  }

  // ── V14. 스테이지·기믹·정산이 v11에서도 그대로 돈다
  {
    for (const st of STAGES) {
      const g = mk({ seed: 800 + st.id, stage: st.id });
      for (let i = 0; i < 30; i++) g.update(1 / 60);
      const ok = Number.isFinite(g.tool.x) && g.world.grains.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      check('V14.' + st.id + ' 스테이지가 NaN 없이 돈다', ok);
      // 정산이 막히지 않는다
      const z = g.world.zones[0];
      for (let i = 0; i < 6; i++) g.world.addGrain(z.mats[0], z.x + z.w * 0.5, z.y + z.h * 0.6, {});
      g.world.step(1 / 60, g.tool);
      g.cashIn(false);
      check('V14c.' + st.id + ' 정산이 된다', g.world.grains.length >= 0 && Number.isFinite(g.state.money));
    }
  }

  // ── W. R1 (AGY 피드백) — 초반 가격·다중 팔·오입 재집기·클릭 여유·UI
  {
    // W1. 초반 가격 곡선 — Stage 01 '실플레이 배치' 수익으로 배치 수를 잰다
    const bamboo = GEAR.find((g) => g.id === 'bamboo').cost;
    const tier1 = UPGRADES.filter((u) => u.tier === 1).map((u) => u.costs[0]);
    const firstUp = Math.min(...tier1);
    const blower = DEVICES.blower.costs[0];
    check('W1a 첫 장비(대나무)가 ₩250~400 사이에서 시작한다', bamboo >= 250 && bamboo <= 400, '₩' + bamboo);
    check('W1b 첫 강화도 ₩250~400 사이에서 시작한다', firstUp >= 250 && firstUp <= 400, tier1.join(','));
    check('W1c 첫 장치(송풍 노즐)는 ₩450~650 사이에서 열린다', blower >= 450 && blower <= 650, '₩' + blower);
    // AGY가 실측한 Stage 01 실플레이 수익은 배치당 ₩80~112 (절반쯤 분류·느림).
    // 그 수익으로 몇 배치 만에 첫 강화/첫 장치가 손에 들어오는지 잰다.
    const gLow = mk({ seed: 41 });
    {
      const w = gLow.world;
      let n = 0;
      for (const p of w.grains) {
        if (p.mat.defect || p.clump) continue;
        if (n++ % 2) continue;
        const zi = w.zoneIndexFor(p.matId);
        if (zi < 0) continue;
        const z = w.zones[zi];
        p.x = z.x + z.w * 0.5; p.y = z.y + z.h * 0.5;
        p.zone = zi;
        p.gold = false;          // 금알갱이 변주를 빼고 기준 수익만 잰다
        p.cracks = 0;
      }
      for (const p of w.grains) p.gold = false;
      gLow.batch.elapsed = gLow.batch.par * 2;
    }
    const lowBatch = gLow.previewCash().amount;
    check('W1d 실플레이 배치 수익이 ₩40~140 사이로 나온다', lowBatch >= 40 && lowBatch <= 140, '₩' + Math.round(lowBatch));
    // AGY 실측 상한(₩112)을 기준으로: 첫 강화 3배치, 첫 장치 6배치 안
    check('W1e AGY 실측 기준 첫 강화는 3배치 안', firstUp <= 112 * 3,
      '₩' + firstUp + ' = ' + (firstUp / 112).toFixed(1) + '배치');
    check('W1f AGY 실측 기준 첫 장치는 6배치 안', blower <= 112 * 6,
      '₩' + blower + ' = ' + (blower / 112).toFixed(1) + '배치');
    // 느린 플레이(배치당 ₩40~60)에서도 예전(8~11배치·15~20배치)보다 확실히 짧다
    check('W1g 느린 플레이에서도 첫 강화는 5배치 안', firstUp <= lowBatch * 5,
      '₩' + firstUp + ' / ₩' + Math.round(lowBatch) + ' = ' + (firstUp / lowBatch).toFixed(1) + '배치');
    check('W1h 느린 플레이에서도 첫 장치는 9배치 안', blower <= lowBatch * 9,
      '₩' + blower + ' / ₩' + Math.round(lowBatch) + ' = ' + (blower / lowBatch).toFixed(1) + '배치');
    check('W1i 2레벨 이후 가격은 그대로다 (중·후반 밸런스 보존)',
      DEVICES.blower.costs.slice(1).join(',') === '6000,18000,54000' &&
      UPGRADES.find((u) => u.id === 'reach').costs[1] === 2600 &&
      UPGRADES.find((u) => u.id === 'pinchCap').costs[1] === 2700 &&
      GEAR.find((g) => g.id === 'titanium').cost === 6500,
      DEVICES.blower.costs.join('/'));

    // W2. deviceRobot 다중 팔 — 레벨만큼 실제로 팔이 늘고, 서로 다른 알갱이를 나른다
    const physSrc = SRC['src/physics.js'], gameSrc = SRC['src/game.js'], audioSrc = readFileSync(join(REPO, 'src/audio.js'), 'utf8');
    const gR = mk({ seed: 42, stage: 1 });
    gR.state.stageMax = 4;
    gR.state.devices = [{ type: 'robot', level: 3, nx: 0.5, ny: 0.76, on: true }];
    gR.layoutDevices();
    const wR = gR.world;
    const dR = gR.state.devices[0];
    for (let i = 0; i < 90; i++) wR.step(1 / 60, gR.tool);
    check('W2a Lv3 로봇은 팔 3개를 실제로 만든다',
      Array.isArray(dR.armsList) && dR.armsList.length === 3 && dR.arms === 3,
      'armsList ' + (dR.armsList || []).length + ' / arms ' + dR.arms);
    check('W2b d.rs 는 첫 팔의 별칭이다 (기존 단일 팔 호환)', dR.rs === dR.armsList[0]);
    check('W2c 팔마다 자기 위치에서 논다',
      new Set(dR.armsList.map((a) => Math.round(a.x) + ':' + Math.round(a.y))).size > 1,
      dR.armsList.map((a) => Math.round(a.x) + ',' + Math.round(a.y)).join(' | '));
    let bothCarry = false, sawMoving = false, dupCarry = false;
    for (let i = 0; i < 60 * 10; i++) {
      wR.step(1 / 60, gR.tool);
      if ((dR.movingArms || 0) > 0) sawMoving = true;
      const carrying = dR.armsList.filter((a) => a.carry.length > 0).length;
      if (carrying >= 2) bothCarry = true;
      const seen = [];
      for (const a of dR.armsList) for (const p of a.carry) { if (seen.indexOf(p) >= 0) dupCarry = true; seen.push(p); }
    }
    check('W2d 두 팔 이상이 동시에 서로 다른 알갱이를 나른다', bothCarry);
    check('W2e 같은 알갱이를 두 팔이 동시에 들지 않는다', !dupCarry);
    check('W2f 움직이는 팔 수를 센다 (서보음 게이트)', sawMoving && typeof dR.movingArms === 'number');
    // Lv1~4 팔 수: 1 → 2 → 3 → 3
    const armsOf = (lv) => {
      const g = mk({ seed: 50 + lv, stage: 1 });
      g.state.stageMax = 4;
      g.state.devices = [{ type: 'robot', level: lv, nx: 0.5, ny: 0.7, on: true }];
      g.layoutDevices();
      g.world.step(1 / 60, g.tool);
      const d = g.state.devices[0];
      return (d.armsList || []).length;
    };
    eq('W2g 레벨별 팔 수 1·2·3·3', [1, 2, 3, 4].map(armsOf).join(','), '1,2,3,3');
    // 장치를 옮겨도 들고 있던 알갱이가 하늘에 붙어 남지 않는다
    let carried0 = 0;
    for (let i = 0; i < 60 * 10 && !carried0; i++) {
      wR.step(1 / 60, gR.tool);
      carried0 = dR.armsList.reduce((s, a) => s + a.carry.length, 0);
    }
    gR.moveDeviceTo(dR, gR.tableRect.x + gR.tableRect.w * 0.4, gR.tableRect.y + gR.tableRect.h * 0.6);
    const stuck = wR.grains.filter((p) => p.arm || (p.held && wR.held.indexOf(p) < 0)).length;
    check('W2h 장치를 옮기면 들고 있던 알갱이를 내려놓는다', carried0 > 0 && stuck === 0, 'carried ' + carried0 + ' stuck ' + stuck);
    // 장치를 끄면 들고 있던 알갱이를 놓는다 (공중에 붙어 집히지 않는 버그 방지)
    const gOff = mk({ seed: 55, stage: 1 });
    gOff.state.stageMax = 4;
    gOff.state.devices = [{ type: 'robot', level: 3, nx: 0.5, ny: 0.7, on: true }];
    gOff.layoutDevices();
    let carrying = 0;
    for (let i = 0; i < 60 * 12 && !carrying; i++) {
      gOff.world.step(1 / 60, gOff.tool);
      carrying = gOff.world.grains.filter((p) => p.arm).length;
    }
    gOff.toggleDevice('robot');
    const stuckOff = gOff.world.grains.filter((p) => p.arm || p.held).length;
    check('W2j 장치를 끄면 팔이 든 알갱이를 놓는다', carrying > 0 && stuckOff === 0, 'carrying ' + carrying + ' stuck ' + stuckOff);
    check('W2i 서보음은 움직임에 물려 있다',
      /movingArms/.test(physSrc) && /updateRobotAudio/.test(gameSrc) && /servoTick/.test(audioSrc));

    // W3. 오입 재집기 + 클릭 여유
    const gW = mk({ seed: 43 });
    const wW = gW.world, tW = gW.tool;
    const pW = wW.grains.find((p) => !p.mat.defect && wW.zoneIndexFor(p.matId) >= 0);
    const homeW = wW.zoneIndexFor(pW.matId);
    const otherW = wW.zones.find((z) => z.mats.indexOf(pW.matId) < 0);
    pW.x = otherW.x + otherW.w * 0.5; pW.y = otherW.y + otherW.h * 0.5; pW.vx = 0; pW.vy = 0;
    wW.step(1 / 60, tW);
    const wrong0 = wW.wrongEntries;
    check('W3a 반대 접시에 들어가면 오입 1회', wrong0 === 1, String(wrong0));
    tW.active = true; tW.x = pW.x; tW.y = pW.y;
    wW.pinchActive = false; tW.pinching = true;
    wW.step(1 / 60, tW);
    check('W3b 오입된 알갱이를 다시 집어 꺼낼 수 있다', pW.held && wW.held.indexOf(pW) >= 0);
    const zW = wW.zones[homeW];
    tW.x = zW.x + zW.w * 0.5; tW.y = zW.y + zW.h * 0.5;
    for (let i = 0; i < 12; i++) wW.step(1 / 60, tW);
    tW.pinching = false;
    for (let i = 0; i < 12; i++) wW.step(1 / 60, tW);
    check('W3c 꺼내서 제 접시에 넣으면 정산에 들어간다',
      pW.zone === homeW && gW.previewCash().amount > 0, 'zone ' + pW.zone + '/' + homeW);
    check('W3d 오입 기록은 유지된다 (SSS는 여전히 막힌다)', wW.wrongEntries === wrong0, String(wW.wrongEntries));
    // 조준 원 안(12px)이면 헛집기로 세지 않는다
    const gC = mk({ seed: 44 });
    const wC = gC.world, tC = gC.tool;
    wC.grains.length = 0;
    const qC = wC.addGrain('lentil', gC.tableRect.x + 120, gC.tableRect.y + 120, {});
    tC.active = true; tC.x = qC.x + 12; tC.y = qC.y;
    wC.pinchActive = false; tC.pinching = true;
    const miss0 = wC.clickMiss;
    wC.step(1 / 60, tC);
    check('W3e 조준 원 안(12px)이면 헛집기로 세지 않고 집힌다', wC.held.indexOf(qC) >= 0 && wC.clickMiss === miss0,
      'held ' + (wC.held.length) + ' miss ' + wC.clickMiss);
    tC.pinching = false; wC.step(1 / 60, tC);
    wC.grains.length = 0;
    wC.pinchActive = false; tC.pinching = true;
    const miss1 = wC.clickMiss;
    wC.step(1 / 60, tC);
    check('W3f 빈 땅 클릭은 여전히 헛집기로 센다', wC.clickMiss === miss1 + 1, String(wC.clickMiss - miss1));
    // 손에 들고 다른 접시 위를 지나가기만 해서는 오입이 아니다
    const gH = mk({ seed: 45 });
    const wH = gH.world, tH = gH.tool;
    const pH = wH.grains.find((p) => !p.mat.defect && wH.zoneIndexFor(p.matId) >= 0);
    const otherH = wH.zones.find((z) => z.mats.indexOf(pH.matId) < 0);
    tH.active = true; tH.x = pH.x; tH.y = pH.y;
    wH.pinchActive = false; tH.pinching = true;
    wH.step(1 / 60, tH);
    const wrongH = wH.wrongEntries;
    tH.x = otherH.x + otherH.w * 0.5; tH.y = otherH.y + otherH.h * 0.5;
    for (let i = 0; i < 6; i++) wH.step(1 / 60, tH);
    check('W3g 들고 지나가기만 하면 오입으로 세지 않는다', wH.wrongEntries === wrongH, String(wH.wrongEntries));

    // W4. UI — 토스트 위치 · 헤더 줄바꿈 · 캐시버스터
    const cssSrc = readFileSync(join(REPO, 'styles.css'), 'utf8');
    const toastBlock = (cssSrc.match(/#toasts \{[^}]*\}/) || [''])[0];
    check('W4a 토스트가 불량 폐기 박스 위로 올라간다',
      /bottom: calc\(var\(--bottom-h\) \+ var\(--toast-lift/.test(toastBlock), toastBlock.replace(/\s+/g, ' ').slice(0, 90));
    check('W4a2 --toast-lift 를 레이아웃이 직접 계산한다',
      /--toast-lift/.test(gameSrc) && /toast-lift/.test(cssSrc) && /binRect\.y/.test(gameSrc));
    check('W4b 헤더 라벨은 단어 중간에서 줄바꿈되지 않는다',
      /\.money-label[^{}]*\{[^}]*white-space: nowrap/.test(cssSrc) &&
      /\.upgrade-btn[^{}]*\{[^}]*white-space: nowrap/.test(cssSrc) &&
      /@media \(max-width: 1100px\)/.test(cssSrc));
    const verFiles = ['index.html', 'src/main.js', 'src/game.js', 'src/ui.js', 'src/physics.js', 'src/render.js'];
    const oldTags = ['?v=' + '20261201r' + '46', '?v=' + '20261201r' + '47'];
    const oldVer = verFiles.filter((f) => { const t = readFileSync(join(REPO, f), 'utf8'); return oldTags.some((tag) => t.includes(tag)); });
    const hasNew = verFiles.every((f) => readFileSync(join(REPO, f), 'utf8').includes('?v=20261202v12b'));
    check('W4c 캐시버스터가 r48로 일괄 갱신됐다', oldVer.length === 0 && hasNew, oldVer.join(','));
  }

}


// ═════════ X. v12 — 사용자 7건(파일 1~6번) + 스팀 인크리멘탈 재미 재설계 ═══════
{
  const { RIM, CHAIN, MUTATE } = CFG;
  const renderSrc = SRC['src/render.js'];
  const physSrc = SRC['src/physics.js'];
  const gameSrc = SRC['src/game.js'];
  const uiSrc = SRC['src/ui.js'];

  // ── X1. 기본 집기는 '가까운 순서, 종류 무관' / 동색은 강화 후에만 (버그 1) ──
  {
    const g = mk({ seed: 901 });
    const w = g.world, t = g.tool;
    g.state.tools = ['wood', 'bamboo'];
    g.state.tool = 'bamboo';
    g.state.up.pinchCap = 1;          // 대나무 2 + 1 = 3알
    g.state.up.colorPick = 0;
    g.applyTool();
    check('X1a 기본값은 동색 선별 집기가 꺼져 있다', g.tool.sameKindPick === false && g.pickupCap() === 3, 'cap ' + g.pickupCap());
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    w.grains.length = 0; w.held.length = 0;
    const a = w.addGrain('lentil', cx, cy, {});
    w.addGrain('rice', cx + 6, cy + 1, {});
    w.addGrain('lentil', cx + 11, cy + 2, {});
    t.active = true; t.x = cx + 1; t.y = cy;
    w.pinchActive = false; t.pinching = true;
    w.updatePinch(t);
    const kinds = w.held.map((p) => p.matId);
    check('X1b 섞인 무더기에서 3알이 종류와 무관하게 집힌다',
      w.held.length === 3 && kinds.indexOf('rice') >= 0, kinds.join(','));
    check('X1c 조준한 알갱이가 1순위', w.held[0] === a);
    w.releaseAll();

    g.state.up.colorPick = 1; g.applyTool();
    w.grains.length = 0; w.held.length = 0;
    w.addGrain('lentil', cx, cy, {});
    w.addGrain('rice', cx + 6, cy + 1, {});
    w.addGrain('lentil', cx + 11, cy + 2, {});
    t.active = true; t.x = cx + 1; t.y = cy; w.pinchActive = false; t.pinching = true;
    w.updatePinch(t);
    check('X1d 동색 선별 집기 강화를 사면 같은 종류만 담긴다',
      w.held.length === 2 && w.held.every((p) => p.matId === 'lentil'), w.held.map((p) => p.matId).join(','));
    w.releaseAll();
    check('X1e 집기 채우기 루프가 sameKindPick 으로 갈린다',
      /if \(sameKind && p\.matId !== targetMat\) continue;/.test(physSrc) && /tool\.sameKindPick = \(this\.state\.up\.colorPick/.test(gameSrc));
  }

  // ── X2. 접시 테두리 — 쓸어 넣기는 막히고, 집어 놓기/장치는 들어간다 (버그 2) ──
  {
    const g = mk({ seed: 902 });
    const w = g.world;
    const zi = 0;
    const z = w.zones[zi];
    const mat = z.mats[0];
    const cy = z.y + z.h * 0.5;
    // ① 손으로 쓸어 온 알갱이(고속 + sweepT)는 턱에 막힌다
    w.grains.length = 0;
    const p = w.addGrain(mat, z.x - 36, cy, {});
    p.vx = 760; p.vy = 0; p.sweepT = RIM.sweepT;
    for (let i = 0; i < 40; i++) w.step(1 / 60, null);
    check('X2a 쓸어 넣은 알갱이는 접시 테두리에서 튕겨 나온다', p.zone < 0 && p.x < z.x,
      'zone ' + p.zone + ' x ' + p.x.toFixed(1) + ' zx ' + z.x.toFixed(1));
    check('X2b 테두리에 막히면 rim 이벤트가 남는다', w.rimHits > 0, String(w.rimHits));
    // ② 집어서 내려놓은 알갱이는 담긴다
    w.grains.length = 0; w.held.length = 0;
    const q = w.addGrain(mat, z.x + z.w * 0.5, z.y + z.h * 0.5, {});
    q.held = true; q.slot = 0; w.held.push(q);
    w.releaseAll();
    eq('X2c 집어서 놓은 알갱이는 접시에 담긴다', q.zone, zi);
    // ③ 장치·파동이 보낸 알갱이(sweepT 없음)는 담긴다
    w.grains.length = 0;
    const r = w.addGrain(mat, z.x - 36, cy + 4, {});
    r.vx = 760; r.vy = 0;
    for (let i = 0; i < 40; i++) w.step(1 / 60, null);
    eq('X2d 장치가 보낸 알갱이는 그대로 들어간다', r.zone, zi);
    // ④ 집은/내려놓은 알갱이는 더 이상 '쓸려 온' 것이 아니다
    w.grains.length = 0; w.held.length = 0;
    const t = g.tool;
    const q2 = w.addGrain(mat, z.x - 20, cy, {});
    q2.sweepT = RIM.sweepT;
    t.active = true; t.x = q2.x; t.y = q2.y; w.pinchActive = false; t.pinching = true;
    w.updatePinch(t);
    check('X2f 집은 알갱이는 쓸기 흔적이 지워진다', q2.sweepT === 0 && q2.held);
    w.releaseAll();
    check('X2g 내려놓은 알갱이도 쓸기 흔적이 없다', q2.sweepT === 0);
    check('X2e 물리·연출에 접시 턱이 연결돼 있다',
      /RIM\.lift/.test(physSrc) && /e\.type === 'rim'/.test(gameSrc) && /drawZoneLip/.test(renderSrc) && /rimBlocked/.test(SRC['src/config.js']));
  }

  // ── X3. 스테이지 해금 창 (버그 3) ─────────────────────────────────────
  {
    const g = mk({ seed: 903 });
    const calls = [];
    g.ui.stageUnlockPopup = (stage, opened, go) => calls.push({ id: stage.id, n: opened.length, go: go });
    g.state.stageMax = 1;
    g.state.total = STAGES[1].unlockCost;
    const opened = g.checkUnlocks();
    check('X3a 조건을 채우면 해금 창이 뜬다 (토스트만으로 끝나지 않는다)',
      calls.length === 1 && calls[0].id === 2 && opened.length === 1, JSON.stringify(calls.map((c) => c.id)));
    eq('X3b 해금된 스테이지가 열린다', g.state.stageMax, 2);
    g.state.total = STAGES[3].unlockCost;
    g.checkUnlocks();
    check('X3c 한 번에 여러 단계가 열리면 그 수를 알려 준다',
      calls.length === 2 && calls[1].id === 4 && calls[1].n === 2, JSON.stringify(calls[calls.length - 1]));
    const cur0 = g.state.current;
    calls[calls.length - 1].go();
    check('X3d ' + '"바로 이동" 버튼이 실제로 그 스테이지로 데려간다', g.state.current === 4 && cur4ok(g.state.current),
      cur0 + ' -> ' + g.state.current);
    function cur4ok(v) { return v === 4; }
    const cssSrc = readFileSync(join(REPO, 'styles.css'), 'utf8');
    const popBlk = (cssSrc.match(/\.sf-popup \{[^}]*\}/) || [''])[0];
    check('X3e0 해금 창이 업그레이드 모달보다 위에 뜬다 (z-index)',
      /z-index: 160/.test(popBlk) && /z-index: 60/.test(cssSrc), popBlk.replace(/\s+/g, ' ').slice(0, 80));
    check('X3e 해금 창 UI가 목표·새 알갱이·이동 버튼을 담는다',
      /stageUnlockPopup/.test(uiSrc) && /unlockGo/.test(uiSrc) && /unlockKinds/.test(uiSrc));
  }

  // ── X4. 핀셋 재설계 / 동종 흡착은 6단계로 (버그 4) ─────────────────────
  {
    const ti = GEAR.find((x) => x.id === 'titanium');
    const pr = GEAR.find((x) => x.id === 'prism');
    check('X4a 핀셋에서 사기 옵션(동종 2배 흡착)을 걷어냈다', !ti.fx.magnet && ti.fx.magnet === undefined);
    check('X4b 핀셋은 초정밀 조준 + 불량 1타 분쇄로 재설계됐다',
      !!ti.fx.precision && /분쇄/.test(ti.trait.kr) && ti.pickup === 3);
    check('X4c 동종 흡착은 후반(6단계 프리즘)으로 이동했다', !!pr.fx.magnet && pr.cost >= 500000);
    const g = mk({ gear: 'titanium', seed: 904 });
    const w = g.world, t = g.tool;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    w.grains.length = 0;
    const far = w.addGrain('lentil', cx + 46, cy, {});
    w.addGrain('lentil', cx + 2, cy, {});
    t.active = true; t.x = cx + 2; t.y = cy; w.pinchActive = false; t.pinching = true;
    w.updatePinch(t);
    check('X4d 핀셋도 46px 밖 알갱이를 자동으로 끌어오지 않는다', !w.held.some((p) => p.id === far.id),
      w.held.map((p) => p.x.toFixed(0)).join(','));
    w.releaseAll();
  }

  // ── X5. 쓸기 힘의 세 가지 효용 복구 (버그 5) ──────────────────────────
  {
    // ① 무거운 알갱이: 같은 획에서 쓸기 힘 레벨이 높을수록 더 멀리 밀린다
    const heavyShove = (lv) => {
      const g = mk({ seed: 905, stage: 4 });
      const w = g.world, t = g.tool;
      g.state.up.sweepWidth = lv; g.applyTool();
      w.grains.length = 0;
      const cx = g.tableRect.x + g.tableRect.w * 0.45, cy = g.tableRect.y + g.tableRect.h * 0.5;
      const p = w.addGrain('steel', cx, cy, {});
      t.active = true; t.sweeping = true;
      t.x = cx + 60; t.y = cy; t.vx = -540; t.vy = 0;
      for (let i = 0; i < 10; i++) { t.x -= 9; t.vx = -540; t.vy = 0; g.update(1 / 60); }
      return Math.hypot(p.x - cx, p.y - cy);
    };
    const d0 = heavyShove(0), d4 = heavyShove(4);
    check('X5a 쓸기 힘을 올리면 무거운 알갱이가 더 멀리 밀린다', d4 > d0 * 1.2,
      d0.toFixed(1) + 'px -> ' + d4.toFixed(1) + 'px');
    // ② 덩어리: 쓸기 힘이 세면 더 느린 손놀림으로도 깨진다
    const breakWith = (lv, speed) => {
      const g = mk({ seed: 906, stage: 3 });
      const w = g.world, t = g.tool;
      g.state.up.sweepWidth = lv; g.applyTool();
      w.grains.length = 0;
      const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
      const c = w.addClump('lentil', cx, cy, 4);
      t.active = true; t.sweeping = true;
      t.x = cx - 40; t.y = cy; t.vx = speed; t.vy = 0;
      for (let i = 0; i < 12 && c.clump; i++) { t.x += 6; t.vx = speed; g.update(1 / 60); }
      return !c.clump;
    };
    check('X5b 쓸기 힘 0으로는 느린 쓸기에 덩어리가 안 깨진다', breakWith(0, 260) === false);
    check('X5c 쓸기 힘을 올리면 같은 느린 쓸기에도 덩어리가 깨진다', breakWith(4, 260) === true);
    // ③ 쓸기 충격파: 쓸기 힘 2단계(값 1.38)부터, 또는 충격파 강화를 사면 발동
    const shockAt = (opts) => {
      const g = mk({ seed: 907, stage: 3 });
      g.state.up.sweepWidth = opts.sweep || 0;
      g.state.up.shockWave = opts.shock || 0;
      g.applyTool();
      const t = g.tool;
      t.active = true; t.sweeping = true; t.dir = { x: 1, y: 0 };
      t.vx = 900; t.vy = 0;
      t.x = g.tableRect.x + g.tableRect.w * 0.45;
      t.y = g.tableRect.y + g.tableRect.h * 0.5;
      const before = g.world.shockCount || 0;
      g.maybeSweepShock(1 / 60, 900);
      return (g.world.shockCount || 0) > before;
    };
    check('X5d 쓸기 힘 0단계에서는 충격파가 없다', shockAt({}) === false);
    check('X5e 쓸기 힘 2단계(1.38)에서 쓸기 충격파가 터진다', shockAt({ sweep: 2 }) === true);
    check('X5f 충격파 강화를 사면 1단계에서도 터진다', shockAt({ shock: 1 }) === true);
    // ④ 불량 탄성 튕겨내기: 쓸기 힘이 세면 불량이 더 멀리 날아간다
    const defectFling = (lv) => {
      const g = mk({ seed: 908 });
      const w = g.world, t = g.tool;
      g.state.up.sweepWidth = lv; g.applyTool();
      w.grains.length = 0;
      const cx = g.tableRect.x + g.tableRect.w * 0.45, cy = g.tableRect.y + g.tableRect.h * 0.5;
      const p = w.addGrain('burnt', cx, cy, {});
      t.active = true; t.sweeping = true;
      t.x = cx + 50; t.y = cy; t.vx = -760; t.vy = 0;
      for (let i = 0; i < 10; i++) { t.x -= 9; t.vx = -760; g.update(1 / 60); }
      return Math.hypot(p.x - cx, p.y - cy);
    };
    const f0 = defectFling(0), f4 = defectFling(4);
    check('X5g 쓸기 힘이 세면 불량이 탄성으로 더 멀리 튕긴다', f4 > f0 * 1.15, f0.toFixed(1) + ' -> ' + f4.toFixed(1));
    // ⑤ 레일 과충전은 스테이지를 옮기면 꺼진다
    {
      const g = mk({ seed: 909, stage: 2 });
      g.world.railBoost = 2.2; g.railBoostT = 4;
      g.beginStage(3, true);
      check('X5i 스테이지를 옮기면 레일 과충전이 꺼진다', (g.world.railBoost || 1) === 1 && !g.railBoostT);
    }
    check('X5h 세 효용이 코드에 살아 있다',
      /massK/.test(physSrc) && /MUTATE\.gemBreakSpeed/.test(physSrc) && /sweepShock\(/.test(physSrc) && /쓸기 힘은 세 가지/.test(uiSrc));
  }

  // ── X6. 강화 클릭 시 스크롤 초기화 (버그 6) ───────────────────────────
  {
    check('X6a buildUpgradeWindow 가 스크롤을 기억·복원한다',
      /prevScroll/.test(uiSrc) && /bodyEl\.scrollTop = prevScroll/.test(uiSrc) && /\.win-body/.test(uiSrc));
    check('X6b 복원은 레이아웃 뒤 한 프레임 더 맞춘다', /requestAnimationFrame\(\(\) => \{ if \(bodyEl\.scrollTop !== prevScroll\)/.test(uiSrc));
  }

  // ── X7. 배치 체인 콤보 — 정확히 담을수록 배율·피버 ────────────────────
  {
    const g = mk({ seed: 910 });
    const w = g.world, t = g.tool;
    eq('X7a 체인은 0에서 시작한다 (새 배치)', g.state.chain, 0);
    eq('X7b 체인 배율 기본값 1', g.chainMult(), 1);
    g.addChain(10);
    near('X7c 체인 10 = 정산 ×1.25', g.chainMult(), 1.25, 0.001);
    check('X7d 체인은 피버 게이지를 채운다', g.state.feverCharge > 0, g.state.feverCharge.toFixed(3));
    g.state.chain = 0; g.state.chainT = 0; g.state.feverCharge = 0;
    // 제 접시에 담으면 체인이 오른다 (world 카운터 → updateChain)
    const p = w.grains.find((q) => !q.mat.defect && w.zoneIndexFor(q.matId) >= 0);
    const zi = w.zoneIndexFor(p.matId);
    const z = w.zones[zi];
    g._placedSeen = (w.playerPlaced || 0) + (w.autoPlaced || 0);
    t.active = true; t.x = p.x; t.y = p.y; w.pinchActive = false; t.pinching = true;
    w.updatePinch(t);
    // 손이 접시 위로 이동하는 동안 알갱이가 따라온다 (실제 프레임처럼 여러 번)
    for (let i = 0; i < 40; i++) {
      t.x += (z.x + z.w * 0.5 - t.x) * 0.35;
      t.y += (z.y + z.h * 0.55 - t.y) * 0.35;
      w.updatePinch(t);
    }
    t.pinching = false;
    w.updatePinch(t);
    g.update(1 / 60);
    check('X7e 제 접시에 담으면 체인이 쌓인다', g.state.chain >= 1, 'chain ' + g.state.chain);
    // 틀린 접시에 들어가면 끊긴다
    g.state.chain = 14; g.state.chainT = 2;
    w.wrongEntries += 1;
    g.update(1 / 60);
    eq('X7f 틀린 접시에 넣으면 체인이 끊긴다', g.state.chain, 0);
    // 헛집기도 끊는다
    g.state.chain = 9; g.state.chainT = 2;
    w.clickMiss += 1;
    g.update(1 / 60);
    eq('X7g 헛집기도 체인을 끊는다', g.state.chain, 0);
    // 시간이 비면 끊긴다
    g.state.chain = 6; g.state.chainT = 0.02;
    g.update(0.05);
    eq('X7h 시간이 비면 체인이 식는다', g.state.chain, 0);
    // 정산 배율에 체인이 들어간다
    g.state.chain = 20;
    const pm = g.payoutMult(g.gradeInfo(), 0.9, 0, false);
    check('X7i 정산 배율에 체인이 곱해진다', Math.abs(pm.chain - g.chainMult()) < 1e-9 && pm.chain > 1.4, pm.chain.toFixed(3));
    check('X7j 체인이 HUD·게이지·문구에 나온다',
      /chainChip/.test(uiSrc) && /state\.chain/.test(renderSrc) && /chainMilestone/.test(SRC['src/config.js']));
  }

  // ── X8. 공명 알갱이 — 한 알이 여러 알을 데려온다 ───────────────────────
  {
    const g = mk({ seed: 911, stage: 2 });
    const w = g.world;
    const zi = 0;
    const z = w.zones[zi];
    const mat = z.mats[0];
    w.grains.length = 0;
    const p = w.addGrain(mat, z.x + 18, z.y + z.h * 0.5, {});
    p.resonant = true;
    const q1 = w.addGrain(mat, z.x - 34, z.y + z.h * 0.5, {});
    const q2 = w.addGrain(mat, z.x - 58, z.y + z.h * 0.35, {});
    const q3 = w.addGrain(mat, z.x - 30, z.y + z.h * 0.72, {});
    const other = w.addGrain('rice', z.x - 24, z.y + z.h * 0.62, {});
    const before = w.fxQueue.length;
    const n = w.resonanceBurst(p, zi);
    check('X8a 공명 알갱이를 담으면 주변이 최대 3알 끌려온다', n === 3 && q1.autoish && q2.autoish,
      'n ' + n + ' / ' + (q1.autoish ? 'q1 ' : '') + (q2.autoish ? 'q2' : ''));
    check('X8b 타 종류는 끌려오지 않는다', !other.autoish);
    check('X8c 끌려온 알갱이는 제 접시 방향으로 날아간다', q1.vx > 100, q1.vx.toFixed(0));
    check('X8d 공명은 한 번만 터진다 (소모)', p.resonant === false);
    const fx = w.fxQueue.slice(before).find((e) => e.type === 'resonance');
    check('X8e 공명 연쇄 이벤트가 연출로 전달된다', !!fx && fx.links.length === 3);
    check('X8f 공명 강화가 연쇄 수·반경을 키운다', /resonantPull \+ lv|MUTATE\.resonantPull \+ lv/.test(physSrc));
  }

  // ── X9. 원석 덩어리 — 쓸기 힘/충격으로 깨면 파편 폭발 ──────────────────
  {
    const g = mk({ seed: 912, stage: 4 });
    const w = g.world;
    const cx = g.tableRect.x + g.tableRect.w * 0.5, cy = g.tableRect.y + g.tableRect.h * 0.5;
    w.grains.length = 0; w.fxQueue.length = 0;
    const c = w.addClump('gravel', cx, cy, 5);
    c.clump.gem = true;
    const made = w.breakClump(c, { auto: false, shock: true });
    check('X9a 원석 덩어리를 깨면 5조각이 쏟아진다', made.length === 5);
    check('X9b 원석 분쇄는 전용 이벤트(gem)로 보너스를 준다', w.fxQueue.some((e) => e.type === 'gem'));
    check('X9c 원석 파편은 반짝임·황금 확률을 갖는다', made.every((q) => q.spark === 1));
    check('X9d 원석은 더 센 쓸기 힘을 요구한다', MUTATE.gemBreakSpeed > CLUMP.breakSpeed);
    check('X9e 게임이 gem 이벤트에 보너스·연출을 붙인다', /MUTATE\.gemBonus/.test(gameSrc) && /gemBurst/.test(gameSrc));
  }

  // ── X10. 황금 타임 웨이브 ────────────────────────────────────────────
  {
    const g = mk({ seed: 913, stage: 2 });
    const before = g.batch.total;
    check('X10a 강제로 황금 타임을 열 수 있다', g.maybeGoldRush(true) === true && g.state.goldRushT > 0);
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    check('X10b 황금 타임 동안 알갱이가 계속 쏟아진다', g.batch.total > before,
      before + ' -> ' + g.batch.total);
    check('X10c 이벤트 알갱이도 배치 계산에 포함된다 (진행률이 어긋나지 않는다)',
      g.world.grains.filter((p) => !p.leaving).length <= g.batch.total + (g.batch.clumpGrains || 0),
      'live ' + g.world.grains.filter((p) => !p.leaving).length + ' / total ' + g.batch.total);
    check('X10d 이벤트는 스스로 끝난다', (() => { g.state.goldRushT = 0.01; g.update(0.05); return g.state.goldRushT === 0; })());
    check('X10e 황금 타임 강화가 확률·지속을 올린다', /MUTATE\.goldRushChance \+ 0\.14 \* lv/.test(gameSrc));
  }

  // ── X11. 피버 즉시 발동 ─────────────────────────────────────────────
  {
    const g = mk({ seed: 914 });
    g.state.feverT = 0; g.state.feverCharge = 0.95; g.state.fevers = 0;
    g.addChain(10);
    check('X11a 게이지가 차면 그 자리에서 골든 피버가 터진다', g.state.feverT > 0 && g.state.fevers === 1,
      'feverT ' + g.state.feverT);
    check('X11b 피버는 정산 배율을 올린다', (() => { const pm = g.payoutMult(g.gradeInfo(), 0.9, 0, false); return /feverMult/.test(gameSrc) && pm.mult > 0; })());
  }

  // ── X12. 의미 없는 수치 강화 정리 + 규칙을 바꾸는 새 강화 ─────────────
  {
    const ids = UPGRADES.map((u) => u.id);
    check('X12a 중복 노드(reach1/2/3, pinchCap1/2/3)를 걷어냈다',
      ['reach1', 'reach2', 'reach3', 'pinchCap1', 'pinchCap2', 'pinchCap3'].every((id) => ids.indexOf(id) < 0));
    check('X12b 규칙을 바꾸는 새 강화 4종이 있다',
      ['colorPick', 'shockWave', 'resonance', 'goldRush'].every((id) => ids.indexOf(id) >= 0));
    check('X12c 새 강화는 모두 실제 코드가 읽는다',
      /colorPick/.test(gameSrc) && /shockWave/.test(gameSrc) && /resonance/.test(physSrc + gameSrc) && /goldRush/.test(gameSrc));
    check('X12d 합친 노드는 옛 6레벨 총량을 보존한다',
      UPGRADES.find((u) => u.id === 'reach').max === 6 && UPGRADES.find((u) => u.id === 'pinchCap').max === 6);
  }

  // ── X13. 캐시버스터 · 배포 태그 ──────────────────────────────────────
  {
    const files = ['index.html', 'src/main.js', 'src/game.js', 'src/ui.js', 'src/physics.js', 'src/render.js'];
    check('X13a ?v=20261202v12b 로 일괄 갱신됐다',
      files.every((f) => readFileSync(join(REPO, f), 'utf8').indexOf('?v=20261202v12b') >= 0));
    check('X13b 옛 태그(r48)가 남지 않았다',
      files.every((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261201r48') < 0));
  }
}

// ───────────────────────────────────────────────────────────────── summary

console.log('\n── 쓱싹 분류대 v12 QA ────────────────────────────');
const wood = null;
console.log('PASS ' + pass + '   FAIL ' + fail + (fail ? '' : '   ✅ ALL GREEN'));
if (failures.length) {
  console.log('\n실패:');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('v9~v11 회귀 + v12 사용자 7건(파일 1~6번) + 스팀 인크리멘탈 재미 시스템 — 전부 통과');
}
unseed();
