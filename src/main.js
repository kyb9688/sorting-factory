// MONOLITH BREAKER — 부트 · 무클릭 마우스 스와이프 입력 · 메인 루프 (v5)
//
// 기본 조작(무클릭 스와이프): 클릭 없이 마우스 움직임만으로 발도 참격/연속 찌르기/차원 관통검 발동!
// 일시정지 메뉴에서 기존 클릭+드래그 방식으로도 전환 가능.

import { Renderer } from './render.js?v=20261203v5';
import { AudioEngine } from './audio.js?v=20261203v5';
import { MonolithBreaker } from './game.js?v=20261203v5';
import { UI } from './ui.js?v=20261203v5';
import { clamp, tierForRound, STARS, BASE, WEAPONS } from './config.js?v=20261203v5';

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

// ────────────────────────────────────────────── 입력 (무클릭 스와이프 + 클릭/드래그 병행)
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
  if (e.button === 2) return;
  const p = pos(e);
  game.setPointer(p.x, p.y);
  lastPt = p;
  lastMoveAt = performance.now();
  dragging = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  game.stroke = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, len: 0 };
  if (!canPlayInput()) return;
  if (game.weapon === 'hammer') game.strike(p.x, p.y);
  else if (game.weapon === 'drill') game.setHolding(true);
});

canvas.addEventListener('pointermove', (e) => {
  const p = pos(e);
  game.setPointer(p.x, p.y);
  const now = performance.now();

  // UI 클릭/오버레이 위에서는 절대 공격 오발 방지
  if (!canPlayInput() || e.target !== canvas) {
    lastPt = p;
    lastMoveAt = now;
    if (game.holding && !dragging) game.setHolding(false);
    return;
  }

  const hoverOn = game.save.hoverAttack !== false;
  if (!lastPt) { lastPt = p; lastMoveAt = now; return; }
  const dtSec = Math.max(0.004, (now - lastMoveAt) / 1000);
  const dist = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
  const speed = dist / dtSec;

  if (game.weapon === 'blade') {
    if (dragging) {
      if (dist > 3) {
        feedSlashSteps(lastPt.x, lastPt.y, p.x, p.y);
        lastPt = p;
        lastMoveAt = now;
      }
    } else if (hoverOn) {
      // 무클릭 마우스 스와이프: 일정 속도 이상으로 모노리스를 가로지르면 자동 3D 일섬 절단!
      if (dtSec > 0.16) game.stroke = null;
      if (dist > 3 && speed >= 135) {
        if (!game.stroke) game.stroke = { x1: lastPt.x, y1: lastPt.y, x2: lastPt.x, y2: lastPt.y, len: 0 };
        feedSlashSteps(lastPt.x, lastPt.y, p.x, p.y);
        lastPt = p;
        lastMoveAt = now;
      } else if (dist > 3) {
        lastPt = p;
        lastMoveAt = now;
      }
    } else {
      lastPt = p;
      lastMoveAt = now;
    }
  } else if (game.weapon === 'hammer') {
    // 연속 찌르기: 무클릭 모드에서는 보스 위를 빠르게 스치면 자동 쾌속 찌르기!
    if (hoverOn && dist > 3 && speed >= 110 && game.hitTest(p.x, p.y, 1.15)) {
      game.strike(p.x, p.y);
    }
    lastPt = p;
    lastMoveAt = now;
  } else if (game.weapon === 'drill') {
    // 차원 관통검: 무클릭 모드에서는 보스 위에 포인터를 올리면 자동 직선 관통!
    if (hoverOn && !dragging) {
      const over = game.hitTest(p.x, p.y, 1.2);
      if (over !== game.holding) game.setHolding(over);
    }
    lastPt = p;
    lastMoveAt = now;
  } else {
    lastPt = p;
    lastMoveAt = now;
  }
});

function release() {
  if (!dragging) {
    if (game.holding && game.weapon === 'drill' && !game.hitTest(game.pointer.x, game.pointer.y, 1.2)) {
      game.setHolding(false);
    }
    return;
  }
  dragging = false;
  const st = game.stroke;
  if (st && game.weapon === 'blade') {
    const c = game.chord(st.x1, st.y1, st.x2, st.y2);
    if (!c.hit && st.len > 30) game.events.push({ type: 'slash', x1: st.x1, y1: st.y1, x2: st.x2, y2: st.y2, hit: false });
    else game.endStroke();
  }
  game.stroke = null;
  game.setHolding(false);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => {
  release();
  lastPt = null;
  if (game.holding) game.setHolding(false);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  if (game.mode !== 'run') return;
  e.preventDefault();
  const before = game.weapon;
  game.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  if (game.weapon !== before) {
    audio.ui();
    const w = WEAPONS[game.weapon];
    if (w) ui.toast(`${w.key} · ${w.kr}`, 700);
  }
}, { passive: false });

window.addEventListener('blur', () => {
  if (game.mode === 'run' && !ui.labOpen && !game.paused) ui.openPause();
});

