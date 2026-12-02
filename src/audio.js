// MONOLITH BREAKER — WebAudio 프로시저럴 사운드 (v2)
// 외부 음원 없음. 오실레이터와 노이즈만으로 만든다.
// 첫 클릭/터치에서 확실히 언락되고, 참격 · 파쇄 · 타격 · 골드 · 코어 소리를 크고 찰지게.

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
    this.tierKind = 'rock';
    this.ambientOsc = [];
    this.ambientGain = null;
    this.beatT = 0;
    this.reduced = false;
    this.lastBeat = 0;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.95;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 14;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.55 + last * 2.2;
    }
    this.noiseBuf = buf;
    this.ready = true;
    this.buildAmbient();
    // 무음 버퍼를 한 번 재생해 모바일 잠금을 확실히 푼다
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
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.ready = true;
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.95, this.ctx.currentTime + 0.12);
    }
    if (this.music && this.ctx) {
      this.music.gain.cancelScheduledValues(this.ctx.currentTime);
      this.music.gain.linearRampToValueAtTime(this.muted ? 0 : 0.045, this.ctx.currentTime + 0.2);
    }
    if (this.muted && this.drill) this.stopDrill();
  }

  buildAmbient() {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = this.muted ? 0 : 0.045;
    g.connect(this.master);
    const freqs = [55, 82.5, 110, 164.81];
    this.roomTone = freqs;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = (i - 1.5) * 6;
      const og = ctx.createGain();
      og.gain.value = 0.3 / (i + 1);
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

  // 장소가 바뀌면 저음을 조율한다 — 금고는 낮고 둔탁하게, 융합로는 맑고 높게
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
    if (!this.ready || this.muted) return null;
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
    const peak = (opts.gain == null ? 0.25 : opts.gain) * this.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.004));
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
    if (!this.ready || this.muted) return null;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    const t = this.now() + (opts.delay || 0);
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    const peak = (opts.gain == null ? 0.13 : opts.gain) * this.vol;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + (opts.atk || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
    return { o, g };
  }

  // ── 참격
  // combo: 연격 수 — 높을수록 음이 조금씩 올라가 손맛이 리듬으로 들린다
  cut(quality = 0.6, iai = false, combo = 0) {
    const q = Math.min(1.3, 0.55 + quality * 0.7);
    const rise = Math.min(8, combo | 0) * 46;
    this.noise(iai ? 0.2 : 0.13, { type: 'bandpass', freq: (iai ? 5200 : 4200) + rise, freqTo: 900 + rise * 0.2, q: 1.7, gain: (iai ? 0.34 : 0.22) * q, atk: 0.002 });
    this.tone('sawtooth', (iai ? 2400 : 1800) + rise, iai ? 0.16 : 0.1, { to: 380 + rise * 0.3, gain: (iai ? 0.09 : 0.05) * q });
    this.noise(0.06, { type: 'highpass', freq: 6200 + rise, gain: 0.075 * q });
    // 베는 재질의 결
    if (this.material === 'vault') this.tone('triangle', 760, 0.09, { to: 520, gain: 0.05 * q });
    else if (this.material === 'crystal') this.noise(0.13, { type: 'highpass', freq: 7200, gain: 0.06 * q });
    else if (this.material === 'monolith') this.tone('sine', 150, 0.2, { to: 70, gain: 0.05 * q });
    if (iai) {
      this.tone('triangle', 1760, 0.3, { gain: 0.05, delay: 0.01 });
      this.tone('triangle', 2640, 0.26, { gain: 0.03, delay: 0.02 });
    }
  }
  whiff() { this.noise(0.1, { type: 'bandpass', freq: 2600, freqTo: 700, q: 2.2, gain: 0.07 }); }
  hit(heavy = false, crit = false) {
    const t = this.now();
    if (t - this.lastHit < 0.035) return;
    this.lastHit = t;
    // 같은 소리가 반복되지 않게 매번 조금씩 음을 흘린다
    const jitter = 0.94 + Math.random() * 0.14;
    this.tone('sine', (heavy ? 150 : 190) * jitter, heavy ? 0.3 : 0.13, { to: heavy ? 40 : 70, gain: heavy ? 0.5 : 0.24, atk: 0.002 });
    this.noise(heavy ? 0.22 : 0.07, { type: 'lowpass', freq: heavy ? 1400 : 2200, freqTo: 160, q: 0.7, gain: heavy ? 0.34 : 0.16 });
    // 재질 레이어 — 금속은 쇳소리, 결정은 맑은 울림, 공허는 낮게 일그러진 울림
    const mat = this.material;
    if (mat === 'vault') this.tone('triangle', 880 * jitter, 0.16, { to: 420, gain: heavy ? 0.09 : 0.045 });
    else if (mat === 'sphere') this.tone('sine', 1480 * jitter, 0.2, { to: 990, gain: heavy ? 0.06 : 0.03 });
    else if (mat === 'crystal') this.tone('triangle', 2340 * jitter, 0.24, { to: 1500, gain: heavy ? 0.07 : 0.035 });
    else if (mat === 'monolith') this.tone('sine', 132 * jitter, 0.42, { to: 96, gain: heavy ? 0.1 : 0.05 });
    else this.noise(heavy ? 0.14 : 0.06, { type: 'bandpass', freq: 900 * jitter, freqTo: 320, q: 1.2, gain: heavy ? 0.1 : 0.05 });
    if (crit) {
      this.tone('square', 1500, 0.09, { to: 700, gain: 0.05 });
      this.noise(0.1, { type: 'highpass', freq: 6400, gain: 0.09 });
    }
  }
  gold(amount = 1) {
    const t = this.now();
    if (t - this.lastGold < 0.09) return;
    this.lastGold = t;
    const base = 1250 + Math.min(900, amount * 3);
    this.tone('sine', base, 0.09, { gain: 0.055 });
    this.tone('sine', base * 1.5, 0.12, { gain: 0.033, delay: 0.02 });
  }
  core() {
    [784, 1046, 1318, 1568].forEach((f, i) => this.tone('triangle', f, 0.55, { gain: 0.07, delay: i * 0.055 }));
    this.noise(0.5, { type: 'bandpass', freq: 3800, freqTo: 1200, q: 1.2, gain: 0.08 });
    this.tone('sine', 196, 0.5, { to: 98, gain: 0.12 });
  }
  hammer() {
    this.tone('sine', 118, 0.45, { to: 32, gain: 0.62, atk: 0.003 });
    this.tone('triangle', 74, 0.3, { to: 28, gain: 0.28, atk: 0.002 });
    this.noise(0.26, { type: 'lowpass', freq: 1000, freqTo: 110, q: 0.6, gain: 0.38 });
    this.noise(0.05, { type: 'highpass', freq: 3800, gain: 0.11 });
  }
  startDrill() {
    if (!this.ready || this.drill || this.muted) return;
    const ctx = this.ctx;
    const t = this.now();
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 68;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 137;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.06);
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 1.1;
    const ng = ctx.createGain(); ng.gain.value = 0.075;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 15;
    const lg = ctx.createGain(); lg.gain.value = 0.04;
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
    this.drill.ng.gain.setTargetAtTime(0.06 + Math.min(0.07, heat * 0.04), t, 0.1);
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
    this.tone('sine', 1046.5, 0.35, { gain: 0.1 });
    this.tone('sine', 1568, 0.45, { gain: 0.07, delay: 0.05 });
    this.noise(0.14, { type: 'highpass', freq: 6000, gain: 0.05 });
  }
  fever() {
    this.tone('sawtooth', 110, 0.9, { to: 440, gain: 0.14, atk: 0.02 });
    this.tone('sine', 220, 1.2, { to: 880, gain: 0.1, atk: 0.02 });
    this.noise(1.0, { type: 'bandpass', freq: 500, freqTo: 5200, q: 1.2, gain: 0.2 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, 0.6, { gain: 0.06, delay: 0.1 * i }));
  }
  feverEnd() {
    this.tone('sine', 330, 0.42, { to: 164, gain: 0.07 });
    this.noise(0.3, { type: 'lowpass', freq: 1400, freqTo: 300, gain: 0.05 });
  }
  // 남은 시간이 3초 아래로 떨어지면 조여 오는 심장박동
  heartbeat() {
    if (!this.ready || this.muted) return;
    this.tone('sine', 62, 0.24, { to: 44, gain: 0.16, atk: 0.006 });
    this.tone('sine', 58, 0.2, { to: 40, gain: 0.1, delay: 0.17 });
  }
  tick() {
    if (!this.ready || this.muted) return;
    this.tone('square', 1200, 0.04, { gain: 0.05 });
  }

  // 프레임마다 불리는 시간 기반 사운드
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

  // ── 파괴
  stageBreak() {
    this.noise(0.55, { type: 'lowpass', freq: 2600, freqTo: 180, gain: 0.34 });
    this.tone('triangle', 240, 0.55, { to: 55, gain: 0.16 });
  }

  // 표면이 갈라질 때 재질별 부서지는 소리
  materialCrack() {
    const mat = this.material;
    if (mat === 'vault') {
      this.tone('triangle', 620, 0.3, { to: 180, gain: 0.11 });
      this.noise(0.3, { type: 'bandpass', freq: 2600, freqTo: 800, q: 2, gain: 0.08 });
    } else if (mat === 'sphere') {
      this.tone('sine', 1800, 0.5, { to: 700, gain: 0.07 });
      this.noise(0.4, { type: 'highpass', freq: 3200, gain: 0.06 });
    } else if (mat === 'crystal') {
      this.noise(0.5, { type: 'bandpass', freq: 5200, freqTo: 1600, q: 3, gain: 0.09 });
      this.tone('triangle', 2600, 0.6, { to: 1200, gain: 0.05 });
    } else if (mat === 'monolith') {
      this.tone('sine', 90, 0.9, { to: 48, gain: 0.16 });
      this.noise(0.7, { type: 'lowpass', freq: 900, freqTo: 140, gain: 0.1 });
    } else {
      this.noise(0.45, { type: 'lowpass', freq: 1800, freqTo: 300, q: 0.8, gain: 0.14 });
    }
  }
  shatter() {
    this.tone('sine', 150, 1.2, { to: 24, gain: 0.55, atk: 0.002 });
    this.noise(1.3, { type: 'lowpass', freq: 6200, freqTo: 80, q: 0.5, gain: 0.5 });
    for (let i = 0; i < 6; i++) this.noise(0.4 + i * 0.1, { type: 'highpass', freq: 2400 + i * 900, gain: 0.06, delay: 0.05 * i });
    this.tone('triangle', 880, 0.75, { to: 220, gain: 0.09, delay: 0.04 });
  }
  roundClear() {
    [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone('sine', f, 0.9, { gain: 0.07, delay: 0.06 * i, atk: 0.02 }));
    this.tone('triangle', 98, 0.7, { gain: 0.12, to: 60, delay: 0.02 });
  }
  wallIn() {
    this.tone('sine', 55, 1.6, { gain: 0.26, atk: 0.2 });
    this.tone('sine', 82.4, 1.4, { gain: 0.16, atk: 0.25 });
    this.noise(1.4, { type: 'lowpass', freq: 300, freqTo: 1600, gain: 0.06, atk: 0.4 });
  }
  // 벽 보스가 장갑을 벗겨내고 격노하는 순간
  phase() {
    this.tone('sawtooth', 92, 0.7, { to: 46, gain: 0.16, atk: 0.01 });
    this.noise(0.7, { type: 'bandpass', freq: 900, freqTo: 240, q: 1.1, gain: 0.16 });
    this.tone('triangle', 220, 0.5, { to: 98, gain: 0.08, delay: 0.05 });
  }
  tierIn() {
    this.tone('sine', 61.7, 1.6, { gain: 0.2, atk: 0.3 });
    this.tone('sine', 92.5, 1.4, { gain: 0.12, atk: 0.35 });
    this.noise(1.4, { type: 'lowpass', freq: 400, freqTo: 2200, gain: 0.05, atk: 0.4 });
  }
  relic() {
    [659.25, 987.77, 1318.5].forEach((f, i) => this.tone('sine', f, 0.8, { gain: 0.07, delay: i * 0.08 }));
    this.noise(0.45, { type: 'bandpass', freq: 4200, gain: 0.04 });
  }
  card() {
    this.tone('sine', 659.25, 0.4, { gain: 0.1 });
    this.tone('sine', 987.77, 0.55, { gain: 0.06, delay: 0.07 });
  }
  unlock() { [523.25, 659.25, 880].forEach((f, i) => this.tone('triangle', f, 0.7, { gain: 0.06, delay: i * 0.09 })); }
  ui() { this.tone('sine', 620, 0.08, { gain: 0.06 }); this.noise(0.03, { type: 'highpass', freq: 5200, gain: 0.02 }); }
  buy() {
    this.tone('sine', 440, 0.2, { gain: 0.08 });
    this.tone('sine', 660, 0.35, { gain: 0.06, delay: 0.08 });
    this.noise(0.16, { type: 'bandpass', freq: 3200, gain: 0.035 });
  }
  error() { this.tone('square', 150, 0.12, { gain: 0.05 }); }
  endRun() {
    this.tone('sine', 220, 1.4, { to: 55, gain: 0.22 });
    this.tone('triangle', 164.81, 1.2, { to: 82, gain: 0.12 });
    this.noise(1.0, { type: 'lowpass', freq: 1200, freqTo: 120, gain: 0.11 });
  }
  rebirth() {
    [261.6, 392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone('sine', f, 1.2, { gain: 0.08, delay: i * 0.09, atk: 0.02 }));
    this.noise(1.2, { type: 'bandpass', freq: 600, freqTo: 6000, q: 0.8, gain: 0.12 });
  }

  handle(events) {
    if (!this.ready) return;
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': if (!ev.hit) this.whiff(); break;
        case 'cut': this.cut(ev.kind === 'iai' ? 1.2 : ev.kind === 'scratch' ? 0.2 : 0.7, ev.kind === 'iai', ev.combo || 0); break;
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
