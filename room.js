import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createPlasterMaps,
  createMeetingFloorTileMaps,
  createCeilingTileMaps,
  createWoodMaps,
  createAbstractWallArtTexture,
  createDuskExteriorTexture,
  createDuskBuildingFacadeTexture,
  createLinearAOTexture,
  createRoomSignTexture,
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
  canopy.castShadow = true;
  g.add(canopy);

  // Suspension cord
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, cordLength, 10), metalMat);
  cord.position.y = -cordLength / 2;
  cord.castShadow = true;
  g.add(cord);

  const fixtureY = -cordLength;

  // Black upper metal collar & cap
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.065, 22), metalMat);
  topCap.position.y = fixtureY - 0.032;
  topCap.castShadow = true;
  g.add(topCap);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.006, 10, 24), metalMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = fixtureY - 0.072;
  ring.castShadow = true;
  g.add(ring);

  // Inner frosted glowing cylinder
  const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.24, 22), glowMat);
  innerCore.position.y = fixtureY - 0.185;
  innerCore.castShadow = true;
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
  glassShade.castShadow = true;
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
 * Builds a 3D street-tree canopy seen from above (3rd-floor vantage).
 * Placed so only the lush dusk-lit treetop crowns appear below the window sill — no ground/trunks near the window.
 */
function buildTreetopCanopy(x, topY, z, scale = 1.0, seed = 1) {
  const g = new THREE.Group();
  g.position.set(x, topY, z);

  // Cool dusk-shaded canopy foliage palette (darker deep green-blue undersides, slightly lighter dusk-lit tops)
  const leafPalette = [0x1c312b, 0x243d34, 0x2c483d, 0x182b26, 0x325144];
  const clusters = [
    [0.0, -0.35, 0.0, 1.35, 0.85],
    [-0.95, -0.58, 0.35, 1.05, 0.72],
    [0.92, -0.52, -0.25, 1.12, 0.76],
    [0.25, -0.18, 0.68, 0.92, 0.66],
    [-0.42, -0.22, -0.72, 0.98, 0.68],
    [0.65, -0.78, 0.72, 0.88, 0.65],
    [-0.75, -0.82, -0.55, 0.90, 0.65],
  ];
  clusters.forEach(([cx, cy, cz, r, sy], i) => {
    const col = leafPalette[(i + seed) % leafPalette.length];
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.24,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });
    const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), mat);
    blob.position.set(cx * scale, cy * scale, cz * scale);
    blob.scale.set(1.05, sy, 1.0);
    blob.rotation.set((seed + i) * 0.4, (seed * 2 + i) * 0.7, 0);
    g.add(blob);
  });
  return g;
}

/**
 * Builds a 3D dusk urban building block rooted far below at street level (y = -9.5)
 * with flat parapet roof, rooftop mechanical detail, and lit/unlit apartment/office windows.
 */
