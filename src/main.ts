import './style.css';
import { animalById } from './animals';
import { AirEngine } from './audio/air';
import { MusicEngine } from './audio/music';
import * as focus from './focus';
import { initialFlight, stepFlight, type FlightInput, type FlightState } from './flight';
import { Hud } from './hud';
import { periodName } from './rules/time';
import { resolveSeason } from './rules/season';
import { loadSettings, saveSettings, type Settings } from './settings';
import { StatsReadout } from './statsReadout';
import { World } from './world/scene';
import { surfaceHeight } from './world/terrain';

const FRAME_MS = 1000 / 30;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const settings: Settings = loadSettings();
const canvas = $<HTMLCanvasElement>('sky');
const music = new MusicEngine();
const air = new AirEngine();
music.preset(settings.music);
music.setVolume(settings.volume_percent);
air.setVolume(settings.volume_percent);

let world: World;
try {
  world = new World(canvas, { time: settings.time, season: settings.season, view: settings.view, animal: settings.bird }, new Date());
} catch {
  $('fallback').hidden = false;
  throw new Error('WebGL is not available');
}

let flight: FlightState = initialFlight(surfaceHeight);
const keys = new Set<string>();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let frontKey = false;
let frontButton = false;
let front = false;
const KEY_ACTIONS: Record<string, 'left' | 'right' | 'up' | 'down'> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
};

function inputNow(): FlightInput & { effort: number } {
  const left = keys.has('left') ? 1 : 0;
  const right = keys.has('right') ? 1 : 0;
  const up = keys.has('up') ? 1 : 0;
  const down = keys.has('down') ? 1 : 0;
  return { turn: left - right, climb: up - down, effort: up };
}

// ── Settings ────────────────────────────────────────────────────────────────
function persist(): void {
  saveSettings(settings);
}

function setSetting(key: 'view' | 'bird' | 'time' | 'season' | 'music', value: string): void {
  (settings[key] as string) = value;
  if (key === 'bird') world.setAnimal(value);
  if (key === 'music') music.setMode(settings.music);
  hud.sync(settings);
  updateLabel();
  persist();
}

function toggleView(): void {
  setSetting('view', settings.view === 'tpp' ? 'fpp' : 'tpp');
}

// ── Focus timer ─────────────────────────────────────────────────────────────
let session = focus.createFocus(settings.focus_minutes);
const doneEl = $('done');
const clockEl = $('focus-clock');
const leftEl = $('focus-left');
let doneTimer = 0;

function renderFocus(): void {
  const now = Date.now();
  document.title = focus.tabTitle(session, now);
  const showClock = session.status === 'running' || session.status === 'paused';
  clockEl.hidden = !showClock;
  leftEl.textContent = focus.clockText(focus.remainingMs(session, now));
  hud.syncFocus({ running: session.status === 'running', inProgress: showClock, minutes: session.minutes });
}

function tickFocus(): void {
  const next = focus.tick(session, Date.now());
  if (next.status === 'done' && session.status !== 'done') {
    music.chime();
    doneEl.textContent = 'Session complete. Take a slow breath.';
    doneEl.classList.add('show');
    window.clearTimeout(doneTimer);
    doneTimer = window.setTimeout(() => doneEl.classList.remove('show'), 8000);
  }
  session = next;
  renderFocus();
}

// A timer in the page (not the animation loop) keeps the tab title current while drawing is stopped.
window.setInterval(tickFocus, 1000);

// ── Controls ────────────────────────────────────────────────────────────────
const hud = new Hud($('hud'), settings, {
  onSetting: setSetting,
  onVolume(percent) {
    settings.volume_percent = percent;
    music.setVolume(percent);
    air.setVolume(percent);
    persist();
  },
  onFocusMinutes(minutes) {
    settings.focus_minutes = minutes;
    session = focus.setMinutes(session, minutes);
    doneEl.classList.remove('show');
    renderFocus();
    persist();
  },
  onFocusToggle() {
    const now = Date.now();
    doneEl.classList.remove('show');
    session = session.status === 'running' ? focus.pause(session, now) : focus.start(session, now);
    renderFocus();
  },
  onFrontHold(held) {
    frontButton = held;
    updateFront();
  },
});
renderFocus();

