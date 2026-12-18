import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createPlasterMaps,
  createFloorTileMaps,
  createWoodMaps,
  createLinearAOTexture,
} from './textures.js';

export const ROOM_DIMS = { w: 4.6, d: 4.0, h: 2.75 };

function makeDiffuserTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 128, 22, 256, 128, 260);
  g.addColorStop(0, '#fffdf8');
  g.addColorStop(0.55, '#fff6e4');
  g.addColorStop(0.88, '#eadec8');
  g.addColorStop(1, '#cfc2ac');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle micro-prismatic LED diffuser grid
  ctx.strokeStyle = 'rgba(180,165,140,0.09)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFramedArtTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2ede4';
  ctx.fillRect(0, 0, 512, 640);

  // Subtle architectural line-art / muted mid-century office print
  ctx.fillStyle = '#ddd4c5';
  ctx.fillRect(46, 52, 420, 536);
  ctx.fillStyle = '#c2b29c';
  ctx.beginPath();
  ctx.arc(256, 250, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3c4558';
  ctx.fillRect(110, 340, 292, 168);
  ctx.fillStyle = '#8b6c4c';
  ctx.fillRect(150, 210, 88, 210);
  ctx.strokeStyle = '#f2ede4';
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 52, 420, 536);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Extruded architectural skirting profile (base plinth + cove step + bullnose top lip).
 */
function makeSkirtingMesh(length, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.019, 0);
  shape.lineTo(0.019, 0.072);
  shape.quadraticCurveTo(0.019, 0.084, 0.013, 0.090);
  shape.lineTo(0.011, 0.098);
  shape.quadraticCurveTo(0.008, 0.106, 0, 0.106);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 6,
  });
  // Center along Z, then rotate so extrusion runs along local X and profile faces +Z
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();

  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Extruded ceiling cornice cove strip.
 */
function makeCorniceMesh(length, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.042, 0);
  shape.lineTo(0.042, -0.012);
  shape.quadraticCurveTo(0.022, -0.018, 0.014, -0.036);
  shape.lineTo(0, -0.044);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 6,
  });
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/**
 * Builds a realistic twin wall power socket with switches and optional plugged-in cable plug.
 */
function buildWallSocket(withPlug = false) {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf1eee9, roughness: 0.32, metalness: 0.04 });
  const recessMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.85 });
  const redAccent = new THREE.MeshStandardMaterial({ color: 0xb93c2d, roughness: 0.4 });
  const plugMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.45, metalness: 0.06 });

  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.146, 0.086, 0.012, 3, 0.003), plateMat);
  plate.position.z = 0.006;
  plate.castShadow = true;
  plate.receiveShadow = true;
  g.add(plate);

  // Subtle wall contact shadow frame behind plate
  const backShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x1f1913, transparent: true, opacity: 0.22, depthWrite: false })
  );
  backShadow.position.set(0, -0.003, 0.0008);
  g.add(backShadow);

  for (const sx of [-0.035, 0.035]) {
    // 3-pin socket slots
    const earth = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.010, 0.002), recessMat);
    earth.position.set(sx, 0.014, 0.0122);
    g.add(earth);
    for (const dx of [-0.011, 0.011]) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0045, 0.002), recessMat);
      slot.position.set(sx + dx, -0.006, 0.0122);
      g.add(slot);
    }
    // Rocker switch
    const sw = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.022, 0.006, 2, 0.001), plateMat);
    sw.position.set(sx + (sx < 0 ? -0.026 : 0.026), 0.006, 0.013);
    sw.rotation.x = -0.18;
    g.add(sw);
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.003, 0.002), redAccent);
    dot.position.set(sx + (sx < 0 ? -0.026 : 0.026), 0.014, 0.0155);
    g.add(dot);
  }

  if (withPlug) {
    // Molded black power plug inserted into the left outlet
    const plugBody = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.048, 0.026, 3, 0.004), plugMat);
    plugBody.position.set(-0.035, 0.003, 0.024);
    plugBody.castShadow = true;
    g.add(plugBody);
    const strain = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.005, 0.028, 10), plugMat);
    strain.position.set(-0.035, -0.032, 0.022);
    g.add(strain);
  }
  return g;
}

/**
 * Builds a crisp 2-gang light switch beside the office door.
 */
function buildLightSwitch() {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.34, metalness: 0.04 });
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.086, 0.086, 0.011, 3, 0.003), plateMat);
  plate.position.z = 0.0055;
  plate.castShadow = true;
  plate.receiveShadow = true;
  g.add(plate);

  for (const sx of [-0.014, 0.014]) {
    const rocker = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.036, 0.008, 2, 0.0015), plateMat);
    rocker.position.set(sx, 0, 0.012);
    rocker.rotation.x = 0.16;
    g.add(rocker);
  }
  return g;
}

