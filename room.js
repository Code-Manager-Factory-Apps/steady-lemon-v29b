import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createPlasterMaps,
  createMeetingFloorTileMaps,
  createCeilingTileMaps,
  createWoodMaps,
  createAbstractWallArtTexture,
  createDuskExteriorTexture,
  createLinearAOTexture,
} from './textures.js';

export const ROOM_DIMS = { w: 7.4, d: 6.8, h: 2.95 };

/**
 * Builds a square white louvered ceiling AC vent cassette embedded in the suspended grid.
 */
function buildCeilingACVent() {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeae7e0, roughness: 0.42, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x242629, roughness: 0.78, metalness: 0.12 });

  const outer = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.022, 0.58), whiteMat);
  g.add(outer);

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.46), darkMat);
  cavity.position.y = -0.002;
  g.add(cavity);

  // Concentric stepped louver frames
  for (const s of [0.44, 0.34, 0.24]) {
    const barThick = 0.018;
    const h = 0.016;
    const frameParts = [
      [0, -0.012, -s / 2, s, h, barThick],
      [0, -0.012, s / 2, s, h, barThick],
      [-s / 2, -0.012, 0, barThick, h, s],
      [s / 2, -0.012, 0, barThick, h, s],
    ];
    for (const [x, y, z, w, hh, d] of frameParts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), whiteMat);
      m.position.set(x, y, z);
      g.add(m);
    }
  }
  const centerCap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.14), whiteMat);
  centerCap.position.y = -0.012;
  g.add(centerCap);
  return g;
}

/**
 * Builds a glass cylinder pendant lamp hanging on a black cord over the long meeting table.
 */
function buildPendantLamp(cordLength, glowMat, metalMat) {
  const g = new THREE.Group();

  // Ceiling canopy
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.028, 20), metalMat);
  canopy.position.y = -0.014;
  g.add(canopy);

  // Suspension cord
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, cordLength, 10), metalMat);
  cord.position.y = -cordLength / 2;
  g.add(cord);

  const fixtureY = -cordLength;

  // Black upper metal collar & cap
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.065, 22), metalMat);
  topCap.position.y = fixtureY - 0.032;
  g.add(topCap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.006, 10, 24), metalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = fixtureY - 0.072;
  g.add(ring);

  // Inner frosted glowing cylinder
  const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.24, 22), glowMat);
  innerCore.position.y = fixtureY - 0.185;
  g.add(innerCore);

  // Outer clear/smoked glass cylinder
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.12,
    metalness: 0.02,
    transparent: true,
    opacity: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
  });
  const glassShade = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.27, 24, 1, true), glassMat);
  glassShade.position.y = fixtureY - 0.19;
  g.add(glassShade);

  return g;
}

/**
 * Builds a wall-mounted white split AC unit above the left glass door.
 */
function buildSplitACUnit() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xefede6, roughness: 0.34, metalness: 0.06 });
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.72 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0x8e9299, roughness: 0.3, metalness: 0.5 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.33, 0.25, 4, 0.035), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Subtle horizontal intake seam
  const seam = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.008, 0.008), ventMat);
  seam.position.set(0, 0.02, 0.124);
  g.add(seam);

  // Lower air outlet slot + louver blade
  const slot = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.045, 0.03), ventMat);
  slot.position.set(0, -0.105, 0.115);
  g.add(slot);

  const louver = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.012, 0.036), bodyMat);
  louver.position.set(0, -0.118, 0.126);
  louver.rotation.x = 0.38;
  g.add(louver);

  // Small center brand emblem
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.016, 0.006), badgeMat);
  badge.position.set(0, 0.055, 0.125);
  g.add(badge);

  return g;
}

/**
 * Builds a small 3D dusk-lit tree/shrub cluster for the outdoor terrace outside the windows.
 */
