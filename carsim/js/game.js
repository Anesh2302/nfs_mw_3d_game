// ============================================================
// NFS MW — 3D DRIVING GAME ENGINE
// Three.js scene: track, buildings, streetlights, chase cam,
//   police AI, physics, lap timing, HUD
// ============================================================

const DriveGame = (() => {

  // Three.js handles
  let renderer = null, scene = null, camera = null, clock = null;
  let animId = null;

  // Scene objects
  let playerCarMesh = null;
  let playerWheels = [];  // wheel meshes for spinning
  let policeMeshes = [];
  let skidMarks = [];
  let nitroParticles = [];
  let speedLines = [];

  // Game state
  const car = {
    x: 80, y: 0, z: 0,
    angle: 0,           // degrees
    speed: 0,           // km/h
    rpm: 800,
    gear: 1,
    nitro: 100,
    lapCount: 0,
    lapStart: 0,
    bestLap: Infinity,
    dist: 0,
  };

  const policeUnits = [];
  let heat = 0;
  let raceActive = false;
  let topSpeed = 0;
  let bustedLocked = false;
  let lapComplete = false;
  let prevGear = 1;

  // Track waypoints (generated once)
  let trackWaypoints = [];

  // Callbacks to UI
  let onHUD = null;        // fn(hudData)
  let onBusted = null;     // fn()
  let onLap = null;        // fn(lapTime, bestLap)
  let onGearShift = null;  // fn(newGear, up)

  // ---- BUILD TRACK WAYPOINTS ----
  function buildWaypoints() {
    const pts = [];
    const STEPS = 400;
    for (let i = 0; i < STEPS; i++) {
      const t = (i / STEPS) * Math.PI * 2;
      const rx = 90, ry = 60;
      // Chicane bumps for interest
      const wobble = Math.sin(t * 3) * 8 + Math.cos(t * 7) * 3;
      pts.push(new THREE.Vector3(
        Math.cos(t) * rx + Math.cos(t * 2.3) * wobble,
        0,
        Math.sin(t) * ry + Math.sin(t * 2.3) * wobble * 0.6
      ));
    }
    return pts;
  }

  // ---- INIT SCENE ----
  function init(canvas, carData, colorHex, callbacks) {
    onHUD = callbacks.onHUD;
    onBusted = callbacks.onBusted;
    onLap = callbacks.onLap;
    onGearShift = callbacks.onGearShift;

    // Reset state
    car.x = 80; car.y = 0; car.z = 0;
    car.angle = 90; car.speed = 0; car.rpm = 800; car.gear = 1;
    car.nitro = 100; car.lapCount = 0; car.lapStart = Date.now();
    car.bestLap = Infinity; car.dist = 0;
    heat = 0; topSpeed = 0; policeUnits.length = 0; policeMeshes = [];
    bustedLocked = false; lapComplete = false; prevGear = 1;

    trackWaypoints = buildWaypoints();

    // Dispose old
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (renderer) { renderer.dispose(); renderer = null; }

    // Create renderer
    const container = canvas.parentElement;
    const W = container.clientWidth || 900;
    const H = container.clientHeight || 540;
    canvas.width = W; canvas.height = H;

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x07080f, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0c18, 0.006);
    scene.background = new THREE.Color(0x060810);

    camera = new THREE.PerspectiveCamera(62, W / H, 0.5, 1000);
    camera.position.set(car.x - 14, 6, car.z);

    clock = new THREE.Clock();

    // LIGHTS
    scene.add(new THREE.AmbientLight(0x1a2040, 2.0));

    const sun = new THREE.DirectionalLight(0xfff8e0, 2.2);
    sun.position.set(60, 100, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 600;
    sun.shadow.camera.left = -160;
    sun.shadow.camera.right = 160;
    sun.shadow.camera.top = 160;
    sun.shadow.camera.bottom = -160;
    sun.shadow.bias = -0.001;
    scene.add(sun);

    scene.add(new THREE.HemisphereLight(0x334466, 0x111122, 1.0));

    // Fill lights for night atmosphere
    const fillBlue = new THREE.PointLight(0x3344ff, 0.6, 200);
    fillBlue.position.set(-80, 30, 80);
    scene.add(fillBlue);

    // BUILD WORLD
    buildGround();
    buildTrack();
    buildBuildings();
    buildStreetlights();
    buildStartFinish();

    // PLAYER CAR
    playerCarMesh = CarBuilder.buildCar(carData, colorHex);
    playerCarMesh.position.set(car.x, 0, car.z);
    playerCarMesh.castShadow = true;
    scene.add(playerCarMesh);

    // Collect wheel refs for animation
    playerWheels = [];
    playerCarMesh.children.forEach((child) => {
      if (child.geometry && child.geometry.type === 'CylinderGeometry') {
        const posZ = Math.abs(child.position.z);
        const posY = child.position.y;
        if (posY > 0.1 && posY < 0.6 && posZ > 0.5) {
          playerWheels.push(child);
        }
      }
    });

    // Speed lines overlay
    buildSpeedLines();

    raceActive = true;
    gameLoop();
  }

  // ---- GROUND ----
  function buildGround() {
    // Dark asphalt base
    const groundGeo = new THREE.PlaneGeometry(600, 600, 10, 10);
    const groundMat = new THREE.MeshPhongMaterial({ color: 0x0b1008, shininess: 5 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    scene.add(ground);

    // Grass patches
    for (let i = 0; i < 8; i++) {
      const grassGeo = new THREE.PlaneGeometry(80 + Math.random() * 40, 80 + Math.random() * 40);
      const grassMat = new THREE.MeshPhongMaterial({ color: 0x0a1a08 });
      const grass = new THREE.Mesh(grassGeo, grassMat);
      grass.rotation.x = -Math.PI / 2;
      const a = (i / 8) * Math.PI * 2;
      grass.position.set(Math.cos(a) * 160, 0.005, Math.sin(a) * 110);
      grass.receiveShadow = true;
      scene.add(grass);
    }
  }

  // ---- TRACK ----
  function buildTrack() {
    const pts = buildWaypoints();
    const curve = new THREE.CatmullRomCurve3(pts, true);

    // Road tube (flattened)
    const tubePts = curve.getPoints(600);

    // Build road as a ribbon using BufferGeometry
    const roadWidth = 16;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= tubePts.length; i++) {
      const idx = i % tubePts.length;
      const nextIdx = (i + 1) % tubePts.length;
      const pt = tubePts[idx];
      const next = tubePts[nextIdx];
      const dir = new THREE.Vector3().subVectors(next, pt).normalize();
      const right = new THREE.Vector3(-dir.z, 0, dir.x);

      const left3  = pt.clone().addScaledVector(right, -roadWidth / 2);
      const right3 = pt.clone().addScaledVector(right,  roadWidth / 2);

      positions.push(left3.x, 0.02, left3.z);
      positions.push(right3.x, 0.02, right3.z);
      normals.push(0, 1, 0, 0, 1, 0);
      const u = i / tubePts.length;
      uvs.push(0, u, 1, u);
    }

    for (let i = 0; i < tubePts.length; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      indices.push(a, b, c, b, d, c);
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshPhongMaterial({ color: 0x1a1a22, shininess: 25 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.receiveShadow = true;
    scene.add(road);

    // Center line dashes
    const dashMat = new THREE.MeshPhongMaterial({ color: 0xdddd88, emissive: new THREE.Color(0x443300) });
    for (let i = 0; i < tubePts.length; i += 12) {
      const pt = tubePts[i];
      const geo = new THREE.PlaneGeometry(0.5, 5);
      const mesh = new THREE.Mesh(geo, dashMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pt.x, 0.03, pt.z);
      // Orient along track direction
      const next = tubePts[(i + 1) % tubePts.length];
      const angle = Math.atan2(next.z - pt.z, next.x - pt.x);
      mesh.rotation.z = -angle;
      scene.add(mesh);
    }

    // Edge lines (white)
    const edgeMat = new THREE.MeshPhongMaterial({ color: 0xffffff });
    [-1, 1].forEach(side => {
      for (let i = 0; i < tubePts.length; i += 6) {
        const pt = tubePts[i];
        const next = tubePts[(i + 1) % tubePts.length];
        const dir = new THREE.Vector3(next.x - pt.x, 0, next.z - pt.z).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x);
        const ept = pt.clone().addScaledVector(right, side * (roadWidth / 2 - 0.5));
        const geo = new THREE.PlaneGeometry(0.35, 3.5);
        const mesh = new THREE.Mesh(geo, edgeMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(ept.x, 0.04, ept.z);
        const angle = Math.atan2(next.z - pt.z, next.x - pt.x);
        mesh.rotation.z = -angle;
        scene.add(mesh);
      }
    });
  }

  // ---- START/FINISH LINE ----
  function buildStartFinish() {
    const pt = trackWaypoints[0];
    // Checkered board
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 8; col++) {
        const geo = new THREE.PlaneGeometry(2, 2);
        const mat = new THREE.MeshPhongMaterial({ color: (row + col) % 2 === 0 ? 0xffffff : 0x000000 });
        const m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(pt.x - 7 + col * 2, 0.05, pt.z - 2 + row * 2);
        scene.add(m);
      }
    }
    // Finish line pillars
    [-10, 10].forEach(z => {
      const pilGeo = new THREE.CylinderGeometry(0.3, 0.3, 8, 8);
      const pilMat = new THREE.MeshPhongMaterial({ color: 0xffffff });
      const pil = new THREE.Mesh(pilGeo, pilMat);
      pil.position.set(pt.x, 4, pt.z + z);
      scene.add(pil);
    });
    // Banner bar
    const barGeo = new THREE.BoxGeometry(0.4, 0.4, 22);
    const bar = new THREE.Mesh(barGeo, new THREE.MeshPhongMaterial({ color: 0xff2222 }));
    bar.position.set(pt.x, 8, pt.z);
    scene.add(bar);
  }

  // ---- BUILDINGS ----
  function buildBuildings() {
    const bldgColors = [0x0d0d20, 0x0f1018, 0x0a0f18, 0x12101a, 0x0e1015];
    const winColors  = [0x334466, 0x445577, 0x223355, 0x336655, 0x554433];

    for (let i = 0; i < 32; i++) {
      const angle = (i / 32) * Math.PI * 2;
      const r = 145 + Math.random() * 55;
      const bW = 10 + Math.random() * 16;
      const bH = 20 + Math.random() * 55;
      const bD = 10 + Math.random() * 16;
      const bldgMat = new THREE.MeshPhongMaterial({ color: bldgColors[i % bldgColors.length] });

      const geo = new THREE.BoxGeometry(bW, bH, bD);
      const mesh = new THREE.Mesh(geo, bldgMat);
      mesh.position.set(Math.cos(angle) * r, bH / 2, Math.sin(angle) * r);
      mesh.castShadow = true;
      scene.add(mesh);

      // Windows
      const winMat = new THREE.MeshPhongMaterial({
        color: winColors[i % winColors.length],
        emissive: new THREE.Color(winColors[i % winColors.length]).multiplyScalar(0.4),
      });
      const floors = Math.floor(bH / 5);
      for (let f = 0; f < floors; f++) {
        for (let w = -1; w <= 1; w++) {
          if (Math.random() < 0.6) {
            const wg = new THREE.PlaneGeometry(1.6, 2.0);
            const wm = new THREE.Mesh(wg, winMat);
            const wx2 = mesh.position.x + Math.cos(angle + Math.PI) * (bD / 2 + 0.02);
            const wz2 = mesh.position.z + Math.sin(angle + Math.PI) * (bD / 2 + 0.02);
            wm.position.set(wx2, f * 5 + 4, wz2);
            wm.rotation.y = angle;
            scene.add(wm);
          }
        }
      }

      // Rooftop lights
      if (bH > 40) {
        const rl = new THREE.PointLight(0xff3300, 0.8, 40);
        rl.position.set(mesh.position.x, bH + 1, mesh.position.z);
        scene.add(rl);
        const rlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 6),
          new THREE.MeshPhongMaterial({ color: 0xff2200, emissive: new THREE.Color(0x880000) }));
        rlMesh.position.copy(rl.position);
        scene.add(rlMesh);
      }
    }
  }

  // ---- STREETLIGHTS ----
  function buildStreetlights() {
    const poleMat = new THREE.MeshPhongMaterial({ color: 0x333344 });
    const bulbMat = new THREE.MeshPhongMaterial({ color: 0xffee88, emissive: new THREE.Color(0x887722) });
    const pts = buildWaypoints();
    for (let i = 0; i < pts.length; i += 20) {
      [1, -1].forEach(side => {
        const pt = pts[i];
        const next = pts[(i + 1) % pts.length];
        const dir = new THREE.Vector3(next.x - pt.x, 0, next.z - pt.z).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x);
        const lp = pt.clone().addScaledVector(right, side * 11);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 9, 8), poleMat);
        pole.position.set(lp.x, 4.5, lp.z);
        scene.add(pole);

        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), poleMat);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(lp.x, 9.2, lp.z);
        scene.add(arm);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), bulbMat);
        bulb.position.set(lp.x + 1.5, 9.0, lp.z);
        scene.add(bulb);

        const pl = new THREE.PointLight(0xffee66, 1.4, 28);
        pl.position.set(lp.x + 1.5, 8.8, lp.z);
        scene.add(pl);
      });
    }
  }

  // ---- SPEED LINES (overlay geometry) ----
  function buildSpeedLines() {
    speedLines = [];
    for (let i = 0; i < 20; i++) {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({ color: 0xff8833, transparent: true, opacity: 0 });
      const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-3, 0, 0)];
      geo.setFromPoints(pts);
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      speedLines.push({ line, mat });
    }
  }

  // ---- SPAWN POLICE ----
  function spawnPolice() {
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnDist = 200 + Math.random() * 80;
    const unit = {
      x: car.x + Math.cos(spawnAngle) * spawnDist,
      y: 0,
      z: car.z + Math.sin(spawnAngle) * spawnDist,
      angle: 0, speed: 0, siren: 0,
    };
    policeUnits.push(unit);

    const pm = CarBuilder.buildCar({ id: 'police', shape: 'sedan', class: 'A' }, '#1122cc');
    // Add siren bar on roof
    const sirenBarGeo = new THREE.BoxGeometry(0.6, 0.18, 1.1);
    const sirenBarMat = new THREE.MeshPhongMaterial({ color: 0x111111 });
    const sirenBar = new THREE.Mesh(sirenBarGeo, sirenBarMat);
    sirenBar.position.set(0.1, 0.98, 0);
    pm.add(sirenBar);
    // Red and blue lights
    [-0.25, 0.25].forEach((z, i) => {
      const sGeo = new THREE.BoxGeometry(0.15, 0.12, 0.15);
      const sMat = new THREE.MeshPhongMaterial({
        color: i === 0 ? 0xff0000 : 0x0000ff,
        emissive: new THREE.Color(i === 0 ? 0x880000 : 0x000088),
      });
      const sLight = new THREE.Mesh(sGeo, sMat);
      sLight.position.set(0.1, 1.12, z);
      pm.add(sLight);
    });
    pm.position.set(unit.x, 0, unit.z);
    pm.castShadow = true;
    scene.add(pm);
    policeMeshes.push(pm);
  }

  // ---- GAME PHYSICS ----
  const GEAR_RATIOS = [3.91, 2.52, 1.86, 1.45, 1.15, 0.93];

  function getMaxSpeed(carData, parts) {
    let s = carData ? carData.top : 250;
    Object.keys(parts).forEach(pid => {
      const part = PARTS.find(p => p.id === pid);
      const st = parts[pid];
      if (part && part.stages[st].bonus === 'top') s *= part.stages[st].mult;
    });
    return s;
  }

  function getAccel(carData, parts) {
    let hp = carData ? carData.hp : 200;
    Object.keys(parts).forEach(pid => {
      const part = PARTS.find(p => p.id === pid);
      const st = parts[pid];
      if (part && part.stages[st].bonus === 'hp') hp *= part.stages[st].mult;
    });
    return hp / 80;
  }

  function getGrip(parts) {
    let g = 1.0;
    Object.keys(parts).forEach(pid => {
      const part = PARTS.find(p => p.id === pid);
      const st = parts[pid];
      if (part && (part.stages[st].bonus === 'grip')) g *= part.stages[st].mult;
    });
    return g;
  }

  function getNitroLevel(parts) {
    if (parts['nos'] === undefined) return 0;
    return parts['nos'] + 1;
  }

  function updatePhysics(dt, keys, carData, installedParts) {
    const maxSpeed = getMaxSpeed(carData, installedParts);
    const accel = getAccel(carData, installedParts);
    const grip = getGrip(installedParts);
    const steerRate = (70 / Math.max(car.speed, 12)) * grip;

    const th  = keys['w'] || keys['arrowup'];
    const br  = keys['s'] || keys['arrowdown'];
    const lt  = keys['a'] || keys['arrowleft'];
    const rt  = keys['d'] || keys['arrowright'];
    const nos = keys['n'];
    const hb  = keys[' '];

    // Steering
    if (car.speed > 1) {
      if (lt) car.angle -= steerRate * dt * 60;
      if (rt) car.angle += steerRate * dt * 60;
    }

    // Throttle
    if (th) {
      const boost = car.speed < 30 ? 2.2 : 1.0;
      car.speed = Math.min(car.speed + accel * dt * 2.5 * boost, maxSpeed);
    }

    // Nitrous
    if (nos && car.nitro > 0 && getNitroLevel(installedParts) > 0) {
      const nitroBoost = 28 + getNitroLevel(installedParts) * 22;
      car.speed = Math.min(car.speed + nitroBoost * dt, maxSpeed * 1.14);
      car.nitro = Math.max(0, car.nitro - dt * 28);
      if (Math.random() < 0.3) Audio.nitroStart();
    } else if (!nos && car.nitro < 100) {
      car.nitro = Math.min(100, car.nitro + dt * 9);
    }

    // Brake / reverse
    if (br) car.speed = Math.max(0, car.speed - accel * dt * 4.5);

    // Handbrake
    if (hb) {
      car.speed *= (1 - dt * 2.8);
      if (car.speed > 15) {
        Audio.startSqueal(0.7);
      }
    } else if (!br) {
      Audio.stopSqueal();
    }

    // Natural drag
    if (!th && !nos) car.speed *= (1 - dt * 0.65);

    // Move
    const rad = car.angle * Math.PI / 180;
    car.x += Math.cos(rad) * car.speed * dt;
    car.z += Math.sin(rad) * car.speed * dt;

    // Keep car roughly within bounds
    const maxBound = 250;
    if (Math.abs(car.x) > maxBound) car.x *= 0.98;
    if (Math.abs(car.z) > maxBound) car.z *= 0.98;

    car.dist += car.speed * dt;
    if (car.speed > topSpeed) topSpeed = car.speed;

    // RPM & gears
    const gearR = GEAR_RATIOS[car.gear - 1] || 1;
    car.rpm = Math.min(8000, (car.speed / maxSpeed) * 8000 * gearR * 0.58 + 750);

    // Auto gear shift
    if (car.rpm > 7400 && car.gear < 6) {
      car.gear++;
      Audio.gearShift(true);
      if (onGearShift) onGearShift(car.gear, true);
    }
    if (car.rpm < 1400 && car.gear > 1) {
      car.gear--;
      Audio.gearShift(false);
      if (onGearShift) onGearShift(car.gear, false);
    }

    Audio.setRPM(car.rpm, carData ? carData.hp : 200);
    Audio.setWindSpeed(car.speed);

    // Horn
    if (keys['h']) { Audio.horn(); keys['h'] = false; }
  }

  // ---- UPDATE POLICE ----
  function updatePolice(dt) {
    const heatStars = Math.ceil(heat / 20);
    if (heatStars > 0 && policeUnits.length < heatStars && raceActive) {
      if (Math.random() < dt * 0.4) spawnPolice();
    }

    policeUnits.forEach((p, i) => {
      const dx = car.x - p.x, dz = car.z - p.z;
      const dist = Math.hypot(dx, dz);

      // Steer toward player
      const targetAngle = Math.atan2(dz, dx) * 180 / Math.PI;
      let angleDiff = targetAngle - p.angle;
      while (angleDiff > 180) angleDiff -= 360;
      while (angleDiff < -180) angleDiff += 360;
      p.angle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), 4);

      const pSpeed = 110 + heatStars * 22;
      if (dist > 25) p.speed = Math.min(pSpeed, p.speed + 3);
      else p.speed *= 0.88;

      const pr = p.angle * Math.PI / 180;
      p.x += Math.cos(pr) * p.speed * dt;
      p.z += Math.sin(pr) * p.speed * dt;
      p.siren += dt;

      // Update mesh
      const pm = policeMeshes[i];
      if (pm) {
        pm.position.set(p.x, 0, p.z);
        pm.rotation.y = -p.angle * Math.PI / 180 + Math.PI / 2;
        // Flash siren lights
        const sirenOn = Math.sin(p.siren * 12) > 0;
        pm.children.forEach((child, ci) => {
          if (ci >= 1) { // skip sirenBar
            if (child.material && child.material.emissive) {
              child.material.emissive.set(sirenOn ? (ci % 2 === 1 ? 0x880000 : 0x000000) : (ci % 2 === 1 ? 0x000000 : 0x000088));
            }
          }
        });
        // Point light from siren
        if (!pm.userData.sirenLight) {
          const sl = new THREE.PointLight(0xff0000, 2.0, 30);
          pm.add(sl);
          sl.position.set(0, 2, 0);
          pm.userData.sirenLight = sl;
        }
        pm.userData.sirenLight.color.set(sirenOn ? 0xff0000 : 0x0000ff);
        pm.userData.sirenLight.intensity = 1.5 + Math.sin(p.siren * 12) * 0.5;
      }

      // Catch check
      if (dist < 20 && !bustedLocked) {
        bustedLocked = true;
        if (onBusted) onBusted();
      }
    });
  }

  // ---- UPDATE CAR MESH ----
  function updateCarMesh() {
    if (!playerCarMesh) return;
    playerCarMesh.position.set(car.x, 0, car.z);
    playerCarMesh.rotation.y = -car.angle * Math.PI / 180 + Math.PI / 2;

    // Spin wheels based on speed
    const wheelRotSpeed = (car.speed / 60) * 0.1;
    playerWheels.forEach(w => {
      w.rotation.x += wheelRotSpeed;
    });

    // Body roll on steer
    const steerLean = 0;
    playerCarMesh.rotation.z = steerLean;
  }

  // ---- UPDATE CAMERA (smooth chase) ----
  function updateCamera() {
    const rad = car.angle * Math.PI / 180;
    const camDist  = 14 + car.speed * 0.02;
    const camHeight = 5.0 + car.speed * 0.008;

    const targetX = car.x - Math.cos(rad) * camDist;
    const targetZ = car.z - Math.sin(rad) * camDist;

    camera.position.x += (targetX - camera.position.x) * 0.07;
    camera.position.y += (camHeight - camera.position.y) * 0.05;
    camera.position.z += (targetZ - camera.position.z) * 0.07;

    camera.lookAt(car.x + Math.cos(rad) * 4, 1.5, car.z + Math.sin(rad) * 4);
  }

  // ---- UPDATE HEAT ----
  function updateHeat(dt) {
    if (car.speed > 60) heat = Math.min(100, heat + dt * 0.55);
    else if (car.speed < 18) heat = Math.max(0, heat - dt * 2.0);
  }

  // ---- UPDATE LAP ----
  function checkLap() {
    const wp0 = trackWaypoints[0];
    const dist = Math.hypot(car.x - wp0.x, car.z - wp0.z);
    if (dist < 14 && !lapComplete && car.lapCount > 0) {
      const lapTime = (Date.now() - car.lapStart) / 1000;
      if (lapTime > 6) {
        lapComplete = true;
        car.lapCount++;
        if (lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = Date.now();
        if (onLap) onLap(lapTime, car.bestLap);
      }
    }
    if (dist > 22) lapComplete = false;
    if (dist < 12 && car.lapCount === 0) {
      car.lapCount = 1;
      car.lapStart = Date.now();
      lapComplete = true;
    }
  }

  // ---- UPDATE SPEED LINES ----
  function updateSpeedLines() {
    const speedFactor = Math.max(0, (car.speed - 100) / 200);
    const rad = car.angle * Math.PI / 180;
    speedLines.forEach((sl, i) => {
      const spread = 6;
      const ox = (Math.random() - 0.5) * spread;
      const oy = (Math.random() - 0.5) * 2 + 1.5;
      const oz = (Math.random() - 0.5) * spread;
      const len = 4 + Math.random() * 8;

      sl.line.position.set(car.x + ox, oy, car.z + oz);
      sl.line.rotation.y = -rad;
      // Update line points
      const pts2 = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-len, 0, 0)];
      sl.line.geometry.setFromPoints(pts2);
      sl.mat.opacity = speedFactor * 0.35 * Math.random();
    });
  }

  // ---- MAIN GAME LOOP ----
  let _keys = {};
  let _carData = null;
  let _installedParts = {};

  function setGameInputs(keys, carData, installedParts) {
    _keys = keys;
    _carData = carData;
    _installedParts = installedParts;
  }

  function gameLoop() {
    animId = requestAnimationFrame(gameLoop);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (raceActive) {
      updatePhysics(dt, _keys, _carData, _installedParts);
      updatePolice(dt);
      updateHeat(dt);
      checkLap();
      updateSpeedLines();
    }

    updateCarMesh();
    updateCamera();

    // Emit HUD data
    if (onHUD) {
      const lapElapsed = (Date.now() - car.lapStart) / 1000;
      onHUD({
        speed: car.speed,
        rpm: car.rpm,
        gear: car.speed < 2 ? 'N' : car.gear,
        lap: lapElapsed,
        bestLap: car.bestLap,
        lapCount: car.lapCount,
        nitro: car.nitro,
        heat,
        topSpeed,
        dist: car.dist,
      });
    }

    renderer.render(scene, camera);
  }

  // ---- PUBLIC API ----
  function stop() {
    raceActive = false;
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    policeUnits.length = 0;
    policeMeshes.forEach(m => { if (scene) scene.remove(m); });
    policeMeshes = [];
    heat = 0;
  }

  function resetAfterBust() {
    heat = 0;
    policeUnits.length = 0;
    policeMeshes.forEach(m => { if (scene) scene.remove(m); });
    policeMeshes = [];
    bustedLocked = false;
    raceActive = true;
    Audio.startEngine(_carData ? _carData.hp : 200, 2.0);
  }

  function handleResize() {
    if (!renderer) return;
    const canvas = renderer.domElement;
    const W = canvas.parentElement.clientWidth;
    const H = canvas.parentElement.clientHeight;
    renderer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }

  return { init, stop, setGameInputs, resetAfterBust, handleResize,
    get heat() { return heat; },
    get topSpeed() { return topSpeed; },
    get lapCount() { return car.lapCount; },
    get dist() { return car.dist; },
  };

})();
