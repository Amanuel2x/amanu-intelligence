---
name: resume
description: "Boot a new Claude session with full context — reads MEMORY.md, Next Session Briefing, relevant CLAUDE.md, and recent session logs. Use at session start. Supports optional scope filter and topic keyword. Examples: '/resume', '/resume 5', '/resume backend', '/resume 10 auth'."
---

# /resume — Boot Session with Full Context

> **Project isolation (critical):** Separate projects keep separate context. Read only the current project's own locations, resolved from cwd (see Step 2). Never surface goals, briefings, or session logs from another project.

Load all persistent context so the new session can pick up cold. Reads in priority order:

1. `MEMORY.md` index + relevant memory files (from the current project's memory dir)
2. `<repo-root>/.sessions/next-session-briefing.md` (if exists)
3. `<repo-root>/.goals/INDEX.md` (if exists, open + verifying goals)
4. The `CLAUDE.md` matching current scope (subdirectory / root)
5. Last N session logs from `<repo-root>/.sessions/`

## Usage

- `/resume` → default: last 3 sessions, auto-detect scope from pwd
- `/resume 5` → last 5 sessions
- `/resume backend` → filter to backend-scoped sessions, last 3
- `/resume 10 auth` → last 10 sessions + search for "auth" keyword
- `/resume frontend auth` → last 3 frontend sessions + search for "auth"

## Instructions

### Step 1: Parse arguments

Arguments can be any combination of:
- **Number N** (1-50): how many recent sessions to read. Default: 3.
- **Scope** (e.g. `backend` | `frontend`): filter sessions by scope prefix. Default: match current pwd.
- **Topic keyword**: search ALL session logs for this keyword, add matches to output.

Examples:
- `/resume` → N=3, scope=auto, no keyword
- `/resume 10` → N=10, scope=auto, no keyword
- `/resume backend` → N=3, scope=backend, no keyword
- `/resume 5 webhook` → N=5, scope=auto, keyword=webhook

### Step 2: Auto-detect scope

Run `pwd` and `git rev-parse --show-toplevel` (fall back to cwd) to get `<repo-root>`:
- scope = basename of `<repo-root>`, or of the subproject directory you are in.
- Read locations: session logs from `<repo-root>/.sessions/`; memory from the project's own Claude memory dir, `~/.claude/projects/<slug>/memory/`, where `<slug>` is the repo-root path with `/` → `-`.

If user passed a scope argument, override the scope value (a scope arg does not change which project's files are read).

### Step 3: Read MEMORY.md

Read the **current project's** `MEMORY.md` — `~/.claude/projects/<slug>/memory/MEMORY.md`, where `<slug>` is `git rev-parse --show-toplevel` with `/` → `-`.

Note: this file is already auto-loaded into every session's context, so you may already have it. Confirm current entries.

### Step 4: Read Next Session Briefing

If `<repo-root>/.sessions/next-session-briefing.md` exists, Read it. This is the user's hand-written briefing to the next Claude — highest priority context.

### Step 4b: Read the Goals index

If `<repo-root>/.goals/INDEX.md` exists, Read it. Extract open + in_progress + verifying goals (skip the closed list). These are the items currently owned by `/goal` discipline — they should surface in every session start so we don't drift back to thought-shipped failures.

If the file doesn't exist, skip silently (the `/goal` skill is opt-in).

### Step 5: Read the scoped CLAUDE.md

Based on detected/passed scope, read `<repo-root>/<scope>/CLAUDE.md` if it exists, else `<repo-root>/CLAUDE.md`.

Skip if already auto-loaded by Claude Code.

### Step 6: Find and list session logs

```bash
ls -1 "$(git rev-parse --show-toplevel)"/.sessions/*.md 2>/dev/null | sort -r
```

Session log filenames follow: `YYYY-MM-DD-HHMM-{scope}-{topic}.md`

Filter by scope if scope argument was specified:
- `grep "/.sessions/[0-9-]*-{scope}-"` to keep only matching scope

### Step 7: Read last N session summaries (STOP at "## Raw Session Log")

For each of the last N session logs:
1. Read the file.
2. Extract everything BEFORE `## Raw Session Log`. Do NOT read the raw conversation — it's huge and burns tokens.
3. Grab: date/time/scope/topic from frontmatter, Quick Reference block, Decisions, Pending Tasks, "What I Was Wrong About".

### Step 8: Topic keyword search (if provided)

If a topic keyword was given:

```bash
grep -l "{keyword}" "$(git rev-parse --show-toplevel)"/.sessions/*.md
```

Case-insensitive. For each match not already in the last N, read the summary (stop at Raw Session Log) and add to output under "RELATED SESSIONS."

Cap at 5 related sessions to keep output bounded.

### Step 9: Output combined boot report

```
═══════════════════════════════════════════════════════
 RESUMING {project} — {scope} scope
═══════════════════════════════════════════════════════

PROJECT STATE (from MEMORY.md + next-session briefing):
- {Most load-bearing fact, e.g., ship date + days out}
- {Current sprint focus}
- {Any active blockers}

ACTIVE BOTTLENECKS (from project memories):
- {pointer to bottlenecks memory if exists}

STANDING FEEDBACK (durable user preferences):
- {2-3 highest-signal feedback entries}

═══════════════════════════════════════════════════════
 OPEN GOALS (from Goals/INDEX.md)
═══════════════════════════════════════════════════════

- [{slug}] {owner} — {status} — {one-line title}
- ... (skip closed; cap at 10)

{IF none open:}
- No open goals. Run `/goal <intent>` to track new work.

═══════════════════════════════════════════════════════
 MOST RECENT SESSION — {DD-MM-YYYY HH:MM}
 Topic: {topic}  |  Scope: {scope}
═══════════════════════════════════════════════════════

Keywords: {keywords}
Outcome: {outcome}

Decisions:
- {key decision}

Pending:
- {pending task}

Trust flags (things I got wrong last session):
- {correction} — AVOID REPEATING

═══════════════════════════════════════════════════════
 PREVIOUS SESSIONS — {N-1} more
═══════════════════════════════════════════════════════

- {DD-MM-YYYY} [{scope}] {topic} — {outcome}
- {DD-MM-YYYY} [{scope}] {topic} — {outcome}

{IF keyword search:}
═══════════════════════════════════════════════════════
 RELATED SESSIONS — keyword "{keyword}"
═══════════════════════════════════════════════════════

- {DD-MM-YYYY} [{scope}] {topic} — {why it matched}

═══════════════════════════════════════════════════════
 READY TO
═══════════════════════════════════════════════════════

- {first pending task from most recent session}
- {next item from bottlenecks memory if relevant}
- {open thread from Next Session Briefing}

═══════════════════════════════════════════════════════
```

### Step 10: Edge cases

**No session logs folder or empty folder:**
```
No session logs yet. Run `/compress` at end of productive sessions to start building session history.

Loaded: MEMORY.md + {scope} CLAUDE.md.
Ready to work.
```

**Fewer than N logs available:**
Read all available, note: "Found {X} session logs (requested {N})."

**No Next Session Briefing:**
Skip silently — not all sessions will have one.

## Performance notes

- **Default N=3** keeps token usage low
- **Never read `## Raw Session Log`** — that section exists for grep-based deep search, not for resume loading
- **Summary-only reading** is mandatory for token efficiency
- **Scope filter** cuts irrelevant cross-scope sessions (backend Claude doesn't need frontend session logs by default)
- **Keyword search via grep** is cheap; we only read summaries of matches, never raw logs

## Filename parsing

Session log filename: `YYYY-MM-DD-HHMM-{scope}-{topic}.md`

Example: `2026-04-18-0230-backend-auth-token-refresh.md`
- Date: 2026-04-18
- Time: 02:30
- Scope: backend
- Topic: auth token refresh

## What NOT to do

- Do NOT read raw session logs during `/resume` — they're massive
- Do NOT summarize memory files into output — they're already in context, just acknowledge
- Do NOT fabricate context if session logs are missing — say "no prior sessions logged, starting fresh"
- Do NOT load cross-scope sessions unless user asks (backend Claude usually doesn't care about frontend-only sessions)
