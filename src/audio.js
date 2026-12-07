// MONOLITH BREAKER — 절차적 WebAudio 사운드 엔진 (v6 · 참격 · 드래그 문양 스킬 · 오버킬 연쇄 · 환생 붕괴)

const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = 1.1;
    this.sfxVol = 0.8;
    this.bgmVol = 0.25;
    this.lastHit = 0;
    this.lastCueAt = {};
    this.throttleMs = 38;     // 동일 효과음 최소 재생 간격 (30~50ms)
    this.maxVoices = 14;      // 최대 동시 발음 수 (Polyphony Cap)
    this.activeVoices = 0;
    this.sfxBus = null;
    this.bgmBus = null;
    this.bgmNodes = null;
    this.noiseBuf = null;
    this.samples = {};
    this._samplesLoaded = false;
    this.pending = [];
  }

  preloadSamples() {
    if (this._samplesLoaded || !this.ctx || typeof fetch !== 'function') return;
    this._samplesLoaded = true;
    // 효과음은 전부 합성음으로 나온다. 녹음 샘플을 겹치려면 assets/sfx/에 .ogg를 넣고 이름을 추가 (현재 쓰는 곳: slash_metal)
    const names = [];
    for (const name of names) {
      fetch(`./assets/sfx/${name}.ogg`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((audioBuf) => { if (audioBuf) this.samples[name] = audioBuf; })
        .catch(() => {});
    }
  }

  playSample(name, { gain = 0.55, rate = 1.0 } = {}) {
    const buf = this.samples && this.samples[name];
    if (!buf || !this.ctx || !this.sfxBus || this.muted || this.sfxVol <= 0.001) return false;
    if (this.activeVoices >= this.maxVoices) return true;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.75, Math.min(1.35, rate));
      const g = this.ctx.createGain();
      g.gain.value = Math.min(0.9, gain * this.master);
      src.connect(g).connect(this.sfxBus);
      this.activeVoices++;
      src.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
      src.start();
      return true;
    } catch (e) { return false; }
  }

  unlock() {
    if (!Ctx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new Ctx();
        this.noiseBuf = this.makeNoise(this.ctx);
        // 클리핑 방지 마스터 컴프레서 + SFX / BGM 분리 버스
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 18;
        comp.ratio.value = 8;
        comp.attack.value = 0.003;
        comp.release.value = 0.14;
        comp.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = this.muted ? 0 : this.sfxVol;
        this.sfxBus.connect(comp);

        this.bgmBus = this.ctx.createGain();
        this.bgmBus.gain.value = this.muted ? 0 : this.bgmVol * 0.18;
        this.bgmBus.connect(comp);
        this.ensureBgm();
        this.preloadSamples();
      } catch (e) { return null; }
    }
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume().catch(() => {}); } catch (e) { /* noop */ }
    }
    return this.ctx;
  }

  ensureBgm() {
    if (!this.ctx || !this.bgmBus || this.bgmNodes) return;
    try {
      const c = this.ctx;
      const filt = c.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 180;
      filt.Q.value = 2.0;
      filt.connect(this.bgmBus);

      const o1 = c.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 55;
      const g1 = c.createGain();
      g1.gain.value = 0.35;
      o1.connect(g1).connect(filt);

      const o2 = c.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = 82.41; // E2 industrial drone fifth
      const g2 = c.createGain();
      g2.gain.value = 0.22;
      o2.connect(g2).connect(filt);

      o1.start();
      o2.start();
      this.bgmNodes = { o1, o2, filt };
    } catch (e) { /* noop */ }
  }

  setVolumes(sfxPct, bgmPct) {
    if (sfxPct != null && Number.isFinite(Number(sfxPct))) {
      this.sfxVol = Math.max(0, Math.min(1, Number(sfxPct) / 100));
    }
    if (bgmPct != null && Number.isFinite(Number(bgmPct))) {
      this.bgmVol = Math.max(0, Math.min(1, Number(bgmPct) / 100));
    }
    if (this.ctx && this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVol, this.ctx.currentTime, 0.02);
    }
    if (this.ctx && this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(this.muted ? 0 : this.bgmVol * 0.18, this.ctx.currentTime, 0.04);
    }
  }

  allowCue(key, ms = this.throttleMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastCueAt[key] || 0;
    if (now - prev < ms) return false;
    this.lastCueAt[key] = now;
    return true;
  }

  ensureRunning() {
    const c = this.unlock();
    if (!c) return null;
    if (c.state === 'suspended') {
      try { c.resume().catch(() => {}); } catch (e) { /* noop */ }
    }
    return c;
  }

  resume() { return this.ensureRunning(); }

  setMuted(m) {
    this.muted = !!m;
    if (!this.muted) this.ensureRunning();
    this.setVolumes(this.sfxVol * 100, this.bgmVol * 100);
  }

  makeNoise(c) {
    const len = c.sampleRate * 0.55;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  tone(freq, dur, { type = 'triangle', gain = 0.28, to = null, delay = 0, attack = 0.004, priority = false } = {}) {
    if (this.muted || this.sfxVol <= 0.001) return;
    if (!priority && this.activeVoices >= this.maxVoices) return;
    const c = this.ensureRunning();
    if (!c || !this.sfxBus) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.min(0.85, gain * this.master), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.sfxBus);
    this.activeVoices++;
    osc.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.28, hp = 900, lp = 7200, delay = 0, priority = false } = {}) {
    if (this.muted || this.sfxVol <= 0.001) return;
    if (!priority && this.activeVoices >= this.maxVoices) return;
    const c = this.ensureRunning();
    if (!c || !this.noiseBuf || !this.sfxBus) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
    const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.min(0.85, gain * this.master), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(h).connect(l).connect(g).connect(this.sfxBus);
    this.activeVoices++;
    src.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  handle(events) {
    if (this.muted || !events || !events.length) return;
    this.ensureRunning();
    for (const ev of events) {
      const t = ev.type;
      // 38ms 스로틀 적용(고빈도 타격·참격·이펙트 클리핑 방지)
      if ((t === 'hit' || t === 'cut' || t === 'proc' || t === 'core') && !this.allowCue(t)) continue;
      switch (t) {
        case 'cut': this.cut(ev); break;
        case 'hit': this.hit(ev); break;
        case 'overkill': this.overkill(ev); break;
        case 'runeSkill': this.runeSkill(ev); break;
        case 'scarResonance': this.scarResonance(ev); break;
        case 'shieldBreak': this.shieldBreak(); break;
        case 'proc': this.procBurst(); break;
        case 'roundStart': this.roundStart(ev); break;
        case 'trialReady': this.unlockCue(); break;
        case 'gestureFail': this.gestureFail(); break;
        case 'timeUp': this.timeUp(); break;
        case 'results': this.resultsCue(); break;
        case 'stage': this.stage(ev); break;
        case 'break': this.shatter(ev); break;
        case 'core': this.core(); break;
        case 'sealHit': this.seal(); break;
        case 'bossSkill': this.bossSkill(); break;
        case 'starBuy': this.buy(); break;
        case 'tabUnlock': this.unlockCue(); break;
        case 'trialClear': this.trialClear(); break;
        default: break;
      }
    }
  }

  cut(ev) {
    const combo = ev.combo || 0;
    const minMs = combo >= 4 ? 55 : 38;
    const now = performance.now();
    if (now - (this._lastCutCue || 0) < minMs) return;
    this._lastCutCue = now;
    const pitch = Math.max(0.85, Math.min(1.15, 0.92 + Math.min(10, combo) * 0.023));
    if (ev.kind === 'edge') {
      // 외곽 스침: 얇고 약한 긁힘음
      this.noise(0.06, { gain: 0.14, hp: 2800, lp: 6500 });
      this.tone(720 * pitch, 0.05, { type: 'sine', gain: 0.12, to: 420 * pitch });
      return;
    }
    this.playSample('slash_metal', { gain: ev.kind === 'iai' ? 0.65 : 0.45, rate: pitch });
    const iai = ev.kind === 'iai';
    this.noise(iai ? 0.16 : 0.09, { gain: iai ? 0.42 : 0.24, hp: 1600, lp: 9200 });
    this.tone((iai ? 1480 : 940) * pitch, iai ? 0.18 : 0.09, { type: 'sawtooth', gain: iai ? 0.24 : 0.14, to: (iai ? 220 : 320) * pitch });
    if (iai) {
      this.tone(165, 0.22, { type: 'sine', gain: 0.42, to: 52 });
      this.tone(2400 * pitch, 0.12, { type: 'triangle', gain: 0.18, to: 1120 * pitch, delay: 0.02 });
    }
  }

  hit(ev) {
    const now = performance.now();
    if (now - this.lastHit < 22 && !ev.crit && !ev.heavy) return;
    this.lastHit = now;
    if (ev.crit) {
      this.tone(195, 0.16, { type: 'sine', gain: 0.34, to: 58 });
      this.tone(1320, 0.12, { type: 'triangle', gain: 0.24, to: 720 });
    } else {
      this.tone(175, 0.08, { type: 'sine', gain: 0.22, to: 85 });
    }
  }

  // 오버킬 고속 연쇄 처치 (체인이 쌓일수록 피치 상승! priority: true로 순차 음 보장)
  overkill(ev) {
    const ch = Math.min(10, ev.chain || 1);
    const pitch = 1 + (ch - 1) * 0.14;
    this.noise(0.11, { gain: 0.34, hp: 1800, lp: 9500, priority: true });
    this.tone(240 * pitch, 0.15, { type: 'sawtooth', gain: 0.24, to: 110 * pitch, priority: true });
    this.tone(720 * pitch, 0.14, { type: 'triangle', gain: 0.28, to: 1280 * pitch, delay: 0.015, priority: true });
  }

  // 한 붓 패턴 해체 알고리즘 4종 전용 시그니처 사운드 (○ → △ → ⧖ → ★)
  runeSkill(ev) {
    const id = ev.skillId;
    if (id === 'circle') {
      // 원형 동결장: 회전 스윕 + 빙결 차임
      this.tone(240, 0.36, { type: 'sine', gain: 0.44, to: 72, priority: true });
      this.noise(0.24, { gain: 0.36, hp: 1400, lp: 8400, priority: true });
      [880, 1175, 1568].forEach((f, i) => {
        this.tone(f, 0.22, { type: 'triangle', gain: 0.22, delay: i * 0.04, priority: true });
      });
    } else if (id === 'triangle') {
      // 삼각 위상 연쇄: 3연속 고속 상승 아크
      for (let i = 0; i < 3; i++) {
        this.noise(0.07, { gain: 0.34, hp: 2200, lp: 10000, delay: i * 0.06, priority: true });
        this.tone(860 + i * 260, 0.10, { type: 'sawtooth', gain: 0.22, to: 290, delay: i * 0.06, priority: true });
      }
    } else if (id === 'hourglass') {
      // 모래시계 대절단: 2단 교차 베기 + 중저음 보호막 붕괴
      this.noise(0.18, { gain: 0.44, hp: 1500, lp: 9800, delay: 0, priority: true });
      this.noise(0.22, { gain: 0.48, hp: 1200, lp: 9800, delay: 0.07, priority: true });
      this.tone(1620, 0.2, { type: 'sawtooth', gain: 0.26, to: 180, delay: 0, priority: true });
      this.tone(110, 0.42, { type: 'sine', gain: 0.52, to: 32, delay: 0.06, priority: true });
    } else {
      // 오각성 초신성 (최종 필살기): 묵직한 초신성 폭발 + 5음 화음
      this.tone(135, 0.52, { type: 'sine', gain: 0.54, to: 34, priority: true });
      this.noise(0.36, { gain: 0.46, hp: 900, lp: 9200, priority: true });
      [523, 659, 784, 1046, 1568].forEach((f, i) => {
        this.tone(f, 0.28, { type: 'triangle', gain: 0.22, delay: i * 0.04, priority: true });
      });
    }
  }

  scarResonance(ev) {
    const n = Math.min(8, (ev.scars && ev.scars.length) || 0);
    for (let i = 0; i < n; i++) {
      this.tone(680 + i * 115, 0.09, { type: 'triangle', gain: 0.16, to: 1120 + i * 135, delay: i * 0.02, priority: true });
    }
  }

  stage() {
    this.tone(240, 0.14, { type: 'triangle', gain: 0.22, to: 125 });
  }

  shatter(ev) {
    const big = !!(ev && ev.wall);
    this.tone(big ? 115 : 145, big ? 0.48 : 0.34, { type: 'sine', gain: 0.46, to: 34 });
    this.noise(big ? 0.36 : 0.24, { gain: 0.42, hp: 350, lp: 4600 });
    this.tone(540, 0.16, { type: 'triangle', gain: 0.24, to: 820, delay: 0.05 });
  }

  core() {
    this.tone(660, 0.16, { type: 'sine', gain: 0.24, to: 990 });
    this.tone(990, 0.2, { type: 'triangle', gain: 0.2, delay: 0.06 });
  }

  seal() {
    this.tone(980, 0.13, { type: 'sine', gain: 0.26, to: 1580 });
    this.tone(1480, 0.16, { type: 'triangle', gain: 0.2, delay: 0.04 });
  }

  bossSkill() {
    this.tone(160, 0.32, { type: 'sawtooth', gain: 0.28, to: 72 });
    this.tone(420, 0.22, { type: 'square', gain: 0.16, to: 210, delay: 0.06 });
  }

  buy() {
    this.tone(580, 0.09, { type: 'triangle', gain: 0.26, to: 920 });
    this.tone(1160, 0.12, { type: 'sine', gain: 0.2, delay: 0.045 });
  }

  relic() {
    [440, 554, 659, 880, 1108].forEach((f, i) => {
      this.tone(f, 0.26, { type: 'triangle', gain: 0.24, delay: i * 0.055 });
    });
  }

  // 환생 묵직한 차원 붕괴 사운드
  rebirth() {
    this.tone(180, 0.72, { type: 'sine', gain: 0.56, to: 30 });
    this.noise(0.55, { gain: 0.46, hp: 200, lp: 4200 });
    [220, 330, 440, 660, 880, 1320].forEach((f, i) => {
      this.tone(f, 0.42, { type: 'sawtooth', gain: 0.18, delay: 0.08 + i * 0.07 });
    });
  }

  trialClear() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      this.tone(f, 0.34, { type: 'triangle', gain: 0.28, delay: i * 0.07 });
    });
  }

  unlockCue() {
    this.tone(620, 0.14, { type: 'triangle', gain: 0.22, to: 930 });
    this.tone(930, 0.2, { type: 'sine', gain: 0.18, delay: 0.07 });
  }

  ui() {
    this.tone(620, 0.05, { type: 'sine', gain: 0.18, to: 760 });
  }

  error() {
    this.tone(190, 0.12, { type: 'sawtooth', gain: 0.2, to: 130 });
  }

  // P2-7: 사운드 커버리지 보강 큐 6종
  shieldBreak() {
    this.noise(0.18, { gain: 0.34, hp: 2000, lp: 9600 });
    this.tone(1180, 0.16, { type: 'triangle', gain: 0.24, to: 520 });
    this.tone(1760, 0.14, { type: 'sine', gain: 0.2, to: 880, delay: 0.04 });
  }

  procBurst() {
    this.tone(150, 0.22, { type: 'sine', gain: 0.36, to: 48 });
    this.noise(0.14, { gain: 0.3, hp: 1400, lp: 7800 });
  }

  roundStart(ev) {
    const f = ev && ev.wall ? 310 : 440;
    this.tone(f, 0.14, { type: 'triangle', gain: 0.18, to: f * 1.25 });
  }

  gestureFail() {
    this.tone(240, 0.11, { type: 'triangle', gain: 0.18, to: 150 });
  }

  timeUp() {
    this.tone(330, 0.22, { type: 'sawtooth', gain: 0.24, to: 220 });
    this.tone(220, 0.34, { type: 'sine', gain: 0.28, to: 110, delay: 0.16 });
  }

  resultsCue() {
    this.tone(392, 0.18, { type: 'triangle', gain: 0.16, to: 494 });
    this.tone(587, 0.24, { type: 'sine', gain: 0.15, delay: 0.1 });
  }
}
