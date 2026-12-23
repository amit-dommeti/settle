// Generate chord, bass and melody energy in chroma space. No recordings,
// fixture names, template scores or expected detector outputs enter the set.
const scales = [
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
];

// Zero-based scale degrees. Reserve three-chord paths for evaluation.
const trainPaths = [[0], [0, 0], [0, 3], [0, 4], [0, 5], [0, 1], [0, 6]];
const heldOutPaths = [
  [0, 3, 4],
  [0, 5, 3],
  [0, 1, 4],
  [0, 6, 3],
];

export function profiles(split) {
  if (!["train", "held-out"].includes(split)) throw new Error("Unknown split");
  const training = split === "train";
  let seed = training ? 19401 : 71703;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pick = (a) => a[Math.floor(random() * a.length)];
  const range = (min, max) => min + random() * (max - min);

  const examples = [];
  for (let n = 0; n < 24 * (training ? 512 : 128); n++) {
    const label = n % 24; // 0..11 major, 12..23 minor
    const root = label % 12;
    const scale = scales[Math.floor(label / 12)].slice();
    // Borrowed sixths and sevenths are common. Keep the tonic quality.
    const variation = random();
    if (label < 12 && variation < 0.15) scale[6] = 10;
    if (label >= 12 && variation < 0.1) scale[5] = 9;
    if (label >= 12 && variation > 0.9) scale[6] = 11;
    const energy = new Float64Array(12);
    function play(interval, gain) {
      energy[(root + interval) % 12] += gain;
    }

    // Vary how strongly the tonic is voiced vs. the surrounding harmony.
    const path = pick(training ? trainPaths : heldOutPaths);
    const movement = range(0.1, 1.25);
    for (let j = 0; j < path.length; j++) {
      const weight = j === 0 ? 1 : movement / (path.length - 1);
      const degree = path[j];
      const chord = random() < 0.4 ? [0, 2, 4, 6] : [0, 2, 4];
      for (const i of chord) {
        const volume = i === 6 ? range(0.12, 0.7) : range(0.36, 1.1);
        play(scale[(degree + i) % 7], volume * weight);
      }
      const bass = random() < 0.8 ? degree : degree + pick([2, 4]);
      play(scale[bass % 7], range(0.1, 1.35) * weight);
    }
    const phrases = Math.floor(range(0, 8));
    for (let i = 0; i < phrases; i++) play(pick(scale), range(0.03, 0.43));
    if (random() < 0.25) play(Math.floor(12 * random()), range(0.1, 0.65));

    // Approximate diffuse noise, imperfect octave folding and detuning.
    const floor = range(0, 0.18);
    const partial = range(0, 0.11);
    const bleed = range(0, 0.05);
    const chroma = energy.map(
      (value, i) =>
        value +
        floor * random() +
        partial * energy[(i + 5) % 12] +
        bleed * (energy[(i + 1) % 12] + energy[(i + 11) % 12]),
    );
    const peak = Math.max(...chroma);
    examples.push({ label, x: chroma.map((value) => value / peak) });
  }
  return examples;
}
