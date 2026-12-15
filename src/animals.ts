/**
 * The animals you can fly as. Each entry is plain data so a new animal
 * (butterfly, dragonfly, fish) is one more row here plus, if its body differs
 * from a bird's, its own model builder in `world/birdModel.ts`.
 */
export interface AnimalDef {
  id: string;
  label: string;
  /** Cruise speed in world units per second. */
  speed: number;
  /** Wing length from shoulder to tip, in world units. */
  wingSpan: number;
  /** Extra neck length in units; 0 for a short neck. */
  neck: number;
  /** Flaps per second. */
  flapRate: number;
  /** 0 flaps constantly, 1 glides most of the time. */
  glide: number;
  tail: 'fork' | 'short' | 'fan';
  colors: { body: string; belly: string; beak: string; head?: string; wingTip?: string; wing: string };
}

export const ANIMALS: readonly AnimalDef[] = [
  {
    id: 'swallow',
    label: 'Swallow',
    speed: 44,
    wingSpan: 6.2,
    neck: 0,
    flapRate: 7,
    glide: 0.45,
    tail: 'fork',
    colors: { body: '2c3a66', belly: 'f1e9dc', beak: '2a2a2a', wing: '4a5c9e' },
  },
  {
    id: 'crane',
    label: 'Crane',
    speed: 34,
    wingSpan: 8.6,
    neck: 2.6,
    flapRate: 2.4,
    glide: 0.5,
    tail: 'short',
    colors: { body: 'f2f2ee', belly: 'e8e8e2', beak: 'c98a3a', wing: 'f6f6f2', wingTip: '2b2b2b' },
  },
  {
    id: 'eagle',
    label: 'Eagle',
    speed: 38,
    wingSpan: 10,
    neck: 0,
    flapRate: 1.8,
    glide: 0.75,
    tail: 'fan',
    colors: { body: '6a4727', belly: '5a3d22', beak: 'e7b52c', head: 'f3efe6', wing: '7a5530', wingTip: '3d2914' },
  },
];

export type AnimalId = string;
export const DEFAULT_ANIMAL: AnimalId = 'swallow';

export function animalById(id: string): AnimalDef {
  return ANIMALS.find((a) => a.id === id) ?? ANIMALS[0]!;
}
