// 쓱싹 분류대 — DOM interface: HUD, drawers, modals, toasts.

import { STAGES, TOOLS, DEVICES, UPGRADES, PRESTIGE, GRADES, fmt, t, gradeFor } from './config.js?v=20261130t6';

const el = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.lang = 'kr';
    this.panelOpen = false;
    this.$ = {
      money: el('money'),
      moneyFlash: el('moneyFlash'),
      stageNum: el('stageNum'),
      stageName: el('stageName'),
      stageGoal: el('stageGoal'),
      best: el('bestGrade'),
      totalEarned: el('totalEarned'),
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
      toasts: el('toasts'),
      modal: el('modalRoot'),
      title: el('titleScreen'),
      startBtn: el('btnStart'),
      contBtn: el('btnContinue'),
      btnPanel: el('btnPanel'),
      btnSound: el('btnSound'),
      btnHelp: el('btnHelp'),
      btnStage: el('stageChip'),
      purge: el('btnPrestige'),
      reset: el('btnReset'),
      seed: el('seedLabel')
    };
    this.bind();
  }

  bind() {
    const g = this.game;
    const $ = this.$;
    $.startBtn.addEventListener('click', () => { this.startFromTitle(); });
    $.contBtn.addEventListener('click', () => { this.startFromTitle(); });
    $.btnPanel.addEventListener('click', () => this.togglePanel());
    el('panelClose').addEventListener('click', () => this.togglePanel(false));
    $.btnSound.addEventListener('click', () => {
      g.state.muted = !g.state.muted;
      g.audio.setMuted(g.state.muted);
      this.syncSound();
      g.save();
    });
    $.btnHelp.addEventListener('click', () => this.openHelp());
    $.btnStage.addEventListener('click', () => this.openStages());
    $.auto.addEventListener('change', () => {
      g.state.auto = $.auto.checked;
      this.toast(t(this.lang, g.state.auto ? 'autoOn' : 'autoOff'));
      g.save();
    });
    $.cash.addEventListener('click', () => g.cashIn(false));
    $.purge.addEventListener('click', () => this.openPrestige());
    $.reset.addEventListener('click', () => this.openReset());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.$modalOpen) this.closeModal();
        else if (this.panelOpen) this.togglePanel(false);
      }
    });
  }

  startFromTitle() {
    this.game.start();
    const title = this.$.title;
    title.classList.add('gone');
    setTimeout(() => title.classList.add('hidden'), 620);
    this.$.startBtn.blur();
    this.$.contBtn.blur();
    this.syncAll();
  }

  togglePanel(force) {
    this.panelOpen = force == null ? !this.panelOpen : force;
    this.$.panel.classList.toggle('open', this.panelOpen);
    this.$.btnPanel.classList.toggle('active', this.panelOpen);
    if (this.panelOpen) this.buildPanel();
  }

  syncSound() {
    this.$.btnSound.classList.toggle('muted', !!this.game.state.muted);
  }

  syncAll() {
    this.syncHud();
    this.syncSound();
    if (this.panelOpen) this.buildPanel();
    const st = this.game.state;
    this.$.contBtn.classList.toggle('hidden', !(st.started && (st.total > 0 || st.batches > 0)));
    this.$.seed.textContent = 'v3 · ' + (st.prestige ? '인장 ×' + st.prestige : 'TOP-DOWN');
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
    const left = Math.max(0, (g.batch ? g.batch.total : 0) - done);
    $.left.textContent = g.batch && g.batch.total ? fmt(left) : '—';
    $.batchLabel.textContent = g.batch && g.batch.total ? fmt(done) + ' / ' + fmt(g.batch.total) : '—';
    const pct = g.batch && g.batch.total ? Math.min(1, done / g.batch.total) : 0;
    $.batchFill.style.width = (pct * 100).toFixed(1) + '%';

    // cash preview
    const pv = g.previewCash();
    const can = pv.n > 0;
    $.cash.classList.toggle('ready', can);
    $.cashAmt.textContent = can ? '₩ ' + fmt(pv.amount) : '—';
    $.cashTag.textContent = can ? (t(this.lang, 'cash') + ' · ' + fmt(pv.n)) : (this.lang === 'kr' ? '분류한 알갱이가 없습니다' : 'nothing sorted yet');
    $.cash.setAttribute('aria-disabled', can ? 'false' : 'true');
  }

  // ---------------------------------------------------------------- panel
  buildPanel() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    const $ = this.$;
    // tools
    $.toolList.innerHTML = '';
    TOOLS.forEach((tool) => {
      const owned = st.tools.indexOf(tool.id) >= 0;
      const using = st.tool === tool.id;
      const row = document.createElement('button');
      row.className = 'row' + (using ? ' active' : '') + (owned ? '' : ' buyable');
      const price = owned ? (using ? t(L, 'use') : t(L, 'equip')) : '₩ ' + fmt(tool.cost);
      row.innerHTML =
        '<span class="row-i tool-i ' + tool.id + '"></span>' +
        '<span class="row-t"><b>' + tool.name[L] + '</b><i>' + tool.desc[L] + '</i></span>' +
        '<span class="row-p ' + (owned ? 'muted' : '') + '">' + price + '</span>';
      row.addEventListener('click', () => g.buyTool(tool.id));
      $.toolList.appendChild(row);
    });

    // devices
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

    // upgrades
    $.upgradeList.innerHTML = '';
    UPGRADES.forEach((u) => {
      const lv = st.up[u.id] || 0;
      const cost = g.upgradeCost(u.id);
      const row = document.createElement('div');
      row.className = 'row up' + (cost == null ? ' maxed' : '');
      row.innerHTML =
        '<span class="row-i up-i ' + u.id + '"></span>' +
        '<span class="row-t"><b>' + u.name[L] + '</b><i>' + u.desc[L] + '</i>' +
        '<span class="dots">' + Array.from({ length: u.max }, (_, i) => '<i class="' + (i < lv ? 'on' : '') + '"></i>').join('') + '</span></span>' +
        '<span class="row-actions"><button class="mini buy" ' + (cost == null ? 'disabled' : '') + '>' +
        (cost == null ? t(L, 'max') : '₩ ' + fmt(cost)) + '</button></span>';
      const b = row.querySelector('.mini.buy');
      if (b) b.addEventListener('click', () => g.buyUpgrade(u.id));
      $.upgradeList.appendChild(row);
    });
  }

  // --------------------------------------------------------------- modals
  openModal(html, cls) {
    const m = this.$.modal;
    m.innerHTML = '<div class="modal ' + (cls || '') + '">' + html + '</div>';
    m.classList.remove('hidden');
    this.$modalOpen = true;
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    const closeBtn = m.querySelector('.modal-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal());
    return m.firstElementChild;
  }

  closeModal() {
    this.$.modal.classList.add('hidden');
    this.$.modal.innerHTML = '';
    this.$modalOpen = false;
  }

  openHelp() {
    const L = this.lang;
    const body = t(L, 'helpBody').split('\n').map((line) => '<p>' + line + '</p>').join('');
    const html =
      '<h2>' + t(L, 'helpTitle') + '</h2>' +
      '<div class="help-grid">' +
      '<div><kbd>마우스</kbd><span>' + (L === 'kr' ? '젓가락 쓸기' : 'sweep') + '</span></div>' +
      '<div><kbd>' + (L === 'kr' ? '왼쪽' : 'LMB') + '</kbd><span>' + (L === 'kr' ? '집기' : 'pinch') + '</span></div>' +
      '<div><kbd>' + (L === 'kr' ? '오른쪽 / Shift' : 'RMB / Shift') + '</kbd><span>' + (L === 'kr' ? 'V자로 벌리기' : 'V-plow') + '</span></div>' +
      '<div><kbd>휠 / Q E</kbd><span>' + (L === 'kr' ? '벌림 조절' : 'spread') + '</span></div>' +
      '<div><kbd>Space</kbd><span>' + (L === 'kr' ? '테이블 톡' : 'table tap') + '</span></div>' +
      '</div>' + body +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'help');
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
    const m = this.openModal('<h2>' + (L === 'kr' ? '테이블' : 'Tables') + '</h2><div class="stage-list">' + rows + '</div>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>', 'stages');
    m.querySelectorAll('.stage-row').forEach((btn) => {
      btn.addEventListener('click', () => g.toStage(parseInt(btn.dataset.stage, 10)));
    });
  }

  openPrestige() {
    const g = this.game;
    const L = this.lang;
    const req = t(L, 'prestigeNeed', { n: '₩ ' + fmt(PRESTIGE.baseReq) });
    const html =
      '<h2>' + t(L, 'prestige') + '</h2>' +
      '<p>' + t(L, 'prestigeBody') + '</p>' +
      '<div class="kv"><span>×' + g.state.prestige + '</span><b>' + req + '</b></div>' +
      '<button class="primary-btn wide" id="doPrestige" ' + (g.prestigeReady() ? '' : 'disabled') + '>' + t(L, 'prestigeDo') + '</button>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    const m = this.openModal(html, 'prestige');
    const b = m.querySelector('#doPrestige');
    if (b) b.addEventListener('click', () => g.doPrestige());
  }

  openReset() {
    const L = this.lang;
    const html = '<h2>' + t(L, 'reset') + '</h2><p>' + t(L, 'resetConfirm') + '</p>' +
      '<button class="primary-btn wide danger" id="doReset">' + (L === 'kr' ? '네, 초기화' : 'Yes, reset') + '</button>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    const m = this.openModal(html, 'reset');
    m.querySelector('#doReset').addEventListener('click', () => {
      this.game.reset();
      this.closeModal();
      this.toast(t(this.lang, 'resetDone'));
    });
  }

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
}
