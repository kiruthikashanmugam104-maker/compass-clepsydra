(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const elements = {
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
    needle: document.getElementById("needle"),
    overlay: document.getElementById("overlay"),
    overlayEyebrow: document.getElementById("overlayEyebrow"),
    overlayTitle: document.getElementById("overlayTitle"),
    overlayText: document.getElementById("overlayText"),
    startButton: document.getElementById("startButton"),
    restartButton: document.getElementById("restartButton"),
    soundButton: document.getElementById("soundButton")
  };

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const keys = new Set();
  const headings = ["NORTH", "NORTHEAST", "EAST", "SOUTHEAST", "SOUTH", "SOUTHWEST", "WEST", "NORTHWEST"];
  const ship = { x: WIDTH / 2, y: HEIGHT / 2, angle: 0 };

  let running = false;
  let soundEnabled = true;
  let score = 0;
  let best = readBest();
  let timeLeft = 60;
  let elapsed = 0;
  let lastFrame = 0;
  let audioContext = null;

  function readBest() {
    try {
      return Number(localStorage.getItem("compass-clepsydra-best") || 0);
    } catch (_) {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem("compass-clepsydra-best", String(value));
    } catch (_) {
      // The interface remains usable when storage is unavailable.
    }
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(4, "0");
  }

  function headingFromDegrees(degrees) {
    const index = Math.round(degrees / 45) % headings.length;
    return headings[index];
  }

  function updateHud() {
    const waterPercent = Math.max(0, timeLeft / 60 * 100);
    const temperature = Math.round(18 + elapsed * 0.02);
    const degrees = ((ship.angle * 180 / Math.PI + 90) % 360 + 360) % 360;

    elements.score.textContent = formatScore(score);
    elements.best.textContent = formatScore(best);
    elements.time.textContent = timeLeft.toFixed(1);
    elements.level.textContent = String(Math.floor(score / 100) + 1).padStart(2, "0");
    elements.timeFill.style.width = `${waterPercent}%`;
    elements.timeFill.style.background = waterPercent < 25
      ? "linear-gradient(90deg, #ef665f, #ffc79d)"
      : "linear-gradient(90deg, #73d6c2, #efbd62)";
    elements.waterFill.style.height = `${waterPercent}%`;
    elements.waterValue.textContent = `${Math.round(waterPercent)}%`;
    elements.temperature.textContent = `${temperature}°C`;
    elements.temperatureFill.style.height = `${Math.min(100, Math.max(25, (temperature - 10) * 4))}%`;
    elements.temperatureText.textContent = temperature >= 25 ? "WARM CURRENT" : "CALM WATER";
    elements.azimuth.textContent = `${String(Math.round(degrees)).padStart(3, "0")}°`;
    elements.heading.textContent = headingFromDegrees(degrees);
  }

  function resetVoyage() {
    running = true;
    score = 0;
    timeLeft = 60;
    elapsed = 0;
    ship.x = WIDTH / 2;
    ship.y = HEIGHT / 2;
    ship.angle = 0;
    elements.overlay.classList.add("hidden");
    elements.startButton.textContent = "Start game";
    updateHud();
  }

  function endVoyage() {
    running = false;
    timeLeft = 0;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    updateHud();
    elements.overlayEyebrow.textContent = "Voyage complete";
    elements.overlayTitle.textContent = "The chart is open";
    elements.overlayText.textContent = "Your navigation distance has been recorded. Restart to chart another voyage.";
    elements.startButton.textContent = "Begin again";
    elements.overlay.classList.remove("hidden");
  }

  function playTone(frequency = 440) {
    if (!soundEnabled) return;

    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      gain.gain.setValueAtTime(0.035, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.12);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.12);
    } catch (_) {
      // Sound is optional.
    }
  }

  function update(dt) {
    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);

    let moveX = 0;
    let moveY = 0;
    if (keys.has("ArrowLeft") || keys.has("a")) moveX -= 1;
    if (keys.has("ArrowRight") || keys.has("d")) moveX += 1;
    if (keys.has("ArrowUp") || keys.has("w")) moveY -= 1;
    if (keys.has("ArrowDown") || keys.has("s")) moveY += 1;

    const directionLength = Math.hypot(moveX, moveY);
    if (directionLength) {
      moveX /= directionLength;
      moveY /= directionLength;
      ship.x = Math.max(35, Math.min(WIDTH - 35, ship.x + moveX * 150 * dt));
      ship.y = Math.max(35, Math.min(HEIGHT - 35, ship.y + moveY * 150 * dt));
      ship.angle = Math.atan2(moveY, moveX);
      score += dt * 8;
    }

    elements.needle.style.transform = `rotate(${ship.angle + Math.PI / 2}rad)`;
    updateHud();

    if (timeLeft <= 0) endVoyage();
  }

  function drawOcean(time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#16465a");
    gradient.addColorStop(0.55, "#0c3348");
    gradient.addColorStop(1, "#061721");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.save();
    ctx.strokeStyle = "rgba(216, 196, 154, 0.13)";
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
    ctx.lineWidth = 2;
    for (let line = 0; line < 4; line += 1) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(115, 214, 194, ${0.08 + line * 0.025})`;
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

    ctx.save();
    ctx.fillStyle = "rgba(216, 196, 154, 0.42)";
    ctx.font = "600 10px DM Sans";
    ctx.fillText("N 45°", 18, 24);
    ctx.fillText("S 45°", 18, HEIGHT - 18);
    ctx.fillText("E 12°", WIDTH - 58, HEIGHT - 18);
    ctx.restore();
  }

  function drawShip() {
    ctx.save();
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

  function draw(time) {
    drawOcean(time);
    drawShip();
  }

  function frame(time) {
    const dt = Math.min(0.033, (time - lastFrame) / 1000 || 0);
    lastFrame = time;
    if (running) update(dt);
    draw(time);
    requestAnimationFrame(frame);
  }

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener("keydown", event => {
    const key = keyName(event);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(key)) {
      event.preventDefault();
      keys.add(key);
    }
  });

  window.addEventListener("keyup", event => keys.delete(keyName(event)));
  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll("[data-key]").forEach(button => {
    const key = button.dataset.key;
    const press = event => {
      event.preventDefault();
      keys.add(key);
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

  elements.startButton.addEventListener("click", () => {
    resetVoyage();
    playTone(440);
  });

  elements.restartButton.addEventListener("click", () => {
    resetVoyage();
    playTone(520);
  });

  elements.soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    elements.soundButton.style.opacity = soundEnabled ? "1" : "0.45";
    elements.soundButton.setAttribute("aria-label", soundEnabled ? "Mute sound" : "Enable sound");
    if (soundEnabled) playTone(520);
  });

  elements.best.textContent = formatScore(best);
  updateHud();
  requestAnimationFrame(frame);
})();
