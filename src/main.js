// 쓱싹 분류대 — PC edition boot: stage sizing, mouse/keyboard input, frame loop.

import { Renderer } from './render.js?v=20261202v12b';
import { AudioEngine } from './audio.js?v=20261202v12b';
import { Game } from './game.js?v=20261202v12b';
import { UI } from './ui.js?v=20261202v12b';
import { t } from './config.js?v=20261202v12b';
import { preloadAll } from './assets.js?v=20261202v12b';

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
  // v10.3: 레티나 화면(dpr 3)에서 2배에서 끊겨 업스케일되며 흐려지던 문제 —
  // 기기 배율을 그대로 써서 알갱이·글자가 실제 픽셀에 맞게 그려진다.
  const dpr = Math.min(3, window.devicePixelRatio || 1);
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
// v7 verbs: LEFT = pick up exactly what the tips point at (precision carry),
// RIGHT = sweep the tool across the stone. One mouse drives one tool.
let lastMove = 0;
let sweepDown = false;
let dragDev = null;
let tapStart = 0;
let tapX = 0, tapY = 0;
let touchMode = null;       // touch fallback state
let touchTimer = 0;
// v11 입력 상태 머신의 '누가 누르고 있는가' — 잃어버린 pointerup을 스스로 찾아낸다.
let heldPointer = null;     // 지금 누르고 있는 포인터 id (없으면 null)
let heldButton = -1;        // 0 = 왼쪽(집기), 2 = 오른쪽(쓸기)
let lostUpWatch = 0;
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

function startSweep(l, shift) {
  sweepDown = true;
  tool.sweeping = true;
  if (shift) tool.wide = true;
  tapStart = performance.now();
  tapX = l.x; tapY = l.y;
  const p = clampToTable(l.x, l.y);
  if (Math.hypot(p.x - tool.x, p.y - tool.y) > 26) moveTool(l.x, l.y, 16);
}

function startPinch(l) {
  const p = clampToTable(l.x, l.y);
  if (Math.hypot(p.x - tool.x, p.y - tool.y) > 26) moveTool(l.x, l.y, 16);
  if (tool.pinching) return;
  tool.pinching = true;
  audio.pinch(true);
}

// ─── v10: 입력 상태 머신 — pointerup/blur/wheel/모달/툴 전환 어느 경로로 빠져나가도
// 여기 하나로 돌아와 젓가락이 '집은 채 멈춰' 있는 일이 없게 한다.
const gameResetInput = typeof game.resetInput === 'function' ? game.resetInput.bind(game) : null;
function resetInputState() {
  clearTimeout(touchTimer);
  sweepDown = false;
  if (dragDev) { dragDev._dragging = false; dragDev = null; }
  touchMode = null;
  tapStart = 0;
  heldPointer = null;
  heldButton = -1;
  if (!tool) return;
  if (gameResetInput) {
    try { gameResetInput(); } catch (e) { /* no world yet */ }
  } else {
    tool.pinching = false;
    tool.sweeping = false;
    tool.wide = false;
  }
}
game.resetInput = resetInputState;

