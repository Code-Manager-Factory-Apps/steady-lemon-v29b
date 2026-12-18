import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildRoom } from './room.js';
import { buildFurniture } from './furniture.js';
import {
  createRoomEnvironment,
  createPoloFabricMaps,
  createTrousersFabricMaps,
  createSkinMaps,
  createHairMaps,
  createPortraitFaceMaps,
  createCraniumMaps,
} from './textures.js';

let redraw = true;
THREE.DefaultLoadingManager.onLoad = () => { redraw = true; };

const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x36393e);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 40);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);

const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

// Synthesized interior office PMREM environments for Warm & Daylight modes
const warmEnv = createRoomEnvironment(renderer, true);
const daylightEnv = createRoomEnvironment(renderer, false);
scene.environment = warmEnv;
scene.environmentIntensity = 0.72;

const controls = new OrbitControls(camera, renderer.domElement);
controls.addEventListener('change', () => { redraw = true; });
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 0.28;
controls.maxDistance = 18;
controls.maxPolarAngle = Math.PI * 0.94;

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

// --- 1. Realistic Textured Room Shell ---
const {
  ceilingGroup,
  diffuserMat,
  ceilingGlowMat,
} = buildRoom(scene, maxAnisotropy);

// --- 2. Realistic Office Furniture & Props ---
const { shadowTight } = buildFurniture(
  scene,
  loader,
  () => { redraw = true; },
  maxAnisotropy
);

// --- 3. Seated Person (Navy Polo with Crest, Dark Trousers, Fair Portrait Face) ---
const person = new THREE.Group();
person.name = 'personGroup';
person.position.set(0, 0, -0.13);
scene.add(person);

const vec = (a) => new THREE.Vector3(...a);