/**
 * Builds an authentic office door assembly: architrave trim, recessed jamb, dark shadow gap,
 * panelled wood leaf, brushed stainless lever handle, hinges, kickplate, and threshold.
 */
function buildOfficeDoor(doorWoodMaps) {
  const g = new THREE.Group();
  const doorW = 0.86;
  const doorH = 2.06;
  const leafT = 0.042;

  const doorMat = new THREE.MeshPhysicalMaterial({
    map: doorWoodMaps.map,
    bumpMap: doorWoodMaps.bumpMap,
    bumpScale: 0.006,
    roughnessMap: doorWoodMaps.roughnessMap,
    roughness: 1.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8cec0,
    roughness: 0.52,
    clearcoat: 0.12,
    clearcoatRoughness: 0.5,
  });
  const shadowGapMat = new THREE.MeshBasicMaterial({ color: 0x120f0c });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd2d6dc, roughness: 0.24, metalness: 0.88 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x383a3e, roughness: 0.35, metalness: 0.78 });

  // Outer architrave casing (left, right, top)
  const casingW = 0.068;
  const casingD = 0.022;
  for (const sx of [-1, 1]) {
    const jambTrim = new THREE.Mesh(
      new RoundedBoxGeometry(casingD, doorH + casingW, casingW, 2, 0.003),
      trimMat
    );
    jambTrim.position.set(casingD / 2, (doorH + casingW) / 2, sx * (doorW / 2 + casingW / 2 + 0.008));
    jambTrim.castShadow = true;
    jambTrim.receiveShadow = true;
    g.add(jambTrim);
  }
  const headerTrim = new THREE.Mesh(
    new RoundedBoxGeometry(casingD, casingW, doorW + casingW * 2 + 0.016, 2, 0.003),
    trimMat
  );
  headerTrim.position.set(casingD / 2, doorH + casingW / 2 + 0.008, 0);
  headerTrim.castShadow = true;
  headerTrim.receiveShadow = true;
  g.add(headerTrim);

  // Dark shadow reveal lining behind/around door leaf
  const gapBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, doorH + 0.014, doorW + 0.016),
    shadowGapMat
  );
  gapBack.position.set(0.005, (doorH + 0.014) / 2, 0);
  g.add(gapBack);

  // Door leaf (inset slightly for real depth & shadow gap)
  const leaf = new THREE.Mesh(
    new RoundedBoxGeometry(leafT, doorH - 0.006, doorW - 0.006, 3, 0.003),
    doorMat
  );
  leaf.position.set(leafT / 2 + 0.004, (doorH - 0.006) / 2 + 0.005, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  g.add(leaf);

  // Architectural recessed bevelled panels (upper tall panel + lower panel)
  const panelFrameMat = new THREE.MeshPhysicalMaterial({
    map: doorWoodMaps.map,
    bumpMap: doorWoodMaps.bumpMap,
    bumpScale: 0.005,
    color: 0xd9cebe,
    roughness: 0.56,
    clearcoat: 0.14,
  });
  for (const [py, ph] of [[1.42, 0.86], [0.56, 0.54]]) {
    const pw = 0.58;
    const groove = new THREE.Mesh(new THREE.BoxGeometry(0.004, ph + 0.02, pw + 0.02), shadowGapMat);
    groove.position.set(leafT + 0.0045, py, 0);
    g.add(groove);
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.008, ph, pw, 2, 0.002), panelFrameMat);
    panel.position.set(leafT + 0.0055, py, 0);
    panel.receiveShadow = true;
    g.add(panel);
  }

  // Brushed stainless kickplate along bottom of door
  const kick = new THREE.Mesh(new RoundedBoxGeometry(0.003, 0.18, doorW - 0.03, 2, 0.001), steelMat);
  kick.position.set(leafT + 0.005, 0.10, 0);
  kick.receiveShadow = true;
  g.add(kick);

  // Brushed aluminum floor threshold strip
  const thresh = new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.007, doorW + 0.01, 2, 0.002), steelMat);
  thresh.position.set(0.028, 0.0035, 0);
  thresh.receiveShadow = true;
  g.add(thresh);

  // 3 Barrel hinges on far side (-Z)
  for (const hy of [0.34, 1.05, 1.76]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.088, 12), darkSteelMat);
    hinge.position.set(leafT + 0.006, hy, -doorW / 2 + 0.002);
    g.add(hinge);
  }

  // Brushed stainless lever handle on rose + keyhole escutcheon (latch side +Z)
  const handleZ = doorW / 2 - 0.082;
  const handleY = 0.99;
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.029, 0.009, 24), steelMat);
  rose.rotation.z = Math.PI / 2;
  rose.position.set(leafT + 0.008, handleY, handleZ);
  g.add(rose);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.044, 16), steelMat);
  neck.rotation.z = Math.PI / 2;
  neck.position.set(leafT + 0.03, handleY, handleZ);
  g.add(neck);

  // Ergonomic curved lever bar pointing away from jamb (-Z)
  const leverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(leafT + 0.052, handleY, handleZ),
    new THREE.Vector3(leafT + 0.054, handleY, handleZ - 0.055),
    new THREE.Vector3(leafT + 0.048, handleY, handleZ - 0.118),
  ]);
  const lever = new THREE.Mesh(new THREE.TubeGeometry(leverCurve, 16, 0.0085, 12, false), steelMat);
  lever.castShadow = true;
  g.add(lever);

  // Keyhole escutcheon below rose
  const esc = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.008, 20), steelMat);
  esc.rotation.z = Math.PI / 2;
  esc.position.set(leafT + 0.0075, handleY - 0.072, handleZ);
  g.add(esc);
  const keyhole = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.015, 0.005), shadowGapMat);
  keyhole.position.set(leafT + 0.012, handleY - 0.072, handleZ);
  g.add(keyhole);

  return g;
}