function buildDuskBuilding(x, z, bw, bd, roofY, facadeTex, roofColor = 0x2d3744, emissiveBoost = 0.48) {
  const groundY = -9.5;
  const bh = Math.max(2.0, roofY - groundY);
  const g = new THREE.Group();
  g.position.set(x, groundY, z);

  const sideMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    emissiveMap: facadeTex,
    emissive: new THREE.Color(0xcfd8e6),
    emissiveIntensity: emissiveBoost,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    emissive: roofColor,
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.08,
  });
  const parapetMat = new THREE.MeshStandardMaterial({
    color: 0x3b4858,
    emissive: 0x26313e,
    emissiveIntensity: 0.25,
    roughness: 0.88,
    envMapIntensity: 0.08,
  });

  // Main building volume (top face uses roofMat, sides use facadeTex)
  const mats = [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat];
  const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats);
  body.position.y = bh / 2;
  g.add(body);

  // Subtle parapet rim around the flat rooftop (reads clearly from 3rd-floor angle)
  const pH = 0.28;
  const pT = 0.18;
  const frontParapet = new THREE.Mesh(new THREE.BoxGeometry(bw, pH, pT), parapetMat);
  frontParapet.position.set(0, bh + pH / 2, bd / 2 - pT / 2);
  g.add(frontParapet);
  const backParapet = new THREE.Mesh(new THREE.BoxGeometry(bw, pH, pT), parapetMat);
  backParapet.position.set(0, bh + pH / 2, -bd / 2 + pT / 2);
  g.add(backParapet);
  const leftParapet = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, bd), parapetMat);
  leftParapet.position.set(-bw / 2 + pT / 2, bh + pH / 2, 0);
  g.add(leftParapet);
  const rightParapet = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, bd), parapetMat);
  rightParapet.position.set(bw / 2 - pT / 2, bh + pH / 2, 0);
  g.add(rightParapet);

  // Small rooftop stairwell / HVAC penthouse box
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.28, 0.72, bd * 0.26), parapetMat);
  hvac.position.set(bw * 0.16, bh + 0.36, -bd * 0.12);
  g.add(hvac);

  return g;
}

