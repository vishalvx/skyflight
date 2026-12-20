import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, type Texture } from 'three';
import type { AnimalDef } from '../animals';
import type { WingBeat } from './wingBeat';

/** Camera-space outer feathers; the inboard wing stays out of the eye's forward field. */
export function buildPeripheralWings(def: AnimalDef) {
  const group = new Group();
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const tint = new Color(`#${def.colors.wing}`).lerp(new Color(0xc6a895), 0.15);
  const dark = new Color(`#${def.colors.wingTip ?? def.colors.wing}`).lerp(tint, 0.48);
  const wing = new Color();
  const hawk = def.id === 'hawk';
  const flex = { value: 0 };
  material.emissive.copy(tint).multiplyScalar(0.14);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFeatherFlex = flex;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFeatherFlex;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += transformed.x * transformed.x * uFeatherFlex;');
  };
  const parts = [-1, 1].map((side) => {
    const root = new Group();
    group.add(root);
    const positions: number[] = [];
    const uv: number[] = [];
    const colours: number[] = [];
    const indices: number[] = [];
    const vertex = (x: number, y: number, z: number, u: number, v: number, shade: number, primary: boolean) => {
      positions.push(side * x, y, z);
      // The hawk samples its painted wing island; the morph birds use the same swatch coordinates in their atlases.
      uv.push(...(hawk ? [0.49 + u * 0.15, 0.32 + v * 0.25 + (primary ? 0.13 : 0)] : [0.76 + u * 0.2, 0.06 + v * 0.38]));
      wing.copy(primary ? dark : tint).lerp(tint, (1 - v) * 0.58).multiplyScalar(shade);
      colours.push(wing.r, wing.g, wing.b);
    };
    const feather = (x: number, y: number, dx: number, dy: number, width: number, z: number, primary: boolean) => {
      const base = positions.length / 3;
      const points = [
        [0, 0, 0, 0.5, 0.83], [0.3, -1, 0, 0.06, 0.91], [0.76, -0.76, 0, 0.12, 0.95],
        [0.94, -0.42, 0, 0.29, 0.91], [1, 0.02, 0, 0.51, 0.84], [0.91, 0.42, 0, 0.71, 0.78],
        [0.72, 0.66, 0, 0.88, 0.77], [0.18, 0.84, 0, 0.95, 0.83], [0.46, 0, 0.033, 0.5, 1.16],
      ] as const;
      const length = Math.hypot(dx, dy);
      for (const [along, cross, camber, u, shade] of points) {
        vertex(x + dx * along - dy / length * width * cross, y + dy * along + dx / length * width * cross, z + camber + 0.036 * along, u, along, shade, primary);
      }
      for (let i = 0; i < 8; i++) indices.push(base + i, base + (i + 1) % 8, base + 8);
    };
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      feather(-0.04 - t * 0.40, 0.02 + 0.12 * t, 0.12 - t * 0.07, -0.32 + t * 0.12, 0.056 - t * 0.018, 0.009 * i, true);
    }
    const edge = [[0.18, 0.007], [0.06, 0.074], [-0.09, 0.119], [-0.25, 0.165], [-0.39, 0.188], [-0.47, 0.16], [-0.47, 0.111], [-0.42, 0.055], [-0.32, 0.016], [-0.18, -0.015], [0, -0.076], [0.18, -0.12]] as const;
    const mantle = positions.length / 3;
    for (const [x, y] of edge) vertex(x, y, 0.16, (x + 0.47) / 0.65, (0.19 - y) / 0.31, 0.91, false);
    vertex(-0.17, 0.058, 0.23, 0.46, 0.46, 1.12, false);
    for (let i = 0; i < edge.length; i++) indices.push(mantle + i, mantle + (i + 1) % edge.length, mantle + edge.length);
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      feather(-0.02 - t * 0.39, 0.06 + t * 0.101, 0.095 - t * 0.06, -0.16 + t * 0.03, 0.058 - t * 0.025, 0.244 + i * 0.008, false);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    const colourAttr = new Float32BufferAttribute(colours, 3);
    geometry.setAttribute('color', colourAttr);
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    root.add(new Mesh(geometry, material));
    return { root, side, geometry, colourAttr, colours };
  });
  return {
    group,
    texture(map: Texture | null) {
      if (!map) return;
      material.map = map;
      material.needsUpdate = true;
      if (hawk) {
        for (const p of parts) {
          // The hawk map already carries the pigment; leave only geometric shading in the vertex colours.
          for (let i = 0; i < p.colours.length; i += 3) {
            const light = 0.76 + Math.min(0.28, p.colours[i]! * 1.55);
            p.colourAttr.setXYZ(i / 3, light, light, light);
          }
          p.colourAttr.needsUpdate = true;
        }
      }
    },
    pose(beat: WingBeat, portrait: boolean) {
      flex.value = 0.6 * beat.bend;
      for (const { root, side } of parts) {
        root.position.set(side * 1.13, (portrait ? -0.34 : -0.5) + beat.lift * 0.36, 0);
        root.rotation.z = side * (-0.10 - beat.lift * 0.37);
        root.rotation.y = side * beat.bend * 0.48;
      }
    },
    dispose() {
      for (const p of parts) p.geometry.dispose();
      material.dispose();
    },
  };
}
