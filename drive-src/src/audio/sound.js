// Sound, all synthesised with WebAudio (no audio files): engine, tyre squeal, crash, GPS chime.
// The GPS voice ("Here, left") uses the browser's built-in speech (free, offline on phones).

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.voice = true;
  }

  /** Call from a user gesture (browsers only allow sound after a tap / key press). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = new AC();
      this.ctx = c;
      this.master = c.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      this.master.connect(c.destination);
      const len = c.sampleRate;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
      // Engine: two detuned oscillators through a low-pass filter.
      this.e1 = c.createOscillator();
      this.e2 = c.createOscillator();
      this.e1.type = 'sawtooth';
      this.e2.type = 'square';
      this.eFilter = c.createBiquadFilter();
      this.eFilter.type = 'lowpass';
      this.eFilter.frequency.value = 600;
      this.eGain = c.createGain();
      this.eGain.gain.value = 0;
      const g2 = c.createGain();
      g2.gain.value = 0.35;
      this.e1.connect(this.eFilter);
      this.e2.connect(g2).connect(this.eFilter);
      this.eFilter.connect(this.eGain).connect(this.master);
      this.e1.start();
      this.e2.start();
      // Tyre squeal: band-passed looping noise.
      const sq = c.createBufferSource();
      sq.buffer = this.noise;
      sq.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1700;
      bp.Q.value = 6;
      this.sqGain = c.createGain();
      this.sqGain.gain.value = 0;
      sq.connect(bp).connect(this.sqGain).connect(this.master);
      sq.start();
      // City hum / wind: low noise that grows with speed.
      const wind = c.createBufferSource();
      wind.buffer = this.noise;
      wind.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      this.windGain = c.createGain();
      this.windGain.gain.value = 0.02;
      wind.connect(lp).connect(this.windGain).connect(this.master);
      wind.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.55 : 0;
  }

  /** speed in m/s, throttle 0..1, drifting bool, active = in a drive (not paused / menu). */
  engine(speed, throttle, drifting, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.abs(speed);
    const gearSpan = 11;
    const gear = Math.min(5, Math.floor(s / gearSpan));
    const frac = (s - gear * gearSpan) / gearSpan;
    const f = 48 + frac * 70 + gear * 9 + throttle * 6;
    this.e1.frequency.setTargetAtTime(f, t, 0.05);
    this.e2.frequency.setTargetAtTime(f * 1.505, t, 0.05);
    this.eFilter.frequency.setTargetAtTime(350 + throttle * 900 + s * 12, t, 0.08);
    this.eGain.gain.setTargetAtTime(active ? 0.06 + throttle * 0.07 : 0, t, 0.1);
    this.sqGain.gain.setTargetAtTime(active && drifting && s > 8 ? 0.07 : 0, t, 0.06);
    this.windGain.gain.setTargetAtTime(active ? 0.015 + s * 0.0012 : 0.01, t, 0.2);
  }

  crash(strength) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = c.createGain();
    const v = Math.min(0.5, 0.08 + strength * 0.02);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5, 0.4);
  }

  chime() {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx;
    [880, 1320].forEach((f, k) => {
      const t = c.currentTime + k * 0.12;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.55);
    });
  }

  say(text) {
    if (!this.voice || !this.enabled || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 1.02;
      u.volume = 0.9;
      speechSynthesis.speak(u);
    } catch {
      /* speech not available: the subtitle still shows */
    }
  }
}
