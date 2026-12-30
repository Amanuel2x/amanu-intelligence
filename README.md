<!-- amanu-ascii-logo -->
<p align="center">
  <a href="assets/launch.mp4"><img src="assets/launch.gif" width="720" alt="A question goes to recall and the answer comes back in a fraction of the context that grep and read would use."></a><br>
  <sub><a href="assets/launch.mp4">Watch the 72 second launch film</a></sub>
</p>

<h1 align="center">Amanu Intelligence</h1>

<p align="center"><em>Development and maintenance. One loop.</em></p>

<p align="center">A Claude Code plugin that finds code with fewer tokens, sends the easy work to cheaper models, and makes Claude look before it deletes.</p>

<p align="center">
  <a href="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml"><img src="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-f0a63a?style=flat-square&labelColor=141414" alt="MIT License">
  <img src="https://img.shields.io/badge/built%20for-Claude%20Code-8aa4c8?style=flat-square&labelColor=141414" alt="Built for Claude Code">
  <img src="https://img.shields.io/badge/python-3.10%2B-f0a63a?style=flat-square&labelColor=141414&logo=python&logoColor=white" alt="Python 3.10+">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="#the-bar-and-the-pane">Bar and pane</a> ·
  <a href="docs/GUIDE.md">Guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="#launch-film">Film</a>
</p>

---

## Install

```bash
claude plugin marketplace add Amanuel2x/amanu-intelligence && claude plugin install amanu-intelligence@amanu-intelligence
```

Then type `/amanu-intelligence:start` to see what it does on your own project. It needs Python 3.10 or newer and nothing else.

The first session sets `CLAUDE_CODE_SUBAGENT_MODEL=sonnet` in `~/.claude/settings.json` if you have not set it, so subagents stop using your top model. It backs the file up first and tells you. Set `AMANU_NO_TUNE=1` before that session to skip it.

## What you get

| | |
|---|---|
| **Search that replaces grep** | Claude asks a local index and gets the few lines that answer it. A grep of your project gets the same answer. |
| **Cheaper models for easy work** | Finding things goes to Haiku and edits from a plan go to Sonnet. Your main model does the thinking. |
| **A guard** | Claude has to look at a folder before it deletes it, and check git before it throws work away. Deleting the whole project or your home folder is always refused. |
| **A next step** | The bar above the prompt watches the work. Changed files with no test run get a Test it button. A failed run gets Fix it. |
| **Skills on demand** | 303 skills ship with it. Only a few are listed, so the rest cost nothing until one is used. |
| **An agent for errors** | A Sentry error becomes a pull request for you to review. It never merges or deploys. [Setup](persistent/sentry-agent/README.md). |

You keep prompting the way you do now. The plugin runs on your machine and sends nothing anywhere.

## Benchmarks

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

I also tried a rule that told Claude to stop once its tests pass. On 60 other SWE-bench tasks, four runs each, it cost 11% less than ponytail and took 40% less time. A blind review scored its code lower than ponytail's, so I left it out. The numbers are in [bench/](bench/README.md#a-rule-that-did-not-ship).

I built the first set and the plugin, so treat it as my own test. The SWE-bench part is not an official score. The scripts and every run are in [bench/](bench/README.md).

## The bar and the pane

The bar sits above your prompt. It shows what cheaper models saved you, what Claude is running, and one button for the next thing worth doing. Press it and it is done. Nothing to type.

| When | The button |
|---|---|
| You open a project | Where did I leave off? |
| Files changed and no test has run | Test it |
| The last test run failed | Fix it |
| The context is 70% full | Compact |
| Files changed and tests passed | Review it |

Open brings up the pane beside the chat.

- **Live** follows the session. The next step, the files that changed, every job, every search and what the guard stopped.
- **Savings** draws the cost with and without handing work off.
- **Recall** searches code, notes and past sessions. A hit can go into your prompt with its source, so Claude has no file to open.
- **Usage** shows how you prompt and which settings waste tokens. Ask Claude fixes one.
- **About** links to the repo and the agent setup.

`/amanu-console` opens the pane if you closed it. Both need a Claude Code version with mods. On an older one the rest works the same.

## Turn things off

| Setting | What it turns off |
|---|---|
| `recallFirst` in `/plugin` | Recall in place of Grep |
| `guard` in `/plugin` | The guard |
| `band` and `openPane` in `/plugin` | The bar, and the pane opening by itself |
| `AMANU_NO_STATE=1` | The project brief at session start |
| `AMANU_NO_TAG=1` | The line `Powered by Amanu Intelligence` on commits and pull requests |

One option is off until you turn it on. `chooser` in `/plugin` makes Claude plan and load matching skills before a long, vague or risky request. In my tests it cost 40% to 100% more and I could not show better results yet.

The guard reads shell commands, so it cannot see inside a script that deletes files by itself. Keep your backups. Recall does not read your Read deny rules, so keep secrets in files git ignores.

## More

The [guide](docs/GUIDE.md) covers every command, how recall works, the console, ticket lanes, web and mobile, and updates. Already have some of these skills? Run `/amanu-intelligence:dedupe`.

## Contributing

Fork it and bend it to your workflow. Run `./test.sh` before a pull request. CI runs the same checks on Python 3.10 to 3.13. House style is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Built on [Graphify](https://github.com/Graphify-Labs/graphify), [ponytail](https://github.com/DietrichGebert/ponytail) and [TRIP](https://github.com/PiLastDigit/TRIP-workflow). A copy of ponytail's `AGENTS.md` ships in `amanu/vendor/` with its license. Details are in [docs/EXTERNAL-TOOLS.md](docs/EXTERNAL-TOOLS.md).

## Launch film

Made in code with [Remotion](https://www.remotion.dev). Sound effects come from [earshot](https://github.com/Leonxlnx/earshot) and the voice from [OmniVoice](https://huggingface.co/k2-fsa/OmniVoice). The project lives in [video/](video/). Remotion has its own license, so read it before you render at a company.

<!-- launch-film-player: replace the link below with the GitHub upload link to show an inline player -->
[Watch the film](assets/launch.mp4)

## License

MIT. See [LICENSE](LICENSE).
