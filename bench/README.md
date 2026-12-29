# Benchmark

Results are in the [main README](../README.md#benchmarks). Every run is a line in `results/`. `tune-1` and `tune-2` are the tasks the plugin was tuned on, so they prove nothing. `sealed` was run once, after the version was frozen. `swe-partial` was stopped early, so only count tasks that all five versions finished.

## What to know before you trust it

- The author of the plugin built the first set. The bugs are planted by script in a copy of Python 3.14's library, which the model has likely seen in training.
- All runs used Haiku. A bigger model may behave differently.
- The search index is built before the clock starts, as it is in a project you already use.
- Ruflo is missing because its server would not connect on the test machine.
- SWE-bench ran on a Mac without the official Docker images. It covers Django 4.x and SymPy tasks where the official fix passes here. Compare the versions with each other and not with the public leaderboard.
- The machine was overloaded during SWE-bench, so its times are left out of the main table.
- The build that was tested has the same skills, search and project brief as 1.8.0. The bar and the pane changed a little afterwards, and a prompt hook that printed nothing was removed. The recall fix from 1.7.1 was merged in after the runs too.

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

For SWE-bench, clone Django and SymPy as bare repos to `django.git` and `sympy.git` in this folder. Make a Python 3.9 environment in `venv` with `asgiref`, `sqlparse`, `pytz`, `mpmath`, `jinja2`, `pyyaml` and `numpy`. Put a `python` launcher for it in `bin/` that sets `PYTHONPATH` to the root of the current repo. Then run `swe_get.py`, `swe_check.py 0 999 > swe-valid.txt` and `swe.py`.
