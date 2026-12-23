import assert from "node:assert/strict";
import test from "node:test";
import { analyze, classify, KeyGate } from "../src/analysis.mjs";
import { loops, makeLoop } from "../src/fixtures.mjs";
import { predictKey } from "../src/model.mjs";
import { evaluate } from "../training/evaluate.mjs";

function tones(...notes) {
  return Array.from({ length: 12 }, (_, n) => Number(notes.includes(n)));
}

test("the learned model declines missing, sparse, flat and ambiguous input", () => {
  for (const value of [
    null,
    [],
    { length: 12 },
    tones(),
    tones().fill(-1),
    tones().fill(NaN),
    tones().fill(Infinity),
  ]) {
    assert.equal(predictKey(value), null);
  }
  for (const x of [tones(0), tones(0, 7), tones().fill(1), tones(0, 3, 4, 7)]) {
    assert.equal(predictKey(x).accepted, false);
  }
});

test("key estimates transpose across all roots and ignore overall gain", () => {
  for (const [third, mode] of [
    [3, "minor"],
    [4, "major"],
  ]) {
    const x = tones(0, third, 7);
    x[2] = 0.18;
    x[7] = 0.62;
    const reference = predictKey(x);
    for (let root = 0; root < 12; root++) {
      const levels = Float64Array.from(
        x,
        (_, i) => x[(i + 12 - root) % 12] * (root + 1),
      );
      const result = predictKey(levels);
      assert.equal(result.root, root);
      assert.equal(result.mode, mode);
      assert.equal(result.accepted, true);
      assert.ok(Math.abs(result.score - reference.score) < 1e-12);
      assert.ok(Math.abs(result.margin - reference.margin) < 1e-12);
    }
  }
});

test("both original arrangements earn independent model support in all 16 solo windows", () => {
  const rate = 22050;
  for (const [index, loop] of loops.entries()) {
    const audio = makeLoop(index, rate);
    for (let s = 0; s <= 7; s++) {
      const result = analyze(audio.subarray(s * rate, (s + 3) * rate), rate);
      assert.equal(result.agrees, true);
      assert.equal(result.model.root, loop.root);
      assert.equal(result.model.mode, loop.mode);
    }
  }
});

test("a real model veto interrupts a pending streak and keeps the old mapping in memory", () => {
  const gate = new KeyGate();
  const original = classify(tones(0, 4, 7));
  const incoming = classify(tones(2, 5, 9));
  // A run of E, F, F♯ and G above C splits the two classifiers.
  const veto = classify(tones(0, 4, 5, 6, 7));
  assert.equal(veto.model.accepted, true);
  assert.notEqual(veto.model.root, veto.root);
  assert.ok(veto.confidence >= gate.minConfidence);
  assert.equal(veto.agrees, false);
  for (let i = 0; i < 3; i++) gate.push(original);
  gate.push(incoming);
  gate.push(incoming);
  assert.equal(gate.count, 2);
  assert.equal(gate.push(veto), original);
  assert.equal(gate.state, "holding");
  assert.equal(gate.count, 0);
  assert.equal(gate.push(incoming), original);
  assert.equal(gate.count, 1);
});

test("the documented profile experiment is reproducible, including abstentions", () => {
  assert.deepEqual(evaluate(), {
    Template: { correct: 2436, wrong: 174, abstained: 462 },
    Model: { correct: 2597, wrong: 191, abstained: 284 },
    Agreement: { correct: 2382, wrong: 119, abstained: 571 },
  });
});
