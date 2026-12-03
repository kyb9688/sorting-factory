// MONOLITH BREAKER — RPG 2D 에셋 통합 UI (v7 · 이슈 #3 전면 보완)
// · P2-5: 2단 보스바+타이머 · P2-12: HUD DOM 참조 캐싱 & diff 갱신
// · ADD-1: 하단 문양 스킬 바(모양·스택·쿨타임 HUD 표시 · 버튼 클릭 없이 좌클릭 드래그 즉시 발동)
// · P1-3/P1-4/P1-7/P2-14: 시련 재도전 · 타이틀 복귀 · 승급 시련 결산 배너/직행 · 시련 라벨 분기
// · P1-6: 구매 후 툴팁 즉시 리셋 · P2-8: 첫 판 튜토리얼 펄스 안내 · P2-11: 순차 승급 시련 UI

import {
  BASE, CHAPTERS, RUNE_SKILLS, RUNE_SKILL_BY_ID, runeSkillUnlocked,
  TRIALS, TRIAL_BY_ID, trialCanChallenge, maxUnlockedRound,
  STARS, STAR_BY_ID, starCost, starUnlocked, starReqText,
  RELICS, RELIC_BY_ID, RELIC_LEVEL_COPIES, relicLevelFromCopies, relicNextThreshold,
  relicSlotExpandCost, relicSlots,
  PRESTIGE_BRANCHES, PRESTIGE_TRAITS, PRESTIGE_TRAIT_BY_ID, prestigeTraitCost, prestigeTraitUnlocked,
  TABS, tabState, tierForRound, runTimeMax, MILESTONES, fmt, ASSETS,
} from './config.js?v=20261203v9';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

