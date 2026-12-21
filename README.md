# Settle

**Play the same four keys over two different tracks.** Settle listens for the musical key, waits until the mix settles, then remaps eight pads to the new scale.

**[Hear the switch in 11 seconds](https://amit-dommeti.github.io/settle/?tour=1)** · [Play the pads](https://amit-dommeti.github.io/settle/) · [Connect a controller or Ableton Live](docs/setup.md) · [See the detection experiment](docs/analysis.md) · [Run the tests](#run-locally) · [Architecture](docs/architecture.md) · [Changelog](CHANGELOG.md)

[![Night Shift in F-sharp minor, with the waveform, pitch evidence and eight playable notes](docs/images/night-shift.jpg)](https://amit-dommeti.github.io/settle/?tour=1)

I wanted to play bass and synth parts over a DJ set. During a transition my hands are busy with the decks. By the time I reach for the keyboard, I want the right notes under my fingers. That made **when to switch** as important as identifying the key.

## Hear the switch

[Open the guided demo](https://amit-dommeti.github.io/settle/?tour=1) and tap **Hear the switch**. Follow the lit pads. The first note on **A** moves from F♯ to D while your hand stays in the same place.

| Night Shift | Overlap | Paper Moon |
| --- | --- | --- |
| A · D · G · K play F♯ · A · C♯ · F♯ | The last note rings out. The pads wait for the incoming key. | A · D · G · K play D · F · A · D |

The guided phrase uses the browser synth and the detected key. It never sends demo notes to a connected MIDI instrument. Stop it at any time with **Stop demo** or **Esc**. The player restores your sound, octave, manual key and MIDI routing.

## Play it yourself

Choose **Demo** to start over on *Night Shift*.

1. Press **Play** on *Night Shift*. Tap **A**, **D**, **G**, **K** or use the matching pads. You just played F♯, A, C♯ and the next F♯.
2. Hold **A** and choose **Mix to Paper Moon**. Listen for the sustained note. New notes pause during the overlap.
3. Release **A**. Once the display says **D minor**, select **Pluck** and repeat the phrase. The same keys now play D, F, A and D.

| During the mix | After three matching readings |
| --- | --- |
| [![Pads wait while both loops play](docs/images/transition.jpg)](docs/images/transition.jpg) | [![Paper Moon locked in D minor with a new set of pads](docs/images/paper-moon.jpg)](docs/images/paper-moon.jpg) |

The two loops are [original synthesized recordings](src/fixtures.mjs) generated in the browser. The demo can read ahead in each loop. Live audio arrives in real time and takes about five seconds to earn an initial lock.

## Play chords with one finger

In [the player](https://amit-dommeti.github.io/settle/), select **Chords** and tap **A H F G** in sequence. Each pad plays three notes. Hold one to see the notes and mix to the next loop to hear the same pattern in a new key.

- *Night Shift* plays F♯m, D, Bm and C♯m.
- *Paper Moon* plays Dm, B♭, Gm and Am.

A held chord keeps its pitches until release. Select **Notes** to go back to single notes. For MIDI output, choose an instrument that can play three notes at once.

## The bug that shaped the product

A mix of F♯ minor and D minor briefly looked like **D major**. Both tracks contributed notes to a very convincing chord. A simple “pick the strongest key” rule would have moved the pads to a scale that neither track used.

| Iteration | What changed | Cost |
| --- | --- | --- |
| Map the scale | Use the same white keys for every scale and keep an override for playing by ear. | Chromatic passing notes are outside this layout. |
| Test the overlap | Reduce the score when both major and minor thirds are prominent. The example fell from 0.77 to 0.36 on a 0–1 strength scale. | Bluesy or borrowed chords can also lower the score. |
| Protect a phrase | Require three agreeing readings. Remember which pitch and output each held note started on. | The player waits longer for a new mapping. |

[Reproduce the overlap test](tests/analysis.test.mjs) · [Read the signal-processing notes](docs/analysis.md) · [Inspect note ownership](src/mapping.mjs)

## What works today

- **No gear required.** Play built-in sounds from a keyboard, touch screen or mouse. Open a local recording or select a live input. Audio stays in the browser.
- **Optional hardware.** Route a controller through Web MIDI to a virtual MIDI bus. Keys, Bass and Pluck use separate channels for instruments you choose in Live.
- **A deliberate boundary.** Settle estimates musical key from audio. It cannot identify song titles, read a Rekordbox library, control a deck or configure Ableton instruments automatically.

I tested synthesized chords, two original loops, their overlap, a WAV import and browser playback. Real mixes, room noise and physical controller routing still need field testing. My next test would measure wrong switches per transition alongside time to a usable key and the share of a set that stays unresolved.

## Run locally

No bundler or npm dependencies. From the clone, start a static server with Python 3. The tests use Node.js 22 or newer.

```sh
python3 -m http.server 8030 --bind 127.0.0.1
```

Open [the local player](http://127.0.0.1:8030/). In a second terminal run `npm test`.

| Code | Responsibility |
| --- | --- |
| [analysis.mjs](src/analysis.mjs) · [monitor.mjs](src/monitor.mjs) | Turn audio into pitch evidence and decide when a key is stable. |
| [mapping.mjs](src/mapping.mjs) · [performance.mjs](src/performance.mjs) | Route keyboard, pointer and MIDI events. Release held notes safely. |
| [audio.mjs](src/audio.mjs) · [fixtures.mjs](src/fixtures.mjs) | Decode recordings, synthesize sounds and crossfade the demo. |
| [tour.mjs](src/tour.mjs) · [tour tests](tests/tour.test.mjs) | Play the guided phrase in time with both loops and cancel pending notes safely. |
| [main.mjs](src/main.mjs) · [graphics.mjs](src/graphics.mjs) | Coordinate sources, detector state, display and waveform. |

Set in [DM Sans](assets/OFL.txt). Settle is an independent prototype.
