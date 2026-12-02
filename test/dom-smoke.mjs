// v17 DOM 스모크 — 브라우저 없이 main.js를 실행해 화면 코드의 런타임 오류를 잡는다.
// (실제 픽셀 검증은 라이브 페이지 스크린샷으로 한다.)
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const V = '20261202v17i';

// ─── 최소 DOM 스텁
function makeCtx() {
  const noop = () => {};
  const target = {
    canvas: null,
    measureText: () => ({ width: 12 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    setTransform: noop, save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    clearRect: noop, fillRect: noop, strokeRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop,
    ellipse: noop, fill: noop, stroke: noop, clip: noop, drawImage: noop, fillText: noop,
    setLineDash: noop, putImageData: noop, createImageData: () => ({ data: [] })
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}

class ClassList {
  constructor() { this.set = new Set(); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  contains(c) { return this.set.has(c); }
  toggle(c, on) { const has = this.contains(c); const next = on === undefined ? !has : !!on; if (next) this.add(c); else this.remove(c); return next; }
  get value() { return [...this.set].join(' '); }
}

class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.classList = new ClassList();
    this.style = {};
    this.children = [];
    this.textContent = '';
    this.innerHTML = '';
    this.width = 0;
    this.height = 0;
    this.dataset = {};
    this.listeners = {};
    this.ctx = null;
  }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener() {}
  appendChild(c) { this.children.push(c); return c; }
  querySelector() { return new El('span'); }
  querySelectorAll() { return []; }
  setPointerCapture() {}
  getBoundingClientRect() { return { width: 1280, height: 720, left: 0, top: 0 }; }
  getContext() { if (!this.ctx) { this.ctx = makeCtx(); this.ctx.canvas = this; } return this.ctx; }
  toDataURL() { return 'data:,'; }
  focus() {}
  click() { (this.listeners.click || []).forEach((f) => f({ target: this, preventDefault() {} })); }
  fire(type, ev) { (this.listeners[type] || []).forEach((f) => f(ev || { target: this, preventDefault() {} })); }
}

const ids = new Map();
function getById(id) {
  if (!ids.has(id)) ids.set(id, new El('div'));
  return ids.get(id);
}

const documentStub = {
  getElementById: getById,
  createElement: (t) => new El(t),
  addEventListener: () => {},
  body: new El('body'),
  hidden: false
};

const windowStub = {
  addEventListener: () => {},
  devicePixelRatio: 1,
  requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
  ResizeObserver: null,
  performance: { now: () => Date.now() },
  localStorage: null
};

const frames = [];
globalThis.window = windowStub;
globalThis.document = documentStub;
globalThis.requestAnimationFrame = windowStub.requestAnimationFrame;
globalThis.performance = { now: () => Date.now() };
globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] == null ? null : this._d[k]; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
windowStub.localStorage = globalThis.localStorage;

// ─── main.js 실행
await import(`${pathToFileURL(join(REPO, 'src/main.js')).href}?v=${V}&dom=1`);

const g = windowStub.__game || globalThis.window.__game;
console.log('game created:', !!window.__game, 'ui:', !!window.__ui);

// 프레임 몇 번 돌리기
let t = 0;
for (let i = 0; i < 40; i++) {
  const fn = frames.shift();
  if (!fn) break;
  t += 16.7;
  fn(t);
}
console.log('after frames mode', window.__game.mode, 'errs', window.__errs);

// UI 조작 시나리오
const ui = window.__ui;
const game = window.__game;
ui.startRun();
console.log('run started:', game.mode, 'grains', game.grains.length, 'hud hidden', ui.dom.hud.classList.contains('hidden'));
for (let i = 0; i < 60; i++) { const fn = frames.shift(); if (!fn) break; t += 16.7; fn(t); }
ui.update(0.016);
console.log('hud time', ui.dom.timeText.textContent, 'score', ui.dom.scoreText.textContent, 'mana', ui.dom.manaText.textContent);
game.finishRun();
ui.update(0.016);
ui.update(1.3);
console.log('settle open:', ui.settleOpen, 'stScore', getById('stScore').textContent, 'stMana', getById('stMana').textContent);
ui.pickRelic('crit_spark');
ui.openTree();
console.log('tree open', ui.treeOpen, 'nodes drawn ok');
ui.updateTreePanel('gear_tweezers');
ui.tree.buySelected();
console.log('mana after buy', game.state.mana, 'owned', game.state.owned.length);
ui.closeTree();
ui.openRelics();
console.log('relic cards', getById('relicGrid').children.length);
ui.closeRelics();
ui.openSettings();
ui.closeSettings();
ui.showTitle();
ui.hideTitle();
console.log('errors:', window.__errs);
