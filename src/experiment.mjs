import { analyze, KeyGate } from "./analysis.mjs?v=2";
import { makeLoop } from "./fixtures.mjs";
import { scaleLabels } from "./mapping.mjs";

export const rate = 22050;
export const keyName = (key) => key ? scaleLabels(key)[0] + " " + key.mode : "—";

// The slider sets the linear gain of each track. The player and detector
// get the exact same mono mix, including the overlap, for all nine seconds.
export function createExperiment() {
  const a = makeLoop(0, rate), b = makeLoop(1, rate);
  return (percent) => {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100)
      throw RangeError("Use an integer between 0 and 100");
    const blend = percent / 100;
    const samples = a.slice(0, 9 * rate).map((v, i) => (1 - blend) * v + blend * b[i]);
    const gate = new KeyGate();
    const windows = [0, 3, 6].map((s) => {
      const reading = analyze(samples.subarray(s * rate, (s + 3) * rate), rate);
      gate.push(reading);
      return {
        reading,
        strong: !!reading && reading.confidence >= gate.minConfidence,
        matched: gate.state === "pending" || gate.state === "locked",
      };
    });
    return { samples, windows, locked: gate.locked };
  };
}
