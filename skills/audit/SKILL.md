---
name: audit
description: "Read-only audit of how you use Claude Code. Measures prompt habits, model switching, skill bloat, and always-loaded context, then recommends the few settings changes that save the most tokens. Usage: '/amanu-intelligence:audit'."
disable-model-invocation: true
---

# Audit

Numbers from this machine. Everything was read locally and nothing left it.

```!
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/audit.py" 2>&1 || true
```

What cheaper models saved in this project. An estimate at API list prices.

```!
python3 "${CLAUDE_PLUGIN_ROOT}/scripts/savings.py" 2>&1 || true
```

Turn those numbers into at most five recommendations, biggest saving first. Use only these rules. Skip any rule whose trigger is not met.

| Trigger | Recommendation |
|---|---|
| `/model` plus `/effort` over 2% of prompts | Pick model and effort at session start. Each switch throws away the prompt cache. Tier work through subagents instead. |
| `CLAUDE_CODE_SUBAGENT_MODEL` unset | Set it to `sonnet` under `env` in `~/.claude/settings.json` so subagents stop inheriting the top model. |
| Routing savings under 10% of everything | Hand more finding and mechanical edits to `scout` and `builder`. |
| Skills used under 10% of skills installed | Disable plugins you never touch with `/plugin`. For personal skills, set `skillOverrides` to `"name-only"`. |
| Any CLAUDE.md over 8 KB | Trim toward 200 lines. Move procedures into skills, which load only when used. |
| "make sure" over 5% of prompts | Name the check in the prompt. The chooser's task card does this for you. |
| "still" plus "again" over 3% of prompts | Rework loops. Ask for a reproduction before any fix. |
| Median prompt under 80 characters | Run the chooser on real tasks so the gaps get stated as assumptions. |

Do not change any setting. Show the exact edit for each recommendation and let the user apply it.
