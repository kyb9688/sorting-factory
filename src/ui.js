// 쓱싹 분류대 — PC edition DOM interface: HUD bar, docked drawer, modals, toasts.

import { STAGES, GEAR, DEVICES, UPGRADES, PRESTIGE, PRESTIGE_PERKS, ACHIEVEMENTS, MECH_MODES, fmt, t } from './config.js?v=20261201r7c';
import { fmtClock } from './game.js?v=20261201r7c';

const el = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function playTime(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h) return h + '시간 ' + m + '분';
  if (m) return m + '분 ' + (s % 60) + '초';
  return s + '초';
}

export class UI {
  constructor(game) {
    this.game = game;
    this.lang = 'kr';
    this.panelOpen = false;
    this.upCat = 'all';
    this.$modalOpen = false;
    this.$ = {
      money: el('money'),
      stageNum: el('stageNum'),
      stageName: el('stageName'),
      stageGoal: el('stageGoal'),
      best: el('bestGrade'),
      totalEarned: el('totalEarned'),
      orderText: el('orderText'),
      orderTip: el('orderTip'),
      left: el('leftGrains'),
      batchLabel: el('batchLabel'),
      batchFill: el('batchFill'),
      cash: el('btnCash'),
      cashAmt: el('cashAmt'),
      cashTag: el('cashTag'),
      auto: el('autoCash'),
      panel: el('panel'),
      toolList: el('toolList'),
      deviceList: el('deviceList'),
      upgradeList: el('upgradeList'),
      toolChips: el('toolChips'),
      mechChips: el('mechChips'),
      upgradeTabs: el('upgradeTabs'),
      toasts: el('toasts'),
      achToast: el('achToast'),
      modal: el('modalRoot'),
      title: el('titleScreen'),
      startBtn: el('btnStart'),
      contBtn: el('btnContinue'),
      btnPanel: el('btnPanel'),
      btnSound: el('btnSound'),
      btnAch: el('btnAch'),
      btnZen: el('btnZen'),
      btnFull: el('btnFull'),
      btnSettings: el('btnSettings'),
      btnStage: el('stageChip'),
      purge: el('btnPrestige'),
      reset: el('btnReset'),
      seed: el('seedLabel'),
      cashGap: el('cashGap'),
      fps: el('fps'),
      app: el('app')
    };
    this.buildToolChips();
    this.bind();
  }

  bind() {
    const g = this.game;
    const $ = this.$;
    $.startBtn.addEventListener('click', () => this.startFromTitle());
    $.contBtn.addEventListener('click', () => this.startFromTitle());
    $.btnPanel.addEventListener('click', () => this.togglePanel());
    el('panelClose').addEventListener('click', () => this.togglePanel(false));
    $.btnSound.addEventListener('click', () => {
      g.state.muted = !g.state.muted;
      g.audio.setMuted(g.state.muted);
      this.syncSound();
      g.save();
    });
    $.btnAch.addEventListener('click', () => this.openAchievements());
    $.btnZen.addEventListener('click', () => this.toggleZen());
    $.btnFull.addEventListener('click', () => this.toggleFullscreen());
    $.btnSettings.addEventListener('click', () => this.openSettings());
    $.btnStage.addEventListener('click', () => this.openStages());
    $.auto.addEventListener('change', () => {
      g.state.auto = $.auto.checked;
      this.toast(t(this.lang, g.state.auto ? 'autoOn' : 'autoOff'));
      g.save();
    });
    $.cash.addEventListener('click', () => g.cashIn(false));
    if ($.cashGap) $.cashGap.addEventListener('click', () => this.openCashInfo());
    $.purge.addEventListener('click', () => this.openPrestige());
    $.reset.addEventListener('click', () => this.openReset());
    $.toolChips.addEventListener('click', (e) => {
      const btn = e.target.closest('.tool-chip');
      if (!btn) return;
      const i = GEAR.findIndex((x) => x.id === btn.dataset.tool);
      if (i >= 0) g.toolAt(i);
    });
  }

