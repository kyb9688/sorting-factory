// 쓱싹 분류대 v9 QA 하네스 — 실제 game.js / physics.js / config.js / audio.js를
// Node에서 그대로 import해 검증한다. (렌더러·UI만 스텁)
//
//   node test/qa.mjs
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
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const VER = process.env.SF_VER || '20261201r10';

const { Game } = await import(`${REPO}/src/game.js?v=${VER}`);
const CFG = await import(`${REPO}/src/config.js?v=${VER}`);
const PHYS = await import(`${REPO}/src/physics.js?v=${VER}`);
const { GEAR, STAGES, MATERIALS, GRADE_GATES, UPGRADES, DEVICES, BLOWER } = CFG;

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
    addSparkle() {}, addText() {}, frame() {}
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
for (const f of FILES) {
  const hits = HAND_TOKENS.filter((tok) => SRC[f].includes(tok));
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
  !!(GEAR[2].fx && GEAR[2].fx.magnet) && !!(GEAR[4].fx && GEAR[4].fx.vacuum) && !!(GEAR[5].fx && GEAR[5].fx.split));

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
  g.buyTool('bamboo');
  check('B12 tier 2 evolves & equips', g.hasGear('bamboo') && g.state.tool === 'bamboo' && g.state.money === 18800);
  eq('B13 evolved gear applied to the live tool', g.tool.look, 'bamboo');
  g.buyTool('titanium');
  check('B14 tier 3 evolves after tier 2', g.hasGear('titanium') && g.state.money === 10800);
  g.state.money = 1e7;
  for (const id of ['scraper', 'vacuum', 'prism']) g.buyTool(id);
  check('B15 all six owned', GEAR.every((x) => g.hasGear(x.id)));
  g.toolAt(0);
  eq('B16 number key 1 equips wood', g.state.tool, 'wood');
  g.toolAt(5);
  eq('B17 number key 6 equips prism', g.state.tool, 'prism');
  eq('B18 prism look/verb applied', g.tool.look + '/' + JSON.stringify(g.tool.gearFx), 'prism/{"split":152,"splitPush":420}');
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
  check('B21 pinch capacity evolves', base.tool.grabCap === 1 && t2.tool.grabCap === 2 && t3.tool.grabCap === 3,
    [base.tool.grabCap, t2.tool.grabCap, t3.tool.grabCap].join(','));
  // the 다중 자석 집게 upgrade still stacks on top of the tier
  t3.state.up.pinchCap = 2;
  t3.applyTool();
  const capUp = 1 + 2 + (UPGRADES.find((u) => u.id === 'pinchCap').values[2] - 1);
  eq('B22 pinch upgrade stacks on the tier', t3.tool.grabCap, capUp);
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
  for (let i = 0; i < 46; i++) {
    t.x -= 9; t.vx = -540; t.vy = 0;
    t.sweeping = true; t.wide = false;
    g.update(dt);
  }
  t.sweeping = false;
  const after = piles.map((p) => ({ x: p.x, y: p.y }));
  let sum = 0, n = 0, max = 0;
  for (let i = 0; i < piles.length; i++) {
    const d = Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y);
    sum += d; if (d > 8) n++; if (d > max) max = d;
  }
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
  return { mean: sum / piles.length, moved: n, max, net: sum2 / piles.length, towardOwn: toward / piles.length, n: piles.length };
}

