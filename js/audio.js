/* Finger Dance — synthé chiptune (WebAudio) + séquenceur */
(function () {
  const FD = window.FD;

  const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function noteToMidi(s) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
    if (!m) throw new Error('Note invalide : ' + s);
    const n = NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return n + (parseInt(m[3], 10) + 1) * 12;
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function parseChord(name) {
    const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name);
    if (!m) throw new Error('Accord invalide : ' + name);
    const root = (NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
    const minor = m[3] === 'm';
    const iv = minor ? [0, 3, 7] : [0, 4, 7];
    if (m[4]) iv.push(10);
    return { root, intervals: iv };
  }
  FD.noteToMidi = noteToMidi;
  FD.parseChord = parseChord;

  /* Forme d'onde arbitraire -> PeriodicWave (DFT) */
  function makeWave(ctx, fn, H) {
    H = H || 40;
    const N = 1024;
    const xs = new Float32Array(N);
    for (let i = 0; i < N; i++) xs[i] = fn(i / N);
    const real = new Float32Array(H + 1);
    const imag = new Float32Array(H + 1);
    for (let n = 1; n <= H; n++) {
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) {
        const a = (2 * Math.PI * n * i) / N;
        re += xs[i] * Math.cos(a);
        im += xs[i] * Math.sin(a);
      }
      real[n] = (re * 2) / N;
      imag[n] = (im * 2) / N;
    }
    return ctx.createPeriodicWave(real, imag);
  }

  class Synth {
    constructor() {
      this.ctx = null;
      this._lastCt = 0;
      this._lastPn = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));

      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      this.master.connect(comp);
      comp.connect(ctx.destination);

      this.music = ctx.createGain();
      this.music.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.6;
      this.sfxBus.connect(this.master);

      // Ondes "NES" : pulses 12.5 / 25 / 50 % et triangle 4 bits
      this.waves = {
        p125: makeWave(ctx, (p) => (p < 0.125 ? 1 : -1)),
        p25: makeWave(ctx, (p) => (p < 0.25 ? 1 : -1)),
        p50: makeWave(ctx, (p) => (p < 0.5 ? 1 : -1)),
        tri: makeWave(ctx, (p) => {
          const t = p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
          return Math.round(t * 7.5) / 7.5;
        }),
      };

      // Bruit "LFSR" granuleux (échantillon tenu 2 samples)
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let lfsr = 1, v = 0;
      for (let i = 0; i < len; i++) {
        if (i % 2 === 0) {
          const bit = (lfsr ^ (lfsr >> 1)) & 1;
          lfsr = (lfsr >> 1) | (bit << 14);
          v = lfsr & 1 ? 1 : -1;
          v *= 0.6 + 0.4 * Math.random();
        }
        d[i] = v;
      }
      this.noiseBuf = buf;
    }

    setVolume(v) {
      if (this.master) this.master.gain.value = v;
    }

    /* Horloge audio lissée (currentTime avance par paquets sur certains navigateurs) */
    clock() {
      const c = this.ctx;
      if (!c) return 0;
      const ct = c.currentTime;
      const pn = performance.now();
      if (ct !== this._lastCt) {
        this._lastCt = ct;
        this._lastPn = pn;
      }
      if (c.state !== 'running') return ct;
      return ct + Math.min(0.05, (pn - this._lastPn) / 1000);
    }

    latency() {
      const c = this.ctx;
      if (!c) return 0;
      return (c.outputLatency || 0) + (c.baseLatency || 0);
    }

    tone(dest, wave, midi, t, dur, vol, o) {
      o = o || {};
      const ctx = this.ctx;
      const f = mtof(midi);
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      if (o.slide) {
        osc.frequency.setValueAtTime(f * o.slide, t);
        osc.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      } else {
        osc.frequency.setValueAtTime(f, t);
      }
      const g = ctx.createGain();
      const a = o.attack != null ? o.attack : 0.004;
      const dc = o.decay != null ? o.decay : 0.08;
      const s = o.sustain != null ? o.sustain : 0.7;
      const r = o.release != null ? o.release : 0.05;
      const hold = Math.max(dur, a + dc);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + a);
      g.gain.linearRampToValueAtTime(vol * s, t + a + dc);
      g.gain.setValueAtTime(vol * s, t + hold);
      g.gain.linearRampToValueAtTime(0.0001, t + hold + r);
      if (o.vibrato && dur > 0.28) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.8;
        const lg = ctx.createGain();
        lg.gain.setValueAtTime(0, t);
        lg.gain.setValueAtTime(0, t + 0.16);
        lg.gain.linearRampToValueAtTime(f * 0.016, t + 0.36);
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + hold + r + 0.05);
      }
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + hold + r + 0.03);
    }

    /* Accord en arpège ultra-rapide : LE son chiptune */
    chipArp(dest, wave, midis, t, dur, vol) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      const rate = 1 / 30;
      let k = 0;
      for (let tt = t; tt < t + dur; tt += rate, k++) {
        osc.frequency.setValueAtTime(mtof(midis[k % midis.length]), tt);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.linearRampToValueAtTime(vol * 0.55, t + 0.12);
      g.gain.setValueAtTime(vol * 0.55, t + Math.max(dur, 0.12));
      g.gain.linearRampToValueAtTime(0.0001, t + Math.max(dur, 0.12) + 0.03);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + Math.max(dur, 0.12) + 0.05);
    }

    noise(dest, t, dur, vol, type, freq, q) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q || 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 1.5);
      src.stop(t + dur + 0.02);
    }

    drum(dest, type, t) {
      const ctx = this.ctx;
      switch (type) {
        case 'k': {
          const o = ctx.createOscillator();
          o.setPeriodicWave(this.waves.tri);
          o.frequency.setValueAtTime(170, t);
          o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.95, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
          o.connect(g);
          g.connect(dest);
          o.start(t);
          o.stop(t + 0.26);
          this.noise(dest, t, 0.025, 0.35, 'lowpass', 2500);
          break;
        }
        case 's': {
          this.noise(dest, t, 0.17, 0.55, 'bandpass', 1900, 0.8);
          this.noise(dest, t, 0.09, 0.25, 'highpass', 5000);
          const o = ctx.createOscillator();
          o.setPeriodicWave(this.waves.tri);
          o.frequency.setValueAtTime(260, t);
          o.frequency.exponentialRampToValueAtTime(150, t + 0.07);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.4, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
          o.connect(g);
          g.connect(dest);
          o.start(t);
          o.stop(t + 0.1);
          break;
        }
        case 'h':
          this.noise(dest, t, 0.045, 0.2, 'highpass', 7500);
          break;
        case 'o':
          this.noise(dest, t, 0.2, 0.16, 'highpass', 6500);
          break;
        case 'c':
          this.noise(dest, t, 1.2, 0.24, 'highpass', 3800);
          break;
        case 'x': // clap d'assistance
          this.noise(dest, t, 0.06, 0.45, 'bandpass', 1400, 1.4);
          this.noise(dest, t + 0.012, 0.05, 0.3, 'bandpass', 1400, 1.4);
          break;
      }
    }

    sfx(name) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + 0.01;
      const W = this.waves, d = this.sfxBus;
      const o = { attack: 0.002, decay: 0.03, sustain: 0.6, release: 0.03 };
      switch (name) {
        case 'move':
          this.tone(d, W.p25, 84, t, 0.04, 0.22, o);
          break;
        case 'select':
          this.tone(d, W.p25, 79, t, 0.05, 0.22, o);
          this.tone(d, W.p25, 86, t + 0.06, 0.08, 0.22, o);
          break;
        case 'back':
          this.tone(d, W.p25, 76, t, 0.05, 0.22, o);
          this.tone(d, W.p25, 69, t + 0.06, 0.08, 0.22, o);
          break;
        case 'go':
          [72, 76, 79, 84, 88, 91].forEach((m, i) => this.tone(d, W.p50, m, t + i * 0.045, 0.05, 0.2, o));
          break;
        case 'count':
          this.tone(d, W.p50, 81, t, 0.08, 0.22, o);
          break;
        case 'countgo':
          this.tone(d, W.p50, 93, t, 0.25, 0.22, o);
          break;
        case 'fall':
          this.drum(d, 'k', t);
          this.tone(d, W.p50, 64, t, 0.35, 0.25, { attack: 0.002, decay: 0.3, sustain: 0.2, release: 0.05, slide: 2 });
          break;
        case 'fail':
          [72, 68, 65, 60, 55, 48].forEach((m, i) => this.tone(d, W.p25, m, t + i * 0.12, 0.11, 0.25, o));
          break;
        case 'clear':
          [72, 76, 79, 84, 79, 84, 88, 91, 96].forEach((m, i) => this.tone(d, W.p25, m, t + i * 0.07, 0.07, 0.2, o));
          break;
      }
    }
  }
  FD.Synth = Synth;

  /* ---------- Compilation d'un morceau en évènements ---------- */

  function bassEvents(style, chord, bs, step, ev) {
    let root = 36 + chord.root;
    if (root < 40) root += 12; // reste entre E2 et D#3
    const fifth = root + 7;
    const add = (i, m, len) => ev.push({ t: (bs + i) * step, ch: 'bass', midi: m, dur: len * step * 0.9 });
    switch (style) {
      case 'octave':
        for (let i = 0; i < 16; i += 2) add(i, (i / 2) % 2 ? root + 12 : root, 1.6);
        break;
      case 'drive':
        for (let i = 0; i < 16; i += 2) add(i, i === 14 ? fifth : root, 1.5);
        break;
      case 'pump':
        add(0, root, 3); add(4, root, 1.6); add(6, root + 12, 1.4);
        add(8, fifth, 3); add(12, root, 1.6); add(14, root + 12, 1.4);
        break;
      case 'gallop':
        for (let i = 0; i < 16; i += 4) { add(i, root, 1.4); add(i + 2, root, 0.8); add(i + 3, root + 12, 0.8); }
        break;
      case 'hold':
        add(0, root, 15);
        break;
    }
  }

  function arpEvents(style, chord, bs, step, ev) {
    let base = 60 + chord.root;
    if (base > 66) base -= 12;
    const t3 = chord.intervals.slice(0, 3).map((i) => base + i);
    const up = [t3[0], t3[1], t3[2], t3[0] + 12];
    switch (style) {
      case 'up16':
        for (let i = 0; i < 16; i++) ev.push({ t: (bs + i) * step, ch: 'arp', midi: up[i % 4] + 12, dur: step * 0.7 });
        break;
      case 'updown8': {
        const seq = [0, 1, 2, 3, 2, 1, 0, 1];
        for (let i = 0; i < 8; i++) ev.push({ t: (bs + i * 2) * step, ch: 'arp', midi: up[seq[i]] + 12, dur: step * 1.4 });
        break;
      }
      case 'chip': {
        const pos = [0, 3, 6, 8, 11, 14];
        const len = [3, 3, 2, 3, 3, 2];
        pos.forEach((p, k) => ev.push({ t: (bs + p) * step, ch: 'chip', midis: up, dur: len[k] * step * 0.85 }));
        break;
      }
      case 'pad':
        ev.push({ t: bs * step, ch: 'chip', midis: up, dur: 16 * step * 0.95, vol: 0.045 });
        break;
    }
  }

  FD.compileSong = function (song) {
    const step = 60 / song.bpm / 4;
    const ev = [], mel = [], drums = [], sections = [];
    let bar = 0;
    for (const name of song.order) {
      const sec = song.sections[name];
      const nb = sec.chords.length;
      const s0 = bar * 16;
      sections.push({ name, startStep: s0, bars: nb, t: s0 * step });

      if (sec.melody) {
        const toks = sec.melody.join(' ').trim().split(/\s+/);
        if (toks.length !== nb * 16) console.warn('Longueur mélodie', song.id, name, toks.length, '≠', nb * 16);
        let cur = null;
        const push = () => {
          mel.push(cur);
          const e = { t: cur.step * step, ch: 'lead', midi: cur.midi, dur: cur.len * step * 0.92, wave: song.leadWave || 'p25' };
          ev.push(e);
          if (sec.double) ev.push({ t: e.t, ch: 'lead2', midi: cur.midi - 12, dur: e.dur });
          cur = null;
        };
        toks.forEach((tk, i) => {
          if (tk === '-') { if (cur) cur.len++; return; }
          if (cur) push();
          if (tk === '.') return;
          cur = { step: s0 + i, midi: noteToMidi(tk), len: 1 };
        });
        if (cur) push();
      }

      for (let b = 0; b < nb; b++) {
        const chord = parseChord(sec.chords[b]);
        const bs = s0 + b * 16;
        if (sec.bass) bassEvents(sec.bass, chord, bs, step, ev);
        if (sec.arp) arpEvents(sec.arp, chord, bs, step, ev);
        let dp = song.drums[sec.drums];
        if (sec.fill && b === nb - 1) dp = song.drums.fill;
        if (sec.end && b === nb - 1) dp = song.drums.end;
        if (dp) {
          const dt = dp.trim().split(/\s+/);
          if (dt.length !== 16) console.warn('Longueur batterie', song.id, sec.drums, dt.length);
          dt.forEach((tk, i) => {
            if (tk === '.') return;
            for (const c of tk) {
              ev.push({ t: (bs + i) * step, ch: 'drum', type: c });
              drums.push({ step: bs + i, type: c });
            }
          });
        }
        if (sec.crash && b === 0) {
          ev.push({ t: bs * step, ch: 'drum', type: 'c' });
          drums.push({ step: bs, type: 'c' });
        }
      }
      bar += nb;
    }
    ev.sort((a, b) => a.t - b.t);
    return { song, step, bpm: song.bpm, events: ev, melody: mel, drums, sections, totalSteps: bar * 16, duration: bar * 16 * step };
  };

  /* ---------- Lecteur (ordonnanceur à anticipation) ---------- */
  class Player {
    constructor(synth) {
      this.s = synth;
      this.playing = false;
      this.out = null;
    }

    start(compiled, offset, delay, opts) {
      opts = opts || {};
      this.stop(0.02);
      const s = this.s, ctx = s.ctx;
      this.c = compiled;
      this.events = opts.events || compiled.events;
      const out = (this.out = ctx.createGain());
      out.connect(s.music);
      // Lead + écho "dotted eighth"
      const leadIn = (this.leadIn = ctx.createGain());
      leadIn.connect(out);
      const dl = ctx.createDelay(1);
      dl.delayTime.value = compiled.step * 3;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2800;
      const fb = ctx.createGain();
      fb.gain.value = 0.3;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      leadIn.connect(dl);
      dl.connect(lp);
      lp.connect(fb);
      fb.connect(dl);
      lp.connect(wet);
      wet.connect(out);
      this.fx = [leadIn, dl, lp, fb, wet];

      const now = ctx.currentTime;
      this.startTime = now + delay - offset;
      this.idx = 0;
      while (this.idx < this.events.length && this.events[this.idx].t < offset - 0.001) this.idx++;
      if (opts.fadeIn) {
        out.gain.setValueAtTime(0.0001, now);
        out.gain.linearRampToValueAtTime(1, now + opts.fadeIn);
      }
      this.stopAt = opts.stopAfter ? offset + opts.stopAfter : 0;
      this.onEnd = opts.onEnd || null;
      this.playing = true;
      this.timer = setInterval(() => this.pump(), 20);
      this.pump();
    }

    pump() {
      if (!this.playing) return;
      const ctx = this.s.ctx;
      const horizon = ctx.currentTime + 0.3;
      const ev = this.events;
      while (this.idx < ev.length) {
        const e = ev[this.idx];
        const t = this.startTime + e.t;
        if (t > horizon) break;
        if (t >= ctx.currentTime - 0.03) this.play(e, Math.max(t, ctx.currentTime));
        this.idx++;
      }
      if (this.stopAt && this.songTime() > this.stopAt) {
        const cb = this.onEnd;
        this.stop(1.2);
        if (cb) cb();
      }
    }

    play(e, t) {
      const s = this.s, W = s.waves;
      switch (e.ch) {
        case 'lead':
          s.tone(this.leadIn, W[e.wave] || W.p25, e.midi, t, e.dur, 0.2, { vibrato: true, decay: 0.1, sustain: 0.72, release: 0.06 });
          break;
        case 'lead2':
          s.tone(this.out, W.p50, e.midi, t, e.dur, 0.08, { decay: 0.1, sustain: 0.6, release: 0.05 });
          break;
        case 'bass':
          s.tone(this.out, W.tri, e.midi, t, e.dur, 0.5, { attack: 0.002, decay: 0.05, sustain: 0.9, release: 0.02 });
          break;
        case 'arp':
          s.tone(this.out, W.p125, e.midi, t, e.dur, 0.07, { attack: 0.002, decay: 0.05, sustain: 0.5, release: 0.03 });
          break;
        case 'chip':
          s.chipArp(this.out, W.p25, e.midis, t, e.dur, e.vol || 0.065);
          break;
        case 'drum':
          s.drum(this.out, e.type, t);
          break;
      }
    }

    songTime() {
      return this.s.clock() - this.startTime;
    }

    stop(fade) {
      if (!this.out) return;
      clearInterval(this.timer);
      this.playing = false;
      const ctx = this.s.ctx, out = this.out, fx = this.fx;
      const now = ctx.currentTime;
      fade = fade == null ? 0.05 : fade;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0.0001, now + fade);
      setTimeout(() => {
        out.disconnect();
        fx.forEach((n) => n.disconnect());
      }, (fade + 0.6) * 1000);
      this.out = null;
    }
  }
  FD.Player = Player;
})();
