// 쓱싹 분류대 — PC edition DOM interface (v8).
// A minimal top HUD, a bright table, and one dedicated upgrade window with
// exactly three tabs: 장비 / 장치 / 강화. Nothing else floats over the table.

import {
  STAGES, GEAR, DEVICES, UPGRADES, UPGRADE_TIERS, MODE_UNLOCKS, MECH_MODES, BLOWER,
  PRESTIGE, PRESTIGE_PERKS, ACHIEVEMENTS, fmt, t
} from './config.js?v=20261201r19';
import { fmtClock } from './game.js?v=20261201r19';
import { ICON_SRC, GEAR_SRC, DEVICE_SRC, PLAQUE_SRC } from './assets.js?v=20261201r19';

const el = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function playTime(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h) return h + '시간 ' + m + '분';
  if (m) return m + '분 ' + (s % 60) + '초';
  return s + '초';
}

const MODE_GLYPH = { brush: '⌇', color_magnet: '⊚', wedge: '∨', vortex: '◎', flick: '↯' };
const ICON_GLYPH = {
  coin: '₩', tap: '◉', wax: '⋯', batch: '▦', gold: '✦', combo: '»', tray: '◫', bin: '⌫',
  fever: '★', basket: '▤', air: '≋', gate: '⊟', spark: '✳', pour: '⌄', wave: '≈',
  sun: '☀', loupe: '◍', rail: '≡', gem: '◆', core: '❖', seal: '✧',
  hand: '✋', grab: '✌', sweep: '⌒',
  // v9 송풍기 강화
  breeze: '≋', xdist: '→', ywidth: '⋁', move: '✥',
  brush: '⌇', magnet: '⊚', wedge: '∨', vortex: '◎', flick: '↯', wind: '≈', robot: '⚙'
};

const SHORT_DEV = { blower: { kr: '송풍', en: 'AIR' }, vibrator: { kr: '진동', en: 'VIBE' }, magnet: { kr: '자석', en: 'MAG' }, robot: { kr: '로봇', en: 'BOT' } };
const SHORT_MODE = { brush: { kr: '브러시', en: 'BRUSH' }, color_magnet: { kr: '자석집기', en: 'MAGNET' }, wedge: { kr: 'V자', en: 'V' }, vortex: { kr: '회오리', en: 'VORTEX' }, flick: { kr: '튕기기', en: 'FLICK' } };

// 아이콘 타일 하나. 긴 설명은 타일이 아니라 호버 툴팁에만 산다.
function tileArt(src, glyph) {
  if (src) {
    return '<span class="t-art"><img class="t-img" src="' + src + '" alt="" loading="lazy" />' +
      '<i class="t-glyph">' + glyph + '</i></span>';
  }
  return '<span class="t-art"><i class="t-glyph on">' + glyph + '</i></span>';
}

function pips(lv, max) {
  let s = '<span class="t-pips">';
  const n = Math.min(8, max);
  for (let i = 0; i < n; i++) s += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
  if (max > 8) s += '<em>' + lv + '/' + max + '</em>';
  return s + '</span>';
}

// 강화 수치를 사람이 읽는 형태로: 배율 / 퍼센트 / 픽셀 / 단계 / 켜짐·꺼짐
function fmtUpVal(u, v, L) {
  if (v == null) return '—';
  if (u.max <= 1) return v ? (L === 'kr' ? '해금' : 'ON') : (L === 'kr' ? '잠금' : 'OFF');
  if (u.id === 'payout') return '+' + Math.round(v * 100) + '%';
  if (u.id === 'comboKeep') return '+' + Math.round((v - 1) * 100) + '%';
  if (u.group === 'pinchCap') return (v ? '+' + v + (L === 'kr' ? '알' : '') : (L === 'kr' ? '기본' : 'base'));
  if (u.group === 'reach') return '×' + (Math.round(v * 100) / 100);
  if (u.id === 'zoneMagnet') return Math.round(v) + 'px';
  if (u.values.every((x) => Number.isInteger(x)) && Math.max.apply(null, u.values) <= 3) {
    return 'Lv ' + v;
  }
  if (v <= 4) return '×' + (Math.round(v * 100) / 100);
  return String(Math.round(v));
}

function shortName(u, L) {
  const n = u.name[L] || u.name.kr;
  return n.replace(/ 강화$/, '').replace(/\s*\/\s*.*$/, '');
}

export class UI {
  constructor(game) {
    this.game = game;
    this.lang = 'kr';
    this.panelOpen = false;
    this.upTab = 'upgrade';
    this.$modalOpen = false;
    this.$ = {
      money: el('money'),
      stageNum: el('stageNum'),
      stageName: el('stageName'),
      stageGoal: el('stageGoal'),
      left: el('leftGrains'),
      batchLabel: el('batchLabel'),
      batchFill: el('batchFill'),
      cash: el('btnCash'),
      cashAmt: el('cashAmt'),
      cashTag: el('cashTag'),
      auto: el('autoCash'),
      mechChips: el('mechChips'),
      toasts: el('toasts'),
      achToast: el('achToast'),
      modal: el('modalRoot'),
      title: el('titleScreen'),
      startBtn: el('btnStart'),
      contBtn: el('btnContinue'),
      btnPanel: el('btnPanel'),
      btnSound: el('btnSound'),
      btnSettings: el('btnSettings'),
      btnStage: el('stageChip'),
      newGame: el('btnNewGame'),
      seed: el('seedLabel'),
      cashGap: el('cashGap'),
      fps: el('fps'),
      app: el('app')
    };
    this.bind();
  }

  bind() {
    const g = this.game;
    const $ = this.$;
    $.startBtn.addEventListener('click', () => this.startFromTitle());
    $.contBtn.addEventListener('click', () => this.startFromTitle());
    if ($.newGame) $.newGame.addEventListener('click', () => this.newGameFromTitle());
    $.btnPanel.addEventListener('click', () => this.togglePanel());
    $.btnSound.addEventListener('click', () => {
      g.state.muted = !g.state.muted;
      g.audio.setMuted(g.state.muted);
      this.syncSound();
      g.save();
    });
    $.btnSettings.addEventListener('click', () => this.openSettings());
    $.btnStage.addEventListener('click', () => this.openStages());
    $.auto.addEventListener('change', () => {
      g.state.auto = $.auto.checked;
      this.toast(t(this.lang, g.state.auto ? 'autoOn' : 'autoOff'));
      g.save();
    });
    $.cash.addEventListener('click', () => g.cashIn(false));
    if ($.cashGap) $.cashGap.addEventListener('click', () => this.openCashInfo());
  }

  startFromTitle() {
    this.audioResume();
    this.game.start();
    const title = this.$.title;
    title.classList.add('gone');
    setTimeout(() => title.classList.add('hidden'), 620);
    this.$.startBtn.blur();
    this.$.contBtn.blur();
    if (this.$.newGame) this.$.newGame.blur();
    this.syncAll();
  }

  // v10: '새 게임' — 세이브를 지우고 Stage 1부터 새로 시작한다.
  newGameFromTitle() {
    const st = this.game.state;
    const run = () => {
      this.audioResume();
      this.game.newGame();
      const title = this.$.title;
      title.classList.add('gone');
      setTimeout(() => title.classList.add('hidden'), 620);
      this.$.startBtn.blur();
      this.$.contBtn.blur();
      if (this.$.newGame) this.$.newGame.blur();
      this.syncAll();
      this.toast(t(this.lang, 'newGameOn'));
      // 처음 게임을 시작하면 조작 안내를 한 장 띄운다 (닫으면 바로 플레이)
      setTimeout(() => this.introPopup(), 480);
    };
    const hasSave = !!(st && ((st.total || 0) > 0 || (st.batches || 0) > 0));
    if (!hasSave) { run(); return; }
    const L = this.lang;
    const host = this.popup(t(L, 'newGameTitle'),
      [t(L, 'newGameBody'), '<span class="pm-k">' + t(L, 'newGameKeep') + '</span>'],
      { icon: '↺', tone: 'warn', okLabel: t(L, 'newGameYes') });
    const ok = host.querySelector('.sf-popup-ok');
    ok.addEventListener('click', run, { once: false });
  }

