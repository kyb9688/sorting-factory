// MONOLITH BREAKER — 부트 · 입력 · 메인 루프
//
// 마우스 하나로 전부 한다. 드래그=참격, 클릭=타격, 홀드=관통.
// 1·2·3 무기, Tab 전환, Esc 멈춤, M 소리.

import { Renderer } from './render.js?v=20261202steam1b';
import { AudioEngine } from './audio.js?v=20261202steam1b';
import { MonolithBreaker } from './game.js?v=20261202steam1b';
import { UI } from './ui.js?v=20261202steam1b';
import { clamp, tierForRound, CARDS, pickCards, roundLimit } from './config.js?v=20261202steam1b';

const ERRORS = [];
window.__errs = ERRORS;
function fatal(msg) {
  ERRORS.push(String(msg));
  const box = document.getElementById('fatal');
  if (box) { box.textContent = '오류: ' + msg; box.classList.remove('hidden'); }
}
window.addEventListener('error', (e) => fatal((e && e.message) || 'script error'));
window.addEventListener('unhandledrejection', (e) => fatal(String((e && e.reason && e.reason.message) || e.reason || 'rejection')));

const stage = document.getElementById('stage');
const canvas = document.getElementById('scene');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const storage = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const game = new MonolithBreaker({ storage });
const ui = new UI(game, audio);
window.__game = game;
window.__ui = ui;
window.__renderer = renderer;
window.__audio = audio;

// ────────────────────────────────────────────── 사이징
let lastW = 0, lastH = 0, lastDpr = 0, queued = false;
function measure() {
  queued = false;
  const r = stage.getBoundingClientRect();
  const w = Math.max(320, Math.round(r.width));
  const h = Math.max(260, Math.round(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === lastW && h === lastH && dpr === lastDpr) return;
  lastW = w; lastH = h; lastDpr = dpr;
  renderer.setSize(w, h, dpr);
  game.layout(w, h);
  renderer.layout(game);
}
function queue() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(measure);
}
if (window.ResizeObserver) new ResizeObserver(queue).observe(stage);
window.addEventListener('resize', queue);
window.addEventListener('orientationchange', () => setTimeout(queue, 240));

// ────────────────────────────────────────────── 입력
function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

let dragging = false;
let lastPt = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  if (e.button === 2) return;
  const p = pos(e);
  game.setPointer(p.x, p.y);
  lastPt = p;
  dragging = true;
  if (game.mode !== 'run') return;
  if (game.weapon === 'hammer') game.strike(p.x, p.y);
  else if (game.weapon === 'drill') game.setHolding(true);
});

canvas.addEventListener('pointermove', (e) => {
  const p = pos(e);
  game.setPointer(p.x, p.y);
  if (!dragging || game.mode !== 'run') return;
  if (game.weapon === 'blade') {
    const d = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
    if (d > 6) {
      const steps = Math.ceil(d / 18);
      for (let i = 1; i <= steps; i++) {
        const t0 = (i - 1) / steps, t1 = i / steps;
        game.slash(lastPt.x + (p.x - lastPt.x) * t0, lastPt.y + (p.y - lastPt.y) * t0,
          lastPt.x + (p.x - lastPt.x) * t1, lastPt.y + (p.y - lastPt.y) * t1);
      }
      lastPt = p;
    }
  } else {
    lastPt = p;
  }
});

