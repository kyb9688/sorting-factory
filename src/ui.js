// MONOLITH BREAKER — 브루탈리즘 SF 연구소 × 중공업 계측기 UI (v8.4)
// · 3단계 개편: 방사형 2단 인스펙터 · 상단 재화 캡슐 바 · 패턴 시연/연습 패드 + 특화 3종
// · 오파츠 초과 피해 전이 용어 통일 · 환생 SF 계측기 콘솔 · 히어로 결산 · 슬림 설정 · DEV 배포 숨김

import {
  BASE, BALANCE, CHAPTERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound,
  CIRCUIT_AXES, STARS, STAR_BY_ID, starUnlocked, starReqText,
  PATTERN_SPECS,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicNextThreshold,
  relicDrawCost, relicSlotExpandCost, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked,
  nextRpSectorInfo, effectiveStackMul, TABS, tabState, tierForRound, bossModelSpec, MILESTONES, fmt, ASSETS, CACHE,
} from './config.js?v=20261207v45';
import { svgIcon, patternEmblemSvg, relicArtHtml, nodeArtHtml, blueprintPlateHtml, ART_V } from './icons.js?v=20261207v45';
import { recognizeGesture } from './recognizer.js?v=20261207v45';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

const padSec = (n) => String(Math.max(0, n | 0)).padStart(2, '0');
const TAU = Math.PI * 2;

// ═══════════════════════════════════════════════════════════════════════════
// 해체 기술 연구 개방 — 시안 1:1 디스플레이 레이어 (게임 데이터/로직 미변경)
//   · STAR_UI : 트리 라벨 단축명 + 영문 부제 (표시 전용)
//   · TREE_LAYOUT : 좌표(px) 기반 수작업 배치 — 1240×640 캔버스 안에서 겹침 없이 정리
// ═══════════════════════════════════════════════════════════════════════════
const STAR_UI = {
  power:              { short: '중앙 절단 코어', en: 'Central Cutting Core' },
  n_power1:           { short: '고출력 칼날',    en: 'High-Output Blade' },
  n_haste:            { short: '연속 참격',      en: 'Consecutive Slash Combo' },
  n_iai:              { short: '중심 일섬',      en: 'Center Iai Calibration' },
  n_iai_width:        { short: '판정 확장',      en: 'Iai Coverage Expansion' },
  n_multicut:         { short: '다중 절단',      en: 'Multi-Phase Cut' },
  n_power2:           { short: '초월 출력',      en: 'Transcendent Output' },
  e_weak_unlock:      { short: '약점 탐지',      en: 'Weakpoint Detection' },
  e_crit_chance:      { short: '급소 조준',      en: 'Precision Aiming' },
  e_weak_mult:        { short: '약점 증폭',      en: 'Weakpoint Amplifier' },
  e_crit_mult:        { short: '치명 증폭',      en: 'Critical Amplifier Core' },
  e_crit_burst:       { short: '치명 파동',      en: 'Critical Chain Wave' },
  e_weak_chain:       { short: '약점 공명',      en: 'Weakpoint Resonance' },
  w_overkill_ratio:   { short: '초과 피해 전이', en: 'Overkill Transfer' },
  w_synergy:          { short: '스킬 시너지',    en: 'Skill Charge Synergy' },
  w_overkill_decay:   { short: '연쇄 감쇠',      en: 'Chain Decay Damping' },
  w_rune_amp:         { short: '패턴 공명',      en: 'Pattern Output Resonance' },
  w_stack_amp:        { short: '리듬 가속',      en: 'Rhythm Resonance Drive' },
  w_auto_cutter:      { short: '궤도 드론',      en: 'Orbital Cutting Drone' },
  s_greed:            { short: '자금 회수',      en: 'Credit Recovery' },
  s_time:             { short: '시간 연장',      en: 'Containment Time Extension' },
  s_first_strike:     { short: '선제 일격',      en: 'First-Strike Calibration' },
  s_kill_time:        { short: '시간 환원',      en: 'Destruction Time Refund' },
  s_boss_bounty:      { short: '현상금 회수',    en: 'Barrier Bounty Recovery' },
};

const TREE_CANVAS_W = 1120;
const TREE_CANVAS_H = 690;
// 시안의 격자 뼈대: 8열 × 5행 (열 간격 138px · 행 간격 134px) — 캔버스 중앙(560) 기준 대칭
const TREE_COL = (c) => 560 + 138 * (c - 4);
const TREE_ROW = (r) => 60 + 134 * r;
const TREE_LAYOUT = {
  // 중심 (4열 · 2행)
  power:            [TREE_COL(4), TREE_ROW(2)],
  // 북 · 절단/정밀
  n_power1:         [TREE_COL(4), TREE_ROW(1)],
  n_haste:          [TREE_COL(3), TREE_ROW(1)],
  n_iai:            [TREE_COL(5), TREE_ROW(1)],
  n_multicut:       [TREE_COL(2), TREE_ROW(0)],
  n_power2:         [TREE_COL(4), TREE_ROW(0)],
  n_iai_width:      [TREE_COL(6), TREE_ROW(0)],
  // 동 · 치명/약점 (특수 모듈은 우측 오렌지 존)
  e_weak_unlock:    [TREE_COL(5), TREE_ROW(2)],
  e_crit_chance:    [TREE_COL(6), TREE_ROW(1)],
  e_crit_mult:      [TREE_COL(7), TREE_ROW(1)],
  e_crit_burst:     [TREE_COL(7), TREE_ROW(2)],
  e_weak_mult:      [TREE_COL(6), TREE_ROW(3)],
  e_weak_chain:     [TREE_COL(7), TREE_ROW(3)],
  // 서 · 패턴/오버킬
  w_overkill_ratio: [TREE_COL(3), TREE_ROW(2)],
  w_synergy:        [TREE_COL(2), TREE_ROW(1)],
  w_overkill_decay: [TREE_COL(2), TREE_ROW(3)],
  w_rune_amp:       [TREE_COL(1), TREE_ROW(1)],
  w_stack_amp:      [TREE_COL(1), TREE_ROW(2)],
  w_auto_cutter:    [TREE_COL(1), TREE_ROW(3)],
  // 남 · 자금/시간
  s_greed:          [TREE_COL(4), TREE_ROW(3)],
  s_time:           [TREE_COL(3), TREE_ROW(3)],
  s_first_strike:   [TREE_COL(5), TREE_ROW(3)],
  s_kill_time:      [TREE_COL(2), TREE_ROW(4)],
  s_boss_bounty:    [TREE_COL(6), TREE_ROW(4)],
};

const LAB_HEAD = {
  stars:   { title: '해체 기술 연구 개방', sub: '(Dismantling Tech Circuit Tree)' },
  skills:  { title: '패턴 해체 알고리즘', sub: '(Pattern Dismantling Algorithm)' },
  relics:  { title: '오파츠 장비 격납고', sub: '(Artifact Equipment Vault)' },
  rebirth: { title: '프로토콜 초기화', sub: '(Protocol Initialization)' },
  trials:  { title: '격벽 승급 시련', sub: '(Barrier Ascension Trial)' },
};

/** 직각(엘보) 커넥터 경로 — 시안의 회로 배선 배치를 그대로 따른다 */
function elbowPath(x1, y1, x2, y2, r = 10) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 2) return `M${x1} ${y1} V${y2}`;
  if (Math.abs(dy) < 2) return `M${x1} ${y1} H${x2}`;
  // 시안처럼 사선으로 이어지는 이웃은 곧은 대각선으로 (격자 + 사선 배선)
  const slope = Math.abs(dy) / Math.max(1, Math.abs(dx));
  if (slope > 0.55 && slope < 1.45) return `M${x1} ${y1} L${x2} ${y2}`;
  const mx = x1 + dx * 0.5;
  const sx = Math.sign(dx) || 1;
  const sy = Math.sign(dy) || 1;
  const rr = Math.min(r, Math.abs(dx) * 0.45, Math.abs(dy) * 0.45);
  return `M${x1} ${y1} H${mx - sx * rr} Q${mx} ${y1} ${mx} ${y1 + sy * rr} V${y2 - sy * rr} Q${mx} ${y2} ${mx + sx * rr} ${y2} H${x2}`;
}

/** 효과 문자열에서 대표 수치 토큰 추출 (현재 사양 → NEXT 큰 숫자) */
function statToken(text) {
  const s = String(text == null ? '' : text).replace(/^Lv\.\d+\s*·\s*/, '');
  const m = s.match(/[×+\-]?\s?\d+(?:[.,]\d+)?\s*(?:%|초|배|개|회|기)?/);
  if (!m) return '—';
  return m[0].replace(/\s+/g, '');
}

export function isDevAllowed() {
  try {
    const h = window.location.hostname || '';
    const q = new URLSearchParams(window.location.search || '');
    return h === 'localhost' || h === '127.0.0.1' || q.get('dev') === '1';
  } catch (e) {
    return false;
  }
}

