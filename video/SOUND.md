# Launch film sound

By day there is music. At night there is only a drone. The music comes back, on the downbeat, when the loop closes.

Everything is in D. The music runs at 77.7 bpm so that a six-bar phrase starts on "One loop." (frame 1424) and lands on the end card (frame 1980). Frames are film frames at 30 fps. An effect's loudest moment sits on its frame; typing, beds and voice start on it.

## Voice

| Frame | Time | Length | Line | Beat ends |
|---|---|---|---|---|
| 198 | 0:06.6 | 2.47 s | Introducing Amanu Intelligence. | 315 |
| 585 | 0:19.5 | 1.33 s | One turn to route. | 690 |
| 778 | 0:25.9 | 1.90 s | Find it without re-reading it. | 900 |
| 904 | 0:30.1 | 3.23 s | That's development. (962) Now, maintenance. | 1020 |
| 1172 | 0:39.1 | 1.93 s | You wake up to a pull request. | 1350 |
| 1362 | 0:45.4 | 3.21 s | Development and maintenance. (1433) One loop. | 1530 |
| 1901 | 1:03.4 | 2.31 s | Free. MIT licensed. Yours. | 1980 |

Voice `am_michael`, American English, speed 0.9 (1.0 for the "One loop." line and 1.05 for the last one, which have tight beats). "Amanu" is given to the model as the phonemes `ɑmˈɑnu`, ah-MAH-noo. "MIT" is spoken as three letters. The last line starts three frames before its copy, once the hit at 1896 has died away, and is written with commas so its pauses fit. The screen still reads "Free. MIT. Yours." Beds and effects drop 7.5 dB under every phrase, with 0.2 s fades.

## Beds

Requests are shortened here. `sound.sh` has the exact arguments.

| Frames | What happens on screen | earshot request | Gain |
|---|---|---|---|
| 0–2100 | The whole film | `"a breathy airy pad" --pitch D4 --dur 70 --bright -0.4 --seed 1` | 0.6 in the cold open, 0.16 under music, 0.35 at night |
| 213–1010 | Wordmark to nightfall | `"a warm music bed in D major" --voice felt_piano --pitch D3 --dur 24.7 --no-loop --energy -0.5 --motion -0.557 --seed 3` | 0.6 |
| 944–1424 | Night | `"a dark low drone" --pitch D3 --dur 14 --bright -0.3` | 0.24 |
| 1424–2100 | One loop to the end | the same music, `--dur 21.6` | 0.6 |

Beds also step back 2.5 dB while the wires draw (527–577) and the hits land (744–768).

## Effects

| Frame | Length | On screen | Sound | earshot request | Gain |
|---|---|---|---|---|---|
| 24 | 1.90 s | The messy prompt types | keys | `"typing on a laptop keyboard" --events 20 --dur 1.9` | 0.3 |
| 98 | 0.39 s | Prompt lifts and dims | soft air | `"a soft whoosh"` | 0.16 |
| 188 | 2.48 s | Into the reveal | air rising to a cut | `--sound rise/air --dur 2.5 --bright -0.4` | 0.3 |
| 363 | 0.38 s | Prompt opens into a card | soft air | `"a soft whoosh" --seed 1` | 0.24 |
| 377, 392, 407, 422, 437 | 0.07 s | Five card lines | key ticks | `"a soft key tick" --sound tick/key --bright -0.4` | 0.4 |
| 518 | 0.41 s | Card slides left | soft air, larger | `"a soft whoosh" --seed 2 --size 0.4` | 0.24 |
| 544, 552, 560 | 0.22 s | Three wires draw | thin flicks | `--sound flick/thin` | 0.2 |
| 555, 563, 571 | 1.3–2.1 s | Scout, builder, main thread arrive | marimba D, F#, A | `"a soft marimba note" --pitch D5` / `F#5` / `A5` | 0.2 |
| 690 | 0.39 s | Into recall | soft air | `"a soft whoosh"` | 0.2 |
| 704 | 1.15 s | The question types | keys | `"typing on a laptop keyboard" --events 12 --dur 1.15 --seed 1` | 0.3 |
| 749, 756, 763 | 0.36 s | Three hits land | card snaps | `"a card snapped onto a table"` | 0.32 |
| 952 | 1.98 s | Night falls | deep air, between the two phrases | `"a deep whoosh"` | 0.4 |
| 1034, 1062 | 0.85 s | Alert lights, pulses again | one dull F, the only minor note | `"one muted alert note on a felt piano" --sound notify/single --voice felt_piano --pitch F4 --bright -0.6` | 0.36, 0.2 |
| 1112, 1150 | 2.1 s | Worker, then agent light up | marimba A, D | `"a soft marimba note" --pitch A4` / `D5` | 0.22 |
| 1243 | 3.97 s | The pull request opens | rolled D major chord | `"logo reveal" --voice felt_piano --pitch D4` | 0.45 |
| 1422 | 3.72 s | The line draws round | tonal rise | `"a tonal riser" --pitch D3 --bright -0.3` | 0.32 |
| 1424 | 2.43 s | The loop closes | soft thump and chord | `--sound sting/soft --pitch D3` | 0.5 |
| 1540 | 0.38 s | Console tilts up | soft air | `"a soft whoosh" --seed 1` | 0.26 |
| 1599, 1679 | 0.38 s | Console views change | trackpad click | `"a laptop trackpad click"` | 0.36 |
| 1870 | 0.90 s | `bash setup.sh` types | keys | `"typing on a laptop keyboard" --events 10 --dur 0.9 --seed 2` | 0.36 |
| 1896 | 0.46 s | The command is complete | one low hit | `--sound title/bag` | 0.55 |
| 1984 | 4.26 s | End card | two notes, the second ringing | `--sound logo/duo --voice felt_piano --pitch D4` | 0.45 |

The mix fades in over 0.5 s and out over the last 1.5 s. `mix.sh` masters it to −16 LUFS.

## Rebuild

```bash
python3.12 -m venv .venv
.venv/bin/pip install "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05" kokoro-onnx==0.7.0
bash sound.sh   # public/sfx, with peaks.json
bash vo.sh      # public/vo, fetches 354 MB of model files into .venv on the first run
npm run mix     # audio only, onto the existing picture
```

A take can change with a new version of either tool, so the rendered sounds are committed.

## Tools and licenses

| What | Version | Source | License |
|---|---|---|---|
| earshot, base install | 1.0.0, commit `613c867` | github.com/Leonxlnx/earshot | MIT. What it renders belongs to whoever rendered it |
| kokoro-onnx | 0.7.0 | github.com/thewh1teagle/kokoro-onnx | MIT |
| `kokoro-v1.0.onnx`, `voices-v1.0.bin` | release `model-files-v1.1` | github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/ | Apache-2.0, as is the original at huggingface.co/hexgrad/Kokoro-82M |
| espeak-ng and phonemizer, pulled in by kokoro-onnx | 0.2.4 loader, 3.6.0 | PyPI | GPL-3.0. Used as build tools only, nothing of theirs is in this repo |

`vo.sh` checks the SHA-256 of both model files. They stay in `.venv`, out of git.
