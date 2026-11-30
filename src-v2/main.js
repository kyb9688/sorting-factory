// 쓱싹 분류공장 — bootstrap

import { World } from './physics.js?v=20261130g';
import { Renderer } from './render.js?v=20261130g';
import { AudioEngine } from './audio.js?v=20261130g';
import { Game } from './game.js?v=20261130g';
import { UI } from './ui.js?v=20261130g';
import { STAGES } from './config.js?v=20261130g';

// collect runtime errors so verification can prove a clean console
window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(String(e.message) + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''));
});
window.addEventListener('unhandledrejection', (e) => {
  window.__errors.push('unhandled: ' + String(e.reason));
});

const canvas = document.getElementById('scene');
const audio = new AudioEngine();
const game = new Game(audio);
const renderer = new Renderer(canvas, game);
const ui = new UI(game, audio);

game.canvasRect = { left: 0, top: 0 };

let W = window.innerWidth;
let H = window.innerHeight;
let DPR = Math.min(2, window.devicePixelRatio || 1);

function metrics() {
  const top = document.getElementById('topbar').getBoundingClientRect().height;
  const bottom = document.getElementById('bottombar').getBoundingClientRect().height;
  const mobile = window.innerWidth <= 920;
  const panelW = mobile ? 0 : 338;
  return { top, bottom, panelW };
}

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  document.documentElement.style.setProperty('--vh', H + 'px');
  const m = metrics();
  game.layout(W, H, m);
  renderer.resize(W, H, DPR);
  const r = canvas.getBoundingClientRect();
  game.canvasRect = { left: r.left, top: r.top };
}

window.addEventListener('load', () => setTimeout(resize, 30));
window.addEventListener('resize', () => {
  clearTimeout(window.__rsz);
  window.__rsz = setTimeout(resize, 120);
});
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    clearTimeout(window.__rsz2);
    window.__rsz2 = setTimeout(resize, 160);
  });
}

// ------------------------------------------------------------------ input
function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture?.(e.pointerId);
  const p = pos(e);
  game.pointerDown(p.x, p.y, e.button);
  e.preventDefault();
}, { passive: false });

canvas.addEventListener('pointermove', (e) => {
  const p = pos(e);
  game.pointerMove(p.x, p.y);
}, { passive: true });

canvas.addEventListener('pointerup', (e) => {
  const p = pos(e);
  game.pointerUp(p.x, p.y);
});

canvas.addEventListener('pointerleave', () => {
  game.pointer.x = -600; game.pointer.y = -600;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
});

// ------------------------------------------------------------------ boot
ui.init();

// title screen demo pile
function demoScene() {
  const L = game.layoutData;
  if (!L) return;
  game.world.clear();
  game.world.setBounds(0, 4, L.w, L.field.y1 + 60);
  game.rebuildStageGeometry(false);
  game.stage.trays.forEach((tr, i) => {});
  const cx = L.field.x0 + (L.field.x1 - L.field.x0) * 0.5;
  for (let i = 0; i < 220; i++) {
    const mat = i % 2 ? 'lentil' : 'rice';
    game.spawnParticle(mat, cx + (Math.random() - 0.5) * 44, L.field.y0 + 200 + Math.random() * 50);
  }
}

const hasSave = game.hasSave();
ui.showTitle(hasSave);
resize();
demoScene();

// restore stage from save for the background
if (hasSave) {
  game.stage = STAGES[Math.max(0, Math.min(STAGES.length - 1, game.state.stage - 1))];
  game.rebuildStageGeometry(false);
  demoScene();
}

let started = false;
function beginRun(fresh) {
  audio.resume();
  audio.setMuted(!!game.state.settings.muted);
  if (fresh) {
    game.reset();
  }
  game.started = true;
  game.running = true;
  game.world.clear();
  game.rebuildStageGeometry(false);
  game.startBatch();
  game.tool.x = game.layoutData.w * 0.5;
  game.tool.y = game.layoutData.field.y0 + 220;
  ui.hideTitle();
  ui.syncStatic(true);
  started = true;
  setTimeout(() => {
    ui.toast(game.tr('hint1'), 'hint');
  }, 900);
  setTimeout(() => {
    if (!game.state.stats.cashes) ui.toast(game.tr('hintGrade'));
  }, 5200);
}

document.getElementById('btnStart').addEventListener('click', () => {
  if (game.hasSave() && (game.state.stats.cashes > 0 || game.state.money > 0)) {
    ui.confirmNew(() => beginRun(true));
    return;
  }
  beginRun(true);
});
document.getElementById('btnContinue').addEventListener('click', () => beginRun(false));

// ------------------------------------------------------------------ loop
setTimeout(resize, 120);
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (started) game.update(dt);
  else {
    // idle demo physics — decorative only, never touches the economy
    game.time += dt;
    game.world.step(dt);
    game.afterPhysics(dt);
    game.updateFX(dt);
    game.updateTool(dt);
    for (const b of game.bins) { b.count = 0; b.correct = 0; b.wrong = 0; }
  }
  renderer.draw(dt);
  ui.tick(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose for debugging in the console
window.__game = game;
window.__renderer = renderer;
window.__ui = ui;

// keep the canvas rect fresh while the page scrolls (mobile browsers)
window.addEventListener('scroll', () => {
  const r = canvas.getBoundingClientRect();
  game.canvasRect = { left: r.left, top: r.top };
}, { passive: true });
