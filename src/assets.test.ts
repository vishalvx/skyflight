/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { beforeAll, describe, expect, it } from 'vitest';
import { SEASONS } from './rules/season';
import { CLOUD_COUNT, MODEL_CLOUD_MAX_LUMPS } from './world/sky';
import { TERRAIN_TRIANGLES } from './world/landscape';
import { CAP, MOUNTAIN_COUNT, SMALL_TRIANGLE_BUDGET, TREE_TRIANGLE_BUDGET, modelsFor, mountainsFor } from './world/nature';
import { ANIMALS } from './animals';

interface Entry {
  name: string;
  title: string;
  author: string;
  licence: string;
  page: string;
  url: string;
}

const root = join(import.meta.dirname, '..');
const manifest: Entry[] = JSON.parse(readFileSync(join(root, 'assets', 'models.json'), 'utf8'));
const textures: Array<Entry & { normal?: boolean }> = JSON.parse(readFileSync(join(root, 'assets', 'textures.json'), 'utf8'));
const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8');
const file = (name: string) => join(root, 'public', 'models', `${name}.glb`);

const triangles: Record<string, number> = {};

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const m of manifest) {
    const doc = await io.read(file(m.name));
    let n = 0;
    for (const mesh of doc.getRoot().listMeshes())
      for (const p of mesh.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION')!.getCount()) / 3;
    triangles[m.name] = n;
  }
});

// The brief: "a CREDITS file naming every model, author, link, licence".
describe('model credits', () => {
  it('names each shipped model with its author, link and licence in CREDITS.md', () => {
    for (const m of manifest) {
      const row = credits.split('\n').find((l: string) => l.includes(`public/models/${m.name}.glb`));
      expect(row, `${m.name} has a CREDITS.md row`).toBeDefined();
      expect(row).toContain(m.title);
      expect(row).toContain(m.author);
      expect(row).toContain(m.page);
      expect(row).toContain(m.licence.startsWith('CC0') ? 'CC0 1.0' : 'CC BY 3.0');
    }
  });

  it('names each shipped texture with its author, link and licence in CREDITS.md', () => {
    for (const t of textures) {
      const row = credits.split('\n').find((l: string) => l.includes(`public/textures/${t.name}-detail.webp`));
      expect(row, `${t.name} has a CREDITS.md row`).toBeDefined();
      expect(row).toContain(t.title);
      expect(row).toContain(t.author);
      expect(row).toContain(t.page);
      expect(row).toContain('CC0 1.0');
      statSync(join(root, 'public', 'textures', `${t.name}-detail.webp`));
      if (t.normal) statSync(join(root, 'public', 'textures', `${t.name}-normal.webp`));
    }
  });

  it('uses only licences that allow free use with the credit given', () => {
    for (const m of [...manifest, ...textures]) expect(['CC0 1.0', 'CC BY 3.0'], m.name).toContain(m.licence);
  });
});

// The brief: "≤15 MB total model download", "textures ≤1024".
describe('shipped models', () => {
  it('stay far under the 15 MB download budget even if every model is fetched', () => {
    const bytes = manifest.reduce((sum, m) => sum + statSync(file(m.name)).size, 0) + readdirSync(join(root, 'public', 'textures')).reduce((sum, f) => sum + statSync(join(root, 'public', 'textures', f)).size, 0);
    expect(bytes).toBeLessThan(15 * 1024 * 1024);
  });

  it('include every model the scene asks for', () => {
    const asked = new Set<string>([...ANIMALS.map((a) => a.model.file), ...SEASONS.flatMap((s) => [...mountainsFor(s), ...(['broad', 'pine', 'rock', 'bush', 'grass', 'flower'] as const).flatMap((k) => modelsFor(k, s))]), 'cloud', 'lilies']);
    const have = new Set(manifest.map((m) => m.name));
    for (const name of asked) expect(have.has(name), name).toBe(true);
  });
});

// The brief: "budgets ≤300k triangles in busiest view".
describe('triangle budget', () => {
  it('keeps the busiest possible view under 300,000 triangles', () => {
    const cloudTriangles = triangles['cloud']!;
    const largestBird = Math.max(...ANIMALS.map((a) => triangles[a.model.file]!));
    const worstMountains = MOUNTAIN_COUNT * Math.max(...manifest.filter((m) => m.name.startsWith('mountain-')).map((m) => triangles[m.name]!));
    const worst =
      TERRAIN_TRIANGLES +
      TREE_TRIANGLE_BUDGET +
      SMALL_TRIANGLE_BUDGET +
      CAP.lily * triangles['lilies']! +
      worstMountains +
      CLOUD_COUNT * MODEL_CLOUD_MAX_LUMPS * cloudTriangles +
      largestBird;
    expect(worst).toBeLessThan(300_000);
  });
});