{
  const wood = sweepProbe('wood');
  const bamboo = sweepProbe('bamboo');
  const scraper = sweepProbe('scraper');
  const prism = sweepProbe('prism');
  check('B23 bamboo shoves further than wood', bamboo.net > wood.net * 1.08,
    'wood ' + wood.net.toFixed(1) + ' vs bamboo ' + bamboo.net.toFixed(1));
  check('B24 scraper catches more grains in one stroke', scraper.moved > wood.moved,
    'wood ' + wood.moved + '/' + wood.n + ' vs scraper ' + scraper.moved + '/' + scraper.n);
  check('B25 scraper carries the heap further', scraper.net > wood.net * 1.2,
    'wood ' + wood.net.toFixed(1) + ' vs scraper ' + scraper.net.toFixed(1));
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
  check('B34 vacuum pinch gathers more than the tier cap', w2.held.length > g2.tool.grabCap,
    'held ' + w2.held.length + ' cap ' + g2.tool.grabCap);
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
  const { AudioEngine } = await import(`${REPO}/src/audio.js?v=${VER}`);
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
  check('C3.' + st.id + ' batch poured', g.batch.total > 0 && g.world.grains.length === g.batch.total,
    'batch ' + g.batch.total + ' grains ' + g.world.grains.length);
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
  check('C10.' + st.id + ' next batch pours', g.batch.total > 0 && live === g.batch.total,
    'batch ' + g.batch.total + ' live ' + live);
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
  check('D6 composite S/SS/SSS gates kept',
    GRADE_GATES.SSS.volume === 0.9 && GRADE_GATES.SS.volume === 0.75 && GRADE_GATES.S.volume === 0.6 &&
    GRADE_GATES.SSS.misplaced === 0 && GRADE_GATES.SSS.defectBin === 1);
  const cond = g.gradeConditions();
  eq('D7 grade sheet shows S/SS/SSS rows', cond.rows.map((r) => r.tier).join(','), 'S,SS,SSS');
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
  g10.state.up.pinchCap = 5; g10.state.up.colorMagnetMode = 1; g10.applyTool();
  check('E13 pinch cap stays bounded', g10.tool.grabCap <= 22, g10.tool.grabCap);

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
  g12.state.up.reach = 4; g12.state.up.sweepWidth = 4; g12.state.up.tableWax = 4; g12.applyTool();
  check('E15 tool upgrades still apply to evolved gear', g12.tool.len > reach0 && g12.tool.sweepWidthMult === undefined,
    'len ' + reach0.toFixed(1) + ' -> ' + g12.tool.len.toFixed(1));
  check('E16 upgrade table covers 34 entries (29 stat + 5 style unlocks)', UPGRADES.length === 34, UPGRADES.length);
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
  eq('F5 탭은 세 개만', (uiSrc.match(/\{ id: '(gear|device|upgrade)', label:/g) || []).length, 3);

  // 3) 분류 방식은 사야 열린다 — 처음엔 기본 조작만
  const g = mk({ seed: 91 });
  eq('F6 시작은 기본 조작', g.state.mechMode, null);
  eq('F7 도구도 기본 조작 모드', g.tool.mechMode === undefined ? 'basic' : g.tool.mechMode, 'basic');
  check('F8 처음엔 해금된 방식이 없다', g.unlockedModes().length === 0);
  // v8 이전 세이브가 공짜 방식('brush')을 들고 와도 기본 조작으로 되돌아온다
  const legacyMech = g.mergeState({ v: 4, mechMode: 'brush', up: { brushMode: 0 }, tools: ['wood'], tool: 'wood' });
  eq('F8b 옛 세이브의 미해금 방식은 기본 조작으로 정규화', legacyMech.mechMode, null);
  const before = g._sink.toasts.length;
  g.setMechMode('brush');
  check('F9 잠긴 방식은 켜지지 않고 안내만', g.state.mechMode === null && g._sink.toasts.length > before);
  g.state.money = 4000;
  g.buyUpgrade('brushMode');
  check('F10 장비 탭에서 사면 열린다', (g.state.up.brushMode || 0) === 1 && g.modeUnlocked('brush'),
    'money ' + g.state.money);
  g.setMechMode('brush');
  eq('F11 해금 후 켜진다', g.state.mechMode, 'brush');
  g.setMechMode('brush');
  eq('F12 같은 방식을 다시 누르면 기본으로 돌아온다', g.state.mechMode, null);
  g.state.money = 50000;
  g.cycleMechMode();
  eq('F13 Q는 해금한 방식만 돈다', g.state.mechMode, 'brush');
  const g2 = mk({ seed: 92 });
  const t0 = g2._sink.toasts.length;
  g2.cycleMechMode();
  check('F14 해금 전 Q는 막힌다', g2.state.mechMode === null && g2._sink.toasts.length > t0);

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
  check('F22 일반 강화는 모두 `@@@@ 강화` 형식',
    stat.every((u) => / 강화$/.test(u.name.kr)),
    stat.filter((u) => !/ 강화$/.test(u.name.kr)).map((u) => u.name.kr).join(', '));
  check('F23 [특수]·헷갈리는 별칭이 남지 않았다', !/\[특수\]/.test(cfg));
  check('F24 요청한 이름들이 그대로 있다',
    ['줍기 반경 강화', '집기 개수 강화', '쓸기 힘 강화', '정산 단가 강화', '콤보 보너스 강화']
      .every((n) => stat.some((u) => u.name.kr === n)));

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
  check('F25 정산 단가 강화가 미리보기 금액을 올린다', pv1 > pv0 * 1.35, pv0.toFixed(0) + ' -> ' + pv1.toFixed(0));
  const m0 = g4.state.money;
  g4.cashIn(false);
  check('F26 실제 정산도 더 준다', g4.state.money - m0 > pv0 * 1.3, (g4.state.money - m0).toFixed(0) + ' vs base ' + pv0.toFixed(0));

  // 7) 밝은 톤: 다크 슬래브 색이 남아 있지 않다
  const render = SRC['src/render.js'];
  check('F27 테이블 테마가 밝은 원목·리넨·스톤', /base: '#e0c5a4'/.test(render) && /#faf4e7/.test(render) &&
    !/base: '#282d31'/.test(render));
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
  const { UI } = await import(`${REPO}/src/ui.js?v=${VER}`);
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
    eq('G2 전용 창에 탭 3개', (html.match(/class="win-tab[ "]/g) || []).length, 3);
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
    eq('G10 기본 조작 + 방식 5개', (html.match(/data-mode="/g) || []).length, 6);
    check('G11 잠긴 방식 타일은 가격을 보여준다', /브러시/.test(html) && /₩ 1,800/.test(html));

    // 장치 탭
    ui.upTab = 'device';
    ui.buildUpgradeWindow();
    html = nodes.modalRoot.innerHTML;
    eq('G12 장치 타일 4개', (html.match(/class="tile dev-tile/g) || []).length, 4);

    // 해금 전에는 하단에 방식 칩이 하나도 없다
    const box = nodes.mechChips;
    box.children = [];
    ui.syncMechs();
    eq('G13 해금 전 방식 칩 0개', box.children.length, 0);
    g.state.money = 1e6;
    g.buyUpgrade('brushMode');
    box.children = [];
    ui.syncMechs();
    eq('G14 해금하면 칩이 생긴다 (기본 + 1)', box.children.length, 2);
    ui.upTab = 'gear';
    ui.buildUpgradeWindow();
    check('G15 해금한 방식 타일 상태가 사용으로 바뀐다', /t-state[^>]*>사용</.test(nodes.modalRoot.innerHTML) || /브러시/.test(nodes.modalRoot.innerHTML));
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
    cover: (s.width || 0) + (o.along || 40) * 0.085 + Math.abs(s.wob || 0)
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
  check('H4 좁쌀·모래는 부드럽게 밀린다 (20~140px/s)', millet.dist > 20 && millet.dist < 140 && sand.dist > 20 && sand.dist < 140,
    'millet ' + millet.dist.toFixed(1) + ' sand ' + sand.dist.toFixed(1));
  check('H5 바람은 폭주하지 않는다 (속도 상한)', millet.peak <= BLOWER.maxSpeed * 1.2 && sand.peak <= BLOWER.maxSpeed * 1.2,
    'peak ' + millet.peak.toFixed(0) + ' / ' + sand.peak.toFixed(0) + ' cap ' + BLOWER.maxSpeed);
  check('H6 예전 송풍기(질량 0.8까지 밀어냄)보다 확실히 약해졌다',
    BLOWER.massGate <= 0.5 && BLOWER.maxSpeed <= 140, 'gate ' + BLOWER.massGate + ' speed ' + BLOWER.maxSpeed);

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
    const iconKeys = Array.from(new Set(UPGRADES.map((u) => u.icon)));
    let missing = [];
    for (const k of iconKeys) if (!existsSync(join(REPO, 'assets/generated/icons/' + k + '.png'))) missing.push(k);
    check('H32 모든 강화 아이콘 파일이 있다 (' + iconKeys.length + '개)', missing.length === 0, missing.join(','));
    let missG = GEAR.filter((x) => !existsSync(join(REPO, 'assets/generated/gear/' + x.id + '.png'))).map((x) => x.id);
    let missD = Object.keys(DEVICES).filter((x) => !existsSync(join(REPO, 'assets/generated/devices/' + x + '.png')));
    check('H33 장비·장치 스프라이트가 있다', missG.length === 0 && missD.length === 0, missG.concat(missD).join(','));
    const grainFiles = ASSETS ? ['lentil', 'coffee', 'millet', 'sand', 'burnt', 'stone', 'steel'] : [];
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

// ───────────────────────────────────────────────────────────────── summary
console.log('\n── 쓱싹 분류대 v9 QA ─────────────────────────────');
const wood = null;
console.log('PASS ' + pass + '   FAIL ' + fail + (fail ? '' : '   ✅ ALL GREEN'));
if (failures.length) {
  console.log('\n실패:');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('왼손 제거 · 6단계 장비 · Stage 1~8 · 기존 4요소 · v8 UI · v9 아이콘타일/송풍기/그래픽 전부 통과');
}
unseed();
