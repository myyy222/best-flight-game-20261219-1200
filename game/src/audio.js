// All sound is synthesised in the browser: engine, wind, chimes and warnings.
// Nothing loads, nothing loops from a file — oscillators and filtered noise.

export class SoundDeck {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows the throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 620;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 58;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 29;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    this.engineOsc.connect(engineFilter);
    sub.connect(subGain).connect(engineFilter);
    engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;

    // Wind: looping noise buffer, brightness follows airspeed.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 480;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    noise.start();
  }

  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
    this.engineOsc.frequency.setTargetAtTime(52 + rpm * 96, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(26 + rpm * 48, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.035 + plane.throttle * 0.075 : 0, t, 0.12);
    const wind = flying ? Math.min(0.16, (plane.speed / 115) ** 2 * 0.2) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(340 + plane.speed * 9, t, 0.2);
  }

  tone(freq, seconds, type = "sine", gain = 0.12, delay = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(env).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  chime(centred) {
    this.tone(880, 0.35, "sine", 0.14);
    this.tone(1318, 0.45, "sine", 0.11, 0.09);
    if (centred) this.tone(1760, 0.6, "triangle", 0.13, 0.18);
  }

  dropWhistle() {
    this.tone(1400, 0.9, "sine", 0.05, 0, 420);
  }

  thump(hard) {
    this.tone(hard ? 62 : 84, hard ? 0.5 : 0.3, "sine", hard ? 0.3 : 0.18, 0, 38);
  }

  warning() {
    this.tone(1175, 0.16, "square", 0.045);
    this.tone(1175, 0.16, "square", 0.045, 0.22);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => this.tone(freq, 0.55, "triangle", 0.13, i * 0.13));
  }

  // A burst of tower radio: squelch click, two muffled syllables, click.
  radioSquawk() {
    this.tone(1900, 0.05, "square", 0.03);
    this.tone(620, 0.11, "sine", 0.05, 0.07, 480);
    this.tone(540, 0.13, "sine", 0.045, 0.2, 700);
    this.tone(1900, 0.05, "square", 0.03, 0.38);
  }

  stallHorn() {
    this.tone(392, 0.34, "sawtooth", 0.06);
    this.tone(392, 0.34, "sawtooth", 0.06, 0.42);
  }

  gearClunk(down) {
    this.tone(down ? 118 : 96, 0.22, "sine", 0.2, 0, 52);
    this.tone(880, 0.12, "triangle", 0.06, 0.16);
    if (down) this.tone(1175, 0.16, "triangle", 0.06, 0.3);
  }

  harbourBell() {
    this.tone(1568, 0.7, "sine", 0.05);
    this.tone(2093, 0.5, "sine", 0.03, 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }
}
