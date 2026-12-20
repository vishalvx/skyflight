import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  Box3,
  Fog,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { moonPosition, nightness, skyAt, sunPosition, type Rgb } from '../rules/time';
import { hash2 } from './terrain';
import { lerpRgb, toColor } from './colors';
import type { StaticModel } from './models';

const DOME_RADIUS = 4000;
const SKY_DISTANCE = 3400;
export const CLOUD_COUNT = 30;
/** Lumps in a cloud drawn from the puffy-cloud model: two or three, merged into one mesh. */
export const MODEL_CLOUD_MAX_LUMPS = 3;
const CLOUD_RANGE = 3600;
const LOW_CLOUD_RANGE = 2200;
const CLOUD_HAZE_FAR = 38;

function glowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = 'srgb';
  return t;
}

function discTexture(craters: boolean): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 128);
  if (craters) {
    g.fillStyle = 'rgba(150,160,190,0.35)';
    for (const [x, y, r] of [[44, 48, 14], [78, 40, 9], [74, 82, 17], [40, 86, 8]] as const) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = 'srgb';
  return t;
}

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DOME_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform float uGlowAmount;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
  float s = max(dot(normalize(vDir), uSunDir), 0.0);
  col += uGlow * (pow(s, 6.0) * 0.35 + pow(s, 48.0) * 0.5) * uGlowAmount;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** Sky dome, sun, moon, stars, clouds and the lights that follow the time of day. */
export class Sky {
  readonly group = new Group();
  readonly fog = new Fog(0xffffff, 140, 1000);
  private readonly dome: Mesh;
  private readonly domeMat: ShaderMaterial;
  private readonly sun: Sprite;
  private readonly sunGlow: Sprite;
  private readonly moon: Sprite;
  private readonly moonGlow: Sprite;
  private readonly stars: Points;
  private readonly clouds: Group;
  private readonly cloudMat: MeshLambertMaterial;
  private readonly cloudBase: Array<{ x: number; y: number; z: number; range: number }> = [];
  /** 0 in clear air, 1 inside a cloud; the camera in a cloud sees only its white haze. */
  cloudiness = 0;
  private readonly cloudBox = new Box3();
  private readonly cloudMid = new Vector3();
  private readonly cloudHalf = new Vector3();
  private readonly hemi = new HemisphereLight(0xffffff, 0x445533, 1);
  private readonly sunLight = new DirectionalLight(0xffffff, 1);
  private readonly moonLight = new DirectionalLight(0x9fb4ff, 0.3);
  private drift = 0;
  /** How bright the day is, 0 in deep night to 1 at noon; things with light baked into a picture follow it. */
  lightLevel = 1;

