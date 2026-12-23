import { predictKey } from "./model.mjs";

// Pitch classes are numbered C=0 through B=11. Keep a fixed FFT size and
// decimate high-rate PCM so even the lower octaves have useful resolution.
const SIZE = 4096;
const TAU = 2 * Math.PI;
const hann = Float64Array.from(
  { length: SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos((TAU * i) / (SIZE - 1)),
);
const cosine = Float64Array.from({ length: SIZE / 2 }, (_, i) =>
  Math.cos((TAU * i) / SIZE),
);
const sine = Float64Array.from(
  { length: SIZE / 2 },
  (_, i) => -Math.sin((TAU * i) / SIZE),
);
const reverse = new Uint16Array(SIZE);
for (let i = 1; i < SIZE; i++)
  reverse[i] = (reverse[i >> 1] >> 1) | (((i & 1) * SIZE) / 2);

// Radix-2 FFT. The caller loads windowed real input in bit-reversed order.
function spectrum(real, imag, power) {
  imag.fill(0);
  for (let span = 2; span <= SIZE; span *= 2) {
    const half = span / 2;
    const stride = SIZE / span;
    for (let start = 0; start < SIZE; start += span) {
      for (let i = start, k = 0; i < start + half; i++, k += stride) {
        const j = i + half;
        const r = real[j] * cosine[k] - imag[j] * sine[k];
        const im = imag[j] * cosine[k] + real[j] * sine[k];
        real[j] = real[i] - r;
        imag[j] = imag[i] - im;
        real[i] += r;
        imag[i] += im;
      }
    }
  }
  for (let i = 0; i < power.length; i++) power[i] = real[i] ** 2 + imag[i] ** 2;
}

// A triangular low-pass kernel (two box filters) reduces treble folding
// into the pitch band. Only compute samples needed for the chosen window.
function loadFrame(pcm, offset, step, real) {
  let energy = 0;
  for (let i = 0; i < SIZE; i++) {
    const left = offset + i * step;
    let value = step * pcm[left + step - 1];
    for (let j = 1; j < step; j++) {
      value +=
        (step - j) * (pcm[left + step - 1 - j] + pcm[left + step - 1 + j]);
    }
    value /= step * step;
    energy += value * value;
    real[reverse[i]] = value * hann[i];
  }
  return energy > SIZE * 1e-8;
}

function pitches(power, binHz) {
  const start = Math.ceil(46 / binHz);
  const end = Math.floor(1530 / binHz);
  let maxPower = 0;
  let total = 0;
  let midPeak = 0;
  let mids = 0;
  for (let i = start; i <= end; i++) {
    maxPower = Math.max(maxPower, power[i]);
    total += power[i];
    if (i * binHz > 110) {
      midPeak = Math.max(midPeak, power[i]);
      mids += power[i];
    }
  }
  // Noise and most unpitched transients have diffuse spectra.
  // Requiring another peak above the sub-bass band helps reject pitched kicks.
  if (
    !total ||
    maxPower / total < 0.045 ||
    midPeak < Math.max(mids * 0.045, maxPower * 0.004)
  ) {
    return null;
  }
  const peaks = [];
  const chroma = new Float64Array(12);
  let sum = 0;
  for (let i = start; i <= end; i++) {
    const p = power[i];
    if (p < maxPower * 0.004 || p <= power[i - 1] || p <= power[i + 1])
      continue;
    // Parabolic interpolation on log power gives a sub-bin pitch estimate.
    const left = Math.log(power[i - 1] + 1e-30);
    const right = Math.log(power[i + 1] + 1e-30);
    const delta = (0.5 * (left - right)) / (left + right - 2 * Math.log(p));
    const hz = (i + delta) * binHz;
    const note = 69 + 12 * Math.log2(hz / 440);
    const nearest = Math.round(note);
    const detune = Math.abs(nearest - note);
    let weight = (p / maxPower) ** 0.36 * (1 - 3 * detune * detune);
    if (hz < 56) weight *= 0.38; // Leave less room for kick tails.
    for (const lower of peaks) {
      const ratio = hz / lower.hz;
      const partial = Math.round(ratio);
      if (partial > 6 || partial < 2 || lower.p < p * 0.4) continue;
      if (Math.abs(ratio / partial - 1) < 0.012) {
        weight *= [2, 4].includes(partial) ? 0.63 : 0.22;
        break;
      }
    }
    peaks.push({ hz, p });
    chroma[nearest % 12] += weight;
    sum += weight;
  }
  return sum > 0 ? chroma.map((x) => x / sum) : null;
}

// Heuristic tonic/third/fifth templates. Weaker scale degrees provide
// context, and an opposing third is evidence against the proposed mode.
const templates = {
  major: [
    1, -0.4, 0.17, -0.45, 0.64, 0.22, -0.32, 0.76, -0.32, 0.25, -0.18, 0.1,
  ],
  minor: [
    1, -0.4, 0.17, 0.64, -0.45, 0.22, -0.32, 0.76, 0.23, -0.32, 0.23, -0.1,
  ],
};

function standardize(vector) {
  const mean = vector.reduce((a, b) => a + b, 0) / 12;
  const norm = Math.hypot(...vector.map((x) => x - mean));
  return vector.map((x) => (x - mean) / (norm || 1));
}

const profiles = Object.entries(templates).map(([mode, template]) => [
  mode,
  standardize(template),
]);
const unit = (x) => Math.max(0, Math.min(1, x));

export function classify(chroma) {
  const peak = Math.max(...chroma);
  if (!peak) return null;
  const levels = Array.from(chroma, (x) => x / peak);
  if (levels.filter((x) => x > 0.16).length < 3) return null;
  const vector = standardize(levels);
  const candidates = [];
  for (const [mode, profile] of profiles) {
    for (let root = 0; root < 12; root++) {
      const score = profile.reduce(
        (s, x, i) => s + x * vector[(root + i) % 12],
        0,
      );
      candidates.push({ root, mode, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const [{ root, mode, score }, second] = candidates;
  const margin = score - second.score;
  // Two songs can combine into a convincing third key. Discount strong
  // conflicting thirds, even when a template beats its closest competitor.
  const opposite = levels[(root + (mode === "major" ? 3 : 4)) % 12];
  const modeSupport = 1 - unit((opposite - 0.24) / 0.5);
  const fit = unit((score - 0.3) / 0.52);
  const separation = 0.33 + 0.67 * unit(margin / 0.16);
  const confidence = fit * separation * modeSupport;
  // Keep the two scores separate. Neither is calibrated accuracy.
  const model = predictKey(levels);
  const agrees = !!model?.accepted && model.root === root && model.mode === mode;
  return { root, mode, confidence, chroma: levels, margin, score, model, agrees };
}

/**
 * Estimate the dominant major or minor key of mono float PCM. Returns null
 * when there is too little tonal evidence. Confidence ranks evidence, not odds.
 */
export function analyze(samples, sampleRate) {
  if (
    !Number.isFinite(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 192000
  ) {
    throw new RangeError("Expected sample rate from 8 to 192 kHz");
  }
  const step = Math.ceil(sampleRate / 8400);
  const extent = (SIZE + 1) * step - 1;
  if (samples.length < extent) return null;
  const remaining = samples.length - extent;
  const frames = Math.min(64, 1 + Math.ceil(remaining / (sampleRate * 0.17)));
  const chroma = new Float64Array(12);
  const real = new Float64Array(SIZE);
  const imag = new Float64Array(SIZE);
  const power = new Float64Array(SIZE / 2);
  let voiced = 0;
  for (let f = 0; f < frames; f++) {
    const offset =
      frames === 1 ? 0 : Math.round((f * remaining) / (frames - 1));
    if (!loadFrame(samples, offset, step, real)) continue;
    spectrum(real, imag, power);
    const evidence = pitches(power, sampleRate / (step * SIZE));
    if (!evidence) continue;
    for (let i = 0; i < 12; i++) chroma[i] += evidence[i];
    voiced++;
  }
  return voiced >= frames * 0.35 ? classify(chroma) : null;
}

/** Hold the old mapping until a replacement wins consecutive windows. */
export class KeyGate {
  constructor({ required = 3, minConfidence = 0.55 } = {}) {
    if (!Number.isInteger(required) || required < 1)
      throw new RangeError("Invalid window count");
    if (
      !Number.isFinite(minConfidence) ||
      minConfidence < 0 ||
      minConfidence > 1
    ) {
      throw new RangeError("Invalid confidence threshold");
    }
    this.required = required;
    this.minConfidence = minConfidence;
    this.reset();
  }

  reset() {
    this.locked = null;
    this.pending = null;
    this.count = 0;
    this.state = "listening";
  }

  push(result) {
    const same = (key) =>
      key && key.root === result.root && key.mode === result.mode;
    if (
      result &&
      result.agrees !== false &&
      Number.isFinite(result.confidence) &&
      result.confidence >= this.minConfidence
    ) {
      if (same(this.locked)) {
        this.locked = result;
      } else {
        this.count = same(this.pending) ? this.count + 1 : 1;
        this.pending = result;
        if (this.count < this.required) {
          this.state = this.locked ? "holding" : "pending";
          return this.locked;
        }
        this.locked = result;
      }
      this.state = "locked";
    } else {
      this.state = this.locked ? "holding" : "listening";
    }
    this.pending = null;
    this.count = 0;
    return this.locked;
  }
}