const TAB_GUIDE = {
  stars: '<b>골드</b>로 선으로 이어진 검술 스킬 트리를 확장한다. 일반 도전이 끝나도 골드와 강화는 <b>유지</b>되며 언제든 즉시 구매 가능하다.',
  skills: '전투 중 스킬 버튼을 누를 필요 없이 <b>좌클릭으로 문양(☆ ⚡ ✕ ○)을 드래그</b>하면 스택을 소모해 즉시 발동한다.',
  relics: '<b>보유 중인 유물만</b> 표시되며 마우스를 올리면 상세 효과와 <b>레벨업 디메리트</b>가 뜬다. 중복 획득 시 Lv.1→5로 승급한다.',
  rebirth: '<b>이번 환생 사이클에서 10R 돌파</b> 시 자유롭게 환생해 <b>환생 포인트</b>를 얻는다. 환생 시 골드·기본 트리·사이클 기록이 초기화된다.',
  trials: '<b>10R → 20R → 30R → 40R</b> 순서대로 <b>1회성 승급 시련 보스</b>를 격파해야 다음 챕터 배경과 새 문양 스킬이 정식 해금된다.',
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
    this.bigToastT = 0;
    this.lastMode = '';
    this.skillCards = {};
    this._hudCache = {};

    this.dom = {
      hud: $('hud'), roundLabel: $('roundLabel'), tierTag: $('tierTag'), nextWall: $('nextWall'),
      bossHpFill: $('bossHpFill'), bossShieldFill: $('bossShieldFill'),
      bossHpText: $('bossHpText'), timeText: $('timeText'), timeBar: $('timeBar'),
      chapterFxBadge: $('chapterFxBadge'), bossGimmickBadge: $('bossGimmickBadge'),
      goldText: $('goldText'), coreText: $('coreText'), prestigeText: $('prestigeText'),
      stackCard: $('stackCard'), stackNum: $('stackNum'), slashCdText: $('slashCdText'),
      skillBar: $('skillBar'),
      title: $('title'), titleWallet: $('titleWallet'), titleRecord: $('titleRecord'),
      results: $('results'), resHeaderK: $('resHeaderK'), resTrialBadge: $('resTrialBadge'),
      resRoundLabel: $('resRoundLabel'), resRound: $('resRound'), resBestRound: $('resBestRound'),
      resDamage: $('resDamage'), resKills: $('resKills'), resGold: $('resGold'), resCores: $('resCores'),
      resOverkill: $('resOverkill'), resRunes: $('resRunes'), resCrits: $('resCrits'), resWeaks: $('resWeaks'),
      resTrialCta: $('resTrialCta'), resTrialCtaText: $('resTrialCtaText'), btnResTrialGo: $('btnResTrialGo'),
      btnRetryText: $('btnRetryText'),
      lab: $('lab'), labBody: $('labBody'), labGold: $('labGold'), labCores: $('labCores'), labPrestige: $('labPrestige'),
      labTabs: $('labTabs'), labHint: $('labHint'), labGuide: $('labGuide'),
      pause: $('pause'), codex: $('codex'), codexBody: $('codexBody'), codexSum: $('codexSum'),
      rebirthFx: $('rebirthFx'), rfxMain: $('rfxMain'), rfxSub: $('rfxSub'),
      banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'),
      toast: $('toast'), tip: $('tip'),
      bigToast: $('bigToast'), bigToastMain: $('bigToastMain'), bigToastSub: $('bigToastSub'),
      btnHover: $('btnHover'), btnSound: $('btnSound'), btnReduce: $('btnReduce'),
    };

    this.buildSkillBar();
    this.buildTabs();
    this.bind();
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
    $('btnHudLab').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.openLab('run'); });
    $('btnHudPause').addEventListener('click', () => { this.audio.resume(); this.audio.ui(); this.togglePause(); });

    this.dom.btnHover.addEventListener('click', () => {
      const next = this.game.save.hoverAttack === false;
      this.game.setHoverAttack(next);
      this.syncToggles();
      this.audio.ui();
      this.toast(next ? '조작 · 무클릭 마우스 스와이프' : '조작 · 클릭 드래그', 1300);
    });
    this.dom.btnSound.addEventListener('click', () => {
      const m = !this.game.save.muted;
      this.game.setMuted(m);
      this.audio.setMuted(m);
      this.syncToggles();
    });
    this.dom.btnReduce.addEventListener('click', () => {
      this.game.setReduced(!this.game.save.reduced);
      this.syncToggles();
      this.toast(this.game.save.reduced ? '화면 연출 · 약하게' : '화면 연출 · 보통', 1200);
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
      const bm = e.target.closest('.buy-mode-btn');
      if (bm && this.tab === 'stars') {
        this.game.setBuyMode(bm.dataset.mode);
        this.audio.ui();
        this.renderLab();
        return;
      }

      const tNode = e.target.closest('.tree-node');
      if (tNode && this.tab === 'stars') {
        const id = tNode.dataset.id;
        const mode = this.game.getBuyMode();
        if (this.game.buyStar(id, mode)) {
          this.audio.buy();
          this.renderLab();
          this.syncHud();
        } else {
          this.audio.error();
          this.bump(tNode);
          if (!this.game.starUnlocked(id)) this.toast(starReqText(STAR_BY_ID[id]) || '선행 노드 필요', 1500);
        }
        return;
      }

      const draw = e.target.closest('#btnDraw');
      if (draw && this.tab === 'relics') {
        const r = this.game.startRelicDraft();
        if (r.ok) { this.audio.relic(); this.renderLab(); }
        else { this.audio.error(); this.toast(r.reason === '모두 최대' ? '모든 유물이 최대 레벨입니다' : '코어가 부족합니다', 1500); }
        return;
      }
      const pick = e.target.closest('.draft-card');
      if (pick && this.tab === 'relics') {
        const r = this.game.pickRelicDraft(pick.dataset.id);
        if (r.ok) {
          this.audio.buy();
          this.renderLab();
          this.toast(r.leveledUp
            ? `유물 승급! ${r.relic.kr} Lv.${r.afterLv} (디메리트 주의)`
            : `신규 유물 획득 · ${r.relic.kr} Lv.${r.afterLv}`, 1900);
        } else this.audio.error();
        return;
      }
      const expand = e.target.closest('#btnSlotExpand');
      if (expand && this.tab === 'relics') {
        const r = this.game.expandRelicSlot();
        if (r.ok) { this.audio.buy(); this.renderLab(); this.toast(`유물 장착 슬롯 확장 (${r.slots}칸)`, 1500); }
        else { this.audio.error(); this.toast(r.reason === '최대 슬롯' ? '최대 슬롯입니다' : '코어가 부족합니다', 1400); }
        return;
      }
      const eqSlot = e.target.closest('.eq-slot.filled');
      if (eqSlot && this.tab === 'relics') {
        if (this.game.toggleRelic(eqSlot.dataset.id)) { this.audio.ui(); this.renderLab(); }
        return;
      }
      const relic = e.target.closest('.relic-art-card');
      if (relic && this.tab === 'relics') {
        if (this.game.toggleRelic(relic.dataset.id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(relic); this.toast('장착 슬롯이 가득 찼습니다', 1500); }
        return;
      }

      const pt = e.target.closest('.pt-node');
      if (pt && this.tab === 'rebirth') {
        if (this.game.buyPrestigeTrait(pt.dataset.id)) { this.audio.buy(); this.renderLab(); }
        else { this.audio.error(); this.bump(pt); }
        return;
      }
      const rb = e.target.closest('#btnRebirth');
      if (rb && this.tab === 'rebirth') {
        if (this.game.activeTrial) {
          this.audio.error();
          this.toast('승급 시련 도중에는 환생할 수 없습니다', 1600);
          return;
        }
        if (!this.game.canRebirth()) { this.audio.error(); return; }
        const res = this.game.rebirth();
        if (res) {
          this.labFrom = 'title'; // P0-5: 환생 후 강화창을 닫으면 항상 타이틀로 깔끔 복귀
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

    this.dom.labBody.addEventListener('mousemove', (e) => {
      const host = e.target.closest('[data-tip]');
      if (!host) { this.hideTip(); return; }
      const html = host.getAttribute('data-tip');
      const key = `${host.dataset.id || ''}:${html.length}`;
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

  playRebirthEffect(res) {
    if (!this.dom.rebirthFx) return;
    this.dom.rfxMain.textContent = `환생 각성 · ${res.rebirths}회`;
    this.dom.rfxSub.textContent = `환생 포인트 +${fmt(res.gained)} 획득 · 1R부터 재출격`;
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
      this.toast(r.reason === 'already_cleared' ? '이미 승급을 완료한 시련입니다' : '이전 시련 격파 및 해당 라운드 도달 필요', 1500);
    }
  }

  // P1-3: 시련 실패 결산에서 '다시 도전' 누르면 해당 시련을 재시작!
  retryFromResults() {
    const res = this.game.lastResult;
    if (res && res.trial && !res.trialCleared) {
      this.launchTrial(res.trial.id);
      return;
    }
    this.startRun();
  }

  // P1-4: 결산 화면에서 타이틀(도감·기록) 복귀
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
    this.showBanner(`${this.game.round}라운드`, `${ch.kr} · ${tier.kr}`, 850);
  }

  hideAll(clearBigToast = false) {
    for (const k of ['title', 'results', 'lab', 'pause', 'codex']) this.dom[k].classList.add('hidden');
    if (clearBigToast && this.dom.bigToast) {
      this.dom.bigToast.classList.add('hidden');
      this.bigToastT = 0;
    }
    this.dom.hud.classList.add('hidden');
    this.dom.hud.classList.remove('show');
    this.labOpen = false;
    this.hideTip();
  }

  // ───────────────────────────────────────────── 하단 드래그 문양 스킬 4종 HUD (ADD-1 · P2-6 · P2-12)
  buildSkillBar() {
    this.dom.skillBar.innerHTML = '';
    RUNE_SKILLS.forEach((sk) => {
      const btn = el('button', 'skill-slot');
      btn.dataset.skill = sk.id;
      btn.title = `${sk.kr} (${sk.shapeKr}) — ${sk.effectShort}`;
      btn.innerHTML = `
        <span class="sk-shape">${sk.glyph}</span>
        <img class="sk-img" src="${sk.icon}" alt="${sk.kr}" draggable="false" />
        <div class="sk-cd-mask"></div>
        <div class="sk-meta">
          <b>${sk.kr}</b>
          <span class="sk-cost">⚔ ${sk.cost}</span>
        </div>
        <div class="sk-lock-tag">🔒<span></span></div>`;
      // 버튼 클릭 없이도 좌클릭 드래그로 바로 발동 가능; 클릭 시에는 화면 가이드 스텐실만 토글
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.game.mode !== 'run') return;
        const r = this.game.armSkill(sk.id);
        if (r.ok) {
          this.audio.ui();
          if (r.armed) this.toast(`${sk.kr} 가이드 — 좌클릭으로 ${sk.shapeKr}`, 1200);
        } else {
          this.audio.error();
          this.bump(btn);
          const unlocked = runeSkillUnlocked(sk.id, this.game.save);
          this.toast(unlocked ? `참격 스택 ${this.game.skillStackCost(sk.id)}회 필요` : `${sk.needTrial.replace('trial', '')}R 승급 시련 해금`, 1300);
        }
        this.syncHud();
      });
      this.dom.skillBar.appendChild(btn);
      // P2-12: 자식 DOM 참조 캐싱 (매 프레임 querySelector 제거)
      this.skillCards[sk.id] = {
        btn,
        costEl: btn.querySelector('.sk-cost'),
        maskEl: btn.querySelector('.sk-cd-mask'),
        lockSpan: btn.querySelector('.sk-lock-tag span'),
        prevKey: '',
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
      const cd = g.skillCd[sk.id] || 0;
      const ready = unlocked && cd <= 0 && g.slashStacks >= cost;
      const armed = g.armedSkill === sk.id;
      const cdTxt = cd > 0 ? cd.toFixed(1) : '';
      const cdPct = cd > 0 ? Math.min(100, Math.round((cd / sk.cd) * 100)) : 0;
      const tutPulse = !!(sk.id === 'star' && g.save.tutorial && ready);
      const key = `${unlocked}|${cost}|${ready}|${armed}|${cdTxt}|${tutPulse}`;
      if (ref.prevKey === key) continue;
      ref.prevKey = key;

      ref.btn.classList.toggle('locked', !unlocked);
      ref.btn.classList.toggle('ready', ready);
      ref.btn.classList.toggle('armed', armed);
      ref.btn.classList.toggle('tut-pulse', tutPulse);
      ref.costEl.textContent = armed ? `${sk.glyph} 그리기` : ready ? `${sk.glyph} 가능` : `⚔ ${cost}`;
      ref.maskEl.style.height = `${cdPct}%`;
      ref.maskEl.textContent = cdTxt;
      ref.lockSpan.textContent = unlocked ? '' : `${sk.needTrial.replace('trial', '')}R 시련`;
    }
  }

  // ───────────────────────────────────────────── HUD 동기화 (P2-5 · P2-12 diff 캐싱 · P2-14 카피)
  setTxt(key, domEl, val) {
    if (this._hudCache[key] !== val) {
      this._hudCache[key] = val;
      domEl.textContent = val;
    }
  }

  syncHud() {
    const g = this.game;
    const t = g.target;
    const tier = t ? t.tier : tierForRound(g.round);
    const ch = g.currentChapter();

    // P2-14: "시련 10R" / "라운드 N" 깔끔 표기
    const rTxt = g.activeTrial ? `시련 ${g.activeTrial.round}R` : `라운드 ${g.round}`;
    this.setTxt('round', this.dom.roundLabel, rTxt);

    const wall = t && t.wall;
    const nameTxt = g.activeTrial ? g.activeTrial.kr.split('·')[1].trim() : (wall ? `${tier.kr} · 특수 보스` : tier.kr);
    this.setTxt('tier', this.dom.tierTag, nameTxt);
    this.dom.tierTag.style.color = wall ? '#ffd166' : '';

    const cap = maxUnlockedRound(g.save);
    const wallTxt = g.activeTrial ? '승급 시험' : wall ? '10R 특수' : g.round === cap ? '승급 직전' : ch.kr;
    this.setTxt('wall', this.dom.nextWall, wallTxt);
    this.dom.nextWall.classList.toggle('wall', !!wall || !!g.activeTrial);

    if (t) {
      const shTxt = t.shield > 0 ? ` (+막 ${fmt(t.shield)})` : '';
      this.setTxt('hp', this.dom.bossHpText, `${fmt(t.hp)} / ${fmt(t.maxHp)}${shTxt}`);
    }
    const hpW = `${(g.hpFrac * 100).toFixed(1)}%`;
    if (this._hudCache.hpW !== hpW) { this._hudCache.hpW = hpW; this.dom.bossHpFill.style.width = hpW; }
    const shW = `${(g.shieldFrac * 100).toFixed(1)}%`;
    if (this._hudCache.shW !== shW) { this._hudCache.shW = shW; this.dom.bossShieldFill.style.width = shW; }
    this.dom.bossHpFill.classList.toggle('rage', !!(t && t.wall && t.phase > 0));

    const frozen = g.freezeT > 0;
    const tTxt = frozen ? `❄ ${g.timeLeft.toFixed(1)}초` : `${g.timeLeft.toFixed(1)}초`;
    this.setTxt('time', this.dom.timeText, tTxt);
    const tW = `${(g.timeFrac * 100).toFixed(1)}%`;
    if (this._hudCache.tW !== tW) { this._hudCache.tW = tW; this.dom.timeBar.style.width = tW; }
    const low = !frozen && g.timeLeft <= 2.6;
    this.dom.timeText.classList.toggle('low', low);
    this.dom.timeText.classList.toggle('frozen', frozen);
    this.dom.timeBar.classList.toggle('low', low);
    this.dom.timeBar.classList.toggle('frozen', frozen);

    const fxTxt = g.activeTrial ? `⚔ ${g.activeTrial.gimmickDesc}` : ch.fxBadge;
    this.setTxt('fx', this.dom.chapterFxBadge, fxTxt);
    this.dom.chapterFxBadge.classList.toggle('active-fx', ch.index > 0 || !!g.activeTrial);

    if (t && t.special && !g.activeTrial) {
      this.setTxt('gim', this.dom.bossGimmickBadge, `⚠ ${t.special.name} · ${t.special.desc}`);
      this.dom.bossGimmickBadge.classList.remove('hidden');
    } else {
      this.dom.bossGimmickBadge.classList.add('hidden');
    }

    this.setTxt('gold', this.dom.goldText, fmt(g.gold));
    this.setTxt('core', this.dom.coreText, fmt(g.save.cores));
    this.setTxt('pres', this.dom.prestigeText, fmt(g.save.prestige));
    this.setTxt('stk', this.dom.stackNum, String(g.slashStacks));
    this.dom.stackCard.classList.toggle('ready', g.slashStacks >= g.skillStackCost('star'));
    this.setTxt('cd', this.dom.slashCdText, `쿨 ${g.effectiveSlashCd().toFixed(2)}초`);

    this.syncSkillBar();
  }

  // ───────────────────────────────────────────── 결산 RPG 패널 (P1-3 · P1-4 · P1-7 · P2-14)
  showResults(r) {
    const res = r || this.game.lastResult;
    if (!res) return;
    // P1-7: bigToast를 강제로 지우지 않고 유지
    this.hideAll(false);
    this.dom.results.classList.remove('hidden');

    const isTrial = !!res.trial;
    this.dom.resHeaderK.textContent = isTrial ? (res.trialCleared ? '승급 시련 돌파!' : '승급 시련 실패') : '작전 결산';
    this.dom.resRoundLabel.textContent = isTrial ? '도전 시련' : '도달 라운드';
    this.dom.resRound.textContent = isTrial ? `시련 ${res.trial.round}R` : `${res.round}R`;

    if (isTrial) {
      this.dom.resTrialBadge.classList.remove('hidden');
      this.dom.resTrialBadge.classList.toggle('ok', !!res.trialCleared);
      this.dom.resTrialBadge.textContent = res.trialCleared
        ? `${res.trial.kr} 격파! 다음 챕터 배경 & 문양 스킬 정식 해금`
        : `${res.trial.kr} 격파 실패 — 강화 후 시련에 재도전하세요`;
      this.dom.btnRetryText.textContent = res.trialCleared ? '일반 출격' : '시련 재도전';
    } else {
      this.dom.resTrialBadge.classList.add('hidden');
      this.dom.btnRetryText.textContent = '다시 도전';
    }

    // P1-7: 승급 시련이 새로 열렸으면 결산 화면에 영구 배너 + 직행 버튼 표시!
    if (res.trialReadyId && TRIAL_BY_ID[res.trialReadyId]) {
      const tr = TRIAL_BY_ID[res.trialReadyId];
      this.dom.resTrialCta.classList.remove('hidden');
      this.dom.resTrialCtaText.textContent = `${tr.kr} 개방! 격파 시 다음 챕터·새 문양 해금`;
      this.dom.btnResTrialGo.dataset.trial = tr.id;
    } else {
      this.dom.resTrialCta.classList.add('hidden');
    }

    this.dom.resBestRound.textContent = `${res.bestRound}R`;
    this.dom.resDamage.textContent = fmt(res.damage);
    this.dom.resKills.textContent = `처치 ${res.kills}회`;
    this.dom.resGold.textContent = `+${fmt(res.gold)}`;
    this.dom.resCores.textContent = `+${fmt(res.cores)}`;
    this.dom.resOverkill.textContent = `${res.maxOverkill || 0}연쇄`;
    this.dom.resRunes.textContent = `${res.runeCasts || 0}회`;
    this.dom.resCrits.textContent = `${res.crits || 0}회`;
    this.dom.resWeaks.textContent = `${res.weakHits || 0}회`;
  }

  // ───────────────────────────────────────────── 강화소 5탭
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
    this.hideTip();
    this.renderLab();
  }

  closeLab() {
    this.labOpen = false;
    this.dom.lab.classList.add('hidden');
    this.hideTip();
    if ((this.game.mode === 'run' || this.game.mode === 'break') && this.labFrom === 'run') {
      this.game.paused = false;
      this.dom.hud.classList.remove('hidden');
      this.dom.hud.classList.add('show');
      this.syncHud();
    } else if (this.game.mode === 'results' && this.game.lastResult) {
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
    this.hideTip(); // P1-6: 구매/리렌더 시 낡은 툴팁 즉시 제거
    const g = this.game;
    this.dom.labGold.textContent = fmt(g.gold);
    this.dom.labCores.textContent = fmt(g.save.cores);
    this.dom.labPrestige.textContent = fmt(g.save.prestige);

    for (const b of this.dom.labTabs.querySelectorAll('button')) {
      const st = this.tabInfo(b.dataset.tab);
      b.classList.toggle('locked', !st.open);
      b.classList.toggle('on', b.dataset.tab === this.tab && st.open);
      b.dataset.need = st.need;
      const em = b.querySelector('em');
      if (em) em.textContent = st.open ? (TABS.find((t) => t.id === b.dataset.tab) || {}).sub : '잠김';
    }

    const cur = this.tabInfo(this.tab);
    this.dom.labGuide.innerHTML = TAB_GUIDE[this.tab] || '';
    if (!cur.open) {
      this.dom.labHint.textContent = '해금 조건을 달성하면 열린다';
      this.dom.labBody.innerHTML = `
        <div class="locked-note">
          <div class="ln-icon">🔒</div>
          <div class="ln-title">${(TABS.find((t) => t.id === this.tab) || {}).kr} — 잠겨 있음</div>
          <div class="ln-need">${cur.need}</div>
        </div>`;
      return;
    }

    if (this.tab === 'stars') this.renderSkillTree();
    else if (this.tab === 'skills') this.renderRuneSkillsTab();
    else if (this.tab === 'relics') this.renderRelics();
    else if (this.tab === 'rebirth') this.renderRebirth();
    else this.renderTrials();
  }

  // ── 1) 해체 기술 회로 (3중 재화 분리 · O(1) x1/x10/MAX 다중구매 · 단일 진실 공급원 툴팁)
  renderSkillTree() {
    const g = this.game;
    const mode = g.getBuyMode();
    let buyable = 0;

    const lines = STARS.filter((n) => n.req && STAR_BY_ID[n.req.id]).map((n) => {
      const p = STAR_BY_ID[n.req.id];
      const unlocked = starUnlocked(n, g.stars);
      const bought = g.starLevel(n.id) > 0;
      const cls = bought ? 'tline bought' : unlocked ? 'tline open' : 'tline lock';
      return `<line class="${cls}" x1="${p.x}" y1="${p.y}" x2="${n.x}" y2="${n.y}" />`;
    }).join('');

    const nodes = STARS.map((n) => {
      const lv = g.starLevel(n.id);
      const prev = g.starBuyPreview(n.id, mode);
      const isCore = prev.currency === 'cores';
      const currLbl = isCore ? '코어' : '자금';
      if (prev.canBuy) buyable++;
      const cls = prev.isMax ? 'max' : !prev.unlocked ? 'locked' : prev.canBuy ? 'can-buy' : 'poor';
      const reqTxt = starReqText(n);
      const showQty = prev.count > 1 ? ` (+${prev.count})` : '';

      const tip = !prev.unlocked
        ? `<div class="t-name">잠김 · ${n.kr}</div>
           <div class="t-role">[${n.bucket} · ${currLbl}] ${n.role}</div>
           <div class="t-cost no">해금 조건 · ${reqTxt}</div>
           <div class="t-next">Lv.1 효과 · ${n.effect(1)}</div>`
        : `<div class="t-name">${n.kr} <span style="font-size:12.5px;color:var(--faint)">Lv.${lv}/${n.max}</span></div>
           <div class="t-role">[버킷: ${n.bucket} · ${currLbl}] ${n.role}</div>
           <div class="t-now">현재 · ${lv > 0 ? prev.curEffect : '미강화'}</div>
           ${prev.isMax
             ? '<div class="t-max">최대 레벨 달성 (MAX)</div>'
             : `<div class="t-next">다음 (+${prev.previewCount || prev.count || 1}Lv) · ${prev.curEffect} → ${prev.nextEffect}</div>
                <div class="t-cost ${prev.canBuy ? '' : 'no'}">비용 · ${fmt(prev.cost)} ${currLbl}${prev.canBuy ? ` (클릭 즉시 +${prev.count}Lv)` : ` · ${currLbl} 부족`}</div>`}`;

      return `<button class="tree-node ${cls} ${isCore ? 'core-node' : ''}" data-id="${n.id}" style="left:${n.x}%;top:${n.y}%" data-tip="${escapeAttr(tip)}">
        ${prev.canBuy ? '<span class="tn-dot"></span>' : ''}
        ${isCore ? '<span class="tn-curr">코어</span>' : ''}
        <span class="tn-glyph">${prev.unlocked ? n.glyph : '🔒'}</span>
        <b class="tn-name">${n.kr}</b>
        <span class="tn-lv">${lv}/${n.max}</span>
        <span class="tn-cost">${prev.isMax ? 'MAX' : !prev.unlocked ? '잠김' : `${fmt(prev.cost)}${showQty}`}</span>
      </button>`;
    }).join('');

    const dps = g.effectiveDps();
    this.dom.labHint.textContent = `유효 DPS ${fmt(dps.dps)} · 쿨 ${dps.tCd.toFixed(2)}초 · 회당 ${dps.nHit}타 · 시간 ${runTimeMax(g.stats).toFixed(1)}초 · 구매 가능 ${buyable}개`;
    this.dom.labBody.innerHTML = `
      <div class="tree-wrap">
        <div class="tree-toolbar">
          <span class="tt-legend"><b>가공 자금</b> 기본 수치 · <em class="c-core">에너지 코어</em> 규칙 변경 · 자동화</span>
          <div class="buy-mode-group" role="group" aria-label="다중 구매 수량">
            <span class="bm-lbl">구매 배수</span>
            <button class="buy-mode-btn ${mode === 'x1' ? 'on' : ''}" data-mode="x1">x1</button>
            <button class="buy-mode-btn ${mode === 'x10' ? 'on' : ''}" data-mode="x10">x10</button>
            <button class="buy-mode-btn ${mode === 'max' ? 'on' : ''}" data-mode="max">MAX</button>
          </div>
        </div>
        <div class="tree-stage">
          <div class="tree-bands">
            <div class="tb-col" style="left:4%;width:21%"><span>속도 · 점근쿨 · 다중절단</span></div>
            <div class="tb-col" style="left:27%;width:21%"><span>일섬 · 오버킬 · 자동절단</span></div>
            <div class="tb-col" style="left:52%;width:21%"><span>약점 · 치명 · 문양 공명</span></div>
            <div class="tb-col" style="left:75%;width:21%"><span>제한시간 · 자금 · 시간환원</span></div>
          </div>
          <svg class="tree-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>
          ${nodes}
        </div>
      </div>`;
  }

  renderRuneSkillsTab() {
    const g = this.game;
    const cards = RUNE_SKILLS.map((sk) => {
      const unlocked = runeSkillUnlocked(sk.id, g.save);
      const cost = g.skillStackCost(sk.id);
      return `<div class="rune-info-card ${unlocked ? 'open' : 'locked'}">
        <div class="ri-img-wrap">
          <img src="${sk.icon}" alt="${sk.kr}" />
          <span class="ri-key">${sk.glyph}</span>
        </div>
        <div class="ri-body">
          <div class="ri-top">
            <h3>${sk.kr}</h3>
            <span class="ri-tag ${unlocked ? 'ok' : 'lock'}">${unlocked ? '해금됨' : `${sk.needTrial.replace('trial', '')}R 승급 시련 해금`}</span>
          </div>
          <div class="ri-meta">
            <span>발동: <b>좌클릭 ${sk.shapeKr}</b></span>
            <span>소모: <b>참격 ${cost}회</b></span>
            <span>쿨타임: <b>${sk.cd}초</b></span>
          </div>
          <p class="ri-eff">${sk.effectShort}</p>
          <p class="ri-desc">${sk.desc}</p>
        </div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = '전투 중 버튼 클릭 없이 마우스 좌클릭으로 문양(☆ ⚡ ✕ ○)을 드래그하면 즉시 발동한다';
    this.dom.labBody.innerHTML = `<div class="rune-info-grid">${cards}</div>`;
  }

  renderRelics() {
    const g = this.game;
    const slots = relicSlots(g.save);
    const ownedIds = g.ownedRelicIds();
    const cost = g.relicNextCost();
    const slotCost = relicSlotExpandCost(g.save);
    const canExpand = Number.isFinite(slotCost) && g.save.cores >= slotCost;
    const draft = Array.isArray(g.save.relicDraft) && g.save.relicDraft.length ? g.save.relicDraft : null;
    const maxCopies = RELIC_LEVEL_COPIES[RELIC_LEVEL_COPIES.length - 1];
    const allMax = RELICS.every((r) => g.relicCopies(r.id) >= maxCopies);
    const drawable = !draft && !allMax && g.save.cores >= cost;

    const eqSlots = Array.from({ length: slots }, (_, idx) => {
      const rid = g.save.equipped[idx];
      const r = rid ? RELIC_BY_ID[rid] : null;
      if (r) {
        const lv = g.relicLevel(rid);
        const tip = this.relicTipHtml(r, g.relicCopies(rid), true);
        return `<button class="eq-slot filled" data-id="${r.id}" data-tip="${escapeAttr(tip)}">
          <img class="eq-thumb" src="${r.icon}" alt="" />
          <span class="eq-name">${r.kr} <b>Lv.${lv}</b></span>
          <span class="eq-x">해제</span>
        </button>`;
      }
      return `<div class="eq-slot empty"><span>빈 슬롯 ${idx + 1}</span></div>`;
    }).join('');

    let draftHtml = '';
    if (draft) {
      const choices = draft.map((id) => RELIC_BY_ID[id]).filter(Boolean).map((r) => {
        const curC = g.relicCopies(r.id);
        const curLv = relicLevelFromCopies(curC);
        const nextLv = relicLevelFromCopies(curC + 1);
        const isLevelUp = curLv >= 1 && nextLv > curLv;
        const tag = curC === 0 ? '신규 아티팩트' : isLevelUp ? `승급! Lv.${curLv} → Lv.${nextLv}` : `중복 +1 (Lv.${curLv} · ${curC + 1}장)`;
        const showLv = Math.max(1, nextLv);
        return `<button class="draft-card" data-id="${r.id}">
          <span class="dc-k ${isLevelUp ? 'up' : ''}">${tag}</span>
          <img class="dc-art" src="${r.icon}" alt="${r.kr}" />
          <b class="dc-name">${r.kr}</b>
          <span class="dc-desc">${r.effect(showLv)}</span>
          <span class="dc-demerit">${showLv >= 2 ? '⚠ ' + r.demerit(showLv) : 'Lv.1 디메리트 없음'}</span>
          <span class="dc-btn">이 유물 선택</span>
        </button>`;
      }).join('');
      draftHtml = `<div class="draft-panel">
        <div class="draft-head">아티팩트 3택 — 원하는 유물 1장을 선택하세요 (중복 획득 시 승급)</div>
        <div class="draft-row">${choices}</div>
      </div>`;
    }

    const ownedCards = ownedIds.length
      ? ownedIds.map((id) => {
        const r = RELIC_BY_ID[id];
        const copies = g.relicCopies(id);
        const lv = relicLevelFromCopies(copies);
        const nextNeed = relicNextThreshold(copies);
        const on = g.save.equipped.includes(id);
        const tip = this.relicTipHtml(r, copies, on);
        return `<button class="relic-art-card ${on ? 'equipped' : ''}" data-id="${id}" data-tip="${escapeAttr(tip)}">
          ${on ? '<span class="ra-eq">장착</span>' : ''}
          <span class="ra-lv">Lv.${lv}</span>
          <img class="ra-img" src="${r.icon}" alt="${r.kr}" draggable="false" />
          <div class="ra-foot">
            <b>${r.kr}</b>
            <span>${nextNeed ? `${copies} / ${nextNeed}장` : 'MAX'}</span>
          </div>
        </button>`;
      }).join('')
      : '<div class="owned-empty">보유 중인 유물이 없습니다. 위 <b>유물 3택 뽑기</b>로 첫 아티팩트를 획득하세요.</div>';

    this.dom.labHint.textContent = `보유 ${ownedIds.length}종 · 장착 ${g.save.equipped.length}/${slots}칸 · 다음 뽑기 ${fmt(cost)} 코어 (호버 시 상세/디메리트 표시)`;
    this.dom.labBody.innerHTML = `
      <div class="relics-wrap">
        <div class="eq-bar-wrap">
          <div class="eq-bar-head">
            <span>장착 중인 아티팩트 <b>${g.save.equipped.length} / ${slots}</b></span>
            <button id="btnSlotExpand" class="slot-expand-btn" ${canExpand ? '' : 'disabled'}>
              ${Number.isFinite(slotCost) ? `+ 슬롯 확장 · ${fmt(slotCost)} 코어` : '슬롯 최대 확장'}
            </button>
          </div>
          <div class="eq-slots">${eqSlots}</div>
        </div>
        ${draftHtml}
        <div class="relic-draw">
          <button id="btnDraw" ${drawable ? '' : 'disabled'}>
            <img src="${ASSETS.currency.core}" alt="" />
            ${draft ? '위 3장 중 1장을 선택하세요' : allMax ? '모든 아티팩트 MAX 달성' : `유물 3택 뽑기 · ${fmt(cost)} 코어`}
          </button>
          <span>뽑기 횟수 ${g.save.relicDraws || 0}회 (점진 상승${g.stats.relicDiscount > 0 ? ` · 탐욕 -${Math.round(g.stats.relicDiscount * 100)}% 할인` : ''})</span>
        </div>
        <div class="owned-relic-grid">${ownedCards}</div>
      </div>`;
  }

  relicTipHtml(r, copies, equipped) {
    const lv = Math.max(1, relicLevelFromCopies(copies));
    const nextNeed = relicNextThreshold(copies);
    return `
      <div class="t-name">${r.kr} <span style="color:var(--gold)">Lv.${lv}</span></div>
      <div class="t-role">${equipped ? '장착 중 — 클릭해 해제' : '보유 중 — 클릭해 장착'} · 누적 ${copies}장${nextNeed ? ` (다음 승급 ${nextNeed}장)` : ' (최대)'}</div>
      <div class="t-now">✦ 특수 효과 · ${r.effect(lv)}</div>
      <div class="t-cost no">⚠ 디메리트 · ${r.demerit(lv)}</div>`;
  }

  // ── 4) 환생 탭 (P0-4: 이번 사이클 최고 도달 기준 표시 · P0-5: 시련 중 비활성)
  renderRebirth() {
    const g = this.game;
    const canRb = g.canRebirth();
    const gain = g.rebirthPrestigeBonus();
    const cyclePeak = g.cyclePeak();

    const branchesHtml = PRESTIGE_BRANCHES.map((br) => {
      const list = PRESTIGE_TRAITS.filter((t) => t.branch === br.id);
      const nodes = list.map((tr) => {
        const lv = g.prestigeTraitLevel(tr.id);
        const maxed = lv >= tr.max;
        const unlocked = prestigeTraitUnlocked(tr, g.save.prestigeTraits);
        const cost = prestigeTraitCost(tr, lv);
        const canBuy = unlocked && !maxed && (g.save.prestige || 0) >= cost;
        const cls = maxed ? 'max' : !unlocked ? 'locked' : canBuy ? 'can-buy' : 'poor';
        const reqName = tr.req ? `${PRESTIGE_TRAIT_BY_ID[tr.req.id].kr} Lv.${tr.req.lv} 필요` : '기본 해금';
        const tip = !unlocked
          ? `<div class="t-name">🔒 ${tr.kr}</div><div class="t-cost no">해금 조건 · ${reqName}</div><div class="t-next">${tr.desc(1)}</div>`
          : `<div class="t-name">${tr.kr} Lv.${lv}/${tr.max}</div>
             <div class="t-now">현재 · ${lv > 0 ? tr.desc(lv) : '미습득'}</div>
             ${maxed ? '<div class="t-max">최대 레벨</div>' : `<div class="t-next">다음 · ${tr.desc(lv + 1)}</div>
               <div class="t-cost ${canBuy ? '' : 'no'}">비용 · ${fmt(cost)} 환생 포인트</div>`}`;
        return `<button class="pt-node ${cls}" data-id="${tr.id}" data-tip="${escapeAttr(tip)}">
          <div class="pt-top"><b>${unlocked ? tr.kr : '🔒 ' + tr.kr}</b><span>${lv}/${tr.max}</span></div>
          <p>${unlocked ? tr.desc(Math.max(1, lv)) : reqName}</p>
          <div class="pt-cost">${maxed ? 'MAX' : !unlocked ? '잠김' : `${fmt(cost)} P`}</div>
        </button>`;
      }).join('<div class="pt-arrow">↓</div>');

      return `<div class="pt-branch" style="--br:${br.color}">
        <div class="pt-bhead"><span>${br.glyph}</span><div><h4>[${br.kr}]</h4><em>${br.sub}</em></div></div>
        <div class="pt-col">${nodes}</div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = `환생 ${g.save.rebirths || 0}회 · 보유 환생 포인트 ${fmt(g.save.prestige)} P · 이번 사이클 최고 ${cyclePeak}R`;
    this.dom.labBody.innerHTML = `
      <div class="rebirth-wrap">
        <div class="rb-banner">
          <div class="rb-info">
            <div class="rb-title">이번 사이클 최고 도달 <b>${cyclePeak}R</b> → 환생 시 <b class="p-val">+${fmt(gain)} P</b></div>
            <div class="rb-sub">환생 시 골드·기본 스킬 트리·사이클 최고 기록이 초기화되며, <b>환생 포인트·패시브 특성·유물·코어·승급 시련</b>은 영구 보존됩니다.</div>
          </div>
          <button id="btnRebirth" class="rb-btn" ${canRb ? '' : 'disabled'}>
            <img src="${ASSETS.currency.prestige}" alt="" />
            ${g.activeTrial ? '시련 중 환생 불가' : canRb ? `환생하기 (+${fmt(gain)} P)` : `이번 사이클 ${BASE.rebirthUnlock}R 돌파 필요`}
          </button>
        </div>
        <div class="pt-grid">${branchesHtml}</div>
      </div>`;
  }

  // ── 5) 시련 탭 (P2-11: 순차 승급 조건 일치)
  renderTrials() {
    const g = this.game;
    const cleared = g.save.trialsCleared || [];

    const cards = TRIALS.map((tr) => {
      const done = cleared.includes(tr.id);
      const ready = !done && trialCanChallenge(tr, g.save, g.round);
      const prevMissing = tr.prevTrial && !cleared.includes(tr.prevTrial);
      const sk = tr.unlockSkill ? RUNE_SKILL_BY_ID[tr.unlockSkill] : null;
      const ch = CHAPTERS.find((c) => c.id === tr.chapterId);
      const cls = done ? 'done' : ready ? 'ready' : 'locked';
      const needTxt = prevMissing
        ? `${TRIAL_BY_ID[tr.prevTrial].round}R 승급 먼저 필요`
        : `${tr.round}R 도달 필요`;
      return `<div class="trial-card ${cls}">
        <div class="tr-bg" style="background-image:url('${tr.bg}')"></div>
        <div class="tr-content">
          <div class="tr-head">
            <span class="tr-r">${tr.round}R 승급 시험</span>
            <span class="tr-state ${cls}">${done ? '승급 완료 ✓' : ready ? '도전 가능' : needTxt}</span>
          </div>
          <h3>${tr.kr}</h3>
          <p class="tr-sub">${tr.sub}</p>
          <div class="tr-gimmick">⚠ ${tr.gimmickDesc}</div>
          <div class="tr-rewards">
            <span>해금: <b>${ch ? ch.kr : ''}</b>${sk ? ` + <b>${sk.kr}</b>` : ' (최종 심연)'}</span>
            <span>보상: 코어 +${tr.rewardCores} · 환생 +${tr.rewardPrestige}P</span>
          </div>
          <button class="trial-go-btn" data-trial="${tr.id}" ${ready ? '' : 'disabled'}>
            ${done ? '승급 완료' : ready ? '승급 시련 도전' : needTxt}
          </button>
        </div>
      </div>`;
    }).join('');

    this.dom.labHint.textContent = `승급 완료 ${cleared.length} / ${TRIALS.length} · 현재 개방 상한 ${maxUnlockedRound(g.save) > 99 ? '무제한' : maxUnlockedRound(g.save) + 'R'}`;
    this.dom.labBody.innerHTML = `<div class="trials-grid">${cards}</div>`;
  }

  renderTitleMeta() {
    const g = this.game;
    this.dom.titleWallet.textContent = `골드 ${fmt(g.gold)} · 코어 ${fmt(g.save.cores)}`;
    this.dom.titleRecord.textContent = `최고 기록 · ${g.save.best.round || 0}라운드 · 환생 ${g.save.rebirths || 0}회 · 승급 ${g.save.trialsCleared.length}/4`;
  }

  openCodex() {
    this.dom.title.classList.add('hidden');
    this.dom.codex.classList.remove('hidden');
    const s = this.game.save;
    this.dom.codexSum.innerHTML = `
      <div><span>최고 라운드</span><b>${s.best.round || 0}R</b></div>
      <div><span>총 처치</span><b>${fmt(s.totalKills || 0)}</b></div>
      <div><span>최대 오버킬</span><b>${s.best.overkill || 0}연쇄</b></div>
      <div><span>환생 횟수</span><b>${s.rebirths || 0}회</b></div>
      <div><span>누적 피해</span><b>${fmt(s.totalDamage || 0)}</b></div>`;

    const chCards = CHAPTERS.map((ch) => {
      const open = !ch.needTrial || (s.trialsCleared || []).includes(ch.needTrial);
      return `<div class="codex-ch-card ${open ? '' : 'locked'}">
        <div class="cc-thumb" style="background-image:url('${ch.bg}')"></div>
        <b>${ch.kr} (${ch.from}~${ch.to > 99 ? '∞' : ch.to}R)</b>
        <span>${ch.fxTitle}: ${ch.fxDesc}</span>
      </div>`;
    }).join('');

    const mileCards = MILESTONES.map((m) => {
      const got = !!(s.milestones && s.milestones[m.id]);
      return `<div class="mile-cell ${got ? 'got' : ''}"><span>${got ? '★' : '☆'}</span><b>${m.kr}</b><em>${m.need}</em></div>`;
    }).join('');

    this.dom.codexBody.innerHTML = `
      <section class="codex-sec"><h3>5챕터 배경 · 특수효과</h3><div class="codex-ch-grid">${chCards}</div></section>
      <section class="codex-sec"><h3>이정표 <span>${Object.keys(s.milestones || {}).length} / ${MILESTONES.length}</span></h3><div class="mile-cells">${mileCards}</div></section>`;
  }

  closeCodex() {
    this.dom.codex.classList.add('hidden');
    this.dom.title.classList.remove('hidden');
  }
  isCodexOpen() { return !this.dom.codex.classList.contains('hidden'); }

  openPause() {
    this.game.paused = true;
    this.syncToggles();
    this.dom.pause.classList.remove('hidden');
  }
  togglePause() {
    if (this.game.paused) this.closePause();
    else this.openPause();
  }
  closePause() {
    this.game.paused = false;
    this.dom.pause.classList.add('hidden');
  }

  syncToggles() {
    const s = this.game.save;
    this.dom.btnHover.textContent = s.hoverAttack !== false ? '조작 · 무클릭 스와이프' : '조작 · 클릭 드래그';
    this.dom.btnHover.classList.toggle('on', s.hoverAttack !== false);
    this.dom.btnSound.textContent = s.muted ? '소리 · 꺼짐' : '소리 · 켜짐';
    this.dom.btnSound.classList.toggle('on', !s.muted);
    this.dom.btnReduce.textContent = s.reduced ? '화면 연출 · 약하게' : '화면 연출 · 보통';
    this.dom.btnReduce.classList.toggle('on', !!s.reduced);
  }

  showBanner(main, sub = '', ms = 1100) {
    this.dom.bannerMain.textContent = main;
    this.dom.bannerSub.textContent = sub;
    this.dom.banner.classList.remove('hidden');
    this.bannerT = ms / 1000;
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

  onEvents(events) {
    for (const ev of events) {
      if (ev.type === 'roundStart') {
        const tier = tierForRound(ev.round);
        if (ev.wall) this.showBanner(`${ev.round}R 특수 보스`, tier.kr, 1200);
        else if (ev.round % 10 === 1 && ev.round > 1) this.showBanner(ev.chapter.kr, ev.chapter.fxDesc, 1500);
      } else if (ev.type === 'tutorialRune') {
        this.toast('참격 스택 충전! 좌클릭으로 화면에 별(☆)을 그려보세요', 2600);
      } else if (ev.type === 'bossSkill') {
        this.toast(`⚠ 보스 스킬 · ${ev.name}`, 1400);
      } else if (ev.type === 'trialReady') {
        this.bigToast(`${ev.round}R 승급 시련 개방!`, '결산 화면 또는 강화 → [시련] 탭에서 바로 도전하세요', 2800);
      } else if (ev.type === 'trialClear') {
        this.bigToast(`${ev.trial.kr} 격파!`, `코어 +${ev.trial.rewardCores} · 환생 +${ev.trial.rewardPrestige}P`, 2600);
      } else if (ev.type === 'tabUnlock') {
        this.toast(`새 탭 개방 · [${ev.kr}]`, 1800);
      } else if (ev.type === 'milestone') {
        this.bigToast(`이정표 달성 · ${ev.milestone.kr}`, ev.milestone.need, 2300);
      } else if (ev.type === 'results') {
        this.showResults(ev.result);
      }
    }
  }

  tick(dt) {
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
    if (this.game.mode === 'run' || this.game.mode === 'break') {
      this.syncHud();
    }
    if (this.lastMode !== this.game.mode) {
      this.lastMode = this.game.mode;
      if (this.game.mode === 'results' && !this.labOpen) this.showResults();
    }
  }
}

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