function release() {
  if (!dragging) return;
  dragging = false;
  game.setHolding(false);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('pointerdown', () => audio.resume(), { passive: true });
document.addEventListener('keydown', () => audio.resume(), { passive: true });

function typing(e) {
  const t = e.target;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

window.addEventListener('keydown', (e) => {
  if (typing(e)) return;
  const g = game;
  const k = e.key;

  if (k === 'Escape') {
    e.preventDefault();
    if (ui.labOpen) { ui.closeLab(); return; }
    if (g.paused) { ui.closePause(); return; }
    if (g.mode === 'run') { ui.openPause(); return; }
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (g.mode === 'run') g.cycleWeapon(1);
    return;
  }
  if (k >= '1' && k <= '3') {
    if (g.mode === 'forge') {
      const i = Number(k) - 1;
      if (g.pickCard(i)) audio.card();
      return;
    }
    if (g.mode !== 'run') return;
    const id = { 1: 'blade', 2: 'hammer', 3: 'drill' }[k];
    if (g.switchWeapon(id)) audio.ui(); else audio.error();
    return;
  }
  if (k === 'm' || k === 'M') {
    g.setMuted(!g.save.muted);
    audio.setMuted(g.save.muted);
    ui.toast(g.save.muted ? '소리 끔' : '소리 켬', 900);
    return;
  }
  if (k === 'Enter') {
    if (ui.labOpen) { ui.closeLab(); return; }
    if (g.mode === 'title') { audio.ui(); ui.startRun(); return; }
    if (g.mode === 'results') { audio.ui(); ui.startRun(); return; }
    if (g.mode === 'forge') { e.preventDefault(); g.skipForge(); return; }
    return;
  }
  if ((k === 'q' || k === 'Q') && g.paused) {
    ui.closePause();
    g.abandon();
  }
});

// ────────────────────────────────────────────── 메인 루프
let prev = performance.now();
function loop(now) {
  const raw = (now - prev) / 1000;
  prev = now;
  const dt = clamp(raw, 0.0005, 0.05);

  if (!game.paused && game.mode !== 'title') game.update(dt);

  const events = game.drainEvents();
  renderer.burst(events, game);
  audio.heatRef = game.heat;
  audio.handle(events);
  ui.handleEvents(events);

  const rdt = game.mode === 'break' ? dt * 0.55 : dt;
  renderer.draw(game, rdt);
  ui.update(dt);
  if (audio.drill) audio.setDrillHeat(game.heat);
  if (game.holding && game.weapon !== 'drill') audio.stopDrill();

  requestAnimationFrame(loop);
}

// ────────────────────────────────────────────── 시작
measure();
renderer.layout(game);
game.layout(lastW || 1600, lastH || 900);
renderer.layout(game);
audio.setMuted(game.save.muted);
ui.renderTitleMeta();
ui.onMode('title');

// 검증용 파라미터 (제품 기능 아님): ?round=12&time=90&cards=10&lab=grid&echoes=800
const params = new URLSearchParams(location.search);
const jump = Number(params.get('round'));
const jumpTime = Number(params.get('time'));
const cards = Number(params.get('cards'));
const echoes = Number(params.get('echoes'));
if (Number.isFinite(echoes) && echoes > 0) { game.save.echoes = echoes; ui.renderTitleMeta(); }
if (jump >= 1) {
  const r = clamp(Math.floor(jump), 1, 999);
  const rtier = tierForRound(r);
  // 시작 라운드부터 지금까지의 카드 성장을 대충 재현한다 (검증용)
  ui.startRun();
  game.round = r;
  game.timeMax = Number.isFinite(jumpTime) && jumpTime > 0 ? jumpTime : roundLimit(r, game.stats.timeMul);
  game.timeLeft = game.timeMax;
  if (Number.isFinite(cards) && cards > 0) {
    const rng = Math.random;
    for (let i = 0; i < cards; i++) {
      const opts = pickCards(Math.max(2, r), game.stats, rng, 1);
      if (opts[0]) { opts[0].apply(game.stats); game.owned[opts[0].id] = (game.owned[opts[0].id] || 0) + 1; }
    }
  }
  game.spawnTarget(r);
  game.timeLeft = game.timeMax;
  ui.showBanner(`ROUND ${r}`, rtier.tag, 1200);
}
if (params.get('dev') === '1') {
  // 검증용 샘플 상태 (제품 기능 아님)
  game.save.echoes = Math.max(game.save.echoes, 900);
  game.save.best.round = 40;
  game.save.chips = ['blade-hammer', 'hammer-drill', 'blade-drill', 'hammer-orbital'];
  game.save.links = ['blade-hammer', 'hammer-drill'];
  game.save.relics = ['heart', 'smith', 'eye', 'hourglass', 'shard', 'coil'];
  game.save.equipped = ['heart', 'smith', 'eye'];
  game.save.lab.power = 3;
  game.save.lab.edge = 2;
  game.save.lab.orbit = 1;
  game.save.seenContracts = { hurry: true, titan: true };
  game.save.contracts = ['hurry'];
  game.resetStats();
  ui.renderTitleMeta();
}
const hpFracParam = Number(params.get('hp'));
if (jump >= 1 && Number.isFinite(hpFracParam) && hpFracParam > 0 && hpFracParam < 1 && game.target) {
  // 검증용: 손상된 상태의 균열·장갑 탈락을 확인한다
  const f = clamp(hpFracParam, 0.02, 0.99);
  game.target.hp = Math.max(1, Math.round(game.target.maxHp * f));
  game.target.stage = f <= 0.2 ? 4 : f <= 0.4 ? 3 : f <= 0.6 ? 2 : 1;
  game.target.crack = 1 - f;
  if (game.target.tier.id === 'fusor') {
    const alive = 4 - Math.min(4, game.target.stage);
    for (let i = 0; i < 4; i++) if (renderer.deco && renderer.deco.plates) renderer.deco.plates[i].gone = i >= alive;
  }
}
const labTab = params.get('lab');
if (labTab) {
  ui.openLab('title');
  ui.tab = ['stars', 'grid', 'relics', 'contracts'].includes(labTab) ? labTab : 'stars';
  ui.renderLab();
}

requestAnimationFrame(loop);

window.addEventListener('beforeunload', () => game.saveGame());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveGame(); });
setInterval(() => { if (game.mode === 'run' || game.mode === 'forge') game.saveGame(); }, 15000);
