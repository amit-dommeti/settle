import assert from "node:assert/strict";
import test from "node:test";
import { analyze, KeyGate } from "../src/analysis.mjs";
import { scanFile } from "../src/file-scan.mjs";
import { scores, renderScore } from "./music-cases.mjs";

test("file read-ahead checks all three four-bar scores without a wrong lock", t => {
  for (const score of scores) {
    const { rate } = score;

    let baseline = 0, now = 0;
    for (const mode of ["major", "minor"]) {
      for (let root = 0; root < 12; root++) {
        const data = renderScore(score, { root, mode });
        const gate = new KeyGate();
        if (data.length >= 9 * rate) {
          for (const i of [0, 3, 6])
            gate.push(analyze(data.subarray(i * rate, (i + 3) * rate), rate));
        }
        if (gate.state === "locked") baseline++;
        const last = scanFile({ data, rate }, 0, gate);
        if (!gate.locked) {
          assert.equal(gate.count, 0);
          continue;
        }
        assert.equal(gate.state, "locked");
        assert.equal(gate.locked, last);
        assert.equal(last.root, root);
        assert.equal(last.mode, mode);
        now++;
      }
    }
    assert.ok(now >= [24, 20, 0][scores.indexOf(score)]);
    const old = renderScore(score).length < 9 * rate ? "clip too short" : baseline;
    t.diagnostic(score.title + " · old scan " + old + " · rolling scan " + now);
  }
});

test("seeking forgets the previous passage, bounds the last window and discards partial evidence", () => {
  const rate = scores[0].rate;
  const data = new Float32Array(rate * 30);
  data.set(renderScore(scores[0], {root: 10, mode:"major"}));
  data.set(renderScore(scores[0], {root: 3, mode:"minor"}).subarray(0, 9 * rate), 21 * rate);
  const gate = new KeyGate();
  scanFile({ data, rate }, 0, gate);
  assert.equal(gate.locked.root, 10);
  scanFile({ data, rate }, 29.9, gate);
  assert.equal(gate.locked.root, 3);
  assert.equal(gate.locked.mode, "minor");
  scanFile({ data, rate }, 14, gate);
  assert.equal(gate.state, "listening");
  assert.equal(gate.count, 0);
  assert.equal(gate.locked, null);
});

test("the decoder accepts a five-second stereo phrase but never pads a shorter file", async () => {
  const rate = 22050;
  const samples = renderScore(scores[0], { root: 10, mode: "major" });
  // The five seconds starting at 4 s contain three matching windows.
  const left = samples.slice(4 * rate, 9 * rate);
  const right = left.map(v => v * 0.5);
  const { Engine } = await import("../src/audio.mjs");
  const engine = new Engine();
  let duration = 5;
  engine.ctx = { decodeAudioData: async () => ({
    duration, length: left.length, sampleRate: rate, numberOfChannels: 2,
    getChannelData: i => i ? right : left,
  }) };
  const file = { name: "mystery.wav", size: 100, arrayBuffer: async () => new ArrayBuffer(0) };
  const decoded = await engine.decode(file);
  assert.equal(decoded.data[100], Math.fround(left[100] * 0.75));
  const gate = new KeyGate();
  scanFile(decoded, 0, gate);
  assert.equal(gate.locked.root, 10);
  assert.equal(gate.locked.mode, "major");
  duration = 4.99;
  await assert.rejects(engine.decode(file), /5 seconds/);
});
