export type FocusStatus = 'idle' | 'running' | 'paused' | 'done';

export interface FocusState {
  status: FocusStatus;
  /** Length of a session in minutes. */
  minutes: number;
  /** Milliseconds left when idle or paused; when running, derive from `endsAt`. */
  remainingMs: number;
  endsAt: number;
}

export function createFocus(minutes: number): FocusState {
  return { status: 'idle', minutes, remainingMs: minutes * 60_000, endsAt: 0 };
}

/** Choosing a length always starts over with a fresh, stopped session of that length. */
export function setMinutes(_s: FocusState, minutes: number): FocusState {
  return createFocus(minutes);
}

export function remainingMs(s: FocusState, now: number): number {
  return s.status === 'running' ? Math.max(0, s.endsAt - now) : s.remainingMs;
}

/** Start a fresh session, or resume a paused one. */
export function start(s: FocusState, now: number): FocusState {
  if (s.status === 'running') return s;
  const left = s.status === 'done' || s.remainingMs <= 0 ? s.minutes * 60_000 : s.remainingMs;
  return { ...s, status: 'running', remainingMs: left, endsAt: now + left };
}

export function pause(s: FocusState, now: number): FocusState {
  if (s.status !== 'running') return s;
  return { ...s, status: 'paused', remainingMs: remainingMs(s, now) };
}

export function stop(s: FocusState): FocusState {
  return createFocus(s.minutes);
}

/** Marks a running session done once its time is up; the caller plays the chime on that change. */
export function tick(s: FocusState, now: number): FocusState {
  if (s.status === 'running' && now >= s.endsAt) return { ...s, status: 'done', remainingMs: 0 };
  return s;
}

/** Whole minutes left, rounded up so "1 min left" shows until the very end. */
export function minutesLeft(s: FocusState, now: number): number {
  return Math.ceil(remainingMs(s, now) / 60_000);
}

export const APP_TITLE = 'Skyflight';

export function tabTitle(s: FocusState, now: number): string {
  switch (s.status) {
    case 'running':
      return `${minutesLeft(s, now)} min left · ${APP_TITLE}`;
    case 'paused':
      return `Paused, ${minutesLeft(s, now)} min left · ${APP_TITLE}`;
    case 'done':
      return `Session complete · ${APP_TITLE}`;
    default:
      return APP_TITLE;
  }
}

export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
