// 灯影决 · 原创五声小曲。谱子以八分音符为一格，数字为 MIDI 音高，0 为休止。
const WATER = [
  [62, 0, 69, 0, 74, 76, 0, 69], [67, 0, 71, 74, 0, 69, 0, 0],
  [59, 0, 66, 0, 69, 71, 74, 0], [64, 0, 69, 0, 66, 0, 0, 0],
  [62, 0, 69, 74, 0, 78, 76, 0], [67, 0, 74, 0, 71, 69, 0, 0],
  [64, 0, 66, 69, 0, 71, 0, 66], [62, 0, 69, 0, 74, 0, 0, 0]
];
const TIDE = [
  [50, 0, 62, 69, 0, 66, 62, 0], [59, 0, 66, 0, 71, 69, 0, 66],
  [55, 0, 62, 0, 67, 0, 71, 74], [57, 64, 0, 69, 0, 64, 62, 0],
  [50, 0, 69, 0, 74, 76, 0, 74], [59, 0, 66, 71, 0, 74, 69, 0],
  [55, 62, 67, 0, 71, 0, 69, 66], [57, 0, 64, 0, 69, 0, 0, 0]
];
const BASS = [38, 35, 31, 33, 38, 35, 31, 33];
const hz = n => 440 * 2 ** ((n - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class AudioDirector {
  constructor() {
    this.enabled = true;
    this.mode = 'menu';
    this.last = {};
  }

  // Call synchronously inside pointerdown / keydown, even if initially muted.
  unlock() {
    if (this.closed) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      if (!this.ctx) {
        const c = this.ctx = new Context();
        const limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 8;
        limiter.ratio.value = 5;
        limiter.attack.value = .003;
        limiter.release.value = .16;
        limiter.connect(c.destination);
        this.out = c.createGain();
        this.out.gain.value = this.enabled ? .74 : 0;
        this.out.connect(limiter);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const b = this.noise.getChannelData(0);
        for (let i = 0; i < b.length; i++) b[i] = 2 * Math.random() - 1;
        // A silent one-frame buffer primes hardware on mobile Safari.
        const spark = c.createBufferSource();
        spark.buffer = c.createBuffer(1, 1, c.sampleRate);
        spark.connect(c.destination);
        spark.start();
        this._score();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // The game must remain usable when the browser blocks audio.
      this.destroy();
    }
  }

  setEnabled(on) {
    if (this.enabled === !!on) return;
    this.enabled = !!on;
    if (!this.ctx) return;
    this.out.gain.setTargetAtTime(on ? .74 : 0, this.ctx.currentTime, .012);
    this._score();
  }

  scene(name) {
    if (name === this.mode) return;
    this.mode = name;
    this._score();
  }

  destroy() {
    this.closed = true;
    clearInterval(this.timer);
    if (this.ctx) {
      this.out?.disconnect();
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  _score() {
    clearInterval(this.timer);
    const c = this.ctx;
    if (!c) return;
    if (this.band) {
      this.band.gain.setTargetAtTime(0, c.currentTime, .04);
      this.band = null;
    }
    if (!this.enabled || !['menu', 'fight'].includes(this.mode)) return;
    const fight = this.mode === 'fight', step = 30 / (fight ? 112 : 74);
    const band = this.band = c.createGain();
    band.gain.value = fight ? .60 : .68;
    band.connect(this.out);
    // A single quiet reflection gives the strings some depth, without feedback.
    const delay = c.createDelay(), wet = c.createGain();
    delay.delayTime.value = step * .75;
    wet.gain.value = fight ? .10 : .19;
    band.connect(delay);
    delay.connect(wet);
    wet.connect(this.out);
    let tick = 0, next = c.currentTime + .03;
    const pulse = () => {
      if (next < c.currentTime) next = c.currentTime + .01;
      while (next < c.currentTime + .16) {
        this._beat(band, next, tick++ % 64, step, fight);
        next += step;
      }
    };
    pulse();
    this.timer = setInterval(pulse, 70);
  }

  _beat(bus, t, k, step, fight) {
    const bar = k >> 3, pos = k % 8, note = (fight ? TIDE : WATER)[bar][pos];
    const tone = (...args) => this._tone(bus, t, ...args);
    if (note) {
      const f = hz(note), d = fight ? .49 : 1.32;
      const level = (pos & 1) ? .045 : .072;
      tone(f * 1.012, f, d, level, 'triangle', -.22);
      tone(f * 2.007, f * 2.004, d * .34, level * .45, 'sine', -.10);
      tone(f * 3.018, f * 3.012, .085, level * .18, 'sine', -.15);
    }
    if (pos === 0 || (fight && pos === 5)) {
      const f = hz(fight ? BASS[bar] : WATER[bar][0] - 12);
      tone(f, f, step * (fight ? 4 : 9), .09, 'sine', 0, .04);
      tone(f * 1.5, f * 1.5, step * 5, .031, 'triangle', .24, .09);
    }
    if (fight) {
      const accent = [1, 0, .28, .68, .32, 0, .8, bar % 2 ? .32 : 0][pos];
      if (accent) {
        tone(158, 60, .32, .20 * accent);
        tone(275, 133, .11, .062 * accent, 'triangle');
        this._air(bus, t, 680, 310, .115, .14 * accent, .09);
      }
      if (pos === 2 || pos === 6) this._air(bus, t, 3700, 1300, .074, .045, .3);
    } else if (pos === 0 || pos === 4) {
      const pitch = [0,0, 81,78, 76,0, 74,0, 0,0, 83,81, 78,76, 74,0][k / 4];
      if (pitch) {
        const f = hz(pitch);
        tone(f * .982, f, 1.88, .044, 'sine', .26, .18);
        tone(f * 2.01, f * 2, 1.7, .006, 'sine', .22, .16);
        this._air(bus, t, f * 2.3, f * 1.88, 1.2, .017, .26, .19);
      }
    }
  }

  _voice(bus, source, t, d, amp, pan, attack, filter) {
    const c = this.ctx, env = c.createGain();
    env.gain.setValueAtTime(.00001, t);
    env.gain.linearRampToValueAtTime(amp, t + attack);
    env.gain.exponentialRampToValueAtTime(.00001, t + d);
    if (filter) {
      source.connect(filter);
      filter.connect(env);
    } else source.connect(env);
    if (pan && c.createStereoPanner) {
      const side = c.createStereoPanner();
      side.pan.value = pan;
      env.connect(side);
      side.connect(bus);
    } else env.connect(bus);
    source.start(t);
    source.stop(t + d + .01);
  }

  _tone(bus, t, from, to, d, amp, type = 'sine', pan = 0, attack = .005) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + Math.min(.09, d * .54));
    this._voice(bus, osc, t, d, amp, pan, attack);
  }

  _air(bus, t, from, to, d, amp, pan = 0, attack = .004) {
    const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter();
    source.buffer = this.noise;
    source.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = .79;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + d * .72);
    this._voice(bus, source, t, d, amp, pan, attack, filter);
  }

  play(name, power = 1, pan = 0) {
    if (!this.ctx || !this.enabled || this.mode === 'pause' && name !== 'tap') return;
    const t = this.ctx.currentTime, p = clamp(power, 1, 3), side = clamp(pan, -1, 1) * .62;
    if (t - this.last[name] < (name === 'charge' ? .35 : .04)) return;
    this.last[name] = t;
    const tone = (a, b, d, v, delay = 0, type = 'sine') =>
      this._tone(this.out, t + delay, a, b, d, v, type, side);
    const air = (a, b, d, v, rise) => this._air(this.out, t, a, b, d, v, side, rise);
    const notes = (seq, step, vol) => seq.forEach((n, i) => {
      const f = hz(n);
      tone(f * 1.02, f, .62, vol, step * i, 'triangle');
      tone(f * 2.005, f * 2, .21, vol * .26, step * i);
    });
    switch (name) {
      case 'tap': notes([74], 0, .066); break;
      case 'pick': notes([69, 76], .066, .093); break;
      case 'start': notes([50, 62, 69, 74], .086, .12); break;
      case 'round':
        tone(190, 56, .62, .29);
        notes([62, 69], .04, .094);
        break;
      case 'hit': {
        const r = .92 + Math.random() * .16;
        tone(197 * r, 74 - p * 9, .205 + .055 * p, .21 + .045 * p);
        tone(405 * r, 125, .116, .14, .006, 'triangle');
        air(2350 * r, 310, .125 + .04 * p, .23 + .055 * p);
        if (p > 1) tone(111, 45, .35, .10, .051);
        break;
      }
      case 'guard':
        air(2770, 645, .17, .21);
        tone(931, 836, .26, .075);
        tone(1460, 1395, .22, .036);
        tone(206, 80, .18, .13);
        break;
      case 'dash': air(390, 2140, .34, .21, .064); break;
      case 'jump': air(330, 1040, .29, .125, .037); break;
      case 'land':
        tone(132, 66, .21, .117);
        air(691, 215, .19, .125);
        break;
      case 'swing': air(1370 + Math.random() * 360, 290, .167 + p * .036, .15, .031); break;
      case 'skill':
        air(320, 2330, .44, .27, .079);
        tone(137, 410, .29, .083, .025, 'triangle');
        tone(221, 62, .37, .155, .107);
        break;
      case 'charge':
        air(210, 1250, .53, .16, .16);
        tone(174, 330, .47, .054);
        break;
      case 'super':
        air(245, 3400, .78, .31, .19);
        notes([45, 57, 64, 69, 76], .052, .102);
        tone(177, 41, .8, .31, .19);
        break;
      case 'ko':
        tone(158, 38, .89, .32);
        tone(284, 49, .79, .13, .078, 'triangle');
        air(1500, 137, .62, .22);
        break;
      case 'win': notes([62, 66, 69, 74, 76, 81, 74], .132, .122); break;
      case 'lose': notes([69, 66, 62, 57, 50], .23, .105); break;
    }
  }
}
