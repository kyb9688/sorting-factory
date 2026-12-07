// MONOLITH BREAKER — 부트 · 무클릭 참격 + 좌클릭 직접 문양 스킬 · 자동 일시정지 (v7)
//
// · 기본 조작: 마우스 이동(무클릭 스와이프) = 참격(중심 일섬 / 외곽 스침)
// · ADD-1: 스킬 버튼 클릭 없이 전투 중 마우스 좌클릭 드래그로 문양(☆/⚡/✕/○)을 그리면 즉시 발동!
//   (단순 직선 좌클릭 드래그는 일반 참격으로 자연스럽게 폴백)
// · P1-9: 탭 전환/창 비활성 시 자동 일시정지로 타이머 왜곡 차단

import { Renderer } from './render.js?v=20261207v40';
import { AudioEngine } from './audio.js?v=20261207v40';
import { MonolithBreaker } from './game.js?v=20261207v40';
import { UI, isDevAllowed } from './ui.js?v=20261207v40';
import { clamp, RUNE_SKILLS, RUNE_SKILL_BY_ID } from './config.js?v=20261207v40';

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

// ────────────────────────────────────────────── P1-9: 탭 전환 / 창 비활성 시 자동 일시정지
function autoPauseOnBlur() {
  if ((game.mode === 'run' || game.mode === 'break') && !game.paused && !ui.labOpen) {
    ui.openPause();
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPauseOnBlur(); });
window.addEventListener('blur', autoPauseOnBlur);

// ────────────────────────────────────────────── 입력 (무클릭 참격 + 좌클릭 드래그 직접 문양 스킬)
function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

let dragging = false;
let lastPt = null;
let lastMoveAt = 0;

function canPlayInput() {
  return game.mode === 'run' && !game.paused && !ui.labOpen && !ui.isCodexOpen() && !ui.isSettingsOpen();
}

// #22 핵심: 보스 연속 처치 / break / 오버킬 연쇄 / 히트스톱 전환 중에도 드로잉 수집 절대 끊기지 않음!
function canAcceptDrawingInput() {
  return (game.mode === 'run' || game.mode === 'break')
    && !game.paused && !ui.labOpen && !ui.isCodexOpen() && !ui.isSettingsOpen();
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
    if (game.armedSkill || game.bufferedPattern) {
      game.cancelArmedSkill();
      ui.toast('패턴 가이드 닫기', 800);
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
  if (!canAcceptDrawingInput()) return;

  // #22: 전투 중('run' 또는 'break' 전환 중) 좌클릭 드래그로 즉시 패턴 그리기 시작
  game.stroke = null;
  game.beginGesture(p.x, p.y);
});

