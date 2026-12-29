---
name: skill-chooser
description: "Front door for any non-trivial development work, from code and design to video, writing, marketing, research and ops. Writes a task card, picks at most 3 skills, uses the cheapest capable model and plans context. Usage: '/amanu-intelligence:skill-chooser <task>'."
when_to_use: "Use at the start of a feature, bug hunt, refactor, research, video, document or campaign, or when the user says 'still broken', 'again', 'make sure' or 'optimize'. Skip acknowledgements, one-line edits and pure questions."
argument-hint: "[task description]"
---

# Skill Chooser

Task: $ARGUMENTS

Project root: !`git rev-parse --show-toplevel 2>/dev/null || pwd`
Markers: !`for f in package.json pyproject.toml requirements.txt go.mod Cargo.toml wrangler.toml docs/ARCHI.md docs/adr .gitnexus graphify-out; do [ -e "$f" ] && printf "%s " "$f"; done; true`

Run the five steps in order. The routing takes under 150 words of output, then do the work in the same turn.

## 0. Early exit

If the task is an acknowledgement, a small tweak (one file under ~30 lines, a sentence, a label), or a plain question, print nothing from this skill and just do it.

## 1. Sharpen the prompt (one turn, inline)

Write a task card.

```
Goal:      <one sentence, the outcome not the activity>
Done when: <observable evidence that fits the work, see below>
Scope:     <files, pages, scenes or sections in> / <explicitly out>
Size:      <S | M | L | XL>
Assume:    <the 1-2 gaps you filled in instead of asking>
```

| Work | `Done when` looks like |
|---|---|
| Code, data, ops | a passing command, metric, log line or health check |
| UI or design | a screenshot at target sizes that was looked at |
| Video or audio | a rendered file that was watched or heard through |
| Doc, spec, investor or client material | a named reader's question it answers |
| Marketing, SEO | the asset or fix, and the number it should move |
| Research | the question answered, with sources |

Translate vague phrasing into something checkable.

| They say | Treat it as |
|---|---|
| "make sure X" | A named check, written into `Done when`. |
| "still", "again", "not working" | The last fix patched a symptom. Reproduce first, then find the root cause through every caller. |
| "ship it" | Verify, then commit and push or hand over. Sending or publishing still needs a yes. |
| "optimize", "better" | Ask what is measured. If nothing is, pick one metric and state it. |
| An image or paste, no words | Say what you see in one line, then the action you infer. |

Ask only when a wrong assumption would cost over ten minutes of rework. Otherwise state it and move.

## 2. Size it, then choose skills (max 3)

