import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings, STORAGE_KEY } from './settings';

function memoryStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: (k: string) => (k === STORAGE_KEY ? value : null),
    setItem: (k: string, v: string) => {
      if (k === STORAGE_KEY) value = v;
    },
    peek: () => value,
  };
}

describe('settings', () => {
  it('first-visit defaults are the prototype settings the captain submitted', () => {
    expect(loadSettings(memoryStorage())).toEqual({
      view: 'tpp',
      bird: 'hawk',
      time: 'auto',
      season: 'auto',
      music: 'off',
      volume_percent: 60,
      focus_minutes: 25,
      steer: 'arrows+wasd',
    });
    expect(DEFAULT_SETTINGS.music).toBe('off');
  });

  it('persists a change and restores it on the next visit', () => {
    const store = memoryStorage();
    saveSettings({ ...DEFAULT_SETTINGS, view: 'fpp', bird: 'eagle', time: 'night', season: 'winter', music: 'lofi', volume_percent: 30, focus_minutes: 50 }, store);
    const back = loadSettings(store);
    expect(back).toMatchObject({ view: 'fpp', bird: 'eagle', time: 'night', season: 'winter', music: 'lofi', volume_percent: 30, focus_minutes: 50 });
  });

  it('keeps valid fields and defaults the rest when stored data is damaged or from an older version', () => {
    expect(loadSettings(memoryStorage('{not json'))).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ view: 'sideways', bird: 'dodo', time: 'evening', volume_percent: 900, focus_minutes: 7 })).toEqual({
      ...DEFAULT_SETTINGS,
      time: 'evening',
      volume_percent: 100,
    });
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('a bird saved by the earlier prototype, which no longer exists, falls back to the hawk', () => {
    expect(sanitizeSettings({ bird: 'swallow' }).bird).toBe('hawk');
    expect(sanitizeSettings({ bird: 'crane' }).bird).toBe('hawk');
  });
});
