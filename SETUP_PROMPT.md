# Setup prompt

Paste the block below into Claude Code. It has Claude check the plugin first and install it only if you say yes.

```text
I'm thinking about installing Amanu Intelligence, an MIT licensed Claude Code plugin. Check it first, then I'll decide.

1. Clone https://github.com/Amanuel2x/amanu-intelligence into a temp folder. Don't run anything from it.

2. Check these claims against the code and tell me about any that are wrong. Start with .claude-plugin/plugin.json, hooks/hooks.json, hooks/first-run.py, hooks/state-brief.py, hooks/state-refresh.py, amanu/state.py and hooks/panel.tsx.
   - It never edits my settings on its own. Installing it only turns the plugin on.
   - It adds a few working rules and a short project brief to each session, a bar and a pane beside the chat, and a guard that can refuse a risky delete or edit. Each has a switch.
   - It changes none of my project files. In a git project it keeps an index in .amanu/ and adds one line to .git/info/exclude so git ignores it. With the check it also saves the replaced change there.
   - My main chat keeps the model I picked.
   - Nothing is sent anywhere by default. It reads Claude Code's local logs to count tokens and keeps the counts on this machine. The check sends a change to another Claude model through my own account, only if I press its button or turn it on. AMANU_EMBED_URL sends search text to a server I name, only if I set it.
   - It never commits, pushes or merges on its own.
   - One command removes the plugin. It leaves small files I can delete, .amanu/ in each project, its line in .git/info/exclude and ~/.claude/amanu-intelligence/.

3. Read "Does it help" in README.md and tell me in two lines if it fits how I work. It is meant to lower cost. It does not claim to solve harder problems. Say so if you think it won't help me.

4. Ask me if I want it. If I say yes, run this and nothing else.
   claude plugin marketplace add Amanuel2x/amanu-intelligence && claude plugin install amanu-intelligence@amanu-intelligence

5. Tell me to start a new session and try /amanu-intelligence:start, and how to remove it later.
   claude plugin uninstall amanu-intelligence@amanu-intelligence
```

## Tune your own setup

This one is separate and optional. It looks at how you use Claude Code and suggests changes to your settings. Run it after the plugin is installed.

```text
Run /amanu-intelligence:audit. It reads local files and prints counts. From the result, list at most five changes with the biggest token saving first.

Show me the exact edit for each one and apply only those I say yes to. Back up ~/.claude/settings.json before you touch it. Never print secrets. Stop and tell me if a command fails.
```

`setup.sh` still works if you want the plugin and `frontend-design` in one step. `bash setup.sh --dry-run` prints what it would do.
