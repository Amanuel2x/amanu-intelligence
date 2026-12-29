---
name: recall
description: Query a local index of this project's notes, session logs and code symbols. Use it BEFORE grep or Glob sweeps for "where is X", "what did we decide about Y" or "how does X connect to Y" questions.
argument-hint: "[question]"
---

# Recall

The session already has a project state brief (branch, layout, recent commits, latest notes); query recall for details.

If you have the `mcp__amanu-intelligence__recall` tool, call it with 2 or 3 phrasings and skip the shell. Without it, run from the project root:

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/amanu/recall.py" query "$ARGUMENTS" "<other wording>" "<another>" --root .
```

Pass 2 or 3 phrasings in one call, not three calls. Give the user's wording first, then wordings with terms the code, filenames or docs would likely contain. The results come back as one ranked list at the usual size.

Each hit is one line, `path:line [kind] heading — snippet`, where kind is note, session or code. A `linked:` line under a hit lists files connected to it.

1. Treat `path:line` as a citation. Read only that line range (Read with `offset` and a small `limit`), not the whole file.
2. If the snippet already answers the question, answer and cite it.
3. Refine once if the first call misses.
4. Useful flags: `-k 10` for more hits, `--budget 3000` for more output, `--json` for structured output.

To follow links from a file (wikilinks, markdown links and notes that mention it):

```bash
python3 "${CLAUDE_PLUGIN_ROOT}/amanu/recall.py" neighbors path/to/file --root .
```

Fall back to grep when you need an exact regex or every occurrence, when recall returns no hits, or when the string is not a word or symbol (punctuation, operators, a fragment inside a word). This is a deliberate performance trade-off: the index ranks words and definition lines and does not store full source bodies.

The index lives in `.amanu/recall.db`. It builds on first use and refreshes changed files before each query, so there is nothing to maintain.
