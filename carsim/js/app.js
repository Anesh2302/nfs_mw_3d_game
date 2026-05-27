// ============================================================
// NFS MW — MAIN APP CONTROLLER
// ============================================================

// ---- GAME STATE ----
const State = {
  selectedCar: null,
  carColor: '#4488ff',
  installedParts: {},
  cash: 50000,
  defeatedRacers: [],
  engineOn: false,
  bustedCount: 0,
  totalLaps: 0,
  bestLap: null,
  activityLog: [],
  raceActive: false,
};

// ---- KEYBOARD ----
const Keys = {};
document.addEventListener('keydown', e => {
  Keys[e.key.toLowerCase()] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase()))
    e.preventDefault();
});
document.addEventListener('keyup', e => { Keys[e.key.toLowerCase()] = false; });

// ---- HELPERS ----
function formatTime(s) {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60), ms = Math.floor((s % 1) * 100);
  return `${m}:${String(sec).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

function notify(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = 'notif-item ' + type;
  el.textContent = msg;
  document.getElementById('notif').appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3200);
}

function addActivity(text) {
  State.activityLog.push({ text, time: new Date().toLocaleTimeString() });
  if (State.activityLog.length > 60) State.activityLog.shift();
}

function updateNav() {
  document.getElementById('navCash').textContent = '$' + State.cash.toLocaleString();
  const hs = Math.ceil((DriveGame ? DriveGame.heat : 0) / 20);
  document.getElementById('navHeat').textContent = '★' + hs;
}

function openModal(title, body, actions) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = body;
  const a = document.getElementById('modalActions');
  a.innerHTML = '';
  actions.forEach(act => {
    const btn = document.createElement('button');
    btn.className = act.cls;
    btn.textContent = act.label;
    btn.setAttribute('onclick', act.onclick);
    a.appendChild(btn);
  });
  document.getElementById('modalBg').classList.add('open');
}
function closeModal() { document.getElementById('modalBg').classList.remove('open'); }

// ---- SPEEDOMETER CANVAS ----
function drawSpeedo(canvas, speed, maxSpeed) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const cx = W / 2, cy = H / 2 + 8, r = W / 2 - 16;
  ctx.clearRect(0, 0, W, H);

  // Background
  const bg = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
  bg.addColorStop(0, '#1a1a2e'); bg.addColorStop(1, '#080814');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1c1c38'; ctx.lineWidth = 2; ctx.stroke();

  // Tick marks + labels
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * 0.75 + (i / 12) * Math.PI * 1.5;
    const maj = i % 3 === 0;
    ctx.strokeStyle = maj ? '#aaaacc' : '#2a2a55';
    ctx.lineWidth = maj ? 2.5 : 1.5;
    const r1 = r - (maj ? 18 : 10), r2 = r - 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
    if (maj) {
      ctx.fillStyle = '#6666aa'; ctx.font = 'bold 9px Orbitron';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(Math.round((i / 12) * maxSpeed), cx + Math.cos(a) * (r - 28), cy + Math.sin(a) * (r - 28));
    }
  }

  // Red zone arc
  const rzS = Math.PI * 0.75 + 0.78 * Math.PI * 1.5;
  const rzE = Math.PI * 0.75 + Math.PI * 1.5;
  ctx.strokeStyle = '#ff224438'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 8, rzS, rzE); ctx.stroke();

  // Needle
  const pct = Math.min(speed / maxSpeed, 1);
  const na = Math.PI * 0.75 + pct * Math.PI * 1.5;
  const ng = ctx.createLinearGradient(cx, cy, cx + Math.cos(na) * r * 0.8, cy + Math.sin(na) * r * 0.8);
  ng.addColorStop(0, '#ff8800'); ng.addColorStop(1, '#ff2244');
  ctx.strokeStyle = ng; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(na + Math.PI) * 10, cy + Math.sin(na + Math.PI) * 10);
  ctx.lineTo(cx + Math.cos(na) * (r * 0.78), cy + Math.sin(na) * (r * 0.78));
  ctx.stroke();

  // Center cap
  const cap = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9);
  cap.addColorStop(0, '#ff7700'); cap.addColorStop(1, '#cc3300');
  ctx.fillStyle = cap; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();

  // Speed readout
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px Orbitron';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(Math.round(speed), cx, cy + 28);
  ctx.fillStyle = '#7777aa'; ctx.font = '9px Rajdhani';
  ctx.fillText('KM/H', cx, cy + 42);
}

// ---- ENGINE VIS (piston animation) ----
let pistonT = 0;
let engineVisRaf = null;
function drawEngineVis(canvas, rpm) {
  // Resize to actual display size
  const W = canvas.clientWidth || 400;
  const H = 65;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#070712'; ctx.fillRect(0, 0, W, H);
  pistonT += rpm / 2800;
  const n = 6, cw = Math.floor(W / (n + 0.5));
  for (let i = 0; i < n; i++) {
    const x = cw * (i + 0.75) + cw / 2;
    const phase = pistonT + (i * Math.PI * 2 / n);
    const pY = H / 2 + Math.sin(phase) * (H * 0.23);
    ctx.strokeStyle = '#181830'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 9, 5, 18, H - 10);
    const fire = Math.sin(phase) > 0.86;
    ctx.fillStyle = fire ? '#ff6b00' : '#22224a'; ctx.fillRect(x - 7, pY - 6, 14, 12);
    ctx.strokeStyle = '#333355'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, pY + 6); ctx.lineTo(x, H - 8); ctx.stroke();
    if (fire) {
      ctx.fillStyle = '#ffff00'; ctx.shadowColor = '#ff8800'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, 13, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    const bh = (Math.abs(Math.sin(phase + Math.PI / 2)) * 0.7 + 0.25) * (H - 14) * (rpm / 8000);
    const grd = ctx.createLinearGradient(0, H - 8 - bh, 0, H - 8);
    grd.addColorStop(0, `hsl(${15 + rpm / 90},85%,55%)`); grd.addColorStop(1, '#ff2200');
    ctx.fillStyle = grd; ctx.fillRect(x - 3, H - 8 - bh, 6, bh);
  }
}

// ---- 3D GARAGE RENDERERS ----
const GarageRenderers = {}; // id -> {renderer, scene, animId}

function render3DCardCar(canvas, carData, colorHex) {
  const id = canvas.id;
  if (GarageRenderers[id]) {
    cancelAnimationFrame(GarageRenderers[id].animId);
    GarageRenderers[id].renderer.dispose();
    delete GarageRenderers[id];
  }

  const W = canvas.parentElement.clientWidth || 290;
  const H = canvas.parentElement.clientHeight || 175;
  canvas.width = W; canvas.height = H;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(W, H);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
  camera.position.set(5.8, 2.6, 4.8);
  camera.lookAt(0, 0.45, 0);

  // Lights
  scene.add(new THREE.AmbientLight(0x2233550, 1.4));
  const dir = new THREE.DirectionalLight(0xffffff, 1.9);
  dir.position.set(6, 10, 6); dir.castShadow = true; scene.add(dir);
  const fill = new THREE.DirectionalLight(0x3366ff, 0.55);
  fill.position.set(-5, 4, -4); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xff6600, 0.35);
  rim.position.set(0, -2, -8); scene.add(rim);

  // Floor
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.MeshPhongMaterial({ color: 0x070714, shininess: 50 })
  );
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  scene.add(new THREE.GridHelper(10, 18, 0x181838, 0x181838));

  // Car mesh
  const carGroup = CarBuilder.buildCar(carData, colorHex);
  carGroup.castShadow = true;
  scene.add(carGroup);

  let t = 0;
  function loop() {
    t += 0.007;
    carGroup.rotation.y = t;
    renderer.render(scene, camera);
    GarageRenderers[id].animId = requestAnimationFrame(loop);
  }
  GarageRenderers[id] = { renderer, scene, animId: null };
  loop();
}

function disposeAllGarageRenderers() {
  Object.values(GarageRenderers).forEach(g => {
    cancelAnimationFrame(g.animId);
    g.renderer.dispose();
  });
  Object.keys(GarageRenderers).forEach(k => delete GarageRenderers[k]);
}

// ---- BUILD TAB 3D ----
let buildRenderer = null, buildScene = null, buildCamera = null;
let buildCarGroup = null, buildAnimId = null;
let buildRotY = 0, buildDragging = false, buildLastX = 0, buildAutoRot = true;

function initBuild3D(carData, colorHex) {
  const canvas = document.getElementById('buildCanvas');
  const wrap = document.getElementById('build3dWrap');
  const W = wrap.clientWidth || 600;
  const H = 300;
  canvas.width = W; canvas.height = H;

  if (buildAnimId) { cancelAnimationFrame(buildAnimId); buildAnimId = null; }
  if (buildRenderer) { buildRenderer.dispose(); buildRenderer = null; }

  buildRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  buildRenderer.setSize(W, H);
  buildRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  buildRenderer.shadowMap.enabled = true;
  buildRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

  buildScene = new THREE.Scene();
  buildCamera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100);
  buildCamera.position.set(7.5, 3.5, 5.5);
  buildCamera.lookAt(0, 0.5, 0);

  buildScene.add(new THREE.AmbientLight(0x1a2244, 1.6));
  const d = new THREE.DirectionalLight(0xffffff, 2.2);
  d.position.set(8, 14, 8); d.castShadow = true; buildScene.add(d);
  const f = new THREE.DirectionalLight(0x4488ff, 0.9);
  f.position.set(-6, 5, -5); buildScene.add(f);
  const r = new THREE.DirectionalLight(0xff6600, 0.5);
  r.position.set(0, -3, -10); buildScene.add(r);
  const spot = new THREE.SpotLight(0xff8800, 1.4, 22, 0.45);
  spot.position.set(0, 10, 0); spot.castShadow = true; buildScene.add(spot);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshPhongMaterial({ color: 0x050510, shininess: 90 })
  );
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; buildScene.add(floor);
  buildScene.add(new THREE.GridHelper(14, 28, 0x181838, 0x181838));

  buildCarGroup = CarBuilder.buildCar(carData, colorHex);
  buildScene.add(buildCarGroup);

  function loop() {
    if (buildAutoRot) buildRotY += 0.005;
    buildCarGroup.rotation.y = buildRotY;
    buildRenderer.render(buildScene, buildCamera);
    buildAnimId = requestAnimationFrame(loop);
  }
  loop();

  // Drag to rotate
  canvas.onmousedown = e => { buildDragging = true; buildAutoRot = false; buildLastX = e.clientX; };
  window.onmouseup = () => { buildDragging = false; };
  canvas.onmousemove = e => {
    if (buildDragging) { buildRotY += (e.clientX - buildLastX) * 0.011; buildLastX = e.clientX; }
  };
  canvas.ondblclick = () => { buildAutoRot = true; };
  canvas.ontouchstart = e => { buildDragging = true; buildAutoRot = false; buildLastX = e.touches[0].clientX; };
  canvas.ontouchend = () => { buildDragging = false; };
  canvas.ontouchmove = e => {
    if (buildDragging) { buildRotY += (e.touches[0].clientX - buildLastX) * 0.011; buildLastX = e.touches[0].clientX; }
  };
}

function updateBuildCarColor(colorHex) {
  if (!buildScene || !buildCarGroup) return;
  buildScene.remove(buildCarGroup);
  buildCarGroup = CarBuilder.buildCar(State.selectedCar, colorHex);
  buildScene.add(buildCarGroup);
}

// ---- TABS ----
function showTab(id) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
  document.querySelectorAll('.nav-tab').forEach(b => {
    if (b.getAttribute('onclick') && b.getAttribute('onclick').includes("'" + id + "'"))
      b.classList.add('active');
  });

  if (id === 'garage')    { setTimeout(renderGarage, 30); }
  if (id === 'build')     { setTimeout(renderBuild, 30); }
  if (id === 'drive')     { setTimeout(initDriveTab, 50); }
  if (id === 'blacklist') { renderBlacklist(); }
  if (id === 'world')     { renderWorldCars(); }
  if (id === 'specs')     { renderSpecs(); }
  if (id === 'rapsheet')  { renderRapSheet(); }
}

// ============================================================
// GARAGE TAB
// ============================================================
function buildClassFilter() {
  const cf = document.getElementById('classFilter');
  ['ALL', 'B', 'A', 'S'].forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'class-btn' + (c === 'ALL' ? ' active' : '');
    btn.dataset.cls = c;
    btn.textContent = c === 'ALL' ? 'ALL CARS' : c + '-CLASS';
    btn.onclick = () => {
      document.querySelectorAll('.class-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderGarage();
    };
    cf.appendChild(btn);
  });
}

function renderGarage() {
  disposeAllGarageRenderers();
  const activeClass = (document.querySelector('.class-btn.active') || {}).dataset?.cls || 'ALL';
  const grid = document.getElementById('carGrid');
  grid.innerHTML = '';

  const filtered = NFS_CARS.filter(c => activeClass === 'ALL' || c.class === activeClass);
  filtered.forEach((car, idx) => {
    const isUnlocked = car.unlock || State.defeatedRacers.some(n => {
      const bl = BLACKLIST.find(b => b.car === car.id);
      return bl && State.defeatedRacers.includes(bl.num);
    }) || State.defeatedRacers.length >= (NFS_CARS.indexOf(car) - 3);
    const isSel = State.selectedCar && State.selectedCar.id === car.id;
    const cid = 'gc_' + car.id;

    const div = document.createElement('div');
    div.className = 'car-card' + (isSel ? ' selected' : '') + (isUnlocked ? '' : ' locked');
    div.innerHTML = `
      <div class="car-3d-wrap" id="wrap_${cid}">
        <canvas id="${cid}"></canvas>
      </div>
      <div class="car-info">
        <div class="car-name">${car.name}</div>
        <div class="car-cls cls-${car.class.toLowerCase()}">${car.class}-CLASS · ${car.drive}</div>
        <div class="car-stats">
          <div class="stat-item">HP<br><span>${car.hp}</span>
            <div class="stat-bar"><div class="stat-bar-fill" style="width:${Math.min(car.hp/13,100)}%"></div></div>
          </div>
          <div class="stat-item">TOP SPEED<br><span>${car.top} km/h</span>
            <div class="stat-bar"><div class="stat-bar-fill" style="width:${Math.min(car.top/3.5,100)}%"></div></div>
          </div>
          <div class="stat-item">WEIGHT<br><span>${car.weight} kg</span></div>
          <div class="stat-item">0-100<br><span>${car.accel}s</span></div>
        </div>
        ${car.price > 0
          ? `<div class="car-price">$${car.price.toLocaleString()}</div>`
          : `<div class="car-price" style="color:#ff4466">⚠ BLACKLIST REWARD ONLY</div>`}
        ${isUnlocked
          ? `<button class="car-select-btn${isSel ? ' chosen' : ''}" onclick="selectCar('${car.id}')">${isSel ? '✓ SELECTED' : 'SELECT CAR'}</button>`
          : `<div style="text-align:center;padding:6px 0 11px;font-size:9px;font-family:Orbitron;color:#ff4466;letter-spacing:1px">🔒 LOCKED — BEAT BLACKLIST TO UNLOCK</div>`
        }
      </div>
      ${!isUnlocked ? '<div class="car-lock-tag">LOCKED</div>' : ''}
    `;
    grid.appendChild(div);

    // Stagger 3D render init
    setTimeout(() => {
      const canvas = document.getElementById(cid);
      if (canvas) render3DCardCar(canvas, car, isSel ? State.carColor : car.color);
    }, idx * 40);
  });
}

function selectCar(id) {
  const car = NFS_CARS.find(c => c.id === id);
  if (!car) return;
  State.selectedCar = car;
  State.carColor = car.color;
  State.installedParts = {};
  notify('Selected: ' + car.name, 'success');
  addActivity('Selected ' + car.name);
  renderGarage();
  updateNav();
}

// ============================================================
// BUILD TAB
// ============================================================
function renderBuild() {
  const car = State.selectedCar;
  document.getElementById('buildCarName').textContent = car ? car.name.toUpperCase() : '— NO CAR SELECTED —';
  if (car) initBuild3D(car, State.carColor);

  // Color swatches
  const cp = document.getElementById('colorPicker');
  cp.innerHTML = '';
  PAINT_COLORS.forEach(pc => {
    const sw = document.createElement('div');
    sw.className = 'color-swatch' + (pc.hex === State.carColor ? ' active' : '');
    sw.style.background = pc.hex;
    sw.title = pc.name;
    sw.innerHTML = `<span class="swatch-name">${pc.name}</span>`;
    sw.onclick = () => {
      State.carColor = pc.hex;
      document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
      sw.classList.add('active');
      updateBuildCarColor(pc.hex);
    };
    cp.appendChild(sw);
  });

  // Parts list
  renderPartsList();
}

function renderPartsList() {
  const pl = document.getElementById('partsList');
  pl.innerHTML = '';
  let totalSpend = 0, cnt = 0;

  PARTS.forEach(part => {
    const installedStage = State.installedParts[part.id];
    const isIn = installedStage !== undefined;
    if (isIn) { cnt++; totalSpend += part.stages[installedStage].price; }

    const div = document.createElement('div');
    div.className = 'part-item' + (isIn ? ' installed' : '');
    div.innerHTML = `
      <div class="part-icon">${part.icon}</div>
      <div class="part-info">
        <div class="part-name">${part.name}${isIn ? ' <span style="color:#00ff88;font-size:10px">✓ ' + part.stages[installedStage].name + '</span>' : ''}</div>
        <div class="part-desc">${part.desc}</div>
        <div class="part-stages">
          ${part.stages.map((s, i) => `
            <button class="part-stage-btn${installedStage === i ? ' active' : ''}" onclick="installPart('${part.id}',${i})">
              ${s.name}<br><span style="font-size:8px;opacity:.7">$${s.price.toLocaleString()}</span>
            </button>`).join('')}
        </div>
      </div>
    `;
    pl.appendChild(div);
  });

  document.getElementById('partsCount').textContent = cnt + '/' + PARTS.length + ' installed';
  document.getElementById('partsSpend').textContent = '$' + totalSpend.toLocaleString() + ' spent';
  document.getElementById('partsProgFill').style.width = (cnt / PARTS.length * 100) + '%';
}

function installPart(partId, stageIdx) {
  if (!State.selectedCar) { notify('Select a car first!', 'warn'); return; }
  const part = PARTS.find(p => p.id === partId);
  const stage = part.stages[stageIdx];
  // Refund current stage first
  let refund = 0;
  if (State.installedParts[partId] !== undefined)
    refund = part.stages[State.installedParts[partId]].price;
  const cost = stage.price - refund;
  if (cost > State.cash) {
    notify('Not enough cash! Need $' + cost.toLocaleString(), 'error');
    return;
  }
  State.installedParts[partId] = stageIdx;
  State.cash -= cost;
  Audio.installChime();
  notify(part.name + ' ' + stage.name + ' installed!', 'success');
  addActivity('Installed ' + part.name + ' ' + stage.name + ' on ' + State.selectedCar.name);
  renderPartsList();
  updateNav();
}

function resetBuild() {
  if (!State.selectedCar) return;
  let refund = 0;
  Object.keys(State.installedParts).forEach(pid => {
    const p = PARTS.find(x => x.id === pid);
    refund += p.stages[State.installedParts[pid]].price;
  });
  State.installedParts = {};
  State.cash += refund;
  notify('Build reset. Refunded $' + refund.toLocaleString(), 'warn');
  addActivity('Reset build on ' + State.selectedCar.name);
  renderPartsList();
  updateNav();
}

function toggleEngine() {
  const btn = document.getElementById('engineBtn');
  const cvs = document.getElementById('engineVis');
  if (!State.engineOn) {
    if (!State.selectedCar) { notify('Select a car first!', 'warn'); return; }
    Audio.startEngine(State.selectedCar.hp, 2.0);
    State.engineOn = true;
    btn.textContent = '⏹ STOP ENGINE'; btn.classList.add('on');
    let rpm = 900;
    const anim = () => {
      if (!State.engineOn) return;
      rpm = 800 + Math.sin(Date.now() / 480) * 220 + Math.cos(Date.now() / 210) * 80;
      drawEngineVis(cvs, rpm);
      Audio.setRPM(rpm, State.selectedCar ? State.selectedCar.hp : 200);
      engineVisRaf = requestAnimationFrame(anim);
    };
    anim();
  } else {
    Audio.stopEngine();
    State.engineOn = false;
    btn.textContent = '▶ START ENGINE'; btn.classList.remove('on');
    if (engineVisRaf) cancelAnimationFrame(engineVisRaf);
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#070712'; ctx.fillRect(0, 0, cvs.width, cvs.height);
  }
}

function goToDrive() {
  if (!State.selectedCar) { notify('Select a car first!', 'warn'); return; }
  if (State.engineOn) toggleEngine();
  showTab('drive');
}

// ============================================================
// DRIVE TAB
// ============================================================
let hudInterval = null;
let msgFlashTimer = null;

function initDriveTab() {
  document.getElementById('driveCarName').textContent =
    State.selectedCar ? State.selectedCar.name.toUpperCase() : 'SELECT A CAR';
  // Draw empty speedo
  drawSpeedo(document.getElementById('speedoCanvas'), 0,
    State.selectedCar ? State.selectedCar.top : 250);
}

function flashMsg(msg) {
  const el = document.getElementById('msgFlash');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(msgFlashTimer);
  msgFlashTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function updateHeatStars(heat) {
  const stars = document.querySelectorAll('#heatStars .star');
  const on = Math.ceil(heat / 20);
  stars.forEach((s, i) => { i < on ? s.classList.add('on') : s.classList.remove('on'); });
}

function toggleRace() {
  if (!State.selectedCar) { notify('Select a car first!', 'warn'); showTab('garage'); return; }

  const btn = document.getElementById('raceBtn');

  if (!State.raceActive) {
    State.raceActive = true;
    btn.textContent = '⏹ STOP RACE'; btn.classList.add('stop');
    Audio.init(); Audio.resume();
    Audio.startEngine(State.selectedCar.hp, 2.0);
    addActivity('Started race with ' + State.selectedCar.name);

    DriveGame.init(
      document.getElementById('driveCanvas'),
      State.selectedCar,
      State.carColor,
      {
        onHUD: (data) => {
          document.getElementById('hudSpeed').textContent = Math.round(data.speed);
          document.getElementById('hudRPM').textContent = (data.rpm / 1000).toFixed(1);
          document.getElementById('hudGear').textContent = data.gear;
          document.getElementById('hudLap').textContent = formatTime(data.lap);
          document.getElementById('nitroBar').style.width = data.nitro + '%';
          updateHeatStars(data.heat);
          document.getElementById('heatDisp').textContent = Math.round(data.heat) + '%';
          document.getElementById('topSpeedDisp').textContent = Math.round(data.topSpeed) + ' km/h';
          document.getElementById('distDisp').textContent = Math.round(data.dist) + ' m';
          document.getElementById('lapsDisp').textContent = data.lapCount;
          document.getElementById('navHeat').textContent = '★' + Math.ceil(data.heat / 20);
          drawSpeedo(document.getElementById('speedoCanvas'), data.speed, State.selectedCar.top * 1.15);
        },
        onBusted: () => {
          State.bustedCount++;
          document.getElementById('bustedDisp').textContent = State.bustedCount + '×';
          document.getElementById('bustedOverlay').style.display = 'flex';
          Audio.stopEngine(); Audio.busted();
          addActivity('BUSTED by police!');
          setTimeout(() => {
            document.getElementById('bustedOverlay').style.display = 'none';
            DriveGame.resetAfterBust();
          }, 3200);
        },
        onLap: (lapTime, bestLap) => {
          State.totalLaps++;
          State.bestLap = bestLap;
          flashMsg('LAP COMPLETE — ' + formatTime(lapTime));
          document.getElementById('bestLapDisp').textContent = formatTime(bestLap);
          document.getElementById('lapsDisp').textContent = DriveGame.lapCount;
          State.cash += Math.round(lapTime < 60 ? 800 : 400);
          addActivity('Lap complete — ' + formatTime(lapTime));
          updateNav();
        },
        onGearShift: (gear, up) => {
          flashMsg(up ? '▲ GEAR ' + gear : '▼ GEAR ' + gear);
        },
      }
    );

    DriveGame.setGameInputs(Keys, State.selectedCar, State.installedParts);

  } else {
    State.raceActive = false;
    btn.textContent = '▶ START RACE'; btn.classList.remove('stop');
    DriveGame.stop();
    Audio.stopEngine();
    Audio.stopSiren();
    addActivity('Race stopped');
  }
}

// ============================================================
// BLACKLIST TAB
// ============================================================
function renderBlacklist() {
  const grid = document.getElementById('blGrid');
  grid.innerHTML = '';
  BLACKLIST.forEach((racer, i) => {
    const defeated = State.defeatedRacers.includes(racer.num);
    const isCurrent = !defeated && (i === 0 || State.defeatedRacers.includes(BLACKLIST[i - 1].num));
    const locked = !defeated && !isCurrent;
    const rc = NFS_CARS.find(c => c.id === racer.car);

    const div = document.createElement('div');
    div.className = 'bl-card' + (defeated ? ' defeated' : locked ? ' bl-locked' : '');
    div.innerHTML = `
      <div class="bl-num">${String(racer.num).padStart(2, '0')}</div>
      <div class="bl-name">${racer.name}</div>
      <div class="bl-realname">${racer.realName}</div>
      <div class="bl-car-tag">🏎️ ${rc ? rc.name : '?'} · ${rc ? rc.class + '-CLASS' : ''}</div>
      <div class="bl-bounty">Bounty: <span>$${racer.bounty.toLocaleString()}</span></div>
      <div class="bl-desc">"${racer.desc}"</div>
      <div class="bl-status ${defeated ? 'defeated' : isCurrent ? 'current' : 'locked'}">
        ${defeated ? '✓ DEFEATED' : isCurrent ? '▶ CHALLENGE NOW' : '🔒 LOCKED'}
      </div>
      <button class="bl-race-btn" ${locked || defeated ? 'disabled' : ''} onclick="challengeRacer(${racer.num})">
        ${defeated ? 'DEFEATED' : isCurrent ? 'RACE NOW' : 'LOCKED'}
      </button>
    `;
    grid.appendChild(div);
  });
}

function challengeRacer(num) {
  if (!State.selectedCar) { notify('Select a car first!', 'warn'); showTab('garage'); return; }
  const racer = BLACKLIST.find(r => r.num === num);
  const rc = NFS_CARS.find(c => c.id === racer.car);
  openModal(
    'RACE: ' + racer.name.toUpperCase(),
    `<strong style="color:#fff">${racer.name}</strong> (${racer.realName})<br>
     Driving: <strong style="color:#ff8800">${rc ? rc.name : '?'}</strong><br><br>
     Bounty: <strong style="color:#ffaa00">$${racer.bounty.toLocaleString()}</strong><br>
     Reward Car: <strong style="color:#00ff88">${racer.reward}</strong><br><br>
     <em style="color:#666688">"${racer.desc}"</em>`,
    [
      { label: '🏁 RACE & WIN', cls: 'btn-primary', onclick: `defeatRacer(${num})` },
      { label: 'Cancel',        cls: 'btn-secondary', onclick: 'closeModal()' },
    ]
  );
}

function defeatRacer(num) {
  closeModal();
  const racer = BLACKLIST.find(r => r.num === num);
  if (State.defeatedRacers.includes(num)) return;
  State.defeatedRacers.push(num);
  State.cash += racer.bounty;
  // Unlock reward car
  const rc = NFS_CARS.find(c => c.id === racer.car);
  if (rc) rc.unlock = true;
  notify('Defeated ' + racer.name + '! +$' + racer.bounty.toLocaleString(), 'success');
  addActivity('Defeated Blacklist #' + num + ' — ' + racer.name);
  updateNav();
  renderBlacklist();
  if (num === 1) {
    setTimeout(() => notify('🏆 CONGRATULATIONS! YOU BEAT THE MOST WANTED LIST!', 'success'), 800);
    addActivity('🏆 BEAT THE MOST WANTED LIST!');
  }
}

// ============================================================
// WORLD CARS TAB
// ============================================================
function renderWorldCars(region = 'ALL') {
  const rf = document.getElementById('regionFilters');
  if (!rf.children.length) {
    const regions = ['ALL', ...new Set(WORLD_CARS.map(c => c.region))];
    regions.forEach(r => {
      const btn = document.createElement('button');
      btn.className = 'region-btn' + (r === 'ALL' ? ' active' : '');
      btn.textContent = r;
      btn.onclick = () => {
        document.querySelectorAll('.region-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderWorldCars(r);
      };
      rf.appendChild(btn);
    });
  }
  const grid = document.getElementById('worldGrid');
  grid.innerHTML = '';
  WORLD_CARS.filter(c => region === 'ALL' || c.region === region).forEach(c => {
    const div = document.createElement('div');
    div.className = 'world-card';
    div.innerHTML = `
      <div class="world-name">${c.name}</div>
      <div class="world-region">${c.region} · ${c.country}</div>
      <div class="world-stats">
        <span>⚡ <strong>${c.hp}</strong> HP</span>
        <span>🏎️ <strong>${c.top}</strong> km/h</span>
        <span>💰 <strong>$${c.price.toLocaleString()}</strong></span>
      </div>
    `;
    grid.appendChild(div);
  });
}

// ============================================================
// SPECS TABLE
// ============================================================
function renderSpecs() {
  const t = document.getElementById('specsTable');
  const maxHP = Math.max(...NFS_CARS.map(c => c.hp));
  const maxTop = Math.max(...NFS_CARS.map(c => c.top));
  t.innerHTML = `<tr>
    <th>CAR</th><th>CLASS</th><th>HP</th><th>TOP SPEED</th>
    <th>WEIGHT</th><th>DRIVE</th><th>GEARS</th><th>0-100</th>
  </tr>`;
  NFS_CARS.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight:700;color:#fff">${c.name}</td>
      <td><span class="car-cls cls-${c.class.toLowerCase()}" style="display:inline-block">${c.class}</span></td>
      <td><div class="bar-cell"><div class="mini-bar"><div class="mini-fill" style="width:${c.hp/maxHP*100}%"></div></div>${c.hp}</div></td>
      <td><div class="bar-cell"><div class="mini-bar"><div class="mini-fill" style="width:${c.top/maxTop*100}%"></div></div>${c.top}</div></td>
      <td>${c.weight} kg</td>
      <td>${c.drive}</td>
      <td>${c.gears}</td>
      <td>${c.accel}s</td>
    `;
    t.appendChild(tr);
  });
}

