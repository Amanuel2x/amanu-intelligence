<!-- amanu-ascii-logo -->
<p align="center">
  <a href="assets/launch.mp4"><img src="assets/launch.gif" width="720" alt="A question goes to recall and the answer comes back in a fraction of the context that grep and read would use."></a><br>
  <sub><a href="assets/launch.mp4">Watch the 72 second launch film</a></sub>
</p>

<h1 align="center">Amanu Intelligence</h1>

<p align="center"><em>Development and maintenance. One loop.</em></p>

<p align="center">A Claude Code workflow layer for any development work, not only code. Software, design, video, writing, marketing, research and ops.</p>

<p align="center">
  <a href="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml"><img src="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-f0a63a?style=flat-square&labelColor=141414" alt="MIT License">
  <img src="https://img.shields.io/badge/built%20for-Claude%20Code-8aa4c8?style=flat-square&labelColor=141414" alt="Built for Claude Code">
  <img src="https://img.shields.io/badge/python-3.10%2B-f0a63a?style=flat-square&labelColor=141414&logo=python&logoColor=white" alt="Python 3.10+">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#where-it-runs">Where it runs</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="#whats-inside">What's inside</a> ·
  <a href="#the-stack">Stack</a> ·
  <a href="docs/GUIDE.md">Guide</a> ·
  <a href="#launch-film">Film</a>
</p>

---

## What's new in 1.5

- Claude can call recall directly, with no skill to load and no shell. The answer includes the matching source, so it often has no file left to open.
- Each search shows up the moment it starts, with the words Claude looked for. When it ends you see how much it found.
- The bar and every tab show your savings and the goal you are working on.
- Your savings come up right away, from the last figure for that project.

From 1.4

- The pane leads with how many tokens stayed out of your main chat, and how full Claude's context is with and without handoffs.
- Below that is a live view. It shows each job Claude hands off, the model that got it, and every recall search as it happens. Click a row for more.
- The bar and pane now look like the console.

From 1.3

- A bar above the prompt shows what cheaper models saved you in this project. Click Open and a pane comes up beside the chat with the full breakdown and recall search.
- `scripts/savings.py` prints the same numbers in your terminal.

From 1.2, recall takes a few wordings of your question in one call and returns one answer.

From 1.1, one install brings the full skill library, `start` shows what you get on your own project, and `dedupe` finds skills you have twice.

## Install

```bash
claude plugin marketplace add Amanuel2x/amanu-intelligence && claude plugin install amanu-intelligence@amanu-intelligence
```

Then type `/amanu-intelligence:start`.

The script is optional. It adds frontend-design too. Add `--full` for extras that are not bundled, or `--dry-run` to see what it would do first.

```bash
git clone https://github.com/Amanuel2x/amanu-intelligence && bash amanu-intelligence/setup.sh
```

You can also paste [SETUP_PROMPT.md](SETUP_PROMPT.md) into a new session and let Claude set it up. It asks before it changes a setting.

## What it does

- **Routes.** For code or any other work, your prompt becomes a five-line task card. Finding and reading goes to Haiku. Edits from a plan go to Sonnet. Your main model keeps the thinking.
- **Remembers.** Recall indexes your notes, session logs and code. The agent asks it first and gets back a few cited lines.
- **Audits.** It reads how you use Claude Code, on your machine, and tells you which settings waste tokens.
- **Maintains.** A Sentry error becomes a pull request while you sleep. It never merges and never deploys.

## Where it runs

It is an add-on to Claude Code. You keep prompting the way you do now and the plugin works inside the session.

| Where | What you do | Console |
|---|---|---|
| Terminal | Prompt as usual. Slash commands are there if you want them. | Opens in your browser |
| Desktop app | Same | Opens in the side panel |
| Web and mobile | See the note below | Not available. Ask for recall or audit and you get text. |

The slash commands are `/amanu-intelligence:start`, `:skill-chooser`, `:recall`, `:audit`, `:dedupe` and `:console`.

**First run.** The first session after install sets `CLAUDE_CODE_SUBAGENT_MODEL=sonnet` in `~/.claude/settings.json`, so subagents stop inheriting your top model. It only does this when the value is not set yet. It backs the file up first and tells you what it did. Set `AMANU_NO_TUNE=1` before that session to skip it. Everything else in the tune-up goes through `/amanu-intelligence:audit`, which asks before it changes anything.

**Web and mobile.** Those sessions run in the cloud, and the Claude Code docs say cloud sessions do not add the plugin marketplaces a repo lists. Skills inside a repo do carry over. To get the chooser there, copy it into the repo you work on and commit it. This path has not been tested yet.

```bash
mkdir -p .claude/skills && cp -R path/to/amanu-intelligence/skills/skill-chooser .claude/skills/
```

## Benchmarks

Every number here comes from a script in this repo. Run it on your own project and check.

```bash
python3 scripts/bench.py
```

It asks eight questions about this repo and measures how much text lands in the agent's context for each way of finding the answer.

| How the agent looks it up | Tokens per lookup | What comes back |
|---|---|---|
| `recall` | 262 | Five ranked hits with file, line and heading |
| One well-aimed `grep` | 1,516 | Raw matching lines, unranked |
| `grep`, then read the top three files | 7,771 | Everything in those files |

