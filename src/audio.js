// MONOLITH BREAKER — WebAudio 프로시저럴 검류 사운드 엔진 (v5 · 출력 및 타격감 대폭 강화)
// 외부 음원 없음. 첫 입력 시 AudioContext 즉시 언락 및 선명한 검격·찌르기·관통·파쇄 음향 제공.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.master = null;
    this.music = null;
    this.noiseBuf = null;
    this.drill = null;
    this.heatRef = 0;
    this.lastSeal = 0;
    this.lastGold = 0;
    this.lastHit = 0;
    this.vol = 1.0;
    this.material = 'rock';
    this.ambientOsc = [];
    this.ambientGain = null;
    this.beatT = 0;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1.18;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    this.master.connect(comp).connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = white * 0.62 + last * 2.1;
    }
    this.noiseBuf = buf;
    this.ready = true;
    this.buildAmbient();
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(g).connect(ctx.destination);
      src.start(ctx.currentTime);
      src.stop(ctx.currentTime + 0.02);
    } catch (e) { /* noop */ }
  }

  resume() {
    if (!this.ctx) this.init();
    if (this.ctx) {
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      this.ready = true;
    }
  }

  ensureRunning() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return !!(this.ready && this.ctx && !this.muted);
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 1.18, this.ctx.currentTime + 0.08);
    }
    if (this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime);
      this.music.gain.linearRampToValueAtTime(this.muted ? 0 : 0.085, this.ctx.currentTime + 0.14);
    }
    if (this.muted && this.drill) this.stopDrill();
  }

  buildAmbient() {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = this.muted ? 0 : 0.085;
    g.connect(this.master);
    const freqs = [55, 82.5, 110, 164.81];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = (i - 1.5) * 6;
      const og = ctx.createGain();
      og.gain.value = 0.34 / (i + 1);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + i * 0.017;
      const lg = ctx.createGain();
      lg.gain.value = 0.12 / (i + 1);
      lfo.connect(lg).connect(og.gain);
      o.connect(og).connect(g);
      o.start();
      lfo.start();
      this.ambientOsc.push({ o, og, base: f });
    });
    this.music = g;
    this.ambientGain = g;
  }

  setMaterial(kind) {
    if (!kind || kind === this.material) return;
    this.material = kind;
    if (!this.ctx || !this.ambientOsc.length) return;
    const shift = { rock: 1, vault: 0.89, sphere: 1.26, crystal: 0.94, monolith: 1.12 }[kind] || 1;
    const t = this.now();
    for (const a of this.ambientOsc) {
      try { a.o.frequency.setTargetAtTime(a.base * shift, t, 0.8); } catch (e) { /* noop */ }
    }
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  noise(dur, opts = {}) {
    if (!this.ensureRunning()) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opts.type || 'bandpass';
    f.frequency.value = opts.freq || 1200;
    f.Q.value = opts.q == null ? 0.9 : opts.q;
    const g = ctx.createGain();
    const t = this.now() + (opts.delay || 0);
    const peak = (opts.gain == null ? 0.36 : opts.gain) * this.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (opts.freqTo) {
      f.frequency.setValueAtTime(opts.freq || 1200, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqTo), t + dur);
    }
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
    return { src, f, g };
  }

  tone(type, freq, dur, opts = {}) {
    if (!this.ensureRunning()) return null;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    const t = this.now() + (opts.delay || 0);
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    const peak = (opts.gain == null ? 0.24 : opts.gain) * this.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
    return { o, g };
  }

  // ── 1. 발도 참격 (날카로운 금속 칼날 + 일섬 공명)
  cut(quality = 0.6, iai = false, combo = 0) {
    const q = Math.min(1.35, 0.72 + quality * 0.65);
    const rise = Math.min(10, combo | 0) * 48;
    this.noise(iai ? 0.24 : 0.14, { type: 'bandpass', freq: (iai ? 5600 : 4400) + rise, freqTo: 950 + rise * 0.2, q: 1.5, gain: (iai ? 0.56 : 0.38) * q, atk: 0.002 });
    this.tone('sawtooth', (iai ? 2600 : 1900) + rise, iai ? 0.18 : 0.11, { to: 420 + rise * 0.3, gain: (iai ? 0.22 : 0.14) * q });
    this.noise(0.08, { type: 'highpass', freq: 6000 + rise, gain: 0.18 * q });
    if (this.material === 'vault') this.tone('triangle', 820, 0.12, { to: 520, gain: 0.16 * q });
    else if (this.material === 'crystal') this.noise(0.15, { type: 'highpass', freq: 7000, gain: 0.18 * q });
    else if (this.material === 'monolith') this.tone('sine', 160, 0.24, { to: 72, gain: 0.2 * q });
    if (iai) {
      // 일섬 전용 맑은 검기 여음 + 묵직한 절단 저음
      this.tone('sine', 130, 0.28, { to: 42, gain: 0.42, atk: 0.002 });
      this.tone('triangle', 1760 + rise * 0.5, 0.34, { gain: 0.18, delay: 0.01 });
      this.tone('triangle', 2640 + rise * 0.5, 0.28, { gain: 0.13, delay: 0.025 });
    }
  }
  whiff() { this.noise(0.11, { type: 'bandpass', freq: 3000, freqTo: 850, q: 2.0, gain: 0.16 }); }

  // ── 2. 연속 찌르기 (쾌속 세검/쌍검 천공음)
  hammer() {
    this.noise(0.11, { type: 'bandpass', freq: 5200, freqTo: 1800, q: 2.1, gain: 0.42, atk: 0.001 });
    this.tone('sawtooth', 1650, 0.09, { to: 420, gain: 0.2, atk: 0.001 });
    this.tone('sine', 165, 0.18, { to: 58, gain: 0.38, atk: 0.002 });
    this.tone('triangle', 2400, 0.14, { to: 1100, gain: 0.14, delay: 0.015 });
  }

  // ── 공통 타격감
  hit(heavy = false, crit = false) {
    const t = this.now();
    if (t - this.lastHit < 0.032) return;
    this.lastHit = t;
    const jitter = 0.94 + Math.random() * 0.14;
    this.tone('sine', (heavy ? 148 : 195) * jitter, heavy ? 0.3 : 0.14, { to: heavy ? 38 : 68, gain: heavy ? 0.58 : 0.34, atk: 0.002 });
    this.noise(heavy ? 0.22 : 0.08, { type: 'lowpass', freq: heavy ? 1600 : 2500, freqTo: 180, q: 0.7, gain: heavy ? 0.44 : 0.26 });
    const mat = this.material;
    if (mat === 'vault') this.tone('triangle', 920 * jitter, 0.16, { to: 440, gain: heavy ? 0.2 : 0.12 });
    else if (mat === 'sphere') this.tone('sine', 1520 * jitter, 0.2, { to: 980, gain: heavy ? 0.16 : 0.1 });
    else if (mat === 'crystal') this.tone('triangle', 2400 * jitter, 0.24, { to: 1500, gain: heavy ? 0.18 : 0.1 });
    else if (mat === 'monolith') this.tone('sine', 135 * jitter, 0.36, { to: 88, gain: heavy ? 0.24 : 0.14 });
    else this.noise(heavy ? 0.15 : 0.07, { type: 'bandpass', freq: 1050 * jitter, freqTo: 360, q: 1.1, gain: heavy ? 0.22 : 0.14 });
    if (crit) {
      this.tone('triangle', 1680, 0.12, { to: 860, gain: 0.2 });
      this.noise(0.11, { type: 'highpass', freq: 5800, gain: 0.22 });
    }
  }

  gold(amount = 1) {
    const t = this.now();
    if (t - this.lastGold < 0.09) return;
    this.lastGold = t;
    const base = 1280 + Math.min(900, amount * 2.5);
    this.tone('sine', base, 0.09, { gain: 0.12 });
    this.tone('sine', base * 1.5, 0.12, { gain: 0.08, delay: 0.02 });
  }

  core() {
    [784, 1046, 1318, 1568].forEach((f, i) => this.tone('triangle', f, 0.52, { gain: 0.18, delay: i * 0.05 }));
    this.noise(0.45, { type: 'bandpass', freq: 3800, freqTo: 1200, q: 1.2, gain: 0.18 });
    this.tone('sine', 196, 0.45, { to: 98, gain: 0.26 });
  }

  // ── 3. 차원 관통검 (고주파 검기 공명 빔)
  startDrill() {
    if (!this.ensureRunning() || this.drill) return;
    const ctx = this.ctx;
    const t = this.now();
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 92;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 276;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; f.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3200; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0.16;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 18;
    const lg = ctx.createGain(); lg.gain.value = 0.06;
    lfo.connect(lg).connect(ng.gain);
    o.connect(f); o2.connect(f); f.connect(g).connect(this.master);
    n.connect(nf).connect(ng).connect(this.master);
    o.start(); o2.start(); n.start(); lfo.start();
    this.drill = { o, o2, n, lfo, f, g, ng };
  }
  setDrillHeat(heat) {
    if (!this.drill || !this.ctx) return;
    const t = this.now();
    this.drill.f.frequency.setTargetAtTime(900 + heat * 1100, t, 0.08);
    this.drill.ng.gain.setTargetAtTime(0.14 + Math.min(0.14, heat * 0.07), t, 0.1);
  }
  stopDrill() {
    if (!this.drill) return;
    const t = this.now();
    const d = this.drill;
    try {
      d.g.gain.cancelScheduledValues(t);
      d.g.gain.setTargetAtTime(0.0001, t, 0.03);
      d.ng.gain.setTargetAtTime(0.0001, t, 0.03);
      d.o.stop(t + 0.25); d.o2.stop(t + 0.25); d.n.stop(t + 0.25); d.lfo.stop(t + 0.25);
    } catch (e) { /* noop */ }
    this.drill = null;
  }

  // ── 약점 · 피버 · 심박
  seal() {
    const t = this.now();
    if (t - this.lastSeal < 0.05) return;
    this.lastSeal = t;
    this.tone('sine', 1046.5, 0.32, { gain: 0.24 });
    this.tone('sine', 1568, 0.42, { gain: 0.18, delay: 0.045 });
    this.noise(0.14, { type: 'highpass', freq: 5800, gain: 0.14 });
  }
  fever() {
    this.tone('sawtooth', 110, 0.85, { to: 440, gain: 0.26, atk: 0.02 });
    this.tone('sine', 220, 1.1, { to: 880, gain: 0.22, atk: 0.02 });
    this.noise(0.9, { type: 'bandpass', freq: 550, freqTo: 5200, q: 1.2, gain: 0.34 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, 0.55, { gain: 0.16, delay: 0.08 * i }));
  }
  feverEnd() {
    this.tone('sine', 330, 0.38, { to: 164, gain: 0.16 });
    this.noise(0.28, { type: 'lowpass', freq: 1400, freqTo: 300, gain: 0.12 });
  }
  heartbeat() {
    if (!this.ensureRunning()) return;
    this.tone('sine', 64, 0.22, { to: 44, gain: 0.28, atk: 0.005 });
    this.tone('sine', 58, 0.18, { to: 40, gain: 0.2, delay: 0.16 });
  }
  tick() {
    if (!this.ensureRunning()) return;
    this.tone('triangle', 1320, 0.045, { gain: 0.14 });
  }

  update(dt, game) {
    if (!this.ready || this.muted || !game) return;
    if (game.mode !== 'run') { this.beatT = 0; return; }
    if (game.timeLeft <= 3.2) {
      this.beatT -= dt;
      const period = game.timeLeft <= 1.2 ? 0.34 : 0.62;
      if (this.beatT <= 0) { this.beatT = period; this.heartbeat(); }
    } else {
      this.beatT = 0;
    }
  }

  // ── 파괴 · 페이즈 · UI · 구매
  stageBreak() {
    this.noise(0.5, { type: 'lowpass', freq: 2800, freqTo: 180, gain: 0.48 });
    this.tone('triangle', 250, 0.5, { to: 55, gain: 0.32 });
  }
  materialCrack() {
    const mat = this.material;
    if (mat === 'vault') {
      this.tone('triangle', 660, 0.3, { to: 180, gain: 0.24 });
      this.noise(0.3, { type: 'bandpass', freq: 2600, freqTo: 800, q: 2, gain: 0.2 });
    } else if (mat === 'sphere') {
      this.tone('sine', 1800, 0.45, { to: 700, gain: 0.18 });
      this.noise(0.38, { type: 'highpass', freq: 3200, gain: 0.16 });
    } else if (mat === 'crystal') {
      this.noise(0.45, { type: 'bandpass', freq: 5200, freqTo: 1600, q: 3, gain: 0.22 });
      this.tone('triangle', 2600, 0.5, { to: 1200, gain: 0.15 });
    } else if (mat === 'monolith') {
      this.tone('sine', 95, 0.85, { to: 48, gain: 0.32 });
      this.noise(0.65, { type: 'lowpass', freq: 950, freqTo: 140, gain: 0.22 });
    } else {
      this.noise(0.42, { type: 'lowpass', freq: 1900, freqTo: 300, q: 0.8, gain: 0.28 });
    }
  }
  shatter() {
    this.tone('sine', 155, 1.15, { to: 24, gain: 0.68, atk: 0.002 });
    this.noise(1.2, { type: 'lowpass', freq: 6400, freqTo: 80, q: 0.5, gain: 0.62 });
    for (let i = 0; i < 5; i++) this.noise(0.35 + i * 0.08, { type: 'highpass', freq: 2600 + i * 900, gain: 0.14, delay: 0.04 * i });
    this.tone('triangle', 920, 0.7, { to: 220, gain: 0.22, delay: 0.035 });
  }
  roundClear() {
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone('sine', f, 0.75, { gain: 0.18, delay: 0.055 * i, atk: 0.015 }));
    this.tone('triangle', 98, 0.65, { gain: 0.24, to: 60, delay: 0.02 });
  }
  wallIn() {
    this.tone('sine', 55, 1.4, { gain: 0.38, atk: 0.15 });
    this.tone('sine', 82.4, 1.2, { gain: 0.26, atk: 0.2 });
    this.noise(1.2, { type: 'lowpass', freq: 320, freqTo: 1800, gain: 0.15, atk: 0.3 });
  }
  phase() {
    this.tone('sawtooth', 96, 0.68, { to: 46, gain: 0.3, atk: 0.01 });
    this.noise(0.65, { type: 'bandpass', freq: 950, freqTo: 240, q: 1.1, gain: 0.3 });
    this.tone('triangle', 240, 0.48, { to: 98, gain: 0.2, delay: 0.04 });
  }
  tierIn() {
    this.tone('sine', 61.7, 1.4, { gain: 0.32, atk: 0.2 });
    this.tone('sine', 92.5, 1.2, { gain: 0.22, atk: 0.25 });
    this.noise(1.2, { type: 'lowpass', freq: 420, freqTo: 2200, gain: 0.14, atk: 0.3 });
  }
  relic() {
    [659.25, 987.77, 1318.5].forEach((f, i) => this.tone('sine', f, 0.75, { gain: 0.22, delay: i * 0.07 }));
    this.noise(0.4, { type: 'bandpass', freq: 4400, gain: 0.12 });
  }
  unlock() { [523.25, 659.25, 880].forEach((f, i) => this.tone('triangle', f, 0.65, { gain: 0.18, delay: i * 0.08 })); }
  ui() { this.tone('sine', 680, 0.075, { gain: 0.18 }); this.noise(0.03, { type: 'highpass', freq: 5200, gain: 0.08 }); }
  buy() {
    this.tone('sine', 520, 0.16, { gain: 0.24 });
    this.tone('triangle', 780, 0.26, { gain: 0.22, delay: 0.065 });
    this.tone('sine', 1046.5, 0.32, { gain: 0.18, delay: 0.12 });
    this.noise(0.14, { type: 'bandpass', freq: 3400, gain: 0.1 });
  }
  error() { this.tone('square', 155, 0.12, { gain: 0.14 }); }
  endRun() {
    this.tone('sine', 220, 1.2, { to: 55, gain: 0.32 });
    this.tone('triangle', 164.81, 1.0, { to: 82, gain: 0.2 });
    this.noise(0.9, { type: 'lowpass', freq: 1200, freqTo: 120, gain: 0.2 });
  }
  rebirth() {
    [261.6, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('sine', f, 1.1, { gain: 0.2, delay: i * 0.075, atk: 0.015 }));
    this.noise(1.1, { type: 'bandpass', freq: 650, freqTo: 6200, q: 0.8, gain: 0.24 });
  }

  handle(events) {
    if (!this.ready || this.muted) return;
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': if (!ev.hit) this.whiff(); break;
        case 'cut': this.cut(ev.kind === 'iai' ? 1.2 : ev.kind === 'scratch' ? 0.25 : 0.75, ev.kind === 'iai', ev.combo || 0); break;
        case 'slam': this.hammer(); break;
        case 'hit':
          this.hit(!!ev.heavy, !!ev.crit);
          if (ev.gold > 0.6) this.gold(ev.gold);
          break;
        case 'core': this.core(); break;
        case 'stage': this.stageBreak(); this.materialCrack(); break;
        case 'seal': this.tick(); break;
        case 'awaken': this.rebirth(); break;
        case 'fever': if (ev.on) this.fever(); else this.feverEnd(); break;
        case 'break': this.shatter(); break;
        case 'clear': this.roundClear(); break;
        case 'relic': this.relic(); break;
        case 'starBuy': this.buy(); break;
        case 'unlock': this.unlock(); break;
        case 'tabUnlock': this.unlock(); break;
        case 'tier': this.tierIn(); break;
        case 'wall': this.wallIn(); break;
        case 'phase': this.phase(); break;
        case 'milestone': this.relic(); break;
        case 'end': this.endRun(); break;
        case 'feverOff': this.feverEnd(); break;
        case 'rebirth': this.rebirth(); break;
        case 'beamOn': this.startDrill(); break;
        case 'beamOff': this.stopDrill(); break;
        default: break;
      }
    }
    if (this.drill) this.setDrillHeat(this.heatRef || 0);
  }
}