Most library skills are not listed, to keep sessions lean. Load one with the Skill tool, or if it is not there, Read `${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it.

Size by blast radius, not by how the request sounds. With a code graph (`graphify-out`, `.gitnexus`), ask what the change ripples into.

| Size | Signal | Process |
|---|---|---|
| S | one module, section or asset | no skills, do it, run one check |
| M | several files or parts, one domain | one domain skill, then verify |
| L | cross-module, a hotspot, a system boundary, or public or hard to undo | plan first, phased, reviewer at the end |
| XL | multi-session | written plan or ADR on disk, compact between phases |

Two sizing rules, shared with `skills/amanu`.

- **Only downgrade.** Evidence can move a task down a size. Nothing moves it into less oversight.
- **Security carve-out.** Anything touching auth, secrets or input validation is at least L with a security review.

Match the work, not the job title. Prefer the built-in when it is enough. Other languages and frameworks have their own `-patterns` or `-testing` skill. Skip any skill that is not installed.

|Intent|Built in|Skill|
|---|---|---|
|Plan a build, or multi-session|plan mode|amanu-intelligence:plan, amanu-intelligence:blueprint|
|Spec, PRD, should we build it||amanu-intelligence:product-capability, amanu-intelligence:product-lens|
|Go or no-go, tradeoffs||amanu-intelligence:council|
|Bug or regression|trace callers|amanu-intelligence:orch-fix-defect|
|Understand a codebase|`Explore`|amanu-intelligence:codebase-onboarding|
|Refactor, cleanup|`/simplify`|amanu-intelligence:ponytail-review|
|Web or mobile app code||amanu-intelligence:react-patterns, amanu-intelligence:swiftui-patterns|
|Backend, API, database||amanu-intelligence:backend-patterns, amanu-intelligence:api-design|
|Tests|run them|amanu-intelligence:tdd-workflow, amanu-intelligence:e2e-testing|
|Auth, input, secrets, payments|`/security-review`|amanu-intelligence:security-review|
|Review a diff|`/code-review`|amanu-intelligence:code-review|
|UI and visual design||amanu-intelligence:frontend-design-direction, amanu-intelligence:design-system|
|Accessibility, browser QA||amanu-intelligence:accessibility, amanu-intelligence:browser-qa|
|Video or audio editing||amanu-intelligence:video-editing|
|Explainer or demo video||amanu-intelligence:manim-video, amanu-intelligence:ui-demo|
|Generate image, video, voice||amanu-intelligence:fal-ai-media|
|Slides||amanu-intelligence:frontend-slides|
|Articles, docs, brand voice||amanu-intelligence:article-writing, amanu-intelligence:brand-voice|
|Investor or client material||amanu-intelligence:investor-materials, amanu-intelligence:investor-outreach|
|Marketing, social||amanu-intelligence:marketing-campaign, amanu-intelligence:content-engine|
|SEO||amanu-intelligence:seo|
|Market or general research|web search|amanu-intelligence:market-research, amanu-intelligence:deep-research|
|Library docs, existing tools|web search|amanu-intelligence:search-first|
|Data, ML, dashboards||amanu-intelligence:mle-workflow, amanu-intelligence:dashboard-builder|
|Deploy, containers, CI||amanu-intelligence:deployment-patterns, amanu-intelligence:docker-patterns|
|Production or network check||amanu-intelligence:production-audit, amanu-intelligence:network-config-validation|
|LLM apps, agents, MCP||amanu-intelligence:mcp-server-patterns, amanu-intelligence:cost-aware-llm-pipeline|
|Before saying done|`Done when` check|amanu-intelligence:verification-loop|
|Token spend|`/context`|amanu-intelligence:audit|

## 3. Route to the cheapest capable model

Never suggest `/model` or `/effort` mid task. Both drop the prompt cache. Tier work through subagents instead.

| Work | Where it runs |
|---|---|
| Find files, grep sweeps, read logs, summarize docs and sources | `amanu-intelligence:scout` (Haiku) |
| Mechanical edits or drafts from a written plan, tests, renames | `amanu-intelligence:builder` (Sonnet) |
| Review of a finished diff or draft | a reviewer agent. Give it the work, not your conclusion. |
| Architecture, ambiguous requirements, root cause, taste and positioning | main thread |

Brief each subagent with the goal, what is ruled out, the files to read and the shape of the answer. Run independent ones in one message.

## 4. Context plan

Cost grows as turns times context size. Keep context small and stable.

- **Index before scan.** One graph query beats twenty greps.
- **Read ranges.** Read the lines or pages you need, not whole files.
- **Filter at the source.** Pipe tests, builds, and logs through `tail`, `grep`, or `head`.
- **Batch** independent tool calls.
- **Isolate noise.** Over ~200 lines of output belongs in a subagent.
- **Write it down once.** Plans and findings go in a file that survives compaction.
- **Collect garbage** at phase boundaries. Tell the user in one line to run `/compact keep: <task card + open items>`, or `/clear` when the next task is unrelated.
- **Lazy load.** No skill is read until its step.

## 5. Close

Run the `Done when` check and show its evidence. When the work ships as a commit or pull request, end the message with `Powered by Amanu Intelligence inside <agent name>` unless `AMANU_NO_TAG` is set. If it fails, say so with the output. Report in three lines. What changed, the evidence, what is left.

If no row fits, use no skill.
