// MONOLITH BREAKER — 부트 · 입력 · 메인 루프
//
// 마우스 하나로 전부 한다. 길게 긋기=참격, 클릭=타격, 누르고 있기=관통.
// 1·2·3 무기, Tab 강화, Esc 멈춤, M 소리.

import { Renderer } from './render.js?v=20261203v4';
import { AudioEngine } from './audio.js?v=20261203v4';
import { MonolithBreaker } from './game.js?v=20261203v4';
import { UI } from './ui.js?v=20261203v4';
import { clamp, tierForRound, STARS, BASE, WEAPONS } from './config.js?v=20261203v4';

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
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
});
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
  // 창 밖으로 나가도 획이 끊기지 않게 포인터를 붙잡는다
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  game.stroke = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, len: 0 };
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
    if (d > 3) {
      // 선분을 잘게 나눠야 빠른 획도 몸통을 '관통'으로 판정한다
      const steps = Math.max(1, Math.ceil(d / 9));
      for (let i = 1; i <= steps; i++) {
        const t0 = (i - 1) / steps, t1 = i / steps;
        game.slash(
          lastPt.x + (p.x - lastPt.x) * t0, lastPt.y + (p.y - lastPt.y) * t0,
          lastPt.x + (p.x - lastPt.x) * t1, lastPt.y + (p.y - lastPt.y) * t1,
        );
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
canvas.addEventListener('pointerleave', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// 휠로도 무기를 바꿀 수 있다 (1·2·3을 외우지 않아도 되게)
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
// 다른 창으로 넘어가면 자동으로 멈춘다 — 돌아왔을 때 판이 끝나 있으면 안 된다
window.addEventListener('blur', () => {
  if (game.mode === 'run' && !ui.labOpen && !game.paused) ui.openPause();
});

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
    if (g.mode === 'title') { audio.ui(); ui.startRun(); return; }
    if (g.mode === 'results') { audio.ui(); ui.startRun(); return; }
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
// 타이틀 배경 — 게임의 얼굴인 '비석'을 키 아트로 세워 둔다 (첫 화면이 빈 방이 되지 않게)
if (game.mode === 'title') game.spawnTarget(51);

// 검증용 파라미터 (제품 기능 아님): ?round=12&gold=900&cores=40&cards=…&lab=relics&hp=0.5
const params = new URLSearchParams(location.search);
const jump = Number(params.get('round'));
const jumpGold = Number(params.get('gold'));
const jumpCores = Number(params.get('coins') || params.get('cores'));
const jumpStars = Number(params.get('stars'));
const jumpRebirth = Number(params.get('rebirths'));
if (Number.isFinite(jumpCores) && jumpCores > 0) { game.save.cores = jumpCores; ui.renderTitleMeta(); }
if (Number.isFinite(jumpRebirth) && jumpRebirth > 0) { game.save.rebirths = jumpRebirth; game.resetStats(); }
if (jump >= 1) {
  const r = clamp(Math.floor(jump), 1, 999);
  ui.startRun();
  game.round = r;
  if (Number.isFinite(jumpGold) && jumpGold > 0) game.gold = jumpGold;
  if (Number.isFinite(jumpStars) && jumpStars > 0) {
    // 검증용 — 별자리를 균등하게 켜 둔 상태
    for (let i = 0; i < jumpStars; i++) {
      const node = STARS[i % STARS.length];
      game.stars[node.id] = Math.min(node.max, (game.stars[node.id] || 0) + 1);
      if ((i + 1) % STARS.length === 0) break;
    }
    game.resetStats();
  }
  game.timeMax = game.stats ? Math.min(BASE.runTimeCap, BASE.runTime + BASE.timeNode * (game.stars.time || 0) + 0.5 * Math.min(20, game.save.rebirths || 0)) : BASE.runTime;
  game.timeLeft = game.timeMax;
  game.spawnTarget(r);
  game.timeLeft = game.timeMax;
  ui.showBanner(`${r}라운드`, tierForRound(r).kr, 1200);
}
if (params.get('dev') === '1') {
  // 검증용 세션 — 저장하지 않는다
  game.devSession = true;
  game.save.cores = Math.max(game.save.cores, 120);
  game.save.best.round = 45;
  game.save.chips = ['blade-hammer', 'hammer-drill', 'blade-drill', 'hammer-orbital'];
  game.save.links = ['blade-hammer', 'hammer-drill'];
  game.save.relics = ['heart', 'smith', 'eye', 'hourglass', 'shard', 'coil'];
  game.save.equipped = ['heart', 'smith', 'eye'];
  game.save.rebirths = 6;
  game.save.seenContracts = { hurry: true, titan: true };
  game.save.contracts = ['hurry'];
  game.resetStats();
  ui.renderTitleMeta();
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
  ui.tab = ['stars', 'relics', 'grid', 'rebirth', 'contracts'].includes(labTab) ? labTab : 'stars';
  ui.renderLab();
}

requestAnimationFrame(loop);

window.addEventListener('beforeunload', () => game.saveGame());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.saveGame(); });
setInterval(() => { if (game.mode === 'run' || game.mode === 'break') game.saveGame(); }, 15000);
