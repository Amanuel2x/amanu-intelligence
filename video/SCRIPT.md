# Launch film script

72 s at 60 fps. Drawn at 3840×2160, published at 1920×1080. Beats in the code are written at 30 a second. The copy carries the story with the sound off. The soundtrack and the nine spoken lines are in [SOUND.md](SOUND.md).

| # | Beat | Time | On-screen copy |
|---|---|---|---|
| 1 | Cold open | 0:00 to 0:06.5 | What's in your agent setup? Five times. People keep asking how I ship so much. Here's what I use. |
| 2 | Title | 0:06.5 to 0:11 | Amanu Intelligence. One index for your whole project. |
| 3 | The index | 0:11 to 0:19 | Code, notes, past sessions, saved research. One local index. It stays on your machine. |
| 4 | Recall | 0:19 to 0:28 | Ask. Don't grep. Claude gets back the few lines it needs. No more grepping the whole repo to find one function. |
| 5 | SWE-bench | 0:28 to 0:36.5 | 40 out of 50 solved. Claude Code with no plugin, 41. Toe to toe with plain Claude. I'm one guy with a plugin. |
| 6 | Outcome | 0:36.5 to 0:43.5 | Faster. Cheaper. Free. |
| 7 | Routes | 0:43.5 to 0:50.5 | One prompt. Three routes. The cheapest model that can do it. |
| 8 | Alert to pull request | 0:50.5 to 1:00 | An error hits production. You wake up to a pull request. |
| 9 | One loop | 1:00 to 1:06 | Development and maintenance. One loop. |
| 10 | End card | 1:06 to 1:12 | Try it, break it, and tell me what's wrong with it. Free. MIT licensed. Yours. |

## Look

The console's design system, from `console-src/design-tokens.json`. Neutral dark, amber for emphasis, steel second. Red appears once, on the production error. No gradients, glows, blur or rounded corners. Everything hangs from one left margin except the loop. Icons are line drawings on one 24 unit grid with square joins.

## What is real

- Beat 4 uses the question, paths and line numbers recall returns on this repo. It had 123 files indexed. Which tile lights up is a drawing.
- Beat 5 is version 1.8.0 on Haiku, from `bench/results/swe-partial.jsonl`. The squares are the real results in the order the tasks ran. The run was stopped early at 50 tasks every version finished, and it is not an official score.
- Beat 6 is 1.8.0 against no plugin, from `bench/results/sealed.jsonl`. 21.3 s against 27.9 s and $0.0068 against $0.0088 a run, over 55 tasks run twice.
- The questions in the cold open, the file names in beat 3, the login task card and the `cart.total` error are illustrations. The pull request title follows the workflow's real format, `Fix: <Sentry title>`.
