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

      // Exact slate-navy from reference photo (#32374d)
      colImg.data[idx] = Math.min(255, Math.max(0, 49 + delta * 0.9));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, 54 + delta * 0.95));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, 77 + delta * 1.1));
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

      // Fair warm peach-beige skin matching the attached portrait (~#d6b29f)
      const r = 214 + (blotch - 0.5) * 12 + (warmVar - 0.5) * 7 + (pore - 0.5) * 3.5;
      const g = 178 + (blotch - 0.5) * 10 + (warmVar - 0.5) * 5 + (pore - 0.5) * 3;
      const b = 160 + (blotch - 0.5) * 9 + (warmVar - 0.5) * 4 + (pore - 0.5) * 2.5;

      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, Math.max(0, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      colImg.data[idx + 3] = 255;

      // Subtle dermal micro-pores & fine skin grain
      const bVal = 128 + (pore - 0.5) * 42 + (warmVar - 0.5) * 22;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;

      // Natural skin roughness (0.48 - 0.60)
      const rVal = 136 + (blotch - 0.5) * 24 + (pore - 0.5) * 12;
      rghImg.data[idx] = rghImg.data[idx + 1] = rghImg.data[idx + 2] = Math.min(255, Math.max(96, rVal));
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
      // Fine directional hair strands with gentle natural clumping
      const strand = fbmTileable(u, v * 0.22, 48, 3, 1721);
      const fineStrand = fbmTileable(u, v * 0.12, 96, 2, 1747);
      const clump = fbmTileable(u, v * 0.45, 10, 3, 1723);
      const fine = hash2(x, y, 1733);

      // Rich dark chestnut-brown matching portrait (#2c1e15 to #4e3829)
      const t = strand * 0.55 + fineStrand * 0.25 + clump * 0.2;
      const r = 34 + t * 44 + (fine - 0.5) * 6;
      const g = 24 + t * 31 + (fine - 0.5) * 4;
      const b = 18 + t * 22 + (fine - 0.5) * 3;
      const idx = (y * size + x) * 4;
      colImg.data[idx] = Math.min(255, Math.max(12, r));
      colImg.data[idx + 1] = Math.min(255, Math.max(9, g));
      colImg.data[idx + 2] = Math.min(255, Math.max(7, b));
      colImg.data[idx + 3] = 255;

      const bVal = 36 + strand * 145 + fineStrand * 45 + (clump - 0.5) * 35;
      bmpImg.data[idx] = bmpImg.data[idx + 1] = bmpImg.data[idx + 2] = Math.min(255, Math.max(0, bVal));
      bmpImg.data[idx + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  bmpCtx.putImageData(bmpImg, 0, 0);

  return {
    map: finalizeTex(colC, { repeat: [3.5, 3.5], srgb: true, maxAnisotropy: aniso }),
    bumpMap: finalizeTex(bmpC, { repeat: [3.5, 3.5], srgb: false, maxAnisotropy: aniso }),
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

  // 1. ELIMINATE THE PALE HAIRLINE BAND & PAINT NATURAL SWEPT DARK-BROWN HAIRLINE
  // On head-color.jpg, the forehead photo ends around y=0.20*S and the flat pale strip sits at y=0.14..0.21*S.
  // First softly warm-blend the upper forehead skin so there is no flat pale step.
  const fhGrad = ctx.createLinearGradient(0, 0.13 * S, 0, 0.25 * S);
  fhGrad.addColorStop(0.0, 'rgba(46, 33, 24, 0.96)');
  fhGrad.addColorStop(0.32, 'rgba(62, 45, 34, 0.72)');
  fhGrad.addColorStop(0.58, 'rgba(196, 158, 138, 0.42)');
  fhGrad.addColorStop(1.0, 'rgba(218, 182, 162, 0.0)');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0.28 * S, 0.12 * S);
  ctx.lineTo(0.72 * S, 0.12 * S);
  ctx.lineTo(0.72 * S, 0.26 * S);
  ctx.lineTo(0.28 * S, 0.26 * S);
  ctx.closePath();
  ctx.fillStyle = fhGrad;
  ctx.fill();
  ctx.restore();

  // Paint organic side-parted hairline hair strands sweeping slightly down toward right temple (matching portrait)
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const t = rng();
    const x = (0.295 + t * 0.41) * S;
    // Slight natural side-part dip: higher on viewer-left (t~0.28), sweeping slightly lower toward viewer-right
    const arch = Math.sin(t * Math.PI) * 0.018 * S;
    const partSweep = (t - 0.25) * 0.022 * S;
    const yTop = 0.125 * S;
    const yBot = 0.188 * S + partSweep - arch * 0.35 + (rng() - 0.5) * 0.022 * S;
    const alpha = 0.35 + rng() * 0.55;
    const shade = Math.floor(rng() * 24);
    ctx.strokeStyle = `rgba(${38 + shade}, ${27 + Math.floor(shade * 0.75)}, ${20 + Math.floor(shade * 0.55)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.4 + rng() * 2.4;
    ctx.beginPath();
    ctx.moveTo(x - (rng() - 0.3) * 8, yTop);
    ctx.quadraticCurveTo(x + 8, (yTop + yBot) * 0.5, x + 12 + (rng() - 0.5) * 6, yBot);
    ctx.stroke();

    bCtx.strokeStyle = `rgba(195,195,195,${(alpha * 0.55).toFixed(2)})`;
    bCtx.lineWidth = 1.8;
    bCtx.beginPath();
    bCtx.moveTo(x, yTop);
    bCtx.lineTo(x + 10, yBot);
    bCtx.stroke();
  }
  ctx.restore();

  // 2. NATURAL TEMPLES & TAPERED SIDEBURNS CONNECTING HAIR TO JAW BEARD
  for (const side of [-1, 1]) {
    const cx = (0.5 + side * 0.205) * S;
    // Soft shaded temple-to-sideburn base
    const sbGrad = ctx.createRadialGradient(cx, 0.34 * S, 8, cx, 0.35 * S, 0.075 * S);
    sbGrad.addColorStop(0, 'rgba(46, 34, 26, 0.78)');
    sbGrad.addColorStop(0.55, 'rgba(58, 44, 34, 0.42)');
    sbGrad.addColorStop(1, 'rgba(58, 44, 34, 0)');
    ctx.fillStyle = sbGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 0.35 * S, 0.042 * S, 0.115 * S, side * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Fine directional sideburn hairs tapering down into the jaw beard
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const fy = rng();
      const px = cx + (rng() - 0.5) * 0.048 * S - side * fy * 0.014 * S;
      const py = (0.235 + fy * 0.215) * S;
      const len = (5 + rng() * 9) * (1 - fy * 0.25);
      const shade = Math.floor(rng() * 28);
      ctx.strokeStyle = `rgba(${34 + shade}, ${25 + Math.floor(shade * 0.8)}, ${19 + Math.floor(shade * 0.65)}, ${(0.35 + rng() * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.1 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - side * 2.5, py + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. SHORT, DARK, FULL BEARD ALONG JAW, CHIN & MATCHING MOUSTACHE (PORTRAIT-ACCURATE)
  // Softly darken beard base zone first so skin doesn't look pale/thin through the beard
  ctx.save();
  // Jawline & chin horseshoe undercoat
  const jawPath = new Path2D();
  jawPath.moveTo(0.315 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.335 * S, 0.495 * S, 0.425 * S, 0.562 * S);
  jawPath.quadraticCurveTo(0.500 * S, 0.592 * S, 0.575 * S, 0.562 * S);
  jawPath.quadraticCurveTo(0.665 * S, 0.495 * S, 0.685 * S, 0.375 * S);
  jawPath.quadraticCurveTo(0.640 * S, 0.435 * S, 0.585 * S, 0.478 * S);
  jawPath.quadraticCurveTo(0.545 * S, 0.495 * S, 0.500 * S, 0.495 * S);
  jawPath.quadraticCurveTo(0.455 * S, 0.495 * S, 0.415 * S, 0.478 * S);
  jawPath.quadraticCurveTo(0.360 * S, 0.435 * S, 0.315 * S, 0.375 * S);
  jawPath.closePath();

  ctx.filter = 'blur(10px)';
  ctx.fillStyle = 'rgba(42, 31, 24, 0.58)';
  ctx.fill(jawPath);
  ctx.filter = 'none';

  // Thousands of crisp short dark beard hairs following natural facial hair growth direction
  ctx.lineCap = 'round';
  for (let i = 0; i < 3600; i++) {
    // Sample across beard envelope (jaw cheeks + chin + soul patch)
    const angle = (rng() - 0.5) * Math.PI * 1.12; // -0.56pi (left jaw) to +0.56pi (right jaw)
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const radial = 0.72 + rng() * 0.32;
    const x = (0.50 + sinA * 0.178 * radial) * S;
    const y = (0.418 + cosA * 0.148 * radial) * S;

    // Exclude the mouth interior oval (lips stay clean!)
    const dxMouth = (x - 0.50 * S) / (0.068 * S);
    const dyMouth = (y - 0.464 * S) / (0.025 * S);
    if (dxMouth * dxMouth + dyMouth * dyMouth < 1.0) continue;

    // Keep cheek top line softly feathered
    const cheekFade = Math.min(1, Math.max(0, (y / S - 0.365) / 0.065));
    const lowerFade = Math.min(1, Math.max(0, (0.585 - y / S) / 0.045));
    const density = cheekFade * lowerFade;
    if (rng() > density) continue;

    const shade = Math.floor(rng() * 34);
    const alpha = (0.32 + rng() * 0.52) * density;
    ctx.strokeStyle = `rgba(${28 + shade}, ${21 + Math.floor(shade * 0.78)}, ${16 + Math.floor(shade * 0.62)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 0.9 + rng() * 1.35;
    const len = 3.2 + rng() * 5.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sinA * 1.6 + (rng() - 0.5) * 1.6, y + len);
    ctx.stroke();

    // Matching stubble bump & matte roughness
    bCtx.fillStyle = `rgba(215,215,215,${(alpha * 0.45).toFixed(2)})`;
    bCtx.fillRect(x, y, 2, 3);
    rCtx.fillStyle = `rgba(218,218,218,${(alpha * 0.4).toFixed(2)})`;
    rCtx.fillRect(x, y, 3, 4);
  }

  // Matching short dark moustache above upper lip & corners connecting to beard
  for (let i = 0; i < 650; i++) {
    const t = (rng() - 0.5) * 2; // -1..1
    const mx = (0.50 + t * 0.088) * S;
    const archY = 0.436 + Math.abs(t) * 0.017 + (rng() - 0.5) * 0.018;
    const my = archY * S;
    const shade = Math.floor(rng() * 28);
    const alpha = 0.42 + rng() * 0.45;
    ctx.strokeStyle = `rgba(${26 + shade}, ${19 + Math.floor(shade * 0.8)}, ${15 + Math.floor(shade * 0.65)}, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.0 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + t * 3.5, my + 4.2 + rng() * 3.0);
    ctx.stroke();
  }
  ctx.restore();

  // 4. CLEAN UP LIP OUTLINE RING & SOFTEN EYE CUTOUT EDGES
  // Soft warm natural lip tone over the bright cutout ring around the mouth
  const lipGrad = ctx.createRadialGradient(0.50 * S, 0.465 * S, 6, 0.50 * S, 0.465 * S, 0.058 * S);
  lipGrad.addColorStop(0, 'rgba(182, 118, 108, 0.52)');
  lipGrad.addColorStop(0.65, 'rgba(168, 108, 98, 0.34)');
  lipGrad.addColorStop(1, 'rgba(168, 108, 98, 0)');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.ellipse(0.50 * S, 0.465 * S, 0.062 * S, 0.021 * S, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle lip-line crease for natural mouth definition
  ctx.strokeStyle = 'rgba(105, 58, 52, 0.45)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0.448 * S, 0.464 * S);
  ctx.quadraticCurveTo(0.50 * S, 0.471 * S, 0.552 * S, 0.464 * S);
  ctx.stroke();

  // Soft dark lash-line shadow around both eye openings to eliminate the bright beige outline ring
  for (const ex of [0.428, 0.571]) {
    ctx.strokeStyle = 'rgba(54, 36, 28, 0.55)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(ex * S, 0.295 * S, 0.032 * S, 0.010 * S, 0, 0, Math.PI * 2);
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

  // Warm natural sclera
  const scleraGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.55);
  scleraGrad.addColorStop(0, '#ded6cc');
  scleraGrad.addColorStop(0.65, '#cbbeb1');
  scleraGrad.addColorStop(1, '#a79587');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle upper eyelid ambient shadow
  const lidShadow = ctx.createLinearGradient(0, 0, 0, h * 0.35);
  lidShadow.addColorStop(0, 'rgba(60,38,28,0.42)');
  lidShadow.addColorStop(1, 'rgba(60,38,28,0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, w, h * 0.35);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = 104;
  const ry = 114;

  // Dark limbal ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);

  const irisGrad = ctx.createRadialGradient(0, 0, 26, 0, 0, rx);
  irisGrad.addColorStop(0, '#140c07');
  irisGrad.addColorStop(0.42, '#3d2111');
  irisGrad.addColorStop(0.76, '#5a321a');
  irisGrad.addColorStop(0.92, '#2d170b');
  irisGrad.addColorStop(1, '#190d07');
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial iris fibers
  const rng = mulberry32(404);
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const inner = 34 + rng() * 14;
    const outer = rx * (0.72 + rng() * 0.22);
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(128,76,40,0.34)' : 'rgba(22,10,5,0.42)';
    ctx.lineWidth = 1.2 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }

  // Deep black pupil
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#090707';
  ctx.fill();

  // Crisp soft room-light catchlight
  ctx.beginPath();
  ctx.ellipse(-20, -24, 13, 10, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,240,0.88)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(16, 18, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,248,236,0.35)';
  ctx.fill();

  ctx.restore();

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
