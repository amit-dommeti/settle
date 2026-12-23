# Why ask a second key detector?

**A late switch costs a few beats. A wrong switch can spoil the next phrase.** Settle gives a small learned model a veto over automatic changes. The player can still choose a key by hand.

Try a tricky input from the [regression tests](../tests/model.test.mjs). Give C, E, F, F♯ and G equal energy. The template sees C major, strong enough to pass its usual threshold. The model picks F major. The disagreement breaks the streak and keeps the current mapping in place. Neither detector needs to know which song is playing.

## Where the learning happens

1. **Prepare examples offline.** The [generator](../training/profiles.mjs) creates 12,288 labeled pitch profiles, 512 for each major and minor key. Each example combines a tonic chord, bass, optional neighboring harmony, melodic notes and simulated interference. Voicings, extensions, borrowed notes and levels vary. The labels come from the written tonic and mode. These are synthetic pitch summaries, with no recorded audio or song metadata.
2. **Fit the weights.** A [Node training script](../training/train.mjs) fits regularized multinomial logistic regression by minimizing cross-entropy. Adam runs for 36 epochs in batches of 192 with an L2 coefficient of 0.0003. The output is [26 numbers](../src/weights.mjs), twelve pitch weights and a bias for each mode. The same weights apply at every root. Transposing the input simply shifts the candidates around the octave.
3. **Score in the browser.** The [audio analyzer](../src/analysis.mjs) folds measured frequencies into twelve levels from C through B. The [model](../src/model.mjs) rotates those levels relative to each possible root and scores 24 keys. Softmax scales the scores to sum to one. They are ranking signals with no real-world probability calibration.
4. **Decide whether to move.** At least three levels must exceed 16% of the peak. The leading model score must reach 0.50 and beat the runner-up by at least 0.20. The [template](analysis.md) must independently clear 0.55 and match the model on root and mode. Three qualifying windows in a row can then change the pad layout. The learned model never sends a MIDI note.

All prediction happens locally. The player does not require a model service, an API key or an upload. The trained weights remain fixed while playing.

## What does the veto buy?

The [comparison](../training/evaluate.mjs) uses 3,072 held-out profiles with a separate seed and four three-chord patterns excluded from training. Every policy receives the same inputs. Each row measures individual decisions **before** the three-window rule.

| Policy | Correct | Wrong | Abstained | Coverage | Accuracy when accepted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Template alone | 2,436 | 174 | 462 | 85.0% | 93.3% |
| Model alone | 2,597 | 191 | 284 | 90.8% | 93.1% |
| Require agreement | 2,382 | 119 | 571 | 81.4% | 95.2% |

Requiring agreement blocked **55 of 174 wrong calls** and also withheld **54 correct calls** relative to the template alone. Coverage measures how often a policy commits to an answer. Accuracy when accepted counts only those answers. Both numbers matter when choosing whether to favor speed or caution.

### How far the evidence goes

The evaluation shares a generator with training and starts after pitch extraction. Its numbers describe simulated pitch profiles. They cannot establish accuracy on commercial recordings, noisy inputs or an entire DJ set. The two scorers share the same pitch evidence and can fail together. A sampled chord, a modal section or two overlapping records may imply a convincing third key. The [overlap case](analysis.md) shows why the template still checks for conflicting thirds.

A field trial should use separately annotated, rights-cleared mixes and measure wrong switches per transition, time to a stable key and time left unresolved.

## Reproduce locally

From the repository root with Node.js 22 or newer, run the following commands. Training rewrites the generated weights deterministically and needs no network access.

```sh
node training/train.mjs
node training/evaluate.mjs
node --test tests/model.test.mjs tests/analysis.test.mjs
```
