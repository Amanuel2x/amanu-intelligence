---
name: compress
description: "Save current Claude session as a searchable log with summary + raw conversation, written INSIDE the current project (its own .sessions/ dir). Run before /compact or at end of productive sessions. Adapted from CPR (cpr-compress-preserve-resume). Examples: '/compress', 'save this session', 'compress before I go'."
---

# /compress — Save Session Log (project-scoped)

Preserve this Claude session as a searchable log **written inside the current project**. The summary at the top is for fast AI scanning by `/resume`; the raw conversation below is the deep-search archive.

> **Project isolation (critical):** Work from different projects must never cross. Session logs are written into the project you are currently in — see Step 1 for the target.

**Workflow:** `/preserve` (optional, for durable memories) → `/compress` (saves session log) → `/compact` (always last).

## Instructions

### Step 1: Detect project scope

Run `pwd`. Determine scope **and** the log target directory from cwd:

- **Scope** = basename of cwd (the repo name, or the subproject directory such as `backend` or `frontend`).
- **Log target directory** = `<repo-root>/.sessions/` where `<repo-root>` is `git rev-parse --show-toplevel` (fall back to cwd if not a git repo). Create the dir if missing, and ensure `.sessions/` is gitignored (add it to the repo's `.gitignore` if not already present) so session logs never get committed.

The scope becomes a filename prefix for easy filtering. **Never write a session log into another project.**

### Step 2: Ask what to preserve

Use `AskUserQuestion` with multi-select:

**Question:** "What would you like to preserve from this session?"

**Options:**
1. Key Learnings — technical insights, "aha" moments
2. Solutions & Fixes — code solutions, commands that worked
3. Decisions Made — choices, trade-offs, why X over Y
4. Files Modified — created/edited with brief descriptions
5. Setup & Config — env vars, paths, credentials references
6. Pending Tasks — unfinished work, next steps, blockers
7. Errors & Workarounds — problems + how they were solved
8. What I Was Wrong About — corrections to my earlier claims (IMPORTANT for building trust)
9. Goals Touched — which `/goal` slugs advanced this session, what evidence was added, what closed

### Step 3: Ask for custom notes

"Anything specific to highlight? (type 'skip' to continue)"

### Step 4: Suggest topic slug

Propose a 3-5 word kebab-case topic. Example: `auth-token-refresh`, `webhook-retry-scope`, `cache-failsafe-design`.

User can accept ("ok") or override.

### Step 5: Generate session log

Filename: `YYYY-MM-DD-HHMM-{scope}-{topic}.md`

Example: `2026-04-18-0230-backend-auth-token-refresh.md`

Content structure:

```markdown
---
date: YYYY-MM-DD
time: HH:MM
scope: {scope}
topic: {topic-slug}
type: session-log
---

# Session Log: YYYY-MM-DD HH:MM — {topic-slug}

## Quick Reference (AI scanning)
**Keywords:** {extracted keywords — concepts, files, decisions}
**Scope:** {scope}
**Outcome:** {1 sentence — what we accomplished or concluded}
**Trust flags:** {list anything I got wrong or corrected this session — CRITICAL for next Claude}

## Decisions Made
- {decision with rationale}

## Key Learnings
- {learning}

## Solutions & Fixes
- {what worked, with file:line citations if code}

## Files Modified
- `path/to/file.ext`: {what changed and why}

## Setup & Config
- {config item if relevant}

## Pending Tasks
- {unfinished work or next-session item}

## Errors & Workarounds
- {error: fix}

## What I Was Wrong About
- {claim I made that was incorrect, with the correction} — OMIT IF NOTHING

## Goals Touched
- `{slug}` — {opened | criterion checked: "..." with evidence "..." | closed}
- OMIT IF NO `/goal` activity this session

## Custom Notes
{user's step 3 notes, or "None"}

---

## Quick Resume Context
{2-3 sentences — what would the next Claude need to pick this up cold}

---

## Raw Session Log

{FULL conversation — all user messages + all assistant responses, in order. This is the searchable deep archive. Keep verbatim.}
```

Rules:
- Only include sections the user picked in Step 2.
- Always include: Quick Reference, Quick Resume Context, Raw Session Log.
- "What I Was Wrong About" is MANDATORY if any correction happened this session — do not omit.
- Keywords should cover: file paths, function names, concepts, decisions, people, external systems mentioned.

### Step 6: Save and confirm

Write the file to `<repo-root>/.sessions/{filename}`.

Confirm:

```
## Session Saved

**File:** `.sessions/{filename}`
**Scope:** {scope}
**Topic:** {topic}
**Sections preserved:** {list}
**Keywords:** {keywords}

Run `/compact` next to free context. Use `/resume` next session to pick up.
```

## Guidelines

- **Be concrete** — file:line citations beat vague descriptions
- **Preserve exact values** — don't paraphrase env var names, IDs, command strings
- **Extract keywords aggressively** — they're the search index for `/resume`
- **Full raw log is non-negotiable** — the searchable archive depends on it
- **Trust flags matter** — if I said "X wasn't built" and was corrected, log it. Next Claude needs to know my priors were wrong so they verify before repeating.
