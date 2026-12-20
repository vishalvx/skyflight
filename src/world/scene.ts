import { Euler, Group, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { animalById, type AnimalDef } from '../animals';
import { forwardOf, GLIDE_SPEED, type FlightState } from '../flight';
import { resolveSeason, seasonEffects, PALETTES, type Season, type SeasonSetting } from '../rules/season';
import { easeHour, nightness, resolveHour, type TimeSetting } from '../rules/time';
import type { ViewMode } from '../settings';
import { buildBird, type BirdModel } from './birdModel';
import { loadGlbBird, type GlbBird } from './glbBird';
import { buildPeripheralWings } from './peripheralWings';
import { WingClock } from './wingBeat';
import { flattenStatic, loadModel } from './models';
import type { AirState } from '../audio/air';
import { Nature } from './nature';
import { blendPalette, Landscape } from './landscape';
import { SeasonParticles } from './particles';
import { Sky } from './sky';
import { surfaceHeight } from './terrain';

const TPP_FOV = 62;
const FPP_FOV = 84;
const FRONT_FOV = 50;
const FRONT_ANGLE = MathUtils.degToRad(37);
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
  private readonly sky: Sky;
  private readonly land: Landscape;
  private readonly particles: SeasonParticles;
  readonly nature: Nature;
  private bird!: BirdModel;
  /** The textured model of the animal being flown, once it has loaded; until then the plain built bird flies. */
  private glb: GlbBird | undefined;
  private birdLoading = false;
  private birdSelection = 0;
  private animal!: AnimalDef;
  private viewWings!: ReturnType<typeof buildPeripheralWings>;
  private wingProgramReady = false;
  private readonly viewGroup = new Group();

  private hour: number;
  private season: Season;
  private paletteFrom = PALETTES.summer;
  private paletteTo = PALETTES.summer;
  private paletteT = 1;
  private viewBlend = 0;
  private camYaw = 0;
  private clock = 0;
  private readonly beats = new WingClock();
  private downstroke = 0;
  private groundBelow = 0;
  private pixelScale = 800;

  constructor(canvas: HTMLCanvasElement, inputs: WorldInputs, now: Date) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    // A softer pixel ratio keeps a tab left open for hours light on the graphics chip.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.setAnimal(inputs.animal);
    this.land = new Landscape();
    this.sky = new Sky();
    this.particles = new SeasonParticles();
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
    void loadModel('cloud').then((g) => this.sky.setCloudShape(flattenStatic(g.scene, 1))).catch(() => undefined);
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  }

  setAnimal(id: string): void {
    if (this.bird?.group.parent) {
      this.scene.remove(this.bird.group);
      this.bird.dispose();
    }
    if (this.glb) {
      this.scene.remove(this.glb.group);
      this.glb.dispose();
    }
    this.glb = undefined;
    const def = animalById(id);
    const selection = ++this.birdSelection;
    this.animal = def;
    this.birdLoading = true;
    const model = loadGlbBird(def);
    this.bird = buildBird(def);
    this.bird.group.rotation.order = 'YXZ';
    this.scene.add(this.bird.group);
    if (this.viewWings) {
      this.viewGroup.remove(this.viewWings.group);
      this.viewWings.dispose();
    }
    this.viewWings = buildPeripheralWings(def);
    this.wingProgramReady = false;
    this.viewGroup.add(this.viewWings.group);
    this.layoutViewWings();
    // Only the bird being flown is fetched; the plain built bird stands in until it arrives or if it cannot load.
    void model
      .then((glb) => {
        if (this.birdSelection !== selection) {
          glb.dispose();
          return;
        }
        this.birdLoading = false;
        glb.group.rotation.order = 'YXZ';
        this.glb = glb;
        this.viewWings.texture(glb.featherMap);
        this.wingProgramReady = false;
        this.scene.remove(this.bird.group);
        this.bird.dispose();
        this.scene.add(glb.group);
      }, () => {
        if (this.birdSelection === selection) this.birdLoading = false;
      });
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

  private layoutViewWings(): void {
    const depth = 3.8;
    const halfHeight = depth * Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
    this.viewGroup.scale.set(halfHeight * this.camera.aspect, halfHeight, 1);
    this.viewGroup.position.z = -depth;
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

  update(dt: number, flight: FlightState, inputs: WorldInputs, now: Date, climbEffort: number, front: boolean, reduceMotion: boolean): void {
    this.clock += dt;
    this.hour = easeHour(this.hour, resolveHour(inputs.time, now), dt);
    this.setSeasonTarget(inputs.season, now);

    if (this.paletteT < 1) {
      this.paletteT = Math.min(1, this.paletteT + dt / SEASON_FADE_SECONDS);
      this.land.setPalette(this.paletteT === 1 ? this.paletteTo : blendPalette(this.paletteFrom, this.paletteTo, ease(this.paletteT)));
    }
    this.nature.setSeason(this.season);

    // Bird
    const b = this.glb ? this.glb.group : this.bird.group;
    b.position.set(flight.x, flight.y, flight.z);
    b.rotation.set(flight.pitch, flight.yaw, flight.roll);
    const motion = this.beats.step(this.animal, dt, flight.pitch, climbEffort);
    if (this.glb) this.glb.update(motion, dt, flight.yawRate, front && !reduceMotion);
    else this.bird.wings.pose(motion.lift, motion.bend);
    this.downstroke = motion.downstroke;

    this.groundBelow = surfaceHeight(flight.x, flight.z);

    // Camera between third person (0) and first person (1)
    const target = inputs.view === 'fpp' ? 1 : 0;
    if (reduceMotion) this.viewBlend = target;
    else this.viewBlend += Math.sign(target - this.viewBlend) * Math.min(Math.abs(target - this.viewBlend), dt / 0.9);
    this.placeCamera(flight, dt, front);

    b.visible = front || this.viewBlend < 0.82;
    this.viewGroup.visible = !front && this.viewBlend > 0.8;
    if (this.viewGroup.visible) this.viewWings.pose(motion, this.camera.aspect < 0.8);

    const cam = this.camera.position;
    this.sky.update(this.hour, cam.x, cam.y, cam.z, dt);
    this.land.update(cam.x, cam.z);
    this.nature.setLight(this.sky.lightLevel);
    // Ground and the fallback can draw while the selected bird has the first share of the connection.
    if (!this.birdLoading || this.clock > 0.23) this.nature.update(cam.x, cam.z, dt, !this.birdLoading);
    this.particles.update(seasonEffects(this.season, nightness(this.hour)), this.clock, cam.x, cam.y, cam.z, this.pixelScale);
  }

  private readonly tmpEye = new Vector3();
  private readonly tmpAt = new Vector3();
  private readonly qTpp = new Quaternion();
  private readonly qFpp = new Quaternion();
  private readonly mtx = new Matrix4();
  private readonly up = new Vector3(0, 1, 0);

  private placeCamera(f: FlightState, dt: number, front: boolean): void {
    this.camYaw += (f.yaw - this.camYaw) * (1 - Math.exp(-2.6 * dt));
    if (front) {
      // Cut instead of swinging through the landscape. Narrow windows back up to keep the wings in frame.
      const range = Math.max(this.animal.front, 0.52 * this.animal.wingSpan / (Math.tan(MathUtils.degToRad(FRONT_FOV / 2)) * this.camera.aspect));
      const [x, y, z] = forwardOf(f.yaw, f.pitch * 0.32);
      const along = range * Math.cos(FRONT_ANGLE);
      const across = range * Math.sin(FRONT_ANGLE);
      const eye = this.camera.position.set(f.x + x * along + Math.cos(f.yaw) * across, f.y + y * along + range * 0.10, f.z + z * along - Math.sin(f.yaw) * across);
      eye.y = Math.max(eye.y, surfaceHeight(eye.x, eye.z) + 2);
      this.camera.lookAt(this.tmpAt.set(f.x + x * 0.4, f.y + y * 0.4 - 0.18, f.z + z * 0.4));
      this.setFov(FRONT_FOV);
      return;
    }
    // Third person: trails the heading with a lag, so turns swing the view round.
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
    this.setFov(TPP_FOV + (FPP_FOV - TPP_FOV) * t + (f.speed - GLIDE_SPEED) * 0.3);
  }

  private setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      this.layoutViewWings();
      this.pixelScale = (this.renderer.domElement.height) / (2 * Math.tan(MathUtils.degToRad(fov) / 2));
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
    if (!this.wingProgramReady && !this.birdLoading && this.clock > 1.5) {
      // Prepare the selected wing material before the first view switch; no second draw is needed.
      if (!this.viewGroup.visible) this.renderer.compile(this.viewWings.group, this.camera, this.scene);
      this.wingProgramReady = true;
    }
  }

  /** What the bird is flying through, for the sound of the air. */
  airState(flight: FlightState): AirState {
    return {
      speed: flight.speed,
      downstroke: this.downstroke,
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
