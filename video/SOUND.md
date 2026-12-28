# Launch film sound

By day there is music. At night there is only a drone, and nobody speaks. The music comes back, on the downbeat, when the loop closes.

Everything is in D. The music runs at 77.7 bpm, 92.7 frames to a bar. Fourteen bars carry the film from the title (frame 213) to nightfall (1511). The bed returns on "One loop." (1887) and its last downbeat falls on the end card (1980). Frames are film frames at 30 fps. An effect's loudest moment sits on its frame. Typing, beds and voice start on it.

## Voice

| Frame | Time | Length | Line | Beat ends |
|---|---|---|---|---|
| 68 | 0:02.3 | 2.64 s | Every session, your agent starts over. | 195 |
| 205 | 0:06.8 | 3.08 s | Amanu Intelligence. (262) One point oh. | 330 |
| 338 | 0:11.3 | 2.03 s | It already knows your project. | 660 |
| 666 | 0:22.2 | 1.89 s | Ask. (693) Don't grep. | 930 |
| 938 | 0:31.3 | 5.05 s | One prompt. (1058) Three routes. | 1215 |
| 1223 | 0:40.8 | 1.89 s | It cleans up after itself. | 1410 |
| 1812 | 1:00.4 | 3.42 s | Development and maintenance. (1887) One loop. | 1980 |
| 2010 | 1:07.0 | 3.61 s | Free. M. I. T. licensed. Yours. | 2160 |

Voice `am_michael`, American English, speed 0.9. "Amanu" is given to the model as the phonemes `ɑmˈɑnu`, ah-MAH-noo. "M. I. T." is written with full stops so it is spoken as three letters. The screen reads "Free. MIT licensed. Yours." and each part arrives with its words. Beds and effects drop 7.5 dB under every phrase, with 0.2 s fades.

## Beds

Requests are shortened here. `sound.sh` has the exact arguments.

| Frames | What happens on screen | earshot request | Gain |
|---|---|---|---|
| 0–2160 | The whole film | `"a breathy airy pad" --pitch D4 --dur 70 --bright -0.4 --seed 1` | 0.6 in the cold open, 0.16 under music, 0.35 at night |
| 213–1530 | Title to nightfall | `"a warm music bed in D major" --voice felt_piano --pitch D3 --dur 43.25 --no-loop --energy -0.5 --motion -0.557 --seed 3` | 0.6 |
| 1500–1887 | Night | `"a dark low drone" --pitch D3 --dur 14 --bright -0.3` | 0.24 |
| 1887–2160 | One loop to the end | the same music, `--dur 21.6`, entered five bars in (15.44 s) | 0.6 |

Beds also step back 2.5 dB while the hits land (735–762) and the wires draw (1062–1110).

## Effects

| Frame | On screen | Sound | earshot request | Gain |
|---|---|---|---|---|
| 10, 64 | Files are read, day after day | keys | `"typing on a laptop keyboard"` | 0.26, 0.2 |
| 188 | Into the title | air rising to a cut | `--sound rise/air --dur 2.5 --bright -0.4` | 0.3 |
| 259 | 1.0 lands | one low hit | `--sound title/bag` | 0.5 |
| 350 | The brief opens | soft air | `"a soft whoosh" --seed 1` | 0.22 |
| 374, 383, 392, 401, 410 | Five rows fill in | key ticks | `"a soft key tick" --sound tick/key --bright -0.4` | 0.36 |
| 504 | `git commit` types | keys | `"typing on a laptop keyboard" --events 10 --dur 0.9 --seed 2` | 0.34 |
| 540, 548, 564 | The rows turn over | a thin flick, marimba D, A | `--sound flick/thin`, `"a soft marimba note" --pitch D5` / `A5` | 0.2, 0.22, 0.18 |
| 688 | The question types | keys | `"typing on a laptop keyboard" --events 12 --dur 1.15 --seed 1` | 0.28 |
| 735, 743, 751 | Three hits land | card snaps | `"a card snapped onto a table"` | 0.3 |
| 798, 806 | Cut to 29× | soft air into one low hit | `"a soft whoosh" --seed 2 --size 0.4`, `--sound title/bag` | 0.24, 0.5 |
| 850 | The short bar draws | marimba A | `"a soft marimba note" --pitch A4` | 0.2 |
| 968 | Prompt opens into a card | soft air | `"a soft whoosh" --seed 1` | 0.24 |
| 980, 989, 998, 1007, 1016 | Five card lines | key ticks | as above | 0.36 |
| 1053 | Card steps back | soft air | `"a soft whoosh" --seed 2 --size 0.4` | 0.22 |
| 1078, 1085, 1092 | Three wires draw | thin flicks | `--sound flick/thin` | 0.2 |
| 1090, 1098, 1106 | Scout, builder, main thread arrive | marimba D, F#, A | `--pitch D5` / `F#5` / `A5` | 0.2 |
| 1233 | The gc command types | keys | as at 504 | 0.32 |
| 1291 | Session logs fold | soft air | `"a soft whoosh"` | 0.2 |
| 1303, 1311, 1319 | Three digests land | card snaps | as above | 0.26 |
| 1414 | 18 skills | trackpad click | `"a laptop trackpad click"` | 0.36 |
| 1510 | Night falls | deep air | `"a deep whoosh"` | 0.4 |
| 1533, 1561 | Alert lights, sounds again | one dull F, the only minor note | `"one muted alert note on a felt piano" --sound notify/single --voice felt_piano --pitch F4 --bright -0.6` | 0.36, 0.2 |
| 1592, 1618 | Worker, then agent light up | marimba A, D | `--pitch A4` / `D5` | 0.22 |
| 1690 | The pull request opens | rolled D major chord | `"logo reveal" --voice felt_piano --pitch D4` | 0.45 |
| 1885 | The line closes | tonal rise | `"a tonal riser" --pitch D3 --bright -0.3` | 0.32 |
| 1887 | One loop | soft thump and chord | `--sound sting/soft --pitch D3` | 0.5 |
| 1984 | End card | two notes, the second ringing | `--sound logo/duo --voice felt_piano --pitch D4` | 0.45 |

The mix fades in over 0.5 s and out over the last 1.5 s. `mix.sh` masters it to −16 LUFS. The published film measures −16.1 LUFS integrated with a −1.3 dBTP true peak.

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
