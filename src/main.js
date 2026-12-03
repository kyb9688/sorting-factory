// MONOLITH BREAKER — 부트 · 무클릭 참격 + 드래그 문양 스킬 입력 · 메인 루프 (v6)

import { Renderer } from './render.js?v=20261203v6';
import { AudioEngine } from './audio.js?v=20261203v6';
import { MonolithBreaker } from './game.js?v=20261203v6';
import { UI } from './ui.js?v=20261203v6';
import { clamp, RUNE_SKILLS } from './config.js?v=20261203v6';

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
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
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

// ────────────────────────────────────────────── 입력 (참격 단일화 + 드래그 문양 스킬)
function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

let dragging = false;
let lastPt = null;
let lastMoveAt = 0;

function canPlayInput() {
  return game.mode === 'run' && !game.paused && !ui.labOpen && !ui.isCodexOpen();
}

function feedSlashSteps(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d < 3) return;
  const steps = Math.max(1, Math.ceil(d / 9));
  for (let i = 1; i <= steps; i++) {
    const t0 = (i - 1) / steps, t1 = i / steps;
    game.slash(
      ax + (bx - ax) * t0, ay + (by - ay) * t0,
      ax + (bx - ax) * t1, ay + (by - ay) * t1,
    );
  }
}

canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  if (e.button === 2) {
    if (game.armedSkill) {
      game.cancelArmedSkill();
      ui.toast('문양 스킬 취소', 900);
      ui.syncHud();
    }
    return;
  }
  const p = pos(e);
  game.setPointer(p.x, p.y);
  lastPt = p;
  lastMoveAt = performance.now();
  dragging = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  if (!canPlayInput()) return;

  if (game.armedSkill) {
    game.beginGesture(p.x, p.y);
  } else {
    game.stroke = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, len: 0 };
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p = pos(e);
  game.setPointer(p.x, p.y);
  const now = performance.now();

  if (!canPlayInput() || e.target !== canvas) {
    lastPt = p;
    lastMoveAt = now;
    return;
  }

  // 드래그 문양 스킬 그리는 중!
  if (game.gestureActive) {
    game.moveGesture(p.x, p.y);
    lastPt = p;
    lastMoveAt = now;
    return;
  }

  // 문양 스킬 대기 중인데 아직 누르지 않았으면 기본 참격 차단
  if (game.armedSkill) {
    lastPt = p;
    lastMoveAt = now;
    return;
  }

  const hoverOn = game.save.hoverAttack !== false;
  if (!lastPt) { lastPt = p; lastMoveAt = now; return; }
  const dtSec = Math.max(0.004, (now - lastMoveAt) / 1000);
  const dist = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
  const speed = dist / dtSec;

  if (dragging) {
    feedSlashSteps(lastPt.x, lastPt.y, p.x, p.y);
  } else if (hoverOn && dist >= 4 && speed >= 75) {
    if (!game.stroke) game.stroke = { x1: lastPt.x, y1: lastPt.y, x2: lastPt.x, y2: lastPt.y, len: 0 };
    feedSlashSteps(lastPt.x, lastPt.y, p.x, p.y);
  } else if (hoverOn && dist < 2 && game.stroke && game.stroke.len >= 36) {
    game.endStroke();
  }

  lastPt = p;
  lastMoveAt = now;
});

function releasePointer(e) {
  if (!dragging) return;
  dragging = false;
  try { if (e && e.pointerId != null) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }

  if (game.gestureActive) {
    const r = game.finishGesture();
    if (!r.ok && r.reason !== 'inactive') {
      audio.error();
      ui.toast('문양이 너무 작거나 일치하지 않습니다 — 크게 다시 그려주세요', 1300);
    }
    ui.syncHud();
    return;
  }
  game.endStroke();
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('pointerdown', () => audio.resume(), { passive: true });
window.addEventListener('click', () => audio.resume(), { passive: true });

// ────────────────────────────────────────────── 키보드 단축키
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  audio.resume();
  const k = e.key;
  if (k === 'Tab') {
    e.preventDefault();
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) ui.closeLab();
    else ui.openLab(game.mode === 'run' || game.mode === 'break' ? 'run' : game.mode);
    return;
  }
  if (k === 'Escape') {
    if (game.armedSkill) { game.cancelArmedSkill(); ui.syncHud(); return; }
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) { ui.closeLab(); return; }
    if (game.mode === 'run' || game.mode === 'break') ui.togglePause();
    return;
  }
  if (k === 'Enter' || k === ' ') {
    if (game.mode === 'title' && !ui.labOpen && !ui.isCodexOpen()) { e.preventDefault(); ui.startRun(); return; }
    if (game.mode === 'results' && !ui.labOpen) { e.preventDefault(); ui.startRun(); return; }
  }
  if (game.mode === 'run' && !game.paused && !ui.labOpen) {
    const idx = ['1', '2', '3', '4'].indexOf(k);
    if (idx >= 0 && RUNE_SKILLS[idx]) {
      const sk = RUNE_SKILLS[idx];
      const r = game.armSkill(sk.id);
      if (r.ok) {
        audio.ui();
        if (r.armed) ui.toast(`${sk.kr} 대기 — 화면에 ${sk.shapeKr}`, 1400);
      } else {
        audio.error();
        ui.toast(`참격 스택 ${game.skillStackCost(sk.id)}회 필요 (또는 쿨타임/잠김)`, 1200);
      }
      ui.syncHud();
      return;
    }
  }
  if ((k === 'q' || k === 'Q') && game.paused && !ui.labOpen) {
    ui.closePause();
    game.abandon();
  }
});

// ────────────────────────────────────────────── 메인 루프
let lastTs = performance.now();
function loop(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;

  if (!dragging && game.stroke && performance.now() - lastMoveAt > 180) {
    game.endStroke();
  }

  game.update(dt);
  const events = game.drainEvents();
  if (events.length) {
    audio.handle(events);
    renderer.burst(events, game);
    ui.onEvents(events);
  }

  renderer.draw(game, dt);
  ui.tick(dt);
  requestAnimationFrame(loop);
}

// 초기 실행
measure();
audio.setMuted(!!game.save.muted);
ui.syncToggles();
ui.renderTitleMeta();
requestAnimationFrame(loop);
