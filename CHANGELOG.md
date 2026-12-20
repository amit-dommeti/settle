# Settle changelog

## 2026-12-20

- **Play a chord with one finger.** Added a Chords mode beside Notes. Each pad plays three notes from the current scale. Try A, H, F, G on Night Shift, then play the same sequence after the transition. The chord names and notes change with the key. [Screenshot](docs/images/settle-chords.jpg) · [Open demo](https://amit-dommeti.github.io/settle/)
- **Playable instrument.** Added local key detection, a scale mapped to eight pads, MIDI routing and two original loops for testing a transition. [`b026efef`](https://github.com/amit-dommeti/settle/commit/b026efefec5c6b140c36740cdf4b1e7c2cf6915a)
- **Guided listening.** Added an [11-second demonstration](https://amit-dommeti.github.io/settle/?tour=1) that plays the same four pads on either side of a crossfade. The first note moves from F♯ to D. The demonstration uses the browser synth and leaves external MIDI instruments silent. [`48f57e54`](https://github.com/amit-dommeti/settle/commit/48f57e5409d093059addc0b82521c00b86494201)

## What changed the instrument

**A scale was only the first step.** A fixed fingering makes a new key easier to play. It also means that a wrong guess can change every pad at once.

**Two minor tracks suggested a major key.** During one overlap, the mixture of D, F♯ and A suggested D major. Accounting for the competing F natural dropped the estimate’s strength from roughly 0.77 to 0.36, below the 0.55 threshold. Those scores describe a single test window.

**The player needs time to finish the phrase.** Settle waits for three agreeing readings before switching the mapping. A note already sounding keeps its original pitch and output until release. The tradeoff is a longer wait for the next key.

[Reproduce the overlap experiment](docs/analysis.md)
