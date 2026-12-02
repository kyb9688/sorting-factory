// MONOLITH BREAKER — WebAudio 프로시저럴 사운드
// 외부 음원 없음. 오실레이터와 노이즈만으로 만든다.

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
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp).connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.6 + last * 2.2;
    }
    this.noiseBuf = buf;
    this.ready = true;
    this.buildAmbient();
  }

  resume() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime + 0.15);
    }
    if (this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime);
      this.music.gain.linearRampToValueAtTime(this.muted ? 0 : 0.05, this.ctx.currentTime + 0.2);
    }
  }

  buildAmbient() {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = this.muted ? 0 : 0.05;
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
    });
    this.music = g;
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  noise(dur, opts = {}) {
    if (!this.ready) return null;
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
    const peak = opts.gain == null ? 0.25 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.006));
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
    if (!this.ready) return null;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    const t = this.now() + (opts.delay || 0);
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    const peak = opts.gain == null ? 0.13 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
    return { o, g };
  }

  // ── 무기
  slash(power = 1) {
    const p = Math.min(1.4, 0.6 + power * 0.5);
    this.noise(0.14, { type: 'bandpass', freq: 4200, freqTo: 900, q: 1.6, gain: 0.15 * p });
    this.tone('sawtooth', 1800, 0.1, { to: 420, gain: 0.03 * p });
    this.noise(0.05, { type: 'highpass', freq: 5200, gain: 0.045 * p });
  }
  whiff() { this.noise(0.09, { type: 'bandpass', freq: 2400, freqTo: 700, q: 2, gain: 0.045 }); }
  hammer() {
    this.tone('sine', 118, 0.42, { to: 34, gain: 0.46, atk: 0.004 });
    this.tone('triangle', 74, 0.3, { to: 30, gain: 0.2, atk: 0.003 });
    this.noise(0.24, { type: 'lowpass', freq: 900, freqTo: 120, q: 0.6, gain: 0.3 });
    this.noise(0.04, { type: 'highpass', freq: 3600, gain: 0.08 });
  }
  startDrill() {
    if (!this.ready || this.drill) return;
    const ctx = this.ctx;
    const t = this.now();
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 68;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 137;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.08);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 1.1;
    const ng = ctx.createGain(); ng.gain.value = 0.055;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 15;
    const lg = ctx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg).connect(ng.gain);
    o.connect(f); o2.connect(f); f.connect(g).connect(this.master);
    n.connect(nf).connect(ng).connect(this.master);
    o.start(); o2.start(); n.start(); lfo.start();
    this.drill = { o, o2, n, lfo, f, g, ng };
  }
  setDrillHeat(heat) {
    if (!this.drill) return;
    const t = this.now();
    this.drill.f.frequency.setTargetAtTime(700 + heat * 900, t, 0.08);
    this.drill.ng.gain.setTargetAtTime(0.05 + Math.min(0.06, heat * 0.03), t, 0.1);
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

  // ── 약점 · 피버
  seal() {
    const t = this.now();
    if (t - this.lastSeal < 0.05) return;
    this.lastSeal = t;
    this.tone('sine', 1046.5, 0.35, { gain: 0.08 });
    this.tone('sine', 1568, 0.45, { gain: 0.055, delay: 0.05 });
    this.noise(0.12, { type: 'highpass', freq: 6000, gain: 0.04 });
  }
  fever() {
    this.tone('sawtooth', 110, 0.9, { to: 440, gain: 0.1, atk: 0.02 });
    this.tone('sine', 220, 1.2, { to: 880, gain: 0.08, atk: 0.02 });
    this.noise(1.0, { type: 'bandpass', freq: 500, freqTo: 5200, q: 1.2, gain: 0.16 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, 0.6, { gain: 0.05, delay: 0.1 * i }));
  }

  // ── 파괴
  stageBreak() {
    this.noise(0.5, { type: 'lowpass', freq: 2400, freqTo: 200, gain: 0.28 });
    this.tone('triangle', 240, 0.5, { to: 60, gain: 0.12 });
  }
  armorShed() {
    this.tone('square', 320, 0.18, { to: 120, gain: 0.05 });
    this.noise(0.3, { type: 'bandpass', freq: 3200, freqTo: 900, q: 2, gain: 0.09 });
  }
  shatter() {
    this.tone('sine', 150, 1.1, { to: 26, gain: 0.42, atk: 0.003 });
    this.noise(1.2, { type: 'lowpass', freq: 5200, freqTo: 90, q: 0.5, gain: 0.4 });
    for (let i = 0; i < 5; i++) this.noise(0.35 + i * 0.1, { type: 'highpass', freq: 2400 + i * 900, gain: 0.045, delay: 0.05 * i });
    this.tone('triangle', 880, 0.7, { to: 220, gain: 0.07, delay: 0.04 });
  }
  roundClear() {
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone('sine', f, 0.9, { gain: 0.06, delay: 0.06 * i, atk: 0.02 }));
    this.tone('triangle', 98, 0.8, { gain: 0.1, to: 60, delay: 0.02 });
  }
  wallIn() {
    this.tone('sine', 55, 1.6, { gain: 0.2, atk: 0.2 });
    this.tone('sine', 82.4, 1.4, { gain: 0.12, atk: 0.25 });
    this.noise(1.4, { type: 'lowpass', freq: 300, freqTo: 1600, gain: 0.05, atk: 0.4 });
  }
  tierIn() {
    this.tone('sine', 61.7, 1.6, { gain: 0.16, atk: 0.3 });
    this.tone('sine', 92.5, 1.4, { gain: 0.09, atk: 0.35 });
    this.noise(1.4, { type: 'lowpass', freq: 400, freqTo: 2200, gain: 0.045, atk: 0.4 });
  }
  relic() {
    [659.25, 987.77, 1318.5].forEach((f, i) => this.tone('sine', f, 0.7, { gain: 0.05, delay: i * 0.08 }));
    this.noise(0.4, { type: 'bandpass', freq: 4200, gain: 0.03 });
  }
  card() {
    this.tone('sine', 659.25, 0.4, { gain: 0.08 });
    this.tone('sine', 987.77, 0.55, { gain: 0.05, delay: 0.07 });
    this.noise(0.12, { type: 'highpass', freq: 4200, gain: 0.04 });
  }
  forgeOpen() {
    this.tone('sine', 523.25, 0.6, { gain: 0.045, delay: 0.02 });
    this.tone('sine', 783.99, 0.7, { gain: 0.035, delay: 0.1 });
    this.noise(0.3, { type: 'bandpass', freq: 1800, gain: 0.035 });
  }
  unlock() { [523.25, 659.25, 880].forEach((f, i) => this.tone('triangle', f, 0.7, { gain: 0.05, delay: i * 0.09 })); }
  crit() {
    this.noise(0.09, { type: 'highpass', freq: 5800, gain: 0.08 });
    this.tone('square', 1240, 0.09, { to: 700, gain: 0.03 });
  }
  ui() { this.tone('sine', 620, 0.09, { gain: 0.045 }); this.noise(0.03, { type: 'highpass', freq: 5200, gain: 0.018 }); }
  buy() {
    this.tone('sine', 440, 0.2, { gain: 0.055 });
    this.tone('sine', 660, 0.35, { gain: 0.045, delay: 0.08 });
    this.noise(0.16, { type: 'bandpass', freq: 3200, gain: 0.028 });
  }
  error() { this.tone('square', 150, 0.12, { gain: 0.035 }); }
  endRun() {
    this.tone('sine', 220, 1.4, { to: 55, gain: 0.18 });
    this.tone('triangle', 164.81, 1.2, { to: 82, gain: 0.09 });
    this.noise(1.0, { type: 'lowpass', freq: 1200, freqTo: 120, gain: 0.09 });
  }

  handle(events) {
    if (!this.ready) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': if (ev.hit) this.slash(1); else this.whiff(); break;
        case 'slam': this.hammer(); break;
        case 'hit': if (ev.crit) this.crit(); break;
        case 'stage': this.stageBreak(); this.armorShed(); break;
        case 'break': this.shatter(); break;
        case 'clear': this.roundClear(); break;
        case 'forge': this.forgeOpen(); break;
        case 'card': this.card(); break;
        case 'unlock': this.unlock(); break;
        case 'tier': this.tierIn(); break;
        case 'wall': this.wallIn(); break;
        case 'end': this.endRun(); break;
        case 'beamOn': this.startDrill(); break;
        case 'beamOff': this.stopDrill(); break;
        default: break;
      }
    }
    if (this.drill) this.setDrillHeat(this.heatRef || 0);
  }
}
