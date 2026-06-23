import test from "node:test";
import assert from "node:assert/strict";
import {
  createState,
  applyCorrect,
  applyMistake,
  isFrozen,
  MAX_LIVES,
  START_LOW,
  START_HIGH,
} from "../src/game.js";

const correct = (s, n = 1) => {
  for (let i = 0; i < n; i++) applyCorrect(s);
  return s;
};

test("fresh state: full lives, zero streak, starting range", () => {
  const s = createState();
  assert.equal(s.lives, MAX_LIVES);
  assert.equal(s.streak, 0);
  assert.equal(s.best, 0);
  assert.equal(s.low, START_LOW);
  assert.equal(s.high, START_HIGH);
  assert.equal(isFrozen(s), false);
});

test("correct notes at full lives increment streak and best", () => {
  const s = createState();
  correct(s, 3);
  assert.equal(s.streak, 3);
  assert.equal(s.best, 3);
  assert.equal(s.lives, MAX_LIVES);
  assert.equal(s.lastEvent, "pass");
});

test("a mistake costs a life and freezes the range", () => {
  const s = createState();
  correct(s, 2);
  applyMistake(s, "keck");
  assert.equal(s.lives, 2);
  assert.equal(s.streak, 2); // unchanged
  assert.equal(isFrozen(s), true);
  assert.equal(s.lastEvent, "keck");
  assert.equal(s.low, START_LOW); // frozen, not expanded
});

test("a note that restores 2/3 -> 3/3 does NOT increment the streak", () => {
  const s = createState();
  correct(s, 4); // streak 4, full lives
  applyMistake(s); // 2 lives, streak 4
  applyCorrect(s); // restore to 3 lives — streak must stay 4
  assert.equal(s.lives, 3);
  assert.equal(s.streak, 4);
  assert.equal(s.lastEvent, "restore");
  applyCorrect(s); // now at full lives again — this one counts
  assert.equal(s.streak, 5);
});

test("lives cap at full and a restore never overflows", () => {
  const s = createState();
  applyCorrect(s); // already full -> streak, not a 4th life
  assert.equal(s.lives, MAX_LIVES);
});

test("three consecutive mistakes break the streak and refill lives", () => {
  const s = createState();
  correct(s, 7);
  applyMistake(s); // 2
  applyMistake(s); // 1
  applyMistake(s); // 0 -> break
  assert.equal(s.streak, 0);
  assert.equal(s.lives, MAX_LIVES);
  assert.equal(s.lastEvent, "break");
  assert.equal(s.best, 7); // best is preserved across a break
});

test("range expands 1 semitone per side every 5 streak increments", () => {
  const s = createState();
  correct(s, 5);
  assert.equal(s.low, START_LOW - 1);
  assert.equal(s.high, START_HIGH + 1);
  correct(s, 5); // streak 10
  assert.equal(s.low, START_LOW - 2);
  assert.equal(s.high, START_HIGH + 2);
});

test("a streak break shrinks the range by 3/side but not past start", () => {
  const s = createState();
  correct(s, 30); // 6 expansions -> [47, 71]
  assert.equal(s.low, START_LOW - 6);
  assert.equal(s.high, START_HIGH + 6);
  applyMistake(s);
  applyMistake(s);
  applyMistake(s); // break: +3 / -3 per side
  assert.equal(s.streak, 0);
  assert.equal(s.low, 50); // 47 + 3, still wider than start (does not reset)
  assert.equal(s.high, 68); // 71 - 3
});

test("a small expansion fully clamps back to the starting range on break", () => {
  const s = createState();
  correct(s, 5); // one expansion -> [52, 66]
  applyMistake(s);
  applyMistake(s);
  applyMistake(s); // break
  assert.equal(s.low, START_LOW); // 52 + 3 -> clamped to 53
  assert.equal(s.high, START_HIGH); // 66 - 3 -> clamped to 65
});
