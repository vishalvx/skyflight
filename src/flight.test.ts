import { describe, expect, it } from 'vitest';
import {
  GLIDE_SPEED,
  initialFlight,
  MAX_ALTITUDE,
  MAX_BANK,
  MAX_SPEED,
  MIN_CLEARANCE,
  MIN_SPEED,
  speedForPitch,
  stepFlight,
  type FlightInput,
  type FlightState,
} from './flight';
import { surfaceHeight } from './world/terrain';

// The plan: speed 9 to 24 m/s with a 14 m/s level glide when no keys are
// pressed; climbing slows and diving speeds up; bank up to 35 degrees; a soft
// pull-up 6 m above the ground; left/right turn and bank; the bird never hits
// the ground.
const DT = 1 / 30;
const flat = () => 0;

function fly(seconds: number, input: FlightInput, from: FlightState = initialFlight(surfaceHeight), ground = surfaceHeight) {
  let s = from;
  let lowestAboveGround = Infinity;
  let slowest = Infinity;
  let fastest = 0;
  let mostBanked = 0;
  for (let i = 0; i < seconds / DT; i++) {
    s = stepFlight(s, input, ground, DT);
    lowestAboveGround = Math.min(lowestAboveGround, s.y - ground(s.x, s.z));
    slowest = Math.min(slowest, s.speed);
    fastest = Math.max(fastest, s.speed);
    mostBanked = Math.max(mostBanked, Math.abs(s.roll));
  }
  return { s, lowestAboveGround, slowest, fastest, mostBanked };
}

const HIGH_FLAT: FlightState = { ...initialFlight(flat), y: 120 };

describe('flight', () => {
  it('turns left with a left bank, and right with a right bank', () => {
    const left = fly(4, { turn: 1, climb: 0 }, HIGH_FLAT, flat).s;
    const right = fly(4, { turn: -1, climb: 0 }, HIGH_FLAT, flat).s;
    expect(left.yaw).toBeGreaterThan(HIGH_FLAT.yaw + 0.8);
    expect(left.roll).toBeGreaterThan(0.4);
    expect(right.yaw).toBeLessThan(HIGH_FLAT.yaw - 0.8);
    expect(right.roll).toBeLessThan(-0.4);
  });

  it('banks no further than 35 degrees however long a turn is held', () => {
    const { mostBanked, s } = fly(30, { turn: 1, climb: 0 }, HIGH_FLAT, flat);
    expect(mostBanked).toBeLessThanOrEqual(MAX_BANK + 1e-9);
    expect(s.roll).toBeCloseTo((35 * Math.PI) / 180, 2);
  });

  it('climbs on up and dives on down', () => {
    expect(fly(1.5, { turn: 0, climb: 1 }, HIGH_FLAT, flat).s.y).toBeGreaterThan(HIGH_FLAT.y + 3);
    expect(fly(1.5, { turn: 0, climb: -1 }, HIGH_FLAT, flat).s.y).toBeLessThan(HIGH_FLAT.y - 3);
  });

  it('settles to a 14 m/s level glide when no keys are pressed, from a climb or a dive', () => {
    for (const climb of [1, -1]) {
      const worked = fly(3, { turn: 0, climb }, HIGH_FLAT, flat).s;
      const level = fly(25, { turn: 0, climb: 0 }, worked, flat).s;
      expect(level.speed).toBeCloseTo(GLIDE_SPEED, 0);
      expect(Math.abs(level.pitch)).toBeLessThan(0.06);
      expect(Math.abs(level.roll)).toBeLessThan(0.01);
    }
  });

  it('slows toward 9 m/s in a long climb and speeds up toward 24 m/s in a long dive', () => {
    const climb = fly(14, { turn: 0, climb: 1 }, { ...HIGH_FLAT, y: 20 }, flat);
    expect(climb.s.speed).toBeLessThan(GLIDE_SPEED - 3);
    expect(climb.slowest).toBeGreaterThanOrEqual(MIN_SPEED - 1e-6);
    const dive = fly(8, { turn: 0, climb: -1 }, { ...HIGH_FLAT, y: 150 }, flat);
    expect(dive.s.speed).toBeGreaterThan(GLIDE_SPEED + 6);
    expect(dive.fastest).toBeLessThanOrEqual(MAX_SPEED + 1e-6);
  });

  it('maps pitch to speed over the whole 9 to 24 m/s range', () => {
    expect(speedForPitch(0)).toBe(GLIDE_SPEED);
    expect(speedForPitch(10)).toBe(MIN_SPEED);
    expect(speedForPitch(-10)).toBe(MAX_SPEED);
  });

  it('turns more tightly when it is slow than when it is fast at the same bank', () => {
    const slow = stepFlight({ ...HIGH_FLAT, roll: MAX_BANK, speed: MIN_SPEED }, { turn: 1, climb: 0 }, flat, DT);
    const fast = stepFlight({ ...HIGH_FLAT, roll: MAX_BANK, speed: MAX_SPEED }, { turn: 1, climb: 0 }, flat, DT);
    expect(slow.yawRate).toBeGreaterThan(fast.yawRate * 2);
  });

  it('never gets nearer than 6 m to the ground, however long it dives', () => {
    expect(MIN_CLEARANCE).toBe(6);
    expect(fly(240, { turn: 0, climb: -1 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
    expect(fly(240, { turn: 0.4, climb: -1 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
  });

  it('eases its nose up as a hillside nears, before the final clamp has to lift it', () => {
    const wall = (x: number, z: number) => (z < -150 ? 80 : 0) + 0 * x;
    const start: FlightState = { ...HIGH_FLAT, y: 30, z: 0, yaw: 0, speed: GLIDE_SPEED };
    const s = fly(4, { turn: 0, climb: 0 }, start, wall).s;
    expect(s.pitch).toBeGreaterThan(0.1);
  });

  it('never gets nearer to the ground while gliding over hills with no keys', () => {
    expect(fly(300, { turn: 0, climb: 0 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
  });

  it('stays under the ceiling when climbing over open ground', () => {
    const { s } = fly(120, { turn: 0, climb: 1 }, { ...initialFlight(surfaceHeight), x: 0, z: 0 });
    expect(s.y).toBeLessThanOrEqual(Math.max(MAX_ALTITUDE, surfaceHeight(s.x, s.z) + MIN_CLEARANCE) + 1e-6);
  });
});
