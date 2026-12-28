<!-- amanu-ascii-logo -->
<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Amanu Intelligence. A prompt flows into the skill chooser, which routes work to a Haiku scout, a Sonnet builder, or the main thread.">
</p>

<p align="center">
  <a href="assets/launch.mp4"><img src="assets/launch.gif" width="720" alt="A prompt becomes a task card, then routes down three wires to a scout, a builder, or the main thread."></a><br>
  <sub><a href="assets/launch.mp4">Watch the 70 second launch film</a></sub>
</p>

<h1 align="center">Amanu Intelligence</h1>

<p align="center"><em>Development and maintenance. One loop.</em></p>

<p align="center"><b>A repository-agnostic hybrid dev loop.</b> Point it at any repo and it routes tickets into an <b>autonomous lane</b> (headless agents, one ticket → one PR) or a <b>human-in-the-loop lane</b> (research → your approval → gated build). Runs on <b>Claude Code</b> or <b>Cursor</b>, locally or in any <b>remote environment</b>.</p>

<p align="center">
  <a href="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml"><img src="https://github.com/Amanuel2x/amanu-intelligence/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-5eead4?style=flat-square&labelColor=0b1020" alt="MIT License">
  <img src="https://img.shields.io/badge/runtime-Claude%20Code%20%7C%20Cursor-a78bfa?style=flat-square&labelColor=0b1020" alt="Runtimes">
  <img src="https://img.shields.io/badge/env-local%20%7C%20remote%20%7C%20CI-5eead4?style=flat-square&labelColor=0b1020" alt="Environments">
  <img src="https://img.shields.io/badge/python-3.10%2B-fbbf24?style=flat-square&labelColor=0b1020&logo=python&logoColor=white" alt="Python 3.10+">
  <img src="https://img.shields.io/badge/PRs-welcome-a78bfa?style=flat-square&labelColor=0b1020" alt="PRs welcome">
</p>

<p align="center">
  <a href="#-claude-code-plugin">Plugin</a> ·
  <a href="#-recall">Recall</a> ·
  <a href="#-console">Console</a> ·
  <a href="#-persistent-fix-agent">Fix agent</a> ·
  <a href="#-quickstart">Quickstart</a> ·
  <a href="#-the-modes">Modes</a> ·
  <a href="#-switching-runtimes-cursor--claude-code">Switch runtime</a> ·
  <a href="#-command-reference">Commands</a> ·
  <a href="#-the-two-lanes">Lanes</a> ·
  <a href="#-configure-it-around-anything">Configure</a> ·
  <a href="docs/EXTERNAL-TOOLS.md">How it works</a>
</p>

---

## ✦ Claude Code plugin

The repo is also a Claude Code plugin. It adds a routing turn in front of everyday prompts, so small work stays cheap and big work gets structure.

```bash
claude plugin marketplace add Amanuel2x/amanu-intelligence
```

```bash
claude plugin install amanu-intelligence@amanu-intelligence
```

| Piece | What it does |
|---|---|
| `skill-chooser` skill | Turns a prompt into a five-line task card with a real "done when" check, picks at most three skills, and sends grunt work to cheaper models. |
| `scout` and `builder` agents | A Haiku finder and a Sonnet implementer, so the main model only does the thinking. |
| Prompt hook | Reminds Claude to route real tasks. Stays silent on "ok", "yes", and "ship it". |
| `audit` skill | Reads your local usage and shows which settings waste tokens. Nothing leaves your machine. |
| `recall` skill | Queries the local notes, sessions and code index before any grep sweep. |
| `console` skill | Opens the local GUI. |
| `amanu` and `amanu-watcher` skills | The research stage and the autonomous lane described below. |

Every turn, Claude re-reads the whole conversation, so cost is turns multiplied by context size. The chooser keeps both small. It never switches model mid-task because that throws away the prompt cache. It loads a skill only when its step arrives. It asks the code graph before it greps. It trims test and log output before it reaches context.

## ✦ One-command setup

```bash
git clone https://github.com/Amanuel2x/amanu-intelligence && bash amanu-intelligence/setup.sh
```

Add `--full` for the whole stack, `--tune` to default subagents to Sonnet, or `--dry-run` to see what it would do first.

Prefer to let Claude do it? Paste the prompt in [SETUP_PROMPT.md](SETUP_PROMPT.md) into a new session. It installs, audits your usage, and asks before it changes any setting.

