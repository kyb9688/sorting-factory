// 쓱싹 분류대 — boot, camera sizing, pointer/keyboard input, frame loop.

import { Renderer } from './render.js?v=20261130te';
import { AudioEngine } from './audio.js?v=20261130te';
import { Game } from './game.js?v=20261130te';
import { UI } from './ui.js?v=20261130te';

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

const canvas = document.getElementById('scene');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const game = new Game(renderer, audio, null);
const ui = new UI(game);
game.ui = ui;

window.__game = game;
window.__ui = ui;

const tool = game.tool;

// ------------------------------------------------------------------ sizing
let lastW = 0, lastH = 0;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === lastW && h === lastH) return;
  lastW = w; lastH = h;
  renderer.setSize(w, h, dpr);
  game.layout();
  game.applyTool();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 220));

// ------------------------------------------------------------------- input
let lastMove = 0;
let pointerDown = false;
let pinchByPointer = false;
let dragDev = null;
let tapStart = 0;
let tapX = 0, tapY = 0;
const tapMaxMs = 260, tapMaxPx = 12;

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

function setTap(x, y) {
  game.tableTap(x, y);
}

function onPointerDown(e) {
  audio.resume();
  if (e.button === 2) { tool.wide = true; return; }
  // grabbing a device by its grip handle takes priority over the chopsticks
  const dev = game.deviceAtGrip(e.clientX, e.clientY);
  if (dev) {
    dragDev = dev;
    dev._dragOffset = { x: dev.x - e.clientX, y: dev.y - e.clientY };
    tool.pinching = false;
    return;
  }
  pointerDown = true;
  pinchByPointer = true;
  tool.pinching = true;
  tapStart = performance.now();
  tapX = e.clientX; tapY = e.clientY;
  const p = clampToTable(e.clientX, e.clientY);
  if (Math.hypot(p.x - tool.x, p.y - tool.y) > 26) moveTool(e.clientX, e.clientY, 16);
  audio.pinch(true);
}

function onPointerUp(e) {
  if (dragDev) {
    dragDev = null;
    game.save();
    return;
  }
  if (e.button === 2) { tool.wide = false; return; }
  pointerDown = false;
  pinchByPointer = false;
  tool.wide = e.shiftKey ? tool.wide : false;
  if (tool.pinching) {
    tool.pinching = false;
    audio.pinch(false);
  }
  // a quick tap on the table: gentle pulse
  const dt = performance.now() - tapStart;
  const dist = Math.hypot(e.clientX - tapX, e.clientY - tapY);
  if (dt < tapMaxMs && dist < tapMaxPx) {
    const p = clampToTable(e.clientX, e.clientY);
    setTap(p.x, p.y);
  }
}

canvas.addEventListener('pointermove', (e) => {
  if (dragDev) {
    const r = game.tableRect;
    const nx = (e.clientX + dragDev._dragOffset.x - r.x) / r.w;
    const ny = (e.clientY + dragDev._dragOffset.y - r.y) / r.h;
    dragDev.nx = Math.max(0.04, Math.min(0.96, nx));
    dragDev.ny = Math.max(0.04, Math.min(0.96, ny));
    game.layoutDevices();
    return;
  }
  const now = performance.now();
  moveTool(e.clientX, e.clientY, now - (canvas._lt || now - 16));
  canvas._lt = now;
});
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerleave', () => { tool.vx *= 0.3; tool.vy *= 0.3; });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  tool.spread = Math.max(-0.35, Math.min(1.4, tool.spread - e.deltaY * 0.0012));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    audio.resume();
    setTap(tool.x, tool.y);
  } else if (e.key === 'q' || e.key === 'Q') {
    tool.spread = Math.max(-0.35, tool.spread - 0.12);
  } else if (e.key === 'e' || e.key === 'E') {
    tool.spread = Math.min(1.4, tool.spread + 0.12);
  } else if (e.key === 'Shift') {
    tool.wide = true;
  } else if (e.key === 'p' || e.key === 'P') {
    tool.pinching = !tool.pinching;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') tool.wide = false;
});

// --------------------------------------------------------------- main loop
let prev = performance.now();
let fpsAcc = 0, fpsN = 0;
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
  if (game.state.started) {
    fpsAcc += raw; fpsN++;
    if (fpsAcc > 1000) { window.__fps = Math.round(1000 / (fpsAcc / fpsN)); fpsAcc = 0; fpsN = 0; }
  }
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------- start
resize();
const hadSave = game.load();
game.state.started = false; // the table stays still until the player pours
ui.syncAll();
if (hadSave && (game.state.batches > 0 || game.state.total > 0)) {
  ui.$.contBtn.classList.remove('hidden');
}
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
setInterval(() => game.save(), 12000);
