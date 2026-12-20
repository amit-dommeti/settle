import { loops } from "./fixtures.mjs";
import { scaleLabels, scaleNote } from "./mapping.mjs";

// Same four positions on both tracks. The detector supplies every pitch.
// Keeping the synth separate from the player's MIDI router makes the tour
// safe to audition even with an external instrument selected.
export const phrase = [0, 2, 4, 7];

export function guidedTour(
  { ready, play, key, synth, light, cue, finish },
  clock = globalThis,
) {
  const timers = new Set();
  let run = null;
  let release;

  function endNote() {
    release?.();
    release = null;
    light(null);
  }

  function stop(reason = "stopped") {
    if (!run) return;
    run = null;
    for (const id of timers) clock.clearTimeout(id);
    timers.clear();
    endNote();
    finish(reason);
  }

  function after(ms, action) {
    const token = run;
    const id = clock.setTimeout(() => {
      timers.delete(id);
      if (run !== token) return;
      try {
        action();
      } catch {
        stop("error");
      }
    }, ms);
    timers.add(id);
  }

  function section(index) {
    play(index);
    const beat = 60000 / loops[index].bpm;
    // The first loop is already analyzed. Leave six beats on the second
    // for the crossfade and three real readings of the incoming music.
    const lead = index === 0 ? 2 : 6;
    const onBeat = (offset, action) => after(beat * (lead + offset), action);
    const explain = () => {
      const k = key();
      if (!k) return stop("unresolved");
      const labels = scaleLabels(k);
      cue(
        index === 0 ? "first" : "second",
        phrase.map((i) => labels[i]),
      );
    };
    if (index === 0) explain();
    else {
      cue("mix");
      onBeat(-1, explain);
    }
    if (!run) return;
    phrase.forEach((degree, i) => {
      onBeat(i, () => {
        const k = key();
        if (!k) return stop("unresolved");
        release = synth(scaleNote(k, degree), 116, 0);
        light(degree, scaleLabels(k)[degree]);
      });
      // Let K ring across the start of the fade, retaining its old pitch.
      const sustain = i === phrase.length - 1 ? 1.65 : 0.74;
      onBeat(i + sustain, endNote);
    });
    if (index === 0) onBeat(4, () => section(1));
    else onBeat(5, () => stop("finished"));
  }

  async function start() {
    if (run) return;
    const token = (run = {});
    try {
      await ready();
      if (run === token) section(0);
    } catch {
      if (run === token) stop("error");
    }
  }

  return {
    start,
    stop,
    get active() {
      return !!run;
    },
  };
}
