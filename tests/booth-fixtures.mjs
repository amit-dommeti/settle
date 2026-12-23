// Three original, tonic-centered grooves for exercising a live input bus.
// Each score lists actual MIDI notes, independent of the detector's labels.
export const scores = [
  {
    title: "Velvet Signal",
    bpm: 112,
    key: "9 minor",
    chord: [57, 60, 64],
    bass: [45, 45, 52, 45],
    lead: [76, 79, 81, 72, 74, 72, 76, 69],
    kicks: [0, 1.5, 2.75, 3.5],
  },
  {
    title: "Wax",
    bpm: 92,
    key: "5 minor",
    chord: [53, 56, 60],
    bass: [41, 48, 41, 41],
    lead: [68, 72, 75, 72, 67, 68, 65, 72],
    kicks: [0, 1.75, 2.5],
  },
  {
    title: "Fast Lane",
    bpm: 126,
    key: "2 major",
    chord: [50, 54, 57],
    bass: [38, 38, 38, 45],
    lead: [74, 78, 81, 78, 76, 74, 69, 73],
    kicks: [0, 1, 2, 3],
  },
];

const tau = 2 * Math.PI;
const freq = (midi) => tau * 440 * 2 ** ((midi - 69) / 12);

export function hiss(frames, seed = 4083) {
  let x = seed;
  const signal = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    signal[i] = x / 2147483648;
  }
  return signal;
}

export function render(score, rate, seconds) {
  const beat = 60 / score.bpm;
  const signal = new Float32Array(rate * seconds);
  const noise = hiss(signal.length, 8191 + score.bpm);
  function add(at, beats, sample) {
    const start = Math.round(at * beat * rate);
    const duration = Math.min(
      signal.length - start,
      Math.floor(beats * beat * rate),
    );
    for (let i = 0; i < duration; i++)
      signal[start + i] += sample(i / rate, noise[start + i]);
  }
  function note(at, length, midi, gain, decay) {
    const speed = freq(midi);
    add(at, length, (t) => {
      const attack = Math.min(1, t * 180);
      const release = Math.min(1, (length * beat - t) * 28);
      const envelope = gain * attack * release * Math.exp(-t * decay);
      return envelope * (Math.sin(t * speed) + 0.17 * Math.sin(3 * t * speed));
    });
  }
  for (let bar = 0; bar * beat < seconds; bar += 4) {
    for (const offset of score.kicks)
      add(
        bar + offset,
        0.6,
        (t) =>
          0.28 *
          Math.sin(tau * (47 * t - 1.6 * Math.exp(-95 * t))) *
          Math.exp(-18 * t),
      );
    for (const offset of [0, 1.5, 3])
      for (const pitch of score.chord)
        note(bar + offset, 1.03, pitch, 0.115, 2.4);
    for (let i = 0; i < 4; i++) {
      note(bar + i, 0.87, score.bass[i], 0.18, 1.4);
      note(bar + i + 0.25, 0.63, score.lead[(bar + i) % 8], 0.105, 6.5);
      add(bar + i + 0.5, 0.3, (t, n) => 0.053 * n * Math.exp(-67 * t));
      if (i % 2) add(bar + i, 0.5, (t, n) => 0.19 * n * Math.exp(-34 * t));
    }
  }
  return signal;
}
