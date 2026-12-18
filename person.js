import * as THREE from 'three';

const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function addMesh(group, geometry, mat) {
  const m = new THREE.Mesh(geometry, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

// Deterministic hash for repeatable organic hair/fabric variation
function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ---------------------------------------------------------------------------
// Catmull-Clark Subdivision (supports open boundaries cleanly)
// ---------------------------------------------------------------------------
function subdivideCatmullClark(verts, quads, iterations = 3) {
  let V = verts.map((p) => p.clone());
  let F = quads.map((q) => q.slice());

  for (let iter = 0; iter < iterations; iter++) {
    const facePoints = F.map((q) => {
      const c = new THREE.Vector3();
      for (const vi of q) c.add(V[vi]);
      return c.multiplyScalar(1 / q.length);
    });

    const edgeMap = new Map();
    const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    const vFaces = Array.from({ length: V.length }, () => []);
    const vEdges = Array.from({ length: V.length }, () => new Set());

    F.forEach((q, fi) => {
      for (let k = 0; k < q.length; k++) {
        const a = q[k];
        const b = q[(k + 1) % q.length];
        vFaces[a].push(fi);
        const key = edgeKey(a, b);
        if (!edgeMap.has(key)) {
          edgeMap.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [], epIdx: -1 });
        }
        edgeMap.get(key).faces.push(fi);
        vEdges[a].add(key);
        vEdges[b].add(key);
      }
    });

    const newV = [];
    // 1. Updated original vertices
    for (let vi = 0; vi < V.length; vi++) {
      const incidentKeys = Array.from(vEdges[vi]);
      const boundaryNeighbors = [];
      for (const key of incidentKeys) {
        const e = edgeMap.get(key);
        if (e.faces.length === 1) {
          boundaryNeighbors.push(e.a === vi ? e.b : e.a);
        }
      }

      if (boundaryNeighbors.length === 2) {
        const p = V[vi].clone().multiplyScalar(0.75);
        p.addScaledVector(V[boundaryNeighbors[0]], 0.125);
        p.addScaledVector(V[boundaryNeighbors[1]], 0.125);
        newV.push(p);
      } else if (boundaryNeighbors.length > 0) {
        newV.push(V[vi].clone());
      } else {
        const n = vFaces[vi].length;
        if (n === 0) {
          newV.push(V[vi].clone());
          continue;
        }
        const fAvg = new THREE.Vector3();
        for (const fi of vFaces[vi]) fAvg.add(facePoints[fi]);
        fAvg.multiplyScalar(1 / n);

        const rAvg = new THREE.Vector3();
        for (const key of incidentKeys) {
          const e = edgeMap.get(key);
          rAvg.add(V[e.a]).add(V[e.b]).multiplyScalar(1);
        }
        rAvg.multiplyScalar(0.5 / incidentKeys.length);

        const p = new THREE.Vector3()
          .addScaledVector(fAvg, 1 / n)
          .addScaledVector(rAvg, 2 / n)
          .addScaledVector(V[vi], (n - 3) / n);
        newV.push(p);
      }
    }

    // 2. Face points
    const fpBase = newV.length;
    for (const fp of facePoints) newV.push(fp);

    // 3. Edge points
    for (const e of edgeMap.values()) {
      e.epIdx = newV.length;
      if (e.faces.length === 2) {
        const ep = V[e.a]
          .clone()
          .add(V[e.b])
          .add(facePoints[e.faces[0]])
          .add(facePoints[e.faces[1]])
          .multiplyScalar(0.25);
        newV.push(ep);
      } else {
        const ep = V[e.a].clone().add(V[e.b]).multiplyScalar(0.5);
        newV.push(ep);
      }
    }

    // 4. Rebuild subdivided quads
    const newF = [];
    F.forEach((q, fi) => {
      const fpi = fpBase + fi;
      const m = q.length;
      for (let k = 0; k < m; k++) {
        const vCurr = q[k];
        const vNext = q[(k + 1) % m];
        const vPrev = q[(k - 1 + m) % m];
        const epNext = edgeMap.get(edgeKey(vCurr, vNext)).epIdx;
        const epPrev = edgeMap.get(edgeKey(vPrev, vCurr)).epIdx;
        newF.push([vCurr, epNext, fpi, epPrev]);
      }
    });

    V = newV;
    F = newF;
  }

  const positions = new Float32Array(V.length * 3);
  for (let i = 0; i < V.length; i++) {
    positions[i * 3] = V[i].x;
    positions[i * 3 + 1] = V[i].y;
    positions[i * 3 + 2] = V[i].z;
  }
  const indices = new Uint32Array(F.length * 6);
  for (let i = 0; i < F.length; i++) {
    const [a, b, c, d] = F[i];
    indices[i * 6] = a;
    indices[i * 6 + 1] = b;
    indices[i * 6 + 2] = c;
    indices[i * 6 + 3] = a;
    indices[i * 6 + 4] = c;
    indices[i * 6 + 5] = d;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();
  return geom;
}

// Smooth elliptical loft helper (used for arms, legs, fingers, collar)
function sculptTube(sections, radialSegs = 32, capEnds = true, foldFn = null) {
  const centers = sections.map((s) => vec(s));
  const path = new THREE.CatmullRomCurve3(centers, false, 'centripetal');
  const profile = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(s[3], s[4], i * 0.1)),
    false,
    'catmullrom',
    0.35
  );
  const rows = (sections.length - 1) * 5;
  const vertices = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const c = path.getPoint(t);
    const axis = path.getTangent(t).normalize();
    const r = profile.getPoint(t);
    const ref = Math.abs(axis.x) > 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const b = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const a = new THREE.Vector3().crossVectors(axis, b).normalize();

    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const ang = u * Math.PI * 2;
      let rx = r.x;
      let ry = r.y;
      if (foldFn) {
        const d = foldFn(t, ang, c);
        rx += d;
        ry += d;
      }
      const p = c
        .clone()
        .addScaledVector(a, rx * Math.cos(ang))
        .addScaledVector(b, ry * Math.sin(ang));
      vertices.push(p.x, p.y, p.z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < radialSegs; i++) {
      const k = j * stride + i;
      const l = k + 1;
      indices.push(k, k + stride, l, l, k + stride, l + stride);
    }
  }

  if (capEnds) {
    for (let i = 1; i < radialSegs - 1; i++) {
      indices.push(0, i, i + 1);
      const top = rows * stride;
      indices.push(top, top + i + 1, top + i);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Procedural Fabric & Skin Textures (Cotton Pique, Charcoal Twill, Skin, Eye)
// ---------------------------------------------------------------------------
function makeCottonPiqueMaps(baseHex = '#2e3448') {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bctx = bc.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Fine cotton pique honeycomb micro-weave
  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const odd = ((y / step) % 2) * (step / 2);
      const px = (x + odd) % size;
      const n = (hash1(x * 13.7 + y * 29.3) - 0.5) * 14;
      const shade = Math.max(0, Math.min(255, Math.round(128 + n)));
      bctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      bctx.fillRect(px, y, 2, 2);
      bctx.fillStyle = `rgb(${Math.max(0, shade - 24)},${Math.max(0, shade - 24)},${Math.max(0, shade - 24)})`;
      bctx.fillRect((px + 2) % size, y + 2, 2, 2);

      const alpha = 0.03 + hash1(x * 3.1 + y * 7.9) * 0.04;
      ctx.fillStyle = hash1(x + y * 51) > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(8,10,18,${alpha * 1.4})`;
      ctx.fillRect(px, y, 2, 2);
    }
  }

  // Soft low-frequency fabric mottling
  for (let i = 0; i < 120; i++) {
    const x = hash1(i * 17.3) * size;
    const y = hash1(i * 43.1) * size;
    const r = 18 + hash1(i * 9.7) * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const bright = hash1(i * 5.3) > 0.5;
    g.addColorStop(0, bright ? 'rgba(130,142,178,0.035)' : 'rgba(12,15,26,0.045)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 3.2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4.5, 4.5);

  return { map, bumpMap, canvas: c, ctx };
}

function makeTwillTrouserMaps() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bctx = bc.getContext('2d');

  ctx.fillStyle = '#25272d';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle diagonal charcoal twill weave
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const diag = (x + y) % 8;
      const n = (hash1(x * 7.1 + y * 19.3) - 0.5) * 10;
      const bVal = Math.max(0, Math.min(255, Math.round((diag < 4 ? 142 : 114) + n)));
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(x, y, 2, 2);

      const dAlpha = diag < 4 ? 0.035 : 0.045;
      ctx.fillStyle = diag < 4 ? `rgba(180,188,205,${dAlpha})` : `rgba(8,10,14,${dAlpha})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Soft seated fabric tone variation
  for (let i = 0; i < 60; i++) {
    const x = hash1(i * 23.1) * size;
    const y = hash1(i * 59.7) * size;
    const r = 24 + hash1(i * 11.3) * 60;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, hash1(i * 3.7) > 0.5 ? 'rgba(95,102,115,0.04)' : 'rgba(10,11,15,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 5);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 6);

  return { map, bumpMap };
}

function makeSkinMaps(baseHex = '#a06a4d') {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bctx = bc.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle organic skin mottling (warmth + fine undertone)
  for (let i = 0; i < 220; i++) {
    const x = hash1(i * 19.1) * size;
    const y = hash1(i * 37.7) * size;
    const r = 10 + hash1(i * 5.9) * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const tone = hash1(i * 2.3);
    g.addColorStop(
      0,
      tone > 0.6
        ? 'rgba(190,126,92,0.045)'
        : tone > 0.3
          ? 'rgba(128,74,50,0.04)'
          : 'rgba(166,112,84,0.035)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine skin pores & micro-texture in bump map
  for (let i = 0; i < 4500; i++) {
    const x = hash1(i * 3.13) * size;
    const y = hash1(i * 7.77) * size;
    const v = 112 + Math.floor(hash1(i * 11.9) * 32);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

function makeRealisticEyeTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm natural sclera with soft corner shading
  const scleraGrad = ctx.createRadialGradient(w * 0.5, h * 0.52, h * 0.16, w * 0.5, h * 0.5, w * 0.54);
  scleraGrad.addColorStop(0, '#dbd4cc');
  scleraGrad.addColorStop(0.68, '#cfc3b9');
  scleraGrad.addColorStop(0.92, '#b69c92');
  scleraGrad.addColorStop(1, '#9e7d74');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle sclera blood vessels near outer corners
  ctx.lineWidth = 1.2;
  for (let side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = `rgba(175, 108, 102, ${0.14 + hash1(i * 3.7 + side) * 0.12})`;
      ctx.beginPath();
      const sx = side < 0 ? 12 : w - 12;
      const sy = h * (0.28 + hash1(i * 9.1 + side) * 0.44);
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx - side * 55,
        sy + (hash1(i * 5.3) - 0.5) * 26,
        sx - side * (95 + hash1(i * 2.1) * 45),
        sy + (hash1(i * 11.7) - 0.5) * 30
      );
      ctx.stroke();
    }
  }

  // Iris (rich dark brown with radial fibers + soft limbal ring)
  const cx = w * 0.5;
  const cy = h * 0.51;
  const rx = w * 0.185;
  const ry = h * 0.46;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);

  const irisGrad = ctx.createRadialGradient(0, 0, 0.22, 0, 0, 1.0);
  irisGrad.addColorStop(0, '#2a160c');
  irisGrad.addColorStop(0.45, '#472816');
  irisGrad.addColorStop(0.78, '#331c0f');
  irisGrad.addColorStop(0.94, '#190e09');
  irisGrad.addColorStop(1, 'rgba(25,14,9,0)');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 1.02, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  for (let i = 0; i < 96; i++) {
    const ang = (i / 96) * Math.PI * 2;
    const bright = hash1(i * 13.7) > 0.45;
    ctx.strokeStyle = bright ? 'rgba(118, 74, 42, 0.26)' : 'rgba(18, 9, 5, 0.34)';
    ctx.lineWidth = 0.028;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 0.36, Math.sin(ang) * 0.36);
    ctx.lineTo(Math.cos(ang) * 0.9, Math.sin(ang) * 0.9);
    ctx.stroke();
  }

  // Natural pupil
  const pupilGrad = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 0.42);
  pupilGrad.addColorStop(0, '#070505');
  pupilGrad.addColorStop(0.84, '#0c0908');
  pupilGrad.addColorStop(1, 'rgba(18,10,8,0)');
  ctx.fillStyle = pupilGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 0.43, 0, Math.PI * 2);
  ctx.fill();

  // Soft realistic corneal catchlights (soft window/ceiling reflection)
  const hl = ctx.createRadialGradient(0.24, -0.26, 0.01, 0.24, -0.26, 0.16);
  hl.addColorStop(0, 'rgba(255,252,245,0.85)');
  hl.addColorStop(0.55, 'rgba(255,250,240,0.35)');
  hl.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(0.24, -0.26, 0.17, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crucial: upper eyelid shadow across top ~34% of the eye (eliminates wide blank stare!)
  const lidShadow = ctx.createLinearGradient(0, 0, 0, h * 0.44);
  lidShadow.addColorStop(0, 'rgba(26, 16, 13, 0.72)');
  lidShadow.addColorStop(0.45, 'rgba(34, 21, 17, 0.38)');
  lidShadow.addColorStop(1, 'rgba(34, 21, 17, 0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, w, h * 0.44);

  // Subtle lower eyelid ambient occlusion
  const botShadow = ctx.createLinearGradient(0, h * 0.76, 0, h);
  botShadow.addColorStop(0, 'rgba(42, 26, 22, 0)');
  botShadow.addColorStop(1, 'rgba(42, 26, 22, 0.32)');
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, h * 0.76, w, h * 0.24);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Unified Continuous Polo Shirt (Torso + Shoulders + Sleeves in ONE mesh)
// ---------------------------------------------------------------------------
function buildUnifiedPoloGeometry() {
  // 12-column torso rings: i=0 (+X right), i=3 (+Z front), i=6 (-X left), i=9 (-Z back)
  // Rows r=0..7 from hem to collar base
  const ringDefs = [
    // [y, zCenter, rx, rz, backFlat]
    [0.525, 0.004, 0.205, 0.140, 0.0], // r=0: hem tucked slightly in
    [0.578, 0.014, 0.252, 0.168, 0.0], // r=1: lower belly bunching
    [0.675, 0.010, 0.246, 0.166, 0.0], // r=2: mid-lower torso
    [0.790, -0.008, 0.236, 0.160, 0.0], // r=3: mid ribcage
    [0.920, -0.022, 0.248, 0.160, 0.0], // r=4: underarm / lower chest (bottom of sleeve opening)
    [1.032, -0.028, 0.258, 0.152, 0.0], // r=5: mid shoulder / upper chest
    [1.124, -0.036, 0.222, 0.130, 0.0], // r=6: top of shoulder / trapezius (top of sleeve opening)
    [1.164, -0.044, 0.088, 0.084, 0.0], // r=7: neckline / collar stand base
  ];

  const cols = 12;
  const verts = [];
  const ringIdx = (r, c) => r * cols + ((c + cols) % cols);

  for (let r = 0; r < ringDefs.length; r++) {
    const [y, zc, rx, rz] = ringDefs[r];
    for (let c = 0; c < cols; c++) {
      const ang = (c / cols) * Math.PI * 2;
      let px = Math.cos(ang) * rx;
      let pz = zc + Math.sin(ang) * rz;
      let py = y;

      // Subtle anatomical chest/back shaping
      if (r === 5 || r === 6) {
        // Gentle chest fullness in front, slightly flatter upper back
        if (Math.sin(ang) > 0.2) pz += 0.008 * Math.sin(ang);
      }
      if (r === 6) {
        // Slope shoulders gently downward toward outer deltoid (c=0, c=6)
        const sideFactor = Math.abs(Math.cos(ang));
        py -= sideFactor * 0.024;
      }
      if (r === 7) {
        // Slight front collar dip for polo V-placket
        if (Math.sin(ang) > 0.4) py -= 0.012 * Math.sin(ang);
      }
      verts.push(new THREE.Vector3(px, py, pz));
    }
  }

  // Torso quads, skipping the 2x2 sleeve openings on right (c=11,0; r=4,5) and left (c=5,6; r=4,5)
  const quads = [];
  const isRightHole = (r, c) => (r === 4 || r === 5) && (c === 11 || c === 0);
  const isLeftHole = (r, c) => (r === 4 || r === 5) && (c === 5 || c === 6);

  for (let r = 0; r < ringDefs.length - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (isRightHole(r, c) || isLeftHole(r, c)) continue;
      const cn = (c + 1) % cols;
      quads.push([ringIdx(r, c), ringIdx(r + 1, c), ringIdx(r + 1, cn), ringIdx(r, cn)]);
    }
  }

  // Extrude smooth 8-sided sleeves from both 2x2 armhole loops
  for (const side of [1, -1]) {
    // Ordered 8-vertex loop around the armhole (counterclockwise when viewed from outside)
    const baseLoop =
      side === 1
        ? [
            ringIdx(4, 11),
            ringIdx(4, 0),
            ringIdx(4, 1),
            ringIdx(5, 1),
            ringIdx(6, 1),
            ringIdx(6, 0),
            ringIdx(6, 11),
            ringIdx(5, 11),
          ]
        : [
            ringIdx(4, 5),
            ringIdx(4, 6),
            ringIdx(4, 7),
            ringIdx(5, 7),
            ringIdx(6, 7),
            ringIdx(6, 6),
            ringIdx(6, 5),
            ringIdx(5, 5),
          ];

    // 5 rings along each sleeve (from deltoid shoulder down to cuff + tucked inner hem)
    const sleeveRings = [
      // [x, y, z, rZ, rY, tilt]
      [0.246, 1.036, -0.022, 0.098, 0.092],
      [0.274, 0.980, -0.011, 0.089, 0.085],
      [0.291, 0.934, -0.002, 0.083, 0.080],
      [0.295, 0.916, 0.002, 0.082, 0.079], // soft cuff edge
      [0.289, 0.930, 0.000, 0.068, 0.066], // tucked inner hem lip (no ring!)
    ];

    // Compute sleeve axis directions for clean elliptical cross-sections
    const centers = sleeveRings.map((s) => new THREE.Vector3(s[0] * side, s[1], s[2]));
    let prevLoop = baseLoop;

    for (let s = 0; s < sleeveRings.length; s++) {
      const c = centers[s];
      const nextC = s < centers.length - 1 ? centers[s + 1] : centers[s];
      const prevC = s > 0 ? centers[s - 1] : new THREE.Vector3(0.20 * side, 1.08, -0.028);
      const axis = nextC.clone().sub(prevC).normalize();
      if (s === sleeveRings.length - 1) {
        axis.copy(centers[s - 1]).sub(centers[s - 2]).normalize();
      }
      // Orthonormal frame aligned with loop angles:
      // Loop index 0..7 corresponds to bottom-back, bottom, bottom-front, front, top-front, top, top-back, back
      const forward = new THREE.Vector3(0, 0, 1);
      const up = new THREE.Vector3().crossVectors(forward, axis).normalize();
      if (up.y < 0) up.negate();
      const fwd = new THREE.Vector3().crossVectors(axis, up).normalize();
      if (fwd.z < 0) fwd.negate();

      const rFwd = sleeveRings[s][3];
      const rUp = sleeveRings[s][4];
      const loopAngles =
        side === 1
          ? [
              [-0.707, -0.707],
              [0, -1],
              [0.707, -0.707],
              [1, 0],
              [0.707, 0.707],
              [0, 1],
              [-0.707, 0.707],
              [-1, 0],
            ]
          : [
              [0.707, -0.707],
              [0, -1],
              [-0.707, -0.707],
              [-1, 0],
              [-0.707, 0.707],
              [0, 1],
              [0.707, 0.707],
              [1, 0],
            ];

      const currLoop = [];
      for (let k = 0; k < 8; k++) {
        const [cf, cu] = loopAngles[k];
        const pt = c.clone().addScaledVector(fwd, cf * rFwd).addScaledVector(up, cu * rUp);
        currLoop.push(verts.length);
        verts.push(pt);
      }

      for (let k = 0; k < 8; k++) {
        const kn = (k + 1) % 8;
        quads.push([prevLoop[kn], prevLoop[k], currLoop[k], currLoop[kn]]);
      }
      prevLoop = currLoop;
    }
  }

  // Subdivide into one continuous organic C2 surface
  const geom = subdivideCatmullClark(verts, quads, 3);
  geom.computeVertexNormals();

  // Add subtle natural seated cotton fabric folds along vertex normals
  const pos = geom.attributes.position;
  const nor = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const photoUv = new Float32Array(pos.count * 2);
  const photoWeight = new Float32Array(pos.count);

  // Reference photo torso row mapping: [y, imgY, centerX, halfWidth]
  const sourceRows = [
    [0.53, 875, 575, 276],
    [0.58, 847, 575, 285],
    [0.65, 733, 570, 274],
    [0.80, 546, 565, 278],
    [0.93, 350, 569, 274],
    [1.035, 188, 567, 282],
    [1.105, 103, 569, 259],
    [1.145, 56, 568, 166],
    [1.18, 26, 568, 92],
  ];

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);

    // Subtle fabric fold waves (zero folds at neck rim & tucked inner cuff)
    const neckFade = THREE.MathUtils.smoothstep(1.155 - y, 0.0, 0.06);
    const hemFade = THREE.MathUtils.smoothstep(y - 0.535, 0.0, 0.05);
    let fold = 0;
    // Seated waist horizontal folds (front & sides)
    if (y < 0.78) {
      const wZone = THREE.MathUtils.smoothstep(0.78 - y, 0.0, 0.16);
      fold += Math.sin(y * 58 + x * 4.5) * 0.0034 * wZone * hemFade;
    }
    // Soft diagonal chest/armpit drape
    fold += Math.sin(y * 26 + Math.abs(x) * 22 + z * 8) * 0.0020 * neckFade;
    // Gentle back vertical drape
    if (nz < -0.2) {
      fold += Math.sin(x * 34 + y * 6) * 0.0024 * (-nz) * neckFade;
    }

    x += nx * fold;
    y += ny * fold * 0.5;
    z += nz * fold;
    pos.setXYZ(i, x, y, z);

    // Seamless cotton pique UVs (continuous cylindrical/triplanar scale)
    const ang = Math.atan2(x, z);
    uv[i * 2] = (ang / (Math.PI * 2) + 0.5) * 2.4;
    uv[i * 2 + 1] = (y - 0.5) * 2.4;

    // Front photo UVs aligned to assets/polo.jpg (strictly inside shirt body!)
    let j = sourceRows.findIndex((r) => r[0] >= y);
    if (j < 1) j = 1;
    if (j >= sourceRows.length) j = sourceRows.length - 1;
    const a = sourceRows[j - 1];
    const b = sourceRows[j];
    const t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
    const imgY = THREE.MathUtils.lerp(a[1], b[1], t);
    const imgCX = THREE.MathUtils.lerp(a[2], b[2], t);
    const imgHW = THREE.MathUtils.lerp(a[3], b[3], t);

    const torsoHalfW = THREE.MathUtils.lerp(0.245, 0.258, THREE.MathUtils.clamp((y - 0.6) / 0.45, 0, 1));
    const normX = THREE.MathUtils.clamp(x / torsoHalfW, -0.92, 0.92);
    const uPhoto = (imgCX + normX * imgHW * 0.96) / 1280;
    const vPhoto = 1 - imgY / 939;
    photoUv[i * 2] = THREE.MathUtils.clamp(uPhoto, 0.24, 0.68);
    photoUv[i * 2 + 1] = THREE.MathUtils.clamp(vPhoto, 0.06, 0.91);

    // Smooth feather weight: 1.0 on front chest/belly, smoothly 0.0 across shoulders, sleeves, sides, back
    const frontFace = THREE.MathUtils.smoothstep(nz, 0.12, 0.62);
    const insideWidth = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.175, 0.245);
    const insideTop = 1 - THREE.MathUtils.smoothstep(y, 1.06, 1.135);
    const insideBot = THREE.MathUtils.smoothstep(y, 0.535, 0.585);
    photoWeight[i] = frontFace * insideWidth * insideTop * insideBot;
  }

  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setAttribute('aPhotoUv', new THREE.BufferAttribute(photoUv, 2));
  geom.setAttribute('aPhotoWeight', new THREE.BufferAttribute(photoWeight, 1));
  geom.computeVertexNormals();
  return geom;
}

