# Benchmark

## 2.0

134 GitHub issues from SWE-bench Verified, 100 from Django and 34 from SymPy, that no version of the plugin had run. One try per setup, 938 runs, on one Linux machine on 30 December 2026. The [plan](plan-2.0.md) was written first. The build was frozen before the run and every run is in `results/swe-2.0.jsonl`.

| | Solved | Django | SymPy | Cost per try | Cost per solved issue |
|---|---|---|---|---|---|
| Haiku, no plugin | 110 | 84 | 26 | $0.0101 | $0.0123 |
| **Haiku, working rules only** | 107 | 82 | 25 | **$0.0072** | **$0.0090** |
| Haiku, recall only | 110 | 84 | 26 | $0.0116 | $0.0141 |
| Haiku, recall and rules | 109 | 83 | 26 | $0.0087 | $0.0108 |
| Haiku, all of the test build, check off | 107 | 82 | 25 | $0.0095 | $0.0119 |
| Haiku, all of it, Sonnet checks | 114 | 87 | 27 | $0.0434 | $0.0510 |
| Sonnet, no plugin | 119 | 89 | 30 | $0.1294 | $0.1457 |

Differences with a 95% interval, over tasks.

| | Solved, points | Cost per solved issue |
|---|---|---|
| Rules against no plugin | -2.2 [-8.2, +3.0] | -26% [-35, -17] |
| Recall against no plugin | 0.0 [-4.5, +4.5] | +15% [+3, +28] |
| All of it against no plugin | -2.2 [-6.7, +2.2] | -3% [-13, +7] |
| Checked against no plugin | +3.0 [-3.0, +9.0] | +316% [+253, +383] |
| Checked against Sonnet | -3.7 [-9.0, +1.5] | -65% [-70, -60] |

**What it says.** The rules save money and nothing here solves more than plain Haiku for sure. The plan asked if a checked Haiku is within 8 points of Sonnet. That is not shown. So 2.0 ships with the rules on and with recall and the check off.

**The checker.** It read 131 changes. It passed 91 right ones and 10 wrong ones, rejected 10 wrong ones and 15 right ones, and was not sure about 5. A rejected change went to Sonnet. Counted before the time limit rule, that fixed 7 and broke 2.

**What went wrong.** Six runs hit the 20 minute limit and count as unsolved, as the plan says. Three were hand-offs to Sonnet. In one of them a correct fix sat in `git stash` when time ran out, so the files looked untouched. 2.0.0 blocks that and reports a cut off hand-off as cut off. It was not in the tested build. Three runs touched a word the runner watches for, such as `github.com`, and dropping them changes no conclusion.

**What was changed afterwards.** 2.0.0 is not the build that was tested. Recall is off, the rules say one search in place of one recall call, and the hand-off is safer.

So the version you install got its own check, on 60 SWE-bench issues used in earlier tuning. One try each on a Mac, Haiku, 300 runs, in `results/swe-2.0-default.jsonl`. Used issues make this a weaker proof than the run above.

| | Solved | Cost per solved issue | Against no plugin |
|---|---|---|---|
| No plugin | 50 of 60 | $0.0154 | |
| Working rules only | 48 of 60 | $0.0125 | -18% [-28, -8] |
| **2.0.0 as installed** | 50 of 60 | **$0.0114** | -26% [-37, -14] |
| 2.0.0 without the project brief | 51 of 60 | $0.0112 | -27% [-35, -19] |
| 2.0.0 without the skill library | 49 of 60 | $0.0113 | -26% [-35, -16] |

The brief and the skill library made no difference that shows here, in cost or in issues solved.

The runner is `swe2.py`. The scoring is `score2.py`, and `score2_default.py` for the second table.

## 1.8.0

