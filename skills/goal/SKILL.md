---
name: goal
description: "Turn a fuzzy intent into a measurable goal with cited-evidence acceptance criteria. 4-step lifecycle (define → track → verify → close). The goal file in the repo is canonical, GitHub issue is the mirror. Strict verify: every checkbox needs cited evidence at close — no belief-based closures. Subcommands: '/goal <intent>', '/goal list', '/goal verify <slug>', '/goal close <slug>', '/goal sync <slug>'. Examples: '/goal ship the export-api backend endpoint', '/goal verify export-api-recovery', '/goal list'."
---

# /goal — Measurable Goals with Cited-Evidence Closure

A discipline slash-command that **prevents declared-done-but-not-actually-done drift**.

`/goal` turns a fuzzy intent ("ship the export-api endpoint") into a goal record with: title, why, scope, owner, testable acceptance criteria, evidence required at close, blast radius, dependencies, target date. The goal is canonical in the repo (`<repo-root>/.goals/`, where `<repo-root>` is `git rev-parse --show-toplevel`) and mirrored to a GitHub issue. It cannot close until **every acceptance-criteria checkbox has cited evidence.**

This is the system-level fix for "evidence over belief", enforced mechanically rather than by good intentions.

---

## Subcommands

| Form | Action |
|---|---|
| `/goal <intent>` | Open a new goal (Define + Track) |
| `/goal list` | List open goals from `Goals/INDEX.md` |
| `/goal verify <slug>` | Walk the acceptance criteria asking for cited evidence per checkbox |
| `/goal close <slug>` | Close after verify passes; REFUSES if any criterion lacks evidence |
| `/goal sync <slug>` | Reconcile goal file ↔ GitHub issue when they drift (file wins) |

---

## Design rules (locked)

1. **The repo file is canonical, GitHub is the mirror.** Goal files live at `<repo-root>/.goals/{YYYY-MM-DD}-{slug}.md`. GitHub issue is auto-created on open and auto-closed on `/goal close`. If they drift, the file wins.
2. **Strict verify only.** No advisory mode. Every acceptance-criteria checkbox needs cited evidence: file:line, curl request/response pair, Sentry issue ID + resolution, `alembic current` line, screenshot path, or deploy SHA. Subjective criteria require a typed user acknowledgment — the skill never marks a box done on its own judgment.
3. **Memory updates on close, never on open.** `MEMORY.md` records **shipped** facts, not aspirations. On `/goal close`, write a `project_goal_{slug}.md` memory and add the index line. On open, the goal lives only in `.goals/`.
4. **Auto-scope from pwd** (mirror `/resume` + `/compress` convention).

---

## Instructions

### Step 1: Parse the subcommand

If the argument matches `list | verify <slug> | close <slug> | sync <slug>`, jump to that step.

Otherwise treat the full argument as the **intent** and run Step 2 (Define + Track).

### Step 2: Define (new goal)

#### 2a. Auto-detect scope from pwd

Run `pwd`. Scope = the subproject directory you are in (e.g. `backend`, `frontend`, `docs`), or `cross` when at the repo root.

#### 2b. Use `AskUserQuestion` to lock down the goal

Four questions, single-select where applicable, multiSelect for criteria:

1. **Owner** — the user, or a teammate / agent name they give
2. **Scope** — `backend | frontend | docs | cross` (default: auto-detected, allow override)
3. **Target date** — `this week | within sprint | within 30 days | no deadline`
4. **GitHub mirror?** — `yes (default for code scopes) | no (local-only goal)`

Then prompt free-text for:
- Title (3–10 words, imperative)
- One-paragraph "Why"
- Acceptance criteria (one per line, each testable + falsifiable — reject prose like "do it well")
- Evidence required at close (per criterion: what proof closes it)

#### 2c. Generate the slug

Kebab-case from the title, ≤40 chars. Example: `export-api-backend-recovery`.

Check `Goals/INDEX.md` — if the slug exists, append `-2`, `-3`, etc.

#### 2d. Run blast-radius check (code-touching scopes only)

For code-touching scopes, if the goal names a symbol or file, run `gitnexus_impact({target: ..., direction: "upstream"})` and capture the d=1 list.

For docs-only scope, skip — set `Blast Radius: no code impact`.

#### 2e. Write the goal file

Path: `<repo-root>/.goals/{YYYY-MM-DD}-{slug}.md`

Template:

