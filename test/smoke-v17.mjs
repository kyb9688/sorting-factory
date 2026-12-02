// v17 스모크 — 헤드리스로 게임을 돌려 예외 없이 진행되는지 본다.
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const V = '20261202v17c';
const mod = (rel) => `${pathToFileURL(join(REPO, rel)).href}?v=${V}`;

const CFG = await import(mod('src/config.js'));
const { Game } = await import(mod('src/game.js'));

const calls = [];
const renderer = {
  addPop() {}, addRing() {}, addText() {}, addBolt() {}, addConfetti() {},
  banner() {}, fountain() {}, flash() {}, shake() {}, layout() {}, setSize() {},
  clearFX() {}, draw() {}, setHint() {}
};
const audio = new Proxy({}, { get: () => () => {} });

const game = new Game(renderer, audio, { storage: null });
game.layout(1280, 720);
console.log('table', game.table, 'frame', game.frame);
console.log('hoppers', game.hoppers.map((h) => ({ side: h.side, x: Math.round(h.x), y: Math.round(h.y), mx: Math.round(h.mouthX), my: Math.round(h.mouthY) })));

const r = game.startRun('wood');
console.log('startRun', r.ok, 'grains', game.grains.length);

// 플레이어 흉내: 커서를 콩알로 옮기고 그릇 방향으로 스윕
let frames = 0;
let swipes = 0;
for (let i = 0; i < 60 * 90; i++) {
  frames++;
  const g = game.grains.find((x) => x.alive && x.kind !== 'stone');
  if (g && game.mode === 'run') {
    // 콩알 근처로 이동 후 그릇 방향으로 긋기
    const hop = game.hoppers[Math.min(g.color, game.hoppers.length - 1)];
    const t = (i % 6) / 6;
    if (t < 0.5) {
      game.pointer.x = g.x + 2;
      game.pointer.y = g.y + 2;
    } else {
      const dx = hop.mouthX - g.x;
      const dy = hop.mouthY - g.y;
      const d = Math.hypot(dx, dy) || 1;
      game.pointer.x = g.x + (dx / d) * 26;
      game.pointer.y = g.y + (dy / d) * 26;
      swipes++;
    }
  }
  game.stepPointerForTest && game.stepPointerForTest();
  game.update(1 / 60);
  if (game.mode === 'settle') break;
}
console.log('frames', frames, 'mode', game.mode, 'score', game.score, 'collected', game.collected, 'misses', game.misses, 'swipes', game.swipes);
if (game.lastSummary) console.log('summary', { score: game.lastSummary.score, mana: game.lastSummary.mana, rank: game.lastSummary.rank, collected: game.lastSummary.collected, bumps: game.lastSummary.bumps });
console.log('relicOffer', game.relicOffer);
const spent = [];
for (const n of CFG.NODES) {
  if (game.state.owned.includes(n.id)) continue;
  if ((n.req || []).every((x) => game.state.owned.includes(x))) spent.push([n.id, CFG.nodeCost(n)]);
}
spent.sort((a, b) => a[1] - b[1]);
console.log('buyable after run1: mana', game.state.mana, spent.slice(0, 5));
let bought = 0;
for (const [id] of spent) { const res = game.purchase(id); if (res.ok) bought++; }
console.log('bought', bought, 'mana left', game.state.mana, 'owned', game.state.owned.length);
console.log('runTime', game.runTime, 'wave', game.wave, 'waveBonuses', game.waveBonuses, 'time', game.time, 'timeMax', game.timeMax, 'bossKills', game.bossKills);
