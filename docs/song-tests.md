# Can I play before the phrase ends?

**44 of 72 excerpts unlocked the right scale during one four-bar pass.** The other 28 never unlocked. No excerpt unlocked the wrong scale. One entire synth-pop arrangement went by without a usable lock, so counting only correct guesses would hide a real limitation for a DJ.

## One pass from silence

The [test scores](../tests/music-cases.mjs) are three original arrangements rendered in every major and minor key. Each has its own drums, bass, keyboard voicings and melody. The key labels come from the score before rendering. The generator is separate from training and the two demo tracks. These 72 related synthetic clips only cover three musical ideas. They cannot establish accuracy on commercial recordings.

| Score | Sound | BPM | Sample rate | Clean lock | No lock | Wrong lock | First lock |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Side Street | Swung backbeat, electric piano, tonic pedal | 86 | 22,050 Hz | 24 | 0 | 0 | 5–9 s |
| After Hours | Offbeat house, short plucks, chord changes | 124 | 44,100 Hz | 20 | 4 | 0 | 5–7 s |
| Glass Arcade | Synth pop, sustained pads, moving bass | 110 | 16,000 Hz | 0 | 24 | 0 | — |
| **Total** | | | | **44** | **28** | **0** | |

The [runner](../tests/songs.test.mjs) feeds only waveform samples and sample rate to the [production analyzer and gate](../src/analysis.mjs). It starts a fresh gate for each clip, evaluates three-second windows at one-second intervals and checks the root and third on the pads. A **clean lock** requires at least one playable window and zero wrong locks. A single wrong key fails the test even if a later window corrects it. A **no lock** means the pads never became playable. All three percussion-only controls also stayed silent.

The four missed house keys were D major, A major, D minor and F♯ minor. In Glass Arcade the changing chords leave just six complete readings in 8.73 seconds. No transposition produced three qualifying readings of the same key in a row.

## A separate bug in file import

A B♭ major render of Side Street exposed a gap. On file open the original scanner sampled seconds 0, 3 and 6. The middle reading was too weak. Three valid windows in a row actually began at seconds 4, 5 and 6. The [revised file scanner](../src/file-scan.mjs) advances one second at a time over up to nine seconds, stopping at the first lock. A seek starts fresh. It never pads a short clip or joins a partial streak to replayed evidence.

The [import regression](../tests/file-scan.test.mjs) compares these opening scans on the same audio. Side Street improved from 8 to 24 clean locks across its 24 transpositions. After Hours and Glass Arcade both run under the former nine-second minimum. Lowering the minimum to five seconds allows three complete rolling windows. The two newly eligible scores yielded 20 and zero clean locks respectively. These are repeat checks on the same arrangements used to find the problem.

## What did the model change?

Running these same renders before and after the learned check produced the same lock counts. Across 480 windows, the classifier rejected two otherwise eligible readings on After Hours. Both had proposed the intended key. Neither rejection changed the final count of playable clips. This experiment shows the cost of an extra check and provides no evidence of an accuracy gain from the model.

## Would a longer listen help?

For a separate experiment, repeat each score from its first sample as needed to fill exactly 11 seconds. Compare three-second and nine-second windows on the same stream with the same one-second hop. Both gates still require three qualifying readings. The first possible lock moves from second 5 to second 11.

| Score | 3 s window, ever playable | 3 s window, playable at 11 s | 9 s window, first reading accepted | 9 s window, playable at 11 s |
| --- | ---: | ---: | ---: | ---: |
| Side Street | 24 | 10 | 24 | 16 |
| After Hours | 24 | 4 | 24 | 24 |
| Glass Arcade | 22 | 22 | 15 | 13 |
| **Total out of 72** | **70** | **36** | **63** | **53** |

The third column of results shows a diagnostic reading at second 9. It cannot unlock the live pads on its own. Neither gate produced a wrong lock here. A key can be playable earlier and then enter a hold, when new notes wait for stronger evidence. That explains why 70 short-window clips unlocked at some point but only 36 were playable at the endpoint.

Looping Glass Arcade brings its final tonic back into the opening chord. That extra context helped 22 transpositions unlock. It also means the 11-second experiment cannot stand in for first-pass performance. A longer analysis window helped house at this endpoint but delayed the first playable note for every style. The live app keeps the shorter window. For an arrangement that keeps the pads waiting, use the manual key hold.

## Reproduce

From the repository root, run the standard suite or include the optional timing experiment. Both commands use Node.js and synthesize all inputs locally.

```sh
node --test tests/songs.test.mjs
SETTLE_COMPARE=1 node --test tests/songs.test.mjs
```

Next, measure time spent playable and wrong remaps on separate rights-cleared mixes with human-marked transitions. A single timestamp cannot capture how long a player can perform uninterrupted.
