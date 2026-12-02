// 쓱싹 분류대 v15 — 부트 · 입력 · 메인 루프
//
// v15.1: 분류 입력은 모든 장비가 '방향 스치기(스와이프)'로 통일된다.
// 커서를 빠르게 움직여 콩알을 스치면, 커서의 이동 방향에 가장 가까운 그릇으로 날아간다.
// 클릭은 충격파(마법 해금 후)만. Lv.4부터는 스치기만 해도 자동 선별.

import { Renderer } from './render.js?v=20261202v15.2b';
import { AudioEngine } from './audio.js?v=20261202v15.2b';
import { Game } from './game.js?v=20261202v15.2b';
import { UI } from './ui.js?v=20261202v15.2b';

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

const stage = document.getElementById('stage');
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
  const r = stage.getBoundingClientRect();
  const w = Math.max(300, Math.round(r.width));
  const h = Math.max(240, Math.round(r.height));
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
if (window.ResizeObserver) new ResizeObserver(queueResize).observe(stage);
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 240));

// ─────────────────────────────────────────────────────────────────── 입력
function local(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

let lastPointer = { x: 640, y: 360 };
function movePointer(l) {
  const t = game.table;
  const x = Math.max(t.x + 4, Math.min(t.x + t.w - 4, l.x));
  const y = Math.max(t.y + 4, Math.min(t.y + t.h - 4, l.y));
  lastPointer = { x, y };
  game.setPointer(x, y);
}

canvas.addEventListener('pointermove', (e) => {
  const l = local(e);
  movePointer(l);
});

canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  if (e.button === 2) return;
  const l = local(e);
  movePointer(l);
  if (game.mode !== 'run') {
    // 제목/정산/별자리 위에서는 클릭이 게임을 건드리지 않는다.
    return;
  }
  // v15.1: 클릭은 분류가 아니다 — 분류는 마우스를 그릇 방향으로 스치는 것.
  let hintedSwipe = false;
  if (!game.autoSelect() && !game._hintSwipe) {
    game._hintSwipe = true;
    hintedSwipe = true;
    ui.toast('클릭이 아니라, 맞는 색 그릇 방향으로 마우스를 쓱 스치세요', 'bad');
  }
  const r = game.shockwave();
  if (!r.ok && r.reason === 'locked' && !game._hintShock && !hintedSwipe) {
    game._hintShock = true;
    ui.toast('충격파는 별자리 [마법] 가지에서 해금합니다', 'bad');
  }
});

function releaseFlick() {
  game.flickHeld = false;
}
canvas.addEventListener('pointerup', releaseFlick);
window.addEventListener('pointerup', releaseFlick);
canvas.addEventListener('pointercancel', releaseFlick);

canvas.addEventListener('pointerleave', () => {
  game.audio && game.audio.setSweep && game.audio.setSweep(0);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// 첫 제스처에서 오디오/앰비언트를 깨운다
document.addEventListener('pointerdown', () => audio.resume(), { passive: true });
document.addEventListener('keydown', () => audio.resume(), { passive: true });

// ────────────────────────────────────────────────────────────────── 키보드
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
  const code = e.code;

  if (k === 'Escape') {
    e.preventDefault();
    if (!ui.dom.settings.classList.contains('hidden')) { ui.closeSettings(); return; }
    if (ui.treeOpen) { ui.closeTree(); return; }
    if (ui.settleOpen) return;
    if (!ui.dom.title.classList.contains('hidden')) return;
    ui.openSettings();
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (ui.treeOpen) ui.closeTree();
    else ui.openTree();
    return;
  }
  if (k === 'm' || k === 'M') {
    ui.toggleSound();
    return;
  }
  if (k === 'F3') {
    e.preventDefault();
    game.state.settings.fps = !game.state.settings.fps;
    ui.setFps(game.state.settings.fps, window.__fps || 60);
    ui.syncSound();
    game.save();
    return;
  }
  if (code === 'Space') {
    e.preventDefault();
    if (ui.treeOpen || ui.settleOpen || !ui.dom.settings.classList.contains('hidden')) return;
    if (game.mode !== 'run') return;
    const r = game.shockwave();
    if (!r.ok && r.reason === 'locked' && !game._hintShock) {
      game._hintShock = true;
      ui.toast('충격파는 별자리 [마법] 가지에서 해금합니다', 'bad');
    }
    return;
  }  if (k === 'Enter') {
    if (!ui.isOverlayOpen()) return;
    e.preventDefault();
    if (!ui.dom.title.classList.contains('hidden')) ui.startRun();
    else if (ui.settleOpen) { ui.hideSettlement(); ui.openTree(); }
    return;
  }
  if (k === 'r' || k === 'R') {
    if (game.mode === 'run' && !ui.isOverlayOpen()) {
      game.audio && game.audio.deny && game.audio.deny();
    }
  }
});

// ───────────────────────────────────────────────────────────────── 메인 루프
let prev = performance.now();
let fpsAcc = 0, fpsN = 0, fpsShown = 0;

function loop(now) {
  const raw = now - prev;
  prev = now;
  const dt = Math.min(0.05, Math.max(0.001, raw / 1000));

  game.update(dt);
  renderer.draw(game, dt);
  ui.update(dt);

  // 소용돌이 바람 소리 — 커서 속도에 따라
  if (audio.ready) {
    const sp = Math.min(1, game.cursor.speed / 1100);
    audio.setSweep(game.mode === 'run' ? sp : 0);
  }

  fpsAcc += raw; fpsN++;
  if (fpsAcc > 1000) {
    window.__fps = Math.round(1000 / (fpsAcc / fpsN));
    fpsAcc = 0; fpsN = 0;
    if (game.state.settings.fps && window.__fps !== fpsShown) {
      fpsShown = window.__fps;
      ui.setFps(true, window.__fps);
    }
  }
  requestAnimationFrame(loop);
}

// ─────────────────────────────────────────────────────────────────── 시작
measureAndResize();
const hadSave = game.load();
renderer.layout(game);
game.resetRunState();
ui.syncAll();
ui.showTitle();
if (hadSave) ui.syncTitleRecord();
audio.setMuted(game.state.muted);
ui.setFps(!!game.state.settings.fps, window.__fps || 60);

// 제목 화면 뒤에서도 테이블에 알갱이가 깔려 있게 (분위기용)
game.mode = 'title';
game.pour(90);
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
setInterval(() => game.save(), 12000);
