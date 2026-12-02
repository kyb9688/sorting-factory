// MONOLITH BREAKER — 렌더 프로브 (헤드리스)
//
//   node test/render-probe.mjs
//
// 캔버스 2D 컨텍스트를 가짜로 세워 render.js 를 실제로 한 프레임 그린다.
// 목적: (1) 콘솔 오류·NaN 좌표 없이 그려지는지, (2) 화면을 뒤덮는 거대 도형이 있는지,
//       (3) 무거운 도형(그라디언트·arc)이 몇 개나 만들어지는지 수치로 확인한다.

import { Renderer } from '../src/render.js';
import { MonolithBreaker } from '../src/game.js';
import { tierForRound } from '../src/config.js';

const BIG = [];
let stackDepth = 0;

function makeCtx() {
  const gradient = () => ({ addColorStop() {} });
  const state = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: 'left',
    shadowColor: '', shadowBlur: 0, lineCap: 'butt', lineJoin: 'miter',
  };
  const calls = { arc: 0, ellipse: 0, fill: 0, stroke: 0, grad: 0, text: 0 };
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
      if (prop === 'save' || prop === 'restore' || prop === 'translate' ||
        prop === 'rotate' || prop === 'scale' || prop === 'setTransform' || prop === 'beginPath' ||
        prop === 'moveTo' || prop === 'lineTo' || prop === 'closePath' || prop === 'clip' ||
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

const big = BIG.filter((b) => b.kind !== 'radial');
console.log('');
console.log('═══ 렌더 프로브 ═══');
console.log(`프레임      : ${frames}`);
console.log(`호출        : arc ${ctx.__calls.arc} · ellipse ${ctx.__calls.ellipse} · gradient ${ctx.__calls.grad} · fill ${ctx.__calls.fill} · stroke ${ctx.__calls.stroke}`);
console.log(`NaN 좌표    : ${BIG.filter((b) => b.kind === 'NaN').length}`);
console.log(`대형 원/타원: ${big.length}`);
for (const b of big.slice(0, 8)) console.log(`  · ${b.kind} r=${b.r} ← ${b.from}`);
const rad = BIG.filter((b) => b.kind === 'radial' && b.r > 900).length;
console.log(`거대 그라디언트: ${rad}`);
