/** Terrain height in world units at (x, z). Negative values are lake beds. */
export function terrainHeight(x: number, z: number): number {
  return (
    55 * Math.sin(x * 0.0042) * Math.cos(z * 0.0037) +
    30 * Math.sin(x * 0.011 + z * 0.0071 + 1) +
    13 * Math.sin(z * 0.023 - x * 0.017) +
    60 * Math.max(0, Math.sin(x * 0.0013 + 2) * Math.sin(z * 0.0011 + 0.5)) +
    2
  );
}

export const WATER_LEVEL = 0;

/** Height of whatever the bird would hit: ground, or the water surface over a lake. */
export function surfaceHeight(x: number, z: number): number {
  return Math.max(terrainHeight(x, z), WATER_LEVEL);
}

/** Deterministic 0-1 hash of an integer grid cell, for placing trees without storing them. */
export function hash2(ix: number, iz: number, salt = 0): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
