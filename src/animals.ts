/**
 * The animals you can fly as. Each entry is plain data so a new animal
 * (butterfly, dragonfly, fish) is one more row here plus, if its body differs
 * from a bird's, its own model builder in `world/birdModel.ts`.
 */
export interface AnimalDef {
  id: string;
  label: string;
  /** Wing length from shoulder to tip, in world units. */
  wingSpan: number;
  /** Extra neck length in units; 0 for a short neck. */
  neck: number;
  /** Flaps per second in a level burst, calibrated to three-quarters of the authored clip rate. */
  flapRate: number;
  /** 0 flaps constantly, 1 glides most of the time. */
  glide: number;
  /** How far behind the bird the third-person camera sits, in metres; longer-bodied birds need more room to fit the frame. */
  follow: number;
  /** Close framing distance for the temporary Front view, in metres. */
  front: number;
  tail: 'fork' | 'short' | 'fan';
  colors: { body: string; belly: string; beak: string; head?: string; wingTip?: string; wing: string };
  /** The textured model file in public/models, loaded only while this animal is the one flown. */
  model: {
    file: string;
    /** Wing tip to wing tip of the model as authored, with the wings fully out, in the model's own units. */
    span: number;
    /** Seconds into the flap clip where the wings are fully out and level: the pose held in a glide. */
    glideTime: number;
    /** Turn about the vertical axis, in radians, so the beak points down the flight direction. */
    yaw: number;
    /** The top, bottom and loaded part of the downstroke as fractions of the flight clip. */
    stroke: { high: number; low: number; pulse: number };
  };
}

export const ANIMALS: readonly AnimalDef[] = [
  {
    id: 'hawk',
    follow: 12,
    front: 9.4,
    label: 'Hawk',
    wingSpan: 8,
    neck: 0,
    flapRate: 0.75 / (31 / 24),
    glide: 0.55,
    tail: 'fan',
    colors: { body: '7a4a26', belly: 'd8c08a', beak: '2a2a2a', head: '9a9a98', wing: '6f4524', wingTip: '3b2a1c' },
    model: { file: 'bird-hawk', span: 4.65, glideTime: 0.2, yaw: 0, stroke: { high: 0.58, low: 0, pulse: 0.79 } },
  },
  {
    id: 'eagle',
    follow: 13,
    front: 11.4,
    label: 'Eagle',
    wingSpan: 10,
    neck: 0,
    flapRate: 0.75 / (25 / 24),
    glide: 0.75,
    tail: 'fan',
    colors: { body: '3a2a1f', belly: '3a2a1f', beak: 'e7b52c', head: 'f3efe6', wing: '3a2a1f', wingTip: '221810' },
    model: { file: 'bird-eagle', span: 218, glideTime: 0.13, yaw: Math.PI, stroke: { high: 0.96, low: 0.34, pulse: 0.075 } },
  },
  {
    id: 'parrot',
    follow: 17,
    front: 8.0,
    label: 'Parrot',
    wingSpan: 6,
    neck: 0,
    flapRate: 0.75 / (11 / 24),
    glide: 0.3,
    tail: 'fork',
    colors: { body: 'c8321f', belly: 'd8442a', beak: 'e8e1d0', head: 'c8321f', wing: '2f6fa8', wingTip: '1f4f86' },
    model: { file: 'bird-parrot', span: 103.6, glideTime: 0.26, yaw: Math.PI, stroke: { high: 0.31, low: 0.91, pulse: 0.55 } },
  },
];

export type AnimalId = string;
export const DEFAULT_ANIMAL: AnimalId = 'hawk';

export function animalById(id: string): AnimalDef {
  return ANIMALS.find((a) => a.id === id) ?? ANIMALS[0]!;
}
