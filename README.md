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
  <a href="#does-it-help">Does it help</a> ·
  <a href="#before-you-install">Before you install</a> ·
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

You keep prompting the way you do now. The plugin itself runs on your machine.

## Does it help

On 55 coding tasks it had never seen, a run cost **22% less** and took **25% less time** than plain Claude Code. It solved 105 of 110 against 103, which is a tie. On 50 real GitHub issues from SWE-bench it tied on both cost and tasks solved.

So install it to spend less, not to solve harder problems. These are my own tests of 1.8.0 on Haiku. The search has not changed since. The full tables, the other plugins I ran, what did not work and every raw run are in [bench/](bench/README.md).

The quickest test is your own project. `/amanu-intelligence:start` shows what a search costs there next to grep.

## Before you install

The questions people and their agents ask first.

| | |
|---|---|
| **Will cheaper models hurt the work?** | Your main chat keeps the model you picked. Only helpers move, Haiku for finding things and Sonnet for edits from a plan. Set `AMANU_NO_TUNE=1` before the first session and your default for other subagents stays as it is. |
| **What does it hook into?** | It sees each tool call, so the guard can stop a risky one and grep can be answered from the index. Both have a switch below. |
| **What leaves my machine?** | Nothing by default. The index is a SQLite file in `.amanu/` that git ignores. It only calls out if you set `AMANU_EMBED_URL` to an embedding server you run. |
| **Does it touch my commits?** | Yes. It asks Claude to end commits and pull requests with a `Powered by Amanu Intelligence` line. Set `AMANU_NO_TAG=1` to stop that. Do this first if your company has rules for them. |
| **Whose skills are these?** | 282 of the 303 come from [ECC](https://github.com/affaan-m/ECC) and 6 from ponytail, credited in the [notices](skills/THIRD_PARTY_NOTICES.md). The search, the guard, the bar and the pane are written here. |
| **How big can the project be?** | The project brief turns itself off above 50,000 tracked files. Search has no such limit, but I have not tested it on a repo that large. |
| **How do I remove it?** | `claude plugin uninstall amanu-intelligence@amanu-intelligence`. The settings backup is in `~/.claude/backups/`. |

It fits best if you pay by usage, work in one or a few repos and want fewer tokens spent on searching.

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
