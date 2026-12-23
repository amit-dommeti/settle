# Settle architecture

[Play the demo](https://amit-dommeti.github.io/settle/?tour=1) · [Detector experiment](analysis.md) · [Controller setup](setup.md)

**A key change affects the next press. A note already sounding keeps its pitch until release.** Settle makes that possible by separating the audio analysis from the life of each note. Both run in the browser. GitHub Pages serves static files and receives no recordings.

## When can the pads change key?

```mermaid
flowchart TD
    Demo["Generated demo loops"] --> Windows["Three-second mono windows"]
    File["Local recording"] --> Decode["Web Audio decode and downmix"]
    Decode --> Windows
    Live["Live audio input"] --> Worklet["AudioWorklet"]
    Worklet -->|Every second| Windows
    Windows --> Chroma["12 pitch levels"]
    Chroma --> Rules["24 musical templates"]
    Chroma --> Model["Trained logistic regression"]
    Rules --> Match{"Strong match on root and mode?"}
    Model --> Match
    Match -->|Yes| Gate["KeyGate counts consecutive matches"]
    Match -->|No| Reset["Break streak and pause new notes"]
    Reset --> Gate
    Gate -->|Lock state| Playable["Key for new presses or pause"]
    Manual["Manual key hold"] -->|Override| Playable
    classDef source fill:#EAF1FF,stroke:#456BA5,color:#142C4F
    classDef decision fill:#DFF6ED,stroke:#26705A,color:#103D32
    class Demo,File,Live,Manual source
    class Gate,Playable decision
```

| Source | What the detector actually hears |
| --- | --- |
| [Demo loops](../src/fixtures.mjs) | The player can read ahead. During the built-in crossfade, new presses wait in automatic mode. After the fade the player checks the incoming loop alone. |
| [Local file](../src/audio.mjs) | The browser decodes the file, looks for the first three matching windows at one-second intervals in up to nine seconds on load or seek, then checks the preceding three seconds during playback. |
| [Live input](../src/monitor.mjs) | A worklet sends the selected mix to the main thread, including any overlap. Its audio output stays silent to avoid doubling the mix. |

The [analyzer](../src/analysis.mjs) groups spectral peaks into twelve pitch classes and scores major and minor keys. Conflicting thirds weaken the result. The [learned model](model.md) uses 26 fitted coefficients to rank those same 24 keys. A **new** key needs three consecutive matches. Each match requires template strength of at least 0.55, a model score of at least 0.50 with a lead of at least 0.20, and agreement on root and mode. On a fresh live stream, the earliest lock is about five seconds in.

If the evidence weakens, the gate can remember the last key while [the player](../src/main.mjs) pauses new presses. A strong reading for that same key resumes play immediately. A manual hold takes precedence.

The [mix lab](https://amit-dommeti.github.io/settle/film.html#lab) takes a third approach to the demo recordings. The [experiment](../src/experiment.mjs) uses one fixed blend for nine seconds. It passes the same samples to the player and to three consecutive, non-overlapping windows of the detector. Each slider position starts with a fresh gate. The lab never connects to MIDI.

## What happens to a held note?

```mermaid
flowchart TD
    Input["Pad, keyboard or MIDI white key"] -->|Press| Map["Scale degree to note or triad"]
    Key["Playable key"] --> Map
    Map --> Voices["Active voices by channel and pitch"]
    Input -->|Release original press| Voices
    Voices -->|Built-in route| Synth["Web Audio synth"]
    Voices -->|External route| MIDI["Selected Web MIDI output"]
    MIDI --> Instrument["User-configured instrument"]
    Key --> Tour["Guided four-note phrase"]
    Tour -->|Synth only| Synth
    classDef source fill:#EAF1FF,stroke:#456BA5,color:#142C4F
    classDef decision fill:#DFF6ED,stroke:#26705A,color:#103D32
    class Input,Key source
    class Voices,Synth,MIDI decision
```

The [performance controls](../src/performance.mjs) store a release action for each press. If two [chords](../src/chords.mjs) share a tone, the [voice tracker](../src/mapping.mjs) stops it only when the last press releases it. Changing MIDI ports clears held notes first.

The [guided demo](../src/tour.mjs) plays the same four positions through the browser synth only. For a live set, the DJ supplies the audio feed and configures the instrument. Settle estimates key without reading a deck library or identifying the song.

## Verify the behavior

Run from the repository root with Node.js 22 or newer.

```sh
node --test tests/*.test.mjs
```

The [overlap test](../tests/analysis.test.mjs) deliberately mixes both loops before analysis. The [chord](../tests/chords.test.mjs) and [tour](../tests/tour.test.mjs) tests cover shared notes, held pitches and cancellation. Physical controller and host routing still need a hardware test.
