// 쓱싹 분류대 v17 — PURE TABLE · 화면 담당
//
// v17의 화면 규칙:
//   · 플레이 중 떠 있는 UI는 둥근 캡슐 3개 + 아이콘 4개뿐. 띠/선반/카드 없음.
//   · 정산은 큰 점수 카운트업 + 마력 + 버튼 두 개.
//   · 별자리는 아이콘 + 한 줄 키워드. 설명문은 쓰지 않는다.
//   · 유물은 그림 카드 + 한 줄 태그, 그리고 진열장(도감)에서 한눈에.

import {
  STAGES, STAGE_BY_ID, NODES, BRANCHES, EQUIPMENT, RELICS, RELIC_BY_ID,
  RUN, fmt, fmtCompact, gradeFor, nodeCost
} from './config.js?v=20261202v17i';
import { NodeTreeView } from './tree.js?v=20261202v17i';

const $id = (id) => document.getElementById(id);
const FALLBACK = { textContent: '', classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} }, addEventListener() {}, getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; }, style: {} };
const el = (id) => $id(id) || FALLBACK;

export class UI {
  constructor(game) {
    this.game = game;
    this.dom = {
      hud: el('hud'),
      stage: el('stage'),
      title: el('titleScreen'),
      settle: el('settleScreen'),
      tree: el('treeScreen'),
      relics: el('relicScreen'),
      settings: el('settingsModal'),
      timerCapsule: el('timerCapsule'),
      timeText: el('timeText'),
      timeArc: el('timeArc'),
      scoreText: el('scoreText'),
      comboText: el('comboText'),
      manaText: el('manaText'),
      treeMana: el('treeMana'),
      treeProgress: el('treeProgress'),
      treePanel: el('treePanel'),
      treeBadge: el('treeBadge')
    };
    this.settleOpen = false;
    this.treeOpen = false;
    this.relicsOpen = false;
    this.countup = null;
    this.lastHud = {};
    this.toastEl = null;
    this.toastT = 0;

    this.tree = new NodeTreeView($id('treeCanvas'), game, {
      onSelect: (id) => this.updateTreePanel(id),
      onBuy: (res) => this.onBuy(res)
    });

    this.bind();
    this.buildRelicGrid();
  }

  // ─────────────────────────────────────────────────────────── 이벤트
  bind() {
    const on = (id, fn) => { const n = $id(id); if (n) n.addEventListener('click', fn); };
    on('btnStart', () => this.startRun());
    on('btnTitleTree', () => this.openTree());
    on('btnTitleRelics', () => this.openRelics());
    on('btnSettleTree', () => { this.hideSettlement(); this.openTree(); });
    on('btnSettleAgain', () => { this.hideSettlement(); this.startRun(); });
    on('btnTreeClose', () => this.closeTree());
    on('btnTreeRun', () => { this.closeTree(); this.startRun(); });
    on('btnBuyNode', () => this.tree.buySelected());
    on('btnRelicClose', () => this.closeRelics());
    on('btnRelics', () => this.openRelics());
    on('btnTree', () => this.openTree());
    on('btnSettings', () => this.openSettings());
    on('btnSettingsClose', () => this.closeSettings());
    on('btnSound', () => this.toggleSound());
    on('setSound', () => this.toggleSound());
    on('setShake', () => this.toggleShake());
    on('btnReset', () => this.resetProgress());
  }

  // ─────────────────────────────────────────────────────────── 타이틀
  showTitle() {
    this.dom.title.classList.remove('hidden');
    this.dom.hud.classList.add('hidden');
    this.dom.settle.classList.add('hidden');
    this.settleOpen = false;
    this.syncTitleRecord();
  }

  hideTitle() {
    this.dom.title.classList.add('hidden');
  }

  syncTitleRecord() {
    const st = this.game.stage();
    const best = this.game.state.best[st.id] || 0;
    const sub = $id('startSub');
    if (sub) sub.textContent = Math.round(this.game.fx.time) + '초 · ' + st.name;
    const rec = $id('titleRecord');
    if (rec) rec.textContent = best > 0 ? '최고 ' + fmt(best) : '';
    const ver = $id('titleVersion');
    if (ver) ver.textContent = 'v17 · PURE TABLE';
  }