// ============================================================
// RAP SHEET
// ============================================================
function renderRapSheet() {
  document.getElementById('rapGrid').innerHTML = `
    <div class="rap-card"><div class="rap-num">${State.defeatedRacers.length}</div><div class="rap-label">RACERS DEFEATED</div></div>
    <div class="rap-card"><div class="rap-num">${State.bustedCount}</div><div class="rap-label">TIMES BUSTED</div></div>
    <div class="rap-card"><div class="rap-num">${Math.round(DriveGame ? DriveGame.topSpeed : 0)}</div><div class="rap-label">TOP SPEED KM/H</div></div>
    <div class="rap-card"><div class="rap-num">${Math.round(DriveGame ? DriveGame.dist : 0)}</div><div class="rap-label">TOTAL DISTANCE M</div></div>
    <div class="rap-card"><div class="rap-num">${State.totalLaps}</div><div class="rap-label">LAPS COMPLETED</div></div>
    <div class="rap-card"><div class="rap-num">$${State.cash.toLocaleString()}</div><div class="rap-label">CASH ON HAND</div></div>
    <div class="rap-card"><div class="rap-num">${State.bestLap ? formatTime(State.bestLap) : '--'}</div><div class="rap-label">BEST LAP TIME</div></div>
    <div class="rap-card"><div class="rap-num">${Object.keys(State.installedParts).length}</div><div class="rap-label">PARTS INSTALLED</div></div>
  `;
  const log = document.getElementById('actLog');
  log.innerHTML = '';
  [...State.activityLog].reverse().slice(0, 25).forEach(a => {
    const div = document.createElement('div');
    div.className = 'act-item';
    div.innerHTML = `<span>${a.text}</span><span>${a.time}</span>`;
    log.appendChild(div);
  });
}

