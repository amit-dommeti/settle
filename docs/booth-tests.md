# What happens when the input drops out?

A DJ can lose audio from a bus without the browser ending the stream. In an earlier worklet, empty input blocks stopped the clock. The last key could stay playable indefinitely, and audio from before and after the gap could land in one window. The [worklet](../src/monitor.mjs) now inserts one silent sample per missing frame while the audio context keeps running. Three seconds of missing input replace the entire analysis window.

## Reproduce the test

```sh
node --test tests/booth.test.mjs
```

The [test host](../tests/booth.test.mjs) runs the production worklet in Node, supplying blocks of up to 128 frames and copying posted buffers like a message port. The production analyzer, local model and key gate process **100 rolling windows** across 44.1 and 48 kHz. Each window spans three seconds and shares two with its neighbor. The UI, physical audio interface and MIDI hardware are outside this simulation.

| Scenario at both rates | Expected behavior |
| --- | --- |
| 5 seconds of seeded hiss followed by 4 seconds of silence | Seven sample-exact windows, one per second after warmup. No lock. |
| Three noisy fade-ins | Each groove first locks at 5 seconds. Both detectors agree on every reading that counts toward a lock. |
| A minor → F minor with 6 seconds at equal gain | Keep A minor in memory, hold new notes during the ambiguous windows and lock F minor at 17 seconds, four seconds after the fade ends. |
| D major → 4 seconds without a channel → A minor | Enter holding by the third second of missing input. Lock A minor within 5 seconds of the signal returning. |

## Why this mix?

[Velvet Signal](../tests/booth-fixtures.mjs) plays A minor at 112 BPM. Wax plays F minor at 92 BPM. Together they contain F, A and C, enough to imply F major. A♭ in the second track conflicts with that reading. Publishing F major would change the pads to a key neither track uses. Fast Lane, a D major groove at 126 BPM, checks recovery from a different starting mode.

All three grooves are original synthesized arrangements with a strong tonic. These checks protect specific transitions. They cannot establish accuracy on an unfamiliar record or predict the timing of a real controller disconnect.
