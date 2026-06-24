// analyzer.js — per-attempt audio state machine.
// Consumes a stream of frames {t, rms, freq, clarity} and produces one
// result per note attempt: { type: 'pass' | 'keck' | 'wrong', cents, keck }.
//
// Pure logic (only depends on music.js cents math) so it can be driven with
// synthetic frames in tests.

import { centsBetween } from "./music.js";

export const DEFAULTS = {
  onsetRms: 0.02, // linear RMS that counts as "blowing has started"
  releaseRms: 0.012, // lower bound (hysteresis) that counts as "stopped"
  clarityMin: 0.85, // pitchy clarity below this => unreliable pitch
  attackMs: 140, // window after onset in which a keck can be detected
  minHoldMs: 220, // min sustained amplitude before the release path can score
  settleWindowMs: 160, // trailing window of stable pitch needed to "settle"
  settleSpreadCents: 35, // max spread of cents within the settle window
  keckCents: 50, // > halfway to the adjacent semitone
  correctCents: 50, // within this of target => the correct note
  maxAttemptMs: 2500, // give up waiting for a stable pitch after this long
  maxCoherentSpread: 100, // ¢; abort if pitch is too chaotic to be an intentional note
};

export class AttemptAnalyzer {
  constructor(targetSoundingFreq, opts = {}) {
    this.target = targetSoundingFreq;
    this.o = { ...DEFAULTS, ...opts };
    this.reset();
  }

  reset() {
    this.state = "idle"; // 'idle' -> 'onset' -> 'done'
    this.onsetTime = 0;
    this.keck = false;
    this.frames = []; // high-clarity frames since onset: {t, cents}
  }

  // Feed one frame. Returns a result object when the attempt resolves,
  // otherwise null.
  push(frame) {
    const { t, rms, freq, clarity } = frame;

    if (this.state === "idle") {
      if (rms >= this.o.onsetRms) {
        this.state = "onset";
        this.onsetTime = t;
        this.frames = [];
        this.keck = false;
      } else {
        return null;
      }
    }
    if (this.state !== "onset") return null;

    const usable = clarity >= this.o.clarityMin && freq > 0;
    const cents = usable ? centsBetween(freq, this.target) : null;
    if (usable) this.frames.push({ t, cents });

    const dt = t - this.onsetTime;

    // Keck: a wrong-partial blip during the attack, before the pitch locks.
    if (usable && dt <= this.o.attackMs && Math.abs(cents) > this.o.keckCents) {
      this.keck = true;
    }

    // Score via the settle path only once the player has held for minHoldMs.
    // Gating here (not just in the release path) stops a brief speech sound
    // with stable pitch from being scored via settle before the note is held
    // long enough to be intentional.
    if (dt >= this.o.minHoldMs) {
      const settled = this._trySettle(t);
      if (settled) return this._finish(settled.cents);
    }

    // Timed out waiting for a stable pitch. If pitch was incoherent (speech,
    // noise) abort; otherwise judge with the best estimate we have.
    if (dt > this.o.maxAttemptMs) {
      const est = this._bestEstimate();
      if (est == null) { this.reset(); return null; }
      return this._finish(est);
    }

    // Player released. If held for less than minHoldMs, abort immediately —
    // don't linger waiting for timeout, which would eventually score the
    // lingering frames as a wrong note.
    if (rms < this.o.releaseRms) {
      if (dt < this.o.minHoldMs) { this.reset(); return null; }
      const est = this._bestEstimate();
      if (est != null) return this._finish(est);
      this.reset();
      return null;
    }

    return null;
  }

  // Median cents over the trailing settle window, but only if that window
  // is densely populated and tightly clustered.
  _trySettle(now) {
    const win = this.frames.filter((f) => f.t >= now - this.o.settleWindowMs);
    if (win.length < 4) return null;
    if (win[win.length - 1].t - win[0].t < this.o.settleWindowMs * 0.6) return null;
    const sorted = win.map((f) => f.cents).sort((a, b) => a - b);
    const spread = sorted[sorted.length - 1] - sorted[0];
    if (spread > this.o.settleSpreadCents) return null;
    return { cents: median(sorted) };
  }

  _bestEstimate() {
    if (this.frames.length < 3) return null;
    const tail = this.frames.slice(-6).map((f) => f.cents).sort((a, b) => a - b);
    // Abort if pitch was chaotic — speech wanders far more than a horn note.
    const spread = tail[tail.length - 1] - tail[0];
    if (spread > this.o.maxCoherentSpread) return null;
    return median(tail);
  }

  _finish(cents) {
    this.state = "done";
    const onPitch = Math.abs(cents) <= this.o.correctCents;
    let type;
    if (onPitch) type = this.keck ? "keck" : "pass";
    else type = "wrong";
    return { type, cents, keck: this.keck };
  }
}

function median(sortedArr) {
  const n = sortedArr.length;
  if (n === 0) return null;
  const mid = Math.floor(n / 2);
  return n % 2 ? sortedArr[mid] : (sortedArr[mid - 1] + sortedArr[mid]) / 2;
}
