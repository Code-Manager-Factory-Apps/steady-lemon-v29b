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
  bumpScale: 0.0045,
  roughnessMap: poloMaps.roughnessMap,
  color: 0xe6e8f0,
  roughness: 0.90,
  sheen: 0.34,
  sheenRoughness: 0.82,
  sheenColor: new THREE.Color(0x565f7d),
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
    [0, 0.925, -0.024, 0.244, 0.16],
    [0, 1.035, -0.028, 0.264, 0.152],
    [0, 1.102, -0.034, 0.248, 0.136],
    [0, 1.142, -0.03, 0.172, 0.102],
    [0, 1.174, -0.028, 0.095, 0.080],
  ],
  poloSleeveMat
);

const shirtTexture = texLoader.load('assets/polo.jpg', () => { redraw = true; });
shirtTexture.colorSpace = THREE.SRGBColorSpace;
shirtTexture.anisotropy = maxAnisotropy;

const sourceRows = [
  [0.53, 875, 575, 276],
  [0.58, 847, 575, 285],
  [0.65, 733, 570, 274],
  [0.8, 546, 565, 278],
  [0.93, 350, 569, 274],
  [1.035, 188, 567, 282],
  [1.105, 103, 569, 259],
  [1.145, 56, 568, 166],
  [1.18, 26, 568, 92],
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

// Seamless Anatomical Neck Bridge (joins head's jaw/neck base cleanly inside the polo collar)
sculpt(
  person,
  [
    [0.002, 1.132, -0.032, 0.078, 0.072],
    [0.002, 1.168, -0.034, 0.068, 0.066],
    [0.003, 1.204, -0.038, 0.064, 0.064],
    [0.004, 1.238, -0.044, 0.063, 0.065],
  ],
  skinMat,
  36
);

// 3D Folded Navy Polo Collar (back stand + left/right folded collar lapels) — eliminates any neck/collar seam!
const backCollarPts = [];
for (let i = 0; i <= 24; i++) {
  const a = -0.78 * Math.PI + (i / 24) * (1.56 * Math.PI); // wraps back & sides, opens at front V-placket
  const rx = 0.088;
  const rz = 0.082;
  const x = Math.sin(a) * rx;
  const z = -0.031 - Math.cos(a) * rz;
  const y = 1.174 + Math.cos(a) * 0.011;
  backCollarPts.push(new THREE.Vector3(x, y, z));
}
const collarCurve = new THREE.CatmullRomCurve3(backCollarPts, false);
const collarStand = surface(
  person,
  new THREE.TubeGeometry(collarCurve, 36, 0.017, 12, false),
  poloCollarMat
);
collarStand.scale.set(1, 1.28, 1);
collarStand.position.y = -0.326; // keep centered after Y scale

// Left & right folded polo collar flaps resting naturally on the clavicle
for (const side of [-1, 1]) {
  const flapPts = [
    new THREE.Vector3(side * 0.034, 1.162, 0.046),
    new THREE.Vector3(side * 0.082, 1.158, 0.034),
    new THREE.Vector3(side * 0.104, 1.166, -0.008),
    new THREE.Vector3(side * 0.088, 1.178, -0.062),
  ];
  const flapCurve = new THREE.CatmullRomCurve3(flapPts);
  const flap = surface(
    person,
    new THREE.TubeGeometry(flapCurve, 20, 0.014, 10, false),
    poloCollarMat
  );
  flap.scale.set(1, 0.62, 1);
  flap.position.y = 0.443;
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

  // Continuous, anatomically sloped polo sleeve — NO ball-joint shoulder spheres, NO dark hem ring!
  sculpt(
    person,
    s([
      [0.145, 1.112, -0.030, 0.068, 0.098],
      [0.196, 1.096, -0.028, 0.084, 0.106],
      [0.244, 1.056, -0.020, 0.086, 0.104],
      [0.276, 0.988, -0.011, 0.082, 0.089],
      [0.290, 0.936, -0.002, 0.078, 0.083],
      [0.293, 0.919, 0.001, 0.075, 0.079],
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
  bumpScale: 0.014,
  roughness: 0.68,
  metalness: 0.02,
  sheen: 0.28,
  sheenRoughness: 0.62,
  sheenColor: new THREE.Color(0x6b503c),
  envMapIntensity: 0.6,
});

Promise.all([
  new Promise((resolve, reject) => loader.load('assets/head.glb', resolve, undefined, reject)),
  imageReady('assets/head-color.jpg'),
]).then(([{ scene: model }, headImg]) => {
  const headMaps = createRefinedHeadMaps(headImg, maxAnisotropy);
  const headMat = new THREE.MeshPhysicalMaterial({
    map: headMaps.map,
    bumpMap: headMaps.bumpMap,
    bumpScale: 0.0032,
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
      // Gently taper lower neck inside the polo collar without creating a harsh pinched seam
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const blend = THREE.MathUtils.smoothstep(-y, 1.55, 3.85);
        p.setXYZ(i, p.getX(i) * (1 - 0.34 * blend), y, p.getZ(i) * (1 - 0.22 * blend));
      }
      o.geometry.computeVertexNormals();
      o.material = headMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  new THREE.FileLoader().setResponseType('json').load('assets/eyes.json', (parts) => {
    for (const part of parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
      g.setIndex(part.indices);
      g.computeVertexNormals();
      surface(model, g, eyeMat);
    }
    redraw = true;
  });

  loader.load('assets/hair.glb', ({ scene: hairModel }) => {
    hairModel.traverse((h) => {
      if (h.isMesh) {
        h.material = hairMat;
        h.castShadow = true;
        h.receiveShadow = true;
      }
    });
    // Seat hair shell snugly on the scalp so the front sweep meets the feathered hairline cleanly
    hairModel.position.set(0, -0.06, 0.03);
    model.add(hairModel);
    redraw = true;
  });

  model.scale.setScalar(0.053);
  model.position.set(0.004, 1.258, -0.048);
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
