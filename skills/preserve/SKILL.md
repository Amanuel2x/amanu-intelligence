---
name: preserve
description: "Promote a session learning into durable cross-session memory by creating a typed memory file and indexing it in MEMORY.md. Use for insights that should persist across all future Claude sessions (not just this project's work). Examples: '/preserve', 'remember this for next time', 'save that to memory'."
---

# /preserve — Promote Session Learning to Durable Memory

Creates a typed memory file in **the current project's** memory dir and adds a one-line pointer to that dir's `MEMORY.md`. Use for learnings that should outlive this session.

> **Project isolation (critical):** Memory from different projects must never mix. Resolve the target dir from cwd, do not hardcode it:
> - Determine the project root: `git rev-parse --show-toplevel` (fall back to cwd).
> - The memory dir is the project's own Claude memory dir, `~/.claude/projects/<slug>/memory/`, where `<slug>` is the project root path with `/` replaced by `-`.

**When to use:**
- User says "remember this" / "save this to memory" / "next time you should know X"
- A correction happens that future Claudes must know (→ feedback memory)
- A project fact changes that affects future work (→ project memory)
- Learning about the user's role, preferences, or working style (→ user memory)
- External system reference the user wants remembered (→ reference memory)

**When NOT to use:**
- Ephemeral session state (that's what `/compress` is for — session logs)
- Code patterns / file paths / architecture (derivable from current code)
- Git history / recent commits (use `git log`)
- Anything already in CLAUDE.md

## Instructions

### Step 1: Ask what to preserve

Use `AskUserQuestion` with multi-select:

**Question:** "What type of memory should I save?"

**Options:**
1. **User** — Something about the user's role, preferences, knowledge, or working style
2. **Feedback** — Corrections, guidance on how to approach work (what to avoid, what to repeat)
3. **Project** — Ongoing work state, goals, deadlines, decisions tied to current initiatives
4. **Reference** — Pointer to external system (issue tracker, dashboard, specific docs)

If user skips, infer type from the content they want preserved.

### Step 2: Check for existing memory on same topic

Before creating a new file, Read the **current project's** `MEMORY.md` (the memory dir resolved in the isolation note above — `~/.claude/projects/<slug>/memory/MEMORY.md`, where `<slug>` comes from `git rev-parse --show-toplevel`) and scan entries. If an existing memory covers this topic, UPDATE it instead of creating a duplicate.

### Step 3: Generate filename

Format: `{type}_{slug}.md`
- type: `user` | `feedback` | `project` | `reference`
- slug: kebab-case, 2-4 words describing the memory

Examples:
- `feedback_no_assumptions.md`
- `project_release_blockers.md`
- `user_profile.md`
- `reference_docs_site.md`

### Step 4: Write memory file

Use this frontmatter structure:

```markdown
---
name: {Human-readable memory name}
description: {One-line description — used by future Claudes to decide relevance. Be specific.}
type: {user|feedback|project|reference}
---

{Memory content}
```

Content rules by type:

**user memories**: Facts about who the user is and how to be helpful to them.

**feedback memories**: Rule first, then `**Why:**` line (reason/incident) and `**How to apply:**` line (when/where this kicks in). The *why* lets future Claudes judge edge cases instead of blindly following.

**project memories**: Fact/decision first, then `**Why:**` (motivation/constraint/deadline) and `**How to apply:**` (how this shapes suggestions). Convert relative dates to absolute (e.g., "Thursday" → "2026-04-23") so the memory stays interpretable as time passes.

**reference memories**: The pointer + its purpose. Short is fine.

### Step 5: Update MEMORY.md index

Read the current project's `MEMORY.md` (`~/.claude/projects/<slug>/memory/MEMORY.md`, `<slug>` from `git rev-parse --show-toplevel`).

Add one line to the index in this format:

```
- [Title](filename.md) — one-line hook under ~150 chars
```

Insert in a sensible spot — group with related memories (e.g., project memories together, feedback together).

**Important:** Do NOT write memory content into MEMORY.md itself. It's index-only. Memory bodies live in their own files.

**Line budget:** MEMORY.md is loaded into every Claude session's context. Lines after ~200 get truncated. Keep entries tight.

### Step 6: Confirm

```
## Memory Saved

**File:** `memory/{filename}`
**Type:** {type}
**Indexed in:** MEMORY.md

This will be available in all future Claude sessions for this project.
```

### Step 7: If MEMORY.md is getting long

After saving, count MEMORY.md lines. If approaching 100+ entries:
- Suggest: "MEMORY.md is getting dense — want me to audit for stale or duplicate entries?"
- Look for: outdated project memories (old deadlines, shipped features), redundant feedback entries, broken reference pointers.
- Archive stale entries to `memory/archive/{original_filename}.md` and remove from MEMORY.md index.

## What NOT to save

Even if user asks explicitly, do NOT save:
- Code patterns, conventions, file paths (derivable from the code)
- Git history / who-changed-what (use git tools)
- Ephemeral task details / in-progress work (use `/compress` for session state)
- Content already in CLAUDE.md

If user asks to save something in this list, redirect: "That's already derivable from the code — want me to save a memory about *why* we made that choice instead?"

## Examples

**Good feedback memory:**
```
---
name: No Assumptions — Verify or Ask
description: Never declare code absent without gitnexus + dir listing; cite file:line; ask when unsure
type: feedback
---

Never say "we didn't build X" based on a shallow grep or filename scan.

**Why:** I grepped for one word in filenames, got nothing, and answered "not built." Wrong. The module was there under another name. User: "that makes me lose my trust in you."

**How to apply:**
1. Before claiming anything absent, run `gitnexus_query` or check the relevant dir listing.
2. If still unsure, ASK — do not declare absence.
3. Cite file:line for all factual claims about code.
```

**Good project memory:**
```
---
name: V1 Ship Date — April 28 2026
description: Non-negotiable launch date, feature freeze on April 24
type: project
---

V1 ships April 28 2026. Feature freeze April 24, E2E testing April 25-27.

**Why:** External commitments (partner review timing and announcements keyed to this date).

**How to apply:** Reject scope additions after April 24. Prioritize finish-work over new-work. Blocker list at project_release_blockers.md is the target backlog.
```
