// ============================================================
// NFS MW — 3D CAR BUILDER (Three.js procedural geometry)
// Builds detailed 3D car meshes for all shape profiles:
// sedan, sports, muscle, supercar, hatch, gt
// ============================================================

const CarBuilder = (() => {

  // Shape profiles: dimensions per body type
  const SHAPES = {
    sedan:    { bL:3.8, bW:1.62, bH:0.55, rL:2.0,  rW:1.34, rH:0.52, rZ:0.25, rY:0.56, spoiler:false },
    sports:   { bL:3.6, bW:1.70, bH:0.46, rL:2.15, rW:1.40, rH:0.40, rZ:0.08, rY:0.46, spoiler:false },
    muscle:   { bL:4.0, bW:1.80, bH:0.56, rL:1.85, rW:1.45, rH:0.48, rZ:0.18, rY:0.53, spoiler:false },
    supercar: { bL:4.0, bW:1.90, bH:0.40, rL:2.35, rW:1.55, rH:0.34, rZ:0.00, rY:0.40, spoiler:true  },
    hatch:    { bL:3.4, bW:1.62, bH:0.56, rL:1.85, rW:1.34, rH:0.50, rZ:0.38, rY:0.56, spoiler:false },
    gt:       { bL:4.2, bW:1.86, bH:0.48, rL:2.30, rW:1.52, rH:0.42, rZ:0.08, rY:0.48, spoiler:true  },
  };

  function hexColor(hex) {
    return new THREE.Color(hex);
  }

  function makeMat(color, shininess = 100, emissive = 0x000000) {
    return new THREE.MeshPhongMaterial({ color: hexColor(color), shininess, emissive: new THREE.Color(emissive) });
  }

  function buildCar(carData, colorHex) {
    const group = new THREE.Group();
    const s = SHAPES[carData.shape] || SHAPES.sedan;
    const bodyColor = colorHex || carData.color || '#4488ff';
    const c = new THREE.Color(bodyColor);

    // ---- MATERIALS ----
    const bodyMat    = new THREE.MeshPhongMaterial({ color: c, shininess: 140, specular: new THREE.Color(0x777777) });
    const darkMat    = new THREE.MeshPhongMaterial({ color: c.clone().multiplyScalar(0.3), shininess: 60 });
    const glassMat   = new THREE.MeshPhongMaterial({ color: 0x88bbdd, transparent: true, opacity: 0.38, shininess: 220, specular: new THREE.Color(0xffffff) });
    const blackMat   = new THREE.MeshPhongMaterial({ color: 0x111111, shininess: 30 });
    const chromeMat  = new THREE.MeshPhongMaterial({ color: 0xbbbbbb, shininess: 220, specular: new THREE.Color(0xffffff) });
    const tireMat    = new THREE.MeshPhongMaterial({ color: 0x111111, shininess: 15 });
    const rimMat     = new THREE.MeshPhongMaterial({ color: 0xaaaaaa, shininess: 180, specular: new THREE.Color(0xffffff) });
    const headMat    = new THREE.MeshPhongMaterial({ color: 0xffffcc, emissive: new THREE.Color(0x887700), shininess: 200 });
    const tailMat    = new THREE.MeshPhongMaterial({ color: 0xff1111, emissive: new THREE.Color(0x880000), shininess: 150 });
    const brakeMat   = new THREE.MeshPhongMaterial({ color: 0x555566, shininess: 80 });
    const underbodyMat = new THREE.MeshPhongMaterial({ color: 0x1a1a1a, shininess: 10 });

    // ---- LOWER BODY ----
    const bodyGeo = new THREE.BoxGeometry(s.bL, s.bH, s.bW);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.set(0, 0.32, 0);
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    // ---- HOOD SLOPE (front) ----
    // Trapezoid hood using a tapered box approximation
    const hoodLen = s.bL / 2 - (s.rZ + s.rL / 2) + 0.45;
    const hoodGeo = new THREE.BoxGeometry(hoodLen, s.bH * 0.35, s.bW * 0.88);
    const hoodMesh = new THREE.Mesh(hoodGeo, bodyMat);
    hoodMesh.position.set((s.bL / 2 + s.rZ + s.rL / 2) / 2 - 0.28, 0.32 + s.bH / 2 + 0.08, 0);
    hoodMesh.rotation.z = -0.20;
    hoodMesh.castShadow = true;
    group.add(hoodMesh);

    // ---- TRUNK / BOOT (rear slope) ----
    const trunkLen = s.bL / 2 + s.rZ - s.rL / 2 + 0.2;
    const trunkGeo = new THREE.BoxGeometry(Math.max(trunkLen, 0.3), s.bH * 0.28, s.bW * 0.84);
    const trunkMesh = new THREE.Mesh(trunkGeo, bodyMat);
    trunkMesh.position.set(-(s.bL / 2 + s.rZ - s.rL / 2) / 2 + 0.15, 0.32 + s.bH / 2 + 0.07, 0);
    trunkMesh.rotation.z = 0.18;
    trunkMesh.castShadow = true;
    group.add(trunkMesh);

    // ---- CABIN (roofbox) ----
    const cabinGeo = new THREE.BoxGeometry(s.rL, s.rH, s.rW);
    const cabinMesh = new THREE.Mesh(cabinGeo, bodyMat);
    cabinMesh.position.set(s.rZ, s.rY, 0);
    cabinMesh.castShadow = true;
    group.add(cabinMesh);

    // ---- WINDSHIELD (front) ----
    const wsAngle = 0.6;
    const wsW = s.rH * 1.05, wsH = s.rW * 0.82;
    const wsGeo = new THREE.PlaneGeometry(wsW, wsH);
    const wsMesh = new THREE.Mesh(wsGeo, glassMat);
    wsMesh.position.set(s.rZ + s.rL / 2 - 0.04, s.rY + 0.04, 0);
    wsMesh.rotation.y = Math.PI / 2;
    wsMesh.rotation.z = -wsAngle;
    group.add(wsMesh);

    // ---- REAR WINDSHIELD ----
    const rwGeo = new THREE.PlaneGeometry(s.rH * 0.96, s.rW * 0.78);
    const rwMesh = new THREE.Mesh(rwGeo, glassMat);
    rwMesh.position.set(s.rZ - s.rL / 2 + 0.04, s.rY + 0.04, 0);
    rwMesh.rotation.y = Math.PI / 2;
    rwMesh.rotation.z = 0.52;
    group.add(rwMesh);

    // ---- SIDE WINDOWS ----
    [-1, 1].forEach(side => {
      const swGeo = new THREE.PlaneGeometry(s.rL * 0.88, s.rH * 0.75);
      const swMesh = new THREE.Mesh(swGeo, glassMat);
      swMesh.position.set(s.rZ, s.rY + 0.05, side * (s.rW / 2 + 0.01));
      swMesh.rotation.y = side * Math.PI / 2;
      group.add(swMesh);
    });

    // ---- FRONT BUMPER ----
    const fbGeo = new THREE.BoxGeometry(0.20, s.bH * 0.62, s.bW * 0.90);
    const fbMesh = new THREE.Mesh(fbGeo, darkMat);
    fbMesh.position.set(s.bL / 2 + 0.10, 0.20, 0);
    group.add(fbMesh);

    // Bumper lip (lower splitter)
    const lipGeo = new THREE.BoxGeometry(0.12, 0.06, s.bW * 0.78);
    const lipMesh = new THREE.Mesh(lipGeo, blackMat);
    lipMesh.position.set(s.bL / 2 + 0.14, 0.05, 0);
    group.add(lipMesh);

    // ---- REAR BUMPER ----
    const rbGeo = new THREE.BoxGeometry(0.20, s.bH * 0.62, s.bW * 0.90);
    const rbMesh = new THREE.Mesh(rbGeo, darkMat);
    rbMesh.position.set(-s.bL / 2 - 0.10, 0.20, 0);
    group.add(rbMesh);

    // ---- DIFFUSER ----
    const diffGeo = new THREE.BoxGeometry(0.55, 0.08, s.bW * 0.72);
    const diffMesh = new THREE.Mesh(diffGeo, blackMat);
    diffMesh.position.set(-s.bL / 2 + 0.28, 0.06, 0);
    diffMesh.rotation.z = 0.15;
    group.add(diffMesh);

    // ---- SIDE SKIRTS ----
    [-1, 1].forEach(side => {
      const skirtGeo = new THREE.BoxGeometry(s.bL * 0.80, 0.10, 0.10);
      const skirtMesh = new THREE.Mesh(skirtGeo, blackMat);
      skirtMesh.position.set(-0.05, 0.07, side * (s.bW / 2 + 0.05));
      group.add(skirtMesh);
    });

    // ---- HEADLIGHTS ----
    [-s.bW * 0.30, s.bW * 0.30].forEach(z => {
      // Lens housing
      const hlGeo = new THREE.BoxGeometry(0.08, 0.14, 0.26);
      const hl = new THREE.Mesh(hlGeo, headMat);
      hl.position.set(s.bL / 2 + 0.04, 0.37, z);
      group.add(hl);
      // DRL strip
      const drlGeo = new THREE.BoxGeometry(0.04, 0.03, 0.24);
      const drl = new THREE.Mesh(drlGeo, headMat);
      drl.position.set(s.bL / 2 + 0.07, 0.44, z);
      group.add(drl);
    });

    // ---- TAILLIGHTS ----
    [-s.bW * 0.30, s.bW * 0.30].forEach(z => {
      const tlGeo = new THREE.BoxGeometry(0.07, 0.13, 0.28);
      const tl = new THREE.Mesh(tlGeo, tailMat);
      tl.position.set(-s.bL / 2 - 0.03, 0.37, z);
      group.add(tl);
      // Light bar strip
      const barGeo = new THREE.BoxGeometry(0.04, 0.03, 0.26);
      const bar = new THREE.Mesh(barGeo, tailMat);
      bar.position.set(-s.bL / 2 - 0.06, 0.43, z);
      group.add(bar);
    });

    // ---- EXHAUST PIPES ----
    [-s.bW * 0.24, s.bW * 0.24].forEach(z => {
      const exGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10);
      const ex = new THREE.Mesh(exGeo, chromeMat);
      ex.rotation.z = Math.PI / 2;
      ex.position.set(-s.bL / 2 - 0.12, 0.10, z);
      group.add(ex);
      // Inner dark hole
      const holeGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.15, 10);
      const hole = new THREE.Mesh(holeGeo, blackMat);
      hole.rotation.z = Math.PI / 2;
      hole.position.set(-s.bL / 2 - 0.14, 0.10, z);
      group.add(hole);
    });

    // ---- GRILLE ----
    const grilleGeo = new THREE.BoxGeometry(0.05, 0.20, s.bW * 0.68);
    const grille = new THREE.Mesh(grilleGeo, blackMat);
    grille.position.set(s.bL / 2 + 0.02, 0.27, 0);
    group.add(grille);
    // Chrome grille trim
    const gTrimGeo = new THREE.BoxGeometry(0.04, 0.22, s.bW * 0.70);
    const gTrim = new THREE.Mesh(gTrimGeo, chromeMat);
    gTrim.position.set(s.bL / 2 + 0.01, 0.27, 0);
    group.add(gTrim);

    // ---- HOOD SCOOP (turbocharged / muscle cars) ----
    if (carData.shape === 'muscle' || carData.shape === 'supercar' || carData.id === 'supra' || carData.id === 'evoviii' || carData.id === 'wrxsti') {
      const scoopGeo = new THREE.BoxGeometry(0.6, 0.06, 0.3);
      const scoopMesh = new THREE.Mesh(scoopGeo, blackMat);
      scoopMesh.position.set(s.bL * 0.18, 0.32 + s.bH / 2 + 0.16, 0);
      group.add(scoopMesh);
      const scoopFrontGeo = new THREE.BoxGeometry(0.06, 0.10, 0.3);
      const scoopFront = new THREE.Mesh(scoopFrontGeo, blackMat);
      scoopFront.position.set(s.bL * 0.18 + 0.33, 0.32 + s.bH / 2 + 0.12, 0);
      scoopFront.rotation.z = -0.4;
      group.add(scoopFront);
    }

    // ---- REAR WING / SPOILER ----
    if (s.spoiler || carData.class === 'S') {
      const wingGeo = new THREE.BoxGeometry(0.09, 0.26, s.bW * 0.88);
      const wing = new THREE.Mesh(wingGeo, darkMat);
      wing.position.set(-s.bL / 2 + 0.38, 0.78, 0);
      group.add(wing);
      // Wing endplates
      [-s.bW * 0.42, s.bW * 0.42].forEach(z => {
        const epGeo = new THREE.BoxGeometry(0.28, 0.26, 0.07);
        const ep = new THREE.Mesh(epGeo, darkMat);
        ep.position.set(-s.bL / 2 + 0.38, 0.78, z);
        group.add(ep);
      });
      // Mounting pillars
      [-s.bW * 0.36, s.bW * 0.36].forEach(z => {
        const pilGeo = new THREE.BoxGeometry(0.05, 0.26, 0.06);
        const pil = new THREE.Mesh(pilGeo, darkMat);
        pil.position.set(-s.bL / 2 + 0.38, 0.65, z);
        group.add(pil);
      });
    }

    // ---- WHEELS (4 corners) ----
    const wheelOffsets = [
      [s.bL * 0.34,  0, -(s.bW / 2 + 0.15)],  // FR
      [s.bL * 0.34,  0,  (s.bW / 2 + 0.15)],  // FL
      [-s.bL * 0.34, 0, -(s.bW / 2 + 0.15)],  // RR
      [-s.bL * 0.34, 0,  (s.bW / 2 + 0.15)],  // RL
    ];

    wheelOffsets.forEach(([wx, wy, wz]) => {
      const outerZ = Math.sign(wz);

      // TIRE (outer)
      const tireGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.23, 20);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(wx, 0.33, wz);
      tire.castShadow = true;
      group.add(tire);

      // RIM FACE
      const rimFaceGeo = new THREE.CircleGeometry(0.28, 20);
      const rimFace = new THREE.Mesh(rimFaceGeo, rimMat);
      rimFace.position.set(wx, 0.33, wz + outerZ * 0.13);
      rimFace.rotation.y = outerZ > 0 ? 0 : Math.PI;
      group.add(rimFace);

      // RIM OUTER RING
      const rimRingGeo = new THREE.TorusGeometry(0.27, 0.025, 8, 20);
      const rimRing = new THREE.Mesh(rimRingGeo, chromeMat);
      rimRing.position.set(wx, 0.33, wz + outerZ * 0.12);
      group.add(rimRing);

      // SPOKES (5 spokes)
      for (let i = 0; i < 5; i++) {
        const spokeGeo = new THREE.BoxGeometry(0.035, 0.50, 0.040);
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.z = (i / 5) * Math.PI * 2 + Math.PI / 10;
        spoke.position.set(wx, 0.33, wz + outerZ * 0.12);
        group.add(spoke);
      }

      // CENTER CAP
      const capGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12);
      const cap = new THREE.Mesh(capGeo, chromeMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(wx, 0.33, wz + outerZ * 0.13);
      group.add(cap);

      // BRAKE DISC (visible inside tire)
      const discGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.035, 18);
      const disc = new THREE.Mesh(discGeo, brakeMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(wx, 0.33, wz + outerZ * 0.06);
      group.add(disc);

      // BRAKE CALIPER
      const calGeo = new THREE.BoxGeometry(0.10, 0.12, 0.10);
      const calMat2 = new THREE.MeshPhongMaterial({ color: 0xff2200, shininess: 80 }); // red caliper
      const cal = new THREE.Mesh(calGeo, calMat2);
      cal.position.set(wx, 0.24, wz + outerZ * 0.08);
      group.add(cal);

      // WHEEL ARCH (inner lip)
      const archGeo = new THREE.TorusGeometry(0.36, 0.04, 6, 20, Math.PI);
      const archMesh = new THREE.Mesh(archGeo, underbodyMat);
      archMesh.position.set(wx, 0.33, wz);
      archMesh.rotation.z = Math.PI / 2;
      group.add(archMesh);
    });

    // ---- UNDERBODY PANEL ----
    const underbodyGeo = new THREE.BoxGeometry(s.bL * 0.90, 0.05, s.bW * 0.85);
    const underbody = new THREE.Mesh(underbodyGeo, underbodyMat);
    underbody.position.set(0, 0.06, 0);
    group.add(underbody);

    // ---- DOOR HANDLES ----
    [-1, 1].forEach(side => {
      const dhGeo = new THREE.BoxGeometry(0.22, 0.04, 0.06);
      const dh = new THREE.Mesh(dhGeo, chromeMat);
      dh.position.set(s.rZ - 0.1, s.rY - 0.05, side * (s.rW / 2 + 0.01));
      group.add(dh);
      // door panel crease
      const dcGeo = new THREE.BoxGeometry(s.bL * 0.7, 0.015, 0.05);
      const dc = new THREE.Mesh(dcGeo, new THREE.MeshPhongMaterial({ color: c.clone().multiplyScalar(0.7), shininess: 60 }));
      dc.position.set(0, 0.32 + 0.10, side * (s.bW / 2 + 0.01));
      group.add(dc);
    });

    // ---- SIDE MIRRORS ----
    [-1, 1].forEach(side => {
      const mirGeo = new THREE.BoxGeometry(0.10, 0.07, 0.14);
      const mir = new THREE.Mesh(mirGeo, darkMat);
      mir.position.set(s.rZ + s.rL / 2 - 0.15, s.rY + s.rH / 2 + 0.01, side * (s.rW / 2 + 0.12));
      group.add(mir);
      // Mirror glass
      const mirGlassGeo = new THREE.PlaneGeometry(0.09, 0.06);
      const mirGlass = new THREE.Mesh(mirGlassGeo, glassMat);
      mirGlass.position.set(s.rZ + s.rL / 2 - 0.15, s.rY + s.rH / 2 + 0.01, side * (s.rW / 2 + 0.19));
      mirGlass.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(mirGlass);
    });

    // ---- ANTENNA (sedan only) ----
    if (carData.shape === 'sedan' || carData.shape === 'hatch') {
      const antGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.35, 6);
      const ant = new THREE.Mesh(antGeo, blackMat);
      ant.position.set(-s.bL * 0.05, s.rY + s.rH / 2 + 0.18, s.rW / 2 - 0.1);
      group.add(ant);
    }

    // Name tag (invisible, for identification)
    group.userData = { carId: carData.id, carName: carData.name };

    return group;
  }

  return { buildCar };
})();
