import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { AnimalDef } from '../animals';
import { hexRgb, toColor } from './colors';

type V3 = [number, number, number];

function mat(hex: string, glow = 0.18): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ flatShading: true, side: DoubleSide });
  toColor(hexRgb(hex), m.color);
  // A little self-light keeps wings readable against dark hills and at night.
  m.emissive.copy(m.color).multiplyScalar(glow);
  return m;
}

function tris(list: Array<[V3, V3, V3]>): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(list.flat(2), 3));
  g.computeVertexNormals();
  return g;
}

function lighten(hex: string, amount: number): string {
  const c = hexRgb(hex).map((v) => Math.round(Math.min(1, v + (1 - v) * amount) * 255));
  return c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

export interface WingRig {
  group: Group;
  /** Sets the flap: `lift` raises both wing tips (radians), `bend` curls the outer wing. */
  pose(lift: number, bend: number): void;
}

/** Both wings of an animal, shoulders at the origin, tips along +/- x. Used on the bird and for the first-person view. */
export function buildWings(def: AnimalDef, sweepBack = 0, shoulder = 0.5): WingRig {
  const group = new Group();
  const inner = def.wingSpan * 0.52;
  const outer = def.wingSpan * 0.48;
  const wingMat = mat(def.colors.wing, 0.32);
  const tipMat = mat(def.colors.wingTip ?? def.colors.wing, def.colors.wingTip ? 0.1 : 0.32);
  const sweep = def.id === 'parrot' ? 1.4 : def.id === 'eagle' ? 0.6 : 0.9;
  const chord = def.id === 'parrot' ? 1.6 : def.id === 'eagle' ? 2.4 : 2.1;
  const parts: Array<{ root: Group; tip: Group; side: number }> = [];

  const trailMat = mat(lighten(def.colors.wing, 0.28), 0.3);
  const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  for (const side of [-1, 1]) {
    const root = new Group();
    root.position.set(side * shoulder, 0.1, -0.5);
    // Mirrored so both wings sweep back (toward +z) by the same angle.
    root.rotation.y = -side * sweepBack;
    const innerGeo = tris([
      [[0, 0, -chord * 0.4], [0, 0, chord * 0.7], [side * inner, 0, -chord * 0.1]],
      [[0, 0, chord * 0.7], [side * inner, 0, chord * 0.5], [side * inner, 0, -chord * 0.1]],
    ]);
    root.add(new Mesh(innerGeo, wingMat));
    // A lighter band along the back of the wing reads as the feather edge.
    const edge: Array<[V3, V3, V3]> = [
      [[0, 0.02, chord * 0.3], [0, 0.02, chord * 0.7], [side * inner, 0.02, chord * 0.5]],
      [[0, 0.02, chord * 0.3], [side * inner, 0.02, chord * 0.5], [side * inner, 0.02, chord * 0.18]],
    ];
    root.add(new Mesh(tris(edge), trailMat));
    const tip = new Group();
    tip.position.set(side * inner, 0, 0);
    const tipGeo = tris([
      [[0, 0, -chord * 0.1], [0, 0, chord * 0.5], [side * outer, 0, sweep]],
      [[0, 0, -chord * 0.1], [side * outer, 0, sweep], [side * outer * 0.9, 0, sweep * 0.2]],
    ]);
    tip.add(new Mesh(tipGeo, tipMat));
    // Primary feathers fan out beyond the trailing edge of the outer wing.
    const a: V3 = [0, 0.01, chord * 0.5];
    const b: V3 = [side * outer, 0.01, sweep];
    const feathers: Array<[V3, V3, V3]> = [];
    for (let i = 0; i < 4; i++) {
      const p0 = lerp3(a, b, i / 4);
      const p1 = lerp3(a, b, (i + 1) / 4 + 0.04);
      feathers.push([p0, p1, [p0[0] + side * 0.35, 0.01, p0[2] + 1.1 + i * 0.12]]);
    }
    tip.add(new Mesh(tris(feathers), trailMat));
    root.add(tip);
    group.add(root);
    parts.push({ root, tip, side });
  }

  return {
    group,
    pose(lift, bend) {
      for (const p of parts) {
        // Rotating about the body axis lifts the +x wing for positive angles; mirror it for the other side.
        p.root.rotation.z = p.side * lift;
        p.tip.rotation.z = p.side * (lift * 0.55 + bend);
      }
    },
  };
}

export interface BirdModel {
  group: Group;
  /** Parts hidden in the first-person view, where only the viewmodel wings show. */
  body: Group;
  wings: WingRig;
}

export function buildBird(def: AnimalDef): BirdModel {
  const group = new Group();
  const body = new Group();
  const bodyMat = mat(def.colors.body, 0.12);
  const bellyMat = mat(def.colors.belly, 0.22);
  const beakMat = mat(def.colors.beak, 0.15);

  const nose: V3 = [0, 0.1, -2];
  const tail: V3 = [0, 0, 2.4];
  const top: V3 = [0, 0.8, -0.4];
  const bottom: V3 = [0, -0.7, -0.3];
  const left: V3 = [-0.75, 0, -0.5];
  const right: V3 = [0.75, 0, -0.5];
  body.add(
    new Mesh(tris([[nose, top, right], [nose, left, top], [tail, right, top], [tail, top, left]]), bodyMat),
    new Mesh(tris([[nose, right, bottom], [nose, bottom, left], [tail, bottom, right], [tail, left, bottom]]), bellyMat),
  );

  const headPos = new Vector3(0, 0.45 + def.neck * 0.35, -2.1 - def.neck);
  const head = new Mesh(new IcosahedronGeometry(0.62, 0), mat(def.colors.head ?? def.colors.body, 0.15));
  head.position.copy(headPos);
  body.add(head);
  if (def.neck > 0) {
    const from = new Vector3(0, 0.1, -1.5);
    const dir = headPos.clone().sub(from);
    const neck = new Mesh(new CylinderGeometry(0.2, 0.34, dir.length(), 5), bodyMat);
    neck.position.copy(from).addScaledVector(dir, 0.5);
    neck.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
    body.add(neck);
  }
  const beak = new Mesh(new ConeGeometry(0.2, 0.95, 4).rotateX(-Math.PI / 2), beakMat);
  beak.position.set(0, headPos.y - 0.05, headPos.z - 0.8);
  body.add(beak);

  const t = 2.2;
  const tailTris: Array<[V3, V3, V3]> =
    def.tail === 'fork'
      ? [[[-0.35, 0, t], [0.35, 0, t], [-1.2, 0, t + 2.4]], [[0.35, 0, t], [-0.35, 0, t], [1.2, 0, t + 2.4]], [[-0.35, 0, t], [0.35, 0, t], [0, 0, t + 0.9]]]
      : def.tail === 'fan'
        ? [[[-0.5, 0, t], [0.5, 0, t], [-1.5, 0, t + 2.2]], [[0.5, 0, t], [1.5, 0, t + 2.2], [-1.5, 0, t + 2.2]], [[-0.5, 0, t], [0.5, 0, t], [0, 0, t + 2.2]]]
        : [[[-0.45, 0, t], [0.45, 0, t], [0, 0, t + 1.6]]];
  body.add(new Mesh(tris(tailTris), mat(def.colors.body, 0.12)));

  const wings = buildWings(def);
  group.add(body, wings.group);
  return { group, body, wings };
}

/** How hard the wings work, 0 (gliding) to 1 (flapping): bursts of flapping between glides, and always while the climb key is held. */
export function flappingAmount(def: AnimalDef, time: number, effort: number): number {
  const burst = Math.sin(time * 0.55 + def.flapRate) * 0.5 + 0.5;
  return Math.min(1, Math.max(effort, smooth((burst - def.glide * 0.8) * 4)));
}

/**
 * Wing pose of the procedural wings over time. Returns the lift and bend angles for `WingRig.pose`.
 */
export function wingPose(def: AnimalDef, time: number, effort: number): { lift: number; bend: number } {
  const flapping = flappingAmount(def, time, effort);
  const phase = time * def.flapRate * Math.PI * 2;
  const glideLift = 0.14 + 0.03 * Math.sin(time * 1.1);
  const lift = glideLift + flapping * (Math.sin(phase) * 0.62 - 0.05);
  const bend = -0.18 - flapping * 0.4 * Math.sin(phase - 0.9);
  return { lift, bend };
}

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}
