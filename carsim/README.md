# 🏎️ NFS Most Wanted — 3D Web Edition

## HOW TO RUN (LOCAL)

### Option 1 — Shell script (easiest)
```bash
chmod +x start.sh
./start.sh
```
Then open: **http://localhost:8080**

### Option 2 — Python (manual)
```bash
cd carsim
python3 -m http.server 8080
```

### Option 3 — Node.js
```bash
cd carsim
npx serve -p 8080 .
```

> ⚠️ Must run from a local server (not file://) for audio and Three.js to work correctly.

---

## 🎮 FEATURES

### 🏎️ GARAGE
- 22 NFS Most Wanted cars — all classes B / A / S
- Full 3D rotating car previews (Three.js)
- Real car specs: HP, top speed, weight, drive type, 0-100

### 🔧 BUILD
- 10 upgrade parts × 3 stages each (30 upgrades total)
- 20 paint colors with live 3D car preview
- Drag to rotate car · Double-click to auto-spin
- Start engine button → animated piston canvas + real procedural audio
- Cash-based install/refund system

### 🏁 DRIVE (Full 3D Game)
- **Full Three.js 3D scene**: city track, 32 buildings, streetlights, fog
- **Real procedural audio**: engine (harmonics + distortion), turbo whine, gear shift clicks, backfire, tire squeal, nitro whoosh, horn, wind noise
- **WASD / Arrow keys** for driving
- **N** = Nitro · **Space** = Handbrake · **H** = Horn
- Auto gear shifting 1–6 with RPM simulation
- Animated speedometer canvas
- **Police pursuit** with 5 heat stars — police car meshes with flashing siren lights, chase AI
- **BUSTED** overlay when caught
- Lap timer, best lap, top speed, distance tracking
- Chase camera with smooth follow

### 👤 BLACKLIST
- All 15 NFS MW Blacklist racers + Razor
- Defeat racers to earn their bounty ($) and unlock their car
- Sequential progression system

### 🌍 WORLD CARS
- 35+ real cars across 7 regions with region filter

### 📊 SPECS
- Full comparison table with HP/speed bar charts

### 📋 RAP SHEET
- Career stats, activity log

---

## 📁 FILE STRUCTURE
```
carsim/
├── index.html          ← Entry point
├── start.sh            ← Server launcher
├── css/
│   └── style.css       ← Full game stylesheet
└── js/
    ├── data.js         ← All car data, blacklist, parts, world cars
    ├── audio.js        ← Procedural Web Audio engine
    ├── carbuilder.js   ← Three.js 3D car geometry builder
    ├── game.js         ← 3D driving game engine (Three.js)
    └── app.js          ← Main UI controller
```
