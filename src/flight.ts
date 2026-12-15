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
  /** Seconds of flight, drives the glide drift. */
  t: number;
}

export interface FlightInput {
  /** -1 turning right, +1 turning left. */
  turn: number;
  /** +1 climb, -1 dive. */
  climb: number;
}

export interface FlightParams {
  speed: number;
}

export const MAX_TURN_RATE = 0.85;
export const MAX_BANK = 0.62;
export const MAX_PITCH = 0.5;
/** The bird never gets nearer than this above the ground or water. */
export const MIN_CLEARANCE = 18;
export const MAX_ALTITUDE = 170;

export type GroundFn = (x: number, z: number) => number;

const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt));

export function forwardOf(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-cp * Math.sin(yaw), Math.sin(pitch), -cp * Math.cos(yaw)];
}

export function initialFlight(ground: GroundFn): FlightState {
  return { x: 0, y: Math.max(ground(0, 0), 0) + 60, z: 0, yaw: 0.4, pitch: 0, roll: 0, yawRate: 0, t: 0 };
}

/**
 * Advances the bird by dt seconds. With no input it levels out and glides on
 * a slow, shallow drift. Terrain ahead raises the nose before the bird gets
 * close, and the final clamp guarantees clearance whatever the input.
 */
export function stepFlight(s: FlightState, input: FlightInput, p: FlightParams, ground: GroundFn, dt: number): FlightState {
  const t = s.t + dt;
  const yawRate = approach(s.yawRate, input.turn * MAX_TURN_RATE, 3.2, dt);
  const roll = approach(s.roll, (yawRate / MAX_TURN_RATE) * MAX_BANK, 3.5, dt);

  const glide = Math.sin(t * 0.45) * 0.035;
  let pitchTarget = input.climb * MAX_PITCH + (input.climb === 0 ? glide : 0);

  const aheadDist = 150;
  const fx = -Math.sin(s.yaw);
  const fz = -Math.cos(s.yaw);
  const surface = Math.max(
    ground(s.x, s.z),
    ground(s.x + fx * aheadDist * 0.5, s.z + fz * aheadDist * 0.5),
    ground(s.x + fx * aheadDist, s.z + fz * aheadDist),
    0,
  );
  const wanted = surface + MIN_CLEARANCE + 14;
  if (s.y < wanted) pitchTarget = Math.max(pitchTarget, Math.min(MAX_PITCH, (wanted - s.y) / 40));
  if (s.y > MAX_ALTITUDE - 14) pitchTarget = Math.min(pitchTarget, -Math.min(MAX_PITCH, (s.y - (MAX_ALTITUDE - 14)) / 30));

  const pitch = approach(s.pitch, pitchTarget, 2.6, dt);
  const yaw = s.yaw + yawRate * dt;
  // Climbing trades speed for height; diving gains it back.
  const speed = p.speed * (1 - 0.15 * (pitch / MAX_PITCH));
  const [dx, dy, dz] = forwardOf(yaw, pitch);
  const x = s.x + dx * speed * dt;
  const z = s.z + dz * speed * dt;
  let y = s.y + dy * speed * dt;

  const floor = Math.max(ground(x, z), 0) + MIN_CLEARANCE;
  // The ground clearance wins over the ceiling, so even the tallest peak is cleared.
  y = Math.max(floor, Math.min(MAX_ALTITUDE, y));
  return { x, y, z, yaw, pitch, roll, yawRate, t };
}
