# When should the pads change key?

A DJ can play over an incoming track a few seconds late. A mid-phrase remap can put the next note in a different scale. Settle therefore makes two separate decisions. The template and a trained classifier both propose a key. A small state machine decides when to publish it.

## A failure that changed the design

Mix the two built-in loops at equal gain. At three seconds into that overlap, a three-second window of **F♯ minor** and **D minor** scored roughly **0.77 for D major** on an early version of the estimator. D, F♯ and A were all present. A convincing major chord emerged even though neither loop was in D major.

The new scoring rule also looks for the *opposite* third. A strong F natural alongside the F♯ weakens the case for D major. In that window the strength falls to roughly **0.36**, below the default 0.55 threshold. The [overlap regression](../tests/analysis.test.mjs) checks all eight one-second offsets that fit in the shorter loop. The previous mapping survives the overlap and changes after three agreeing windows of the next loop.

The tradeoff matters for blues, samples with bent notes and songs that borrow chords. The same rule can delay a legitimate change. The two loops are development fixtures. They cannot establish performance on other music.

## From audio to evidence

[The estimator](../src/analysis.mjs) takes a mono floating-point sample buffer and its sample rate in Hz. It never reads the track name, BPM or expected key.

1. **Measure a bounded set of frames.** A triangular low-pass filter and integer decimation bring the sample rate to at most 8.4 kHz. Each frame uses a 4,096-point Hann window and a radix-2 FFT. Up to 64 frames span the buffer. A long clip yields a global estimate and can hide key changes.
2. **Look for sustained pitch.** Frames with little energy or diffuse spectra are skipped. A peak above 110 Hz helps distinguish tonal material from the tail of a kick. The estimator needs usable evidence in at least 35% of frames.
3. **Fold octaves together.** Interpolate spectral peaks from 46 to 1,530 Hz, reduce the influence of upper harmonics, and group notes into twelve pitch classes from C to B. Each usable frame has equal weight. The returned chroma levels are scaled to a maximum of one.
4. **Compare plausible keys.** Score 12 rotations each of major and minor templates using centered correlation. The strength combines the best fit, its lead over the runner-up and a penalty for conflicting thirds. The resulting number is a heuristic from zero to one. It has no calibrated probability interpretation.

There is no estimate when fewer than three pitch classes stand out. A C and a G alone leave both C major and C minor plausible.

## Publishing rules

Every production reading includes a [model check](model.md). The template needs strength ≥ 0.55. The classifier must agree on the root and mode, score ≥ 0.50 and lead the runner-up by ≥ 0.20. A disagreement breaks the streak. In the 50/50 example both scorers actually propose D major in the middle window. The conflicting thirds are what stop that reading. In the [77/23 blend](https://amit-dommeti.github.io/settle/film.html#lab), choose **AI veto** to see the reverse. The template clears the threshold but the classifier’s weak middle score breaks the run.

Each call to `gate.push(result)` represents a fresh window. Reusing a buffer simply counts the same evidence twice.

| State | What happened | What the gate returns |
| --- | --- | --- |
| Listening | No qualifying evidence yet | null |
| Pending | One or two agreeing readings, no prior lock | null |
| Locked | Third agreeing reading or continued agreement with the active key | Active key |
| Holding | Weak, missing or contrary evidence after a lock | Last locked key |

Weak or missing evidence clears the pending streak. A different candidate starts its own streak at one. A call to `reset()` clears both the lock and any pending change. With three-second windows and one-second hops, a fresh stream can first lock at about five seconds. Overlapping windows share samples and count as correlated evidence.

## Reproduce the checks

Run from the repository root with Node.js.

```sh
node --test tests/analysis.test.mjs
```

[The demo generator](../src/fixtures.mjs) synthesizes all drums, keys, bass and lead parts locally. The tests also construct isolated major and minor triads in every transposition, vary gain and tuning, and exercise percussive input, silence, competing keys and interrupted streaks.

For a field evaluation, record a separate set of rights-cleared mixes with hand-marked transitions. Track **wrong remaps per transition**, **time to a correct lock** and **fraction of playable sections left unresolved** together. A system that never changes key would look excellent on the first measure alone.
