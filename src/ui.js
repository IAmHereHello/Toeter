// ui.js — all DOM reads/writes for the trainer. Browser only.

const $ = (id) => document.getElementById(id);

export function createUI() {
  const el = {
    lives: $("lives"),
    streak: $("streak"),
    streakBox: $("streak-box"),
    best: $("best"),
    status: $("status"),
    needleIndicator: $("needle-indicator"),
    centsReadout: $("cents-readout"),
    debug: $("debug"),
    startScreen: $("start-screen"),
    startBtn: $("start-btn"),
    startError: $("start-error"),
    stillThere: $("still-there"),
    resumeBtn: $("resume-btn"),
  };

  // Build the three life icons once.
  el.lives.innerHTML = "";
  const hearts = [];
  for (let i = 0; i < 3; i++) {
    const span = document.createElement("span");
    span.className = "heart";
    span.textContent = "♥"; // ♥
    el.lives.appendChild(span);
    hearts.push(span);
  }

  function renderLives(lives) {
    hearts.forEach((h, i) => {
      h.classList.toggle("full", i < lives);
      h.classList.toggle("empty", i >= lives);
    });
  }

  function render(state) {
    renderLives(state.lives);
    el.streak.textContent = String(state.streak);
    el.best.textContent = String(state.best);
    const frozen = state.lives < 3;
    el.streakBox.classList.toggle("frozen", frozen);
    el.streakBox.classList.toggle("active", !frozen);
  }

  // Position the tuning needle. cents is signed (+ sharp / - flat). The gauge
  // spans +/-50 cents; the value is clamped for display but shown exactly.
  function setNeedle(cents, { live = false } = {}) {
    const clamped = Math.max(-50, Math.min(50, cents));
    el.needleIndicator.style.left = `${50 + clamped}%`;
    const abs = Math.abs(cents);
    let zone = "good";
    if (abs > 35) zone = "bad";
    else if (abs > 15) zone = "ok";
    el.needleIndicator.dataset.zone = zone;
    el.needleIndicator.classList.toggle("live", live);

    if (!isFinite(cents)) {
      el.centsReadout.textContent = "–";
    } else {
      const sign = cents > 0.5 ? "+" : "";
      const dir = abs <= 5 ? "in tune" : cents > 0 ? "sharp" : "flat";
      el.centsReadout.textContent = `${sign}${Math.round(cents)}¢ ${dir}`;
    }
  }

  function setStatus(msg, type = "idle") {
    el.status.textContent = msg;
    el.status.dataset.type = type;
  }

  function startError(msg) {
    el.startError.textContent = msg;
  }

  function showStartScreen(show) {
    el.startScreen.classList.toggle("hidden", !show);
  }

  function showStillThere(show) {
    el.stillThere.classList.toggle("hidden", !show);
  }

  function setDebug(text) {
    el.debug.textContent = text;
  }
  function toggleDebug() {
    el.debug.classList.toggle("hidden");
  }

  return {
    el,
    render,
    setNeedle,
    setStatus,
    startError,
    showStartScreen,
    showStillThere,
    setDebug,
    toggleDebug,
  };
}
