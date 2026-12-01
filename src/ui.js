// 쓱싹 분류대 — PC edition DOM interface (v8).
// A minimal top HUD, a bright table, and one dedicated upgrade window with
// exactly three tabs: 장비 / 장치 / 강화. Nothing else floats over the table.

import {
  STAGES, GEAR, DEVICES, UPGRADES, UPGRADE_TIERS, TIER_LABEL, BLOWER, MATERIALS,
  PRESTIGE, PRESTIGE_PERKS, MASTER_RANKS, SKILL, ACHIEVEMENTS, CHAIN, fmt, t
} from './config.js?v=20261202v12b';
import { fmtClock } from './game.js?v=20261202v12b';
import { ICON_SRC, GEAR_SRC, DEVICE_SRC, PLAQUE_SRC } from './assets.js?v=20261202v12b';
import { drawMiniPlate } from './plates.js?v=20261202v12b';

const el = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function playTime(ms) {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h) return h + '시간 ' + m + '분';
  if (m) return m + '분 ' + (s % 60) + '초';
  return s + '초';
}

const ICON_GLYPH = {
  coin: '₩', tap: '◉', wax: '⋯', batch: '▦', gold: '✦', combo: '»', tray: '◫', bin: '⌫',
  fever: '★', basket: '▤', air: '≋', gate: '⊟', spark: '✳', pour: '⌄', wave: '≈',
  sun: '☀', loupe: '◍', rail: '≡', gem: '◆', core: '❖', seal: '✧',
  hand: '✋', grab: '✌', sweep: '⌒',
  // v9 송풍기 강화
  breeze: '≋', xdist: '→', ywidth: '⋁', move: '✥',
  brush: '⌇', magnet: '⊚', wedge: '∨', vortex: '◎', flick: '↯', wind: '≈', robot: '⚙',
  // v12 규칙을 바꾸는 강화 — 그림 없이 글리프로만
  pick: '◍', shock: '⌁', reson: '◎', rush: '☀'
};

const SHORT_DEV = { blower: { kr: '송풍', en: 'AIR' }, vibrator: { kr: '진동', en: 'VIBE' }, magnet: { kr: '자석', en: 'MAG' }, robot: { kr: '로봇', en: 'BOT' } };

// 아이콘 타일 하나. 긴 설명은 타일이 아니라 호버 툴팁에만 산다.
function tileArt(src, glyph) {
  if (src) {
    return '<span class="t-art"><img class="t-img" src="' + src + '" alt="" loading="lazy" />' +
      '<i class="t-glyph">' + glyph + '</i></span>';
  }
  return '<span class="t-art"><i class="t-glyph on">' + glyph + '</i></span>';
}

function pips(lv, max) {
  let s = '<span class="t-pips">';
  const n = Math.min(8, max);
  for (let i = 0; i < n; i++) s += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
  if (max > 8) s += '<em>' + lv + '/' + max + '</em>';
  return s + '</span>';
}

// 강화 수치를 사람이 읽는 형태로: 배율 / 퍼센트 / 픽셀 / 단계 / 켜짐·꺼짐
function fmtUpVal(u, v, L) {
  if (v == null) return '—';
  if (u.max <= 1) return v ? (L === 'kr' ? '해금' : 'ON') : (L === 'kr' ? '잠금' : 'OFF');
  if (u.id === 'payout') return '+' + Math.round(v * 100) + '%';
  if (u.id === 'comboKeep') return '+' + Math.round((v - 1) * 100) + '%';
  if (u.group === 'pinchCap') return (v ? '+' + v + (L === 'kr' ? '알' : '') : (L === 'kr' ? '기본' : 'base'));
  if (u.group === 'reach') return '×' + (Math.round(v * 100) / 100);
  if (u.id === 'zoneMagnet') return Math.round(v) + 'px';
  if (u.values.every((x) => Number.isInteger(x)) && Math.max.apply(null, u.values) <= 3) {
    return 'Lv ' + v;
  }
  if (v <= 4) return '×' + (Math.round(v * 100) / 100);
  return String(Math.round(v));
}

function shortName(u, L) {
  const n = u.name[L] || u.name.kr;
  return n.replace(/ 강화$/, '').replace(/\s*\/\s*.*$/, '');
}

// ─────────────────────────────────────────────────────────────────────────────
// v10.5: 첫 안내 — 1항목 = 1페이지. 페이지마다 미니 Canvas 데모가 실제 조작을
//         그대로 보여 준다 (젓가락이 집고, 쓸고, 벌리고, 버리고, 정산한다).
// ─────────────────────────────────────────────────────────────────────────────
const IW = 376, IH = 152;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg01 = (p, a, b) => clamp01((p - a) / (b - a));
const easeIO = (v) => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);
const mix = (a, b, t) => a + (b - a) * t;
const FONT = '"Pretendard", system-ui, -apple-system, sans-serif';

function iiRect(g, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

function iiWood(g) {
  const lg = g.createLinearGradient(0, 0, 0, IH);
  lg.addColorStop(0, '#e4c9a2');
  lg.addColorStop(1, '#cbaa80');
  g.fillStyle = lg;
  g.fillRect(0, 0, IW, IH);
  g.save();
  g.globalAlpha = 0.14;
  g.strokeStyle = '#8a6335';
  g.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const y = 10 + i * 21;
    g.beginPath();
    g.moveTo(-8, y);
    for (let x = 0; x <= IW + 8; x += 48) g.quadraticCurveTo(x + 24, y - 3 + (i % 3) * 2, x + 48, y);
    g.stroke();
  }
  g.restore();
}

