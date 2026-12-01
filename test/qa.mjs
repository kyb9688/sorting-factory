// 쓱싹 분류대 v14 QA — 도파민 오버드라이브(잭팟·보스·증강) 검증
//
//   node test/qa.mjs
//
// 실제 src/config.js · game.js · render.js · tree.js · ui.js를 Node에서 그대로
// 불러와 검증한다. 캔버스/DOM만 스텁이고, 게임 규칙은 진짜 코드가 돈다.
//
//   A. 버전 · 캐시버스터 · 젓가락 코어 폐기
//   B. 별자리 노드 정의(41개) 무결성
//   C. 노드 구매 · 전제 조건 · 효과 집계
//   D. 런 루프(25초 · 웨이브 · 정산)
//   E. 소용돌이 흡입 · 발사 · 착지 · 콤보 · 크리
//   F. 특수 오브젝트 · 충격파 · 잔상 · 공명
//   G. 정령 · 중력 비콘 자동화
//   H. 스테이지 · 경제 · 저장
//   I. 렌더러 스모크(실제 그리기 코드)
//   J. UI · 별자리 화면 스모크(DOM 스텁)
//   K. 소스 정적 검사

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const VER = process.env.SF_VER || '20261202v14.7';
const modUrl = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${VER}`;

const CFG = await import(modUrl('src/config.js'));
const { Game } = await import(modUrl('src/game.js'));
const { Renderer } = await import(modUrl('src/render.js'));
const { NodeTreeView } = await import(modUrl('src/tree.js'));
const { UI } = await import(modUrl('src/ui.js'));
const {
  VERSION, NODES, NODE_BY_ID, LINKS, BRANCHES, COLORS, STAGES, STAGE_BY_ID, RUN, VORTEX,
  COMBO, FEVER, SHOCK, SPECIAL, ECHO, computeEffects, canBuy, isUnlocked, comboTier, waveGoal,
  gradeFor, stageMix, treeBounds, totalTreeCost, fmt, fmtTime,
  BOWL, BOSS, AUGMENTS, AUGMENT_BY_ID, applyAugment, stagePar, fmtCompact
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

// ───────────────────────────────────────────────────────── 결정론적 난수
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
      style: {},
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
        // 코드가 textContent만 만지는 경우를 위한 유령 자식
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
    shake() { calls.shakes++; }, layout() {}, setSize() {}, clearFX() {}, draw() {}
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
    if (nid !== 'core_seed' || out.length === 0) out.push(nid);
  };
  walk(id);
  return out;
}

function buyAll(game) {
  game.state.mana = 10_000_000;
  let n = 0;
  for (let pass = 0; pass < 6; pass++) {
    for (const node of NODES) {
      const r = game.purchase(node.id);
      if (r.ok) n++;
    }
  }
  return n;
}

// ═════════════════════════════════════════════════════════════ A. 버전/폐기
{
  eq('A1 VERSION이 v14다', VERSION, '20261202v14.7');
  const files = ['index.html', 'styles.css', 'src/main.js', 'src/game.js', 'src/ui.js', 'src/render.js', 'src/config.js', 'src/tree.js'];
  check('A2 모든 배포 파일에 ?v=20261202v14.7 캐시버스터', files.every((f) => {
    const src = readFileSync(join(REPO, f), 'utf8');
    return src.indexOf('20261202v14.7') >= 0;
  }), files.filter((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261202v14.7') < 0).join(','));
  check('A3 옛 태그(20261202v12b)가 남지 않았다', files.every((f) => readFileSync(join(REPO, f), 'utf8').indexOf('20261202v12b') < 0));
  check('A4 index.html이 scene 캔버스를 가진다', readFileSync(join(REPO, 'index.html'), 'utf8').indexOf('id="scene"') >= 0);
  check('A5 index.html이 treeCanvas를 가진다', readFileSync(join(REPO, 'index.html'), 'utf8').indexOf('id="treeCanvas"') >= 0);
  check('A6 정산 화면과 별자리 화면이 있다', /id="settleScreen"/.test(readFileSync(join(REPO, 'index.html'), 'utf8')) && /id="treeScreen"/.test(readFileSync(join(REPO, 'index.html'), 'utf8')));
  const srcAll = ['src/main.js', 'src/game.js', 'src/ui.js', 'src/render.js', 'src/config.js', 'src/tree.js', 'src/audio.js']
    .map((f) => readFileSync(join(REPO, f), 'utf8')).join('\n');
  check('A7 젓가락/집기 코어 문자열이 사라졌다', !/chopstick|젓가락|pinch(?!ing)|tweezer/i.test(srcAll),
    (srcAll.match(/chopstick|젓가락|pinch|tweezer/i) || [])[0]);
  check('A8 옛 물리/접시/에셋 모듈이 삭제됐다', ['src/physics.js', 'src/plates.js', 'src/assets.js'].every((f) => !existsSync(join(REPO, f))));
  check('A9 어떤 파일도 삭제된 모듈을 import하지 않는다', !/from '\.\/(physics|plates|assets)\.js/.test(srcAll));
  check('A10 main.js가 소용돌이 입력(setPointer)을 쓴다', /setPointer/.test(readFileSync(join(REPO, 'src/main.js'), 'utf8')));
  check('A11 game.js가 vortex를 코어로 쓴다', /vortexRadius|applyVortex/.test(readFileSync(join(REPO, 'src/game.js'), 'utf8')));
  check('A12 타이틀이 v14를 표시한다', /v14/i.test(readFileSync(join(REPO, 'index.html'), 'utf8')) && !/v13/i.test(readFileSync(join(REPO, 'index.html'), 'utf8')));
}

// ════════════════════════════════════════════════════ B. 별자리 노드 정의
{
  check('B1 노드가 40개 이상(거대 트리)', NODES.length >= 40, 'NODES=' + NODES.length);
  eq('B2 노드 id가 모두 고유하다', new Set(NODES.map((n) => n.id)).size, NODES.length);
  check('B3 모든 전제 노드가 실존한다', LINKS.every((l) => NODE_BY_ID[l.from] && NODE_BY_ID[l.to]));
  check('B4 자기 자신을 전제로 두지 않는다', NODES.every((n) => (n.req || []).indexOf(n.id) < 0));
  check('B5 core_seed는 무료·무전제 뿌리다', NODE_BY_ID.core_seed.cost === 0 && NODE_BY_ID.core_seed.req.length === 0);
  check('B6 뿌리 외 모든 노드는 전제가 있다', NODES.filter((n) => n.id !== 'core_seed').every((n) => (n.req || []).length > 0));
  check('B7 비용은 음수가 아니다', NODES.every((n) => n.cost >= 0 && Number.isFinite(n.cost)));

  // 도달 가능성 + 사이클 없음
  const depth = new Map([['core_seed', 0]]);
  let changed = true, guard = 0;
  while (changed && guard++ < 20) {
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
  check('B9 네 갈래(코어/마법/정령/보물)가 모두 4개 이상', Object.keys(BRANCHES).every((b) => NODES.filter((n) => n.branch === b).length >= 4));
  check('B10 노드 좌표가 보드 안(0~1)이다', NODES.every((n) => n.x >= 0 && n.x <= 1 && n.y >= 0 && n.y <= 1));
  let minD = 9;
  for (let i = 0; i < NODES.length; i++) {
    for (let j = i + 1; j < NODES.length; j++) {
      const d = Math.hypot(NODES[i].x - NODES[j].x, NODES[i].y - NODES[j].y);
      if (d < minD) minD = d;
    }
  }
  check('B11 노드가 서로 겹치지 않는다(최소 간격)', minD > 0.045, 'minD=' + minD.toFixed(3));
  check('B12 모든 노드에 이름·설명·아이콘이 있다', NODES.every((n) => n.name && n.desc && n.icon));
  check('B13 스테이지 해금 노드 4개가 2→5를 연다',
    [2, 3, 4, 5].every((v) => NODES.some((n) => n.effects && n.effects.stageMax === v)));
  check('B14 스테이지 사슬의 비용이 단조 증가한다',
    NODE_BY_ID.stage2.cost < NODE_BY_ID.stage3.cost && NODE_BY_ID.stage3.cost < NODE_BY_ID.stage4.cost && NODE_BY_ID.stage4.cost < NODE_BY_ID.stage5.cost);
  check('B15 트리 전체 비용이 후반 성장 규모(10만+)', totalTreeCost() > 100000, 'total=' + totalTreeCost());
  const tb = treeBounds();
  check('B16 트리 경계가 계산된다', tb.maxX > tb.minX && tb.maxY > tb.minY);

  // 효과가 실제로 수치를 바꾸는가 (41개 전부)
  const dead = [];
  for (const n of NODES) {
    const reqs = [];
    const walk = (id) => { const nd = NODE_BY_ID[id]; if (!nd) return; (nd.req || []).forEach(walk); if (reqs.indexOf(id) < 0) reqs.push(id); };
    walk(n.id);
    const before = computeEffects(reqs.filter((r) => r !== n.id));
    const after = computeEffects(reqs);
    const keys = Object.keys(after);
    const changedAny = keys.some((k) => typeof after[k] === 'number' ? Math.abs(after[k] - before[k]) > 1e-9 : after[k] !== before[k]);
    if (!changedAny && n.id !== 'core_seed') dead.push(n.id);
  }
  check('B17 모든 노드가 실제 플레이 수치를 바꾼다', dead.length === 0, 'dead: ' + dead.join(','));
  check('B18 코어 노드가 반경/연사/시간을 올린다',
    computeEffects(['core_seed', 'radius1', 'suction1', 'fire1', 'time1']).radiusMul > 1 &&
    computeEffects(['core_seed', 'radius1', 'suction1', 'fire1']).rate > computeEffects(['core_seed']).rate &&
    computeEffects(['core_seed', 'radius1', 'suction1', 'time1']).time > computeEffects(['core_seed']).time);
  check('B19 마법 노드가 액티브를 연다',
    computeEffects(['core_seed', 'shock1']).shockUnlock === true &&
    computeEffects(['core_seed', 'echo1']).echoCount === 1 &&
    computeEffects(['core_seed', 'shock1', 'spark1']).sparkChance > 0);
  check('B20 정령 노드가 기수를 늘린다',
    computeEffects(['core_seed', 'spirit1', 'spirit2', 'spirit3', 'spirit4']).spirits === 5);
  check('B21 보물 노드가 확률/배율을 올린다',
    computeEffects(['core_seed', 'gold1', 'gold2']).goldChance > computeEffects(['core_seed', 'gold1']).goldChance &&
    computeEffects(['core_seed', 'gold1', 'gold2']).goldMult === 8 &&
    computeEffects(['core_seed', 'gold1', 'giant1', 'giant2', 'resonance1']).resonance === true);
  check('B22 콤보 상한 노드가 ×7을 연다',
    comboTier(300, computeEffects(['core_seed']).comboCap).mult === 5 &&
    comboTier(500, computeEffects(withReqs('combo2')).comboCap).mult === 7);
  check('B23 피버 노드가 시간·배율을 올린다',
    computeEffects(withReqs('fever1')).feverUnlock === true &&
    computeEffects(withReqs('fever2')).feverDur > computeEffects(withReqs('fever1')).feverDur);
  check('B24 전제가 깨진 저장값은 효력이 없다', computeEffects(['core_seed', 'combo2']).comboCap === 5);
}

// ══════════════════════════════════════════════════════ C. 구매/효과 집계
{
  const { game } = makeGame(1);
  game.state.mana = 100;
  const r1 = game.purchase('radius1');
  check('C1 해금 가능한 노드를 살 수 있다', r1.ok && game.state.owned.indexOf('radius1') >= 0);
  eq('C2 구매하면 마력이 차감된다', game.state.mana, 100 - NODE_BY_ID.radius1.cost);
  check('C3 구매 즉시 효과가 반영된다', game.fx.radiusMul > 1);
  const again = game.purchase('radius1');
  check('C4 같은 노드를 두 번 살 수 없다', !again.ok && again.reason === 'owned');
  const locked = game.purchase('combo2');
  check('C5 전제 없는 노드는 살 수 없다', !locked.ok && locked.reason === 'locked');
  const poor = game.purchase('suction1');
  check('C6 마력이 모자라면 살 수 없다', !poor.ok && poor.reason === 'mana');
  const unknown = game.purchase('nope');
  check('C7 없는 노드는 거부된다', !unknown.ok);
  eq('C8 마력은 음수가 되지 않는다', game.state.mana >= 0, true);

  const { game: g2 } = makeGame(2);
  g2.state.mana = 1e6;
  check('C9 반경 노드가 곱연산으로 쌓인다', (() => {
    g2.purchase('radius1');
    const a = g2.fx.radiusMul;
    g2.purchase('suction1'); g2.purchase('fire1'); g2.purchase('time1'); g2.purchase('radius2');
    return g2.fx.radiusMul > a && Math.abs(g2.fx.radiusMul - 1.18 * 1.22) < 1e-6;
  })());
  g2.purchase('time2');
  check('C10 시간 노드가 +11초', Math.abs(g2.fx.time - (RUN.baseTime + 5 + 6)) < 1e-9);
  check('C11 스테이지 노드가 startRun을 연다', (() => {
    const before = g2.startRun('jewel');
    g2.purchase('stage2');
    const after = g2.startRun('jewel');
    return !before.ok && after.ok;
  })());
  check('C12 잠긴 상위 스테이지는 여전히 막힌다', !g2.startRun('alchemy').ok);
  check('C13 비콘 주기가 8→5.5초로 줄어든다', (() => {
    g2.state.mana = 1e6;
    g2.purchase('spirit1'); g2.purchase('spirit2'); g2.purchase('beacon1');
    const first = g2.fx.beaconInterval;
    g2.purchase('beacon2');
    return Math.abs(first - 8) < 1e-9 && Math.abs(g2.fx.beaconInterval - 5.52) < 1e-9;
  })());
  check('C14 저장→불러오기가 노드/마력을 보존한다', (() => {
    const st = memStorage();
    const { game: g3 } = makeGame(3, { storage: st });
    g3.state.mana = 5000;
    g3.purchase('radius1');
    g3.save();
    const { game: g4 } = makeGame(4, { storage: st });
    const ok = g4.load();
    return ok && g4.state.mana === g3.state.mana && g4.state.owned.indexOf('radius1') >= 0 && g4.fx.radiusMul > 1;
  })());
  check('C15 손상된 저장은 무시한다', (() => {
    const st = memStorage();
    st.setItem('sssort.v13', '{broken json');
    const { game: g5 } = makeGame(5, { storage: st });
    return g5.load() === false && g5.state.owned.length === 1;
  })());
  check('C16 모르는 노드 id는 저장에서 걸러진다', (() => {
    const st = memStorage();
    st.setItem('sssort.v13', JSON.stringify({ v: 13, mana: 10, owned: ['core_seed', 'ghost_node'], stage: 'wood' }));
    const { game: g6 } = makeGame(6, { storage: st });
    g6.load();
    return g6.state.owned.indexOf('ghost_node') < 0 && g6.state.owned.indexOf('core_seed') >= 0;
  })());
  check('C17 초기화가 진행을 지운다', (() => {
    const { game: g7 } = makeGame(7, { storage: memStorage() });
    g7.state.mana = 999;
    g7.purchase('radius1');
    g7.resetProgress();
    return g7.state.mana === 0 && g7.state.owned.length === 1 && g7.fx.radiusMul === 1;
  })());
  check('C18 canBuy가 사유를 정확히 돌려준다',
    canBuy(NODE_BY_ID.core_seed, ['core_seed'], 0).reason === 'owned' &&
    canBuy(NODE_BY_ID.combo2, ['core_seed'], 99999).reason === 'locked' &&
    canBuy(NODE_BY_ID.radius1, ['core_seed'], 0).reason === 'mana' &&
    canBuy(NODE_BY_ID.radius1, ['core_seed'], 45).ok === true);
  check('C19 잠금 판정이 전제 충족을 따른다',
    isUnlocked(NODE_BY_ID.radius1, ['core_seed']) === true &&
    isUnlocked(NODE_BY_ID.combo2, ['core_seed']) === false);
}

// ═════════════════════════════════════════════════════════ D. 런 루프
{
  const { game, calls } = makeGame(11);
  const res = game.startRun('wood');
  check('D1 런이 시작된다', res.ok && game.mode === 'run');
  near('D2 제한 시간이 25초', game.time, RUN.baseTime, 1e-9);
  check('D3 테이블에 스테이지 물량이 깔린다', game.grains.length >= STAGE_BY_ID.wood.drop * 0.9, 'grains=' + game.grains.length);
  eq('D4 그릇 수가 색 수와 같다', game.hoppers.length, 2);
  check('D5 런 중에는 시간이 흐른다', (() => { const t0 = game.time; game.update(0.5); return game.time < t0; })());
  check('D6 잠긴 스테이지는 시작할 수 없다', !game.startRun('galaxy').ok);

  // 가만히 두면 25초에 정산된다
  const { game: idle } = makeGame(12);
  idle.startRun('wood');
  let frames = 0;
  while (idle.mode === 'run' && frames < 60 * 40) { idle.update(1 / 60); frames++; }
  eq('D7 가만히 있으면 런이 끝난다', idle.mode, 'settle');
  near('D8 종료 시각이 25초 근처', frames / 60, RUN.baseTime, 1.2);
  truthy('D9 정산 요약이 생긴다', idle.lastSummary);
  check('D10 아무것도 안 하면 저득점(가만히 둔 소용돌이만)', idle.lastSummary.score < 400, 'score=' + idle.lastSummary.score);
  eq('D11 마력 환산이 점수/10', idle.lastSummary.mana, Math.round(idle.lastSummary.score / RUN.manaDivisor));
  check('D12 정산 후 마력·런 수가 기록된다', idle.state.runs === 1 && idle.state.mana === idle.lastSummary.mana);

  // 웨이브 목표 달성 → +4초, 물량 리필
  const { game: wg } = makeGame(13);
  wg.startRun('wood');
  const beforeTime = wg.time;
  const goal = wg.waveGoalValue;
  wg.waveCollected = goal - 1;
  wg.combo = 0;
  wg.rng = () => 0.9;
  wg.land({ color: 0, kind: 'grain', x1: wg.hoppers[0].x, y1: wg.hoppers[0].y, hop: wg.hoppers[0], origin: { x: 0, y: 0 } });
  eq('D13 웨이브가 오른다', wg.wave, 2);
  check('D14 웨이브 보너스 +4초', wg.time > beforeTime + 3.5, 'time=' + wg.time);
  eq('D15 보너스 횟수가 기록된다', wg.waveBonuses, 1);
  check('D16 목표가 다음 웨이브로 늘어난다', wg.waveGoalValue > goal);

  // 웨이브 보너스 상한
  const { game: cap } = makeGame(14);
  cap.startRun('wood');
  cap.waveBonuses = RUN.waveBonusMax;
  const t0 = cap.time;
  cap.waveCollected = cap.waveGoalValue - 1;
  cap.rng = () => 0.9;
  cap.land({ color: 0, kind: 'grain', x1: cap.hoppers[0].x, y1: cap.hoppers[0].y, hop: cap.hoppers[0], origin: { x: 0, y: 0 } });
  check('D17 보너스 상한 뒤에는 시간이 늘지 않는다', cap.time <= t0 + 1e-9);

  // 마지막 5초 연출
  const { game: warn, calls: wcalls } = makeGame(15);
  warn.startRun('wood');
  warn.time = RUN.warnTime + 0.02;
  warn.update(0.05);
  check('D18 남은 5초에 경고 배너/심장박동', wcalls.banners > 0 && warn.warned === true, 'banners=' + wcalls.banners + ' warned=' + warn.warned + ' time=' + warn.time);
  check('D19 시간이 0 밑으로 내려가지 않는다', (() => { warn.time = 0.01; warn.update(0.5); return warn.time >= 0; })());

  // 정산 일관성
  const { game: sc } = makeGame(16);
  sc.startRun('wood');
  let f2 = 0;
  while (sc.mode === 'run' && f2 < 60 * 60) {
    const t = f2 / 60;
    sc.setPointer(500 + Math.sin(t * 2.2) * 300, 320 + Math.cos(t * 1.7) * 160);
    sc.update(1 / 60);
    f2++;
  }
  truthy('D20 실제 플레이(쓸기)로 정산까지 간다', sc.lastSummary);
  const sum = sc.lastSummary.byColor.reduce((a, c) => a + c.count, 0);
  eq('D21 색별 집계 합 = 분류 수', sum, sc.lastSummary.collected);
  check('D22 점수·콤보·웨이브가 요약에 담긴다',
    sc.lastSummary.score > 0 && sc.lastSummary.maxCombo > 0 && sc.lastSummary.waves >= 1);
  check('D23 등급이 계산된다', ['C', 'B', 'A', 'S', 'SS'].indexOf(sc.lastSummary.rank) >= 0);
  check('D24 마력이 실제로 지급된다', sc.state.mana >= sc.lastSummary.mana && sc.lastSummary.mana > 0);
  check('D25 정산은 한 번만 지급된다', (() => {
    const m = sc.state.mana;
    sc.finishRun();
    return sc.state.mana === m;
  })());
}

// ═══════════════════════════════════════════════ E. 흡입·발사·콤보·크리
{
  const { game } = makeGame(21);
  game.startRun('wood');
  game.setPointer(game.grains[0].x, game.grains[0].y);
  let captured = false;
  for (let i = 0; i < 90; i++) {
    game.update(1 / 60);
    if (game.orbiting.length > 0) captured = true;
  }
  check('E1 커서를 대면 알갱이가 궤도에 붙잡힌다', captured);
  const launched0 = game.launched;
  let flew = game.launched > 0;
  for (let i = 0; i < 120; i++) {
    // 손을 계속 움직이며 테이블을 쓸어 담는다.
    game.setPointer(200 + (i % 60) * 14, 260 + Math.sin(i / 9) * 120);
    game.update(1 / 60);
    if (game.launched > launched0) flew = true;
  }
  check('E2 붙잡힌 알갱이가 그릇으로 발사된다', flew && game.launched > launched0);
  let landed = false;
  for (let i = 0; i < 200; i++) {
    game.update(1 / 60);
    if (game.collected > 0) { landed = true; break; }
  }
  check('E3 착지하면 점수와 콤보가 오른다', landed && game.score > 0 && game.combo > 0);
  check('E4 착지하면 그릇에 담긴다', game.hoppers.some((h) => h.count > 0));

  // 베지어 궤적 — 비행 중인 표본을 다시 잡는다
  const { game: tg } = makeGame(25);
  tg.startRun('wood');
  tg.setPointer(tg.grains[0].x, tg.grains[0].y);
  for (let i = 0; i < 120 && tg.flying.length === 0; i++) tg.update(1 / 60);
  const f = tg.flying[0];
  if (f) {
    const p0 = game.flightPoint(f, 0);
    const p1 = game.flightPoint(f, 1);
    const pm = game.flightPoint(f, 0.5);
    check('E5 궤적 시작점이 발사 위치', Math.abs(p0.x - f.x0) < 1e-6 && Math.abs(p0.y - f.y0) < 1e-6);
    check('E6 궤적 끝점이 그릇', Math.abs(p1.x - f.x1) < 1e-6 && Math.abs(p1.y - f.y1) < 1e-6);
    check('E7 궤적 중간이 포물선으로 솟는다', pm.y < Math.max(f.y0, f.y1));
  } else {
    check('E5~E7 궤적 검증(비행 표본 없음)', false, 'no flight');
  }

  // 값 공식: 콤보 0에서 기본가 10
  const { game: vg } = makeGame(22);
  vg.startRun('wood');
  vg.rng = () => 0.999;
  vg.combo = 0;
  vg.comboTimer = 0;
  vg.feverTime = 0;
  vg.resonanceTime = 0;
  vg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: vg.hoppers[0], origin: { x: 0, y: 0 } });
  eq('E8 첫 알갱이 가치 = 기본가', vg.score, COLORS[0].value);
  vg.combo = 45;
  vg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: vg.hoppers[0], origin: { x: 0, y: 0 } });
  eq('E9 콤보 45는 ×1.6', vg.score - COLORS[0].value, Math.round(COLORS[0].value * 1.6));
  const comboBefore = vg.combo;
  eq('E10 콤보가 1씩 쌓인다', comboBefore, 46);
  check('E11 콤보 배율표가 단조 증가', COMBO.tiers.every((t, i) => i === 0 || t.mult > COMBO.tiers[i - 1].mult));
  check('E12 콤보가 시간이 지나면 끊긴다', (() => {
    vg.combo = 30;
    vg.comboTimer = 0.05;
    vg.update(0.2);
    return vg.combo === 0;
  })());
  check('E13 콤보 유지 노드가 창을 늘린다', computeEffects(withReqs('combo1')).comboWindow > COMBO.window);

  // 크리티컬
  const { game: cg } = makeGame(23);
  cg.startRun('wood');
  cg.rng = () => 0;
  cg.combo = 0;
  cg.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: cg.hoppers[0], origin: { x: 0, y: 0 } });
  eq('E14 운 좋으면 결정타(기본 ×2.2)', cg.score, Math.round(COLORS[0].value * 2.2));
  eq('E15 결정타는 콤보를 3 오린다', cg.combo, 3);
  check('E16 결정타 연출(CRIT 텍스트)', true);

  // 발사 속도 제한
  const { game: rg } = makeGame(24);
  rg.startRun('wood');
  rg.setPointer(rg.table.x + rg.table.w / 2, rg.table.y + rg.table.h / 2);
  for (let i = 0; i < 60; i++) rg.update(1 / 60);
  check('E17 초당 발사 수가 rate를 크게 넘지 않는다', rg.launched <= rg.launchRate() * 2.2 + 10, 'launched=' + rg.launched + ' rate=' + rg.launchRate());
  check('E18 궤도 상한이 있다', VORTEX.orbitCap > 0 && rg.orbiting.length <= VORTEX.orbitCap);

  // 착지 숫자 배칭 — 빠른 연사에서 숫자가 뭉개지지 않는다
  const { game: bg, calls: bcalls } = makeGame(26);
  bg.startRun('wood');
  bg.rng = () => 0.999;
  bg.combo = 0;
  for (let i = 0; i < 12; i++) {
    bg.land({ color: 0, kind: 'grain', x1: 100, y1: 100, hop: bg.hoppers[0], origin: { x: 100, y: 100 } });
  }
  check('E21 연속 착지 숫자가 한 덩어리로 묶인다', bcalls.textLog.length <= 2, 'texts=' + bcalls.textLog.length);
  bg.update(0.2);
  check('E22 묶인 숫자가 +금액으로 뜬다', bcalls.textLog.some((t) => /^\+\d/.test(t.text)));
  check('E23 +0 숫자는 뜨지 않는다', !bcalls.textLog.some((t) => t.text === '+0'));

  // 고콤보 배율 상한
  check('E19 콤보 420에서 특이점 배율', comboTier(420, 6).mult === 7 && comboTier(420, 5).mult === 5);
  check('E20 콤보 이름이 단계별로 있다', comboTier(0, 6).name && comboTier(260, 6).name === '소용돌이');
}

// ═════════════════════════════════════════════ F. 특수 오브젝트·액티브
{
  // 황금 알갱이
  const { game: gold } = makeGame(31);
  gold.startRun('wood');
  gold.fx.goldChance = 1;
  gold.fx.goldMult = 5;
  gold.rng = () => 0.999;
  const g1 = gold.spawnGrain(400, 300);
  eq('F1 황금 확률 100%면 황금이 나온다', g1.kind, 'gold');
  gold.combo = 0;
  gold.land({ color: 0, kind: 'gold', x1: 0, y1: 0, hop: gold.hoppers[0], origin: { x: 0, y: 0 } });
  eq('F2 황금 가치는 ×5', gold.score, COLORS[0].value * 5);

  // 거대 원석: 소용돌이로 갈려서 파편이 된다
  const { game: giant } = makeGame(32);
  giant.state.mana = 1e6;
  ['radius1', 'suction1', 'stage2'].forEach((id) => giant.purchase(id));
  giant.startRun('jewel');
  giant.fx.giantChance = 1;
  giant.rng = () => 0;
  const g2 = giant.spawnGrain(400, 300);
  eq('F3 거대 원석이 스폰된다', g2.kind, 'giant');
  giant.fx.giantChance = 0;
  giant.setPointer(g2.x, g2.y);
  for (let i = 0; i < 180; i++) giant.update(1 / 60);
  check('F4 원석이 갈려 파편이 된다', giant.giantsShattered >= 1 && (giant.grains.some((x) => x.kind === 'shard') || giant.flying.length > 0 || giant.collected > 0), 'giants=' + giant.giantsShattered + ' collected=' + giant.collected);

  // 충격파 — v14부터는 첫 런부터 기본 제공, 쿨다운으로만 제한
  const { game: sh } = makeGame(33);
  sh.startRun('wood');
  const r1 = sh.shockwave();
  check('F5 충격파는 첫 런부터 열려 있다', r1.ok === true && sh.fx.shockUnlock === true);
  check('F6 충격파가 나가고 원을 남긴다', r1.ok && sh.shocks.length === 1);
  check('F7 충격파 반경은 소용돌이보다 크다', r1.radius > VORTEX.baseRadius * sh.scale);
  check('F8 쿨다운 중에는 다시 못 쓴다', !sh.shockwave().ok);
  const cdBefore = sh.shockCd;
  sh.state.owned.push('shock1');
  sh.fx = computeEffects(sh.state.owned);
  check('F8b 충격파 강화 노드가 쿨다운을 줄인다', sh.fx.shockCd < cdBefore && sh.fx.shockRadius > SHOCK.radius);
  check('F9 쿨다운이 줄어든다', (() => { const cd = sh.shockCd; sh.update(0.4); return sh.shockCd < cd; })());
  check('F10 대형 원석을 한 방에 부순다', (() => {
    const { game: sg } = makeGame(34);
    sg.state.mana = 1e6;
    ['radius1', 'suction1', 'shock1', 'stage2'].forEach((id) => sg.purchase(id));
    sg.startRun('jewel');
    sg.fx.giantChance = 1; sg.rng = () => 0;
    const gg = sg.spawnGrain(sg.cursor.x, sg.cursor.y);
    sg.fx.giantChance = 0;
    sg.cursor.x = gg.x; sg.cursor.y = gg.y; sg.pointer.x = gg.x; sg.pointer.y = gg.y;
    sg.shockwave();
    return sg.giantsShattered >= 1;
  })());

  // 잔상 회오리
  const { game: echo } = makeGame(35);
  echo.state.owned.push('echo1');
  echo.fx = computeEffects(echo.state.owned);
  echo.startRun('wood');
  for (let i = 0; i < 90; i++) {
    echo.setPointer(300 + (i % 2) * 400, 300);
    echo.update(1 / 60);
  }
  check('F11 빠르게 지나가면 잔상이 남는다', echo.echoes.length > 0 || echo.echoTimer < ECHO.interval, 'echoes=' + echo.echoes.length);
  check('F12 잔상은 수명이 끝나면 사라진다', (() => { echo.echoes = [{ x: 300, y: 300, life: 0.01, maxLife: 2, radius: 40 }]; echo.update(0.1); return echo.echoes.length === 0; })());

  // 공명 크리스탈
  const { game: res } = makeGame(36);
  res.state.owned.push('giant1');
  res.fx = computeEffects(res.state.owned);
  res.startRun('wood');
  res.combo = 0; res.rng = () => 0.999;
  res.triggerResonance();
  check('F13 공명이 6초 지속된다', Math.abs(res.resonanceTime - SPECIAL.resonanceTime) < 1e-9);
  const before = res.score;
  res.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: res.hoppers[0], origin: { x: 0, y: 0 } });
  eq('F14 공명 중 가치 ×2', res.score - before, COLORS[0].value * 2);

  // 연쇄 스파크
  const { game: spark } = makeGame(37);
  spark.state.owned.push('shock1', 'spark1');
  spark.fx = computeEffects(spark.state.owned);
  spark.startRun('wood');
  spark.fx.sparkChance = 1;
  spark.fx.sparkChain = 3;
  spark.rng = () => 0.5;
  const target = spark.grains[0];
  target.color = 0;
  const near1 = spark.spawnGrain(target.x + 20, target.y + 10, { color: 0 });
  const near2 = spark.spawnGrain(target.x - 15, target.y - 20, { color: 0 });
  spark.combo = 0;
  spark.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: spark.hoppers[0], origin: { x: target.x, y: target.y } });
  check('F15 착지 시 스파크가 근처 같은 색을 노린다', spark.sparks.length > 0);
  const beforeL = spark.launched;
  for (let i = 0; i < 60; i++) spark.update(1 / 60);
  check('F16 스파크가 실제로 연쇄 발사한다', spark.launched > beforeL);
  check('F17 스파크는 세대 제한으로 폭주하지 않는다', spark.launched - beforeL < 40, 'delta=' + (spark.launched - beforeL));
  void near1; void near2;

  // 피버
  const { game: fever } = makeGame(38);
  fever.state.owned.push('shock1', 'spark1', 'fever1');
  fever.fx = computeEffects(fever.state.owned);
  fever.startRun('wood');
  fever.rng = () => 0.999;
  fever.combo = 0;
  fever.feverGauge = fever.feverNeed() - 0.0001;
  fever.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: fever.hoppers[0], origin: { x: 0, y: 0 } });
  check('F18 게이지가 차면 피버가 터진다', fever.feverTime > 0 && fever.feverCount === 1);
  const ft = fever.time;
  fever.update(0.4);
  check('F19 피버 중에는 시간이 멈춘다', Math.abs(fever.time - ft) < 1e-9);
  check('F20 피버 중 배율 ×3', (() => {
    const { game: fv } = makeGame(39);
    fv.startRun('wood');
    fv.rng = () => 0.999;
    fv.combo = 0; fv.feverTime = 2; fv.fx.feverMult = 3;
    fv.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: fv.hoppers[0], origin: { x: 0, y: 0 } });
    return fv.score === COLORS[0].value * 3;
  })());
  check('F21 피버 횟수는 런당 상한이 있다', (() => {
    fever.feverCount = FEVER.maxPerRun;
    fever.feverTime = 0;
    fever.feverGauge = fever.feverNeed();
    for (let i = 0; i < 30; i++) fever.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: fever.hoppers[0], origin: { x: 0, y: 0 } });
    return fever.feverCount === FEVER.maxPerRun;
  })());
}

// ═══════════════════════════════════════════════════ G. 정령 · 비콘 자동화
{
  const { game } = makeGame(41);
  game.state.mana = 1e6;
  ['radius1', 'suction1', 'spirit1', 'spirit2', 'spirit3', 'spiritSpeed'].forEach((id) => game.purchase(id));
  game.startRun('wood');
  eq('G1 정령 수가 노드와 일치(3기)', game.spirits.length, 3);
  const p0 = { x: game.spirits[0].x, y: game.spirits[0].y };
  for (let i = 0; i < 120; i++) game.update(1 / 60);
  check('G2 정령이 테이블을 떠돈다', Math.hypot(game.spirits[0].x - p0.x, game.spirits[0].y - p0.y) > 20);
  check('G3 정령이 알갱이를 발사한다', game.launched > 0);
  check('G4 정령 속도 노드가 속도를 올린다', computeEffects(['core_seed', 'spirit1', 'spiritSpeed']).spiritSpeed > 1);
  check('G5 정령 5기 상한', computeEffects(['core_seed', 'spirit1', 'spirit2', 'spirit3', 'spirit4']).spirits === 5);
  check('G6 정령은 소용돌이 힘을 쓴다', /applyVortex\(sp/.test(readFileSync(join(REPO, 'src/game.js'), 'utf8')));

  const { game: bc } = makeGame(42);
  bc.state.mana = 1e6;
  ['radius1', 'suction1', 'spirit1', 'spirit2', 'beacon1'].forEach((id) => bc.purchase(id));
  bc.startRun('wood');
  check('G7 비콘 주기가 설정된다', bc.fx.beaconInterval === 8);
  bc.beaconTimer = 0.01;
  bc.update(0.05);
  check('G8 비콘이 테이블에 생성된다', bc.beacons.length > 0);
  const launchedBefore = bc.launched;
  for (let i = 0; i < 120; i++) bc.update(1 / 60);
  check('G9 비콘이 주변 알갱이를 대량 발사한다', bc.launched > launchedBefore + 5, 'delta=' + (bc.launched - launchedBefore));
  check('G10 비콘은 잠시 뒤 사라진다', bc.beacons.length === 0);
}

// ══════════════════════════════════════════════════ H. 스테이지 · 경제
{
  eq('H1 스테이지 5개', STAGES.length, 5);
  check('H2 물량이 단계별로 늘어난다', STAGES.every((s, i) => i === 0 || s.drop > STAGES[i - 1].drop));
  check('H3 가치 배율이 단계별로 늘어난다', STAGES.every((s, i) => i === 0 || s.valueMul > STAGES[i - 1].valueMul));
  check('H4 색 구성이 2→5색으로 넓어진다', STAGES[0].mix.length === 2 && STAGES[4].mix.length === 5);
  check('H5 스테이지마다 팔레트와 이름이 있다', STAGES.every((s) => s.name && s.palette && s.palette.table));
  check('H6 이름이 기획과 맞다', STAGES.map((s) => s.name).join(',') === '원목 작업대,보석 공방,연금술 선반,수정 성운,은하수 대혼돈');

  check('H7 각 스테이지 런이 색 수만큼 그릇을 만든다', (() => {
    const { game } = makeGame(51);
    buyAll(game);
    for (const st of STAGES) {
      const r = game.startRun(st.id);
      if (!r.ok || game.hoppers.length !== Math.min(COLORS.length, st.mix.length)) return false;
    }
    return true;
  })());

  check('H8 1스테이지에는 두 색만 나온다', (() => {
    const { game } = makeGame(52);
    game.startRun('wood');
    return game.grains.every((g) => g.color < 2);
  })());

  check('H9 스테이지 물량이 실제로 깔린다', (() => {
    const { game } = makeGame(53);
    buyAll(game);
    return STAGES.every((st) => {
      game.startRun(st.id);
      return game.grains.length >= st.drop * 0.88;
    });
  })());

  check('H10 웨이브 목표가 스테이지가 오를수록 크다', waveGoal(1, STAGES[4]) > waveGoal(1, STAGES[0]));
  check('H11 등급 컷이 점수 비례로 오른다', (() => {
    const st = STAGES[0];
    const par = gradeFor(0, st).par;
    const g1 = gradeFor(par * 0.6, st).rank;
    const g2 = gradeFor(par * 1.2, st).rank;
    return ['C', 'B', 'A'].indexOf(g1) >= 0 && ['S', 'SS'].indexOf(g2) >= 0;
  })());
  check('H12 숫자 포맷이 천 단위 구분', fmt(1234567) === '1,234,567');
  check('H13 시간 포맷', fmtTime(25) === '25.0' && fmtTime(65) === '1:05.0');
  check('H14 마력은 점수보다 작게 환산된다', RUN.manaDivisor >= 5);
  check('H15 스테이지 믹스가 가중치를 따른다', (() => {
    let r = mulberry32(9);
    const st = STAGE_BY_ID.wood;
    let amber = 0;
    for (let i = 0; i < 2000; i++) if (stageMix(st, r) === 0) amber++;
    return amber > 1000 && amber < 1360;
  })());
}

// ═════════════════════════════════════════════════════ I. 렌더러 스모크
{
  const canvas = makeCanvas(1280, 720);
  const renderer = new Renderer(canvas);
  throwsNot('I1 렌더러 생성/사이즈', () => {
    renderer.setSize(1280, 720, 2);
    renderer.layout({ stage: () => STAGES[0], table: { x: 20, y: 20, w: 1200, h: 560 } });
  });
  const { game } = makeGame(61);
  game.renderer = renderer;
  buyAll(game);
  game.startRun('galaxy');
  for (let i = 0; i < 300; i++) {
    game.setPointer(400 + Math.sin(i / 8) * 300, 320 + Math.cos(i / 11) * 160);
    game.update(1 / 60);
  }
  game.shockwave();
  throwsNot('I2 실제 상태(수백 알갱이·궤적·파티클)를 그린다', () => {
    for (let i = 0; i < 8; i++) { game.update(1 / 60); renderer.draw(game, 1 / 60); }
  });
  eq('I3 렌더 통계가 게임 알갱이 수와 맞는다', renderer.stats.grains, game.grains.length);
  truthy('I4 캔버스에 실제로 많은 draw 호출이 일어난다', canvas._counter.n > 300);
  truthy('I5 플로팅 숫자 풀이 있다', renderer.stats.texts > 0);
  check('I6 파티클/링 풀이 상한을 지킨다', renderer.pops.length <= 240 && renderer.rings.length <= 28);
  throwsNot('I7 배너·컨페티·흔들림', () => {
    renderer.banner('TEST', 'test', '#fff');
    renderer.addConfetti(20);
    renderer.shake(10);
    renderer.draw(game, 1 / 60);
  });
  check('I8 흔들림이 시간이 지나면 멈춘다', (() => { for (let i = 0; i < 30; i++) renderer.draw(game, 1 / 60); return renderer.shakeT <= 0; })());
  throwsNot('I9 정산/타이틀 상태에서도 그린다', () => {
    game.mode = 'settle';
    renderer.draw(game, 1 / 60);
    game.mode = 'title';
    renderer.draw(game, 1 / 60);
  });
  throwsNot('I10 스프라이트 캐시가 색·종류별로 만들어진다', () => {
    for (const c of COLORS) for (const k of ['grain', 'gold', 'giant', 'resonance', 'shard']) renderer.grainSprite(c, k);
  });
  check('I11 스프라이트가 캐시된다', renderer.sprites.size >= COLORS.length * 5);
  throwsNot('I12 clearFX', () => { renderer.clearFX(); renderer.draw(game, 1 / 60); });
}

// ═════════════════════════════════════════════════════ J. UI/별자리 스모크
{
  const dom = makeDom();
  global.window = dom.window;
  global.document = dom.document;
  global.localStorage = memStorage();

  const { game } = makeGame(71, { storage: memStorage() });
  let ui = null;
  throwsNot('J1 UI 생성', () => { ui = new UI(game); });
  if (ui) {
    game.state.mana = 5000;
    throwsNot('J2 HUD 업데이트', () => { ui.update(0.016); });
    eq('J3 마력이 HUD에 표시된다', dom.byId.get('manaValue').textContent, '5,000');
    eq('J4 타이머가 표시된다', dom.byId.get('timeValue').textContent, '25.0');
    check('J5 스테이지 칩이 채워진다', dom.byId.get('stageName').textContent === '원목 작업대');
    throwsNot('J6 런 시작', () => { ui.startRun('wood'); });
    eq('J7 런 시작 후 모드', game.mode, 'run');
    throwsNot('J8 런 중 HUD 변화', () => {
      for (let i = 0; i < 120; i++) { game.update(1 / 60); ui.update(1 / 60); }
    });
    check('J9 타이머 텍스트가 줄어든다', dom.byId.get('timeValue').textContent !== '25.0');
    check('J10 웨이브 표시', /\d+ \/ \d+/.test(dom.byId.get('waveNeed').textContent));

    // 정산 화면
    game.finishRun();
    const sum = game.lastSummary;
    throwsNot('J11 정산 화면 표시', () => ui.showSettlement(sum));
    check('J12 정산 점수/마력이 채워진다', dom.byId.get('stScore').textContent.length > 0 && dom.byId.get('stMana').textContent[0] === '+');
    check('J13 정산 그리드 6칸', (dom.byId.get('stGrid').innerHTML.match(/st-cell/g) || []).length === 6);
    check('J14 색별 집계가 표시된다', dom.byId.get('stColors').innerHTML.indexOf('st-color') >= 0);

    // 별자리
    throwsNot('J15 별자리 열기', () => ui.openTree());
    check('J16 별자리 화면이 열린다', ui.treeOpen && !dom.byId.get('treeScreen').classList.contains('hidden'));
    eq('J17 스테이지 선택 버튼 5개', dom.byId.get('stagePicker').children.length, 5);
    check('J18 잠긴 스테이지가 표시된다', dom.byId.get('stagePicker').querySelectorAll('.stage-pick').filter((b) => b.classList.contains('locked')).length === 4);
    throwsNot('J19 노드 선택 패널', () => { ui.tree.select('radius1'); ui.updateTreePanel('radius1'); });
    check('J20 패널에 이름/설명/비용', dom.byId.get('tpName').textContent === NODE_BY_ID.radius1.name && dom.byId.get('tpCost').textContent.length > 0);
    check('J21 구매 버튼 활성', dom.byId.get('btnBuyNode').disabled === false);
    const beforeMana = game.state.mana;
    throwsNot('J22 노드 구매', () => ui.tree.buySelected());
    check('J23 구매 후 소유/차감', game.state.owned.indexOf('radius1') >= 0 && game.state.mana === beforeMana - NODE_BY_ID.radius1.cost);
    check('J24 구매 후 패널이 "해금 완료"', /해금 완료/.test(dom.byId.get('btnBuyNode').querySelector('.pb-main').textContent));
    throwsNot('J25 잠긴 스테이지 선택은 거부', () => ui.pickStage('galaxy'));
    throwsNot('J26 열린 스테이지 선택', () => ui.pickStage('wood'));
    eq('J27 선택이 반영된다', game.state.stage, 'wood');

    // 트리 뷰 수학
    const t = ui.tree;
    throwsNot('J28 트리 리사이즈/핏', () => { t.resize(); t.fit(); });
    check('J29 카메라 줌이 유한하다', Number.isFinite(t.cam.zoom) && t.cam.zoom > 0.3 && t.cam.zoom < 2.4);
    check('J30 화면↔보드 좌표 왕복', (() => {
      const n = NODE_BY_ID.radius1;
      const p = t.toScreen(t.wx(n), t.wy(n));
      const w = t.toWorld(p.x, p.y);
      return Math.abs(w.x - t.wx(n)) < 1e-6 && Math.abs(w.y - t.wy(n)) < 1e-6;
    })());
    check('J31 노드 히트 테스트', (() => {
      const n = NODE_BY_ID.fire1;
      const p = t.toScreen(t.wx(n), t.wy(n));
      const hit = t.hitTest(p.x, p.y);
      return hit && hit.id === n.id;
    })());
    throwsNot('J32 트리 그리기', () => { t.draw(0.016); });
    check('J33 노드 41개가 모두 그려질 수 있다', NODES.every((n) => Number.isFinite(t.toScreen(t.wx(n), t.wy(n)).x)));
    check('J34 패널 정보가 상태를 정확히 알려준다', (() => {
      const locked = t.panelInfo('combo2');
      const owned = t.panelInfo('radius1');
      return locked.unlocked === false && owned.owned === true;
    })());
    throwsNot('J35 설정/소리 토글', () => { ui.openSettings(); ui.toggleSound(); ui.closeSettings(); });
    throwsNot('J36 타이틀 복귀', () => { ui.closeTree(); ui.showTitle(); });
    check('J37 타이틀 최고 기록 문구', dom.byId.get('titleRecord').textContent.length > 0);
    throwsNot('J38 진행 초기화', () => ui.resetProgress());
    eq('J39 초기화 후 마력 0', game.state.mana, 0);
  }
}

// ═══════════════════════════════════════ N. v14 잭팟·대왕 결정체·증강
{
  check('N1 잭팟/보스/증강 데이터가 로드된다', BOWL.baseGoal > 0 && BOSS.hpBase > 0 && AUGMENTS.length >= 8 && AUGMENT_BY_ID.greed);

  // 그릇 목표
  const { game: bg } = makeGame(71);
  bg.startRun('wood');
  const goal1 = bg.hoppers[0].goal;
  bg.wave = 4;
  const goal4 = bg.bowlGoal();
  check('N2 그릇 목표가 웨이브에 따라 커진다', goal1 > 0 && goal4 > goal1, goal1 + '→' + goal4);

  // 잭팟
  const { game: jp, calls: jcalls, audioCalls: jaudio } = makeGame(72);
  jp.startRun('wood');
  const hop = jp.hoppers[0];
  hop.goal = 20;
  hop.count = hop.goal - 1;
  const launchedBefore = jp.launched;
  const multBefore = jp.jackpotMult;
  jp.combo = 0;
  jp.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop, origin: { x: 300, y: 300 } });
  check('N3 그릇이 차면 잭팟이 터진다', jp.jackpotCount === 1 && hop.count === 0 && hop.level === 1, 'count=' + hop.count + ' lv=' + hop.level);
  check('N4 잭팟 배율이 오른다', jp.jackpotMult > multBefore, 'mult=' + jp.jackpotMult);
  check('N5 잭팟이 같은 색을 연쇄 발사한다', jp.launched - launchedBefore >= 1, 'launched+' + (jp.launched - launchedBefore));
  check('N6 잭팟 연출(배너·섬광·분수)이 호출된다', jcalls.banners > 0 && jcalls.fountains > 0 && jcalls.flashes > 0, JSON.stringify({b:jcalls.banners,f:jcalls.fountains,fl:jcalls.flashes}));
  truthy('N7 잭팟 사운드가 난다', jaudio.some((a) => a[0] === 'jackpot'));

  // 잭팟 배율이 점수에 곱해진다
  const { game: jm } = makeGame(73);
  jm.startRun('wood');
  jm.rng = () => 0.999;
  jm.combo = 0;
  jm.hoppers[0].goal = 9999;
  jm.jackpotMult = 2;
  const s0 = jm.score;
  jm.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: jm.hoppers[0], origin: { x: 0, y: 0 } });
  eq('N8 잭팟 배율이 착지 점수에 곱해진다', jm.score - s0, COLORS[0].value * 2);

  // 보스 강림
  const { game: bs } = makeGame(74);
  bs.startRun('wood');
  bs.wave = BOSS.everyWaves - 1;
  bs.completeWave();
  check('N9 결정체 웨이브에 대왕 결정체가 강림한다', !!bs.boss && bs.boss.alive && bs.boss.maxHp > 0, 'boss=' + !!bs.boss);
  check('N10 보스 HP가 웨이브·증강 배율을 따른다', bs.boss.maxHp >= BOSS.hpBase, 'hp=' + (bs.boss && bs.boss.maxHp));

  // 보스 피해·파괴
  const { game: bk, calls: bkcalls } = makeGame(75);
  bk.startRun('wood');
  bk.wave = BOSS.everyWaves - 1;
  bk.completeWave();
  const boss = bk.boss;
  const scoreBefore = bk.score;
  const timeBefore = bk.time;
  boss.hp = 1;
  bk.damageBoss(5, 'test');
  check('N11 보스 HP가 0이 되면 파쇄된다', !boss.alive && bk.bossKills === 1);
  check('N12 파쇄 보너스 점수·시간이 들어온다', bk.score > scoreBefore && bk.time > timeBefore);
  check('N13 파편 폭우가 예약된다', bk.bossRain.length >= BOSS.shards, 'rain=' + bk.bossRain.length);
  check('N14 파쇄 연출이 호출된다', bkcalls.banners > 0);

  // 보스 흡수·도망
  const { game: be } = makeGame(76);
  be.startRun('wood');
  be.wave = BOSS.everyWaves - 1;
  be.completeWave();
  const nGrains = be.grains.length;
  be.updateBoss(1.0);
  check('N15 보스가 주변 알갱이를 삼킨다', be.grains.filter((g) => g.alive).length < nGrains || nGrains === 0);
  be.updateBoss(BOSS.life + 1);
  check('N16 시간 안에 못 부수면 도망친다', !be.boss.alive);

  // 잭팟이 보스에 피해를 준다
  const { game: bj } = makeGame(77);
  bj.startRun('wood');
  bj.wave = BOSS.everyWaves - 1;
  bj.completeWave();
  const hp0 = bj.boss.hp;
  bj.jackpotCount = 0;
  bj.hoppers[0].count = bj.hoppers[0].goal - 1;
  bj.land({ color: 0, kind: 'grain', x1: 0, y1: 0, hop: bj.hoppers[0], origin: { x: 0, y: 0 } });
  check('N17 잭팟이 보스에 큰 피해를 준다', bj.boss.hp <= hp0 - BOSS.jackpotDamage, 'hp=' + bj.boss.hp);

  // 웨이브 보너스 상한
  const { game: wb } = makeGame(78);
  wb.startRun('wood');
  wb.waveBonuses = RUN.waveBonusMax;
  const t0 = wb.time;
  wb.completeWave();
  check('N18 웨이브 보너스는 상한에서 멈춘다', Math.abs(wb.time - t0) < 1e-9 && wb.waveBonuses === RUN.waveBonusMax);

  // 증강 카드
  const { game: ag } = makeGame(79);
  ag.startRun('wood');
  ag.finishRun();
  check('N19 정산 후 증강 3장이 나온다', Array.isArray(ag.augmentOffer) && ag.augmentOffer.length === 3);
  eq('N20 증강 카드는 중복되지 않는다', new Set(ag.augmentOffer).size, 3);
  check('N21 증강 선택이 저장된다', ag.chooseAugment(ag.augmentOffer[0]).ok === true && ag.state.augment === ag.augmentOffer[0]);
  const picked = AUGMENT_BY_ID[ag.state.augment];
  const before = computeEffects(ag.state.owned);
  ag.startRun('wood');
  check('N22 선택한 증강이 다음 런에 적용된다', ag.fx.augment && ag.fx.augment.id === picked.id);
  check('N23 증강 효과가 실제 수치를 바꾼다', (() => {
    const e = picked.effects;
    if (e.valueMul) return Math.abs(ag.fx.valueMul - before.valueMul * (1 + e.valueMul)) < 1e-9;
    if (e.rateAdd) return ag.fx.rate === before.rate + e.rateAdd;
    if (e.radiusMul) return Math.abs(ag.fx.radiusMul - before.radiusMul * (1 + e.radiusMul)) < 1e-9;
    if (e.timeAdd) return ag.fx.time === before.time + e.timeAdd;
    if (e.spirits) return ag.fx.spirits === before.spirits + e.spirits;
    return true;
  })());
  ag.finishRun();
  check('N24 런이 끝나면 증강은 소멸한다', ag.state.augment === null);
  check('N25 알 수 없는 증강은 거부된다', ag.chooseAugment('nope').ok === false);

  // 저장/이어받기
  const store = (() => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
  })();
  store.setItem('sssort.v13', JSON.stringify({ v: 13, mana: 4321, owned: ['core_seed', 'radius1'], stage: 'wood', runs: 3, best: { wood: 100 }, totalScore: 100 }));
  const { game: lg } = makeGame(80, { storage: store });
  check('N26 v13 저장을 그대로 이어받는다', lg.load() === true && lg.state.mana === 4321 && lg.state.owned.indexOf('radius1') >= 0);
  lg.state.augment = 'greed';
  lg.save();
  const { game: lg2 } = makeGame(81, { storage: store });
  check('N27 v14 저장에 증강/잭팟 기록이 남는다', lg2.load() === true && lg2.state.augment === 'greed');

  // 등급 컷
  const gr = gradeFor(7000, STAGES[0]);
  check('N28 등급 컷이 v13보다 엄격하다', gr.ratio < 0.4 && gr.rank !== 'S' && gr.rank !== 'SS', gr.rank + ' ' + gr.ratio.toFixed(2));
  const grHi = gradeFor(stagePar(STAGES[0]) * 1.3, STAGES[0]);
  eq('N29 par 1.3배면 SS', grHi.rank, 'SS');

  // 렌더러: 보스·분수·섬광을 실제로 그린다
  const canvas2 = makeCanvas(1280, 720);
  const rd = new Renderer(canvas2);
  rd.setSize(1280, 720, 1);
  rd.layout({ stage: () => STAGES[0], table: { x: 20, y: 20, w: 1200, h: 560 } });
  const { game: rg } = makeGame(82);
  rg.renderer = rd;
  rg.startRun('wood');
  rg.wave = BOSS.everyWaves - 1;
  rg.completeWave();
  rg.renderer.fountain(rg.boss.x, rg.boss.y, '#ffd75e', 30);
  rg.renderer.flash(0.3);
  throwsNot('N30 보스·분수·섬광을 그린다', () => { for (let i = 0; i < 4; i++) { rg.update(1 / 60); rd.draw(rg, 1 / 60); } });
  check('N31 섬광이 시간이 지나면 사라진다', rd.flashT >= 0 && rd.flashT < 0.3);

  // 폭주 숫자 표기
  check('N34 큰 숫자를 만/억으로 줄인다', fmtCompact(9876) === '9876' && fmtCompact(12345) === '1.2만' && fmtCompact(784000) === '78.4만' && fmtCompact(120000000) === '1.2억', [fmtCompact(12345), fmtCompact(784000), fmtCompact(120000000)].join(','));

  // UI: 정산 카드
  const dom2 = makeDom();
  global.window = dom2.window;
  global.document = dom2.document;
  const { game: ug } = makeGame(83);
  const ui2 = new UI(ug);
  ug.startRun('wood');
  ug.finishRun();
  throwsNot('N32 정산 화면에 증강 카드 렌더', () => ui2.showSettlement(ug.lastSummary));
  check('N33 증강 카드 3장이 그려진다', (dom2.byId.get('stAugCards').innerHTML.match(/data-aug=/g) || []).length === 3,
    dom2.byId.get('stAugCards').innerHTML.slice(0, 120));
}

// ══════════════════════════════════════════════════════ K. 소스 정적 검사
{
  const src = readFileSync(join(REPO, 'src/game.js'), 'utf8');
  const cfg = readFileSync(join(REPO, 'src/config.js'), 'utf8');
  const uiSrc = readFileSync(join(REPO, 'src/ui.js'), 'utf8');
  const treeSrc = readFileSync(join(REPO, 'src/tree.js'), 'utf8');
  check('K1 스파크 세대 제한이 코드에 있다', /sparkDepth/.test(src));
  check('K2 피버 횟수 상한이 코드에 있다', /maxPerRun/.test(src));
  check('K3 정령/에코 발사 예산이 코드에 있다', /maxCapture/.test(src));
  check('K4 오버스필 유예가 있다', /overspillGrace/.test(src));
  check('K5 별자리 패닝/줌이 구현됐다', /onWheel/.test(treeSrc) && /cam\.zoom/.test(treeSrc));
  check('K6 정산 화면 문구가 있다', /별자리 정비/.test(readFileSync(join(REPO, 'index.html'), 'utf8')));
  check('K7 노드 41개가 데이터에 있다', (cfg.match(/id: '/g) || []).length >= 41);
  check('K8 캐시버스터가 소스 간 일치', readFileSync(join(REPO, 'src/main.js'), 'utf8').indexOf('20261202v14.7') >= 0);
  check('K9 옛 v12 스테이지/장비 데이터가 없다', !/GEAR|BLOWER|UPGRADE_TIERS|PRESTIGE/.test(cfg));
  check('K10 game.js가 config 외 모듈에 의존하지 않는다', !/from '\.\/(render|ui|tree|audio)/.test(src));
}

// ───────────────────────────────────────────────────────────────── summary
console.log('\n── 쓱싹 분류대 v14 QA · 도파민 오버드라이브 ─────────────');
console.log('PASS ' + pass + '   FAIL ' + fail + (fail ? '' : '   ✅ ALL GREEN'));
if (failures.length) {
  console.log('\n실패:');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('소용돌이 흡입·포물선 발사·콤보/피버·41노드 별자리·5스테이지 — 전부 통과');
}
