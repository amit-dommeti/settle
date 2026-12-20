import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, KeyGate } from "../src/analysis.mjs";
import { loops, makeLoop } from "../src/fixtures.mjs";

function chord(notes, rate, gain = 0.8, detuneCents = 0) {
  const phases = notes.map(
    (n) =>
      (2 * Math.PI * 440 * 2 ** ((n + detuneCents / 100 - 69) / 12)) / rate,
  );
  return Float32Array.from(
    { length: 2 * rate },
    (_, i) =>
      (gain * phases.reduce((s, phase) => s + Math.sin(phase * i), 0)) /
      phases.length,
  );
}

function expectKey(result, root, mode) {
  assert.ok(result, "expected pitched evidence");
  assert.equal(result.root, root);
  assert.equal(result.mode, mode);
  assert.ok(result.confidence >= 0.55 && result.confidence <= 1);
  assert.equal(result.chroma.length, 12);
  assert.equal(Math.max(...result.chroma), 1);
  assert.ok(result.chroma.every((x) => x >= 0));
}

test("all 24 transposed triads work without relying on filenames or metadata", () => {
  for (let note = 48; note < 60; note++) {
    for (const third of [3, 4]) {
      const notes = [note, note + third, note + 7];
      expectKey(
        analyze(chord(notes, 22050), 22050),
        note % 12,
        third === 3 ? "minor" : "major",
      );
    }
  }
});

test("small tuning and level changes survive common sample rates", () => {
  for (const rate of [8000, 16000, 44100, 48000, 96000]) {
    expectKey(analyze(chord([55, 59, 62], rate, 0.03, 14), rate), 7, "major");
    expectKey(analyze(chord([60, 63, 67], rate, 0.6, -12), rate), 0, "minor");
  }
});

test("silence, a single note, a fifth and short clips provide insufficient evidence", () => {
  const rate = 16000;
  for (const pcm of [
    new Float32Array(rate),
    chord([69], rate),
    chord([60, 67], rate),
    chord([60, 64, 67], rate).subarray(0, 512),
  ]) {
    assert.equal(analyze(pcm, rate), null);
  }
  assert.throws(() => analyze([], 0), RangeError);
});

test("seeded noise and a pitch-swept kick with hats cannot arm the mapping", () => {
  const rate = 22050;
  let seed = 123;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  const white = Float32Array.from({ length: 3 * rate }, noise);
  const drums = white.map((sample, i) => {
    const t = (i / rate) % 0.5;
    const kick = Math.sin(
      2 * Math.PI * (49 * t + 2.2 * (1 - Math.exp(-50 * t))),
    );
    return (
      0.5 * kick * Math.exp(-16 * t) +
      0.15 * sample * Math.exp(-90 * (t % 0.25))
    );
  });
  const gate = new KeyGate({ required: 1 });
  for (const pcm of [white, drums])
    assert.equal(gate.push(analyze(pcm, rate)), null);
});

test("shared tones of C major and A minor produce a weak lead", () => {
  const result = analyze(chord([60, 64, 67, 69], 22050), 22050);
  assert.ok(result && result.confidence < 0.55);
});

test("both original loops lock separately and their equal-gain overlap holds the old key", () => {
  const rate = 22050;
  const a = makeLoop(0, rate);
  const b = makeLoop(1, rate);
  const overlap = a.map((v, i) => (v + b[i]) / 2);
  const gate = new KeyGate();
  function scan(samples, check) {
    for (let start = 0; start <= 7; start++) {
      const result = analyze(
        samples.subarray(start * rate, (start + 3) * rate),
        rate,
      );
      check(result, gate.push(result), start);
    }
  }
  for (const [index, pcm] of [a, b].entries()) {
    const { root, mode, bpm } = loops[index];
    assert.equal(pcm.length, Math.round(((16 * 60) / bpm) * rate));
    assert.ok(pcm.every((x) => Math.abs(x) < 1));
    expectKey(analyze(pcm, rate), root, mode);
    scan(pcm, (reading, published, start) => {
      expectKey(reading, root, mode);
      if (start >= 2) expectKey(published, root, mode);
      else
        assert.equal(published?.root, index === 0 ? undefined : loops[0].root);
    });
    if (index === 0) {
      scan(overlap, (reading, published) => {
        assert.ok(!reading || reading.confidence < gate.minConfidence);
        assert.equal(gate.state, "holding");
        expectKey(published, root, mode);
      });
    }
  }
});

test("a weak window breaks a pending streak without clearing a locked key", () => {
  const gate = new KeyGate();
  const a = { root: 6, mode: "minor", confidence: 0.8 };
  const b = { root: 6, mode: "major", confidence: 0.9 };
  assert.equal(gate.push(a), null);
  assert.equal(gate.state, "pending");
  assert.equal(gate.pending, a);
  assert.equal(gate.count, 1);
  gate.push(b);
  assert.equal(gate.count, 1);
  gate.push(null);
  assert.equal(gate.state, "listening");
  for (let i = 0; i < 3; i++) gate.push(a);
  assert.equal(gate.locked, a);
  assert.equal(gate.push(null), a);
  assert.equal(gate.state, "holding");
  gate.push(b);
  gate.push(b);
  gate.push({ ...b, confidence: 0.54 });
  assert.equal(gate.count, 0);
  assert.equal(gate.pending, null);
  assert.equal(gate.push(b), a);
  assert.equal(gate.push(b), a);
  assert.equal(gate.push(b), b);
  assert.equal(gate.state, "locked");
  assert.equal(gate.pending, null);
  assert.equal(gate.count, 0);
  gate.reset();
  assert.equal(gate.locked, null);
  assert.equal(gate.state, "listening");
});

test("invalid lock settings fail early", () => {
  assert.throws(() => new KeyGate({ required: 0 }), RangeError);
  assert.throws(() => new KeyGate({ minConfidence: NaN }), RangeError);
});
