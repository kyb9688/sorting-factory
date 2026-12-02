// MONOLITH BREAKER — DOM UI (HUD · 단련 · 정산 · 연구소)

import {
  TIERS, WEAPONS, WEAPON_ORDER, ORBITAL, LAB, LAB_BY_ID, RELICS, RELIC_BY_ID,
  LINK_BY_ID, LINKS, GRID_NODES, CONTRACTS, CONTRACT_BY_ID, CONTRACTS_UNLOCK_ROUND,
  tierForRound, labCost, relicSlots, echoGain, fmt, fmtTime, totalDps,
} from './config.js?v=20261202steam1b';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};

export class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;
    this.labOpen = false;
    this.labReturn = 'title';
    this.tab = 'stars';
    this.bannerT = 0;
    this.toastT = 0;
    this.lastMode = '';
    this.weaponCards = {};
    this.dom = {
      hud: $('hud'), roundNum: $('roundNum'), tierTag: $('tierTag'),
      timeText: $('timeText'), timeBar: $('timeBar'), timerCap: $('timerCap'),
      dpsText: $('dpsText'), echoText: $('echoText'),
      feverWrap: $('feverWrap'), feverFill: $('feverFill'), feverLabel: $('feverLabel'),
      weaponBar: $('weaponBar'),
      title: $('title'), titleEchoes: $('titleEchoes'), titleRecord: $('titleRecord'),
      forge: $('forge'), forgeCards: $('forgeCards'), forgeRound: $('forgeRound'),
      results: $('results'), resRound: $('resRound'), resEchoes: $('resEchoes'),
      resDamage: $('resDamage'), resCrits: $('resCrits'), resTime: $('resTime'),
      resBest: $('resBest'), resLoot: $('resLoot'), labEchoesRes: $('labEchoesRes'),
      lab: $('lab'), labBody: $('labBody'), labEchoes: $('labEchoes'),
      labTabs: $('labTabs'), labHint: $('labHint'),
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
      if (this.game.pickCard(Number(card.dataset.i))) this.audio.card();
    });
    this.dom.labTabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tab]');
      if (!b) return;
      this.tab = b.dataset.tab;
      this.renderLab();
      this.audio.ui();
    });
    this.dom.labBody.addEventListener('click', (e) => {
      const star = e.target.closest('.star-node');
      if (star && this.tab === 'stars') {
        const id = star.dataset.id;
        if (this.game.buyLab(id)) { this.audio.buy(); this.renderLab(); this.renderTitleMeta(); }
        else { this.audio.error(); this.bump(star); }
        return;
      }
      const chip = e.target.closest('.chip');
      if (chip && this.tab === 'grid') {
        const id = chip.dataset.id;
        if (chip.classList.contains('equipped')) { this.game.unsocketLink(id); this.audio.ui(); this.renderLab(); }
        else if (this.game.socketLink(id)) { this.audio.buy(); this.renderLab(); }
        else this.audio.error();
        return;
      }
      const relic = e.target.closest('.relic-card');
      if (relic && this.tab === 'relics') {
        const id = relic.dataset.id;
        if (this.game.toggleRelic(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(relic); }
        return;
      }
      const cc = e.target.closest('.contract-card');
      if (cc && this.tab === 'contracts') {
        const id = cc.dataset.id;
        if (this.game.toggleContract(id)) { this.audio.ui(); this.renderLab(); }
        else { this.audio.error(); this.bump(cc); }
      }
    });
  }

  bump(node) {
    node.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 180 });
  }

  startRun() {
    this.game.startRun();
    this.hideAll();
    this.dom.hud.classList.remove('hidden');
    this.dom.hud.classList.add('show');
    this.syncWeaponBar(true);
    const tier = tierForRound(this.game.round);
    this.showBanner(`ROUND ${this.game.round}`, tier.tag, 1200);
  }

  hideAll() {
    for (const k of ['title', 'forge', 'results', 'lab', 'pause']) this.dom[k].classList.add('hidden');
    this.dom.hud.classList.add('hidden');
    this.dom.hud.classList.remove('show');
    this.labOpen = false;
  }

  // ───────────────────────────────────────────── HUD
  buildWeaponBar() {
    this.dom.weaponBar.innerHTML = '';
    const defs = [...WEAPON_ORDER, 'orbital'];
    for (const id of defs) {
      const isOrb = id === 'orbital';
      const w = isOrb ? ORBITAL : WEAPONS[id];
      const card = el('div', 'wcard');
      card.dataset.id = id;
      card.innerHTML = `
        <div class="wc-top"><span class="key">${w.key || '—'}</span><span class="glyph">${w.glyph}</span><span class="name">${w.kr}</span></div>
        <span class="en">${w.en}</span>
        <div class="lvl"></div>`;
      if (!isOrb) {
        card.addEventListener('click', () => {
          if (this.game.mode !== 'run') return;
          if (this.game.switchWeapon(id)) this.audio.ui();
        });
      }
      this.dom.weaponBar.appendChild(card);
      this.weaponCards[id] = card;
    }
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
      const en = card.querySelector('.en');
      en.textContent = sealed ? 'SEALED' : unlocked ? WEAPONS[id].en : `R${WEAPONS[id].unlockRound}`;
      const lv = card.querySelector('.lvl');
      const n = (g.owned && g.owned[id]) || 0;
      lv.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.min(5, n) ? 'on' : ''}"></i>`).join('');
    }
    const orb = this.weaponCards.orbital;
    if (orb) {
      const unlocked = g.round >= ORBITAL.unlockRound && g.stats.orbitalBlades > 0;
      orb.classList.toggle('locked', !unlocked);
      orb.classList.toggle('active', unlocked);
      orb.querySelector('.en').textContent = unlocked ? `×${g.stats.orbitalBlades}` : `R${ORBITAL.unlockRound}`;
      orb.querySelector('.lvl').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.min(5, g.stats.orbitalBlades) ? 'on' : ''}"></i>`).join('');
    }
  }

  syncHud() {
    const g = this.game;
    const tier = g.target ? g.target.tier : tierForRound(g.round);
    this.dom.roundNum.textContent = g.round;
    const wall = g.target && g.target.wall;
    this.dom.tierTag.textContent = wall ? `WALL · ${tier.tag}` : tier.tag;
    this.dom.tierTag.style.color = wall ? '#ff8a5c' : '';
    this.dom.timeText.textContent = fmtTime(g.timeLeft);
    const frac = Math.max(0, Math.min(1, g.timeLeft / Math.max(1, g.timeMax)));
    this.dom.timeBar.style.width = (frac * 100).toFixed(1) + '%';
    this.dom.timerCap.classList.toggle('low', g.timeLeft <= 12);
    this.dom.dpsText.textContent = fmt(g.dps);
    this.dom.echoText.textContent = fmt(g.save.echoes);
    const f = g.feverOn ? 100 : g.fever;
    this.dom.feverFill.style.width = f.toFixed(1) + '%';
    this.dom.feverWrap.classList.toggle('on', g.feverOn);
    this.dom.feverLabel.textContent = g.feverOn ? 'OVERDRIVE' : 'RESONANCE';
    this.syncWeaponBar();
    const active = this.weaponCards[g.weapon];
    if (active) {
      const w = WEAPONS[g.weapon];
      if (w) {
        let bar = active.querySelector('.cd');
        if (!bar) { bar = el('div', 'cd'); active.appendChild(bar); }
        const max = w.cd / (g.stats.speed || 1);
        bar.style.width = Math.max(0, Math.min(1, (g.cd[g.weapon] || 0) / max)) * 100 + '%';
      }
    }
  }

  // ───────────────────────────────────────────── 단련
  showForge() {
    const g = this.game;
    const f = g.forge;
    if (!f) return;
    this.dom.forge.classList.remove('hidden');
    this.dom.forgeRound.textContent = `ROUND ${g.round}`;
    this.dom.forgeCards.innerHTML = f.options.map((card, i) => {
      const owned = (g.owned[card.id] || 0);
      return `
      <button class="card ${['crit', 'rupture', 'orbit', 'link'].includes(card.id) ? 'rare' : ''}" data-i="${i}">
        ${owned ? `<span class="c-owned">×${owned}</span>` : ''}
        <span class="c-glyph">${card.glyph}</span>
        <div class="c-name">${card.kr}</div>
        <div class="c-en">${card.en}</div>
        <div class="c-desc">${card.desc}</div>
        <span class="c-key">${i + 1}</span>
      </button>`;
    }).join('');
  }

  // ───────────────────────────────────────────── 정산
  showResults(r) {
    const res = r || this.game.lastResult;
    if (!res) return;
    this.hideAll();
    this.dom.results.classList.remove('hidden');
    this.dom.resRound.textContent = res.cleared || res.round;
    this.dom.resEchoes.textContent = fmt(res.gained);
    this.dom.resDamage.textContent = fmt(res.damage);
    this.dom.resCrits.textContent = fmt(res.crits);
    this.dom.resTime.textContent = fmtTime(res.time || 0);
    this.dom.resBest.classList.toggle('hidden', !res.best);
    this.dom.labEchoesRes.textContent = `✦ ${fmt(res.echoes)}`;
    const loot = [];
    if (res.loot) {
      if (res.loot.relic) loot.push(`<span class="loot"><i>▣</i>${res.loot.relic.kr}</span>`);
      if (res.loot.chip) loot.push(`<span class="loot"><i>⌁</i>${LINK_BY_ID[res.loot.chip] ? LINK_BY_ID[res.loot.chip].kr : '칩셋'}</span>`);
    }
    if (!loot.length) loot.push(`<span class="loot"><i>✦</i>${fmt(res.echoes)} 보유</span>`);
    this.dom.resLoot.innerHTML = loot.join('');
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
    else { this.dom.title.classList.remove('hidden'); this.renderTitleMeta(); }
  }

  renderLab() {
    const g = this.game;
    this.dom.labEchoes.textContent = fmt(g.save.echoes);
    [...this.dom.labTabs.querySelectorAll('button')].forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    if (this.tab === 'stars') this.renderStars();
    else if (this.tab === 'grid') this.renderGrid();
    else if (this.tab === 'relics') this.renderRelics();
    else this.renderContracts();
  }

  renderStars() {
    const g = this.game;
    this.dom.labHint.textContent = '노드를 눌러 영구 강화 · 잔향은 환생마다 쌓인다';
    const nodes = LAB.map((n, i) => {
      const ang = (-90 + (i / LAB.length) * 360) * (Math.PI / 180);
      const rr = 41 + (i % 2 ? 5 : 0);
      return { n, x: 50 + Math.cos(ang) * rr, y: 50 + Math.sin(ang) * rr, i };
    });
    const svgLines = nodes.map((a, i) => {
      const b = nodes[(i + 1) % nodes.length];
      const c = nodes[(i + 3) % nodes.length];
      const lv = g.labLevel(a.n.id);
      const on = lv > 0;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${on ? 'rgba(255,190,100,0.30)' : 'rgba(150,180,210,0.10)'}" stroke-width="0.25"/>`
        + (i % 2 === 0 ? `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="rgba(95,230,255,0.08)" stroke-width="0.18"/>` : '');
    }).join('');
    const html = `
      <div class="stars-wrap">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">${svgLines}</svg>
        ${nodes.map(({ n, x, y }) => {
          const lv = g.labLevel(n.id);
          const maxed = lv >= n.max;
          const cost = g.labNextCost(n.id);
          const poor = !maxed && g.save.echoes < cost;
          const pips = Array.from({ length: n.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
          return `<button class="star-node ${maxed ? 'max' : ''} ${poor ? 'poor' : ''}" data-id="${n.id}" style="left:${x}%;top:${y}%">
            <span class="sn-glyph">${n.glyph}</span>
            <span class="sn-name">${n.kr}</span>
            <span class="sn-lv">${lv}/${n.max} · ${n.effect(lv).replace(/^[A-Z]+ /, '')}</span>
            <span class="pips">${pips}</span>
            <span class="sn-cost">${maxed ? 'MAX' : '✦ ' + fmt(cost)}</span>
          </button>`;
        }).join('')}
      </div>`;
    this.dom.labBody.innerHTML = html;
  }

  renderGrid() {
    const g = this.game;
    const links = g.save.links;
    this.dom.labHint.textContent = '벽 보스의 칩셋을 꽂아 무기를 연결한다 · 최대 6개';
    const nodePos = Object.fromEntries(GRID_NODES.map((n) => [n.id, n]));
    const edges = links.map((id) => {
      const l = LINK_BY_ID[id];
      if (!l) return '';
      const a = nodePos[l.a], b = nodePos[l.b];
      if (!a || !b) return '';
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(95,230,255,0.75)" stroke-width="0.55" stroke-linecap="round" filter="url(#glow)"/>`;
    }).join('');
    const activeNodes = new Set();
    for (const id of links) { const l = LINK_BY_ID[id]; if (l) { activeNodes.add(l.a); activeNodes.add(l.b); } }
    const usedById = Object.fromEntries(links.map((id) => [id, true]));
    const chips = g.save.chips.length
      ? [...new Set(g.save.chips)].map((id) => {
        const l = LINK_BY_ID[id];
        const on = usedById[id];
        return `<button class="chip ${on ? 'equipped' : ''}" data-id="${id}">
          <b>${l.kr}</b><span>${l.desc}</span><span>${on ? '분리' : '연결'}</span>
        </button>`;
      }).join('')
      : '<div class="chip empty"><b>칩셋 없음</b><span>벽 보스(R10 · 20 · 35 · 50)를 부수면 얻는다</span></div>';
    const html = `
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
    this.dom.labBody.innerHTML = html;
  }

  renderRelics() {
    const g = this.game;
    const slots = relicSlots(g.save);
    const owned = g.save.relics.length;
    this.dom.labHint.textContent = '유물은 벽과 계약에서 나온다 · 장착한 것만 적용';
    const cards = RELICS.map((r) => {
      const have = g.save.relics.includes(r.id);
      const on = g.save.equipped.includes(r.id);
      return `<button class="relic-card ${have ? '' : 'locked'} ${on ? 'equipped' : ''}" data-id="${r.id}">
        <span class="rg-glyph">${r.glyph}</span>
        <span class="rg-name">${r.kr}</span>
        <span class="rg-desc">${r.desc}</span>
        ${on ? '<span class="rq">◆</span>' : ''}
      </button>`;
    }).join('');
    this.dom.labBody.innerHTML = `
      <div class="relics-wrap">
        <div class="slot-info">장착 ${g.save.equipped.length} / ${slots} · 수집 ${owned} / ${RELICS.length}</div>
        <div class="relic-grid">${cards}</div>
      </div>`;
  }

  renderContracts() {
    const g = this.game;
    const unlocked = g.save.best.round >= CONTRACTS_UNLOCK_ROUND;
    this.dom.labHint.textContent = unlocked ? '최대 3개 · 위험할수록 잔향이 커진다' : `R${CONTRACTS_UNLOCK_ROUND} 도달 시 해금`;
    const cards = CONTRACTS.map((c) => {
      const on = g.save.contracts.includes(c.id);
      return `<button class="contract-card ${on ? 'on' : ''} ${unlocked ? '' : 'locked'}" data-id="${c.id}">
        <div class="cc-top"><span class="cc-glyph">${c.glyph}</span><span class="cc-name">${c.kr}</span></div>
        <span class="cc-desc">${c.desc}</span>
        <span class="cc-reward">✦ +${Math.round((c.reward - 1) * 100)}%</span>
      </button>`;
    }).join('');
    const mul = g.save.contracts.reduce((a, id) => a * (CONTRACT_BY_ID[id] ? CONTRACT_BY_ID[id].reward : 1), 1);
    this.dom.labBody.innerHTML = `
      <div class="contracts-wrap">
        <div class="contract-grid">${cards}</div>
        <div class="contract-note">다음 출격 보상 <b>×${mul.toFixed(1)}</b> · ${g.save.contracts.length}/3</div>
      </div>`;
  }

  renderTitleMeta() {
    const s = this.game.save;
    this.dom.titleRecord.textContent = s.best.round > 0
      ? `최고 기록 · ROUND ${s.best.round} · ${s.runs}회 환생`
      : '아직 부순 적이 없다';
    this.dom.titleEchoes.textContent = `✦ ${fmt(s.echoes)}`;
  }

  // ───────────────────────────────────────────── 배너/토스트
  showBanner(main, sub = '', ms = 1300) {
    this.dom.bannerMain.textContent = main;
    this.dom.bannerSub.textContent = sub;
    this.dom.banner.classList.remove('hidden');
    this.dom.banner.style.animation = 'none';
    void this.dom.banner.offsetWidth;
    this.dom.banner.style.animation = '';
    this.bannerT = ms / 1000;
  }

  toast(text, ms = 1600) {
    this.dom.toast.textContent = text;
    this.dom.toast.classList.remove('hidden');
    this.dom.toast.style.animation = 'none';
    void this.dom.toast.offsetWidth;
    this.dom.toast.style.animation = '';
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
    if (g.mode === 'run' || g.mode === 'break' || g.mode === 'forge') {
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
      this.dom.hud.classList.add('show');
    } else if (mode === 'forge') {
      this.showForge();
      this.audio.forgeOpen();
    } else if (mode === 'results') {
      this.dom.forge.classList.add('hidden');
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
          this.showBanner(ev.tier.kr, ev.tier.en, 1700);
          this.audio.tierIn();
          break;
        case 'wall':
          this.showBanner('WALL', `×${ev.mul.toFixed(1)}`, 1100);
          this.audio.wallIn();
          break;
        case 'unlock': {
          const nm = ev.id === 'orbital' ? '위성' : WEAPONS[ev.id] ? WEAPONS[ev.id].kr : ev.id;
          this.toast(`${nm} 해금`, 1500);
          this.audio.unlock();
          break;
        }
        case 'clear':
          this.showBanner(`ROUND ${ev.round}`, 'BREAK', 900);
          break;
        case 'card':
          this.toast(`${ev.kr} 각인`, 1000);
          break;
        case 'fever':
          if (ev.on) { this.showBanner('OVERDRIVE', 'RESONANCE', 900); this.audio.fever(); }
          break;
        case 'sealHit':
          this.audio.seal();
          break;
        case 'relic':
          this.toast(`유물 · ${ev.relic.kr}`, 2000);
          this.audio.relic();
          break;
        case 'chip':
          this.toast(`칩셋 · ${LINK_BY_ID[ev.id] ? LINK_BY_ID[ev.id].kr : ''}`, 2000);
          this.audio.relic();
          break;
        case 'break':
          this.audio.shatter();
          break;
        default:
          break;
      }
    }
  }
}
