(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const ui = {
    score: document.getElementById("score"),
    best: document.getElementById("best"),
    time: document.getElementById("timeText"),
    timeFill: document.getElementById("timeFill"),
    level: document.getElementById("level"),
    waterFillNorth: document.getElementById("waterFillNorth"),
    waterValueNorth: document.getElementById("waterValueNorth"),
    waterFillSouth: document.getElementById("waterFillSouth"),
    waterValueSouth: document.getElementById("waterValueSouth"),
    waterReserveLabel: document.getElementById("waterReserveLabel"),
    waterTargetNorth: document.getElementById("waterTargetNorth"),
    waterTargetSouth: document.getElementById("waterTargetSouth"),
    temperature: document.getElementById("temperatureValue"),
    temperatureFill: document.getElementById("temperatureFill"),
    temperatureText: document.getElementById("temperatureText"),
    azimuth: document.getElementById("azimuth"),
    heading: document.getElementById("heading"),
    targetAzimuth: document.getElementById("targetAzimuth"),
    targetWater: document.getElementById("targetWater"),
    gateStatus: document.getElementById("gateStatus"),
    needle: document.getElementById("needle"),
    overlay: document.getElementById("overlay"),
    overlayEyebrow: document.getElementById("overlayEyebrow"),
    overlayTitle: document.getElementById("overlayTitle"),
    overlayText: document.getElementById("overlayText"),
    levelHint: document.getElementById("levelHint"),
    objectiveProgress: document.getElementById("objectiveProgress"),
    start: document.getElementById("startButton"),
    pause: document.getElementById("pauseButton"),
    restart: document.getElementById("restartButton"),
    sound: document.getElementById("soundButton"),
    northLane: document.getElementById("northLaneButton"),
    southLane: document.getElementById("southLaneButton")
  };

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const MAX_TIME = 90;
  const LEVEL_ONE_AZIMUTH = 225;
  const LEVEL_ONE_WATER = 65;
  const LEVEL_TWO_AZIMUTH = 315;
  const LEVEL_TWO_WATER_TARGETS = [35, 75];
  const headings = ["NORTH", "NORTHEAST", "EAST", "SOUTHEAST", "SOUTH", "SOUTHWEST", "WEST", "NORTHWEST"];
  const keys = new Set();
  const chronometers = [];
  const tides = [];
  const particles = [];
  const wake = [];

  const ship = { x: WIDTH / 2, y: HEIGHT / 2, angle: 0, vx: 0, vy: 0, radius: 16 };
  const secondShip = { x: WIDTH / 2 - 80, y: HEIGHT * 0.72, angle: 0, vx: 0, vy: 0, radius: 16 };
  const gate = { x: WIDTH - 48, y: HEIGHT / 2, width: 18, open: false, opening: 0 };
  const needleControl = { angle: 0, dragging: false };
  const state = {
    mode: "ready",
    score: 0,
    best: readNumber("compass-clepsydra-best"),
    unlockedLevel: Math.max(1, Math.min(2, readNumber("compass-clepsydra-unlocked-level"))),
    time: MAX_TIME,
    elapsed: 0,
    level: 1,
    spawnChronometer: 0,
    spawnTide: 1.5,
    invulnerable: 0,
    water: 55,
    temperature: 18,
    temperatureDirection: 1,
    dripTimer: 0,
    targetAzimuth: 225,
    targetWater: 65,
    laneWater: [55, 55],
    laneTargetsCompleted: [false, false],
    activeVessel: 0,
    declinationShift: 0,
    stormDeclinationShift: 0,
    stormFlash: 0,
    gateMatched: false,
    gatePause: 0,
    transitionTimer: 0,
    resumeMode: "running",
    sound: true,
    lastFrame: 0,
    audio: null
  };

  function readNumber(key) {
    try {
      const value = Number(localStorage.getItem(key));
      return Number.isFinite(value) ? value : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem("compass-clepsydra-best", String(value));
    } catch (_) {
      // Gameplay remains available when storage is blocked.
    }

    function saveUnlockedLevel(level) {
      const unlocked = Math.max(state.unlockedLevel, level);
      state.unlockedLevel = unlocked;
      try {
        localStorage.setItem("compass-clepsydra-unlocked-level", String(unlocked));
      } catch (_) {
        // Progress remains available for the current session.
      }
    }
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(4, "0");
  }

  function degreesFromAngle(angle) {
    return ((angle * 180 / Math.PI + 90) % 360 + 360) % 360;
  }

  function headingName(degrees) {
    return headings[Math.round(degrees / 45) % headings.length];
  }

  function updateHud() {
    const water = state.level === 2
      ? Math.max(0, Math.min(100, state.laneWater[state.activeVessel]))
      : Math.max(0, Math.min(100, state.water));
    const northWater = state.level === 2
      ? Math.max(0, Math.min(100, state.laneWater[0]))
      : water;
    const southWater = state.level === 2
      ? Math.max(0, Math.min(100, state.laneWater[1]))
      : water;
    const temperature = Math.round(state.temperature);
    const degrees = ((needleControl.angle * 180 / Math.PI) % 360 + 360) % 360;
    const azimuthMatch = angularDistance(degrees, effectiveTargetAzimuth()) <= (state.level === 1 ? 10 : 6);
    const waterMatch = state.level === 1
      ? Math.abs(water - state.targetWater) <= 6
      : state.laneTargetsCompleted.every(Boolean);
    const gateReady = azimuthMatch && waterMatch;
    const levelTimeLimit = state.level === 1 ? MAX_TIME : 50;

    ui.score.textContent = formatScore(state.score);
    ui.best.textContent = formatScore(state.best);
    ui.level.title = state.unlockedLevel === 2
      ? "Level 2 unlocked"
      : "Complete Level 1 to unlock Level 2";
    ui.time.textContent = state.time.toFixed(1);
    ui.level.textContent = String(state.level).padStart(2, "0");
    ui.timeFill.style.width = `${Math.max(0, state.time / levelTimeLimit * 100)}%`;
    ui.timeFill.style.background = state.time / levelTimeLimit < 0.25
      ? "linear-gradient(90deg, #ef665f, #ffc79d)"
      : "linear-gradient(90deg, #73d6c2, #efbd62)";
    ui.waterFillNorth.style.height = `${northWater}%`;
    ui.waterValueNorth.textContent = `${Math.round(northWater)}%`;
    ui.waterFillSouth.style.height = `${southWater}%`;
    ui.waterValueSouth.textContent = `${Math.round(southWater)}%`;
    ui.waterReserveLabel.textContent = state.level === 2
      ? "Independent vessel reserves"
      : "Clepsydra reserve";
    ui.waterTargetNorth.textContent = state.level === 2 ? "Target 35%" : "Level 1";
    ui.waterTargetSouth.textContent = state.level === 2 ? "Target 75%" : "Level 1";
    document.querySelector(".north-water").classList.toggle("active-vessel", state.level === 2 && state.activeVessel === 0);
    document.querySelector(".south-water").classList.toggle("active-vessel", state.level === 2 && state.activeVessel === 1);
    ui.temperature.textContent = `${temperature}°C`;
    ui.temperatureFill.style.height = `${Math.min(100, Math.max(0, (temperature - 7) / 22 * 100))}%`;
    ui.temperatureText.textContent = state.temperatureDirection > 0 ? "EXPANDING" : "CONTRACTING";
    ui.azimuth.textContent = `${String(Math.round(degrees)).padStart(3, "0")}°`;
    ui.heading.textContent = headingName(degrees);
    ui.needle.style.transform = `rotate(${needleControl.angle}rad)`;
    ui.targetAzimuth.textContent = `${String(Math.round(effectiveTargetAzimuth())).padStart(3, "0")}°`;
    ui.targetWater.textContent = state.level === 1
      ? `${Math.round(state.targetWater)}%`
      : `${LEVEL_TWO_WATER_TARGETS[0]}% / ${LEVEL_TWO_WATER_TARGETS[1]}%`;
    ui.gateStatus.textContent = gateReady ? "READY" : gate.open ? "OPEN" : "LOCKED";
    ui.gateStatus.classList.toggle("open", gateReady || gate.open);
    ui.northLane.classList.toggle("active", state.level === 2 && state.activeVessel === 0);
    ui.southLane.classList.toggle("active", state.level === 2 && state.activeVessel === 1);
    if (ui.levelHint) {
      ui.levelHint.hidden = state.mode !== "running";
      ui.objectiveProgress.textContent = state.level === 1
        ? `Azimuth ${azimuthMatch ? "matched" : "not matched"} · Water ${waterMatch ? "matched" : "not matched"}`
        : `North lane ${state.laneTargetsCompleted[0] ? "complete" : "not complete"} · South lane ${state.laneTargetsCompleted[1] ? "complete" : "not complete"} · Azimuth ${azimuthMatch ? "matched" : "not matched"}${state.stormFlash > 0 ? " · DECLINATION STORM" : ""}`;
    }
  }

  function effectiveTargetAzimuth() {
    return state.level === 2
      ? (LEVEL_TWO_AZIMUTH + state.declinationShift + state.stormDeclinationShift + 360) % 360
      : state.targetAzimuth;
  }

  function angularDistance(first, second) {
    return Math.abs(((first - second + 540) % 360) - 180);
  }

  function playTone(frequency = 440, duration = 0.12) {
    if (!state.sound) return;
    try {
      state.audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = state.audio.createOscillator();
      const gain = state.audio.createGain();
      const now = state.audio.currentTime;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(gain);
      gain.connect(state.audio.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    } catch (_) {
      // Sound is optional.
    }
  }

  function resetGame() {
    state.mode = "running";
    state.score = 0;
    state.time = MAX_TIME;
    state.elapsed = 0;
    state.level = 1;
    state.spawnChronometer = 0;
    state.spawnTide = 1.2;
    state.invulnerable = 0;
    state.water = 55;
    state.temperature = 18;
    state.temperatureDirection = 1;
    state.dripTimer = 0;
    state.targetAzimuth = LEVEL_ONE_AZIMUTH;
    state.targetWater = LEVEL_ONE_WATER;
    state.laneWater = [55, 55];
    state.laneTargetsCompleted = [false, false];
    state.activeVessel = 0;
    state.declinationShift = 0;
    state.stormDeclinationShift = 0;
    state.stormFlash = 0;
    state.gateMatched = false;
    state.gatePause = 0;
    state.transitionTimer = 0;
    state.resumeMode = "running";
    keys.clear();
    ui.pause.textContent = "Pause";
    ui.pause.setAttribute("aria-label", "Pause game");
    ui.northLane.classList.toggle("active", state.level === 2 && state.activeVessel === 0);
    ui.southLane.classList.toggle("active", state.level === 2 && state.activeVessel === 1);
    gate.open = false;
    gate.opening = 0;
    needleControl.angle = 180 * Math.PI / 180;
    needleControl.dragging = false;
    ship.x = WIDTH / 2;
    ship.y = HEIGHT / 2;
    ship.angle = 0;
    ship.vx = 0;
    ship.vy = 0;
    secondShip.x = WIDTH / 2 - 80;
    secondShip.y = HEIGHT * 0.72;
    secondShip.angle = 0;
    secondShip.vx = 0;
    secondShip.vy = 0;
    chronometers.length = 0;
    tides.length = 0;
    particles.length = 0;
    wake.length = 0;
    ui.overlay.classList.add("hidden");
    ui.start.textContent = "Start game";
    ui.overlayEyebrow.textContent = "Sea chart 01 · The Meridian";
    ui.overlayTitle.textContent = "Beginner cartographer voyage";
    ui.overlayText.textContent = "Steer the single vessel with WASD or the arrow keys. Turn the needle with the left/right arrow keys or drag on the sea chart. Match 225° azimuth and 65% water to open the gate.";
    ui.levelHint.querySelector("strong").textContent = "Starter objective";
    ui.levelHint.querySelectorAll("span")[0].textContent = "Turn the needle to 225° and bring the water level to 65%.";
    ui.levelHint.querySelectorAll("span")[1].textContent = state.unlockedLevel >= 2
      ? "Level 2 unlocked"
      : "Complete this level to unlock Level 2";
    ui.levelHint.hidden = false;
    updateHud();
  }

  function beginLevelTwo() {
    saveUnlockedLevel(2);
    state.level = 2;
    state.time = 50;
    state.elapsed = 0;
    state.spawnChronometer = 0;
    state.spawnTide = 0.8;
    state.invulnerable = 0;
    state.water = 55;
    state.laneWater = [55, 55];
    state.laneTargetsCompleted = [false, false];
    state.activeVessel = 0;
    state.declinationShift = 0;
    state.stormDeclinationShift = 0;
    state.stormFlash = 0;
    state.temperature = 18;
    state.temperatureDirection = 1;
    state.dripTimer = 0;
    state.gateMatched = false;
    state.transitionTimer = 2.5;
    state.mode = "transition";
    state.resumeMode = "running";
    gate.open = false;
    gate.opening = 0;
    needleControl.angle = (LEVEL_TWO_AZIMUTH * Math.PI / 180);
    ship.x = WIDTH / 2 - 80;
    ship.y = HEIGHT * 0.28;
    secondShip.x = WIDTH / 2 - 80;
    secondShip.y = HEIGHT * 0.72;
    chronometers.length = 0;
    tides.length = 0;
    particles.length = 0;
    wake.length = 0;
    ui.overlayEyebrow.textContent = "Level 2 unlocked · Sea chart 02";
    ui.overlayTitle.textContent = "Dual-target challenge";
    ui.overlayText.textContent = "Use Q/E to switch between the north and south vessels. Bring the north lane to 35%, the south lane to 75%, and align with the shifting azimuth target. Storms reduce water and shift declination.";
    ui.start.textContent = "Begin level 2";
    ui.overlay.classList.remove("hidden");
    ui.levelHint.hidden = true;
    updateHud();
    ui.levelHint.querySelector("strong").textContent = "Dual-target challenge";
    ui.levelHint.querySelectorAll("span")[0].textContent = "Switch vessels with Q/E. Match both water targets and the shifting azimuth.";
    ui.levelHint.querySelectorAll("span")[1].textContent = "Level 2 unlocked";
    ui.northLane.classList.add("active");
    ui.southLane.classList.remove("active");
  }

  function finishGame() {
    gameOver();
  }

  function victory() {
    state.mode = "finished";
    state.resumeMode = "finished";
    state.time = Math.max(0, state.time);
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
    updateHud();
    ui.overlayEyebrow.textContent = "Voyage complete";
    ui.overlayTitle.textContent = "Victory!";
    ui.overlayText.textContent = `Both levels cleared. Level 2 is unlocked for future voyages. Final score ${formatScore(state.score)}.`;
    ui.start.textContent = "Chart another voyage";
    ui.overlay.classList.remove("hidden");
  }

  function gameOver() {
    state.mode = "finished";
    state.resumeMode = "finished";
    state.time = Math.max(0, state.time);
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
    updateHud();
    ui.overlayEyebrow.textContent = "Voyage failed";
    ui.overlayTitle.textContent = "Game over";
    ui.overlayText.textContent = `The timer expired on level ${state.level}. Final score ${formatScore(state.score)}.`;
    ui.start.textContent = "Try again";
    ui.overlay.classList.remove("hidden");
  }

  function resumeLevelTwo() {
    state.mode = "running";
    state.resumeMode = "running";
    state.transitionTimer = 0;
    ui.overlay.classList.add("hidden");
    ui.levelHint.hidden = false;
    updateHud();
  }

  function selectVessel(lane) {
    if (state.mode !== "running" || state.level !== 2) return;
    state.activeVessel = lane;
    ui.northLane.classList.toggle("active", lane === 0);
    ui.southLane.classList.toggle("active", lane === 1);
    updateHud();
  }

  function pauseGame() {
    if (state.mode === "running") {
      state.resumeMode = "running";
      state.mode = "paused";
      keys.clear();
      needleControl.dragging = false;
      ui.pause.textContent = "Resume";
      ui.pause.setAttribute("aria-label", "Resume game");
      ui.overlayEyebrow.textContent = "Voyage paused";
      ui.overlayTitle.textContent = "Paused";
      ui.overlayText.textContent = "Your voyage is paused. Resume when you are ready to continue.";
      ui.start.textContent = "Resume game";
      ui.overlay.classList.remove("hidden");
      ui.levelHint.hidden = true;
    }
  }

  function resumeGame() {
    if (state.mode === "paused") {
      state.mode = state.resumeMode;
      ui.pause.textContent = "Pause";
      ui.pause.setAttribute("aria-label", "Pause game");
      ui.overlay.classList.add("hidden");
      ui.levelHint.hidden = false;
      updateHud();
    }
  }

  function togglePause() {
    if (state.mode === "paused") resumeGame();
    else pauseGame();
  }

  function spawnChronometer() {
    const margin = 42;
    const lane = state.level === 2 ? (chronometers.length % 2) : -1;
    const y = state.level === 2
      ? lane === 0
        ? 90 + Math.random() * (HEIGHT * 0.34)
        : HEIGHT * 0.58 + Math.random() * (HEIGHT * 0.34)
      : margin + Math.random() * (HEIGHT - margin * 2);
    chronometers.push({
      x: margin + Math.random() * (WIDTH - margin * 2),
      y,
      radius: 13,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      lifetime: 9,
      lane
    });
  }

  function spawnTide() {
    if (state.level === 1) return;
    const side = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    const speed = 75 + state.level * 11 + Math.random() * 35;

    if (side === 0) { x = -30; y = Math.random() * HEIGHT; vx = speed; vy = (Math.random() - 0.5) * 55; }
    if (side === 1) { x = WIDTH + 30; y = Math.random() * HEIGHT; vx = -speed; vy = (Math.random() - 0.5) * 55; }
    if (side === 2) { x = Math.random() * WIDTH; y = -30; vx = (Math.random() - 0.5) * 55; vy = speed; }
    if (side === 3) { x = Math.random() * WIDTH; y = HEIGHT + 30; vx = (Math.random() - 0.5) * 55; vy = -speed; }

    tides.push({ x, y, vx, vy, radius: 21, angle: Math.random() * Math.PI * 2 });
  }

  function createBurst(x, y, color, amount = 16) {
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 105;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        radius: 1.5 + Math.random() * 3,
        color
      });
    }
  }

  function addWake(vessel) {
    const speed = Math.hypot(vessel.vx, vessel.vy);
    if (speed > 25) {
      wake.push({ x: vessel.x - Math.cos(vessel.angle) * 15, y: vessel.y - Math.sin(vessel.angle) * 15, life: 0.5 });
    }
  }

  function updateShip(dt, vessel, lane) {
    let inputX = 0;
    let inputY = 0;
    if (keys.has("ArrowLeft") || keys.has("a")) inputX -= 1;
    if (keys.has("ArrowRight") || keys.has("d")) inputX += 1;
    if (keys.has("ArrowUp") || keys.has("w")) inputY -= 1;
    if (keys.has("ArrowDown") || keys.has("s")) inputY += 1;

    const inputLength = Math.hypot(inputX, inputY);
    if (inputLength) {
      inputX /= inputLength;
      inputY /= inputLength;
      vessel.vx += inputX * 950 * dt;
      vessel.vy += inputY * 950 * dt;
      vessel.angle = Math.atan2(inputY, inputX);
    }

    const damping = Math.pow(0.0018, dt);
    vessel.vx *= damping;
    vessel.vy *= damping;
    const speed = Math.hypot(vessel.vx, vessel.vy);
    if (speed > 285) {
      vessel.vx = vessel.vx / speed * 285;
      vessel.vy = vessel.vy / speed * 285;
    }

    vessel.x = Math.max(32, Math.min(WIDTH - 32, vessel.x + vessel.vx * dt));
    if (state.level === 2) {
      const laneTop = lane === 0 ? 72 : HEIGHT * 0.56;
      const laneBottom = lane === 0 ? HEIGHT * 0.44 : HEIGHT - 72;
      vessel.y = Math.max(laneTop, Math.min(laneBottom, vessel.y + vessel.vy * dt));
    } else {
      vessel.y = Math.max(32, Math.min(HEIGHT - 32, vessel.y + vessel.vy * dt));
    }
    addWake(vessel);
  }

  function updateEntities(dt) {
    for (let i = chronometers.length - 1; i >= 0; i -= 1) {
      const item = chronometers[i];
      item.age += dt;
      item.phase += dt * 3;
      const vessel = state.level === 2 && item.lane === 1 ? secondShip : ship;
      const distance = Math.hypot(vessel.x - item.x, vessel.y - item.y);

      if (distance < ship.radius + item.radius) {
        state.score += 25;
        state.time = Math.min(state.level === 2 ? 50 : MAX_TIME, state.time + (state.level === 2 ? 0.5 : 1.5));
        if (state.level === 2) {
          state.laneWater[item.lane] = Math.min(100, state.laneWater[item.lane] + 4);
        } else {
          state.water = Math.min(100, state.water + 4);
        }
        createBurst(item.x, item.y, "#efbd62", 18);
        chronometers.splice(i, 1);
        playTone(680, 0.14);
      } else if (item.age >= item.lifetime) {
        chronometers.splice(i, 1);
      }
    }

    for (let i = tides.length - 1; i >= 0; i -= 1) {
      const tide = tides[i];
      tide.x += tide.vx * dt;
      tide.y += tide.vy * dt;
      tide.angle += dt * 2.2;

      const outside = tide.x < -80 || tide.x > WIDTH + 80 || tide.y < -80 || tide.y > HEIGHT + 80;
      if (outside) {
        tides.splice(i, 1);
        continue;
      }

      const distance = Math.hypot(ship.x - tide.x, ship.y - tide.y);
      const secondDistance = state.level === 2
        ? Math.hypot(secondShip.x - tide.x, secondShip.y - tide.y)
        : Infinity;
      const collided = distance < ship.radius + tide.radius - 3
        || secondDistance < secondShip.radius + tide.radius - 3;
      if (collided) {
        if (state.invulnerable <= 0) {
          state.time = Math.max(0, state.time - (state.level === 1 ? 7 : 5));
          if (state.level === 2) {
            const lane = distance < secondDistance ? 0 : 1;
            state.laneWater[lane] = Math.max(0, state.laneWater[lane] - 8);
            const direction = Math.random() < 0.5 ? -1 : 1;
            state.stormDeclinationShift = (state.stormDeclinationShift + direction * 18 + 360) % 360;
            state.stormFlash = 1.4;
          } else {
            state.water = Math.max(0, state.water - 8);
          }
          state.invulnerable = 1.1;
          playTone(115, 0.22);
        }
        createBurst(tide.x, tide.y, "#ef665f", 22);
        tides.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.pow(0.08, dt);
      particle.vy *= Math.pow(0.08, dt);
      particle.life -= dt;
      if (particle.life <= 0) particles.splice(i, 1);
    }

    for (let i = wake.length - 1; i >= 0; i -= 1) {
      wake[i].life -= dt;
      if (wake[i].life <= 0) wake.splice(i, 1);
    }
  }

  function updateInstrumentSystem(dt) {
    const cycleLength = state.level === 2 ? 4.5 : 7;
    const temperaturePhase = Math.sin(state.elapsed * Math.PI / cycleLength);
    state.temperatureDirection = Math.cos(state.elapsed * Math.PI / cycleLength) >= 0 ? 1 : -1;
    state.temperature = 18 + temperaturePhase * (state.level === 2 ? 11 : 8);

    if (state.dripTimer <= 0) {
      state.dripTimer = state.level === 1 ? 1.2 : 0.42;
      const change = state.level === 1 ? 0.6 : state.temperatureDirection * 2.2;
      if (state.level === 2) {
        state.laneWater = state.laneWater.map(value => Math.max(8, Math.min(92, value + change)));
        state.water = Math.round((state.laneWater[0] + state.laneWater[1]) / 2);
      } else {
        state.water = Math.max(8, Math.min(92, state.water + change));
      }
    }

    const degrees = ((needleControl.angle * 180 / Math.PI) % 360 + 360) % 360;
    if (state.level === 2) {
      state.declinationShift = 12 * Math.sin(state.elapsed * 0.75);
      state.laneTargetsCompleted = state.laneWater.map((value, index) =>
        Math.abs(value - LEVEL_TWO_WATER_TARGETS[index]) <= 3
      );
    }
    const azimuthMatch = angularDistance(degrees, effectiveTargetAzimuth()) <= (state.level === 1 ? 10 : 6);
    const waterMatch = state.level === 1
      ? Math.abs(state.water - state.targetWater) <= 6
      : state.laneTargetsCompleted.every(Boolean);

    if (!gate.open && !state.gateMatched && azimuthMatch && waterMatch) {
      state.gateMatched = true;
      gate.open = true;
      gate.opening = 1.8;
      state.score += state.level === 1 ? 250 : 500;
      if (state.level === 1) {
        beginLevelTwo();
      }
      createBurst(gate.x, gate.y, "#73d6c2", 28);
      playTone(880, 0.28);
    }

    if (gate.open) {
      gate.opening -= dt;
      if (gate.opening <= 0) {
        gate.open = false;
        state.gateMatched = false;
        if (state.level === 2) victory();
      }
    }
  }

  function update(dt) {
    state.elapsed += dt;
    state.time = Math.max(0, state.time - dt);
    state.invulnerable = Math.max(0, state.invulnerable - dt);
    state.stormFlash = Math.max(0, state.stormFlash - dt);
    state.spawnChronometer -= dt;
    state.spawnTide -= dt;
    state.dripTimer -= dt;

    if (state.level === 2) {
      updateShip(dt, state.activeVessel === 0 ? ship : secondShip, state.activeVessel);
    } else {
      updateShip(dt, ship, 0);
    }
    updateEntities(dt);
    updateInstrumentSystem(dt);

    if (state.spawnChronometer <= 0) {
      spawnChronometer();
      state.spawnChronometer = state.level === 1 ? 1.35 : 0.95;
    }
    if (state.spawnTide <= 0 && state.level !== 1) {
      spawnTide();
      state.spawnTide = 1.35;
    }

    updateHud();
    if (state.time <= 0) finishGame();
  }

  function drawOcean(time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#16465a");
    gradient.addColorStop(0.55, "#0c3348");
    gradient.addColorStop(1, "#061721");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.save();
    ctx.strokeStyle = "rgba(216, 196, 154, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = state.level === 1 ? 1 : 2;
    const waveCount = state.level === 1 ? 3 : 4;
    for (let line = 0; line < waveCount; line += 1) {
      ctx.beginPath();
      ctx.strokeStyle = state.level === 1
        ? `rgba(115, 214, 194, ${0.045 + line * 0.015})`
        : `rgba(115, 214, 194, ${0.08 + line * 0.025})`;
      for (let x = -20; x <= WIDTH + 20; x += 8) {
        const y = HEIGHT * (0.22 + line * 0.18)
          + Math.sin(x * 0.018 + time * 0.0007 + line) * (12 + line * 3);
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(216, 196, 154, 0.24)";
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(WIDTH * 0.08, HEIGHT * 0.18);
    ctx.bezierCurveTo(WIDTH * 0.28, HEIGHT * 0.02, WIDTH * 0.35, HEIGHT * 0.42, WIDTH * 0.57, HEIGHT * 0.28);
    ctx.bezierCurveTo(WIDTH * 0.73, HEIGHT * 0.18, WIDTH * 0.84, HEIGHT * 0.48, WIDTH * 0.94, HEIGHT * 0.32);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (state.level === 1) {
      ctx.save();
      ctx.strokeStyle = "rgba(239, 189, 98, 0.22)";
      ctx.fillStyle = "rgba(216, 196, 154, 0.48)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.arc(WIDTH / 2, HEIGHT / 2, 180, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "10px DM Sans, sans-serif";
      ctx.fillText("CARTOGRAPHER'S TRAINING SEA", 24, HEIGHT - 24);
      ctx.fillText("CALM CURRENT", WIDTH - 126, 24);
      ctx.restore();
    }

    if (state.level === 2) {
      ctx.save();
      ctx.strokeStyle = "rgba(239, 189, 98, 0.32)";
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(24, HEIGHT * 0.5);
      ctx.lineTo(WIDTH - 24, HEIGHT * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(216, 196, 154, 0.65)";
      ctx.font = "10px DM Sans, sans-serif";
      ctx.fillText("NORTH LANE · 35%", 24, 34);
      ctx.fillText("SOUTH LANE · 75%", 24, HEIGHT - 18);
      ctx.restore();
    }
  }

  function drawChronometer(item) {
    const pulse = 1 + Math.sin(item.phase) * 0.12;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "#efbd62";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#efbd62";
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(10, -5);
    ctx.lineTo(10, 5);
    ctx.lineTo(0, 13);
    ctx.lineTo(-10, 5);
    ctx.lineTo(-10, -5);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffe3a3";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTide(tide) {
    ctx.save();
    ctx.translate(tide.x, tide.y);
    ctx.rotate(tide.angle);
    ctx.fillStyle = state.level === 2 && state.stormFlash > 0
      ? "rgba(239, 189, 98, 0.22)"
      : "rgba(239, 102, 95, 0.16)";
    ctx.strokeStyle = state.level === 2 && state.stormFlash > 0 ? "#efbd62" : "#ef665f";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ef665f";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = i / 8 * Math.PI * 2;
      const radius = i % 2 ? 14 : 24;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (state.level === 2) {
      ctx.rotate(-tide.angle);
      ctx.fillStyle = "#ffe3a3";
      ctx.font = "bold 8px DM Sans, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DECLINATION", 0, -31);
    }
    ctx.restore();
  }

  function drawShip() {
    drawVessel(ship, state.level === 2 && state.activeVessel === 0);
    if (state.level === 2) drawVessel(secondShip, state.activeVessel === 1);
  }

  function drawVessel(vessel, active) {
    ctx.save();
    ctx.globalAlpha = state.invulnerable > 0 && Math.floor(state.elapsed * 12) % 2 ? 0.35 : 1;
    ctx.translate(vessel.x, vessel.y);
    ctx.rotate(vessel.angle);
    if (active) {
      ctx.strokeStyle = "#efbd62";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 27, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = "#73d6c2";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#73d6c2";
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-13, -11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-13, 11);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#061721";
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGate(time) {
    const openOffset = gate.open ? Math.sin(time * 0.006) * 3 + 26 : 0;
    ctx.save();
    ctx.translate(gate.x, gate.y);
    ctx.strokeStyle = gate.open ? "#73d6c2" : "#ef665f";
    ctx.fillStyle = gate.open ? "rgba(115, 214, 194, 0.16)" : "rgba(239, 102, 95, 0.12)";
    ctx.lineWidth = 3;
    ctx.shadowColor = gate.open ? "#73d6c2" : "#ef665f";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.rect(-gate.width / 2, -58 - openOffset, gate.width, 116 + openOffset * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(0, 52);
    ctx.stroke();
    ctx.restore();
  }

  function drawEffects() {
    for (const item of wake) {
      ctx.globalAlpha = item.life * 0.35;
      ctx.fillStyle = "#73d6c2";
      ctx.beginPath();
      ctx.arc(item.x, item.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const particle of particles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(time) {
    drawOcean(time);
    chronometers.forEach(drawChronometer);
    tides.forEach(drawTide);
    drawGate(time);
    drawEffects();
    drawShip();
  }

  function frame(time) {
    const dt = Math.min(0.033, (time - state.lastFrame) / 1000 || 0);
    state.lastFrame = time;
    if (state.mode === "running") update(dt);
    draw(time);
    requestAnimationFrame(frame);
  }

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener("keydown", event => {
    const key = keyName(event);
    if (key === "Escape") {
      event.preventDefault();
      togglePause();
      return;
    }
    if (key === "q" || key === "e") {
      if (state.mode === "running" && state.level === 2) {
        state.activeVessel = key === "q" ? 0 : 1;
        updateHud();
      }
      return;
    }
    if (["w", "a", "s", "d"].includes(key)) {
      event.preventDefault();
      keys.add(key);
      return;
    }

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) {
      event.preventDefault();
      if (state.mode === "running") {
        if (key === "ArrowLeft") needleControl.angle -= Math.PI / 36;
        if (key === "ArrowRight") needleControl.angle += Math.PI / 36;
        if (key === "ArrowUp") needleControl.angle -= Math.PI / 12;
        if (key === "ArrowDown") needleControl.angle += Math.PI / 12;
        updateHud();
      }
    }
  });
  window.addEventListener("keyup", event => keys.delete(keyName(event)));
  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll("[data-key]").forEach(button => {
    const key = button.dataset.key;
    const press = event => {
      event.preventDefault();
      if (state.mode === "running") keys.add(key);
      button.classList.add("active");
    };
    const release = event => {
      event.preventDefault();
      keys.delete(key);
      button.classList.remove("active");
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointerleave", release);
    button.addEventListener("pointercancel", release);
  });

  function setNeedleFromPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    const pointerX = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const pointerY = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    needleControl.angle = Math.atan2(pointerX - WIDTH / 2, -(pointerY - HEIGHT / 2));
    updateHud();
  }

  canvas.addEventListener("pointerdown", event => {
    needleControl.dragging = true;
    canvas.setPointerCapture(event.pointerId);
    setNeedleFromPointer(event);
  });
  canvas.addEventListener("pointermove", event => {
    if (needleControl.dragging) setNeedleFromPointer(event);
  });
  canvas.addEventListener("pointerup", event => {
    needleControl.dragging = false;
    canvas.releasePointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointercancel", () => {
    needleControl.dragging = false;
  });

  ui.start.addEventListener("click", () => {
    if (state.mode === "paused") {
      resumeGame();
    } else if (state.mode === "transition") {
      resumeLevelTwo();
      playTone(520);
    } else {
      resetGame();
      playTone(440);
    }
  });
  ui.restart.addEventListener("click", () => {
    resetGame();
    playTone(520);
  });
  ui.pause.addEventListener("click", togglePause);
  ui.northLane.addEventListener("click", () => selectVessel(0));
  ui.southLane.addEventListener("click", () => selectVessel(1));
  ui.sound.addEventListener("click", () => {
    state.sound = !state.sound;
    ui.sound.style.opacity = state.sound ? "1" : "0.45";
    ui.sound.setAttribute("aria-label", state.sound ? "Mute sound" : "Enable sound");
    if (state.sound) playTone(520);
  });

  ui.best.textContent = formatScore(state.best);
  updateHud();
  requestAnimationFrame(frame);
})();
