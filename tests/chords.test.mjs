import assert from "node:assert/strict";
import test from "node:test";
import { soundNotes, triad } from "../src/chords.mjs";
import { intervals, Voices } from "../src/mapping.mjs";
import { performanceControls } from "../src/performance.mjs";

const night = { root: 6, mode: "minor" };
const moon = { root: 2, mode: "minor" };
const cMajor = { root: 0, mode: "major" };

test("the same A H F G progression follows both demo keys", () => {
  const progression = (key) =>
    [0, 5, 3, 4].map((degree) => triad(key, degree).symbol);
  assert.deepEqual(progression(night), ["F♯m", "D", "Bm", "C♯m"]);
  assert.deepEqual(progression(moon), ["Dm", "B♭", "Gm", "Am"]);
  assert.deepEqual(triad(night, 0).tones, ["F♯", "A", "C♯"]);
  assert.deepEqual(triad(moon, 5).tones, ["B♭", "D", "F"]);
});

test("all 24 keys stack thirds in the correct order, including diminished chords", () => {
  const qualities = {
    major: ["major", "minor", "minor", "major", "major", "minor", "diminished"],
    minor: ["minor", "diminished", "major", "minor", "minor", "major", "major"],
  };
  for (const mode of Object.keys(qualities)) {
    for (let root = 0; root < 12; root++) {
      for (let i = 0; i < 8; i++) {
        const chord = triad({ root, mode }, i);
        const quality = qualities[mode][i % 7];
        assert.ok(chord.name.endsWith(" " + quality));
        const [a, b, c] = chord.notes;
        assert.equal(b - a, quality === "major" ? 4 : 3);
        assert.equal(c - a, quality === "diminished" ? 6 : 7);
        for (const note of chord.notes)
          assert.ok(intervals[mode].includes((note - root) % 12));
      }
    }
  }
});

test("octaves, low controller notes and MIDI boundaries keep chords intact", () => {
  assert.deepEqual(triad(cMajor, -1).notes, [59, 62, 65]);
  assert.deepEqual(triad(night, 0, -2).notes, [42, 45, 49]);
  assert.deepEqual(triad(night, 7).notes, [78, 81, 85]);
  assert.deepEqual(triad(cMajor, 35).notes, [120, 124, 127]);
  assert.equal(triad(cMajor, 36), null);
  assert.equal(triad(cMajor, -36), null);
});

test("overlapping chords share two tones until the last hand releases them", () => {
  const voices = new Voices();
  const events = [];
  const play = (n) => {
    events.push(n);
    return () => events.push(-n);
  };
  const first = soundNotes(voices, triad(night, 0).notes, 0, 98, play);
  const second = soundNotes(voices, triad(night, 2).notes, 0, 98, play);
  assert.deepEqual(events, [66, 69, 73, 76]);
  first();
  assert.deepEqual(events, [66, 69, 73, 76, -66]);
  second();
  voices.silence();
  first();
  assert.deepEqual(events, [66, 69, 73, 76, -66, -69, -73, -76]);
});

test("a failed third tone releases the others without cutting a shared note", () => {
  const voices = new Voices();
  const stops = [];
  const play = (n) => {
    if (n === 73) throw Error("Output unavailable");
    return () => stops.push(n);
  };
  const held = soundNotes(voices, [69], 0, 100, play);
  assert.throws(() => soundNotes(voices, [66, 69, 73], 0, 100, play));
  assert.deepEqual(stops, [66]);
  held();
  assert.deepEqual(stops, [66, 69]);
});

// Drive the real performance controls with just the UI surface they need.
test("a held chord survives a mix and mode change, and the tour stays monophonic", async (t) => {
  const handlers = {};
  const control = (id) => ({
    id,
    children: [],
    style: {},
    classList: { toggle() {} },
    append(node) { this.children.push(node); },
    querySelector() { return this; },
    setPointerCapture() {},
    setAttribute(name, value) { this[name] = value; },
  });
  const ids = ["pads", "tip", "route", "oct", "up", "down", "voices",
    "harmony", "chords", "single", "connect", "volume", "keyboard-shortcuts"];
  const ui = Object.fromEntries(ids.map((id) => [id, control(id)]));
  const toggle = ui["keyboard-shortcuts"];
  toggle.checked = true;
  ui.harmony.children = [ui.single, ui.chords];
  globalThis.document = {
    getElementById: (id) => ui[id],
    createElement: control,
    querySelector: () => null,
  };
  globalThis.window = {
    addEventListener: (event, fn) => { handlers[event] = fn; },
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  const sounds = [];
  const engine = {
    async unlock() {},
    voice(note) {
      sounds.push(note);
      return () => sounds.push(-note);
    },
  };
  let key = night;
  const player = performanceControls(engine, () => key, assert.fail);
  const press = (key) => handlers.keydown({ key, code: "Key" + key });
  const release = (key) => handlers.keyup({ code: "Key" + key });
  const first = ui.pads.children[0];
  press("A");
  release("A");
  assert.deepEqual(sounds, [66, -66]);
  ui.chords.onclick();
  assert.equal(first.textContent, "F♯m");
  press("A");
  assert.match(ui.tip.textContent, /F♯ \+ A \+ C♯/);
  key = null;
  player.draw();
  press("S");
  assert.deepEqual(sounds.slice(2), [66, 69, 73]);
  key = moon;
  ui.single.onclick();
  assert.equal(first.textContent, "F♯m");
  release("A");
  assert.deepEqual(sounds.slice(-3), [-66, -69, -73]);
  assert.equal(first.textContent, "D");
  ui.chords.onclick();
  player.guide(true);
  assert.equal(first.textContent, "D");
  press("A");
  assert.equal(sounds.length, 8);
  player.guide(false);
  assert.equal(first.textContent, "Dm");
  press("A");
  handlers.blur();
  assert.deepEqual(sounds.slice(-6), [62, 65, 69, -62, -65, -69]);

  await t.test("disabling letter shortcuts releases only computer-key notes", () => {
    ui.single.onclick();
    sounds.length = 0;
    press("A");
    ui.pads.children[1].onpointerdown({ button: 0, pointerId: 4 });
    toggle.checked = false;
    toggle.onchange();
    release("A");
    press("D");
    assert.deepEqual(sounds, [62, 64, -62]);
    assert.equal(first["aria-label"], "Play D");
    assert.match(ui.tip.textContent, /Enter or Space/);
    ui.pads.children[1].onlostpointercapture({ pointerId: 4 });
    assert.equal(sounds.at(-1), -64);
    toggle.checked = true;
    toggle.onchange();
    press("A");
    release("A");
    assert.deepEqual(sounds.slice(-2), [62, -62]);
  });
});