function onPointerDown(e) {
  audio.resume();
  const l = local(e);
  if (game.paused || ui.$modalOpen || ui.$popup) return;
  // ─── v11: 이전 프레임에서 pointerup을 놓쳤다면(창 밖에서 놓기, 오버레이가
  // 이벤트를 삼킴, alt-tab …) 여기서 먼저 청소하고 새 입력을 받는다.
  // 예전에는 tool.pinching/dragDev가 true로 남아 모든 클릭이 무시됐다.
  if (e.button === 0 || (e.pointerType && e.pointerType !== 'mouse')) {
    if (heldPointer != null && heldPointer !== e.pointerId) resetInputState();
    if (tool.pinching && !sweepDown) { tool.pinching = false; if (game.world) game.world.releaseAll(); }
    if (dragDev) { dragDev._dragging = false; dragDev = null; }
  }
  if (e.button === 2 && sweepDown) resetInputState();
  heldPointer = e.pointerId;
  heldButton = e.button === 2 ? 2 : 0;
  // 캔버스가 포인터를 붙잡아 두면 창 밖에서 놓아도 pointerup이 반드시 돌아온다
  try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture 미지원 */ }
  const touch = e.pointerType && e.pointerType !== 'mouse';
  if (e.button === 2) {
    // RIGHT: sweep (Shift+right = wide V-plow)
    if (dragDev) return;
    startSweep(l, e.shiftKey);
    e.preventDefault();
    return;
  }
  if (e.button !== 0 && !touch) return;
  // grabbing a device by its grip handle takes priority over the chopsticks.
  // 송풍기는 몸통 어디를 잡아도 끌 수 있고, 나머지 장치는 그립으로만 옮긴다
  // (긴 진동 바 몸통을 잘못 잡아 알갱이 클릭이 먹히지 않는 일을 막는다).
  const grip = game.deviceAtGrip(l.x, l.y);
  const body = game.deviceBodyAt(l.x, l.y);
  const dev = grip || (body && body.type === 'blower' ? body : null);
  if (dev) {
    if (!game.canMoveDevice(dev)) {
      // 송풍기는 '위치 이동 강화' 전에는 고정 — 왜 못 옮기는지 한 번 알려 준다
      game.ui.toast(t(ui.lang, 'tipMoveLocked'));
      game.audio.deny();
      return;
    }
    dragDev = dev;
    dev._dragOffset = { x: dev.x - l.x, y: dev.y - l.y };
    dev._dragging = true;
    tool.pinching = false;
    return;
  }
  if (dragDev) return;
  if (touch) {
    // touch screens have no right button: sweep, and hold still to pick up
    touchMode = 'sweep';
    startSweep(l, e.shiftKey);
    clearTimeout(touchTimer);
    touchTimer = setTimeout(() => {
      if (touchMode === 'sweep' && sweepDown) {
        tool.sweeping = false; tool.wide = false;
        touchMode = 'pinch';
        startPinch(local(e));
      }
    }, 260);
    return;
  }
  // LEFT: precise pick-up of the grain you point at
  startPinch(l);
}

