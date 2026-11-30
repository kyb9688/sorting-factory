// 쓱싹 분류대 — PC edition boot: stage sizing, mouse/keyboard input, frame loop.

import { Renderer } from './render.js?v=20261201v4b';
import { AudioEngine } from './audio.js?v=20261201v4b';
import { Game } from './game.js?v=20261201v4b';
import { UI } from './ui.js?v=20261201v4b';

const ERRORS = [];
window.__errs = ERRORS;
window.addEventListener('error', (e) => {
  ERRORS.push(String((e && e.message) || 'error'));
  const box = document.getElementById('fatal');
  if (box) { box.textContent = '오류: ' + (e && e.message ? e.message : 'script error'); box.classList.remove('hidden'); }
});
window.addEventListener('unhandledrejection', (e) => {
  ERRORS.push('rejection:' + String((e && e.reason && e.reason.message) || 'unknown'));
});

const stage = document.getElementById('stage');
const canvas = document.getElementById('scene');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const game = new Game(renderer, audio, null);
const ui = new UI(game);
game.ui = ui;

window.__game = game;
window.__ui = ui;

const tool = game.tool;

// ------------------------------------------------------------------- sizing
let lastW = 0, lastH = 0, lastDpr = 0;
let resizeQueued = false;
function measureAndResize() {
  resizeQueued = false;
  const r = stage.getBoundingClientRect();
  const w = Math.max(280, Math.round(r.width));
  const h = Math.max(220, Math.round(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === lastW && h === lastH && dpr === lastDpr) return;
  lastW = w; lastH = h; lastDpr = dpr;
  renderer.setSize(w, h, dpr);
  game.layout(w, h);
  game.applyTool();
}
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(measureAndResize);
}
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => queueResize());
  ro.observe(stage);
}
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 220));

// -------------------------------------------------------------------- input
let lastMove = 0;
let pointerDown = false;
let dragDev = null;
let tapStart = 0;
let tapX = 0, tapY = 0;
const tapMaxMs = 260, tapMaxPx = 12;

function local(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function clampToTable(x, y) {
  const r = game.tableRect || { x: 0, y: 0, w: 100, h: 100 };
  const m = 8;
  return {
    x: Math.max(r.x + m, Math.min(r.x + r.w - m, x)),
    y: Math.max(r.y + m, Math.min(r.y + r.h - m, y))
  };
}

function moveTool(x, y, dtMs) {
  const p = clampToTable(x, y);
  // cap dt: a pointer jump after a pause (or a coalesced event) must still read
  // as a real stroke, not as a near-zero velocity over several seconds
  const dt = Math.min(70, Math.max(8, dtMs || 16)) / 1000;
  const vx = (p.x - tool.x) / dt;
  const vy = (p.y - tool.y) / dt;
  tool.vx = tool.vx * 0.5 + vx * 0.5;
  tool.vy = tool.vy * 0.5 + vy * 0.5;
  const sp = Math.hypot(tool.vx, tool.vy);
  if (sp > 2800) { tool.vx = (tool.vx / sp) * 2800; tool.vy = (tool.vy / sp) * 2800; }
  tool.px = tool.x; tool.py = tool.y;
  tool.x = p.x; tool.y = p.y;
  tool.active = true;
  lastMove = performance.now();
}

function onPointerDown(e) {
  audio.resume();
  const l = local(e);
  if (game.paused || ui.$modalOpen) return;
  if (e.button === 2) {
    tool.pinching = true;
    audio.pinch(true);
    e.preventDefault();
    return;
  }
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  // grabbing a device by its grip handle takes priority over the chopsticks
  const dev = game.deviceAtGrip(l.x, l.y);
  if (dev && ui.panelOpen) {
    dragDev = dev;
    dev._dragOffset = { x: dev.x - l.x, y: dev.y - l.y };
    tool.sweeping = false;
    return;
  }
  if (dragDev) return;
  pointerDown = true;
  tool.sweeping = true;
  if (e.shiftKey) tool.wide = true;
  tapStart = performance.now();
  tapX = l.x; tapY = l.y;
  const p = clampToTable(l.x, l.y);
  if (Math.hypot(p.x - tool.x, p.y - tool.y) > 26) moveTool(l.x, l.y, 16);
}

function onPointerUp(e) {
  if (dragDev) {
    dragDev = null;
    game.save();
    return;
  }
  if (e.button === 2) {
    if (tool.pinching) {
      tool.pinching = false;
      audio.pinch(false);
    }
    return;
  }
  pointerDown = false;
  tool.sweeping = false;
  tool.wide = false;
  // a quick click on the table: gentle pulse
  if (e.button === 0) {
    const l = local(e);
    const dt = performance.now() - tapStart;
    const dist = Math.hypot(l.x - tapX, l.y - tapY);
    if (dt < tapMaxMs && dist < tapMaxPx && !game.paused) {
      const p = clampToTable(l.x, l.y);
      game.tableTap(p.x, p.y);
    }
  }
}

canvas.addEventListener('pointermove', (e) => {
  const l = local(e);
  if (dragDev) {
    const r = game.tableRect;
    const nx = (l.x + dragDev._dragOffset.x - r.x) / r.w;
    const ny = (l.y + dragDev._dragOffset.y - r.y) / r.h;
    dragDev.nx = Math.max(0.04, Math.min(0.96, nx));
    dragDev.ny = Math.max(0.04, Math.min(0.96, ny));
    game.layoutDevices();
    return;
  }
  const now = performance.now();
  moveTool(l.x, l.y, now - (canvas._lt || now - 16));
  canvas._lt = now;
});
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerleave', () => { tool.vx *= 0.3; tool.vy *= 0.3; tool.wide = false; });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  tool.spread = Math.max(-0.35, Math.min(1.4, tool.spread - e.deltaY * 0.0012));
  tool.spreadHint = 1.7;
}, { passive: false });

