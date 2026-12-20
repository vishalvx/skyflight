import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, MeshPhongMaterial, PlaneGeometry } from 'three';
import { PALETTES, type SeasonPalette } from '../rules/season';
import { hash2, terrainHeight, WATER_LEVEL } from './terrain';
import { lerpRgb, toColor } from './colors';
import { DETAIL_MEAN, loadTexture } from './detail';
import type { Rgb } from '../rules/time';

const CELL = 24;
const GRID = 120;
/** Metres one tile of the ground grain covers. */
const GROUND_TILE = 36;
export const VIEW_SPAN = CELL * GRID;
/** Triangles in the ground mesh, which is always fully drawn. */
export const TERRAIN_TRIANGLES = GRID * GRID * 2;

export function blendPalette(a: SeasonPalette, b: SeasonPalette, t: number): SeasonPalette {
  return {
    low: lerpRgb(a.low, b.low, t),
    mid: lerpRgb(a.mid, b.mid, t),
    high: lerpRgb(a.high, b.high, t),
    leaf: lerpRgb(a.leaf, b.leaf, t),
    water: lerpRgb(a.water, b.water, t),
    shore: lerpRgb(a.shore, b.shore, t),
    pines: b.pines,
  };
}

export class Landscape {
  readonly group = new Group();
  private readonly terrainGeo: BufferGeometry;
  private readonly terrain: Mesh;
  private readonly water: Mesh;
  private readonly heights = new Float32Array((GRID + 1) * (GRID + 1));
  private readonly colorAttr: BufferAttribute;
  private readonly posAttr: BufferAttribute;
  private readonly normalAttr: BufferAttribute;
  private readonly uvAttr: BufferAttribute;
  private cellX = Number.NaN;
  private cellZ = Number.NaN;
  private palette: SeasonPalette = PALETTES.summer;
  private terrainDirty = true;

