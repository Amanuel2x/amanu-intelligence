# Changelog

## 2.0.0

- Recall is off for Claude by default. On 134 unseen SWE-bench issues it cost 15% more per solved issue and solved no more. Turn on `recallFirst` in `/plugin` to get it back. If you set that option yourself, your choice stays. The Recall tab and `/amanu-intelligence:recall` still work.
- The first session no longer writes to `~/.claude/settings.json`. The plugin changes no setting. If an older version set `CLAUDE_CODE_SUBAGENT_MODEL` for you, it is still there and yours to keep or delete.
- New option, off by default. With `check` on, the next model up reads each finished change and can take over once if it finds a problem. Your version is kept in `.amanu/patches/`.
- The model that takes over cannot stash, reset or commit. A test build lost sight of a correct fix that way when time ran out.
- The working rules say one search, not one recall call.
- The setup prompt asks Claude to check the plugin's claims against the code and to ask you before it installs. Tuning your settings is a separate prompt.
- The README and `bench/` have the new results, with the ones that went against the plugin.

## 1.9.1

- The `Powered by Amanu Intelligence` line on commits and pull requests is off by default. Set `AMANU_TAG=1` to turn it on. `AMANU_NO_TAG` is no longer needed.
- The README answers what people ask before they install. It covers models, hooks, what leaves your machine, project size and how to remove it. The benchmark tables moved to `bench/`.

## 1.9.0

- New option, off by default. Turn on `chooser` in `/plugin` and a long or vague request starts with skill-chooser. Claude can read and ask, but edits, commands and agents wait until it has run. Short, exact and everyday prompts pass untouched.
- It loads once a session. Later requests get one line that points back to it. Claude is stopped twice at most, so a session without the Skill tool never gets stuck.
- Requests have three levels, and the level picks skills that belong together. Level 1 is one open question and loads the lead skill for that kind of work. Level 2 has many parts and adds a supporting skill. Level 3 touches logins, payments, secrets or data migrations, or spans three kinds of work at length. It loads the plan skill first, and a commit or push waits for a review skill.
- The links between skills are in `hooks/levels.ts`. `test.sh` checks that every skill named there exists.
- It is off because it is not free and a better outcome is not shown yet. On a login task with Haiku, 6 runs a side, level 3 passed 62 of 78 checks against 60 with this turned off, for about twice the cost. On a report task both sides passed every check and level 2 cost about 40% more.
- A new launch film, with the 1.8.0 results in it.

## 1.8.1

- The bar sees Django and SymPy test runs, such as `python tests/runtests.py` and `python bin/test`. It kept saying Test it after they passed.
- Reading a test runner with `cat` or `git diff` does not count as running it.
- `bench/` has the new SWE-bench runs and a blind code review. A rule that told Claude to stop once tests pass beat ponytail on cost and time, but its code scored lower. It is not in this version.

## 1.8.0

- The bar offers the next thing worth doing. Test it when files changed and no test has run, Fix it when tests failed, Review it when they passed, Compact at 70% context and Where did I leave off in a new session. The Live tab has the same card with Skip.
- Live lists the files that changed and what the guard stopped. Press a file or a past job to put it in your prompt. Usage has Ask Claude buttons that fix a setting.
- Rows no longer stay on running after an agent, a search or a turn was stopped.
- Recall answers carry the whole top function and name the tests that cover it.
- The project brief names the commands that check your project, and a few working rules.
- A session starts with fewer tokens. Skill descriptions are one line and 12 more skills are unlisted. All 303 still work by name.
- The hook that told Claude to run skill-chooser is gone. In tests it added cost and did not help.
- A shorter README. The detail moved to the guide. The benchmark is in `bench/` with its raw runs. On 55 unseen tasks a run cost 22% less than with no plugin. On SWE-bench it tied.

## 1.7.1

- Recall finds what Claude saved to memory about this project. It never read those notes before. Notes about other projects stay out.
- Recall leaves out git worktrees that sit beside their main checkout. They filled the results with copies of the same file. Inside a worktree, recall searches that worktree.
- `/amanu-intelligence:start` finishes its report. It stopped with an error when it compared recall with grep. The tests now run its check.


## 1.7.0

- A guard stops a risky call until Claude has looked at what it touches. It checks what Claude ran, so asking again or explaining does not get past it.
- A recursive delete waits until that folder has been listed. Deleting the project, its `.git`, the home folder or a system folder is always refused.
- Git commands that discard work wait for a git status, diff or log since the last edit. Dropping or emptying a table waits for a read of that table.
- The first edit to a code file waits for a search that reaches it. A new code file waits for one search since your last message. Tests, docs and files outside the project are left alone.
- Turn it off with the `guard` option. It reads commands with code from ECC's GateGuard, under MIT.

## 1.6.1

- Recall works on big repos. It no longer indexes folders git ignores. A first index that needs more than 8 seconds saves what it has and carries on at the next search.
- A search made while the index is being built reads what is there, where it used to fail with a locked database.
- Repos inside the project folder are searched too, including ones the outer repo ignores.
- Recall always answers. A run that failed to finish used to leave Claude with an error about a missing hook.

## 1.6.0

