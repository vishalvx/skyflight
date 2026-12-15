import { describe, expect, it } from 'vitest';
import { easeHour, FIXED_HOURS, hourDelta, moonPosition, nightness, periodName, resolveHour, skyAt, sunPosition } from './time';

// The plan: Live follows the clock with a smooth sunrise and sunset; Morning,
// Afternoon, Evening and Night are fixed.
describe('time of day', () => {
  it('Live follows the local clock', () => {
    expect(resolveHour('auto', new Date(2026, 5, 1, 14, 30, 0))).toBeCloseTo(14.5, 5);
    expect(resolveHour('auto', new Date(2026, 5, 1, 0, 0, 0))).toBe(0);
  });

  it('fixed settings ignore the clock and land in their part of the day', () => {
    const clock = new Date(2026, 5, 1, 3, 0, 0);
    expect(resolveHour('morning', clock)).toBe(FIXED_HOURS.morning);
    expect(FIXED_HOURS.morning).toBeGreaterThanOrEqual(6);
    expect(FIXED_HOURS.morning).toBeLessThan(10);
    expect(FIXED_HOURS.afternoon).toBeGreaterThanOrEqual(12);
    expect(FIXED_HOURS.afternoon).toBeLessThan(17);
    expect(FIXED_HOURS.evening).toBeGreaterThanOrEqual(17);
    expect(FIXED_HOURS.evening).toBeLessThan(20);
    expect(FIXED_HOURS.night).toBeGreaterThanOrEqual(21);
  });

  it('hourDelta takes the short way round midnight', () => {
    expect(hourDelta(23, 1)).toBe(2);
    expect(hourDelta(1, 23)).toBe(-2);
    expect(Math.abs(hourDelta(6, 12))).toBe(6);
  });

  it('easeHour glides through midnight and arrives exactly on the target', () => {
    let h = 22;
    const seen: number[] = [];
    for (let i = 0; i < 20 && h !== 2; i++) {
      h = easeHour(h, 2, 0.2);
      seen.push(h);
    }
    // 5 hours per second * 0.2 s = 1 h per step: 22 -> 23 -> 0 -> 1 -> 2
    const expected = [23, 0, 1, 2];
    expect(seen).toHaveLength(expected.length);
    expected.forEach((v, i) => expect(seen[i]).toBeCloseTo(v, 5));
  });

  it('sky colours join up at midnight with no jump', () => {
    const a = skyAt(0);
    const b = skyAt(24);
    const c = skyAt(23.999);
    expect(b.top).toEqual(a.top);
    for (let i = 0; i < 3; i++) expect(c.horizon[i]).toBeCloseTo(a.horizon[i]!, 2);
    expect(c.light).toBeCloseTo(a.light, 2);
  });

  it('is brightest at noon and darkest at night', () => {
    expect(skyAt(12).light).toBe(1);
    expect(skyAt(2).light).toBeLessThan(0.2);
    expect(skyAt(7).light).toBeGreaterThan(skyAt(5.5).light);
  });

  it('sun rises at 6, peaks at noon and sets at 18; the moon takes over after dark', () => {
    expect(sunPosition(12).dir[1]).toBeGreaterThan(0.9);
    expect(sunPosition(12).visibility).toBe(1);
    expect(sunPosition(6).dir[1]).toBeLessThan(0.05);
    expect(sunPosition(17).dir[1]).toBeGreaterThan(0.2); // still well above the horizon an hour before sunset
    expect(sunPosition(18.5).visibility).toBe(0);
    expect(sunPosition(23).visibility).toBe(0);
    expect(sunPosition(9).dir[0]).toBeGreaterThan(0.3); // east side in the morning
    expect(sunPosition(15).dir[0]).toBeLessThan(-0.3); // west side in the afternoon
    expect(moonPosition(0).visibility).toBe(1);
    expect(moonPosition(12).visibility).toBe(0);
  });

  it('nightness is 0 by day and 1 deep in the night, for stars and fireflies', () => {
    expect(nightness(12)).toBe(0);
    expect(nightness(14)).toBe(0);
    expect(nightness(FIXED_HOURS.night)).toBeGreaterThan(0.9);
    expect(nightness(0)).toBe(1);
    expect(nightness(FIXED_HOURS.morning)).toBeLessThan(0.1);
  });

  it('names the preset hours for the label', () => {
    expect(periodName(FIXED_HOURS.morning)).toBe('Morning');
    expect(periodName(FIXED_HOURS.afternoon)).toBe('Afternoon');
    expect(periodName(FIXED_HOURS.evening)).toBe('Evening');
    expect(periodName(FIXED_HOURS.night)).toBe('Night');
  });
});
