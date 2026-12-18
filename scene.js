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
  createEyeTexture,
  createRefinedHeadMaps,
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
  bumpScale: 0.0022,
  roughnessMap: skinMaps.roughnessMap,
  roughness: 1.0,
  metalness: 0.0,
  sheen: 0.16,
  sheenRoughness: 0.72,
  sheenColor: new THREE.Color(0xf2d4c4),
  envMapIntensity: 0.55,
});

const nailMat = new THREE.MeshPhysicalMaterial({
  color: 0xe4cac0,
  roughness: 0.36,
  clearcoat: 0.45,
  clearcoatRoughness: 0.22,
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

// Seamless Anatomical Neck seated naturally inside the closed polo collar (no long pale gap)
sculpt(
  person,
  [
    [0.002, 1.116, -0.036, 0.073, 0.069],
    [0.002, 1.156, -0.036, 0.065, 0.064],
    [0.003, 1.190, -0.038, 0.063, 0.063],
    [0.004, 1.224, -0.042, 0.062, 0.062],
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

// --- 4. Portrait Head, Glossy Eyes & Swept Dark Brown Hair ---
const imageReady = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

const eyeTex = createEyeTexture(maxAnisotropy);
const eyeMat = new THREE.MeshPhysicalMaterial({
  map: eyeTex,
  roughness: 0.07,
  metalness: 0.0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.04,
  envMapIntensity: 1.35,
  side: THREE.DoubleSide,
});

const hairMat = new THREE.MeshPhysicalMaterial({
  map: hairMaps.map,
  bumpMap: hairMaps.bumpMap,
  bumpScale: 0.022,
  roughness: 0.52,
  metalness: 0.02,
  sheen: 0.48,
  sheenRoughness: 0.48,
  sheenColor: new THREE.Color(0x946848),
  envMapIntensity: 0.72,
  side: THREE.DoubleSide,
});

/**
 * Builds sculpted 3D dark-brown hair matched to the portrait:
 * clear side part on viewer's left, diagonal swept volume across the forehead
 * toward viewer's right, natural hairline, tapered temples, sideburns & nape.
 * Coordinates are in `head.glb` local space (midline X = -0.09, crown Y = 3.97).
 */
function buildPortraitHair(mat) {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'portraitHair';

  // 1. Parametric scalp-to-perimeter base shell hugging head.glb with side-part groove & swept top wave
  const segU = 72;
  const segV = 30;
  const cx = -0.09;
  const cz = -0.08;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segV; j++) {
    const v = j / segV; // 0 = crown apex, 1 = hairline / temple / sideburn / nape perimeter
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const az = (u - 0.5) * Math.PI * 2; // 0 = +Z front center, -PI/2 = viewer-left, +PI/2 = viewer-right, +-PI = back
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      // Perimeter Y profile around the head:
      // Front forehead (cosA > 0): clear side-part lift on viewer-left (az ~ -0.58), sweeping lower toward viewer-right (az ~ +0.65)
      // Sides (|az| ~ PI/2): natural temples tapering into sideburns
      // Back (cosA < 0): clean tapered nape above collar
      let perimY;
      if (cosA >= 0) {
        const frontW = Math.pow(cosA, 0.75);
        // Side-part notch on viewer's left (sinA ~ -0.52): higher forehead reveal
        const partNotch = Math.exp(-Math.pow((sinA + 0.52) / 0.28, 2)) * 0.42;
        // Diagonal sweep dipping gently toward viewer's right brow/temple
        const rightSweep = THREE.MathUtils.clamp((sinA + 0.35) * 0.36, -0.08, 0.36);
        const foreheadY = 2.94 + partNotch - rightSweep;
        const sideY = 1.68;
        perimY = THREE.MathUtils.lerp(sideY, foreheadY, frontW);
      } else {
        const backW = Math.pow(-cosA, 0.85);
        const sideY = 1.68;
        const napeY = 0.25;
        perimY = THREE.MathUtils.lerp(sideY, napeY, backW);
      }

      // Interpolate elevation from crown apex (v=0) down to perimeter (v=1)
      const crownY = 4.16;
      const yBase = THREE.MathUtils.lerp(crownY, perimY, Math.pow(v, 1.18));

      // Cranial ellipsoid radius fitted snugly outside head.glb scalp (X ~ [-1.88, 1.72], Z ~ [-2.05, 2.20])
      const sinTheta = Math.sin(Math.min(1, v * 0.95) * Math.PI * 0.54);
      let rx = 1.94 * sinTheta;
      let rz = (cosA > 0 ? 2.34 : 2.18) * sinTheta;

      // Gently nestle the very perimeter edge onto the forehead/nape without receding behind the skull
      const edgeTaper = 1 - 0.035 * THREE.MathUtils.smoothstep(v, 0.88, 1.0);
      rx *= edgeTaper;
      rz *= edgeTaper;

      let x = cx + sinA * rx;
      let z = cz + cosA * rz;
      let y = yBase;

      // Sculpted side-part groove along viewer-left (x ~ -1.02) on upper scalp
      const partDist = Math.abs(x - (-1.02));
      const upperMask = THREE.MathUtils.smoothstep(y, 2.75, 3.65);
      const partGroove = Math.exp(-Math.pow(partDist / 0.22, 2)) * upperMask * 0.14;
      y -= partGroove;

      // Fuller asymmetric swept top volume rising to the right of the side part
      const rightVol = THREE.MathUtils.smoothstep(x, -0.95, 0.35) * (1 - THREE.MathUtils.smoothstep(x, 0.95, 1.75));
      const topVol = THREE.MathUtils.smoothstep(y, 2.7, 3.85) * (0.6 + 0.4 * Math.max(0, cosA));
      y += rightVol * topVol * 0.26;
      z += rightVol * topVol * Math.max(0, cosA) * 0.14;

      // Subtle organic layered hair waves so light breaks up across brown strands
      const wave = (Math.sin(az * 7 + v * 4.5) * 0.032 + Math.cos(az * 13 - v * 6.0) * 0.018) * Math.sin(v * Math.PI);
      x += sinA * wave;
      z += cosA * wave;
      y += wave * 0.55;

      positions.push(x, y, z);
      uvs.push(u * 2.4, v * 1.4);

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

  // 2. Layered 3D Swept Forehead & Crown Locks (originating at viewer-left side part, sweeping across to viewer-right)
  const sweptLocks = [
    // Front diagonal forehead sweep (layered ribbon wave crossing forehead toward viewer's right)
    [
      [-1.02, 3.34, 1.56, 0.16, 0.08],
      [-0.45, 3.30, 1.98, 0.28, 0.11],
      [0.24, 3.10, 2.10, 0.30, 0.12],
      [0.92, 2.84, 1.92, 0.26, 0.11],
      [1.46, 2.52, 1.38, 0.20, 0.10],
      [1.64, 2.08, 0.72, 0.14, 0.08],
    ],
    [
      [-1.06, 3.56, 1.24, 0.18, 0.10],
      [-0.36, 3.60, 1.72, 0.32, 0.13],
      [0.42, 3.40, 1.84, 0.34, 0.14],
      [1.14, 3.08, 1.58, 0.28, 0.12],
      [1.62, 2.66, 0.94, 0.20, 0.10],
    ],
    [
      [-1.02, 3.78, 0.76, 0.20, 0.11],
      [-0.26, 3.90, 1.26, 0.36, 0.14],
      [0.58, 3.72, 1.36, 0.36, 0.14],
      [1.30, 3.34, 1.04, 0.28, 0.13],
      [1.70, 2.84, 0.42, 0.20, 0.11],
    ],
    [
      [-0.96, 3.94, 0.16, 0.22, 0.11],
      [-0.14, 4.12, 0.62, 0.38, 0.15],
      [0.72, 3.94, 0.70, 0.36, 0.14],
      [1.42, 3.50, 0.36, 0.28, 0.13],
      [1.72, 2.94, -0.24, 0.20, 0.11],
    ],
    [
      [-0.86, 4.00, -0.48, 0.22, 0.11],
      [-0.04, 4.18, -0.10, 0.38, 0.15],
      [0.82, 3.98, -0.06, 0.34, 0.14],
      [1.48, 3.52, -0.36, 0.26, 0.13],
      [1.68, 2.88, -0.84, 0.19, 0.11],
    ],
    // Subtle front-right accent lock dipping gently over right temple
    [
      [-0.58, 3.22, 1.92, 0.14, 0.065],
      [0.06, 3.02, 2.14, 0.22, 0.08],
      [0.72, 2.74, 2.02, 0.22, 0.08],
      [1.26, 2.40, 1.56, 0.16, 0.075],
      [1.54, 1.96, 0.96, 0.11, 0.065],
    ],
  ];

  // Viewer-left side locks combing neatly down from the side part along the left temple & sideburn
  const leftSideLocks = [
    [
      [-1.14, 3.42, 1.28, 0.15, 0.11],
      [-1.58, 3.04, 1.18, 0.22, 0.15],
      [-1.80, 2.48, 0.98, 0.22, 0.15],
      [-1.82, 1.88, 0.76, 0.18, 0.13],
      [-1.72, 1.24, 0.56, 0.11, 0.09],
    ],
    [
      [-1.18, 3.68, 0.64, 0.18, 0.13],
      [-1.66, 3.24, 0.54, 0.24, 0.16],
      [-1.86, 2.60, 0.34, 0.24, 0.16],
      [-1.82, 1.92, 0.18, 0.19, 0.14],
      [-1.68, 1.26, 0.14, 0.12, 0.10],
    ],
    [
      [-1.14, 3.82, -0.06, 0.18, 0.14],
      [-1.66, 3.34, -0.18, 0.25, 0.17],
      [-1.84, 2.64, -0.38, 0.24, 0.16],
      [-1.76, 1.90, -0.48, 0.20, 0.15],
    ],
  ];

  // Viewer-right temple & sideburn tapered locks connecting the sweep down into the right beard
  const rightSideLocks = [
    [
      [1.36, 2.74, 1.24, 0.18, 0.12],
      [1.64, 2.24, 0.94, 0.20, 0.14],
      [1.68, 1.68, 0.68, 0.16, 0.12],
      [1.56, 1.16, 0.52, 0.10, 0.08],
    ],
    [
      [1.46, 2.98, 0.58, 0.20, 0.14],
      [1.72, 2.38, 0.34, 0.22, 0.15],
      [1.68, 1.72, 0.16, 0.17, 0.13],
      [1.54, 1.18, 0.12, 0.11, 0.09],
    ],
  ];

  for (const lock of [...sweptLocks, ...leftSideLocks, ...rightSideLocks]) {
    sculpt(hairGroup, lock, mat, 18);
  }

  return hairGroup;
}

Promise.all([
  new Promise((resolve, reject) => loader.load('assets/head.glb', resolve, undefined, reject)),
  imageReady('assets/head-color.jpg'),
]).then(([{ scene: model }, headImg]) => {
  const headMaps = createRefinedHeadMaps(headImg, maxAnisotropy);
  const headMat = new THREE.MeshPhysicalMaterial({
    map: headMaps.map,
    bumpMap: headMaps.bumpMap,
    bumpScale: 0.0045,
    roughnessMap: headMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.15,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xf2d4c4),
    envMapIntensity: 0.52,
  });

  model.traverse((o) => {
    if (o.isMesh && o.name === 'LeePerrySmith') {
      const p = o.geometry.attributes.position;
      // Cleanly taper LeePerrySmith's lower bust inside the closed navy polo collar & torso (zero rear/side poke-through)
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const blend = THREE.MathUtils.smoothstep(-y, 0.85, 2.65);
        p.setXYZ(
          i,
          p.getX(i) * (1 - 0.58 * blend),
          y,
          p.getZ(i) * (1 - 0.52 * blend) + 0.42 * blend
        );
      }
      o.geometry.computeVertexNormals();
      o.material = headMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  new THREE.FileLoader().setResponseType('json').load('assets/eyes.json', (parts) => {
    // Re-project eye UVs from clean front-facing orthographic (X, Y) coordinates so both eyes
    // look calmly straight forward (+Z) with zero downward tilt or outward wall-eyed stare
    const eyeSpecs = [
      { cx: -0.768, cy: 1.746, w: 0.52, h: 0.172 }, // viewer-left eye (slight natural convergence)
      { cx: 0.578, cy: 1.746, w: 0.52, h: 0.172 },  // viewer-right eye
    ];
    parts.forEach((part, idx) => {
      const g = new THREE.BufferGeometry();
      const posArr = new Float32Array(part.positions);
      const spec = eyeSpecs[idx] || { cx: 0, cy: 1.746, w: 0.52, h: 0.172 };
      const count = posArr.length / 3;
      const projUv = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) {
        const px = posArr[i * 3];
        const py = posArr[i * 3 + 1];
        projUv[i * 2] = THREE.MathUtils.clamp((px - spec.cx) / spec.w + 0.5, 0.02, 0.98);
        projUv[i * 2 + 1] = THREE.MathUtils.clamp((py - spec.cy) / spec.h + 0.5, 0.02, 0.98);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(projUv, 2));
      g.setIndex(part.indices);
      g.computeVertexNormals();
      surface(model, g, eyeMat);
    });
    redraw = true;
  });

  // Sculpted 3D dark-brown swept side-parted hair matching the portrait
  model.add(buildPortraitHair(hairMat));

  model.scale.setScalar(0.053);
  model.position.set(0.004, 1.238, -0.044);
  person.add(model);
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
let active = 'photo';
let warm = true;
let locked = true;
let transition = null;

const names = {
  photo: 'Photo Angle',
  quarter: '3/4 Room',
  side: 'Side View',
  rear: 'Rear View',
  person: 'Person Close-Up',
  top: 'Top-Down',
};

const presets = {
  photo: [photoPos, photoLook, 33],
  quarter: [vec([5, 4.35, 6.35]), vec([0, 1.13, 0]), 39],
  side: [vec([-8.1, 3.55, 1.1]), vec([0, 1.18, 0]), 38],
  rear: [vec([1.25, 3.8, -8.25]), vec([0, 1.13, 0]), 39],
  person: [vec([0.28, 1.31, 1.44]), vec([0, 0.99, -0.06]), 38],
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
  const minimum = preset === 'photo' ? refAspect : preset === 'person' ? 0.9 : 1.55;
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

setPreset('photo', true);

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