// ============================================================
// WINDOW RESIZE
// ============================================================
window.addEventListener('resize', () => {
  if (State.raceActive) DriveGame.handleResize();
});

// ============================================================
// LOADING SEQUENCE
// ============================================================
const LOAD_MSGS = [
  'Initializing Three.js 3D Engine...',
  'Building 22 Car 3D Models...',
  'Loading NFS Most Wanted Roster...',
  'Constructing City Track...',
  'Placing 32 Buildings & Streetlights...',
  'Calibrating Physics Engine...',
  'Loading Procedural Audio Engine...',
  'Compiling Car Materials & Shaders...',
  'Building Blacklist Racers...',
  'Loading World Car Encyclopedia...',
  'Starting Police AI Units...',
  'Ready to Race! 🏎️',
];

let loadStep = 0;
function doLoad() {
  if (loadStep >= LOAD_MSGS.length) {
    document.getElementById('loadFill').style.width = '100%';
    setTimeout(() => {
      document.getElementById('loading').style.opacity = '0';
      setTimeout(() => {
        document.getElementById('loading').style.display = 'none';
        document.getElementById('nav').style.display = 'flex';
        document.getElementById('main').style.display = 'block';
        buildClassFilter();
        renderGarage();
        updateNav();
      }, 500);
    }, 200);
    return;
  }
  document.getElementById('loadMsg').textContent = LOAD_MSGS[loadStep];
  document.getElementById('loadFill').style.width = (loadStep / LOAD_MSGS.length * 100) + '%';
  loadStep++;
  setTimeout(doLoad, 160 + Math.random() * 180);
}
setTimeout(doLoad, 500);
