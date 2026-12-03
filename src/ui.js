// MONOLITH BREAKER — DOM UI (v5 · 이슈 #1 전면 개편)
// · 기본 강화: 별자리 폐기 → 3단계 직관적 스킬트리/그리드 (언제든 구매 가능, 잠김 툴팁, 가능 하이라이트)
// · 신규 [스킬] 탭: 로스트아크 트라이포트 방식 (검류 4종 × 3티어 × 2~3특성 선택)
// · 유물 탭: 최상단 장착란 + 슬롯 확장 + 3택 뽑기 드래프트 + 점진적 가격
// · 결산 화면: 정확히 6가지 핵심 요소(도달 R / 최고 R / 누적 피해 / 번 골드 / 강화탭 / 다시 도전)
// · 환생 탭: 수동 전략 환생(골드/강화/라운드 리셋 → 대량 코어 + 영구 배율 +15%)

import {
  WEAPONS, WEAPON_ORDER, ORBITAL,
  STARS, STAR_TIERS, STAR_BY_ID, starCost, starUnlocked, starReqText,
  TRIPODS, TRIPOD_TIERS, tripodTierUnlocked,
  RELICS, RELIC_BY_ID, relicDrawCost, relicSlotExpandCost,
  LINK_BY_ID, GRID_NODES, CONTRACTS, CONTRACT_BY_ID,
  CONTRACTS_UNLOCK_ROUND, TABS, tabState, tierForRound, relicSlots, fmt, contractsUnlocked, MILESTONES,
  BASE, runTimeMax, PERMA, permaCost, TIERS,
} from './config.js?v=20261203v5';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

