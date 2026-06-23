// music.js — note math, horn-in-F transposition, and cents utilities.
// Pure module: no DOM, no network. Safe to import in Node for tests.

export const A4_HZ = 440;
export const A4_MIDI = 69;

// Horn in F is a transposing instrument: written pitch sounds a perfect
// fifth (7 semitones) LOWER. So the player reads `writtenMidi`, but the
// microphone hears `writtenMidi - 7`.
export const HORN_F_SEMITONES = 7;

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function midiToFreq(midi) {
  return A4_HZ * Math.pow(2, (midi - A4_MIDI) / 12);
}

export function freqToMidiFloat(freq) {
  return A4_MIDI + 12 * Math.log2(freq / A4_HZ);
}

// Signed cents from `refFreq` to `freq`. Positive = sharp, negative = flat.
export function centsBetween(freq, refFreq) {
  return 1200 * Math.log2(freq / refFreq);
}

// Written (read) MIDI -> sounding (concert) MIDI for horn in F.
export function writtenToSounding(writtenMidi) {
  return writtenMidi - HORN_F_SEMITONES;
}

// MIDI -> VexFlow key, e.g. 65 -> { key: "f/4" }, 61 -> { key: "c#/4" }.
// Uses sharps by default per the spec.
export function midiToVexKey(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const name = SHARP_NAMES[pc];
  const octave = Math.floor(midi / 12) - 1; // MIDI 60 == C4
  const letter = name[0].toLowerCase();
  const accidental = name.length > 1 ? "#" : "";
  return {
    key: `${letter}${accidental}/${octave}`,
    accidental,
    hasAccidental: accidental !== "",
  };
}

// MIDI -> human-readable name, e.g. 65 -> "F4".
export function midiToName(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${SHARP_NAMES[pc]}${octave}`;
}

// Nearest equal-tempered MIDI note to a frequency.
export function nearestMidi(freq) {
  return Math.round(freqToMidiFloat(freq));
}
