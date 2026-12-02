// MONOLITH CRUSHER — DOM UI (HUD · 단련 · 정산 · 연구소)

import { LAB, WEAPONS, ORBITAL, tierForRound, formatNum, formatTime } from './config.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.labOpen = false;
    this.labReturn = 'title';
    this.bannerT = 0;
    this.toastT = 0;
    this.lastMode = '';
    this.weaponCards = {};
    this.dom = {
      hud: $('hud'), roundNum: $('roundNum'), tierTag: $('tierTag'),
      timeText: $('timeText'), timeBar: $('timeBar'), timerCap: document.querySelector('.capsule.timer'),
      scoreText: $('scoreText'), manaText: $('manaText'), manaNeed: $('manaNeed'),
      weaponBar: $('weaponBar'),
      title: $('title'), titleRecord: $('titleRecord'), titleStardust: $('titleStardust'),
      forge: $('forge'), forgeCards: $('forgeCards'), forgeMana: $('forgeMana'), forgeCost: $('forgeCost'),
      results: $('results'), resRound: $('resRound'), resScore: $('resScore'), resDamage: $('resDamage'),
      resCrits: $('resCrits'), resBank: $('resBank'), resStardust: $('resStardust'), resTotal: $('resTotal'),
      resBest: $('resBest'), labStardustRes: $('labStardustRes'),
      lab: $('lab'), labGrid: $('labGrid'), labStardust: $('labStardust'), labProgress: $('labProgress'),
      pause: $('pause'), banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'),
      toast: $('toast'),
    };
    this.buildWeaponBar();
    this.bind();
  }

  bind() {
    $('btnStart').addEventListener('click', () => { this.audio.ui(); this.startRun(); });
    $('btnRetry').addEventListener('click', () => { this.audio.ui(); this.startRun(); });
    $('btnLabTitle').addEventListener('click', () => { this.audio.ui(); this.openLab('title'); });
    $('btnLab').addEventListener('click', () => { this.audio.ui(); this.openLab('results'); });
    $('btnLabClose').addEventListener('click', () => { this.audio.ui(); this.closeLab(); });
    $('btnSkip').addEventListener('click', () => { this.audio.ui(); this.game.skipForge(); });
    $('btnResume').addEventListener('click', () => { this.audio.ui(); this.closePause(); });
    $('btnQuit').addEventListener('click', () => {
      this.audio.ui();
      this.closePause();
      this.game.abandon();
    });
    this.dom.forgeCards.addEventListener('click', (e) => {
      const card = e.target.closest('.card');
      if (!card) return;
      const i = Number(card.dataset.i);
      if (!this.game.canAffordCard()) { this.audio.error(); this.bump(card); return; }
      if (this.game.pickCard(i)) this.audio.card();
    });
    this.dom.labGrid.addEventListener('click', (e) => {
      const node = e.target.closest('.node');
      if (!node) return;
      const id = node.dataset.id;
      if (this.game.buyLab(id)) {
        this.audio.buy();
        this.renderLab();
        this.renderTitleMeta();
      } else {
        this.audio.error();
        node.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 180 });
      }
    });
  }

  bump(el) {
    el.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 200 });
  }

  startRun() {
    this.game.startRun();
    this.hideAll();
    this.dom.hud.classList.remove('hidden');
    this.syncWeaponBar(true);
    this.showBanner(`ROUND ${this.game.round}`, tierForRound(this.game.round).tag);
  }

  hideAll() {
    this.dom.title.classList.add('hidden');
    this.dom.forge.classList.add('hidden');
    this.dom.results.classList.add('hidden');
    this.dom.lab.classList.add('hidden');
    this.dom.pause.classList.add('hidden');
    this.dom.hud.classList.add('hidden');
    this.labOpen = false;
  }

  // ───────────────────────────────────────────── HUD
  buildWeaponBar() {
    const defs = [
      { id: 'blade', key: '1' },
      { id: 'hammer', key: '2' },
      { id: 'drill', key: '3' },
      { id: 'orbital', key: '—' },
    ];
    this.dom.weaponBar.innerHTML = '';
    for (const d of defs) {
      const el = document.createElement('div');
      el.className = 'wcard';
      el.dataset.id = d.id;
      if (d.id === 'orbital') {
        el.innerHTML = `
          <div class="wc-top"><span class="key">—</span><span class="glyph">◎</span><span class="name">궤도 칼날</span></div>
          <span class="en">ORBITALS · AUTO</span>
          <div class="lvl"></div>`;
      } else {
        const w = WEAPONS[d.id];
        el.innerHTML = `
          <div class="wc-top"><span class="key">${d.key}</span><span class="glyph">${w.glyph}</span><span class="name">${w.kr}</span></div>
          <span class="en">${w.en} · R${w.unlockRound}</span>
          <div class="lvl"></div>`;
        el.addEventListener('click', () => {
          if (this.game.mode !== 'run') return;
          if (this.game.switchWeapon(d.id)) this.audio.ui();
        });
      }
      this.dom.weaponBar.appendChild(el);
      this.weaponCards[d.id] = el;
    }
  }

  syncWeaponBar(force = false) {
    const g = this.game;
    for (const id of ['blade', 'hammer', 'drill']) {
      const el = this.weaponCards[id];
      if (!el) continue;
      const unlocked = g.isUnlocked(id);
      el.classList.toggle('locked', !unlocked);
      el.classList.toggle('active', g.weapon === id && unlocked);
      const lock = el.querySelector('.lock');
      if (!unlocked) {
        if (!lock) {
          const s = document.createElement('span');
          s.className = 'lock';
          s.textContent = 'R' + WEAPONS[id].unlockRound;
          el.appendChild(s);
        }
      } else if (lock) lock.remove();
      // 레벨 표시: 이번 런에서 그 무기 카드가 몇 번 나왔는지
      const lv = (g.owned && g.owned[id]) || 0;
      const lvl = el.querySelector('.lvl');
      if (lvl && lvl.childElementCount !== 5) lvl.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
      if (lvl) [...lvl.children].forEach((c, i) => c.classList.toggle('on', i < Math.min(5, lv)));
    }
    const orb = this.weaponCards.orbital;
    if (orb) {
      const on = g.orbitalActive();
      orb.classList.toggle('locked', !on);
      orb.classList.toggle('active', on);
      const lock = orb.querySelector('.lock');
      if (!on) {
        if (!lock) {
          const s = document.createElement('span');
          s.className = 'lock';
          s.textContent = 'R' + ORBITAL.unlockRound;
          orb.appendChild(s);
        }
      } else if (lock) lock.remove();
      const lvl = orb.querySelector('.lvl');
      if (lvl && lvl.childElementCount !== Math.max(2, g.stats.orbitalBlades)) {
        lvl.innerHTML = Array.from({ length: Math.max(2, g.stats.orbitalBlades) }, () => '<i class="on"></i>').join('');
      }
    }
  }

  syncHud() {
    const g = this.game;
    const tier = tierForRound(g.round);
    this.dom.roundNum.textContent = g.round;
    this.dom.tierTag.textContent = tier.tag;
    this.dom.timeText.textContent = formatTime(Math.ceil(g.timeLeft));
    const frac = Math.max(0, Math.min(1, g.timeLeft / Math.max(1, g.timeMax)));
    this.dom.timeBar.style.width = (frac * 100).toFixed(1) + '%';
    this.dom.timerCap.classList.toggle('low', g.timeLeft <= 15);
    this.dom.scoreText.textContent = formatNum(g.score);
    this.dom.manaText.textContent = formatNum(g.mana);
    const need = Math.round(g.mana >= 0 && g.forge ? g.forge.cost : 0);
    this.dom.manaNeed.textContent = need ? `/ ${formatNum(need)}` : '';
    this.syncWeaponBar();

    if (g.weapon !== 'orbital') {
      const el = this.weaponCards[g.weapon];
      if (el) {
        const w = WEAPONS[g.weapon];
        const cd = g.cd[g.weapon] || 0;
        const max = w.hitCd / (g.stats.speed || 1);
        const bar = el.querySelector('.cd') || (() => {
          const b = document.createElement('div');
          b.className = 'cd';
          el.appendChild(b);
          return b;
        })();
        bar.style.width = Math.max(0, Math.min(1, cd / max)) * 100 + '%';
      }
    }
  }

  // ───────────────────────────────────────────── 단련
  showForge() {
    const g = this.game;
    const f = g.forge;
    if (!f) return;
    this.dom.forge.classList.remove('hidden');
    this.dom.forgeMana.textContent = formatNum(g.mana);
    this.dom.forgeCost.textContent = `/ ${formatNum(f.cost)}`;
    const afford = g.mana >= f.cost;
    this.dom.forgeCards.innerHTML = f.options.map((card, i) => {
      const owned = (g.owned[card.id] || 0);
      return `
      <button class="card ${card.rarity > 1 ? 'rare' : ''} ${afford ? '' : 'poor'}" data-i="${i}">
        ${owned ? `<span class="c-owned">×${owned}</span>` : ''}
        <span class="c-glyph">${card.glyph}</span>
        <div class="c-name">${card.name}</div>
        <div class="c-en">${card.en}</div>
        <div class="c-desc">${card.desc()}</div>
        <div class="c-foot"><span class="c-cost">✦ ${formatNum(f.cost)}</span><span class="c-key">${i + 1}</span></div>
      </button>`;
    }).join('');
  }

  hideForge() {
    this.dom.forge.classList.add('hidden');
  }

  // ───────────────────────────────────────────── 결과
  showResults(result) {
    const r = result || this.game.lastResult;
    if (!r) return;
    this.hideAll();
    this.dom.hud.classList.add('hidden');
    this.dom.results.classList.remove('hidden');
    this.dom.resRound.textContent = r.round;
    this.dom.resScore.textContent = formatNum(r.score);
    this.dom.resDamage.textContent = formatNum(r.damage);
    this.dom.resCrits.textContent = formatNum(r.crits);
    this.dom.resBank.textContent = formatNum(r.bank);
    this.dom.resStardust.textContent = formatNum(r.gained);
    this.dom.resTotal.textContent = `보유 ${formatNum(r.stardust)}`;
    this.dom.labStardustRes.textContent = `✦ ${formatNum(r.stardust)}`;
    this.dom.resBest.classList.toggle('hidden', !r.best);
  }

  // ───────────────────────────────────────────── 연구소
  openLab(from = 'title') {
    this.labReturn = from;
    this.labOpen = true;
    this.dom.title.classList.add('hidden');
    this.dom.results.classList.add('hidden');
    this.dom.lab.classList.remove('hidden');
    this.renderLab();
  }

  closeLab() {
    this.labOpen = false;
    this.dom.lab.classList.add('hidden');
    if (this.game.mode === 'results') this.dom.results.classList.remove('hidden');
    else this.dom.title.classList.remove('hidden');
  }

  renderLab() {
    const g = this.game;
    const s = g.save;
    this.dom.labStardust.textContent = formatNum(s.stardust);
    const prog = g.labProgress();
    this.dom.labProgress.textContent = Math.round(prog.frac * 100) + '%';
    this.dom.labGrid.innerHTML = LAB.map((node) => {
      const lv = g.labLevel(node.id);
      const maxed = lv >= node.max;
      const cost = g.labNextCost(node.id);
      const poor = !maxed && s.stardust < cost;
      const pips = Array.from({ length: node.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `
        <button class="node ${maxed ? 'max' : ''} ${poor ? 'poor' : ''}" data-id="${node.id}">
          <div class="n-top"><span class="n-glyph">${node.glyph}</span><span class="n-lv">${lv} / ${node.max}</span></div>
          <div class="n-name">${node.name}</div>
          <div class="n-en">${node.en}</div>
          <div class="n-eff">${node.effect(lv) || node.desc}</div>
          <div class="n-pips">${pips}</div>
          ${maxed ? '<span class="n-cost">MAX</span>' : `<span class="n-cost ${poor ? 'no' : ''}">✦ ${formatNum(cost)}</span>`}
        </button>`;
    }).join('');
  }

  renderTitleMeta() {
    const s = this.game.save;
    this.dom.titleRecord.textContent = s.best.round > 0
      ? `최고 기록 · ROUND ${s.best.round} · ${formatNum(s.best.score)}`
      : '아직 기록이 없다. 첫 모노리스를 부숴라.';
    this.dom.titleStardust.textContent = `✦ ${formatNum(s.stardust)}`;
  }

  // ───────────────────────────────────────────── 배너 / 토스트
  showBanner(main, sub = '', ms = 1500) {
    this.dom.bannerMain.textContent = main;
    this.dom.bannerSub.textContent = sub;
    this.dom.banner.classList.remove('hidden');
    this.bannerT = ms / 1000;
    this.dom.banner.style.animation = 'none';
    void this.dom.banner.offsetWidth;
    this.dom.banner.style.animation = '';
  }

  toast(text, ms = 1800) {
    this.dom.toast.textContent = text;
    this.dom.toast.classList.remove('hidden');
    this.toastT = ms / 1000;
  }

  // ───────────────────────────────────────────── 일시정지
  openPause() {
    if (this.game.mode !== 'run') return;
    this.game.paused = true;
    this.dom.pause.classList.remove('hidden');
  }

  closePause() {
    this.game.paused = false;
    this.dom.pause.classList.add('hidden');
  }

  get paused() { return this.game.paused; }

  // ───────────────────────────────────────────── 매 프레임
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
    if (g.mode === 'run' || g.mode === 'break' || g.mode === 'forge' || g.mode === 'ending') {
      this.dom.hud.classList.remove('hidden');
      this.syncHud();
    }
    if (g.mode !== this.lastMode) {
      this.onMode(g.mode);
      this.lastMode = g.mode;
    }
  }

  onMode(mode) {
    const g = this.game;
    if (mode === 'run') {
      this.dom.forge.classList.add('hidden');
      this.dom.results.classList.add('hidden');
      this.dom.hud.classList.remove('hidden');
    } else if (mode === 'forge') {
      this.showForge();
    } else if (mode === 'results') {
      this.hideForge();
      this.showResults(g.lastResult);
    } else if (mode === 'title') {
      this.dom.hud.classList.add('hidden');
      this.dom.title.classList.remove('hidden');
      this.renderTitleMeta();
    }
  }

  handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'tier') {
        this.showBanner(ev.tier.kr, ev.tier.en, 1700);
        this.audio.tierIn();
      } else if (ev.type === 'unlock') {
        const names = ev.list.map((id) => (id === 'orbital' ? '궤도 칼날' : WEAPONS[id].kr));
        this.toast(`${names.join(' · ')} 해금`, 2200);
        this.audio.unlock();
      } else if (ev.type === 'clear') {
        this.showBanner('ROUND CLEAR', `+${ev.bonus}초`, 1300);
      } else if (ev.type === 'card') {
        this.toast(`${ev.name} 각인`, 1400);
      } else if (ev.type === 'break') {
        // 배너는 clear에서
      }
    }
  }
}
