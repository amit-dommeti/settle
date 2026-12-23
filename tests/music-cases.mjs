// Three independent four-bar scores. Degrees are zero-based within the
// declared scale. These fixtures never import Settle's generator or model.
const scales = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

export const scores = [
  {
    title: "Side Street",
    style: "swung backbeat",
    bpm: 86,
    rate: 22050,
    chords: [[0, 0]], // [beat, scale degree] over a tonic pedal
    keys: [[0, 1.3], [1.6, 0.8], [2.6, 1.25]], // [beat in bar, length]
    bass: [[0, 0.95], [1.6, 0.62], [2.6, 1.2]],
    melody: [[0, 4], [0.6, 5], [1, 4], [2.6, 2], [3.6, 1],
      [4, 0], [5.6, 2], [6, 4], [7.6, 7]],
    kicks: [0, 1.6, 2.6],
    swing: 0.6,
    voice: "tines",
  },
  {
    title: "After Hours",
    style: "offbeat house",
    bpm: 124,
    rate: 44100,
    chords: [[0, 0], [4, 3], [6, 0], [12, 4], [14, 0]],
    keys: [[0.5, 0.42], [1.5, 0.42], [2.5, 0.42], [3.5, 0.42]],
    bass: [[0.25, 0.65], [1.25, 0.65], [2.25, 0.65], [3.25, 0.65]],
    melody: [[0.5, 7], [1, 4], [1.75, 2], [2.5, 4], [3.5, 7], [6.5, 4], [7.25, 2]],
    kicks: [0, 1, 2, 3],
    swing: 0.5,
    voice: "pluck",
  },
  {
    title: "Glass Arcade",
    style: "synth pop",
    bpm: 110,
    rate: 16000,
    chords: [[0, 0], [4, 5], [8, 3], [12, 4], [14, 0]],
    keys: [[0, 1.95], [2, 1.95]],
    bass: [[0, 1.4], [1.5, 0.4], [2, 1.4], [3.5, 0.4]],
    melody: [[0, 2], [0.5, 1], [1, 0], [2.5, 4], [3.5, 7],
      [4.5, 5], [5, 4], [6, 2], [7.5, 0]],
    kicks: [0, 2, 3.5],
    swing: 0.5,
    voice: "pad",
  },
];

const tau = 2 * Math.PI;
const timbres = {
  bass: [1, 0.27, 0.08],
  tines: [1, 0.25, 0.04, 0.16],
  pluck: [1, 0.45, 0.25, 0.16, 0.08],
  pad: [1, 0, 0.15, 0, 0.05],
  lead: [1, 0.12, 0.4, 0, 0.1],
};
const tables = Object.fromEntries(Object.entries(timbres).map(([name, partials]) =>
  [name, Float32Array.from({ length: 4096 }, (_, i) =>
    partials.reduce((v, a, n) => v + a * Math.sin(tau * i * (n + 1) / 4096), 0))],
));

export function renderScore(score, key = null) {
  const { rate, bpm } = score;
  const samplesPerBeat = rate * 60 / bpm;
  const pcm = new Float32Array(Math.round(16 * samplesPerBeat));
  let seed = 20 + bpm;
  function noise() {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return seed / 2147483648;
  }

  function hit(beat, seconds, sound) {
    const start = Math.round(beat * samplesPerBeat);
    const end = Math.min(pcm.length, start + Math.round(seconds * rate));
    for (let i = start; i < end; i++) pcm[i] += sound((i - start) / rate);
  }
  for (let bar = 0; bar < 16; bar += 4) {
    for (const kick of score.kicks)
      hit(bar + kick, 0.31, (t) =>
        0.28 * Math.sin(tau * (48 * t + 3 * (1 - Math.exp(-42 * t)))) * Math.exp(-17 * t));
    for (const snare of [1, 3])
      hit(bar + snare, 0.18, (t) => 0.17 * noise() * Math.exp(-27 * t));
    for (let beat = 0; beat < 4; beat++) {
      for (const offset of [0, score.swing])
        hit(bar + beat + offset, 0.07, (t) => 0.08 * noise() * Math.exp(-78 * t));
    }
  }
  if (!key) return pcm;

  function note(voice, beat, length, degree, base, gain) {
    const midi = base + key.root + scales[key.mode][degree % 7] + 12 * Math.floor(degree / 7);
    const step = 4096 * 440 * 2 ** ((midi - 69) / 12) / rate;
    const table = tables[voice];
    const attack = voice === "pad" ? 0.07 : 0.005;
    const decay = { bass: 0.8, tines: 2.8, pluck: 6, pad: 0.22, lead: 2 }[voice];
    const seconds = length * 60 / bpm;
    let phase = 0;
    hit(beat, seconds, (t) => {
      const env = Math.min(1, t / attack, (seconds - t) / 0.025);
      phase += step;
      return gain * table[Math.floor(phase) & 4095] * env * Math.exp(-decay * t);
    });
  }
  const harmony = (at) => score.chords.findLast(([beat]) => beat <= at)[1];
  for (let bar = 0; bar < 16; bar += 4) {
    for (const [beat, length] of score.keys) {
      const first = harmony(bar + beat);
      for (const degree of [first, first + 2, first + 4]) {
        const base = degree >= 7 ? 36 : 48; // invert into a compact register
        note(score.voice, bar + beat, length, degree, base, 0.09);
      }
    }
    for (const [beat, length] of score.bass) {
      const degree = harmony(bar + beat);
      note("bass", bar + beat, length, degree, 36, 0.15);
    }
  }
  for (const block of [0, 8]) {
    for (const [beat, degree] of score.melody)
      note("lead", block + beat, 0.41, degree, 60, 0.065);
  }
  return pcm;
}
