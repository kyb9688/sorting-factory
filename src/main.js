// 쓱싹 분류대 v17 — 부트 · 입력 · 메인 루프
//
// 입력은 하나다. 마우스를 그릇 쪽으로 '쓱' 긋는다. 그게 전부.
// 클릭은 후반에 해금되는 충격파, Tab은 별자리, C는 유물 도감.

import { Renderer } from './render.js?v=20261202v17h';
import { AudioEngine } from './audio.js?v=20261202v17h';
import { Game } from './game.js?v=20261202v17h';
import { UI } from './ui.js?v=20261202v17h';

const ERRORS = [];
window.__errs = ERRORS;
window.addEventListener('error', (e) => {
  ERRORS.push(String((e && e.message) || 'error'));
  const box = document.getElementById('fatal');
  if (box) {
    box.textContent = '오류: ' + (e && e.message ? e.message : 'script error');
    box.classList.remove('hidden');
  }
});
window.addEventListener('unhandledrejection', (e) => {
  ERRORS.push('rejection:' + String((e && e.reason && e.reason.message) || 'unknown'));
});

const stageEl = document.getElementById('stage');
const canvas = document.getElementById('scene');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const game = new Game(renderer, audio);
const ui = new UI(game);
game.ui = ui;

window.__game = game;
window.__ui = ui;
window.__renderer = renderer;

// ────────────────────────────────────────────────────────────────── 사이징
let lastW = 0, lastH = 0, lastDpr = 0, resizeQueued = false;
function measureAndResize() {
  resizeQueued = false;
  const r = stageEl.getBoundingClientRect();
  const w = Math.max(320, Math.round(r.width));
  const h = Math.max(260, Math.round(r.height));
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (w === lastW && h === lastH && dpr === lastDpr) return;
  lastW = w; lastH = h; lastDpr = dpr;
  renderer.setSize(w, h, dpr);
  game.layout(w, h);
  renderer.layout(game);
  if (ui.treeOpen) ui.tree.resize();
}
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(measureAndResize);
}
if (window.ResizeObserver) new ResizeObserver(queueResize).observe(stageEl);
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 240));

// ─────────────────────────────────────────────────────────────────── 입력
function local(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function movePointer(l) {
  const t = game.table;
  const x = Math.max(t.x + 4, Math.min(t.x + t.w - 4, l.x));
  const y = Math.max(t.y + 4, Math.min(t.y + t.h - 4, l.y));
  game.setPointer(x, y);
}

canvas.addEventListener('pointermove', (e) => movePointer(local(e)));

canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  if (e.button === 2) return;
  movePointer(local(e));
  if (game.mode !== 'run') return;
  // 클릭은 분류가 아니다 — 후반 충격파만.
  game.shockwave();
});

canvas.addEventListener('pointerleave', () => {
  game.audio && game.audio.setSweep && game.audio.setSweep(0);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('pointerdown', () => audio.resume(), { passive: true });
document.addEventListener('keydown', () => audio.resume(), { passive: true });

function typingInField(e) {
  const t = e.target;
  if (!t) return false;
  const tag = t.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (t.type || '').toLowerCase();
    return type !== 'checkbox' && type !== 'radio' && type !== 'range' && type !== 'button';
  }
  return false;
}

window.addEventListener('keydown', (e) => {
  if (typingInField(e)) return;
  const k = e.key;
  if (k === 'Escape') {
    e.preventDefault();
    if (!ui.dom.settings.classList.contains('hidden')) { ui.closeSettings(); return; }
    if (ui.relicsOpen) { ui.closeRelics(); return; }
    if (ui.treeOpen) { ui.closeTree(); return; }
    if (ui.settleOpen || game.mode === 'run') return;
    ui.openSettings();
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (ui.treeOpen) ui.closeTree();
    else ui.openTree();
    return;
  }
  if (k === 'c' || k === 'C') {
    if (ui.relicsOpen) ui.closeRelics();
    else ui.openRelics();
    return;
  }
  if (k === 'm' || k === 'M') { ui.toggleSound(); return; }
  if (e.code === 'Space') {
    e.preventDefault();
    if (ui.treeOpen || ui.settleOpen || ui.relicsOpen) return;
    if (game.mode !== 'run') return;
    game.shockwave();
    return;
  }
  if (k === 'Enter') {
    if (!ui.isOverlayOpen()) return;
    e.preventDefault();
    if (!ui.dom.title.classList.contains('hidden')) ui.startRun();
    else if (ui.settleOpen) { ui.hideSettlement(); ui.openTree(); }
    return;
  }
});

// ───────────────────────────────────────────────────────────────── 메인 루프
let prev = performance.now();

function loop(now) {
  const raw = now - prev;
  prev = now;
  const dt = Math.min(0.05, Math.max(0.001, raw / 1000));

  game.update(dt);
  renderer.draw(game, dt);
  ui.update(dt);

  if (audio.ready) {
    const sp = Math.min(1, game.cursor.speed / 1100);
    audio.setSweep(game.mode === 'run' ? sp : 0);
  }
  requestAnimationFrame(loop);
}

// ─────────────────────────────────────────────────────────────────── 시작
measureAndResize();
const hadSave = game.load();
renderer.layout(game);
game.resetRunState();
game.layout(game.viewW, game.viewH);
ui.syncAll();
ui.showTitle();
if (hadSave) ui.syncTitleRecord();
audio.setMuted(game.state.muted);
ui.syncSound();

game.mode = 'title';
game.pour(70);
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
setInterval(() => game.save(), 12000);