const TAB_GUIDE = {
  stars: '<b>골드</b>로 검술을 강화한다. 일반 도전이 끝나도 골드와 강화는 <b>유지</b>되며, 언제든 즉시 강화할 수 있다.',
  skills: '검류 4종의 <b>트라이포트 특성</b>을 티어별로 1개씩 골라 공격 스타일을 바꾼다. (무료 변경 가능)',
  relics: '<b>코어</b>로 3장 중 1장을 고르는 <b>3택 유물 뽑기</b>. 보유 유물을 눌러 최상단 슬롯에 장착한다.',
  grid: '벽 보스가 떨어뜨린 <b>칩셋</b>을 꽂아 두 검류를 서로 강화한다. 최대 6개.',
  rebirth: '성장이 벽에 막혔을 때 직접 <b>환생</b>한다. 골드·기본 강화·라운드가 1R로 초기화되는 대신 <b>대량의 코어와 영구 피해 +15%</b>를 얻는다.',
  contracts: '<b>시련</b>은 다음 판을 더 위험하게 만들고 코어를 더 준다. 최대 3개.',
};

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.labOpen = false;
    this.labFrom = 'title';
    this.tab = 'stars';
    this.skillWeapon = 'blade';
    this.bannerT = 0;
    this.toastT = 0;
    this.lastMode = '';
    this.weaponCards = {};
    this.dom = {
      hud: $('hud'), roundNum: $('roundNum'), tierTag: $('tierTag'),
      timeText: $('timeText'), timeBar: $('timeBar'), timerCap: $('timerCap'),
      dpsText: $('dpsText'), goldText: $('goldText'), coreText: $('coreText'),
      feverWrap: $('feverWrap'), feverFill: $('feverFill'), feverLabel: $('feverLabel'), feverPct: $('feverPct'),
      weaponBar: $('weaponBar'),
      title: $('title'), titleCores: $('titleCores'), titleRecord: $('titleRecord'),
      results: $('results'), resRound: $('resRound'), resBestRound: $('resBestRound'),
      resDamage: $('resDamage'), resGold: $('resGold'),
      lab: $('lab'), labBody: $('labBody'), labCores: $('labCores'), labGold: $('labGold'),
      labTabs: $('labTabs'), labHint: $('labHint'), labGuide: $('labGuide'),
      pause: $('pause'), banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'),
      toast: $('toast'), tip: $('tip'),
      nextWall: $('nextWall'),
      codex: $('codex'), codexBody: $('codexBody'), codexSum: $('codexSum'),
      coach: $('coach'), coachTxt: $('coachTxt'),
      btnHover: $('btnHover'), btnSound: $('btnSound'), btnReduce: $('btnReduce'),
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
    $('btnRetry').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.startRun(); });
    $('btnLabTitle').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('title'); });
    $('btnLab').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('results'); });
    $('btnLabClose').addEventListener('click', () => { this.audio.ui(); this.closeLab(); });
    $('btnResume').addEventListener('click', () => { this.audio.ui(); this.closePause(); });
    $('btnQuit').addEventListener('click', () => { this.audio.ui(); this.closePause(); this.game.abandon(); });
    $('btnCodex').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openCodex(); });
    $('btnCodexClose').addEventListener('click', () => { this.audio.ui(); this.closeCodex(); });
    if (this.dom.btnHover) {
      this.dom.btnHover.addEventListener('click', () => {
        const next = this.game.save.hoverAttack === false;
        this.game.setHoverAttack(next);
        this.syncToggles();
        this.audio.ui();
        this.toast(next ? '조작 · 무클릭 마우스 스와이프' : '조작 · 클릭 드래그', 1300);
      });
    }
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
      this.hideTip();
      this.renderLab();
      this.audio.ui();
    });

    this.dom.labBody.addEventListener('click', (e) => {
      // 1) 기본 강화 트리 — 모드 제한 없이 보유 골드 & 선행 조건 충족 시 즉시 구매!
      const star = e.target.closest('.upg-card');
      if (star && this.tab === 'stars') {
        const id = star.dataset.id;
        if (this.game.buyStar(id)) {
          this.audio.buy();
          this.renderLab();
          this.syncHud();
        } else {
          this.audio.error();
          this.bump(star);
          if (!this.game.starUnlocked(id)) {
            this.toast(starReqText(STAR_BY_ID[id]) || '선행 강화를 먼저 올려야 한다', 1500);
          }
        }
        return;
      }

      // 2) 신규 [스킬] 탭 — 무기 전환 & 트라이포트 선택
      const swBtn = e.target.closest('.skill-wtab');
      if (swBtn && this.tab === 'skills') {
        this.skillWeapon = swBtn.dataset.weapon;
        this.audio.ui();
        this.renderLab();
        return;
      }
      const tpCard = e.target.closest('.tripod-card');
      if (tpCard && this.tab === 'skills') {
        const wid = tpCard.dataset.weapon;
        const ti = Number(tpCard.dataset.tier);
        const tid = tpCard.dataset.tripod;
        if (this.game.selectTripod(wid, ti, tid)) {
          this.audio.buy();
          this.renderLab();
          this.syncHud();
        } else {
          this.audio.error();
          this.bump(tpCard);
        }
        return;
      }

      // 3) 유물 탭 — 3택 뽑기 시작 / 3택 카드 선택 / 상단 장착란 해제 / 슬롯 확장 / 보유 유물 장착 토글
      const draw = e.target.closest('#btnDraw');
      if (draw && this.tab === 'relics') {
        const r = this.game.startRelicDraft();
        if (r.ok) { this.audio.relic(); this.renderLab(); }
        else { this.audio.error(); this.toast(r.reason === '모두 모았다' ? '모든 유물을 모았다' : '코어가 모자란다', 1500); }
        return;
      }
      const pick = e.target.closest('.draft-card');
      if (pick && this.tab === 'relics') {
        const r = this.game.pickRelicDraft(pick.dataset.id);
        if (r.ok) {
          this.audio.buy();
          this.renderLab();
          this.toast(`유물 획득 · ${r.relic.kr}`, 1800);
        } else {
          this.audio.error();
        }
        return;
      }
      const expand = e.target.closest('#btnSlotExpand');
      if (expand && this.tab === 'relics') {
        const r = this.game.expandRelicSlot();
        if (r.ok) {
          this.audio.buy();
          this.renderLab();
          this.toast(`유물 장착 슬롯 확장 (${r.slots}칸)`, 1600);
        } else {
          this.audio.error();
          this.toast(r.reason === '최대 슬롯' ? '최대 슬롯에 도달했다' : '코어가 모자란다', 1400);
        }
        return;
      }
      const eqSlot = e.target.closest('.eq-slot.filled');
      if (eqSlot && this.tab === 'relics') {
        const id = eqSlot.dataset.id;
        if (this.game.toggleRelic(id)) { this.audio.ui(); this.renderLab(); }
        return;
      }
      const relic = e.target.closest('.relic-card');
      if (relic && this.tab === 'relics') {
        const id = relic.dataset.id;
        if (!this.game.save.relics.includes(id)) { this.audio.error(); return; }
        if (this.game.toggleRelic(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(relic); this.toast('장착 슬롯이 가득 찼다 — 상단에서 해제하거나 확장하세요', 1600); }
        return;
      }

      // 4) 배선도
      const chip = e.target.closest('.chip');
      if (chip && this.tab === 'grid' && chip.dataset.id) {
        const id = chip.dataset.id;
        if (chip.classList.contains('equipped')) { this.game.unsocketLink(id); this.audio.ui(); this.renderLab(); }
        else if (this.game.socketLink(id)) { this.audio.buy(); this.renderLab(); }
        else this.audio.error();
        return;
      }

      // 5) 시련
      const cc = e.target.closest('.contract-card');
      if (cc && this.tab === 'contracts') {
        const id = cc.dataset.id;
        if (this.game.toggleContract(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(cc); }
        return;
      }

      // 6) 환생 & 영구 강화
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
          this.audio.rebirth();
          this.renderLab();
          this.renderTitleMeta();
          this.bigToast(`환생 완료 · ${ok.rebirths}회`, `코어 +${fmt(ok.bonus)} · 영구 피해 ×${Math.pow(1 + BASE.rebirthMul, ok.rebirths).toFixed(2)}`, 2800);
        }
        return;
      }
    });

    // 툴팁 (잠긴 노드 포함 모든 [data-tip] 즉시 표시)
    this.dom.labBody.addEventListener('mousemove', (e) => {
      const host = e.target.closest('[data-tip]');
      if (!host) { this.hideTip(); return; }
      const html = host.getAttribute('data-tip');
      const key = host.dataset.id || host.dataset.tripod || host.dataset.perma || html.slice(0, 24);
      if (this.dom.tip.dataset.owner !== key) {
        this.dom.tip.innerHTML = html;
        this.dom.tip.dataset.owner = key;
      }
      this.dom.tip.classList.remove('hidden');
      const pad = 16;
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

  // ───────────────────────────────────────────── HUD (4검류 슬롯)
  buildWeaponBar() {
    this.dom.weaponBar.innerHTML = '';
    // 검류 4종 선형 SVG 아이콘
    const ICONS = {
      blade: '<svg viewBox="0 0 36 36"><path d="M6 30 L30 6 M22 6 L30 6 L30 14 M10 20 L16 26 M4 32 L10 26"/></svg>',
      hammer: '<svg viewBox="0 0 36 36"><path d="M6 26 L26 6 M12 30 L32 10 M21 6 L26 6 L26 11 M27 10 L32 10 L32 15 M8 22 L12 26"/></svg>',
      drill: '<svg viewBox="0 0 36 36"><path d="M5 31 L31 5 M21 5 L31 5 L31 15 M11 19 L17 25 M16 14 L22 20 M21 9 L27 15"/></svg>',
      orbital: '<svg viewBox="0 0 36 36"><polygon points="18,3 21,15 33,18 21,21 18,33 15,21 3,18 15,15"/><circle cx="18" cy="18" r="2.8"/></svg>',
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
        <div class="wc-top"><span class="name">${w.kr}</span><span class="en">${isOrb ? '자동 비검' : w.hint}</span></div>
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
    const best = Math.max(g.round, (g.save.best && g.save.best.round) || 0);
    for (const id of WEAPON_ORDER) {
      const card = this.weaponCards[id];
      if (!card) continue;
      const unlocked = best >= WEAPONS[id].unlockRound;
      const sealed = g.stats.disableWeapon === id;
      card.classList.toggle('locked', !unlocked);
      card.classList.toggle('sealed', sealed);
      card.classList.toggle('active', g.weapon === id && unlocked && !sealed);
      const label = sealed ? '봉인됨' : unlocked ? WEAPONS[id].hint : `${WEAPONS[id].unlockRound}R 해금`;
      if (card._label !== label) { card._label = label; card.querySelector('.en').textContent = label; }
      const starId = id === 'blade' ? 'edge' : id === 'hammer' ? 'weight' : 'heat';
      const n = (g.stars && g.stars[starId]) || 0;
      if (card._pips !== n) {
        card._pips = n;
        card.querySelector('.lvl').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.min(5, n) ? 'on' : ''}"></i>`).join('');
      }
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
      const unlocked = g.stats.orbitalBlades > 0;
      orb.classList.toggle('locked', !unlocked && best < ORBITAL.unlockRound);
      orb.classList.toggle('active', unlocked);
      const label = unlocked ? `${g.stats.orbitalBlades}기 회전` : `${ORBITAL.unlockRound}R 해금`;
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
    this.dom.tierTag.style.color = wall ? '#ffd166' : '';
    const next = BASE.wallRounds.find((r) => r > g.round);
    if (this.dom.nextWall) {
      this.dom.nextWall.textContent = wall ? '벽 돌파 중' : next ? `다음 벽 ${next - g.round}R` : '심연';
      this.dom.nextWall.classList.toggle('wall', !!wall || (next && next - g.round <= 1));
    }
    this.dom.timeText.textContent = g.timeLeft.toFixed(1) + '초';
    this.dom.timeBar.style.width = (g.timeFrac * 100).toFixed(1) + '%';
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

  // ───────────────────────────────────────────── 결산 (정확히 6요소 간소화)
  showResults(r) {
    const res = r || this.game.lastResult;
    if (!res) return;
    this.hideAll();
    this.dom.results.classList.remove('hidden');
    this.dom.resRound.textContent = `${res.round}R`;
    if (this.dom.resBestRound) this.dom.resBestRound.textContent = `${res.bestRound || this.game.save.best.round || res.round}R`;
    this.dom.resDamage.textContent = fmt(res.damage);
    this.dom.resGold.textContent = `+${fmt(res.gold)}`;
  }

  // ───────────────────────────────────────────── 강화소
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
    if (this.tab === 'stars') this.renderUpgradeTree();
    else if (this.tab === 'skills') this.renderSkills();
    else if (this.tab === 'relics') this.renderRelics();
    else if (this.tab === 'grid') this.renderGrid();
    else if (this.tab === 'rebirth') this.renderRebirth();
    else this.renderContracts();
  }

  // ── 1) 기본 강화 탭: 별자리 폐기 → 3단계 직관적 스킬트리/그리드 카드
  renderUpgradeTree() {
    const g = this.game;
    let buyableCount = 0;
    const sections = STAR_TIERS.map((st) => {
      const nodes = STARS.filter((n) => n.tier === st.tier);
      const cards = nodes.map((n) => {
        const lv = g.starLevel(n.id);
        const maxed = lv >= n.max;
        const unlocked = starUnlocked(n, g.stars);
        const cost = starCost(n, lv);
        const canBuy = unlocked && !maxed && g.gold >= cost;
        if (canBuy) buyableCount++;
        const stateCls = maxed ? 'max' : !unlocked ? 'locked' : canBuy ? 'can-buy' : 'poor';
        const reqTxt = starReqText(n);
        const nextLv = Math.min(n.max, lv + 1);
        const tip = !unlocked
          ? `<div class="t-name">🔒 ${n.kr}</div>
             <div class="t-role">${n.role}</div>
             <div class="t-cost no">해금 조건 · ${reqTxt}</div>
             <div class="t-next">Lv.1 효과 · ${n.effect(1)}</div>`
          : `<div class="t-name">${n.kr} <span style="font-size:13px;color:var(--faint)">Lv.${lv}/${n.max}</span></div>
             <div class="t-role">${n.role}</div>
             <div class="t-now">현재 효과 · ${lv > 0 ? n.effect(lv) : '미강화'}</div>
             ${maxed ? '<div class="t-max">최대 레벨 달성</div>' : `<div class="t-next">다음 레벨 · ${n.effect(nextLv)}</div>
               <div class="t-cost ${canBuy ? '' : 'no'}">비용 · ${fmt(cost)} 골드${canBuy ? ' (강화 가능)' : ' · 골드 부족'}</div>`}`;
        const badge = maxed ? '<span class="uc-badge max">최대</span>'
          : !unlocked ? '<span class="uc-badge lock">잠김</span>'
            : canBuy ? '<span class="uc-badge ok">강화 가능</span>' : '';
        return `<button class="upg-card ${stateCls}" data-id="${n.id}" data-tip="${escapeAttr(tip)}">
          ${badge}
          <div class="uc-head">
            <span class="uc-glyph">${unlocked ? n.glyph : '🔒'}</span>
            <span class="uc-name">${n.kr}</span>
            <span class="uc-lv">${lv}/${n.max}</span>
          </div>
          <div class="uc-eff">${unlocked ? (lv > 0 ? n.effect(lv) : n.effect(1)) : reqTxt}</div>
          <div class="uc-foot">
            <span class="uc-bar"><i style="width:${Math.round((lv / n.max) * 100)}%"></i></span>
            <span class="uc-cost">${maxed ? '최대' : !unlocked ? '잠김' : `◈ ${fmt(cost)}`}</span>
          </div>
        </button>`;
      }).join('');
      return `<div class="upg-tier-sec">
        <div class="upg-tier-head"><h3>${st.kr}</h3><span>${st.sub}</span></div>
        <div class="upg-grid">${cards}</div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = buyableCount > 0
      ? `지금 강화 가능한 항목 ${buyableCount}개 · 보유 골드 ${fmt(g.gold)} · 카드를 눌러 즉시 강화`
      : `보유 골드 ${fmt(g.gold)} · 보스를 베어 골드를 모아 강화를 해금하세요`;
    this.dom.labBody.innerHTML = `<div class="upg-tree-wrap">${sections}</div>`;
  }

  // ── 2) 신규 [스킬] 탭 — 로스트아크 트라이포트 방식
  renderSkills() {
    const g = this.game;
    const weaponIds = ['blade', 'hammer', 'drill', 'orbital'];
    if (!TRIPODS[this.skillWeapon]) this.skillWeapon = 'blade';

    const wTabs = weaponIds.map((wid, idx) => {
      const def = TRIPODS[wid];
      const on = wid === this.skillWeapon;
      return `<button class="skill-wtab ${on ? 'on' : ''}" data-weapon="${wid}">
        <span class="sw-key">${idx + 1}</span>
        <b>${def.kr}</b>
        <em>${def.sub}</em>
      </button>`;
    }).join('');

    const curDef = TRIPODS[this.skillWeapon];
    const selectedArr = (g.save.tripods && g.save.tripods[this.skillWeapon]) || [null, null, null];

    const tierCols = TRIPOD_TIERS.map((td, ti) => {
      const unlocked = tripodTierUnlocked(ti, g.save, g.round);
      const list = curDef.tiers[ti] || [];
      const cards = list.map((tr) => {
        const active = unlocked && selectedArr[ti] === tr.id;
        const tip = unlocked
          ? `<div class="t-name">${tr.kr}</div><div class="t-role">${curDef.kr} · ${td.kr}</div><div class="t-now">${tr.desc}</div>`
          : `<div class="t-name">🔒 ${tr.kr}</div><div class="t-cost no">해금 조건 · ${td.needText}</div><div class="t-next">${tr.desc}</div>`;
        return `<button class="tripod-card ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}"
          data-weapon="${this.skillWeapon}" data-tier="${ti}" data-tripod="${tr.id}" data-tip="${escapeAttr(tip)}">
          <div class="tp-top">
            <b>${unlocked ? tr.kr : '🔒 ' + tr.kr}</b>
            ${active ? '<span class="tp-on">적용 중</span>' : ''}
          </div>
          <p>${tr.desc}</p>
        </button>`;
      }).join('');
      return `<div class="tripod-col ${unlocked ? '' : 'locked'}">
        <div class="tp-col-head">
          <h4>${td.kr}</h4>
          <span>${unlocked ? '1개 선택' : td.needText}</span>
        </div>
        <div class="tp-list">${cards}</div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = `${curDef.kr} 트라이포트 · 티어당 1개 특성을 자유롭게 선택·변경할 수 있다`;
    this.dom.labBody.innerHTML = `
      <div class="skills-wrap">
        <div class="skill-wtabs">${wTabs}</div>
        <div class="tripod-grid">${tierCols}</div>
      </div>`;
  }

  // ── 3) 유물 탭: 최상단 장착란 + 슬롯 확장 + 3택 뽑기 드래프트 + 점진적 가격
  renderRelics() {
    const g = this.game;
    const slots = relicSlots(g.save);
    const owned = g.save.relics.length;
    const cost = relicDrawCost(g.save);
    const slotCost = relicSlotExpandCost(g.save);
    const canExpand = Number.isFinite(slotCost) && g.save.cores >= slotCost;
    const draft = Array.isArray(g.save.relicDraft) && g.save.relicDraft.length ? g.save.relicDraft : null;
    const drawable = !draft && g.save.cores >= cost && owned < RELICS.length;

    // 최상단 유물 장착란
    const eqSlots = Array.from({ length: slots }, (_, idx) => {
      const rid = g.save.equipped[idx];
      const r = rid ? RELIC_BY_ID[rid] : null;
      if (r) {
        const tip = `<div class="t-name">${r.kr}</div><div class="t-role">장착 중 — 누르면 해제</div><div class="t-now">${r.desc}</div>`;
        return `<button class="eq-slot filled" data-id="${r.id}" data-tip="${escapeAttr(tip)}">
          <span class="eq-glyph">${r.glyph}</span>
          <span class="eq-name">${r.kr}</span>
          <span class="eq-x">해제</span>
        </button>`;
      }
      return `<div class="eq-slot empty"><span>빈 슬롯 ${idx + 1}</span></div>`;
    }).join('');

    // 3택 유물 선택 패널 (뽑기 진행 중일 때 표시)
    let draftHtml = '';
    if (draft) {
      const choices = draft.map((id) => RELIC_BY_ID[id]).filter(Boolean).map((r) => `
        <button class="draft-card" data-id="${r.id}">
          <span class="dc-k">3택 선택</span>
          <span class="dc-glyph">${r.glyph}</span>
          <b class="dc-name">${r.kr}</b>
          <span class="dc-desc">${r.desc}</span>
          <span class="dc-btn">이 유물 선택</span>
        </button>`).join('');
      draftHtml = `<div class="draft-panel">
        <div class="draft-head">유물 3택 — 원하는 특수 유물 1장을 선택하세요</div>
        <div class="draft-row">${choices}</div>
      </div>`;
    }

    const cards = RELICS.map((r) => {
      const have = g.save.relics.includes(r.id);
      const on = g.save.equipped.includes(r.id);
      const tip = `
        <div class="t-name">${r.kr}</div>
        <div class="t-role">${have ? (on ? '장착 중 — 누르면 해제' : '보유 중 — 누르면 상단 슬롯에 장착') : '미보유 유물 (3택 뽑기로 획득)'}</div>
        <div class="t-now">특수 효과 · ${r.desc}</div>`;
      return `<button class="relic-card ${have ? '' : 'locked'} ${on ? 'equipped' : ''}" data-id="${r.id}" data-tip="${escapeAttr(tip)}">
        <span class="rg-glyph">${r.glyph}</span>
        <span class="rg-name">${have ? r.kr : '???'}</span>
        <span class="rg-desc">${have ? r.desc : '3택 뽑기로 획득'}</span>
        ${on ? '<span class="rq">장착</span>' : ''}
      </button>`;
    }).join('');

    this.dom.labHint.textContent = `장착 ${g.save.equipped.length}/${slots}칸 · 보유 ${owned}/${RELICS.length}종 · 다음 뽑기 비용 ${fmt(cost)} 코어`;
    this.dom.labBody.innerHTML = `
      <div class="relics-wrap">
        <div class="eq-bar-wrap">
          <div class="eq-bar-head">
            <span>장착 중인 유물 <b>${g.save.equipped.length} / ${slots}</b></span>
            <button id="btnSlotExpand" class="slot-expand-btn" ${canExpand ? '' : 'disabled'}>
              ${Number.isFinite(slotCost) ? `+ 슬롯 확장 · ❖ ${fmt(slotCost)}` : '슬롯 최대 확장 완료'}
            </button>
          </div>
          <div class="eq-slots">${eqSlots}</div>
        </div>
        ${draftHtml}
        <div class="relic-draw">
          <button id="btnDraw" ${drawable ? '' : 'disabled'}>
            ${draft ? '위 3장 중 1장을 선택하세요' : owned >= RELICS.length ? '모든 유물 수집 완료' : `유물 3택 뽑기 · ❖ ${fmt(cost)} 코어`}
          </button>
          <span>보유 코어 <b>${fmt(g.save.cores)}</b> · 남은 유물 ${RELICS.length - owned}종 (보유 수에 따라 비용 상승)</span>
        </div>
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
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(34,243,255,0.85)" stroke-width="0.6" stroke-linecap="round"/>`;
    }).join('');
    const activeNodes = new Set();
    for (const id of links) { const l = LINK_BY_ID[id]; if (l) { activeNodes.add(l.a); activeNodes.add(l.b); } }
    const chips = g.save.chips.length
      ? [...new Set(g.save.chips)].map((id) => {
        const l = LINK_BY_ID[id];
        const on = links.includes(id);
        const tip = `<div class="t-name">${l.kr}</div><div class="t-role">${nodeName(l.a)} ↔ ${nodeName(l.b)}</div><div class="t-now">${l.desc} · 두 검류 피해 +${Math.round(l.boost * 100)}%</div>`;
        return `<button class="chip ${on ? 'equipped' : ''}" data-id="${id}" data-tip="${escapeAttr(tip)}">
          <b>${l.kr}</b><span>${nodeName(l.a)} ↔ ${nodeName(l.b)}</span><span>${on ? '분리' : '연결'}</span>
        </button>`;
      }).join('')
      : '<div class="chip empty"><b>칩셋 없음</b><span>10라운드 벽 보스를 처음 부수면 칩셋이 떨어진다</span></div>';
    this.dom.labHint.textContent = `연결 ${links.length} / 6 · 보유 칩셋 ${new Set(g.save.chips).size}개`;
    this.dom.labBody.innerHTML = `
      <div class="grid-wrap">
        <div class="grid-board">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">${edges}</svg>
          ${GRID_NODES.map((n) => `
            <div class="gnode ${activeNodes.has(n.id) ? 'active' : ''}" style="left:${n.x}%;top:${n.y}%">
              <b>${n.id === 'core' ? '✦' : (WEAPONS[n.id] ? WEAPONS[n.id].glyph : ORBITAL.glyph)}</b>
              <span>${n.kr}</span>
            </div>`).join('')}
        </div>
        <div class="chips">${chips}</div>
      </div>`;
  }

  // ── 5) 환생 탭: 수동 전략 환생 (Prestige)
  renderRebirth() {
    const g = this.game;
    const canRb = g.canRebirth();
    const bonus = canRb ? g.rebirthBonus() : 0;
    const rebirths = g.save.rebirths || 0;
    const curMul = Math.pow(1 + BASE.rebirthMul, rebirths);
    const nextMul = Math.pow(1 + BASE.rebirthMul, rebirths + 1);
    const peak = Math.max(g.round, (g.save.best && g.save.best.round) || 0);

    const cards = PERMA.map((n) => {
      const lv = g.permaLevel(n.id);
      const maxed = lv >= n.max;
      const cost = permaCost(n, lv);
      const poor = !maxed && g.save.cores < cost;
      const nextLv = Math.min(n.max, lv + 1);
      const tip = `
        <div class="t-name">${n.kr} <span style="font-size:13px;color:var(--faint)">${lv}/${n.max}</span></div>
        <div class="t-role">${n.role}</div>
        <div class="t-now">현재 효과 · ${lv > 0 ? n.effect(lv) : '없음'}</div>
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

    this.dom.labHint.textContent = `환생 ${rebirths}회 · 영구 피해 ×${curMul.toFixed(2)} · 유물 장착 칸 ${relicSlots(g.save)}`;
    this.dom.labBody.innerHTML = `
      <div class="rebirth-wrap">
        <div class="rb-big">영구 피해 <b>×${curMul.toFixed(2)}</b> → 환생 시 <b>×${nextMul.toFixed(2)}</b> (환생 ${rebirths}회)<br>
          <span class="rb-sub">환생 시 <b>골드 · 기본 강화 · 현재 라운드(1R)</b>가 초기화되며, 코어 · 유물 · 트라이포트 · 영구 강화는 보존된다.</span>
        </div>
        <div class="rb-row">
          <div class="rb-stat"><span>최고 도달 라운드</span><b>${peak}R</b></div>
          <div class="rb-stat"><span>환생 시 획득 코어</span><b>+${fmt(bonus)}</b></div>
          <div class="rb-stat"><span>제한시간</span><b>${runTimeMax(g.stats, g.save).toFixed(1)}초</b></div>
        </div>
        <button id="btnRebirth" class="rb-btn" ${canRb ? '' : 'disabled'}>
          ${canRb ? `환생하기 · 코어 +${fmt(bonus)} 획득 (1R 초기화)` : `${BASE.rebirthUnlock}라운드 도달 시 환생 가능`}
        </button>
        <div class="perma-grid">${cards}</div>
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
      ? `최고 기록 · ${s.best.round}라운드 · 골드 ${fmt(this.game.gold)} · 환생 ${s.rebirths || 0}회`
      : '아직 부순 적이 없다';
    this.dom.titleCores.textContent = `골드 ${fmt(this.game.gold)} · 코어 ${fmt(s.cores)}`;
  }

  // ───────────────────────────────────────────── 배너/토스트/일시정지/도감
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

  openPause() {
    if (this.game.mode !== 'run') return;
    this.game.paused = true;
    this.dom.pause.classList.remove('hidden');
    this.syncToggles();
  }

  syncToggles() {
    if (this.dom.btnHover) {
      const h = this.game.save.hoverAttack !== false;
      this.dom.btnHover.textContent = h ? '조작 · 무클릭 스와이프' : '조작 · 클릭 드래그';
      this.dom.btnHover.classList.toggle('on', h);
    }
    if (this.dom.btnSound) {
      this.dom.btnSound.textContent = this.game.save.muted ? '소리 · 꺼짐' : '소리 · 켜짐';
      this.dom.btnSound.classList.toggle('on', !this.game.save.muted);
    }
    if (this.dom.btnReduce) {
      this.dom.btnReduce.textContent = this.game.save.reduced ? '화면 연출 · 약하게' : '화면 연출 · 보통';
      this.dom.btnReduce.classList.toggle('on', !!this.game.save.reduced);
    }
  }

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
    const roman = { rubble: '◈', vault: '▣', fusor: '⚡', obsidian: '⬣', void: '✧' };
    const desc = {
      rubble: '부서진 오파츠 잔해. 발도 참격을 익히는 곳.',
      vault: '황동과 강철 장갑의 거대한 증기 금고.',
      fusor: '자이로 고리와 시안 플라즈마가 도는 티타늄 융합로.',
      obsidian: '마그마 균열이 흐르는 유리질 흑요석 거신.',
      void: '끝을 알 수 없는 공허의 비석.',
    };
    const cards = TIERS.map((t) => {
      const open = !!seen[t.id] || cleared >= t.from;
      const clean = cleared >= t.to || (t.to > 900 && cleared >= 51);
      return `<div class="tier-card ${open ? 'cleared' : 'locked'}">
        <span class="tc-glyph" style="color:${t.accent}">${roman[t.id] || '◈'}</span>
        <span class="tc-name">${open ? t.kr : '???'}</span>
        <span class="tc-range">${open ? `${t.from} ~ ${t.to > 900 ? '∞' : t.to} 라운드` : '미조우'}</span>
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
      const seenC = !!s.seenContracts[c.id];
      return `<div class="contract-cell ${seenC ? '' : 'locked'}">
        <span>${c.glyph}</span><b>${seenC ? c.kr : '???'}</b><em>${seenC ? c.desc : '아직 맺지 않은 계약'}</em>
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
        }).join('')}</div></div>`;
  }

  coachFor() {
    const g = this.game;
    const s = g.save;
    if (!s.tutorial) return null;
    if (g.mode !== 'run' && g.mode !== 'break') return null;
    const step = s.tutorialStep || 0;
    if (step === 0) return '클릭 없이 마우스로 보스를 <b>가로질러 스와이프</b>하세요';
    if (step === 1 && g.gold >= 35) return '<b>Tab</b> — 모은 골드로 기본 강화와 스킬 트라이포트를 여세요';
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
          this.showBanner(ev.tier.kr, `${ev.tier.from}라운드부터`, 1300);
          this.audio.tierIn();
          break;
        case 'wall':
          this.showBanner('벽 보스', `체력 ×${ev.mul.toFixed(1)}`, 900);
          this.audio.wallIn();
          break;
        case 'unlock': {
          const nm = ev.id === 'orbital' ? ORBITAL.kr : WEAPONS[ev.id] ? WEAPONS[ev.id].kr : ev.id;
          this.toast(`${nm} 해금`, 1400);
          this.audio.unlock();
          break;
        }
        case 'tabUnlock': {
          this.bigToast(`강화 · ${ev.kr} 탭이 열렸다`, 'Tab 을 눌러 확인한다', 2200);
          const b = this.dom.labTabs.querySelector(`button[data-tab="${ev.id}"]`);
          if (b) { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 2400); }
          this.audio.unlock();
          break;
        }
        case 'phase':
          this.showBanner('격노', ev.phase === 2 ? '장갑이 모두 부서졌다 · 약점이 몰려온다' : '표면이 갈라졌다 · 약점이 잦아진다', 1100);
          this.audio.phase();
          break;
        case 'milestone':
          this.bigToast(`이정표 · ${ev.kr}`, ev.need, 2800);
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
          this.toast(`유물 · ${ev.relic.kr}`, 1800);
          this.audio.relic();
          break;
        case 'chip':
          this.toast(`칩셋 · ${LINK_BY_ID[ev.id] ? LINK_BY_ID[ev.id].kr : ''}`, 1800);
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
  if (id === 'orbital') return ORBITAL.kr;
  if (id === 'core') return '심장';
  return WEAPONS[id] ? WEAPONS[id].kr : id;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
