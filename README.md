# Settle · Same hands. New key.

I DJ in Rekordbox and wanted to play synth lines in Ableton Live. When I finish a transition, my hands leave the decks and land on a keyboard. I built Settle so the same four fingers can play a phrase in the incoming track’s key.

**[Watch the 40-second film](https://amit-dommeti.github.io/settle/film.html)** · **[Hear the switch in 11 seconds](https://amit-dommeti.github.io/settle/?tour=1)** · [Mix the tracks yourself](https://amit-dommeti.github.io/settle/film.html#lab) · [Download the film](https://amit-dommeti.github.io/settle/assets/Settle.mp4)

[![Play Settle, a 40-second film with two original tracks, on-device key detection and a four-pad performance](assets/film.jpg)](https://amit-dommeti.github.io/settle/film.html)

[How the AI works](docs/model.md) · [Song tests](docs/song-tests.md) · [Architecture](docs/architecture.md) · [Controller and Ableton setup](docs/setup.md) · [Feature history](CHANGELOG.md)

## The decision behind the instrument

**What should happen when I press the next pad?** A wrong guess can change eight notes at once. I’d rather miss the first beat of a phrase than have the scale shift under my hand. Settle lets two detectors check each other and keeps a held note sounding at its original pitch.

| Increment | What changed | How to hear or inspect it |
| --- | --- | --- |
| 1 · One fingering | Map white keys and touch pads to eight scale degrees. | Play A D G K on the first track. |
| 2 · Protect the transition | Wait for three matching readings and preserve each held note until release. | Hold a note and mix to the second track. |
| 3 · Make it audible | Add a synth-only guided phrase and one-finger chords. | Follow the lights, then select **Chords**. |
| 4 · Give the model a veto | Train a local classifier to check the musical rules. | Open **Why this key?** or choose **AI veto** in the lab. |
| 5 · Test failure and recovery | Run unfamiliar arrangements through the player and advance the analysis clock through missing audio. | Inspect [song coverage](docs/song-tests.md) and [dropout recovery](docs/booth-tests.md). |
| 6 · Open shorter loops | Catch a run of three readings between the original scan points. Five seconds of audio now suffice for a file to qualify. | [Reproduce the B♭ major import](docs/song-tests.md#a-separate-bug-in-file-import). |

## How the AI works

1. **Listen.** A three-second audio window becomes twelve pitch levels. C notes in different octaves count toward the same pitch. The detector receives samples and a sample rate. It has no access to track titles or expected keys.
2. **Predict.** A small classifier trained on 12,288 synthetic pitch patterns ranks 24 major and minor keys. A separate set of musical rules scores how well each scale fits and penalizes conflicting notes. Both run locally in the browser.
3. **Decide.** Either detector can block a change. Three strong matches in a row unlock a new scale. The note mapper handles the next press. A manual hold lets the player take over by ear.

[Training code](training/train.mjs) · [26 learned coefficients](src/weights.mjs) · [Prediction code](src/model.mjs) · [Decision thresholds](docs/analysis.md)

### Try to fool it

[Open the mix lab](https://amit-dommeti.github.io/settle/film.html#lab), choose **AI veto**, then **Play mix**. At 77% Night Shift and 23% Paper Moon, the musical rules accept F♯ minor three times. The middle reading is too weak for the model. At **50 / 50** both briefly suggest D major, even though both tracks are minor. Conflicting notes lower the rule score, so the pads still wait.

[![Settle mixing 77 percent Night Shift and 23 percent Paper Moon. The second model reading breaks the three-window streak.](docs/images/mix-lab.jpg)](https://amit-dommeti.github.io/settle/film.html#lab)

### Did the extra check help?

| Test | Result | What it tells me |
| --- | --- | --- |
| [3,072 held-out synthetic pitch patterns](docs/model.md) | Wrong calls fell from 174 to 119. The extra check also withheld 54 correct calls. | The model made individual decisions more selective. These patterns skip audio extraction. |
| [72 four-bar audio excerpts](docs/song-tests.md) | 44 clean locks, 28 without a lock and zero wrong locks. The model left these totals unchanged. | Three original arrangements in all 24 keys exposed a weakness on fast chord changes. |
| [100 rolling audio windows](docs/booth-tests.md) | Three new grooves tested at 44.1 and 48 kHz with hiss, overlap and channel loss. | A dropped input can no longer freeze an old playable key while the audio clock runs. |

These are synthetic tests. The next field test is a set of real, annotated transitions with a DJ marking the first beat they would play. I’d track wrong changes, wait time and how often the pads remain silent together.

## Hear the switch

[Open the guided demo](https://amit-dommeti.github.io/settle/?tour=1) and tap **Hear the switch**. Follow the lit pads. The first note on **A** moves from F♯ to D while your hand stays in the same place.

| Night Shift | Overlap | Paper Moon |
| --- | --- | --- |
| A · D · G · K play F♯ · A · C♯ · F♯ | The last note rings out. The pads wait for the incoming key. | A · D · G · K play D · F · A · D |

The guided phrase uses the browser synth and the detected key. It never sends demo notes to a connected MIDI instrument. Stop it at any time with **Stop demo** or **Esc**. The player restores your sound, octave, manual key and MIDI routing.

[![Night Shift locked in F-sharp minor with eight playable pads](docs/images/night-shift.jpg)](https://amit-dommeti.github.io/settle/?tour=1)

## Play it yourself

Choose **Demo** to start over on *Night Shift*.

1. Press **Play** on *Night Shift*. Tap **A**, **D**, **G**, **K** or use the matching pads. You just played F♯, A, C♯ and the next F♯.
2. Hold **A** and choose **Mix to Paper Moon**. Listen for the sustained note. New notes pause during the overlap.
3. Release **A**. Once the display says **D minor**, select **Pluck** and repeat the phrase. The same keys now play D, F, A and D.

Turn off **Letter shortcuts** below the pads if you use those keys to navigate. You can still tap a pad, focus it and press **Enter** or **Space**, or play it from a MIDI controller.

| During the mix | After three matching readings |
| --- | --- |
| [![Pads wait while both loops play](docs/images/transition.jpg)](docs/images/transition.jpg) | [![Paper Moon locked in D minor with a new set of pads](docs/images/paper-moon.jpg)](docs/images/paper-moon.jpg) |

The two loops are [original synthesized recordings](src/fixtures.mjs) generated in the browser. The demo can read ahead in each loop. Live audio arrives in real time and takes about five seconds to earn an initial lock.

## Play chords with one finger

In [the player](https://amit-dommeti.github.io/settle/), select **Chords** and tap **A H F G** in sequence. Each pad plays three notes. Hold one to see the notes and mix to the next loop to hear the same pattern in a new key.

- *Night Shift* plays F♯m, D, Bm and C♯m.
- *Paper Moon* plays Dm, B♭, Gm and Am.

A held chord keeps its pitches until release. Select **Notes** to go back to single notes. [View the chord layout](docs/images/settle-chords.jpg). For MIDI output, choose an instrument that can play three notes at once.

## What works today

- **No gear required.** Play built-in sounds from a keyboard, touch screen or mouse. Open a local recording or select a live input. Audio stays in the browser.
- **Optional hardware.** Route a controller through Web MIDI to a virtual MIDI bus. Keys, Bass and Pluck use separate channels for instruments you choose in Live.
- **A deliberate boundary.** Settle estimates musical key from audio. It cannot identify song titles, read a Rekordbox library, control a deck or configure Ableton instruments automatically.

The film uses the two original loops and pitches calculated by Settle. It combines the actual player screen with enlarged, beat-synced views of the notes and readings. Physical MIDI hardware, host routing and commercial recordings still need field testing.

## Run locally

No bundler or npm dependencies. From the clone, start a static server with Python 3. The tests use Node.js 22 or newer.

```sh
python3 -m http.server 8030 --bind 127.0.0.1
```

Open [the local player](http://127.0.0.1:8030/). In a second terminal run `npm test`. To reproduce the longer listening comparison, run `SETTLE_COMPARE=1 npm test`. To retrain and verify the model, run `node training/train.mjs` and `node training/evaluate.mjs`.

| Code | Responsibility |
| --- | --- |
| [model.mjs](src/model.mjs) · [training](training/) | Learn and score 24 possible keys locally. |
| [experiment.mjs](src/experiment.mjs) · [lab tests](tests/experiment.test.mjs) | Compare the detectors on the exact blend the visitor hears. |
| [analysis.mjs](src/analysis.mjs) · [monitor.mjs](src/monitor.mjs) | Turn audio into pitch evidence and decide when a key is stable. |
| [mapping.mjs](src/mapping.mjs) · [performance.mjs](src/performance.mjs) | Route keyboard, pointer and MIDI events. Release held notes safely. |
| [audio.mjs](src/audio.mjs) · [fixtures.mjs](src/fixtures.mjs) | Decode recordings, synthesize sounds and crossfade the demo. |
| [tour.mjs](src/tour.mjs) · [tour tests](tests/tour.test.mjs) | Play the guided phrase in time with both loops and cancel pending notes safely. |
| [main.mjs](src/main.mjs) · [graphics.mjs](src/graphics.mjs) | Coordinate sources, detector state, display and waveform. |

Set in [DM Sans](assets/OFL.txt). Settle is an independent prototype.