function onPointerUp(e) {
  if (heldPointer != null && e.pointerId != null && e.pointerId !== heldPointer) return;  // 다른 포인터
  try { if (canvas.releasePointerCapture && e.pointerId != null && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
  heldPointer = null;
  heldButton = -1;
  if (dragDev) {
    dragDev._dragging = false;
    dragDev = null;
    game.save();
    return;
  }
  if (e.button === 2) {
    if (sweepDown) {
      const l = local(e);
      const dt = performance.now() - tapStart;
      const dist = Math.hypot(l.x - tapX, l.y - tapY);
      sweepDown = false;
      tool.sweeping = false;
      tool.wide = false;
      // a quick right click on the stone still taps the table
      if (dt < tapMaxMs && dist < tapMaxPx && !game.paused && !ui.$modalOpen) {
        const p = clampToTable(l.x, l.y);
        game.tableTap(p.x, p.y);
      }
    }
    return;
  }
  if (e.pointerType && e.pointerType !== 'mouse') {
    clearTimeout(touchTimer);
    if (touchMode === 'sweep') {
      const l0 = local(e);
      const dt = performance.now() - tapStart;
      const dist = Math.hypot(l0.x - tapX, l0.y - tapY);
      sweepDown = false;
      tool.sweeping = false;
      tool.wide = false;
      if (dt < tapMaxMs && dist < tapMaxPx && !game.paused && !ui.$modalOpen) {
        const p = clampToTable(l0.x, l0.y);
        game.tableTap(p.x, p.y);
      }
    } else if (touchMode === 'pinch') {
      tool.pinching = false;
      audio.pinch(false);
    }
    touchMode = null;
    return;
  }
  if (tool.pinching) {
    tool.pinching = false;
    audio.pinch(false);
  }
}

canvas.addEventListener('pointermove', (e) => {
  // v11: 버튼이 하나도 안 눌린 pointermove가 오면, pointerup을 놓친 것이다.
  // (집은 채 굳은 젓가락·계속 밀리는 쓸기를 여기서 즉시 푼다)
  if (e.pointerType === 'mouse' && (e.buttons & 3) === 0 && (tool.pinching || sweepDown || dragDev)) {
    const wasHold = tool.pinching;
    tool.pinching = false;
    sweepDown = false;
    tool.sweeping = false;
    tool.wide = false;
    if (dragDev) { dragDev._dragging = false; dragDev = null; game.save(); }
    heldPointer = null; heldButton = -1;
    if (wasHold && game.world && game.world.releaseAll) game.world.releaseAll();
  }
  const l = local(e);
  if (dragDev) {
    game.moveDeviceTo(dragDev, l.x + dragDev._dragOffset.x, l.y + dragDev._dragOffset.y);
    return;
  }
  const now = performance.now();
  moveTool(l.x, l.y, now - (canvas._lt || now - 16));
  canvas._lt = now;
});
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', onPointerUp, true);
window.addEventListener('pointercancel', () => resetInputState(), true);
// the browser menu must never steal a right-drag sweep
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerleave', () => { tool.vx *= 0.3; tool.vy *= 0.3; tool.wide = false; });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // 끌고 있는 송풍기는 휠로 각도를 돌린다 (15°씩) — 도구 각도와 충돌하지 않게 먼저 분기
  if (dragDev && dragDev.type === 'blower') {
    game.rotateDevice(dragDev, (e.deltaY > 0 ? 1 : -1) * Math.PI / 12);
    return;
  }
  if (ui.$modalOpen) return;
  if (e.shiftKey) {
    // Shift+휠 = 벌림(집게 폭). 0~100%가 실제로 집히는 폭에 반영된다.
    tool.spread = Math.max(-0.35, Math.min(1.4, tool.spread - e.deltaY * 0.0016));
    tool.spreadHint = 1.8;
    return;
  }
  // 휠 = 자루 각도. 기본은 수직(0°)이고, 돌리는 방향으로 부드럽게 꺾인다.
  const step = (e.deltaY > 0 ? 1 : -1) * Math.PI / 36;   // ~5°
  const lim = Math.PI * 0.44;
  tool.angleTarget = Math.max(-lim, Math.min(lim, (tool.angleTarget == null ? (tool.angle || 0) : tool.angleTarget) + step));
  tool.angleHint = 1.8;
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
  // 안내 팝업이 떠 있으면 그 팝업이 키를 먼저 받는다 (Esc/Enter는 팝업이 직접 닫는다)
  if (ui.$popup) return;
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
    // Tab은 언제나 '토글' — 업그레이드 창이 열려 있으면 반드시 닫힌다
    // (포커스가 모달 내부 버튼에 있어도 window 키다운으로 여기까지 온다)
    if (ui.modalKind === 'upgrades') {
      ui.closeModal();
    } else {
      if (ui.$modalOpen) ui.closeModal();
      resetInputState();
      ui.togglePanel(true);
    }
    return;
  }
  if (ui.$modalOpen) return; // the open modal owns the rest of the keyboard
  if (k === ' ' || e.code === 'Space') {
    e.preventDefault();
    audio.resume();
    if (!ui.$modalOpen) game.useSkill();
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
  if (k === 'F3') {
    e.preventDefault();
    toggleFps();
    return;
  }
  if (k === 'h' || k === 'H') {
    e.preventDefault();
    ui.toggleZen();
    return;
  }
  if (k === 'm' || k === 'M') {
    game.state.muted = !game.state.muted;
    audio.setMuted(game.state.muted);
    ui.syncSound();
    game.save();
    return;
  }
  // v9: Shift+1~4 — 테이블 위 장치 ON/OFF (1~6 장비 교체와 겹치지 않게 Shift)
  if (e.shiftKey && /^Digit[1-4]$/.test(e.code || '')) {
    e.preventDefault();
    audio.resume();
    game.toggleDeviceByIndex(Number(e.code.slice(5)) - 1);
    return;
  }
  if (k >= '1' && k <= '6') {
    e.preventDefault();
    audio.resume();
    game.toolAt(Number(k) - 1);
    return;
  }
  // v7: only Shift is a movement modifier now — the guard keys are gone.
  if (k === 'Shift') tool.wide = !!(tool.sweeping || sweepDown);
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') tool.wide = false;
});
window.addEventListener('blur', () => {
  resetInputState();
});
// 창을 떠나거나 포인터 이벤트를 놓치면 집기/쓸기 상태를 반드시 풀어 준다
window.addEventListener('pointercancel', () => resetInputState());
window.addEventListener('contextmenu', () => { if (tool.pinching) resetInputState(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) resetInputState(); });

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
// 생성 이미지 에셋은 비동기로 붙는다 — 없으면 각 드로잉이 캔버스 폴백.
preloadAll(() => { game.layout(game.viewW, game.viewH); ui.syncAll(); });
game.state.started = false; // the table stays still until the player pours
ui.syncAll();
ui.setFps(!!game.state.settings.fps, window.__fps || 60);
if (hadSave && (game.state.batches > 0 || game.state.total > 0)) {
  ui.$.contBtn.classList.remove('hidden');
}
requestAnimationFrame(loop);

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
setInterval(() => game.save(), 12000);