function updateFront(): void {
  const held = frontKey || frontButton;
  if (front === held) return;
  front = held;
  hud.syncFront(front);
  if (front) hideHint();
  updateLabel();
}

function cancelFront(): void {
  frontKey = false;
  hud.releaseFront();
}

const hint = $('hint');
function hideHint(): void {
  hint.classList.add('gone');
}
window.setTimeout(hideHint, 14000);

let lastPointer = performance.now();
const wake = () => {
  lastPointer = performance.now();
  hud.setIdle(false);
};
window.addEventListener('pointermove', wake);
window.addEventListener('pointerdown', wake);
window.setInterval(() => {
  if (performance.now() - lastPointer > 6000) hud.setIdle(true);
}, 1000);

window.addEventListener('keydown', (e) => {
  music.unlock();
  air.unlock();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const action = KEY_ACTIONS[e.code];
  if (action) {
    keys.add(action);
    hideHint();
    e.preventDefault();
  } else if (e.code === 'KeyV' && !e.repeat) {
    toggleView();
  } else if (e.code === 'KeyF') {
    e.preventDefault();
    if (!e.repeat) {
      frontKey = true;
      updateFront();
    }
  } else if (e.code === 'Escape' && front) {
    cancelFront();
  }
});
window.addEventListener('keyup', (e) => {
  const action = KEY_ACTIONS[e.code];
  if (action) keys.delete(action);
  if (e.code === 'KeyF') {
    frontKey = false;
    updateFront();
  }
});
window.addEventListener('blur', () => {
  keys.clear();
  cancelFront();
});
window.addEventListener('pointerdown', () => {
  music.unlock();
  air.unlock();
});

// ── Label ───────────────────────────────────────────────────────────────────
const labelEl = $('scene-label');
let shownHour = -1;
function updateLabel(): void {
  const now = new Date();
  const view = front ? 'Front' : settings.view === 'tpp' ? 'Third person' : 'First person';
  const season = resolveSeason(settings.season, now);
  const period = periodName(world.shownHour);
  shownHour = world.shownHour;
  labelEl.textContent = `${view} · ${period} · ${season[0]!.toUpperCase()}${season.slice(1)} · ${animalById(settings.bird).label}`;
}
updateLabel();

// ── Drawing loop: 30 frames a second, and none while the tab is hidden ─────
function resize(): void {
  world.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

/** `?stats` in the address shows triangles, draw calls and frame time, for checking the smoothness budget. */
const stats = new URLSearchParams(location.search).has('stats') ? new StatsReadout() : undefined;

let raf = 0;
let last: number | undefined;
let labelClock = 0;

function frame(ts: number): void {
  raf = requestAnimationFrame(frame);
  const elapsed = last === undefined ? FRAME_MS : ts - last;
  if (elapsed < FRAME_MS - 2) return;
  last = ts;
  const dt = Math.min(elapsed / 1000, 0.1);
  const input = inputNow();
  flight = stepFlight(flight, input, surfaceHeight, dt);
  world.update(dt, flight, { time: settings.time, season: settings.season, view: settings.view, animal: settings.bird }, new Date(), input.effort, front, reduceMotion.matches);
  world.render();
  air.update(dt, world.airState(flight));
  if (stats) stats.frame(elapsed, world.frameInfo);
  labelClock += dt;
  if (labelClock > 2 && Math.abs(shownHour - world.shownHour) > 0.02) {
    labelClock = 0;
    updateLabel();
  }
}

function startLoop(): void {
  if (raf) return;
  last = undefined;
  raf = requestAnimationFrame(frame);
}
function stopLoop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
}
document.addEventListener('visibilitychange', () => {
  air.setPaused(document.hidden);
  if (document.hidden) {
    keys.clear();
    cancelFront();
    stopLoop();
  } else startLoop();
});
if (!document.hidden) startLoop();
