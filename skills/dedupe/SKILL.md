---
name: dedupe
description: "Find skills you have twice, in this plugin and in your own folder or another plugin, and turn off plugins this one fully covers. Usage: '/amanu-intelligence:dedupe'."
disable-model-invocation: true
---

# Dedupe

```!
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/dedupe.py" 2>&1 || true
```

1. Show the report as a short table. One row per source with verdict, skills duplicated, skills not here, and what disabling it would lose.
2. Say which plugins `--apply` would disable (only those marked fully covered) and that `claude plugin enable <name>` undoes it. If none are fully covered, say so and stop.
3. For personal skills, list what the report says. Copies that differ are the user's own edits, so tell them to keep those. Never move or delete a file yourself.
4. Ask before going further. Only after a clear yes, run `python3 "${CLAUDE_PLUGIN_ROOT}/scripts/dedupe.py" --apply` and show its output.
