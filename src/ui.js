// 쓱싹 분류대 v16.1 — HUD · 정산 · 별자리 화면 컨트롤러

import { STAGES, STAGE_BY_ID, NODES, BRANCHES, AUGMENT_BY_ID, EQUIPMENT, RELICS, RELIC_BY_ID, ROULETTE, fmt, fmtTime, RUN, gradeFor } from './config.js?v=20261202v16.1';
import { NodeTreeView } from './tree.js?v=20261202v16.1';

const $id = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    game.ui = this;
    this.dom = {
      body: document.body,
      stage: $id('stage'),
      timeValue: $id('timeValue'),
      timeFill: $id('timeFill'),
      timerBlock: $id('timerBlock'),
      comboMult: $id('comboMult'),
      comboName: $id('comboName'),
      comboCount: $id('comboCount'),
      comboFill: $id('comboFill'),
      feverFill: $id('feverFill'),
      comboBlock: $id('comboBlock'),
      manaValue: $id('manaValue'),
      scoreValue: $id('scoreValue'),
      bestValue: $id('bestValue'),
      stageNum: $id('stageNum'),
      stageName: $id('stageName'),
      stageGoal: $id('stageGoal'),
      waveNum: $id('waveNum'),
      waveFill: $id('waveFill'),
      waveNeed: $id('waveNeed'),
      waveTag: $id('waveTag'),
      jackpotTag: $id('jackpotTag'),
      augmentTag: $id('augmentTag'),
      gearIcon: $id('gearIcon'),
      gearName: $id('gearName'),
      gearMode: $id('gearMode'),
      gearTag: $id('gearTag'),
      supplyFill: $id('supplyFill'),
      supplyRate: $id('supplyRate'),
      supplyChutes: $id('supplyChutes'),
      startHintTitle: $id('startHintTitle'),
      startHintSub: $id('startHintSub'),
      stAugCards: $id('stAugCards'),
      stAugment: $id('stAugment'),
      hopperChips: $id('hopperChips'),
      // v16
      relicBar: $id('relicBar'),
      rbSlots: $id('rbSlots'),
      rbCount: $id('rbCount'),
      stRelics: $id('stRelics'),
      stRelicMeta: $id('stRelicMeta'),
      stRelicEquipped: $id('stRelicEquipped'),
      stRelicCards: $id('stRelicCards'),
      stRoulette: $id('stRoulette'),
      srWheel: $id('srWheel'),
      srNeedle: $id('srNeedle'),
      srLabels: $id('srLabels'),
      srResult: $id('srResult'),
      srOdds: $id('srOdds'),
      btnRoulette: $id('btnRoulette'),
      btnSettleKeep: $id('btnSettleKeep'),
      startHint: $id('startHint'),
      shockHint: $id('shockHint'),
      fps: $id('fps'),
      toasts: $id('toasts'),
      title: $id('titleScreen'),
      startSub: $id('startSub'),
      titleRecord: $id('titleRecord'),
      settle: $id('settleScreen'),
      stStageNum: $id('stStageNum'),
      stStageName: $id('stStageName'),
      stRunTime: $id('stRunTime'),
      stGear: $id('stGear'),
      stRank: $id('stRank'),
      stScore: $id('stScore'),
      stBest: $id('stBest'),
      stMana: $id('stMana'),
      stManaTotal: $id('stManaTotal'),
      stGrid: $id('stGrid'),
      stColors: $id('stColors'),
      treeScreen: $id('treeScreen'),
      treeCanvas: $id('treeCanvas'),
      treeMana: $id('treeMana'),
      treeProgress: $id('treeProgress'),
      treeLegend: $id('treeLegend'),
      tpEmpty: $id('tpEmpty'),
      tpBody: $id('tpBody'),
      tpBranch: $id('tpBranch'),
      tpName: $id('tpName'),
      tpDesc: $id('tpDesc'),
      tpEffect: $id('tpEffect'),
      tpCost: $id('tpCost'),
      tpState: $id('tpState'),
      btnBuyNode: $id('btnBuyNode'),
      stagePicker: $id('stagePicker'),
      treeRunSub: $id('treeRunSub'),
      settings: $id('settingsModal'),
      setSound: $id('setSound'),
      setShake: $id('setShake'),
      setFps: $id('setFps')
    };
    this.last = {};
    this.lastWave = 0;
    this.treeOpen = false;
    this.settleOpen = false;
    this.shockReady = true;
    this.hopChips = [];
    this.relicChips = [];
    this.relicPulseT = {};
    this.rouletteBusy = false;
    this.rouletteShown = null;
    this.tree = new NodeTreeView(this.dom.treeCanvas, game, {
      onSelect: (id) => this.updateTreePanel(id),
      onBuy: (res, id) => this.onBuy(res, id)
    });
    this.bind();
    this.buildLegend();
    this.buildStagePicker();
    this.syncSound();
    this.syncAll();
  }

  // ───────────────────────────────────────────────────────────────── 이벤트
  bind() {
    const g = this.game;
    $id('btnStart').addEventListener('click', () => { g.audio && g.audio.resume(); this.startRun(); });
    $id('btnTree').addEventListener('click', () => this.openTree());
    $id('stageChip').addEventListener('click', () => this.openTree());
    $id('btnTitleTree').addEventListener('click', () => this.openTree());
    $id('btnTitleReset').addEventListener('click', () => this.resetProgress());
    $id('btnSound').addEventListener('click', () => this.toggleSound());
    $id('btnSettings').addEventListener('click', () => this.openSettings());
    $id('btnSettingsClose').addEventListener('click', () => this.closeSettings());
    $id('settingsModal').addEventListener('click', (e) => { if (e.target === this.dom.settings) this.closeSettings(); });
    $id('btnTreeClose').addEventListener('click', () => this.closeTree());
    $id('btnBuyNode').addEventListener('click', () => this.tree.buySelected());
    $id('btnTreeRun').addEventListener('click', () => {
      const stage = g.state.stage;
      this.closeTree(true);
      this.startRun(stage);
    });
    $id('btnSettleTree').addEventListener('click', () => { this.hideSettlement(); this.openTree(); });
    $id('btnSettleAgain').addEventListener('click', () => {
      const stage = (g.lastSummary && g.lastSummary.stage) || g.state.stage;
      this.hideSettlement();
      this.startRun(stage);
    });
    $id('btnSettleTitle').addEventListener('click', () => { this.hideSettlement(); this.showTitle(); });
    // v16 유물 · 룰렛
    if (this.dom.btnRoulette) this.dom.btnRoulette.addEventListener('click', () => this.playRoulette());
    if (this.dom.btnSettleKeep) this.dom.btnSettleKeep.addEventListener('click', () => this.keepSettle());
    $id('setSound').addEventListener('change', (e) => { g.state.muted = !e.target.checked; this.applySound(); g.audio && g.audio.setMuted(g.state.muted); this.syncSound(); g.save(); });
    $id('setShake').addEventListener('change', (e) => { g.state.settings.shake = e.target.checked; g.save(); });
    $id('setFps').addEventListener('change', (e) => { g.state.settings.fps = e.target.checked; this.setFps(e.target.checked, window.__fps || 60); g.save(); });
    $id('btnReset').addEventListener('click', () => this.resetProgress());
    window.addEventListener('resize', () => { if (this.treeOpen) this.tree.resize(); });
  }

  buildLegend() {
    const rows = Object.keys(BRANCHES).map((k) => {
      const b = BRANCHES[k];
      return `<div class="tl-row"><i class="tl-dot" style="background:${b.color};color:${b.color}"></i>${b.label}</div>`;
    });
    rows.push('<div class="tl-row" style="opacity:.55">드래그 이동 · 휠 확대 · 클릭 선택</div>');
    this.dom.treeLegend.innerHTML = rows.join('');
  }

  buildStagePicker() {
    this.dom.stagePicker.innerHTML = '';
    for (const st of STAGES) {
      const b = document.createElement('button');
      b.className = 'stage-pick';
      b.dataset.stage = st.id;
      b.innerHTML = `<b>${st.name}</b><span>${Math.round(this.game.fx.time + (st.timeAdd || 0))}초 · ×${st.valueMul.toFixed(1)}</span>`;
      b.addEventListener('click', () => this.pickStage(st.id));
      this.dom.stagePicker.appendChild(b);
    }
    this.syncStagePicker();
  }

  syncStagePicker() {
    const g = this.game;
    for (const b of this.dom.stagePicker.querySelectorAll('.stage-pick')) {
      const st = STAGE_BY_ID[b.dataset.stage];
      const unlocked = st.idx <= g.fx.stageMax;
      b.classList.toggle('locked', !unlocked);
      b.classList.toggle('on', g.state.stage === st.id);
      b.title = unlocked ? '' : `별자리에서 '${st.name} 개방' 노드를 해금하세요`;
    }
  }

  pickStage(id) {
    const g = this.game;
    const st = STAGE_BY_ID[id];
    if (!st) return;
    if (st.idx > g.fx.stageMax) {
      this.toast('아직 잠긴 테이블입니다 — 별자리에서 개방하세요', 'bad');
      g.audio && g.audio.deny();
      return;
    }
    g.state.stage = id;
    g.layout(g.viewW, g.viewH);
    g.applyStageGrainMix();
    g.save();
    this.syncStagePicker();
    this.syncTree();
    this.tree.select(null);
    this.updateTreePanel(null);
    this.syncAll();
    this.toast(st.name + ' 선택', 'gold');
  }

  // ─────────────────────────────────────────────────────────────── 런 흐름
  startRun(stageId) {
    const g = this.game;
    const target = g.safeStageId ? g.safeStageId(stageId || g.state.stage) : (stageId || g.state.stage);
    if (target !== (stageId || g.state.stage)) this.toast('잠긴 테이블이라 열린 테이블로 시작합니다', 'bad');
    const res = g.startRun(target);
    if (!res.ok) {
      this.toast(res.reason === 'locked' ? '잠긴 테이블입니다' : '시작할 수 없습니다', 'bad');
      return false;
    }
    this.dom.title.classList.add('hidden');
    this.dom.settle.classList.add('hidden');
    this.dom.treeScreen.classList.add('hidden');
    this.treeOpen = false;
    this.settleOpen = false;
    this.dom.startHint.classList.remove('gone');
    this.syncStartHint();
    this.dom.shockHint.classList.toggle('hidden', !g.fx.shockUnlock);
    this.lastWave = 0;
    this.syncAll();
    this.syncAugmentTag();
    this.syncGear();
    return true;
  }

  syncStartHint() {
    const g = this.game;
    const info = g.gearInfo();
    this.dom.startHintTitle.textContent = info.tip;
    this.dom.startHintSub.textContent = info.desc;
    if (this.dom.startHint) {
      const ico = this.dom.startHint.querySelector('.sh-ico');
      if (ico) ico.textContent = info.icon;
      if (ico) ico.style.color = info.color;
    }
  }

  // v15: 현재 장비 표시
  syncGear() {
    const g = this.game;
    if (!this.dom.gearName || !g.gearInfo) return;
    const info = g.gearInfo();
    const modeLabel = info.auto ? '자동 선별' : '방향 스치기';
    if (this.last.gear !== info.lvl) {
      this.dom.gearIcon.textContent = info.icon;
      this.dom.gearName.textContent = info.name;
      if (this.dom.gearMode) this.dom.gearMode.textContent = 'Lv.' + info.lvl + ' · ' + modeLabel;
      this.dom.gearTag.style.setProperty('--gear', info.color);
      this.last.gear = info.lvl;
    }
  }

  showTitle() {
    const g = this.game;
    this.dom.startHint.classList.add('gone');
    this.dom.title.classList.remove('hidden');
    this.dom.settle.classList.add('hidden');
    this.dom.treeScreen.classList.add('hidden');
    this.treeOpen = false;
    this.settleOpen = false;
    if (g.mode !== 'run') g.mode = 'title';
    this.syncTitleRecord();
    this.syncAll();
  }

  syncTitleRecord() {
    const g = this.game;
    const best = Object.entries(g.state.best || {}).sort((a, b) => b[1] - a[1])[0];
    let txt = '아직 기록이 없습니다';
    if (best) {
      const st = STAGE_BY_ID[best[0]];
      txt = `최고 기록 ${fmt(best[1])}점 · ${st ? st.name : best[0]} · ${g.state.runs}런`;
    } else if (g.state.runs > 0) {
      txt = `${g.state.runs}런 진행 · 마력 ${fmt(g.state.mana)}`;
    }
    this.dom.titleRecord.textContent = txt;
    const st = g.stage();
    const gi = g.gearInfo ? g.gearInfo() : null;
    this.dom.startSub.textContent = `STAGE ${String(st.idx).padStart(2, '0')} · ${Math.round(g.fx.time + st.timeAdd)}초 · ${gi ? gi.name : st.drop + '알'}`;
  }

  // ───────────────────────────────────────────────────────────────── 정산
  showSettlement(summary) {
    if (!summary) return;
    const g = this.game;
    this.dom.startHint.classList.add('gone');
    this.settleOpen = true;
    const d = this.dom;
    d.title.classList.add('hidden');
    d.treeScreen.classList.add('hidden');
    d.settle.classList.remove('hidden');
    d.stStageNum.textContent = String(summary.stageIdx).padStart(2, '0');
    d.stStageName.textContent = summary.stageName;
    d.stRunTime.textContent = Math.round(summary.runTime) + '초 런 · ' + (summary.gearName || '나무 젓가락');
    d.stGear.textContent = (summary.gearName || '나무 젓가락') + ' (Lv.' + (summary.gearLvl || 1) + ')';
    d.stGear.style.color = (EQUIPMENT[(summary.gearLvl || 1) - 1] || EQUIPMENT[0]).color;
    d.stRank.textContent = summary.rank;
    d.stRank.style.color = summary.rankColor;
    d.stRank.style.textShadow = `0 0 34px ${summary.rankColor}66`;
    d.stScore.textContent = fmt(summary.score);
    d.stBest.classList.toggle('hidden', !summary.best);
    d.stMana.textContent = '+' + fmt(summary.mana);
    d.stManaTotal.textContent = fmt(g.state.mana);
    const grid = [
      ['분류한 알갱이', fmt(summary.collected) + '알'],
      ['최고 콤보', fmt(summary.maxCombo) + ''],
      ['도달 웨이브', 'WAVE ' + summary.waves],
      ['잭팟', '×' + (summary.jackpots || 0) + '회'],
      ['보스 파쇄', fmt(summary.bossKills || 0) + '개'],
      ['기믹 콩', fmt(summary.gimmickSum || 0) + '알']
    ];
    d.stGrid.innerHTML = grid.map(([k, v], i) =>
      `<div class="st-cell" style="animation-delay:${0.04 * i}s"><span>${k}</span><b>${v}</b></div>`
    ).join('');
    d.stColors.innerHTML = (summary.byColor || []).map((c) =>
      `<div class="st-color"><i style="background:${c.color};color:${c.color}"></i>${c.name}<b>${c.count}</b></div>`
    ).join('');
    this.renderRelicCards();
    this.buildRoulette();
    this.rouletteBusy = false;
    this.syncRouletteState();
    if (this.dom.srNeedle) {
      this.dom.srNeedle.style.transition = 'none';
      this.dom.srNeedle.style.transform = 'rotate(0deg)';
    }
    this._relicKey = '';
    this.syncRelicBar();
    g.audio && g.audio.settle && g.audio.settle(summary.rank);
  }

  // ───────────────────────────────────────────── v14: 런 증강 카드
  renderAugmentCards() {
    const g = this.game;
    if (!this.dom.stAugCards) return;
    const offer = (g.augmentOffer && g.augmentOffer.length ? g.augmentOffer : g.rollAugments(3)) || [];
    const picked = g.state.augment;
    this.dom.stAugCards.innerHTML = offer.map((id) => {
      const a = AUGMENT_BY_ID[id];
      if (!a) return '';
      const on = picked === id;
      return `<button class="sa-card${on ? ' on' : ''}" data-aug="${id}" style="--tone:${a.tone}">
        <span class="sa-ico">${a.icon}</span>
        <b>${a.name}</b>
        <i>${a.desc}</i>
        <em>${on ? '적용됨' : '선택'}</em>
      </button>`;
    }).join('');
    for (const el of this.dom.stAugCards.querySelectorAll('.sa-card')) {
      el.addEventListener('click', () => this.pickAugment(el.dataset.aug));
    }
  }

  pickAugment(id) {
    const g = this.game;
    const res = g.chooseAugment(id);
    if (!res.ok) return;
    this.renderAugmentCards();
    this.toast(`다음 런 증강: ${res.augment.name} — ${res.augment.desc}`, 'gold');
    this.syncAugmentTag();
  }

  syncAugmentTag() {
    const g = this.game;
    const a = g.fx && g.fx.augment ? g.fx.augment : g.augmentInfo();
    const el = this.dom.augmentTag;
    if (!el) return;
    if (!a) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = `<span>${a.icon}</span><b>${a.name}</b><i>${a.desc}</i>`;
    el.style.setProperty('--tone', a.tone || '#ffd75e');
  }

  hideSettlement() {
    this.settleOpen = false;
    this.dom.settle.classList.add('hidden');
  }

  // ═════════════════════════════════════════ v16 유물 슬롯 바 / 정산 유물
  syncRelicBar() {
    const g = this.game;
    const bar = this.dom.relicBar;
    if (!bar) return;
    const slots = g.relicSlots();
    const list = g.state.relics || [];
    const key = slots + '|' + list.join(',');
    if (key !== this._relicKey) {
      this._relicKey = key;
      this.relicChips = [];
      this.dom.rbSlots.innerHTML = '';
      for (let i = 0; i < slots; i++) {
        const r = RELIC_BY_ID[list[i]];
        const el = document.createElement('div');
        el.className = 'rb-card' + (r ? '' : ' empty');
        el.style.setProperty('--tone', r ? r.tone : 'rgba(255,255,255,.25)');
        el.innerHTML = r
          ? `<span class="rb-ico">${r.icon}</span><b>${r.name}</b><i>${r.kind}</i><em></em>`
          : `<span class="rb-ico">＋</span><b>빈 슬롯</b><i>런을 끝내면 유물</i><em></em>`;
        this.dom.rbSlots.appendChild(el);
        this.relicChips.push({ el, id: r ? r.id : null });
      }
      if (this.dom.rbCount) this.dom.rbCount.textContent = `${list.length} / ${slots}`;
    }
    bar.classList.toggle('hidden', g.mode !== 'run');
  }

  // 유물 발동 — 카드 번쩍 + 튀어오르기 + 배율 텍스트
  pulseRelicCard(kind, text) {
    const g = this.game;
    if (!this.relicChips || !this.relicChips.length) return;
    for (const chip of this.relicChips) {
      if (!chip.id) continue;
      const r = RELIC_BY_ID[chip.id];
      if (!r) continue;
      const hit = r.kind === kind || (kind === 'combo' && r.fx.comboStep) || kind === 'meta';
      if (!hit) continue;
      const el = chip.el;
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
      const em = el.querySelector('em');
      if (em) { em.textContent = text || ''; }
      setTimeout(() => el.classList.remove('flash'), 700);
    }
  }

  renderRelicCards() {
    const g = this.game;
    if (!this.dom.stRelicCards) return;
    const info = g.relicInfo ? g.relicInfo() : { slots: 3, equipped: [], offer: [] };
    const offer = (g.relicOffer && g.relicOffer.length ? g.relicOffer : g.rollRelics(g.relicOfferSize())) || [];
    g.relicOffer = offer;
    if (this.dom.stRelicMeta) this.dom.stRelicMeta.textContent = `${info.slots}칸 · ${(g.state.relics || []).length}장`;
    if (this.dom.stRelicEquipped) {
      this.dom.stRelicEquipped.innerHTML = (g.state.relics || []).map((id) => {
        const r = RELIC_BY_ID[id];
        return r ? `<span class="rb-mini" style="--tone:${r.tone}"><i>${r.icon}</i>${r.name}</span>` : '';
      }).join('') || '<span class="rb-none">아직 모은 유물이 없다</span>';
    }
    const full = (g.state.relics || []).length >= info.slots;
    this.dom.stRelicCards.innerHTML = offer.map((id) => {
      const r = RELIC_BY_ID[id];
      if (!r) return '';
      return `<button class="sa-card relic-card" data-relic="${id}" style="--tone:${r.tone}">
        <span class="sa-ico">${r.icon}</span>
        <b>${r.name}<small>${r.rarity}</small></b>
        <i>${r.desc}</i>
        <em>${full ? '교체' : '장착'}</em>
      </button>`;
    }).join('');
    for (const el of this.dom.stRelicCards.querySelectorAll('.relic-card')) {
      el.addEventListener('click', () => this.pickRelic(el.dataset.relic));
    }
  }

  pickRelic(id) {
    const g = this.game;
    const res = g.chooseRelic(id);
    if (!res.ok) {
      if (res.reason === 'owned') this.toast('이미 가진 유물입니다', 'bad');
      return;
    }
    const a = res.relic;
    if (res.replaced) this.toast(`'${res.replaced.name}' → '${a.name}' 교체`, 'gold');
    else this.toast(`유물 장착: ${a.name} — ${a.desc}`, 'gold');
    this._relicKey = '';
    this.syncRelicBar();
    this.renderRelicCards();
    this.syncAll();
  }

  // ═════════════════════════════════════════ v16 정산 더블 룰렛
  buildRoulette() {
    if (!this.dom.srLabels) return;
    const table = this.game.rouletteTable();
    this.dom.srWheel.style.setProperty('--seg', table.map((o, i) => `${o.color} ${i * (360 / table.length)}deg ${(i + 1) * (360 / table.length)}deg`).join(', '));
    this.dom.srLabels.innerHTML = table.map((o, i) => {
      const a = (i + 0.5) * (360 / table.length) - 90;
      const rad = (a * Math.PI) / 180;
      const x = 50 + Math.cos(rad) * 36;
      const y = 50 + Math.sin(rad) * 36;
      return `<span style="left:${x}%;top:${y}%;color:${o.ink || o.color}" title="${o.label} ×${o.mult}"><b>×${o.mult}</b></span>`;
    }).join('');
    if (this.dom.srOdds) {
      this.dom.srOdds.textContent = this.game.fx.rouletteLuck
        ? '타짜의 손 · 잭팟 12% · 더블 24% · 꽝 20%'
        : '한 번뿐 · 잭팟 6% · 더블 16% · 꽝 30%';
    }
  }

  syncRouletteState() {
    const g = this.game;
    const s = g.lastSummary;
    if (!this.dom.stRoulette) return;
    const done = !!(s && s.roulette);
    if (this.dom.btnRoulette) {
      this.dom.btnRoulette.disabled = done || this.rouletteBusy;
      this.dom.btnRoulette.classList.toggle('used', done);
    }
    if (this.dom.srResult) {
      if (done) {
        const r = s.roulette;
        const d = Math.round(s.deltaScore || 0);
        const sign = d >= 0 ? '+' : '−';
        this.dom.srResult.innerHTML = `<b style="color:${r.color}">${r.label} ×${r.mult}</b><span>${sign}${fmt(Math.abs(d))}점 · 총 <b>${fmt(s.score)}</b></span>`;
      } else if (this.rouletteBusy) {
        this.dom.srResult.innerHTML = '<b class="spinning">바늘이 도는 중…</b>';
      } else {
        this.dom.srResult.innerHTML = '<span>판돈을 걸까? 결과는 즉시 반영된다</span>';
      }
    }
  }

  playRoulette() {
    const g = this.game;
    if (this.rouletteBusy || !g.rouletteAvailable()) return;
    const roll = g.rollRoulette();
    if (!roll.ok) return;
    this.rouletteBusy = true;
    this.syncRouletteState();
    const table = roll.table;
    const seg = 360 / table.length;
    // 현재 각도에서 결과 칸 중앙까지 3바퀴 + α
    const target = 360 * 3 + (roll.index + 0.5) * seg + (this._wheelSpin || 0) * 7;
    this._wheelSpin = (this._wheelSpin || 0) + 1;
    if (this.dom.srNeedle) {
      this.dom.srNeedle.style.transition = 'transform 1.55s cubic-bezier(.17,.85,.15,1)';
      this.dom.srNeedle.style.transform = `rotate(${target}deg)`;
    }
    g.audio && g.audio.rouletteSpin && g.audio.rouletteSpin();
    let ticks = 0;
    const tick = setInterval(() => {
      ticks++;
      g.audio && g.audio.rouletteTick && g.audio.rouletteTick(ticks);
      if (ticks > 26) clearInterval(tick);
    }, 55);
    setTimeout(() => {
      clearInterval(tick);
      const res = g.applyRoulette(roll.outcome);
      this.rouletteBusy = false;
      if (this.dom.srNeedle) {
        const norm = target % 360;
        this.dom.srNeedle.style.transition = 'none';
        this.dom.srNeedle.style.transform = `rotate(${norm}deg)`;
      }
      this.syncRouletteState();
      this.refreshSettleNumbers();
      if (res.ok) {
        const o = res.outcome;
        const toastKind = o.mult > 1 ? 'gold' : o.mult < 1 ? 'bad' : '';
        this.toast(`룰렛 ${o.label} ×${o.mult} — ${res.delta >= 0 ? '+' : '−'}${fmt(Math.abs(res.delta))}점`, toastKind);
      }
    }, 1600);
  }

  keepSettle() {
    const g = this.game;
    if (this.rouletteBusy) return;
    g.settleConfirm();
    this.syncRouletteState();
  }

  refreshSettleNumbers() {
    const g = this.game;
    const s = g.lastSummary;
    if (!s) return;
    this.dom.stScore.textContent = fmt(s.score);
    this.dom.stMana.textContent = '+' + fmt(s.mana);
    this.dom.stManaTotal.textContent = fmt(g.state.mana);
    this.dom.stBest.classList.toggle('hidden', !s.best);
    const el = this.dom.stScore;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  // ─────────────────────────────────────────────────────────────── 별자리
  openTree() {
    const g = this.game;
    if (g.mode === 'run') {
      this.toast('런 중에는 별자리를 열 수 없습니다', 'bad');
      return;
    }
    this.dom.title.classList.add('hidden');
    this.dom.settle.classList.add('hidden');
    this.dom.startHint.classList.add('gone');
    this.dom.treeScreen.classList.remove('hidden');
    this.treeOpen = true;
    this.settleOpen = false;
    this.tree.resize();
    this.tree.fit();
    this.syncTree();
    const firstAvail = NODES.find((n) => n.req && n.req.length === 1 && n.req[0] === 'core_seed' && g.state.owned.indexOf(n.id) < 0);
    if (firstAvail && !this.tree.selected) this.tree.select(firstAvail.id);
  }

  closeTree(silent) {
    this.treeOpen = false;
    this.dom.treeScreen.classList.add('hidden');
    if (!silent) {
      if (this.game.lastSummary && this.game.mode === 'settle') this.showSettlement(this.game.lastSummary);
      else this.showTitle();
    }
  }

  syncTree() {
    const g = this.game;
    this.dom.treeMana.textContent = fmt(g.state.mana);
    this.dom.treeProgress.textContent = `${g.state.owned.length} / ${NODES.length} 노드`;
    this.syncStagePicker();
    const st = g.stage();
    this.dom.treeRunSub.textContent = `${st.name} · ${Math.round(g.fx.time + (st.timeAdd || 0))}초`;
    this.updateTreePanel(this.tree.selected);
  }

  updateTreePanel(id) {
    const g = this.game;
    const info = id ? this.tree.panelInfo(id) : null;
    if (!info) {
      this.dom.tpEmpty.classList.remove('hidden');
      this.dom.tpBody.classList.add('hidden');
      return;
    }
    this.dom.tpEmpty.classList.add('hidden');
    this.dom.tpBody.classList.remove('hidden');
    this.dom.tpBranch.textContent = info.branch.label;
    this.dom.tpBranch.style.color = info.branch.color;
    this.dom.tpBranch.style.border = `1px solid ${info.branch.color}55`;
    this.dom.tpName.textContent = info.node.name;
    this.dom.tpDesc.textContent = info.node.desc;
    this.dom.tpEffect.textContent = info.effect || (info.node.id === 'core_seed' ? '나무 젓가락으로 첫 장비 진화가 시작됩니다' : '');
    this.dom.tpCost.textContent = info.owned ? '해금됨' : fmt(info.cost);
    this.dom.tpCost.style.opacity = info.owned ? '0.45' : '1';
    const btn = this.dom.btnBuyNode;
    const state = this.dom.tpState;
    state.className = 'tp-state';
    if (info.owned) {
      btn.disabled = true;
      btn.querySelector('.pb-main').textContent = '해금 완료';
      state.textContent = '이미 이 별을 이었습니다';
      state.classList.add('good');
    } else if (!info.unlocked) {
      btn.disabled = true;
      btn.querySelector('.pb-main').textContent = '잠김';
      const req = (info.node.req || []).map((r) => (NODES.find((n) => n.id === r) || {}).name).filter(Boolean);
      state.textContent = '먼저: ' + req.join(', ');
      state.classList.add('bad');
    } else if (!info.affordable) {
      btn.disabled = true;
      btn.querySelector('.pb-main').textContent = '마력 부족';
      state.textContent = `마력 ${fmt(info.cost - g.state.mana)} 더 필요`;
      state.classList.add('bad');
    } else {
      btn.disabled = false;
      btn.querySelector('.pb-main').textContent = '해금';
      state.textContent = '해금하면 다음 런부터 적용됩니다';
    }
    this.dom.treeMana.textContent = fmt(g.state.mana);
  }

  onBuy(res, id) {
    if (!res || !res.ok) {
      const msg = res && res.reason === 'mana' ? '마력이 부족합니다' : res && res.reason === 'locked' ? '전제 노드가 필요합니다' : '해금할 수 없습니다';
      this.toast(msg, 'bad');
      return;
    }
    this.toast(`'${res.node.name}' 해금 — ${fmt(res.node.cost)} 마력`, 'gold');
    if (res.evolved && res.gear && res.gear.lvl >= 4) this.toast('자동 선별 해금! 이제 스치기만 하면 각자 자기 그릇으로 갑니다', 'gold');
    this.updateTreePanel(id);
    this.syncTree();
    this.syncAll();
  }

  // ───────────────────────────────────────────────────────────────── HUD
  update(dt) {
    const g = this.game;
    const d = this.dom;
    const L = this.last;

    // 시간
    const tInfo = g.timeInfo();
    const tText = g.feverTime > 0 ? 'FEVER' : tInfo.time.toFixed(1);
    if (L.time !== tText) { d.timeValue.textContent = tText; L.time = tText; }
    const pct = Math.max(0, Math.min(1, tInfo.time / (tInfo.max || 1)));
    d.timeFill.style.width = (pct * 100).toFixed(1) + '%';
    d.timerBlock.classList.toggle('warn', tInfo.warn && g.feverTime <= 0 && g.mode === 'run');
    d.timerBlock.classList.toggle('fever', g.feverTime > 0);

    // 콤보
    const c = g.comboInfo();
    if (L.mult !== c.mult) { d.comboMult.textContent = '×' + Math.min(9.9, c.mult).toFixed(1); L.mult = c.mult; }
    if (L.cname !== c.name) { d.comboName.textContent = c.name; L.cname = c.name; }
    if (L.combo !== c.combo) { d.comboCount.textContent = fmt(c.combo); L.combo = c.combo; }
    d.comboFill.style.width = (g.comboTimer > 0 ? (g.comboTimer / (g.fx.comboWindow || 1)) * 100 : 0).toFixed(1) + '%';
    const feverNeed = g.feverNeed ? g.feverNeed() : 1;
d.feverFill.style.width = ((g.feverTime > 0 ? 1 : g.feverGauge / feverNeed) * 100).toFixed(1) + '%';
    d.comboBlock.classList.toggle('full', g.feverGauge > 0.85);

    // 점수 / 마력
    if (L.score !== g.score) { d.scoreValue.textContent = fmt(g.score); L.score = g.score; }
    const bestSaved = g.state.best[g.state.stage] || 0;
    const best = Math.max(bestSaved, g.score || 0);
    if (L.best !== best) { d.bestValue.textContent = best ? '최고 ' + fmt(best) : ''; L.best = best; }
    if (L.mana !== g.state.mana) { d.manaValue.textContent = fmt(g.state.mana); L.mana = g.state.mana; }

    // 스테이지
    const st = g.stage();
    const supRate = Math.round(g.supplyInfo().rate);
    if (L.stage !== st.id || L.supRate !== supRate) {
      d.stageNum.textContent = String(st.idx).padStart(2, '0');
      d.stageName.textContent = st.name;
      d.stageGoal.textContent = `${Math.round(g.fx.time + (st.timeAdd || 0))}초 · 공급 ${supRate}/s`;
      L.stage = st.id;
      L.supRate = supRate;
    }

    // 웨이브
    const w = g.waveInfo();
    if (L.wave !== w.wave) {
      d.waveNum.textContent = w.wave;
      d.waveNeed.textContent = `${w.have} / ${w.need}`;
      if (w.wave !== this.lastWave && g.mode === 'run') {
        d.waveTag.textContent = 'WAVE ' + w.wave;
        d.waveTag.classList.add('show');
        clearTimeout(this._waveT);
        this._waveT = setTimeout(() => d.waveTag.classList.remove('show'), 1800);
      }
      this.lastWave = w.wave;
      L.wave = w.wave;
    }
    d.waveFill.style.width = (w.pct * 100).toFixed(1) + '%';
    d.waveNeed.textContent = `${w.have} / ${w.need}`;

    // 그릇 칩
    this.updateHopperChips();
    this.syncRelicBar();

    // 장비 — 런 중에만 표시(타이틀/정산/별자리 오버레이에 비치지 않게)
    if (d.gearTag) d.gearTag.classList.toggle('hidden', g.mode !== 'run');
    this.syncGear();

    // 공급 게이지 — 다음 버스트까지의 진행
    const sup = g.supplyInfo ? g.supplyInfo() : null;
    if (sup) {
      const acc = Math.min(1, (g.supplyBurstTimer || 0) / 0.9);
      d.supplyFill.style.width = ((1 - acc) * 100).toFixed(1) + '%';
      const txt = Math.round(sup.rate) + '/s';
      if (this.last.sup !== txt) { d.supplyRate.textContent = txt; this.last.sup = txt; }
      if (d.supplyChutes) d.supplyChutes.textContent = '슈트 ' + sup.chutes;
    }

    // 시작 힌트
    if (g.mode === 'run') {
      if (g.collected > 0 || g.runTime > 1.2) d.startHint.classList.add('gone');
    } else {
      // 타이틀·정산·별자리 위에서는 시작 힌트를 띄우지 않는다(오버레이에 비친다).
      d.startHint.classList.add('gone');
    }

    // 충격파 힌트
    if (g.fx.shockUnlock) {
      d.shockHint.classList.remove('hidden');
      const ready = g.shockCd <= 0 || g.feverTime > 0;
      d.shockHint.classList.toggle('cool', !ready);
      d.shockHint.innerHTML = ready ? '클릭 · <kbd>Space</kbd> 충격파' : `충격파 재충전 ${(g.shockCd || 0).toFixed(1)}초`;
    } else {
      d.shockHint.classList.add('hidden');
    }

    // 피버 연출
    d.body.classList.toggle('fever-stage', g.feverTime > 0);
    d.stage.classList.toggle('fever', g.feverTime > 0);

    // v14: 잭팟 배율
    const jp = g.jackpotInfo ? g.jackpotInfo() : { mult: 1, count: 0 };
    const jpOn = g.mode === 'run' && (jp.count > 0 || jp.mult > 1);
    d.jackpotTag.classList.toggle('hidden', !jpOn);
    if (jpOn) {
      const txt = 'JACKPOT <b>×' + jp.mult.toFixed(1) + '</b>';
      if (this.last.jp !== txt) { d.jackpotTag.innerHTML = txt; this.last.jp = txt; }
      d.jackpotTag.classList.toggle('hot', jp.mult >= 3);
    }
    this.syncAugmentTag();

    // 별자리 화면이 열려 있으면 패널 갱신
    if (this.treeOpen) {
      this.tree.update(dt);
      this.tree.draw(dt);
      if (L.manaTree !== g.state.mana) {
        d.treeMana.textContent = fmt(g.state.mana);
        L.manaTree = g.state.mana;
        if (this.tree.selected) this.updateTreePanel(this.tree.selected);
      }
    }
    if (this.settleOpen) {
      // 정산 중에도 뒤 테이블은 천천히 살아 있게
    }
  }

  updateHopperChips() {
    const g = this.game;
    const key = g.hoppers.map((h) => h.count + ':' + h.goal + ':' + h.level + ':' + h.color.id).join('|');
    if (key === this._hopKey) return;
    this._hopKey = key;
    if (this.hopChips.length !== g.hoppers.length) {
      this.dom.hopperChips.innerHTML = '';
      this.hopChips = g.hoppers.map((h) => {
        const el = document.createElement('div');
        el.className = 'hop-chip';
        el.innerHTML = `<i class="hop-dot" style="background:${h.color.fill};color:${h.color.fill}"></i><b>0</b><small>/0</small><span>${h.color.name}</span>`;
        this.dom.hopperChips.appendChild(el);
        return el;
      });
    }
    g.hoppers.forEach((h, i) => {
      const el = this.hopChips[i];
      if (!el) return;
      el.querySelector('b').textContent = fmt(h.count);
      const sm = el.querySelector('small');
      if (sm) sm.textContent = '/' + fmt(h.goal || 0);
      el.classList.toggle('near', h.goal && h.count / h.goal > 0.82);
    });
  }

  syncAll() {
    const g = this.game;
    this.last = {};
    this.dom.manaValue.textContent = fmt(g.state.mana);
    this.dom.scoreValue.textContent = fmt(g.score || 0);
    const best0 = g.state.best[g.state.stage] || 0;
    this.dom.bestValue.textContent = best0 ? '최고 ' + fmt(best0) : '';
    this.dom.treeMana.textContent = fmt(g.state.mana);
    const st = g.stage();
    this.dom.stageNum.textContent = String(st.idx).padStart(2, '0');
    this.dom.stageName.textContent = st.name;
    this.dom.stageGoal.textContent = `${Math.round(g.fx.time + (st.timeAdd || 0))}초 · 공급 ${Math.round(g.supplyInfo().rate)}/s`;
    this.syncTitleRecord();
    this._hopKey = '';
    this.updateHopperChips();
    this.update(0);
  }

  // ─────────────────────────────────────────────────────────────── 기타 UI
  toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    this.dom.toasts.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .3s, transform .3s'; el.style.opacity = '0'; el.style.transform = 'translateY(-6px)'; }, 1900);
    setTimeout(() => el.remove(), 2300);
    while (this.dom.toasts.children.length > 4) this.dom.toasts.firstChild.remove();
  }

  toggleSound() {
    const g = this.game;
    g.state.muted = !g.state.muted;
    this.applySound();
    g.audio && g.audio.setMuted(g.state.muted);
    g.save();
    this.syncSound();
  }

  applySound() {
    const g = this.game;
    this.dom.body.classList.toggle('muted', g.state.muted);
    this.dom.setSound.checked = !g.state.muted;
  }

  syncSound() {
    this.applySound();
    this.dom.setShake.checked = !!this.game.state.settings.shake;
    this.dom.setFps.checked = !!this.game.state.settings.fps;
  }

  setFps(on, fps) {
    this.dom.fps.classList.toggle('hidden', !on);
    if (on) this.dom.fps.textContent = (fps || 60) + ' FPS';
  }

  openSettings() {
    this.dom.settings.classList.remove('hidden');
    this.syncSound();
  }

  closeSettings() {
    this.dom.settings.classList.add('hidden');
  }

  resetProgress() {
    if (!window.confirm('마력과 별자리 해금을 모두 지우고 처음부터 시작할까요?')) return;
    this.game.resetProgress();
    this.hideSettlement();
    this.dom.treeScreen.classList.add('hidden');
    this.treeOpen = false;
    this.tree.selected = null;
    this.showTitle();
    this.syncTree();
    this.syncAll();
    this.toast('기록을 지웠습니다', 'bad');
  }

  isOverlayOpen() {
    return this.treeOpen || this.settleOpen || !this.dom.settings.classList.contains('hidden') || !this.dom.title.classList.contains('hidden');
  }
}