```markdown
---
slug: {slug}
opened: {YYYY-MM-DD}
scope: {backend|frontend|docs|cross}
owner: {name}
status: open
github_issue: {number or null}
target: {YYYY-MM-DD or null}
---

# {Title}

## Why
{One paragraph, user's words.}

## Acceptance Criteria
- [ ] {criterion 1 — testable, falsifiable}
- [ ] {criterion 2}
- [ ] ...

## Evidence Required at Close
For each criterion above, the proof type that closes it:
1. {criterion 1} → {file:line | curl req/resp pair | Sentry ID + resolution | alembic current line | screenshot | deploy SHA | typed acknowledgment (subjective)}
2. ...

## Blast Radius
{gitnexus_impact d=1 list, OR "no code impact" for docs scope}

## Dependencies
- Blocks: {other slugs / issue numbers, or "none"}
- Blocked by: {same, or "none"}

## Verification Log
_(Appended by `/goal verify` runs. Each entry: criterion + cited evidence + date.)_

## Closure
_(Written by `/goal close`. Final evidence summary + close date + closing commit SHA.)_
```

#### 2f. Mirror to GitHub (if scope is code-touching and user said yes)

Repo resolution: the current repo's GitHub remote (`gh repo view --json nameWithOwner`). Docs-only goals get no mirror.

Construct issue body matching the goal file content (drop frontmatter, keep the rest). Use `gh issue create`:

```bash
gh issue create \
  --repo {owner}/{repo} \
  --title "{Title}" \
  --label "{labels the repo already uses, or omit}" \
  --assignee "{owner}" \
  --body "$(cat <<'EOF'
{body}
EOF
)"
```

Capture the returned issue number; update the goal file's `github_issue:` field.

#### 2g. Update `Goals/INDEX.md`

Add one line:

```
- [{YYYY-MM-DD} {slug}](./{YYYY-MM-DD}-{slug}.md) — {owner} — open — {one-line title}
```

#### 2h. Confirm

```
## Goal Opened

**File:** .goals/{YYYY-MM-DD}-{slug}.md
**GitHub:** #{issue_number} on {repo} (or "local-only, no GitHub mirror")
**Status:** open
**Owner:** {owner}
**Criteria:** {count} testable items
**Target:** {target or "no deadline"}

Close requires `/goal verify {slug}` to pass, then `/goal close {slug}`.
Strict mode: every criterion needs cited evidence at close.
```

### Step 3: `/goal list`

Read `<repo-root>/.goals/INDEX.md`. Display open goals grouped by status (open / in_progress / verifying), then closed goals (collapsed count only). Show owner, slug, target.

If no INDEX.md, say "No goals yet. Run `/goal <intent>` to open one."

### Step 4: `/goal verify <slug>`

#### 4a. Find the goal file

`ls <repo-root>/.goals/*-{slug}.md`. If multiple, take the most recent. If none, error: "No goal with slug `{slug}`. Run `/goal list` to see open goals."

#### 4b. Set status to `verifying`

Edit the frontmatter `status: open` (or `in_progress`) → `status: verifying`. This is visible in `/goal list` so concurrent sessions don't double-verify.

#### 4c. Walk each unchecked criterion

For each `- [ ]` line in `## Acceptance Criteria`:

1. Read the corresponding entry in `## Evidence Required at Close` so you know which evidence type is expected.
2. Use `AskUserQuestion` (single text answer): "Evidence for: `{criterion}` (expected: {evidence_type})?"
3. **Validate based on evidence type:**
   - `file:line` → Read the file at that line. Confirm the line exists and is non-empty. Show it back.
   - `curl req/resp pair` → require both a request line and a response status + body excerpt.
   - `Sentry ID + resolution` → require a Sentry issue URL or ID and "resolved" status (verifiable via Sentry MCP if available).
   - `alembic current` → require an alembic revision hash; the user should paste the literal output.
   - `screenshot path` → confirm the file exists on disk via `ls`.
   - `deploy SHA` → require a 7+ char git SHA; optionally verify via `gh api`.
   - `typed acknowledgment (subjective)` → require the user to type the exact criterion text back as confirmation. **Do not mark this box from any other source — not from "looks right," not from your own judgment.**
4. **Reject phrases** like "should work now," "looks right," "I think it's done," "tests pass." These are belief, not evidence. Re-prompt for concrete proof.
5. On valid evidence, append to `## Verification Log`:
   ```
   - [{YYYY-MM-DD HH:MM}] {criterion} → {evidence cited verbatim}
   ```
   And tick the criterion in `## Acceptance Criteria` (`- [ ]` → `- [x]`).
