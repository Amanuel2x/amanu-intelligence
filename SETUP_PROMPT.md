# Setup prompt

Paste everything in the block below into a new Claude Code session. It installs the stack, measures how you work, and tunes your setup. It asks before it changes any setting.

```text
Set up Amanu Intelligence for me and tune my Claude Code setup. Work through these steps in order and keep your replies short.

1. Clone https://github.com/Amanuel2x/amanu-intelligence into a temp folder. Read setup.sh in full before running anything and tell me in two lines what it will do. Also read "Before you install" in README.md and tell me anything there that matters for this project or my company's rules.

2. Run `bash setup.sh --dry-run` and show me the output. Then ask me two questions. First, should commits and pull requests carry the plugin's credit line. If not, set AMANU_NO_TAG to 1 under env in ~/.claude/settings.json, after a backup. Second, core or full.
   - core installs amanu-intelligence, with its bundled skill library, and frontend-design.
   - full adds the optional extras vercel, ruflo-core and ruflo-cost-tracker.
   Run setup.sh with my choice.

3. Run `python3 scripts/audit.py` from the clone. It only reads local files and prints counts. From its output, list at most five changes, biggest token saving first, using these rules.
   - /model plus /effort above 2% of prompts: pick model and effort once per session, because each switch discards the prompt cache.
   - CLAUDE_CODE_SUBAGENT_MODEL unset: set it to sonnet under env in ~/.claude/settings.json.
   - Skills used under 10% of skills installed: name the plugins I never use so I can disable them.
   - Any CLAUDE.md above 8 KB: propose what to cut or move into a skill.

4. Show me the exact edit for each change. Apply only the ones I say yes to. Back up ~/.claude/settings.json before editing it.

5. If this folder has a CLAUDE.md, offer to add this section to it.

   ## Compact instructions
   When compacting, keep the current task card, open items, failing commands with their output, and the file paths touched. Drop exploration and tool output that led nowhere.

6. Finish with three lines: what was installed, what was changed, and that I should restart Claude Code and try `/amanu-intelligence:start`.

Rules: never print or move secrets, never change a setting I did not approve, and stop and tell me if any command fails.
```

## What it sets up

| Step | Result |
|---|---|
| Install | The chooser, the scout and builder agents, the prompt hook, and the plugins you picked. |
| Audit | Counts from your own history. Nothing leaves your machine. |
| Tune | Only the settings you approve, with a backup. |
| Compact rules | Compaction keeps what matters and drops the noise. |