// 첫 상호작용에서 AudioContext 확실히 언락
const unlockAudio = () => audio.resume();
document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('click', unlockAudio, { passive: true });
document.addEventListener('keydown', unlockAudio, { passive: true });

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
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) { ui.closeLab(); return; }
    if (g.paused) { ui.closePause(); return; }
    if (g.mode === 'run') { ui.openPause(); return; }
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) { ui.closeLab(); return; }
    ui.openLab(g.mode === 'run' || g.mode === 'break' ? 'run' : (g.mode === 'results' ? 'results' : 'title'));
    return;
  }
  if (k >= '1' && k <= '3') {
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
    if (g.mode === 'title' || g.mode === 'results') { audio.ui(); ui.startRun(); return; }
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

  // 무클릭 스와이프 정지 시 획 자동 정리
  if (!dragging && game.stroke && (now - lastMoveAt) > 150) {
    game.stroke = null;
  }

  if (!game.paused && game.mode !== 'title') game.update(dt);

  const events = game.drainEvents();
  renderer.burst(events, game);
  audio.heatRef = game.heat;
  audio.handle(events);
  ui.handleEvents(events);

  const rdt = game.mode === 'break' ? dt * 0.55 : dt;
  renderer.draw(game, rdt);
  audio.setMaterial(game.target ? game.target.tier.shape : 'rock');
  audio.update(dt, game);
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
if (game.mode === 'title') game.spawnTarget(51);

// 검증용 파라미터: ?round=12&gold=900&cores=40&lab=stars|skills|relics|rebirth&hp=0.5&dev=1
const params = new URLSearchParams(location.search);
const jump = Number(params.get('round'));
const jumpGold = Number(params.get('gold'));
const jumpCores = Number(params.get('coins') || params.get('cores'));
const jumpStars = Number(params.get('stars'));
const jumpRebirth = Number(params.get('rebirths'));
if (params.get('dev') === '1') {
  game.devSession = true;
  game.save.cores = Math.max(game.save.cores, 160);
  game.save.gold = Math.max(game.save.gold, 800);
  game.gold = game.save.gold;
  game.save.best.round = Math.max(game.save.best.round, 45);
  game.save.chips = ['blade-hammer', 'hammer-drill', 'blade-drill', 'hammer-orbital'];
  game.save.links = ['blade-hammer', 'hammer-drill'];
  game.save.relics = ['heart', 'smith', 'eye', 'hourglass', 'shard', 'coil'];
  game.save.equipped = ['heart', 'smith', 'eye'];
  game.save.rebirths = 3;
  game.save.seenContracts = { hurry: true, titan: true };
  game.resetStats();
  ui.renderTitleMeta();
}
if (Number.isFinite(jumpCores) && jumpCores > 0) { game.save.cores = jumpCores; ui.renderTitleMeta(); }
if (Number.isFinite(jumpGold) && jumpGold > 0) { game.gold = jumpGold; game.save.gold = jumpGold; }
if (Number.isFinite(jumpRebirth) && jumpRebirth > 0) { game.save.rebirths = jumpRebirth; game.resetStats(); }
if (jump >= 1) {
  const r = clamp(Math.floor(jump), 1, 999);
  ui.startRun();
  game.round = r;
  if (Number.isFinite(jumpGold) && jumpGold > 0) { game.gold = jumpGold; game.save.gold = jumpGold; }
  if (Number.isFinite(jumpStars) && jumpStars > 0) {
    for (let i = 0; i < jumpStars; i++) {
      const node = STARS[i % STARS.length];
      game.stars[node.id] = Math.min(node.max, (game.stars[node.id] || 0) + 1);
      if ((i + 1) % STARS.length === 0) break;
    }
    game.save.stars = { ...game.stars };
    game.resetStats();
  }
  game.timeMax = runTimeMax(game.stats, game.save);
  game.timeLeft = game.timeMax;
  game.spawnTarget(r);
  ui.showBanner(`${r}라운드`, tierForRound(r).kr, 1200);
}
const hpFracParam = Number(params.get('hp'));
if (jump >= 1 && Number.isFinite(hpFracParam) && hpFracParam > 0 && hpFracParam < 1 && game.target) {
  const f = clamp(hpFracParam, 0.02, 0.99);
  game.target.hp = Math.max(1, Math.round(game.target.maxHp * f));
  game.target.stage = f <= 0.2 ? 4 : f <= 0.4 ? 3 : f <= 0.6 ? 2 : 1;
  if (game.target.wall) {
    game.target.phase = f <= BASE.wallPhaseAt[1] ? 2 : f <= BASE.wallPhaseAt[0] ? 1 : 0;
  }
  renderer.prepare(game);
}
const labTab = params.get('lab');
if (labTab) {
  ui.openLab(jump >= 1 ? 'run' : 'title');
  ui.tab = ['stars', 'skills', 'relics', 'grid', 'rebirth', 'contracts'].includes(labTab) ? labTab : 'stars';
  ui.renderLab();
}

requestAnimationFrame(loop);

window.addEventListener('beforeunload', () => game.saveGame());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveGame(); });
setInterval(() => { if (game.mode === 'run' || game.mode === 'break') game.saveGame(); }, 15000);
