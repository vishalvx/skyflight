import { DoubleSide, AnimationAction, AnimationClip, AnimationMixer, Box3, Group, MathUtils, type Material, type Mesh, MeshLambertMaterial, type Object3D, Quaternion, type Texture, Vector3 } from 'three';
import type { AnimalDef } from '../animals';
import type { WingBeat } from './wingBeat';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadModel } from './models';

/** Samples the authored flap and a held glide pose from the same clip. */
export class GlbBird {
  readonly group = new Group();
  private readonly mixer: AnimationMixer;
  private readonly flapAction: AnimationAction;
  private readonly poseAction: AnimationAction;
  private readonly body: Object3D;
  private readonly beatSeconds: number;
  private readonly materials: MeshLambertMaterial[] = [];
  featherMap: Texture | null = null;
  private readonly head?: Object3D;
  private readonly authoredHead = new Quaternion();
  private readonly parentRotation = new Quaternion();
  private readonly gazeAxis = new Vector3();
  private morph?: { weights: number[]; index: number };
  private lead = 0;

  constructor(scene: Object3D, clip: AnimationClip, def: AnimalDef) {
    this.body = scene;
    this.head = def.id === 'hawk' ? scene.getObjectByName('head') : undefined;
    this.beatSeconds = clip.duration;
    this.mixer = new AnimationMixer(scene);
    this.flapAction = this.mixer.clipAction(clip);
    this.flapAction.play();
    this.flapAction.paused = true;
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
      const material = toBirdMaterial(mesh.material as Material, def.id === 'hawk');
      material.flatShading = !mesh.geometry.hasAttribute('normal');
      const lead = mesh.morphTargetDictionary?.skyflight_head_lead;
      if (lead !== undefined && mesh.morphTargetInfluences) this.morph = { weights: mesh.morphTargetInfluences, index: lead };
      mesh.material = material;
      this.materials.push(material);
      this.featherMap ??= material.map;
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

  update(motion: WingBeat, dt: number, turn: number, leadHead: boolean): void {
    // The mixer need not rewrite a constant pose. Undo the last additive turn before sampling it.
    if (this.head && this.lead) this.head.quaternion.copy(this.authoredHead);
    this.flapAction.weight = motion.flap;
    this.poseAction.weight = 1 - motion.flap;
    this.flapAction.time = motion.phase * this.beatSeconds;
    this.mixer.update(0);
    this.lead = leadHead ? MathUtils.damp(this.lead, MathUtils.clamp(turn * 2.7, -1, 1), 5, dt) : 0;
    const degrees = Math.PI / 60;
    if (this.head?.parent && this.lead) {
      this.authoredHead.copy(this.head.quaternion);
      this.head.parent.getWorldQuaternion(this.parentRotation).invert();
      this.gazeAxis.set(0, 1, 0).applyQuaternion(this.group.quaternion).applyQuaternion(this.parentRotation);
      this.head.rotateOnWorldAxis(this.gazeAxis, this.lead * degrees);
    }
    if (this.morph) this.morph.weights[this.morph.index] = this.lead;
  }

  dispose(): void {
    for (const material of this.materials) material.dispose();
  }
}

/** The authored materials are physically based; the world is lit with simple lights, so a Lambert copy with a little self-light keeps wings readable at night. */
function toBirdMaterial(m: Material, glow: boolean): MeshLambertMaterial {
  const s = m as Material & { color: MeshLambertMaterial['color']; map: MeshLambertMaterial['map']; vertexColors: boolean };
  const out = new MeshLambertMaterial({ color: s.color, map: s.map, vertexColors: s.vertexColors, side: DoubleSide });
  // Emissive light cannot follow vertex colours, so only a textured body gets the glow.
  if (glow && s.map) {
    out.emissive.setScalar(0.16);
    out.emissiveMap = s.map;
  }
  return out;
}

/** Fetches a bird's model and builds its animated copy. */
export async function loadGlbBird(def: AnimalDef): Promise<GlbBird> {
  const gltf = await loadModel(def.model.file, true);
  const clip = gltf.animations[0];
  if (!clip) throw new Error(`${def.model.file} has no flap clip`);
  // A fresh copy of the scene per use, so switching away and back does not share a mixer's state.
  const scene = cloneSkinned(gltf.scene);
  return new GlbBird(scene, clip, def);
}
