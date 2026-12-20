import { describe, expect, it } from 'vitest';
import { ANIMALS, animalById } from '../animals';
import { MAX_PITCH } from '../flight';
import { WingClock } from './wingBeat';

const frame = 1 / 30;

// SKYF-16: calibrate to the original clips, ease into climbs and quiet dives, and use one downstroke for sound.
describe('shared wing clock', () => {
  it('advances a level hawk by three-quarters of a 31-frame clip per second', () => {
    const clock = new WingClock();
    const hawk = animalById('hawk');
    let beat = clock.step(hawk, frame, 0, 0);
    for (let i = 1; i < 30; i++) beat = clock.step(hawk, frame, 0, 0);
    expect(beat.phase).toBeCloseTo(18 / 31);
  });

  it.each(ANIMALS)('eases the $label into a stronger, faster climb and then a still dive', (bird) => {
    const clock = new WingClock();
    const early = clock.step(bird, frame, MAX_PITCH, 1);
    expect(early.flap).toBeGreaterThan(0);
    expect(early.flap).toBeLessThan(1);
    expect(early.phase).toBeGreaterThan(new WingClock().step(bird, frame, 0, 0).phase * 2);
    const climb = Array.from({ length: 30 }, () => clock.step(bird, frame, MAX_PITCH, 1));
    expect(climb.at(-1)?.flap).toBe(1);
    const intoDive = clock.step(bird, frame, -MAX_PITCH, 0);
    expect(intoDive.flap).toBeGreaterThan(0);
    expect(intoDive.flap).toBeLessThan(1);
    for (let i = 0; i < 20; i++) clock.step(bird, frame, -MAX_PITCH, 0);
    const dive = Array.from({ length: 30 }, () => clock.step(bird, frame, -MAX_PITCH, 0));
    expect(dive.every((beat) => beat.flap === 0 && beat.downstroke === 0 && beat.lift === dive[0]?.lift)).toBe(true);
    expect(dive[1]?.phase).not.toBe(dive[0]?.phase);
  });

  it('emits a single hawk pulse as the descending wings reach the loaded part of the stroke', () => {
    const clock = new WingClock();
    const hawk = animalById('hawk');
    const firstStroke = Array.from({ length: 19 }, () => clock.step(hawk, frame, MAX_PITCH, 1));
    expect(firstStroke.filter((beat) => beat.downstroke > 0)).toHaveLength(1);
    const i = firstStroke.findIndex((beat) => beat.downstroke > 0);
    expect(firstStroke[i]?.phase).toBeCloseTo(0.8, 1);
    expect(firstStroke[i]!.lift).toBeLessThan(firstStroke[i - 1]!.lift);
  });
});
