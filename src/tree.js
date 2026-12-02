// 쓱싹 분류대 v13 — 소용돌이 별자리(노드 스킬 트리) 뷰
//
// 리스트형 상점이 아니라, 드래그로 옮기고 휠로 확대되는 별자리 판.
// 노드는 전제 조건과 연결선으로 이어져 있고, 해금하면 빛이 흐른다.

import { NODES, NODE_BY_ID, LINKS, BRANCHES, EQUIPMENT_BY_LEVEL, canBuy, isUnlocked, fmt, nodeCost } from './config.js?v=20261202v17d';

const BW = 2200;
const BH = 1120;
const PAD = 86;

const EFFECT_LABEL = {
  gearLevel: (v) => `장비 진화 → ${(EQUIPMENT_BY_LEVEL[v] || {}).name || 'Lv.' + v}`,
  gearRadiusMul: (v) => `장비 반경 +${Math.round(v * 100)}%`,
  gearRateAdd: (v) => `초당 액션 +${v}회`,
  flickCount: (v) => `한 번에 보내는 알 +${v}`,
  flickPower: (v) => `스치는 힘 +${Math.round(v * 100)}%`,
  gearCrit: (v) => `결정타 확률 +${Math.round(v * 100)}%`,
  gearCritMult: (v) => `결정타 배율 +${v.toFixed(1)}`,
  sonicCd: (v) => `음파 주기 ${v > 0 ? '+' : ''}${v}초`,
  sonicPower: (v) => `음파 정렬 +${v}알`,
  supplyRate: (v) => `공급 +${v}알/초`,
  supplyBurst: (v) => `슈트 버스트 +${v}알`,
  supplyChutes: (v) => `공급 슈트 +${v}개`,
  supplyFloor: (v) => `테이블 최소량 +${Math.round(v * 100)}%`,
  hourglass: (v) => `모래시계 콩 +${Math.round(v * 100)}%`,
  hourglassTime: (v) => `모래시계 시간 +${v.toFixed(1)}초`,
  magnet: (v) => `자석 콩 +${Math.round(v * 100)}%`,
  magnetRadius: (v) => `자석 반경 +${v}`,
  bomb: (v) => `폭탄 콩 +${Math.round(v * 100)}%`,
  bombRadius: (v) => `폭탄 반경 +${v}`,
  bombBoss: (v) => `폭탄 보스 피해 +${v}`,
  split: (v) => `분열 콩 +${Math.round(v * 100)}%`,
  splitCount: (v) => `분열 +${v}알`,
  jackpotFill: (v) => `분열 시 잭팟 게이지 +${Math.round(v * 100)}%`,
  stone: (v) => `반동석 +${Math.round(v * 100)}%`,
  stoneYield: (v) => `반동석 황금 +${v}알`,
  gimmickMul: (v) => `모든 기믹 +${Math.round(v * 100)}%`,
  jackpotMax: (v) => `잭팟 배율 상한 +${v}`,
  jackpotChain: (v) => `잭팟 연쇄 +${v}알`,
  jackpotMult: (v) => `잭팟 획득 배율 +${v.toFixed(1)}`,
  radiusMul: (v) => `흡입 반경 +${Math.round(v * 100)}%`,
  suctionMul: (v) => `흡입력 +${Math.round(v * 100)}%`,
  rateAdd: (v) => `초당 발사 +${v}알`,
  timeAdd: (v) => `런 시간 +${v}초`,
  valueMul: (v) => `알갱이 가치 +${Math.round(v * 100)}%`,
  comboWindowMul: (v) => `콤보 유지 +${Math.round(v * 100)}%`,
  comboCap: (v) => `콤보 배율 상한 ×${v >= 6 ? '7.0' : '5.0'}`,
  crit: (v) => `결정타 확률 +${Math.round(v * 100)}%`,
  critMult: (v) => `결정타 배율 ×${v}`,
  echo: (v) => `잔상 회오리 +${v}`,
  echoDur: (v) => `잔상 지속 +${v}초`,
  echoStrength: (v) => `잔상 흡입 +${Math.round(v * 100)}%`,
  magnet: (v) => `반경 밖 ${v}배까지 끌어당김`,
  shockUnlock: () => '충격파 해금 (클릭 · Space)',
  shockRadius: (v) => `충격파 반경 +${Math.round(v * 100)}%`,
  shockCd: (v) => `충격파 쿨다운 ${v}초`,
  spark: (v) => `스파크 발동 +${Math.round(v * 100)}%`,
  sparkChain: (v) => `스파크 연쇄 ${v}알`,
  sparkDepth: () => '스파크가 스파크를 부름',
  fever: () => '피버 오버드라이브 해금',
  feverDur: (v) => `피버 +${v}초`,
  feverMult: (v) => `피버 배율 +×${v}`,
  spirits: (v) => `정령 +${v}기`,
  spiritSpd: (v) => `정령 속도 +${Math.round(v * 100)}%`,
  spiritRate: (v) => `정령 발사 +${v}알/초`,
  beacon: (v) => `중력 비콘 (${v}초 주기)`,
  beaconMul: (v) => `비콘 주기 ×${v}`,
  beaconRadius: (v) => `비콘 반경 +${Math.round(v * 100)}%`,
  gold: (v) => `황금 알갱이 +${Math.round(v * 100)}%`,
  goldMult: (v) => `황금 가치 ×${5 + v}`,
  giant: (v) => `거대 원석 +${Math.round(v * 100)}%`,
  giantFrag: (v) => `원석 파편 +${v}개`,
  resonance: () => '공명 크리스탈 해금',
  stageMax: (v) => (v === 5 ? '마지막 테이블 해금' : `${v}번째 테이블 해금`),
  bowlGoalMul: (v) => `그릇 목표 ×${v.toFixed(2)}`
};