/**
 * Builds the entire closed, architecturally detailed room shell.
 */
export function buildRoom(scene, maxAnisotropy = 8) {
  const { w: roomW, d: roomD, h: roomH } = ROOM_DIMS;
  const roomGroup = new THREE.Group();
  roomGroup.name = 'roomGroup';
  scene.add(roomGroup);

  const plasterMaps = createPlasterMaps(maxAnisotropy);
  const floorMaps = createFloorTileMaps(maxAnisotropy);
  const skirtingMaps = createWoodMaps('skirting', maxAnisotropy);
  const doorWoodMaps = createWoodMaps('door', maxAnisotropy);
  const linearAO = createLinearAOTexture(0.24);
  const cornerAO = createLinearAOTexture(0.18);

  const wallMat = new THREE.MeshStandardMaterial({
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.0045,
    roughnessMap: plasterMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.42,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.003,
    color: 0xf7f4ee,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const floorMat = new THREE.MeshPhysicalMaterial({
    map: floorMaps.map,
    bumpMap: floorMaps.bumpMap,
    bumpScale: 0.009,
    roughnessMap: floorMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.58,
    clearcoatRoughness: 0.14,
    reflectivity: 0.72,
    envMapIntensity: 1.15,
  });

  const skirtingMat = new THREE.MeshPhysicalMaterial({
    map: skirtingMaps.map,
    bumpMap: skirtingMaps.bumpMap,
    bumpScale: 0.005,
    roughnessMap: skirtingMaps.roughnessMap,
    roughness: 1.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.4,
  });

  const corniceMat = new THREE.MeshStandardMaterial({
    color: 0xf1ece3,
    roughness: 0.78,
    metalness: 0.0,
  });

  // Floor
  const floorGeo = new THREE.PlaneGeometry(roomW, roomD);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Exterior translucent floor underside + outline
  const floorShell = new THREE.Mesh(
    floorGeo,
    new THREE.MeshBasicMaterial({ color: 0x9b948a, side: THREE.BackSide, transparent: true, opacity: 0.18, depthWrite: false })
  );
  floor.add(floorShell);
  floor.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(floorGeo),
      new THREE.LineBasicMaterial({ color: 0x8a867d, transparent: true, opacity: 0.45 })
    )
  );

  // Walls helper (opaque inside, subtle architectural cutaway shell from outside)
  function addWall(w, h, x, y, z, ry, { skipDoorZone = false } = {}) {
    const geo = new THREE.PlaneGeometry(w, h);
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    roomGroup.add(m);

    const shell = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0xc2bbb1,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.075,
        depthWrite: false,
      })
    );
    m.add(shell);

    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x8a867d, transparent: true, opacity: 0.42 })
    );
    m.add(outline);

    // Subtle wall-floor AO strip (above skirting) & wall-ceiling AO strip
    const floorAO = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.34),
      new THREE.MeshBasicMaterial({ map: linearAO, transparent: true, depthWrite: false })
    );
    floorAO.position.set(0, -h / 2 + 0.17, 0.002);
    m.add(floorAO);

    const ceilAO = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.28),
      new THREE.MeshBasicMaterial({ map: linearAO, transparent: true, depthWrite: false })
    );
    ceilAO.rotation.z = Math.PI;
    ceilAO.position.set(0, h / 2 - 0.14, 0.002);
    m.add(ceilAO);

    // Subtle vertical corner AO on left & right ends of each wall
    for (const side of [-1, 1]) {
      const cAO = new THREE.Mesh(
        new THREE.PlaneGeometry(h, 0.26),
        new THREE.MeshBasicMaterial({ map: cornerAO, transparent: true, depthWrite: false })
      );
      cAO.rotation.z = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      cAO.position.set(side * (w / 2 - 0.13), 0, 0.0022);
      m.add(cAO);
    }

    // Profiled skirting board
    if (skipDoorZone) {
      // Door on left wall centered at world z = 0.85, opening width ~1.01m -> wall local x is -z!
      // Wall at (-roomW/2, h/2, 0) rotated +PI/2 around Y: local +X maps to world -Z!
      // World z = 0.85 => local x = -0.85. Door architrave covers local x in [-1.36, -0.34].
      const seg1Len = 0.64; // local x: -2.0 to -1.36
      const sk1 = makeSkirtingMesh(seg1Len, skirtingMat);
      sk1.position.set(-2.0 + seg1Len / 2, -h / 2, 0.001);
      m.add(sk1);

      const seg2Len = 2.34; // local x: -0.34 to +2.0
      const sk2 = makeSkirtingMesh(seg2Len, skirtingMat);
      sk2.position.set(-0.34 + seg2Len / 2, -h / 2, 0.001);
      m.add(sk2);
    } else {
      const sk = makeSkirtingMesh(w, skirtingMat);
      sk.position.set(0, -h / 2, 0.001);
      m.add(sk);
    }

    return m;
  }

  addWall(roomW, roomH, 0, roomH / 2, -roomD / 2, 0); // Back wall
  addWall(roomW, roomH, 0, roomH / 2, roomD / 2, Math.PI); // Front wall
  addWall(roomD, roomH, -roomW / 2, roomH / 2, 0, Math.PI / 2, { skipDoorZone: true }); // Left wall
  addWall(roomD, roomH, roomW / 2, roomH / 2, 0, -Math.PI / 2); // Right wall

  // --- Ceiling Group (toggled by Ceiling switch & Top-Down view) ---
  const ceilingGroup = new THREE.Group();
  roomGroup.add(ceilingGroup);

  const ceilGeo = new THREE.PlaneGeometry(roomW, roomD);
  const ceiling = new THREE.Mesh(ceilGeo, ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomH;
  ceiling.receiveShadow = true;
  ceilingGroup.add(ceiling);

  const ceilShell = new THREE.Mesh(
    ceilGeo,
    new THREE.MeshBasicMaterial({ color: 0xc8c2b9, side: THREE.BackSide, transparent: true, opacity: 0.06, depthWrite: false })
  );
  ceiling.add(ceilShell);
  ceiling.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(ceilGeo),
      new THREE.LineBasicMaterial({ color: 0x8a867d, transparent: true, opacity: 0.35 })
    )
  );

  // Perimeter ceiling cornice moulding
  const corniceConfigs = [
    [roomW, 0, roomH, -roomD / 2, 0],
    [roomW, 0, roomH, roomD / 2, Math.PI],
    [roomD, -roomW / 2, roomH, 0, Math.PI / 2],
    [roomD, roomW / 2, roomH, 0, -Math.PI / 2],
  ];
  for (const [len, cx, cy, cz, ry] of corniceConfigs) {
    const cor = makeCorniceMesh(len, corniceMat);
    cor.position.set(cx, cy, cz);
    cor.rotation.y = ry;
    ceilingGroup.add(cor);
  }

  // Main Recessed LED Ceiling Light Fitting (aluminum bezel + dark reveal + opal diffuser)
  const fixture = new THREE.Group();
  fixture.position.set(0.02, roomH, 0.08);
  ceilingGroup.add(fixture);

  const alumMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.28, metalness: 0.82 });
  const recessHousingMat = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.72 });
  const diffuserTex = makeDiffuserTexture();
  const diffuserMat = new THREE.MeshStandardMaterial({
    map: diffuserTex,
    color: 0xffffff,
    emissive: 0xfff3dc,
    emissiveMap: diffuserTex,
    emissiveIntensity: 1.55,
    roughness: 0.26,
  });

  const fw = 1.18;
  const fd = 0.58;
  const frameT = 0.036;
  const frameH = 0.024;
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new RoundedBoxGeometry(fw + frameT * 2, frameH, frameT, 2, 0.003), alumMat);
    bar.position.set(0, -frameH / 2, sz * (fd / 2 + frameT / 2));
    fixture.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new RoundedBoxGeometry(frameT, frameH, fd, 2, 0.003), alumMat);
    bar.position.set(sx * (fw / 2 + frameT / 2), -frameH / 2, 0);
    fixture.add(bar);
  }
  const innerRecess = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.012, fd), recessHousingMat);
  innerRecess.position.y = -0.008;
  fixture.add(innerRecess);

  const diffuser = new THREE.Mesh(new THREE.PlaneGeometry(fw - 0.016, fd - 0.016), diffuserMat);
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.y = -0.0145;
  fixture.add(diffuser);

  // Soft warm ceiling light halo wash around the LED fixture
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 256;
  const gctx = glowCanvas.getContext('2d');
  const gGrad = gctx.createRadialGradient(128, 128, 20, 128, 128, 128);
  gGrad.addColorStop(0, 'rgba(255,244,220,0.42)');
  gGrad.addColorStop(0.5, 'rgba(255,240,210,0.14)');
  gGrad.addColorStop(1, 'rgba(255,240,210,0)');
  gctx.fillStyle = gGrad;
  gctx.fillRect(0, 0, 256, 256);
  const ceilingGlowMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(glowCanvas),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ceilingGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9), ceilingGlowMat);
  ceilingGlow.rotation.x = Math.PI / 2;
  ceilingGlow.position.set(0.02, roomH - 0.003, 0.08);
  ceilingGroup.add(ceilingGlow);

  // Secondary Recessed Downlight Canister near doorway
  const downlight = new THREE.Group();
  downlight.position.set(-1.35, roomH, 0.95);
  const dlRim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 10, 24), alumMat);
  dlRim.rotation.x = Math.PI / 2;
  dlRim.position.y = -0.005;
  downlight.add(dlRim);
  const dlLens = new THREE.Mesh(new THREE.CircleGeometry(0.064, 20), diffuserMat);
  dlLens.rotation.x = Math.PI / 2;
  dlLens.position.y = -0.011;
  downlight.add(dlLens);
  ceilingGroup.add(downlight);

  // --- Office Door on Left Wall ---
  const door = buildOfficeDoor(doorWoodMaps);
  door.position.set(-roomW / 2, 0, 0.85);
  roomGroup.add(door);

  // --- Light Switch beside Door ---
  const lightSwitch = buildLightSwitch();
  lightSwitch.position.set(-roomW / 2, 1.18, 0.22);
  lightSwitch.rotation.y = Math.PI / 2;
  roomGroup.add(lightSwitch);

  // --- Wall Power Sockets (Back Wall with inserted cable plug + Right Wall) ---
  const backSocket = buildWallSocket(true);
  backSocket.position.set(1.48, 0.34, -roomD / 2);
  roomGroup.add(backSocket);

  const rightSocket = buildWallSocket(false);
  rightSocket.position.set(roomW / 2, 0.34, -0.25);
  rightSocket.rotation.y = -Math.PI / 2;
  roomGroup.add(rightSocket);

  // --- Framed Office Art Print on Left Wall (away from Photo Angle crop) ---
  const frameGroup = new THREE.Group();
  frameGroup.position.set(-roomW / 2 + 0.016, 1.56, -0.92);
  frameGroup.rotation.y = Math.PI / 2;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.42, metalness: 0.15 });
  const frameOuter = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.68, 0.024, 2, 0.003), frameMat);
  frameOuter.castShadow = true;
  frameGroup.add(frameOuter);
  const artMat = new THREE.MeshPhysicalMaterial({
    map: makeFramedArtTexture(),
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
  const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.63), artMat);
  artPlane.position.z = 0.013;
  frameGroup.add(artPlane);
  roomGroup.add(frameGroup);

  // --- Hanging white beaded pull-cord loop near upper right wall (visible in reference photo) ---
  const beadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.12, 1.38, -0.78),
    new THREE.Vector3(1.10, 1.15, -0.77),
    new THREE.Vector3(1.125, 0.99, -0.77),
    new THREE.Vector3(1.155, 1.14, -0.78),
    new THREE.Vector3(1.14, 1.38, -0.78),
  ]);
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.36 });
  const beadCord = new THREE.Mesh(new THREE.TubeGeometry(beadCurve, 32, 0.0022, 6, false), beadMat);
  roomGroup.add(beadCord);

  return {
    roomGroup,
    ceilingGroup,
    diffuserMat,
    ceilingGlowMat,
  };
}
