// MONOLITH BREAKER — DOM UI (HUD · 강화 · 결산 · 일시정지)
// 모든 문구는 한글. 영문은 게임 제목에만 남긴다.

import {
  WEAPONS, WEAPON_ORDER, ORBITAL, STARS, STAR_BY_ID, starCost,
  RELICS, RELIC_BY_ID, LINK_BY_ID, LINKS, GRID_NODES, CONTRACTS, CONTRACT_BY_ID,
  CONTRACTS_UNLOCK_ROUND, TABS, tabState, tierForRound, relicSlots, fmt, contractsUnlocked, MILESTONES, starTotalCost,
  BASE, rebirthCores, runTimeMax, PERMA, PERMA_BY_ID, permaCost, TIERS,
} from './config.js?v=20261203v4';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

const TAB_GUIDE = {
  stars: '이번 판에서 번 <b>골드</b>로 별을 켠다. 판이 끝나면 별은 다시 꺼진다 — 매 판 새로 고른다.',
  relics: '<b>코어</b>로 유물을 뽑는다. 유물은 영구히 남고, 장착한 것만 효과가 적용된다.',
  grid: '벽 보스가 떨어뜨린 <b>칩셋</b>을 꽂아 두 무기를 서로 강화한다. 최대 6개.',
  rebirth: '판이 끝나면 <b>자동으로 환생</b>한다 — 코어와 영구 피해를 남기고 다시 태어난다. 여기서 코어로 <b>영구 강화</b>를 산다.',
  contracts: '<b>시련</b>은 다음 판을 더 위험하게 만들고 코어를 더 준다. 최대 3개.',
};

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.labOpen = false;
    this.labFrom = 'title';
    this.tab = 'stars';
    this.bannerT = 0;
    this.toastT = 0;
    this.lastMode = '';
    this.weaponCards = {};
    this.tipTimer = 0;
    this.unlockedSeen = {};
    this.dom = {
      hud: $('hud'), roundNum: $('roundNum'), tierTag: $('tierTag'),
      timeText: $('timeText'), timeBar: $('timeBar'), timerCap: $('timerCap'),
      dpsText: $('dpsText'), goldText: $('goldText'), coreText: $('coreText'),
      feverWrap: $('feverWrap'), feverFill: $('feverFill'), feverLabel: $('feverLabel'), feverPct: $('feverPct'),
      weaponBar: $('weaponBar'),
      title: $('title'), titleCores: $('titleCores'), titleRecord: $('titleRecord'),
      results: $('results'), resRound: $('resRound'), resCores: $('resCores'),
      resDamage: $('resDamage'), resCrits: $('resCrits'), resTime: $('resTime'), resGold: $('resGold'),
      resBest: $('resBest'), resLoot: $('resLoot'), labCoresRes: $('labCoresRes'),
      lab: $('lab'), labBody: $('labBody'), labCores: $('labCores'), labGold: $('labGold'),
      labTabs: $('labTabs'), labHint: $('labHint'), labGuide: $('labGuide'),
      pause: $('pause'), banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'),
      toast: $('toast'), tip: $('tip'),
      nextWall: $('nextWall'), resSpare: $('resSpare'), resHint: $('resHint'),
      codex: $('codex'), codexBody: $('codexBody'), codexSum: $('codexSum'),
      coach: $('coach'), coachTxt: $('coachTxt'),
      btnSound: $('btnSound'), btnReduce: $('btnReduce'),
      comboBadge: $('comboBadge'), comboNum: $('comboNum'),
      bigToast: $('bigToast'), bigToastMain: $('bigToastMain'), bigToastSub: $('bigToastSub'),
    };
    this.bigToastT = 0;
    this.coachKey = '';
    this.buildWeaponBar();
    this.buildTabs();
    this.bind();
  }

  bind() {
    $('btnStart').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.startRun(); });
    $('btnRetry').addEventListener('click', () => { this.audio.ui(); this.startRun(); });
    $('btnLabTitle').addEventListener('click', () => { this.audio.ui(); this.openLab('title'); });
    $('btnLab').addEventListener('click', () => { this.audio.ui(); this.openLab('results'); });
    $('btnLabClose').addEventListener('click', () => { this.audio.ui(); this.closeLab(); });
    $('btnResume').addEventListener('click', () => { this.audio.ui(); this.closePause(); });
    $('btnQuit').addEventListener('click', () => { this.audio.ui(); this.closePause(); this.game.abandon(); });
    $('btnCodex').addEventListener('click', () => { this.audio.ui(); this.openCodex(); });
    $('btnCodexClose').addEventListener('click', () => { this.audio.ui(); this.closeCodex(); });
    $('btnSound').addEventListener('click', () => {
      const m = !this.game.save.muted;
      this.game.setMuted(m);
      this.audio.setMuted(m);
      this.syncToggles();
    });
    $('btnReduce').addEventListener('click', () => {
      this.game.setReduced(!this.game.save.reduced);
      this.syncToggles();
      this.toast(this.game.save.reduced ? '화면 연출 · 약하게' : '화면 연출 · 보통', 1200);
    });
    $('btnCoachClose').addEventListener('click', () => {
      this.game.save.tutorial = false;
      this.game.saveGame();
      this.dom.coach.classList.add('hidden');
      this.coachKey = '';
    });

    this.dom.labTabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      if (b.classList.contains('locked')) {
        this.audio.error();
        this.toast(b.dataset.need || '아직 열리지 않았다', 1500);
        return;
      }
      this.tab = b.dataset.tab;
      this.renderLab();
      this.audio.ui();
    });

    this.dom.labBody.addEventListener('click', (e) => {
      const star = e.target.closest('.star-node');
      if (star && this.tab === 'stars') {
        if (this.game.mode !== 'run' && this.game.mode !== 'break') {
          this.audio.error();
          this.toast('출격해야 골드로 별을 켤 수 있다', 1600);
          return;
        }
        const id = star.dataset.id;
        if (this.game.buyStar(id)) { this.audio.buy(); this.renderLab(); this.syncHud(); }
        else { this.audio.error(); this.bump(star); }
        return;
      }
      const relic = e.target.closest('.relic-card');
      if (relic && this.tab === 'relics') {
        const id = relic.dataset.id;
        if (!this.game.save.relics.includes(id)) { this.audio.error(); return; }
        if (this.game.toggleRelic(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(relic); }
        return;
      }
      const draw = e.target.closest('#btnDraw');
      if (draw && this.tab === 'relics') {
        const r = this.game.drawRelic();
        if (r.ok) { this.audio.relic(); this.renderLab(); this.toast(`유물 · ${r.relic.kr}`, 1800); }
        else { this.audio.error(); this.toast(r.reason === '모두 모았다' ? '모든 유물을 모았다' : '코어가 모자란다', 1500); }
        return;
      }
      const chip = e.target.closest('.chip');
      if (chip && this.tab === 'grid' && chip.dataset.id) {
        const id = chip.dataset.id;
        if (chip.classList.contains('equipped')) { this.game.unsocketLink(id); this.audio.ui(); this.renderLab(); }
        else if (this.game.socketLink(id)) { this.audio.buy(); this.renderLab(); }
        else this.audio.error();
        return;
      }
      const cc = e.target.closest('.contract-card');
      if (cc && this.tab === 'contracts') {
        const id = cc.dataset.id;
        if (this.game.toggleContract(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(cc); }
        return;
      }
      const perma = e.target.closest('.perma-card');
      if (perma && this.tab === 'rebirth') {
        const id = perma.dataset.perma;
        if (this.game.buyPerma(id)) { this.audio.buy(); this.renderLab(); }
        else { this.audio.error(); this.bump(perma); }
        return;
      }
      const rb = e.target.closest('#btnRebirth');
      if (rb && this.tab === 'rebirth') {
        if (!this.game.canRebirth()) { this.audio.error(); return; }
        const ok = this.game.rebirth();
        if (ok) {
          this.closeLab();
          this.toast(`환생 · ${ok.rebirths}회 · 코어 +${fmt(ok.bonus)}`, 2200);
        }
        return;
      }
    });

    // 툴팁
    this.dom.labBody.addEventListener('mousemove', (e) => {
      const host = e.target.closest('[data-tip]');
      if (!host) { this.hideTip(); return; }
      const html = host.getAttribute('data-tip');
      if (this.dom.tip.dataset.owner !== (host.dataset.id || '')) {
        this.dom.tip.innerHTML = html;
        this.dom.tip.dataset.owner = host.dataset.id || '';
      }
      this.dom.tip.classList.remove('hidden');
      const pad = 18;
      const r = this.dom.tip.getBoundingClientRect();
      let x = e.clientX + pad;
      let y = e.clientY + pad;
      if (x + r.width > window.innerWidth - 12) x = e.clientX - r.width - pad;
      if (y + r.height > window.innerHeight - 12) y = e.clientY - r.height - pad;
      this.dom.tip.style.left = Math.max(8, x) + 'px';
      this.dom.tip.style.top = Math.max(8, y) + 'px';
    });
    this.dom.labBody.addEventListener('mouseleave', () => this.hideTip());
  }

  hideTip() {
    this.dom.tip.classList.add('hidden');
    this.dom.tip.dataset.owner = '';
  }

  bump(node) {
    node.classList.add('bump');
    setTimeout(() => node.classList.remove('bump'), 200);
  }

  startRun() {
    this.hideAll();
    this.game.startRun();
    this.dom.hud.classList.remove('hidden');
    this.dom.hud.classList.add('show');
    this.syncWeaponBar();
    const tier = tierForRound(this.game.round);
    this.showBanner(`${this.game.round}라운드`, tier.kr, 950);
  }

  hideAll() {
    for (const k of ['title', 'results', 'lab', 'pause', 'codex']) this.dom[k].classList.add('hidden');
    this.dom.coach.classList.add('hidden');
    if (this.dom.comboBadge) this.dom.comboBadge.classList.add('hidden');
    if (this.dom.bigToast) this.dom.bigToast.classList.add('hidden');
    this.bigToastT = 0;
    this._combo = -1;
    this._feverTxt = '';
    this.coachKey = '';
    this.dom.hud.classList.add('hidden');
    this.dom.hud.classList.remove('show');
    this.labOpen = false;
    this.hideTip();
  }

  // ───────────────────────────────────────────── HUD
  buildWeaponBar() {
    this.dom.weaponBar.innerHTML = '';
    // 선형 SVG 무기 아이콘 (미니멀 라인 아트)
    const ICONS = {
      blade: '<svg viewBox="0 0 36 36"><path d="M7 29 L29 7 M22 7 L29 7 L29 14 M11 21 L15 25 M5 31 L11 25"/></svg>',
      hammer: '<svg viewBox="0 0 36 36"><path d="M16 12 L24 4 L32 12 L24 20 Z M19 17 L7 29 M11 25 L14 28"/></svg>',
      drill: '<svg viewBox="0 0 36 36"><path d="M6 30 L28 8 M20 6 L30 6 L30 16 M12 18 L18 24 M16 14 L22 20 M20 10 L26 16"/></svg>',
      orbital: '<svg viewBox="0 0 36 36"><polygon points="18,4 21,15 32,18 21,21 18,32 15,21 4,18 15,15"/><circle cx="18" cy="18" r="3"/></svg>',
    };
    const defs = [...WEAPON_ORDER, 'orbital'];
    defs.forEach((id, idx) => {
      const isOrb = id === 'orbital';
      const w = isOrb ? ORBITAL : WEAPONS[id];
      const keyNum = isOrb ? '4' : (w.key || String(idx + 1));
      const card = el('div', 'wcard');
      card.dataset.id = id;
      card.innerHTML = `
        <span class="key">${keyNum}</span>
        <span class="w-icon">${ICONS[id] || ''}</span>
        <div class="wc-top"><span class="name">${w.kr}</span><span class="en">${isOrb ? '자동 궤도' : w.hint}</span></div>
        <div class="lvl"></div>`;
      if (!isOrb) {
        card.addEventListener('click', () => {
          if (this.game.mode !== 'run') return;
          if (this.game.switchWeapon(id)) this.audio.ui();
        });
      }
      this.dom.weaponBar.appendChild(card);
      this.weaponCards[id] = card;
    });
  }

  syncWeaponBar() {
    const g = this.game;
    for (const id of WEAPON_ORDER) {
      const card = this.weaponCards[id];
      if (!card) continue;
      const unlocked = g.round >= WEAPONS[id].unlockRound;
      const sealed = g.stats.disableWeapon === id;
      card.classList.toggle('locked', !unlocked);
      card.classList.toggle('sealed', sealed);
      card.classList.toggle('active', g.weapon === id && unlocked && !sealed);
      // 매 프레임 DOM을 다시 쓰지 않는다 — 값이 바뀔 때만 갱신
      const label = sealed ? '봉인됨' : unlocked ? WEAPONS[id].hint : `${WEAPONS[id].unlockRound}라운드에 해금`;
      if (card._label !== label) { card._label = label; card.querySelector('.en').textContent = label; }
      const n = (g.stars && g.stars[id]) || 0;
      if (card._pips !== n) {
        card._pips = n;
        card.querySelector('.lvl').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.min(5, n) ? 'on' : ''}"></i>`).join('');
      }
      // 관통은 열이 오르는 것이 보여야 한다 — 카드 아래 열 게이지
      if (id === 'drill') {
        let heat = card.querySelector('.heat');
        if (!heat) { heat = el('div', 'heat'); card.appendChild(heat); }
        const k = Math.max(0, Math.min(1, (g.heat || 0) / 2.2));
        heat.style.width = (k * 100).toFixed(0) + '%';
        heat.classList.toggle('hot', k > 0.85);
      }
    }
    const orb = this.weaponCards.orbital;
    if (orb) {
      const unlocked = g.round >= ORBITAL.unlockRound && g.stats.orbitalBlades > 0;
      orb.classList.toggle('locked', !unlocked && g.round < ORBITAL.unlockRound);
      orb.classList.toggle('active', unlocked);
      const label = unlocked ? `${g.stats.orbitalBlades}기 회전` : `${ORBITAL.unlockRound}라운드에 해금`;
      if (orb._label !== label) { orb._label = label; orb.querySelector('.en').textContent = label; }
      const n = g.stats.orbitalBlades;
      if (orb._pips !== n) {
        orb._pips = n;
        orb.querySelector('.lvl').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.min(5, n) ? 'on' : ''}"></i>`).join('');
      }
    }
  }

  syncHud() {
    const g = this.game;
    const tier = g.target ? g.target.tier : tierForRound(g.round);
    this.dom.roundNum.textContent = g.round;
    const wall = g.target && g.target.wall;
    this.dom.tierTag.textContent = wall ? `${tier.kr} · 벽` : tier.kr;
    this.dom.tierTag.style.color = wall ? '#ff8a5c' : '';
    // 다음 벽까지 — 언제 큰 보상이 오는지 미리 보인다
    const next = BASE.wallRounds.find((r) => r > g.round);
    if (this.dom.nextWall) {
      this.dom.nextWall.textContent = wall ? '벽 돌파 중' : next ? `다음 벽 ${next - g.round}라운드` : '심연';
      this.dom.nextWall.classList.toggle('wall', !!wall || (next && next - g.round <= 1));
    }
    this.dom.timeText.textContent = g.timeLeft.toFixed(1) + '초';
    const frac = g.timeFrac;
    this.dom.timeBar.style.width = (frac * 100).toFixed(1) + '%';
    this.dom.timerCap.classList.toggle('low', g.timeLeft <= 3.2);
    const dpsTxt = fmt(g.dps), goldTxt = fmt(g.gold), coreTxt = fmt(g.save.cores);
    if (this._dps !== dpsTxt) { this._dps = dpsTxt; this.dom.dpsText.textContent = dpsTxt; }
    if (this._gold !== goldTxt) { this._gold = goldTxt; this.dom.goldText.textContent = goldTxt; }
    if (this._core !== coreTxt) { this._core = coreTxt; this.dom.coreText.textContent = coreTxt; }
    const f = g.feverOn ? 100 : g.fever;
    this.dom.feverFill.style.width = f.toFixed(1) + '%';
    this.dom.feverWrap.classList.toggle('on', g.feverOn);
    const feverTxt = g.feverOn ? '공명 폭주' : '공명';
    const feverPctTxt = g.feverOn ? '폭주' : `${Math.round(f)}%`;
    if (this._feverTxt !== feverTxt) { this._feverTxt = feverTxt; this.dom.feverLabel.textContent = feverTxt; }
    if (this.dom.feverPct && this._feverPct !== feverPctTxt) { this._feverPct = feverPctTxt; this.dom.feverPct.textContent = feverPctTxt; }
    // 연격은 5부터 화면에 — 숫자가 커질수록 한 번 튄다
    if (this.dom.comboBadge) {
      const show = g.combo >= 5;
      this.dom.comboBadge.classList.toggle('hidden', !show);
      if (show && this._combo !== g.combo) {
        this._combo = g.combo;
        this.dom.comboNum.textContent = g.combo;
        this.dom.comboBadge.classList.remove('pop');
        void this.dom.comboBadge.offsetWidth;
        this.dom.comboBadge.classList.add('pop');
      }
    }
    this.syncWeaponBar();
    const active = this.weaponCards[g.weapon];
    if (active) {
      const w = WEAPONS[g.weapon];
      if (w) {
        let bar = active.querySelector('.cd');
        if (!bar) { bar = el('div', 'cd'); active.appendChild(bar); }
        const max = Math.max(0.01, w.cd / (g.stats.speed || 1));
        bar.style.width = Math.max(0, Math.min(1, (g.cd[g.weapon] || 0) / max)) * 100 + '%';
      }
    }
  }

  // ───────────────────────────────────────────── 결산
  showResults(r) {
    const res = r || this.game.lastResult;
    if (!res) return;
    this.hideAll();
    this.dom.results.classList.remove('hidden');
    this.dom.resRound.textContent = res.round;
    this.dom.resCores.textContent = fmt(res.cores);
    this.dom.resDamage.textContent = fmt(res.damage);
    this.dom.resCrits.textContent = fmt(res.crits);
    this.dom.resTime.textContent = res.time.toFixed(1) + '초';
    this.dom.resGold.textContent = fmt(res.gold);
    this.dom.resBest.classList.toggle('hidden', !res.best);
    this.dom.labCoresRes.textContent = `코어 ${fmt(res.totalCores)}`;
    if (this.dom.resSpare) {
      this.dom.resSpare.innerHTML = res.spareCores > 0
        ? `남은 골드 ${fmt(res.spareGold)} → 코어 <b>+${fmt(res.spareCores)}</b>`
        : '';
    }
    if (this.dom.resHint) {
      const relicsLeft = RELICS.length - this.game.save.relics.length;
      const nextMile = MILESTONES.find((m) => !(this.game.save.milestones || {})[m.id]);
      const goal = nextMile ? `다음 이정표 · ${nextMile.need}` : '';
      this.dom.resHint.textContent = this.game.save.cores >= BASE.relicDraw && relicsLeft > 0
        ? `코어가 ${fmt(this.game.save.cores)} 있다 — 강화에서 유물을 뽑고 다시 도전한다`
        : res.best ? `최고 기록이다. 한 라운드 더 깊이 가 본다${goal ? ` · ${goal}` : ''}` : (goal || '다시 도전하면 더 깊이 간다');
    }
    const loot = [];
    loot.push(`<span class="loot"><i>❖</i>보유 코어 ${fmt(res.totalCores)}</span>`);
    loot.push(`<span class="loot"><i>❂</i>환생 ${res.rebirths}회${res.autoRebirth ? ` (+${fmt(res.autoRebirth)} 코어)` : ''}</span>`);
    if (this.game.save.relics.length) loot.push(`<span class="loot"><i>▣</i>유물 ${this.game.save.relics.length}종</span>`);
    const cs = this.game.save.contracts || [];
    if (cs.length) loot.push(`<span class="loot"><i>✧</i>시련 ${cs.length}개 (코어 ×${cs.reduce((a, id) => a * (CONTRACT_BY_ID[id] ? CONTRACT_BY_ID[id].coreMul : 1), 1).toFixed(2)})</span>`);
    for (const kr of res.milestones || []) loot.push(`<span class="loot milestone"><i>★</i>${kr}</span>`);
    this.dom.resLoot.innerHTML = loot.join('');
  }

  // ───────────────────────────────────────────── 강화
  buildTabs() {
    this.dom.labTabs.innerHTML = TABS.map((t) => `
      <button data-tab="${t.id}"><i>${t.glyph}</i><span>${t.kr}</span><em>${t.sub}</em></button>`).join('');
  }

  openLab(from = 'title') {
    this.labFrom = from;
    this.labOpen = true;
    if (from === 'run' && (this.game.mode === 'run' || this.game.mode === 'break')) this.game.paused = true;
    this.dom.title.classList.add('hidden');
    this.dom.results.classList.add('hidden');
    this.dom.pause.classList.add('hidden');
    this.dom.lab.classList.remove('hidden');
    this.renderLab();
  }

  closeLab() {
    this.labOpen = false;
    this.dom.lab.classList.add('hidden');
    this.hideTip();
    if (this.game.mode === 'run' || this.game.mode === 'break') {
      this.game.paused = false;
      this.dom.hud.classList.remove('hidden');
      this.dom.hud.classList.add('show');
    } else if (this.game.mode === 'results') {
      this.dom.results.classList.remove('hidden');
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
    const g = this.game;
    this.dom.labGold.textContent = fmt(g.gold);
    this.dom.labCores.textContent = fmt(g.save.cores);
    for (const b of this.dom.labTabs.querySelectorAll('button')) {
      const st = this.tabInfo(b.dataset.tab);
      b.classList.toggle('locked', !st.open);
      b.classList.toggle('on', b.dataset.tab === this.tab && st.open);
      b.dataset.need = st.need;
      const em = b.querySelector('em');
      if (em) { em.textContent = st.open ? (TABS.find((t) => t.id === b.dataset.tab) || {}).sub : '잠김'; em.style.display = 'inline'; }
      b.title = st.open ? (TABS.find((t) => t.id === b.dataset.tab) || {}).sub : st.need;
    }
    const cur = this.tabInfo(this.tab);
    if (!cur.open) {
      this.dom.labGuide.innerHTML = TAB_GUIDE[this.tab] || '';
      this.dom.labHint.textContent = '조건을 채우면 열린다';
      this.dom.labBody.innerHTML = `
        <div class="locked-note">
          <div class="ln-icon">🔒</div>
          <div class="ln-title">${(TABS.find((t) => t.id === this.tab) || {}).kr} — 아직 잠겨 있다</div>
          <div class="ln-need">${cur.need}</div>
        </div>`;
      return;
    }
    this.dom.labGuide.innerHTML = TAB_GUIDE[this.tab] || '';
    if (this.tab === 'stars') this.renderStars();
    else if (this.tab === 'relics') this.renderRelics();
    else if (this.tab === 'grid') this.renderGrid();
    else if (this.tab === 'rebirth') this.renderRebirth();
    else this.renderContracts();
  }

  renderStars() {
    const g = this.game;
    const inRun = g.mode === 'run' || g.mode === 'break';
    // 별자리는 네 계열로 나뉜다 — 색으로 '무엇을 올리는 별'인지 바로 읽히게
    const CATS = {
      attack: { kr: '공격', color: '#ffd166' },
      speed: { kr: '속도', color: '#22f3ff' },
      econ: { kr: '경제', color: '#70f0b4' },
      special: { kr: '특수', color: '#9ab6ff' },
    };
    const catOf = (id) => (
      ['power', 'edge', 'weight', 'heat', 'mark'].includes(id) ? 'attack'
        : ['haste', 'crit', 'fury', 'fever'].includes(id) ? 'speed'
          : ['greed', 'core', 'time', 'head'].includes(id) ? 'econ' : 'special'
    );
    // 추천 — 지금 살 수 있는 별 중 '골드당 상승'이 가장 큰 것 하나
    const weightOf = (id) => ({ time: 0.62, greed: 0.5, core: 0.3, head: 0.8, fever: 0.2, orbit: 0.7 }[id] || 0.42);
    let pick = null;
    let pickV = 0;
    for (const n of STARS) {
      const lv = g.starLevel(n.id);
      if (lv >= n.max) continue;
      const cost = starCost(n, lv);
      if (g.gold < cost) continue;
      const v = weightOf(n.id) / Math.max(1, cost);
      if (v > pickV) { pickV = v; pick = n.id; }
    }
    this.dom.labHint.textContent = inRun
      ? (pick
        ? `추천 · ${STAR_BY_ID[pick].kr} (${fmt(g.starNextCost(pick))} 골드) · 노드를 누르면 바로 강화된다`
        : '더 켤 별이 없다 — 보스를 부수면 골드가 쌓인다')
      : '출격하면 번 골드로 별을 켤 수 있다';
    // 안쪽 고리 5개(핵심) · 바깥 고리 9개. 노드가 서로 겹치지 않게 두 겹으로 나눈다.
    const INNER = 5;
    const nodes = STARS.map((n, i) => {
      const inner = i < INNER;
      const k = inner ? i : i - INNER;
      const count = inner ? INNER : STARS.length - INNER;
      const rr = inner ? 21 : 42;
      const ang = ((-90 + (k / count) * 360 + (inner ? 26 : 0)) * Math.PI) / 180;
      return { n, inner, x: 50 + Math.cos(ang) * rr, y: 50 + Math.sin(ang) * rr, k, count };
    });
    const ring = (r) => `<circle class="ring-line" cx="50" cy="50" r="${r}" stroke-dasharray="1.4 2.8"/>`;
    const spokes = nodes.map(({ x, y }) => {
      const dx = x - 50, dy = y - 50;
      const len = Math.hypot(dx, dy) || 1;
      const x0 = 50 + (dx / len) * 14, y0 = 50 + (dy / len) * 14;
      return `<line x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="rgba(150,180,210,0.07)" stroke-width="0.25"/>`;
    }).join('');
    const svgLines = nodes.map((a, i) => {
      const same = nodes.filter((b) => b.inner === a.inner);
      const j = same.indexOf(a);
      const b = same[(j + 1) % same.length];
      const on = g.starLevel(a.n.id) > 0 && g.starLevel(b.n.id) > 0;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${on ? 'rgba(255,190,100,0.34)' : 'rgba(150,180,210,0.1)'}" stroke-width="0.26"/>`;
    }).join('');
    const html = `
      <div class="stars-legend">
        ${Object.entries(CATS).map(([k, c]) => `<span style="--cat:${c.color}"><i></i>${c.kr}</span>`).join('')}
        <em>${inRun ? `이번 판 골드 <b>${fmt(g.gold)}</b>` : '판이 끝나면 별은 다시 꺼진다'}</em>
      </div>
      <div class="stars-wrap">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          ${ring(42)}${ring(21)}${spokes}
          ${svgLines}
        </svg>
        ${nodes.map(({ n, x, y }) => {
          const lv = g.starLevel(n.id);
          const maxed = lv >= n.max;
          const cost = starCost(n, lv);
          const poor = !maxed && g.gold < cost;
          const cat = CATS[catOf(n.id)];
          const pips = Array.from({ length: Math.min(n.max, 5) }, (_, i) => `<i class="${i < Math.min(5, Math.ceil(lv / Math.ceil(n.max / 5))) ? 'on' : ''}"></i>`).join('');
          const nextLv = Math.min(n.max, lv + 1);
          const tip = `
            <div class="t-name">${n.kr} <span style="font-size:14px;color:var(--faint)">${lv}/${n.max}</span></div>
            <div class="t-role">${cat.kr} · ${n.role}</div>
            <div class="t-now">지금 효과 · ${lv > 0 ? n.effect(lv) : '없음'}</div>
            ${maxed ? '<div class="t-max">최대 레벨</div>' : `<div class="t-next">다음 레벨 · ${n.effect(nextLv)}</div>
              <div class="t-cost ${poor ? 'no' : ''}">비용 ${fmt(cost)} 골드${poor ? ' · 골드 부족' : ''}</div>`}`;
          return `<button class="star-node ${maxed ? 'max' : ''} ${poor ? 'poor' : ''} ${inRun ? '' : 'shut'} ${pick === n.id ? 'pick' : ''}"
            data-id="${n.id}" data-tip="${escapeAttr(tip)}" style="left:${x}%;top:${y}%;--cat:${cat.color}">
            <span class="sn-glyph">${n.glyph}</span>
            <span class="sn-name">${n.kr}</span>
            <span class="sn-lv">${lv}/${n.max}</span>
            <span class="pips">${pips}</span>
            <span class="sn-cost">${maxed ? '최대' : fmt(cost)}</span>
          </button>`;
        }).join('')}
      </div>`;
    this.dom.labBody.innerHTML = html;
  }

  renderRelics() {
    const g = this.game;
    const slots = relicSlots(g.save);
    const owned = g.save.relics.length;
    const drawable = g.save.cores >= BASE.relicDraw && owned < RELICS.length;
    const cards = RELICS.map((r) => {
      const have = g.save.relics.includes(r.id);
      const on = g.save.equipped.includes(r.id);
      const tip = `
        <div class="t-name">${r.kr}</div>
        <div class="t-role">${have ? (on ? '장착 중 — 누르면 해제' : '보유 — 누르면 장착') : '아직 뽑지 못한 유물'}</div>
        <div class="t-now">효과 · ${r.desc}</div>`;
      return `<button class="relic-card ${have ? '' : 'locked'} ${on ? 'equipped' : ''}" data-id="${r.id}" data-tip="${escapeAttr(tip)}">
        <span class="rg-glyph">${r.glyph}</span>
        <span class="rg-name">${have ? r.kr : '???'}</span>
        <span class="rg-desc">${have ? r.desc : '뽑기로 획득'}</span>
        ${on ? '<span class="rq">◆</span>' : ''}
      </button>`;
    }).join('');
    this.dom.labHint.textContent = `장착 ${g.save.equipped.length} / ${slots}칸 · 보유 ${owned} / ${RELICS.length}종`;
    this.dom.labBody.innerHTML = `
      <div class="relics-wrap">
        <div class="relic-draw">
          <button id="btnDraw" ${drawable ? '' : 'disabled'}>유물 뽑기 · 코어 ${BASE.relicDraw}</button>
          <span>가진 코어 ${fmt(g.save.cores)} · 남은 유물 ${RELICS.length - owned}종</span>
        </div>
        <div class="slot-info">장착 <b>${g.save.equipped.length}</b> / ${slots}칸 — 장착한 유물만 효과가 적용된다</div>
        <div class="relic-grid">${cards}</div>
      </div>`;
  }

  renderGrid() {
    const g = this.game;
    const links = g.save.links;
    const nodePos = Object.fromEntries(GRID_NODES.map((n) => [n.id, n]));
    const edges = links.map((id) => {
      const l = LINK_BY_ID[id];
      if (!l) return '';
      const a = nodePos[l.a], b = nodePos[l.b];
      if (!a || !b) return '';
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(95,230,255,0.8)" stroke-width="0.6" stroke-linecap="round" filter="url(#glow)"/>`;
    }).join('');
    const activeNodes = new Set();
    for (const id of links) { const l = LINK_BY_ID[id]; if (l) { activeNodes.add(l.a); activeNodes.add(l.b); } }
    const chips = g.save.chips.length
      ? [...new Set(g.save.chips)].map((id) => {
        const l = LINK_BY_ID[id];
        const on = links.includes(id);
        const tip = `<div class="t-name">${l.kr}</div><div class="t-role">${l.a ? '' : ''}${nodeName(l.a)} ↔ ${nodeName(l.b)}</div><div class="t-now">${l.desc} · 두 무기 피해 +${Math.round(l.boost * 100)}%</div>`;
        return `<button class="chip ${on ? 'equipped' : ''}" data-id="${id}" data-tip="${escapeAttr(tip)}">
          <b>${l.kr}</b><span>${nodeName(l.a)} ↔ ${nodeName(l.b)}</span><span>${on ? '분리' : '연결'}</span>
        </button>`;
      }).join('')
      : '<div class="chip empty"><b>칩셋 없음</b><span>10라운드 벽 보스를 처음 부수면 칩셋이 떨어진다</span></div>';
    this.dom.labHint.textContent = `연결 ${links.length} / 6 · 보유 칩셋 ${new Set(g.save.chips).size}개`;
    this.dom.labBody.innerHTML = `
      <div class="grid-wrap">
        <div class="grid-board">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><filter id="glow"><feGaussianBlur stdDeviation="0.8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
            ${edges}
          </svg>
          ${GRID_NODES.map((n) => `
            <div class="gnode ${activeNodes.has(n.id) ? 'active' : ''}" style="left:${n.x}%;top:${n.y}%">
              <b>${n.id === 'core' ? '✦' : (WEAPONS[n.id] ? WEAPONS[n.id].glyph : ORBITAL.glyph)}</b>
              <span>${n.kr}</span>
            </div>`).join('')}
        </div>
        <div class="chips">${chips}</div>
      </div>`;
  }

  renderRebirth() {
    const g = this.game;
    const inRun = g.mode === 'run' || g.mode === 'break';
    const bonus = inRun ? g.rebirthBonus() : 0;
    const rebirths = g.save.rebirths || 0;
    const mul = Math.pow(1 + BASE.rebirthMul, rebirths);
    const cards = PERMA.map((n) => {
      const lv = g.permaLevel(n.id);
      const maxed = lv >= n.max;
      const cost = permaCost(n, lv);
      const poor = !maxed && g.save.cores < cost;
      const nextLv = Math.min(n.max, lv + 1);
      const tip = `
        <div class="t-name">${n.kr} <span style="font-size:14px;color:var(--faint)">${lv}/${n.max}</span></div>
        <div class="t-role">${n.role}</div>
        <div class="t-now">지금 효과 · ${lv > 0 ? n.effect(lv) : '없음'}</div>
        ${maxed ? '<div class="t-max">최대 레벨</div>' : `<div class="t-next">다음 레벨 · ${n.effect(nextLv)}</div>
          <div class="t-cost ${poor ? 'no' : ''}">비용 ${fmt(cost)} 코어${poor ? ' · 코어 부족' : ''}</div>`}`;
      return `<button class="perma-card ${maxed ? 'max' : ''} ${poor ? 'poor' : ''}" data-perma="${n.id}" data-id="p-${n.id}" data-tip="${escapeAttr(tip)}">
        <span class="pg-glyph">${n.glyph}</span>
        <span class="pg-name">${n.kr}</span>
        <span class="pg-lv">${lv} / ${n.max}</span>
        <span class="pg-eff">${lv > 0 ? n.effect(lv) : n.role}</span>
        <span class="pg-cost">${maxed ? '최대' : fmt(cost) + ' 코어'}</span>
      </button>`;
    }).join('');
    this.dom.labHint.textContent = `환생 ${rebirths}회 · 영구 피해 ×${mul.toFixed(2)} · 유물 칸 ${relicSlots(g.save)}`;
    this.dom.labBody.innerHTML = `
      <div class="rebirth-wrap">
        <div class="rb-big">영구 피해 <b>×${mul.toFixed(2)}</b> · 환생 <b>${rebirths}회</b><br>
          <span style="font-size:18px;color:var(--dim);font-weight:600">판이 끝나면 자동으로 환생한다 · 환생마다 영구 피해 +${(BASE.rebirthMul * 100).toFixed(1)}%(복리), 제한시간 +${BASE.timeRebirth}초(최대 20회)</span>
        </div>
        <div class="rb-row">
          <div class="rb-stat"><span>한 판 제한시간</span><b>${runTimeMax(g.stats, g.save).toFixed(1)}초</b></div>
          <div class="rb-stat"><span>코어</span><b>${fmt(g.save.cores)}</b></div>
          <div class="rb-stat"><span>이번 판 보너스</span><b>${inRun ? fmt(bonus) : '—'}</b></div>
        </div>
        <div class="perma-grid">${cards}</div>
        <button id="btnRebirth" class="rb-btn" ${inRun && g.canRebirth() ? '' : 'disabled'}>
          ${inRun ? (g.canRebirth() ? `지금 환생한다 · 코어 +${fmt(bonus)}` : `${BASE.rebirthUnlock}라운드부터 일찍 환생할 수 있다`) : '출격 중에만 일찍 환생할 수 있다'}
        </button>
      </div>`;
  }

  renderContracts() {
    const g = this.game;
    const unlocked = contractsUnlocked(g.save, g.round);
    this.dom.labHint.textContent = unlocked ? '최대 3개 · 위험할수록 코어가 커진다' : `${CONTRACTS_UNLOCK_ROUND}라운드에 닿으면 열린다`;
    const cards = CONTRACTS.map((c) => {
      const on = g.save.contracts.includes(c.id);
      const tip = `<div class="t-name">${c.kr}</div><div class="t-role">다음 판부터 적용</div><div class="t-now">${c.desc}</div>`;
      return `<button class="contract-card ${on ? 'on' : ''} ${unlocked ? '' : 'locked'}" data-id="${c.id}" data-tip="${escapeAttr(tip)}">
        <div class="cc-top"><span class="cc-glyph">${c.glyph}</span><span class="cc-name">${c.kr}</span></div>
        <span class="cc-desc">${c.desc}</span>
        <span class="cc-reward">코어 ×${c.coreMul.toFixed(2)}</span>
      </button>`;
    }).join('');
    const mul = g.save.contracts.reduce((a, id) => a * (CONTRACT_BY_ID[id] ? CONTRACT_BY_ID[id].coreMul : 1), 1);
    this.dom.labBody.innerHTML = `
      <div class="contracts-wrap">
        <div class="contract-grid">${cards}</div>
        <div class="contract-note">다음 판 코어 <b>×${mul.toFixed(2)}</b> · ${g.save.contracts.length}/3 선택</div>
      </div>`;
  }

  renderTitleMeta() {
    const s = this.game.save;
    this.dom.titleRecord.textContent = s.best.round > 0
      ? `최고 기록 · ${s.best.round}라운드 · 환생 ${s.rebirths || 0}회`
      : '아직 부순 적이 없다';
    this.dom.titleCores.textContent = `코어 ${fmt(s.cores)}`;
  }

  // ───────────────────────────────────────────── 배너/토스트
  showBanner(main, sub = '', ms = 1100) {
    this.dom.bannerMain.textContent = main;
    this.dom.bannerSub.textContent = sub;
    this.dom.banner.classList.remove('hidden');
    this.dom.banner.style.animation = 'none';
    void this.dom.banner.offsetWidth;
    this.dom.banner.style.animation = '';
    this.bannerT = ms / 1000;
  }

  toast(text, ms = 1500) {
    this.dom.toast.textContent = text;
    this.dom.toast.classList.remove('hidden');
    this.dom.toast.style.animation = 'none';
    void this.dom.toast.offsetWidth;
    this.dom.toast.style.animation = '';
    this.toastT = ms / 1000;
  }

  // 이정표·탭 해금처럼 한 번만 나오는 큰 알림 — 토스트보다 눈에 띄게
  bigToast(main, sub = '', ms = 2600) {
    if (!this.dom.bigToast) return;
    this.dom.bigToastMain.textContent = main;
    this.dom.bigToastSub.textContent = sub;
    this.dom.bigToast.classList.remove('hidden');
    this.dom.bigToast.style.animation = 'none';
    void this.dom.bigToast.offsetWidth;
    this.dom.bigToast.style.animation = '';
    this.bigToastT = ms / 1000;
  }

  // ───────────────────────────────────────────── 일시정지
  openPause() {
    if (this.game.mode !== 'run') return;
    this.game.paused = true;
    this.dom.pause.classList.remove('hidden');
    this.syncToggles();
  }

  syncToggles() {
    if (this.dom.btnSound) {
      this.dom.btnSound.textContent = this.game.save.muted ? '소리 · 꺼짐' : '소리 · 켜짐';
      this.dom.btnSound.classList.toggle('on', !this.game.save.muted);
    }
    if (this.dom.btnReduce) {
      this.dom.btnReduce.textContent = this.game.save.reduced ? '화면 연출 · 약하게' : '화면 연출 · 보통';
      this.dom.btnReduce.classList.toggle('on', !!this.game.save.reduced);
    }
  }

  // ───────────────────────────────────────────── 도감 · 기록
  openCodex() {
    this.dom.title.classList.add('hidden');
    this.dom.codex.classList.remove('hidden');
    this.renderCodex();
    this.audio.ui();
  }

  isCodexOpen() { return !this.dom.codex.classList.contains('hidden'); }

  closeCodex() {
    this.dom.codex.classList.add('hidden');
    if (this.game.mode === 'title') this.dom.title.classList.remove('hidden');
    this.renderTitleMeta();
  }

  renderCodex() {
    const s = this.game.save;
    const seen = s.seenTiers || {};
    const cleared = s.best.round || 0;
    const roman = { rubble: '◈', vault: '▣', fusor: '⌁', obsidian: '⬣', void: '✧' };
    const desc = {
      rubble: '부서진 잔해가 굴러다니는 바닥. 처음 배우는 곳.',
      vault: '증기와 쇠 냄새. 안쪽에서 빛이 새는 거대한 금고.',
      fusor: '궤도를 도는 고리와 푸른 플라스마. 단단한 합금.',
      obsidian: '표면을 타고 용암이 흐르는 흑요석 거신.',
      void: '끝을 알 수 없는 비석. 별이 안에서 돈다.',
    };
    const cards = TIERS.map((t) => {
      const open = !!seen[t.id] || cleared >= t.from;
      const clean = cleared >= t.to || (t.to > 900 && cleared >= 51);
      return `<div class="tier-card ${open ? 'cleared' : 'locked'}">
        <span class="tc-glyph" style="color:${t.accent}">${roman[t.id] || '◈'}</span>
        <span class="tc-name">${open ? t.kr : '???'}</span>
        <span class="tc-range">${open ? `${t.from} ~ ${t.to > 900 ? '∞' : t.to} 라운드` : '아직 만나지 않았다'}</span>
        <span class="tc-desc">${open ? desc[t.id] : '더 깊이 가면 만난다'}</span>
        <span class="tc-mark">${clean ? '돌파 완료' : open ? '조우함' : '잠김'}</span>
      </div>`;
    }).join('');
    this.dom.codexSum.innerHTML = `
      <div><span>최고 라운드</span><b>${cleared}</b></div>
      <div><span>총 도전</span><b>${fmt(s.runs || 0)}</b></div>
      <div><span>환생</span><b>${fmt(s.rebirths || 0)}</b></div>
      <div><span>누적 피해</span><b>${fmt(s.totalDamage || 0)}</b></div>
      <div><span>유물</span><b>${s.relics.length} / ${RELICS.length}</b></div>
      <div><span>최장 생존</span><b>${(s.bestTime || 0).toFixed(1)}초</b></div>`;
    const relicCells = RELICS.map((r) => {
      const have = s.relics.includes(r.id);
      const on = s.equipped.includes(r.id);
      return `<div class="relic-cell ${have ? '' : 'locked'} ${on ? 'on' : ''}">
        <span class="rc-glyph">${r.glyph}</span>
        <span class="rc-name">${have ? r.kr : '???'}</span>
        <span class="rc-desc">${have ? r.desc : '미발견'}</span>
      </div>`;
    }).join('');
    const contractCells = CONTRACTS.map((c) => {
      const seen = !!s.seenContracts[c.id];
      return `<div class="contract-cell ${seen ? '' : 'locked'}">
        <span>${c.glyph}</span><b>${seen ? c.kr : '???'}</b><em>${seen ? c.desc : '아직 맺지 않은 계약'}</em>
      </div>`;
    }).join('');
    this.dom.codexBody.innerHTML = `
      <div class="codex-sec"><h3>모노리스</h3><div class="tier-row">${cards}</div></div>
      <div class="codex-sec"><h3>유물 <span>${s.relics.length} / ${RELICS.length}</span></h3><div class="relic-cells">${relicCells}</div></div>
      <div class="codex-sec"><h3>시련 <span>${Object.keys(s.seenContracts || {}).length} / ${CONTRACTS.length}</span></h3><div class="contract-cells">${contractCells}</div></div>
      <div class="codex-sec"><h3>이정표 <span>${MILESTONES.filter((m) => (s.milestones || {})[m.id]).length} / ${MILESTONES.length}</span></h3>
        <div class="mile-cells">${MILESTONES.map((m) => {
          const got = !!(s.milestones || {})[m.id];
          return `<div class="mile-cell ${got ? 'got' : ''}"><span>${got ? '★' : '☆'}</span><b>${m.kr}</b><em>${m.need}</em></div>`;
        }).join('')}</div></div>
      <div class="codex-note">벽 보스는 <b>10 · 20 · 35 · 50 · 60 라운드</b> — 처음 부수면 칩셋과 코어를 크게 준다.<br>
      50라운드를 넘기면 <b>심연</b>이 이어진다. 5라운드마다 각성 보상이 따라온다.</div>`;
  }

  // ───────────────────────────────────────────── 초보 안내
  coachFor() {
    const g = this.game;
    const s = g.save;
    if (!s.tutorial) return null;
    if (g.mode !== 'run' && g.mode !== 'break') return null;
    const step = s.tutorialStep || 0;
    if (step === 0) return '보스를 <b>가로질러</b> 길게 그으면 크게 벤다';
    if (step === 1 && g.gold >= 40) return '<b>Tab</b> — 번 골드로 별을 켜면 즉시 강해진다';
    if (step === 2 && s.cores >= BASE.relicDraw) return '<b>Tab · 유물</b> — 코어로 영구 유물을 뽑는다';
    return null;
  }

  syncCoach() {
    const txt = this.coachFor();
    if (!txt) {
      if (this.coachKey) { this.dom.coach.classList.add('hidden'); this.coachKey = ''; }
      return;
    }
    if (txt !== this.coachKey) {
      this.dom.coachTxt.innerHTML = txt;
      this.dom.coach.classList.remove('hidden');
      this.coachKey = txt;
    }
  }
  closePause() {
    this.game.paused = false;
    this.dom.pause.classList.add('hidden');
  }

  update(dt) {
    const g = this.game;
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.dom.banner.classList.add('hidden');
    }
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.dom.toast.classList.add('hidden');
    }
    if (this.bigToastT > 0) {
      this.bigToastT -= dt;
      if (this.bigToastT <= 0) this.dom.bigToast.classList.add('hidden');
    }
    if (g.mode === 'run' || g.mode === 'break') {
      this.dom.hud.classList.remove('hidden');
      this.syncHud();
    }
    this.syncCoach();
    if (g.mode !== this.lastMode) {
      this.onMode(g.mode);
      this.lastMode = g.mode;
    }
  }

  onMode(mode) {
    const g = this.game;
    if (mode === 'run') {
      this.dom.results.classList.add('hidden');
      this.dom.hud.classList.remove('hidden');
      this.dom.hud.classList.add('show');
    } else if (mode === 'results') {
      this.dom.hud.classList.remove('show');
      this.showResults(g.lastResult);
      this.audio.endRun();
    } else if (mode === 'title') {
      this.dom.hud.classList.add('hidden');
      if (!this.labOpen) this.dom.title.classList.remove('hidden');
      this.renderTitleMeta();
    }
  }

  handleEvents(events) {
    for (const ev of events) {
      switch (ev.type) {
        case 'tier':
          this.showBanner(ev.tier.kr, `${ev.tier.from}라운드부터`, 1400);
          this.audio.tierIn();
          break;
        case 'wall':
          this.showBanner('벽 보스', `체력 ×${ev.mul.toFixed(1)}`, 900);
          this.audio.wallIn();
          break;
        case 'unlock': {
          const nm = ev.id === 'orbital' ? '위성' : WEAPONS[ev.id] ? WEAPONS[ev.id].kr : ev.id;
          this.toast(`${nm} 해금`, 1400);
          this.audio.unlock();
          break;
        }
        case 'tabUnlock': {
          this.bigToast(`강화 · ${ev.kr} 탭이 열렸다`, 'Tab 을 눌러 확인한다', 2400);
          const b = this.dom.labTabs.querySelector(`button[data-tab="${ev.id}"]`);
          if (b) { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 2600); }
          this.audio.unlock();
          break;
        }
        case 'phase':
          this.showBanner('격노', ev.phase === 2 ? '장갑이 모두 부서졌다 · 약점이 몰려온다' : '표면이 갈라졌다 · 약점이 잦아진다', 1100);
          this.audio.phase();
          break;
        case 'milestone':
          this.bigToast(`이정표 · ${ev.kr}`, ev.need, 3000);
          break;
        case 'clear':
          if (ev.round % 10 === 0) this.showBanner(`${ev.round}라운드 돌파`, '', 700);
          break;
        case 'fever':
          if (ev.on) { this.showBanner('공명 폭주', '', 700); this.audio.fever(); }
          break;
        case 'sealHit':
          this.audio.seal();
          break;
        case 'relic':
          this.toast(`유물 · ${ev.relic.kr}`, 2000);
          this.audio.relic();
          if ((this.game.save.tutorialStep || 0) <= 2) {
            this.game.save.tutorialStep = 3;
            this.game.saveGame();
          }
          break;
        case 'chip':
          this.toast(`칩셋 · ${LINK_BY_ID[ev.id] ? LINK_BY_ID[ev.id].kr : ''}`, 2000);
          break;
        case 'cut':
          if ((this.game.save.tutorialStep || 0) === 0) {
            this.game.save.tutorialStep = 1;
            this.game.saveGame();
          }
          break;
        case 'starBuy':
          if ((this.game.save.tutorialStep || 0) <= 1) {
            this.game.save.tutorialStep = 2;
            this.game.saveGame();
          }
          break;
        case 'awaken':
          this.showBanner(`심연 ${ev.level}각성`, `코어 +${fmt(ev.amount)}`, 1200);
          break;
        default:
          break;
      }
    }
  }
}

function nodeName(id) {
  if (id === 'orbital') return '위성';
  if (id === 'core') return '심장';
  return WEAPONS[id] ? WEAPONS[id].kr : id;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