canvas.addEventListener('pointermove', (e) => {
  const p = pos(e);
  game.setPointer(p.x, p.y);
  const now = performance.now();

  // #22: 좌클릭 드래그 중에는 섹터 전환/오버킬 연쇄/히트스톱 중에도 끊김 없이 점 수집!
  if (dragging && canAcceptDrawingInput()) {
    if (!game.gestureActive) game.beginGesture(p.x, p.y);
    else game.moveGesture(p.x, p.y);
    lastPt = p;
    lastMoveAt = now;
    return;
  }

  if (!canPlayInput() || e.target !== canvas) {
    lastPt = p;
    lastMoveAt = now;
    return;
  }

  // 비클릭 마우스 이동: 무클릭 참격 스와이프 (항상 활성 · #17)
  const hoverOn = true;
  if (!lastPt) { lastPt = p; lastMoveAt = now; return; }
  const dtSec = Math.max(0.004, (now - lastMoveAt) / 1000);
  const dist = Math.hypot(p.x - lastPt.x, p.y - lastPt.y);
  const speed = dist / dtSec;

  if (hoverOn && !game.armedSkill && dist >= 4 && speed >= 75) {
    game.addTrailPoint(p.x, p.y);
    if (!game.stroke) game.stroke = { x1: lastPt.x, y1: lastPt.y, x2: lastPt.x, y2: lastPt.y, len: 0 };
    feedSlashSteps(lastPt.x, lastPt.y, p.x, p.y);
  } else if (hoverOn && !game.armedSkill && dist < 2 && game.stroke && game.stroke.len >= 36) {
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
    if (r.ok) {
      if (r.buffered) {
        const sk = RUNE_SKILL_BY_ID[r.skillId];
        audio.ui();
        ui.toast(`${sk ? sk.kr : '패턴'} 예약 완료 — 다음 대상 출현 즉시 발동`, 950);
      }
      ui.syncHud();
      return;
    }
    if (r.reason === 'cooldown' && r.skillId) {
      const sk = RUNE_SKILL_BY_ID[r.skillId];
      const rem = (game.skillCd[r.skillId] || 0).toFixed(1);
      audio.error();
      ui.toast(`${sk ? sk.kr : '패턴'} 쿨타임 ${rem}초 — 일섬 적중 시 쿨 단축`, 1200);
      ui.syncHud();
      return;
    }
    if (r.reason === 'no_stack_or_cd' && r.skillId) {
      const sk = RUNE_SKILL_BY_ID[r.skillId];
      audio.error();
      ui.toast(`${sk ? sk.kr : '패턴 알고리즘'} — 참격 스택 ${game.skillStackCost(r.skillId)}회 필요`, 1200);
      ui.syncHud();
      return;
    }
    if (r.reason === 'locked' && r.skillId) {
      const sk = RUNE_SKILL_BY_ID[r.skillId];
      audio.error();
      ui.toast(`${sk ? sk.kr : '패턴'} — ${sk && sk.needTrial ? '섹터 ' + sk.needTrial.replace('trial', '') + ' 격벽 시련' : ''} 격파 시 해금`, 1300);
      ui.syncHud();
      return;
    }
    // 단순 직선 좌클릭 드래그는 일반 참격으로 자연스럽게 폴백!
    const pts = r.pts || [];
    if (!r.wasArmed && pts.length >= 2 && game.mode === 'run') {
      const p0 = pts[0], p1 = pts[pts.length - 1];
      game.stroke = { x1: p0.x, y1: p0.y, x2: p0.x, y2: p0.y, len: 0 };
      feedSlashSteps(p0.x, p0.y, p1.x, p1.y);
      game.endStroke();
    } else if (r.wasArmed) {
      ui.toast('패턴이 너무 작거나 일치하지 않습니다 — 크게 한 붓으로 다시 그려주세요', 1200);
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
// #15: 라이브 타이틀에서 오버레이 위 마우스 움직임도 모노리스 시차 반응에 반영
window.addEventListener('pointermove', (e) => {
  if (game.mode === 'title') {
    const p = pos(e);
    game.setPointer(p.x, p.y);
  }
}, { passive: true });

// ────────────────────────────────────────────── 키보드 단축키
window.addEventListener('keydown', (e) => {
  // 텍스트 입력창(Base64 세이브 입력) 포커스 시 단축키 간섭 금지
  if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  if (e.repeat) return;
  audio.resume();
  const k = e.key;

  // 커스텀 확인 모달(데이터 영구 초기화) 우선 처리 — Enter=확인 / Esc=취소
  if (ui.isResetConfirmOpen && ui.isResetConfirmOpen()) {
    if (k === 'Escape') { e.preventDefault(); ui.closeResetConfirm(); return; }
    if (k === 'Enter' || k === ' ') { e.preventDefault(); ui.confirmResetStep(); return; }
    e.preventDefault();
    return;
  }

  // 오파츠 추출 오버레이가 열려 있으면 Esc로 연구소를 닫지 않는다 (선택 필수)
  if (ui.isDraftOpen && ui.isDraftOpen()) {
    e.preventDefault();
    return;
  }

  // 해체 연구소 세그먼트 탭 단축키 (1~5 · Q/E) — 입력창 포커스 시 위에서 차단
  if (ui.labOpen) {
    if (k >= '1' && k <= '5') { if (ui.selectTabByIndex(Number(k) - 1)) { e.preventDefault(); return; } }
    if (k === 'q' || k === 'Q') { e.preventDefault(); ui.cycleTab(-1); return; }
    if (k === 'e' || k === 'E') { e.preventDefault(); ui.cycleTab(1); return; }
    // 회로 노드 선택 상태에서 Enter/Space = 연구 및 강화 (구매는 이 보조 단축키·버튼으로만)
    if ((k === 'Enter' || k === ' ') && ui.tab === 'stars') {
      e.preventDefault();
      ui.buySelectedNode();
      return;
    }
  }
  if (k === 'F9' || (e.ctrlKey && e.shiftKey && (k === 'D' || k === 'd'))) {
    if (!isDevAllowed()) return;
    e.preventDefault();
    ui.toggleDevPanel();
    return;
  }
  if (k === 'Tab') {
    e.preventDefault();
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) ui.closeLab();
    else ui.openLab(game.mode === 'run' || game.mode === 'break' ? 'run' : game.mode);
    return;
  }
  if (k === 'Escape') {
    if (game.armedSkill) { game.cancelArmedSkill(); ui.syncHud(); return; }
    if (ui.isSettingsOpen()) { ui.closePause(); return; }
    if (ui.isCodexOpen()) { ui.closeCodex(); return; }
    if (ui.labOpen) { ui.closeLab(); return; }
    if (game.mode === 'results') { ui.goTitle(); return; }
    if (game.mode === 'run' || game.mode === 'break') ui.togglePause();
    return;
  }
  if (k === 'Enter' || k === ' ') {
    if (game.mode === 'title' && !ui.labOpen && !ui.isCodexOpen() && !ui.isSettingsOpen()) { e.preventDefault(); ui.startRun(); return; }
    if (game.mode === 'results' && !ui.labOpen && !ui.isSettingsOpen()) { e.preventDefault(); ui.retryFromResults(); return; }
  }
  if (game.isCombatActive() && !game.paused && !ui.labOpen && !ui.isSettingsOpen()) {
    const idx = ['1', '2', '3', '4'].indexOf(k);
    if (idx >= 0 && RUNE_SKILLS[idx]) {
      const sk = RUNE_SKILLS[idx];
      const r = game.armSkill(sk.id);
      if (r.ok) {
        audio.ui();
        if (r.armed) ui.toast(`${sk.kr} 가이드 표시 — 좌클릭으로 ${sk.shapeKr}`, 1300);
      } else {
        audio.error();
        const msg = (game.skillCd[sk.id] || 0) > 0
          ? `${sk.kr} 쿨타임 ${(game.skillCd[sk.id] || 0).toFixed(1)}초`
          : `참격 스택 ${game.skillStackCost(sk.id)}회 필요 (또는 잠김)`;
        ui.toast(msg, 1200);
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

// ────────────────────────────────────────────── 메인 루프 (dt 클램핑 + DEV 배속 서브스텝 + 주기적 자동 저장)
let lastTs = performance.now();
let autoSaveT = 0;
function loop(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;

  if (!dragging && game.stroke && performance.now() - lastMoveAt > 180) {
    game.endStroke();
  }

  const steps = Math.max(1, Math.min(5, game.devSpeed || 1));
  for (let s = 0; s < steps; s++) {
    game.update(dt);
    const events = game.drainEvents();
    if (events.length) {
      audio.handle(events);
      renderer.burst(events, game);
      ui.onEvents(events);
    }
  }

  autoSaveT += dt;
  if (autoSaveT >= 15) {
    autoSaveT = 0;
    game.saveGame();
  }

  renderer.draw(game, dt);
  ui.tick(dt);
  requestAnimationFrame(loop);
}

measure();
const initSet = game.getSettings();
audio.setVolumes(initSet.sfxVol, initSet.bgmVol);
audio.setMuted(!!game.save.muted);
ui.syncToggles();
ui.renderTitleMeta();
requestAnimationFrame(loop);
