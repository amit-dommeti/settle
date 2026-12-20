import test from "node:test";
import assert from "node:assert/strict";
import { scaleNote, scaleLabels, degreeFor, camelot, Voices } from "../src/mapping.mjs";
const fs = { root: 6, mode: "minor" };
test("white-key position survives transposition including negative octaves", () => {
  assert.deepEqual(
    [48, 59, 60, 62, 64, 65, 67, 69, 71, 72].map((n) =>
      scaleNote(fs, degreeFor(n)),
    ),
    [54, 64, 66, 68, 69, 71, 73, 74, 76, 78],
  );
  assert.equal(degreeFor(61), null);
  assert.equal(scaleNote(fs, 42), null);
  assert.equal(scaleNote(fs, -42), null);
});
test("each mode covers the Camelot wheel exactly once", () => {
  for (const mode of ["minor", "major"]) {
    assert.equal(
      new Set(Array.from({ length: 12 }, (_, root) => camelot({ root, mode })))
        .size,
      12,
    );
  }
  assert.equal(camelot(fs), "11A");
  assert.equal(camelot({ root: 0, mode: "major" }), "8B");
});
test("a second input cannot cut off an existing voice when released", () => {
  const ledger = new Voices(),
    events = [];
  const start = (n) => {
    events.push(n);
    return () => events.push(-n);
  };
  ledger.start("midi", "sub", 54, 100, start);
  ledger.start("pad", "sub", 54, 80, start);
  ledger.start("pad", "sub", 54, 80, start);
  ledger.end("midi");
  assert.deepEqual(events, [54]);
  ledger.start("keys", "ep", 54, 90, start);
  ledger.silence();
  ledger.silence();
  assert.deepEqual(events, [54, 54, -54, -54]);
});

test("each scale uses seven distinct note letters", () => {
  assert.deepEqual(scaleLabels(fs), [
    "F♯",
    "G♯",
    "A",
    "B",
    "C♯",
    "D",
    "E",
    "F♯",
  ]);
  assert.deepEqual(scaleLabels({ root: 2, mode: "minor" }), [
    "D",
    "E",
    "F",
    "G",
    "A",
    "B♭",
    "C",
    "D",
  ]);
  for (const mode of ["major", "minor"])
    for (let root = 0; root < 12; root++) {
      const labels = scaleLabels({ root, mode });
      assert.equal(new Set(labels.map((x) => x[0])).size, 7);
      assert.equal(labels[0], labels.at(-1));
    }
});
