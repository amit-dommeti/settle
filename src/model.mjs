import { weights } from "./weights.mjs";

// Each candidate uses the same mode-specific weights relative to its root.
// Return an abstention flag as well as the top guess so the UI can distinguish
// indecision from insufficient input. A softmax score is not calibrated odds.
export function predictKey(chroma) {
  if (chroma?.length !== 12 || typeof chroma[Symbol.iterator] !== "function")
    return null;
  for (const level of chroma)
    if (!Number.isFinite(level) || level < 0) return null;
  const peak = Math.max(...chroma);
  if (peak === 0) return null;
  const x = Array.from(chroma, (value) => value / peak);
  const logits = [];
  for (const row of weights) {
    for (let root = 0; root < 12; root++) {
      let value = row[12];
      for (let d = 0; d < 12; d++) value += row[d] * x[(root + d) % 12];
      logits.push(value);
    }
  }
  const best = Math.max(...logits);
  const winner = logits.indexOf(best);
  const mass = logits.map((v) => Math.exp(v - best));
  const score = 1 / mass.reduce((a, b) => a + b, 0);
  mass[winner] = 0;
  const margin = score * (1 - Math.max(...mass));
  const supported = x.filter((v) => v > 0.16).length >= 3;
  return {
    root: winner % 12,
    mode: winner < 12 ? "major" : "minor",
    score,
    margin,
    accepted: supported && score >= 0.5 && margin >= 0.2,
  };
}
