import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, periodX, periodY, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmTileable(u, v, baseFreq, octaves, seed) {
  let val = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += amp * valueNoise2D(u * freq, v * freq, freq, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function finalizeTex(canvas, { repeat = [1, 1], srgb = true, maxAnisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = maxAnisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Synthesizes an interior office RoomEnvironment cubemap via PMREMGenerator.
 * Gives ceramic tiles, glass table, brushed metal, varnished wood, skin and eyes
 * realistic architectural light & dark reflection contrast.
 */
export function createRoomEnvironment(renderer, warm = true) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(warm ? 0x3b352e : 0x333a44);

  const wallColor = warm ? 0xe7dfd2 : 0xdde5f0;
  const floorColor = warm ? 0xcabfae : 0xc0c6ce;
  const ceilColor = warm ? 0xf2ece2 : 0xeaf0f8;
  const panelColor = warm ? 0xfff3de : 0xeef5ff;

  const box = (w, h, d, color, pos, emissiveIntensity = 1) => {
    const mat = new THREE.MeshBasicMaterial({ color });
    if (emissiveIntensity !== 1) mat.color.multiplyScalar(emissiveIntensity);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(...pos);
    envScene.add(m);
  };

  // Room interior bounce surfaces
  box(8, 0.1, 8, floorColor, [0, -2.5, 0], 0.82);
  box(8, 0.1, 8, ceilColor, [0, 2.5, 0], 1.05);
  box(8, 5, 0.1, wallColor, [0, 0, -3.5], 0.92);
  box(8, 5, 0.1, wallColor, [0, 0, 3.5], 0.78);
  box(0.1, 5, 8, wallColor, [-3.5, 0, 0], 0.85);
  box(0.1, 5, 8, wallColor, [3.5, 0, 0], 0.9);

  // Main overhead LED ceiling fixture (strong specular catchlight)
  box(2.2, 0.08, 1.1, panelColor, [0.1, 2.42, 0.1], 6.5);
  // Secondary recessed downlight
  box(0.6, 0.08, 0.6, panelColor, [-1.4, 2.42, 1.3], 4.2);
  // Soft corridor/window bounce strip on front-left
  box(0.12, 2.2, 2.2, warm ? 0xfff5e6 : 0xdceaff, [-3.4, 0.3, 1.2], 2.2);

  // Dark furniture & door reflection blockers for realistic contrast on glass/tiles
  box(1.4, 2.2, 0.2, 0x3b2c1e, [-3.35, -1.2, 0.9], 1);
  box(2.0, 1.0, 1.2, 0x1e2025, [0.5, -1.7, 1.6], 1);
  box(1.5, 1.0, 0.9, 0x5d3d22, [0.6, -1.6, -1.5], 1);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Painted plaster walls with subtle trowel clouds, micro-stipple and matte roughness variation.
 */
export function createPlasterMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTileable(u, v, 3, 4, 11);
      const fine = fbmTileable(u, v, 24, 3, 47);
      const stipple = hash2(x, y, 89);

      const tone = (macro - 0.5) * 14 + (fine - 0.5) * 5 + (stipple - 0.5) * 2.5;
      const idx = (y * size + x) * 4;

      // Matches warm cream plaster behind the man in the reference photo
      colImg.data[idx] = Math.min(255, Math.max(0, 234 + tone));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, 227 + tone * 0.96));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, 215 + tone * 0.9));
      colImg.data[idx + 3] = 255;

      const bVal = Math.min(255, Math.max(0, 128 + (macro - 0.5) * 32 + (fine - 0.5) * 42 + (stipple - 0.5) * 28));
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = bVal;
      bmpImg.data[idx + 3] = 255;

      // Matte paint roughness 0.80 - 0.93
      const rVal = Math.min(255, Math.max(0, 216 + (macro - 0.5) * 24 + (fine - 0.5) * 14));
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = rVal;
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [2, 1.5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [2, 1.5], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [2, 1.5], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Glazed cream porcelain floor tiles (2x2 tile atlas for natural per-tile variation),
 * recessed matte grout lines, subtle stone veining, and slight glaze waviness for reflections.
 */
export function createFloorTileMaps(aniso = 8) {
  const size = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  const tileSize = size / 2;
  const groutHalf = 3.5;
  const bevelWidth = 8;
  const tileSeeds = [
    { dr: 2, dg: 1, db: 0, sx: 0.13, sy: 0.27, seed: 201 },
    { dr: -3, dg: -2, db: -1, sx: 0.41, sy: 0.62, seed: 307 },
    { dr: -1, dg: -2, db: -3, sx: 0.77, sy: 0.19, seed: 409 },
    { dr: 3, dg: 2, db: 1, sx: 0.55, sy: 0.83, seed: 521 },
  ];

  for (let y = 0; y < size; y++) {
    const ty = y < tileSize ? 0 : 1;
    const ly = y % tileSize;
    const dyEdge = Math.min(ly, tileSize - 1 - ly);

    for (let x = 0; x < size; x++) {
      const tx = x < tileSize ? 0 : 1;
      const lx = x % tileSize;
      const dxEdge = Math.min(lx, tileSize - 1 - lx);
      const dEdge = Math.min(dxEdge, dyEdge);

      const tInfo = tileSeeds[ty * 2 + tx];
      const u = (lx / tileSize + tInfo.sx) % 1;
      const v = (ly / tileSize + tInfo.sy) % 1;
      const idx = (y * size + x) * 4;

      if (dEdge < groutHalf) {
        // Matte recessed grout
        const gNoise = (hash2(x, y, 777) - 0.5) * 18;
        colImg.data[idx] = Math.min(255, Math.max(0, 176 + gNoise));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, 168 + gNoise));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, 155 + gNoise));
        colImg.data[idx + 3] = 255;

        const bGrout = 32 + (hash2(x, y, 778) - 0.5) * 26;
        bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.max(0, bGrout);
        bmpImg.data[idx + 3] = 255;

        // Rough grout (~0.92)
        rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = 236;
        rghImg.data[idx + 3] = 255;
      } else {
        // Subtle porcelain marbling & mineral clouds
        const cloud = fbmTileable(u, v, 3, 4, tInfo.seed);
        const veinRaw = fbmTileable(u + cloud * 0.25, v - cloud * 0.18, 5, 3, tInfo.seed + 33);
        const vein = Math.pow(Math.max(0, 1 - Math.abs(veinRaw - 0.5) * 9), 2);
        const micro = hash2(x, y, 912);

        const bevelT = Math.min(1, (dEdge - groutHalf) / bevelWidth);
        const bevelSmooth = bevelT * bevelT * (3 - 2 * bevelT);
        const edgeAO = 0.93 + 0.07 * bevelSmooth;

        const r = (226 + tInfo.dr + (cloud - 0.5) * 14 - vein * 13 + (micro - 0.5) * 2) * edgeAO;
        const g = (218 + tInfo.dg + (cloud - 0.5) * 13 - vein * 12 + (micro - 0.5) * 2) * edgeAO;
        const b = (205 + tInfo.db + (cloud - 0.5) * 12 - vein * 11 + (micro - 0.5) * 2) * edgeAO;

        colImg.data[idx] = Math.min(255, Math.max(0, r));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        colImg.data[idx + 3] = 255;

        // Glazed tile bevel + very slight realistic ceramic wave
        const wave = (cloud - 0.5) * 14;
        const bTile = 120 + bevelSmooth * 110 + wave;
        bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bTile));
        bmpImg.data[idx + 3] = 255;

        // Glossy porcelain face (0.14 - 0.24) slightly rougher right at bevel
        const rTile = 38 + (1 - bevelSmooth) * 44 + (cloud - 0.5) * 18 + vein * 12;
        rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(24, rTile));
        rghImg.data[idx + 3] = 255;
      }
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [4.2, 3.65], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [4.2, 3.65], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [4.2, 3.65], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Multi-octave procedural natural wood grain (albedo, bump, roughness) with pores & subtle wear.
 */
