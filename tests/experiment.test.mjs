import test from "node:test";
import assert from "node:assert/strict";
import { createExperiment, keyName, rate } from "../src/experiment.mjs";
const mix = createExperiment();

test("both fader endpoints lock from the actual audible samples", () => {
  for (const [gain, key] of [[0, "F♯ minor"], [100, "D minor"]]) {
    const result = mix(gain);
    assert.equal(result.samples.length, rate * 9);
    assert.equal(keyName(result.locked), key);
    assert.ok(result.windows.every(w => w.matched));
  }
  for (const gain of [-1, 1.7, NaN, 102]) assert.throws(() => mix(gain), RangeError);
});

test("model uncertainty vetoes a strong musical template in the middle window", () => {
  const { windows, locked } = mix(23);
  assert.ok(windows.every(w => w.strong));
  assert.ok(windows.every(w => keyName(w.reading) === "F♯ minor"));
  assert.equal(windows[1].reading.model.accepted, false);
  assert.deepEqual(windows.map(w => w.matched), [true, false, true]);
  assert.equal(locked, null);
});

test("two detectors can both hear D major at equal gain, the conflicting third stops a switch", () => {
  const { windows, locked } = mix(50);
  const w = windows[1];
  assert.equal(keyName(w.reading), "D major");
  assert.equal(w.reading.agrees, true);
  assert.equal(w.strong, false);
  assert.equal(locked, null);
});
