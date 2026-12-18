import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createWoodMaps,
  createCushionFabricMaps,
  createChairMeshMaps,
  createDeskLaminateMaps,
  createUmbrellaTexture,
  createContactShadowTexture,
} from './textures.js';

/**
 * Generates planar/box-projected UVs for loaded meshes (e.g. carved-arm.glb) that lack UVs,
 * so procedural wood grain textures render crisply instead of sampling a single pixel.
 */
function ensureBoxUVs(geometry, scale = 2.4) {
  if (geometry.attributes.uv) return;
  geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    if (nx >= ny && nx >= nz) {
      uv[i * 2] = z * scale;
      uv[i * 2 + 1] = y * scale;
    } else if (ny >= nx && ny >= nz) {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = z * scale;
    } else {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = y * scale;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Builds a softly crowned, tufted-feel upholstered cushion with subtle pillow rounding.
 */
function createCushionGeometry(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d, 28, 8, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    const nz = z / (d * 0.5);

    // Soft rounded corners + natural plush crown on top
    const edgeFalloff = (1 - Math.pow(Math.abs(nx), 4)) * (1 - Math.pow(Math.abs(nz), 4));
    const sideRound = 1 - 0.035 * (ny * ny);
    x *= sideRound;
    z *= sideRound;

    if (ny > 0) {
      // Gentle plush dome + slight natural center depression where people sit
      const crown = 0.022 * edgeFalloff;
      const sitDip = -0.008 * Math.exp(-(nx * nx * 2.5 + nz * nz * 2.5));
      y += (crown + sitDip) * ny;
    } else {
      y -= 0.005 * edgeFalloff * Math.abs(ny);
    }

    // Subtle fabric crease waves along front edge
    const ripple = Math.sin(nx * Math.PI * 5) * 0.0014 * (1 - Math.abs(ny));
    z += ripple;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a pleated, fluted folded umbrella canopy mesh with 8 organic fabric folds.
 */
function createPleatedUmbrellaGeometry(height = 0.86) {
  const radSegs = 64;
  const hSegs = 28;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= hSegs; iy++) {
    const v = iy / hSegs; // 0 = bottom (tip end), 1 = top (handle end)
    const y = (v - 0.5) * height;

    // Natural folded silhouette: slim near tip, slightly pinched at Velcro tie strap (v~0.48), fuller above
    const baseR =
      0.022 +
      0.032 * Math.pow(v, 0.72) -
      0.011 * Math.exp(-Math.pow((v - 0.48) / 0.10, 2)) +
      0.006 * Math.sin(v * Math.PI);

    // Pleat amplitude fades at tip and tight tie strap, opens out in fabric folds
    const pleatEnv = Math.sin(v * Math.PI) * (1 - 0.55 * Math.exp(-Math.pow((v - 0.48) / 0.09, 2)));

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const theta = u * Math.PI * 2;
      // 8 umbrella gore pleats + slight asymmetric organic twist
      const twist = (v - 0.5) * 0.28;
      const pleat = Math.cos(8 * (theta + twist));
      const subFold = Math.sin(16 * (theta + twist) + v * 4) * 0.25;
      const r = baseR + (0.0095 * pleat + 0.0022 * subFold) * pleatEnv;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, 1 - v);
    }
  }

  const row = radSegs + 1;
  for (let iy = 0; iy < hSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a subtly curved ergonomic backrest mesh panel.
 */
function createCurvedBackrestGeometry(w = 0.46, h = 0.52) {
  const geo = new THREE.PlaneGeometry(w, h, 20, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    // Gentle horizontal wrap + lumbar S-curve
    const wrapZ = 0.042 * (nx * nx);
    const lumbarZ = 0.022 * Math.exp(-Math.pow((ny + 0.28) / 0.48, 2));
    // Taper corners softly
    const taperX = 1 - 0.08 * Math.pow(Math.max(0, ny), 2);
    pos.setXYZ(i, x * taperX, y, wrapZ + lumbarZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a grounded soft radial contact shadow plane at y = 0.0022.
 */
function addContactShadow(parent, tex, x, z, w, d, opacity = 1.0, y = 0.0022) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function buildFurniture(scene, loader, onAsyncLoad, maxAnisotropy = 8) {
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'furnitureGroup';
  scene.add(furnitureGroup);

  const teakMaps = createWoodMaps('teak', maxAnisotropy);
  const cushionMaps = createCushionFabricMaps(maxAnisotropy);
  const chairMeshMaps = createChairMeshMaps(maxAnisotropy);
  const deskMaps = createDeskLaminateMaps(maxAnisotropy);
  const umbTex = createUmbrellaTexture(maxAnisotropy);
  const shadowSoft = createContactShadowTexture(0.42);
  const shadowTight = createContactShadowTexture(0.68);

  const woodMat = new THREE.MeshPhysicalMaterial({
    map: teakMaps.map,
    bumpMap: teakMaps.bumpMap,
    bumpScale: 0.006,
    roughnessMap: teakMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: 0.24,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.85,
  });

  const cushionMat = new THREE.MeshPhysicalMaterial({
    map: cushionMaps.map,
    bumpMap: cushionMaps.bumpMap,
    bumpScale: 0.005,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.38,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xe6e2da),
    envMapIntensity: 0.4,
  });

  const pipingMat = new THREE.MeshStandardMaterial({
    color: 0xb0aca4,
    roughness: 0.88,
  });

  const blackPolymerMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d22,
    roughness: 0.44,
    metalness: 0.08,
    envMapIntensity: 0.9,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x22252b,
    roughness: 0.30,
    metalness: 0.74,
    envMapIntensity: 1.25,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.4,
  });

  const meshBackMat = new THREE.MeshPhysicalMaterial({
    map: chairMeshMaps.map,
    bumpMap: chairMeshMaps.bumpMap,
    bumpScale: 0.006,
    roughness: 0.78,
    metalness: 0.05,
    sheen: 0.22,
    sheenColor: new THREE.Color(0x464a54),
    side: THREE.DoubleSide,
  });

  const deskMat = new THREE.MeshPhysicalMaterial({
    map: deskMaps.map,
    bumpMap: deskMaps.bumpMap,
    bumpScale: 0.003,
    roughnessMap: deskMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.14,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.85,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.035,
    metalness: 0.0,
    transmission: 0.92,
    ior: 1.52,
    thickness: 0.018,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    attenuationColor: new THREE.Color(0xb4dad4),
    attenuationDistance: 0.30,
    envMapIntensity: 1.65,
  });

  const glassEdgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c8c84,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.55,
    ior: 1.52,
    clearcoat: 1.0,
    envMapIntensity: 1.4,
  });

  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.68, metalness: 0.02 });

  // =========================================================================
  // 1. CARVED WOODEN ARMCHAIR / BENCH (Behind the seated man)
  // =========================================================================
  const bench = new THREE.Group();
  bench.position.set(0.47, 0, -1.05);
  bench.scale.x = 0.81;
  furnitureGroup.add(bench);

  // Apron frame (4 joined rails instead of a solid block)
  for (const sz of [-0.275, 0.275]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.095, 0.052, 3, 0.006), woodMat);
    rail.position.set(0, 0.425, sz);
    rail.castShadow = true;
    rail.receiveShadow = true;
    bench.add(rail);
  }
  for (const sx of [-0.635, 0.635]) {
    const sideRail = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.095, 0.56, 3, 0.006), woodMat);
    sideRail.position.set(sx, 0.425, 0);
    sideRail.castShadow = true;
    sideRail.receiveShadow = true;
    bench.add(sideRail);
  }
  // Recessed inner deck supporting the cushion
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.028, 0.52), woodMat);
  deck.position.set(0, 0.445, 0);
  deck.receiveShadow = true;
  bench.add(deck);

  // Plush crowned light-grey seat cushion with piped welt borders
  const benchCushion = new THREE.Mesh(createCushionGeometry(1.27, 0.112, 0.575), cushionMat);
  benchCushion.position.set(0, 0.514, 0.015);
  benchCushion.castShadow = true;
  benchCushion.receiveShadow = true;
  bench.add(benchCushion);

  // Tailored piped welt seams around cushion top & bottom perimeter
  for (const py of [0.565, 0.464]) {
    const pts = [
      new THREE.Vector3(-0.628, py, -0.268),
      new THREE.Vector3(0.628, py, -0.268),
      new THREE.Vector3(0.628, py, 0.296),
      new THREE.Vector3(-0.628, py, 0.296),
    ];
    for (let k = 0; k < 4; k++) {
      const a = pts[k];
      const b = pts[(k + 1) % 4];
      const seg = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, 0.0052, 8, false),
        pipingMat
      );
      bench.add(seg);
    }
  }

  // 4 Solid wooden legs with chamfered top, subtle taper & rubber glides
  const benchLegCoords = [
    [-0.635, -0.265],
    [0.635, -0.265],
    [-0.635, 0.265],
    [0.635, 0.265],
  ];
  for (const [lx, lz] of benchLegCoords) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.445, 0.068, 3, 0.006), woodMat);
    leg.position.set(lx, 0.228, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    bench.add(leg);

    const glide = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.008, 12), rubberMat);
    glide.position.set(lx, 0.004, lz);
    bench.add(glide);

    // Individual leg contact shadow in world space
    addContactShadow(furnitureGroup, shadowTight, 0.47 + lx * 0.81, -1.05 + lz, 0.19, 0.19, 0.72);
  }
  addContactShadow(furnitureGroup, shadowSoft, 0.47, -1.05, 1.38, 0.84, 0.78);

  // Backrest: sculpted top crest rail + lower rail + 3 vertical splats
  const crestRail = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.095, 0.052, 3, 0.008), woodMat);
  crestRail.position.set(0, 0.835, -0.275);
  crestRail.castShadow = true;
  crestRail.receiveShadow = true;
  bench.add(crestRail);

  const lowerBackRail = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.058, 0.044, 3, 0.006), woodMat);
  lowerBackRail.position.set(0, 0.56, -0.275);
  lowerBackRail.castShadow = true;
  bench.add(lowerBackRail);

  for (const sx of [-0.36, 0, 0.36]) {
    const splat = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.24, 0.03, 3, 0.005), woodMat);
    splat.position.set(sx, 0.70, -0.275);
    splat.castShadow = true;
    splat.receiveShadow = true;
    bench.add(splat);
  }

  // Carved side arms (loaded from assets/carved-arm.glb with generated box UVs!)
  loader.load('assets/carved-arm.glb', ({ scene: model }) => {
    model.traverse((m) => {
      if (m.isMesh) ensureBoxUVs(m.geometry, 2.2);
    });
    for (const x of [-0.65, 0.65]) {
      const part = model.clone();
      part.rotation.set(Math.PI / 2, -Math.PI / 2, 0, 'YXZ');
      part.position.x = x;
      part.traverse((m) => {
        if (m.isMesh) {
          m.material = woodMat;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      bench.add(part);
    }
    if (onAsyncLoad) onAsyncLoad();
  });

  // =========================================================================
  // 2. DARK SIDE TABLE WITH TEMPERED GLASS TOP (Right side)
  // =========================================================================
  const sideTable = new THREE.Group();
  sideTable.position.set(1.38, 0, -0.75);
  furnitureGroup.add(sideTable);

  // Upper metal perimeter frame
  for (const x of [-0.285, 0.285]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.032, 0.54, 2, 0.003), darkMetalMat);
    rail.position.set(x, 0.56, 0);
    rail.castShadow = true;
    sideTable.add(rail);
  }
  for (const z of [-0.255, 0.255]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.60, 0.032, 0.028, 2, 0.003), darkMetalMat);
    rail.position.set(0, 0.56, z);
    rail.castShadow = true;
    sideTable.add(rail);
  }
  // Lower H-stretcher braces for authentic architectural stability
  for (const x of [-0.28, 0.28]) {
    const s = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.018, 0.50, 2, 0.002), darkMetalMat);
    s.position.set(x, 0.14, 0);
    s.castShadow = true;
    sideTable.add(s);
  }
  const midBrace = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.018, 0.018, 2, 0.002), darkMetalMat);
  midBrace.position.set(0, 0.14, 0);
  midBrace.castShadow = true;
  sideTable.add(midBrace);

  // 4 Metal legs + rubber feet + silicone glass bumpers
  const stLegs = [
    [-0.28, -0.245],
    [0.28, -0.245],
    [-0.28, 0.245],
    [0.28, 0.245],
  ];
  for (const [lx, lz] of stLegs) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.556, 16), darkMetalMat);
    leg.position.set(lx, 0.282, lz);
    leg.castShadow = true;
    sideTable.add(leg);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.008, 12), rubberMat);
    foot.position.set(lx, 0.004, lz);
    sideTable.add(foot);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.004, 12),
      new THREE.MeshPhysicalMaterial({ color: 0xe6eeec, roughness: 0.2, transmission: 0.7 })
    );
    pad.position.set(lx, 0.577, lz);
    sideTable.add(pad);

    addContactShadow(furnitureGroup, shadowTight, 1.38 + lx, -0.75 + lz, 0.12, 0.12, 0.65);
  }
  addContactShadow(furnitureGroup, shadowSoft, 1.38, -0.75, 0.78, 0.72, 0.42);

  // Physical tempered glass tabletop + green-tinted bevelled edges
  const glassTop = new THREE.Mesh(new RoundedBoxGeometry(0.585, 0.014, 0.525, 3, 0.003), glassMat);
  glassTop.position.y = 0.586;
  sideTable.add(glassTop);

  // Subtle green glass rim accent strips for crisp edge visibility
  for (const sz of [-0.262, 0.262]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.582, 0.011, 0.003), glassEdgeMat);
    rim.position.set(0, 0.586, sz);
    sideTable.add(rim);
  }
  for (const sx of [-0.292, 0.292]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.011, 0.522), glassEdgeMat);
    rim.position.set(sx, 0.586, 0);
    sideTable.add(rim);
  }

  // Subtle realistic items resting on the far side of the glass table (adds rich glass reflection!)
  const notebook = new THREE.Mesh(
    new RoundedBoxGeometry(0.15, 0.018, 0.21, 2, 0.003),
    new THREE.MeshStandardMaterial({ color: 0x242834, roughness: 0.62 })
  );
  notebook.position.set(0.11, 0.602, -0.05);
  notebook.rotation.y = 0.14;
  notebook.castShadow = true;
  sideTable.add(notebook);

  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.004, 0.14, 10), chromeMat);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = -0.35;
  pen.position.set(0.08, 0.615, -0.04);
  sideTable.add(pen);

  // =========================================================================
  // 3. FOLDED BLUE-AND-WHITE "PHARMACY" UMBRELLA (Far right)
  // =========================================================================
  const umbrella = new THREE.Group();
  umbrella.position.set(1.026, 0.51, -0.57);
  umbrella.rotation.z = -0.115;
  umbrella.rotation.x = 0.06;
  furnitureGroup.add(umbrella);

  const umbMat = new THREE.MeshPhysicalMaterial({
    map: umbTex,
    roughness: 0.44,
    metalness: 0.02,
    sheen: 0.34,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xdce7f8),
  });

  const umbCanopy = new THREE.Mesh(createPleatedUmbrellaGeometry(0.86), umbMat);
  umbCanopy.rotation.y = -0.55; // Orient "PHARMACY" & blue/white panels clearly toward Photo Angle
  umbCanopy.castShadow = true;
  umbCanopy.receiveShadow = true;
  umbrella.add(umbCanopy);

  // Wrapped black tie-strap band around middle of folded canopy
  const tieStrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.037, 0.026, 24),
    new THREE.MeshStandardMaterial({ color: 0x162445, roughness: 0.65 })
  );
  tieStrap.position.y = -0.015;
  umbrella.add(tieStrap);

  // Top collar & curved black J-hook handle
  const umbCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.026, 0.035, 16), chromeMat);
  umbCollar.position.y = 0.435;
  umbrella.add(umbCollar);

  const handleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.075, 14), blackPolymerMat);
  handleShaft.position.y = 0.485;
  umbrella.add(handleShaft);

  const umbHandle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0105, 12, 22, Math.PI), blackPolymerMat);
  umbHandle.position.set(0.038, 0.522, 0);
  umbHandle.castShadow = true;
  umbrella.add(umbHandle);

  // Metal ferrule tip touching floor
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0055, 0.088, 12), darkMetalMat);
  ferrule.position.y = -0.47;
  ferrule.castShadow = true;
  umbrella.add(ferrule);

  addContactShadow(furnitureGroup, shadowTight, 0.968, -0.54, 0.14, 0.14, 0.65);

  // =========================================================================
  // 4. FLOOR CABLES & INLINE CONNECTOR (Right side, routed to wall socket!)
  // =========================================================================
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.48, metalness: 0.06 });

  // Main black power cord looping naturally on the floor behind bench leg & rising into back-wall plug!
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.70, 0.008, -0.82),
    new THREE.Vector3(0.84, 0.008, -0.90),
    new THREE.Vector3(0.96, 0.008, -0.96),
    new THREE.Vector3(0.92, 0.008, -1.10),
    new THREE.Vector3(1.12, 0.008, -1.24),
    new THREE.Vector3(1.36, 0.008, -1.56),
    new THREE.Vector3(1.44, 0.014, -1.94),
    new THREE.Vector3(1.445, 0.14, -1.976),
    new THREE.Vector3(1.445, 0.308, -1.978),
  ]);
  const mainCable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 64, 0.0068, 8, false), cableMat);
  mainCable.castShadow = true;
  furnitureGroup.add(mainCable);

  // Molded black inline plug/ferrite head lying on the tile right near the bench leg (matches photo!)
  const plugEnd = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.018, 0.022, 2, 0.004), cableMat);
  plugEnd.position.set(0.68, 0.009, -0.815);
  plugEnd.rotation.y = 0.42;
  plugEnd.castShadow = true;
  furnitureGroup.add(plugEnd);
  addContactShadow(furnitureGroup, shadowTight, 0.68, -0.815, 0.09, 0.06, 0.45);

  // Secondary thinner cord trailing cleanly along the right floor toward side table
  const auxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.76, 0.006, -0.96),
    new THREE.Vector3(0.98, 0.006, -1.04),
    new THREE.Vector3(1.24, 0.006, -0.98),
    new THREE.Vector3(1.46, 0.006, -0.92),
  ]);
  const auxCable = new THREE.Mesh(new THREE.TubeGeometry(auxCurve, 32, 0.0048, 8, false), cableMat);
  auxCable.castShadow = true;
  furnitureGroup.add(auxCable);

  // =========================================================================
  // 5. FOREGROUND OFFICE DESK (Dark matte tabletop visible bottom-right)
  // =========================================================================
  const desk = new THREE.Group();
  desk.position.set(0.65, 0, 1.16);
  desk.rotation.y = 0.065;
  furnitureGroup.add(desk);

  const deskTop = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.038, 0.72, 4, 0.005), deskMat);
  deskTop.position.y = 0.742;
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  desk.add(deskTop);

  // Recessed steel under-frame apron
  const apron = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.042, 0.58, 2, 0.003), darkMetalMat);
  apron.position.y = 0.704;
  apron.castShadow = true;
  desk.add(apron);

  // Cable grommet port on far corner of desk
  const grommet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.004, 20), blackPolymerMat);
  grommet.position.set(0.58, 0.761, -0.22);
  desk.add(grommet);

  // 4 Powder-coated square steel desk legs + adjustable leveling glides
  const deskLegCoords = [
    [-0.71, -0.29],
    [0.71, -0.29],
    [-0.71, 0.29],
    [0.71, 0.29],
  ];
  const cosD = Math.cos(0.065);
  const sinD = Math.sin(0.065);
  for (const [lx, lz] of deskLegCoords) {
    const dl = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.72, 0.048, 2, 0.004), darkMetalMat);
    dl.position.set(lx, 0.366, lz);
    dl.castShadow = true;
    dl.receiveShadow = true;
    desk.add(dl);

    const glide = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.01, 12), rubberMat);
    glide.position.set(lx, 0.005, lz);
    desk.add(glide);

    const wx = 0.65 + lx * cosD + lz * sinD;
    const wz = 1.16 - lx * sinD + lz * cosD;
    addContactShadow(furnitureGroup, shadowTight, wx, wz, 0.16, 0.16, 0.7);
  }
  addContactShadow(furnitureGroup, shadowSoft, 0.65, 1.16, 1.78, 0.96, 0.65);

  // =========================================================================
  // 6. BLACK ERGONOMIC OFFICE CHAIR (Mesh backrest + curved swept armrests)
  // =========================================================================
  const chair = new THREE.Group();
  chair.position.set(0, 0, -0.15);
  furnitureGroup.add(chair);

  // Telescopic pneumatic gas lift + chrome piston
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.22, 20), blackPolymerMat);
  shroud.position.y = 0.20;
  shroud.castShadow = true;
  chair.add(shroud);

  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 16), chromeMat);
  piston.position.y = 0.34;
  chair.add(piston);

  // Under-seat tilt control mechanism & height lever
  const mech = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.065, 0.22, 2, 0.006), darkMetalMat);
  mech.position.set(0, 0.40, -0.02);
  mech.castShadow = true;
  chair.add(mech);

  const leverRod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 8), darkMetalMat);
  leverRod.rotation.z = Math.PI / 2;
  leverRod.position.set(0.14, 0.39, 0.02);
  chair.add(leverRod);
  const leverPaddle = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.012, 0.032, 2, 0.003), blackPolymerMat);
  leverPaddle.position.set(0.24, 0.39, 0.02);
  chair.add(leverPaddle);

  // 5-Star sculpted nylon base with twin-wheel hooded casters grounded at y = 0
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.18;
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.035, 0.105, Math.sin(a) * 0.035),
      new THREE.Vector3(Math.cos(a) * 0.17, 0.095, Math.sin(a) * 0.17),
      new THREE.Vector3(Math.cos(a) * 0.30, 0.072, Math.sin(a) * 0.30),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 12, 0.018, 10, false), blackPolymerMat);
    arm.castShadow = true;
    chair.add(arm);

    const cx = Math.cos(a) * 0.30;
    const cz = Math.sin(a) * 0.30;

    // Caster stem + hood + twin wheels touching y = 0
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.036, 8), chromeMat);
    stem.position.set(cx, 0.052, cz);
    chair.add(stem);

    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.038, 12, 1, false, 0, Math.PI),
      blackPolymerMat
    );
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = -a;
    hood.position.set(cx, 0.032, cz);
    chair.add(hood);

    for (const side of [-0.016, 0.016]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.013, 14), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.rotation.y = -a;
      wheel.position.set(cx - Math.sin(a) * side, 0.026, cz + Math.cos(a) * side);
      wheel.castShadow = true;
      chair.add(wheel);
    }

    addContactShadow(furnitureGroup, shadowTight, cx, -0.15 + cz, 0.12, 0.12, 0.62);
  }
  addContactShadow(furnitureGroup, shadowSoft, 0, -0.12, 1.05, 1.05, 0.72);

  // Molded ergonomic seat pan (under-shell + woven fabric cushion)
  const seatShell = new THREE.Mesh(new RoundedBoxGeometry(0.51, 0.032, 0.49, 4, 0.01), blackPolymerMat);
  seatShell.position.set(0, 0.436, 0.01);
  seatShell.castShadow = true;
  chair.add(seatShell);

  const seatCushion = new THREE.Mesh(createCushionGeometry(0.50, 0.068, 0.485), meshBackMat);
  seatCushion.position.set(0, 0.478, 0.015);
  seatCushion.castShadow = true;
  seatCushion.receiveShadow = true;
  chair.add(seatCushion);

  // Rear spine bar connecting under-seat to curved backrest
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.41, -0.08),
    new THREE.Vector3(0, 0.42, -0.26),
    new THREE.Vector3(0, 0.56, -0.285),
    new THREE.Vector3(0, 0.76, -0.292),
  ]);
  const spine = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 20, 0.022, 10, false), blackPolymerMat);
  spine.castShadow = true;
  chair.add(spine);

  // Contoured curved mesh backrest + perimeter ergonomic polymer frame + lumbar support
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.795, -0.255);
  backGroup.rotation.x = -0.09;
  chair.add(backGroup);

  const meshPanel = new THREE.Mesh(createCurvedBackrestGeometry(0.455, 0.535), meshBackMat);
  meshPanel.castShadow = true;
  meshPanel.receiveShadow = true;
  backGroup.add(meshPanel);

  // Sculpted outer backrest frame loop
  const framePts = [
    new THREE.Vector3(-0.23, -0.265, 0.042),
    new THREE.Vector3(-0.245, -0.02, 0.048),
    new THREE.Vector3(-0.215, 0.255, 0.040),
    new THREE.Vector3(0, 0.282, 0.002),
    new THREE.Vector3(0.215, 0.255, 0.040),
    new THREE.Vector3(0.245, -0.02, 0.048),
    new THREE.Vector3(0.23, -0.265, 0.042),
    new THREE.Vector3(0, -0.275, 0.008),
  ];
  const frameLoop = new THREE.CatmullRomCurve3(framePts, true, 'catmullrom', 0.35);
  const backFrame = new THREE.Mesh(new THREE.TubeGeometry(frameLoop, 48, 0.017, 10, true), blackPolymerMat);
  backFrame.castShadow = true;
  backGroup.add(backFrame);

  // Horizontal lumbar support bar behind mesh
  const lumbarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.225, -0.08, 0.036),
    new THREE.Vector3(0, -0.08, -0.008),
    new THREE.Vector3(0.225, -0.08, 0.036),
  ]);
  const lumbar = new THREE.Mesh(new THREE.TubeGeometry(lumbarCurve, 18, 0.014, 10, false), blackPolymerMat);
  backGroup.add(lumbar);

  // Distinctive thick curved ergonomic armrests (visible left & right in the reference photo!)
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.23, 0.44, -0.06),
      new THREE.Vector3(side * 0.305, 0.50, -0.10),
      new THREE.Vector3(side * 0.325, 0.64, -0.06),
      new THREE.Vector3(side * 0.328, 0.695, 0.04),
      new THREE.Vector3(side * 0.322, 0.675, 0.16),
      new THREE.Vector3(side * 0.308, 0.58, 0.22),
      new THREE.Vector3(side * 0.255, 0.46, 0.15),
    ]);
    const armLoop = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 32, 0.023, 12, false), blackPolymerMat);
    armLoop.scale.set(0.85, 1.0, 1.12);
    armLoop.castShadow = true;
    armLoop.receiveShadow = true;
    chair.add(armLoop);

    // Subtle contoured armrest top pad
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.054, 0.022, 0.24, 3, 0.009), blackPolymerMat);
    pad.position.set(side * 0.28, 0.706, 0.045);
    pad.castShadow = true;
    chair.add(pad);
  }

  return {
    furnitureGroup,
    shadowTight,
    shadowSoft,
  };
}
