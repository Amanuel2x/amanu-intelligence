# Launch film sound

By day there is music. At night there is only a drone, and nobody speaks. The music comes back, on the downbeat, when the loop closes.

Everything is in D. The music runs at 77.7 bpm, 92.7 frames to a bar. Fourteen bars carry the film from the title (frame 213) to nightfall (1511). The bed returns on "One loop." (1887) and its last downbeat falls on the end card (1980). Frames are beats at 30 a second. The film draws two frames to a beat. An effect's loudest moment sits on its frame. Typing, beds and voice start on it.

## Voice

| Frame | Line |
|---|---|
| 68 | People keep asking how I ship so much. (153) Here's what I use. |
| 205 | Amanu Intelligence. (262) One index for your whole project. |
| 340 | Your code, notes, sessions and research. (442) One local index. |
| 576 | Ask. (603) Don't grep. |
| 850 | Forty out of fifty real GitHub issues. (992) Toe to toe with plain Claude. |
| 1103 | Faster. (1143) Cheaper. (1183) Free. |
| 1313 | One prompt. (1405) Three routes. |
| 1812 | Development and maintenance. (1887) One loop. |
| 2010 | Free. M. I. T. licensed. Yours. |

The voice is designed once with OmniVoice ("male, low pitch, american accent") and then cloned from that take for every line, at speed 0.82, so the speaker stays the same. "Amanu" is written plainly and the model decides how to say it. "M. I. T." is written with full stops so it is spoken as three letters. The screen reads "Free. MIT licensed. Yours." and each part arrives with its words. Beds and effects drop 7.5 dB under every phrase, with 0.2 s fades.

## Beds

Requests are shortened here. `sound.sh` has the exact arguments.

| Frames | What happens on screen | earshot request | Gain |
|---|---|---|---|
| 0–2160 | The whole film | `"a breathy airy pad" --pitch D4 --dur 70 --bright -0.4 --seed 1` | 0.6 in the cold open, 0.16 under music, 0.35 at night |
| 213–1530 | Title to nightfall | `"a warm music bed in D major" --voice felt_piano --pitch D3 --dur 43.25 --no-loop --energy -0.5 --motion -0.557 --seed 3` | 0.6 |
| 1500–1887 | Night | `"a dark low drone" --pitch D3 --dur 14 --bright -0.3` | 0.24 |
| 1887–2160 | One loop to the end | the same music, `--dur 21.6`, entered five bars in (15.44 s) | 0.6 |

Beds also step back 2.5 dB while the hits land (640–668) and the wires draw (1410–1450).

## Effects

The cues and their frames are the `CUES` list in `src/Sound.tsx`. The exact earshot request for each file is in `sound.sh`.

The mix fades in over 0.5 s and out over the last 1.5 s. `mix.sh` masters it to −16 LUFS. The published film measures −16.1 LUFS integrated with a −1.9 dBTP true peak.

## Rebuild

```bash
python3.12 -m venv .venv
.venv/bin/pip install "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05"
bash sound.sh   # public/sfx, with peaks.json
bash vo.sh      # public/vo, fetches 354 MB of model files into .venv on the first run
npm run mix     # audio only, onto the existing picture
```

A take can change with a new version of either tool, so the rendered sounds are committed.

## Tools and licenses

| What | Version | Source | License |
|---|---|---|---|
| earshot, base install | 1.0.0, commit `613c867` | github.com/Leonxlnx/earshot | MIT. What it renders belongs to whoever rendered it |
| OmniVoice model | k2-fsa/OmniVoice | huggingface.co/k2-fsa/OmniVoice | See its model card |
| VoiceStudio desktop app, which installs the runtime `vo.sh` calls | 0.6.1 | github.com/debpalash/VoiceStudio | AGPL-3.0. Used as a local tool only, nothing of it is in this repo |

`vo.sh` checks the SHA-256 of both model files. They stay in `.venv`, out of git.
