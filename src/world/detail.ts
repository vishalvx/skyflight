import { NoColorSpace, RepeatWrapping, type Texture, TextureLoader, type MeshLambertMaterial } from 'three';

const TEXTURE_BASE = `${import.meta.env.BASE_URL}textures/`;

/**
 * Average brightness of the grain pictures, written by scripts/build-textures.mjs. Dividing by it
 * brings the grain to an average of 1, so it adds fine light and dark without changing the season colours.
 */
export const DETAIL_MEAN = 0.6;

const loader = new TextureLoader();
const cache = new Map<string, Texture>();

/** A tiling picture from public/textures; it fills in once downloaded. */
export function loadTexture(file: string): Texture {
  let t = cache.get(file);
  if (t) return t;
  t = loader.load(`${TEXTURE_BASE}${file}`);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = NoColorSpace;
  cache.set(file, t);
  return t;
}

/**
 * Adds rock grain to a mountain: the grain picture is projected from three sides and multiplied into the
 * colour. It is laid in the model's own space, not the world's, because the ring of mountains moves with the
 * camera and a world-fixed pattern would crawl across them.
 */
export function addRockGrain(material: MeshLambertMaterial, grain: Texture, metresPerTile: number): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grain };
    shader.uniforms.uTile = { value: 1 / metresPerTile };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainPos;\nvarying vec3 vGrainNormal;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vec4 grainLocal = vec4(transformed, 1.0);
        vec3 grainNormal = objectNormal;
        #ifdef USE_INSTANCING
          grainLocal = instanceMatrix * grainLocal;
          grainNormal = mat3(instanceMatrix) * grainNormal;
          grainLocal.xyz -= instanceMatrix[3].xyz;
        #endif
        vGrainPos = grainLocal.xyz;
        vGrainNormal = grainNormal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nuniform float uTile;\nvarying vec3 vGrainPos;\nvarying vec3 vGrainNormal;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec3 gw = pow(abs(normalize(vGrainNormal)), vec3(4.0));
        gw /= gw.x + gw.y + gw.z;
        vec3 gp = vGrainPos * uTile;
        float grain = texture2D(uGrain, gp.zy).r * gw.x + texture2D(uGrain, gp.xz).r * gw.y + texture2D(uGrain, gp.xy).r * gw.z;
        diffuseColor.rgb *= grain / ${DETAIL_MEAN.toFixed(2)};`,
      );
  };
  material.needsUpdate = true;
}
