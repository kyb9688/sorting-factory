// MONOLITH CRUSHER — 부트 · 입력 · 메인 루프
//
// 마우스 하나로 전부 한다. 드래그=베기, 클릭=타격, 홀드=드릴.
// 1·2·3 무기, Tab 전환, Esc 멈춤.

import { Renderer } from './render.js?v=20261202monolith1b';
import { AudioEngine } from './audio.js?v=20261202monolith1b';
import { Monolith } from './game.js?v=20261202monolith1b';
import { UI } from './ui.js?v=20261202monolith1b';
import { clamp, tierForRound, RUN } from './config.js?v=20261202monolith1b';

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
const game = new Monolith({ storage });
const ui = new UI(game, audio);
window.__game = game;
window.__ui = ui;
window.__renderer = renderer;
window.__audio = audio;

// ─────────────────────────────────────────────────────────── 사이징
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

// ─────────────────────────────────────────────────────────── 입력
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
  if (game.weapon === 'blade') game.slash(lastPt.x, lastPt.y, p.x, p.y);
  lastPt = p;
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
    if (g.mode === 'run') { ui.openPause(); return; }
    if (g.paused) { ui.closePause(); return; }
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (g.mode === 'run') g.cycleWeapon(1);
    return;
  }
  if (k === '1' || k === '2' || k === '3') {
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

// ─────────────────────────────────────────────────────────── 메인 루프
let prev = performance.now();
function loop(now) {
  const raw = (now - prev) / 1000;
  prev = now;
  const dt = clamp(raw, 0.0005, 0.05);

  if (!game.paused) game.update(dt);

  const events = game.drainEvents();
  renderer.burst(events, game);
  audio.heatRef = game.heat;
  audio.handle(events);
  ui.handleEvents(events);

  const rdt = game.mode === 'break' ? dt * 0.45 : dt;
  renderer.draw(game, rdt);
  ui.update(dt);
  if (audio.drill) audio.setDrillHeat(game.heat);
  if (game.holding && game.weapon !== 'drill') audio.stopDrill();

  requestAnimationFrame(loop);
}

// ─────────────────────────────────────────────────────────── 시작
measure();
renderer.layout(game);
game.layout(lastW || 1600, lastH || 900);
renderer.layout(game);
audio.setMuted(game.save.muted);
ui.renderTitleMeta();
ui.onMode('title');

// 검증용: ?round=6 으로 특정 라운드부터 확인할 수 있다(제품 기능 아님).
const params = new URLSearchParams(location.search);
const jump = Number(params.get('round'));
const jumpTime = Number(params.get('time'));
if (jump > 1) {
  ui.startRun();
  game.round = clamp(Math.floor(jump), 1, 999);
  game.spawnTarget(game.round);
  game.setupOrbitals();
  game.timeLeft = Number.isFinite(jumpTime) && jumpTime > 0 ? jumpTime : game.timeMax;
  game.timeMax = Math.max(game.timeMax, game.timeLeft);
}

requestAnimationFrame(loop);

window.addEventListener('beforeunload', () => game.saveGame());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveGame(); });
setInterval(() => { if (game.mode === 'run' || game.mode === 'forge') game.saveGame(); }, 15000);
