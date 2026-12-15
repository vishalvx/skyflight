export interface FlightState {
  x: number;
  y: number;
  z: number;
  /** Heading in radians; positive turns left (counter-clockwise from above). */
  yaw: number;
  /** Positive pitches the nose up. */
  pitch: number;
  /** Positive banks to the left. */
  roll: number;
  yawRate: number;
  /** Forward speed in metres per second. */
  speed: number;
  /** Seconds of flight, drives the glide drift. */
  t: number;
}

export interface FlightInput {
  /** -1 turning right, +1 turning left. */
  turn: number;
  /** +1 climb, -1 dive. */
  climb: number;
}

/** Speed range in metres per second; the level glide with no keys settles at GLIDE_SPEED. */
export const MIN_SPEED = 9;
export const GLIDE_SPEED = 14;
export const MAX_SPEED = 24;
/** Bank limit, 35 degrees. */
export const MAX_BANK = (35 * Math.PI) / 180;
export const MAX_PITCH = 0.5;
/** Metres per second squared; turns follow from bank and speed as a coordinated turn does. */
const GRAVITY = 9.81;
/** The bird never gets nearer than this above the ground or water, and eases upward as it nears it. */
export const MIN_CLEARANCE = 6;
export const MAX_ALTITUDE = 170;
/** How far above the clearance floor the soft pull-up starts easing the nose up, in metres. */
const PULL_UP_MARGIN = 10;

export type GroundFn = (x: number, z: number) => number;

const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt));

export function forwardOf(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-cp * Math.sin(yaw), Math.sin(pitch), -cp * Math.cos(yaw)];
}

export function initialFlight(ground: GroundFn): FlightState {
  return { x: 0, y: Math.max(ground(0, 0), 0) + 45, z: 0, yaw: 0.4, pitch: 0, roll: 0, yawRate: 0, speed: GLIDE_SPEED, t: 0 };
}

/**
 * The speed a given pitch settles at: a climb trades speed for height down to
 * MIN_SPEED, a dive trades height for speed up to MAX_SPEED, level flight is the glide.
 */
export function speedForPitch(pitch: number): number {
  const k = Math.max(-1, Math.min(1, pitch / MAX_PITCH));
  return k >= 0 ? GLIDE_SPEED + (MIN_SPEED - GLIDE_SPEED) * k : GLIDE_SPEED + (MAX_SPEED - GLIDE_SPEED) * -k;
}

/**
 * Advances the bird by dt seconds. With no input it levels out and glides on a
 * slow, shallow drift. Terrain ahead raises the nose before the bird gets close,
 * and the final clamp guarantees clearance whatever the input. Trees are not
 * part of the ground: the bird flies over them and is never stopped by one.
 */
export function stepFlight(s: FlightState, input: FlightInput, ground: GroundFn, dt: number): FlightState {
  const t = s.t + dt;
  const rollTarget = input.turn * MAX_BANK;
  const roll = approach(s.roll, rollTarget, 3.5, dt);
  // A banked wing turns the flight path: tan(bank) * g / speed is the coordinated turn rate.
  const yawRate = (GRAVITY * Math.tan(roll)) / Math.max(s.speed, MIN_SPEED);

  const glide = Math.sin(t * 0.45) * 0.035;
  let pitchTarget = input.climb * MAX_PITCH + (input.climb === 0 ? glide : 0);

  const aheadDist = 12 * s.speed;
  const fx = -Math.sin(s.yaw);
  const fz = -Math.cos(s.yaw);
  const surface = Math.max(
    ground(s.x, s.z),
    ground(s.x + fx * aheadDist * 0.25, s.z + fz * aheadDist * 0.25),
    ground(s.x + fx * aheadDist * 0.5, s.z + fz * aheadDist * 0.5),
    ground(s.x + fx * aheadDist, s.z + fz * aheadDist),
    0,
  );
  const wanted = surface + MIN_CLEARANCE + PULL_UP_MARGIN;
  if (s.y < wanted) pitchTarget = Math.max(pitchTarget, Math.min(MAX_PITCH, (wanted - s.y) / 25));
  if (s.y > MAX_ALTITUDE - 14) pitchTarget = Math.min(pitchTarget, -Math.min(MAX_PITCH, (s.y - (MAX_ALTITUDE - 14)) / 30));

  const pitch = approach(s.pitch, pitchTarget, 2.6, dt);
  const yaw = s.yaw + yawRate * dt;
  const speed = approach(s.speed, speedForPitch(pitch), 0.7, dt);
  const [dx, dy, dz] = forwardOf(yaw, pitch);
  const x = s.x + dx * speed * dt;
  const z = s.z + dz * speed * dt;
  let y = s.y + dy * speed * dt;

  const floor = Math.max(ground(x, z), 0) + MIN_CLEARANCE;
  // The ground clearance wins over the ceiling, so even the tallest peak is cleared.
  y = Math.max(floor, Math.min(MAX_ALTITUDE, y));
  return { x, y, z, yaw, pitch, roll, yawRate, speed, t };
}