export class NodeTreeView {
  constructor(canvas, game, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    this.game = game;
    this.hooks = hooks;
    this.w = 800;
    this.h = 600;
    this.dpr = 1;
    this.cam = { x: 0, y: 0, zoom: 0.8 };
    this.fitted = false;
    this.selected = null;
    this.hover = null;
    this.drag = null;
    this.time = 0;
    this.stars = [];
    for (let i = 0; i < 180; i++) {
      this.stars.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.3, p: Math.random() * 6 });
    }
    this.bind();
  }

  bind() {
    const c = this.canvas;
    if (!c) return;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    c.addEventListener('pointerleave', () => { this.hover = null; });
  }

  resize() {
    if (!this.canvas) return;
    const r = this.canvas.getBoundingClientRect();
    const nw = Math.max(320, r.width);
    const nh = Math.max(220, r.height);
    const changed = Math.abs(nw - this.w) > 4 || Math.abs(nh - this.h) > 4;
    this.w = nw;
    this.h = nh;
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    if (!this.fitted || changed) this.fit();
  }

  // 보드 좌표(0~1) → 월드 px
  wx(n) { return PAD + n.x * (BW - PAD * 2); }
  wy(n) { return PAD + n.y * (BH - PAD * 2); }

  toScreen(x, y) {
    return { x: x * this.cam.zoom + this.cam.x, y: y * this.cam.zoom + this.cam.y };
  }

  toWorld(sx, sy) {
    return { x: (sx - this.cam.x) / this.cam.zoom, y: (sy - this.cam.y) / this.cam.zoom };
  }

  fit() {
    const panel = this.w > 900 ? 320 : 0;
    const availW = this.w - 80 - panel;
    const availH = this.h - 60;
    const zoom = Math.min(availW / BW, availH / BH);
    this.cam.zoom = Math.max(0.42, Math.min(1.4, zoom));
    this.cam.x = 40 + (availW - BW * this.cam.zoom) / 2;
    this.cam.y = 30 + (availH - BH * this.cam.zoom) / 2;
    this.fitted = true;
  }

  centerOn(id) {
    const n = NODE_BY_ID[id];
    if (!n) return;
    const p = this.toScreen(this.wx(n), this.wy(n));
    this.cam.x += this.w / 2 - p.x - (this.w > 900 ? 150 : 0);
    this.cam.y += this.h / 2 - p.y;
  }

  hitTest(sx, sy) {
    let best = null;
    let bestD = 34;
    for (const n of NODES) {
      const p = this.toScreen(this.wx(n), this.wy(n));
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  onDown(e) {
    if (e.button !== 0) return;
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    const n = this.hitTest(sx, sy);
    this.drag = { sx, sy, camX: this.cam.x, camY: this.cam.y, moved: 0, node: n };
    this.canvas.setPointerCapture && e.pointerId != null && this.canvas.setPointerCapture(e.pointerId);
    if (n) this.select(n.id);
  }

  onMove(e) {
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    this.hover = this.hitTest(sx, sy);
    if (this.drag) {
      const dx = sx - this.drag.sx;
      const dy = sy - this.drag.sy;
      this.drag.moved = Math.max(this.drag.moved, Math.hypot(dx, dy));
      if (this.drag.moved > 4) {
        this.canvas.classList.add('dragging');
        this.cam.x = this.drag.camX + dx;
        this.cam.y = this.drag.camY + dy;
      }
    }
  }

  onUp() {
    if (!this.drag) return;
    this.canvas.classList.remove('dragging');
    this.drag = null;
  }

  onWheel(e) {
    e.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    const before = this.toWorld(sx, sy);
    const k = e.deltaY > 0 ? 0.9 : 1.1;
    this.cam.zoom = Math.max(0.38, Math.min(2.2, this.cam.zoom * k));
    const after = this.toScreen(before.x, before.y);
    this.cam.x += sx - after.x;
    this.cam.y += sy - after.y;
  }

  select(id) {
    this.selected = id;
    if (this.hooks.onSelect) this.hooks.onSelect(id);
  }

  // 선택한 노드 패널 문구
  panelInfo(id) {
    const n = NODE_BY_ID[id];
    if (!n) return null;
    const owned = this.game.state.owned.indexOf(n.id) >= 0;
    const unlocked = isUnlocked(n, this.game.state.owned);
    const check = canBuy(n, this.game.state.owned, this.game.state.mana);
    return {
      node: n,
      owned,
      unlocked,
      affordable: this.game.state.mana >= nodeCost(n),
      canBuy: check.ok,
      reason: check.reason,
      branch: BRANCHES[n.branch],
      gear: n.effects && n.effects.gearLevel ? EQUIPMENT_BY_LEVEL[n.effects.gearLevel] : null,
      effect: this.effectText(n),
      cost: nodeCost(n)
    };
  }

  effectText(n) {
    const e = n.effects || {};
    const out = [];
    for (const k of Object.keys(e)) {
      if (EFFECT_LABEL[k]) out.push(EFFECT_LABEL[k](e[k]));
    }
    return out.join(' · ');
  }

  buySelected() {
    if (!this.selected) return null;
    const res = this.game.purchase(this.selected);
    if (this.hooks.onBuy) this.hooks.onBuy(res, this.selected);
    if (res.ok) this.flash = { id: this.selected, t: 0 };
    return res;
  }

  update(dt) { this.time += dt; }

  draw(dt) {
    const ctx = this.ctx;
    if (!ctx) return;
    const d = Math.min(0.05, dt || 0.016);
    this.time += d;
    const owned = new Set(this.game.state.owned);
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    // 우주 배경
    const bg = ctx.createRadialGradient(this.w * 0.5, this.h * 0.45, 40, this.w * 0.5, this.h * 0.45, Math.max(this.w, this.h) * 0.8);
    bg.addColorStop(0, 'rgba(72,52,34,.45)');
    bg.addColorStop(0.6, 'rgba(30,22,16,.35)');
    bg.addColorStop(1, 'rgba(12,9,7,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.w, this.h);
    for (const st of this.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 1.4 + st.p));
      ctx.globalAlpha = tw * 0.55;
      ctx.fillStyle = '#f6e7c8';
      ctx.beginPath();
      ctx.arc(st.x * this.w, st.y * this.h, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.drawLinks(ctx, owned);
    this.drawNodes(ctx, owned);
    ctx.restore();
  }

  linkCurve(a, b) {
    const p0 = this.toScreen(this.wx(a), this.wy(a));
    const p1 = this.toScreen(this.wx(b), this.wy(b));
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(46, len * 0.14);
    return { p0, p1, cx: mx - (dy / len) * bend, cy: my + (dx / len) * bend };
  }

  drawLinks(ctx, owned) {
    for (const l of LINKS) {
      const a = NODE_BY_ID[l.from];
      const b = NODE_BY_ID[l.to];
      if (!a || !b) continue;
      const { p0, p1, cx, cy } = this.linkCurve(a, b);
      const bothOwned = owned.has(a.id) && owned.has(b.id);
      const available = owned.has(a.id) && !owned.has(b.id);
      const color = BRANCHES[b.branch].color;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(cx, cy, p1.x, p1.y);
      if (bothOwned) {
        ctx.strokeStyle = hexA(color, 0.55);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // 흐르는 빛 입자
        const t = (this.time * 0.32 + (a.tier * 0.13)) % 1;
        const px = qbez(p0.x, cx, p1.x, t);
        const py = qbez(p0.y, cy, p1.y, t);
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = hexA(color, 0.95);
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else if (available) {
        const pulse = 0.35 + 0.2 * Math.sin(this.time * 2.4);
        ctx.strokeStyle = hexA(color, pulse);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 7]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = 'rgba(217,180,121,.10)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 7]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  drawNodes(ctx, owned) {
    const mana = this.game.state.mana;
    for (const n of NODES) {
      const p = this.toScreen(this.wx(n), this.wy(n));
      if (p.x < -60 || p.x > this.w + 60 || p.y < -60 || p.y > this.h + 60) continue;
      const branch = BRANCHES[n.branch];
      const isOwned = owned.has(n.id);
      const unlocked = isUnlocked(n, this.game.state.owned);
      const price = nodeCost(n);
      const affordable = mana >= price;
      const isSel = this.selected === n.id;
      const isHover = this.hover === n.id;
      const r = n.id === 'core_seed' ? 16 : Math.max(11, Math.min(20, 17 * this.cam.zoom * 1.5));

      // 잠금/해금 가능/해금됨
      let glow = 0;
      if (isOwned) glow = 0.9;
      else if (unlocked) glow = affordable ? 0.55 + 0.25 * Math.sin(this.time * 2.6) : 0.3;

      if (glow > 0) {
        const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, r * 3.4);
        g.addColorStop(0, hexA(branch.color, 0.35 * glow));
        g.addColorStop(1, hexA(branch.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 본체
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (isOwned) {
        const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.4, 1, p.x, p.y, r);
        g.addColorStop(0, '#fffdf6');
        g.addColorStop(0.35, branch.color);
        g.addColorStop(1, shadeHex(branch.color, -0.45));
        ctx.fillStyle = g;
      } else if (unlocked) {
        ctx.fillStyle = affordable ? hexA(branch.color, 0.28) : 'rgba(255,255,255,.07)';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.035)';
      }
      ctx.fill();

      // 테두리
      ctx.lineWidth = isOwned ? 2.4 : 1.4;
      ctx.strokeStyle = isOwned
        ? branch.color
        : unlocked
          ? hexA(branch.color, affordable ? 0.9 : 0.4)
          : 'rgba(255,255,255,.16)';
      ctx.stroke();

      // 아이콘
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${isOwned ? 15 : 14}px "Apple Symbols", "Segoe UI Symbol", system-ui, sans-serif`;
      ctx.fillStyle = isOwned ? '#2a1e14' : unlocked ? hexA(branch.color, 0.95) : 'rgba(255,255,255,.35)';
      ctx.fillText(n.icon || '✦', p.x, p.y + 0.5);

      // 이름 — 두 줄 레인은 위/아래로 번갈아 붙여 라벨 겹침을 없앤다.
      const below = n.id === 'core_seed' ? false : (n.row || 0) === 1;
      const nameY = below ? p.y + r + 14 : p.y - r - 10;
      const costY = below ? nameY + 12 : nameY - 12;
      // 이름과 가격 — 해금된 노드는 가격을 다시 쓰지 않는다
      ctx.font = `${isOwned ? 600 : 500} ${10}px "IBM Plex Sans KR", system-ui, sans-serif`;
      ctx.fillStyle = isOwned ? '#fff6df' : unlocked ? 'rgba(240,234,255,.88)' : 'rgba(255,255,255,.32)';
      ctx.fillText(n.name, p.x, nameY);

      if (!isOwned && price > 0) {
        ctx.font = `600 9.5px "IBM Plex Sans KR", system-ui, sans-serif`;
        ctx.fillStyle = unlocked && affordable ? '#ffd75e' : 'rgba(255,255,255,.3)';
        ctx.fillText('✦ ' + fmt(price), p.x, costY);
      }

      if (isSel || isHover) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 7 + (isSel ? Math.sin(this.time * 4) * 1.5 : 0), 0, Math.PI * 2);
        ctx.strokeStyle = isSel ? '#ffd75e' : 'rgba(255,255,255,.4)';
        ctx.lineWidth = isSel ? 2 : 1.2;
        ctx.stroke();
        if (isSel) {
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + this.time * 0.6;
            ctx.moveTo(p.x + Math.cos(a) * (r + 12), p.y + Math.sin(a) * (r + 12));
            ctx.lineTo(p.x + Math.cos(a) * (r + 18), p.y + Math.sin(a) * (r + 18));
          }
          ctx.strokeStyle = 'rgba(255,215,94,.8)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      if (this.flash && this.flash.id === n.id) {
        this.flash.t += 0.016;
        const k = this.flash.t / 0.7;
        if (k < 1) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 10 + k * 60, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(branch.color, 1 - k);
          ctx.lineWidth = 3 * (1 - k);
          ctx.stroke();
        } else this.flash = null;
      }
    }
    ctx.textBaseline = 'alphabetic';
  }
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function shadeHex(hex, amt) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const ch = (i) => {
    let v = parseInt(n.slice(i, i + 2), 16);
    v = amt >= 0 ? v + (255 - v) * amt : v * (1 + amt);
    return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  };
  return '#' + ch(0) + ch(2) + ch(4);
}

function qbez(a, b, c, t) {
  const v = 1 - t;
  return v * v * a + 2 * v * t * b + t * t * c;
}