// ---------------------------------------------------------------- keyboard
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

function toggleFps() {
  const on = !game.state.settings.fps;
  game.setSetting('fps', on);
  ui.setFps(on, window.__fps || 60);
  if (ui.$modalOpen && ui.modalKind === 'settings') {
    const box = document.getElementById('setFps');
    if (box) box.checked = on;
  }
}

window.addEventListener('keydown', (e) => {
  if (typingInField(e)) return;
  const k = e.key;

  if (k === 'Escape') {
    e.preventDefault();
    audio.resume();
    if (ui.$modalOpen) {
      ui.closeModal();
    } else {
      ui.openSettings();
    }
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    audio.resume();
    if (ui.$modalOpen) ui.closeModal();
    ui.togglePanel();
    return;
  }
  if (ui.$modalOpen) return; // the open modal owns the rest of the keyboard
  if (k === ' ' || e.code === 'Space') {
    e.preventDefault();
    audio.resume();
    if (!ui.$modalOpen) game.tableTap(tool.x, tool.y);
    return;
  }
  if (k === 'Enter') {
    e.preventDefault();
    if (!ui.$modalOpen) game.cashIn(false);
    return;
  }
  if (k === 'F11') {
    e.preventDefault();
    ui.toggleFullscreen();
    return;
  }
  if (k === 'h' || k === 'H') {
    e.preventDefault();
    ui.toggleZen();
    return;
  }
  if (k === 'f' || k === 'F') {
    e.preventDefault();
    toggleFps();
    return;
  }
  if (k === 'q' || k === 'Q') {
    e.preventDefault();
    audio.resume();
    game.cycleMechMode();
    return;
  }
  if (k === 'm' || k === 'M') {
    game.state.muted = !game.state.muted;
    audio.setMuted(game.state.muted);
    ui.syncSound();
    game.save();
    return;
  }
  if (k >= '1' && k <= '4') {
    e.preventDefault();
    game.toolAt(Number(k) - 1);
    return;
  }
  if (k === 'q' || k === 'Q') {
    tool.spread = Math.max(-0.35, tool.spread - 0.12);
    tool.spreadHint = 1.7;
  } else if (k === 'e' || k === 'E') {
    tool.spread = Math.min(1.4, tool.spread + 0.12);
    tool.spreadHint = 1.7;
  } else if (k === 'Shift') {
    tool.wide = true;
  } else if (k === 'p' || k === 'P') {
    tool.pinching = !tool.pinching;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') tool.wide = false;
});
window.addEventListener('blur', () => {
  tool.wide = false;
  tool.pinching = false;
  pointerDown = false;
  dragDev = null;
});

// --------------------------------------------------------------- main loop
let prev = performance.now();
let fpsAcc = 0, fpsN = 0, fpsShown = 0;
function loop(now) {
  const raw = now - prev;
  prev = now;
  const dt = Math.min(0.05, Math.max(0.001, raw / 1000));
  // relax the sweep velocity when the pointer rests
  if (now - lastMove > 70) {
    tool.vx *= Math.pow(0.02, dt);
    tool.vy *= Math.pow(0.02, dt);
  }
  game.update(dt);
  if (game.state.started && !game.paused) {
    fpsAcc += raw; fpsN++;
    if (fpsAcc > 1000) {
      window.__fps = Math.round(1000 / (fpsAcc / fpsN));
      fpsAcc = 0; fpsN = 0;
      if (game.state.settings.fps && window.__fps !== fpsShown) {
        fpsShown = window.__fps;
        ui.setFps(true, window.__fps);
      }
    }
  }
  requestAnimationFrame(loop);
}

// -------------------------------------------------------------------- start
measureAndResize();
const hadSave = game.load();
game.state.started = false; // the table stays still until the player pours
ui.syncAll();
ui.setFps(!!game.state.settings.fps, window.__fps || 60);
if (hadSave && (game.state.batches > 0 || game.state.total > 0)) {
  ui.$.contBtn.classList.remove('hidden');
}
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
setInterval(() => game.save(), 12000);
