import { describe, expect, it } from 'vitest';
import { PALETTES, resolveSeason, seasonEffects, seasonForMonth, SEASONS } from './season';

// The plan: Live follows the month (northern hemisphere first); Spring petals,
// Summer fireflies at night, Autumn leaves, Winter snow and pines.
describe('season', () => {
  it('maps each month to its northern-hemisphere season', () => {
    const expected = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
    expected.forEach((season, month) => expect(seasonForMonth(month), `month ${month}`).toBe(season));
  });

  it('Live follows the date; a chosen season ignores it', () => {
    const january = new Date(2026, 0, 15);
    expect(resolveSeason('auto', january)).toBe('winter');
    expect(resolveSeason('auto', new Date(2026, 6, 4))).toBe('summer');
    expect(resolveSeason('spring', january)).toBe('spring');
  });

  it('shows petals in spring, leaves in autumn and snow in winter, one at a time', () => {
    expect(seasonEffects('spring', 0)).toEqual({ petals: 1, fireflies: 0, leaves: 0, snow: 0 });
    expect(seasonEffects('autumn', 0)).toEqual({ petals: 0, fireflies: 0, leaves: 1, snow: 0 });
    expect(seasonEffects('winter', 1)).toEqual({ petals: 0, fireflies: 0, leaves: 0, snow: 1 });
  });

  it('shows summer fireflies only as night falls', () => {
    expect(seasonEffects('summer', 0).fireflies).toBe(0);
    expect(seasonEffects('summer', 0.5).fireflies).toBe(0.5);
    expect(seasonEffects('summer', 1).fireflies).toBe(1);
    expect(seasonEffects('summer', 1).snow).toBe(0);
    for (const s of SEASONS.filter((x) => x !== 'summer')) expect(seasonEffects(s, 1).fireflies).toBe(0);
  });

  it('draws pines only in winter', () => {
    expect(SEASONS.filter((s) => PALETTES[s].pines)).toEqual(['winter']);
  });
});