function iiGrain(g, x, y, kind, s, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot || 0);
  if (kind === 'rice') {
    g.fillStyle = 'rgba(120,92,58,0.16)';
    g.beginPath(); g.ellipse(0.8, 1.8, 8.6 * s, 3.4 * s, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fdfaf1';
    g.beginPath(); g.ellipse(0, 0, 8.2 * s, 3.0 * s, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(150,124,86,0.32)';
    g.lineWidth = 0.7;
    g.stroke();
  } else if (kind === 'burnt') {
    g.fillStyle = 'rgba(60,40,20,0.18)';
    g.beginPath(); g.arc(0.6, 1.8, 6.2 * s, 0, Math.PI * 2); g.fill();
    const rg = g.createRadialGradient(-1.2 * s, -1.4 * s, 0.4 * s, 0, 0, 6.0 * s);
    rg.addColorStop(0, '#6b5340');
    rg.addColorStop(1, '#3a2a1d');
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, 5.8 * s, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = 'rgba(120,70,20,0.16)';
    g.beginPath(); g.arc(0.8, 2.0, 6.2 * s, 0, Math.PI * 2); g.fill();
    const rg = g.createRadialGradient(-1.7 * s, -1.9 * s, 0.5 * s, 0, 0, 6.2 * s);
    rg.addColorStop(0, '#e8a860');
    rg.addColorStop(0.65, '#cf8339');
    rg.addColorStop(1, '#b2621f');
    g.fillStyle = rg;
    g.beginPath(); g.arc(0, 0, 5.7 * s, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function iiStick(g, tx, ty, bx, by, wTip, wTop, tone) {
  const dx = bx - tx, dy = by - ty;
  const L = Math.hypot(dx, dy) || 1;
  const px = -dy / L, py = dx / L;
  g.beginPath();
  g.moveTo(tx + px * wTip * 0.5, ty + py * wTip * 0.5);
  g.lineTo(bx + px * wTop * 0.5, by + py * wTop * 0.5);
  g.lineTo(bx - px * wTop * 0.5, by - py * wTop * 0.5);
  g.lineTo(tx - px * wTip * 0.5, ty - py * wTip * 0.5);
  g.closePath();
  g.fillStyle = tone;
  g.fill();
  g.strokeStyle = 'rgba(255,246,228,0.55)';
  g.lineWidth = 0.6;
  g.stroke();
}

// 젓가락 한 쌍: (x,y)는 집게 끝 중심, gap은 벌림, ang은 자루 각도
function iiSticks(g, x, y, gap, ang) {
  const len = 74;
  const dx = Math.sin(ang), dy = -Math.cos(ang);
  const bx = x - dx * len, by = y - dy * len;
  const px = -dy, py = dx;
  g.save();
  g.globalAlpha = 0.12;
  g.fillStyle = '#5b3f22';
  g.beginPath();
  g.ellipse(x + 2, y + 6, 9 + gap * 0.18, 3.4, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  for (const s of [-1, 1]) {
    const ox = px * gap * 0.5 * s, oy = py * gap * 0.5 * s;
    iiStick(g, x + ox, y + oy, bx + ox * 0.3, by + oy * 0.3, 2.4, 5.8, s < 0 ? '#d2a878' : '#b7854f');
  }
  g.fillStyle = 'rgba(255,250,232,0.92)';
  g.beginPath(); g.arc(x, y, 1.7, 0, Math.PI * 2); g.fill();
}

// v10.5: 안내 데모의 좌우 트레이도 본편과 같은 접시로 그린다
function iiTray(g, x, y, w, h, label) {
  g.save();
  drawMiniPlate(g, x, y + 12, w, h - 16, 's1');
  g.fillStyle = 'rgba(30,48,58,0.92)';
  g.font = '700 8.5px ' + FONT;
  g.textAlign = 'center';
  g.fillText(label, x + w / 2, y + 9);
  g.restore();
}

function iiBin(g, x, y, w, h, flash) {
  g.save();
  iiRect(g, x, y, w, h, 6);
  g.fillStyle = flash ? '#6a5030' : '#4e3d2c';
  g.fill();
  g.strokeStyle = flash ? 'rgba(255,226,150,0.95)' : 'rgba(255,236,205,0.45)';
  g.lineWidth = flash ? 2 : 1;
  g.stroke();
  g.save();
  g.beginPath();
  iiRect(g, x + 2, y + 2, w - 4, h - 4, 5);
  g.clip();
  g.strokeStyle = 'rgba(255,240,214,0.14)';
  g.lineWidth = 1;
  for (let i = -h; i < w; i += 7) {
    g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.stroke();
  }
  g.restore();
  g.fillStyle = 'rgba(255,244,222,0.95)';
  g.font = '800 9.5px ' + FONT;
  g.textAlign = 'center';
  g.fillText('폐기', x + w / 2, y + h / 2 + 3.4);
  g.restore();
}

function iiTag(g, x, y, text, on) {
  g.save();
  g.font = '700 9px ' + FONT;
  const w = g.measureText(text).width + 14;
  iiRect(g, x - w / 2, y - 9, w, 18, 9);
  g.fillStyle = on ? '#fff6e2' : 'rgba(255,252,244,0.72)';
  g.fill();
  g.strokeStyle = on ? 'rgba(196,142,58,0.9)' : 'rgba(178,146,104,0.5)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = on ? '#8a5410' : '#8a6a44';
  g.textAlign = 'center';
  g.fillText(text, x, y + 3.2);
  g.restore();
}

function iiKey(g, x, y, label, press) {
  g.save();
  g.font = '700 9px ' + FONT;
  const w = Math.max(34, g.measureText(label).width + 16);
  const dy = press * 2.2;
  iiRect(g, x - w / 2, y - 9 + dy, w, 18, 5);
  g.fillStyle = press > 0.5 ? '#eddcc2' : '#fdf7ec';
  g.fill();
  g.strokeStyle = press > 0.5 ? 'rgba(196,142,58,0.95)' : '#d6bd9b';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#6d5233';
  g.textAlign = 'center';
  g.fillText(label, x, y + 3.2 + dy);
  g.restore();
}

// 옅은 집기 반경 점선 (게임 본편 링과 같은 결)
function iiRadius(g, x, y, R) {
  g.save();
  g.setLineDash([5, 4]);
  g.strokeStyle = 'rgba(56,32,10,0.55)';
  g.lineWidth = 3.4;
  g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,250,226,0.95)';
  g.lineWidth = 1.6;
  g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.restore();
}

// ── 데모 1: 좌클릭으로 집어 트레이에 놓기 ─────────────────────────────────
function demoPick(g, p) {
  iiWood(g);
  iiTray(g, 10, 32, 80, 106, '렌틸콩');
  iiTray(g, 286, 32, 80, 106, '백미');
  const rest = [[138,60, 'r'], [120,86, 'l'], [150,112, 'l'], [196,54, 'r'], [214,82, 'r'], [190,122, 'r'], [228,104, 'l'], [160,132, 'l']];
  for (const r of rest) iiGrain(g, r[0], r[1], r[2], 1, r[0] * 0.7);
  const tx = 170, ty = 102;
  const start = [104, 28], over = [318, 84];
  let x = start[0], y = start[1], gap = 24, held = false, inTray = false;
  if (p < 0.20) {
    const k = easeIO(seg01(p, 0.03, 0.20));
    x = mix(start[0], tx, k); y = mix(start[1], ty - 6, k);
  } else if (p < 0.32) {
    x = tx; y = ty - 6;
    gap = mix(24, 7, easeIO(seg01(p, 0.20, 0.30)));
    held = p >= 0.28;
    gap = held ? 7 : gap;
  } else if (p < 0.48) {
    x = tx; y = mix(ty - 6, 44, easeIO(seg01(p, 0.32, 0.48)));
    gap = 7; held = true;
  } else if (p < 0.74) {
    const k = easeIO(seg01(p, 0.48, 0.74));
    x = mix(tx, over[0], k); y = mix(44, 66, k);
    gap = 7; held = true;
  } else if (p < 0.86) {
    const k = seg01(p, 0.76, 0.86);
    x = over[0]; y = 66 + k * 10;
    gap = mix(7, 26, easeIO(k));
    held = p < 0.81;
    inTray = p >= 0.81;
  } else {
    const k = easeIO(seg01(p, 0.86, 1));
    x = mix(over[0], start[0], k); y = mix(76, start[1], k);
    gap = mix(26, 24, k);
  }
  // 클릭 물결 + 집는 순간 표시
  const rp = seg01(p, 0.16, 0.38);
  if (rp > 0 && rp < 1) {
    g.save();
    g.globalAlpha = (1 - rp) * 0.55;
    g.strokeStyle = '#fffaea';
    g.lineWidth = 2;
    g.beginPath(); g.arc(tx, ty, 5 + rp * 20, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  if (!held && !inTray) iiGrain(g, tx, ty, 'l', 1, 0.25);
  if (inTray) iiGrain(g, 300, 104, 'l', 1, 0.4);
  if (held) iiGrain(g, x, y - 3, 'l', 1, 0.25);
  iiSticks(g, x, y, gap, 0);
  const pp = seg01(p, 0.81, 1);
  if (pp > 0 && pp < 1) {
    g.save();
    g.globalAlpha = 1 - pp;
    g.fillStyle = '#7a4d18';
    g.font = '700 12px ' + FONT;
    g.textAlign = 'center';
    g.fillText('+1', 340, 72 - pp * 14);
    g.restore();
  }
}

// ── 데모 2: 우클릭 드래그로 쓸어 밀기 ─────────────────────────────────────
function demoSweep(g, p) {
  iiWood(g);
  iiTray(g, 10, 32, 66, 106, '렌틸콩');
  iiTray(g, 300, 32, 66, 106, '백미');
  const base = [[168, 58], [186, 78], [158, 94], [198, 102], [176, 118], [208, 66], [150, 70], [214, 90], [184, 132], [166, 46], [222, 78], [202, 120], [146, 116], [192, 44]];
  const k = easeIO(seg01(p, 0.12, 0.70));
  for (let i = 0; i < base.length; i++) {
    const bx = base[i][0], by = base[i][1];
    const push = k * (34 + (i % 4) * 6);
    const wob = Math.sin(p * Math.PI * 4 + i) * 1.8;
    iiGrain(g, bx - push + wob, by + Math.sin(p * Math.PI * 2 + i) * 1.2,
      i % 2 ? 'r' : 'l', 1, bx * 0.5 + k * 1.6 + (i % 3));
  }
  const sx = mix(272, 100, easeIO(seg01(p, 0.08, 0.74)));
  const sy = 84;
  if (p > 0.10 && p < 0.76) {
    g.save();
    g.globalAlpha = 0.30 * (1 - Math.abs(p - 0.4) * 1.2);
    g.strokeStyle = '#fff6e2';
    g.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(sx + 18 + i * 6, sy - 10 + i * 9);
      g.lineTo(sx + 44 + i * 6, sy - 10 + i * 9);
      g.stroke();
    }
    g.restore();
  }
  iiSticks(g, sx, sy, 20, -0.20);
}

// ── 데모 3: 휠로 각도, Shift+휠로 벌림 ────────────────────────────────────
function demoAngle(g, p) {
  iiWood(g);
  const grains = [[138, 44, 'l'], [206, 52, 'r'], [131, 108, 'r'], [214, 112, 'l'], [122, 76, 'l']];
  for (const r of grains) iiGrain(g, r[0], r[1], r[2], 1, r[0]);
  const ang = Math.sin(p * Math.PI * 2) * 0.32;
  const gap = 12 + (0.5 - 0.5 * Math.cos(p * Math.PI * 2)) * 26;
  iiRadius(g, 172, 78, 9 + gap * 0.82);
  iiSticks(g, 172, 78, gap, ang);
  // 휠 아이콘: 돌아가는 화살표
  g.save();
  g.translate(252, 62);
  g.globalAlpha = 0.85;
  g.rotate(p * Math.PI * 2);
  g.strokeStyle = '#7a5a34';
  g.lineWidth = 1.8;
  g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 1.25); g.stroke();
  g.beginPath(); g.moveTo(-9.5, -1.5); g.lineTo(-5, -5.5); g.moveTo(-9.5, -1.5); g.lineTo(-13.5, -4); g.stroke();
  g.restore();
  iiTag(g, 252, 86, '휠', true);
  // 벌림 화살표
  const fa = 0.5 + 0.5 * Math.sin(p * Math.PI * 2);
  g.save();
  g.globalAlpha = 0.30 + fa * 0.5;
  g.strokeStyle = '#7a4d18';
  g.lineWidth = 1.6;
  const y = 112;
  g.beginPath(); g.moveTo(172 - 7, y); g.lineTo(172 - gap * 0.5 - 5, y); g.stroke();
  g.beginPath(); g.moveTo(172 + 7, y); g.lineTo(172 + gap * 0.5 + 5, y); g.stroke();
  g.beginPath(); g.moveTo(172 - gap * 0.5 - 5, y); g.lineTo(172 - gap * 0.5 - 9, y - 2.4); g.stroke();
  g.beginPath(); g.moveTo(172 + gap * 0.5 + 5, y); g.lineTo(172 + gap * 0.5 + 9, y - 2.4); g.stroke();
  g.restore();
  iiTag(g, 90, 134, 'Shift+휠 · 벌림', true);
}
// ── 데모 4: 불량 알갱이는 폐기함으로 ─────────────────────────────────────
function demoBin(g, p) {
  iiWood(g);
  iiTray(g, 8, 24, 74, 82, '렌틸콩');
  iiTray(g, 294, 24, 74, 82, '백미');
  for (const r of [[126, 44, 'l'], [246, 48, 'r'], [138, 68, 'burnt'], [232, 74, 'r'], [118, 86, 'l'], [256, 92, 'r'], [150, 92, 'burnt']]) {
    iiGrain(g, r[0], r[1], r[2], 1, r[0]);
  }
  const tx = 190, ty = 56;
  const binX = 148, binY = 116, binW = 80, binH = 22;
  const start = [110, 16], over = [188, 96];
  let x = start[0], y = start[1], gap = 24, held = false, drop = 0;
  if (p < 0.20) {
    const k = easeIO(seg01(p, 0.03, 0.20));
    x = mix(start[0], tx, k); y = mix(start[1], ty - 6, k);
  } else if (p < 0.34) {
    x = tx; y = ty - 6; gap = mix(24, 8, easeIO(seg01(p, 0.20, 0.31))); held = p >= 0.30;
  } else if (p < 0.52) {
    x = tx; y = mix(ty - 6, 34, easeIO(seg01(p, 0.34, 0.52))); gap = 8; held = true;
  } else if (p < 0.80) {
    const k = easeIO(seg01(p, 0.52, 0.80));
    x = mix(tx, over[0], k); y = mix(34, over[1] - 40, k); gap = 8; held = true;
  } else if (p < 0.90) {
    const k = seg01(p, 0.82, 0.90);
    x = over[0]; y = over[1] - 40 + k * 34; gap = mix(8, 26, easeIO(k));
    held = p < 0.86; drop = p >= 0.86 ? k : 0;
  } else {
    const k = easeIO(seg01(p, 0.90, 1));
    x = mix(over[0], start[0], k); y = mix(over[1] - 6, start[1], k); gap = mix(26, 24, k);
  }
  iiBin(g, binX, binY, binW, binH, drop > 0 && drop < 0.5);
  if (!held) iiGrain(g, tx, ty, 'burnt', 1, 0.3);
  if (held) iiGrain(g, x, y - 3, 'burnt', 1, 0.2);
  iiSticks(g, x, y, gap, 0);
  // 떨어지는 불량 알갱이 + 연기
  const fp = seg01(p, 0.86, 1);
  if (fp > 0 && fp < 1) {
    iiGrain(g, 188, mix(over[1] - 8, binY + 8, Math.min(1, fp * 2.2)), 'burnt', 1, fp * 2);
    g.save();
    g.globalAlpha = 0.35 * (1 - fp);
    g.fillStyle = '#6b5340';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(188 + (i - 1) * 9, binY - 4 - fp * 18, 5 + fp * 6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  const bp = seg01(p, 0.88, 1);
  if (bp > 0 && bp < 1) {
    g.save();
    g.globalAlpha = 1 - bp;
    g.fillStyle = '#8a5410';
    g.font = '700 11px ' + FONT;
    g.textAlign = 'center';
    g.fillText('보너스 +', 188, binY - 12 - bp * 12);
    g.restore();
  }
}

// ── 데모 5: Enter 정산 · Tab 업그레이드 ──────────────────────────────────
function demoCash(g, p) {
  iiWood(g);
  iiTray(g, 8, 22, 66, 84, '분류 완료');
  for (let i = 0; i < 4; i++) iiGrain(g, 24 + (i % 2) * 16 + 6, 52 + Math.floor(i / 2) * 18, i % 2 ? 'r' : 'l', 0.9, i);
  const k = easeIO(seg01(p, 0.10, 0.52));
  const amount = Math.round(k * 12400);
  // 정산 영수증
  iiRect(g, 86, 16, 146, 62, 9);
  g.fillStyle = 'rgba(255,253,247,0.95)';
  g.fill();
  g.strokeStyle = 'rgba(190,157,116,0.8)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#9a7a54';
  g.font = '700 8px ' + FONT;
  g.textAlign = 'left';
  g.fillText('정산 금액', 98, 32);
  g.fillStyle = '#4a3418';
  g.font = '700 17px ' + FONT;
  g.fillText('₩ ' + amount.toLocaleString('en-US'), 98, 55);
  g.fillStyle = '#9a7a54';
  g.font = '600 7.5px ' + FONT;
  g.fillText('등급 S · 연속 정산 유지', 98, 70);
  // 튀어오르는 동전
  for (let i = 0; i < 5; i++) {
    const cp = seg01(p, 0.08 + i * 0.05, 0.46 + i * 0.05);
    if (cp > 0 && cp < 1) {
      const cx = 72 + i * 8, cy = 84 - cp * 38;
      g.save();
      g.globalAlpha = 1 - cp * 0.7;
      g.fillStyle = '#e8b64c';
      g.beginPath(); g.arc(cx, cy, 4.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#b98724';
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();
    }
  }
  // 업그레이드 창 (Tab)
  const u = easeIO(seg01(p, 0.58, 0.90));
  if (u > 0) {
    g.save();
    g.globalAlpha = 0.35 + u * 0.65;
    const cx = 246, cy = mix(110, 14, u);
    iiRect(g, cx, cy, 118, 88, 9);
    g.fillStyle = 'rgba(255,252,244,0.98)';
    g.fill();
    g.strokeStyle = 'rgba(196,142,58,0.85)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = '#6d5233';
    g.font = '800 8.5px ' + FONT;
    g.textAlign = 'left';
    g.fillText('업그레이드', cx + 9, cy + 15);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i === 0 ? 'rgba(196,142,58,0.24)' : 'rgba(120,96,64,0.12)';
      iiRect(g, cx + 8, cy + 22 + i * 20, 102, 16, 4);
      g.fill();
      g.fillStyle = '#8a6a44';
      g.font = '700 7.5px ' + FONT;
      g.fillText(i === 0 ? '▲ 손끝 감각' : i === 1 ? '▲ 집기 반경' : '▲ 정산 팁', cx + 13, cy + 33 + i * 20);
    }
    g.restore();
  }
  const press1 = Math.max(0, 1 - Math.abs(seg01(p, 0.14, 0.30) - 0.5) * 2);
  const press2 = Math.max(0, 1 - Math.abs(seg01(p, 0.60, 0.76) - 0.5) * 2);
  iiKey(g, 122, 126, 'Enter · 정산', press1);
  iiKey(g, 300, 126, 'Tab · 업그레이드', press2);
}

const INTRO_PERIOD = { pick: 4.2, sweep: 3.6, angle: 3.6, bin: 4.4, cash: 4.6 };
function drawIntroDemo(g, key, t) {
  if (!g) return;
  const P = INTRO_PERIOD[key] || 4;
  const p = ((t % P) + P) % P / P;
  g.clearRect(0, 0, IW, IH);
  g.save();
  if (key === 'sweep') demoSweep(g, p);
  else if (key === 'angle') demoAngle(g, p);
  else if (key === 'bin') demoBin(g, p);
  else if (key === 'cash') demoCash(g, p);
  else demoPick(g, p);
  g.restore();
}

const INTRO_PAGES = {
  kr: [
    { demo: 'pick', key: '좌클릭', title: '집어서 접시에 놓기',
      line: '좌클릭으로 알갱이를 집어 왼쪽 렌틸콩 · 오른쪽 백미 접시에 놓습니다. 여러 알이 집히면 가까운 것부터 담깁니다.' },
    { demo: 'sweep', key: '우클릭 드래그', title: '쓸어서 정리하기',
      line: '우클릭 드래그는 테이블을 쓸어 무더기를 몰고 다닙니다. 접시에는 테두리 턱이 있어 쓸어 넣을 수는 없습니다 — 담을 때는 반드시 집어서.' },
    { demo: 'angle', key: '휠 · Shift+휠', title: '각도와 벌림 맞추기',
      line: '휠로 자루 각도를 돌리고, Shift+휠로 집게를 벌려 집기 반경을 맞춥니다.' },
    { demo: 'bin', key: '불량 알갱이', title: '까맣게 탄 알갱이는 폐기함으로',
      line: '가운데 아래 폐기함에 버리면 오분류 없이 정산되어 보너스가 붙습니다. 핀셋은 집기만 해도 분쇄합니다.' },
    { demo: 'cash', key: '콤보 · 변이 알갱이', title: '정확히 담으면 체인이 쌓인다',
      line: '제 접시에 정확히 담을 때마다 체인이 쌓여 정산 배율이 오르고 피버가 찹니다. 공명 알갱이(청록)는 주변 같은 종류를 끌어오고, 원석 덩어리(금테)는 쓸기 힘으로 깨면 파편이 터집니다.' },
    { demo: 'cash', key: 'Space · Enter · Tab', title: '파동으로 정리하고 정산하기',
      line: 'Space 진공 정렬 파동은 알갱이를 각자의 접시로 밀어 넣습니다. Enter로 정산, Tab으로 업그레이드 창.' }
  ],
  en: [
    { demo: 'pick', key: 'Left click', title: 'Pick and place',
      line: 'Left-click pinches grains into the lentil or rice tray; a multi-grain pinch takes the nearest ones first.' },
    { demo: 'sweep', key: 'Right-drag', title: 'Sweep to tidy up',
      line: 'Right-drag shoves piles around the table. Trays have a raised lip, so you cannot sweep grains in — pinch and place them.' },
    { demo: 'angle', key: 'Wheel · Shift+wheel', title: 'Set the angle and spread',
      line: 'The wheel turns the stem; Shift+wheel opens the jaws to set the pickup radius.' },
    { demo: 'bin', key: 'Defects', title: 'Bin the burnt grains',
      line: 'Drop burnt grains in the bin for a clean cash-in bonus. Tweezers crush them on a single pinch.' },
    { demo: 'cash', key: 'Chain · Mutants', title: 'Accurate drops build a chain',
      line: 'Every correct placement extends the chain for a bigger payout and fever charge. A resonant grain (teal) drags its neighbours in; a gem cluster (gold rim) bursts when hit with enough sweep force.' },
    { demo: 'cash', key: 'Space · Enter · Tab', title: 'Wave, cash in, upgrade',
      line: 'Space fires the sort wave that pushes every grain toward its tray. Enter cashes in; Tab opens the upgrade window.' }
  ]
};

export class UI {
  constructor(game) {
    this.game = game;
    this.lang = 'kr';
    this.panelOpen = false;
    this.upTab = 'upgrade';
    this.$modalOpen = false;
    this.$ = {
      money: el('money'),
      stageNum: el('stageNum'),
      stageName: el('stageName'),
      stageGoal: el('stageGoal'),
      left: el('leftGrains'),
      batchLabel: el('batchLabel'),
      batchFill: el('batchFill'),
      cash: el('btnCash'),
      cashAmt: el('cashAmt'),
      cashTag: el('cashTag'),
      auto: el('autoCash'),
      mechChips: el('mechChips'),
      toasts: el('toasts'),
      achToast: el('achToast'),
      modal: el('modalRoot'),
      title: el('titleScreen'),
      startBtn: el('btnStart'),
      contBtn: el('btnContinue'),
      btnPanel: el('btnPanel'),
      btnSound: el('btnSound'),
      btnSettings: el('btnSettings'),
      btnStage: el('stageChip'),
      newGame: el('btnNewGame'),
      seed: el('seedLabel'),
      cashGap: el('cashGap'),
      fps: el('fps'),
      app: el('app'),
      master: el('btnMaster'),
      masterRank: el('masterRankName'),
      masterSeals: el('masterSeals'),
      masterReady: el('masterReady')
    };
    this.bind();
  }

  bind() {
    const g = this.game;
    const $ = this.$;
    $.startBtn.addEventListener('click', () => this.startFromTitle());
    $.contBtn.addEventListener('click', () => this.startFromTitle());
    if ($.newGame) $.newGame.addEventListener('click', () => this.newGameFromTitle());
    $.btnPanel.addEventListener('click', () => this.togglePanel());
    $.btnSound.addEventListener('click', () => {
      g.state.muted = !g.state.muted;
      g.audio.setMuted(g.state.muted);
      this.syncSound();
      g.save();
    });
    $.btnSettings.addEventListener('click', () => this.openSettings());
    $.btnStage.addEventListener('click', () => this.openStages());
    if ($.master) $.master.addEventListener('click', () => this.openPrestige());
    $.auto.addEventListener('change', () => {
      g.state.auto = $.auto.checked;
      this.toast(t(this.lang, g.state.auto ? 'autoOn' : 'autoOff'));
      g.save();
    });
    $.cash.addEventListener('click', () => g.cashIn(false));
    if ($.cashGap) $.cashGap.addEventListener('click', () => this.openCashInfo());
  }

  startFromTitle() {
    this.audioResume();
    this.game.start();
    const title = this.$.title;
    title.classList.add('gone');
    setTimeout(() => title.classList.add('hidden'), 620);
    this.$.startBtn.blur();
    this.$.contBtn.blur();
    if (this.$.newGame) this.$.newGame.blur();
    this.syncAll();
  }

  // v10: '새 게임' — 세이브를 지우고 Stage 1부터 새로 시작한다.
  newGameFromTitle() {
    const st = this.game.state;
    const run = () => {
      this.audioResume();
      this.game.newGame();
      const title = this.$.title;
      title.classList.add('gone');
      setTimeout(() => title.classList.add('hidden'), 620);
      this.$.startBtn.blur();
      this.$.contBtn.blur();
      if (this.$.newGame) this.$.newGame.blur();
      this.syncAll();
      this.toast(t(this.lang, 'newGameOn'));
      // 처음 게임을 시작하면 조작 안내를 한 장 띄운다 (닫으면 바로 플레이)
      setTimeout(() => this.introPopup(), 480);
    };
    const hasSave = !!(st && ((st.total || 0) > 0 || (st.batches || 0) > 0));
    if (!hasSave) { run(); return; }
    const L = this.lang;
    const host = this.popup(t(L, 'newGameTitle'),
      [t(L, 'newGameBody'), '<span class="pm-k">' + t(L, 'newGameKeep') + '</span>'],
      { icon: '↺', tone: 'warn', okLabel: t(L, 'newGameYes') });
    const ok = host.querySelector('.sf-popup-ok');
    ok.addEventListener('click', run, { once: false });
  }

  // ------------------------------------------------------ upgrade window
  // One dedicated window. Three tabs, nothing else: 장비 / 장치 / 강화.
  togglePanel(force) {
    const want = force == null ? !this.panelOpen : force;
    if (!want) { if (this.modalKind === 'upgrades') this.closeModal(); return; }
    if (this.modalKind === 'upgrades') return;
    this.upTab = this.upTab || 'upgrade';
    this.buildUpgradeWindow();
  }

  buildUpgradeWindow() {
    const L = this.lang;
    this.hideTip();
    // ─── v12 버그 6번: 강화 타일을 누를 때마다 창이 새로 그려지며 스크롤이
    // 맨 위로 튀었다. 지금 보고 있는 스크롤 위치(본문·모달)를 기억했다가
    // 새로 그린 뒤 그대로 되돌린다 — 사려던 항목이 손가락 밑에 그대로 남는다.
    const prev = this.$.modal && this.$.modal.querySelector ? this.$.modal.querySelector('.win-body') : null;
    const prevScroll = prev ? prev.scrollTop : 0;
    const prevModal = this.$.modal ? (this.$.modal.scrollTop || 0) : 0;
    const tabs = [
      { id: 'gear', label: t(L, 'tabGear'), glyph: '✌' },
      { id: 'device', label: t(L, 'tabDevice'), glyph: '⊞' },
      { id: 'upgrade', label: t(L, 'tabUpgrade'), glyph: '✦' },
      { id: 'master', label: t(L, 'tabMaster'), glyph: '♛' }
    ];
    const head =
      '<div class="win-head">' +
      '<div><div class="win-eyebrow">' + t(L, 'winSub') + '</div>' +
      '<h2>' + t(L, 'winTitle') + '</h2></div>' +
      '<div class="win-head-right">' +
      '<div class="win-money" id="winMoneyBox" title="' + t(L, 'money') + '">' +
      '<span>' + t(L, 'money') + '</span><b id="winMoney">₩ ' + fmt(this.game.state.money) + '</b></div>' +
      '<button class="icon-btn win-close modal-close" aria-label="' + t(L, 'close') + '" title="Tab">' +
      '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '</button></div></div>' +
      '<div class="win-tabs">' + tabs.map((tb) =>
        '<button class="win-tab' + (this.upTab === tb.id ? ' on' : '') + '" data-tab="' + tb.id + '">' +
        '<i>' + tb.glyph + '</i><span>' + tb.label + '</span>' +
        (this.upTab === tb.id ? '<em></em>' : '') + '</button>').join('') + '</div>';
    let body = '';
    if (this.upTab === 'gear') body = this.gearTab();
    else if (this.upTab === 'device') body = this.deviceTab();
    else if (this.upTab === 'master') body = this.masterTab();
    else body = this.upgradeTab();
    const m = this.openModal(head + '<div class="win-body">' + body + '</div>', 'upgrades', 'upgrades');
    // 스크롤 복원 (레이아웃이 확정된 다음 프레임에 한 번 더 맞춘다)
    const bodyEl = m.querySelector ? m.querySelector('.win-body') : null;
    if (bodyEl && prevScroll > 0) {
      bodyEl.scrollTop = prevScroll;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => { if (bodyEl.scrollTop !== prevScroll) bodyEl.scrollTop = prevScroll; });
      }
    }
    if (this.$.modal && prevModal > 0) this.$.modal.scrollTop = prevModal;
    m.querySelectorAll('.win-tab').forEach((b) => {
      b.addEventListener('click', () => {
        if (this.upTab === b.dataset.tab) return;
        this.upTab = b.dataset.tab;
        this.buildUpgradeWindow();
      });
    });
    this.panelOpen = true;
  }

  // ---- [장비] : 6단계 진화 트리 — 그 이상은 없다 (v11 구조 개편)
  // v11: 의미 없는 '분류 방식' 해금(자유 브러시·V자·회오리·튕기기)은 걷어냈다.
  // 조작은 좌클릭 집기 / 우클릭 쓸기 둘뿐이고, 이 탭은 그 둘을 어떻게 키우는지만
  // 보여 준다. 각 타일의 '집기 N알'은 실제 물리와 같은 값(pickupCap)이다.
  gearTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    const bk = g.pickupBreakdown ? g.pickupBreakdown() : { gear: 1, up: 0, cap: 1 };
    let tiles = '';
    GEAR.forEach((tool) => {
      const owned = g.hasGear(tool.id);
      const using = st.tool === tool.id;
      const prev = g.gearPrev(tool);
      const needPrev = !owned && prev && !g.hasGear(prev.id);
      let price;
      if (using) price = t(L, 'gearNow');
      else if (owned) price = t(L, 'gearSelect');
      else if (needPrev) price = t(L, 'tipLockedPrev', { prev: prev.short[L] });
      else price = '₩ ' + fmt(tool.cost);
      const cap = Math.min(22, (tool.pickup || 1) + (owned && using ? bk.up : bk.up));
      tiles += '<div class="tile gear-tile tier-' + tool.tier +
        (using ? ' active' : '') + (owned ? ' owned' : needPrev ? ' locked' : (st.money >= tool.cost ? ' buyable afford' : ' buyable poor')) + '"' +
        ' data-gear="' + tool.id + '" data-tip-kind="gear" data-tip-id="' + tool.id + '"' +
        ' role="button" tabindex="0" aria-label="' + tool.name[L] + '">' +
        '<span class="t-tier">' + tool.tier + '</span>' +
        tileArt(GEAR_SRC[tool.id], tool.tier) +
        '<span class="t-label">' + (tool.short ? tool.short[L] : tool.name[L]) + '</span>' +
        '<span class="t-verbs">' + tool.verbs[L] + '</span>' +
        '<span class="t-cap">' + t(L, 'pickupChip', { n: cap }) + '</span>' +
        '<span class="t-state ' + (using ? 'on' : owned ? '' : 'off') + '">' + price + '</span></div>';
    });
    const cur = g.gearDef(st.tool);
    const next = GEAR[Math.min(GEAR.length - 1, GEAR.indexOf(cur) + 1)];
    const haveNext = next && next.id !== cur.id;
    const stat = (label, value) => '<div><span>' + label + '</span><b>' + value + '</b></div>';
    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'gearSection') + ' · ' + t(L, 'gearChain') + '</h3><span>' + t(L, 'gearChainNote') + '</span></div>' +
      '<div class="tile-grid gear-grid">' + tiles + '</div>' +
      '<p class="tile-note">' + (L === 'kr'
        ? '지금 집기 한 번에 <b>' + t(L, 'pickupChip', { n: bk.cap }) + '</b> — 장비 ' + bk.gear + '알 + 집기 개수 강화 ' + bk.up + '알. 표시된 숫자가 곧 실제로 집히는 숫자입니다.'
        : 'You carry <b>' + t(L, 'pickupChip', { n: bk.cap }) + '</b> right now — gear ' + bk.gear + ' + pinch upgrades ' + bk.up + '. The number you see is the number you get.') +
      '</p></section>' +
      '<section class="win-sec tool-now">' +
      '<div class="sec-head"><h3>' + (L === 'kr' ? '지금 손에 든 장비' : 'In your hand') + '</h3><span>' + (L === 'kr' ? '숫자는 전부 실제 판정값' : 'live values') + '</span></div>' +
      '<div class="tool-stats">' +
      stat(L === 'kr' ? '장비' : 'gear', cur.name[L]) +
      stat(t(L, 'gearPickup'), t(L, 'gearPickupVal', { n: bk.cap })) +
      stat(t(L, 'gearSweepW'), '×' + (cur.sweepW || 1)) +
      stat(L === 'kr' ? '사거리' : 'reach', Math.round(cur.len) + 'px') +
      stat(L === 'kr' ? '쓸기 힘' : 'sweep force', '×' + cur.push + ((g.upVal('sweepWidth') || 1) > 1 ? ' · 강화 ×' + (g.upVal('sweepWidth') || 1).toFixed(2) : '')) +
      stat(L === 'kr' ? '쓸기 충격파' : 'sweep shockwave',
        (g.state.up.shockWave || 0) > 0 ? 'Lv.' + (g.state.up.shockWave || 0)
          : (g.upVal('sweepWidth') || 1) >= 1.3 ? (L === 'kr' ? '기본 해금' : 'basic')
            : (L === 'kr' ? '쓸기 힘 2단계' : 'sweep Lv.2')) +
      '</div>' +
      '<p class="tile-note">' + (L === 'kr'
        ? '쓸기 힘은 세 가지로 체감됩니다 — 무거운 알갱이 밀기 · 빠른 쓸기로 덩어리 부수기 · 쓸기 충격파(쓸기 힘 2단계부터).'
        : 'Sweep force shows up three ways: shoving heavy grains, cracking clumps with fast strokes, and the shockwave (from sweep Lv.2).') +
      '</p>' +
      '<p class="tile-note">' + (haveNext
        ? (L === 'kr' ? '다음 진화 · <b>' + next.name[L] + '</b> (' + next.verbs[L] + ') — ₩ ' + fmt(next.cost)
          : 'Next tier · <b>' + next.name[L] + '</b> (' + next.verbs[L] + ') — ₩ ' + fmt(next.cost))
        : (L === 'kr' ? '마지막 단계입니다 — 모든 동작이 최대로 열렸습니다.' : 'The final tier — every verb is open.')) +
      '</p></section>';
  }

  // ---- [장치] : table devices as tiles with ON/OFF + price + hotkey
  deviceTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    let tiles = '';
    Object.keys(DEVICES).forEach((key) => {
      const def = DEVICES[key];
      const d = g.deviceOf(key);
      const lv = d ? d.level : 0;
      const locked = st.stageMax < def.unlockStage;
      const cost = g.deviceCost(key);
      let priceTxt;
      if (locked) priceTxt = t(L, 'deviceLockedStage', { n: def.unlockStage });
      else if (cost == null) priceTxt = t(L, 'max');
      else priceTxt = '₩ ' + fmt(cost);
      tiles += '<div class="tile dev-tile ' + key + (locked ? ' locked' : '') + (d && d.on ? ' on' : '') +
        (!locked && cost != null ? (st.money >= cost ? ' afford' : ' poor') : '') + '"' +
        ' data-dev="' + key + '" data-tip-kind="dev" data-tip-id="' + key + '">' +
        tileArt(DEVICE_SRC[key], ICON_GLYPH[def.icon] || '⊞') +
        '<span class="t-key">' + def.hotkey + '</span>' +
        '<span class="t-label">' + (SHORT_DEV[key] ? SHORT_DEV[key][L] : def.name[L]) + '</span>' +
        '<span class="t-role">' + (def.role ? def.role[L] : '') + '</span>' +
        pips(lv, def.maxLevel) +
        (key === 'magnet' && d ? '<span class="dev-kind">' + t(L, 'tipNow') + ' · ' +
          (MATERIALS[d.pick || d._kind] ? MATERIALS[d.pick || d._kind].name[L] : (L === 'kr' ? '종류 자동 선택' : 'auto kind')) + '</span>' : '') +
        '<span class="t-state">' + (d ? (d.on ? 'ON' : 'OFF') : (L === 'kr' ? '미설치' : 'OFF')) + '</span>' +
        '<span class="t-acts">' +
        '<button class="mini buy" ' + (locked || cost == null ? 'disabled' : '') + '>' + priceTxt + '</button>' +
        (d && key === 'magnet' ? '<button class="mini cycle" title="대상 순환">↻</button>' : '') +
        (d ? '<button class="mini toggle ' + (d.on ? 'on' : '') + '" title="' + def.hotkey + '">' + (d.on ? 'ON' : 'OFF') + '</button>' : '') +
        '</span></div>';
    });
    const share = g.autoShare ? g.autoShare() : 0;
    const onDev = (st.devices || []).filter((d) => d.level > 0 && d.on).length;
    let rows = '';
    Object.keys(DEVICES).forEach((key) => {
      const d = g.deviceOf(key);
      if (!d) return;
      const lv = d.level || 1;
      const power = key === 'vibrator' ? '×' + (1 + 0.42 * (lv - 1)).toFixed(2)
        : key === 'magnet' ? Math.round(190 + lv * 80) + 'px'
          : key === 'robot' ? (170 + lv * 70) + 'px/s · ' + Math.min(3, lv) + (L === 'kr' ? '팔' : ' arms')
            : '×' + (1 + 0.34 * (lv - 1)).toFixed(2);
      rows += '<div class="auto-row' + (d.on ? '' : ' off') + '">' +
        '<b>' + DEVICES[key].name[L] + '</b>' +
        '<span>Lv.' + lv + ' · ' + power + '</span>' +
        '<em>' + (d.on ? 'ON' : 'OFF') + '</em></div>';
    });
    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'deviceSection') + '</h3><span>' + t(L, 'deviceSectionSub') + '</span></div>' +
      '<div class="tile-grid dev-grid">' + tiles + '</div>' +
      '<p class="tile-note">' + (L === 'kr'
        ? '아이콘에 마우스를 올리면 이름·설명·레벨 수치가 뜹니다. 타일 위에서 바로 구매하거나 ON/OFF 할 수 있습니다.'
        : 'Hover a tile for its numbers. Buy or toggle it right on the tile.') + '</p></section>' +
      '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + (L === 'kr' ? '자동화 현황' : 'Automation') + '</h3><span>' + (L === 'kr' ? '이번 배치 · 켜진 장치 ' + onDev + '개' : 'this batch · ' + onDev + ' on') + '</span></div>' +
      '<div class="auto-now">' +
      '<div class="auto-big"><b>' + Math.round(share * 100) + '%</b><span>' + (L === 'kr' ? '장치가 처리' : 'by devices') + '</span></div>' +
      '<div class="auto-rows">' + (rows || '<p class="tile-note">' + (L === 'kr' ? '아직 놓인 장치가 없습니다 — 장치를 사면 손이 덜 갑니다.' : 'No device placed yet.') + '</p>') + '</div>' +
      '</div>' +
      '<p class="tile-note">' + (L === 'kr'
        ? '장치가 넣은 알갱이는 자동 처리로 세고, 직접 옮긴 알갱이는 손으로 셉니다. 중반부터는 장치가 절반 이상을 처리합니다.'
        : 'Grains a device places count as auto; yours count as manual. From mid-game the devices handle more than half.') + '</p></section>';
  }

  // ---- [강화] : icon tiles, revealed one tier at a time
  // v10: 타일은 세 상태로 한눈에 갈린다 — ①지금 구매 가능(초록 강조) ②돈 부족
  // (금액만 붉게 강조) ③아직 단계 미도달(잠금 표시). 레벨은 숫자 대신 원(●○).
  upgradeTab() {
    const g = this.game;
    const st = g.state;
    const L = this.lang;
    const { list, reveal } = g.upgradeReveal();
    let nowRows = '';
    let teaserRows = '';
    for (let tier = 1; tier <= reveal; tier++) {
      const items = list.filter((u) => u.tier === tier);
      if (!items.length) continue;
      const teaser = tier >= reveal && reveal < UPGRADE_TIERS;
      let group = '';
      items.forEach((u) => {
        const lv = st.up[u.id] || 0;
        const cost = g.upgradeCost(u.id);
        const afford = cost != null && st.money >= cost;
        if (teaser) {
          group += '<div class="tile up-tile teaser locked" data-tip-kind="up" data-tip-id="' + u.id + '">' +
            '<span class="t-lock" aria-hidden="true">🔒</span>' +
            tileArt(ICON_SRC[u.icon], ICON_GLYPH[u.icon] || '✦') +
            '<span class="t-label">' + shortName(u, L) + '</span>' +
            pips(lv, u.max) + '</div>';
        } else {
          const cls = cost == null ? ' maxed' : afford ? ' afford' : ' poor';
          group += '<div class="tile up-tile' + cls + '"' +
            ' data-up="' + u.id + '" data-tip-kind="up" data-tip-id="' + u.id + '" role="button" tabindex="0" aria-label="' + u.name[L] + '">' +
            tileArt(ICON_SRC[u.icon], ICON_GLYPH[u.icon] || '✦') +
            '<span class="t-label">' + shortName(u, L) + '</span>' +
            pips(lv, u.max) +
            '<span class="t-price">' + (cost == null ? t(L, 'max') : '₩ ' + fmt(cost)) + '</span>' +
            (cost == null ? '' : '<span class="t-flag">' + (afford ? t(L, 'tileCanBuy') : t(L, 'tileShort')) + '</span>') +
            '</div>';
        }
      });
      const tl = TIER_LABEL[tier] ? TIER_LABEL[tier][L] : '';
      const head = '<div class="up-tier-head"><b>' + t(L, 'upTier', { n: tier }) + '</b>' +
        (tl ? '<em>' + tl + '</em>' : '') +
        '<span>' + (teaser ? t(L, 'upTeaserLock') : '') + '</span></div>';
      if (teaser) teaserRows += '<div class="up-group teaser">' + head + '<div class="tile-grid up-grid">' + group + '</div></div>';
      else nowRows += '<div class="up-group">' + head + '<div class="tile-grid up-grid">' + group + '</div></div>';
    }
    return '<section class="win-sec">' +
      '<div class="sec-head"><h3>' + t(L, 'upSectionNow') + '</h3><span>' + t(L, 'tileHint') + '</span></div>' + nowRows +
      (teaserRows ? '<div class="teaser-wrap"><div class="sec-head"><h3>' + t(L, 'upSectionTeaser') + '</h3></div>' +
        teaserRows + '</div>' : '') +
      '<p class="tile-note">' + (L === 'kr'
        ? '초록 테두리 = 지금 바로 구매 가능 · 붉은 금액 = 자금 부족 · 자물쇠 = 앞 단계 강화를 사면 열립니다. 원(●○)은 현재/최대 강화 횟수입니다.'
        : 'Green = buy now · red price = not enough money · lock = buy the previous tier first. The dots are current/max levels.') + '</p>' +
      '</section>';
  }

  // ---- [명인] : 환생(명인 승급 · 공방 확장) — v11에서 창 안으로 되살렸다
  masterTab() {
    const g = this.game;
    const L = this.lang;
    const st = g.state;
    const p = st.prestige || 0;
    const seals = st.seals || 0;
    const need = g.prestigeNeed();
    const earned = Math.max(0, g.prestigeEarned());
    const ready = g.prestigeReady();
    const pct = Math.min(1, earned / Math.max(1, need));
    const rank = g.masterRank();
    const next = g.masterNext();
    let ranks = '';
    MASTER_RANKS.forEach((rk) => {
      const got = p >= rk.at;
      const isNext = next && rk.at === next.at;
      ranks += '<div class="rank-row' + (got ? ' got' : '') + (isNext ? ' next' : '') + '">' +
        '<span class="rk-seal">' + (got ? '♛' : '·') + '</span>' +
        '<span class="rk-body"><b>' + rk.name[L] + '</b><i>' + rk.perk[L] + '</i></span>' +
        '<span class="rk-at">' + (got ? t(L, 'stageNow') : (L === 'kr' ? '인장 ' + rk.at : 'seal ' + rk.at)) + '</span></div>';
    });
    const perks = PRESTIGE_PERKS.map((pk) => {
      const owned = !!(st.perks && st.perks[pk.id]);
      const canBuy = !owned && seals >= pk.cost;
      return '<button class="perk-card' + (owned ? ' owned' : '') + (canBuy ? ' buyable' : '') + '" data-perk="' + pk.id + '">' +
        '<span class="pk-ico">' + pk.icon + '</span>' +
        '<span class="pk-body"><b>' + pk.name[L] + '</b><i>' + pk.desc[L] + '</i></span>' +
        '<span class="pk-cost">' + (owned ? (L === 'kr' ? '해금됨' : 'owned') : (L === 'kr' ? '인장 ' + pk.cost : 'seal ' + pk.cost)) + '</span></button>';
    }).join('');
    return '<section class="win-sec master-sec">' +
      '<div class="master-head">' +
      '<div class="mh-left"><span class="mh-eyebrow">' + t(L, 'masterSub') + '</span>' +
      '<h3>' + t(L, 'masterTitle') + '</h3>' +
      '<p>' + t(L, 'masterKeep') + '</p></div>' +
      '<div class="mh-right"><span>' + t(L, 'masterRank') + '</span><b>' + (rank ? rank.name[L] : (L === 'kr' ? '견습' : 'Apprentice')) + '</b>' +
      '<em>' + t(L, 'masterSeals', { n: seals }) + '</em></div></div>' +
      '<div class="master-bar"><i style="width:' + (pct * 100).toFixed(1) + '%"></i></div>' +
      '<div class="master-now"><span>' + (L === 'kr' ? '이번 회차 수익' : 'this run') + '</span>' +
      '<b>₩ ' + fmt(earned) + ' / ₩ ' + fmt(need) + '</b>' +
      '<em class="' + (ready ? 'ok' : '') + '">' + (ready ? t(L, 'masterReady') : t(L, 'masterNeed', { n: fmt(Math.max(0, need - earned)) })) + '</em></div>' +
      '<button class="primary-btn wide" id="doMaster" ' + (ready ? '' : 'disabled') + '>' + t(L, 'masterDo') + '</button>' +
      '<div class="rank-list">' + ranks + '</div>' +
      '<div class="sec-head"><h3>' + t(L, 'masterPerk') + '</h3><span>' + t(L, 'masterSeals', { n: seals }) + '</span></div>' +
      '<div class="perk-grid">' + perks + '</div>' +
      '</section>';
  }

  // ─── v11 하단 칩: Space 스킬 쿨타임 · 집기 개수 · 자동화 비율 ─────────
  syncMechs() {
    const box = this.$.mechChips;
    if (!box || typeof document === 'undefined') return;
    const g = this.game;
    const L = this.lang;
    box.innerHTML = '';
    box.classList.remove('empty');
    const sk = document.createElement('button');
    sk.className = 'skill-chip';
    sk.id = 'skillChip';
    sk.innerHTML = '<kbd>Space</kbd><span class="sk-name">' + SKILL.name[L] + '</span><i class="sk-fill"></i>';
    sk.addEventListener('click', () => { g.audio.resume(); g.useSkill(); });
    box.appendChild(sk);
    const pc = document.createElement('span');
    pc.className = 'hud-chip pick-chip';
    pc.id = 'pickChip';
    box.appendChild(pc);
    const ch = document.createElement('span');
    ch.className = 'hud-chip chain-chip off';
    ch.id = 'chainChip';
    box.appendChild(ch);
    const ac = document.createElement('span');
    ac.className = 'hud-chip auto-chip';
    ac.id = 'autoChip';
    box.appendChild(ac);
    this.syncSkillChip();
  }

  // 쿨타임·집기 개수·자동화 비율은 매 프레임 갱신되는 syncHud에서 함께 갱신한다.
  syncSkillChip() {
    if (typeof document === 'undefined') return;
    const g = this.game;
    const L = this.lang;
    const sk = document.getElementById('skillChip');
    if (sk) {
      const cd = g.skill ? g.skill.cd : 0;
      const max = (g.skill && g.skill.max) || SKILL.cooldown;
      const ratio = cd > 0 ? Math.min(1, cd / Math.max(0.001, max)) : 0;
      sk.classList.toggle('cooling', cd > 0);
      sk.classList.toggle('ready', cd <= 0);
      const fill = sk.querySelector('.sk-fill');
      if (fill) fill.style.width = (cd > 0 ? (1 - ratio) * 100 : 100).toFixed(1) + '%';
      const name = sk.querySelector('.sk-name');
      if (name) name.textContent = cd > 0 ? t(L, 'skillCool', { s: cd.toFixed(1) }) : SKILL.name[L];
    }
    const pc = document.getElementById('pickChip');
    if (pc) pc.textContent = t(L, 'pickupChip', { n: g.pickupCap ? g.pickupCap() : 1 });
    const ch = document.getElementById('chainChip');
    if (ch) {
      const chain = g.state.chain || 0;
      const rush = g.state.goldRushT || 0;
      const on = chain >= 2 || rush > 0;
      ch.classList.toggle('off', !on);
      ch.classList.toggle('hot', chain >= CHAIN.milestone[0]);
      ch.classList.toggle('rush', rush > 0);
      if (rush > 0 && chain < 2) ch.textContent = '황금 타임 ' + Math.ceil(rush) + '초';
      else if (chain >= 2) ch.textContent = t(L, 'chainChip', { n: chain }) + ' · ×' + g.chainMult().toFixed(2) + (rush > 0 ? ' · 황금' : '');
      else ch.textContent = t(L, 'chainChip', { n: 0 });
    }
    const ac = document.getElementById('autoChip');
    if (ac) {
      const has = (g.state.devices || []).some((d) => d.level > 0);
      const share = g.autoShare ? g.autoShare() : 0;
      ac.textContent = has ? t(L, 'autoShare') + ' ' + Math.round(share * 100) + '%' : t(L, 'autoNone');
      ac.classList.toggle('off', !has);
    }
  }

  // ------------------------------------------------------------- zen / full
  toggleZen() {
    const on = !this.game.zen;
    this.game.setZen(on);
    if (on) {
      if (this.$modalOpen) this.closeModal();
      this.audioResume();
    }
    document.body.classList.toggle('zen', on);
    if (on) this.toast(t(this.lang, 'zenOn'));
  }

  toggleFullscreen() {
    const d = document;
    if (!d.fullscreenElement && !d.webkitFullscreenElement) {
      const req = d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen;
      if (req) { try { const p = req.call(d.documentElement); if (p && p.catch) p.catch(() => {}); } catch (e) { /* blocked */ } }
    } else {
      const out = d.exitFullscreen || d.webkitExitFullscreen;
      if (out) { try { const p = out.call(d); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
    }
  }

  audioResume() {
    if (this.game && this.game.audio) this.game.audio.resume();
  }

  // ------------------------------------------------------------------- HUD
  syncSound() {
    this.$.btnSound.classList.toggle('muted', !!this.game.state.muted);
  }

  syncAll() {
    this.syncHud();
    this.syncSound();
    this.syncMechs();
    if (this.panelOpen && this.modalKind === 'upgrades') this.buildUpgradeWindow();
    const st = this.game.state;
    this.$.contBtn.classList.toggle('hidden', !(st.total > 0 || st.batches > 0));
    this.$.seed.textContent = 'PC EDITION v12 · ' + (st.prestige ? '명인 인장 ×' + st.prestige : '16:9 DESKTOP');
    this.$.auto.checked = !!st.auto;
  }

  syncHud() {
    const g = this.game;
    const st = g.state;
    const $ = this.$;
    this.lang = g.lang;
    // v10.5: 정산하면 보유 자금이 '촤르르' 올라간다 (표시만 트윈, 실제 값은 즉시)
    $._money = $._money == null ? st.money : $._money;
    if (Math.abs($._money - st.money) > 0.5) {
      $._money = st.money;
      $.money.classList.remove('bump');
      void $.money.offsetWidth;
      $.money.classList.add('bump');
    }
    $._moneyShown = $._moneyShown == null ? st.money : $._moneyShown;
    const gapM = st.money - $._moneyShown;
    $._moneyShown = Math.abs(gapM) < 1 ? st.money : $._moneyShown + gapM * 0.22;
    $.money.textContent = '₩ ' + fmt($._moneyShown);
    // 업그레이드 창의 헤더 금액도 항상 최신으로
    const wm = document.getElementById('winMoney');
    if (wm) wm.textContent = '₩ ' + fmt(st.money);

    const stage = g.stage;
    $.stageNum.textContent = String(stage.id).padStart(2, '0');
    $.stageName.textContent = stage.name[this.lang];
    $.stageGoal.textContent = stage.goal[this.lang];

    const stats = g.world.stats;
    const done = stats.ok + stats.bad;
    // the meter follows the sortable grains, so defect litter left on the stone
    // does not pin it below 100%
    const sortable = g.batch ? (g.batch.total - (g.batch.defects || 0)) : 0;
    const left = g.sortableLeft ? g.sortableLeft() : Math.max(0, (g.batch ? g.batch.total : 0) - done);
    $.left.textContent = g.batch && g.batch.total ? fmt(left) : '—';
    $.batchLabel.textContent = g.batch && g.batch.total ? fmt(Math.max(0, sortable - left)) + ' / ' + fmt(Math.max(0, sortable)) : '—';
    const pct = sortable > 0 ? Math.min(1, Math.max(0, sortable - left) / sortable) : 0;
    $.batchFill.style.width = (pct * 100).toFixed(1) + '%';

    if (this.syncSkillChip) this.syncSkillChip();
    // 명인(환생) 칩 — 등급·인장·승급 가능 표시
    if ($.master) {
      const rank = g.masterRank ? g.masterRank() : null;
      if ($.masterRank) $.masterRank.textContent = rank ? rank.name[this.lang] : (this.lang === 'kr' ? '견습' : 'Apprentice');
      if ($.masterSeals) $.masterSeals.textContent = t(this.lang, 'masterSeals', { n: st.seals || 0 });
      const ready = g.prestigeReady ? g.prestigeReady() : false;
      $.master.classList.toggle('ready', ready);
      if ($.masterReady) $.masterReady.textContent = ready ? '!' : '';
    }

    // cash preview
    const pv = g.previewCash();
    const can = pv.n > 0;
    const lowPurity = !!(can && pv.grade.rank === 0);
    $.cash.classList.toggle('ready', can && !lowPurity);
    $.cash.classList.toggle('contaminated', lowPurity);
    $.cashAmt.textContent = can ? '₩ ' + fmt(pv.amount) : '—';
    // v10.5: 등급 판정에 쓰이는 시간·클릭 실수·오입을 정산 바에서 바로 보여 준다
    const tc = g.timeClause();
    const bs = g.batchStats();
    const timeTag = fmtClock(tc.elapsed) + ' · ' + tc.rate.toFixed(2) + (this.lang === 'kr' ? '알/초 ' : '/s ') +
      (tc.inBlitz ? '⚡⚡' : tc.inRush ? '⚡' : tc.inTime ? '' : '⌛');
    const missTag = (bs.clickMiss || bs.wrongEntries)
      ? ' · ✕' + (bs.clickMiss || 0) + (bs.wrongEntries ? '/' + bs.wrongEntries : '')
      : '';
    $.cashTag.textContent = can
      ? pv.grade.key + ' ' + Math.round(pv.purity * 100) + '% · ' + fmt(pv.n) + ' · ' + timeTag + missTag
      : (this.lang === 'kr' ? '분류한 알갱이가 없습니다' : 'nothing sorted yet');
    $.cash.setAttribute('aria-disabled', can ? 'false' : 'true');

    // the one line that tells the player exactly what is standing between them
    // and an SSS: "물량 78%→90% · 오분류 1알→0 · 불량 2개"
    if ($.cashGap) {
      const gap = can ? g.gradeGapText() : null;
      $.cashGap.textContent = gap || (this.lang === 'kr'
        ? '분류를 시작하면 등급 조건이 보입니다'
        : 'sort something to see the grade gates');
      const doneGap = gap && gap === t(this.lang, 'cashNoGap');
      $.cashGap.classList.toggle('ok', !!doneGap);
      $.cashGap.classList.toggle('short', !!gap && !doneGap);
    }
  }

  // Grade-gate sheet: S / SS / SSS, each condition with its current value.
  openCashInfo() {
    const g = this.game;
    const L = this.lang;
    const c = g.gradeConditions();
    const gi = g.gradeInfo();
    const pv = g.previewCash();
    const label = (k) => t(L, k === 'volume' ? 'condVolume' : k === 'misplace' ? 'condMisplace'
      : k === 'defect' ? 'condDefect' : k === 'purity' ? 'condPurity'
      : k === 'rush' ? 'condRush' : k === 'miss' ? 'condMiss' : k === 'wrong' ? 'condWrong'
      : k === 'speed' ? 'condSpeed' : 'condTime');
    const itemText = (i) => {
      if (i.key === 'speed') {
        return i.cur + ' / ' + i.need + (i.ok ? ' ✓' : '');
      }
      if (i.key === 'time') {
        return t(L, 'condPar', { t: fmtClock(c.par), e: fmtClock(c.elapsed) }) + (c.inTime ? ' ✓' : '');
      }
      if (i.key === 'rush') {
        return t(L, 'condPar', { t: fmtClock(c.rush), e: fmtClock(c.elapsed) }) + (c.inRush ? ' ✓' : '');
      }
      if (i.key === 'miss' || i.key === 'wrong') return i.cur + (L === 'kr' ? '회' : '') + ' / ' + i.need;
      if (i.key === 'misplace') return i.cur + (L === 'kr' ? '알' : '') + ' / ' + i.need;
      return i.cur + ' / ' + i.need;
    };
    const tiers = c.rows.map((r) => {
      const all = r.items.every((i) => i.ok);
      return '<div class="gc-row' + (all ? ' on' : '') + '">' +
        '<b class="gc-tier">' + r.tier + '</b>' +
        '<div class="gc-items">' + r.items.map((i) =>
          '<span class="gc-item ' + (i.ok ? 'ok' : 'no') + '">' +
          '<i>' + (i.ok ? '✓' : '✕') + '</i>' + label(i.key) +
          '<em>' + itemText(i) + '</em></span>').join('') + '</div></div>';
    }).join('');
    const gap = g.gradeGapText();
    const ord = g.state.order;
    const html =
      '<h2>' + t(L, 'condTitle') + '</h2><div class="modal-sub">' + t(L, 'condSub') + '</div>' +
      '<div class="gc-now"><span>' + t(L, 'condNow') + '</span>' +
      '<b style="color:' + (gi.grade ? gi.grade.color : '#fff') + '">' + (gi.grade ? gi.grade.key : '—') + '</b>' +
      '<em>₩ ' + fmt(pv.amount) + ' · ' + fmt(pv.n) + (L === 'kr' ? '알' : '') +
      ' · ' + t(L, 'condRateNow', { n: c.rate.toFixed(2) }) + '</em></div>' +
      (ord ? '<div class="gc-order"><b>' + (L === 'kr' ? '배치 의뢰' : 'Order') + '</b><span>' + ord.text[L] + '</span>' +
        '<em>' + (ord.tipMult ? '+' + Math.round(ord.tipMult * 100) + '%' : '') + (ord.bonus ? ' +₩' + fmt(ord.bonus) : '') + '</em></div>' : '') +
      '<div class="gc-list">' + tiers + '</div>' +
      '<div class="gc-note">' + (gap || '') + '</div>' +
      '<p class="gc-help">' + t(L, 'condHelp') + '</p>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'cashinfo', 'cashinfo');
  }

  syncAchievements() {
    if (this.$modalOpen && this.modalKind === 'ach') this.buildAchievements();
  }

  setFps(on, value) {
    const f = this.$.fps;
    if (!f) return;
    f.classList.toggle('hidden', !on);
    if (on && value != null) f.textContent = value + ' FPS';
  }

  // --------------------------------------------------------------- modals
  openModal(html, cls, kind) {
    const m = this.$.modal;
    m.innerHTML = '<div class="modal ' + (cls || '') + '">' + html + '</div>';
    m.classList.remove('hidden');
    this.$modalOpen = true;
    this.modalKind = kind || '';
    // 모달이 열리는 순간 젓가락/쓸기 입력을 반드시 놓아 준다 (검게 멈추는 버그 방지)
    if (this.game && this.game.resetInput) this.game.resetInput();
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    this.bindModal(m);
    return m.firstElementChild;
  }

  // ─── 새 게임을 시작하면 한 번 보여 주는 조작 안내. 1항목 = 1페이지로 넘기며
  //     페이지마다 미니 Canvas 데모가 실제 조작을 그대로 보여 준다.
  introPopup() {
    const L = this.lang;
    const pages = INTRO_PAGES[L] || INTRO_PAGES.kr;
    this.closePopup();
    const title = t(L, 'introTitle');
    const host = document.createElement('div');
    host.className = 'sf-popup intro';
    host.innerHTML =
      '<div class="sf-popup-card intro-deck" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<div class="intro-demo-wrap">' +
      '<canvas class="intro-demo" width="' + IW * 2 + '" height="' + IH * 2 + '"></canvas>' +
      '</div>' +
      '<div class="intro-head"><span class="intro-badge"></span><h3 class="intro-title"></h3></div>' +
      '<p class="intro-line"></p>' +
      '<div class="intro-foot">' +
      '<div class="intro-dots">' +
      pages.map(() => '<button class="intro-dot" type="button" tabindex="-1"></button>').join('') +
      '</div>' +
      '<button class="intro-skip" type="button">' + (L === 'kr' ? '건너뛰기' : 'Skip') + '</button>' +
      '</div>' +
      '<div class="intro-nav">' +
      '<button class="ghost-btn intro-prev" type="button">' + (L === 'kr' ? '이전' : 'Back') + '</button>' +
      '<button class="primary-btn intro-next" type="button"></button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(host);
    this.$popup = host;
    this.introOpen = true;

    const $badge = host.querySelector('.intro-badge');
    const $title = host.querySelector('.intro-title');
    const $line = host.querySelector('.intro-line');
    const $next = host.querySelector('.intro-next');
    const $prev = host.querySelector('.intro-prev');
    const $skip = host.querySelector('.intro-skip');
    const dots = host.querySelectorAll ? host.querySelectorAll('.intro-dot') : [];
    const cv = host.querySelector('.intro-demo');
    const g = cv && typeof cv.getContext === 'function' ? cv.getContext('2d') : null;

    let page = 0;
    let raf = 0;
    let running = true;
    let started = (typeof performance !== 'undefined' ? performance.now() : Date.now());

    if (g) {
      const dpr = Math.min(2, (window.devicePixelRatio || 1));
      cv.width = IW * dpr;
      cv.height = IH * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const show = (i) => {
      page = Math.max(0, Math.min(pages.length - 1, i));
      const pg = pages[page];
      if ($badge) $badge.textContent = pg.key;
      if ($title) $title.textContent = pg.title;
      if ($line) $line.textContent = pg.line;
      if ($prev) $prev.style.visibility = page === 0 ? 'hidden' : 'visible';
      if ($next) $next.textContent = page === pages.length - 1
        ? (L === 'kr' ? '시작하기' : 'Start') : (L === 'kr' ? '다음' : 'Next');
      for (let k = 0; k < dots.length; k++) {
        if (page === k) dots[k].classList.add('on'); else dots[k].classList.remove('on');
      }
      started = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    };

    const close = () => { this.introOpen = false; this.closePopup(); };
    const step = (d) => {
      if (page + d > pages.length - 1) { close(); return; }
      show(page + d);
    };

    const frame = (now) => {
      if (!running) return;
      drawIntroDemo(g, pages[page].demo, (now - started) / 1000);
      raf = requestAnimationFrame(frame);
    };

    if ($next) $next.addEventListener('click', () => step(1));
    if ($prev) $prev.addEventListener('click', () => step(-1));
    if ($skip) $skip.addEventListener('click', close);
    for (let k = 0; k < dots.length; k++) dots[k].addEventListener('click', () => show(k));
    host.addEventListener('click', (e) => { if (e.target === host) close(); });

    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation(); step(1);
      } else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(-1); }
    };
    window.addEventListener('keydown', onKey, true);
    host._onKey = onKey;

    host._introStop = () => {
      running = false;
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
      raf = 0;
    };

    show(0);
    if (g) {
      if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
      else drawIntroDemo(g, pages[0].demo, 1.9);
    }
    const okBtn = $next && $next.focus ? $next : null;
    if (okBtn) setTimeout(() => { try { okBtn.focus(); } catch (e) {} }, 30);
    return host;
  }

  popup(title, lines, opts) {
    const o = opts || {};
    this.closePopup();
    const host = document.createElement('div');
    host.className = 'sf-popup';
    host.innerHTML =
      '<div class="sf-popup-card ' + (o.tone || '') + '" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<div class="sf-popup-ico">' + (o.icon || '₩') + '</div>' +
      '<h3>' + title + '</h3>' +
      '<div class="sf-popup-body">' + (o.raw ? lines.join('') : lines.map((l) => '<p>' + l + '</p>').join('')) + '</div>' +
      '<button class="primary-btn wide sf-popup-ok">' + (o.okLabel || t(this.lang, 'close')) + '</button>' +
      '</div>';
    document.body.appendChild(host);
    this.$popup = host;
    const close = () => this.closePopup();
    host.addEventListener('click', (e) => { if (e.target === host) close(); });
    const ok = host.querySelector('.sf-popup-ok');
    ok.addEventListener('click', close);
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    host._onKey = onKey;
    setTimeout(() => { if (ok.focus) ok.focus(); }, 20);
    return host;
  }

  // ─── v12: 스테이지 해금 창 (버그 3번) ──────────────────────────────────
  // 해금 조건을 처음 채우는 순간, 플레이어가 스테이지 창을 눌러 보지 않아도
  // 바로 알 수 있게 '무엇이 열렸고 어디로 갈 수 있는지'를 한 창으로 보여 준다.
  stageUnlockPopup(stage, opened, onGo) {
    if (!stage || typeof document === 'undefined' || !document.body) return null;
    const L = this.lang;
    this.closePopup();
    const list = Array.isArray(opened) && opened.length ? opened : [stage];
    const kinds = [];
    for (const z of stage.zones) {
      if (!z.mat || !MATERIALS[z.mat]) continue;
      if (kinds.indexOf(z.mat) < 0) kinds.push(z.mat);
    }
    const kindTxt = kinds.map((m) => MATERIALS[m].name[L]).join(' · ');
    const num = String(stage.id).padStart(2, '0');
    const host = document.createElement('div');
    host.className = 'sf-popup unlock';
    host.innerHTML =
      '<div class="sf-popup-card unlock-card" role="dialog" aria-modal="true" aria-label="' + t(L, 'unlockTitle') + '">' +
      '<div class="sf-popup-ico">✦</div>' +
      '<h3>' + t(L, 'unlockTitle') + '</h3>' +
      '<div class="sf-popup-body">' +
      '<p class="unlock-stage">STAGE ' + num + ' · ' + stage.name[L] + '</p>' +
      (list.length > 1 ? '<p class="unlock-many">' + t(L, 'unlockMany', { n: list.length }) + '</p>' : '') +
      '<p class="unlock-goal">' + t(L, 'unlockGoal', { goal: stage.goal[L] }) + '</p>' +
      '<p class="unlock-kinds">' + t(L, 'unlockKinds', { kinds: kindTxt }) + '</p>' +
      '</div>' +
      '<div class="unlock-acts">' +
      '<button class="ghost-btn sf-popup-later">' + t(L, 'unlockStay') + '</button>' +
      '<button class="primary-btn sf-popup-go">' + t(L, 'unlockGo') + '</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(host);
    this.$popup = host;
    this.unlockInfo = { id: stage.id, count: list.length };
    const close = () => this.closePopup();
    host.addEventListener('click', (e) => { if (e.target === host) close(); });
    const go = host.querySelector('.sf-popup-go');
    if (go) go.addEventListener('click', () => {
      close();
      if (typeof onGo === 'function') onGo();
    });
    const later = host.querySelector('.sf-popup-later');
    if (later) later.addEventListener('click', close);
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Enter' && typeof onGo === 'function') { close(); onGo(); return; }
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    host._onKey = onKey;
    if (this.audioResume) this.audioResume();
    setTimeout(() => { if (go && go.focus) { try { go.focus(); } catch (e) {} } }, 20);
    return host;
  }

  closePopup() {
    const p = this.$popup;
    if (!p) return;
    if (p._introStop) { try { p._introStop(); } catch (e) {} p._introStop = null; }
    if (p._onKey) window.removeEventListener('keydown', p._onKey, true);
    if (p.parentNode) p.parentNode.removeChild(p);
    this.$popup = null;
  }

  // 돈 부족: 필요 금액 / 보유 금액 / 부족 금액을 한 화면에
  moneyAlert(need, have) {
    const L = this.lang;
    const short = Math.max(0, need - have);
    const lines = L === 'kr'
      ? ['<span class="pm-k">필요 금액</span><b>₩ ' + fmt(need) + '</b>',
         '<span class="pm-k">보유 자금</span><b>₩ ' + fmt(have) + '</b>',
         '<span class="pm-k">부족 금액</span><b class="short">₩ ' + fmt(short) + '</b>']
      : ['<span class="pm-k">Needed</span><b>₩ ' + fmt(need) + '</b>',
         '<span class="pm-k">Balance</span><b>₩ ' + fmt(have) + '</b>',
         '<span class="pm-k">Short by</span><b class="short">₩ ' + fmt(short) + '</b>'];
    return this.popup(t(L, 'needMoneyTitle'), lines, { icon: '₩', tone: 'warn' });
  }

  // Clicks inside a freshly rendered window: closes, gear, styles, upgrades.
  bindModal(m) {
    m.querySelectorAll('.modal-close').forEach((b) => b.addEventListener('click', () => this.closeModal()));
    const g = this.game;
    m.querySelectorAll('[data-gear]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.gear;
        const cost = g.gearCost(id);
        if (cost != null && g.state.money < cost) { g.audio.deny(); this.moneyAlert(cost, g.state.money); return; }
        g.buyTool(id);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.up-tile[data-up]').forEach((card) => {
      const id = card.dataset.up;
      card.addEventListener('click', () => {
        const cost = g.upgradeCost(id);
        if (cost != null && g.state.money < cost) {
          // v10: 돈이 모자라면 가운데 팝업으로 정확한 필요/부족 금액을 알려 준다
          g.audio.deny();
          this.moneyAlert(cost, g.state.money);
          return;
        }
        g.buyUpgrade(id);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.dev-tile .mini.buy').forEach((btn) => {
      const row = btn.closest('.dev-tile');
      const key = row ? row.dataset.dev : null;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!key) return;
        const def = DEVICES[key];
        if (def && g.state.stageMax < def.unlockStage) { g.audio.deny(); this.toast(t(this.lang, 'deviceLockedStage', { n: def.unlockStage })); return; }
        const cost = g.deviceCost(key);
        if (cost != null && g.state.money < cost) { g.audio.deny(); this.moneyAlert(cost, g.state.money); return; }
        g.buyDevice(key);
        this.buildUpgradeWindow();
      });
    });
    m.querySelectorAll('.dev-tile .mini.cycle').forEach((btn) => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); g.cycleMagnetPick(); this.buildUpgradeWindow(); });
    });
    m.querySelectorAll('.dev-tile .mini.toggle').forEach((btn) => {
      const row = btn.closest('.dev-tile');
      const key = row ? row.dataset.dev : null;
      btn.addEventListener('click', (e) => { e.stopPropagation(); if (key) { g.toggleDevice(key); this.buildUpgradeWindow(); } });
    });
    // 타일 몸통을 눌러도 ON/OFF (이미 있는 장치만)
    m.querySelectorAll('.dev-tile[data-dev]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest && e.target.closest('.mini')) return;
        if (!g.deviceOf(el.dataset.dev)) return;
        g.toggleDevice(el.dataset.dev);
        this.buildUpgradeWindow();
      });
    });
    const dm = m.querySelector('#doMaster');
    if (dm) dm.addEventListener('click', () => { if (g.prestigeReady()) { g.doPrestige(); this.upTab = 'master'; this.buildUpgradeWindow(); } });
    m.querySelectorAll('.perk-card[data-perk]').forEach((b) => {
      b.addEventListener('click', () => { g.buyPerk(b.dataset.perk); this.upTab = 'master'; this.buildUpgradeWindow(); });
    });
    this.bindTiles(m);
    // 이미지가 없거나 깨지면 글리프 폴백으로 자연스럽게 되돌아간다
    m.querySelectorAll('.t-img').forEach((im) => {
      im.addEventListener('error', () => { im.style.display = 'none'; });
    });
  }

  // ------------------------------------------------- icon tile tooltips
  // 타일에는 아이콘·레벨·가격만. 이름·설명·현재/다음 수치는 이 툴팁에서만.
  bindTiles(m) {
    m.querySelectorAll('.tile[data-tip-kind]').forEach((el) => {
      const show = () => this.showTip(el.dataset.tipKind, el.dataset.tipId, el);
      el.addEventListener('mouseenter', show);
      el.addEventListener('focus', show);
      el.addEventListener('mouseleave', () => this.hideTip());
      el.addEventListener('blur', () => this.hideTip());
    });
  }

  ensureTip() {
    if (this.$tip) return this.$tip;
    if (typeof document === 'undefined' || !document.body) return null;
    const box = document.createElement('div');
    box.id = 'tileTip';
    box.className = 'tile-tip hidden';
    box.setAttribute('role', 'tooltip');
    document.body.appendChild(box);
    this.$tip = box;
    return box;
  }

  // 타일 하나의 툴팁 데이터 — DOM 없이도 검증할 수 있게 순수 객체로 만든다.
  tipData(kind, id) {
    const g = this.game;
    const L = this.lang;
    const st = g.state;
    if (kind === 'up') {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u) return null;
      const lv = st.up[id] || 0;
      const cost = g.upgradeCost(id);
      const now = u.values[lv];
      const next = lv < u.max ? u.values[lv + 1] : null;
      const isMode = u.cat === 'mode';
      return {
        kind: kind, id: id, art: ICON_SRC[u.icon], glyph: ICON_GLYPH[u.icon] || '✦',
        title: u.name[L], sub: t(L, 'tipLevel', { lv: lv, max: u.max }),
        desc: u.desc[L],
        rows: [
          [t(L, 'tipNow'), fmtUpVal(u, now, L)],
          [t(L, 'tipNext'), next == null ? t(L, 'tipMaxed') : fmtUpVal(u, next, L)]
        ],
        foot: cost == null ? t(L, 'tipMaxed')
          : (isMode && lv === 0 ? t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost) : t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost))
      };
    }
    if (kind === 'gear') {
      const tool = GEAR.find((x) => x.id === id);
      if (!tool) return null;
      const owned = g.hasGear(id);
      const using = st.tool === id;
      const prev = g.gearPrev(tool);
      const cost = g.gearCost(id);
      return {
        kind: kind, id: id, art: GEAR_SRC[id], glyph: String(tool.tier),
        title: tool.name[L], sub: t(L, 'gearTier', { n: tool.tier }),
        desc: tool.desc[L] + ' · ' + tool.trait[L],
        rows: [
          [t(L, 'gearPickup'), t(L, 'gearPickupVal', { n: Math.min(22, (tool.pickup || 1) + (g.upAdd ? g.upAdd('pinchCap') : 0)) })],
          [t(L, 'gearSweepW'), '×' + (tool.sweepW || 1)],
          [L === 'kr' ? '사거리' : 'reach', Math.round(tool.len) + 'px'],
          [t(L, 'gearVerbs'), tool.verbs ? tool.verbs[L] : '']
        ],
        foot: using ? t(L, 'tipEquipped') : owned ? t(L, 'tipClickEquip')
          : cost != null ? t(L, 'tipClickBuy') + ' · ₩ ' + fmt(cost)
            : (prev ? t(L, 'tipLockedPrev', { prev: prev.short[L] }) : '')
      };
    }
    if (kind === 'dev') {
      const def = DEVICES[id];
      if (!def) return null;
      const d = g.deviceOf(id);
      const lv = d ? d.level : 0;
      const cost = g.deviceCost(id);
      const rows = [];
      if (id === 'blower') {
        const t2 = g.blowerTuning();
        const lvl = Math.max(0, (d ? d.level : 1) - 1);
        const diag = Math.hypot(g.viewW || 1280, g.viewH || 720);
        rows.push([L === 'kr' ? '바람 세기' : 'air', '×' + (Math.round((1 + BLOWER.levelPower * lvl) * t2.power * 100) / 100)]);
        rows.push([L === 'kr' ? '사거리(X)' : 'reach X', Math.round(diag * BLOWER.lengthBase * (1 + BLOWER.levelLength * lvl) * t2.len) + 'px']);
        rows.push([L === 'kr' ? '폭(Y)' : 'width Y', '×' + (Math.round((1 + BLOWER.levelWidth * lvl) * t2.width * 100) / 100)]);
      } else if (id === 'vibrator') {
        const lv1 = Math.max(1, lv || 1);
        rows.push([t(L, 'tipLevel', { lv: lv, max: def.maxLevel }), lv ? 'Lv ' + lv : (L === 'kr' ? '미설치' : 'not placed')]);
        rows.push([L === 'kr' ? '이송력' : 'carry', '×' + (1 + 0.42 * (lv1 - 1)).toFixed(2)]);
        rows.push([L === 'kr' ? '작은 알 통과' : 'small pass', (4.4 + 0.85 * lv1).toFixed(1) + 'r']);
      } else if (id === 'magnet') {
        rows.push([t(L, 'tipLevel', { lv: lv, max: def.maxLevel }), lv ? 'Lv ' + lv : (L === 'kr' ? '미설치' : 'not placed')]);
        rows.push([L === 'kr' ? '인식 반경' : 'radius', Math.round(190 + Math.max(1, lv) * 80) + 'px']);
        rows.push([L === 'kr' ? '대상' : 'target', d && MATERIALS[d.pick] ? MATERIALS[d.pick].name[L] : (L === 'kr' ? '자동' : 'auto')]);
      } else if (id === 'robot') {
        rows.push([t(L, 'tipLevel', { lv: lv, max: def.maxLevel }), lv ? 'Lv ' + lv : (L === 'kr' ? '미설치' : 'not placed')]);
        rows.push([L === 'kr' ? '팔 수' : 'arms', String(Math.min(3, Math.max(1, lv || 1)))]);
        rows.push([L === 'kr' ? '한 번에' : 'per trip', String(1 + (lv >= 3 ? 1 : 0) + (lv >= 4 ? 1 : 0)) + (L === 'kr' ? '알' : '')]);
        rows.push([L === 'kr' ? '이동 속도' : 'speed', Math.round(170 + Math.max(1, lv) * 70) + 'px/s']);
      } else {
        rows.push([t(L, 'tipLevel', { lv: lv, max: def.maxLevel }), lv ? 'Lv ' + lv : (L === 'kr' ? '미설치' : 'not placed')]);
      }
      const moveNote = id === 'blower'
        ? ((st.up.blowerMove || 0) > 0 ? t(L, 'tipMoveOn') : t(L, 'tipMoveLocked'))
        : '';
      return {
        kind: kind, id: id, art: DEVICE_SRC[id], glyph: ICON_GLYPH[def.icon] || '⊞',
        title: def.name[L], sub: t(L, 'tipHotkey') + ' ' + def.hotkey,
        desc: def.desc[L], rows: rows,
        foot: (d ? (d.on ? t(L, 'tipDeviceOn', { k: def.hotkey }) : t(L, 'tipDeviceOff', { k: def.hotkey }))
          : t(L, 'tipBuyStage', { n: def.unlockStage })) + (moveNote ? ' · ' + moveNote : '')
      };
    }
    return null;
  }

  showTip(kind, id, el) {
    const d = this.tipData(kind, id);
    const box = this.ensureTip();
    if (!d || !box) return;
    let rows = '';
    for (const r of d.rows) rows += '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
    box.innerHTML =
      '<div class="tt-head">' +
      (d.art ? '<img class="tt-art" src="' + d.art + '" alt="" />' : '<i class="tt-glyph">' + d.glyph + '</i>') +
      '<div class="tt-t"><b class="tt-name">' + d.title + '</b><span class="tt-sub">' + d.sub + '</span></div></div>' +
      '<p class="tt-desc">' + d.desc + '</p>' +
      '<div class="tt-stats">' + rows + '</div>' +
      (d.foot ? '<div class="tt-foot">' + d.foot + '</div>' : '');
    box.classList.remove('hidden');
    this.placeTip(el, box);
  }

  placeTip(el, box) {
    if (!el || !el.getBoundingClientRect || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const bw = box.offsetWidth || 260;
    const bh = box.offsetHeight || 180;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    let x = r.right + 12;
    let y = r.top + r.height * 0.5 - bh * 0.5;
    if (x + bw > vw - 12) x = r.left - bw - 12;
    if (x < 12) x = Math.min(vw - bw - 12, Math.max(12, r.left));
    y = Math.max(12, Math.min(vh - bh - 12, y));
    box.style.left = Math.round(x) + 'px';
    box.style.top = Math.round(y) + 'px';
  }

  hideTip() {
    if (this.$tip) this.$tip.classList.add('hidden');
  }

  closeModal() {
    const wasPaused = !!(this.game && this.game.paused);
    this.hideTip();
    this.closePopup();
    this.$.modal.classList.add('hidden');
    this.$.modal.innerHTML = '';
    this.$modalOpen = false;
    this.modalKind = '';
    this.panelOpen = false;
    // ─── v11 버그 수정 (젓가락 먹통의 큰 원인) ────────────────────────────
    // 설정 창은 열면서 game.setPaused(true)를 한다. 그런데 닫을 때 다시 풀어
    // 주는 곳이 없어서, Esc로 설정을 열었다가 닫으면 게임이 '영원히 일시정지'
    // 상태로 남았다 — 화면은 멀쩡한데 좌클릭·우클릭·Space·정산이 모두 무시된다.
    if (wasPaused) this.game.setPaused(false);
    if (this.game && this.game.resetInput) this.game.resetInput();
  }

  openHelp() {
    const L = this.lang;
    const body = t(L, 'helpBody').split('\n').map((line) => '<p>' + line + '</p>').join('');
    const rows = L === 'kr' ? [
      ['좌클릭', '집기 — 가리킨 알갱이를 집어 옮깁니다'],
      ['우클릭 드래그', '쓸기 — 이동 방향으로 밀어냅니다'],
      ['휠', '자루 각도 — 돌리는 방향으로 부드럽게 꺾입니다'],
      ['Shift + 휠', '벌림 — 집게 폭이 넓어져 한 번에 더 넓게 집습니다'],
      ['Space', '진공 정렬 파동 — 제 접시로 몰아 주고 피버 충전 (쿨타임)'],
      ['Enter', '정산 (등급 조건은 정산 버튼 위에서 확인)'],
      ['1 ~ 6', '보유한 장비 교체 (6단계 진화)'],
      ['Shift + 1~4', '테이블 위 장치 ON/OFF (송풍 · 진동 레일 · 정전기 · 로봇 팔)'],
      ['Tab', '업그레이드 창 (장비 · 장치 · 강화 · 명인)'],
      ['H', '젠 모드 (HUD 숨김)'],
      ['F3 · Esc', 'FPS 표시 · 설정/일시정지']
    ] : [
      ['left click', 'pick up the grain you point at'],
      ['right drag', 'sweep — the tips push with your drag'],
      ['wheel', 'shaft angle — bends smoothly with the wheel'],
      ['Shift + wheel', 'spread — a wider pinch/tips span'],
      ['Space', 'sort wave — drives grains to their trays, charges fever'],
      ['Enter', 'cash in (grade gates sit above the button)'],
      ['1 ~ 6', 'swap the gear you own (6-tier evolution)'],
      ['Shift + 1~4', 'toggle the devices (blower · rail · static · robot arm)'],
      ['Tab', 'upgrade window (gear · devices · upgrades · master)'],
      ['H', 'zen mode'],
      ['F3 · Esc', 'FPS counter · settings / pause']
    ];
    const html =
      '<h2>' + t(L, 'helpTitle') + '</h2>' +
      '<div class="modal-sub">KEYBOARD &amp; MOUSE</div>' +
      '<div class="help-grid">' +
      rows.map((r) => '<div><kbd>' + r[0] + '</kbd><span>' + r[1] + '</span></div>').join('') +
      '</div>' + body +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    this.openModal(html, 'help', 'help');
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
    const m = this.openModal('<h2>' + (L === 'kr' ? '테이블' : 'Tables') + '</h2><div class="modal-sub">STAGES</div><div class="stage-list">' + rows + '</div>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>', 'stages', 'stages');
    m.querySelectorAll('.stage-row').forEach((btn) => {
      btn.addEventListener('click', () => g.toStage(parseInt(btn.dataset.stage, 10)));
    });
  }

  // v11: 환생 창구는 [업그레이드 창 → 명인] 탭 하나로 통일했다.
  openPrestige() {
    this.upTab = 'master';
    if (this.modalKind === 'upgrades') { this.buildUpgradeWindow(); return; }
    this.closeModal();
    this.buildUpgradeWindow();
  }

  openReset() {
    const L = this.lang;
    const html = '<h2>' + t(L, 'reset') + '</h2><div class="modal-sub">RESET PROGRESS</div><p>' + t(L, 'resetConfirm') + '</p>' +
      '<button class="primary-btn wide danger" id="doReset">' + (L === 'kr' ? '네, 초기화' : 'Yes, reset') + '</button>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>';
    const m = this.openModal(html, 'reset', 'reset');
    m.querySelector('#doReset').addEventListener('click', () => {
      this.game.reset();
      this.closeModal();
      this.toast(t(this.lang, 'resetDone'));
    });
  }

  // --------------------------------------------------------------- settings
  openSettings() {
    const g = this.game;
    const L = this.lang;
    const s = g.state.settings;
    const pct = (v) => Math.round(v * 100) + '%';
    const pNames = [t(L, 'qOff'), t(L, 'qLow'), t(L, 'qMid'), t(L, 'qHigh')];
    const shNames = [t(L, 'qOff'), t(L, 'qLow'), t(L, 'qHigh')];
    const seg = (id, names, cur) => '<div class="seg" id="' + id + '">' +
      names.map((n, i) => '<button data-v="' + i + '" class="' + (i === cur ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
    const html =
      '<h2>' + t(L, 'settingsTitle') + '</h2><div class="modal-sub">' + t(L, 'settingsSub') + '</div>' +
      '<div class="set-cols">' +
      '<div class="set-sec"><h3>' + t(L, 'secAudio') + '</h3>' +
      '<div class="slider"><label>' + t(L, 'volMaster') + '</label><input type="range" id="sMaster" min="0" max="100" value="' + Math.round(s.master * 100) + '"><b id="vMaster">' + pct(s.master) + '</b></div>' +
      '<div class="slider"><label>' + t(L, 'volAsmr') + '</label><input type="range" id="sAsmr" min="0" max="100" value="' + Math.round(s.asmr * 100) + '"><b id="vAsmr">' + pct(s.asmr) + '</b></div>' +
      '<div class="slider"><label>' + t(L, 'volSfx') + '</label><input type="range" id="sSfx" min="0" max="100" value="' + Math.round(s.sfx * 100) + '"><b id="vSfx">' + pct(s.sfx) + '</b></div>' +
      '</div>' +
      '<div class="set-sec"><h3>' + t(L, 'secDisplay') + '</h3>' +
      '<p class="seg-label">' + t(L, 'particles') + '</p>' + seg('segParticles', pNames, s.particles) +
      '<p class="seg-label">' + t(L, 'shadows') + '</p>' + seg('segShadows', shNames, s.shadows) +
      '<div class="check-row"><span>' + t(L, 'fpsCounter') + '</span><label class="switch"><input type="checkbox" id="setFps" ' + (s.fps ? 'checked' : '') + ' /><i></i></label></div>' +
      '<div class="link-row"><button class="ghost-btn" id="btnAch2">' + t(L, 'achievements') + ' · ' + t(L, 'records') + '</button>' +
      '<button class="ghost-btn" id="btnZen2">' + t(L, 'zen') + '</button>' +
      '<button class="ghost-btn" id="btnFull2">' + t(L, 'fullscreen') + '</button></div>' +
      '</div>' +
      '<div class="set-sec wide"><h3>' + t(L, 'secSave') + '</h3>' +
      '<div class="save-row"><button class="ghost-btn" id="btnExport">' + t(L, 'exportSave') + '</button>' +
      '<button class="ghost-btn" id="btnImport">' + t(L, 'importSave') + '</button></div>' +
      '<div class="save-hint">' + t(L, 'saveHint') + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="modal-actions"><button class="ghost-btn" id="btnHelp2">' + t(L, 'help') + '</button>' +
      '<button class="ghost-btn" id="btnPrestige2">' + t(L, 'prestige') + '</button>' +
      '<button class="ghost-btn danger" id="btnReset2">' + t(L, 'reset') + '</button>' +
      '<button class="primary-btn" id="btnResume"><span class="pb-main">' + t(L, 'resume') + '</span></button></div>';

    g.setPaused(true);
    const m = this.openModal(html, 'settings', 'settings');
    const bindSlider = (id, key, out) => {
      const input = m.querySelector('#' + id);
      const label = m.querySelector('#' + out);
      input.addEventListener('input', () => {
        const v = clamp(Number(input.value) / 100, 0, 1);
        label.textContent = Math.round(v * 100) + '%';
        g.setSetting(key, v);
        g.audio.resume();
      });
    };
    bindSlider('sMaster', 'master', 'vMaster');
    bindSlider('sAsmr', 'asmr', 'vAsmr');
    bindSlider('sSfx', 'sfx', 'vSfx');

    const bindSeg = (id, key) => {
      const box = m.querySelector('#' + id);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        const v = Number(b.dataset.v);
        g.setSetting(key, v);
        Array.prototype.forEach.call(box.children, (x) => x.classList.toggle('on', x === b));
      });
    };
    bindSeg('segParticles', 'particles');
    bindSeg('segShadows', 'shadows');

    const fps = m.querySelector('#setFps');
    fps.addEventListener('change', () => {
      g.setSetting('fps', fps.checked);
      this.setFps(fps.checked, window.__fps || 60);
    });

    m.querySelector('#btnExport').addEventListener('click', () => {
      const text = g.exportSave();
      const blob = new Blob([text], { type: 'application/json' });
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      a.href = URL.createObjectURL(blob);
      a.download = 'sssort-save-' + stamp + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });

    m.querySelector('#btnImport').addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/json,.json';
      inp.addEventListener('change', () => {
        const file = inp.files && inp.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const ok = g.importSave(String(reader.result || ''));
          this.toast(t(this.lang, ok ? 'importDone' : 'importFail'));
          if (ok) this.closeModal();
        };
        reader.readAsText(file);
      });
      inp.click();
    });

    m.querySelector('#btnAch2').addEventListener('click', () => this.openAchievements());
    m.querySelector('#btnZen2').addEventListener('click', () => this.toggleZen());
    m.querySelector('#btnFull2').addEventListener('click', () => this.toggleFullscreen());
    m.querySelector('#btnResume').addEventListener('click', () => this.closeModal());
    m.querySelector('#btnHelp2').addEventListener('click', () => this.openHelp());
    m.querySelector('#btnPrestige2').addEventListener('click', () => this.openPrestige());
    m.querySelector('#btnReset2').addEventListener('click', () => this.openReset());
    setTimeout(() => { const r = m.querySelector('#btnResume'); if (r) r.focus(); }, 30);
  }

  // ----------------------------------------------------------- achievements
  buildAchievements() {
    const g = this.game;
    const L = this.lang;
    const m = this.$.modal;
    if (!m || !this.$modalOpen) return;
    const done = g.achCount();
    const total = ACHIEVEMENTS.length;
    const meta = g.state.meta;
    let cards = '';
    ACHIEVEMENTS.forEach((a) => {
      const on = !!g.state.ach[a.id];
      cards += '<div class="ach ' + (on ? 'on' : '') + '">' +
        '<span class="ach-ico">' + a.icon + '</span>' +
        '<span class="ach-t"><b>' + a.name[L] + '</b><i>' + a.desc[L] + '</i></span></div>';
    });
    let rows = '';
    STAGES.forEach((s) => {
      const sm = (meta.stages && meta.stages[s.id]) || null;
      const pur = sm && sm.bestPurity ? Math.round(sm.bestPurity * 1000) / 10 : 0;
      rows += '<tr><td>' + String(s.id).padStart(2, '0') + ' · ' + s.name[L] + '</td>' +
        '<td class="g">' + (sm && sm.best ? sm.best : '—') + '</td>' +
        '<td><span class="pbar"><i style="width:' + (sm ? pur : 0) + '%"></i></span>' + (sm && pur ? pur + '%' : '—') + '</td>' +
        '<td>' + (sm ? fmt(sm.cashes) : '0') + '</td>' +
        '<td>' + (sm ? '₩ ' + fmt(sm.earned) : '—') + '</td></tr>';
    });
    m.innerHTML = '<div class="modal achievements">' +
      '<h2>' + t(L, 'achTitle') + '</h2><div class="modal-sub">' + t(L, 'achSub') + '</div>' +
      '<div class="ach-total"><b>' + done + ' / ' + total + '</b><span>' + (L === 'kr' ? '달성' : 'unlocked') + '</span>' +
      '<div class="ach-bar"><i style="width:' + Math.round((done / total) * 100) + '%"></i></div></div>' +
      '<div class="ach-grid">' + cards + '</div>' +
      '<h2 style="margin-top:22px">' + t(L, 'recTitle') + '</h2><div class="modal-sub">COLLECTION &amp; STATS</div>' +
      '<div class="rec-grid">' +
      '<div class="rec"><span>' + t(L, 'recPlayTime') + '</span><b>' + playTime(meta.playMs) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recSorted') + '</span><b>' + fmt(meta.sortedTotal || 0) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recGold') + '</span><b>' + fmt(meta.goldTotal || 0) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recMoney') + '</span><b>₩ ' + fmt(g.state.total) + '</b></div>' +
      '<div class="rec"><span>' + t(L, 'recBest') + '</span><b>' + g.state.best + '</b></div>' +
      '</div>' +
      '<table class="rec-table"><thead><tr><th>' + t(L, 'colStage') + '</th><th>' + t(L, 'colBest') + '</th><th>' + t(L, 'colPurity') + '</th><th>' + t(L, 'colCashes') + '</th><th>' + t(L, 'statEarned') + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<button class="ghost-btn modal-close">' + t(L, 'close') + '</button>' +
      '</div>';
    m.classList.remove('hidden');
    m.addEventListener('click', (e) => { if (e.target === m) this.closeModal(); }, { once: true });
    const cb = m.querySelector('.modal-close');
    if (cb) cb.addEventListener('click', () => this.closeModal());
  }

  openAchievements() {
    this.openModal('', 'achievements', 'ach');
    this.buildAchievements();
  }

  // ----------------------------------------------------------------- toasts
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

  achievement(a) {
    const box = this.$.achToast;
    const L = this.lang;
    const d = document.createElement('div');
    d.className = 'ach-card';
    d.innerHTML =
      '<span class="ach-ico">' + a.icon + '</span>' +
      '<span class="ac-t"><span class="ac-k">' + t(L, 'achToast') + '</span>' +
      '<span class="ac-n">' + a.name[L] + '</span>' +
      '<span class="ac-d">' + a.desc[L] + '</span></span>';
    box.appendChild(d);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => d.classList.add('out'), 4200);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 4800);
  }
}
