import { DoubleSide, AnimationAction, AnimationClip, AnimationMixer, Box3, Group, LoopRepeat, MathUtils, type Material, type Mesh, MeshLambertMaterial, type Object3D, Vector3 } from 'three';
import type { AnimalDef } from '../animals';
import { MAX_PITCH } from '../flight';
import { flappingAmount } from './birdModel';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadModel } from './models';

export interface WingMotion {
  /** 0 holds the glide pose, 1 plays the flap clip. */
  flap: number;
  /** Playback speed of the flap clip, 1 being the clip as authored. */
  rate: number;
}

/** Pitch at which a dive is fully a glide, as a fraction of the steepest pitch. */
const DIVE_GLIDE_FULL = 0.5;
const DIVE_GLIDE_START = 0.12;

/**
 * How the wings should move: the flap speeds up while climbing, and a dive folds the
 * flapping into the held glide pose. `pitch` is the bird's pitch in radians; `effort` is 1 while the climb key is held.
 */
export function wingMotion(def: AnimalDef, time: number, pitch: number, effort: number): WingMotion {
  const k = MathUtils.clamp(pitch / MAX_PITCH, -1, 1);
  const climb = Math.max(0, k);
  const dive = MathUtils.smoothstep(-k, DIVE_GLIDE_START, DIVE_GLIDE_FULL);
  const working = Math.max(effort, climb);
  const flap = flappingAmount(def, time, working) * (1 - dive);
  return { flap, rate: 0.75 + 0.9 * climb + 0.4 * effort };
}

/** A loaded, animated bird model that plays its flap clip with an AnimationMixer. */
export class GlbBird {
  readonly group = new Group();
  private readonly mixer: AnimationMixer;
  private readonly flapAction: AnimationAction;
  private readonly poseAction: AnimationAction;
  private readonly body: Object3D;
  /** Seconds one beat of the flap clip takes at playback speed 1. */
  readonly beatSeconds: number;

  constructor(scene: Object3D, clip: AnimationClip, def: AnimalDef) {
    this.body = scene;
    this.beatSeconds = clip.duration;
    this.mixer = new AnimationMixer(scene);
    this.flapAction = this.mixer.clipAction(clip);
    this.flapAction.setLoop(LoopRepeat, Infinity).play();
    // The same clip held at its fully-spread time gives the glide pose, blended against the flap by weight.
    this.poseAction = this.mixer.clipAction(clip.clone());
    this.poseAction.play();
    this.poseAction.paused = true;
    this.poseAction.time = def.model.glideTime;

    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // Skinned and morphing meshes move outside their bind-pose bounds, so culling by those bounds would drop them.
      mesh.frustumCulled = false;
      mesh.material = toBirdMaterial(mesh.material as Material);
    });
    this.mixer.update(0);
    this.centre();
    scene.rotation.y = def.model.yaw;
    const holder = new Group();
    holder.add(scene);
    holder.scale.setScalar(def.wingSpan / def.model.span);
    this.group.add(holder);
  }

  /** Puts the middle of the wings-out body at the group's origin, so banking turns about the bird's middle. */
  private centre(): void {
    this.flapAction.weight = 0;
    this.poseAction.weight = 1;
    this.mixer.update(0);
    this.body.updateMatrixWorld(true);
    const box = new Box3().setFromObject(this.body, true);
    const mid = box.getCenter(new Vector3());
    this.body.position.sub(mid);
  }

  update(dt: number, motion: WingMotion): void {
    this.flapAction.weight = motion.flap;
    this.poseAction.weight = 1 - motion.flap;
    this.flapAction.timeScale = motion.rate;
    this.mixer.update(dt);
  }
}

/** The authored materials are physically based; the world is lit with simple lights, so a Lambert copy with a little self-light keeps wings readable at night. */
function toBirdMaterial(m: Material): Material {
  const s = m as Material & { color: MeshLambertMaterial['color']; map: MeshLambertMaterial['map']; vertexColors: boolean };
  const out = new MeshLambertMaterial({ color: s.color, map: s.map, vertexColors: s.vertexColors, side: DoubleSide });
  // Emissive light cannot follow vertex colours, so only a textured body gets the glow.
  if (s.map) {
    out.emissive.setScalar(0.16);
    out.emissiveMap = s.map;
  }
  return out;
}

/** Fetches a bird's model and builds its animated copy. */
export async function loadGlbBird(def: AnimalDef): Promise<GlbBird> {
  const gltf = await loadModel(def.model.file);
  const clip = gltf.animations[0];
  if (!clip) throw new Error(`${def.model.file} has no flap clip`);
  // A fresh copy of the scene per use, so switching away and back does not share a mixer's state.
  const scene = cloneSkinned(gltf.scene);
  return new GlbBird(scene, clip, def);
}
