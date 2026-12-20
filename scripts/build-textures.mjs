// Dev tool: downloads the CC0 ground and rock textures listed in assets/textures.json from
// Poly Haven and writes public/textures/<name>-detail.webp (grey grain whose average is
// DETAIL_MEAN, so it darkens and lightens the season colours without recolouring them) and
// <name>-normal.webp (a reduced normal map, for entries marked "normal").
//
//   npm run textures
//
// Downloads are cached in .model-cache/, which is not committed.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** Keep equal to DETAIL_MEAN in src/world/detail.ts, which scales the grain back up to an average of 1. */
const DETAIL_MEAN = 0.6;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = process.env.SKYFLIGHT_ASSET_CACHE || join(root, '.model-cache');
const out = join(root, 'public', 'textures');
const manifest = JSON.parse(await readFile(join(root, 'assets', 'textures.json'), 'utf8'));
await mkdir(cache, { recursive: true });
await mkdir(out, { recursive: true });

async function fetched(file, url) {
  const path = join(cache, file);
  if (!existsSync(path)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${file}: download failed (${res.status})`);
    await writeFile(path, Buffer.from(await res.arrayBuffer()));
  }
  return path;
}

for (const t of manifest) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${t.id}`)).json();
  const diff = await fetched(`${t.id}-diff.jpg`, files.Diffuse['1k'].jpg.url);

  const { data, info } = await sharp(diff).resize(t.size, t.size).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const v of data) sum += v;
  const k = (DETAIL_MEAN * 255) / (sum / data.length);
  const scaled = Buffer.from(data.map((v) => Math.min(255, Math.round(v * k))));
  await sharp(scaled, { raw: { width: info.width, height: info.height, channels: 1 } }).webp({ quality: t.quality }).toFile(join(out, `${t.name}-detail.webp`));
  if (t.normal) {
    const nor = await fetched(`${t.id}-nor.jpg`, files.nor_gl['1k'].jpg.url);
    await sharp(nor).resize(t.normal.size, t.normal.size).webp({ quality: t.normal.quality }).toFile(join(out, `${t.name}-normal.webp`));
  }
  console.log(t.name);
}
