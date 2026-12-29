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
    waterFill: document.getElementById("waterFill"),
    waterValue: document.getElementById("waterValue"),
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
    restart: document.getElementById("restartButton"),
    sound: document.getElementById("soundButton")
  };

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const MAX_TIME = 90;
  const LEVEL_ONE_AZIMUTH = 225;
  const LEVEL_ONE_WATER = 65;
  const headings = ["NORTH", "NORTHEAST", "EAST", "SOUTHEAST", "SOUTH", "SOUTHWEST", "WEST", "NORTHWEST"];
  const keys = new Set();
  const chronometers = [];
  const tides = [];
  const particles = [];
  const wake = [];

  const ship = { x: WIDTH / 2, y: HEIGHT / 2, angle: 0, vx: 0, vy: 0, radius: 16 };
  const gate = { x: WIDTH - 48, y: HEIGHT / 2, width: 18, open: false, opening: 0 };
  const needleControl = { angle: 0, dragging: false };
  const state = {
    mode: "ready",
    score: 0,
    best: readNumber("compass-clepsydra-best"),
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
    gateMatched: false,
    gatePause: 0,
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
    const water = Math.max(0, Math.min(100, state.water));
    const temperature = Math.round(state.temperature);
    const degrees = ((needleControl.angle * 180 / Math.PI) % 360 + 360) % 360;
    const azimuthMatch = angularDistance(degrees, state.targetAzimuth) <= 7;
    const waterMatch = Math.abs(water - state.targetWater) <= 4;
    const gateReady = azimuthMatch && waterMatch;

    ui.score.textContent = formatScore(state.score);
    ui.best.textContent = formatScore(state.best);
    ui.time.textContent = state.time.toFixed(1);
    ui.level.textContent = String(state.level).padStart(2, "0");
    ui.timeFill.style.width = `${Math.max(0, state.time / MAX_TIME * 100)}%`;
    ui.timeFill.style.background = state.time / MAX_TIME < 0.25
      ? "linear-gradient(90deg, #ef665f, #ffc79d)"
      : "linear-gradient(90deg, #73d6c2, #efbd62)";
    ui.waterFill.style.height = `${water}%`;
    ui.waterValue.textContent = `${Math.round(water)}%`;
    ui.temperature.textContent = `${temperature}°C`;
    ui.temperatureFill.style.height = `${Math.min(100, Math.max(25, (temperature - 10) * 4))}%`;
    ui.temperatureText.textContent = state.temperatureDirection > 0 ? "EXPANDING" : "CONTRACTING";
    ui.azimuth.textContent = `${String(Math.round(degrees)).padStart(3, "0")}°`;
    ui.heading.textContent = headingName(degrees);
    ui.needle.style.transform = `rotate(${needleControl.angle}rad)`;
    ui.targetAzimuth.textContent = `${String(Math.round(state.targetAzimuth)).padStart(3, "0")}°`;
    ui.targetWater.textContent = `${Math.round(state.targetWater)}%`;
    ui.gateStatus.textContent = gateReady ? "READY" : gate.open ? "OPEN" : "LOCKED";
    ui.gateStatus.classList.toggle("open", gateReady || gate.open);
    if (ui.levelHint) {
      ui.levelHint.hidden = state.level !== 1 || state.mode !== "running";
      ui.objectiveProgress.textContent = state.level === 1
        ? `Azimuth ${azimuthMatch ? "matched" : "not matched"} · Water ${waterMatch ? "matched" : "not matched"}`
        : "";
    }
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
    state.gateMatched = false;
    state.gatePause = 0;
    gate.open = false;
    gate.opening = 0;
    needleControl.angle = 180 * Math.PI / 180;
    needleControl.dragging = false;
    ship.x = WIDTH / 2;
    ship.y = HEIGHT / 2;
    ship.angle = 0;
    ship.vx = 0;
    ship.vy = 0;
    chronometers.length = 0;
    tides.length = 0;
    particles.length = 0;
    wake.length = 0;
    ui.overlay.classList.add("hidden");
    ui.start.textContent = "Start game";
    ui.overlayEyebrow.textContent = "Sea chart 01 · The Meridian";
    ui.overlayTitle.textContent = "Beginner cartographer voyage";
    ui.overlayText.textContent = "Steer the single vessel with WASD or the arrow keys. Turn the needle with the left/right arrow keys or drag on the sea chart. Match 225° azimuth and 65% water to open the gate.";
    ui.levelHint.hidden = false;
    updateHud();
  }

  function finishGame() {
    state.mode = "finished";
    state.time = 0;
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
    updateHud();
    ui.overlayEyebrow.textContent = "Voyage complete";
    ui.overlayTitle.textContent = "The chart is recorded";
    ui.overlayText.textContent = `You scored ${formatScore(state.score)} points and reached level ${state.level}.`;
    ui.start.textContent = "Chart another voyage";
    ui.overlay.classList.remove("hidden");
  }

  function spawnChronometer() {
    const margin = 42;
    chronometers.push({
      x: margin + Math.random() * (WIDTH - margin * 2),
      y: margin + Math.random() * (HEIGHT - margin * 2),
      radius: 13,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      lifetime: 9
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

  function addWake() {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 25) {
      wake.push({ x: ship.x - Math.cos(ship.angle) * 15, y: ship.y - Math.sin(ship.angle) * 15, life: 0.5 });
    }
  }

  function updateShip(dt) {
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
      ship.vx += inputX * 950 * dt;
      ship.vy += inputY * 950 * dt;
      ship.angle = Math.atan2(inputY, inputX);
    }

    const damping = Math.pow(0.0018, dt);
    ship.vx *= damping;
    ship.vy *= damping;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 285) {
      ship.vx = ship.vx / speed * 285;
      ship.vy = ship.vy / speed * 285;
    }

    ship.x = Math.max(32, Math.min(WIDTH - 32, ship.x + ship.vx * dt));
    ship.y = Math.max(32, Math.min(HEIGHT - 32, ship.y + ship.vy * dt));
    addWake();
  }

  function updateEntities(dt) {
    for (let i = chronometers.length - 1; i >= 0; i -= 1) {
      const item = chronometers[i];
      item.age += dt;
      item.phase += dt * 3;
      const distance = Math.hypot(ship.x - item.x, ship.y - item.y);

      if (distance < ship.radius + item.radius) {
        state.score += 25;
        state.time = Math.min(MAX_TIME, state.time + 1.5);
        state.water = Math.min(100, state.water + 4);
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
      if (distance < ship.radius + tide.radius - 3 && state.invulnerable <= 0) {
        state.time = Math.max(0, state.time - 7);
        state.water = Math.max(0, state.water - 8);
        state.invulnerable = 1.1;
        createBurst(tide.x, tide.y, "#ef665f", 22);
        tides.splice(i, 1);
        playTone(115, 0.22);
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
    const temperaturePhase = Math.sin(state.elapsed * Math.PI / 7);
    state.temperatureDirection = Math.cos(state.elapsed * Math.PI / 7) >= 0 ? 1 : -1;
    state.temperature = 18 + temperaturePhase * 8;

    if (state.dripTimer <= 0) {
      state.dripTimer = state.level === 1 ? 1.2 : 0.42;
      const change = state.level === 1 ? 0.6 : state.temperatureDirection * 2.2;
      state.water = Math.max(8, Math.min(92, state.water + change));
    }

    const degrees = ((needleControl.angle * 180 / Math.PI) % 360 + 360) % 360;
    const azimuthMatch = angularDistance(degrees, state.targetAzimuth) <= (state.level === 1 ? 10 : 7);
    const waterMatch = Math.abs(state.water - state.targetWater) <= (state.level === 1 ? 6 : 4);

    if (!gate.open && !state.gateMatched && azimuthMatch && waterMatch) {
      state.gateMatched = true;
      gate.open = true;
      gate.opening = 1.8;
      state.score += 250;
      state.level += 1;
      state.time = Math.min(MAX_TIME, state.time + 12);
      createBurst(gate.x, gate.y, "#73d6c2", 28);
      playTone(880, 0.28);
    }

    if (gate.open) {
      gate.opening -= dt;
      if (gate.opening <= 0) {
        gate.open = false;
        state.gateMatched = false;
        const targets = [45, 90, 135, 180, 225, 270, 315, 360];
        state.targetAzimuth = targets[(state.level - 1) % targets.length];
        state.targetWater = [35, 45, 55, 65, 75, 85][(state.level - 1) % 6];
      }
    }
  }

  function update(dt) {
    state.elapsed += dt;
    state.time = Math.max(0, state.time - dt);
    state.invulnerable = Math.max(0, state.invulnerable - dt);
    state.spawnChronometer -= dt;
    state.spawnTide -= dt;
    state.dripTimer -= dt;

    updateShip(dt);
    updateEntities(dt);
    updateInstrumentSystem(dt);

    if (state.spawnChronometer <= 0) {
      spawnChronometer();
      state.spawnChronometer = Math.max(0.65, 1.35 - state.level * 0.08);
    }
    if (state.spawnTide <= 0 && state.level !== 1) {
      spawnTide();
      state.spawnTide = Math.max(0.7, 2.2 - state.level * 0.12);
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
    ctx.fillStyle = "rgba(239, 102, 95, 0.16)";
    ctx.strokeStyle = "#ef665f";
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
    ctx.restore();
  }

  function drawShip() {
    ctx.save();
    ctx.globalAlpha = state.invulnerable > 0 && Math.floor(state.elapsed * 12) % 2 ? 0.35 : 1;
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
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
      if (state.mode === "running") {
        if (key === "ArrowLeft") needleControl.angle -= Math.PI / 36;
        if (key === "ArrowRight") needleControl.angle += Math.PI / 36;
        if (key === "ArrowUp") needleControl.angle -= Math.PI / 12;
        if (key === "ArrowDown") needleControl.angle += Math.PI / 12;
        updateHud();
      }
      button.classList.add("active");
    };
    const release = event => {
      event.preventDefault();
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
    resetGame();
    playTone(440);
  });
  ui.restart.addEventListener("click", () => {
    resetGame();
    playTone(520);
  });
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
