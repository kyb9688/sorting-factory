// 쓱싹 분류대 v16.1 (20261202v16.1) — ATELIER UNIFIED
// 원본 헤더: 쓱싹 분류대 v15 — ASMR 사운드 엔진
//
// 장비마다 소리가 다르다: 젓가락은 '톡톡' 나무 타격, 자석 주걱은 '스윽' 바람,
// 소용돌이는 물결, 프리즘은 유리 같은 음파. 위에 착지 아르페지오·기믹 사운드가 겹친다.
// 모든 소리는 WebAudio로 즉석 합성한다(외부 샘플 없음).

const PENTA = [
  523.25, 587.33, 659.25, 783.99, 880.0,      // C5 D5 E5 G5 A5
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0,  // C6 D6 E6 G6 A6
  2093.0, 2349.32, 2637.02                    // C7 D7 E7
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.amb = null;
    this.reverb = null;
    this.muted = false;
    this.ready = false;
    this.landCount = 0;
    this.sweepGain = null;
    this.sweepFilter = null;
    this.noiseBuf = null;
    this.ambientOn = false;
    this.lastCapture = 0;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // 공간감 — 짧은 피드백 딜레이 두 겹으로 방 울림을 만든다.
    this.reverb = ctx.createGain();
    this.reverb.gain.value = 0.5;
    const d1 = ctx.createDelay(0.5);
    d1.delayTime.value = 0.083;
    const d2 = ctx.createDelay(0.5);
    d2.delayTime.value = 0.137;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    this.reverb.connect(d1);
    d1.connect(lp);
    lp.connect(fb);
    fb.connect(d2);
    d2.connect(lp);
    lp.connect(this.master);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.85;
    this.sfx.connect(this.master);
    this.sfx.connect(d1);

    this.amb = ctx.createGain();
    this.amb.gain.value = 0.0;
    this.amb.connect(this.master);

    this.noiseBuf = this.makeNoise(1.4);
    this.buildSweep();
    this.ready = true;
    return ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (!this.ambientOn) {
      this.ambientOn = true;
      this.startAmbient();
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  makeNoise(sec) {
    const ctx = this.ctx;
    const n = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ───────────────────────────────────────────────────────────── 기본 발진기
  tone(freq, opt = {}) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return null;
    const t0 = this.now + (opt.delay || 0);
    const dur = opt.dur || 0.26;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opt.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * opt.slide), t0 + dur);
    const peak = (opt.gain == null ? 0.12 : opt.gain);
    const atk = opt.attack == null ? 0.004 : opt.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out = osc;
    if (opt.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opt.lp;
      out.connect(f);
      out = f;
    }
    out.connect(g);
    g.connect(this.sfx);
    if (opt.rev) {
      const send = ctx.createGain();
      send.gain.value = opt.rev;
      g.connect(send);
      send.connect(this.reverb);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    return { osc, g };
  }

  noise(opt = {}) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return null;
    const t0 = this.now + (opt.delay || 0);
    const dur = opt.dur || 0.12;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opt.type || 'bandpass';
    f.frequency.setValueAtTime(opt.freq || 2400, t0);
    if (opt.sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, opt.sweepTo), t0 + dur);
    f.Q.value = opt.q == null ? 0.8 : opt.q;
    const g = ctx.createGain();
    const peak = opt.gain == null ? 0.08 : opt.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opt.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    if (opt.rev) {
      const send = ctx.createGain();
      send.gain.value = opt.rev;
      g.connect(send);
      send.connect(this.reverb);
    }
    src.start(t0);
    src.stop(t0 + dur + 0.03);
    return g;
  }

  // ───────────────────────────────────────────────────────────── 연속 바람
  buildSweep() {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    src.start();
    this.sweepGain = g;
    this.sweepFilter = f;
  }

  setSweep(speed01) {
    if (!this.ready || !this.sweepGain) return;
    const t = this.now;
    const k = Math.max(0, Math.min(1, speed01));
    const target = this.muted ? 0 : 0.004 + k * 0.055;
    this.sweepGain.gain.setTargetAtTime(target, t, 0.08);
    this.sweepFilter.frequency.setTargetAtTime(700 + k * 2600, t, 0.1);
  }

  // ───────────────────────────────────────────────────────────── 게임 이벤트
  start() {
    this.resume();
    this.landCount = 0;
    this.tone(392, { type: 'triangle', dur: 0.5, gain: 0.06, rev: 0.4 });
    this.tone(587.33, { type: 'sine', dur: 0.7, gain: 0.05, delay: 0.08, rev: 0.5 });
    this.tone(783.99, { type: 'sine', dur: 0.9, gain: 0.04, delay: 0.16, rev: 0.6 });
  }

  pour(n) {
    if (!this.ready) return;
    const c = Math.min(10, Math.max(1, Math.round((n || 4) / 6)));
    this.noise({ freq: 1600, sweepTo: 700, q: 0.6, dur: 0.22, gain: 0.035 });
    for (let i = 0; i < c; i++) {
      this.tone(240 + Math.random() * 320, { type: 'triangle', dur: 0.05, gain: 0.02, delay: 0.02 + Math.random() * 0.13 });
    }
  }

  capture() {
    if (!this.ready) return;
    const t = this.now;
    if (t - this.lastCapture < 0.035) return;   // 초당 28회로 제한
    this.lastCapture = t;
    this.noise({ freq: 3200, q: 2.6, dur: 0.045, gain: 0.022 });
  }

  launch() {
    if (!this.ready) return;
    this.tone(880 + Math.random() * 240, { type: 'sine', dur: 0.07, gain: 0.016, slide: 1.6 });
  }

  landing(tier, crit, gold) {
    if (!this.ready) return;
    if (this.landCount < 999) this.landCount++;
    const step = Math.min(PENTA.length - 1, this.landCount % (PENTA.length + 3));
    const freq = PENTA[step];
    this.tone(freq, { type: 'sine', dur: 0.24, gain: 0.075, attack: 0.003, rev: 0.5 });
    this.tone(freq * 2.01, { type: 'triangle', dur: 0.13, gain: 0.02, rev: 0.35 });
    // 부드러운 착지 '톡'
    this.noise({ freq: 2600, q: 1.4, dur: 0.03, gain: 0.016 });
    if (gold) {
      this.tone(freq * 3, { type: 'sine', dur: 0.4, gain: 0.045, delay: 0.01, rev: 0.7 });
      this.tone(freq * 4.03, { type: 'sine', dur: 0.3, gain: 0.02, delay: 0.03, rev: 0.7 });
    }
    if (crit) {
      this.tone(freq * 2, { type: 'sine', dur: 0.5, gain: 0.06, rev: 0.8 });
      this.tone(freq * 3.02, { type: 'sine', dur: 0.42, gain: 0.03, delay: 0.02, rev: 0.8 });
      this.noise({ freq: 6000, q: 1.2, dur: 0.13, gain: 0.03, rev: 0.4 });
    }
    if (tier >= 4) {
      // 고콤보 — 반짝이는 배음이 계속 깔린다
      this.tone(freq * 1.5, { type: 'sine', dur: 0.32, gain: 0.02, rev: 0.6 });
    }
  }

  comboBreak() {
    if (!this.ready) return;
    this.landCount = 0;
    this.tone(330, { type: 'triangle', dur: 0.26, gain: 0.05, slide: 0.7, rev: 0.3 });
    this.tone(247, { type: 'sine', dur: 0.3, gain: 0.04, slide: 0.7, delay: 0.04, rev: 0.3 });
  }

  wave() {
    if (!this.ready) return;
    const seq = [659.25, 783.99, 1046.5, 1318.51];
    seq.forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.4, gain: 0.055, delay: i * 0.055, rev: 0.6 }));
    this.noise({ freq: 4200, q: 1.1, dur: 0.32, gain: 0.025, rev: 0.5 });
  }

  warn() {
    if (!this.ready) return;
    // 심장 박동 두 번
    [0, 0.34].forEach((dl) => {
      this.tone(78, { type: 'sine', dur: 0.22, gain: 0.11, delay: dl });
      this.tone(156, { type: 'sine', dur: 0.12, gain: 0.03, delay: dl });
    });
    this.tone(1320, { type: 'triangle', dur: 0.08, gain: 0.03, delay: 0.7 });
  }

  tick() {
    if (!this.ready) return;
    this.tone(1760, { type: 'sine', dur: 0.045, gain: 0.03 });
  }

  fever() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t0 = this.now;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t0);
    osc.frequency.exponentialRampToValueAtTime(1760, t0 + 0.6);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t0);
    f.frequency.exponentialRampToValueAtTime(6000, t0 + 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    osc.connect(f); f.connect(g); g.connect(this.sfx);
    const send = ctx.createGain(); send.gain.value = 0.6; g.connect(send); send.connect(this.reverb);
    osc.start(t0); osc.stop(t0 + 1.15);
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((fr, i) => {
      this.tone(fr, { type: 'sine', dur: 0.7, gain: 0.04, delay: 0.06 * i, rev: 0.7 });
    });
  }

  feverEnd() {
    if (!this.ready) return;
    this.tone(523.25, { type: 'sine', dur: 0.5, gain: 0.04, slide: 0.5, rev: 0.5 });
  }

  resonance() {
    if (!this.ready) return;
    [1174.66, 1567.98, 2093.0, 2637.02].forEach((f, i) => {
      this.tone(f, { type: 'sine', dur: 1.0, gain: 0.045, delay: i * 0.07, rev: 0.9 });
    });
    this.noise({ freq: 7000, q: 0.9, dur: 0.7, gain: 0.02, rev: 0.8 });
  }

  // 그릇 잭팟 — 색이 터지는 환호
  jackpot() {
    if (!this.ready) return;
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    seq.forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.5, gain: 0.06, delay: i * 0.045, rev: 0.75 }));
    this.tone(130.81, { type: 'triangle', dur: 0.5, gain: 0.09, slide: 0.7 });
    this.noise({ freq: 4200, sweepTo: 9000, q: 0.8, dur: 0.4, gain: 0.035, rev: 0.6 });
  }

  // 대왕 결정체 강림 — 낮게 깔리는 공명
  bossSpawn() {
    if (!this.ready) return;
    this.tone(55, { type: 'sine', dur: 1.6, gain: 0.14, slide: 1.4 });
    this.tone(110, { type: 'triangle', dur: 1.4, gain: 0.05, slide: 1.3, rev: 0.7 });
    this.tone(220, { type: 'sine', dur: 1.2, gain: 0.035, delay: 0.1, rev: 0.8 });
    this.noise({ freq: 300, sweepTo: 2200, q: 1.2, dur: 1.1, gain: 0.05, rev: 0.6 });
  }

  // 대왕 결정체 파쇄 — 유리 산산조각 + 대형 코드
  bossKill() {
    if (!this.ready) return;
    this.noise({ freq: 7000, sweepTo: 400, q: 0.6, dur: 0.9, gain: 0.16, rev: 0.5 });
    [261.63, 392.0, 523.25, 783.99, 1046.5, 1567.98].forEach((f, i) => {
      this.tone(f, { type: 'sine', dur: 1.1, gain: 0.055, delay: i * 0.055, rev: 0.85 });
    });
    this.tone(65.41, { type: 'sine', dur: 1.4, gain: 0.13, slide: 0.6 });
  }

  augment() {
    if (!this.ready) return;
    [392.0, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.5, gain: 0.04, delay: i * 0.07, rev: 0.7 }));
    this.noise({ freq: 6000, q: 1.4, dur: 0.2, gain: 0.02, rev: 0.5 });
  }

  shatter() {    if (!this.ready) return;
    this.noise({ freq: 5200, sweepTo: 900, q: 0.7, dur: 0.3, gain: 0.11, rev: 0.4 });
    this.tone(150, { type: 'triangle', dur: 0.28, gain: 0.08, slide: 0.5 });
    this.tone(2400, { type: 'sine', dur: 0.4, gain: 0.03, delay: 0.02, rev: 0.6 });
  }

  shock() {
    if (!this.ready) return;
    this.tone(62, { type: 'sine', dur: 0.5, gain: 0.16, slide: 0.7 });
    this.noise({ freq: 1400, sweepTo: 120, q: 0.5, dur: 0.45, gain: 0.13, rev: 0.5 });
    this.noise({ freq: 6000, q: 1.4, dur: 0.14, gain: 0.05, rev: 0.3 });
  }

  // ───────────────────────────────────────────── v15.1 방향 스치기
  swipe(n, wrong) {
    if (!this.ready) return;
    const t = this.now;
    if (t - (this.lastSwipe || 0) < 0.045) return;
    this.lastSwipe = t;
    // 빠르게 지나가는 바람 — 얇은 노이즈 스윕
    this.noise({ freq: 700, sweepTo: 2600, q: 0.9, dur: 0.075, gain: 0.024 + Math.min(0.02, (n || 0) * 0.003), rev: 0.2 });
    this.tone(520 + Math.min(500, (n || 1) * 60), { type: 'triangle', dur: 0.05, gain: 0.013, slide: 1.2 });
    if (wrong) this.tone(210, { type: 'sine', dur: 0.09, gain: 0.016, slide: 0.8 });
  }

  miss(hadCombo) {
    if (!this.ready) return;
    // 그릇 테두리에 톡 튕기고 굴러 돌아오는 둔탁한 소리
    this.noise({ freq: 900, sweepTo: 420, q: 1.6, dur: 0.12, gain: 0.05 });
    this.tone(hadCombo ? 180 : 260, { type: 'sine', dur: 0.14, gain: 0.028, slide: 0.72 });
    if (hadCombo) this.tone(140, { type: 'triangle', dur: 0.2, gain: 0.018, delay: 0.06, slide: 0.8 });
  }

  // ───────────────────────────────────────────── v15 장비 · 기믹 소리
  flick(n, stones) {
    if (!this.ready) return;
    const t = this.now;
    if (t - (this.lastFlick || 0) < 0.045) return;
    this.lastFlick = t;
    // 나무 젓가락 '톡' — 짧고 가벼운 타격
    this.noise({ freq: 2400, sweepTo: 900, q: 2.2, dur: 0.055, gain: 0.038 });
    this.tone(420 + Math.random() * 260, { type: 'triangle', dur: 0.06, gain: 0.022, slide: 1.3 });
    if (stones) this.noise({ freq: 1200, sweepTo: 300, q: 0.8, dur: 0.18, gain: 0.07 });
    void n;
  }

  supply() {
    if (!this.ready) return;
    const t = this.now;
    if (t - (this.lastSupply || 0) < 0.16) return;
    this.lastSupply = t;
    this.noise({ freq: 900, sweepTo: 2400, q: 0.7, dur: 0.16, gain: 0.03, rev: 0.3 });
  }

  gear(level) {
    if (!this.ready) return;
    const base = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99][Math.max(0, Math.min(5, (level || 1) - 1))];
    [0, 5, 9, 12].forEach((semi, i) =>
      this.tone(base * Math.pow(2, semi / 12), { type: 'triangle', dur: 0.5, gain: 0.035, delay: i * 0.055, rev: 0.65 })
    );
  }

  gearEvolve(level) {
    if (!this.ready) return;
    const base = 523.25 * Math.pow(2, Math.min(5, (level || 2) - 1) / 12);
    [0, 4, 7, 12, 16].forEach((semi, i) =>
      this.tone(base * Math.pow(2, semi / 12), { type: 'sine', dur: 0.9, gain: 0.055, delay: i * 0.07, rev: 0.85 })
    );
    this.noise({ freq: 4000, sweepTo: 9000, q: 1.1, dur: 0.45, gain: 0.035, rev: 0.7 });
  }

  sonic() {
    if (!this.ready) return;
    this.tone(1046.5, { type: 'sine', dur: 0.5, gain: 0.05, rev: 0.9 });
    this.tone(1567.98, { type: 'sine', dur: 0.6, gain: 0.03, delay: 0.03, rev: 0.9 });
    this.tone(2093.0, { type: 'sine', dur: 0.5, gain: 0.02, delay: 0.06, rev: 0.9 });
    this.noise({ freq: 8000, sweepTo: 3000, q: 2.2, dur: 0.3, gain: 0.028, rev: 0.6 });
  }

  hourglass() {
    if (!this.ready) return;
    [784, 988, 1319].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.4, gain: 0.04, delay: i * 0.045, rev: 0.8 }));
    this.noise({ freq: 5000, q: 2.0, dur: 0.18, gain: 0.02 });
  }

  magnetBean() {
    if (!this.ready) return;
    this.tone(180, { type: 'sine', dur: 0.35, gain: 0.08, slide: 2.6 });
    this.tone(920, { type: 'triangle', dur: 0.22, gain: 0.04, slide: 1.5, delay: 0.03 });
  }

  bomb() {
    if (!this.ready) return;
    this.tone(58, { type: 'sine', dur: 0.4, gain: 0.16, slide: 0.5 });
    this.noise({ freq: 1800, sweepTo: 140, q: 0.5, dur: 0.34, gain: 0.12, rev: 0.4 });
  }

  split() {
    if (!this.ready) return;
    [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.28, gain: 0.04, delay: i * 0.035, rev: 0.6 }));
  }

  beacon() {
    if (!this.ready) return;
    this.tone(196, { type: 'sine', dur: 1.1, gain: 0.035, rev: 0.7 });
    this.tone(392, { type: 'sine', dur: 1.0, gain: 0.02, rev: 0.7 });
  }

  beaconBurst() {
    if (!this.ready) return;
    this.noise({ freq: 900, sweepTo: 3400, q: 0.6, dur: 0.3, gain: 0.07, rev: 0.5 });
    [659.25, 880, 1174.66, 1567.98].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.35, gain: 0.035, delay: i * 0.03, rev: 0.6 }));
  }

  settle(rank) {
    if (!this.ready) return;
    const chords = {
      C: [261.63, 329.63, 392.0],
      B: [293.66, 369.99, 440.0],
      A: [329.63, 415.3, 493.88],
      S: [392.0, 493.88, 587.33, 783.99],
      SS: [523.25, 659.25, 783.99, 1046.5, 1318.51]
    };
    const ch = chords[rank] || chords.C;
    ch.forEach((f, i) => {
      this.tone(f, { type: 'sine', dur: 1.5, gain: 0.05, delay: i * 0.09, rev: 0.85 });
      this.tone(f * 2, { type: 'triangle', dur: 0.9, gain: 0.012, delay: i * 0.09, rev: 0.7 });
    });
    this.landCount = 0;
  }

  buy(node) {
    if (!this.ready) return;
    const base = 523.25;
    [0, 4, 7, 12].forEach((semi, i) => {
      this.tone(base * Math.pow(2, semi / 12), { type: 'sine', dur: 0.6, gain: 0.05, delay: i * 0.06, rev: 0.8 });
    });
    this.noise({ freq: 5000, q: 1.2, dur: 0.25, gain: 0.03, rev: 0.6 });
  }

  deny() {
    if (!this.ready) return;
    this.tone(150, { type: 'square', dur: 0.14, gain: 0.03, lp: 700 });
    this.tone(120, { type: 'square', dur: 0.16, gain: 0.025, delay: 0.07, lp: 600 });
  }

  // ────────────────────── v16 핀볼 범퍼 — 펜타토닉 실로폰 '통! 통!'
  // i(범퍼 번호)가 올라갈수록 음도 올라가, 여러 범퍼를 맞으면 선율이 된다.
  bumper(i) {
    if (!this.ready) return;
    const penta = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const f = penta[(i || 0) % penta.length];
    const t = this.now;
    if (t - (this.lastBumper || 0) < 0.03) return;
    this.lastBumper = t;
    this.tone(f, { type: 'triangle', dur: 0.16, gain: 0.05, slide: 1.0, rev: 0.35 });
    this.tone(f * 2.02, { type: 'sine', dur: 0.1, gain: 0.022, rev: 0.3 });
    this.tone(f * 0.5, { type: 'sine', dur: 0.09, gain: 0.03 });
    this.noise({ freq: 3200, q: 1.4, dur: 0.045, gain: 0.02 });
  }

  // ────────────────────── v16 배율 게이트 — 상승하는 종소리
  gate(i) {
    if (!this.ready) return;
    const base = [659.25, 830.61, 987.77][(i || 0) % 3];
    this.tone(base, { type: 'sine', dur: 0.22, gain: 0.04, slide: 1.5, rev: 0.6 });
    this.tone(base * 1.5, { type: 'sine', dur: 0.18, gain: 0.02, delay: 0.04, rev: 0.5 });
  }

  // ────────────────────── v16 유물 장착
  relic() {
    if (!this.ready) return;
    [392, 523.25, 659.25, 987.77].forEach((f, i) => {
      this.tone(f, { type: 'sine', dur: 0.8, gain: 0.045, delay: i * 0.07, rev: 0.85 });
    });
    this.noise({ freq: 6000, q: 1.0, dur: 0.4, gain: 0.025, rev: 0.7 });
  }

  // ────────────────────── v16 정산 더블 룰렛 — 돌아가는 톡톡 + 결과
  rouletteTick(k) {
    if (!this.ready) return;
    this.tone(1400 + ((k || 0) % 6) * 90, { type: 'square', dur: 0.03, gain: 0.012, lp: 4200 });
  }

  roulette(mult) {
    if (!this.ready) return;
    if (mult >= 2.5) {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 1.2, gain: 0.055, delay: i * 0.06, rev: 0.9 }));
      this.noise({ freq: 4000, sweepTo: 9000, q: 0.7, dur: 0.5, gain: 0.05, rev: 0.8 });
    } else if (mult > 1) {
      [440, 554.37, 659.25].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.7, gain: 0.05, delay: i * 0.07, rev: 0.7 }));
    } else if (mult === 1) {
      this.tone(392, { type: 'sine', dur: 0.4, gain: 0.04, rev: 0.4 });
    } else {
      this.tone(220, { type: 'square', dur: 0.3, gain: 0.04, lp: 900, slide: 0.6 });
      this.tone(146.83, { type: 'triangle', dur: 0.5, gain: 0.035, delay: 0.1, slide: 0.7 });
    }
  }

  uiClick() {
    if (!this.ready) return;
    this.tone(1200, { type: 'sine', dur: 0.05, gain: 0.02 });
  }

  // ─────────────────────────────────────────────────────────────── 앰비언트
  startAmbient() {
    const ctx = this.ensure();
    if (!ctx || this.ambientOn === 'playing') return;
    this.ambientOn = 'playing';
    const t0 = this.now;
    const g = this.amb.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(0.05, t0 + 3);
    // 낮게 깔리는 두 겹 패드
    [110, 164.81, 220].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = i === 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (i - 1) * 6;
      og.gain.value = 0.25 / (i + 1);
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 0.06 + i * 0.017;
      lg.gain.value = 0.09 / (i + 1);
      lfo.connect(lg);
      lg.connect(og.gain);
      osc.connect(og);
      og.connect(this.amb);
      osc.start(t0);
      lfo.start(t0);
    });
    // 아주 옅은 바람
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const ng = ctx.createGain();
    ng.gain.value = 0.12;
    src.connect(f); f.connect(ng); ng.connect(this.amb);
    src.start(t0);
  }

  stopAmbient() {
    if (!this.amb) return;
    this.amb.gain.setTargetAtTime(0.0001, this.now, 0.4);
    this.ambientOn = false;
  }
}

export { PENTA };