Reading files after a grep costs 30 times more context than asking recall. A recall query takes 3 to 9 ms inside Python, or about 50 ms from the command line. The file that holds the answer was in recall's top five for 7 of the 8 questions.

A few more measured numbers.

| Thing | Cost |
|---|---|
| Prompt hook, on every prompt | 15 ms, no model call |
| Chooser skill | About 2,000 tokens, loaded only when a task needs it |
| Recall index for this repo | 580 KB for 100 files |
| Console | One file, zero outside requests |
| Project brief at session start | About 234 tokens, 79 ms |
| Refresh after a commit or merge | 87 ms, in the background |
| Full index of this repo | 139 ms for 601 files |
| Hook on each shell command | 18 ms |
| Skill listing, each session | About 2,200 tokens for 27 skills. The other 276 load on demand |

The last four come from `python3 scripts/bench.py --state`.

The eight-question and 40-question figures are from version 1.3.0 and the rest from 1.1.0. They move as the repo changes. The launch film shows the figure from 1.0.0.

On 40 questions about this repo, recall put the right file in its top five for 28. Grep for the rarest keyword had it in the five files with the most matches for 21. With two extra wordings in the same call, written by a small model that saw only the question, recall got to 36 at about the same answer size. The test is small, one repo and 40 questions.

```bash
python3 scripts/bench.py --questions scripts/bench-questions.json --rephrased scripts/bench-rephrasings.json
```

What this does not prove. No model runs in the benchmark, so it measures context size and speed, not answer quality. Tokens are estimated at four characters each. It has not been run against other memory or routing plugins.

### Routing savings

The Savings tab draws this as two lines, before and after, from the session logs you already have. Before is the same tokens priced at your main model. It is a price comparison and not a second run.

```bash
python3 scripts/savings.py
```

This reads the session logs already on your machine. It prices every subagent reply at the model that ran it, then again at the main model you had on. The gap is what you saved. When a subagent ran on a pricier model, that counts against the total.

Building this repo, subagent work cost 69% less over 30 days, and the whole bill was about 39% lower. Yours depends on how much you hand to subagents. If you hand off little, you save little.

It is an estimate. It uses API list prices and assumes the main model would have used the same tokens. It counts every subagent, including ones from other plugins. On a subscription, read it as usage and not as money back. Add `--all` to cover every project.

## What's inside

| Piece | What it does |
|---|---|
| `start` | A one minute report on your project. Brief, recall against grep, settings to change. |
| `skill-chooser` | One turn to route. Task card, three skills at most, cheapest capable model. |
| `scout` and `builder` | A Haiku finder and a Sonnet implementer. |
| `recall` | Local search over notes, sessions and code. Ask it before you grep. |
| Project state | A short brief of the repo at session start. It refreshes itself after a commit, merge, pull or push. |
| `gc` | Cleans the index, sums up old session logs and lists duplicate notes and dead links. It asks before it touches your files. |
| Bundled skills | All 303 of them, the full skill library including ECC and ponytail. Credits are in [skills/THIRD_PARTY_NOTICES.md](skills/THIRD_PARTY_NOTICES.md). |
| `dedupe` | Finds skills you also have elsewhere. It can turn off a plugin this one fully covers, and asks first. |
| `audit` | Shows which of your settings waste tokens. Nothing leaves your machine. |
| Bar and pane | What Claude is doing right now, what you saved, and recall search, beside the chat. |
| `savings.py` | What cheaper models saved you, from your own logs. |
| `console` | A local GUI for recall, usage and the stack. |
| Prompt hook | Reminds Claude to route real tasks. Stays quiet on "ok" and "ship it". |
| Fix agent | Sentry alert in, pull request out. Setup is in [persistent/sentry-agent](persistent/sentry-agent/README.md). |
| `amanu` and `amanu-watcher` | The ticket lanes. See the [guide](docs/GUIDE.md). |

### Project state

Every session starts with a brief of what the repo holds. Layout, stack, recent commits, the files that change most and the latest notes. It is built from the index with no model call and capped at 1,500 characters.

It only writes inside `.amanu/` and adds one line to your local git exclude file. Your project files, your `.gitignore` and your git hooks are left alone. Set `AMANU_NO_STATE=1` to turn it off.

### Recall

```bash
python3 amanu/recall.py query "what did we decide about retries"
```

Inside Claude Code, Claude gets the same search as a tool. It returns the ranked hits and up to 24 lines of source for each of the top three symbols. Add `--source` to get that in the terminal.

In a small test on this repo, Haiku answered four lookup questions with 1.4 and with this version. When recall held the answer, two of the four, it took one search in place of three or four steps and finished about 20% sooner. The other two took as long as before.

It runs on SQLite full-text search with the Python standard library, so there is nothing to install. Links in your notes become edges, so a note leads to the code it talks about. For an exact regex, `recall.py exact -- 'pattern'` lists every match by file and line. Inside Claude Code the main chat uses that and has no Grep tool. A grep sent through the shell gets the same answer when it is a single search of your project. Greps inside longer scripts, in other folders or over files git ignores still run as written. Set `recallFirst` to false to get Grep back. Recall does not read Claude's Read deny rules, so keep secrets in files git ignores.

