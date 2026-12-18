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
} from './textures.js';

let redraw = true;
THREE.DefaultLoadingManager.onLoad = () => { redraw = true; };

const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x36393e);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 140);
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
controls.minDistance = 0.55;
controls.maxDistance = 18;
controls.maxPolarAngle = Math.PI * 0.94;

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

// --- 1. Realistic Textured Room Shell ---
const {
  ceilingGroup,
  diffuserMat,
  ceilingGlowMat,
} = buildRoom(scene, maxAnisotropy, () => { redraw = true; });

// --- 2. Realistic Office Furniture & Props ---
const { shadowTight } = buildFurniture(
  scene,
  loader,
  () => { redraw = true; },
  maxAnisotropy
);

// --- 3. Seated Person (Navy Polo with Crest, Dark Trousers, Fair Portrait Face) ---
// Seated on the black mesh cantilever chair on the left side of the long table,
// directly in front of the two open pink laptops, facing +X toward the table & room.
const person = new THREE.Group();
person.name = 'personGroup';
person.position.set(-2.42, 0, 0.80);
person.rotation.y = Math.PI / 2;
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
  bumpScale: 0.004,
  roughnessMap: poloMaps.roughnessMap,
  roughness: 0.92,
  metalness: 0.0,
  sheen: 0.32,
  sheenRoughness: 0.85,
  sheenColor: new THREE.Color(0x525a76),
  envMapIntensity: 0.45,
});

const poloCollarMat = new THREE.MeshPhysicalMaterial({
  map: poloMaps.map,
  bumpMap: poloMaps.bumpMap,
  bumpScale: 0.0042,
  roughnessMap: poloMaps.roughnessMap,
  color: 0xffffff,
  roughness: 0.91,
  metalness: 0.0,
  sheen: 0.30,
  sheenRoughness: 0.85,
  sheenColor: new THREE.Color(0x525a76),
  envMapIntensity: 0.45,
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
  sheen: 0.08,
  sheenRoughness: 0.80,
  sheenColor: new THREE.Color(0xdcb89e),
  envMapIntensity: 0.32,
});

