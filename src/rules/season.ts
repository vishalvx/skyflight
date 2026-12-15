import type { Rgb } from './time';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonSetting = 'auto' | Season;
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_SETTINGS: readonly SeasonSetting[] = ['auto', ...SEASONS];

/** Month index as Date#getMonth returns it (0 = January); northern hemisphere. */
export function seasonForMonth(month: number): Season {
  if (month === 11 || month <= 1) return 'winter';
  if (month <= 4) return 'spring';
  if (month <= 7) return 'summer';
  return 'autumn';
}

/** The season the world should show; Live follows the month of the computer's date. */
export function resolveSeason(setting: SeasonSetting, now: Date): Season {
  return setting === 'auto' ? seasonForMonth(now.getMonth()) : setting;
}

export interface SeasonEffects {
  /** Each value is a 0-1 amount of that drifting effect. */
  petals: number;
  fireflies: number;
  leaves: number;
  snow: number;
}

/**
 * Which drifting effects a season shows. Fireflies belong to summer evenings
 * only, so they fade in with `night` (0 day, 1 deep night).
 */
export function seasonEffects(season: Season, night: number): SeasonEffects {
  const n = Math.min(1, Math.max(0, night));
  return {
    petals: season === 'spring' ? 1 : 0,
    fireflies: season === 'summer' ? n : 0,
    leaves: season === 'autumn' ? 1 : 0,
    snow: season === 'winter' ? 1 : 0,
  };
}

export interface SeasonPalette {
  low: Rgb;
  mid: Rgb;
  high: Rgb;
  /** Canopy colour of broad-leaved trees; pines stay dark green. */
  leaf: Rgb;
  water: Rgb;
  shore: Rgb;
  /** Whether every tree is drawn as a snow-dusted pine. */
  pines: boolean;
}

const hex = (h: string): Rgb => [
  parseInt(h.slice(0, 2), 16) / 255,
  parseInt(h.slice(2, 4), 16) / 255,
  parseInt(h.slice(4, 6), 16) / 255,
];

export const PALETTES: Record<Season, SeasonPalette> = {
  spring: { low: hex('86bd72'), mid: hex('5f9a55'), high: hex('8e9088'), leaf: hex('78b36a'), water: hex('4f86b5'), shore: hex('c9c08e'), pines: false },
  summer: { low: hex('72ad50'), mid: hex('4b8a3e'), high: hex('8a8576'), leaf: hex('3d7d3a'), water: hex('3f7fb0'), shore: hex('d4c58f'), pines: false },
  autumn: { low: hex('cba657'), mid: hex('b8793a'), high: hex('8d7f70'), leaf: hex('c4612b'), water: hex('4a7aa0'), shore: hex('b59a63'), pines: false },
  winter: { low: hex('e9eef4'), mid: hex('dde5ee'), high: hex('f7f9fc'), leaf: hex('45665c'), water: hex('9fbdd3'), shore: hex('d3dce6'), pines: true },
};
