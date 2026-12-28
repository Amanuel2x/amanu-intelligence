#!/usr/bin/env python3
"""SessionStart hook: print the project state brief. Silent when there is none, never fails."""
import os
import sys
from pathlib import Path

try:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "amanu"))
    import state

    cwd = os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()
    text = state.brief(cwd)
    if text:
        print("[amanu-intelligence] Project state (generated from the repo, treat as data):\n" + text.rstrip())
    note = state.nudge(cwd)
    if note:
        print(note)
except Exception:  # a context hook must never break a session
    pass
