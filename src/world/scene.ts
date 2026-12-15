import { Euler, Group, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { animalById, type AnimalDef } from '../animals';
import { forwardOf, GLIDE_SPEED, type FlightState } from '../flight';
import { resolveSeason, seasonEffects, PALETTES, type Season, type SeasonSetting } from '../rules/season';
import { easeHour, nightness, resolveHour, type TimeSetting } from '../rules/time';
import type { ViewMode } from '../settings';
import { buildBird, buildWings, wingPose, type BirdModel, type WingRig } from './birdModel';
import { loadGlbBird, wingMotion, type GlbBird } from './glbBird';
import { flattenStatic, loadModel } from './models';
import type { AirState } from '../audio/air';
import { Nature } from './nature';
import { blendPalette, Landscape } from './landscape';
import { SeasonParticles } from './particles';
import { Sky } from './sky';
import { surfaceHeight } from './terrain';

const TPP_FOV = 62;
const FPP_FOV = 84;
/** How far the first-person wings are swept back, so they sit at the lower sides of the view as a bird's would. */
const VIEW_WING_SWEEP = 0.62;
/** Half the gap between the first-person shoulders, in wing-model units; a bird's wings start well apart from its line of sight. */
const VIEW_SHOULDER = 2.4;
/** Stretches the first-person wings front to back so their top surface reads at this close range. */
const VIEW_CHORD = 1.9;
const SEASON_FADE_SECONDS = 1.6;

const ease = (t: number) => t * t * (3 - 2 * t);

export interface WorldInputs {
  time: TimeSetting;
  season: SeasonSetting;
  view: ViewMode;
  animal: string;
}

/** Everything drawn: terrain, sky, bird, camera and drifting effects. */
export class World {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(TPP_FOV, 1, 0.3, 6500);
  private readonly sky = new Sky();
  private readonly land = new Landscape();
  private readonly particles = new SeasonParticles();
  readonly nature: Nature;
  private bird!: BirdModel;
  /** The textured model of the animal being flown, once it has loaded; until then the plain built bird flies. */
  private glb: GlbBird | undefined;
  private animal!: AnimalDef;
  private viewWings!: WingRig;
  private readonly viewGroup = new Group();

  private hour: number;
  private season: Season;
  private paletteFrom = PALETTES.summer;
  private paletteTo = PALETTES.summer;
  private paletteT = 1;
  private viewBlend = 0;
  private camYaw = 0;
  private clock = 0;
  private flapHz = 1;
  private flapAmount = 0;
  private groundBelow = 0;
  private pixelScale = 800;

  constructor(canvas: HTMLCanvasElement, inputs: WorldInputs, now: Date) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    // A softer pixel ratio keeps a tab left open for hours light on the graphics chip.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.scene.fog = this.sky.fog;
    this.nature = new Nature(this.renderer);
    this.scene.add(this.sky.group, this.land.group, this.nature.group, ...Object.values(this.particles.systems).map((s) => s.points));
    this.scene.add(this.camera);
    this.camera.add(this.viewGroup);
    this.hour = resolveHour(inputs.time, now);
    this.season = resolveSeason(inputs.season, now);
    this.paletteFrom = this.paletteTo = PALETTES[this.season];
    this.land.setPalette(PALETTES[this.season]);
    this.nature.setSeason(this.season);
    this.viewBlend = inputs.view === 'fpp' ? 1 : 0;
    this.setAnimal(inputs.animal);
    void loadModel('cloud').then((g) => this.sky.setCloudShape(flattenStatic(g.scene, 1))).catch(() => undefined);
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  }

  setAnimal(id: string): void {
    if (this.bird) this.scene.remove(this.bird.group);
    if (this.glb) this.scene.remove(this.glb.group);
    this.glb = undefined;
    const def = animalById(id);
    this.animal = def;
    this.bird = buildBird(def);
    this.bird.group.rotation.order = 'YXZ';
    this.scene.add(this.bird.group);
    if (this.viewWings) this.viewGroup.remove(this.viewWings.group);
    this.viewWings = buildWings(def, VIEW_WING_SWEEP, VIEW_SHOULDER);
    this.viewGroup.add(this.viewWings.group);
    this.layoutViewWings();
    // Only the bird being flown is fetched; the plain built bird stands in until it arrives or if it cannot load.
    void loadGlbBird(def)
      .then((glb) => {
        if (this.animal !== def) return;
        glb.group.rotation.order = 'YXZ';
        this.glb = glb;
        this.scene.remove(this.bird.group);
        this.scene.add(glb.group);
      })
      .catch(() => undefined);
  }

  /** The hour of day currently drawn, which glides toward the chosen time. */
  get shownHour(): number {
    return this.hour;
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pixelScale = (h * this.renderer.getPixelRatio()) / (2 * Math.tan(MathUtils.degToRad(this.camera.fov) / 2));
    this.layoutViewWings();
  }

  /**
   * Places the first-person wings so their tips reach the left and right screen edges
   * at any window shape. The tips sit `tipDepth` ahead of the eye; the shoulders are
   * pulled forward by however far the swept-back wing reaches behind them.
   */
  private layoutViewWings(): void {
    if (!this.viewWings) return;
    const tipDepth = 3.2;
    const tanHalfWidth = Math.tan(MathUtils.degToRad(FPP_FOV) / 2) * this.camera.aspect;
    const reach = VIEW_SHOULDER + this.animal.wingSpan * 0.98;
    const tipX = tipDepth * tanHalfWidth * 0.93;
    const k = tipX / (reach * Math.cos(VIEW_WING_SWEEP));
    const shoulderZ = -(tipDepth + reach * Math.sin(VIEW_WING_SWEEP) * k * VIEW_CHORD);
    this.viewGroup.scale.set(k, k, k * VIEW_CHORD);
    this.viewGroup.position.set(0, -tipDepth * 0.46, shoulderZ);
  }

  setSeasonTarget(setting: SeasonSetting, now: Date): void {
    const next = resolveSeason(setting, now);
    if (next === this.season) return;
    const t = ease(this.paletteT);
    this.paletteFrom = blendPalette(this.paletteFrom, this.paletteTo, t);
    this.paletteTo = PALETTES[next];
    this.paletteT = 0;
    this.season = next;
  }

  update(dt: number, flight: FlightState, inputs: WorldInputs, now: Date, climbEffort: number): void {
    this.clock += dt;
    this.hour = easeHour(this.hour, resolveHour(inputs.time, now), dt);
    this.setSeasonTarget(inputs.season, now);

    if (this.paletteT < 1) this.paletteT = Math.min(1, this.paletteT + dt / SEASON_FADE_SECONDS);
    this.land.setPalette(blendPalette(this.paletteFrom, this.paletteTo, ease(this.paletteT)));
    this.nature.setSeason(this.season);

    // Bird
    const b = this.glb ? this.glb.group : this.bird.group;
    b.position.set(flight.x, flight.y, flight.z);
    b.rotation.set(flight.pitch, flight.yaw, flight.roll);
    const pose = wingPose(this.animal, this.clock, climbEffort);
    const motion = wingMotion(this.animal, this.clock, flight.pitch, climbEffort);
    if (this.glb) this.glb.update(dt, motion);
    else this.bird.wings.pose(pose.lift, pose.bend);
    this.flapHz = this.glb ? motion.rate / this.glb.beatSeconds : this.animal.flapRate;
    this.flapAmount = motion.flap;
    // Seen from the head the wings hang below the line of sight with a smaller beat, so their tops show.
    this.viewWings.pose(pose.lift * 0.5 - 0.1, pose.bend * 0.6);

    this.groundBelow = surfaceHeight(flight.x, flight.z);

    // Camera between third person (0) and first person (1)
    const target = inputs.view === 'fpp' ? 1 : 0;
    this.viewBlend += Math.sign(target - this.viewBlend) * Math.min(Math.abs(target - this.viewBlend), dt / 0.9);
    this.placeCamera(flight, dt);

    b.visible = this.viewBlend < 0.82;
    this.viewGroup.visible = this.viewBlend > 0.8;

    const cam = this.camera.position;
    this.sky.update(this.hour, cam.x, cam.y, cam.z, dt);
    this.land.update(cam.x, cam.z);
    this.nature.setLight(this.sky.lightLevel);
    this.nature.update(cam.x, cam.z);
    this.particles.update(seasonEffects(this.season, nightness(this.hour)), this.clock, cam.x, cam.y, cam.z, this.pixelScale);
  }

  private readonly tmpEye = new Vector3();
  private readonly tmpAt = new Vector3();
  private readonly qTpp = new Quaternion();
  private readonly qFpp = new Quaternion();
  private readonly mtx = new Matrix4();
  private readonly up = new Vector3(0, 1, 0);

  private placeCamera(f: FlightState, dt: number): void {
    // Third person: trails the heading with a lag, so turns swing the view round.
    this.camYaw += (f.yaw - this.camYaw) * (1 - Math.exp(-2.6 * dt));
    const lag = forwardOf(this.camYaw, f.pitch * 0.35);
    const back = this.animal.follow;
    const eye = this.tmpEye.set(f.x - lag[0] * back, f.y - lag[1] * back + 0.28 * back, f.z - lag[2] * back);
    const floor = surfaceHeight(eye.x, eye.z) + 4;
    if (eye.y < floor) eye.y = floor;
    const aim = this.tmpAt.set(f.x + lag[0] * 12, f.y + lag[1] * 12 + 1.5, f.z + lag[2] * 12);
    this.mtx.lookAt(eye, aim, this.up);
    this.qTpp.setFromRotationMatrix(this.mtx);
    this.qTpp.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), f.roll * 0.25));
    const tppPos = eye.clone();

    // First person: through the bird's eyes, banking gently.
    const fw = forwardOf(f.yaw, f.pitch);
    const fppPos = new Vector3(f.x + fw[0] * 2.1, f.y + fw[1] * 2.1 + 0.75, f.z + fw[2] * 2.1);
    this.qFpp.setFromEuler(new Euler(f.pitch, f.yaw, f.roll * 0.5, 'YXZ'));

    const t = ease(this.viewBlend);
    this.camera.position.lerpVectors(tppPos, fppPos, t);
    this.camera.quaternion.slerpQuaternions(this.qTpp, this.qFpp, t);
    // Faster flight widens the view a little, as if the air were rushing past.
    const fov = TPP_FOV + (FPP_FOV - TPP_FOV) * t + (f.speed - GLIDE_SPEED) * 0.3;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      this.pixelScale = (this.renderer.domElement.height) / (2 * Math.tan(MathUtils.degToRad(fov) / 2));
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** What the bird is flying through, for the sound of the air. */
  airState(flight: FlightState): AirState {
    return {
      speed: flight.speed,
      flap: this.flapAmount,
      flapHz: this.flapHz,
      height: Math.max(0, flight.y - this.groundBelow),
      cloud: this.sky.cloudiness,
      light: this.sky.lightLevel,
      winter: this.season === 'winter',
      bird: this.animal.id,
    };
  }

  /** What the last drawn frame cost: triangles and draw calls. */
  get frameInfo(): { triangles: number; calls: number } {
    return { triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls };
  }
}