// 패턴 연습 패드용 1획 시연 궤적 생성 (정규화 좌표 [-1, 1])
function buildPatternDemoPoints(skillId) {
  const pts = [];
  let verts;
  if (skillId === 'vcut' || skillId === 'circle') {
    verts = [
      { x: -0.74, y: -0.68 },
      { x: 0, y: 0.72 },
      { x: 0.74, y: -0.68 },
    ];
  } else if (skillId === 'zslash' || skillId === 'triangle') {
    verts = [
      { x: -0.72, y: -0.66 },
      { x: 0.72, y: -0.66 },
      { x: -0.72, y: 0.66 },
      { x: 0.72, y: 0.66 },
    ];
  } else if (skillId === 'tristrike' || skillId === 'hourglass') {
    verts = [
      { x: 0, y: -0.76 },
      { x: 0.76, y: 0.62 },
      { x: -0.76, y: 0.62 },
      { x: 0, y: -0.76 },
    ];
  } else {
    verts = [
      { x: -0.68, y: -0.72 },
      { x: 0.68, y: -0.72 },
      { x: -0.68, y: 0.72 },
      { x: 0.68, y: 0.72 },
      { x: -0.68, y: -0.72 },
    ];
  }
  const perSeg = 18;
  for (let i = 0; i < verts.length - 1; i++) {
    const a = verts[i], b = verts[i + 1];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  pts.push(verts[verts.length - 1]);
  return pts;
}

const PATTERN_DEMO_PTS = {
  vcut: buildPatternDemoPoints('vcut'),
  zslash: buildPatternDemoPoints('zslash'),
  tristrike: buildPatternDemoPoints('tristrike'),
  timecross: buildPatternDemoPoints('timecross'),
};

// ── 오파츠 효과 계열 4대 색상 그룹 (격납고 와이어프레임·테두리·추출 발광 자동 매핑)
const RELIC_GROUP_META = {
  fire: { kr: '화력', en: 'FIREPOWER', color: '#FF4D2E' },
  tact: { kr: '전술', en: 'TACTICAL', color: '#00E5FF' },
  econ: { kr: '재화', en: 'ECONOMY', color: '#FFB800' },
  spec: { kr: '특수', en: 'SPECIAL', color: '#A855F7' },
};
const RELIC_GROUP = {
  abyss_eye: 'fire', void_crown: 'fire', cracked_scabbard: 'fire', prism_capacitor: 'fire',
  hourglass: 'tact', zero_point_lens: 'tact', chrono_resonator: 'tact', obsidian_heart: 'tact',
  golden_gear: 'econ', chain_mint: 'econ',
  aegis_breaker: 'spec', overdrive_coil: 'spec',
};
const relicGroupOf = (r) => RELIC_GROUP[(r && r.id) || ''] || 'tact';
const relicGroupMeta = (r) => RELIC_GROUP_META[relicGroupOf(r)] || RELIC_GROUP_META.tact;

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.labOpen = false;
    this.labFrom = 'title';
    this.tab = 'stars';
    this.selectedNodeId = 'power';
    this.selectedPatternId = 'circle';
    this.bannerT = 0;
    this.trialToastT = 0;
    this.toastT = 0;
    this.bigToastT = 0;
    this.lastMode = '';
    this.skillCards = {};
    this._hudCache = {};
    this._walPrev = { gold: null, cores: null, rp: null };
    this._resetArmedUntil = 0;
    this._resetTimer = null;
    this.treeView = { x: 0, y: 0, scale: 1 };
    this.treeFit = 1;
    this._treeDrag = null;

    // 패턴 연습 패드 상태 (#7)
    this._padDemoT = 0;
    this._padDrawing = false;
    this._padPts = [];
    this._padFlash = { type: '', t: 0 };
    this._padStats = { tries: 0, wins: 0, last: 0, best: 0, sum: 0 };

    // 유물 격납고 상태 (선택 유물 / 선택 장착 포트)
    this.selectedRelicId = null;
    this.selectedBayIdx = null;

    this.dom = {
      app: $('app'),
      hud: $('hud'), roundLabel: $('roundLabel'), tierTag: $('tierTag'), nextWall: $('nextWall'),
      bossHpFill: $('bossHpFill'), bossShieldFill: $('bossShieldFill'), bossHpTrail: $('bossHpTrail'),
      bossHpText: $('bossHpText'), timeText: $('timeText'), timeBar: $('timeBar'), timeBarHead: $('timeBarHead'),
      bossSliceFx: $('bossSliceFx'), timeFreezeFx: $('timeFreezeFx'),
      chapterFxBadge: $('chapterFxBadge'), bossGimmickBadge: $('bossGimmickBadge'),
      goldText: $('goldText'), coreText: $('coreText'), prestigeText: $('prestigeText'),
      hudGainGold: $('hudGainGold'), hudGainCore: $('hudGainCore'),
      hudGainGoldRow: $('hudGainGoldRow'), hudGainCoreRow: $('hudGainCoreRow'),
      stackCard: $('stackCard'), stackNum: $('stackNum'), stackKey: $('stackKey'), stackHint: $('stackHint'), synergyText: $('synergyText'), slashCdText: $('slashCdText'),
      skillArcs: $('skillDialArcs'),
      skillBarL: $('skillBarL'), skillBarR: $('skillBarR'),
      title: $('title'), titleWallet: $('titleWallet'), titleRecord: $('titleRecord'),
      titleGold: $('titleGold'), titleCores: $('titleCores'), titleRp: $('titleRp'),
      results: $('results'), resHeaderK: $('resHeaderK'), resTrialBadge: $('resTrialBadge'),
      resRoundLabel: $('resRoundLabel'), resRound: $('resRound'), resBestRound: $('resBestRound'),
      resNewBest: $('resNewBest'),
      resDamage: $('resDamage'), resKills: $('resKills'), resGold: $('resGold'), resCores: $('resCores'),
      resOverkill: $('resOverkill'), resRunes: $('resRunes'), resCrits: $('resCrits'), resWeaks: $('resWeaks'),
      resTrialCta: $('resTrialCta'), resTrialCtaText: $('resTrialCtaText'), btnResTrialGo: $('btnResTrialGo'),
      btnLab: $('btnLab'), resLabBadge: $('resLabBadge'),
      btnRetryText: $('btnRetryText'),
      lab: $('lab'), labBody: $('labBody'),
      walGold: $('walGold'), walCore: $('walCore'), walRp: $('walRp'),
      labGold: $('labGold'), labCores: $('labCores'), labPrestige: $('labPrestige'),
      labTabs: $('labTabs'), labHint: $('labHint'),
      pause: $('pause'), pauseTitle: $('pauseTitle'), btnResumeText: $('btnResumeText'), btnQuit: $('btnQuit'),
      codex: $('codex'), codexBody: $('codexBody'), codexSum: $('codexSum'),
      rebirthFx: $('rebirthFx'), rfxMain: $('rfxMain'), rfxSub: $('rfxSub'),
      banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'),
      trialToast: $('trialToast'), toast: $('toast'), tip: $('tip'),
      bigToast: $('bigToast'), bigToastMain: $('bigToastMain'), bigToastSub: $('bigToastSub'),
      btnShake: $('btnShake'), btnReduce: $('btnReduce'),
      btnDmgNums: $('btnDmgNums'), btnSound: $('btnSound'),
      rngSfx: $('rngSfx'), valSfx: $('valSfx'), rngBgm: $('rngBgm'), valBgm: $('valBgm'),
      saveB64Box: $('saveB64Box'), btnSaveExport: $('btnSaveExport'), btnSaveImport: $('btnSaveImport'),
      btnHardReset: $('btnHardReset'), btnToggleDev: $('btnToggleDev'),
      resetConfirm: $('resetConfirm'), rcStepNo: $('rcStepNo'), rcStepTxt: $('rcStepTxt'), rcDesc: $('rcDesc'), rcList: $('rcList'),
      btnResetCancel: $('btnResetCancel'), btnResetConfirm: $('btnResetConfirm'), btnResetConfirmText: $('btnResetConfirmText'),
      devPanel: $('devPanel'), devStatLine: $('devStatLine'), btnDevClose: $('btnDevClose'),
    };

    // #17: DEV 패널 버튼은 localhost 또는 ?dev=1 환경에서만 표시
    if (this.dom.btnToggleDev) {
      this.dom.btnToggleDev.classList.toggle('hidden', !isDevAllowed());
    }

    this.buildSkillBar();
    this.buildTabs();
    this.preloadRelicArt();
    this.bind();
  }

  /** 오파츠 12종 풀컬러 아트 프리로드 — 추출 오버레이에서 검은 빈칸 깜빡임 0 */
  preloadRelicArt() {
    if (typeof Image === 'undefined') return;
    for (const r of RELICS) {
      const src = r.cut || r.icon;
      if (!src) continue;
      const im = new Image();
      im.src = `${src}?v=${CACHE}`;
      im.decoding = 'async';
    }
  }

  bind() {
    $('btnStart').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.startRun(); });
    $('btnRetry').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.retryFromResults(); });
    $('btnResTitle').addEventListener('click', () => { this.audio.ui(); this.goTitle(); });
    $('btnResTrialGo').addEventListener('click', () => {
      const id = this.dom.btnResTrialGo.dataset.trial;
      if (id) this.launchTrial(id);
    });
    $('btnLabTitle').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('title'); });
    $('btnLab').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('results'); });
    $('btnLabClose').addEventListener('click', () => { this.audio.ui(); this.closeLab(); });
    $('btnResume').addEventListener('click', () => { this.audio.ui(); this.closePause(); });
    $('btnQuit').addEventListener('click', () => { this.audio.ui(); this.closePause(); this.game.abandon(); });
    $('btnCodex').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openCodex(); });
    $('btnCodexClose').addEventListener('click', () => { this.audio.ui(); this.closeCodex(); });
    $('btnSettingsTitle').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openPause(); });
    $('btnHudLab').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('run'); });
    $('btnHudPause').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.togglePause(); });

    // 슬림 설정 토글 & 볼륨 슬라이더 (#17)
    this.dom.btnShake.addEventListener('click', () => {
      const cur = this.game.getSettings().shake;
      this.game.setSetting('shake', !cur);
      this.syncToggles(); this.audio.ui();
    });
    this.dom.btnReduce.addEventListener('click', () => {
      const cur = this.game.getSettings().lowFx;
      this.game.setSetting('lowFx', !cur);
      this.syncToggles(); this.audio.ui();
    });
    this.dom.btnDmgNums.addEventListener('click', () => {
      const cur = this.game.getSettings().showDmgNums;
      this.game.setSetting('showDmgNums', !cur);
      this.syncToggles(); this.audio.ui();
    });
    this.dom.btnSound.addEventListener('click', () => {
      this.game.setMuted(!this.game.save.muted);
      this.audio.setMuted(this.game.save.muted);
      this.syncToggles();
    });
    this.dom.rngSfx.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.game.setSetting('sfxVol', v);
      this.audio.setVolumes(v, null);
      this.dom.valSfx.textContent = `${v}%`;
    });
    this.dom.rngBgm.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.game.setSetting('bgmVol', v);
      this.audio.setVolumes(null, v);
      this.dom.valBgm.textContent = `${v}%`;
    });

    // 세이브 Base64 Export / Import / 커스텀 2단계 확인 Hard Reset
    this.dom.btnSaveExport.addEventListener('click', () => {
      const code = this.game.exportSaveString();
      this.dom.saveB64Box.value = code;
      this.dom.saveB64Box.select();
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(() => {}); } catch (e) { /* noop */ }
      this.audio.ui();
      this.toast('Base64 세이브 코드 생성 및 복사 완료', 1800);
    });
    this.dom.btnSaveImport.addEventListener('click', () => {
      const raw = (this.dom.saveB64Box.value || '').trim();
      const res = this.game.importSaveString(raw);
      if (res.ok) {
        const st = this.game.getSettings();
        this.audio.setVolumes(st.sfxVol, st.bgmVol);
        this.audio.setMuted(!!this.game.save.muted);
        this.audio.buy();
        this.closePause();
        this.goTitle();
        this.syncToggles();
        this.toast('세이브 데이터 불러오기 완료', 1800);
      } else {
        this.audio.error();
        this.toast('유효하지 않은 Base64 세이브 코드입니다', 1800);
      }
    });
    this.dom.btnHardReset.addEventListener('click', () => {
      this.openResetConfirm();
    });
    this.dom.btnResetCancel.addEventListener('click', () => this.closeResetConfirm());
    this.dom.btnResetConfirm.addEventListener('click', () => this.confirmResetStep());
    this.dom.resetConfirm.addEventListener('click', (e) => {
      if (e.target === this.dom.resetConfirm) this.closeResetConfirm();
    });
    this.dom.btnToggleDev.addEventListener('click', () => {
      if (!isDevAllowed()) return;
      this.audio.ui();
      this.toggleDevPanel();
    });

    // DEV_MODE 디버그 패널
    this.dom.btnDevClose.addEventListener('click', () => this.toggleDevPanel(false));
    this.dom.devPanel.addEventListener('click', (e) => {
      if (!isDevAllowed()) return;
      const btn = e.target.closest('button[data-dev]');
      if (!btn) return;
      const act = btn.dataset.dev;
      this.audio.ui();
      if (act === 'gold10k') this.game.devGrant({ gold: 10000 });
      else if (act === 'core100') this.game.devGrant({ cores: 100 });
      else if (act === 'rp200') this.game.devGrant({ prestige: 200 });
      else if (act === 'sec+1') this.jumpDevSector(this.game.round + 1);
      else if (act === 'sec+5') this.jumpDevSector(this.game.round + 5);
      else if (act === 'sec10') this.jumpDevSector(10);
      else if (act === 'sec20') this.jumpDevSector(20);
      else if (act === 'sec30') this.jumpDevSector(30);
      else if (act === 'sec40') this.jumpDevSector(40);
      else if (act === 'spd1') this.game.setDevSpeed(1);
      else if (act === 'spd2') this.game.setDevSpeed(2);
      else if (act === 'spd5') this.game.setDevSpeed(5);
      else if (act === 'forceReset') {
        const res = this.game.devForceReset();
        if (res) { this.playRebirthEffect(res); this.goTitle(); }
      } else if (act === 'hardReset') {
        this.game.hardReset();
        this.goTitle();
        this.toast('DEV: 세이브 리셋 완료', 1400);
      } else if (act === 'testUiBreach') {
        this.triggerBossSlice(220);
        this._testFreezeT = 1.2;
        this.triggerCctvGlitch(60);
        this.toast('DEV: 초자연 UI 붕괴 연출 테스트', 1200);
      }
      if (this.labOpen) this.renderLab();
      this.renderTitleMeta();
      this.syncHud();
      this.updateDevPanel();
    });

    this.dom.labTabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      this.selectTab(b.dataset.tab);
    });

    // 오파츠 추출 오버레이는 labBody 바깥(#lab 직속)이므로 별도 위임 리스너
    this.dom.lab.addEventListener('click', (e) => {
      if (this.tab !== 'relics') return;
      const pick = e.target.closest('.rx-pick');
      if (pick) {
        const id = pick.dataset.id;
        const r = this.game.pickRelicDraft(id);
        if (r.ok) {
          this.audio.buy();
          this.selectedRelicId = id;
          this.selectedBayIdx = null;
          this.renderLab();
          this.toast(r.copies <= 1
            ? `신규 장비 · ${r.relic.kr} Lv.${r.afterLv}`
            : r.leveledUp
              ? `장비 승급 · ${r.relic.kr} Lv.${r.afterLv}`
              : `중복 획득 · ${r.relic.kr} ${r.copies}장`, 1700);
        } else this.audio.error();
        return;
      }
      const card = e.target.closest('.rx-card');
      if (card) {
        for (const c of this.dom.lab.querySelectorAll('.rx-card')) c.classList.toggle('selected', c === card);
        this.audio.ui();
        card.focus({ preventScroll: true });
      }
    });

    this.dom.labBody.addEventListener('click', (e) => {
      // ── 회로 탭: 구매 모드 / 줌 / 노드 클릭 / 우측 인스펙터 구매 버튼
      const bm = e.target.closest('.buy-mode-btn');
      if (bm && this.tab === 'stars') {
        this.game.setBuyMode(bm.dataset.mode);
        this.audio.ui();
        this.renderLab();
        return;
      }
      const zm = e.target.closest('.tree-zoom-btn');
      if (zm && this.tab === 'stars') {
        const act = zm.dataset.zoom;
        if (act === 'in') this.treeView.scale = Math.min(1.65, +(this.treeView.scale + 0.15).toFixed(2));
        else if (act === 'out') this.treeView.scale = Math.max(0.65, +(this.treeView.scale - 0.15).toFixed(2));
        else this.treeView = { x: 0, y: 0, scale: 1 };
        this.applyTreeTransform();
        this.audio.ui();
        return;
      }
      if (e.target.closest('.ln-go')) {
        const back = this.labFrom === 'run';
        this.closeLab();
        if (!back) $(this.game.mode === 'results' ? 'btnRetry' : 'btnStart').click();
        return;
      }
      const tNode = e.target.closest('.tree-node');
      if (tNode && this.tab === 'stars') {
        // 첫 클릭 = 선택, 선택된 노드를 다시 클릭 = 강화 (오른쪽 버튼까지 오가지 않아도 된다)
        const id = tNode.dataset.id;
        if (id && id !== this.selectedNodeId) {
          this.selectedNodeId = id;
          this.audio.ui();
          this.updateCircuitInspector(id);
        } else if (id) this.buySelectedNode();
        return;
      }
      const ciBuy = e.target.closest('.ci-buy-btn');
      if (ciBuy && this.tab === 'stars') {
        const id = ciBuy.dataset.id;
        const mode = this.game.getBuyMode();
        if (this.game.buyStar(id, mode)) {
          this.audio.buy();
          this.renderLab();
          this.syncHud();
        } else {
          this.audio.error();
          this.bump(ciBuy);
        }
        return;
      }

      // ── 패턴 탭: 좌측 패턴 선택 + 우측 3종 특화 코어 강화
      const patItem = e.target.closest('.pw-skill');
      if (patItem && this.tab === 'skills') {
        this.selectedPatternId = patItem.dataset.skill;
        this._padDemoT = 0;
        this._padPts = [];
        this._padFlash = { type: '', t: 0 };
        this.audio.ui();
        this.renderLab();
        return;
      }
      const patUp = e.target.closest('.pat-up-btn');
      if (patUp && this.tab === 'skills') {
        const sid = patUp.dataset.skill;
        const spec = patUp.dataset.spec;
        const ok = spec ? this.game.upgradePatternSpec(sid, spec) : this.game.upgradePattern(sid);
        if (ok) {
          this.audio.buy();
          this.renderLab();
          this.syncHud();
        } else {
          this.audio.error();
          this.bump(patUp);
          this.toast('에너지 코어 부족 또는 최대 강화', 1300);
        }
        return;
      }

      // ── 오파츠 격납고: 추출 / 3택 오버레이 / 슬롯 확장 / 장착·해제·교체
      const draw = e.target.closest('#btnDraw');
      if (draw && this.tab === 'relics') {
        const r = this.game.startRelicDraft();
        if (r.ok) { this.audio.relic(); this.renderLab(); }
        else { this.audio.error(); this.toast(r.reason === '모두 최대' ? '모든 장비가 최대 레벨입니다' : '에너지 코어가 부족합니다', 1500); }
        return;
      }
      const pick = e.target.closest('.rx-pick');
      if (pick && this.tab === 'relics') {
        const r = this.game.pickRelicDraft(pick.dataset.id);
        if (r.ok) {
          this.audio.buy();
          this.selectedRelicId = pick.dataset.id;
          this.selectedBayIdx = null;
          this.renderLab();
          this.toast(r.copies <= 1
            ? `신규 장비 · ${r.relic.kr} Lv.${r.afterLv}`
            : r.leveledUp
              ? `장비 승급 · ${r.relic.kr} Lv.${r.afterLv}`
              : `중복 획득 · ${r.relic.kr} ${r.copies}장`, 1700);
        } else this.audio.error();
        return;
      }
      const rxCard = e.target.closest('.rx-card');
      if (rxCard && this.tab === 'relics') {
        for (const c of this.dom.lab.querySelectorAll('.rx-card')) c.classList.toggle('selected', c === rxCard);
        this.audio.ui();
        rxCard.focus({ preventScroll: true });
        return;
      }
      const expand = e.target.closest('#btnSlotExpand, .rv-bay.locked');
      if (expand && this.tab === 'relics') {
        const r = this.game.expandRelicSlot();
        if (r.ok) { this.audio.buy(); this.renderLab(); this.toast(`오파츠 장착 포트 확장 (${r.slots}칸)`, 1500); }
        else { this.audio.error(); this.toast(r.reason === '최대 슬롯' ? '최대 포트입니다' : '에너지 코어가 부족합니다', 1600); }
        return;
      }
      const bay = e.target.closest('.rv-bay');
      if (bay && this.tab === 'relics') {
        const idx = Number(bay.dataset.slot);
        const rid = this.game.save.equipped[idx];
        this.selectedBayIdx = Number.isFinite(idx) ? idx : null;
        if (rid) this.selectedRelicId = rid;
        this.audio.ui();
        this.renderLab();
        return;
      }
      const rack = e.target.closest('.rv-card');
      if (rack && this.tab === 'relics') {
        const id = rack.dataset.id;
        if (!id || this.game.relicCopies(id) <= 0) { this.audio.error(); this.toast('미보유 오파츠 — 오파츠 추출로 획득할 수 있습니다', 1600); return; }
        this.selectedRelicId = id;
        if (!this.game.save.equipped.includes(id)) this.selectedBayIdx = null;
        else this.selectedBayIdx = this.game.save.equipped.indexOf(id);
        this.audio.ui();
        this.renderLab();
        return;
      }
      const act = e.target.closest('.rv-act');
      if (act && this.tab === 'relics') {
        const id = act.dataset.id;
        const mode = act.dataset.act;
        if (!id) return;
        if (mode === 'equip' || mode === 'unequip') {
          if (this.game.toggleRelic(id)) { this.audio.ui(); this.renderLab(); }
          else { this.audio.error(); this.toast('오파츠 장착 포트가 가득 찼습니다', 1500); }
        } else if (mode === 'swap') {
          const eq = this.game.save.equipped;
          let target = Number.isInteger(this.selectedBayIdx) && this.selectedBayIdx < eq.length && eq[this.selectedBayIdx] !== id
            ? this.selectedBayIdx : 0;
          const prev = RELIC_BY_ID[eq[target]];
          if (this.game.equipRelicAt(id, target)) {
            this.audio.buy();
            this.selectedBayIdx = target;
            this.renderLab();
            this.toast(`${prev ? prev.kr : '빈 포트'} → ${RELIC_BY_ID[id].kr} 교체 장착`, 1700);
          } else { this.audio.error(); this.toast('교체 장착에 실패했습니다', 1400); }
        }
        return;
      }

      // ── 프로토콜 초기화 콘솔 카드 & 초기화 실행
      const pt = e.target.closest('.rp-card, .pt-node');
      if (pt && this.tab === 'rebirth') {
        if (this.game.buyPrestigeTrait(pt.dataset.id)) { this.audio.buy(); this.renderLab(); }
        else { this.audio.error(); this.bump(pt); }
        return;
      }
      const rb = e.target.closest('#btnRebirth');
      if (rb && this.tab === 'rebirth') {
        if (this.game.activeTrial) {
          this.audio.error();
          this.toast('격벽 시련 도중에는 프로토콜 초기화를 실행할 수 없습니다', 1600);
          return;
        }
        if (!this.game.canRebirth()) { this.audio.error(); return; }
        const res = this.game.rebirth();
        if (res) {
          this.labFrom = 'title';
          this.audio.rebirth();
          this.playRebirthEffect(res);
          this.renderLab();
          this.renderTitleMeta();
        }
        return;
      }

      const trBtn = e.target.closest('.trial-go-btn');
      if (trBtn && this.tab === 'trials') {
        this.launchTrial(trBtn.dataset.trial);
        return;
      }
    });

    // 회로 노드 hover — 선택은 클릭으로만 바뀐다 (호버는 CSS 하이라이트뿐)
    this.dom.labBody.addEventListener('mouseover', (e) => {
      if (this.tab !== 'stars') return;
      this.hideTip();
    });

    this.dom.labBody.addEventListener('mousemove', (e) => {
      if (this.tab === 'stars') { this.hideTip(); return; }
      const target = e.target.closest('[data-tip]');
      if (!target) { this.hideTip(); return; }
      const html = target.dataset.tip;
      if (!html) { this.hideTip(); return; }
      if (this.dom.tip.dataset.owner !== html) {
        this.dom.tip.innerHTML = html;
        this.dom.tip.dataset.owner = html;
      }
      this.dom.tip.classList.remove('hidden');
      const tw = this.dom.tip.offsetWidth || 320;
      const th = this.dom.tip.offsetHeight || 160;
      let x = e.clientX + 16, y = e.clientY + 14;
      if (x + tw > window.innerWidth - 10) x = e.clientX - tw - 16;
      if (y + th > window.innerHeight - 10) y = window.innerHeight - th - 10;
      this.dom.tip.style.left = Math.max(8, x) + 'px';
      this.dom.tip.style.top = Math.max(8, y) + 'px';
    });
    this.dom.labBody.addEventListener('mouseleave', () => this.hideTip());

    // 방사형 회로 패닝 + 패턴 연습 패드 좌클릭 드래그
    this.dom.labBody.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      // 패턴 연습 패드 드로잉 (#7)
      const pad = e.target.closest('#patPadCanvas');
      if (pad && this.tab === 'skills') {
        const r = pad.getBoundingClientRect();
        this._padDrawing = true;
        this._padPts = [{ x: e.clientX - r.left, y: e.clientY - r.top }];
        try { pad.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        this.drawPatternPad();
        return;
      }
      if (this.tab !== 'stars') return;
      if (e.target.closest('button')) return;
      const st = e.target.closest('.tree-stage');
      if (!st) return;
      this._treeDrag = { sx: e.clientX, sy: e.clientY, ox: this.treeView.x, oy: this.treeView.y };
      st.classList.add('grabbing');
    });

    window.addEventListener('pointermove', (e) => {
      if (this._padDrawing && this.labOpen && this.tab === 'skills') {
        const pad = $('patPadCanvas');
        if (pad) {
          const r = pad.getBoundingClientRect();
          const pt = { x: e.clientX - r.left, y: e.clientY - r.top };
          const last = this._padPts[this._padPts.length - 1];
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
            this._padPts.push(pt);
          }
          this.drawPatternPad();
        }
        return;
      }
      if (!this._treeDrag) return;
      const dx = e.clientX - this._treeDrag.sx;
      const dy = e.clientY - this._treeDrag.sy;
      this.treeView.x = Math.max(-420, Math.min(420, this._treeDrag.ox + dx));
      this.treeView.y = Math.max(-280, Math.min(280, this._treeDrag.oy + dy));
      this.applyTreeTransform();
    });

    window.addEventListener('pointerup', () => {
      if (this._padDrawing) {
        this._padDrawing = false;
        this.evaluatePatternPad();
      }
      if (!this._treeDrag) return;
      this._treeDrag = null;
      const st = this.dom.labBody.querySelector('.tree-stage');
      if (st) st.classList.remove('grabbing');
    });

    this.dom.labBody.addEventListener('wheel', (e) => {
      if (this.tab !== 'stars') return;
      if (!e.target.closest('.tree-stage')) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      this.treeView.scale = Math.max(0.65, Math.min(1.65, +(this.treeView.scale + delta).toFixed(2)));
      this.applyTreeTransform();
    }, { passive: false });

    // 화면 크기 변경 시 회로 캔버스·패턴 패드 재맞춤
    window.addEventListener('resize', () => {
      if (!this.labOpen) return;
      if (this.tab === 'stars') this.fitTreeCanvas();
      else if (this.tab === 'skills') { this.resizePatternPad(); this.drawPatternPad(); }
    });
  }

  applyTreeTransform() {
    const cv = this.dom.labBody.querySelector('.tree-canvas');
    if (cv) {
      const s = (this.treeFit || 1) * this.treeView.scale;
      cv.style.transform = `translate(${this.treeView.x}px, ${this.treeView.y}px) scale(${s.toFixed(3)})`;
    }
    const zLbl = this.dom.labBody.querySelector('.tree-zoom-val');
    if (zLbl) zLbl.textContent = `${Math.round(this.treeView.scale * 100)}%`;
  }

  // ── 상단 재화 캡슐 바 갱신 & 변경 시 바운스 애니메이션 (#10)
  syncLabWallet() {
    const g = this.game;
    const gold = Math.floor(g.gold || 0);
    const cores = Math.floor(g.save.cores || 0);
    const rp = Math.floor(g.save.prestige || 0);
    // 시안처럼 콤마 표기 (너무 큰 수는 기존 축약 표기를 유지)
    const commaNum = (n) => (Math.abs(n) < 1e9 ? Math.floor(n).toLocaleString('en-US') : fmt(n));

    const pulse = (wrap, key, val, numEl) => {
      numEl.textContent = commaNum(val);
      if (this._walPrev[key] !== null && this._walPrev[key] !== val && wrap) {
        wrap.classList.remove('pop');
        void wrap.offsetWidth;
        wrap.classList.add('pop');
      }
      this._walPrev[key] = val;
    };
    pulse(this.dom.walGold, 'gold', gold, this.dom.labGold);
    pulse(this.dom.walCore, 'cores', cores, this.dom.labCores);
    pulse(this.dom.walRp, 'rp', rp, this.dom.labPrestige);
  }

  disarmHardReset() {
    this._resetArmedUntil = 0;
    clearTimeout(this._resetTimer);
    if (this.dom.btnHardReset) {
      this.dom.btnHardReset.classList.remove('armed');
      const sp = this.dom.btnHardReset.querySelector('span');
      if (sp) sp.textContent = '데이터 영구 초기화';
    }
  }

  // ─────────────── 데이터 영구 초기화 — 2단계 커스텀 확인 모달 (window.confirm 대체)
  openResetConfirm() {
    if (!this.dom.resetConfirm) return;
    this.resetStep = 1;
    this.dom.resetConfirm.classList.remove('hidden');
    this.dom.resetConfirm.classList.remove('step-2');
    const panel = this.dom.resetConfirm.querySelector('.confirm-panel');
    if (panel) panel.classList.remove('step-2');
    if (this.dom.rcStepNo) this.dom.rcStepNo.textContent = 'STEP 1 / 2';
    if (this.dom.rcStepTxt) this.dom.rcStepTxt.textContent = '실행 전 확인';
    if (this.dom.rcDesc) this.dom.rcDesc.textContent = '모든 진행도·해체 회로·오파츠 유물·환생 기록이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.';
    if (this.dom.rcList) this.dom.rcList.classList.remove('hidden');
    if (this.dom.btnResetConfirmText) this.dom.btnResetConfirmText.textContent = '초기화 실행';
    if (this.dom.btnResetConfirm) this.dom.btnResetConfirm.classList.remove('armed');
    this.audio.error();
    setTimeout(() => { try { this.dom.btnResetCancel.focus(); } catch (e) { /* noop */ } }, 30);
  }

  isResetConfirmOpen() {
    return !!(this.dom.resetConfirm && !this.dom.resetConfirm.classList.contains('hidden'));
  }

  closeResetConfirm() {
    if (!this.dom.resetConfirm) return;
    this.dom.resetConfirm.classList.add('hidden');
    this.dom.resetConfirm.classList.remove('step-2');
    const panel = this.dom.resetConfirm.querySelector('.confirm-panel');
    if (panel) panel.classList.remove('step-2');
    this.resetStep = 1;
    this.audio.ui();
  }

  confirmResetStep() {
    if (!this.isResetConfirmOpen()) return;
    if (this.resetStep === 1) {
      this.resetStep = 2;
      this.dom.resetConfirm.classList.add('step-2');
      const panel = this.dom.resetConfirm.querySelector('.confirm-panel');
      if (panel) panel.classList.add('step-2');
      if (this.dom.rcStepNo) this.dom.rcStepNo.textContent = 'STEP 2 / 2';
      if (this.dom.rcStepTxt) this.dom.rcStepTxt.textContent = '마지막 확인 — 복구 불가';
      if (this.dom.rcDesc) this.dom.rcDesc.textContent = '정말로 삭제하시겠습니까? Base64로 백업해 두지 않았다면 되돌릴 방법이 없습니다.';
      if (this.dom.rcList) this.dom.rcList.classList.add('hidden');
      if (this.dom.btnResetConfirmText) this.dom.btnResetConfirmText.textContent = '영구 삭제';
      if (this.dom.btnResetConfirm) this.dom.btnResetConfirm.classList.add('armed');
      this.audio.error();
      return;
    }
    this.performHardErase();
  }

  /** localStorage 100% 삭제 + 메모리 상태 리셋 + 타이틀 복귀 & 클린 리로드 */
  performHardErase() {
    try { this.game.hardEraseAll(); } catch (e) { /* noop */ }
    this.disarmHardReset();
    if (this.dom.saveB64Box) this.dom.saveB64Box.value = '';
    if (this.dom.resetConfirm) this.dom.resetConfirm.classList.add('hidden');
    if (this.dom.pause) this.dom.pause.classList.add('hidden');
    if (this.dom.codex) this.dom.codex.classList.add('hidden');
    if (this.dom.lab) this.dom.lab.classList.add('hidden');
    this.labOpen = false;
    this.resetStep = 1;
    try { this.goTitle(); } catch (e) { /* noop */ }
    try { this.syncToggles(); } catch (e) { /* noop */ }
    this.toast('모든 데이터가 영구 초기화되었습니다 — 재시작합니다', 1500);
    setTimeout(() => { try { location.reload(); } catch (e) { /* noop */ } }, 560);
  }

  jumpDevSector(sec) {
    this.hideAll(true);
    this.game.devJumpSector(sec);
    this.dom.hud.classList.remove('hidden');
    this.dom.hud.classList.add('show');
    this._hudCache = {};
    this.syncHud();
    this.toast(`DEV: SECTOR ${padSec(sec)} 점프`, 1200);
  }

  toggleDevPanel(force) {
    if (!isDevAllowed()) {
      this.dom.devPanel.classList.add('hidden');
      return;
    }
    const show = typeof force === 'boolean' ? force : this.dom.devPanel.classList.contains('hidden');
    this.dom.devPanel.classList.toggle('hidden', !show);
    if (show) this.updateDevPanel();
  }

  updateDevPanel() {
    if (this.dom.devPanel.classList.contains('hidden')) return;
    const g = this.game;
    const dps = g.effectiveDps();
    this.dom.devStatLine.textContent = `SECTOR ${padSec(g.round)} · DPS ${fmt(dps.dps)} · ${g.devSpeed}x`;
    for (const b of this.dom.devPanel.querySelectorAll('.dev-spd')) {
      const m = Number(b.dataset.dev.replace('spd', ''));
      b.classList.toggle('on', m === g.devSpeed);
    }
  }

  hideTip() {
    this.dom.tip.classList.add('hidden');
    this.dom.tip.dataset.owner = '';
  }

  bump(node) {
    node.classList.add('bump');
    setTimeout(() => node.classList.remove('bump'), 200);
  }

  playRebirthEffect(res) {
    if (!this.dom.rebirthFx) return;
    this.dom.rfxMain.textContent = `프로토콜 초기화 · ${res.rebirths}회`;
    this.dom.rfxSub.textContent = `환생 포인트 +${fmt(res.gained)} RP 획득 · 가공 자금 회로 리셋`;
    this.dom.rebirthFx.classList.remove('hidden', 'play');
    void this.dom.rebirthFx.offsetWidth;
    this.dom.rebirthFx.classList.add('play');
    clearTimeout(this._rfxTimer);
    this._rfxTimer = setTimeout(() => {
      this.dom.rebirthFx.classList.add('hidden');
      this.dom.rebirthFx.classList.remove('play');
    }, 1450);
  }

  launchTrial(trialId) {
    const r = this.game.startTrial(trialId);
    if (r.ok) {
      this.audio.ui();
      this.hideAll(true);
      this.dom.hud.classList.remove('hidden');
      this.dom.hud.classList.add('show');
      this._hudCache = {};
      this.syncHud();
      this.showBanner(r.trial.kr, r.trial.gimmickDesc, 1600);
    } else {
      this.audio.error();
      this.toast(r.reason === 'already_cleared' ? '이미 통과한 격벽 시련입니다' : '이전 시련 격파 및 해당 섹터 도달 필요', 1500);
    }
  }

  retryFromResults() {
    const res = this.game.lastResult;
    if (res && res.trial && !res.trialCleared) {
      this.launchTrial(res.trial.id);
      return;
    }
    this.startRun();
  }

  goTitle() {
    this.hideAll(true);
    this.game.mode = 'title';
    this.game.paused = false;
    this.game.spawnTarget(1);
    this.dom.title.classList.remove('hidden');
    this.renderTitleMeta();
  }

  startRun() {
    this.hideAll(true);
    this.game.startRun();
    this.dom.hud.classList.remove('hidden');
    this.dom.hud.classList.add('show');
    this._hudCache = {};
    this.syncHud();
    const tier = tierForRound(this.game.round);
    const ch = this.game.currentChapter();
    this.showBanner(`SECTOR ${padSec(this.game.round)}`, `${ch.kr} // ${tier.kr}`, 1000);
  }

  hideAll(clearBigToast = false) {
    for (const k of ['title', 'results', 'lab', 'pause', 'codex']) this.dom[k].classList.add('hidden');
    if (clearBigToast && this.dom.bigToast) {
      this.dom.bigToast.classList.add('hidden');
      this.bigToastT = 0;
    }
    if (clearBigToast && this.dom.trialToast) {
      this.dom.trialToast.classList.add('hidden');
      this.trialToastT = 0;
    }
    this.dom.hud.classList.add('hidden');
    this.dom.hud.classList.remove('show');
    this.labOpen = false;
    this.hideTip();
  }

  // ───────────────────────────────────────────── 하단 패턴 해체 알고리즘 1~4 HUD (다이얼 양옆 2+2)
  buildSkillBar() {
    this.dom.skillBarL.innerHTML = '';
    this.dom.skillBarR.innerHTML = '';
    RUNE_SKILLS.forEach((sk, idx) => {
      const btn = el('button', 'skill-slot');
      btn.dataset.skill = sk.id;
      btn.title = `${sk.key}번 · ${sk.kr} (${sk.shapeKr}) — ${sk.effectShort}`;
      btn.innerHTML = `
        <div class="sk-tile">
          <img class="sk-img" src="${sk.icon}?v=20261207v45" alt="${sk.kr}" draggable="false" />
          <span class="sk-key">${sk.key}</span>
          <div class="sk-cd-sweep"></div>
          <span class="sk-cd-num"></span>
          <div class="sk-lock-tag">${svgIcon('lock', 15)}<span></span></div>
        </div>
        <span class="sk-cost">스택 ${sk.cost}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.game.isCombatActive()) return;
        const r = this.game.armSkill(sk.id);
        if (r.ok) {
          this.audio.ui();
          if (r.armed) this.toast(`${sk.kr} 가이드 — 한 붓으로 ${sk.shapeKr}`, 1200);
        } else {
          this.audio.error();
          this.bump(btn);
          const unlocked = runeSkillUnlocked(sk.id, this.game.save);
          const msg = !unlocked
            ? `섹터 ${sk.needTrial.replace('trial', '')} 격벽 시련 해금`
            : (this.game.skillCd[sk.id] || 0) > 0
              ? `${sk.kr} 쿨타임 ${(this.game.skillCd[sk.id] || 0).toFixed(1)}초`
              : `참격 스택 ${this.game.skillStackCost(sk.id)}회 필요`;
          this.toast(msg, 1300);
        }
        this.syncHud();
      });
      (idx < 2 ? this.dom.skillBarL : this.dom.skillBarR).appendChild(btn);
      this.skillCards[sk.id] = {
        btn,
        costEl: btn.querySelector('.sk-cost'),
        sweepEl: btn.querySelector('.sk-cd-sweep'),
        cdNumEl: btn.querySelector('.sk-cd-num'),
        lockSpan: btn.querySelector('.sk-lock-tag span'),
        prevKey: '',
        wasReady: false,
        pulse: 0,
      };
    });
  }

  syncSkillBar() {
    const g = this.game;
    for (const sk of RUNE_SKILLS) {
      const ref = this.skillCards[sk.id];
      if (!ref) continue;
      const unlocked = runeSkillUnlocked(sk.id, g.save);
      const cost = g.skillStackCost(sk.id);
      const effCd = g.skillCd[sk.id] || 0;
      const maxCd = Math.max(1, g.effectiveRuneCd(sk.id));
      const ready = unlocked && effCd <= 0 && g.slashStacks >= cost;
      const armed = g.armedSkill === sk.id;
      const buffered = !!(g.bufferedPattern && g.bufferedPattern.skillId === sk.id);
      const cdTxt = effCd > 0 ? effCd.toFixed(1) : '';
      const cdPct = effCd > 0 ? Math.min(100, Math.round((effCd / maxCd) * 100)) : 0;
      const tutPulse = !!(sk.id === 'vcut' && g.save.tutorial && ready);
      const key = `${unlocked}|${cost}|${ready}|${armed}|${buffered}|${cdTxt}|${tutPulse}`;
      if (ref.prevKey === key) continue;
      ref.prevKey = key;

      // 잠긴 패턴도 슬롯을 유지한다 — 4분할 데이제틱 호/2+2 배치가 무너지지 않고 해금 목표가 보인다
      ref.btn.classList.toggle('locked', !unlocked);
      ref.btn.classList.toggle('ready', ready);
      ref.btn.classList.toggle('armed', armed);
      ref.btn.classList.toggle('buffered', buffered);
      ref.btn.classList.toggle('cooling', effCd > 0);
      ref.btn.classList.toggle('tut-pulse', tutPulse);
      ref.costEl.textContent = buffered ? '예약됨' : armed ? `패턴 ${sk.key} 입력` : ready ? '발동 가능' : `스택 ${cost}`;
      ref.sweepEl.style.setProperty('--cd', `${cdPct}`);
      ref.cdNumEl.textContent = cdTxt;
      ref.lockSpan.textContent = unlocked ? '' : `S-${sk.needTrial.replace('trial', '')} 시련`;
      if (ready && !ref.wasReady) {
        ref.btn.classList.remove('ready-pop');
        void ref.btn.offsetWidth;
        ref.btn.classList.add('ready-pop');
        ref.pulse = 1;
      }
      ref.wasReady = ready;
    }
  }

  // 시선 집중형(Diegetic) 4분할 쿨타임 호 — 다이얼 외곽에서 4스킬 상태를 한눈에 (보스에서 눈을 떼지 않는다)
  drawSkillArcs(dt = 0.016) {
    const cv = this.dom.skillArcs;
    if (!cv) return;
    const c = cv.getContext('2d');
    if (!c) return;
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const cx = W * 0.5, cy = H * 0.5;
    const R = W * 0.395;
    const LW = W * 0.052;
    const gap = 0.34;
    const span = Math.PI * 0.5 - gap;
    // 슬롯 배치(좌 1·2 / 우 3·4)와 같은 공간 대응: 좌상, 좌하, 우하, 우상
    const centers = [-Math.PI * 0.75, Math.PI * 0.75, Math.PI * 0.25, -Math.PI * 0.25];
    const g = this.game;
    c.lineCap = 'butt';
    RUNE_SKILLS.forEach((sk, i) => {
      const ref = this.skillCards[sk.id];
      const center = centers[i];
      const a0 = center - span * 0.5;
      const a1 = center + span * 0.5;
      const unlocked = runeSkillUnlocked(sk.id, g.save);
      // 바닥 트랙
      c.beginPath();
      c.arc(cx, cy, R, a0, a1);
      c.strokeStyle = unlocked ? 'rgba(120, 160, 190, 0.20)' : 'rgba(120, 140, 160, 0.10)';
      c.lineWidth = LW;
      c.stroke();
      if (!unlocked) return;
      const effCd = g.skillCd[sk.id] || 0;
      const maxCd = Math.max(1, g.effectiveRuneCd(sk.id));
      const ready = effCd <= 0 && g.slashStacks >= g.skillStackCost(sk.id);
      const prog = ready ? 1 : Math.max(0, Math.min(1, 1 - effCd / maxCd));
      if (ref) ref.pulse = Math.max(0, (ref.pulse || 0) - dt * 2.4);
      const pulse = ref ? ref.pulse || 0 : 0;
      const t = this._dialT || 0;
      let col
      if (ready) {
        // 사용 가능: 밝은 네온 점등 + 짧은 완료 펄스
        const breathe = 0.78 + 0.22 * Math.sin(t * 5.2 + i * 1.5);
        c.save();
        c.shadowColor = sk.color2 || '#ff6a00';
        c.shadowBlur = LW * (1.6 + pulse * 2.2);
        c.strokeStyle = i % 2 === 0 ? `rgba(255, 190, 90, ${breathe})` : `rgba(150, 250, 255, ${breathe})`;
        c.lineWidth = LW * (1 + pulse * 0.55);
        c.beginPath();
        c.arc(cx, cy, R, a0, a1);
        c.stroke();
        c.restore();
      } else {
        // 쿨다운/스택 부족: 어두운 시안·주황으로 차오름
        if (prog > 0.001) {
          c.beginPath();
          c.arc(cx, cy, R, a0, a0 + span * prog);
          c.strokeStyle = i % 2 === 0 ? 'rgba(0, 190, 215, 0.55)' : 'rgba(255, 120, 20, 0.5)';
          c.lineWidth = LW;
          c.stroke();
        }
      }
      // 아크 끝 작은 눈금 점 (남은 양 표시)
      const ae = a0 + span * prog;
      c.beginPath();
      c.arc(cx + Math.cos(ae) * R, cy + Math.sin(ae) * R, LW * 0.42, 0, Math.PI * 2);
      c.fillStyle = ready ? 'rgba(255, 255, 255, 0.92)' : 'rgba(180, 210, 230, 0.55)';
      c.fill();
    });
  }

  setTxt(key, domEl, val) {
    if (this._hudCache[key] !== val) {
      this._hudCache[key] = val;
      domEl.textContent = val;
    }
  }

  syncHud() {
    const g = this.game;
    const t = g.target;
    const ch = g.currentChapter();

    const rTxt = g.activeTrial ? `시련 S-${padSec(g.activeTrial.round)}` : `SECTOR ${padSec(g.round)}`;
    this.setTxt('round', this.dom.roundLabel, rTxt);

    const wall = t && t.wall;
    const modelSpec = (t && t.model) || bossModelSpec(g.round, g.activeTrial);
    const nameTxt = g.activeTrial ? g.activeTrial.kr.split('·')[1].trim() : modelSpec.kr;
    this.setTxt('tier', this.dom.tierTag, nameTxt);
    this.dom.tierTag.style.color = wall ? '#ffb020' : '';

    const wallTxt = g.activeTrial ? '격벽 시련' : wall ? '대격벽' : (g.round % 5 === 0 ? '소격벽' : ch.kr);
    this.setTxt('wall', this.dom.nextWall, wallTxt);
    this.dom.nextWall.classList.toggle('wall', !!wall || g.round % 5 === 0 || !!g.activeTrial);

    if (t) {
      const shTxt = t.shield > 0 ? ` (+${fmt(t.shield)})` : '';
      this.setTxt('hp', this.dom.bossHpText, `${fmt(t.hp)} / ${fmt(t.maxHp)}${shTxt}`);
    }
    const hpW = `${(g.hpFrac * 100).toFixed(1)}%`;
    if (this._hudCache.hpW !== hpW) {
      this._hudCache.hpW = hpW;
      this.dom.bossHpFill.style.width = hpW;
    }
    // 잔상 바: 연타 중에도 계속 뒤따라 줄어든다. 보스가 바뀌면 바로 맞춘다
    if (this.dom.bossHpTrail) {
      const fresh = this._trailFor !== t;
      this._trailFor = t;
      this._trail = fresh ? g.hpFrac : Math.max(g.hpFrac, this._trail + (g.hpFrac - this._trail) * 0.11 - 0.001);
      this.dom.bossHpTrail.style.width = `${(this._trail * 100).toFixed(1)}%`;
    }
    const shW = `${(g.shieldFrac * 100).toFixed(1)}%`;
    if (this._hudCache.shW !== shW) { this._hudCache.shW = shW; this.dom.bossShieldFill.style.width = shW; }
    this.dom.bossHpFill.classList.toggle('rage', !!(t && t.wall && t.phase > 0));

    const frozen = g.freezeT > 0 || g.overkillTimerFreeze;
    const tTxt = g.overkillTimerFreeze
      ? `연쇄 정지 ${g.timeLeft.toFixed(1)}초`
      : g.freezeT > 0 ? `동결 ${g.timeLeft.toFixed(1)}s` : `${g.timeLeft.toFixed(1)}s`;
    this.setTxt('time', this.dom.timeText, tTxt);
    const tW = `${(g.timeFrac * 100).toFixed(1)}%`;
    if (this._hudCache.tW !== tW) { this._hudCache.tW = tW; this.dom.timeBar.style.width = tW; }
    if (this.dom.timeBarHead) {
      const headL = this._hudCache.tHead;
      if (headL !== tW) { this._hudCache.tHead = tW; this.dom.timeBarHead.style.left = tW; }
    }
    const low = !frozen && g.timeLeft <= 3.0;
    const mid = !frozen && !low && g.timeFrac <= 0.5;
    this.dom.timeText.classList.toggle('low', low);
    this.dom.timeText.classList.toggle('mid', mid);
    this.dom.timeText.classList.toggle('frozen', frozen);
    this.dom.timeBar.classList.toggle('low', low);
    this.dom.timeBar.classList.toggle('mid', mid);
    this.dom.timeBar.classList.toggle('frozen', frozen);

    const lowFx = !!(g.save && g.save.settings && g.save.settings.lowFx);
    if (this.dom.timeFreezeFx) {
      this.dom.timeFreezeFx.classList.toggle('hidden', !(frozen || (this._testFreezeT || 0) > 0));
    }
    if (this.dom.app) {
      const unstable = (g.mode === 'run' || g.mode === 'break') && (g.round % 5 === 0 || g.round >= 15) && !lowFx;
      this.dom.app.classList.toggle('sector-instability', unstable);
    }

    const fxKey = g.activeTrial ? `tr:${g.activeTrial.id}` : `ch:${ch.id}`;
    if (this._hudCache.fxKey !== fxKey) {
      const prevFxKey = this._hudCache.fxKey;
      this._hudCache.fxKey = fxKey;
      this.dom.chapterFxBadge.innerHTML = g.activeTrial
        ? `${svgIcon('trial', 13)} ${g.activeTrial.gimmickDesc}`
        : `${svgIcon(ch.icon, 13)} ${ch.fxBadge}`;
      if (g.activeTrial || (prevFxKey !== undefined && prevFxKey !== fxKey)) {
        this.chFxT = 2.0;
        this.dom.chapterFxBadge.classList.remove('hidden');
      } else {
        this.chFxT = 0;
        this.dom.chapterFxBadge.classList.add('hidden');
      }
    }
    if (!g.activeTrial && (!this.chFxT || this.chFxT <= 0)) {
      this.dom.chapterFxBadge.classList.add('hidden');
    }
    this.dom.chapterFxBadge.classList.toggle('active-fx', ch.index > 0 || !!g.activeTrial);

    if (t && t.special && !g.activeTrial) {
      const gimKey = `${t.round}:${t.special.name}`;
      if (this._hudCache.gimKey !== gimKey) {
        this._hudCache.gimKey = gimKey;
        this.dom.bossGimmickBadge.innerHTML = `${svgIcon('warn', 13)} ${t.special.name} · ${t.special.desc}`;
      }
      this.dom.bossGimmickBadge.classList.remove('hidden');
    } else {
      this.dom.bossGimmickBadge.classList.add('hidden');
    }

    this.setTxt('gold', this.dom.goldText, fmt(g.gold));
    this.setTxt('core', this.dom.coreText, fmt(g.save.cores));
    this.setTxt('pres', this.dom.prestigeText, fmt(g.save.prestige));
    if (this.dom.hudGainGold) {
      const gg = Math.max(0, Math.floor(g.goldBank || 0));
      if (this._hudCache.gainG !== gg) {
        this._hudCache.gainG = gg;
        this.dom.hudGainGold.textContent = `+${fmt(gg)}`;
        if (gg > 0 && this.dom.hudGainGoldRow) {
          this.dom.hudGainGoldRow.classList.remove('pop');
          void this.dom.hudGainGoldRow.offsetWidth;
          this.dom.hudGainGoldRow.classList.add('pop');
        }
      }
    }
    if (this.dom.hudGainCore) {
      const gc = Math.max(0, Math.floor(g.coresBank || 0));
      if (this._hudCache.gainC !== gc) {
        this._hudCache.gainC = gc;
        this.dom.hudGainCore.textContent = `+${fmt(gc)}`;
        if (gc > 0 && this.dom.hudGainCoreRow) {
          this.dom.hudGainCoreRow.classList.remove('pop');
          void this.dom.hudGainCoreRow.offsetWidth;
          this.dom.hudGainCoreRow.classList.add('pop');
        }
      }
    }
    this.setTxt('stk', this.dom.stackNum, String(g.slashStacks));
    const stackPct = Math.round((effectiveStackMul(g.slashStacks, g.stats.stackK) - 1) * 100);
    this.setTxt('stkK', this.dom.stackKey, g.slashStacks >= g.maxSlashStacks() ? '스택 최대' : '참격 스택');
    const usable = RUNE_SKILLS.find((sk) => g.canArmSkill(sk.id));
    this.setTxt('stkHint', this.dom.stackHint, usable ? `${usable.shapeKr.split('(')[0]} 그려 스킬 발동` : `베기 피해 +${stackPct}%`);
    this.dom.stackHint.classList.toggle('go', !!usable);
    this.dom.stackCard.classList.toggle('ready', g.slashStacks >= g.skillStackCost('vcut'));
    const synPct = Math.round((g.synergyDamageMul() - 1) * 100);
    if (this.dom.synergyText) {
      this.setTxt('syn', this.dom.synergyText, `스킬 충전 +${synPct}%`);
      this.dom.synergyText.classList.toggle('charged', synPct > 0);
    }
    this.setTxt('cd', this.dom.slashCdText, `연격 ×${g.comboMul().toFixed(2)}`);

    this.syncSkillBar();
  }

  // ───────────────────────────────────────────── 해체 작업 보고서 (히어로 결산 · #12, #16)
  showResults(r) {
    const res = r || this.game.lastResult;
    if (!res) return;
    this.hideAll(false);
    this.dom.results.classList.remove('hidden');

    this.dom.app.classList.remove('sector-instability');
    const isTrial = !!res.trial;
    const win = isTrial && res.trialCleared;
    const stamp = $('resStamp');
    stamp.textContent = win ? '해체 완료' : res.quit ? '작전 중단' : res.isNewBest ? '기록 갱신' : '시간 초과';
    stamp.classList.toggle('good', win || (!res.quit && res.isNewBest));
    const leftPct = Math.max(1, Math.ceil((res.leftFrac || 0) * 100));
    $('resReason').textContent = win ? '' : !(res.leftFrac > 0)
      ? (res.quit ? '중단' : '시간 초과 · 다음 보스 등장 직전 종료')
      : `${res.quit ? '중단' : '시간 초과'} · ${res.bossName} 내구도 ${leftPct}% 남음${!res.quit && res.shortSec > 0 && res.shortSec < 60 ? ` (약 ${res.shortSec.toFixed(1)}초 부족)` : ''}`;
    this.dom.resHeaderK.textContent = isTrial ? (res.trialCleared ? '격벽 시련 돌파' : '격벽 시련 실패') : '해체 작업 보고서';
    this.dom.resRoundLabel.textContent = isTrial ? '도전 시련' : '도달 섹터';
    this.dom.resRound.textContent = isTrial ? `시련 S-${padSec(res.trial.round)}` : `S-${padSec(res.round)}`;
    this.dom.resBestRound.textContent = `BEST S-${padSec(res.bestRound)}`;
    if (this.dom.resNewBest) {
      this.dom.resNewBest.classList.toggle('hidden', !res.isNewBest);
    }

    if (isTrial) {
      this.dom.resTrialBadge.classList.remove('hidden');
      this.dom.resTrialBadge.classList.toggle('ok', !!res.trialCleared);
      this.dom.resTrialBadge.textContent = res.trialCleared
        ? `${res.trial.kr} 해체 완료 · 다음 패턴 해금`
        : `${res.trial.kr} 해체 실패 — 회로 강화 후 재도전`;
      this.dom.btnRetryText.textContent = res.trialCleared ? '일반 재투입' : '시련 재도전';
    } else {
      this.dom.resTrialBadge.classList.add('hidden');
      this.dom.btnRetryText.textContent = '재투입';
    }

    if (res.trialReadyId && TRIAL_BY_ID[res.trialReadyId]) {
      const tr = TRIAL_BY_ID[res.trialReadyId];
      this.dom.resTrialCta.classList.remove('hidden');
      this.dom.resTrialCtaText.textContent = `${tr.kr} 개방`;
      this.dom.btnResTrialGo.dataset.trial = tr.id;
    } else {
      this.dom.resTrialCta.classList.add('hidden');
    }

    this.dom.resDamage.textContent = fmt(res.damage);
    this.dom.resKills.textContent = `${res.kills}회`;
    this.dom.resGold.textContent = `+${fmt(res.gold)}`;
    this.dom.resCores.textContent = `+${fmt(res.cores)}`;
    this.dom.resOverkill.textContent = `${res.maxOverkill || 0}연쇄`;
    this.dom.resRunes.textContent = `${res.runeCasts || 0}회`;
    this.dom.resCrits.textContent = `${res.crits || 0}회`;
    this.dom.resWeaks.textContent = `${res.weakHits || 0}회`;

    // 다음 해금 목표 1줄 요약
    const nextGoalEl = $('resNextGoal');
    if (nextGoalEl) {
      let goalTxt = '';
      const best = Math.max(res.round, res.bestRound || 0);
      if (best < 10 && !this.game.save.trialsCleared.includes('trial10')) {
        goalTxt = `다음 목표: 섹터 10 돌파 (현재 S-${padSec(best)}/10) — 격벽 시련 & [Z 위상 연쇄] 개방`;
      } else {
        for (const t of TABS) {
          const st = tabState(t.id, this.game.save, best);
          if (!st.open) { goalTxt = `다음 개방 모듈: [${t.kr}] — ${st.need}`; break; }
        }
      }
      nextGoalEl.textContent = goalTxt;
      nextGoalEl.classList.toggle('hidden', !goalTxt);
    }

    // #12 & #16: 구매 가능 회로 개수 배지 + 첫 판 결산 펄스 강조
    const buyable = this.game.countBuyableStars();
    if (this.dom.resLabBadge && this.dom.btnLab) {
      this.dom.resLabBadge.textContent = `+${buyable}`;
      this.dom.resLabBadge.classList.toggle('hidden', buyable <= 0);
      this.dom.btnLab.classList.toggle('has-buy', buyable > 0);
      this.dom.btnLab.classList.toggle('first-run-pulse', !!(res.isFirstRun && buyable > 0));
    }
  }

  // ───────────────────────────────────────────── 해체 연구소 5탭
  buildTabs() {
    this.dom.labTabs.innerHTML = TABS.map((t, i) => `
      <button type="button" data-tab="${t.id}" aria-label="${t.kr} 모듈 (단축키 ${i + 1})">${svgIcon(t.icon, 15)}<span>${t.kr}</span><kbd aria-hidden="true">${i + 1}</kbd><em class="hidden"></em></button>`).join('');
  }

  /** 탭 전환 — 잠금 상태여도 항상 해당 탭 뷰를 연다 (초기화 탭 먹통 버그 수정) */
  selectTab(id) {
    const t = TABS.find((x) => x.id === id);
    if (!t) return false;
    this.tab = id;
    this.hideTip();
    this.renderLab();
    this.audio.ui();
    const st = this.tabInfo(id);
    if (!st.open) this.toast(`${t.kr} · ${st.need || '개방 조건 미달'} — 탭에서 진행 상황 확인`, 2100);
    return true;
  }

  /** Q/E · 1~5 세그먼트 탭 이동 */
  cycleTab(dir = 1) {
    if (!this.labOpen) return false;
    const idx = TABS.findIndex((t) => t.id === this.tab);
    const next = TABS[(idx + dir + TABS.length) % TABS.length];
    return this.selectTab(next.id);
  }

  selectTabByIndex(i) {
    if (!this.labOpen) return false;
    const t = TABS[i];
    return t ? this.selectTab(t.id) : false;
  }

  openLab(from = 'title') {
    this.labFrom = from;
    this.labOpen = true;
    this.treeView = { x: 0, y: 0, scale: 1 };
    this._walPrev = { gold: null, cores: null, rp: null };
    if (from === 'run' && (this.game.mode === 'run' || this.game.mode === 'break')) this.game.paused = true;
    this.dom.title.classList.add('hidden');
    this.dom.results.classList.add('hidden');
    this.dom.pause.classList.add('hidden');
    if (this.dom.toast) { this.dom.toast.classList.add('hidden'); this.toastT = 0; }
    if (this.dom.banner) { this.dom.banner.classList.add('hidden'); this.bannerT = 0; }
    if (this.dom.bigToast) { this.dom.bigToast.classList.add('hidden'); this.bigToastT = 0; }
    if (this.dom.trialToast) { this.dom.trialToast.classList.add('hidden'); this.trialToastT = 0; }
    this.dom.lab.classList.remove('hidden');
    this.hideTip();
    this.renderLab();
  }

  closeLab() {
    this.labOpen = false;
    this.renderDraftOverlay(null);
    this.dom.lab.classList.add('hidden');
    this.hideTip();
    if ((this.game.mode === 'run' || this.game.mode === 'break') && this.labFrom === 'run') {
      this.game.paused = false;
      this.dom.hud.classList.remove('hidden');
      this.dom.hud.classList.add('show');
      this.syncHud();
    } else if (this.game.mode === 'results' && this.game.lastResult) {
      this.showResults(this.game.lastResult);
    } else {
      this.dom.title.classList.remove('hidden');
      this.renderTitleMeta();
    }
  }

  tabInfo(id) {
    const g = this.game;
    return tabState(id, g.save, Math.max(g.round, g.save.best.round));
  }

  renderLab() {
    this.hideTip();
    this.syncLabWallet();
    if (this.tab !== 'relics') this.renderDraftOverlay(null);

    // 헤더 타이틀은 현재 탭에 맞춰 갱신 (시안: 해체 기술 연구 개방)
    const head = LAB_HEAD[this.tab] || LAB_HEAD.stars;
    const titleEl = $('labTitle');
    const subEl = $('labSub');
    if (titleEl) titleEl.textContent = head.title;
    if (subEl) subEl.textContent = head.sub;
    this.dom.labBody.classList.toggle('is-circuit', this.tab === 'stars');

    if (!this._seenOpenTabs) {
      this._seenOpenTabs = new Set(TABS.filter((t) => this.tabInfo(t.id).open).map((t) => t.id));
    }
    const newlyOpened = [];
    for (const b of this.dom.labTabs.querySelectorAll('button')) {
      const st = this.tabInfo(b.dataset.tab);
      b.classList.remove('hidden');
      b.classList.toggle('locked', !st.open);
      b.classList.toggle('on', b.dataset.tab === this.tab);
      b.setAttribute('aria-selected', b.dataset.tab === this.tab ? 'true' : 'false');
      b.dataset.need = st.need;
      if (st.open && !this._seenOpenTabs.has(b.dataset.tab)) {
        this._seenOpenTabs.add(b.dataset.tab);
        const tabMeta = TABS.find((t) => t.id === b.dataset.tab);
        if (tabMeta) newlyOpened.push(tabMeta.kr);
      }
      const em = b.querySelector('em');
      if (em) {
        em.textContent = st.open ? '' : '잠김';
        em.classList.toggle('hidden', st.open);
      }
    }
    if (newlyOpened.length) {
      this.toast(`신규 모듈 개방 · [${newlyOpened.join(', ')}]`, 2400);
    }

    const cur = this.tabInfo(this.tab);
    // 초기화 탭은 조건 미달이어도 항상 열린다 — 진행도·요구 조건은 renderRebirth 안에서 보여준다
    if (this.tab === 'rebirth') {
      this.renderRebirth();
      return;
    }
    if (!cur.open) {
      this.dom.labHint.textContent = '해금 조건을 달성하면 개방됩니다';
      this.dom.labBody.innerHTML = `
        <div class="locked-note">
          <div class="ln-icon">${svgIcon('lock', 32)}</div>
          <div class="ln-title">${(TABS.find((t) => t.id === this.tab) || {}).kr} — 잠금 상태</div>
          <div class="ln-need">${cur.need}</div>
          <div class="ln-now">현재 최고 기록 S-${padSec(this.game.save.best.round || 0)}</div>
          <button type="button" class="big-btn ln-go" data-go="run"><span>${this.labFrom === 'run' ? '전투로 돌아가기' : '바로 투입'}</span></button>
        </div>`;
      return;
    }

    if (this.tab === 'stars') this.renderSkillTree();
    else if (this.tab === 'skills') this.renderRuneSkillsTab();
    else if (this.tab === 'relics') this.renderRelics();
    else this.renderTrials();
  }

  // ── 1) 해체 기술 연구 개방 — 시안 1:1 우측 상세 패널 (해저드 빗금 · 청사진 · 현재→NEXT · UPGRADE)
  inspectorHtml(nodeId) {
    const g = this.game;
    const n = STAR_BY_ID[nodeId] || STARS[0];
    if (!n) return '<div class="ci-empty">노드에 마우스를 올리거나 클릭하세요.</div>';
    const ui = STAR_UI[n.id] || {};
    const mode = g.getBuyMode();
    const lv = g.starLevel(n.id);
    const prev = g.starBuyPreview(n.id, mode);
    const isQual = n.kind === 'qual';
    const reqTxt = starReqText(n);
    const locked = !prev.unlocked;
    const isMax = prev.isMax;
    const nextLv = Math.min(n.max, prev.nextLevel || lv + 1);
    const curTxt = n.effect(lv);
    const nextTxt = n.effect(nextLv);
    const curVal = locked ? 'LOCK' : statToken(curTxt);
    const nextVal = isMax ? 'MAX' : locked ? '—' : statToken(nextTxt);
    const deltaNote = locked
      ? reqTxt
      : isMax
        ? `최대 레벨 도달 · ${curTxt}`
        : `${curTxt} → ${nextTxt}`;
    const btnMain = isMax ? '최대 강화 완료' : locked ? '잠김 — 선행 조건' : prev.canBuy ? '연구 및 강화' : '자금 부족';
    const btnSub = isMax ? '(MAX LEVEL)' : locked ? `(${reqTxt})` : `(UPGRADE) - ${fmt(prev.cost)} Credits`;
    const tone = isQual ? '#ffb066' : '#7fe9ff';
    const lvPct = Math.round((lv / Math.max(1, n.max)) * 100);
    const nextPct = Math.round((nextLv / Math.max(1, n.max)) * 100);

    return `
      <div class="ci-hazard top" aria-hidden="true"></div>
      <div class="ci-scroll">
        <div class="ci-head">
          <h3 class="ci-name">${ui.short || n.kr}</h3>
          <div class="ci-en">${ui.en || 'Dismantling Tech Module'}</div>
        </div>
        <div class="ci-blueprint">
          ${blueprintPlateHtml(n.id)}
        </div>
        <div class="ci-level">
          <span>Lv.<b>${lv}</b> / ${n.max} <i>${isMax ? 'MAX' : `→ ${nextLv}`}</i></span>
          <div class="ci-level-bar"><b style="width:${isMax ? lvPct : nextPct}%"></b></div>
        </div>
        <div class="ci-compare">
          <div class="cc-head"><span>현재 사양</span><i aria-hidden="true">→</i><span>NEXT</span></div>
          <div class="cc-vals"><b>${curVal}</b><b class="next">${nextVal}</b></div>
          <div class="cc-note">${deltaNote}</div>
        </div>
        <div class="ci-spacer" aria-hidden="true"></div>
      </div>
      <div class="ci-hazard mid" aria-hidden="true"></div>
      <button class="ci-buy-btn" data-id="${n.id}" ${prev.canBuy ? '' : 'disabled'}>
        <span class="cb-main">${btnMain}</span>
        <i class="cb-sub">${btnSub}</i>
      </button>
      <div class="ci-hazard bot" aria-hidden="true"></div>`;
  }

  /** 선택 노드 강화 — Enter/Space 보조 단축키 (구매는 이 경로·UPGRADE 버튼으로만) */
  buySelectedNode() {
    if (!this.labOpen || this.tab !== 'stars') return false;
    const id = this.selectedNodeId;
    if (!id) return false;
    const g = this.game;
    const prev = g.starBuyPreview(id, g.getBuyMode());
    if (!prev.unlocked) {
      this.audio.error();
      this.toast(starReqText(STAR_BY_ID[id]) || '선행 노드가 필요합니다', 1500);
      return false;
    }
    if (prev.isMax) { this.audio.error(); this.toast('최대 레벨입니다', 1200); return false; }
    if (!prev.canBuy) { this.audio.error(); this.toast(`가공 자금 부족 — ${fmt(prev.cost)} Credits 필요`, 1500); this.bump(this.dom.labBody.querySelector('.ci-buy-btn')); return false; }
    if (g.buyStar(id, g.getBuyMode())) {
      this.audio.buy();
      this.renderLab();
      this.syncHud();
      return true;
    }
    this.audio.error();
    return false;
  }

  updateCircuitInspector(nodeId) {
    const box = $('circuitInspector');
    if (box) box.innerHTML = this.inspectorHtml(nodeId);
    for (const elNode of this.dom.labBody.querySelectorAll('.tree-node')) {
      elNode.classList.toggle('selected', elNode.dataset.id === nodeId);
    }
  }

  renderSkillTree() {
    const g = this.game;
    const mode = g.getBuyMode();
    let buyable = 0;

    // 시안 1:1: 전 노드 상시 표시 — 미해금 노드는 자물쇠·어두운 테두리(안개는 시각 상태로 표현)
    const lines = STARS.filter((n) => n.req && STAR_BY_ID[n.req.id] && TREE_LAYOUT[n.id] && TREE_LAYOUT[n.req.id]).map((n) => {
      const p = TREE_LAYOUT[n.req.id];
      const c = TREE_LAYOUT[n.id];
      const unlocked = starUnlocked(n, g.stars);
      const bought = g.starLevel(n.id) > 0;
      const cls = bought ? 'tline bought' : unlocked ? 'tline open' : 'tline lock';
      const special = n.kind === 'qual' ? ' special' : '';
      const d = `${elbowPath(p[0], p[1], c[0], c[1])}`;
      // 45°/직각 PCB 배선 + 해금된 경로에만 흐르는 에너지 펄스
      const pulse = (bought || unlocked)
        ? `<path class="tpulse${special}" d="${d}" style="animation-delay:${(((n.id.length * 37) % 260) / 100).toFixed(2)}s" />`
        : '';
      return `<path class="${cls}${special}" d="${d}" />${pulse}`;
    }).join('');

    const nodes = STARS.map((n) => {
      const [x, y] = TREE_LAYOUT[n.id] || [TREE_CANVAS_W / 2, TREE_CANVAS_H / 2];
      const lv = g.starLevel(n.id);
      const prev = g.starBuyPreview(n.id, mode);
      const isQual = n.kind === 'qual';
      const isRoot = n.id === 'power';
      const meta = STAR_UI[n.id] || {};
      if (prev.canBuy) buyable++;
      const state = prev.isMax ? 'max' : !prev.unlocked ? 'locked' : prev.canBuy ? 'can-buy' : lv > 0 ? 'bought' : 'poor';
      const sel = this.selectedNodeId === n.id ? 'selected' : '';
      const lit = prev.unlocked || lv > 0;
      const glyph = lit ? n.icon : 'lock';
      const art = lit ? nodeArtHtml(n.id) : '';
      // 노드 하단: 레벨 + 다음 강화 비용 동시 표기 (예: Lv.1/5 · 300G)
      const lvTxt = prev.isMax
        ? `Lv.${n.max} MAX`
        : !prev.unlocked
          ? 'LOCKED'
          : `Lv.${lv}/${n.max} · ${fmt(prev.cost)} G`;

      return `<button class="tree-node ${state} ${sel}${isQual ? ' qual-node' : ''}${isRoot ? ' core-root' : ''}" data-id="${n.id}" style="left:${x}px;top:${y}px" aria-label="${n.kr} — ${lvTxt}" title="${n.kr}">
        <span class="tn-aura" aria-hidden="true"></span>
        <span class="tn-ring" aria-hidden="true"></span>
        <span class="tn-ring2" aria-hidden="true"></span>
        ${lit ? '<span class="tn-orbit" aria-hidden="true"></span>' : ''}
        <span class="tn-glyph${art ? ' has-art' : ''}">${art ? `<i class="tg-halo">${art}</i>${art}` : `<i class="tg-halo">${svgIcon(glyph, 30)}</i>${svgIcon(glyph, 30)}`}</span>
        ${prev.canBuy ? '<span class="tn-badge" aria-hidden="true">▲</span>' : ''}
        <span class="tn-label"><b>${meta.short || n.kr}</b><em class="${state}">${lvTxt}</em></span>
      </button>`;
    }).join('');

    const dps = g.effectiveDps();
    const wPct = Math.round(g.effectiveWeakChance() * 100);
    this.dom.labHint.textContent = `DPS ${fmt(dps.dps)} · 연타 ${dps.hitRate.toFixed(0)}/초 · 치명 ${Math.round(Math.min(1, g.stats.crit) * 100)}% · 약점 ${wPct}% · 구매 가능 ${buyable}개 · 클릭=선택 / 한 번 더 클릭=강화`;
    this.dom.labBody.innerHTML = `
      <div class="circuit-layout">
        <div class="circuit-main">
          <div class="tree-stage radial-stage">
            <span class="ts-corner tl" aria-hidden="true"></span>
            <span class="ts-corner tr" aria-hidden="true"></span>
            <span class="ts-corner bl" aria-hidden="true"></span>
            <span class="ts-corner br" aria-hidden="true"></span>
            <div class="ts-micro tl">DIGITAL TELEMETRY
              <i>LAT 37.28 // GRID 084 LOCKED</i>
              <i>CHANNEL 04 · 12.8 kHz</i>
              <i>NO SYNC ERROR</i>
            </div>
            <div class="ts-micro tr">SCREEN 04</div>
            <div class="ts-micro bl">SYS.CORE // 회로 동기화 · 강화 가능 ${buyable}
              <i>FEED 12-BYPASS ENABLED</i>
              <i>LINKED · 24 MODULES</i>
            </div>
            <div class="ts-micro br">TELEMETRY 00.04
              <i>FEEDBACK LOG · ALL CLEAR</i>
            </div>
            <div class="tree-canvas">
              <svg class="tree-svg" viewBox="0 0 ${TREE_CANVAS_W} ${TREE_CANVAS_H}" aria-hidden="true">${lines}</svg>
              ${nodes}
            </div>
            <div class="tree-mini" role="group" aria-label="회로 보기 · 구매 수량">
              <div class="tree-zoom-group">
                <button class="tree-zoom-btn" data-zoom="out" title="축소">-</button>
                <button class="tree-zoom-btn tree-zoom-val" data-zoom="reset" title="시점 초기화">${Math.round(this.treeView.scale * 100)}%</button>
                <button class="tree-zoom-btn" data-zoom="in" title="확대">+</button>
              </div>
              <span class="tm-sep" aria-hidden="true"></span>
              <div class="buy-mode-group" role="group" aria-label="다중 구매 수량">
                <button class="buy-mode-btn ${mode === 'x1' ? 'on' : ''}" data-mode="x1">x1</button>
                <button class="buy-mode-btn ${mode === 'x10' ? 'on' : ''}" data-mode="x10">x10</button>
                <button class="buy-mode-btn ${mode === 'max' ? 'on' : ''}" data-mode="max">MAX</button>
              </div>
            </div>
          </div>
        </div>
        <aside class="circuit-inspector" id="circuitInspector">${this.inspectorHtml(this.selectedNodeId)}</aside>
      </div>`;
    requestAnimationFrame(() => this.fitTreeCanvas());
  }

  /** 캔버스(1240×640)를 스테이지에 맞춤 — 비율 유지, 노드/라벨 잘림 없음 */
  fitTreeCanvas() {
    const stage = this.dom.labBody.querySelector('.tree-stage');
    this.treeFit = 1;
    if (!stage) { this.applyTreeTransform(); return; }
    const sw = Math.max(320, stage.clientWidth - 26);
    const sh = Math.max(260, stage.clientHeight - 26);
    this.treeFit = Math.min(sw / TREE_CANVAS_W, sh / TREE_CANVAS_H, 1.3);
    this.applyTreeTransform();
  }

  // ── 2) 패턴 탭: 화면 85~90% 2단 전술 워크스테이션 (좌 30% 4스킬 · 우 70% 대형 패드 + 특화 3종)
  renderRuneSkillsTab() {
    const g = this.game;
    const selSk = RUNE_SKILL_BY_ID[this.selectedPatternId] || RUNE_SKILLS[0];
    const selId = selSk.id;
    this.selectedPatternId = selId;
    const selUnlocked = runeSkillUnlocked(selId, g.save);
    const selCost = g.skillStackCost(selId);
    const selCd = g.effectiveRuneCd(selId);
    const powLv = g.patternSpecLevel(selId, 'power');
    const dmgPct = Math.round(selSk.dmgMul * (1 + powLv * (selId === 'star' ? 0.30 : 0.25)) * (selSk.hits || 1) * 100);
    const st = this._padStats;
    const rate = st.tries ? Math.round((st.wins / st.tries) * 100) : 0;
    const lastTxt = st.tries ? `${Math.round(st.last * 100)}%` : '--%';
    const judge = !st.tries ? '대기' : st.last >= 0.7 ? '성공' : st.last >= 0.45 ? '근접' : '실패';
    const judgeCls = !st.tries ? '' : st.last >= 0.7 ? 'ok' : st.last >= 0.45 ? 'near' : 'fail';

    const listHtml = RUNE_SKILLS.map((sk, i) => {
      const open = runeSkillUnlocked(sk.id, g.save);
      const specs = PATTERN_SPECS[sk.id] || [];
      const sumLv = specs.reduce((acc, s) => acc + g.patternSpecLevel(sk.id, s.key), 0);
      return `<button class="pw-skill ${sk.id === selId ? 'on' : ''} ${open ? '' : 'locked'}" data-skill="${sk.id}" aria-pressed="${sk.id === selId}">
        <span class="pw-sk-bar" aria-hidden="true"></span>
        <span class="pw-sk-idx">0${i + 1}</span>
        <span class="pw-sk-ico"><img class="sk-img" src="${sk.icon}?v=${ART_V}" alt="${sk.kr}" draggable="false" /></span>
        <span class="pw-sk-body">
          <em>${sk.tierLabel}</em>
          <b>${sk.key}. ${sk.kr}</b>
          <span>${sk.shapeKr}</span>
          <i>스택 ${g.skillStackCost(sk.id)} · ${g.effectiveRuneCd(sk.id).toFixed(1)}초 · 특화 Lv.${sumLv}</i>
        </span>
        ${open ? '' : `<span class="pw-sk-lock">${svgIcon('lock', 13)} S-${sk.needTrial.replace('trial', '')}</span>`}
      </button>`;
    }).join('');

    const specList = PATTERN_SPECS[selId] || [];
    const specsHtml = specList.map((sp) => {
      const lv = g.patternSpecLevel(selId, sp.key);
      const isMax = lv >= sp.max;
      const cost = g.patternSpecNextCost(selId, sp.key);
      const canUp = g.canUpgradePatternSpec(selId, sp.key);
      return `<div class="pw-spec ${isMax ? 'max' : ''} ${canUp ? 'ready' : ''}">
        <i class="pw-spec-slant" aria-hidden="true"></i>
        <div class="pw-spec-head"><b>${sp.kr}</b><span>Lv.${lv}<em>/${sp.max}</em></span></div>
        <div class="pw-spec-diff">
          <div><em>현재</em><b>${sp.desc(lv)}</b></div>
          <div><em>NEXT</em><b>${isMax ? '—' : sp.desc(lv + 1)}</b></div>
        </div>
        <div class="pw-spec-level"><span>강화도</span><b><i style="width:${Math.round((lv / Math.max(1, sp.max)) * 100)}%"></i></b></div>
        <div class="pw-spec-max">MAX Lv.${sp.max} · ${sp.desc(sp.max)}</div>
        <div class="pw-spec-foot">
          <span class="pw-cost">${isMax ? 'MAX' : `코어 ${fmt(cost)}`}</span>
          <button class="pat-up-btn ${canUp && !isMax ? 'ready' : ''}" data-skill="${selId}" data-spec="${sp.key}" ${(!selUnlocked || isMax || !canUp) ? 'disabled' : ''}>
            ${!selUnlocked ? '시련 해금 필요' : isMax ? 'MAX' : '강화'}
          </button>
        </div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = '에너지 코어 전용 · 우측 대형 패드에서 좌클릭 드래그로 1획 패턴을 직접 그려 판정을 테스트할 수 있습니다';
    this.dom.labBody.innerHTML = `
      <div class="pattern-workstation">
        <div class="pw-left">
          <div class="pw-left-head">
            <span class="pw-k">PATTERN GLYPHS</span>
            <b>패턴 스킬 4단계</b>
          </div>
          <div class="pw-list">${listHtml}</div>
        </div>
        <div class="pw-right">
          <div class="pw-pad">
            <div class="pw-pad-top">
              <span class="pw-k">DRAWING TEST PAD</span>
              <b>${selSk.kr} <em>${selSk.shapeKr}</em></b>
              <span class="pw-pad-eff">${selSk.effectShort}</span>
              <span class="pw-pad-hint">좌클릭 드래그로 한 붓 테스트</span>
            </div>
            <div class="pw-pad-body">
              <div class="pad-canvas-wrap">
                <canvas id="patPadCanvas" class="pad-canvas"></canvas>
                <div id="patPadStatus" class="pad-status">좌클릭 드래그로 직접 그려보기</div>
                <span class="pad-corner tl" aria-hidden="true"></span>
                <span class="pad-corner tr" aria-hidden="true"></span>
                <span class="pad-corner bl" aria-hidden="true"></span>
                <span class="pad-corner br" aria-hidden="true"></span>
              </div>
              <aside class="pw-tel">
                <div class="pt-hero ${judgeCls}">
                  <em>정확도 텔레메트리</em>
                  <b id="patAccNow">${lastTxt}</b>
                  <span id="patAccJudge">${judge}</span>
                </div>
                <div class="pt-rows">
                  <div><span>판정 성공률</span><b id="patRate">${st.tries ? `${rate}%` : '--'}</b></div>
                  <div><span>시도 / 성공</span><b id="patTry">${st.tries} / ${st.wins}</b></div>
                  <div><span>최고 정확도</span><b id="patBest">${st.best ? `${Math.round(st.best * 100)}%` : '--'}</b></div>
                </div>
                <div class="pt-guide">
                  <em>INPUT GUIDE</em>
                  <div><i>01</i><span>끊지 않고 한 붓으로 그리기</span></div>
                  <div><i>02</i><span>패드 높이의 60% 이상 크기</span></div>
                  <div><i>03</i><span>시작·끝 방향은 자유</span></div>
                </div>
                <div class="pt-spec">
                  <em>SKILL SPEC</em>
                  <div><span>총 배율</span><b>${fmt(dmgPct)}%</b></div>
                  <div><span>참격 스택</span><b>${selCost}</b></div>
                  <div><span>개별 쿨타임</span><b>${selCd.toFixed(1)}초</b></div>
                  <div><span>판정 상태</span><b class="${selUnlocked ? 'on' : 'off'}">${selUnlocked ? '활성화' : `S-${selSk.needTrial.replace('trial', '')} 시련 필요`}</b></div>
                </div>
              </aside>
            </div>
          </div>
          <div class="pw-specs-grid">${specsHtml}</div>
        </div>
      </div>`;

    this.resizePatternPad();
    this.drawPatternPad();
  }

  /** 패드 캔버스를 CSS 픽셀 × DPR 로 재조정 (대형 워크스테이션 대응) */
  resizePatternPad() {
    const cv = $('patPadCanvas');
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
  }


  evaluatePatternPad() {
    const st = $('patPadStatus');
    const pts = this._padPts;
    if (!pts || pts.length < 4) {
      this._padPts = [];
      return;
    }
    const res = recognizeGesture(pts, this.selectedPatternId);
    const pct = Math.round(Math.max(0, Math.min(1, res.score || 0)) * 100);
    const stats = this._padStats;
    stats.tries += 1;
    stats.last = Math.max(0, Math.min(1, res.score || 0));
    stats.sum += stats.last;
    stats.best = Math.max(stats.best, stats.last);
    if (res.matched) stats.wins += 1;
    this.updatePadTelemetry();
    if (res.matched) {
      this.audio.buy();
      this._padFlash = { type: 'ok', t: 1.2 };
      if (st) {
        st.textContent = `패턴 인식 성공! (${pct}%)`;
        st.className = 'pad-status ok';
      }
    } else {
      this.audio.error();
      this._padFlash = { type: 'fail', t: 1.0 };
      if (st) {
        st.textContent = `판정 실패 — 정확도 ${pct}% · 조금 더 크게 한 붓으로 그려보세요`;
        st.className = 'pad-status fail';
      }
    }
    this.drawPatternPad();
  }

  updatePadTelemetry() {
    const s = this._padStats;
    const acc = document.getElementById('patAccNow');
    const judge = document.getElementById('patAccJudge');
    const rate = document.getElementById('patRate');
    const tryEl = document.getElementById('patTry');
    const best = document.getElementById('patBest');
    const pct = Math.round(s.last * 100);
    if (acc) acc.textContent = s.tries ? `${pct}%` : '--%';
    if (judge) {
      judge.textContent = !s.tries ? '대기' : s.last >= 0.7 ? '성공' : s.last >= 0.45 ? '근접' : '실패';
      const hero = judge.closest('.pt-hero');
      if (hero) hero.className = `pt-hero ${!s.tries ? '' : s.last >= 0.7 ? 'ok' : s.last >= 0.45 ? 'near' : 'fail'}`;
    }
    if (rate) rate.textContent = s.tries ? `${Math.round((s.wins / s.tries) * 100)}%` : '--';
    if (tryEl) tryEl.textContent = `${s.tries} / ${s.wins}`;
    if (best) best.textContent = s.best ? `${Math.round(s.best * 100)}%` : '--';
  }

  drawPatternPad() {
    const cv = $('patPadCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = w * 0.5, cy = h * 0.47;
    const sk = RUNE_SKILL_BY_ID[this.selectedPatternId] || RUNE_SKILLS[0];
    const demo = PATTERN_DEMO_PTS[sk.id] || PATTERN_DEMO_PTS.circle;
    const R = Math.min(w * 0.44, h * 0.46);

    ctx.clearRect(0, 0, w, h);

    // 배경 격자 (소격자 + 대격자 + 중앙 레티클)
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
    for (let x = 24; x < w; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 24; y < h; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.11)';
    for (let x = 120; x < w; x += 120) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 120; y < h; y += 120) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, TAU); ctx.stroke();

    // 1) 반투명 가이드 실루엣
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(143, 166, 188, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    demo.forEach((p, i) => {
      const px = cx + p.x * R, py = cy + p.y * R;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // 2) 실시간 빛나는 1획 시연 궤적 (유저가 직접 그리지 않을 때 반복 시연)
    if (!this._padDrawing) {
      const prog = Math.min(1, (this._padDemoT % 2.6) / 1.9);
      const endIdx = Math.max(1, Math.floor(prog * (demo.length - 1)));
      const grd = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      grd.addColorStop(0, sk.color || '#00e5ff');
      grd.addColorStop(1, '#ff6a00');
      ctx.strokeStyle = grd;
      ctx.shadowColor = sk.color || '#00e5ff';
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(3, w * 0.0042);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= endIdx; i++) {
        const px = cx + demo[i].x * R, py = cy + demo[i].y * R;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const p0 = demo[0], head = demo[endIdx];
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath(); ctx.arc(cx + p0.x * R, cy + p0.y * R, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = sk.color || '#00e5ff';
      ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(cx + head.x * R, cy + head.y * R, 6, 0, TAU); ctx.fill();
    }

    // 3) 유저가 직접 그린 궤적 (Try It) — 좌표는 CSS 픽셀 그대로
    if (this._padPts.length >= 2) {
      const strokeCol = this._padFlash.type === 'ok' ? '#00e5ff'
        : this._padFlash.type === 'fail' ? '#ff2a4b' : '#ffb020';
      ctx.strokeStyle = strokeCol;
      ctx.shadowColor = strokeCol;
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(4, w * 0.0052);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      this._padPts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      const last = this._padPts[this._padPts.length - 1];
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(last.x, last.y, 4.5, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.shadowBlur = 0;
  }

  // ── 3) 오파츠 격납고 & 추출 — 시안 1:1 (활동 장착 포트 · 6×2 랙 · 우측 인스펙터 · 추출 오버레이)
  renderRelics() {
    const g = this.game;
    const slots = relicSlots(g.save);
    const cost = g.relicNextCost();
    const baseCost = relicDrawCost(g.save, 0);
    const hasDiscount = baseCost > cost;
    const slotCost = relicSlotExpandCost(g.save);
    const canExpand = Number.isFinite(slotCost) && g.save.cores >= slotCost;
    const draft = Array.isArray(g.save.relicDraft) && g.save.relicDraft.length ? g.save.relicDraft : null;
    const maxCopies = RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1];
    const allMax = RELICS.every((r) => g.relicCopies(r.id) >= maxCopies);
    const drawable = !draft && !allMax && g.save.cores >= cost;
    const owned = g.ownedRelicIds();

    // 선택 유지 — 없거나 미보유면 장착 1번 → 보유 1번
    if (!this.selectedRelicId || g.relicCopies(this.selectedRelicId) <= 0) {
      this.selectedRelicId = g.save.equipped[0] || owned[0] || null;
    }
    if (this.selectedRelicId && g.save.equipped.includes(this.selectedRelicId)) {
      this.selectedBayIdx = g.save.equipped.indexOf(this.selectedRelicId);
    }

    // ── 좌측 상단: 활동 장착 포트 (팔각) — 3개 가로 배치, 확장분은 다음 행
    // 3개 활동 포트 + 확장 가능할 때 잠긴 다음 포트 1개를 함께 보여준다
    const bayCount = Math.min(6, Math.max(3, slots + (Number.isFinite(slotCost) ? 1 : 0)));
    const bays = Array.from({ length: bayCount }, (_, idx) => {
      if (idx >= slots) {
        return `<button class="rv-bay locked" data-slot="${idx}" aria-label="잠긴 장착 포트 ${idx + 1} — 슬롯 확장">
          <span class="bay-oct"><span class="bay-inner">
            <span class="bay-lock">${svgIcon('lock', 30)}</span>
            <span class="bay-lock-txt">확장 ${Number.isFinite(slotCost) ? fmt(slotCost) : '—'} 코어</span>
          </span></span>
        </button>`;
      }
      const rid = g.save.equipped[idx];
      const r = rid ? RELIC_BY_ID[rid] : null;
      const sel = this.selectedBayIdx === idx ? 'sel' : '';
      if (r) {
        const meta = relicGroupMeta(r);
        return `<button class="rv-bay filled ${sel}" data-slot="${idx}" style="--grp:${meta.color}" aria-label="${r.kr} 장착 포트">
          <span class="bay-oct"><span class="bay-inner">
            <img class="bay-art" src="${r.cut || r.icon}?v=${ART_V}" alt="${r.kr}" draggable="false" />
          </span></span>
          <span class="bay-name">${r.kr}</span>
          <span class="bay-lv">Lv.${Math.max(1, relicLevelFromCopies(g.relicCopies(r.id)))}</span>
        </button>`;
      }
      return `<button class="rv-bay empty ${sel}" data-slot="${idx}" aria-label="빈 장착 포트 ${idx + 1}">
        <span class="bay-oct"><span class="bay-inner">
          <span class="bay-empty-ico">${svgIcon('relic', 30)}</span>
          <span class="bay-lock-txt">PORT ${idx + 1} — 비어 있음</span>
        </span></span>
        <span class="bay-name">빈 포트 ${idx + 1}</span>
      </button>`;
    }).join('');

    // ── 좌측 하단: 오파츠 격납고 6×2 = 12칸 상시 표시
    const rackCards = RELICS.map((r) => {
      const copies = g.relicCopies(r.id);
      const meta = relicGroupMeta(r);
      const grp = relicGroupOf(r);
      if (copies <= 0) {
        return `<button class="rv-card g-${grp} locked" data-id="${r.id}" style="--grp:${meta.color}" aria-label="미보유 오파츠 칸">
          <span class="rc-wire">${svgIcon(r.glyph, 44)}</span>
          <span class="rc-lock">${svgIcon('lock', 18)}</span>
          <span class="rc-name">미획득</span>
        </button>`;
      }
      const lv = relicLevelFromCopies(copies);
      const nextNeed = relicNextThreshold(copies);
      const progPct = nextNeed ? Math.min(100, Math.round((copies / nextNeed) * 100)) : 100;
      const on = g.save.equipped.includes(r.id);
      const sel = this.selectedRelicId === r.id ? 'sel' : '';
      const stars = Array.from({ length: 5 }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<button class="rv-card g-${grp} ${sel} ${on ? 'equipped' : ''}" data-id="${r.id}" style="--grp:${meta.color}" aria-label="${r.kr} Lv.${lv}">
        <span class="rc-lv">Lv.${lv}</span>
        ${on ? '<span class="rc-on">장착</span>' : ''}
        <span class="rc-wire">${svgIcon(r.glyph, 44)}</span>
        <span class="rc-name">${r.kr}</span>
        <span class="rc-meta" aria-hidden="true"><span class="rc-stars">${stars}</span><span class="rc-prog"><i style="width:${progPct}%"></i></span></span>
      </button>`;
    }).join('');

    // ── 우측: 인스펙터 & 추출 콘솔
    const sel = this.selectedRelicId ? RELIC_BY_ID[this.selectedRelicId] : null;
    const copies = sel ? g.relicCopies(sel.id) : 0;
    const lv = sel ? Math.max(1, relicLevelFromCopies(copies)) : 1;
    const nextNeed = sel ? relicNextThreshold(copies) : null;
    const equipped = sel ? g.save.equipped.includes(sel.id) : false;
    const slotsFull = g.save.equipped.length >= slots;
    const actMode = equipped ? 'unequip' : slotsFull ? 'swap' : 'equip';
    const meta = sel ? relicGroupMeta(sel) : RELIC_GROUP_META.tact;
    const copyPct = nextNeed ? Math.min(100, Math.round((copies / nextNeed) * 100)) : 100;
    const actLabel = actMode === 'unequip' ? '장착 중' : actMode === 'swap' ? '교체' : '장착';
    const actHover = actMode === 'unequip' ? '장착 해제' : actMode === 'swap' ? '교체 장착' : '장착';
    const costMarkup = hasDiscount
      ? `<s class="strike-cost">${fmt(baseCost)}</s>${fmt(cost)} 코어`
      : `${fmt(cost)} 코어`;

    const inspector = sel
      ? `<div class="rv-insp-body" style="--grp:${meta.color}">
          <div class="rv-preview">
            <img src="${sel.cut || sel.icon}?v=${ART_V}" alt="${sel.kr}" draggable="false" />
            <span class="rv-glow" aria-hidden="true"></span>
          </div>
          <div class="rv-name-wrap">
            <span class="rv-group">${meta.kr} 계열 · ${meta.en}</span>
            <h3>${sel.kr} <em>Lv.${lv}</em></h3>
            <span class="rv-copies">${copies}장 보유${nextNeed ? ` · 다음 Lv.${lv + 1}까지 ${nextNeed}장` : ' · MAX'}</span>
            <span class="rv-prog" aria-hidden="true"><i style="width:${copyPct}%"></i></span>
          </div>
          <div class="rv-stats">
            <div class="rv-stat"><span>핵심 효과</span><b>${sel.effect(lv)}</b></div>
            <div class="rv-stat demerit"><span>제약</span><b>${sel.demerit(lv)}</b></div>
            <div class="rv-stat"><span>장착 상태</span><b class="${equipped ? 'on' : ''}">${equipped ? `장착 중 · 포트 ${g.save.equipped.indexOf(sel.id) + 1}` : '미장착'}</b></div>
          </div>
          <button class="rv-act ${actMode}" data-act="${actMode}" data-id="${sel.id}">
            <span class="act-a">${actLabel}</span>
            <span class="act-b">${actHover}</span>
          </button>
        </div>`
      : `<div class="rv-insp-empty">
          <span class="rv-empty-ico">${svgIcon('relic', 42)}</span>
          <b>${owned.length ? '왼쪽에서 오파츠를 고르세요' : '아직 오파츠가 없습니다'}</b>
          <span>${owned.length ? '효과를 확인하고 장착할 수 있습니다.' : g.save.cores >= cost ? `코어 ${fmt(cost)}개로 아래에서 첫 오파츠를 추출하세요.` : `첫 추출까지 코어 ${fmt(cost - g.save.cores)}개 더 필요합니다. 보스를 부수면 모입니다.`}</span>
        </div>`;

    this.dom.labHint.textContent = `보유 ${owned.length}종 / 12종 · 장착 ${g.save.equipped.length}/${slots}포트 · 추출 #${g.save.relicDraws || 0}`;
    this.dom.labBody.innerHTML = `
      <div class="relics-vault">
        <div class="rv-main">
          <section class="rv-bays">
            <header class="rv-sec-head">
              <h3>활동 장착 장치 <em>ACTIVE EQUIPPED BAY</em></h3>
              <button id="btnSlotExpand" class="slot-expand-btn" ${canExpand ? '' : 'disabled'}>
                ${Number.isFinite(slotCost) ? `+ 슬롯 확장 · ${fmt(slotCost)} 코어` : '포트 MAX'}
              </button>
            </header>
            <div class="rv-bay-row" style="--bays:${bayCount}">${bays}</div>
          </section>
          <section class="rv-rack">
            <header class="rv-sec-head"><h3>오파츠 격납고</h3></header>
            <div class="rv-rack-grid">${rackCards}</div>
          </section>
        </div>
        <aside class="rv-inspector">
          <div class="rv-hazard top" aria-hidden="true"></div>
          ${inspector}
          <div class="rv-extract">
            <button id="btnDraw" class="rv-draw-btn" ${drawable ? '' : 'disabled'}>
              <span class="rx-main">${draft ? '추출 결과 선택 대기 중' : allMax ? '모든 오파츠 MAX' : '오파츠 추출'}</span>
              <span class="rx-sub">${draft ? '아래 3장 중 1장을 선택하세요' : `${costMarkup} · 추출 #${g.save.relicDraws || 0}`}</span>
            </button>
          </div>
          <div class="rv-hazard bot" aria-hidden="true"></div>
        </aside>
      </div>`;

    this.renderDraftOverlay(draft);
  }

  /** 오파츠 3택 추출 오버레이 — 챔퍼 다크 스틸 카드 순차 등장 (0 / 220 / 440ms) */
  renderDraftOverlay(draft) {
    const host = this.dom.lab;
    if (!host) return;
    let ov = host.querySelector('#relicDraftOverlay');
    if (!draft || !draft.length) {
      if (ov) ov.remove();
      return;
    }
    const html = this.draftOverlayHtml(draft);
    if (!ov) {
      ov = el('div', 'rx-overlay');
      ov.id = 'relicDraftOverlay';
      host.appendChild(ov);
    }
    ov.innerHTML = html;
  }

  isDraftOpen() {
    return !!(this.dom.lab && this.dom.lab.querySelector('#relicDraftOverlay'));
  }

  draftOverlayHtml(draft) {
    const g = this.game;
    const cards = draft.map((id, i) => {
      const r = RELIC_BY_ID[id];
      if (!r) return '';
      const meta = relicGroupMeta(r);
      const curC = g.relicCopies(id);
      const curLv = relicLevelFromCopies(curC);
      const nextLv = relicLevelFromCopies(curC + 1);
      const isLevelUp = curLv >= 1 && nextLv > curLv;
      const tag = curC === 0 ? '신규 오파츠' : isLevelUp ? `승급 Lv.${curLv} → Lv.${nextLv}` : `중복 +1 · ${curC + 1}장`;
      const showLv = Math.max(1, nextLv);
      return `<article class="rx-card" data-id="${r.id}" tabindex="0" style="--grp:${meta.color};--i:${i}">
        <span class="rx-chamfer" aria-hidden="true"></span>
        <div class="rx-art"><img src="${r.cut || r.icon}?v=${ART_V}" alt="${r.kr}" draggable="false" /></div>
        <div class="rx-head">
          <span class="rx-tag ${isLevelUp || curC === 0 ? 'up' : ''}">${tag}</span>
          <h3>${r.kr}</h3>
          <span class="rx-lv">Lv.${showLv} · ${meta.kr} 계열</span>
        </div>
        <p class="rx-desc">${r.effect(showLv)}</p>
        <p class="rx-demerit">${svgIcon('warn', 12)} ${r.demerit(showLv)}</p>
        <button class="rx-pick" data-id="${r.id}">선택</button>
      </article>`;
    }).join('');
    return `<div class="rx-dim" aria-hidden="true"></div>
      <div class="rx-panel">
        <header class="rx-top">
          <span class="rx-k">ARTIFACT EXTRACTION</span>
          <h2>오파츠 추출 결과 <em>3종 중 1종 선택</em></h2>
          <p>선택한 오파츠는 격납고에 즉시 등록됩니다 · 중복 획득 시 레벨이 상승합니다</p>
        </header>
        <div class="rx-cards">${cards}</div>
        <footer class="rx-foot">추출 #${g.save.relicDraws || 0} · 이미 소모된 코어는 선택과 무관하게 반환되지 않습니다</footer>
      </div>`;
  }

  relicTipHtml(r, copies, equipped) {
    const lv = Math.max(1, relicLevelFromCopies(copies));
    const nextNeed = relicNextThreshold(copies);
    const eff = r.effect(lv);
    // #8: 초과 피해 전이 1줄 설명 자동 첨부
    const carryPct = Math.round((this.game.stats.overkillRatio || BALANCE.overkillRatioBase) * 100);
    const carryNote = eff.includes('초과 피해 전이')
      ? `<div class="t-next">초과 피해 전이: 처치 후 남는 초과 피해의 ${carryPct}%를 다음 섹터로 전달</div>`
      : '';
    return `
      <div class="t-name">${r.kr} <span style="color:var(--cyan)">Lv.${lv}</span></div>
      <div class="t-role">${equipped ? '장착 중 · 클릭 해제' : '보유 중 · 클릭 장착'} · ${copies}장${nextNeed ? ` (다음 ${nextNeed}장)` : ' (MAX)'}</div>
      <div class="t-now">${svgIcon('core', 13)} ${eff}</div>
      ${carryNote}
      <div class="t-cost no">${svgIcon('warn', 13)} ${r.demerit(lv)}</div>`;
  }

  // ── 4) 프로토콜 초기화 SF 격리 제어 콘솔 (#11 UI)
  renderRebirth() {
    const g = this.game;
    const canRb = g.canRebirth();
    const gain = g.rebirthPrestigeBonus();
    const cyclePeak = g.cyclePeak();
    const rpInfo = nextRpSectorInfo(cyclePeak);
    const brColor = Object.fromEntries(PRESTIGE_BRANCHES.map((b) => [b.id, b.color]));

    // 초기화 탭은 잠금이어도 항상 열린다 — 미달 시 개방 조건·진행도를 배너로 보여준다
    const open = this.tabInfo('rebirth').open;
    const reachSec = Math.max(g.round || 0, (g.save.best && g.save.best.round) || 0);
    const needSec = BASE.rebirthUnlock;
    const needPct = Math.max(0, Math.min(100, Math.round((reachSec / Math.max(1, needSec)) * 100)));
    const lockBanner = open ? '' : `
        <div class="rb-lock-banner" role="status">
          <span class="rb-lock-ico">${svgIcon('lock', 26)}</span>
          <div>
            <b>프로토콜 초기화 — 잠금</b>
            <span class="rb-need">개방 조건: <em>S-${padSec(needSec)}</em> 대격벽 도달 · 현재 최고 <em>S-${padSec(reachSec)}</em> — 조건 미달이어도 특성·RP 진행도를 여기서 확인할 수 있습니다.</span>
          </div>
          <div class="rb-lock-prog">
            <i style="--p:${needPct}%"></i>
            <b>${needPct}% · ${Math.max(0, needSec - reachSec)}섹터 남음</b>
          </div>
        </div>`;

    const cardsHtml = PRESTIGE_TRAITS.map((tr) => {
      const lv = g.prestigeTraitLevel(tr.id);
      const maxed = lv >= tr.max;
      const unlocked = prestigeTraitUnlocked(tr, g.save.prestigeTraits);
      const cost = prestigeTraitCost(tr, lv);
      const canBuy = unlocked && !maxed && (g.save.prestige || 0) >= cost;
      const cls = maxed ? 'max' : !unlocked ? 'locked' : canBuy ? 'can-buy' : 'poor';
      const reqName = tr.req ? `${PRESTIGE_TRAIT_BY_ID[tr.req.id].kr} Lv.${tr.req.lv}` : '';
      const diffLine = !unlocked
        ? `잠금 · ${reqName} 필요`
        : maxed
          ? tr.desc(lv)
          : lv > 0
            ? `${tr.desc(lv)} → ${tr.desc(lv + 1)}`
            : `Lv.1 · ${tr.desc(1)}`;

      return `<button class="rp-card ${cls}" style="--br:${brColor[tr.branch] || '#00e5ff'}" data-id="${tr.id}">
        <div class="rp-card-top">
          <b>${unlocked ? tr.kr : `${svgIcon('lock', 13)} ${tr.kr}`}</b>
          <span>Lv.${lv}/${tr.max}</span>
        </div>
        <div class="rp-card-diff">${diffLine}</div>
        <div class="rp-card-foot">${maxed ? 'MAX' : !unlocked ? '잠김' : `${fmt(cost)} RP`}</div>
      </button>`;
    }).join('');

    const gaugeLabel = cyclePeak < BASE.rebirthUnlock
      ? `초기화 해금(S-${padSec(rpInfo.nextSector)})까지 ${rpInfo.remainSectors}섹터`
      : `다음 섹터(S-${padSec(rpInfo.nextSector)}) 도달 시 +${fmt(rpInfo.nextRp)} RP`;
    const gaugePct = Math.round(rpInfo.progressFrac * 100);

    this.dom.labHint.textContent = `프로토콜 초기화 ${g.save.rebirths || 0}회 · 보유 ${fmt(g.save.prestige)} RP · 이번 사이클 최고 S-${padSec(cyclePeak)}`;
    const totalRp = g.save.totalPrestige || g.save.prestige || 0;
    this.dom.labBody.innerHTML = `
      <div class="rebirth-wrap">${lockBanner}
        <div class="rb-overview" aria-label="프로토콜 누적 계기">
          <div class="rbo-cell">
            <em>PROTOCOL CYCLES</em>
            <b>${g.save.rebirths || 0}</b>
            <span>누적 초기화</span>
          </div>
          <div class="rbo-cell">
            <em>CYCLE PEAK</em>
            <b>S-${padSec(cyclePeak)}</b>
            <span>이번 사이클 최고 섹터</span>
          </div>
          <div class="rbo-cell">
            <em>TOTAL PRESTIGE</em>
            <b>${fmt(totalRp)}</b>
            <span>누적 환생 포인트</span>
          </div>
          <div class="rbo-cell">
            <em>NEXT RP SECTOR</em>
            <b>S-${padSec(rpInfo.nextSector)}</b>
            <span>도달 시 +${fmt(rpInfo.nextRp)} RP</span>
          </div>
        </div>
        <div class="rp-console-head">
          <div class="rp-readout">
            <span>현재 획득 예정 RP (사이클 최고 S-${padSec(cyclePeak)})</span>
            <b>+${fmt(gain)} RP</b>
          </div>
          <div class="rp-gauge-box">
            <div class="rp-gauge-top">
              <span>${gaugeLabel}</span>
              <b>${gaugePct}%</b>
            </div>
            <div class="rp-gauge-track"><div class="rp-gauge-fill" style="width:${gaugePct}%"></div></div>
          </div>
          <button id="btnRebirth" class="rb-btn" ${canRb ? '' : 'disabled'}>
            <img src="${ASSETS.currency.prestige}" alt="" />
            ${g.activeTrial ? '시련 중 불가' : canRb ? `초기화 (+${fmt(gain)} RP)` : `S-${padSec(BASE.rebirthUnlock)} 돌파 필요`}
          </button>
        </div>
        <div class="rp-console-grid">${cardsHtml}</div>
      </div>`;
  }

  renderTrials() {
    const g = this.game;
    const cleared = g.save.trialsCleared || [];

    const cards = TRIALS.map((tr) => {
      const done = cleared.includes(tr.id);
      const ready = !done && trialCanChallenge(tr, g.save, g.round);
      const prevMissing = tr.prevTrial && !cleared.includes(tr.prevTrial);
      const sk = tr.unlockSkill ? RUNE_SKILL_BY_ID[tr.unlockSkill] : null;
      const cls = done ? 'done' : ready ? 'ready' : 'locked';
      const needTxt = prevMissing
        ? `S-${padSec(TRIAL_BY_ID[tr.prevTrial].round)} 시련 먼저 필요`
        : `S-${padSec(tr.round)} 도달 필요`;
      return `<div class="trial-card ${cls}">
        <div class="tr-bg" style="background-image:url('${tr.bg}')"></div>
        <div class="tr-content">
          <div class="tr-head">
            <span class="tr-r">SECTOR ${padSec(tr.round)} 격벽 시험</span>
            <span class="tr-state ${cls}">${done ? '격파 완료' : ready ? '도전 가능' : needTxt}</span>
          </div>
          <h3>${tr.kr}</h3>
          <p class="tr-sub">${tr.sub}</p>
          <div class="tr-gimmick">${svgIcon('warn', 13)} ${tr.gimmickDesc}</div>
          <div class="tr-rewards">
            <span>해금: <b>${tr.unlockChapter}</b>${sk ? ` + <b>${sk.kr}</b>` : ''}</span>
            <span>보상: 코어 +${tr.rewardCores} · +${tr.rewardPrestige} RP</span>
          </div>
          <button class="trial-go-btn" data-trial="${tr.id}" ${ready ? '' : 'disabled'}>
            ${done ? '격파 완료' : ready ? '격벽 시련 투입' : needTxt}
          </button>
        </div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = `격벽 시련 ${cleared.length} / ${TRIALS.length} · 일반 섹터 무제한 진행`;
    this.dom.labBody.innerHTML = `<div class="trials-grid">${cards}</div>`;
  }

  // ── 6) 라이브 타이틀 메타 (#15: 기록 없을 시 SECTOR 00 숨김)
  renderTitleMeta() {
    const g = this.game;
    this.dom.titleWallet.textContent = `UPGRADES · 자금 ${fmt(g.gold)}`;
    if (this.dom.titleGold) this.dom.titleGold.textContent = fmt(g.gold);
    if (this.dom.titleCores) this.dom.titleCores.textContent = fmt(g.save.cores);
    if (this.dom.titleRp) this.dom.titleRp.textContent = fmt(g.save.prestige || 0);
    const bestR = g.save.best.round || 0;
    if (bestR <= 0) {
      this.dom.titleRecord.classList.remove('hidden');
      this.dom.titleRecord.textContent = '최대 진입 기록 (MAX DEPTH): SECTOR 00';
    } else {
      this.dom.titleRecord.classList.remove('hidden');
      this.dom.titleRecord.textContent = `최대 진입 기록 (MAX DEPTH): SECTOR ${padSec(bestR)} // 초기화 ${g.save.rebirths || 0}회 // 시련 ${g.save.trialsCleared.length}/4`;
    }
  }

  openCodex() {
    this.dom.title.classList.add('hidden');
    this.dom.codex.classList.remove('hidden');
    const s = this.game.save;
    this.dom.codexSum.innerHTML = `
      <div><span>최고 섹터</span><b>${s.best.round > 0 ? `S-${padSec(s.best.round)}` : '미탐사'}</b></div>
      <div><span>총 해체</span><b>${fmt(s.totalKills || 0)}</b></div>
      <div><span>최대 오버킬</span><b>${s.best.overkill || 0}연쇄</b></div>
      <div><span>초기화 횟수</span><b>${s.rebirths || 0}회</b></div>
      <div><span>누적 피해</span><b>${fmt(s.totalDamage || 0)}</b></div>`;

    const chCards = CHAPTERS.map((ch) => {
      const open = !ch.needTrial || (s.trialsCleared || []).includes(ch.needTrial);
      return `<div class="codex-ch-card ${open ? '' : 'locked'}">
        <div class="cc-thumb" style="background-image:url('${ch.bg}')"></div>
        <b>${ch.kr} (S-${padSec(ch.from)}~${ch.to > 99 ? '∞' : padSec(ch.to)})</b>
        <span>${ch.fxTitle}: ${ch.fxDesc}</span>
      </div>`;
    }).join('');

    const mileCards = MILESTONES.map((m) => {
      const got = !!(s.milestones && s.milestones[m.id]);
      return `<div class="mile-cell ${got ? 'got' : ''}"><span>${svgIcon(got ? 'check' : 'lock', 14)}</span><b>${m.kr}</b><em>${m.desc}</em></div>`;
    }).join('');

    this.dom.codexBody.innerHTML = `
      <section class="codex-sec"><h3>5개 격리실 · 환경 간섭</h3><div class="codex-ch-grid">${chCards}</div></section>
      <section class="codex-sec"><h3>이정표 <span>${Object.keys(s.milestones || {}).length} / ${MILESTONES.length}</span></h3><div class="mile-cells">${mileCards}</div></section>`;
  }

  closeCodex() {
    this.dom.codex.classList.add('hidden');
    this.dom.title.classList.remove('hidden');
  }
  isCodexOpen() { return !this.dom.codex.classList.contains('hidden'); }
  isSettingsOpen() { return !this.dom.pause.classList.contains('hidden'); }

  openPause() {
    const inRun = this.game.mode === 'run' || this.game.mode === 'break';
    if (inRun) this.game.paused = true;
    this.dom.pauseTitle.textContent = inRun ? '일시 정지 · 시스템 설정' : '시스템 설정 · 세이브 관리';
    this.dom.btnResumeText.textContent = inRun ? '작업 계속' : '닫기';
    this.dom.btnQuit.classList.toggle('hidden', !inRun);
    if (this.dom.btnToggleDev) {
      this.dom.btnToggleDev.classList.toggle('hidden', !isDevAllowed());
    }
    this.disarmHardReset();
    this.syncToggles();
    this.dom.pause.classList.remove('hidden');
  }
  togglePause() {
    if (this.isSettingsOpen()) this.closePause();
    else this.openPause();
  }
  closePause() {
    this.disarmHardReset();
    if (this.game.mode === 'run' || this.game.mode === 'break') this.game.paused = false;
    this.dom.pause.classList.add('hidden');
  }

  // ── 7) 슬림 설정 동기화 (스피커 SVG 음소거 아이콘 통합 · #17)
  syncToggles() {
    const s = this.game.save;
    const st = this.game.getSettings();
    this.dom.btnShake.textContent = st.shake ? '화면 흔들림 · 켜짐' : '화면 흔들림 · 꺼짐';
    this.dom.btnShake.classList.toggle('on', !!st.shake);
    this.dom.btnReduce.textContent = st.lowFx ? 'Low FX · 켜짐' : 'Low FX · 꺼짐';
    this.dom.btnReduce.classList.toggle('on', !!st.lowFx);
    this.dom.btnDmgNums.textContent = st.showDmgNums ? '데미지 숫자 · 켜짐' : '데미지 숫자 · 꺼짐';
    this.dom.btnDmgNums.classList.toggle('on', !!st.showDmgNums);
    this.dom.btnSound.innerHTML = svgIcon(s.muted ? 'volumeOff' : 'volumeOn', 16);
    this.dom.btnSound.classList.toggle('muted', !!s.muted);
    this.dom.btnSound.title = s.muted ? '음소거 해제' : '전체 음소거';
    this.dom.rngSfx.value = String(st.sfxVol);
    this.dom.valSfx.textContent = `${st.sfxVol}%`;
    this.dom.rngBgm.value = String(st.bgmVol);
    this.dom.valBgm.textContent = `${st.bgmVol}%`;
  }

  showBanner(main, sub = '', ms = 420) {
    this.dom.bannerMain.textContent = main;
    this.dom.bannerSub.textContent = sub;
    this.dom.banner.classList.remove('hidden');
    if (this.dom.hud) this.dom.hud.classList.add('banner-on');
    this.bannerT = Math.min(ms, 1000) / 1000;
  }
  showTrialToast(msg, ms = 1500) {
    if (!this.dom.trialToast) return;
    this.dom.trialToast.textContent = msg;
    this.dom.trialToast.classList.remove('hidden');
    this.trialToastT = ms / 1000;
  }
  toast(msg, ms = 1400) {
    this.dom.toast.textContent = msg;
    this.dom.toast.classList.remove('hidden');
    this.toastT = ms / 1000;
  }
  bigToast(main, sub, ms = 2400) {
    this.dom.bigToastMain.textContent = main;
    this.dom.bigToastSub.textContent = sub;
    this.dom.bigToast.classList.remove('hidden');
    this.bigToastT = ms / 1000;
  }

  triggerBossSlice(ms = 210) {
    const s = this.game && this.game.save && this.game.save.settings;
    if (s && (s.lowFx || s.shake === false)) return;
    const elFx = this.dom.bossSliceFx;
    if (!elFx) return;
    elFx.classList.add('hidden');
    void elFx.offsetWidth;
    elFx.classList.remove('hidden');
    this._sliceT = ms / 1000;
  }

  triggerCctvGlitch(ms = 55) {
    const s = this.game && this.game.save && this.game.save.settings;
    if (s && (s.lowFx || s.shake === false)) return;
    if (!this.dom.app) return;
    this.dom.app.classList.remove('cctv-glitch');
    void this.dom.app.offsetWidth;
    this.dom.app.classList.add('cctv-glitch');
    this._glitchT = ms / 1000;
  }

  onEvents(events) {
    const t = this.game && this.game.target;
    const maxHp = t ? Math.max(1, t.maxHp || 1) : 1;
    const unstable = this.game && (this.game.round % 5 === 0 || this.game.round >= 15);
    for (const ev of events) {
      if (ev.type === 'tutorialUnfreeze') {
        this.toast('절단 확인 · 격리 타이머 정상 가동', 1400);
      } else if (ev.type === 'orbitBreak') {
        this.toast('공전 보호 노드 파괴 · 스킬 충전 +2', 1100);
      } else if (ev.type === 'guideCut') {
        this.toast('가이드라인 일섬 · 3.0x 치명 절단!', 1200);
      } else if (ev.type === 'overkill' && (ev.chain || 0) >= 2) {
        this.triggerBossSlice(210);
      } else if (ev.type === 'hit' && ev.dmg >= maxHp * BALANCE.uiSliceHpMult) {
        this.triggerBossSlice(210);
      } else if ((ev.type === 'break' || ev.type === 'stage') && unstable) {
        this.triggerCctvGlitch(55);
      }
      if (ev.type === 'roundStart') {
        const tier = tierForRound(ev.round);
        if (!ev.overkillSlide) {
          if (ev.wall) this.showBanner(`SECTOR ${padSec(ev.round)} 대격벽`, tier.kr, 1000);
          else if (ev.round % 5 === 0) this.showBanner(`SECTOR ${padSec(ev.round)} 소격벽`, tier.kr, 1000);
          else if (ev.round % 10 === 1 && ev.round > 1) this.showBanner(ev.chapter.kr, ev.chapter.fxDesc, 1000);
        }
      } else if (ev.type === 'tutorialRune') {
        if (!events.some((e) => e.type === 'tutorialUnfreeze')) {
          this.toast('참격 스택 충전 완료 — 좌클릭 한 붓으로 V자(∨) 패턴을 그려보세요', 2400);
        }
      } else if (ev.type === 'barrierTime') {
        this.toast(`격벽 도달 · 시간 +${ev.add.toFixed(1)}초`, 1300);
      } else if (ev.type === 'weakIntro') {
        if ((this.game.save.runs || 0) < 4) this.toast('빛나는 약점을 베면 피해 1.85배', 1800);
      } else if (ev.type === 'bossSkill') {
        this.toast(`경고 · 모노리스 패턴 발동: ${ev.name}`, 1400);
      } else if (ev.type === 'trialReady') {
        this.showTrialToast(`▲ SECTOR ${padSec(ev.round)} 격벽 시련 개방`, 1500);
      } else if (ev.type === 'trialClear') {
        this.bigToast(`${ev.trial.kr} 해체 완료`, `에너지 코어 +${ev.trial.rewardCores} · 환생 +${ev.trial.rewardPrestige} RP`, 2600);
      } else if (ev.type === 'tabUnlock') {
        this.toast(`제어반 개방 · [${ev.kr}]`, 1800);
      } else if (ev.type === 'milestone') {
        this.bigToast(`이정표 달성 · ${ev.milestone.kr}`, ev.milestone.desc, 2300);
      } else if (ev.type === 'results') {
        this.showResults(ev.result);
      }
    }
  }

  tick(dt) {
    if (this._sliceT > 0) {
      this._sliceT -= dt;
      if (this._sliceT <= 0 && this.dom.bossSliceFx) this.dom.bossSliceFx.classList.add('hidden');
    }
    if (this._glitchT > 0) {
      this._glitchT -= dt;
      if (this._glitchT <= 0 && this.dom.app) this.dom.app.classList.remove('cctv-glitch');
    }
    if (this._testFreezeT > 0) {
      this._testFreezeT -= dt;
      if (this._testFreezeT <= 0) this.syncHud();
    }
    if (this.chFxT > 0) {
      this.chFxT -= dt;
      if (this.chFxT <= 0 && !this.game.activeTrial) this.dom.chapterFxBadge.classList.add('hidden');
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) {
        this.dom.banner.classList.add('hidden');
        if (this.dom.hud) this.dom.hud.classList.remove('banner-on');
      }
    }
    if (this.trialToastT > 0) {
      this.trialToastT -= dt;
      if (this.trialToastT <= 0 && this.dom.trialToast) this.dom.trialToast.classList.add('hidden');
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.dom.toast.classList.add('hidden');
    }
    if (this.bigToastT > 0) {
      this.bigToastT -= dt;
      if (this.bigToastT <= 0) this.dom.bigToast.classList.add('hidden');
    }

    // 패턴 연습 패드 실시간 시연 애니메이션 (#7)
    if (this.labOpen && this.tab === 'skills') {
      this._padDemoT += dt;
      if (this._padFlash.t > 0) {
        this._padFlash.t -= dt;
        if (this._padFlash.t <= 0 && !this._padDrawing) {
          this._padPts = [];
          this._padFlash.type = '';
        }
      }
      this.drawPatternPad();
    }

    if (this.game.mode === 'run' || this.game.mode === 'break') {
      this.syncHud();
      this._dialT = (this._dialT || 0) + dt;
      this.drawSkillArcs(dt);
    }
    this.updateDevPanel();
    if (this.lastMode !== this.game.mode) {
      this.lastMode = this.game.mode;
      if (this.game.mode === 'results' && !this.labOpen) this.showResults();
    }
  }
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
