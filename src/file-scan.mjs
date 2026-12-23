import { analyze } from "./analysis.mjs?v=2";

// Files can read ahead. Check the same 3 s windows at 1 s hops as live input,
// stopping at the first confirmed key within nine seconds of the playhead.
// On a late seek, use the final section without padding or wrapping.
export function scanFile(track, offset, gate) {
  gate.reset();
  const { data, rate } = track;
  if (data.length < 5 * rate) return null;
  const hops = Math.min(6, Math.floor(data.length / rate) - 3);
  const start = Math.max(0, Math.min(Math.floor(offset * rate), data.length - 9 * rate));
  let last;
  for (let hop = 0; hop <= hops; hop++) {
    const i = start + hop * rate;
    last = analyze(data.subarray(i, i + 3 * rate), rate);
    gate.push(last);
    if (gate.state === "locked") return last;
  }
  // A partial streak from the end of a lookahead cannot be completed by
  // replaying the same audio from its beginning.
  gate.reset();
  return last;
}
