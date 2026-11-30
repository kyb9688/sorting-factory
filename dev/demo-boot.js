// dev-only: renders the real game, then advances the real physics at a fixed
// 60 fps along a scripted chopstick path and stops on the final frame.
// Used only to capture screenshots on a browser whose animation frames are
// throttled; it drives the same World/Renderer the game uses.

const q = new URLSearchParams(location.search);
const SCENE = q.get('scene') || 'sorted';

function waitFor(fn, tries) {
  return new Promise((res, rej) => {
    let n = 0;
    const tick = () => {
      const v = fn();
      if (v) return res(v);
      if (++n > (tries || 200)) return rej(new Error('timeout'));
      setTimeout(tick, 30);
    };
    tick();
  });
}

const boot = async () => {
  await waitFor(() => window.__game && window.__ui && window.__game.tableRect);
  const g = window.__game;
  const ui = window.__ui;
  if (!g.state.started) ui.startFromTitle();
  const ttl = document.getElementById('titleScreen');
  if (ttl) { ttl.classList.add('gone'); ttl.classList.add('hidden'); }
  await new Promise((r) => setTimeout(r, 400));

  const rect = g.tableRect;
  const tool = g.tool;
  tool.active = true;
  const W = rect.w, H = rect.h;

  const stroke = (fx0, fy0, fx1, fy1, n) => {
    const x0 = rect.x + W * fx0, y0 = rect.y + H * fy0;
    const x1 = rect.x + W * fx1, y1 = rect.y + H * fy1;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      tool.x = x0 + (x1 - x0) * t;
      tool.y = y0 + (y1 - y0) * t;
      tool.vx = ((x1 - x0) / n) * 60;
      tool.vy = ((y1 - y0) / n) * 60;
      g.world.step(1 / 60, tool);
    }
  };
  const rest = (n) => {
    tool.vx = 0; tool.vy = 0;
    for (let i = 0; i < n; i++) g.world.step(1 / 60, tool);
  };
  const paint = () => g.renderer.frame(g.world, g.state, tool, 1 / 60);

  // fresh pile settles first
  rest(90);

  const stageN = parseInt(q.get('stage') || '0', 10);
  if (stageN > 0) {
    g.state.stageMax = Math.max(g.state.stageMax, stageN);
    g.state.current = stageN;
    g.beginStage(stageN, true);
    g.pourBatch(false);
    rest(90);
    const rows = stageN >= 5 ? [0.42, 0.52] : [0.36, 0.46, 0.56];
    for (const y of rows) { stroke(0.60, y, 0.30, y, 40); rest(6); }
    rest(50);
    tool.x = rect.x + W * 0.5; tool.y = rect.y + H * 0.55;
    tool.vx = 0; tool.vy = 0;
    g.world.step(1 / 60, tool);
    g.world.recount();
    ui.syncAll();
    paint();
    g.state.started = true;
    try { localStorage.removeItem('sssort.tabletop.v3'); } catch (e) { /* ignore */ }
    document.title = 'demo-ready:stage' + stageN;
    return;
  }

  if (SCENE === 'play') {
    stroke(0.63, 0.44, 0.52, 0.46, 16);
    rest(6);
    paint();
  } else if (SCENE === 'device') {
    g.state.money = 90000;
    g.state.stageMax = 3; // let every table device be bought for the check
    g.buyDevice('blower');
    g.buyDevice('vibrator');
    g.buyDevice('magnet');
    const bl = g.deviceOf('blower');
    if (bl) { bl.nx = 0.035; bl.ny = 0.5; bl.angle = 0; }
    const vb = g.deviceOf('vibrator');
    if (vb) { vb.nx = 0.5; vb.ny = 0.68; }
    const mg = g.deviceOf('magnet');
    if (mg) { mg.nx = 0.66; mg.ny = 0.32; }
    g.layoutDevices();
    for (const y of [0.30, 0.40, 0.50, 0.60]) { stroke(0.66, y, 0.34, y, 40); rest(6); }
    for (let i = 0; i < 540; i++) g.world.step(1 / 60, tool);
    tool.x = rect.x + W * 0.46; tool.y = rect.y + H * 0.58;
    tool.vx = 0; tool.vy = 0;
    for (let i = 0; i < 4; i++) g.world.step(1 / 60, tool);
    g.world.recount();
    ui.syncAll();
    paint();
  } else if (SCENE === 'cash') {
    for (const y of [0.30, 0.38, 0.46, 0.54, 0.62]) {
      stroke(0.64, y, 0.23, y, 44);
      rest(8);
    }
    for (const y of [0.40, 0.50, 0.58]) {
      stroke(0.55, y, 0.87, y, 40);
      rest(8);
    }
    rest(60);
    paint();
    g.cashIn(false);
    for (let i = 0; i < 22; i++) g.update(1 / 60);
    paint();
  } else {
    // 'sorted': fill both bays
    for (const y of [0.27, 0.35, 0.43, 0.51, 0.59, 0.66]) {
      stroke(0.64, y, 0.23, y, 44);
      rest(8);
    }
    for (const y of [0.42, 0.50, 0.58, 0.66]) {
      stroke(0.55, y, 0.90, y, 46);
      rest(8);
    }
    rest(70);
    // leave the chopsticks resting in the pile for the shot
    tool.x = rect.x + W * 0.52;
    tool.y = rect.y + H * 0.52;
    tool.vx = 0; tool.vy = 0;
    for (let i = 0; i < 4; i++) g.world.step(1 / 60, tool);
    g.world.recount();
    ui.syncAll();
    paint();
  }

  g.state.started = true;
  try { g.save = function () {}; } catch (e) { /* ignore */ }
  // never leave the demo's play state behind in the player's save
  try { localStorage.removeItem('sssort.tabletop.v3'); } catch (e) { /* ignore */ }
  document.title = 'demo-ready:' + SCENE;
};

boot().catch((e) => {
  document.title = 'demo-error';
  const d = document.createElement('div');
  d.textContent = 'demo error: ' + (e && e.message);
  d.style.cssText = 'position:fixed;bottom:0;left:0;background:#400;color:#fff;padding:6px;z-index:999';
  document.body.appendChild(d);
});
