# Credits

Skyflight draws its birds, trees, rocks, plants, mountains, clouds and water lilies from free 3D models by other people. Every model below is hosted on [Poly Pizza](https://poly.pizza), where the author published it under the licence named here.

- **CC0 1.0** (public domain dedication, <https://creativecommons.org/publicdomain/zero/1.0/>): no credit is required; it is given anyway.
- **CC BY 3.0** (<https://creativecommons.org/licenses/by/3.0/>): used with credit to the author, as listed.

Changes made to every model for this project: the file was shrunk with [glTF-Transform](https://gltf-transform.dev) (textures resized to at most 1024 px and stored as WebP, geometry quantized and meshopt-compressed). Some trees were also reduced to fewer triangles. The scenery models are scaled, tinted by season and drawn many times in the scene. Run `npm run models` to rebuild the files in `public/models` from `assets/models.json`.

## Birds

Skyflight repaints the hawk’s existing color map and adds feather and iris paint to the eagle and parrot’s original moving surfaces. Their flight clips are retained; the eagle and parrot gain an additive head turn for the held Front view. `scripts/paint-birds.mjs` reproduces the paint and head targets from the original models.

| Model | Author | Source | Licence | File |
| --- | --- | --- | --- | --- |
| Hawk Lp Rigged | [Sherkiz](https://poly.pizza/u/Sherkiz) | <https://poly.pizza/m/RkN6MEbP6g> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/bird-hawk.glb` |
| Flying Eagle | [Google Data Arts Team](https://poly.pizza/u/Google%20Data%20Arts%20Team) | <https://poly.pizza/m/Ug45M2A4Vv> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/bird-eagle.glb` |
| Flying Parrot | [Google Data Arts Team](https://poly.pizza/u/Google%20Data%20Arts%20Team) | <https://poly.pizza/m/3wCiMpao0L> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/bird-parrot.glb` |

## Trees

| Model | Author | Source | Licence | File |
| --- | --- | --- | --- | --- |
| Tree | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/qZtx0AHhcy> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-broadleaf.glb` |
| Tree | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/QVOop92WmG> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-broadleaf-b.glb` |
| Autumn Tree | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/2lRubrT6Na> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-autumn.glb` |
| Pine | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/igSu0cPoBz> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-pine.glb` |
| Pine | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/79gmlLnweB> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-pine-b.glb` |
| Dead Tree | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/oM95bD8buf> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-bare.glb` |
| Dead Tree | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/Mcd2zYqyww> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/tree-bare-b.glb` |

## Rocks, bushes, grass and flowers

| Model | Author | Source | Licence | File |
| --- | --- | --- | --- | --- |
| Rock | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/RtLRqYjfMs> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/rock-a.glb` |
| Rocks | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/Gl3pcrdnpW> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/rock-b.glb` |
| Rock Snow | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/eZRzCg5BcR> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/rock-snow.glb` |
| Bush | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/ooG6CkLyE8> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/bush.glb` |
| Bush with Flowers | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/U1ymDy8tbY> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/bush-flowers.glb` |
| Tall Grass | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/JSIYtscPmP> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/grass-tall.glb` |
| Grass | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/UGTOzcO3P2> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/grass-tuft.glb` |
| Flower Group | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/hfPzQAedOe> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/flowers.glb` |

## Mountains, clouds and water lilies

| Model | Author | Source | Licence | File |
| --- | --- | --- | --- | --- |
| Mountains | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/w9VBrh7Nz0> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/mountain-a.glb` |
| Mountain Group | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/a52gSEEq8X> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/mountain-b.glb` |
| Mountain | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/XY4ej3Zg3I> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/mountain-c.glb` |
| Mountain | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/7HYR2s9JVi> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/mountain-d.glb` |
| Snow-capped Mountain | [Chris Tarello](https://poly.pizza/u/Chris%20Tarello) | <https://poly.pizza/m/7aBeXzU1q-x> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/mountain-snow-a.glb` |
| Mountain with Snow | [Matthew Creighton](https://poly.pizza/u/Matthew%20Creighton) | <https://poly.pizza/m/0VBAQNbpNcl> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/mountain-snow-b.glb` |
| Cloud | [Quaternius](https://poly.pizza/u/Quaternius) | <https://poly.pizza/m/KdFNOVn1Gf> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/models/cloud.glb` |
| Water lilies | [Poly by Google](https://poly.pizza/u/Poly%20by%20Google) | <https://poly.pizza/m/birD7XV2A44> | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | `public/models/lilies.glb` |

## Ground and rock textures

Photographed surfaces from [Poly Haven](https://polyhaven.com), used as a fine grain (and, for the ground, a relief map) on top of the hills and mountains. `npm run textures` rebuilds `public/textures` from `assets/textures.json`: the ground grain is 768 px, the ground relief is 672 px and distant rock grain is 640 px. All three are stored as WebP.

| Texture | Author | Source | Licence | Files |
| --- | --- | --- | --- | --- |
| Aerial Grass Rock | [Rob Tuytel](https://polyhaven.com/all?a=Rob%20Tuytel) | <https://polyhaven.com/a/aerial_grass_rock> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/textures/ground-detail.webp`, `public/textures/ground-normal.webp` |
| Aerial Rocks 02 | [Rob Tuytel](https://polyhaven.com/all?a=Rob%20Tuytel) | <https://polyhaven.com/a/aerial_rocks_02> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | `public/textures/rock-detail.webp` |

## Software

[three.js](https://threejs.org) (MIT) draws the scene and loads the models, including its meshopt decoder from [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT). [glTF-Transform](https://gltf-transform.dev) (MIT) and [sharp](https://sharp.pixelplumbing.com) (Apache-2.0) are used only to prepare the model files at build time.

The sound of the air (wind, wing beats, leaf rustle, bird calls) and the music are made live in the page with Web Audio; there are no recordings.
