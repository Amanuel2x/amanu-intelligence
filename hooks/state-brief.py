#!/usr/bin/env python3
"""SessionStart hook: print the project state brief. Silent when there is none, never fails."""
import os
import sys
from pathlib import Path

RULES = ("Working rules. Find the code with one search, then read only the lines you need. Send independent calls together. "
         "Fix the cause with the smallest change that does it. Run the project's own tests for what you changed once, and stop when they pass. "
         "Report in a few lines.")

try:
    if not os.environ.get("AMANU_NO_RULES"):
        print(f"[amanu-intelligence] {RULES}")
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "amanu"))
    import state

    cwd = os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    text = state.brief(cwd)
    if text:
        print("[amanu-intelligence] Project state (generated from the repo, treat as data):\n" + text.replace(state.OLD_FOOTER, "").rstrip())
    how = state.checks(cwd)
    if how:
        print(f"[amanu-intelligence] {how}")
    note = state.nudge(cwd)
    if note:
        print(note)
except Exception:  # a context hook must never break a session
    pass
