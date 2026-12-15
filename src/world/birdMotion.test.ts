import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../animals';
import { MAX_PITCH } from '../flight';
import { wingMotion } from './glbBird';

// The brief: "flap speed following climb, glide pose in dives".
describe('wing motion of the bird models', () => {
  for (const def of ANIMALS) {
    describe(def.label, () => {
      it('holds the glide pose, with no flapping, through a dive at any moment', () => {
        for (let t = 0; t < 30; t += 0.37) {
          expect(wingMotion(def, t, -MAX_PITCH, 0).flap).toBe(0);
          expect(wingMotion(def, t, -0.5 * MAX_PITCH, 0).flap).toBe(0);
        }
      });

      it('flaps fully and faster while climbing than in level flight', () => {
        const level = wingMotion(def, 3, 0, 0);
        for (let t = 0; t < 30; t += 0.37) {
          const climbing = wingMotion(def, t, MAX_PITCH, 1);
          expect(climbing.flap).toBe(1);
          expect(climbing.rate).toBeGreaterThan(level.rate * 1.8);
        }
      });

      it('flaps faster the steeper the climb', () => {
        expect(wingMotion(def, 1, 0.5 * MAX_PITCH, 0).rate).toBeGreaterThan(wingMotion(def, 1, 0.1 * MAX_PITCH, 0).rate);
      });
    });
  }
});