  startFromTitle() {
    this.audioResume();
    this.game.start();
    const title = this.$.title;
    title.classList.add('gone');
    setTimeout(() => title.classList.add('hidden'), 620);
    this.$.startBtn.blur();
    this.$.contBtn.blur();
    this.syncAll();
  }

  // ---------------------------------------------------------------- drawer
  togglePanel(force) {
    this.panelOpen = force == null ? !this.panelOpen : force;
    this.$.app.classList.toggle('drawer-open', this.panelOpen);
    this.$.btnPanel.classList.toggle('active', this.panelOpen);
    if (this.panelOpen) this.buildPanel();
  }

  // ------------------------------------------------------------- zen / full
  toggleZen() {
    const on = !this.game.zen;
    this.game.setZen(on);
    if (on) {
      this.togglePanel(false);
      this.audioResume();
    }
    document.body.classList.toggle('zen', on);
    this.$.btnZen.classList.toggle('active', on);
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

  buildToolChips() {
    const box = this.$.toolChips;
    if (!box) return;
    box.innerHTML = '';
    GEAR.forEach((tool, i) => {
      const b = document.createElement('button');
      b.className = 'tool-chip tier-' + tool.tier;
      b.dataset.tool = tool.id;
      b.title = tool.name[this.lang] + ' (' + (i + 1) + ') — ' + tool.trait[this.lang];
      b.innerHTML = '<kbd>' + (i + 1) + '</kbd><span>' + tool.short[this.lang] + '</span>';
      box.appendChild(b);
    });
    this.syncTools();
  }

  syncTools() {
    const box = this.$.toolChips;
    if (!box) return;
    const st = this.game.state;
    Array.prototype.forEach.call(box.children, (btn) => {
      const id = btn.dataset.tool;
      btn.classList.toggle('active', st.tool === id);
      btn.classList.toggle('locked', st.tools.indexOf(id) < 0);
    });
  }

  syncAll() {
    this.syncHud();
    this.syncSound();
    this.syncTools();
    this.syncMechs();
    this.syncAchievements();
    if (this.panelOpen) this.buildPanel();
    const st = this.game.state;
    this.$.contBtn.classList.toggle('hidden', !(st.total > 0 || st.batches > 0));
    this.$.seed.textContent = 'PC EDITION v7.0 · ' + (st.prestige ? '명인 인장 ×' + st.prestige : '16:9 DESKTOP');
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
    $.best.textContent = st.best;
    $.totalEarned.textContent = '₩ ' + fmt(st.total);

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

    // order badge
    if ($.orderText && g.state.order) {
      $.orderText.textContent = g.state.order.text[this.lang];
      if ($.orderTip) {
        const o = g.state.order;
        $.orderTip.textContent = (o.tipMult ? '+' + Math.round(o.tipMult * 100) + '%' : '') + (o.bonus ? ' +₩' + fmt(o.bonus) : '');
      }
    }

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
      const done = gap && gap === t(this.lang, 'cashNoGap');
      $.cashGap.classList.toggle('ok', !!done);
      $.cashGap.classList.toggle('short', !!gap && !done);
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
    const html =
      '<h2>' + t(L, 'condTitle') + '</h2><div class="modal-sub">' + t(L, 'condSub') + '</div>' +
      '<div class="gc-now"><span>' + t(L, 'condNow') + '</span>' +
      '<b style="color:' + (gi.grade ? gi.grade.color : '#fff') + '">' + (gi.grade ? gi.grade.key : '—') + '</b>' +
      '<em>₩ ' + fmt(pv.amount) + ' · ' + fmt(pv.n) + (L === 'kr' ? '알' : '') + '</em></div>' +
      '<div class="gc-list">' + tiers + '</div>' +
      '<div class="gc-note">' + (gap || '') + '</div>' +
      '<p class="gc-help">' + (L === 'kr'
        ? '등급은 순도만으로 정해지지 않습니다. 배치를 거의 다 분류하고(물량), 틀린 베이에 넣은 알갱이(오분류)를 0에 가깝게 두고, 불량 알갱이를 폐기해야 S 이상이 나옵니다. SSS는 목표 시간 안에 끝내거나 연속 정산을 유지하면 됩니다.'
        : 'Grades no longer come from purity alone: finish most of the batch, keep wrong-bay grains near zero and bin the defects. SSS also needs par time or a live streak.') + '</p>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'cashinfo', 'cashinfo');
  }

  syncAchievements() {
    const box = this.$.btnAch;
    if (box) {
      box.title = t(this.lang, 'achievements') + ' ' + this.game.achCount() + ' / ' + ACHIEVEMENTS.length;
    }
    if (this.$modalOpen && this.modalKind === 'ach') this.buildAchievements();
  }

  setFps(on, value) {
    const f = this.$.fps;
    if (!f) return;
    f.classList.toggle('hidden', !on);
    if (on && value != null) f.textContent = value + ' FPS';
  }

  // ---------------------------------------------------------------- panel
  buildPanel() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    const $ = this.$;

    $.toolList.innerHTML = '';
    GEAR.forEach((tool) => {
      const owned = g.hasGear(tool.id);
      const using = st.tool === tool.id;
      const prev = g.gearPrev(tool);
      const needPrev = !owned && prev && !g.hasGear(prev.id);
      const row = document.createElement('button');
      row.className = 'row gear-row tier-' + tool.tier +
        (using ? ' active' : '') + (owned ? '' : needPrev ? ' locked' : ' buyable');
      let price;
      if (using) price = t(L, 'gearNow');
      else if (owned) price = t(L, 'gearSelect');
      else if (needPrev) price = t(L, 'gearLockedPrev', { prev: prev.short[L] });
      else price = '₩ ' + fmt(tool.cost);
      row.innerHTML =
        '<span class="row-i tool-i ' + tool.id + '"><em class="gear-tier">' + tool.tier + '</em></span>' +
        '<span class="row-t"><b>' + tool.name[L] + '</b><i>' + tool.desc[L] + '</i>' +
        '<u class="gear-trait">' + tool.trait[L] + '</u></span>' +
        '<span class="row-p ' + (owned ? 'muted' : '') + '">' + price + '</span>';
      row.addEventListener('click', () => g.buyTool(tool.id));
      $.toolList.appendChild(row);
    });

    $.deviceList.innerHTML = '';
    Object.keys(DEVICES).forEach((key) => {
      const def = DEVICES[key];
      const d = g.deviceOf(key);
      const lv = d ? d.level : 0;
      const locked = st.stageMax < def.unlockStage;
      const cost = g.deviceCost(key);
      const row = document.createElement('div');
      row.className = 'row device' + (locked ? ' locked' : '') + (d && d.on ? ' on' : '');
      const dots = '<span class="dots">' + [1, 2, 3, 4].map((i) => '<i class="' + (i <= lv ? 'on' : '') + '"></i>').join('') + '</span>';
      let priceTxt;
      if (locked) priceTxt = t(L, 'stageLocked', { n: def.unlockStage });
      else if (cost == null) priceTxt = t(L, 'max');
      else priceTxt = '₩ ' + fmt(cost);
      row.innerHTML =
        '<span class="row-i dev-i ' + key + '"></span>' +
        '<span class="row-t"><b>' + def.name[L] + '</b><i>' + def.desc[L] + '</i>' + dots + '</span>' +
        '<span class="row-actions">' +
        '<button class="mini buy" ' + (locked || cost == null ? 'disabled' : '') + '>' + priceTxt + '</button>' +
        (d ? '<button class="mini toggle ' + (d.on ? 'on' : '') + '">' + (d.on ? 'ON' : 'OFF') + '</button>' : '') +
        '</span>';
      const buy = row.querySelector('.mini.buy');
      if (buy) buy.addEventListener('click', (e) => { e.stopPropagation(); g.buyDevice(key); });
      const tog = row.querySelector('.mini.toggle');
      if (tog) tog.addEventListener('click', (e) => { e.stopPropagation(); g.toggleDevice(key); });
      $.deviceList.appendChild(row);
    });

    // tab ids mirror the `cat` values declared in config.js UPGRADES
    const cats = [
      { id: 'all', label: L === 'kr' ? '전체' : 'All' },
      { id: 'volume', label: L === 'kr' ? '물량' : 'Volume' },
      { id: 'physics', label: L === 'kr' ? '물리' : 'Physics' },
      { id: 'mech', label: L === 'kr' ? '메커니즘' : 'Mechanics' },
      { id: 'economy', label: L === 'kr' ? '경제' : 'Economy' },
      { id: 'special', label: L === 'kr' ? '특수' : 'Special' }
    ];
    if ($.upgradeTabs) {
      $.upgradeTabs.innerHTML = '';
      cats.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'up-tab' + (this.upCat === c.id ? ' on' : '');
        b.textContent = c.label;
        b.addEventListener('click', () => { this.upCat = c.id; this.buildPanel(); });
        $.upgradeTabs.appendChild(b);
      });
    }

    $.upgradeList.innerHTML = '';
    const shown = UPGRADES.filter((u) => this.upCat === 'all' || u.cat === this.upCat);
    if (!shown.length) {
      $.upgradeList.innerHTML = '<div class="up-empty">' + (L === 'kr' ? '이 분류에는 아직 강화가 없습니다' : 'No upgrades in this category yet') + '</div>';
    }
    shown.forEach((u) => {
      const lv = st.up[u.id] || 0;
      const cost = g.upgradeCost(u.id);
      const row = document.createElement('div');
      row.className = 'up-card' + (cost == null ? ' maxed' : '') + (st.money >= (cost || 1e18) ? ' afford' : '');
      row.innerHTML =
        '<div class="uc-top"><b>' + u.name[L] + '</b><span class="uc-lv">' + lv + '/' + u.max + '</span></div>' +
        '<div class="uc-desc">' + u.desc[L] + '</div>' +
        '<div class="uc-bar"><i style="width:' + Math.round((lv / u.max) * 100) + '%"></i></div>' +
        '<button class="mini buy" ' + (cost == null ? 'disabled' : '') + '>' +
        (cost == null ? t(L, 'max') : '₩ ' + fmt(cost)) + '</button>';
      const b = row.querySelector('.mini.buy');
      if (b) b.addEventListener('click', () => g.buyUpgrade(u.id));
      $.upgradeList.appendChild(row);
    });
  }

  syncMechs() {
    const box = this.$.mechChips;
    if (!box) return;
    const g = this.game;
    const cur = g.state.mechMode || 'brush';
    box.innerHTML = '';
    MECH_MODES.forEach((m) => {
      const b = document.createElement('button');
      b.className = 'mech-chip' + (cur === m.id ? ' on' : '');
      b.title = m.desc[this.lang];
      b.textContent = m.name[this.lang];
      b.addEventListener('click', () => g.setMechMode(m.id));
      box.appendChild(b);
    });
  }

  // --------------------------------------------------------------- modals
  openModal(html, cls, kind) {
    const m = this.$.modal;
    m.innerHTML = '<div class="modal ' + (cls || '') + '">' + html + '</div>';
    m.classList.remove('hidden');
    this.$modalOpen = true;
    this.modalKind = kind || '';
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    const closeBtn = m.querySelector('.modal-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal());
    return m.firstElementChild;
  }

  closeModal() {
    this.$.modal.classList.add('hidden');
    this.$.modal.innerHTML = '';
    this.$modalOpen = false;
    this.modalKind = '';
    if (this.game.paused) {
      this.game.setPaused(false);
      // the game may have been paused by the settings modal only
    }
  }

  openHelp() {
    const L = this.lang;
    const body = t(L, 'helpBody').split('\n').map((line) => '<p>' + line + '</p>').join('');
    const rows = L === 'kr' ? [
      ['마우스 이동', '젓가락 조준 (닿지 않으면 밀리지 않음)'],
      ['좌클릭', '콕 집어 옮기기 — 가리킨 알갱이를 집어 나름'],
      ['우클릭 드래그', '쓸어 밀기 — 이동 방향으로 각도가 따라 돈다'],
      ['Shift + 우클릭', 'V자로 넓게 밀기'],
      ['1 ~ 6', '장비 진화 단계 교체 (보유한 장비)'],
      ['휠', '도구 벌림 조절'],
      ['Q', '분류 방식 전환 (5종)'],
      ['Space', '테이블 톡 · 체 흔들기 · 정전기 충전'],
      ['Enter', '정산 (등급 조건은 정산 버튼 위에서 확인)'],
      ['Tab', '업그레이드 & 장치'],
      ['H', '젠 모드 (HUD 숨김)'],
      ['F3 · Esc', 'FPS 표시 · 설정/일시정지']
    ] : [
      ['mouse move', 'aim the tips (hovering never pushes)'],
      ['left click', 'pick up the grain you point at'],
      ['right drag', 'sweep — the tips turn with your drag'],
      ['Shift + right', 'wide V-plow'],
      ['1 ~ 6', 'swap between the gear tiers you own'],
      ['wheel', 'spread the tool'],
      ['Q', 'cycle the 5 sorting mechanisms'],
      ['Space', 'table tap · sieve shake · static charge'],
      ['Enter', 'cash in (grade gates sit above the button)'],
      ['Tab', 'upgrades & devices'],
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
      return '<button class="perk-card' + (owned ? ' owned' : '') + (canBuy ? ' buyable' : '') + '" data-perk="' + pk.id + '" ' + (owned || !canBuy ? '' : '') + '>' +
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
      '</div>' +
      '<div class="set-sec wide"><h3>' + t(L, 'secSave') + '</h3>' +
      '<div class="save-row"><button class="ghost-btn" id="btnExport">' + t(L, 'exportSave') + '</button>' +
      '<button class="ghost-btn" id="btnImport">' + t(L, 'importSave') + '</button></div>' +
      '<div class="save-hint">' + t(L, 'saveHint') + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="help-grid">' +
      '<div><kbd>좌클릭</kbd><span>' + (L === 'kr' ? '콕 집기' : 'pinch') + '</span></div>' +
      '<div><kbd>우클릭</kbd><span>' + (L === 'kr' ? '쓸기' : 'sweep') + '</span></div>' +
      '<div><kbd>Shift+우클릭</kbd><span>' + (L === 'kr' ? 'V자' : 'V-plow') + '</span></div>' +
      '<div><kbd>1 ~ 6</kbd><span>' + (L === 'kr' ? '장비 교체' : 'gear') + '</span></div>' +
      '<div><kbd>Space</kbd><span>' + (L === 'kr' ? '테이블 톡' : 'table tap') + '</span></div>' +
      '<div><kbd>Enter</kbd><span>' + (L === 'kr' ? '정산' : 'cash in') + '</span></div>' +
      '<div><kbd>Tab</kbd><span>' + (L === 'kr' ? '설비 패널' : 'drawer') + '</span></div>' +
      '<div><kbd>H</kbd><span>' + (L === 'kr' ? '젠 모드' : 'zen') + '</span></div>' +
      '<div><kbd>F3</kbd><span>' + (L === 'kr' ? 'FPS' : 'fps') + '</span></div>' +
      '<div><kbd>F11</kbd><span>' + (L === 'kr' ? '전체화면' : 'fullscreen') + '</span></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="ghost-btn" id="btnHelp2">' + t(L, 'help') + '</button>' +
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

    m.querySelector('#btnResume').addEventListener('click', () => this.closeModal());
    m.querySelector('#btnHelp2').addEventListener('click', () => this.openHelp());
    m.querySelector('#btnReset2').addEventListener('click', () => { this.openReset(); });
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