  constructor() {
    this.domeMat = new ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new Color() },
        uHorizon: { value: new Color() },
        uGlow: { value: new Color() },
        uSunDir: { value: new Vector3(0, 1, 0) },
        uGlowAmount: { value: 0 },
      },
    });
    this.dome = new Mesh(new SphereGeometry(DOME_RADIUS, 24, 16), this.domeMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;

    const glow = glowTexture();
    // Sprites face the camera, so the discs stay round at the edge of a wide view.
    this.sun = new Sprite(new SpriteMaterial({ map: discTexture(false), color: 0xfff1c9, fog: false, depthWrite: false, transparent: true }));
    this.sun.scale.setScalar(200);
    this.sunGlow = new Sprite(new SpriteMaterial({ map: glow, color: 0xffd9a0, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    this.sunGlow.scale.setScalar(900);
    this.moon = new Sprite(new SpriteMaterial({ map: discTexture(true), color: 0xe6eaff, fog: false, depthWrite: false, transparent: true }));
    this.moon.scale.setScalar(150);
    this.moonGlow = new Sprite(new SpriteMaterial({ map: glow, color: 0x9fb4ff, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    this.moonGlow.scale.setScalar(520);

    const starPos: number[] = [];
    for (let i = 0; i < 700; i++) {
      const az = hash2(i, 1, 21) * Math.PI * 2;
      const el = Math.asin(0.04 + 0.96 * hash2(i, 2, 21));
      starPos.push(Math.sin(az) * Math.cos(el) * SKY_DISTANCE, Math.sin(el) * SKY_DISTANCE, Math.cos(az) * Math.cos(el) * SKY_DISTANCE);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(starPos, 3));
    this.stars = new Points(sg, new PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false;

    // Transparent so the cloud thins out around the camera instead of showing its inside walls.
    this.cloudMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: true, transparent: true });
    this.clouds = new Group();
    const blob = new IcosahedronGeometry(1, 0);
    for (let i = 0; i < CLOUD_COUNT; i++) {
      this.clouds.add(new Mesh(this.cloudGeometry(i, blob, 4 + Math.floor(hash2(i, 3, 22) * 3), 0.42), this.cloudMat));
      // Every third cloud floats low enough for the bird to reach, over a smaller area so they are met often; the rest hang high.
      const low = i % 3 === 0;
      const range = low ? LOW_CLOUD_RANGE : CLOUD_RANGE;
      this.cloudBase.push({ x: hash2(i, 4, 27) * range, y: low ? 105 + 85 * hash2(i, 5, 27) : 250 + 90 * hash2(i, 5, 27), z: hash2(i, 6, 27) * range, range });
    }

    this.group.add(this.dome, this.sun, this.sunGlow, this.moon, this.moonGlow, this.stars, this.clouds, this.hemi, this.sunLight, this.moonLight);
    this.group.add(this.sunLight.target, this.moonLight.target);
  }

  /** A cloud is a few lumps of `blob` (a shape of radius 1) side by side, merged into one mesh. */
  private cloudGeometry(i: number, blob: BufferGeometry, lumps: number, flat: number): BufferGeometry {
    const parts: BufferGeometry[] = [];
    for (let k = 0; k < lumps; k++) {
      const w = 28 + 30 * hash2(i, k, 23);
      parts.push(blob.clone().scale(w, w * flat, w * 0.8).translate((k - lumps / 2) * 34 + 20 * hash2(i, k, 24), 8 * hash2(i, k, 25), 18 * (hash2(i, k, 26) - 0.5)));
    }
    return mergeGeometries(parts)!;
  }

  /** Redraws every cloud from a loaded puffy-cloud model instead of the plain stand-in lumps. */
  setCloudShape(model: StaticModel): void {
    const src = model.parts[0]!.geometry;
    const size = 2 / Math.max(model.width, model.height);
    const blob = new BufferGeometry();
    blob.setAttribute('position', src.getAttribute('position').clone());
    blob.setAttribute('normal', src.getAttribute('normal').clone());
    if (src.index) blob.setIndex(src.index.clone());
    blob.translate(0, -model.height / 2, 0).scale(size, size, size);
    this.cloudMat.flatShading = false;
    this.cloudMat.needsUpdate = true;
    this.clouds.children.forEach((c, i) => {
      (c as Mesh).geometry.dispose();
      (c as Mesh).geometry = this.cloudGeometry(i, blob, MODEL_CLOUD_MAX_LUMPS - 1 + Math.floor(hash2(i, 3, 22) * 2), 0.6);
    });
  }

  /** Moves the sky, sun, moon, stars, clouds and lights to `hour`, centred on the camera. Fog takes the horizon colour. */
  update(hour: number, centerX: number, centerY: number, centerZ: number, dt: number): void {
    const sky = skyAt(hour);
    const night = nightness(hour);
    const sunPos = sunPosition(hour);
    const moonPos = moonPosition(hour);

    this.dome.position.set(centerX, centerY, centerZ);
    toColor(sky.top, this.domeMat.uniforms.uTop!.value);
    toColor(sky.horizon, this.domeMat.uniforms.uHorizon!.value);
    this.fog.color.copy(this.domeMat.uniforms.uHorizon!.value).lerp(this.domeMat.uniforms.uTop!.value, sky.light * 0.10);

    const sd = new Vector3(...sunPos.dir);
    // Warm glow only while the sun is low: strongest near the horizon, gone at midday.
    const low = Math.max(0, 1 - Math.abs(sunPos.dir[1]) * 2.2) * sunPos.visibility;
    const glowCol: Rgb = lerpRgb([1, 0.78, 0.5], [1, 0.95, 0.8], 1 - low);
    toColor(glowCol, this.domeMat.uniforms.uGlow!.value);
    this.domeMat.uniforms.uSunDir!.value.copy(sd);
    this.domeMat.uniforms.uGlowAmount!.value = sunPos.visibility * (0.5 + low);

    const place = (mesh: Mesh | Sprite, dir: readonly [number, number, number], vis: number) => {
      mesh.position.set(centerX + dir[0] * SKY_DISTANCE, centerY + dir[1] * SKY_DISTANCE, centerZ + dir[2] * SKY_DISTANCE);
      mesh.visible = vis > 0.01;
    };
    place(this.sun, sunPos.dir, sunPos.visibility);
    place(this.sunGlow, sunPos.dir, sunPos.visibility);
    (this.sunGlow.material as SpriteMaterial).opacity = sunPos.visibility * (0.55 + 0.35 * low);
    place(this.moon, moonPos.dir, moonPos.visibility);
    place(this.moonGlow, moonPos.dir, moonPos.visibility);
    (this.moonGlow.material as SpriteMaterial).opacity = moonPos.visibility * 0.5 * Math.max(0.35, night);
    (this.sun.material as SpriteMaterial).opacity = 1;
    (this.moon.material as SpriteMaterial).opacity = 1;
    (this.sun.material as SpriteMaterial).color.copy(toColor(lerpRgb([1, 0.72, 0.45], [1, 0.97, 0.82], 1 - low)));

    this.stars.position.set(centerX, centerY, centerZ);
    (this.stars.material as PointsMaterial).opacity = night;
    this.stars.visible = night > 0.01;

    const sunStrength = sunPos.visibility * (0.15 + 0.95 * sky.light);
    toColor(lerpRgb([1, 0.62, 0.38], [1, 0.97, 0.9], Math.min(1, sunPos.dir[1] * 2.6)), this.sunLight.color);
    this.sunLight.intensity = sunStrength * 2.2;
    this.sunLight.position.set(centerX + sunPos.dir[0] * 400, centerY + sunPos.dir[1] * 400 + 1, centerZ + sunPos.dir[2] * 400);
    this.sunLight.target.position.set(centerX, centerY, centerZ);
    this.moonLight.intensity = moonPos.visibility * night * 0.9;
    this.moonLight.position.set(centerX + moonPos.dir[0] * 400, centerY + moonPos.dir[1] * 400 + 1, centerZ + moonPos.dir[2] * 400);
    this.moonLight.target.position.set(centerX, centerY, centerZ);

    toColor(lerpRgb(sky.top, sky.horizon, 0.5), this.hemi.color);
    toColor(lerpRgb([0.16, 0.2, 0.2], [0.42, 0.45, 0.32], sky.light), this.hemi.groundColor);
    this.hemi.intensity = 0.8 + 0.9 * sky.light;

    // Start the haze between the near hills, but leave room for separate ridgelines before it goes opaque.
    this.fog.near = 80;
    this.fog.far = 1070 - 340 * night;

    this.drift += dt * 6;
    this.lightLevel = sky.light;
    const cloudColor = lerpRgb(lerpRgb([0.36, 0.4, 0.58], sky.horizon, 0.3), [1, 1, 1], sky.light * 0.85);
    toColor(cloudColor, this.cloudMat.color);
    toColor(lerpRgb([0, 0, 0], sky.horizon, 0.3 + 0.3 * sky.light), this.cloudMat.emissive);
    let inside = 0;
    this.clouds.children.forEach((c, i) => {
      const b = this.cloudBase[i]!;
      const wrap = (v: number, center: number) => center + ((((v - center) % b.range) + b.range * 1.5) % b.range) - b.range / 2;
      c.position.set(wrap(b.x + this.drift, centerX), b.y, wrap(b.z, centerZ));
      if (b.y > centerY + 80 || b.y < centerY - 120) return;
      const geo = (c as Mesh).geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      this.cloudBox.copy(geo.boundingBox!);
      this.cloudBox.getCenter(this.cloudMid).add(c.position);
      this.cloudBox.getSize(this.cloudHalf).multiplyScalar(0.5);
      const d = Math.hypot((centerX - this.cloudMid.x) / this.cloudHalf.x, (centerY - this.cloudMid.y) / this.cloudHalf.y, (centerZ - this.cloudMid.z) / this.cloudHalf.z);
      // The haze starts as the camera nears the cloud's edge and is complete a little way in.
      inside = Math.max(inside, Math.min(1, Math.max(0, (1.15 - d) / 0.45)));
    });
    // Moving through a cloud: the fog closes in and takes the cloud's colour, so the view whites out and clears on the far side.
    this.cloudiness += (inside - this.cloudiness) * Math.min(1, dt * 3);
    if (this.cloudiness > 0.001) {
      const k = this.cloudiness * this.cloudiness * (3 - 2 * this.cloudiness);
      this.fog.near = this.fog.near * (1 - k) + 1 * k;
      this.fog.far = this.fog.far * (1 - k) + CLOUD_HAZE_FAR * k;
      this.fog.color.lerp(this.cloudMat.color, k);
      // The sky behind is part of the haze too: the dome takes the cloud's colour and the sun fades.
      (this.domeMat.uniforms.uTop!.value as Color).lerp(this.fog.color, k);
      (this.domeMat.uniforms.uHorizon!.value as Color).lerp(this.fog.color, k);
      for (const m of [this.sun, this.sunGlow, this.moon, this.moonGlow]) (m.material as SpriteMaterial).opacity *= 1 - k;
      (this.stars.material as PointsMaterial).opacity *= 1 - k;
      this.cloudMat.opacity = 1 - 0.8 * k;
    } else this.cloudMat.opacity = 1;
  }
}