export function createWoodMaps(variant = 'teak', aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  const palettes = {
    // Matches the warm honey-teak wooden bench in the reference photo
    teak: { base: [164, 108, 56], dark: [108, 64, 28], light: [192, 136, 78], rough: 96, seed: 611 },
    // Architectural walnut-oak office door
    door: { base: [126, 86, 54], dark: [82, 52, 30], light: [152, 110, 74], rough: 112, seed: 719 },
    // Warm satin skirting trim
    skirting: { base: [132, 94, 62], dark: [92, 62, 38], light: [156, 116, 80], rough: 108, seed: 823 },
  };
  const pal = palettes[variant] || palettes.teak;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbmTileable(u, v, 3, 4, pal.seed);
      const streak = fbmTileable(u * 0.5, v, 12, 3, pal.seed + 19);
      const ringCoord = (v * 9.5 + warp * 3.2 + Math.sin(u * Math.PI * 2) * 0.45);
      const ring = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 2);
      const sharpRing = Math.pow(ring, 2.2);

      // Fine wood vessel pores elongated along U
      const poreNoise = fbmTileable(u, v, 32, 2, pal.seed + 51);
      const pore = poreNoise < 0.24 ? (0.24 - poreNoise) * 3.5 : 0;

      // Subtle patina/wear patches
      const wear = fbmTileable(u, v, 2, 3, pal.seed + 83);

      const mix = Math.min(1, Math.max(0, sharpRing * 0.65 + streak * 0.35));
      const idx = (y * size + x) * 4;

      const r = pal.dark[0] * (1 - mix) + pal.base[0] * mix + (wear - 0.5) * 18 + (pal.light[0] - pal.base[0]) * Math.max(0, ring - 0.72) - pore * 38;
      const g = pal.dark[1] * (1 - mix) + pal.base[1] * mix + (wear - 0.5) * 14 + (pal.light[1] - pal.base[1]) * Math.max(0, ring - 0.72) - pore * 28;
      const b = pal.dark[2] * (1 - mix) + pal.base[2] * mix + (wear - 0.5) * 10 + (pal.light[2] - pal.base[2]) * Math.max(0, ring - 0.72) - pore * 18;

      colImg.data[idx] = Math.min(255, Math.max(0, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colImg.data[idx + 3] = 255;

      const bVal = Math.min(255, Math.max(0, 138 + (sharpRing - 0.5) * 36 - pore * 88 + (streak - 0.5) * 20));
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = bVal;
      bmpImg.data[idx + 3] = 255;

      const rVal = Math.min(255, Math.max(48, pal.rough + (1 - sharpRing) * 28 + pore * 65 + (wear - 0.5) * 24));
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = rVal;
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [1.5, 1.5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [1.5, 1.5], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [1.5, 1.5], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Woven light-grey melange upholstery fabric for the carved wooden bench cushion.
 */
export function createCushionFabricMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = size;
  colC.height = bmpC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = Math.sin(x * Math.PI * 0.5) * 0.5 + 0.5;
      const weft = Math.sin(y * Math.PI * 0.5) * 0.5 + 0.5;
      const checker = ((x >> 1) + (y >> 1)) & 1;
      const weave = checker ? warp * 0.72 + weft * 0.28 : weft * 0.72 + warp * 0.28;
      const melange = fbmTileable(u, v, 6, 3, 941);
      const fiber = hash2(x, y, 947);

      const base = 188 + (melange - 0.5) * 20 + (weave - 0.5) * 18 + (fiber - 0.5) * 10;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, Math.max(0, base + 3));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, base));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, base - 5));
      colImg.data[idx + 3] = 255;

      const bVal = Math.min(255, Math.max(0, 128 + (weave - 0.5) * 110 + (fiber - 0.5) * 35));
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = bVal;
      bmpImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [4, 2.2], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [4, 2.2], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Breathable dark nylon micro-mesh texture for ergonomic office chair backrest & seat.
 */
export function createChairMeshMaps(aniso = 8) {
  const size = 256;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = size;
  colC.height = bmpC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x % 6) / 6;
      const gy = (y % 6) / 6;
      const dx = Math.abs(gx - 0.5) * 2;
      const dy = Math.abs(gy - 0.5) * 2;
      const hole = Math.hypot(dx, dy) < 0.58 ? 1 : 0;
      const thread = Math.max(1 - Math.abs(gx - 0.1) * 4, 1 - Math.abs(gy - 0.1) * 4, 0);
      const n = (hash2(x, y, 1021) - 0.5) * 6;
      const lum = hole ? 14 + n * 0.4 : 30 + thread * 14 + n;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.max(0, lum);
      colImg.data[idx + 1] = Math.max(0, lum + 1);
      colImg.data[idx + 2] = Math.max(0, lum + 3);
      colImg.data[idx + 3] = 255;

      const bVal = hole ? 28 : 165 + thread * 65;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, bVal);
      bmpImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [12, 14], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [12, 14], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Dark charcoal textured matte laminate for the foreground desk surface.
 */
export function createDeskLaminateMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTileable(u, v, 4, 3, 1117);
      const speck = hash2(x, y, 1123);
      const fine = fbmTileable(u, v, 32, 2, 1129);
      const base = 44 + (macro - 0.5) * 9 + (fine - 0.5) * 6 + (speck - 0.5) * 9;
      const idx = (y * size + x) * 4;

      colImg.data[idx] = Math.max(0, base);
      colImg.data[idx + 1] = Math.max(0, base + 2);
      colImg.data[idx + 2] = Math.max(0, base + 5);
      colImg.data[idx + 3] = 255;

      const bVal = 128 + (speck - 0.5) * 58 + (fine - 0.5) * 32;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;

      const rVal = 96 + (macro - 0.5) * 26 + (speck - 0.5) * 18;
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(40, rVal));
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [2.4, 1.2], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [2.4, 1.2], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [2.4, 1.2], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Navy cotton piqué polo knit fabric (matches the man's navy polo in the reference photo).
 */
export function createPoloFabricMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Classic cotton piqué honeycomb micro-knit
      const px = (x + ((y >> 1) & 1) * 2) % 4;
      const py = y % 4;
      const cell = (px === 1 || px === 2) && (py === 1 || py === 2) ? 1 : 0;
      const softMottle = fbmTileable(u, v, 5, 4, 1301);
      const fiber = hash2(x, y, 1307);

      const delta = (softMottle - 0.5) * 12 + (cell ? 5 : -4) + (fiber - 0.5) * 4;
      const idx = (y * size + x) * 4;

      // Exact slate-navy matched to assets/polo.jpg mean RGB (~[59, 60, 78])
      colImg.data[idx] = Math.min(255, Math.max(0, 59 + delta * 0.85));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, 60 + delta * 0.9));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, 78 + delta * 1.05));
      colImg.data[idx + 3] = 255;

      const bVal = 112 + cell * 48 + (softMottle - 0.5) * 28 + (fiber - 0.5) * 22;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;

      const rVal = 208 + (1 - cell) * 18 + (softMottle - 0.5) * 20;
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(150, rVal));
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [6, 6], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [6, 6], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [6, 6], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Embroidered dark shield chest crest ("MW") matching the left-chest logo in the photo.
 */
export function createChestCrestTexture(aniso = 8) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const traceShield = (inset = 0) => {
    const cx = 128;
    ctx.beginPath();
    ctx.moveTo(cx, 22 + inset);
    ctx.quadraticCurveTo(182 - inset, 28 + inset, 212 - inset, 56 + inset);
    ctx.quadraticCurveTo(212 - inset, 152 - inset, cx, 232 - inset);
    ctx.quadraticCurveTo(44 + inset, 152 - inset, 44 + inset, 56 + inset);
    ctx.quadraticCurveTo(74 + inset, 28 + inset, cx, 22 + inset);
    ctx.closePath();
  };

  // Outer shield border (dark charcoal embroidered satin stitch)
  traceShield(0);
  ctx.fillStyle = '#20232d';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#6c7286';
  ctx.stroke();

  // Inner pinstripe fill
  ctx.save();
  traceShield(16);
  ctx.clip();
  ctx.fillStyle = '#262a37';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#666c80';
  ctx.lineWidth = 4;
  for (let x = 58; x <= 198; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, 225);
    ctx.stroke();
  }
  ctx.restore();

  traceShield(16);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6a7084';
  ctx.stroke();

  // Central dark banner behind "MW"
  ctx.fillStyle = '#20232d';
  ctx.fillRect(62, 92, 132, 56);
  ctx.strokeStyle = '#6d7388';
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 92, 132, 56);

  ctx.fillStyle = '#9aa1b4';
  ctx.font = '700 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MW', 128, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dark charcoal cotton-twill trouser fabric with diagonal weave & subtle fold shading.
 */
