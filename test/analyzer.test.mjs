import test from "node:test";
import assert from "node:assert/strict";
import { AttemptAnalyzer } from "../src/analyzer.js";
import { midiToFreq, writtenToSounding } from "../src/music.js";

// Concert pitch the mic would hear for written F3.
const TARGET = midiToFreq(writtenToSounding(53));

// Drive the analyzer with ~60 fps synthetic frames. `plan(t)` returns the
// frame at absolute time t in ms: { rms, cents, clarity }. cents === null
// means "no usable pitch this frame".
function run(plan, opts = {}) {
  const a = new AttemptAnalyzer(TARGET, opts);
  const dt = 16;
  for (let t = 0; t <= 3000; t += dt) {
    const { rms, cents, clarity } = plan(t);
    const freq = cents == null ? 0 : TARGET * Math.pow(2, cents / 1200);
    const res = a.push({ t, rms, freq, clarity: clarity ?? (cents == null ? 0 : 0.96) });
    if (res) return { res, analyzer: a };
  }
  return { res: null, analyzer: a };
}

const silentThen = (cents) => (t) =>
  t < 100 ? { rms: 0, cents: null } : { rms: 0.05, cents };

test("a clean, in-tune tone is a pass at ~0 cents", () => {
  const { res } = run(silentThen(0));
  assert.equal(res.type, "pass");
  assert.equal(res.keck, false);
  assert.ok(Math.abs(res.cents) < 2);
});

test("a steady but sharp tone passes and reports the cents deviation", () => {
  const { res } = run(silentThen(20));
  assert.equal(res.type, "pass");
  assert.ok(Math.abs(res.cents - 20) < 2);
});

test("a wrong-partial blip on the attack that then settles is a keck", () => {
  // First 80 ms a major-sixth-ish overshoot, then locks onto the note.
  const plan = (t) => {
    if (t < 100) return { rms: 0, cents: null };
    if (t < 180) return { rms: 0.05, cents: 120 };
    return { rms: 0.05, cents: 0 };
  };
  const { res } = run(plan);
  assert.equal(res.type, "keck");
  assert.equal(res.keck, true);
  assert.ok(Math.abs(res.cents) < 5); // settled on the correct note
});

test("settling on a different note entirely is a wrong note", () => {
  const { res } = run(silentThen(200)); // a whole tone sharp
  assert.equal(res.type, "wrong");
});

test("a tone just inside the 50-cent tolerance still passes", () => {
  const { res } = run(silentThen(45));
  assert.equal(res.type, "pass");
});

test("loud but unpitched air is never scored as a mistake", () => {
  // Above the amplitude threshold but clarity too low to trust the pitch.
  const plan = (t) => (t < 100 ? { rms: 0, cents: null } : { rms: 0.05, cents: 0, clarity: 0.2 });
  const { res, analyzer } = run(plan);
  assert.equal(res, null); // no verdict — not a pass, keck, or wrong
  assert.notEqual(analyzer.state, "done");
});

test("brief sound released under minHoldMs is aborted, not scored", () => {
  // Onset, stable wrong pitch, release at 150 ms < minHoldMs (220 ms).
  // The release path must abort immediately, not linger until the 2500 ms
  // timeout (which would eventually score the lingering frames as wrong).
  const plan = (t) => {
    if (t < 100) return { rms: 0, cents: null };
    if (t < 250) return { rms: 0.05, cents: 300 }; // 150 ms, coherent but wrong
    return { rms: 0, cents: null };
  };
  const { res, analyzer } = run(plan);
  assert.equal(res, null);
  assert.equal(analyzer.state, "idle"); // aborted and re-armed, not timed out
});

test("sustained but chaotic pitch is aborted, not scored as wrong", () => {
  // Pitch alternates ±250 ¢ every frame — far beyond maxCoherentSpread (100 ¢).
  const plan = (t) => {
    if (t < 100) return { rms: 0, cents: null };
    const cents = Math.floor((t - 100) / 16) % 2 === 0 ? 250 : -250;
    return { rms: 0.05, cents };
  };
  const { res } = run(plan);
  assert.equal(res, null); // chaotic pitch → abort, not a wrong note
});

test("sub-threshold breath never triggers an attempt", () => {
  const { res, analyzer } = run((t) => ({ rms: 0.005, cents: 0 }));
  assert.equal(res, null);
  assert.equal(analyzer.state, "idle");
});
