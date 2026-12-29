/**
 * Som sintetizado na hora com WebAudio: torcida, bola, apito, rede e interface.
 * Nenhum arquivo de áudio é baixado, então não há material de terceiros.
 */
import { clamp01 } from '../core/math';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private crowd: { gain: GainNode; tone: BiquadFilterNode; stop(): void } | null = null;
  private excite = 0;
  private base = 0;
  private volume = 0.7;
  private muted = false;

  /** Navegadores só liberam áudio depois de um toque do usuário. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      this.master = this.ctx.createGain();
      this.master.connect(comp).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.apply();
      if (this.base > 0) this.startCrowd(this.base);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  configure(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    this.apply();
  }

  private apply() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume ** 1.5, this.ctx.currentTime, 0.04);
  }

  /** Pausa tudo quando a aba perde o foco. */
  suspend(on: boolean) {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /* ------------------------------ Peças básicas ------------------------------ */

  private env(peak: number, attack: number, decay: number, at = 0): GainNode {
    const c = this.ctx!;
    const g = c.createGain();
    const t = c.currentTime + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.master);
    return g;
  }

  private tone(type: OscillatorType, from: number, to: number, peak: number, attack: number, decay: number, at = 0) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator();
    const t = c.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.8);
    o.connect(this.env(peak, attack, decay, at));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  private hiss(type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number, at = 0, sweep = freq) {
    const c = this.ctx;
    if (!c) return;
    const s = c.createBufferSource();
    const t = c.currentTime + at;
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep !== freq) f.frequency.linearRampToValueAtTime(sweep, t + attack + decay);
    f.Q.value = q;
    s.connect(f).connect(this.env(peak, attack, decay, at));
    s.start(t, Math.random());
    s.stop(t + attack + decay + 0.05);
  }

  /* ------------------------------ Campo ------------------------------ */

  kick(power: number) {
    this.tone('sine', 190 + power * 40, 52, 0.35 + power * 0.5, 0.002, 0.11);
    this.hiss('lowpass', 1500 + power * 1400, 0.7, 0.16 + power * 0.3, 0.001, 0.045);
  }

  bounce(speed: number) {
    const k = clamp01(speed / 9);
    if (k > 0.12) this.tone('sine', 150, 60, 0.22 * k, 0.002, 0.07);
  }

  post() {
    for (const [f, p, d] of [[523, 0.34, 0.7], [1244, 0.2, 0.5], [2093, 0.1, 0.35], [3110, 0.05, 0.2]]) this.tone('triangle', f, f * 0.995, p, 0.001, d);
    this.hiss('highpass', 2400, 0.7, 0.2, 0.001, 0.05);
  }

  net() {
    this.hiss('bandpass', 3600, 0.8, 0.3, 0.01, 0.28, 0, 1500);
    this.hiss('highpass', 5200, 0.7, 0.1, 0.02, 0.2, 0.05);
  }

  tackle() {
    this.hiss('lowpass', 900, 0.7, 0.32, 0.003, 0.16);
    this.tone('sine', 120, 55, 0.3, 0.002, 0.1);
  }

  save() {
    this.tone('sine', 170, 80, 0.4, 0.002, 0.12);
    this.hiss('bandpass', 1300, 1, 0.25, 0.002, 0.08);
  }

  whistle(long: boolean, times = 1) {
    const c = this.ctx;
    if (!c) return;
    for (let i = 0; i < times; i++) {
      const at = c.currentTime + i * 0.34;
      const dur = long && i === times - 1 ? 0.75 : 0.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.13, at + 0.015);
      g.gain.setValueAtTime(0.13, at + dur);
      g.gain.linearRampToValueAtTime(0, at + dur + 0.05);
      const trem = c.createOscillator();
      const depth = c.createGain();
      trem.frequency.value = 38;
      depth.gain.value = 70;
      trem.connect(depth);
      for (const f of [2280, 2410]) {
        const o = c.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        depth.connect(o.frequency);
        o.connect(g);
        o.start(at);
        o.stop(at + dur + 0.08);
      }
      trem.start(at);
      trem.stop(at + dur + 0.08);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      g.connect(lp).connect(this.master);
    }
  }

  /* ------------------------------ Torcida ------------------------------ */

  startCrowd(level: number) {
    this.base = level;
    const c = this.ctx;
    if (!c || this.crowd) {
      this.setCrowd();
      return;
    }
    const out = c.createGain();
    out.gain.value = 0;
    out.connect(this.master);
    const tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 900;
    tone.connect(out);
    const sources: AudioBufferSourceNode[] = [];
    const oscs: OscillatorNode[] = [];
    for (const [f, q, g, rate] of [[260, 0.8, 0.9, 0.7], [620, 1.1, 0.7, 1], [1250, 1.4, 0.3, 1.23]]) {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      s.playbackRate.value = rate;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const gain = c.createGain();
      gain.gain.value = g;
      // Ondulação lenta: a massa nunca soa como chiado parado
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 0.13 + rate * 0.17;
      depth.gain.value = g * 0.35;
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
      s.connect(bp).connect(gain).connect(tone);
      s.start(0, Math.random());
      sources.push(s);
      oscs.push(lfo);
    }
    this.crowd = {
      gain: out,
      tone,
      stop: () => {
        out.gain.setTargetAtTime(0, c.currentTime, 0.25);
        [...sources, ...oscs].forEach((n) => n.stop(c.currentTime + 1.4));
      },
    };
    this.setCrowd();
  }

  private setCrowd() {
    if (!this.crowd || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.crowd.gain.gain.setTargetAtTime(this.base * (0.16 + this.excite * 0.5), t, 0.18);
    this.crowd.tone.frequency.setTargetAtTime(750 + this.excite * 2300, t, 0.18);
  }

  /** Chamado a cada quadro: a empolgação esfria sozinha. */
  tickCrowd(dt: number, tension = 0) {
    this.excite = Math.max(tension * 0.35, this.excite - dt * 0.24);
    this.setCrowd();
  }

  cheer(strength: number) {
    this.excite = Math.min(1, Math.max(this.excite, strength));
    this.setCrowd();
    if (strength > 0.9 && this.base > 0) this.goalRoar();
  }

  /** "Uhhh" de quase gol. */
  gasp() {
    if (!this.base) return;
    this.hiss('bandpass', 760, 2.2, 0.34 * this.base, 0.12, 0.9, 0, 360);
  }

  boo() {
    if (!this.base) return;
    this.hiss('bandpass', 240, 2.4, 0.4 * this.base, 0.3, 1.3, 0, 190);
  }

  private goalRoar() {
    this.hiss('bandpass', 520, 0.7, 0.85 * this.base, 0.16, 3.6, 0, 980);
    this.hiss('bandpass', 1500, 0.9, 0.35 * this.base, 0.2, 2.6, 0.05, 2100);
    // Corneta e batucada curta
    for (const [f, at] of [[311, 0.35], [392, 0.35], [466, 0.35]]) this.tone('sawtooth', f, f, 0.045, 0.05, 1.1, at);
    this.samba(0.8, 2);
  }

  /** Batucada: surdo, caixa e agogô em compasso de samba. */
  samba(delay = 0, bars = 1) {
    if (!this.ctx) return;
    const step = 60 / 128 / 4;
    const surdo = [0, 8];
    const caixa = [0, 3, 4, 6, 8, 11, 12, 14];
    const agogo: [number, number][] = [[0, 880], [2, 880], [4, 660], [7, 880], [10, 660], [12, 660], [14, 880]];
    for (let b = 0; b < bars; b++) {
      const base = delay + b * step * 16;
      for (const s of surdo) this.tone('sine', s ? 92 : 74, s ? 60 : 46, 0.42, 0.004, 0.24, base + s * step);
      for (const s of caixa) this.hiss('highpass', 3200, 0.7, s % 4 === 0 ? 0.12 : 0.07, 0.002, 0.05, base + s * step);
      for (const [s, f] of agogo) this.tone('square', f, f, 0.035, 0.002, 0.09, base + s * step);
    }
  }

  stopCrowd() {
    this.base = 0;
    this.excite = 0;
    this.crowd?.stop();
    this.crowd = null;
  }

  /* ------------------------------ Interface ------------------------------ */

  ui(kind: 'toque' | 'volta' | 'confirma' | 'erro' | 'ponto' | 'nivel') {
    switch (kind) {
      case 'toque':
        this.tone('square', 520, 640, 0.05, 0.002, 0.045);
        break;
      case 'volta':
        this.tone('square', 480, 330, 0.05, 0.002, 0.06);
        break;
      case 'confirma':
        this.tone('square', 523, 523, 0.055, 0.002, 0.07);
        this.tone('square', 784, 784, 0.055, 0.002, 0.12, 0.07);
        break;
      case 'erro':
        this.tone('square', 196, 150, 0.07, 0.002, 0.14);
        break;
      case 'ponto':
        this.tone('triangle', 880, 1175, 0.09, 0.002, 0.08);
        break;
      case 'nivel':
        [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.06, 0.003, 0.16, i * 0.09));
        break;
    }
  }
}

export const sound = new SoundEngine();