function surface(group, geometry, mat) {
  const m = new THREE.Mesh(geometry, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function oval(group, mat, center, radii) {
  const m = surface(group, new THREE.SphereGeometry(1, 32, 24), mat);
  m.position.set(...center);
  m.scale.set(...radii);
  return m;
}

// Smooth elliptical lofting along anatomical splines
function sculpt(group, sections, mat, n = 48) {
  const centers = sections.map((s) => vec(s.slice(0, 3)));
  const path = new THREE.CatmullRomCurve3(centers, false, 'centripetal');
  const profile = new THREE.CatmullRomCurve3(
    sections.map((s, i) => vec([s[3], s[4], i * 0.1])),
    false,
    'catmullrom',
    0.35
  );
  const vertices = [];
  const indices = [];
  const uv = [];
  const rows = (sections.length - 1) * 5;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const c = path.getPoint(t);
    const axis = path.getTangent(t).normalize();
    const r = profile.getPoint(t);
    const refAxis = Math.abs(axis.x) > 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const b = new THREE.Vector3().crossVectors(refAxis, axis).normalize();
    const a = new THREE.Vector3().crossVectors(axis, b).normalize();
    for (let i = 0; i < n; i++) {
      const ang = (i * 2 * Math.PI) / n;
      const p = c.clone()
        .addScaledVector(a, r.x * Math.cos(ang))
        .addScaledVector(b, r.y * Math.sin(ang));
      vertices.push(p.x, p.y, p.z);
      uv.push(i / n, t);
      if (j < rows) {
        const k = j * n + i;
        const l = j * n + ((i + 1) % n);
        indices.push(k, k + n, l, l, k + n, l + n);
      }
    }
  }
  for (let i = 1; i < n - 1; i++) {
    indices.push(0, i, i + 1, rows * n, rows * n + i + 1, rows * n + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return surface(group, g, mat);
}

// PBR Materials for clothing & skin
const poloMaps = createPoloFabricMaps(maxAnisotropy);
const trousersMaps = createTrousersFabricMaps(maxAnisotropy);
const skinMaps = createSkinMaps(maxAnisotropy);
const hairMaps = createHairMaps(maxAnisotropy);

const poloSleeveMat = new THREE.MeshPhysicalMaterial({
  map: poloMaps.map,
  bumpMap: poloMaps.bumpMap,
  bumpScale: 0.0032,
  roughnessMap: poloMaps.roughnessMap,
  color: 0xf4f6fc,
  roughness: 0.92,
  metalness: 0.0,
  sheen: 0.30,
  sheenRoughness: 0.85,
  sheenColor: new THREE.Color(0x58607c),
  envMapIntensity: 0.46,
});

const poloCollarMat = new THREE.MeshPhysicalMaterial({
  map: poloMaps.map,
  bumpMap: poloMaps.bumpMap,
  bumpScale: 0.0035,
  roughnessMap: poloMaps.roughnessMap,
  color: 0xd8dce6,
  roughness: 0.92,
  metalness: 0.0,
  sheen: 0.22,
  sheenRoughness: 0.86,
  sheenColor: new THREE.Color(0x464e68),
  envMapIntensity: 0.42,
});

const trousersMat = new THREE.MeshPhysicalMaterial({
  map: trousersMaps.map,
  bumpMap: trousersMaps.bumpMap,
  bumpScale: 0.004,
  roughness: 0.86,
  metalness: 0.0,
  sheen: 0.2,
  sheenRoughness: 0.85,
  sheenColor: new THREE.Color(0x464952),
  envMapIntensity: 0.42,
});

const shoeMat = new THREE.MeshPhysicalMaterial({
  color: 0x181a1f,
  roughness: 0.38,
  metalness: 0.06,
  clearcoat: 0.32,
  clearcoatRoughness: 0.28,
});

const skinMat = new THREE.MeshPhysicalMaterial({
  map: skinMaps.map,
  bumpMap: skinMaps.bumpMap,
  bumpScale: 0.0020,
  roughnessMap: skinMaps.roughnessMap,
  roughness: 1.0,
  metalness: 0.0,
  sheen: 0.12,
  sheenRoughness: 0.78,
  sheenColor: new THREE.Color(0xdcb89a),
  envMapIntensity: 0.36,
});

const nailMat = new THREE.MeshPhysicalMaterial({
  color: 0xd6b6a2,
  roughness: 0.38,
  clearcoat: 0.40,
  clearcoatRoughness: 0.24,
});

// Torso with photo-mapped navy polo (preserves chest MW crest, placket, buttons & fabric folds)
// Broad, smoothly sloped upper shoulders transition continuously into sleeves with no ball caps
const torso = sculpt(
  person,
  [
    [0, 0.53, 0, 0.17, 0.12],
    [0, 0.58, 0.008, 0.247, 0.165],
    [0, 0.603, 0.014, 0.257, 0.17],
    [0, 0.622, 0.008, 0.25, 0.164],
    [0, 0.65, 0.016, 0.248, 0.17],
    [0, 0.68, 0.007, 0.244, 0.165],
    [0, 0.72, 0.01, 0.238, 0.163],
    [0, 0.8, -0.01, 0.229, 0.157],
    [0, 0.925, -0.024, 0.244, 0.158],
    [0, 1.032, -0.028, 0.268, 0.148],
    [0, 1.096, -0.032, 0.264, 0.132],
    [0, 1.132, -0.032, 0.194, 0.104],
    [0, 1.158, -0.032, 0.098, 0.082],
    [0, 1.170, -0.034, 0.074, 0.070],
  ],
  poloSleeveMat
);

const shirtTexture = texLoader.load('assets/polo.jpg', () => { redraw = true; });
shirtTexture.colorSpace = THREE.SRGBColorSpace;
shirtTexture.anisotropy = maxAnisotropy;

// Clamped to pure navy fabric rows (v >= 124) so pale neck skin from polo.jpg never leaks onto the collar base
const sourceRows = [
  [0.53, 875, 575, 276],
  [0.58, 847, 575, 285],
  [0.65, 733, 570, 274],
  [0.8, 546, 565, 278],
  [0.93, 350, 569, 274],
  [1.035, 198, 567, 278],
  [1.100, 146, 568, 250],
  [1.140, 132, 568, 170],
  [1.175, 124, 568, 96],
];
const posAttr = torso.geometry.attributes.position;
const uvAttr = torso.geometry.attributes.uv;
for (let i = 0; i < posAttr.count; i++) {
  const y = posAttr.getY(i);
  const j = Math.max(1, sourceRows.findIndex((r) => r[0] >= y));
  const a = sourceRows[j - 1];
  const b = sourceRows[j];
  const t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const x = Math.cos(((i % 48) / 48) * 2 * Math.PI);
  const v = THREE.MathUtils.lerp(a[1], b[1], t);
  const back = Math.sin(((i % 48) / 48) * 2 * Math.PI) < 0;
  uvAttr.setXY(
    i,
    (back ? 460 + x * 70 : THREE.MathUtils.lerp(a[2], b[2], t) + x * THREE.MathUtils.lerp(a[3], b[3], t)) / 1280,
    1 - (back ? 380 + (1.15 - y) * 500 : v) / 939
  );
}
torso.material = new THREE.MeshPhysicalMaterial({
  map: shirtTexture,
  bumpMap: poloMaps.bumpMap,
  bumpScale: 0.0028,
  roughness: 0.92,
  metalness: 0.0,
  sheen: 0.28,
  sheenRoughness: 0.85,
  sheenColor: new THREE.Color(0x525a76),
  envMapIntensity: 0.45,
});

// Seamless Anatomical Neck seated naturally inside the closed polo collar
sculpt(
  person,
  [
    [0.002, 1.120, -0.034, 0.070, 0.066],
    [0.002, 1.160, -0.034, 0.062, 0.061],
    [0.002, 1.202, -0.034, 0.059, 0.059],
    [0.002, 1.248, -0.034, 0.058, 0.058],
  ],
  skinMat,
  36
);

// Closed, Tailored 360-degree Navy Polo Collar (hugs the neck snugly with zero seam or nubs)
const collarRingPts = [];
for (let i = 0; i < 32; i++) {
  const a = (i / 32) * Math.PI * 2;
  const rx = 0.072;
  const rz = 0.068;
  const x = Math.sin(a) * rx;
  const z = -0.034 - Math.cos(a) * rz;
  const y = 1.168 + Math.cos(a) * 0.012;
  collarRingPts.push(new THREE.Vector3(x, y, z));
}
const collarCurve = new THREE.CatmullRomCurve3(collarRingPts, true);
const collarStand = surface(
  person,
  new THREE.TubeGeometry(collarCurve, 48, 0.0145, 14, true),
  poloCollarMat
);
collarStand.scale.set(1, 1.28, 1);
collarStand.position.y = -0.328;

// Closed navy front collar base / placket throat seal so no hollow interior is ever visible
sculpt(
  person,
  [
    [0.002, 1.132, 0.022, 0.046, 0.020],
    [0.002, 1.152, 0.025, 0.036, 0.017],
    [0.002, 1.166, 0.022, 0.024, 0.013],
  ],
  poloCollarMat,
  24
);

// Smooth flat-lying folded polo collar lapel wrapping naturally over the upper clavicle
for (const side of [-1, 1]) {
  sculpt(
    person,
    [
      [side * 0.028, 1.150, 0.034, 0.008, 0.015],
      [side * 0.066, 1.152, 0.022, 0.010, 0.019],
      [side * 0.088, 1.160, -0.012, 0.010, 0.018],
      [side * 0.082, 1.170, -0.056, 0.010, 0.016],
      [side * 0.052, 1.178, -0.092, 0.009, 0.014],
      [side * 0.012, 1.180, -0.104, 0.008, 0.012],
    ],
    poloCollarMat,
    20
  );
}

// Limbs, Continuous Sleeves (NO ball-joint shoulder caps, NO dark hem rings), Legs & Realistic Hands
for (const h of [-1, 1]) {
  const s = (rows) => rows.map(([x, ...rest]) => [x * h, ...rest]);

  // Seated legs in dark charcoal twill trousers
  sculpt(
    person,
    s([
      [0.095, 0.535, 0, 0.107, 0.116],
      [0.126, 0.563, 0.12, 0.124, 0.105],
      [0.14, 0.563, 0.25, 0.111, 0.095],
      [0.15, 0.541, 0.366, 0.092, 0.088],
      [0.15, 0.498, 0.405, 0.084, 0.085],
      [0.151, 0.411, 0.409, 0.071, 0.071],
      [0.148, 0.29, 0.389, 0.072, 0.077],
      [0.149, 0.172, 0.39, 0.056, 0.06],
      [0.148, 0.078, 0.405, 0.055, 0.057],
    ]),
    trousersMat
  );

  // Dark formal shoe + floor contact shadow
  oval(person, shoeMat, [h * 0.148, 0.052, 0.455], [0.068, 0.052, 0.124]);
  const shoeShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.34),
    new THREE.MeshBasicMaterial({ map: shadowTight, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shoeShadow.rotation.x = -Math.PI / 2;
  shoeShadow.position.set(h * 0.148, 0.0024, 0.455);
  person.add(shoeShadow);

  // Smooth continuous bare arm emerging cleanly from inside the lower polo sleeve down to wrist
  sculpt(
    person,
    s([
      [0.268, 0.992, -0.014, 0.058, 0.060],
      [0.291, 0.917, 0.001, 0.066, 0.066],
      [0.315, 0.827, 0.035, 0.062, 0.065],
      [0.326, 0.778, 0.078, 0.060, 0.060],
      [0.313, 0.756, 0.129, 0.064, 0.062],
      [0.286, 0.722, 0.213, 0.052, 0.049],
      [0.243, 0.683, 0.292, 0.034, 0.033],
      [0.229, 0.673, 0.315, 0.035, 0.027],
    ]),
    skinMat
  );

  // Continuous, tangentially blended navy polo sleeve — flows flush off the torso shoulder slope
  // (no bare-arm poke-through, no ball caps, no seam rings)
  sculpt(
    person,
    s([
      [0.156, 1.080, -0.032, 0.046, 0.072],
      [0.210, 1.064, -0.028, 0.063, 0.084],
      [0.250, 1.032, -0.022, 0.072, 0.085],
      [0.273, 0.985, -0.012, 0.075, 0.082],
      [0.287, 0.940, -0.003, 0.074, 0.079],
      [0.292, 0.916, 0.001, 0.072, 0.076],
    ]),
    poloSleeveMat
  );

  // Palm resting naturally on the thigh
  sculpt(
    person,
    s([
      [0.244, 0.684, 0.29, 0.03, 0.025],
      [0.229, 0.673, 0.314, 0.037, 0.026],
      [0.21, 0.66, 0.342, 0.045, 0.025],
      [0.195, 0.647, 0.365, 0.044, 0.021],
      [0.19, 0.641, 0.375, 0.038, 0.016],
    ]),
    skinMat
  );

  // 4 Articulated fingers with gentle curvature & natural fingernails
  for (let i = 0; i < 4; i++) {
    const x = 0.162 + i * 0.020;
    const len = [0.075, 0.082, 0.077, 0.061][i];
    const nail = oval(person, nailMat, [h * (x - 0.016), 0.605, 0.379 + len], [0.006, 0.0025, 0.007]);
    nail.rotation.x = 0.65;
    sculpt(
      person,
      s([
        [x + 0.01, 0.649, 0.357, 0.012, 0.014],
        [x, 0.641, 0.377, 0.011, 0.013],
        [x - 0.011, 0.626, 0.38 + len * 0.46, 0.01, 0.011],
        [x - 0.016, 0.608, 0.38 + len * 0.82, 0.009, 0.009],
        [x - 0.017, 0.599, 0.38 + len, 0.006, 0.007],
        [x - 0.017, 0.597, 0.383 + len, 0.001, 0.001],
      ]),
      skinMat,
      16
    );
  }

  // Thumb resting inward on thigh with fingernail
  sculpt(
    person,
    s([
      [0.196, 0.667, 0.322, 0.021, 0.019],
      [0.177, 0.664, 0.332, 0.018, 0.016],
      [0.149, 0.655, 0.349, 0.013, 0.012],
      [0.139, 0.648, 0.36, 0.011, 0.01],
      [0.136, 0.647, 0.364, 0.003, 0.003],
    ]),
    skinMat,
    20
  );
  const thumbNail = oval(person, nailMat, [h * 0.140, 0.653, 0.362], [0.006, 0.0022, 0.007]);
  thumbNail.rotation.set(0.3, -h * 0.4, 0);
}

// --- 4. Portrait-Mapped 3D Head (Real Portrait Face Mesh + Fitted Cranium, Ears & Sleek Side-Parted Hair) ---
const imageReady = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

const hairMat = new THREE.MeshPhysicalMaterial({
  map: hairMaps.map,
  bumpMap: hairMaps.bumpMap,
  bumpScale: 0.008,
  roughness: 0.64,
  metalness: 0.01,
  sheen: 0.32,
  sheenRoughness: 0.56,
  sheenColor: new THREE.Color(0x5c4636),
  envMapIntensity: 0.42,
  side: THREE.DoubleSide,
});

const craniumMaps = createCraniumMaps(maxAnisotropy);
const craniumMat = new THREE.MeshPhysicalMaterial({
  map: craniumMaps.map,
  bumpMap: craniumMaps.bumpMap,
  bumpScale: 0.0028,
  roughness: 0.74,
  metalness: 0.0,
  sheen: 0.10,
  sheenRoughness: 0.80,
  sheenColor: new THREE.Color(0xd2ae92),
  envMapIntensity: 0.30,
});

/**
 * Builds the seamless 3D cranium, jaw underside, and anatomical ears in headGroup local space (meters),
 * snugly backing `portrait-face.glb` with zero gaps from any orbit angle.
 */
function buildCraniumAndEars() {
  const group = new THREE.Group();
  group.name = 'craniumAndEars';

  // Parametric anatomical skull + tapered jaw (u = 0.5 at +Z front, v = 0 crown -> 1 chin/neck)
  const segU = 64;
  const segV = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const phi = v * Math.PI; // 0 = top (+Y), PI = bottom (-Y)
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const az = (u - 0.5) * Math.PI * 2; // 0 = +Z front
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      // Slightly narrower than the portrait face mesh cheeks (0.0825m) and recessed well behind
      // the eye sockets (+0.049m) so the cranium NEVER pokes through the eyes or cheeks
      let rx = 0.0775;
      let ry = 0.105;
      let rz = cosA > 0 ? 0.064 : 0.102;

      // Taper the lower jaw/chin naturally inward
      const lowerMask = THREE.MathUtils.smoothstep(v, 0.55, 0.96);
      rx *= 1 - 0.26 * lowerMask;
      if (cosA > 0) {
        rz *= 1 - 0.15 * lowerMask;
      }

      const x = sinA * sinP * rx;
      const y = cosP * ry + 0.004;
      const z = cosA * sinP * rz - 0.018;

      positions.push(x, y, z);
      uvs.push(u, v);

      if (j < segV && i < segU) {
        const a = j * (segU + 1) + i;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const skullGeo = new THREE.BufferGeometry();
  skullGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  skullGeo.setIndex(indices);
  skullGeo.computeVertexNormals();
  surface(group, skullGeo, craniumMat);

  // Subtle sculpted anatomical ears matching the portrait
  for (const side of [-1, 1]) {
    const ear = surface(group, new THREE.SphereGeometry(1, 20, 16), skinMat);
    ear.scale.set(0.0115, 0.028, 0.017);
    ear.position.set(side * 0.0805, -0.009, -0.016);
    ear.rotation.set(0.14, side * 0.26, -side * 0.12);

    // Subtle ear lobe
    const lobe = surface(group, new THREE.SphereGeometry(1, 14, 12), skinMat);
    lobe.scale.set(0.0085, 0.011, 0.010);
    lobe.position.set(side * 0.0785, -0.032, -0.014);
  }

  return group;
}

/**
 * Builds sleek, sculpted 3D dark-brown hair matched directly to the portrait:
 * clear side part on viewer's left, smooth diagonal sweep across the top to viewer's right,
 * neat short tapered sides hugging the temples & sideburns, and clean tapered nape.
 * All coordinates are in `headGroup` local space (meters).
 */
function buildPortraitHair(mat) {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'portraitHair';

  const segU = 96;
  const segV = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Broad, natural rounded male cranial dome (superellipsoid profile so upper temples are full, never pointy)
  const cy = 0.012;
  const ry = 0.114;

  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = crown apex, 1 = hairline / temple / sideburn / nape perimeter
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const az = (u - 0.5) * Math.PI * 2; // 0 = +Z front center, -PI/2 = viewer-left, +PI/2 = viewer-right
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      // Perimeter Y profile matching the portrait's exact hairline:
      // - Front forehead (cosA > 0): exposes forehead cleanly above brows, with a clear side-part
      //   reveal on viewer's left (sinA ~ -0.45) sweeping smoothly across toward viewer's right temple.
      // - Sides (|az| ~ PI/2): neat short tapered sides framing the temples above the ears.
      // - Back (cosA < 0): clean tapered nape hugging the lower skull.
      let perimY;
      if (cosA >= 0) {
        const frontW = Math.pow(cosA, 0.72);
        const partNotch = Math.exp(-Math.pow((sinA + 0.48) / 0.28, 2)) * 0.012;
        const rightSweep = THREE.MathUtils.clamp((sinA + 0.34) * 0.014, -0.003, 0.016);
        const foreheadY = 0.074 + partNotch - rightSweep;
        const sideY = -0.006;
        perimY = THREE.MathUtils.lerp(sideY, foreheadY, frontW);
      } else {
        const backW = Math.pow(-cosA, 0.85);
        const sideY = -0.006;
        const napeY = -0.056;
        perimY = THREE.MathUtils.lerp(sideY, napeY, backW);
      }

      const thetaPerim = Math.acos(THREE.MathUtils.clamp((perimY - cy) / ry, -0.94, 0.94));
      const theta = v * thetaPerim;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Superellipsoid fullness: keeps upper temples & swept top naturally full (matches portrait's broad silhouette)
      const horizFull = Math.pow(Math.max(0.0001, sinT), 0.72);
      const vertDome = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.84);

      let rx = 0.095;
      let rz = cosA > 0 ? 0.104 : 0.112;

      // Gently tuck only the very bottom edge on the sides/nape so it hugs the head neatly
      const sideTuck = 1 - 0.06 * THREE.MathUtils.smoothstep(v, 0.82, 1.0) * (1 - Math.max(0, cosA));
      rx *= sideTuck;

      let x = sinA * rx * horizFull;
      let y = cy + ry * vertDome;
      let z = cosA * rz * horizFull - 0.014;

      // Balanced upper-left temple fullness so the silhouette matches the portrait's neat rounded crown
      const leftCorner = THREE.MathUtils.smoothstep(-x, 0.032, 0.075) * THREE.MathUtils.smoothstep(y, 0.045, 0.105);
      x -= leftCorner * 0.004;
      y += leftCorner * 0.005;

      // Crisp subtle side-part groove on viewer's left (x ~ -0.048m) on the upper scalp
      const partDist = Math.abs(x - (-0.048));
      const upperMask = THREE.MathUtils.smoothstep(y, 0.074, 0.116);
      const partGroove = Math.exp(-Math.pow(partDist / 0.012, 2)) * upperMask * 0.0030;
      y -= partGroove;

      // Smooth asymmetric swept volume across the top toward viewer's right (sleek, moderate — NO curls!)
      const rightVol = THREE.MathUtils.smoothstep(x, -0.044, 0.018) * (1 - THREE.MathUtils.smoothstep(x, 0.060, 0.092));
      const topVol = THREE.MathUtils.smoothstep(y, 0.068, 0.120) * (0.55 + 0.45 * Math.max(0, cosA));
      y += rightVol * topVol * 0.0065;
      z += rightVol * topVol * Math.max(0, cosA) * 0.0055;

      // Very delicate directional hair strand texture relief (zero curls or lumps)
      const fineSweep = Math.sin(x * 110 + z * 55) * 0.00055 * Math.sin(v * Math.PI);
      x += sinA * fineSweep;
      y += fineSweep * 0.5;
      z += cosA * fineSweep;

      positions.push(x, y, z);
      uvs.push(u * 2.4 + v * 0.30, v * 1.4);

      if (j < segV && i < segU) {
        const a = j * (segU + 1) + i;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const baseGeo = new THREE.BufferGeometry();
  baseGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  baseGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  baseGeo.setIndex(indices);
  baseGeo.computeVertexNormals();
  surface(hairGroup, baseGeo, mat);

  // Subtle tapered sideburn bridges connecting temples cleanly down into the short beard
  for (const side of [-1, 1]) {
    sculpt(
      hairGroup,
      [
        [side * 0.081, 0.014, 0.006, 0.0055, 0.013],
        [side * 0.081, -0.010, 0.007, 0.005, 0.012],
        [side * 0.077, -0.032, 0.009, 0.004, 0.009],
      ],
      mat,
      14
    );
  }

  return hairGroup;
}

const headGroup = new THREE.Group();
headGroup.name = 'portraitHeadGroup';
headGroup.position.set(0.002, 1.306, -0.026);
person.add(headGroup);

headGroup.add(buildCraniumAndEars());
headGroup.add(buildPortraitHair(hairMat));

Promise.all([
  new Promise((resolve, reject) => loader.load('assets/portrait-face.glb', resolve, undefined, reject)),
  imageReady('assets/portrait.jpg'),
]).then(([{ scene: faceModel }, portraitImg]) => {
  const faceMaps = createPortraitFaceMaps(portraitImg, maxAnisotropy);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceMaps.map,
    roughnessMap: faceMaps.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.24,
    side: THREE.DoubleSide,
  });

  faceModel.traverse((o) => {
    if (o.isMesh) {
      o.geometry.computeVertexNormals();
      o.material = faceMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Back the two MediaPipe eye openings with curved portrait-mapped eye patches so the man's real
  // brown eyes from the portrait show cleanly with a subtle lifelike corneal glint (no blank stare!)
  const eyeBackMat = new THREE.MeshPhysicalMaterial({
    map: faceMaps.map,
    roughness: 0.18,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  const eyeSockets = [
    { cx: -0.1476, cy: 0.1583, cz: 0.0065, w: 0.18, h: 0.085, cu: 0.4537, cv: 0.3445 },
    { cx: 0.1435, cy: 0.1536, cz: 0.0025, w: 0.18, h: 0.085, cu: 0.5993, cv: 0.3468 },
  ];
  for (const sock of eyeSockets) {
    const geo = new THREE.PlaneGeometry(sock.w, sock.h, 8, 6);
    const p = geo.attributes.position;
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const ly = p.getY(i);
      // Gentle forward eyeball curvature sitting just behind the eyelid rim
      const curveZ = -0.011 - (lx * lx * 0.65 + ly * ly * 1.4);
      p.setXYZ(i, sock.cx + lx, sock.cy + ly, sock.cz + curveZ);
      uvAttr.setXY(i, sock.cu + lx * 0.5, sock.cv - ly * 0.5);
    }
    geo.computeVertexNormals();
    const eyeMesh = new THREE.Mesh(geo, eyeBackMat);
    faceModel.add(eyeMesh);
  }

  // Scale MediaPipe 468-landmark face mesh to adult head proportions (~18.5cm hairline-to-chin)
  // and pitch upright (-0.21 rad) so forehead, eyes, nose, mouth, and beard face calmly forward
  faceModel.scale.setScalar(0.244);
  faceModel.rotation.x = -0.21;
  faceModel.position.set(0.0, -0.012, 0.056);
  headGroup.add(faceModel);
  redraw = true;
});

// --- 5. Soft Architectural Office Lighting ---
const hemiLight = new THREE.HemisphereLight(0xfff7ea, 0xd8cab8, 1.15);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff2dc, 1.45);
keyLight.position.set(0.85, 2.58, 1.35);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.4;
keyLight.shadow.camera.far = 9.0;
keyLight.shadow.camera.left = -2.8;
keyLight.shadow.camera.right = 2.8;
keyLight.shadow.camera.top = 2.8;
keyLight.shadow.camera.bottom = -2.8;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

// Soft overhead LED ceiling panel glow light
const ceilingLight = new THREE.PointLight(0xfff4e2, 2.2, 7.5, 1.6);
ceilingLight.position.set(0.02, 2.56, 0.08);
scene.add(ceilingLight);

// Gentle front-left fill bounce (keeps face, collar & hands softly modelled)
const fillLight = new THREE.PointLight(0xfff1dc, 0.85, 8.0, 1.5);
fillLight.position.set(-1.25, 1.95, 1.05);
scene.add(fillLight);

// --- 6. Calibrated Photographic Relief for Photo Angle ---
const refAspect = 1280 / 939;
const photoPos = vec([0.045, 1.14, 1.19]);
const photoLook = vec([0.045, 0.919, -0.08]);
const photoCamera = new THREE.PerspectiveCamera(33, refAspect, 0.025, 40);
photoCamera.position.copy(photoPos);
photoCamera.lookAt(photoLook);
photoCamera.updateMatrixWorld();

const relief = new THREE.Group();
scene.add(relief);
const reliefMats = [];

function makeRelief(depth, img, foreground) {
  const w = 256;
  const h = 188;
  const c = document.createElement('canvas');
  c.width = w + 1;
  c.height = h + 1;
  const ctx = c.getContext('2d');
  ctx.drawImage(depth, 0, 0, w + 1, h + 1);
  const values = ctx.getImageData(0, 0, w + 1, h + 1).data;
  const points = [];
  const uv = [];
  const triangles = [];
  const dir = new THREE.Vector3();
  photoCamera.getWorldDirection(dir);
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      const i = y * (w + 1) + x;
      const u = x / w;
      const v = y / h;
      const ray = vec([u * 2 - 1, 1 - v * 2, 0.5]).unproject(photoCamera).sub(photoPos).normalize();
      const d = (2.65 - (values[i * 4] / 255) * 1.72) - (foreground ? 0.001 : 0);
      const point = ray.multiplyScalar(d / ray.dot(dir)).add(photoPos);
      points.push(...point.toArray());
      uv.push(u, 1 - v);
      if (x < w && y < h) triangles.push(i, i + w + 1, i + 1, i + 1, i + w + 1, i + w + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  const map = new THREE.Texture(img);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map,
    toneMapped: false,
    transparent: true,
    alphaTest: foreground ? 0.02 : 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = foreground ? 101 : 100;
  mesh.frustumCulled = false;
  mat.depthTest = false;
  relief.add(mesh);
  reliefMats.push(mat);
}

// Track all non-relief scene objects so Photo Angle swaps cleanly
const originalObjects = scene.children.filter((o) => o !== relief && !o.isLight);

// --- 7. Camera Presets, Toggles & UI Wiring ---
let active = 'face';
let warm = true;
let locked = true;
let transition = null;

const names = {
  face: 'Portrait Likeness',
  profile: '3/4 Portrait',
  person: 'Seated Figure',
  photo: 'Photo Angle',
  quarter: '3/4 Room',
  top: 'Top-Down',
};

const presets = {
  face: [vec([0.04, 1.32, 0.42]), vec([0.002, 1.30, -0.156]), 30],
  profile: [vec([0.36, 1.33, 0.30]), vec([0.002, 1.30, -0.156]), 32],
  person: [vec([0.28, 1.31, 1.44]), vec([0, 0.99, -0.06]), 38],
  photo: [photoPos, photoLook, 33],
  quarter: [vec([5, 4.35, 6.35]), vec([0, 1.13, 0]), 39],
  top: [vec([0, 9, 0.001]), vec([0, 0.6, 0]), 34],
};

const btnCeiling = document.querySelector('#btn-ceiling');
const btnLight = document.querySelector('#btn-light');
const btnOrbit = document.querySelector('#btn-orbit');
const stage = document.querySelector('#stage');

function setCeiling(closed) {
  redraw = true;
  ceilingGroup.visible = closed;
  document.querySelector('#ceilingstate').textContent = closed ? 'Closed' : 'Cutaway';
  btnCeiling.querySelector('i').classList.toggle('on', closed);
  btnCeiling.setAttribute('aria-pressed', String(closed));
}

let preferredCeiling = true;
btnCeiling.onclick = () => {
  preferredCeiling = !ceilingGroup.visible;
  setCeiling(preferredCeiling);
};

btnLight.onclick = () => {
  redraw = true;
  warm = !warm;
  scene.environment = warm ? warmEnv : daylightEnv;
  keyLight.color.setHex(warm ? 0xfff2dc : 0xe2eeff);
  hemiLight.color.setHex(warm ? 0xfff7ea : 0xe4f0ff);
  hemiLight.groundColor.setHex(warm ? 0xd8cab8 : 0xc8d0dc);
  ceilingLight.color.setHex(warm ? 0xfff4e2 : 0xeef6ff);
  fillLight.color.setHex(warm ? 0xfff1dc : 0xf0f6ff);
  diffuserMat.emissive.setHex(warm ? 0xfff3dc : 0xe8f3ff);
  ceilingGlowMat.color.setHex(warm ? 0xffffff : 0xdcecff);
  reliefMats.forEach((m) => m.color.setHex(warm ? 0xfffcf8 : 0xeaf3ff));
  document.querySelector('#lightstate').textContent = warm ? 'Warm' : 'Daylight';
  btnLight.querySelector('i').classList.toggle('on', warm);
  btnLight.setAttribute('aria-pressed', String(warm));
};

function fit(preset) {
  const [pos, look, fov] = presets[preset];
  const aspect = stage.clientWidth / stage.clientHeight;
  const minimum = preset === 'photo' ? refAspect : preset === 'face' || preset === 'profile' ? 0.85 : preset === 'person' ? 0.9 : 1.55;
  const actual = THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, minimum / aspect))
  );
  return { pos, look, fov: actual };
}

function orbit(on) {
  controls.autoRotate = on;
  controls.autoRotateSpeed = 1;
  btnOrbit.classList.toggle('active', on);
  btnOrbit.setAttribute('aria-pressed', String(on));
}

function setPreset(name, instant = false) {
  active = name;
  locked = true;
  orbit(false);
  setCeiling(name === 'top' ? false : preferredCeiling);
  const p = fit(name);
  transition = instant
    ? null
    : { ...p, start: performance.now(), from: camera.position.clone(), focus: controls.target.clone(), f: camera.fov };
  if (instant) {
    camera.position.copy(p.pos);
    controls.target.copy(p.look);
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
    controls.update();
  }
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === name);
    b.setAttribute('aria-pressed', String(b.dataset.cam === name));
  });
  document.querySelector('#viewname').textContent = names[name];
}

function free() {
  locked = false;
  transition = null;
  document.querySelector('#viewname').textContent = 'Free orbit';
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.classList.remove('active');
    b.setAttribute('aria-pressed', 'false');
  });
}

