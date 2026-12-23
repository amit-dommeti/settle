// Compare three single-window policies on the exact same held-out profiles.
import { pathToFileURL } from "node:url";
import { classify, KeyGate } from "../src/analysis.mjs";
import { predictKey } from "../src/model.mjs";
import { profiles } from "./profiles.mjs";

export function evaluate() {
  const counts = {};
  const min = new KeyGate().minConfidence;
  for (const { x, label } of profiles("held-out")) {
    const dsp = classify(x);
    const ml = dsp?.model ?? predictKey(x);
    const strong = dsp && dsp.confidence >= min;
    for (const [name, guess, accepted] of [
      ["Template", dsp, strong],
      ["Model", ml, ml?.accepted],
      ["Agreement", dsp, strong && dsp.agrees],
    ]) {
      const row = (counts[name] ??= { correct: 0, wrong: 0, abstained: 0 });
      if (!accepted) row.abstained++;
      else if (guess.root + (guess.mode === "minor" ? 12 : 0) === label)
        row.correct++;
      else row.wrong++;
    }
  }
  return counts;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const results = evaluate();
  const percent = (x) => (100 * x).toFixed(1) + "%";
  for (const row of Object.values(results)) {
    const accepted = row.correct + row.wrong;
    row.coverage = percent(accepted / (accepted + row.abstained));
    row.accuracyOnAccepted = accepted ? percent(row.correct / accepted) : "—";
  }
  console.table(results);
}
