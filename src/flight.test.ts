import { describe, expect, it } from 'vitest';
import { initialFlight, MAX_ALTITUDE, MIN_CLEARANCE, stepFlight, type FlightInput } from './flight';
import { surfaceHeight } from './world/terrain';

// The plan: left/right turn and bank; up/down climb and dive; with no keys the
// bird flies level and glides; it never hits the ground.
const DT = 1 / 30;
const speed = { speed: 40 };

function fly(seconds: number, input: FlightInput, from = initialFlight(surfaceHeight), params = speed) {
  let s = from;
  let lowestAboveGround = Infinity;
  for (let i = 0; i < seconds / DT; i++) {
    s = stepFlight(s, input, params, surfaceHeight, DT);
    lowestAboveGround = Math.min(lowestAboveGround, s.y - surfaceHeight(s.x, s.z));
  }
  return { s, lowestAboveGround };
}

describe('flight', () => {
  it('turns left with a left bank, and right with a right bank', () => {
    const left = fly(2, { turn: 1, climb: 0 }).s;
    const right = fly(2, { turn: -1, climb: 0 }).s;
    expect(left.yaw).toBeGreaterThan(0.4 + 0.5);
    expect(left.roll).toBeGreaterThan(0.3);
    expect(right.yaw).toBeLessThan(0.4 - 0.5);
    expect(right.roll).toBeLessThan(-0.3);
  });

  it('climbs on up and dives on down', () => {
    const start = initialFlight(surfaceHeight);
    expect(fly(1.5, { turn: 0, climb: 1 }, start).s.y).toBeGreaterThan(start.y + 10);
    expect(fly(1.5, { turn: 0, climb: -1 }, start).s.y).toBeLessThan(start.y - 10);
  });

  it('with no keys the bird levels out and glides without climbing or diving far', () => {
    const climbing = fly(1.5, { turn: 0, climb: 1 }).s;
    const level = fly(6, { turn: 0, climb: 0 }, climbing);
    expect(Math.abs(level.s.pitch)).toBeLessThan(0.06);
    expect(Math.abs(level.s.roll)).toBeLessThan(0.01);
  });

  it('never gets nearer than the clearance to the ground, however long it dives', () => {
    expect(fly(180, { turn: 0, climb: -1 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
    expect(fly(180, { turn: 0.4, climb: -1 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
  });

  it('keeps its clearance even when the ground rises faster than the look-ahead can react', () => {
    const fast = { speed: 400 };
    expect(fly(120, { turn: 0, climb: -1 }, initialFlight(surfaceHeight), fast).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
  });

  it('never gets nearer to the ground while gliding over hills with no keys', () => {
    expect(fly(300, { turn: 0, climb: 0 }).lowestAboveGround).toBeGreaterThanOrEqual(MIN_CLEARANCE - 1e-6);
  });

  it('stays under the ceiling when climbing over open ground', () => {
    const { s } = fly(60, { turn: 0, climb: 1 }, { ...initialFlight(surfaceHeight), x: 0, z: 0 });
    expect(s.y).toBeLessThanOrEqual(Math.max(MAX_ALTITUDE, surfaceHeight(s.x, s.z) + MIN_CLEARANCE) + 1e-6);
  });
});
