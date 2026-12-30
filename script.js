(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreVal");
  const bestEl = document.getElementById("bestVal");
  const waveEl = document.getElementById("waveVal");
  const hullFillEl = document.getElementById("hullFill");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const startBtn = document.getElementById("startBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const instructionsBox = document.getElementById("instructionsBox");
  const levelSelect = document.getElementById("levelSelect");
  const levelBtns = document.querySelectorAll(".level-btn");
  const chamberAVal = document.getElementById("chamberAVal");
  const chamberBVal = document.getElementById("chamberBVal");
  const pumpABBtn = document.getElementById("pumpABBtn");
  const pumpBABtn = document.getElementById("pumpBABtn");
  const equalizeBtn = document.getElementById("equalizeBtn");
  const ventAlembicBtn = document.getElementById("ventAlembicBtn");
  const vaporRateSlider = document.getElementById("vaporRateSlider");
  const autoVaporBtn = document.getElementById("autoVaporBtn");
  const condenseBtn = document.getElementById("condenseBtn");
  const coolBtn = document.getElementById("coolBtn");
  const liquidVal = document.getElementById("liquidVal");
  const tempVal = document.getElementById("tempVal");
  const pressureVal = document.getElementById("pressureVal");
  const flaskVal = document.getElementById("flaskVal");
  const objectiveVal = document.getElementById("objectiveVal");

  const W = canvas.width;
  const H = canvas.height;
  const BEST_KEY = "nautilus_alembic_best_v1";

  // Procedural Web Audio API underwater sound effects
  let audioCtx = null;
  function playTone(freq, duration, type = "sine", vol = 0.08, slideTo = null) {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + duration);
      }
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  const LEVELS = {
    1: { name: "Sunlit Shallows", startWave: 1, topColor: "#062c49", bottomColor: "#020b16" },
    2: { name: "Twilight Trench", startWave: 3, topColor: "#071d38", bottomColor: "#020712" },
    3: { name: "Abyssal Vent", startWave: 5, topColor: "#14102b", bottomColor: "#04020a" },
  };
  const alembic = {
    a: 50,
    b: 50,
    liquid: 0,
    temp: 28,
    pressure: 35,
    flaskProgress: 0,
    flasksFilled: 0,
    pureRun: true,
    flowDir: 0,
    flowTimer: 0,
    vaporRate: 12,
    autoVapor: true,
    vaporPhase: 0,
  };

  function updateAlembicHud() {
    chamberAVal.textContent = `${Math.round(alembic.a)}%`;
    chamberBVal.textContent = `${Math.round(alembic.b)}%`;
    liquidVal.textContent = `${Math.round(alembic.liquid)}%`;
    tempVal.textContent = `${Math.round(alembic.temp)}°C`;
    tempVal.style.color = alembic.temp >= 95 ? "#f43f5e" : alembic.temp >= 70 ? "#f59e0b" : "#38bdf8";
    pressureVal.textContent = `${Math.round(alembic.pressure)} PSI`;
    pressureVal.style.color = alembic.pressure >= 80 ? "#f43f5e" : alembic.pressure >= 65 ? "#f59e0b" : "#38bdf8";
    flaskVal.textContent = `${alembic.flasksFilled} (${Math.round(alembic.flaskProgress)}%)`;
    const targetFlasks = selectedLevel === 3 ? 5 : 3;
    const purityTag = alembic.pureRun ? "PURE" : "WARN";
    objectiveVal.textContent = `${Math.min(targetFlasks, alembic.flasksFilled)} / ${targetFlasks} ${purityTag}`;
    objectiveVal.style.color =
      alembic.flasksFilled >= targetFlasks ? "#22c55e" : alembic.pureRun ? "#38bdf8" : "#f59e0b";
  }

  function transferBallast(from, to, amount) {
    const moved = Math.min(alembic[from], 100 - alembic[to], amount);
    alembic[from] -= moved;
    alembic[to] += moved;
    alembic.pressure = Math.min(100, alembic.pressure + 6);
    alembic.flowDir = from === "a" ? 1 : -1;
    alembic.flowTimer = 0.45;
    updateAlembicHud();
  }

  function equalizeAlembic() {
    const avg = (alembic.a + alembic.b) / 2;
    alembic.a = avg;
    alembic.b = avg;
    alembic.flowDir = 0;
    alembic.flowTimer = 0.35;
    updateAlembicHud();
  }

  function ventAlembic() {
    alembic.a = Math.max(10, alembic.a - 15);
    alembic.b = Math.max(10, alembic.b - 15);
    alembic.pressure = Math.max(10, alembic.pressure - 22);
    alembic.flowTimer = 0.35;
    playTone(190, 0.22, "triangle", 0.07, 90);
    spawnParticles(W / 2, 110, "#bae6fd", 14, 130);
    updateAlembicHud();
  }

  function coolAlembic() {
    alembic.temp = Math.max(20, alembic.temp - 18);
    alembic.pressure = Math.max(10, alembic.pressure - 8);
    playTone(520, 0.16, "sine", 0.06, 280);
    spawnParticles(W / 2, 115, "#bae6fd", 10, 100);
    updateAlembicHud();
  }

  function condenseVapor() {
    if (alembic.temp >= 100) {
      playTone(140, 0.25, "sawtooth", 0.08, 110);
      spawnParticles(W / 2, 110, "#f43f5e", 10, 120);
      return;
    }
    const takeA = Math.min(alembic.a, 10);
    const takeB = Math.min(alembic.b, 10);
    const total = takeA + takeB;
    if (total <= 0) return;
    alembic.a -= takeA;
    alembic.b -= takeB;
    const gained = total * 0.75;
    alembic.liquid = Math.min(100, alembic.liquid + gained);
    alembic.flaskProgress += gained * 2;
    if (alembic.flaskProgress >= 100) {
      alembic.flaskProgress -= 100;
      alembic.flasksFilled += 1;
      if (state === "playing") {
        score += 50;
      }
      spawnParticles(rightXFixed(), 130, "#a855f7", 16, 150);
      const targetFlasks = selectedLevel === 3 ? 5 : 3;
      if (state === "playing" && alembic.flasksFilled >= targetFlasks && alembic.pureRun) {
        triggerLevelComplete();
      }
    }
    if (state === "playing") {
      score += 10;
      updateHud();
    }
    spawnParticles(W / 2, 145, "#22d3ee", 16, 130);
    playTone(660, 0.18, "sine", 0.07, 880);
    updateAlembicHud();
  }

  function rightXFixed() {
    return W / 2 + 45 + 46;
  }

  let selectedLevel = 1;

  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  bestEl.textContent = bestScore;

  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2, down: false };

  let state = "menu"; // menu | playing | paused | gameover
  let score = 0;
  let wave = 1;
  let shakeTime = 0;
  let lastTime = 0;
  let spawnTimer = 0;
  let waveTimer = 0;
  let levelIntroTimer = 0;

  const player = {
    x: W / 2,
    y: H - 80,
    vx: 0,
    vy: 0,
    radius: 18,
    angle: 0,
    hull: 100,
    maxHull: 100,
    invuln: 0,
    cooldown: 0,
    onGround: false,
  };

  const GRAVITY = 680;
  const JUMP_FORCE = -390;
  const FLOOR_Y = H - 34;
  const WALL_WIDTH = 34;

  const LEVEL_PLATFORMS = {
    1: [
      { x: 110, y: 410, w: 170, h: 16, safe: true },
      { x: 365, y: 330, w: 170, h: 16, baseX: 365, rangeX: 95, speed: 1.5, phase: 0, dx: 0 },
      { x: 620, y: 410, w: 170, h: 16, safe: true },
      { x: 200, y: 230, w: 150, h: 16, baseY: 230, rangeY: 45, speed: 1.8, phase: 1.2, dy: 0 },
      { x: 550, y: 230, w: 150, h: 16, baseX: 550, rangeX: 70, speed: 1.4, phase: 2.1, dx: 0 },
    ],
    2: [
      { x: 80, y: 420, w: 135, h: 16, safe: true },
      { x: 280, y: 355, w: 130, h: 16, baseX: 280, rangeX: 85, speed: 2.1, phase: 0.4, dx: 0 },
      { x: 520, y: 355, w: 130, h: 16, baseX: 520, rangeX: 85, speed: 2.1, phase: 3.5, dx: 0 },
      { x: 690, y: 420, w: 130, h: 16, safe: true },
      { x: 160, y: 250, w: 120, h: 16, baseY: 250, rangeY: 55, speed: 2.2, phase: 1.0, dy: 0 },
      { x: 390, y: 195, w: 120, h: 16, baseX: 390, rangeX: 110, speed: 2.4, phase: 2.0, dx: 0 },
      { x: 620, y: 250, w: 120, h: 16, baseY: 250, rangeY: 55, speed: 2.2, phase: 4.1, dy: 0 },
    ],
  };
  let platforms = LEVEL_PLATFORMS[1].map((p) => ({ ...p }));

  const safeZones = [
    { x: 48, y: FLOOR_Y - 6, w: 85, h: 6 },
    { x: W - 133, y: FLOOR_Y - 6, w: 85, h: 6 },
  ];

  const rocks = [
    { x: 150, y: FLOOR_Y - 26, w: 54, h: 26 },
    { x: 425, y: FLOOR_Y - 34, w: 68, h: 34 },
    { x: 700, y: FLOOR_Y - 24, w: 52, h: 24 },
  ];

  const vents = [
    { x: 280, y: FLOOR_Y, w: 32, h: 22 },
    { x: 590, y: FLOOR_Y, w: 36, h: 26 },
  ];

  const crushers = [
    { x: 260, y: 270, w: 34, h: 95, baseY: 270, rangeY: 85, speed: 2.0, phase: 0 },
    { x: 605, y: 250, w: 34, h: 95, baseY: 250, rangeY: 95, speed: 2.3, phase: 2.2 },
  ];

  let harpoons = [];
  let enemies = [];
  let pearls = [];
  let particles = [];
  let bubbles = [];

  function initBubbles() {
    bubbles = Array.from({ length: 36 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.5 + Math.random() * 4,
      speed: 18 + Math.random() * 35,
      alpha: 0.12 + Math.random() * 0.28,
    }));
  }

  function resetGame() {
    score = 0;
    wave = LEVELS[selectedLevel].startWave;
    shakeTime = 0;
    spawnTimer = selectedLevel === 1 ? 1.4 : 0.6;
    waveTimer = 0;
    levelIntroTimer = selectedLevel === 1 ? 6.0 : 3.5;

    player.x = W / 2;
    player.y = FLOOR_Y - player.radius;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.hull = player.maxHull;
    player.invuln = 0;
    player.cooldown = 0;

    harpoons = [];
    enemies = [];
    pearls = [];
    particles = [];
    pumpABBtn.addEventListener("click", () => transferBallast("a", "b", 15));
  pumpBABtn.addEventListener("click", () => transferBallast("b", "a", 15));
  equalizeBtn.addEventListener("click", equalizeAlembic);
  ventAlembicBtn.addEventListener("click", ventAlembic);
  condenseBtn.addEventListener("click", condenseVapor);
  coolBtn.addEventListener("click", coolAlembic);

  vaporRateSlider.addEventListener("input", (e) => {
    alembic.vaporRate = Number(e.target.value) || 0;
  });

  autoVaporBtn.addEventListener("click", () => {
    alembic.autoVapor = !alembic.autoVapor;
    autoVaporBtn.classList.toggle("active", alembic.autoVapor);
    autoVaporBtn.textContent = `AUTO VAPOR: ${alembic.autoVapor ? "ON" : "OFF"}`;
  });

  const layout = LEVEL_PLATFORMS[selectedLevel] || LEVEL_PLATFORMS[2];
  platforms = layout.map((p) => ({ ...p }));
  alembic.pressure = selectedLevel >= 2 ? 50 : 35;
  updateAlembicHud();
  initBubbles();
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = bestScore;
    waveEl.textContent = wave;
    const pct = Math.max(0, Math.min(100, (player.hull / player.maxHull) * 100));
    hullFillEl.style.width = `${pct}%`;
    if (pct > 50) {
      hullFillEl.style.background = "linear-gradient(90deg, #22c55e, #38bdf8)";
    } else if (pct > 25) {
      hullFillEl.style.background = "linear-gradient(90deg, #f59e0b, #eab308)";
    } else {
      hullFillEl.style.background = "linear-gradient(90deg, #ef4444, #f43f5e)";
    }
  }

  function spawnParticles(x, y, color, count = 12, speed = 150) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        r: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  function spawnEnemy() {
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    const margin = 36;
    if (edge === 0) {
      x = Math.random() * W;
      y = -margin;
    } else if (edge === 1) {
      x = W + margin;
      y = Math.random() * H;
    } else if (edge === 2) {
      x = Math.random() * W;
      y = H + margin;
    } else {
      x = -margin;
      y = Math.random() * H;
    }

    const roll = Math.random();
    const isBrute = roll > 0.78 && wave >= 2;
    const isDart = roll < 0.28;

    enemies.push({
      x,
      y,
      radius: isBrute ? 24 : isDart ? 12 : 17,
      speed: (isBrute ? 62 : isDart ? 145 : 95) + wave * 6,
      hp: isBrute ? 3 : 1,
      maxHp: isBrute ? 3 : 1,
      color: isBrute ? "#f43f5e" : isDart ? "#a855f7" : "#fb923c",
      points: isBrute ? 35 : isDart ? 20 : 15,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  function fireHarpoon() {
    if (player.cooldown > 0) return;
    player.cooldown = 0.22;
    const speed = 560;
    const dx = Math.cos(player.angle);
    const dy = Math.sin(player.angle);
    harpoons.push({
      x: player.x + dx * (player.radius + 6),
      y: player.y + dy * (player.radius + 6),
      vx: dx * speed,
      vy: dy * speed,
      angle: player.angle,
      life: 1.4,
    });
    spawnParticles(player.x + dx * 20, player.y + dy * 20, "#38bdf8", 5, 90);
  }

  function startGame() {
    resetGame();
    nextLevelBtn.style.display = "none";
    state = "playing";
    overlay.classList.add("hidden");
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
      overlayTitle.textContent = "PAUSED";
      overlayDesc.textContent = "Press P or click below to resume your dive.";
      startBtn.textContent = "RESUME";
      levelSelect.style.display = "none";
      overlay.classList.remove("hidden");
    } else if (state === "paused") {
      state = "playing";
      overlay.classList.add("hidden");
    }
  }

  function triggerLevelComplete() {
    state = "gameover";
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    updateHud();
    const isFinal = selectedLevel === 3;
    overlayTitle.textContent = isFinal ? "FINAL CHALLENGE COMPLETE!" : "PURE ELIXIRS ISOLATED";
    overlayDesc.textContent = isFinal
      ? `Master Alchemist! You isolated all 5 pure elixirs in the Abyssal Vent without overheating or crossing the pressure redline. Final Score: ${score}.`
      : `Level ${selectedLevel} Complete! You isolated 3 pure elixirs without overheating or crossing the pressure redline. Score: ${score}.`;
    startBtn.textContent = "REPLAY LEVEL";
    nextLevelBtn.style.display = selectedLevel < 3 ? "inline-block" : "none";
    levelSelect.style.display = "flex";
    overlay.classList.remove("hidden");
  }

  function triggerGameOver() {
    state = "gameover";
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    updateHud();
    overlayTitle.textContent = "HULL BREACHED";
    overlayDesc.textContent = `You reached Wave ${wave} (${LEVELS[selectedLevel].name}) with a final score of ${score}.`;
    startBtn.textContent = "DIVE AGAIN";
    nextLevelBtn.style.display = "none";
    levelSelect.style.display = "flex";
    overlay.classList.remove("hidden");
  }

  function update(dt) {
    // Two-Node Chamber-Ballast Alembic Machine (background centerpiece)
    const cx = W / 2;
    const cy = 92;
    const chW = 46;
    const chH = 74;
    const gap = 90;
    const leftX = cx - gap / 2 - chW;
    const rightX = cx + gap / 2;

    // Connecting pipe
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(leftX + chW, cy + chH / 2 - 7, gap, 14);
    ctx.strokeStyle = alembic.flowTimer > 0 || alembic.autoVapor ? "#38bdf8" : "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(leftX + chW, cy + chH / 2 - 7, gap, 14);

    // Vapor pulse dots inside connecting pipe
    if ((alembic.autoVapor && alembic.vaporRate > 0) || alembic.flowTimer > 0) {
      const dir = alembic.flowDir || 1;
      for (let i = 0; i < 3; i++) {
        const t = (alembic.vaporPhase + i / 3) % 1;
        const px = dir > 0 ? leftX + chW + t * gap : rightX - t * gap;
        ctx.fillStyle = "#bae6fd";
        ctx.beginPath();
        ctx.arc(px, cy + chH / 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Chamber A & Chamber B with clear vapor levels
    [
      { x: leftX, level: alembic.a, label: "CHAMBER A" },
      { x: rightX, level: alembic.b, label: "CHAMBER B" },
    ].forEach((ch) => {
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 2;
      ctx.fillRect(ch.x, cy, chW, chH);
      ctx.strokeRect(ch.x, cy, chW, chH);

      // Vapor fill
      const fillH = (ch.level / 100) * (chH - 6);
      const vaporGrad = ctx.createLinearGradient(0, cy + chH - fillH, 0, cy + chH);
      vaporGrad.addColorStop(0, "rgba(186, 230, 253, 0.75)");
      vaporGrad.addColorStop(1, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = vaporGrad;
      ctx.fillRect(ch.x + 3, cy + chH - 3 - fillH, chW - 6, fillH);

      // Condensed liquid fraction at chamber base
      const liqH = (alembic.liquid / 100) * (chH - 6) * 0.45;
      if (liqH > 0) {
        ctx.fillStyle = "rgba(6, 182, 212, 0.85)";
        ctx.fillRect(ch.x + 3, cy + chH - 3 - liqH, chW - 6, liqH);
      }

      // Label above chamber
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ch.label, ch.x + chW / 2, cy - 6);

      // Clear numeric vapor level inside chamber
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.fillText(`${Math.round(ch.level)}%`, ch.x + chW / 2, cy + chH / 2 + 4);
    });

    // Collection flasks to receive condensed elixirs
    for (let f = 0; f < 3; f++) {
      const fx = rightX + chW + 24 + f * 30;
      const fy = cy + 22;
      const fw = 20;
      const fh = 42;
      const isFilled = f < alembic.flasksFilled;
      const isCurrent = f === alembic.flasksFilled % 3 && !isFilled;
      const pct = isFilled ? 100 : isCurrent ? alembic.flaskProgress : 0;

      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeStyle = isFilled ? "#a855f7" : "rgba(148, 163, 184, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeRect(fx, fy, fw, fh);

      if (pct > 0) {
        const fhFill = (pct / 100) * (fh - 4);
        ctx.fillStyle = isFilled ? "#a855f7" : "#22d3ee";
        ctx.fillRect(fx + 2, fy + fh - 2 - fhFill, fw - 4, fhFill);
      }

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(pct)}%`, fx + fw / 2, fy + fh + 11);
    }

    // Temperature gauge bar
    const gx = leftX - 28;
    const gy = cy + 6;
    const gw = 12;
    const gh = chH - 12;
    const tempPct = Math.max(0, Math.min(1, (alembic.temp - 20) / 100));
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.strokeStyle = alembic.temp >= 100 ? "#f43f5e" : "rgba(148, 163, 184, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    const tFill = tempPct * (gh - 4);
    ctx.fillStyle = alembic.temp >= 100 ? "#f43f5e" : alembic.temp >= 70 ? "#f59e0b" : "#38bdf8";
    ctx.fillRect(gx + 2, gy + gh - 2 - tFill, gw - 4, tFill);

    // Central Pressure Gauge with Critical Redline Warning
    const pgX = cx;
    const pgY = cy + 12;
    const pgR = 22;
    const isRedline = alembic.pressure >= 80;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = isRedline ? "#f43f5e" : "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pgX, pgY, pgR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Redline arc (80% - 100%)
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pgX, pgY, pgR - 4, -Math.PI * 0.15, Math.PI * 0.25);
    ctx.stroke();

    // Needle
    const needleAng = -Math.PI * 0.85 + (alembic.pressure / 100) * Math.PI * 1.1;
    ctx.strokeStyle = isRedline ? "#f43f5e" : "#fde047";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pgX, pgY);
    ctx.lineTo(pgX + Math.cos(needleAng) * (pgR - 6), pgY + Math.sin(needleAng) * (pgR - 6));
    ctx.stroke();

    ctx.fillStyle = isRedline ? "#f43f5e" : "#e2e8f0";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(alembic.pressure)} PSI`, pgX, pgY + pgR + 11);
    if (isRedline) {
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.012);
      ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.fillText("CRITICAL PRESSURE!", pgX, pgY - pgR - 6);
    }
    // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();

    // Bubbles always drift
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -10) {
        b.y = H + 10;
        b.x = Math.random() * W;
      }
    }

    if (state !== "playing") return;

    if (alembic.flowTimer > 0) {
      alembic.flowTimer = Math.max(0, alembic.flowTimer - dt);
    }

    if (alembic.autoVapor && alembic.vaporRate > 0) {
      const diff = alembic.a - alembic.b;
      if (Math.abs(diff) > 0.2) {
        const step = Math.sign(diff) * Math.min(Math.abs(diff) * 0.5, alembic.vaporRate * dt);
        alembic.a -= step;
        alembic.b += step;
        alembic.flowDir = step > 0 ? 1 : -1;
        alembic.vaporPhase = (alembic.vaporPhase + dt * (1.5 + alembic.vaporRate * 0.1)) % 1;
        updateAlembicHud();
      }
    }

    // Temperature rises during operation; cool down when needed to prevent flask overheating
    const heatGain = (1.6 + (alembic.autoVapor ? alembic.vaporRate * 0.08 : 0)) * dt;
    alembic.temp = Math.min(120, alembic.temp + heatGain);
    if (alembic.temp >= 100) {
      alembic.pureRun = false;
      player.hull = Math.max(0, player.hull - 3 * dt);
      updateHud();
      if (player.hull <= 0) {
        triggerGameOver();
        return;
      }
    }
    // Pressure rises with operation & heat (faster in high-pressure Level 2+); vent/cool/condense to lower it
    const pressureMult = selectedLevel >= 2 ? 1.65 : 1.0;
    alembic.pressure = Math.min(100, alembic.pressure + (1.2 + alembic.temp * 0.015) * pressureMult * dt);
    if (alembic.pressure >= 80) {
      alembic.pureRun = false;
    }
    if (alembic.pressure >= 85) {
      player.hull = Math.max(0, player.hull - 2.5 * dt);
      updateHud();
      if (player.hull <= 0) {
        triggerGameOver();
        return;
      }
    }
    updateAlembicHud();

    if (levelIntroTimer > 0) {
      levelIntroTimer = Math.max(0, levelIntroTimer - dt);
    }

    waveTimer += dt;
    if (waveTimer >= 18) {
      waveTimer = 0;
      wave += 1;
      updateHud();
      spawnParticles(player.x, player.y, "#fde047", 18, 180);
    }

    // Player movement (left, right, jump + underwater gravity)
    let ax = 0;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ax -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ax += 1;

    const moveAccel = 1250;
    const damping = 0.86;
    player.vx = (player.vx + ax * moveAccel * dt) * Math.pow(damping, dt * 60);

    if ((keys.has("KeyW") || keys.has("ArrowUp")) && player.onGround) {
      player.vy = JUMP_FORCE;
      player.onGround = false;
      spawnParticles(player.x, player.y + player.radius, "#bae6fd", 8, 95);
    }

    player.vy += GRAVITY * dt;

    const prevBottom = player.y + player.radius;
    const prevX = player.x;
    player.x = Math.max(
      WALL_WIDTH + player.radius,
      Math.min(W - WALL_WIDTH - player.radius, player.x + player.vx * dt)
    );
    player.y += player.vy * dt;
    player.onGround = false;

    // Update movable platforms
    for (const plat of platforms) {
      const oldX = plat.x;
      const oldY = plat.y;
      if (plat.rangeX) {
        plat.phase += plat.speed * dt;
        plat.x = plat.baseX + Math.sin(plat.phase) * plat.rangeX;
      }
      if (plat.rangeY) {
        plat.phase += plat.speed * dt;
        plat.y = plat.baseY + Math.sin(plat.phase) * plat.rangeY;
      }
      plat.dx = plat.x - oldX;
      plat.dy = plat.y - oldY;
    }

    // Platform collisions (landing from above + carry player)
    for (const plat of platforms) {
      const withinX = player.x + player.radius * 0.7 > plat.x && player.x - player.radius * 0.7 < plat.x + plat.w;
      if (withinX && player.vy >= 0 && prevBottom <= plat.y + 8 + Math.abs(plat.dy || 0) && player.y + player.radius >= plat.y) {
        player.y = plat.y - player.radius;
        player.vy = 0;
        player.onGround = true;
        if (plat.dx) {
          player.x = Math.max(
            WALL_WIDTH + player.radius,
            Math.min(W - WALL_WIDTH - player.radius, player.x + plat.dx)
          );
        }
      }
    }

    // Update moving crushing depth hazards (speed & range scale with ballast imbalance & pressure in Level 2+)
    const imbalance = Math.abs(alembic.a - alembic.b) / 100;
    const hazardScale = selectedLevel >= 2 ? 1.1 + imbalance * 0.9 + (alembic.pressure / 100) * 0.45 : 0.85;
    for (const c of crushers) {
      c.phase += c.speed * hazardScale * dt;
      c.y = c.baseY + Math.sin(c.phase) * c.rangeY;

      const closestX = Math.max(c.x, Math.min(player.x, c.x + c.w));
      const closestY = Math.max(c.y, Math.min(player.y, c.y + c.h));
      const dx = player.x - closestX;
      const dy = player.y - closestY;
      if (dx * dx + dy * dy < player.radius * player.radius && player.invuln <= 0) {
        player.hull = Math.max(0, player.hull - 25);
        player.invuln = 0.9;
        shakeTime = 0.25;
        player.vx = player.x < c.x + c.w / 2 ? -220 : 220;
        spawnParticles(player.x, player.y, "#f43f5e", 16, 180);
        updateHud();
        if (player.hull <= 0) {
          triggerGameOver();
          return;
        }
      }
    }

    // Rock collision boundaries
    for (const rock of rocks) {
      const closestX = Math.max(rock.x, Math.min(player.x, rock.x + rock.w));
      const closestY = Math.max(rock.y, Math.min(player.y, rock.y + rock.h));
      const dx = player.x - closestX;
      const dy = player.y - closestY;
      if (dx * dx + dy * dy < player.radius * player.radius) {
        if (prevBottom <= rock.y + 6 && player.vy >= 0) {
          player.y = rock.y - player.radius;
          player.vy = 0;
          player.onGround = true;
        } else {
          player.x = prevX;
          player.vx = 0;
        }
      }
    }

    // Seafloor & ceiling collisions
    if (player.y + player.radius >= FLOOR_Y) {
      player.y = FLOOR_Y - player.radius;
      player.vy = 0;
      player.onGround = true;
    } else if (player.y - player.radius < 0) {
      player.y = player.radius;
      player.vy = 0;
    }

    player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

    if (player.cooldown > 0) player.cooldown -= dt;
    if (player.invuln > 0) player.invuln -= dt;
    if (shakeTime > 0) shakeTime -= dt;

    if (mouse.down || keys.has("Space")) {
      fireHarpoon();
    }

    // Spawn enemies
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEnemy();
      spawnTimer = Math.max(0.32, 1.35 - wave * 0.1);
    }

    // Update harpoons
    for (let i = harpoons.length - 1; i >= 0; i--) {
      const h = harpoons[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.life -= dt;
      if (h.life <= 0 || h.x < -30 || h.x > W + 30 || h.y < -30 || h.y > H + 30) {
        harpoons.splice(i, 1);
      }
    }

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.wobble += dt * 4;
      const ang = Math.atan2(player.y - e.y, player.x - e.x);
      e.x += Math.cos(ang) * e.speed * dt;
      e.y += Math.sin(ang) * e.speed * dt;

      // Harpoon collision
      let hit = false;
      for (let j = harpoons.length - 1; j >= 0; j--) {
        const h = harpoons[j];
        if (Math.hypot(h.x - e.x, h.y - e.y) < e.radius + 6) {
          harpoons.splice(j, 1);
          e.hp -= 1;
          spawnParticles(h.x, h.y, e.color, 7, 120);
          if (e.hp <= 0) {
            score += e.points;
            if (score > bestScore) {
              bestScore = score;
              localStorage.setItem(BEST_KEY, String(bestScore));
            }
            spawnParticles(e.x, e.y, e.color, 16, 190);
            if (Math.random() < 0.28) {
              pearls.push({ x: e.x, y: e.y, r: 8, life: 9 });
            }
            enemies.splice(i, 1);
            updateHud();
            hit = true;
          }
          break;
        }
      }
      if (hit) continue;

      // Player collision
      if (player.invuln <= 0 && Math.hypot(player.x - e.x, player.y - e.y) < player.radius + e.radius - 2) {
        player.hull -= 20;
        player.invuln = 0.85;
        shakeTime = 0.22;
        spawnParticles(player.x, player.y, "#f43f5e", 18, 200);
        enemies.splice(i, 1);
        updateHud();
        if (player.hull <= 0) {
          triggerGameOver();
          return;
        }
      }
    }

    // Update pearls
    for (let i = pearls.length - 1; i >= 0; i--) {
      const p = pearls[i];
      p.life -= dt;
      if (p.life <= 0) {
        pearls.splice(i, 1);
        continue;
      }
      if (Math.hypot(player.x - p.x, player.y - p.y) < player.radius + p.r + 4) {
        score += 25;
        player.hull = Math.min(player.maxHull, player.hull + 10);
        spawnParticles(p.x, p.y, "#fde047", 12, 140);
        pearls.splice(i, 1);
        updateHud();
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
  }

  function draw() {
    ctx.save();
    if (shakeTime > 0) {
      const mag = 6 * (shakeTime / 0.22);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // Ocean gradient (with moving depth gradient in Level 2+)
    const lvl = LEVELS[selectedLevel];
    const shift = selectedLevel >= 2 ? Math.sin(performance.now() * 0.0012) * 0.14 : 0;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, lvl.topColor);
    grad.addColorStop(Math.max(0.25, Math.min(0.85, 0.55 + shift)), "#04162b");
    grad.addColorStop(1, lvl.bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Two-Node Chamber-Ballast Alembic Machine (background centerpiece)
    const cx = W / 2;
    const cy = 92;
    const chW = 46;
    const chH = 74;
    const gap = 90;
    const leftX = cx - gap / 2 - chW;
    const rightX = cx + gap / 2;

    // Connecting pipe
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(leftX + chW, cy + chH / 2 - 7, gap, 14);
    ctx.strokeStyle = alembic.flowTimer > 0 || alembic.autoVapor ? "#38bdf8" : "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(leftX + chW, cy + chH / 2 - 7, gap, 14);

    // Vapor pulse dots inside connecting pipe
    if ((alembic.autoVapor && alembic.vaporRate > 0) || alembic.flowTimer > 0) {
      const dir = alembic.flowDir || 1;
      for (let i = 0; i < 3; i++) {
        const t = (alembic.vaporPhase + i / 3) % 1;
        const px = dir > 0 ? leftX + chW + t * gap : rightX - t * gap;
        ctx.fillStyle = "#bae6fd";
        ctx.beginPath();
        ctx.arc(px, cy + chH / 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Chamber A & Chamber B with clear vapor levels
    [
      { x: leftX, level: alembic.a, label: "CHAMBER A" },
      { x: rightX, level: alembic.b, label: "CHAMBER B" },
    ].forEach((ch) => {
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 2;
      ctx.fillRect(ch.x, cy, chW, chH);
      ctx.strokeRect(ch.x, cy, chW, chH);

      // Vapor fill
      const fillH = (ch.level / 100) * (chH - 6);
      const vaporGrad = ctx.createLinearGradient(0, cy + chH - fillH, 0, cy + chH);
      vaporGrad.addColorStop(0, "rgba(186, 230, 253, 0.75)");
      vaporGrad.addColorStop(1, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = vaporGrad;
      ctx.fillRect(ch.x + 3, cy + chH - 3 - fillH, chW - 6, fillH);

      // Condensed liquid fraction at chamber base
      const liqH = (alembic.liquid / 100) * (chH - 6) * 0.45;
      if (liqH > 0) {
        ctx.fillStyle = "rgba(6, 182, 212, 0.85)";
        ctx.fillRect(ch.x + 3, cy + chH - 3 - liqH, chW - 6, liqH);
      }

      // Label above chamber
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ch.label, ch.x + chW / 2, cy - 6);

      // Clear numeric vapor level inside chamber
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.fillText(`${Math.round(ch.level)}%`, ch.x + chW / 2, cy + chH / 2 + 4);
    });

    // Collection flasks to receive condensed elixirs
    for (let f = 0; f < 3; f++) {
      const fx = rightX + chW + 24 + f * 30;
      const fy = cy + 22;
      const fw = 20;
      const fh = 42;
      const isFilled = f < alembic.flasksFilled;
      const isCurrent = f === alembic.flasksFilled % 3 && !isFilled;
      const pct = isFilled ? 100 : isCurrent ? alembic.flaskProgress : 0;

      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.strokeStyle = isFilled ? "#a855f7" : "rgba(148, 163, 184, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeRect(fx, fy, fw, fh);

      if (pct > 0) {
        const fhFill = (pct / 100) * (fh - 4);
        ctx.fillStyle = isFilled ? "#a855f7" : "#22d3ee";
        ctx.fillRect(fx + 2, fy + fh - 2 - fhFill, fw - 4, fhFill);
      }

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(pct)}%`, fx + fw / 2, fy + fh + 11);
    }

    // Temperature gauge bar
    const gx = leftX - 28;
    const gy = cy + 6;
    const gw = 12;
    const gh = chH - 12;
    const tempPct = Math.max(0, Math.min(1, (alembic.temp - 20) / 100));
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.strokeStyle = alembic.temp >= 100 ? "#f43f5e" : "rgba(148, 163, 184, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    const tFill = tempPct * (gh - 4);
    ctx.fillStyle = alembic.temp >= 100 ? "#f43f5e" : alembic.temp >= 70 ? "#f59e0b" : "#38bdf8";
    ctx.fillRect(gx + 2, gy + gh - 2 - tFill, gw - 4, tFill);

    // Central Pressure Gauge with Critical Redline Warning
    const pgX = cx;
    const pgY = cy + 12;
    const pgR = 22;
    const isRedline = alembic.pressure >= 80;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = isRedline ? "#f43f5e" : "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pgX, pgY, pgR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Redline arc (80% - 100%)
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pgX, pgY, pgR - 4, -Math.PI * 0.15, Math.PI * 0.25);
    ctx.stroke();

    // Needle
    const needleAng = -Math.PI * 0.85 + (alembic.pressure / 100) * Math.PI * 1.1;
    ctx.strokeStyle = isRedline ? "#f43f5e" : "#fde047";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pgX, pgY);
    ctx.lineTo(pgX + Math.cos(needleAng) * (pgR - 6), pgY + Math.sin(needleAng) * (pgR - 6));
    ctx.stroke();

    ctx.fillStyle = isRedline ? "#f43f5e" : "#e2e8f0";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(alembic.pressure)} PSI`, pgX, pgY + pgR + 11);
    if (isRedline) {
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.012);
      ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.fillText("CRITICAL PRESSURE!", pgX, pgY - pgR - 6);
    }
    // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();

    // Bubbles
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -10) {
        b.y = H + 10;
        b.x = Math.random() * W;
      }
    }

    // Abyssal trench walls
    ctx.fillStyle = "#04121f";
    ctx.fillRect(0, 0, WALL_WIDTH, H);
    ctx.fillRect(W - WALL_WIDTH, 0, WALL_WIDTH, H);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(WALL_WIDTH, 0);
    ctx.lineTo(WALL_WIDTH, FLOOR_Y);
    ctx.moveTo(W - WALL_WIDTH, 0);
    ctx.lineTo(W - WALL_WIDTH, FLOOR_Y);
    ctx.stroke();

    // Seafloor
    ctx.fillStyle = "#082032";
    ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    ctx.lineTo(W, FLOOR_Y);
    ctx.stroke();

    // Hydrothermal vents
    for (const vent of vents) {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.moveTo(vent.x - vent.w / 2, vent.y);
      ctx.lineTo(vent.x - vent.w / 4, vent.y - vent.h);
      ctx.lineTo(vent.x + vent.w / 4, vent.y - vent.h);
      ctx.lineTo(vent.x + vent.w / 2, vent.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(249, 115, 22, 0.7)";
      ctx.fillRect(vent.x - vent.w / 5, vent.y - vent.h - 2, (vent.w * 2) / 5, 4);
    }

    // Moving crushing depth hazards with clear warning
    for (const c of crushers) {
      ctx.save();
      ctx.fillStyle = "rgba(127, 29, 29, 0.88)";
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 2;
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeRect(c.x, c.y, c.w, c.h);

      // Hazard warning label
      ctx.fillStyle = "#fde047";
      ctx.font = "bold 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("! CRUSH !", c.x + c.w / 2, c.y - 6);
      ctx.restore();
    }

    // Seafloor rocks
    for (const rock of rocks) {
      ctx.fillStyle = "#172a3a";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rock.x, rock.y, rock.w, rock.h, 8);
      ctx.fill();
      ctx.stroke();
    }

    // Safe landing areas on seafloor
    for (const zone of safeZones) {
      ctx.fillStyle = "rgba(34, 197, 94, 0.85)";
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    }

    // Underwater platforms (static, movable, and safe landing)
    for (const plat of platforms) {
      ctx.fillStyle = plat.safe ? "#0d3b3e" : "#0f3454";
      ctx.strokeStyle = plat.safe ? "rgba(34, 197, 94, 0.75)" : "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 2;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }

    // Pearls
    for (const p of pearls) {
      ctx.save();
      ctx.fillStyle = "#fde047";
      ctx.shadowColor = "#fde047";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();
    }

    // Harpoons
    for (const h of harpoons) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.angle);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();

      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(6, -4);
      ctx.lineTo(6, 4);
      ctx.closePath();
      ctx.fill();
      // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();
    }

    // Enemies
    for (const e of enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();

      // Tentacle/fin accent
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.55, e.wobble, e.wobble + Math.PI);
      ctx.stroke();
      // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();
    }

    // Player submersible
    if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);

      // Glow
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 16;

      // Hull body
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.ellipse(0, 0, player.radius + 4, player.radius - 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cockpit dome
      ctx.fillStyle = "#bae6fd";
      ctx.beginPath();
      ctx.arc(6, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      // Harpoon launcher barrel
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(player.radius - 2, -2.5, 12, 5);
      // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();
    }

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Level 1 single-screen trench & two-node alembic introduction banner
    if (state === "playing" && levelIntroTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, levelIntroTimer);
      ctx.fillStyle = "rgba(7, 24, 42, 0.85)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 270, H - 72, 540, 32);
      ctx.strokeRect(W / 2 - 270, H - 72, 540, 32);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      const introText =
        selectedLevel === 1
          ? "LEVEL 1: ABYSSAL TRENCH — Balance Chamber A & B, then click CONDENSE!"
          : `LEVEL ${selectedLevel}: ${LEVELS[selectedLevel].name.toUpperCase()} — Manage pressure & condense flasks!`;
      ctx.fillText(introText, W / 2, H - 52);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0);
    lastTime = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state === "playing" || state === "paused") {
        togglePause();
      }
      return;
    }
    if (e.code === "Enter" && state !== "playing") {
      if (state === "paused") {
        togglePause();
      } else {
        startGame();
      }
      return;
    }
    if (state === "playing") {
      if (e.code === "KeyQ") transferBallast("a", "b", 15);
      else if (e.code === "KeyE") transferBallast("b", "a", 15);
      else if (e.code === "KeyR") equalizeAlembic();
      else if (e.code === "KeyC") condenseVapor();
      else if (e.code === "KeyF") coolAlembic();
      else if (e.code === "KeyV") ventAlembic();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    mouse.x = (e.clientX - rect.left) * scaleX;
    mouse.y = (e.clientY - rect.top) * scaleY;
  });

  canvas.addEventListener("mousedown", () => {
    mouse.down = true;
  });

  window.addEventListener("mouseup", () => {
    mouse.down = false;
  });

  levelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      levelBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedLevel = Number(btn.dataset.level) || 1;
    });
  });

  instructionsBtn.addEventListener("click", () => {
    instructionsBox.classList.toggle("collapsed");
  });

  startBtn.addEventListener("click", () => {
    if (state === "paused") {
      togglePause();
    } else {
      startGame();
    }
  });

  nextLevelBtn.addEventListener("click", () => {
    if (selectedLevel < 3) {
      selectedLevel += 1;
      levelBtns.forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.level) === selectedLevel);
      });
    }
    startGame();
  });

  pumpABBtn.addEventListener("click", () => transferBallast("a", "b", 15));
  pumpBABtn.addEventListener("click", () => transferBallast("b", "a", 15));
  equalizeBtn.addEventListener("click", equalizeAlembic);
  ventAlembicBtn.addEventListener("click", ventAlembic);
  condenseBtn.addEventListener("click", condenseVapor);
  coolBtn.addEventListener("click", coolAlembic);

  vaporRateSlider.addEventListener("input", (e) => {
    alembic.vaporRate = Number(e.target.value) || 0;
  });

  autoVaporBtn.addEventListener("click", () => {
    alembic.autoVapor = !alembic.autoVapor;
    autoVaporBtn.classList.toggle("active", alembic.autoVapor);
    autoVaporBtn.textContent = `AUTO VAPOR: ${alembic.autoVapor ? "ON" : "OFF"}`;
  });

  updateAlembicHud();
  initBubbles();
  requestAnimationFrame(loop);
})();
