// Dev tool: downloads the models listed in assets/models.json and shrinks each
// into public/models/<name>.glb with glTF-Transform (textures resized to at most
// 1024 px and stored as WebP, geometry compressed with meshopt).
//
//   npm run models            fetch what is missing, then rebuild every file
//   npm run models -- hawk    rebuild only the named models
//
// Downloads are cached in .model-cache/, which is not committed.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { paintBird } from './paint-birds.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = process.env.SKYFLIGHT_ASSET_CACHE || join(root, '.model-cache');
const out = join(root, 'public', 'models');
const manifest = JSON.parse(await readFile(join(root, 'assets', 'models.json'), 'utf8'));
const only = new Set(process.argv.slice(2));

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
await mkdir(cache, { recursive: true });
await mkdir(out, { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

let total = 0;
for (const m of manifest) {
  if (only.size && !only.has(m.name)) continue;
  const raw = join(cache, `${m.name}.glb`);
  if (!existsSync(raw)) {
    const res = await fetch(m.url);
    if (!res.ok) throw new Error(`${m.name}: download failed (${res.status})`);
    await writeFile(raw, Buffer.from(await res.arrayBuffer()));
  }
  const doc = await io.read(raw);
  await paintBird(doc, m.name);
  const animated = doc.getRoot().listAnimations().length > 0;
  const steps = [dedup(), prune()];
  // Simplifying a skinned or morphing mesh would break its animation, so only static models are reduced.
  if (m.simplify && !animated) steps.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: m.simplify, error: 0.02 }));
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await doc.transform(...steps);
  const file = join(out, `${m.name}.glb`);
  const bytes = await io.writeBinary(doc);
  await writeFile(file, bytes);
  total += bytes.byteLength;
  console.log(`${m.name.padEnd(18)} ${(bytes.byteLength / 1024).toFixed(0).padStart(6)} KB`);
}
console.log(`written ${(total / 1048576).toFixed(2)} MB`);
