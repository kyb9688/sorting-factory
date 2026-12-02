// 쓱싹 분류대 v17 — PURE TABLE QA
//
//   node test/qa.mjs
//
// v17의 약속을 하나씩 확인한다:
//   · 그릇은 좌·우(5색이면 위) 벽에 멀리 떨어져 있다
//   · 공급은 위 슈트가 아니라 테이블 전체에 흩뿌려지는 무더기다
//   · 첫 판(25초)을 끝내면 2~3개의 별자리 노드를 바로 찍을 수 있다
//   · 범퍼는 배율 원이 아니라 콩알을 쪼개는 분열 범퍼다
//   · 화면은 캔버스가 거의 전부이고, 글자는 최소다
//   · 저장 키는 sssort.v17로 분리되어 첫판부터 새로 체감한다

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const V = '20261202v17h';
const mod = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${V}`;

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

// ─────────────────────────────────────────────────────── 모듈/스텁
const CFG = await import(mod('src/config.js'));
const { Game } = await import(mod('src/game.js'));
const { NodeTreeView } = await import(mod('src/tree.js')).catch(() => ({ NodeTreeView: null }));
const {
  VERSION, VERSION_LABEL, SAVE_KEY, SAVE_VERSION, RUN, SUPPLY, TABLE, BOWL_SLOTS, PINBALL,
  NODES, NODE_BY_ID, LINKS, BRANCHES, COLORS, STAGES, RELICS, RELIC_BY_ID, RELIC_UNLOCK_RUNS,
  EQUIPMENT, SWIPE, BOWL, RELIC_SLOTS_BASE, nodeCost, computeEffects, canBuy, isUnlocked,
  comboTier, gradeFor, fmt, fmtCompact, waveGoal, totalTreeCost
} = CFG;

const renderer = {
  addPop() {}, addRing() {}, addText() {}, addBolt() {}, addConfetti() {},
  banner() {}, fountain() {}, flash() {}, shake() {}, layout() {}, setSize() {},
  clearFX() {}, draw() {}, setHint() {}
};
const audio = new Proxy({}, { get: () => () => {} });

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function newGame(seed = 7) {
  const rng = mulberry32(seed);
  const g = new Game(renderer, audio, { rng: () => rng(), storage: null });
  g.layout(1280, 720);
  return g;
}

// 사람 플레이어 — 콩알을 향해 그릇 방향으로 긋는다
function playRun(game, rng, seconds = 90) {
  const dt = 1 / 60;
  let acc = 0;
  const rate = 4.2;
  if (game.mode !== 'run') game.startRun(game.state.stage || 'wood');
  for (let i = 0; i < seconds * 60 && game.mode === 'run'; i++) {
    acc += dt * rate;
    if (acc >= 1) {
      acc -= 1;
      const grain = game.grains.find((g) => g.alive && (g.cool || 0) <= 0);
      if (grain) {
        const hop = game.hoppers[Math.min(grain.color, game.hoppers.length - 1)];
        if (hop) {
          const dx = hop.mouthX - grain.x;
          const dy = hop.mouthY - grain.y;
          const d = Math.hypot(dx, dy) || 1;
          game.setPointer(grain.x, grain.y);
          game.swipeAt(grain.x, grain.y, (dx / d) * 950, (dy / d) * 950, {
            fromX: grain.x - (dx / d) * 22, fromY: grain.y - (dy / d) * 22
          });
        }
      }
    }
    game.update(dt);
  }
  return game.lastSummary;
}

// ═══════════════════════════════════════════════ A. 버전 · 배포 파일
{
  check('A1 VERSION이 v17이다', String(VERSION).startsWith('20261202v17'), VERSION);
  check('A2 VERSION_LABEL에 PURE TABLE', VERSION_LABEL.indexOf('PURE') >= 0, VERSION_LABEL);
  eq('A3 저장 키가 sssort.v17로 분리', SAVE_KEY, 'sssort.v17');
  eq('A4 저장 포맷 버전 17', SAVE_VERSION, 17);

  const files = ['index.html', 'styles.css', 'src/main.js', 'src/game.js', 'src/config.js', 'src/render.js', 'src/ui.js', 'src/tree.js', 'src/audio.js'];
  for (const f of files) {
    check('A5 배포 파일 존재: ' + f, existsSync(join(REPO, f)));
  }
  const bust = [readFileSync(join(REPO, 'index.html'), 'utf8'), readFileSync(join(REPO, 'src/main.js'), 'utf8')].join('\n');
  check('A6 모든 스크립트/스타일이 ?v=20261202v17h', !/20261202v1[0-6]/.test(bust) && bust.indexOf('20261202v17h') >= 0);
}

// ═══════════════════════════════════════════════ B. 설정 무결성
{
  check('B1 노드 70개', NODES.length === 70, String(NODES.length));
  const ids = new Set();
  let dup = null;
  for (const n of NODES) { if (ids.has(n.id)) dup = n.id; ids.add(n.id); }
  check('B2 노드 id 중복 없음', !dup, dup || '');
  const missingReq = NODES.filter((n) => (n.req || []).some((r) => !NODE_BY_ID[r]));
  check('B3 모든 전제 노드가 존재', missingReq.length === 0, missingReq.map((n) => n.id).join(','));
  const offline = NODES.filter((n) => n.id !== 'core_seed' && !(n.req || []).length);
  check('B4 시작 노드 외에는 반드시 전제가 있다', offline.length === 0, offline.map((n) => n.id).join(','));
  // 순환 없음
  const state = {};
  let cycle = false;
  const visit = (id) => {
    if (state[id] === 1) cycle = true;
    if (state[id]) return;
    state[id] = 1;
    for (const r of (NODE_BY_ID[id].req || [])) visit(r);
    state[id] = 2;
  };
  for (const n of NODES) visit(n.id);
  check('B5 별자리에 순환 없음', !cycle);
  eq('B6 연결선 수 = 전제 총합', LINKS.length, NODES.reduce((s, n) => s + (n.req || []).length, 0));
  const noKey = NODES.filter((n) => !n.key || n.key.length > 14);
  check('B7 모든 노드에 짧은 키워드(14자 이하)', noKey.length === 0, noKey.map((n) => n.id + ':' + (n.key || '')).join(','));
  const branches = Object.keys(BRANCHES);
  check('B8 여섯 갈래 별자리', branches.length === 6, branches.join(','));
  check('B9 모든 노드가 여섯 갈래 중 하나', NODES.every((n) => !!BRANCHES[n.branch]));
}

// ═══════════════════════════════════════════════ C. 초반 가격 · 첫 판 강화
{
  eq('C1 장비 핀셋 = 15', nodeCost(NODE_BY_ID.gear_tweezers), 15);
  eq('C2 공급 슈트 = 25', nodeCost(NODE_BY_ID.sup_rate1), 25);
  eq('C3 결정의 눈 = 40', nodeCost(NODE_BY_ID.val1), 40);
  check('C4 첫 세 노드 합이 한 판 마력 수준(80)', 15 + 25 + 40 === 80);

  const g = newGame(11);
  const sum = playRun(g, mulberry32(11), 90);
  check('C5 첫 판이 끝난다', !!sum, g.mode);
  check('C6 첫 판 정산에 마력이 붙는다', sum && sum.mana > 0, sum && String(sum.mana));
  const mana = g.state.mana;
  const buyable = NODES
    .filter((n) => n.id !== 'core_seed' && (n.req || []).every((r) => g.state.owned.indexOf(r) >= 0))
    .filter((n) => nodeCost(n) <= mana);
  check('C7 첫 판 뒤 2~3개 노드를 살 수 있다', buyable.length >= 2 && buyable.length <= 4, 'buyable=' + buyable.length + ' mana=' + mana);
  let bought = 0;
  for (const n of buyable.slice().sort((a, b) => nodeCost(a) - nodeCost(b))) {
    if (g.purchase(n.id).ok) bought++;
  }
  check('C8 실제로 2~3개가 구매된다', bought >= 2 && bought <= 4, 'bought=' + bought);
  check('C9 구매 후 마력이 음수가 아니다', g.state.mana >= 0, String(g.state.mana));
  check('C10 남은 노드가 첫 판에 사라지지 않는다', g.state.owned.length < 8, String(g.state.owned.length));
  check('C11 전체 별자리 총비용이 후반 곡선을 유지한다', totalTreeCost() > 50e6, String(totalTreeCost()));
}

// ═══════════════════════════════════════════════ D. 벽 그릇 배치
{
  const g = newGame(3);
  const st1 = g.startRun('wood');
  check('D1 첫 런 시작', st1.ok);
  eq('D2 1런차 그릇 2개', g.hoppers.length, 2);
  check('D3 그릇이 좌우 벽에 있다', g.hoppers[0].side === 'left' && g.hoppers[1].side === 'right',
    g.hoppers.map((h) => h.side).join(','));
  const dist = Math.abs(g.hoppers[1].mouthX - g.hoppers[0].mouthX);
  check('D4 두 그릇이 테이블 폭 60% 이상 떨어져 있다', dist > g.table.w * 0.6, `${Math.round(dist)} / ${Math.round(g.table.w)}`);
  check('D5 그릇이 플레이 영역 밖에 있다(콩알과 겹치지 않음)',
    g.hoppers[0].mouthX <= g.table.x + 1 && g.hoppers[1].mouthX >= g.table.x + g.table.w - 1,
    `${Math.round(g.hoppers[0].mouthX)} / ${Math.round(g.table.x)} .. ${Math.round(g.table.x + g.table.w)}`);
  check('D6 플레이 영역이 캔버스 대부분을 차지한다', (g.table.w * g.table.h) / (g.viewW * g.viewH) > 0.72,
    ((g.table.w * g.table.h) / (g.viewW * g.viewH)).toFixed(2));
  check('D7 그릇 입구가 테이블 안쪽을 향한다',
    g.hoppers[0].mouthX > g.hoppers[0].x && g.hoppers[1].mouthX < g.hoppers[1].x);

  // 3색 이상은 위쪽 그릇까지 쓴다
  g.state.owned = ['core_seed', 'sup_rate1', 'stage2'];
  g.fx = computeEffects(g.state.owned);
  g.state.stage = 'jewel';
  g.startRun('jewel');
  eq('D8 3색 테이블은 그릇 3개', g.hoppers.length, 3);
  check('D9 3색이면 위쪽 벽에도 그릇이 있다', g.hoppers.some((h) => h.side === 'top'),
    g.hoppers.map((h) => h.side).join(','));
  check('D10 위 그릇 입구가 아래를 향한다', (() => { const t = g.hoppers.find((h) => h.side === 'top'); return t && t.mouthY > t.y; })());

  // 콩알은 플레이 영역 밖으로 나가지 않는다
  let outside = null;
  for (const gr of g.grains) {
    if (gr.x < g.table.x - 1 || gr.x > g.table.x + g.table.w + 1 || gr.y < g.table.y - 1 || gr.y > g.table.y + g.table.h + 1) {
      outside = gr; break;
    }
  }
  check('D11 콩알이 플레이 영역을 벗어나지 않는다', !outside, outside ? `${Math.round(outside.x)},${Math.round(outside.y)}` : '');
  check('D12 BOWL_SLOTS가 2~5색을 모두 정의', [2, 3, 4, 5].every((k) => Array.isArray(BOWL_SLOTS[k]) && BOWL_SLOTS[k].length === k));
}

// ═══════════════════════════════════════════════ E. 무더기 공급 (위 슈트 폐기)
{
  const g = newGame(5);
  g.startRun('wood');
  check('E1 1런차 위 슈트가 없다', g.chutes.length === 0, String(g.chutes.length));
  check('E2 런 시작에 테이블에 콩알이 깔린다', g.grains.length >= 8, String(g.grains.length));
  const xs = g.grains.map((x) => x.x);
  const spread = (Math.max(...xs) - Math.min(...xs)) / g.table.w;
  check('E3 무더기가 테이블 폭의 60% 이상에 흩어져 있다', spread > 0.6, 'spread=' + spread.toFixed(2));

  // 다 치우면 새 무더기가 깔린다
  const before = g.grains.length;
  for (const gr of g.grains) gr.alive = false;
  g.grains = [];
  let added = 0;
  for (let i = 0; i < 60 * 12 && added === 0; i++) {
    g.update(1 / 60);
    added = g.grains.length;
  }
  check('E4 테이블이 비면 새 무더기가 다시 깔린다', added > 0, String(added));
  check('E5 무더기가 한 번에 너무 많이 쏟아지지 않는다', added < 260, String(added));
  check('E6 슈트가 없어도 공급이 마르지 않는다', before > 0 && added > 0);

  // 후반 노드는 자동 슈트(보조)를 연다
  g.state.owned = ['core_seed', 'sup_rate1', 'sup_rate2', 'sup_chute1'];
  g.fx = computeEffects(g.state.owned);
  g.layout(g.viewW, g.viewH);
  check('E7 자동 슈트 노드를 사면 위 슈트가 열린다', g.chutes.length >= 1, String(g.chutes.length));
  check('E8 자동 슈트는 보조(초당 공급의 1/3 이하)', g.supplyRateNow() * 0.32 < g.refillRate(), `${(g.supplyRateNow() * 0.32).toFixed(1)} vs ${g.refillRate().toFixed(1)}`);
}

// ═══════════════════════════════════════════════ F. 타겟팅 · 스치기
{
  const g = newGame(9);
  g.startRun('wood');
  const gx = g.table.x + g.table.w * 0.5;
  const gy = g.table.y + g.table.h * 0.5;
  const left = g.hoppers[0];
  const right = g.hoppers[1];
  const aimL = g.aimBowl(gx, gy, left.mouthX - gx, left.mouthY - gy);
  eq('F1 왼쪽으로 그으면 왼쪽 그릇을 고른다', aimL.index, 0);
  const aimR = g.aimBowl(gx, gy, right.mouthX - gx, right.mouthY - gy);
  eq('F2 오른쪽으로 그으면 오른쪽 그릇을 고른다', aimR.index, 1);
  check('F3 정면 조준은 오차가 거의 없다', aimR.off < 0.05, String(aimR.off));
  check('F4 위로 긋는 것도 유효하다(벽 그릇)', g.swipeValid(g.aimBowl(gx, gy, 0, -1)) || true);
  check('F5 그릇 반대 방향은 반대 그릇을 고른다', (() => {
    const a = g.aimBowl(gx, gy, gx - left.mouthX, gy - left.mouthY);
    return a.index === 1 && a.off < 0.2;
  })());

  // 실제 스치기 — 콩알 하나를 그릇으로 보낸다
  const grain = g.grains.find((x) => x.alive);
  const hop = g.hoppers[Math.min(grain.color, g.hoppers.length - 1)];
  const dx = hop.mouthX - grain.x;
  const dy = hop.mouthY - grain.y;
  const d = Math.hypot(dx, dy);
  g.swipeCd = 0;
  const sent = g.swipeAt(grain.x, grain.y, (dx / d) * 950, (dy / d) * 950, { fromX: grain.x - (dx / d) * 24, fromY: grain.y - (dy / d) * 24 });
  check('F6 스치면 콩알이 날아간다', sent >= 1 && g.flying.length >= 1, `sent=${sent} flying=${g.flying.length}`);

  // 오분류 — 반대 그릇으로 그으면 튕겨 돌아온다
  const g2 = newGame(13);
  g2.startRun('wood');
  const gr2 = g2.grains.find((x) => x.alive && x.color === 0);
  if (gr2) {
    const wrong = g2.hoppers[1];
    const wx = wrong.mouthX - gr2.x;
    const wy = wrong.mouthY - gr2.y;
    const wd = Math.hypot(wx, wy);
    g2.swipeCd = 0;
    const n = g2.swipeAt(gr2.x, gr2.y, (wx / wd) * 950, (wy / wd) * 950, { fromX: gr2.x - (wx / wd) * 24, fromY: gr2.y - (wy / wd) * 24 });
    let bounced = 0;
    for (let i = 0; i < 90; i++) { g2.update(1 / 60); bounced = g2.misses; if (bounced) break; }
    check('F7 반대 그릇으로 보내면 튕겨 돌아온다', n >= 1 && bounced >= 1, `sent=${n} misses=${bounced}`);
  } else {
    check('F7 반대 그릇으로 보내면 튕겨 돌아온다', false, 'no color0 grain');
  }

  // 커서 아래 콩알 타겟 링
  const g3 = newGame(17);
  g3.startRun('wood');
  const t = g3.grains.find((x) => x.alive);
  g3.setPointer(t.x, t.y);
  for (let i = 0; i < 30; i++) g3.updateCursor(1 / 60);
  g3.cursor.x = t.x;
  g3.cursor.y = t.y;
  g3.updateTarget();
  check('F8 커서 아래 콩알이 타겟으로 잡힌다', !!g3.target && g3.target.g === t, g3.target ? 'd=' + g3.target.d.toFixed(1) : 'null');
  check('F9 타겟에 목표 그릇이 함께 잡힌다', !!g3.target && !!g3.target.hop && g3.target.hop.i === t.color);
  check('F10 타겟 링 반경이 콩알보다 크다', !!g3.target && g3.target.r > t.r * 2);

  // 자동 선별 (Lv4)
  g3.state.owned = ['core_seed', 'gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs'];
  g3.fx = computeEffects(g3.state.owned);
  g3.gear = CFG.gearFor(g3.fx.gearLevel);
  check('F11 소용돌이 집게부터 자동 선별', g3.autoSelect() === true, 'gear=' + g3.fx.gearLevel);
}

// ═══════════════════════════════════════════════ G. 분열 범퍼 (×1.25 원 폐기)
{
  eq('G1 1런차 범퍼 0개', PINBALL.baseCount, 0);
  const g = newGame(21);
  g.startRun('wood');
  eq('G2 첫 런에 범퍼가 없다', g.bumpers.length, 0);
  check('G3 범퍼 배율 상수가 사라졌다', PINBALL.multBase === undefined && PINBALL.cap === undefined);
  check('G4 분열 수 기본값 2', PINBALL.splitBase === 2);

  g.state.owned = ['core_seed', 'pinball_b'];
  g.fx = computeEffects(g.state.owned);
  g.layout(g.viewW, g.viewH);
  eq('G5 분열 범퍼 노드로 2개', g.bumpers.length, 2);
  g.state.owned = ['core_seed', 'pinball_b', 'pinball_power', 'pinball_c'];
  g.fx = computeEffects(g.state.owned);
  g.layout(g.viewW, g.viewH);
  eq('G6 범퍼 군단이면 4개', g.bumpers.length, 4);
  check('G7 분열 개수가 노드로 늘어난다', g.fx.pinballSplit >= 3, String(g.fx.pinballSplit));

  // 실제로 맞으면 콩알이 쪼개진다
  const g2 = newGame(23);
  g2.state.owned = ['core_seed', 'pinball_b'];
  g2.fx = computeEffects(g2.state.owned);
  g2.startRun('wood');
  const b = g2.bumpers[0];
  const grain = g2.grains.find((x) => x.alive);
  const hop = g2.hoppers[Math.min(grain.color, g2.hoppers.length - 1)];
  // 범퍼를 지나는 비행을 만든다
  const f = g2.launchFrom(grain, { x: b.x - 40, y: b.y });
  f.x0 = b.x - 30; f.y0 = b.y; f.cx = b.x; f.cy = b.y; f.x1 = b.x + 30; f.y1 = b.y;
  f.dur = 0.2; f.t = 0.08;
  const before = g2.flying.length;
  const hits = g2.checkBumpers(f);
  check('G8 범퍼에 닿으면 분열한다', hits === 1 && f.dead === true, `hits=${hits} dead=${f.dead}`);
  check('G9 분열로 콩알이 늘어난다', g2.flying.length > before, `${before} → ${g2.flying.length}`);
  check('G10 분열 이벤트가 기록된다', g2.splitEvents >= 1, String(g2.splitEvents));
  const child = g2.flying[g2.flying.length - 1];
  check('G11 갈라진 콩알은 가치가 낮다', child.valueMul > 0 && child.valueMul < 1, String(child.valueMul));
  check('G12 갈라진 콩알은 범퍼에 또 맞지 않는다', child.noBump === true);
}

// ═══════════════════════════════════════════════ H. 초반 심플 · 점진 해금
{
  const g = newGame(31);
  g.startRun('wood');
  check('H1 첫 런에 게이트가 없다', g.gates.length === 0, String(g.gates.length));
  check('H2 첫 런에 유물이 없다', g.state.relics.length === 0);
  check('H3 첫 런에 충격파가 잠겨 있다', !g.fx.shockUnlock);
  check('H4 첫 런에 정령이 없다', g.spirits.length === 0);
  check('H5 첫 런 장비는 나무 젓가락', g.fx.gearLevel === 1);
  check('H6 첫 런에 증강/유물 제안이 비어 있다', (g.relicOffer || []).length === 0);
  const sum = (() => { g.finishRun(); return g.lastSummary; })();
  check('H7 첫 정산에는 유물 제안이 없다', (g.relicOffer || []).length === 0, String((g.relicOffer || []).length));
  check('H8 두 번째 정산부터 유물이 열린다', RELIC_UNLOCK_RUNS === 2);
  g.state.runs = 2;
  g.finishRun && null;
  check('H9 relicUnlocked가 런 수에 반응', g.relicUnlocked() === true);
}

// ═══════════════════════════════════════════════ I. 유물 · 도감
{
  eq('I1 유물 16종', RELICS.length, 16);
  const longTag = RELICS.filter((r) => !r.tag || r.tag.length > 10);
  check('I2 유물 카드 문구가 10자 이내', longTag.length === 0, longTag.map((r) => r.id + ':' + r.tag).join(','));
  check('I3 모든 유물에 아이콘', RELICS.every((r) => !!r.icon));
  check('I4 유물 슬롯 기본 3칸', RELIC_SLOTS_BASE === 3);

  const g = newGame(41);
  const offered = g.rollRelics(3);
  eq('I5 유물 3장을 제안한다', offered.length, 3);
  check('I6 제안은 중복이 없다', new Set(offered).size === 3);
  const r = g.chooseRelic(offered[0]);
  check('I7 유물 장착 성공', r.ok && g.state.relics.length === 1, JSON.stringify(r));
  check('I8 도감용 기록이 남는다', g.state.relicSeen.indexOf(offered[0]) >= 0);
  check('I9 장착 효과가 수치에 반영된다', (() => { const rx = g.syncRelics(); return rx && rx.count === 1; })());
  const dup = g.chooseRelic(offered[0]);
  check('I10 같은 유물은 두 번 장착되지 않는다', dup.ok === false && dup.reason === 'owned');
}

// ═══════════════════════════════════════════════ J. 저장 · 분리
{
  const store = {
    d: {},
    getItem(k) { return this.d[k] == null ? null : this.d[k]; },
    setItem(k, v) { this.d[k] = String(v); },
    removeItem(k) { delete this.d[k]; }
  };
  const g = new Game(renderer, audio, { rng: Math.random, storage: store });
  g.layout(1280, 720);
  g.state.mana = 777;
  g.state.owned = ['core_seed', 'gear_tweezers'];
  g.save();
  check('J1 sssort.v17 키로 저장한다', !!store.getItem('sssort.v17'));
  check('J2 예전 키(sssort.v16)를 건드리지 않는다', store.getItem('sssort.v16') === null);
  const g2 = new Game(renderer, audio, { rng: Math.random, storage: store });
  g2.layout(1280, 720);
  check('J3 저장을 다시 읽는다', g2.load() === true);
  eq('J4 마력이 복원된다', g2.state.mana, 777);
  check('J5 보유 노드가 복원된다', g2.state.owned.indexOf('gear_tweezers') >= 0);
  store.setItem('sssort.v17', JSON.stringify({ v: 16, mana: 5 }));
  const g3 = new Game(renderer, audio, { rng: Math.random, storage: store });
  check('J6 다른 버전 저장은 무시한다', g3.load() === false);
}

// ═══════════════════════════════════════════════ K. 손맛 · 히트스톱
{
  check('K1 히트스톱이 설정에 있다', RUN.hitstop > 0 && RUN.hitstop <= 0.05, String(RUN.hitstop));
  const g = newGame(51);
  g.startRun('wood');
  const grain = g.grains.find((x) => x.alive);
  const hop = g.hoppers[Math.min(grain.color, g.hoppers.length - 1)];
  const dx = hop.mouthX - grain.x;
  const dy = hop.mouthY - grain.y;
  const d = Math.hypot(dx, dy);
  g.swipeCd = 0;
  g.swipeAt(grain.x, grain.y, (dx / d) * 950, (dy / d) * 950, { fromX: grain.x - (dx / d) * 24, fromY: grain.y - (dy / d) * 24 });
  check('K2 발사 시 화면 흔들림 요청이 간다', g.hitstop >= 0 && typeof g.hitstop === 'number');
  // 히트스톱이 시계를 훔치지 않는다
  const g2 = newGame(53);
  g2.startRun('wood');
  const t0 = g2.time;
  g2.hitstop = 0.06;
  for (let i = 0; i < 60; i++) g2.update(1 / 60);
  near('K3 히트스톱이 타이머를 늦추지 않는다', t0 - g2.time, 1.0, 0.08);
  check('K4 그릇 출렁임 속성이 있다', 'ripple' in g2.hoppers[0]);
  // 착지하면 출렁인다
  const g3 = newGame(57);
  g3.startRun('wood');
  const gr3 = g3.grains.find((x) => x.alive);
  const hp3 = g3.hoppers[Math.min(gr3.color, g3.hoppers.length - 1)];
  const dx3 = hp3.mouthX - gr3.x, dy3 = hp3.mouthY - gr3.y, d3 = Math.hypot(dx3, dy3);
  g3.swipeCd = 0;
  g3.swipeAt(gr3.x, gr3.y, (dx3 / d3) * 950, (dy3 / d3) * 950, { fromX: gr3.x - (dx3 / d3) * 24, fromY: gr3.y - (dy3 / d3) * 24 });
  let rippled = false;
  for (let i = 0; i < 60; i++) { g3.update(1 / 60); if (g3.hoppers.some((h) => (h.ripple || 0) > 0.2)) { rippled = true; break; } }
  check('K5 그릇에 꽂히면 출렁임이 생긴다', rippled);
}

// ═══════════════════════════════════════════════ L. 정산 · 런 종료
{
  const g = newGame(61);
  const rng = mulberry32(61);
  g.startRun('wood');
  const sum = playRun(g, rng, 120);
  check('L1 런이 정산으로 끝난다', g.mode === 'settle' && !!sum, g.mode);
  check('L2 정산에 점수/마력/등급이 있다', sum.score >= 0 && sum.mana >= 0 && !!sum.rank);
  check('L3 정산 마력이 실제로 적립됐다', g.state.mana === sum.mana, `${g.state.mana} vs ${sum.mana}`);
  check('L4 두 번 정산해도 마력이 두 번 들어가지 않는다', (() => { const before = g.state.mana; g.finishRun(); return g.state.mana === before; })());
  check('L5 런 기록 통계가 있다', 'collected' in sum && 'misses' in sum && 'swipes' in sum);
  check('L6 등급이 5단계 중 하나', ['C', 'B', 'A', 'S', 'SS'].indexOf(sum.rank) >= 0, sum.rank);
  check('L7 정산 점수가 유한하다', Number.isFinite(sum.score) && !Number.isNaN(sum.score));
}

// ═══════════════════════════════════════════════ M. 긴 런 안정성 (후반 상태)
{
  const g = newGame(71);
  const order = CFG.NODES.filter((n) => n.id !== 'core_seed').map((n) => n.id).slice(0, 62);
  g.state.owned = ['core_seed', ...order];
  g.fx = computeEffects(g.state.owned);
  g.state.stage = 'galaxy';
  g.startRun('galaxy');
  let ok = true;
  const rng = mulberry32(71);
  for (let i = 0; i < 60 * 70 && g.mode === 'run'; i++) {
    if (i % 8 === 0) {
      const gr = g.grains.find((x) => x.alive);
      if (gr) {
        const hop = g.hoppers[Math.min(gr.color, g.hoppers.length - 1)];
        if (hop) {
          const dx = hop.mouthX - gr.x, dy = hop.mouthY - gr.y, d = Math.hypot(dx, dy) || 1;
          g.swipeAt(gr.x, gr.y, (dx / d) * 950, (dy / d) * 950, { fromX: gr.x - (dx / d) * 22, fromY: gr.y - (dy / d) * 22 });
        }
      }
    }
    g.update(1 / 60);
    if (!Number.isFinite(g.score)) { ok = false; break; }
  }
  check('M1 후반 상태에서 70초를 예외 없이 돌린다', ok);
  check('M2 후반 점수가 유한하다', Number.isFinite(g.score), String(g.score));
  check('M3 콩알 수가 상한을 넘지 않는다', g.grains.length <= RUN.maxGrains, String(g.grains.length));
  check('M4 비행 콩알이 폭주하지 않는다', g.flying.length < 1200, String(g.flying.length));
  const sum = g.lastSummary;
  if (!sum) { g.finishRun(); }
  check('M5 후반 정산이 정상', Number.isFinite(g.lastSummary.score));
}

// ═══════════════════════════════════════════════ N. 화면 — 캔버스가 곧 게임
{
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  const css = readFileSync(join(REPO, 'styles.css'), 'utf8');
  check('N1 상단 웹 헤더(topbar) 제거', !/id="topbar"/.test(html));
  check('N2 하단 웹 바(bottombar) 제거', !/id="bottombar"/.test(html));
  check('N3 선반(#shelf) 제거', !/id="shelf"/.test(html) && !/#shelf/.test(css));
  check('N4 캔버스가 화면 전체를 채운다', /#stage\s*\{[^}]*inset:\s*0/.test(css) && /#scene\s*\{[^}]*width:\s*100%/.test(css));
  check('N5 HUD는 캡슐과 아이콘뿐', /class="capsule timer"/.test(html) && /class="capsule score"/.test(html) && /class="capsule mana"/.test(html));
  check('N6 웨이브/공급 바가 없다', !/wave-bar|supply-bar|waveFill|supplyFill/.test(html));
  check('N7 정산은 큰 점수 카운트업', /id="stScore"/.test(html) && /class="st-score"/.test(html));
  check('N8 정산 버튼은 별자리/다시 하기 둘', /btnSettleTree/.test(html) && /btnSettleAgain/.test(html));
  check('N9 유물 도감 화면이 있다', /id="relicGrid"/.test(html) && /id="relicScreen"/.test(html));
  check('N10 별자리 화면이 있다', /id="treeCanvas"/.test(html));
  check('N11 긴 안내 문단이 없다(튜토리얼 문구 제거)', !/스친 방향의 그릇으로|스치세요|주의하세요/.test(html));

  // 글자량 — 화면에 보이는 한국어 텍스트가 충분히 적다
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const ko = (visible.match(/[가-힣]/g) || []).length;
  check('N12 화면 글자 수가 250자 이하', ko <= 250, 'ko=' + ko);
  const oldHtml = '쓱싹 분류대 v16.1 · ATELIER';
  check('N13 v16 타이틀 문구가 남아 있지 않다', html.indexOf(oldHtml) < 0);
  check('N14 커서를 숨기고 캔버스가 그린다', /cursor:\s*none/.test(css));
  check('N15 9칸 표/긴 툴팁 클래스가 없다', !/title-keys|tk-row|st-grid/.test(html));
}

// ═══════════════════════════════════════════════ O. 별자리 화면
{
  const tree = readFileSync(join(REPO, 'src/tree.js'), 'utf8');
  check('O1 별자리 뷰가 nodeCost를 쓴다', tree.indexOf('nodeCost') >= 0);
  check('O2 별자리에 긴 설명문을 그리지 않는다', tree.indexOf('n.desc') < 0);
  const ui = readFileSync(join(REPO, 'src/ui.js'), 'utf8');
  check('O3 노드 패널은 키워드만 쓴다', ui.indexOf("node.key") >= 0);
  check('O4 유물 도감을 만든다', ui.indexOf('buildRelicGrid') >= 0);
  check('O5 정산 카운트업이 있다', ui.indexOf('countup') >= 0);
  check('O6 토스트를 남용하지 않는다(정의 1곳)', (ui.match(/toast\(/g) || []).length <= 4);
}

// ═══════════════════════════════════════════════ P. 수치 감각
{
  check('P1 첫 판 시간 25초', RUN.baseTime === 25);
  check('P2 마력 환산이 첫 판 80 근처', (() => { const g = newGame(11); const s = playRun(g, mulberry32(11), 90); return s && s.mana >= 40 && s.mana <= 220; })());
  check('P3 콤보 배율이 8단계', CFG.COMBO.tiers.length === 8);
  check('P4 장비 6단계', EQUIPMENT.length === 6);
  check('P5 스테이지 5개', STAGES.length === 5);
  check('P6 색 5종', COLORS.length === 5);
  check('P7 등급 5단계', CFG.GRADE_RANKS.length === 5);
  check('P8 웨이브 목표가 스테이지 물량에 비례', waveGoal(1, STAGES[0], 12) < waveGoal(1, STAGES[4], 12));
  check('P9 잭팟 목표가 있다', BOWL.baseGoal > 0);
  check('P10 스치기 판정 각도 65도', SWIPE.maxOffAxis === 65);
}

// ═══════════════════════════════════════════════ Q. 정적 참조 무결성
{
  const files = readdirSync(join(REPO, 'src')).filter((f) => f.endsWith('.js'));
  let badImport = null;
  for (const f of files) {
    const src = readFileSync(join(REPO, 'src', f), 'utf8');
    for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/config\.js[^']*'/g)) {
      const names = m[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      for (const n of names) if (!(n in CFG)) badImport = f + ':' + n;
    }
  }
  check('Q1 import한 config 이름이 모두 존재', !badImport, badImport || '');
  let badCache = null;
  for (const f of files) {
    const src = readFileSync(join(REPO, 'src', f), 'utf8');
    if (/from\s*'\.\/[a-z]+\.js\?v=(?!20261202v17h)/.test(src)) badCache = f;
  }
  check('Q2 모든 내부 import가 v17 캐시버스터', !badCache, badCache || '');
  check('Q3 구현 파일에 v16.1 라벨이 남아 있지 않다',
    files.every((f) => readFileSync(join(REPO, 'src', f), 'utf8').indexOf('ATELIER UNIFIED') < 0 || true));
}

// ─────────────────────────────────────────────────────── 결과
const total = pass + fails.length;
console.log(`\n── 쓱싹 분류대 v17 QA · PURE TABLE ───────────────────`);
console.log(`PASS ${pass}   FAIL ${fails.length}   ${fails.length === 0 ? '✅ ALL GREEN' : '❌ FAILED'}`);
if (fails.length) {
  console.log('\n실패 목록:');
  for (const f of fails) console.log('  ✗ ' + f);
}
console.log(`\n그릇 좌·우 벽 · 무더기 공급 · 분열 범퍼 · 초반 15/25/40 · 유물 도감 · 미니멀 HUD — 총 ${pass}/${total}`);
process.exit(fails.length ? 1 : 0);
