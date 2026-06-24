// main.js — wires audio, analysis, game state, and UI into the practice loop.

import { createUI } from "./ui.js";
import { AttemptAnalyzer, DEFAULTS } from "./analyzer.js";
import {
  createState,
  applyCorrect,
  applyMistake,
} from "./game.js";
import {
  midiToFreq,
  writtenToSounding,
  centsBetween,
  midiToName,
} from "./music.js";

const BEST_KEY = "toeter.bestStreak";
const INACTIVITY_MS = 60_000;
// How long amplitude must continuously stay below releaseRms before the next
// attack is accepted. One frame (~16 ms) is not enough — natural breath
// variation during a sustained note can dip that briefly, which would
// accidentally re-arm the new analyzer against the still-sounding old pitch.
const MIN_SILENCE_MS = 80;

const ui = createUI();

const state = createState();
state.best = loadBest();

// pitch.js and notation.js pull libraries from a CDN; import them lazily on
// Start so the app shell renders instantly and a network failure surfaces as a
// clear error on the button rather than a blank page.
let notation = null;
let mic = null;
let analyzer = null;
let target = null; // { writtenMidi, soundingFreq }
let armed = false;     // true once a genuine silence gap has been observed
let armStart = null;   // when the current below-threshold run began
let lastLoudTime = 0;
let paused = false;
let onsetRms = DEFAULTS.onsetRms;

ui.render(state);
ui.setNeedle(0);

// --- lifecycle -----------------------------------------------------------

ui.el.startBtn.addEventListener("click", start, { once: false });
ui.el.resumeBtn.addEventListener("click", resume);
document.getElementById("sensitivity").addEventListener("input", (e) => {
  onsetRms = parseFloat(e.target.value);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "d") ui.toggleDebug();
});

async function start() {
  ui.startError("");
  ui.el.startBtn.disabled = true;
  ui.el.startBtn.textContent = "Starting…";
  try {
    const [{ createMic }, { createNotation }] = await Promise.all([
      import("./pitch.js"),
      import("./notation.js"),
    ]);
    notation = createNotation(document.getElementById("notation"));
    mic = await createMic();
    await mic.resume();
  } catch (err) {
    ui.el.startBtn.disabled = false;
    ui.el.startBtn.textContent = "Start practice";
    ui.startError(
      "Couldn't start: " +
        (err && err.message ? err.message : "unknown error") +
        ". Microphone access is required (and a network connection on first run)."
    );
    return;
  }
  ui.showStartScreen(false);
  lastLoudTime = performance.now();
  nextNote();
  requestAnimationFrame(loop);
}

function resume() {
  paused = false;
  lastLoudTime = performance.now();
  ui.showStillThere(false);
}

// --- core loop -----------------------------------------------------------

function nextNote() {
  const writtenMidi = randInt(state.low, state.high);
  const soundingFreq = midiToFreq(writtenToSounding(writtenMidi));
  target = { writtenMidi, soundingFreq };
  analyzer = new AttemptAnalyzer(soundingFreq, {
    onsetRms,
    releaseRms: onsetRms * 0.6,
  });
  armed = false;
  armStart = null;
  notation.draw(writtenMidi);
  ui.setStatus("Play the note", "idle");
}

function loop(now) {
  requestAnimationFrame(loop);
  if (!mic) return;

  const { rms, freq, clarity } = mic.read();

  if (rms >= onsetRms) lastLoudTime = now;

  if (ui.el.debug && !ui.el.debug.classList.contains("hidden")) {
    const liveCents = freq > 0 ? centsBetween(freq, target.soundingFreq) : NaN;
    ui.setDebug(
      `rms ${rms.toFixed(3)} | f ${freq ? freq.toFixed(1) : "—"}Hz | ` +
        `clarity ${clarity.toFixed(2)} | ${Math.round(liveCents)}¢ | ` +
        `target ${midiToName(writtenToSounding(target.writtenMidi))} ` +
        `${target.soundingFreq.toFixed(1)}Hz | range ${state.low}-${state.high}`
    );
  }

  if (paused) return;

  // Inactivity: 60 s with no blowing -> "Still there?".
  if (now - lastLoudTime > INACTIVITY_MS) {
    paused = true;
    ui.showStillThere(true);
    return;
  }

  // Re-arm only after a genuine silent gap. A single low-amplitude frame is
  // not enough — breath variation during a sustained note can dip briefly
  // below the threshold, which would otherwise arm the new analyzer while
  // the old pitch is still sounding and score it as a wrong note.
  if (!armed) {
    if (rms < onsetRms * 0.6) {
      if (armStart === null) armStart = now;
      if (now - armStart >= MIN_SILENCE_MS) armed = true;
    } else {
      armStart = null;
    }
    if (!armed) return;
  }

  // Live tuning feedback while a clear pitch is sounding.
  if (analyzer.state === "onset" && clarity >= DEFAULTS.clarityMin && freq > 0) {
    ui.setNeedle(centsBetween(freq, target.soundingFreq), { live: true });
  }

  const result = analyzer.push({ t: now, rms, freq, clarity });
  if (result) {
    handleResult(result);
    nextNote();
  }
}

function handleResult(result) {
  ui.setNeedle(result.cents, { live: false });

  if (result.type === "pass") {
    applyCorrect(state);
  } else {
    applyMistake(state, result.type); // 'keck' | 'wrong'
  }

  switch (state.lastEvent) {
    case "pass":
      ui.setStatus(`✓ Clean — ${describeCents(result.cents)}`, "good");
      break;
    case "restore":
      ui.setStatus("✓ Correct — life restored (streak resumes at full lives)", "good");
      break;
    case "keck":
      ui.setStatus("✗ Keck — caught a wrong partial on the attack", "bad");
      break;
    case "wrong":
      ui.setStatus("✗ Wrong note", "bad");
      break;
    case "break":
      ui.setStatus(
        result.type === "keck" ? "✗ Keck — streak broken!" : "✗ Wrong note — streak broken!",
        "break"
      );
      break;
  }

  saveBest(state.best);
  ui.render(state);
}

// --- helpers -------------------------------------------------------------

function describeCents(cents) {
  const abs = Math.abs(cents);
  if (abs <= 5) return "dead in tune";
  const sign = cents > 0 ? "+" : "";
  return `${sign}${Math.round(cents)}¢ ${cents > 0 ? "sharp" : "flat"}`;
}

function randInt(lo, hi) {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function loadBest() {
  try {
    const v = parseInt(localStorage.getItem(BEST_KEY) || "0", 10);
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBest(best) {
  try {
    if (best > loadBest()) localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* localStorage unavailable — best simply won't persist */
  }
}