  // ─────────────────────────────────────────────────────────── 런
  startRun(stageId) {
    const g = this.game;
    const id = stageId || g.state.stage || 'wood';
    const res = g.startRun(id);
    if (!res.ok) {
      // 잠긴 테이블이면 열린 가장 높은 테이블로
      const first = g.unlockedStages().slice(-1)[0];
      if (first) g.startRun(first.id);
      else return;
    }
    this.hideTitle();
    this.hideSettlement();
    this.dom.hud.classList.remove('hidden');
    this.hideToast();
  }

  // ─────────────────────────────────────────────────────────── 정산
  showSettlement(summary) {
    if (!summary) return;
    this.settleOpen = true;
    // 캔버스 위에 남은 글자/파동을 지워 정산 화면을 깨끗하게
    if (this.game.renderer && this.game.renderer.clearFX) this.game.renderer.clearFX();
    this.dom.settle.classList.remove('hidden');
    this.dom.hud.classList.add('hidden');
    const rank = $id('stRank');
    if (rank) rank.textContent = summary.rank + (summary.best ? ' · BEST' : '');
    const mana = $id('stMana');
    if (mana) mana.textContent = '+' + fmt(summary.mana);
    const strip = $id('stStrip');
    if (strip) {
      const bits = [];
      bits.push(fmt(summary.collected) + '알');
      if (summary.maxCombo > 8) bits.push('콤보 ' + fmt(summary.maxCombo));
      if (summary.bumps) bits.push('분열 ' + summary.bumps);
      if (summary.jackpots) bits.push('잭팟 ' + summary.jackpots);
      strip.textContent = bits.join('   ·   ');
    }
    this.countup = { t: 0, dur: 1.15, to: summary.score, el: $id('stScore'), done: false };
    if (this.countup.el) this.countup.el.textContent = '0';
    this.renderRelicOffer(summary);
    this.syncRelicBadge();
  }

  renderRelicOffer() {
    const wrap = $id('stRelicWrap');
    const row = $id('stRelicRow');
    const offer = (this.game.relicOffer || []).map((id) => RELIC_BY_ID[id]).filter(Boolean);
    if (!wrap || !row) return;
    row.innerHTML = '';
    if (!offer.length) { wrap.classList.add('hidden'); return; }
    wrap.classList.remove('hidden');
    for (const r of offer) {
      const btn = document.createElement('button');
      btn.className = 'relic-card';
      btn.innerHTML = '<span class="rc-ico" style="color:' + r.tone + '">' + r.icon + '</span>'
        + '<span class="rc-tag">' + (r.tag || r.name) + '</span>';
      btn.addEventListener('click', () => this.pickRelic(r.id));
      row.appendChild(btn);
    }
  }

  pickRelic(id) {
    const res = this.game.chooseRelic(id);
    if (!res.ok) return;
    this.game.relicOffer = [];
    const wrap = $id('stRelicWrap');
    if (wrap) wrap.classList.add('hidden');
    this.buildRelicGrid();
    this.syncRelicBadge();
    this.game.audio && this.game.audio.relic && this.game.audio.relic();
  }

  hideSettlement() {
    this.settleOpen = false;
    this.dom.settle.classList.add('hidden');
    this.countup = null;
  }

  // ─────────────────────────────────────────────────────────── 별자리
  openTree() {
    if (this.settleOpen) this.hideSettlement();
    if (this.game.mode === 'run') return;
    this.dom.title.classList.add('hidden');
    this.treeOpen = true;
    this.dom.tree.classList.remove('hidden');
    this.dom.hud.classList.add('hidden');
    this.tree.resize();
    this.syncTree();
  }

  closeTree() {
    this.treeOpen = false;
    this.dom.tree.classList.add('hidden');
    if (this.game.mode === 'title' || this.game.mode === 'settle') this.dom.title.classList.remove('hidden');
    else this.dom.hud.classList.remove('hidden');
    this.syncTitleRecord();
  }

  syncTree() {
    const g = this.game;
    const owned = g.state.owned.length;
    const t = $id('treeMana');
    if (t) t.textContent = fmt(g.state.mana);
    const p = $id('treeProgress');
    if (p) p.textContent = owned + ' / ' + NODES.length;
    const sub = $id('treeRunSub');
    if (sub) sub.textContent = Math.round(g.fx.time) + '초';
    this.syncRelicBadge();
  }

