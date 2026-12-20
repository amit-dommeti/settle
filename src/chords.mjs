import { scaleLabels, scaleNote } from "./mapping.mjs";

const wrap = (i) => ((i % 7) + 7) % 7;

// Take alternate notes of the current scale. Let the third and fifth
// cross an octave boundary so high pads still sound in root position.
export function triad(key, degree, octave = 0) {
  const steps = [degree, degree + 2, degree + 4];
  const notes = steps.map((i) => scaleNote(key, i, octave));
  if (notes.includes(null)) return null;
  const labels = scaleLabels(key);
  const tones = steps.map((i) => labels[wrap(i)]);
  const [root, third, fifth] = notes;
  const [quality, suffix] =
    fifth - root === 6
      ? ["diminished", "°"]
      : third - root === 3
        ? ["minor", "m"]
        : ["major", ""];
  return {
    notes,
    tones,
    name: tones[0] + " " + quality,
    symbol: tones[0] + suffix,
  };
}

// Hold an entire press as a unit. Each tone still uses the shared voice
// ledger, so releasing one chord won't silence notes another hand needs.
export function soundNotes(voices, notes, channel, velocity, start) {
  const tokens = notes.map(() => Symbol());
  const release = () => tokens.forEach((token) => voices.end(token));
  try {
    notes.forEach((note, i) =>
      voices.start(tokens[i], channel, note, velocity, start),
    );
  } catch (error) {
    release();
    throw error;
  }
  return release;
}
