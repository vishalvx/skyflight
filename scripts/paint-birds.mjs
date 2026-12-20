import sharp from 'sharp';

const artwork = (content, size = 700) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 700 700">${content}</svg>`);

function feather(x, y, length, width, angle, dark, light) {
  const l = length;
  const w = width;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <path d="M0 0 Q${-w} ${l * 0.42} ${-w * 0.67} ${l * 0.76} Q${-w * 0.32} ${l} 0 ${l} Q${w} ${l * 0.84} ${w} ${l * 0.55} Q${w * 0.91} ${l * 0.26} 0 0Z" fill="${dark}"/>
    <path d="M0 ${l * 0.13} Q${-w * 0.34} ${l * 0.64} 0 ${l * 0.94} M${-w * 0.1} ${l * 0.62} l${-w * 0.48} ${-l * 0.14} M${-w * 0.13} ${l * 0.74} l${w * 0.59} ${-l * 0.17}" fill="none" stroke="${light}" stroke-width="${Math.max(0.65, w * 0.09)}" stroke-linecap="round"/>
    <path d="M${-w * 0.43} ${l * 0.85} Q0 ${l} ${w * 0.42} ${l * 0.85}" fill="none" stroke="${light}" stroke-opacity=".64" stroke-width="${Math.max(0.6, w * 0.085)}"/>
  </g>`;
}

async function hawkPaint(doc) {
  const texture = doc.getRoot().listTextures()[0];
  let wing = '';
  for (let i = 0; i < 8; i++) wing += feather(415 + i * 12, 278 + i * 29, 111 + i * 11, 17 + i % 3 * 2, 58 - i * 3, i % 2 ? '#211e20' : '#272529', '#d9b79b');
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 8; i++) wing += feather(300 + i * 27 + (row % 2) * 10, 193 + row * 41 + i * 3, 53 - i % 4 * 3, 14 + i % 3, -18 + row * 7, row % 2 ? '#644326' : '#805634', '#dec498');
  }
  let outer = '';
  for (let i = 0; i < 10; i++) outer += feather(639 - i * 8, 332 + i * 34, 53, 12, -19, '#69452c', '#d1b38e');
  let crown = '';
  for (let i = 0; i < 15; i++) crown += feather(4 + (i % 5) * 26 + (i % 2) * 5, 103 + Math.floor(i / 5) * 29, 33, 10, -37, '#61605b', '#cecab6');
  let back = '';
  for (let i = 0; i < 28; i++) back += feather(3 + (i % 4) * 37, 249 + Math.floor(i / 4) * 60, 71, 18, -12, '#5a331f', '#bf9672');
  const overlay = artwork(`<defs>
      <clipPath id="wing"><path d="M290 228 L366 198 491 195 483 308 473 350 533 452 504 586 453 642 412 670 294 697 301 617 289 580 298 503 299 431 294 352Z"/></clipPath>
      <clipPath id="side"><path d="M522 630 L550 619 573 556 606 460 632 397 664 332 676 342 669 452 650 522 656 597 624 694 546 683Z"/></clipPath>
      <clipPath id="crown"><path d="M4 235 Q4 117 87 101 Q126 83 145 116 L176 156 144 163 115 177 99 217 77 228 65 248Z"/></clipPath>
      <clipPath id="back"><path d="M3 269 L68 256 112 264 119 290 160 289 168 306 179 424 174 526 164 646 152 700 70 700 41 603 19 551 1 488Z"/></clipPath>
      <radialGradient id="eye"><stop stop-color="#b99159" stop-opacity=".63"/><stop offset=".45" stop-color="#543d29" stop-opacity=".44"/><stop offset="1" stop-color="#1d1c1b" stop-opacity="0"/></radialGradient>
    </defs>
    <g clip-path="url(#wing)" opacity=".24">${wing}</g>
    <g clip-path="url(#side)" opacity=".22">${outer}</g>
    <g clip-path="url(#crown)" opacity=".22">${crown}</g>
    <g clip-path="url(#back)" opacity=".19">${back}</g>
    <ellipse cx="551" cy="336" rx="31" ry="28" fill="url(#eye)"/>
    <ellipse cx="551" cy="332" rx="2.3" ry="1.8" fill="#e6d8b6" opacity=".62"/>`, 1024);
  texture.setImage(await sharp(texture.getImage()).resize(1024, 1024).composite([{ input: overlay }]).png().toBuffer()).setMimeType('image/png');
}

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

function swatch() {
  let shapes = '';
  for (let i = 0; i < 4; i++) shapes += feather(524 + i * 42, 9, 344, 34, -5 + i * 2, '#d8d5d0', '#ffffff');
  return shapes;
}

async function morphAtlas(parrot) {
  let pattern = '';
  for (const side of [-1, 1]) {
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 9; i++) {
        const dark = ['#ded9cd', '#d2c8b8', '#eae2d4'][(row + i) % 3];
        pattern += feather(252 + side * (8 + i * 27), 140 + row * 76 + i * 4, 120 - row * 9 + i * 4, 15, -side * (11 + i * 4), dark, '#fff8e8');
      }
    }
  }
  const iris = parrot ? '#a87542' : '#896037';
  return sharp(artwork(`<defs>
    <clipPath id="body"><path d="M0 0H510V700H0Z"/></clipPath>
    <radialGradient id="iris"><stop offset=".36" stop-color="#242019"/><stop offset=".52" stop-color="#332417"/><stop offset=".73" stop-color="${iris}"/><stop offset=".90" stop-color="#544331"/><stop offset="1" stop-color="#352b23"/></radialGradient>
    </defs><rect width="700" height="700" fill="#f3efea"/>
    <g clip-path="url(#body)" opacity=".74">${pattern}</g>
    <path d="M510 0H700V346H510Z" fill="#f4f0ea"/>${swatch()}
    <path d="M535 415H669V600H535Z" fill="#3b2f24"/>
    <ellipse cx="602" cy="507" rx="66" ry="91" fill="url(#iris)"/>
    <ellipse cx="585" cy="481" rx="8" ry="10" fill="#e9dec6" opacity=".78"/>
    <ellipse cx="616" cy="524" rx="4" ry="5" fill="#caab7a" opacity=".45"/>`, 512)).png().toBuffer();
}

/** Positions as authored in the held glide, before quantization and with the node transform applied. */
function glidePositions(node, mesh, primitive, animation, time) {
  const sampler = animation.listChannels().find((channel) => channel.getTargetPath() === 'weights').getSampler();
  const times = sampler.getInput().getArray();
  const weights = sampler.getOutput().getArray();
  const targets = primitive.listTargets().map((t) => t.getAttribute('POSITION').getArray());
  const stride = targets.length;
  const j = times.findIndex((key) => key > time);
  const hi = j < 0 ? times.length - 1 : j;
  const lo = Math.max(0, hi - 1);
  const blend = hi > lo ? clamp((time - times[lo]) / (times[hi] - times[lo])) : 0;
  if (sampler.getInterpolation() !== 'LINEAR') throw new Error(`${mesh.getName()}: unexpected morph interpolation`);
  const pose = [...primitive.getAttribute('POSITION').getArray()];
  for (let k = 0; k < stride; k++) {
    const w = weights[lo * stride + k] * (1 - blend) + weights[hi * stride + k] * blend;
    if (w) for (let i = 0; i < pose.length; i++) pose[i] += targets[k][i] * w;
  }
  const m = node.getWorldMatrix();
  const points = [];
  for (let i = 0; i < pose.length; i += 3) {
    const [x, y, z] = pose.slice(i, i + 3);
    points.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
  }
  return { points, sampler, weights, stride };
}

async function morphPaint(doc, parrot) {
  const root = doc.getRoot();
  const mesh = root.listMeshes()[0];
  const primitive = mesh.listPrimitives()[0];
  const node = root.listNodes().find((n) => n.getMesh() === mesh);
  const { points, sampler, weights, stride } = glidePositions(node, mesh, primitive, root.listAnimations()[0], parrot ? 0.26 : 0.13);
  const bounds = [0, 1, 2].map((i) => [Math.min(...points.map((p) => p[i])), Math.max(...points.map((p) => p[i]))]);
  const [[x0, x1], [y0, y1], [z0, z1]] = bounds;
  const span = x1 - x0;
  const depth = z1 - z0;
  const xMid = (x0 + x1) * 0.5;
  const source = primitive.getAttribute('COLOR_0');
  const rgb = new Float32Array(points.length * 3);
  const coords = new Float32Array(points.length * 2);
  const lead = new Float32Array(points.length * 3);
  const iris = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i];
    const c = source.getElement(i, []);
    const nearHead = Math.abs(x - xMid) < span * 0.047 && z > z1 - depth * 0.15;
    if (nearHead && c[0] < 0.005 && c[1] < 0.005 && c[2] < 0.012) iris.push(i);
    const u = (x - x0) / span;
    const v = (z1 - z) / depth;
    coords.set([0.045 + 0.63 * u, 0.055 + 0.88 * v], i * 2);
    const dorsal = (y - y0) / (y1 - y0);
    const tip = Math.abs(u - 0.5) * 2;
    const tone = 0.85 + 0.27 * dorsal - 0.17 * tip + 0.06 * Math.sin(x * 0.29 + z * 0.21);
    rgb.set(c.slice(0, 3).map((v) => clamp(v * tone + ((!parrot && v < 0.12) ? 0.015 : 0))), i * 3);

    // The extra target is additive and zero at the neck, so the authored morphs still own each flap.
    const head = clamp((z - (z1 - depth * 0.24)) / (depth * 0.13)) * clamp(1.8 - Math.abs(x - xMid) / (span * 0.04));
    const angle = Math.PI / 60 * head * head;
    const axisZ = z1 - depth * 0.16;
    const scale = node.getWorldMatrix()[0];
    lead[i * 3] = ((x - xMid) * (Math.cos(angle) - 1) + (z - axisZ) * Math.sin(angle)) / scale;
    lead[i * 3 + 2] = (-(x - xMid) * Math.sin(angle) + (z - axisZ) * (Math.cos(angle) - 1)) / scale;
  }
  if (!iris.length) throw new Error(`${mesh.getName()}: the original eye polygons are missing`);
  const irises = iris.map((i) => points[i]);
  const boundsIn = (axis, upper) => Math[upper ? 'max' : 'min'](...irises.map((p) => p[axis]));
  const yMin = boundsIn(1, false), yMax = boundsIn(1, true), zMin = boundsIn(2, false), zMax = boundsIn(2, true);
  for (const i of iris) {
    const [, y, z] = points[i];
    coords.set([0.78 + 0.16 * (z - zMin) / (zMax - zMin), 0.61 + 0.23 * (yMax - y) / (yMax - yMin)], i * 2);
    rgb.set([0.87, 0.87, 0.87], i * 3);
  }
  const buffer = primitive.getAttribute('POSITION').getBuffer();
  const add = (name, type, array) => doc.createAccessor(name, buffer).setType(type).setArray(array);
  primitive.setAttribute('COLOR_0', add('Painted colour', 'VEC3', rgb)).setAttribute('TEXCOORD_0', add('Paint UV', 'VEC2', coords));
  primitive.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION', add('Head lead', 'VEC3', lead)));
  const motions = new Float32Array((weights.length / stride) * (stride + 1));
  for (let i = 0; i < weights.length / stride; i++) motions.set(weights.subarray(i * stride, (i + 1) * stride), i * (stride + 1));
  sampler.setOutput(add('Authored weights and neutral head lead', 'SCALAR', motions));
  mesh.setWeights([...Array.from({ length: stride }, (_, i) => mesh.getWeights()[i] ?? 0), 0]);
  if (node.getWeights().length) node.setWeights([...node.getWeights(), 0]);
  mesh.setExtras({ ...mesh.getExtras(), targetNames: [...Array.from({ length: stride }, (_, i) => `flight_${i + 1}`), 'skyflight_head_lead'] });
  const paint = doc.createTexture('Feathers and iris').setImage(await morphAtlas(parrot)).setMimeType('image/png');
  primitive.getMaterial().setBaseColorTexture(paint);
}

export async function paintBird(doc, name) {
  if (name === 'bird-hawk') await hawkPaint(doc);
  else if (name === 'bird-eagle' || name === 'bird-parrot') await morphPaint(doc, name === 'bird-parrot');
}
