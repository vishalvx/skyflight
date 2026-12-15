type Window2 = typeof window & { webkitAudioContext?: typeof AudioContext };

/** What the air sounds like right now; `update` takes one of these each frame. */
export interface AirState {
  /** Forward speed, metres per second. */
  speed: number;
  /** 0 when the wings glide, 1 when they flap. */
  flap: number;
  /** Wing beats per second. */
  flapHz: number;
  /** Metres above the ground or water. */
  height: number;
  /** 0 in clear air, 1 inside a cloud. */
  cloud: number;
  /** 0 at night, 1 in full daylight. */
  light: number;
  /** Whether it is cold enough that songbirds are quiet. */
  winter: boolean;
  bird: string;
}

/** Loudest wind is this fraction of the master level, so it stays a bed under the music. */
const WIND_LEVEL = 0.5;

/**
 * Wind, wing beats, leaf rustle and distant birdsong, all made live with Web Audio from filtered noise
 * and a few oscillators, so no sound files are shipped. It follows the same volume as the music and, like
 * it, can only start after a click or key press.
 */
export class AirEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rustleGain: GainNode | null = null;
  private volume = 0.6;
  private paused = false;
  private flapPhase = 0;
  private nextChirp = 4;
  private nextCall = 20;
  private gust = 0;

  setVolume(percent: number): void {
    this.volume = Math.min(1, Math.max(0, percent / 100));
    this.applyLevel();
  }

  /** The loop stops drawing in a hidden tab; the wind is silenced with it, since nothing would steer it. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyLevel();
  }

  /** Call from a click or key handler, so the browser allows sound. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as Window2).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.applyLevel();

    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    // Brown-ish noise, a softer hiss than white; the loop seam is faded so it does not click.
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      d[i] = last * 3.2;
    }
    // Crossfade the end into the start so the loop has no seam.
    const fade = 2000;
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i]! * (1 - k) + d[i]! * k;
    }

    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.5;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();

    const rustle = ctx.createBufferSource();
    rustle.buffer = this.noise;
    rustle.loop = true;
    rustle.playbackRate.value = 1.7;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2200;
    this.rustleGain = ctx.createGain();
    this.rustleGain.gain.value = 0;
    rustle.connect(hp);
    hp.connect(this.rustleGain);
    this.rustleGain.connect(this.master);
    rustle.start();
  }

  update(dt: number, s: AirState): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.windGain || !this.windFilter || !this.rustleGain || this.paused) return;
    const now = ctx.currentTime;
    this.gust += dt;
    // Slow, uneven gusts: two sines that never line up.
    const gusty = 0.8 + 0.2 * Math.sin(this.gust * 0.7) * Math.sin(this.gust * 0.23 + 1);
    const fast = Math.min(1, Math.max(0, (s.speed - 8) / 18));
    // Inside a cloud the air is muffled and the roar dies down.
    const muffle = 1 - 0.7 * s.cloud;
    this.windGain.gain.setTargetAtTime((0.05 + 0.95 * fast * fast) * gusty * WIND_LEVEL * (1 - 0.4 * s.cloud), now, 0.15);
    this.windFilter.frequency.setTargetAtTime((180 + 1500 * fast) * muffle * (0.9 + 0.2 * gusty), now, 0.2);
    // Leaves and grass hiss just below the bird, louder the faster it goes.
    const low = Math.max(0, 1 - s.height / 35);
    this.rustleGain.gain.setTargetAtTime(low * low * (0.03 + 0.1 * fast) * muffle, now, 0.25);

    this.flapPhase += dt * s.flapHz * s.flap;
    while (this.flapPhase >= 1) {
      this.flapPhase -= 1;
      this.wingBeat(0.22 * s.flap * (0.6 + 0.4 * fast));
    }

    this.nextChirp -= dt;
    if (this.nextChirp <= 0) {
      this.nextChirp = 3 + Math.random() * 8;
      if (s.light > 0.45 && !s.winter && s.cloud < 0.2) this.song(Math.max(0.15, 1 - s.height / 120));
    }
    this.nextCall -= dt;
    if (this.nextCall <= 0) {
      this.nextCall = 25 + Math.random() * 40;
      if (s.light > 0.3 && s.cloud < 0.2) this.call(s.bird);
    }
  }

  private applyLevel(): void {
    if (!this.master || !this.ctx) return;
    const level = this.paused ? 0 : Math.pow(this.volume, 2) * 0.6;
    this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.1);
  }

  /** One soft downstroke: a short low whoosh of air. */
  private wingBeat(vol: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, t);
    lp.frequency.linearRampToValueAtTime(700, t + 0.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master!);
    src.start(t, Math.random() * 2);
    src.stop(t + 0.35);
  }

  /** A few small chirps from songbirds somewhere below, quieter the higher the bird is. */
  private song(loud: number): void {
    const ctx = this.ctx!;
    const base = 2600 + Math.random() * 1600;
    const notes = 2 + Math.floor(Math.random() * 4);
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < notes; i++) {
      const f0 = base * (1 + 0.15 * Math.random());
      this.chirp(t, f0, f0 * (Math.random() < 0.5 ? 1.35 : 0.7), 0.07 + Math.random() * 0.05, 0.035 * loud);
      t += 0.11 + Math.random() * 0.08;
    }
  }

  private chirp(t: number, f0: number, f1: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** The flown bird's own far-off call. */
  private call(bird: string): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    if (bird === 'hawk') {
      // A falling scream, "kee-yaar", with a little wobble.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(3300, t);
      o.frequency.exponentialRampToValueAtTime(1900, t + 0.9);
      lfo.frequency.value = 38;
      lfoGain.gain.value = 60;
      lfo.connect(lfoGain);
      lfoGain.connect(o.frequency);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      o.connect(g);
      g.connect(this.master!);
      o.start(t);
      lfo.start(t);
      o.stop(t + 1.05);
      lfo.stop(t + 1.05);
    } else if (bird === 'eagle') {
      // A quick run of high, thin notes.
      for (let i = 0; i < 6; i++) this.chirp(t + i * 0.13, 4600 - i * 90, 4100 - i * 90, 0.1, 0.04);
    } else {
      // A hoarse squawk.
      const o = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(560, t);
      o.frequency.linearRampToValueAtTime(720, t + 0.28);
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 1.2;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.master!);
      o.start(t);
      o.stop(t + 0.45);
    }
  }
}
