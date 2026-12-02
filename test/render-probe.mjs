// MONOLITH BREAKER — 렌더 프로브 (헤드리스)
//
//   node test/render-probe.mjs
//
// 캔버스 2D 컨텍스트를 가짜로 세워 render.js 를 실제로 한 프레임 그린다.
// 목적: (1) 콘솔 오류·NaN 좌표 없이 그려지는지, (2) 화면을 뒤덮는 거대 도형이 있는지,
//       (3) 무거운 도형(그라디언트·arc)이 몇 개나 만들어지는지 수치로 확인한다.
//       (4) v4 — 표면 장식(균열·구멍·인장)이 보스 실루엣으로 잘리는지(클립 경로) 확인.

import { Renderer } from '../src/render.js';
import { MonolithBreaker } from '../src/game.js';
import { tierForRound } from '../src/config.js';

// 브라우저에는 Path2D 가 있다. 헤드리스에서도 같은 경로를 타도록 최소 구현을 넣는다.
if (typeof globalThis.Path2D === 'undefined') {
  globalThis.Path2D = class Path2D {
    constructor() { this.ops = 0; }
    moveTo() { this.ops++; }
    lineTo() { this.ops++; }
    closePath() { this.ops++; }
    arc() { this.ops++; }
    rect() { this.ops++; }
  };
}

const BIG = [];
const INTENDED = /drawPlatform/;

function makeCtx() {
  const gradient = () => ({ addColorStop() {} });
  const state = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: 'left',
    shadowColor: '', shadowBlur: 0, lineCap: 'butt', lineJoin: 'miter',
  };
  const calls = { arc: 0, ellipse: 0, fill: 0, stroke: 0, grad: 0, text: 0, clip: 0, clipPath2D: 0 };
  const handler = {
    get(target, prop) {
      if (prop in state) return state[prop];
      if (prop === 'canvas') return { width: 1920, height: 1080 };
      if (prop === '__calls') return calls;
      if (prop === 'measureText') return () => ({ width: 10 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return (...args) => {
          calls.grad++;
          if (prop === 'createRadialGradient' && args[5] > 300) BIG.push({ kind: 'radial', r: args[5] });
          return gradient();
        };
      }
      if (prop === 'arc' || prop === 'ellipse') {
        return (...args) => {
          calls[prop]++;
          const r = prop === 'arc' ? args[2] : Math.max(args[2], args[3]);
          if (r > 380) BIG.push({ kind: prop, r: Math.round(r), from: new Error().stack.split('\n')[2].trim() });
        };
      }
      if (prop === 'clip') {
        return (path) => {
          calls.clip++;
          if (path && typeof path.ops === 'number' && path.ops > 0) calls.clipPath2D++;
        };
      }
      if (prop === 'save' || prop === 'restore' || prop === 'translate' ||
        prop === 'rotate' || prop === 'scale' || prop === 'setTransform' || prop === 'beginPath' ||
        prop === 'moveTo' || prop === 'lineTo' || prop === 'closePath' ||
        prop === 'fill' || prop === 'stroke' || prop === 'fillRect' || prop === 'setLineDash' ||
        prop === 'fillText' || prop === 'strokeText' || prop === 'quadraticCurveTo' || prop === 'arcTo') {
        return (...args) => {
          if (prop in calls) calls[prop]++;
          for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) BIG.push({ kind: 'NaN', from: new Error().stack.split('\n')[2].trim() });
        };
      }
      return () => {};
    },
    set(target, prop, value) { state[prop] = value; return true; },
  };
  return new Proxy({}, handler);
}

const ctx = makeCtx();
const canvas = { width: 1920, height: 1080, style: {}, getContext: () => ctx };
const renderer = new Renderer(canvas);
renderer.setSize(1920, 1080, 1);

const game = new MonolithBreaker({ rng: () => 0.5, storage: null });
game.layout(1920, 1080);
game.startRun();
renderer.layout(game);
game.spawnTarget(12);
renderer.prepare(game);

let frames = 0;
for (let i = 0; i < 90; i++) {
  game.update(1 / 60);
  game.drainEvents().forEach((ev) => renderer.burst([ev], game));
  renderer.draw(game, 1 / 60);
  frames++;
}

// 표면 장식이 실루엣으로 잘리는지 — 체력 20%까지 깎아 구멍·균열을 만든 뒤 한 프레임 더
const clipBefore = ctx.__calls.clipPath2D;
game.target.hp = Math.round(game.target.maxHp * 0.2);
game.target.stage = 4;
renderer.prepare(game);
renderer.draw(game, 1 / 60);
const clipAfter = ctx.__calls.clipPath2D;

const big = BIG.filter((b) => b.kind !== 'radial' && !INTENDED.test(b.from || ''));
const intended = BIG.filter((b) => b.kind !== 'radial' && INTENDED.test(b.from || ''));
console.log('');
console.log('═══ 렌더 프로브 ═══');
console.log(`프레임      : ${frames + 1}`);
console.log(`호출        : arc ${ctx.__calls.arc} · ellipse ${ctx.__calls.ellipse} · gradient ${ctx.__calls.grad} · fill ${ctx.__calls.fill} · stroke ${ctx.__calls.stroke}`);
console.log(`NaN 좌표    : ${BIG.filter((b) => b.kind === 'NaN').length}`);
console.log(`대형 원/타원: ${big.length} (의도된 바닥 그림자 ${intended.length} 제외)`);
for (const b of big.slice(0, 8)) console.log(`  · ${b.kind} r=${b.r} ← ${b.from}`);
const rad = BIG.filter((b) => b.kind === 'radial' && b.r > 900).length;
console.log(`거대 그라디언트: ${rad}`);
console.log(`실루엣 클립 : ${clipAfter - clipBefore}회 (표면 장식 ${clipAfter > clipBefore ? '차단됨' : '차단 없음'})`);
console.log(`클립 경로   : ${renderer.mesh && renderer.mesh.clipPath ? '생성됨' : '없음'}`);
if (!(clipAfter > clipBefore)) process.exitCode = 1;
