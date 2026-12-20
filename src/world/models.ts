import { Box3, BufferAttribute, BufferGeometry, Float32BufferAttribute, Material, Matrix4, Mesh, MeshLambertMaterial, type MeshStandardMaterial, type Object3D, type Texture, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Where the shrunk model files are served from; relative so the page also runs from a project page. */
export const MODEL_BASE = `${import.meta.env.BASE_URL}models/`;

let loader: GLTFLoader | undefined;
const pending = new Map<string, Promise<GLTF>>();

/** One loader with the meshopt decoder the shrunk files need. */
function gltfLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** Fetches a model once; later callers share the same parsed result. A failed fetch is forgotten so a retry can succeed. */
export function loadModel(name: string, first = false): Promise<GLTF> {
  let p = pending.get(name);
  if (!p) {
    const url = `${MODEL_BASE}${name}.glb`;
    p = first ? fetch(url, { priority: 'high' }).then(async (response) => {
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return gltfLoader().parseAsync(await response.arrayBuffer(), MODEL_BASE);
    }) : gltfLoader().loadAsync(url);
    p.catch(() => pending.delete(name));
    pending.set(name, p);
  }
  return p;
}

/** A static model flattened to parts that can be drawn many times: node transforms are baked into the geometry. */
export interface StaticModel {
  parts: Array<{ geometry: BufferGeometry; material: Material }>;
  /** Size of the baked, scaled model; its base sits on y = 0 and its middle on x = z = 0. */
  width: number;
  height: number;
  triangles: number;
}

/**
 * The model's glTF materials are physically based; a Lambert copy looks the same
 * under this scene's simple lights and costs a good deal less on integrated graphics.
 */
export function lambertFrom(m: Material): MeshLambertMaterial {
  const s = m as MeshStandardMaterial;
  const out = new MeshLambertMaterial({
    color: s.color,
    map: s.map as Texture | null,
    alphaTest: s.alphaTest,
    transparent: s.transparent && s.alphaTest === 0,
    opacity: s.opacity,
    side: s.side,
    vertexColors: s.vertexColors,
  });
  out.name = s.name;
  return out;
}

/**
 * Quantized files store positions and normals as normalised integers; writing a scaled
 * value back into one would clamp it, so attributes become floats before any transform.
 */
function withFloatAttributes(g: BufferGeometry): BufferGeometry {
  for (const [name, a] of Object.entries(g.attributes)) {
    const attr = a as BufferAttribute;
    if (attr.array instanceof Float32Array && !('isInterleavedBufferAttribute' in a)) continue;
    const out = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      out[i * attr.itemSize] = attr.getX(i);
      if (attr.itemSize > 1) out[i * attr.itemSize + 1] = attr.getY(i);
      if (attr.itemSize > 2) out[i * attr.itemSize + 2] = attr.getZ(i);
      if (attr.itemSize > 3) out[i * attr.itemSize + 3] = attr.getW(i);
    }
    g.setAttribute(name, new Float32BufferAttribute(out, attr.itemSize));
  }
  return g;
}

/** Bakes world transforms, scales the model to `targetHeight` metres and stands it on y = 0. */
export function flattenStatic(root: Object3D, targetHeight: number): StaticModel {
  root.updateMatrixWorld(true);
  const raw: Array<{ geometry: BufferGeometry; material: Material }> = [];
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const geometry = withFloatAttributes(mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    const material = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
    raw.push({ geometry, material });
  });
  const box = new Box3();
  for (const p of raw) box.union(p.geometry.boundingBox ?? (p.geometry.computeBoundingBox(), p.geometry.boundingBox!));
  const size = box.getSize(new Vector3());
  const k = targetHeight / Math.max(size.y, 1e-6);
  const place = new Matrix4()
    .makeScale(k, k, k)
    .multiply(new Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
  let triangles = 0;
  const parts = raw.map((p) => {
    p.geometry.applyMatrix4(place);
    p.geometry.computeBoundingSphere();
    triangles += (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position!.count) / 3;
    return { geometry: p.geometry, material: lambertFrom(p.material) };
  });
  return { parts, width: Math.max(size.x, size.z) * k, height: targetHeight, triangles };
}

export type { GLTF };
