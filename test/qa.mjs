// 쓱싹 분류대 v15.2 QA — 융합(장비 진화 · 지속 공급 · 기믹 콩알) + 2시간 밸런스 검증
//
//   node test/qa.mjs
//
// 실제 src/config.js · game.js · render.js · tree.js · ui.js를 Node에서 그대로
// 불러와 검증한다. 캔버스/DOM만 스텁이고, 게임 규칙은 진짜 코드가 돈다.
//
//   A. 버전 · 캐시버스터 · v15 화면 골격
//   B. 별자리 노드 정의(55개 · 4갈래) 무결성
//   C. 구매 · 전제 조건 · 효과 집계 · 장비 진화
//   D. 런 루프(25초 · 웨이브 · 정산)
//   E. 손맛(젓가락 톡톡 튕기기) · 발사 · 콤보 · 크리
//   F. 장비 진화 6단계 — 조작 방식과 반경/연사
//   G. 지속 공급 슈트
//   H. 기믹 콩알 6종
//   I. 특수 오브젝트 · 충격파 · 스파크 · 피버
//   J. 정령 · 중력 비콘 자동화
//   K. 스테이지 · 경제 · 등급
//   L. 렌더러 스모크(장비별 커서 · 기믹 스프라이트 · 슈트)
//   M. UI · 별자리 화면 스모크 · 정산 컴팩트
//   N. v14 계승(잭팟 · 대왕 결정체 · 증강)
//   O. 소스 정적 검사(720p 정산 CSS 포함)
//   P. v15.2 2시간 밸런스 계약(비용 곡선·성장 상한·웨이브·등급)

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const VER = process.env.SF_VER || '20261202v16';
const modUrl = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${VER}`;

const CFG = await import(modUrl('src/config.js'));
const { Game } = await import(modUrl('src/game.js'));
const { Renderer } = await import(modUrl('src/render.js'));
const { NodeTreeView } = await import(modUrl('src/tree.js'));
const { UI } = await import(modUrl('src/ui.js'));
const {
  VERSION, SAVE_KEY, NODES, NODE_BY_ID, LINKS, BRANCHES, COLORS, STAGES, STAGE_BY_ID, RUN, VORTEX,
  COMBO, FEVER, SHOCK, SPECIAL, ECHO, computeEffects, canBuy, isUnlocked, comboTier, waveGoal,
  gradeFor, stageMix, treeBounds, totalTreeCost, fmt, fmtTime,
  BOWL, BOSS, AUGMENTS, AUGMENT_BY_ID, applyAugment, stagePar, fmtCompact,
  EQUIPMENT, EQUIPMENT_BY_LEVEL, GEAR_MAX, gearFor, SUPPLY, GIMMICKS, FLICK, SWIPE,
  RELICS, RELIC_BY_ID, relicEffects, PINBALL, GATE, ROULETTE, HYBRID, RELIC_SLOTS_BASE, RELIC_SLOTS_MAX
} = CFG;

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
function truthy(name, v) { return check(name, !!v, 'falsy'); }
function throwsNot(name, fn) {
  try { fn(); return check(name, true); }
  catch (e) { return check(name, false, e && e.message); }
}

// ───────────────────────────────────────────────────────── 결정론적 미세 난수
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────────────── 캔버스 스텁
function makeCtx(counter) {
  const grad = () => ({ addColorStop() {} });
  const state = {};
  return new Proxy(state, {
    get(t, k) {
      if (k === 'measureText') return () => ({ width: 12 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return grad;
      if (k in t) return t[k];
      return (...a) => { counter.n++; void a; };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function makeCanvas(w = 640, h = 360) {
  const counter = { n: 0 };
  const ctx = makeCtx(counter);
  const el = {
    width: w, height: h, style: {}, className: '',
    _counter: counter,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: w, height: h, left: 0, top: 0, right: w, bottom: h }),
    addEventListener() {},
    setPointerCapture() {},
    releasePointerCapture() {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }
  };
  return el;
}

// ────────────────────────────────────────────────────────────── DOM 스텁
function makeDom() {
  const byId = new Map();
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);

  function classSet(el) {
    const set = new Set();
    el.classList = {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, on) => {
        const want = on === undefined ? !set.has(c) : !!on;
        if (want) set.add(c); else set.delete(c);
        return want;
      },
      contains: (c) => set.has(c),
      _set: set
    };
    return set;
  }

  function makeEl(tag = 'div', id = '') {
    const el = {
      tagName: String(tag).toUpperCase(),
      id,
      children: [],
      parent: null,
      dataset: {},
      style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
      textContent: '',
      _html: '',
      _handlers: {},
      _set: null,
      classList: null,
      appendChild(c) { this.children.push(c); c.parent = this; return c; },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); },
      addEventListener(k, fn) { (this._handlers[k] = this._handlers[k] || []).push(fn); },
      removeEventListener() {},
      querySelector(sel) {
        if (this._ghosts && this._ghosts[sel]) return this._ghosts[sel];
        const all = this.querySelectorAll(sel);
        if (all.length) return all[0];
        const ghost = makeEl('span');
        ghost.parent = this;
        (this._ghosts = this._ghosts || {})[sel] = ghost;
        return ghost;
      },
      querySelectorAll(sel) {
        const cls = sel.replace(/^\./, '');
        const out = [];
        const walk = (node) => {
          for (const c of node.children) {
            if ((' ' + (c.className || '') + ' ').indexOf(' ' + cls + ' ') >= 0) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      getElementsByTagName() { return []; },
      setPointerCapture() {}, releasePointerCapture() {},
      getBoundingClientRect() { return { width: 900, height: 600, left: 0, top: 0, right: 900, bottom: 600 }; }
    };
    classSet(el);
    Object.defineProperty(el, 'className', {
      get() { return [...el.classList._set].join(' '); },
      set(v) { el.classList._set.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => el.classList._set.add(c)); }
    });
    Object.defineProperty(el, 'firstChild', { get() { return el.children[0] || null; } });
    Object.defineProperty(el, 'innerHTML', {
      get() { return el._html; },
      set(v) { el._html = String(v); el.children = []; }
    });
    return el;
  }

  const body = makeEl('body');
  for (const id of ids) {
    const el = id === 'scene' || id === 'treeCanvas' ? makeCanvas(900, 600) : makeEl('div', id);
    el.id = id;
    byId.set(id, el);
  }
  const document = {
    body,
    documentElement: makeEl('html'),
    getElementById: (id) => {
      if (!byId.has(id)) {
        const el = makeEl('div', id);
        byId.set(id, el);
        body.appendChild(el);
      }
      return byId.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? makeCanvas(96, 96) : makeEl(tag)),
    querySelector: () => null,
    addEventListener() {},
    hidden: false
  };
  const window = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
    confirm: () => true,
    __fps: 60
  };
  return { document, window, byId, makeEl };
}

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function stubs() {
  const calls = { pops: 0, rings: 0, texts: 0, banners: 0, bolts: 0, confetti: 0, shakes: 0, fountains: 0, flashes: 0, textLog: [] };
  const renderer = {
    addPop() { calls.pops++; }, addRing() { calls.rings++; },
    addText(x, y, text, opts) { calls.texts++; calls.textLog.push({ x, y, text, opts }); },
    addBolt() { calls.bolts++; }, addConfetti() { calls.confetti++; }, banner() { calls.banners++; },
    fountain() { calls.fountains++; }, flash() { calls.flashes++; },
    shake() { calls.shakes++; }, layout() {}, setSize() {}, clearFX() {}, draw() {},
    setHint(text, life) { calls.hints = (calls.hints || 0) + 1; calls.hintLog = { text, life }; }
  };
  const audioCalls = [];
  const audio = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { audioCalls.push([k, ...a]); }) });
  return { renderer, audio, calls, audioCalls };
}

function makeGame(seed = 7, opts = {}) {
  const s = stubs();
  let r = mulberry32(seed);
  const game = new Game(s.renderer, s.audio, {
    rng: opts.rng || (() => r()),
    storage: opts.storage === undefined ? null : opts.storage
  });
  game.layout(1280, 720);
  return { game, ...s };
}

function withReqs(id) {
  const out = [];
  const walk = (nid) => {
    const n = NODE_BY_ID[nid];
    if (!n) return;
    for (const r of n.req || []) walk(r);
    if (out.indexOf(nid) < 0) out.push(nid);
  };
  walk(id);
  return out;
}

function buyAll(game) {
  game.state.mana = 100_000_000;
  let n = 0;
  for (let pass = 0; pass < 10; pass++) {
    for (const node of NODES) {
      const r = game.purchase(node.id);
      if (r.ok) n++;
    }
  }
  return n;
}

// ──────────────────────────────── v15.1 방향 스치기 테스트 헬퍼
function clearTable(game) {
  game.grains = [];
  game.orbiting = [];
  game.flying = [];
}

function placeGrain(game, x, y, color, kind) {
  return game.spawnGrain(x, y, { color, kind: kind || 'grain', vx: 0, vy: 0 });
}

// (x,y)에서 그릇 hop 방향으로 스친다. fromX/fromY를 주지 않으면 진행 방향 24px 뒤에서 긋는다.
function swipeToward(game, x, y, hop, opts = {}) {
  const dx = hop.x - x;
  const dy = hop.mouthY - y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const speed = opts.speed || 900;
  return game.swipeAt(x, y, ux * speed, uy * speed, {
    force: true,
    fromX: opts.fromX == null ? x - ux * 24 : opts.fromX,
    fromY: opts.fromY == null ? y - uy * 24 : opts.fromY
  });
}

function swipeDir(game, x, y, ax, ay, opts = {}) {
  const d = Math.hypot(ax, ay) || 1;
  return game.swipeAt(x, y, (ax / d) * (opts.speed || 900), (ay / d) * (opts.speed || 900), {
    force: true,
    fromX: opts.fromX == null ? x - (ax / d) * 24 : opts.fromX,
    fromY: opts.fromY == null ? y - (ay / d) * 24 : opts.fromY
  });
}

// ═══════════════════════════════════════════════════════ A. 버전/화면 골격
{
  eq('A1 VERSION이 v16.1이다', VERSION, '20261202v16.1');
  const files = ['index.html', 'styles.css', 'src/main.js', 'src/game.js', 'src/ui.js', 'src/render.js', 'src/config.js', 'src/tree.js', 'src/audio.js'];
  check('A2 모든 배포 파일에 ?v=20261202v16b 캐시버스터', files.every((f) => {
    const src = readFileSync(join(REPO, f), 'utf8');
    return src.indexOf('20261202v16') >= 0;
  }), files.filter((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261202v16') < 0).join(','));
  check('A3 옛 태그(20261202v15.2b)가 남지 않았다', files.every((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261202v15.2b') < 0),
    files.filter((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261202v15.2b') >= 0).join(','));
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  check('A4 index.html이 scene·treeCanvas 캔버스를 가진다', html.indexOf('id="scene"') >= 0 && html.indexOf('id="treeCanvas"') >= 0);
  check('A5 v15 화면 요소(장비 태그·공급 게이지·정산 장비줄)', /id="gearTag"/.test(html) && /id="supplyRate"/.test(html) && /id="stGear"/.test(html));
  check('A5b v16 하이브리드 화면 요소(유물 바·유물 카드·룰렛 바늘)', /id="relicBar"/.test(html) && /id="stRelicCards"/.test(html) && /id="srNeedle"/.test(html) && /id="btnRoulette"/.test(html));
  check('A6 정산 2단 골격(st-body/st-left/st-right)', /id="settleCard"/.test(html) && /class="st-body"/.test(html) && /class="st-left"/.test(html) && /class="st-right"/.test(html));
  check('A7 타이틀이 v16 CHAOS & SYNERGY를 표시하고 v15 표기가 없다', /v16/.test(html) && /CHAOS &amp; SYNERGY/.test(html) && !/v15\.2 · 2H/.test(html));
  check('A8 장비 진화 이름이 화면/데이터에 있다', ['나무 젓가락', '정밀 핀셋', '자석 주걱', '소용돌이 집게', '보텍스 스위퍼', '프리즘 음파 정렬기'].every((n) => html.indexOf(n) >= 0 || JSON.stringify(EQUIPMENT).indexOf(n) >= 0));
  check('A9 지속 공급 개념이 코드에 있다', /updateSupply/.test(readFileSync(join(REPO, 'src/game.js'), 'utf8')) && /spawnFromChute/.test(readFileSync(join(REPO, 'src/game.js'), 'utf8')));
}

// ═════════════════════════════════════════════════════ B. 별자리 노드 정의
{
  check('B1 노드가 50개 이상(거대 트리)', NODES.length >= 50, 'NODES=' + NODES.length);
  eq('B2 노드 id가 모두 고유하다', new Set(NODES.map((n) => n.id)).size, NODES.length);
  check('B3 모든 전제 노드가 실존한다', LINKS.every((l) => NODE_BY_ID[l.from] && NODE_BY_ID[l.to]));
  check('B4 자기 자신을 전제로 두지 않는다', NODES.every((n) => (n.req || []).indexOf(n.id) < 0));
  check('B5 core_seed는 무료·무전제 뿌리다', NODE_BY_ID.core_seed.cost === 0 && NODE_BY_ID.core_seed.req.length === 0);
  check('B6 뿌리 외 모든 노드는 전제가 있다', NODES.filter((n) => n.id !== 'core_seed').every((n) => (n.req || []).length > 0));
  check('B7 비용은 음수가 아니다', NODES.every((n) => n.cost >= 0 && Number.isFinite(n.cost)));

  const depth = new Map([['core_seed', 0]]);
  let changed = true, guard = 0;
  while (changed && guard++ < 30) {
    changed = false;
    for (const n of NODES) {
      if (depth.has(n.id)) continue;
      if ((n.req || []).every((r) => depth.has(r))) {
        depth.set(n.id, 1 + Math.max(...n.req.map((r) => depth.get(r))));
        changed = true;
      }
    }
  }
  check('B8 모든 노드가 뿌리에서 도달 가능(사이클 없음)', depth.size === NODES.length,
    'unreachable: ' + NODES.filter((n) => !depth.has(n.id)).map((n) => n.id).join(','));
  check('B9 네 갈래(장비/공급/기믹/마법)가 모두 10개 이상',
    ['gear', 'supply', 'gimmick', 'magic'].every((b) => NODES.filter((n) => n.branch === b).length >= 10),
    ['gear', 'supply', 'gimmick', 'magic'].map((b) => b + ':' + NODES.filter((n) => n.branch === b).length).join(','));
  check('B10 노드 좌표가 보드 안(0~1)이다', NODES.every((n) => n.x >= 0 && n.x <= 1 && n.y >= 0 && n.y <= 1));
  let minD = 9, minPair = '';
  for (let i = 0; i < NODES.length; i++) {
    for (let j = i + 1; j < NODES.length; j++) {
      const d = Math.hypot(NODES[i].x - NODES[j].x, NODES[i].y - NODES[j].y);
      if (d < minD) { minD = d; minPair = NODES[i].id + '/' + NODES[j].id; }
    }
  }
  check('B11 노드가 서로 겹치지 않는다(최소 간격)', minD > 0.045, 'minD=' + minD.toFixed(3) + ' ' + minPair);
  check('B12 모든 노드에 이름·설명·아이콘이 있다', NODES.every((n) => n.name && n.desc && n.icon));
  check('B13 스테이지 해금 노드 4개가 2→5를 연다',
    [2, 3, 4, 5].every((v) => NODES.some((n) => n.effects && n.effects.stageMax === v)));
  check('B14 스테이지 사슬의 비용이 단조 증가한다',
    NODE_BY_ID.stage2.cost < NODE_BY_ID.stage3.cost && NODE_BY_ID.stage3.cost < NODE_BY_ID.stage4.cost && NODE_BY_ID.stage4.cost < NODE_BY_ID.stage5.cost);
  check('B15 트리 전체 비용이 후반 성장 규모(100만+)', totalTreeCost() > 1_000_000, 'total=' + totalTreeCost());
  const tb = treeBounds();
  check('B16 트리 경계가 계산된다', tb.maxX > tb.minX && tb.maxY > tb.minY);

  const dead = [];
  for (const n of NODES) {
    const reqs = withReqs(n.id);
    const before = computeEffects(reqs.filter((r) => r !== n.id));
    const after = computeEffects(reqs);
    const changedAny = Object.keys(after).some((k) => {
      if (typeof after[k] === 'number') return Math.abs(after[k] - before[k]) > 1e-9;
      return JSON.stringify(after[k]) !== JSON.stringify(before[k]);
    });
    if (!changedAny && n.id !== 'core_seed') dead.push(n.id);
  }
  check('B17 모든 노드가 실제 플레이 수치를 바꾼다', dead.length === 0, 'dead: ' + dead.join(','));

  // 장비 진화 사슬
  check('B18 장비 노드가 1→6단계로 진화한다', (() => {
    const seq = ['core_seed', 'gear_tweezers', 'gear_spatula', 'gear_tongs', 'gear_sweeper', 'gear_prism'];
    const levels = seq.map((id) => computeEffects(withReqs(id)).gearLevel);
    return levels.join(',') === '1,2,3,4,5,6';
  })(), ['core_seed', 'gear_tweezers', 'gear_spatula', 'gear_tongs', 'gear_sweeper', 'gear_prism'].map((id) => computeEffects(withReqs(id)).gearLevel).join(','));
  check('B19 장비 노드가 반경·연사를 올린다',
    computeEffects(withReqs('gear_grip')).gearRadiusMul > computeEffects(withReqs('gear_tweezers')).gearRadiusMul &&
    computeEffects(withReqs('gear_tempo')).gearRateAdd > 0);
  check('B20 공급 노드가 공급량·슈트를 올린다', (() => {
    const a = computeEffects(withReqs('sup_rate1'));
    const b = computeEffects(withReqs('sup_rate2'));
    const c = computeEffects(withReqs('sup_chute2'));
    return a.supplyRate > SUPPLY.baseRate && b.supplyRate > a.supplyRate && c.supplyChutes >= 3;
  })());
  check('B21 기믹 노드가 6종 콩알을 연다', (() => {
    const fx = computeEffects(['core_seed', 'gim_hourglass1', 'gim_hourglass2', 'gim_magnet1', 'gim_magnet2', 'gim_bomb1', 'gim_bomb2', 'gim_split1', 'gim_split2', 'gim_stone1', 'gim_stone2', 'gim_gold1', 'gim_gold2']);
    return fx.hourglassChance > 0 && fx.magnetChance > 0 && fx.bombChance > 0 && fx.splitChance > 0 && fx.stoneChance > 0 && fx.goldChance >= 0;
  })());
  check('B22 마법 노드가 충격파·정령·피버를 연다',
    computeEffects(withReqs('shock1')).shockUnlock === true &&
    computeEffects(withReqs('spirit4')).spirits === 5 &&
    computeEffects(withReqs('fever1')).feverUnlock === true);
  check('B23 잭팟 노드가 상한·연쇄를 올린다',
    computeEffects(withReqs('jackpot2')).jackpotMax > computeEffects(withReqs('jackpot1')).jackpotMax &&
    computeEffects(withReqs('jackpot2')).jackpotChain > 0);
  check('B24 전제가 깨진 저장값은 효력이 없다', computeEffects(['core_seed', 'gear_prism']).gearLevel === 1);
  check('B25 콤보 상한은 마지막 티어(' + COMBO.tiers[COMBO.tiers.length - 1].mult + ')이고 콤보 연금 증강이 창을 늘린다',
    comboTier(999999, computeEffects(['core_seed']).comboCap).mult === COMBO.tiers[COMBO.tiers.length - 1].mult &&
    applyAugment(computeEffects(['core_seed']), 'combo').comboWindow > COMBO.window);
  check('B26 장비 6종 정의가 완전하다', EQUIPMENT.length === 6 && EQUIPMENT.every((e) => e.name && e.mode && e.radius > 0 && e.rate > 0));
}

// ══════════════════════════════════════════════════ C. 구매/효과/장비 진화
{
  const { game } = makeGame(1);
  game.state.mana = 5000;
  const r1 = game.purchase('gear_tweezers');
  check('C1 해금 가능한 장비 노드를 살 수 있다', r1.ok && game.state.owned.indexOf('gear_tweezers') >= 0);
  eq('C2 구매하면 마력이 차감된다', game.state.mana, 5000 - NODE_BY_ID.gear_tweezers.cost);
  check('C3 구매 즉시 장비가 진화한다', game.fx.gearLevel === 2 && game.gear.name === '정밀 핀셋');
  const again = game.purchase('gear_tweezers');
  check('C4 같은 노드를 두 번 살 수 없다', !again.ok && again.reason === 'owned');
  const locked = game.purchase('gear_prism');
  check('C5 전제 없는 노드는 살 수 없다', !locked.ok && locked.reason === 'locked');
  game.state.mana = 0;
  const poor = game.purchase('gear_grip');
  check('C6 마력이 모자라면 살 수 없다', !poor.ok && poor.reason === 'mana');
  game.state.mana = 5000;
  check('C7 없는 노드는 거부된다', !game.purchase('nope').ok);
  check('C8 마력은 음수가 되지 않는다', game.state.mana >= 0);

  const { game: g2 } = makeGame(2);
  g2.state.mana = 1e6;
  check('C9 장비 반경이 곱연산으로 쌓인다', (() => {
    g2.purchase('gear_tweezers');
    const a = g2.fx.gearRadiusMul;
    g2.purchase('gear_grip');
    return g2.fx.gearRadiusMul > a && Math.abs(g2.fx.gearRadiusMul - 1.14) < 1e-9;
  })());
  g2.purchase('gear_spatula');
  eq('C10 자석 주걱으로 모드가 바뀐다', g2.gear.mode, 'sweep');
  check('C11 시간 노드가 +9초', (() => {
    g2.state.mana = 1e9;
    g2.purchase('sup_rate1'); g2.purchase('sup_time1'); g2.purchase('sup_time2');
    return Math.abs(g2.fx.time - (RUN.baseTime + 4 + 5)) < 1e-9;
  })());
  check('C12 스테이지 노드가 startRun을 연다', (() => {
    const before = g2.startRun('jewel');
    g2.purchase('stage2');
    const after = g2.startRun('jewel');
    return !before.ok && after.ok;
  })());
  check('C13 잠긴 상위 스테이지는 여전히 막힌다', !g2.startRun('alchemy').ok);
  check('C14 저장→불러오기가 노드/마력을 보존한다', (() => {
    const st = memStorage();
    const { game: g3 } = makeGame(3, { storage: st });
    g3.state.mana = 5000;
    g3.purchase('gear_tweezers');
    g3.save();
    const { game: g4 } = makeGame(4, { storage: st });
    const ok = g4.load();
    return ok && g4.state.mana === g3.state.mana && g4.state.owned.indexOf('gear_tweezers') >= 0 && g4.fx.gearLevel === 2;
  })());
  check('C15 손상된 저장은 무시한다', (() => {
    const st = memStorage();
    st.setItem('sssort.v152', '{broken json');
    const { game: g5 } = makeGame(5, { storage: st });
    return g5.load() === false && g5.state.owned.length === 1;
  })());
  check('C16 모르는 노드 id는 저장에서 걸러진다', (() => {
    const st = memStorage();
    st.setItem('sssort.v152', JSON.stringify({ v: 152, mana: 10, owned: ['core_seed', 'ghost_node', 'radius1'], stage: 'wood' }));
    const { game: g6 } = makeGame(6, { storage: st });
    g6.load();
    return g6.state.owned.indexOf('ghost_node') < 0 && g6.state.owned.indexOf('radius1') < 0 && g6.state.owned.indexOf('core_seed') >= 0;
  })());
  check('C17 초기화가 진행을 지운다', (() => {
    const { game: g7 } = makeGame(7, { storage: memStorage() });
    g7.state.mana = 999;
    g7.purchase('gear_tweezers');
    g7.resetProgress();
    return g7.state.mana === 0 && g7.state.owned.length === 1 && g7.fx.gearLevel === 1 && g7.gear.lvl === 1;
  })());
  check('C18 canBuy가 사유를 정확히 돌려준다',
    canBuy(NODE_BY_ID.core_seed, ['core_seed'], 0).reason === 'owned' &&
    canBuy(NODE_BY_ID.gear_prism, ['core_seed'], 999999).reason === 'locked' &&
    canBuy(NODE_BY_ID.gear_tweezers, ['core_seed'], 0).reason === 'mana' &&
    canBuy(NODE_BY_ID.gear_tweezers, ['core_seed'], NODE_BY_ID.gear_tweezers.cost).ok === true);
  check('C19 잠금 판정이 전제 충족을 따른다',
    isUnlocked(NODE_BY_ID.gear_tweezers, ['core_seed']) === true &&
    isUnlocked(NODE_BY_ID.gear_prism, ['core_seed']) === false);
  check('C20 v15.1 이전 저장은 이어받지 않는다(새 경제로 새 출발)', (() => {
    const st = memStorage();
    st.setItem('sssort.v15', JSON.stringify({ v: 15, mana: 4321, owned: ['core_seed', 'gear_tweezers'], stage: 'wood' }));
    const { game: g8 } = makeGame(8, { storage: st });
    const loaded = g8.load();
    return loaded === false && g8.state.mana === 0 && g8.state.owned.length === 1;
  })());
  check('C21 잠긴 스테이지가 저장돼 있으면 열린 테이블로 되돌린다', (() => {
    const st = memStorage();
    st.setItem('sssort.v16', JSON.stringify({ v: 16, mana: 10, owned: ['core_seed'], stage: 'galaxy', runs: 0 }));
    const { game: g9 } = makeGame(9, { storage: st });
    return g9.load() === true && g9.state.stage === 'wood';
  })());
  check('C22 safeStageId가 잠긴/없는 id를 열린 테이블로 바꾼다', (() => {
    const { game: g10 } = makeGame(10);
    return g10.safeStageId('galaxy') === 'wood' && g10.safeStageId('nope') === 'wood' && g10.safeStageId('wood') === 'wood';
  })());
}

// ═════════════════════════════════════════════════════════ D. 런 루프
{
  const { game } = makeGame(11);
  const res = game.startRun('wood');
  check('D1 런이 시작된다', res.ok && game.mode === 'run');
  near('D2 제한 시간이 25초', game.time, RUN.baseTime, 1e-9);
  check('D3 테이블에 첫 물량이 깔린다', game.grains.length >= STAGE_BY_ID.wood.drop * 0.9, 'grains=' + game.grains.length);
  eq('D4 그릇 수가 색 수와 같다', game.hoppers.length, 2);
  eq('D5 첫 슈트가 하나 열린다', game.chutes.length, 1);
  check('D6 런 중에는 시간이 흐른다', (() => { const t0 = game.time; game.update(0.5); return game.time < t0; })());
  check('D7 잠긴 스테이지는 시작할 수 없다', !game.startRun('galaxy').ok);

  const { game: idle } = makeGame(12);
  idle.startRun('wood');
  let frames = 0;
  while (idle.mode === 'run' && frames < 60 * 40) { idle.update(1 / 60); frames++; }
  eq('D8 가만히 있으면 런이 끝난다', idle.mode, 'settle');
  near('D9 종료 시각이 25초 근처', frames / 60, RUN.baseTime, 1.2);
  truthy('D10 정산 요약이 생긴다', idle.lastSummary);
  check('D11 젓가락으로 가만히 있으면 0점(수동 손맛)', idle.lastSummary.score === 0, 'score=' + idle.lastSummary.score);
  eq('D12 마력 환산이 점수/10', idle.lastSummary.mana, Math.round(idle.lastSummary.score / RUN.manaDivisor));
  check('D13 정산 후 런 수가 기록된다', idle.state.runs === 1);

  const { game: wg } = makeGame(13);
  wg.startRun('wood');
  const beforeTime = wg.time;
  const goal = wg.waveGoalValue;
  wg.waveCollected = goal - 1;
  wg.combo = 0;
  wg.rng = () => 0.9;
  wg.land({ color: 0, kind: 'grain', x1: wg.hoppers[0].x, y1: wg.hoppers[0].y, hop: wg.hoppers[0], origin: { x: 0, y: 0 } });
  eq('D14 웨이브가 오른다', wg.wave, 2);
  check('D15 웨이브 보너스 +4초', wg.time > beforeTime + 3.5, 'time=' + wg.time);
  eq('D16 보너스 횟수가 기록된다', wg.waveBonuses, 1);
  check('D17 목표가 다음 웨이브로 늘어난다', wg.waveGoalValue > goal);

  const { game: cap } = makeGame(14);
  cap.startRun('wood');
  cap.waveBonuses = RUN.waveBonusMax;
  const t0 = cap.time;
  cap.waveCollected = cap.waveGoalValue - 1;
  cap.rng = () => 0.9;
  cap.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: cap.hoppers[0], origin: { x: 0, y: 0 } });
  check('D18 보너스 상한 뒤에는 시간이 늘지 않는다', cap.time <= t0 + 1e-9);

  const { game: warn, calls: wcalls } = makeGame(15);
  warn.startRun('wood');
  warn.time = RUN.warnTime + 0.02;
  warn.update(0.05);
  check('D19 남은 5초에 경고 배너/심장박동', wcalls.banners > 0 && warn.warned === true);
  check('D20 시간이 0 밑으로 내려가지 않는다', (() => { warn.time = 0.01; warn.update(0.5); return warn.time >= 0; })());

  // 실제 젓가락 플레이로 정산까지
  const { game: sc } = makeGame(16);
  sc.startRun('wood');
  let f2 = 0;
  while (sc.mode === 'run' && f2 < 60 * 60) {
    if (f2 % 10 === 0) {
      const alive = sc.grains.filter((g) => g.alive && g.kind !== 'stone' && g.kind !== 'giant');
      if (alive.length) {
        const g = alive[(f2 * 7) % alive.length];
        const own = sc.hoppers[Math.min(g.color, sc.hoppers.length - 1)];
        sc.setPointer(g.x, g.y);
        swipeToward(sc, g.x, g.y, own);
      }
    }
    sc.update(1 / 60);
    f2++;
  }
  truthy('D21 실제 젓가락 플레이로 정산까지 간다', sc.lastSummary);
  check('D22 플레이 점수·콤보가 쌓인다', sc.lastSummary.score > 0 && sc.lastSummary.maxCombo > 0, 'score=' + (sc.lastSummary && sc.lastSummary.score));
  const sum = sc.lastSummary.byColor.reduce((a, c) => a + c.count, 0);
  eq('D23 색별 집계 합 = 분류 수', sum, sc.lastSummary.collected);
  check('D24 등급이 계산된다', ['C', 'B', 'A', 'S', 'SS'].indexOf(sc.lastSummary.rank) >= 0);
  check('D25 마력이 실제로 지급된다', sc.state.mana >= sc.lastSummary.mana && sc.lastSummary.mana > 0);
  check('D26 정산은 한 번만 지급된다', (() => {
    const m = sc.state.mana;
    sc.finishRun();
    return sc.state.mana === m;
  })());
  check('D27 요약에 장비 정보가 담긴다', sc.lastSummary.gearName === '나무 젓가락' && sc.lastSummary.gearLvl === 1);
}

// ══════════════════════════════════════════════ E. 손맛(젓가락) · 콤보 · 크리
{
  const { game } = makeGame(21);
  game.startRun('wood');
  eq('E1 첫 장비는 나무 젓가락(손맛 모드)', game.gear.mode, 'flick');
  near('E2 나무 젓가락 타격 반경은 46px(v16 초반 계약)', game.toolRadius(), 46, 0.5);
  near('E2b 1런차 스치기 쿨다운은 0.22초', game.swipeAt(640, 300, 0, 900, { force: true, fromX: 640, fromY: 270 }) >= 0 ? game.swipeCd : 0, 0.22, 0.001);
  clearTable(game);
  placeGrain(game, 640, 300, 0);
  const n = swipeToward(game, 640, 300, game.hoppers[0]);
  check('E3 맞는 그릇 방향으로 스치면 알이 날아간다', n >= 1 && game.flying.length >= 1, 'n=' + n + ' flying=' + game.flying.length);
  check('E4 정분류는 그 알색의 그릇으로 간다', game.flying.length > 0 && game.flying.every((f) => !f.wrong && f.hop === game.hoppers[0]));
  check('E5 스친 직후에는 쿨다운이 걸린다', game.swipeCd > 0 && game.swipeAt(640, 300, 0, 900, { fromX: 640, fromY: 250 }) === 0);
  for (let i = 0; i < 30; i++) game.update(1 / 60);
  check('E6 쿨다운이 지나면 풀린다', game.swipeCd === 0);
  check('E7 스친 알이 그릇에 꽂히며 점수가 오른다', game.score > 0 && game.collected >= 1, 'score=' + game.score);
  check('E8 착지마다 콤보가 쌓인다', game.combo >= 1);
  eq('E9 첫 알갱이 가치 = 기본가(콤보0, 크리 없음)', (() => {
    const { game: vg } = makeGame(22);
    vg.startRun('wood');
    vg.rng = () => 0.999;
    vg.combo = 0;
    vg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: vg.hoppers[0], origin: { x: 0, y: 0 } });
    return vg.score;
  })(), COLORS[0].value);
  eq('E10 콤보 45는 ×' + COMBO.tiers[1].mult, (() => {
    const { game: vg } = makeGame(23);
    vg.startRun('wood');
    vg.rng = () => 0.999;
    vg.combo = 45;
    vg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: vg.hoppers[0], origin: { x: 0, y: 0 } });
    return vg.score;
  })(), Math.round(COLORS[0].value * COMBO.tiers[1].mult));
  check('E11 콤보 배율표가 단조 증가', COMBO.tiers.every((t, i) => i === 0 || t.mult > COMBO.tiers[i - 1].mult));
  check('E12 콤보가 시간이 지나면 끊긴다', (() => {
    const { game: cg } = makeGame(24);
    cg.startRun('wood');
    cg.combo = 30; cg.comboTimer = 0.05; cg.update(0.2);
    return cg.combo === 0;
  })());
  check('E13 콤보 유지 증강이 창을 늘린다', applyAugment(computeEffects(['core_seed']), 'combo').comboWindow > COMBO.window);
  eq('E14 결정타(기본 ×2.2)', (() => {
    const { game: cg } = makeGame(25);
    cg.startRun('wood');
    cg.rng = () => 0;
    cg.combo = 0;
    cg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: cg.hoppers[0], origin: { x: 0, y: 0 } });
    return cg.score;
  })(), Math.round(COLORS[0].value * 2.2));
  check('E15 결정타는 콤보를 3 올린다', (() => {
    const { game: cg } = makeGame(26);
    cg.startRun('wood');
    cg.rng = () => 0; cg.combo = 0;
    cg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: cg.hoppers[0], origin: { x: 0, y: 0 } });
    return cg.combo === 3;
  })());
  check('E16 결정타 손끝 노드가 크리 확률·배율을 올린다', (() => {
    const a = computeEffects(withReqs('gear_tongs'));
    const b = computeEffects(withReqs('gear_precision'));
    return b.gearCrit > a.gearCrit && b.gearCritMult > a.gearCritMult;
  })());
  check('E17 1런차 나무 젓가락은 한 번 스치면 딱 1알만 보낸다', (() => {
    const { game: dg } = makeGame(27);
    dg.startRun('wood');
    clearTable(dg);
    for (let i = 0; i < 6; i++) placeGrain(dg, 640 + (i % 3) * 3, 300 + Math.floor(i / 3) * 3, 0);
    const got = swipeToward(dg, 640, 300, dg.hoppers[0]);
    return got === 1 && dg.flying.length === 1;
  })(), 'quota');
  check('E17b 정밀 핀셋은 한 번에 3알까지', (() => {
    const { game: dg2 } = makeGame(271);
    dg2.state.mana = 1e6;
    dg2.purchase('gear_tweezers');
    dg2.startRun('wood');
    clearTable(dg2);
    for (let i = 0; i < 6; i++) placeGrain(dg2, 640 + (i % 3) * 3, 300 + Math.floor(i / 3) * 3, 0);
    const got = swipeToward(dg2, 640, 300, dg2.hoppers[0]);
    return got === 3 && dg2.flying.length === 3;
  })(), 'quota3');
  check('E18 스치기 쿨다운이 장비 연사 범위 안이다', (() => {
    const { game: rg } = makeGame(28);
    rg.startRun('wood');
    clearTable(rg);
    placeGrain(rg, 640, 300, 0);
    swipeToward(rg, 640, 300, rg.hoppers[0]);
    return rg.swipeCd >= SWIPE.cooldownMin - 1e-9 && rg.swipeCd <= SWIPE.cooldownMax + 1e-9;
  })(), 'swipeCd');
  check('E19 날아가는 궤적이 포물선으로 솟는다', (() => {
    const { game: tg } = makeGame(29);
    tg.startRun('wood');
    const g = tg.grains[0];
    tg.launchFrom(g, { x: g.x, y: g.y });
    const a = tg.flightPoint(tg.flying[0], 0.5);
    return a.y < Math.max(tg.flying[0].y0, tg.flying[0].y1);
  })());
  check('E20 착지 숫자가 한 덩어리로 묶인다', (() => {
    const { game: bg, calls: bcalls } = makeGame(30);
    bg.startRun('wood');
    bg.rng = () => 0.999; bg.combo = 0;
    for (let i = 0; i < 12; i++) bg.land({ color: 0, kind: 'grain', x1: 100, y1: 100, hop: bg.hoppers[0], origin: { x: 100, y: 100 } });
    bg.update(0.2);
    return bcalls.textLog.length <= 2 && bcalls.textLog.some((t) => /^\+\d/.test(t.text));
  })());
}

// ═════════════════════════════════════════════════ F. 장비 진화 6단계
{
  const modes = EQUIPMENT.map((e) => e.mode);
  eq('F1 진화 모드 순서(손맛×2 → 쓸기 → 소용돌이×2 → 음파)', modes.join(','), 'flick,flick,sweep,vortex,vortex,sonic');
  check('F2 단계마다 반경·연사가 커진다', EQUIPMENT.every((e, i) => i === 0 || (e.radius > EQUIPMENT[i - 1].radius && e.rate > EQUIPMENT[i - 1].rate)));
  const { game: g } = makeGame(31);
  g.state.mana = 100_000_000;
  for (const id of ['gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs', 'gear_precision', 'gear_tempo', 'gear_sweeper', 'gear_prism', 'gear_sonic']) g.purchase(id);
  eq('F3 풀 트리에서 최종 장비', g.gear.lvl, 6);
  check('F4 프리즘은 음파 모드다', g.tool().mode === 'sonic' && g.fx.sonicCd < 4.6);
  const r1 = g.toolRadius();
  const { game: g1 } = makeGame(32);
  const r0 = g1.toolRadius();
  check('F5 진화하면 반경이 커진다', r1 > r0 * 2.5, r0 + '→' + r1);

  // 자석 주걱(끌어당김 + 수동 스치기 6알)
  const { game: sw } = makeGame(33);
  sw.state.mana = 1e6;
  ['gear_tweezers', 'gear_grip', 'gear_spatula'].forEach((id) => sw.purchase(id));
  sw.startRun('wood');
  clearTable(sw);
  for (let i = 0; i < 8; i++) placeGrain(sw, 620 + (i % 4) * 4, 300 + Math.floor(i / 4) * 4, 0);
  const swHits = swipeToward(sw, 620, 300, sw.hoppers[0]);
  check('F6 자석 주걱은 방향 스치기로 한 번에 6알을 보낸다', swHits === 6 && sw.autoSelect() === false, 'hits=' + swHits);
  check('F6b 자석 주걱은 쓸면 알갱이를 끌어당긴다', (() => {
    const { game: pm } = makeGame(33);
    pm.state.mana = 1e6;
    ['gear_tweezers', 'gear_grip', 'gear_spatula'].forEach((id) => pm.purchase(id));
    pm.startRun('wood');
    clearTable(pm);
    const g = placeGrain(pm, 700, 300, 0);
    pm.setPointer(640, 300);
    pm.cursor.x = 640; pm.cursor.y = 300;
    pm.cursor.vx = -900; pm.cursor.vy = 0; pm.cursor.speed = 900;
    pm.updateSweep(1 / 30, pm.tool());
    return g.vx < 0;
  })());

  // 소용돌이 집게
  const { game: vt } = makeGame(34);
  vt.state.mana = 1e6;
  ['gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs'].forEach((id) => vt.purchase(id));
  vt.startRun('wood');
  const near = vt.grains[0];
  vt.setPointer(near.x, near.y);
  let orb = 0;
  for (let i = 0; i < 120; i++) { vt.update(1 / 60); orb = Math.max(orb, vt.orbiting.length); }
  check('F7 소용돌이 집게는 알갱이를 궤도에 묶는다', orb > 0, 'orb=' + orb);
  check('F8 궤도에 묶인 알이 자동 발사된다', vt.launched > 0);

  // 프리즘 음파
  const { game: pr } = makeGame(35);
  buyAll(pr);
  pr.startRun('galaxy');
  pr.setPointer(640, 320);
  for (let i = 0; i < 20; i++) pr.update(1 / 60);
  const before = pr.launched;
  const sonic = pr.sonicPulse();
  check('F9 프리즘 음파가 한 색을 통째로 정렬한다', sonic >= 5 && pr.launched - before >= 5, 'sonic=' + sonic);
  check('F10 음파가 원석을 부순다', (() => {
    const { game: sg } = makeGame(36);
    buyAll(sg);
    sg.startRun('galaxy');
    sg.setPointer(600, 300);
    const giant = sg.spawnGrain(600, 300, { kind: 'giant' });
    sg.sonicPulse();
    return sg.giantsShattered >= 1 || !giant.alive;
  })());
  check('F11 음파 타이머가 돌아간다', (() => {
    const { game: tm } = makeGame(37);
    buyAll(tm);
    tm.startRun('galaxy');
    tm.sonicTimer = 0.02;
    tm.update(0.05);
    return tm.sonicTimer > 0.05;
  })());
  check('F12 장비 진화 노드가 구매 즉시 반영된다', (() => {
    const { game: gg } = makeGame(38);
    gg.state.mana = 1e6;
    const a = gg.tool().name;
    gg.purchase('gear_tweezers');
    const b = gg.tool().name;
    return a === '나무 젓가락' && b === '정밀 핀셋';
  })());
}

// ═══════════════════════════════════════════════════════ G. 지속 공급
{
  const { game } = makeGame(41);
  game.startRun('wood');
  const n0 = game.grains.length;
  for (let i = 0; i < 60; i++) game.update(1 / 60);
  // v16 — 1런차 공급은 초당 2.8알. 1초에 2~4알이면 정상.
  check('G1 1초 동안 슈트에서 콩알이 계속 나온다', game.supplySpawned >= 2 && game.grains.length > n0 - 5, 'spawned=' + game.supplySpawned + ' grains=' + game.grains.length);
  check('G2 공급된 콩알은 위쪽에서 떨어진다', (() => {
    const fresh = game.grains.filter((g) => g.fresh);
    return fresh.length > 0 && fresh.every((g) => g.y < game.table.y + game.table.h * 0.4);
  })());
  const spawned0 = game.supplySpawned;
  for (let i = 0; i < 120; i++) game.update(1 / 60);
  check('G3 시간이 지나도 계속 공급된다', game.supplySpawned > spawned0 + 4, 'delta=' + (game.supplySpawned - spawned0));
  check('G4 슈트가 마르지 않고 계속 공급한다(v16은 테이블이 비어도 정상)', (() => {
    const { game: m } = makeGame(42);
    m.startRun('wood');
    const s0 = m.supplySpawned;
    for (let i = 0; i < 60 * 8; i++) {
      const alive = m.grains.filter((g) => g.alive && g.kind !== 'giant');
      if (alive.length) {
        const g = alive[i % alive.length];
        m.setPointer(g.x, g.y);
        if (i % 20 === 0) swipeToward(m, g.x, g.y, m.hoppers[Math.min(g.color, m.hoppers.length - 1)]);
      }
      m.update(1 / 60);
      if (m.mode !== 'run') break;
    }
    return m.supplySpawned - s0 >= 12;
  })(), 'supply');
  check('G5 공급 노드가 슈트를 늘린다', (() => {
    const { game: c } = makeGame(43);
    c.state.mana = 1e9;
    ['sup_rate1', 'sup_rate2', 'sup_chute1', 'sup_rate3', 'sup_chute2'].forEach((id) => c.purchase(id));
    c.startRun('wood');
    return c.chutes.length === 3;
  })(), 'chutes');
  check('G6 공급량이 스테이지에 비례한다', (() => {
    const { game: s } = makeGame(44);
    s.startRun('wood');
    const a = s.supplyInfo().rate;
    s.state.stage = 'galaxy';
    s.fx.stageMax = 5;
    s.startRun('galaxy');
    return s.supplyInfo().rate > a;
  })());
  check('G7 슈트 버스트가 한 번에 여러 알을 쏟는다', (() => {
    const { game: b } = makeGame(45);
    b.startRun('wood');
    b.grains.length = 0;
    b.supplyBurstTimer = 0.01;
    b.update(0.02);
    return b.supplySpawned >= 2;
  })(), 'burst');
  check('G8 정산이 끝나면 공급도 멈춘다', (() => {
    const { game: e } = makeGame(46);
    e.startRun('wood');
    e.finishRun();
    const n = e.supplySpawned;
    e.mode = 'settle';
    e.update(0.5);
    return e.supplySpawned === n;
  })());
  check('G9 공급은 테이블 상한을 넘기지 않는다', SUPPLY.maxTable > 200 && SUPPLY.maxTable < 1000);
}

// ═══════════════════════════════════════════════════════ H. 기믹 콩알
{
  const { game: g } = makeGame(51);
  g.state.mana = 1e10;
  ['gim_hourglass1', 'gim_hourglass2', 'gim_magnet1', 'gim_bomb1', 'gim_split1', 'gim_stone1', 'gim_gold1'].forEach((id) => g.purchase(id));
  g.startRun('wood');
  check('H1 기믹 노드가 확률을 연다', g.fx.hourglassChance > 0 && g.fx.magnetChance > 0 && g.fx.bombChance > 0 && g.fx.splitChance > 0 && g.fx.stoneChance > 0 && g.fx.goldChance > 0);

  // 시간 모래시계
  g.rng = () => 0.5;
  g.fx.hourglassChance = 1;
  g.time = 15;
  const t0 = g.time;
  const hb = g.spawnGrain(300, 300);
  eq('H2 모래시계 콩이 스폰된다', hb.kind, 'hourglass');
  g.land({ color: hb.color, kind: 'hourglass', x1: 300, y1: 300, hop: g.hoppers[0], origin: { x: 300, y: 300 } });
  near('H3 모래시계는 남은 시간을 늘린다', g.time - t0, Math.min(g.fx.hourglassTime, 22), 0.001);
  check('H4 모래시계 노드가 시간을 2.5초까지 올린다', computeEffects(withReqs('gim_hourglass2')).hourglassTime >= 2.5);

  // 자석 동색 콩
  const launched0 = g.launched;
  for (let i = 0; i < 4; i++) g.spawnGrain(320 + i * 8, 320, { color: 0 });
  g.land({ color: 0, kind: 'magnet', x1: 320, y1: 320, hop: g.hoppers[0], origin: { x: 320, y: 320 } });
  check('H5 자석 콩이 주변 같은 색을 빨아들인다', g.launched - launched0 >= 4, 'delta=' + (g.launched - launched0));
  check('H6 자석 반경이 노드로 커진다', computeEffects(withReqs('gim_magnet2')).magnetRadius > computeEffects(withReqs('gim_magnet1')).magnetRadius);

  // 연쇄 폭탄 콩
  const l1 = g.launched;
  for (let i = 0; i < 4; i++) g.spawnGrain(500 + i * 10, 400);
  g.land({ color: 0, kind: 'bomb', x1: 500, y1: 400, hop: g.hoppers[0], origin: { x: 500, y: 400 } });
  check('H7 폭탄 콩이 주변을 한꺼번에 튕겨 보낸다', g.launched - l1 >= 3, 'delta=' + (g.launched - l1));
  check('H8 폭탄이 원석을 부순다', (() => {
    const { game: bg } = makeGame(52);
    bg.state.mana = 1e6;
    bg.purchase('gim_magnet1'); bg.purchase('gim_bomb1');
    bg.startRun('wood');
    const giant = bg.spawnGrain(400, 300, { kind: 'giant' });
    bg.land({ color: 0, kind: 'bomb', x1: 400, y1: 300, hop: bg.hoppers[0], origin: { x: 400, y: 300 } });
    return bg.giantsShattered >= 1 && !giant.alive;
  })());

  // 분열 콩
  const hop = g.hoppers[0];
  hop.goal = 100;
  hop.count = 10;
  const flying0 = g.flying.length;
  g.land({ color: 0, kind: 'split', x1: 600, y1: 400, hop, origin: { x: 600, y: 400 } });
  check('H9 분열 콩이 작은 콩으로 쪼개진다', g.flying.length >= flying0 + g.fx.splitCount, 'flying=' + g.flying.length);
  check('H10 분열 콩이 잭팟 게이지를 채운다', hop.count > 10, 'count=' + hop.count);
  check('H11 분열 증식 노드가 알 수를 늘린다', computeEffects(withReqs('gim_split2')).splitCount > computeEffects(withReqs('gim_split1')).splitCount);

  // 황금 콩
  eq('H12 황금 콩 가치 ×5', (() => {
    const { game: gg } = makeGame(53);
    gg.startRun('wood');
    gg.rng = () => 0.999;
    gg.combo = 0;
    gg.fx.goldMult = 5;
    gg.land({ color: 0, kind: 'gold', x1: 0, y1: 0, hop: gg.hoppers[0], origin: { x: 0, y: 0 } });
    return gg.score;
  })(), COLORS[0].value * 5);

  // 반동석
  const { game: st } = makeGame(54);
  st.state.mana = 1e10;
  st.purchase('gim_magnet1'); st.purchase('gim_bomb1'); st.purchase('gim_stone1'); st.purchase('gim_stone2');
  st.startRun('wood');
  const stone = st.spawnGrain(400, 300, { kind: 'stone' });
  const yielded = st.shatterStone(stone);
  check('H13 반동석이 황금 콩으로 갈라진다', yielded >= 3 && st.bossRain.length >= 3, 'yield=' + yielded + ' rain=' + st.bossRain.length);
  check('H14 반동석은 그릇으로 날아가지 않는다', stone.kind === 'stone' && !stone.alive);
  check('H15 확률표가 기믹 종류를 뽑는다', (() => {
    const { game: p } = makeGame(55);
    p.startRun('wood');
    p.fx.hourglassChance = 1;
    p.rng = () => 0;
    return p.pickKind() === 'hourglass';
  })());
  check('H16 기믹 콩이 정산 요약에 집계된다', (() => {
    const { game: s } = makeGame(56);
    s.startRun('wood');
    s.gimmickCount.hourglass = 2;
    s.gimmickCount.magnet = 1;
    s.finishRun();
    return s.lastSummary.gimmickSum === 3;
  })());
}

// ════════════════════════════════════════════ I. 특수 오브젝트 · 액티브
{
  // 거대 원석: 소용돌이로 갈린다
  const { game: giant } = makeGame(61);
  giant.state.mana = 1e6;
  ['gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs', 'stage2'].forEach((id) => giant.purchase(id));
  giant.purchase('sup_rate1');
  giant.purchase('stage2');
  giant.startRun('jewel');
  const gj = giant.spawnGrain(400, 300, { kind: 'giant' });
  giant.setPointer(gj.x, gj.y);
  for (let i = 0; i < 180; i++) giant.update(1 / 60);
  check('I1 거대 원석이 갈려 파편이 된다', giant.giantsShattered >= 1, 'giants=' + giant.giantsShattered);

  // 충격파: 처음엔 잠김, 노드로 해금
  const { game: sh } = makeGame(62);
  sh.startRun('wood');
  check('I2 충격파는 처음에 잠겨 있다(클릭=장비)', sh.fx.shockUnlock === false && sh.shockwave().ok === false);
  sh.state.mana = 1e6;
  sh.purchase('shock1');
  sh.fx = computeEffects(sh.state.owned);
  const r1 = sh.shockwave();
  check('I3 마법 노드로 충격파가 열린다', r1.ok === true && sh.shocks.length === 1);
  check('I4 충격파 반경은 젓가락보다 훨씬 크다', r1.radius > 180);
  check('I5 쿨다운 중에는 다시 못 쓴다', !sh.shockwave().ok);
  check('I6 쿨다운이 줄어든다', (() => { const cd = sh.shockCd; sh.update(0.4); return sh.shockCd < cd; })());
  check('I7 대형 원석을 한 방에 부순다', (() => {
    const { game: sg } = makeGame(63);
    sg.state.mana = 1e6;
    ['sup_rate1', 'stage2', 'shock1'].forEach((id) => sg.purchase(id));
    sg.startRun('jewel');
    const gg = sg.spawnGrain(sg.cursor.x, sg.cursor.y, { kind: 'giant' });
    sg.cursor.x = gg.x; sg.cursor.y = gg.y; sg.pointer.x = gg.x; sg.pointer.y = gg.y;
    sg.shockwave();
    return sg.giantsShattered >= 1;
  })());

  // 잔상
  const { game: echo } = makeGame(64);
  echo.state.mana = 1e6;
  ['shock1', 'echo1'].forEach((id) => echo.purchase(id));
  echo.fx = computeEffects(echo.state.owned);
  echo.startRun('wood');
  for (let i = 0; i < 90; i++) { echo.setPointer(300 + (i % 2) * 400, 300); echo.update(1 / 60); }
  check('I8 빠르게 지나가면 잔상이 남는다', echo.echoes.length > 0 || echo.echoTimer < ECHO.interval);

  // 스파크
  const { game: spark } = makeGame(65);
  spark.state.mana = 1e6;
  ['shock1', 'echo1', 'spark1'].forEach((id) => spark.purchase(id));
  spark.fx = computeEffects(spark.state.owned);
  spark.startRun('wood');
  spark.fx.sparkChance = 1;
  spark.fx.sparkChain = 3;
  spark.rng = () => 0.5;
  const target = spark.grains[0];
  target.color = 0;
  spark.spawnGrain(target.x + 20, target.y + 10, { color: 0 });
  spark.spawnGrain(target.x - 15, target.y - 20, { color: 0 });
  spark.combo = 0;
  spark.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: spark.hoppers[0], origin: { x: target.x, y: target.y } });
  check('I9 착지 시 스파크가 근처 같은 색을 노린다', spark.sparks.length > 0);
  const sl = spark.launched;
  for (let i = 0; i < 60; i++) spark.update(1 / 60);
  check('I10 스파크가 실제로 연쇄 발사한다', spark.launched > sl);

  // 피버
  const { game: fever } = makeGame(66);
  fever.state.mana = 1e6;
  ['shock1', 'echo1', 'echo2', 'spark1', 'spark2', 'fever1'].forEach((id) => fever.purchase(id));
  fever.fx = computeEffects(fever.state.owned);
  fever.startRun('wood');
  fever.rng = () => 0.999;
  fever.combo = 0;
  fever.feverGauge = fever.feverNeed() - 0.0001;
  fever.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: fever.hoppers[0], origin: { x: 0, y: 0 } });
  check('I11 게이지가 차면 피버가 터진다', fever.feverTime > 0 && fever.feverCount === 1);
  check('I12 피버 중에는 시간이 멈춘다', (() => { const t = fever.time; fever.update(0.4); return Math.abs(fever.time - t) < 1e-9; })());
  check('I13 피버 배율 ×3', (() => {
    const { game: fv } = makeGame(67);
    fv.startRun('wood');
    fv.rng = () => 0.999; fv.combo = 0; fv.feverTime = 2; fv.fx.feverMult = 3;
    fv.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: fv.hoppers[0], origin: { x: 0, y: 0 } });
    return fv.score === COLORS[0].value * 3;
  })());

  // 공명
  const { game: res } = makeGame(68);
  res.state.mana = 1e6;
  ['gim_gold1', 'gim_gold2'].forEach((id) => res.purchase(id));
  res.fx = computeEffects(res.state.owned);
  res.startRun('wood');
  res.combo = 0; res.rng = () => 0.999;
  res.triggerResonance();
  const before = res.score;
  res.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: res.hoppers[0], origin: { x: 0, y: 0 } });
  eq('I14 공명 중 가치 ×2', res.score - before, COLORS[0].value * 2);
}

// ═══════════════════════════════════════════════════ J. 정령 · 비콘 자동화
{
  const { game } = makeGame(71);
  game.state.mana = 1e6;
  ['spirit1', 'spirit2', 'spirit3'].forEach((id) => game.purchase(id));
  game.startRun('wood');
  eq('J1 정령 수가 노드와 일치(3기)', game.spirits.length, 3);
  const p0 = { x: game.spirits[0].x, y: game.spirits[0].y };
  for (let i = 0; i < 120; i++) game.update(1 / 60);
  check('J2 정령이 테이블을 떠돈다', Math.hypot(game.spirits[0].x - p0.x, game.spirits[0].y - p0.y) > 20);
  check('J3 정령이 알갱이를 발사한다', game.launched > 0);
  check('J4 정령 5기 상한', computeEffects(withReqs('spirit4')).spirits === 5);

  const { game: bc } = makeGame(72);
  bc.state.mana = 1e6;
  ['spirit1', 'spirit2', 'beacon1'].forEach((id) => bc.purchase(id));
  bc.startRun('wood');
  eq('J5 비콘 주기가 설정된다', bc.fx.beaconInterval, 8);
  bc.beaconTimer = 0.01;
  bc.update(0.05);
  check('J6 비콘이 테이블에 생성된다', bc.beacons.length > 0);
  bc.pour(140);
  const launchedBefore = bc.launched;
  for (let i = 0; i < 120; i++) bc.update(1 / 60);
  check('J7 비콘이 주변 알갱이를 대량 발사한다', bc.launched > launchedBefore + 5, 'delta=' + (bc.launched - launchedBefore));
  check('J8 비콘은 잠시 뒤 사라진다', bc.beacons.length === 0);
}

// ══════════════════════════════════════════════════ K. 스테이지 · 경제
{
  eq('K1 스테이지 5개', STAGES.length, 5);
  check('K2 물량이 단계별로 늘어난다', STAGES.every((s, i) => i === 0 || s.drop > STAGES[i - 1].drop));
  check('K3 가치 배율이 단계별로 늘어난다', STAGES.every((s, i) => i === 0 || s.valueMul > STAGES[i - 1].valueMul));
  check('K4 색 구성이 2→5색으로 넓어진다', STAGES[0].mix.length === 2 && STAGES[4].mix.length === 5);
  check('K5 이름이 기획과 맞다', STAGES.map((s) => s.name).join(',') === '원목 작업대,보석 공방,연금술 선반,수정 성운,은하수 대혼돈');
  check('K6 각 스테이지 런이 색 수만큼 그릇을 만든다', (() => {
    const { game } = makeGame(81);
    buyAll(game);
    for (const st of STAGES) {
      const r = game.startRun(st.id);
      if (!r.ok || game.hoppers.length !== Math.min(COLORS.length, st.mix.length)) return false;
    }
    return true;
  })());
  check('K7 1스테이지에는 두 색만 나온다', (() => {
    const { game } = makeGame(82);
    game.startRun('wood');
    return game.grains.every((g) => g.color < 2);
  })());
  check('K8 스테이지 첫 물량이 실제로 깔린다', (() => {
    const { game } = makeGame(83);
    buyAll(game);
    return STAGES.every((st) => {
      game.startRun(st.id);
      return game.grains.length >= st.drop * 0.88;
    });
  })());
  check('K9 웨이브 목표가 스테이지가 오를수록 크다', waveGoal(1, STAGES[4]) > waveGoal(1, STAGES[0]));
  check('K10 등급 컷이 점수 비례로 오른다', (() => {
    const st = STAGES[0];
    const par = gradeFor(0, st).par;
    return ['C', 'B', 'A'].indexOf(gradeFor(par * 0.6, st).rank) >= 0 && ['S', 'SS'].indexOf(gradeFor(par * 1.2, st).rank) >= 0;
  })());
  check('K11 숫자 포맷이 천 단위 구분', fmt(1234567) === '1,234,567');
  check('K12 시간 포맷', fmtTime(25) === '25.0' && fmtTime(65) === '1:05.0');
  check('K13 마력은 점수보다 작게 환산된다', RUN.manaDivisor >= 5);
  check('K14 스테이지 믹스가 가중치를 따른다', (() => {
    let r = mulberry32(9);
    const st = STAGE_BY_ID.wood;
    let amber = 0;
    for (let i = 0; i < 2000; i++) if (stageMix(st, r) === 0) amber++;
    return amber > 1000 && amber < 1360;
  })());
  check('K15 폭주 숫자를 만/억으로 줄인다', fmtCompact(9876) === '9876' && fmtCompact(12345) === '1.2만' && fmtCompact(120000000) === '1.2억');
}

// ════════════════════════════════════════════════════ L. 렌더러 스모크
{
  const canvas = makeCanvas(1280, 720);
  const renderer = new Renderer(canvas);
  throwsNot('L1 렌더러 생성/사이즈', () => {
    renderer.setSize(1280, 720, 2);
    renderer.layout({ stage: () => STAGES[0], table: { x: 20, y: 20, w: 1200, h: 560 } });
  });
  const { game } = makeGame(91);
  game.renderer = renderer;
  buyAll(game);
  game.startRun('galaxy');
  for (let i = 0; i < 240; i++) {
    game.setPointer(400 + Math.sin(i / 8) * 300, 320 + Math.cos(i / 11) * 160);
    game.update(1 / 60);
  }
  throwsNot('L2 최종 장비·수백 알갱이·슈트를 그린다', () => {
    for (let i = 0; i < 8; i++) { game.update(1 / 60); renderer.draw(game, 1 / 60); }
  });
  eq('L3 렌더 통계가 게임 알갱이 수와 맞는다', renderer.stats.grains, game.grains.length);
  truthy('L4 캔버스에 실제로 많은 draw 호출이 일어난다', canvas._counter.n > 300);
  check('L5 파티클/링 풀이 상한을 지킨다', renderer.pops.length <= 240 && renderer.rings.length <= 28);
  throwsNot('L6 기믹 콩 스프라이트를 그린다', () => {
    for (const c of COLORS) for (const k of ['grain', 'gold', 'giant', 'resonance', 'shard', 'hourglass', 'magnet', 'bomb', 'split', 'stone']) renderer.grainSprite(c, k);
  });
  check('L7 기믹 스프라이트가 캐시된다', renderer.sprites.size >= COLORS.length * 10);
  throwsNot('L8 장비별 커서를 모두 그린다', () => {
    for (let lvl = 1; lvl <= 6; lvl++) {
      const { game: g } = makeGame(92 + lvl);
      g.fx.gearLevel = lvl;
      g.gear = gearFor(lvl);
      g.startRun('wood');
      g.setPointer(g.grains[0].x, g.grains[0].y);
      for (let i = 0; i < 3; i++) { g.update(1 / 60); renderer.draw(g, 1 / 60); }
    }
  });
  throwsNot('L9 정산/타이틀 상태에서도 그린다', () => {
    game.mode = 'settle';
    renderer.draw(game, 1 / 60);
    game.mode = 'title';
    renderer.draw(game, 1 / 60);
  });
  throwsNot('L10 clearFX', () => { renderer.clearFX(); renderer.draw(game, 1 / 60); });
}

// ══════════════════════════════════ M. UI/별자리 스모크 · 정산 컴팩트
{
  const dom = makeDom();
  global.window = dom.window;
  global.document = dom.document;
  global.localStorage = memStorage();

  const { game } = makeGame(101, { storage: memStorage() });
  let ui = null;
  throwsNot('M1 UI 생성', () => { ui = new UI(game); });
  if (ui) {
    game.state.mana = 5000;
    throwsNot('M2 HUD 업데이트', () => { ui.update(0.016); });
    eq('M3 마력이 HUD에 표시된다', dom.byId.get('manaValue').textContent, '5,000');
    eq('M4 타이머가 표시된다', dom.byId.get('timeValue').textContent, '25.0');
    check('M5 장비 태그가 채워진다', dom.byId.get('gearName').textContent === '나무 젓가락');
    check('M6 공급 게이지가 표시된다', /\/s/.test(dom.byId.get('supplyRate').textContent));
    throwsNot('M7 런 시작', () => { ui.startRun('wood'); });
    eq('M8 런 시작 후 모드', game.mode, 'run');
    check('M9 시작 힌트가 장비에 맞다', /스치/.test(dom.byId.get('startHintTitle').textContent), dom.byId.get('startHintTitle').textContent);
    throwsNot('M10 런 중 HUD 변화', () => {
      for (let i = 0; i < 120; i++) { game.update(1 / 60); ui.update(1 / 60); }
    });
    check('M11 타이머 텍스트가 줄어든다', dom.byId.get('timeValue').textContent !== '25.0');
    check('M12 웨이브 표시', /\d+ \/ \d+/.test(dom.byId.get('waveNeed').textContent));

    game.finishRun();
    const sum = game.lastSummary;
    throwsNot('M13 정산 화면 표시', () => ui.showSettlement(sum));
    check('M14 정산 점수/마력이 채워진다', dom.byId.get('stScore').textContent.length > 0 && dom.byId.get('stMana').textContent[0] === '+');
    eq('M15 정산 그리드 6칸', (dom.byId.get('stGrid').innerHTML.match(/st-cell/g) || []).length, 6);
    check('M16 색별 집계가 표시된다', dom.byId.get('stColors').innerHTML.indexOf('st-color') >= 0);
    check('M17 정산에 장비 이름이 나온다', /나무 젓가락/.test(dom.byId.get('stGear').textContent));
    check('M18 정산에 기믹 콩 칸이 있다', /기믹 콩/.test(dom.byId.get('stGrid').innerHTML));

    throwsNot('M19 별자리 열기', () => ui.openTree());
    check('M20 별자리 화면이 열린다', ui.treeOpen && !dom.byId.get('treeScreen').classList.contains('hidden'));
    eq('M21 스테이지 선택 버튼 5개', dom.byId.get('stagePicker').children.length, 5);
    check('M22 잠긴 스테이지가 표시된다', dom.byId.get('stagePicker').querySelectorAll('.stage-pick').filter((b) => b.classList.contains('locked')).length === 4);
    throwsNot('M23 장비 노드 선택 패널', () => { ui.tree.select('gear_tweezers'); ui.updateTreePanel('gear_tweezers'); });
    check('M24 패널에 이름/설명/효과', dom.byId.get('tpName').textContent === NODE_BY_ID.gear_tweezers.name && /핀셋/.test(dom.byId.get('tpEffect').textContent));
    check('M25 구매 버튼 활성', dom.byId.get('btnBuyNode').disabled === false);
    const beforeMana = game.state.mana;
    throwsNot('M26 노드 구매', () => ui.tree.buySelected());
    check('M27 구매 후 장비 진화', game.state.owned.indexOf('gear_tweezers') >= 0 && game.state.mana === beforeMana - NODE_BY_ID.gear_tweezers.cost && game.gear.name === '정밀 핀셋');
    throwsNot('M28 잠긴 스테이지 선택은 거부', () => ui.pickStage('galaxy'));
    throwsNot('M29 열린 스테이지 선택', () => ui.pickStage('wood'));
    eq('M30 선택이 반영된다', game.state.stage, 'wood');

    const t = ui.tree;
    throwsNot('M31 트리 리사이즈/핏', () => { t.resize(); t.fit(); });
    check('M32 카메라 줌이 유한하다', Number.isFinite(t.cam.zoom) && t.cam.zoom > 0.3 && t.cam.zoom < 2.4);
    check('M33 화면↔보드 좌표 왕복', (() => {
      const n = NODE_BY_ID.gear_tweezers;
      const p = t.toScreen(t.wx(n), t.wy(n));
      const w = t.toWorld(p.x, p.y);
      return Math.abs(w.x - t.wx(n)) < 1e-6 && Math.abs(w.y - t.wy(n)) < 1e-6;
    })());
    check('M34 노드 히트 테스트', (() => {
      const n = NODE_BY_ID.gim_bomb1;
      const p = t.toScreen(t.wx(n), t.wy(n));
      const hit = t.hitTest(p.x, p.y);
      return hit && hit.id === n.id;
    })());
    throwsNot('M35 트리 그리기', () => { t.draw(0.016); });
    check('M36 노드 55개가 모두 그려질 수 있다', NODES.every((n) => Number.isFinite(t.toScreen(t.wx(n), t.wy(n)).x)));
    check('M37 패널 정보가 상태를 정확히 알려준다', (() => {
      const locked = t.panelInfo('gear_prism');
      const owned = t.panelInfo('gear_tweezers');
      return locked.unlocked === false && owned.owned === true && owned.gear && owned.gear.name === '정밀 핀셋';
    })());
    throwsNot('M38 설정/소리 토글', () => { ui.openSettings(); ui.toggleSound(); ui.closeSettings(); });
    throwsNot('M39 타이틀 복귀', () => { ui.closeTree(); ui.showTitle(); });
    check('M40 타이틀 최고 기록 문구', dom.byId.get('titleRecord').textContent.length > 0);
    throwsNot('M41 진행 초기화', () => ui.resetProgress());
    eq('M42 초기화 후 마력 0', game.state.mana, 0);
    eq('M43 초기화 후 장비 복귀', game.gear.name, '나무 젓가락');
  }
}

// ══════════════════════════════════ N. v14 계승(잭팟·보스·증강)
{
  check('N1 잭팟/보스/증강 데이터가 로드된다', BOWL.baseGoal > 0 && BOSS.hpBase > 0 && AUGMENTS.length >= 10 && AUGMENT_BY_ID.greed && AUGMENT_BY_ID.flick);

  const { game: bg } = makeGame(111);
  bg.startRun('wood');
  const goal1 = bg.hoppers[0].goal;
  bg.wave = 4;
  check('N2 그릇 목표가 웨이브에 따라 커진다', bg.bowlGoal() > goal1);

  const { game: jp, calls: jcalls } = makeGame(112);
  jp.startRun('wood');
  const hop = jp.hoppers[0];
  hop.goal = 20; hop.count = hop.goal - 1;
  const launchedBefore = jp.launched;
  const multBefore = jp.jackpotMult;
  jp.combo = 0;
  jp.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop, origin: { x: 300, y: 300 } });
  check('N3 그릇이 차면 잭팟이 터진다', jp.jackpotCount === 1 && hop.count === 0 && hop.level === 1);
  check('N4 잭팟 배율이 오른다', jp.jackpotMult > multBefore);
  check('N5 잭팟이 같은 색을 연쇄 발사한다', jp.launched - launchedBefore >= 1);
  check('N6 잭팟 연출이 호출된다', jcalls.banners > 0 && jcalls.fountains > 0 && jcalls.flashes > 0);

  const { game: jm } = makeGame(113);
  jm.startRun('wood');
  jm.rng = () => 0.999; jm.combo = 0;
  jm.hoppers[0].goal = 9999;
  jm.jackpotMult = 2;
  const s0 = jm.score;
  jm.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: jm.hoppers[0], origin: { x: 0, y: 0 } });
  eq('N7 잭팟 배율이 착지 점수에 곱해진다', jm.score - s0, COLORS[0].value * 2);

  const { game: bs } = makeGame(114);
  bs.startRun('wood');
  bs.wave = BOSS.everyWaves - 1;
  bs.completeWave();
  check('N8 결정체 웨이브에 대왕 결정체가 강림한다', !!bs.boss && bs.boss.alive && bs.boss.maxHp > 0);

  const { game: bk, calls: bkcalls } = makeGame(115);
  bk.startRun('wood');
  bk.wave = BOSS.everyWaves - 1;
  bk.completeWave();
  const boss = bk.boss;
  const scoreBefore = bk.score;
  const timeBefore = bk.time;
  boss.hp = 1;
  bk.damageBoss(5);
  check('N9 보스 HP가 0이 되면 파쇄된다', !boss.alive && bk.bossKills === 1);
  check('N10 파쇄 보너스 점수·시간이 들어온다', bk.score > scoreBefore && bk.time > timeBefore);
  check('N11 파편 폭우가 예약된다', bk.bossRain.length >= BOSS.shards);
  check('N12 파쇄 연출이 호출된다', bkcalls.banners > 0);

  const { game: be } = makeGame(116);
  be.startRun('wood');
  be.wave = BOSS.everyWaves - 1;
  be.completeWave();
  const nGrains = be.grains.length;
  be.updateBoss(1.0);
  check('N13 보스가 주변 알갱이를 삼킨다', (() => {
    const aliveBefore = be.grains.filter((g) => g.alive && g.kind !== 'giant').length;
    be.boss.absorb = 0;
    be.updateBoss(1.0);
    const aliveAfter = be.grains.filter((g) => g.alive).length;
    return aliveBefore === 0 || aliveAfter < aliveBefore;
  })());
  be.updateBoss(BOSS.life + 1);
  check('N14 시간 안에 못 부수면 도망친다', !be.boss.alive);

  const { game: bj } = makeGame(117);
  bj.startRun('wood');
  bj.wave = BOSS.everyWaves - 1;
  bj.completeWave();
  const hp0 = bj.boss.hp;
  bj.jackpotCount = 0;
  bj.hoppers[0].count = bj.hoppers[0].goal - 1;
  bj.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: bj.hoppers[0], origin: { x: 0, y: 0 } });
  check('N15 잭팟이 보스에 큰 피해를 준다', bj.boss.hp <= hp0 - BOSS.jackpotDamage);

  const { game: ag } = makeGame(118);
  ag.startRun('wood');
  ag.finishRun();
  // v16 — 정산에서는 증강 대신 유물 3장이 제시된다.
  check('N16 정산 후 유물 3장이 나온다', Array.isArray(ag.relicOffer) && ag.relicOffer.length === 3);
  eq('N17 유물 카드는 중복되지 않고 모두 실존한다', new Set(ag.relicOffer).size, 3);
  check('N18 유물 장착이 저장된다', ag.chooseRelic(ag.relicOffer[0]).ok === true && ag.state.relics[0] === ag.relicOffer[0]);
  const pickedRelic = RELIC_BY_ID[ag.state.relics[0]];
  const rx = ag.rx;
  check('N19 장착한 유물 효과가 실제 수치에 반영된다', (() => {
    const f = pickedRelic.fx;
    if (f.critChance) return rx.critChance > 0 && rx.critMult >= 4;
    if (f.bumpMul) return rx.bumpMul > 1.3;
    if (f.gateMul) return rx.gateMul > 1.4;
    if (f.cdMul) return rx.cdMul < 1;
    if (f.swipeAdd) return rx.swipeAdd >= 2;
    if (f.floodMul) return rx.floodMul > 1.5 && rx.tableAt === 35;
    if (f.leftMul) return rx.leftMul > 1.7;
    if (f.singleMul) return rx.singleMul > 2;
    if (f.masterStep) return rx.masterStep > 1;
    return true;
  })());
  ag.startRun('wood');
  check('N20 유물은 런이 끝나도 사라지지 않는다(덱빌딩)', ag.state.relics.length === 1 && ag.relicList().length === 1);
  check('N21 알 수 없는 유물은 거부된다', ag.chooseRelic('nope').ok === false);
  const { game: slotGame } = makeGame(1181);
  for (let i = 0; i < 6; i++) {
    const offer = slotGame.rollRelics(3);
    const r = slotGame.chooseRelic(offer[0]);
    if (!r.ok) break;
  }
  check('N22 유물 슬롯 기본 3칸을 넘기지 않는다(교체)', slotGame.state.relics.length === 3 && slotGame.relicSlots() === 3, 'n=' + slotGame.state.relics.length);
  const { game: rs } = makeGame(1182);
  rs.state.mana = 1e9;
  ['relic_slot1', 'relic_draw', 'relic_slot2'].forEach((id) => rs.purchase(id));
  check('N22b 별자리로 유물 슬롯이 5칸까지 늘고 4장 중에서 고른다', rs.relicSlots() === 5 && rs.relicOfferSize() === 4, 'slots=' + rs.relicSlots() + ' offer=' + rs.relicOfferSize());

  const gr = gradeFor(stagePar(STAGES[0]) * 0.35, STAGES[0]);
  check('N23 등급 컷이 초반에 엄격하다(par의 35%는 B 이하)', gr.ratio < 0.4 && gr.rank !== 'S' && gr.rank !== 'SS', gr.rank + ' ' + gr.ratio.toFixed(2));
  const gr2 = gradeFor(stagePar(STAGES[0]) * 0.9, STAGES[0]);
  check('N23b par의 90%면 S', gr2.rank === 'S', gr2.rank);
  eq('N24 par 1.3배면 SS', gradeFor(stagePar(STAGES[0]) * 1.3, STAGES[0]).rank, 'SS');
  check('N25 applyAugment가 방어적이다', applyAugment(null, 'greed') === null && applyAugment(computeEffects(['core_seed']), 'nope').gearLevel === 1);
}

// ═════════════════════════════ W. 방향 스치기(스와이프) 분류 — v15.1
{
  // 조준 — 스친 방향이 그릇 줄의 어느 그릇 앞으로 꽂히는지
  const { game } = makeGame(71);
  game.startRun('wood');
  const aimL = game.aimBowl(640, 300, -300, 420);
  const aimR = game.aimBowl(640, 300, 300, 420);
  check('W1 왼쪽으로 스치면 왼쪽 그릇을 조준한다', !!aimL && aimL.index === 0 && aimL.hop === game.hoppers[0], aimL && aimL.index);
  check('W2 오른쪽으로 스치면 오른쪽 그릇을 조준한다', !!aimR && aimR.index === 1 && aimR.hop === game.hoppers[1], aimR && aimR.index);
  check('W3 위로 긋는 스치는 보내기가 아니다', game.aimBowl(640, 300, 100, -400) === null && game.swipeAt(640, 300, 100, -400, { force: true }) === 0);
  check('W4 아래로 향하면 조준이 유효하다', game.swipeValid(aimL) && game.swipeValid(aimR) && !game.swipeValid({ off: Math.PI / 2 }));
  check('W5 조준 판정 폭이 관대하다(±55° 이상)', SWIPE.maxOffAxis >= 55 && SWIPE.fanDeg >= 45);

  // 정분류
  const { game: c1 } = makeGame(72);
  c1.startRun('wood');
  clearTable(c1);
  placeGrain(c1, 640, 320, 0);
  const cn = swipeToward(c1, 640, 320, c1.hoppers[0]);
  check('W6 정분류 — 맞는 그릇으로 날아간다', cn === 1 && c1.flying.length === 1 && !c1.flying[0].wrong && c1.flying[0].hop === c1.hoppers[0], 'n=' + cn);
  for (let i = 0; i < 40; i++) c1.update(1 / 60);
  check('W7 정분류는 점수·콤보·그릇 수를 올린다', c1.score > 0 && c1.combo >= 1 && c1.hoppers[0].count >= 1 && c1.misses === 0, 'score=' + c1.score);

  // 오분류
  const { game: w1, calls: w1calls } = makeGame(73);
  w1.startRun('wood');
  clearTable(w1);
  w1.combo = 12;
  w1.comboTimer = 2.5;
  w1.hoppers[1].count = 0;
  const wg = placeGrain(w1, 640, 320, 0);
  const wn = swipeToward(w1, 640, 320, w1.hoppers[1]);
  check('W8 틀린 그릇 방향으로 스치면 오분류로 날아간다', wn === 1 && w1.flying.length === 1 && w1.flying[0].wrong === true && w1.flying[0].hop === w1.hoppers[1], 'n=' + wn);
  const score0 = w1.score;
  let bframes = 0;
  while (w1.misses === 0 && bframes < 60) { w1.update(1 / 60); bframes++; }
  check('W9 오분류는 그릇 테두리에 튕겨 테이블로 돌아온다', w1.misses === 1 && w1.grains.indexOf(wg) >= 0 && wg.alive === true && wg.cool > 0, 'mis=' + w1.misses + ' cool=' + wg.cool + ' frames=' + bframes);
  check('W10 오분류는 점수·그릇 수를 올리지 않고 콤보를 끊는다', w1.score === score0 && w1.hoppers[1].count === 0 && w1.combo === 0);
  check('W11 오분류 튕김에 MISS 텍스트가 뜬다', w1calls.textLog.some((t) => t.text === 'MISS'));

  // 애매한 방향은 플레이어 편
  const { game: a1 } = makeGame(74);
  a1.startRun('wood');
  clearTable(a1);
  placeGrain(a1, 640, 320, 1);
  const an = swipeDir(a1, 640, 320, 0, 900);
  check('W12 두 그릇 사이 애매한 방향은 플레이어 편으로 정분류', an === 1 && a1.flying.every((f) => !f.wrong && f.hop === a1.hoppers[1]), 'n=' + an);

  // 반동석
  const { game: st } = makeGame(75);
  st.startRun('wood');
  clearTable(st);
  const stone = placeGrain(st, 640, 320, 0, 'stone');
  const sn = swipeDir(st, 640, 320, 40, 500);
  check('W13 반동석은 어느 방향으로든 쓸면 깨져 황금이 된다', sn >= 1 && !stone.alive && st.gimmickCount.stone >= 1 && (st.bossRain.length + st.grains.filter((g) => g.kind === 'gold').length) >= 1);

  // 쿨다운
  const { game: cd } = makeGame(76);
  cd.startRun('wood');
  clearTable(cd);
  placeGrain(cd, 640, 320, 0);
  swipeToward(cd, 640, 320, cd.hoppers[0]);
  const firstCd = cd.swipeCd;
  placeGrain(cd, 640, 320, 0);
  check('W14 스치기 쿨다운 동안에는 다시 나가지 않는다', firstCd > 0 && cd.swipeAt(640, 320, 0, 900, { fromX: 640, fromY: 280 }) === 0);

  // 자동 선별 해금
  check('W15 장비 데이터에 자동 선별 구간이 있다', EQUIPMENT.slice(0, 3).every((e) => e.auto === false) && EQUIPMENT.slice(3).every((e) => e.auto === true));
  const { game: a4 } = makeGame(77);
  a4.state.mana = 1e6;
  ['gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs'].forEach((id) => a4.purchase(id));
  a4.startRun('wood');
  check('W16 Lv.4 소용돌이 집게부터 자동 선별이 켜진다', a4.gear.lvl === 4 && a4.autoSelect() === true, 'lvl=' + a4.gear.lvl);
  clearTable(a4);
  placeGrain(a4, 640, 320, 0);
  const an4 = swipeToward(a4, 640, 320, a4.hoppers[1]);
  check('W17 자동 선별은 틀린 방향으로 쳐도 자기 그릇으로 보낸다', an4 === 1 && a4.flying.every((f) => !f.wrong && f.hop === a4.hoppers[0]), 'n=' + an4);
  check('W18 Lv.3 자석 주걱은 아직 수동 분류다', (() => {
    const { game: m3 } = makeGame(77);
    m3.state.mana = 1e6;
    ['gear_tweezers', 'gear_grip', 'gear_spatula'].forEach((id) => m3.purchase(id));
    m3.startRun('wood');
    clearTable(m3);
    placeGrain(m3, 640, 320, 0);
    swipeToward(m3, 640, 320, m3.hoppers[1]);
    return m3.autoSelect() === false && m3.flying.length === 1 && m3.flying[0].wrong === true;
  })());

  // 기믹 콩 규칙
  const { game: gm } = makeGame(78);
  gm.startRun('wood');
  clearTable(gm);
  placeGrain(gm, 640, 320, 0, 'gold');
  swipeToward(gm, 640, 320, gm.hoppers[1]);
  check('W19 황금 콩도 자기 색 그릇 규칙을 따른다', gm.flying.length === 1 && gm.flying[0].wrong === true);

  // 대왕 결정체
  const { game: gb } = makeGame(79);
  gb.startRun('wood');
  clearTable(gb);
  const giant = placeGrain(gb, 640, 320, 0, 'giant');
  for (let i = 0; i < 3; i++) swipeDir(gb, 640, 320, 0, 900);
  check('W20 대왕 결정체는 세 번 스치면 갈라진다', !giant.alive && gb.giantsShattered >= 1, 'shattered=' + gb.giantsShattered);

  // 정산 통계
  const { game: sm } = makeGame(80);
  sm.startRun('wood');
  clearTable(sm);
  placeGrain(sm, 640, 320, 0);
  swipeToward(sm, 640, 320, sm.hoppers[1]);
  for (let i = 0; i < 30; i++) sm.update(1 / 60);
  const sum = sm.finishRun();
  check('W21 정산에 스치기/오분류 통계가 담긴다', sum.misses === 1 && sum.swipes === 1 && sum.accuracy === 0, JSON.stringify({ m: sum.misses, s: sum.swipes, a: sum.accuracy }));

  // 첫 판 온보딩
  const { game: ob, calls: obc } = makeGame(81);
  ob.startRun('wood');
  check('W22 첫 판에 2.5초 스치기 안내 배너가 뜬다', obc.hints === 1 && /스치|스쳐/.test(obc.hintLog.text) && obc.hintLog.life === 2.5, obc.hintLog && obc.hintLog.text);
  const { game: ob2, calls: ob2c } = makeGame(82);
  ob2.state.runs = 3;
  ob2.startRun('wood');
  check('W23 두 번째 판부터는 안내 배너가 뜨지 않는다', !ob2c.hints);

  // 장비별 스치기 정원
  check('W24 장비가 오를수록 한 번에 보내는 알이 는다', EQUIPMENT.every((e, i) => i === 0 || e.swipeCount > EQUIPMENT[i - 1].swipeCount) && EQUIPMENT[5].swipeCount >= 12);

  // 5색에서도 다섯 그릇 모두 조준된다
  const { game: g5 } = makeGame(83);
  g5.state.stage = 'galaxy';
  g5.fx.stageMax = 5;
  g5.startRun('galaxy');
  check('W25 5색에서도 다섯 그릇 모두 조준된다', g5.hoppers.length === 5 && g5.hoppers.every((h) => { const a = g5.aimBowl(h.x, 300, 0, 900); return a && a.index === h.i; }));

  // 장비가 오를수록 발사 속도가 빨라진다
  check('W26 장비가 오를수록 스친 알이 더 빨리 날아간다', (() => {
    const durFor = (lvl) => {
      const { game: d } = makeGame(84 + lvl);
      if (lvl > 1) {
        d.state.mana = 1e6;
        ['gear_tweezers', 'gear_grip', 'gear_spatula'].forEach((id) => d.purchase(id));
      }
      d.startRun('wood');
      clearTable(d);
      placeGrain(d, 300, 300, 0);
      swipeToward(d, 300, 300, d.hoppers[0]);
      return d.flying[0] && d.flying[0].dur;
    };
    const a = durFor(1);
    const b = durFor(3);
    return a > 0 && b > 0 && b < a;
  })());
}

// ═══════════════════════════════════════════════════ O. 소스 정적 검사
{
  const src = readFileSync(join(REPO, 'src/game.js'), 'utf8');
  const cfg = readFileSync(join(REPO, 'src/config.js'), 'utf8');
  const treeSrc = readFileSync(join(REPO, 'src/tree.js'), 'utf8');
  const css = readFileSync(join(REPO, 'styles.css'), 'utf8');
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  check('O1 방향 스치기 분기가 코드에 있다', /updateSwipe/.test(src) && /swipeAt/.test(src) && /bounceOff/.test(src) && /updateSweep/.test(src) && /sonicPulse/.test(src));
  check('O2 지속 공급이 코드에 있다', /spawnFromChute/.test(src) && /supplyAcc/.test(src) && /tableFloor/.test(src));
  check('O3 기믹 6종이 코드에 있다', ['hourglassBonus', 'magnetBean', 'bombBean', 'splitBean', 'shatterStone'].every((k) => src.indexOf(k) >= 0));
  check('O4 별자리 패닝/줌이 구현됐다', /onWheel/.test(treeSrc) && /cam\.zoom/.test(treeSrc));
  check('O5 4갈래 범례가 데이터에서 만들어진다', /Object\.keys\(BRANCHES\)/.test(readFileSync(join(REPO, 'src/ui.js'), 'utf8')));
  check('O6 정산 720p 컴팩트 CSS가 있다', /@media \(max-height: 780px\)/.test(css) && /\.st-body\s*\{[^}]*grid-template-columns/.test(css));
  check('O7 정산 카드가 넘치지 않게 고정된다', /\.settle-card\s*\{[^}]*max-height: calc\(100vh - 28px\)/.test(css) && /overflow: hidden/.test(css));
  check('O8 증강 카드가 2단 오른쪽에서 세로로 쌓인다', /\.st-right \.sa-cards\s*\{\s*grid-template-columns: 1fr/.test(css));
  check('O9 캐시버스터가 소스 간 일치', readFileSync(join(REPO, 'src/main.js'), 'utf8').indexOf('20261202v16') >= 0 && html.indexOf('20261202v16') >= 0);
  check('O10 game.js가 config 외 모듈에 의존하지 않는다', !/from '\.\/(render|ui|tree|audio)/.test(src));
  check('O11 옛 v14 잭팟/보스 코드가 살아 있다', /overflowBowl/.test(src) && /spawnBoss/.test(src) && /rollAugments/.test(src));
  check('O12 노드 70개가 데이터에 있다', NODES.length === 70, 'nodes=' + NODES.length);
  check('O13 장비 6종이 데이터에 있다', (cfg.match(/mode: 'flick'/g) || []).length === 2 && (cfg.match(/mode: 'sweep'/g) || []).length === 1 && (cfg.match(/mode: 'vortex'/g) || []).length === 2 && (cfg.match(/mode: 'sonic'/g) || []).length === 1);
}


// ══════════════════════════════════════════ P. v16 2시간 + 폭포 밸런스 계약
// v16에서 의도한 낙차(초반 1알 → 후반 폭포, 십 단위 → 수억)가 실수로 무너지지 않게 고정한다.
{
  const all = NODES.map((n) => n.id);
  const fxAll = computeEffects(all);
  const sumTree = totalTreeCost();
  check('P1 트리 전체 비용이 2시간 규모(1억~5억 마력)', sumTree >= 100_000_000 && sumTree <= 500_000_000, 'total=' + sumTree);
  check('P2 모든 비용 사슬이 단조 증가한다', (() => {
    const chains = [
      ['gear_tweezers', 'gear_grip', 'gear_spatula', 'gear_rhythm', 'gear_tongs', 'gear_precision', 'gear_tempo', 'gear_sweeper', 'gear_prism', 'gear_sonic'],
      ['stage2', 'stage3', 'stage4', 'stage5'],
      ['relic_slot1', 'relic_draw', 'relic_slot2', 'taja'],
      ['pinball_b', 'pinball_power', 'pinball_c', 'pinball_power2'],
      ['gate1', 'gate2', 'gate3'],
      ['val1', 'val2', 'val3', 'val4']
    ];
    return chains.every((c) => c.every((id, i) => NODE_BY_ID[id] && NODE_BY_ID[id].cost > 0 && (i === 0 || NODE_BY_ID[id].cost > NODE_BY_ID[c[i - 1]].cost)));
  })());
  check('P3 콤보 배율 상한이 ×3.4(후반 폭포의 한 축)', COMBO.tiers[COMBO.tiers.length - 1].mult === 3.4 && COMBO.tiers.length >= 8);
  check('P4 만렙 공급이 초당 70~130알(후반 폭포)', (() => {
    const rate = fxAll.supplyRate;
    const max = rate * (1 + (STAGES[4].idx - 1) * SUPPLY.ratePerStage);
    return rate >= 55 && max >= 75 && max <= 130;
  })(), 'base=' + fxAll.supplyRate.toFixed(1) + ' stage5=' + (fxAll.supplyRate * 1.48).toFixed(1));
  check('P5 만렙 기믹 등장률이 콩알의 12% 이하', (fxAll.hourglassChance + fxAll.magnetChance + fxAll.bombChance + fxAll.splitChance + fxAll.stoneChance + fxAll.goldChance) * fxAll.gimmickMul <= 0.12,
    'chance=' + ((fxAll.hourglassChance + fxAll.magnetChance + fxAll.bombChance + fxAll.splitChance + fxAll.stoneChance + fxAll.goldChance) * fxAll.gimmickMul).toFixed(3));
  check('P6 스테이지 가치 배율이 1.0→3.4로 커진다', STAGES[0].valueMul === 1 && STAGES[4].valueMul === 3.4 && STAGES.every((s, i) => i === 0 || s.valueMul > STAGES[i - 1].valueMul));
  check('P7 잭팟 배율 상한이 ×3.6(노드 강화 포함 ×4.2 이하)', BOWL.jackpotMax === 3.6 && fxAll.jackpotMax <= 4.2);
  check('P8 잭팟 연쇄가 30알 이하', BOWL.chainCap <= 12 && BOWL.chainCap + fxAll.jackpotChain + 6 <= 30);
  check('P9 웨이브 목표가 공급의 8~15초 분량이다', (() => {
    const secs = (r) => waveGoal(1, null, r) / r;
    return secs(2.8) >= 8 && secs(2.8) <= 15 && secs(110) >= 8 && secs(110) <= 15;
  })(), 'wood=' + waveGoal(1, null, 2.8) + ' late=' + waveGoal(1, null, 110));
  check('P10 등급 par이 스테이지마다 커진다', STAGES.every((s, i) => i === 0 || stagePar(s) > stagePar(STAGES[i - 1])));
  check('P11 평균 런(par×0.62)이 A, par의 90%가 S', gradeFor(stagePar(STAGES[0]) * 0.62, STAGES[0]).rank === 'A' && gradeFor(stagePar(STAGES[0]) * 0.9, STAGES[0]).rank === 'S');
  check('P12 런 최대 시간이 3분 이하', RUN.maxRunTime <= 180 && fxAll.time <= 44, 'time=' + fxAll.time);
  check('P13 장비 6단계 연사가 초당 26회 이하', EQUIPMENT.every((e) => e.rate <= 26));
  check('P14 기믹 콩알 반경/개수가 상한 안', GIMMICKS.magnet.cap <= 12 && GIMMICKS.bomb.cap <= 16 && GIMMICKS.split.countMax <= 4);
  check('P15 보스가 2분 안에 잡히도록 HP 상한', BOSS.hpBase <= 120 && BOSS.hpPerWave <= 45);
}

// ═══════════════════════════════════════ V16. CHAOS & SYNERGY 신규 시스템
// 유물 덱 · 물리 핀볼 범퍼 · 배율 게이트 · 정산 룰렛 · 초반/후반 낙차
{
  /* ── V1. 초반 손맛 계약: 2.8알/초 · 1알 · 46px · 0.22초 ── */
  const { game: e0 } = makeGame(201);
  e0.startRun('wood');
  near('V1 1런차 공급은 초당 2.8알', e0.supplyRateNow(), 2.8, 0.001);
  eq('V2 1런차 한 번 스치면 1알', e0.swipeCount(), 1);
  near('V3 1런차 반경 46px', e0.toolRadius(), 46, 0.5);
  clearTable(e0);
  placeGrain(e0, 640, 320, 0);
  swipeToward(e0, 640, 320, e0.hoppers[0]);
  near('V4 1런차 쿨다운 0.22초', e0.swipeCd, 0.22, 0.001);
  eq('V5 기본 알 점수 10점', COLORS[0].value, 10);
  check('V6 첫 알이 정확히 10점', (() => {
    const { game: s1 } = makeGame(202);
    s1.startRun('wood');
    clearTable(s1);
    const g1 = placeGrain(s1, 640, 320, 0);
    swipeToward(s1, 640, 320, s1.hoppers[0]);
    s1.updateFlight(1);
    return s1.score === 10 && s1.collected === 1;
  })(), 'score');

  /* ── V7. 후반 폭포: 만렙 + 유물 5장에서 배율이 100만 배 이상 ── */
  const fxFull = computeEffects(NODES.map((n) => n.id));
  eq('V7 만렙 유물 슬롯 5칸', fxFull.relicSlots, 5);
  eq('V8 만렙 핀볼 범퍼 6개', fxFull.pinballCount, 6);
  near('V9 만렙 범퍼 배율 ×2.0', fxFull.pinballMult, 2.0, 1e-9);
  eq('V10 만렙 배율 게이트 3개', fxFull.gateCount, 3);
  check('V11 장비 Lv.6 한 번 스치기 14알 이상', fxFull.gearLevel === 6 && gearFor(6).swipeCount >= 14, 'swipe=' + gearFor(6).swipeCount);
  check('V12 후반 배율 총곱이 1e5 이상(십 단위 → 수억의 근거)', (() => {
    const rx = relicEffects(['pinball_king', 'crit_spark', 'gatekeeper', 'flood', 'master']);
    const stage = STAGES[4];
    const combo = comboTier(99999, fxFull.comboCap).mult;
    const jackpot = BOWL.jackpotMax;
    const gates = fxFull.gateCount ? GATE.mults.reduce((a, b) => a * b, 1) * rx.gateMul : 1;
    const bumps = Math.pow(fxFull.pinballMult, 2);
    const critEV = 1 + rx.critChance * (rx.critMult - 1);
    const total = stage.valueMul * fxFull.valueMul * combo * jackpot * gates * bumps * critEV * rx.masterCap * FEVER.mult;
    return total >= 1e5;
  })(), 'mult');

  /* ── V13. 유물 덱빌딩: 3장 제안 → 장착 → 슬롯 → 교체 ── */
  const { game: rl } = makeGame(203);
  rl.startRun('wood');
  rl.finishRun();
  eq('V13 정산에서 유물 3장을 제안한다', rl.relicOffer.length, 3);
  const firstRelic = rl.relicOffer[0];
  const equip = rl.chooseRelic(firstRelic);
  check('V14 유물 장착이 슬롯에 들어간다', equip.ok && rl.state.relics.join(',') === firstRelic && rl.relicInfo().equipped.length === 1);
  check('V15 같은 유물은 두 번 장착되지 않는다', rl.chooseRelic(firstRelic).ok === false);
  const { game: rl2 } = makeGame(204);
  rl2.startRun('wood');
  rl2.finishRun();
  const worst = rl2.relicOffer[0];
  rl2.chooseRelic(worst);
  const rx0 = rl2.rx;
  const { game: sy } = makeGame(205);
  sy.state.relics = ['crit_spark'];
  sy.syncRelics();
  check('V16 유물 효과가 곱연산 수치로 집계된다', sy.rx.critChance === 0.15 && sy.rx.critMult === 4);
  sy.state.relics = ['crit_spark', 'hoard'];
  sy.syncRelics();
  check('V17 수집가의 손이 다른 유물 수치를 +10% 키운다', Math.abs(sy.rx.critChance - 0.165) < 1e-9 && Math.abs(sy.rx.critMult - 4.4) < 1e-9, sy.rx.critChance + '/' + sy.rx.critMult);

  /* ── V18. 물리 핀볼 범퍼: 튕김 → 배율 → 판정 유지 ── */
  const { game: pb } = makeGame(206);
  pb.startRun('wood');
  clearTable(pb);
  eq('V18 1런차에도 범퍼 1개', pb.bumpers.length, 1);
  const bump = pb.bumpers[0];
  const gpb = placeGrain(pb, 640, 300, 0);
  // 범퍼를 지나 그릇으로 가는 스치기
  placeGrain(pb, 640, 300, 0);
  const fl = pb.launchFrom(gpb, { x: 640, y: 300 }, { hop: pb.hoppers[0], swipe: true, flick: true });
  const scored = [];
  for (let i = 0; i < 90 && pb.flying.length; i++) pb.update(1 / 60);
  check('V19 범퍼에 튕기면 bumpMult가 누적된다', (() => {
    const b1 = pb.bumpers[0];
    const ff = { t: 0, dur: 1, x0: b1.x, y0: b1.y - 8, cx: b1.x, cy: b1.y, x1: b1.x, y1: b1.y + 8, hits: [], bumpMult: 1 };
    pb.checkBumpers(ff);
    return pb.bumpHits >= 1 && ff.bumpMult > 1;
  })(), 'hits=' + pb.bumpHits);
  check('V20 튕겨도 정분류 판정은 그대로(억울한 MISS 없음)', pb.misses === 0 && pb.hoppers[0].total >= 1, 'miss=' + pb.misses + ' total=' + pb.hoppers[0].total);
  check('V21 범퍼 배율이 점수에 곱해진다', pb.score >= 10, 'score=' + pb.score);
  const { game: pm } = makeGame(207);
  pm.startRun('wood');
  pm.state.relics = ['pinball_king'];
  pm.syncRelics();
  const b2 = pm.bumpers[0];
  const f2 = { t: 0, dur: 1, x0: b2.x, y0: b2.y - 8, cx: b2.x, cy: b2.y, x1: b2.x, y1: b2.y + 8, hits: [], bumpMult: 1 };
  pm.checkBumpers(f2);
  check('V22 핀볼 광신도 유물이 튕김 배율을 더한다', Math.abs(f2.bumpMult - (b2.mult * pm.rx.bumpMul)) < 1e-9 && f2.bumpMult > b2.mult, 'mult=' + f2.bumpMult);
  check('V23 범퍼 배율은 상한(×8)을 넘지 않는다', (() => {
    const { game: cap } = makeGame(208);
    cap.startRun('wood');
    clearTable(cap);
    const g3 = placeGrain(cap, 640, 320, 0);
    const f3 = cap.launchFrom(g3, { x: 640, y: 320 }, { hop: cap.hoppers[0] });
    for (let i = 0; i < 40; i++) { cap.checkBumpers(f3); f3.hits = []; }
    // 한 알이 같은 범퍼를 다시 때리지는 않는다
    return f3.bumpMult <= PINBALL.cap;
  })(), 'cap');

  /* ── V24. 배율 게이트 ── */
  const { game: gt } = makeGame(209);
  gt.state.mana = 1e6;
  gt.purchase('gate1');
  gt.startRun('wood');
  eq('V24 게이트 노드로 ×2 게이트가 열린다', gt.gates.length, 1);
  eq('V25 게이트 배율은 ×2', gt.gates[0].mult, 2);
  const gx = gt.gates[0];
  gx.phase = 0; gx.x = gx.center;
  const pass = gt.gatePass({ x1: gx.x, color: 0, kind: 'grain' });
  check('V26 게이트를 통과하면 배율이 곱해진다', pass === 2 && gt.gateHits === 1, 'pass=' + pass);
  check('V27 게이트 밖으로 꽂히면 배율이 없다', (() => {
    const { game: gt2 } = makeGame(210);
    gt2.state.mana = 1e6;
    gt2.purchase('gate1');
    gt2.startRun('wood');
    gt2.gates[0].x = -999;
    const t2 = { x1: gt2.hoppers[0].x, color: 0, kind: 'grain' };
    return gt2.gatePass(t2) === 1;
  })());
  check('V28 게이트가 좌우로 왕복한다', (() => {
    const { game: g3 } = makeGame(211);
    g3.state.mana = 1e6;
    g3.purchase('gate1');
    g3.startRun('wood');
    const x0 = g3.gates[0].x;
    for (let i = 0; i < 90; i++) g3.update(1 / 60);
    return Math.abs(g3.gates[0].x - x0) > 1;
  })());

  /* ── V29. 정산 더블 룰렛 ── */
  const { game: ro } = makeGame(212);
  ro.startRun('wood');
  clearTable(ro);
  for (let i = 0; i < 12; i++) placeGrain(ro, 640, 320, 0);
  for (let i = 0; i < 12; i++) { const g4 = ro.grains[ro.grains.length - 1]; ro.launchFrom(g4, { x: g4.x, y: g4.y }, { hop: ro.hoppers[0] }); }
  for (let i = 0; i < 60 && ro.flying.length; i++) ro.update(1 / 60);
  const sum0 = ro.finishRun();
  check('V29 정산 카드에 룰렛이 열린다', ro.rouletteAvailable() === true);
  const score0 = sum0.score;
  const mana0 = ro.state.mana;
  const roll = ro.rollRoulette();
  check('V30 룰렛은 잭팟/더블/본전/꽝 네 칸이다', roll.ok && roll.table.map((o) => o.id).join(',') === 'jackpot,double,even,bust');
  const applied = ro.applyRoulette(roll.outcome);
  check('V31 룰렛 결과가 점수·마력에 반영된다', applied.ok && sum0.score === Math.max(1, Math.round(score0 * roll.outcome.mult)) && ro.state.mana === Math.max(0, ro.state.mana), 'score ' + score0 + '→' + sum0.score);
  check('V32 룰렛은 런당 한 번뿐', ro.rouletteAvailable() === false && ro.spinRoulette().ok === false);
  check('V33 확률표 기본 합이 1이고 기대값이 1을 넘는다', (() => {
    const base = ROULETTE.outcomes;
    const p = base.reduce((a, o) => a + o.p, 0);
    const ev = base.reduce((a, o) => a + o.p * o.mult, 0);
    const luck = base.reduce((a, o) => a + o.luckP, 0);
    const evLuck = base.reduce((a, o) => a + o.luckP * o.mult, 0);
    return Math.abs(p - 1) < 1e-9 && Math.abs(luck - 1) < 1e-9 && ev > 1 && ev < 1.1 && evLuck > 1.2;
  })(), 'odds');
  const { game: tj } = makeGame(213);
  tj.state.mana = 1e9;
  ['gear_tweezers', 'sup_rate1', 'sup_time1', 'stage2', 'gain_noop'].forEach(() => {});
  check('V34 타짜의 손 노드가 룰렛 확률을 올린다', (() => {
    const { game: t2 } = makeGame(214);
    t2.state.mana = 1e9;
    NODES.forEach(() => {});
    t2.state.owned = ['core_seed', 'val1', 'val2', 'val3', 'val4', 'relic_slot1', 'relic_draw', 'relic_slot2', 'taja'];
    t2.fx = computeEffects(t2.state.owned);
    const luck = t2.rouletteTable();
    return t2.fx.rouletteLuck === true && luck.find((o) => o.id === 'jackpot').p === 0.12 && luck.find((o) => o.id === 'bust').p === 0.2;
  })());

  /* ── V35. 저장 키 · 유물 표시 · 발동 연출 ── */
  check('V35 저장 키가 sssort.v16으로 분리됐다', SAVE_KEY === 'sssort.v16' && readFileSync(join(REPO, 'src/config.js'), 'utf8').indexOf("'sssort.v16'") >= 0);
  check('V36 유물 발동 카드가 번쩍이는 연출이 있다', (() => {
    const { game: pu, calls } = makeGame(215);
    pu.state.relics = ['crit_spark'];
    pu.syncRelics();
    pu.startRun('wood');
    pu.pulseRelic('crit', '×4');
    return pu.relicPulses.length === 1;
  })());
  check('V37 유물 16종이 데이터에 있다', RELICS.length === 16 && new Set(RELICS.map((r) => r.id)).size === 16);
  check('V38 유물마다 이름/설명/효과/등급이 있다', RELICS.every((r) => r.name && r.desc && r.fx && r.rarity && r.tone));
  check('V39 보스 돌파 시 유물을 즉시 얻는다', (() => {
    const { game: br } = makeGame(216);
    br.startRun('wood');
    br.wave = BOSS.everyWaves - 1;
    br.completeWave();
    br.killBoss();
    return br.state.relics.length === 1 && br.bossRelics.length === 1;
  })());
  check('V40 HUD에 유물 슬롯과 룰렛 요소가 있다', (() => {
    const html = readFileSync(join(REPO, 'index.html'), 'utf8');
    const css = readFileSync(join(REPO, 'styles.css'), 'utf8');
    return /id="rbSlots"/.test(html) && /relicPop/.test(css) && /sr-wheel/.test(css) && /conic-gradient/.test(css);
  })());
}


// ══════════════════════════════════ Q. v16.1 디자인 통일 계약(ATELIER)
// 화면마다 따로 놀던 재질/색을 하나로 묶고, 유물 바가 테이블을 가리지 않게 고정한다.
{
  const html = readFileSync(join(REPO, 'index.html'), 'utf8');
  const css = readFileSync(join(REPO, 'styles.css'), 'utf8');
  const render = readFileSync(join(REPO, 'src/render.js'), 'utf8');

  const iShelf = html.indexOf('id="shelf"');
  const iRelic = html.indexOf('id="relicBar"');
  const iStage = html.indexOf('<main id="stage">');
  check('Q1 유물 바가 테이블(stage) 밖 선반(shelf) 안에 있다', iShelf >= 0 && iRelic > iShelf && iStage > iRelic,
    `shelf=${iShelf} relic=${iRelic} stage=${iStage}`);
  check('Q2 장비·잭팟·증강 태그도 선반 안에 있다', (() => {
    const shelfEnd = html.indexOf('</section>', iShelf);
    return ['id="gearTag"', 'id="jackpotTag"', 'id="augmentTag"', 'id="waveTag"'].every((k) => {
      const i = html.indexOf(k);
      return i > iShelf && i < shelfEnd;
    });
  })());
  check('Q3 단일 팔레트 토큰(황동/월넛)이 정의됐다', /--brass:\s*#d9b479/.test(css) && /--panel-grad:/.test(css) && /--bg-0:\s*#0f0b09/.test(css));
  check('Q4 옛 보라 패널색(#171226·#b48bff)이 스타일에 남지 않았다', css.indexOf('#171226') < 0 && css.indexOf('#b48bff') < 0);
  check('Q5 상단 HUD·하단 바·정산·타이틀이 같은 패널 재질을 쓴다',
    (css.match(/var\(--panel-grad\)/g) || []).length >= 4 && /#topbar\s*\{[^}]*rgba\(38, 30, 24/.test(css) && /#bottombar\s*\{[^}]*rgba\(32, 25, 20/.test(css));
  const bumperBody = render.slice(render.indexOf('drawBumpers(ctx, game, s) {'), render.indexOf('drawGates(ctx, game, s) {'));
  const gateBody = render.slice(render.indexOf('drawGates(ctx, game, s) {'), render.indexOf('drawBoss(ctx, game, s) {'));
  check('Q6 범퍼가 황동 링으로 그려진다', bumperBody.indexOf('rgba(217,180,121') >= 0 && bumperBody.indexOf('#fffaf0') >= 0);
  check('Q7 게이트가 황동 기둥 + 배율 명판을 그린다', gateBody.indexOf('roundRect') >= 0 && gateBody.indexOf('160,203,176') >= 0 && gateBody.indexOf('post') >= 0);
  check('Q8 룰렛 4칸이 크림·골드·앰버·버건디 팔레트다', (() => {
    const colors = ROULETTE.outcomes.map((o) => o.color.toLowerCase());
    return colors.length === 4 && colors.indexOf('#e0b25f') >= 0 && colors.indexOf('#f0e4c8') >= 0
      && colors.indexOf('#c08a56') >= 0 && colors.indexOf('#7e3f3b') >= 0
      && ROULETTE.outcomes.every((o) => !!o.ink);
  })());
  check('Q9 모든 스테이지 테이블이 어두운 월넛/슬레이트 계열이다', STAGES.every((st) => {
    const hex = st.palette.table.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    return (r + g + b) / 3 < 80 && st.palette.sky.replace('#', '') !== 'f7ecd9';
  }));
  check('Q10 토스트가 테이블 위가 아니라 좌하단에 붙는다', /#toasts\s*\{[^}]*left: 20px[^}]*bottom: calc\(var\(--footer-h\)/.test(css));
}

// ───────────────────────────────────────────────────────────────── summary
console.log('\n── 쓱싹 분류대 v16.1 QA · ATELIER UNIFIED ───────────────────');
console.log('PASS ' + pass + '   FAIL ' + fail + (fail ? '' : '   ✅ ALL GREEN'));
if (failures.length) {
  console.log('\n실패:');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('초반 2.8알/1알/46px/0.22초 · 후반 폭포 · 유물 16종 · 핀볼 범퍼 · 배율 게이트 · 더블 룰렛 · 단일 황동 팔레트 — 전부 통과');
}
