# Launch film script, 1.0

72 s, 1920×1080, 30 fps. The copy carries the story with the sound off. The soundtrack and the eight spoken lines are in [SOUND.md](SOUND.md).

| # | Beat | Time | On-screen copy | What animates |
|---|---|---|---|---|
| 1 | Cold open | 0:00–0:06.5 | Monday, Tuesday, Wednesday / Every session, your agent starts over. | The same seven files are read three days in a row, then dim under the line. |
| 2 | Title | 0:06.5–0:11 | **Amanu Intelligence** / **1.0** / Free. Built for Claude Code. | A hairline draws under the name and 1.0 lands below it. |
| 3a | Project state | 0:11–0:16.6 | It already knows your project. / About 240 tokens. No model call. | The brief fills in, row by row. |
| 3b | Refresh | 0:16.6–0:22 | You commit. It keeps up. / `git commit` / Refreshed in 65 ms, in the background. | The commit types itself and every row turns over. |
| 4a | Recall | 0:22–0:26.7 | Ask. Don't grep. / `where do we claim the daily cap` | The question types. Three cited hits arrive. |
| 4b | The number | 0:26.7–0:31 | 29× more context to grep and read. / 7,740 tokens / 266 tokens / Per lookup, measured on this repo. | Two bars draw, to scale. |
| 5 | Routes | 0:31–0:40.5 | One prompt. Three routes. / scout, builder, main thread / The cheapest model that can do it. | The prompt opens into a five-line task card. The card steps back and three wires draw out of it. |
| 6 | Garbage collector | 0:40.5–0:47 | It cleans up after itself. / `/amanu-intelligence:gc` / Duplicate notes, listed. Dead links, listed. Your files, asks first. / It only writes inside .amanu/ | Three months of session logs fold into three digests. |
| 7 | Bundled skills | 0:47–0:50.5 | 18 skills included. | The names of all 18. |
| 8 | Alert to pull request | 0:50.5–1:00 | An error hits production. You're asleep. / You wake up to a pull request. / Never merges. Never deploys. You review. | The alert crosses worker and agent. The pull request grows to fill the stage. |
| 9 | One loop | 1:00–1:06 | Development and maintenance. / One loop. | One line draws development, then maintenance, and closes. |
| 10 | End card | 1:06–1:12 | Amanu Intelligence / github.com/Amanuel2x/amanu-intelligence / Free. MIT licensed. Yours. | Settles and holds. |

## Look

The console's design system, from `console-src/design-tokens.json`. Neutral dark, amber for emphasis, steel second. Red appears once, on the production error. No gradients, glows, blur or rounded corners. Everything hangs from one left margin except the loop.

## What is real

- Beat 3 shows rows from the brief `amanu/state.py` writes for this repo at `1e89c12` and then at `58222f4`. Rows are picked and shortened to fit, and several commits lie between the two.
- Beat 4 uses the question, paths and line numbers recall returns on this repo. The token counts come from `scripts/bench.py`, and 240 tokens and 65 ms from `scripts/bench.py --state`.
- Beat 7 lists the 18 bundled skills by their folder names.
- The files in the cold open, the login task card, the session log dates and the `cart.total` error are illustrations. The pull request title follows the workflow's real format, `Fix: <Sentry title>`.
