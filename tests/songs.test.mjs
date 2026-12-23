import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, KeyGate } from "../src/analysis.mjs";
import { names, scaleNote } from "../src/mapping.mjs";
import { scores, renderScore } from "./music-cases.mjs";

const keys = ["major", "minor"].flatMap((mode) =>
  names.map((_, root) => ({ root, mode })),
);
const label = (k) => names[k.root] + " " + k.mode;

// Reproduce the live input cadence in src/monitor.mjs. Only PCM and its
// rate cross into the detector. Each excerpt starts with a fresh gate.
function listen(pcm, rate, seconds = 3) {
  const gate = new KeyGate();
  const locks = [];
  let windows = 0,
    vetoes = 0;
  let first;
  for (let end = seconds; end * rate <= pcm.length; end++) {
    const audio = pcm.subarray((end - seconds) * rate, end * rate);
    const result = analyze(audio, rate);
    windows++;
    if (result?.confidence >= gate.minConfidence && result.agrees === false)
      vetoes++;
    if (end === seconds) first = result;
    const active = gate.push(result);
    if (gate.state !== "locked") continue;
    assert.ok(end >= seconds + 2, "a live lock needs three separate readings");
    assert.equal(result.agrees, true);
    locks.push({ root: active.root, mode: active.mode, second: end });
    assert.equal(scaleNote(active, 0) % 12, active.root);
    assert.equal(
      scaleNote(active, 2) % 12,
      (active.root + (active.mode === "major" ? 4 : 3)) % 12,
    );
  }
  return { locks, windows, vetoes, first };
}

for (const score of scores) {
  test(`${score.title} • ${score.style} • ${score.bpm} BPM`, (t) => {
    const clean = [],
      abstained = [],
      wrong = [];
    let windows = 0,
      vetoes = 0;
    for (const key of keys) {
      const pcm = renderScore(score, key);
      assert.ok(
        pcm.every((x) => Math.abs(x) <= 1),
        "unexpected clipping",
      );
      const report = listen(pcm, score.rate);
      windows += report.windows;
      vetoes += report.vetoes;
      const mistake = report.locks.find((x) => label(x) !== label(key));
      if (mistake)
        wrong.push(`${label(key)} → ${label(mistake)} at ${mistake.second}s`);
      else if (report.locks.length) clean.push(report.locks[0].second);
      else abstained.push(label(key));
    }
    t.diagnostic(
      `${clean.length} clean, ${abstained.length} abstained, ${wrong.length} wrong`,
    );
    t.diagnostic(
      `${vetoes} model vetoes above the DSP threshold across ${windows} windows`,
    );
    if (clean.length)
      t.diagnostic(
        `First clean locks at ${Math.min(...clean)}–${Math.max(...clean)} s`,
      );
    if (abstained.length) t.diagnostic(`No lock: ${abstained.join(", ")}`);

    // Any wrong lock fails, even after a later recovery. Protect the observed
    // coverage floors on the two scores playable within a single phrase.
    assert.deepEqual(wrong, []);
    if (score.style === "swung backbeat") assert.equal(clean.length, 24);
    if (score.style === "offbeat house") assert.ok(clean.length >= 20);
  });
}

test("the three isolated drum tracks never unlock the pads", () => {
  for (const score of scores)
    assert.deepEqual(
      listen(renderScore(score), score.rate).locks,
      [],
      score.title,
    );
});

// Optional experiment. Same 11 seconds, same hop, different window lengths.
// A single 9-second reading is a diagnostic only. It cannot change the pads.
if (process.env.SETTLE_COMPARE === "1") {
  for (const score of scores) {
    test(`${score.title} • matched 11-second listen`, (t) => {
      let shortEver = 0,
        shortFinal = 0,
        longFinal = 0,
        single = 0;
      for (const key of keys) {
        const pcm = renderScore(score, key);
        const stream = Float32Array.from(
          { length: score.rate * 11 },
          (_, i) => pcm[i % pcm.length],
        );
        const short = listen(stream, score.rate, 3);
        const long = listen(stream, score.rate, 9);
        for (const lock of [...short.locks, ...long.locks])
          assert.equal(
            label(lock),
            label(key),
            `wrong lock at ${lock.second}s`,
          );
        if (short.locks.length) shortEver++;
        if (short.locks.at(-1)?.second === 11) shortFinal++;
        if (long.locks.at(-1)?.second === 11) longFinal++;
        const read = new KeyGate({ required: 1 }).push(long.first);
        if (read) {
          assert.equal(label(read), label(key));
          single++;
        }
      }
      t.diagnostic(
        `3s window: ${shortEver} ever locked, ${shortFinal} active at 11s`,
      );
      t.diagnostic(
        `9s window: ${single} passed first read, ${longFinal} active at 11s`,
      );
    });
  }
}
