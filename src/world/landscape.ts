import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  ConeGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTES, type SeasonPalette, type Season } from '../rules/season';
import { hash2, terrainHeight, WATER_LEVEL } from './terrain';
import { lerpRgb, toColor, hexRgb } from './colors';
import type { Rgb } from '../rules/time';

const CELL = 24;
const GRID = 120;
export const VIEW_SPAN = CELL * GRID;

const TREE_CELL = 34;
const TREE_RADIUS = 20;
const MAX_TREES = 1400;
const BLOSSOM = hexRgb('f2b3c8');
const PINE_GREEN = hexRgb('2f5d45');
const TRUNK = hexRgb('5a4130');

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

function pineGeometry(snow: boolean): BufferGeometry {
  // Three stacked cones; the snow version is the upper part of each, slightly wider so it sits on top.
  const tiers: Array<[number, number, number]> = [
    [3.6, 5.2, 4.6],
    [2.8, 4.6, 8],
    [1.9, 4, 11.2],
  ];
  const parts = tiers.map(([r, h, y]) => {
    if (!snow) return new ConeGeometry(r, h, 6, 1).translate(0, y, 0);
    const cap = h * 0.55;
    const rCap = r * (cap / h);
    return new ConeGeometry(rCap * 1.04, cap * 1.01, 6, 1).translate(0, y + (h - cap) / 2 + 0.05, 0);
  });
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

export class Landscape {
  readonly group = new Group();
  private readonly terrainGeo: BufferGeometry;
  private readonly terrain: Mesh;
  private readonly water: Mesh;
  private readonly heights = new Float32Array((GRID + 1) * (GRID + 1));
  private readonly colorAttr: BufferAttribute;
  private readonly posAttr: BufferAttribute;
  private readonly round: InstancedMesh;
  private readonly pine: InstancedMesh;
  private readonly pineSnow: InstancedMesh;
  private readonly trunk: InstancedMesh;
  private cellX = Number.NaN;
  private cellZ = Number.NaN;
  private treeX = Number.NaN;
  private treeZ = Number.NaN;
  private treePines: boolean | null = null;
  private palette: SeasonPalette = PALETTES.summer;
  private treeSeason: Season = 'summer';
  private sites: TreeSite[] = [];
  private terrainDirty = true;
  private treesDirty = true;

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
    this.terrainGeo.setAttribute('color', this.colorAttr);
    this.terrainGeo.setIndex(idx);
    this.terrain = new Mesh(this.terrainGeo, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.terrain.frustumCulled = false;

    const waterGeo = new PlaneGeometry(VIEW_SPAN, VIEW_SPAN, 1, 1).rotateX(-Math.PI / 2);
    this.water = new Mesh(
      waterGeo,
      new MeshPhongMaterial({ color: 0x4f86b5, transparent: true, opacity: 0.8, shininess: 70, specular: 0x556677, flatShading: true }),
    );
    this.water.frustumCulled = false;

    const trunkGeo = new CylinderGeometry(0.5, 0.75, 4.4, 5).translate(0, 2.2, 0);
    const roundGeo = new IcosahedronGeometry(4, 0).scale(1, 1.15, 1).translate(0, 7, 0);
    this.trunk = new InstancedMesh(trunkGeo, new MeshLambertMaterial({ flatShading: true }), MAX_TREES);
    this.round = new InstancedMesh(roundGeo, new MeshLambertMaterial({ flatShading: true }), MAX_TREES);
    this.pine = new InstancedMesh(pineGeometry(false), new MeshLambertMaterial({ flatShading: true }), MAX_TREES);
    this.pineSnow = new InstancedMesh(pineGeometry(true), new MeshLambertMaterial({ color: 0xf4f8fc, flatShading: true }), MAX_TREES);
    for (const m of [this.trunk, this.round, this.pine, this.pineSnow]) {
      m.frustumCulled = false;
      m.count = 0;
    }
    this.group.add(this.terrain, this.water, this.trunk, this.round, this.pine, this.pineSnow);
  }

  /** The palette is shown as given; callers blend between seasons for a gradual change. */
  setPalette(p: SeasonPalette, season: Season): void {
    this.palette = p;
    this.treeSeason = season;
    this.terrainDirty = true;
    this.treesDirty = true;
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
    (this.water.material as MeshPhongMaterial).color.copy(toColor(this.palette.water));

    const tx = Math.round(x / TREE_CELL);
    const tz = Math.round(z / TREE_CELL);
    if (tx !== this.treeX || tz !== this.treeZ || this.treePines !== this.palette.pines) {
      this.treeX = tx;
      this.treeZ = tz;
      this.treePines = this.palette.pines;
      this.rebuildTrees(tx, tz);
      this.treesDirty = false;
    } else if (this.treesDirty) {
      this.tintTrees();
      this.treesDirty = false;
    }
  }

  private rebuildHeights(cx: number, cz: number): void {
    this.cellX = cx;
    this.cellZ = cz;
    const n = GRID + 1;
    const pos = this.posAttr.array as Float32Array;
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
      }
    }
    this.posAttr.needsUpdate = true;
    this.terrainGeo.computeBoundingSphere();
  }

  private paintTerrain(): void {
    const n = GRID + 1;
    const col = this.colorAttr.array as Float32Array;
    const p = this.palette;
    const c = new Color();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const h = this.heights[k]!;
        let rgb: Rgb;
        if (h < 2) rgb = lerpRgb(lerpRgb(p.shore, p.water, 0.45), p.shore, Math.min(1, Math.max(0, (h + 8) / 10)));
        else if (h < 50) rgb = lerpRgb(p.low, p.mid, (h - 2) / 48);
        else rgb = lerpRgb(p.mid, p.high, Math.min(1, (h - 50) / 70));
        const wobble = 0.93 + 0.14 * hash2(i, j, 7);
        toColor([rgb[0] * wobble, rgb[1] * wobble, rgb[2] * wobble], c);
        col[k * 3] = c.r;
        col[k * 3 + 1] = c.g;
        col[k * 3 + 2] = c.b;
      }
    }
    this.colorAttr.needsUpdate = true;
  }

  private rebuildTrees(tx: number, tz: number): void {
    const sites: TreeSite[] = [];
    for (let j = -TREE_RADIUS; j <= TREE_RADIUS && sites.length < MAX_TREES; j++) {
      for (let i = -TREE_RADIUS; i <= TREE_RADIUS && sites.length < MAX_TREES; i++) {
        if (i * i + j * j > TREE_RADIUS * TREE_RADIUS) continue;
        const site = treeSite(tx + i, tz + j);
        if (site) sites.push(site);
      }
    }
    this.sites = sites;

    const m = new Matrix4();
    const q = new Quaternion();
    const s = new Vector3();
    const pos = new Vector3();
    const up = new Vector3(0, 1, 0);
    const pines = this.palette.pines;
    let nRound = 0;
    let nPine = 0;
    sites.forEach((t, k) => {
      q.setFromAxisAngle(up, t.turn);
      s.set(t.scale, t.scale * t.stretch, t.scale);
      pos.set(t.x, t.h - 0.3, t.z);
      m.compose(pos, q, s);
      this.trunk.setMatrixAt(k, m);
      if (pines || t.pine) {
        this.pine.setMatrixAt(nPine, m);
        this.pineSnow.setMatrixAt(nPine++, m);
      } else {
        this.round.setMatrixAt(nRound++, m);
      }
    });
    this.trunk.count = sites.length;
    this.round.count = nRound;
    this.pine.count = nPine;
    this.pineSnow.count = nPine;
    this.pineSnow.visible = pines;
    for (const mesh of [this.trunk, this.round, this.pine, this.pineSnow]) mesh.instanceMatrix.needsUpdate = true;
    this.tintTrees();
  }

  private tintTrees(): void {
    const pines = this.palette.pines;
    const c = new Color();
    let nRound = 0;
    let nPine = 0;
    this.sites.forEach((t, k) => {
      const v = t.shade;
      toColor([TRUNK[0] * v, TRUNK[1] * v, TRUNK[2] * v], c);
      this.trunk.setColorAt(k, c);
      if (pines || t.pine) {
        toColor([PINE_GREEN[0] * v, PINE_GREEN[1] * v, PINE_GREEN[2] * v], c);
        this.pine.setColorAt(nPine++, c);
      } else {
        const base = this.treeSeason === 'spring' && t.blossom ? BLOSSOM : this.palette.leaf;
        toColor([base[0] * v, base[1] * v, base[2] * v], c);
        this.round.setColorAt(nRound++, c);
      }
    });
    for (const mesh of [this.trunk, this.round, this.pine]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

interface TreeSite {
  x: number;
  z: number;
  h: number;
  scale: number;
  stretch: number;
  turn: number;
  shade: number;
  pine: boolean;
  blossom: boolean;
}

/** The tree standing in a grid cell, if any; the same cell always gives the same answer. */
function treeSite(ci: number, cj: number): TreeSite | null {
  const x = (ci + 0.15 + 0.7 * hash2(ci, cj, 1)) * TREE_CELL;
  const z = (cj + 0.15 + 0.7 * hash2(ci, cj, 2)) * TREE_CELL;
  const forest = 0.5 + 0.5 * Math.sin(x * 0.006 + 1) * Math.sin(z * 0.0055 + 2);
  if (hash2(ci, cj, 3) > 0.08 + 0.6 * forest) return null;
  const h = terrainHeight(x, z);
  if (h < 2.5 || h > 95) return null;
  if (Math.abs(terrainHeight(x + 5, z) - h) > 6 || Math.abs(terrainHeight(x, z + 5) - h) > 6) return null;
  return {
    x,
    z,
    h,
    scale: 0.8 + 0.9 * hash2(ci, cj, 4),
    stretch: 0.9 + 0.3 * hash2(ci, cj, 6),
    turn: hash2(ci, cj, 5) * Math.PI * 2,
    shade: 0.85 + 0.3 * hash2(ci, cj, 9),
    pine: hash2(ci, cj, 8) < 0.3,
    blossom: hash2(ci, cj, 10) > 0.72,
  };
}
