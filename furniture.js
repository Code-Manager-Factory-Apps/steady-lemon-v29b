import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createLightOakMaps,
  createChairMeshMaps,
  createContactShadowTexture,
  createLaptopScreenTexture,
} from './textures.js';

/**
 * Builds a curved ergonomic mesh backrest panel for the black cantilever meeting chairs.
 */
function createCurvedBackrestGeometry(w = 0.46, h = 0.46) {
  const geo = new THREE.PlaneGeometry(w, h, 18, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    const wrapZ = 0.036 * (nx * nx);
    const lumbar = 0.018 * Math.exp(-Math.pow((ny + 0.18) / 0.55, 2));
    pos.setZ(i, wrapZ + lumbar);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a black mesh-back cantilever sled-base meeting chair (seat top at y = 0.45 m).
 * Local forward is +Z.
 */
function buildCantileverChair(mats, shadowTex, { wideArms = false } = {}) {
  const g = new THREE.Group();
  const { blackTubeMat, seatMat, meshBackMat, plasticMat } = mats;

  // Sled-base cantilever frame (left & right continuous tubular rails)
  const railX = wideArms ? 0.285 : 0.245;
  for (const side of [-1, 1]) {
    const x = side * railX;
    const pts = [
      new THREE.Vector3(x, 0.014, -0.26),
      new THREE.Vector3(x, 0.014, 0.24),
      new THREE.Vector3(x, 0.06, 0.27),
      new THREE.Vector3(x, 0.39, 0.24),
      new THREE.Vector3(x, 0.425, 0.19),
      new THREE.Vector3(x, 0.425, -0.20),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.013, 10, false), blackTubeMat);
    tube.castShadow = true;
    tube.receiveShadow = true;
    g.add(tube);
  }

  // Rear floor crossbar connecting the sled runners
  const rearBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, railX * 2, 10), blackTubeMat);
  rearBar.rotation.z = Math.PI / 2;
  rearBar.position.set(0, 0.014, -0.26);
  rearBar.castShadow = true;
  g.add(rearBar);

  // Under-seat support bar
  const seatBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, railX * 2, 10), blackTubeMat);
  seatBar.rotation.z = Math.PI / 2;
  seatBar.position.set(0, 0.415, 0.02);
  g.add(seatBar);

  // Black upholstered seat cushion (top surface at y = 0.45 m)
  const seatW = wideArms ? 0.52 : 0.48;
  const seat = new THREE.Mesh(new RoundedBoxGeometry(seatW, 0.055, 0.45, 4, 0.018), seatMat);
  seat.position.set(0, 0.422, 0.01);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  // Backrest frame + curved breathable black mesh panel
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.72, -0.235);
  backGroup.rotation.x = -0.11;
  g.add(backGroup);

  const bw = 0.47;
  const bh = 0.46;
  const meshPanel = new THREE.Mesh(createCurvedBackrestGeometry(bw - 0.03, bh - 0.03), meshBackMat);
  meshPanel.castShadow = true;
  meshPanel.receiveShadow = true;
  backGroup.add(meshPanel);

  // Perimeter backrest frame
  const topRail = new THREE.Mesh(new RoundedBoxGeometry(bw, 0.032, 0.028, 3, 0.008), plasticMat);
  topRail.position.set(0, bh / 2, 0.012);
  topRail.castShadow = true;
  backGroup.add(topRail);

  const botRail = new THREE.Mesh(new RoundedBoxGeometry(bw, 0.034, 0.028, 3, 0.008), plasticMat);
  botRail.position.set(0, -bh / 2, 0.012);
  backGroup.add(botRail);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new RoundedBoxGeometry(0.028, bh + 0.02, 0.028, 3, 0.008), plasticMat);
    post.position.set(side * (bw / 2 - 0.012), 0, 0.022);
    post.castShadow = true;
    backGroup.add(post);
  }

  // Spine bracket linking seat to backrest
  const spine = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.14, 0.035, 2, 0.008), plasticMat);
  spine.position.set(0, 0.46, -0.22);
  spine.rotation.x = 0.25;
  g.add(spine);

  // Curved black armrests (wider clearance on the man's chair so elbows never clip)
  const armX = wideArms ? 0.345 : 0.265;
  const armY = wideArms ? 0.61 : 0.64;
  for (const side of [-1, 1]) {
    const armPts = [
      new THREE.Vector3(side * railX, 0.425, 0.15),
      new THREE.Vector3(side * armX, 0.49, 0.14),
      new THREE.Vector3(side * armX, armY, 0.12),
      new THREE.Vector3(side * armX, armY, -0.18),
      new THREE.Vector3(side * (bw / 2 - 0.01), armY - 0.02, -0.22),
    ];
    const armCurve = new THREE.CatmullRomCurve3(armPts, false, 'catmullrom', 0.22);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 22, 0.014, 8, false), plasticMat);
    armTube.castShadow = true;
    g.add(armTube);
  }

  // Ground contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.72),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.62, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(0, 0.003, 0);
  g.add(sh);

  return g;
}