  updateTreePanel(id) {
    const info = this.tree.panelInfo(id);
    const panel = $id('treePanel');
    if (!panel || !info) return;
    panel.classList.remove('hidden');
    const set = (eid, txt, cls) => {
      const n = $id(eid);
      if (!n) return;
      n.textContent = txt;
      if (cls !== undefined) n.className = cls;
    };
    set('tpIcon', info.node.icon || '✦');
    set('tpName', info.node.name);
    set('tpKey', info.node.key || '');
    const cost = $id('tpCost');
    if (cost) {
      cost.textContent = info.owned ? '해금됨' : fmt(info.cost);
      cost.className = 'tp-cost' + (!info.owned && !info.affordable ? ' too-much' : '');
    }
    const btn = $id('btnBuyNode');
    if (btn) {
      btn.classList.toggle('hidden', info.owned);
      const main = btn.querySelector('.bb-main');
      if (main) main.textContent = info.canBuy ? '해금' : (info.reason === 'mana' ? '마력 부족' : '잠김');
    }
    let state = '';
    if (info.owned) state = '해금됨';
    else if (!info.unlocked) state = '앞 노드를 먼저';
    set('tpState', state);
    this.tree.draw(0);
  }

  onBuy(res) {
    if (!res || !res.ok) return;
    this.syncTree();
    this.updateTreePanel(res.node.id);
    this.game.audio && this.game.audio.buy && this.game.audio.buy(res.node);
  }

  // ─────────────────────────────────────────────────────────── 유물 도감
  buildRelicGrid() {
    const grid = $id('relicGrid');
    if (!grid) return;
    const equipped = new Set(this.game.state.relics || []);
    // 장착한 유물은 반드시 '발견'으로 센다(불러오기 후에도 0/16으로 보이지 않게)
    const seen = new Set([...(this.game.state.relicSeen || []), ...equipped]);
    grid.innerHTML = '';
    for (const r of RELICS) {
      const has = seen.has(r.id) || equipped.has(r.id);
      const card = document.createElement('div');
      card.className = 'relic-card' + (has ? '' : ' locked');
      card.innerHTML = '<span class="rc-ico" style="color:' + (has ? r.tone : '#8a7a63') + '">' + (has ? r.icon : '?') + '</span>'
        + '<span class="rc-tag">' + (has ? (r.tag || '') : '???') + '</span>'
        + '<span class="rc-name">' + (has ? r.name : '미발견') + '</span>';
      grid.appendChild(card);
    }
    const c = $id('relicCount');
    if (c) c.textContent = seen.size + ' / ' + RELICS.length;
  }

  openRelics() {
    if (this.game.mode === 'run') return;
    if (this.treeOpen) this.closeTree();
    if (this.settleOpen) this.hideSettlement();
    this.buildRelicGrid();
    this.dom.title.classList.add('hidden');
    this.relicsOpen = true;
    this.dom.relics.classList.remove('hidden');
    this.dom.hud.classList.add('hidden');
  }

  closeRelics() {
    this.relicsOpen = false;
    this.dom.relics.classList.add('hidden');
    if (this.game.mode === 'title' || this.game.mode === 'settle') this.dom.title.classList.remove('hidden');
    else this.dom.hud.classList.remove('hidden');
  }

  syncRelicBadge() {
    const b = $id('treeBadge');
    if (!b) return;
    const can = this.game.state.mana > 0 && NODES.some((n) => this.game.state.owned.indexOf(n.id) < 0 && nodeCost(n) <= this.game.state.mana && (n.req || []).every((r) => this.game.state.owned.indexOf(r) >= 0));
    b.classList.toggle('hidden', !can);
  }