export function buildRoom(scene, maxAnisotropy = 8, onUpdate = null) {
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
  const artTex = createAbstractWallArtTexture(maxAnisotropy, onUpdate);
  const duskTex = createDuskExteriorTexture(maxAnisotropy);
  const aoTex = createLinearAOTexture(0.24);
  const roomSignTex = createRoomSignTexture(maxAnisotropy);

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

  // --- 2. Left Wall (Grey Wall + Plain Tall Window with White Roller Blind + Split AC + Wood Accent Strip) ---
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(d, h), leftWallMat);
  leftWall.position.set(-hw, h / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  // Left skirting baseboard (continuous along wall beneath the window)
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

  // Plain tall window with lowered white roller blind on near-left wall behind the seated man (NOT a door)
  const leftWindowGroup = new THREE.Group();
  leftWindowGroup.name = 'leftWallWindowBlind';
  leftWindowGroup.position.set(-hw + 0.016, 0, 1.98);
  roomGroup.add(leftWindowGroup);

  const winLeftW = 1.42;
  const winSillY = 0.78;
  const winTopY = 2.36;
  const winLeftH = winTopY - winSillY;
  const winMidY = (winSillY + winTopY) / 2;

  const winTrimMat = new THREE.MeshStandardMaterial({ color: 0xdedcd6, roughness: 0.68, metalness: 0.02 });
  const winWhiteBlindMat = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.84, metalness: 0.0 });
  const winRollerHardwareMat = new THREE.MeshStandardMaterial({ color: 0xd9d8d3, roughness: 0.38, metalness: 0.28 });
  const winRecessGlassMat = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, roughness: 0.22, metalness: 0.05 });

  // Subtle slim painted window recess & light perimeter trim
  const winBacking = new THREE.Mesh(new THREE.BoxGeometry(0.012, winLeftH, winLeftW), winRecessGlassMat);
  winBacking.position.set(-0.004, winMidY, 0);
  leftWindowGroup.add(winBacking);

  const trimT = 0.028;
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.036, trimT, winLeftW + trimT * 2), winTrimMat);
  topTrim.position.set(0.008, winTopY + trimT / 2, 0);
  topTrim.receiveShadow = true;
  leftWindowGroup.add(topTrim);

  for (const side of [-1, 1]) {
    const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.036, winLeftH, trimT), winTrimMat);
    sideTrim.position.set(0.008, winMidY, side * (winLeftW / 2 + trimT / 2));
    sideTrim.receiveShadow = true;
    leftWindowGroup.add(sideTrim);
  }

  // Painted window sill ledge (clearly marking this as a wall window above wall + baseboard)
  const winSill = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.032, winLeftW + 0.12), winTrimMat);
  winSill.position.set(0.026, winSillY - 0.016, 0);
  winSill.castShadow = true;
  winSill.receiveShadow = true;
  leftWindowGroup.add(winSill);

  // White roller blind cassette at top of window
  const leftBlindRoller = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, winLeftW - 0.02, 16),
    winRollerHardwareMat
  );
  leftBlindRoller.rotation.x = Math.PI / 2;
  leftBlindRoller.position.set(0.026, winTopY - 0.028, 0);
  leftBlindRoller.castShadow = true;
  leftWindowGroup.add(leftBlindRoller);

  // Lowered white roller blind fabric sheet
  const leftBlindDrop = winLeftH - 0.07;
  const leftBlindSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.010, leftBlindDrop, winLeftW - 0.04),
    winWhiteBlindMat
  );
  leftBlindSheet.position.set(0.026, winTopY - 0.032 - leftBlindDrop / 2, 0);
  leftBlindSheet.castShadow = true;
  leftBlindSheet.receiveShadow = true;
  leftWindowGroup.add(leftBlindSheet);

  // Slim bottom weighted hem bar on the white blind
  const leftBlindHem = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.022, winLeftW - 0.036),
    winRollerHardwareMat
  );
  leftBlindHem.position.set(0.026, winTopY - 0.032 - leftBlindDrop, 0);
  leftBlindHem.castShadow = true;
  leftWindowGroup.add(leftBlindHem);

  // Delicate vertical roller-blind pull chain on the near edge
  const pullChain = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1.05, 8), winRollerHardwareMat);
  pullChain.position.set(0.032, winTopY - 0.56, winLeftW / 2 - 0.03);
  leftWindowGroup.add(pullChain);

  // Split AC unit mounted above the left window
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
    roughness: 0.68,
    metalness: 0.03,
    envMapIntensity: 0.65,
  });
  const artCanvas = new THREE.Mesh(new THREE.PlaneGeometry(artW, artH), artMat);
  artCanvas.position.set(hw - 0.036, 1.50, -0.05);
  artCanvas.rotation.y = -Math.PI / 2;
  artCanvas.receiveShadow = true;
  roomGroup.add(artCanvas);

  // --- 4. Front Wall (Entrance Corner: Cutout + Transparent Glass Door + Corridor Recess + "MEETING ROOM" Sign) ---
  // All front wall planes use FrontSide facing -Z so outside cameras still look right through them.
  const entDoorCX = 1.78;
  const entDoorW = 1.12;
  const entDoorH = 2.28;
  const entX0 = entDoorCX - entDoorW / 2; // 1.22
  const entX1 = entDoorCX + entDoorW / 2; // 2.34

  // Left solid front-wall segment (from -hw to doorway left edge)
  const frontLeftW = entX0 - (-hw);
  const frontWallLeft = new THREE.Mesh(new THREE.PlaneGeometry(frontLeftW, h), lightWallMat);
  frontWallLeft.position.set(-hw + frontLeftW / 2, h / 2, hd);
  frontWallLeft.rotation.y = Math.PI;
  frontWallLeft.receiveShadow = true;
  roomGroup.add(frontWallLeft);

  // Right solid front-wall segment (from doorway right edge to +hw)
  const frontRightW = hw - entX1;
  const frontWallRight = new THREE.Mesh(new THREE.PlaneGeometry(frontRightW, h), lightWallMat);
  frontWallRight.position.set(entX1 + frontRightW / 2, h / 2, hd);
  frontWallRight.rotation.y = Math.PI;
  frontWallRight.receiveShadow = true;
  roomGroup.add(frontWallRight);

  // Header wall segment above the entrance doorway
  const frontHeaderH = h - entDoorH;
  const frontWallHeader = new THREE.Mesh(new THREE.PlaneGeometry(entDoorW, frontHeaderH), lightWallMat);
  frontWallHeader.position.set(entDoorCX, entDoorH + frontHeaderH / 2, hd);
  frontWallHeader.rotation.y = Math.PI;
  frontWallHeader.receiveShadow = true;
  roomGroup.add(frontWallHeader);

  // Front-wall skirting baseboards interrupted cleanly at the doorway opening
  const frontSkirtLeft = new THREE.Mesh(new THREE.BoxGeometry(frontLeftW, 0.11, 0.024), skirtMat);
  frontSkirtLeft.position.set(-hw + frontLeftW / 2, 0.055, hd - 0.012);
  frontSkirtLeft.receiveShadow = true;
  roomGroup.add(frontSkirtLeft);

  const frontSkirtRight = new THREE.Mesh(new THREE.BoxGeometry(frontRightW, 0.11, 0.024), skirtMat);
  frontSkirtRight.position.set(entX1 + frontRightW / 2, 0.055, hd - 0.012);
  frontSkirtRight.receiveShadow = true;
  roomGroup.add(frontSkirtRight);

  // Entrance Glass Door + Shallow Doorway Recess / Office Corridor Vestibule
  const entranceGroup = new THREE.Group();
  entranceGroup.name = 'entranceGlassDoor';
  entranceGroup.position.set(entDoorCX, 0, hd);
  roomGroup.add(entranceGroup);

  const revealDepth = 0.14;
  const corrDepth = 1.35;
  const corrW = 2.55;
  const corrH = 2.82;

  const jambRevealMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.45, metalness: 0.35 });
  const corrWallMat = new THREE.MeshStandardMaterial({ color: 0x525863, roughness: 0.86, metalness: 0.02, side: THREE.FrontSide });
  const corrDadoMat = new THREE.MeshStandardMaterial({ color: 0x383d46, roughness: 0.82, metalness: 0.04, side: THREE.FrontSide });
  const corrFloorMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.68, metalness: 0.05, side: THREE.FrontSide });
  const corrCeilMat = new THREE.MeshStandardMaterial({ color: 0x454b54, roughness: 0.9, side: THREE.FrontSide });

  // Doorway wall-thickness reveal jambs (left, right, head)
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.03, entDoorH, revealDepth), jambRevealMat);
    jamb.position.set(side * (entDoorW / 2 - 0.015), entDoorH / 2, revealDepth / 2);
    entranceGroup.add(jamb);
  }
  const headJamb = new THREE.Mesh(new THREE.BoxGeometry(entDoorW, 0.03, revealDepth), jambRevealMat);
  headJamb.position.set(0, entDoorH - 0.015, revealDepth / 2);
  entranceGroup.add(headJamb);

  // Corridor vestibule behind the glass door (inward-facing FrontSide planes for true architectural depth)
  const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrDepth), corrFloorMat);
  corrFloor.rotation.x = -Math.PI / 2;
  corrFloor.position.set(0, 0.002, revealDepth + corrDepth / 2);
  entranceGroup.add(corrFloor);

  const corrCeil = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrDepth), corrCeilMat);
  corrCeil.rotation.x = Math.PI / 2;
  corrCeil.position.set(0, corrH, revealDepth + corrDepth / 2);
  entranceGroup.add(corrCeil);

  const corrBackWall = new THREE.Mesh(new THREE.PlaneGeometry(corrW, corrH), corrWallMat);
  corrBackWall.rotation.y = Math.PI;
  corrBackWall.position.set(0, corrH / 2, revealDepth + corrDepth);
  entranceGroup.add(corrBackWall);

  // Lower architectural wainscoting band & subtle vertical wood strip in corridor for clear depth cues
  const corrDado = new THREE.Mesh(new THREE.PlaneGeometry(corrW, 0.96), corrDadoMat);
  corrDado.rotation.y = Math.PI;
  corrDado.position.set(0, 0.48, revealDepth + corrDepth - 0.004);
  entranceGroup.add(corrDado);

  const corrAccent = new THREE.Mesh(new THREE.BoxGeometry(0.24, corrH, 0.03), walnutMat);
  corrAccent.position.set(0.55, corrH / 2, revealDepth + corrDepth - 0.018);
  entranceGroup.add(corrAccent);

  // Soft recessed ceiling light strip in the exterior corridor so the hallway reads softly lit through the glass
  const corrLightBarMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e4,
    emissive: 0xffe6be,
    emissiveIntensity: 1.35,
    roughness: 0.3,
  });
  const corrLightBar = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.09), corrLightBarMat);
  corrLightBar.rotation.x = Math.PI / 2;
  corrLightBar.position.set(0, corrH - 0.01, revealDepth + 0.65);
  entranceGroup.add(corrLightBar);

  for (const side of [-1, 1]) {
    const corrSide = new THREE.Mesh(new THREE.PlaneGeometry(corrDepth, corrH), corrWallMat);
    corrSide.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    corrSide.position.set(side * (corrW / 2), corrH / 2, revealDepth + corrDepth / 2);
    entranceGroup.add(corrSide);
  }

  // Outer slim dark aluminum door frame
  const entFrameT = 0.050;
  const entFrameD = 0.072;
  const entTopFrame = new THREE.Mesh(new THREE.BoxGeometry(entDoorW, entFrameT, entFrameD), blackMetalMat);
  entTopFrame.position.set(0, entDoorH - entFrameT / 2, 0.018);
  entTopFrame.castShadow = true;
  entranceGroup.add(entTopFrame);

  for (const side of [-1, 1]) {
    const entStile = new THREE.Mesh(new THREE.BoxGeometry(entFrameT, entDoorH, entFrameD), blackMetalMat);
    entStile.position.set(side * (entDoorW / 2 - entFrameT / 2), entDoorH / 2, 0.018);
    entStile.castShadow = true;
    entranceGroup.add(entStile);
  }

  // Low-profile brushed dark metallic threshold strip at floor
  const thresholdMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.34, metalness: 0.68 });
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(entDoorW, 0.015, 0.13), thresholdMat);
  threshold.position.set(0, 0.0075, 0.045);
  threshold.receiveShadow = true;
  entranceGroup.add(threshold);

  // Operable transparent glass door leaf inset inside the outer frame
  const leafW = entDoorW - entFrameT * 2 - 0.014;
  const leafH = entDoorH - entFrameT - 0.020;
  const leafRailT = 0.034;
  const leafBottomT = 0.056;
  const leafD = 0.038;
  const leafZ = 0.026;

  // Slim dark door-leaf perimeter rails & stiles
  const leafTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafRailT, leafD), blackMetalMat);
  leafTop.position.set(0, leafH - leafRailT / 2 + 0.012, leafZ);
  entranceGroup.add(leafTop);

  const leafBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafBottomT, leafD), blackMetalMat);
  leafBot.position.set(0, leafBottomT / 2 + 0.012, leafZ);
  entranceGroup.add(leafBot);

  for (const side of [-1, 1]) {
    const leafStile = new THREE.Mesh(new THREE.BoxGeometry(leafRailT, leafH, leafD), blackMetalMat);
    leafStile.position.set(side * (leafW / 2 - leafRailT / 2), leafH / 2 + 0.012, leafZ);
    entranceGroup.add(leafStile);
  }

  // Clear transparent glass pane (mostly transparent with only a realistic faint sheen)
  const entGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4fb,
    roughness: 0.05,
    metalness: 0.04,
    transparent: true,
    opacity: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.68,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const entGlassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(leafW - leafRailT * 2, leafH - leafRailT - leafBottomT),
    entGlassMat
  );
  entGlassPane.position.set(0, leafBottomT + 0.012 + (leafH - leafRailT - leafBottomT) / 2, leafZ);
  entranceGroup.add(entGlassPane);

  // Subtle architectural brushed stainless-steel vertical pull handle (interior & exterior sides)
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xd6dbe2, roughness: 0.22, metalness: 0.86 });
  const handleX = -leafW / 2 + 0.11;
  const handleY = 1.08;
  const handleLen = 0.62;
  for (const sideZ of [-1, 1]) {
    const barZ = leafZ + sideZ * 0.062;
    const pullBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, handleLen, 16), handleMat);
    pullBar.position.set(handleX, handleY, barZ);
    pullBar.castShadow = true;
    entranceGroup.add(pullBar);

    for (const endY of [-0.22, 0.22]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), handleMat);
      cap.position.set(handleX, handleY + Math.sign(endY) * (handleLen / 2), barZ);
      entranceGroup.add(cap);

      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.058, 12), handleMat);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(handleX, handleY + endY, leafZ + sideZ * 0.032);
      entranceGroup.add(standoff);
    }
  }

  // Two slim metallic hinge barrels on the +X hinge stile
  for (const hy of [0.36, 1.92]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.085, 12), handleMat);
    hinge.position.set(leafW / 2 + 0.004, hy, leafZ - 0.016);
    entranceGroup.add(hinge);
  }

  // --- Room-Name Sign Plaque ("MEETING ROOM") Mounted Beside the Entrance Glass Door ---
  const roomSignGroup = new THREE.Group();
  roomSignGroup.name = 'meetingRoomSign';
  // Positioned at eye height (~1.60 m) to the right of the door when viewed from inside the room, clear of the frame
  roomSignGroup.position.set(0.72, 1.60, hd - 0.012);
  roomGroup.add(roomSignGroup);

  const signW = 0.52;
  const signH = 0.165;
  const signBackMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.36, metalness: 0.45 });
  const signBack = new THREE.Mesh(new RoundedBoxGeometry(signW + 0.012, signH + 0.012, 0.016, 2, 0.004), signBackMat);
  signBack.castShadow = true;
  signBack.receiveShadow = true;
  roomSignGroup.add(signBack);

  const signFaceMat = new THREE.MeshStandardMaterial({
    map: roomSignTex,
    roughness: 0.34,
    metalness: 0.18,
    envMapIntensity: 0.45,
  });
  // Faces -Z (into the room) with rotation.y = Math.PI so text is right-reading from inside the room
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signFaceMat);
  signFace.rotation.y = Math.PI;
  signFace.position.z = -0.0085;
  roomSignGroup.add(signFace);

  // Four tiny brushed-steel architectural corner standoffs
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 10), handleMat);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(sx * (signW / 2 - 0.018), sy * (signH / 2 - 0.018), -0.010);
      roomSignGroup.add(pin);
    }
  }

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
  winTopRail.receiveShadow = true;
  winGroup.add(winTopRail);

  const winBotRail = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.07, 0.09), blackMetalMat);
  winBotRail.position.set(winStartX + winW / 2, 0.035, 0);
  winBotRail.receiveShadow = true;
  winGroup.add(winBotRail);

  // Mid horizontal transom bar (matching photo)
  const midTransom = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.055, 0.075), blackMetalMat);
  midTransom.position.set(winStartX + winW / 2, 1.18, 0);
  midTransom.receiveShadow = true;
  winGroup.add(midTransom);

  // 5 vertical mullions dividing into 4 wide bays
  const bayCount = 4;
  for (let i = 0; i <= bayCount; i++) {
    const mx = winStartX + (i / bayCount) * winW;
    const mW = i === 0 || i === bayCount || i === 2 ? 0.085 : 0.062;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(mW, h, 0.09), blackMetalMat);
    mullion.position.set(mx, h / 2, 0);
    mullion.castShadow = true;
    mullion.receiveShadow = true;
    winGroup.add(mullion);
  }

  // Mostly transparent window glass with only very subtle specular sheen — NO interior envMap mirroring
  const winGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaec4d8,
    roughness: 0.14,
    metalness: 0.0,
    transparent: true,
    opacity: 0.055,
    clearcoat: 0.08,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.0,
    depthWrite: false,
  });
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.06, h - 0.08), winGlassMat);
  winGlass.position.set(winStartX + winW / 2, h / 2, -0.02);
  winGroup.add(winGlass);

  // Transparent shadow-catching veil on the interior face of the window glazing
  // Projects soft interior object silhouettes (lamps, chairs, table, plants) onto the window area while keeping glass clear & non-reflective
  const winShadowCatcherMat = new THREE.ShadowMaterial({
    color: 0x0a0f18,
    opacity: 0.42,
    transparent: true,
    depthWrite: false,
  });
  const winShadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.06, h - 0.08), winShadowCatcherMat);
  winShadowCatcher.position.set(winStartX + winW / 2, h / 2, 0.012);
  winShadowCatcher.receiveShadow = true;
  winGroup.add(winShadowCatcher);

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
    roller.castShadow = true;
    roller.receiveShadow = true;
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
    hem.castShadow = true;
    hem.receiveShadow = true;
    winGroup.add(hem);
  }

  // --- 6. Realistic 3rd-Floor Dusk Exterior (Sky, Clouds, Distant City Skyline, Rooftops & Treetops Below) ---
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'duskExterior';
  roomGroup.add(exteriorGroup);

  // Far dusk sky, soft clouds & distant horizon skyline backdrop (wide enough for all oblique window presets)
  const backdropMat = new THREE.MeshBasicMaterial({ map: duskTex, fog: false });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(148, 52), backdropMat);
  backdrop.position.set(1.0, 8.6, -56);
  exteriorGroup.add(backdrop);

  // Distant ground/street plane far below the 3rd floor (y = -9.5m)
  const streetGroundMat = new THREE.MeshBasicMaterial({ color: 0x1c242e });
  const streetGround = new THREE.Mesh(new THREE.PlaneGeometry(148, 62), streetGroundMat);
  streetGround.rotation.x = -Math.PI / 2;
  streetGround.position.set(1.0, -9.5, -31);
  exteriorGroup.add(streetGround);

  // Distant warm streetlamp pools far below along the avenue (z ~ -13.5, y = -9.4)
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd18c, transparent: true, opacity: 0.85 });
  for (const lx of [-10.5, -4.2, 2.0, 8.2, 14.5]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lampGlowMat);
    bulb.position.set(lx, -5.2, -13.2);
    exteriorGroup.add(bulb);
  }

  // Reusable dusk building facade textures
  const facadeTexA = createDuskBuildingFacadeTexture(1, 4);
  const facadeTexB = createDuskBuildingFacadeTexture(2, 4);
  const facadeTexC = createDuskBuildingFacadeTexture(3, 4);

  // Mid-ground town/city building blocks across the street (rooftops below/near 3rd-floor eye level)
  const midBuildings = [
    [-19.5, -19.0, 6.4, 5.4, -1.1, facadeTexC, 0x2c3846],
    [-12.5, -18.5, 6.2, 5.4, -0.6, facadeTexA, 0x2b3644],
    [-5.8, -19.2, 5.6, 5.2, -1.5, facadeTexB, 0x313c4b],
    [0.8, -18.8, 6.4, 5.0, -1.9, facadeTexC, 0x293442],
    [7.6, -19.5, 5.8, 5.4, -0.9, facadeTexA, 0x2f3b49],
    [14.2, -18.6, 6.4, 5.2, -1.4, facadeTexB, 0x2c3846],
    [21.2, -19.2, 6.6, 5.4, -0.8, facadeTexC, 0x2f3b49],
    // Second row slightly further back & slightly taller
    [-23.0, -28.6, 7.4, 6.0, 0.9, facadeTexB, 0x323f4f],
    [-15.0, -28.5, 7.4, 6.2, 0.8, facadeTexC, 0x334050],
    [-7.2, -29.0, 6.8, 6.0, 1.3, facadeTexA, 0x2e3b4b],
    [0.2, -28.2, 7.2, 6.2, 0.2, facadeTexB, 0x354354],
    [8.2, -29.4, 6.6, 5.8, 1.8, facadeTexC, 0x2d3a4a],
    [15.8, -28.0, 7.4, 6.0, 0.6, facadeTexA, 0x323f4f],
    [23.8, -28.8, 7.2, 6.2, 1.2, facadeTexB, 0x334050],
  ];
  for (const [bx, bz, bw, bd, ry, fTex, rCol] of midBuildings) {
    exteriorGroup.add(buildDuskBuilding(bx, bz, bw, bd, ry, fTex, rCol, 0.46));
  }

  // Occasional taller skyline towers further back toward the horizon
  const farTowers = [
    [-11.5, -41.5, 6.4, 5.8, 4.4, facadeTexB, 0x39485b],
    [-2.4, -43.0, 5.8, 5.4, 3.2, facadeTexA, 0x3c4b5e],
    [5.8, -42.0, 6.6, 5.8, 5.1, facadeTexC, 0x374658],
    [14.8, -41.0, 6.2, 5.6, 3.8, facadeTexB, 0x3a495c],
  ];
  for (const [bx, bz, bw, bd, ry, fTex, rCol] of farTowers) {
    exteriorGroup.add(buildDuskBuilding(bx, bz, bw, bd, ry, fTex, rCol, 0.34));
  }

  // Soft atmospheric dusk haze veil between mid-ground & far skyline for realistic depth
  const hazeCanvas = document.createElement('canvas');
  hazeCanvas.width = 16;
  hazeCanvas.height = 128;
  const hCtx = hazeCanvas.getContext('2d');
  const hGrad = hCtx.createLinearGradient(0, 0, 0, 128);
  hGrad.addColorStop(0.0, 'rgba(98, 118, 142, 0.0)');
  hGrad.addColorStop(0.45, 'rgba(98, 118, 142, 0.26)');
  hGrad.addColorStop(1.0, 'rgba(62, 78, 98, 0.32)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 16, 128);
  const hazeTex = new THREE.CanvasTexture(hazeCanvas);
  const hazeMat = new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false });
  const hazePlane = new THREE.Mesh(new THREE.PlaneGeometry(128, 22), hazeMat);
  hazePlane.position.set(1.0, -0.5, -35.0);
  exteriorGroup.add(hazePlane);

  // 3D street-tree canopies seen from above (crowns sitting at/below window sill height, far below room floor)
  const treetops = [
    [-7.6, -0.25, -9.8, 1.35, 1],
    [-4.2, -0.45, -10.6, 1.28, 2],
    [-1.1, -0.55, -9.6, 1.22, 3],
    [2.1, -0.35, -10.8, 1.32, 4],
    [5.4, -0.48, -9.9, 1.26, 5],
    [8.8, -0.30, -10.5, 1.34, 6],
    // Slightly deeper second row of canopies between buildings
    [-2.8, -0.95, -14.8, 1.42, 7],
    [3.8, -0.85, -14.5, 1.38, 8],
    [10.2, -0.90, -15.2, 1.40, 9],
  ];
  for (const [tx, ty, tz, sc, sd] of treetops) {
    exteriorGroup.add(buildTreetopCanopy(tx, ty, tz, sc, sd));
  }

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
  trackBar.castShadow = true;
  trackGroup.add(trackBar);

  for (const [sx, aimX, aimZ] of [
    [-0.78, -0.2, 0.4],
    [-0.22, 0.0, 0.45],
    [0.34, 0.15, 0.35],
    [0.78, 0.35, 0.25],
  ]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), blackMetalMat);
    stem.position.set(sx, -0.04, 0);
    stem.castShadow = true;
    trackGroup.add(stem);

    const spot = new THREE.Group();
    spot.position.set(sx, -0.08, 0);
    spot.rotation.set(aimZ, aimX, 0);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.11, 16), blackMetalMat);
    housing.rotation.x = Math.PI / 2;
    housing.castShadow = true;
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
