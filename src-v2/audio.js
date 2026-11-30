// 쓱싹 분류공장 — procedural Web Audio ASMR engine
// Granular rustle, wooden scrape, tray plinks, blower whoosh, magnet hum, marimba cash chimes.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
    this.started = false;
    this.lastRustle = 0;
    this.lastPlink = 0;
    this.lastScrape = 0;
    this.whooshGain = null;
    this.humGain = null;
    this.voices = 0;
    this.enabled = true;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    try {
      this.ctx = new AC();
    } catch (e) { this.enabled = false; return; }
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.22;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    comp.connect(this.master);
    this.master.connect(ctx.destination);

    // master tone shaping: warm, no harsh highs
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 6200;
    shelf.gain.value = -3;
    const lowcut = ctx.createBiquadFilter();
    lowcut.type = 'highpass';
    lowcut.frequency.value = 55;
    lowcut.connect(shelf);
    shelf.connect(comp);
    this.bus = lowcut;

    // noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
    this.noise = buf;

    // blower
    const wn = ctx.createBufferSource();
    wn.buffer = buf; wn.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass'; wf.frequency.value = 780; wf.Q.value = 0.7;
    this.whooshGain = ctx.createGain();
    this.whooshGain.gain.value = 0;
    wn.connect(wf); wf.connect(this.whooshGain); this.whooshGain.connect(lowcut);
    wn.start();
    // slow wobble
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 180;
    lfo.connect(lfoG); lfoG.connect(wf.frequency);
    lfo.start();

    // magnet hum
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 420;
    this.humGain.connect(humFilter);
    humFilter.connect(lowcut);
    for (const [f, gm] of [[58, 0.5], [116, 0.24], [174, 0.08]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const gg = ctx.createGain();
      gg.gain.value = gm;
      o.connect(gg); gg.connect(this.humGain);
      o.start();
    }
    this.started = true;
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(m ? 0 : 0.72, t, 0.08);
    }
  }

  // one-shot filtered noise burst
  burst(freq, q, dur, gain, type = 'bandpass', rate = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.bus);
    src.start(t, Math.random() * 1.4, dur + 0.05);
    src.stop(t + dur + 0.06);
  }

  note(freq, dur, gain, type = 'sine', when = 0, detune = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  bell(freq, gain = 0.16, when = 0) {
    // FM bell — soft marimba / glass
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * 2.01;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(freq * 1.4, t);
    mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + 0.35);
    mod.connect(mg); mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    car.connect(g); g.connect(this.bus);
    mod.start(t); car.start(t);
    mod.stop(t + 1.2); car.stop(t + 1.2);
  }

  rustle(intensity, speed) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastRustle < 0.026) return;
    this.lastRustle = now;
    const amt = Math.min(1, intensity);
    this.burst(1500 + Math.random() * 2600, 0.9, 0.035 + Math.random() * 0.03, 0.012 + amt * 0.05, 'bandpass', 0.7 + Math.random() * 0.7);
  }

  scrape(speed) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastScrape < 0.05) return;
    this.lastScrape = now;
    this.burst(900 + Math.random() * 700, 3.2, 0.06, 0.008 + Math.min(0.02, speed * 0.00005), 'bandpass', 0.9);
  }

  plink(index = 0, gain = 0.07) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlink < 0.028) return;
    this.lastPlink = now;
    const semi = PENTA[Math.abs(index) % PENTA.length] + 12;
    const f = 261.63 * Math.pow(2, semi / 12);
    this.note(f, 0.16 + Math.random() * 0.1, gain, 'sine');
    this.note(f * 2.01, 0.09, gain * 0.25, 'sine');
  }

  cash(gradeKey) {
    if (!this.ctx || this.muted) return;
    const sets = {
      B: [0, 4, 7],
      A: [0, 4, 7, 12],
      S: [0, 4, 7, 12, 16],
      SS: [0, 4, 7, 12, 16, 19],
      SSS: [0, 4, 7, 12, 16, 19, 24]
    };
    const set = sets[gradeKey] || sets.B;
    const base = 392;
    set.forEach((s, i) => {
      const f = base * Math.pow(2, s / 12);
      this.bell(f, 0.10 + (i === 0 ? 0.05 : 0), i * 0.058);
    });
    if (gradeKey === 'SS' || gradeKey === 'SSS') {
      this.bell(784 * 1.5, 0.05, 0.42);
    }
  }

  multitask() {
    // soft 5th for perfect trays
    this.note(523.25, 0.9, 0.04, 'triangle', 0.02);
    this.note(783.99, 0.8, 0.03, 'triangle', 0.1);
  }

  click() {
    this.burst(2200, 1.4, 0.03, 0.05, 'bandpass', 1.2);
  }

  buy() {
    this.note(392, 0.2, 0.05, 'triangle');
    this.note(587.33, 0.35, 0.04, 'triangle', 0.07);
    this.bell(783.99, 0.05, 0.12);
  }

  deny() {
    this.note(180, 0.16, 0.05, 'sine');
    this.note(150, 0.2, 0.04, 'sine', 0.06);
  }

  crack() {
    this.burst(3200, 1.8, 0.09, 0.1, 'highpass', 1.5);
    this.burst(1400, 2.2, 0.12, 0.06, 'bandpass', 1.1);
  }

  wave() {
    this.burst(420, 0.7, 0.34, 0.07, 'lowpass', 0.55);
    this.note(110, 0.3, 0.05, 'sine');
    this.note(220, 0.24, 0.03, 'sine', 0.02);
  }

  setBlower(on, level) {
    if (!this.whooshGain) return;
    const t = this.ctx.currentTime;
    const target = on && !this.muted ? 0.05 + level * 0.021 : 0;
    this.whooshGain.gain.setTargetAtTime(target, t, 0.25);
  }

  setMagnet(on, level) {
    if (!this.humGain) return;
    const t = this.ctx.currentTime;
    const target = on && !this.muted ? 0.02 + level * 0.008 : 0;
    this.humGain.gain.setTargetAtTime(target, t, 0.3);
  }
}
