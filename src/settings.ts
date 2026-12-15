import { ANIMALS } from './animals';
import { SEASON_SETTINGS, type SeasonSetting } from './rules/season';
import { TIME_SETTINGS, type TimeSetting } from './rules/time';

export type ViewMode = 'tpp' | 'fpp';
export type MusicMode = 'off' | 'calm' | 'lofi';
export const VIEW_MODES: readonly ViewMode[] = ['tpp', 'fpp'];
export const MUSIC_MODES: readonly MusicMode[] = ['off', 'calm', 'lofi'];
export const FOCUS_MINUTES: readonly number[] = [15, 25, 50];

export interface Settings {
  view: ViewMode;
  bird: string;
  time: TimeSetting;
  season: SeasonSetting;
  music: MusicMode;
  volume_percent: number;
  focus_minutes: number;
  steer: 'arrows+wasd';
}

/** First-visit values, as the prototype settings chosen on the plan. */
export const DEFAULT_SETTINGS: Readonly<Settings> = {
  view: 'tpp',
  bird: 'swallow',
  time: 'auto',
  season: 'auto',
  music: 'off',
  volume_percent: 60,
  focus_minutes: 25,
  steer: 'arrows+wasd',
};

export const STORAGE_KEY = 'skyflight.settings.v1';

function pick<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Keeps every known, valid field of stored data and defaults the rest. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const volume = typeof r.volume_percent === 'number' && Number.isFinite(r.volume_percent)
    ? Math.min(100, Math.max(0, Math.round(r.volume_percent)))
    : DEFAULT_SETTINGS.volume_percent;
  return {
    view: pick(r.view, VIEW_MODES, DEFAULT_SETTINGS.view),
    bird: pick(r.bird, ANIMALS.map((a) => a.id), DEFAULT_SETTINGS.bird),
    time: pick(r.time, TIME_SETTINGS, DEFAULT_SETTINGS.time),
    season: pick(r.season, SEASON_SETTINGS, DEFAULT_SETTINGS.season),
    music: pick(r.music, MUSIC_MODES, DEFAULT_SETTINGS.music),
    volume_percent: volume,
    focus_minutes: pick(r.focus_minutes, FOCUS_MINUTES, DEFAULT_SETTINGS.focus_minutes),
    steer: DEFAULT_SETTINGS.steer,
  };
}

export function loadSettings(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): Settings {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return sanitizeSettings(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage: Pick<Storage, 'setItem'> | undefined = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be full or blocked (private windows); the page still works without it.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
