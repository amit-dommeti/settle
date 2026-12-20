// Original four-bar phrases. The estimator receives only PCM, never these labels.
export const loops = [
  { name: "Night Shift", bpm: 96, root: 6, mode: "minor" },
  { name: "Paper Moon", bpm: 90, root: 2, mode: "minor" },
];

const tau = Math.PI * 2;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

// Notes and lengths are in beats. Both phrases use a pedal bass, leaving space
// above the chords for a player to improvise.
const scores = [
  {
    keys: [
      [0, 3, 7, 14],
      [0, 3, 7, 10],
      [0, 3, 7, 8],
      [0, 3, 7, 14],
    ],
    bass: [
      [0, 0, 1.4],
      [1.75, 0, 0.52],
      [2.75, 7, 0.7],
      [3.5, 10, 0.4],
    ],
    top: [
      [0.75, 19],
      [1.5, 22],
      [1.78, 19],
      [2.5, 15],
      [3.75, 14],
      [4, 12],
      [5.5, 7],
      [6.25, 10],
      [6.75, 12],
      [8.78, 19],
      [9.5, 22],
      [9.78, 19],
      [10.5, 15],
      [11.5, 19],
      [12, 14],
      [13.75, 15],
      [14.5, 14],
      [14.78, 12],
    ],
    kicks: [
      0, 1.75, 2.75, 4, 5.5, 6.75, 7.5, 8, 9.75, 10.75, 12, 13.75, 14.5, 15.75,
    ],
    swing: 0.044,
  },
  {
    keys: [
      [0, 7, 10, 15],
      [0, 7, 14, 15],
      [0, 7, 8, 15],
      [0, 7, 10, 15],
    ],
    bass: [
      [0, 0, 0.87],
      [1.5, 7, 0.37],
      [2, 0, 1.15],
      [3.25, 3, 0.55],
    ],
    top: [
      [0, 12],
      [0.5, 15],
      [1.25, 19],
      [2.5, 17],
      [2.75, 15],
      [4.5, 10],
      [5.25, 12],
      [6, 15],
      [7.25, 19],
      [7.75, 22],
      [8, 24],
      [8.5, 22],
      [9.25, 19],
      [10.5, 17],
      [10.75, 15],
      [12.5, 14],
      [13.25, 15],
      [14, 12],
    ],
    kicks: [
      0, 1.5, 2, 3.75, 4.5, 5.5, 6, 6.75, 8, 9.5, 10, 11.75, 12, 13.5, 14,
      15.25,
    ],
    swing: 0.025,
  },
];

export function makeLoop(index, sampleRate = 22050) {
  if (!Number.isInteger(index) || !scores[index])
    throw new RangeError("Unknown loop");
  if (
    !Number.isFinite(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 192000
  ) {
    throw new RangeError("Unsupported sample rate");
  }
  const score = scores[index];
  const beat = 60 / loops[index].bpm;
  const tonic = 48 + loops[index].root;
  const mix = new Float32Array(Math.round(sampleRate * 16 * beat));
  let seed = 1783 + index;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };

  // Wrap effect tails to the beginning so a repeat sounds continuous.
  function voice(start, seconds, render) {
    const at = Math.round(start * beat * sampleRate);
    const length = Math.ceil(seconds * sampleRate);
    for (let i = 0; i < length; i++) {
      mix[(at + i) % mix.length] += render(i / sampleRate);
    }
  }

  function keys(at, note, level, span) {
    const rate = tau * hz(note);
    voice(at, span + 1.3, (t) => {
      const phase = rate * t;
      const attack = 1 - Math.exp(-160 * t);
      const env = attack * Math.exp(-1.15 * t - 7 * Math.max(0, t - span));
      const tine = Math.exp(-6 * t) * Math.sin(phase * 2);
      return (
        level *
        env *
        (Math.sin(phase + 0.7 * tine) + 0.45 * Math.sin(phase * 1.003))
      );
    });
  }

  for (let bar = 0; bar < 4; bar++) {
    const start = 4 * bar;
    const chord = score.keys[bar];
    chord.forEach((interval, i) => {
      keys(start + 0.018 * i, tonic + interval, 0.092, 1.6 * beat);
      keys(start + 2.5 + 0.012 * i, tonic + interval, 0.07, 0.69 * beat);
    });
    for (const [pos, interval, beats] of score.bass) {
      const rate = tau * hz(tonic - 12 + interval);
      voice(start + pos, beats * beat + 0.2, (t) => {
        const env =
          (1 - Math.exp(-90 * t)) *
          Math.exp(-1.25 * t - 40 * Math.max(0, t - beats * beat));
        return (
          env * (0.31 * Math.sin(rate * t) + 0.075 * Math.sin(rate * t * 2))
        );
      });
    }
  }

  // A short pluck with two dotted-eighth echoes.
  for (const [position, interval] of score.top) {
    const rate = tau * hz(tonic + interval);
    for (let echo = 0; echo < 3; echo++) {
      const level = 0.105 * 0.29 ** echo;
      voice(position + echo * 0.75, 0.92, (t) => {
        const phase = rate * t;
        const env = (1 - Math.exp(-330 * t)) * Math.exp(-8 * t);
        const overtone = index ? 3.01 : 2;
        return (
          level * env * (Math.sin(phase) + 0.35 * Math.sin(phase * overtone))
        );
      });
    }
  }

  for (const pos of score.kicks) {
    voice(pos, 0.45, (t) => {
      const phase = tau * (49 * t + 2.3 * (1 - Math.exp(-70 * t)));
      return (
        0.65 * Math.exp(-14 * t) * Math.sin(phase) +
        0.09 * noise() * Math.exp(-450 * t)
      );
    });
  }

  for (let beatNo = 1; beatNo < 16; beatNo += 2) {
    voice(beatNo + 0.014, 0.34, (t) => {
      const clap =
        Math.exp(-23 * t) +
        (t >= 0.012 ? 0.6 * Math.exp(-75 * (t - 0.012)) : 0);
      return (
        0.21 * clap * noise() +
        0.16 * Math.exp(-35 * t) * Math.sin(180 * tau * t)
      );
    });
  }

  for (let step = 0; step < 64; step++) {
    if (step % 2 && ![7, 11, 13, 15].includes(step % 16)) continue;
    const level = step % 2 ? 0.026 : step % 4 ? 0.065 : 0.048;
    const decay = step % 32 === 30 ? 28 : 112;
    let previous = 0;
    voice(step / 4 + (step % 2) * score.swing, 0.29, (t) => {
      const white = noise();
      const hat = white - previous;
      previous = white;
      return level * Math.exp(-decay * t) * hat;
    });
  }

  for (let i = 0; i < mix.length; i++) mix[i] = 0.91 * Math.tanh(1.35 * mix[i]);
  return mix;
}
