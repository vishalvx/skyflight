import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial, type Blending } from 'three';
import type { SeasonEffects } from '../rules/season';
import { hexRgb, toColor } from './colors';
import { hash2, surfaceHeight } from './terrain';

type Kind = keyof SeasonEffects;

interface Spec {
  count: number;
  size: number;
  box: [number, number, number];
  colors: string[];
  fall: number;
  sway: number;
  blending: Blending;
  blink: boolean;
  /** Fireflies hover just above the ground instead of falling through the air box. */
  nearGround: boolean;
}

const SPECS: Record<Kind, Spec> = {
  petals: { count: 420, size: 0.9, box: [150, 90, 150], colors: ['f6b8cc', 'fde2ea', 'f2a0bb'], fall: 3.2, sway: 2.2, blending: NormalBlending, blink: false, nearGround: false },
  leaves: { count: 380, size: 1.1, box: [150, 90, 150], colors: ['d9701f', 'b8401f', 'e6a22e', 'a8501f'], fall: 4.2, sway: 3, blending: NormalBlending, blink: false, nearGround: false },
  snow: { count: 900, size: 0.6, box: [150, 100, 150], colors: ['ffffff', 'e8f0fa'], fall: 7, sway: 1.2, blending: NormalBlending, blink: false, nearGround: false },
  fireflies: { count: 420, size: 1.5, box: [420, 0, 420], colors: ['e6ff7a', 'c8ff6a', 'ffe98a'], fall: 0, sway: 0, blending: AdditiveBlending, blink: true, nearGround: true },
};

const VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aPhase;
uniform float uSize;
uniform float uScale;
uniform float uTime;
uniform float uBlink;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uScale / -mv.z, 1.5, 16.0);
  vColor = aColor;
  float pulse = 0.5 + 0.5 * sin(uTime * 1.6 + aPhase * 6.2831);
  vAlpha = mix(1.0, smoothstep(0.1, 1.0, pulse), uBlink);
}`;

const FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) * 2.0;
  float a = smoothstep(1.0, 0.35, d) * uOpacity * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
  #include <colorspace_fragment>
}`;

class Drift {
  readonly points: Points;
  private readonly material: ShaderMaterial;
  private readonly base: Float32Array;
  private readonly pos: Float32Array;
  private readonly attr: BufferAttribute;
  private amount = 0;

  constructor(private readonly spec: Spec) {
    const n = spec.count;
    this.base = new Float32Array(n * 3);
    this.pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const c = new Color();
    for (let i = 0; i < n; i++) {
      this.base[i * 3] = hash2(i, 1, 31) * spec.box[0];
      this.base[i * 3 + 1] = hash2(i, 2, 31) * spec.box[1];
      this.base[i * 3 + 2] = hash2(i, 3, 31) * spec.box[2];
      toColor(hexRgb(spec.colors[Math.floor(hash2(i, 4, 31) * spec.colors.length)]!), c);
      col.set([c.r, c.g, c.b], i * 3);
      phase[i] = hash2(i, 5, 31);
    }
    const geo = new BufferGeometry();
    this.attr = new BufferAttribute(this.pos, 3);
    geo.setAttribute('position', this.attr);
    geo.setAttribute('aColor', new BufferAttribute(col, 3));
    geo.setAttribute('aPhase', new BufferAttribute(phase, 1));
    geo.setDrawRange(0, 0);
    this.material = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: spec.blending,
      uniforms: {
        uSize: { value: spec.size },
        uScale: { value: 800 },
        uTime: { value: 0 },
        uBlink: { value: spec.blink ? 1 : 0 },
        uOpacity: { value: 0 },
      },
    });
    this.points = new Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  update(amount: number, time: number, cx: number, cy: number, cz: number, pixelScale: number): void {
    // Ease toward the wanted amount so changing season fades rather than pops.
    this.amount += (amount - this.amount) * 0.08;
    if (this.amount < 0.004 && amount === 0) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;
    const s = this.spec;
    const n = s.count;
    const [bx, by, bz] = s.box;
    const mod = (v: number, m: number) => ((v % m) + m) % m;
    for (let i = 0; i < n; i++) {
      const b = i * 3;
      const ph = this.base[b]! * 0.37 + this.base[b + 2]! * 0.11;
      const sx = Math.sin(time * 0.7 + ph) * s.sway;
      const sz = Math.cos(time * 0.55 + ph * 1.3) * s.sway;
      const x = cx - bx / 2 + mod(this.base[b]! + sx - cx, bx);
      const z = cz - bz / 2 + mod(this.base[b + 2]! + sz - cz, bz);
      let y: number;
      if (s.nearGround) {
        y = surfaceHeight(x, z) + 2 + 9 * hash2(i, 6, 31) + 1.5 * Math.sin(time * 0.8 + ph);
      } else {
        y = cy - by / 2 + mod(this.base[b + 1]! - s.fall * time - cy, by);
      }
      this.pos[b] = x;
      this.pos[b + 1] = y;
      this.pos[b + 2] = z;
    }
    this.attr.needsUpdate = true;
    this.points.geometry.setDrawRange(0, Math.max(0, Math.round(n * Math.min(1, this.amount))));
    const u = this.material.uniforms;
    u.uTime!.value = time;
    u.uScale!.value = pixelScale;
    u.uOpacity!.value = Math.min(1, this.amount * 1.4) * (s.blink ? 0.95 : 0.9);
  }
}

/** Petals, leaves, snow and fireflies drifting through the air around the camera. */
export class SeasonParticles {
  readonly systems: Record<Kind, Drift> = {
    petals: new Drift(SPECS.petals),
    leaves: new Drift(SPECS.leaves),
    snow: new Drift(SPECS.snow),
    fireflies: new Drift(SPECS.fireflies),
  };

  update(effects: SeasonEffects, time: number, cx: number, cy: number, cz: number, pixelScale: number): void {
    (Object.keys(this.systems) as Kind[]).forEach((k) => this.systems[k].update(effects[k], time, cx, cy, cz, pixelScale));
  }
}