controls.addEventListener('start', free);
btnOrbit.onclick = () => {
  free();
  orbit(!controls.autoRotate);
};
document.querySelectorAll('[data-cam]').forEach((b) => {
  b.onclick = () => setPreset(b.dataset.cam);
});
document.querySelector('#btn-ref').onclick = (e) => {
  const el = document.querySelector('#ref-card');
  el.hidden = !el.hidden;
  e.currentTarget.setAttribute('aria-pressed', String(!el.hidden));
};

const dialog = document.querySelector('#refdialog');
document.querySelector('#expandref').onclick = () => dialog.showModal();
document.querySelector('#closeref').onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
document.querySelector('#fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.querySelector('.view').requestFullscreen();
};

for (const [id, k] of [['zoomin', 0.84], ['zoomout', 1.19]]) {
  document.querySelector('#' + id).onclick = () => {
    locked = false;
    transition = null;
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * k, controls.minDistance, controls.maxDistance));
    camera.position.copy(controls.target).add(offset);
    controls.update();
  };
}

new ResizeObserver(() => {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  if (locked) setPreset(active, true);
}).observe(stage);

setPreset('face', true);

Promise.all(['assets/depth.png', 'assets/room_source.jpg', 'assets/cutout.png'].map(imageReady)).then(
  ([depth, background, cutout]) => {
    makeRelief(depth, background, false);
    makeRelief(depth, cutout, true);
    redraw = true;
  }
);