function buildOutdoorTree(x, z, scale = 1.0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.09 * scale, 1.3 * scale, 8), trunkMat);
  trunk.position.y = 0.65 * scale;
  g.add(trunk);

  const leafColors = [0x244235, 0x2f5440, 0x1e382e, 0x395f48];
  const clusters = [
    [0, 1.55, 0, 0.62],
    [-0.38, 1.32, 0.18, 0.46],
    [0.42, 1.38, -0.15, 0.48],
    [0.12, 1.92, 0.1, 0.44],
    [-0.22, 1.78, -0.22, 0.42],
  ];
  clusters.forEach(([cx, cy, cz, r], i) => {
    const mat = new THREE.MeshStandardMaterial({ color: leafColors[i % leafColors.length], roughness: 0.85 });
    const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), mat);
    blob.position.set(cx * scale, cy * scale, cz * scale);
    g.add(blob);
  });
  return g;
}

export function buildRoom(scene, maxAnisotropy = 8) {
  const { w, d, h } = ROOM_DIMS;
  const hw = w / 2;
  const hd = d / 2;

  const roomGroup = new THREE.Group();
  roomGroup.name = 'meetingRoomShell';
  scene.add(roomGroup);

  const plasterMaps = createPlasterMaps(maxAnisotropy);
  const floorMaps = createMeetingFloorTileMaps(maxAnisotropy);
  const ceilingMaps = createCeilingTileMaps(maxAnisotropy);
  const walnutMaps = createWoodMaps('door', maxAnisotropy);
  const artTex = createAbstractWallArtTexture(maxAnisotropy);
  const duskTex = createDuskExteriorTexture(maxAnisotropy);
  const aoTex = createLinearAOTexture(0.24);

  // --- Materials ---
  const leftWallMat = new THREE.MeshStandardMaterial({
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.0025,
    color: 0xa4a6aa,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const lightWallMat = new THREE.MeshStandardMaterial({
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.0025,
    color: 0xd8d7d3,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const charcoalWallMat = new THREE.MeshStandardMaterial({
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.003,
    color: 0x2c3037,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.FrontSide,
  });

  const floorMat = new THREE.MeshPhysicalMaterial({
    map: floorMaps.map,
    bumpMap: floorMaps.bumpMap,
    bumpScale: 0.0025,
    roughnessMap: floorMaps.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    reflectivity: 0.85,
    envMapIntensity: 1.12,
  });

  const blackMetalMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.36,
    metalness: 0.55,
  });

  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0xcfcac0,
    roughness: 0.45,
    metalness: 0.04,
  });

  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutMaps.map,
    bumpMap: walnutMaps.bumpMap,
    bumpScale: 0.004,
    roughness: 0.52,
    metalness: 0.04,
  });

  // --- 1. Glossy Cream/Beige Tiled Floor ---
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Subtle wall-floor contact AO strips
  const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false });
  const aoConfigs = [
    [0, 0.002, -hd + 0.14, w, 0.28, -Math.PI / 2, 0],
    [-hw + 0.14, 0.002, 0, d, 0.28, -Math.PI / 2, Math.PI / 2],
    [hw - 0.14, 0.002, 0, d, 0.28, -Math.PI / 2, -Math.PI / 2],
  ];
  for (const [x, y, z, pw, pd, rx, rz] of aoConfigs) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), aoMat);
    strip.position.set(x, y, z);
    strip.rotation.x = rx;
    strip.rotation.z = rz;
    roomGroup.add(strip);
  }

  // --- 2. Left Wall (Grey Wall + Glass Door with White Blind + Split AC + Wood Accent Strip) ---
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(d, h), leftWallMat);
  leftWall.position.set(-hw, h / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  // Left skirting baseboard
  const leftSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, d), skirtMat);
  leftSkirt.position.set(-hw + 0.012, 0.055, 0);
  leftSkirt.receiveShadow = true;
  roomGroup.add(leftSkirt);

  // Vertical warm-wood architectural accent strip near back-left corner
  const woodAccent = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.28), walnutMat);
  woodAccent.position.set(-hw + 0.028, h / 2, -hd + 0.34);
  woodAccent.castShadow = true;
  woodAccent.receiveShadow = true;
  roomGroup.add(woodAccent);

  // Dark-framed glass door/partition with cream/white lowered blind on near-left wall
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-hw + 0.025, 0, 1.98);
  roomGroup.add(doorGroup);

  const doorW = 1.48;
  const doorH = 2.38;
  const frameT = 0.075;

  // Outer black aluminum frame
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, frameT, doorW), blackMetalMat);
  topFrame.position.set(0, doorH - frameT / 2, 0);
  doorGroup.add(topFrame);

  for (const side of [-1, 1]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH, frameT), blackMetalMat);
    stile.position.set(0, doorH / 2, side * (doorW / 2 - frameT / 2));
    doorGroup.add(stile);
  }

  // Dark glazed sidelights visible around the white blind
  const darkGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2028,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.9,
  });
  const glassBack = new THREE.Mesh(new THREE.BoxGeometry(0.018, doorH - frameT, doorW - frameT * 2), darkGlassMat);
  glassBack.position.set(-0.01, (doorH - frameT) / 2, 0);
  doorGroup.add(glassBack);

  // White/cream blind panel covering the center of the glass door
  const blindDoorMat = new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.78 });
  const doorBlind = new THREE.Mesh(new THREE.BoxGeometry(0.022, doorH - 0.14, doorW - 0.34), blindDoorMat);
  doorBlind.position.set(0.016, (doorH - 0.12) / 2, 0.03);
  doorBlind.receiveShadow = true;
  doorGroup.add(doorBlind);

  // Split AC unit mounted above the glass door
  const splitAC = buildSplitACUnit();
  splitAC.position.set(-hw + 0.13, 2.61, 1.98);
  splitAC.rotation.y = Math.PI / 2;
  roomGroup.add(splitAC);

  // --- 3. Right Charcoal Accent Wall + Large Abstract White/Grey Textured Artwork ---
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(d, h), charcoalWallMat);
  rightWall.position.set(hw, h / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  const rightSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.12, d), skirtMat);
  rightSkirt.position.set(hw - 0.012, 0.06, 0);
  rightSkirt.receiveShadow = true;
  roomGroup.add(rightSkirt);

  // Large framed abstract mural/canvas on the right accent wall
  const artW = 5.35;
  const artH = 2.48;
  const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.032, artH + 0.06, artW + 0.06), blackMetalMat);
  artFrame.position.set(hw - 0.018, 1.50, -0.05);
  roomGroup.add(artFrame);

  const artMat = new THREE.MeshStandardMaterial({
    map: artTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const artCanvas = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
  artCanvas.position.set(hw - 0.036, 1.50, -0.05);
  artCanvas.rotation.y = -Math.PI / 2;
  artCanvas.receiveShadow = true;
  roomGroup.add(artCanvas);

  // --- 4. Front Wall (FrontSide facing -Z so outside cameras look right through it) ---
  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lightWallMat);
  frontWall.position.set(0, h / 2, hd);
  frontWall.rotation.y = Math.PI;
  frontWall.receiveShadow = true;
  roomGroup.add(frontWall);

  // --- 5. Back Wall: Solid Left Return + Floor-to-Ceiling Dark-Framed Windows & Grey Roller Blinds ---
  const winStartX = -2.35;
  const winEndX = hw;
  const winW = winEndX - winStartX;
  const returnW = winStartX - (-hw);

  // Solid left return wall next to windows
  const backReturn = new THREE.Mesh(new THREE.PlaneGeometry(returnW, h), lightWallMat);
  backReturn.position.set(-hw + returnW / 2, h / 2, -hd);
  backReturn.receiveShadow = true;
  roomGroup.add(backReturn);

  // Window frame mullions
  const winGroup = new THREE.Group();
  winGroup.position.set(0, 0, -hd);
  roomGroup.add(winGroup);

  // Top & bottom perimeter frame rails
  const winTopRail = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.08, 0.09), blackMetalMat);
  winTopRail.position.set(winStartX + winW / 2, h - 0.04, 0);
  winGroup.add(winTopRail);

  const winBotRail = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.07, 0.09), blackMetalMat);
  winBotRail.position.set(winStartX + winW / 2, 0.035, 0);
  winGroup.add(winBotRail);

  // Mid horizontal transom bar (matching photo)
  const midTransom = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.055, 0.075), blackMetalMat);
  midTransom.position.set(winStartX + winW / 2, 1.18, 0);
  winGroup.add(midTransom);

  // 5 vertical mullions dividing into 4 wide bays
  const bayCount = 4;
  for (let i = 0; i <= bayCount; i++) {
    const mx = winStartX + (i / bayCount) * winW;
    const mW = i === 0 || i === bayCount || i === 2 ? 0.085 : 0.062;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(mW, h, 0.09), blackMetalMat);
    mullion.position.set(mx, h / 2, 0);
    mullion.castShadow = true;
    winGroup.add(mullion);
  }

  // Subtle reflective glass pane across the window opening
  const winGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ab4cc,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
  });
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.06, h - 0.08), winGlassMat);
  winGlass.position.set(winStartX + winW / 2, h / 2, -0.02);
  winGroup.add(winGlass);

  // Grey roller blinds partly lowered on top half (left bay slightly higher, right bays lower like photo)
  const blindMat = new THREE.MeshStandardMaterial({
    color: 0x9c9fa4,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const blindBarMat = new THREE.MeshStandardMaterial({ color: 0xbec1c6, roughness: 0.4, metalness: 0.5 });

  const blindConfigs = [
    { x0: winStartX + 0.05, x1: winStartX + winW * 0.34, drop: 0.78 },
    { x0: winStartX + winW * 0.355, x1: winStartX + winW * 0.68, drop: 1.16 },
    { x0: winStartX + winW * 0.695, x1: winEndX - 0.05, drop: 1.16 },
  ];
  for (const b of blindConfigs) {
    const bw = b.x1 - b.x0;
    const bx = (b.x0 + b.x1) / 2;

    // Top roller cassette cylinder
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, bw, 14), blindBarMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(bx, h - 0.09, 0.06);
    winGroup.add(roller);

    // Blind fabric sheet
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(bw, b.drop, 0.008), blindMat);
    sheet.position.set(bx, h - 0.09 - b.drop / 2, 0.062);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    winGroup.add(sheet);

    // Bottom weight hem bar
    const hem = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.024, 0.018), blindBarMat);
    hem.position.set(bx, h - 0.09 - b.drop, 0.062);
    winGroup.add(hem);
  }

  // --- 6. Dusk Exterior Terrace & Trees Diorama Behind the Back Windows ---
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'duskExterior';
  roomGroup.add(exteriorGroup);

  // Dusk sky & distant foliage backdrop
  const backdropMat = new THREE.MeshBasicMaterial({ map: duskTex });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 6.2), backdropMat);
  backdrop.position.set(0.6, 2.35, -hd - 4.6);
  exteriorGroup.add(backdrop);

  // Outdoor stone terrace slab
  const terraceMat = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.88 });
  const terrace = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 4.8), terraceMat);
  terrace.rotation.x = -Math.PI / 2;
  terrace.position.set(0.6, -0.02, -hd - 2.3);
  exteriorGroup.add(terrace);

  // Outdoor patio tables visible through the dusk windows (like in the photo!)
  const patioWoodMat = new THREE.MeshStandardMaterial({ color: 0x7b634b, roughness: 0.72 });
  const patioFrameMat = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.6 });
  for (const [tx, tz] of [[-0.85, -hd - 1.65], [2.15, -hd - 1.95]]) {
    const pTop = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.04, 20), patioWoodMat);
    pTop.position.set(tx, 0.74, tz);
    exteriorGroup.add(pTop);
    const pLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.74, 10), patioFrameMat);
    pLeg.position.set(tx, 0.37, tz);
    exteriorGroup.add(pLeg);
    // Two simple outdoor chairs around each patio table
    for (const ang of [0.4, 2.5]) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), patioFrameMat);
      ch.position.set(tx + Math.cos(ang) * 0.76, 0.24, tz + Math.sin(ang) * 0.76);
      exteriorGroup.add(ch);
    }
  }

  // 3D lush dusk-lit trees/shrubs outside the glass
  exteriorGroup.add(buildOutdoorTree(-2.1, -hd - 1.3, 1.05));
  exteriorGroup.add(buildOutdoorTree(-0.25, -hd - 2.6, 1.15));
  exteriorGroup.add(buildOutdoorTree(1.2, -hd - 2.9, 1.25));
  exteriorGroup.add(buildOutdoorTree(3.2, -hd - 1.5, 1.0));

  // --- 7. Suspended Black-Grid Acoustic Ceiling, Downlights, AC Vents, Pendants & Track Rail ---
  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'ceilingGroup';
  scene.add(ceilingGroup);

  const ceilingMat = new THREE.MeshStandardMaterial({
    map: ceilingMaps.map,
    bumpMap: ceilingMaps.bumpMap,
    bumpScale: 0.008,
    roughness: 0.88,
    metalness: 0.02,
  });
  const ceilingPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
  ceilingPlane.position.set(0, h, 0);
  ceilingPlane.rotation.x = Math.PI / 2;
  ceilingPlane.receiveShadow = true;
  ceilingGroup.add(ceilingPlane);

  // Recessed LED downlights (warm glowing discs in dark bezels)
  const diffuserMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    emissive: 0xfff1d6,
    emissiveIntensity: 1.75,
    roughness: 0.25,
  });

  const downlightCoords = [
    [-2.55, 1.65], [-2.55, -0.35], [-2.55, -2.15],
    [-0.45, 1.65], [-0.45, -0.35], [-0.45, -2.15],
    [1.65, 1.65], [1.65, -0.35], [1.65, -2.15],
    [2.95, 0.95], [2.95, -1.25],
  ];
  const bezelGeo = new THREE.RingGeometry(0.068, 0.095, 24);
  const discGeo = new THREE.CircleGeometry(0.068, 24);
  for (const [lx, lz] of downlightCoords) {
    const bezel = new THREE.Mesh(bezelGeo, blackMetalMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(lx, h - 0.004, lz);
    ceilingGroup.add(bezel);

    const disc = new THREE.Mesh(discGeo, diffuserMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(lx, h - 0.006, lz);
    ceilingGroup.add(disc);
  }

  // Square white louvered ceiling AC vent cassettes
  const acVentPositions = [
    [-2.15, 1.85],
    [0.55, 0.55],
    [-0.55, -1.55],
  ];
  for (const [vx, vz] of acVentPositions) {
    const vent = buildCeilingACVent();
    vent.position.set(vx, h - 0.01, vz);
    ceilingGroup.add(vent);
  }

  // Round dark ceiling speakers / air diffusers
  for (const [sx, sz] of [[-1.35, 2.35], [1.95, 2.05], [2.45, 0.45]]) {
    const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.016, 22), blackMetalMat);
    spk.position.set(sx, h - 0.008, sz);
    ceilingGroup.add(spk);
  }

  // Three glass cylinder pendant lamps hanging over the long table (x = -1.55)
  const ceilingGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf0,
    emissive: 0xffe9c2,
    emissiveIntensity: 2.1,
    roughness: 0.3,
  });
  for (const pz of [0.65, -0.65, -1.95]) {
    const pendant = buildPendantLamp(0.56, ceilingGlowMat, blackMetalMat);
    pendant.position.set(-1.55, h, pz);
    ceilingGroup.add(pendant);
  }

  // Black track-light rail with spotlights along the window side
  const trackGroup = new THREE.Group();
  trackGroup.position.set(1.15, h - 0.05, -2.35);
  ceilingGroup.add(trackGroup);

  const trackBar = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.032, 0.038), blackMetalMat);
  trackGroup.add(trackBar);

  for (const [sx, aimX, aimZ] of [
    [-0.78, -0.2, 0.4],
    [-0.22, 0.0, 0.45],
    [0.34, 0.15, 0.35],
    [0.78, 0.35, 0.25],
  ]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), blackMetalMat);
    stem.position.set(sx, -0.04, 0);
    trackGroup.add(stem);

    const spot = new THREE.Group();
    spot.position.set(sx, -0.08, 0);
    spot.rotation.set(aimZ, aimX, 0);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.11, 16), blackMetalMat);
    housing.rotation.x = Math.PI / 2;
    spot.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), diffuserMat);
    lens.position.z = 0.056;
    spot.add(lens);
    trackGroup.add(spot);
  }

  return {
    ceilingGroup,
    diffuserMat,
    ceilingGlowMat,
  };
}
