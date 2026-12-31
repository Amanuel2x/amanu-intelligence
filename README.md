<!-- amanu-ascii-logo -->
<p align="center">
  <a href="assets/launch.mp4"><img src="assets/launch.gif" width="720" alt="A question goes to recall and the answer comes back in a fraction of the context that grep and read would use."></a><br>
  <sub><a href="assets/launch.mp4">Watch the 72 second launch film</a></sub>
</p>

<h1 align="center">Amanu Intelligence</h1>

<p align="center"><em>Development and maintenance. One loop.</em></p>

<p align="center">A Claude Code plugin that gets the same fixes for less, and makes Claude look before it deletes.</p>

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

It doesn't edit your settings or your project files. Want your Claude to look it over first? Paste the [setup prompt](SETUP_PROMPT.md). It checks the code, tells you what it found and asks before it installs.

## What you get

| | |
|---|---|
| **Working rules** | A few lines at the start of a session. Search once, fix the cause with a small change, run the tests that cover it and stop. This is where the saving comes from. |
| **Helpers on cheaper models** | It adds a finder on Haiku and a builder on Sonnet. Your main chat keeps your model. |
| **A guard** | Claude has to look at a folder before it deletes it, and check git before it throws work away. Deleting the whole project or your home folder is always refused. |
| **A next step** | The bar above the prompt watches the work. Changed files with no test run get a Test it button. A failed run gets Fix it. |
| **A second opinion** | Off by default. A stronger model reads each finished change and can take over once if it finds a problem. |
| **Skills on demand** | 303 skills ship with it. Only a few are listed, so the rest cost nothing until one is used. |
| **An agent for errors** | A Sentry error becomes a pull request for you to review. It never merges or deploys. [Setup](persistent/sentry-agent/README.md). |

You keep prompting the way you do now. The plugin itself runs on your machine.

## Does it help

It makes the same work cheaper. It does not make Claude solve harder problems.

I ran 134 real GitHub issues from SWE-bench Verified, in Django and SymPy, that no version of the plugin had seen. Each setup got one try at each issue.

| | Solved | Cost per solved issue |
|---|---|---|
| Haiku with the working rules only | 107 of 134 | **$0.009** |
| Haiku with no plugin | 110 of 134 | $0.012 |
| Haiku with recall only | 110 of 134 | $0.014 |
| Haiku with everything on, checked by Sonnet | 114 of 134 | $0.051 |
| Sonnet with no plugin | 119 of 134 | $0.146 |

The rules cut the cost per solved issue by 26%, with a likely range of 17% to 35%. The number solved is a tie. On 60 other issues, 2.0 as you install it also cost 26% less than no plugin, likely between 14% and 37%, and both solved 50.

What did not work out is in there too. Recall cost more and solved no more, so it is off. The Sonnet check costs about four times plain Haiku and the extra fixes could be luck, so it is off as well. It was 65% cheaper than running Sonnet, but I can't say it is as good.

These are my own tests, on small fixes in two Python projects. The full tables and every run are in [bench/](bench/README.md).

## Before you install

The questions people and their agents ask first.

| | |
|---|---|
| **Can it mess up my setup?** | It never edits your settings on its own. In a git project it keeps an index in `.amanu/` and adds one line to `.git/info/exclude` so git ignores it. Your files, your `.gitignore` and your git hooks stay as they are. |
| **Will cheaper models hurt the work?** | Your main chat keeps the model you picked. The helpers it adds name their own model, and your other agents run on what they ran on before. |
| **What does it hook into?** | It sees each tool call so the guard can stop a risky one. It also adds the rules and a short project brief at the start of a session. |
| **What leaves my machine?** | Nothing by default. The index is a local SQLite file. It also reads Claude Code's own logs on your machine to count what you spent and saved, and those counts stay there. If you turn on `check` or press the button for it, the change goes to another Claude model through your own account. If you set `AMANU_EMBED_URL`, search text goes to the embedding server you run. |
| **Does it touch my commits?** | No. If you want to share it, set `AMANU_TAG=1` and Claude ends commits and pull requests with a `Powered by Amanu Intelligence` line. |
| **Whose skills are these?** | 282 of the 303 come from [ECC](https://github.com/affaan-m/ECC) and 6 from ponytail, credited in the [notices](skills/THIRD_PARTY_NOTICES.md). The search, the guard, the bar and the pane are written here. |
| **How big can the project be?** | The project brief turns itself off above 50,000 tracked files. Search has no such limit, but I have not tested it on a repo that large. |
| **How do I remove it?** | `claude plugin uninstall amanu-intelligence@amanu-intelligence`. It leaves small files behind. Delete `.amanu/` in your projects, its line in `.git/info/exclude` and `~/.claude/amanu-intelligence/` to clear them. |

It fits best if you pay by usage or keep hitting your limits. If you only care about getting the hardest problems solved, a bigger model does more for you than this will.

## The bar and the pane

The bar sits above your prompt. It shows what cheaper models saved you, what Claude is running, and one button for the next thing worth doing. Press it and it is done. Nothing to type.

| When | The button |
|---|---|
| You open a project | Where did I leave off? |
| Files changed and no test has run | Test it |
| The last test run failed | Fix it |
| The context is 70% full | Compact |
| Files changed and tests passed | Review it, or let the next model up check it on Haiku and Sonnet |

Open brings up the pane beside the chat.

- **Live** follows the session. The next step, the files that changed, every job, every search and what the guard stopped.
- **Savings** draws the cost with and without handing work off.
- **Recall** lets you search code, notes and past sessions. A hit can go into your prompt with its source, so Claude has no file to open.
- **Usage** shows how you prompt and which settings waste tokens. Ask Claude fixes one.
- **About** links to the repo and the agent setup.

`/amanu-console` opens the pane if you closed it. Both need a Claude Code version with mods. On an older one the rest works the same.

## Turn things off

| Setting | What it turns off |
|---|---|
| `guard` in `/plugin` | The guard |
| `band` and `openPane` in `/plugin` | The bar, and the pane opening by itself |
| `AMANU_NO_STATE=1` | The project brief at session start |
| `AMANU_NO_RULES=1` | The working rules, and the saving with them |

Three options are off until you turn them on in `/plugin`.

| Option | What it does | Why it is off |
|---|---|---|
| `recallFirst` | Claude searches with recall and has no Grep in the main chat | It cost 15% more on small fixes and solved no more. It may suit a big project, which I have not tested. |
| `check` | The next model up reads each finished change. If it rejects one, it takes over once. Your version is kept in `.amanu/patches/`. | It costs money on every change. It passed 10 of 20 wrong fixes and rejected 15 good ones, so read what it says. |
| `chooser` | Claude plans and loads matching skills before a long, vague or risky request | It cost 40% to 100% more and I could not show better results. |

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
