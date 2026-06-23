# Toeter — French Horn Pitch & Clean-Attack Trainer

A browser app for practising note accuracy and clean attacks on the French
horn. A note appears in notation; you play it into your microphone; the app
judges your pitch and listens for **kecks** (catching a wrong partial on the
attack before settling on the note).

## Run it

```bash
npm start
```

Then open **http://localhost:8000** and allow microphone access.

> A local web origin is required — opening `index.html` as a `file://` URL
> won't work, because both ES modules and microphone access need an
> http(s)/localhost secure context. `npm start` provides that with a tiny
> built-in server (no dependencies to install).

Run the logic tests with:

```bash
npm test
```

## How it works

**Pitch detection.** Uses [`pitchy`](https://github.com/ianprime0509/pitchy)
(McLeod Pitch Method) loaded from a CDN. It's autocorrelation-based, so it
locks onto the fundamental instead of being fooled by the horn's strong
overtone series the way a naive FFT peak-pick would be.

**Transposition.** Notation is **written pitch for horn in F**, but your horn
sounds a perfect fifth (7 semitones) lower. The app displays `writtenMidi` and
compares your audio against `midiToFreq(writtenMidi − 7)`. Starting range is
written **F3–F4** (concert Bb2–Bb3).

**Keck detection.** From the moment your amplitude crosses the onset threshold,
the analyzer watches the attack window. If the detected pitch strays more than
50 cents from target (more than halfway to the adjacent semitone) and then
settles back on the correct note, it's a **keck** (a mistake). If it settles on
a different note entirely, it's a **wrong note**. If it settles within 50 cents
with no keck, it's a **pass**, and the tuning needle shows your cents deviation.

**Lives & streak.**

- Start with 3/3 lives. A mistake costs one; a correct note restores one (max 3).
- The streak only increments at full lives. The note that restores you from
  2/3 → 3/3 doesn't count — the streak resumes on the _next_ correct note.
- Three mistakes in a row empties your lives, breaks the streak (→ 0), and
  refills lives.

**Range progression.**

- Every 5 streak increments, the range grows 1 semitone on each side.
- The range is frozen while you're below full lives.
- A streak break shrinks the range 3 semitones per side (clamped — it never
  shrinks past the F3–F4 starting range, so it doesn't fully reset).

**Other.** Best streak is saved to `localStorage`. After 60 s of silence a
"Still there?" prompt pauses the session until you confirm (no penalty).

## Controls

- **Mic sensitivity** slider — set the amplitude threshold for your mic/room.
- **`d`** — toggle a live audio debug readout (rms, frequency, clarity, cents,
  target, range). Handy for calibrating sensitivity.

## Project layout

```
index.html         markup + start/inactivity overlays
styles.css         dark theme, tuning needle, lives, counters
src/
  music.js         note math, horn-in-F transposition, cents   (pure, tested)
  game.js          lives / streak / range state machine         (pure, tested)
  analyzer.js      per-attempt onset → keck → settle → verdict   (pure)
  pitch.js         microphone capture + pitchy wrapper           (browser)
  notation.js      VexFlow single-note rendering                 (browser)
  ui.js            all DOM updates                               (browser)
  main.js          wiring + game loop + inactivity               (browser)
scripts/serve.mjs  zero-dependency static server
test/              node:test suites for music.js and game.js
```

## Tuning the thresholds

Audio thresholds live in `DEFAULTS` in [`src/analyzer.js`](src/analyzer.js)
(onset/release amplitude, clarity floor, attack window, settle window/spread,
keck and correct-note cents tolerances). The defaults are reasonable starting
points; adjust to taste for your mic and room. The sensitivity slider overrides
the onset/release amplitude live.