const photoDir = photoPos.clone().sub(photoLook).normalize();
const direction = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  if (transition) {
    const t = Math.min(1, (performance.now() - transition.start) / 560);
    const s = t * t * (3 - 2 * t);
    redraw = true;
    camera.position.lerpVectors(transition.from, transition.pos, s);
    controls.target.lerpVectors(transition.focus, transition.look, s);
    camera.fov = THREE.MathUtils.lerp(transition.f, transition.fov, s);
    camera.updateProjectionMatrix();
    if (t === 1) transition = null;
  }
  controls.update();
  if (!redraw) return;
  redraw = false;

  const angle = direction.copy(camera.position).sub(controls.target).normalize().angleTo(photoDir);
  const deviation = Math.max(
    angle * 4,
    camera.position.distanceTo(photoPos) * 1.6,
    controls.target.distanceTo(photoLook) * 2
  );
  const alpha = active === 'photo' || transition ? 1 - THREE.MathUtils.smoothstep(deviation, 0.03, 0.38) : 0;
  relief.visible = alpha > 0.001;
  reliefMats.forEach((m) => { m.opacity = alpha; });
  originalObjects.forEach((o) => { o.visible = !(alpha > 0.999 && relief.children.length); });
  scene.background.setHex(alpha > 0.999 ? 0x292a2d : 0x36393e);
  renderer.render(scene, camera);
}

animate();
