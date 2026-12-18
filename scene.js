
    import * as THREE from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    let redraw=true;
    THREE.DefaultLoadingManager.onLoad=()=>{redraw=true};
    const container = document.getElementById('canvas-wrap');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x393c40);

    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.05, 40);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change',()=>{redraw=true});
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.65;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.94;

    // --- Procedural Textures ---
    function makeTileTexture() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#e5dfd4';
      ctx.fillRect(0, 0, 512, 512);
      // Subtle ceramic speckle
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(140,128,112,0.05)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
      }
      ctx.strokeStyle = '#c5bdb0';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 508, 508);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(9, 8);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function makeWoodTexture(base = '#9a6537', grain = '#7a4b24') {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = grain;
      ctx.globalAlpha = 0.25;
      for (let y = 0; y < 256; y += 5) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(85, y + Math.sin(y * 0.1) * 4, 170, y - Math.cos(y * 0.1) * 4, 256, y);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    function makeUmbrellaTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f3f6fa';
      ctx.fillRect(0, 0, 256, 512);
      ctx.fillStyle = '#1e4a96';
      ctx.fillRect(0, 0, 128, 512);
      ctx.save();
      ctx.translate(185, 256);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#1e3a6e';
      ctx.font = 'bold 28px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PHARMACY', 0, 0);
      ctx.restore();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // --- Materials ---
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe9de, roughness: 0.88, metalness: 0.0 });
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.92 });
    const floorMat = new THREE.MeshStandardMaterial({ map: makeTileTexture(), roughness: 0.35, metalness: 0.04 });
    const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.45, metalness: 0.05 });
    const skirtingMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#7c5230', '#5c3a1e'), roughness: 0.55 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0xbcb9b3, roughness: 0.88 });
    const blackPlasticMat = new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.42, metalness: 0.12 });
    const meshBackMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.82 });
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.38, metalness: 0.08 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe7e8, roughness: 0.08, metalness: 0.05, transmission: 0.65, transparent: true, opacity: 0.72
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4b5a7, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x342a22, roughness: 0.80 });
    const poloMat = new THREE.MeshStandardMaterial({ color: 0x34394d, roughness: 0.82 });
    const trousersMat = new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18191d, roughness: 0.48 });

    // --- Room Shell (Closed 4.6m x 4.0m x 2.75m room) ---
    const roomW = 4.6, roomD = 4.0, roomH = 2.75;
    const roomGroup = new THREE.Group();
    scene.add(roomGroup);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    roomGroup.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = roomH;
    roomGroup.add(ceiling);

    // Recessed LED ceiling panel
    const lightPanel = new THREE.Mesh(
      new RoundedBoxGeometry(1.1, 0.03, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff7e8, emissiveIntensity: 1.4 })
    );
    lightPanel.position.set(0, roomH - 0.015, 0.1);
    roomGroup.add(lightPanel);

    function addWall(w, h, x, y, z, ry) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.receiveShadow = true;
      roomGroup.add(m);
      // Skirting board
      const sk = new THREE.Mesh(new RoundedBoxGeometry(w, 0.1, 0.02), skirtingMat);
      sk.position.set(x, 0.05, z);
      sk.rotation.y = ry;
      sk.translateZ(0.01);
      sk.receiveShadow = true;
      roomGroup.add(sk);
    }

    addWall(roomW, roomH, 0, roomH / 2, -roomD / 2, 0);              // Back wall
    addWall(roomW, roomH, 0, roomH / 2, roomD / 2, Math.PI);         // Front wall
    addWall(roomD, roomH, -roomW / 2, roomH / 2, 0, Math.PI / 2);    // Left wall
    addWall(roomD, roomH, roomW / 2, roomH / 2, 0, -Math.PI / 2);    // Right wall

    // Office door on left wall for realism
    const door = new THREE.Mesh(new RoundedBoxGeometry(0.04, 2.08, 0.88), woodMat);
    door.position.set(-roomW / 2 + 0.02, 1.04, 0.85);
    roomGroup.add(door);

    // --- Carved Wooden Armchair / Bench behind the person ---
    const bench = new THREE.Group();
    bench.position.set(0.47, 0, -1.05);
    bench.scale.x = 0.81;
    scene.add(bench);

    // Seat frame
    const benchFrame = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.1, 0.62), woodMat);
    benchFrame.position.set(0, 0.42, 0);
    benchFrame.castShadow = true; benchFrame.receiveShadow = true;
    bench.add(benchFrame);

    // Grey seat cushion
    const benchCushion = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.11, 0.58), cushionMat);
    benchCushion.position.set(0, 0.52, 0.01);
    benchCushion.castShadow = true; benchCushion.receiveShadow = true;
    bench.add(benchCushion);

    // 4 wooden legs
    [[-0.63, -0.26], [0.63, -0.26], [-0.63, 0.26], [0.63, 0.26]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.44, 0.07), woodMat);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      bench.add(leg);
    });

    // Curved wooden side arms + backrest
    const benchBack = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.34, 0.06), woodMat);
    benchBack.position.set(0, 0.7, -0.28);
    benchBack.castShadow = true;
    bench.add(benchBack);

    const loader = new GLTFLoader();
    loader.load('assets/carved-arm.glb', ({scene: model}) => {
      for (const x of [-.65,.65]) {
        const part=model.clone();part.rotation.set(Math.PI/2,-Math.PI/2,0,'YXZ');
        part.position.x=x;part.traverse(m=>{if(m.isMesh){m.material=woodMat;m.castShadow=true}});bench.add(part);
      }
    });
    // --- Side Table with Glass Top (Right side) ---
    const sideTable = new THREE.Group();
    sideTable.position.set(1.38, 0, -0.75);
    scene.add(sideTable);

    for(const x of [-.29,.29]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(.035,.035,.56),blackPlasticMat);
      rail.position.set(x,.563,0);sideTable.add(rail);
    }
    for(const z of [-.26,.26]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(.62,.035,.035),blackPlasticMat);
      rail.position.set(0,.563,z);sideTable.add(rail);
    }

    const glassTop = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.015, 0.52), glassMat);
    glassTop.position.y = 0.585;
    sideTable.add(glassTop);

    [[-0.28, -0.24], [0.28, -0.24], [-0.28, 0.24], [0.28, 0.24]].forEach(([lx, lz]) => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 12), blackPlasticMat);
      l.position.set(lx, 0.28, lz);
      l.castShadow = true;
      sideTable.add(l);
    });

    // --- Folded Blue-and-White Umbrella leaning at far right ---
    const umbrella = new THREE.Group();
    umbrella.position.set(1.026, 0.51, -0.57);
    umbrella.rotation.z = -0.115;
    umbrella.rotation.x = 0.06;
    const umbBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.052, 0.88, 16),
      new THREE.MeshStandardMaterial({ map: makeUmbrellaTexture(), roughness: 0.55 })
    );
    umbBody.castShadow = true;
    umbrella.add(umbBody);
    const umbHandle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 10, 18, Math.PI), blackPlasticMat);
    umbHandle.position.set(0.04, 0.44, 0);
    umbrella.add(umbHandle);
    const umbTip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.08, 8), blackPlasticMat);
    umbTip.position.y = -0.47;
    umbrella.add(umbTip);
    scene.add(umbrella);

    // --- Floor Cables (right side near bench leg) ---
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.58, 0.008, -0.92),
      new THREE.Vector3(0.75, 0.008, -1.05),
      new THREE.Vector3(0.92, 0.008, -0.95),
      new THREE.Vector3(1.14, 0.008, -1.18),
      new THREE.Vector3(1.42, 0.008, -1.35)
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 32, 0.008, 8, false), blackPlasticMat);
    scene.add(cable);

    // --- Foreground Office Desk (dark tabletop visible at bottom-right in photo) ---
    const desk = new THREE.Group();
    desk.position.set(0.65, 0, 1.16);desk.rotation.y=.065;
    scene.add(desk);

    const deskTop = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.045, 0.72), deskMat);
    deskTop.position.y = 0.74;
    deskTop.castShadow = true; deskTop.receiveShadow = true;
    desk.add(deskTop);

    [[-0.72, -0.3], [0.72, -0.3], [-0.72, 0.3], [0.72, 0.3]].forEach(([lx, lz]) => {
      const dl = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.74, 0.05), blackPlasticMat);
      dl.position.set(lx, 0.37, lz);
      dl.castShadow = true;
      desk.add(dl);
    });

    // --- Black Office Chair ---
    const chair = new THREE.Group();
    chair.position.set(0, 0, -0.15);
    scene.add(chair);

    // 5-star caster base
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 16), blackPlasticMat);
    hub.position.y = 0.25;
    chair.add(hub);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.032, 0.04), blackPlasticMat);
      spoke.position.set(Math.cos(a) * 0.16, 0.071, Math.sin(a) * 0.16);
      spoke.rotation.y = -a;
      chair.add(spoke);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 12), blackPlasticMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.cos(a) * 0.3, 0.028, Math.sin(a) * 0.3);
      chair.add(wheel);
    }

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.08, 0.5), meshBackMat);
    seat.position.y = 0.46;
    seat.castShadow = true; seat.receiveShadow = true;
    chair.add(seat);

    const backrest = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.56, 0.05), meshBackMat);
    backrest.position.set(0, 0.78, -0.24);
    backrest.rotation.x = -0.08;
    backrest.castShadow = true;
    chair.add(backrest);

    // Curved armrests
    [-0.29, 0.29].forEach((ax) => {
      const armPost = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.24, 0.05), blackPlasticMat);
      armPost.position.set(ax, 0.58, -0.05);
      chair.add(armPost);
      const armPad = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.035, 0.34), blackPlasticMat);
      armPad.position.set(ax, 0.7, 0.02);
      armPad.castShadow = true;
      chair.add(armPad);
    });

    // --- Seated Person (Complete 3D Human Figure) ---
    const person = new THREE.Group();
    person.position.set(0, 0, -0.13);
    scene.add(person);

    const vec = a=>new THREE.Vector3(...a);
    function surface(group,geometry,mat) {
      const m=new THREE.Mesh(geometry,mat);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;
    }
    function oval(group,mat,center,radii) {
      const m=surface(group,new THREE.SphereGeometry(1,36,28),mat);
      m.position.set(...center);m.scale.set(...radii);return m;
    }
    // Elliptical sections interpolate along each limb, including the elbow and wrist.
    function sculpt(group,sections,mat,n=48) {
      const centers=sections.map(s=>vec(s.slice(0,3)));
      const path=new THREE.CatmullRomCurve3(centers,false,'centripetal');
      const profile=new THREE.CatmullRomCurve3(sections.map((s,i)=>vec([s[3],s[4],i*.1])),false,'catmullrom',.35);
      const vertices=[],indices=[],uv=[];const rows=(sections.length-1)*5;
      for(let j=0;j<=rows;j++) {
        const t=j/rows,c=path.getPoint(t),axis=path.getTangent(t).normalize(),r=profile.getPoint(t);
        const b=new THREE.Vector3().crossVectors(new THREE.Vector3(1,0,0),axis).normalize();
        const a=new THREE.Vector3().crossVectors(axis,b).normalize();
        for(let i=0;i<n;i++) {
          const ang=i*2*Math.PI/n;
          const p=c.clone().addScaledVector(a,r.x*Math.cos(ang)).addScaledVector(b,r.y*Math.sin(ang));
          vertices.push(p.x,p.y,p.z);uv.push(i/n,t);
          if(j<rows){let k=j*n+i,l=j*n+(i+1)%n;indices.push(k,k+n,l,l,k+n,l+n)}
        }
      }
      for(let i=1;i<n-1;i++){indices.push(0,i,i+1,rows*n,rows*n+i+1,rows*n+i)}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return surface(group,g,mat);
    }
    const cloth=new THREE.MeshStandardMaterial({color:0x33394d,roughness:.96});
    skinMat.color.setHex(0xd4b5a7);
    const torso=sculpt(person,[[0,.53,0,.17,.12],[0,.58,.008,.247,.165],[0,.603,.014,.257,.17],[0,.622,.008,.25,.164],[0,.65,.016,.248,.17],[0,.68,.007,.244,.165],[0,.72,.01,.238,.163],[0,.8,-.01,.229,.157],[0,.925,-.024,.244,.16],[0,1.035,-.028,.262,.15],[0,1.105,-.034,.254,.138],[0,1.145,-.03,.185,.103],[0,1.18,-.026,.091,.076]],poloMat);

    // Fit the photograph's fabric to the full torso. Front UVs track the
    // shoulder, chest and waist widths independently to preserve clothing folds.
    const shirtTexture=new THREE.TextureLoader().load('assets/polo.jpg');
    shirtTexture.colorSpace=THREE.SRGBColorSpace;
    const sourceRows=[[.53,875,575,276],[.58,847,575,285],[.65,733,570,274],[.8,546,565,278],[.93,350,569,274],[1.035,188,567,282],[1.105,103,569,259],[1.145,56,568,166],[1.18,26,568,92]];
    const posAttr=torso.geometry.attributes.position,uvAttr=torso.geometry.attributes.uv;
    for(let i=0;i<posAttr.count;i++){
      const y=posAttr.getY(i),j=Math.max(1,sourceRows.findIndex(r=>r[0]>=y)),a=sourceRows[j-1],b=sourceRows[j],t=THREE.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1);
      const x=Math.cos((i%48)/48*2*Math.PI),v=THREE.MathUtils.lerp(a[1],b[1],t);
      const back=Math.sin((i%48)/48*2*Math.PI)<0;
      uvAttr.setXY(i,(back?460+x*70:THREE.MathUtils.lerp(a[2],b[2],t)+x*THREE.MathUtils.lerp(a[3],b[3],t))/1280,1-(back?380+(1.15-y)*500:v)/939);
    }
    torso.material=new THREE.MeshStandardMaterial({map:shirtTexture,roughness:.96});
    for(const h of [-1,1]) {
      oval(person,poloMat,[.212*h,1.065,-.028],[.088,.083,.101]);
      const s=(rows)=>rows.map(([x,...rest])=>[x*h,...rest]);
      sculpt(person,s([[.095,.535,0,.107,.116],[.126,.563,.12,.124,.105],[.14,.563,.25,.111,.095],[.15,.541,.366,.092,.088],[.15,.498,.405,.084,.085],[.151,.411,.409,.071,.071],[.148,.29,.389,.072,.077],[.149,.172,.39,.056,.06],[.148,.078,.405,.055,.057]]),trousersMat);
      oval(person,shoeMat,[h*.148,.052,.455],[.068,.052,.124]);
      sculpt(person,s([[.242,1.079,-.034,.060,.064],[.269,1.01,-.015,.066,.070],[.291,.917,.001,.070,.069],[.315,.827,.035,.062,.066],[.326,.778,.078,.061,.061],[.313,.756,.129,.065,.063],[.286,.722,.213,.053,.05],[.243,.683,.292,.034,.033],[.229,.673,.315,.035,.027]]),skinMat);
      sculpt(person,s([[.167,1.108,-.028,.055,.089],[.210,1.095,-.028,.076,.101],[.248,1.054,-.02,.084,.104],[.277,.984,-.012,.084,.09],[.291,.934,-.002,.08,.085],[.293,.924,0,.081,.084]]),poloMat);
      sculpt(person,s([[.292,.938,-.003,.081,.085],[.294,.925,0,.081,.085],[.295,.918,.002,.078,.082]]),cloth);
      sculpt(person,s([[.244,.684,.29,.03,.025],[.229,.673,.314,.037,.026],[.21,.66,.342,.045,.025],[.195,.647,.365,.044,.021],[.19,.641,.375,.038,.016]]),skinMat);
      for(let i=0;i<4;i++) {
        const x=.162+i*.020,len=[.075,.082,.077,.061][i];
        const nail=oval(person,new THREE.MeshStandardMaterial({color:0xe2c8be,roughness:.58}),[h*(x-.016),.605,.379+len],[.006,.0025,.007]);nail.rotation.x=.65;
        sculpt(person,s([[x+.01,.649,.357,.012,.014],[x,.641,.377,.011,.013],[x-.011,.626,.38+len*.46,.01,.011],[x-.016,.608,.38+len*.82,.009,.009],[x-.017,.599,.38+len,.006,.007],[x-.017,.597,.383+len,.001,.001]]),skinMat,16);
      }
      sculpt(person,s([[.196,.667,.322,.021,.019],[.177,.664,.332,.018,.016],[.149,.655,.349,.013,.012],[.139,.648,.36,.011,.01],[.136,.647,.364,.003,.003]]),skinMat,20);
    }
    // The collar, buttons, seam stitching and crest are registered to the shirt's UVs.
    const texLoader=new THREE.TextureLoader();
    loader.load('assets/head.glb',({scene:model})=>{
      const eyeTexture=texLoader.load('assets/eye.jpg');eyeTexture.colorSpace=THREE.SRGBColorSpace;
      const eyeMat=new THREE.MeshStandardMaterial({map:eyeTexture,roughness:.48,side:THREE.DoubleSide});
      new THREE.FileLoader().setResponseType('json').load('assets/eyes.json',parts=>{
        for(const part of parts){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));g.setIndex(part.indices);g.computeVertexNormals();surface(model,g,eyeMat)}
        redraw=true;
      });
      const tex=texLoader.load('assets/head-color.jpg');tex.flipY=true;tex.colorSpace=THREE.SRGBColorSpace;
      model.traverse(o=>{if(o.isMesh&&o.name==="LeePerrySmith"){const p=o.geometry.attributes.position;
        for(let i=0;i<p.count;i++){const y=p.getY(i),blend=THREE.MathUtils.smoothstep(-y,1.25,3.8);p.setXYZ(i,p.getX(i)*(1-.55*blend),y,p.getZ(i)*(1-.32*blend))}
        o.geometry.computeVertexNormals();o.material=new THREE.MeshStandardMaterial({map:tex,roughness:.76});o.castShadow=true;o.receiveShadow=true}});
      const hairTex=texLoader.load('assets/hair.jpg');hairTex.wrapS=hairTex.wrapT=THREE.RepeatWrapping;hairTex.colorSpace=THREE.SRGBColorSpace;
      hairMat.color.setHex(0xffffff);hairMat.map=hairTex;hairMat.metalness=.03;hairMat.needsUpdate=true;
      loader.load('assets/hair.glb',({scene:hairModel})=>{
        hairModel.traverse(h=>{if(h.isMesh){h.material=hairMat;h.castShadow=true;h.receiveShadow=true}});
        model.add(hairModel);redraw=true;
      });
      model.scale.setScalar(.053);model.position.set(.004,1.256,-.050);person.add(model);
    });
    // --- Lighting ---
    const hemiLight = new THREE.HemisphereLight(0xfff8ed, 0xe0d4c8, 1.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
    keyLight.position.set(0.8, 2.55, 1.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const fillLight = new THREE.PointLight(0xfff2dc, 0.65, 8);
    fillLight.position.set(-1.3, 2.2, 0.5);
    scene.add(fillLight);

    const refAspect=1280/939;
    const photoPos=vec([.045,1.14,1.19]),photoLook=vec([.045,.919,-.08]);
    const photoCamera=new THREE.PerspectiveCamera(33,refAspect,.025,40);
    photoCamera.position.copy(photoPos);photoCamera.lookAt(photoLook);photoCamera.updateMatrixWorld();
    // Calibrated photographic relief. Reproject the measured depth along the original
    // camera rays so the collar, fingertips and room edges register in the source view.
    const relief=new THREE.Group();
    scene.add(relief);
    const reliefMats=[];
    const imageReady=url=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url});
    function makeRelief(depth,img,foreground) {
      const w=256,h=188,c=document.createElement('canvas');c.width=w+1;c.height=h+1;
      const ctx=c.getContext('2d');ctx.drawImage(depth,0,0,w+1,h+1);const values=ctx.getImageData(0,0,w+1,h+1).data;
      const points=[],uv=[],triangles=[];const dir=new THREE.Vector3();photoCamera.getWorldDirection(dir);
      for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
        const i=y*(w+1)+x, u=x/w,v=y/h;
        const ray=vec([u*2-1,1-v*2,.5]).unproject(photoCamera).sub(photoPos).normalize();
        const d=(2.65-values[i*4]/255*1.72)-(foreground?.001:0);
        const point=ray.multiplyScalar(d/ray.dot(dir)).add(photoPos);points.push(...point.toArray());uv.push(u,1-v);
        if(x<w&&y<h)triangles.push(i,i+w+1,i+1,i+1,i+w+1,i+w+2);
      }
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(triangles);g.computeVertexNormals();
      const map=new THREE.Texture(img);map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true;
      const mat=new THREE.MeshBasicMaterial({map,toneMapped:false,transparent:true,alphaTest:foreground?.02:0,depthWrite:false,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(g,mat);mesh.renderOrder=foreground?101:100;mesh.frustumCulled=false;mat.depthTest=false;relief.add(mesh);reliefMats.push(mat);
    }
    const originalObjects=scene.children.filter(o=>o!==relief&&!o.isLight);
    let active='photo',warm=true,locked=true,transition=null;
    const names={photo:'Photo Angle',quarter:'3/4 Room',side:'Side View',rear:'Rear View',person:'Person Close-Up',top:'Top-Down'};
    const presets={
      photo:[photoPos,photoLook,33],
      quarter:[vec([5,4.35,6.35]),vec([0,1.13,0]),39],
      side:[vec([-8.1,3.55,1.1]),vec([0,1.18,0]),38],
      rear:[vec([1.25,3.8,-8.25]),vec([0,1.13,0]),39],
      person:[vec([.31,1.32,1.50]),vec([0,.970,-.065]),40],
      top:[vec([0,9,.001]),vec([0,.6,0]),34]
    };
    // Opaque inside faces retain a closed room. From outside, show the reverse
    // faces as translucent architectural panels, with a continuous edge frame.
    for(const obj of [...roomGroup.children]){
      if(!obj.geometry?.isBufferGeometry||obj.geometry.type!=='PlaneGeometry')continue;
      const shell=new THREE.Mesh(obj.geometry,new THREE.MeshBasicMaterial({color:0xc2bbb1,side:THREE.BackSide,transparent:true,opacity:.075,depthWrite:false}));
      obj.add(shell);
      const outline=new THREE.LineSegments(new THREE.EdgesGeometry(obj.geometry),new THREE.LineBasicMaterial({color:0x88847b,transparent:true,opacity:.48}));
      obj.add(outline);
    }
    // Ground contact shadows under furniture remain soft in all inspection views.
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
    const shadowCtx=shadowCanvas.getContext('2d'),grad=shadowCtx.createRadialGradient(64,64,3,64,64,64);
    grad.addColorStop(0,'rgba(38,28,21,.48)');grad.addColorStop(.55,'rgba(44,34,25,.23)');grad.addColorStop(1,'rgba(44,34,25,0)');
    shadowCtx.fillStyle=grad;shadowCtx.fillRect(0,0,128,128);
    for(const [x,z,w,d] of [[0,-.08,1.14,1.15],[.47,-1.05,1.5,.87],[1.38,-.75,.85,.85],[.65,1.16,1.85,1.05]]){
      const o=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));
      o.rotation.x=-Math.PI/2;o.position.set(x,.002,z);roomGroup.add(o);
    }
    const btnCeiling=document.querySelector('#btn-ceiling'),btnLight=document.querySelector('#btn-light'),btnOrbit=document.querySelector('#btn-orbit');
    const stage=document.querySelector('#stage');
    function setCeiling(closed){redraw=true;ceiling.visible=lightPanel.visible=closed;document.querySelector('#ceilingstate').textContent=closed?'Closed':'Cutaway';btnCeiling.querySelector('i').classList.toggle('on',closed);btnCeiling.setAttribute('aria-pressed',String(closed))}
    let preferredCeiling=true;
    btnCeiling.onclick=()=>{preferredCeiling=!ceiling.visible;setCeiling(preferredCeiling)};
    btnLight.onclick=()=>{
      redraw=true;warm=!warm;keyLight.color.setHex(warm?0xfff4e0:0xe1ecff);hemiLight.color.setHex(warm?0xfff8ed:0xe4eeff);fillLight.color.setHex(warm?0xfff2dc:0xf3f8ff);
      reliefMats.forEach(m=>m.color.setHex(warm?0xfffcf8:0xeaf3ff));
      document.querySelector('#lightstate').textContent=warm?'Warm':'Daylight';btnLight.querySelector('i').classList.toggle('on',warm);btnLight.setAttribute('aria-pressed',String(warm))
    };
    function fit(preset){
      const [pos,look,fov]=presets[preset],aspect=stage.clientWidth/stage.clientHeight;
      const minimum=preset==='photo'?refAspect:preset==='person'?.9:1.55;
      const actual=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))*Math.max(1,minimum/aspect)));
      return {pos,look,fov:actual}
    }
    function orbit(off){controls.autoRotate=off;controls.autoRotateSpeed=1;btnOrbit.classList.toggle('active',off);btnOrbit.setAttribute('aria-pressed',String(off))}
    function setPreset(name,instant=false){
      active=name;locked=true;orbit(false);
      setCeiling(name==='top'?false:preferredCeiling);
      const p=fit(name);transition=instant?null:{...p,start:performance.now(),from:camera.position.clone(),focus:controls.target.clone(),f:camera.fov};
      if(instant){camera.position.copy(p.pos);controls.target.copy(p.look);camera.fov=p.fov;camera.updateProjectionMatrix();controls.update()}
      document.querySelectorAll('[data-cam]').forEach(b=>{b.classList.toggle('active',b.dataset.cam===name);b.setAttribute('aria-pressed',String(b.dataset.cam===name))});
      document.querySelector('#viewname').textContent=names[name];
    }
    function free(){locked=false;transition=null;document.querySelector('#viewname').textContent='Free orbit';document.querySelectorAll('[data-cam]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')})}
    controls.addEventListener('start',free);
    btnOrbit.onclick=()=>{free();orbit(!controls.autoRotate)};
    document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>setPreset(b.dataset.cam));
    document.querySelector('#btn-ref').onclick=e=>{const el=document.querySelector('#ref-card');el.hidden=!el.hidden;e.currentTarget.setAttribute('aria-pressed',String(!el.hidden))};
    const dialog=document.querySelector('#refdialog');document.querySelector('#expandref').onclick=()=>dialog.showModal();document.querySelector('#closeref').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
    document.querySelector('#fullscreen').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.view').requestFullscreen()};
    for(const [id,k] of [['zoomin',.84],['zoomout',1.19]])document.querySelector('#'+id).onclick=()=>{locked=false;transition=null;const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*k,controls.minDistance,controls.maxDistance));camera.position.copy(controls.target).add(offset);controls.update()};
    new ResizeObserver(()=>{camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight);if(locked)setPreset(active,true)}).observe(stage);
    setPreset('photo',true);
    Promise.all(['assets/depth.png','assets/room_source.jpg','assets/cutout.png'].map(imageReady)).then(([depth,background,cutout])=>{makeRelief(depth,background,false);makeRelief(depth,cutout,true);redraw=true});
    const photoDir=photoPos.clone().sub(photoLook).normalize(),direction=new THREE.Vector3();
    function animate(){
      requestAnimationFrame(animate);
      if(transition){const t=Math.min(1,(performance.now()-transition.start)/560),s=t*t*(3-2*t);
        redraw=true;camera.position.lerpVectors(transition.from,transition.pos,s);controls.target.lerpVectors(transition.focus,transition.look,s);
        camera.fov=THREE.MathUtils.lerp(transition.f,transition.fov,s);camera.updateProjectionMatrix();if(t===1)transition=null;
      }
      controls.update();
      if(!redraw)return;redraw=false;
      const angle=direction.copy(camera.position).sub(controls.target).normalize().angleTo(photoDir);
      const deviation=Math.max(angle*4,camera.position.distanceTo(photoPos)*1.6,controls.target.distanceTo(photoLook)*2);
      const alpha=active==='photo'||transition?1-THREE.MathUtils.smoothstep(deviation,.03,.38):0;
      relief.visible=alpha>.001;
      reliefMats.forEach(m=>{m.opacity=alpha});
      originalObjects.forEach(o=>{o.visible=!(alpha>.999&&relief.children.length)});
      scene.background.setHex(alpha>.999?0x292a2d:0x393c40);
      renderer.render(scene,camera)
    }
    animate();
