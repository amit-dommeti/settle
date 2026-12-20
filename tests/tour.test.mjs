import test from "node:test";
import assert from "node:assert/strict";
import { guidedTour } from "../src/tour.mjs";
import { analyze, KeyGate } from "../src/analysis.mjs";
import { makeLoop } from "../src/fixtures.mjs";

// Virtual time lets tests stop in the middle of a ringing note or a fade.
function virtualClock() {
  const queue = new Map();
  let now = 0,
    next = 0;
  return {
    setTimeout(callback, delay) {
      queue.set(++next, { callback, at: now + delay });
      return next;
    },
    clearTimeout(id) {
      queue.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      while (queue.size) {
        const [id, event] = [...queue].sort((a, b) => a[1].at - b[1].at)[0];
        if (event.at > end) break;
        queue.delete(id);
        now = event.at;
        event.callback();
      }
      now = end;
    },
    get pending() {
      return queue.size;
    },
  };
}

function setup(overrides = {}) {
  const clock = virtualClock();
  const notes = [],
    releases = [],
    lights = [],
    cues = [],
    tracks = [],
    exits = [];
  const tour = guidedTour(
    {
      ready() {},
      play(index) {
        tracks.push(index);
      },
      key() {
        return { root: tracks.at(-1) ? 2 : 6, mode: "minor" };
      },
      synth(note, velocity, preset) {
        assert.equal(preset, 0);
        assert.ok(velocity > 0 && velocity <= 127);
        notes.push(note);
        return () => releases.push(note);
      },
      light(degree, label) {
        lights.push([degree, label]);
      },
      cue(stage, labels) {
        cues.push([stage, labels]);
      },
      finish(reason) {
        exits.push(reason);
      },
      ...overrides,
    },
    clock,
  );
  return { tour, clock, notes, releases, lights, cues, tracks, exits };
}

test("a gesture plays the same pads twice, reading real keys and holding K across the fade", async () => {
  const gate = new KeyGate();
  const rate = 22050;
  const { tour, clock, notes, releases, lights, cues, exits } = setup({
    play(index) {
      gate.reset();
      const samples = makeLoop(index);
      const scan = (start) =>
        gate.push(
          analyze(samples.subarray(start * rate, (start + 3) * rate), rate),
        );
      for (const i of [0, 1, 2]) {
        if (index === 0) scan(i * 3);
        else clock.setTimeout(() => scan(i * 3), 1500 + i * 700);
      }
    },
    key() {
      return gate.locked;
    },
  });
  assert.equal(tour.active, false);
  assert.equal(clock.pending, 0);
  await tour.start();
  clock.advance(3800);
  assert.deepEqual(notes, [66, 69, 73, 78]);
  assert.deepEqual(releases, [66, 69, 73]);
  assert.deepEqual(lights.at(-1), [7, "F♯"]);
  assert.equal(cues.at(-1)[0], "mix");
  assert.equal(gate.locked, null);
  clock.advance(2750);
  assert.equal(gate.count, 2);
  assert.deepEqual(notes, releases);
  assert.equal(notes.length, 4);
  clock.advance(5000);
  assert.deepEqual(notes, [66, 69, 73, 78, 62, 65, 69, 74]);
  assert.deepEqual(notes, releases);
  assert.deepEqual(
    lights.filter(([pad]) => pad !== null).map(([pad]) => pad),
    [0, 2, 4, 7, 0, 2, 4, 7],
  );
  assert.deepEqual(cues, [
    ["first", ["F♯", "A", "C♯", "F♯"]],
    ["mix", undefined],
    ["second", ["D", "F", "A", "D"]],
  ]);
  assert.equal(lights.at(-1)[0], null);
  assert.equal(tour.active, false);
  assert.deepEqual(exits, ["finished"]);
  assert.equal(clock.pending, 0);
});

test("stop is idempotent before a note, during a hold, in the gap and on the second loop", async () => {
  for (const ms of [0, 1300, 3850, 5300, 8000, 10500]) {
    const { tour, clock, notes, releases, lights, exits } = setup();
    await tour.start();
    clock.advance(ms);
    const count = notes.length;
    tour.stop();
    tour.stop();
    clock.advance(30000);
    assert.equal(clock.pending, 0);
    assert.equal(notes.length, count);
    assert.deepEqual(notes, releases);
    assert.equal(lights.at(-1)[0], null);
    assert.deepEqual(exits, ["stopped"]);
  }
});

test("stopping while audio unlocks cannot resurrect a stale tour", async () => {
  let unlock;
  const pending = new Promise((resolve) => {
    unlock = resolve;
  });
  let attempts = 0;
  const { tour, clock, tracks, exits } = setup({
    ready: () => (++attempts === 1 ? pending : undefined),
  });
  const delayed = tour.start();
  await tour.start();
  assert.equal(attempts, 1);
  tour.stop();
  await tour.start();
  unlock();
  await delayed;
  clock.advance(12000);
  assert.deepEqual(tracks, [0, 1]);
  assert.deepEqual(exits, ["stopped", "finished"]);
});

test("a missing second lock stops the example without inventing notes", async () => {
  let index;
  const { tour, clock, notes, releases, exits } = setup({
    play(i) {
      index = i;
    },
    key: () => (index ? null : { root: 0, mode: "major" }),
  });
  await tour.start();
  clock.advance(12000);
  assert.deepEqual(notes, [60, 64, 67, 72]);
  assert.deepEqual(notes, releases);
  assert.deepEqual(exits, ["unresolved"]);
  assert.equal(clock.pending, 0);
});

test("audio failures leave the controls available for a retry", async () => {
  function fail() {
    throw Error("Unavailable");
  }
  for (const method of ["ready", "play", "synth"]) {
    const { tour, clock, exits } = setup({ [method]: fail });
    await tour.start();
    clock.advance(12000);
    assert.deepEqual(exits, ["error"]);
    assert.equal(tour.active, false);
    assert.equal(clock.pending, 0);
  }
});
