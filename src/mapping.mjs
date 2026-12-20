// Map white keys to degrees so a new tonic doesn't change the player's fingering.
export const names = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];
export const intervals = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};
export const shortcuts = [..."ASDFGHJK"];
export function scaleNote(key, degree, octave = 0) {
  const i = ((degree % 7) + 7) % 7;
  const note =
    60 +
    key.root +
    intervals[key.mode][i] +
    12 * (octave + Math.floor(degree / 7));
  return note >= 0 && note <= 127 ? note : null;
}
export function degreeFor(note) {
  const i = intervals.major.indexOf(note % 12);
  return i < 0 ? null : i + 7 * (Math.floor(note / 12) - 5);
}
export function camelot({ root, mode }) {
  return mode === "minor"
    ? [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10][root] + "A"
    : [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1][root] + "B";
}

// Remember the original route and pitch until release. Two hands, a pointer
// and a MIDI controller can all be holding the same output note.
export class Voices {
  #held = new Map();
  #sounding = new Map();
  start(id, route, note, velocity, on) {
    if (note === null || this.#held.has(id)) return;
    const target = route + "/" + note;
    const voice = this.#sounding.get(target) ?? {
      stop: on(note, velocity),
      refs: 0,
    };
    this.#sounding.set(target, voice);
    this.#held.set(id, target);
    voice.refs++;
  }
  end(id) {
    const target = this.#held.get(id);
    if (!target) return;
    this.#held.delete(id);
    const voice = this.#sounding.get(target);
    if (--voice.refs === 0) {
      this.#sounding.delete(target);
      voice.stop();
    }
  }
  silence() {
    for (const id of this.#held.keys()) this.end(id);
  }
}

// Spell each degree with its own letter, even in keys such as F♯ minor
// where using one fixed pitch-class table would display both A♭ and A.
export function scaleLabels(key) {
  const tonics =
    key.mode === "minor"
      ? ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"]
      : ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
  const letters = "CDEFGAB";
  const start = letters.indexOf(tonics[key.root][0]);
  return shortcuts.map((_, i) => {
    const letter = (start + i) % 7;
    const delta = (scaleNote(key, i) - intervals.major[letter] + 12) % 12;
    return letters[letter] + (delta === 1 ? "♯" : delta === 11 ? "♭" : "");
  });
}