- Recall does exact searches. Pass `exact` for a regex and it lists every match by file and line.
- The main chat no longer has the Grep tool. A single grep of your project sent by an agent or through the shell gets recall's answer. Greps in longer scripts, other folders and ignored files run as written. Turn this off with the `recallFirst` option.
- On desktop the figures no longer roll. The rolling ones stopped the pane from scrolling.
- The search count leaves out greps of other folders, which the index could not answer.
- The Recall tab suggests names as you type and shows which part it is offering, the kind of thing it is and the file it is in. Suggestions come from a list held in memory, so a keystroke starts no process.
- An empty field shows your recent searches, with Clear, and what Claude searched for most.
- All, Code, Notes and Sessions narrow the search. `recall.py query --kind` does the same in the terminal.
- Arrow keys move through the suggestions, Enter picks one and Escape closes them.
- A search or job that repeats takes one row in the lists on the Live tab.
- The bar, Live and Savings show this session in dollars after every reply, next to what handing work off saved in it. The 30 day figure stays below.
- Savings draws two lines from your past sessions, the same work all on your main model and what it cost with work handed off. A mark shows when the project first used the plugin.
- Usage and About are tabs in the pane. Both lead to setting up the persistent fix agent, as a guide to read or a prompt that starts it with Claude.
- `audit.py --json` prints the counts for other tools.
- Counters start from the session log, so a pane opened late is not at zero.
- Live and Savings show how many times Claude used recall, grep and opened a file, and the tokens each one returned. Savings shows the last 30 days next to this session.
- The chart has a set size, so a refresh does not move the page while you scroll.
- Figures roll to their next value and keep their columns.
- Lookup questions tell Claude to use recall first, and a first grep reminds it once.
- Add to prompt sends the whole function or note section with your next prompt. The box keeps the short name. Delete the name and the section stays home.

## 1.5.1

- The bar shows the last savings figure for the project from its first draw. In 1.5.0 it showed $0.00 for about a second.
- Jobs handed off and Recall searches count the last 30 days as well as this session. Click one for the list. Click a past search to run it again.

## 1.5.0

- Recall is a tool Claude calls directly. `scout` has it too. It returns the source of the top symbols with the hits. `recall.py query --source` does the same in the terminal.
- Calls show in the bar and pane when they start, not when they end. Searches show their words and what they found.
- The bar and every tab show your savings, your current goal and a moving line. The plugin's name is off the bar and pane.
- Savings show at startup from the last figure for the project, then refresh.

## 1.4.0

- The pane opens on a live view of the session. It lists subagents with their model, recall searches, skills and tool calls. Rows open for detail. It keeps short labels for the current session only.
- It leads with the tokens subagents read that never entered the main chat, and compares how full the context is with and without that.
- The bar names the running subagent and its model.
- The bar and pane use the console's theme.
- A recall hit can be added to your prompt with one click.

## 1.3.0

- A bar above the prompt and a pane beside the chat. They show routing savings and recall search, and open the full console. Turn either off in the plugin options.
- `scripts/savings.py` measures what cheaper models saved, from local session logs. `audit` runs it too.
- The benchmark also reports how often grep finds the right file.
- Fixed a crash when two recall searches indexed the same project at the same time.

## 1.2.0

- Recall takes up to four wordings of a question in one call and returns one ranked list at the usual size.
- The recall skill now asks Claude to send two or three wordings.
- `scripts/bench.py` can read a question file and a file of extra wordings. It also shows where the right file ranked.

## 1.1.0

- The full skill library ships inside the plugin, 303 skills with ECC and ponytail included. One install is enough. Only 27 are listed to the model each session. The rest load on demand, so the library adds no standing cost.
- `/amanu-intelligence:start` shows a short report on your own project.
- `/amanu-intelligence:dedupe` finds skills you have twice. It only disables a plugin that is fully covered, and asks first.
- The chooser routes design, video, writing, marketing, research, data and ops work, not only code. The prompt hook notices those tasks too.
- `setup.sh --full` no longer installs ECC or ponytail.

## 1.0.2

- The README benchmark numbers were measured again on the current repo.
- `setup.sh` now stops with an error when this plugin fails to install. Optional extras that fail are listed at the end.
- `setup.sh --help` prints how to use it.
- Copy buttons in the console work in the desktop app's browser pane. If copying is blocked, the text is shown so you can copy it by hand.
- The avatar's alt text now describes what you can see.
- The console answers HEAD requests.
- Fixed a file path in a test comment.

## 1.0.1

- The launch film has a new voiceover, made with OmniVoice through the VoiceStudio app. The picture and effects are the same.
- `video/vo.sh` calls the VoiceStudio runtime, so re-rendering the voice needs that app installed.

## 1.0.0

- `audit` now counts prompts from session transcripts as well as `history.jsonl`, so desktop app sessions show up. A prompt found in both counts once. It honours `CLAUDE_CONFIG_DIR`.
- The console mentions where history ends only when the newest prompt is more than 3 days old.
- `setup.sh` installs this plugin and frontend-design. `ecc` and `ponytail` moved to `--full` as optional extras, because the skills the core flow needs ship inside the plugin.
- New neutral colours for the banner and the README badges.
- Console fixes for small text size and button border contrast.

## 0.4.0

- The console moved to a dark neutral theme with vetted community components.
- Project state gives each session a brief of the repo and refreshes itself.
- A garbage collector for the index, session logs and notes.
- The skills are bundled with the plugin.

## 0.3.0

- First run tunes an existing setup, and the console opens in the desktop side panel.
- The console was redesigned on shadcn/ui and builds to one file.
- Added the launch film.
- Added a benchmark you can run yourself, and moved the reference docs to a guide.
