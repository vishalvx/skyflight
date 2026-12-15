import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AirEngine, type AirState } from './air';

/** Records what the engine asks of Web Audio: the target of every gain and filter, and each noise burst or tone it starts. */
class FakeParam {
  value = 0;
  setTargetAtTime(v: number): void {
    this.value = v;
  }
  setValueAtTime(v: number): void {
    this.value = v;
  }
  linearRampToValueAtTime(v: number): void {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v;
  }
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  playbackRate = new FakeParam();
  type = '';
  buffer: unknown = null;
  loop = false;
  connect(): void {}
  start(): void {
    started.push(this);
  }
  stop(): void {}
}
let started: FakeNode[] = [];
let created: Array<{ kind: string; node: FakeNode }> = [];
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = {};
  private make(kind: string) {
    const n = new FakeNode();
    created.push({ kind, node: n });
    return n;
  }
  createGain() {
    return this.make('gain');
  }
  createBiquadFilter() {
    return this.make('filter');
  }
  createBufferSource() {
    return this.make('source');
  }
  createOscillator() {
    return this.make('osc');
  }
  createBuffer(_c: number, len: number) {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  }
  resume() {
    return Promise.resolve();
  }
}

const clear: AirState = { speed: 14, flap: 0, flapHz: 2, height: 80, cloud: 0, light: 1, winter: false, bird: 'hawk' };

/** The gain feeding the wind: the first gain created after the master gain. */
function windGain(): FakeNode {
  return created.filter((c) => c.kind === 'gain')[1]!.node;
}
function windFilter(): FakeNode {
  return created.filter((c) => c.kind === 'filter')[0]!.node;
}

describe('sound of the air', () => {
  beforeEach(() => {
    started = [];
    created = [];
    vi.stubGlobal('window', { AudioContext: FakeContext });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function engine(): AirEngine {
    const air = new AirEngine();
    air.unlock();
    return air;
  }

  // The captain: "it should feel like the clouds, air, sound too".
  it('blows louder and brighter the faster the bird flies', () => {
    const air = engine();
    air.update(0.03, { ...clear, speed: 9 });
    const slow = { gain: windGain().gain.value, tone: windFilter().frequency.value };
    air.update(0.03, { ...clear, speed: 24 });
    expect(windGain().gain.value).toBeGreaterThan(slow.gain * 3);
    expect(windFilter().frequency.value).toBeGreaterThan(slow.tone * 2);
  });

  it('muffles and quietens the wind inside a cloud', () => {
    const air = engine();
    air.update(0.03, clear);
    const open = { gain: windGain().gain.value, tone: windFilter().frequency.value };
    air.update(0.03, { ...clear, cloud: 1 });
    expect(windGain().gain.value).toBeLessThan(open.gain);
    expect(windFilter().frequency.value).toBeLessThan(open.tone * 0.5);
  });

  it('makes one soft whoosh per wing beat while flapping, and none while gliding', () => {
    // At night no birds sing, so every new noise burst is a wing beat.
    const night = { ...clear, light: 0 };
    const air = engine();
    const bursts = () => created.filter((c) => c.kind === 'source').length;
    const base = bursts();
    for (let i = 0; i < 150; i++) air.update(1 / 30, { ...night, flap: 0 });
    expect(bursts() - base).toBe(0);
    // 3.2 s of flapping at 2 beats a second.
    for (let i = 0; i < 96; i++) air.update(1 / 30, { ...night, flap: 1 });
    expect(bursts() - base).toBe(6);
  });

  it('adds a leaf hiss only when the bird is near the ground', () => {
    const air = engine();
    const rustle = () => created.filter((c) => c.kind === 'gain')[2]!.node.gain.value;
    air.update(0.03, { ...clear, height: 120 });
    expect(rustle()).toBe(0);
    air.update(0.03, { ...clear, height: 8 });
    expect(rustle()).toBeGreaterThan(0.02);
  });

  it('is silent, and makes no new sounds, while the tab is hidden or the volume is zero', () => {
    const air = engine();
    const master = created.filter((c) => c.kind === 'gain')[0]!.node;
    air.setVolume(0);
    expect(master.gain.value).toBe(0);
    air.setVolume(60);
    expect(master.gain.value).toBeGreaterThan(0);
    air.setPaused(true);
    expect(master.gain.value).toBe(0);
    const n = created.length;
    for (let i = 0; i < 300; i++) air.update(1 / 30, { ...clear, flap: 1 });
    expect(created.length).toBe(n);
  });

  it('keeps songbirds quiet at night and in winter, when only the flown bird calls now and then', () => {
    // With random fixed at one half, a chirp comes every 7 s and the bird calls at 20 s, 65 s and 110 s.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const oscillators = (state: Partial<AirState>) => {
      created = [];
      const air = engine();
      for (let i = 0; i < 30 * 120; i++) air.update(1 / 30, { ...clear, bird: 'parrot', ...state });
      return created.filter((c) => c.kind === 'osc').length;
    };
    expect(oscillators({ light: 0.1 })).toBe(0);
    expect(oscillators({ winter: true })).toBe(3);
    expect(oscillators({})).toBeGreaterThan(3 + 10);
  });

  it('sings in daylight in summer', () => {
    const air = engine();
    for (let i = 0; i < 30 * 120; i++) air.update(1 / 30, clear);
    expect(created.filter((c) => c.kind === 'osc').length).toBeGreaterThan(5);
  });
});