/**
 * Builds a light-grey/white molded shell chair with splayed black legs (for the round table).
 */
function buildShellChair(shellMat, blackTubeMat, shadowTex) {
  const g = new THREE.Group();

  // Molded polypropylene seat pan
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.028, 0.42, 4, 0.012), shellMat);
  seat.position.set(0, 0.44, 0.01);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  // Curved molded shell backrest
  const backGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.38, 20, 1, true, Math.PI * 0.68, Math.PI * 0.64);
  const back = new THREE.Mesh(backGeo, shellMat);
  back.position.set(0, 0.62, 0.01);
  back.castShadow = true;
  back.receiveShadow = true;
  g.add(back);

  // 4 splayed black legs + cross wire braces
  const legCorners = [
    [-0.17, 0.16, -0.23, 0.23],
    [0.17, 0.16, 0.23, 0.23],
    [-0.17, -0.16, -0.23, -0.23],
    [0.17, -0.16, 0.23, -0.23],
  ];
  for (const [tx, tz, bx, bz] of legCorners) {
    const start = new THREE.Vector3(tx, 0.43, tz);
    const end = new THREE.Vector3(bx, 0, bz);
    const dir = end.clone().sub(start);
    const len = dir.length();
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0085, len, 10), blackTubeMat);
    leg.position.copy(start).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
    leg.castShadow = true;
    g.add(leg);
  }

  // Cross wire braces between legs
  for (const [a, b] of [
    [[-0.20, 0.20, 0.20], [0.20, 0.20, -0.20]],
    [[0.20, 0.20, 0.20], [-0.20, 0.20, -0.20]],
  ]) {
    const p1 = new THREE.Vector3(...a);
    const p2 = new THREE.Vector3(...b);
    const d = p2.clone().sub(p1);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, d.length(), 6), blackTubeMat);
    wire.position.copy(p1).addScaledVector(d, 0.5);
    wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    g.add(wire);
  }

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.68),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.54, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.003;
  g.add(sh);

  return g;
}

/**
 * Builds an open rose-gold / pink anodized aluminum laptop (local +Z faces the user).
 */