  // ─────────────────────────────────────────────────────────── 설정
  openSettings() { this.dom.settings.classList.remove('hidden'); this.dom.hud.classList.add('hidden'); }
  closeSettings() {
    this.dom.settings.classList.add('hidden');
    if (this.game.mode === 'run') this.dom.hud.classList.remove('hidden');
  }
  toggleShake() {
    const g = this.game;
    g.state.settings.shake = !g.state.settings.shake;
    this.syncSound();
    g.save();
  }
  toggleSound() {
    const g = this.game;
    g.state.muted = !g.state.muted;
    g.audio && g.audio.setMuted && g.audio.setMuted(g.state.muted);
    this.syncSound();
    g.save();
  }
  syncSound() {
    const s = $id('setSound');
    if (s) s.classList.toggle('on', !this.game.state.muted);
    const k = $id('setShake');
    if (k) k.classList.toggle('on', !!this.game.state.settings.shake);
    const b = $id('btnSound');
    if (b) b.style.opacity = this.game.state.muted ? '.4' : '1';
  }
  resetProgress() {
    this.game.resetProgress();
    this.closeSettings();
    this.buildRelicGrid();
    this.showTitle();
    this.syncAll();
  }

  isOverlayOpen() {
    return this.treeOpen || this.settleOpen || this.relicsOpen || !this.dom.settings.classList.contains('hidden') || !this.dom.title.classList.contains('hidden');
  }

  // ─────────────────────────────────────────────────────────── 매 프레임
  update(dt) {
    const g = this.game;
    const d = dt || 0.016;

    if (this.countup && !this.countup.done) {
      this.countup.t += d;
      const k = Math.min(1, this.countup.t / this.countup.dur);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(this.countup.to * eased);
      if (this.countup.el) this.countup.el.textContent = fmt(v);
      if (k >= 1) this.countup.done = true;
    }

    if (this.treeOpen) { this.tree.update(d); this.tree.draw(d); return; }
    if (this.settleOpen || !this.dom.settings.classList.contains('hidden') || this.relicsOpen) return;

    // HUD — 값이 바뀔 때만 DOM을 만진다
    const time = Math.max(0, g.time);
    const tStr = time >= 10 ? String(Math.ceil(time)) : time.toFixed(1);
    if (this.lastHud.t !== tStr) {
      this.lastHud.t = tStr;
      this.dom.timeText.textContent = tStr;
      const max = Math.max(1, g.timeMax);
      const arc = this.dom.timeArc;
      if (arc) arc.style.strokeDashoffset = String(119.4 * (1 - Math.min(1, time / max)));
      this.dom.timerCapsule.classList.toggle('warn', time <= RUN.warnTime);
    }
    const sStr = fmtCompact(g.score);
    if (this.lastHud.s !== sStr) {
      this.lastHud.s = sStr;
      this.dom.scoreText.textContent = sStr;
    }
    const combo = g.comboInfo();
    const cStr = combo.mult > 1.001 ? '×' + combo.mult.toFixed(1) : '';
    if (this.lastHud.c !== cStr) {
      this.lastHud.c = cStr;
      this.dom.comboText.textContent = cStr;
      this.dom.comboText.classList.toggle('hidden', !cStr);
    }
    const mStr = fmtCompact(g.state.mana);
    if (this.lastHud.m !== mStr) {
      this.lastHud.m = mStr;
      this.dom.manaText.textContent = mStr;
      this.syncRelicBadge();
    }

    // 미세 토스트
    if (this.toastT > 0) {
      this.toastT -= d;
      if (this.toastEl) this.toastEl.style.opacity = String(Math.min(1, this.toastT * 2));
      if (this.toastT <= 0) this.hideToast();
    }
  }

  // 아이콘 옆에 아주 짧게 뜨는 한 줄(남용 금지)
  toast(msg) {
    if (!this.toastEl) {
      const n = document.createElement('div');
      n.style.cssText = 'position:fixed;left:50%;bottom:36px;transform:translateX(-50%);padding:9px 16px;border-radius:999px;background:rgba(18,12,8,.86);border:1px solid rgba(232,192,120,.22);color:#f4ead6;font-size:12px;z-index:60;transition:opacity .2s';
      document.body.appendChild(n);
      this.toastEl = n;
    }
    this.toastEl.textContent = msg;
    this.toastEl.style.opacity = '1';
    this.toastT = 1.8;
  }

  hideToast() {
    if (this.toastEl) this.toastEl.style.opacity = '0';
    this.toastT = 0;
  }

  syncAll() {
    this.syncSound();
    this.syncTitleRecord();
    this.syncTree();
    this.buildRelicGrid();
  }
}
