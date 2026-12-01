// 쓱싹 분류대 — dry granular ASMR audio (Web Audio API).
// Everything is short, filtered noise bursts and soft woody taps: no synth beeps.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.asmrGain = null;
    this.sfxGain = null;
    this.vol = { master: 0.8, asmr: 0.85, sfx: 0.8 };
    this.noise = null;
    this.muted = false;
    this.enabled = true;
    this.lastRustle = 0;
    this.lastScrape = 0;
    this.lastPlink = 0;
    this.whoosh = null;
    this.hum = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    try { this.ctx = new AC(); } catch (e) { this.enabled = false; return; }
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol.master * 0.9;
    comp.connect(this.master);
    this.master.connect(ctx.destination);

    const lowcut = ctx.createBiquadFilter();
    lowcut.type = 'highpass';
    lowcut.frequency.value = 90;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 7000;
    shelf.gain.value = -4;
    lowcut.connect(shelf);
    shelf.connect(comp);
    this.bus = lowcut;

    // separate faders: dry grain friction ASMR vs. UI / cash-in effects
    this.asmrGain = ctx.createGain();
    this.asmrGain.gain.value = this.vol.asmr;
    this.asmrGain.connect(lowcut);
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.vol.sfx;
    this.sfxGain.connect(lowcut);

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.05 * w) / 1.05;
      d[i] = last * 2.6;
    }
    this.noise = buf;

    // blower / air stream
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    this.whoosh = ctx.createGain();
    this.whoosh.gain.value = 0;
    src.connect(bp); bp.connect(this.whoosh); this.whoosh.connect(this.asmrGain);
    src.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.27;
    const lg = ctx.createGain();
    lg.gain.value = 190;
    lfo.connect(lg); lg.connect(bp.frequency);
    lfo.start();

    // magnet hum
    this.hum = ctx.createGain();
    this.hum.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 360;
    this.hum.connect(lp); lp.connect(this.asmrGain);
    [[56, 0.5], [112, 0.2], [168, 0.07]].forEach((pair) => {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = pair[0];
      const q = ctx.createGain(); q.gain.value = pair[1];
      o.connect(q); q.connect(this.hum); o.start();
    });
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    this.applyVolumes();
  }

  setVolumes(v) {
    if (!v) return;
    this.vol.master = Math.max(0, Math.min(1, v.master == null ? this.vol.master : v.master));
    this.vol.asmr = Math.max(0, Math.min(1, v.asmr == null ? this.vol.asmr : v.asmr));
    this.vol.sfx = Math.max(0, Math.min(1, v.sfx == null ? this.vol.sfx : v.sfx));
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.master) {
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master * 0.9, t, 0.05);
    }
    if (this.asmrGain) this.asmrGain.gain.setTargetAtTime(this.vol.asmr, t, 0.05);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  burst(freq, q, dur, gain, type, rate, dest) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate || 1;
    const f = ctx.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, gain), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.asmrGain || this.bus);
    src.start(t, Math.random() * 1.5, dur + 0.04);
    src.stop(t + dur + 0.05);
  }

  note(freq, dur, gain, type, when) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxGain || this.bus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  bell(freq, gain, when) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (when || 0);
    const car = ctx.createOscillator();
    car.type = 'sine'; car.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.type = 'sine'; mod.frequency.value = freq * 2.01;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 1.1, t);
    mg.gain.exponentialRampToValueAtTime(freq * 0.04, t + 0.3);
    mod.connect(mg); mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    car.connect(g); g.connect(this.sfxGain || this.bus);
    mod.start(t); car.start(t);
    mod.stop(t + 1); car.stop(t + 1);
  }

  // grains rubbing: dry rustling clicks tuned by material texture
  rustle(intensity, theme) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastRustle < 0.018) return;
    this.lastRustle = now;
    const amt = Math.min(1, intensity);
    if (theme === 'steel') {
      // crisp metallic clink + fine sand hiss
      this.burst(3400 + Math.random() * 2400, 1.8, 0.022, 0.01 + amt * 0.04, 'bandpass', 1.15);
      if (Math.random() < 0.35) this.note(1480 + Math.random() * 900, 0.06, 0.015 + amt * 0.02, 'sine');
    } else if (theme === 'velvet' || theme === 'craft') {
      // glassy gem / bead clack
      this.burst(2800 + Math.random() * 2800, 2.1, 0.025, 0.01 + amt * 0.045, 'bandpass', 1.05);
      if (Math.random() < 0.4) this.note(880 + Math.random() * 620, 0.045, 0.014 + amt * 0.018, 'triangle');
    } else if (theme === 'walnut') {
      // deep woody bean rattle + tiny millet scatter
      this.burst(1150 + Math.random() * 1400, 1.4, 0.032, 0.012 + amt * 0.052, 'bandpass', 0.78 + Math.random() * 0.4);
      if (Math.random() < 0.45) this.burst(4600 + Math.random() * 1600, 2.4, 0.015, 0.005 + amt * 0.015, 'highpass', 1.25);
    } else {
      // slate lentils & white rice: classic dry ASMR grain rustle
      this.burst(1750 + Math.random() * 2800, 1.15, 0.026 + Math.random() * 0.024, 0.012 + amt * 0.055, 'bandpass', 0.75 + Math.random() * 0.65);
      this.burst(4900 + Math.random() * 2000, 2.0, 0.016, 0.006 + amt * 0.018, 'highpass', 1.25);
    }
  }

  // A tool dragged over slate. Every evolution tier has its own voice:
  // wood knock, lacquered bamboo thud, titanium tick, silicone friction,
  // nozzle air and a glassy prism shimmer.
  scrape(speed, gear, look) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const gap = gear === 'silicone' ? 0.07 : gear === 'air' ? 0.075 : 0.048;
    if (now - this.lastScrape < gap) return;
    this.lastScrape = now;
    const amt = Math.min(0.032, speed * 0.000045);
    switch (gear) {
      case 'bamboo':
        this.burst(520 + Math.random() * 340, 2.2, 0.07, 0.010 + amt, 'bandpass', 0.62);
        this.burst(210 + Math.random() * 90, 1.1, 0.06, 0.006 + amt * 0.6, 'lowpass', 0.55);
        break;
      case 'metal':
        // thin steel on stone: a bright, quick tick with almost no body
        this.burst(3600 + Math.random() * 2200, 4.2, 0.026, 0.007 + amt * 0.7, 'bandpass', 1.4);
        this.note(2400 + Math.random() * 1200, 0.028, 0.005 + amt * 0.22, 'sine');
        break;
      case 'silicone':
        // soft rubber squeak-friction: low, round, no metallic edge
        this.burst(240 + Math.random() * 160, 0.9, 0.10, 0.011 + amt, 'lowpass', 0.6);
        this.burst(760 + Math.random() * 220, 1.4, 0.07, 0.004 + amt * 0.5, 'bandpass', 0.8);
        break;
      case 'air':
        this.burst(620 + Math.random() * 520, 0.7, 0.13, 0.008 + amt * 0.9, 'bandpass', 0.9);
        break;
      case 'prism':
        this.burst(2600 + Math.random() * 1400, 3.0, 0.09, 0.006 + amt * 0.7, 'bandpass', 1.2);
        this.note(880 + Math.random() * 220, 0.16, 0.004 + amt * 0.15, 'sine');
        break;
      default:
        this.burst(680 + Math.random() * 540, 2.8, 0.055, 0.009 + Math.min(0.026, speed * 0.00004), 'bandpass', 0.88);
        this.burst(280 + Math.random() * 140, 1.4, 0.045, 0.005 + Math.min(0.014, speed * 0.00002), 'lowpass', 0.7);
    }
  }

  // ---------------------------------------------------------- gear voices
  // the sound of the new tier snapping into the hand
  gearEquip(sound) {
    if (!this.ctx || this.muted) return;
    const sets = {
      wood: [0, 7], bamboo: [0, 5, 12], metal: [12, 19, 24],
      silicone: [0, 4], air: [7, 14], prism: [12, 19, 26]
    };
    const set = sets[sound] || sets.wood;
    set.forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.05, i * 0.05));
    if (sound === 'metal') this.burst(5200, 3.4, 0.07, 0.02, 'highpass', 1.6, this.sfxGain);
    if (sound === 'silicone') this.burst(300, 0.8, 0.14, 0.03, 'lowpass', 0.6, this.sfxGain);
    if (sound === 'air') this.burst(900, 0.7, 0.3, 0.03, 'bandpass', 0.8, this.sfxGain);
    if (sound === 'prism') this.burst(3400, 2.2, 0.4, 0.02, 'bandpass', 1.1, this.sfxGain);
  }

  // buying the next tier: a short ascending evolution chime
  evolve(sound) {
    if (!this.ctx || this.muted) return;
    [0, 4, 7, 12].forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.07, i * 0.07));
    this.gearEquip(sound);
  }

  // vacuum intake while the nozzle is working (rate-limited airy pull)
  gearIntake(amount) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastIntake || 0) < 0.11) return;
    this._lastIntake = now;
    const k = Math.min(1, (amount || 1) / 8);
    this.burst(480 + Math.random() * 420, 0.55, 0.16, 0.008 + k * 0.022, 'bandpass', 0.75);
    if (k > 0.4) this.burst(140, 1.2, 0.12, 0.006 + k * 0.012, 'lowpass', 0.5);
  }

  // prism ring: a clean glassy hum as kinds fan apart
  gearHum(amount) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastHum || 0) < 0.16) return;
    this._lastHum = now;
    const k = Math.min(1, (amount || 1) / 10);
    this.note(660 + Math.random() * 80, 0.22, 0.004 + k * 0.012, 'sine');
    this.note(990 + Math.random() * 90, 0.18, 0.003 + k * 0.008, 'triangle', 0.03);
  }

  // a grain settling into a bay: a soft tick, or a dull knock if it landed wrong
  bayTick(wrong) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastBayTick || 0) < 0.055) return;
    this.lastBayTick = now;
    if (wrong) {
      this.note(196, 0.09, 0.018, 'sine');
      this.note(146, 0.12, 0.012, 'triangle');
    } else {
      this.note(1120 + Math.random() * 320, 0.05, 0.011, 'sine');
    }
  }

  woodTap() {
    this.burst(390, 1.8, 0.095, 0.055, 'bandpass', 0.7, this.sfxGain);
    this.burst(1850, 2.4, 0.03, 0.018, 'bandpass', 1.1, this.sfxGain);
    this.note(162, 0.11, 0.04, 'triangle');
  }

  plink(index, gain) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlink < 0.03) return;
    this.lastPlink = now;
    const semi = PENTA[Math.abs(Math.floor(index)) % PENTA.length] + 12;
    const f = 261.63 * Math.pow(2, semi / 12);
    this.note(f, 0.12 + Math.random() * 0.08, gain || 0.035, 'sine');
  }

  // new batch poured onto the table
  pour() {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < 16; i++) {
      const when = i * 0.038 + Math.random() * 0.026;
      const env = Math.sin((i / 15) * Math.PI) * 0.7 + 0.3;
      const ctx = this.ctx;
      const t = ctx.currentTime + when;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 0.55 + Math.random() * 0.75;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 950 + Math.random() * 3200;
      f.Q.value = 0.95;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((0.022 + Math.random() * 0.032) * env, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      src.connect(f); f.connect(g); g.connect(this.asmrGain || this.bus);
      src.start(t, Math.random(), 0.11);
      src.stop(t + 0.12);
    }
  }

  cash(gradeKey) {
    if (!this.ctx || this.muted) return;
    const sets = {
      X: [], D: [0], C: [0, 2],
      B: [0, 4, 7], A: [0, 4, 7, 12], S: [0, 4, 7, 12, 16],
      SS: [0, 4, 7, 12, 16, 19], SSS: [0, 4, 7, 12, 16, 19, 24]
    };
    const set = sets[gradeKey] || sets.B;
    if (!set.length) {
      // contaminated: a dry scrape and a dull thunk, no reward ring
      this.burst(240, 1.2, 0.26, 0.06, 'lowpass', 0.55, this.sfxGain);
      this.note(110, 0.24, 0.04, 'sine');
      return;
    }
    set.forEach((s, i) => {
      this.bell(392 * Math.pow(2, s / 12), 0.085, i * 0.055);
    });
    this.burst(2600, 0.8, 0.28, 0.035, 'bandpass', 0.6, this.sfxGain);
  }

  // a defect grain dropping into the bin
  cleanup() {
    this.burst(1150, 1.3, 0.07, 0.03, 'bandpass', 1.1, this.sfxGain);
    this.note(659.25, 0.14, 0.026, 'triangle');
    this.note(987.77, 0.18, 0.022, 'triangle', 0.05);
  }

  // golden fever ignition: a bright rising chime
  fever() {
    if (!this.ctx || this.muted) return;
    [0, 7, 12, 16, 19, 24].forEach((s, i) => {
      this.bell(523.25 * Math.pow(2, s / 12), 0.07, i * 0.06);
    });
    this.burst(3200, 0.7, 0.5, 0.03, 'bandpass', 0.5, this.sfxGain);
  }

  // ─── v10 손맛 사운드 ─────────────────────────────────────────────────
  // 집을 때: 장비 재질에 맞는 짧은 '톡' 스냅
  snapGrab(gear) {
    if (!this.ctx || this.muted) return;
    const wood = gear === 'wood' || gear === 'bamboo' || !gear;
    if (wood) {
      this.burst(2200, 2.4, 0.035, 0.028, 'bandpass', 1.3, this.sfxGain);
      this.note(620, 0.05, 0.02, 'triangle');
    } else if (gear === 'metal') {
      this.burst(3600, 3.2, 0.03, 0.03, 'bandpass', 1.6, this.sfxGain);
      this.note(1180, 0.06, 0.018, 'sine');
    } else {
      this.burst(1500, 1.9, 0.045, 0.024, 'bandpass', 1.0, this.sfxGain);
      this.note(520, 0.07, 0.018, 'sine');
    }
  }

  // v10.5 낙하: 새 배치가 접시 위로 우르르 떨어질 때의 가벼운 착지음.
  // 초당 수십 번 울리므로 게임 쪽에서 빈도를 조절해 부른다.
  grainLand(gain) {
    if (!this.ctx || this.muted) return;
    const g = gain == null ? 1 : gain;
    this.burst(1500 + Math.random() * 2200, 1.7, 0.030 + Math.random() * 0.02, 0.0075 * g, 'bandpass', 0.85 + Math.random() * 0.5, this.sfxGain);
    if (Math.random() < 0.22) this.note(220 + Math.random() * 260, 0.06, 0.006 * g, 'sine');
  }

  // 내려놓을 때: 곡물이 트레이에 착지하는 둔탁한 바운스 (제 베이면 조금 더 밝게)
  dropThud(home) {
    if (!this.ctx || this.muted) return;
    this.burst(420, 0.9, 0.09, 0.032, 'lowpass', 0.8, this.sfxGain);
    this.note(home ? 392 : 320, 0.10, 0.026, 'sine');
    if (home) this.note(587.33, 0.12, 0.014, 'triangle', 0.03);
  }

  // 스테이지 정산 클리어: 등급이 높을수록 화음이 두터운 팡파르
  stageClear(gradeKey) {
    if (!this.ctx || this.muted) return;
    const rank = { X: 0, D: 1, C: 2, B: 3, A: 4, S: 5, SS: 6, SSS: 7 }[gradeKey] || 3;
    if (rank < 3) return;
    const base = 523.25;
    const steps = rank >= 6 ? [0, 4, 7, 12, 16, 19] : rank >= 5 ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    steps.forEach((s, i) => {
      this.bell(base * Math.pow(2, s / 12), 0.055 + rank * 0.004, 0.05 + i * 0.035);
    });
    this.burst(2600, 0.9, 0.5, 0.032, 'bandpass', 0.55, this.sfxGain);
    if (rank >= 5) this.note(base / 2, 0.5, 0.028, 'sine', 0.02);
  }

  achievement() {
    if (!this.ctx || this.muted) return;
    [0, 7, 12, 19].forEach((s, i) => {
      this.bell(523.25 * Math.pow(2, s / 12), 0.06, i * 0.07);
    });
  }

  buy() {
    this.note(392, 0.16, 0.04, 'triangle');
    this.note(587.33, 0.3, 0.032, 'triangle', 0.06);
    this.bell(783.99, 0.04, 0.1);
  }

  deny() {
    this.note(180, 0.14, 0.04, 'sine');
    this.note(150, 0.18, 0.032, 'sine', 0.05);
  }

  crack() {
    this.burst(3400, 1.6, 0.1, 0.09, 'highpass', 1.6, this.sfxGain);
    this.burst(1500, 2.4, 0.13, 0.05, 'bandpass', 1.1, this.sfxGain);
  }

  tapWave() {
    this.burst(300, 0.6, 0.3, 0.06, 'lowpass', 0.5, this.sfxGain);
    this.note(96, 0.26, 0.045, 'sine');
  }

  pinch(on) {
    if (!this.ctx || this.muted) return;
    if (on) this.burst(2400, 3.0, 0.05, 0.03, 'bandpass', 1.3, this.sfxGain);
    else this.burst(1500, 2.4, 0.06, 0.02, 'bandpass', 0.9, this.sfxGain);
  }

  // ─── v6 stage-gimmick voices ────────────────────────────────────────
  // stage 3: a dry, rattling sieve shake
  sieveShake() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    for (let i = 0; i < 10; i++) {
      const t = ctx.currentTime + i * 0.019 + Math.random() * 0.012;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 1.1 + Math.random() * 0.7;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1500 + Math.random() * 2800;
      f.Q.value = 1.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012 + Math.random() * 0.02, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(f); f.connect(g); g.connect(this.asmrGain || this.bus);
      src.start(t, Math.random(), 0.06);
      src.stop(t + 0.07);
    }
    this.note(220, 0.12, 0.02, 'triangle');
  }

  // stage 5: beads rolling down a groove
  railRoll(speed) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastRail || 0) < 0.055) return;
    this._lastRail = now;
    const k = 0.35 + Math.min(1, speed) * 0.65;
    this.burst(420 + Math.random() * 320, 1.1, 0.05, 0.01 + k * 0.028, 'lowpass', 0.7);
    this.note(1180 + Math.random() * 760, 0.03, 0.006 * k, 'sine');
  }

  // stage 6: the plate hums and crackles while charged
  staticCharge() {
    if (!this.ctx || this.muted) return;
    this.burst(3000, 0.9, 0.5, 0.02, 'bandpass', 0.5, this.sfxGain);
    [0, 5, 12].forEach((s, i) => this.note(440 * Math.pow(2, s / 12), 0.3, 0.02, 'triangle', i * 0.05));
  }

  staticCrackle() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastStatic || 0) < 0.075) return;
    this._lastStatic = now;
    this.burst(5200 + Math.random() * 3200, 3.2, 0.02, 0.005 + Math.random() * 0.011, 'highpass', 1.6);
    if (Math.random() < 0.3) this.note(2400 + Math.random() * 1600, 0.02, 0.004, 'square');
  }

  // stage 8: magnet sweep pulling metal
  magnetPulse() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastMag || 0) < 0.13) return;
    this._lastMag = now;
    this.note(92 + Math.random() * 26, 0.12, 0.018, 'sine');
    this.burst(420, 2.4, 0.09, 0.007, 'lowpass', 0.6);
  }

  setBlower(on, level) {
    if (!this.whoosh || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.whoosh.gain.setTargetAtTime(on && !this.muted ? 0.035 + (level || 0) * 0.016 : 0, t, 0.25);
  }

  setMagnet(on, level) {
    if (!this.hum || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.hum.gain.setTargetAtTime(on && !this.muted ? 0.014 + (level || 0) * 0.006 : 0, t, 0.3);
  }
}