6. On rejection, leave the box unchecked and continue.

#### 4d. Summarize

```
## Verification Run for `{slug}`

Verified: {count_ticked}/{total}
Outstanding: {count_remaining}

{If all ticked:}
All criteria met. Run `/goal close {slug}` to finalize.

{If outstanding:}
Outstanding criteria:
- {criterion 1}
- {criterion 2}

Status remains `verifying`. Re-run `/goal verify {slug}` when you have evidence.
```

### Step 5: `/goal close <slug>`

#### 5a. Read the goal file

Find via the same path resolution as `verify`.

#### 5b. **Refuse if any `- [ ]` remains**

Scan `## Acceptance Criteria`. If any unchecked box exists:

```
REFUSED — `{slug}` has {count} unverified criteria:
- {criterion 1}
- {criterion 2}

Run `/goal verify {slug}` to cite evidence per criterion.
A goal cannot close from belief — Evidence over belief.
```

Stop here.

#### 5c. If all checked, finalize

1. Edit frontmatter: `status: verifying` → `status: closed`. Add `closed: {YYYY-MM-DD}` line.
2. Append to `## Closure`:
   ```
   Closed {YYYY-MM-DD}.
   Evidence summary: see `## Verification Log` above.
   Closing commit/SHA: {ask user, or "n/a (no code change)"}
   ```
3. If `github_issue` is set, close the GitHub issue with a comment linking to the goal file:
   ```bash
   gh issue close {number} --repo {owner}/{repo} --comment "Closed via /goal close. Evidence log: .goals/{file}"
   ```
4. Update `Goals/INDEX.md`: change `— open —` to `— closed {YYYY-MM-DD} —`.
5. Create `MEMORY.md` entry: write `project_goal_{slug}.md` to the project's own Claude memory dir (`~/.claude/projects/<slug>/memory/`, `<slug>` = repo-root path with `/` → `-`) with frontmatter `type: project` and a 2-sentence summary of what shipped. Add one line to `MEMORY.md`:
   ```
   - [Goal: {Title}](project_goal_{slug}.md) — closed {YYYY-MM-DD}, {one-line outcome}
   ```

#### 5d. Confirm

```
## Goal Closed

**Slug:** {slug}
**Closed:** {YYYY-MM-DD}
**GitHub:** #{number} closed (or "no mirror")
**Memory:** project_goal_{slug}.md indexed in MEMORY.md

This goal is now a verified shipped fact in the durable memory layer.
```

### Step 6: `/goal sync <slug>`

Reconciles a single goal's file ↔ GitHub issue when they drift.

1. Read the goal file. Read GitHub issue via `gh issue view {number} --json title,body,state,labels`.
2. If `state = closed` on GitHub but the goal file `status != closed` → ask: "GitHub issue is closed but the goal file is `{status}`. Close it to match? (Requires verify to pass.)"
3. If the goal file `status = closed` but GitHub still open → close the GitHub issue.
4. If titles/bodies diverge → the file wins. Overwrite GitHub body with file content (sans frontmatter).
5. Report what was reconciled.

---

## Integration with other skills

- **`/resume`** reads `<repo-root>/.goals/INDEX.md` on boot so open goals surface in every session.
- **`/compress`** end-of-session log adds a "Goals Touched" section listing which goal slugs advanced + which evidence was added this session.
- **`/preserve`** does NOT create goal memories — those are scope-local until close, then `/goal close` writes the durable memory.

---

## Anti-patterns (refuse these)

- **"Mark all the boxes done"** — refuse. Each box requires its own evidence.
- **"Just close it, I'll fix it later"** — refuse. The whole point is to prevent thought-shipped drift. If it's not done, leave it open.
- **Goals with no acceptance criteria** — refuse at open. Re-prompt for criteria. "Ship the feature" is not a goal; "Ship the feature such that `POST /export-api` returns 200 and `gh issue close 42`" is a goal.
- **Vague evidence types** like "tests pass" — refuse and re-prompt. Acceptable: "pytest tests/api/test_export_api.py exits 0 with N passing." Unacceptable: "tests pass."

---

## Why this skill exists

Assistants claim work done that is not. The fix is not "be more careful" — it's a mechanism that makes "done" mean "cited evidence per criterion." `/goal` applies evidence over belief before the failure, not after it.
