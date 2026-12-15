import { ANIMALS } from './animals';
import { FOCUS_MINUTES, type Settings } from './settings';

interface Option {
  value: string;
  label: string;
  title?: string;
}

const TIME_OPTIONS: Option[] = [
  { value: 'auto', label: 'Live', title: 'Follows your clock, with a smooth sunrise and sunset' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
  { value: 'night', label: 'Night' },
];
const SEASON_OPTIONS: Option[] = [
  { value: 'auto', label: 'Live', title: 'Follows the month' },
  { value: 'spring', label: 'Spring', title: 'Spring petals' },
  { value: 'summer', label: 'Summer', title: 'Summer fireflies at night' },
  { value: 'autumn', label: 'Autumn', title: 'Autumn leaves' },
  { value: 'winter', label: 'Winter', title: 'Winter snow and pines' },
];
const VIEW_OPTIONS: Option[] = [
  { value: 'tpp', label: 'Third person', title: 'Behind the bird (V)' },
  { value: 'fpp', label: 'First person', title: 'Through its eyes (V)' },
];
const MUSIC_OPTIONS: Option[] = [
  { value: 'off', label: 'Quiet' },
  { value: 'calm', label: 'Calm' },
  { value: 'lofi', label: 'Lofi' },
];

export interface HudHandlers {
  onSetting(key: 'view' | 'bird' | 'time' | 'season' | 'music', value: string): void;
  onVolume(percent: number): void;
  onFocusMinutes(minutes: number): void;
  onFocusToggle(): void;
}

export interface FocusView {
  running: boolean;
  /** Something has been started and not finished, so Start reads Resume. */
  inProgress: boolean;
  minutes: number;
}

/** The row of small pill buttons along the bottom of the page. */
export class Hud {
  private readonly buttons = new Map<string, HTMLButtonElement[]>();
  private readonly volume: HTMLInputElement;
  private readonly toggle: HTMLButtonElement;
  private readonly lengths: HTMLButtonElement[] = [];

  constructor(private readonly root: HTMLElement, settings: Settings, private readonly handlers: HudHandlers) {
    root.append(
      this.choice('view', 'View', VIEW_OPTIONS),
      this.choice('time', 'Time of day', TIME_OPTIONS),
      this.choice('season', 'Season', SEASON_OPTIONS),
    );

    const music = this.choice('music', 'Music', MUSIC_OPTIONS);
    this.volume = document.createElement('input');
    this.volume.type = 'range';
    this.volume.min = '0';
    this.volume.max = '100';
    this.volume.setAttribute('aria-label', 'Music volume');
    this.volume.addEventListener('input', () => handlers.onVolume(Number(this.volume.value)));
    music.append(this.volume);
    root.append(music);

    root.append(this.choice('bird', 'Bird', ANIMALS.map((a) => ({ value: a.id, label: a.label }))));

    const focus = document.createElement('div');
    focus.className = 'group';
    focus.setAttribute('role', 'group');
    focus.setAttribute('aria-label', 'Focus timer');
    for (const m of FOCUS_MINUTES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${m}`;
      b.title = `${m} minute focus session`;
      b.addEventListener('click', () => handlers.onFocusMinutes(m));
      this.lengths.push(b);
      focus.append(b);
    }
    const min = document.createElement('span');
    min.textContent = 'min';
    min.style.cssText = 'font-size:11.5px;color:#fff;opacity:.7;padding:0 6px 0 2px';
    focus.append(min);
    this.toggle = document.createElement('button');
    this.toggle.type = 'button';
    this.toggle.addEventListener('click', () => handlers.onFocusToggle());
    focus.append(this.toggle);
    root.append(focus);

    this.sync(settings);
  }

  private choice(key: 'view' | 'bird' | 'time' | 'season' | 'music', label: string, options: Option[]): HTMLElement {
    const g = document.createElement('div');
    g.className = 'group';
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    const list: HTMLButtonElement[] = [];
    for (const o of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.label;
      b.dataset.value = o.value;
      if (o.title) b.title = o.title;
      b.addEventListener('click', () => this.handlers.onSetting(key, o.value));
      list.push(b);
      g.append(b);
    }
    this.buttons.set(key, list);
    return g;
  }

  sync(settings: Settings): void {
    for (const key of ['view', 'bird', 'time', 'season', 'music'] as const) {
      for (const b of this.buttons.get(key) ?? []) b.setAttribute('aria-pressed', String(b.dataset.value === settings[key]));
    }
    this.volume.value = String(settings.volume_percent);
  }

  syncFocus(f: FocusView): void {
    this.lengths.forEach((b, i) => b.setAttribute('aria-pressed', String(FOCUS_MINUTES[i] === f.minutes)));
    this.toggle.textContent = f.running ? 'Pause' : f.inProgress ? 'Resume' : 'Start';
    this.toggle.setAttribute('aria-pressed', String(f.running));
  }

  /** Dim the buttons while the pointer is still so the sky stays the focus. */
  setIdle(idle: boolean): void {
    this.root.classList.toggle('idle', idle);
  }
}

