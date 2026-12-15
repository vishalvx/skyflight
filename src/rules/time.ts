export type TimeSetting = 'auto' | 'morning' | 'afternoon' | 'evening' | 'night';
export const TIME_SETTINGS: readonly TimeSetting[] = ['auto', 'morning', 'afternoon', 'evening', 'night'];

export type Rgb = readonly [number, number, number];

/** Hour of day (0-24) each fixed setting shows. */
export const FIXED_HOURS: Record<Exclude<TimeSetting, 'auto'>, number> = {
  morning: 7.4,
  afternoon: 14,
  evening: 18.4,
  night: 22.5,
};

export const SUNRISE_HOUR = 6;
export const SUNSET_HOUR = 18;

export function wrapHour(h: number): number {
  return ((h % 24) + 24) % 24;
}

/** Hour of day as a fraction (14:30 -> 14.5) in the viewer's local time. */
export function clockHour(now: Date): number {
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

/** The hour the world should show for a setting; Live follows the clock. */
export function resolveHour(setting: TimeSetting, now: Date): number {
  return setting === 'auto' ? clockHour(now) : FIXED_HOURS[setting];
}

/** Signed hours from `from` to `to` along the shorter way round the 24-hour clock. */
export function hourDelta(from: number, to: number): number {
  return ((((to - from) % 24) + 36) % 24) - 12;
}

/**
 * Moves the shown hour toward the target by up to `maxHoursPerSecond * dt`,
 * taking the shorter way round midnight. Used so switching presets glides
 * through dawn or dusk instead of cutting.
 */
export function easeHour(current: number, target: number, dt: number, maxHoursPerSecond = 5): number {
  const delta = hourDelta(current, target);
  const step = maxHoursPerSecond * dt;
  if (Math.abs(delta) <= step) return wrapHour(target);
  return wrapHour(current + Math.sign(delta) * step);
}

const hex = (h: string): Rgb => [
  parseInt(h.slice(0, 2), 16) / 255,
  parseInt(h.slice(2, 4), 16) / 255,
  parseInt(h.slice(4, 6), 16) / 255,
];

interface SkyKey {
  hour: number;
  top: Rgb;
  horizon: Rgb;
  /** Overall light strength, 0 (moonlit night) to 1 (midday). */
  light: number;
}

const key = (hour: number, top: string, horizon: string, light: number): SkyKey => ({
  hour,
  top: hex(top),
  horizon: hex(horizon),
  light,
});

const SKY_KEYS: readonly SkyKey[] = [
  key(0, '070b22', '1a2550', 0.12),
  key(4.8, '0b1230', '27315c', 0.16),
  key(6.2, '4d5f9c', 'f2ae86', 0.5),
  key(8, '78acdf', 'f4dcc2', 0.85),
  key(12, '3f86d4', 'acd8f5', 1),
  key(16.2, '4a8bd0', 'c9e2f1', 0.95),
  key(17.9, '56609c', 'f3a070', 0.7),
  key(19.3, '2a2e66', 'b2607c', 0.38),
  key(20.6, '10163a', '2c3366', 0.16),
  key(24, '070b22', '1a2550', 0.12),
];

export interface SkyColors {
  top: Rgb;
  horizon: Rgb;
  light: number;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Sky gradient and light strength at an hour, blended smoothly between keyframes. */
export function skyAt(hour: number): SkyColors {
  const h = wrapHour(hour);
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const a = SKY_KEYS[i]!;
    const b = SKY_KEYS[i + 1]!;
    if (h >= a.hour && h <= b.hour) {
      const raw = (h - a.hour) / (b.hour - a.hour);
      const t = raw * raw * (3 - 2 * raw);
      return {
        top: mix(a.top, b.top, t),
        horizon: mix(a.horizon, b.horizon, t),
        light: a.light + (b.light - a.light) * t,
      };
    }
  }
  const first = SKY_KEYS[0]!;
  return { top: first.top, horizon: first.horizon, light: first.light };
}

export interface CelestialPosition {
  /** Unit vector toward the body: x east to west, y up, z fixed slightly south of the flight line. */
  dir: readonly [number, number, number];
  /** 1 when fully above the horizon, 0 when below it, eased near the horizon. */
  visibility: number;
}

function arc(phase: number): CelestialPosition {
  // phase 0 = rising, 0.5 = highest, 1 = setting; slightly past either end it dips below the horizon
  const angle = phase * Math.PI;
  const y = Math.sin(angle);
  const x = Math.cos(angle);
  const z = -0.35;
  const len = Math.hypot(x, y, z);
  const visibility = Math.min(1, Math.max(0, (y + 0.05) / 0.2));
  return { dir: [x / len, y / len, z / len], visibility };
}

/** Sun rises at 06:00, is highest at noon and sets at 18:00; below the horizon outside that. */
export function sunPosition(hour: number): CelestialPosition {
  const h = wrapHour(hour);
  const phase = (h - SUNRISE_HOUR) / (SUNSET_HOUR - SUNRISE_HOUR);
  if (phase < -0.1 || phase > 1.1) return { dir: [0, -1, 0], visibility: 0 };
  return arc(phase);
}

/** The moon mirrors the sun: it rises at 18:00, is highest at midnight and sets at 06:00. */
export function moonPosition(hour: number): CelestialPosition {
  return sunPosition(hour + 12);
}

/** 0 in full daylight, 1 in the middle of the night; drives stars, fireflies and moonlight. */
export function nightness(hour: number): number {
  const { light } = skyAt(hour);
  return Math.min(1, Math.max(0, (0.5 - light) / 0.34));
}

/** A plain name for the time shown, for the on-screen label. */
export function periodName(hour: number): string {
  const h = wrapHour(hour);
  if (h < 5 || h >= 20.5) return 'Night';
  if (h < 7) return 'Sunrise';
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  if (h < 18.5) return 'Evening';
  return 'Sunset';
}