function createUnifiedPoloMaterial(cottonMaps, photoTexture) {
  const mat = new THREE.MeshPhysicalMaterial({
    map: cottonMaps.map,
    bumpMap: cottonMaps.bumpMap,
    bumpScale: 0.0022,
    roughness: 0.93,
    metalness: 0.0,
    sheen: 0.24,
    sheenColor: new THREE.Color(0x525c7a),
    sheenRoughness: 0.86,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPhotoMap = { value: photoTexture };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aPhotoUv;
        attribute float aPhotoWeight;
        varying vec2 vPhotoUv;
        varying float vPhotoWeight;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPhotoUv = aPhotoUv;
        vPhotoWeight = aPhotoWeight;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uPhotoMap;
        varying vec2 vPhotoUv;
        varying float vPhotoWeight;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec4 photoSample = texture2D(uPhotoMap, vPhotoUv);
        // Subtle fabric weave retention even over photo chest
        vec3 blended = mix(diffuseColor.rgb, photoSample.rgb * (0.92 + 0.16 * diffuseColor.b), vPhotoWeight * 0.92);
        diffuseColor.rgb = blended;`
      );
  };
  return mat;
}

// ---------------------------------------------------------------------------
// Sculpted 3D Folded Polo Collar & Front Placket (matches polo fabric)
// ---------------------------------------------------------------------------
function addPoloCollarAndPlacket(person, collarMat) {
  const collarGroup = new THREE.Group();
  person.add(collarGroup);

  const neckCx = 0.002;
  const neckCz = -0.044;

  // 1. Inner collar stand wrapping around the neck base (tucks neck seam completely)
  const segs = 48;
  const standVerts = [];
  const standUvs = [];
  const standIdx = [];
  const standRows = 5;
  for (let j = 0; j <= standRows; j++) {
    const t = j / standRows; // 0 = base on shirt, 1 = top of collar stand
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      // Leave small open V-gap at front center (ang = PI/2)
      const ang = Math.PI * 0.5 + 0.24 + u * (Math.PI * 2 - 0.48);
      const frontness = Math.max(0, Math.sin(ang));
      const rx = THREE.MathUtils.lerp(0.090, 0.075, t);
      const rz = THREE.MathUtils.lerp(0.088, 0.076, t);
      const yBase = 1.152 - frontness * 0.012;
      const yTop = 1.192 - frontness * 0.018;
      const y = THREE.MathUtils.lerp(yBase, yTop, t);
      const x = neckCx + Math.cos(ang) * rx;
      const z = neckCz + Math.sin(ang) * rz;
      standVerts.push(x, y, z);
      standUvs.push(u * 2, t * 0.4);
    }
  }
  const stride = segs + 1;
  for (let j = 0; j < standRows; j++) {
    for (let i = 0; i < segs; i++) {
      const k = j * stride + i;
      standIdx.push(k, k + 1, k + stride, k + 1, k + stride + 1, k + stride);
    }
  }
  const standGeom = new THREE.BufferGeometry();
  standGeom.setAttribute('position', new THREE.Float32BufferAttribute(standVerts, 3));
  standGeom.setAttribute('uv', new THREE.Float32BufferAttribute(standUvs, 2));
  standGeom.setIndex(standIdx);
  standGeom.computeVertexNormals();
  const standMat = collarMat.clone();
  standMat.side = THREE.DoubleSide;
  addMesh(collarGroup, standGeom, standMat);

  // 2. Folded polo collar wings draping outward over the collar stand
  const wingVerts = [];
  const wingUvs = [];
  const wingIdx = [];
  const wRows = 7;
  for (let j = 0; j <= wRows; j++) {
    const t = j / wRows; // 0 = inner fold crest, 1 = outer draped collar edge
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = Math.PI * 0.5 + 0.22 + u * (Math.PI * 2 - 0.44);
      const frontness = Math.max(0, Math.sin(ang));
      // Collar tips flare slightly longer at front-left and front-right
      const tipBonus = Math.pow(frontness, 2.2) * 0.018;
      const arch = Math.sin(t * Math.PI) * 0.008;
      const rx = 0.074 + t * (0.044 + tipBonus * 0.7);
      const rz = 0.075 + t * (0.042 + tipBonus);
      const yCrest = 1.195 - frontness * 0.018;
      const yDrop = (0.040 + tipBonus * 1.1) * Math.pow(t, 1.15);
      const y = yCrest + arch - yDrop;
      const x = neckCx + Math.cos(ang) * rx;
      const z = neckCz + Math.sin(ang) * rz;
      wingVerts.push(x, y, z);
      wingUvs.push(u * 2.2, t * 0.5);
    }
  }
  for (let j = 0; j < wRows; j++) {
    for (let i = 0; i < segs; i++) {
      const k = j * stride + i;
      wingIdx.push(k, k + stride, k + 1, k + 1, k + stride, k + stride + 1);
    }
  }
  const wingGeom = new THREE.BufferGeometry();
  wingGeom.setAttribute('position', new THREE.Float32BufferAttribute(wingVerts, 3));
  wingGeom.setAttribute('uv', new THREE.Float32BufferAttribute(wingUvs, 2));
  wingGeom.setIndex(wingIdx);
  wingGeom.computeVertexNormals();
  addMesh(collarGroup, wingGeom, standMat);

  // 3. Subtle 2-button front placket (blends with photo placket)
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x3a425e, roughness: 0.42, metalness: 0.06 });
  for (const [by, bz] of [
    [1.116, 0.095],
    [1.066, 0.119],
  ]) {
    const btn = addMesh(collarGroup, new THREE.CylinderGeometry(0.0062, 0.0062, 0.0032, 16), buttonMat);
    btn.position.set(0.001, by, bz);
    btn.rotation.x = Math.PI * 0.44;
  }
}

// ---------------------------------------------------------------------------
// Head Texture Enhancement + 3D Short Hair & 3D Short Full Beard
// ---------------------------------------------------------------------------
function enhanceHeadTextures(img) {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;

  // Sample natural warm brown skin from cheek/neck region for arm/hand matching
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let sc = 0;
  for (let y = Math.floor(size * 0.72); y < Math.floor(size * 0.84); y += 2) {
    for (let x = Math.floor(size * 0.42); x < Math.floor(size * 0.58); x += 2) {
      const idx = (y * size + x) * 4;
      sr += data[idx];
      sg += data[idx + 1];
      sb += data[idx + 2];
      sc++;
    }
  }
  const skinRGB = sc > 0 ? [Math.round(sr / sc), Math.round(sg / sc), Math.round(sb / sc)] : [162, 112, 86];

  // Build roughness & bump canvases + classify hair/beard mask
  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const rctx = rc.getContext('2d');
  const rImg = rctx.createImageData(size, size);

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bctx = bc.getContext('2d');
  const bImg = bctx.createImageData(size, size);

  const darkMask = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pi = y * size + x;
      const idx = pi * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const u = x / size;
      const vImg = y / size; // 0 = top, 1 = bottom

      // Exclude eyes region from hair mask
      const inEyeBox = vImg > 0.26 && vImg < 0.34 && u > 0.36 && u < 0.64;
      const isDarkHair = lum < 64 && !inEyeBox;
      darkMask[pi] = isDarkHair ? 1 : 0;

      // Natural roughness: matte hair/beard (~0.91), believable living skin (~0.56), subtle cheek/nose sheen
      let rough = isDarkHair ? 234 : 148;
      if (!isDarkHair) {
        // Subtle natural T-zone (forehead/nose) & cheekbone sheen
        const noseDist = Math.hypot((u - 0.5) * 4.5, (vImg - 0.38) * 3.2);
        if (noseDist < 0.85) rough -= Math.round((0.85 - noseDist) * 26);
        // Lips slightly smoother
        if (u > 0.43 && u < 0.57 && vImg > 0.44 && vImg < 0.50) rough = 114;
      }
      const noise = (hash1(x * 11.3 + y * 27.7) - 0.5) * 14;
      rough = Math.max(85, Math.min(248, Math.round(rough + noise)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Micro-bump: fine skin pores vs directional hair grain
      const bNoise = isDarkHair
        ? Math.sin(x * 1.4 + Math.sin(y * 0.18) * 3) * 26 + (hash1(x * 5.7 + y * 13.1) - 0.5) * 32
        : (hash1(x * 3.9 + y * 9.1) - 0.5) * 14;
      const bv = Math.max(0, Math.min(255, Math.round(128 + bNoise)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  rctx.putImageData(rImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Feather hairline, temples, sideburns, cheek beard line & neck beard line with fine directional strokes
  ctx.lineCap = 'round';
  for (let y = 12; y < size - 12; y += 3) {
    for (let x = 12; x < size - 12; x += 3) {
      const pi = y * size + x;
      const here = darkMask[pi];
      // Check if on boundary between dark hair/beard and skin
      const nCount =
        darkMask[pi - 4] +
        darkMask[pi + 4] +
        darkMask[pi - 4 * size] +
        darkMask[pi + 4 * size];
      if (here === 1 && nCount < 4) {
        // Draw short feathered hair/stubble wisps extending slightly onto skin
        const isBeard = y > size * 0.36;
        const len = isBeard ? 5 + hash1(x * 7 + y * 3) * 9 : 6 + hash1(x * 5 + y * 11) * 11;
        const dx = (hash1(x * 13 + y * 2) - 0.5) * (isBeard ? 5 : 6);
        const dy = isBeard ? len * 0.75 : (y < size * 0.24 ? len * 0.7 : len * 0.45);
        ctx.strokeStyle =
          hash1(x * 19 + y) > 0.35
            ? `rgba(22, 18, 16, ${0.22 + hash1(x + y * 5) * 0.28})`
            : `rgba(38, 30, 26, ${0.18 + hash1(x * 3 + y) * 0.22})`;
        ctx.lineWidth = isBeard ? 1.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x - dx * 0.35, y - dy * 0.35);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();

        // Also soften the inner edge slightly with warm skin-tinted stubble
        if (hash1(x * 23 + y * 7) > 0.5) {
          ctx.strokeStyle = `rgba(${skinRGB[0]},${skinRGB[1]},${skinRGB[2]},0.16)`;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - dx * 0.6, y - dy * 0.6);
          ctx.stroke();
        }
      }
    }
  }

  // Add subtle directional hair/beard strand highlights so dark hair reads as hair, not flat black paint
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(hash1(i * 17.3) * (size - 16)) + 8;
    const y = Math.floor(hash1(i * 41.7) * (size - 16)) + 8;
    if (!darkMask[y * size + x]) continue;
    const isBeard = y > size * 0.36;
    const len = isBeard ? 7 + hash1(i * 3.1) * 10 : 10 + hash1(i * 7.3) * 16;
    const angle = isBeard
      ? Math.PI * 0.5 + (hash1(i * 9.7) - 0.5) * 0.45
      : Math.PI * 0.5 + (hash1(i * 5.1) - 0.5) * 0.7;
    const bright = hash1(i * 11.3) > 0.55;
    ctx.strokeStyle = bright ? 'rgba(64, 52, 46, 0.22)' : 'rgba(10, 9, 9, 0.28)';
    ctx.lineWidth = 1.1 + hash1(i * 2.9) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Soften lips slightly with a natural dark mouth line
  const mouthY = size * 0.472;
  ctx.strokeStyle = 'rgba(72, 36, 30, 0.48)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(size * 0.456, mouthY + 2);
  ctx.quadraticCurveTo(size * 0.50, mouthY - 2, size * 0.544, mouthY + 2);
  ctx.stroke();

  const colorMap = new THREE.CanvasTexture(c);
  colorMap.flipY = true;
  colorMap.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.flipY = true;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.flipY = true;

  return { colorMap, bumpMap, roughnessMap, darkMask, size, skinRGB };
}

function buildHairAndBeardStrands(headMesh, darkMask, maskSize) {
  const geom = headMesh.geometry;
  const pos = geom.attributes.position;
  const nor = geom.attributes.normal;
  const uv = geom.attributes.uv;
  const idxAttr = geom.index;

  const sampleDark = (u, v) => {
    const px = Math.max(0, Math.min(maskSize - 1, Math.floor(u * maskSize)));
    const py = Math.max(0, Math.min(maskSize - 1, Math.floor((1 - v) * maskSize)));
    return darkMask[py * maskSize + px] === 1;
  };

  // Helper: check how deep inside hair/beard (0..1) for smooth volume taper at edges
  const sampleDensity = (u, v) => {
    let sum = 0;
    const d = 0.012;
    for (const [du, dv] of [
      [0, 0],
      [d, 0],
      [-d, 0],
      [0, d],
      [0, -d],
      [d, d],
      [-d, -d],
    ]) {
      if (sampleDark(u + du, v + dv)) sum++;
    }
    return sum / 7;
  };

  // 1. Gently displace scalp hair & beard vertices outward for genuine 3D volume
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = uv.getX(i);
    const v = uv.getY(i);
    const dens = sampleDensity(u, v);
    if (dens < 0.15) continue;

    // Exclude eye sockets and mouth opening
    const isScalp = y > 1.75 || z < 0.35;
    const isBeard = y < 1.30 && y > -1.05 && z > 0.05;
    if (!isScalp && !isBeard) continue;

    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    const wave =
      Math.sin(x * 5.2 + y * 4.1) * 0.35 +
      Math.cos(z * 6.3 - y * 5.4) * 0.35 +
      (hash1(i * 13.7) - 0.5) * 0.3;

    if (isScalp && y > -0.6) {
      // Fuller at crown/top, neatly tapered at sides/temples/nape
      const crownBoost = THREE.MathUtils.smoothstep(y, 1.5, 3.6);
      const lift = (0.075 + crownBoost * 0.14 + wave * 0.032) * dens;
      pos.setXYZ(i, x + nx * lift, y + ny * lift, z + nz * lift);
    } else if (isBeard) {
      // Short full beard around jaw/chin/cheeks/moustache
      const chinBoost = THREE.MathUtils.smoothstep(0.4 - y, -0.4, 0.9);
      const lift = (0.048 + chinBoost * 0.058 + wave * 0.018) * dens;
      pos.setXYZ(i, x + nx * lift, y + ny * lift, z + nz * lift);
    }
  }
  geom.computeVertexNormals();

  // 2. Spawn layered curved 3D short hair & beard tufts across scalp and beard triangles
  const tuftPos = [];
  const tuftNor = [];
  const tuftCol = [];
  const tuftIdx = [];
  let vBase = 0;

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const sideVec = new THREE.Vector3();

  const triCount = idxAttr ? idxAttr.count / 3 : pos.count / 3;
  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

    const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3;
    const v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3;
    if (!sampleDark(u, v)) continue;

    pA.fromBufferAttribute(pos, i0);
    pB.fromBufferAttribute(pos, i1);
    pC.fromBufferAttribute(pos, i2);
    origin.copy(pA).add(pB).add(pC).multiplyScalar(1 / 3);

    const isScalp = origin.y > 1.72 || (origin.z < 0.25 && origin.y > -0.35);
    const isBeard = origin.y < 1.22 && origin.y > -0.95 && origin.z > 0.12;
    if (!isScalp && !isBeard) continue;

    // Skip mouth lips area
    if (isBeard && Math.abs(origin.x) < 0.58 && origin.y > 0.15 && origin.y < 0.56 && origin.z > 1.85) continue;

    // Stochastic density control so tuft count stays fast & crisp (~1500 tufts total)
    const dens = sampleDensity(u, v);
    const prob = isScalp ? 0.52 * dens : 0.44 * dens;
    if (hash1(t * 17.31) > prob) continue;

    nA.fromBufferAttribute(nor, i0);
    nB.fromBufferAttribute(nor, i1);
    nC.fromBufferAttribute(nor, i2);
    normal.copy(nA).add(nB).add(nC).normalize();

    // Natural hair growth flow direction
    if (isScalp) {
      if (origin.y > 2.85) {
        // Crown sweeps slightly forward and gently sideways
        tangent.set(0.28 + (hash1(t * 5.3) - 0.5) * 0.45, -0.15, 0.85);
      } else {
        // Sides & back grow downward with slight forward sweep at temples/sideburns
        tangent.set((hash1(t * 7.1) - 0.5) * 0.3, -1.0, origin.z > 0 ? 0.25 : -0.1);
      }
    } else {
      // Beard grows downward; moustache sweeps slightly outward
      const isMoustache = origin.y > 0.45 && Math.abs(origin.x) < 0.95 && origin.z > 1.75;
      if (isMoustache) {
        tangent.set(Math.sign(origin.x) * 0.65, -0.75, 0.1);
      } else {
        tangent.set(Math.sign(origin.x) * 0.12 + (hash1(t * 9.3) - 0.5) * 0.25, -1.0, -0.12);
      }
    }
    // Project tangent onto surface plane
    tangent.addScaledVector(normal, -tangent.dot(normal)).normalize();
    sideVec.crossVectors(normal, tangent).normalize();

    const len = isScalp
      ? (0.24 + hash1(t * 11.7) * 0.22) * (0.65 + 0.35 * dens)
      : (0.14 + hash1(t * 13.1) * 0.14) * (0.55 + 0.45 * dens);
    const width = isScalp ? 0.095 + hash1(t * 3.7) * 0.055 : 0.068 + hash1(t * 4.3) * 0.04;
    const lift = isScalp ? 0.065 + hash1(t * 19.1) * 0.055 : 0.036 + hash1(t * 21.3) * 0.032;

    // 3-segment curved tapered hair tuft (5 vertices -> 3 triangles)
    const rootL = origin.clone().addScaledVector(sideVec, -width * 0.5).addScaledVector(normal, -0.02);
    const rootR = origin.clone().addScaledVector(sideVec, width * 0.5).addScaledVector(normal, -0.02);
    const midCenter = origin.clone().addScaledVector(tangent, len * 0.52).addScaledVector(normal, lift);
    const midL = midCenter.clone().addScaledVector(sideVec, -width * 0.34);
    const midR = midCenter.clone().addScaledVector(sideVec, width * 0.34);
    const tip = origin.clone().addScaledVector(tangent, len).addScaledVector(normal, lift * 0.45);

    const shade = 0.065 + hash1(t * 29.7) * 0.055;
    const warmR = shade * 1.12;
    const warmG = shade * 0.96;
    const warmB = shade * 0.88;

    const pts = [rootL, rootR, midL, midR, tip];
    for (let k = 0; k < 5; k++) {
      tuftPos.push(pts[k].x, pts[k].y, pts[k].z);
      tuftNor.push(normal.x, normal.y, normal.z);
      // Darker at root, slightly lighter at tip for natural depth
      const tipBoost = k === 4 ? 1.32 : k >= 2 ? 1.15 : 0.78;
      tuftCol.push(warmR * tipBoost, warmG * tipBoost, warmB * tipBoost);
    }
    tuftIdx.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2, vBase + 2, vBase + 3, vBase + 4);
    vBase += 5;
  }

  const tuftGeom = new THREE.BufferGeometry();
  tuftGeom.setAttribute('position', new THREE.Float32BufferAttribute(tuftPos, 3));
  tuftGeom.setAttribute('normal', new THREE.Float32BufferAttribute(tuftNor, 3));
  tuftGeom.setAttribute('color', new THREE.Float32BufferAttribute(tuftCol, 3));
  tuftGeom.setIndex(tuftIdx);

  const tuftMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const tuftMesh = new THREE.Mesh(tuftGeom, tuftMat);
  tuftMesh.castShadow = true;
  tuftMesh.receiveShadow = true;
  return tuftMesh;
}

// Subtle 3D upper eyelid rims so eyes look relaxed and natural, never staring
function addEyelidRims(headModel, skinColorHex) {
  const lidMat = new THREE.MeshStandardMaterial({ color: skinColorHex, roughness: 0.62 });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.88 });

  // Eye centers from assets/eyes.json: left [-0.78, 1.745, 1.918], right [0.59, 1.745, 1.897]
  const eyeSpecs = [
    { cx: -0.78, cy: 1.782, cz: 1.975, rx: 0.28, yaw: -0.16 },
    { cx: 0.59, cy: 1.782, cz: 1.955, rx: 0.28, yaw: 0.16 },
  ];

  for (const e of eyeSpecs) {
    const curvePts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const a = (t - 0.5) * Math.PI * 0.92;
      const lx = Math.sin(a) * e.rx;
      const ly = Math.cos(a) * 0.072 - 0.042;
      const lz = Math.cos(a) * 0.085 - 0.06;
      curvePts.push(new THREE.Vector3(e.cx + lx, e.cy + ly, e.cz + lz));
    }
    const lidCurve = new THREE.CatmullRomCurve3(curvePts);
    const lidMesh = new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 14, 0.036, 8, false), lidMat);
    lidMesh.castShadow = true;
    headModel.add(lidMesh);

    const lashPts = curvePts.map((p) => new THREE.Vector3(p.x, p.y - 0.024, p.z + 0.016));
    const lashCurve = new THREE.CatmullRomCurve3(lashPts);
    const lashMesh = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 12, 0.014, 6, false), lashMat);
    headModel.add(lashMesh);
  }
}

// ---------------------------------------------------------------------------
// Volumetric Hands & Jointed Fingers Resting Gently on Thighs
// ---------------------------------------------------------------------------
function addSculptedHand(person, side, skinMat, nailMat) {
  const s = (rows) => rows.map(([x, ...rest]) => [x * side, ...rest]);

  // 1. Palm / dorsum (smoothly continues from wrist onto thigh with real volume)
  addMesh(
    person,
    sculptTube(
      s([
        [0.236, 0.680, 0.300, 0.032, 0.024],
        [0.222, 0.669, 0.324, 0.041, 0.024],
        [0.205, 0.658, 0.350, 0.048, 0.023],
        [0.193, 0.648, 0.372, 0.046, 0.019],
        [0.188, 0.642, 0.382, 0.039, 0.014],
      ]),
      28,
      true
    ),
    skinMat
  );

  // 2. Fleshy thenar pad (base of thumb) & outer palm cushion
  const thenar = addMesh(person, new THREE.SphereGeometry(1, 20, 16), skinMat);
  thenar.position.set(0.184 * side, 0.652, 0.336);
  thenar.scale.set(0.024, 0.019, 0.032);

  const outerPad = addMesh(person, new THREE.SphereGeometry(1, 20, 16), skinMat);
  outerPad.position.set(0.224 * side, 0.652, 0.345);
  outerPad.scale.set(0.020, 0.018, 0.034);

  // 3. Four jointed, rounded fingers gently curving over the front thigh surface
  const fingerDefs = [
    // [baseX, len, thick, splayX]
    [0.161, 0.078, 0.0112, -0.014], // index
    [0.182, 0.086, 0.0115, -0.012], // middle
    [0.202, 0.080, 0.0108, -0.008], // ring
    [0.220, 0.064, 0.0094, -0.003], // pinky
  ];

  for (let i = 0; i < fingerDefs.length; i++) {
    const [bx, len, r0, splay] = fingerDefs[i];

    // Subtle knuckle dome at finger base
    const knuckle = addMesh(person, new THREE.SphereGeometry(1, 14, 12), skinMat);
    knuckle.position.set(bx * side, 0.646 - i * 0.002, 0.374 - i * 0.003);
    knuckle.scale.set(r0 * 1.18, r0 * 1.05, r0 * 1.15);

    const z0 = 0.365 - i * 0.003;
    const y0 = 0.646 - i * 0.002;
    // Jointed phalanx curve following the thigh curve down gently
    const pts = s([
      [bx + 0.006, y0 + 0.003, z0 - 0.008, r0 * 1.08, r0 * 1.04], // base web
      [bx, y0, z0 + len * 0.14, r0 * 1.04, r0 * 0.98], // proximal shaft
      [bx + splay * 0.42, y0 - 0.010, z0 + len * 0.46, r0 * 1.08, r0 * 1.00], // PIP joint (slight fullness)
      [bx + splay * 0.78, y0 - 0.025, z0 + len * 0.78, r0 * 0.94, r0 * 0.86], // DIP joint
      [bx + splay * 0.96, y0 - 0.036, z0 + len * 0.98, r0 * 0.82, r0 * 0.74], // rounded pad
      [bx + splay, y0 - 0.039, z0 + len * 1.03, r0 * 0.38, r0 * 0.34], // soft tip
    ]);
    addMesh(person, sculptTube(pts, 18, true), skinMat);

    // Flush curved fingernail nestled on top of fingertip
    const nail = addMesh(person, new THREE.SphereGeometry(1, 14, 10), nailMat);
    nail.position.set((bx + splay * 0.92) * side, y0 - 0.030, z0 + len * 0.95);
    nail.scale.set(r0 * 0.64, r0 * 0.24, r0 * 0.88);
    nail.rotation.x = 0.58;
    nail.rotation.y = -splay * 2.2 * side;
  }

  // 4. Natural relaxed thumb resting gently on the inner thigh
  const thumbPts = s([
    [0.190, 0.659, 0.326, 0.018, 0.016],
    [0.172, 0.653, 0.340, 0.015, 0.0135],
    [0.150, 0.644, 0.358, 0.0135, 0.012], // IP joint
    [0.136, 0.638, 0.371, 0.0115, 0.010], // thumb pad
    [0.132, 0.636, 0.376, 0.005, 0.0045], // rounded tip
  ]);
  addMesh(person, sculptTube(thumbPts, 18, true), skinMat);

  const thumbNail = addMesh(person, new THREE.SphereGeometry(1, 12, 10), nailMat);
  thumbNail.position.set(0.136 * side, 0.644, 0.370);
  thumbNail.scale.set(0.0068, 0.0024, 0.0085);
  thumbNail.rotation.set(0.32, 0.65 * side, -0.25 * side);
}

// ---------------------------------------------------------------------------
// Grounded Sculpted Office Shoes (flush on floor y=0)
// ---------------------------------------------------------------------------
function addSculptedShoe(person, side, shoeMat) {
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.88 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0x1b1d23, roughness: 0.94 });

  const g = new THREE.Group();
  g.position.set(side * 0.148, 0, 0.435);
  g.rotation.y = side * 0.07; // slight natural outward toe angle
  person.add(g);

  // Dark sock peeking between trouser cuff and shoe collar
  const sock = addMesh(g, new THREE.CylinderGeometry(0.044, 0.046, 0.07, 20), sockMat);
  sock.position.set(0, 0.072, -0.025);

  // Flat grounded sole resting cleanly at y=0
  const sole = addMesh(g, new THREE.BoxGeometry(0.104, 0.016, 0.245), soleMat);
  sole.position.set(0, 0.008, 0.022);
  // Heel block
  const heel = addMesh(g, new THREE.BoxGeometry(0.088, 0.022, 0.074), soleMat);
  heel.position.set(0, 0.011, -0.062);

  // Sculpted upper shoe vamp & toe box
  const upper = addMesh(
    g,
    sculptTube(
      [
        [0, 0.052, -0.095, 0.046, 0.040],
        [0, 0.058, -0.030, 0.052, 0.044],
        [0, 0.048, 0.045, 0.052, 0.035],
        [0, 0.036, 0.108, 0.045, 0.024],
        [0, 0.025, 0.142, 0.026, 0.014],
      ],
      24,
      true
    ),
    shoeMat
  );
  upper.castShadow = true;
}

// ---------------------------------------------------------------------------
// Main Entrypoint: Builds the complete realistic seated person
// ---------------------------------------------------------------------------
export function buildPerson(scene, loader, texLoader, onReady) {
  const person = new THREE.Group();
  person.position.set(0, 0, -0.13);
  scene.add(person);

  // Procedural fabric & skin materials
  const cottonMaps = makeCottonPiqueMaps('#30364c');
  const twillMaps = makeTwillTrouserMaps();
  const skinMaps = makeSkinMaps('#a26e51');

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: skinMaps.map,
    bumpMap: skinMaps.bumpMap,
    bumpScale: 0.0014,
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.12,
    sheenColor: new THREE.Color(0x9a5c44),
    sheenRoughness: 0.85,
  });

  const nailMat = new THREE.MeshStandardMaterial({ color: 0xb98c74, roughness: 0.44, metalness: 0.02 });

  const trousersMat = new THREE.MeshPhysicalMaterial({
    map: twillMaps.map,
    bumpMap: twillMaps.bumpMap,
    bumpScale: 0.0024,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.20,
    sheenColor: new THREE.Color(0x4a505e),
    sheenRoughness: 0.88,
  });

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.48, metalness: 0.06 });

  // Load photo shirt texture & color-match the cotton pique fabric automatically
  const shirtPhotoTex = texLoader.load('assets/polo.jpg', (tex) => {
    try {
      const img = tex.image;
      const sc = document.createElement('canvas');
      sc.width = 64;
      sc.height = 64;
      const sctx = sc.getContext('2d');
      // Sample clean mid-chest navy cloth area of polo.jpg
      sctx.drawImage(img, 360, 260, 260, 260, 0, 0, 64, 64);
      const d = sctx.getImageData(0, 0, 64, 64).data;
      let r = 0;
      let g = 0;
      let b = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      const hex = `#${[r / n, g / n, b / n]
        .map((v) => Math.max(0, Math.min(255, Math.round(v * 0.98))).toString(16).padStart(2, '0'))
        .join('')}`;
      const matched = makeCottonPiqueMaps(hex);
      poloMat.map = matched.map;
      poloMat.bumpMap = matched.bumpMap;
      poloMat.needsUpdate = true;
      collarMat.map = matched.map;
      collarMat.bumpMap = matched.bumpMap;
      collarMat.needsUpdate = true;
      if (onReady) onReady();
    } catch {
      // Fallback uses initial cottonMaps
    }
  });
  shirtPhotoTex.colorSpace = THREE.SRGBColorSpace;

  const poloMat = createUnifiedPoloMaterial(cottonMaps, shirtPhotoTex);
  const collarMat = new THREE.MeshPhysicalMaterial({
    map: cottonMaps.map,
    bumpMap: cottonMaps.bumpMap,
    bumpScale: 0.0022,
    roughness: 0.93,
    metalness: 0.0,
    sheen: 0.24,
    sheenColor: new THREE.Color(0x525c7a),
    sheenRoughness: 0.86,
  });

  // 1. Unified continuous polo shirt (torso + shoulders + sleeves in ONE smooth mesh)
  const poloGeom = buildUnifiedPoloGeometry();
  addMesh(person, poloGeom, poloMat);

  // 2. Sculpted 3D folded polo collar & front placket buttons
  addPoloCollarAndPlacket(person, collarMat);

  // 3. Continuous seated pelvis/hip bridge under polo hem (eliminates hip/seat gap)
  const pelvis = addMesh(person, new THREE.SphereGeometry(1, 28, 20), trousersMat);
  pelvis.position.set(0, 0.542, 0.015);
  pelvis.scale.set(0.215, 0.095, 0.165);

  // 4. Arms, hands, trousers, and grounded shoes (both sides)
  for (const h of [-1, 1]) {
    const s = (rows) => rows.map(([x, ...rest]) => [x * h, ...rest]);

    // Trousers with subtle seated lap/knee/ankle fabric creases
    const legFold = (t, ang) => {
      let d = 0;
      // Soft hip/lap creases
      if (t < 0.25) d += Math.sin(t * 42 + ang * 2) * 0.003;
      // Gentle knee fabric bend
      if (t > 0.35 && t < 0.62) d += Math.sin((t - 0.35) * 34) * Math.cos(ang) * 0.0035;
      // Subtle ankle cuff break
      if (t > 0.86) d += Math.sin((t - 0.86) * 48) * 0.0025;
      return d;
    };
    addMesh(
      person,
      sculptTube(
        s([
          [0.098, 0.540, 0.00, 0.114, 0.116],
          [0.126, 0.562, 0.12, 0.125, 0.106],
          [0.140, 0.562, 0.25, 0.114, 0.096],
          [0.150, 0.540, 0.366, 0.095, 0.090],
          [0.150, 0.496, 0.405, 0.086, 0.086],
          [0.151, 0.410, 0.409, 0.074, 0.074],
          [0.148, 0.288, 0.389, 0.073, 0.077],
          [0.149, 0.172, 0.390, 0.062, 0.064],
          [0.148, 0.088, 0.405, 0.059, 0.061],
        ]),
        36,
        true,
        legFold
      ),
      trousersMat
    );

    // Grounded sculpted office shoe
    addSculptedShoe(person, h, shoeMat);

    // Sculpted arm emerging cleanly from inside the hollow sleeve cuff down to the wrist
    addMesh(
      person,
      sculptTube(
        s([
          [0.268, 0.995, -0.014, 0.064, 0.066],
          [0.291, 0.917, 0.001, 0.068, 0.067],
          [0.315, 0.827, 0.035, 0.061, 0.065],
          [0.326, 0.778, 0.078, 0.060, 0.060],
          [0.313, 0.756, 0.129, 0.064, 0.062],
          [0.286, 0.722, 0.213, 0.052, 0.049],
          [0.246, 0.686, 0.288, 0.035, 0.032],
          [0.234, 0.678, 0.304, 0.033, 0.026],
        ]),
        32,
        true
      ),
      skinMat
    );

    // Volumetric sculpted hand & jointed fingers resting gently on thigh
    addSculptedHand(person, h, skinMat, nailMat);
  }

  // 5. Head, Seamless Neck, Natural Eyes, 3D Short Hair & 3D Short Full Beard
  loader.load('assets/head.glb', ({ scene: model }) => {
    // Realistic eyes with upper-eyelid shadow & glossy cornea
    const realisticEyeTex = makeRealisticEyeTexture();
    const eyeMat = new THREE.MeshPhysicalMaterial({
      map: realisticEyeTex,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
    });

    new THREE.FileLoader().setResponseType('json').load('assets/eyes.json', (parts) => {
      for (const part of parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv, 2));
        g.setIndex(part.indices);
        g.computeVertexNormals();
        addMesh(model, g, eyeMat);
      }
      if (onReady) onReady();
    });

    // Load & enhance head-color.jpg (feathered hairline/beard + skin bump/roughness + 3D hair/beard)
    const headImg = new Image();
    headImg.onload = () => {
      const { colorMap, bumpMap, roughnessMap, darkMask, size, skinRGB } = enhanceHeadTextures(headImg);

      // Match arm/hand skin tone to the head/neck skin tone for zero colour mismatch
      const matchedSkinHex = `#${skinRGB
        .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
        .join('')}`;
      const matchedSkin = makeSkinMaps(matchedSkinHex);
      skinMat.map = matchedSkin.map;
      skinMat.bumpMap = matchedSkin.bumpMap;
      skinMat.needsUpdate = true;

      model.traverse((o) => {
        if (o.isMesh && o.name === 'LeePerrySmith') {
          const p = o.geometry.attributes.position;
          // Seamlessly morph lower LeePerrySmith bust into a clean natural neck cylinder
          // that tucks smoothly inside the 3D polo collar (zero step, zero seam!)
          for (let i = 0; i < p.count; i++) {
            let x = p.getX(i);
            let y = p.getY(i);
            let z = p.getZ(i);
            if (y < -1.10) {
              const blend = THREE.MathUtils.smoothstep(-y, 1.10, 2.35);
              const deepBlend = THREE.MathUtils.smoothstep(-y, 2.1, 3.8);
              const cx = -0.05;
              const cz = -0.34;
              const dx = x - cx;
              const dz = z - cz;
              const ang = Math.atan2(dz, dx);
              const targetR = THREE.MathUtils.lerp(1.26, 1.12, deepBlend);
              const tx = cx + Math.cos(ang) * targetR;
              const tz = cz + Math.sin(ang) * (targetR * 1.04);
              x = THREE.MathUtils.lerp(x, tx, blend);
              z = THREE.MathUtils.lerp(z, tz, blend);
              // Keep base tucked cleanly inside upper chest/collar
              if (y < -2.4) y = -2.4 + (y + 2.4) * 0.45;
              p.setXYZ(i, x, y, z);
            }
          }
          o.geometry.computeVertexNormals();

          // Add 3D hair & beard volume displacement + layered 3D hair/beard strand tufts
          const strands = buildHairAndBeardStrands(o, darkMask, size);
          model.add(strands);

          o.material = new THREE.MeshPhysicalMaterial({
            map: colorMap,
            bumpMap,
            bumpScale: 0.0022,
            roughnessMap,
            roughness: 1.0,
            metalness: 0.0,
            sheen: 0.12,
            sheenColor: new THREE.Color(0x9a5c44),
            sheenRoughness: 0.85,
          });
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });

      // Add subtle 3D upper eyelid rims & lash line for relaxed, lifelike eyes
      addEyelidRims(model, matchedSkinHex);

      if (onReady) onReady();
    };
    headImg.src = 'assets/head-color.jpg';

    model.scale.setScalar(0.053);
    // Centered cleanly over the sculpted polo collar (neck center at z = -0.044)
    model.position.set(0.004, 1.258, -0.026);
    person.add(model);
  });

  return person;
}