const nailMat = new THREE.MeshPhysicalMaterial({
  color: 0xd4b29c,
  roughness: 0.38,
  clearcoat: 0.42,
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

// Seamless Anatomical Neck seated naturally inside the closed polo collar (extends up into head base)
sculpt(
  person,
  [
    [0.002, 1.116, -0.036, 0.073, 0.069],
    [0.002, 1.156, -0.036, 0.065, 0.064],
    [0.003, 1.196, -0.038, 0.062, 0.062],
    [0.004, 1.242, -0.040, 0.061, 0.062],
    [0.004, 1.278, -0.042, 0.062, 0.064],
  ],
  skinMat,
  36
);

// Closed, Tailored 360-degree Navy Polo Collar (hugs the neck snugly with zero seam or open gap)
const collarRingPts = [];
for (let i = 0; i < 32; i++) {
  const a = (i / 32) * Math.PI * 2;
  const rx = 0.070;
  const rz = 0.067;
  const x = Math.sin(a) * rx;
  const z = -0.036 - Math.cos(a) * rz;
  // Slightly higher at back of neck, dipping smoothly toward front placket
  const y = 1.168 + Math.cos(a) * 0.011;
  collarRingPts.push(new THREE.Vector3(x, y, z));
}
const collarCurve = new THREE.CatmullRomCurve3(collarRingPts, true);
const collarStand = surface(
  person,
  new THREE.TubeGeometry(collarCurve, 48, 0.0155, 14, true),
  poloCollarMat
);
collarStand.scale.set(1, 1.32, 1);
collarStand.position.y = -0.374;

// Closed navy front collar base / placket throat seal so no hollow interior is ever visible
sculpt(
  person,
  [
    [0.002, 1.132, 0.022, 0.042, 0.022],
    [0.002, 1.152, 0.026, 0.034, 0.018],
    [0.002, 1.166, 0.022, 0.022, 0.014],
  ],
  poloCollarMat,
  24
);

// Left & right tailored folded polo collar wings resting flush on the upper chest/clavicle
for (const side of [-1, 1]) {
  sculpt(
    person,
    [
      [side * 0.012, 1.158, 0.034, 0.011, 0.014],
      [side * 0.046, 1.152, 0.036, 0.014, 0.022],
      [side * 0.084, 1.156, 0.012, 0.013, 0.024],
      [side * 0.088, 1.168, -0.034, 0.012, 0.020],
      [side * 0.064, 1.178, -0.082, 0.011, 0.016],
      [side * 0.014, 1.182, -0.104, 0.010, 0.014],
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

  // Smooth continuous bare arm from inside sleeve down to wrist (fair warm skin)
  sculpt(
    person,
    s([
      [0.242, 1.072, -0.032, 0.060, 0.064],
      [0.269, 1.008, -0.015, 0.065, 0.069],
      [0.291, 0.917, 0.001, 0.068, 0.068],
      [0.315, 0.827, 0.035, 0.062, 0.065],
      [0.326, 0.778, 0.078, 0.060, 0.060],
      [0.313, 0.756, 0.129, 0.064, 0.062],
      [0.286, 0.722, 0.213, 0.052, 0.049],
      [0.243, 0.683, 0.292, 0.034, 0.033],
      [0.229, 0.673, 0.315, 0.035, 0.027],
    ]),
    skinMat
  );

  // Continuous, tangentially blended navy polo sleeve — flows smoothly off the torso shoulder yoke
  // (flat-sloped top profile with matched polo fabric color: NO ball caps, NO rings, NO seam!)
  sculpt(
    person,
    s([
      [0.125, 1.118, -0.032, 0.052, 0.082],
      [0.182, 1.096, -0.030, 0.068, 0.098],
      [0.232, 1.058, -0.023, 0.076, 0.096],
      [0.268, 0.996, -0.012, 0.078, 0.086],
      [0.287, 0.942, -0.003, 0.076, 0.081],
      [0.292, 0.918, 0.001, 0.073, 0.077],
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

// --- 4. Photo-Mapped Portrait Face (portrait-face.glb), Anatomical Cranium, Ears, Beard Blend & Swept Hair ---
const hairMat = new THREE.MeshPhysicalMaterial({
  map: hairMaps.map,
  bumpMap: hairMaps.bumpMap,
  bumpScale: 0.022,
  color: 0xb8a392, // Rich deep dark-brown matching portrait hair
  roughness: 0.56,
  metalness: 0.02,
  sheen: 0.38,
  sheenRoughness: 0.54,
  sheenColor: new THREE.Color(0x6b4b35),
  envMapIntensity: 0.55,
  side: THREE.DoubleSide,
});

const beardUnderMat = new THREE.MeshPhysicalMaterial({
  map: hairMaps.map,
  bumpMap: hairMaps.bumpMap,
  bumpScale: 0.014,
  color: 0x7c695c, // Short dark beard trim blending under the jawline
  roughness: 0.82,
  metalness: 0.0,
  envMapIntensity: 0.35,
});

/**
 * Builds an anatomical ear (outer helix, pinna shell, inner concha) in portrait-face.glb local space.
 */
function buildPortraitEar(side, mat) {
  const ear = new THREE.Group();
  // Main pinna shell
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), mat);
  shell.scale.set(0.052, 0.145, 0.088);
  shell.castShadow = true;
  shell.receiveShadow = true;
  ear.add(shell);

  // Outer curved helix rim
  const helix = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.022, 10, 20, Math.PI * 1.42), mat);
  helix.scale.set(0.75, 1.38, 0.62);
  helix.rotation.y = side * (Math.PI / 2 - 0.18);
  helix.rotation.z = side > 0 ? -0.35 : Math.PI + 0.35;
  helix.position.set(side * 0.012, 0.012, -0.012);
  ear.add(helix);

  // Soft earlobe
  const lobe = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), mat);
  lobe.scale.set(0.036, 0.052, 0.044);
  lobe.position.set(side * 0.004, -0.118, 0.008);
  ear.add(lobe);

  ear.position.set(side * 0.448, 0.015, -0.425);
  ear.rotation.set(0.06, side * 0.30, side * -0.08);
  return ear;
}

/**
 * Builds sculpted 3D dark-brown swept hair matching `assets/portrait.jpg` in `portrait-face.glb` local space:
 * clear side part on viewer's left, diagonal swept volume across the forehead toward viewer's right,
 * tapered temples, sideburns connecting into the beard, and a clean tapered back nape.
 */
function buildPortraitHair(mat) {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'portraitHair';

  const segU = 84;
  const segV = 36;
  // Centered on the anatomical cranium so the hair shell wraps the full crown, sides, occiput & nape
  const cx = 0.0;
  const cy = 0.165;
  const cz = -0.49;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = crown apex, 1 = hairline / temple / ear-arch / nape perimeter
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const az = (u - 0.5) * Math.PI * 2; // 0 = +Z front center, -PI/2 = viewer-left, +PI/2 = viewer-right, +-PI = back
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      // Polar angle extent thetaMax(az): 0 = top crown, PI/2 = equator, >PI/2 = lower occiput/nape
      let thetaMax;
      if (cosA >= 0) {
        const frontW = Math.pow(cosA, 0.72);
        // Side-part lift on viewer's left (sinA ~ -0.48), sweeping lower toward viewer's right
        const partNotch = Math.exp(-Math.pow((sinA + 0.48) / 0.30, 2)) * 0.10;
        const rightSweep = THREE.MathUtils.clamp((sinA + 0.28) * 0.11, -0.02, 0.12);
        const foreheadTheta = 1.02 - partNotch + rightSweep;
        const templeTheta = 1.62;
        thetaMax = THREE.MathUtils.lerp(templeTheta, foreheadTheta, frontW);
      } else {
        const backW = Math.pow(-cosA, 0.70);
        const sideBehindEarTheta = 1.88;
        // Full coverage down the back of the head to a clean tapered nape hairline at the neck
        const napeTheta = 2.54;
        thetaMax = THREE.MathUtils.lerp(sideBehindEarTheta, napeTheta, backW);
      }

      // Gentle arch right over the ears (located around sinA = +-1, cosA ~ +0.12) so ears stay clean
      const earArch =
        Math.exp(-Math.pow((Math.abs(sinA) - 0.98) / 0.12, 2)) *
        Math.exp(-Math.pow((cosA - 0.12) / 0.24, 2));
      thetaMax -= earArch * 0.24;

      const theta = v * thetaMax;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Full cranial ellipsoid hugging outside the cranium on crown, both sides, and entire back
      let rx = 0.482;
      let ry = 0.575;
      // Smoothly blend front vs back Z radius so front meets forehead and back fully envelops occiput
      const frontBlend = THREE.MathUtils.smoothstep(cosA, -0.35, 0.55);
      let rz = THREE.MathUtils.lerp(0.515, 0.655, frontBlend);

      // Neat tapered haircut at the lower sides & nape so it blends smoothly onto the neck
      const lowerBackMask = THREE.MathUtils.smoothstep(theta, 1.55, 2.50) * THREE.MathUtils.smoothstep(cosA, 0.25, -0.55);
      rx *= 1 - 0.10 * lowerBackMask;
      rz *= 1 - 0.09 * lowerBackMask;

      // Subtle hairline perimeter tuck
      const edgeTaper = 1 - 0.032 * THREE.MathUtils.smoothstep(v, 0.88, 1.0);
      rx *= edgeTaper;
      rz *= edgeTaper;

      let x = cx + sinA * sinT * rx;
      let y = cy + cosT * ry;
      let z = cz + cosA * sinT * rz;

      // Subtle sculpted side-part groove along viewer-left (x ~ -0.22) on upper front-crown
      const partDist = Math.abs(x - (-0.22));
      const upperMask = THREE.MathUtils.smoothstep(y, 0.48, 0.70) * THREE.MathUtils.smoothstep(cosA, -0.25, 0.35);
      const partGroove = Math.exp(-Math.pow(partDist / 0.065, 2)) * upperMask * 0.018;
      y -= partGroove;

      // Fuller asymmetric swept top volume rising gently to the right of the side part
      const rightVol = THREE.MathUtils.smoothstep(x, -0.22, 0.06) * (1 - THREE.MathUtils.smoothstep(x, 0.26, 0.46));
      const topVol = THREE.MathUtils.smoothstep(y, 0.44, 0.72) * (0.52 + 0.48 * Math.max(0, cosA));
      y += rightVol * topVol * 0.058;
      z += rightVol * topVol * Math.max(0, cosA) * 0.032;

      // Organic layered wave relief across strands (crown, sides & back)
      const wave =
        (Math.sin(az * 7 + v * 4.5) * 0.007 + Math.cos(az * 13 - v * 6.0) * 0.004) *
        Math.sin(v * Math.PI);
      x += sinA * wave;
      z += cosA * wave;
      y += wave * 0.5;

      positions.push(x, y, z);
      uvs.push(u * 2.6, v * 1.6);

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

  // Layered 3D Swept Forehead & Crown Locks (originating at viewer-left side part, sweeping across to viewer-right)
  const sweptLocks = [
    [
      [-0.22, 0.58, 0.05, 0.042, 0.022],
      [-0.08, 0.56, 0.15, 0.072, 0.028],
      [0.09, 0.51, 0.16, 0.076, 0.030],
      [0.26, 0.44, 0.08, 0.064, 0.028],
      [0.39, 0.35, -0.08, 0.050, 0.025],
      [0.44, 0.22, -0.24, 0.036, 0.020],
    ],
    [
      [-0.23, 0.65, -0.05, 0.048, 0.026],
      [-0.05, 0.66, 0.06, 0.082, 0.034],
      [0.14, 0.60, 0.08, 0.084, 0.035],
      [0.32, 0.51, -0.02, 0.070, 0.030],
      [0.44, 0.39, -0.18, 0.052, 0.026],
    ],
    [
      [-0.22, 0.71, -0.18, 0.052, 0.028],
      [-0.03, 0.75, -0.08, 0.092, 0.036],
      [0.18, 0.70, -0.06, 0.090, 0.036],
      [0.36, 0.58, -0.16, 0.072, 0.032],
      [0.46, 0.44, -0.32, 0.052, 0.028],
    ],
    [
      [-0.20, 0.74, -0.34, 0.056, 0.030],
      [0.0, 0.79, -0.26, 0.095, 0.038],
      [0.21, 0.74, -0.24, 0.088, 0.036],
      [0.39, 0.61, -0.34, 0.070, 0.032],
      [0.46, 0.45, -0.48, 0.052, 0.028],
    ],
    // Subtle front-right accent sweep dipping gently over viewer-right temple
    [
      [-0.12, 0.54, 0.13, 0.034, 0.017],
      [0.04, 0.48, 0.18, 0.054, 0.022],
      [0.20, 0.41, 0.13, 0.054, 0.022],
      [0.34, 0.32, -0.02, 0.042, 0.020],
      [0.42, 0.19, -0.19, 0.028, 0.016],
    ],
  ];

  // Viewer-left side locks combing neatly down from the side part along the left temple & sideburn
  const leftSideLocks = [
    [
      [-0.24, 0.62, -0.02, 0.044, 0.030],
      [-0.37, 0.49, -0.08, 0.058, 0.038],
      [-0.45, 0.33, -0.16, 0.056, 0.038],
      [-0.45, 0.14, -0.24, 0.044, 0.030],
      [-0.43, -0.04, -0.30, 0.028, 0.020],
    ],
    [
      [-0.26, 0.67, -0.22, 0.048, 0.034],
      [-0.41, 0.53, -0.26, 0.062, 0.042],
      [-0.47, 0.35, -0.32, 0.062, 0.042],
      [-0.46, 0.15, -0.36, 0.046, 0.034],
      [-0.42, -0.02, -0.37, 0.028, 0.022],
    ],
  ];

  // Viewer-right temple & sideburn tapered locks connecting the sweep down into the right beard
  const rightSideLocks = [
    [
      [0.36, 0.41, -0.09, 0.044, 0.030],
      [0.43, 0.27, -0.18, 0.048, 0.034],
      [0.44, 0.11, -0.26, 0.038, 0.028],
      [0.42, -0.05, -0.31, 0.026, 0.020],
    ],
    [
      [0.39, 0.47, -0.26, 0.048, 0.034],
      [0.46, 0.31, -0.32, 0.054, 0.038],
      [0.45, 0.13, -0.36, 0.042, 0.032],
      [0.41, -0.03, -0.37, 0.026, 0.022],
    ],
  ];

  // Sculpted crown-to-back layered hair locks so the rear silhouette looks natural and full
  const backLocks = [
    [
      [-0.14, 0.72, -0.52, 0.060, 0.034],
      [-0.22, 0.56, -0.82, 0.072, 0.042],
      [-0.24, 0.30, -0.95, 0.070, 0.042],
      [-0.20, 0.02, -0.92, 0.056, 0.036],
      [-0.14, -0.22, -0.78, 0.038, 0.026],
    ],
    [
      [0.02, 0.73, -0.54, 0.068, 0.036],
      [0.03, 0.56, -0.86, 0.078, 0.044],
      [0.02, 0.29, -0.99, 0.076, 0.044],
      [0.01, 0.01, -0.95, 0.060, 0.038],
      [0.0, -0.24, -0.80, 0.040, 0.028],
    ],
    [
      [0.18, 0.70, -0.50, 0.060, 0.034],
      [0.26, 0.54, -0.80, 0.070, 0.042],
      [0.27, 0.28, -0.93, 0.068, 0.040],
      [0.22, 0.01, -0.89, 0.054, 0.034],
      [0.15, -0.22, -0.76, 0.036, 0.026],
    ],
  ];

  for (const lock of [...sweptLocks, ...leftSideLocks, ...rightSideLocks, ...backLocks]) {
    sculpt(hairGroup, lock, mat, 16);
  }

  return hairGroup;
}

// Assemble the portrait head group in portrait-face.glb local space
const headGroup = new THREE.Group();
headGroup.name = 'portraitHeadGroup';
headGroup.scale.setScalar(0.192);
headGroup.position.set(0.004, 1.342, 0.040);
headGroup.rotation.x = -0.11; // Level gaze straight forward toward laptops/room
person.add(headGroup);

// 1. Solid anatomical cranium (cleanly tucked inside the hair shell & behind the MediaPipe face mask — zero poke-through)
const cranium = oval(headGroup, skinMat, [0.0, 0.145, -0.495], [0.415, 0.480, 0.415]);
cranium.name = 'cranium';

// 2. Sculpted jaw & under-chin beard connector sealing the lower face smoothly into the neck
const jawConnector = sculpt(
  headGroup,
  [
    [0.0, -0.445, -0.145, 0.16, 0.065],
    [0.0, -0.395, -0.245, 0.29, 0.105],
    [0.0, -0.325, -0.355, 0.35, 0.135],
    [0.0, -0.480, -0.435, 0.31, 0.165],
  ],
  beardUnderMat,
  28
);
jawConnector.name = 'jawBeardConnector';

// Side cheek/jaw trim blending the face mask edge into the sideburns & ears
for (const side of [-1, 1]) {
  sculpt(
    headGroup,
    [
      [side * 0.425, 0.06, -0.355, 0.028, 0.042],
      [side * 0.415, -0.09, -0.355, 0.032, 0.048],
      [side * 0.365, -0.24, -0.335, 0.034, 0.052],
      [side * 0.245, -0.37, -0.255, 0.032, 0.046],
    ],
    beardUnderMat,
    14
  );
  headGroup.add(buildPortraitEar(side, skinMat));
}

// 3. Sculpted dark-brown swept hair volume matching the portrait
headGroup.add(buildPortraitHair(hairMat));

/**
 * Closes interior boundary holes (left eye, right eye, mouth slit) in the MediaPipe 468-vertex
 * face mesh with centroid-fan triangles using interpolated photo UVs so no cranium slits show through.
 */
function fillFaceInteriorHoles(geometry) {
  const posAttr = geometry.getAttribute('position');
  const uvAttr = geometry.getAttribute('uv');
  const indexAttr = geometry.getIndex();
  if (!posAttr || !uvAttr || !indexAttr) return;

  const idxArr = Array.from(indexAttr.array);
  const edgeCounts = new Map();
  const addEdge = (u, v) => {
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    const key = `${a}_${b}`;
    edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
  };
  for (let i = 0; i < idxArr.length; i += 3) {
    addEdge(idxArr[i], idxArr[i + 1]);
    addEdge(idxArr[i + 1], idxArr[i + 2]);
    addEdge(idxArr[i + 2], idxArr[i]);
  }

  const adj = new Map();
  for (const [key, count] of edgeCounts.entries()) {
    if (count !== 1) continue;
    const [a, b] = key.split('_').map(Number);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b);
    adj.get(b).push(a);
  }

  const visited = new Set();
  const interiorLoops = [];
  for (const start of adj.keys()) {
    if (visited.has(start)) continue;
    const loop = [];
    let cur = start;
    let prev = -1;
    while (!visited.has(cur)) {
      visited.add(cur);
      loop.push(cur);
      const nexts = (adj.get(cur) || []).filter((n) => n !== prev);
      if (nexts.length === 0) break;
      prev = cur;
      cur = nexts[0];
    }
    if (loop.length > 2 && loop.length < 30) {
      interiorLoops.push(loop);
    }
  }

  if (interiorLoops.length === 0) return;

  const positions = Array.from(posAttr.array);
  const uvs = Array.from(uvAttr.array);
  const indices = idxArr.slice();

  for (const loop of interiorLoops) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let cu = 0;
    let cv = 0;
    for (const vi of loop) {
      cx += posAttr.getX(vi);
      cy += posAttr.getY(vi);
      cz += posAttr.getZ(vi);
      cu += uvAttr.getX(vi);
      cv += uvAttr.getY(vi);
    }
    const n = loop.length;
    cx /= n;
    cy /= n;
    cz /= n;
    cu /= n;
    cv /= n;

    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(cu, cv);

    for (let i = 0; i < n; i++) {
      let a = loop[i];
      let b = loop[(i + 1) % n];
      const ax = posAttr.getX(a) - cx;
      const ay = posAttr.getY(a) - cy;
      const bx = posAttr.getX(b) - cx;
      const by = posAttr.getY(b) - cy;
      // Ensure outward (+Z) triangle winding
      if (ax * by - ay * bx < 0) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      indices.push(centerIdx, a, b);
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
}

// 4. Load the real photo-UV-mapped MediaPipe 468-vertex face mesh (assets/portrait-face.glb)
loader.load('assets/portrait-face.glb', ({ scene: faceScene }) => {
  faceScene.traverse((o) => {
    if (o.isMesh) {
      fillFaceInteriorHoles(o.geometry);
      o.geometry.computeVertexNormals();
      if (o.geometry.attributes.normal) {
        o.geometry.attributes.normal.needsUpdate = true;
      }
      const oldMat = o.material;
      const map = oldMat && oldMat.map ? oldMat.map : null;
      if (map) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = maxAnisotropy;
        map.needsUpdate = true;
      }
      o.material = new THREE.MeshPhysicalMaterial({
        map,
        roughness: 0.72,
        metalness: 0.0,
        sheen: 0.08,
        sheenRoughness: 0.80,
        sheenColor: new THREE.Color(0xedd0be),
        envMapIntensity: 0.32,
        side: THREE.DoubleSide,
      });
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  faceScene.name = 'portraitFaceMesh';
  headGroup.add(faceScene);
  redraw = true;
});

// --- 5. Warm Interior Meeting Room Lighting + Cool Dusk Window Fill ---
const hemiLight = new THREE.HemisphereLight(0xfff4e2, 0xcabca8, 0.62);
scene.add(hemiLight);

// Soft directional interior fill sweeping gently across the furniture toward the blinds & window wall
const keyLight = new THREE.DirectionalLight(0xffeed4, 1.12);
keyLight.position.set(1.55, 2.55, 2.55);
keyLight.target.position.set(-0.75, 1.05, -1.65);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.4;
keyLight.shadow.camera.far = 15.0;
keyLight.shadow.camera.left = -5.2;
keyLight.shadow.camera.right = 5.2;
keyLight.shadow.camera.top = 4.6;
keyLight.shadow.camera.bottom = -4.6;
keyLight.shadow.bias = -0.00030;
keyLight.shadow.normalBias = 0.016;
keyLight.shadow.radius = 3.2;
scene.add(keyLight);
scene.add(keyLight.target);

// Left-front interior spot light projecting recognizable soft silhouettes of all 3 glass pendants
// onto the grey roller blinds (and upper furniture onto the window area)
const windowShadowSpot = new THREE.SpotLight(0xffecd2, 13.5, 14.0, Math.PI * 0.34, 0.52, 1.05);
windowShadowSpot.position.set(-2.55, 2.04, 2.85);
windowShadowSpot.target.position.set(0.25, 1.48, -3.4);
windowShadowSpot.castShadow = true;
windowShadowSpot.shadow.mapSize.set(2048, 2048);
windowShadowSpot.shadow.camera.near = 0.5;
windowShadowSpot.shadow.camera.far = 12.5;
windowShadowSpot.shadow.bias = -0.00022;
windowShadowSpot.shadow.normalBias = 0.015;
windowShadowSpot.shadow.radius = 2.6;
scene.add(windowShadowSpot);
scene.add(windowShadowSpot.target);

// Mid-level aisle spot light projecting recognizable soft silhouettes of the cantilever & shell chair backs
// (plus table edge & plants) onto the window glazing shadow-catcher & lower blinds
const chairWindowSpot = new THREE.SpotLight(0xffebd0, 8.0, 13.0, Math.PI * 0.38, 0.60, 1.1);
chairWindowSpot.position.set(0.25, 0.96, 2.55);
chairWindowSpot.target.position.set(0.15, 1.15, -3.4);
chairWindowSpot.castShadow = true;
chairWindowSpot.shadow.mapSize.set(2048, 2048);
chairWindowSpot.shadow.camera.near = 0.5;
chairWindowSpot.shadow.camera.far = 12.0;
chairWindowSpot.shadow.bias = -0.00022;
chairWindowSpot.shadow.normalBias = 0.015;
chairWindowSpot.shadow.radius = 2.8;
scene.add(chairWindowSpot);
scene.add(chairWindowSpot.target);

// Warm pendant light pool over the long table & seated man
const ceilingLight = new THREE.PointLight(0xffebd0, 2.2, 8.0, 1.5);
ceilingLight.position.set(-1.55, 2.15, 0.65);
scene.add(ceilingLight);

// Second warm pendant/ceiling fill over the far half of the long table, round table & right alpine poster
const fillLight = new THREE.PointLight(0xffe9cc, 1.55, 8.5, 1.5);
fillLight.position.set(1.25, 2.45, -0.55);
scene.add(fillLight);

// Soft portrait fill so the man's face, hair, beard & navy polo read clearly from all angles
const portraitFill = new THREE.PointLight(0xfff4e6, 1.12, 4.5, 1.5);
portraitFill.position.set(-1.35, 1.65, 1.15);
scene.add(portraitFill);

// Soft warm ceiling downlight near the front-wall entrance glass door & room-name sign
const entranceLight = new THREE.PointLight(0xffeed6, 1.15, 5.8, 1.5);
entranceLight.position.set(1.35, 2.48, 2.35);
scene.add(entranceLight);

// Subtle cool dusk skylight entering from the floor-to-ceiling back windows
const duskWindowLight = new THREE.DirectionalLight(0x88b4e6, 0.45);
duskWindowLight.position.set(0.8, 2.1, -4.8);
duskWindowLight.target.position.set(0.2, 0.6, 1.2);
scene.add(duskWindowLight);
scene.add(duskWindowLight.target);

// --- 6. Camera Presets, Toggles & UI Wiring ---
let active = 'photo';
let warm = true;
let locked = true;
let transition = null;

const refAspect = 1280 / 960;

const names = {
  photo: 'Photo Angle',
  entrance: 'Entrance Door',
  quarter: '3/4 Room',
  side: 'Window Side',
  rear: 'Rear View',
  person: 'Person Close-Up',
  top: 'Top-Down',
};

const presets = {
  photo: [vec([1.15, 1.78, 3.16]), vec([-0.62, 1.02, -0.45]), 58],
  entrance: [vec([0.45, 1.56, 0.35]), vec([1.42, 1.32, 3.40]), 48],
  quarter: [vec([3.12, 2.28, 2.88]), vec([-0.78, 0.94, -0.32]), 48],
  side: [vec([2.42, 1.72, -2.82]), vec([-1.12, 0.98, 0.55]), 52],
  rear: [vec([-2.95, 1.80, 2.78]), vec([1.15, 1.18, -0.15]), 54],
  person: [vec([-1.18, 1.32, 1.12]), vec([-2.38, 1.15, 0.80]), 34],
  top: [vec([0, 9.8, 0.01]), vec([0, 0.5, 0]), 44],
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
  keyLight.color.setHex(warm ? 0xffeed4 : 0xe4f0ff);
  windowShadowSpot.color.setHex(warm ? 0xffecd2 : 0xe8f2ff);
  chairWindowSpot.color.setHex(warm ? 0xffebd0 : 0xe8f2ff);
  hemiLight.color.setHex(warm ? 0xfff4e2 : 0xe4f0ff);
  hemiLight.groundColor.setHex(warm ? 0xcabca8 : 0xc2ccd8);
  ceilingLight.color.setHex(warm ? 0xffebd0 : 0xeef6ff);
  fillLight.color.setHex(warm ? 0xffe9cc : 0xecf4ff);
  portraitFill.color.setHex(warm ? 0xfff4e6 : 0xf0f6ff);
  entranceLight.color.setHex(warm ? 0xffeed6 : 0xecf4ff);
  diffuserMat.emissive.setHex(warm ? 0xfff1d6 : 0xe8f3ff);
  ceilingGlowMat.emissive.setHex(warm ? 0xffe9c2 : 0xdcecff);
  document.querySelector('#lightstate').textContent = warm ? 'Warm' : 'Daylight';
  btnLight.querySelector('i').classList.toggle('on', warm);
  btnLight.setAttribute('aria-pressed', String(warm));
};

function fit(preset) {
  const [pos, look, fov] = presets[preset];
  const aspect = stage.clientWidth / stage.clientHeight;
  const minimum = preset === 'photo' ? refAspect : preset === 'person' ? 0.9 : 1.45;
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
const dialogImg = document.querySelector('#refdialog img');
const dialogTitle = document.querySelector('#refdialog h2');
const openRefDialog = (src, title, alt) => {
  if (dialogImg) {
    dialogImg.src = src;
    dialogImg.alt = alt;
  }
  if (dialogTitle) dialogTitle.textContent = title;
  dialog.showModal();
};
document.querySelector('#expandref').onclick = () =>
  openRefDialog('assets/room_new.jpg', 'Meeting Room Reference', 'Meeting room reference photograph at full size');
const expandPortrait = document.querySelector('#expandportrait');
if (expandPortrait) {
  expandPortrait.onclick = () =>
    openRefDialog('assets/portrait.jpg', 'Subject Portrait', 'Portrait reference photograph at full size');
}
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

setPreset('photo', true);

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
  renderer.render(scene, camera);
}

animate();
