import {
  AmbientLight,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshLambertMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { Season } from '../rules/season';
import { addRockGrain, loadTexture } from './detail';
import { flattenStatic, loadModel, type StaticModel } from './models';
import { hash2, terrainHeight, WATER_LEVEL } from './terrain';

/** How a model is scaled: `height` fits its height, `width` its widest side, both in metres. */
interface Spec {
  fit: 'height' | 'width';
  size: number;
}

const SPECS: Record<string, Spec> = {
  'tree-broadleaf': { fit: 'height', size: 15 },
  'tree-broadleaf-b': { fit: 'height', size: 14 },
  'tree-autumn': { fit: 'height', size: 14 },
  'tree-bare': { fit: 'height', size: 15 },
  'tree-bare-b': { fit: 'height', size: 14 },
  'tree-pine': { fit: 'height', size: 19 },
  'tree-pine-b': { fit: 'height', size: 21 },
  'rock-a': { fit: 'height', size: 3.4 },
  'rock-b': { fit: 'height', size: 2.2 },
  'rock-snow': { fit: 'height', size: 3.2 },
  bush: { fit: 'height', size: 2.2 },
  'bush-flowers': { fit: 'height', size: 2.2 },
  'grass-tall': { fit: 'height', size: 1.7 },
  'grass-tuft': { fit: 'height', size: 0.9 },
  flowers: { fit: 'height', size: 1.4 },
  lilies: { fit: 'width', size: 7 },
  'mountain-a': { fit: 'height', size: 360 },
  'mountain-b': { fit: 'height', size: 400 },
  'mountain-c': { fit: 'height', size: 470 },
  'mountain-d': { fit: 'height', size: 420 },
  'mountain-snow-a': { fit: 'height', size: 520 },
  'mountain-snow-b': { fit: 'height', size: 330 },
};

export type Kind = 'broad' | 'pine' | 'rock' | 'bush' | 'grass' | 'flower';

/** Which model files draw each kind of plant or rock in each season. An empty list leaves that kind out of the season. */
const SETS: Record<Kind, Record<Season, readonly string[]>> = {
  broad: {
    spring: ['tree-broadleaf', 'tree-broadleaf-b'],
    summer: ['tree-broadleaf', 'tree-broadleaf-b'],
    autumn: ['tree-autumn'],
    winter: ['tree-bare', 'tree-bare-b'],
  },
  pine: { spring: ['tree-pine', 'tree-pine-b'], summer: ['tree-pine', 'tree-pine-b'], autumn: ['tree-pine', 'tree-pine-b'], winter: ['tree-pine', 'tree-pine-b'] },
  rock: { spring: ['rock-a', 'rock-b'], summer: ['rock-a', 'rock-b'], autumn: ['rock-a', 'rock-b'], winter: ['rock-snow', 'rock-b'] },
  bush: { spring: ['bush-flowers', 'bush'], summer: ['bush-flowers', 'bush'], autumn: ['bush'], winter: ['bush'] },
  grass: { spring: ['grass-tall', 'grass-tuft'], summer: ['grass-tall', 'grass-tuft'], autumn: ['grass-tuft'], winter: [] },
  flower: { spring: ['flowers'], summer: ['flowers'], autumn: [], winter: [] },
};

/** The model files that draw a kind in a season; empty when that kind is left out of the season. */
export function modelsFor(kind: Kind, season: Season): readonly string[] {
  return SETS[kind][season];
}

/** The ring of mountains is rocky except in winter, when snowy peaks replace it. */
export function mountainsFor(season: Season): readonly string[] {
  return MOUNTAINS[season === 'winter' ? 'snowy' : 'rocky'];
}

const MOUNTAINS: Record<'rocky' | 'snowy', readonly string[]> = {
  rocky: ['mountain-a', 'mountain-b', 'mountain-c', 'mountain-d'],
  snowy: ['mountain-snow-a', 'mountain-snow-b'],
};

/** Full models are drawn this near; farther trees are camera-facing cards. */
export const FULL_MODEL_RADIUS = 300;
const TREE_CELL = 34;
const TREE_RADIUS_CELLS = 21;
const SMALL_CELL = 11;
const SMALL_RADIUS_CELLS = 14;
const LILY_CELL = 38;
const LILY_RADIUS_CELLS = 8;
export const MOUNTAIN_COUNT = 8;
const MOUNTAIN_RADIUS = 800;

/** Most instances of each kind drawn at once; the nearest win. These keep the busiest view under the triangle budget. */
const FULL_TREES = 44;
/**
 * Triangles the full-model trees and the small things may use at once. With the ground, clouds,
 * mountains and the bird they keep the busiest view under 300,000 triangles whatever the mix of models.
 */
export const TREE_TRIANGLE_BUDGET = 120_000;
export const SMALL_TRIANGLE_BUDGET = 62_000;
const CARD_TREES = 520;
export const CAP: Record<'rock' | 'bush' | 'grass' | 'flower' | 'lily', number> = { rock: 18, bush: 24, grass: 50, flower: 24, lily: 10 };

const up = new Vector3(0, 1, 0);

/** One model drawn as many instances; its parts (trunk, leaves, ...) share each instance's transform. */
class Pool {
  readonly meshes: InstancedMesh[] = [];
  count = 0;
  readonly reveal = { value: 0 };

  constructor(
    readonly model: StaticModel,
    capacity: number,
    parent: Group,
    rising = false,
  ) {
    for (const p of model.parts) {
      const m = new InstancedMesh(p.geometry, p.material, capacity);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      if (rising) {
        // Reveal at the model's grounded origin without blending or rewriting the instance buffers.
        p.material.onBeforeCompile = (shader) => {
          shader.uniforms.uReveal = this.reveal;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uReveal;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(0.0, 1.0, uReveal);');
        };
      }
      this.meshes.push(m);
      parent.add(m);
    }
  }

  begin(): void {
    this.count = 0;
  }

  add(matrix: Matrix4, tint: Color): void {
    for (const m of this.meshes) {
      if (this.count >= m.instanceMatrix.count) return;
      m.setMatrixAt(this.count, matrix);
      m.setColorAt(this.count, tint);
    }
    this.count++;
  }

  end(): void {
    for (const m of this.meshes) {
      m.count = this.count;
      m.visible = this.count > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/** Camera-facing cards that stand upright and turn about the vertical axis to face the camera. */
function cardMaterial(map: WebGLRenderTarget['texture']): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ map, alphaTest: 0.4, side: DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
      vec3 cardOrigin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      vec2 cardSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      vec3 camRight = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
      vec3 cardWorld = cardOrigin + camRight * transformed.x * cardSize.x + vec3(0.0, transformed.y * cardSize.y, 0.0);
      vec4 mvPosition = viewMatrix * vec4(cardWorld, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return m;
}

/** Draws the model once from the side into a small transparent picture, for the cards used beyond the full-model radius. */
function bakeCard(renderer: WebGLRenderer, model: StaticModel): { texture: WebGLRenderTarget['texture']; side: number } {
  const side = Math.max(model.width, model.height);
  const rt = new WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, samples: 4 });
  const scene = new Scene();
  const meshes = model.parts.map((p) => new Mesh(p.geometry, p.material));
  const sun = new DirectionalLight(0xffffff, 2.4);
  sun.position.set(2, 3, 4);
  scene.add(...meshes, new AmbientLight(0xffffff, 1.6), sun);
  const cam = new OrthographicCamera(-side / 2, side / 2, side, 0, 0.1, 400);
  cam.position.set(0, 0, 100);
  const prevTarget = renderer.getRenderTarget();
  const prevColor = new Color();
  renderer.getClearColor(prevColor);
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  return { texture: rt.texture, side };
}

interface Site {
  x: number;
  z: number;
  h: number;
  dist: number;
  scale: number;
  turn: number;
  shade: number;
  pick: number;
  kind: Kind;
}

/** The tree standing in a grid cell, if any; the same cell always gives the same answer. */
function treeSite(ci: number, cj: number, camX: number, camZ: number): Site | null {
  const x = (ci + 0.15 + 0.7 * hash2(ci, cj, 1)) * TREE_CELL;
  const z = (cj + 0.15 + 0.7 * hash2(ci, cj, 2)) * TREE_CELL;
  // Woods and clearings: two scales of noise make dense stands with open meadows between, as real trees grow, not an even sprinkle.
  const woods = 0.5 + 0.5 * Math.sin(x * 0.006 + 1) * Math.sin(z * 0.0055 + 2) + 0.18 * Math.sin(x * 0.021 + 4) * Math.sin(z * 0.019 + 1);
  const forest = Math.min(1, Math.max(0, (woods - 0.4) / 0.35));
  if (hash2(ci, cj, 3) > 0.025 + 0.8 * forest) return null;
  const h = terrainHeight(x, z);
  if (h < 2.5 || h > 95) return null;
  const dx = terrainHeight(x + 5, z) - h;
  const dz = terrainHeight(x, z + 5) - h;
  if (Math.abs(dx) > 6 || Math.abs(dz) > 6) return null;
  return {
    x,
    z,
    h,
    dist: Math.hypot(x - camX, z - camZ),
    scale: 0.8 + 0.7 * hash2(ci, cj, 4),
    turn: hash2(ci, cj, 5) * Math.PI * 2,
    shade: 0.82 + 0.32 * hash2(ci, cj, 9) + (dx - dz) * 0.015,
    pick: hash2(ci, cj, 11),
    kind: hash2(ci, cj, 8) < 0.3 ? 'pine' : 'broad',
  };
}

/** Rocks, bushes, grass and flowers in a finer grid; meadows get more grass and flowers, stony ground more rocks. */
function smallSite(ci: number, cj: number, camX: number, camZ: number): Site | null {
  const x = (ci + 0.1 + 0.8 * hash2(ci, cj, 31)) * SMALL_CELL;
  const z = (cj + 0.1 + 0.8 * hash2(ci, cj, 32)) * SMALL_CELL;
  const h = terrainHeight(x, z);
  if (h < 2.5 || h > 110) return null;
  const meadow = 0.5 + 0.5 * Math.sin(x * 0.011 + 3) * Math.sin(z * 0.012 + 1);
  const r = hash2(ci, cj, 33);
  let kind: Kind;
  if (r < 0.035 + 0.05 * (h / 110)) kind = 'rock';
  else if (r < 0.1 + 0.05 * meadow) kind = 'bush';
  else if (r < 0.3 + 0.35 * meadow) kind = 'grass';
  else if (r < 0.36 + 0.22 * meadow) kind = 'flower';
  else return null;
  return {
    x,
    z,
    h,
    dist: Math.hypot(x - camX, z - camZ),
    scale: 0.7 + 0.8 * hash2(ci, cj, 34),
    turn: hash2(ci, cj, 35) * Math.PI * 2,
    shade: 0.88 + 0.24 * hash2(ci, cj, 36),
    pick: hash2(ci, cj, 37),
    kind,
  };
}

const m4 = new Matrix4();
const q4 = new Quaternion();
const p3 = new Vector3();
const s3 = new Vector3();

function place(x: number, y: number, z: number, turn: number, sx: number, sy = sx, sz = sx): Matrix4 {
  q4.setFromAxisAngle(up, turn);
  return m4.compose(p3.set(x, y, z), q4, s3.set(sx, sy, sz));
}

/** Season colour of a model's instances, multiplied into its textures. */
const tint = new Color();
const FROST = new Color(0.86, 0.92, 1);
const SPRING_LEAF = new Color(1.12, 1.12, 0.86);
function tintFor(file: string, season: Season, shade: number): Color {
  const warmth = file.startsWith('tree-') ? (shade - 0.94) * 0.28 : 0;
  tint.setRGB(shade + warmth, shade, shade - warmth);
  if (season === 'winter' && file.startsWith('tree-pine')) tint.lerp(FROST, 0.55);
  else if (season === 'winter' && file === 'bush') tint.lerp(FROST, 0.6);
  else if (season === 'spring' && file.startsWith('tree-broadleaf')) tint.multiply(SPRING_LEAF);
  return tint;
}

/**
 * Trees, rocks, bushes, grass, flowers, lilies and the ring of mountains. Every model is
 * fetched on first need only; the world draws without a model until it arrives.
 */
export class Nature {
  readonly group = new Group();
  private readonly near = new Group();
  private readonly cards = new Group();
  private readonly ring = new Group();
  private readonly models = new Map<string, StaticModel>();
  private readonly loading = new Set<string>();
  private readonly pools = new Map<string, Pool>();
  private readonly rising = new Set<Pool>();
  private smallDelay = 0;
  private showSmall = false;
  private readonly cardPools = new Map<string, { mesh: InstancedMesh; side: number; count: number }>();
  private readonly mountainPools = new Map<string, Pool>();
  private season: Season = 'summer';
  private light = 1;
  private cellX = Number.NaN;
  private cellZ = Number.NaN;
  private dirty = true;
  private mountainsFor: 'rocky' | 'snowy' | null = null;
  /** Instances drawn at the last rebuild, by group, for the budget readout. */
  readonly stats = { full: 0, cards: 0, small: 0 };

  constructor(private readonly renderer: WebGLRenderer) {
    this.ring.frustumCulled = false;
    this.group.add(this.near, this.cards, this.ring);
  }

  setSeason(season: Season): void {
    if (season === this.season) return;
    this.season = season;
    this.dirty = true;
  }

  /** Brightness of the cards, which have their light baked in: 0 at night, 1 in full daylight. */
  setLight(level: number): void {
    this.light = level;
    const k = 0.28 + 0.72 * level;
    for (const c of this.cardPools.values()) (c.mesh.material as MeshBasicMaterial).color.setScalar(k);
  }

  private need(file: string): StaticModel | undefined {
    const have = this.models.get(file);
    if (have) return have;
    if (!this.loading.has(file)) {
      this.loading.add(file);
      void loadModel(file)
        .then((gltf) => {
          const spec = SPECS[file]!;
          const model = flattenStatic(gltf.scene, spec.fit === 'height' ? spec.size : 1);
          if (spec.fit === 'width') return this.store(file, rescaleToWidth(model, spec.size));
          this.store(file, model);
        })
        .catch(() => this.loading.delete(file));
    }
    return undefined;
  }

  private store(file: string, model: StaticModel): void {
    this.models.set(file, model);
    this.dirty = true;
  }

  private pool(file: string, capacity: number, into: Group, rising = false): Pool | undefined {
    let p = this.pools.get(file);
    if (p) return p;
    const model = this.need(file);
    if (!model) return undefined;
    p = new Pool(model, capacity, into, rising);
    this.pools.set(file, p);
    if (rising) this.rising.add(p);
    return p;
  }

  private cardPool(file: string): { mesh: InstancedMesh; side: number; count: number } | undefined {
    let c = this.cardPools.get(file);
    if (c) return c;
    const model = this.models.get(file);
    if (!model) return undefined;
    const baked = bakeCard(this.renderer, model);
    const mat = cardMaterial(baked.texture);
    mat.color.setScalar(0.28 + 0.72 * this.light);
    const mesh = new InstancedMesh(new PlaneGeometry(1, 1).translate(0, 0.5, 0), mat, CARD_TREES);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.cards.add(mesh);
    c = { mesh, side: baked.side, count: 0 };
    this.cardPools.set(file, c);
    return c;
  }

  update(x: number, z: number, dt: number, birdReady: boolean): void {
    if (!this.showSmall) {
      this.smallDelay += dt;
      // A failed or slow bird download must not leave the ground bare.
      if ((birdReady && this.smallDelay > 0.1) || this.smallDelay > 0.5) {
        this.showSmall = true;
        this.dirty = true;
      }
    }
    for (const pool of this.rising) {
      pool.reveal.value = Math.min(1, pool.reveal.value + dt / 0.4);
      if (pool.reveal.value === 1) this.rising.delete(pool);
    }
    this.ring.position.set(x, 0, z);
    const cx = Math.round(x / TREE_CELL);
    const cz = Math.round(z / TREE_CELL);
    if (cx === this.cellX && cz === this.cellZ && !this.dirty) return;
    this.cellX = cx;
    this.cellZ = cz;
    this.dirty = false;
    this.rebuild(x, z);
  }

  private rebuild(camX: number, camZ: number): void {
    const season = this.season;
    for (const p of this.pools.values()) p.begin();
    for (const c of this.cardPools.values()) c.count = 0;
    this.stats.full = this.stats.cards = this.stats.small = 0;

    // Trees: the nearest ones as full models, the rest out to the edge of the world as cards.
    const tx = Math.round(camX / TREE_CELL);
    const tz = Math.round(camZ / TREE_CELL);
    const trees: Site[] = [];
    for (let j = -TREE_RADIUS_CELLS; j <= TREE_RADIUS_CELLS; j++) {
      for (let i = -TREE_RADIUS_CELLS; i <= TREE_RADIUS_CELLS; i++) {
        if (i * i + j * j > TREE_RADIUS_CELLS * TREE_RADIUS_CELLS) continue;
        const s = treeSite(tx + i, tz + j, camX, camZ);
        if (s) trees.push(s);
      }
    }
    trees.sort((a, b) => a.dist - b.dist);
    let full = 0;
    let treeTriangles = 0;
    for (const t of trees) {
      const files = SETS[t.kind][season];
      const file = files[Math.min(files.length - 1, Math.floor(t.pick * files.length))]!;
      const colour = tintFor(file, season, t.shade);
      const model = this.models.get(file);
      if (full < FULL_TREES && t.dist <= FULL_MODEL_RADIUS && (!model || treeTriangles + model.triangles <= TREE_TRIANGLE_BUDGET)) {
        const pool = this.pool(file, FULL_TREES, this.near);
        if (pool) {
          pool.add(place(t.x, t.h - 0.2, t.z, t.turn, t.scale), colour);
          treeTriangles += pool.model.triangles;
          full++;
        }
      } else {
        const card = this.cardPool(file);
        if (card && card.count < CARD_TREES) {
          const h = card.side * t.scale;
          card.mesh.setMatrixAt(card.count, place(t.x, t.h - 0.2, t.z, 0, h, h, 1));
          card.mesh.setColorAt(card.count, colour);
          card.count++;
          this.stats.cards++;
        }
      }
    }
    this.stats.full = full;
    // Models still loading are asked for now, so the cards and instances appear as soon as they arrive.
    for (const kind of ['broad', 'pine'] as const) for (const f of SETS[kind][season]) this.need(f);

    if (this.showSmall) {
      this.buildSmall(season, camX, camZ);
      this.placeLilies(camX, camZ);
    }
    for (const p of this.pools.values()) p.end();
    for (const c of this.cardPools.values()) {
      c.mesh.count = c.count;
      c.mesh.visible = c.count > 0;
      c.mesh.instanceMatrix.needsUpdate = true;
      if (c.mesh.instanceColor) c.mesh.instanceColor.needsUpdate = true;
    }
    this.buildMountains();
  }

  private buildSmall(season: Season, camX: number, camZ: number): void {
    const sx = Math.round(camX / SMALL_CELL);
    const sz = Math.round(camZ / SMALL_CELL);
    const small: Site[] = [];
    for (let j = -SMALL_RADIUS_CELLS; j <= SMALL_RADIUS_CELLS; j++) {
      for (let i = -SMALL_RADIUS_CELLS; i <= SMALL_RADIUS_CELLS; i++) {
        if (i * i + j * j > SMALL_RADIUS_CELLS * SMALL_RADIUS_CELLS) continue;
        const s = smallSite(sx + i, sz + j, camX, camZ);
        if (s) small.push(s);
      }
    }
    small.sort((a, b) => a.dist - b.dist);
    const used = { rock: 0, bush: 0, grass: 0, flower: 0 };
    let smallTriangles = 0;
    for (const s of small) {
      if (s.kind === 'broad' || s.kind === 'pine') continue;
      if (used[s.kind] >= CAP[s.kind]) continue;
      const files = SETS[s.kind][season];
      if (files.length === 0) continue;
      const file = files[Math.min(files.length - 1, Math.floor(s.pick * files.length))]!;
      const pool = this.pool(file, CAP[s.kind], this.near, true);
      if (!pool || smallTriangles + pool.model.triangles > SMALL_TRIANGLE_BUDGET) continue;
      pool.add(place(s.x, s.h - 0.05, s.z, s.turn, s.scale), tintFor(file, season, s.shade));
      smallTriangles += pool.model.triangles;
      used[s.kind]++;
      this.stats.small++;
    }
    for (const kind of ['rock', 'bush', 'grass', 'flower'] as const) for (const f of SETS[kind][season]) this.need(f);
  }

  private placeLilies(camX: number, camZ: number): void {
    // Ponds are ice in winter, so no pads float on them.
    if (this.season === 'winter') return;
    const pool = this.pool('lilies', CAP.lily, this.near, true);
    if (!pool) return;
    const lx = Math.round(camX / LILY_CELL);
    const lz = Math.round(camZ / LILY_CELL);
    const found: Array<{ x: number; z: number; d: number; turn: number; scale: number }> = [];
    for (let j = -LILY_RADIUS_CELLS; j <= LILY_RADIUS_CELLS; j++) {
      for (let i = -LILY_RADIUS_CELLS; i <= LILY_RADIUS_CELLS; i++) {
        const ci = lx + i;
        const cj = lz + j;
        if (hash2(ci, cj, 41) > 0.55) continue;
        const x = (ci + 0.2 + 0.6 * hash2(ci, cj, 42)) * LILY_CELL;
        const z = (cj + 0.2 + 0.6 * hash2(ci, cj, 43)) * LILY_CELL;
        // Only over water deep enough that a pad does not sit on a muddy shore.
        if (terrainHeight(x, z) > -4) continue;
        found.push({ x, z, d: Math.hypot(x - camX, z - camZ), turn: hash2(ci, cj, 44) * Math.PI * 2, scale: 0.8 + 0.8 * hash2(ci, cj, 45) });
      }
    }
    found.sort((a, b) => a.d - b.d);
    for (const f of found.slice(0, CAP.lily)) {
      pool.add(place(f.x, WATER_LEVEL + 0.12, f.z, f.turn, f.scale), tintFor('lilies', this.season, 1));
      this.stats.small++;
    }
  }

  /** One ring of copies at the edge of the fog; they follow the camera, so they always stand on the horizon. */
  private buildMountains(): void {
    const set = this.season === 'winter' ? 'snowy' : 'rocky';
    const files = mountainsFor(this.season);
    const models = files.map((f) => this.need(f));
    if (models.some((m) => !m)) return;
    if (this.mountainsFor === set) return;
    this.mountainsFor = set;
    for (const p of this.mountainPools.values()) {
      p.begin();
      p.end();
    }
    files.forEach((f, k) => {
      let p = this.mountainPools.get(f);
      if (!p) {
        p = new Pool(this.models.get(f)!, MOUNTAIN_COUNT, this.ring);
        for (const m of p.meshes) addRockGrain(m.material as MeshLambertMaterial, loadTexture('rock-detail.webp'), 60);
        this.mountainPools.set(f, p);
      }
      p.begin();
      for (let n = k; n < MOUNTAIN_COUNT; n += files.length) {
        const a = (n / MOUNTAIN_COUNT) * Math.PI * 2 + 0.3 * hash2(n, 7, 50);
        const r = MOUNTAIN_RADIUS * (0.95 + 0.15 * hash2(n, 8, 50));
        const s = 0.8 + 0.6 * hash2(n, 9, 50);
        // Bases are sunk so the flat skirt every model stands on is buried in the fogged ground.
        p.add(place(Math.cos(a) * r, 20 - 0.14 * s * p.model.height, Math.sin(a) * r, hash2(n, 10, 50) * Math.PI * 2, s), tintFor(f, this.season, 1));
      }
      p.end();
    });
  }
}

/** Lilies fit by width: the model is first flattened at unit height, then scaled so its widest side is `width`. */
function rescaleToWidth(model: StaticModel, width: number): StaticModel {
  const k = width / Math.max(model.width, 1e-6);
  for (const p of model.parts) {
    p.geometry.scale(k, k, k);
    p.geometry.computeBoundingSphere();
  }
  return { ...model, width: model.width * k, height: model.height * k };
}