  // ------------------------------------------------------ upgrade window
  // One dedicated window. Three tabs, nothing else: 장비 / 장치 / 강화.
  togglePanel(force) {
    const want = force == null ? !this.panelOpen : force;
    if (!want) { if (this.modalKind === 'upgrades') this.closeModal(); return; }
    if (this.modalKind === 'upgrades') return;
    this.upTab = this.upTab || 'upgrade';
    this.buildUpgradeWindow();
  }

  buildUpgradeWindow() {
    const L = this.lang;
    this.hideTip();
    const tabs = [
      { id: 'gear', label: t(L, 'tabGear'), glyph: '✌' },
      { id: 'device', label: t(L, 'tabDevice'), glyph: '⊞' },
      { id: 'upgrade', label: t(L, 'tabUpgrade'), glyph: '✦' }
    ];
    const head =
      '<div class="win-head">' +
      '<div><div class="win-eyebrow">' + t(L, 'winSub') + '</div>' +
      '<h2>' + t(L, 'winTitle') + '</h2></div>' +
      '<div class="win-head-right">' +
      '<div class="win-money" id="winMoneyBox" title="' + t(L, 'money') + '">' +
      '<span>' + t(L, 'money') + '</span><b id="winMoney">₩ ' + fmt(this.game.state.money) + '</b></div>' +
      '<button class="icon-btn win-close modal-close" aria-label="' + t(L, 'close') + '" title="Tab">' +
      '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '</button></div></div>' +
      '<div class="win-tabs">' + tabs.map((tb) =>
        '<button class="win-tab' + (this.upTab === tb.id ? ' on' : '') + '" data-tab="' + tb.id + '">' +
        '<i>' + tb.glyph + '</i><span>' + tb.label + '</span>' +
        (this.upTab === tb.id ? '<em></em>' : '') + '</button>').join('') + '</div>';
    let body = '';
    if (this.upTab === 'gear') body = this.gearTab();
    else if (this.upTab === 'device') body = this.deviceTab();
    else body = this.upgradeTab();
    const m = this.openModal(head + '<div class="win-body">' + body + '</div>', 'upgrades', 'upgrades');
    m.querySelectorAll('.win-tab').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.upTab === b.dataset.tab) return;
        this.upTab = b.dataset.tab;
        this.buildUpgradeWindow();
      });
    });
    this.panelOpen = true;
  }

  // ---- [장비] : gear evolution + sorting styles, both as icon tiles
  gearTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    let tiles = '';
    GEAR.forEach((tool) => {
      const owned = g.hasGear(tool.id);
      const using = st.tool === tool.id;
      const prev = g.gearPrev(tool);
      const needPrev = !owned && prev && !g.hasGear(prev.id);
      let price;
      if (using) price = t(L, 'gearNow');
      else if (owned) price = t(L, 'gearSelect');
      else if (needPrev) price = t(L, 'tipLockedPrev', { prev: prev.short[L] });
      else price = '₩ ' + fmt(tool.cost);
      tiles += '<div class="tile gear-tile tier-' + tool.tier +
        (using ? ' active' : '') + (owned ? ' owned' : needPrev ? ' locked' : (st.money >= tool.cost ? ' buyable afford' : ' buyable poor')) + '"' +
        ' data-gear="' + tool.id + '" data-tip-kind="gear" data-tip-id="' + tool.id + '"' +
        ' role="button" tabindex="0" aria-label="' + tool.name[L] + '">' +
        '<span class="t-tier">' + tool.tier + '</span>' +
        tileArt(GEAR_SRC[tool.id], tool.tier) +
        '<span class="t-label">' + (tool.short ? tool.short[L] : tool.name[L]) + '</span>' +
        '<span class="t-state ' + (using ? 'on' : owned ? '' : 'off') + '">' + price + '</span></div>';
    });

    let modes = '';
    const cur = st.mechMode || null;
    modes += '<div class="tile mode-tile' + (cur == null ? ' active' : '') + '" data-mode="__basic"' +
      ' data-tip-kind="mode" data-tip-id="__basic" role="button" tabindex="0">' +
      tileArt(null, '◦') +
      '<span class="t-label">' + t(L, 'modeBasic') + '</span>' +
      '<span class="t-state">' + (cur == null ? t(L, 'modeInUse') : t(L, 'modeEquip')) + '</span></div>';
    MODE_UNLOCKS.forEach((mu) => {
      const def = MECH_MODES.find((x) => x.id === mu.id);
      const up = UPGRADES.find((u) => u.id === mu.upgrade);
      const owned = (st.up[mu.upgrade] || 0) > 0;
      const active = cur === mu.id;
      const cost = up.costs[0];
      const price = active ? t(L, 'modeInUse') : owned ? t(L, 'modeEquip') : '₩ ' + fmt(cost);
      modes += '<div class="tile mode-tile' + (active ? ' active' : '') + (owned ? '' : ' locked') +
        '" data-mode="' + mu.id + '" data-unlock="' + mu.upgrade + '"' +
        ' data-tip-kind="mode" data-tip-id="' + mu.id + '" role="button" tabindex="0">' +
        tileArt(ICON_SRC[up.icon], MODE_GLYPH[mu.id] || '◦') +
        '<span class="t-label">' + (SHORT_MODE[mu.id] ? SHORT_MODE[mu.id][L] : def.name[L]) + '</span>' +
        '<span class="t-state' + (owned ? '' : ' off') + '">' + price + '</span></div>';
    });

    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'gearSection') + '</h3><span>' + t(L, 'tileHint') + '</span></div>' +
      '<div class="tile-grid gear-grid">' + tiles + '</div></section>' +
      '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'modeSection') + '</h3><span>' + t(L, 'modeSectionSub') + '</span></div>' +
      '<div class="tile-grid mode-grid">' + modes + '</div></section>';
  }

  // ---- [장치] : table devices as tiles with ON/OFF + price + hotkey
  deviceTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    let tiles = '';
    Object.keys(DEVICES).forEach((key) => {
      const def = DEVICES[key];
      const d = g.deviceOf(key);
      const lv = d ? d.level : 0;
      const locked = st.stageMax < def.unlockStage;
      const cost = g.deviceCost(key);
      let priceTxt;
      if (locked) priceTxt = t(L, 'deviceLockedStage', { n: def.unlockStage });
      else if (cost == null) priceTxt = t(L, 'max');
      else priceTxt = '₩ ' + fmt(cost);
      tiles += '<div class="tile dev-tile ' + key + (locked ? ' locked' : '') + (d && d.on ? ' on' : '') +
        (!locked && cost != null ? (st.money >= cost ? ' afford' : ' poor') : '') + '"' +
        ' data-dev="' + key + '" data-tip-kind="dev" data-tip-id="' + key + '">' +
        tileArt(DEVICE_SRC[key], ICON_GLYPH[def.icon] || '⊞') +
        '<span class="t-key">' + def.hotkey + '</span>' +
        '<span class="t-label">' + (SHORT_DEV[key] ? SHORT_DEV[key][L] : def.name[L]) + '</span>' +
        pips(lv, def.maxLevel) +
        '<span class="t-state">' + (d ? (d.on ? 'ON' : 'OFF') : (L === 'kr' ? '미설치' : 'OFF')) + '</span>' +
        '<span class="t-acts">' +
        '<button class="mini buy" ' + (locked || cost == null ? 'disabled' : '') + '>' + priceTxt + '</button>' +
        (d ? '<button class="mini toggle ' + (d.on ? 'on' : '') + '" title="' + def.hotkey + '">' + (d.on ? 'ON' : 'OFF') + '</button>' : '') +
        '</span></div>';
    });
    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'deviceSection') + '</h3><span>' + t(L, 'deviceSectionSub') + '</span></div>' +
      '<div class="tile-grid dev-grid">' + tiles + '</div>' +
      '<p class="tile-note">' + (L === 'kr'
        ? '아이콘에 마우스를 올리면 이름·설명·레벨 수치가 뜹니다. 타일 위에서 바로 구매하거나 ON/OFF 할 수 있습니다.'
        : 'Hover a tile for its numbers. Buy or toggle it right on the tile.') + '</p></section>';
  }

  // ---- [강화] : icon tiles, revealed one tier at a time
  // v10: 타일은 세 상태로 한눈에 갈린다 — ①지금 구매 가능(초록 강조) ②돈 부족
  // (금액만 붉게 강조) ③아직 단계 미도달(잠금 표시). 레벨은 숫자 대신 원(●○).
  upgradeTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    const { list, reveal } = g.upgradeReveal();
    let nowRows = '';
    let teaserRows = '';
    for (let tier = 1; tier <= reveal; tier++) {
      const items = list.filter((u) => u.tier === tier);
      if (!items.length) continue;
      const teaser = tier >= reveal && reveal < UPGRADE_TIERS;
      let group = '';
      items.forEach((u) => {
        const lv = st.up[u.id] || 0;
        const cost = g.upgradeCost(u.id);
        const afford = cost != null && st.money >= cost;
        if (teaser) {
          group += '<div class="tile up-tile teaser locked" data-tip-kind="up" data-tip-id="' + u.id + '">' +
            '<span class="t-lock" aria-hidden="true">🔒</span>' +
            tileArt(ICON_SRC[u.icon], ICON_GLYPH[u.icon] || '✦') +
            '<span class="t-label">' + shortName(u, L) + '</span>' +
            pips(lv, u.max) + '</div>';
        } else {
          const cls = cost == null ? ' maxed' : afford ? ' afford' : ' poor';
          group += '<div class="tile up-tile' + cls + '"' +
            ' data-up="' + u.id + '" data-tip-kind="up" data-tip-id="' + u.id + '" role="button" tabindex="0" aria-label="' + u.name[L] + '">' +
            tileArt(ICON_SRC[u.icon], ICON_GLYPH[u.icon] || '✦') +
            '<span class="t-label">' + shortName(u, L) + '</span>' +
            pips(lv, u.max) +
            '<span class="t-price">' + (cost == null ? t(L, 'max') : '₩ ' + fmt(cost)) + '</span>' +
            (cost == null ? '' : '<span class="t-flag">' + (afford ? t(L, 'tileCanBuy') : t(L, 'tileShort')) + '</span>') +
            '</div>';
        }
      });
      const head = '<div class="up-tier-head"><b>' + t(L, 'upTier', { n: tier }) + '</b>' +
        '<span>' + (teaser ? t(L, 'upTeaserLock') : '') + '</span></div>';
      if (teaser) teaserRows += '<div class="up-group teaser">' + head + '<div class="tile-grid up-grid">' + group + '</div></div>';
      else nowRows += '<div class="up-group">' + head + '<div class="tile-grid up-grid">' + group + '</div></div>';
    }
    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'upSectionNow') + '</h3><span>' + t(L, 'tileHint') + '</span></div>' + nowRows +
      (teaserRows ? '<div class="teaser-wrap"><div class="sec-head"><h3>' + t(L, 'upSectionTeaser') + '</h3></div>' +
        teaserRows + '</div>' : '') +
      '<p class="tile-note">' + (L === 'kr'
        ? '초록 테두리 = 지금 바로 구매 가능 · 붉은 금액 = 자금 부족 · 자물쇠 = 앞 단계 강화를 사면 열립니다. 원(●○)은 현재/최대 강화 횟수입니다.'
        : 'Green = buy now · red price = not enough money · lock = buy the previous tier first. The dots are current/max levels.') + '</p>' +
      '</section>';
  }

  syncMechs() {
    const box = this.$.mechChips;
    if (!box) return;
    const g = this.game;
    const L = this.lang;
    const unlocked = g.unlockedModes();
    const cur = g.state.mechMode || null;
    box.innerHTML = '';
    box.classList.toggle('empty', unlocked.length === 0);
    if (!unlocked.length) return;
    const basic = document.createElement('button');
    basic.className = 'mech-chip' + (cur == null ? ' on' : '');
    basic.textContent = t(L, 'modeBasic');
    basic.addEventListener('click', () => g.setMechMode(null));
    box.appendChild(basic);
    unlocked.forEach((m) => {
      const b = document.createElement('button');
      b.className = 'mech-chip' + (cur === m.id ? ' on' : '');
      b.title = m.desc[L];
      b.textContent = m.name[L];
      b.addEventListener('click', () => g.setMechMode(m.id));
      box.appendChild(b);
    });
  }

  // ------------------------------------------------------------- zen / full
  toggleZen() {
    const on = !this.game.zen;
    this.game.setZen(on);
    if (on) {
      if (this.$modalOpen) this.closeModal();
      this.audioResume();
    }
    document.body.classList.toggle('zen', on);
    if (on) this.toast(t(this.lang, 'zenOn'));
  }

  toggleFullscreen() {
    const d = document;
    if (!d.fullscreenElement && !d.webkitFullscreenElement) {
      const req = d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen;
      if (req) { try { const p = req.call(d.documentElement); if (p && p.catch) p.catch(() => {}); } catch (e) { /* blocked */ } }
    } else {
      const out = d.exitFullscreen || d.webkitExitFullscreen;
      if (out) { try { const p = out.call(d); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
    }
  }

  audioResume() {
    if (this.game && this.game.audio) this.game.audio.resume();
  }

  // ------------------------------------------------------------------- HUD
  syncSound() {
    this.$.btnSound.classList.toggle('muted', !!this.game.state.muted);
  }

  syncAll() {
    this.syncHud();
    this.syncSound();
    this.syncMechs();
    if (this.panelOpen && this.modalKind === 'upgrades') this.buildUpgradeWindow();
    const st = this.game.state;
    this.$.contBtn.classList.toggle('hidden', !(st.total > 0 || st.batches > 0));
    this.$.seed.textContent = 'PC EDITION v10.3 · ' + (st.prestige ? '명인 인장 ×' + st.prestige : '16:9 DESKTOP');
    this.$.auto.checked = !!st.auto;
  }

  syncHud() {
    const g = this.game;
    const st = g.state;
    const $ = this.$;
    this.lang = g.lang;
    $._money = $._money == null ? st.money : $._money;
    if (Math.abs($._money - st.money) > 0.5) {
      $._money = st.money;
      $.money.classList.remove('bump');
      void $.money.offsetWidth;
      $.money.classList.add('bump');
    }
    $.money.textContent = '₩ ' + fmt(st.money);
    // 업그레이드 창의 헤더 금액도 항상 최신으로
    const wm = document.getElementById('winMoney');
    if (wm) wm.textContent = '₩ ' + fmt(st.money);

    const stage = g.stage;
    $.stageNum.textContent = String(stage.id).padStart(2, '0');
    $.stageName.textContent = stage.name[this.lang];
    $.stageGoal.textContent = stage.goal[this.lang];

    const stats = g.world.stats;
    const done = stats.ok + stats.bad;
    // the meter follows the sortable grains, so defect litter left on the stone
    // does not pin it below 100%
    const sortable = g.batch ? (g.batch.total - (g.batch.defects || 0)) : 0;
    const left = g.sortableLeft ? g.sortableLeft() : Math.max(0, (g.batch ? g.batch.total : 0) - done);
    $.left.textContent = g.batch && g.batch.total ? fmt(left) : '—';
    $.batchLabel.textContent = g.batch && g.batch.total ? fmt(Math.max(0, sortable - left)) + ' / ' + fmt(Math.max(0, sortable)) : '—';
    const pct = sortable > 0 ? Math.min(1, Math.max(0, sortable - left) / sortable) : 0;
    $.batchFill.style.width = (pct * 100).toFixed(1) + '%';

    // cash preview
    const pv = g.previewCash();
    const can = pv.n > 0;
    const lowPurity = !!(can && pv.grade.rank === 0);
    $.cash.classList.toggle('ready', can && !lowPurity);
    $.cash.classList.toggle('contaminated', lowPurity);
    $.cashAmt.textContent = can ? '₩ ' + fmt(pv.amount) : '—';
    $.cashTag.textContent = can
      ? pv.grade.key + ' ' + Math.round(pv.purity * 100) + '% · ' + fmt(pv.n)
      : (this.lang === 'kr' ? '분류한 알갱이가 없습니다' : 'nothing sorted yet');
    $.cash.setAttribute('aria-disabled', can ? 'false' : 'true');

    // the one line that tells the player exactly what is standing between them
    // and an SSS: "물량 78%→90% · 오분류 1알→0 · 불량 2개"
    if ($.cashGap) {
      const gap = can ? g.gradeGapText() : null;
      $.cashGap.textContent = gap || (this.lang === 'kr'
        ? '분류를 시작하면 등급 조건이 보입니다'
        : 'sort something to see the grade gates');
      const doneGap = gap && gap === t(this.lang, 'cashNoGap');
      $.cashGap.classList.toggle('ok', !!doneGap);
      $.cashGap.classList.toggle('short', !!gap && !doneGap);
    }
  }

  // Grade-gate sheet: S / SS / SSS, each condition with its current value.
  openCashInfo() {
    const g = this.game;
    const L = this.lang;
    const c = g.gradeConditions();
    const gi = g.gradeInfo();
    const pv = g.previewCash();
    const label = (k) => t(L, k === 'volume' ? 'condVolume' : k === 'misplace' ? 'condMisplace'
      : k === 'defect' ? 'condDefect' : k === 'purity' ? 'condPurity' : 'condTime');
    const itemText = (i) => {
      if (i.key === 'time') {
        return t(L, 'condPar', { t: fmtClock(c.par), e: fmtClock(c.elapsed) }) +
          ((c.inTime || c.combo) ? ' ✓' : '');
      }
      if (i.key === 'volume') return i.cur + ' / ' + i.need;
      if (i.key === 'misplace') return i.cur + (L === 'kr' ? '알' : '') + ' / ' + i.need;
      return i.cur + ' / ' + i.need;
    };
    const tiers = c.rows.map((r) => {
      const all = r.items.every((i) => i.ok);
      return '<div class="gc-row' + (all ? ' on' : '') + '">' +
        '<b class="gc-tier">' + r.tier + '</b>' +
        '<div class="gc-items">' + r.items.map((i) =>
          '<span class="gc-item ' + (i.ok ? 'ok' : 'no') + '">' +
          '<i>' + (i.ok ? '✓' : '✕') + '</i>' + label(i.key) +
          '<em>' + itemText(i) + '</em></span>').join('') + '</div></div>';
    }).join('');
    const gap = g.gradeGapText();
    const ord = g.state.order;
    const html =
      '<h2>' + t(L, 'condTitle') + '</h2><div class="modal-sub">' + t(L, 'condSub') + '</div>' +
      '<div class="gc-now"><span>' + t(L, 'condNow') + '</span>' +
      '<b style="color:' + (gi.grade ? gi.grade.color : '#fff') + '">' + (gi.grade ? gi.grade.key : '—') + '</b>' +
      '<em>₩ ' + fmt(pv.amount) + ' · ' + fmt(pv.n) + (L === 'kr' ? '알' : '') + '</em></div>' +
      (ord ? '<div class="gc-order"><b>' + (L === 'kr' ? '배치 의뢰' : 'Order') + '</b><span>' + ord.text[L] + '</span>' +
        '<em>' + (ord.tipMult ? '+' + Math.round(ord.tipMult * 100) + '%' : '') + (ord.bonus ? ' +₩' + fmt(ord.bonus) : '') + '</em></div>' : '') +
      '<div class="gc-list">' + tiers + '</div>' +
      '<div class="gc-note">' + (gap || '') + '</div>' +
      '<p class="gc-help">' + (L === 'kr'
        ? '등급은 순도만으로 정해지지 않습니다. 배치를 거의 다 분류하고(물량), 틀린 베이에 넣은 알갱이(오분류)를 0에 가깝게 두고, 불량 알갱이를 폐기해야 S 이상이 나옵니다. SSS는 목표 시간 안에 끝내거나 연속 정산을 유지하면 됩니다.'
        : 'Grades no longer come from purity alone: finish most of the batch, keep wrong-bay grains near zero and bin the defects. SSS also needs par time or a live streak.') + '</p>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'cashinfo', 'cashinfo');
  }

  syncAchievements() {
    if (this.$modalOpen && this.modalKind === 'ach') this.buildAchievements();
  }

  setFps(on, value) {
    const f = this.$.fps;
    if (!f) return;
    f.classList.toggle('hidden', !on);
    if (on && value != null) f.textContent = value + ' FPS';
  }

  // --------------------------------------------------------------- modals
  openModal(html, cls, kind) {
    const m = this.$.modal;
    m.innerHTML = '<div class="modal ' + (cls || '') + '">' + html + '</div>';
    m.classList.remove('hidden');
    this.$modalOpen = true;
    this.modalKind = kind || '';
    // 모달이 열리는 순간 젓가락/쓸기 입력을 반드시 놓아 준다 (검게 멈추는 버그 방지)
    if (this.game && this.game.resetInput) this.game.resetInput();
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    this.bindModal(m);
    return m.firstElementChild;
  }

  // ─── 가운데 팝업 (돈 부족 안내 등) — 업그레이드 창은 닫지 않고 그 위에 뜬다
  // 새 게임을 시작하면 한 번 보여 주는 조작 안내. 닫으면 그대로 플레이한다.
  introPopup() {
    const L = this.lang;
    const rows = L === 'kr'
      ? [['좌클릭', '알갱이를 집어 분류 트레이에 놓기'],
         ['우클릭 드래그', '젓가락을 바닥에 대고 쓱 쓸어 밀기'],
         ['휠 · Shift+휠', '자루 각도 회전 · 집게 벌림 조절'],
         ['불량 알갱이', '가운데 아래 폐기함으로 버리기'],
         ['Enter · Tab', '분류 마치고 정산 · 업그레이드 창']]
      : [['Left click', 'Pick a grain up and drop it in a tray'],
         ['Right-drag', 'Sweep the chopsticks across the table'],
         ['Wheel · Shift+wheel', 'Turn the stem · set the jaw spread'],
         ['Defects', 'Drop burnt grains and pebbles in the bin'],
         ['Enter · Tab', 'Cash in when sorted · upgrade window']];
    const list = '<div class="intro-list">' + rows.map((r) =>
      '<div class="intro-row"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>').join('') + '</div>';
    const hint = '<p class="intro-hint">' + t(L, 'introHint') + '</p>';
    this.introOpen = true;
    const host = this.popup(t(L, 'introTitle'), [list, hint],
      { icon: '🥢', tone: 'intro', raw: true, okLabel: t(L, 'introOk') });
    const done = () => { this.introOpen = false; };
    const ok = host.querySelector('.sf-popup-ok');
    if (ok) ok.addEventListener('click', done);
    host.addEventListener('click', (e) => { if (e.target === host) done(); });
    return host;
  }

  popup(title, lines, opts) {
    const o = opts || {};
    this.closePopup();
    const host = document.createElement('div');
    host.className = 'sf-popup';
    host.innerHTML =
      '<div class="sf-popup-card ' + (o.tone || '') + '" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<div class="sf-popup-ico">' + (o.icon || '₩') + '</div>' +
      '<h3>' + title + '</h3>' +
      '<div class="sf-popup-body">' + (o.raw ? lines.join('') : lines.map((l) => '<p>' + l + '</p>').join('')) + '</div>' +
      '<button class="primary-btn wide sf-popup-ok">' + (o.okLabel || t(this.lang, 'close')) + '</button>' +
      '</div>';
    document.body.appendChild(host);
    this.$popup = host;
    const close = () => this.closePopup();
    host.addEventListener('click', (e) => { if (e.target === host) close(); });
    const ok = host.querySelector('.sf-popup-ok');
    ok.addEventListener('click', close);
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    host._onKey = onKey;
    setTimeout(() => { if (ok.focus) ok.focus(); }, 20);
    return host;
  }

  closePopup() {
    const p = this.$popup;
    if (!p) return;
    if (p._onKey) window.removeEventListener('keydown', p._onKey, true);
    if (p.parentNode) p.parentNode.removeChild(p);
    this.$popup = null;
  }

  // 돈 부족: 필요 금액 / 보유 금액 / 부족 금액을 한 화면에
  moneyAlert(need, have) {
    const L = this.lang;
    const short = Math.max(0, need - have);
    const lines = L === 'kr'
      ? ['<span class="pm-k">필요 금액</span><b>₩ ' + fmt(need) + '</b>',
         '<span class="pm-k">보유 자금</span><b>₩ ' + fmt(have) + '</b>',
         '<span class="pm-k">부족 금액</span><b class="short">₩ ' + fmt(short) + '</b>']
      : ['<span class="pm-k">Needed</span><b>₩ ' + fmt(need) + '</b>',
         '<span class="pm-k">Balance</span><b>₩ ' + fmt(have) + '</b>',
         '<span class="pm-k">Short by</span><b class="short">₩ ' + fmt(short) + '</b>'];
    return this.popup(t(L, 'needMoneyTitle'), lines, { icon: '₩', tone: 'warn' });
  }

  // Clicks inside a freshly rendered window: closes, gear, styles, upgrades.
  bindModal(m) {
    m.querySelectorAll('.modal-close').forEach((b) => b.addEventListener('click', () => this.closeModal()));
    const g = this.game;
    m.querySelectorAll('[data-gear]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.gear;
        const cost = g.gearCost(id);
        if (cost != null && g.state.money < cost) { g.audio.deny(); this.moneyAlert(cost, g.state.money); return; }
        g.buyTool(id);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.mode;
        if (id === '__basic') { g.setMechMode(null); this.buildUpgradeWindow(); return; }
        const unlock = b.dataset.unlock;
        if (unlock && (g.state.up[unlock] || 0) === 0) {
          const u = UPGRADES.find((x) => x.id === unlock);
          const cost = g.upgradeCost(unlock);
          if (u && cost != null && g.state.money < cost) { g.audio.deny(); this.moneyAlert(cost, g.state.money); return; }
          g.buyUpgrade(unlock);
          if ((g.state.up[unlock] || 0) > 0) g.setMechMode(id);
        } else {
          g.setMechMode(id);
        }
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.up-tile[data-up]').forEach((card) => {
      const id = card.dataset.up;
      card.addEventListener('click', () => {
        const cost = g.upgradeCost(id);
        if (cost != null && g.state.money < cost) {
          // v10: 돈이 모자라면 가운데 팝업으로 정확한 필요/부족 금액을 알려 준다
          g.audio.deny();
          this.moneyAlert(cost, g.state.money);
          return;
        }
        g.buyUpgrade(id);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.dev-tile .mini.buy').forEach((btn) => {
      const row = btn.closest('.dev-tile');
      const key = row ? row.dataset.dev : null;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!key) return;
        const def = DEVICES[key];
        if (def && g.state.stageMax < def.unlockStage) { g.audio.deny(); this.toast(t(this.lang, 'deviceLockedStage', { n: def.unlockStage })); return; }
        const cost = g.deviceCost(key);
        if (cost != null && g.state.money < cost) { g.audio.deny(); this.moneyAlert(cost, g.state.money); return; }
        g.buyDevice(key);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.dev-tile .mini.toggle').forEach((btn) => {
      const row = btn.closest('.dev-tile');
      const key = row ? row.dataset.dev : null;
      btn.addEventListener('click', (e) => { e.stopPropagation(); if (key) { g.toggleDevice(key); this.buildUpgradeWindow(); } });
    });
    // 타일 몸통을 눌러도 ON/OFF (이미 있는 장치만)
    m.querySelectorAll('.dev-tile[data-dev]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.mini')) return;
        if (!g.deviceOf(el.dataset.dev)) return;
        g.toggleDevice(el.dataset.dev);
        this.buildUpgradeWindow();
      });
    });
    this.bindTiles(m);
    // 이미지가 없거나 깨지면 글리프 폴백으로 자연스럽게 되돌아간다
    m.querySelectorAll('.t-img').forEach((im) => {
      im.addEventListener('error', () => { im.style.display = 'none'; });
    });
  }

  // ------------------------------------------------- icon tile tooltips
  // 타일에는 아이콘·레벨·가격만. 이름·설명·현재/다음 수치는 이 툴팁에서만.
  bindTiles(m) {
    m.querySelectorAll('.tile[data-tip-kind]').forEach((el) => {
      const show = () => this.showTip(el.dataset.tipKind, el.dataset.tipId, el);
      el.addEventListener('mouseenter', show);
      el.addEventListener('focus', show);
      el.addEventListener('mouseleave', () => this.hideTip());
      el.addEventListener('blur', () => this.hideTip());
    });
  }

  ensureTip() {
    if (this.$tip) return this.$tip;
    if (typeof document === 'undefined' || !document.body) return null;
    const box = document.createElement('div');
    box.id = 'tileTip';
    box.className = 'tile-tip hidden';
    box.setAttribute('role', 'tooltip');
    document.body.appendChild(box);
    this.$tip = box;
    return box;
  }

  // 타일 하나의 툴팁 데이터 — DOM 없이도 검증할 수 있게 순수 객체로 만든다.
  tipData(kind, id) {
    const g = this.game;
    const L = this.lang;
    const st = g.state;
    if (kind === 'up') {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u) return null;
      const lv = st.up[id] || 0;
      const cost = g.upgradeCost(id);
      const now = u.values[lv];
      const next = lv < u.max ? u.values[lv + 1] : null;
      const isMode = u.cat === 'mode';
      return {
        kind: kind, id: id, art: ICON_SRC[u.icon], glyph: ICON_GLYPH[u.icon] || '✦',
        title: u.name[L], sub: t(L, 'tipLevel', { lv: lv, max: u.max }),
        desc: u.desc[L],
        rows: [
          [t(L, 'tipNow'), fmtUpVal(u, now, L)],
          [t(L, 'tipNext'), next == null ? t(L, 'tipMaxed') : fmtUpVal(u, next, L)]
        ],
        foot: cost == null ? t(L, 'tipMaxed')
          : (isMode && lv === 0 ? t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost) : t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost))
      };
    }
    if (kind === 'gear') {
      const tool = GEAR.find((x) => x.id === id);
      if (!tool) return null;
      const owned = g.hasGear(id);
      const using = st.tool === id;
      const prev = g.gearPrev(tool);
      const cost = g.gearCost(id);
      return {
        kind: kind, id: id, art: GEAR_SRC[id], glyph: String(tool.tier),
        title: tool.name[L], sub: t(L, 'gearTier', { n: tool.tier }),
        desc: tool.desc[L] + ' · ' + tool.trait[L],
        rows: [
          [L === 'kr' ? '사거리' : 'reach', Math.round(tool.len) + 'px'],
          [L === 'kr' ? '집기 한 번' : 'per pinch', Math.max(1, 1 + (tool.extraCap || 0)) + (L === 'kr' ? '알' : '')],
          [L === 'kr' ? '쓸기 힘' : 'sweep', '×' + tool.push]
        ],
        foot: using ? t(L, 'tipEquipped') : owned ? t(L, 'tipClickEquip')
          : cost != null ? t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost)
            : (prev ? t(L, 'tipLockedPrev', { prev: prev.short[L] }) : '')
      };
    }
    if (kind === 'mode') {
      if (id === '__basic') {
        return {
          kind: kind, id: id, art: null, glyph: '◦',
          title: t(L, 'modeBasic'), sub: t(L, 'modeSection'),
          desc: t(L, 'modeBasicDesc'),
          rows: [[L === 'kr' ? '집기' : 'pinch', L === 'kr' ? '기본' : 'default'], [L === 'kr' ? '쓸기' : 'sweep', L === 'kr' ? '기본' : 'default']],
          foot: st.mechMode == null ? t(L, 'modeInUse') : t(L, 'modeEquip')
        };
      }
      const def = MECH_MODES.find((m) => m.id === id);
      const mu = MODE_UNLOCKS.find((m) => m.id === id);
      if (!def || !mu) return null;
      const u = UPGRADES.find((x) => x.id === mu.upgrade);
      const owned = (st.up[mu.upgrade] || 0) > 0;
      return {
        kind: kind, id: id, art: ICON_SRC[u.icon], glyph: MODE_GLYPH[id] || '◦',
        title: def.name[L], sub: t(L, 'modeSection'),
        desc: def.desc[L],
        rows: [[t(L, 'tipNow'), owned ? (L === 'kr' ? '해금' : 'ON') : (L === 'kr' ? '잠금' : 'OFF')],
          [L === 'kr' ? '단축키' : 'key', 'Q']],
        foot: st.mechMode === id ? t(L, 'modeInUse') : owned ? t(L, 'tipClickEquip')
          : t(L, 'tipClickBuy') + ' · ₩ ' + fmt(u.costs[0])
      };
    }
    if (kind === 'dev') {
      const def = DEVICES[id];
      if (!def) return null;
      const d = g.deviceOf(id);
      const lv = d ? d.level : 0;
      const cost = g.deviceCost(id);
      const rows = [];
      if (id === 'blower') {
        const t2 = g.blowerTuning();
        const lvl = Math.max(0, (d ? d.level : 1) - 1);
        const diag = Math.hypot(g.viewW || 1280, g.viewH || 720);
        rows.push([L === 'kr' ? '바람 세기' : 'air', '×' + (Math.round((1 + BLOWER.levelPower * lvl) * t2.power * 100) / 100)]);
        rows.push([L === 'kr' ? '사거리(X)' : 'reach X', Math.round(diag * BLOWER.lengthBase * (1 + BLOWER.levelLength * lvl) * t2.len) + 'px']);
        rows.push([L === 'kr' ? '폭(Y)' : 'width Y', '×' + (Math.round((1 + BLOWER.levelWidth * lvl) * t2.width * 100) / 100)]);
      } else {
        rows.push([t(L, 'tipLevel', { lv: lv, max: def.maxLevel }), lv ? 'Lv ' + lv : (L === 'kr' ? '미설치' : 'not placed')]);
      }
      const moveNote = id === 'blower'
        ? ((st.up.blowerMove || 0) > 0 ? t(L, 'tipMoveOn') : t(L, 'tipMoveLocked'))
        : '';
      return {
        kind: kind, id: id, art: DEVICE_SRC[id], glyph: ICON_GLYPH[def.icon] || '⊞',
        title: def.name[L], sub: t(L, 'tipHotkey') + ' ' + def.hotkey,
        desc: def.desc[L], rows: rows,
        foot: (d ? (d.on ? t(L, 'tipDeviceOn', { k: def.hotkey }) : t(L, 'tipDeviceOff', { k: def.hotkey }))
          : t(L, 'tipBuyStage', { n: def.unlockStage })) + (moveNote ? ' · ' + moveNote : '')
      };
    }
    return null;
  }

  showTip(kind, id, el) {
    const d = this.tipData(kind, id);
    const box = this.ensureTip();
    if (!d || !box) return;
    let rows = '';
    for (const r of d.rows) rows += '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
    box.innerHTML =
      '<div class="tt-head">' +
      (d.art ? '<img class="tt-art" src="' + d.art + '" alt="" />' : '<i class="tt-glyph">' + d.glyph + '</i>') +
      '<div class="tt-t"><b class="tt-name">' + d.title + '</b><span class="tt-sub">' + d.sub + '</span></div></div>' +
      '<p class="tt-desc">' + d.desc + '</p>' +
      '<div class="tt-stats">' + rows + '</div>' +
      (d.foot ? '<div class="tt-foot">' + d.foot + '</div>' : '');
    box.classList.remove('hidden');
    this.placeTip(el, box);
  }

  placeTip(el, box) {
    if (!el || !el.getBoundingClientRect || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const bw = box.offsetWidth || 260;
    const bh = box.offsetHeight || 180;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    let x = r.right + 12;
    let y = r.top + r.height * 0.5 - bh * 0.5;
    if (x + bw > vw - 12) x = r.left - bw - 12;
    if (x < 12) x = Math.min(vw - bw - 12, Math.max(12, r.left));
    y = Math.max(12, Math.min(vh - bh - 12, y));
    box.style.left = Math.round(x) + 'px';
    box.style.top = Math.round(y) + 'px';
  }

  hideTip() {
    if (this.$tip) this.$tip.classList.add('hidden');
  }

  closeModal() {
    this.hideTip();
    this.closePopup();
    this.$.modal.classList.add('hidden');
    this.$.modal.innerHTML = '';
    this.$modalOpen = false;
    this.modalKind = '';
    this.panelOpen = false;
    if (this.game && this.game.resetInput) this.game.resetInput();
  }

  openHelp() {
    const L = this.lang;
    const body = t(L, 'helpBody').split('\n').map((line) => '<p>' + line + '</p>').join('');
    const rows = L === 'kr' ? [
      ['좌클릭', '집기 — 가리킨 알갱이를 집어 옮깁니다'],
      ['우클릭 드래그', '쓸기 — 이동 방향으로 밀어냅니다'],
      ['Shift + 우클릭', 'V자로 넓게 밀기'],
      ['휠', '자루 각도 — 돌리는 방향으로 부드럽게 꺾입니다'],
      ['Shift + 휠', '벌림 — 집게 폭이 넓어져 한 번에 더 넓게 집습니다'],
      ['Space', '테이블 톡 · 체 흔들기 · 정전기 충전'],
      ['Enter', '정산 (등급 조건은 정산 버튼 위에서 확인)'],
      ['1 ~ 6', '보유한 장비 교체'],
      ['Shift + 1~4', '테이블 위 장치 ON/OFF (송풍기 · 진동 · 자석 · 로봇)'],
      ['Q', '해금한 분류 방식 전환'],
      ['Tab', '업그레이드 창 (장비 · 장치 · 강화)'],
      ['H', '젠 모드 (HUD 숨김)'],
      ['F3 · Esc', 'FPS 표시 · 설정/일시정지']
    ] : [
      ['left click', 'pick up the grain you point at'],
      ['right drag', 'sweep — the tips push with your drag'],
      ['Shift + right', 'wide V-plow'],
      ['wheel', 'shaft angle — bends smoothly with the wheel'],
      ['Shift + wheel', 'spread — a wider pinch/tips span'],
      ['Space', 'table tap · sieve shake · static charge'],
      ['Enter', 'cash in (grade gates sit above the button)'],
      ['1 ~ 6', 'swap the gear you own'],
      ['Shift + 1~4', 'toggle the table devices (blower · vibrator · magnet · robot)'],
      ['Q', 'cycle the sorting styles you unlocked'],
      ['Tab', 'upgrade window (gear · devices · upgrades)'],
      ['H', 'zen mode'],
      ['F3 · Esc', 'FPS counter · settings / pause']
    ];
    const html =
      '<h2>' + t(L, 'helpTitle') + '</h2>' +
      '<div class="modal-sub">KEYBOARD &amp; MOUSE</div>' +
      '<div class="help-grid">' +
      rows.map((r) => '<div><kbd>' + r[0] + '</kbd><span>' + r[1] + '</span></div>').join('') +
      '</div>' + body +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'help', 'help');
  }

  openStages() {
    const g = this.game;
    const L = this.lang;
    let rows = '';
    STAGES.forEach((s) => {
      const unlocked = s.id <= g.state.stageMax;
      const cur = s.id === g.state.current;
      rows += '<button class="stage-row' + (cur ? ' cur' : '') + (unlocked ? '' : ' locked') + '" data-stage="' + s.id + '">' +
        '<span class="sr-num">' + String(s.id).padStart(2, '0') + '</span>' +
        '<span class="sr-t"><b>' + s.name[L] + '</b><i>' + s.goal[L] + '</i></span>' +
        '<span class="sr-s">' + (cur ? t(L, 'stageNow') : unlocked ? t(L, 'unlockStage') : '₩ ' + fmt(s.unlockCost)) + '</span>' +
        '</button>';
    });
    const m = this.openModal('<h2>' + (L === 'kr' ? '테이블' : 'Tables') + '</h2><div class="modal-sub">STAGES</div><div class="stage-list">' + rows + '</div>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>', 'stages', 'stages');
    m.querySelectorAll('.stage-row').forEach((btn) => {
      btn.addEventListener('click', () => g.toStage(parseInt(btn.dataset.stage, 10)));
    });
  }

  openPrestige() {
    const g = this.game;
    const L = this.lang;
    const need = g.prestigeNeed ? g.prestigeNeed() : PRESTIGE.baseReq;
    const earned = g.prestigeEarned ? g.prestigeEarned() : g.state.total;
    const req = t(L, 'prestigeNeed', { n: '₩ ' + fmt(need) });
    const seals = g.state.seals || 0;
    const perksHtml = PRESTIGE_PERKS.map((pk) => {
      const owned = !!(g.state.perks && g.state.perks[pk.id]);
      const canBuy = !owned && seals >= pk.cost;
      return '<button class="perk-card' + (owned ? ' owned' : '') + (canBuy ? ' buyable' : '') + '" data-perk="' + pk.id + '">' +
        '<span class="pk-ico">' + pk.icon + '</span>' +
        '<span class="pk-body"><b>' + pk.name[L] + '</b><i>' + pk.desc[L] + '</i></span>' +
        '<span class="pk-cost">' + (owned ? '해금됨' : '인장 ' + pk.cost) + '</span>' +
        '</button>';
    }).join('');
    const html =
      '<h2>' + t(L, 'prestige') + '</h2><div class="modal-sub">MASTERY PERKS · 보유 인장 ' + seals + '개</div>' +
      '<p>인장을 받으면 설비가 초기화되지만, 인장마다 모든 정산이 영구히 +15% 오릅니다. 인장을 받을수록 다음 인장의 조건이 높아집니다.</p>' +
      '<div class="kv"><span>누적 환생 ×' + g.state.prestige + ' · 이번 인장까지</span><b>' + req + '</b></div>' +
      '<div class="kv"><span>인장 이후 번 돈</span><b>₩ ' + fmt(Math.max(0, earned)) + ' / ₩ ' + fmt(need) + '</b></div>' +
      '<div class="perk-grid">' + perksHtml + '</div>' +
      '<button class="primary-btn wide" id="doPrestige" ' + (g.prestigeReady() ? '' : 'disabled') + '>' + t(L, 'prestigeDo') + ' (+인장 1)</button>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    const m = this.openModal(html, 'prestige', 'prestige');
    const b = m.querySelector('#doPrestige');
    if (b) b.addEventListener('click', () => g.doPrestige());
    m.querySelectorAll('.perk-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        g.buyPerk(btn.dataset.perk);
        this.openPrestige();
      });
    });
  }

  openReset() {
    const L = this.lang;
    const html = '<h2>' + t(L, 'reset') + '</h2><div class="modal-sub">RESET PROGRESS</div><p>' + t(L, 'resetConfirm') + '</p>' +
      '<button class="primary-btn wide danger" id="doReset">' + (L === 'kr' ? '네, 초기화' : 'Yes, reset') + '</button>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    const m = this.openModal(html, 'reset', 'reset');
    m.querySelector('#doReset').addEventListener('click', () => {
      this.game.reset();
      this.closeModal();
      this.toast(t(this.lang, 'resetDone'));
    });
  }

  // --------------------------------------------------------------- settings
  openSettings() {
    const g = this.game;
    const L = this.lang;
    const s = g.state.settings;
    const pct = (v) => Math.round(v * 100) + '%';
    const pNames = [t(L, 'qOff'), t(L, 'qLow'), t(L, 'qMid'), t(L, 'qHigh')];
    const shNames = [t(L, 'qOff'), t(L, 'qLow'), t(L, 'qHigh')];
    const seg = (id, names, cur) => '<div class="seg" id="' + id + '">' +
      names.map((n, i) => '<button data-v="' + i + '" class="' + (i === cur ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
    const html =
      '<h2>' + t(L, 'settingsTitle') + '</h2><div class="modal-sub">' + t(L, 'settingsSub') + '</div>' +
      '<div class="set-cols">' +
      '<div class="set-sec"><h3>' + t(L, 'secAudio') + '</h3>' +
      '<div class="slider"><label>' + t(L, 'volMaster') + '</label><input type="range" id="sMaster" min="0" max="100" value="' + Math.round(s.master * 100) + '"><b id="vMaster">' + pct(s.master) + '</b></div>' +
      '<div class="slider"><label>' + t(L, 'volAsmr') + '</label><input type="range" id="sAsmr" min="0" max="100" value="' + Math.round(s.asmr * 100) + '"><b id="vAsmr">' + pct(s.asmr) + '</b></div>' +
      '<div class="slider"><label>' + t(L, 'volSfx') + '</label><input type="range" id="sSfx" min="0" max="100" value="' + Math.round(s.sfx * 100) + '"><b id="vSfx">' + pct(s.sfx) + '</b></div>' +
      '</div>' +
      '<div class="set-sec"><h3>' + t(L, 'secDisplay') + '</h3>' +
      '<p class="seg-label">' + t(L, 'particles') + '</p>' + seg('segParticles', pNames, s.particles) +
      '<p class="seg-label">' + t(L, 'shadows') + '</p>' + seg('segShadows', shNames, s.shadows) +
      '<div class="check-row"><span>' + t(L, 'fpsCounter') + '</span><label class="switch"><input type="checkbox" id="setFps" ' + (s.fps ? 'checked' : '') + ' /><i></i></label></div>' +
      '<div class="link-row"><button class="ghost-btn" id="btnAch2">' + t(L, 'achievements') + ' · ' + t(L, 'records') + '</button>' +
      '<button class="ghost-btn" id="btnZen2">' + t(L, 'zen') + '</button>' +
      '<button class="ghost-btn" id="btnFull2">' + t(L, 'fullscreen') + '</button></div>' +
      '</div>' +
      '<div class="set-sec wide"><h3>' + t(L, 'secSave') + '</h3>' +
      '<div class="save-row"><button class="ghost-btn" id="btnExport">' + t(L, 'exportSave') + '</button>' +
      '<button class="ghost-btn" id="btnImport">' + t(L, 'importSave') + '</button></div>' +
      '<div class="save-hint">' + t(L, 'saveHint') + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="modal-actions"><button class="ghost-btn" id="btnHelp2">' + t(L, 'help') + '</button>' +
      '<button class="ghost-btn" id="btnPrestige2">' + t(L, 'prestige') + '</button>' +
      '<button class="ghost-btn danger" id="btnReset2">' + t(L, 'reset') + '</button>' +
      '<button class="primary-btn" id="btnResume"><span class="pb-main">' + t(L, 'resume') + '</span></button></div>';

    g.setPaused(true);
    const m = this.openModal(html, 'settings', 'settings');
    const bindSlider = (id, key, out) => {
      const input = m.querySelector('#' + id);
      const label = m.querySelector('#' + out);
      input.addEventListener('input', () => {
        const v = clamp(Number(input.value) / 100, 0, 1);
        label.textContent = Math.round(v * 100) + '%';
        g.setSetting(key, v);
        g.audio.resume();
      });
    };
    bindSlider('sMaster', 'master', 'vMaster');
    bindSlider('sAsmr', 'asmr', 'vAsmr');
    bindSlider('sSfx', 'sfx', 'vSfx');

    const bindSeg = (id, key) => {
      const box = m.querySelector('#' + id);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        const v = Number(b.dataset.v);
        g.setSetting(key, v);
        Array.prototype.forEach.call(box.children, (x) => x.classList.toggle('on', x === b));
      });
    };
    bindSeg('segParticles', 'particles');
    bindSeg('segShadows', 'shadows');

    const fps = m.querySelector('#setFps');
    fps.addEventListener('change', () => {
      g.setSetting('fps', fps.checked);
      this.setFps(fps.checked, window.__fps || 60);
    });

    m.querySelector('#btnExport').addEventListener('click', () => {
      const text = g.exportSave();
      const blob = new Blob([text], { type: 'application/json' });
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      a.href = URL.createObjectURL(blob);
      a.download = 'sssort-save-' + stamp + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });

    m.querySelector('#btnImport').addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/json,.json';
      inp.addEventListener('change', () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const ok = g.importSave(String(reader.result || ''));
          this.toast(t(this.lang, ok ? 'importDone' : 'importFail'));
          if (ok) this.closeModal();
        };
        reader.readAsText(file);
      });
      inp.click();
    });

    m.querySelector('#btnAch2').addEventListener('click', () => this.openAchievements());
    m.querySelector('#btnZen2').addEventListener('click', () => this.toggleZen());
    m.querySelector('#btnFull2').addEventListener('click', () => this.toggleFullscreen());
    m.querySelector('#btnResume').addEventListener('click', () => this.closeModal());
    m.querySelector('#btnHelp2').addEventListener('click', () => this.openHelp());
    m.querySelector('#btnPrestige2').addEventListener('click', () => this.openPrestige());
    m.querySelector('#btnReset2').addEventListener('click', () => this.openReset());
    setTimeout(() => { const r = m.querySelector('#btnResume'); if (r) r.focus(); }, 30);
  }

  // ----------------------------------------------------------- achievements
  buildAchievements() {
    const g = this.game;
    const L = this.lang;
    const m = this.$.modal;
    if (!m || !this.$modalOpen) return;
    const done = g.achCount();
    const total = ACHIEVEMENTS.length;
    const meta = g.state.meta;
    let cards = '';
    ACHIEVEMENTS.forEach((a) => {
      const on = !!g.state.ach[a.id];
      cards += '<div class="ach ' + (on ? 'on' : '') + '">' +
        '<span class="ach-ico">' + a.icon + '</span>' +
        '<span class="ach-t"><b>' + a.name[L] + '</b><i>' + a.desc[L] + '</i></span></div>';
    });
    let rows = '';
    STAGES.forEach((s) => {
      const sm = (meta.stages && meta.stages[s.id]) || null;
      const pur = sm && sm.bestPurity ? Math.round(sm.bestPurity * 1000) / 10 : 0;
      rows += '<tr><td>' + String(s.id).padStart(2, '0') + ' · ' + s.name[L] + '</td>' +
        '<td class="g">' + (sm && sm.best ? sm.best : '—') + '</td>' +
        '<td><span class="pbar"><i style="width:' + (sm ? pur : 0) + '%"></i></span>' + (sm && pur ? pur + '%' : '—') + '</td>' +
        '<td>' + (sm ? fmt(sm.cashes) : '0') + '</td>' +
        '<td>' + (sm ? '₩ ' + fmt(sm.earned) : '—') + '</td></tr>';
    });
    m.innerHTML = '<div class="modal achievements">' +
      '<h2>' + t(L, 'achTitle') + '</h2><div class="modal-sub">' + t(L, 'achSub') + '</div>' +
      '<div class="ach-total"><b>' + done + ' / ' + total + '</b><span>' + (L === 'kr' ? '달성' : 'unlocked') + '</span>' +
      '<div class="ach-bar"><i style="width:' + Math.round((done / total) * 100) + '%"></i></div></div>' +
      '<div class="ach-grid">' + cards + '</div>' +
      '<h2 style="margin-top:22px">' + t(L, 'recTitle') + '</h2><div class="modal-sub">COLLECTION &amp; STATS</div>' +
      '<div class="rec-grid">' +
      '<div class="rec"><span>' + t(L, 'recPlayTime') + '</span><b>' + playTime(meta.playMs) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recSorted') + '</span><b>' + fmt(meta.sortedTotal || 0) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recGold') + '</span><b>' + fmt(meta.goldTotal || 0) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recMoney') + '</span><b>₩ ' + fmt(g.state.total) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recBest') + '</span><b>' + g.state.best + '</b></div>' +
      '</div>' +
      '<table class="rec-table"><thead><tr><th>' + t(L, 'colStage') + '</th><th>' + t(L, 'colBest') + '</th><th>' + t(L, 'colPurity') + '</th><th>' + t(L, 'colCashes') + '</th><th>' + t(L, 'statEarned') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>' +
      '</div>';
    m.classList.remove('hidden');
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    const cb = m.querySelector('.modal-close');
    if (cb) cb.addEventListener('click', () => this.closeModal());
  }

  openAchievements() {
    this.openModal('', 'achievements', 'ach');
    this.buildAchievements();
  }

  // ----------------------------------------------------------------- toasts
  toast(msg) {
    const box = this.$.toasts;
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    box.appendChild(d);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => d.classList.add('out'), 2100);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }

  achievement(a) {
    const box = this.$.achToast;
    const L = this.lang;
    const d = document.createElement('div');
    d.className = 'ach-card';
    d.innerHTML =
      '<span class="ach-ico">' + a.icon + '</span>' +
      '<span class="ac-t"><span class="ac-k">' + t(L, 'achToast') + '</span>' +
      '<span class="ac-n">' + a.name[L] + '</span>' +
      '<span class="ac-d">' + a.desc[L] + '</span></span>';
    box.appendChild(d);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => d.classList.add('out'), 4200);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 4800);
  }
}