export function createTrousersFabricMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = size;
  colC.height = bmpC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const twill = Math.sin((x + y) * 1.15) * 0.5 + 0.5;
      const mottle = fbmTileable(u, v, 5, 3, 1451);
      const grain = hash2(x, y, 1453);

      const base = 36 + (mottle - 0.5) * 11 + (twill - 0.5) * 5 + (grain - 0.5) * 4;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.max(0, base);
      colImg.data[idx + 1] = Math.max(0, base + 1);
      colImg.data[idx + 2] = Math.max(0, base + 3);
      colImg.data[idx + 3] = 255;

      const bVal = 128 + (twill - 0.5) * 48 + (mottle - 0.5) * 32 + (grain - 0.5) * 20;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [4, 5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [4, 5], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Natural fair-warm human skin maps (neck, arms, forearms, wrists, hands)
 * matched seamlessly to the attached portrait's complexion.
 */
export function createSkinMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const blotch = fbmTileable(u, v, 4, 4, 1601);
      const warmVar = fbmTileable(u, v, 8, 3, 1607);
      const pore = hash2(x, y, 1609);

      // Warm light-olive skin matching assets/portrait.jpg & portrait-face.glb (~#caa386)
      const r = 202 + (blotch - 0.5) * 11 + (warmVar - 0.5) * 6 + (pore - 0.5) * 3.2;
      const g = 163 + (blotch - 0.5) * 9 + (warmVar - 0.5) * 5 + (pore - 0.5) * 2.8;
      const b = 134 + (blotch - 0.5) * 8 + (warmVar - 0.5) * 4 + (pore - 0.5) * 2.4;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, Math.max(0, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colImg.data[idx + 3] = 255;

      // Subtle dermal micro-pores & fine skin grain
      const bVal = 128 + (pore - 0.5) * 38 + (warmVar - 0.5) * 20;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;

      // Natural matte skin roughness (~0.68 - 0.77) matching portraitFaceMesh (0.72)
      const rVal = 184 + (blotch - 0.5) * 22 + (pore - 0.5) * 10;
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(150, rVal));
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [2, 2], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [2, 2], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [2, 2], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Rich dark-brown hair strand textures (matching the portrait's swept dark brown hair)
 * with realistic strand depth, warm highlights, and bump relief.
 */
export function createHairMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = size;
  colC.height = bmpC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Directional flowing hair strands with soft natural clumping & sheen bands
      const strand = fbmTileable(u, v * 0.18, 56, 3, 1721);
      const fineStrand = fbmTileable(u, v * 0.10, 112, 2, 1747);
      const clump = fbmTileable(u, v * 0.42, 12, 3, 1723);
      const sheenBand = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 + clump * 1.4);
      const fine = hash2(x, y, 1733);

      // Rich warm dark-brown matching portrait (#3a261a to #6e4c34 — unmistakably dark brown, not black)
      const t = strand * 0.56 + fineStrand * 0.24 + clump * 0.12 + sheenBand * 0.08;
      const r = 42 + t * 68 + (fine - 0.5) * 7;
      const g = 29 + t * 47 + (fine - 0.5) * 5;
      const b = 22 + t * 35 + (fine - 0.5) * 4;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, Math.max(20, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(14, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(11, b));
      colImg.data[idx + 3] = 255;

      const bVal = 20 + strand * 168 + fineStrand * 52 + (clump - 0.5) * 32;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [3.0, 2.5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [3.0, 2.5], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Refines the photo-mapped head texture (`assets/head-color.jpg`) in-memory to eliminate
 * the pale hairline band, strengthen the short dark beard & sideburns to match the portrait,
 * soften eye/lip cutout edges, add dermal pore micro-texture, and generate matching bump &
 * roughness maps.
 */
export function createRefinedHeadMaps(headImg, aniso = 8) {
  const S = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = S;
  colC.height = bmpC.height = rghC.height = S;

  const ctx = colC.getContext('2d');
  const bCtx = bmpC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  // Start with the portrait-mapped head texture
  ctx.drawImage(headImg, 0, 0, S, S);

  // Neutral base bump & skin roughness
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#929292'; // ~0.57 skin roughness
  rCtx.fillRect(0, 0, S, S);

  const rng = mulberry32(202612);

  // 1. NATURAL ASYMMETRIC SIDE-PARTED HAIRLINE (HIGH ON VIEWER-LEFT PART, SWEPT TOWARD RIGHT)
  // First warm-blend the upper forehead skin so there is zero pale band above the forehead
  const fhSkinGrad = ctx.createLinearGradient(0, 0.14 * S, 0, 0.25 * S);
  fhSkinGrad.addColorStop(0.0, 'rgba(208, 171, 152, 0.72)');
  fhSkinGrad.addColorStop(0.55, 'rgba(216, 179, 160, 0.35)');
  fhSkinGrad.addColorStop(1.0, 'rgba(218, 182, 162, 0.0)');
  ctx.fillStyle = fhSkinGrad;
  ctx.fillRect(0.28 * S, 0.14 * S, 0.44 * S, 0.12 * S);

  // Paint natural feathered dark-brown hairline following the side part (higher at t~0.24, sweeping down toward t~0.95)
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const t = rng();
    const x = (0.285 + t * 0.43) * S;
    // Clear side part notch on viewer-left (t ~ 0.22): higher open forehead there, sweeping diagonally right
    const partLift = Math.exp(-Math.pow((t - 0.22) / 0.14, 2)) * 0.028 * S;
    const sweepDrop = (t - 0.22) * 0.036 * S;
    const yTop = 0.105 * S;
    const yBot = 0.174 * S + sweepDrop - partLift + (rng() - 0.5) * 0.018 * S;
    const alpha = 0.38 + rng() * 0.54;
    const shade = Math.floor(rng() * 32);
    ctx.strokeStyle = `rgba(${50 + shade}, ${36 + Math.floor(shade * 0.74)}, ${27 + Math.floor(shade * 0.56)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x - (t < 0.22 ? -6 : 8), yTop);
    ctx.quadraticCurveTo(x + (t < 0.22 ? -5 : 10), (yTop + yBot) * 0.5, x + (t < 0.22 ? -8 : 16), yBot);
    ctx.stroke();

    bCtx.strokeStyle = `rgba(198,198,198,${(alpha * 0.55).toFixed(2)})`;
    bCtx.lineWidth = 1.8;
    bCtx.beginPath();
    bCtx.moveTo(x, yTop);
    bCtx.lineTo(x + (t < 0.22 ? -6 : 12), yBot);
    bCtx.stroke();
  }
  ctx.restore();

  // 2. NATURAL TEMPLES & TAPERED SIDEBURNS CONNECTING HAIR SEAMLESSLY TO JAW BEARD
  // Measured on head.glb: left_sideburn cx=[0.20,0.35], right_sideburn cx=[0.65,0.80], cy=[0.24,0.47]
  for (const side of [-1, 1]) {
    const cx = (0.5 + side * 0.228) * S;
    const sbGrad = ctx.createRadialGradient(cx, 0.355 * S, 10, cx, 0.36 * S, 0.095 * S);
    sbGrad.addColorStop(0, 'rgba(48, 34, 25, 0.86)');
    sbGrad.addColorStop(0.55, 'rgba(58, 43, 33, 0.56)');
    sbGrad.addColorStop(1, 'rgba(58, 43, 33, 0)');
    ctx.fillStyle = sbGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 0.36 * S, 0.056 * S, 0.135 * S, side * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 420; i++) {
      const fy = rng();
      const px = cx + (rng() - 0.5) * 0.068 * S - side * fy * 0.018 * S;
      const py = (0.22 + fy * 0.255) * S;
      const len = (5 + rng() * 9) * (1 - fy * 0.2);
      const shade = Math.floor(rng() * 30);
      ctx.strokeStyle = `rgba(${38 + shade}, ${28 + Math.floor(shade * 0.78)}, ${21 + Math.floor(shade * 0.62)}, ${(0.42 + rng() * 0.48).toFixed(2)})`;
      ctx.lineWidth = 1.1 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - side * 2.8, py + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. SHORT, DARK, FULL BEARD ALONG ENTIRE JAWLINE, LOWER CHEEKS, CHIN, UNDER-CHIN & FULL MOUSTACHE
  // Verified head.glb UVs: left_jaw cx=[0.21,0.43], right_jaw cx=[0.56,0.79], chin cy=[0.47,0.58], under_chin cy=[0.58,0.66]
  ctx.save();
  const jawPath = new Path2D();
  jawPath.moveTo(0.245 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.255 * S, 0.525 * S, 0.385 * S, 0.618 * S);
  jawPath.quadraticCurveTo(0.500 * S, 0.655 * S, 0.615 * S, 0.618 * S);
  jawPath.quadraticCurveTo(0.745 * S, 0.525 * S, 0.755 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.685 * S, 0.428 * S, 0.605 * S, 0.468 * S);
  jawPath.quadraticCurveTo(0.550 * S, 0.488 * S, 0.500 * S, 0.488 * S);
  jawPath.quadraticCurveTo(0.450 * S, 0.488 * S, 0.395 * S, 0.468 * S);
  jawPath.quadraticCurveTo(0.315 * S, 0.428 * S, 0.245 * S, 0.375 * S);
  jawPath.closePath();

  // Rich dark-brown/charcoal base undercoat so the beard reads full & dense (not thin or pale)
  ctx.filter = 'blur(11px)';
  ctx.fillStyle = 'rgba(36, 26, 20, 0.76)';
  ctx.fill(jawPath);
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = 'rgba(32, 23, 18, 0.46)';
  ctx.fill(jawPath);
  ctx.filter = 'none';

  // Subtle lighter skin patches flanking the soul patch just under the lower lip (matching portrait)
  for (const side of [-1, 1]) {
    const patchG = ctx.createRadialGradient((0.5 + side * 0.036) * S, 0.494 * S, 2, (0.5 + side * 0.036) * S, 0.494 * S, 0.028 * S);
    patchG.addColorStop(0, 'rgba(202, 162, 144, 0.48)');
    patchG.addColorStop(1, 'rgba(202, 162, 144, 0)');
    ctx.fillStyle = patchG;
    ctx.beginPath();
    ctx.ellipse((0.5 + side * 0.036) * S, 0.494 * S, 0.026 * S, 0.015 * S, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6,200 crisp short dark beard hairs across full jawline, cheeks, chin & under-chin
  ctx.lineCap = 'round';
  for (let i = 0; i < 6200; i++) {
    const angle = (rng() - 0.5) * Math.PI * 1.18;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const radial = 0.64 + rng() * 0.42;
    const x = (0.50 + sinA * 0.242 * radial) * S;
    const y = (0.415 + cosA * 0.205 * radial) * S;

    // Exclude mouth/lips oval so lips stay clean and natural
    const dxMouth = (x - 0.50 * S) / (0.064 * S);
    const dyMouth = (y - 0.464 * S) / (0.022 * S);
    if (dxMouth * dxMouth + dyMouth * dyMouth < 1.0) continue;

    // Slightly lighter right beside the soul patch under lower lip
    const dxL = (x - 0.464 * S) / (0.022 * S);
    const dxR = (x - 0.536 * S) / (0.022 * S);
    const dyUnder = (y - 0.494 * S) / (0.014 * S);
    if ((dxL * dxL + dyUnder * dyUnder < 1.0 || dxR * dxR + dyUnder * dyUnder < 1.0) && rng() < 0.62) continue;

    // Natural feathered cheek top line (slopes down toward mouth corners) & clean under-jaw taper
    const cheekTop = 0.370 + (1 - Math.abs(sinA)) * 0.055;
    const cheekFade = Math.min(1, Math.max(0, (y / S - cheekTop) / 0.052));
    const lowerFade = Math.min(1, Math.max(0, (0.648 - y / S) / 0.050));
    const density = cheekFade * lowerFade;
    if (rng() > density) continue;

    const shade = Math.floor(rng() * 32);
    const alpha = (0.44 + rng() * 0.48) * density;
    ctx.strokeStyle = `rgba(${26 + shade}, ${19 + Math.floor(shade * 0.78)}, ${15 + Math.floor(shade * 0.62)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.0 + rng() * 1.45;
    const len = 3.4 + rng() * 5.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sinA * 1.8 + (rng() - 0.5) * 1.5, y + len);
    ctx.stroke();

    // Matching directional stubble bump & matte roughness
    bCtx.strokeStyle = `rgba(228,228,228,${(alpha * 0.58).toFixed(2)})`;
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sinA * 1.4, y + len * 0.85);
    bCtx.stroke();
    rCtx.fillStyle = `rgba(232,232,232,${(alpha * 0.58).toFixed(2)})`;
    rCtx.fillRect(x, y, 2.5, 3.5);
  }

  // Full, dense dark moustache above upper lip connecting cleanly into the beard at mouth corners
  const stacheGrad = ctx.createRadialGradient(0.50 * S, 0.440 * S, 8, 0.50 * S, 0.442 * S, 0.095 * S);
  stacheGrad.addColorStop(0, 'rgba(32, 23, 18, 0.72)');
  stacheGrad.addColorStop(0.7, 'rgba(36, 26, 20, 0.48)');
  stacheGrad.addColorStop(1, 'rgba(36, 26, 20, 0)');
  ctx.fillStyle = stacheGrad;
  ctx.beginPath();
  ctx.ellipse(0.50 * S, 0.441 * S, 0.092 * S, 0.021 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 950; i++) {
    const t = (rng() - 0.5) * 2; // -1..1
    const mx = (0.50 + t * 0.094) * S;
    const archY = 0.432 + Math.abs(t) * 0.020 + (rng() - 0.5) * 0.017;
    const my = archY * S;
    const shade = Math.floor(rng() * 28);
    const alpha = 0.52 + rng() * 0.42;
    ctx.strokeStyle = `rgba(${24 + shade}, ${18 + Math.floor(shade * 0.78)}, ${14 + Math.floor(shade * 0.62)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.05 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + t * 3.8, my + 4.4 + rng() * 3.2);
    ctx.stroke();

    bCtx.fillStyle = `rgba(222,222,222,${(alpha * 0.45).toFixed(2)})`;
    bCtx.fillRect(mx, my, 2, 3);
    rCtx.fillStyle = `rgba(228,228,228,${(alpha * 0.5).toFixed(2)})`;
    rCtx.fillRect(mx, my, 3, 4);
  }
  ctx.restore();

  // 4. CALM NATURAL EYEBROWS, CLEAN EYELIDS & RELAXED NEUTRAL LIPS
  // Natural dark-brown eyebrows matching the portrait (calm, straight-ish, softly tapered)
  ctx.save();
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const bx0 = (0.5 + side * 0.036) * S;
    const bx1 = (0.5 + side * 0.118) * S;
    for (let i = 0; i < 180; i++) {
      const t = rng();
      const x = bx0 + (bx1 - bx0) * t;
      const arch = Math.sin(t * Math.PI) * 0.006 * S;
      const y = (0.268 - arch * 0.6 + (rng() - 0.5) * 0.012 * (1 - t * 0.35)) * S;
      const shade = Math.floor(rng() * 24);
      ctx.strokeStyle = `rgba(${34 + shade}, ${24 + Math.floor(shade * 0.78)}, ${18 + Math.floor(shade * 0.6)}, ${(0.35 + rng() * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.0 + rng() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * (4 + rng() * 4), y + 0.8 + (rng() - 0.5) * 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Soft warm natural lip tone over the bright cutout ring around the mouth
  const lipGrad = ctx.createRadialGradient(0.50 * S, 0.465 * S, 6, 0.50 * S, 0.465 * S, 0.056 * S);
  lipGrad.addColorStop(0, 'rgba(184, 122, 112, 0.58)');
  lipGrad.addColorStop(0.65, 'rgba(170, 112, 102, 0.36)');
  lipGrad.addColorStop(1, 'rgba(170, 112, 102, 0)');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(0.50 * S, 0.465 * S, 0.060 * S, 0.020 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle relaxed neutral closed-mouth crease (gentle slight upward corners, calm neutral)
  ctx.strokeStyle = 'rgba(102, 56, 50, 0.46)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0.450 * S, 0.464 * S);
  ctx.quadraticCurveTo(0.50 * S, 0.468 * S, 0.550 * S, 0.464 * S);
  ctx.stroke();

  // Clean dark upper lash line & soft lower-lid shading around both eye openings
  for (const ex of [0.428, 0.571]) {
    // Upper lash line (stronger on top for natural relaxed eyelid framing)
    ctx.strokeStyle = 'rgba(42, 28, 21, 0.72)';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.ellipse(ex * S, 0.293 * S, 0.033 * S, 0.010 * S, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    // Soft lower lash border
    ctx.strokeStyle = 'rgba(84, 58, 48, 0.40)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(ex * S, 0.296 * S, 0.032 * S, 0.009 * S, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  }

  // 5. NATURAL UNDER-JAW AMBIENT SHADOW & SUBTLE DERMAL MICRO-TEXTURE ON NECK/EARS
  const neckShade = ctx.createRadialGradient(0.50 * S, 0.61 * S, 0.04 * S, 0.50 * S, 0.65 * S, 0.20 * S);
  neckShade.addColorStop(0, 'rgba(135, 92, 74, 0.24)');
  neckShade.addColorStop(0.55, 'rgba(175, 134, 114, 0.10)');
  neckShade.addColorStop(1, 'rgba(214, 178, 160, 0)');
  ctx.fillStyle = neckShade;
  ctx.fillRect(0.20 * S, 0.54 * S, 0.60 * S, 0.34 * S);

  // Clean out the tiny stray photo artefact patches near bottom of head-color.jpg (neck base UV corners)
  ctx.fillStyle = '#d3b2a1';
  ctx.fillRect(0.18 * S, 0.85 * S, 0.11 * S, 0.12 * S);
  ctx.fillRect(0.71 * S, 0.85 * S, 0.11 * S, 0.12 * S);

  // Subtle organic skin pore noise across bump & roughness maps
  const bImg = bCtx.getImageData(0, 0, S, S);
  for (let i = 0; i < bImg.data.length; i += 4) {
    const px = (i >> 2) % S;
    const py = (i >> 2) / S | 0;
    const n = (hash2(px, py, 3301) - 0.5) * 28;
    const v = Math.min(255, Math.max(0, bImg.data[i] + n));
    bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = v;
  }
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colC);
  map.flipY = true;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bmpC);
  bumpMap.flipY = true;
  bumpMap.anisotropy = aniso;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rghC);
  roughnessMap.flipY = true;
  roughnessMap.anisotropy = aniso;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

/**
 * High-res realistic eyeball texture (sclera with subtle depth shading, limbal ring,
 * radial brown iris fibers, dark pupil, natural catchlight).
 */
export function createEyeTexture(aniso = 8) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm natural sclera with soft depth at outer/inner corners
  const scleraGrad = ctx.createRadialGradient(w * 0.5, h * 0.52, 36, w * 0.5, h * 0.52, w * 0.56);
  scleraGrad.addColorStop(0, '#e3dcd3');
  scleraGrad.addColorStop(0.62, '#d1c5b8');
  scleraGrad.addColorStop(1, '#ae998b');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, w, h);

  // Calm, natural iris proportioned realistically to the almond eye opening (3.02:1 UV aspect),
  // so the iris renders as a true crisp circle tucked gently under the upper lid shadow
  const cx = w * 0.5;
  const cy = h * 0.46;
  const rx = 58;
  const ry = 86;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);

  const irisGrad = ctx.createRadialGradient(0, 0, 16, 0, 0, rx);
  irisGrad.addColorStop(0, '#0e0805');
  irisGrad.addColorStop(0.40, '#361d0f');
  irisGrad.addColorStop(0.74, '#5a3219');
  irisGrad.addColorStop(0.90, '#271409');
  irisGrad.addColorStop(1, '#140a05');
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Subtle radial warm-brown iris fibers
  const rng = mulberry32(404);
  for (let i = 0; i < 140; i++) {
    const a = (i / 140) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const inner = 20 + rng() * 10;
    const outer = rx * (0.72 + rng() * 0.22);
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(136,80,44,0.38)' : 'rgba(20,9,4,0.44)';
    ctx.lineWidth = 1.0 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }

  // Deep black pupil centered for calm forward gaze
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#070505';
  ctx.fill();

  // Soft crisp studio catchlight
  ctx.beginPath();
  ctx.ellipse(-11, -13, 8, 6.5, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,252,245,0.92)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(10, 11, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,248,236,0.38)';
  ctx.fill();

  ctx.restore();

  // Natural upper-eyelid ambient shadow over the top of the iris & sclera (eliminates staring look!)
  const lidShadow = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  lidShadow.addColorStop(0.0, 'rgba(46, 29, 22, 0.72)');
  lidShadow.addColorStop(0.45, 'rgba(54, 35, 27, 0.32)');
  lidShadow.addColorStop(1.0, 'rgba(54, 35, 27, 0.0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, w, h * 0.42);

  // Subtle lower-lid soft shadow
  const botShadow = ctx.createLinearGradient(0, h * 0.80, 0, h);
  botShadow.addColorStop(0.0, 'rgba(65, 44, 36, 0.0)');
  botShadow.addColorStop(1.0, 'rgba(65, 44, 36, 0.30)');
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, h * 0.80, w, h * 0.20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Blue-and-white folded umbrella texture with crisp "PHARMACY" lettering,
 * green/blue emblem accents, stitched gore seams, and subtle pleat shadows.
 */
export function createUmbrellaTexture(aniso = 8) {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // 8 alternating white & royal-blue umbrella panels around circumference
  const panels = 8;
  const pw = w / panels;
  for (let i = 0; i < panels; i++) {
    const isBlue = i % 2 === 0;
    const x0 = i * pw;
    const grad = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
    if (isBlue) {
      grad.addColorStop(0, '#143778');
      grad.addColorStop(0.22, '#2153a6');
      grad.addColorStop(0.75, '#1b4794');
      grad.addColorStop(1, '#102d63');
    } else {
      grad.addColorStop(0, '#d5dce6');
      grad.addColorStop(0.22, '#f5f7fb');
      grad.addColorStop(0.78, '#eef2f8');
      grad.addColorStop(1, '#cdd5e0');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, pw + 1, h);

    // Subtle decorative stripe near top of blue panels
    if (isBlue) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(x0 + pw * 0.14, 150, pw * 0.72, 16);
      ctx.fillRect(x0 + pw * 0.22, 185, pw * 0.56, 10);
    } else {
      // Green-blue pharmacy accent ribbon + vertical "PHARMACY" text
      ctx.fillStyle = '#48a165';
      ctx.beginPath();
      ctx.moveTo(x0 + pw * 0.15, 420);
      ctx.quadraticCurveTo(x0 + pw * 0.55, 465, x0 + pw * 0.85, 415);
      ctx.lineTo(x0 + pw * 0.85, 445);
      ctx.quadraticCurveTo(x0 + pw * 0.55, 492, x0 + pw * 0.15, 448);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(x0 + pw * 0.52, 595);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#1b3564';
      ctx.font = '800 46px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PHARMACY', 0, 0);
      ctx.restore();
    }

    // Panel seam shadow & stitching line
    ctx.strokeStyle = 'rgba(12,20,36,0.34)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, h);
    ctx.stroke();
  }

  // Soft fold shading bands along length
  const foldShade = ctx.createLinearGradient(0, 0, 0, h);
  foldShade.addColorStop(0, 'rgba(10,16,28,0.22)');
  foldShade.addColorStop(0.18, 'rgba(0,0,0,0)');
  foldShade.addColorStop(0.52, 'rgba(10,16,28,0.14)');
  foldShade.addColorStop(0.56, 'rgba(0,0,0,0)');
  foldShade.addColorStop(1, 'rgba(10,16,28,0.28)');
  ctx.fillStyle = foldShade;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial contact shadow decal texture for grounding every leg, caster, foot & prop.
 */
export function createContactShadowTexture(coreOpacity = 0.55) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(26,18,12,${coreOpacity})`);
  g.addColorStop(0.32, `rgba(30,22,15,${(coreOpacity * 0.65).toFixed(3)})`);
  g.addColorStop(0.68, `rgba(34,25,18,${(coreOpacity * 0.22).toFixed(3)})`);
  g.addColorStop(1, 'rgba(34,25,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Linear ambient occlusion gradient strip for wall-floor, wall-ceiling, and wall corners.
 */
export function createLinearAOTexture(strength = 0.26) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, `rgba(34,26,18,${strength})`);
  g.addColorStop(0.35, `rgba(34,26,18,${(strength * 0.36).toFixed(3)})`);
  g.addColorStop(1, 'rgba(34,26,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Large glossy cream/beige porcelain floor tiles with visible grout lines for the meeting room.
 */
export function createMeetingFloorTileMaps(aniso = 8) {
  const size = 1024;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  const tileSize = size / 2;
  const groutHalf = 4.0;
  const bevelWidth = 7;
  const tileSeeds = [
    { dr: 3, dg: 2, db: 0, sx: 0.12, sy: 0.25, seed: 211 },
    { dr: -2, dg: -2, db: -1, sx: 0.44, sy: 0.61, seed: 317 },
    { dr: -1, dg: -1, db: -2, sx: 0.73, sy: 0.18, seed: 419 },
    { dr: 2, dg: 1, db: 1, sx: 0.56, sy: 0.81, seed: 523 },
  ];

  for (let y = 0; y < size; y++) {
    const ty = y < tileSize ? 0 : 1;
    const ly = y % tileSize;
    const dyEdge = Math.min(ly, tileSize - 1 - ly);

    for (let x = 0; x < size; x++) {
      const tx = x < tileSize ? 0 : 1;
      const lx = x % tileSize;
      const dxEdge = Math.min(lx, tileSize - 1 - lx);
      const dEdge = Math.min(dxEdge, dyEdge);

      const tInfo = tileSeeds[ty * 2 + tx];
      const u = (lx / tileSize + tInfo.sx) % 1;
      const v = (ly / tileSize + tInfo.sy) % 1;
      const idx = (y * size + x) * 4;

      if (dEdge < groutHalf) {
        const gNoise = (hash2(x, y, 777) - 0.5) * 14;
        colImg.data[idx] = Math.min(255, Math.max(0, 146 + gNoise));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, 138 + gNoise));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, 126 + gNoise));
        colImg.data[idx + 3] = 255;

        bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = 28;
        bmpImg.data[idx + 3] = 255;

        rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = 232;
        rghImg.data[idx + 3] = 255;
      } else {
        const cloud = fbmTileable(u, v, 3, 4, tInfo.seed);
        const veinRaw = fbmTileable(u + cloud * 0.22, v - cloud * 0.16, 4, 3, tInfo.seed + 31);
        const vein = Math.pow(Math.max(0, 1 - Math.abs(veinRaw - 0.5) * 8.5), 2);
        const micro = hash2(x, y, 912);

        const bevelT = Math.min(1, (dEdge - groutHalf) / bevelWidth);
        const bevelSmooth = bevelT * bevelT * (3 - 2 * bevelT);
        const edgeAO = 0.94 + 0.06 * bevelSmooth;

        // Warm glossy cream/beige tile matching photo
        const r = (232 + tInfo.dr + (cloud - 0.5) * 12 - vein * 10 + (micro - 0.5) * 2) * edgeAO;
        const g = (224 + tInfo.dg + (cloud - 0.5) * 11 - vein * 9 + (micro - 0.5) * 2) * edgeAO;
        const b = (209 + tInfo.db + (cloud - 0.5) * 10 - vein * 8 + (micro - 0.5) * 2) * edgeAO;

        colImg.data[idx] = Math.min(255, Math.max(0, r));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        colImg.data[idx + 3] = 255;

        const bTile = 132 + bevelSmooth * 106 + (cloud - 0.5) * 10;
        bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bTile));
        bmpImg.data[idx + 3] = 255;

        // High-gloss porcelain (~0.10 - 0.18 roughness)
        const rTile = 26 + (1 - bevelSmooth) * 38 + (cloud - 0.5) * 14 + vein * 10;
        rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(18, rTile));
        rghImg.data[idx + 3] = 255;
      }
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [4.6, 4.25], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [4.6, 4.25], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [4.6, 4.25], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * White speckled acoustic ceiling tile texture with crisp black suspended T-bar grid.
 */
export function createCeilingTileMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = bmpC.width = size;
  colC.height = bmpC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');

  // Warm off-white mineral fiber ceiling tile base
  colCtx.fillStyle = '#ebe6dc';
  colCtx.fillRect(0, 0, size, size);
  bmpCtx.fillStyle = '#c8c8c8';
  bmpCtx.fillRect(0, 0, size, size);

  // Mineral fiber speckles & acoustic fissures (characteristic of office suspended tiles)
  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 11, 301) * size;
    const y = hash2(i, 23, 302) * size;
    const r = 0.7 + hash2(i, 37, 303) * 1.9;
    const dark = hash2(i, 41, 304);
    if (dark > 0.65) {
      colCtx.fillStyle = `rgba(68,62,56,${(0.18 + (dark - 0.65) * 0.95).toFixed(2)})`;
      bmpCtx.fillStyle = '#484848';
    } else {
      colCtx.fillStyle = `rgba(148,140,128,${(0.12 + dark * 0.2).toFixed(2)})`;
      bmpCtx.fillStyle = '#929292';
    }
    colCtx.beginPath();
    colCtx.ellipse(x, y, r * (1 + hash2(i, 53, 305) * 1.4), r * 0.7, hash2(i, 61, 306) * Math.PI, 0, Math.PI * 2);
    colCtx.fill();
    bmpCtx.fillRect(x, y, r * 1.2, r * 1.2);
  }

  // Subtle recessed edge bevel inside black T-bar frame
  colCtx.strokeStyle = 'rgba(40,38,36,0.28)';
  colCtx.lineWidth = 10;
  colCtx.strokeRect(10, 10, size - 20, size - 20);

  // Crisp black suspended ceiling T-bar grid around tile perimeter
  colCtx.fillStyle = '#181a1d';
  const bar = 10;
  colCtx.fillRect(0, 0, size, bar);
  colCtx.fillRect(0, size - bar, size, bar);
  colCtx.fillRect(0, 0, bar, size);
  colCtx.fillRect(size - bar, 0, bar, size);

  bmpCtx.fillStyle = '#202020';
  bmpCtx.fillRect(0, 0, size, bar);
  bmpCtx.fillRect(0, size - bar, size, bar);
  bmpCtx.fillRect(0, 0, bar, size);
  bmpCtx.fillRect(size - bar, 0, bar, size);

  return {
    map: finalizeTex(colC, { repeat: [12, 11], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [12, 11], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Light warm oak/ash wood-grain laminate maps for the long meeting table & round table.
 */
export function createLightOakMaps(aniso = 8) {
  const size = 512;
  const colC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  colC.width = bmpC.width = rghC.width = size;
  colC.height = bmpC.height = rghC.height = size;

  const colCtx = colC.getContext('2d');
  const bmpCtx = bmpC.getContext('2d');
  const rghCtx = rghC.getContext('2d');

  const colImg = colCtx.createImageData(size, size);
  const bmpImg = bmpCtx.createImageData(size, size);
  const rghImg = rghCtx.createImageData(size, size);

  const base = [212, 174, 130];
  const dark = [174, 132, 88];
  const light = [232, 200, 158];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const warp = fbmTileable(u, v, 3, 4, 901) * 0.16;
      const rings = Math.sin((u * 16 + warp * 9.5) * Math.PI * 2) * 0.5 + 0.5;
      const fine = fbmTileable(u * 6, v * 1.5, 4, 3, 919);
      const streak = Math.sin((u * 64 + fine * 3.2) * Math.PI * 2) * 0.5 + 0.5;
      const pore = hash2(x, Math.floor(y / 3), 937) > 0.93 ? 1 : 0;

      const t = rings * 0.62 + streak * 0.24 + fine * 0.14;
      let r, g, b;
      if (t < 0.5) {
        const k = t * 2;
        r = dark[0] + (base[0] - dark[0]) * k;
        g = dark[1] + (base[1] - dark[1]) * k;
        b = dark[2] + (base[2] - dark[2]) * k;
      } else {
        const k = (t - 0.5) * 2;
        r = base[0] + (light[0] - base[0]) * k;
        g = base[1] + (light[1] - base[1]) * k;
        b = base[2] + (light[2] - base[2]) * k;
      }
      if (pore) {
        r -= 16;
        g -= 14;
        b -= 10;
      }

      colImg.data[idx] = Math.min(255, Math.max(0, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colImg.data[idx + 3] = 255;

      const bv = 128 + (t - 0.5) * 58 - pore * 32;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bv));
      bmpImg.data[idx + 3] = 255;

      const rv = 94 + (1 - t) * 32 + pore * 24;
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(55, rv));
      rghImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);
  rghCtx.putImageData(rghImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [1.5, 2.5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [1.5, 2.5], srgb: false, maxAnisotropy: aniso }),
    roughnessMap: finalizeTex(rghC, { repeat: [1.5, 2.5], srgb: false, maxAnisotropy: aniso }),
  };
}

/**
 * Crisp photographic-style alpine mountain range panorama with snow-capped peaks,
 * layered ridges, atmospheric haze, blue sky with soft clouds, and the official
 * SELISE logo composited cleanly in the top-right corner.
 */
export function createAbstractWallArtTexture(aniso = 8, onUpdate = null) {
  // Exact 2.156 aspect ratio matching artW = 5.35, artH = 2.48 so the poster & logo never stretch
  const w = 2048;
  const h = 950;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rng = mulberry32(48271);

  // 1. Crisp alpine blue sky with soft luminous horizon haze
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  skyGrad.addColorStop(0.0, '#4d86c2');
  skyGrad.addColorStop(0.28, '#78add9');
  skyGrad.addColorStop(0.58, '#b2d2ea');
  skyGrad.addColorStop(0.84, '#dceaf5');
  skyGrad.addColorStop(1.0, '#eef5fa');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit sky brightness in the upper-right so the brand-blue SELISE logo reads crisply
  const logoSkyGlow = ctx.createRadialGradient(w * 0.88, h * 0.14, 24, w * 0.88, h * 0.14, w * 0.28);
  logoSkyGlow.addColorStop(0.0, 'rgba(244, 249, 253, 0.82)');
  logoSkyGlow.addColorStop(0.55, 'rgba(226, 239, 250, 0.42)');
  logoSkyGlow.addColorStop(1.0, 'rgba(210, 230, 246, 0.0)');
  ctx.fillStyle = logoSkyGlow;
  ctx.fillRect(0, 0, w, h * 0.55);

  // 2. Soft sunlit alpine clouds (high wispy cirrus + layered cumulus puffs)
  const drawCloudBank = (cx, cy, rx, ry, puffCount, alpha) => {
    for (let i = 0; i < puffCount; i++) {
      const t = i / Math.max(1, puffCount - 1) - 0.5;
      const px = cx + t * rx * 1.65 + (rng() - 0.5) * rx * 0.35;
      const py = cy + Math.abs(t) * ry * 0.38 + (rng() - 0.5) * ry * 0.35;
      const pr = ry * (0.55 + (1 - Math.abs(t) * 1.1) * 0.65) * (0.8 + rng() * 0.4);
      // Soft cool underside
      const underG = ctx.createRadialGradient(px, py + pr * 0.22, pr * 0.1, px, py + pr * 0.22, pr * 1.15);
      underG.addColorStop(0, `rgba(182, 204, 224, ${(alpha * 0.52).toFixed(3)})`);
      underG.addColorStop(1, 'rgba(182, 204, 224, 0)');
      ctx.fillStyle = underG;
      ctx.beginPath();
      ctx.ellipse(px, py + pr * 0.22, pr * 1.55, pr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      // Bright sunlit top
      const topG = ctx.createRadialGradient(px - pr * 0.18, py - pr * 0.18, pr * 0.08, px, py, pr);
      topG.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      topG.addColorStop(0.55, `rgba(246, 250, 254, ${(alpha * 0.65).toFixed(3)})`);
      topG.addColorStop(1, 'rgba(240, 247, 252, 0)');
      ctx.fillStyle = topG;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.45, pr * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawCloudBank(w * 0.16, h * 0.17, 220, 44, 11, 0.56);
  drawCloudBank(w * 0.42, h * 0.12, 260, 40, 12, 0.48);
  drawCloudBank(w * 0.63, h * 0.21, 210, 36, 10, 0.52);
  drawCloudBank(w * 0.85, h * 0.24, 190, 30, 8, 0.40);

  // Subtle high wispy cirrus streaks
  for (let i = 0; i < 14; i++) {
    const x0 = rng() * w * 0.82;
    const y0 = 35 + rng() * (h * 0.24);
    const len = 180 + rng() * 340;
    const g = ctx.createLinearGradient(x0, y0, x0 + len, y0 - 12);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 4 + rng() * 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + len * 0.5, y0 - 16 + rng() * 12, x0 + len, y0 - 6);
    ctx.stroke();
  }

  // Helper: ridged alpine noise profile
  const ridgeNoise1D = (u, seed) => {
    let val = 0;
    let amp = 0.55;
    let freq = 7;
    for (let o = 0; o < 5; o++) {
      const n = valueNoise2D(u * freq, 0.37, freq * 2, 4, seed + o * 131);
      const ridged = 1 - Math.abs(n * 2 - 1);
      val += ridged * ridged * amp;
      amp *= 0.52;
      freq *= 2.05;
    }
    return val;
  };

  // Helper: renders a faceted snow-capped alpine mountain range with sunlit left slopes & shadowed right rock faces
  const drawAlpineRange = ({
    peaks,
    baseY,
    noiseAmp,
    seed,
    rockShadowTop,
    rockShadowBot,
    sunSnowTop,
    sunSnowBot,
    shadowSnowCol,
    snowLineRatio,
    hazeColor,
    hazeAlpha,
  }) => {
    const step = 4;
    const pts = [];
    for (let x = 0; x <= w; x += step) {
      const u = x / w;
      let peakLift = 0;
      for (const p of peaks) {
        const dx = (u - p.x) / p.w;
        const dist = Math.abs(dx);
        if (dist < 1.35) {
          // Sharp pyramidal alpine peak with natural concave lower slopes
          const falloff = Math.max(0, 1 - dist / 1.35);
          const shaped = Math.pow(falloff, p.sharp || 1.45);
          peakLift = Math.max(peakLift, shaped * p.h);
        }
      }
      const crag = (ridgeNoise1D(u, seed) - 0.45) * noiseAmp * (0.35 + peakLift / 380);
      const y = baseY - peakLift - crag;
      pts.push({ x, y });
    }

    // 1) Base shadowed rock/glacier silhouette
    const rockGrad = ctx.createLinearGradient(0, baseY - 400, 0, baseY + 140);
    rockGrad.addColorStop(0, rockShadowTop);
    rockGrad.addColorStop(1, rockShadowBot);
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Clip to mountain silhouette for crisp sunlit facets, snowfields & rock striations
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();

    // 2) Sunlit left-facing snow & alpine rock facets for each peak
    for (let pi = 0; pi < peaks.length; pi++) {
      const p = peaks[pi];
      const px = p.x * w;
      const py = baseY - p.h;
      const halfW = p.w * w;

      // Primary sunlit left slope polygon (sun from upper-left)
      const sunGrad = ctx.createLinearGradient(px - halfW * 0.7, py, px + halfW * 0.25, py + p.h * 1.05);
      sunGrad.addColorStop(0.0, sunSnowTop);
      sunGrad.addColorStop(snowLineRatio, sunSnowBot);
      sunGrad.addColorStop(Math.min(1, snowLineRatio + 0.22), 'rgba(130, 158, 184, 0.25)');
      sunGrad.addColorStop(1.0, 'rgba(92, 118, 146, 0.0)');
      ctx.fillStyle = sunGrad;

      ctx.beginPath();
      ctx.moveTo(px, py - 18);
      // Center arête ridge descending slightly right-of-center with natural crags
      const ridgeSteps = 10;
      for (let s = 1; s <= ridgeSteps; s++) {
        const f = s / ridgeSteps;
        const rx = px + f * halfW * (0.14 + (hash2(pi, s, seed) - 0.45) * 0.14);
        const ry = py + f * p.h * 1.15;
        ctx.lineTo(rx, ry);
      }
      ctx.lineTo(px - halfW * 1.18, baseY + 80);
      ctx.lineTo(px - halfW * 0.65, py + p.h * 0.35);
      ctx.closePath();
      ctx.fill();

      // Secondary cool snow-dusted apron on the shadowed right face (glacier snowfields & couloirs)
      const shSnowGrad = ctx.createLinearGradient(px, py, px + halfW * 0.85, py + p.h * 0.85);
      shSnowGrad.addColorStop(0.0, shadowSnowCol);
      shSnowGrad.addColorStop(0.55, 'rgba(168, 194, 218, 0.34)');
      shSnowGrad.addColorStop(1.0, 'rgba(120, 148, 176, 0.0)');
      ctx.fillStyle = shSnowGrad;
      ctx.beginPath();
      ctx.moveTo(px + 2, py - 8);
      ctx.lineTo(px + halfW * 0.58, py + p.h * 0.52);
      ctx.lineTo(px + halfW * 0.22, py + p.h * 0.68);
      ctx.lineTo(px + halfW * 0.08, py + p.h * 0.36);
      ctx.closePath();
      ctx.fill();

      // Crisp dark rock crag ribs & snow couloir streaks down the mountain face
      for (let k = 0; k < 7; k++) {
        const side = k % 2 === 0 ? -1 : 1;
        const startF = 0.08 + hash2(pi * 13 + k, 1, seed) * 0.42;
        const sx = px + side * startF * halfW * 0.45;
        const sy = py + startF * p.h * 0.62;
        const ex = sx + side * (halfW * (0.14 + hash2(pi * 13 + k, 2, seed) * 0.22));
        const ey = sy + p.h * (0.28 + hash2(pi * 13 + k, 3, seed) * 0.34);
        ctx.strokeStyle = side < 0 ? 'rgba(72, 95, 120, 0.26)' : 'rgba(225, 238, 248, 0.28)';
        ctx.lineWidth = 2.5 + hash2(pi * 13 + k, 4, seed) * 5.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo((sx + ex) * 0.5 + (side * 8), (sy + ey) * 0.5);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
    }

    // 3) Crisp snow-ridge rim highlight along the sunlit ascending crest
    ctx.strokeStyle = 'rgba(252, 254, 255, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].y < pts[i - 1].y) {
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y + 1);
        ctx.lineTo(pts[i].x, pts[i].y + 1);
      }
    }
    ctx.stroke();

    // 4) Atmospheric valley haze rising from the base of this range
    const hazeGrad = ctx.createLinearGradient(0, baseY - 120, 0, baseY + 120);
    hazeGrad.addColorStop(0.0, `rgba(${hazeColor}, 0.0)`);
    hazeGrad.addColorStop(0.55, `rgba(${hazeColor}, ${hazeAlpha})`);
    hazeGrad.addColorStop(1.0, `rgba(${hazeColor}, ${Math.min(0.85, hazeAlpha * 1.45)})`);
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, baseY - 130, w, h - (baseY - 130));

    ctx.restore();
  };

  // Layer 1: Distant high alpine snow massif (left-to-center majestic peaks, lower on far right for logo sky)
  drawAlpineRange({
    peaks: [
      { x: 0.06, w: 0.13, h: 250, sharp: 1.45 },
      { x: 0.19, w: 0.15, h: 355, sharp: 1.55 },
      { x: 0.34, w: 0.14, h: 325, sharp: 1.48 },
      { x: 0.49, w: 0.17, h: 395, sharp: 1.60 },
      { x: 0.64, w: 0.14, h: 315, sharp: 1.52 },
      { x: 0.77, w: 0.13, h: 235, sharp: 1.42 },
      { x: 0.91, w: 0.14, h: 175, sharp: 1.35 },
    ],
    baseY: h * 0.62,
    noiseAmp: 36,
    seed: 9101,
    rockShadowTop: '#6b88aa',
    rockShadowBot: '#a5bed6',
    sunSnowTop: '#fcfdff',
    sunSnowBot: '#e5eff8',
    shadowSnowCol: 'rgba(218, 232, 244, 0.72)',
    snowLineRatio: 0.68,
    hazeColor: '220, 234, 246',
    hazeAlpha: 0.52,
  });

  // Layer 2: Mid-far dramatic alpine granite & snow range
  drawAlpineRange({
    peaks: [
      { x: 0.02, w: 0.14, h: 265, sharp: 1.40 },
      { x: 0.14, w: 0.14, h: 285, sharp: 1.52 },
      { x: 0.28, w: 0.15, h: 345, sharp: 1.62 },
      { x: 0.43, w: 0.13, h: 255, sharp: 1.44 },
      { x: 0.57, w: 0.16, h: 335, sharp: 1.56 },
      { x: 0.72, w: 0.15, h: 275, sharp: 1.48 },
      { x: 0.87, w: 0.14, h: 215, sharp: 1.38 },
      { x: 0.98, w: 0.12, h: 195, sharp: 1.35 },
    ],
    baseY: h * 0.75,
    noiseAmp: 44,
    seed: 9203,
    rockShadowTop: '#415a74',
    rockShadowBot: '#738da8',
    sunSnowTop: '#f9fbfe',
    sunSnowBot: '#d9e7f3',
    shadowSnowCol: 'rgba(196, 215, 233, 0.65)',
    snowLineRatio: 0.56,
    hazeColor: '204, 222, 238',
    hazeAlpha: 0.44,
  });

  // Layer 3: Midground dark alpine slate ridges with soft valley mist
  drawAlpineRange({
    peaks: [
      { x: 0.08, w: 0.18, h: 225, sharp: 1.28 },
      { x: 0.24, w: 0.16, h: 195, sharp: 1.32 },
      { x: 0.46, w: 0.20, h: 165, sharp: 1.22 },
      { x: 0.68, w: 0.19, h: 210, sharp: 1.30 },
      { x: 0.88, w: 0.20, h: 245, sharp: 1.26 },
    ],
    baseY: h * 0.89,
    noiseAmp: 34,
    seed: 9307,
    rockShadowTop: '#2c4254',
    rockShadowBot: '#466075',
    sunSnowTop: '#dfe9f2',
    sunSnowBot: '#89a3ba',
    shadowSnowCol: 'rgba(150, 174, 196, 0.35)',
    snowLineRatio: 0.32,
    hazeColor: '188, 210, 228',
    hazeAlpha: 0.34,
  });

  // Layer 4: Foreground dark alpine conifer slopes framing the misty valley
  const drawForestRidge = (baseY, leftLift, rightLift, colTop, colBot, seed) => {
    const fgGrad = ctx.createLinearGradient(0, baseY - Math.max(leftLift, rightLift), 0, h);
    fgGrad.addColorStop(0, colTop);
    fgGrad.addColorStop(1, colBot);
    ctx.fillStyle = fgGrad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) {
      const u = x / w;
      const bowl = Math.pow(Math.abs(u - 0.48) * 1.9, 1.45);
      const sideH = u < 0.48 ? leftLift : rightLift;
      const undul = (ridgeNoise1D(u, seed) - 0.45) * 26;
      const treeTip = (hash2(x, 3, seed) - 0.5) * 14;
      const y = baseY - bowl * sideH - undul + treeTip;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
  drawForestRidge(h * 0.93, 165, 185, '#253c42', '#17272c', 9411);
  drawForestRidge(h * 0.98, 115, 130, '#192c30', '#101d20', 9521);

  // Subtle fine gallery print grain
  for (let i = 0; i < 4200; i++) {
    const gx = hash2(i, 7, 707) * w;
    const gy = hash2(i, 8, 708) * h;
    ctx.fillStyle = hash2(i, 9, 709) > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(12,18,26,0.032)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;

  // 5. Composite the official SELISE brand-blue logo cleanly into the top-right corner
  const logoImg = new Image();
  logoImg.onload = () => {
    const logoW = Math.round(w * 0.138); // ~13.8% of poster width (within 12-15% spec)
    const aspect = logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth);
    const logoH = Math.round(logoW * aspect);
    const padX = Math.round(w * 0.032);
    const padY = Math.round(h * 0.052);
    const lx = w - padX - logoW;
    const ly = padY;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Very subtle soft sky-mist halo behind the logo so the blue mark pops cleanly on the sky
    const halo = ctx.createRadialGradient(
      lx + logoW * 0.5,
      ly + logoH * 0.5,
      logoH * 0.25,
      lx + logoW * 0.5,
      ly + logoH * 0.5,
      logoW * 0.72
    );
    halo.addColorStop(0.0, 'rgba(246, 251, 255, 0.52)');
    halo.addColorStop(0.65, 'rgba(240, 248, 254, 0.22)');
    halo.addColorStop(1.0, 'rgba(240, 248, 254, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lx - 48, ly - 32, logoW + 96, logoH + 64);

    ctx.drawImage(logoImg, lx, ly, logoW, logoH);
    ctx.restore();

    tex.needsUpdate = true;
    if (typeof onUpdate === 'function') onUpdate();
  };
  logoImg.src = 'assets/selise_logo_blue.png';

  return tex;
}

/**
 * Cool blue-grey 3rd-floor dusk sky, soft layered twilight clouds, distant skyline & horizon haze.
 * Horizon sits near the lower-middle of the canvas so from a 3rd-floor window the upper panes
 * show dusk sky and soft clouds while distant rooftops and city lights sit along the horizon.
 */
export function createDuskExteriorTexture(aniso = 8) {
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // 1. Cool blue-grey dusk sky gradient with subtle twilight horizon band
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0.0, '#23354c');
  sky.addColorStop(0.28, '#364d68');
  sky.addColorStop(0.54, '#526c88');
  sky.addColorStop(0.76, '#758ba3');
  sky.addColorStop(0.90, '#8d9ba9');
  sky.addColorStop(1.0, '#6c7c8d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle warm-cool twilight glow low on the horizon
  const horizGlow = ctx.createRadialGradient(w * 0.56, h * 0.64, 40, w * 0.56, h * 0.64, w * 0.48);
  horizGlow.addColorStop(0, 'rgba(182, 168, 162, 0.28)');
  horizGlow.addColorStop(0.45, 'rgba(138, 150, 168, 0.14)');
  horizGlow.addColorStop(1, 'rgba(70, 92, 118, 0)');
  ctx.fillStyle = horizGlow;
  ctx.fillRect(0, 0, w, h * 0.78);

  // 2. Soft layered dusk clouds across upper sky
  for (let i = 0; i < 65; i++) {
    const cx = hash2(i, 1, 911) * w;
    const cy = h * 0.08 + hash2(i, 2, 913) * h * 0.46;
    const rx = 90 + hash2(i, 3, 917) * 240;
    const ry = 14 + hash2(i, 4, 919) * 38;
    const alpha = 0.05 + hash2(i, 5, 923) * 0.11;
    const light = hash2(i, 6, 929) > 0.45;
    const grad = ctx.createRadialGradient(cx, cy - ry * 0.2, rx * 0.08, cx, cy, rx);
    if (light) {
      grad.addColorStop(0, `rgba(185, 198, 214, ${alpha})`);
      grad.addColorStop(0.6, `rgba(136, 156, 178, ${alpha * 0.55})`);
      grad.addColorStop(1, 'rgba(90, 112, 138, 0)');
    } else {
      grad.addColorStop(0, `rgba(54, 72, 95, ${alpha * 1.15})`);
      grad.addColorStop(0.6, `rgba(68, 88, 112, ${alpha * 0.5})`);
      grad.addColorStop(1, 'rgba(68, 88, 112, 0)');
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Lower haze/ground fade below horizon (distant urban valley)
  const lowerFade = ctx.createLinearGradient(0, h * 0.62, 0, h);
  lowerFade.addColorStop(0.0, 'rgba(92, 108, 126, 0.35)');
  lowerFade.addColorStop(0.35, '#3b4a5c');
  lowerFade.addColorStop(1.0, '#232e3b');
  ctx.fillStyle = lowerFade;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // 4. Far distant city skyline silhouette along the horizon (occasional taller blocks)
  const horizonY = h * 0.64;
  let bx = 0;
  let idx = 0;
  while (bx < w) {
    const bw = 24 + Math.floor(hash2(idx, 1, 941) * 56);
    const isTall = hash2(idx, 2, 947) > 0.80;
    const bh = isTall
      ? 72 + hash2(idx, 3, 953) * 105
      : 22 + hash2(idx, 3, 953) * 54;
    const shade = hash2(idx, 4, 967);
    const r = Math.round(52 + shade * 24);
    const g = Math.round(66 + shade * 26);
    const b = Math.round(84 + shade * 28);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(bx, horizonY - bh, bw - 2, bh + h * 0.36);

    // Occasional tiny distant lit windows on far towers
    const cols = Math.max(2, Math.floor((bw - 8) / 7));
    const rows = Math.max(2, Math.floor((bh - 10) / 9));
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const lit = hash2(idx * 31 + cx, ry * 17, 971);
        if (lit > 0.78) {
          const warm = lit > 0.88;
          ctx.fillStyle = warm
            ? `rgba(255, 220, 158, ${0.28 + (lit - 0.78) * 1.6})`
            : `rgba(204, 224, 245, ${0.20 + (lit - 0.78) * 1.2})`;
          ctx.fillRect(bx + 4 + cx * 7, horizonY - bh + 6 + ry * 9, 3.2, 4.2);
        }
      }
    }
    bx += bw + Math.floor(hash2(idx, 5, 977) * 8);
    idx++;
  }

  // 5. Soft atmospheric dusk haze band over the far skyline for distance depth
  const haze = ctx.createLinearGradient(0, horizonY - 120, 0, horizonY + 90);
  haze.addColorStop(0.0, 'rgba(118, 138, 160, 0)');
  haze.addColorStop(0.55, 'rgba(122, 140, 160, 0.34)');
  haze.addColorStop(1.0, 'rgba(66, 82, 102, 0.12)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 120, w, 210);

  // 6. Distant street / city light bokeh dots low below the horizon
  for (let i = 0; i < 85; i++) {
    const lx = hash2(i, 1, 983) * w;
    const ly = horizonY + 12 + hash2(i, 2, 991) * (h * 0.24);
    const rad = 1.8 + hash2(i, 3, 997) * 3.8;
    const warm = hash2(i, 4, 1009) > 0.22;
    const gLight = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad * 3.2);
    gLight.addColorStop(0, warm ? 'rgba(255, 214, 142, 0.78)' : 'rgba(206, 226, 250, 0.62)');
    gLight.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = gLight;
    ctx.beginPath();
    ctx.arc(lx, ly, rad * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dusk building facade texture with architectural window bays and scattered warm lit apartments/offices.
 */
export function createDuskBuildingFacadeTexture(seed = 1, aniso = 4) {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Muted dusk architectural masonry/plaster base
  const tone = hash2(seed, 1, 1013);
  const br = Math.round(52 + tone * 28);
  const bg = Math.round(62 + tone * 30);
  const bb = Math.round(74 + tone * 30);
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, w, h);

  // Horizontal floor slab bands
  const floors = 6;
  const cols = 6;
  const rowH = h / floors;
  const colW = w / cols;
  ctx.fillStyle = 'rgba(24, 32, 42, 0.35)';
  for (let f = 0; f < floors; f++) {
    ctx.fillRect(0, f * rowH, w, 4);
  }

  // Windows (mostly dark cool dusk reflections, some softly lit warm interior rooms)
  for (let f = 0; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      const wx = col * colW + 7;
      const wy = f * rowH + 9;
      const ww = colW - 14;
      const wh = rowH - 16;
      const rnd = hash2(seed * 23 + col, f * 19 + seed, 1021);
      if (rnd > 0.72) {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        if (rnd > 0.84) {
          g.addColorStop(0, '#ffe3b0');
          g.addColorStop(1, '#d6a468');
        } else {
          g.addColorStop(0, '#e8cfa4');
          g.addColorStop(1, '#a98a62');
        }
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = rnd > 0.35 ? '#263343' : '#1e2936';
      }
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = 'rgba(18, 24, 32, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean realistic laptop screen UI texture for the two open pink/rose-gold laptops.
 */
export function createLaptopScreenTexture(variant = 0) {
  const w = 512;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  if (variant === 0) {
    // Crisp light productivity dashboard / document view
    ctx.fillStyle = '#f4f6fa';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e4e8f0';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(16, 40, 120, 256);
    ctx.fillRect(150, 40, 346, 256);
    ctx.fillStyle = '#4c7be8';
    ctx.fillRect(166, 56, 130, 14);
    ctx.fillStyle = '#c8d1e0';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(166, 86 + i * 20, 210 + (i % 3) * 38, 9);
    }
    ctx.fillStyle = '#d4dae6';
    for (let i = 0; i < 7; i++) {
      ctx.fillRect(28, 56 + i * 26, 88, 10);
    }
  } else {
    // Warm editorial / slide presentation view
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#eef2f9');
    bg.addColorStop(1, '#dce5f4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#253047';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(28, 42, 456, 246);
    ctx.fillStyle = '#e58e73';
    ctx.fillRect(52, 68, 150, 16);
    ctx.fillStyle = '#3a4a68';
    ctx.fillRect(52, 96, 260, 10);
    ctx.fillStyle = '#9aa8be';
    ctx.fillRect(52, 118, 220, 8);
    // Mini bar chart graphic on right of slide
    const cols = ['#4b7bec', '#e58e73', '#45aaf2', '#a55eea'];
    cols.forEach((col, idx) => {
      ctx.fillStyle = col;
      const bh = 48 + idx * 24;
      ctx.fillRect(326 + idx * 32, 246 - bh, 22, bh);
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp architectural room-name plaque texture reading "MEETING ROOM"
 * for mounting beside the front-wall entrance glass door.
 */
export function createRoomSignTexture(aniso = 8) {
  const w = 1024;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Subtle matte charcoal anodized aluminum background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#232830');
  bg.addColorStop(0.5, '#1d2229');
  bg.addColorStop(1, '#181c22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed-metal sheen lines
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 1;
  for (let y = 4; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Subtle inner satin hairline frame
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Crisp brand-blue architectural accent bar on the left
  ctx.fillStyle = '#1b9bd7';
  ctx.fillRect(46, 74, 14, h - 148);

  // High-contrast sans-serif "MEETING ROOM" lettering with refined tracking
  ctx.fillStyle = '#f4f6f9';
  ctx.font = '600 84px "Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const label = 'MEETING ROOM';
  const letterSpacing = 7;
  let totalW = 0;
  for (let i = 0; i < label.length; i++) {
    totalW += ctx.measureText(label[i]).width + (i < label.length - 1 ? letterSpacing : 0);
  }
  const availLeft = 88;
  const availRight = w - 48;
  let curX = availLeft + Math.max(0, (availRight - availLeft - totalW) / 2);
  const midY = h / 2 + 3;

  for (let i = 0; i < label.length; i++) {
    const ch = label[i];
    ctx.fillText(ch, curX, midY);
    curX += ctx.measureText(ch).width + letterSpacing;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}
