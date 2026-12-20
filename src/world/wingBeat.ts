import { MathUtils } from 'three';
import type { AnimalDef } from '../animals';
import { MAX_PITCH } from '../flight';

export interface WingBeat {
  /** Fraction of the authored flight clip, even when its motion is blended out. */
  phase: number;
  flap: number;
  lift: number;
  bend: number;
  /** Strength of the single air pulse at the start of the loaded part of a downstroke. */
  downstroke: number;
}

/** Integrates just one clock for the flight model, peripheral tips, fallback and audio. */
export class WingClock {
  private age = 0;
  private phase = 0;
  private strength = 0;

  step(def: AnimalDef, dt: number, pitch: number, effort: number): WingBeat {
    this.age += dt;
    const k = MathUtils.clamp(pitch / MAX_PITCH, -1, 1);
    const climb = Math.max(0, k);
    const dive = MathUtils.smoothstep(-k, 0.12, 0.5);
    const burst = 0.5 + 0.5 * Math.sin(this.age * 0.55 + def.flapRate);
    const target = Math.max(effort, climb, MathUtils.smoothstep(burst, def.glide * 0.8, def.glide * 0.8 + 0.25)) * (1 - dive);
    this.strength = MathUtils.damp(this.strength, target, dive > 0.8 ? 16 : 7, dt);
    const flap = this.strength < 0.012 ? 0 : this.strength > 0.988 ? 1 : this.strength;
    const advance = def.flapRate * (1 + 1.2 * climb + 0.53 * effort) * dt;
    const { high, low, pulse } = def.model.stroke;
    const untilPulse = (pulse - this.phase + 1) % 1;
    this.phase = (this.phase + advance) % 1;

    const elapsed = (this.phase - high + 1) % 1;
    const descent = (low - high + 1) % 1;
    const arc = elapsed < descent ? elapsed / descent : 1 + (elapsed - descent) / (1 - descent);
    const lift = 0.10 + 0.65 * flap * Math.cos(Math.PI * arc);
    const bend = -0.13 - 0.32 * flap * Math.sin(Math.PI * arc - 0.58);
    const downstroke = untilPulse > 0 && untilPulse <= advance && flap > 0.12 ? flap : 0;
    return { phase: this.phase, flap, lift, bend, downstroke };
  }
}