function buildPinkLaptop(screenVariant = 0) {
  const g = new THREE.Group();

  const roseGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe29fa5,
    roughness: 0.26,
    metalness: 0.72,
    clearcoat: 0.32,
    clearcoatRoughness: 0.22,
  });
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.55, metalness: 0.08 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.35, metalness: 0.15 });
  const trackpadMat = new THREE.MeshPhysicalMaterial({
    color: 0xd59298,
    roughness: 0.22,
    metalness: 0.65,
  });

  const w = 0.325;
  const d = 0.225;
  const baseH = 0.011;

  // Base chassis
  const base = new THREE.Mesh(new RoundedBoxGeometry(w, baseH, d, 3, 0.003), roseGoldMat);
  base.position.y = baseH / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Recessed dark keyboard well
  const kbWell = new THREE.Mesh(new THREE.BoxGeometry(w - 0.044, 0.002, 0.105), keyMat);
  kbWell.position.set(0, baseH + 0.0005, -0.025);
  g.add(kbWell);

  // Trackpad
  const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.0015, 0.068), trackpadMat);
  trackpad.position.set(0, baseH + 0.0004, 0.065);
  g.add(trackpad);

  // Hinge bar at back edge (z = -d/2)
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, w * 0.76, 12), bezelMat);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, baseH + 0.003, -d / 2 + 0.008);
  g.add(hinge);

  // Open display lid pivoted at hinge (~108 degrees open)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, baseH + 0.004, -d / 2 + 0.008);
  lidPivot.rotation.x = -0.32; // tilted slightly back toward -Z
  g.add(lidPivot);

  const lidH = 0.215;
  const lidBack = new THREE.Mesh(new RoundedBoxGeometry(w, lidH, 0.006, 3, 0.002), roseGoldMat);
  lidBack.position.set(0, lidH / 2, 0);
  lidBack.castShadow = true;
  lidBack.receiveShadow = true;
  lidPivot.add(lidBack);

  // Glossy black display bezel on +Z face
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.008, lidH - 0.008), bezelMat);
  bezel.position.set(0, lidH / 2, 0.0035);
  lidPivot.add(bezel);

  // Glowing laptop display screen
  const screenTex = createLaptopScreenTexture(screenVariant);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.05,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.024, lidH - 0.028), screenMat);
  screen.position.set(0, lidH / 2 + 0.002, 0.0042);
  lidPivot.add(screen);

  return g;
}

/**
 * Builds a potted indoor green leafy plant (for the corner by the glass door & foreground).
 */
function buildPottedPlant({ potRadius = 0.16, potHeight = 0.26, scale = 1.0, leafCount = 26, potColor = 0x6f432b } = {}) {
  const g = new THREE.Group();

  const potMat = new THREE.MeshStandardMaterial({ color: potColor, roughness: 0.72, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x2c221b, roughness: 0.95 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2a4526, roughness: 0.8 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(potRadius, potRadius * 0.76, potHeight, 18), potMat);
  pot.position.y = potHeight / 2;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(potRadius, 0.014, 10, 20), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = potHeight - 0.01;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(potRadius * 0.92, 16), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = potHeight - 0.02;
  g.add(soil);

  // Leaf shape geometry
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.055, 0.06, 0.042, 0.15);
  leafShape.quadraticCurveTo(0.018, 0.21, 0, 0.24);
  leafShape.quadraticCurveTo(-0.018, 0.21, -0.042, 0.15);
  leafShape.quadraticCurveTo(-0.055, 0.06, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);

  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x224a24, roughness: 0.42, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x2e5e2c, roughness: 0.38, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x1b3c1e, roughness: 0.46, side: THREE.DoubleSide }),
  ];

  for (let i = 0; i < leafCount; i++) {
    const t = i / leafCount;
    const ang = i * 2.39996; // golden angle
    const tier = Math.floor(t * 3);
    const stemH = (0.18 + t * 0.56) * scale;
    const spread = (0.08 + (1 - t * 0.45) * 0.26) * scale;

    const stemPts = [
      new THREE.Vector3(0, potHeight - 0.03, 0),
      new THREE.Vector3(Math.cos(ang) * spread * 0.45, potHeight + stemH * 0.58, Math.sin(ang) * spread * 0.45),
      new THREE.Vector3(Math.cos(ang) * spread, potHeight + stemH, Math.sin(ang) * spread),
    ];
    const stemCurve = new THREE.CatmullRomCurve3(stemPts);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 8, 0.005 * scale, 5, false), stemMat);
    stem.castShadow = true;
    g.add(stem);

    const leaf = new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]);
    const tip = stemPts[2];
    leaf.position.copy(tip);
    leaf.scale.setScalar((0.78 + (tier % 2) * 0.26) * scale);
    leaf.rotation.set(0.75 + (1 - t) * 0.45, -ang + Math.PI / 2, 0);
    leaf.castShadow = true;
    g.add(leaf);
  }

  return g;
}