Every run is a line in `results/`. `tune-1` and `tune-2` are the tasks the plugin was tuned on, so they prove nothing. `sealed` was run once, after the version was frozen. `swe-partial` was stopped early, so only count tasks that all five versions finished. `swe-tune-3` to `swe-tune-6` are tuning runs. `swe-final` and the `review` files are covered [below](#a-rule-that-did-not-ship).

### Results

The same tasks went to Claude Code on Haiku with each plugin and with none. Two sets, run on 28 December 2026.

**55 unseen tasks in Python's standard library, twice each.** Fix a planted bug, build a missing function, or find where something is done. This version was frozen before the run.

| | Solved | Cost per solved task | Average time |
|---|---|---|---|
| **Amanu 1.8.0** | **105 of 110** | **$0.0071** | **21s** |
| No plugin | 103 of 110 | $0.0094 | 28s |
| Ponytail 4.8.3 | 101 of 110 | $0.0099 | 27s |
| Amanu 1.7.0 | 101 of 110 | $0.0106 | 27s |
| ECC 2.2.1 | 104 of 110 | $0.0172 | 38s |

Each run cost 22% less than with no plugin, and that gap is larger than the noise. The number solved is a tie with every version except 1.7.0.

**50 real GitHub issues from SWE-bench Verified, once each.** Django and SymPy only. I stopped this run early, before all 115 tasks were done.

| | Solved | Cost per solved task |
|---|---|---|
| Ponytail 4.8.3 | 43 of 50 | $0.0129 |
| **Amanu 1.8.0** | **40 of 50** | **$0.0141** |
| No plugin | 41 of 50 | $0.0153 |
| Amanu 1.7.0 | 41 of 50 | $0.0172 |
| ECC 2.2.1 | 41 of 50 | $0.0291 |

Here it ties with ponytail and with no plugin. The gaps are too small to call. It does cost less than 1.7.0 and ECC.

I also tried a rule that told Claude to stop once its tests pass. On 60 other SWE-bench tasks, four runs each, it cost 11% less than ponytail and took 40% less time. A blind review scored its code lower than ponytail's, so I left it out. The numbers are in [the section below](#a-rule-that-did-not-ship).

## What to know before you trust it

- The author of the plugin built the first set. The bugs are planted by script in a copy of Python 3.14's library, which the model has likely seen in training.
- All 1.8.0 runs used Haiku. A bigger model may behave differently.
- The search index is built before the clock starts, as it is in a project you already use.
- Ruflo is missing because its server would not connect on the test machine.
- SWE-bench ran on a Mac without the official Docker images. It covers Django 4.x and SymPy tasks where the official fix passes here. Compare the versions with each other and not with the public leaderboard.
- The machine was overloaded during SWE-bench, so its times are left out of the main table.
- The build that was tested has the same skills, search and project brief as 1.8.0. The bar and the pane changed a little afterwards, and a prompt hook that printed nothing was removed. The recall fix from 1.7.1 was merged in after the runs too.

## A rule that did not ship

After 1.8.0 I tried to beat ponytail on cost. The rule told Claude to make its edits together, add one short test if the change deserves it, run the tests once and stop when they pass. It was tuned on 55 used tasks and then run once on 60 SWE-bench tasks that no version had seen, four times each. Haiku, 29 December 2026.

| | Solved | Cost per run | Average time | Wrote a test | Code, 1 to 10 | Tests, 1 to 10 |
|---|---|---|---|---|---|---|
| 1.8.0 with the rule | 176 of 240 | $0.0116 | 36s | 96% | 7.3 | 6.0 |
| Ponytail 4.8.3 | 182 of 240 | $0.0131 | 59s | 82% | 7.9 | 5.4 |
| No plugin | 178 of 240 | $0.0138 | 64s | 90% | 7.6 | 6.2 |

Against ponytail it cost 11% less, with a 95% interval of 5% to 17%. It took 40% less time, 25% to 52%. It solved 2.5 points fewer, from 5.8 fewer to level. Its code scored 0.6 lower, 0.2 to 1.0.

The same review on the 55 tuning tasks scored 1.8.0 at 8.1, ponytail at 7.8 and the rule at 7.7. Those gaps are too small to call. The rule still trailed both times, so it stayed out. 1.8.0 itself was not in the 60 task run.

**How the review works.** Sonnet reads the issue and three diffs in random order, with no names and no test results. The runner did not save the diffs, so `swe_review.py` rebuilds them from the logs and grades them again. A task counts only if all three match, which left 49 of 60 and 49 of 55.

**What went wrong on the way.** The first review is in `review-discarded` and does not count. It missed files changed through the shell and it left ponytail's name in some comments. It had code quality about level. One no plugin run hit the 20 minute limit, so it has no cost and counts as unsolved.

In the result files, `base` is 1.8.0 and `frozen` and `short` are 1.8.0 with the rule. The other names are ideas from tuning.

Four other ideas were tested and dropped. Checking nearby cases cost 24% more and solved no more. Stepping back after two failed fixes saved nothing clear. Always adding a test used up the saving. Stopping without asking for a test wrote fewer of them.

## Run it

It needs Python 3.14 with its test suite, and Claude Code signed in. It spends real usage.

```bash
cd bench
python3 make.py
python3 prep.py
python3 more.py
python3 run.py mine sealed,build,find 2 haiku none=- new=/path/to/plugin
python3 score.py mine.jsonl none
```

`make.py` and `prep.py` write a new `tasks.json` over the one here. Bug reports are written by a model, so yours will read differently.

For SWE-bench, clone Django and SymPy as bare repos to `django.git` and `sympy.git` in this folder. Make a Python 3.9 environment in `venv` with `asgiref`, `sqlparse`, `pytz`, `mpmath`, `jinja2`, `pyyaml` and `numpy`. Put a `python` launcher for it in `bin/` that sets `PYTHONPATH` to the root of the current repo. Then run `swe_get.py`, `swe_check.py 0 999 > swe-valid.txt` and `swe.py`. Set `TASKS` to use another task list. `swe_review.py` reads a run labelled `final` with versions named `new`, `ponytail` and `none`.