Set `AMANU_EMBED_URL` to an Ollama-compatible endpoint and recall adds semantic matches. That path is optional and has not been tested against a live model yet.

### Console

```bash
python3 scripts/console.py
```

It serves on `127.0.0.1` only and makes no outside requests. Edit the four colors at the top of `assets/avatar.svg` to make the About page yours.

### Bar and pane

The pane has three tabs. Live follows your session as Claude works. It counts what subagents read, takes off the report they sent back, and shows the rest as tokens kept out of your chat. The figure without handoffs is an estimate, since it assumes your main model would have read the same things. Jobs handed off and Recall searches cover the last 30 days in this project. Click either one to see the list. Savings shows what cheaper models saved you. Recall searches your project, and a hit can go straight into your prompt. Add to prompt sends the whole function or section along, read when you press send, so Claude has no file to open. It suggests names while you type, keeps your recent searches for this project on your machine, and can stick to code, notes or sessions. Use the arrow keys, Enter and Escape. The desktop app does not pass Escape to plugins, so there it does what the app decides.

The bar shows one line above the prompt with your savings and your current goal. The goal is your last full request, or the one you set with `/goal`. While Claude searches or a subagent works, the bar shows that instead. A line moves across the bar and every tab, fast while Claude works and slow while it waits. It holds still if your system asks for less motion. Open brings up the pane and Hide puts the bar away for the session. `/amanu-console` brings both back.

The pane opens on its own when a session starts and the window is wide enough. You can turn off either one in the plugin's options under `/plugin`. Both need a Claude Code version that supports mods. On an older one the rest of the plugin works the same.

### Powered-by tag

Commits and pull requests from a session with this plugin end with one line. Set `AMANU_NO_TAG=1` to turn it off.

```
Powered by Amanu Intelligence inside Claude Code
```

### Guard

Claude has to look before it breaks something. The guard refuses a recursive delete until that folder has been listed, a git command that discards work until it has checked git since the last edit, and a dropped table until it has read that table. The first edit to a code file waits for a search that reaches it. It checks what Claude ran. Asking again does not get past it.

Deleting the whole project, its `.git`, your home folder or a system folder is always refused.

It reads shell commands, so a script that deletes files on its own is not caught. Neither is a file changed through the shell. When a command does not show what it will delete, Claude is stopped once and asked to explain. Keep your backups. Set `guard` to false to turn it off.

## The stack

| Plugin | Profile | What it adds | License |
|---|---|---|---|
| amanu-intelligence | core | Everything above, with the ECC and ponytail skills | MIT |
| frontend-design | core | Design direction for UI work | Apache-2.0 |
| [ruflo](https://github.com/Amanuel2x/ruflo) | optional | Cost tracking | MIT |
| vercel | optional | Vercel platform skills | Apache-2.0 |

ECC and ponytail skills are bundled, so `--full` only adds what is not. Their hooks and agents stay in their own plugins. Everything written here is MIT. ruflo installs from a fork under this account. The two Apache-2.0 plugins come from the official marketplace and keep their own license. Set `AMANU_OWNER` to install from your own forks.

## Ticket lanes

Amanu Intelligence also runs as a launcher outside the plugin. It routes tickets into an autonomous lane, where one ticket becomes one pull request, or a human lane, where research comes first and you approve the plan. It works with Claude Code or Cursor, on your machine, a remote box or CI. The [guide](docs/GUIDE.md) has all of it.

## Contributing

Fork it and bend it to your workflow. Run `./test.sh` before a pull request. CI runs the same checks on Python 3.10 to 3.13. House style is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Built on [Graphify](https://github.com/Graphify-Labs/graphify), [ponytail](https://github.com/DietrichGebert/ponytail) and [TRIP](https://github.com/PiLastDigit/TRIP-workflow). A copy of ponytail's `AGENTS.md` ships in `amanu/vendor/` with its license. Details are in [docs/EXTERNAL-TOOLS.md](docs/EXTERNAL-TOOLS.md).

## Launch film

Made in code with [Remotion](https://www.remotion.dev). Sound effects come from [earshot](https://github.com/Leonxlnx/earshot) and the voice from [OmniVoice](https://huggingface.co/k2-fsa/OmniVoice). The project lives in [video/](video/). Remotion has its own license, so read it before you render at a company.

<!-- launch-film-player: replace the link below with the GitHub upload link to show an inline player -->
[Watch the film](assets/launch.mp4)

## Updates

Auto-update is off by default for plugins like this one. Turn it on once and new versions arrive on their own.

1. Type `/plugin` in Claude Code.
2. Open Marketplaces and select `amanu-intelligence`.
3. Turn on auto-update.

Claude Code checks a few minutes into a session. Run `/reload-plugins` to load a new version without a restart. To update by hand, run these.

```bash
claude plugin marketplace update amanu-intelligence
```

```bash
claude plugin update amanu-intelligence@amanu-intelligence
```

## License

MIT. See [LICENSE](LICENSE).
