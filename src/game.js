// game.js — pure game-state machine: lives, streak, and note range.
// No DOM, no audio. All the spec's tricky progression rules live here so
// they can be unit-tested in isolation.

export const MAX_LIVES = 3;
export const START_LOW = 53; // written F3
export const START_HIGH = 65; // written F4
export const EXPAND_EVERY = 5; // streak increments per range expansion
export const EXPAND_SEMITONES = 1; // per side, per expansion
export const SHRINK_SEMITONES = 3; // per side, on a streak break

export function createState() {
  return {
    lives: MAX_LIVES,
    streak: 0,
    best: 0,
    low: START_LOW,
    high: START_HIGH,
    // 'pass' | 'restore' | 'keck' | 'wrong' | 'break' | null
    lastEvent: null,
  };
}

// True while lives are below full: the range is frozen and the streak
// cannot increment until the player is restored to full lives.
export function isFrozen(state) {
  return state.lives < MAX_LIVES;
}

// A correct, in-tune note.
//  - At full lives: increments the streak (and may expand the range).
//  - Below full lives: restores one life but does NOT increment the streak
//    (the spec: a note that takes you 2/3 -> 3/3 doesn't itself count).
export function applyCorrect(state) {
  if (state.lives >= MAX_LIVES) {
    state.streak += 1;
    state.lastEvent = "pass";
    // Range only ever expands while at full lives, so the "freeze below
    // full lives" rule is satisfied implicitly — but gate it anyway.
    if (state.streak % EXPAND_EVERY === 0 && !isFrozen(state)) {
      state.low -= EXPAND_SEMITONES;
      state.high += EXPAND_SEMITONES;
    }
    if (state.streak > state.best) state.best = state.streak;
  } else {
    state.lives += 1;
    state.lastEvent = "restore";
  }
  return state;
}

// A mistake — either a keck or a flat-out wrong note. Both cost one life.
// Losing the third life breaks the streak: streak -> 0, lives refill to
// full, and the range shrinks by 3 semitones per side (clamped so it never
// shrinks past the starting range — it does NOT fully reset).
export function applyMistake(state, reason = "wrong") {
  state.lives -= 1;
  state.lastEvent = reason; // 'keck' | 'wrong'
  if (state.lives <= 0) {
    state.streak = 0;
    state.lives = MAX_LIVES;
    state.low = Math.min(START_LOW, state.low + SHRINK_SEMITONES);
    state.high = Math.max(START_HIGH, state.high - SHRINK_SEMITONES);
    state.lastEvent = "break";
  }
  return state;
}
