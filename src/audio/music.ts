import type { MusicMode } from '../settings';

type Window2 = typeof window & { webkitAudioContext?: typeof AudioContext };

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Four-chord loop (C major 7, A minor 7, F major 7, G sus) as MIDI notes. */
const CHORDS: number[][] = [
  [48, 55, 59, 64],
  [45, 52, 55, 60],
  [41, 48, 52, 57],
  [43, 50, 55, 62],
];
const PENTATONIC = [72, 74, 76, 79, 81, 84];

/**
 * Music composed live with Web Audio, so there are no audio files to ship or license.
 * Sound can only start after a click or key press; until then the chosen mode waits.
 */
export class MusicEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private mode: MusicMode = 'off';
  private volume = 0.6;

  setVolume(percent: number): void {
    this.volume = Math.min(1, Math.max(0, percent / 100));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.1);
  }

  /** Start, switch or stop the music. Call from a click or key handler so the browser allows sound. */
  setMode(mode: MusicMode): void {
    this.mode = mode;
    this.sync();
  }

  /** Remember a mode restored from storage without making sound; `unlock` starts it on the first gesture. */
  preset(mode: MusicMode): void {
    this.mode = mode;
  }

  /** Call on any user gesture to start music that was chosen before the page could make sound. */
  unlock(): void {
    if (this.mode !== 'off' && this.timer === null) this.sync();
  }

  chime(): void {
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.connect(this.master!);
    const t = ctx.currentTime + 0.05;
    [76, 79, 84].forEach((m, i) => this.tone(out, mtof(m), t + i * 0.38, 2.6, 'sine', 0.1, 0.012));
    window.setTimeout(() => out.disconnect(), 4500);
  }

  private level(): number {
    return Math.pow(this.volume, 2) * 0.6;
  }

  private sync(): void {
    this.stopLoop(true);
    if (this.mode === 'off') return;
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    this.bus = ctx.createGain();
    this.bus.connect(this.master!);
    this.nextTime = ctx.currentTime + 0.1;
    this.step = 0;
    this.schedule();
    // A long look-ahead plus a modest interval keeps notes queued even when a hidden tab slows its timers.
    this.timer = window.setInterval(() => this.schedule(), 250);
  }

  private ensure(): boolean {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as Window2).webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2400;
      this.master = this.ctx.createGain();
      this.master.connect(lowpass);
      lowpass.connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.master!.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.1);
    return true;
  }

  private stopLoop(quick: boolean): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.bus && this.ctx) {
      const old = this.bus;
      old.gain.setTargetAtTime(0, this.ctx.currentTime, quick ? 0.05 : 0.4);
      window.setTimeout(() => old.disconnect(), 2500);
      this.bus = null;
    }
  }

  private tone(dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, vol: number, attack: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private drum(t: number, kind: 'kick' | 'snare' | 'hat'): void {
    const ctx = this.ctx!;
    const bus = this.bus!;
    if (kind === 'kick') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + 0.4);
      return;
    }
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = this.noise;
    filter.type = kind === 'hat' ? 'highpass' : 'bandpass';
    filter.frequency.value = kind === 'hat' ? 7000 : 1800;
    g.gain.setValueAtTime(kind === 'hat' ? 0.05 : 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'hat' ? 0.05 : 0.18));
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(t);
    src.stop(t + 0.25);
  }

  private schedule(): void {
    const ctx = this.ctx;
    const bus = this.bus;
    if (!ctx || !bus) return;
    const lofi = this.mode === 'lofi';
    const eighth = 60 / (lofi ? 72 : 56) / 2;
    const perChord = lofi ? 8 : 16;
    while (this.nextTime < ctx.currentTime + 1.5) {
      // Lofi swings every second eighth note slightly late.
      const t = this.nextTime + (lofi && this.step % 2 ? eighth * 0.18 : 0);
      const pos = this.step % perChord;
      const chord = CHORDS[Math.floor(this.step / perChord) % CHORDS.length]!;
      if (pos === 0) {
        chord.forEach((m, i) => {
          if (lofi) this.tone(bus, mtof(m + 12), t + i * 0.03, eighth * perChord * 0.9, 'triangle', 0.06, 0.02);
          else {
            this.tone(bus, mtof(m), t, eighth * perChord * 1.3, 'sine', 0.07, eighth * perChord * 0.35);
            this.tone(bus, mtof(m + 12) * 1.003, t, eighth * perChord * 1.3, 'triangle', 0.02, eighth * perChord * 0.4);
          }
        });
      }
      if (lofi) {
        if (pos === 0 || pos === 5) this.drum(t, 'kick');
        if (pos === 2 || pos === 6) this.drum(t, 'snare');
        this.drum(t, 'hat');
        if (pos === 3 && Math.random() < 0.6) this.tone(bus, mtof(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)]! - 12), t, 1.2, 'sine', 0.05, 0.01);
      } else if (Math.random() < 0.18) {
        this.tone(bus, mtof(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)]!), t, 3, 'sine', 0.035, 0.01);
      }
      this.nextTime += eighth;
      this.step++;
    }
  }
}