export function buildFurniture(scene, _loader, _onUpdate, maxAnisotropy = 8) {
  const furnGroup = new THREE.Group();
  furnGroup.name = 'meetingFurniture';
  scene.add(furnGroup);

  const oakMaps = createLightOakMaps(maxAnisotropy);
  const meshMaps = createChairMeshMaps(maxAnisotropy);
  const shadowSoft = createContactShadowTexture(0.42);
  const shadowTight = createContactShadowTexture(0.62);

  // --- Shared Materials ---
  const oakMat = new THREE.MeshPhysicalMaterial({
    map: oakMaps.map,
    bumpMap: oakMaps.bumpMap,
    bumpScale: 0.0025,
    roughnessMap: oakMaps.roughnessMap,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
  });

  const whiteMetalMat = new THREE.MeshStandardMaterial({
    color: 0xeceae5,
    roughness: 0.34,
    metalness: 0.22,
  });

  const blackTubeMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.32,
    metalness: 0.58,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    roughness: 0.88,
    metalness: 0.0,
  });

  const meshBackMat = new THREE.MeshStandardMaterial({
    map: meshMaps.map,
    bumpMap: meshMaps.bumpMap,
    bumpScale: 0.006,
    color: 0x202328,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const plasticMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d21,
    roughness: 0.46,
    metalness: 0.08,
  });

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6d8dc,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.18,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });

  const chairMats = { blackTubeMat, seatMat, meshBackMat, plasticMat };

  // =========================================================================
  // 1. LONG RECTANGULAR MEETING TABLE (Left Side)
  // =========================================================================
  const tableX = -1.55;
  const tableZ = -0.55;
  const tableW = 1.18; // X width: [-2.14, -0.96]
  const tableL = 4.40; // Z length: [-2.75, +1.65]
  const tableH = 0.75;
  const topT = 0.036;

  const longTable = new THREE.Group();
  longTable.position.set(tableX, 0, tableZ);
  furnGroup.add(longTable);

  // Tabletop
  const tabletop = new THREE.Mesh(new RoundedBoxGeometry(tableW, topT, tableL, 3, 0.006), oakMat);
  tabletop.position.y = tableH - topT / 2;
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  longTable.add(tabletop);

  // White square metal H-frame legs (3 pairs along Z)
  const legH = tableH - topT;
  const legZPositions = [1.96, 0.0, -1.96];
  for (const lz of legZPositions) {
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.058, legH, 0.058), whiteMetalMat);
      leg.position.set(side * (tableW / 2 - 0.11), legH / 2, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      longTable.add(leg);

      // Subtle floor shadow under each leg
      const legSh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.22),
        new THREE.MeshBasicMaterial({ map: shadowTight, transparent: true, opacity: 0.55, depthWrite: false })
      );
      legSh.rotation.x = -Math.PI / 2;
      legSh.position.set(side * (tableW / 2 - 0.11), 0.0025, lz);
      longTable.add(legSh);
    }
    // Upper white crossbar connecting left & right leg
    const cross = new THREE.Mesh(new THREE.BoxGeometry(tableW - 0.22, 0.042, 0.042), whiteMetalMat);
    cross.position.set(0, legH - 0.025, lz);
    longTable.add(cross);
  }

  // Longitudinal white under-table apron rails (set inward so seated knees never clip)
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.042, tableL - 0.48), whiteMetalMat);
    rail.position.set(side * 0.28, legH - 0.025, 0);
    longTable.add(rail);
  }

  // Broad soft ambient shadow under the long table
  const tableFloorSh = new THREE.Mesh(
    new THREE.PlaneGeometry(tableW + 0.55, tableL + 0.45),
    new THREE.MeshBasicMaterial({ map: shadowSoft, transparent: true, opacity: 0.45, depthWrite: false })
  );
  tableFloorSh.rotation.x = -Math.PI / 2;
  tableFloorSh.position.set(0, 0.002, 0);
  longTable.add(tableFloorSh);

  // =========================================================================
  // 2. TWO OPEN PINK (ROSE-GOLD) LAPTOPS & TABLETOP PROPS
  // =========================================================================
  // Both open pink laptops sit near the left/near end of the long table,
  // directly in front of the man seated at (-2.42, 0, +0.80) facing +X.
  // Local +Z of buildPinkLaptop faces the user, so rotation.y = -Math.PI / 2 faces -X (toward the man).
  const laptop1 = buildPinkLaptop(0);
  laptop1.position.set(-1.76, tableH, 1.00);
  laptop1.rotation.y = -Math.PI / 2 - 0.18;
  furnGroup.add(laptop1);

  const laptop2 = buildPinkLaptop(1);
  laptop2.position.set(-1.74, tableH, 0.48);
  laptop2.rotation.y = -Math.PI / 2 + 0.24;
  furnGroup.add(laptop2);

  // White insulated thermos / tumbler next to nearer pink laptop
  const whiteCeramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f0ec,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.22, metalness: 0.85 });

  function addThermos(x, z, height = 0.21) {
    const tg = new THREE.Group();
    tg.position.set(x, tableH, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, height, 20), whiteCeramicMat);
    body.position.y = height / 2;
    body.castShadow = true;
    tg.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0368, 0.0368, 0.014, 20), chromeMat);
    band.position.y = height - 0.028;
    tg.add(band);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.035, 0.026, 20), whiteCeramicMat);
    cap.position.y = height + 0.012;
    tg.add(cap);
    furnGroup.add(tg);
  }
  addThermos(-1.88, 1.34, 0.21);
  addThermos(-1.50, -0.32, 0.19);

  // Wooden/beige tissue boxes with protruding white tissue
  const tissueBoxMat = new THREE.MeshStandardMaterial({ color: 0xd9be9b, roughness: 0.58 });
  const tissuePaperMat = new THREE.MeshStandardMaterial({ color: 0xf8f8f6, roughness: 0.9, side: THREE.DoubleSide });
  function addTissueBox(x, z, rotY = 0) {
    const bg = new THREE.Group();
    bg.position.set(x, tableH, z);
    bg.rotation.y = rotY;
    const box = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.085, 0.23, 2, 0.005), tissueBoxMat);
    box.position.y = 0.0425;
    box.castShadow = true;
    box.receiveShadow = true;
    bg.add(box);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.004, 0.11), plasticMat);
    slot.position.y = 0.085;
    bg.add(slot);
    const tissue = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.065, 6), tissuePaperMat);
    tissue.position.set(0, 0.108, 0.01);
    tissue.rotation.z = 0.22;
    bg.add(tissue);
    furnGroup.add(bg);
  }
  addTissueBox(-1.26, 0.72, 0.12);
  addTissueBox(-1.44, -1.95, -0.08);

  // White power strip with adapters & curved power cables along center of table
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xf0efeb, roughness: 0.38 });
  const powerStrip = new THREE.Mesh(new RoundedBoxGeometry(0.062, 0.026, 0.28, 2, 0.004), stripMat);
  powerStrip.position.set(-1.38, tableH + 0.013, 0.14);
  powerStrip.rotation.y = 0.08;
  powerStrip.castShadow = true;
  furnGroup.add(powerStrip);

  // Two black charger adapters plugged into power strip
  for (const dz of [-0.06, 0.05]) {
    const plug = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.038, 0.042, 2, 0.004), plasticMat);
    plug.position.set(-1.38, tableH + 0.04, 0.14 + dz);
    plug.castShadow = true;
    furnGroup.add(plug);
  }

  // Curved black power cables snaking from power strip toward the two pink laptops
  const cableCurves = [
    [
      new THREE.Vector3(-1.38, tableH + 0.022, 0.19),
      new THREE.Vector3(-1.46, tableH + 0.005, 0.42),
      new THREE.Vector3(-1.58, tableH + 0.005, 0.78),
      new THREE.Vector3(-1.66, tableH + 0.006, 0.96),
    ],
    [
      new THREE.Vector3(-1.38, tableH + 0.022, 0.08),
      new THREE.Vector3(-1.50, tableH + 0.005, 0.24),
      new THREE.Vector3(-1.62, tableH + 0.006, 0.44),
    ],
    [
      new THREE.Vector3(-1.38, tableH + 0.012, -0.02),
      new THREE.Vector3(-1.42, tableH + 0.005, -0.58),
      new THREE.Vector3(-1.48, tableH + 0.005, -1.18),
    ],
  ];
  for (const pts of cableCurves) {
    const c = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(c, 18, 0.0032, 6, false), plasticMat);
    furnGroup.add(cable);
  }

  // Notebook & white papers near the near end of the table
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.85 });
  const notebook = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.012, 0.24, 2, 0.002), paperMat);
  notebook.position.set(-1.86, tableH + 0.006, 1.48);
  notebook.rotation.y = 0.16;
  notebook.castShadow = true;
  furnGroup.add(notebook);

  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), blackTubeMat);
  pen.rotation.set(0, 0.4, Math.PI / 2);
  pen.position.set(-1.74, tableH + 0.004, 1.44);
  furnGroup.add(pen);

  // Smartphone + small black devices (mouse / USB hub)
  const phoneMat = new THREE.MeshPhysicalMaterial({ color: 0x16181c, roughness: 0.14, clearcoat: 0.9 });
  const phone = new THREE.Mesh(new RoundedBoxGeometry(0.072, 0.008, 0.148, 2, 0.002), phoneMat);
  phone.position.set(-1.46, tableH + 0.004, 1.24);
  phone.rotation.y = -0.35;
  phone.castShadow = true;
  furnGroup.add(phone);

  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), plasticMat);
  mouse.scale.set(0.85, 0.45, 1.35);
  mouse.position.set(-1.58, tableH + 0.011, 1.18);
  furnGroup.add(mouse);

  const usbHub = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.016, 0.11, 2, 0.003), plasticMat);
  usbHub.position.set(-1.38, tableH + 0.008, 0.48);
  usbHub.rotation.y = 0.25;
  furnGroup.add(usbHub);

  // =========================================================================
  // 3. EIGHT BLACK MESH CANTILEVER CHAIRS ALONG THE LONG TABLE
  // =========================================================================
  // 4 chairs on the LEFT side (between left wall and table, facing +X)
  const leftChairConfigs = [
    { x: -2.42, z: 0.80, rotY: Math.PI / 2, wideArms: true }, // Man's chair right in front of the 2 pink laptops!
    { x: -2.38, z: -0.18, rotY: Math.PI / 2 + 0.06 },
    { x: -2.38, z: -1.16, rotY: Math.PI / 2 - 0.05 },
    { x: -2.38, z: -2.14, rotY: Math.PI / 2 + 0.04 },
  ];
  for (const cfg of leftChairConfigs) {
    const ch = buildCantileverChair(chairMats, shadowTight, { wideArms: !!cfg.wideArms });
    ch.position.set(cfg.x, 0, cfg.z);
    ch.rotation.y = cfg.rotY;
    furnGroup.add(ch);
  }

  // 4 chairs on the RIGHT side of the long table (facing -X)
  const rightChairConfigs = [
    { x: -0.68, z: 0.88, rotY: -Math.PI / 2 + 0.12 },
    { x: -0.66, z: -0.10, rotY: -Math.PI / 2 - 0.06 },
    { x: -0.68, z: -1.08, rotY: -Math.PI / 2 + 0.05 },
    { x: -0.68, z: -2.06, rotY: -Math.PI / 2 - 0.08 },
  ];
  for (const cfg of rightChairConfigs) {
    const ch = buildCantileverChair(chairMats, shadowTight);
    ch.position.set(cfg.x, 0, cfg.z);
    ch.rotation.y = cfg.rotY;
    furnGroup.add(ch);
  }

  // =========================================================================
  // 4. ROUND LIGHT-WOOD TABLE + 4 LIGHT-GREY SHELL CHAIRS (Right Side)
  // =========================================================================
  const roundX = 2.15;
  const roundZ = -0.65;
  const roundR = 0.72;
  const roundH = 0.74;

  const roundTable = new THREE.Group();
  roundTable.position.set(roundX, 0, roundZ);
  furnGroup.add(roundTable);

  const roundTop = new THREE.Mesh(new THREE.CylinderGeometry(roundR, roundR, 0.032, 42), oakMat);
  roundTop.position.y = roundH - 0.016;
  roundTop.castShadow = true;
  roundTop.receiveShadow = true;
  roundTable.add(roundTop);

  // Splayed black metal/wood legs for round table
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const start = new THREE.Vector3(Math.cos(a) * 0.24, roundH - 0.03, Math.sin(a) * 0.24);
    const end = new THREE.Vector3(Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44);
    const d = end.clone().sub(start);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, d.length(), 12), blackTubeMat);
    leg.position.copy(start).addScaledVector(d, 0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.clone().normalize());
    leg.castShadow = true;
    roundTable.add(leg);
  }

  // Crossed support struts under round table
  for (let i = 0; i < 2; i++) {
    const a = (i / 2) * Math.PI + Math.PI / 4;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.66, 8), blackTubeMat);
    bar.rotation.set(0, a, Math.PI / 2);
    bar.position.y = 0.34;
    roundTable.add(bar);
  }

  const roundSh = new THREE.Mesh(
    new THREE.PlaneGeometry(roundR * 2.3, roundR * 2.3),
    new THREE.MeshBasicMaterial({ map: shadowSoft, transparent: true, opacity: 0.46, depthWrite: false })
  );
  roundSh.rotation.x = -Math.PI / 2;
  roundSh.position.y = 0.002;
  roundTable.add(roundSh);

  // 4 light-grey/white shell chairs arranged around the round table
  const shellAngles = [0.55, 2.15, 3.65, 5.25];
  for (const ang of shellAngles) {
    const dist = 0.88;
    const ch = buildShellChair(shellMat, blackTubeMat, shadowTight);
    ch.position.set(roundX + Math.cos(ang) * dist, 0, roundZ + Math.sin(ang) * dist);
    ch.lookAt(roundX, 0, roundZ);
    furnGroup.add(ch);
  }

  // Small round side table just behind the round table (visible in photo)
  const sideTable = new THREE.Group();
  sideTable.position.set(1.25, 0, -1.92);
  furnGroup.add(sideTable);
  const sideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.024, 28), oakMat);
  sideTop.position.y = 0.60;
  sideTop.castShadow = true;
  sideTable.add(sideTop);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.60, 8), blackTubeMat);
    sLeg.position.set(Math.cos(a) * 0.14, 0.30, Math.sin(a) * 0.14);
    sideTable.add(sLeg);
  }

  // =========================================================================
  // 5. POTTED GREEN PLANTS (Left Corner Near Window/Blind + Foreground Corners)
  // =========================================================================
  // Potted plant in left corner beside the window & white roller blind
  const cornerPlantLeft = buildPottedPlant({ potRadius: 0.15, potHeight: 0.26, scale: 1.08, leafCount: 28, potColor: 0x6b3e26 });
  cornerPlantLeft.position.set(-3.32, 0, 2.86);
  furnGroup.add(cornerPlantLeft);

  // Small potted plant in far back-left corner by the windows
  const farLeftPlant = buildPottedPlant({ potRadius: 0.13, potHeight: 0.22, scale: 0.82, leafCount: 20, potColor: 0x3b3e42 });
  farLeftPlant.position.set(-3.18, 0, -2.98);
  furnGroup.add(farLeftPlant);

  // Large leafy foreground plants (bottom-left and front-right corner beside entrance door)
  const fgLeftPlant = buildPottedPlant({ potRadius: 0.19, potHeight: 0.34, scale: 1.32, leafCount: 24, potColor: 0x34383d });
  fgLeftPlant.position.set(-2.55, 0, 3.05);
  furnGroup.add(fgLeftPlant);

  const fgRightPlant = buildPottedPlant({ potRadius: 0.19, potHeight: 0.34, scale: 1.36, leafCount: 26, potColor: 0x34383d });
  fgRightPlant.position.set(3.16, 0, 2.98);
  furnGroup.add(fgRightPlant);

  // Ensure all furniture, chairs, laptops, props & plants cast soft interior shadows
  furnGroup.traverse((obj) => {
    if (obj.isMesh && obj.material && !obj.material.isMeshBasicMaterial) {
      obj.castShadow = true;
    }
  });

  return { shadowTight };
}
