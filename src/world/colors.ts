import { Color } from 'three';
import type { Rgb } from '../rules/time';

export function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Rules store colours as 0-1 sRGB; three.js lights and fog work in linear space. */
export function toColor(rgb: Rgb, target = new Color()): Color {
  return target.setRGB(rgb[0], rgb[1], rgb[2], 'srgb');
}

export function hexRgb(h: string): Rgb {
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}
