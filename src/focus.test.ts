import { describe, expect, it } from 'vitest';
import { createFocus, minutesLeft, pause, remainingMs, setMinutes, start, tabTitle, tick } from './focus';

// The plan: 15/25/50 minutes with Start/Pause, minutes left in the tab title,
// and a chime at the end (the caller chimes on the change to 'done').
const T0 = 1_000_000;
const MIN = 60_000;

describe('focus timer', () => {
  it('shows only the app name until a session starts', () => {
    expect(tabTitle(createFocus(25), T0)).toBe('Skyflight');
  });

  it('puts the minutes left in the tab title, rounding up', () => {
    const s = start(createFocus(25), T0);
    expect(tabTitle(s, T0)).toBe('25 min left · Skyflight');
    expect(tabTitle(s, T0 + 60_001)).toBe('24 min left · Skyflight');
    expect(tabTitle(s, T0 + 24 * MIN + 30_000)).toBe('1 min left · Skyflight');
  });

  it('pausing freezes the time and resuming continues from it', () => {
    const running = start(createFocus(15), T0);
    const paused = pause(running, T0 + 5 * MIN);
    expect(remainingMs(paused, T0 + 60 * MIN)).toBe(10 * MIN);
    expect(tabTitle(paused, T0 + 60 * MIN)).toBe('Paused, 10 min left · Skyflight');
    const resumed = start(paused, T0 + 60 * MIN);
    expect(minutesLeft(resumed, T0 + 60 * MIN + 2 * MIN)).toBe(8);
  });

  it('finishes exactly when time is up, and Start then begins a full new session', () => {
    const running = start(createFocus(50), T0);
    expect(tick(running, T0 + 50 * MIN - 1).status).toBe('running');
    const done = tick(running, T0 + 50 * MIN);
    expect(done.status).toBe('done');
    expect(tabTitle(done, T0 + 51 * MIN)).toBe('Session complete · Skyflight');
    expect(minutesLeft(start(done, T0 + 52 * MIN), T0 + 52 * MIN)).toBe(50);
  });

  it('choosing a length starts over at that length', () => {
    const paused = pause(start(createFocus(25), T0), T0 + 3 * MIN);
    const next = setMinutes(paused, 15);
    expect(next.status).toBe('idle');
    expect(minutesLeft(next, T0 + 3 * MIN)).toBe(15);
  });
});
