// 쓱싹 분류공장 — DOM UI, panels, modals, i18n wiring

import { MATERIALS, STAGES, TOOLS, DEVICES, UPGRADES, GRADE_PREVIEW, gradeFor, fmtMoney, fmt, t } from './config.js?v=20261130g';

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

const DEVICE_ICON = {
  blower: '<svg viewBox="0 0 24 24"><rect x="2.5" y="7" width="12" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8.5" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8.5 9.2v5.6M5.9 12h5.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/><path d="M14.5 10.2h6M14.5 12h6M14.5 13.8h6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".75"/></svg>',
  sieve: '<svg viewBox="0 0 24 24"><rect x="2.5" y="9" width="19" height="6" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 9v6M9 9v6M12 9v6M15 9v6M18 9v6" stroke="currentColor" stroke-width="1" opacity=".7"/><path d="M6 19h.01M12 18.4v1.2M18 19h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".65"/></svg>',
  magnet: '<svg viewBox="0 0 24 24"><path d="M5 4v7a7 7 0 0 0 14 0V4" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M5 4v3.4M19 4v3.4" stroke="currentColor" stroke-width="3.6" stroke-linecap="butt"/><path d="M9 15.6c.9 1.1 2 1.6 3 1.6s2.1-.5 3-1.6" stroke="currentColor" stroke-width="1.1" fill="none" opacity=".6"/></svg>',
  ramp: '<svg viewBox="0 0 24 24"><path d="M2.5 17.5L20 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="7" cy="14.6" r="1.5" fill="currentColor"/><circle cx="12.5" cy="11.2" r="1.5" fill="currentColor"/><circle cx="17.5" cy="8" r="1.5" fill="currentColor"/><path d="M2.5 17.5v2.5h19" stroke="currentColor" stroke-width="1" opacity=".4" fill="none"/></svg>'
};

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.refs = {};
    this.displayMoney = 0;
    this.panelBuilt = false;
    this.panelOpen = false;
    this.cardRefs = { tools: {}, devices: {}, upgrades: {} };
    this.lastSignature = '';
    this.toastTimer = null;
  }

  init() {
    const r = this.refs;
    r.money = $('#money');
    r.moneyLabel = $('#moneyLabel');
    r.stageNum = $('#stageNum');
    r.stageName = $('#stageName');
    r.stageGoal = $('#stageGoal');
    r.stageChip = $('#stageChip');
    r.panel = $('#panel');
    r.panelTitle = $('#panelTitle');
    r.panelEyebrow = document.querySelector('.panel-eyebrow');
    r.toolHeading = $('#toolHeading');
    r.toolNote = $('#toolNote');
    r.deviceHeading = $('#deviceHeading');
    r.deviceNote = $('#deviceNote');
    r.upgradeHeading = $('#upgradeHeading');
    r.toolList = $('#toolList');
    r.deviceList = $('#deviceList');
    r.upgradeList = $('#upgradeList');
    r.btnPanel = $('#btnPanel');
    r.panelBtnLabel = $('#panelBtnLabel');
    r.panelClose = $('#panelClose');
    r.btnAction = $('#btnAction');
    r.actionMain = $('#actionMain');
    r.actionSub = $('#actionSub');
    r.autoPour = $('#autoPour');
    r.autoCash = $('#autoCash');
    r.autoPourLabel = $('#autoPourLabel');
    r.autoCashLabel = $('#autoCashLabel');
    r.statBest = $('#statBest');
    r.statTotal = $('#statTotal');
    r.statBestLabel = $('#statBestLabel');
    r.statTotalLabel = $('#statTotalLabel');
    r.hopperFill = $('#hopperFill');
    r.hopperText = $('#hopperText');
    r.btnSound = $('#btnSound');
    r.btnLang = $('#btnLang');
    r.btnHelp = $('#btnHelp');
    r.btnPrestige = $('#btnPrestige');
    r.btnReset = $('#btnReset');
    r.title = $('#title');
    r.btnStart = $('#btnStart');
    r.btnContinue = $('#btnContinue');
    r.titleDesc = document.querySelector('.title-desc');
    r.titleFoot = document.querySelector('.title-foot');
    r.modalRoot = $('#modalRoot');
    r.toasts = $('#toasts');

    this.buildPanel();
    this.bindEvents();
    this.applyLanguage();
    this.syncStatic();
    this.displayMoney = this.game.state.money;
  }

  bindEvents() {
    const r = this.refs;
    const g = this.game;
    r.btnAction.addEventListener('click', () => { this.audio.click(); g.primaryAction(); this.syncStatic(true); });
    r.btnSound.addEventListener('click', () => {
      g.state.settings.muted = !g.state.settings.muted;
      this.audio.setMuted(g.state.settings.muted);
      r.btnSound.classList.toggle('muted', g.state.settings.muted);
      g.save();
    });
    r.btnLang.addEventListener('click', () => {
      g.state.settings.lang = g.state.settings.lang === 'kr' ? 'en' : 'kr';
      g.lang = g.state.settings.lang;
      document.documentElement.lang = g.lang;
      this.applyLanguage();
      this.buildPanel();
      g.save();
      this.audio.click();
    });
    r.btnHelp.addEventListener('click', () => this.openHelp());
    r.btnPrestige.addEventListener('click', () => this.openStages());
    r.btnReset.addEventListener('click', () => this.openReset());
    r.stageChip.addEventListener('click', () => this.openStages());
    r.stageChip.style.pointerEvents = 'auto';
    r.stageChip.style.cursor = 'pointer';
    r.btnPanel.addEventListener('click', () => this.togglePanel());
    r.panelClose.addEventListener('click', () => this.togglePanel(false));
    r.autoPour.addEventListener('change', () => {
      g.state.settings.autoPour = r.autoPour.checked;
      g.save();
      if (r.autoPour.checked && g.bins.every(b => b.count === 0) && g.hopper.remaining <= 0) g.startBatch();
    });
    r.autoCash.addEventListener('change', () => {
      g.state.settings.autoCash = r.autoCash.checked;
      g.save();
      this.toast(g.tr(r.autoCash.checked ? 'autoCashOn' : 'autoCashOff'));
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); g.shockwave(); }
      if (e.code === 'Escape') this.closeModal();
      if (e.code === 'KeyM') r.btnSound.click();
      if (e.code === 'Digit1') g.setTool('wood');
      if (e.code === 'Digit2') g.setTool('bamboo');
      if (e.code === 'Digit3') g.setTool('spatula');
      if (e.code === 'Digit4') g.setTool('paddle');
      this.buildPanel();
    });
  }

  // ------------------------------------------------------------- language
  applyLanguage() {
    const g = this.game, r = this.refs;
    const L = g.lang;
    document.documentElement.lang = L;
    r.moneyLabel.textContent = t(L, 'moneyLabel');
    r.panelTitle.textContent = t(L, 'panelTitle');
    r.panelEyebrow.textContent = t(L, 'panelEyebrow');
    r.toolHeading.textContent = t(L, 'tools');
    r.toolNote.textContent = t(L, 'toolsNote');
    r.deviceHeading.textContent = t(L, 'devices');
    r.deviceNote.textContent = t(L, 'devicesNote');
    r.upgradeHeading.textContent = t(L, 'upgrades');
    r.autoPourLabel.textContent = t(L, 'autoPour');
    r.autoCashLabel.textContent = t(L, 'autoCash');
    r.statBestLabel.textContent = t(L, 'bestGrade');
    r.statTotalLabel.textContent = t(L, 'totalEarned');
    r.panelBtnLabel.textContent = t(L, 'panelBtn');
    r.btnLang.textContent = L === 'kr' ? 'EN' : 'KR';
    r.btnPrestige.textContent ||= '';
    r.btnPrestige.textContent = L === 'kr' ? '공장 확장' : 'Expand';
    r.btnReset.textContent = L === 'kr' ? '초기화' : 'Reset';
    const help = r.btnHelp.querySelector('svg');
    r.titleDesc.innerHTML = t(L, 'titleDesc').replace(/\n/g, '<br/>');
    r.btnStart.querySelector('.action-main').textContent = t(L, 'newFactory');
    r.btnStart.querySelector('.action-sub').textContent = t(L, 'startStage');
    r.btnContinue.textContent = t(L, 'continue');
    r.titleFoot.innerHTML = L === 'kr'
      ? `<span class="hint-key">드래그</span> 밀기 · <span class="hint-key">클릭</span> 집기 · <span class="hint-key">Space</span> 파동`
      : `<span class="hint-key">Drag</span> sweep · <span class="hint-key">Click</span> pinch · <span class="hint-key">Space</span> wave`;
    document.querySelector('.title-eyebrow').innerHTML = L === 'kr'
      ? '<span></span>2D PHYSICS · ASMR SORTING<span></span>'
      : '<span></span>2D PHYSICS · ASMR SORTING<span></span>';
    document.querySelector('.title-en').textContent = L === 'kr' ? 'CALMSORT FACTORY' : '쓱싹 분류공장';
    document.querySelector('.title-main').textContent = L === 'kr' ? '쓱싹 분류공장' : 'CalmSort Factory';
    this.syncStatic();
  }

  // ------------------------------------------------------------- panel
  buildPanel() {
    const g = this.game, L = g.lang, r = this.refs;
    r.toolList.innerHTML = '';
    r.deviceList.innerHTML = '';
    r.upgradeList.innerHTML = '';
    this.cardRefs = { tools: {}, devices: {}, upgrades: {} };

    // tools
    for (const tool of TOOLS) {
      const owned = !!g.state.tools[tool.id];
      const active = g.state.tool === tool.id;
      const card = el('button', 'tool-card' + (active ? ' active' : '') + (owned ? '' : ' locked'));
      card.innerHTML = `
        <span class="tool-tag">${active ? '●' : owned ? '' : t(L, 'locked')}</span>
        <span class="tool-name">${tool.name[L]}</span>
        <span class="tool-desc">${tool.desc[L]}</span>
        ${owned ? '' : `<span class="tool-price">${fmtMoney(tool.cost)}</span>`}
      `;
      card.addEventListener('click', () => {
        if (owned) { g.setTool(tool.id); this.audio.click(); }
        else if (g.buyTool(tool.id)) { /* handled */ }
        else this.toast(t(L, 'notEnough'));
        this.buildPanel();
      });
      r.toolList.appendChild(card);
      this.cardRefs.tools[tool.id] = card;
    }

    // devices
    for (const id in DEVICES) {
      const def = DEVICES[id];
      const d = g.devices.find(x => x.id === id);
      const locked = g.stage.id < def.unlockStage;
      const owned = d.owned;
      const card = el('div', 'device-card' + (owned && d.on ? ' on' : '') + (locked ? ' locked' : ''));
      const pips = Array.from({ length: def.maxLevel }, (_, i) => `<i class="${i < d.level ? 'f' : ''}"></i>`).join('');
      let actions = '';
      if (locked) {
        actions = `<span class="mini-btn off">${t(L, 'lockedStage', { n: def.unlockStage })}</span>`;
      } else if (!owned) {
        actions = `<button class="mini-btn" data-buy>${fmtMoney(def.levels[0])}</button>`;
      } else if (d.level < def.maxLevel) {
        actions = `<button class="mini-btn" data-up>${fmtMoney(def.levels[d.level])}</button>
                   <button class="dev-toggle ${d.on ? 'on' : ''}" data-toggle><i></i></button>`;
      } else {
        actions = `<button class="dev-toggle ${d.on ? 'on' : ''}" data-toggle><i></i></button>`;
      }
      const flip = (owned && (id === 'blower' || id === 'sieve' || id === 'magnet'))
        ? `<button class="mini-btn off" data-flip title="방향">${d.dir > 0 ? '→' : '←'}</button>` : '';
      card.innerHTML = `
        <div class="dev-ico">${DEVICE_ICON[id]}</div>
        <div class="dev-body">
          <div class="dev-name">${def.name[L]}${owned ? `<span class="dev-lv">${pips}</span>` : ''}</div>
          <div class="dev-desc">${locked ? t(L, 'lockedStage', { n: def.unlockStage }) : def.desc[L]}</div>
        </div>
        <div class="dev-actions">${flip}${actions}</div>
      `;
      const buyBtn = card.querySelector('[data-buy]');
      if (buyBtn) buyBtn.addEventListener('click', () => {
        if (!g.buyDevice(id)) this.toast(t(L, 'notEnough'));
        this.buildPanel();
      });
      const upBtn = card.querySelector('[data-up]');
      if (upBtn) upBtn.addEventListener('click', () => {
        if (!g.upgradeDevice(id)) this.toast(t(L, 'notEnough'));
        this.buildPanel();
      });
      const tg = card.querySelector('[data-toggle]');
      if (tg) tg.addEventListener('click', (e) => {
        e.stopPropagation();
        g.toggleDevice(id);
        this.buildPanel();
      });
      const fl = card.querySelector('[data-flip]');
      if (fl) fl.addEventListener('click', (e) => { e.stopPropagation(); g.flipDevice(id); this.buildPanel(); });
      r.deviceList.appendChild(card);
      this.cardRefs.devices[id] = card;
    }

    // upgrades
    for (const up of UPGRADES) {
      const lv = g.state.upgrades[up.id] || 0;
      const maxed = lv >= up.max;
      const card = el('div', 'upgrade-card' + (maxed ? ' max' : ''));
      card.innerHTML = `
        <div>
          <div class="up-name">${up.name[L]} <span class="up-lv">${lv}/${up.max}</span></div>
          <div class="up-desc">${up.desc[L]}</div>
        </div>
        <div>${maxed ? `<span class="mini-btn off">${t(L, 'max')}</span>` : `<button class="mini-btn" data-up>${fmtMoney(up.costs[lv])}</button>`}</div>
      `;
      const b = card.querySelector('[data-up]');
      if (b) b.addEventListener('click', () => {
        if (!g.buyUpgrade(up.id)) this.toast(t(L, 'notEnough'));
        this.buildPanel();
      });
      r.upgradeList.appendChild(card);
    }
    r.toolList.querySelectorAll('.tool-card').forEach(c => c.style.pointerEvents = 'auto');

    this.panelBuilt = true;
    // affordability pass
    this.refreshShopAffordability();
  }

  refreshShopAffordability() {
    const g = this.game;
    const money = g.state.money;
    document.querySelectorAll('.mini-btn[data-buy], .mini-btn[data-up]').forEach(b => {
      const txt = b.textContent.replace(/[^0-9]/g, '');
      const cost = parseInt(txt || '0', 10);
      b.disabled = money < cost;
    });
    document.querySelectorAll('.tool-card.locked').forEach(c => {
      const price = c.querySelector('.tool-price');
      if (!price) return;
      const cost = parseInt(price.textContent.replace(/[^0-9]/g, '') || '0', 10);
      c.style.opacity = money < cost ? 0.5 : 1;
    });
  }

  togglePanel(force) {
    const open = force != null ? force : !this.panelOpen;
    this.panelOpen = open;
    this.refs.panel.classList.toggle('open', open);
    if (open) this.buildPanel();
  }

  // ------------------------------------------------------------- sync
  syncStatic(instant) {
    const g = this.game, r = this.refs, L = g.lang;
    const st = g.stage;
    r.stageNum.textContent = String(st.id).padStart(2, '0');
    r.stageName.textContent = st.name[L];
    r.stageGoal.textContent = st.goal[L];
    r.autoPour.checked = !!g.state.settings.autoPour;
    r.autoCash.checked = !!g.state.settings.autoCash;
    r.btnSound.classList.toggle('muted', !!g.state.settings.muted);
    r.statBest.textContent = g.state.stats.best || '—';
    r.statTotal.textContent = fmtMoney(g.state.stats.earned || 0);
    // action button
    const anyBin = g.bins.some(b => b.count > 0);
    let main, sub = '';
    if (anyBin) {
      let sum = 0;
      for (const b of g.bins) if (b.count) sum += g.binPayout(b).sum;
      main = t(L, 'cashIn');
      sub = fmtMoney(sum);
    } else if (g.hopper && g.hopper.remaining > 0) {
      main = t(L, 'dump');
      sub = `${g.hopper.remaining} / ${g.hopper.total}`;
    } else {
      main = t(L, 'nextBatch');
      sub = t(L, 'batch');
    }
    r.actionMain.textContent = main;
    r.actionSub.textContent = sub;
    r.btnAction.disabled = false;
    if (this.panelBuilt) this.refreshShopAffordability();
  }

  tick(dt) {
    const g = this.game, r = this.refs;
    // money count-up
    const target = g.state.money;
    if (Math.abs(target - this.displayMoney) > 0.5) {
      this.displayMoney += (target - this.displayMoney) * Math.min(1, dt * 9);
      if (Math.abs(target - this.displayMoney) < 0.6) this.displayMoney = target;
    } else this.displayMoney = target;
    r.money.textContent = fmtMoney(this.displayMoney);
    // action button label refresh (cheap string compare)
    const anyBin = g.bins.some(b => b.count > 0);
    const hop = g.hopper ? g.hopper.remaining : 0;
    let sum = 0;
    for (const b of g.bins) if (b.count) sum += g.binPayout(b).sum;
    const sig = `${anyBin ? 1 : 0}|${hop}|${Math.round(sum)}|${g.state.stats.best}`;
    if (sig !== this.lastSignature) {
      this.lastSignature = sig;
      this.syncStatic();
    }
    // hopper meter
    const tot = g.hopper ? g.hopper.total : 0;
    const rem = g.hopper ? g.hopper.remaining : 0;
    const pct = tot ? (1 - rem / tot) * 100 : 0;
    r.hopperFill.style.width = pct.toFixed(1) + '%';
    r.hopperText.textContent = `${t(g.lang, 'batch')} ${Math.round(pct)}%`;
    r.statBest.textContent = g.state.stats.best || '—';
    if (this.panelBuilt && Math.abs(target - (this.lastAfford || 0)) > 1) {
      this.lastAfford = target;
      this.refreshShopAffordability();
    }
  }

  toast(text, cls) {
    const n = el('div', 'toast' + (cls ? ' ' + cls : ''), text);
    this.refs.toasts.appendChild(n);
    setTimeout(() => n.remove(), 2700);
  }

  // ------------------------------------------------------------- modals
  closeModal() {
    this.refs.modalRoot.classList.add('hidden');
    this.refs.modalRoot.innerHTML = '';
  }

  openModal(html) {
    const root = this.refs.modalRoot;
    root.classList.remove('hidden');
    root.innerHTML = '';
    const m = el('div', 'modal', html);
    root.appendChild(m);
    root.onclick = (e) => { if (e.target === root) this.closeModal(); };
    return m;
  }

  openHelp() {
    const g = this.game, L = g.lang;
    const m = this.openModal(`
      <div class="modal-sub">HOW TO PLAY</div>
      <h2>${t(L, 'helpTitle')}</h2>
      <h3>${L === 'kr' ? '조작' : 'CONTROLS'}</h3>
      <ul>
        <li><b>${t(L, 'helpDrag')}</b> — ${L === 'kr' ? '왼쪽 버튼을 누른 채 움직이면 젓가락이 알갱이를 밀어냅니다.' : 'Hold the left button and move to sweep grains.'}</li>
        <li><b>${t(L, 'helpClick')}</b> — ${L === 'kr' ? '짧게 클릭하면 알갱이를 집고, 다시 클릭하면 놓습니다.' : 'A short click pinches a grain; click again to drop it.'}</li>
        <li><b>${t(L, 'helpSpace')}</b> — ${L === 'kr' ? '충격파로 주변을 밀어냅니다. 원석은 너무 세게 치면 깨집니다.' : 'A shockwave pushes everything nearby. Gems crack if hit too hard.'}</li>
      </ul>
      <h3>${L === 'kr' ? '정산 등급' : 'CASH-IN GRADES'}</h3>
      <p style="margin:4px 0 0">${L === 'kr' ? '트레이 순도가 높을수록 배율이 붙습니다. 섞여 있어도 버리지 않고 기본가로 정산됩니다.' : 'Higher tray purity multiplies the payout. Mixed trays still cash in at base rate.'}</p>
      <div class="prestige-grid" style="grid-template-columns:repeat(5,1fr)">
        ${GRADE_PREVIEW.map(gp => `<div class="prestige-cell" style="text-align:center"><span>${gp.key}</span><b style="font-size:13px">${gp.min}</b><div style="font-size:9px;color:var(--muted);margin-top:3px">×${gp.mult}</div></div>`).join('')}
      </div>
      <h3>${L === 'kr' ? '설비' : 'EQUIPMENT'}</h3>
      <ul>
        <li>${L === 'kr' ? '<b>송풍기</b> — 무게가 가벼운 알갱이만 옆으로 날립니다.' : '<b>Blower</b> — blows only the light grains sideways.'}</li>
        <li>${L === 'kr' ? '<b>진동 체</b> — 작은 알갱이만 아래로 통과시킵니다.' : '<b>Sieve</b> — only small grains fall through.'}</li>
        <li>${L === 'kr' ? '<b>전자석 레일</b> — 쇠붙이(강구·캔)만 끌어 모읍니다.' : '<b>Magnet rail</b> — pulls only metal (steel, cans).'}</li>
        <li>${L === 'kr' ? '<b>경사 진동판</b> — 둥근 알갱이만 굴러 내려갑니다.' : '<b>Shaker ramp</b> — only round grains roll down.'}</li>
      </ul>
      <p style="margin-top:14px;color:var(--muted);font-size:11px">${L === 'kr' ? '장치는 패널에서 구매한 뒤 작업대에서 드래그해 위치를 옮길 수 있습니다.' : 'Buy devices in the gear panel, then drag them on the bench to reposition.'}</p>
      <div class="modal-actions"><button class="primary-btn" data-close><span class="action-main">${t(L, 'close')}</span></button></div>
    `);
    m.querySelector('[data-close]').addEventListener('click', () => { this.audio.click(); this.closeModal(); });
  }

  openStages() {
    const g = this.game, L = g.lang;
    const rows = STAGES.map(st => {
      const unlocked = st.id <= (g.state.maxStage || 1);
      const cur = g.stage.id === st.id;
      let right = '';
      if (cur) right = `<span class="mini-btn off">${t(L, 'currentStage')}</span>`;
      else if (unlocked) right = `<button class="mini-btn" data-go="${st.id}">${L === 'kr' ? '이동' : 'Go'}</button>`;
      else right = `<button class="mini-btn" data-unlock="${st.id}">${fmtMoney(st.unlockCost)}</button>`;
      return `<div class="stage-row ${cur ? 'cur' : ''} ${unlocked ? '' : 'lock'}">
        <span class="sidx">${String(st.id).padStart(2, '0')}</span>
        <div><div class="sname">${st.name[L]}</div><div class="sdesc">${st.goal[L]}</div></div>
        <div>${right}</div>
      </div>`;
    }).join('');
    const pr = g.state.prestige || 0;
    const req = g.prestigeReq();
    const ready = g.prestigeReady();
    const m = this.openModal(`
      <div class="modal-sub">FACTORY LINES</div>
      <h2>${t(L, 'stageList')}</h2>
      <div class="stage-list">${rows}</div>
      <h3 style="margin-top:22px">${t(L, 'prestigeTitle')}</h3>
      <p style="margin:2px 0 0">${t(L, 'prestigeBody')}</p>
      <div class="prestige-grid">
        <div class="prestige-cell"><span>${t(L, 'prestigeHave')}</span><b>${pr}</b></div>
        <div class="prestige-cell"><span>+${L === 'kr' ? '정산 배율' : 'PAYOUT'}</span><b>+${Math.round(pr * 12)}%</b></div>
      </div>
      ${ready
        ? `<div class="modal-actions"><button class="ghost-btn" data-close>${t(L, 'close')}</button><button class="primary-btn" data-prestige><span class="action-main">${t(L, 'prestigeDo')}</span></button></div>`
        : `<p style="color:var(--muted);font-size:11px;margin-top:8px">${t(L, 'prestigeNeed', { n: fmtMoney(req) })} — ${fmtMoney(g.state.stats.stage5 || 0)}</p>
           <div class="modal-actions"><button class="ghost-btn" data-close>${t(L, 'close')}</button></div>`}
    `);
    m.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      g.setStage(parseInt(b.dataset.go, 10));
      this.buildPanel(); this.closeModal(); this.syncStatic();
    }));
    m.querySelectorAll('[data-unlock]').forEach(b => b.addEventListener('click', () => {
      if (!g.unlockStage(parseInt(b.dataset.unlock, 10))) this.toast(t(L, 'notEnough'));
      this.buildPanel(); this.closeModal(); this.syncStatic();
    }));
    const pc = m.querySelector('[data-prestige]');
    if (pc) pc.addEventListener('click', () => {
      g.doPrestige();
      this.buildPanel(); this.closeModal(); this.syncStatic();
      this.toast(t(L, 'prestigeTitle'));
    });
    m.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => this.closeModal()));
  }

  openReset() {
    const g = this.game, L = g.lang;
    const m = this.openModal(`
      <div class="modal-sub">RESET</div>
      <h2>${L === 'kr' ? '정말 초기화할까요?' : 'Reset everything?'}</h2>
      <p>${t(L, 'resetConfirm')}</p>
      <div class="modal-actions">
        <button class="ghost-btn" data-no>${t(L, 'no')}</button>
        <button class="primary-btn" data-yes><span class="action-main">${t(L, 'yes')}</span></button>
      </div>
    `);
    m.querySelector('[data-no]').addEventListener('click', () => this.closeModal());
    m.querySelector('[data-yes]').addEventListener('click', () => {
      g.reset();
      this.buildPanel();
      this.closeModal();
      this.syncStatic();
      this.toast(t(L, 'resetDone'));
    });
  }

  confirmNew(onYes) {
    const L = this.game.lang;
    const m = this.openModal(`
      <div class="modal-sub">NEW FACTORY</div>
      <h2>${L === 'kr' ? '새 공장을 열까요?' : 'Open a new factory?'}</h2>
      <p>${L === 'kr' ? '지금까지의 자금·설비·도구가 모두 사라지고 STAGE 01부터 다시 시작합니다. 이어서 하시려면 취소를 눌러 주세요.' : 'All money, devices and tools are cleared and you start again at STAGE 01.'}</p>
      <div class="modal-actions">
        <button class="ghost-btn" data-no>${L === 'kr' ? '취소' : 'Cancel'}</button>
        <button class="primary-btn" data-yes><span class="action-main">${L === 'kr' ? '새로 시작' : 'Start over'}</span></button>
      </div>
    `);
    m.querySelector('[data-no]').addEventListener('click', () => this.closeModal());
    m.querySelector('[data-yes]').addEventListener('click', () => { this.closeModal(); onYes(); });
  }

  showTitle(hasSave) {
    this.refs.title.classList.remove('hidden-title');
    this.refs.btnContinue.classList.toggle('hidden', !hasSave);
  }

  hideTitle() {
    this.refs.title.classList.add('hidden-title');
  }
}
