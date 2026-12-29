(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const timeText = document.getElementById("timeText");
  const timeFill = document.getElementById("timeFill");
  const levelEl = document.getElementById("level");
  const waterFill = document.getElementById("waterFill");
  const waterValue = document.getElementById("waterValue");
  const temperatureValue = document.getElementById("temperatureValue");
  const temperatureFill = document.getElementById("temperatureFill");
  const temperatureText = document.getElementById("temperatureText");
  const azimuthEl = document.getElementById("azimuth");
  const headingEl = document.getElementById("heading");
  const overlay = document.getElementById("overlay");
  const overlayEyebrow = document.getElementById("overlayEyebrow");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const startButton = document.getElementById("startButton");
  const restartButton = document.getElementById("restartButton");
  const needle = document.getElementById("needle");
  const soundButton = document.getElementById("soundButton");

  const W = canvas.width;
  const H = canvas.height;
  const keys = new Set();
  const particles = [];
  const sands = [];
  const hazards = [];
  const stars = [];
  const trails = [];

  let running = false;
  let ended = false;
  let soundEnabled = true;
  let score = 0;
  let best = Number(localStorage.getItem("compass-clepsydra-best") || 0);
  let timeLeft = 60;
  let lastFrame = 0;
  let spawnTimer = 0;
  let hazardTimer = 0;
  let elapsed = 0;
  let audioContext;

  const player = { x: W / 2, y: H / 2, r: 13, vx: 0, vy: 0, angle: 0 };

  bestEl.textContent = formatScore(best);

  for (let i = 0; i < 85; i += 1) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.4 + .3,
      alpha: Math.random() * .45 + .1
    });
  }

  function formatScore(value) {
    return String(Math.floor(value)).padStart(4, "0");
  }

  function updateHud() {
    const level = Math.floor(score / 100) + 1;
    const waterPercent = Math.max(0, timeLeft / 60 * 100);
    const temperature = Math.round(18 + elapsed * .045 + score * .012);
    const degrees = ((player.angle * 180 / Math.PI + 90) % 360 + 360) % 360;
    const headings = ["NORTH", "NORTHEAST", "EAST", "SOUTHEAST", "SOUTH", "SOUTHWEST", "WEST", "NORTHWEST"];
    const headingIndex = Math.round(degrees / 45) % 8;

    scoreEl.textContent = formatScore(score);
    bestEl.textContent = formatScore(best);
    levelEl.textContent = String(level).padStart(2, "0");
    timeText.textContent = timeLeft.toFixed(1);
    timeFill.style.width = `${Math.max(0, timeLeft / 60 * 100)}%`;
    timeFill.style.background = timeLeft < 15
      ? "linear-gradient(90deg, #ff5b62, #ffc0a6)"
      : "linear-gradient(90deg, #66e0c1, #f5c451)";
    waterFill.style.height = `${waterPercent}%`;
    waterValue.textContent = `${Math.round(waterPercent)}%`;
    temperatureValue.textContent = `${temperature}°C`;
    temperatureFill.style.height = `${Math.min(100, Math.max(25, (temperature - 10) * 4))}%`;
    temperatureText.textContent = temperature >= 25 ? "WARM CURRENT" : "CALM WATER";
    azimuthEl.textContent = `${String(Math.round(degrees)).padStart(3, "0")}°`;
    headingEl.textContent = headings[headingIndex];
  }

  function beep(frequency, duration = .08, volume = .035) {
    if (!soundEnabled) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      gain.gain.setValueAtTime(volume, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (_) {
      // Audio is optional; gameplay continues if a browser blocks it.
    }
  }

  function resetGame() {
    score = 0;
    timeLeft = 60;
    elapsed = 0;
    spawnTimer = 0;
    hazardTimer = 1;
    sands.length = 0;
    hazards.length = 0;
    particles.length = 0;
    trails.length = 0;
    player.x = W / 2;
    player.y = H / 2;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    needle.style.transform = "rotate(90deg)";
    running = true;
    ended = false;
    overlay.classList.add("hidden");
    updateHud();
  }

  function endGame() {
    running = false;
    ended = true;
    if (score > best) {
      best = score;
      localStorage.setItem("compass-clepsydra-best", String(best));
    }
    updateHud();
    overlayEyebrow.textContent = "Expedition complete";
    overlayTitle.textContent = score >= best && score > 0 ? "New chronicle" : "Time has spoken";
    overlayText.textContent = `You gathered ${score} points. The sands await another journey.`;
    startButton.textContent = "Play again";
    overlay.classList.remove("hidden");
  }

  function spawnSand() {
    const margin = 45;
    sands.push({
      x: margin + Math.random() * (W - margin * 2),
      y: margin + Math.random() * (H - margin * 2),
      r: 11,
      phase: Math.random() * Math.PI * 2,
      life: 8
    });
  }

  function spawnHazard() {
    const edge = Math.floor(Math.random() * 4);
    let x;
    let y;
    let vx;
    let vy;
    if (edge === 0) { x = -30; y = Math.random() * H; vx = 90 + Math.random() * 45; vy = (Math.random() - .5) * 70; }
    if (edge === 1) { x = W + 30; y = Math.random() * H; vx = -(90 + Math.random() * 45); vy = (Math.random() - .5) * 70; }
    if (edge === 2) { x = Math.random() * W; y = -30; vx = (Math.random() - .5) * 70; vy = 90 + Math.random() * 45; }
    if (edge === 3) { x = Math.random() * W; y = H + 30; vx = (Math.random() - .5) * 70; vy = -(90 + Math.random() * 45); }
    hazards.push({ x, y, r: 18, vx, vy, rotation: Math.random() * Math.PI * 2 });
  }

  function burst(x, y, color, count = 14) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 120;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .5 + Math.random() * .5,
        maxLife: 1,
        color,
        r: 1 + Math.random() * 3
      });
    }
  }

  function addTrail() {
    if (Math.hypot(player.vx, player.vy) > 20) {
      trails.push({ x: player.x, y: player.y, life: .35 });
    }
  }

  function update(dt) {
    elapsed += dt;
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      endGame();
      return;
    }

    let dx = 0;
    let dy = 0;
    if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1;
    if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
    if (keys.has("ArrowUp") || keys.has("w")) dy -= 1;
    if (keys.has("ArrowDown") || keys.has("s")) dy += 1;

    const length = Math.hypot(dx, dy);
    if (length) {
      dx /= length;
      dy /= length;
    }

    const acceleration = 1050;
    const friction = Math.pow(.0015, dt);
    player.vx = (player.vx + dx * acceleration * dt) * friction;
    player.vy = (player.vy + dy * acceleration * dt) * friction;
    const maxSpeed = 290;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > maxSpeed) {
      player.vx = player.vx / speed * maxSpeed;
      player.vy = player.vy / speed * maxSpeed;
    }

    player.x = Math.max(player.r + 8, Math.min(W - player.r - 8, player.x + player.vx * dt));
    player.y = Math.max(player.r + 8, Math.min(H - player.r - 8, player.y + player.vy * dt));
    if (speed > 4) player.angle = Math.atan2(player.vy, player.vx);
    needle.style.transform = `rotate(${player.angle + Math.PI / 2}rad)`;

    addTrail();
    trails.forEach(trail => { trail.life -= dt; });
    for (let i = trails.length - 1; i >= 0; i -= 1) {
      if (trails[i].life <= 0) trails.splice(i, 1);
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnSand();
      spawnTimer = Math.max(.55, 1.35 - elapsed * .008);
    }

    hazardTimer -= dt;
    if (hazardTimer <= 0) {
      spawnHazard();
      hazardTimer = Math.max(.65, 2.1 - elapsed * .018);
    }

    for (let i = sands.length - 1; i >= 0; i -= 1) {
      const sand = sands[i];
      sand.life -= dt;
      sand.phase += dt * 3;
      if (Math.hypot(player.x - sand.x, player.y - sand.y) < player.r + sand.r) {
        score += 10;
        timeLeft = Math.min(60, timeLeft + 1.5);
        burst(sand.x, sand.y, "#f5c451");
        sands.splice(i, 1);
        beep(660, .12);
        updateHud();
      } else if (sand.life <= 0) {
        sands.splice(i, 1);
      }
    }

    for (let i = hazards.length - 1; i >= 0; i -= 1) {
      const hazard = hazards[i];
      hazard.x += hazard.vx * dt;
      hazard.y += hazard.vy * dt;
      hazard.rotation += dt * 2.4;
      if (hazard.x < -80 || hazard.x > W + 80 || hazard.y < -80 || hazard.y > H + 80) {
        hazards.splice(i, 1);
        continue;
      }
      if (Math.hypot(player.x - hazard.x, player.y - hazard.y) < player.r + hazard.r - 4) {
        timeLeft -= 8;
        score = Math.max(0, score - 5);
        burst(hazard.x, hazard.y, "#ff5b62", 22);
        hazards.splice(i, 1);
        beep(110, .22, .06);
        updateHud();
        if (timeLeft <= 0) {
          timeLeft = 0;
          endGame();
          return;
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(.08, dt);
      p.vy *= Math.pow(.08, dt);
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateHud();
  }

  function drawBackground() {
    const gradient = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, W * .65);
    gradient.addColorStop(0, "#16465a");
    gradient.addColorStop(.55, "#0c3348");
    gradient.addColorStop(1, "#061721");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = "rgba(216, 196, 154, .13)";
    ctx.lineWidth = 1;
    const grid = 48;
    const offset = (elapsed * 7) % grid;
    for (let x = -grid + offset; x < W + grid; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = -grid + offset; y < H + grid; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(216, 196, 154, .16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([7, 8]);
    ctx.beginPath();
    ctx.moveTo(W * .08, H * .18);
    ctx.bezierCurveTo(W * .28, H * .02, W * .35, H * .42, W * .57, H * .28);
    ctx.bezierCurveTo(W * .73, H * .18, W * .84, H * .48, W * .94, H * .32);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W * .12, H * .82);
    ctx.bezierCurveTo(W * .32, H * .61, W * .42, H * .92, W * .66, H * .72);
    ctx.bezierCurveTo(W * .78, H * .62, W * .87, H * .84, W * .96, H * .68);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "rgba(216, 196, 154, .28)";
    ctx.font = "600 9px DM Sans";
    ctx.fillText("N 45°", 18, 24);
    ctx.fillText("S 45°", 18, H - 18);
    ctx.fillText("E 12°", W - 58, H - 18);
    ctx.restore();

    for (const star of stars) {
      ctx.globalAlpha = star.alpha + Math.sin(elapsed * .7 + star.x) * .08;
      ctx.fillStyle = "#eef5f8";
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSand(sand) {
    const pulse = 1 + Math.sin(sand.phase) * .12;
    ctx.save();
    ctx.translate(sand.x, sand.y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "#f5c451";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#f5c451";
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, -5);
    ctx.lineTo(9, 5);
    ctx.lineTo(0, 12);
    ctx.lineTo(-9, 5);
    ctx.lineTo(-9, -5);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff1ba";
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 7);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHazard(hazard) {
    ctx.save();
    ctx.translate(hazard.x, hazard.y);
    ctx.rotate(hazard.rotation);
    ctx.strokeStyle = "#ff5b62";
    ctx.fillStyle = "rgba(255, 91, 98, .14)";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ff5b62";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = i / 8 * Math.PI * 2;
      const radius = i % 2 ? 12 : 22;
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

  function drawPlayer() {
    for (const trail of trails) {
      ctx.globalAlpha = Math.max(0, trail.life / .35) * .25;
      ctx.fillStyle = "#66e0c1";
      ctx.beginPath();
      ctx.arc(trail.x, trail.y, player.r * .7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.shadowColor = "#66e0c1";
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#66e0c1";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#07111f";
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    drawBackground();
    sands.forEach(drawSand);
    hazards.forEach(drawHazard);
    drawPlayer();
    drawParticles();
  }

  function frame(timestamp) {
    const dt = Math.min(.033, (timestamp - lastFrame) / 1000 || 0);
    lastFrame = timestamp;
    if (running) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(key)) {
      event.preventDefault();
      keys.add(key);
    }
  });

  window.addEventListener("keyup", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  });

  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll("[data-key]").forEach(button => {
    const key = button.dataset.key;
    const press = event => {
      event.preventDefault();
      keys.add(key);
      button.classList.add("active");
    };
    const release = event => {
      event.prevent.preventDefault();
      keys.delete(key);
      button.classList.remove("active");
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointerleave", release);
    button.addEventListener("pointercancel", release);
  });

  startButton.addEventListener("click", () => {
    resetGame();
    beep(440, .1);
  });

  restartButton.addEventListener("click", () => {
    resetGame();
    beep(440, .1);
  });

  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundButton.style.opacity = soundEnabled ? "1" : ".45";
    soundButton.setAttribute("aria-label", soundEnabled ? "Mute sound" : "Enable sound");
    if (soundEnabled) beep(520, .08);
  });

  updateHud();
  draw();
  requestAnimationFrame(frame);
})();