  constructor() {
    const n = GRID + 1;
    const pos = new Float32Array(n * n * 3);
    const idx: number[] = [];
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const a = j * n + i;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        // Alternate the diagonal so facets do not all lean one way.
        if ((i + j) % 2 === 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, c, d, a, d, b);
      }
    }
    this.terrainGeo = new BufferGeometry();
    this.posAttr = new BufferAttribute(pos, 3);
    this.colorAttr = new BufferAttribute(new Float32Array(n * n * 3), 3);
    this.terrainGeo.setAttribute('position', this.posAttr);
    this.normalAttr = new BufferAttribute(new Float32Array(n * n * 3), 3);
    this.uvAttr = new BufferAttribute(new Float32Array(n * n * 2), 2);
    this.terrainGeo.setAttribute('color', this.colorAttr);
    this.terrainGeo.setAttribute('normal', this.normalAttr);
    this.terrainGeo.setAttribute('uv', this.uvAttr);
    this.terrainGeo.setIndex(idx);
    this.terrain = new Mesh(this.terrainGeo, this.groundMaterial());
    this.terrain.frustumCulled = false;

    const waterGeo = new PlaneGeometry(VIEW_SPAN, VIEW_SPAN, 1, 1).rotateX(-Math.PI / 2);
    this.water = new Mesh(
      waterGeo,
      new MeshPhongMaterial({ color: 0x4f86b5, transparent: true, opacity: 0.8, shininess: 70, specular: 0x556677, flatShading: true }),
    );
    this.water.frustumCulled = false;

    this.group.add(this.terrain, this.water);
  }

  /** Smooth-shaded hills with fine grain and relief from CC0 photographs; the grain averages 1 once scaled, so the season colours stay. */
  private groundMaterial(): MeshLambertMaterial {
    const m = new MeshLambertMaterial({ vertexColors: true, map: loadTexture('ground-detail.webp'), normalMap: loadTexture('ground-normal.webp') });
    m.color.setScalar(1 / DETAIL_MEAN);
    m.normalScale.set(0.72, 0.72);
    return m;
  }

  /** The palette is shown as given; callers blend between seasons for a gradual change. */
  setPalette(p: SeasonPalette): void {
    this.palette = p;
    (this.water.material as MeshPhongMaterial).color.copy(toColor(p.water));
    this.terrainDirty = true;
  }

  update(x: number, z: number): void {
    const cx = Math.round(x / CELL) * CELL;
    const cz = Math.round(z / CELL) * CELL;
    const moved = cx !== this.cellX || cz !== this.cellZ;
    if (moved) this.rebuildHeights(cx, cz);
    if (moved || this.terrainDirty) {
      this.paintTerrain();
      this.terrainDirty = false;
    }
    this.water.position.set(x, WATER_LEVEL, z);
  }

  private rebuildHeights(cx: number, cz: number): void {
    this.cellX = cx;
    this.cellZ = cz;
    const n = GRID + 1;
    const pos = this.posAttr.array as Float32Array;
    const uv = this.uvAttr.array as Float32Array;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const wx = cx + (i - GRID / 2) * CELL;
        const wz = cz + (j - GRID / 2) * CELL;
        const h = terrainHeight(wx, wz);
        const k = j * n + i;
        this.heights[k] = h;
        pos[k * 3] = wx;
        pos[k * 3 + 1] = h;
        pos[k * 3 + 2] = wz;
        uv[k * 2] = wx / GROUND_TILE;
        uv[k * 2 + 1] = wz / GROUND_TILE;
      }
    }
    // Slopes from the neighbouring heights, so the hills shade smoothly instead of in facets.
    const nrm = this.normalAttr.array as Float32Array;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const hx = this.heights[j * n + Math.min(i + 1, n - 1)]! - this.heights[j * n + Math.max(i - 1, 0)]!;
        const hz = this.heights[Math.min(j + 1, n - 1) * n + i]! - this.heights[Math.max(j - 1, 0) * n + i]!;
        const run = CELL * (Math.min(i + 1, n - 1) - Math.max(i - 1, 0));
        const runZ = CELL * (Math.min(j + 1, n - 1) - Math.max(j - 1, 0));
        const nx = -hx / run;
        const nz = -hz / runZ;
        const len = Math.hypot(nx, 1, nz);
        const k = (j * n + i) * 3;
        nrm[k] = nx / len;
        nrm[k + 1] = 1 / len;
        nrm[k + 2] = nz / len;
      }
    }
    this.normalAttr.needsUpdate = true;
    this.uvAttr.needsUpdate = true;
    this.posAttr.needsUpdate = true;
    this.terrainGeo.computeBoundingSphere();
  }

  private paintTerrain(): void {
    const n = GRID + 1;
    const col = this.colorAttr.array as Float32Array;
    const normals = this.normalAttr.array as Float32Array;
    const p = this.palette;
    const baseX = this.cellX / CELL - GRID / 2;
    const baseZ = this.cellZ / CELL - GRID / 2;
    const c = new Color();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const h = this.heights[k]!;
        let rgb: Rgb;
        if (h < 2) rgb = lerpRgb(lerpRgb(p.shore, p.water, 0.45), p.shore, Math.min(1, Math.max(0, (h + 8) / 10)));
        else if (h < 50) rgb = lerpRgb(p.low, p.mid, (h - 2) / 48);
        else rgb = lerpRgb(p.mid, p.high, Math.min(1, (h - 50) / 70));
        const index = k * 3;
        const slope = 1 - normals[index + 1]!;
        const exposure = normals[index]! * -0.64 + normals[index + 2]! * 0.55;
        const warm = h < 2 ? 0 : Math.max(0, exposure) * 0.09;
        const shade = 0.95 + 0.10 * hash2(baseX + i, baseZ + j, 7) - 0.28 * slope + 0.10 * exposure;
        toColor([rgb[0] * (shade + warm), rgb[1] * shade, rgb[2] * (shade - warm * 0.5)], c);
        col[index] = c.r;
        col[index + 1] = c.g;
        col[index + 2] = c.b;
      }
    }
    this.colorAttr.needsUpdate = true;
  }
}