## ✦ The stack

Every plugin is installed from a fork under this account, so the versions your friends get are the ones tested here.

| Plugin | Profile | What it adds | Source | License |
|---|---|---|---|---|
| amanu-intelligence | core | Chooser, scout and builder agents, prompt hook, audit, research stage, watcher | this repo | MIT |
| ponytail | core | Smallest working diff, no over-building | [fork](https://github.com/Amanuel2x/ponytail) of DietrichGebert/ponytail | MIT |
| frontend-design | core | Design direction for UI work | official marketplace | Apache-2.0 |
| ecc | full | Planning, TDD, review agents, verification | [fork](https://github.com/Amanuel2x/ECC) of affaan-m/ECC | MIT |
| ruflo-core, ruflo-cost-tracker | full | Cost tracking and reports | [fork](https://github.com/Amanuel2x/ruflo) of ruvnet/ruflo | MIT |
| vercel | full | Vercel platform skills | official marketplace | Apache-2.0 |

Everything written in this repo is MIT. The two Apache-2.0 plugins keep their own license, which is just as permissive for use and forking. They install from the official marketplace that ships with Claude Code. A [fork](https://github.com/Amanuel2x/claude-plugins-official) is kept as a backup.

To install from your own forks, set `AMANU_OWNER` before running `setup.sh`.

## ✦ Recall

A local index of your project's notes, session logs and code symbols, with the links between them. Think of a notes graph and a code graph sharing one search box. The agent asks it before it greps, and gets back a few cited lines in place of whole files.

```bash
python3 amanu/recall.py query "what did we decide about retries"
```

```
docs/adr/003-retries.md:12 [note] Decision — retry with backoff, capped at five attempts
  ↔ linked: src/webhooks/sender.py, .sessions/2026-11-02.md
```

- **Fast.** SQLite full-text search with BM25 ranking. A query on this repo takes about 50 ms.
- **Small.** Output is capped at 1,200 characters by default, so a lookup costs a few hundred tokens.
- **Linked.** `[[wikilinks]]`, markdown links and file paths mentioned in notes become edges, so a note leads to the code it talks about.
- **Zero setup.** Python standard library only. The index lives in `.amanu/recall.db` and refreshes itself.
- **Optional small model.** Set `AMANU_EMBED_URL` to an Ollama-compatible embeddings endpoint and recall blends semantic matches with keyword matches. Without it, recall is keyword only.

Grep is still the right tool for an exact regex or a string that is not a word. Recall is for "where is it" and "what did we decide".

## ✦ Console

A local GUI for all of it. Search recall, see your usage numbers, check the stack, and find the About page.

```bash
python3 scripts/console.py
```

It serves on `127.0.0.1` only, reads local files, and makes no outside requests. Inside Claude Code, run `/amanu-intelligence:console`.

The avatar on the About page is `assets/avatar.svg`. Edit the four colors at the top of that file to make it yours.

## ✦ Powered-by tag

When an agent ships work from a session with this plugin, it ends the commit message or pull request description with one line.

```
Powered by Amanu Intelligence inside Claude Code
```

The name after "inside" is whichever agent did the coding. To turn it off, set `AMANU_NO_TAG=1` in your environment.

## ✦ Persistent fix agent

An always-on agent that turns a production error into a pull request. A Sentry alert hits a small Cloudflare Worker, which starts a GitHub workflow that runs Claude on a read-only checkout and opens a PR for review. It never merges and never deploys. Setup is in [persistent/sentry-agent](persistent/sentry-agent/README.md).

## ✦ Launch film

[assets/launch.mp4](assets/launch.mp4) is a 70 second film made in code with [Remotion](https://www.remotion.dev). Its sound effects were rendered in code with [earshot](https://github.com/Leonxlnx/earshot), which is MIT licensed. The seven voice lines were made on a laptop with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an Apache-2.0 speech model. The project, the script, the cue sheet and the voice lines live in [video/](video/), so you can change a line and render it again. Remotion has its own license, so read it before you render at a company.

## ✦ What is Amanu Intelligence?

Modern coding agents are powerful but unstructured — you point one at a task and hope. Amanu Intelligence is the **structure around the agent**: it decides *which* work goes fully autonomous vs. which needs you in the loop, gives each path the right tools, and keeps a live map of your codebase so decisions are grounded in what the change actually touches.

It composes five proven pieces (a code-graph, a lazy-coding ruleset, an unattended watcher, a human-gated flow, and your choice of models) into **one loop**, and adds the two things none of them provide on their own: a **router** (which lane?) and a **research stage** (what's the blast radius, and what pattern fits?).

```mermaid
flowchart LR
    T([📥 ticket]) --> R{ROUTER<br/>by label}

    R -->|auto| A[AUTONOMOUS lane]:::auto
    R -->|hitl / unlabeled| S[RESEARCH stage<br/>blast radius + pattern]:::hitl

    A --> W[watcher →<br/>headless agent]:::auto
    W --> PR([✅ one PR → exit]):::done

    S --> ADR[draft ADR<br/>cited pattern]:::hitl
    ADR --> H((👤 you<br/>approve / edit)):::gate
    H --> B[plan → implement<br/>→ release]:::hitl
    B --> PR2([✅ PR — gated]):::done

    S -. no pattern needed .-> R

    classDef auto fill:#dcfce7,stroke:#16a34a,color:#14532d;
    classDef hitl fill:#fef9c3,stroke:#ca8a04,color:#713f12;
    classDef gate fill:#ede9fe,stroke:#7c3aed,color:#4c1d95,font-weight:bold;
    classDef done fill:#e0f2fe,stroke:#0284c7,color:#075985;
    linkStyle default stroke-width:2px;
```

**One safety invariant:** the router only ever *downgrades* (the dotted arrow — research can send a small change back to the `auto` lane). An unlabeled ticket never lands in the autonomous lane unattended; it goes through research first. Nothing ever escalates the other way.

---

## ⚡ Quickstart

**Local (personal machine):**

```bash
git clone https://github.com/Amanuel2x/amanu-intelligence.git ~/amanu && cd ~/amanu
./install.sh                    # Claude Code (default)
#   or:  ./install.sh --runtime cursor

cd /path/to/your/project
amanu --bootstrap               # build the graph, hooks, vendor ponytail, write config
amanu --assign                  # route open tickets into lanes
```

**Remote (container / cloud VM / CI) — one command from a bare box:**

```bash
curl -fsSL https://raw.githubusercontent.com/Amanuel2x/amanu-intelligence/master/remote-bootstrap.sh | bash
```

This goes from *nothing installed* to a working `amanu` command with **zero interactive prompts** — it fetches `uv` + `graphify`, installs Amanu Intelligence for your runtime, validates auth, and self-checks. Add `--runtime cursor` to target Cursor instead of Claude Code.

**On an SSH box (e.g. EC2) — set up once, then run the autonomous fleet under tmux:**

```bash
# 1. one-time setup on the box
export CURSOR_API_KEY=...  GITHUB_TOKEN=...          # auth (warns, never stored)
curl -fsSL https://raw.githubusercontent.com/Amanuel2x/amanu-intelligence/master/remote-bootstrap.sh \
  | bash -s -- --runtime cursor

cd /path/to/your/repo
amanu --bootstrap                                    # graph + hooks + config (once per repo)

# 2. day-to-day — one-shot commands run and exit, no tmux needed
amanu --assign                                       # route tickets   (read-only)
amanu --self                                         # equipped session
amanu --docs                                         # architecture docs

# 3. the autonomous lane is a long-running loop — keep it alive under tmux,
#    one model per window so maker ≠ checker across model families
tmux new -s amanu
AMANU_RUNTIME=cursor AMANU_MODEL=claude-sonnet-4-6 python3 backend-watcher.py   # coder
# Ctrl-b c →
AMANU_RUNTIME=cursor AMANU_MODEL=gpt-5             python3 quin-watcher.py       # QA (Quin)
# Ctrl-b c →
AMANU_RUNTIME=cursor AMANU_MODEL=gemini-2.5-pro    python3 tessy-watcher.py      # tests (Tessy)
# Ctrl-b d to detach — the fleet keeps running after you log out.
# Reconnect any time:  tmux attach -t amanu
```

> The one-shot commands (`--assign`, `--self`, `--docs`) don't need tmux — they run and exit. Only the **watcher** loop does, since it polls forever; tmux is what keeps it alive across dropped SSH sessions.

That's the whole thing. Everything below is detail.

---

## Concepts in 60 seconds

| Term | Meaning |
|---|---|
| **Runtime** | The coding-agent CLI that actually runs sessions: **Claude Code** (`claude`) or **Cursor** (`cursor-agent`). Amanu Intelligence drives either. |
| **Lane** | Where a ticket goes: **autonomous** (`auto` label, no human) or **HITL** (`hitl`/unlabeled, gated). |
| **Router** | Label → lane. Deterministic, downgrade-only. |
| **Research stage** | For HITL tickets: compute blast radius (Graphify), match an architecture pattern (vendored catalog), emit a draft ADR you approve. |
| **Watcher** | The autonomous lane's engine — polls tickets, launches a headless agent per ticket, one PR, exits, repeats. |
| **Adapter** | The ticket source (GitHub built-in; Jira/Linear/etc. are one small file each). |
| **Agent roster** | Generalist coders + two specialists: **Tessy** (writes/reviews tests) and **Quin** (QA, verifies end-to-end). |

---

## Installation

Amanu Intelligence installs in layers. Pick the depth you need.

### Prerequisites

| Tool | Needed for | Auto-installed? |
|---|---|---|
| `python3` (3.10+) | the engine | no (assumed present) |
| `git` | everything | no |
| `uv` | installs Graphify | **yes** (installer/bootstrap fetch it) |
| `graphify` | the code graph | **yes** |
| `gh` CLI **or** `GITHUB_TOKEN` | GitHub ticket adapter | no |
| `claude` **or** `cursor-agent` | launching agents | no (install per your license) |
| ponytail plugin | lazy-coding discipline | optional (a copy is **bundled** for the autonomous lane) |
| TRIP skills | the HITL lane | optional |

### Local install

```bash
./install.sh                       # Claude Code, global (~/.claude), `amanu` on PATH
./install.sh --runtime cursor      # Cursor (.cursor/ rules + commands + mcp.json)
./install.sh --project /path/repo  # project-scoped instead of global
./install.sh --no-link             # skip the PATH symlink
```

What each install writes:

| | Claude Code | Cursor |
|---|---|---|
| Instructions | `~/.claude/skills/amanu/` | `.cursor/rules/amanu.mdc` (always-apply) |
| Watcher | `~/.claude/skills/amanu-watcher/` | `.cursor/rules/amanu-watcher.mdc` |
| Doc agent | `~/.claude/agents/doc-cartographer.md` | `.cursor/rules/doc-cartographer.mdc` |
| Commands | Claude slash commands | `.cursor/commands/amanu-research.md`, `amanu-docs.md` |
| Graphify MCP | `claude mcp add` | `.cursor/mcp.json` |
| Headless agent | `claude -p --dangerously-skip-permissions` | `cursor-agent -p --force --sandbox disabled` |

### Remote install (bare box → ready)

```bash
# devbox: full setup on a box you'll work on (default)
./remote-bootstrap.sh --mode devbox --runtime cursor

# ci: lean one-shot for a pipeline (no PATH symlink, no menu)
./remote-bootstrap.sh --mode ci --runtime claude --repo owner/name
```

It installs `uv` + `graphify` from scratch, clones/uses the source, installs Amanu Intelligence for the runtime, validates auth env vars (warns, never blocks), runs the self-checks, and in devbox mode bootstraps the current repo.

**Auth on a remote box** (no interactive login) — set what you use:

| Env var | For |
|---|---|
| `GITHUB_TOKEN` | ticket adapter + PRs |
| `ANTHROPIC_API_KEY` | headless `claude` |
| `CURSOR_API_KEY` | headless `cursor-agent` |

Secrets are validated for presence only — never stored or printed.

---

## 🎛 The modes

Amanu Intelligence is intentionally multi-modal. Three independent axes combine into the mode you run:

**Axis 1 — Runtime** (which agent CLI): `claude` · `cursor`
**Axis 2 — Operation** (what you're doing): `assign` · `self` · `docs` · `watcher` · `bootstrap` · `check`
**Axis 3 — Environment** (where): local · remote devbox · CI

### Operation modes

| Mode | Command | What it does | Human? |
|---|---|---|---|
| **Bootstrap** | `amanu --bootstrap` | Per-repo setup: graph, re-index hooks, vendor ponytail, write config, create labels | one-time |
| **Assign (route)** | `amanu --assign` | Read all open tickets, sort them into `auto`/`hitl` lanes. Read-only, launches nothing | no |
| **Assign (research)** | `amanu --assign <id>` | Run the research stage on one HITL ticket → draft ADR or downgrade | reviews ADR |
| **Self** | `amanu --self` | Open an equipped interactive session (graph + rules + MCP loaded) and work it yourself | you drive |
| **Docs** | `amanu --docs [focus]` | Generate `docs/ARCHITECTURE.md` with Mermaid diagrams from the graph | no |
| **Watcher** | `python3 <name>-watcher.py` | The autonomous lane: poll `auto` tickets, one headless agent per ticket → PR → exit | no |
| **Check** | `amanu --check` | Report the active runtime + run all engine self-checks | no |

### Environment modes

| Environment | Entry | Notes |
|---|---|---|
| **Local interactive** | `amanu <cmd>` | Full experience; the `amanu` command on your PATH. |
| **Remote devbox** | `remote-bootstrap.sh --mode devbox` | Persistent cloud box; leaves you a working `amanu`. |
| **CI / pipeline** | `remote-bootstrap.sh --mode ci` + [`amanu.yml`](.github/workflows/amanu.yml) | Non-interactive, ephemeral, secrets-based auth. No TTY needed — the launcher detects a non-interactive shell and never blocks on a prompt. |

### Putting the axes together — examples

```bash
# Personal, Claude, route tickets:
amanu --assign

# Work, Cursor, research one big ticket with GPT-5 doing the thinking:
AMANU_RUNTIME=cursor AMANU_MODEL=gpt-5 amanu --assign 142

# Remote dev box, Cursor, full setup then document the repo:
./remote-bootstrap.sh --mode devbox --runtime cursor && amanu --docs

# CI, Claude, hourly triage (via the bundled workflow):
#   .github/workflows/amanu.yml  — copy, add secrets, done.

# Autonomous lane at work with a QA agent on GPT and a coder on Claude:
AMANU_RUNTIME=cursor AMANU_MODEL=claude-sonnet-4-6 python3 backend-watcher.py &
AMANU_RUNTIME=cursor AMANU_MODEL=gpt-5             python3 quin-watcher.py &
```

---

## 🔄 Switching runtimes (Cursor ⇄ Claude Code)

Amanu Intelligence's engine is plain Python/shell — it doesn't care which runtime drives it. Switching is a one-word change, at three possible levels (most specific wins):

**1. Per invocation (env var) — instant, no reinstall:**

```bash
AMANU_RUNTIME=cursor amanu --assign     # this run uses Cursor
AMANU_RUNTIME=claude amanu --assign     # this run uses Claude Code
```

**2. Per repo (config) — sticks for that project:**

```jsonc
// amanu.config.json
{ "adapter": "github", "labels": { "auto": "auto", "hitl": "hitl" }, "runtime": "cursor" }
```

**3. Per machine (install) — writes the runtime's native config layout:**

```bash
./install.sh --runtime cursor    # installs .cursor/ rules+commands+mcp
./install.sh --runtime claude    # installs ~/.claude skills+agents
```

If you set nothing, Amanu Intelligence auto-detects: it uses whichever CLI is on your PATH (`cursor-agent` or `claude`), defaulting to `claude`.

**The point:** the **same repo** can be worked with Claude at home and Cursor at work. The graph, the pattern catalog, the ADRs, the config — all shared. Only the agent that runs the session changes.

### Runtime & model resolution

Amanu Intelligence resolves **which agent runs** from what's actually on the machine — you don't have to configure it:

- **Runtime:** explicit `AMANU_RUNTIME` (env or config) wins; else whichever of `claude` / `cursor-agent` is installed; if **both** are installed and nothing is set, it uses `claude` and prints a one-line note telling you how to switch.
- **Another agent CLI?** (codex, grok, gemini, …) `amanu --setup` scans your PATH, shows what it found, and lets you pick "other" — you name the CLI and its flags once, and it's stored in `amanu.config.json` under `runtimes`. The engine stays generic; no code changes. (Amanu Intelligence can't know a third-party CLI's flags, so you supply them — a wrong flag surfaces loudly on first run.)
- **Model:** with `AMANU_MODEL` unset, Amanu Intelligence passes **no `--model` flag** — so each CLI uses **its own configured default** (whatever model you picked in Claude Code / Cursor). Set `AMANU_MODEL` only to force a specific one.

`amanu --check` prints the resolved runtime and model source, so you always know what will run.

### Models & maker ≠ checker

Cursor exposes whatever your plan offers (`cursor-agent --list-models`). Set the agent's model with `AMANU_MODEL`:

```bash
AMANU_MODEL=gpt-5 amanu --assign 142
AMANU_MODEL=gemini-2.5-pro python3 tessy-watcher.py
```

This unlocks real **maker ≠ checker**: run the coding agent on one model family and the review pass on another (author with Claude, review with GPT or Gemini). Different families catch each other's blind spots far better than same-model self-review — a stronger check than the single-model default.

---

## 📟 Command reference

### `amanu` launcher

```
amanu --setup             welcome wizard: pick your agent CLI (scans PATH), model, and ticket
                          source; checks auth; offers to bootstrap. Runs automatically the
                          first time you open amanu in a repo with no config.
amanu                     persistent interactive menu (assign/research/self/docs/status/adr/check);
                          shows runtime+model+repo, returns to the menu after each action;
                          type a QUESTION at the prompt instead of a number and a small fast
                          model answers it — and can configure Amanu Intelligence for you ("switch me to
                          cursor", "always use gpt-5", "rename the auto label");
                          no-ops cleanly with no TTY
amanu --bootstrap         one-time per-repo setup (graph, hooks, ponytail, config, labels)
amanu --assign            route all open tickets into auto/hitl lanes; then pick one (H<n> to
                          research a HITL ticket, A<n> to preview an auto one) — reuses the same
                          routing, no re-fetch
amanu --assign <id>       run the research stage on one HITL ticket → draft ADR or downgrade
amanu --self              open an equipped interactive session and work it yourself
amanu --docs [focus]      document the repo → docs/ARCHITECTURE.md with Mermaid diagrams
amanu --status            per *-watcher.py: running? label, queue depth, last logs, your open PRs,
                          and the tail of the event log
amanu --adr [n [approve|reject]]   list ADRs with parsed status; approve/reject flips the Status
                          line, and approve prints (or offers to run) the seeded TRIP plan step
amanu --check             report runtime + run engine self-checks
```

Every headless run tees its output to `~/.amanu/logs/<timestamp>-<op>.log`; watcher outcomes append to `~/.amanu/events.jsonl` (read by `--status`).

Environment variables the launcher honors:

| Var | Effect |
|---|---|
| `AMANU_RUNTIME` | `claude` \| `cursor` — overrides config + auto-detect |
| `AMANU_MODEL` | model id passed to the runtime (e.g. `gpt-5`, `claude-sonnet-4-6`) |
| `AMANU_REPO` | `owner/name` for the GitHub adapter (else auto-detected from `gh`) |
| `AMANU_ADAPTER` | ticket source (default `github`) |
| `AMANU_ASK_MODEL` | model for the menu's ask-line (default `claude-haiku-4-5` on claude; the CLI's own default on cursor) |
| `AMANU_ATTENDED` | `1` → run a would-be-headless session **interactively** (no `-p` / no `--force`) so you can watch and steer it |
| `AMANU_NOTIFY_CMD` | if set, each watcher event line is piped to it (wire up Slack/ntfy without any coupling) |
| `AMANU_STATE_DIR` | where logs + `events.jsonl` live (default `~/.amanu`) |

### `install.sh`

```
--runtime claude|cursor   which runtime to install for (default: auto-detect → claude)
--project DIR             project-scoped install instead of global
--no-link                 skip the PATH symlink
```

### `remote-bootstrap.sh`

```
--mode devbox|ci          full setup vs lean one-shot (default: devbox)
--runtime claude|cursor   runtime to install for
--repo owner/name         target repo (CI)
--ref BRANCH              Amanu Intelligence branch/tag to install (default: master)
--src DIR                 use a local checkout instead of cloning
--no-repo-bootstrap       don't `amanu --bootstrap` the current repo (devbox)
```

---

## 🛣 The two lanes

### Autonomous lane (`auto`)

The **watcher** (`amanu-watcher` skill) polls your ticket source for a label, and when there's work with no open PR of its own, launches a fresh headless session that does exactly one ticket, opens a PR, and exits — then the watcher relaunches it for the next. It self-heals: a failing-CI or `CONFLICTING` PR of its own gets fixed/rebased first.

**The roster** — an agent is a label + a mission brief + its own login:

| Agent | Role | Behavior |
|---|---|---|
| **Generalist coders** | scope-agnostic | take a ticket, fix code, open a PR (label scopes the work) |
| **Tessy** | test author | writes/strengthens tests, **test-only** PRs; never touches product code; files a bug instead of silently fixing; never weakens a test to go green |
| **Quin** | QA verifier | **exercises** the change end-to-end (runs the app / hits the route); PASS-with-evidence or a bug issue; writes no product code — a green suite is a signal, not a verdict |

Each agent runs isolated (`CLAUDE_CONFIG_DIR` / `CURSOR_CONFIG_DIR`), so different logins/models don't collide. Set up via the `amanu-watcher` skill; run each as `python3 <name>-watcher.py`.

> **Dual-use warning:** watchers run headless with skip-permissions on whatever account each config dir is logged into. Log in and test-run **one** agent before arming the rest.

### HITL lane (`hitl` / unlabeled) — the research stage

For every HITL ticket, Amanu Intelligence:

1. **Blast radius** — `graphify affected "<symbol>"` / `path` over what the ticket touches: how far it ripples, which hotspots (`god_nodes`) are in scope, whether it sits on a boundary.
2. **Pattern match** — `amanu/patterns/lookup.py` scores the ticket against the vendored catalog (28 patterns from GoF · Fowler PoEAA · microservices.io · Hohpe EIP), each hit cited to its canonical URL; a miss falls back to live retrieval.
3. **Security + ponytail gate** — auth/secrets/input-validation tickets stay HITL regardless of size. Otherwise: *does this even need a pattern?* A small local change emits `NO_PATTERN`, gets relabeled `auto`, and drops to the autonomous lane. No ceremony.
4. **Draft ADR** — otherwise writes `docs/adr/NNN-<slug>.md` (adr.github.io format): context → blast radius (cited `file:line`) → chosen pattern → consequences. **This ADR is both the research output and the thing you approve** — it seeds the plan step.

On approval, the human-gated build (TRIP if installed: plan → implement → release) picks it up, with gates at the plan and the diff. Nothing ships without your sign-off.

---

## 🔧 Configure it around anything

`amanu --bootstrap` writes `amanu.config.json` in the target repo:

```jsonc
{
  "adapter": "github",
  "labels": { "auto": "auto", "hitl": "hitl" },
  "runtime": "claude"
}
```

- **Different labels?** Rename `auto`/`hitl` to whatever your team uses — the router honors it (semantics unchanged).
- **Different runtime?** Set `"runtime": "cursor"` (or use `AMANU_RUNTIME`).
- **Different ticket source?** Set `adapter` and drop a `amanu/adapters/<name>.py` exposing `list_open_tickets(label)` and `set_label(id, label)` returning the envelope `{id, title, body, labels, url}`. GitHub ships built-in; Jira/Linear/flat-file are each one small file — no core changes. See `amanu/adapters/github.py` as the template.
- **Different repo for the adapter?** `export AMANU_REPO=owner/name`.

---

## Documentation from the graph

`amanu --docs` runs the **doc-cartographer** agent: it reads the codebase's knowledge graph and writes `docs/ARCHITECTURE.md` with Mermaid diagrams generated from the *real* structure — a system map (subsystems), a module dependency map, and call-flow diagrams per entry point — every claim cited to `file:line`, nothing from memory. Diagrams are portable Mermaid (render in GitHub/Obsidian). Safe to re-run as the code evolves (the graph re-indexes on commit).

---

## Layout

```
amanu.sh                launcher (symlinked to `amanu`)
install.sh              local installer (--runtime claude|cursor)
remote-bootstrap.sh     bare box → ready (--mode devbox|ci)
mcp-server.json         graphify MCP block for manual registration
.github/workflows/      amanu.yml — ready CI workflow
amanu/                  the engine (runtime-agnostic Python + shell)
  router.py             label → lane (no-escalation invariant); --json for the picker
  runtime.sh            claude|cursor abstraction (rt_headless child+log / rt_exec_interactive / rt_mcp_add)
  adr.py                list/gate ADRs — parse status, approve/reject, seed the TRIP plan step
  config.py             validated read/write of amanu.config.json (what the ask-line configures through)
  status.py             --status: watcher liveness, queue depth, logs, open PRs, events (via gh)
  events.py             ~/.amanu/events.jsonl writer/reader + optional AMANU_NOTIFY_CMD pipe
  adapters/             ticket-source adapters (github built-in) + selfcheck
  patterns/             catalog.json (28 patterns, 4 sources) + lookup.py matcher
  docs/                 graph_to_mermaid.py — graph.json → portable Mermaid
  vendor-ponytail.sh    put ponytail's ruleset into the target repo's AGENTS.md
  vendor/               bundled ponytail AGENTS.md (MIT) — fallback for a bare box
agents/                 doc-cartographer.md — the documentation agent
skill/                  the /amanu skill (SKILL.md + references)
  watcher/              /amanu-watcher — the autonomous lane (engine + generalist/Tessy/Quin briefs)
docs/adr/               where the research stage writes ADRs (template.md included)
docs/EXTERNAL-TOOLS.md  what each composed tool does, with before/after examples
```

---

## What powers each part

| Part | Tool | Role |
|---|---|---|
| Persistent memory + blast radius | [Graphify](https://github.com/Graphify-Labs/graphify) | tree-sitter code graph; `affected`/`path` = "what breaks if I change X" |
| Pattern selection | vendored catalog | GoF · Fowler PoEAA · microservices.io · Hohpe EIP index; live fallback |
| Autonomous loop | `amanu-watcher` (ships with Amanu Intelligence) | polls the source, launches headless agents, one-ticket-one-PR; generalist + Tessy + Quin |
| Code-writing discipline | [ponytail](https://github.com/DietrichGebert/ponytail) | "lazy senior dev" ruleset, vendored into the repo for the headless lane |
| Human-gated flow | [TRIP](https://github.com/PiLastDigit/TRIP-workflow) | plan → implement → release, seeded by the ADR |
| Models | Claude Code / Cursor | your choice of runtime and model; enables maker ≠ checker |

Amanu Intelligence itself is the **router** and the **research stage** — the two pieces none of those provide — plus the glue that makes them one loop. Full explanations with before/after examples: **[`docs/EXTERNAL-TOOLS.md`](docs/EXTERNAL-TOOLS.md)**.

---

## FAQ

**Do I need all the external tools?** No. Graphify is the one real dependency (the installer fetches it). Ponytail and TRIP are optional — a ponytail copy is bundled for the autonomous lane, and without TRIP the HITL lane still produces the ADR; you just drive the build yourself.

**Does it merge my PRs?** Never. Amanu Intelligence dispatches and researches; humans merge. That's a hard non-goal.

**Can it schedule itself (cron/launchd)?** No — scheduling is out of scope by design. The autonomous *loop* is the watcher process you run; the CI workflow is the scheduled entry point if you want one.

**Will the autonomous lane run without a human?** Only for tickets you explicitly labeled `auto` (or that research downgraded). Unlabeled work never runs unattended.

**Cursor caveats?** Confirm your model IDs with `cursor-agent --list-models`; `cursor-agent -p` has been reported to occasionally hang on exit (wrap CI in a timeout).

---

## Credits

Amanu Intelligence composes several open tools — install their plugins for the full experience:
[Graphify](https://github.com/Graphify-Labs/graphify),
[ponytail](https://github.com/DietrichGebert/ponytail) (MIT — a copy of its `AGENTS.md` is bundled in `amanu/vendor/` so the autonomous lane works on a bare box; see `amanu/vendor/ponytail-LICENSE`), and
[TRIP](https://github.com/PiLastDigit/TRIP-workflow). See [`docs/EXTERNAL-TOOLS.md`](docs/EXTERNAL-TOOLS.md) for what each does.

## Contributing

Fork it, bend it to your workflow. Before a PR, run the test suite — CI runs the same thing on Python 3.10–3.13:

```bash
./test.sh    # compile + every module's --self-check + bash -n + shellcheck. Offline, no graphify/gh.
```

Every engine module carries its own `--self-check`, and `test.sh` **discovers** them, so a new module with a self-check is tested automatically — no CI edits. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the house style (portable bash for macOS 3.2, the no-escalation invariant, the adapter seam).

## Non-goals

Amanu Intelligence never merges PRs, never schedules cron/launchd, and never escalates a ticket into unattended execution. It dispatches; humans merge; the watcher loops.

## License

MIT — see [LICENSE](LICENSE).
