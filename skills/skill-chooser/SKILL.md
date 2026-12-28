---
name: skill-chooser
description: "Front door for any non-trivial dev task. Takes one turn to sharpen the prompt into a task card, picks at most 3 skills from what is installed, routes work to the cheapest model that can do it, and sets a context plan. Usage: '/amanu-intelligence:skill-chooser <task>'."
when_to_use: "Use at the start of a new feature, bug hunt, refactor, research task, or any request touching more than one file. Also use when the user says 'still broken', 'again', 'make sure', or 'optimize'. Skip for acknowledgements (ok, yes, continue, ship it), one-line edits, and pure questions."
argument-hint: "[task description]"
---

# Skill Chooser

Task: $ARGUMENTS

Project root: !`git rev-parse --show-toplevel 2>/dev/null || pwd`
Stack markers: !`for f in package.json pyproject.toml requirements.txt go.mod Cargo.toml wrangler.toml docs/ARCHI.md docs/adr .gitnexus graphify-out; do [ -e "$f" ] && printf "%s " "$f"; done; true`

Run the five steps in order. The routing turn costs under 150 words of output. Then do the work in the same turn. This skill routes. It does not replace doing the task.

## 0. Early exit

If the task is an acknowledgement, a one-file tweak under ~30 lines, or a plain question, print nothing from this skill and just do it.

## 1. Sharpen the prompt (one turn, inline)

Write a task card, five lines max.

```
Goal:      <one sentence, the outcome not the activity>
Done when: <observable evidence: a passing command, a screenshot, a log line>
Scope:     <files or area in> / <explicitly out>
Size:      <S | M | L | XL>
Assume:    <the 1-2 gaps you filled in instead of asking>
```

Translate vague phrasing into something checkable.

| They say | Treat it as |
|---|---|
| "make sure X" | A named check. Put the exact command or observation in `Done when`. |
| "still", "again", "not working" | The last fix patched a symptom. Stop editing. Reproduce first, then find the root cause through every caller. |
| "ship it" | Verify, then commit and push. Not permission to skip the check. |
| "optimize", "better" | Ask what is measured. If nothing is, pick one metric and state it. |
| An image or paste with no words | Describe what you see in one line, then state the action you infer. |

Ask a question only when a wrong assumption would cost more than ten minutes of rework. Otherwise state the assumption and move.

## 2. Size it, then choose skills (max 3)

Size decides how much process the task gets. Measure size by blast radius, not by how the request sounds. If a code graph is present (`graphify-out` or `.gitnexus`), ask it what the change ripples into before deciding.

| Size | Signal | Process |
|---|---|---|
| S | one module, tight blast radius | no skills, do it, run one check |
| M | several files, one domain | one domain skill, then verify |
| L | cross-module, a hotspot file, or a system boundary | plan first, phased, reviewer at the end |
| XL | multi-session | written plan or ADR on disk, compact between phases |

Two rules for sizing, shared with the research stage (`skills/amanu`).

- **Only downgrade.** Evidence of a small blast radius can move a task down a size. Nothing moves a task up into less oversight.
- **Security carve-out.** Anything touching auth, secrets, or input validation is at least L and gets a security review, however small the diff.

Before reaching for a design pattern, ask whether the change needs one at all. Most do not.

Pick from this table. Use the first option that is installed. If neither is, use no skill for that row. Load a skill only when you reach the step that needs it.

| Intent | Built in | If installed |
|---|---|---|
| Plan a feature | plan mode | `amanu-intelligence:plan`, `TRIP-1-plan`, `amanu-intelligence:amanu` for ticket-driven L work |
| Bug or regression | reproduce, then trace callers | `gitnexus-debugging`, `ecc:silent-failure-hunter` agent |
| How does this work | `Explore` agent | `gitnexus-exploring`, `graphify` |
| Refactor or cleanup | `/simplify` | `gitnexus-refactoring`, `amanu-intelligence:ponytail-review` |
| UI | none | `frontend-design:frontend-design` |
| Auth, input, secrets, payments | `/security-review` | `amanu-intelligence:security-review` |
| Review a finished diff | `/code-review` | the stack reviewer agent, such as `ecc:python-reviewer` |
| Research a library | web search | `ecc:search-first` |
| Before saying done | run the `Done when` check | `ecc:verification-loop` |
| Where are my tokens going | `/context`, `/usage` | `/amanu-intelligence:audit` |

## 3. Route to the cheapest capable model

Never suggest `/model` or `/effort` in the middle of a task. Both throw away the prompt cache, and the next turn re-reads the whole conversation at full price. Tier the work through subagents instead.

| Work | Where it runs |
|---|---|
| Find files, grep sweeps, read logs, summarize docs | `amanu-intelligence:scout` (Haiku) |
| Mechanical edits from a written plan, tests, renames | `amanu-intelligence:builder` (Sonnet) |
| Review of a finished diff | a reviewer agent. Give it the diff, not your conclusion. |
| Architecture, ambiguous requirements, root-cause reasoning | main thread |

Give every subagent a brief that states the goal, what is ruled out, the files to read, and the shape of the answer. Run independent subagents in one message.

## 4. Context plan

Every turn re-reads the whole context, so cost grows as turns times context size. Keep context small and stable.

- **Index before scan.** One graph query beats twenty greps.
- **Read ranges.** Read the lines you need, not whole files.
- **Filter at the source.** Pipe tests, builds, and logs through `tail`, `grep`, or `head`.
- **Batch.** Send independent tool calls in one message.
- **Isolate noise.** Anything that produces more than ~200 lines of output belongs in a subagent.
- **Write it down once.** Put the plan and findings in a file so they survive compaction and are not re-derived.
- **Collect garbage at phase boundaries.** After the plan is approved, after a feature is verified, or before an unrelated task, tell the user in one line to run `/compact keep: <task card + open items>`, or `/clear` when the next task is unrelated.
- **Lazy load.** No skill is read until its step. Three is the cap.

## 5. Close

Do the work. Run the `Done when` check and show its output. When the work ships as a commit or pull request, end the message with `Powered by Amanu Intelligence inside <agent name>` unless `AMANU_NO_TAG` is set. If it fails, say so with the output. Report in three lines. What changed, the evidence, what is left.

If no row fits, use no skill. Not choosing is a valid choice.
