// 쓱싹 분류대 — dry granular ASMR audio (Web Audio API). v11 전면 개편.
//
// v11의 목표: '합성음 티'를 없앤다.
//   ① 모든 소리는 [낮은 몸통 + 마찰 노이즈 + 공기 상단]의 세 겹으로 만든다 —
//      한 겹짜리 비프는 아무리 필터를 써도 게임음처럼 들린다.
//   ② 방(룸) 리버브를 하나 물려서 알갱이가 '테이블 위 공간'에서 나게 한다.
//   ③ 알갱이마다 피치·볼륨·좌우 위치를 ±로 흔들어 같은 소리가 두 번 나오지 않는다.
//   ④ 쏟아짐은 한 덩어리가 아니라 0.5~1.6초에 걸친 '차르르륵' 연쇄 충돌로 그린다.
//   ⑤ 자극적인 고음은 남기지 않는다 — 마스터에 부드러운 로우패스와 하이셸프 컷.

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

// 재질별 '몸통 공명' — 같은 타격에도 무엇이 부딪혔는지가 바뀐다.
//   body : 낮은 몸통 주파수(Hz)   q : 공명 날카로움   air : 공기 상단(Hz)
const MATERIAL_VOICE = {
  wood: { body: 190, q: 2.4, air: 3200, decay: 0.075, tone: 'triangle' },
  ceramic: { body: 520, q: 6.0, air: 5200, decay: 0.055, tone: 'sine' },
  metal: { body: 1150, q: 8.0, air: 6800, decay: 0.045, tone: 'sine' },
  silicone: { body: 130, q: 1.2, air: 1800, decay: 0.110, tone: 'sine' },
  glass: { body: 880, q: 7.0, air: 7200, decay: 0.060, tone: 'sine' },
  dry: { body: 300, q: 2.0, air: 4200, decay: 0.065, tone: 'triangle' }
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.asmrGain = null;
    this.sfxGain = null;
    this.vol = { master: 0.8, asmr: 0.85, sfx: 0.8 };
    this.noise = null;
    this.harsh = null;
    this.muted = false;
    this.enabled = true;
    this.lastRustle = 0;
    this.lastScrape = 0;
    this.lastPlink = 0;
    this.whoosh = null;
    this.hum = null;
    this.vibHum = null;
    this.servo = null;
    this.reverbIn = null;
  }

  // ─── 방(룸) 임펄스: 짧고 따뜻한 원목 공방의 잔향 ──────────────────────
  makeRoomIR(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.72 + w * 0.28;              // 살짝 눌러 둔 잔향 (칙칙하지 않게)
        d[i] = lp * env * (ch ? 0.92 : 1);
      }
    }
    return buf;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    try { this.ctx = new AC(); } catch (e) { this.enabled = false; return; }
    const ctx = this.ctx;

    // ── 마스터: 부드러운 압축 + 고음 컷 (자극 없이 몸통만 남긴다)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 26;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.006;
    comp.release.value = 0.24;
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 11800;
    air.Q.value = 0.42;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 6200;
    shelf.gain.value = -4.5;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol.master * 0.9;
    air.connect(shelf); shelf.connect(comp); comp.connect(this.master);
    this.master.connect(ctx.destination);

    // ── ASMR 버스: 리버브 센드가 섞인 따뜻한 방
    const lowcut = ctx.createBiquadFilter();
    lowcut.type = 'highpass';
    lowcut.frequency.value = 70;
    this.bus = lowcut;
    lowcut.connect(air);

    this.asmrGain = ctx.createGain();
    this.asmrGain.gain.value = this.vol.asmr;
    this.asmrGain.connect(lowcut);
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.vol.sfx;
    this.sfxGain.connect(lowcut);

    // 리버브: ASMR 버스에서만 12% 센드
    try {
      const conv = ctx.createConvolver();
      conv.buffer = this.makeRoomIR(0.85, 2.6);
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      const send = ctx.createGain();
      send.gain.value = 1;
      send.connect(conv); conv.connect(wet); wet.connect(lowcut);
      this.reverbIn = send;
    } catch (e) { this.reverbIn = null; }

    // ── 노이즈 버퍼: 부드러운 브라운 노이즈 (톡톡 튀는 화이트노이즈의 쨍함 제거)
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.035 * w) / 1.035;
      d[i] = last * 3.1;
    }
    this.noise = buf;

    // 곡물용 밝은 노이즈 (마찰 '사각사각'의 윗면)
    const buf2 = ctx.createBuffer(1, len, ctx.sampleRate);
    const d2 = buf2.getChannelData(0);
    let l2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      l2 = l2 * 0.35 + w * 0.65;
      d2[i] = l2;
    }
    this.noiseLight = buf2;

    // ── 송풍 / 흡입 공기
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 820; bp.Q.value = 0.55;
    this.whoosh = ctx.createGain();
    this.whoosh.gain.value = 0;
    src.connect(bp); bp.connect(this.whoosh); this.whoosh.connect(this.asmrGain);
    if (this.reverbIn) this.whoosh.connect(this.reverbIn);
    src.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.23;
    const lg = ctx.createGain();
    lg.gain.value = 210;
    lfo.connect(lg); lg.connect(bp.frequency);
    lfo.start();

    // ── 정전기 험
    this.hum = ctx.createGain();
    this.hum.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 320;
    this.hum.connect(lp); lp.connect(this.asmrGain);
    [[54, 0.5], [108, 0.22], [162, 0.07]].forEach((pair) => {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = pair[0];
      const q = ctx.createGain(); q.gain.value = pair[1];
      o.connect(q); q.connect(this.hum); o.start();
    });

    // ── 진동 레일: 낮은 웅웅거림 (주파수는 레벨에 따라 올라간다)
    this.vibHum = ctx.createGain();
    this.vibHum.gain.value = 0;
    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine'; vibOsc.frequency.value = 96;
    const vibTrem = ctx.createGain();
    vibTrem.gain.value = 0.5;
    const vibLfo = ctx.createOscillator();
    vibLfo.type = 'sine'; vibLfo.frequency.value = 18;
    const vibLfoG = ctx.createGain();
    vibLfoG.gain.value = 0.18;
    vibLfo.connect(vibLfoG); vibLfoG.connect(vibTrem.gain);
    vibOsc.connect(vibTrem); vibTrem.connect(this.vibHum);
    this.vibHum.connect(this.asmrGain);
    vibOsc.start(); vibLfo.start();
    this.vibOsc = vibOsc;

    // ── 로봇 팔 서보 (장시간 ASMR 피로도를 낮춘 부드러운 저역 삼각파)
    this.servo = ctx.createGain();
    this.servo.gain.value = 0;
    const sOsc = ctx.createOscillator();
    sOsc.type = 'triangle'; sOsc.frequency.value = 180;
    const sF = ctx.createBiquadFilter();
    sF.type = 'lowpass'; sF.frequency.value = 460;
    sOsc.connect(sF); sF.connect(this.servo); this.servo.connect(this.asmrGain);
    sOsc.start();
    this.servoOsc = sOsc;
  }

  // ─── 소리 하나의 '몸'을 만드는 공통 함수 ─────────────────────────────
  // p = { freq, q, type, dur, gain, rate, dest, when, pan, bus }
  burst(freq, q, dur, gain, type, rate, dest, opts) {
    if (!this.ctx || this.muted) return;
    const o = opts || {};
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.when || 0);
    const src = ctx.createBufferSource();
    src.buffer = o.light ? this.noiseLight : this.noise;
    src.playbackRate.value = rate || 1;
    const f = ctx.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, gain * (0.78 + Math.random() * 0.44));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (o.pan != null && ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(pn);
      out = pn;
    }
    src.connect(f); f.connect(g);
    out.connect(dest || this.asmrGain || this.bus);
    if (this.reverbIn && !o.dry) out.connect(this.reverbIn);
    src.start(t, Math.random() * 2, dur + 0.06);
    src.stop(t + dur + 0.07);
  }

  note(freq, dur, gain, type, when, opts) {
    if (!this.ctx || this.muted) return;
    const o = opts || {};
    const ctx = this.ctx;
    const t = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    const baseFreq = Math.max(24, freq);
    if (o.pitchDrop && o.pitchDrop > 1) {
      // 딱딱한 타격 순간의 짧은 피치 드롭 — 합성음 '뿅' 티 제거
      osc.frequency.setValueAtTime(baseFreq * o.pitchDrop, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, t + Math.min(dur * 0.45, 0.014));
    } else {
      osc.frequency.value = baseFreq;
    }
    const g = ctx.createGain();
    const atk = o.attack != null ? o.attack : 0.01;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(atk + 0.004, dur));
    let out = g;
    if (o.pan != null && ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(pn);
      out = pn;
    }
    osc.connect(g);
    out.connect(o.dest || this.sfxGain || this.bus);
    if (o.reverb && this.reverbIn) out.connect(this.reverbIn);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  // ─── 알갱이 하나가 내는 소리: 몸통 + 마찰 + 공기 3겹 ──────────────────
  // kind: 'wood' | 'ceramic' | 'metal' | 'glass' | 'dry' | 'silicone'
  grainVoice(kind, gain, opts) {
    if (!this.ctx || this.muted) return;
    const o = opts || {};
    const v = MATERIAL_VOICE[kind] || MATERIAL_VOICE.dry;
    const pitch = 1 + (Math.random() - 0.5) * 0.16;      // ±8% 피치 흔들림
    const g = (gain == null ? 0.02 : gain) * (0.8 + Math.random() * 0.4);
    const pan = o.pan != null ? o.pan : (Math.random() - 0.5) * 0.5;
    const when = o.when || 0;
    const bodyOpts = { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0015, pitchDrop: 1.75 };
    // ① 몸통 — 무엇이 부딪혔는지 (ASMR 버스·패닝·룸 리버브 통합)
    this.note(v.body * pitch, v.decay, g * 0.55, v.tone, when, bodyOpts);
    // ② 마찰 — 딱딱한 앞면
    this.burst(v.air * pitch * 0.7, v.q, v.decay * 0.7, g * 0.5, 'bandpass', 0.9 + Math.random() * 0.3, null,
      { when: when, pan: pan, light: true });
    // ③ 공기 상단 — 아주 옅은 '사아'
    if (Math.random() < 0.7) {
      this.burst(v.air * 1.9 * pitch, 2.2, v.decay * 1.4, g * 0.12, 'highpass', 1.2, null,
        { when: when + 0.002, pan: -pan * 0.6 });
    }
    // ④ 아주 낮은 몸통(묵직함) — 가끔만, 아주 작게
    if (Math.random() < 0.35) this.note(v.body * 0.48 * pitch, v.decay * 2.1, g * 0.22, 'sine', when,
      { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.002, pitchDrop: 1.4 });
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
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    car.connect(g); g.connect(this.sfxGain || this.bus);
    if (this.reverbIn) g.connect(this.reverbIn);
    mod.start(t); car.start(t);
    mod.stop(t + 1); car.stop(t + 1);
  }

  // ────────────────────────────────────────────────────────────── 곡물 마찰
  // grains rubbing: dry rustling clicks tuned by material texture
  rustle(intensity, theme) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastRustle < 0.017) return;
    this.lastRustle = now;
    const amt = Math.min(1, intensity);
    const pan = (Math.random() - 0.5) * 1.1;
    if (theme === 'steel') {
      // 금속: 맑은 클링크 + 고운 모래 소리
      this.burst(2900 + Math.random() * 2200, 1.6, 0.024, 0.008 + amt * 0.032, 'bandpass', 1.05, null, { pan: pan, light: true });
      if (Math.random() < 0.34) this.grainVoice('metal', 0.012 + amt * 0.014, { pan: pan });
    } else if (theme === 'velvet' || theme === 'craft' || theme === 'velvet_jewel') {
      // 보석·비즈: 유리 알갱이의 또각
      this.burst(2500 + Math.random() * 2400, 2.0, 0.026, 0.008 + amt * 0.036, 'bandpass', 1.0, null, { pan: pan, light: true });
      if (Math.random() < 0.42) this.grainVoice('glass', 0.011 + amt * 0.014, { pan: pan });
    } else if (theme === 'walnut') {
      // 원두·좁쌀: 묵직한 콩 굴러가는 소리 + 잔쌀 부스러기
      this.burst(980 + Math.random() * 1100, 1.3, 0.034, 0.010 + amt * 0.042, 'bandpass', 0.8 + Math.random() * 0.3, null, { pan: pan });
      if (Math.random() < 0.5) this.grainVoice('wood', 0.010 + amt * 0.016, { pan: pan });
      if (Math.random() < 0.4) this.burst(4200 + Math.random() * 1500, 2.2, 0.014, 0.004 + amt * 0.011, 'highpass', 1.25, null, { pan: -pan, light: true });
    } else if (theme === 'bamboo_tea') {
      this.burst(1600 + Math.random() * 1800, 1.1, 0.032, 0.008 + amt * 0.034, 'bandpass', 0.85, null, { pan: pan, light: true });
      if (Math.random() < 0.35) this.grainVoice('dry', 0.009 + amt * 0.012, { pan: pan });
    } else {
      // 렌틸콩·백미: 고전적인 '사각사각' — 가장 부드럽게
      this.burst(1500 + Math.random() * 2400, 1.05, 0.028 + Math.random() * 0.022, 0.010 + amt * 0.042, 'bandpass', 0.72 + Math.random() * 0.5, null, { pan: pan });
      this.burst(4400 + Math.random() * 1800, 1.9, 0.016, 0.005 + amt * 0.013, 'highpass', 1.25, null, { pan: -pan * 0.8, light: true });
      if (Math.random() < 0.22) this.grainVoice('dry', 0.008 + amt * 0.010, { pan: pan });
    }
  }

  // 도구가 테이블을 스치는 소리 — 장비마다 다른 목소리
  scrape(speed, gear, look) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const gap = gear === 'silicone' ? 0.062 : gear === 'air' ? 0.07 : 0.042;
    if (now - this.lastScrape < gap) return;
    this.lastScrape = now;
    const amt = Math.min(0.030, speed * 0.000042);
    const pan = (Math.random() - 0.5) * 0.7;
    switch (gear) {
      case 'bamboo':
        this.burst(500 + Math.random() * 320, 2.0, 0.075, 0.009 + amt, 'bandpass', 0.6, null, { pan: pan });
        this.burst(200 + Math.random() * 80, 1.1, 0.065, 0.006 + amt * 0.6, 'lowpass', 0.55, null, { pan: pan });
        break;
      case 'metal':
        // 얇은 쇠가 돌 위를 긁는 소리: 짧고 맑은 틱, 몸통은 거의 없다
        this.burst(3200 + Math.random() * 2000, 4.0, 0.024, 0.006 + amt * 0.65, 'bandpass', 1.35, null, { pan: pan, light: true });
        if (Math.random() < 0.7) this.note(2200 + Math.random() * 1100, 0.026, 0.004 + amt * 0.2, 'sine');
        break;
      case 'silicone':
        // 고무의 둥근 마찰 — 금속기 없이 낮고 부드럽게
        this.burst(230 + Math.random() * 150, 0.85, 0.105, 0.010 + amt, 'lowpass', 0.58, null, { pan: pan });
        this.burst(720 + Math.random() * 200, 1.3, 0.075, 0.004 + amt * 0.45, 'bandpass', 0.8, null, { pan: pan });
        break;
      case 'air':
        this.burst(600 + Math.random() * 480, 0.65, 0.135, 0.007 + amt * 0.85, 'bandpass', 0.9, null, { pan: pan });
        break;
      case 'prism':
        this.burst(2400 + Math.random() * 1300, 2.8, 0.09, 0.005 + amt * 0.6, 'bandpass', 1.15, null, { pan: pan, light: true });
        this.note(880 + Math.random() * 200, 0.18, 0.003 + amt * 0.13, 'sine');
        break;
      default:
        this.burst(660 + Math.random() * 500, 2.6, 0.058, 0.008 + Math.min(0.024, speed * 0.000038), 'bandpass', 0.85, null, { pan: pan });
        this.burst(270 + Math.random() * 130, 1.3, 0.048, 0.005 + Math.min(0.013, speed * 0.00002), 'lowpass', 0.68, null, { pan: pan });
        // 나무 젓가락이 곡물을 스칠 때의 작은 부딪힘
        if (Math.random() < 0.25) this.grainVoice('wood', 0.006 + amt * 0.3, { pan: pan });
    }
  }

  // ──────────────────────────────────────────────────────────── 장비 목소리
  gearEquip(sound) {
    if (!this.ctx || this.muted) return;
    const sets = {
      wood: [0, 7], bamboo: [0, 5, 12], metal: [12, 19, 24],
      silicone: [0, 4], air: [7, 14], prism: [12, 19, 26]
    };
    const set = sets[sound] || sets.wood;
    set.forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.045, i * 0.05));
    if (sound === 'metal') this.burst(4600, 3.0, 0.06, 0.016, 'highpass', 1.5, this.sfxGain);
    if (sound === 'silicone') this.burst(280, 0.8, 0.15, 0.026, 'lowpass', 0.6, this.sfxGain);
    if (sound === 'air') this.burst(860, 0.7, 0.3, 0.026, 'bandpass', 0.8, this.sfxGain);
    if (sound === 'prism') this.burst(3200, 2.2, 0.4, 0.018, 'bandpass', 1.1, this.sfxGain);
  }

  evolve(sound) {
    if (!this.ctx || this.muted) return;
    [0, 4, 7, 12].forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.06, i * 0.07));
    this.gearEquip(sound);
  }

  gearIntake(amount) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastIntake || 0) < 0.10) return;
    this._lastIntake = now;
    const k = Math.min(1, (amount || 1) / 8);
    this.burst(440 + Math.random() * 380, 0.5, 0.17, 0.007 + k * 0.019, 'bandpass', 0.72, null, { pan: (Math.random() - 0.5) * 0.8 });
    if (k > 0.4) this.burst(130, 1.1, 0.13, 0.005 + k * 0.011, 'lowpass', 0.5);
    if (Math.random() < 0.5) this.grainVoice('dry', 0.004 + k * 0.008);
  }

  gearHum(amount) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastHum || 0) < 0.16) return;
    this._lastHum = now;
    const k = Math.min(1, (amount || 1) / 10);
    this.note(640 + Math.random() * 70, 0.24, 0.003 + k * 0.010, 'sine');
    this.note(960 + Math.random() * 80, 0.20, 0.002 + k * 0.007, 'triangle', 0.03);
  }

  // ──────────────────────────────────────────────────── 손맛 · 장치 · 연출
  // 접시에 알갱이가 앉는 소리: 도자기 접시 위 '톡/달그락'
  ceramicClink(gain, pan) {
    if (!this.ctx || this.muted) return;
    const g = gain == null ? 0.02 : gain;
    const base = 520 * (1 + (Math.random() - 0.5) * 0.18);
    const co = { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0015, pitchDrop: 1.45 };
    this.note(base, 0.075, g * 0.6, 'sine', 0, co);
    this.note(base * 2.71, 0.045, g * 0.22, 'sine', 0, co);     // 비화성 배음 — 도자기의 특징
    this.note(base * 5.13, 0.03, g * 0.10, 'sine', 0, co);
    this.burst(3600 + Math.random() * 900, 3.2, 0.016, g * 0.28, 'highpass', 1.3, null, { pan: pan, light: true });
  }

  // 핀셋·나무가 부딪히는 짧은 클릭
  tweezerTick(kind, gain, pan) {
    if (!this.ctx || this.muted) return;
    const g = gain == null ? 0.018 : gain;
    const to = { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0012, pitchDrop: 1.9 };
    if (kind === 'metal') {
      this.burst(4200 + Math.random() * 1400, 5.0, 0.018, g * 0.7, 'bandpass', 1.6, null, { pan: pan, light: true });
      this.note(2600 + Math.random() * 700, 0.035, g * 0.35, 'sine', 0, to);
    } else {
      this.burst(1500 + Math.random() * 900, 2.6, 0.03, g * 0.55, 'bandpass', 1.1, null, { pan: pan });
      this.note(430 + Math.random() * 160, 0.055, g * 0.5, 'triangle', 0, to);
    }
  }

  bayTick(wrong, matId) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastBayTick || 0) < 0.05) return;
    this.lastBayTick = now;
    if (wrong) {
      this.note(186, 0.1, 0.015, 'sine');
      this.note(139, 0.13, 0.010, 'triangle');
    } else {
      this.ceramicClink(0.012, (Math.random() - 0.5) * 0.6);
    }
  }

  woodTap() {
    this.burst(360, 1.6, 0.1, 0.05, 'bandpass', 0.68, this.sfxGain);
    this.grainVoice('wood', 0.03);
    this.note(150, 0.13, 0.035, 'triangle');
  }

  plink(index, gain) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlink < 0.03) return;
    this.lastPlink = now;
    const semi = PENTA[Math.abs(Math.floor(index)) % PENTA.length] + 12;
    const f = 261.63 * Math.pow(2, semi / 12);
    this.note(f, 0.13 + Math.random() * 0.08, gain || 0.03, 'sine');
  }

  // 새 배치가 쏟아질 때의 '차르르륵' — n알만큼, 0.6~1.6초에 걸쳐 연쇄 충돌 (보이스 상한 30으로 크랙 방지).
  pour(n) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const count = Math.max(12, Math.min(30, Math.round((n || 30) * 0.45)));
    const span = Math.min(1.6, 0.55 + count * 0.032);
    const t0 = ctx.currentTime;
    // ① 바닥을 까는 낮은 럼블 (묵직한 쏟아짐)
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.55;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(420, t0);
    lpf.frequency.exponentialRampToValueAtTime(140, t0 + span);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0.0001, t0);
    lg.gain.linearRampToValueAtTime(0.055, t0 + 0.09);
    lg.gain.exponentialRampToValueAtTime(0.012, t0 + span * 0.8);
    lg.gain.exponentialRampToValueAtTime(0.0001, t0 + span + 0.25);
    src.connect(lpf); lpf.connect(lg); lg.connect(this.asmrGain);
    if (this.reverbIn) lg.connect(this.reverbIn);
    src.start(t0, Math.random(), span + 0.3);
    src.stop(t0 + span + 0.3);
    // ② 연쇄 충돌 — 앞은 성기고 가운데가 가장 빽빽하다
    for (let i = 0; i < count; i++) {
      const u = i / Math.max(1, count - 1);
      const when = Math.pow(u, 0.72) * span + Math.random() * 0.05;
      const env = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.75 + 0.25;
      const pan = (Math.random() - 0.5) * 1.5;
      const kind = Math.random() < 0.55 ? 'dry' : Math.random() < 0.7 ? 'wood' : 'ceramic';
      this.grainVoice(kind, 0.006 + Math.random() * 0.016 * env, { when: when, pan: pan });
      if (Math.random() < 0.35) {
        this.burst(1200 + Math.random() * 2600, 1.4, 0.03, 0.005 + Math.random() * 0.012 * env, 'bandpass', 0.9 + Math.random() * 0.5, null,
          { when: when + Math.random() * 0.02, pan: -pan, light: true });
      }
    }
    // ③ 마지막에 곡물이 자리를 잡는 잔소리
    for (let i = 0; i < 5; i++) {
      this.grainVoice('dry', 0.004 + Math.random() * 0.006, { when: span + 0.05 + i * 0.05 + Math.random() * 0.03, pan: (Math.random() - 0.5) * 1.2 });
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
      this.burst(230, 1.1, 0.27, 0.05, 'lowpass', 0.55, this.sfxGain);
      this.note(104, 0.25, 0.036, 'sine');
      return;
    }
    set.forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.075, i * 0.055));
    this.burst(2400, 0.75, 0.3, 0.028, 'bandpass', 0.6, this.sfxGain);
  }

  cleanup() {
    this.burst(1050, 1.2, 0.075, 0.026, 'bandpass', 1.05, this.sfxGain);
    this.note(659.25, 0.15, 0.022, 'triangle');
    this.note(987.77, 0.19, 0.018, 'triangle', 0.05);
  }

  fever() {
    if (!this.ctx || this.muted) return;
    [0, 7, 12, 16, 19, 24].forEach((s, i) => this.bell(523.25 * Math.pow(2, s / 12), 0.06, i * 0.06));
    this.burst(2900, 0.7, 0.5, 0.024, 'bandpass', 0.5, this.sfxGain);
  }

  snapGrab(gear) {
    if (!this.ctx || this.muted) return;
    const pan = (Math.random() - 0.5) * 0.5;
    if (gear === 'metal') this.tweezerTick('metal', 0.024, pan);
    else if (gear === 'silicone' || gear === 'air' || gear === 'prism') this.tweezerTick('wood', 0.016, pan);
    else this.tweezerTick('wood', 0.022, pan);
  }

  // 새 배치가 착지: 높이(h)가 클수록 더 낮고 묵직한 '툭'
  grainLand(gain, h, matId) {
    if (!this.ctx || this.muted) return;
    const g = gain == null ? 1 : gain;
    const heavy = Math.min(1, (h || 0) / 360);
    const pan = (Math.random() - 0.5) * 1.3;
    const kind = matId === 'steel' || matId === 'goldchip' ? 'metal'
      : matId === 'beadB' || matId === 'beadY' || matId === 'beadC' || matId === 'beadM' ? 'glass'
        : matId === 'sand' || matId === 'millet' || matId === 'rice' ? 'dry'
          : matId === 'stone' || matId === 'gravel' ? 'ceramic' : 'wood';
    this.grainVoice(kind, (0.006 + heavy * 0.010) * g, { pan: pan });
    if (heavy > 0.55) this.note(78 + Math.random() * 24, 0.10, 0.012 * g, 'sine');
  }

  dropThud(home) {
    if (!this.ctx || this.muted) return;
    const pan = (Math.random() - 0.5) * 0.4;
    this.burst(400, 0.85, 0.095, 0.026, 'lowpass', 0.78, this.sfxGain, { pan: pan });
    this.ceramicClink(home ? 0.022 : 0.014, pan);
    if (home) this.note(587.33, 0.13, 0.011, 'triangle', 0.03);
  }

  stageClear(gradeKey) {
    if (!this.ctx || this.muted) return;
    const rank = { X: 0, D: 1, C: 2, B: 3, A: 4, S: 5, SS: 6, SSS: 7 }[gradeKey] || 3;
    if (rank < 3) return;
    const base = 523.25;
    const steps = rank >= 6 ? [0, 4, 7, 12, 16, 19] : rank >= 5 ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    steps.forEach((s, i) => this.bell(base * Math.pow(2, s / 12), 0.05 + rank * 0.004, 0.05 + i * 0.035));
    this.burst(2400, 0.9, 0.5, 0.026, 'bandpass', 0.55, this.sfxGain);
    if (rank >= 5) this.note(base / 2, 0.5, 0.024, 'sine', 0.02);
  }

  // 정산 도장이 꽂히는 소리 (등급이 높을수록 묵직)
  stampThud(rank) {
    if (!this.ctx || this.muted) return;
    const k = Math.min(1, (rank || 3) / 7);
    this.burst(180 + k * 90, 0.9, 0.16, 0.05 + k * 0.03, 'lowpass', 0.6, this.sfxGain);
    this.note(96 - k * 18, 0.2, 0.04 + k * 0.02, 'sine');
    this.burst(1800, 1.4, 0.06, 0.012 + k * 0.012, 'bandpass', 1.1, this.sfxGain);
  }

  // 접시가 서빙되어 나가는 바스락 (0.4초)
  cashServe(gradeKey) {
    if (!this.ctx || this.muted) return;
    for (let i = 0; i < 6; i++) {
      this.burst(700 + Math.random() * 1400, 1.1, 0.14, 0.008 + Math.random() * 0.008, 'bandpass', 0.7,
        null, { when: i * 0.045, pan: (Math.random() - 0.5) * 1.2 });
    }
  }

  achievement() {
    if (!this.ctx || this.muted) return;
    [0, 7, 12, 19].forEach((s, i) => this.bell(523.25 * Math.pow(2, s / 12), 0.055, i * 0.07));
  }

  buy() {
    this.note(392, 0.16, 0.036, 'triangle');
    this.note(587.33, 0.3, 0.028, 'triangle', 0.06);
    this.bell(783.99, 0.036, 0.1);
  }

  deny() {
    this.note(178, 0.14, 0.036, 'sine');
    this.note(148, 0.18, 0.028, 'sine', 0.05);
  }

  crack() {
    this.burst(3200, 1.5, 0.1, 0.08, 'highpass', 1.5, this.sfxGain);
    this.burst(1400, 2.2, 0.13, 0.045, 'bandpass', 1.05, this.sfxGain);
  }

  tapWave() {
    this.burst(280, 0.6, 0.3, 0.05, 'lowpass', 0.5, this.sfxGain);
    this.note(92, 0.26, 0.04, 'sine');
  }

  pinch(on) {
    if (!this.ctx || this.muted) return;
    if (on) this.tweezerTick('wood', 0.02, (Math.random() - 0.5) * 0.3);
    else this.burst(1400, 2.2, 0.06, 0.016, 'bandpass', 0.9, this.sfxGain);
  }

  // ─── v11: Space 정렬 파동 ────────────────────────────────────────────
  skillCast(power) {
    if (!this.ctx || this.muted) return;
    const k = Math.min(2.4, power || 1);
    // 바닥을 밀고 나가는 낮은 파동 + 위로 흩어지는 공기
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.5;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(180, t0);
    bp.frequency.exponentialRampToValueAtTime(1400, t0 + 0.5);
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.09, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    src.connect(bp); bp.connect(g); g.connect(this.sfxGain);
    if (this.reverbIn) g.connect(this.reverbIn);
    src.start(t0, Math.random(), 0.8);
    src.stop(t0 + 0.8);
    this.note(72, 0.5, 0.05, 'sine');
    this.note(144, 0.4, 0.02, 'triangle', 0.03);
    // 곡물이 밀리며 흩어지는 연쇄
    for (let i = 0; i < 10; i++) {
      this.grainVoice('dry', 0.005 + Math.random() * 0.012, { when: 0.04 + i * 0.035, pan: (Math.random() - 0.5) * 1.6 });
    }
    this.bell(784 * (0.9 + 0.1 * k), 0.03, 0.02);
  }

  // 덩어리가 깨지며 알갱이가 우르르 풀리는 소리
  clumpBreak(n) {
    if (!this.ctx || this.muted) return;
    const c = Math.max(2, Math.min(8, n || 4));
    this.crack();
    this.note(120, 0.12, 0.035, 'sine');
    for (let i = 0; i < c * 2; i++) {
      this.grainVoice(i % 2 ? 'ceramic' : 'dry', 0.007 + Math.random() * 0.012,
        { when: 0.02 + Math.random() * 0.22, pan: (Math.random() - 0.5) * 1.6 });
    }
  }

  // ─── v12: 접시 턱 · 쓸기 충격파 · 공명 연쇄 · 새 해금 ────────────────
  // 접시 테두리에 알갱이가 막히는 소리 — 도자기 턱에 살짝 부딪는 '톡'
  rimThud() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastRim || 0) < 0.06) return;
    this._lastRim = now;
    const pan = (Math.random() - 0.5) * 0.6;
    // ceramicClink 첫 인자는 절대 게인(기본 0.02) — 과도한 폭음 방지를 위해 0.015 사용
    if (this.ceramicClink) this.ceramicClink(0.015, pan);
    this.note(196, 0.09, 0.014, 'triangle', 0, { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.002, pitchDrop: 1.25 });
  }

  // v12 AGY: 장치↔장치 공장 연쇄 시너지 틱 (송풍→레일 / 레일→로봇)
  synergyTick(kind) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastSynergy || 0) < 0.09) return;
    this._lastSynergy = now;
    const pan = (Math.random() - 0.5) * 0.8;
    if (kind === 'railRobot') {
      this.note(587.33, 0.08, 0.014, 'sine', 0, { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0015, pitchDrop: 1.35 });
      this.note(880, 0.09, 0.010, 'triangle', 0.028, { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0015, pitchDrop: 1.2 });
    } else {
      this.burst(2800 + Math.random() * 900, 2.0, 0.032, 0.012, 'bandpass', 1.15, null, { pan: pan, light: true });
      this.note(440, 0.065, 0.011, 'sine', 0, { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.0015, pitchDrop: 1.4 });
    }
  }

  // 쓸기 충격파 — 낮게 깔리는 '움찔' + 공기 터짐
  shock(broken) {
    if (!this.ctx || this.muted) return;
    this.burst(240, 0.55, 0.5, 0.06, 'lowpass', 0.4, this.sfxGain);
    this.note(64, 0.24, 0.045, 'sine');
    if (broken) this.crack();
  }

  // 공명 연쇄 — 맑은 아르페지오가 알 수만큼 이어진다
  resonance(n) {
    if (!this.ctx || this.muted) return;
    const c = Math.max(1, Math.min(6, n || 1));
    for (let i = 0; i < c; i++) this.bell(659.25 * Math.pow(2, (i * 3) / 12), 0.02, i * 0.055);
    this.burst(3200, 1.4, 0.12, 0.012, 'bandpass', 0.7, this.asmrGain);
  }

  // 새 스테이지 해금 — 성취의 화음
  unlock() {
    if (!this.ctx || this.muted) return;
    [0, 4, 7, 12, 16].forEach((s, i) => this.bell(392 * Math.pow(2, s / 12), 0.05, i * 0.075));
  }

  // 장치 앰비언스 — 진동 레일 웅웅 / 로봇 서보
  setVibrator(on, level) {
    if (!this.vibHum || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.vibHum.gain.setTargetAtTime(on && !this.muted ? 0.009 + (level || 0) * 0.005 : 0, t, 0.2);
    if (this.vibOsc) this.vibOsc.frequency.setTargetAtTime(88 + (level || 0) * 26, t, 0.3);
  }

  setRobot(on, level) {
    if (!this.servo || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.servo.gain.setTargetAtTime(on && !this.muted ? 0.004 + (level || 0) * 0.002 : 0, t, 0.25);
    if (this.servoOsc) this.servoOsc.frequency.setTargetAtTime(160 + (level || 0) * 32, t, 0.4);
  }

  // 로봇 팔의 짧은 기계 클릭 — 관절이 딸깍 거리는 한 번의 소리 (R1 AGY 피드백).
  // 움직임이 시작될 때, 그리고 팔이 알갱이를 집을 때만 울린다 (90ms 간격 제한).
  servoTick(intensity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastServo || 0) < 0.09) return;
    this._lastServo = now;
    const g = 0.008 + 0.010 * Math.max(0, Math.min(1, intensity == null ? 0.6 : intensity));
    const pan = (Math.random() - 0.5) * 0.5;
    // 딸깍: 짧은 금속성 밴드 + 아주 낮은 나무 몸통 (기계 팔이 접시 위에서 내는 소리)
    this.burst(2400 + Math.random() * 1600, 3.4, 0.020, g * 0.85, 'bandpass', 1.35, this.sfxGain,
      { pan: pan, reverb: true, attack: 0.001 });
    this.note(210 + Math.random() * 60, 0.045, g * 0.5, 'triangle', 0, { dest: this.asmrGain, pan: pan, reverb: true, attack: 0.002, pitchDrop: 2.2 });
    this.burst(520, 1.2, 0.055, g * 0.45, 'lowpass', 0.9, this.sfxGain, { pan: pan });
  }

  sieveShake() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    for (let i = 0; i < 10; i++) {
      const when = i * 0.019 + Math.random() * 0.012;
      const pan = (Math.random() - 0.5) * 1.2;
      this.burst(1400 + Math.random() * 2400, 1.6, 0.05, 0.010 + Math.random() * 0.016, 'bandpass', 1.05, null, { when: when, pan: pan, light: true });
      if (i % 3 === 0) this.grainVoice('dry', 0.008, { when: when, pan: pan });
    }
    this.note(210, 0.12, 0.016, 'triangle');
  }

  railRoll(speed) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastRail || 0) < 0.05) return;
    this._lastRail = now;
    const k = 0.35 + Math.min(1, speed) * 0.65;
    const pan = (Math.random() - 0.5) * 1.3;
    this.burst(400 + Math.random() * 300, 1.05, 0.05, 0.009 + k * 0.024, 'lowpass', 0.7, null, { pan: pan });
    if (Math.random() < 0.5) this.grainVoice('glass', 0.005 * k, { pan: pan });
  }

  staticCharge() {
    if (!this.ctx || this.muted) return;
    this.burst(2700, 0.9, 0.5, 0.018, 'bandpass', 0.5, this.sfxGain);
    [0, 5, 12].forEach((s, i) => this.note(440 * Math.pow(2, s / 12), 0.3, 0.018, 'triangle', i * 0.05));
  }

  staticCrackle() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastStatic || 0) < 0.075) return;
    this._lastStatic = now;
    this.burst(4800 + Math.random() * 2800, 3.0, 0.02, 0.004 + Math.random() * 0.009, 'highpass', 1.5, null, { light: true });
    if (Math.random() < 0.3) this.note(2200 + Math.random() * 1400, 0.02, 0.003, 'square');
  }

  magnetPulse() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this._lastMag || 0) < 0.13) return;
    this._lastMag = now;
    this.note(88 + Math.random() * 24, 0.12, 0.016, 'sine');
    this.burst(400, 2.2, 0.09, 0.006, 'lowpass', 0.6);
  }

  setBlower(on, level) {
    if (!this.whoosh || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.whoosh.gain.setTargetAtTime(on && !this.muted ? 0.030 + (level || 0) * 0.014 : 0, t, 0.25);
  }

  setMagnet(on, level) {
    if (!this.hum || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.hum.gain.setTargetAtTime(on && !this.muted ? 0.012 + (level || 0) * 0.006 : 0, t, 0.3);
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

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
}
