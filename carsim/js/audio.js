// ============================================================
// NFS MW — REAL AUDIO ENGINE
// Full procedural sounds: engine, turbo, gear shift,
//   tire squeal, nitro whoosh, police siren, horn, backfire
// ============================================================

const Audio = (() => {
  let ctx = null;
  let masterGain = null;

  // Engine nodes
  let engOsc1 = null, engOsc2 = null, engOsc3 = null;
  let engGain1 = null, engGain2 = null, engGain3 = null;
  let engDist = null, engFilter = null, engFilter2 = null;
  let engRunning = false;
  let currentRPM = 800;
  let targetRPM = 800;

  // Police siren
  let sirenOsc = null, sirenGain = null, sirenLfo = null;
  let sirenRunning = false;

  // Turbo whine
  let turboOsc = null, turboGain = null;
  let turboRunning = false;

  // Tire squeal
  let squealNodes = [];

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(ctx.destination);
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // ---- DISTORTION CURVE ----
  function makeDistortionCurve(amount = 200) {
    const n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  // ---- ENGINE START ----
  function startEngine(hp = 200, displacement = 2.0) {
    init(); resume();
    if (engRunning) return;

    // Harmonic layers based on cylinder count
    const cyls = hp > 400 ? 8 : hp > 280 ? 6 : 4;
    const baseFreq = 800 / 60 * (cyls / 2); // fundamental firing freq

    // Layer 1: fundamental (sawtooth - main engine rumble)
    engOsc1 = ctx.createOscillator();
    engGain1 = ctx.createGain();
    engOsc1.type = 'sawtooth';
    engOsc1.frequency.value = baseFreq;
    engGain1.gain.value = 0.12;

    // Layer 2: 2nd harmonic (square - intake)
    engOsc2 = ctx.createOscillator();
    engGain2 = ctx.createGain();
    engOsc2.type = 'square';
    engOsc2.frequency.value = baseFreq * 2;
    engGain2.gain.value = 0.06;

    // Layer 3: sub-bass (triangle - exhaust thump)
    engOsc3 = ctx.createOscillator();
    engGain3 = ctx.createGain();
    engOsc3.type = 'triangle';
    engOsc3.frequency.value = baseFreq * 0.5;
    engGain3.gain.value = 0.09;

    // Waveshaper for grit
    engDist = ctx.createWaveShaper();
    engDist.curve = makeDistortionCurve(80 + displacement * 30);
    engDist.oversample = '4x';

    // Band-pass filter (midrange growl)
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'bandpass';
    engFilter.frequency.value = 300 + hp * 0.4;
    engFilter.Q.value = 1.8;

    // Low-shelf boost (thump)
    engFilter2 = ctx.createBiquadFilter();
    engFilter2.type = 'lowshelf';
    engFilter2.frequency.value = 120;
    engFilter2.gain.value = 8;

    // Chain: osc1 -> dist -> filter -> filter2 -> masterGain
    engOsc1.connect(engDist);
    engDist.connect(engFilter);
    engFilter.connect(engFilter2);
    engFilter2.connect(engGain1);
    engGain1.connect(masterGain);

    engOsc2.connect(engGain2);
    engGain2.connect(masterGain);

    engOsc3.connect(engGain3);
    engGain3.connect(masterGain);

    engOsc1.start();
    engOsc2.start();
    engOsc3.start();
    engRunning = true;
    currentRPM = 800;
    targetRPM = 800;
  }

  // ---- ENGINE STOP ----
  function stopEngine() {
    if (!engRunning) return;
    try {
      const t = ctx.currentTime + 0.3;
      [engGain1, engGain2, engGain3].forEach(g => {
        if (g) { g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); }
      });
      setTimeout(() => {
        try { engOsc1.stop(); engOsc2.stop(); engOsc3.stop(); } catch (e) {}
        engOsc1 = engOsc2 = engOsc3 = null;
        engGain1 = engGain2 = engGain3 = null;
      }, 400);
    } catch (e) {}
    engRunning = false;
    stopTurbo();
  }

  // ---- SET RPM (smooth interpolation) ----
  function setRPM(rpm, carHp = 200) {
    if (!engRunning || !ctx) return;
    targetRPM = rpm;
    const cyls = carHp > 400 ? 8 : carHp > 280 ? 6 : 4;
    const baseFreq = rpm / 60 * (cyls / 2);

    try {
      const t = ctx.currentTime;
      const smooth = 0.04; // seconds for smooth transition

      if (engOsc1) engOsc1.frequency.setTargetAtTime(baseFreq, t, smooth);
      if (engOsc2) engOsc2.frequency.setTargetAtTime(baseFreq * 2, t, smooth);
      if (engOsc3) engOsc3.frequency.setTargetAtTime(baseFreq * 0.5, t, smooth);

      // Gain changes with RPM (louder at high RPM)
      const rpmPct = Math.min(rpm / 8000, 1);
      const gainScale = 0.7 + rpmPct * 0.5;
      if (engGain1) engGain1.gain.setTargetAtTime(0.12 * gainScale, t, smooth);
      if (engGain2) engGain2.gain.setTargetAtTime(0.06 * gainScale, t, smooth);
      if (engGain3) engGain3.gain.setTargetAtTime(0.09 * gainScale, t, smooth);

      // Filter brightens at high RPM
      if (engFilter) engFilter.frequency.setTargetAtTime(300 + rpm * 0.08, t, smooth);

      // Turbo whine above 3000 RPM
      if (rpm > 3000) {
        if (!turboRunning) startTurbo();
        const tPct = Math.min((rpm - 3000) / 5000, 1);
        if (turboGain) turboGain.gain.setTargetAtTime(tPct * 0.04, t, smooth);
        if (turboOsc) turboOsc.frequency.setTargetAtTime(600 + rpm * 0.12, t, smooth);
      } else {
        stopTurbo();
      }
    } catch (e) {}
    currentRPM = rpm;
  }

  // ---- TURBO WHINE ----
  function startTurbo() {
    if (turboRunning || !ctx) return;
    turboOsc = ctx.createOscillator();
    turboGain = ctx.createGain();
    const turboFilter = ctx.createBiquadFilter();
    turboFilter.type = 'highpass';
    turboFilter.frequency.value = 500;
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 800;
    turboGain.gain.value = 0;
    turboOsc.connect(turboFilter);
    turboFilter.connect(turboGain);
    turboGain.connect(masterGain);
    turboOsc.start();
    turboRunning = true;
  }

  function stopTurbo() {
    if (!turboRunning) return;
    try {
      if (turboGain) turboGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      setTimeout(() => {
        try { if (turboOsc) turboOsc.stop(); } catch (e) {}
        turboOsc = null; turboGain = null;
      }, 200);
    } catch (e) {}
    turboRunning = false;
  }

  // ---- GEAR SHIFT CLICK + BACKFIRE ----
  function gearShift(up = true) {
    if (!ctx) return;
    resume();
    // Metallic click
    const bufSize = ctx.sampleRate * 0.04;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.15));
    }
    const src = ctx.createBufferSource();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    filt.type = 'bandpass';
    filt.frequency.value = up ? 3000 : 1500;
    filt.Q.value = 3;
    g.gain.value = 0.3;
    src.buffer = buf;
    src.connect(filt); filt.connect(g); g.connect(masterGain);
    src.start();

    // Backfire pop on upshift at high RPM
    if (up && currentRPM > 6000) {
      setTimeout(() => playBackfire(), 80);
    }
  }

  // ---- BACKFIRE ----
  function playBackfire() {
    if (!ctx) return;
    resume();
    const bufSize = ctx.sampleRate * 0.15;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.1)) * (i < bufSize * 0.02 ? 1 : 0.3);
    }
    const src = ctx.createBufferSource();
    const dist2 = ctx.createWaveShaper();
    dist2.curve = makeDistortionCurve(400);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 800;
    const g = ctx.createGain(); g.gain.value = 0.5;
    src.buffer = buf;
    src.connect(dist2); dist2.connect(filt); filt.connect(g); g.connect(masterGain);
    src.start();
  }

  // ---- NITRO WHOOSH ----
  function nitroStart() {
    if (!ctx) return;
    resume();
    const bufSize = ctx.sampleRate * 0.6;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.min(i / (bufSize * 0.1), 1) * Math.exp(-(i / bufSize) * 2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass'; filt.frequency.value = 2000; filt.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0.35;
    src.buffer = buf;
    src.connect(filt); filt.connect(g); g.connect(masterGain);
    src.start();
  }

  // ---- TIRE SQUEAL (looping noise burst) ----
  let squealGain = null, squealSrc = null, squealRunning = false;

  function startSqueal(intensity = 0.5) {
    if (!ctx) return;
    resume();
    if (squealRunning) {
      if (squealGain) squealGain.gain.setTargetAtTime(intensity * 0.12, ctx.currentTime, 0.05);
      return;
    }
    const bufSize = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    squealSrc = ctx.createBufferSource();
    squealGain = ctx.createGain();
    const filt1 = ctx.createBiquadFilter();
    const filt2 = ctx.createBiquadFilter();
    filt1.type = 'bandpass'; filt1.frequency.value = 1200; filt1.Q.value = 4;
    filt2.type = 'highpass'; filt2.frequency.value = 800;
    squealGain.gain.value = 0;
    squealSrc.buffer = buf;
    squealSrc.loop = true;
    squealSrc.connect(filt1); filt1.connect(filt2); filt2.connect(squealGain); squealGain.connect(masterGain);
    squealSrc.start();
    squealRunning = true;
    squealGain.gain.setTargetAtTime(intensity * 0.12, ctx.currentTime, 0.05);
  }

  function stopSqueal() {
    if (!squealRunning || !squealGain) return;
    squealGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => {
      try { if (squealSrc) squealSrc.stop(); } catch (e) {}
      squealSrc = null; squealGain = null; squealRunning = false;
    }, 200);
  }

  // ---- HORN ----
  function horn() {
    if (!ctx) return;
    resume();
    // Dual-tone European horn
    [[220, 0], [277, 0.02]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass'; filt.frequency.value = freq * 3; filt.Q.value = 2;
      osc.type = 'sawtooth'; osc.frequency.value = freq;
      g.gain.value = 0;
      osc.connect(filt); filt.connect(g); g.connect(masterGain);
      osc.start(ctx.currentTime + delay);
      g.gain.setValueAtTime(0, ctx.currentTime + delay);
      g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + delay + 0.02);
      g.gain.setValueAtTime(0.18, ctx.currentTime + 0.38);
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.45);
      osc.stop(ctx.currentTime + 0.5);
    });
  }

  // ---- POLICE SIREN ----
  function startSiren() {
    if (!ctx || sirenRunning) return;
    resume();
    sirenOsc = ctx.createOscillator();
    sirenGain = ctx.createGain();
    sirenLfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.value = 880;
    sirenLfo.type = 'sine';
    sirenLfo.frequency.value = 0.9;
    lfoGain.gain.value = 220;
    sirenLfo.connect(lfoGain);
    lfoGain.connect(sirenOsc.frequency);
    sirenGain.gain.value = 0.15;
    const sirenFilt = ctx.createBiquadFilter();
    sirenFilt.type = 'bandpass'; sirenFilt.frequency.value = 900; sirenFilt.Q.value = 1.5;
    sirenOsc.connect(sirenFilt); sirenFilt.connect(sirenGain); sirenGain.connect(masterGain);
    sirenOsc.start(); sirenLfo.start();
    sirenRunning = true;
  }

  function stopSiren() {
    if (!sirenRunning) return;
    try {
      if (sirenGain) sirenGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      setTimeout(() => {
        try { sirenOsc.stop(); sirenLfo.stop(); } catch (e) {}
        sirenOsc = sirenLfo = sirenGain = null;
      }, 200);
    } catch (e) {}
    sirenRunning = false;
  }

  // ---- BUSTED SOUND ----
  function busted() {
    if (!ctx) return;
    resume();
    // Police siren up + crash
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = 880 + i * 220;
        g.gain.value = 0.2;
        o.connect(g); g.connect(masterGain);
        o.start(ctx.currentTime);
        g.gain.setTargetAtTime(0, ctx.currentTime + 0.1, 0.1);
        o.stop(ctx.currentTime + 0.4);
      }, i * 150);
    }
  }

  // ---- PART INSTALL CHIME ----
  function installChime() {
    if (!ctx) return;
    resume();
    [523, 659, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      g.gain.value = 0;
      osc.connect(g); g.connect(masterGain);
      osc.start(ctx.currentTime + i * 0.1);
      g.gain.setValueAtTime(0, ctx.currentTime + i * 0.1);
      g.gain.linearRampToValueAtTime(0.15, ctx.currentTime + i * 0.1 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.1 + 0.3);
      osc.stop(ctx.currentTime + i * 0.1 + 0.35);
    });
  }

  // ---- WIND NOISE (speed) ----
  let windGain = null, windSrc = null, windRunning = false;

  function setWindSpeed(kmh) {
    if (!ctx) return;
    resume();
    if (kmh < 80) { stopWind(); return; }
    if (!windRunning) {
      const bufSize = ctx.sampleRate;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
      windSrc = ctx.createBufferSource();
      windGain = ctx.createGain();
      const wf = ctx.createBiquadFilter();
      wf.type = 'highpass'; wf.frequency.value = 2000;
      windGain.gain.value = 0;
      windSrc.buffer = buf; windSrc.loop = true;
      windSrc.connect(wf); wf.connect(windGain); windGain.connect(masterGain);
      windSrc.start(); windRunning = true;
    }
    const vol = Math.min((kmh - 80) / 200, 1) * 0.06;
    if (windGain) windGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.2);
  }

  function stopWind() {
    if (!windRunning || !windGain) return;
    windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    setTimeout(() => {
      try { if (windSrc) windSrc.stop(); } catch (e) {}
      windSrc = null; windGain = null; windRunning = false;
    }, 400);
  }

  return {
    init, resume,
    startEngine, stopEngine, setRPM,
    gearShift, playBackfire,
    nitroStart,
    startSqueal, stopSqueal,
    horn,
    startSiren, stopSiren,
    busted,
    installChime,
    setWindSpeed,
    get isRunning() { return engRunning; },
    get ctx() { return ctx; },
  };
})();
