import test from "node:test";
import assert from "node:assert/strict";
import {
  midiToFreq,
  freqToMidiFloat,
  centsBetween,
  writtenToSounding,
  midiToVexKey,
  midiToName,
  nearestMidi,
} from "../src/music.js";

test("A4 maps to 440 Hz and back", () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
  assert.ok(Math.abs(freqToMidiFloat(440) - 69) < 1e-9);
});

test("a perfect fifth down is 7 semitones (horn in F transposition)", () => {
  // Written F3 (53) sounds concert Bb2 (46); written F4 (65) -> Bb3 (58).
  assert.equal(writtenToSounding(53), 46);
  assert.equal(writtenToSounding(65), 58);
  assert.equal(midiToName(46), "A#2"); // enharmonic Bb2
  assert.equal(midiToName(58), "A#3"); // enharmonic Bb3
});

test("half a semitone is 50 cents", () => {
  const c = centsBetween(midiToFreq(46.5), midiToFreq(46));
  assert.ok(Math.abs(c - 50) < 1e-6);
});

test("cents are signed: sharp positive, flat negative", () => {
  assert.ok(centsBetween(midiToFreq(60.1), midiToFreq(60)) > 0);
  assert.ok(centsBetween(midiToFreq(59.9), midiToFreq(60)) < 0);
});

test("midiToVexKey spells naturals and sharps in the right octave", () => {
  assert.deepEqual(midiToVexKey(65), { key: "f/4", accidental: "", hasAccidental: false });
  assert.deepEqual(midiToVexKey(53), { key: "f/3", accidental: "", hasAccidental: false });
  assert.deepEqual(midiToVexKey(61), { key: "c#/4", accidental: "#", hasAccidental: true });
  assert.equal(midiToVexKey(60).key, "c/4");
});

test("nearestMidi rounds a frequency to the closest note", () => {
  assert.equal(nearestMidi(midiToFreq(57)), 57);
  assert.equal(nearestMidi(midiToFreq(57.2)), 57);
  assert.equal(nearestMidi(midiToFreq(57.7)), 58);
});
