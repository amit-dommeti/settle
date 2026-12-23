import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { analyze, KeyGate } from "../src/analysis.mjs";
import { scores, render, hiss } from "./booth-fixtures.mjs";

const source = readFileSync(
  new URL("../src/monitor.mjs", import.meta.url),
  "utf8",
);
const key = (k) => k && k.root + " " + k.mode;

// Execute the production worklet in a minimal Web Audio host. Copy posted
// buffers as MessagePort does, before the worklet advances the rolling window.
function monitor(rate, receive) {
  let Reader;
  let delivered = 0;
  let next = 3 * rate;
  runInNewContext(source, {
    sampleRate: rate,
    Float32Array,
    AudioWorkletProcessor: class {
      port = {
        postMessage(pcm) {
          assert.equal(pcm.length, rate * 3);
          assert.ok(delivered >= next && delivered - next < 128);
          receive(pcm.slice(), next / rate);
          next += rate;
        },
      };
    },
    registerProcessor(name, processor) {
      assert.equal(name, "window-reader");
      Reader = processor;
    },
  });
  const reader = new Reader();
  return function feed(samples, length = samples.length) {
    const out = new Float32Array(128);
    for (let i = 0; i < length; i += 128) {
      const n = Math.min(128, length - i);
      const input = samples ? [samples.subarray(i, i + n)] : [];
      delivered += n;
      assert.equal(reader.process([input], [[out.subarray(0, n)]]), true);
    }
    assert.ok(next > delivered, "missed a window");
    assert.ok(
      out.every((s) => s === 0),
      "the monitor should be silent",
    );
  };
}

function booth(rate) {
  const gate = new KeyGate();
  const history = new Map();
  const feed = monitor(rate, (pcm, second) => {
    const result = analyze(pcm, rate);
    const published = gate.push(result);
    if (gate.state === "locked" || gate.count > 0) {
      assert.equal(result.model.accepted, true);
      assert.equal(key(result.model), key(result));
    }
    history.set(second, {
      key: key(published),
      state: gate.state,
      pending: key(gate.pending),
      count: gate.count,
    });
  });
  return { feed, at: (second) => history.get(second) };
}

for (const rate of [44100, 48000]) {
  // Reuse each unmodified performance across the scenarios at this rate.
  const clips = [];
  const clip = (i) => (clips[i] ??= render(scores[i], rate, i === 2 ? 7 : 18));

  test(rate + " Hz · exact rolling windows, hiss and silence", () => {
    const pcm = hiss(9 * rate);
    pcm.fill(0, 5 * rate);
    const gate = new KeyGate();
    const feed = monitor(rate, (window, end) => {
      assert.deepEqual(window, pcm.subarray((end - 3) * rate, end * rate));
      assert.equal(gate.push(analyze(window, rate)), null);
      assert.equal(gate.state, "listening");
    });
    feed(pcm);
  });

  test(rate + " Hz · three noisy fade-ins lock on the third reading", () => {
    const noise = hiss(7 * rate);
    for (const [i, score] of scores.entries()) {
      const { feed, at } = booth(rate);
      const mix = clip(i)
        .subarray(0, noise.length)
        .map((sample, frame) => {
          const gain = 0.04 + 0.6 * Math.min(1, frame / (3 * rate));
          return sample * gain + 0.027 * noise[frame];
        });
      feed(mix);
      for (const t of [3, 4]) {
        assert.equal(at(t).key, null, score.title);
        assert.equal(at(t).pending, score.key, score.title);
        assert.equal(at(t).count, t - 2, score.title);
      }
      for (const t of [5, 6, 7]) {
        assert.equal(at(t).state, "locked", score.title);
        assert.equal(at(t).key, score.key, score.title);
      }
    }
  });

  test(
    rate + " Hz · an extended equal mix holds A minor before F minor",
    () => {
      const { feed, at } = booth(rate);
      const incoming = clip(1);
      const ramp = (t) => Math.min(1, Math.max(0, t));
      // Fade to equal levels over 5–6 s, stay there for 6 s, finish by 13 s.
      const mix = clip(0).map((sample, i) => {
        const t = i / rate;
        const weight = (ramp(t - 5) + ramp(t - 12)) / 2;
        return sample * (1 - weight) + incoming[i] * weight;
      });
      feed(mix);
      for (let t = 5; t <= 16; t++) {
        assert.equal(at(t).key, scores[0].key);
        if (t >= 9) assert.equal(at(t).state, "holding");
      }
      for (const t of [15, 16]) {
        assert.equal(at(t).pending, scores[1].key);
        assert.equal(at(t).count, t - 14);
      }
      for (const t of [17, 18]) {
        assert.equal(at(t).state, "locked");
        assert.equal(at(t).key, scores[1].key);
      }
    },
  );

  test(
    rate + " Hz · channel loss advances time and a new song recovers",
    () => {
      const { feed, at } = booth(rate);
      feed(clip(2).subarray(0, rate * 5));
      assert.equal(at(5).state, "locked");
      feed(null, rate * 4);
      for (const t of [8, 9]) {
        assert.equal(at(t).key, scores[2].key);
        assert.equal(at(t).state, "holding");
        assert.equal(at(t).count, 0);
      }
      feed(clip(0).subarray(0, rate * 5));
      assert.equal(at(11).key, scores[2].key);
      assert.equal(at(14).key, scores[0].key);
      assert.equal(at(14).state, "locked");
    },
  );
}
